import type { AppSettings, RefRecord, ShiftInstance } from '../types';
import {
  addDays,
  createLocalDate,
  getRestHoursAfterShift,
  getShiftDurations,
  querySingleDayForGroup,
  toISODate,
} from '../shiftEngine';

/**
 * Nöbet değişimi dinlenme denetimi.
 *
 * Bir değişimden sonra kişinin nöbetleri arasında kalan süreyi, değişim yokkenki hâliyle karşılaştırır.
 * Yalnız değişimin yeni yarattığı kısa dinlenmeleri, çakışmaları ve üst üste uzun çalışmaları bildirir;
 * döngünün kendi düzeni hiç uyarı üretmez. Uyarıdır, kaydı ya da onayı durdurmaz.
 */

export type ShiftKind = 'GUNDUZ' | 'AKSAM';

/** Kişinin bir değişimde verdiği ve aldığı nöbet. */
export interface SwapMove {
  /** Kişinin nöbetini verdiği gün ve o günkü grubu (kendi grubu). */
  give: { date: string; groupIdx: number; shiftType?: ShiftKind };
  /** Kişinin karşılığında tuttuğu gün, o günkü nöbetçi grup ve vardiya. */
  take: { date: string; groupIdx: number; shiftType: ShiftKind };
}

export type RestIssueKind = 'overlap' | 'long-run' | 'short-rest';

export interface RestIssue {
  kind: RestIssueKind;
  /** Sorunun başladığı nöbetin günü (ISO). */
  date: string;
  /** Kalan dinlenme ya da üst üste çalışma, saat. */
  hours: number;
  /** Kuralın istediği dinlenme, saat (yalnız short-rest). */
  requiredHours?: number;
  message: string;
}

const WINDOW_PAD_DAYS = 4;

const roundH = (ms: number) => Math.round((ms / 3600000) * 10) / 10;

const dayMonthTR = (iso: string): string => {
  const d = createLocalDate(iso);
  return d.toLocaleDateString('tr-TR', { day: 'numeric', month: 'long' });
};

const kindLabel = (s: ShiftInstance, settings: AppSettings): string =>
  settings.is24HourSystem ? '24 saat' : s.shiftType === 'GUNDUZ' ? 'gündüz' : 'gece';

const shiftsOfGroupOn = (
  iso: string,
  groupIdx: number,
  settings: AppSettings,
  refs: RefRecord[]
): ShiftInstance[] => {
  const info = querySingleDayForGroup(iso, groupIdx, settings, refs, []);
  return [info.dayShift, info.nightShift].filter((s): s is ShiftInstance => Boolean(s));
};

const pickTaken = (
  iso: string,
  groupIdx: number,
  type: ShiftKind,
  settings: AppSettings,
  refs: RefRecord[]
): ShiftInstance[] => {
  const list = shiftsOfGroupOn(iso, groupIdx, settings, refs);
  if (settings.is24HourSystem) return list.slice(0, 1);
  return list.filter((s) => s.shiftType === type);
};

const keyOf = (s: ShiftInstance) => `${s.startDT.getTime()}-${s.endDT.getTime()}`;

/** Kişinin pencere içindeki nöbetleri: kendi grubunun döngüsü, verdikleri çıkarılmış, aldıkları eklenmiş. */
export const buildPersonShifts = (
  ownGroupIdx: number,
  fromISO: string,
  toISO: string,
  moves: SwapMove[],
  settings: AppSettings,
  refs: RefRecord[]
): ShiftInstance[] => {
  const out = new Map<string, ShiftInstance & { iso: string }>();
  const start = createLocalDate(fromISO);
  const end = createLocalDate(toISO);
  for (let d = start; d.getTime() <= end.getTime(); d = addDays(d, 1)) {
    const iso = toISODate(d);
    for (const s of shiftsOfGroupOn(iso, ownGroupIdx, settings, refs)) out.set(keyOf(s), { ...s, iso });
  }
  for (const m of moves) {
    const own = shiftsOfGroupOn(m.give.date, m.give.groupIdx, settings, refs);
    const sameType = m.give.shiftType ? own.filter((s) => s.shiftType === m.give.shiftType) : [];
    for (const s of sameType.length > 0 ? sameType : own) out.delete(keyOf(s));
  }
  for (const m of moves) {
    for (const s of pickTaken(m.take.date, m.take.groupIdx, m.take.shiftType, settings, refs)) {
      out.set(keyOf(s), { ...s, iso: m.take.date });
    }
  }
  return [...out.values()]
    .filter((s) => s.iso >= fromISO && s.iso <= toISO)
    .sort((a, b) => a.startDT.getTime() - b.startDT.getTime());
};

interface Gap {
  prev: ShiftInstance;
  next: ShiftInstance;
  hours: number;
}

const gapsOf = (shifts: ShiftInstance[]): Gap[] =>
  shifts.slice(1).map((next, i) => ({
    prev: shifts[i],
    next,
    hours: roundH(next.startDT.getTime() - shifts[i].endDT.getTime()),
  }));

const isoOf = (s: ShiftInstance) => toISODate(s.startDT);

