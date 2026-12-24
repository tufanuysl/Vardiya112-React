import React, { useState } from 'react';
import { Loader2, Monitor, Send, Smartphone, Trash2 } from 'lucide-react';
import type { RegisteredDeviceDoc } from '../../types';
import { LIVE_SOURCE_TAB_BUILD_ID } from '../../services/deviceRegistryService';
import { devicesNeedingApk } from '../../services/githubOta';
import { SettingsSegment } from '../settings/SettingsUi';
import { UpdateButton, UpdateSection, mutedClass } from './updateUi';

function formatRelativeSeenTr(ms?: number): string {
  if (!ms || ms <= 0) return 'son görülme bilinmiyor';
  const diffMin = Math.floor(Math.max(0, Date.now() - ms) / 60000);
  if (diffMin < 1) return 'az önce açıktı';
  if (diffMin < 60) return `${diffMin} dk önce açıktı`;
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return `${diffHour} sa önce açıktı`;
  return `${Math.floor(diffHour / 24)} gün önce açıktı`;
}

const PLATFORM_LABEL: Record<string, string> = {
  android: 'Android',
  ios: 'iPhone',
  pwa: 'Ana ekrandaki web uygulaması',
  web: 'Tarayıcı',
};

interface Props {
  isLight: boolean;
  devices: RegisteredDeviceDoc[];
  publishedCode: number;
  currentDeviceId: string;
  busy: boolean;
  /** Hatırlatma gönderilen cihaz, hepsi için 'ALL'. */
  pushingTarget: string | null;
  onPush: (deviceIds?: string[]) => void;
  onRemove: (device: RegisteredDeviceDoc) => void;
}

export const isDeviceUpToDate = (
  d: Pick<RegisteredDeviceDoc, 'versionCode' | 'buildId'>,
  publishedCode: number
) => d.buildId === LIVE_SOURCE_TAB_BUILD_ID || (publishedCode > 0 && d.versionCode >= publishedCode);

export const DeviceUpdateList: React.FC<Props> = ({
  isLight,
  devices,
  publishedCode,
  currentDeviceId,
  busy,
  pushingTarget,
  onPush,
  onRemove,
}) => {
  const pending = devices.filter((d) => !isDeviceUpToDate(d, publishedCode));
  const current = devices.filter((d) => isDeviceUpToDate(d, publishedCode));
  const needApkIds = new Set(devicesNeedingApk(devices).map((d) => d.deviceId));
  const [picked, setPicked] = useState<'pending' | 'current' | null>(null);
  const view = picked ?? (pending.length > 0 ? 'pending' : 'current');
  const shown = view === 'pending' ? pending : current;
  const muted = mutedClass(isLight);
  const iconButton = `w-11 h-11 rounded-xl flex items-center justify-center shrink-0 cursor-pointer disabled:opacity-50 ${muted}`;

  return (
    <UpdateSection
      isLight={isLight}
      title="Cihazlar"
      text="Oturum açılan telefon ve bilgisayarlar. Güncelleme, uygulama açıldığında kendiliğinden önerilir. Hatırlatma isteğe bağlıdır."
    >
      {devices.length === 0 ? (
        <p className={`p-4 sm:p-5 text-[13px] leading-relaxed ${muted}`}>
          Henüz cihaz yok. Uygulamayı telefonunuzda açıp giriş yaptığınızda burada görünür.
        </p>
      ) : (
        <>
          <div className="p-4 sm:px-5 flex flex-wrap items-center gap-3">
            <div className="flex-1 min-w-[250px]">
              <SettingsSegment
                isLight={isLight}
                label="Cihaz durumu"
                value={view}
                onChange={setPicked}
                options={[
                  { value: 'pending' as const, label: `Bekleyen (${pending.length})` },
                  { value: 'current' as const, label: `Güncel (${current.length})` },
                ]}
              />
            </div>
            {view === 'pending' && pending.length > 0 && (
              <UpdateButton
                isLight={isLight}
                busy={pushingTarget === 'ALL'}
                disabled={Boolean(pushingTarget) || busy}
                icon={<Send className="w-4 h-4" aria-hidden="true" />}
                onClick={() => onPush(undefined)}
              >
                Tümüne hatırlat
              </UpdateButton>
            )}
          </div>
          {shown.length === 0 ? (
            <p className={`px-4 sm:px-5 pb-5 text-[13px] ${muted}`}>
              {view === 'pending' ? 'Bekleyen cihaz yok, hepsi güncel.' : 'Yayındaki sürümü alan cihaz henüz yok.'}
            </p>
          ) : (
            <ul
              className={`max-h-96 overflow-y-auto border-t divide-y ${
                isLight ? 'border-slate-200 divide-slate-200' : 'border-slate-800 divide-slate-800'
              }`}
            >
              {shown.map((dev) => {
                const isMobile = dev.platform === 'android' || dev.platform === 'ios';
                const Icon = isMobile ? Smartphone : Monitor;
                const isCurrent = Boolean(currentDeviceId && dev.deviceId === currentDeviceId);
                const name = dev.userLabel || 'Adsız kullanıcı';
                return (
                  <li key={dev.deviceId} className="pl-4 sm:pl-5 pr-2 py-2.5 flex items-center gap-3">
                    <Icon className={`w-5 h-5 shrink-0 ${muted}`} aria-hidden="true" />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold truncate">
                        {name}
                        {isCurrent && <span className={`font-normal ${muted}`}> (bu cihaz)</span>}
                      </p>
                      <p className={`text-xs leading-snug ${muted}`}>
                        {dev.buildId === LIVE_SOURCE_TAB_BUILD_ID ? 'Canlı' : dev.appVersion}, {dev.deviceModel || PLATFORM_LABEL[dev.platform] || 'Tarayıcı'},{' '}
                        {dev.online ? (
                          <span className={isLight ? 'text-emerald-700' : 'text-emerald-400'}>şu an açık</span>
                        ) : (
                          formatRelativeSeenTr(dev.lastSeenAtMs)
                        )}
                      </p>
                      {needApkIds.has(dev.deviceId) && (
                        <p className={`text-xs font-semibold mt-0.5 ${isLight ? 'text-amber-800' : 'text-amber-300'}`}>
                          Yeni APK kurması gerekiyor
                        </p>
                      )}
                    </div>
                    <div className="flex shrink-0">
                      {view === 'pending' && (
                        <button
                          type="button"
                          disabled={Boolean(pushingTarget) || busy}
                          onClick={() => onPush([dev.deviceId])}
                          aria-label={`${name}: güncellemeyi hatırlat`}
                          title="Güncellemeyi hatırlat"
                          className={`${iconButton} ${isLight ? 'hover:bg-slate-100' : 'hover:bg-slate-800'}`}
                        >
                          {pushingTarget === dev.deviceId ? (
                            <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                          ) : (
                            <Send className="w-4 h-4" aria-hidden="true" />
                          )}
                        </button>
                      )}
                      {!isCurrent && (dev.source === 'firestore' || dev.source === 'both') && (
                        <button
                          type="button"
                          onClick={() => onRemove(dev)}
                          aria-label={`${name}: cihaz kaydını sil`}
                          title="Cihaz kaydını sil"
                          className={`${iconButton} ${
                            isLight ? 'hover:bg-rose-50 hover:text-rose-700' : 'hover:bg-rose-500/15 hover:text-rose-300'
                          }`}
                        >
                          <Trash2 className="w-4 h-4" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}
    </UpdateSection>
  );
};
