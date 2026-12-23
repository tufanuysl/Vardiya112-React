import { GithubReleasePanel } from './GithubReleasePanel';
import { DesktopBuildPanel } from './DesktopBuildPanel';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  ChevronDown,
  CloudUpload,
  Download,
  Hammer,
  Loader2,
  MapPin,
  Monitor,
  Palette,
  RefreshCw,
  Send,
  ShieldCheck,
  Smartphone,
  Trash2,
} from 'lucide-react';
import { AppSettings, RegisteredDeviceDoc, ServerConnectedDeviceInfo } from '../types';
import { THEME_PRESETS, calculateSunTimes, isLightTheme } from '../themes';
import {
  DEFAULT_WEATHER_CITY,
  TURKISH_PROVINCES,
  findNearestProvinceByCoords,
} from '../utils/weather';
import { requestCurrentLocation } from '../utils/nativeBridge';
import { DeveloperFeedbackCard } from './DeveloperFeedbackCard';
import type { AppUpdateState } from '../hooks/useAppUpdate';
import {
  LOCAL_APP_VERSION,
  LOCAL_APP_VERSION_CODE,
  buildAndOptionallyPublishAndroidApk,
  downloadVerifiedApkToDevice,
  formatApkSizeMB,
  getEffectiveLocalAppVersion,
  uploadAndPublishAndroidApkRelease,
} from '../services/appUpdateService';
import {
  ANDROID_APPLICATION_ID,
  EXPECTED_APK_SIGNING_CERT_SHA256,
  isValidApkPatchableVersionName,
  normalizeSha256Hex,
  normalizeSigningCertSha256,
  parseVersionCodeFromVersion,
  suggestNextApkVersion,
} from '../utils/appUpdateManifest';
import { isCapacitorNative, isDesktopAdminOnlyMode } from '../services/platform/platformService';
import {
  fetchServerConnectedDevices,
  mergeRegisteredAndServerDevices,
  pushUpdateToRegisteredDevices,
  removeRegisteredDevice,
  subscribeAllRegisteredDevicesForSuperAdmin,
} from '../services/deviceRegistryService';

