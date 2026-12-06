import React, { useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  CloudUpload,
  Database,
  Download,
  FolderOpen,
  HardDrive,
  Loader2,
  MapPin,
  Moon,
  Palette,
  RefreshCw,
  Send,
  ShieldCheck,
  Sun,
  Upload,
  X,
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
  formatApkSizeMB,
  publishCloudAppRelease,
} from '../services/appUpdateService';
import {
  FIREBASE_PROJECT_ID,
  clearDriveAccessToken,
  connectGoogleDriveWithOAuth,
  getDriveAccessToken,
  getDriveAccountEmail,
  getTurkishAuthErrorMessage,
} from '../firebase';
import {
  DRIVE_APK_FILE_NAME,
  DRIVE_APK_FOLDER_NAME,
  DriveApkFileItem,
  ensureDriveFilePublicReadable,
  listDriveApkFiles,
  uploadCurrentServerApkToDrive,
} from '../services/driveApkService';
import {
  VardiyaCloudBackupPayload,
  downloadBackupAsJsonFile,
  exportFullFirestoreBackup,
  importFullFirestoreBackup,
  parseVardiyaBackupJson,
} from '../services/firestoreMigrationService';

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
  const [showPublishForm, setShowPublishForm] = useState(false);
  const [publishVersion, setPublishVersion] = useState(
    () => LOCAL_APP_VERSION || appUpdate?.serverManifest?.version || 'v3.8'
  );
  const [publishTitle, setPublishTitle] = useState(
    () =>
      appUpdate?.serverManifest?.releaseTitle ||
      'Test Admini Yetki Sistemi, Duyuru İyileştirmeleri ve Mobil Yönetim Güncellemesi'
  );
  const [publishNotes, setPublishNotes] = useState(
    'Test Admini yetki sistemi, duyuru/bildirim düzeltmeleri ve mobil yönetim iyileştirmeleri eklendi.'
  );
  const [publishApkUrl, setPublishApkUrl] = useState(() => {
    // Only reuse an existing cloud Drive/HTTPS APK URL if it belongs to the CURRENT version!
    // Never carry over an old v3.7 Google Drive link when publishing v3.8.
    const existing =
      appUpdate?.cloudRelease?.version === LOCAL_APP_VERSION
        ? appUpdate?.cloudRelease?.apkDownloadUrl || ''
        : '';
    if (existing.startsWith('https://')) return existing;
    if (
      typeof window !== 'undefined' &&
      window.location?.protocol === 'https:' &&
      !window.location.hostname.startsWith('ais-dev-') &&
      window.location.hostname !== 'localhost'
    ) {
      return `${window.location.origin}/api/apk/download/Vardiya112.apk`;
    }
    return '';
  });
  const [publishForce, setPublishForce] = useState(false);
  const [publishingRelease, setPublishingRelease] = useState(false);

  // Google Drive APK Hosting state (OAuth access token stays strictly in memory in firebase.ts)
  const [driveConnected, setDriveConnected] = useState<boolean>(() => Boolean(getDriveAccessToken()));
  const [driveEmail, setDriveEmail] = useState<string>(() => getDriveAccountEmail() || '');
  const [driveConnecting, setDriveConnecting] = useState(false);
  const [driveBusyText, setDriveBusyText] = useState<string>('');
  const [driveFiles, setDriveFiles] = useState<DriveApkFileItem[]>([]);
  const [showDriveFiles, setShowDriveFiles] = useState(false);
  const [loadingDriveFiles, setLoadingDriveFiles] = useState(false);
  const [driveConfirmAction, setDriveConfirmAction] = useState<
    | null
    | { type: 'upload_and_publish' }
    | { type: 'share_existing'; file: DriveApkFileItem }
  >(null);

  const resolveReleaseBuildId = () =>
    appUpdate?.serverManifest?.buildId && appUpdate.serverManifest.buildId !== 'dev-live'
      ? appUpdate.serverManifest.buildId
      : LOCAL_APP_BUILD_ID !== 'dev-live'
      ? LOCAL_APP_BUILD_ID
      : `live-${Date.now().toString(36)}`;

  const handleConnectGoogleDrive = async () => {
    setDriveConnecting(true);
    try {
      const { user } = await connectGoogleDriveWithOAuth();
      setDriveConnected(true);
      setDriveEmail(user.email || '');
      onTriggerToast(
        'Google Drive Bağlandı',
        'Artık güncel APK dosyasını doğrudan Google Drive üzerinden yayınlayabilirsiniz.'
      );
    } catch (err) {
      setDriveConnected(Boolean(getDriveAccessToken()));
      onTriggerToast('Drive Bağlantısı Başarısız', getTurkishAuthErrorMessage(err));
    } finally {
      setDriveConnecting(false);
    }
  };

  const handleDisconnectGoogleDrive = () => {
    clearDriveAccessToken();
    setDriveConnected(false);
    setDriveEmail('');
    setDriveFiles([]);
    setShowDriveFiles(false);
    onTriggerToast('Drive Bağlantısı Kesildi', 'Google Drive oturum erişimi bellekten temizlendi.');
  };

  const handleLoadDriveApkList = async () => {
    const token = getDriveAccessToken();
    if (!token) {
      setDriveConnected(false);
      onTriggerToast('Drive Bağlantısı Gerekli', 'Önce Google Drive hesabınıza bağlanın.');
      return;
    }
    setLoadingDriveFiles(true);
    setShowDriveFiles(true);
    try {
      const files = await listDriveApkFiles(token);
      setDriveFiles(files);
      if (files.length === 0) {
        onTriggerToast(
          'APK Bulunamadı',
          'Google Drive hesabınızda henüz .apk uzantılı dosya yok. "Drive\'a Yükle ve Yayınla" ile oluşturabilirsiniz.'
        );
      }
    } catch (err) {
      if (!getDriveAccessToken()) {
        setDriveConnected(false);
        setDriveEmail('');
      }
      onTriggerToast(
        'Liste Alınamadı',
        err instanceof Error ? err.message : 'Google Drive dosyaları okunamadı.'
      );
    } finally {
      setLoadingDriveFiles(false);
    }
  };

  const executeConfirmedDriveAction = async () => {
    const action = driveConfirmAction;
    if (!action) return;
    setDriveConfirmAction(null);

    const token = getDriveAccessToken();
    if (!token) {
      setDriveConnected(false);
      onTriggerToast('Drive Bağlantısı Gerekli', 'Lütfen önce Google Drive hesabınıza bağlanın.');
      return;
    }

    if (action.type === 'upload_and_publish') {
      setPublishingRelease(true);
      setDriveBusyText('Başlatılıyor...');
      try {
        const uploaded = await uploadCurrentServerApkToDrive(token, {
          versionLabel: publishVersion || LOCAL_APP_VERSION,
          onProgress: (stage) => setDriveBusyText(stage),
        });
        setPublishApkUrl(uploaded.directDownloadUrl);
        setDriveBusyText('Tüm cihazlara güncelleme bildirimi yayınlanıyor...');
        await publishCloudAppRelease({
          version: publishVersion || LOCAL_APP_VERSION,
          buildId: resolveReleaseBuildId(),
          releaseTitle: publishTitle || 'Yeni Sürüm Hazır',
          releaseNotes: publishNotes,
          forceUpdate: publishForce,
          apkDownloadUrl: uploaded.directDownloadUrl,
        });
        onTriggerToast(
          'Drive\'a Yüklendi ve Yayınlandı',
          `${uploaded.fileName} (${formatApkSizeMB(
            uploaded.sizeBytes
          )}) Google Drive üzerinden tüm telefonlara yayınlandı.`
        );
        setShowPublishForm(false);
      } catch (err) {
        if (!getDriveAccessToken()) {
          setDriveConnected(false);
          setDriveEmail('');
        }
        onTriggerToast(
          'Drive Yayını Başarısız',
          err instanceof Error ? err.message : 'APK Google Drive\'a yüklenemedi.'
        );
      } finally {
        setDriveBusyText('');
        setPublishingRelease(false);
      }
      return;
    }

    if (action.type === 'share_existing') {
      setPublishingRelease(true);
      setDriveBusyText(`${action.file.name} için indirme izni açılıyor...`);
      try {
        await ensureDriveFilePublicReadable(token, action.file.id);
        setPublishApkUrl(action.file.directDownloadUrl);
        setShowDriveFiles(false);
        onTriggerToast(
          'Drive APK Seçildi',
          `${action.file.name} doğrudan indirme bağlantısı eklendi. "Cihazlara Yayınla" ile gönderebilirsiniz.`
        );
      } catch (err) {
        if (!getDriveAccessToken()) {
          setDriveConnected(false);
          setDriveEmail('');
        }
        onTriggerToast(
          'Paylaşım İzni Açılamadı',
          err instanceof Error ? err.message : 'Drive dosyası paylaşıma açılamadı.'
        );
      } finally {
        setDriveBusyText('');
        setPublishingRelease(false);
      }
    }
  };

  // Firestore Backup & Cross-Project Migration state (Super Admin only)
  const backupFileInputRef = useRef<HTMLInputElement | null>(null);
  const [migrationBusyText, setMigrationBusyText] = useState<string>('');
  const [pendingRestoreBackup, setPendingRestoreBackup] =
    useState<VardiyaCloudBackupPayload | null>(null);

  const handleExportCloudBackup = async () => {
    setMigrationBusyText('Bulut verileri taranıyor...');
    try {
      const backup = await exportFullFirestoreBackup((stage) => setMigrationBusyText(stage));
      const fileName = downloadBackupAsJsonFile(backup);
      onTriggerToast(
        'Yedek İndirildi',
        `${backup.counts.units} birim, ${backup.counts.rosterNotes} nöbet kaydı, ${backup.counts.leaveRequests} talep ve ${backup.counts.authorizedAdmins} yönetici ${fileName} dosyasına kaydedildi.`
      );
    } catch (err) {
      onTriggerToast(
        'Yedek Alınamadı',
        err instanceof Error ? err.message : 'Veritabanı yedeği indirilemedi.'
      );
    } finally {
      setMigrationBusyText('');
    }
  };

  const handleSelectBackupFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = parseVardiyaBackupJson(text);
      setPendingRestoreBackup(parsed);
    } catch (err) {
      onTriggerToast(
        'Geçersiz Yedek Dosyası',
        err instanceof Error ? err.message : 'JSON yedek dosyası okunamadı.'
      );
    }
  };

  const handleConfirmRestoreBackup = async () => {
    const backup = pendingRestoreBackup;
    if (!backup) return;
    setPendingRestoreBackup(null);
    setMigrationBusyText('Veriler aktif Firebase projesine aktarılıyor...');
    try {
      const result = await importFullFirestoreBackup(backup, (stage) =>
        setMigrationBusyText(stage)
      );
      const warnSuffix =
        result.warnings.length > 0 ? ` (${result.warnings.length} uyarı oluştu)` : '';
      onTriggerToast(
        'Veri Taşıma Tamamlandı',
        `${result.units} birim, ${result.rosterNotes} nöbet kaydı, ${result.leaveRequests} talep, ${result.announcements} duyuru ve ${result.authorizedAdmins} yetkili yönetici aktarıldı${warnSuffix}.`
      );
    } catch (err) {
      onTriggerToast(
        'Aktarım Başarısız',
        err instanceof Error ? err.message : 'Yedek geri yüklenemedi.'
      );
    } finally {
      setMigrationBusyText('');
    }
  };

  const sunTimes = calculateSunTimes(new Date(), settings.autoThemeLat, settings.autoThemeLng);
  const darkThemes = THEME_PRESETS.filter((t) => !t.isLight);
  const lightThemes = THEME_PRESETS.filter((t) => t.isLight);

  const cardSurface = isLight
    ? 'bg-white border-slate-200/90'
    : 'bg-[#0e1525]/90 border-slate-800/85';
  const mutedText = isLight ? 'text-slate-500' : 'text-slate-400';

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
      className={`group relative h-12 px-2.5 rounded-xl border flex items-center gap-2.5 text-left transition-all cursor-pointer ${
        selected
          ? isLight
            ? 'bg-orange-50/90 border-orange-500 text-slate-950 ring-1 ring-orange-500/20'
            : 'bg-orange-500/15 border-orange-400 text-white ring-1 ring-orange-400/25'
          : isLight
          ? 'bg-slate-50/70 hover:bg-slate-100 border-slate-200/90 text-slate-800'
          : 'bg-[#090f1d] hover:bg-slate-900 border-slate-800 text-slate-200'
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
      <span className="text-xs font-bold truncate flex-1">{tp.name}</span>
      {selected && (
        <span className="w-4 h-4 rounded-full bg-orange-500 text-white flex items-center justify-center shrink-0">
          <Check className="w-2.5 h-2.5 stroke-[3]" />
        </span>
      )}
    </button>
  );

  return (
    <div className="max-w-4xl space-y-4 animate-fade-in">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div>
          <h3 className="text-base font-bold">Uygulama Ayarları</h3>
          <p className={`text-xs mt-0.5 ${mutedText}`}>
            Görünüm teması, konum ili ve e-posta geri bildirimi.
          </p>
        </div>
        <span className={`text-xs font-mono tabular-nums ${mutedText}`}>
          Vardiya 112 · {APP_VERSION_LABEL}
        </span>
      </div>

      {/* 1. COMPACT THEME & APPEARANCE */}
      <section className={`p-4 rounded-2xl border space-y-3.5 ${cardSurface}`}>
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-2">
            <Palette className="w-4 h-4 text-orange-500 shrink-0" />
            <h4 className="text-sm font-bold">Tema</h4>
          </div>

          <div
            className={`inline-grid grid-cols-2 p-0.5 rounded-lg border shrink-0 ${
              isLight ? 'bg-slate-100 border-slate-200' : 'bg-[#080d18] border-slate-800'
            }`}
          >
            <button
              type="button"
              onClick={() =>
                applySettings({ autoThemeEnabled: false }, 'Tema Modu', 'Manuel tema seçimi aktif.')
              }
              className={`h-7 px-3 rounded-md text-[11px] font-semibold transition cursor-pointer whitespace-nowrap ${
                !settings.autoThemeEnabled ? 'bg-orange-600 text-white' : mutedText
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
              className={`h-7 px-3 rounded-md text-[11px] font-semibold transition cursor-pointer whitespace-nowrap ${
                settings.autoThemeEnabled ? 'bg-orange-600 text-white' : mutedText
              }`}
            >
              Gün Işığı
            </button>
          </div>
        </div>

        {!settings.autoThemeEnabled ? (
          <div className="space-y-3">
            <div className="space-y-1.5">
              <div className={`text-[11px] font-semibold flex items-center gap-1.5 ${mutedText}`}>
                <Moon className="w-3 h-3 text-amber-400" />
                <span>Koyu</span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {darkThemes.map((tp) =>
                  renderCompactThemeTile(tp, (settings.theme || 'dark') === tp.id, () =>
                    applySettings(
                      { theme: tp.id, autoThemeEnabled: false },
                      'Tema Güncellendi',
                      `${tp.name} uygulandı.`
                    )
                  )
                )}
              </div>
            </div>

            <div className="space-y-1.5">
              <div className={`text-[11px] font-semibold flex items-center gap-1.5 ${mutedText}`}>
                <Sun className="w-3 h-3 text-amber-500" />
                <span>Açık</span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {lightThemes.map((tp) =>
                  renderCompactThemeTile(tp, (settings.theme || 'dark') === tp.id, () =>
                    applySettings(
                      { theme: tp.id, autoThemeEnabled: false },
                      'Tema Güncellendi',
                      `${tp.name} uygulandı.`
                    )
                  )
                )}
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <div
              className={`px-3 py-2.5 rounded-xl border flex items-center justify-between gap-3 flex-wrap ${
                isLight ? 'bg-slate-50 border-slate-200' : 'bg-[#090f1d] border-slate-800'
              }`}
            >
              <div className="text-xs flex items-center gap-2 flex-wrap">
                <span className="font-bold">
                  {sunTimes.isDaytime ? 'Gündüz aktif' : 'Gece aktif'}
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
                    const coords = await requestCurrentLocation(10000);
                    const nearest = findNearestProvinceByCoords(coords.lat, coords.lng);
                    applySettings(
                      {
                        autoThemeLat: coords.lat,
                        autoThemeLng: coords.lng,
                        weatherCity: nearest.name,
                      },
                      'Konum Güncellendi',
                      `${nearest.name} güneş saatleri kullanılıyor.`
                    );
                  } catch {
                    onTriggerToast('Konum Alınamadı', 'Cihaz konum iznini kontrol edin.');
                  } finally {
                    setLocatingSun(false);
                  }
                }}
                className={`h-8 px-2.5 rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1 transition cursor-pointer ${
                  isLight
                    ? 'bg-white hover:bg-slate-100 border-slate-300 text-slate-700'
                    : 'bg-slate-900 hover:bg-slate-800 border-slate-700 text-slate-200'
                }`}
              >
                <MapPin className="w-3 h-3 text-orange-500" />
                <span>{locatingSun ? 'Alınıyor...' : 'GPS'}</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className={`block text-[11px] font-semibold mb-1 ${mutedText}`}>
                  Gündüz Teması
                </label>
                <select
                  value={settings.autoThemeDay || 'light'}
                  onChange={(e) =>
                    applySettings(
                      { autoThemeDay: e.target.value as AppSettings['theme'] },
                      'Gündüz Teması',
                      'Tercih kaydedildi.'
                    )
                  }
                  className={`w-full h-9 px-3 rounded-xl border text-xs font-semibold outline-none ${
                    isLight
                      ? 'bg-white border-slate-300 text-slate-900'
                      : 'bg-slate-900 border-slate-700 text-white'
                  }`}
                >
                  {lightThemes.map((tp) => (
                    <option key={tp.id} value={tp.id}>
                      {tp.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className={`block text-[11px] font-semibold mb-1 ${mutedText}`}>
                  Gece Teması
                </label>
                <select
                  value={settings.autoThemeNight || 'dark'}
                  onChange={(e) =>
                    applySettings(
                      { autoThemeNight: e.target.value as AppSettings['theme'] },
                      'Gece Teması',
                      'Tercih kaydedildi.'
                    )
                  }
                  className={`w-full h-9 px-3 rounded-xl border text-xs font-semibold outline-none ${
                    isLight
                      ? 'bg-white border-slate-300 text-slate-900'
                      : 'bg-slate-900 border-slate-700 text-white'
                  }`}
                >
                  {darkThemes.map((tp) => (
                    <option key={tp.id} value={tp.id}>
                      {tp.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* 2. COMPACT LOCATION ROW */}
      <section className={`p-4 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${cardSurface}`}>
        <div className="flex items-center gap-2 min-w-0">
          <MapPin className="w-4 h-4 text-orange-500 shrink-0" />
          <div className="min-w-0">
            <div className="text-xs font-bold">Bulunulan İl</div>
            <div className={`text-[11px] ${mutedText}`}>Kurum konumu ve gün ışığı hesabı</div>
          </div>
        </div>
        <div className="flex items-center gap-2 sm:w-64 shrink-0">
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
            className={`flex-1 h-9 px-3 rounded-xl border text-xs font-semibold outline-none ${
              isLight
                ? 'bg-white border-slate-300 text-slate-900'
                : 'bg-slate-900 border-slate-700 text-white'
            }`}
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
                const coords = await requestCurrentLocation(10000);
                const nearest = findNearestProvinceByCoords(coords.lat, coords.lng);
                applySettings(
                  {
                    weatherCity: nearest.name,
                    autoThemeLat: coords.lat,
                    autoThemeLng: coords.lng,
                  },
                  'Konum Bulundu',
                  `${nearest.name} seçildi.`
                );
              } catch {
                onTriggerToast('Konum İzni Gerekli', 'GPS konumu alınamadı.');
              } finally {
                setLocatingSun(false);
              }
            }}
            className={`h-9 px-3 rounded-xl border text-xs font-semibold inline-flex items-center gap-1 transition cursor-pointer shrink-0 ${
              isLight
                ? 'bg-slate-50 hover:bg-slate-100 border-slate-300 text-slate-700'
                : 'bg-slate-900 hover:bg-slate-800 border-slate-700 text-slate-200'
            }`}
          >
            <MapPin className="w-3.5 h-3.5 text-orange-500" />
            <span>{locatingSun ? '...' : 'GPS'}</span>
          </button>
        </div>
      </section>

      {/* 3. SERVER-CONNECTED LIVE APP UPDATE & SUPER ADMIN OTA BROADCAST */}
      {appUpdate && (
        <section className={`p-4 rounded-2xl border space-y-3 ${cardSurface}`}>
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="min-w-0">
              <div className="text-xs font-bold flex items-center gap-2 flex-wrap">
                <RefreshCw
                  className={`w-3.5 h-3.5 text-emerald-500 shrink-0 ${
                    appUpdate.isChecking ? 'animate-spin' : ''
                  }`}
                />
                <span>Sunucu Güncelleme Sistemi</span>
                <span className="font-mono text-[11px] text-emerald-500">
                  {appUpdate.updateAvailable
                    ? `${appUpdate.localVersion} → ${appUpdate.latestVersion}`
                    : `${appUpdate.localVersion} · Güncel`}
                </span>
              </div>
              <div className={`text-[11px] mt-0.5 ${mutedText}`}>
                Sunucuda yeni sürüm yayınlandığında kurulu cihazlar otomatik algılar.
                {appUpdate.serverManifest?.apk?.available &&
                  ` · APK hazır (${formatApkSizeMB(appUpdate.serverManifest.apk.sizeBytes)}${
                    appUpdate.serverManifest.apk.sha256Short
                      ? ` · #${appUpdate.serverManifest.apk.sha256Short.slice(0, 8)}`
                      : ''
                  })`}
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {appUpdate.updateAvailable && (
                <button
                  type="button"
                  disabled={appUpdate.isApplying}
                  onClick={() => void appUpdate.applyUpdate()}
                  className="h-8 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-[11px] font-extrabold inline-flex items-center gap-1.5 transition cursor-pointer"
                >
                  {appUpdate.isNativeApk ? (
                    <Download className="w-3.5 h-3.5" />
                  ) : (
                    <RefreshCw
                      className={`w-3.5 h-3.5 ${appUpdate.isApplying ? 'animate-spin' : ''}`}
                    />
                  )}
                  <span>{appUpdate.isNativeApk ? 'APK İndir' : 'Şimdi Güncelle'}</span>
                </button>
              )}
              <button
                type="button"
                disabled={appUpdate.isChecking}
                onClick={async () => {
                  const res = await appUpdate.checkForUpdates({ manual: true });
                  if (res.error) {
                    onTriggerToast('Bağlantı Hatası', res.error);
                  } else if (res.hasUpdate) {
                    onTriggerToast(
                      'Yeni Güncelleme Bulundu',
                      `${res.latestVersion} sürümü sunucuda hazır.`
                    );
                  } else {
                    onTriggerToast(
                      'Uygulama Güncel',
                      `En güncel sürümü (${appUpdate.localVersion}) kullanıyorsunuz.`
                    );
                  }
                }}
                className={`h-8 px-3 rounded-xl border text-[11px] font-semibold inline-flex items-center gap-1.5 transition cursor-pointer ${
                  isLight
                    ? 'bg-slate-50 hover:bg-slate-100 border-slate-300 text-slate-700'
                    : 'bg-slate-900 hover:bg-slate-800 border-slate-700 text-slate-200'
                }`}
              >
                <RefreshCw
                  className={`w-3 h-3 ${appUpdate.isChecking ? 'animate-spin' : ''}`}
                />
                <span>{appUpdate.isChecking ? 'Denetleniyor...' : 'Denetle'}</span>
              </button>
            </div>
          </div>

          {isSuperAdmin && (
            <div
              className={`pt-2.5 border-t space-y-2.5 ${
                isLight ? 'border-slate-200/80' : 'border-slate-800/80'
              }`}
            >
              {appUpdate.cloudRelease?.version !== LOCAL_APP_VERSION && (
                <div
                  className={`p-3 rounded-xl border flex items-center justify-between gap-2.5 flex-wrap ${
                    isLight
                      ? 'bg-orange-50/90 border-orange-200 text-orange-950'
                      : 'bg-orange-950/25 border-orange-500/35 text-orange-100'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-xs font-extrabold">
                      {LOCAL_APP_VERSION} Sürümü Cihazlara Gönderilmeye Hazır
                    </div>
                    <div className={`text-[11px] mt-0.5 ${mutedText}`}>
                      {appUpdate.cloudRelease?.version
                        ? `Aktif bulut yayını: ${appUpdate.cloudRelease.version} · Yeni sürümü tüm cihazlara anında iletin.`
                        : 'Tek tıkla tüm bağlı Web, PWA ve Android APK cihazlara canlı güncelleme bildirimi gönderin.'}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={publishingRelease}
                    onClick={async () => {
                      setPublishingRelease(true);
                      try {
                        await publishCloudAppRelease({
                          version: LOCAL_APP_VERSION,
                          buildId: resolveReleaseBuildId(),
                          releaseTitle:
                            publishTitle.trim() ||
                            appUpdate.serverManifest?.releaseTitle ||
                            `${LOCAL_APP_VERSION} Güncellemesi`,
                          releaseNotes: publishNotes.trim(),
                          forceUpdate: publishForce,
                          apkDownloadUrl:
                            publishApkUrl.trim() ||
                            appUpdate.serverManifest?.apk?.downloadUrl ||
                            '/api/apk/download/Vardiya112.apk',
                        });
                        onTriggerToast(
                          `${LOCAL_APP_VERSION} Cihazlara Gönderildi`,
                          'Kurulu tüm cihazlara canlı güncelleme bildirimi ve APK bağlantısı iletildi.'
                        );
                      } catch (err) {
                        onTriggerToast(
                          'Yayınlanamadı',
                          err instanceof Error ? err.message : 'Güncelleme yayını başarısız.'
                        );
                      } finally {
                        setPublishingRelease(false);
                      }
                    }}
                    className="h-9 px-3.5 rounded-xl bg-orange-600 hover:bg-orange-500 disabled:opacity-60 text-white text-xs font-extrabold inline-flex items-center gap-1.5 transition cursor-pointer shrink-0"
                  >
                    {publishingRelease ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Send className="w-3.5 h-3.5" />
                    )}
                    <span>
                      {publishingRelease
                        ? 'Gönderiliyor...'
                        : `${LOCAL_APP_VERSION} Sürümünü Cihazlara Gönder`}
                    </span>
                  </button>
                </div>
              )}

              <button
                type="button"
                onClick={() => setShowPublishForm((v) => !v)}
                className="w-full flex items-center justify-between gap-2 text-left cursor-pointer"
              >
                <span className="text-[11px] font-bold text-orange-500">
                  {appUpdate.cloudRelease?.version === LOCAL_APP_VERSION
                    ? `Yayındaki Sürüm: ${appUpdate.cloudRelease.version} · Detaylı Yayın & Google Drive APK Ayarları`
                    : 'Detaylı Yayın, Google Drive APK ve Sürüm Notu Ayarları'}
                </span>
                <ChevronDown
                  className={`w-4 h-4 ${mutedText} transition-transform ${
                    showPublishForm ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {showPublishForm && (
                <div className="mt-3 space-y-2.5">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      type="text"
                      value={publishVersion}
                      onChange={(e) => setPublishVersion(e.target.value)}
                      maxLength={24}
                      placeholder="Sürüm (örn. v3.3)"
                      className={`h-9 px-3 rounded-xl border text-xs font-mono font-bold outline-none ${
                        isLight
                          ? 'bg-white border-slate-300 text-slate-900'
                          : 'bg-slate-900 border-slate-700 text-white'
                      }`}
                    />
                    <input
                      type="text"
                      value={publishTitle}
                      onChange={(e) => setPublishTitle(e.target.value)}
                      maxLength={140}
                      placeholder="Güncelleme başlığı"
                      className={`sm:col-span-2 h-9 px-3 rounded-xl border text-xs font-semibold outline-none ${
                        isLight
                          ? 'bg-white border-slate-300 text-slate-900'
                          : 'bg-slate-900 border-slate-700 text-white'
                      }`}
                    />
                  </div>
                  <textarea
                    value={publishNotes}
                    onChange={(e) => setPublishNotes(e.target.value)}
                    rows={2}
                    maxLength={800}
                    placeholder="Kısa yenilik notu (isteğe bağlı)..."
                    className={`w-full px-3 py-2 rounded-xl border text-xs outline-none resize-none ${
                      isLight
                        ? 'bg-white border-slate-300 text-slate-900'
                        : 'bg-slate-900 border-slate-700 text-white'
                    }`}
                  />
                  {/* GOOGLE DRIVE APK HOSTING & ONE-CLICK DISTRIBUTION */}
                  <div
                    className={`p-3 rounded-xl border space-y-2.5 ${
                      isLight
                        ? 'bg-slate-50/90 border-slate-200'
                        : 'bg-[#090f1d] border-slate-800/90'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-2 min-w-0">
                        <HardDrive className="w-4 h-4 text-emerald-500 shrink-0" />
                        <div className="min-w-0">
                          <div className="text-xs font-bold">
                            Google Drive ile Kalıcı APK Dağıtımı
                          </div>
                          <div className={`text-[10.5px] ${mutedText}`}>
                            {driveConnected
                              ? `Bağlı hesap: ${driveEmail || 'Google Drive'}`
                              : 'Telefonların 404 almadan APK indirebilmesi için Google Drive hesabınızı bağlayın.'}
                          </div>
                        </div>
                      </div>
                      {driveConnected && (
                        <button
                          type="button"
                          disabled={publishingRelease}
                          onClick={handleDisconnectGoogleDrive}
                          className={`h-7 px-2.5 rounded-lg border text-[11px] font-semibold transition cursor-pointer ${
                            isLight
                              ? 'bg-white hover:bg-slate-100 border-slate-300 text-slate-600'
                              : 'bg-slate-900 hover:bg-slate-800 border-slate-700 text-slate-300'
                          }`}
                        >
                          Bağlantıyı Kes
                        </button>
                      )}
                    </div>

                    {!driveConnected ? (
                      <button
                        type="button"
                        disabled={driveConnecting}
                        onClick={() => void handleConnectGoogleDrive()}
                        className="h-10 px-4 rounded-xl bg-white hover:bg-slate-50 disabled:opacity-60 text-[#1f1f1f] border border-[#747775]/45 shadow-xs text-xs font-semibold inline-flex items-center gap-2.5 transition cursor-pointer"
                      >
                        <svg
                          className="w-4 h-4 shrink-0"
                          viewBox="0 0 24 24"
                          aria-hidden="true"
                        >
                          <path
                            fill="#4285F4"
                            d="M23.745 12.27c0-.79-.07-1.54-.19-2.27h-11.3v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
                          />
                          <path
                            fill="#34A853"
                            d="M12.255 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96h-3.98v3.09C3.515 21.3 7.565 24 12.255 24z"
                          />
                          <path
                            fill="#FBBC05"
                            d="M5.525 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62h-3.98a11.86 11.86 0 000 10.76l3.98-3.09z"
                          />
                          <path
                            fill="#EA4335"
                            d="M12.255 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C18.205 1.19 15.495 0 12.255 0c-4.69 0-8.74 2.7-10.71 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
                          />
                        </svg>
                        <span>
                          {driveConnecting
                            ? 'Google Drive Bağlanıyor...'
                            : "Google Drive'a Bağlan"}
                        </span>
                      </button>
                    ) : (
                      <div className="space-y-2.5">
                        <div className="flex items-center gap-2 flex-wrap">
                          <button
                            type="button"
                            disabled={publishingRelease}
                            onClick={() =>
                              setDriveConfirmAction({ type: 'upload_and_publish' })
                            }
                            className="h-9 px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer"
                          >
                            {publishingRelease && driveBusyText ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <CloudUpload className="w-3.5 h-3.5" />
                            )}
                            <span>Güncel APK'yı Drive'a Yükle ve Yayınla</span>
                          </button>

                          <button
                            type="button"
                            disabled={publishingRelease || loadingDriveFiles}
                            onClick={() => void handleLoadDriveApkList()}
                            className={`h-9 px-3 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition cursor-pointer ${
                              isLight
                                ? 'bg-white hover:bg-slate-100 border-slate-300 text-slate-700'
                                : 'bg-slate-900 hover:bg-slate-800 border-slate-700 text-slate-200'
                            }`}
                          >
                            {loadingDriveFiles ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <FolderOpen className="w-3.5 h-3.5 text-orange-500" />
                            )}
                            <span>Drive'daki APK'ları Seç</span>
                          </button>
                        </div>

                        {driveBusyText && (
                          <div
                            className={`px-3 py-2 rounded-lg text-[11px] font-semibold flex items-center gap-2 ${
                              isLight
                                ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                                : 'bg-emerald-500/10 text-emerald-300 border border-emerald-500/25'
                            }`}
                          >
                            <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                            <span>{driveBusyText}</span>
                          </div>
                        )}

                        {showDriveFiles && driveFiles.length > 0 && (
                          <div
                            className={`rounded-xl border divide-y max-h-48 overflow-y-auto ${
                              isLight
                                ? 'bg-white border-slate-200 divide-slate-100'
                                : 'bg-slate-950/70 border-slate-800 divide-slate-800/80'
                            }`}
                          >
                            {driveFiles.map((file) => (
                              <div
                                key={file.id}
                                className="px-3 py-2 flex items-center justify-between gap-2"
                              >
                                <div className="min-w-0">
                                  <div className="text-xs font-bold truncate">{file.name}</div>
                                  <div className={`text-[10.5px] font-mono ${mutedText}`}>
                                    {formatApkSizeMB(file.sizeBytes) || 'APK'}
                                    {file.modifiedTime
                                      ? ` · ${new Date(file.modifiedTime).toLocaleDateString('tr-TR')}`
                                      : ''}
                                  </div>
                                </div>
                                <button
                                  type="button"
                                  disabled={publishingRelease}
                                  onClick={() =>
                                    setDriveConfirmAction({ type: 'share_existing', file })
                                  }
                                  className="h-7 px-2.5 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-[11px] font-bold shrink-0 cursor-pointer"
                                >
                                  Seç
                                </button>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="space-y-1">
                    <input
                      type="url"
                      value={publishApkUrl}
                      onChange={(e) => setPublishApkUrl(e.target.value)}
                      maxLength={300}
                      placeholder="APK indirme linki (Google Drive yüklendiğinde otomatik dolar)"
                      className={`w-full h-9 px-3 rounded-xl border text-xs font-mono outline-none ${
                        isLight
                          ? 'bg-white border-slate-300 text-slate-900'
                          : 'bg-slate-900 border-slate-700 text-white'
                      }`}
                    />
                    <p className={`text-[10.5px] leading-snug ${mutedText}`}>
                      Yukarıdaki "Güncel APK'yı Drive'a Yükle ve Yayınla" düğmesi Vardiya112.apk
                      dosyasını otomatik olarak Google Drive'a yükleyip doğrudan indirme linkini
                      tüm telefonlara gönderir.
                    </p>
                  </div>
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={publishForce}
                        onChange={(e) => setPublishForce(e.target.checked)}
                        className="rounded border-slate-400 accent-orange-600"
                      />
                      <span>Zorunlu güncelleme olarak gönder</span>
                    </label>

                    <button
                      type="button"
                      disabled={publishingRelease}
                      onClick={async () => {
                        setPublishingRelease(true);
                        try {
                          await publishCloudAppRelease({
                            version: publishVersion || LOCAL_APP_VERSION,
                            buildId: resolveReleaseBuildId(),
                            releaseTitle: publishTitle || 'Yeni Sürüm Hazır',
                            releaseNotes: publishNotes,
                            forceUpdate: publishForce,
                            apkDownloadUrl:
                              publishApkUrl.trim() ||
                              appUpdate.serverManifest?.apk?.downloadUrl ||
                              '/api/apk/download/Vardiya112.apk',
                          });
                          onTriggerToast(
                            'Güncelleme Yayınlandı',
                            'Kurulu tüm cihazlara canlı güncelleme bildirimi iletildi.'
                          );
                          setShowPublishForm(false);
                        } catch (err) {
                          onTriggerToast(
                            'Yayınlanamadı',
                            err instanceof Error ? err.message : 'Güncelleme yayını başarısız.'
                          );
                        } finally {
                          setPublishingRelease(false);
                        }
                      }}
                      className="h-9 px-3.5 rounded-xl bg-orange-600 hover:bg-orange-500 disabled:opacity-60 text-white text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>{publishingRelease ? 'Yayınlanıyor...' : 'Cihazlara Yayınla'}</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {/* 3b. SUPER ADMIN FIRESTORE BACKUP & CROSS-PROJECT MIGRATION */}
      {isSuperAdmin && (
        <section className={`p-4 rounded-2xl border space-y-3 ${cardSurface}`}>
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-2 min-w-0">
              <Database className="w-4 h-4 text-sky-500 shrink-0" />
              <div className="min-w-0">
                <div className="text-xs font-bold">
                  Veritabanı Yedekleme ve Yeni Projeye Veri Taşıma
                </div>
                <div className={`text-[11px] mt-0.5 ${mutedText}`}>
                  Aktif Firebase Projesi:{' '}
                  <span className="font-mono font-semibold">{FIREBASE_PROJECT_ID}</span>
                </div>
              </div>
            </div>
          </div>

          <p className={`text-[11px] leading-relaxed ${mutedText}`}>
            Yeni bir Firebase projesine geçmeden önce <strong>Tüm Verileri Yedekle</strong> ile
            tüm birimleri, personel listelerini, nöbet çizelgelerini, izin/değişim taleplerini,
            duyuruları ve yetkili adminleri tek JSON dosyası olarak indirin. Yeni proje
            bağlandıktan sonra <strong>Yedekten Geri Yükle</strong> ile aynı verileri tek tıkla
            aktarın.
          </p>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              disabled={Boolean(migrationBusyText)}
              onClick={() => void handleExportCloudBackup()}
              className="h-9 px-3.5 rounded-xl bg-sky-600 hover:bg-sky-500 disabled:opacity-60 text-white text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer"
            >
              {migrationBusyText ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Download className="w-3.5 h-3.5" />
              )}
              <span>1. Tüm Verileri Yedekle (JSON İndir)</span>
            </button>

            <input
              ref={backupFileInputRef}
              type="file"
              accept="application/json,.json"
              onChange={(e) => void handleSelectBackupFile(e)}
              className="hidden"
            />
            <button
              type="button"
              disabled={Boolean(migrationBusyText)}
              onClick={() => backupFileInputRef.current?.click()}
              className={`h-9 px-3.5 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer ${
                isLight
                  ? 'bg-white hover:bg-slate-100 border-slate-300 text-slate-800'
                  : 'bg-slate-900 hover:bg-slate-800 border-slate-700 text-slate-100'
              }`}
            >
              <Upload className="w-3.5 h-3.5 text-emerald-500" />
              <span>2. Yedekten Geri Yükle (Aktar)</span>
            </button>
          </div>

          {migrationBusyText && (
            <div
              className={`px-3 py-2 rounded-xl text-[11px] font-semibold flex items-center gap-2 ${
                isLight
                  ? 'bg-sky-50 text-sky-800 border border-sky-200'
                  : 'bg-sky-500/10 text-sky-300 border border-sky-500/25'
              }`}
            >
              <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
              <span>{migrationBusyText}</span>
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

      {/* EXPLICIT CONFIRMATION DIALOG BEFORE RESTORING FIRESTORE BACKUP */}
      {pendingRestoreBackup && (
        <div
          className="fixed inset-0 z-[130] flex items-center justify-center p-4 bg-slate-950/75"
          role="dialog"
          aria-modal="true"
          aria-labelledby="restore-confirm-title"
        >
          <div
            className={`w-full max-w-md rounded-2xl border shadow-2xl overflow-hidden ${
              isLight
                ? 'bg-white border-slate-200 text-slate-900'
                : 'bg-[#0e1525] border-slate-700 text-slate-100'
            }`}
          >
            <div
              className={`px-4 py-3 border-b flex items-center justify-between gap-2 ${
                isLight ? 'border-slate-200' : 'border-slate-800'
              }`}
            >
              <div className="flex items-center gap-2">
                <Database className="w-4 h-4 text-sky-500 shrink-0" />
                <h4 id="restore-confirm-title" className="text-sm font-extrabold">
                  Veritabanı Geri Yükleme Onayı
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setPendingRestoreBackup(null)}
                aria-label="Kapat"
                className={`w-7 h-7 rounded-lg flex items-center justify-center cursor-pointer ${
                  isLight ? 'hover:bg-slate-100 text-slate-500' : 'hover:bg-slate-800 text-slate-400'
                }`}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-3 text-xs leading-relaxed">
              <p>
                Aşağıdaki yedek içeriği aktif{' '}
                <strong className="font-mono">{FIREBASE_PROJECT_ID}</strong> projesine
                aktarılacaktır:
              </p>
              <ul
                className={`space-y-1 p-3 rounded-xl border text-[11.5px] ${
                  isLight
                    ? 'bg-slate-50 border-slate-200 text-slate-700'
                    : 'bg-[#090f1d] border-slate-800 text-slate-300'
                }`}
              >
                <li>
                  • Kaynak Proje:{' '}
                  <strong className="font-mono">{pendingRestoreBackup.sourceProjectId}</strong>
                </li>
                <li>
                  • Kurum Birimi: <strong>{pendingRestoreBackup.counts.units}</strong>
                </li>
                <li>
                  • Yetkili Yönetici:{' '}
                  <strong>{pendingRestoreBackup.counts.authorizedAdmins}</strong>
                </li>
                <li>
                  • Nöbet / İzin Kaydı:{' '}
                  <strong>{pendingRestoreBackup.counts.rosterNotes}</strong>
                </li>
                <li>
                  • Onay / İzin Talebi:{' '}
                  <strong>{pendingRestoreBackup.counts.leaveRequests}</strong>
                </li>
                <li>
                  • Duyuru ve Ekler:{' '}
                  <strong>{pendingRestoreBackup.counts.announcements}</strong>
                </li>
              </ul>
            </div>

            <div
              className={`px-4 py-3 border-t flex items-center justify-end gap-2 ${
                isLight ? 'border-slate-200 bg-slate-50/70' : 'border-slate-800 bg-[#090f1d]/70'
              }`}
            >
              <button
                type="button"
                onClick={() => setPendingRestoreBackup(null)}
                className={`h-9 px-3.5 rounded-xl border text-xs font-semibold cursor-pointer ${
                  isLight
                    ? 'bg-white hover:bg-slate-100 border-slate-300 text-slate-700'
                    : 'bg-slate-900 hover:bg-slate-800 border-slate-700 text-slate-200'
                }`}
              >
                İptal
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmRestoreBackup()}
                className="h-9 px-4 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-extrabold cursor-pointer"
              >
                Onayla ve Aktar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* EXPLICIT CONFIRMATION DIALOG BEFORE MODIFYING GOOGLE DRIVE */}
      {driveConfirmAction && (
        <div
          className="fixed inset-0 z-[130] flex items-center justify-center p-4 bg-slate-950/75"
          role="dialog"
          aria-modal="true"
          aria-labelledby="drive-confirm-title"
        >
          <div
            className={`w-full max-w-md rounded-2xl border shadow-2xl overflow-hidden ${
              isLight
                ? 'bg-white border-slate-200 text-slate-900'
                : 'bg-[#0e1525] border-slate-700 text-slate-100'
            }`}
          >
            <div
              className={`px-4 py-3 border-b flex items-center justify-between gap-2 ${
                isLight ? 'border-slate-200' : 'border-slate-800'
              }`}
            >
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0" />
                <h4 id="drive-confirm-title" className="text-sm font-extrabold">
                  Google Drive İşlem Onayı
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setDriveConfirmAction(null)}
                aria-label="Kapat"
                className={`w-7 h-7 rounded-lg flex items-center justify-center cursor-pointer ${
                  isLight ? 'hover:bg-slate-100 text-slate-500' : 'hover:bg-slate-800 text-slate-400'
                }`}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-3 text-xs leading-relaxed">
              {driveConfirmAction.type === 'upload_and_publish' ? (
                <>
                  <p>
                    Onayladığınızda <strong>{driveEmail || 'bağlı Google Drive'}</strong> hesabınızda
                    aşağıdaki işlemler gerçekleştirilecektir:
                  </p>
                  <ul
                    className={`space-y-1.5 p-3 rounded-xl border text-[11.5px] ${
                      isLight
                        ? 'bg-slate-50 border-slate-200 text-slate-700'
                        : 'bg-[#090f1d] border-slate-800 text-slate-300'
                    }`}
                  >
                    <li>
                      • Klasör: <strong>{DRIVE_APK_FOLDER_NAME}</strong> (yoksa oluşturulur)
                    </li>
                    <li>
                      • Dosya: <strong>{DRIVE_APK_FILE_NAME}</strong> (varsa güncel paketle
                      değiştirilir)
                    </li>
                    <li>
                      • Paylaşım İzni: <strong>Bağlantıya sahip herkes görüntüleyebilir</strong>{' '}
                      (Android cihazların indirilebilmesi için)
                    </li>
                    <li>
                      • Canlı Yayın: <strong>{publishVersion || LOCAL_APP_VERSION}</strong> sürümü
                      tüm cihazlara güncelleme olarak gönderilir
                    </li>
                  </ul>
                </>
              ) : (
                <>
                  <p>
                    Seçtiğiniz <strong>{driveConfirmAction.file.name}</strong> dosyasının tüm
                    personel telefonlarından indirilebilmesi için Google Drive paylaşım izni
                    güncellenecektir:
                  </p>
                  <div
                    className={`p-3 rounded-xl border text-[11.5px] ${
                      isLight
                        ? 'bg-slate-50 border-slate-200 text-slate-700'
                        : 'bg-[#090f1d] border-slate-800 text-slate-300'
                    }`}
                  >
                    • Paylaşım İzni: <strong>Bağlantıya sahip herkes görüntüleyebilir</strong>
                  </div>
                </>
              )}
            </div>

            <div
              className={`px-4 py-3 border-t flex items-center justify-end gap-2 ${
                isLight ? 'border-slate-200 bg-slate-50/70' : 'border-slate-800 bg-[#090f1d]/70'
              }`}
            >
              <button
                type="button"
                onClick={() => setDriveConfirmAction(null)}
                className={`h-9 px-3.5 rounded-xl border text-xs font-semibold cursor-pointer ${
                  isLight
                    ? 'bg-white hover:bg-slate-100 border-slate-300 text-slate-700'
                    : 'bg-slate-900 hover:bg-slate-800 border-slate-700 text-slate-200'
                }`}
              >
                İptal
              </button>
              <button
                type="button"
                onClick={() => void executeConfirmedDriveAction()}
                className="h-9 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold cursor-pointer"
              >
                {driveConfirmAction.type === 'upload_and_publish'
                  ? "Onayla ve Drive'a Yükle"
                  : 'Onayla ve Bağlantıyı Kullan'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
