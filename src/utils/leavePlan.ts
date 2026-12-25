/**
 * Yıllık izin planlama: personel yıl başında izin istediği dönemleri (en çok 3) girer,
 * yönetici aynı grupta çakışan istekleri tek listede görür.
 * Dönem biçimi: "YYYY-MM-DD..YYYY-MM-DD"
 */
export interface LeavePeriod {
  start: string;
  end: string;
}

export interface LeavePlan {
  id: string;
  ownerUid: string;
  personName: string;
  groupIdx: number;
  year: number;
  periods: string[];
  note: string;
}

export const MAX_PERIODS = 3;
const ISO = /^\d{4}-\d{2}-\d{2}$/;

export const leavePlanId = (uid: string, year: number) => `${uid}_${year}`;

export const parsePeriod = (raw: string): LeavePeriod | null => {
  const [start, end] = raw.split('..');
  return ISO.test(start || '') && ISO.test(end || '') && start <= end ? { start, end } : null;
};

export const formatPeriod = (p: LeavePeriod): string => `${p.start}..${p.end}`;

export const periodDays = (p: LeavePeriod): number => {
  const a = Date.UTC(+p.start.slice(0, 4), +p.start.slice(5, 7) - 1, +p.start.slice(8, 10));
  const b = Date.UTC(+p.end.slice(0, 4), +p.end.slice(5, 7) - 1, +p.end.slice(8, 10));
  return Math.round((b - a) / 86400000) + 1;
};

export const overlaps = (a: LeavePeriod, b: LeavePeriod) => a.start <= b.end && b.start <= a.end;

export interface PlanRow {
  plan: LeavePlan;
  period: LeavePeriod;
  /** Aynı grupta bu dönemle çakışan kişiler */
  clashesWith: string[];
}

/** Bütün istekler başlangıca göre; her satırda aynı gruptan çakışan kişiler. */
export const buildPlanRows = (plans: LeavePlan[]): PlanRow[] => {
  const flat = plans.flatMap((plan) =>
    plan.periods.map(parsePeriod).filter((p): p is LeavePeriod => p !== null).map((period) => ({ plan, period }))
  );
  return flat
    .map((row) => ({
      ...row,
      clashesWith: [
        ...new Set(
          flat
            .filter((o) => o.plan.id !== row.plan.id && o.plan.groupIdx === row.plan.groupIdx && overlaps(o.period, row.period))
            .map((o) => o.plan.personName)
        ),
      ],
    }))
    .sort((a, b) => (a.period.start === b.period.start ? a.plan.personName.localeCompare(b.plan.personName, 'tr') : a.period.start.localeCompare(b.period.start)));
};
