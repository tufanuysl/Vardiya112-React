import React, { useMemo, useState } from 'react';
import { BedDouble, Home } from 'lucide-react';
import type { AppSettings, NoteItem, RefRecord } from '../types';
import {
  getRecoveryReminderPrefs,
  RECOVERY_BEFORE_NIGHT_TIME_OPTIONS,
  saveRecoveryReminderPrefs,
  type RecoveryReminderPrefs,
} from '../utils/recoveryReminder';
import { buildRecoveryReminderPlan } from '../services/notifications/shiftAlarmService';
import { SettingsGroup, SettingsRow, SettingsSegment, SettingsSwitch } from './settings/SettingsUi';

const TR_DAYS = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'];
const TR_MONTHS = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
const when = (at: Date) =>
  `${at.getDate()} ${TR_MONTHS[at.getMonth()]} ${TR_DAYS[at.getDay()]} ${String(at.getHours()).padStart(2, '0')}:${String(at.getMinutes()).padStart(2, '0')}`;

/** Ayarlar > Alarmlar: gece nöbeti öncesi ve sonrası isteğe bağlı hatırlatmalar. */
export const RecoveryReminderCard: React.FC<{
  settings: AppSettings;
  refHistory: RefRecord[];
  notes: NoteItem[];
  isLight: boolean;
}> = ({ settings, refHistory, notes, isLight }) => {
  const [prefs, setPrefs] = useState<RecoveryReminderPrefs>(() => getRecoveryReminderPrefs());
  const update = (patch: Partial<RecoveryReminderPrefs>) => {
    const next = { ...prefs, ...patch };
    setPrefs(next);
    saveRecoveryReminderPrefs(next);
  };
  const nextItem = useMemo(
    () => buildRecoveryReminderPlan(settings, refHistory, notes, prefs, new Date(), 14)[0] || null,
    [settings, refHistory, notes, prefs]
  );
  const muted = isLight ? 'text-slate-500' : 'text-slate-400';
  const anyOn = prefs.afterShift || prefs.beforeNight;

  return (
    <SettingsGroup title="Gece nöbeti hatırlatmaları" isLight={isLight}>
      <SettingsRow
        isLight={isLight}
        icon={<BedDouble className="w-5 h-5" />}
        label="Gece nöbeti öncesi dinlenme"
        hint="Gece nöbetin olan gün, seçtiğin saatte"
      >
        <SettingsSwitch
          isLight={isLight}
          checked={prefs.beforeNight}
          label="Gece nöbeti öncesi dinlenme hatırlatması"
          onToggle={() => update({ beforeNight: !prefs.beforeNight })}
        />
      </SettingsRow>
      {prefs.beforeNight && (
        <div className="p-3">
          <SettingsSegment
            isLight={isLight}
            label="Hatırlatma saati"
            options={RECOVERY_BEFORE_NIGHT_TIME_OPTIONS.map((t) => ({ value: t, label: t }))}
            value={prefs.beforeNightTime}
            onChange={(beforeNightTime) => update({ beforeNightTime })}
          />
        </div>
      )}
      <SettingsRow
        isLight={isLight}
        icon={<Home className="w-5 h-5" />}
        label="Nöbet bitince dönüş hatırlatması"
        hint="Gece ve 24 saat nöbetinden çıkışta"
      >
        <SettingsSwitch
          isLight={isLight}
          checked={prefs.afterShift}
          label="Nöbet bitince dönüş hatırlatması"
          onToggle={() => update({ afterShift: !prefs.afterShift })}
        />
      </SettingsRow>
      {anyOn && (
        <div className="px-4 py-3.5">
          {nextItem ? (
            <>
              <div className="text-sm font-semibold">{when(nextItem.at)}</div>
              <div className={`text-xs mt-0.5 ${muted}`}>{nextItem.title}</div>
            </>
          ) : (
            <p className={`text-[13px] ${muted}`}>Önümüzdeki iki haftada gece nöbetin görünmüyor.</p>
          )}
        </div>
      )}
    </SettingsGroup>
  );
};
