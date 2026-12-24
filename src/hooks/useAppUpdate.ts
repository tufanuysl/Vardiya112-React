// React Hook for Server-Connected In-App Live Updates across Web, Installed PWA, Android APK & iOS
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { auth } from '../firebase';
import {
  CloudAppReleaseDoc,
  LOCAL_APP_BUILD_ID,
  LOCAL_APP_VERSION_CODE,
  NativeInstalledAppInfo,
  ServerAppVersionManifest,
  applyWebOrPwaLiveUpdate,
  cancelNativeApkDownload,
  cleanupNativeOldApks,
  downloadAndInstallLiveOtaUpdate,
  prepareLiveOtaUpdate,
  downloadVerifiedApkToDevice,
  fetchServerAppVersion,
  getAppliedReleaseId,
  getAppliedWebUpdateSignature,
  getClientExtraAllowedHosts,
  getEffectiveLocalAppVersion,
  getEffectiveLocalBuildId,
  getEffectiveLocalBuiltAt,
  getEffectiveLocalVersionCode,
  getNativeInstalledAppInfo,
  getPendingAndroidInstallState,
  hasNativeAndroidUpdaterPlugin,
  initServiceWorkerUpdater,
  installVerifiedNativeApkFile,
  onServiceWorkerNeedRefresh,
  openLiveCloudWebVersion,
  openNativeUnknownAppSourcesSettings,
  setAppliedReleaseId,
  setPendingAndroidInstallState,
  subscribeNativeApkDownloadProgress,
  subscribeToCloudAppRelease,
  subscribeToServerAppUpdates,
  triggerNativeApkUpdateDownload,
  triggerNativeIosStoreUpdate,
  triggerServiceWorkerCheck,
  verifyExistingNativeApkFile,
} from '../services/appUpdateService';
import {
  consumeOtaJustInstalledNotice,
  getActiveOtaRuntime,
} from '../services/otaUpdateService';
import {
  LIVE_SOURCE_TAB_BUILD_ID,
  buildUserDeviceId,
  registerOrHeartbeatCurrentDevice,
  subscribeOwnRegisteredDevice,
} from '../services/deviceRegistryService';
import {
  getPlatformInfo,
  isLiteDesktopWindow,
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
  isOtaActive: boolean;
  /** Canlı kaynak kodu açan sekme: sürüm numarası ve güncelleme bu pencere için geçerli değildir. */
  isLiveSourceTab: boolean;
  currentDeviceId: string;
  isNativeApk: boolean;
  isNativeAndroid: boolean;
  isNativeIos: boolean;
  isDesktopApp: boolean;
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
  apkPackageId: string;
  apkSizeBytes: number;
  apkSha256: string;
  apkSha256Short: string;
  signingCertSha256: string;
  otaPackageId: string;
  otaDownloadUrl: string;
  otaSizeBytes: number;
  otaSha256: string;
  autoDownload: boolean;
  setAutoDownload: (enabled: boolean) => void;
  preparation: 'idle' | 'downloading' | 'ready' | 'failed';
  hasOtaPackage: boolean;
  hasApkPackage: boolean;
  iosStoreUrl: string;
  progressPercent: number;
  bytesDownloaded: number;
  totalBytes: number;
  errorMessage: string;
  permissionRequired: boolean;
  isChecking: boolean;
  isApplying: boolean;
  isDownloadingApk: boolean;
  lastCheckedAt: number | null;
  dismissed: boolean;
  checkForUpdates: (options?: { manual?: boolean }) => Promise<{
    hasUpdate: boolean;
    latestVersion: string;
    error?: string;
  }>;
  applyUpdate: () => Promise<void>;
  downloadApkFile: () => Promise<void>;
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

function areServerManifestsSemanticallyEqual(
  a: ServerAppVersionManifest | null,
  b: ServerAppVersionManifest | null
): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  return (
    a.version === b.version &&
    a.versionName === b.versionName &&
    a.versionCode === b.versionCode &&
    a.buildId === b.buildId &&
    a.releaseId === b.releaseId &&
    a.releaseTitle === b.releaseTitle &&
    a.releaseNotes === b.releaseNotes &&
    a.minSupportedVersionCode === b.minSupportedVersionCode &&
    a.forceUpdate === b.forceUpdate &&
    a.iosStoreUrl === b.iosStoreUrl &&
    a.apk?.available === b.apk?.available &&
    a.apk?.downloadUrl === b.apk?.downloadUrl &&
    a.apk?.objectPath === b.apk?.objectPath &&
    a.apk?.packageId === b.apk?.packageId &&
    a.apk?.sizeBytes === b.apk?.sizeBytes &&
    a.apk?.sha256 === b.apk?.sha256 &&
    a.apk?.signingCertSha256 === b.apk?.signingCertSha256 &&
    a.ota?.available === b.ota?.available &&
    a.ota?.downloadUrl === b.ota?.downloadUrl &&
    a.ota?.packageId === b.ota?.packageId &&
    a.ota?.sizeBytes === b.ota?.sizeBytes &&
    a.ota?.sha256 === b.ota?.sha256 &&
    a.capabilities?.canBuildLocalApk === b.capabilities?.canBuildLocalApk &&
    a.capabilities?.apkBuildMissing?.join() === b.capabilities?.apkBuildMissing?.join() &&
    a.capabilities?.canUploadToGcs === b.capabilities?.canUploadToGcs
  );
}

