import { isLiteDesktopWindow } from './platform/platformService';

export interface InstalledOtaBundleRecord {
  key: 'active';
  schemaVersion: 1;
  releaseId: string;
  version: string;
  versionName: string;
  versionCode: number;
  buildId: string;
  builtAt: string;
  sha256: string;
  css: string;
  js: string;
  installedAt: string;
}

export interface ActiveOtaRuntimeMeta {
  releaseId: string;
  version: string;
  versionName: string;
  versionCode: number;
  buildId: string;
  builtAt: string;
  sha256: string;
  installedAt: string;
}

export interface OtaArchivePayload {
  schemaVersion: 1;
  version: string;
  versionName: string;
  versionCode: number;
  buildId: string;
  builtAt: string;
  css: string;
  js: string;
}

declare global {
  interface Window {
    __VARDIYA_OTA_ACTIVE__?: ActiveOtaRuntimeMeta;
    __VARDIYA_OTA_BOOT_OK__?: () => void;
  }
}

const OTA_DB_NAME = 'vardiya112_ota_v1';
const OTA_STORE_NAME = 'releases';
const OTA_ACTIVE_KEY = 'active';
const OTA_BOOT_ATTEMPTS_KEY = 'vardiya112_ota_boot_attempts';
const OTA_JUST_INSTALLED_KEY = 'vardiya112_ota_just_installed';
const MAX_FAILED_BOOT_ATTEMPTS = 2;

function hasIndexedDb(): boolean {
  return typeof window !== 'undefined' && typeof window.indexedDB !== 'undefined';
}

function openOtaDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (!hasIndexedDb()) {
      reject(new Error('IndexedDB bu tarayıcıda kullanılamıyor.'));
      return;
    }
    const req = window.indexedDB.open(OTA_DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(OTA_STORE_NAME)) {
        db.createObjectStore(OTA_STORE_NAME, { keyPath: 'key' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('OTA veritabanı açılamadı.'));
  });
}

export async function readInstalledOtaBundle(): Promise<InstalledOtaBundleRecord | null> {
  if (!hasIndexedDb()) return null;
  let db: IDBDatabase | null = null;
  try {
    db = await openOtaDb();
    return await new Promise<InstalledOtaBundleRecord | null>((resolve, reject) => {
      const tx = db!.transaction(OTA_STORE_NAME, 'readonly');
      const store = tx.objectStore(OTA_STORE_NAME);
      const req = store.get(OTA_ACTIVE_KEY);
      req.onsuccess = () => {
        const res = req.result as InstalledOtaBundleRecord | undefined;
        resolve(res && res.key === OTA_ACTIVE_KEY && typeof res.js === 'string' ? res : null);
      };
      req.onerror = () => reject(req.error || new Error('OTA paketi okunamadı.'));
    });
  } catch {
    return null;
  } finally {
    db?.close();
  }
}

async function writeInstalledOtaBundle(record: InstalledOtaBundleRecord): Promise<void> {
  const db = await openOtaDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(OTA_STORE_NAME, 'readwrite');
      const store = tx.objectStore(OTA_STORE_NAME);
      const req = store.put(record);
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error || new Error('Güncelleme kaydedilemedi. Cihazda boş alanı kontrol edin.'));
      req.onerror = () => reject(req.error || new Error('OTA paketi kaydedilemedi.'));
    });
  } finally {
    db.close();
  }
}

export async function clearInstalledOtaBundle(): Promise<void> {
  try {
    window.localStorage.removeItem(OTA_BOOT_ATTEMPTS_KEY);
  } catch {
    // ignore
  }
  if (!hasIndexedDb()) return;
  let db: IDBDatabase | null = null;
  try {
    db = await openOtaDb();
    await new Promise<void>((resolve) => {
      const tx = db!.transaction(OTA_STORE_NAME, 'readwrite');
      const req = tx.objectStore(OTA_STORE_NAME).delete(OTA_ACTIVE_KEY);
      req.onsuccess = () => resolve();
      req.onerror = () => resolve();
    });
  } catch {
    // ignore
  } finally {
    db?.close();
  }
}

export function getActiveOtaRuntime(): ActiveOtaRuntimeMeta | null {
  if (typeof window === 'undefined') return null;
  const meta = window.__VARDIYA_OTA_ACTIVE__;
  if (!meta || typeof meta.versionCode !== 'number' || !meta.version) {
    return null;
  }
  return meta;
}

