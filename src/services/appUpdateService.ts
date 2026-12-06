// Server-Connected In-App Live Update Service (Web, Installed PWA & Android APK)
// Combines:
//  1) Automatic VitePWA / Workbox Service Worker updates
//  2) Live server build polling via GET /api/app-version
//  3) Real-time Super Admin push broadcasts via Firestore /appMeta/release

import { doc, getDoc, onSnapshot, serverTimestamp, setDoc } from 'firebase/firestore';
import { auth, db } from '../firebase';
import { API_ENDPOINTS, DEFAULT_CLOUD_API_BASE } from '../config/appConfig';
import { apiGetJson, toAbsoluteApiUrl } from './api/apiClient';
import { isCapacitorNative, openExternalSystemUrl } from './platform/platformService';
import { APP_VERSION_LABEL } from '../components/DeveloperInfoModal';

export interface ServerApkInfo {
  available: boolean;
  downloadUrl: string;
  sizeBytes: number;
  sha256Short: string;
  updatedAt: string;
}

export interface ServerAppVersionManifest {
  ok: boolean;
  version: string;
  buildId: string;
  builtAt: string;
  releaseTitle: string;
  environment?: string;
  apk?: ServerApkInfo;
  serverTime?: string;
}

export interface CloudAppReleaseDoc {
  version: string;
  buildId: string;
  releaseId: string;
  releaseTitle: string;
  releaseNotes: string;
  forceUpdate: boolean;
  apkDownloadUrl: string;
  publishedByUid: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export const LOCAL_APP_VERSION: string =
  typeof __APP_VERSION__ !== 'undefined' && __APP_VERSION__ ? __APP_VERSION__ : APP_VERSION_LABEL;

export const LOCAL_APP_BUILD_ID: string =
  typeof __APP_BUILD_ID__ !== 'undefined' && __APP_BUILD_ID__ ? __APP_BUILD_ID__ : 'dev-live';

export const LOCAL_APP_BUILT_AT: string =
  typeof __APP_BUILT_AT__ !== 'undefined' && __APP_BUILT_AT__ ? __APP_BUILT_AT__ : '';

const APPLIED_RELEASE_STORAGE_KEY = 'vardiya112_applied_release_id_v1';
const APPLIED_APK_HASH_STORAGE_KEY = 'vardiya112_applied_apk_hash_v1';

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
    }
  } catch {
    // ignore storage limits
  }
}

