import type { AppSettings, RefRecord } from '../types';
import { querySingleDayForGroup } from '../shiftEngine';
import { isTurkishOfficialHoliday, isWeekendISO } from './turkishHolidays';

/**
 * Nöbet adaleti raporu: bir yıl içinde grup başına bayram/resmî tatil, hafta sonu ve gece nöbeti
 * sayısı; kişi başına takas, icap ve ek nöbet sayısı. Ortalamadan belirgin sapanlar işaretlenir.
 * Grup sayıları döngüden, kişi sayıları birim kayıtlarından hesaplanır.
 */

export interface GroupFairness {
  groupIdx: number;
  total: number;
  night: number;
  weekend: number;
  holiday: number;
  hours: number;
}

export interface PersonFairness {
  name: string;
  groupIdx: number;
  swapsGiven: number;
  swapsTaken: number;
  icap: number;
  extra: number;
}

export interface FairnessRecord {
  date: string;
  type: string;
  personName: string;
  groupIdx: number;
  swapWithPerson?: string;
}

const pad = (n: number) => String(n).padStart(2, '0');

export const computeGroupFairness = (
  year: number,
  settings: AppSettings,
  refs: RefRecord[],
  untilISO?: string
): GroupFairness[] => {
  const rows: GroupFairness[] = Array.from({ length: settings.numGroups }, (_, g) => ({
    groupIdx: g, total: 0, night: 0, weekend: 0, holiday: 0, hours: 0,
  }));
  if (!refs || refs.length === 0) return rows;
  for (let m = 1; m <= 12; m++) {
    const last = new Date(year, m, 0).getDate();
    for (let d = 1; d <= last; d++) {
      const iso = `${year}-${pad(m)}-${pad(d)}`;
      if (untilISO && iso > untilISO) return rows;
      const weekend = isWeekendISO(iso);
      const holiday = isTurkishOfficialHoliday(iso);
      for (const row of rows) {
        const info = querySingleDayForGroup(iso, row.groupIdx, settings, refs, []);
        for (const s of [info.dayShift, info.nightShift]) {
          if (!s) continue;
          row.total += 1;
          row.hours += s.durationHours;
          if (s.shiftType === 'AKSAM' || settings.is24HourSystem) row.night += 1;
          if (weekend) row.weekend += 1;
          if (holiday) row.holiday += 1;
        }
      }
    }
  }
  return rows;
};

const norm = (name: string) => (name || '').trim().toLocaleLowerCase('tr-TR').replace(/\s+/g, ' ');

export const computePersonFairness = (year: number, records: FairnessRecord[]): PersonFairness[] => {
  const map = new Map<string, PersonFairness>();
  const get = (name: string, groupIdx: number) => {
    const k = norm(name);
    if (!k) return null;
    let row = map.get(k);
    if (!row) {
      row = { name: name.trim(), groupIdx, swapsGiven: 0, swapsTaken: 0, icap: 0, extra: 0 };
      map.set(k, row);
    }
    return row;
  };
  const prefix = `${year}-`;
  for (const r of records) {
    if (!r.date?.startsWith(prefix)) continue;
    const me = get(r.personName, r.groupIdx);
    if (!me) continue;
    if (r.type === 'Nöbet Değişimi') {
      me.swapsGiven += 1;
      const other = r.swapWithPerson ? get(r.swapWithPerson, -1) : null;
      if (other) other.swapsTaken += 1;
    } else if (r.type === 'İcap Nöbeti') me.icap += 1;
    else if (r.type === 'Ek Nöbet' || r.type === '24 Saat Nöbet') me.extra += 1;
  }
  return [...map.values()].sort((a, b) => a.name.localeCompare(b.name, 'tr'));
};

/** Ortalamadan en az %15 ve en az 2 fazla olan değer "yüksek" sayılır. */
export const isAboveAverage = (value: number, all: number[]): boolean => {
  if (all.length < 2) return false;
  const avg = all.reduce((a, b) => a + b, 0) / all.length;
  return value - avg >= 2 && value >= avg * 1.15;
};
