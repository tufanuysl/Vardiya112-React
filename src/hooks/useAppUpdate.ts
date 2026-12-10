// React Hook for Server-Connected In-App Live Updates across Web, Installed PWA, Android APK & iOS
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  CloudAppReleaseDoc,
  LOCAL_APP_BUILD_ID,
  LOCAL_APP_BUILT_AT,
  LOCAL_APP_VERSION,
  LOCAL_APP_VERSION_CODE,
  NativeInstalledAppInfo,
  ServerAppVersionManifest,
  applyWebOrPwaLiveUpdate,
  cancelNativeApkDownload,
  cleanupNativeOldApks,
  fetchServerAppVersion,
  getAppliedReleaseId,
  getClientExtraAllowedHosts,
  getNativeInstalledAppInfo,
  getPendingAndroidInstallState,
  initServiceWorkerUpdater,
  installVerifiedNativeApkFile,
  onServiceWorkerNeedRefresh,
  openLiveCloudWebVersion,
  openNativeUnknownAppSourcesSettings,
  setAppliedReleaseId,
  setPendingAndroidInstallState,
  subscribeNativeApkDownloadProgress,
  subscribeToCloudAppRelease,
  triggerNativeApkUpdateDownload,
  triggerNativeIosStoreUpdate,
  triggerServiceWorkerCheck,
  verifyExistingNativeApkFile,
} from '../services/appUpdateService';
import {
  getPlatformInfo,
  subscribeAppLifecycle,
  subscribeOnlineStatus,
} from '../services/platform/platformService';
import { evaluateReleaseUpdate, type UpdateEvaluationSource } from '../utils/appUpdateManifest';

export type UpdateSourceReason = UpdateEvaluationSource;

export type AppUpdatePhase =
  | 'checking'
  | 'up_to_date'
  | 'available'
  | 'downloading'
  | 'verifying'
  | 'ready_to_install'
  | 'installing'
  | 'completed'
  | 'error';

export interface AppUpdateState {
  localVersion: string;
  localVersionCode: number;
  localBuildId: string;
  isNativeApk: boolean;
  isNativeAndroid: boolean;
  isNativeIos: boolean;
  isStandalonePwa: boolean;
  serverManifest: ServerAppVersionManifest | null;
  cloudRelease: CloudAppReleaseDoc | null;
  updateAvailable: boolean;
  updateBlockedReason?: string;
  updateReason: UpdateSourceReason;
  updatePhase: AppUpdatePhase;
  forceUpdate: boolean;
  latestVersion: string;
  latestVersionCode: number;
  latestBuildId: string;
  releaseTitle: string;
  releaseNotes: string;
  apkDownloadUrl: string;
  apkSizeBytes: number;
  apkSha256: string;
  apkSha256Short: string;
  signingCertSha256: string;
  iosStoreUrl: string;
  progressPercent: number;
  bytesDownloaded: number;
  totalBytes: number;
  errorMessage: string;
  permissionRequired: boolean;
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
  cancelDownload: () => Promise<void>;
  retryUpdate: () => Promise<void>;
  openInstallPermissionSettings: () => Promise<void>;
  openLiveWebApp: () => Promise<void>;
  dismissBanner: () => void;
}

const POLL_INTERVAL_MS = 5 * 60 * 1000;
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

