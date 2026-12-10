import React, { useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  ChevronDown,
  CloudUpload,
  Download,
  Hammer,
  Loader2,
  MapPin,
  Palette,
  RefreshCw,
  Rocket,
  Send,
  ShieldCheck,
} from 'lucide-react';
import { AppSettings } from '../types';
import { THEME_PRESETS, calculateSunTimes, isLightTheme } from '../themes';
import {
  DEFAULT_WEATHER_CITY,
  TURKISH_PROVINCES,
  findNearestProvinceByCoords,
} from '../utils/weather';
import { requestCurrentLocation } from '../utils/nativeBridge';
import { APP_VERSION_LABEL } from './DeveloperInfoModal';
import { DeveloperFeedbackCard } from './DeveloperFeedbackCard';
import type { AppUpdateState } from '../hooks/useAppUpdate';
import {
  LOCAL_APP_BUILD_ID,
  LOCAL_APP_VERSION,
  LOCAL_APP_VERSION_CODE,
  buildAndOptionallyPublishAndroidApk,
  formatApkSizeMB,
  publishCloudAppRelease,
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
import { isCapacitorNative } from '../services/platform/platformService';
import { API_ENDPOINTS } from '../config/appConfig';

interface AdminAppSettingsSectionProps {
  settings: AppSettings;
  isLight: boolean;
  senderDefaultName?: string;
  unitName?: string;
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
  downloadUrl: string;
  sourceLabel: string;
}

export const AdminAppSettingsSection: React.FC<AdminAppSettingsSectionProps> = ({
  settings,
  isLight,
  senderDefaultName = '',
  unitName = '',
  isSuperAdmin = false,
  appUpdate,
  onUpdateSettings,
  onTriggerToast,
}) => {
  const [locatingSun, setLocatingSun] = useState(false);
  const [showAdvancedReleaseOptions, setShowAdvancedReleaseOptions] = useState(false);

  const initialPublishedCode = Number(
    appUpdate?.cloudRelease?.versionCode || 0
  );
  const initialSuggested =
    initialPublishedCode >= LOCAL_APP_VERSION_CODE && initialPublishedCode > 0
      ? suggestNextApkVersion(appUpdate?.cloudRelease?.version, initialPublishedCode)
      : {
          version: LOCAL_APP_VERSION || 'v3.9.5',
          versionName: (LOCAL_APP_VERSION || '3.9.5').replace(/^v/i, ''),
          versionCode: LOCAL_APP_VERSION_CODE || 30905,
        };

  const [publishVersion, setPublishVersion] = useState(initialSuggested.version);
  const [publishVersionCode, setPublishVersionCode] = useState<string>(
    String(initialSuggested.versionCode)
  );
  const [versionTouchedByUser, setVersionTouchedByUser] = useState(false);
  const [publishTitle, setPublishTitle] = useState(
    () =>
      appUpdate?.cloudRelease?.releaseTitle ||
      appUpdate?.serverManifest?.releaseTitle ||
      `${initialSuggested.version} Güncellemesi`
  );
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
  const [publishingRelease, setPublishingRelease] = useState(false);
  const [buildingApkMode, setBuildingApkMode] = useState<'build' | 'build_and_publish' | null>(null);
  const [buildStepMessage, setBuildStepMessage] = useState('');
  const [lastBuildNotice, setLastBuildNotice] = useState<{
    version: string;
    versionCode: number;
    sizeBytes: number;
    sha256Short: string;
    downloadUrl: string;
    published: boolean;
  } | null>(null);

  const isNativeApkRuntime = Boolean(appUpdate?.isNativeApk) || isCapacitorNative();
  const canPublishReleases = Boolean(isSuperAdmin) && !isNativeApkRuntime;
  const canBuildLocalApk = appUpdate?.serverManifest?.capabilities?.canBuildLocalApk !== false;
  const canUploadToGcs = Boolean(appUpdate?.serverManifest?.capabilities?.canUploadToGcs);
  const isBusyReleaseAction =
    Boolean(buildingApkMode) || uploadingCloudStorageApk || publishingRelease;

  useEffect(() => {
    if (versionTouchedByUser) return;
    const cloudCode = Number(appUpdate?.cloudRelease?.versionCode || 0);
    if (cloudCode > 0) {
      const next = suggestNextApkVersion(appUpdate?.cloudRelease?.version, cloudCode);
      setPublishVersion(next.version);
      setPublishVersionCode(String(next.versionCode));
    }
  }, [appUpdate?.cloudRelease?.version, appUpdate?.cloudRelease?.versionCode, versionTouchedByUser]);

  const resolveReleaseBuildId = () =>
    appUpdate?.serverManifest?.buildId && appUpdate.serverManifest.buildId !== 'dev-live'
      ? appUpdate.serverManifest.buildId
      : LOCAL_APP_BUILD_ID !== 'dev-live'
      ? LOCAL_APP_BUILD_ID
      : `live-${Date.now().toString(36)}`;

  const activeApkSummary: VerifiedApkSummary | null = (() => {
    if (lastUploadedApk) return lastUploadedApk;

    const cloud = appUpdate?.cloudRelease;
    const srvApk = appUpdate?.serverManifest?.apk;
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
        downloadUrl: cloud.apkDownloadUrl || '',
        sourceLabel: cloud.apkObjectPath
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
        downloadUrl: srvApk.downloadUrl || '',
        sourceLabel: srvApk.objectPath ? 'Cloud Storage (Signed URL)' : 'Sunucu Derleme Paketi',
      };
    }

    return null;
  })();

  const directApkDownloadHref = (() => {
    if (lastBuildNotice?.downloadUrl) return lastBuildNotice.downloadUrl;
    const candidate = activeApkSummary?.downloadUrl || appUpdate?.serverManifest?.apk?.downloadUrl || '';
    if (candidate) return candidate;
    return API_ENDPOINTS.APK_DOWNLOAD;
  })();

  const handleVersionInputChange = (rawVal: string) => {
    setVersionTouchedByUser(true);
    setPublishVersion(rawVal);
    const derived = parseVersionCodeFromVersion(rawVal);
    if (derived > 0) {
      setPublishVersionCode(String(derived));
    }
  };

  const handleRefreshReleaseStatus = async () => {
    if (!appUpdate) return;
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

  const handleBuildApkFlow = async (publishToDevices: boolean) => {
    const cleanVer = publishVersion.trim() || LOCAL_APP_VERSION;
    if (!isValidApkPatchableVersionName(cleanVer)) {
      onTriggerToast(
        'Geçersiz Sürüm Numarası',
        'Sürüm numarası 3 haneli olmalıdır (örnek: v3.9.6 veya v4.0.0).'
      );
      return;
    }

    const parsedCode =
      Number.parseInt(publishVersionCode, 10) || parseVersionCodeFromVersion(cleanVer);

    setBuildingApkMode(publishToDevices ? 'build_and_publish' : 'build');
    setBuildStepMessage('Güncel uygulama derleniyor ve imzalı APK paketleniyor...');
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
        onStep: (step) => {
          if (step === 'building') {
            setBuildStepMessage('Web paketi derleniyor ve imzalı APK oluşturuluyor...');
          } else {
            setBuildStepMessage('Doğrulanmış APK sürümü cihazlara yayınlanıyor...');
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
        downloadUrl: res.directDownloadUrl || res.downloadUrl,
        sourceLabel:
          res.distributionMode === 'gcs'
            ? 'Cloud Storage (Signed URL)'
            : 'Sunucu Doğrulamalı APK',
      });
      setLastBuildNotice({
        version: res.version,
        versionCode: res.versionCode,
        sizeBytes: res.sizeBytes,
        sha256Short: res.sha256Short,
        downloadUrl: res.directDownloadUrl || res.downloadUrl,
        published: res.publishedToDevices,
      });

      if (res.publishedToDevices) {
        const nextSuggested = suggestNextApkVersion(res.version, res.versionCode);
        setVersionTouchedByUser(false);
        setPublishVersion(nextSuggested.version);
        setPublishVersionCode(String(nextSuggested.versionCode));
      }

      await appUpdate?.checkForUpdates({ manual: true });
      onTriggerToast(
        res.publishedToDevices ? 'APK Oluşturuldu ve Yayınlandı' : 'İmzalı APK Oluşturuldu',
        res.publishedToDevices
          ? `${res.version} (${formatApkSizeMB(res.sizeBytes)}) oluşturuldu ve tüm cihazlara yayınlandı.`
          : `${res.version} (${formatApkSizeMB(res.sizeBytes)}) başarıyla paketlenip imzalandı. İndirebilirsiniz.`
      );
    } catch (err) {
      onTriggerToast(
        publishToDevices ? 'APK Yayınlanamadı' : 'APK Oluşturulamadı',
        err instanceof Error ? err.message : 'APK oluşturma işlemi başarısız oldu.'
      );
    } finally {
      setBuildingApkMode(null);
      setBuildStepMessage('');
    }
  };

  const handleUploadAndPublishApk = async (params: {
    apkFile?: File;
    useServerLocalApk?: boolean;
  }) => {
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
      setPublishVersionCode(String(res.versionCode));
      setLastUploadedApk({
        appId: ANDROID_APPLICATION_ID,
        version: res.version,
        versionCode: res.versionCode,
        sizeBytes: res.sizeBytes,
        sha256: res.sha256,
        signingCertSha256: res.signingCertSha256 || EXPECTED_APK_SIGNING_CERT_SHA256,
        objectPath: res.objectPath,
        downloadUrl: res.downloadUrl,
        sourceLabel: 'Cloud Storage (Signed URL)',
      });

      await appUpdate?.checkForUpdates({ manual: true });
      onTriggerToast(
        'APK Doğrulandı ve Yayınlandı',
        `${res.version} (${res.versionCode}) Cloud Storage üzerine yüklenip tüm cihazlara yayınlandı.`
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

  const handlePublishMetadataRelease = async () => {
    if (!appUpdate) return;
    setPublishingRelease(true);
    try {
      const resolvedVer = publishVersion.trim() || LOCAL_APP_VERSION;
      const resolvedCode =
        Number.parseInt(publishVersionCode, 10) || parseVersionCodeFromVersion(resolvedVer);
      const reusableApk = activeApkSummary;

      await publishCloudAppRelease({
        version: resolvedVer,
        versionCode: resolvedCode,
        buildId: resolveReleaseBuildId(),
        releaseTitle: publishTitle.trim() || `${resolvedVer} Güncellemesi`,
        releaseNotes: publishNotes.trim(),
        minSupportedVersionCode: Number.parseInt(publishMinVersionCode, 10) || 0,
        forceUpdate: publishForce,
        apkDownloadUrl: reusableApk?.downloadUrl || undefined,
        apkObjectPath: reusableApk?.objectPath || undefined,
        apkSizeBytes: reusableApk?.sizeBytes || undefined,
        apkSha256: reusableApk?.sha256 || undefined,
        signingCertSha256: reusableApk?.signingCertSha256 || EXPECTED_APK_SIGNING_CERT_SHA256,
        iosStoreUrl: publishIosStoreUrl.trim() || undefined,
      });

      await appUpdate.checkForUpdates({ manual: true });
      onTriggerToast(
        'Güncelleme Yayınlandı',
        `${resolvedVer} (${resolvedCode}) sürüm bilgileri tüm cihazlara iletildi.`
      );
      setShowAdvancedReleaseOptions(false);
    } catch (err) {
      onTriggerToast(
        'Yayınlanamadı',
        err instanceof Error ? err.message : 'Güncelleme yayını başarısız.'
      );
    } finally {
      setPublishingRelease(false);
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
    <div className="max-w-5xl space-y-5 animate-fade-in">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2.5">
        <div>
          <h2 className="font-display text-xl sm:text-2xl font-bold tracking-tight">
            Uygulama Ayarları
          </h2>
          <p className={`text-xs sm:text-sm mt-1 ${mutedText}`}>
            Görünüm teması, konum ili, merkezi güncellemeler ve geliştirici geri bildirimi.
          </p>
        </div>
        <span
          className={`self-start sm:self-auto px-2.5 py-1 rounded-lg border text-xs font-mono tabular-nums ${
            isLight
              ? 'bg-white border-slate-200 text-slate-600'
              : 'bg-[#0F172A] border-slate-800 text-slate-300'
          }`}
        >
          Vardiya 112 · {APP_VERSION_LABEL}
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

          <div className={`pt-3.5 border-t flex items-center justify-between gap-3 ${borderHairline}`}>
            <div className="min-w-0">
              <div className="text-xs sm:text-[13px] font-semibold">3D Animasyonu Kapat</div>
              <div className={`text-[11px] mt-0.5 ${mutedText}`}>
                Pil tasarrufu için 3D dünya yerine statik görsel göster
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={Boolean(settings.disable3DAnimation)}
              aria-label="3D animasyonu kapat"
              onClick={() => {
                const nextVal = !settings.disable3DAnimation;
                applySettings(
                  { disable3DAnimation: nextVal },
                  '3D Animasyon Tercihi',
                  nextVal ? '3D animasyon kapatıldı, statik görsel aktif.' : '3D animasyon açıldı.'
                );
              }}
              className={`min-h-[44px] min-w-[44px] px-3.5 py-1.5 rounded-xl text-xs font-semibold border transition-colors cursor-pointer shrink-0 flex items-center justify-center ${
                settings.disable3DAnimation
                  ? 'bg-rose-600 border-rose-600 text-white'
                  : isLight
                  ? 'bg-slate-50 hover:bg-slate-100 border-slate-300 text-slate-700'
                  : 'bg-[#090D16] hover:bg-slate-800 border-slate-700 text-slate-200'
              }`}
            >
              {settings.disable3DAnimation ? 'Kapalı (Statik)' : 'Açık (3D)'}
            </button>
          </div>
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

      {/* 3. MERKEZİ UYGULAMA GÜNCELLEMELERİ — BASİT APK OLUŞTUR VE YAYINLA (Ana Yönetici only) */}
      {isSuperAdmin && appUpdate && (
        <section className={`p-4 sm:p-5 rounded-2xl border space-y-4 ${cardSurface}`}>
          <div className="flex items-center justify-between gap-3 flex-wrap">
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
                  {appUpdate.updateAvailable
                    ? `${appUpdate.localVersion} → ${appUpdate.latestVersion}`
                    : `${appUpdate.localVersion} · Güncel`}
                </span>
              </div>
              <p className={`text-xs mt-1 ${mutedText}`}>
                En güncel sürümü imzalı Android APK olarak oluşturun, indirin ve tek tıkla cihazlara
                yayınlayın.
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0 flex-wrap">
              {appUpdate.updateAvailable && (
                <button
                  type="button"
                  disabled={appUpdate.isApplying}
                  onClick={() => void appUpdate.applyUpdate()}
                  className="min-h-[40px] px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  {appUpdate.isNativeApk ? (
                    <Download className="w-3.5 h-3.5" />
                  ) : (
                    <RefreshCw
                      className={`w-3.5 h-3.5 ${appUpdate.isApplying ? 'animate-spin' : ''}`}
                    />
                  )}
                  <span>{appUpdate.isNativeApk ? 'APK İndir ve Kur' : 'Şimdi Güncelle'}</span>
                </button>
              )}
              <button
                type="button"
                disabled={appUpdate.isChecking}
                onClick={() => void handleRefreshReleaseStatus()}
                className={`min-h-[40px] px-3.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                  isLight
                    ? 'bg-slate-50 hover:bg-slate-100 border-slate-300 text-slate-700'
                    : 'bg-[#090D16] hover:bg-slate-800 border-slate-700 text-slate-200'
                }`}
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${appUpdate.isChecking ? 'animate-spin' : ''}`}
                />
                <span>{appUpdate.isChecking ? 'Yenileniyor...' : 'Yayın Durumunu Yenile'}</span>
              </button>
            </div>
          </div>

          {/* BASİT APK OLUŞTUR VE YAYINLA ALANI */}
          {canPublishReleases && (
            <div className={`p-4 rounded-xl border space-y-3.5 ${innerSurface}`}>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <label
                      htmlFor="apk-release-version-input"
                      className={`text-[11px] font-semibold ${mutedText}`}
                    >
                      Sürüm
                    </label>
                    <span className={`text-[10.5px] font-mono tabular-nums ${mutedText}`}>
                      vc{publishVersionCode || '—'}
                    </span>
                  </div>
                  <input
                    id="apk-release-version-input"
                    type="text"
                    value={publishVersion}
                    onChange={(e) => handleVersionInputChange(e.target.value)}
                    disabled={isBusyReleaseAction}
                    maxLength={12}
                    placeholder="v3.9.6"
                    className={`w-full min-h-[44px] sm:min-h-[40px] px-3 rounded-xl border text-xs font-mono font-bold outline-none transition-colors ${inputSurface}`}
                  />
                </div>

                <div className="sm:col-span-2">
                  <label
                    htmlFor="apk-release-title-input"
                    className={`block text-[11px] font-semibold mb-1.5 ${mutedText}`}
                  >
                    Yayın Başlığı
                  </label>
                  <input
                    id="apk-release-title-input"
                    type="text"
                    value={publishTitle}
                    onChange={(e) => setPublishTitle(e.target.value)}
                    disabled={isBusyReleaseAction}
                    maxLength={140}
                    placeholder="Örn: v3.9.6 Güncellemesi"
                    className={`w-full min-h-[44px] sm:min-h-[40px] px-3 rounded-xl border text-xs sm:text-sm font-medium outline-none transition-colors ${inputSurface}`}
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="apk-release-notes-input"
                  className={`block text-[11px] font-semibold mb-1.5 ${mutedText}`}
                >
                  Sürüm Notu (isteğe bağlı)
                </label>
                <textarea
                  id="apk-release-notes-input"
                  value={publishNotes}
                  onChange={(e) => setPublishNotes(e.target.value)}
                  disabled={isBusyReleaseAction}
                  rows={2}
                  maxLength={800}
                  placeholder="Cihazlardaki güncelleme bildiriminde görünecek kısa açıklama..."
                  className={`w-full px-3 py-2.5 rounded-xl border text-xs sm:text-sm outline-none resize-none transition-colors ${inputSurface}`}
                />
              </div>

              <div className="flex items-center justify-between gap-3 flex-wrap pt-0.5">
                <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer select-none min-h-[36px]">
                  <input
                    type="checkbox"
                    checked={publishForce}
                    onChange={(e) => setPublishForce(e.target.checked)}
                    disabled={isBusyReleaseAction}
                    className="w-4 h-4 rounded border-slate-400 accent-rose-600"
                  />
                  <span>Zorunlu güncelleme olarak yayınla</span>
                </label>

                <span className={`text-[11px] font-mono tabular-nums ${mutedText}`}>
                  İmza korumalı · com.tufanuysal.vardiya112
                </span>
              </div>

              {/* PRIMARY ONE-CLICK ACTIONS */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 pt-1">
                {canBuildLocalApk && (
                  <>
                    <button
                      type="button"
                      disabled={isBusyReleaseAction}
                      onClick={() => void handleBuildApkFlow(true)}
                      className="flex-1 min-h-[44px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                    >
                      {buildingApkMode === 'build_and_publish' ? (
                        <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                      ) : (
                        <Rocket className="w-4 h-4 shrink-0" />
                      )}
                      <span>
                        {buildingApkMode === 'build_and_publish'
                          ? 'APK Oluşturuluyor ve Yayınlanıyor...'
                          : 'APK Oluştur ve Yayınla'}
                      </span>
                    </button>

                    <button
                      type="button"
                      disabled={isBusyReleaseAction}
                      onClick={() => void handleBuildApkFlow(false)}
                      className={`min-h-[44px] px-4 rounded-xl border text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60 ${
                        isLight
                          ? 'bg-white hover:bg-slate-100 border-slate-300 text-slate-800'
                          : 'bg-[#0F172A] hover:bg-slate-800 border-slate-700 text-slate-100'
                      }`}
                    >
                      {buildingApkMode === 'build' ? (
                        <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                      ) : (
                        <Hammer className="w-4 h-4 shrink-0" />
                      )}
                      <span>
                        {buildingApkMode === 'build' ? 'Oluşturuluyor...' : 'Sadece APK Oluştur'}
                      </span>
                    </button>
                  </>
                )}

                <a
                  href={directApkDownloadHref}
                  download="Vardiya112.apk"
                  className={`min-h-[44px] px-4 rounded-xl border text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                    isLight
                      ? 'bg-white hover:bg-slate-100 border-slate-300 text-slate-800'
                      : 'bg-[#0F172A] hover:bg-slate-800 border-slate-700 text-slate-100'
                  }`}
                >
                  <Download className="w-4 h-4 text-emerald-500 shrink-0" />
                  <span>
                    APK İndir
                    {activeApkSummary?.sizeBytes
                      ? ` (${formatApkSizeMB(activeApkSummary.sizeBytes)})`
                      : ''}
                  </span>
                </a>
              </div>

              {buildStepMessage && (
                <div
                  role="status"
                  aria-live="polite"
                  className={`px-3.5 py-2.5 rounded-xl border text-xs flex items-center gap-2 ${
                    isLight
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                      : 'bg-emerald-950/30 border-emerald-500/35 text-emerald-200'
                  }`}
                >
                  <Loader2 className="w-4 h-4 animate-spin shrink-0 text-emerald-500" />
                  <span>{buildStepMessage}</span>
                </div>
              )}

              {lastBuildNotice && !buildStepMessage && (
                <div
                  className={`px-3.5 py-2.5 rounded-xl border text-xs flex items-center justify-between gap-2 flex-wrap ${
                    isLight
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                      : 'bg-emerald-950/30 border-emerald-500/35 text-emerald-200'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-500" />
                    <span className="font-semibold">
                      {lastBuildNotice.version} (vc{lastBuildNotice.versionCode} ·{' '}
                      {formatApkSizeMB(lastBuildNotice.sizeBytes)}) —{' '}
                      {lastBuildNotice.published
                        ? 'Cihazlara yayınlandı.'
                        : 'İndirmeye hazır.'}
                    </span>
                  </div>
                  <span className="font-mono tabular-nums text-[11px] opacity-80">
                    SHA-256: {lastBuildNotice.sha256Short}
                  </span>
                </div>
              )}
            </div>
          )}

          {/* Mevcut Yayınlanan Sürüm & APK Doğrulama Sonuçları */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className={`p-3.5 rounded-xl border space-y-2 ${innerSurface}`}>
              <div className="text-[11px] font-bold uppercase tracking-wider text-rose-500">
                Mevcut Yayınlanan Sürüm
              </div>
              {publishedRelease || serverManifest ? (
                <div className="space-y-1.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className={mutedText}>Sürüm / Kod:</span>
                    <span className="font-mono tabular-nums font-bold">
                      {publishedRelease?.version || serverManifest?.version} (
                      {publishedRelease?.versionCode || serverManifest?.versionCode})
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className={mutedText}>Yayın Başlığı:</span>
                    <span className="font-semibold truncate max-w-[210px]">
                      {publishedRelease?.releaseTitle || serverManifest?.releaseTitle}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className={mutedText}>Minimum Desteklenen Kod:</span>
                    <span className="font-mono tabular-nums">
                      {publishedRelease?.minSupportedVersionCode ??
                        serverManifest?.minSupportedVersionCode ??
                        0}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className={mutedText}>Zorunlu Güncelleme:</span>
                    <span
                      className={`font-semibold ${
                        publishedRelease?.forceUpdate || serverManifest?.forceUpdate
                          ? 'text-amber-500'
                          : 'text-emerald-500'
                      }`}
                    >
                      {publishedRelease?.forceUpdate || serverManifest?.forceUpdate
                        ? 'Evet (Zorunlu)'
                        : 'Hayır (İsteğe Bağlı)'}
                    </span>
                  </div>
                </div>
              ) : (
                <div className={`text-xs ${mutedText}`}>
                  Henüz aktif bulut sürüm kaydı alınmadı. &quot;Yayın Durumunu Yenile&quot; ile
                  kontrol edin.
                </div>
              )}
            </div>

            <div className={`p-3.5 rounded-xl border space-y-2 ${innerSurface}`}>
              <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-500 flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>APK Doğrulama Sonuçları</span>
              </div>
              {activeApkSummary ? (
                <div className="space-y-1.5 text-[11.5px] font-mono tabular-nums">
                  <div className="flex items-center justify-between gap-2">
                    <span className={mutedText}>Paket Kimliği:</span>
                    <span className="font-bold truncate">{activeApkSummary.appId}</span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className={mutedText}>Boyut / Sürüm Kodu:</span>
                    <span>
                      {formatApkSizeMB(activeApkSummary.sizeBytes)} · vc
                      {activeApkSummary.versionCode}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className={mutedText}>SHA-256:</span>
                    <span title={activeApkSummary.sha256}>
                      {activeApkSummary.sha256.slice(0, 12)}...
                      {activeApkSummary.sha256.slice(-8)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className={mutedText}>İmza Sertifikası:</span>
                    <span title={activeApkSummary.signingCertSha256}>
                      {activeApkSummary.signingCertSha256.slice(0, 10)}...
                      {activeApkSummary.signingCertSha256.slice(-6)} ✓
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className={mutedText}>Dağıtım Kaynağı:</span>
                    <span className="text-emerald-500 font-semibold font-sans">
                      {activeApkSummary.sourceLabel}
                    </span>
                  </div>
                </div>
              ) : (
                <div className={`text-xs ${mutedText}`}>
                  Henüz doğrulanmış Android APK paketi bulunmuyor. Yukarıdan &quot;APK Oluştur ve
                  Yayınla&quot; ile oluşturabilirsiniz.
                </div>
              )}
            </div>
          </div>

          {/* GELİŞMİŞ SEÇENEKLER (Harici İmzalı .apk Yükleme, Min. Sürüm, iOS Mağaza, Yalnızca Not Yayını) */}
          {canPublishReleases && (
            <div className={`pt-3.5 border-t space-y-3 ${borderHairline}`}>
              <button
                type="button"
                onClick={() => setShowAdvancedReleaseOptions((v) => !v)}
                className="w-full flex items-center justify-between gap-2 text-left cursor-pointer min-h-[36px]"
              >
                <span className={`text-xs font-semibold ${mutedText}`}>
                  Gelişmiş Seçenekler (Harici .apk Yükle, Minimum Sürüm, iOS)
                </span>
                <ChevronDown
                  className={`w-4 h-4 ${mutedText} transition-transform ${
                    showAdvancedReleaseOptions ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {showAdvancedReleaseOptions && (
                <div className="space-y-3.5 pt-1">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <div>
                      <label className={`block text-[11px] font-semibold mb-1.5 ${mutedText}`}>
                        Sürüm Kodu (versionCode)
                      </label>
                      <input
                        type="number"
                        value={publishVersionCode}
                        onChange={(e) => {
                          setVersionTouchedByUser(true);
                          setPublishVersionCode(e.target.value);
                        }}
                        min={1}
                        placeholder="30906"
                        className={`w-full min-h-[40px] px-3 rounded-xl border text-xs font-mono font-bold outline-none transition-colors ${inputSurface}`}
                      />
                    </div>
                    <div>
                      <label className={`block text-[11px] font-semibold mb-1.5 ${mutedText}`}>
                        Min. Desteklenen Kod (0 = yok)
                      </label>
                      <input
                        type="number"
                        value={publishMinVersionCode}
                        onChange={(e) => setPublishMinVersionCode(e.target.value)}
                        min={0}
                        placeholder="0"
                        className={`w-full min-h-[40px] px-3 rounded-xl border text-xs font-mono outline-none transition-colors ${inputSurface}`}
                      />
                    </div>
                    <div>
                      <label className={`block text-[11px] font-semibold mb-1.5 ${mutedText}`}>
                        iOS App Store / TestFlight URL
                      </label>
                      <input
                        type="url"
                        value={publishIosStoreUrl}
                        onChange={(e) => setPublishIosStoreUrl(e.target.value)}
                        maxLength={300}
                        placeholder="https://apps.apple.com/..."
                        className={`w-full min-h-[40px] px-3 rounded-xl border text-xs font-mono outline-none transition-colors ${inputSurface}`}
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2.5 flex-wrap pt-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <label
                        className={`min-h-[40px] px-3.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                          isLight
                            ? 'bg-white hover:bg-slate-100 border-slate-300 text-slate-800'
                            : 'bg-[#090D16] hover:bg-slate-800 border-slate-700 text-slate-200'
                        }`}
                      >
                        {uploadingCloudStorageApk ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <CloudUpload className="w-3.5 h-3.5 text-emerald-500" />
                        )}
                        <span>
                          {uploadingCloudStorageApk
                            ? 'Yükleniyor...'
                            : 'Harici İmzalı .apk Yükle (GCS)'}
                        </span>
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
                          className={`min-h-[40px] px-3.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-60 ${
                            isLight
                              ? 'bg-white hover:bg-slate-100 border-emerald-300 text-emerald-800'
                              : 'bg-[#090D16] hover:bg-slate-800 border-emerald-500/40 text-emerald-300'
                          }`}
                        >
                          <CloudUpload className="w-3.5 h-3.5" />
                          <span>Sunucu APK Paketini GCS&apos;ye Aktar</span>
                        </button>
                      )}
                    </div>

                    <button
                      type="button"
                      disabled={isBusyReleaseAction}
                      onClick={() => void handlePublishMetadataRelease()}
                      className="min-h-[40px] px-4 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                    >
                      {publishingRelease ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Send className="w-3.5 h-3.5" />
                      )}
                      <span>
                        {publishingRelease ? 'Yayınlanıyor...' : 'Sadece Sürüm Notunu Yayınla'}
                      </span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {/* 4. EMAIL-ONLY DEVELOPER FEEDBACK (NO IN-APP INBOX) */}
      <DeveloperFeedbackCard
        isLight={isLight}
        appRole="admin"
        senderDefaultName={senderDefaultName}
        unitName={unitName}
        compact
        onTriggerToast={onTriggerToast}
      />
    </div>
  );
};
