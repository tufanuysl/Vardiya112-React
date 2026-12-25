import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { CloudUpload, Download, Hammer, RefreshCw } from 'lucide-react';
import type { RegisteredDeviceDoc, ServerConnectedDeviceInfo } from '../../types';
import type { AppUpdateState } from '../../hooks/useAppUpdate';
import {
  LOCAL_APP_VERSION,
  LOCAL_APP_VERSION_CODE,
  buildAndOptionallyPublishAndroidApk,
  downloadVerifiedApkToDevice,
  fetchBuildServer,
  formatApkSizeMB,
  uploadAndPublishAndroidApkRelease,
} from '../../services/appUpdateService';
import {
  ANDROID_APPLICATION_ID,
  EXPECTED_APK_SIGNING_CERT_SHA256,
  isValidApkPatchableVersionName,
  normalizeSha256Hex,
  normalizeSigningCertSha256,
  parseVersionCodeFromVersion,
  suggestNextApkVersion,
} from '../../utils/appUpdateManifest';
import { isCapacitorNative, isDesktopAdminOnlyMode } from '../../services/platform/platformService';
import {
  fetchServerConnectedDevices,
  mergeRegisteredAndServerDevices,
  pushUpdateToRegisteredDevices,
  removeRegisteredDevice,
  subscribeAllRegisteredDevicesForSuperAdmin,
} from '../../services/deviceRegistryService';
import { DesktopBuildPanel } from '../DesktopBuildPanel';
import { GithubReleasePanel, type GithubPackageState } from '../GithubReleasePanel';
import { DeviceUpdateList, isDeviceUpToDate } from './DeviceUpdateList';
import {
  UpdateButton,
  UpdateCheckbox,
  UpdateFold,
  UpdateProgress,
  UpdateSection,
  UpdateStep,
  fieldClass,
  mutedClass,
} from './updateUi';
import { isBuildServerHost } from '../../config/appConfig';
import { GITHUB_REPO } from '../../config/deployment';

interface UpdateCenterProps {
  isLight: boolean;
  appUpdate: AppUpdateState;
  onTriggerToast: (title: string, message: string) => void;
}

interface VerifiedApkSummary {
  appId: string;
  version: string;
  versionCode: number;
  sizeBytes: number;
  sha256: string;
  signingCertSha256: string;
  objectPath: string;
  packageId: string;
  downloadUrl: string;
  otaPackageId: string;
  otaSizeBytes: number;
  otaSha256: string;
  sourceLabel: string;
  /** Cihazlara yayınlanmış APK mı, yoksa yalnızca deneme için mi hazırlandı? */
  published: boolean;
}

/** Sunucu APK hazırlayamıyorsa nedenini ve ne yapılacağını söyler. */
function describeApkBuildProblem(manifest: AppUpdateState['serverManifest']): string[] {
  if (!isBuildServerHost()) {
    return ['APK yalnız AI Studio’da hazırlanır. AI Studio’daki önizlemede Yönetim, sonra Güncelleme sayfasını açın.'];
  }
  if (!manifest) {
    return ['Sunucuya ulaşılamadı. İnternet bağlantısını kontrol edip yukarıdaki “Yenile” düğmesine basın.'];
  }
  const missing = manifest.capabilities?.apkBuildMissing;
  if (!missing) {
    return [
      'Bu adresteki sunucu eski kodla çalışıyor. AI Studio’da son GitHub kodunu çekin ve bu sayfayı oradaki önizlemeden açın.',
    ];
  }
  const lines: string[] = [];
  if (missing.includes('tools')) {
    lines.push(
      'Canlı sitenin sunucusunda derleme araçları yok. Bu sayfayı AI Studio’daki önizlemeden açın, APK orada hazırlanır.'
    );
  }
  if (missing.includes('signing-key')) {
    lines.push(
      'APK imza anahtarı bu sunucuda yok. AI Studio’nun gizli anahtarlar (Secrets) bölümüne APK_SIGNING_KEY_PEM ve APK_SIGNING_CERT_PEM adlarıyla ekleyin. Telefonlardaki uygulamayı imzalayan anahtar olmalı, başka anahtarla hazırlanan APK eskisinin üzerine kurulmaz.'
    );
  }
  return lines;
}

