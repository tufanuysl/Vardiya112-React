import React, { useEffect, useState } from 'react';
import { AlarmClock, Play, Smartphone } from 'lucide-react';
import type { AppSettings, NoteItem, RefRecord } from '../../types';
import {
  findNextUpcomingShiftForUser,
  getAlarmSupport,
  getPhoneAlarmSyncState,
  isClockAlarmUseful,
  openDeviceNativeAlarmClock,
  PHONE_ALARM_SYNC_EVENT,
  playTestAlarm,
} from '../../services/notifications/shiftAlarmService';
import {
  getShellPermissionStates,
  hasModernShell,
  openShellSettings,
  SHELL_RESUME_EVENT,
} from '../../services/platform/nativeShell';
import { requestDevicePermission } from '../../services/permissions/permissionService';
import { EveningReminderCard } from '../EveningReminderCard';
import { RecoveryReminderCard } from '../RecoveryReminderCard';
import { WatchCardSetting } from '../WatchCardSetting';
import { SettingsGroup, SettingsNotice, SettingsRow, SettingsSegment, SettingsSwitch } from './SettingsUi';

const LEAD_OPTIONS = [
  { value: 15, label: '15 dk' },
  { value: 30, label: '30 dk' },
  { value: 60, label: '1 saat' },
  { value: 120, label: '2 saat' },
];

export function formatLead(minutes: number): string {
  return minutes >= 60 ? `${minutes / 60} saat önce` : `${minutes} dk önce`;
}

export function isShiftAlarmOn(settings: AppSettings): boolean {
  return settings.autoPhoneAlarmSync !== false && (settings.reminderMinutesBefore ?? 30) > 0;
}