export function useAppUpdate(): AppUpdateState {
  const platform = getPlatformInfo();
  const isNativeApk = platform.isNative;
  const isNativeAndroid = platform.isNative && platform.isAndroid;
  const isNativeIos = platform.isNative && platform.isIOS;
  const isStandalonePwa = platform.isStandalonePWA;

  const [installedNativeInfo, setInstalledNativeInfo] = useState<NativeInstalledAppInfo | null>(null);
  const [serverManifest, setServerManifest] = useState<ServerAppVersionManifest | null>(null);
  const [cloudRelease, setCloudRelease] = useState<CloudAppReleaseDoc | null>(null);
  const [swNeedRefresh, setSwNeedRefresh] = useState(false);

  const [isChecking, setIsChecking] = useState(false);
  const [isApplying, setIsApplying] = useState(false);
  const [phaseOverride, setPhaseOverride] = useState<AppUpdatePhase | null>(null);
  const [progressPercent, setProgressPercent] = useState(0);
  const [bytesDownloaded, setBytesDownloaded] = useState(0);
  const [totalBytes, setTotalBytes] = useState(0);
  const [errorMessage, setErrorMessage] = useState('');
  const [permissionRequired, setPermissionRequired] = useState(false);
  const [verifiedApkPath, setVerifiedApkPath] = useState('');
  const [lastCheckedAt, setLastCheckedAt] = useState<number | null>(null);
  const [dismissedKey, setDismissedKey] = useState<string>(() => readDismissedUpdateKey());
  const checkingRef = useRef(false);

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

  const syncInstalledAppAndPendingCompletion = useCallback(async () => {
    if (!isNativeAndroid) return null;
    const info = await getNativeInstalledAppInfo();
    setInstalledNativeInfo(info);

    const pending = getPendingAndroidInstallState();
    if (pending && info.versionCode >= pending.targetVersionCode) {
      if (pending.releaseId) {
        setAppliedReleaseId(pending.releaseId);
      }
      setPendingAndroidInstallState(null);
      setVerifiedApkPath('');
      setPermissionRequired(false);
      setErrorMessage('');
      setPhaseOverride('completed');
      void cleanupNativeOldApks();
    } else if (pending && pending.filePath && !verifiedApkPath) {
      // Cold launch / crash / device reboot before system install completed:
      // re-verify the downloaded APK on disk so user can resume install without re-downloading.
      const check = await verifyExistingNativeApkFile({
        filePath: pending.filePath,
        expectedVersionCode: pending.targetVersionCode,
        expectedSizeBytes: pending.expectedSizeBytes,
        expectedSha256: pending.expectedSha256,
        expectedSigningCertSha256: pending.expectedSigningCertSha256,
      });
      if (check.valid && check.filePath) {
        setVerifiedApkPath(check.filePath);
        setPermissionRequired(!info.canRequestPackageInstalls);
        setPhaseOverride('ready_to_install');
      } else {
        setPendingAndroidInstallState(null);
        setVerifiedApkPath('');
      }
    }
    return info;
  }, [isNativeAndroid, verifiedApkPath]);

  useEffect(() => {
    void syncInstalledAppAndPendingCompletion();
  }, [syncInstalledAppAndPendingCompletion]);

  useEffect(() => {
    if (!isNativeAndroid) return;
    let unsub: (() => void) | null = null;
    void subscribeNativeApkDownloadProgress((ev) => {
      if (ev.state === 'verifying') {
        setPhaseOverride('verifying');
        setProgressPercent(100);
      } else {
        setPhaseOverride('downloading');
        setProgressPercent(Math.max(0, Math.min(100, Math.round(ev.percent || 0))));
      }
      setBytesDownloaded(Number(ev.bytesDownloaded || 0));
      setTotalBytes(Number(ev.totalBytes || 0));
    }).then((fn) => {
      unsub = fn;
    });
    return () => {
      unsub?.();
    };
  }, [isNativeAndroid]);

  useEffect(() => {
    void initServiceWorkerUpdater();
    return onServiceWorkerNeedRefresh(() => {
      setSwNeedRefresh(true);
    });
  }, []);

  useEffect(() => {
    return subscribeToCloudAppRelease((rel) => {
      setCloudRelease(rel);
    });
  }, []);

  const runtimePlatform: 'android' | 'ios' | 'web' = isNativeAndroid
    ? 'android'
    : isNativeIos
    ? 'ios'
    : 'web';

  const effectiveLocalVersion = installedNativeInfo?.versionName
    ? `v${installedNativeInfo.versionName.replace(/^v/i, '')}`
    : LOCAL_APP_VERSION;
  const effectiveLocalVersionCode =
    installedNativeInfo?.versionCode && installedNativeInfo.versionCode > 0
      ? installedNativeInfo.versionCode
      : LOCAL_APP_VERSION_CODE;

  const evalResult = evaluateReleaseUpdate({
    runtimePlatform,
    installedAppId: installedNativeInfo?.appId || 'com.tufanuysal.vardiya112',
    installedVersionName: effectiveLocalVersion,
    installedVersionCode: effectiveLocalVersionCode,
    installedBuildId: LOCAL_APP_BUILD_ID,
    installedBuiltAt: LOCAL_APP_BUILT_AT,
    installedSigningCertSha256: installedNativeInfo?.signingCertSha256,
    isDevClient: import.meta.env.DEV || LOCAL_APP_BUILD_ID === 'dev-live',
    appliedReleaseId: getAppliedReleaseId(),
    hasSwRefresh: swNeedRefresh,
    serverManifest,
    cloudRelease,
    extraAllowedHosts: getClientExtraAllowedHosts(),
  });

  const checkForUpdates = useCallback(
    async (options?: { manual?: boolean }) => {
      if (checkingRef.current) {
        return { hasUpdate: evalResult.hasUpdate, latestVersion: evalResult.latestVersionLabel };
      }
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        return {
          hasUpdate: false,
          latestVersion: effectiveLocalVersion,
          error: 'İnternet bağlantısı yok. Çevrimiçi olduğunuzda tekrar deneyin.',
        };
      }

      checkingRef.current = true;
      setIsChecking(true);
      try {
        const [manifest, nativeInfo] = await Promise.all([
          fetchServerAppVersion(runtimePlatform),
          syncInstalledAppAndPendingCompletion(),
          triggerServiceWorkerCheck(),
        ]);
        setLastCheckedAt(Date.now());
        if (manifest) {
          setServerManifest(manifest);
        }
        const reEvaluated = evaluateReleaseUpdate({
          runtimePlatform,
          installedAppId: nativeInfo?.appId || installedNativeInfo?.appId || 'com.tufanuysal.vardiya112',
          installedVersionName: nativeInfo?.versionName
            ? `v${nativeInfo.versionName.replace(/^v/i, '')}`
            : effectiveLocalVersion,
          installedVersionCode: nativeInfo?.versionCode || effectiveLocalVersionCode,
          installedBuildId: LOCAL_APP_BUILD_ID,
          installedBuiltAt: LOCAL_APP_BUILT_AT,
          installedSigningCertSha256:
            nativeInfo?.signingCertSha256 || installedNativeInfo?.signingCertSha256,
          isDevClient: import.meta.env.DEV || LOCAL_APP_BUILD_ID === 'dev-live',
          appliedReleaseId: getAppliedReleaseId(),
          hasSwRefresh: swNeedRefresh,
          serverManifest: manifest || serverManifest,
          cloudRelease,
          extraAllowedHosts: getClientExtraAllowedHosts(),
        });

        if (options?.manual && reEvaluated.hasUpdate) {
          setDismissedKey('');
          writeDismissedUpdateKey('');
        }
        if (options?.manual && reEvaluated.blockedReason) {
          setErrorMessage(reEvaluated.blockedReason);
          setPhaseOverride('error');
        }
        return {
          hasUpdate: reEvaluated.hasUpdate,
          latestVersion: reEvaluated.latestVersionLabel,
          error:
            reEvaluated.blockedReason ||
            (!manifest && options?.manual ? 'Sunucu sürüm bilgisine şu an ulaşılamadı.' : undefined),
        };
      } finally {
        checkingRef.current = false;
        setIsChecking(false);
      }
    },
    [
      cloudRelease,
      effectiveLocalVersion,
      effectiveLocalVersionCode,
      evalResult.hasUpdate,
      evalResult.latestVersionLabel,
      installedNativeInfo?.appId,
      installedNativeInfo?.signingCertSha256,
      runtimePlatform,
      serverManifest,
      swNeedRefresh,
      syncInstalledAppAndPendingCompletion,
    ]
  );

  useEffect(() => {
    const initialTimer = window.setTimeout(() => {
      void checkForUpdates();
    }, 2200);

    const intervalId = window.setInterval(() => {
      if (typeof document === 'undefined' || document.visibilityState === 'visible') {
        void checkForUpdates();
      }
    }, POLL_INTERVAL_MS);

    const unsubLifecycle = subscribeAppLifecycle(async (isActive) => {
      if (!isActive) return;
      const latestNative = await syncInstalledAppAndPendingCompletion();
      // If returning from Android Unknown Sources permission screen with a verified APK waiting:
      if (
        isNativeAndroid &&
        permissionRequired &&
        verifiedApkPath &&
        latestNative?.canRequestPackageInstalls
      ) {
        setPermissionRequired(false);
        setErrorMessage('');
        setPhaseOverride('installing');
        const res = await installVerifiedNativeApkFile(verifiedApkPath);
        if (res.outcome === 'error' || res.outcome === 'installer_cancelled') {
          setErrorMessage(res.error || 'Yükleme tamamlanamadı.');
          setPhaseOverride('error');
        }
      }
      void checkForUpdates();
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
  }, [
    checkForUpdates,
    isNativeAndroid,
    permissionRequired,
    syncInstalledAppAndPendingCompletion,
    verifiedApkPath,
  ]);

  const applyUpdate = useCallback(async () => {
    if (isApplying) return;
    setErrorMessage('');
    setIsApplying(true);

    try {
      if (isNativeIos) {
        setPhaseOverride('installing');
        const opened = await triggerNativeIosStoreUpdate(evalResult.iosStoreUrl);
        if (!opened) {
          setErrorMessage('App Store / TestFlight bağlantısı açılamadı.');
          setPhaseOverride('error');
        }
        return;
      }

      if (isNativeAndroid) {
        // If already downloaded & verified on device, just verify permission & launch installer
        if (verifiedApkPath) {
          setPhaseOverride('installing');
          const res = await installVerifiedNativeApkFile(verifiedApkPath);
          if (res.outcome === 'permission_required') {
            setPermissionRequired(true);
            setErrorMessage(res.error || 'Yükleme izni gerekiyor.');
            setPhaseOverride('ready_to_install');
            return;
          }
          if (res.outcome === 'installer_cancelled' || res.outcome === 'error') {
            if (res.outcome === 'error' && /bulunamadı|geçersiz konum|INVALID_FILE/i.test(res.error || '')) {
              setVerifiedApkPath('');
              setPendingAndroidInstallState(null);
            }
            setErrorMessage(res.error || 'Yükleyici iptal edildi veya hata oluştu.');
            setPhaseOverride('error');
            return;
          }
          await syncInstalledAppAndPendingCompletion();
          return;
        }

        setProgressPercent(0);
        setBytesDownloaded(0);
        setTotalBytes(evalResult.apkSizeBytes);
        setPhaseOverride('downloading');

        const result = await triggerNativeApkUpdateDownload({
          apkDownloadUrl: evalResult.apkDownloadUrl,
          versionTag: evalResult.latestBuildId || evalResult.latestVersionLabel,
          versionCode: evalResult.latestVersionCode,
          apkSizeBytes: evalResult.apkSizeBytes,
          apkSha256: evalResult.apkSha256,
          signingCertSha256: evalResult.signingCertSha256,
          apkHash: evalResult.apkSha256Short,
          releaseId: evalResult.releaseId,
          onStageChange: (stage) => {
            setPhaseOverride(stage);
          },
        });

        if (result.verifiedFilePath) {
          setVerifiedApkPath(result.verifiedFilePath);
        }

        if (result.outcome === 'permission_required') {
          setPermissionRequired(true);
          setErrorMessage(
            result.error ||
              'Android Ayarlarından "Bilinmeyen kaynaklardan uygulama yükleme" iznini açmalısınız.'
          );
          setPhaseOverride('ready_to_install');
          return;
        }
        if (result.outcome === 'cancelled') {
          setErrorMessage('İndirme iptal edildi. İstediğiniz zaman tekrar deneyebilirsiniz.');
          setPhaseOverride('error');
          return;
        }
        if (result.outcome === 'error') {
          setErrorMessage(result.error || 'APK indirilemedi veya doğrulanamadı.');
          setPhaseOverride('error');
          return;
        }
        if (result.outcome === 'installing') {
          setPhaseOverride('installing');
          await syncInstalledAppAndPendingCompletion();
          return;
        }
        // External browser handoff fallback (legacy shell APK without VardiyaAppUpdate plugin)
        setPhaseOverride('installing');
        return;
      }

      // Web / Installed PWA
      setPhaseOverride('downloading');
      await applyWebOrPwaLiveUpdate({
        releaseId: evalResult.releaseId || cloudRelease?.releaseId,
      });
    } finally {
      setIsApplying(false);
    }
  }, [
    cloudRelease?.releaseId,
    evalResult,
    isApplying,
    isNativeAndroid,
    isNativeIos,
    syncInstalledAppAndPendingCompletion,
    verifiedApkPath,
  ]);

  const cancelDownload = useCallback(async () => {
    await cancelNativeApkDownload();
    setIsApplying(false);
    setProgressPercent(0);
    setErrorMessage('İndirme iptal edildi.');
    setPhaseOverride('error');
  }, []);

  const retryUpdate = useCallback(async () => {
    setErrorMessage('');
    setPermissionRequired(false);
    await applyUpdate();
  }, [applyUpdate]);

  const openInstallPermissionSettings = useCallback(async () => {
    const granted = await openNativeUnknownAppSourcesSettings();
    if (granted) {
      setPermissionRequired(false);
      setErrorMessage('');
      if (verifiedApkPath) {
        setPhaseOverride('installing');
        const res = await installVerifiedNativeApkFile(verifiedApkPath);
        if (res.outcome === 'installer_cancelled' || res.outcome === 'error') {
          setErrorMessage(res.error || 'Yükleyici iptal edildi.');
          setPhaseOverride('error');
        }
      } else {
        await applyUpdate();
      }
    } else {
      setPermissionRequired(true);
      setErrorMessage(
        'Yükleme izni henüz verilmedi. Ayarlardan "Bu kaynaktan izin ver" seçeneğini aktif edin.'
      );
      setPhaseOverride('ready_to_install');
    }
  }, [applyUpdate, verifiedApkPath]);

  const openLiveWebApp = useCallback(async () => {
    await openLiveCloudWebVersion();
  }, []);

  const dismissBanner = useCallback(() => {
    // Force updates cannot be dismissed/skipped
    if (evalResult.forceUpdate) return;
    setDismissedKey(evalResult.key);
    writeDismissedUpdateKey(evalResult.key);
  }, [evalResult.forceUpdate, evalResult.key]);

  const computedPhase: AppUpdatePhase =
    phaseOverride ||
    (isChecking
      ? 'checking'
      : evalResult.blockedReason
      ? 'error'
      : evalResult.hasUpdate
      ? 'available'
      : 'up_to_date');

  return {
    localVersion: effectiveLocalVersion,
    localVersionCode: effectiveLocalVersionCode,
    localBuildId: LOCAL_APP_BUILD_ID,
    isNativeApk,
    isNativeAndroid,
    isNativeIos,
    isStandalonePwa,
    serverManifest,
    cloudRelease,
    updateAvailable: evalResult.hasUpdate || computedPhase === 'completed' || Boolean(evalResult.blockedReason),
    updateBlockedReason: evalResult.blockedReason,
    updateReason: evalResult.reason,
    updatePhase: computedPhase,
    forceUpdate: evalResult.forceUpdate,
    latestVersion: evalResult.latestVersionLabel,
    latestVersionCode: evalResult.latestVersionCode,
    latestBuildId: evalResult.latestBuildId,
    releaseTitle: evalResult.releaseTitle,
    releaseNotes: evalResult.releaseNotes,
    apkDownloadUrl: evalResult.apkDownloadUrl,
    apkSizeBytes: evalResult.apkSizeBytes,
    apkSha256: evalResult.apkSha256,
    apkSha256Short: evalResult.apkSha256Short,
    signingCertSha256: evalResult.signingCertSha256,
    iosStoreUrl: evalResult.iosStoreUrl,
    progressPercent,
    bytesDownloaded,
    totalBytes,
    errorMessage: errorMessage || evalResult.blockedReason || '',
    permissionRequired,
    isChecking,
    isApplying,
    lastCheckedAt,
    dismissed: !evalResult.forceUpdate && Boolean(dismissedKey && dismissedKey === evalResult.key),
    checkForUpdates,
    applyUpdate,
    cancelDownload,
    retryUpdate,
    openInstallPermissionSettings,
    openLiveWebApp,
    dismissBanner,
  };
}
