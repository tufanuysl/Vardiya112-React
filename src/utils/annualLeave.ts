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

// ---------------------------------------------------------------------------
// İzin yanma uyarısı
// 657 sayılı Kanun'a göre cari yıl ile bir önceki yıl dışındaki kullanılmamış izinler düşer.
// Bu yüzden geçen yıldan devreden günler bu yılın 31 Aralık'ına kadar kullanılmalıdır.
// Kullanılan günlerin önce geçen yıldan devredenden düşüldüğü varsayılır.
// ---------------------------------------------------------------------------

/** Memurlarda yıllık izin: hizmeti 10 yıla kadar (10 dahil) 20 gün, 10 yıldan fazla 30 gün. */
export const ANNUAL_LEAVE_PRESETS: Array<{ days: number; label: string }> = [
  { days: 20, label: '20 gün · hizmetin 10 yıla kadar' },
  { days: 30, label: '30 gün · hizmetin 10 yıldan fazla' },
];

export interface CarryoverExpiry {
  /** Geçen yıldan devredip henüz kullanılmamış gün. */
  carryLeft: number;
  /** Onay bekleyen yıllık izinler de onaylanırsa kalan devreden gün. */
  carryLeftAfterPending: number;
  /** Devreden günlerin düştüğü gün (YYYY-12-31). */
  expiresOn: string;
  /** Bugünden son güne kalan takvim günü (son gün dahil). */
  daysUntil: number;
  /** Son 60 gün içinde mi? */
  urgent: boolean;
  /** Bu yılın hakkından gelecek yıla devredecek gün (izin hakkı yazılıysa). */
  nextYearCarry: number | null;
}

const daysBetween = (from: Date, toISO: string): number => {
  const [y, m, d] = toISO.split('-').map(Number);
  const a = Date.UTC(from.getFullYear(), from.getMonth(), from.getDate());
  const b = Date.UTC(y, m - 1, d);
  return Math.round((b - a) / 86400000);
};

export const computeCarryoverExpiry = (
  settings: AnnualLeaveSettings,
  usedDays: number,
  pendingDays: number,
  year: number,
  today: Date = new Date()
): CarryoverExpiry => {
  const used = Math.max(0, usedDays);
  const carryLeft = Math.max(0, settings.carryover - used);
  const carryLeftAfterPending = Math.max(0, carryLeft - Math.max(0, pendingDays));
  const expiresOn = `${year}-12-31`;
  const daysUntil = daysBetween(today, expiresOn) + 1;
  const usedFromAllowance = Math.max(0, used - settings.carryover);
  return {
    carryLeft,
    carryLeftAfterPending,
    expiresOn,
    daysUntil,
    urgent: daysUntil > 0 && daysUntil <= 60,
    nextYearCarry: settings.allowance === null ? null : Math.max(0, settings.allowance - usedFromAllowance),
  };
};

/**
 * Yeni yıla geçerken "geçen yıldan kalan" için öneri: geçen yılın hakkından kullanılmayan gün.
 * Geçen yıl için bu telefonda izin hakkı yazılmamışsa öneri yoktur.
 */
export const suggestCarryoverFromPreviousYear = (notes: NoteItem[], year: number): number | null => {
  const prev = getAnnualLeaveSettings(year - 1);
  if (prev.allowance === null) return null;
  const usedPrev = countUsedAnnualLeaveDays(notes, year - 1);
  return Math.max(0, prev.allowance - Math.max(0, usedPrev - prev.carryover));
};

export const LEAVE_EXPIRY_ID_START = 70600;
export const LEAVE_EXPIRY_ID_END = 70610;

export interface LeaveExpiryReminder {
  id: number;
  at: Date;
  title: string;
  body: string;
}

/** Devreden izin varsa 1 Kasım, 1 Aralık ve 15 Aralık sabahı birer hatırlatma. */
export const buildLeaveExpiryReminders = (
  carryLeft: number,
  year: number,
  now: Date = new Date()
): LeaveExpiryReminder[] => {
  if (carryLeft <= 0) return [];
  const slots: Array<[number, number]> = [
    [10, 1],
    [11, 1],
    [11, 15],
  ];
  return slots
    .map(([month, day], i) => ({
      id: LEAVE_EXPIRY_ID_START + i,
      at: new Date(year, month, day, 10, 0, 0, 0),
      title: 'Geçen yıldan kalan iznin var',
      body: `${carryLeft} gün yıllık iznin 31 Aralık'ta düşecek. Kullanmak için dilekçeni şimdiden ver.`,
    }))
    .filter((r) => r.at.getTime() > now.getTime());
};
