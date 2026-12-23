import { auth } from '../firebase';
import { NoteItem, UnitLeaveRequestDoc } from '../types';

/**
 * Kalan izin sayacı: yıllık izin hakkı bu cihazda saklanır (sunucu şemasına dokunmaz);
 * kullanılan günler uygulamadaki "Yıllık İzin" kayıtlarından sayılır.
 */
export interface AnnualLeaveSettings {
  allowance: number | null;
  carryover: number;
}

// Ortak kullanılan telefonda bir hesabın izin hakkı diğerine görünmez.
const storageKey = () => `vardiya112.annualLeave.v1:${auth.currentUser?.uid || 'local'}`;
export const ANNUAL_LEAVE_CHANGED_EVENT = 'vardiya112:annual-leave-changed';

const readAll = (): Record<string, AnnualLeaveSettings> => {
  try {
    const raw = localStorage.getItem(storageKey());
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
};

export const getAnnualLeaveSettings = (year: number): AnnualLeaveSettings => {
  const entry = readAll()[String(year)];
  return {
    allowance:
      entry && typeof entry.allowance === 'number' && entry.allowance >= 0 ? entry.allowance : null,
    carryover: entry && typeof entry.carryover === 'number' && entry.carryover >= 0 ? entry.carryover : 0,
  };
};

export const saveAnnualLeaveSettings = (year: number, value: AnnualLeaveSettings): void => {
  try {
    const all = readAll();
    all[String(year)] = value;
    localStorage.setItem(storageKey(), JSON.stringify(all));
    window.dispatchEvent(new Event(ANNUAL_LEAVE_CHANGED_EVENT));
  } catch {
    // Depolama kapalıysa sessizce geç
  }
};

export const isAnnualLeaveDesc = (desc: string | undefined): boolean =>
  (desc || '').toLocaleLowerCase('tr-TR').includes('yıllık');

/** Yıl içinde "Yıllık İzin" olarak kayıtlı benzersiz gün sayısı. */
export const countUsedAnnualLeaveDays = (notes: NoteItem[], year: number): number => {
  const prefix = `${year}-`;
  const days = new Set<string>();
  for (const n of notes) {
    if (n.type === 'İzin / Rapor' && n.date?.startsWith(prefix) && isAnnualLeaveDesc(n.desc)) {
      days.add(n.date);
    }
  }
  return days.size;
};

const inclusiveDays = (startISO: string, endISO: string): number => {
  const [ys, ms, ds] = startISO.split('-').map(Number);
  const [ye, me, de] = (endISO || startISO).split('-').map(Number);
  const a = Date.UTC(ys, ms - 1, ds);
  const b = Date.UTC(ye, me - 1, de);
  if (Number.isNaN(a) || Number.isNaN(b) || b < a) return 1;
  return Math.round((b - a) / 86400000) + 1;
};

/** Henüz onaylanmamış yıllık izin taleplerinin gün sayısı (yalnızca o yıla düşen talepler). */
export const countPendingAnnualLeaveDays = (requests: UnitLeaveRequestDoc[], year: number): number => {
  let total = 0;
  for (const r of requests) {
    const pending = typeof r.status === 'string' && r.status.startsWith('PENDING');
    if (pending && r.type === 'İzin / Rapor' && isAnnualLeaveDesc(r.desc) && r.startDate?.startsWith(`${year}-`)) {
      total += inclusiveDays(r.startDate, r.endDate || r.startDate);
    }
  }
  return total;
};

export const getRemainingAnnualLeave = (notes: NoteItem[], year: number): number | null => {
  const s = getAnnualLeaveSettings(year);
  if (s.allowance === null) return null;
  return s.allowance + s.carryover - countUsedAnnualLeaveDays(notes, year);
};
