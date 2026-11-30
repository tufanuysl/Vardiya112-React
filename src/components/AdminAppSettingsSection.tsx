import React, { useState } from 'react';
import {
  Activity,
  Bell,
  CheckCircle2,
  ChevronDown,
  MapPin,
  Moon,
  Palette,
  Sun,
} from 'lucide-react';
import { AppSettings } from '../types';
import { THEME_PRESETS, calculateSunTimes, isLightTheme } from '../themes';
import {
  DEFAULT_WEATHER_CITY,
  TURKISH_PROVINCES,
  findNearestProvinceByCoords,
} from '../utils/weather';
import { requestCurrentLocation } from '../utils/nativeBridge';
import { requestSystemNotificationPermission } from './ToastNotification';
import { APP_VERSION_LABEL } from './DeveloperInfoModal';
import { DeveloperFeedbackCard } from './DeveloperFeedbackCard';
import { runBuiltInTests } from '../shiftEngine';

interface AdminAppSettingsSectionProps {
  settings: AppSettings;
  isLight: boolean;
  isSuperAdmin?: boolean;
  senderDefaultName?: string;
  unitName?: string;
  onUpdateSettings?: (s: AppSettings) => void;
  onTriggerToast: (title: string, message: string) => void;
}

export const AdminAppSettingsSection: React.FC<AdminAppSettingsSectionProps> = ({
  settings,
  isLight,
  isSuperAdmin = false,
  senderDefaultName = '',
  unitName = '',
  onUpdateSettings,
  onTriggerToast,
}) => {
  const [locatingSun, setLocatingSun] = useState(false);
  const [showDiagnosticsTests, setShowDiagnosticsTests] = useState(false);
  const [testResults, setTestResults] = useState<string[]>([]);
  const [notifPermission, setNotifPermission] = useState<string>(() => {
    if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
    return Notification.permission;
  });

  const sunTimes = calculateSunTimes(new Date(), settings.autoThemeLat, settings.autoThemeLng);
  const darkThemes = THEME_PRESETS.filter((t) => !t.isLight);
  const lightThemes = THEME_PRESETS.filter((t) => t.isLight);

  const cardSurface = isLight
    ? 'bg-white border-slate-200/90'
    : 'bg-[#0e1525]/90 border-slate-800/85';
  const mutedText = isLight ? 'text-slate-500' : 'text-slate-400';

  const applySettings = (patch: Partial<AppSettings>, feedbackTitle?: string, feedbackMsg?: string) => {
    if (!onUpdateSettings) return;
    onUpdateSettings({ ...settings, ...patch });
    if (feedbackTitle && feedbackMsg) {
      onTriggerToast(feedbackTitle, feedbackMsg);
    }
  };

  return (
    <div className="space-y-6 animate-fade-in">
      <div>
        <h3 className="text-base font-bold">Uygulama Ayarları</h3>
        <p className={`text-xs mt-0.5 ${mutedText}`}>
          Görünüm teması, otomatik gün geçişi, konum ili ve nöbet hatırlatıcı tercihleri.
        </p>
      </div>

      {/* 1. THEME & APPEARANCE */}
      <section className={`p-4 sm:p-5 rounded-2xl border space-y-4 ${cardSurface}`}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Palette className="w-4 h-4 text-orange-500 shrink-0" />
            <div>
              <h4 className="text-sm font-bold">Görünüm ve Tema</h4>
              <p className={`text-xs ${mutedText}`}>
                Manuel tema seçin veya gün doğumu/batımına göre otomatik değiştirin.
              </p>
            </div>
          </div>

          <div
            className={`grid grid-cols-2 p-1 rounded-xl border shrink-0 ${
              isLight ? 'bg-slate-100 border-slate-200' : 'bg-[#080d18] border-slate-800'
            }`}
          >
            <button
              type="button"
              onClick={() =>
                applySettings({ autoThemeEnabled: false }, 'Tema Modu', 'Manuel tema seçimi aktif.')
              }
              className={`h-8 px-3 rounded-lg text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
                !settings.autoThemeEnabled
                  ? 'bg-gradient-to-r from-orange-600 to-amber-500 text-white shadow-[0_0_16px_-4px_rgba(249,115,22,0.5)]'
                  : mutedText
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
                  'Gün doğumu ve batımına göre otomatik geçiş açıldı.'
                );
              }}
              className={`h-8 px-3 rounded-lg text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
                settings.autoThemeEnabled
                  ? 'bg-gradient-to-r from-orange-600 to-amber-500 text-white shadow-[0_0_16px_-4px_rgba(249,115,22,0.5)]'
                  : mutedText
              }`}
            >
              Gün Işığı
            </button>
          </div>
        </div>

        {!settings.autoThemeEnabled ? (
          <div className="space-y-4">
            <div className="space-y-2">
              <div className={`text-xs font-semibold flex items-center gap-1.5 ${mutedText}`}>
                <Moon className="w-3.5 h-3.5 text-amber-400" />
                <span>Koyu Temalar</span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {darkThemes.map((tp) => {
                  const selected = (settings.theme || 'dark') === tp.id;
                  return (
                    <button
                      key={tp.id}
                      type="button"
                      onClick={() =>
                        applySettings(
                          { theme: tp.id, autoThemeEnabled: false },
                          'Tema Güncellendi',
                          `${tp.name} uygulandı.`
                        )
                      }
                      className={`p-3 rounded-xl border text-left space-y-2 transition cursor-pointer ${
                        selected
                          ? isLight
                            ? 'bg-orange-50 border-orange-400 text-slate-900'
                            : 'bg-orange-500/12 border-orange-500/60 text-white shadow-[0_0_20px_-6px_rgba(249,115,22,0.45)]'
                          : isLight
                          ? 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-800'
                          : 'bg-[#090f1d] hover:bg-slate-900 border-slate-800 text-slate-200'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <div className="flex items-center gap-1">
                          {tp.previewSwatches.map((hex, i) => (
                            <span
                              key={i}
                              className="w-3.5 h-3.5 rounded-full border border-white/25"
                              style={{ backgroundColor: hex }}
                            />
                          ))}
                        </div>
                        {selected && <CheckCircle2 className="w-4 h-4 text-orange-500 shrink-0" />}
                      </div>
                      <div>
                        <div className="text-xs font-bold truncate">{tp.name}</div>
                        <div className={`text-[11px] truncate ${mutedText}`}>{tp.subtitle}</div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <div className={`text-xs font-semibold flex items-center gap-1.5 ${mutedText}`}>
                <Sun className="w-3.5 h-3.5 text-amber-500" />
                <span>Açık Temalar</span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {lightThemes.map((tp) => {
                  const selected = (settings.theme || 'dark') === tp.id;
                  return (
                    <button
                      key={tp.id}
                      type="button"
                      onClick={() =>
                        applySettings(
                          { theme: tp.id, autoThemeEnabled: false },
                          'Tema Güncellendi',
                          `${tp.name} uygulandı.`
                        )
                      }
                      className={`p-3 rounded-xl border text-left space-y-2 transition cursor-pointer ${
                        selected
                          ? isLight
                            ? 'bg-orange-50 border-orange-400 text-slate-900'
                            : 'bg-orange-500/12 border-orange-500/60 text-white shadow-[0_0_20px_-6px_rgba(249,115,22,0.45)]'
                          : isLight
                          ? 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-800'
                          : 'bg-[#090f1d] hover:bg-slate-900 border-slate-800 text-slate-200'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <div className="flex items-center gap-1">
                          {tp.previewSwatches.map((hex, i) => (
                            <span
                              key={i}
                              className="w-3.5 h-3.5 rounded-full border border-slate-400/30"
                              style={{ backgroundColor: hex }}
                            />
                          ))}
                        </div>
                        {selected && <CheckCircle2 className="w-4 h-4 text-orange-500 shrink-0" />}
                      </div>
                      <div>
                        <div className="text-xs font-bold truncate">{tp.name}</div>
                        <div className={`text-[11px] truncate ${mutedText}`}>{tp.subtitle}</div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div
              className={`p-3.5 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                isLight ? 'bg-slate-50 border-slate-200' : 'bg-[#090f1d] border-slate-800'
              }`}
            >
              <div className="text-xs space-y-0.5">
                <div className="font-bold">
                  {sunTimes.isDaytime ? 'Gündüz Modu Aktif' : 'Gece Modu Aktif'}
                </div>
                <div className={`font-mono tabular-nums ${mutedText}`}>
                  Gün doğumu {sunTimes.sunriseText} · Gün batımı {sunTimes.sunsetText}
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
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
                  className={`h-9 px-3 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition cursor-pointer ${
                    isLight
                      ? 'bg-white hover:bg-slate-100 border-slate-300 text-slate-700'
                      : 'bg-slate-900 hover:bg-slate-800 border-slate-700 text-slate-200'
                  }`}
                >
                  <MapPin className="w-3.5 h-3.5 text-orange-500" />
                  <span>{locatingSun ? 'Alınıyor...' : 'GPS Konum'}</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className={`block text-xs font-semibold mb-1.5 ${mutedText}`}>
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
                  className={`w-full h-10 px-3 rounded-xl border text-xs font-semibold outline-none ${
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
                <label className={`block text-xs font-semibold mb-1.5 ${mutedText}`}>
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
                  className={`w-full h-10 px-3 rounded-xl border text-xs font-semibold outline-none ${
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

      {/* 2. LOCATION & SHIFT REMINDER */}
      <section className={`p-4 sm:p-5 rounded-2xl border space-y-4 ${cardSurface}`}>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label className="text-xs font-bold flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-orange-500 shrink-0" />
              <span>Bulunulan İl</span>
            </label>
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
                className={`flex-1 h-10 px-3 rounded-xl border text-xs font-semibold outline-none ${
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
                className={`h-10 px-3 rounded-xl border text-xs font-semibold inline-flex items-center gap-1 transition cursor-pointer shrink-0 ${
                  isLight
                    ? 'bg-slate-50 hover:bg-slate-100 border-slate-300 text-slate-700'
                    : 'bg-slate-900 hover:bg-slate-800 border-slate-700 text-slate-200'
                }`}
              >
                <MapPin className="w-3.5 h-3.5 text-orange-500" />
                <span>{locatingSun ? '...' : 'GPS'}</span>
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs font-bold flex items-center gap-1.5">
                <Bell className="w-3.5 h-3.5 text-orange-500 shrink-0" />
                <span>Nöbet Hatırlatıcı</span>
              </label>
              {notifPermission !== 'granted' && notifPermission !== 'unsupported' && (
                <button
                  type="button"
                  onClick={async () => {
                    const res = await requestSystemNotificationPermission();
                    setNotifPermission(res);
                    onTriggerToast(
                      'Bildirim İzni',
                      res === 'granted' ? 'Bildirimler etkinleştirildi.' : 'Tarayıcıdan izin verin.'
                    );
                  }}
                  className="text-xs font-semibold text-orange-500 hover:underline cursor-pointer"
                >
                  İzni Aç
                </button>
              )}
            </div>
            <div className="grid grid-cols-5 gap-1">
              {[
                { label: 'Kapalı', val: 0 },
                { label: '15 dk', val: 15 },
                { label: '30 dk', val: 30 },
                { label: '1 sa', val: 60 },
                { label: '2 sa', val: 120 },
              ].map((opt) => {
                const selected = (settings.reminderMinutesBefore ?? 30) === opt.val;
                return (
                  <button
                    key={opt.val}
                    type="button"
                    onClick={async () => {
                      if (opt.val > 0 && notifPermission === 'default') {
                        const res = await requestSystemNotificationPermission();
                        setNotifPermission(res);
                      }
                      applySettings(
                        { reminderMinutesBefore: opt.val },
                        'Hatırlatıcı',
                        opt.val === 0 ? 'Hatırlatıcı kapatıldı.' : `${opt.label} önce bildirim açık.`
                      );
                    }}
                    className={`h-10 rounded-xl text-xs font-semibold transition cursor-pointer ${
                      selected
                        ? opt.val === 0
                          ? 'bg-rose-600 text-white'
                          : 'bg-gradient-to-r from-orange-600 to-amber-500 text-white'
                        : isLight
                        ? 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                        : 'bg-slate-900 hover:bg-slate-800 text-slate-300 border border-slate-800'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* 3. SYSTEM INFO & CALCULATION ENGINE VERIFICATION */}
      <section className={`rounded-2xl border overflow-hidden ${cardSurface}`}>
        <div className="p-4 flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src="/vardiya112logo.png"
              alt="Vardiya 112"
              className="w-10 h-10 rounded-xl border border-orange-500/40 object-cover shrink-0"
            />
            <div className="min-w-0">
              <div className="text-sm font-extrabold truncate">Vardiya 112 · {APP_VERSION_LABEL}</div>
              <div className={`text-xs truncate ${mutedText}`}>
                Tufan UYSAL · Kütahya 112 Acil Çağrı Merkezi
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              if (!showDiagnosticsTests) {
                setTestResults(runBuiltInTests());
              }
              setShowDiagnosticsTests((v) => !v);
            }}
            className={`h-9 px-3 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition cursor-pointer shrink-0 ${
              isLight
                ? 'bg-slate-50 hover:bg-slate-100 border-slate-300 text-slate-700'
                : 'bg-slate-900 hover:bg-slate-800 border-slate-700 text-slate-200'
            }`}
          >
            <Activity className="w-3.5 h-3.5 text-orange-500" />
            <span>Hesaplama Doğrulaması</span>
            <ChevronDown
              className={`w-3.5 h-3.5 transition-transform ${
                showDiagnosticsTests ? 'rotate-180' : ''
              }`}
            />
          </button>
        </div>

        {showDiagnosticsTests && (
          <div
            className={`px-4 pb-4 pt-3 border-t space-y-1.5 ${
              isLight ? 'border-slate-200/80' : 'border-slate-800/80'
            }`}
          >
            {testResults.map((line, i) => (
              <div
                key={i}
                className={`text-[11px] font-mono px-2.5 py-1.5 rounded-lg ${
                  line.includes('✅') || line.includes('PASS') || line.includes('BAŞARILI')
                    ? isLight
                      ? 'bg-emerald-50 text-emerald-800'
                      : 'bg-emerald-950/35 text-emerald-300'
                    : isLight
                    ? 'bg-slate-50 text-slate-700'
                    : 'bg-slate-900 text-slate-300'
                }`}
              >
                {line}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 4. DEVELOPER FEEDBACK & HIDDEN-EMAIL NOTIFICATION SYSTEM */}
      <DeveloperFeedbackCard
        isLight={isLight}
        appRole="admin"
        senderDefaultName={senderDefaultName}
        unitName={unitName}
        isSuperAdmin={isSuperAdmin}
        showAdminInbox={isSuperAdmin}
        onTriggerToast={onTriggerToast}
      />
    </div>
  );
};
