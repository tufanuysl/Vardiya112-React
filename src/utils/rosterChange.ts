/**
 * "Nöbetlerin değişti" bildirimi.
 *
 * Kişinin önümüzdeki günlerdeki nöbetleri bu telefonda bir anlık görüntü olarak saklanır. Çizelge
 * değiştiğinde (yönetici düzenlemesi, onaylanan takas ya da izin) yeni hâl bununla karşılaştırılır ve
 * değişen günler gösterilir. Kişi "Gördüm" deyince anlık görüntü yenilenir. Sunucu gerekmez.
 */

/** Gün -> o günkü nöbet etiketi; nöbet yoksa boş metin. */
export type ShiftSnapshot = Record<string, string>;

export interface RosterChange {
  date: string;
  before: string;
  after: string;
}

export const ROSTER_SNAPSHOT_DAYS = 60;

const pad = (n: number) => String(n).padStart(2, '0');
const isoOf = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export const buildShiftSnapshot = (
  from: Date,
  days: number,
  labelOn: (iso: string) => string | null
): ShiftSnapshot => {
  const out: ShiftSnapshot = {};
  for (let i = 0; i < days; i++) {
    const iso = isoOf(new Date(from.getFullYear(), from.getMonth(), from.getDate() + i, 12));
    out[iso] = labelOn(iso) || '';
  }
  return out;
};

/** Yalnız iki görüntüde de bulunan, bugün ve sonrasındaki günler karşılaştırılır. */
export const diffShiftSnapshots = (before: ShiftSnapshot, after: ShiftSnapshot, todayISO: string): RosterChange[] =>
  Object.keys(before)
    .filter((iso) => iso >= todayISO && iso in after && before[iso] !== after[iso])
    .sort()
    .map((date) => ({ date, before: before[date], after: after[date] }));

const KEY_PREFIX = 'vardiya112.rosterSnapshot.v1:';

export const loadShiftSnapshot = (owner: string): ShiftSnapshot | null => {
  try {
    const raw = localStorage.getItem(KEY_PREFIX + owner);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as ShiftSnapshot) : null;
  } catch {
    return null;
  }
};

export const saveShiftSnapshot = (owner: string, snapshot: ShiftSnapshot): void => {
  try {
    localStorage.setItem(KEY_PREFIX + owner, JSON.stringify(snapshot));
  } catch {
    // Depolama kapalıysa bildirim çıkmaz, başka bir şey bozulmaz.
  }
};

const TR_DAYS = ['Paz', 'Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt'];
const TR_MONTHS = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'];

export const describeRosterChange = (c: RosterChange): string => {
  const [y, m, d] = c.date.split('-').map(Number);
  const day = `${d} ${TR_MONTHS[m - 1]} ${TR_DAYS[new Date(y, m - 1, d, 12).getDay()]}`;
  const name = (v: string) => (v ? v : 'nöbet yok');
  return `${day}: ${name(c.before)} → ${name(c.after)}`;
};
