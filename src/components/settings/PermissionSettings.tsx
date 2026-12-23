import React, { useCallback, useEffect, useState } from 'react';
import { AlarmClock, Bell, Camera, MapPin, Mic } from 'lucide-react';
import {
  queryDevicePermission,
  requestDevicePermission,
  type PermissionKind,
  type PermissionStateResult,
} from '../../services/permissions/permissionService';
import {
  getShellPermissionStates,
  hasModernShell,
  isOutdatedApkShell,
  openShellSettings,
  SHELL_RESUME_EVENT,
} from '../../services/platform/nativeShell';
import { SettingsGroup, SettingsNotice, SettingsRow } from './SettingsUi';

const KINDS: Array<{ kind: PermissionKind; label: string; why: string; Icon: typeof Bell }> = [
  { kind: 'notifications', label: 'Bildirim', why: 'Nöbet alarmı ve akşam hatırlatması', Icon: Bell },
  { kind: 'geolocation', label: 'Konum', why: 'Bulunduğun il, hava durumu, gün doğumu', Icon: MapPin },
  { kind: 'camera', label: 'Kamera', why: 'Rapor ve belge fotoğrafı çekmek', Icon: Camera },
  { kind: 'microphone', label: 'Mikrofon', why: 'Sesle yazdırma', Icon: Mic },
];

type States = Partial<Record<PermissionKind, PermissionStateResult>>;

/** Dört iznin güncel durumu; telefon ayarlarından dönünce kendini yeniler. */
export function useDevicePermissions(): { states: States; refresh: () => Promise<void> } {
  const [states, setStates] = useState<States>({});
  const refresh = useCallback(async () => {
    const entries = await Promise.all(
      KINDS.map(async ({ kind }) => [kind, (await queryDevicePermission(kind)).state] as const)
    );
    setStates(Object.fromEntries(entries));
  }, []);
  useEffect(() => {
    void refresh();
    const onVisible = () => {
      if (document.visibilityState === 'visible') void refresh();
    };
    window.addEventListener(SHELL_RESUME_EVENT, onVisible);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.removeEventListener(SHELL_RESUME_EVENT, onVisible);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [refresh]);
  return { states, refresh };
}

export const PermissionSettings: React.FC<{
  isLight: boolean;
  onFeedback: (title: string, message: string) => void;
  onGetNewApk: () => void;
}> = ({ isLight, onFeedback, onGetNewApk }) => {
  const { states, refresh } = useDevicePermissions();
  const [busy, setBusy] = useState<PermissionKind | null>(null);
  const outdated = isOutdatedApkShell();
  const shell = hasModernShell();
  const exactAlarm = getShellPermissionStates()?.exactAlarm;

  const ask = async (kind: PermissionKind, label: string) => {
    // Android "bir daha sorma" durumundaysa pencere açılmaz; doğrudan telefon ayarı açılır.
    if (shell && states[kind] === 'denied') {
      openShellSettings(kind === 'notifications' ? 'notifications' : 'app');
      return;
    }
    setBusy(kind);
    try {
      const res = await requestDevicePermission(kind);
      if (res.state !== 'granted') {
        onFeedback(`${label} izni verilmedi`, res.message || 'İzin penceresi kapatıldı.');
      }
    } finally {
      setBusy(null);
      await refresh();
    }
  };

  const buttonClass = `min-h-[44px] px-4 rounded-xl text-[13px] font-bold shrink-0 cursor-pointer disabled:opacity-60 ${
    isLight ? 'bg-slate-900 text-white' : 'bg-white text-slate-900'
  }`;
  const okText = (
    <span className={`text-[13px] font-semibold ${isLight ? 'text-emerald-700' : 'text-emerald-400'}`}>
      Açık
    </span>
  );
  const mutedText = isLight ? 'text-slate-500' : 'text-slate-400';

  return (
    <div className="flex flex-col gap-5 pb-6 animate-fade-in">
      {outdated && (
        <SettingsNotice
          isLight={isLight}
          title="Bu izinler için yeni APK gerekiyor"
          text="Telefonundaki APK bu izinleri Android'e bildirmiyor, bu yüzden izin penceresi hiç açılmıyor. Yeni APK'yı üstüne kurman yeterli; kayıtların silinmez."
          actionLabel="Yeni APK'yı al"
          onAction={onGetNewApk}
        />
      )}
      <SettingsGroup isLight={isLight}>
        {KINDS.map(({ kind, label, why, Icon }) => {
          const state = states[kind];
          return (
            <SettingsRow key={kind} isLight={isLight} icon={<Icon className="w-5 h-5" />} label={label} hint={why}>
              {state === 'granted' ? (
                okText
              ) : state === 'unsupported' || outdated ? (
                <span className={`text-[13px] font-medium ${mutedText}`}>
                  {outdated ? 'Yok' : 'Desteklenmiyor'}
                </span>
              ) : state === 'denied' && !shell ? (
                <span className={`text-[13px] font-medium ${mutedText}`}>Kapalı</span>
              ) : (
                <button
                  type="button"
                  className={buttonClass}
                  disabled={busy !== null || !state}
                  onClick={() => void ask(kind, label)}
                >
                  {busy === kind ? 'Bekliyor' : state === 'denied' ? 'Ayarı aç' : 'İzin ver'}
                </button>
              )}
            </SettingsRow>
          );
        })}
        {exactAlarm && (
          <SettingsRow
            isLight={isLight}
            icon={<AlarmClock className="w-5 h-5" />}
            label="Tam saatinde alarm"
            hint="Kapalıysa alarm birkaç dakika gecikebilir"
          >
            {exactAlarm === 'granted' ? (
              okText
            ) : (
              <button type="button" className={buttonClass} onClick={() => openShellSettings('exactAlarm')}>
                Ayarı aç
              </button>
            )}
          </SettingsRow>
        )}
      </SettingsGroup>
      {!outdated && (
        <p className={`px-1 text-[13px] leading-snug ${mutedText}`}>
          {shell
            ? 'İzinleri istediğin zaman telefon ayarlarından kapatabilirsin.'
            : 'Kapalı görünen bir izni tarayıcının adres çubuğundaki site ayarlarından açabilirsin.'}
        </p>
      )}
    </div>
  );
};