function formatRelativeSeenTr(ms?: number): string {
  if (!ms || ms <= 0) return 'Bilinmiyor';
  const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  if (diffSec < 60) return 'Az önce';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} dk önce`;
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return `${diffHour} sa önce`;
  const diffDay = Math.floor(diffHour / 24);
  return `${diffDay} gün önce`;
}

function getPlatformBadgeTr(platform: RegisteredDeviceDoc['platform']): string {
  if (platform === 'android') return 'Android APK';
  if (platform === 'ios') return 'iOS';
  if (platform === 'pwa') return 'PWA';
  return 'Web';
}

interface AdminAppSettingsSectionProps {
  settings: AppSettings;
  isLight: boolean;
  senderDefaultName?: string;
  unitName?: string;
  updatesOnly?: boolean;
  isSuperAdmin?: boolean;
  appUpdate?: AppUpdateState;
  onUpdateSettings?: (s: AppSettings) => void;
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
}

export const AdminAppSettingsSection: React.FC<AdminAppSettingsSectionProps> = ({
  settings,
  isLight,
  senderDefaultName = '',
  unitName = '',
  updatesOnly = false,
  isSuperAdmin = false,
  appUpdate,
  onUpdateSettings,
  onTriggerToast,
}) => {
  const [locatingSun, setLocatingSun] = useState(false);
  const [showAdvancedReleaseOptions, setShowAdvancedReleaseOptions] = useState(false);

  const initialSuggested = suggestNextApkVersion(LOCAL_APP_VERSION, Math.max(
    LOCAL_APP_VERSION_CODE,
    appUpdate?.cloudRelease?.versionCode || 0,
    appUpdate?.serverManifest?.versionCode || 0
  ));
  const [publishVersion, setPublishVersion] = useState(initialSuggested.version);
  const [confirmPublish, setConfirmPublish] = useState(false);
  const [versionTouchedByUser, setVersionTouchedByUser] = useState(false);
  const [publishTitle, setPublishTitle] = useState('');
  const [publishNotes, setPublishNotes] = useState(
    () => appUpdate?.cloudRelease?.releaseNotes || appUpdate?.serverManifest?.releaseNotes || ''
  );
  const [publishMinVersionCode, setPublishMinVersionCode] = useState<string>(() =>
    String(
      appUpdate?.cloudRelease?.minSupportedVersionCode ??
        appUpdate?.serverManifest?.minSupportedVersionCode ??
        0
    )
  );
  const [publishForce, setPublishForce] = useState(
    () => Boolean(appUpdate?.cloudRelease?.forceUpdate)
  );
  const [publishIosStoreUrl, setPublishIosStoreUrl] = useState<string>(
    () => appUpdate?.cloudRelease?.iosStoreUrl || appUpdate?.serverManifest?.iosStoreUrl || ''
  );
  const [lastUploadedApk, setLastUploadedApk] = useState<VerifiedApkSummary | null>(null);
  const [uploadingCloudStorageApk, setUploadingCloudStorageApk] = useState(false);
  const [downloadingAdminApk, setDownloadingAdminApk] = useState(false);
  const [downloadingAdminApkPercent, setDownloadingAdminApkPercent] = useState(0);
  const [buildingApkMode, setBuildingApkMode] = useState<'build' | 'build_and_publish' | null>(null);
  const [buildStepMessage, setBuildStepMessage] = useState('');
  const [buildStepProgress, setBuildStepProgress] = useState<number>(0);
  const [lastBuildNotice, setLastBuildNotice] = useState<{
    version: string;
    versionCode: number;
    sizeBytes: number;
    otaSizeBytes: number;
    sha256Short: string;
    apkPackageId: string;
    downloadUrl: string;
    published: boolean;
  } | null>(null);
  const [firestoreDevices, setFirestoreDevices] = useState<RegisteredDeviceDoc[]>([]);
  const [serverDevices, setServerDevices] = useState<ServerConnectedDeviceInfo[]>([]);
  const [refreshingDevices, setRefreshingDevices] = useState(false);
  const [pushingDeviceTarget, setPushingDeviceTarget] = useState<string | null>(null);

  const isNativeApkRuntime = Boolean(appUpdate?.isNativeApk) || isCapacitorNative();
  const canPublishReleases = Boolean(isSuperAdmin) && !isNativeApkRuntime;
  const canBuildLocalApk = appUpdate?.serverManifest?.capabilities?.canBuildLocalApk === true;
  const canUploadToGcs = Boolean(appUpdate?.serverManifest?.capabilities?.canUploadToGcs);
  const [githubBusy, setGithubBusy] = useState(false);
  const isBusyReleaseAction = githubBusy ||
    Boolean(buildingApkMode) || uploadingCloudStorageApk || downloadingAdminApk;

  const refreshServerDeviceList = useCallback(async () => {
    if (!isSuperAdmin || !updatesOnly) return;
    setRefreshingDevices(true);
    try {
      const list = await fetchServerConnectedDevices();
      setServerDevices(list);
    } finally {
      setRefreshingDevices(false);
    }
  }, [isSuperAdmin, updatesOnly]);

  useEffect(() => {
    if (!isSuperAdmin || !updatesOnly) return;
    const unsub = subscribeAllRegisteredDevicesForSuperAdmin((list) => {
      setFirestoreDevices(list);
    });
    void refreshServerDeviceList();
    return unsub;
  }, [isSuperAdmin, updatesOnly, refreshServerDeviceList]);

  const mergedDevices = useMemo(
    () => mergeRegisteredAndServerDevices(firestoreDevices, serverDevices),
    [firestoreDevices, serverDevices]
  );

  const onlineDevicesCount = useMemo(
    () => mergedDevices.filter((d) => d.online).length,
    [mergedDevices]
  );

  const latestPublishedVersionCode = Math.max(
    Number(appUpdate?.cloudRelease?.versionCode || 0),
    Number(appUpdate?.serverManifest?.versionCode || 0),
    appUpdate?.localVersionCode || LOCAL_APP_VERSION_CODE || 0
  );

  const handlePushUpdateToDevices = async (targetDeviceIds?: string[], silent = false) => {
    const releaseId =
      appUpdate?.cloudRelease?.releaseId ||
      appUpdate?.serverManifest?.releaseId ||
      `rel_${latestPublishedVersionCode}`;
    const version =
      appUpdate?.cloudRelease?.version ||
      appUpdate?.serverManifest?.version ||
      LOCAL_APP_VERSION;
    const versionCode = latestPublishedVersionCode;

    const targetKey = targetDeviceIds?.length === 1 ? targetDeviceIds[0] : 'ALL';
    setPushingDeviceTarget(targetKey);
    try {
      const result = await pushUpdateToRegisteredDevices({
        releaseId,
        version,
        versionCode,
        targetDeviceIds,
        firestoreDevices: mergedDevices,
      });
      await refreshServerDeviceList();
      if (!silent) {
        const totalTargeted = Math.max(result.firestoreUpdated, result.serverNotified);
        onTriggerToast(
          targetDeviceIds?.length === 1 ? 'Cihaza Güncelleme Gönderildi' : 'Tüm Cihazlara Gönderildi',
          totalTargeted > 0
            ? `${version} güncelleme bildirimi ${totalTargeted} kayıtlı cihaza iletildi.`
            : `${version} sunucu yayın sinyali gönderildi. Cihazlar uygulamayı açtığında otomatik güncellenecek.`
        );
      }
    } catch (err) {
      if (!silent) {
        onTriggerToast(
          'Gönderilemedi',
          err instanceof Error ? err.message : 'Cihazlara güncelleme sinyali gönderilemedi.'
        );
      }
    } finally {
      setPushingDeviceTarget(null);
    }
  };

  useEffect(() => {
    if (versionTouchedByUser) return;
    const cloudCode = Number(appUpdate?.cloudRelease?.versionCode || 0);
    const serverCode = Number(appUpdate?.serverManifest?.versionCode || 0);
    const highestCode = Math.max(cloudCode, serverCode, appUpdate?.localVersionCode || LOCAL_APP_VERSION_CODE || 0);
    if (highestCode > 0) {
      const baseVer =
        cloudCode >= serverCode
          ? appUpdate?.cloudRelease?.version || LOCAL_APP_VERSION
          : appUpdate?.serverManifest?.version || LOCAL_APP_VERSION;
      const next = suggestNextApkVersion(baseVer, highestCode);
      setPublishVersion(next.version);
    }
  }, [
    appUpdate?.cloudRelease?.version,
    appUpdate?.cloudRelease?.versionCode,
    appUpdate?.serverManifest?.version,
    appUpdate?.serverManifest?.versionCode,
    appUpdate?.localVersionCode,
    versionTouchedByUser,
  ]);

  const activeApkSummary: VerifiedApkSummary | null = (() => {
    if (lastUploadedApk) return lastUploadedApk;

    const cloud = appUpdate?.cloudRelease;
    const srvApk = appUpdate?.serverManifest?.apk;
    const srvOta = appUpdate?.serverManifest?.ota;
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
      };
    }

    if (srvApk?.available && srvSha && srvApk.sizeBytes > 0) {
      return {
        appId: appUpdate?.serverManifest?.appId || ANDROID_APPLICATION_ID,
        version: appUpdate?.serverManifest?.version || LOCAL_APP_VERSION,
        versionCode: Number(appUpdate?.serverManifest?.versionCode || LOCAL_APP_VERSION_CODE),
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
      };
    }

    return null;
  })();

  const handleVerifiedAdminApkDownload = async () => {
    if (downloadingAdminApk) return;
    if (!activeApkSummary || !activeApkSummary.sha256 || activeApkSummary.sizeBytes <= 0) {
      onTriggerToast(
        'APK Paketi Bulunamadı',
        'Önce “Yayınlamadan Derle” ile bir APK hazırlayın.'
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
        'APK Doğrulandı ve İndirildi',
        `Vardiya112-${activeApkSummary.version}.apk (${formatApkSizeMB(activeApkSummary.sizeBytes)}) SHA-256 doğrulamasından geçti.`
      );
    } catch (err) {
      onTriggerToast(
        'APK İndirilemedi',
        err instanceof Error ? err.message : 'APK dosyası indirilirken bir hata oluştu.'
      );
    } finally {
      setDownloadingAdminApk(false);
      setDownloadingAdminApkPercent(0);
    }
  };

  useEffect(() => {
    setConfirmPublish(false);
  }, [publishVersion, publishForce, publishNotes, publishTitle, publishMinVersionCode, publishIosStoreUrl, latestPublishedVersionCode, canBuildLocalApk, canPublishReleases]);

  const handleVersionInputChange = (rawVal: string) => {
    setVersionTouchedByUser(true);
    setPublishVersion(rawVal);
  };

  const handleBuildApkFlow = async (publishToDevices: boolean) => {
    if (!canPublishReleases || !canBuildLocalApk || isBusyReleaseAction || appUpdate?.isChecking) return;
    if (publishToDevices && !confirmPublish) return;
    setConfirmPublish(false);
    const cleanVer = publishVersion.trim();
    if (!isValidApkPatchableVersionName(cleanVer)) {
      onTriggerToast(
        'Geçersiz Sürüm Numarası',
        'Sürüm numarası 3 haneli olmalıdır (örnek: v3.9.6 veya v4.0.0).'
      );
      return;
    }

    const parsedCode = parseVersionCodeFromVersion(cleanVer);
    if (publishToDevices && parsedCode <= latestPublishedVersionCode) {
      onTriggerToast('Sürümü kontrol edin', 'Yayın için mevcut sürümden daha yüksek bir sürüm girin.');
      return;
    }

    setBuildingApkMode(publishToDevices ? 'build_and_publish' : 'build');
    setBuildStepProgress(8);
    setBuildStepMessage('1/4 Uygulamanın güncel hali (Canlı Paket + İmzalı APK) derleniyor...');
    try {
      const res = await buildAndOptionallyPublishAndroidApk({
        version: cleanVer,
        versionCode: parsedCode,
        releaseTitle: publishTitle.trim() || `${cleanVer} Güncellemesi`,
        releaseNotes: publishNotes.trim(),
        minSupportedVersionCode: Number.parseInt(publishMinVersionCode, 10) || 0,
        forceUpdate: publishForce,
        iosStoreUrl: publishIosStoreUrl.trim() || undefined,
        publishToDevices,
        onStep: (step, pct) => {
          if (step === 'building') {
            setBuildStepProgress(pct ?? 15);
            setBuildStepMessage('1/4 Uygulamanın güncel hali (Canlı Paket + İmzalı APK) derleniyor...');
          } else if (step === 'uploading_ota') {
            setBuildStepProgress(pct ?? 40);
            setBuildStepMessage(
              `2/4 Canlı uygulama paketi buluta yükleniyor${typeof pct === 'number' ? ` (%${pct})` : ''}...`
            );
          } else if (step === 'uploading_apk') {
            setBuildStepProgress(pct ?? 75);
            setBuildStepMessage(
              `3/4 İmzalı Android APK buluta yükleniyor${typeof pct === 'number' ? ` (%${pct})` : ''}...`
            );
          } else {
            setBuildStepProgress(100);
            setBuildStepMessage('4/4 Yeni sürüm kayıtlı tüm cihazlara yayınlanıyor...');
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
      });
      setLastBuildNotice({
        version: res.version,
        versionCode: res.versionCode,
        sizeBytes: res.sizeBytes,
        otaSizeBytes: res.otaSizeBytes || 0,
        sha256Short: res.sha256Short,
        apkPackageId: res.apkPackageId || '',
        downloadUrl: res.directDownloadUrl || res.downloadUrl,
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
      }

      await appUpdate?.checkForUpdates({ manual: false });
      void refreshServerDeviceList();
      onTriggerToast(
        res.publishedToDevices
          ? 'Güncel Sürüm Derlendi ve Tüm Cihazlara Yayınlandı'
          : 'Canlı Paket ve İmzalı APK Derlendi',
        res.publishedToDevices
          ? `${res.version} (Canlı Paket ${formatApkSizeMB(res.otaSizeBytes)} · APK ${formatApkSizeMB(res.sizeBytes)}) buluta yüklendi ve tüm cihazlara iletildi.`
          : `${res.version} (${formatApkSizeMB(res.sizeBytes)}) derlenip imzalandı. İndirebilirsiniz.`
      );
    } catch (err) {
      onTriggerToast(
        publishToDevices ? 'Güncelleme Yayınlanamadı' : 'Derleme Başarısız',
        err instanceof Error ? err.message : 'Uygulama derleme ve yayınlama işlemi başarısız oldu.'
      );
    } finally {
      setBuildingApkMode(null);
      setBuildStepMessage('');
      setBuildStepProgress(0);
    }
  };

  const handleRefreshReleaseStatus = async () => {
    if (!appUpdate || appUpdate.isChecking || isBusyReleaseAction) return;

    setConfirmPublish(false);
    const res = await appUpdate.checkForUpdates({ manual: true });
    if (res.error) {
      onTriggerToast('Yayın Durumu Alınamadı', res.error);
      return;
    }
    if (res.hasUpdate) {
      onTriggerToast('Yeni Güncelleme Bulundu', `${res.latestVersion} sürümü yayında.`);
    } else {
      onTriggerToast(
        'Yayın Durumu Güncel',
        `Aktif sürüm: ${res.latestVersion || appUpdate.localVersion}.`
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
        minSupportedVersionCode: Number.parseInt(publishMinVersionCode, 10) || 0,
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
      });

      await pushUpdateToRegisteredDevices({
        releaseId: res.releaseId,
        version: res.version,
        versionCode: res.versionCode,
        firestoreDevices: mergedDevices,
      }).catch(() => {});

      await appUpdate?.checkForUpdates({ manual: false });
      void refreshServerDeviceList();
      onTriggerToast(
        'APK Doğrulandı ve Yayınlandı',
        `${res.version} (${res.versionCode}) sunucuya bağlı tüm cihazlara gönderildi.`
      );
      setShowAdvancedReleaseOptions(false);
    } catch (err) {
      onTriggerToast(
        'APK Yüklenemedi',
        err instanceof Error ? err.message : 'APK doğrulaması veya yüklemesi başarısız.'
      );
    } finally {
      setUploadingCloudStorageApk(false);
    }
  };

  const sunTimes = calculateSunTimes(new Date(), settings.autoThemeLat, settings.autoThemeLng);

  const cardSurface = isLight
    ? 'bg-white border-slate-200 text-slate-900 shadow-xs'
    : 'bg-[#0F172A] border-slate-800 text-slate-100';
  const innerSurface = isLight
    ? 'bg-slate-50 border-slate-200/90'
    : 'bg-[#090D16] border-slate-800/90';
  const borderHairline = isLight ? 'border-slate-200/85' : 'border-slate-800/85';
  const mutedText = isLight ? 'text-slate-500' : 'text-slate-400';
  const inputSurface = isLight
    ? 'bg-white border-slate-300 text-slate-900 placeholder:text-slate-400 focus:border-rose-500'
    : 'bg-[#0F172A] border-slate-700 text-slate-100 placeholder:text-slate-500 focus:border-rose-500';

  const applySettings = (
    patch: Partial<AppSettings>,
    feedbackTitle?: string,
    feedbackMsg?: string
  ) => {
    if (!onUpdateSettings) return;
    onUpdateSettings({ ...settings, ...patch });
    if (feedbackTitle && feedbackMsg) {
      onTriggerToast(feedbackTitle, feedbackMsg);
    }
  };

  const renderCompactThemeTile = (
    tp: (typeof THEME_PRESETS)[number],
    selected: boolean,
    onSelect: () => void
  ) => (
    <button
      key={tp.id}
      type="button"
      onClick={onSelect}
      className={`group relative min-h-[48px] px-3 rounded-xl border flex items-center gap-2.5 text-left transition-colors cursor-pointer ${
        selected
          ? isLight
            ? 'bg-rose-50 border-rose-400 text-slate-950'
            : 'bg-rose-500/15 border-rose-500/60 text-white'
          : isLight
          ? 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-800'
          : 'bg-[#090D16] hover:bg-slate-900 border-slate-800 text-slate-200'
      }`}
    >
      <span
        className="w-7 h-7 rounded-lg shrink-0 border border-black/15 relative overflow-hidden flex items-end justify-end p-0.5"
        style={{ backgroundColor: tp.bgPrimary }}
      >
        <span
          className="w-3 h-3 rounded-full border border-white/50"
          style={{ backgroundColor: tp.accentHex }}
        />
      </span>
      <span className="text-xs font-semibold truncate flex-1">{tp.name}</span>
      {selected && (
        <span className="w-5 h-5 rounded-full bg-rose-600 text-white flex items-center justify-center shrink-0">
          <Check className="w-3 h-3 stroke-[2.75]" />
        </span>
      )}
    </button>
  );

  const publishedRelease = appUpdate?.cloudRelease;
  const serverManifest = appUpdate?.serverManifest;

  return (
    <div className="max-w-5xl space-y-3 sm:space-y-5 animate-fade-in">
      {!updatesOnly && <>
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h2 className="font-display text-base sm:text-2xl font-bold tracking-tight leading-tight">
            Uygulama Ayarları
          </h2>
          <p className={`hidden sm:block text-sm mt-1 ${mutedText}`}>
            Görünüm teması, konum ili ve geliştirici geri bildirimi.
          </p>
        </div>
        <span
          className={`px-2 sm:px-2.5 py-1 rounded-lg border text-[11px] sm:text-xs font-mono tabular-nums shrink-0 ${
            isLight
              ? 'bg-white border-slate-200 text-slate-600'
              : 'bg-[#0F172A] border-slate-800 text-slate-300'
          }`}
        >
          Vardiya 112 · {appUpdate?.localVersion || getEffectiveLocalAppVersion()}
        </span>
      </div>

      {/* 1 & 2. THEME + LOCATION (Balanced 2-column desktop row) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* 1. COMPACT THEME & APPEARANCE */}
        <section className={`lg:col-span-7 p-4 sm:p-5 rounded-2xl border space-y-4 ${cardSurface}`}>
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-2">
              <Palette className="w-4 h-4 text-rose-500 shrink-0" />
              <h3 className="font-display text-sm sm:text-base font-bold">Tema</h3>
            </div>

            <div
              className={`inline-grid grid-cols-2 p-1 rounded-xl border shrink-0 gap-1 ${
                isLight ? 'bg-slate-100 border-slate-200' : 'bg-[#090D16] border-slate-800'
              }`}
            >
              <button
                type="button"
                onClick={() =>
                  applySettings({ autoThemeEnabled: false }, 'Tema Modu', 'Manuel tema seçimi aktif.')
                }
                className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  !settings.autoThemeEnabled
                    ? 'bg-rose-600 text-white'
                    : isLight
                    ? 'text-slate-600 hover:text-slate-900'
                    : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                Manuel
              </button>
              <button
                type="button"
                onClick={() => {
                  const currentIsLight = isLightTheme(settings.theme);
                  applySettings(
                    {
                      autoThemeEnabled: true,
                      autoThemeDay:
                        settings.autoThemeDay || (currentIsLight ? settings.theme : 'light'),
                      autoThemeNight:
                        settings.autoThemeNight || (!currentIsLight ? settings.theme : 'dark'),
                    },
                    'Otomatik Tema',
                    'Gün ışığına göre otomatik geçiş açıldı.'
                  );
                }}
                className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  settings.autoThemeEnabled
                    ? 'bg-rose-600 text-white'
                    : isLight
                    ? 'text-slate-600 hover:text-slate-900'
                    : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                Gün Işığı
              </button>
            </div>
          </div>

          {!settings.autoThemeEnabled ? (
            <div className="grid grid-cols-2 gap-2.5">
              {THEME_PRESETS.map((tp) =>
                renderCompactThemeTile(tp, (settings.theme || 'dark') === tp.id, () =>
                  applySettings(
                    { theme: tp.id, autoThemeEnabled: false },
                    'Tema Güncellendi',
                    `${tp.name} uygulandı.`
                  )
                )
              )}
            </div>
          ) : (
            <div className="space-y-2.5">
              <div
                className={`px-3.5 py-3 rounded-xl border flex items-center justify-between gap-3 flex-wrap ${innerSurface}`}
              >
                <div className="text-xs flex items-center gap-2 flex-wrap">
                  <span className="font-semibold">
                    {sunTimes.isDaytime ? 'Gündüz Açık aktif' : 'Gece Uzay aktif'}
                  </span>
                  <span aria-hidden="true" className={mutedText}>
                    ·
                  </span>
                  <span className={`font-mono tabular-nums ${mutedText}`}>
                    Doğuş {sunTimes.sunriseText} / Batış {sunTimes.sunsetText}
                  </span>
                </div>
                <button
                  type="button"
                  disabled={locatingSun}
                  onClick={async () => {
                    setLocatingSun(true);
                    try {
                      const coords = await requestCurrentLocation(15000, false);
                      const nearest = findNearestProvinceByCoords(coords.lat, coords.lng);
                      applySettings(
                        {
                          autoThemeLat: coords.lat,
                          autoThemeLng: coords.lng,
                          weatherCity: nearest.name,
                        },
                        'Konum Güncellendi',
                        `${nearest.name} (GPS) güneş saatleri kullanılıyor.`
                      );
                    } catch (err) {
                      onTriggerToast(
                        'GPS Konum Alınamadı',
                        err instanceof Error ? err.message : 'Cihaz konum iznini kontrol edin.'
                      );
                    } finally {
                      setLocatingSun(false);
                    }
                  }}
                  className={`min-h-[38px] px-3 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                    isLight
                      ? 'bg-white hover:bg-slate-100 border-slate-300 text-slate-700'
                      : 'bg-[#0F172A] hover:bg-slate-800 border-slate-700 text-slate-200'
                  }`}
                >
                  <MapPin className="w-3.5 h-3.5 text-rose-500" />
                  <span>{locatingSun ? 'Alınıyor...' : 'GPS'}</span>
                </button>
              </div>
              <div className={`text-[11px] px-0.5 ${mutedText}`}>
                Gündüz saatlerinde Gündüz Açık, gece saatlerinde Gece Uzay otomatik uygulanır.
              </div>
            </div>
          )}
        </section>

        {/* 2. LOCATION CARD */}
        <section className={`lg:col-span-5 p-4 sm:p-5 rounded-2xl border space-y-3.5 ${cardSurface}`}>
          <div className="flex items-center gap-2 min-w-0">
            <MapPin className="w-4 h-4 text-rose-500 shrink-0" />
            <div className="min-w-0">
              <h3 className="font-display text-sm sm:text-base font-bold">Bulunulan İl</h3>
              <p className={`text-xs mt-0.5 ${mutedText}`}>
                Kurum konumu ve gün ışığı hesabı
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <select
              value={settings.weatherCity || DEFAULT_WEATHER_CITY}
              onChange={(e) =>
                applySettings(
                  { weatherCity: e.target.value },
                  'İl Güncellendi',
                  `${e.target.value} seçildi.`
                )
              }
              aria-label="Bulunulan İl"
              className={`flex-1 min-h-[44px] sm:min-h-[40px] px-3 rounded-xl border text-xs sm:text-sm font-medium outline-none transition-colors ${inputSurface}`}
            >
              {TURKISH_PROVINCES.map((prov) => (
                <option key={prov.plate} value={prov.name}>
                  {prov.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={locatingSun}
              onClick={async () => {
                setLocatingSun(true);
                try {
                  const coords = await requestCurrentLocation(15000, false);
                  const nearest = findNearestProvinceByCoords(coords.lat, coords.lng);
                  applySettings(
                    {
                      weatherCity: nearest.name,
                      autoThemeLat: coords.lat,
                      autoThemeLng: coords.lng,
                    },
                    'GPS Konum Bulundu',
                    `${nearest.name} seçildi.`
                  );
                } catch (err) {
                  onTriggerToast(
                    'GPS Konum İzni Gerekli',
                    err instanceof Error ? err.message : 'GPS konumu alınamadı.'
                  );
                } finally {
                  setLocatingSun(false);
                }
              }}
              className={`min-h-[44px] sm:min-h-[40px] px-3.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer shrink-0 ${
                isLight
                  ? 'bg-slate-50 hover:bg-slate-100 border-slate-300 text-slate-700'
                  : 'bg-[#090D16] hover:bg-slate-800 border-slate-700 text-slate-200'
              }`}
            >
              <MapPin className="w-3.5 h-3.5 text-rose-500" />
              <span>{locatingSun ? '...' : 'GPS'}</span>
            </button>
          </div>

          <div className={`px-3 py-2.5 rounded-xl border text-xs font-mono tabular-nums ${innerSurface} ${mutedText}`}>
            Doğuş {sunTimes.sunriseText} · Batış {sunTimes.sunsetText}
          </div>
        </section>
      </div>

      </>}
      {/* 3. UYGULAMA GÜNCELLEMELERİ — SADELEŞTİRİLMİŞ TEK TIKLA APK OLUŞTUR & YAYINLA (Ana Yönetici only) */}
      {updatesOnly && isSuperAdmin && appUpdate && (
        <section className={`p-3.5 sm:p-5 rounded-2xl border space-y-3 ${cardSurface}`}>
          <h2 className="text-xl font-bold">Güncelleme Merkezi</h2>
          <p className="text-sm opacity-80">GitHub, main dalındaki değişikliklerden paket hazırlar. Dağıtım yalnızca yayın onayınızla başlar.</p>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {[
              ['Kurulu sürüm', appUpdate.localVersion],
              ['Yayındaki sürüm', appUpdate.cloudRelease?.version || '—'],
              ['Çevrimiçi cihaz', onlineDevicesCount],
              ['Güncel cihaz', latestPublishedVersionCode && mergedDevices.length
                ? mergedDevices.filter(d => d.versionCode >= latestPublishedVersionCode).length + ' / ' + mergedDevices.length : '—'],
            ].map(([label, value]) => <div key={label} className={`p-3 border rounded-xl ${innerSurface}`}>
              <p className="text-xs opacity-75">{label}</p><strong className="text-lg">{value}</strong>
            </div>)}
          </div>
          {canPublishReleases && (
            <GithubReleasePanel
              currentCode={Math.max(latestPublishedVersionCode,appUpdate.localVersionCode)}
              publishedBuild={appUpdate.cloudRelease?.buildId}
              devices={mergedDevices}
              disabled={Boolean(buildingApkMode) || uploadingCloudStorageApk || downloadingAdminApk || appUpdate.isChecking}
              working={githubBusy}
              setWorking={setGithubBusy}
            />
          )}
          {!canPublishReleases && <p className="text-xs">Yayınlamak için web veya masaüstü panelini açın.</p>}
          <div className="text-xs leading-6">
            <p><strong>Web ve Android</strong> · Uyumlu cihazlarda uygulama içi paket. Yeni cihaz izinleri için imzalı APK gerekir.</p>
            <p><strong>Windows ve Linux</strong> · Uyumlu sürümlerde uygulama içi paket. Kurulum dosyaları için <a className="underline" href="https://github.com/tufanuysl/Vardiya112-React/actions/workflows/desktop-release.yml" target="_blank" rel="noreferrer">masaüstü derlemeleri</a>.</p>
            <p><strong>iOS</strong> · Planlandı. Henüz dağıtım yapılmıyor.</p>
          </div>
          <details className="space-y-3">
          <summary className="cursor-pointer font-semibold text-sm">APK ve gelişmiş yayın araçları</summary>
          {/* Header + Primary Action */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0" />
                <h3 className="font-display text-sm sm:text-base font-bold">
                  Uygulama Güncellemeleri
                </h3>
                <span
                  className={`px-2 py-0.5 rounded-md border font-mono tabular-nums text-[11px] font-semibold ${
                    appUpdate.updateAvailable
                      ? isLight
                        ? 'bg-amber-50 border-amber-200 text-amber-800'
                        : 'bg-amber-500/15 border-amber-500/35 text-amber-300'
                      : isLight
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                      : 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300'
                  }`}
                >
                  {publishedRelease?.version || serverManifest?.version || appUpdate.localVersion}
                  {activeApkSummary?.sizeBytes ? ` · ${formatApkSizeMB(activeApkSummary.sizeBytes)}` : ''}
                </span>
              </div>
              <p className={`text-[11px] sm:text-xs mt-0.5 ${mutedText}`}>
                {canPublishReleases && canBuildLocalApk
                  ? 'Yenileme yalnızca sürümü kontrol eder. Paketi test etmek için yayınlamadan derleyin.'
                  : 'Sunucuya bağlı cihazlara gönderilen aktif sürüm ve indirilebilir paket durumunu kontrol edin.'}
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0 flex-wrap">
              {appUpdate.updateAvailable && (
                <button
                  type="button"
                  disabled={appUpdate.isApplying || appUpdate.isDownloadingApk}
                  onClick={() => void appUpdate.applyUpdate()}
                  className="min-h-[40px] px-3 rounded-xl bg-amber-600 hover:bg-amber-500 disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  {appUpdate.isApplying ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Download className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {appUpdate.isApplying
                      ? `%${appUpdate.progressPercent}`
                      : 'Bu Cihazı Güncelle'}
                  </span>
                </button>
              )}

              {!isDesktopAdminOnlyMode() && (
                <button
                  type="button"
                  disabled={downloadingAdminApk || isBusyReleaseAction || !activeApkSummary}
                  onClick={() => void handleVerifiedAdminApkDownload()}
                  className={`min-h-[40px] px-3 rounded-xl border text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer shrink-0 disabled:opacity-55 ${
                    isLight
                      ? 'bg-slate-50 hover:bg-slate-100 border-slate-300 text-slate-800'
                      : 'bg-[#090D16] hover:bg-slate-800 border-slate-700 text-slate-100'
                  }`}
                  title="SHA-256 doğrulamalı imzalı APK dosyasını indir"
                >
                  {downloadingAdminApk ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-500 shrink-0" />
                  ) : (
                    <Download className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                  )}
                  <span>
                    {downloadingAdminApk ? `İndiriliyor (%${downloadingAdminApkPercent})` : 'APK İndir'}
                  </span>
                </button>
              )}

              <button
                type="button"
                disabled={appUpdate.isChecking || isBusyReleaseAction}
                onClick={() => void handleRefreshReleaseStatus()}
                className={`flex-1 sm:flex-initial min-h-[40px] px-3.5 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap ${
                  isLight
                    ? 'bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-800'
                    : 'bg-[#090D16] hover:bg-slate-800 border border-slate-700 text-slate-200'
                }`}
              >
                {appUpdate.isChecking ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                ) : (
                  <RefreshCw className="w-3.5 h-3.5 shrink-0" />
                )}
                <span>
                  {appUpdate.isChecking
                    ? 'Yenileniyor...'
                    : 'Yayın Durumunu Yenile'}
                </span>
              </button>
            </div>
          </div>

          {/* Live Build + Cloud Upload Progress Banner */}
          {buildStepMessage && (
            <div
              role="status"
              aria-live="polite"
              className={`px-3 py-2.5 rounded-xl border text-xs space-y-2 ${
                isLight
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : 'bg-emerald-950/30 border-emerald-500/35 text-emerald-200'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <Loader2 className="w-4 h-4 animate-spin shrink-0 text-emerald-500" />
                  <span className="truncate">{buildStepMessage}</span>
                </div>
                {buildStepProgress > 0 && (
                  <span className="font-mono tabular-nums font-bold shrink-0">
                    %{Math.min(100, Math.round(buildStepProgress))}
                  </span>
                )}
              </div>
              <div
                className={`h-1.5 w-full rounded-full overflow-hidden ${
                  isLight ? 'bg-emerald-200/70' : 'bg-slate-800'
                }`}
              >
                <div
                  className="h-full bg-emerald-500 transition-all duration-200"
                  style={{ width: `${Math.max(8, Math.min(100, buildStepProgress))}%` }}
                />
              </div>
            </div>
          )}

          {lastBuildNotice && !buildStepMessage && (
            <div
              className={`px-3 py-2 rounded-xl border text-xs flex items-center justify-between gap-2 flex-wrap ${
                isLight
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : 'bg-emerald-950/30 border-emerald-500/35 text-emerald-200'
              }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-500" />
                <span className="font-semibold truncate">
                  {lastBuildNotice.version} (
                  {lastBuildNotice.otaSizeBytes > 0
                    ? `Canlı Paket ${formatApkSizeMB(lastBuildNotice.otaSizeBytes)} · `
                    : ''}
                  APK {formatApkSizeMB(lastBuildNotice.sizeBytes)}) —{' '}
                  {lastBuildNotice.published
                    ? 'buluta yüklendi ve tüm cihazlara yayınlandı.'
                    : 'derlenip imzalandı.'}
                </span>
              </div>
              {!isDesktopAdminOnlyMode() && (
                <button
                  type="button"
                  disabled={downloadingAdminApk}
                  onClick={() => void handleVerifiedAdminApkDownload()}
                  className="text-[11px] font-bold underline shrink-0 cursor-pointer"
                >
                  APK İndir
                </button>
              )}
            </div>
          )}

          {canPublishReleases && (
            <DesktopBuildPanel
              mode="card"
              isLight={isLight}
              onTriggerToast={onTriggerToast}
              onLiveUpdatePublished={() => {
                void appUpdate?.checkForUpdates({ manual: false });
                void refreshServerDeviceList();
              }}
            />
          )}

          {/* Compact Optional Version & Release Note Row */}
          {canPublishReleases && (
            <div className={`p-3 rounded-xl border space-y-2.5 ${innerSurface}`}>
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                <div className="sm:col-span-3">
                  <label
                    htmlFor="apk-release-version-input"
                    className={`block text-[10.5px] font-semibold mb-1 ${mutedText}`}
                  >
                    APK sürümü
                  </label>
                  <input
                    id="apk-release-version-input"
                    type="text"
                    value={publishVersion}
                    onChange={(e) => handleVersionInputChange(e.target.value)}
                    disabled={isBusyReleaseAction}
                    maxLength={12}
                    placeholder="v3.9.6"
                    className={`w-full min-h-[38px] px-2.5 rounded-lg border text-xs font-mono font-bold outline-none transition-colors ${inputSurface}`}
                  />
                </div>

                <div className="sm:col-span-9">
                  <label
                    htmlFor="apk-release-notes-input"
                    className={`block text-[10.5px] font-semibold mb-1 ${mutedText}`}
                  >
                    Güncelleme Notu (isteğe bağlı)
                  </label>
                  <input
                    id="apk-release-notes-input"
                    type="text"
                    value={publishNotes}
                    onChange={(e) => setPublishNotes(e.target.value)}
                    disabled={isBusyReleaseAction}
                    maxLength={800}
                    placeholder="Cihazlardaki bildirimde görünecek kısa not..."
                    className={`w-full min-h-[38px] px-2.5 rounded-lg border text-xs outline-none transition-colors ${inputSurface}`}
                  />
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 flex-wrap">
                <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={publishForce}
                    onChange={(e) => setPublishForce(e.target.checked)}
                    disabled={isBusyReleaseAction}
                    className="w-4 h-4 rounded border-slate-400 accent-rose-600"
                  />
                  <span>Zorunlu güncelleme</span>
                </label>

                <button
                  type="button"
                  onClick={() => setShowAdvancedReleaseOptions((v) => !v)}
                  className={`inline-flex items-center gap-1 text-[11px] font-semibold cursor-pointer ${mutedText} hover:text-rose-500`}
                >
                  <span>Gelişmiş</span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 transition-transform ${
                      showAdvancedReleaseOptions ? 'rotate-180' : ''
                    }`}
                  />
                </button>
              </div>

              {canBuildLocalApk && (
                <div className="space-y-2">
                  {confirmPublish && (
                    <p role="alert" className="text-xs font-semibold leading-relaxed">
                      {publishVersion} sürümü tüm cihazlara {publishForce ? 'zorunlu' : 'isteğe bağlı'} güncelleme olarak gönderilecek. Onaylıyor musunuz?
                    </p>
                  )}
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={isBusyReleaseAction || appUpdate.isChecking}
                      onClick={() => confirmPublish ? setConfirmPublish(false) : void handleBuildApkFlow(false)}
                      className={`min-h-11 flex-1 px-3 rounded-xl border text-xs font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-50 ${borderHairline}`}
                    >
                      {!confirmPublish && <Hammer className="w-4 h-4" />}
                      {confirmPublish ? 'Vazgeç' : buildingApkMode === 'build' ? 'Derleniyor…' : 'Yayınlamadan Derle'}
                    </button>
                    <button
                      type="button"
                      disabled={isBusyReleaseAction || appUpdate.isChecking}
                      onClick={() => confirmPublish ? void handleBuildApkFlow(true) : setConfirmPublish(true)}
                      className="min-h-11 flex-1 px-3 rounded-xl bg-rose-700 text-white text-xs font-semibold disabled:opacity-50"
                    >
                      {buildingApkMode === 'build_and_publish' ? 'Yayınlanıyor…' : confirmPublish ? 'Yayını Onayla' : 'Derle ve Yayınla'}
                    </button>
                  </div>
                </div>
              )}

              {/* Collapsed Advanced Options & Technical Details */}
              {showAdvancedReleaseOptions && (
                <div className={`pt-2.5 border-t space-y-3 ${borderHairline}`}>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <div>
                      <label className={`block text-[10.5px] font-semibold mb-1 ${mutedText}`}>
                        Yayın Başlığı
                      </label>
                      <input
                        type="text"
                        value={publishTitle}
                        onChange={(e) => setPublishTitle(e.target.value)}
                        disabled={isBusyReleaseAction}
                        maxLength={140}
                        placeholder="v3.9.6 Güncellemesi"
                        className={`w-full min-h-[38px] px-2.5 rounded-lg border text-xs outline-none transition-colors ${inputSurface}`}
                      />
                    </div>
                    <div>
                      <label className={`block text-[10.5px] font-semibold mb-1 ${mutedText}`}>
                        Min. Desteklenen Kod
                      </label>
                      <input
                        type="number"
                        value={publishMinVersionCode}
                        onChange={(e) => setPublishMinVersionCode(e.target.value)}
                        min={0}
                        placeholder="0"
                        className={`w-full min-h-[38px] px-2.5 rounded-lg border text-xs font-mono outline-none transition-colors ${inputSurface}`}
                      />
                    </div>
                    <div>
                      <label className={`block text-[10.5px] font-semibold mb-1 ${mutedText}`}>
                        iOS App Store URL
                      </label>
                      <input
                        type="url"
                        value={publishIosStoreUrl}
                        onChange={(e) => setPublishIosStoreUrl(e.target.value)}
                        maxLength={300}
                        placeholder="https://apps.apple.com/..."
                        className={`w-full min-h-[38px] px-2.5 rounded-lg border text-xs font-mono outline-none transition-colors ${inputSurface}`}
                      />
                    </div>
                  </div>

                  {activeApkSummary && (
                    <div className={`text-[11px] font-mono tabular-nums flex flex-wrap items-center gap-x-3 gap-y-1 ${mutedText}`}>
                      <span>{activeApkSummary.appId}</span>
                      <span>vc{activeApkSummary.versionCode}</span>
                      <span title={activeApkSummary.sha256}>
                        APK SHA: {activeApkSummary.sha256.slice(0, 10)}...
                      </span>
                      {activeApkSummary.otaSizeBytes > 0 && (
                        <span title={activeApkSummary.otaSha256}>
                          OTA: {formatApkSizeMB(activeApkSummary.otaSizeBytes)}
                          {activeApkSummary.otaSha256
                            ? ` (${activeApkSummary.otaSha256.slice(0, 8)})`
                            : ''}
                        </span>
                      )}
                      <span className="text-emerald-500 font-sans font-semibold">
                        {activeApkSummary.sourceLabel}
                      </span>
                    </div>
                  )}

                  <div className="flex items-center gap-2 flex-wrap">
                    <label
                      className={`min-h-[36px] px-3 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                        isLight
                          ? 'bg-white hover:bg-slate-100 border-slate-300 text-slate-800'
                          : 'bg-[#0F172A] hover:bg-slate-800 border-slate-700 text-slate-200'
                      }`}
                    >
                      {uploadingCloudStorageApk ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <CloudUpload className="w-3.5 h-3.5 text-emerald-500" />
                      )}
                      <span>{uploadingCloudStorageApk ? 'Yükleniyor...' : 'Harici APK Yükle ve Yayınla'}</span>
                      <input
                        type="file"
                        accept=".apk,application/vnd.android.package-archive"
                        disabled={isBusyReleaseAction}
                        className="hidden"
                        onChange={(e) => {
                          const selected = e.target.files?.[0];
                          e.target.value = '';
                          if (selected) {
                            void handleUploadAndPublishApk({ apkFile: selected });
                          }
                        }}
                      />
                    </label>

                    {canUploadToGcs && serverManifest?.apk?.available && (
                      <button
                        type="button"
                        disabled={isBusyReleaseAction}
                        onClick={() =>
                          void handleUploadAndPublishApk({ useServerLocalApk: true })
                        }
                        className={`min-h-[36px] px-3 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-60 ${
                          isLight
                            ? 'bg-white hover:bg-slate-100 border-emerald-300 text-emerald-800'
                            : 'bg-[#0F172A] hover:bg-slate-800 border-emerald-500/40 text-emerald-300'
                        }`}
                      >
                        <CloudUpload className="w-3.5 h-3.5" />
                        <span>Sunucudaki APK’yı Yayınla</span>
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          </details>
          {/* Kayıtlı ve Sunucuya Bağlı Cihazlar Listesi */}
          <div className={`p-3 rounded-xl border space-y-2.5 ${innerSurface}`}>
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2 min-w-0">
                <Smartphone className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                <span className="text-xs font-bold">Kayıtlı Cihazlar</span>
                <span
                  className={`px-1.5 py-0.5 rounded-md border text-[10.5px] font-mono tabular-nums font-semibold ${
                    isLight
                      ? 'bg-white border-slate-200 text-slate-700'
                      : 'bg-[#0F172A] border-slate-700 text-slate-300'
                  }`}
                >
                  {onlineDevicesCount}/{mergedDevices.length} aktif
                </span>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  disabled={refreshingDevices}
                  onClick={() => void refreshServerDeviceList()}
                  className={`min-h-[32px] px-2 rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer disabled:opacity-60 ${
                    isLight
                      ? 'bg-white hover:bg-slate-100 border-slate-300 text-slate-700'
                      : 'bg-[#0F172A] hover:bg-slate-800 border-slate-700 text-slate-200'
                  }`}
                  title="Cihaz listesini yenile"
                >
                  <RefreshCw className={`w-3 h-3 ${refreshingDevices ? 'animate-spin' : ''}`} />
                  <span className="hidden sm:inline">Yenile</span>
                </button>

                <button
                  type="button"
                  disabled={
                    Boolean(pushingDeviceTarget) || isBusyReleaseAction || mergedDevices.length === 0
                  }
                  onClick={() => void handlePushUpdateToDevices(undefined)}
                  className="min-h-[32px] px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-[11px] font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap"
                >
                  {pushingDeviceTarget === 'ALL' ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : (
                    <Send className="w-3 h-3" />
                  )}
                  <span>Tümüne Gönder</span>
                </button>
              </div>
            </div>

            {mergedDevices.length === 0 ? (
              <p className={`text-[11px] ${mutedText}`}>
                Giriş yapılan telefon ve tarayıcı cihazları burada otomatik görünür. Telefonunuzdaki
                uygulamayı açıp oturum açtığınızda cihaz listede yer alacaktır.
              </p>
            ) : (
              <div className="space-y-1.5 max-h-56 overflow-y-auto pr-0.5">
                {mergedDevices.map((dev) => {
                  const isCurrentDevice = Boolean(
                    appUpdate.currentDeviceId && dev.deviceId === appUpdate.currentDeviceId
                  );
                  const isUpToDate =
                    dev.versionCode >= latestPublishedVersionCode && latestPublishedVersionCode > 0;
                  const isPushingThis = pushingDeviceTarget === dev.deviceId;
                  const isMobilePlatform = dev.platform === 'android' || dev.platform === 'ios';

                  return (
                    <div
                      key={dev.deviceId}
                      className={`px-2.5 py-2 rounded-lg border flex items-center justify-between gap-2 ${
                        isLight
                          ? 'bg-white border-slate-200/90'
                          : 'bg-[#0F172A] border-slate-800/90'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0 flex-1">
                        <span
                          className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 relative ${
                            isLight ? 'bg-slate-100 text-slate-700' : 'bg-slate-800/90 text-slate-200'
                          }`}
                        >
                          {isMobilePlatform ? (
                            <Smartphone className="w-3.5 h-3.5" />
                          ) : (
                            <Monitor className="w-3.5 h-3.5" />
                          )}
                          <span
                            className={`w-2 h-2 rounded-full absolute -top-0.5 -right-0.5 border ${
                              isLight ? 'border-white' : 'border-[#0F172A]'
                            } ${dev.online ? 'bg-emerald-500' : 'bg-slate-400'}`}
                          />
                        </span>

                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-xs font-semibold truncate max-w-[140px] sm:max-w-[200px]">
                              {dev.userLabel || 'Kullanıcı'}
                            </span>
                            {isCurrentDevice && (
                              <span className="text-[10px] font-semibold text-rose-500 shrink-0">
                                (Bu Cihaz)
                              </span>
                            )}
                            <span
                              className={`text-[10px] font-mono px-1.5 py-0.2 rounded border shrink-0 ${
                                isUpToDate
                                  ? isLight
                                    ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                                    : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                                  : isLight
                                  ? 'bg-amber-50 border-amber-200 text-amber-800'
                                  : 'bg-amber-500/15 border-amber-500/35 text-amber-300'
                              }`}
                            >
                              {dev.appVersion}
                            </span>
                          </div>
                          <div className={`text-[10.5px] truncate ${mutedText}`}>
                            {dev.deviceModel || getPlatformBadgeTr(dev.platform)} ·{' '}
                            {dev.online ? 'Çevrimiçi' : formatRelativeSeenTr(dev.lastSeenAtMs)} ·{' '}
                            {isUpToDate ? 'Güncel' : 'Güncelleme bekliyor'}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          disabled={Boolean(pushingDeviceTarget) || isBusyReleaseAction}
                          onClick={() => void handlePushUpdateToDevices([dev.deviceId])}
                          className={`min-h-[30px] px-2 rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer disabled:opacity-50 ${
                            isLight
                              ? 'bg-slate-50 hover:bg-emerald-50 border-slate-300 hover:border-emerald-300 text-slate-800 hover:text-emerald-700'
                              : 'bg-[#090D16] hover:bg-emerald-500/15 border-slate-700 hover:border-emerald-500/40 text-slate-200 hover:text-emerald-300'
                          }`}
                          title="Bu cihaza güncel sürümü gönder"
                        >
                          {isPushingThis ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : (
                            <Send className="w-3 h-3" />
                          )}
                          <span>Gönder</span>
                        </button>

                        {!isCurrentDevice && (dev.source === 'firestore' || dev.source === 'both') && (
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await removeRegisteredDevice(dev.deviceId);
                                onTriggerToast('Cihaz Kaldırıldı', `${dev.userLabel} cihaz kaydı silindi.`);
                              } catch {
                                onTriggerToast('Silinemedi', 'Cihaz kaydı kaldırılamadı.');
                              }
                            }}
                            className={`min-h-[30px] w-[30px] rounded-lg border inline-flex items-center justify-center transition-colors cursor-pointer ${
                              isLight
                                ? 'bg-white hover:bg-rose-50 border-slate-200 text-slate-400 hover:text-rose-600'
                                : 'bg-[#090D16] hover:bg-rose-500/15 border-slate-800 text-slate-500 hover:text-rose-400'
                            }`}
                            title="Cihaz kaydını listeden kaldır"
                            aria-label="Cihaz kaydını kaldır"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      )}

      {/* 4. EMAIL-ONLY DEVELOPER FEEDBACK (NO IN-APP INBOX) */}
      {!updatesOnly && <DeveloperFeedbackCard
        isLight={isLight}
        appRole="admin"
        senderDefaultName={senderDefaultName}
        unitName={unitName}
        compact
        onTriggerToast={onTriggerToast}
      />}
    </div>
  );
};
