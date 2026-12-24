import React, { useEffect, useMemo, useState } from 'react';
import { CloudSun, Loader2, LocateFixed, MapPinned, Navigation, Share2, Sunrise, Trash2 } from 'lucide-react';
import type { AppSettings, NoteItem, RefRecord } from '../../types';
import { calculateSunTimes } from '../../themes';
import {
  DEFAULT_WEATHER_CITY,
  fetchShiftForecast,
  TURKISH_PROVINCES,
  type ShiftForecast,
} from '../../utils/weather';
import {
  distanceKm,
  findMyProvince,
  getWorkplace,
  LocationDeclinedError,
  provinceSettings,
  readMyLocation,
  saveWorkplace,
} from '../../services/location/locationService';
import { findNextUpcomingShiftForUser, getShiftEndDate } from '../../services/notifications/shiftAlarmService';
import { openExternalSystemUrl } from '../../services/platform/platformService';
import { shareTextOrCopy } from '../../services/share/shareService';
import { SettingsGroup, SettingsRow } from './SettingsUi';

const formatKm = (km: number) =>
  km < 1 ? `${Math.round(km * 1000)} m` : `${km.toLocaleString('tr-TR', { maximumFractionDigits: km < 10 ? 1 : 0 })} km`;

const forecastText = (f: ShiftForecast) =>
  `${f.temp}°, ${f.label.toLocaleLowerCase('tr-TR')}, yağış %${f.rainPercent}, rüzgâr ${f.windKmh} km/sa`;

type Busy = 'city' | 'distance' | 'workplace' | 'share';

