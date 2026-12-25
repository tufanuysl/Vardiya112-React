/**
 * Yayındaki uygulama sürümünü sabit adrese (Firebase Hosting) koyar. publish-web.sh çağırır.
 *
 * Kod GitHub'dan, sürüm ve herkese açık Firebase ayarları yayındaki paketten alınır; böylece adres
 * telefonlarla aynı sürümü açar. Yalnız Hosting değişir: veri, kurallar ve hesaplar olduğu gibi kalır.
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, relative, sep } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { pathToFileURL } from 'node:url';
import { gunzipSync, gzipSync } from 'node:zlib';

const PROJECT = 'vardiya112';
const APP_ID = 'com.tufanuysal.vardiya112';
export const ORIGIN = `https://${PROJECT}.web.app`;
const HOSTING = 'https://firebasehosting.googleapis.com/v1beta1';
const FIRESTORE = `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents`;
const PUBLISH_FIRST =
  'Önce Yönetim > Güncelleme sayfasından son güncellemeyi yayınla, sonra bu komutu yeniden çalıştır.';

const NO_CACHE = { 'Cache-Control': 'no-cache' };
const PAGE = { ...NO_CACHE, 'X-Frame-Options': 'DENY', 'X-Robots-Tag': 'noindex' };
export const HOSTING_CONFIG = {
  headers: [
    { glob: '/assets/**', headers: { 'Cache-Control': 'public, max-age=31536000, immutable' } },
    { glob: '/', headers: PAGE },
    { glob: '/index.html', headers: PAGE },
    { glob: '/sw.js', headers: NO_CACHE },
    { glob: '/manifest.webmanifest', headers: NO_CACHE },
    // AI Studio'daki panel bu dosyaya bakıp adresin yayında olduğunu anlar.
    { glob: '/app-version.json', headers: { ...NO_CACHE, 'Access-Control-Allow-Origin': '*' } },
    { glob: '/aile.html', headers: { ...PAGE, 'Referrer-Policy': 'no-referrer' } },
    { glob: '/Vardiya112.apk', headers: NO_CACHE },
  ],
  rewrites: [{ glob: '!/@(assets|api|__)/**', path: '/index.html' }],
};

const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');

function requestError(url, status, body) {
  const message = body?.error?.message || JSON.stringify(body).slice(0, 300);
  return Object.assign(Error(`${new URL(url).hostname} isteği kabul etmedi (${status}). ${message}`), { status, body });
}

/** Anahtar yalnız Google adreslerine gönderilir. */
function googleClient({ fetch, token }) {
  return async (url, { method = 'GET', json, bytes } = {}) => {
    const { protocol, hostname } = new URL(url);
    if (protocol !== 'https:' || !hostname.endsWith('.googleapis.com')) throw Error('Beklenmeyen adres: ' + hostname);
    const res = await fetch(url, {
      method,
      headers: {
        Authorization: 'Bearer ' + token(),
        'x-goog-user-project': PROJECT,
        ...(bytes ? { 'Content-Type': 'application/octet-stream' } : json ? { 'Content-Type': 'application/json' } : {}),
      },
      body: bytes || (json && JSON.stringify(json)),
    });
    const text = await res.text();
    let body = {};
    try {
      body = text ? JSON.parse(text) : {};
    } catch {
      body = { error: { message: text.slice(0, 300) } };
    }
    if (!res.ok) throw requestError(url, res.status, body);
    return body;
  };
}

