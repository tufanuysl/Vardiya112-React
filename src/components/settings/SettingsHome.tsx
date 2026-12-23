import React, { useState } from 'react';
import {
  AlarmClock,
  ArrowLeftRight,
  Building2,
  CalendarDays,
  Clock,
  Database,
  FileText,
  Globe,
  Home,
  Info,
  KeyRound,
  Loader2,
  LocateFixed,
  LogOut,
  MapPin,
  MessageSquarePlus,
  NotebookPen,
  Palette,
  PenTool,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import type { AppSettings } from '../../types';
import type { SettingsSubPage } from '../SettingsTab';
import { getThemePreset } from '../../themes';
import {
  findNearestProvinceByCoords,
  DEFAULT_WEATHER_CITY,
  TURKISH_PROVINCES,
} from '../../utils/weather';
import { requestCurrentLocation } from '../../services/permissions/permissionService';
import { isOutdatedApkShell } from '../../services/platform/nativeShell';
import { getAlarmSupport } from '../../services/notifications/shiftAlarmService';
import { InstallAppRows } from './InstallAppRows';
import { formatLead, isShiftAlarmOn } from './AlarmSettings';
import { useDevicePermissions } from './PermissionSettings';
import { SettingsGroup, SettingsNotice, SettingsRow, SettingsSegment, SettingsSwitch } from './SettingsUi';

export interface SettingsHomeProps {
  settings: AppSettings;
  isLight: boolean;
  isAdminMode: boolean;
  isPreview: boolean;
  person: { name: string; detail: string; initials: string; avatarClass: string };
  shiftSummary: string;
  counts: { petitions: number; signatures: number; notes: number };
  showReference: boolean;
  versionLabel: string;
  updateAvailable: boolean;
  resyncing: boolean;
  signOutLabel: string;
  onOpen: (page: SettingsSubPage) => void;
  onUpdateSettings: (next: AppSettings) => void;
  onFeedback: (title: string, message: string) => void;
  onGetNewApk: () => void;
  onDownloadApk: () => void;
  onOpenSwapBoard?: () => void;
  onOpenControlCenter?: () => void;
  onResync?: () => void;
  onSwitchToAdminMode?: () => void;
  onSignOut?: () => Promise<void> | void;
}

const countOrNothing = (n: number) => (n > 0 ? n : undefined);

export const SettingsHome: React.FC<SettingsHomeProps> = ({
  settings,
  isLight,
  isAdminMode,
  isPreview,
  person,
  shiftSummary,
  counts,
  showReference,
  versionLabel,
  updateAvailable,
  resyncing,
  signOutLabel,
  onOpen,
  onUpdateSettings,
  onFeedback,
  onGetNewApk,
  onDownloadApk,
  onOpenSwapBoard,
  onOpenControlCenter,
  onResync,
  onSwitchToAdminMode,
  onSignOut,
}) => {
  const [locating, setLocating] = useState(false);
  const [confirmSignOut, setConfirmSignOut] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const { states } = useDevicePermissions();

  const alarmOn = isShiftAlarmOn(settings);
  const alarmBlocked = alarmOn && ['needs-new-apk', 'needs-permission'].includes(getAlarmSupport());
  const openPermissions = Object.values(states).filter((s) => s === 'granted').length;
  const icon = (Icon: typeof Clock) => <Icon className="w-5 h-5" />;
  const muted = isLight ? 'text-slate-500' : 'text-slate-400';

  const locate = async () => {
    setLocating(true);
    try {
      const coords = await requestCurrentLocation(15000, false);
      const nearest = findNearestProvinceByCoords(coords.lat, coords.lng);
      onUpdateSettings({
        ...settings,
        weatherCity: nearest.name,
        autoThemeLat: coords.lat,
        autoThemeLng: coords.lng,
      });
      onFeedback('Konum bulundu', `${nearest.name} seçildi.`);
    } catch (err: unknown) {
      onFeedback('Konum alınamadı', err instanceof Error ? err.message : 'Listeden ilini seçebilirsin.');
    } finally {
      setLocating(false);
    }
  };

  const signOut = async () => {
    setSigningOut(true);
    try {
      await onSignOut?.();
    } finally {
      setSigningOut(false);
      setConfirmSignOut(false);
    }
  };

  const personBody = (
    <>
      <span
        className={`w-12 h-12 rounded-2xl font-extrabold text-base flex items-center justify-center shrink-0 ${person.avatarClass}`}
        aria-hidden="true"
      >
        {person.initials}
      </span>
      <span className="flex-1 min-w-0">
        <span className="block text-base font-extrabold leading-tight truncate">{person.name}</span>
        <span className={`block text-[13px] mt-0.5 truncate ${muted}`}>{person.detail}</span>
        <span className={`block text-xs mt-0.5 ${muted}`}>{shiftSummary}</span>
      </span>
    </>
  );
  const personClass = `w-full rounded-2xl border p-4 flex items-center gap-3.5 text-left ${
    isLight ? 'bg-white border-slate-200' : 'bg-slate-900/55 border-slate-800'
  }`;

  return (
    <div className="flex flex-col gap-6 pb-6 animate-fade-in">
      {isAdminMode || isPreview ? (
        <div className={personClass}>{personBody}</div>
      ) : (
        <button type="button" onClick={() => onOpen('profiles')} className={`${personClass} cursor-pointer`}>
          {personBody}
          <span className={`text-[13px] font-semibold shrink-0 ${muted}`}>Düzenle</span>
        </button>
      )}

      {isOutdatedApkShell() && !isPreview && (
        <SettingsNotice
          isLight={isLight}
          title="Yeni APK gerekiyor"
          text="Alarm, konum, kamera ve dosya paylaşma bu APK'da yok. Yeni APK'yı üstüne kur; kayıtların silinmez."
          actionLabel="Yeni APK'yı al"
          onAction={onGetNewApk}
        />
      )}

      {isAdminMode ? (
        <SettingsGroup title="Yönetim" isLight={isLight}>
          {onOpenControlCenter && (
            <SettingsRow isLight={isLight} icon={icon(Building2)} label="Kontrol Merkezi" onClick={onOpenControlCenter} />
          )}
          <SettingsRow isLight={isLight} icon={icon(Clock)} label="Nöbet referansı" onClick={() => onOpen('reference')} />
          <SettingsRow
            isLight={isLight}
            icon={icon(PenTool)}
            label="İmzalarım"
            value={countOrNothing(counts.signatures)}
            onClick={() => onOpen('signatures')}
          />
          {counts.notes > 0 && (
            <SettingsRow
              isLight={isLight}
              icon={icon(NotebookPen)}
              label="Nöbet değişimi ve notlar"
              value={counts.notes}
              onClick={() => onOpen('notes')}
            />
          )}
        </SettingsGroup>
      ) : (
        <SettingsGroup title="Nöbet işlemlerim" isLight={isLight}>
          {showReference && (
            <SettingsRow
              isLight={isLight}
              icon={icon(Clock)}
              label="Nöbet referansı ve saatler"
              onClick={() => onOpen('reference')}
            />
          )}
          <SettingsRow
            isLight={isLight}
            icon={icon(NotebookPen)}
            label="Nöbet değişimi ve notlar"
            value={countOrNothing(counts.notes)}
            onClick={() => onOpen('notes')}
          />
          {onOpenSwapBoard && (
            <SettingsRow isLight={isLight} icon={icon(ArrowLeftRight)} label="Nöbet takas panosu" onClick={onOpenSwapBoard} />
          )}
          <SettingsRow
            isLight={isLight}
            icon={icon(FileText)}
            label="Dilekçelerim"
            value={countOrNothing(counts.petitions)}
            onClick={() => onOpen('petitions')}
          />
          <SettingsRow
            isLight={isLight}
            icon={icon(PenTool)}
            label="İmzalarım"
            value={countOrNothing(counts.signatures)}
            onClick={() => onOpen('signatures')}
          />
        </SettingsGroup>
      )}

      {!isPreview && (
        <SettingsGroup title={isAdminMode ? 'Telefon' : 'Hatırlatma ve telefon'} isLight={isLight}>
          {!isAdminMode && (
            <SettingsRow
              isLight={isLight}
              icon={icon(AlarmClock)}
              label="Alarm ve hatırlatma"
              value={!alarmOn ? 'Kapalı' : alarmBlocked ? 'Çalmıyor' : formatLead(settings.reminderMinutesBefore ?? 30)}
              alert={alarmBlocked}
              onClick={() => onOpen('alarms')}
            />
          )}
          {!isAdminMode && (
            <SettingsRow
              isLight={isLight}
              icon={icon(CalendarDays)}
              label="Telefon takvimine ekle"
              onClick={() => onOpen('calendar-link')}
            />
          )}
          <SettingsRow
            isLight={isLight}
            icon={icon(KeyRound)}
            label="Telefon izinleri"
            value={`${openPermissions}/4 açık`}
            onClick={() => onOpen('permissions')}
          />
        </SettingsGroup>
      )}

      <SettingsGroup title="Görünüm" isLight={isLight}>
        <SettingsRow
          isLight={isLight}
          icon={icon(Palette)}
          label="Tema"
          value={settings.autoThemeEnabled ? 'Otomatik' : getThemePreset(settings.theme).name}
          onClick={() => onOpen('themes')}
        />
        <SettingsRow isLight={isLight} icon={icon(MapPin)} label="Konum">
          <span className="flex items-center shrink-0">
            <button
              type="button"
              disabled={locating}
              onClick={() => void locate()}
              aria-label="İli konumdan bul"
              title="İli konumdan bul"
              className={`w-11 h-11 rounded-xl flex items-center justify-center cursor-pointer disabled:opacity-60 ${
                isLight ? 'text-sky-700 hover:bg-sky-50' : 'text-sky-300 hover:bg-sky-500/10'
              }`}
            >
              {locating ? <Loader2 className="w-5 h-5 animate-spin" /> : <LocateFixed className="w-5 h-5" />}
            </button>
            <select
              value={settings.weatherCity || DEFAULT_WEATHER_CITY}
              onChange={(e) => onUpdateSettings({ ...settings, weatherCity: e.target.value })}
              aria-label="Bulunduğun il"
              className={`h-10 px-2.5 rounded-xl text-[13px] font-semibold border outline-none cursor-pointer max-w-[128px] ${
                isLight
                  ? 'bg-slate-50 border-slate-200 text-slate-900'
                  : 'bg-slate-800 border-slate-700 text-white'
              }`}
            >
              {TURKISH_PROVINCES.map((prov) => (
                <option key={prov.plate} value={prov.name} className="bg-slate-900 text-white">
                  {prov.name}
                </option>
              ))}
            </select>
          </span>
        </SettingsRow>
        {!isAdminMode && (
          <SettingsRow isLight={isLight} icon={icon(Home)} label="Açılış sayfası">
            <SettingsSegment
              isLight={isLight}
              label="Açılış sayfası"
              options={[
                { value: 'home', label: 'Nöbet' },
                { value: 'calendar', label: 'Takvim' },
              ]}
              value={settings.defaultStartTab === 'calendar' ? 'calendar' : 'home'}
              onChange={(tab) =>
                onUpdateSettings({ ...settings, defaultStartTab: tab === 'calendar' ? 'calendar' : 'home' })
              }
            />
          </SettingsRow>
        )}
        <SettingsRow
          isLight={isLight}
          icon={icon(Globe)}
          label="3D dünya"
          hint="Kapatırsan pil daha az harcanır"
        >
          <SettingsSwitch
            isLight={isLight}
            checked={!settings.disable3DAnimation}
            label="3D dünya"
            onToggle={() => onUpdateSettings({ ...settings, disable3DAnimation: !settings.disable3DAnimation })}
          />
        </SettingsRow>
      </SettingsGroup>

      <SettingsGroup title="Uygulama" isLight={isLight}>
        {onResync && (
          <SettingsRow
            isLight={isLight}
            icon={<RefreshCw className={`w-5 h-5 ${resyncing ? 'animate-spin' : ''}`} />}
            label={resyncing ? 'Veriler yenileniyor' : 'Verileri yenile'}
            isAction
            onClick={onResync}
            disabled={resyncing}
          />
        )}
        <SettingsRow isLight={isLight} icon={icon(Database)} label="Yedekleme ve sıfırlama" onClick={() => onOpen('backup')} />
        <SettingsRow
          isLight={isLight}
          icon={icon(MessageSquarePlus)}
          label="Öneri veya hata bildir"
          onClick={() => onOpen('feedback')}
        />
        <SettingsRow
          isLight={isLight}
          icon={icon(Info)}
          label="Hakkında ve güncelleme"
          value={updateAvailable ? 'Güncelleme var' : versionLabel}
          alert={updateAvailable}
          onClick={() => onOpen('about')}
        />
        <InstallAppRows isLight={isLight} onDownloadApk={onDownloadApk} />
      </SettingsGroup>

      {(onSwitchToAdminMode || onSignOut) && (
        <SettingsGroup title="Oturum" isLight={isLight}>
          {onSwitchToAdminMode && !isAdminMode && (
            <SettingsRow
              isLight={isLight}
              icon={icon(ShieldCheck)}
              label="Yönetici paneline geç"
              tone="admin"
              onClick={onSwitchToAdminMode}
            />
          )}
          {onSignOut && !confirmSignOut && (
            <SettingsRow
              isLight={isLight}
              icon={icon(LogOut)}
              label="Oturumu kapat"
              hint={signOutLabel}
              tone="danger"
              onClick={() => setConfirmSignOut(true)}
            />
          )}
          {onSignOut && confirmSignOut && (
            <div className="p-4">
              <p className="text-sm font-semibold">Oturumu kapatmak istiyor musun?</p>
              <p className={`text-[13px] mt-1 leading-snug ${muted}`}>
                Bu telefondaki nöbet alarmların da silinir; yeniden girince kurulur.
              </p>
              <div className="grid grid-cols-2 gap-2 mt-3">
                <button
                  type="button"
                  disabled={signingOut}
                  onClick={() => setConfirmSignOut(false)}
                  className={`h-11 rounded-xl border text-sm font-bold cursor-pointer ${
                    isLight ? 'bg-white border-slate-300 text-slate-800' : 'bg-slate-800 border-slate-700 text-white'
                  }`}
                >
                  Vazgeç
                </button>
                <button
                  type="button"
                  disabled={signingOut}
                  onClick={() => void signOut()}
                  className="h-11 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-sm font-bold cursor-pointer disabled:opacity-60"
                >
                  {signingOut ? 'Kapatılıyor' : 'Oturumu kapat'}
                </button>
              </div>
            </div>
          )}
        </SettingsGroup>
      )}
    </div>
  );
};
