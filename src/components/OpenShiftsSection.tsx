import React, { useEffect, useState } from 'react';
import { toISODate } from '../shiftEngine';
import {
  parseVolunteer,
  subscribeToOpenShifts,
  volunteerForOpenShift,
  withdrawFromOpenShift,
  type OpenShift,
} from '../services/openShiftService';
import { OPEN_SHIFT_LABEL, readableDay } from './admin/manage/OpenShiftsPage';

/** Takas panosunun başında: yönetimin ilan ettiği açık nöbetler ve gönüllü olma. */
export const OpenShiftsSection: React.FC<{ unitId: string; currentUid: string | null; isLight: boolean }> = ({
  unitId,
  currentUid,
  isLight,
}) => {
  const [list, setList] = useState<OpenShift[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(
    () => subscribeToOpenShifts(unitId, toISODate(new Date()), setList, () => setList([])),
    [unitId]
  );

  const open = list.filter((s) => s.status === 'OPEN');
  if (open.length === 0) return null;

  const rowClass = isLight ? 'bg-emerald-50 border-emerald-200' : 'bg-emerald-500/10 border-emerald-500/30';
  const btn = 'h-10 px-3 rounded-xl text-xs font-bold cursor-pointer disabled:opacity-40';

  const run = async (id: string, job: () => Promise<void>) => {
    setBusy(id);
    setError(null);
    try {
      await job();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  return (
    <section className="flex flex-col gap-2" aria-label="Açık nöbetler">
      <h3 className="text-sm font-extrabold">Yönetimin ilan ettiği açık nöbetler</h3>
      {error && (
        <p role="alert" className={`text-[13px] font-semibold ${isLight ? 'text-rose-700' : 'text-rose-300'}`}>
          {error}
        </p>
      )}
      <ul className="flex flex-col gap-2">
        {open.map((s) => {
          const mine = s.volunteers.map(parseVolunteer).find((v) => v && v.uid === currentUid) || null;
          return (
            <li key={s.id} className={`rounded-2xl border p-3 flex items-center gap-3 ${rowClass}`}>
              <div className="flex-1 min-w-0">
                <div className="text-[13px] font-extrabold">
                  {readableDay(s.date)} · {OPEN_SHIFT_LABEL[s.shiftType]}
                </div>
                <div className="text-xs opacity-75">
                  {s.note || 'Boş kalan nöbet'}
                  {s.volunteers.length > 0 ? ` · ${s.volunteers.length} gönüllü` : ''}
                </div>
              </div>
              {mine ? (
                <button
                  type="button"
                  disabled={busy === s.id}
                  onClick={() => run(s.id, () => withdrawFromOpenShift(unitId, s.id, mine.raw))}
                  className={`${btn} border ${isLight ? 'border-slate-300 bg-white' : 'border-slate-700 bg-slate-800'}`}
                >
                  Vazgeç
                </button>
              ) : (
                <button
                  type="button"
                  disabled={busy === s.id}
                  onClick={() => run(s.id, () => volunteerForOpenShift(unitId, s.id))}
                  className={`${btn} bg-emerald-600 hover:bg-emerald-500 text-white`}
                >
                  Gönüllüyüm
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
};
