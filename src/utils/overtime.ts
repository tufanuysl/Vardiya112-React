import { isWeekendOrOfficialHoliday } from './turkishHolidays';

/**
 * Fazla çalışma (fazla mesai) sayacı.
 *
 * Ayın yasal çalışma süresi: hafta içi ve resmî tatil olmayan her gün için günlük süre (varsayılan 8 saat).
 * Hafta içine denk gelen izin ve rapor günleri bu süreden düşülür. Nöbetle çalışılan saat bunu aşıyorsa
 * aradaki fark fazla saattir. Sonuç tahminidir; resmî tutar bordrodan gelir.
 * Arife yarım günleri resmî tatil listesinde olmadığı için tam iş günü sayılır.
 */

export const DEFAULT_DAILY_NORM_HOURS = 8;

const pad = (n: number) => String(n).padStart(2, '0');

/** Ayın iş günü sayısı (hafta sonu ve resmî tatiller hariç). month: 1-12 */
export const countWorkdaysInMonth = (year: number, month: number): number => {
  const last = new Date(year, month, 0).getDate();
  let n = 0;
  for (let d = 1; d <= last; d++) {
    if (!isWeekendOrOfficialHoliday(`${year}-${pad(month)}-${pad(d)}`)) n++;
  }
  return n;
};

/** Verilen günlerden iş gününe denk gelenlerin sayısı (izin günlerinin normdan düşülmesi için). */
export const countWorkdaysAmong = (isoDates: Iterable<string>): number => {
  const seen = new Set<string>();
  for (const iso of isoDates) {
    if (iso && !isWeekendOrOfficialHoliday(iso)) seen.add(iso);
  }
  return seen.size;
};

export interface MonthOvertime {
  workdays: number;
  leaveWorkdays: number;
  normHours: number;
  workedHours: number;
  overtimeHours: number;
}

export const computeMonthOvertime = (input: {
  year: number;
  month: number;
  workedHours: number;
  leaveWorkdays?: number;
  dailyNormHours?: number;
}): MonthOvertime => {
  const daily = input.dailyNormHours && input.dailyNormHours > 0 ? input.dailyNormHours : DEFAULT_DAILY_NORM_HOURS;
  const workdays = countWorkdaysInMonth(input.year, input.month);
  const leaveWorkdays = Math.min(workdays, Math.max(0, input.leaveWorkdays || 0));
  const normHours = (workdays - leaveWorkdays) * daily;
  const workedHours = Math.max(0, Math.round(input.workedHours));
  return {
    workdays,
    leaveWorkdays,
    normHours,
    workedHours,
    overtimeHours: Math.max(0, workedHours - normHours),
  };
};

export interface OvertimePayEstimate {
  paidHours: number;
  amount: number | null;
  cappedHours: number;
}

/** Saat ücreti girilmişse tahmini tutar; aylık üst sınır varsa fazlası ödenmez. */
export const estimateOvertimePay = (
  overtimeHours: number,
  hourlyRate: number | null,
  monthlyCap: number | null
): OvertimePayEstimate => {
  const hours = Math.max(0, overtimeHours);
  const paidHours = monthlyCap !== null && monthlyCap >= 0 ? Math.min(hours, monthlyCap) : hours;
  return {
    paidHours,
    cappedHours: hours - paidHours,
    amount: hourlyRate !== null && hourlyRate > 0 ? Math.round(paidHours * hourlyRate * 100) / 100 : null,
  };
};
