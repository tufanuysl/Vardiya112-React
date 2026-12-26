/**
 * VARDİYA 112 — UYGULAMA İÇİ GÜNCELLEME ALTYAPISI KAPSAMLI OTOMATİK TEST PAKETİ
 *
 * Tüm güncelleme sözleşmelerini, APK ikili/kriptografik doğrulamasını, Express çoklu-instance
 * Cloud Storage dağıtım uçlarını, güvenli URL / sertifika / sürüm düşürme engellerini,
 * iOS & Web/PWA davranışlarını ve Android native plugin/manifest gereksinimlerini doğrular.
 *
 * KESİN GÜVENLİK: Canlı Firebase/GCP projesine bağlanmaz; apk-release/Vardiya112.apk imzasını değiştirmez.
 *
 * APK depoda tutulmaz. Dosya bu bilgisayarda varsa onunla, yoksa android-shell/prebuilt kabuğundan bellekte
 * üretilen ve tek kullanımlık anahtarla imzalanan deneme APK'sıyla çalışır.
 */

process.env.STAGE3_TEST_IMPORT = '1';
process.env.APP_ENV = 'test';
process.env.SUPER_ADMIN_EMAIL = 'superadmin@vardiya112.test';

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import { registerHooks } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';

import type { CloudAppReleaseDoc, ServerAppVersionManifest } from '../src/types';

interface TestRecord {
  id: string;
  name: string;
  passed: boolean;
  detail?: string;
}

const results: TestRecord[] = [];

async function runTest(id: string, name: string, fn: () => Promise<void> | void) {
  try {
    await fn();
    results.push({ id, name, passed: true });
    console.log(`  [PASS] ${id}: ${name}`);
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err);
    results.push({ id, name, passed: false, detail });
    console.error(`  [FAIL] ${id}: ${name} -> ${detail}`);
  }
}

// ============================================================================
// EPHEMERAL TEMP APK MUTATION / SIGNING HELPERS (NEVER TOUCHES apk-release/)
// ============================================================================
function readZipEntriesForTest(buf: Buffer): Map<string, { name: string; method: number; data: Buffer }> {
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error('EOCD not found');
  const cdEntries = buf.readUInt16LE(eocd + 10);
  const cdOffset = buf.readUInt32LE(eocd + 16);
  const entries = new Map<string, { name: string; method: number; data: Buffer }>();
  let pos = cdOffset;
  for (let i = 0; i < cdEntries; i++) {
    const method = buf.readUInt16LE(pos + 10);
    const compSize = buf.readUInt32LE(pos + 20);
    const nameLen = buf.readUInt16LE(pos + 28);
    const extraLen = buf.readUInt16LE(pos + 30);
    const commentLen = buf.readUInt16LE(pos + 32);
    const localOff = buf.readUInt32LE(pos + 42);
    const name = buf.subarray(pos + 46, pos + 46 + nameLen).toString('utf8');
    const lNameLen = buf.readUInt16LE(localOff + 26);
    const lExtraLen = buf.readUInt16LE(localOff + 28);
    const dataStart = localOff + 30 + lNameLen + lExtraLen;
    const raw = buf.subarray(dataStart, dataStart + compSize);
    const data = method === 8 ? zlib.inflateRawSync(raw) : Buffer.from(raw);
    entries.set(name, { name, method, data });
    pos += 46 + nameLen + extraLen + commentLen;
  }
  return entries;
}

