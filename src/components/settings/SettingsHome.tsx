import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { TrainingDocsSheet } from '../TrainingDocsSheet';
import { PulseSheet } from '../PulseSheet';
import { hasAnsweredThisMonth } from '../../services/pulseService';
import {
  AlarmClock,
  ArrowLeftRight,
  Building2,
  CalendarDays,
  CalendarHeart,
  Clock,
  Database,
  FileText,
  Globe,
  GraduationCap,
  Home,
  HeartPulse,
  Info,
  KeyRound,
  LogOut,
  MapPin,
  MessageSquarePlus,
  NotebookPen,
  Palette,
  PenTool,
  RefreshCw,
  Scale,
  ShieldCheck,
  ClipboardList,
} from 'lucide-react';
import type { AppSettings } from '../../types';
import type { SettingsSubPage } from '../SettingsTab';
import { formatSyncTimeHM, loadLastSyncTimestamp } from '../../storage';
import { getThemePreset } from '../../themes';
import {
  DEFAULT_WEATHER_CITY,
} from '../../utils/weather';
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
  onOpenHandover?: () => void;
  onOpenShiftDebts?: () => void;
  onOpenCommonFreeDays?: () => void;
  onOpenControlCenter?: () => void;
  /** Aylık nabız anketi için birim; yoksa satır çizilmez */
  pulseUnitId?: string | null;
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
  onOpenHandover,
  onOpenShiftDebts,
  onOpenCommonFreeDays,
  onOpenControlCenter,
  pulseUnitId,
  onResync,
  onSwitchToAdminMode,
  onSignOut,
}) => {
  const [confirmSignOut, setConfirmSignOut] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [docsOpen, setDocsOpen] = useState(false);
  const [pulseOpen, setPulseOpen] = useState(false);
  const { states } = useDevicePermissions();

  const lastSync = formatSyncTimeHM(loadLastSyncTimestamp());
  const alarmOn = isShiftAlarmOn(settings);
  const alarmBlocked = alarmOn && ['needs-new-apk', 'needs-permission'].includes(getAlarmSupport());
  const openPermissions = Object.values(states).filter((s) => s === 'granted').length;
  const icon = (Icon: typeof Clock) => <Icon className="w-5 h-5" />;
  const muted = isLight ? 'text-slate-500' : 'text-slate-400';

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
              label="Nöbet başlangıcım"
              onClick={() => onOpen('reference')}
            />
          )}
          <SettingsRow
            isLight={isLight}
            icon={icon(NotebookPen)}
            label="İzin, takas ve notlar"
            value={countOrNothing(counts.notes)}
            onClick={() => onOpen('notes')}
          />
          {onOpenSwapBoard && (
            <SettingsRow isLight={isLight} icon={icon(ArrowLeftRight)} label="Nöbet takas panosu" onClick={onOpenSwapBoard} />
          )}
          {onOpenHandover && (
            <SettingsRow isLight={isLight} icon={icon(ClipboardList)} label="Devir-teslim notları" onClick={onOpenHandover} />
          )}
          {onOpenShiftDebts && (
            <SettingsRow isLight={isLight} icon={icon(Scale)} label="Nöbet borç defteri" onClick={onOpenShiftDebts} />
      )}
          {onOpenCommonFreeDays && (
            <SettingsRow isLight={isLight} icon={icon(CalendarHeart)} label="Ortak boş günler" onClick={onOpenCommonFreeDays} />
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
          <SettingsRow isLight={isLight} icon={icon(GraduationCap)} label="Eğitim ve belgelerim" onClick={() => setDocsOpen(true)} />
        </SettingsGroup>
      )}
      {/* Pencereler Ayarlar kartının içinde sıkışmasın, ekrana göre açılsın */}
      {docsOpen && createPortal(<TrainingDocsSheet isLight={isLight} onClose={() => setDocsOpen(false)} />, document.body)}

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
            icon={icon(MapPin)}
            label="Konum"
            value={settings.weatherCity || DEFAULT_WEATHER_CITY}
            onClick={() => onOpen('location')}
          />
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
            hint={lastSync ? `Son yenileme ${lastSync}` : undefined}
            isAction
            onClick={onResync}
            disabled={resyncing}
          />
        )}
        <SettingsRow isLight={isLight} icon={icon(Database)} label="Yedekleme ve sıfırlama" onClick={() => onOpen('backup')} />
        {pulseUnitId && !isAdminMode && !isPreview && (
          <SettingsRow
            isLight={isLight}
            icon={icon(HeartPulse)}
            label="Aylık nabız anketi"
            value={hasAnsweredThisMonth() ? 'Yanıtladın' : 'Üç soru'}
            onClick={() => setPulseOpen(true)}
          />
        )}
        {pulseOpen &&
          pulseUnitId &&
          createPortal(<PulseSheet unitId={pulseUnitId} isLight={isLight} onClose={() => setPulseOpen(false)} />, document.body)}
        <SettingsRow
          isLight={isLight}
          icon={icon(MessageSquarePlus)}
          label="Öneri veya hata bildir"
          onClick={() => onOpen('feedback')}
        />
        {!isPreview && (
          <SettingsRow
            isLight={isLight}
            icon={icon(ShieldCheck)}
            label="Gizlilik ve KVKK"
            onClick={() => onOpen('privacy')}
          />
        )}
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
