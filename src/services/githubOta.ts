import { GITHUB_REPO, PRODUCTION_PROJECT_ID } from '../config/deployment';
import { doc, getDocFromServer, runTransaction, serverTimestamp } from 'firebase/firestore';
import type { RegisteredDeviceDoc } from '../types';
import { auth, db, FIREBASE_PROJECT_ID, PUBLIC_FIREBASE_CONFIG } from '../firebase';
import { ANDROID_APPLICATION_ID, suggestNextApkVersion } from '../utils/appUpdateManifest';
import {
  downloadReleasePackageFromFirestore,
  makeReleasePackageId,
  sha256HexBytes,
  uploadReleasePackageToFirestore,
} from './releasePackageStore';
import { notifyServerAppReleaseBroadcast } from './appUpdateService';

const repo = GITHUB_REPO;
// Version 2 candidates carry no Firebase settings, so panels that cannot bind them must refuse.
const CANDIDATE_SCHEMA = 2;
const limit = 16 * 1024 * 1024;
/** First Android build able to install packages stored in Firestore. */
export const FIRST_OTA_ANDROID_CODE = 30907;
const DAY = 86400000;
/** Recently used Android devices that a mandatory package would lock out: they cannot install it. */
export function devicesNeedingApk<
  T extends Pick<RegisteredDeviceDoc, 'platform' | 'versionCode' | 'userLabel' | 'lastSeenAtMs' | 'online'>,
>(
  devices: readonly T[],
  now = Date.now(),
) {
  return devices.filter(
    (d) =>
      d.platform === 'android' &&
      d.versionCode < FIRST_OTA_ANDROID_CODE &&
      (d.online || !d.lastSeenAtMs || now - d.lastSeenAtMs < 60 * DAY),
  );
}
export interface GithubCandidate {
  schemaVersion: number;
  appId: string;
  commit: string;
  buildId: string;
  builtAt: string;
  sha256: string;
  sizeBytes: number;
  revision: string;
}

async function get(url: string) {
  const res = await fetch(url, {
    credentials: 'omit',
    cache: 'no-store',
    redirect: 'error',
    signal: AbortSignal.timeout(45000),
  });
  if (res.status === 404)
    throw Error('Paket henüz hazır değil. GitHub Actions çalışmasını kontrol edin.');
  if (!res.ok) throw Error('GitHub paketi alınamadı (HTTP ' + res.status + ').');
  return res;
}

async function head(branch: string): Promise<string> {
  const data = await (
    await get('https://api.github.com/repos/' + repo + '/git/ref/heads/' + branch)
  ).json();
  if (data.object?.type !== 'commit' || !/^[0-9a-f]{40}$/.test(data.object.sha))
    throw Error('GitHub sürümü doğrulanamadı.');
  return data.object.sha;
}
function raw(revision: string, name: string) {
  return 'https://raw.githubusercontent.com/' + repo + '/' + revision + '/ota-out/' + name;
}

export async function fetchGithubCandidate(): Promise<GithubCandidate> {
  const [commit, revision] = await Promise.all([head('main'), head('ota-candidates')]);
  const data = await (await get(raw(revision, 'latest.json'))).json();
  if (data.commit !== commit)
    throw Error('Son değişiklikler henüz paketlenmedi. GitHub Actions tamamlandığında tekrar deneyin.');
  if (
    data.schemaVersion !== CANDIDATE_SCHEMA ||
    data.appId !== ANDROID_APPLICATION_ID ||
    data.buildId !== 'gh-' + commit ||
    !Number.isSafeInteger(data.sizeBytes) ||
    data.sizeBytes <= 0 ||
    data.sizeBytes > limit ||
    !/^[a-f0-9]{64}$/.test(data.sha256) ||
    !Number.isFinite(Date.parse(data.builtAt))
  ) {
    throw Error('Paket bilgileri geçersiz.');
  }
  return { ...data, revision };
}