const CRC_TABLE = new Uint32Array(256);
for (let i = 0; i < 256; i++) {
  let c = i;
  for (let k = 0; k < 8; k++) c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  CRC_TABLE[i] = c >>> 0;
}
function crc32(buf: Buffer): number {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) crc = CRC_TABLE[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function buildPlainZip(entries: Array<{ name: string; data: Buffer; store?: boolean }>) {
  const localParts: Buffer[] = [];
  const cdParts: Buffer[] = [];
  let offset = 0;
  for (const e of entries) {
    const nameBuf = Buffer.from(e.name, 'utf8');
    const comp = e.store ? e.data : zlib.deflateRawSync(e.data);
    const method = e.store ? 0 : 8;
    const crc = crc32(e.data);
    const lh = Buffer.alloc(30);
    lh.writeUInt32LE(0x04034b50, 0);
    lh.writeUInt16LE(20, 4);
    lh.writeUInt16LE(0x0800, 6);
    lh.writeUInt16LE(method, 8);
    lh.writeUInt32LE(crc, 14);
    lh.writeUInt32LE(comp.length, 18);
    lh.writeUInt32LE(e.data.length, 22);
    lh.writeUInt16LE(nameBuf.length, 26);
    localParts.push(lh, nameBuf, comp);

    const ch = Buffer.alloc(46);
    ch.writeUInt32LE(0x02014b50, 0);
    ch.writeUInt16LE(20, 4);
    ch.writeUInt16LE(20, 6);
    ch.writeUInt16LE(0x0800, 8);
    ch.writeUInt16LE(method, 10);
    ch.writeUInt32LE(crc, 16);
    ch.writeUInt32LE(comp.length, 20);
    ch.writeUInt32LE(e.data.length, 24);
    ch.writeUInt16LE(nameBuf.length, 28);
    ch.writeUInt32LE(offset, 42);
    cdParts.push(ch, nameBuf);
    offset += lh.length + nameBuf.length + comp.length;
  }
  const section1 = Buffer.concat(localParts);
  const section3 = Buffer.concat(cdParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(section3.length, 12);
  eocd.writeUInt32LE(section1.length, 16);
  return { section1, section3, eocd, rawZip: Buffer.concat([section1, section3, eocd]) };
}

function patchAxmlForTest(
  axmlBuf: Buffer,
  opts: { versionCode?: number; replacePackage?: { from: string; to: string } }
): Buffer {
  const out = Buffer.from(axmlBuf);
  const spSize = out.readUInt32LE(12);
  const strCount = out.readUInt32LE(16);
  const stringsStart = 8 + out.readUInt32LE(28);
  const strings: Array<{ off: number; len: number; val: string }> = [];
  for (let s = 0; s < strCount; s++) {
    const off = stringsStart + out.readUInt32LE(36 + s * 4);
    const len = out.readUInt16LE(off);
    const val = out.subarray(off + 2, off + 2 + len * 2).toString('utf16le');
    strings.push({ off, len, val });
  }
  if (opts.replacePackage && opts.replacePackage.from.length === opts.replacePackage.to.length) {
    for (const s of strings) {
      if (s.val === opts.replacePackage.from) {
        Buffer.from(opts.replacePackage.to, 'utf16le').copy(out, s.off + 2);
      }
    }
  }
  if (typeof opts.versionCode === 'number') {
    let cpos = 8 + spSize;
    while (cpos < out.length) {
      const ctype = out.readUInt16LE(cpos);
      const csize = out.readUInt32LE(cpos + 4);
      if (csize <= 0) break;
      if (ctype === 0x0102) {
        const nameIdx = out.readUInt32LE(cpos + 20);
        const attrCount = out.readUInt16LE(cpos + 28);
        if (strings[nameIdx]?.val === 'manifest') {
          for (let a = 0; a < attrCount; a++) {
            const aoff = cpos + 36 + a * 20;
            const attrName = strings[out.readUInt32LE(aoff + 4)]?.val;
            if (attrName === 'versionCode') {
              out.writeUInt32LE(opts.versionCode, aoff + 16);
            }
          }
        }
      }
      cpos += csize;
    }
  }
  return out;
}

function buildEphemeralV2SignedApk(
  templateEntries: Map<string, { name: string; method: number; data: Buffer }>,
  opts: { versionCode: number; packageOverride?: string; signV2?: boolean }
): { apkBuf: Buffer; certSha256: string } {
  const manifest = templateEntries.get('AndroidManifest.xml')!.data;
  const patchedManifest = patchAxmlForTest(manifest, {
    versionCode: opts.versionCode,
    replacePackage: opts.packageOverride
      ? { from: ANDROID_APPLICATION_ID, to: opts.packageOverride }
      : undefined,
  });

  const payloadEntries = [
    { name: 'AndroidManifest.xml', data: patchedManifest },
    { name: 'classes.dex', data: templateEntries.get('classes.dex')!.data },
    { name: 'resources.arsc', data: templateEntries.get('resources.arsc')!.data, store: true },
  ];

  const { section1, section3, eocd, rawZip } = buildPlainZip(payloadEntries);
  if (opts.signV2 === false) {
    return { apkBuf: rawZip, certSha256: '' };
  }

  // Generate ephemeral RSA-2048 X.509 cert via openssl in tmpdir
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vardiya-test-apk-cert-'));
  try {
    const keyPath = path.join(tmpDir, 'test.key');
    const certPath = path.join(tmpDir, 'test.crt');
    execFileSync(
      'openssl',
      [
        'req',
        '-x509',
        '-newkey',
        'rsa:2048',
        '-nodes',
        '-keyout',
        keyPath,
        '-out',
        certPath,
        '-days',
        '30',
        '-sha256',
        '-subj',
        '/CN=WrongTestKey/O=Test/C=TR',
      ],
      { stdio: 'pipe' }
    );
    const keyPem = fs.readFileSync(keyPath, 'utf8');
    const certPem = fs.readFileSync(certPath, 'utf8');
    const x509 = new crypto.X509Certificate(certPem);
    const certDer = x509.raw;
    const certSha256 = x509.fingerprint256.replace(/:/g, '').toUpperCase();
    const spkiDer = crypto.createPublicKey(certPem).export({ type: 'spki', format: 'der' });

    const lp = (b: Buffer) => {
      const l = Buffer.alloc(4);
      l.writeUInt32LE(b.length, 0);
      return Buffer.concat([l, b]);
    };
    const algBuf = Buffer.alloc(4);
    algBuf.writeUInt32LE(0x0103, 0);
    const dummyDigest = crypto.createHash('sha256').update(section1).digest();
    const signedData = Buffer.concat([
      lp(lp(Buffer.concat([algBuf, lp(dummyDigest)]))),
      lp(lp(certDer)),
      lp(Buffer.alloc(0)),
    ]);
    const sig = crypto.sign('sha256', signedData, keyPem);
    const signer = Buffer.concat([lp(signedData), lp(lp(Buffer.concat([algBuf, lp(sig)]))), lp(spkiDer)]);
    const signersSeq = lp(lp(signer));

    const pairLen = Buffer.alloc(8);
    pairLen.writeBigUInt64LE(BigInt(4 + signersSeq.length), 0);
    const pairId = Buffer.alloc(4);
    pairId.writeUInt32LE(0x7109871a, 0);
    const pairs = Buffer.concat([pairLen, pairId, signersSeq]);

    const sizeAfter = BigInt(pairs.length + 8 + 16);
    const sizeBuf = Buffer.alloc(8);
    sizeBuf.writeBigUInt64LE(sizeAfter, 0);
    const signingBlock = Buffer.concat([sizeBuf, pairs, sizeBuf, Buffer.from('APK Sig Block 42', 'ascii')]);
    const finalEocd = Buffer.from(eocd);
    finalEocd.writeUInt32LE(section1.length + signingBlock.length, 16);
    return { apkBuf: Buffer.concat([section1, signingBlock, section3, finalEocd]), certSha256 };
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

// ============================================================================
// APK UNDER TEST: REAL RELEASE FILE OR EPHEMERAL BUILD OF android-shell/prebuilt
// ============================================================================
const REAL_APK_PATH = path.join(process.cwd(), 'apk-release', 'Vardiya112.apk');
const REAL_RELEASE_PATH = path.join(process.cwd(), 'apk-release', 'Vardiya112.release.json');
/** Uygulamanın koduna yazılı gerçek imza; deneme anahtarıyla çalışırken de bu değer denetlenir. */
const PINNED_CERT_SHA256 =
  fs
    .readFileSync(path.join(process.cwd(), 'src/utils/appUpdateManifest.ts'), 'utf8')
    .match(/EXPECTED_APK_SIGNING_CERT_SHA256 =\s*'([0-9A-F]{64})'/)?.[1] || '';
assert.ok(PINNED_CERT_SHA256, 'Beklenen imza parmak izi kodda bulunmalı');

const {
  assertVersionCodeNotDowngraded,
  createApkReleaseMetadata,
  parseVersionInfoFromManifest,
  patchBinaryAndroidManifest,
  readShellEntries,
} = await import('./build-apk.mjs');

function loadApkUnderTest(): { apkBuf: Buffer; release: any } {
  if (fs.existsSync(REAL_APK_PATH)) {
    return {
      apkBuf: fs.readFileSync(REAL_APK_PATH),
      release: JSON.parse(fs.readFileSync(REAL_RELEASE_PATH, 'utf8')),
    };
  }
  const version = { versionCode: 30905, versionName: '3.9.5' };
  const shell = new Map<string, { name: string; method: number; data: Buffer }>();
  for (const { name, data } of readShellEntries(new Map())) shell.set(name, { name, method: 0, data });
  const manifest = shell.get('AndroidManifest.xml')!;
  manifest.data = patchBinaryAndroidManifest(manifest.data, version.versionCode, version.versionName);
  const { apkBuf, certSha256 } = buildEphemeralV2SignedApk(shell, { versionCode: version.versionCode });
  // Yalnız bu işlemde: beklenen imza, az önce üretilen tek kullanımlık anahtarınki olur. Kaynak dosya değişmez.
  registerHooks({
    load(url, context, nextLoad) {
      const loaded = nextLoad(url, context);
      if (!url.includes('/src/utils/appUpdateManifest') || !loaded.source) return loaded;
      const source = Buffer.from(loaded.source as Uint8Array).toString('utf8');
      return { ...loaded, source: source.replaceAll(PINNED_CERT_SHA256, certSha256) };
    },
  });
  return {
    apkBuf,
    release: createApkReleaseMetadata({
      apkBuffer: apkBuf,
      meta: { version: 'v' + version.versionName, buildId: 'build-' + version.versionCode, builtAt: '2026-12-09T10:00:00.000Z' },
      ...version,
      certSha256Fingerprint: certSha256,
    }),
  };
}

const usingRealApk = fs.existsSync(REAL_APK_PATH);
const { apkBuf: realApkBuf, release } = loadApkUnderTest();

// Beklenen imza yüklenmeden önce belirlensin diye uygulama kodu burada içe aktarılır.
const {
  ANDROID_APK_MIME_TYPE,
  ANDROID_APPLICATION_ID,
  APP_UPDATE_SCHEMA_VERSION,
  EXPECTED_APK_SIGNING_CERT_SHA256,
  buildWebUpdateSignature,
  compareSemverLabels,
  evaluateReleaseUpdate,
  isTrustedApkDownloadUrl,
  isTrustedIosStoreUrl,
  isValidApkPatchableVersionName,
  normalizeTrustedApkDownloadUrl,
  parseVersionCodeFromVersion,
  suggestNextApkVersion,
} = await import('../src/utils/appUpdateManifest');
const { inspectApkBuffer, parseBinaryAndroidManifest } = await import('../src/utils/apkInspector');
const {
  triggerNativeApkUpdateDownload,
  installVerifiedNativeApkFile,
  setPendingAndroidInstallState,
  getPendingAndroidInstallState,
  getAppliedReleaseId,
  setAppliedReleaseId,
} = await import('../src/services/appUpdateService');

// ============================================================================
// MINIMAL IN-MEMORY FIRESTORE MOCK FOR ISOLATED HTTP MULTI-INSTANCE TESTS
// ============================================================================
function createInMemoryFirestoreMock() {
  const docs = new Map<string, Record<string, unknown>>();

  const cloneDoc = (d: Record<string, unknown>) => JSON.parse(JSON.stringify(d)) as Record<string, unknown>;

  const makeDocRef = (col: string, id: string): any => {
    const key = `${col}/${id}`;
    return {
      path: key,
      id,
      async get() {
        const data = docs.get(key);
        return {
          exists: Boolean(data),
          id,
          data: () => (data ? cloneDoc(data) : undefined),
        };
      },
      async set(data: Record<string, unknown>) {
        docs.set(key, cloneDoc(data));
      },
      async update(data: Record<string, unknown>) {
        const prev = docs.get(key) || {};
        docs.set(key, { ...prev, ...cloneDoc(data) });
      },
      async delete() {
        docs.delete(key);
      },
    };
  };

  const adminDb: any = {
    collection(col: string) {
      return {
        doc(id: string) {
          return makeDocRef(col, id);
        },
      };
    },
    async runTransaction(fn: (tx: any) => Promise<any>) {
      const tx = {
        get: (ref: any) => ref.get(),
        set: (ref: any, data: Record<string, unknown>) => ref.set(data),
        update: (ref: any, data: Record<string, unknown>) => ref.update(data),
        delete: (ref: any) => ref.delete(),
      };
      return fn(tx);
    },
  };

  return { adminDb, docs };
}

function createSharedGcsStorageMock() {
  const objects = new Map<string, { buffer: Buffer; contentType: string; updatedAt: string }>();
  let signedIssueCount = 0;

  const adapter = {
    async upload(params: { objectPath: string; buffer: Buffer; mimeType: string; filename: string }) {
      objects.set(params.objectPath, {
        buffer: Buffer.from(params.buffer),
        contentType: params.mimeType,
        updatedAt: new Date().toISOString(),
      });
    },
    async download(objectPath: string) {
      const obj = objects.get(objectPath);
      return obj ? Buffer.from(obj.buffer) : null;
    },
    async exists(objectPath: string) {
      return objects.has(objectPath);
    },
    async getMetadata(objectPath: string) {
      const obj = objects.get(objectPath);
      if (!obj) return null;
      return { sizeBytes: obj.buffer.length, contentType: obj.contentType, updatedAt: obj.updatedAt };
    },
    async getSignedReadUrl(params: { objectPath: string; expiresAtMs: number; filename: string }) {
      if (!objects.has(params.objectPath)) return null;
      signedIssueCount += 1;
      const expSec = Math.max(60, Math.floor((params.expiresAtMs - Date.now()) / 1000));
      return `https://storage.googleapis.com/vardiya112-staging.firebasestorage.app/${params.objectPath}?X-Goog-Algorithm=GOOG4-RSA-SHA256&X-Goog-Date=20261209T150000Z&X-Goog-Expires=${expSec}&sig=${signedIssueCount}`;
    },
  };

  return { adapter, objects, getSignedIssueCount: () => signedIssueCount };
}

// Minimal browser localStorage/window/Capacitor plugin mock for testing appUpdateService client flows
function installClientEnvMock(options: {
  isNativeAndroid?: boolean;
  plugin?: Record<string, any> | null;
  openedUrls?: string[];
  fetchHandler?: (url: string) => Promise<{ ok: boolean; status: number; json: () => Promise<any> }>;
}) {
  const store = new Map<string, string>();
  const openedUrls = options.openedUrls || [];

  (globalThis as any).localStorage = {
    getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
    setItem: (k: string, v: string) => {
      store.set(k, String(v));
    },
    removeItem: (k: string) => {
      store.delete(k);
    },
    clear: () => {
      store.clear();
    },
  };

  (globalThis as any).window = {
    location: {
      protocol: 'https:',
      hostname: 'vardiya112-staging.web.app',
      origin: 'https://vardiya112-staging.web.app',
      href: 'https://vardiya112-staging.web.app/',
      replace: (url: string) => openedUrls.push(`replace:${url}`),
    },
    open: (url: string) => {
      openedUrls.push(String(url));
      return { focus: () => {} };
    },
    Capacitor: options.isNativeAndroid
      ? {
          isNativePlatform: () => true,
          getPlatform: () => 'android',
          Plugins: options.plugin ? { VardiyaAppUpdate: options.plugin } : {},
        }
      : {
          isNativePlatform: () => false,
          getPlatform: () => 'web',
          Plugins: {},
        },
  };

  if (options.fetchHandler) {
    (globalThis as any).fetch = options.fetchHandler;
  }

  return { store, openedUrls };
}

async function main() {
  console.log('\n=====================================================================');
  console.log(' VARDİYA 112 — UYGULAMA İÇİ GÜNCELLEME ALTYAPISI TEST PAKETİ');
  console.log('=====================================================================\n');

  const rootDir = process.cwd();
  console.log(usingRealApk ? '  Yayın APK’sı ile\n' : '  Hazır kabuktan üretilen deneme APK’sı ile\n');
  const realApkEntries = readZipEntriesForTest(realApkBuf);
  const realInspected = inspectApkBuffer(realApkBuf, { expectedAppId: ANDROID_APPLICATION_ID });
  assert.ok(realInspected.valid, `Mevcut APK geçerli olmalı: ${realInspected.error}`);
  assert.equal(realInspected.signingCertSha256, EXPECTED_APK_SIGNING_CERT_SHA256);
  if (usingRealApk) assert.equal(EXPECTED_APK_SIGNING_CERT_SHA256, PINNED_CERT_SHA256);

  const baseManifest: ServerAppVersionManifest = {
    ok: true,
    schemaVersion: APP_UPDATE_SCHEMA_VERSION,
    platform: 'android',
    appId: ANDROID_APPLICATION_ID,
    version: 'v3.9.5',
    versionName: '3.9.5',
    versionCode: 30905,
    buildId: 'build-30905',
    releaseId: 'rel_30905',
    releaseTitle: 'v3.9.5 Güncel',
    releaseNotes: 'Kararlı sürüm',
    builtAt: '2026-12-09T10:00:00.000Z',
    minSupportedVersionCode: 0,
    forceUpdate: false,
    iosStoreUrl: 'https://apps.apple.com/tr/app/vardiya112/id000000000',
    environment: 'development',
    apk: {
      available: true,
      objectPath: 'appReleases/android/vc30905-rel_30905/Vardiya112.apk',
      downloadUrl: 'https://storage.googleapis.com/vardiya112-staging.firebasestorage.app/appReleases/android/vc30905-rel_30905/Vardiya112.apk',
      sizeBytes: realInspected.sizeBytes,
      sha256: realInspected.sha256,
      sha256Short: realInspected.sha256Short,
      signingCertSha256: realInspected.signingCertSha256,
      contentType: ANDROID_APK_MIME_TYPE,
      updatedAt: '2026-12-09T10:00:00.000Z',
    },
    serverTime: '2026-12-09T10:00:00.000Z',
  };

  // Scenario 1: Installed version up-to-date
  await runTest('UPD-01', 'Kurulu sürüm sunucu ile güncel olduğunda güncelleme gösterilmemeli', () => {
    const res = evaluateReleaseUpdate({
      runtimePlatform: 'android',
      installedAppId: ANDROID_APPLICATION_ID,
      installedVersionName: '3.9.5',
      installedVersionCode: 30905,
      installedBuildId: 'build-30905',
      installedSigningCertSha256: EXPECTED_APK_SIGNING_CERT_SHA256,
      serverManifest: baseManifest,
      cloudRelease: null,
    });
    assert.equal(res.hasUpdate, false);
    assert.equal(res.reason, null);
  });

  // Scenario 2: Newer versionCode offered with size, SHA-256, cert, notes
  await runTest('UPD-02', 'Daha yüksek versionCode yayınlandığında zorunlu ve isteğe bağlı güncelleme bilgileri doğru dönmeli', () => {
    const newerManifest: ServerAppVersionManifest = {
      ...baseManifest,
      version: 'v3.9.6',
      versionName: '3.9.6',
      versionCode: 30906,
      releaseId: 'rel_30906',
      releaseTitle: 'v3.9.6 Nöbet İyileştirmeleri',
      releaseNotes: 'Gelişmiş bildirim ve hata düzeltmeleri',
      forceUpdate: false,
    };
    const res = evaluateReleaseUpdate({
      runtimePlatform: 'android',
      installedAppId: ANDROID_APPLICATION_ID,
      installedVersionName: '3.9.5',
      installedVersionCode: 30905,
      installedBuildId: 'build-30905',
      installedSigningCertSha256: EXPECTED_APK_SIGNING_CERT_SHA256,
      serverManifest: newerManifest,
      cloudRelease: null,
    });
    assert.equal(res.hasUpdate, true);
    assert.equal(res.latestVersionCode, 30906);
    assert.equal(res.apkSha256, realInspected.sha256);
    assert.equal(res.apkSizeBytes, realInspected.sizeBytes);
    assert.equal(res.signingCertSha256, EXPECTED_APK_SIGNING_CERT_SHA256);
    assert.equal(res.forceUpdate, false);
    assert.equal(res.releaseNotes, 'Gelişmiş bildirim ve hata düzeltmeleri');
  });

  // Scenario 3: Equal or lower versionCode rejected
  await runTest('UPD-03', 'Eşit veya daha düşük versionCode Android güncellemesi olarak önerilmemeli ve build-apk downgrade engellemeli', () => {
    const olderRes = evaluateReleaseUpdate({
      runtimePlatform: 'android',
      installedAppId: ANDROID_APPLICATION_ID,
      installedVersionName: '3.9.5',
      installedVersionCode: 30905,
      installedBuildId: 'build-30905',
      installedSigningCertSha256: EXPECTED_APK_SIGNING_CERT_SHA256,
      serverManifest: { ...baseManifest, version: 'v3.9.4', versionName: '3.9.4', versionCode: 30904 },
      cloudRelease: null,
    });
    assert.equal(olderRes.hasUpdate, false);
    assert.throws(
      () => assertVersionCodeNotDowngraded(30904, { versionCode: 30905 }, false),
      /downgrade blocked/i
    );
  });

  // Scenario 4: minSupportedVersionCode forces update
  await runTest('UPD-04', 'minSupportedVersionCode kurulu sürümden yüksekse zorunlu güncelleme (forceUpdate=true) uygulanmalı', () => {
    const res = evaluateReleaseUpdate({
      runtimePlatform: 'android',
      installedAppId: ANDROID_APPLICATION_ID,
      installedVersionName: '3.9.3',
      installedVersionCode: 30903,
      installedBuildId: 'build-30903',
      installedSigningCertSha256: EXPECTED_APK_SIGNING_CERT_SHA256,
      serverManifest: {
        ...baseManifest,
        version: 'v3.9.6',
        versionName: '3.9.6',
        versionCode: 30906,
        minSupportedVersionCode: 30905,
        forceUpdate: false,
      },
      cloudRelease: null,
    });
    assert.equal(res.hasUpdate, true);
    assert.equal(res.requiresMinVersionUpdate, true);
    assert.equal(res.forceUpdate, true);

    // Ensure AppUpdateBanner prevents dismiss on forceUpdate
    const bannerSrc = fs.readFileSync(path.join(rootDir, 'src/components/AppUpdateBanner.tsx'), 'utf8');
    const forceBlockIdx = bannerSrc.indexOf('if (update.forceUpdate && !isCompleted)');
    const dismissBtnIdx = bannerSrc.indexOf('update.dismissBanner');
    assert.ok(forceBlockIdx !== -1 && dismissBtnIdx > forceBlockIdx, 'Force update modalında kapatma butonu olmamalı');
  });

  // Scenario 5: Wrong appId rejected
  await runTest('UPD-05', 'Yanlış applicationId içeren manifesto ve APK ikilisi reddedilmeli', () => {
    const evalWrongId = evaluateReleaseUpdate({
      runtimePlatform: 'android',
      installedAppId: ANDROID_APPLICATION_ID,
      installedVersionName: '3.9.4',
      installedVersionCode: 30904,
      installedBuildId: 'build-30904',
      installedSigningCertSha256: EXPECTED_APK_SIGNING_CERT_SHA256,
      serverManifest: {
        ...baseManifest,
        appId: 'com.evil.spoofed.vardiya',
        versionCode: 30906,
      },
      cloudRelease: null,
    });
    assert.equal(evalWrongId.hasUpdate, false);
    assert.ok(evalWrongId.blockedReason?.includes('applicationId'));

    const wrongPkgApk = buildEphemeralV2SignedApk(realApkEntries, {
      versionCode: 30906,
      packageOverride: 'com.tufanuysal.otherapp11',
    });
    const inspectedWrong = inspectApkBuffer(wrongPkgApk.apkBuf, { expectedAppId: ANDROID_APPLICATION_ID });
    assert.equal(inspectedWrong.valid, false);
    assert.ok(inspectedWrong.error?.includes('uygulama kimliği'));
  });

  // Scenario 6: SHA-256 mismatch & temp .part file cleanup contract
  await runTest('UPD-06', 'SHA-256 uyuşmazlığında güncelleme durdurulmalı ve native plugin geçici .part dosyasını temizlemeli', async () => {
    // Manifest missing full 64-char sha256 blocked
    const evalShortSha = evaluateReleaseUpdate({
      runtimePlatform: 'android',
      installedAppId: ANDROID_APPLICATION_ID,
      installedVersionName: '3.9.4',
      installedVersionCode: 30904,
      installedBuildId: 'build-30904',
      installedSigningCertSha256: EXPECTED_APK_SIGNING_CERT_SHA256,
      serverManifest: {
        ...baseManifest,
        versionCode: 30906,
        apk: { ...baseManifest.apk, sha256: 'abc123' },
      },
      cloudRelease: null,
    });
    assert.equal(evalShortSha.hasUpdate, false);

    // Client bridge rejects native SHA256 mismatch error cleanly
    installClientEnvMock({
      isNativeAndroid: true,
      plugin: {
        downloadAndVerifyApk: async () => {
          throw Object.assign(new Error('SHA-256 bütünlük doğrulaması başarısız.'), {
            code: 'CHECKSUM_MISMATCH',
          });
        },
        cleanupOldApks: async () => ({ deletedCount: 1 }),
      },
    });
    const res = await triggerNativeApkUpdateDownload({
      apkDownloadUrl: 'https://vardiya112-staging.web.app/api/apk/download/Vardiya112.apk',
      versionCode: 30906,
      apkSizeBytes: realInspected.sizeBytes,
      apkSha256: realInspected.sha256,
      signingCertSha256: EXPECTED_APK_SIGNING_CERT_SHA256,
    });
    assert.equal(res.outcome, 'error');
    assert.equal(res.errorCode, 'CHECKSUM_MISMATCH');

    // Structural check on Java plugin: deletes partFile in catch/finally & verifies SHA-256 + size
    const javaPluginSrc = fs.readFileSync(
      path.join(rootDir, 'android/app/src/main/java/com/tufanuysal/vardiya112/VardiyaAppUpdatePlugin.java'),
      'utf8'
    );
    assert.ok(javaPluginSrc.includes('deleteQuietly(partFile)'), 'Java plugin indirme hatasında partFile silmeli');
    assert.ok(javaPluginSrc.includes('MessageDigest.getInstance("SHA-256")'), 'Java plugin SHA-256 doğrulaması yapmalı');
  });

  // Scenario 7: Signing certificate mismatch blocked & no uninstall message
  await runTest('UPD-07', 'İmza sertifikası uyuşmazlığında güncelleme durdurulmalı ve eski uygulamayı kaldırma önerisi bulunmamalı', () => {
    const mismatchedCert = 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA';
    const evalWrongCert = evaluateReleaseUpdate({
      runtimePlatform: 'android',
      installedAppId: ANDROID_APPLICATION_ID,
      installedVersionName: '3.9.4',
      installedVersionCode: 30904,
      installedBuildId: 'build-30904',
      installedSigningCertSha256: EXPECTED_APK_SIGNING_CERT_SHA256,
      serverManifest: {
        ...baseManifest,
        versionCode: 30906,
        apk: { ...baseManifest.apk, signingCertSha256: mismatchedCert },
      },
      cloudRelease: null,
    });
    assert.equal(evalWrongCert.hasUpdate, false);
    assert.ok(evalWrongCert.blockedReason?.includes('imza sertifikası'));

    const wrongKeyApk = buildEphemeralV2SignedApk(realApkEntries, { versionCode: 30906 });
    const inspectedWrongCert = inspectApkBuffer(wrongKeyApk.apkBuf, {
      expectedAppId: ANDROID_APPLICATION_ID,
      expectedSigningCertSha256: EXPECTED_APK_SIGNING_CERT_SHA256,
    });
    assert.equal(inspectedWrongCert.valid, false);
    assert.ok(inspectedWrongCert.error?.includes('imza sertifikası'));

    const bannerSrc = fs.readFileSync(path.join(rootDir, 'src/components/AppUpdateBanner.tsx'), 'utf8');
    assert.ok(
      !/eski.*kaldır|uygulamayı kaldır/i.test(bannerSrc),
      'AppUpdateBanner asla mevcut uygulamayı kaldırmayı önermemeli'
    );
  });

  // Scenario 8: Corrupted ZIP / invalid manifest / unsigned APK rejected
  await runTest('UPD-08', 'Bozuk ZIP, geçersiz AndroidManifest ve imzasız APK ikilileri reddedilmeli', () => {
    const corrupt = inspectApkBuffer(Buffer.from('NOT_A_VALID_ZIP_FILE_AT_ALL_0000000000'), {
      expectedAppId: ANDROID_APPLICATION_ID,
    });
    assert.equal(corrupt.valid, false);

    const unsignedApk = buildEphemeralV2SignedApk(realApkEntries, {
      versionCode: 30906,
      signV2: false,
    });
    const inspectedUnsigned = inspectApkBuffer(unsignedApk.apkBuf, {
      expectedAppId: ANDROID_APPLICATION_ID,
    });
    assert.equal(inspectedUnsigned.valid, false);
    assert.ok(inspectedUnsigned.error?.includes('imza doğrulaması'));
  });

  // Scenario 9: Truncated download & invalid manifest metadata blocked
  await runTest('UPD-09', 'Yarım kalmış indirme boyutu ve eksik manifesto alanları engellenmeli', () => {
    const zeroSizeEval = evaluateReleaseUpdate({
      runtimePlatform: 'android',
      installedAppId: ANDROID_APPLICATION_ID,
      installedVersionName: '3.9.4',
      installedVersionCode: 30904,
      installedBuildId: 'build-30904',
      installedSigningCertSha256: EXPECTED_APK_SIGNING_CERT_SHA256,
      serverManifest: {
        ...baseManifest,
        versionCode: 30906,
        apk: { ...baseManifest.apk, sizeBytes: 0 },
      },
      cloudRelease: null,
    });
    assert.equal(zeroSizeEval.hasUpdate, false);

    const javaPluginSrc = fs.readFileSync(
      path.join(rootDir, 'android/app/src/main/java/com/tufanuysal/vardiya112/VardiyaAppUpdatePlugin.java'),
      'utf8'
    );
    assert.ok(
      javaPluginSrc.includes('downloaded != expectedSizeBytes'),
      'Java plugin eksik/yarım indirmeleri byte uzunluğu ile engellemeli'
    );
  });

  // Scenario 10: Untrusted / plain HTTP URLs rejected client + server
  await runTest('UPD-10', 'Düz HTTP, IP adresi, localhost ve yetkisiz alan adı indirme URLleri engellenmeli', async () => {
    const badUrls = [
      'http://vardiya112-staging.web.app/api/apk/download/Vardiya112.apk',
      'http://storage.googleapis.com/bucket/Vardiya112.apk',
      'https://evil.example.com/Vardiya112.apk',
      'https://127.0.0.1/Vardiya112.apk',
      'https://localhost/Vardiya112.apk',
      'https://192.168.1.50/Vardiya112.apk',
      'javascript:alert(1)',
    ];
    for (const u of badUrls) {
      assert.equal(isTrustedApkDownloadUrl(u), false, `Güvensiz URL reddedilmeli: ${u}`);
    }

    assert.equal(
      isTrustedApkDownloadUrl('https://storage.googleapis.com/vardiya112-staging.firebasestorage.app/x.apk'),
      true
    );
    assert.equal(
      isTrustedApkDownloadUrl('https://drive.usercontent.google.com/download?id=abc123XYZ&export=download&confirm=t'),
      false
    );
    assert.equal(
      normalizeTrustedApkDownloadUrl('https://drive.google.com/file/d/abc123XYZ/view'),
      ''
    );

    installClientEnvMock({ isNativeAndroid: true, plugin: {} });
    const httpRes = await triggerNativeApkUpdateDownload({
      apkDownloadUrl: 'http://vardiya112-staging.web.app/api/apk/download/Vardiya112.apk',
      versionCode: 30906,
      apkSizeBytes: 1000,
      apkSha256: realInspected.sha256,
      signingCertSha256: EXPECTED_APK_SIGNING_CERT_SHA256,
    });
    assert.equal(httpRes.outcome, 'error');
    assert.equal(httpRes.errorCode, 'UNTRUSTED_URL');
  });

  // Scenario 11: Download cancel, permission missing & installer cancel handling
  await runTest('UPD-11', 'İndirme iptali, REQUEST_INSTALL_PACKAGES izin eksikliği ve sistem yükleyici iptali doğru yönetilmeli', async () => {
    // 11a: Cancelled download
    installClientEnvMock({
      isNativeAndroid: true,
      plugin: {
        downloadAndVerifyApk: async () => {
          throw Object.assign(new Error('Kullanıcı tarafından iptal edildi'), { code: 'CANCELLED' });
        },
      },
    });
    const cancelRes = await triggerNativeApkUpdateDownload({
      apkDownloadUrl: 'https://vardiya112-staging.web.app/api/apk/download/Vardiya112.apk',
      versionCode: 30906,
      apkSizeBytes: realInspected.sizeBytes,
      apkSha256: realInspected.sha256,
      signingCertSha256: EXPECTED_APK_SIGNING_CERT_SHA256,
    });
    assert.equal(cancelRes.outcome, 'cancelled');

    // 11b: Permission required (REQUEST_INSTALL_PACKAGES = false)
    installClientEnvMock({
      isNativeAndroid: true,
      plugin: {
        canRequestPackageInstalls: async () => ({ granted: false }),
        downloadAndVerifyApk: async () => ({
          verified: true,
          filePath: '/data/user/0/com.tufanuysal.vardiya112/files/updates/Vardiya112.apk',
          fileName: 'Vardiya112.apk',
          sizeBytes: realInspected.sizeBytes,
          sha256: realInspected.sha256,
          signingCertSha256: EXPECTED_APK_SIGNING_CERT_SHA256,
          appId: ANDROID_APPLICATION_ID,
          versionCode: 30906,
          versionName: '3.9.6',
        }),
        installVerifiedApk: async () => {
          throw new Error('Should not launch installer when permission is false');
        },
      },
    });
    const permRes = await triggerNativeApkUpdateDownload({
      apkDownloadUrl: 'https://vardiya112-staging.web.app/api/apk/download/Vardiya112.apk',
      versionCode: 30906,
      apkSizeBytes: realInspected.sizeBytes,
      apkSha256: realInspected.sha256,
      signingCertSha256: EXPECTED_APK_SIGNING_CERT_SHA256,
    });
    assert.equal(permRes.outcome, 'permission_required');

    // 11c: System installer launched then cancelled by user
    installClientEnvMock({
      isNativeAndroid: true,
      plugin: {
        canRequestPackageInstalls: async () => ({ granted: true }),
        installVerifiedApk: async () => ({ launched: true, cancelled: true, resultCode: 0 }),
      },
    });
    const instCancel = await installVerifiedNativeApkFile('/tmp/verified.apk');
    assert.equal(instCancel.outcome, 'installer_cancelled');
  });

  // Scenario 12: Download completion does NOT mark completed until post-install versionCode advances
  await runTest('UPD-12', 'İndirme bittiğinde güncelleme tamamlandı sayılmamalı; yalnız yeni versionCode kurulduğunda tamamlanmalı', async () => {
    installClientEnvMock({
      isNativeAndroid: true,
      plugin: {
        canRequestPackageInstalls: async () => ({ granted: true }),
        downloadAndVerifyApk: async () => ({
          verified: true,
          filePath: '/data/user/0/com.tufanuysal.vardiya112/files/updates/Vardiya112.apk',
          fileName: 'Vardiya112.apk',
          sizeBytes: realInspected.sizeBytes,
          sha256: realInspected.sha256,
          signingCertSha256: EXPECTED_APK_SIGNING_CERT_SHA256,
          appId: ANDROID_APPLICATION_ID,
          versionCode: 30906,
          versionName: '3.9.6',
        }),
        installVerifiedApk: async () => ({ launched: true, cancelled: false, resultCode: -1 }),
      },
    });

    setAppliedReleaseId('');
    setPendingAndroidInstallState(null);

    const execRes = await triggerNativeApkUpdateDownload({
      apkDownloadUrl: 'https://vardiya112-staging.web.app/api/apk/download/Vardiya112.apk',
      releaseId: 'rel_30906',
      versionCode: 30906,
      apkSizeBytes: realInspected.sizeBytes,
      apkSha256: realInspected.sha256,
      signingCertSha256: EXPECTED_APK_SIGNING_CERT_SHA256,
    });

    // Must be 'installing' (pending completion) and NOT already applied!
    assert.equal(execRes.outcome, 'installing');
    assert.equal(getAppliedReleaseId(), '');
    const pending = getPendingAndroidInstallState();
    assert.ok(pending && pending.targetVersionCode === 30906);

    const hookSrc = fs.readFileSync(path.join(rootDir, 'src/hooks/useAppUpdate.ts'), 'utf8');
    assert.ok(
      hookSrc.includes('info.versionCode >= pending.targetVersionCode'),
      'Hook, Android kurulu sürümü gerçekten yükseldiğinde completed durumuna geçmeli'
    );
  });

  // Scenario 13: Cloud Run Multi-Instance GCS APK Distribution & Signed URL Refresh & Missing GCS Handling
  await runTest('UPD-13', 'Çoklu Cloud Run instance (GCS upload, manifest dağıtımı, Signed URL yenileme, eksik GCS engeli, sürüm düşürme engeli)', async () => {
    const {
      app,
      setServerAdminTestOverrides,
      clearLocalRateLimitBucketsForTests,
    } = await import('../server');

    const { adminDb, docs } = createInMemoryFirestoreMock();
    const gcs = createSharedGcsStorageMock();

    // Seed older release versionCode=30900 so uploading real Vardiya112.apk succeeds!
    docs.set('appMeta/release', {
      schemaVersion: 2,
      platform: 'android',
      appId: ANDROID_APPLICATION_ID,
      version: 'v3.9.0',
      versionName: '3.9.0',
      versionCode: 30900,
      buildId: 'build-30900',
      releaseId: 'rel_30900',
      releaseTitle: 'Eski Sürüm',
      releaseNotes: '',
      minSupportedVersionCode: 0,
      forceUpdate: false,
      apkDownloadUrl: 'https://storage.googleapis.com/old.apk',
      apkObjectPath: 'appReleases/android/vc30900/Vardiya112.apk',
      apkSizeBytes: 5000000,
      apkSha256: 'a'.repeat(64),
      signingCertSha256: EXPECTED_APK_SIGNING_CERT_SHA256,
    });

    const superToken = 'test-superadmin-id-token-0000000000000000000000001';
    const normalUserToken = 'test-normaluser-id-token-0000000000000000000000002';

    process.env.USE_GCS_SIGNED_URL_REDIRECT = 'true';
    process.env.ENFORCE_APP_CHECK = 'false';

    setServerAdminTestOverrides({
      firestoreProjectId: 'demo-vardiya112',
      adminDb,
      appReleaseStorageAdapter: gcs.adapter,
      verifyIdToken: async (tok) => {
        if (tok === superToken) {
          return {
            uid: 'uid-super-test',
            email: 'superadmin@vardiya112.test',
            emailVerified: true,
            rawToken: tok,
          };
        }
        if (tok === normalUserToken) {
          return {
            uid: 'uid-normal-test',
            email: 'personel@vardiya112.test',
            emailVerified: true,
            rawToken: tok,
          };
        }
        return null;
      },
    });

    clearLocalRateLimitBucketsForTests();
    const serverA = http.createServer(app);
    await new Promise<void>((resolve) => serverA.listen(0, '127.0.0.1', resolve));
    const portA = (serverA.address() as any).port;
    const baseUrlA = `http://127.0.0.1:${portA}`;

    try {
      // 13a: Non-Super-Admin upload MUST be rejected 403
      const forbidResp = await fetch(`${baseUrlA}/api/app-releases/android/upload`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${normalUserToken}`,
          'X-Requested-With': 'Vardiya112Client',
          'Content-Type': ANDROID_APK_MIME_TYPE,
        },
        body: realApkBuf,
      });
      assert.equal(forbidResp.status, 403, 'Ana yönetici olmayan kullanıcı APK yükleyememeli');

      // 13b: Corrupted binary upload rejected 400
      const badBinResp = await fetch(`${baseUrlA}/api/app-releases/android/upload`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${superToken}`,
          'X-Requested-With': 'Vardiya112Client',
          'Content-Type': ANDROID_APK_MIME_TYPE,
        },
        body: Buffer.from('CORRUPT_NOT_AN_APK_BINARY_DATA_000000000000000000'),
      });
      assert.equal(badBinResp.status, 400, 'Bozuk APK dosyası reddedilmeli');

      // 13c: Wrong signing cert APK rejected 409
      const wrongCertApk = buildEphemeralV2SignedApk(realApkEntries, { versionCode: 30906 });
      const wrongCertResp = await fetch(`${baseUrlA}/api/app-releases/android/upload`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${superToken}`,
          'X-Requested-With': 'Vardiya112Client',
          'Content-Type': ANDROID_APK_MIME_TYPE,
        },
        body: wrongCertApk.apkBuf,
      });
      assert.equal(wrongCertResp.status, 409, 'Farklı imza sertifikalı APK yüklemesi reddedilmeli');

      // 13d: Valid signed Vardiya112.apk above the seeded version succeeds (200) & stores in shared GCS + Firestore
      const uploadResp = await fetch(`${baseUrlA}/api/app-releases/android/upload`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${superToken}`,
          'X-Requested-With': 'Vardiya112Client',
          'Content-Type': ANDROID_APK_MIME_TYPE,
          'X-Release-Title': encodeURIComponent(`Test ${release.version} Yayını`),
          'X-Release-Notes': encodeURIComponent('Cloud Run GCS Çoklu Instance Testi'),
          'X-Release-Meta-Encoding': 'uri',
          'X-Force-Update': 'true',
          'X-Min-Supported-Version-Code': '30902',
          'X-Ios-Store-Url': 'https://apps.apple.com/tr/app/vardiya112/id123456789',
        },
        body: realApkBuf,
      });
      assert.equal(uploadResp.status, 200, `Geçerli APK yüklemesi 200 dönmeli (aldı: ${uploadResp.status})`);
      const uploadJson = (await uploadResp.json()) as any;
      assert.equal(uploadJson.ok, true);
      assert.equal(uploadJson.versionCode, release.versionCode);
      assert.equal(uploadJson.apk.sha256, realInspected.sha256);
      assert.equal(uploadJson.apk.sizeBytes, realInspected.sizeBytes);
      assert.ok(gcs.objects.has(uploadJson.objectPath), 'APK nesnesi Cloud Storage içinde bulunmalı');

      // 13e: Re-uploading equal versionCode blocked 409
      const dupResp = await fetch(`${baseUrlA}/api/app-releases/android/upload`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${superToken}`,
          'X-Requested-With': 'Vardiya112Client',
          'Content-Type': ANDROID_APK_MIME_TYPE,
        },
        body: realApkBuf,
      });
      assert.equal(dupResp.status, 409, 'Aynı veya daha düşük versionCode tekrar yüklenememeli');

      // 13f: Multi-instance read (simulating fresh Instance B reading shared Firestore + GCS!)
      const manifestResp = await fetch(`${baseUrlA}/api/app-version?platform=android`);
      assert.equal(manifestResp.status, 200);
      const manifest = (await manifestResp.json()) as ServerAppVersionManifest;
      assert.equal(manifest.versionCode, release.versionCode);
      assert.equal(manifest.minSupportedVersionCode, 30902);
      assert.equal(manifest.apk.available, true);
      assert.equal(manifest.apk.sha256, realInspected.sha256);
      assert.ok(manifest.apk.downloadUrl.startsWith('https://storage.googleapis.com/'));

      // 13g: Refresh Signed URL returns fresh signature
      const beforeSigCount = gcs.getSignedIssueCount();
      const refreshResp = await fetch(`${baseUrlA}/api/app-releases/refresh-url`);
      assert.equal(refreshResp.status, 200);
      const refreshJson = (await refreshResp.json()) as any;
      assert.equal(refreshJson.ok, true);
      assert.ok(gcs.getSignedIssueCount() > beforeSigCount, 'refresh-url yeni imzalı URL üretmeli');

      // 13h: Download endpoint redirects to GCS Signed URL (302) AND ?stream=1 streams exact bytes with headers
      const redirectResp = await fetch(`${baseUrlA}/api/apk/download/release/${uploadJson.releaseId}/Vardiya112.apk`, {
        redirect: 'manual',
      });
      assert.equal(redirectResp.status, 302);
      assert.ok(redirectResp.headers.get('location')?.startsWith('https://storage.googleapis.com/'));

      const streamResp = await fetch(
        `${baseUrlA}/api/apk/download/release/${uploadJson.releaseId}/Vardiya112.apk?stream=1`
      );
      assert.equal(streamResp.status, 200);
      assert.equal(streamResp.headers.get('content-type'), ANDROID_APK_MIME_TYPE);
      assert.equal(streamResp.headers.get('content-length'), String(realInspected.sizeBytes));
      assert.equal(streamResp.headers.get('x-content-type-options'), 'nosniff');
      const streamedBuf = Buffer.from(await streamResp.arrayBuffer());
      assert.equal(
        crypto.createHash('sha256').update(streamedBuf).digest('hex'),
        realInspected.sha256
      );

      // 13i: Delete GCS object -> manifest MUST report apk.available=false & download returns 404!
      gcs.objects.delete(uploadJson.objectPath);
      const missingManifestResp = await fetch(`${baseUrlA}/api/app-version?platform=android`);
      const missingManifest = (await missingManifestResp.json()) as ServerAppVersionManifest;
      assert.equal(
        missingManifest.apk.available,
        false,
        'GCS nesnesi yoksa manifesto apk.available=false dönmeli'
      );
      const missingDlResp = await fetch(
        `${baseUrlA}/api/apk/download/release/${uploadJson.releaseId}/Vardiya112.apk`
      );
      assert.equal(missingDlResp.status, 404, 'GCS nesnesi yoksa indirme 404 dönmeli');

      // 13j: Publish invalid HTTP URL via /api/app-releases/publish rejected 400
      const badPublishResp = await fetch(`${baseUrlA}/api/app-releases/publish`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${superToken}`,
          'X-Requested-With': 'Vardiya112Client',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          version: 'v3.9.9',
          versionCode: 30909,
          buildId: 'b30909',
          apkDownloadUrl: 'http://insecure.example.com/Vardiya112.apk',
          apkSha256: realInspected.sha256,
          apkSizeBytes: realInspected.sizeBytes,
        }),
      });
      assert.equal(badPublishResp.status, 400);
    } finally {
      setServerAdminTestOverrides(null);
      await new Promise<void>((resolve) => serverA.close(() => resolve()));
    }
  });

  // Scenario 14: iOS never uses APK, strictly uses App Store / TestFlight
  await runTest('UPD-14', 'iOS platformu kesinlikle APK indirmemeli ve yalnızca App Store / TestFlight kullanmalı', () => {
    assert.equal(isTrustedIosStoreUrl('https://apps.apple.com/app/id123'), true);
    assert.equal(isTrustedIosStoreUrl('https://testflight.apple.com/join/abc'), true);
    assert.equal(isTrustedIosStoreUrl('https://storage.googleapis.com/Vardiya112.apk'), false);
    assert.equal(isTrustedIosStoreUrl('http://apps.apple.com/app/id123'), false);

    const iosUpdate = evaluateReleaseUpdate({
      runtimePlatform: 'ios',
      installedAppId: ANDROID_APPLICATION_ID,
      installedVersionName: '3.9.5',
      installedVersionCode: 30905,
      installedBuildId: 'build-30905',
      serverManifest: {
        ...baseManifest,
        platform: 'all',
        version: 'v3.9.6',
        versionName: '3.9.6',
        versionCode: 30906,
        iosStoreUrl: 'https://apps.apple.com/tr/app/vardiya112/id123456',
      },
      cloudRelease: null,
    });
    assert.equal(iosUpdate.hasUpdate, true);
    assert.equal(iosUpdate.apkDownloadUrl, '');
    assert.equal(iosUpdate.iosStoreUrl, 'https://apps.apple.com/tr/app/vardiya112/id123456');

    const iosWithoutStore = evaluateReleaseUpdate({
      runtimePlatform: 'ios',
      installedAppId: ANDROID_APPLICATION_ID,
      installedVersionName: '3.9.5',
      installedVersionCode: 30905,
      installedBuildId: 'build-30905',
      serverManifest: {
        ...baseManifest,
        version: 'v3.9.6',
        versionName: '3.9.6',
        versionCode: 30906,
        iosStoreUrl: '',
      },
      cloudRelease: null,
    });
    assert.equal(iosWithoutStore.hasUpdate, false);
  });

  // Scenario 15: Web/PWA SW & buildId refresh + Native Android / Storage Rules / build-apk checks
  await runTest('UPD-15', 'Web/PWA Service Worker güncellemesi, build-apk metadata üretimi, Storage Rules ve Android Gradle/Manifest uyumluluğu', () => {
    const webSwRes = evaluateReleaseUpdate({
      runtimePlatform: 'web',
      installedAppId: ANDROID_APPLICATION_ID,
      installedVersionName: '3.9.5',
      installedVersionCode: 30905,
      installedBuildId: 'build-30905',
      hasSwRefresh: true,
      serverManifest: baseManifest,
      cloudRelease: null,
    });
    assert.equal(webSwRes.hasUpdate, true);
    assert.equal(webSwRes.reason, 'sw');

    // build-apk.mjs metadata helper verification
    const parsed = parseVersionInfoFromManifest({ version: 'v3.9.5', versionCode: 30905 });
    assert.equal(parsed.versionCode, 30905);
    assert.equal(parsed.versionName5, '3.9.5');
    const releaseMeta = createApkReleaseMetadata({
      apkBuffer: realApkBuf,
      meta: { version: release.version, buildId: 'test-b1', builtAt: '2026-12-09T12:00:00Z' },
      versionCode: release.versionCode,
      versionName: release.versionName,
      certSha256Fingerprint: 'CE:D5:1E:CA:DE:42:59:32:C0:21:0E:32:8D:92:24:D0:81:65:56:CA:95:8B:1E:9C:53:84:95:8F:A3:D5:0A:E2',
    });
    assert.equal(releaseMeta.sha256, realInspected.sha256);
    assert.equal(releaseMeta.signingCertSha256, PINNED_CERT_SHA256);

    // Storage rules & Firestore rules checks
    const storageRules = fs.readFileSync(path.join(rootDir, 'storage.rules'), 'utf8');
    assert.ok(storageRules.includes('match /appReleases/{allPaths=**}'));
    const firestoreRules = fs.readFileSync(path.join(rootDir, 'firestore.rules'), 'utf8');
    const releaseRules = firestoreRules.split('match /appMeta/{docId}')[1].split('allow delete:')[0];
    assert.match(releaseRules, /request\.resource\.data\.versionCode\s*>=\s*resource\.data\.get\('versionCode',\s*0\)/);
    assert.match(releaseRules, /request\.resource\.data\.versionCode\s*>\s*resource\.data\.get\('versionCode',\s*0\)/);

    // Android manifest / file_paths / MainActivity / build.gradle invariants
    const buildGradle = fs.readFileSync(path.join(rootDir, 'android/app/build.gradle'), 'utf8');
    assert.ok(buildGradle.includes('applicationId "com.tufanuysal.vardiya112"'));
    const nativeCode = Number(buildGradle.match(/^\s*versionCode\s+(\d+)\s*$/m)?.[1]);
    const nativeName = buildGradle.match(/^\s*versionName\s+"([^"]+)"/m)?.[1];
    assert.ok(nativeName && nativeCode > 0);
    assert.equal(nativeCode, parseVersionCodeFromVersion(nativeName));
    assert.ok(nativeCode >= release.versionCode, 'Gradle varsayılanı mevcut APK sürümünden eski olmamalı');

    const androidManifest = fs.readFileSync(path.join(rootDir, 'android/app/src/main/AndroidManifest.xml'), 'utf8');
    assert.ok(androidManifest.includes('android.permission.REQUEST_INSTALL_PACKAGES'));
    assert.ok(androidManifest.includes('android.intent.action.INSTALL_PACKAGE'));

    const filePathsXml = fs.readFileSync(path.join(rootDir, 'android/app/src/main/res/xml/file_paths.xml'), 'utf8');
    assert.ok(filePathsXml.includes('apk_updates'));
    assert.ok(!filePathsXml.includes('<external-path'), 'Geniş external-path kaldırılmış olmalı');

    const mainActivity = fs.readFileSync(
      path.join(rootDir, 'android/app/src/main/java/com/tufanuysal/vardiya112/MainActivity.java'),
      'utf8'
    );
    assert.ok(mainActivity.includes('registerPlugin(VardiyaAppUpdatePlugin.class)'));

    // Version parser & semver helper sanity checks
    assert.equal(parseVersionCodeFromVersion('v3.9.5'), 30905);
    assert.ok(compareSemverLabels('v3.10.0', 'v3.9.5') > 0);
  });

  // Ensure shiftEngine.ts is untouched and binary AndroidManifest parser matches build
  await runTest('UPD-16', 'Mevcut APK ikili AndroidManifest değerleri doğrulanmalı', () => {
    const manifestEntry = realApkEntries.get('AndroidManifest.xml');
    assert.ok(manifestEntry);
    const parsed = parseBinaryAndroidManifest(manifestEntry.data);
    assert.equal(parsed.appId, ANDROID_APPLICATION_ID);
    assert.equal(parsed.versionCode, release.versionCode);
    assert.equal(parsed.versionName, release.versionName);
    assert.equal(release.version, 'v' + parsed.versionName);
    assert.equal(release.appId, ANDROID_APPLICATION_ID);
    assert.equal(release.sizeBytes, realApkBuf.length);
    assert.equal(release.sha256, realInspected.sha256);
    assert.equal(release.signingCertSha256, EXPECTED_APK_SIGNING_CERT_SHA256);
  });

  // Scenario 17: Crash / app-kill / device-reboot recovery & Gradle release signing / ProGuard hygiene
  await runTest('UPD-17', 'Çökme/yeniden başlatma sonrası doğrulanmış APK kurtarma, yetim .part temizliği ve Gradle release imza yapılandırması doğrulanmalı', async () => {
    const svc = await import('../src/services/appUpdateService');

    // 17a: Valid existing APK recovered cleanly without re-download
    installClientEnvMock({
      isNativeAndroid: true,
      plugin: {
        verifyExistingApkFile: async (opts: any) => ({
          valid: true,
          filePath: opts.filePath,
          fileName: 'Vardiya112-vc30906-rel_30906.apk',
          sizeBytes: realInspected.sizeBytes,
          sha256: realInspected.sha256,
          signingCertSha256: EXPECTED_APK_SIGNING_CERT_SHA256,
          appId: ANDROID_APPLICATION_ID,
          versionCode: 30906,
          versionName: '3.9.6',
        }),
      },
    });
    svc.setPendingAndroidInstallState({
      targetVersionCode: 30906,
      targetVersionName: '3.9.6',
      releaseId: 'rel_30906',
      filePath: '/data/user/0/com.tufanuysal.vardiya112/files/updates/Vardiya112-vc30906-rel_30906.apk',
      expectedSizeBytes: realInspected.sizeBytes,
      expectedSha256: realInspected.sha256,
      expectedSigningCertSha256: EXPECTED_APK_SIGNING_CERT_SHA256,
      startedAt: Date.now(),
    });
    const pendingBefore = svc.getPendingAndroidInstallState();
    assert.equal(pendingBefore?.expectedSizeBytes, realInspected.sizeBytes);
    assert.equal(pendingBefore?.expectedSha256, realInspected.sha256);

    const recovered = await svc.verifyExistingNativeApkFile({
      filePath: pendingBefore!.filePath!,
      expectedVersionCode: pendingBefore!.targetVersionCode,
      expectedSizeBytes: pendingBefore!.expectedSizeBytes,
      expectedSha256: pendingBefore!.expectedSha256,
      expectedSigningCertSha256: pendingBefore!.expectedSigningCertSha256,
    });
    assert.equal(recovered.valid, true);

    // 17b: Corrupted or missing file rejected cleanly
    installClientEnvMock({
      isNativeAndroid: true,
      plugin: {
        verifyExistingApkFile: async () => ({ valid: false, reason: 'SHA256_MISMATCH' }),
      },
    });
    const rejected = await svc.verifyExistingNativeApkFile({
      filePath: pendingBefore!.filePath!,
      expectedVersionCode: 30906,
      expectedSizeBytes: realInspected.sizeBytes,
      expectedSha256: realInspected.sha256,
    });
    assert.equal(rejected.valid, false);
    assert.equal(rejected.reason, 'SHA256_MISMATCH');

    // 17c: Java plugin startup cleanup + verifyExistingApkFile + Gradle signing + ProGuard + Runbook
    const javaPluginSrc = fs.readFileSync(
      path.join(rootDir, 'android/app/src/main/java/com/tufanuysal/vardiya112/VardiyaAppUpdatePlugin.java'),
      'utf8'
    );
    assert.ok(javaPluginSrc.includes('public void load()'));
    assert.ok(javaPluginSrc.includes('cleanupStalePartFiles()'));
    assert.ok(javaPluginSrc.includes('public void verifyExistingApkFile(PluginCall call)'));

    const hookSrc = fs.readFileSync(path.join(rootDir, 'src/hooks/useAppUpdate.ts'), 'utf8');
    assert.ok(hookSrc.includes('verifyExistingNativeApkFile('));

    const buildGradle = fs.readFileSync(path.join(rootDir, 'android/app/build.gradle'), 'utf8');
    assert.ok(buildGradle.includes('VARDIYA_KEYSTORE_FILE'));
    assert.ok(buildGradle.includes('enableV1Signing true'));
    assert.ok(buildGradle.includes('enableV2Signing true'));
    assert.ok(buildGradle.includes('signingConfigs.release'));

    const proguardRules = fs.readFileSync(path.join(rootDir, 'android/app/proguard-rules.pro'), 'utf8');
    assert.ok(proguardRules.includes('com.tufanuysal.vardiya112.VardiyaAppUpdatePlugin'));

    assert.ok(
      fs.existsSync(path.join(rootDir, 'docs/ANDROID_REAL_DEVICE_UPDATE_VERIFICATION.md')),
      'Android gerçek cihaz doğrulama dokümanı mevcut olmalı'
    );
  });

  // Scenario 18: Stage 6.9.5 Google Drive removal & unified central GCS update system verification
  await runTest('UPD-18', 'Google Drive APK dağıtım/OAuth kalıntıları kaldırılmış ve merkezi güncelleme UI aktif olmalı', () => {
    assert.equal(
      fs.existsSync(path.join(rootDir, 'src/services/driveApkService.ts')),
      false,
      'Eski src/services/driveApkService.ts dosyası silinmiş olmalı'
    );

    const firebaseSrc = fs.readFileSync(path.join(rootDir, 'src/firebase.ts'), 'utf8');
    assert.ok(!firebaseSrc.includes('GOOGLE_DRIVE_SCOPES'), 'firebase.ts GOOGLE_DRIVE_SCOPES temizlenmeli');
    assert.ok(!firebaseSrc.includes('connectGoogleDriveWithOAuth'), 'firebase.ts Drive OAuth kaldırılmalı');
    assert.ok(!firebaseSrc.includes('driveOAuthApp'), 'firebase.ts driveOAuthApp kaldırılmalı');
    assert.ok(firebaseSrc.includes('signInBureauWithGoogle'), 'Normal Google Sign-In korunmalı');

    const adminSectionSrc = fs.readFileSync(
      path.join(rootDir, 'src/components/updates/UpdateCenter.tsx'),
      'utf8'
    );
    assert.ok(!/drive/i.test(adminSectionSrc), 'UpdateCenter içinde Google Drive referansı olmamalı');
    assert.ok(adminSectionSrc.includes('Herkese yayınlayın'));
    assert.ok(adminSectionSrc.includes('Yayın Durumunu Yenile'));
    assert.ok(adminSectionSrc.includes('uploadAndPublishAndroidApkRelease'));

    const javaPluginSrc = fs.readFileSync(
      path.join(rootDir, 'android/app/src/main/java/com/tufanuysal/vardiya112/VardiyaAppUpdatePlugin.java'),
      'utf8'
    );
    assert.ok(!javaPluginSrc.includes('drive.usercontent.google.com'));

    const manifestUtilSrc = fs.readFileSync(path.join(rootDir, 'src/utils/appUpdateManifest.ts'), 'utf8');
    assert.ok(!manifestUtilSrc.includes('drive.usercontent.google.com'));
    assert.ok(!manifestUtilSrc.includes('drive.google.com'));

    const rulesSrc = fs.readFileSync(path.join(rootDir, 'firestore.rules'), 'utf8');
    assert.ok(rulesSrc.includes("!data.apkDownloadUrl.matches('^https://drive"));
  });

  // Scenario 19: One-click APK Oluştur ve Yayınla endpoint, version helpers & simple Admin UI
  await runTest('UPD-19', 'Tek tık APK Oluştur ve Yayınla API (yetki, doğrulama, GCS/server-direct) ve sade arayüz doğrulanmalı', async () => {
    assert.equal(isValidApkPatchableVersionName('v3.9.6'), true);
    assert.equal(isValidApkPatchableVersionName('4.0.0'), true);
    assert.equal(isValidApkPatchableVersionName('v3.10.0'), false);
    assert.equal(isValidApkPatchableVersionName('invalid'), false);

    const next1 = suggestNextApkVersion('v3.9.5', 30905);
    assert.equal(next1.version, 'v3.9.6');
    assert.equal(next1.versionCode, 30906);

    const next2 = suggestNextApkVersion('v3.9.9', 30909);
    assert.equal(next2.version, 'v4.0.0');
    assert.equal(next2.versionCode, 40000);

    const adminSectionSrc = fs.readFileSync(
      path.join(rootDir, 'src/components/updates/UpdateCenter.tsx'),
      'utf8'
    );
    assert.ok(adminSectionSrc.includes('Yayın Durumunu Yenile'));
    assert.ok(adminSectionSrc.includes('Yayınlamadan Derle'));
    assert.ok(adminSectionSrc.includes('handleBuildApkFlow(false)'));
    assert.ok(adminSectionSrc.includes('handleBuildApkFlow(true)'));
    const refresh = adminSectionSrc.split('const handleRefreshReleaseStatus =')[1].split('const handleUploadAndPublishApk =')[0];
    assert.ok(refresh.includes('appUpdate.checkForUpdates'));
    assert.doesNotMatch(refresh, /handleBuildApkFlow|buildAndOptionallyPublishAndroidApk|pushUpdateToRegisteredDevices/);
    assert.ok(adminSectionSrc.includes('APK İndir'));
    assert.ok(adminSectionSrc.includes('buildAndOptionallyPublishAndroidApk'));
    // Düğme gizlenmez: sunucu APK hazırlayamıyorsa sayfa nedenini yazar.
    assert.ok(adminSectionSrc.includes('buildLocked = !canBuildLocalApk'));
    assert.ok(adminSectionSrc.includes('describeApkBuildProblem(serverManifest)'));
    assert.doesNotMatch(adminSectionSrc, /canBuildLocalApk && \(\s*<UpdateButton/);
    const { RELEASE_CERT_FINGERPRINT } = await import('./build-apk.mjs');
    assert.equal(RELEASE_CERT_FINGERPRINT.replace(/:/g, ''), PINNED_CERT_SHA256);

    const {
      app,
      setServerAdminTestOverrides,
      clearLocalRateLimitBucketsForTests,
    } = await import('../server');

    const { adminDb, docs } = createInMemoryFirestoreMock();
    const gcs = createSharedGcsStorageMock();
    docs.set('appMeta/release', {
      schemaVersion: 2,
      platform: 'android',
      appId: ANDROID_APPLICATION_ID,
      version: 'v3.9.0',
      versionName: '3.9.0',
      versionCode: 30900,
      buildId: 'build-30900',
      releaseId: 'rel_30900',
      releaseTitle: 'Eski Sürüm',
      releaseNotes: '',
      minSupportedVersionCode: 0,
      forceUpdate: false,
      apkDownloadUrl: 'https://storage.googleapis.com/old.apk',
      apkObjectPath: 'appReleases/android/vc30900/Vardiya112.apk',
      apkSizeBytes: 5000000,
      apkSha256: 'a'.repeat(64),
      signingCertSha256: EXPECTED_APK_SIGNING_CERT_SHA256,
    });

    const superToken = 'test-superadmin-build-token-000000000000000000001';
    const normalToken = 'test-normaluser-build-token-000000000000000000002';
    process.env.ENFORCE_APP_CHECK = 'false';

    setServerAdminTestOverrides({
      firestoreProjectId: 'demo-vardiya112',
      adminDb,
      appReleaseStorageAdapter: gcs.adapter,
      runLocalApkBuilder: async () => ({
        apkBuf: realApkBuf,
        buildId: 'build-' + release.versionCode + '-oneclick',
        builtAt: '2026-12-10T00:00:00.000Z',
      }),
      verifyIdToken: async (tok) => {
        if (tok === superToken) {
          return {
            uid: 'uid-super-build',
            email: 'superadmin@vardiya112.test',
            emailVerified: true,
            rawToken: tok,
          };
        }
        if (tok === normalToken) {
          return {
            uid: 'uid-normal-build',
            email: 'personel@vardiya112.test',
            emailVerified: true,
            rawToken: tok,
          };
        }
        return null;
      },
    });

    clearLocalRateLimitBucketsForTests();
    const srv = http.createServer(app);
    await new Promise<void>((resolve) => srv.listen(0, '127.0.0.1', resolve));
    const port = (srv.address() as any).port;
    const baseUrl = `http://127.0.0.1:${port}`;

    try {
      // 19a: Non-Super-Admin rejected 403
      const forbidResp = await fetch(`${baseUrl}/api/app-releases/android/build`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${normalToken}`,
          'Content-Type': 'application/json',
          'X-Requested-With': 'Vardiya112Client',
        },
        body: JSON.stringify({ version: release.version, publish: false }),
      });
      assert.equal(forbidResp.status, 403);

      // 19b: Invalid version format rejected 400
      const badVerResp = await fetch(`${baseUrl}/api/app-releases/android/build`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${superToken}`,
          'Content-Type': 'application/json',
          'X-Requested-With': 'Vardiya112Client',
        },
        body: JSON.stringify({ version: 'v3.10.0', publish: false }),
      });
      assert.equal(badVerResp.status, 400);

      // 19c: Super Admin build-only returns verified server-direct APK metadata
      const buildOnlyResp = await fetch(`${baseUrl}/api/app-releases/android/build`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${superToken}`,
          'Content-Type': 'application/json',
          'X-Requested-With': 'Vardiya112Client',
        },
        body: JSON.stringify({
          version: release.version,
          releaseTitle: 'Sadece Paket Testi',
          publish: false,
        }),
      });
      assert.equal(buildOnlyResp.status, 200);
      const buildOnlyJson = (await buildOnlyResp.json()) as any;
      assert.equal(buildOnlyJson.ok, true);
      assert.equal(buildOnlyJson.versionCode, release.versionCode);
      assert.equal(buildOnlyJson.version, release.version);
      assert.equal(docs.get('appMeta/release')?.versionCode, 30900);
      assert.equal(gcs.objects.size, 0);
      assert.equal(buildOnlyJson.publishedToCloud, false);
      assert.equal(buildOnlyJson.distributionMode, 'server-direct');
      assert.equal(buildOnlyJson.apk.sha256, realInspected.sha256);
      assert.ok(buildOnlyJson.apk.downloadUrl.startsWith('/api/apk/download/Vardiya112.apk?v='));

      // 19d: Super Admin build + publish uploads to GCS & updates Firestore appMeta/release in one call
      const buildPubResp = await fetch(`${baseUrl}/api/app-releases/android/build`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${superToken}`,
          'Content-Type': 'application/json',
          'X-Requested-With': 'Vardiya112Client',
        },
        body: JSON.stringify({
          version: release.version,
          releaseTitle: 'Tek Tık Yayın Testi',
          releaseNotes: 'Otomatik derleme ve yayın',
          forceUpdate: false,
          publish: true,
        }),
      });
      assert.equal(buildPubResp.status, 200);
      const buildPubJson = (await buildPubResp.json()) as any;
      assert.equal(buildPubJson.ok, true);
      assert.equal(buildPubJson.publishedToCloud, true);
      assert.equal(buildPubJson.distributionMode, 'gcs');
      assert.ok(gcs.objects.has(buildPubJson.objectPath));
      const updatedDoc = docs.get('appMeta/release') as any;
      assert.equal(updatedDoc.versionCode, release.versionCode);
      assert.equal(updatedDoc.platform, 'all');
      assert.equal(updatedDoc.releaseTitle, 'Tek Tık Yayın Testi');

      // 19e: /api/app-version exposes capabilities cleanly
      const verResp = await fetch(`${baseUrl}/api/app-version?platform=android`);
      const verJson = (await verResp.json()) as any;
      assert.equal(verJson.capabilities?.canBuildLocalApk, true);
      assert.deepEqual(verJson.capabilities?.apkBuildMissing, []);
      assert.equal(verJson.capabilities?.canUploadToGcs, true);
    } finally {
      setServerAdminTestOverrides(null);
      await new Promise<void>((resolve) => srv.close(() => resolve()));
    }
  });

  // Scenario 20: Anti-infinite-loop guarantees + Real-time SSE broadcast to ALL connected devices
  await runTest('UPD-20', 'Güncelleme sistemi döngüye girmemeli ve SSE yayını sunucuya bağlı tüm cihazlara anlık ulaşmalı', async () => {
    const publishedManifest: ServerAppVersionManifest = {
      ...baseManifest,
      platform: 'all',
      version: 'v3.9.6',
      versionName: '3.9.6',
      versionCode: 30906,
      buildId: 'build-30906',
      releaseId: 'rel_30906_live',
      forceUpdate: true,
    };
    const publishedCloud: CloudAppReleaseDoc = {
      schemaVersion: APP_UPDATE_SCHEMA_VERSION,
      platform: 'all',
      appId: ANDROID_APPLICATION_ID,
      version: 'v3.9.6',
      versionName: '3.9.6',
      versionCode: 30906,
      buildId: 'build-30906',
      releaseId: 'rel_30906_live',
      releaseTitle: 'v3.9.6 Yayını',
      releaseNotes: 'Tüm cihazlara canlı güncelleme',
      minSupportedVersionCode: 30906,
      forceUpdate: true,
      apkDownloadUrl: baseManifest.apk.downloadUrl,
      apkObjectPath: baseManifest.apk.objectPath,
      apkSizeBytes: baseManifest.apk.sizeBytes,
      apkSha256: baseManifest.apk.sha256,
      apkSha256Short: baseManifest.apk.sha256Short,
      signingCertSha256: EXPECTED_APK_SIGNING_CERT_SHA256,
    };

    // 20a: Before applying, Web device detects v3.9.6 update
    const beforeApply = evaluateReleaseUpdate({
      runtimePlatform: 'web',
      installedAppId: ANDROID_APPLICATION_ID,
      installedVersionName: '3.9.5',
      installedVersionCode: 30905,
      installedBuildId: 'build-30905',
      appliedReleaseId: '',
      appliedWebSignature: '',
      serverManifest: publishedManifest,
      cloudRelease: publishedCloud,
    });
    assert.equal(beforeApply.hasUpdate, true);
    assert.equal(beforeApply.forceUpdate, true);

    // 20b: After clicking "Şimdi Güncelle" and reloading, even if serverManifest.versionCode > localVersionCode,
    // appliedReleaseId & appliedWebSignature MUST suppress repeated prompts (ZERO reload loop!)
    const sig30906 = buildWebUpdateSignature(30906, 'build-30906', 'rel_30906_live');
    const afterApply = evaluateReleaseUpdate({
      runtimePlatform: 'web',
      installedAppId: ANDROID_APPLICATION_ID,
      installedVersionName: '3.9.5',
      installedVersionCode: 30905,
      installedBuildId: 'build-30905',
      appliedReleaseId: 'rel_30906_live',
      appliedWebSignature: sig30906,
      serverManifest: publishedManifest,
      cloudRelease: publishedCloud,
    });
    assert.equal(afterApply.hasUpdate, false, 'Uygulanan sürüm tekrar güncelleme döngüsü başlatmamalı');
    assert.equal(afterApply.forceUpdate, false);

    // 20c: When a genuinely NEWER release v3.9.7 arrives later, it IS detected cleanly
    const nextManifest: ServerAppVersionManifest = {
      ...publishedManifest,
      version: 'v3.9.7',
      versionName: '3.9.7',
      versionCode: 30907,
      buildId: 'build-30907',
      releaseId: 'rel_30907_live',
    };
    const onNextRelease = evaluateReleaseUpdate({
      runtimePlatform: 'web',
      installedAppId: ANDROID_APPLICATION_ID,
      installedVersionName: '3.9.5',
      installedVersionCode: 30905,
      installedBuildId: 'build-30905',
      appliedReleaseId: 'rel_30906_live',
      appliedWebSignature: sig30906,
      serverManifest: nextManifest,
      cloudRelease: { ...publishedCloud, version: 'v3.9.7', versionName: '3.9.7', versionCode: 30907, buildId: 'build-30907', releaseId: 'rel_30907_live' },
    });
    assert.equal(onNextRelease.hasUpdate, true, 'Sonraki yeni sürüm cihazlara tekrar bildirilmeli');

    // 20d: Hook source guards prevent 2.2s infinite polling loop
    const hookSrc = fs.readFileSync(path.join(rootDir, 'src/hooks/useAppUpdate.ts'), 'utf8');
    assert.ok(hookSrc.includes('didInitialCheckRef'), 'İlk kontrol yalnızca tek kez çalışmalı');
    assert.ok(hookSrc.includes('areServerManifestsSemanticallyEqual'), 'Değişmeyen manifest state yenilememeli');
    assert.ok(hookSrc.includes('subscribeToServerAppUpdates'), 'Canlı sunucu SSE akışına bağlı olmalı');

    // 20e: Live SSE stream delivers broadcast to multiple connected clients (Web + Android) & enforces Super Admin on /notify
    const {
      app,
      setServerAdminTestOverrides,
      clearLocalRateLimitBucketsForTests,
    } = await import('../server');
    const { adminDb, docs } = createInMemoryFirestoreMock();
    const gcs = createSharedGcsStorageMock();
    docs.set('appMeta/release', {
      schemaVersion: 2,
      platform: 'all',
      appId: ANDROID_APPLICATION_ID,
      version: 'v3.9.5',
      versionName: '3.9.5',
      versionCode: 30905,
      buildId: 'build-30905',
      releaseId: 'rel_30905_init',
      releaseTitle: 'Başlangıç',
      releaseNotes: '',
      minSupportedVersionCode: 0,
      forceUpdate: false,
      apkDownloadUrl: 'https://storage.googleapis.com/init.apk',
      apkObjectPath: '',
      apkSizeBytes: realInspected.sizeBytes,
      apkSha256: realInspected.sha256,
      signingCertSha256: EXPECTED_APK_SIGNING_CERT_SHA256,
    });

    const superTok = 'test-superadmin-sse-token-00000000000000000000001';
    const normalTok = 'test-normaluser-sse-token-00000000000000000000002';
    process.env.ENFORCE_APP_CHECK = 'false';

    setServerAdminTestOverrides({
      firestoreProjectId: 'demo-vardiya112',
      adminDb,
      appReleaseStorageAdapter: gcs.adapter,
      verifyIdToken: async (tok) => {
        if (tok === superTok) {
          return { uid: 'uid-super-sse', email: 'superadmin@vardiya112.test', emailVerified: true, rawToken: tok };
        }
        if (tok === normalTok) {
          return { uid: 'uid-normal-sse', email: 'personel@vardiya112.test', emailVerified: true, rawToken: tok };
        }
        return null;
      },
    });
    clearLocalRateLimitBucketsForTests();

    const srv = http.createServer(app);
    await new Promise<void>((resolve) => srv.listen(0, '127.0.0.1', resolve));
    const port = (srv.address() as any).port;
    const baseUrl = `http://127.0.0.1:${port}`;

    const openSseClient = (plat: 'web' | 'android') =>
      new Promise<{ events: any[]; close: () => void }>((resolve, reject) => {
        const events: any[] = [];
        let buffer = '';
        let resolved = false;
        const req = http.get(`${baseUrl}/api/app-updates/stream?platform=${plat}`, (res) => {
          res.setEncoding('utf8');
          res.on('data', (chunk: string) => {
            buffer += chunk;
            const frames = buffer.split('\n\n');
            buffer = frames.pop() || '';
            for (const frame of frames) {
              const dataLine = frame.split('\n').find((l) => l.startsWith('data: '));
              if (dataLine) {
                try {
                  events.push(JSON.parse(dataLine.slice(6)));
                  if (!resolved) {
                    resolved = true;
                    resolve({
                      events,
                      close: () => {
                        req.destroy();
                        res.destroy();
                      },
                    });
                  }
                } catch {
                  // ignore
                }
              }
            }
          });
        });
        req.on('error', (err) => {
          if (!resolved) reject(err);
        });
      });

    let webClient: { events: any[]; close: () => void } | null = null;
    let androidClient: { events: any[]; close: () => void } | null = null;
    try {
      webClient = await openSseClient('web');
      androidClient = await openSseClient('android');
      assert.equal(webClient.events.length, 1);
      assert.equal(androidClient.events.length, 1);

      // Non-Super-Admin cannot trigger /notify (403)
      const forbidNotify = await fetch(`${baseUrl}/api/app-releases/notify`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${normalTok}`,
          'Content-Type': 'application/json',
          'X-Requested-With': 'Vardiya112Client',
        },
        body: JSON.stringify({ trigger: 'test' }),
      });
      assert.equal(forbidNotify.status, 403);

      // Update release in Firestore & trigger Super Admin broadcast -> BOTH connected clients receive v3.9.6 immediately!
      docs.set('appMeta/release', {
        ...docs.get('appMeta/release'),
        version: 'v3.9.6',
        versionName: '3.9.6',
        versionCode: 30906,
        buildId: 'build-30906-sse',
        releaseId: 'rel_30906_sse',
      });
      const notifyResp = await fetch(`${baseUrl}/api/app-releases/notify`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${superTok}`,
          'Content-Type': 'application/json',
          'X-Requested-With': 'Vardiya112Client',
        },
        body: JSON.stringify({ trigger: 'release_published' }),
      });
      assert.equal(notifyResp.status, 200);
      const notifyJson = (await notifyResp.json()) as any;
      assert.equal(notifyJson.ok, true);
      assert.ok(notifyJson.notifiedDevices >= 2, 'Bağlı en az 2 cihaza anlık bildirim gitmeli');

      await new Promise((r) => setTimeout(r, 150));
      assert.ok(
        webClient.events.some((e) => e.releaseId === 'rel_30906_sse' && e.versionCode === 30906),
        'Bağlı Web cihazı yeni sürümü anlık SSE ile almalı'
      );
      assert.ok(
        androidClient.events.some((e) => e.releaseId === 'rel_30906_sse' && e.versionCode === 30906),
        'Bağlı Android cihazı yeni sürümü anlık SSE ile almalı'
      );
    } finally {
      webClient?.close();
      androidClient?.close();
      setServerAdminTestOverrides(null);
      await new Promise<void>((resolve) => srv.close(() => resolve()));
    }
  });

  // Scenario 21: Signed-in device registry heartbeat, Super Admin listing, and targeted push-update
  await runTest('UPD-21', 'Giriş yapan cihazlar sunucuda tutulmalı, sadece Ana Yönetici listeleyip hedefli güncelleme gönderebilmeli', async () => {
    const { app, setServerAdminTestOverrides } = await import('../server');
    const { adminDb, docs } = createInMemoryFirestoreMock();
    docs.set('appMeta/release', {
      schemaVersion: 2,
      platform: 'all',
      appId: ANDROID_APPLICATION_ID,
      version: 'v3.9.8',
      versionName: '3.9.8',
      versionCode: 30908,
      buildId: 'build-30908-dev',
      releaseId: 'rel_30908_dev',
      releaseTitle: 'v3.9.8',
      releaseNotes: 'Cihaz hedefli test',
      minSupportedVersionCode: 0,
      forceUpdate: false,
      apkDownloadUrl: '/api/apk/download/Vardiya112.apk?v=test',
      apkObjectPath: '',
      apkSizeBytes: realInspected.sizeBytes,
      apkSha256: realInspected.sha256,
      apkSha256Short: realInspected.sha256Short,
      signingCertSha256: realInspected.signingCertSha256,
      apkContentType: ANDROID_APK_MIME_TYPE,
      iosStoreUrl: '',
      publishedByUid: 'super-uid',
    });

    const superTok = `tok-super-devices-${'a'.repeat(32)}`;
    const staffTok = `tok-staff-devices-${'b'.repeat(32)}`;
    process.env.ENFORCE_APP_CHECK = 'false';

    setServerAdminTestOverrides({
      firestoreProjectId: 'demo-vardiya112',
      adminDb,
      verifyIdToken: async (tok: string) => {
        if (tok === superTok) {
          return { uid: 'super-uid', email: 'superadmin@vardiya112.test', emailVerified: true, rawToken: tok };
        }
        if (tok === staffTok) {
          return { uid: 'staff-uid-1', email: 'personel@vardiya112.app', emailVerified: true, rawToken: tok };
        }
        return null;
      },
    });

    const srv = http.createServer(app);
    await new Promise<void>((resolve) => srv.listen(0, '127.0.0.1', () => resolve()));
    const addr = srv.address() as { port: number };
    const baseUrl = `http://127.0.0.1:${addr.port}`;

    const openDeviceSse = (platform: string, deviceId: string) =>
      new Promise<{ events: any[]; close: () => void }>((resolve, reject) => {
        const events: any[] = [];
        let buf = '';
        let resolved = false;
        const req = http.get(
          `${baseUrl}/api/app-updates/stream?platform=${platform}&deviceId=${encodeURIComponent(deviceId)}`,
          (res) => {
            res.setEncoding('utf8');
            res.on('data', (chunk) => {
              buf += chunk;
              const parts = buf.split('\n\n');
              buf = parts.pop() || '';
              for (const part of parts) {
                const dataLine = part.split('\n').find((l) => l.startsWith('data: '));
                if (dataLine) {
                  try {
                    events.push(JSON.parse(dataLine.slice(6)));
                    if (!resolved) {
                      resolved = true;
                      resolve({
                        events,
                        close: () => {
                          try {
                            req.destroy();
                          } catch {
                            // ignore
                          }
                        },
                      });
                    }
                  } catch {
                    // ignore
                  }
                }
              }
            });
          }
        );
        req.on('error', (err) => {
          if (!resolved) reject(err);
        });
      });

    let phoneSse: { events: any[]; close: () => void } | null = null;
    try {
      // 1) Spoofed deviceId belonging to another user must be rejected (400)
      const spoofResp = await fetch(`${baseUrl}/api/devices/heartbeat`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${staffTok}`,
          'Content-Type': 'application/json',
          'X-Requested-With': 'Vardiya112Client',
        },
        body: JSON.stringify({
          deviceId: 'super-uid_spoofed123',
          platform: 'android',
          appVersion: 'v3.9.4',
          versionCode: 30904,
        }),
      });
      assert.equal(spoofResp.status, 400);

      // 2) Valid signed-in Android phone registers heartbeat & connects SSE
      const phoneDeviceId = 'staff-uid-1_android99';
      const hbResp = await fetch(`${baseUrl}/api/devices/heartbeat`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${staffTok}`,
          'Content-Type': 'application/json',
          'X-Requested-With': 'Vardiya112Client',
        },
        body: JSON.stringify({
          deviceId: phoneDeviceId,
          userLabel: 'Test Personel',
          platform: 'android',
          deviceModel: 'Android Uygulama (APK)',
          appVersion: 'v3.9.4',
          versionCode: 30904,
        }),
      });
      assert.equal(hbResp.status, 200);
      phoneSse = await openDeviceSse('android', phoneDeviceId);

      // 3) Regular staff cannot list registered devices (403)
      const forbidList = await fetch(`${baseUrl}/api/devices`, {
        headers: { Authorization: `Bearer ${staffTok}`, 'X-Requested-With': 'Vardiya112Client' },
      });
      assert.equal(forbidList.status, 403);

      // 4) Super Admin sees the online Android phone in /api/devices
      const listResp = await fetch(`${baseUrl}/api/devices`, {
        headers: { Authorization: `Bearer ${superTok}`, 'X-Requested-With': 'Vardiya112Client' },
      });
      assert.equal(listResp.status, 200);
      const listJson = (await listResp.json()) as any;
      const found = (listJson.devices || []).find((d: any) => d.deviceId === phoneDeviceId);
      assert.ok(found, 'Kayıtlı Android telefonu sunucu listesinde görünmeli');
      assert.equal(found.online, true);
      assert.equal(found.sseConnected, true);
      assert.equal(found.versionCode, 30904);

      // 5) Super Admin pushes targeted update directly to that Android phone
      const pushResp = await fetch(`${baseUrl}/api/devices/push-update`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${superTok}`,
          'Content-Type': 'application/json',
          'X-Requested-With': 'Vardiya112Client',
        },
        body: JSON.stringify({ deviceIds: [phoneDeviceId] }),
      });
      assert.equal(pushResp.status, 200);
      const pushJson = (await pushResp.json()) as any;
      assert.equal(pushJson.ok, true);
      assert.equal(pushJson.notifiedDevices, 1);

      await new Promise((r) => setTimeout(r, 120));
      assert.ok(
        phoneSse.events.length >= 2 &&
          phoneSse.events[phoneSse.events.length - 1].versionCode === 30908,
        'Hedef Android telefon anlık güncelleme sinyalini almalı'
      );
    } finally {
      phoneSse?.close();
      setServerAdminTestOverrides(null);
      await new Promise<void>((resolve) => srv.close(() => resolve()));
    }
  });

  await runTest('UPD-22', 'GitHub paketi eski APK bilgileriyle karışmaz ve yalnızca bir kez önerilir', () => {
    const cloudRelease: CloudAppReleaseDoc = {
      appId: ANDROID_APPLICATION_ID, platform:'all', version:'v3.9.8', versionCode:30908,
      releaseId:'gh_release_1', buildId:'gh-'+'1'.repeat(40), releaseTitle:'OTA',
      releaseNotes:'', forceUpdate:false, apkDownloadUrl:'', publishedByUid:'admin',
      otaPackageId:'ota_gh_release_1', otaSizeBytes:1048576, otaSha256:'a'.repeat(64),
    };
    for (const runtimePlatform of ['android','web'] as const) {
      const input = {
        runtimePlatform, installedAppId:ANDROID_APPLICATION_ID, installedVersionName:'3.9.7',
        installedVersionCode:30907, installedBuildId:'previous', appliedReleaseId:baseManifest.releaseId,
        cloudRelease, serverManifest:{...baseManifest,forceUpdate:true}
      };
      const candidate = evaluateReleaseUpdate(input);
      assert.equal(candidate.hasUpdate,true);
      assert.equal(candidate.hasOtaPackage,true);
      assert.equal(candidate.hasApkPackage,false);
      assert.equal(candidate.forceUpdate,false);
      assert.equal(candidate.otaPackageId,cloudRelease.otaPackageId);
      assert.equal(evaluateReleaseUpdate({...input,installedVersionCode:30908,
        installedBuildId:cloudRelease.buildId}).hasUpdate,false);
      assert.equal(evaluateReleaseUpdate({...input,cloudRelease:{...cloudRelease,otaSha256:''}}).hasUpdate,false);
      assert.equal(evaluateReleaseUpdate({...input,runtimePlatform:'ios'}).hasUpdate,false);
    }
  });

  await runTest('UPD-23', 'GitHub paketi değiştirilmiş veya farklı bir commit için üretilmişse reddedilir', async () => {
    const {prepareGithubArchive} = await import('../src/services/githubOta');
    const config = {apiKey:'key',projectId:'vardiya112',authDomain:'vardiya112.firebaseapp.com'};
    const tag = {schemaVersion:2, appId:ANDROID_APPLICATION_ID, commit:'1'.repeat(40),
      buildId:'gh-'+'1'.repeat(40),builtAt:'2026-12-21T00:00:00.000Z'};
    const source = { ...tag, js:'/* __VARDIYA_OTA_BOOT_OK__ */'.repeat(12), css:'body{}' };
    const bytes = zlib.gzipSync(JSON.stringify(source));
    const manifest = {...tag,revision:'2'.repeat(40),sizeBytes:bytes.length,
      sha256:crypto.createHash('sha256').update(bytes).digest('hex')};
    const next = suggestNextApkVersion('v3.9.7',30907);
    const packed = await prepareGithubArchive(manifest,bytes,next,config);
    assert.deepEqual(JSON.parse(zlib.gunzipSync(packed).toString()),{...source,...next,schemaVersion:1,
      js:'globalThis.__VARDIYA_FIREBASE_CONFIG__='+JSON.stringify(config)+';\n'+source.js});
    await assert.rejects(prepareGithubArchive({...manifest,commit:'3'.repeat(40)},bytes,next,config),/eşleşmiyor/);
    const broken = Buffer.from(bytes);
    broken[0] ^= 1;
    await assert.rejects(prepareGithubArchive(manifest,broken,next,config),/SHA-256/);
  });

  console.log('\n---------------------------------------------------------------------');
  const passedCount = results.filter((r) => r.passed).length;
  const failedCount = results.filter((r) => !r.passed).length;
  console.log(`Toplam: ${results.length} | Başarılı: ${passedCount} | Başarısız: ${failedCount}`);
  if (failedCount > 0) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error('Fatal test harness error:', err);
  process.exit(1);
});
