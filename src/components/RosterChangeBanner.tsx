import React, { useEffect, useState } from 'react';
import { CalendarClock } from 'lucide-react';
import type { AppSettings, NoteItem, RefRecord } from '../types';
import { getMyShiftOnDate } from '../utils/myShift';
import {
  ROSTER_SNAPSHOT_DAYS,
  buildShiftSnapshot,
  describeRosterChange,
  diffShiftSnapshots,
  loadShiftSnapshot,
  saveShiftSnapshot,
  type RosterChange,
  type ShiftSnapshot,
} from '../utils/rosterChange';

interface Props {
  /** Anlık görüntünün sahibi: hesap ve çizelgedeki kişi. Boşsa bileşen hiçbir şey yapmaz. */
  owner: string;
  settings: AppSettings;
  refHistory: RefRecord[];
  notes: NoteItem[];
  isLight: boolean;
}

const MAX_LINES = 6;

/** Çizelgede kişinin nöbetleri değişince üstte çıkan şerit. "Gördüm" deyince kaybolur. */
export const RosterChangeBanner: React.FC<Props> = ({ owner, settings, refHistory, notes, isLight }) => {
  const [changes, setChanges] = useState<RosterChange[]>([]);
  const [current, setCurrent] = useState<ShiftSnapshot | null>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!owner || !refHistory || refHistory.length === 0) {
      setChanges([]);
      return undefined;
    }
    // Veriler buluttan gelirken ara hâller yanlış uyarı vermesin diye kısa bir süre beklenir.
    const timer = window.setTimeout(() => {
      const now = new Date();
      const snap = buildShiftSnapshot(now, ROSTER_SNAPSHOT_DAYS, (iso) =>
        getMyShiftOnDate(iso, settings, refHistory, notes)?.label ?? null
      );
      const stored = loadShiftSnapshot(owner);
      if (!stored) {
        saveShiftSnapshot(owner, snap);
        setChanges([]);
        return;
      }
      const todayISO = Object.keys(snap)[0];
      setCurrent(snap);
      setChanges(diffShiftSnapshots(stored, snap, todayISO));
    }, 4000);
    return () => window.clearTimeout(timer);
  }, [owner, settings, refHistory, notes]);

  if (changes.length === 0) return null;

  const acknowledge = () => {
    if (current) saveShiftSnapshot(owner, current);
    setChanges([]);
    setOpen(false);
  };
  const shown = changes.slice(0, MAX_LINES);

  return (
    <div
      role="status"
      className={`shrink-0 px-3 py-2.5 text-[13px] flex flex-col gap-2 ${
        isLight ? 'bg-sky-50 text-sky-950 border-b border-sky-200' : 'bg-sky-950 text-sky-50 border-b border-sky-800'
      }`}
    >
      <div className="flex items-center gap-2">
        <CalendarClock className="w-4 h-4 shrink-0" aria-hidden="true" />
        <span className="flex-1 font-bold">
          Nöbetlerinde {changes.length} gün değişti
        </span>
        <button type="button" className="min-h-9 px-2 underline font-bold cursor-pointer" onClick={() => setOpen((o) => !o)}>
          {open ? 'Gizle' : 'Göster'}
        </button>
        <button
          type="button"
          className={`min-h-9 px-3 rounded-lg font-bold cursor-pointer ${
            isLight ? 'bg-sky-900 text-white' : 'bg-white text-sky-950'
          }`}
          onClick={acknowledge}
        >
          Gördüm
        </button>
      </div>
      {open && (
        <ul className="flex flex-col gap-0.5 pl-6">
          {shown.map((c) => (
            <li key={c.date}>{describeRosterChange(c)}</li>
          ))}
          {changes.length > shown.length && <li>ve {changes.length - shown.length} gün daha</li>}
        </ul>
      )}
    </div>
  );
};