/** Yayındaki sürümün kimliği ve telefonların kullandığı herkese açık Firebase ayarları. */
export async function readPublishedRelease(google) {
  const { fields } = await google(`${FIRESTORE}/appMeta/release`);
  const release = {
    buildId: fields?.buildId?.stringValue || '',
    version: fields?.version?.stringValue || '',
    versionCode: Number(fields?.versionCode?.integerValue || 0),
    packageId: fields?.otaPackageId?.stringValue || '',
    sha256: (fields?.otaSha256?.stringValue || '').toLowerCase(),
  };
  const commit = release.buildId.match(/^gh-([0-9a-f]{40})$/)?.[1];
  if (!commit || !/^v\d+\.\d+\.\d+$/.test(release.version) || !/^[\w-]+$/.test(release.packageId))
    throw Error('Yayındaki sürüm GitHub paketinden gelmiyor. ' + PUBLISH_FIRST);

  const packageUrl = `${FIRESTORE}/appReleasePackages/${release.packageId}`;
  const count = Number((await google(packageUrl)).fields?.chunkCount?.integerValue || 0);
  if (!(count >= 1 && count <= 64)) throw Error('Yayındaki paketin bilgileri okunamadı.');
  const parts = [];
  for (let i = 0; i < count; i++) {
    const chunk = await google(`${packageUrl}/chunks/c_${String(i).padStart(3, '0')}`);
    parts.push(Buffer.from(chunk.fields?.chunkData?.stringValue || '', 'base64'));
  }
  const bytes = Buffer.concat(parts);
  if (sha256(bytes) !== release.sha256) throw Error('Yayındaki paket bozuk: özet uyuşmadı.');
  const body = JSON.parse(gunzipSync(bytes).toString('utf8'));
  const config = JSON.parse(
    body.js?.match(/^globalThis\.__VARDIYA_FIREBASE_CONFIG__=(\{[^\n]*\});\n/)?.[1] || 'null'
  );
  if (body.appId !== APP_ID || body.buildId !== release.buildId || body.versionCode !== release.versionCode)
    throw Error('Yayındaki paket sürüm bilgisiyle uyuşmuyor.');
  if (!config?.apiKey || !config.authDomain || config.projectId !== PROJECT)
    throw Error('Yayındaki pakette Firebase ayarları eksik. ' + PUBLISH_FIRST);
  return { ...release, commit, builtAt: body.builtAt, config };
}

/** Yeni adresten giriş yapılabilir mi? Yapılamayacaksa hiçbir şey yayınlanmaz. */
export async function checkSignInAllowed(fetch, apiKey) {
  const host = new URL(ORIGIN).hostname;
  const res = await fetch('https://identitytoolkit.googleapis.com/v1/projects?key=' + encodeURIComponent(apiKey), {
    headers: { Referer: ORIGIN + '/' },
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (/referer|referrer/i.test(JSON.stringify(body)))
      throw Error(
        `Uygulamanın API anahtarı ${host} adresine kapalı. Google Cloud Console > API'ler ve Hizmetler > ` +
          `Kimlik Bilgileri sayfasında tarayıcı anahtarının izinli sitelerine ${host}/* ekle.`
      );
    throw requestError(res.url || 'https://identitytoolkit.googleapis.com', res.status, body);
  }
  if (!body.authorizedDomains?.includes(host))
    throw Error(
      `${host} adresinden giriş kapalı. Firebase Console > Authentication > Settings > Authorized domains ` +
        `listesine ${host} ekle.`
    );
}

export function listFiles(dir) {
  return readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath || entry.path, entry.name));
}

async function findSite(google) {
  const { sites = [] } = await google(`${HOSTING}/projects/${PROJECT}/sites`);
  return sites.some((site) => site.name.endsWith('/sites/' + PROJECT));
}

export async function deployFolder(google, dir) {
  const files = {};
  const contents = new Map();
  for (const file of listFiles(dir)) {
    const bytes = gzipSync(readFileSync(file), { level: 9 });
    const hash = sha256(bytes);
    files['/' + relative(dir, file).split(sep).join('/')] = hash;
    contents.set(hash, bytes);
  }
  const { name } = await google(`${HOSTING}/sites/${PROJECT}/versions`, {
    method: 'POST',
    json: { config: HOSTING_CONFIG, labels: { 'deployment-tool': 'publish-web' } },
  });
  const { uploadRequiredHashes = [], uploadUrl } = await google(`${HOSTING}/${name}:populateFiles`, {
    method: 'POST',
    json: { files },
  });
  for (let i = 0; i < uploadRequiredHashes.length; i += 8) {
    await Promise.all(
      uploadRequiredHashes
        .slice(i, i + 8)
        .map((hash) => google(`${uploadUrl}/${hash}`, { method: 'POST', bytes: contents.get(hash) }))
    );
  }
  await google(`${HOSTING}/${name}?updateMask=status`, { method: 'PATCH', json: { status: 'FINALIZED' } });
  await google(`${HOSTING}/sites/${PROJECT}/releases?versionName=${encodeURIComponent(name)}`, { method: 'POST' });
  return { files: Object.keys(files).length, uploaded: uploadRequiredHashes.length };
}

