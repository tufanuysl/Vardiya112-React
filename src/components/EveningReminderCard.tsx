import React, { useMemo, useState } from 'react';
import { Moon, CalendarDays } from 'lucide-react';
import type { AppSettings, NoteItem, RefRecord } from '../types';
import {
  EVENING_REMINDER_TIME_OPTIONS,
  EveningReminderPrefs,
  getEveningReminderPrefs,
  saveEveningReminderPrefs,
} from '../utils/eveningReminder';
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

  const cardBoxClass = isLight
    ? 'bg-white border-slate-200/85 shadow-2xs'
    : 'bg-slate-900/55 border-slate-800/85';
  const iconBox = (tone: 'indigo' | 'sky') =>
    `w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
      tone === 'indigo'
        ? isLight
          ? 'bg-indigo-500/12 text-indigo-600'
          : 'bg-indigo-500/15 text-indigo-400'
        : isLight
        ? 'bg-sky-500/12 text-sky-600'
        : 'bg-sky-500/15 text-sky-400'
    }`;
  const anyOn = prefs.enabled || prefs.weeklySummary;

  const renderSwitch = (checked: boolean, label: string, onToggle: () => void) => (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={onToggle}
      className="min-h-[44px] min-w-[52px] flex items-center justify-end shrink-0 cursor-pointer"
    >
      <span
        className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
          checked ? 'bg-indigo-600' : isLight ? 'bg-slate-300' : 'bg-slate-700'
        }`}
      >
        <span
          className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
            checked ? 'translate-x-6' : 'translate-x-1'
          }`}
        />
      </span>
    </button>
  );

  return (
    <section>
      <div className="flex items-center justify-between mb-1.5 px-1">
        <span className="text-xs font-semibold text-slate-400">Akşam Önü Hatırlatması</span>
        <span className={`text-[11px] font-semibold ${anyOn ? 'text-indigo-500' : 'text-slate-400'}`}>
          {anyOn ? `Açık · ${prefs.time}` : 'Kapalı'}
        </span>
      </div>

      <div className={`rounded-2xl border p-4 flex flex-col gap-3.5 ${cardBoxClass}`}>
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className={iconBox('indigo')}>
              <Moon className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-bold">Yarın nöbetin varsa akşam haber ver</div>
              <div className="text-[11px] text-slate-400 leading-snug">
                İzinli olduğun günler için bildirim gelmez
              </div>
            </div>
          </div>
          {renderSwitch(prefs.enabled, 'Akşam önü hatırlatması', () =>
            update({ enabled: !prefs.enabled })
          )}
        </div>

        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className={iconBox('sky')}>
              <CalendarDays className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-bold">Pazar akşamı haftanın özeti</div>
              <div className="text-[11px] text-slate-400 leading-snug">
                Gelecek haftanın nöbetleri tek bildirimde
              </div>
            </div>
          </div>
          {renderSwitch(prefs.weeklySummary, 'Pazar akşamı haftalık özet', () =>
            update({ weeklySummary: !prefs.weeklySummary })
          )}
        </div>

        <div className={anyOn ? '' : 'opacity-40 pointer-events-none'}>
          <div className="text-[11px] font-semibold text-slate-400 mb-1.5">Bildirim saati</div>
          <div className="grid grid-cols-4 gap-1.5">
            {EVENING_REMINDER_TIME_OPTIONS.map((t) => {
              const selected = prefs.time === t;
              return (
                <button
                  key={t}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => update({ time: t })}
                  className={`h-10 rounded-xl text-xs font-bold tabular-nums transition cursor-pointer ${
                    selected
                      ? isLight
                        ? 'bg-slate-900 text-white'
                        : 'bg-white text-slate-900'
                      : isLight
                      ? 'bg-slate-100 hover:bg-slate-200/80 text-slate-700'
                      : 'bg-slate-800/80 hover:bg-slate-800 text-slate-300'
                  }`}
                >
                  {t}
                </button>
              );
            })}
          </div>
        </div>

        <div
          className={`pt-3 border-t text-[11px] leading-snug ${
            isLight ? 'border-slate-200/80' : 'border-slate-800/80'
          }`}
        >
          {anyOn && nextItem ? (
            <>
              <div className="font-bold text-xs mb-0.5">
                Sıradaki: {formatWhen(nextItem.at)}
              </div>
              <div className="text-slate-400">{nextItem.body}</div>
            </>
          ) : (
            <div className="text-slate-400">
              {anyOn
                ? 'Önümüzdeki iki haftada hatırlatılacak nöbet görünmüyor.'
                : 'Akşam bildirimleri kapalı.'}
            </div>
          )}
          <div className="text-slate-400 mt-1.5">
            Bildirimler telefondaki uygulamadan gelir; tercih bu cihazda saklanır.
          </div>
        </div>
      </div>
    </section>
  );
};
