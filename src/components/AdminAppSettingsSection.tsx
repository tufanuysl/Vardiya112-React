import React, { useState } from 'react';
import { Check, MapPin, Palette } from 'lucide-react';
import { AppSettings } from '../types';
import { THEME_PRESETS, calculateSunTimes, isLightTheme } from '../themes';
import {
  DEFAULT_WEATHER_CITY,
  TURKISH_PROVINCES,
  findNearestProvinceByCoords,
} from '../utils/weather';
import { requestCurrentLocation } from '../utils/nativeBridge';
import { DeveloperFeedbackCard } from './DeveloperFeedbackCard';
import type { AppUpdateState } from '../hooks/useAppUpdate';
import { getEffectiveLocalAppVersion } from '../services/appUpdateService';

interface AdminAppSettingsSectionProps {
  settings: AppSettings;
  isLight: boolean;
  senderDefaultName?: string;
  unitName?: string;
  appUpdate?: AppUpdateState;
  onUpdateSettings?: (s: AppSettings) => void;
  onTriggerToast: (title: string, message: string) => void;
}

export const AdminAppSettingsSection: React.FC<AdminAppSettingsSectionProps> = ({
  settings,
  isLight,
  senderDefaultName = '',
  unitName = '',
  appUpdate,
  onUpdateSettings,
  onTriggerToast,
}) => {
  const [locatingSun, setLocatingSun] = useState(false);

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

  return (
    <div className="max-w-5xl space-y-3 sm:space-y-5 animate-fade-in">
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