/** Ana Yönetici: uygulama paketi, Android APK ve cihazların güncelleme durumu. */
export const UpdateCenter: React.FC<UpdateCenterProps> = ({ isLight, appUpdate, onTriggerToast }) => {
  const cloudRelease = appUpdate.cloudRelease;
  // AI Studio önizlemesinde APK hazırlayan sunucu; öteki adreslerde null kalır
  const [buildServer, setBuildServer] = useState<AppUpdateState['serverManifest']>(null);
  const refreshBuildServer = useCallback(async () => setBuildServer(await fetchBuildServer()), []);
  useEffect(() => void refreshBuildServer(), [refreshBuildServer]);
  const serverManifest = appUpdate.serverManifest ?? buildServer;
  const highestKnownCode = Math.max(
    Number(cloudRelease?.versionCode || 0),
    Number(serverManifest?.versionCode || 0),
    appUpdate.localVersionCode || LOCAL_APP_VERSION_CODE || 0
  );
  // Deneme için hazırlanan ama yayınlanmayan sürüm, cihazları eski göstermemeli.
  const publishedCode = Number(cloudRelease?.versionCode || 0) || highestKnownCode;
  const publishedVersion = cloudRelease?.version || serverManifest?.version || LOCAL_APP_VERSION;

  const [publishVersion, setPublishVersion] = useState(
    () => suggestNextApkVersion(null, highestKnownCode).version
  );
  const [versionTouchedByUser, setVersionTouchedByUser] = useState(false);
  const [confirmPublish, setConfirmPublish] = useState(false);
  const [publishTitle, setPublishTitle] = useState('');
  const [publishNotes, setPublishNotes] = useState('');
  const [publishForce, setPublishForce] = useState(false);
  // null: yayındaki değer aynen korunur.
  const [minCodeInput, setMinCodeInput] = useState<string | null>(null);
  const [iosUrlInput, setIosUrlInput] = useState<string | null>(null);
  const publishedMinCode =
    cloudRelease?.minSupportedVersionCode ?? serverManifest?.minSupportedVersionCode ?? 0;
  const minSupportedVersionCode =
    minCodeInput === null ? publishedMinCode : Number.parseInt(minCodeInput, 10) || 0;
  const publishIosStoreUrl =
    iosUrlInput ?? (cloudRelease?.iosStoreUrl || serverManifest?.iosStoreUrl || '');

  const [lastUploadedApk, setLastUploadedApk] = useState<VerifiedApkSummary | null>(null);
  const [uploadingCloudStorageApk, setUploadingCloudStorageApk] = useState(false);
  const [downloadingAdminApk, setDownloadingAdminApk] = useState(false);
  const [downloadingAdminApkPercent, setDownloadingAdminApkPercent] = useState(0);
  const [buildingApkMode, setBuildingApkMode] = useState<'build' | 'build_and_publish' | null>(null);
  const [buildStepMessage, setBuildStepMessage] = useState('');
  const [buildStepProgress, setBuildStepProgress] = useState(0);
  const [apkError, setApkError] = useState('');
  const [firestoreDevices, setFirestoreDevices] = useState<RegisteredDeviceDoc[]>([]);
  const [serverDevices, setServerDevices] = useState<ServerConnectedDeviceInfo[]>([]);
  const [githubRefreshKey, setGithubRefreshKey] = useState(0);
  const [pushingDeviceTarget, setPushingDeviceTarget] = useState<string | null>(null);
  const [githubBusy, setGithubBusy] = useState(false);
  const [githubState, setGithubState] = useState<GithubPackageState>('checking');

  const canPublishReleases = !appUpdate.isNativeApk && !isCapacitorNative();
  const canBuildLocalApk = serverManifest?.capabilities?.canBuildLocalApk === true;
  const canUploadToGcs = serverManifest?.capabilities?.canUploadToGcs === true;
  const isBusyReleaseAction =
    githubBusy || Boolean(buildingApkMode) || uploadingCloudStorageApk || downloadingAdminApk;

  const refreshServerDeviceList = useCallback(async () => {
    setServerDevices(await fetchServerConnectedDevices());
  }, []);

  useEffect(() => {
    const unsub = subscribeAllRegisteredDevicesForSuperAdmin(setFirestoreDevices);
    void refreshServerDeviceList();
    return unsub;
  }, [refreshServerDeviceList]);

  const mergedDevices = useMemo(
    () => mergeRegisteredAndServerDevices(firestoreDevices, serverDevices),
    [firestoreDevices, serverDevices]
  );
  const upToDateCount = mergedDevices.filter((d) => isDeviceUpToDate(d, publishedCode)).length;
  const pendingCount = mergedDevices.length - upToDateCount;

  const handlePushUpdateToDevices = async (targetDeviceIds?: string[]) => {
    setPushingDeviceTarget(targetDeviceIds?.length === 1 ? targetDeviceIds[0] : 'ALL');
    try {
      const result = await pushUpdateToRegisteredDevices({
        releaseId: cloudRelease?.releaseId || serverManifest?.releaseId || `rel_${publishedCode}`,
        version: publishedVersion,
        versionCode: publishedCode,
        targetDeviceIds,
        firestoreDevices: mergedDevices,
      });
      await refreshServerDeviceList();
      const total = Math.max(result.firestoreUpdated, result.serverNotified);
      onTriggerToast(
        'Hatırlatma gönderildi',
        total > 0
          ? `${publishedVersion} güncellemesi ${total} cihaza hatırlatıldı.`
          : 'Cihazlar uygulamayı açtığında güncellemeyi görecek.'
      );
    } catch (err) {
      onTriggerToast(
        'Hatırlatma gönderilemedi',
        err instanceof Error ? err.message : 'Bağlantını kontrol edip yeniden dene.'
      );
    } finally {
      setPushingDeviceTarget(null);
    }
  };

  const handleRemoveDevice = async (device: RegisteredDeviceDoc) => {
    try {
      await removeRegisteredDevice(device.deviceId);
      onTriggerToast('Cihaz kaydı silindi', `${device.userLabel || 'Cihaz'} listeden kaldırıldı.`);
    } catch {
      onTriggerToast('Cihaz kaydı silinemedi', 'Bağlantını kontrol edip yeniden dene.');
    }
  };

  useEffect(() => {
    if (!versionTouchedByUser) setPublishVersion(suggestNextApkVersion(null, highestKnownCode).version);
  }, [highestKnownCode, versionTouchedByUser]);

  useEffect(() => {
    setConfirmPublish(false);
  }, [publishVersion, publishForce, publishNotes, publishTitle, minSupportedVersionCode, publishIosStoreUrl, publishedCode, canBuildLocalApk]);

  const activeApkSummary: VerifiedApkSummary | null = (() => {
    if (lastUploadedApk) return lastUploadedApk;

    const cloud = appUpdate.cloudRelease;
    const srvApk = serverManifest?.apk;
    const srvOta = serverManifest?.ota;
    const cloudSha = normalizeSha256Hex(cloud?.apkSha256);
    const srvSha = normalizeSha256Hex(srvApk?.sha256);

    if (cloud && cloudSha && Number(cloud.apkSizeBytes || 0) > 0) {
      return {
        appId: cloud.appId || ANDROID_APPLICATION_ID,
        version: cloud.version,
        versionCode: Number(cloud.versionCode || parseVersionCodeFromVersion(cloud.version) || 0),
        sizeBytes: Number(cloud.apkSizeBytes || 0),
        sha256: cloudSha,
        signingCertSha256:
          normalizeSigningCertSha256(cloud.signingCertSha256) || EXPECTED_APK_SIGNING_CERT_SHA256,
        objectPath: cloud.apkObjectPath || '',
        packageId: cloud.apkPackageId || srvApk?.packageId || '',
        downloadUrl: cloud.apkDownloadUrl || srvApk?.downloadUrl || '',
        otaPackageId: cloud.otaPackageId || srvOta?.packageId || '',
        otaSizeBytes: Number(cloud.otaSizeBytes || srvOta?.sizeBytes || 0),
        otaSha256: normalizeSha256Hex(cloud.otaSha256 || srvOta?.sha256),
        sourceLabel: cloud.apkPackageId
          ? 'Bulut Doğrulamalı Paket (OTA + APK)'
          : cloud.apkObjectPath
          ? 'Cloud Storage (Signed URL)'
          : 'Sunucu Doğrulamalı APK',
        published: true,
      };
    }

    if (srvApk?.available && srvSha && srvApk.sizeBytes > 0) {
      return {
        appId: serverManifest?.appId || ANDROID_APPLICATION_ID,
        version: serverManifest?.version || LOCAL_APP_VERSION,
        versionCode: Number(serverManifest?.versionCode || LOCAL_APP_VERSION_CODE),
        sizeBytes: srvApk.sizeBytes,
        sha256: srvSha,
        signingCertSha256:
          normalizeSigningCertSha256(srvApk.signingCertSha256) || EXPECTED_APK_SIGNING_CERT_SHA256,
        objectPath: srvApk.objectPath || '',
        packageId: srvApk.packageId || '',
        downloadUrl: srvApk.downloadUrl || '',
        otaPackageId: srvOta?.packageId || '',
        otaSizeBytes: Number(srvOta?.sizeBytes || 0),
        otaSha256: normalizeSha256Hex(srvOta?.sha256),
        sourceLabel: srvApk.objectPath ? 'Cloud Storage (Signed URL)' : 'Sunucu Derleme Paketi',
        published: false,
      };
    }

    return null;
  })();

  const handleVerifiedAdminApkDownload = async () => {
    if (downloadingAdminApk) return;
    if (!activeApkSummary || !activeApkSummary.sha256 || activeApkSummary.sizeBytes <= 0) {
      onTriggerToast(
        'APK bulunamadı',
        'Önce bir APK hazırla.'
      );
      return;
    }

    setDownloadingAdminApk(true);
    setDownloadingAdminApkPercent(0);
    try {
      await downloadVerifiedApkToDevice({
        version: activeApkSummary.version,
        apkPackageId: activeApkSummary.packageId || undefined,
        apkDownloadUrl: activeApkSummary.downloadUrl || undefined,
        apkSizeBytes: activeApkSummary.sizeBytes,
        apkSha256: activeApkSummary.sha256,
        onProgress: (p) => {
          setDownloadingAdminApkPercent(p.percent);
        },
      });
      onTriggerToast(
        'APK indirildi',
        `Vardiya112-${activeApkSummary.version}.apk, ${formatApkSizeMB(activeApkSummary.sizeBytes)}. Dosya kontrolden geçti.`
      );
    } catch (err) {
      onTriggerToast(
        'APK indirilemedi',
        err instanceof Error ? err.message : 'APK dosyası indirilirken bir hata oluştu.'
      );
    } finally {
      setDownloadingAdminApk(false);
      setDownloadingAdminApkPercent(0);
    }
  };

  const handleBuildApkFlow = async (publishToDevices: boolean) => {
    if (!canPublishReleases || !canBuildLocalApk || isBusyReleaseAction || appUpdate.isChecking) return;
    if (publishToDevices && !confirmPublish) return;
    setConfirmPublish(false);
    const cleanVer = publishVersion.trim();
    if (!isValidApkPatchableVersionName(cleanVer)) {
      onTriggerToast(
        'Sürüm numarası geçersiz',
        'Üç bölümlü yaz, örneğin v4.0.0.'
      );
      return;
    }

    const parsedCode = parseVersionCodeFromVersion(cleanVer);
    if (publishToDevices && parsedCode <= Number(appUpdate.cloudRelease?.versionCode || 0)) {
      onTriggerToast('Sürüm numarası geçersiz', 'Şu ankinden daha yüksek bir sürüm yaz.');
      return;
    }

    setApkError('');
    setBuildingApkMode(publishToDevices ? 'build_and_publish' : 'build');
    setBuildStepProgress(8);
    setBuildStepMessage('APK hazırlanıyor, birkaç dakika sürebilir');
    try {
      const res = await buildAndOptionallyPublishAndroidApk({
        version: cleanVer,
        versionCode: parsedCode,
        releaseTitle: publishTitle.trim() || `${cleanVer} Güncellemesi`,
        releaseNotes: publishNotes.trim(),
        minSupportedVersionCode: minSupportedVersionCode,
        forceUpdate: publishForce,
        iosStoreUrl: publishIosStoreUrl.trim() || undefined,
        publishToDevices,
        onStep: (step, pct) => {
          if (step === 'building') {
            setBuildStepProgress(pct ?? 15);
            setBuildStepMessage('APK hazırlanıyor, birkaç dakika sürebilir');
          } else if (step === 'uploading_ota') {
            setBuildStepProgress(pct ?? 40);
            setBuildStepMessage(
              'Uygulama paketi yükleniyor'
            );
          } else if (step === 'uploading_apk') {
            setBuildStepProgress(pct ?? 75);
            setBuildStepMessage(
              'APK yükleniyor'
            );
          } else {
            setBuildStepProgress(100);
            setBuildStepMessage('Cihazlara yayınlanıyor');
          }
        },
      });

      setLastUploadedApk({
        appId: ANDROID_APPLICATION_ID,
        version: res.version,
        versionCode: res.versionCode,
        sizeBytes: res.sizeBytes,
        sha256: res.sha256,
        signingCertSha256: res.signingCertSha256 || EXPECTED_APK_SIGNING_CERT_SHA256,
        objectPath: res.objectPath,
        packageId: res.apkPackageId || '',
        downloadUrl: res.directDownloadUrl || res.downloadUrl,
        otaPackageId: res.otaPackageId || '',
        otaSizeBytes: res.otaSizeBytes || 0,
        otaSha256: res.otaSha256 || '',
        sourceLabel: res.otaPackageId
          ? 'Bulut Doğrulamalı Paket (OTA + APK)'
          : res.distributionMode === 'gcs'
          ? 'Cloud Storage (Signed URL)'
          : 'Sunucu Doğrulamalı APK',
        published: res.publishedToDevices,
      });
      if (res.publishedToDevices) {
        await pushUpdateToRegisteredDevices({
          releaseId: res.releaseId,
          version: res.version,
          versionCode: res.versionCode,
          firestoreDevices: mergedDevices,
        }).catch(() => {});
        const nextSuggested = suggestNextApkVersion(res.version, res.versionCode);
        setVersionTouchedByUser(false);
        setPublishVersion(nextSuggested.version);
        setPublishTitle('');
        setPublishNotes('');
        setPublishForce(false);
      } else {
        // Denenen sürüm aynı numarayla yayınlanabilsin.
        setVersionTouchedByUser(true);
      }

      await Promise.all([appUpdate.checkForUpdates({ manual: false }), refreshBuildServer()]);
      void refreshServerDeviceList();
      onTriggerToast(
        res.publishedToDevices
          ? 'APK yayınlandı'
          : 'APK hazır',
        res.publishedToDevices
          ? `${res.version} tüm cihazlara gönderildi.`
          : `${res.version} kimseye gönderilmedi. İndirip telefonunuzda deneyebilirsiniz.`
      );
    } catch (err) {
      const message = err instanceof Error ? err.message : 'APK hazırlanamadı. Tekrar deneyin.';
      setApkError(message);
      onTriggerToast(publishToDevices ? 'APK yayınlanamadı' : 'APK hazırlanamadı', message);
    } finally {
      setBuildingApkMode(null);
      setBuildStepMessage('');
      setBuildStepProgress(0);
    }
  };

  const handleRefreshReleaseStatus = async () => {
    if (appUpdate.isChecking || isBusyReleaseAction) return;

    setConfirmPublish(false);
    setGithubRefreshKey((n) => n + 1);
    void refreshServerDeviceList();
    const [res] = await Promise.all([appUpdate.checkForUpdates({ manual: true }), refreshBuildServer()]);
    if (res.error) {
      onTriggerToast('Yayındaki sürüme bakılamadı', res.error);
      return;
    }
    if (res.hasUpdate) {
      onTriggerToast('Yeni güncelleme var', `${res.latestVersion} sürümü yayında.`);
    } else {
      onTriggerToast(
        'Yayındaki sürüm güncel',
        `Sürüm: ${res.latestVersion || appUpdate.localVersion}`
      );
    }
  };

  const handleUploadAndPublishApk = async (params: {
    apkFile?: File;
    useServerLocalApk?: boolean;
  }) => {
    setConfirmPublish(false);
    if (!canPublishReleases || isBusyReleaseAction) return;
    const packageName = params.apkFile?.name || 'Sunucudaki APK';
    if (!window.confirm(`${packageName} tüm cihazlara yayınlansın mı?`)) return;
    setUploadingCloudStorageApk(true);
    try {
      const res = await uploadAndPublishAndroidApkRelease({
        apkFile: params.apkFile,
        useServerLocalApk: params.useServerLocalApk,
        releaseTitle: publishTitle.trim() || `${publishVersion || LOCAL_APP_VERSION} Güncellemesi`,
        releaseNotes: publishNotes.trim(),
        minSupportedVersionCode: minSupportedVersionCode,
        forceUpdate: publishForce,
        iosStoreUrl: publishIosStoreUrl.trim() || undefined,
      });

      setPublishVersion(res.version);
      setLastUploadedApk({
        appId: ANDROID_APPLICATION_ID,
        version: res.version,
        versionCode: res.versionCode,
        sizeBytes: res.sizeBytes,
        sha256: res.sha256,
        signingCertSha256: res.signingCertSha256 || EXPECTED_APK_SIGNING_CERT_SHA256,
        objectPath: res.objectPath,
        packageId: '',
        downloadUrl: res.downloadUrl,
        otaPackageId: activeApkSummary?.otaPackageId || '',
        otaSizeBytes: activeApkSummary?.otaSizeBytes || 0,
        otaSha256: activeApkSummary?.otaSha256 || '',
        sourceLabel: 'Cloud Storage (Signed URL)',
        published: true,
      });

      await pushUpdateToRegisteredDevices({
        releaseId: res.releaseId,
        version: res.version,
        versionCode: res.versionCode,
        firestoreDevices: mergedDevices,
      }).catch(() => {});

      await Promise.all([appUpdate.checkForUpdates({ manual: false }), refreshBuildServer()]);
      void refreshServerDeviceList();
      onTriggerToast(
        'APK yayınlandı',
        `${res.version} bütün cihazlara gitti.`
      );
    } catch (err) {
      onTriggerToast(
        'APK yüklenemedi',
        err instanceof Error ? err.message : 'APK doğrulaması veya yüklemesi başarısız.'
      );
    } finally {
      setUploadingCloudStorageApk(false);
    }
  };


  const muted = mutedClass(isLight);
  const buildProblems = canBuildLocalApk ? [] : describeApkBuildProblem(serverManifest);
  const isDesktopAdmin = isDesktopAdminOnlyMode();
  const buildLocked = !canBuildLocalApk || isBusyReleaseAction || appUpdate.isChecking;

  const [headline, advice] = ((): [string, string] => {
    if (canPublishReleases && githubState === 'checking') {
      return ['Kontrol ediliyor…', 'GitHub’daki son paket yayındaki sürümle karşılaştırılıyor.'];
    }
    if (canPublishReleases && githubState === 'ready') {
      return [
        'Yayınlanmayı bekleyen bir paket var',
        'GitHub’daki son değişiklikler henüz cihazlara gönderilmedi. Aşağıdan yayınlayabilirsiniz.',
      ];
    }
    if (canPublishReleases && githubState === 'error') {
      return ['GitHub paketi kontrol edilemedi', 'Nedeni aşağıda yazıyor. Yayındaki sürüm bundan etkilenmez.'];
    }
    if (pendingCount > 0) {
      return [
        `${pendingCount} cihaz henüz güncellemedi`,
        canPublishReleases
          ? 'Son paket yayında. Cihazlar uygulamayı açtığında güncellemeyi görür.'
          : 'Cihazlar uygulamayı açtığında güncellemeyi görür.',
      ];
    }
    return ['Her şey güncel', 'Yapmanız gereken bir şey yok.'];
  })();

  const downloadButton = isDesktopAdmin ? null : (
    <UpdateButton
      isLight={isLight}
      icon={<Download className="w-4 h-4" aria-hidden="true" />}
      busy={downloadingAdminApk}
      disabled={isBusyReleaseAction || !activeApkSummary}
      onClick={() => void handleVerifiedAdminApkDownload()}
    >
      {downloadingAdminApk ? `İndiriliyor, %${downloadingAdminApkPercent}` : 'APK İndir'}
    </UpdateButton>
  );
  const apkReadyText = activeApkSummary
    ? `${activeApkSummary.version} (${formatApkSizeMB(activeApkSummary.sizeBytes)}) ${
        activeApkSummary.published ? 'yayında.' : 'hazır, kimseye gönderilmedi.'
      }`
    : '';

  return (
    <div className="max-w-3xl space-y-4 sm:space-y-5 animate-fade-in">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-base font-bold leading-snug">Durum</h2>
        <UpdateButton
          isLight={isLight}
          icon={<RefreshCw className="w-4 h-4" aria-hidden="true" />}
          busy={appUpdate.isChecking}
          disabled={isBusyReleaseAction}
          title="Yayın Durumunu Yenile"
          onClick={() => void handleRefreshReleaseStatus()}
        >
          {appUpdate.isChecking ? 'Yenileniyor…' : 'Yenile'}
        </UpdateButton>
      </div>

      <section
        aria-label="Durum"
        className={`rounded-2xl border p-4 sm:p-5 ${
          isLight ? 'bg-slate-100 border-slate-200' : 'bg-slate-800/50 border-slate-700/70'
        }`}
      >
        <p className="text-lg font-bold leading-snug">{headline}</p>
        <p className={`text-[13px] leading-relaxed mt-1 ${muted}`}>{advice}</p>
        <dl className="mt-4 flex flex-wrap gap-x-8 gap-y-3 text-sm">
          <div>
            <dt className={`text-xs ${muted}`}>Yayındaki sürüm</dt>
            <dd className="font-bold tabular-nums">{cloudRelease?.version || 'Henüz yok'}</dd>
          </div>
          <div>
            <dt className={`text-xs ${muted}`}>Güncel cihaz</dt>
            <dd className="font-bold tabular-nums">
              {mergedDevices.length ? `${upToDateCount} / ${mergedDevices.length}` : 'Cihaz yok'}
            </dd>
          </div>
          <div>
            <dt className={`text-xs ${muted}`}>Bu cihaz</dt>
            <dd className="font-bold tabular-nums">
              {appUpdate.isLiveSourceTab ? 'Canlı' : appUpdate.localVersion}
            </dd>
          </div>
        </dl>
        {appUpdate.isLiveSourceTab && (
          <p className={`text-[13px] leading-relaxed mt-3 ${muted}`}>
            Bu sekme AI Studio’daki son kodu doğrudan açar, güncelleme kurmaz.
          </p>
        )}
        {appUpdate.updateAvailable && (
          <div className="mt-4">
            <UpdateButton
              isLight={isLight}
              icon={<Download className="w-4 h-4" aria-hidden="true" />}
              busy={appUpdate.isApplying}
              disabled={appUpdate.isDownloadingApk}
              onClick={() => void appUpdate.applyUpdate()}
            >
              {appUpdate.isApplying ? `Güncelleniyor, %${appUpdate.progressPercent}` : 'Bu Cihazı Güncelle'}
            </UpdateButton>
          </div>
        )}
      </section>

      {canPublishReleases ? (
        <GithubReleasePanel
          isLight={isLight}
          currentCode={highestKnownCode}
          publishedBuild={cloudRelease?.buildId}
          publishedApkVersion={activeApkSummary?.published ? activeApkSummary.version : undefined}
          devices={mergedDevices}
          refreshKey={githubRefreshKey}
          disabled={Boolean(buildingApkMode) || uploadingCloudStorageApk || downloadingAdminApk || appUpdate.isChecking}
          working={githubBusy}
          setWorking={setGithubBusy}
          onStateChange={setGithubState}
        />
      ) : (
        <p className={`text-[13px] leading-relaxed px-1 ${muted}`}>
          Yayınlama telefondaki uygulamadan yapılamaz. Bu sayfayı bilgisayardaki tarayıcıdan açın.
        </p>
      )}

      <UpdateSection
        isLight={isLight}
        title="Android APK"
        text="Telefon izinleri, kamera ve alarm gibi değişiklikler yalnızca yeni APK ile gelir. Diğer değişiklikler için gerekmez."
      >
        {!canPublishReleases ? (
          <div className="p-4 sm:p-5 space-y-3">
            <p className="text-sm">{apkReadyText || 'Yayında APK yok.'}</p>
            {downloadButton}
          </div>
        ) : (
          <>
            {buildProblems.length > 0 && (
              <div
                role="status"
                className={`p-4 sm:px-5 border-b text-[13px] leading-relaxed space-y-2 ${
                  isLight
                    ? 'bg-amber-50 border-amber-200 text-amber-950'
                    : 'bg-amber-500/10 border-amber-500/25 text-amber-50'
                }`}
              >
                <p className="text-sm font-bold">Bu adreste APK hazırlanamıyor</p>
                {buildProblems.map((line) => (
                  <p key={line}>{line}</p>
                ))}
              </div>
            )}
            <ol>
              <UpdateStep
                isLight={isLight}
                no={1}
                title="Hazırla"
                text="APK’yı oluşturur ve imzalar. Kimseye gönderilmez."
              >
                <div className="flex flex-wrap items-end gap-2">
                  <label className="text-xs font-semibold w-28">
                    Sürüm
                    <input
                      type="text"
                      value={publishVersion}
                      onChange={(e) => {
                        setVersionTouchedByUser(true);
                        setPublishVersion(e.target.value);
                      }}
                      disabled={buildLocked}
                      maxLength={12}
                      className={`${fieldClass(isLight)} mt-1.5 font-semibold tabular-nums`}
                    />
                  </label>
                  <UpdateButton
                    isLight={isLight}
                    icon={<Hammer className="w-4 h-4" aria-hidden="true" />}
                    busy={buildingApkMode === 'build'}
                    disabled={buildLocked}
                    onClick={() => void handleBuildApkFlow(false)}
                  >
                    {buildingApkMode === 'build' ? 'Hazırlanıyor…' : 'Yayınlamadan Derle'}
                  </UpdateButton>
                </div>
                {buildingApkMode === 'build' && (
                  <UpdateProgress isLight={isLight} label={buildStepMessage} percent={buildStepProgress} />
                )}
              </UpdateStep>
              <UpdateStep
                isLight={isLight}
                no={2}
                title="Telefonunuzda deneyin"
                text={
                  isDesktopAdmin
                    ? 'APK’yı indirmek için bu sayfayı tarayıcıdan açın.'
                    : apkReadyText
                    ? `${apkReadyText} Eski uygulamanın üzerine kurun, silmeniz gerekmez.`
                    : 'Önce 1. adımda APK’yı hazırlayın.'
                }
              >
                {downloadButton}
              </UpdateStep>
              <UpdateStep
                isLight={isLight}
                no={3}
                title="Herkese yayınlayın"
                text="Uygulama güncellemesini de içerir. Android kullanıcıları yeni APK’yı güncelleme bildirimindeki APK düğmesiyle kurar."
              >
                {canBuildLocalApk && (
                  <>
                    <label className="block text-[13px] font-semibold">
                      Personelin göreceği not (isteğe bağlı)
                      <textarea
                        value={publishNotes}
                        onChange={(e) => setPublishNotes(e.target.value)}
                        disabled={buildLocked}
                        maxLength={800}
                        rows={2}
                        placeholder="Bu sürümde ne değişti?"
                        className={`${fieldClass(isLight)} mt-1.5 py-2.5 font-normal`}
                      />
                    </label>
                    <UpdateCheckbox
                      checked={publishForce}
                      disabled={buildLocked}
                      onChange={setPublishForce}
                      title="Zorunlu güncelleme."
                      text="Eski sürümü kullananlar güncellemeden devam edemez."
                    />
                  </>
                )}
                {confirmPublish && (
                  <p role="alert" className="text-sm font-semibold leading-relaxed">
                    {publishVersion} tüm cihazlara {publishForce ? 'zorunlu' : 'isteğe bağlı'} güncelleme olarak
                    gönderilecek. Onaylıyor musunuz?
                  </p>
                )}
                <div className="flex flex-wrap gap-2">
                  <UpdateButton
                    isLight={isLight}
                    primary
                    busy={buildingApkMode === 'build_and_publish'}
                    disabled={buildLocked}
                    onClick={() => (confirmPublish ? void handleBuildApkFlow(true) : setConfirmPublish(true))}
                  >
                    {buildingApkMode === 'build_and_publish'
                      ? 'Yayınlanıyor…'
                      : confirmPublish
                      ? 'Evet, yayınla'
                      : 'Derle ve Yayınla'}
                  </UpdateButton>
                  {confirmPublish && (
                    <UpdateButton isLight={isLight} onClick={() => setConfirmPublish(false)}>
                      Vazgeç
                    </UpdateButton>
                  )}
                </div>
                {buildingApkMode === 'build_and_publish' && (
                  <UpdateProgress isLight={isLight} label={buildStepMessage} percent={buildStepProgress} />
                )}
              </UpdateStep>
            </ol>
            {apkError && (
              <p
                role="alert"
                className={`p-4 sm:px-5 border-t text-[13px] leading-relaxed ${
                  isLight ? 'border-slate-200 text-rose-700' : 'border-slate-800 text-rose-300'
                }`}
              >
                {apkError}
              </p>
            )}
          </>
        )}
      </UpdateSection>

      <DeviceUpdateList
        isLight={isLight}
        devices={mergedDevices}
        publishedCode={publishedCode}
        currentDeviceId={appUpdate.currentDeviceId}
        busy={isBusyReleaseAction}
        pushingTarget={pushingDeviceTarget}
        onPush={(ids) => void handlePushUpdateToDevices(ids)}
        onRemove={(device) => void handleRemoveDevice(device)}
      />

      {canPublishReleases && (
        <UpdateSection
          isLight={isLight}
          title="Diğer araçlar"
          text="Günlük kullanımda gerekmez."
        >
          <div className={`divide-y ${isLight ? 'divide-slate-200' : 'divide-slate-800'}`}>
            <UpdateFold
              isLight={isLight}
              title="Windows ve Linux kurulum dosyaları"
              hint="Bilgisayara ilk kurulum için. Kurulu olanlar güncellemeyi uygulama içinden alır."
            >
              <DesktopBuildPanel mode="card" isLight={isLight} onTriggerToast={onTriggerToast} />
              <p className={`text-[13px] leading-relaxed ${muted}`}>
                Hazır dosyalar{' '}
                <a
                  className="underline"
                  href={`https://github.com/${GITHUB_REPO}/actions/workflows/desktop-release.yml`}
                  target="_blank"
                  rel="noreferrer"
                >
                  GitHub’daki masaüstü derlemelerinde
                </a>{' '}
                de bulunur. iPhone için ayrı bir uygulama henüz yok.
              </p>
            </UpdateFold>
            <UpdateFold
              isLight={isLight}
              title="APK yayınının ek seçenekleri"
              hint="Yayın başlığı, en düşük sürüm kodu, App Store adresi, paket bilgileri"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="text-[13px] font-semibold">
                  Yayın başlığı
                  <input
                    type="text"
                    value={publishTitle}
                    onChange={(e) => setPublishTitle(e.target.value)}
                    disabled={isBusyReleaseAction}
                    maxLength={140}
                    placeholder={`${publishVersion} Güncellemesi`}
                    className={`${fieldClass(isLight)} mt-1.5 font-normal`}
                  />
                </label>
                <label className="text-[13px] font-semibold">
                  En düşük sürüm kodu
                  <input
                    type="number"
                    min={0}
                    value={minCodeInput ?? String(publishedMinCode)}
                    onChange={(e) => setMinCodeInput(e.target.value)}
                    disabled={isBusyReleaseAction}
                    className={`${fieldClass(isLight)} mt-1.5 font-normal tabular-nums`}
                  />
                </label>
                <label className="text-[13px] font-semibold sm:col-span-2">
                  App Store adresi
                  <input
                    type="url"
                    value={publishIosStoreUrl}
                    onChange={(e) => setIosUrlInput(e.target.value)}
                    disabled={isBusyReleaseAction}
                    maxLength={300}
                    placeholder="https://apps.apple.com/..."
                    className={`${fieldClass(isLight)} mt-1.5 font-normal`}
                  />
                </label>
              </div>
              {activeApkSummary && (
                <dl className={`text-xs leading-relaxed grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 ${muted}`}>
                  <dt>APK</dt>
                  <dd>
                    {activeApkSummary.version}, kod {activeApkSummary.versionCode}, {activeApkSummary.sourceLabel}
                  </dd>
                  <dt>APK özeti</dt>
                  <dd className="font-mono break-all">{activeApkSummary.sha256}</dd>
                  {activeApkSummary.otaSizeBytes > 0 && (
                    <>
                      <dt>Uygulama paketi</dt>
                      <dd className="font-mono break-all">
                        {formatApkSizeMB(activeApkSummary.otaSizeBytes)} {activeApkSummary.otaSha256}
                      </dd>
                    </>
                  )}
                </dl>
              )}
            </UpdateFold>
            <UpdateFold
              isLight={isLight}
              title="Hazır APK dosyası yayınla"
              hint="Başka yerde hazırlanmış imzalı APK’yı yükler ve tüm cihazlara gönderir"
            >
              {!canUploadToGcs && (
                <p className={`text-[13px] leading-relaxed ${muted}`}>
                  Bu sunucuda dosya deposu (Cloud Storage) bağlı değil, bu yüzden APK yüklenemez.
                </p>
              )}
              <div className="flex flex-wrap gap-2">
                <label
                  className={`min-h-[44px] px-4 rounded-xl border text-sm font-semibold inline-flex items-center gap-2 focus-within:ring-2 focus-within:ring-rose-600 ${
                    isLight ? 'bg-white border-slate-300 text-slate-800' : 'bg-slate-800/70 border-slate-700 text-slate-100'
                  } ${!canUploadToGcs || isBusyReleaseAction ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}`}
                >
                  <CloudUpload className="w-4 h-4" aria-hidden="true" />
                  <span>{uploadingCloudStorageApk ? 'Yükleniyor…' : 'APK dosyası seç'}</span>
                  <input
                    type="file"
                    accept=".apk,application/vnd.android.package-archive"
                    disabled={!canUploadToGcs || isBusyReleaseAction}
                    className="sr-only"
                    onChange={(e) => {
                      const selected = e.target.files?.[0];
                      e.target.value = '';
                      if (selected) void handleUploadAndPublishApk({ apkFile: selected });
                    }}
                  />
                </label>
                {canUploadToGcs && serverManifest?.apk?.available && (
                  <UpdateButton
                    isLight={isLight}
                    disabled={isBusyReleaseAction}
                    onClick={() => void handleUploadAndPublishApk({ useServerLocalApk: true })}
                  >
                    Sunucudaki APK’yı yayınla
                  </UpdateButton>
                )}
              </div>
            </UpdateFold>
          </div>
        </UpdateSection>
      )}
    </div>
  );
};