export const AlarmSettings: React.FC<{
  settings: AppSettings;
  refHistory: RefRecord[];
  notes: NoteItem[];
  isLight: boolean;
  onUpdateSettings: (next: AppSettings) => void;
  onFeedback: (title: string, message: string) => void;
  onGetNewApk: () => void;
}> = ({ settings, refHistory, notes, isLight, onUpdateSettings, onFeedback, onGetNewApk }) => {
  const [syncState, setSyncState] = useState(getPhoneAlarmSyncState);
  const [, rerender] = useState(0);

  useEffect(() => {
    const onSync = () => setSyncState(getPhoneAlarmSyncState());
    const onResume = () => rerender((n) => n + 1);
    window.addEventListener(PHONE_ALARM_SYNC_EVENT, onSync);
    window.addEventListener(SHELL_RESUME_EVENT, onResume);
    return () => {
      window.removeEventListener(PHONE_ALARM_SYNC_EVENT, onSync);
      window.removeEventListener(SHELL_RESUME_EVENT, onResume);
    };
  }, []);

  const on = isShiftAlarmOn(settings);
  const lead = settings.reminderMinutesBefore || 30;
  const support = getAlarmSupport();
  const shell = hasModernShell();
  const next = findNextUpcomingShiftForUser(settings, refHistory, notes);
  const muted = isLight ? 'text-slate-500' : 'text-slate-400';

  // Alarmları App kurar: ayar değişince bütün liste telefonda yenilenir.
  const save = (enabled: boolean, minutes: number) =>
    onUpdateSettings({
      ...settings,
      autoPhoneAlarmSync: enabled,
      reminderMinutesBefore: enabled ? minutes : 0,
    });

  const allowNotifications = async () => {
    if (getShellPermissionStates()?.notifications === 'denied') {
      openShellSettings('notifications');
      return;
    }
    const res = await requestDevicePermission('notifications');
    if (res.state === 'granted') onUpdateSettings({ ...settings });
    else onFeedback('Bildirim izni verilmedi', res.message || 'İzin penceresi kapatıldı.');
    rerender((n) => n + 1);
  };

  const testAlarm = () => {
    const title = 'Deneme alarmı';
    const body = next
      ? `Sıradaki alarmın ${next.displayDate}, ${next.alarmHHMM}.`
      : 'Nöbet alarmın bu sesle çalacak.';
    if (!playTestAlarm(title, body)) {
      onFeedback('Alarm çalınamadı', 'Bildirim izni kapalı olabilir. Telefon izinlerini kontrol et.');
    }
  };

  const setOnClock = () => {
    if (!next) return;
    const res = openDeviceNativeAlarmClock(next);
    if (res.method === 'google_calendar') {
      onFeedback('Google Takvim açıldı', `${res.alarmHHMM} için hatırlatma ekleyip Kaydet'e dokun.`);
    }
  };
  // Saat uygulaması tarih bilmez; ilerideki nöbet için yalnız takvim doğru günü tutar.
  const clockIsCalendar = support === 'needs-new-apk';
  const canUseClock = Boolean(next) && (clockIsCalendar || (next !== null && isClockAlarmUseful(next)));

  return (
    <div className="flex flex-col gap-5 pb-6 animate-fade-in">
      {support === 'needs-new-apk' && (
        <SettingsNotice
          isLight={isLight}
          title="Telefonundaki APK alarm çalamıyor"
          text="Bu sürümde alarm özelliği yok. Yeni APK'yı üstüne kurunca nöbet alarmların kendiliğinden kurulur."
          actionLabel="Yeni APK'yı al"
          onAction={onGetNewApk}
        />
      )}
      {support === 'needs-permission' && on && (
        <SettingsNotice
          isLight={isLight}
          title="Bildirim izni kapalı, alarm çalmaz"
          text="Alarmın çalabilmesi için Vardiya 112'nin bildirim göstermesine izin ver."
          actionLabel="İzin ver"
          onAction={() => void allowNotifications()}
        />
      )}
      {support === 'browser' && on && (
        <SettingsNotice
          isLight={isLight}
          title="Tarayıcıda alarm yalnız uygulama açıkken çalışır"
          text="Kapalıyken de çalması için Android uygulamasını kur veya nöbetlerini telefon takvimine ekle."
        />
      )}

      <SettingsGroup title="Nöbet alarmı" isLight={isLight}>
        <SettingsRow
          isLight={isLight}
          icon={<AlarmClock className="w-5 h-5" />}
          label="Her nöbetten önce çal"
          hint="İzinli olduğun günlerde çalmaz"
        >
          <SettingsSwitch
            isLight={isLight}
            checked={on}
            label="Nöbet alarmı"
            onToggle={() => save(!on, lead)}
          />
        </SettingsRow>
        {on && (
          <div className="p-3">
            <SettingsSegment
              isLight={isLight}
              label="Nöbetten ne kadar önce"
              options={LEAD_OPTIONS}
              value={lead}
              onChange={(minutes) => save(true, minutes)}
            />
          </div>
        )}
        {on && (
          <div className="px-4 py-3.5 flex items-center justify-between gap-4">
            {next ? (
              <>
                <div className="min-w-0">
                  <div className="text-sm font-semibold">{next.displayDate}</div>
                  <div className={`text-xs mt-0.5 ${muted}`}>
                    {next.shiftLabel}, {next.shiftStartHHMM}
                    {support === 'ready' && syncState.nativeScheduledCount > 0
                      ? ` · ${syncState.nativeScheduledCount} nöbet kurulu`
                      : ''}
                  </div>
                </div>
                <div className="text-2xl font-extrabold tabular-nums shrink-0">{next.alarmHHMM}</div>
              </>
            ) : (
              <p className={`text-[13px] ${muted}`}>Önümüzdeki üç haftada nöbetin görünmüyor.</p>
            )}
          </div>
        )}
        {on && shell && (
          <SettingsRow
            isLight={isLight}
            icon={<Play className="w-5 h-5" />}
            label="Alarmı şimdi dene"
            isAction
            onClick={testAlarm}
          />
        )}
        {on && canUseClock && (
          <SettingsRow
            isLight={isLight}
            icon={<Smartphone className="w-5 h-5" />}
            label={clockIsCalendar ? "Sıradaki nöbeti Google Takvim'e ekle" : 'Saat uygulamasına da kur'}
            isAction
            onClick={setOnClock}
          />
        )}
      </SettingsGroup>

      <WatchCardSetting isLight={isLight} />

      <EveningReminderCard
        settings={settings}
        refHistory={refHistory}
        notes={notes}
        isLight={isLight}
      />

      <RecoveryReminderCard settings={settings} refHistory={refHistory} notes={notes} isLight={isLight} />
    </div>
  );
};
