import type { AppSettings, RefRecord, ShiftInstance } from '../types';
import { addDays, querySingleDayForGroup, toISODate } from '../shiftEngine';

/**
 * Devir-teslim notu yardımcıları. Not, nöbetten çıkan grubun gelen gruba bıraktığı kısa yazıdır.
 * Kimlik: tarih_vardiya_gGrup (firestore.rules > handoverNotes create ile aynı).
 */

export type HandoverShiftType = 'GUNDUZ' | 'AKSAM' | '24';

/** Nöbet bittikten sonra not bırakılabilecek süre. */
export const HANDOVER_WRITE_WINDOW_HOURS = 3;
/** Nöbetin son bu kadar saatinde not yazılabilir. */
export const HANDOVER_EARLY_HOURS = 2;
/** Gelen notların gösterildiği süre (nöbet bitişinden sonra). */
export const HANDOVER_SHOW_HOURS = 24;
export const HANDOVER_TEXT_MAX = 600;

export const handoverNoteId = (shiftDate: string, shiftType: HandoverShiftType, groupIdx: number): string =>
  `${shiftDate}_${shiftType}_g${groupIdx}`;

export const handoverShiftType = (shift: ShiftInstance, settings: AppSettings): HandoverShiftType =>
  settings.is24HourSystem ? '24' : shift.shiftType;

export interface HandoverShift {
  shiftDate: string;
  shiftType: HandoverShiftType;
  groupIdx: number;
  startDT: Date;
  endDT: Date;
}

/**
 * Kişinin şu an not bırakabileceği nöbet: grubunun nöbetinin son saatleri ya da bitişinden
 * sonraki kısa süre. Yoksa null.
 */
export const findWritableHandoverShift = (
  now: Date,
  groupIdx: number,
  settings: AppSettings,
  refs: RefRecord[]
): HandoverShift | null => {
  if (!refs || refs.length === 0 || groupIdx < 0) return null;
  const earlyMs = HANDOVER_EARLY_HOURS * 3600000;
  const lateMs = HANDOVER_WRITE_WINDOW_HOURS * 3600000;
  let best: HandoverShift | null = null;
  for (const offset of [-1, 0]) {
    const iso = toISODate(addDays(now, offset));
    const info = querySingleDayForGroup(iso, groupIdx, settings, refs, []);
    for (const s of [info.dayShift, info.nightShift]) {
      if (!s) continue;
      const t = now.getTime();
      if (t >= s.endDT.getTime() - earlyMs && t <= s.endDT.getTime() + lateMs && t >= s.startDT.getTime()) {
        if (!best || s.endDT.getTime() > best.endDT.getTime()) {
          best = { shiftDate: iso, shiftType: handoverShiftType(s, settings), groupIdx, startDT: s.startDT, endDT: s.endDT };
        }
      }
    }
  }
  return best;
};

/** Notun ait olduğu nöbetin bitişi; bulunamazsa null. */
export const handoverShiftEnd = (
  note: { shiftDate: string; shiftType: HandoverShiftType; groupIdx: number },
  settings: AppSettings,
  refs: RefRecord[]
): Date | null => {
  const info = querySingleDayForGroup(note.shiftDate, note.groupIdx, settings, refs, []);
  const list = [info.dayShift, info.nightShift].filter((s): s is ShiftInstance => Boolean(s));
  const match = list.find((s) => handoverShiftType(s, settings) === note.shiftType) || list[0];
  return match ? match.endDT : null;
};

/** Gelen notlarda gösterilecek mi: nöbeti bitmiş (ya da bitmek üzere) ve son 24 saat içinde. */
export const isHandoverRecent = (end: Date | null, now: Date): boolean => {
  if (!end) return false;
  const t = now.getTime();
  return t >= end.getTime() - HANDOVER_EARLY_HOURS * 3600000 && t <= end.getTime() + HANDOVER_SHOW_HOURS * 3600000;
};
