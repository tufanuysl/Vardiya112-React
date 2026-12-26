import type { AppSettings, NoteItem, RefRecord } from '../types';
import { querySingleDayForGroup } from '../shiftEngine';
import { getMyShiftOnDate } from './myShift';
import { getTurkishOfficialHolidayName } from './turkishHolidays';

/**
 * Ortak boş gün bulucu: kişinin ve seçtiği grupların (bir arkadaşı, başka grupta çalışan eşi) aynı anda
 * nöbetsiz olduğu günleri bulur. Kişinin kendi izin ve takas kayıtları hesaba katılır; seçilen grupların
 * kişisel izin ve takasları bilinmediği için yalnız grup döngüsüne bakılır.
 */

export interface CommonFreeDay {
  iso: string;
  /** Cumartesi ya da pazar */
  weekend: boolean;
  /** Resmî tatilse adı */
  holiday: string;
  /** Biri o sabah gece ya da 24 saat nöbetinden çıkıyor */
  afterNight: boolean;
}

const pad = (n: number) => String(n).padStart(2, '0');
const isoOf = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export const findCommonFreeDays = (
  from: Date,
  days: number,
  groups: number[],
  settings: AppSettings,
  refs: RefRecord[],
  notes: NoteItem[]
): CommonFreeDay[] => {
  if (!refs || refs.length === 0) return [];
  const groupShift = (iso: string, g: number) => querySingleDayForGroup(iso, g, settings, refs, []);
  const out: CommonFreeDay[] = [];
  for (let i = 0; i < days; i++) {
    const day = new Date(from.getFullYear(), from.getMonth(), from.getDate() + i, 12);
    const iso = isoOf(day);
    if (getMyShiftOnDate(iso, settings, refs, notes)) continue;
    if (groups.some((g) => {
      const info = groupShift(iso, g);
      return Boolean(info.dayShift || info.nightShift);
    })) continue;
    const prevISO = isoOf(new Date(day.getFullYear(), day.getMonth(), day.getDate() - 1, 12));
    const myPrev = getMyShiftOnDate(prevISO, settings, refs, notes);
    const afterNight =
      Boolean(myPrev && myPrev.label !== 'Sabah') ||
      groups.some((g) => {
        const info = groupShift(prevISO, g);
        return Boolean(info.nightShift) || Boolean(settings.is24HourSystem && info.dayShift);
      });
    out.push({
      iso,
      weekend: day.getDay() === 0 || day.getDay() === 6,
      holiday: getTurkishOfficialHolidayName(iso) || '',
      afterNight,
    });
  }
  return out;
};