export function useAppUpdate(): AppUpdateState {
  const platform = useMemo(() => getPlatformInfo(), []);
  const isNativeApk = platform.isNative;
  const isNativeAndroid = platform.isNative && platform.isAndroid;
  const isNativeIos = platform.isNative && platform.isIOS;
  const isDesktopApp = platform.isDesktop;
  const isStandalonePwa = platform.isStandalonePWA;

  const activeOtaRuntime = useMemo(() => getActiveOtaRuntime(), []);

  const [installedNativeInfo, setInstalledNativeInfo] = useState<NativeInstalledAppInfo | null>(null);
  const [serverManifest, setServerManifest] = useState<ServerAppVersionManifest | null>(null);
  const [cloudRelease, setCloudRelease] = useState<CloudAppReleaseDoc | null>(null);
  const [swNeedRefresh, setSwNeedRefresh] = useState(false);

  const [isChecking, setIsChecking] = useState(false);
  const [isApplying, setIsApplying] = useState(false);
  const [isDownloadingApk, setIsDownloadingApk] = useState(false);
  const [phaseOverride, setPhaseOverride] = useState<AppUpdatePhase | null>(null);
  const [progressPercent, setProgressPercent] = useState(0);
  const [bytesDownloaded, setBytesDownloaded] = useState(0);
  const [totalBytes, setTotalBytes] = useState(0);
  const [errorMessage, setErrorMessage] = useState('');
  const [permissionRequired, setPermissionRequired] = useState(false);
  const [verifiedApkPath, setVerifiedApkPath] = useState('');
  const [lastCheckedAt, setLastCheckedAt] = useState<number | null>(null);
  const [dismissedKey, setDismissedKey] = useState<string>(() => readDismissedUpdateKey());
  const [signedInUid, setSignedInUid] = useState<string>(() => auth.currentUser?.uid || '');

  /** Kurulup yeniden başlatılan ama açılmayan güncellemenin sürüm kodu. */
  const [unopenedCode, setUnopenedCode] = useState(0);

  const checkingRef = useRef(false);
  const didInitialCheckRef = useRef(false);
  const lastSyncedCloudReleaseIdRef = useRef('');
  const lastSeenPushNonceRef = useRef('');
  const downloadAbortControllerRef = useRef<AbortController | null>(null);

  const currentDeviceId = useMemo(
    () => (signedInUid ? buildUserDeviceId(signedInUid) : ''),
    [signedInUid]
  );

  useEffect(() => {
    return onAuthStateChanged(auth, (user) => {
      setSignedInUid(user?.uid || '');
    });
  }, []);

  // If the app just rebooted into a freshly downloaded & SHA-256-verified OTA bundle,
  // display a brief confirmation banner to the user.
  useEffect(() => {
    const notice = consumeOtaJustInstalledNotice();
    if (!notice) return;
    if (activeOtaRuntime && activeOtaRuntime.versionCode >= notice.versionCode) {
      setPhaseOverride('completed');
    } else if (isNativeAndroid || isLiteDesktopWindow()) {
      setUnopenedCode(notice.versionCode);
    }
  }, [activeOtaRuntime, isNativeAndroid]);

  const runtimePlatform: 'android' | 'ios' | 'web' = isNativeAndroid
    ? 'android'
    : isNativeIos
    ? 'ios'
    : 'web';

  const nativeVersionCode =
    installedNativeInfo?.versionCode && installedNativeInfo.versionCode > 0
      ? installedNativeInfo.versionCode
      : LOCAL_APP_VERSION_CODE;
  const useOtaRuntimeIdentity = Boolean(
    activeOtaRuntime && activeOtaRuntime.versionCode >= nativeVersionCode
  );

  const effectiveLocalVersion = useOtaRuntimeIdentity
    ? activeOtaRuntime!.version
    : installedNativeInfo?.versionName
    ? `v${installedNativeInfo.versionName.replace(/^v/i, '')}`
    : getEffectiveLocalAppVersion();
  const effectiveLocalVersionCode = useOtaRuntimeIdentity
    ? activeOtaRuntime!.versionCode
    : Math.max(nativeVersionCode, getEffectiveLocalVersionCode());
  const effectiveLocalBuildId = useOtaRuntimeIdentity
    ? activeOtaRuntime!.buildId
    : getEffectiveLocalBuildId();
  const effectiveLocalBuiltAt = useOtaRuntimeIdentity
    ? activeOtaRuntime!.builtAt
    : getEffectiveLocalBuiltAt();
  const effectiveIsDevClient =
    !useOtaRuntimeIdentity && (import.meta.env.DEV || LOCAL_APP_BUILD_ID === 'dev-live');
  // Canlı kaynağı açan sekme paket kuramaz. Hafif masaüstü kurar, bu yüzden güncelleme yalnız ona önerilir.
  const isLiveSourceTab = effectiveIsDevClient && !isLiteDesktopWindow();

  const evalResult = useMemo(
    () =>
      evaluateReleaseUpdate({
        runtimePlatform,
        isDesktopApp,
        installedAppId: installedNativeInfo?.appId || 'com.tufanuysal.vardiya112',
        installedVersionName: effectiveLocalVersion,
        installedVersionCode: effectiveLocalVersionCode,
        installedBuildId: effectiveLocalBuildId,
        installedBuiltAt: effectiveLocalBuiltAt,
        installedSigningCertSha256: installedNativeInfo?.signingCertSha256,
        isDevClient: effectiveIsDevClient,
        cannotInstall: isLiveSourceTab,
        // Canlı kaynak çalışıyorsa kurulu paket yoktur; eskiden kalan "kuruldu" kaydı öneriyi gizlemesin.
        appliedReleaseId: effectiveIsDevClient ? '' : getAppliedReleaseId(),
        appliedWebSignature: effectiveIsDevClient ? '' : getAppliedWebUpdateSignature(),
        hasSwRefresh: swNeedRefresh,
        serverManifest,
        cloudRelease,
        extraAllowedHosts: getClientExtraAllowedHosts(),
      }),
    [
      cloudRelease,
      effectiveIsDevClient,
      effectiveLocalBuildId,
      effectiveLocalBuiltAt,
      effectiveLocalVersion,
      effectiveLocalVersionCode,
      installedNativeInfo?.appId,
      installedNativeInfo?.signingCertSha256,
      isDesktopApp,
      isLiveSourceTab,
      runtimePlatform,
      serverManifest,
      swNeedRefresh,
    ]
  );

  // Refs keep checkForUpdates & lifecycle listeners completely stable so effects never re-run in a loop.
  const serverManifestRef = useRef<ServerAppVersionManifest | null>(serverManifest);
  serverManifestRef.current = serverManifest;
  const cloudReleaseRef = useRef<CloudAppReleaseDoc | null>(cloudRelease);
  cloudReleaseRef.current = cloudRelease;
  const evalResultRef = useRef(evalResult);
  evalResultRef.current = evalResult;

  function otaOptions(currentEval: typeof evalResult) {
    return {
      releaseId: currentEval.releaseId || `ota_${currentEval.latestVersionCode}`,
      version: currentEval.latestVersionLabel,
      versionCode: currentEval.latestVersionCode,
      buildId: currentEval.latestBuildId,
      otaPackageId: currentEval.otaPackageId || undefined,
      otaDownloadUrl: currentEval.otaDownloadUrl || undefined,
      otaSizeBytes: currentEval.otaSizeBytes,
      otaSha256: currentEval.otaSha256,
    };
  }
  const [autoDownload, setEnabled] = useState(() => {
    try { return localStorage.getItem('vardiya112.autoDownload') !== 'off'; } catch { return true; }
  });
  function setAutoDownload(enabled: boolean) {
    setEnabled(enabled);
    try { localStorage.setItem('vardiya112.autoDownload', enabled ? 'on' : 'off'); } catch { /* Session only */ }
  }
  const staged = useRef<{key: string; bytes: Awaited<ReturnType<typeof prepareLiveOtaUpdate>>} | null>(null);
  const background = useRef<AbortController | null>(null);
  const [preparation, setPreparation] = useState<AppUpdateState['preparation']>('idle');
  const stageKey = autoDownload && signedInUid && !isNativeIos && evalResult.hasUpdate &&
    evalResult.hasOtaPackage && !evalResult.blockedReason && evalResult.otaSha256
    ? JSON.stringify([signedInUid, otaOptions(evalResult)]) : '';

  useEffect(() => {
    staged.current = null;
    setPreparation('idle');
    if (!stageKey) return;
    const controller = new AbortController();
    background.current = controller;
    const timer = window.setTimeout(async () => {
      if (controller.signal.aborted) return;
      setPreparation('downloading');
      try {
        const bytes = await prepareLiveOtaUpdate({...otaOptions(evalResultRef.current), signal: controller.signal});
        if (controller.signal.aborted) return;
        staged.current = { key: stageKey, bytes };
        setPreparation('ready');
      } catch {
        if (!controller.signal.aborted) setPreparation('failed');
      }
    }, 800);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
      staged.current = null;
    };
  }, [stageKey]);
  const installedNativeInfoRef = useRef<NativeInstalledAppInfo | null>(installedNativeInfo);
  installedNativeInfoRef.current = installedNativeInfo;
  const swNeedRefreshRef = useRef(swNeedRefresh);
  swNeedRefreshRef.current = swNeedRefresh;
  const verifiedApkPathRef = useRef(verifiedApkPath);
  verifiedApkPathRef.current = verifiedApkPath;
  const permissionRequiredRef = useRef(permissionRequired);
  permissionRequiredRef.current = permissionRequired;
  const effectiveLocalVersionRef = useRef(effectiveLocalVersion);
  effectiveLocalVersionRef.current = effectiveLocalVersion;
  const effectiveLocalVersionCodeRef = useRef(effectiveLocalVersionCode);
  effectiveLocalVersionCodeRef.current = effectiveLocalVersionCode;
  const effectiveLocalBuildIdRef = useRef(effectiveLocalBuildId);
  effectiveLocalBuildIdRef.current = effectiveLocalBuildId;
  const effectiveLocalBuiltAtRef = useRef(effectiveLocalBuiltAt);
  effectiveLocalBuiltAtRef.current = effectiveLocalBuiltAt;
  const effectiveIsDevClientRef = useRef(effectiveIsDevClient);
  effectiveIsDevClientRef.current = effectiveIsDevClient;
  const isLiveSourceTabRef = useRef(isLiveSourceTab);
  isLiveSourceTabRef.current = isLiveSourceTab;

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

  // Clear stale error/installing overrides automatically once the client is up to date.
  useEffect(() => {
    if (!evalResult.hasUpdate && phaseOverride && phaseOverride !== 'completed') {
      setPhaseOverride(null);
      setErrorMessage('');
    }
  }, [evalResult.hasUpdate, phaseOverride]);

  // Kurulan paket açılmadıysa aynı bildirimi sessizce tekrarlamak yerine çıkış yolunu söyle.
  useEffect(() => {
    if (!unopenedCode || !evalResult.hasUpdate || evalResult.latestVersionCode !== unopenedCode) return;
    setUnopenedCode(0);
    setErrorMessage(
      isNativeAndroid
        ? 'Bu güncelleme telefonunda açılamadı. Yeni APK’yı kurman gerekiyor, yöneticinden iste.'
        : 'Bu güncelleme bilgisayarında açılamadı. Uygulamayı kapatıp aç, sonra yeniden dene.'
    );
    setPhaseOverride('error');
  }, [evalResult.hasUpdate, evalResult.latestVersionCode, isNativeAndroid, unopenedCode]);

  const applyIncomingServerManifest = useCallback((manifest: ServerAppVersionManifest | null) => {
    if (!manifest) return;
    setServerManifest((prev) => (areServerManifestsSemanticallyEqual(prev, manifest) ? prev : manifest));
  }, []);

  const syncInstalledAppAndPendingCompletion = useCallback(async () => {
    if (!isNativeAndroid) return null;
    const info = await getNativeInstalledAppInfo();
    setInstalledNativeInfo((prev) => {
      if (
        prev &&
        prev.appId === info.appId &&
        prev.versionName === info.versionName &&
        prev.versionCode === info.versionCode &&
        prev.signingCertSha256 === info.signingCertSha256 &&
        prev.canRequestPackageInstalls === info.canRequestPackageInstalls
      ) {
        return prev;
      }
      return info;
    });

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
    } else if (pending && pending.filePath && !verifiedApkPathRef.current) {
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
  }, [isNativeAndroid]);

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

  const checkForUpdates = useCallback(
    async (options?: { manual?: boolean }) => {
      if (checkingRef.current) {
        return {
          hasUpdate: evalResultRef.current.hasUpdate,
          latestVersion: evalResultRef.current.latestVersionLabel,
        };
      }
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        return {
          hasUpdate: false,
          latestVersion: effectiveLocalVersionRef.current,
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
          applyIncomingServerManifest(manifest);
        }
        const currentNative = nativeInfo || installedNativeInfoRef.current;
        const otaMeta = getActiveOtaRuntime();
        const nativeCode =
          currentNative?.versionCode && currentNative.versionCode > 0
            ? currentNative.versionCode
            : effectiveLocalVersionCodeRef.current;
        const preferOta = Boolean(otaMeta && otaMeta.versionCode >= nativeCode);

        const reEvaluated = evaluateReleaseUpdate({
          runtimePlatform,
          installedAppId: currentNative?.appId || 'com.tufanuysal.vardiya112',
          installedVersionName: preferOta
            ? otaMeta!.version
            : currentNative?.versionName
            ? `v${currentNative.versionName.replace(/^v/i, '')}`
            : effectiveLocalVersionRef.current,
          installedVersionCode: preferOta ? otaMeta!.versionCode : nativeCode,
          installedBuildId: preferOta ? otaMeta!.buildId : effectiveLocalBuildIdRef.current,
          installedBuiltAt: preferOta ? otaMeta!.builtAt : effectiveLocalBuiltAtRef.current,
          installedSigningCertSha256: currentNative?.signingCertSha256,
          isDevClient: !preferOta && effectiveIsDevClientRef.current,
          cannotInstall: isLiveSourceTabRef.current,
          appliedReleaseId: effectiveIsDevClientRef.current ? '' : getAppliedReleaseId(),
          appliedWebSignature: effectiveIsDevClientRef.current ? '' : getAppliedWebUpdateSignature(),
          hasSwRefresh: swNeedRefreshRef.current,
          serverManifest: manifest || serverManifestRef.current,
          cloudRelease: cloudReleaseRef.current,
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
            (!manifest && !cloudReleaseRef.current && options?.manual ? 'Sunucu sürüm bilgisine şu an ulaşılamadı.' : undefined),
        };
      } finally {
        checkingRef.current = false;
        setIsChecking(false);
      }
    },
    [applyIncomingServerManifest, runtimePlatform, syncInstalledAppAndPendingCompletion]
  );

  // Real-time push channel #1: Firestore /appMeta/release onSnapshot (all connected devices)
  useEffect(() => {
    return subscribeToCloudAppRelease((rel) => {
      setCloudRelease(rel);
      const nextId = rel?.releaseId
        ? `${rel.releaseId}:${rel.versionCode || 0}:${rel.otaPackageId || ''}:${rel.apkPackageId || ''}`
        : '';
      if (nextId && nextId !== lastSyncedCloudReleaseIdRef.current) {
        lastSyncedCloudReleaseIdRef.current = nextId;
        const currentSrv = serverManifestRef.current;
        if (
          !currentSrv ||
          currentSrv.releaseId !== rel?.releaseId ||
          currentSrv.versionCode !== rel?.versionCode
        ) {
          void checkForUpdates();
        }
      }
    });
  }, [checkForUpdates]);

  // Real-time push channel #2: Direct Server SSE stream (/api/app-updates/stream)
  useEffect(() => {
    return subscribeToServerAppUpdates(
      runtimePlatform,
      (manifest) => {
        setLastCheckedAt(Date.now());
        applyIncomingServerManifest(manifest);
        if (manifest.releaseId) {
          lastSyncedCloudReleaseIdRef.current = `${manifest.releaseId}:${manifest.versionCode || 0}`;
        }
      },
      currentDeviceId || undefined
    );
  }, [applyIncomingServerManifest, currentDeviceId, runtimePlatform]);

  // Register signed-in device in Firestore (/registeredDevices/{deviceId}) + Server live registry
  // reporting active runtime version (including installed OTA version!).
  const syncDeviceRegistration = useCallback(
    (force = false) => {
      if (!signedInUid) return;
      void registerOrHeartbeatCurrentDevice({
        appVersion: effectiveLocalVersionRef.current,
        versionCode: effectiveLocalVersionCodeRef.current,
        buildId: isLiveSourceTabRef.current ? LIVE_SOURCE_TAB_BUILD_ID : effectiveLocalBuildIdRef.current,
        appliedReleaseId: getAppliedReleaseId(),
        force,
      });
    },
    [signedInUid]
  );

  useEffect(() => {
    if (!signedInUid) return;
    syncDeviceRegistration(true);
  }, [effectiveLocalVersion, effectiveLocalVersionCode, effectiveLocalBuildId, signedInUid, syncDeviceRegistration]);

  // Real-time push channel #3: Per-device Firestore record (/registeredDevices/{deviceId})
  useEffect(() => {
    if (!currentDeviceId) return;
    return subscribeOwnRegisteredDevice(currentDeviceId, (devDoc) => {
      const nonce = devDoc?.pushNonce || '';
      if (!nonce) return;
      if (!lastSeenPushNonceRef.current) {
        lastSeenPushNonceRef.current = nonce;
        if ((devDoc?.pendingVersionCode || 0) > effectiveLocalVersionCodeRef.current) {
          setDismissedKey('');
          writeDismissedUpdateKey('');
          void checkForUpdates({ manual: false });
        }
        return;
      }
      if (nonce !== lastSeenPushNonceRef.current) {
        lastSeenPushNonceRef.current = nonce;
        setDismissedKey('');
        writeDismissedUpdateKey('');
        void checkForUpdates({ manual: true });
      }
    });
  }, [checkForUpdates, currentDeviceId]);

  // Mount-once lifecycle & 5-minute resilient fallback polling
  useEffect(() => {
    let initialTimer: number | null = null;
    if (!didInitialCheckRef.current) {
      didInitialCheckRef.current = true;
      initialTimer = window.setTimeout(() => {
        void checkForUpdates();
      }, 2200);
    }

    const intervalId = window.setInterval(() => {
      if (typeof document === 'undefined' || document.visibilityState === 'visible') {
        void checkForUpdates();
        syncDeviceRegistration(false);
      }
    }, POLL_INTERVAL_MS);

    const unsubLifecycle = subscribeAppLifecycle(async (isActive) => {
      if (!isActive) return;
      const latestNative = await syncInstalledAppAndPendingCompletion();
      if (
        isNativeAndroid &&
        permissionRequiredRef.current &&
        verifiedApkPathRef.current &&
        latestNative?.canRequestPackageInstalls
      ) {
        setPermissionRequired(false);
        setErrorMessage('');
        setPhaseOverride('installing');
        const res = await installVerifiedNativeApkFile(verifiedApkPathRef.current);
        if (res.outcome === 'error' || res.outcome === 'installer_cancelled') {
          setErrorMessage(res.error || 'Yükleme tamamlanamadı.');
          setPhaseOverride('error');
        }
      }
      syncDeviceRegistration(false);
      void checkForUpdates();
    });

    const unsubOnline = subscribeOnlineStatus((online) => {
      if (online) {
        syncDeviceRegistration(false);
        void checkForUpdates();
      }
    });

    return () => {
      if (initialTimer !== null) window.clearTimeout(initialTimer);
      window.clearInterval(intervalId);
      unsubLifecycle();
      unsubOnline();
    };
  }, [checkForUpdates, isNativeAndroid, syncDeviceRegistration, syncInstalledAppAndPendingCompletion]);

  const applyUpdate = useCallback(async () => {
    if (isApplying) return;
    setErrorMessage('');
    setIsApplying(true);

    try {
      const currentEval = evalResultRef.current;

      // 1) REAL IN-APP LIVE OTA UPDATE (works across Web, Installed PWA, Chrome, Android APK WebView & iOS WebView)
      // Downloads the real compiled JS+CSS bundle with live MB/% progress, verifies SHA-256,
      // decompresses & stores it in IndexedDB, and reloads directly into the new version.
      const shouldPreferNativeApkInstall =
        isNativeAndroid && hasNativeAndroidUpdaterPlugin() && Boolean(verifiedApkPathRef.current);

      if (currentEval.hasOtaPackage && (!shouldPreferNativeApkInstall || !currentEval.hasApkPackage)) {
        const controller = new AbortController();
        downloadAbortControllerRef.current = controller;
        setProgressPercent(0);
        setBytesDownloaded(0);
        setTotalBytes(currentEval.otaSizeBytes);
        setPhaseOverride('downloading');

        try {
          background.current?.abort();
          if (!staged.current) setPreparation('idle');
          await downloadAndInstallLiveOtaUpdate({
            ...otaOptions(currentEval),
            preparedBytes: staged.current?.key === stageKey ? staged.current.bytes : undefined,
            signal: controller.signal,
            onProgress: (p) => {
              setBytesDownloaded(p.bytesTransferred);
              setTotalBytes(p.totalBytes || currentEval.otaSizeBytes);
              setProgressPercent(p.percent);
              if (p.phase === 'verifying') {
                setPhaseOverride('verifying');
              } else {
                setPhaseOverride('downloading');
              }
            },
          });

          setPhaseOverride('installing');
          setProgressPercent(100);
          setSwNeedRefresh(false);

          // Keep the cached host shell available for offline boot and rollback.
          if (typeof window !== 'undefined') {
            const url = new URL(window.location.href);
            url.searchParams.set('_upd', String(Date.now()));
            window.location.replace(url.toString());
          }
          return;
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'Güncelleme paketi indirilemedi.';
          if (controller.signal.aborted || /iptal|abort/i.test(msg)) {
            setErrorMessage('İndirme iptal edildi. İstediğiniz zaman tekrar deneyebilirsiniz.');
          } else {
            setErrorMessage(msg);
          }
          setPhaseOverride('error');
          return;
        } finally {
          downloadAbortControllerRef.current = null;
        }
      }

      // 2) Native iOS Store fallback when no OTA package is published
      if (isNativeIos) {
        setPhaseOverride('installing');
        const opened = await triggerNativeIosStoreUpdate(currentEval.iosStoreUrl);
        if (!opened) {
          setErrorMessage('App Store / TestFlight bağlantısı açılamadı.');
          setPhaseOverride('error');
        }
        return;
      }

      // 3) Native Android with custom VardiyaAppUpdate plugin (direct APK install)
      if (isNativeAndroid && hasNativeAndroidUpdaterPlugin()) {
        if (verifiedApkPathRef.current) {
          setPhaseOverride('installing');
          const res = await installVerifiedNativeApkFile(verifiedApkPathRef.current);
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
        setTotalBytes(currentEval.apkSizeBytes);
        setPhaseOverride('downloading');

        const result = await triggerNativeApkUpdateDownload({
          apkDownloadUrl: currentEval.apkDownloadUrl,
          versionTag: currentEval.latestBuildId || currentEval.latestVersionLabel,
          versionCode: currentEval.latestVersionCode,
          apkSizeBytes: currentEval.apkSizeBytes,
          apkSha256: currentEval.apkSha256,
          signingCertSha256: currentEval.signingCertSha256,
          apkHash: currentEval.apkSha256Short,
          releaseId: currentEval.releaseId,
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
        setPhaseOverride('installing');
        return;
      }

      // 4) Verified APK file download fallback when release has an APK package but no OTA package (never on Desktop)
      if (currentEval.hasApkPackage && !isDesktopApp) {
        const controller = new AbortController();
        downloadAbortControllerRef.current = controller;
        setProgressPercent(0);
        setBytesDownloaded(0);
        setTotalBytes(currentEval.apkSizeBytes);
        setPhaseOverride('downloading');
        try {
          await downloadVerifiedApkToDevice({
            version: currentEval.latestVersionLabel,
            apkPackageId: currentEval.apkPackageId || undefined,
            apkDownloadUrl: currentEval.apkDownloadUrl || undefined,
            apkSizeBytes: currentEval.apkSizeBytes,
            apkSha256: currentEval.apkSha256,
            signal: controller.signal,
            onProgress: (p) => {
              setBytesDownloaded(p.bytesTransferred);
              setTotalBytes(p.totalBytes || currentEval.apkSizeBytes);
              setProgressPercent(p.percent);
              setPhaseOverride(p.phase === 'verifying' ? 'verifying' : 'downloading');
            },
          });
          setPhaseOverride('ready_to_install');
          return;
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'APK indirilemedi.';
          setErrorMessage(controller.signal.aborted ? 'İndirme iptal edildi.' : msg);
          setPhaseOverride('error');
          return;
        } finally {
          downloadAbortControllerRef.current = null;
        }
      }

      // 5) Service Worker / Web reload fallback (only for SW-only refreshes)
      setPhaseOverride('downloading');
      setSwNeedRefresh(false);
      await applyWebOrPwaLiveUpdate({
        releaseId: currentEval.releaseId || cloudReleaseRef.current?.releaseId,
        versionCode: currentEval.latestVersionCode,
        buildId: currentEval.latestBuildId,
      });
    } finally {
      setIsApplying(false);
    }
  }, [stageKey, isApplying, isDesktopApp, isNativeAndroid, isNativeIos, syncInstalledAppAndPendingCompletion]);

  const downloadApkFile = useCallback(async () => {
    if (isApplying || isDownloadingApk) return;
    const currentEval = evalResultRef.current;
    const cloud = cloudReleaseRef.current;
    const srv = serverManifestRef.current;

    const apkPackageId = currentEval.apkPackageId || cloud?.apkPackageId || srv?.apk?.packageId || '';
    const apkDownloadUrl = currentEval.apkDownloadUrl || cloud?.apkDownloadUrl || srv?.apk?.downloadUrl || '';
    const apkSizeBytes = currentEval.apkSizeBytes || Number(cloud?.apkSizeBytes || srv?.apk?.sizeBytes || 0);
    const apkSha256 = currentEval.apkSha256 || cloud?.apkSha256 || srv?.apk?.sha256 || '';
    const version = currentEval.latestVersionLabel || cloud?.version || srv?.version || effectiveLocalVersionRef.current;

    if ((!apkPackageId && !apkDownloadUrl) || !apkSha256 || apkSizeBytes <= 0) {
      setErrorMessage('Doğrulanmış imzalı APK paketi bulunamadı.');
      setPhaseOverride('error');
      return;
    }

    const controller = new AbortController();
    downloadAbortControllerRef.current = controller;
    setErrorMessage('');
    setIsDownloadingApk(true);
    setProgressPercent(0);
    setBytesDownloaded(0);
    setTotalBytes(apkSizeBytes);
    setPhaseOverride('downloading');

    try {
      await downloadVerifiedApkToDevice({
        version,
        apkPackageId: apkPackageId || undefined,
        apkDownloadUrl: apkDownloadUrl || undefined,
        apkSizeBytes,
        apkSha256,
        signal: controller.signal,
        onProgress: (p) => {
          setBytesDownloaded(p.bytesTransferred);
          setTotalBytes(p.totalBytes || apkSizeBytes);
          setProgressPercent(p.percent);
          setPhaseOverride(p.phase === 'verifying' ? 'verifying' : 'downloading');
        },
      });
      setPhaseOverride('ready_to_install');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'APK dosyası indirilemedi.';
      setErrorMessage(controller.signal.aborted ? 'APK indirmesi iptal edildi.' : msg);
      setPhaseOverride('error');
    } finally {
      downloadAbortControllerRef.current = null;
      setIsDownloadingApk(false);
    }
  }, [isApplying, isDownloadingApk]);

  const cancelDownload = useCallback(async () => {
    if (downloadAbortControllerRef.current) {
      downloadAbortControllerRef.current.abort();
      downloadAbortControllerRef.current = null;
    }
    await cancelNativeApkDownload();
    setIsApplying(false);
    setIsDownloadingApk(false);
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
      if (verifiedApkPathRef.current) {
        setPhaseOverride('installing');
        const res = await installVerifiedNativeApkFile(verifiedApkPathRef.current);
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
  }, [applyUpdate]);

  const openLiveWebApp = useCallback(async () => {
    await openLiveCloudWebVersion();
  }, []);

  const dismissBanner = useCallback(() => {
    if (phaseOverride === 'completed') {
      setPhaseOverride(null);
      return;
    }
    if (evalResultRef.current.forceUpdate) return;
    setDismissedKey(evalResultRef.current.key);
    writeDismissedUpdateKey(evalResultRef.current.key);
  }, [phaseOverride]);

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
    localBuildId: effectiveLocalBuildId,
    isOtaActive: useOtaRuntimeIdentity,
    isLiveSourceTab,
    currentDeviceId,
    isNativeApk,
    isNativeAndroid,
    isNativeIos,
    isDesktopApp,
    isStandalonePwa,
    serverManifest,
    cloudRelease,
    updateAvailable: (evalResult.hasUpdate && (!evalResult.otaPackageId || Boolean(signedInUid))) || phaseOverride === 'completed',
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
    apkPackageId: evalResult.apkPackageId,
    apkSizeBytes: evalResult.apkSizeBytes,
    apkSha256: evalResult.apkSha256,
    apkSha256Short: evalResult.apkSha256Short,
    signingCertSha256: evalResult.signingCertSha256,
    otaPackageId: evalResult.otaPackageId,
    otaDownloadUrl: evalResult.otaDownloadUrl,
    otaSizeBytes: evalResult.otaSizeBytes,
    otaSha256: evalResult.otaSha256,
    autoDownload, setAutoDownload, preparation,
    hasOtaPackage: evalResult.hasOtaPackage,
    hasApkPackage: evalResult.hasApkPackage,
    iosStoreUrl: evalResult.iosStoreUrl,
    progressPercent,
    bytesDownloaded,
    totalBytes,
    errorMessage: errorMessage || evalResult.blockedReason || '',
    permissionRequired,
    isChecking,
    isApplying,
    isDownloadingApk,
    lastCheckedAt,
    dismissed:
      phaseOverride !== 'completed' &&
      !evalResult.forceUpdate &&
      Boolean(dismissedKey && dismissedKey === evalResult.key),
    checkForUpdates,
    applyUpdate,
    downloadApkFile,
    cancelDownload,
    retryUpdate,
    openInstallPermissionSettings,
    openLiveWebApp,
    dismissBanner,
  };
}