export async function prepareGithubArchive(
  c: GithubCandidate,
  bytes: Uint8Array,
  version: ReturnType<typeof suggestNextApkVersion>,
  config: { apiKey?: string; projectId?: string; authDomain?: string } = PUBLIC_FIREBASE_CONFIG,
) {
  if (!config.apiKey || !config.authDomain || config.projectId !== PRODUCTION_PROJECT_ID)
    throw Error('Bu panelde Firebase ayarları eksik. Paket yayınlanmadı.');
  if (
    bytes.length !== c.sizeBytes ||
    bytes.length > limit ||
    (await sha256HexBytes(bytes)) !== c.sha256
  ) {
    throw Error('GitHub paketinin boyutu veya SHA-256 özeti uyuşmadı.');
  }
  const reader = new Blob([new Uint8Array(bytes)])
    .stream()
    .pipeThrough(new DecompressionStream('gzip'))
    .getReader();
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let size = 0,
    text = '';
  for (;;) {
    const part = await reader.read();
    if (part.done) break;
    size += part.value.length;
    if (size > 48 * 1024 * 1024) {
      await reader.cancel();
      throw Error('Açılan paket boyut sınırını aşıyor.');
    }
    text += decoder.decode(part.value, { stream: true });
  }
  const body = JSON.parse(text + decoder.decode());
  if (
    body.schemaVersion !== CANDIDATE_SCHEMA ||
    body.appId !== ANDROID_APPLICATION_ID ||
    body.commit !== c.commit ||
    body.buildId !== c.buildId ||
    body.builtAt !== c.builtAt ||
    typeof body.css !== 'string' ||
    typeof body.js !== 'string' ||
    !body.js.includes('__VARDIYA_OTA_BOOT_OK__')
  ) {
    throw Error('Paket kaynak sürümü ile eşleşmiyor.');
  }
  // Bind the release number and Firebase settings only after approval. The code itself is unchanged.
  // Devices read schema version 1.
  const js = 'globalThis.__VARDIYA_FIREBASE_CONFIG__=' + JSON.stringify(config) + ';\n' + body.js;
  const stream = new Blob([JSON.stringify({ ...body, ...version, js, schemaVersion: 1 })])
    .stream()
    .pipeThrough(new CompressionStream('gzip'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

export async function publishGithubCandidate(
  c: GithubCandidate,
  baseCode: number,
  notes: string,
  progress: (s: string) => void,
  mandatory = false,
) {
  const user = auth.currentUser;
  if (!user?.emailVerified || FIREBASE_PROJECT_ID !== PRODUCTION_PROJECT_ID)
    throw Error('Üretim projesinde doğrulanmış ana yönetici oturumu gerekli.');
  const next = suggestNextApkVersion(null, baseCode);
  if (next.versionCode <= baseCode) throw Error('Sürüm aralığı doldu.');
  const releaseRef = doc(db, 'appMeta', 'release');
  progress('GitHub sürümü kontrol ediliyor…');
  const [active, latest] = await Promise.all([getDocFromServer(releaseRef), fetchGithubCandidate()]);
  if (latest.revision !== c.revision || latest.sha256 !== c.sha256 || latest.commit !== c.commit)
    throw Error('GitHub sürümü değişti. Yeniden kontrol edin.');
  if (active.data()?.buildId === c.buildId) throw Error('Bu değişiklik zaten yayında.');
  if ((active.data()?.versionCode || 0) > baseCode)
    throw Error('Yayın sürümü değişti. Yeniden kontrol edin.');
  progress('Paket doğrulanıyor…');
  const res = await get(raw(c.revision, 'candidate.gz'));
  const bytes = await prepareGithubArchive(c, new Uint8Array(await res.arrayBuffer()), next);
  const releaseId = 'gh_' + next.versionCode + '_' + crypto.randomUUID();
  const packageId = makeReleasePackageId('ota', releaseId);
  const uploaded = await uploadReleasePackageToFirestore({
    ...next,
    packageId,
    releaseId,
    bytes,
    kind: 'ota',
    buildId: c.buildId,
    fileName: 'Vardiya112-' + next.versionName + '.gz',
    contentType: 'application/gzip',
    onProgress: (p) => progress('Firebase yüklemesi %' + p.percent),
  });
  progress('Firebase kopyası doğrulanıyor…');
  await downloadReleasePackageFromFirestore({
    packageId,
    expectedSha256: uploaded.sha256,
    expectedSizeBytes: bytes.length,
  });
  if ((await head('main')) !== c.commit)
    throw Error('Yükleme sırasında main değişti. Paket yayınlanmadı.');
  await runTransaction(db, async (tx) => {
    const current = await tx.get(releaseRef);
    const pkg = await tx.get(doc(db, 'appReleasePackages', packageId));
    if (
      current.data()?.releaseId !== active.data()?.releaseId ||
      current.data()?.versionCode !== active.data()?.versionCode ||
      current.data()?.buildId === c.buildId ||
      (current.data()?.versionCode || 0) >= next.versionCode ||
      pkg.data()?.sha256 !== uploaded.sha256 ||
      auth.currentUser?.uid !== user.uid
    ) {
      throw Error('Oturum veya yayın değişti. Yeniden kontrol edin.');
    }
    tx.set(releaseRef, {
      schemaVersion: 2,
      platform: 'all',
      appId: ANDROID_APPLICATION_ID,
      ...next,
      buildId: c.buildId,
      releaseId,
      releaseTitle: next.version + ' uygulama güncellemesi',
      releaseNotes: notes.trim().slice(0, 800),
      // Devices that skipped an earlier mandatory release still have to update.
      minSupportedVersionCode: mandatory
        ? next.versionCode
        : Math.min(next.versionCode, current.data()?.minSupportedVersionCode || 0),
      forceUpdate: mandatory,
      apkDownloadUrl: '',
      apkObjectPath: '',
      apkSizeBytes: 0,
      apkSha256: '',
      apkSha256Short: '',
      signingCertSha256: '',
      apkContentType: '',
      apkPackageId: '',
      otaPackageId: packageId,
      otaSizeBytes: bytes.length,
      otaSha256: uploaded.sha256,
      iosStoreUrl: current.data()?.iosStoreUrl || '',
      publishedByUid: user.uid,
      createdAt: current.data()?.createdAt || serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  });
  void notifyServerAppReleaseBroadcast().catch(() => {});
  return next.version;
}
