// React Hook for Server-Connected In-App Live Updates across Web, Installed PWA & Android APK
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  CloudAppReleaseDoc,
  LOCAL_APP_BUILD_ID,
  LOCAL_APP_BUILT_AT,
  LOCAL_APP_VERSION,
  ServerAppVersionManifest,
  applyWebOrPwaLiveUpdate,
  compareSemverLabels,
  fetchServerAppVersion,
  getAppliedReleaseId,
  initServiceWorkerUpdater,
  onServiceWorkerNeedRefresh,
  openLiveCloudWebVersion,
  subscribeToCloudAppRelease,
  triggerNativeApkUpdateDownload,
  triggerServiceWorkerCheck,
} from '../services/appUpdateService';
import {
  getPlatformInfo,
  subscribeAppLifecycle,
  subscribeOnlineStatus,
} from '../services/platform/platformService';

export type UpdateSourceReason = 'sw' | 'server_build' | 'cloud_release' | null;

export interface AppUpdateState {
  localVersion: string;
  localBuildId: string;
  isNativeApk: boolean;
  isStandalonePwa: boolean;
  serverManifest: ServerAppVersionManifest | null;
  cloudRelease: CloudAppReleaseDoc | null;
  updateAvailable: boolean;
  updateReason: UpdateSourceReason;
  forceUpdate: boolean;
  latestVersion: string;
  latestBuildId: string;
  releaseTitle: string;
  releaseNotes: string;
  apkDownloadUrl: string;
  apkSizeBytes: number;
  apkSha256Short: string;
  isChecking: boolean;
  isApplying: boolean;
  lastCheckedAt: number | null;
  dismissed: boolean;
  checkForUpdates: (options?: { manual?: boolean }) => Promise<{
    hasUpdate: boolean;
    latestVersion: string;
    error?: string;
  }>;
  applyUpdate: () => Promise<void>;
  openLiveWebApp: () => Promise<void>;
  dismissBanner: () => void;
}

const POLL_INTERVAL_MS = 5 * 60 * 1000; // Check every 5 minutes while open
const DISMISSED_UPDATE_KEY_STORAGE = 'vardiya112_dismissed_update_key_v1';

function readDismissedUpdateKey(): string {
  try {
    return localStorage.getItem(DISMISSED_UPDATE_KEY_STORAGE) || '';
  } catch {
    return '';
  }
}

function writeDismissedUpdateKey(key: string): void {
  try {
    if (key) {
      localStorage.setItem(DISMISSED_UPDATE_KEY_STORAGE, key);
    } else {
      localStorage.removeItem(DISMISSED_UPDATE_KEY_STORAGE);
    }
  } catch {
    // ignore storage errors
  }
}

function isRemoteTimestampStrictlyNewer(remoteIso?: string, localIso?: string): boolean {
  if (!remoteIso || !localIso) return true;
  const r = Date.parse(remoteIso);
  const l = Date.parse(localIso);
  if (!Number.isFinite(r) || !Number.isFinite(l)) return true;
  return r > l + 5000;
}

