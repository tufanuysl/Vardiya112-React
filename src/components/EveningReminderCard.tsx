import React, { useMemo, useState } from 'react';
import { Moon, CalendarDays } from 'lucide-react';
import type { AppSettings, NoteItem, RefRecord } from '../types';
import {
  EVENING_REMINDER_TIME_OPTIONS,
  EveningReminderPrefs,
  getEveningReminderPrefs,
  saveEveningReminderPrefs,
} from '../utils/eveningReminder';
import { SettingsGroup, SettingsRow, SettingsSegment, SettingsSwitch } from './settings/SettingsUi';
import { buildEveningReminderPlan } from '../services/notifications/shiftAlarmService';

interface EveningReminderCardProps {
  settings: AppSettings;
  refHistory: RefRecord[];
  notes: NoteItem[];
  isLight: boolean;
}

const TR_DAYS = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'];
const TR_MONTHS = [
  'Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran',
  'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık',
];

function formatWhen(at: Date): string {
  const now = new Date();
  const sameDay =
    at.getFullYear() === now.getFullYear() &&
    at.getMonth() === now.getMonth() &&
    at.getDate() === now.getDate();
  const hhmm = `${String(at.getHours()).padStart(2, '0')}:${String(at.getMinutes()).padStart(2, '0')}`;
  if (sameDay) return `Bu akşam ${hhmm}`;
  return `${at.getDate()} ${TR_MONTHS[at.getMonth()]} ${TR_DAYS[at.getDay()]} ${hhmm}`;
}

export const EveningReminderCard: React.FC<EveningReminderCardProps> = ({
  settings,
  refHistory,
  notes,
  isLight,
}) => {
  const [prefs, setPrefs] = useState<EveningReminderPrefs>(() => getEveningReminderPrefs());

  const update = (patch: Partial<EveningReminderPrefs>) => {
    const next = { ...prefs, ...patch };
    setPrefs(next);
    saveEveningReminderPrefs(next);
  };

  const nextItem = useMemo(() => {
    const plan = buildEveningReminderPlan(settings, refHistory, notes, prefs, new Date(), 14);
    return plan[0] || null;
  }, [settings, refHistory, notes, prefs]);

  const anyOn = prefs.enabled || prefs.weeklySummary;
  const muted = isLight ? 'text-slate-500' : 'text-slate-400';

  return (
    <SettingsGroup title="Akşam hatırlatması" isLight={isLight}>
      <SettingsRow
        isLight={isLight}
        icon={<Moon className="w-5 h-5" />}
        label="Yarın nöbetim varsa haber ver"
        hint="İzinli olduğun günler için gelmez"
      >
        <SettingsSwitch
          isLight={isLight}
          checked={prefs.enabled}
          label="Akşam hatırlatması"
          onToggle={() => update({ enabled: !prefs.enabled })}
        />
      </SettingsRow>
      <SettingsRow
        isLight={isLight}
        icon={<CalendarDays className="w-5 h-5" />}
        label="Pazar akşamı haftanın özeti"
        hint="Gelecek haftanın nöbetleri tek bildirimde"
      >
        <SettingsSwitch
          isLight={isLight}
          checked={prefs.weeklySummary}
          label="Pazar akşamı haftalık özet"
          onToggle={() => update({ weeklySummary: !prefs.weeklySummary })}
        />
      </SettingsRow>
      {anyOn && (
        <div className="p-3">
          <SettingsSegment
            isLight={isLight}
            label="Bildirim saati"
            options={EVENING_REMINDER_TIME_OPTIONS.map((t) => ({ value: t, label: t }))}
            value={prefs.time}
            onChange={(time) => update({ time })}
          />
        </div>
      )}
      {anyOn && (
        <div className="px-4 py-3.5">
          {nextItem ? (
            <>
              <div className="text-sm font-semibold">{formatWhen(nextItem.at)}</div>
              <div className={`text-xs mt-0.5 ${muted}`}>{nextItem.body}</div>
            </>
          ) : (
            <p className={`text-[13px] ${muted}`}>
              Önümüzdeki iki haftada hatırlatılacak nöbet görünmüyor.
            </p>
          )}
        </div>
      )}
    </SettingsGroup>
  );
};