export function consumeOtaJustInstalledNotice(): {
  version: string;
  versionCode: number;
  releaseId: string;
} | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(OTA_JUST_INSTALLED_KEY);
    if (!raw) return null;
    window.sessionStorage.removeItem(OTA_JUST_INSTALLED_KEY);
    const parsed = JSON.parse(raw) as {
      version?: string;
      versionCode?: number;
      releaseId?: string;
    };
    if (parsed?.version && typeof parsed.versionCode === 'number') {
      return {
        version: parsed.version,
        versionCode: parsed.versionCode,
        releaseId: parsed.releaseId || '',
      };
    }
  } catch {
    // ignore
  }
  return null;
}

async function computeSha256Hex(bytes: Uint8Array): Promise<string> {
  if (typeof crypto === 'undefined' || !crypto.subtle) {
    throw new Error('Bu cihazda SHA-256 güvenlik doğrulaması (Web Crypto) desteklenmiyor.');
  }
  const view = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
  const digest = await crypto.subtle.digest('SHA-256', view);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function decompressGzipToString(gzippedBytes: Uint8Array): Promise<string> {
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('Bu tarayıcıda sıkıştırılmış paket açma (DecompressionStream) desteklenmiyor.');
  }
  const copy = new Uint8Array(gzippedBytes.byteLength);
  copy.set(gzippedBytes);
  const stream = new Blob([copy]).stream().pipeThrough(new DecompressionStream('gzip'));
  const decompressedBuf = await new Response(stream).arrayBuffer();
  return new TextDecoder('utf-8').decode(decompressedBuf);
}

export async function installVerifiedOtaArchive(
  gzippedBytes: Uint8Array,
  expectedMeta: {
    releaseId: string;
    expectedSha256: string;
    expectedVersionCode?: number;
    expectedBuildId?: string;
  }
): Promise<ActiveOtaRuntimeMeta> {
  if (!gzippedBytes || gzippedBytes.byteLength === 0) {
    throw new Error('İndirilen güncelleme paketi boş.');
  }
  const expectedSha = (expectedMeta.expectedSha256 || '').trim().toLowerCase();
  if (!/^[a-f0-9]{64}$/.test(expectedSha)) {
    throw new Error('Güncelleme paketinin SHA-256 güvenlik özeti eksik veya geçersiz.');
  }

  const actualSha = await computeSha256Hex(gzippedBytes);
  if (actualSha !== expectedSha) {
    throw new Error(
      `Paket bütünlük doğrulaması başarısız oldu (beklenen: ${expectedSha.slice(0, 10)}, gelen: ${actualSha.slice(0, 10)}).`
    );
  }

  const jsonText = await decompressGzipToString(gzippedBytes);
  let parsed: Partial<OtaArchivePayload>;
  try {
    parsed = JSON.parse(jsonText) as Partial<OtaArchivePayload>;
  } catch {
    throw new Error('Güncelleme paketi bozuk (JSON çözümlenemedi).');
  }

  if (
    parsed.schemaVersion !== 1 ||
    typeof parsed.js !== 'string' ||
    parsed.js.trim().length < 256 ||
    typeof parsed.version !== 'string' ||
    typeof parsed.versionCode !== 'number' ||
    parsed.versionCode < 1
  ) {
    throw new Error('Güncelleme paketi geçerli uygulama kodu içermiyor.');
  }

  if (
    typeof expectedMeta.expectedVersionCode === 'number' &&
    expectedMeta.expectedVersionCode > 0 &&
    parsed.versionCode !== expectedMeta.expectedVersionCode
  ) {
    throw new Error(
      `Güncelleme paketi sürüm kodu uyuşmuyor (beklenen: ${expectedMeta.expectedVersionCode}, paket: ${parsed.versionCode}).`
    );
  }

  if (
    expectedMeta.expectedBuildId &&
    expectedMeta.expectedBuildId !== parsed.buildId
  ) {
    throw new Error('Güncelleme paketi derleme kimliği uyuşmuyor.');
  }

  const installedAt = new Date().toISOString();
  const record: InstalledOtaBundleRecord = {
    key: OTA_ACTIVE_KEY,
    schemaVersion: 1,
    releaseId: expectedMeta.releaseId || `ota_${parsed.versionCode}`,
    version: parsed.version,
    versionName: parsed.versionName || parsed.version.replace(/^v/i, ''),
    versionCode: Math.trunc(parsed.versionCode),
    buildId: parsed.buildId || `ota-${parsed.versionCode}`,
    builtAt: parsed.builtAt || installedAt,
    sha256: actualSha,
    css: typeof parsed.css === 'string' ? parsed.css : '',
    js: parsed.js,
    installedAt,
  };

  await writeInstalledOtaBundle(record);

  try {
    window.localStorage.removeItem(OTA_BOOT_ATTEMPTS_KEY);
    window.sessionStorage.setItem(
      OTA_JUST_INSTALLED_KEY,
      JSON.stringify({
        version: record.version,
        versionCode: record.versionCode,
        releaseId: record.releaseId,
      })
    );
  } catch {
    // ignore storage quota errors
  }

  return {
    releaseId: record.releaseId,
    version: record.version,
    versionName: record.versionName,
    versionCode: record.versionCode,
    buildId: record.buildId,
    builtAt: record.builtAt,
    sha256: record.sha256,
    installedAt: record.installedAt,
  };
}

