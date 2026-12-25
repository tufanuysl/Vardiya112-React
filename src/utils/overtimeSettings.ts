import { auth } from '../firebase';

/** Fazla mesai tahmini için kişinin girdiği saat ücreti ve aylık üst sınır. Yalnız bu cihazda durur. */
export interface OvertimeSettings {
  hourlyRate: number | null;
  monthlyCap: number | null;
}

// Ortak kullanılan telefonda bir hesabın ayarı diğerine görünmez.
const storageKey = () => `vardiya112.overtime.v1:${auth.currentUser?.uid || 'local'}`;
export const OVERTIME_SETTINGS_CHANGED_EVENT = 'vardiya112:overtime-settings-changed';

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : null);

export const getOvertimeSettings = (): OvertimeSettings => {
  try {
    const raw = localStorage.getItem(storageKey());
    const parsed = raw ? JSON.parse(raw) : {};
    return { hourlyRate: num(parsed?.hourlyRate), monthlyCap: num(parsed?.monthlyCap) };
  } catch {
    return { hourlyRate: null, monthlyCap: null };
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
