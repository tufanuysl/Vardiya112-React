import type { AppSettings, RefRecord } from '../types';
import {
  addDays,
  createLocalDate,
  isSecurityNwhMode,
  isTechnicalTeamMode,
  querySingleDayForGroup,
  toISODate,
} from '../shiftEngine';
import { checkSwapRest, type ShiftKind } from './restCheck';

/**
 * Takas bulucu: "O gün kim müsait?"
 *
 * Kişinin vermek istediği nöbet için, o gün nöbeti olmayan grupları bulur. Her grup için, karşılığında
 * kişinin alabileceği nöbetleri (karşı grubun çalıştığı, kişinin boş olduğu günler) listeler. Çakışan ya da
 * ara vermeden uzun çalışma doğuran seçenekler atılır; dinlenmeyi kısaltanlar en sona konur ve en kısa
 * kalan dinlenme yazılır. Hepsi telefonda hesaplanır.
 */

export interface SwapTakeOption {
  date: string;
  shiftType: ShiftKind;
  /** Takas iki taraftan birinde dinlenmeyi düzenin altına indiriyorsa en kısa kalan dinlenme, saat. */
  shortestRest: number | null;
}

export interface SwapCandidateGroup {
  groupIdx: number;
  members: string[];
  /** Karşılığında alınabilecek nöbetler, vermek istenen güne yakınlığa göre sıralı. */
  options: SwapTakeOption[];
}

export interface SwapFinderOptions {
  /** Vermek istenen günün kaç gün öncesine ve sonrasına bakılsın. */
  windowDays?: number;
  /** Bir grup için en çok kaç seçenek gösterilsin. */
  maxOptions?: number;
  /** Bu günden önceki günler seçenek olmaz (bugün dahil değil). */
  todayISO?: string;
}

const shiftsOf = (iso: string, g: number, settings: AppSettings, refs: RefRecord[]) => {
  const info = querySingleDayForGroup(iso, g, settings, refs, []);
  return [info.dayShift, info.nightShift].filter(Boolean) as Array<{ shiftType: ShiftKind }>;
};

export const splitMembers = (raw: string | undefined): string[] =>
  (raw || '')
    .split(/[,;\n]+/)
    .map((s) => s.trim().replace(/\s+/g, ' '))
    .filter(Boolean);

/** Takas bulucu yalnız klasik grup döngüsünde çalışır. */
export const isSwapFinderSupported = (settings: AppSettings): boolean =>
  !isSecurityNwhMode(settings) && !isTechnicalTeamMode(settings) && (settings.numGroups || 0) > 1;

export const findSwapCandidates = (
  giveDate: string,
  myGroupIdx: number,
  settings: AppSettings,
  refs: RefRecord[],
  opts: SwapFinderOptions = {}
): SwapCandidateGroup[] => {
  if (!refs || refs.length === 0 || !isSwapFinderSupported(settings)) return [];
  if (shiftsOf(giveDate, myGroupIdx, settings, refs).length === 0) return [];
  const windowDays = opts.windowDays ?? 14;
  const maxOptions = opts.maxOptions ?? 3;
  const todayISO = opts.todayISO ?? toISODate(new Date());
  const base = createLocalDate(giveDate);

  // Yakından uzağa: +1, -1, +2, -2 ...
  const offsets: number[] = [];
  for (let i = 1; i <= windowDays; i++) offsets.push(i, -i);

  const out: SwapCandidateGroup[] = [];
  for (let g = 0; g < settings.numGroups; g++) {
    if (g === myGroupIdx) continue;
    if (shiftsOf(giveDate, g, settings, refs).length > 0) continue; // o gün kendisi nöbette
    const found: Array<SwapTakeOption & { order: number }> = [];
    offsets.forEach((off, order) => {
      const iso = toISODate(addDays(base, off));
      if (iso <= todayISO) return;
      if (shiftsOf(iso, myGroupIdx, settings, refs).length > 0) return; // ben o gün nöbetteyim
      const theirs = shiftsOf(iso, g, settings, refs);
      for (const s of settings.is24HourSystem ? theirs.slice(0, 1) : theirs) {
        const rest = checkSwapRest(
          { requesterGroupIdx: myGroupIdx, giveDate, partnerGroupIdx: g, takeDate: iso, takeShiftType: s.shiftType },
          settings,
          refs
        );
        const issues = [...rest.requester, ...rest.partner];
        if (issues.some((i) => i.kind !== 'short-rest')) continue;
        const shortestRest = issues.length > 0 ? Math.min(...issues.map((i) => i.hours)) : null;
        found.push({ date: iso, shiftType: s.shiftType, shortestRest, order });
      }
    });
    const options: SwapTakeOption[] = found
      .sort(
        (a, b) =>
          (a.shortestRest === null ? 0 : 1) - (b.shortestRest === null ? 0 : 1) ||
          (b.shortestRest ?? 0) - (a.shortestRest ?? 0) ||
          a.order - b.order
      )
      .slice(0, maxOptions)
      .map(({ date, shiftType, shortestRest }) => ({ date, shiftType, shortestRest }));
    out.push({ groupIdx: g, members: splitMembers(settings.groupMembers[g]), options });
  }
  // Dinlenmesi uygun seçeneği olan gruplar önce, sonra en uzun dinlenme kalan
  const rank = (c: SwapCandidateGroup) => {
    const best = c.options[0];
    if (!best) return Number.POSITIVE_INFINITY;
    return best.shortestRest === null ? -1 : 1000 - best.shortestRest;
  };
  return out.sort((a, b) => rank(a) - rank(b) || a.groupIdx - b.groupIdx);
};