export async function tryBootInstalledOtaBundle(
  hostVersionCode: number,
  hostBuildId: string
): Promise<boolean> {
  if (typeof window === 'undefined' || !hasIndexedDb()) return false;

  const installed = await readInstalledOtaBundle();
  if (!installed) return false;

  // If the native/host bundle was already upgraded to a newer or identical build, clear obsolete OTA overlay
  const hostIsNewer = installed.versionCode < hostVersionCode;
  const hostIsIdentical =
    installed.versionCode === hostVersionCode &&
    Boolean(hostBuildId) &&
    hostBuildId !== 'dev-live' &&
    installed.buildId === hostBuildId;

  // AI Studio'nun canlı adresi kaynak kodu çalıştırır; sekmede ve önizlemede eski paket onun önüne geçmesin.
  // Hafif masaüstü de aynı adresi açar ama telefonlar gibi yayınlanan paketi çalıştırır.
  if ((import.meta.env.DEV || hostBuildId === 'dev-live') && !isLiteDesktopWindow()) {
    await clearInstalledOtaBundle();
    return false;
  }

  if (hostIsNewer || hostIsIdentical) {
    await clearInstalledOtaBundle();
    return false;
  }

  // Crash-loop rollback protection: if OTA failed to finish mounting twice, roll back automatically
  let prevAttempts = 0;
  try {
    prevAttempts = Number.parseInt(window.localStorage.getItem(OTA_BOOT_ATTEMPTS_KEY) || '0', 10) || 0;
  } catch {
    prevAttempts = 0;
  }

  if (prevAttempts >= MAX_FAILED_BOOT_ATTEMPTS) {
    await clearInstalledOtaBundle();
    return false;
  }

  try {
    window.localStorage.setItem(OTA_BOOT_ATTEMPTS_KEY, String(prevAttempts + 1));
  } catch {
    // ignore
  }

  let styleEl: HTMLStyleElement | null = null;
  let blobUrl: string | null = null;

  try {
    if (installed.css) {
      const prevStyle = document.getElementById('vardiya-ota-styles');
      prevStyle?.remove();
      styleEl = document.createElement('style');
      styleEl.id = 'vardiya-ota-styles';
      styleEl.textContent = installed.css;
      document.head.appendChild(styleEl);
    }

    window.__VARDIYA_OTA_ACTIVE__ = {
      releaseId: installed.releaseId,
      version: installed.version,
      versionName: installed.versionName,
      versionCode: installed.versionCode,
      buildId: installed.buildId,
      builtAt: installed.builtAt,
      sha256: installed.sha256,
      installedAt: installed.installedAt,
    };

    window.__VARDIYA_OTA_BOOT_OK__ = () => {
      try {
        window.localStorage.removeItem(OTA_BOOT_ATTEMPTS_KEY);
      } catch {
        // ignore
      }
    };

    const blob = new Blob([installed.js], { type: 'text/javascript' });
    blobUrl = URL.createObjectURL(blob);
    await import(/* @vite-ignore */ blobUrl);
    URL.revokeObjectURL(blobUrl);
    blobUrl = null;
    return true;
  } catch (err) {
    console.warn('[OTA] Yüklü güncelleme başlatılamadı, ana sürüme dönülüyor:', err);
    if (blobUrl) {
      URL.revokeObjectURL(blobUrl);
    }
    styleEl?.remove();
    delete window.__VARDIYA_OTA_ACTIVE__;
    delete window.__VARDIYA_OTA_BOOT_OK__;
    await clearInstalledOtaBundle();
    return false;
  }
}
