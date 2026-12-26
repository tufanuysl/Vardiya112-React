import { auth } from '../firebase';

/** Fazla mesai tahmini için kişinin girdiği saat ücreti ve aylık üst sınır. Yalnız bu cihazda durur. */
export interface OvertimeSettings {
  hourlyRate: number | null;
  monthlyCap: number | null;
  /** Kurumun fazla çalışmayı nasıl karşıladığı: izinle (varsayılan) ya da ücretle. */
  compensation: 'leave' | 'pay';
}

// Ortak kullanılan telefonda bir hesabın ayarı diğerine görünmez.
const storageKey = () => `vardiya112.overtime.v1:${auth.currentUser?.uid || 'local'}`;
export const OVERTIME_SETTINGS_CHANGED_EVENT = 'vardiya112:overtime-settings-changed';

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : null);

export const getOvertimeSettings = (): OvertimeSettings => {
  try {
    const raw = localStorage.getItem(storageKey());
    const parsed = raw ? JSON.parse(raw) : {};
    return {
      hourlyRate: num(parsed?.hourlyRate),
      monthlyCap: num(parsed?.monthlyCap),
      compensation: parsed?.compensation === 'pay' ? 'pay' : 'leave',
    };
  } catch {
    return { hourlyRate: null, monthlyCap: null, compensation: 'leave' };
  }
};

export const saveOvertimeSettings = (value: OvertimeSettings): void => {
  try {
    localStorage.setItem(storageKey(), JSON.stringify(value));
    window.dispatchEvent(new Event(OVERTIME_SETTINGS_CHANGED_EVENT));
  } catch {
    // Depolama kapalıysa sessizce geç
  }
};

// Fazla çalışma defteri: takvimde açılan her ayın fazla saati yıl yıl saklanır (izin karşılığı için).
const ledgerKey = () => `vardiya112.overtimeLedger.v1:${auth.currentUser?.uid || 'local'}`;

const readLedger = (): Record<string, Record<string, number>> => {
  try {
    const raw = localStorage.getItem(ledgerKey());
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
};

export const getOvertimeLedger = (year: number): Record<string, number> => readLedger()[String(year)] || {};

export const recordMonthOvertime = (year: number, month: number, hours: number): void => {
  try {
    const all = readLedger();
    const y = all[String(year)] || {};
    if (y[String(month)] === hours) return;
    y[String(month)] = Math.max(0, Math.round(hours));
    all[String(year)] = y;
    localStorage.setItem(ledgerKey(), JSON.stringify(all));
  } catch {
    // Depolama kapalıysa sessizce geç
  }
};