/** Yayındaki sürümün kodunu ayrı klasöre açıp derler. */
export function buildRelease(workDir, release) {
  const src = join(workDir, 'src');
  const app = join(workDir, 'app');
  const run = (cwd, command, args, env) =>
    execFileSync(command, args, { cwd, stdio: ['ignore', 'ignore', 'inherit'], env: { ...process.env, ...env } });
  try {
    run(src, 'git', ['merge-base', '--is-ancestor', release.commit, 'HEAD']);
    run(src, 'git', ['cat-file', '-e', release.commit + ':scripts/publish-web.mjs']);
  } catch {
    throw Error('Yayındaki sürüm bu adresi henüz tanımıyor. ' + PUBLISH_FIRST);
  }
  run(src, 'git', ['worktree', 'add', '--quiet', '--detach', app, release.commit]);
  writeFileSync(join(app, 'firebase-applet-config.json'), JSON.stringify(release.config));
  // AI Studio kilit dosyasına masaüstü paketlerini yazmaz; eksikler tamamlanır (GitHub'daki derleme de böyle).
  const quiet = ['--ignore-scripts', '--no-audit', '--no-fund', '--loglevel=error'];
  run(app, 'npm', ['install', '--package-lock-only', ...quiet]);
  run(app, 'npm', ['ci', ...quiet]);
  run(app, 'npx', ['--no-install', 'vite', 'build', '--logLevel', 'error'], {
    VARDIYA_BUILD_VERSION: release.version,
    VARDIYA_BUILD_VERSION_CODE: String(release.versionCode),
    VARDIYA_BUILD_ID: release.buildId,
    VARDIYA_BUILT_AT: release.builtAt,
  });
  return join(app, 'dist');
}

export function checkBuild(dist, release) {
  const built = JSON.parse(readFileSync(join(dist, 'app-version.json'), 'utf8'));
  if (built.buildId !== release.buildId || built.versionCode !== release.versionCode)
    throw Error('Derlenen sürüm yayındakiyle uyuşmuyor. Yayın yapılmadı.');
  const scripts = listFiles(join(dist, 'assets')).filter((file) => file.endsWith('.js'));
  if (!existsSync(join(dist, 'index.html')) || !scripts.some((f) => readFileSync(f, 'utf8').includes(release.config.apiKey)))
    throw Error('Derlemede Firebase ayarları yok. Yayın yapılmadı.');
}

async function currentSite(fetch) {
  const res = await fetch(`${ORIGIN}/app-version.json?t=${Date.now()}`, { cache: 'no-store' }).catch(() => null);
  if (!res?.ok) return null;
  const body = await res.json().catch(() => null);
  return body?.appId === APP_ID ? body : null;
}

/**
 * Android uygulamasını aynı derlemeden hazırlar ve dist/Vardiya112.apk olarak ekler (adres: /Vardiya112.apk).
 * İmza anahtarı Cloud Shell'de ~/.vardiya112-apk-imza klasöründe kalır; yoksa bir kez yenisi üretilir.
 */
