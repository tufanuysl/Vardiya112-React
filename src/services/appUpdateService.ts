// Server-Connected In-App Live Update Service (Web, Installed PWA, Android APK & iOS)
// Combines:
//  1) Automatic VitePWA / Workbox Service Worker updates (Web/PWA)
//  2) Live server version manifest polling via GET /api/app-version
//  3) Real-time Super Admin push broadcasts via Firestore /appMeta/release
//  4) Native Android in-app HTTPS APK download, SHA-256 + signing cert + PackageInfo verification,
//     REQUEST_INSTALL_PACKAGES permission handling, and FileProvider system installer handoff.

import {
  doc,
  getDoc,
  getDocFromServer,
  onSnapshot,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { auth, db, getAuthHeaders, handleFirestoreError, OperationType } from '../firebase';
import { API_ENDPOINTS, DEFAULT_CLOUD_API_BASE, hasAppServer, isBuildServerHost } from '../config/appConfig';
import { apiGetJson, toAbsoluteApiUrl } from './api/apiClient';
import {
  getNativePlugin,
  getPlatformInfo,
  isCapacitorNative,
  isElectronDesktop,
  openExternalSystemUrl,
} from './platform/platformService';
import { deliverFileWithShell, hasModernShell, isOutdatedApkShell } from './platform/nativeShell';
import { APP_VERSION_LABEL } from '../components/DeveloperInfoModal';
import type {
  AppUpdatePlatform,
  CloudAppReleaseDoc,
  NativeInstalledAppInfo,
  ServerAppVersionManifest,
} from '../types';
import {
  ANDROID_APK_MIME_TYPE,
  ANDROID_APPLICATION_ID,
  APP_UPDATE_SCHEMA_VERSION,
  EXPECTED_APK_SIGNING_CERT_SHA256,
  buildWebUpdateSignature,
  compareSemverLabels,
  formatApkSizeMB,
  formatVersionLabel,
  isTrustedApkDownloadUrl,
  isTrustedIosStoreUrl,
  normalizeSha256Hex,
  normalizeSigningCertSha256,
  normalizeTrustedApkDownloadUrl,
  normalizeVersionName,
  parseVersionCodeFromVersion,
} from '../utils/appUpdateManifest';
import {
  getActiveOtaRuntime,
  installVerifiedOtaArchive,
  type ActiveOtaRuntimeMeta,
} from './otaUpdateService';
import {
  downloadVerifiedBinaryWithFallback,
  makeReleasePackageId,
  triggerBrowserFileDownload,
  uploadReleasePackageToFirestore,
  type PackageTransferProgress,
  uint8ToBase64,
} from './releasePackageStore';

export { compareSemverLabels, formatApkSizeMB };
export type {
  ActiveOtaRuntimeMeta,
  CloudAppReleaseDoc,
  NativeInstalledAppInfo,
  PackageTransferProgress,
  ServerAppVersionManifest,
};

export const LOCAL_APP_VERSION: string =
  typeof __APP_VERSION__ !== 'undefined' && __APP_VERSION__ ? __APP_VERSION__ : APP_VERSION_LABEL;

export const LOCAL_APP_VERSION_NAME: string = normalizeVersionName(LOCAL_APP_VERSION);

export const LOCAL_APP_VERSION_CODE: number =
  typeof __APP_VERSION_CODE__ !== 'undefined' && Number(__APP_VERSION_CODE__) > 0
    ? Number(__APP_VERSION_CODE__)
    : parseVersionCodeFromVersion(LOCAL_APP_VERSION);

export const LOCAL_APP_BUILD_ID: string =
  typeof __APP_BUILD_ID__ !== 'undefined' && __APP_BUILD_ID__ ? __APP_BUILD_ID__ : 'dev-live';

export const LOCAL_APP_BUILT_AT: string =
  typeof __APP_BUILT_AT__ !== 'undefined' && __APP_BUILT_AT__ ? __APP_BUILT_AT__ : '';

export function getEffectiveLocalAppVersion(): string {
  return getActiveOtaRuntime()?.version || LOCAL_APP_VERSION;
}

export function getEffectiveLocalVersionName(): string {
  return getActiveOtaRuntime()?.versionName || LOCAL_APP_VERSION_NAME;
}

export function getEffectiveLocalVersionCode(): number {
  const otaCode = getActiveOtaRuntime()?.versionCode;
  return typeof otaCode === 'number' && otaCode > 0 ? otaCode : LOCAL_APP_VERSION_CODE;
}

export function getEffectiveLocalBuildId(): string {
  return getActiveOtaRuntime()?.buildId || LOCAL_APP_BUILD_ID;
}

export function getEffectiveLocalBuiltAt(): string {
  return getActiveOtaRuntime()?.builtAt || LOCAL_APP_BUILT_AT;
}

const APPLIED_RELEASE_STORAGE_KEY = 'vardiya112_applied_release_id_v1';
const APPLIED_WEB_SIGNATURE_STORAGE_KEY = 'vardiya112_applied_web_signature_v1';
const PENDING_INSTALL_STATE_KEY = 'vardiya112_pending_android_install_v1';

export interface PendingAndroidInstallState {
  targetVersionCode: number;
  targetVersionName: string;
  releaseId: string;
  filePath?: string;
  expectedSizeBytes?: number;
  expectedSha256?: string;
  expectedSigningCertSha256?: string;
  startedAt: number;
}

export function getAppliedReleaseId(): string {
  try {
    return localStorage.getItem(APPLIED_RELEASE_STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

export function setAppliedReleaseId(releaseId: string): void {
  try {
    if (releaseId) {
      localStorage.setItem(APPLIED_RELEASE_STORAGE_KEY, releaseId);
    } else {
      localStorage.removeItem(APPLIED_RELEASE_STORAGE_KEY);
    }
  } catch {
    // ignore storage limits
  }
}

export function getAppliedWebUpdateSignature(): string {
  try {
    return localStorage.getItem(APPLIED_WEB_SIGNATURE_STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

export function setAppliedWebUpdateSignature(signature: string): void {
  try {
    if (signature) {
      localStorage.setItem(APPLIED_WEB_SIGNATURE_STORAGE_KEY, signature);
    } else {
      localStorage.removeItem(APPLIED_WEB_SIGNATURE_STORAGE_KEY);
    }
  } catch {
    // ignore storage limits
  }
}

export function markWebReleaseAsApplied(opts?: {
  releaseId?: string;
  versionCode?: number;
  buildId?: string;
}): void {
  if (opts?.releaseId) {
    setAppliedReleaseId(opts.releaseId);
  }
  const sig = buildWebUpdateSignature(
    Number(opts?.versionCode || 0),
    opts?.buildId || '',
    opts?.releaseId || ''
  );
  if (sig) {
    setAppliedWebUpdateSignature(sig);
  }
}

export function getPendingAndroidInstallState(): PendingAndroidInstallState | null {
  try {
    const raw = localStorage.getItem(PENDING_INSTALL_STATE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PendingAndroidInstallState>;
    if (!parsed || typeof parsed.targetVersionCode !== 'number') return null;
    return {
      targetVersionCode: parsed.targetVersionCode,
      targetVersionName: String(parsed.targetVersionName || ''),
      releaseId: String(parsed.releaseId || ''),
      filePath: typeof parsed.filePath === 'string' ? parsed.filePath : undefined,
      expectedSizeBytes:
        typeof parsed.expectedSizeBytes === 'number' && parsed.expectedSizeBytes > 0
          ? parsed.expectedSizeBytes
          : undefined,
      expectedSha256:
        typeof parsed.expectedSha256 === 'string' ? parsed.expectedSha256 : undefined,
      expectedSigningCertSha256:
        typeof parsed.expectedSigningCertSha256 === 'string'
          ? parsed.expectedSigningCertSha256
          : undefined,
      startedAt: Number(parsed.startedAt || 0),
    };
  } catch {
    return null;
  }
}

export function setPendingAndroidInstallState(state: PendingAndroidInstallState | null): void {
  try {
    if (!state) {
      localStorage.removeItem(PENDING_INSTALL_STATE_KEY);
    } else {
      localStorage.setItem(PENDING_INSTALL_STATE_KEY, JSON.stringify(state));
    }
  } catch {
    // ignore storage limits
  }
}

export function getClientExtraAllowedHosts(): string[] {
  if (typeof window === 'undefined' || window.location?.protocol !== 'https:') return [];
  const host = (window.location.hostname || '').trim().toLowerCase();
  return host ? [host] : [];
}

// ============================================================================
// 1. LIVE SERVER VERSION MANIFEST FETCH (/api/app-version)
// ============================================================================
export async function fetchServerAppVersion(
  platformHint?: AppUpdatePlatform
): Promise<ServerAppVersionManifest | null> {
  try {
    const info = getPlatformInfo();
    const resolvedPlat: AppUpdatePlatform =
      platformHint || (info.isNative ? (info.isIOS ? 'ios' : 'android') : 'web');
    const qs = `platform=${encodeURIComponent(resolvedPlat)}&t=${Date.now()}`;
    const data = await apiGetJson<ServerAppVersionManifest>(
      `${API_ENDPOINTS.APP_VERSION}?${qs}`,
      {
        requiresAuth: false,
        timeoutMs: 8000,
        retries: 1,
      }
    );
    if (data && data.ok && data.version) {
      return data;
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * APK hazırlayan sunucu (AI Studio önizlemesi) aynı adreste mi? Uygulama sunucusuz çalışsa da burada doğrudan sorulur.
 * Başka adreslerde ağa çıkmaz, null döner.
 */
export async function fetchBuildServer(): Promise<ServerAppVersionManifest | null> {
  if (!isBuildServerHost()) return null;
  try {
    const res = await fetch(`${API_ENDPOINTS.APP_VERSION}?platform=web&t=${Date.now()}`, {
      cache: 'no-store',
      signal: AbortSignal.timeout(8000),
    });
    const data = (await res.json()) as ServerAppVersionManifest;
    return res.ok && data?.ok && data.version ? data : null;
  } catch {
    return null;
  }
}

export async function refreshServerApkDownloadUrl(): Promise<{
  downloadUrl: string;
  sizeBytes: number;
  sha256: string;
  signingCertSha256: string;
  urlExpiresAt?: string;
} | null> {
  try {
    const res = await apiGetJson<{
      ok: boolean;
      downloadUrl: string;
      sizeBytes: number;
      sha256: string;
      signingCertSha256: string;
      urlExpiresAt?: string;
    }>(`${API_ENDPOINTS.APP_RELEASE_REFRESH_URL}?t=${Date.now()}`, {
      requiresAuth: false,
      timeoutMs: 8000,
      retries: 1,
    });
    if (res?.ok && res.downloadUrl) {
      return {
        downloadUrl: res.downloadUrl,
        sizeBytes: Number(res.sizeBytes || 0),
        sha256: normalizeSha256Hex(res.sha256),
        signingCertSha256: normalizeSigningCertSha256(res.signingCertSha256),
        urlExpiresAt: res.urlExpiresAt,
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function subscribeToServerAppUpdates(
  platformHint: AppUpdatePlatform,
  onManifest: (manifest: ServerAppVersionManifest) => void,
  deviceId?: string
): () => void {
  if (!hasAppServer() || typeof window === 'undefined' || typeof EventSource === 'undefined') {
    return () => {};
  }

  let closed = false;
  let source: EventSource | null = null;
  let reconnectTimer: number | null = null;
  let retryDelayMs = 5_000;

  const cleanupSource = () => {
    if (source) {
      try {
        source.close();
      } catch {
        // ignore close errors
      }
      source = null;
    }
  };

  const connect = () => {
    if (closed) return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
    cleanupSource();

    const deviceParam = deviceId ? `&deviceId=${encodeURIComponent(deviceId)}` : '';
    const streamUrl = toAbsoluteApiUrl(
      `${API_ENDPOINTS.APP_UPDATES_STREAM}?platform=${encodeURIComponent(platformHint)}${deviceParam}`
    );
    try {
      const es = new EventSource(streamUrl);
      source = es;

      es.addEventListener('release', (ev: MessageEvent) => {
        retryDelayMs = 5_000;
        try {
          const parsed = JSON.parse(String(ev.data || '')) as ServerAppVersionManifest;
          if (parsed && parsed.ok && parsed.version) {
            onManifest(parsed);
          }
        } catch {
          // ignore malformed SSE payload
        }
      });

      es.onerror = () => {
        cleanupSource();
        if (closed) return;
        if (reconnectTimer !== null) window.clearTimeout(reconnectTimer);
        const delay = retryDelayMs;
        retryDelayMs = Math.min(retryDelayMs * 2, 60_000);
        reconnectTimer = window.setTimeout(() => {
          reconnectTimer = null;
          connect();
        }, delay);
      };
    } catch {
      // EventSource unavailable in restricted environments
    }
  };

  connect();

  return () => {
    closed = true;
    if (reconnectTimer !== null) {
      window.clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
    cleanupSource();
  };
}

export async function notifyServerAppReleaseBroadcast(): Promise<void> {
  if (!hasAppServer()) return;
  try {
    if (!auth.currentUser) return;
    const authHeaders = await getAuthHeaders();
    const url = toAbsoluteApiUrl(API_ENDPOINTS.APP_RELEASE_NOTIFY);
    await fetch(url, {
      method: 'POST',
      headers: {
        ...authHeaders,
        'Content-Type': 'application/json',
        'X-Requested-With': 'Vardiya112Client',
      },
      body: JSON.stringify({ trigger: 'release_published' }),
    });
  } catch {
    // Non-fatal: Firestore onSnapshot and periodic polling still deliver the update
  }
}

// ============================================================================
// 2. REAL-TIME FIRESTORE RELEASE CHANNEL (/appMeta/release)
// ============================================================================
export function subscribeToCloudAppRelease(
  onData: (release: CloudAppReleaseDoc | null) => void
): () => void {
  try {
    const ref = doc(db, 'appMeta', 'release');
    return onSnapshot(
      ref,
      (snap) => {
        if (!snap.exists()) {
          onData(null);
          return;
        }
        const raw = snap.data() as Partial<CloudAppReleaseDoc>;
        if (!raw || typeof raw.releaseId !== 'string' || typeof raw.version !== 'string') {
          onData(null);
          return;
        }
        const versionName =
          typeof raw.versionName === 'string' && raw.versionName.trim()
            ? raw.versionName.trim()
            : normalizeVersionName(raw.version);
        const versionCode =
          typeof raw.versionCode === 'number' && raw.versionCode > 0
            ? Math.trunc(raw.versionCode)
            : parseVersionCodeFromVersion(versionName);

        onData({
          schemaVersion: typeof raw.schemaVersion === 'number' ? raw.schemaVersion : 1,
          platform: raw.platform || 'all',
          appId: typeof raw.appId === 'string' ? raw.appId : ANDROID_APPLICATION_ID,
          version: raw.version,
          versionName,
          versionCode,
          buildId: typeof raw.buildId === 'string' ? raw.buildId : '',
          releaseId: raw.releaseId,
          releaseTitle: typeof raw.releaseTitle === 'string' ? raw.releaseTitle : 'Yeni Sürüm Hazır',
          releaseNotes: typeof raw.releaseNotes === 'string' ? raw.releaseNotes : '',
          minSupportedVersionCode:
            typeof raw.minSupportedVersionCode === 'number' ? raw.minSupportedVersionCode : 0,
          forceUpdate: Boolean(raw.forceUpdate),
          apkDownloadUrl: typeof raw.apkDownloadUrl === 'string' ? raw.apkDownloadUrl : '',
          apkObjectPath: typeof raw.apkObjectPath === 'string' ? raw.apkObjectPath : '',
          apkSizeBytes: typeof raw.apkSizeBytes === 'number' ? raw.apkSizeBytes : 0,
          apkSha256: typeof raw.apkSha256 === 'string' ? raw.apkSha256 : '',
          apkSha256Short: typeof raw.apkSha256Short === 'string' ? raw.apkSha256Short : '',
          signingCertSha256:
            typeof raw.signingCertSha256 === 'string' ? raw.signingCertSha256 : '',
          apkContentType: typeof raw.apkContentType === 'string' ? raw.apkContentType : '',
          apkPackageId: typeof raw.apkPackageId === 'string' ? raw.apkPackageId : '',
          otaPackageId: typeof raw.otaPackageId === 'string' ? raw.otaPackageId : '',
          otaSizeBytes: typeof raw.otaSizeBytes === 'number' ? raw.otaSizeBytes : 0,
          otaSha256: typeof raw.otaSha256 === 'string' ? raw.otaSha256 : '',
          iosStoreUrl: typeof raw.iosStoreUrl === 'string' ? raw.iosStoreUrl : '',
          publishedByUid: typeof raw.publishedByUid === 'string' ? raw.publishedByUid : '',
          createdAt: raw.createdAt,
          updatedAt: raw.updatedAt,
        });
      },
      () => {
        onData(null);
      }
    );
  } catch {
    return () => {};
  }
}

export function normalizeApkDownloadUrl(rawInput?: string): string {
  const extraHosts = getClientExtraAllowedHosts();
  const normalized = normalizeTrustedApkDownloadUrl(rawInput, { extraAllowedHosts: extraHosts });
  if (!normalized) return '';
  // Never store a developer-cookie-gated ais-dev-* URL in Firestore /appMeta/release;
  // store the clean relative /api/apk/... path so Android phones resolve it against the public server.
  if (normalized.startsWith('https://')) {
    try {
      const parsed = new URL(normalized);
      if (parsed.pathname.startsWith('/api/apk/') && parsed.hostname.toLowerCase().startsWith('ais-dev-')) {
        return `${parsed.pathname}${parsed.search}`.slice(0, 1800);
      }
    } catch {
      // keep normalized
    }
  }
  return normalized.slice(0, 1800);
}

export async function publishCloudAppRelease(payload: {
  releaseId?: string;
  version: string;
  versionName?: string;
  versionCode?: number;
  buildId: string;
  releaseTitle: string;
  releaseNotes: string;
  minSupportedVersionCode?: number;
  forceUpdate: boolean;
  platform?: AppUpdatePlatform;
  apkDownloadUrl?: string;
  apkObjectPath?: string;
  apkSizeBytes?: number;
  apkSha256?: string;
  signingCertSha256?: string;
  apkPackageId?: string;
  otaPackageId?: string;
  otaSizeBytes?: number;
  otaSha256?: string;
  iosStoreUrl?: string;
}): Promise<string> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Güncelleme yayınlamak için Ana Yönetici hesabıyla giriş yapmalısınız.');
  }

  const version = formatVersionLabel(payload.version.trim().slice(0, 24) || getEffectiveLocalAppVersion());
  const versionName =
    (payload.versionName || '').trim().slice(0, 24) || normalizeVersionName(version);
  const versionCode =
    typeof payload.versionCode === 'number' && payload.versionCode > 0
      ? Math.trunc(payload.versionCode)
      : parseVersionCodeFromVersion(versionName);
  const buildId = payload.buildId.trim().slice(0, 64) || getEffectiveLocalBuildId();
  const releaseTitle = payload.releaseTitle.trim().slice(0, 140) || `${version} Güncellemesi`;
  const releaseNotes = payload.releaseNotes.trim().slice(0, 800);
  const minSupportedVersionCode = Math.min(
    versionCode,
    Math.max(0, Math.trunc(Number(payload.minSupportedVersionCode || 0) || 0))
  );

  const rawApkInput = (payload.apkDownloadUrl || '').trim();
  const apkDownloadUrl = rawApkInput ? normalizeApkDownloadUrl(rawApkInput) : '';
  if (rawApkInput && !apkDownloadUrl) {
    throw new Error(
      'APK indirme adresi güvenli (HTTPS) ve izinli bir kaynakta (Cloud Run, Firebase Storage veya Cloud Storage) olmalıdır.'
    );
  }

  const apkObjectPath = (payload.apkObjectPath || '').trim().slice(0, 300);
  const apkPackageId = (payload.apkPackageId || '').trim().slice(0, 128);
  const hasApk = Boolean(apkDownloadUrl || apkPackageId);
  const apkSha256 = hasApk ? normalizeSha256Hex(payload.apkSha256) : '';
  const apkSizeBytes = hasApk ? Math.max(0, Math.trunc(Number(payload.apkSizeBytes || 0))) : 0;
  const signingCertSha256 = hasApk
    ? normalizeSigningCertSha256(payload.signingCertSha256 || EXPECTED_APK_SIGNING_CERT_SHA256)
    : '';

  if (apkDownloadUrl && (!apkSha256 || apkSizeBytes <= 0 || !signingCertSha256)) {
    throw new Error(
      'APK yayını için geçerli dosya boyutu, 64 karakter SHA-256 özeti ve imza sertifikası özeti zorunludur.'
    );
  }

  const otaPackageId = (payload.otaPackageId || '').trim().slice(0, 128);
  const otaSha256 = otaPackageId ? normalizeSha256Hex(payload.otaSha256) : '';
  const otaSizeBytes = otaPackageId ? Math.max(0, Math.trunc(Number(payload.otaSizeBytes || 0))) : 0;

  const rawIos = (payload.iosStoreUrl || '').trim();
  if (rawIos && !isTrustedIosStoreUrl(rawIos)) {
    throw new Error('iOS mağaza adresi yalnızca apps.apple.com veya testflight.apple.com olabilir.');
  }
  const iosStoreUrl = rawIos ? rawIos.slice(0, 300) : '';

  const releaseId =
    (payload.releaseId || '').trim().slice(0, 64) ||
    `rel_${versionCode}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const ref = doc(db, 'appMeta', 'release');
  let existingSnap;
  try {
    existingSnap = await getDocFromServer(ref);
  } catch {
    existingSnap = await getDoc(ref);
  }
  const existingData = existingSnap.exists() ? (existingSnap.data() as Partial<CloudAppReleaseDoc>) : null;
  const existingCode =
    existingData && typeof existingData.versionCode === 'number'
      ? Math.trunc(existingData.versionCode)
      : existingData?.version
      ? parseVersionCodeFromVersion(existingData.version)
      : 0;

  if (existingCode > 0 && versionCode < existingCode) {
    throw new Error(
      `Yayındaki sürüm kodundan (${existingCode}) daha düşük bir sürüm kodu (${versionCode}) yayınlanamaz.`
    );
  }
  if (
    existingCode > 0 &&
    apkSha256 &&
    existingData?.apkSha256 &&
    apkSha256 !== existingData.apkSha256 &&
    versionCode <= existingCode
  ) {
    throw new Error(
      `Yeni bir APK yayınlarken versionCode (${versionCode}) önceki yayından (${existingCode}) büyük olmalıdır.`
    );
  }

  const basePayload: Record<string, unknown> = {
    schemaVersion: APP_UPDATE_SCHEMA_VERSION,
    platform: payload.platform || 'all',
    appId: ANDROID_APPLICATION_ID,
    version,
    versionName,
    versionCode,
    buildId,
    releaseId,
    releaseTitle,
    releaseNotes,
    minSupportedVersionCode,
    forceUpdate: Boolean(payload.forceUpdate),
    apkDownloadUrl,
    apkObjectPath,
    apkSizeBytes,
    apkSha256,
    apkSha256Short: apkSha256 ? apkSha256.slice(0, 12) : '',
    signingCertSha256,
    apkContentType: hasApk ? ANDROID_APK_MIME_TYPE : '',
    apkPackageId,
    otaPackageId,
    otaSizeBytes,
    otaSha256,
    iosStoreUrl,
    publishedByUid: user.uid,
    updatedAt: serverTimestamp(),
  };

  try {
    if (existingSnap.exists() && existingData?.createdAt) {
      await updateDoc(ref, basePayload);
    } else {
      await setDoc(
        ref,
        {
          ...basePayload,
          createdAt: serverTimestamp(),
        },
        { merge: false }
      );
    }
  } catch (error) {
    const rawMsg = error instanceof Error ? error.message : String(error);
    try {
      handleFirestoreError(
        error,
        existingSnap.exists() ? OperationType.UPDATE : OperationType.CREATE,
        'appMeta/release'
      );
    } catch {
      // Structured FirestoreErrorInfo logged above; surface clear Turkish error to UI
    }
    if (/permission|insufficient/i.test(rawMsg)) {
      throw new Error(
        'Yayın izni reddedildi. Doğrulanmış Ana Yönetici hesabıyla oturum açtığınızdan ve sürüm kodunun yayındaki sürümden büyük olduğundan emin olun.'
      );
    }
    throw error;
  }

  void notifyServerAppReleaseBroadcast();

  if (!isCapacitorNative() && (!otaPackageId || getEffectiveLocalVersionCode() >= versionCode)) {
    markWebReleaseAsApplied({ releaseId, versionCode, buildId });
  }

  return releaseId;
}

export async function uploadAndPublishAndroidApkRelease(params: {
  apkFile?: File;
  useServerLocalApk?: boolean;
  releaseTitle: string;
  releaseNotes: string;
  minSupportedVersionCode?: number;
  forceUpdate: boolean;
  buildId?: string;
  iosStoreUrl?: string;
}): Promise<{
  releaseId: string;
  objectPath: string;
  version: string;
  versionCode: number;
  downloadUrl: string;
  sizeBytes: number;
  sha256: string;
  signingCertSha256: string;
}> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('APK yüklemek için Ana Yönetici hesabıyla oturum açmalısınız.');
  }
  const authHeaders = await getAuthHeaders();
  const url = toAbsoluteApiUrl(API_ENDPOINTS.APP_RELEASE_UPLOAD);

  const headers: Record<string, string> = {
    ...authHeaders,
    'X-Requested-With': 'Vardiya112Client',
  };

  let body: BodyInit;
  if (params.apkFile) {
    headers['Content-Type'] = ANDROID_APK_MIME_TYPE;
    headers['X-Release-Title'] = encodeURIComponent(params.releaseTitle.trim().slice(0, 140));
    headers['X-Release-Notes'] = encodeURIComponent(params.releaseNotes.trim().slice(0, 800));
    headers['X-Release-Meta-Encoding'] = 'uri';
    headers['X-Force-Update'] = params.forceUpdate ? 'true' : 'false';
    headers['X-Min-Supported-Version-Code'] = String(
      Math.max(0, Math.trunc(Number(params.minSupportedVersionCode || 0)))
    );
    if (params.buildId) headers['X-Build-Id'] = params.buildId.trim().slice(0, 64);
    if (params.iosStoreUrl) headers['X-Ios-Store-Url'] = params.iosStoreUrl.trim().slice(0, 300);
    body = params.apkFile;
  } else {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify({
      useServerLocalApk: Boolean(params.useServerLocalApk),
      releaseTitle: params.releaseTitle,
      releaseNotes: params.releaseNotes,
      minSupportedVersionCode: params.minSupportedVersionCode || 0,
      forceUpdate: Boolean(params.forceUpdate),
      buildId: params.buildId || '',
      iosStoreUrl: params.iosStoreUrl || '',
    });
  }

  const resp = await fetch(url, {
    method: 'POST',
    headers,
    body,
  });

  const data = (await resp.json().catch(() => ({}))) as {
    ok?: boolean;
    error?: string;
    releaseId?: string;
    objectPath?: string;
    version?: string;
    versionCode?: number;
    apk?: {
      downloadUrl?: string;
      sizeBytes?: number;
      sha256?: string;
      signingCertSha256?: string;
    };
  };

  if (!resp.ok || !data.ok) {
    throw new Error(data.error || `APK yayınlama başarısız oldu (HTTP ${resp.status}).`);
  }

  return {
    releaseId: data.releaseId || '',
    objectPath: data.objectPath || '',
    version: data.version || LOCAL_APP_VERSION,
    versionCode: Number(data.versionCode || 0),
    downloadUrl: data.apk?.downloadUrl || '',
    sizeBytes: Number(data.apk?.sizeBytes || 0),
    sha256: data.apk?.sha256 || '',
    signingCertSha256: data.apk?.signingCertSha256 || '',
  };
}

export interface BuiltAndroidApkResult {
  releaseId: string;
  objectPath: string;
  version: string;
  versionName: string;
  versionCode: number;
  buildId: string;
  builtAt: string;
  downloadUrl: string;
  directDownloadUrl: string;
  sizeBytes: number;
  sha256: string;
  sha256Short: string;
  signingCertSha256: string;
  apkPackageId: string;
  otaPackageId: string;
  otaSizeBytes: number;
  otaSha256: string;
  publishedToDevices: boolean;
  distributionMode: 'gcs' | 'server-direct';
}

export async function buildAndOptionallyPublishAndroidApk(params: {
  version?: string;
  versionCode?: number;
  releaseTitle: string;
  releaseNotes: string;
  minSupportedVersionCode?: number;
  forceUpdate: boolean;
  iosStoreUrl?: string;
  publishToDevices: boolean;
  onStep?: (
    step: 'building' | 'uploading_ota' | 'uploading_apk' | 'publishing',
    progressPercent?: number
  ) => void;
}): Promise<BuiltAndroidApkResult> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Uygulamayı derlemek ve yayınlamak için Ana Yönetici hesabıyla oturum açmalısınız.');
  }

  params.onStep?.('building', 10);
  const authHeaders = await getAuthHeaders();
  const url = toAbsoluteApiUrl(API_ENDPOINTS.APP_RELEASE_BUILD);

  const resp = await fetch(url, {
    method: 'POST',
    headers: {
      ...authHeaders,
      'Content-Type': 'application/json',
      'X-Requested-With': 'Vardiya112Client',
    },
    body: JSON.stringify({
      version: params.version?.trim() || '',
      versionCode: params.versionCode || undefined,
      releaseTitle: params.releaseTitle.trim().slice(0, 140),
      releaseNotes: params.releaseNotes.trim().slice(0, 800),
      minSupportedVersionCode: Math.max(0, Math.trunc(Number(params.minSupportedVersionCode || 0))),
      forceUpdate: Boolean(params.forceUpdate),
      iosStoreUrl: params.iosStoreUrl?.trim() || '',
      publish: Boolean(params.publishToDevices),
    }),
  });

  const data = (await resp.json().catch(() => ({}))) as {
    ok?: boolean;
    error?: string;
    publishedToCloud?: boolean;
    distributionMode?: 'gcs' | 'server-direct';
    releaseId?: string;
    objectPath?: string;
    version?: string;
    versionName?: string;
    versionCode?: number;
    buildId?: string;
    builtAt?: string;
    directDownloadUrl?: string;
    apk?: {
      downloadUrl?: string;
      sizeBytes?: number;
      sha256?: string;
      sha256Short?: string;
      signingCertSha256?: string;
    };
    ota?: {
      available?: boolean;
      downloadUrl?: string;
      sizeBytes?: number;
      sha256?: string;
      sha256Short?: string;
    };
  };

  if (!resp.ok || !data.ok || !data.apk?.sha256 || !data.apk?.sizeBytes) {
    throw new Error(data.error || `Uygulama derleme işlemi başarısız oldu (HTTP ${resp.status}).`);
  }

  const version = data.version || LOCAL_APP_VERSION;
  const versionName = data.versionName || normalizeVersionName(version);
  const versionCode = Number(data.versionCode || parseVersionCodeFromVersion(versionName));
  const buildId = data.buildId || LOCAL_APP_BUILD_ID;
  const builtAt = data.builtAt || new Date().toISOString();
  const downloadUrl = data.apk.downloadUrl || '';
  const directDownloadUrl = data.directDownloadUrl || downloadUrl;
  const sizeBytes = Number(data.apk.sizeBytes || 0);
  const sha256 = normalizeSha256Hex(data.apk.sha256);
  const sha256Short = data.apk.sha256Short || sha256.slice(0, 12);
  const signingCertSha256 =
    normalizeSigningCertSha256(data.apk.signingCertSha256) || EXPECTED_APK_SIGNING_CERT_SHA256;

  const otaAvailable = Boolean(data.ota?.available && data.ota?.sha256 && data.ota?.sizeBytes);
  const otaSha256 = otaAvailable ? normalizeSha256Hex(data.ota?.sha256) : '';
  const otaSizeBytes = otaAvailable ? Number(data.ota?.sizeBytes || 0) : 0;
  const otaDownloadPath = data.ota?.downloadUrl || API_ENDPOINTS.APP_RELEASE_OTA_BUNDLE;

  let finalReleaseId =
    data.releaseId ||
    `rel_${versionCode}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  let publishedToDevices = Boolean(data.publishedToCloud);
  const distributionMode: 'gcs' | 'server-direct' =
    data.distributionMode === 'gcs' ? 'gcs' : 'server-direct';

  let uploadedOtaPackageId = '';
  let uploadedApkPackageId = '';

  if (params.publishToDevices) {
    // 1. Upload compiled live OTA bundle to Firestore so EVERY signed-in device (Web, PWA, Chrome, Android WebView)
    // can genuinely download, SHA-256 verify, and boot the new app code without reinstall!
    if (otaAvailable && otaSha256 && otaSizeBytes > 0) {
      params.onStep?.('uploading_ota', 0);
      const otaResp = await fetch(toAbsoluteApiUrl(otaDownloadPath), {
        method: 'GET',
        cache: 'no-store',
      });
      if (!otaResp.ok) {
        throw new Error(`Derlenen canlı güncelleme paketi alınamadı (HTTP ${otaResp.status}).`);
      }
      const otaBytes = new Uint8Array(await otaResp.arrayBuffer());
      const otaPkgId = makeReleasePackageId('ota', finalReleaseId);
      await uploadReleasePackageToFirestore({
        packageId: otaPkgId,
        releaseId: finalReleaseId,
        kind: 'ota',
        version,
        versionCode,
        buildId,
        fileName: `Vardiya112-ota-${versionName}.bin`,
        contentType: 'application/gzip',
        bytes: otaBytes,
        expectedSha256: otaSha256,
        onProgress: (p) => params.onStep?.('uploading_ota', p.percent),
      });
      uploadedOtaPackageId = otaPkgId;
    }

    // 2. Upload freshly built & signed Android APK to Firestore so every signed-in Android device
    // can download the real verified .apk even across preview/cookie-protected servers.
    if (!publishedToDevices) {
      params.onStep?.('uploading_apk', 0);
      const apkResp = await fetch(toAbsoluteApiUrl(downloadUrl), {
        method: 'GET',
        cache: 'no-store',
      });
      if (!apkResp.ok) {
        throw new Error(`Derlenen imzalı APK dosyası alınamadı (HTTP ${apkResp.status}).`);
      }
      const apkBytes = new Uint8Array(await apkResp.arrayBuffer());
      const apkPkgId = makeReleasePackageId('apk', finalReleaseId);
      await uploadReleasePackageToFirestore({
        packageId: apkPkgId,
        releaseId: finalReleaseId,
        kind: 'apk',
        version,
        versionCode,
        buildId,
        fileName: `Vardiya112-${version}.apk`,
        contentType: ANDROID_APK_MIME_TYPE,
        bytes: apkBytes,
        expectedSha256: sha256,
        signingCertSha256,
        onProgress: (p) => params.onStep?.('uploading_apk', p.percent),
      });
      uploadedApkPackageId = apkPkgId;
    }

    // 3. Publish authoritative /appMeta/release pointing to the real verified cloud packages
    params.onStep?.('publishing', 100);
    if (!publishedToDevices) {
      finalReleaseId = await publishCloudAppRelease({
        releaseId: finalReleaseId,
        platform: 'all',
        version,
        versionName,
        versionCode,
        buildId,
        releaseTitle: params.releaseTitle.trim() || `${version} Güncellemesi`,
        releaseNotes: params.releaseNotes.trim(),
        minSupportedVersionCode: params.minSupportedVersionCode || 0,
        forceUpdate: Boolean(params.forceUpdate),
        apkDownloadUrl: downloadUrl,
        apkObjectPath: '',
        apkSizeBytes: sizeBytes,
        apkSha256: sha256,
        signingCertSha256,
        apkPackageId: uploadedApkPackageId,
        otaPackageId: uploadedOtaPackageId,
        otaSizeBytes,
        otaSha256,
        iosStoreUrl: params.iosStoreUrl?.trim() || undefined,
      });
      publishedToDevices = true;
    } else if (uploadedOtaPackageId) {
      // Server already published to GCS; attach the uploaded Firestore OTA package ID so live devices get instant OTA
      const releaseRef = doc(db, 'appMeta', 'release');
      await updateDoc(releaseRef, {
        otaPackageId: uploadedOtaPackageId,
        otaSizeBytes,
        otaSha256,
        updatedAt: serverTimestamp(),
      }).catch(() => {});
      void notifyServerAppReleaseBroadcast();
    }
  }

  return {
    releaseId: finalReleaseId,
    objectPath: data.objectPath || '',
    version,
    versionName,
    versionCode,
    buildId,
    builtAt,
    downloadUrl,
    directDownloadUrl,
    sizeBytes,
    sha256,
    sha256Short,
    signingCertSha256,
    apkPackageId: uploadedApkPackageId,
    otaPackageId: uploadedOtaPackageId,
    otaSizeBytes,
    otaSha256,
    publishedToDevices,
    distributionMode,
  };
}

export interface BuiltLiveOtaResult {
  releaseId: string;
  version: string;
  versionName: string;
  versionCode: number;
  buildId: string;
  builtAt: string;
  otaPackageId: string;
  otaSizeBytes: number;
  otaSha256: string;
  otaSha256Short: string;
}

export async function buildAndPublishLiveOtaUpdate(params: {
  version?: string;
  versionCode?: number;
  releaseTitle: string;
  releaseNotes: string;
  minSupportedVersionCode?: number;
  forceUpdate: boolean;
  onStep?: (
    step: 'building' | 'uploading_ota' | 'publishing',
    progressPercent?: number
  ) => void;
}): Promise<BuiltLiveOtaResult> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Canlı güncelleme yayınlamak için Ana Yönetici hesabıyla oturum açmalısınız.');
  }

  params.onStep?.('building', 15);
  const authHeaders = await getAuthHeaders();
  const buildUrl = toAbsoluteApiUrl(API_ENDPOINTS.APP_RELEASE_OTA_BUILD);

  const resp = await fetch(buildUrl, {
    method: 'POST',
    headers: {
      ...authHeaders,
      'Content-Type': 'application/json',
      'X-Requested-With': 'Vardiya112Client',
    },
    body: JSON.stringify({
      version: params.version?.trim() || '',
      versionCode: params.versionCode || undefined,
      releaseTitle: params.releaseTitle.trim().slice(0, 140),
      releaseNotes: params.releaseNotes.trim().slice(0, 800),
    }),
  });

  const data = (await resp.json().catch(() => ({}))) as {
    ok?: boolean;
    error?: string;
    releaseId?: string;
    version?: string;
    versionName?: string;
    versionCode?: number;
    buildId?: string;
    builtAt?: string;
    ota?: {
      available?: boolean;
      downloadUrl?: string;
      sizeBytes?: number;
      sha256?: string;
      sha256Short?: string;
    };
  };

  if (!resp.ok || !data.ok || !data.ota?.sha256 || !data.ota?.sizeBytes) {
    throw new Error(
      data.error || `Canlı güncelleme paketi derlenemedi (HTTP ${resp.status}).`
    );
  }

  const version = data.version || LOCAL_APP_VERSION;
  const versionName = data.versionName || normalizeVersionName(version);
  const versionCode = Number(data.versionCode || parseVersionCodeFromVersion(versionName));
  const buildId = data.buildId || LOCAL_APP_BUILD_ID;
  const builtAt = data.builtAt || new Date().toISOString();
  const otaSha256 = normalizeSha256Hex(data.ota.sha256);
  const otaSha256Short = data.ota.sha256Short || otaSha256.slice(0, 12);
  const otaSizeBytes = Number(data.ota.sizeBytes || 0);
  const otaDownloadPath = data.ota.downloadUrl || API_ENDPOINTS.APP_RELEASE_OTA_BUNDLE;
  const finalReleaseId =
    data.releaseId ||
    `rel_${versionCode}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;

  params.onStep?.('uploading_ota', 0);
  const otaResp = await fetch(toAbsoluteApiUrl(otaDownloadPath), {
    method: 'GET',
    cache: 'no-store',
  });
  if (!otaResp.ok) {
    throw new Error(`Derlenen canlı güncelleme paketi alınamadı (HTTP ${otaResp.status}).`);
  }
  const otaBytes = new Uint8Array(await otaResp.arrayBuffer());
  const otaPkgId = makeReleasePackageId('ota', finalReleaseId);

  await uploadReleasePackageToFirestore({
    packageId: otaPkgId,
    releaseId: finalReleaseId,
    kind: 'ota',
    version,
    versionCode,
    buildId,
    fileName: `Vardiya112-ota-${versionName}.bin`,
    contentType: 'application/gzip',
    bytes: otaBytes,
    expectedSha256: otaSha256,
    onProgress: (p) => params.onStep?.('uploading_ota', p.percent),
  });

  params.onStep?.('publishing', 100);
  const publishedReleaseId = await publishCloudAppRelease({
    releaseId: finalReleaseId,
    platform: 'all',
    version,
    versionName,
    versionCode,
    buildId,
    releaseTitle: params.releaseTitle.trim() || `${version} Canlı Güncellemesi`,
    releaseNotes: params.releaseNotes.trim(),
    minSupportedVersionCode: params.minSupportedVersionCode || 0,
    forceUpdate: Boolean(params.forceUpdate),
    otaPackageId: otaPkgId,
    otaSizeBytes,
    otaSha256,
  });

  return {
    releaseId: publishedReleaseId,
    version,
    versionName,
    versionCode,
    buildId,
    builtAt,
    otaPackageId: otaPkgId,
    otaSizeBytes,
    otaSha256,
    otaSha256Short,
  };
}

/** Sunucu yolu (/api/...) ücretsiz sürümde yoktur; paket Firestore'dan iner. Tam adresler aynen kalır. */
function serverlessDirectUrl(url?: string): string | undefined {
  if (!url) return undefined;
  if (!url.startsWith('/')) return url;
  return hasAppServer() || isBuildServerHost() ? toAbsoluteApiUrl(url) : undefined;
}

export async function prepareLiveOtaUpdate(options: {
  releaseId: string;
  version: string;
  versionCode: number;
  buildId?: string;
  otaPackageId?: string;
  otaDownloadUrl?: string;
  otaSizeBytes: number;
  otaSha256: string;
  signal?: AbortSignal;
  onProgress?: (progress: PackageTransferProgress) => void;
}) {
  const directUrl = serverlessDirectUrl(options.otaDownloadUrl);

  const bytes = await downloadVerifiedBinaryWithFallback({
    directUrl,
    packageId: options.otaPackageId,
    preferFirestore: isElectronDesktop() || !hasAppServer(),
    expectedSha256: options.otaSha256,
    expectedSizeBytes: options.otaSizeBytes,
    signal: options.signal,
    onProgress: options.onProgress,
  });

  return bytes;
}

export async function downloadAndInstallLiveOtaUpdate(options: Parameters<typeof prepareLiveOtaUpdate>[0] & {
  preparedBytes?: Awaited<ReturnType<typeof prepareLiveOtaUpdate>>;
}): Promise<ActiveOtaRuntimeMeta> {
  const bytes = options.preparedBytes ?? await prepareLiveOtaUpdate(options);
  const installed = await installVerifiedOtaArchive(bytes, {
    releaseId: options.releaseId,
    expectedSha256: options.otaSha256,
    expectedVersionCode: options.versionCode,
    expectedBuildId: options.buildId,
  });

  markWebReleaseAsApplied({
    releaseId: options.releaseId,
    versionCode: installed.versionCode,
    buildId: installed.buildId,
  });

  return installed;
}

/** Eski APK dosya kaydedemez: yeni APK telefonun tarayıcısından indirilir. */
export const APK_VIA_BROWSER_HINT =
  'Giriş yap, Ayarlar sayfasından "Android uygulamasını indir"e dokun.';

export function openWebAppInBrowser(): Promise<boolean> {
  return openExternalSystemUrl(window.location.origin);
}

/** Yayındaki Android uygulamasını indirir; dosya sunucudaki pakettendir ve özeti denetlenir. Sürümünü döndürür. */
export async function downloadPublishedApk(onProgress?: (percent: number) => void): Promise<string> {
  if (!auth.currentUser) throw new Error('İndirmek için önce giriş yap. Sonra Ayarlar sayfasında aynı düğmeye bas.');
  const release = (await getDoc(doc(db, 'appMeta', 'release'))).data() as Partial<CloudAppReleaseDoc> | undefined;
  if (!release?.version || !release.apkPackageId || !release.apkSha256 || !release.apkSizeBytes) {
    throw new Error('Yayında indirilebilecek bir Android uygulaması yok. Yöneticinden yayınlamasını iste.');
  }
  await downloadVerifiedApkToDevice({
    version: release.version,
    apkPackageId: release.apkPackageId,
    apkSizeBytes: release.apkSizeBytes,
    apkSha256: release.apkSha256,
    onProgress: (p) => onProgress?.(p.percent),
  });
  return release.version;
}

export async function downloadVerifiedApkToDevice(options: {
  version: string;
  apkPackageId?: string;
  apkDownloadUrl?: string;
  apkSizeBytes: number;
  apkSha256: string;
  signal?: AbortSignal;
  onProgress?: (progress: PackageTransferProgress) => void;
}): Promise<void> {
  if (isOutdatedApkShell()) {
    await openWebAppInBrowser();
    throw new Error(`Bu APK dosya kaydedemiyor, tarayıcı açıldı. ${APK_VIA_BROWSER_HINT}`);
  }
  const directUrl = serverlessDirectUrl(options.apkDownloadUrl);

  const bytes = await downloadVerifiedBinaryWithFallback({
    directUrl,
    packageId: options.apkPackageId,
    preferFirestore: !hasAppServer(),
    expectedSha256: options.apkSha256,
    expectedSizeBytes: options.apkSizeBytes,
    signal: options.signal,
    onProgress: options.onProgress,
  });

  const safeVer = options.version.replace(/[^a-zA-Z0-9._-]/g, '');
  const fileName = `Vardiya112-${safeVer || 'guncel'}.apk`;
  if (hasModernShell()) {
    const saved = await deliverFileWithShell({
      base64: uint8ToBase64(bytes),
      fileName,
      mimeType: ANDROID_APK_MIME_TYPE,
      title: 'Vardiya 112',
      action: 'save',
    });
    if (!saved) throw new Error('APK İndirilenler klasörüne kaydedilemedi.');
    return;
  }
  triggerBrowserFileDownload(bytes, fileName, ANDROID_APK_MIME_TYPE);
}

// ============================================================================
// 3. SERVICE WORKER BRIDGE (WEB / PWA LIVE RELOAD)
// ============================================================================
let swRegistrationRef: ServiceWorkerRegistration | null = null;
let swUpdateRunner: ((reloadPage?: boolean) => Promise<void>) | null = null;
let swInitialized = false;
const swNeedRefreshListeners = new Set<() => void>();

export function onServiceWorkerNeedRefresh(listener: () => void): () => void {
  swNeedRefreshListeners.add(listener);
  return () => {
    swNeedRefreshListeners.delete(listener);
  };
}

export async function initServiceWorkerUpdater(): Promise<void> {
  if (swInitialized || typeof window === 'undefined' || import.meta.env.DEV) return;
  if (!('serviceWorker' in navigator)) return;
  if (isCapacitorNative()) {
    // APK kendi dosyalarını taşır. Eski sürümlerin kaydettiği service worker yeni dosyaların
    // yerine önbellektekileri vermesin.
    try {
      const registrations = await navigator.serviceWorker.getRegistrations();
      await Promise.all(registrations.map((registration) => registration.unregister()));
    } catch {
      // Kayıt okunamazsa yapılacak bir şey yok.
    }
    return;
  }
  swInitialized = true;

  try {
    const { registerSW } = await import('virtual:pwa-register');
    swUpdateRunner = registerSW({
      immediate: true,
      onNeedRefresh() {
        for (const cb of swNeedRefreshListeners) {
          cb();
        }
      },
      onRegisteredSW(_swUrl, registration) {
        if (registration) {
          swRegistrationRef = registration;
        }
      },
    });
  } catch {
    // SW registration is optional (e.g., restricted iframe)
  }
}

export async function triggerServiceWorkerCheck(): Promise<void> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator) || isCapacitorNative()) {
    return;
  }
  try {
    if (swRegistrationRef) {
      await swRegistrationRef.update();
      return;
    }
    const reg = await navigator.serviceWorker.getRegistration();
    if (reg) {
      swRegistrationRef = reg;
      await reg.update();
    }
  } catch {
    // Ignore transient network errors during SW update check
  }
}

export async function applyWebOrPwaLiveUpdate(options?: {
  releaseId?: string;
  versionCode?: number;
  buildId?: string;
}): Promise<void> {
  markWebReleaseAsApplied(options);

  try {
    await triggerServiceWorkerCheck();
    if (swUpdateRunner) {
      await swUpdateRunner(false);
    }
    if (swRegistrationRef?.waiting) {
      swRegistrationRef.waiting.postMessage({ type: 'SKIP_WAITING' });
    }
  } catch {
    // Continue to cache purge & reload
  }

  if (typeof window !== 'undefined' && 'caches' in window) {
    try {
      const keys = await window.caches.keys();
      await Promise.all(
        keys
          .filter((k) => !k.includes('google-fonts'))
          .map((k) => window.caches.delete(k))
      );
    } catch {
      // Ignore cache API restrictions
    }
  }

  if (typeof window !== 'undefined') {
    const url = new URL(window.location.href);
    url.searchParams.set('_upd', String(Date.now()));
    window.location.replace(url.toString());
  }
}

// ============================================================================
// 4. NATIVE ANDROID IN-APP DOWNLOAD, CRYPTOGRAPHIC VERIFY & INSTALLER BRIDGE
// ============================================================================
export interface NativeDownloadProgressEvent {
  state: 'downloading' | 'verifying';
  percent: number;
  bytesDownloaded: number;
  totalBytes: number;
}

interface VardiyaAppUpdateNativePlugin {
  getInstalledAppInfo(): Promise<NativeInstalledAppInfo>;
  canRequestPackageInstalls(): Promise<{ granted: boolean }>;
  openUnknownAppSourcesSettings(): Promise<{ granted: boolean }>;
  cancelDownload(): Promise<{ cancelled: boolean }>;
  cleanupOldApks(opts: { keepFileName?: string }): Promise<{ deletedCount: number }>;
  verifyExistingApkFile?(opts: {
    filePath: string;
    expectedAppId: string;
    expectedVersionCode: number;
    expectedSizeBytes: number;
    expectedSha256: string;
    expectedSigningCertSha256: string;
  }): Promise<{
    valid: boolean;
    reason?: string;
    filePath?: string;
    fileName?: string;
    sizeBytes?: number;
    sha256?: string;
    signingCertSha256?: string;
    appId?: string;
    versionCode?: number;
    versionName?: string;
  }>;
  downloadAndVerifyApk(opts: {
    downloadUrl: string;
    releaseId: string;
    expectedAppId: string;
    expectedVersionCode: number;
    expectedSizeBytes: number;
    expectedSha256: string;
    expectedSigningCertSha256: string;
  }): Promise<{
    verified: boolean;
    filePath: string;
    fileName: string;
    sizeBytes: number;
    sha256: string;
    signingCertSha256: string;
    appId: string;
    versionCode: number;
    versionName: string;
  }>;
  installVerifiedApk(opts: { filePath: string }): Promise<{
    launched: boolean;
    cancelled: boolean;
    resultCode: number;
  }>;
  addListener?(
    eventName: 'apkDownloadProgress',
    cb: (data: NativeDownloadProgressEvent) => void
  ): Promise<{ remove: () => Promise<void> }>;
}

function getNativeUpdatePlugin(): VardiyaAppUpdateNativePlugin | null {
  return getNativePlugin<VardiyaAppUpdateNativePlugin>('VardiyaAppUpdate');
}

export function hasNativeAndroidUpdaterPlugin(): boolean {
  const plugin = getNativeUpdatePlugin();
  return Boolean(
    plugin &&
      typeof plugin.getInstalledAppInfo === 'function' &&
      typeof plugin.downloadAndVerifyApk === 'function' &&
      typeof plugin.installVerifiedApk === 'function'
  );
}

export async function getNativeInstalledAppInfo(): Promise<NativeInstalledAppInfo> {
  const plugin = getNativeUpdatePlugin();
  if (plugin && typeof plugin.getInstalledAppInfo === 'function') {
    try {
      const res = await plugin.getInstalledAppInfo();
      return {
        appId: res.appId || ANDROID_APPLICATION_ID,
        versionName: res.versionName || LOCAL_APP_VERSION_NAME,
        versionCode:
          typeof res.versionCode === 'number' && res.versionCode > 0
            ? res.versionCode
            : LOCAL_APP_VERSION_CODE,
        signingCertSha256: normalizeSigningCertSha256(res.signingCertSha256),
        canRequestPackageInstalls: res.canRequestPackageInstalls !== false,
      };
    } catch {
      // fallback below
    }
  }

  return {
    appId: ANDROID_APPLICATION_ID,
    versionName: LOCAL_APP_VERSION_NAME,
    versionCode: LOCAL_APP_VERSION_CODE,
    signingCertSha256: EXPECTED_APK_SIGNING_CERT_SHA256,
    canRequestPackageInstalls: true,
  };
}

export async function subscribeNativeApkDownloadProgress(
  onProgress: (ev: NativeDownloadProgressEvent) => void
): Promise<() => void> {
  const plugin = getNativeUpdatePlugin();
  if (!plugin || typeof plugin.addListener !== 'function') {
    return () => {};
  }
  try {
    const handle = await plugin.addListener('apkDownloadProgress', onProgress);
    return () => {
      void handle.remove().catch(() => {});
    };
  } catch {
    return () => {};
  }
}

export async function cancelNativeApkDownload(): Promise<void> {
  const plugin = getNativeUpdatePlugin();
  if (plugin && typeof plugin.cancelDownload === 'function') {
    await plugin.cancelDownload().catch(() => {});
  }
}

export async function openNativeUnknownAppSourcesSettings(): Promise<boolean> {
  const plugin = getNativeUpdatePlugin();
  if (!plugin || typeof plugin.openUnknownAppSourcesSettings !== 'function') {
    return false;
  }
  try {
    const res = await plugin.openUnknownAppSourcesSettings();
    return Boolean(res?.granted);
  } catch {
    return false;
  }
}

export async function checkNativeCanRequestPackageInstalls(): Promise<boolean> {
  const plugin = getNativeUpdatePlugin();
  if (!plugin || typeof plugin.canRequestPackageInstalls !== 'function') {
    return true;
  }
  try {
    const res = await plugin.canRequestPackageInstalls();
    return Boolean(res?.granted);
  } catch {
    return false;
  }
}

export async function cleanupNativeOldApks(keepFileName?: string): Promise<void> {
  const plugin = getNativeUpdatePlugin();
  if (plugin && typeof plugin.cleanupOldApks === 'function') {
    await plugin.cleanupOldApks({ keepFileName: keepFileName || '' }).catch(() => {});
  }
}

export async function verifyExistingNativeApkFile(opts: {
  filePath: string;
  expectedVersionCode: number;
  expectedSizeBytes?: number;
  expectedSha256?: string;
  expectedSigningCertSha256?: string;
}): Promise<{ valid: boolean; filePath?: string; reason?: string }> {
  if (!opts.filePath) {
    return { valid: false, reason: 'MISSING_FILE_PATH' };
  }
  const plugin = getNativeUpdatePlugin();
  if (!plugin || typeof plugin.verifyExistingApkFile !== 'function') {
    return { valid: false, reason: 'PLUGIN_UNAVAILABLE' };
  }
  try {
    const res = await plugin.verifyExistingApkFile({
      filePath: opts.filePath,
      expectedAppId: ANDROID_APPLICATION_ID,
      expectedVersionCode: Number(opts.expectedVersionCode || 0),
      expectedSizeBytes: Number(opts.expectedSizeBytes || 0),
      expectedSha256: normalizeSha256Hex(opts.expectedSha256),
      expectedSigningCertSha256: normalizeSigningCertSha256(
        opts.expectedSigningCertSha256 || EXPECTED_APK_SIGNING_CERT_SHA256
      ),
    });
    if (res?.valid && res.filePath) {
      return { valid: true, filePath: res.filePath };
    }
    return { valid: false, reason: res?.reason || 'VERIFY_FAILED' };
  } catch {
    return { valid: false, reason: 'VERIFY_ERROR' };
  }
}

export async function installVerifiedNativeApkFile(filePath: string): Promise<{
  outcome: 'launched' | 'installer_cancelled' | 'permission_required' | 'error';
  error?: string;
}> {
  const plugin = getNativeUpdatePlugin();
  if (!plugin || typeof plugin.installVerifiedApk !== 'function') {
    return { outcome: 'error', error: 'Native yükleyici eklentisi bulunamadı.' };
  }
  try {
    const canInstall = await checkNativeCanRequestPackageInstalls();
    if (!canInstall) {
      return {
        outcome: 'permission_required',
        error: 'Android yükleyicisi için "Bilinmeyen uygulamaları yükle" izni gerekiyor.',
      };
    }
    const installRes = await plugin.installVerifiedApk({ filePath });
    if (installRes?.cancelled) {
      return {
        outcome: 'installer_cancelled',
        error: 'Yükleme kullanıcı tarafından iptal edildi veya tamamlanmadı.',
      };
    }
    return { outcome: 'launched' };
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code || '';
    const msg = err instanceof Error ? err.message : String(err);
    if (code === 'PERMISSION_REQUIRED' || /PERMISSION_REQUIRED/i.test(msg)) {
      return {
        outcome: 'permission_required',
        error: 'Bilinmeyen kaynaklardan uygulama yükleme izni verilmedi.',
      };
    }
    return { outcome: 'error', error: msg || 'Android sistem yükleyicisi açılamadı.' };
  }
}

export interface NativeApkUpdateExecutionResult {
  outcome:
    | 'installing'
    | 'ready_to_install'
    | 'permission_required'
    | 'cancelled'
    | 'external_fallback'
    | 'error';
  verifiedFilePath?: string;
  error?: string;
  errorCode?: string;
}

function isUrlLikelyExpiredSignedUrl(rawUrl: string): boolean {
  try {
    const u = new URL(rawUrl);
    const googDate = u.searchParams.get('X-Goog-Date');
    const googExpires = Number(u.searchParams.get('X-Goog-Expires') || 0);
    if (!googDate || !googExpires) return false;
    // YYYYMMDDTHHMMSSZ
    const match = googDate.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z$/);
    if (!match) return false;
    const issuedMs = Date.UTC(
      Number(match[1]),
      Number(match[2]) - 1,
      Number(match[3]),
      Number(match[4]),
      Number(match[5]),
      Number(match[6])
    );
    return Date.now() >= issuedMs + (googExpires - 60) * 1000;
  } catch {
    return false;
  }
}

export async function triggerNativeApkUpdateDownload(options: {
  apkDownloadUrl?: string;
  versionTag?: string;
  versionCode?: number;
  apkSizeBytes?: number;
  apkSha256?: string;
  signingCertSha256?: string;
  apkHash?: string;
  releaseId?: string;
  onStageChange?: (stage: 'downloading' | 'verifying' | 'ready_to_install' | 'installing') => void;
}): Promise<NativeApkUpdateExecutionResult> {
  const extraHosts = getClientExtraAllowedHosts();
  let candidateUrl = (options.apkDownloadUrl || '').trim();
  let sha256 = normalizeSha256Hex(options.apkSha256);
  let sizeBytes = Number(options.apkSizeBytes || 0);
  let signingCert = normalizeSigningCertSha256(
    options.signingCertSha256 || EXPECTED_APK_SIGNING_CERT_SHA256
  );

  if (candidateUrl && isUrlLikelyExpiredSignedUrl(candidateUrl)) {
    const refreshed = await refreshServerApkDownloadUrl();
    if (refreshed?.downloadUrl) {
      candidateUrl = refreshed.downloadUrl;
      if (!sha256 && refreshed.sha256) sha256 = refreshed.sha256;
      if (sizeBytes <= 0 && refreshed.sizeBytes > 0) sizeBytes = refreshed.sizeBytes;
      if (refreshed.signingCertSha256) signingCert = refreshed.signingCertSha256;
    }
  }

  if (!candidateUrl) {
    return {
      outcome: 'error',
      error: 'Geçerli bir APK indirme bağlantısı bulunamadı.',
      errorCode: 'MISSING_URL',
    };
  }

  const absoluteUrl = candidateUrl.startsWith('/') ? toAbsoluteApiUrl(candidateUrl) : candidateUrl;
  if (!isTrustedApkDownloadUrl(absoluteUrl, { allowRelativeApiPath: false, extraAllowedHosts: extraHosts })) {
    return {
      outcome: 'error',
      error: 'Güvensiz (HTTP) veya yetkisiz APK indirme bağlantısı engellendi.',
      errorCode: 'UNTRUSTED_URL',
    };
  }

  if (!sha256 || sizeBytes <= 0 || !signingCert) {
    return {
      outcome: 'error',
      error: 'APK doğrulama bilgileri (SHA-256, dosya boyutu veya imza sertifikası) eksik.',
      errorCode: 'INVALID_MANIFEST',
    };
  }

  const plugin = getNativeUpdatePlugin();
  if (!plugin || typeof plugin.downloadAndVerifyApk !== 'function') {
    // Legacy shell fallback (no custom native plugin compiled into APK yet): still strictly HTTPS-only
    const opened = await openExternalSystemUrl(absoluteUrl);
    if (!opened) {
      return {
        outcome: 'error',
        error: 'İndirme bağlantısı açılamadı.',
        errorCode: 'EXTERNAL_OPEN_FAILED',
      };
    }
    return { outcome: 'external_fallback' };
  }

  try {
    options.onStageChange?.('downloading');
    const downloadOnce = async (targetUrl: string) =>
      plugin.downloadAndVerifyApk({
        downloadUrl: targetUrl,
        releaseId: options.releaseId || options.versionTag || `vc${options.versionCode || 0}`,
        expectedAppId: ANDROID_APPLICATION_ID,
        expectedVersionCode: Number(options.versionCode || 0),
        expectedSizeBytes: sizeBytes,
        expectedSha256: sha256,
        expectedSigningCertSha256: signingCert,
      });

    let verifiedResult: Awaited<ReturnType<typeof downloadOnce>>;
    try {
      verifiedResult = await downloadOnce(absoluteUrl);
    } catch (firstErr: unknown) {
      const code = (firstErr as { code?: string })?.code || '';
      if (code === 'HTTP_403' || code === 'HTTP_404' || code === 'HTTP_410') {
        const refreshed = await refreshServerApkDownloadUrl();
        if (
          refreshed?.downloadUrl &&
          refreshed.downloadUrl !== absoluteUrl &&
          isTrustedApkDownloadUrl(refreshed.downloadUrl, {
            allowRelativeApiPath: false,
            extraAllowedHosts: extraHosts,
          })
        ) {
          verifiedResult = await downloadOnce(refreshed.downloadUrl);
        } else {
          throw firstErr;
        }
      } else {
        throw firstErr;
      }
    }

    options.onStageChange?.('ready_to_install');

    const targetCode = Number(options.versionCode || verifiedResult.versionCode || 0);
    setPendingAndroidInstallState({
      targetVersionCode: targetCode,
      targetVersionName: verifiedResult.versionName || options.versionTag || '',
      releaseId: options.releaseId || '',
      filePath: verifiedResult.filePath,
      expectedSizeBytes: sizeBytes,
      expectedSha256: sha256,
      expectedSigningCertSha256: signingCert,
      startedAt: Date.now(),
    });

    const canInstall = await checkNativeCanRequestPackageInstalls();
    if (!canInstall) {
      return {
        outcome: 'permission_required',
        verifiedFilePath: verifiedResult.filePath,
        error: 'Uygulamayı güncellemek için Android Ayarlarından yükleme izni vermelisiniz.',
        errorCode: 'PERMISSION_REQUIRED',
      };
    }

    options.onStageChange?.('installing');
    const installRes = await installVerifiedNativeApkFile(verifiedResult.filePath);
    if (installRes.outcome === 'permission_required') {
      return {
        outcome: 'permission_required',
        verifiedFilePath: verifiedResult.filePath,
        error: installRes.error,
        errorCode: 'PERMISSION_REQUIRED',
      };
    }
    if (installRes.outcome === 'installer_cancelled') {
      return {
        outcome: 'error',
        verifiedFilePath: verifiedResult.filePath,
        error: installRes.error,
        errorCode: 'INSTALLER_CANCELLED',
      };
    }
    if (installRes.outcome === 'error') {
      return {
        outcome: 'error',
        verifiedFilePath: verifiedResult.filePath,
        error: installRes.error,
        errorCode: 'INSTALLER_ERROR',
      };
    }

    return {
      outcome: 'installing',
      verifiedFilePath: verifiedResult.filePath,
    };
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code || 'DOWNLOAD_ERROR';
    const message = err instanceof Error ? err.message : String(err);
    if (code === 'CANCELLED' || /CANCELLED|iptal edildi/i.test(message)) {
      return {
        outcome: 'cancelled',
        error: 'İndirme iptal edildi.',
        errorCode: 'CANCELLED',
      };
    }
    return {
      outcome: 'error',
      error: message || 'APK indirilemedi veya doğrulanamadı.',
      errorCode: code,
    };
  }
}

export async function triggerNativeIosStoreUpdate(iosStoreUrl?: string): Promise<boolean> {
  if (!iosStoreUrl || !isTrustedIosStoreUrl(iosStoreUrl)) {
    return false;
  }
  return openExternalSystemUrl(iosStoreUrl);
}

export async function openLiveCloudWebVersion(): Promise<boolean> {
  return openExternalSystemUrl(DEFAULT_CLOUD_API_BASE);
}
