import { auth } from '../firebase';

/**
 * Nöbet borcu defteri: "benim yerime girdi, sonra ödeyeceğim" gibi karşılığı sonra verilecek
 * değişimlerin kişisel kaydı. Yalnız bu telefonda tutulur; karşı taraf görmez.
 */
export type DebtDirection = 'i_owe' | 'owes_me';

export interface ShiftDebt {
  id: string;
  person: string;
  direction: DebtDirection;
  /** Yerine girilen ya da girdiğin nöbetin günü (YYYY-MM-DD) */
  date: string;
  note: string;
  settled: boolean;
  /** Ödendiği gün (YYYY-MM-DD), ödenmediyse boş */
  settledOn: string;
}

export interface DebtBalance {
  person: string;
  /** Artı: sana borçlu; eksi: sen borçlusun */
  net: number;
  open: number;
}

const storageKey = () => `vardiya112.shiftDebts.v1:${auth.currentUser?.uid || 'local'}`;
export const SHIFT_DEBTS_CHANGED_EVENT = 'vardiya112:shift-debts-changed';
const ISO_RE = /^\d{4}-\d{2}-\d{2}$/;

const clean = (raw: unknown): ShiftDebt | null => {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const person = typeof r.person === 'string' ? r.person.trim().slice(0, 100) : '';
  const date = typeof r.date === 'string' && ISO_RE.test(r.date) ? r.date : '';
  if (!person || !date || typeof r.id !== 'string') return null;
  return {
    id: r.id,
    person,
    direction: r.direction === 'owes_me' ? 'owes_me' : 'i_owe',
    date,
    note: typeof r.note === 'string' ? r.note.slice(0, 200) : '',
    settled: r.settled === true,
    settledOn: typeof r.settledOn === 'string' && ISO_RE.test(r.settledOn) ? r.settledOn : '',
  };
};

export const getShiftDebts = (): ShiftDebt[] => {
  try {
    const raw = localStorage.getItem(storageKey());
    const parsed = raw ? JSON.parse(raw) : [];
    return (Array.isArray(parsed) ? parsed : []).map(clean).filter((d): d is ShiftDebt => d !== null);
  } catch {
    return [];
  }
};

export const saveShiftDebts = (list: ShiftDebt[]): void => {
  try {
    localStorage.setItem(storageKey(), JSON.stringify(list));
    window.dispatchEvent(new Event(SHIFT_DEBTS_CHANGED_EVENT));
  } catch {
    // Depolama kapalıysa sessizce geç
  }
};

export const newShiftDebtId = (): string => `d${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

const personKey = (name: string) => name.trim().toLocaleLowerCase('tr-TR').replace(/\s+/g, ' ');

/** Kişi kişi açık borç dengesi; ödenmişler sayılmaz. Dengesi sıfır olmayanlar önce. */
export const computeDebtBalances = (list: ShiftDebt[]): DebtBalance[] => {
  const map = new Map<string, DebtBalance>();
  for (const d of list) {
    if (d.settled) continue;
    const key = personKey(d.person);
    const b = map.get(key) || { person: d.person, net: 0, open: 0 };
    b.net += d.direction === 'owes_me' ? 1 : -1;
    b.open += 1;
    map.set(key, b);
  }
  return [...map.values()].sort(
    (a, b) => Number(b.net !== 0) - Number(a.net !== 0) || Math.abs(b.net) - Math.abs(a.net) || a.person.localeCompare(b.person, 'tr')
  );
};

/** Açık kayıtlar önce ve en eskiden yeniye; ödenmişler sonra, en yeni ödenen önce. */
export const sortShiftDebts = (list: ShiftDebt[]): ShiftDebt[] =>
  [...list].sort((a, b) =>
    a.settled !== b.settled
      ? Number(a.settled) - Number(b.settled)
      : a.settled
      ? b.settledOn.localeCompare(a.settledOn)
      : a.date.localeCompare(b.date)
  );