const findIssues = (shifts: ShiftInstance[], settings: AppSettings): RestIssue[] => {
  const issues: RestIssue[] = [];
  const gaps = gapsOf(shifts);
  for (const g of gaps) {
    if (g.hours < 0) {
      issues.push({
        kind: 'overlap',
        date: isoOf(g.next),
        hours: g.hours,
        message: `${dayMonthTR(isoOf(g.next))} ${kindLabel(g.next, settings)} nöbeti, önceki nöbet bitmeden başlıyor.`,
      });
      continue;
    }
    if (g.hours <= 0) continue; // ardışık; aşağıda üst üste süre olarak sayılır
    const required = getRestHoursAfterShift(g.prev.shiftType, settings);
    if (typeof required === 'number' && required > 0 && g.hours < required) {
      issues.push({
        kind: 'short-rest',
        date: isoOf(g.prev),
        hours: g.hours,
        requiredHours: required,
        message: `${dayMonthTR(isoOf(g.prev))} ${kindLabel(g.prev, settings)} nöbetinden sonra ${g.hours} saat dinlenme kalıyor; düzende ${required} saat.`,
      });
    }
  }
  // Ara vermeden birbirine eklenen nöbetler: düzendeki en uzun tek nöbetten uzun süren her zincir
  const maxSingle = Math.max(...getShiftDurations(settings));
  let runStart = 0;
  for (let i = 1; i <= shifts.length; i++) {
    const contiguous = i < shifts.length && shifts[i].startDT.getTime() <= shifts[i - 1].endDT.getTime();
    if (contiguous) continue;
    if (i - runStart > 1) {
      const first = shifts[runStart];
      const lastEnd = Math.max(...shifts.slice(runStart, i).map((s) => s.endDT.getTime()));
      const total = roundH(lastEnd - first.startDT.getTime());
      if (total > maxSingle) {
        issues.push({
          kind: 'long-run',
          date: isoOf(first),
          hours: total,
          message: `${dayMonthTR(isoOf(first))} başlayan nöbetlerle ara vermeden ${total} saat çalışma oluşuyor.`,
        });
      }
    }
    runStart = i;
  }
  return issues;
};

const issueKey = (i: RestIssue) => `${i.kind}|${i.date}|${i.hours}`;

/**
 * Bir kişi için değişimin getirdiği dinlenme sorunları.
 * `existing`: kişinin bu değişimden önce zaten kayıtlı değişimleri (varsa).
 */
export const checkSwapRestForPerson = (
  ownGroupIdx: number,
  move: SwapMove,
  settings: AppSettings,
  refs: RefRecord[],
  existing: SwapMove[] = []
): RestIssue[] => {
  if (!refs || refs.length === 0 || !move.give.date || !move.take.date) return [];
  const near = [move.give.date, move.take.date].sort();
  const from = toISODate(addDays(createLocalDate(near[0]), -WINDOW_PAD_DAYS));
  const to = toISODate(addDays(createLocalDate(near[near.length - 1]), WINDOW_PAD_DAYS));
  const relevant = existing.filter(
    (m) => (m.give.date >= from && m.give.date <= to) || (m.take.date >= from && m.take.date <= to)
  );
  const before = findIssues(buildPersonShifts(ownGroupIdx, from, to, relevant, settings, refs), settings);
  const after = findIssues(buildPersonShifts(ownGroupIdx, from, to, [...relevant, move], settings, refs), settings);
  const old = new Set(before.map(issueKey));
  return after.filter((i) => !old.has(issueKey(i)));
};

export interface SwapRestInput {
  /** Değişimi isteyen kişinin grubu ve verdiği gün. */
  requesterGroupIdx: number;
  giveDate: string;
  /** Karşı kişinin grubu; isteyenin alacağı gün ve vardiya. */
  partnerGroupIdx: number | null;
  takeDate: string;
  takeShiftType: ShiftKind;
}

export interface SwapRestResult {
  requester: RestIssue[];
  partner: RestIssue[];
}

/** İki taraf için birlikte denetler: isteyen karşı tarafın nöbetini tutar, karşı taraf isteyeninkini. */
export const checkSwapRest = (
  input: SwapRestInput,
  settings: AppSettings,
  refs: RefRecord[],
  existing: { requester?: SwapMove[]; partner?: SwapMove[] } = {}
): SwapRestResult => {
  const { requesterGroupIdx, giveDate, partnerGroupIdx, takeDate, takeShiftType } = input;
  if (partnerGroupIdx === null || partnerGroupIdx === undefined || partnerGroupIdx < 0) {
    return { requester: [], partner: [] };
  }
  const own = shiftsOfGroupOn(giveDate, requesterGroupIdx, settings, refs);
  const givenType: ShiftKind | undefined = own.find((s) => s.shiftType === takeShiftType)?.shiftType ?? own[0]?.shiftType;
  const requester = checkSwapRestForPerson(
    requesterGroupIdx,
    {
      give: { date: giveDate, groupIdx: requesterGroupIdx, shiftType: givenType },
      take: { date: takeDate, groupIdx: partnerGroupIdx, shiftType: takeShiftType },
    },
    settings,
    refs,
    existing.requester
  );
  const partner = givenType
    ? checkSwapRestForPerson(
        partnerGroupIdx,
        {
          give: { date: takeDate, groupIdx: partnerGroupIdx, shiftType: takeShiftType },
          take: { date: giveDate, groupIdx: requesterGroupIdx, shiftType: givenType },
        },
        settings,
        refs,
        existing.partner
      )
    : [];
  return { requester, partner };
};