/** İl, gün doğumu, nöbet saatinin havası ve iş yeri. Konum yalnız düğmeye basılınca okunur. */
export const LocationSettings: React.FC<{
  settings: AppSettings;
  refHistory: RefRecord[];
  notes: NoteItem[];
  isLight: boolean;
  isAdminMode: boolean;
  onUpdateSettings: (next: AppSettings) => void;
  onFeedback: (title: string, message: string) => void;
  onOpenPrivacy: () => void;
}> = ({ settings, refHistory, notes, isLight, isAdminMode, onUpdateSettings, onFeedback, onOpenPrivacy }) => {
  const [busy, setBusy] = useState<Busy | null>(null);
  const [workplace, setWorkplace] = useState(getWorkplace);
  const [distance, setDistance] = useState<number | null>(null);
  const [forecast, setForecast] = useState<Array<ShiftForecast | null> | null>(null);
  const [forecastFailed, setForecastFailed] = useState(false);

  const city = settings.weatherCity || DEFAULT_WEATHER_CITY;
  const place = provinceSettings(city);
  const sun = calculateSunTimes(new Date(), place.autoThemeLat, place.autoThemeLng);
  const shift = useMemo(
    () => (isAdminMode ? null : findNextUpcomingShiftForUser(settings, refHistory, notes)),
    [settings, refHistory, notes, isAdminMode]
  );
  const shiftStart = shift?.shiftStartDT.getTime();
  const shiftEnd = shift && getShiftEndDate(shift).getTime();

  useEffect(() => {
    if (!shiftStart || !shiftEnd) return;
    let active = true;
    setForecast(null);
    setForecastFailed(false);
    fetchShiftForecast(city, [new Date(shiftStart), new Date(shiftEnd)])
      .then((result) => {
        if (!active) return;
        if (result[0]) setForecast(result);
        else setForecastFailed(true);
      })
      .catch(() => active && setForecastFailed(true));
    return () => {
      active = false;
    };
  }, [city, shiftStart, shiftEnd]);

  const run = async (kind: Busy, action: () => Promise<void>) => {
    if (busy) return;
    setBusy(kind);
    try {
      await action();
    } catch (err: unknown) {
      onFeedback(
        err instanceof LocationDeclinedError ? 'Konum kullanılmadı' : 'Konum alınamadı',
        err instanceof Error ? err.message : 'İlini listeden seçebilirsin.'
      );
    } finally {
      setBusy(null);
    }
  };

  const findCity = () =>
    run('city', async () => {
      const found = await findMyProvince();
      onUpdateSettings({ ...settings, ...found });
      onFeedback('Konum bulundu', `${found.weatherCity} seçildi.`);
    });

  const measure = () =>
    run('distance', async () => {
      if (!workplace) return;
      const here = await readMyLocation(true);
      setDistance(distanceKm(here, workplace));
    });

  const rememberWorkplace = () =>
    run('workplace', async () => {
      const here = await readMyLocation(true);
      saveWorkplace(here);
      setWorkplace(getWorkplace());
      setDistance(null);
      onFeedback('İş yerin kaydedildi', 'Yalnız bu telefonda duruyor.');
    });

  const shareHere = () =>
    run('share', async () => {
      const here = await readMyLocation(true);
      const link = `https://maps.google.com/?q=${here.lat.toFixed(5)},${here.lng.toFixed(5)}`;
      const res = await shareTextOrCopy({ title: 'Konumum', text: `Şu an buradayım: ${link}` });
      if (res.method === 'clipboard') onFeedback('Konum bağlantısı kopyalandı', 'İstediğin kişiye yapıştırabilirsin.');
      if (!res.ok) onFeedback('Konum paylaşılamadı', 'Yeniden dene.');
    });

  const spinner = <Loader2 className="w-5 h-5 animate-spin" />;
  const muted = isLight ? 'text-slate-600' : 'text-slate-400';

  return (
    <div className="flex flex-col gap-5 pb-6 animate-fade-in">
      <SettingsGroup title="Bulunduğun il" isLight={isLight}>
        <SettingsRow isLight={isLight} label="İl">
          <select
            value={city}
            onChange={(e) => onUpdateSettings({ ...settings, ...provinceSettings(e.target.value) })}
            aria-label="Bulunduğun il"
            className={`h-11 px-2.5 rounded-xl text-sm font-semibold border outline-none cursor-pointer max-w-[170px] ${
              isLight ? 'bg-slate-50 border-slate-300 text-slate-900' : 'bg-slate-800 border-slate-700 text-white'
            }`}
          >
            {TURKISH_PROVINCES.map((prov) => (
              <option key={prov.plate} value={prov.name}>
                {prov.name}
              </option>
            ))}
          </select>
        </SettingsRow>
        <SettingsRow
          isLight={isLight}
          icon={busy === 'city' ? spinner : <LocateFixed className="w-5 h-5" />}
          label={busy === 'city' ? 'Konum bulunuyor' : 'Konumumdan bul'}
          isAction
          disabled={busy !== null}
          onClick={() => void findCity()}
        />
        <SettingsRow
          isLight={isLight}
          icon={<Sunrise className="w-5 h-5" />}
          label="Gün doğumu ve batımı"
          value={`${sun.sunriseText} – ${sun.sunsetText}`}
        />
      </SettingsGroup>

      {shift && (
        <SettingsGroup title="Sıradaki nöbetinde hava" isLight={isLight}>
          <SettingsRow
            isLight={isLight}
            icon={<CloudSun className="w-5 h-5" />}
            label={`${shift.displayDate}, ${shift.shiftStartHHMM}`}
            hint={
              forecast?.[0]
                ? forecastText(forecast[0])
                : forecastFailed
                ? 'Tahmin alınamadı. İnternetini kontrol edip sayfayı yeniden aç.'
                : 'Tahmin alınıyor'
            }
          />
          {forecast?.[1] && (
            <SettingsRow
              isLight={isLight}
              icon={<CloudSun className="w-5 h-5" />}
              label={`Çıkışta, ${shift.shiftEndHHMM}`}
              hint={forecastText(forecast[1])}
            />
          )}
        </SettingsGroup>
      )}

      <SettingsGroup title="İş yeri" isLight={isLight}>
        {workplace ? (
          <>
            <SettingsRow
              isLight={isLight}
              icon={busy === 'distance' ? spinner : <MapPinned className="w-5 h-5" />}
              label={busy === 'distance' ? 'Ölçülüyor' : 'Buradan uzaklığı'}
              hint="Kuş uçuşu"
              value={distance === null ? 'Ölç' : formatKm(distance)}
              isAction
              disabled={busy !== null}
              onClick={() => void measure()}
            />
            <SettingsRow
              isLight={isLight}
              icon={<Navigation className="w-5 h-5" />}
              label="Yol tarifi al"
              hint="Google Haritalar açılır"
              onClick={() =>
                void openExternalSystemUrl(
                  `https://www.google.com/maps/dir/?api=1&destination=${workplace.lat},${workplace.lng}`
                )
              }
            />
            <SettingsRow
              isLight={isLight}
              icon={<Trash2 className="w-5 h-5" />}
              label="İş yerini sil"
              tone="danger"
              onClick={() => {
                saveWorkplace(null);
                setWorkplace(null);
                setDistance(null);
              }}
            />
          </>
        ) : (
          <SettingsRow
            isLight={isLight}
            icon={busy === 'workplace' ? spinner : <MapPinned className="w-5 h-5" />}
            label={busy === 'workplace' ? 'Konum bulunuyor' : 'Şu an iş yerindeyim, kaydet'}
            hint="Sonra uzaklığını ve yol tarifini görürsün. Yalnız bu telefonda durur."
            isAction
            disabled={busy !== null}
            onClick={() => void rememberWorkplace()}
          />
        )}
      </SettingsGroup>

      <SettingsGroup title="Paylaşma" isLight={isLight}>
        <SettingsRow
          isLight={isLight}
          icon={busy === 'share' ? spinner : <Share2 className="w-5 h-5" />}
          label="Şu anki konumumu gönder"
          hint="Kime göndereceğini sen seçersin; canlı takip yapılmaz"
          isAction
          disabled={busy !== null}
          onClick={() => void shareHere()}
        />
      </SettingsGroup>

      <p className={`px-1 text-[13px] leading-snug ${muted}`}>
        Konumun yalnız düğmeye bastığında okunur ve sunucuya gönderilmez.{' '}
        <button type="button" onClick={onOpenPrivacy} className="font-bold underline underline-offset-2 cursor-pointer">
          İzni yönet
        </button>
      </p>
    </div>
  );
};
