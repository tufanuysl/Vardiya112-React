import React, { useEffect, useMemo, useState } from 'react';
import { CalendarCheck } from 'lucide-react';
import type { AppSettings, NoteItem, RefRecord } from '../types';
import { groupLabelOf, toISODate } from '../shiftEngine';
import { getMyShiftOnDate } from '../utils/myShift';
import {
  availabilityByDay,
  saveMyAvailability,
  subscribeToAvailability,
  type AvailabilityMark,
} from '../services/availabilityService';

const TR_DAYS = ['Paz', 'Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt'];
const TR_MONTHS = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'];
const shortDate = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number);
  return `${d} ${TR_MONTHS[m - 1]} ${TR_DAYS[new Date(y, m - 1, d, 12).getDay()]}`;
};

interface Props {
  unitId: string;
  currentUid: string | null;
  settings: AppSettings;
  refHistory: RefRecord[];
  notes: NoteItem[];
  isLight: boolean;
}

/** Takas panosunda: boş günlerini "müsaitim" diye işaretle, müsait arkadaşlarını gör. */
export const AvailabilitySection: React.FC<Props> = ({ unitId, currentUid, settings, refHistory, notes, isLight }) => {
  const todayISO = toISODate(new Date());
  const [marks, setMarks] = useState<AvailabilityMark[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(false);

  useEffect(
    () => subscribeToAvailability(unitId, todayISO, setMarks, (e) => setError(e.message)),
    [unitId, todayISO]
  );

  // Önümüzdeki 30 günde nöbetin olmayan günler işaretlenebilir.
  const freeDays = useMemo(() => {
    const list: string[] = [];
    if (!refHistory || refHistory.length === 0) return list;
    const now = new Date();
    for (let i = 1; i <= 30; i++) {
      const iso = toISODate(new Date(now.getFullYear(), now.getMonth(), now.getDate() + i, 12));
      if (!getMyShiftOnDate(iso, settings, refHistory, notes)) list.push(iso);
    }
    return list;
  }, [settings, refHistory, notes]);

  const mine = new Set(marks.find((m) => m.uid === currentUid)?.days || []);
  const others = useMemo(() => {
    const byDay = availabilityByDay(marks.filter((m) => m.uid !== currentUid));
    return [...byDay.entries()].sort(([a], [b]) => a.localeCompare(b)).slice(0, 10);
  }, [marks, currentUid]);

  const toggle = async (iso: string) => {
    const next = new Set(mine);
    if (next.has(iso)) next.delete(iso);
    else next.add(iso);
    setBusy(true);
    setError(null);
    try {
      await saveMyAvailability(unitId, [...next], todayISO);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const muted = isLight ? 'text-slate-600' : 'text-slate-400';
  const rowClass = isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-900/70 border-slate-800';
  const chipBase = isLight ? 'bg-white border-slate-300 text-slate-800' : 'bg-slate-800 border-slate-700 text-slate-100';
  const chipOn = 'bg-emerald-600 border-emerald-600 text-white';

  return (
    <section className={`rounded-2xl border p-3 flex flex-col gap-2.5 ${rowClass}`} aria-label="Müsaitlik">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-extrabold flex items-center gap-1.5">
          <CalendarCheck className="w-4 h-4 text-emerald-500" aria-hidden="true" />
          Ek nöbete ya da takasa müsait olanlar
        </h3>
        <button
          type="button"
          onClick={() => setEditing((v) => !v)}
          className="min-h-11 px-2 text-[13px] font-extrabold underline cursor-pointer"
        >
          {editing ? 'Bitti' : mine.size > 0 ? `Günlerim (${mine.size})` : 'Günlerimi işaretle'}
        </button>
      </div>

      {error && (
        <p role="alert" className={`text-[13px] font-semibold ${isLight ? 'text-rose-700' : 'text-rose-300'}`}>
          {error}
        </p>
      )}

      {editing && (
        <div className="flex flex-col gap-1.5">
          <p className={`text-[13px] leading-snug ${muted}`}>
            Nöbetin olmayan günlerden müsait olduklarına dokun. Kurumundaki personel ve yöneticin görür.
          </p>
          {freeDays.length === 0 ? (
            <p className={`text-[13px] ${muted}`}>Önümüzdeki 30 günde boş günün görünmüyor.</p>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {freeDays.map((iso) => (
                <button
                  key={iso}
                  type="button"
                  aria-pressed={mine.has(iso)}
                  disabled={busy}
                  onClick={() => void toggle(iso)}
                  className={`min-h-11 px-3 rounded-lg border text-[13px] font-bold tabular-nums cursor-pointer disabled:opacity-60 ${
                    mine.has(iso) ? chipOn : chipBase
                  }`}
                >
                  {shortDate(iso)}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {others.length === 0 ? (
        <p className={`text-[13px] ${muted}`}>Henüz müsait olduğunu işaretleyen yok.</p>
      ) : (
        <ul className="flex flex-col gap-1 text-[13px] leading-snug">
          {others.map(([iso, people]) => (
            <li key={iso}>
              <b>{shortDate(iso)}:</b>{' '}
              {people.map((p) => `${p.name} (${groupLabelOf(settings, p.groupIdx)})`).join(', ')}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
};
