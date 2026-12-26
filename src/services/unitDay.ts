import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { db } from '../firebase';
import type { UnitLeaveRequestDoc, UnitRosterNoteDoc } from '../types';
import { addDays, createLocalDate, toISODate } from '../shiftEngine';

/**
 * Açık olmayan birimlerin bugünkü durumu için gereken kadar veri.
 * Bütün çizelge kayıtları değil, yalnız bugünün çevresindeki günler okunur.
 */

const PENDING_STATUSES = ['PENDING', 'PENDING_PARTNER', 'PENDING_GS', 'PENDING_BUREAU', 'PENDING_DIRECTOR'];

/** Firestore bir sorguda en çok 30 gün kabul eder. Geçmiş 4 gün nöbetten çıkanı, sonrası izinlerin bitişini gösterir. */
export const DAY_WINDOW = { before: 4, total: 30, swaps: 11 } as const;

const dayAfter = (todayISO: string, days: number): string => toISODate(addDays(createLocalDate(todayISO, '12:00'), days));

const daysFrom = (todayISO: string, count: number): string[] =>
  Array.from({ length: count }, (_, i) => dayAfter(todayISO, i - DAY_WINDOW.before));

/** Okunan son gün; bu günde süren izin daha da uzun olabilir. */
export const lastWindowDay = (todayISO: string): string => dayAfter(todayISO, DAY_WINDOW.total - 1 - DAY_WINDOW.before);

/** Birimin bugün çevresindeki çizelge kayıtları; karşılığı bu günlere düşen takaslar da gelir. */
export const watchUnitNotes = (unitId: string, todayISO: string, onNotes: (notes: UnitRosterNoteDoc[]) => void): (() => void) => {
  const notes = collection(db, 'units', unitId, 'rosterNotes');
  const parts: Array<UnitRosterNoteDoc[] | null> = [null, null];
  const stops = [
    query(notes, where('unitId', '==', unitId), where('date', 'in', daysFrom(todayISO, DAY_WINDOW.total))),
    query(notes, where('unitId', '==', unitId), where('swapTargetDate', 'in', daysFrom(todayISO, DAY_WINDOW.swaps))),
  ].map((q, i) => {
    const take = (list: UnitRosterNoteDoc[]) => {
      parts[i] = list;
      if (parts.includes(null)) return;
      const byId = new Map(parts.flatMap((part) => part ?? []).map((note) => [note.id, note]));
      onNotes([...byId.values()].sort((a, b) => b.id.localeCompare(a.id)));
    };
    return onSnapshot(
      q,
      (snap) => take(snap.docs.map((d) => ({ ...(d.data() as Omit<UnitRosterNoteDoc, 'id'>), id: d.id }))),
      () => take([])
    );
  });
  return () => stops.forEach((stop) => stop());
};

/** Birimin onay bekleyen talepleri; okuma yetkisi yoksa liste boş kalır. */
export const watchPendingRequests = (unitId: string, onRequests: (requests: UnitLeaveRequestDoc[]) => void): (() => void) =>
  onSnapshot(
    query(collection(db, 'units', unitId, 'leaveRequests'), where('unitId', '==', unitId), where('status', 'in', PENDING_STATUSES)),
    (snap) => onRequests(snap.docs.map((d) => ({ ...(d.data() as Omit<UnitLeaveRequestDoc, 'id'>), id: d.id }))),
    () => onRequests([])
  );