export function buildApkInto(dist, keyDir = join(homedir(), '.vardiya112-apk-imza'), log = console.log) {
  const app = join(dist, '..');
  const keyFile = join(keyDir, 'vardiya112-release.key');
  const certFile = join(keyDir, 'vardiya112-release.crt');
  const haveKey = existsSync(keyFile) && existsSync(certFile);
  const env = haveKey
    ? { APK_SIGNING_KEY_PEM: readFileSync(keyFile, 'utf8'), APK_SIGNING_CERT_PEM: readFileSync(certFile, 'utf8') }
    : {};
  execFileSync('node', ['scripts/build-apk.mjs', '--allow-new-key'], {
    cwd: app,
    stdio: ['ignore', 'ignore', 'inherit'],
    env: { ...process.env, ...env },
  });
  if (!haveKey) {
    mkdirSync(keyDir, { recursive: true, mode: 0o700 });
    copyFileSync(join(app, 'apk-release', '.signing', 'vardiya112-release.key'), keyFile);
    copyFileSync(join(app, 'apk-release', '.signing', 'vardiya112-release.crt'), certFile);
    log(`Yeni APK imza anahtarı üretildi ve ${keyDir} klasörüne kaydedildi. Bu klasörü silme; sonraki APK'lar aynı anahtarla imzalanmalı.`);
  }
  const apk = join(app, 'apk-release', 'Vardiya112.apk');
  copyFileSync(apk, join(dist, 'Vardiya112.apk'));
  const copy = join(homedir(), 'Vardiya112.apk');
  copyFileSync(apk, copy);
  return copy;
}

export async function publish({ workDir, fetch, token, ask, build, log, wait, withApk = false, apk = buildApkInto }) {
  const google = googleClient({ fetch, token });
  log('Yayındaki sürüm okunuyor…');
  const release = await readPublishedRelease(google);
  await checkSignInAllowed(fetch, release.config.apiKey);
  const siteExists = await findSite(google);
  const { releases = [] } = siteExists ? await google(`${HOSTING}/sites/${PROJECT}/releases?pageSize=1`) : {};
  const live = await currentSite(fetch);
  if (live?.buildId === release.buildId && !withApk) {
    log(`${ORIGIN} zaten ${release.version} sürümünde. Yapılacak bir şey yok.`);
    return false;
  }
  log(`Konacak sürüm : ${release.version}${withApk ? ' (Android uygulamasıyla birlikte)' : ''}`);
  log(`Adres         : ${ORIGIN}`);
  log(
    `Şu an orada   : ${
      live ? live.version : releases.length ? 'başka bir site var, yerine bu uygulama gelecek' : 'bir şey yok'
    }`
  );
  if ((await ask('Uygulamayı bu adrese koymak için YAYINLA yazın > ')).trim() !== 'YAYINLA') {
    log('İptal edildi.');
    return false;
  }
  log('Uygulama derleniyor, birkaç dakika sürebilir…');
  const dist = await build(workDir, release);
  checkBuild(dist, release);
  if (withApk) {
    log('Android uygulaması hazırlanıyor…');
    const saved = apk(dist, undefined, log);
    log(`APK hazır: ${saved} (Cloud Shell'den indirmek için: cloudshell download ${saved})`);
  }
  log('Dosyalar yükleniyor…');
  if (!siteExists) await google(`${HOSTING}/projects/${PROJECT}/sites?siteId=${PROJECT}`, { method: 'POST', json: {} });
  const result = await deployFolder(google, dist);
  for (let i = 0; i < 12; i++) {
    if ((await currentSite(fetch))?.buildId === release.buildId) {
      log(`Tamam. ${release.version} yayında (${result.files} dosya): ${ORIGIN}`);
      if (withApk) log(`Android uygulaması: ${ORIGIN}/Vardiya112.apk`);
      return true;
    }
    await wait(5000);
  }
  throw Error(`Dosyalar yüklendi ama ${ORIGIN} yeni sürümü henüz göstermiyor. Birkaç dakika sonra adresi aç.`);
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const gcloud = (...args) => execFileSync('gcloud', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] }).trim();
  let cached = { value: '', at: 0 };
  try {
    gcloud('services', 'enable', 'firebasehosting.googleapis.com', '--project=' + PROJECT, '--quiet');
    await publish({
      workDir: process.argv[2],
      fetch,
      token: () => {
        if (Date.now() - cached.at > 300000) cached = { value: gcloud('auth', 'print-access-token'), at: Date.now() };
        return cached.value;
      },
      ask: async (question) => {
        const input = createInterface({ input: process.stdin, output: process.stdout });
        try {
          return await input.question(question);
        } finally {
          input.close();
        }
      },
      build: buildRelease,
      withApk: process.argv.includes('--apk'),
      log: console.log,
      wait: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
    });
  } catch (err) {
    console.error('\n' + (err instanceof Error ? err.message : err));
    process.exit(1);
  }
}