export function useAppUpdate(): AppUpdateState {
  const platform = getPlatformInfo();
  const isNativeApk = platform.isNative;
  const isStandalonePwa = platform.isStandalonePWA;

  const [serverManifest, setServerManifest] = useState<ServerAppVersionManifest | null>(null);
  const [cloudRelease, setCloudRelease] = useState<CloudAppReleaseDoc | null>(null);
  const [swNeedRefresh, setSwNeedRefresh] = useState(false);
  const [isChecking, setIsChecking] = useState(false);
  const [isApplying, setIsApplying] = useState(false);
  const [lastCheckedAt, setLastCheckedAt] = useState<number | null>(null);
  const [dismissedKey, setDismissedKey] = useState<string>(() => readDismissedUpdateKey());
  const checkingRef = useRef(false);

  // Clean up temporary cache-bust query param (`?_upd=...`) after a successful live update reload
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const url = new URL(window.location.href);
      if (url.searchParams.has('_upd')) {
        url.searchParams.delete('_upd');
        window.history.replaceState({}, '', url.toString());
      }
    } catch {
      // ignore
    }
  }, []);

  // Initialize VitePWA Service Worker listener in production Web/PWA
  useEffect(() => {
    void initServiceWorkerUpdater();
    return onServiceWorkerNeedRefresh(() => {
      setSwNeedRefresh(true);
    });
  }, []);

  // Subscribe to real-time Super Admin release broadcasts (/appMeta/release)
  useEffect(() => {
    return subscribeToCloudAppRelease((rel) => {
      setCloudRelease(rel);
    });
  }, []);

  // Evaluate whether the running build is genuinely behind server manifest, cloud broadcast, or SW.
  // Forward-only: never prompts to downgrade when running a newer version or newer build timestamp.
  const evaluateUpdate = useCallback(
    (
      manifest: ServerAppVersionManifest | null,
      release: CloudAppReleaseDoc | null,
      hasSwRefresh: boolean
    ): {
      hasUpdate: boolean;
      reason: UpdateSourceReason;
      force: boolean;
      latestVersion: string;
      latestBuildId: string;
      releaseTitle: string;
      releaseNotes: string;
      apkDownloadUrl: string;
      apkSizeBytes: number;
      apkSha256Short: string;
      key: string;
    } => {
      const appliedReleaseId = getAppliedReleaseId();
      const isDevClient = import.meta.env.DEV || LOCAL_APP_BUILD_ID === 'dev-live';

      // 1. Check live server /api/app-version (forward-only: newer semver OR same semver with strictly newer builtAt)
      const serverVersionCmp = manifest?.version
        ? compareSemverLabels(manifest.version, LOCAL_APP_VERSION)
        : -1;
      const serverVersionNewer = serverVersionCmp > 0;
      const serverBuildNewer =
        serverVersionCmp === 0 &&
        !isDevClient &&
        Boolean(manifest?.buildId) &&
        manifest!.buildId !== 'dev-live' &&
        manifest!.buildId !== LOCAL_APP_BUILD_ID &&
        isRemoteTimestampStrictlyNewer(manifest?.builtAt, LOCAL_APP_BUILT_AT);

      // 2. Check real-time Firestore /appMeta/release broadcast (forward-only: ignore older/stale releases!)
      const releaseVersionCmp = release?.version
        ? compareSemverLabels(release.version, LOCAL_APP_VERSION)
        : -1;
      const releaseVersionNewer = releaseVersionCmp > 0;
      const releaseSameVersionNewerBuild =
        releaseVersionCmp === 0 &&
        !isDevClient &&
        Boolean(release?.buildId) &&
        release!.buildId !== 'dev-live' &&
        release!.buildId !== LOCAL_APP_BUILD_ID;
      const releaseBroadcastUnapplied =
        Boolean(release?.releaseId) &&
        release!.releaseId !== appliedReleaseId &&
        (releaseVersionNewer || releaseSameVersionNewerBuild);

      let reason: UpdateSourceReason = null;
      if (hasSwRefresh) {
        reason = 'sw';
      } else if (serverVersionNewer || serverBuildNewer) {
        reason = 'server_build';
      } else if (releaseBroadcastUnapplied) {
        reason = 'cloud_release';
      }

      const candidateReleaseVersion = releaseVersionCmp >= 0 ? release?.version : undefined;
      const candidateServerVersion = serverVersionCmp >= 0 ? manifest?.version : undefined;
      const latestVersion =
        (candidateReleaseVersion &&
        compareSemverLabels(candidateReleaseVersion, candidateServerVersion || LOCAL_APP_VERSION) >= 0
          ? candidateReleaseVersion
          : candidateServerVersion) || LOCAL_APP_VERSION;

      const latestBuildId =
        (serverVersionNewer || serverBuildNewer ? manifest?.buildId : undefined) ||
        (releaseBroadcastUnapplied ? release?.buildId : undefined) ||
        LOCAL_APP_BUILD_ID;

      const releaseTitle =
        (releaseBroadcastUnapplied ? release?.releaseTitle : undefined) ||
        manifest?.releaseTitle ||
        `${latestVersion} Güncellemesi Hazır`;
      const releaseNotes = releaseBroadcastUnapplied ? release?.releaseNotes || '' : '';
      const apkDownloadUrl =
        (releaseBroadcastUnapplied ? release?.apkDownloadUrl : undefined) ||
        manifest?.apk?.downloadUrl ||
        '/api/apk/download/Vardiya112.apk';
      const apkSizeBytes = manifest?.apk?.sizeBytes || 0;
      const apkSha256Short = manifest?.apk?.sha256Short || '';
      // Only enforce mandatory modal when an active, unapplied, forward-version cloud release requests it
      const force = Boolean(releaseBroadcastUnapplied && release?.forceUpdate);
      const key = `${latestVersion}:${latestBuildId}:${releaseBroadcastUnapplied ? release?.releaseId || '' : ''}:${hasSwRefresh ? 'sw' : ''}`;

      return {
        hasUpdate: reason !== null,
        reason,
        force,
        latestVersion,
        latestBuildId,
        releaseTitle,
        releaseNotes,
        apkDownloadUrl,
        apkSizeBytes,
        apkSha256Short,
        key,
      };
    },
    []
  );

  const checkForUpdates = useCallback(
    async (options?: { manual?: boolean }) => {
      if (checkingRef.current) {
        const cur = evaluateUpdate(serverManifest, cloudRelease, swNeedRefresh);
        return { hasUpdate: cur.hasUpdate, latestVersion: cur.latestVersion };
      }
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        return {
          hasUpdate: false,
          latestVersion: LOCAL_APP_VERSION,
          error: 'İnternet bağlantısı yok. Çevrimiçi olduğunuzda tekrar deneyin.',
        };
      }

      checkingRef.current = true;
      setIsChecking(true);
      try {
        const [manifest] = await Promise.all([
          fetchServerAppVersion(),
          triggerServiceWorkerCheck(),
        ]);
        setLastCheckedAt(Date.now());
        if (manifest) {
          setServerManifest(manifest);
        }
        const evaluated = evaluateUpdate(manifest || serverManifest, cloudRelease, swNeedRefresh);
        if (options?.manual && evaluated.hasUpdate) {
          setDismissedKey('');
          writeDismissedUpdateKey('');
        }
        return {
          hasUpdate: evaluated.hasUpdate,
          latestVersion: evaluated.latestVersion,
          error: !manifest && options?.manual ? 'Sunucu sürüm bilgisine şu an ulaşılamadı.' : undefined,
        };
      } finally {
        checkingRef.current = false;
        setIsChecking(false);
      }
    },
    [cloudRelease, evaluateUpdate, serverManifest, swNeedRefresh]
  );

  // Automatic initial check, foreground resume check, reconnect check, and 5-min polling
  useEffect(() => {
    const initialTimer = window.setTimeout(() => {
      void checkForUpdates();
    }, 2500);

    const intervalId = window.setInterval(() => {
      if (typeof document === 'undefined' || document.visibilityState === 'visible') {
        void checkForUpdates();
      }
    }, POLL_INTERVAL_MS);

    const unsubLifecycle = subscribeAppLifecycle((isActive) => {
      if (isActive) {
        void checkForUpdates();
      }
    });

    const unsubOnline = subscribeOnlineStatus((online) => {
      if (online) {
        void checkForUpdates();
      }
    });

    return () => {
      window.clearTimeout(initialTimer);
      window.clearInterval(intervalId);
      unsubLifecycle();
      unsubOnline();
    };
  }, [checkForUpdates]);

  const evalResult = evaluateUpdate(serverManifest, cloudRelease, swNeedRefresh);

  const applyUpdate = useCallback(async () => {
    if (isApplying) return;
    setIsApplying(true);
    try {
      if (isNativeApk) {
        await triggerNativeApkUpdateDownload({
          apkDownloadUrl: evalResult.apkDownloadUrl,
          versionTag: evalResult.latestBuildId || evalResult.latestVersion,
          apkHash: evalResult.apkSha256Short,
          releaseId: cloudRelease?.releaseId,
        });
      } else {
        await applyWebOrPwaLiveUpdate({
          releaseId: cloudRelease?.releaseId,
        });
      }
    } finally {
      window.setTimeout(() => setIsApplying(false), 1200);
    }
  }, [cloudRelease?.releaseId, evalResult, isApplying, isNativeApk]);

  const openLiveWebApp = useCallback(async () => {
    await openLiveCloudWebVersion();
  }, []);

  const dismissBanner = useCallback(() => {
    setDismissedKey(evalResult.key);
    writeDismissedUpdateKey(evalResult.key);
  }, [evalResult.key]);

  return {
    localVersion: LOCAL_APP_VERSION,
    localBuildId: LOCAL_APP_BUILD_ID,
    isNativeApk,
    isStandalonePwa,
    serverManifest,
    cloudRelease,
    updateAvailable: evalResult.hasUpdate,
    updateReason: evalResult.reason,
    forceUpdate: evalResult.force,
    latestVersion: evalResult.latestVersion,
    latestBuildId: evalResult.latestBuildId,
    releaseTitle: evalResult.releaseTitle,
    releaseNotes: evalResult.releaseNotes,
    apkDownloadUrl: evalResult.apkDownloadUrl,
    apkSizeBytes: evalResult.apkSizeBytes,
    apkSha256Short: evalResult.apkSha256Short,
    isChecking,
    isApplying,
    lastCheckedAt,
    dismissed: Boolean(dismissedKey && dismissedKey === evalResult.key),
    checkForUpdates,
    applyUpdate,
    openLiveWebApp,
    dismissBanner,
  };
}