export function getAppliedApkHash(): string {
  try {
    return localStorage.getItem(APPLIED_APK_HASH_STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

export function setAppliedApkHash(hash: string): void {
  try {
    if (hash) {
      localStorage.setItem(APPLIED_APK_HASH_STORAGE_KEY, hash);
    }
  } catch {
    // ignore storage limits
  }
}

/**
 * Compares version labels like "v3.2" vs "v3.3".
 * Returns > 0 if `a` is newer than `b`, < 0 if older, 0 if equal.
 */
export function compareSemverLabels(a: string, b: string): number {
  const parse = (raw: string): number[] =>
    raw
      .replace(/^v/i, '')
      .split('.')
      .map((n) => {
        const parsed = parseInt(n, 10);
        return Number.isFinite(parsed) ? parsed : 0;
      });
  const pa = parse(a || '0');
  const pb = parse(b || '0');
  const len = Math.max(pa.length, pb.length);
  for (let i = 0; i < len; i++) {
    const diff = (pa[i] || 0) - (pb[i] || 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

export function formatApkSizeMB(sizeBytes?: number): string {
  if (!sizeBytes || sizeBytes <= 0) return '';
  const mb = sizeBytes / (1024 * 1024);
  return `${mb.toFixed(1)} MB`;
}

// ============================================================================
// 1. LIVE SERVER VERSION MANIFEST FETCH (/api/app-version)
// ============================================================================
export async function fetchServerAppVersion(): Promise<ServerAppVersionManifest | null> {
  try {
    const cacheBust = `t=${Date.now()}`;
    const data = await apiGetJson<ServerAppVersionManifest>(
      `${API_ENDPOINTS.APP_VERSION}?${cacheBust}`,
      {
        requiresAuth: false,
        timeoutMs: 8000,
        retries: 1,
      }
    );
    if (data && data.ok && data.buildId && data.version) {
      return data;
    }
    return null;
  } catch {
    return null;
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
        onData({
          version: raw.version,
          buildId: typeof raw.buildId === 'string' ? raw.buildId : '',
          releaseId: raw.releaseId,
          releaseTitle: typeof raw.releaseTitle === 'string' ? raw.releaseTitle : 'Yeni Sürüm Hazır',
          releaseNotes: typeof raw.releaseNotes === 'string' ? raw.releaseNotes : '',
          forceUpdate: Boolean(raw.forceUpdate),
          apkDownloadUrl: typeof raw.apkDownloadUrl === 'string' ? raw.apkDownloadUrl : '',
          publishedByUid: typeof raw.publishedByUid === 'string' ? raw.publishedByUid : '',
          createdAt: raw.createdAt,
          updatedAt: raw.updatedAt,
        });
      },
      () => {
        // Non-fatal: server polling (/api/app-version) continues to operate independently
        onData(null);
      }
    );
  } catch {
    return () => {};
  }
}

/**
 * Normalizes an APK download link for Firestore /appMeta/release:
 * - Converts Google Drive share links into direct download links
 * - Accepts any public HTTPS URL (Cloud Run, GitHub Releases, Drive, Firebase Storage, etc.)
 * - Resolves relative /api/apk/... paths to current public origin when publishing from a live deployed host
 */
export function normalizeApkDownloadUrl(rawInput?: string): string {
  const trimmed = (rawInput || '').trim();
  if (!trimmed) {
    if (
      typeof window !== 'undefined' &&
      window.location?.protocol === 'https:' &&
      !window.location.hostname.startsWith('ais-dev-') &&
      window.location.hostname !== 'localhost'
    ) {
      return `${window.location.origin}/api/apk/download/Vardiya112.apk`.slice(0, 300);
    }
    return '/api/apk/download/Vardiya112.apk';
  }

  // Convert Google Drive share/download URLs into direct binary download URLs
  // that bypass Google Drive's large-file/APK HTML confirmation page on Android Chrome
  const gdriveFileMatch = trimmed.match(/https?:\/\/drive\.google\.com\/file\/d\/([A-Za-z0-9_-]+)/i);
  if (gdriveFileMatch && gdriveFileMatch[1]) {
    return `https://drive.usercontent.google.com/download?id=${gdriveFileMatch[1]}&export=download&confirm=t`;
  }
  const gdriveQueryMatch = trimmed.match(
    /https?:\/\/drive\.(?:usercontent\.)?google\.com\/(?:open|uc|download)\?[^#]*\bid=([A-Za-z0-9_-]+)/i
  );
  if (gdriveQueryMatch && gdriveQueryMatch[1]) {
    return `https://drive.usercontent.google.com/download?id=${gdriveQueryMatch[1]}&export=download&confirm=t`;
  }

  if (trimmed.startsWith('https://')) {
    return trimmed.slice(0, 300);
  }
  if (trimmed.startsWith('/api/apk/')) {
    return trimmed.slice(0, 300);
  }
  return '/api/apk/download/Vardiya112.apk';
}

export async function publishCloudAppRelease(payload: {
  version: string;
  buildId: string;
  releaseTitle: string;
  releaseNotes: string;
  forceUpdate: boolean;
  apkDownloadUrl?: string;
}): Promise<string> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Güncelleme yayınlamak için Ana Yönetici hesabıyla giriş yapmalısınız.');
  }

  const version = payload.version.trim().slice(0, 24) || LOCAL_APP_VERSION;
  const buildId = payload.buildId.trim().slice(0, 64) || LOCAL_APP_BUILD_ID;
  const releaseTitle = payload.releaseTitle.trim().slice(0, 140) || `${version} Güncellemesi`;
  const releaseNotes = payload.releaseNotes.trim().slice(0, 800);
  const apkDownloadUrl = normalizeApkDownloadUrl(payload.apkDownloadUrl);

  const releaseId = `rel_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const ref = doc(db, 'appMeta', 'release');
  const existingSnap = await getDoc(ref);

  if (existingSnap.exists()) {
    await setDoc(
      ref,
      {
        version,
        buildId,
        releaseId,
        releaseTitle,
        releaseNotes,
        forceUpdate: Boolean(payload.forceUpdate),
        apkDownloadUrl,
        publishedByUid: user.uid,
        createdAt: existingSnap.data()?.createdAt || serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
      { merge: false }
    );
  } else {
    await setDoc(ref, {
      version,
      buildId,
      releaseId,
      releaseTitle,
      releaseNotes,
      forceUpdate: Boolean(payload.forceUpdate),
      apkDownloadUrl,
      publishedByUid: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  // Mark publisher's own device as already aware of this broadcast if same build
  if (buildId === LOCAL_APP_BUILD_ID) {
    setAppliedReleaseId(releaseId);
  }

  return releaseId;
}

// ============================================================================
// 3. SERVICE WORKER BRIDGE & SEAMLESS CLIENT RELOAD / APK INSTALLER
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
  if (!('serviceWorker' in navigator) || isCapacitorNative()) return;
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
}): Promise<void> {
  if (options?.releaseId) {
    setAppliedReleaseId(options.releaseId);
  }

  // 1. Trigger Workbox SW update & skipWaiting if registered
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

  // 2. Purge outdated JS/HTML CacheStorage entries (preserve Google Fonts cache for speed)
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

  // 3. Reload cleanly into the freshly served bundle (preserving localStorage & session)
  if (typeof window !== 'undefined') {
    const url = new URL(window.location.href);
    url.searchParams.set('_upd', String(Date.now()));
    window.location.replace(url.toString());
  }
}

export async function triggerNativeApkUpdateDownload(options?: {
  apkDownloadUrl?: string;
  versionTag?: string;
  apkHash?: string;
  releaseId?: string;
}): Promise<boolean> {
  // Note: Do NOT mark `appliedReleaseId` here — starting the browser download does not mean
  // the user finished installing the APK. Once the new APK is installed, LOCAL_APP_VERSION
  // and LOCAL_APP_BUILD_ID automatically match the release and clear the update prompt.
  const normalized = normalizeApkDownloadUrl(options?.apkDownloadUrl);
  const baseUrl = toAbsoluteApiUrl(normalized);
  const isInternalApkRoute = baseUrl.includes('/api/apk/');
  const finalUrl = isInternalApkRoute
    ? `${baseUrl}${baseUrl.includes('?') ? '&' : '?'}v=${encodeURIComponent(
        options?.apkHash || options?.versionTag || String(Date.now())
      )}`
    : baseUrl;
  return openExternalSystemUrl(finalUrl);
}

export async function openLiveCloudWebVersion(): Promise<boolean> {
  return openExternalSystemUrl(DEFAULT_CLOUD_API_BASE);
}
