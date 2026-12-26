import type { AppSettings, NoteItem, RefRecord, ShiftInstance, SingleDayQueryResult } from './types.ts';
import {
  getTurkishOfficialHolidayName,
  isWeekendISO,
  isWeekendOrOfficialHoliday,
} from './utils/turkishHolidays.ts';

export const isSecurityNwhMode = (settings: AppSettings): boolean =>
  settings.groupCycleMode === 'SECURITY_NWH';

export const isTechnicalTeamMode = (settings: AppSettings): boolean =>
  settings.groupCycleMode === 'TECHNICAL_5_2';

/**
 * Teknik (TEKNIK / TECHNICAL_5_2) ve Güvenlik (GUVENLIK / SECURITY_NWH) gibi
 * her vardiya sırasında tek personelin yer aldığı personel bazlı birimleri tespit eder.
 * Bu birimlerde her sıradaki personel "Grup Sorumlusu" sayılmaz; birim genelinde
 * tek bir "Birim Sorumlusu" (vardiyalı personelden biri veya vardiya dışı başka bir personel) atanır.
 */
export const isPersonBasedInstitutionUnit = (
  unitOrSettings?: {
    institutionType?: string | null;
    groupCycleMode?: string | null;
    name?: string | null;
    unitCode?: string | null;
  } | null
): boolean => {
  if (!unitOrSettings) return false;
  if (
    unitOrSettings.groupCycleMode === 'SECURITY_NWH' ||
    unitOrSettings.groupCycleMode === 'TECHNICAL_5_2' ||
    unitOrSettings.institutionType === 'GUVENLIK' ||
    unitOrSettings.institutionType === 'TEKNIK'
  ) {
    return true;
  }
  return false;
};

/** Güvenlik birimi mi? T.C. kimlik numarası yalnız bu birimin çizelge çıktısında istenir. */
export const isSecurityInstitutionUnit = (unit?: { institutionType?: string | null; groupCycleMode?: string | null } | null): boolean =>
  unit?.institutionType === 'GUVENLIK' || unit?.groupCycleMode === 'SECURITY_NWH';

/**
 * Ekranda yazılan grup adı. Teknik ve güvenlikte grup yoktur; çizelge çıktısındaki gibi sıra numarası yazılır.
 */
export const groupLabelOf = (
  unitOrSettings: { institutionType?: string | null; groupCycleMode?: string | null; groupNames?: string[] } | null | undefined,
  groupIdx: number
): string =>
  isPersonBasedInstitutionUnit(unitOrSettings)
    ? `${groupIdx + 1}. sıra`
    : unitOrSettings?.groupNames?.[groupIdx]?.trim() || `${groupIdx + 1}. Grup`;

/** Nöbetçinin ekranda yazılan adı: gruplu birimde grubun, teknik ve güvenlikte o sıradaki kişinin adı. */
export const dutyNameOf = (
  unitOrSettings:
    | { institutionType?: string | null; groupCycleMode?: string | null; groupNames?: string[]; groupMembers?: string[] }
    | null
    | undefined,
  groupIdx: number
): string => {
  if (!isPersonBasedInstitutionUnit(unitOrSettings)) return groupLabelOf(unitOrSettings, groupIdx);
  const people = (unitOrSettings?.groupMembers?.[groupIdx] || '')
    .split(/[,;\n]+/)
    .map((name) => name.trim())
    .filter(Boolean);
  const written = (unitOrSettings?.groupNames?.[groupIdx] || '').trim();
  if (people.length > 0) return people.join(', ');
  return written && !/^(\d+\.?\s*(grup|sıra|personel)|(grup|sıra)\s*\d+)$/iu.test(written) ? written : `${groupIdx + 1}. sıra`;
};

/**
 * Teknik Ekip (TECHNICAL_5_2) düzeni 5 kişilik dönüşümlü 10/14 vardiya sistemidir.
 * 5 kişilik vardiya sıralaması kronolojik olarak 4 → 3 → 1 → 5 → 2 şeklinde döner
 * (0-tabanlı indeksler: [3, 2, 0, 4, 1]).
 * Listede 5'ten fazla (idari / hafta içi mesai) satır varsa bunlar vardiyaya dahil edilmez.
 */
export const getTechnicalShiftGroupCount = (numGroups: number): number =>
  Math.min(5, Math.max(1, numGroups || 5));

export const isTechnicalWeekdaySlot = (groupIdx: number, settings: AppSettings): boolean =>
  isTechnicalTeamMode(settings) && groupIdx >= getTechnicalShiftGroupCount(settings.numGroups);

/**
 * Teknik Ekip 5 kişilik kronolojik vardiya sırası (S → A → S → A → ...):
 * Varsayılan 4 → 3 → 1 → 5 → 2 ([3, 2, 0, 4, 1]) döngüsünü kullanır.
 */
export const getTechnicalShiftQueue = (
  shiftCount: number,
  _groupMembers?: string[],
  _groupNames?: string[]
): number[] => {
  const safeCount = Math.max(1, shiftCount || 5);
  if (safeCount === 5) {
    return [3, 2, 0, 4, 1];
  }
  return Array.from({ length: safeCount }, (_, i) => i);
};

/**
 * Ardışık günlerin Gündüz (S) sırası (her gün kuyrukta +2 ilerler):
 * 5 kişide kuyruktaki [q0, q2, q4, q1, q3] sırasıdır.
 */
export const getTechnicalCycleOrder = (
  shiftCount: number,
  groupMembers?: string[],
  groupNames?: string[]
): number[] => {
  const safeCount = Math.max(1, shiftCount || 5);
  const queue = getTechnicalShiftQueue(safeCount, groupMembers, groupNames);
  if (safeCount === 5) {
    return Array.from({ length: 5 }, (_, d) => queue[(2 * d) % 5]);
  }
  return queue;
};

export interface TechnicalDayResolution {
  isoDate: string;
  isWeekend: boolean;
  officialHolidayName: string | null;
  shiftCount: number;
  dayGroupIdx: number | null;
  nightGroupIdx: number | null;
  standbyGroupIdx: number | null;
  weekdayActiveGroupIdxs: number[];
  anyShiftWorkerOnLeave: boolean;
  weekdaySupportCover: boolean;
  dayCoveredByStandby: boolean;
  nightCoveredByStandby: boolean;
}

const resolveTechnicalRefDayAnchor = (
  refRecord: RefRecord,
  shiftCount: number,
  groupMembers?: string[],
  groupNames?: string[]
): { refDayNum: number; refDayGroupIdx: number } => {
  const safeCount = Math.max(1, shiftCount || 5);
  const queue = getTechnicalShiftQueue(safeCount, groupMembers, groupNames);
  const rawIdx =
    refRecord.myGroupIdx >= 0 && refRecord.myGroupIdx < safeCount
      ? refRecord.myGroupIdx
      : queue[0];
  const refSlot = Math.max(0, queue.indexOf(rawIdx));
  const refDayNum = isoToUtcDayNum(refRecord.refDate);

  // Kronolojik vardiya sırasına göre aynı gün A (19:00-09:00) personeli, S (09:00-19:00) personelinden +1 sıradadır.
  // Referans AKSAM verildiyse o günün S personeli kuyrukta -1 geridedir.
  if (refRecord.refType === 'AKSAM') {
    const daySlot = (((refSlot - 1) % safeCount) + safeCount) % safeCount;
    return { refDayNum, refDayGroupIdx: queue[daySlot] };
  }
  return { refDayNum, refDayGroupIdx: rawIdx };
};

interface TechnicalLeaveSpan {
  groupIdx: number;
  startDayNum: number;
  endDayNum: number;
}

const buildTechnicalLeaveSpans = (
  notes: NoteItem[],
  settings: AppSettings,
  shiftCount: number,
  numG: number
): { spans: TechnicalLeaveSpan[]; byDayNum: Map<number, Set<number>> } => {
  const byDayNum = new Map<number, Set<number>>();
  const daysByGroup = new Map<number, number[]>();

  if (notes && notes.length > 0) {
    for (const n of notes) {
      if (!n.date || !isSecurityLeaveNote(n)) continue;
      let gIdx: number | null = null;
      const person = (n.swapMyPerson || '').trim();
      if (person) {
        gIdx = findWorkerGroupIdxInSettings(person, settings);
      }
      if (
        gIdx === null &&
        typeof n.targetGroupIdx === 'number' &&
        n.targetGroupIdx >= 0 &&
        n.targetGroupIdx < numG
      ) {
        gIdx = n.targetGroupIdx;
      }
      if (gIdx === null || gIdx < 0 || gIdx >= shiftCount) continue;
      const dn = isoToUtcDayNum(n.date);
      let daySet = byDayNum.get(dn);
      if (!daySet) {
        daySet = new Set<number>();
        byDayNum.set(dn, daySet);
      }
      daySet.add(gIdx);

      let gDays = daysByGroup.get(gIdx);
      if (!gDays) {
        gDays = [];
        daysByGroup.set(gIdx, gDays);
      }
      gDays.push(dn);
    }
  }

  const spans: TechnicalLeaveSpan[] = [];
  for (const [gIdx, rawDays] of daysByGroup.entries()) {
    const uniq = Array.from(new Set(rawDays)).sort((a, b) => a - b);
    let i = 0;
    while (i < uniq.length) {
      let j = i;
      while (j + 1 < uniq.length && uniq[j + 1] === uniq[j] + 1) {
        j++;
      }
      spans.push({ groupIdx: gIdx, startDayNum: uniq[i], endDayNum: uniq[j] });
      i = j + 1;
    }
  }
  spans.sort((a, b) => a.startDayNum - b.startDayNum || a.groupIdx - b.groupIdx);
  return { spans, byDayNum };
};

export const resolveTechnicalDaySchedule = (
  isoDateStr: string,
  refRecord: RefRecord,
  settings: AppSettings,
  notes: NoteItem[] = []
): TechnicalDayResolution => {
  const numG = Math.max(1, settings.numGroups || 5);
  const shiftCount = getTechnicalShiftGroupCount(numG);
  const baseQueue = getTechnicalShiftQueue(shiftCount, settings.groupMembers, settings.groupNames);
  const { refDayNum, refDayGroupIdx } = resolveTechnicalRefDayAnchor(
    refRecord,
    shiftCount,
    settings.groupMembers,
    settings.groupNames
  );
  const targetDayNum = isoToUtcDayNum(isoDateStr);

  const mod = (n: number, m: number) => ((n % m) + m) % m;
  const getQueuePlan = (
    dn: number,
    queue: number[],
    anchorDay: number,
    anchorSlot: number
  ): { dayG: number; nightG: number; standbyG: number | null } => {
    const n = queue.length;
    const step = n === 5 ? 2 : 1;
    const sSlot = mod(anchorSlot + step * (dn - anchorDay), n);
    const aSlot = mod(sSlot + 1, n);
    const ySlot = mod(sSlot + step, n);
    return {
      dayG: queue[sSlot],
      nightG: queue[aSlot],
      standbyG: n >= 5 ? queue[ySlot] : null,
    };
  };

  const { spans, byDayNum } = buildTechnicalLeaveSpans(notes, settings, shiftCount, numG);
  const targetOnLeave = byDayNum.get(targetDayNum) || new Set<number>();

  let curQueue = [...baseQueue];
  let curAnchorDay = refDayNum;
  let curAnchorSlot = Math.max(0, curQueue.indexOf(refDayGroupIdx));

  let resolvedDayG: number | null = null;
  let resolvedNightG: number | null = null;
  let resolvedStandbyG: number | null = null;
  let weekdaySupportCover = false;
  let dayCoveredByStandby = false;
  let nightCoveredByStandby = false;
  let matchedInsideSpan = false;

  // 5 kişilik teknik vardiya sisteminde (4-3-1-5-2):
  // - Hafta içi gündüz (S) personeli izin alırsa icaba kimse çağrılmaz; gündüzcü sabit personel olduğu için gündüzü sabit ekip üstlenir.
  // - Akşam (A) personeli (veya hafta sonu/resmi tatil gündüz personeli) izin alırsa o günün icapçı (Sarı Yedek) personeli icaba gelir,
  //   48s dinlenmiş boş personel yeni icapçı olur ve uzun izin sonunda 5'li döngü 48s dinlenme korunarak hizalanır.
  if (shiftCount === 5 && spans.length > 0) {
    for (const span of spans) {
      if (span.startDayNum > targetDayNum) break;

      const L = span.groupIdx;
      const startPlan = getQueuePlan(span.startDayNum, curQueue, curAnchorDay, curAnchorSlot);
      let prevNightWorker: number | null = getQueuePlan(
        span.startDayNum - 1,
        curQueue,
        curAnchorDay,
        curAnchorSlot
      ).nightG;
      let emergencyNightWorker: number | null = null;
      let cycleRealigned = false;

      const simEnd = Math.min(span.endDayNum, targetDayNum);
      for (let dn = span.startDayNum; dn <= simEnd; dn++) {
        const dayIso = utcDayNumToIso(dn);
        const dayLeaveSet = byDayNum.get(dn) || new Set<number>();
        const isWeekdayWorkday = !isWeekendISO(dayIso) && !getTurkishOfficialHolidayName(dayIso);
        const sched = getQueuePlan(dn, curQueue, curAnchorDay, curAnchorSlot);

        let dayG: number | null = sched.dayG;
        let nightG: number | null = sched.nightG;
        let standbyG: number | null = sched.standbyG;
        let dayWeekdayCover = false;
        let dayStandbyCover = false;
        let nightStandbyCover = false;

        const pickRestedStandby = (
          excludedDay: number | null,
          excludedNight: number | null,
          prevNight: number | null
        ): number | null => {
          for (const candidate of curQueue) {
            if (
              candidate !== excludedDay &&
              candidate !== excludedNight &&
              candidate !== prevNight &&
              !dayLeaveSet.has(candidate)
            ) {
              return candidate;
            }
          }
          return null;
        };

        // 1. İzinli personel S nöbetindeyse: hafta içi icaba kimse gelmez (gündüzcü sabit personel var);
        // hafta sonu veya resmi tatilde ise o günün icapçısı (Sarı Yedek) icaba gelir.
        if (dayG !== null && dayLeaveSet.has(dayG)) {
          if (isWeekdayWorkday) {
            dayG = null;
            dayWeekdayCover = true;
          } else if (standbyG !== null && !dayLeaveSet.has(standbyG) && standbyG !== prevNightWorker) {
            dayG = standbyG;
            dayStandbyCover = true;
            standbyG = pickRestedStandby(dayG, nightG, prevNightWorker);
          } else {
            const fallbackDay = pickRestedStandby(null, nightG, prevNightWorker);
            dayG = fallbackDay;
            dayStandbyCover = fallbackDay !== null;
            standbyG = pickRestedStandby(dayG, nightG, prevNightWorker);
          }
        }

        // 2. İzinli personel A (Akşam) nöbetindeyse: o günün icapçı personeli (Sarı Yedek) akşama icaba gelir,
        // dinlenmiş boş personel yeni icapçı (Sarı Yedek) olur.
        if (nightG !== null && dayLeaveSet.has(nightG)) {
          const replacement: number | null =
            standbyG !== null && !dayLeaveSet.has(standbyG) && standbyG !== dayG && standbyG !== prevNightWorker
              ? standbyG
              : pickRestedStandby(dayG, null, prevNightWorker);
          nightG = replacement;
          nightStandbyCover = replacement !== null;
          if (replacement !== null) {
            emergencyNightWorker = replacement;
          }
          standbyG = pickRestedStandby(dayG, nightG, prevNightWorker);
        }

        // 3. Dün akşam (A) icaba gelen kişi bugün 09:00'da çıktığı için bugün S tutamaz:
        // hafta içi gündüzcü sabit personel olduğu için icaba kimse çağrılmaz; hafta sonu icapçı devralır.
        if (dayG !== null && dayG === prevNightWorker) {
          if (isWeekdayWorkday) {
            dayG = null;
            dayWeekdayCover = true;
          } else if (standbyG !== null && !dayLeaveSet.has(standbyG) && standbyG !== prevNightWorker) {
            dayG = standbyG;
            dayStandbyCover = true;
            standbyG = pickRestedStandby(dayG, nightG, prevNightWorker);
          } else {
            dayG = null;
          }
        }

        // 4. 5 günlük iznin son iş gününde izinli personel Yedek (Y) konumundaysa ve daha önce
        // akşam icap kaydırması yapıldıysa: hafta içi gündüzde sabit personel olduğu için icaba kimse gelmez,
        // normalde S olacak kişi A'ya, 2 gün önce A tutmuş kişi Sarı Yedek'e geçer -> ertesi gün tüm 5'li döngü 48s dinlenmeyle hizalanır.
        if (
          standbyG !== null &&
          dayLeaveSet.has(standbyG) &&
          emergencyNightWorker !== null &&
          isWeekdayWorkday &&
          dayG !== null &&
          !dayLeaveSet.has(dayG)
        ) {
          nightG = dayG;
          dayG = null;
          dayWeekdayCover = true;
          standbyG =
            !dayLeaveSet.has(emergencyNightWorker) &&
            emergencyNightWorker !== nightG &&
            emergencyNightWorker !== prevNightWorker
              ? emergencyNightWorker
              : pickRestedStandby(null, nightG, prevNightWorker);
          cycleRealigned = true;
        } else if (standbyG !== null && dayLeaveSet.has(standbyG)) {
          standbyG = null;
        }

        if (dn === targetDayNum) {
          resolvedDayG = dayG;
          resolvedNightG = nightG;
          resolvedStandbyG = standbyG;
          weekdaySupportCover = dayWeekdayCover;
          dayCoveredByStandby = dayStandbyCover;
          nightCoveredByStandby = nightStandbyCover;
          matchedInsideSpan = true;
          break;
        }

        prevNightWorker = nightG;
      }

      if (matchedInsideSpan) break;

      // İzin tamamlandı ve 5 günlük döngü hizalaması gerçekleştiyse yeni 5'li sırayla devam et:
      // [q0, q1, q2, q3, q4] (4-3-1-5-2) -> [q0, q4, q2, q1, q3] (4-2-1-3-5)
      if (targetDayNum > span.endDayNum && cycleRealigned) {
        const lIdx = curQueue.indexOf(L);
        if (lIdx !== -1 && curQueue.length === 5) {
          const q0 = curQueue[lIdx];
          const q1 = curQueue[(lIdx + 1) % 5];
          const q2 = curQueue[(lIdx + 2) % 5];
          const q3 = curQueue[(lIdx + 3) % 5];
          const q4 = curQueue[(lIdx + 4) % 5];
          curQueue = [q0, q4, q2, q1, q3];
          const returnDay = span.endDayNum + 1;
          curAnchorDay = returnDay;
          curAnchorSlot = startPlan.dayG === L ? 0 : mod(2 * (returnDay - span.startDayNum), 5);
        }
      }
    }
  }

  if (!matchedInsideSpan) {
    const plan = getQueuePlan(targetDayNum, curQueue, curAnchorDay, curAnchorSlot);
    resolvedDayG = plan.dayG;
    resolvedNightG = plan.nightG;
    resolvedStandbyG = plan.standbyG;
    if (resolvedStandbyG !== null && targetOnLeave.has(resolvedStandbyG)) {
      resolvedStandbyG = null;
    }
  }

  const isWeekend = isWeekendISO(isoDateStr);
  const officialHolidayName = getTurkishOfficialHolidayName(isoDateStr);
  const weekdayActiveGroupIdxs: number[] = [];
  if (!isWeekend && !officialHolidayName && numG > shiftCount) {
    for (let g = shiftCount; g < numG; g++) {
      weekdayActiveGroupIdxs.push(g);
    }
  }

  return {
    isoDate: isoDateStr,
    isWeekend,
    officialHolidayName,
    shiftCount,
    dayGroupIdx: resolvedDayG,
    nightGroupIdx: resolvedNightG,
    standbyGroupIdx: resolvedStandbyG,
    weekdayActiveGroupIdxs,
    anyShiftWorkerOnLeave: targetOnLeave.size > 0,
    weekdaySupportCover,
    dayCoveredByStandby,
    nightCoveredByStandby,
  };
};

const isoToUtcDayNum = (iso: string): number => {
  const [y, m, d] = (iso || '2026-01-01').split('-').map((v) => parseInt(v, 10));
  return Math.floor(Date.UTC(y || 2026, (m || 1) - 1, d || 1) / 86400000);
};

const utcDayNumToIso = (dayNum: number): string => {
  const dt = new Date(dayNum * 86400000);
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(
    dt.getUTCDate()
  ).padStart(2, '0')}`;
};

/**
 * Güvenlik Nöbet Sistemi (SECURITY_NWH) için verilen günde aktif olan vardiya slotlarını döner:
 * - Hafta sonu (Cumartesi/Pazar) ve Türkiye Resmi Tatilleri: ['GUNDUZ', 'AKSAM'] (09:00-18:00 + 18:00-09:00)
 * - Normal hafta içi günleri (Pzt-Cum): ['AKSAM'] (sadece 18:00-09:00 gece nöbeti, gündüz yok)
 */
export const getSecurityActiveSlotsForDate = (
  isoDate: string
): Array<'GUNDUZ' | 'AKSAM'> => {
  return isWeekendOrOfficialHoliday(isoDate) ? ['GUNDUZ', 'AKSAM'] : ['AKSAM'];
};

export const normalizeSecuritySlotType = (
  isoDate: string,
  slotType: 'GUNDUZ' | 'AKSAM'
): 'GUNDUZ' | 'AKSAM' => {
  if (slotType === 'GUNDUZ' && !isWeekendOrOfficialHoliday(isoDate)) {
    return 'AKSAM';
  }
  return slotType;
};

export const expandDateRangeISO = (startISO: string, endISO?: string): string[] => {
  const cleanStart = (startISO || '').trim();
  if (!cleanStart) return [];
  const cleanEnd = (endISO || '').trim();
  const startNum = isoToUtcDayNum(cleanStart);
  const endNum = cleanEnd && cleanEnd >= cleanStart ? isoToUtcDayNum(cleanEnd) : startNum;
  const maxSpan = 180;
  const clampedEnd = Math.min(endNum, startNum + maxSpan);
  const out: string[] = [];
  for (let dn = startNum; dn <= clampedEnd; dn++) {
    out.push(utcDayNumToIso(dn));
  }
  return out;
};

export interface SecurityDayResolution {
  isoDate: string;
  isHolidayOrWeekend: boolean;
  mode: 'NORMAL_4' | 'LONG_LEAVE_3';
  onLeaveGroupIdx: number | null;
  onLeaveGroupIdxs?: number[];
  onLeaveKind: 'NONE' | 'SHORT' | 'LONG';
  dayGroupIdx: number | null;
  nightGroupIdx: number | null;
  shift24GroupIdx?: number | null;
  standbyGroupIdx: number | null;
  dayCoveredByStandby: boolean;
  nightCoveredByStandby: boolean;
}

export interface SecurityLeaveConflict {
  conflictPerson: string;
  conflictDates: string[];
}

interface SecurityLeaveSpan {
  groupIdx: number;
  startDayNum: number;
  endDayNum: number;
  isLongLeave: boolean;
}

export const isSecurityLeaveNote = (note: {
  type: string;
  desc?: string;
}): boolean => {
  if (!note || note.type === 'Nöbet Değişimi') return false;
  if (note.type === 'İzin / Rapor') return true;
  const lower = `${note.type} ${note.desc || ''}`.toLocaleLowerCase('tr-TR');
  return (
    lower.includes('izin') ||
    lower.includes('rapor') ||
    lower.includes('yıllık') ||
    lower.includes('ücretsiz') ||
    lower.includes('ucretsiz') ||
    lower.includes('idari') ||
    lower.includes('i̇dari')
  );
};

/**
 * Güvenlik sisteminde aynı tarih aralığında başka bir personelin aktif izni olup olmadığını kontrol eder.
 * Kural: "Bir kişi izinliyken ikinci bir kişi izin alamaz."
 */
export const findSecurityConcurrentLeaveConflict = (
  targetDates: string[],
  targetPersonName: string,
  existingNotes: Array<{
    date: string;
    type: string;
    desc?: string;
    personName?: string;
    swapMyPerson?: string;
  }>,
  settings: AppSettings
): SecurityLeaveConflict | null => {
  if (!isSecurityNwhMode(settings)) return null;
  const dateSet = new Set(targetDates.filter(Boolean));
  if (dateSet.size === 0) return null;

  const cleanTarget = (targetPersonName || '').trim();
  const byPerson = new Map<string, Set<string>>();

  for (const n of existingNotes || []) {
    if (!n.date || !dateSet.has(n.date)) continue;
    if (!isSecurityLeaveNote(n)) continue;

    const otherPerson = (n.personName || n.swapMyPerson || '').trim();
    if (!otherPerson) continue;
    if (cleanTarget && isSamePersonNameTR(otherPerson, cleanTarget)) continue;

    const set = byPerson.get(otherPerson) || new Set<string>();
    set.add(n.date);
    byPerson.set(otherPerson, set);
  }

  for (const [conflictPerson, conflictDateSet] of byPerson.entries()) {
    return {
      conflictPerson,
      conflictDates: Array.from(conflictDateSet).sort(),
    };
  }
  return null;
};

/**
 * Güvenlik Nöbet Sistemi (SECURITY_NWH) gece döngü sırası:
 * 4 gruplu düzende: 1. Grup → 4. Grup → 3. Grup → 2. Grup
 * (1-4-3-2 döngüsü).
 */
export const getSecurityCycleOrder = (numG: number): number[] => {
  const safeNumG = Math.max(1, numG || 4);
  if (safeNumG === 4) {
    return [0, 3, 2, 1];
  }
  return Array.from({ length: safeNumG }, (_, i) => i);
};

const resolveSecurityRefNightAnchor = (
  refRecord: RefRecord | null | undefined,
  numG: number
): { refDayNum: number; refNightGroupIdx: number } => {
  const safeNumG = Math.max(1, numG || 4);
  const cycleOrder = getSecurityCycleOrder(safeNumG);
  const rawGroupIdx =
    typeof refRecord?.myGroupIdx === 'number' && Number.isFinite(refRecord.myGroupIdx)
      ? Math.round(refRecord.myGroupIdx)
      : 0;
  const normalizedGroupIdx = ((rawGroupIdx % safeNumG) + safeNumG) % safeNumG;
  const refPos = Math.max(0, cycleOrder.indexOf(normalizedGroupIdx));
  const safeRefDate =
    typeof refRecord?.refDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(refRecord.refDate.trim())
      ? refRecord.refDate.trim()
      : '2026-11-01';
  const parsedDayNum = isoToUtcDayNum(safeRefDate);
  const refDayNum = Number.isFinite(parsedDayNum) ? parsedDayNum : isoToUtcDayNum('2026-11-01');
  const effType = normalizeSecuritySlotType(safeRefDate, refRecord?.refType || 'GUNDUZ');
  if (effType === 'GUNDUZ') {
    // 4+ kişide S vardiyası geceden çıkıştan 48 saat sonra (= d-3 gece grubu);
    // 3 kişide 24 saat sonra (= d-2 gece grubu).
    const dayLag = safeNumG <= 3 ? Math.min(2, Math.max(1, safeNumG - 1)) : 3;
    const nightPos = (((refPos + dayLag) % safeNumG) + safeNumG) % safeNumG;
    return { refDayNum, refNightGroupIdx: cycleOrder[nightPos] ?? 0 };
  }
  return {
    refDayNum,
    refNightGroupIdx: normalizedGroupIdx,
  };
};

const getSecurityBaseNightGroup = (
  dayNum: number,
  refDayNum: number,
  refNightGroupIdx: number,
  numG: number
): number => {
  const safeNumG = Math.max(1, numG || 4);
  const cycleOrder = getSecurityCycleOrder(safeNumG);
  const safeNightIdx = Number.isFinite(refNightGroupIdx) ? refNightGroupIdx : 0;
  const normalizedNightIdx = ((safeNightIdx % safeNumG) + safeNumG) % safeNumG;
  const refPos = Math.max(0, cycleOrder.indexOf(normalizedNightIdx));
  const delta = Number.isFinite(dayNum - refDayNum) ? dayNum - refDayNum : 0;
  const targetPos = (((refPos + delta) % safeNumG) + safeNumG) % safeNumG;
  return cycleOrder[targetPos] ?? 0;
};

const extractSecurityLeaveSpans = (
  refRecord: RefRecord,
  settings: AppSettings,
  notes: NoteItem[]
): SecurityLeaveSpan[] => {
  const numG = Math.max(1, settings.numGroups);
  if (!notes || notes.length === 0) return [];

  const { refDayNum, refNightGroupIdx } = resolveSecurityRefNightAnchor(refRecord, numG);
  const personalGroupIdx =
    findWorkerGroupIdxInSettings(settings.activeWorkerName, settings) ?? refRecord.myGroupIdx;

  const daysByGroup = new Map<number, Set<number>>();
  for (const n of notes) {
    if (!n.date || !isSecurityLeaveNote(n)) continue;
    let gIdx: number | null = null;
    const person = (n.swapMyPerson || '').trim();
    if (person) {
      gIdx = findWorkerGroupIdxInSettings(person, settings);
    }
    if (gIdx === null && typeof n.targetGroupIdx === 'number' && n.targetGroupIdx >= 0 && n.targetGroupIdx < numG) {
      gIdx = n.targetGroupIdx;
    }
    if (gIdx === null && !person && !n.cloudNoteId) {
      gIdx = personalGroupIdx;
    }
    if (gIdx === null || gIdx < 0 || gIdx >= numG) continue;

    const set = daysByGroup.get(gIdx) || new Set<number>();
    set.add(isoToUtcDayNum(n.date));
    daysByGroup.set(gIdx, set);
  }

  const spans: SecurityLeaveSpan[] = [];
  for (const [groupIdx, daySet] of daysByGroup.entries()) {
    const sorted = Array.from(daySet).sort((a, b) => a - b);
    let i = 0;
    while (i < sorted.length) {
      const startDayNum = sorted[i];
      let endDayNum = sorted[i];
      while (i + 1 < sorted.length && sorted[i + 1] <= endDayNum + 1) {
        i++;
        endDayNum = sorted[i];
      }

      let isLongLeave = false;
      if (numG >= 4) {
        let baseDayCount = 0;
        let baseNightCount = 0;
        for (let dn = startDayNum; dn <= endDayNum; dn++) {
          const bNight = getSecurityBaseNightGroup(dn, refDayNum, refNightGroupIdx, numG);
          if (bNight === groupIdx) baseNightCount++;
          const iso = utcDayNumToIso(dn);
          if (isWeekendOrOfficialHoliday(iso)) {
            const bDay = getSecurityBaseNightGroup(dn - 3, refDayNum, refNightGroupIdx, numG);
            if (bDay === groupIdx) baseDayCount++;
          }
        }
        const spanDays = endDayNum - startDayNum + 1;
        // "Bir gündüz bir geceden fazla" uzun süreli izin -> 3 kişilik sistem (24 saat sonra HS/Resmi Tatil gündüz)
        isLongLeave = baseDayCount > 1 || baseNightCount > 1 || spanDays >= 6;
      }

      spans.push({ groupIdx, startDayNum, endDayNum, isLongLeave });
      i++;
    }
  }

  return spans.sort((a, b) => a.startDayNum - b.startDayNum);
};

/**
 * Revize Güvenlik Vardiya Sistemi (SECURITY_NWH) günlük çözümleyici:
 * 1. Normal 4 kişi: Gece (A) her gün sırayla döner. Hafta sonu ve resmi tatillerde gündüz (S),
 *    geceden çıktıktan 48 saat sonra gelen kişi (d-3 gece grubu) tarafından tutulur. İcapçı d-2 gece grubudur.
 * 2. Uzun süreli izin (bir gündüz + bir geceden fazla): Kalan 3 kişi gece (A) nöbetini 3 günde bir döner;
 *    hafta sonu ve resmi tatillerde gündüz (S) 48 saat değil 24 saat sonra (d-2 gece grubu) tutulur.
 * 3. Kısa izin (en fazla 1 gündüz + 1 gece): Normal 4'lü düzen bozulmaz; sabah vardiyasına o günün icapçısı,
 *    akşam vardiyasına akşam gününün icapçısı gelir.
 */
export const resolveSecurityDaySchedule = (
  isoDateStr: string,
  refRecord: RefRecord,
  settings: AppSettings,
  notes: NoteItem[] = []
): SecurityDayResolution => {
  const numG = Math.max(1, settings.numGroups);
  const dayNum = isoToUtcDayNum(isoDateStr);
  const isHolidayOrWeekend = isWeekendOrOfficialHoliday(isoDateStr);
  const { refDayNum, refNightGroupIdx } = resolveSecurityRefNightAnchor(refRecord, numG);

  const baseNight = (dn: number): number =>
    getSecurityBaseNightGroup(dn, refDayNum, refNightGroupIdx, numG);

  const spans = extractSecurityLeaveSpans(refRecord, settings, notes);

  // Doğrudan 3 (veya daha az) kişi tanımlı güvenlik birimi
  if (numG <= 3) {
    const nightGroupIdx = baseNight(dayNum);
    const dayLag = numG === 3 ? 2 : numG === 2 ? 1 : 0;
    const dayGroupIdx = isHolidayOrWeekend ? baseNight(dayNum - dayLag) : null;
    const prevDayWasHolidayOrWeekend = isWeekendOrOfficialHoliday(utcDayNumToIso(dayNum - 1));
    // 3 kişilik düzende HS/Tatil günlerinde ve hemen ertesi iş gününde (ör. Pazartesi) turuncu icapçı yazılmaz;
    // normal hafta içi günlerinde (Salı-Cuma) d-2 gece grubu icapçı olarak işaretlenir.
    const standbyGroupIdx =
      !isHolidayOrWeekend && !prevDayWasHolidayOrWeekend && numG === 3
        ? baseNight(dayNum - 2)
        : null;
    const activeLeaves = spans.filter((s) => dayNum >= s.startDayNum && dayNum <= s.endDayNum);
    const activeLeave = activeLeaves[0] || null;
    return {
      isoDate: isoDateStr,
      isHolidayOrWeekend,
      mode: 'LONG_LEAVE_3',
      onLeaveGroupIdx: activeLeave ? activeLeave.groupIdx : null,
      onLeaveGroupIdxs: activeLeaves.map((s) => s.groupIdx),
      onLeaveKind: activeLeave ? 'SHORT' : 'NONE',
      dayGroupIdx,
      nightGroupIdx,
      shift24GroupIdx: null,
      standbyGroupIdx,
      dayCoveredByStandby: false,
      nightCoveredByStandby: false,
    };
  }

  const longLeaves = spans.filter((s) => s.isLongLeave);
  const shortLeaves = spans.filter((s) => !s.isLongLeave);

  const findLongLeave = (dn: number): SecurityLeaveSpan | null =>
    longLeaves.find((s) => dn >= s.startDayNum && dn <= s.endDayNum) || null;

  const findShortLeave = (dn: number): SecurityLeaveSpan | null =>
    shortLeaves.find((s) => dn >= s.startDayNum && dn <= s.endDayNum) || null;

  const getScheduledNight = (dn: number, depth = 0): number => {
    const activeLL = findLongLeave(dn);
    if (activeLL) {
      const prevNight =
        depth < 6 ? getScheduledNight(activeLL.startDayNum - 1, depth + 1) : baseNight(activeLL.startDayNum - 1);
      const cycleOrder = getSecurityCycleOrder(numG);
      const prevPos = Math.max(0, cycleOrder.indexOf(prevNight));
      const activeGroups: number[] = [];
      for (let step = 1; step <= numG; step++) {
        const cand = cycleOrder[(prevPos + step) % numG];
        if (cand !== activeLL.groupIdx) activeGroups.push(cand);
      }
      const offset = dn - activeLL.startDayNum;
      if (activeGroups.length === 0) return 0;
      const safeMod = ((offset % activeGroups.length) + activeGroups.length) % activeGroups.length;
      return activeGroups[safeMod] ?? 0;
    }

    // Uzun izin bitişinden hemen sonraki geçiş penceresi (Kasım 25–27 referansı):
    // İzinden dönen personel (L) ilk gün (endDayNum + 1) geceye girer; kendi taban sırası
    // 2 veya 3 gün içinde geliyorsa yerini aldığı kişi (b1) o güne geçerek döngüyü dengeler.
    const bNight = baseNight(dn);
    const recentLL =
      longLeaves.find((s) => dn >= s.endDayNum + 1 && dn <= s.endDayNum + 3) || null;
    if (recentLL && depth < 6) {
      const E = recentLL.endDayNum;
      const L = recentLL.groupIdx;
      const b1 = baseNight(E + 1);
      const prevActualAtEnd = getScheduledNight(E, depth + 1);
      const returnWithinWindow = baseNight(E + 2) === L || baseNight(E + 3) === L;
      const shouldTakeFirstNight = b1 !== L && (b1 === prevActualAtEnd || returnWithinWindow);

      if (dn === E + 1 && shouldTakeFirstNight) {
        return L;
      }
      if ((dn === E + 2 || dn === E + 3) && b1 !== L && returnWithinWindow && bNight === L) {
        return b1;
      }
    }
    return bNight;
  };

  // İzinli bir personel varken hafta içi yedek icapçı seçimi (Aralık 2026 referans çizelgesi):
  // Bugün çalışan veya yarın sabah (S) / yarın gece (A) nöbeti olan kişi yerine yarın boş olan aktif personel seçilir.
  // Eğer kalan tüm aktif personeller yarın görevliyse (ör. 31 Aralık -> 1 Ocak Resmi Tatil), yarın 09:00 sabah (S) tutacak kişi hariç tutulur.
  const pickWeekdayBackupStandby = (
    leaveGrp: number,
    todayNight: number,
    todayDay: number | null,
    tomorrowNight: number,
    tomorrowDay: number | null,
    preferredFallback: number | null
  ): number | null => {
    const candidates: number[] = [];
    for (let g = 0; g < numG; g++) {
      if (g !== leaveGrp && g !== todayNight && g !== todayDay) {
        candidates.push(g);
      }
    }
    if (candidates.length === 0) return null;

    // 1. Öncelik: Yarın ne S ne de A nöbeti olmayan aktif personel (ör. 30 Aralık -> Fatma)
    const freeTomorrow = candidates.find((g) => g !== tomorrowNight && g !== tomorrowDay);
    if (freeTomorrow !== undefined) return freeTomorrow;

    // 2. Öncelik: Yarın 09:00 gündüz (S) nöbeti olmayan aktif personel (ör. 31 Aralık -> Talha; Fatma 1 Ocak S tutuyor)
    const notTomorrowDay = candidates.find((g) => g !== tomorrowDay);
    if (notTomorrowDay !== undefined) return notTomorrowDay;

    if (preferredFallback !== null && candidates.includes(preferredFallback)) {
      return preferredFallback;
    }
    return candidates[0];
  };

  // Olağanüstü durum koruması: Mevcut/eski kayıtlarda aynı hafta sonu/resmi tatil bloğunda 2+ kişi izinliyse
  // (ör. Kasım 28–29 referans çizelgesinde Talha 28–29 Kasım, Ahmet 29–30 Kasım izinli olduğunda:
  // 28 Kasım Cumartesi Mustafa 24s, 29 Kasım Pazar Fatma 24s nöbet tutar).
  const allActiveLeavesToday = spans.filter((s) => dayNum >= s.startDayNum && dayNum <= s.endDayNum);
  const uniqueLeaveGroupsToday = Array.from(new Set(allActiveLeavesToday.map((s) => s.groupIdx)));

  const getUniqueLeavesOnDay = (dn: number): number[] =>
    Array.from(
      new Set(
        spans
          .filter((s) => dn >= s.startDayNum && dn <= s.endDayNum)
          .map((s) => s.groupIdx)
      )
    );

  const isDayInDualLeaveWeekendBlock = (dn: number): { active: boolean; combinedLeaves: number[] } => {
    const iso = utcDayNumToIso(dn);
    if (!isWeekendOrOfficialHoliday(iso)) return { active: false, combinedLeaves: [] };
    const leavesToday = getUniqueLeavesOnDay(dn);
    if (leavesToday.length === 0) return { active: false, combinedLeaves: [] };
    if (leavesToday.length >= 2 && numG - leavesToday.length <= 2) {
      return { active: true, combinedLeaves: leavesToday };
    }
    // Eğer bugün 1 kişi izinliyse ve hemen yarınki (veya dünkü) bitişik hafta sonu/tatil gününde
    // 2+ kişi izinliyse (ör. 28 Kasım Cmt Talha izinli, 29 Kasım Paz Talha + Ahmet izinli),
    // hafta sonu bloğunun tamamı kalan 2 personel arasında 24'er saat paylaşılır.
    const nextIso = utcDayNumToIso(dn + 1);
    if (isWeekendOrOfficialHoliday(nextIso)) {
      const nextLeaves = getUniqueLeavesOnDay(dn + 1);
      const unionNext = Array.from(new Set([...leavesToday, ...nextLeaves]));
      if (nextLeaves.length >= 2 && unionNext.length >= 2 && numG - unionNext.length <= 2) {
        return { active: true, combinedLeaves: unionNext };
      }
    }
    const prevIso = utcDayNumToIso(dn - 1);
    if (isWeekendOrOfficialHoliday(prevIso)) {
      const prevLeaves = getUniqueLeavesOnDay(dn - 1);
      const unionPrev = Array.from(new Set([...leavesToday, ...prevLeaves]));
      if (prevLeaves.length >= 2 && unionPrev.length >= 2 && numG - unionPrev.length <= 2) {
        return { active: true, combinedLeaves: unionPrev };
      }
    }
    return { active: false, combinedLeaves: [] };
  };

  const dualLeaveBlockToday = isDayInDualLeaveWeekendBlock(dayNum);
  if (dualLeaveBlockToday.active) {
    const leaveSet = new Set(dualLeaveBlockToday.combinedLeaves);
    const activeAvailable: number[] = [];
    for (let g = 0; g < numG; g++) {
      if (!leaveSet.has(g)) activeAvailable.push(g);
    }

    const prevBlock = isDayInDualLeaveWeekendBlock(dayNum - 1);
    let shift24GroupIdx: number | null = null;
    if (prevBlock.active && activeAvailable.length >= 2) {
      const twoDaysAgoNight = getScheduledNight(dayNum - 2);
      const first24Group =
        activeAvailable.find((g) => g !== twoDaysAgoNight) ?? activeAvailable[0];
      shift24GroupIdx =
        activeAvailable.find((g) => g !== first24Group) ?? activeAvailable[0];
    } else {
      const prevNight = getScheduledNight(dayNum - 1);
      shift24GroupIdx =
        activeAvailable.find((g) => g !== prevNight) ?? activeAvailable[0] ?? null;
    }

    return {
      isoDate: isoDateStr,
      isHolidayOrWeekend,
      mode: 'LONG_LEAVE_3',
      onLeaveGroupIdx: uniqueLeaveGroupsToday[0] ?? null,
      onLeaveGroupIdxs: uniqueLeaveGroupsToday,
      onLeaveKind: allActiveLeavesToday.some((s) => s.isLongLeave) ? 'LONG' : 'SHORT',
      dayGroupIdx: null,
      nightGroupIdx: null,
      shift24GroupIdx,
      standbyGroupIdx: null,
      dayCoveredByStandby: false,
      nightCoveredByStandby: false,
    };
  }

  // Hafta sonu/resmi tatilde 2 kişi izinliyken (24 saat nöbet tutulduktan hemen sonraki iş günü, ör. 30 Kasım Pazartesi):
  // İzin devam eden personel varsa, dünkü 24 saat nöbetinden çıkan personel dinlenir; diğer aktif/izinden dönen personel geceye girer, turuncu icapçı yazılmaz.
  const prevDayDualBlock = isDayInDualLeaveWeekendBlock(dayNum - 1);
  const prevDayWas24Weekend = !isHolidayOrWeekend && prevDayDualBlock.active;

  if (prevDayWas24Weekend && uniqueLeaveGroupsToday.length >= 1) {
    const prevLeaveSet = new Set(prevDayDualBlock.combinedLeaves);
    const prevActive: number[] = [];
    for (let g = 0; g < numG; g++) {
      if (!prevLeaveSet.has(g)) prevActive.push(g);
    }
    const twoDaysAgoBlock = isDayInDualLeaveWeekendBlock(dayNum - 2);

    let yesterday24Group: number | null = null;
    if (twoDaysAgoBlock.active && prevActive.length >= 2) {
      const threeDaysAgoNight = getScheduledNight(dayNum - 3);
      const first24 = prevActive.find((g) => g !== threeDaysAgoNight) ?? prevActive[0];
      yesterday24Group = prevActive.find((g) => g !== first24) ?? prevActive[0];
    } else {
      const twoDaysAgoNight = getScheduledNight(dayNum - 2);
      yesterday24Group = prevActive.find((g) => g !== twoDaysAgoNight) ?? prevActive[0] ?? null;
    }

    const todayLeaveSet = new Set(uniqueLeaveGroupsToday);
    // Öncelik: Dün izinde olup bugün izinden dönen personel (ör. 30 Kasım Talha)
    let nightAfter24 =
      prevDayDualBlock.combinedLeaves.find((g) => !todayLeaveSet.has(g) && g !== yesterday24Group) ?? null;
    if (nightAfter24 === null) {
      const bNight = getScheduledNight(dayNum);
      if (!todayLeaveSet.has(bNight) && bNight !== yesterday24Group) {
        nightAfter24 = bNight;
      } else {
        for (let g = 0; g < numG; g++) {
          if (!todayLeaveSet.has(g) && g !== yesterday24Group) {
            nightAfter24 = g;
            break;
          }
        }
      }
    }

    return {
      isoDate: isoDateStr,
      isHolidayOrWeekend: false,
      mode: 'NORMAL_4',
      onLeaveGroupIdx: uniqueLeaveGroupsToday[0] ?? null,
      onLeaveGroupIdxs: uniqueLeaveGroupsToday,
      onLeaveKind: allActiveLeavesToday.some((s) => s.isLongLeave) ? 'LONG' : 'SHORT',
      dayGroupIdx: null,
      nightGroupIdx: nightAfter24,
      shift24GroupIdx: null,
      standbyGroupIdx: null,
      dayCoveredByStandby: false,
      nightCoveredByStandby: false,
    };
  }

  const activeLL = findLongLeave(dayNum);

  // DURUM 1: Uzun süreli izin aktif -> 3 kişi çalışılır, HS/Resmi Tatil gündüz 24 saat sonra (d-2 gece)
  // Kasım 2026 resmi çizelgesi doğrulaması:
  // - HS/Resmi tatil günlerinde gündüz (S) = d-2 gece grubu, turuncu icapçı yok.
  // - HS/Resmi tatilin hemen ertesi iş gününde (ör. Pazartesi) 3 kişilik ekip dinlenme geçişinde olduğu için turuncu icapçı yok.
  // - Normal 3 kişilik hafta içi günlerinde (Salı–Cuma) turuncu icapçı = d-2 gece grubu (cand24).
  if (activeLL) {
    const L = activeLL.groupIdx;
    const nightGroupIdx = getScheduledNight(dayNum);
    const nightYesterday = getScheduledNight(dayNum - 1);

    let cand24 = getScheduledNight(dayNum - 2);
    if (cand24 === L || cand24 === nightGroupIdx || cand24 === nightYesterday) {
      for (let g = 0; g < numG; g++) {
        if (g !== L && g !== nightGroupIdx && g !== nightYesterday) {
          cand24 = g;
          break;
        }
      }
    }

    const prevDayWasHolidayOrWeekend = isWeekendOrOfficialHoliday(utcDayNumToIso(dayNum - 1));
    const longStandby: number | null =
      !isHolidayOrWeekend && !prevDayWasHolidayOrWeekend ? cand24 : null;

    return {
      isoDate: isoDateStr,
      isHolidayOrWeekend,
      mode: 'LONG_LEAVE_3',
      onLeaveGroupIdx: L,
      onLeaveGroupIdxs: [L],
      onLeaveKind: 'LONG',
      dayGroupIdx: isHolidayOrWeekend ? cand24 : null,
      nightGroupIdx,
      shift24GroupIdx: null,
      standbyGroupIdx: longStandby,
      dayCoveredByStandby: false,
      nightCoveredByStandby: false,
    };
  }

  // DURUM 2: Normal 4 kişilik düzen (veya kısa izinli gün)
  let nightGroupIdx = getScheduledNight(dayNum);
  const nightYesterdayScheduled = getScheduledNight(dayNum - 1);

  // Dün kısa izinden dolayı icapçı gece nöbetini devraldıysa gerçek gece çıkan kişiyi bil
  let prevDayActualNight = nightYesterdayScheduled;
  const prevShortLeave = findShortLeave(dayNum - 1);
  if (prevShortLeave && !findLongLeave(dayNum - 1) && prevShortLeave.groupIdx === nightYesterdayScheduled) {
    const prevStandby = getScheduledNight(dayNum - 3);
    if (prevStandby !== prevShortLeave.groupIdx) {
      prevDayActualNight = prevStandby;
    }
  }

  let standbyCandidate = getScheduledNight(dayNum - 2);
  let dayGroupIdx: number | null = isHolidayOrWeekend ? getScheduledNight(dayNum - 3) : null;

  // Uzun izin sonrası geçiş günlerinde çakışma koruyucusu
  if (dayGroupIdx !== null && (dayGroupIdx === nightGroupIdx || dayGroupIdx === nightYesterdayScheduled)) {
    for (let g = 0; g < numG; g++) {
      if (g !== nightGroupIdx && g !== nightYesterdayScheduled && g !== standbyCandidate) {
        dayGroupIdx = g;
        break;
      }
    }
  }

  if (standbyCandidate === nightGroupIdx || standbyCandidate === nightYesterdayScheduled) {
    for (let g = 0; g < numG; g++) {
      if (g !== nightGroupIdx && g !== nightYesterdayScheduled && g !== dayGroupIdx) {
        standbyCandidate = g;
        break;
      }
    }
  }

  let dayCoveredByStandby = false;
  let nightCoveredByStandby = false;
  let finalStandby: number | null = standbyCandidate;
  let onLeaveGroupIdx: number | null = null;
  let onLeaveKind: 'NONE' | 'SHORT' | 'LONG' = 'NONE';

  // Dün icapçı geceyi devralıp bu sabah 09:00'da çıktıysa ve bugün HS/Tatil gündüzü ona denk geliyorsa,
  // kesintisiz 24 saat çalışmasını engellemek için bugünün gündüzünü bugünün icapçısı devralır.
  if (
    dayGroupIdx !== null &&
    prevDayActualNight !== nightYesterdayScheduled &&
    dayGroupIdx === prevDayActualNight
  ) {
    dayGroupIdx = standbyCandidate;
    dayCoveredByStandby = true;
    finalStandby = null;
  }

  const activeSL = findShortLeave(dayNum);
  if (activeSL) {
    const SL = activeSL.groupIdx;
    onLeaveGroupIdx = SL;
    onLeaveKind = 'SHORT';

    if (dayGroupIdx === SL) {
      // Sabah vardiyasına izinli -> o günün icapçısı sabah vardiyasına gelir
      dayGroupIdx = standbyCandidate;
      dayCoveredByStandby = true;
      finalStandby = null;
    } else if (nightGroupIdx === SL) {
      // Akşam vardiyasına izinli -> o günün icapçısı akşam vardiyasına gelir
      nightGroupIdx = standbyCandidate;
      nightCoveredByStandby = true;
      finalStandby = null;
    } else if (finalStandby === SL) {
      finalStandby = null;
    }

    // Kısa izinli hafta içi günlerinde yedek turuncu icapçıyı yarının S/A nöbetlerine göre belirle
    // (Aralık 2026 referans çizelgesi: 30 Aralık -> Fatma, 31 Aralık -> Talha)
    if (!isHolidayOrWeekend) {
      const tomorrowIsHol = isWeekendOrOfficialHoliday(utcDayNumToIso(dayNum + 1));
      const tomorrowNight = getScheduledNight(dayNum + 1);
      const tomorrowDay = tomorrowIsHol ? getScheduledNight(dayNum - 2) : null;
      finalStandby = pickWeekdayBackupStandby(
        SL,
        nightGroupIdx,
        dayGroupIdx,
        tomorrowNight,
        tomorrowDay,
        finalStandby
      );
    }
  }

  return {
    isoDate: isoDateStr,
    isHolidayOrWeekend,
    mode: 'NORMAL_4',
    onLeaveGroupIdx,
    onLeaveGroupIdxs: onLeaveGroupIdx !== null ? [onLeaveGroupIdx] : [],
    onLeaveKind,
    dayGroupIdx,
    nightGroupIdx,
    shift24GroupIdx: null,
    standbyGroupIdx: finalStandby,
    dayCoveredByStandby,
    nightCoveredByStandby,
  };
};

/**
 * Bir başlangıç slotundan güvenlik gece döngüsünde `slotOffset` gün ileri (veya geri) gider.
 */
export const advanceSecuritySlot = (
  startISO: string,
  startType: 'GUNDUZ' | 'AKSAM',
  slotOffset: number,
  numGroups = 4
): { date: string; type: 'GUNDUZ' | 'AKSAM' } => {
  const safeNumG = Math.max(1, numGroups || 4);
  const effType = normalizeSecuritySlotType(startISO, startType);
  let delta = Math.round(slotOffset);
  if (effType === 'GUNDUZ') {
    const dayLag = safeNumG <= 3 ? Math.min(2, Math.max(1, safeNumG - 1)) : 3;
    delta = (((delta - dayLag) % safeNumG) + safeNumG) % safeNumG;
  }
  const dayNum = isoToUtcDayNum(startISO) + delta;
  return {
    date: utcDayNumToIso(dayNum),
    type: 'AKSAM',
  };
};

export const trDateFormatter = (isoDate: string): string => {
  if (!isoDate) return '';
  const parts = isoDate.split('-');
  if (parts.length === 3) {
    return `${parts[2].padStart(2, '0')}.${parts[1].padStart(2, '0')}.${parts[0]}`;
  }
  return isoDate;
};

export const formatTRDateFromDate = (d: Date): string => {
  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const year = d.getFullYear();
  return `${day}.${month}.${year}`;
};

export const formatTimeHHMM = (d: Date): string => {
  const h = String(d.getHours()).padStart(2, '0');
  const m = String(d.getMinutes()).padStart(2, '0');
  return `${h}:${m}`;
};

export const parseHM = (hmStr: string): [number, number] => {
  const parts = (hmStr || '09:00').split(':');
  const h = parseInt(parts[0], 10) || 0;
  const m = parseInt(parts[1], 10) || 0;
  return [h, m];
};

export const toISODate = (d: Date): string => {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

export const addDays = (d: Date, days: number): Date => {
  const res = new Date(d);
  res.setDate(res.getDate() + days);
  return res;
};

export const addMinutes = (d: Date, minutes: number): Date => {
  return new Date(d.getTime() + minutes * 60000);
};

export const createLocalDate = (isoStr: string, timeStr = '00:00'): Date => {
  const [y, mo, day] = isoStr.split('-').map((v) => parseInt(v, 10));
  const [h, mi] = parseHM(timeStr);
  return new Date(y, mo - 1, day, h, mi, 0, 0);
};

export const getShiftDurations = (settings: AppSettings): [number, number] => {
  if (settings.is24HourSystem) {
    return [24.0, 24.0];
  }
  const [dsH, dsM] = parseHM(settings.dayStart);
  const [deH, deM] = parseHM(settings.dayEnd);
  let dayH = deH + deM / 60.0 - (dsH + dsM / 60.0);
  if (dayH <= 0) dayH += 24.0;

  const [nsH, nsM] = parseHM(settings.nightStart);
  const [neH, neM] = parseHM(settings.nightEnd);
  let nightH = neH + neM / 60.0 - (nsH + nsM / 60.0);
  if (nightH <= 0) nightH += 24.0;

  return [dayH, nightH];
};

export const getRestHoursAfterShift = (
  shiftType: 'GUNDUZ' | 'AKSAM',
  settings: AppSettings
): number => {
  if (settings.is24HourSystem) {
    return settings.restHours;
  }
  if (shiftType === 'GUNDUZ') {
    return typeof settings.dayRestHours === 'number' ? settings.dayRestHours : settings.restHours;
  }
  return typeof settings.nightRestHours === 'number' ? settings.nightRestHours : settings.restHours;
};

export const getActiveReferenceForDate = (
  isoDateStr: string,
  refHistory: RefRecord[]
): RefRecord | null => {
  if (!refHistory || refHistory.length === 0) {
    return null;
  }
  let active = refHistory[0];
  for (const r of refHistory) {
    if (isoDateStr >= r.validFrom) {
      active = r;
    }
  }
  return active;
};

export const getGroupAnchorDateTime = (
  groupIdx: number,
  refRecord: RefRecord,
  settings: AppSettings
): [Date, 'GUNDUZ' | 'AKSAM'] => {
  const myIdx = refRecord.myGroupIdx;
  const numG = settings.numGroups;

  if (isSecurityNwhMode(settings)) {
    const safeNumG = Math.max(1, numG);
    const cycleOrder = getSecurityCycleOrder(safeNumG);
    const { refDayNum, refNightGroupIdx } = resolveSecurityRefNightAnchor(refRecord, safeNumG);
    const refPos = Math.max(0, cycleOrder.indexOf(refNightGroupIdx));
    const targetPos = Math.max(0, cycleOrder.indexOf(groupIdx));
    const dayOffset = (((targetPos - refPos) % safeNumG) + safeNumG) % safeNumG;
    const anchorIso = utcDayNumToIso(refDayNum + dayOffset);
    return [createLocalDate(anchorIso, settings.nightStart), 'AKSAM'];
  }

  if (isTechnicalTeamMode(settings)) {
    const shiftCount = getTechnicalShiftGroupCount(numG);
    const { refDayNum, refDayGroupIdx } = resolveTechnicalRefDayAnchor(
      refRecord,
      shiftCount,
      settings.groupMembers,
      settings.groupNames
    );
    if (groupIdx >= shiftCount) {
      const anchorIso = utcDayNumToIso(refDayNum);
      return [createLocalDate(anchorIso, settings.dayStart), 'GUNDUZ'];
    }
    const cycleOrder = getTechnicalCycleOrder(
      shiftCount,
      settings.groupMembers,
      settings.groupNames
    );
    const refPos = Math.max(0, cycleOrder.indexOf(refDayGroupIdx));
    const targetPos = Math.max(0, cycleOrder.indexOf(groupIdx));
    const dayOffset = (((targetPos - refPos) % shiftCount) + shiftCount) % shiftCount;
    const anchorIso = utcDayNumToIso(refDayNum + dayOffset);
    return [createLocalDate(anchorIso, settings.dayStart), 'GUNDUZ'];
  }

  const useClassic112Order =
    numG === 5 && (settings.groupCycleMode ?? '112_CLASSIC') === '112_CLASSIC';
  const cycleOrder = useClassic112Order
    ? [0, 4, 2, 3, 1]
    : Array.from({ length: numG }, (_, i) => i);

  const myPos = Math.max(0, cycleOrder.indexOf(myIdx));
  const groupPos = Math.max(0, cycleOrder.indexOf(groupIdx));
  const dayOffset = (((groupPos - myPos) % numG) + numG) % numG;

  const baseDate = createLocalDate(refRecord.refDate);
  const groupRefDate = addDays(baseDate, dayOffset);

  const timeStr = settings.is24HourSystem
    ? settings.shift24Start || settings.dayStart
    : refRecord.refType === 'GUNDUZ'
    ? settings.dayStart
    : settings.nightStart;
  const [h, m] = parseHM(timeStr);
  const anchorDT = new Date(
    groupRefDate.getFullYear(),
    groupRefDate.getMonth(),
    groupRefDate.getDate(),
    h,
    m,
    0,
    0
  );

  return [anchorDT, refRecord.refType];
};

export const generateGroupShiftsInWindow = (
  groupIdx: number,
  winStartDT: Date,
  winEndDT: Date,
  refRecord: RefRecord,
  settings: AppSettings,
  notes: NoteItem[] = []
): ShiftInstance[] => {
  const [dayHours, nightHours] = getShiftDurations(settings);
  const groupName = settings.groupNames[groupIdx] || `Grup ${groupIdx + 1}`;

  // Revize Güvenlik Nöbet Sistemi:
  // - Gece (A): Normalde 4 günde bir, uzun izinde 3 günde bir döner.
  // - HS & Resmi Tatil Gündüz (S): Normalde geceden çıkıştan 48 saat sonra (d-3), uzun izinde 24 saat sonra (d-2).
  // - Kısa izinde (en fazla 1 gündüz + 1 gece): O günün icapçısı eksik vardiyayı devralır.
  if (isSecurityNwhMode(settings)) {
    const startDayNum = isoToUtcDayNum(toISODate(addDays(winStartDT, -1)));
    const endDayNum = isoToUtcDayNum(toISODate(addDays(winEndDT, 1)));
    const dayDurMinutes = Math.round(dayHours * 60);
    const nightDurMinutes = Math.round(nightHours * 60);

    const shifts: ShiftInstance[] = [];
    for (let dn = startDayNum; dn <= endDayNum; dn++) {
      const iso = utcDayNumToIso(dn);
      const plan = resolveSecurityDaySchedule(iso, refRecord, settings, notes);

      if (plan.shift24GroupIdx === groupIdx) {
        const startDT = createLocalDate(iso, settings.dayStart);
        const totalHours = Math.max(12, dayHours + nightHours);
        const endDT = addMinutes(startDT, Math.round(totalHours * 60));
        if (endDT.getTime() >= winStartDT.getTime() && startDT.getTime() <= winEndDT.getTime()) {
          shifts.push({
            groupIdx,
            groupName,
            shiftType: 'GUNDUZ',
            startDT,
            endDT,
            durationHours: totalHours,
          });
        }
        continue;
      }

      if (plan.dayGroupIdx === groupIdx) {
        const startDT = createLocalDate(iso, settings.dayStart);
        const endDT = addMinutes(startDT, dayDurMinutes);
        if (endDT.getTime() >= winStartDT.getTime() && startDT.getTime() <= winEndDT.getTime()) {
          shifts.push({
            groupIdx,
            groupName,
            shiftType: 'GUNDUZ',
            startDT,
            endDT,
            durationHours: dayHours,
          });
        }
      }

      if (plan.nightGroupIdx === groupIdx) {
        const startDT = createLocalDate(iso, settings.nightStart);
        const endDT = addMinutes(startDT, nightDurMinutes);
        if (endDT.getTime() >= winStartDT.getTime() && startDT.getTime() <= winEndDT.getTime()) {
          shifts.push({
            groupIdx,
            groupName,
            shiftType: 'AKSAM',
            startDT,
            endDT,
            durationHours: nightHours,
          });
        }
      }
    }
    return shifts.sort((a, b) => a.startDT.getTime() - b.startDT.getTime());
  }

  // 112 AÇM Teknik Ekip Vardiya Sistemi (TECHNICAL_5_2):
  // - İlk 5 personel (0..4): 09:00-19:00 (S) -> 48s izin -> 19:00-09:00 (A) -> 48s izin + Sarı Yedek.
  // - 6. ve sonraki personel (5+): Hafta içi (Pzt-Cum, Resmi Tatil hariç) gündüz/mesai (S).
  if (isTechnicalTeamMode(settings)) {
    const startDayNum = isoToUtcDayNum(toISODate(addDays(winStartDT, -1)));
    const endDayNum = isoToUtcDayNum(toISODate(addDays(winEndDT, 1)));
    const dayDurMinutes = Math.round(dayHours * 60);
    const nightDurMinutes = Math.round(nightHours * 60);
    const shifts: ShiftInstance[] = [];

    for (let dn = startDayNum; dn <= endDayNum; dn++) {
      const iso = utcDayNumToIso(dn);
      const plan = resolveTechnicalDaySchedule(iso, refRecord, settings, notes);

      if (groupIdx >= plan.shiftCount) {
        if (plan.weekdayActiveGroupIdxs.includes(groupIdx)) {
          const startDT = createLocalDate(iso, settings.dayStart);
          const endDT = addMinutes(startDT, dayDurMinutes);
          if (endDT.getTime() >= winStartDT.getTime() && startDT.getTime() <= winEndDT.getTime()) {
            shifts.push({
              groupIdx,
              groupName,
              shiftType: 'GUNDUZ',
              startDT,
              endDT,
              durationHours: dayHours,
            });
          }
        }
        continue;
      }

      if (plan.dayGroupIdx === groupIdx) {
        const startDT = createLocalDate(iso, settings.dayStart);
        const endDT = addMinutes(startDT, dayDurMinutes);
        if (endDT.getTime() >= winStartDT.getTime() && startDT.getTime() <= winEndDT.getTime()) {
          shifts.push({
            groupIdx,
            groupName,
            shiftType: 'GUNDUZ',
            startDT,
            endDT,
            durationHours: dayHours,
          });
        }
      }

      if (plan.nightGroupIdx === groupIdx) {
        const startDT = createLocalDate(iso, settings.nightStart);
        const endDT = addMinutes(startDT, nightDurMinutes);
        if (endDT.getTime() >= winStartDT.getTime() && startDT.getTime() <= winEndDT.getTime()) {
          shifts.push({
            groupIdx,
            groupName,
            shiftType: 'AKSAM',
            startDT,
            endDT,
            durationHours: nightHours,
          });
        }
      }
    }
    return shifts.sort((a, b) => a.startDT.getTime() - b.startDT.getTime());
  }

  const [anchorDT, anchorType] = getGroupAnchorDateTime(groupIdx, refRecord, settings);

  const shifts: ShiftInstance[] = [];

  // Forward generation
  let currStart = new Date(anchorDT.getTime());
  let currType: 'GUNDUZ' | 'AKSAM' = anchorType;

  while (currStart.getTime() <= winEndDT.getTime()) {
    const durHours = currType === 'GUNDUZ' ? dayHours : nightHours;
    const durMinutes = Math.round(durHours * 60);
    const currEnd = addMinutes(currStart, durMinutes);

    if (currEnd.getTime() >= winStartDT.getTime()) {
      shifts.push({
        groupIdx,
        groupName,
        shiftType: currType,
        startDT: new Date(currStart),
        endDT: new Date(currEnd),
        durationHours: durHours,
      });
    }

    const postRestMinutes = Math.round(getRestHoursAfterShift(currType, settings) * 60);
    currStart = addMinutes(currEnd, postRestMinutes);
    if (settings.shiftTransition === 'ALTERNATE') {
      currType = currType === 'GUNDUZ' ? 'AKSAM' : 'GUNDUZ';
    }
  }

  // Backward generation
  currStart = new Date(anchorDT.getTime());
  currType = anchorType;

  while (true) {
    const prevType: 'GUNDUZ' | 'AKSAM' =
      settings.shiftTransition === 'ALTERNATE'
        ? currType === 'GUNDUZ'
          ? 'AKSAM'
          : 'GUNDUZ'
        : currType;
    const prevDurHours = prevType === 'GUNDUZ' ? dayHours : nightHours;
    const prevDurMinutes = Math.round(prevDurHours * 60);
    const prevPostRestMinutes = Math.round(getRestHoursAfterShift(prevType, settings) * 60);
    const prevEnd = addMinutes(currStart, -prevPostRestMinutes);
    const prevStart = addMinutes(prevEnd, -prevDurMinutes);

    if (prevEnd.getTime() < winStartDT.getTime()) break;
    if (prevStart.getTime() <= winEndDT.getTime()) {
      shifts.push({
        groupIdx,
        groupName,
        shiftType: prevType,
        startDT: new Date(prevStart),
        endDT: new Date(prevEnd),
        durationHours: prevDurHours,
      });
    }
    currStart = prevStart;
    currType = prevType;
  }

  return shifts.sort((a, b) => a.startDT.getTime() - b.startDT.getTime());
};

export const findWorkerGroupIdxInSettings = (
  workerName: string | undefined | null,
  settings: AppSettings
): number | null => {
  const clean = (workerName || '').trim();
  if (!clean) return null;
  for (let g = 0; g < settings.numGroups; g++) {
    const members = (settings.groupMembers[g] || '')
      .split(/[,;\n]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (members.some((m) => isSamePersonNameTR(m, clean))) {
      return g;
    }
    if (members.length === 0) {
      const gName = (settings.groupNames[g] || '').trim();
      if (gName && isSamePersonNameTR(gName, clean)) {
        return g;
      }
    }
  }
  return null;
};

export const getDayShifts = (
  dateOrIso: Date | string,
  settings: AppSettings,
  refHistory: RefRecord[],
  notes: NoteItem[] = []
): { dayShift: ShiftInstance | null; nightShift: ShiftInstance | null } => {
  const isoDateStr = typeof dateOrIso === 'string' ? dateOrIso : toISODate(dateOrIso);
  let dayShift: ShiftInstance | null = null;
  let nightShift: ShiftInstance | null = null;
  const secNotes = isSecurityNwhMode(settings) || isTechnicalTeamMode(settings) ? notes : [];
  const loopLimit = isTechnicalTeamMode(settings)
    ? getTechnicalShiftGroupCount(settings.numGroups)
    : settings.numGroups;
  for (let g = 0; g < loopLimit; g++) {
    const info = querySingleDayForGroup(isoDateStr, g, settings, refHistory, secNotes);
    if (!dayShift && info.dayShift) {
      dayShift = info.dayShift;
    }
    if (!nightShift && info.nightShift) {
      nightShift = info.nightShift;
    }
    if (dayShift && nightShift) break;
  }
  return { dayShift, nightShift };
};

export const querySingleDayForGroup = (
  isoDateStr: string,
  groupIdx: number | null | undefined,
  settings: AppSettings,
  refHistory: RefRecord[],
  notes: NoteItem[] = []
): SingleDayQueryResult => {
  const ref = getActiveReferenceForDate(isoDateStr, refHistory);
  const fallbackIdx = groupIdx === null || groupIdx === undefined || groupIdx === -1 ? 0 : groupIdx;
  const fallbackName = settings.groupNames[fallbackIdx] || `${fallbackIdx + 1}. Grup`;

  if (!ref) {
    return {
      isoDate: isoDateStr,
      groupIdx: fallbackIdx,
      groupName: fallbackName,
      morningCarryover: null,
      dayShift: null,
      nightShift: null,
      isRestAllDay: false,
      statusText: 'Tanımlanmadı',
      notes: [],
    };
  }

  const activeWorker = (settings.activeWorkerName || '').trim();
  const matchedWorkerGroupIdx = findWorkerGroupIdxInSettings(activeWorker, settings);
  const personalGroupIdx =
    matchedWorkerGroupIdx !== null ? matchedWorkerGroupIdx : ref.myGroupIdx;

  const actualGroupIdx =
    groupIdx === null || groupIdx === undefined || groupIdx === -1 ? personalGroupIdx : groupIdx;
  const gName = settings.groupNames[actualGroupIdx] || `${actualGroupIdx + 1}. Grup`;
  const d = createLocalDate(isoDateStr);
  const winStart = addDays(new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0, 0), -1);
  const winEnd = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999);

  const securityDayPlan = isSecurityNwhMode(settings)
    ? resolveSecurityDaySchedule(isoDateStr, ref, settings, notes)
    : null;
  const technicalDayPlan = isTechnicalTeamMode(settings)
    ? resolveTechnicalDaySchedule(isoDateStr, ref, settings, notes)
    : null;

  const shifts = generateGroupShiftsInWindow(
    actualGroupIdx,
    winStart,
    winEnd,
    ref,
    settings,
    isSecurityNwhMode(settings) || isTechnicalTeamMode(settings) ? notes : []
  );

  let morningCarryover: ShiftInstance | null = null;
  let dayShift: ShiftInstance | null = null;
  let nightShift: ShiftInstance | null = null;
  const dayStartZero = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0, 0);

  for (const sh of shifts) {
    const shStartISO = toISODate(sh.startDT);
    if (shStartISO < isoDateStr && sh.endDT.getTime() > dayStartZero.getTime()) {
      morningCarryover = sh;
    } else if (shStartISO === isoDateStr) {
      if (sh.shiftType === 'GUNDUZ') dayShift = sh;
      else nightShift = sh;
    }
  }

  const parts: string[] = [];
  if (settings.is24HourSystem) {
    if (dayShift || nightShift || morningCarryover) {
      parts.push('24 Saat Kesintisiz Nöbet');
    }
  } else {
    if (morningCarryover) {
      parts.push('Önceki nöbetin devamı');
    }
    if (dayShift) {
      if (securityDayPlan?.shift24GroupIdx === actualGroupIdx) {
        parts.push('24 Saat Kesintisiz Nöbet');
      } else if (technicalDayPlan && actualGroupIdx >= technicalDayPlan.shiftCount) {
        parts.push(
          technicalDayPlan.anyShiftWorkerOnLeave
            ? 'Hafta İçi Teknik Gündüz (S · Destek)'
            : 'Hafta İçi Teknik Gündüz (S)'
        );
      } else {
        parts.push(
          (securityDayPlan?.dayCoveredByStandby && securityDayPlan.dayGroupIdx === actualGroupIdx) ||
            (technicalDayPlan?.dayCoveredByStandby && technicalDayPlan.dayGroupIdx === actualGroupIdx)
            ? 'Gündüz Nöbeti (İcapçı Görevi)'
            : 'Gündüz Nöbeti'
        );
      }
    }
    if (nightShift) {
      parts.push(
        (securityDayPlan?.nightCoveredByStandby && securityDayPlan.nightGroupIdx === actualGroupIdx) ||
          (technicalDayPlan?.nightCoveredByStandby && technicalDayPlan.nightGroupIdx === actualGroupIdx)
          ? 'Akşam Nöbeti (İcapçı Görevi)'
          : 'Akşam Nöbeti'
      );
    }
  }
  if (parts.length === 0) {
    if (securityDayPlan && securityDayPlan.standbyGroupIdx === actualGroupIdx) {
      parts.push('İcapçı (Yedek Personel)');
    } else if (technicalDayPlan && technicalDayPlan.standbyGroupIdx === actualGroupIdx) {
      parts.push('Yedek Personel (Eksiklik Durumunda Görevli)');
    } else if (
      technicalDayPlan &&
      actualGroupIdx >= technicalDayPlan.shiftCount &&
      technicalDayPlan.officialHolidayName
    ) {
      parts.push(`Resmi Tatil (RT · ${technicalDayPlan.officialHolidayName})`);
    } else {
      parts.push('Dinlenme (Tam Gün İzinli)');
    }
  }

  let finalStatusText = parts.join(' + ');

  const groupMemberList = (settings.groupMembers[actualGroupIdx] || '')
    .split(/[,;\n]+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const isMyGroup =
    groupIdx === null ||
    groupIdx === undefined ||
    groupIdx === -1 ||
    groupIdx === personalGroupIdx ||
    groupIdx === ref.myGroupIdx;

  const isNoteForThisView = (it: NoteItem): boolean => {
    const notePerson = (it.swapMyPerson || '').trim();
    const swapPartner = (it.swapWithPerson || '').trim();
    const matchesActiveWorker =
      Boolean(activeWorker) &&
      ((Boolean(notePerson) && isSamePersonNameTR(activeWorker, notePerson)) ||
        (it.type === 'Nöbet Değişimi' &&
          Boolean(swapPartner) &&
          isSamePersonNameTR(activeWorker, swapPartner)));

    // Individual / personal calendar views must never leak another group's individual leaves
    if (!isMyGroup) {
      return false;
    }

    // 1. Official bureau cloud note -> strictly visible ONLY to the specific person it belongs to
    if (it.cloudNoteId) {
      if (!activeWorker) {
        return false;
      }
      return matchesActiveWorker;
    }

    // 2. Local note explicitly matching activeWorker (or untagged local note on this user's own profile)
    if (activeWorker) {
      if (!notePerson && !swapPartner) {
        return typeof it.targetGroupIdx !== 'number' || it.targetGroupIdx === actualGroupIdx;
      }
      return matchesActiveWorker;
    }

    if (notePerson) {
      const notePersonGroup = findWorkerGroupIdxInSettings(notePerson, settings);
      const effectiveNoteGroup =
        notePersonGroup !== null
          ? notePersonGroup
          : typeof it.targetGroupIdx === 'number'
          ? it.targetGroupIdx
          : null;
      if (effectiveNoteGroup !== null && effectiveNoteGroup !== actualGroupIdx) {
        return false;
      }
      // If activeWorker is not yet set, allow personal untargeted swaps (legacy/tests) or 1-person groups,
      // but never leak a named colleague's leave onto other members of a multi-person group.
      if (it.type === 'Nöbet Değişimi' && typeof it.targetGroupIdx !== 'number') {
        return true;
      }
      return groupMemberList.length <= 1;
    }

    if (typeof it.targetGroupIdx === 'number' && it.targetGroupIdx !== actualGroupIdx) {
      return false;
    }

    return true;
  };

  const applicableNotes = (notes || []).filter(isNoteForThisView);
  const dayNotes = applicableNotes.filter(
    (it) => it.date === isoDateStr || it.swapTargetDate?.trim() === isoDateStr
  );

  const isSwapPartnerForNote = (it: NoteItem): boolean => {
    if (it.type !== 'Nöbet Değişimi') return false;
    const notePerson = (it.swapMyPerson || '').trim();
    const swapPartner = (it.swapWithPerson || '').trim();
    if (!activeWorker || !swapPartner) return false;
    return (
      isSamePersonNameTR(activeWorker, swapPartner) &&
      (!notePerson || !isSamePersonNameTR(activeWorker, notePerson))
    );
  };

  if (isMyGroup || applicableNotes.length > 0) {
    const prevDateISO = toISODate(addDays(d, -1));

    // 0. Check for Nöbet Boşa Çıkarma FIRST (clears base shift before any takenOver / Ek Nöbet applies)
    const isCancelNote = (it: NoteItem, targetISO: string): boolean => {
      if (it.date !== targetISO || it.type === 'Nöbet Değişimi') return false;
      const lower = `${it.type} ${it.desc}`.toLocaleLowerCase('tr-TR');
      return (
        it.type === 'Nöbet Boşa Çıkarma' ||
        lower.includes('boşa çıkar') ||
        lower.includes('nöbet iptal')
      );
    };

    const cancelShiftNote = applicableNotes.find((it) => isCancelNote(it, isoDateStr));
    if (cancelShiftNote) {
      dayShift = null;
      nightShift = null;
      finalStatusText = `⬜ Boş (Nöbet Boşa Çıkarıldı${
        cancelShiftNote.desc ? ` · ${cancelShiftNote.desc}` : ''
      })`;
    }

    const prevCancelNote = applicableNotes.find((it) => isCancelNote(it, prevDateISO));
    if (prevCancelNote && morningCarryover) {
      morningCarryover = null;
      if (!dayShift && !nightShift && !cancelShiftNote) {
        finalStatusText = 'Dinlenme (Tam Gün İzinli)';
      }
    }

    // Helper to classify Nöbet Değişimi notes:
    // - Direct single-date shift change: !isPartner && !swapTargetDate && !swapWithPerson -> assigns swapShiftType on it.date
    // - Same-day shift move: !isPartner && swapTargetDate === it.date -> assigns swapShiftType on it.date
    // - Standard multi-day move or partner swap: givenAway on source date, takenOver on target date
    const isGivenAwayOnDate = (it: NoteItem, targetISO: string): boolean => {
      if (it.type !== 'Nöbet Değişimi') return false;
      const isPartner = isSwapPartnerForNote(it);
      const cleanTarget = (it.swapTargetDate || '').trim();
      const cleanPartner = (it.swapWithPerson || '').trim();
      if (!isPartner) {
        if (!cleanTarget && !cleanPartner) return false; // Direct single-date shift change to swapShiftType
        if (cleanTarget === it.date) return false; // Same-day morning<->evening move handled in takenOver
        return it.date === targetISO;
      }
      return Boolean(cleanTarget && cleanTarget !== it.date && cleanTarget === targetISO);
    };

    const isTakenOverOnDate = (it: NoteItem, targetISO: string): boolean => {
      if (it.type !== 'Nöbet Değişimi') return false;
      const isPartner = isSwapPartnerForNote(it);
      const cleanTarget = (it.swapTargetDate || '').trim();
      const cleanPartner = (it.swapWithPerson || '').trim();
      if (!isPartner) {
        if (cleanTarget) return cleanTarget === targetISO;
        if (!cleanPartner) return it.date === targetISO; // Direct single-date shift change
        return false;
      }
      return it.date === targetISO;
    };

    // 1. Day given away (off duty due to swap)
    const givenAway = applicableNotes.find((it) => isGivenAwayOnDate(it, isoDateStr));
    if (givenAway) {
      const isPartner = isSwapPartnerForNote(givenAway);
      dayShift = null;
      nightShift = null;
      if (!isPartner) {
        const targetPart =
          givenAway.swapTargetDate && givenAway.swapTargetDate.trim() !== ''
            ? trDateFormatter(givenAway.swapTargetDate)
            : 'Nöbet Değişimi';
        const partnerSuffix = givenAway.swapWithPerson
          ? ` · ${givenAway.swapWithPerson} ile`
          : '';
        finalStatusText = `İzinli (${targetPart}${partnerSuffix} değişti)`;
      } else {
        const initiatorLabel = givenAway.swapMyPerson
          ? ` · ${givenAway.swapMyPerson} ile`
          : '';
        finalStatusText = `İzinli (${trDateFormatter(givenAway.date)}${initiatorLabel} değişti)`;
      }
    }

    const prevGivenAway = applicableNotes.find((it) => isGivenAwayOnDate(it, prevDateISO));
    if (prevGivenAway && morningCarryover) {
      morningCarryover = null;
      if (!dayShift && !nightShift && !givenAway && !cancelShiftNote) {
        finalStatusText = 'Dinlenme (Tam Gün İzinli)';
      }
    }

    // 2. Day taken over / shifted to this date (on duty due to swap or shift move)
    const takenOver = applicableNotes.find((it) => isTakenOverOnDate(it, isoDateStr));
    if (takenOver) {
      const isPartner = isSwapPartnerForNote(takenOver);
      const partnerLabel = isPartner
        ? takenOver.swapMyPerson
          ? `${takenOver.swapMyPerson} yerine`
          : `${trDateFormatter(takenOver.date)} nöbeti`
        : takenOver.swapWithPerson
        ? `${takenOver.swapWithPerson} yerine`
        : takenOver.date !== isoDateStr
        ? `${trDateFormatter(takenOver.date)} yerine`
        : takenOver.desc || 'Nöbet Değişimi';

      if (settings.is24HourSystem) {
        const [s24H, s24M] = parseHM(settings.shift24Start || settings.dayStart);
        const sDT = new Date(d.getFullYear(), d.getMonth(), d.getDate(), s24H, s24M, 0, 0);
        const eDT = addMinutes(sDT, 24 * 60);
        dayShift = {
          groupIdx: actualGroupIdx,
          groupName: gName,
          shiftType: 'GUNDUZ',
          startDT: sDT,
          endDT: eDT,
          durationHours: 24,
        };
        nightShift = null;
        finalStatusText = `🔄☀️ 24 Saat Nöbeti (${partnerLabel})`;
      } else if (takenOver.swapShiftType === 'GUNDUZ') {
        const [sh, sm] = parseHM(settings.dayStart);
        const [eh, em] = parseHM(settings.dayEnd);
        const sDT = new Date(d.getFullYear(), d.getMonth(), d.getDate(), sh, sm, 0, 0);
        const eDT = new Date(d.getFullYear(), d.getMonth(), d.getDate(), eh, em, 0, 0);
        let dur = (eDT.getTime() - sDT.getTime()) / 3600000;
        if (dur <= 0) dur += 24;
        dayShift = {
          groupIdx: actualGroupIdx,
          groupName: gName,
          shiftType: 'GUNDUZ',
          startDT: sDT,
          endDT: eDT,
          durationHours: dur,
        };
        nightShift = null; // Clear any opposite night shift on the same day
        finalStatusText = `🔄☀️ Gündüz Nöbeti (${partnerLabel})`;
      } else {
        const [sh, sm] = parseHM(settings.nightStart);
        const [eh, em] = parseHM(settings.nightEnd);
        const sDT = new Date(d.getFullYear(), d.getMonth(), d.getDate(), sh, sm, 0, 0);
        const eDT = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1, eh, em, 0, 0);
        let dur = (eDT.getTime() - sDT.getTime()) / 3600000;
        if (dur <= 0) dur += 24;
        nightShift = {
          groupIdx: actualGroupIdx,
          groupName: gName,
          shiftType: 'AKSAM',
          startDT: sDT,
          endDT: eDT,
          durationHours: dur,
        };
        dayShift = null; // Clear any opposite morning/day shift on the same day
        finalStatusText = `🔄🌙 Akşam Nöbeti (${partnerLabel})`;
      }
    }

    const prevTakenNight = applicableNotes.find(
      (it) => it.swapShiftType === 'AKSAM' && isTakenOverOnDate(it, prevDateISO)
    );
    if (prevTakenNight && !settings.is24HourSystem) {
      const [sh, sm] = parseHM(settings.nightStart);
      const [eh, em] = parseHM(settings.nightEnd);
      const sDT = new Date(d.getFullYear(), d.getMonth(), d.getDate() - 1, sh, sm, 0, 0);
      const eDT = new Date(d.getFullYear(), d.getMonth(), d.getDate(), eh, em, 0, 0);
      let dur = (eDT.getTime() - sDT.getTime()) / 3600000;
      if (dur <= 0) dur += 24;
      morningCarryover = {
        groupIdx: actualGroupIdx,
        groupName: gName,
        shiftType: 'AKSAM',
        startDT: sDT,
        endDT: eDT,
        durationHours: dur,
      };
      if (!dayShift && !nightShift) {
        finalStatusText = '🌅 Nöbet Çıkışı (Değişimden)';
      }
    }

    // 3. Check for Ek Nöbet (Admin-assigned manual shift S/A from Monthly Roster Table or Admin Panel)
    const extraShiftNote = applicableNotes.find(
      (it) => it.date === isoDateStr && it.type === 'Ek Nöbet'
    );
    if (extraShiftNote) {
      const targetType: 'GUNDUZ' | 'AKSAM' =
        extraShiftNote.swapShiftType === 'AKSAM' ? 'AKSAM' : 'GUNDUZ';
      const [yNum, mNum, dNum] = isoDateStr.split('-').map(Number);
      const [dayDurH, nightDurH] = getShiftDurations(settings);
      if (settings.is24HourSystem) {
        const [s24H, s24M] = parseHM(settings.shift24Start || settings.dayStart);
        const sDT = new Date(yNum, mNum - 1, dNum, s24H, s24M);
        const eDT = addMinutes(sDT, 24 * 60);
        dayShift = {
          groupIdx: actualGroupIdx,
          groupName: gName,
          shiftType: 'GUNDUZ',
          startDT: sDT,
          endDT: eDT,
          durationHours: 24,
        };
        nightShift = null;
        finalStatusText = `☀️ Ek Nöbet (24 Sa)${
          extraShiftNote.desc ? ` · ${extraShiftNote.desc}` : ''
        }`;
      } else if (targetType === 'AKSAM') {
        const [nSH, nSM] = parseHM(settings.nightStart);
        const sDT = new Date(yNum, mNum - 1, dNum, nSH, nSM);
        const eDT = addMinutes(sDT, nightDurH * 60);
        nightShift = {
          groupIdx: actualGroupIdx,
          groupName: gName,
          shiftType: 'AKSAM',
          startDT: sDT,
          endDT: eDT,
          durationHours: nightDurH,
        };
        dayShift = null; // Clear any base morning shift so moving to 28 Akşam shows purely Akşam!
        finalStatusText = `🌙 Ek Nöbet (Akşam - A)${
          extraShiftNote.desc ? ` · ${extraShiftNote.desc}` : ''
        }`;
      } else {
        const [dSH, dSM] = parseHM(settings.dayStart);
        const sDT = new Date(yNum, mNum - 1, dNum, dSH, dSM);
        const eDT = addMinutes(sDT, dayDurH * 60);
        dayShift = {
          groupIdx: actualGroupIdx,
          groupName: gName,
          shiftType: 'GUNDUZ',
          startDT: sDT,
          endDT: eDT,
          durationHours: dayDurH,
        };
        nightShift = null; // Clear any base evening shift so moving to Sabah shows purely Sabah!
        finalStatusText = `☀️ Ek Nöbet (Sabah - S)${
          extraShiftNote.desc ? ` · ${extraShiftNote.desc}` : ''
        }`;
      }
    }

    const prevExtraNight = applicableNotes.find(
      (it) => it.date === prevDateISO && it.type === 'Ek Nöbet' && it.swapShiftType === 'AKSAM'
    );
    if (prevExtraNight && !settings.is24HourSystem) {
      const [, nightDurH] = getShiftDurations(settings);
      const [nSH, nSM] = parseHM(settings.nightStart);
      const prevD = addDays(d, -1);
      const sDT = new Date(prevD.getFullYear(), prevD.getMonth(), prevD.getDate(), nSH, nSM, 0, 0);
      const eDT = addMinutes(sDT, nightDurH * 60);
      morningCarryover = {
        groupIdx: actualGroupIdx,
        groupName: gName,
        shiftType: 'AKSAM',
        startDT: sDT,
        endDT: eDT,
        durationHours: nightDurH,
      };
      if (!dayShift && !nightShift) {
        finalStatusText = '🌅 Nöbet Çıkışı (Ek Nöbet)';
      }
    }

    // 3b. Check for explicit 24 Saat Nöbet (e.g., 4-person security unit falling to 2 personnel rotating 24h)
    const shift24Note = applicableNotes.find(
      (it) => it.date === isoDateStr && it.type === '24 Saat Nöbet'
    );
    if (shift24Note) {
      const [yNum, mNum, dNum] = isoDateStr.split('-').map(Number);
      const startTimeStr = settings.is24HourSystem
        ? settings.shift24Start || settings.dayStart || '08:00'
        : settings.dayStart || settings.shift24Start || '09:00';
      const [s24H, s24M] = parseHM(startTimeStr);
      const sDT = new Date(yNum, mNum - 1, dNum, s24H, s24M);
      const eDT = addMinutes(sDT, 24 * 60);
      dayShift = {
        groupIdx: actualGroupIdx,
        groupName: gName,
        shiftType: 'GUNDUZ',
        startDT: sDT,
        endDT: eDT,
        durationHours: 24,
      };
      nightShift = null;
      finalStatusText = `🟠 24 Saat Nöbet (${startTimeStr} - ${startTimeStr})${
        shift24Note.desc ? ` · ${shift24Note.desc}` : ''
      }`;
    }

    const prevShift24Note = applicableNotes.find(
      (it) => it.date === prevDateISO && it.type === '24 Saat Nöbet'
    );
    if (prevShift24Note) {
      const startTimeStr = settings.is24HourSystem
        ? settings.shift24Start || settings.dayStart || '08:00'
        : settings.dayStart || settings.shift24Start || '09:00';
      const [s24H, s24M] = parseHM(startTimeStr);
      const prevD = addDays(d, -1);
      const sDT = new Date(prevD.getFullYear(), prevD.getMonth(), prevD.getDate(), s24H, s24M, 0, 0);
      const eDT = addMinutes(sDT, 24 * 60);
      morningCarryover = {
        groupIdx: actualGroupIdx,
        groupName: gName,
        shiftType: 'AKSAM',
        startDT: sDT,
        endDT: eDT,
        durationHours: 24,
      };
      if (!dayShift && !nightShift) {
        finalStatusText = '🌅 Nöbet Çıkışı (24s Nöbetten)';
      }
    }

    // 4. Check for İcap Nöbeti (On-Call Shift: Yellow cell with S or A)
    const icapNote = applicableNotes.find((it) => {
      if (it.date !== isoDateStr || it.type === 'Nöbet Değişimi') return false;
      const lower = `${it.type} ${it.desc}`.toLocaleLowerCase('tr-TR');
      return it.type === 'İcap Nöbeti' || lower.includes('icap') || lower.includes('i̇cap');
    });
    if (icapNote) {
      const icapCode = settings.is24HourSystem
        ? '24'
        : icapNote.swapShiftType === 'AKSAM'
        ? 'A'
        : 'S';
      finalStatusText = `🟨 İcap Nöbeti (${icapCode})${
        icapNote.swapMyPerson ? ` · ${icapNote.swapMyPerson}` : ''
      }`;
    }

    // 5. Check for İzin / Rapor (Official or Individual Leave)
    const isLeaveNote = (it: NoteItem, targetISO: string): boolean => {
      if (it.date !== targetISO || it.type === 'Nöbet Değişimi') return false;
      const lower = `${it.type} ${it.desc}`.toLocaleLowerCase('tr-TR');
      return (
        it.type === 'İzin / Rapor' ||
        lower.includes('izin') ||
        lower.includes('idari') ||
        lower.includes('i̇dari') ||
        lower.includes('rapor') ||
        lower.includes('yıllık') ||
        lower.includes('ücretsiz') ||
        lower.includes('ucretsiz')
      );
    };

    const leaveNote = applicableNotes.find((it) => isLeaveNote(it, isoDateStr));
    if (leaveNote) {
      dayShift = null;
      nightShift = null;
      finalStatusText = `🟪 İzinli (${
        leaveNote.swapMyPerson ? `${leaveNote.swapMyPerson} · ` : ''
      }${leaveNote.desc || 'İzinli'})`;
    }

    const prevLeaveNote = applicableNotes.find((it) => isLeaveNote(it, prevDateISO));
    if (prevLeaveNote && morningCarryover) {
      morningCarryover = null;
      if (!dayShift && !nightShift && !leaveNote && !cancelShiftNote && !givenAway) {
        finalStatusText = 'Dinlenme (Tam Gün İzinli)';
      }
    }
  }

  return {
    isoDate: isoDateStr,
    groupIdx: actualGroupIdx,
    groupName: gName,
    morningCarryover,
    dayShift,
    nightShift,
    isRestAllDay: !morningCarryover && !dayShift && !nightShift,
    statusText: finalStatusText,
    notes: dayNotes,
  };
};

export const whoIsOnDutyAt = (
  targetDT: Date,
  settings: AppSettings,
  refHistory: RefRecord[],
  notes: NoteItem[] = []
): ShiftInstance[] => {
  const isoD = toISODate(targetDT);
  const ref = getActiveReferenceForDate(isoD, refHistory);
  if (!ref) {
    return [];
  }
  const winStart = addDays(targetDT, -1);
  const winEnd = addDays(targetDT, 1);

  const active: ShiftInstance[] = [];
  const loopLimit = isTechnicalTeamMode(settings)
    ? getTechnicalShiftGroupCount(settings.numGroups)
    : settings.numGroups;
  const shiftNotes =
    isSecurityNwhMode(settings) || isTechnicalTeamMode(settings) ? notes : [];

  for (let i = 0; i < loopLimit; i++) {
    const shifts = generateGroupShiftsInWindow(
      i,
      winStart,
      winEnd,
      ref,
      settings,
      shiftNotes
    );
    for (const sh of shifts) {
      if (targetDT.getTime() >= sh.startDT.getTime() && targetDT.getTime() < sh.endDT.getTime()) {
        active.push(sh);
      }
    }
  }
  return active;
};

export const findSwappedPartnerGroupIdx = (
  note: NoteItem,
  settings: AppSettings,
  refHistory: RefRecord[]
): number | null => {
  if (
    note.type !== 'Nöbet Değişimi' ||
    !note.swapTargetDate ||
    note.swapTargetDate.trim() === ''
  ) {
    return null;
  }
  const targetISO = note.swapTargetDate.trim();
  for (let g = 0; g < settings.numGroups; g++) {
    const gInfo = querySingleDayForGroup(targetISO, g, settings, refHistory, []);
    if (settings.is24HourSystem) {
      if (gInfo.dayShift || gInfo.nightShift) return g;
    } else if (note.swapShiftType === 'GUNDUZ' && gInfo.dayShift) {
      return g;
    } else if (note.swapShiftType === 'AKSAM' && gInfo.nightShift) {
      return g;
    }
  }
  return null;
};

const formatTitleCaseTRLocal = (raw: string): string => {
  if (!raw) return '';
  return raw
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toLocaleUpperCase('tr-TR') + w.slice(1).toLocaleLowerCase('tr-TR'))
    .join(' ');
};

const normalizePersonTR = (raw: string): string => {
  return (raw || '')
    .trim()
    .toLocaleLowerCase('tr-TR')
    .replace(/\s+/g, ' ');
};

export const isSamePersonNameTR = (nameA: string, nameB: string): boolean => {
  const a = normalizePersonTR(nameA);
  const b = normalizePersonTR(nameB);
  if (!a || !b) return false;
  if (a === b) return true;
  const fa = foldTurkishToAsciiLower(a).replace(/\s+/g, ' ').trim();
  const fb = foldTurkishToAsciiLower(b).replace(/\s+/g, ' ').trim();
  if (fa && fb && fa === fb) return true;
  const partsA = a.split(' ');
  const partsB = b.split(' ');
  if (
    (partsA[0] === partsB[0] || (fa && fb && fa.split(' ')[0] === fb.split(' ')[0])) &&
    partsA[0].length >= 3 &&
    (partsA.length === 1 || partsB.length === 1)
  ) {
    return true;
  }
  return false;
};

const foldTurkishToAsciiLower = (raw: string): string => {
  return (raw || '')
    .normalize('NFC')
    .replace(/İ/g, 'i')
    .replace(/I/g, 'i')
    .replace(/ı/g, 'i')
    .replace(/Ş/g, 's')
    .replace(/ş/g, 's')
    .replace(/Ğ/g, 'g')
    .replace(/ğ/g, 'g')
    .replace(/Ü/g, 'u')
    .replace(/ü/g, 'u')
    .replace(/Ö/g, 'o')
    .replace(/ö/g, 'o')
    .replace(/Ç/g, 'c')
    .replace(/ç/g, 'c')
    .toLowerCase();
};

const tokenizeFoldedName = (raw: string): string[] => {
  return foldTurkishToAsciiLower(raw)
    .replace(/[^a-z0-9\s]+/g, ' ')
    .split(/\s+/)
    .map((t) => t.replace(/\d+/g, ''))
    .filter((t) => t.length >= 2);
};

const doTokenListsStrictlyMatch = (personTokens: string[], accountTokens: string[]): boolean => {
  if (personTokens.length === 0 || accountTokens.length === 0) return false;

  if (personTokens.length === 1) {
    return accountTokens.length === 1 && accountTokens[0] === personTokens[0];
  }

  // Multi-word personnel name requires at least 2 full matching tokens on the Google account
  if (accountTokens.length < 2) return false;

  const pSet = new Set(personTokens);
  const aSet = new Set(accountTokens);

  let matchCount = 0;
  for (const tok of pSet) {
    if (aSet.has(tok)) matchCount += 1;
  }

  const minLen = Math.min(pSet.size, aSet.size);
  if (matchCount < 2 || matchCount !== minLen) {
    return false;
  }

  // All tokens identical in any order (e.g. "Yılmaz Ahmet" <-> "Ahmet Yılmaz")
  if (pSet.size === aSet.size && matchCount === pSet.size) {
    return true;
  }

  // When one side includes a middle name/title, the surname (last token) must match on both sides
  const pLast = personTokens[personTokens.length - 1];
  const aLast = accountTokens[accountTokens.length - 1];
  return pLast === aLast;
};

export interface GoogleIdentityMatchResult {
  matched: boolean;
  matchedBy?: 'displayName' | 'email';
  accountLabel: string;
}

/**
 * Verifies that the signed-in Google account's real name (displayName) — or strict exact full-name
 * email prefix fallback — matches the selected personnel name so no user can impersonate another person.
 */
export const verifyGoogleAccountMatchesPerson = (
  personName: string,
  user: { displayName?: string | null; email?: string | null } | null | undefined
): GoogleIdentityMatchResult => {
  const cleanPerson = (personName || '').trim();
  const displayName = (user?.displayName || '').trim();
  const email = (user?.email || '').trim();
  const accountLabel = displayName || email || 'Google Hesabı';

  if (!cleanPerson || !user) {
    return { matched: false, accountLabel };
  }

  const personTokens = tokenizeFoldedName(cleanPerson);
  if (personTokens.length === 0) {
    return { matched: false, accountLabel };
  }

  // 1. Primary check: Google Account displayName
  if (displayName) {
    const accountTokens = tokenizeFoldedName(displayName);
    if (doTokenListsStrictlyMatch(personTokens, accountTokens)) {
      return { matched: true, matchedBy: 'displayName', accountLabel };
    }
  }

  // 2. Secondary check: Strict exact full-name email local-part match (for accounts without a full displayName)
  if (email && email.includes('@')) {
    const localPart = foldTurkishToAsciiLower(email.split('@')[0] || '');
    const emailTokens = localPart
      .replace(/[^a-z]+/g, ' ')
      .trim()
      .split(/\s+/)
      .filter((t) => t.length >= 2);

    if (doTokenListsStrictlyMatch(personTokens, emailTokens)) {
      return { matched: true, matchedBy: 'email', accountLabel };
    }

    const compactEmail = localPart.replace(/[^a-z]/g, '');
    if (personTokens.length >= 2 && compactEmail.length >= 5) {
      const fullConcat = personTokens.join('');
      const firstLastConcat = `${personTokens[0]}${personTokens[personTokens.length - 1]}`;
      const lastFirstConcat = `${personTokens[personTokens.length - 1]}${personTokens[0]}`;
      if (
        compactEmail === fullConcat ||
        compactEmail === firstLastConcat ||
        compactEmail === lastFirstConcat
      ) {
        return { matched: true, matchedBy: 'email', accountLabel };
      }
    }
  }

  return { matched: false, accountLabel };
};

export interface EffectiveGroupMemberItem {
  name: string;
  isSwappedIn?: boolean;
  replacedName?: string;
  isExtraShift?: boolean;
  isIcap?: boolean;
}

export interface EffectiveGroupMembersResult {
  membersText: string;
  memberItems: EffectiveGroupMemberItem[];
}

/**
 * Verilen tarih ve vardiyada ilgili grubun (veya o vardiyanın) gerçekte nöbette olan personel listesini döner:
 * - Nöbet Değişimi (Becayiş) yapılan personeli yerine geçen kişiyle değiştirir.
 * - O gün İzin / Rapor veya Nöbet Boşa Çıkarma kaydı olan personeli nöbetçi listesinden çıkarır (izinli olduğunda yazmaz).
 * - O gün ilgili vardiyaya Ek Nöbet veya İcap Nöbeti yazılan personeli nöbetçi listesine ekler.
 */
export const getEffectiveGroupMembersForShift = (
  isoDateStr: string,
  groupIdx: number,
  shiftType: 'GUNDUZ' | 'AKSAM' | null,
  settings: AppSettings,
  refHistory: RefRecord[],
  notes: NoteItem[] = [],
  activeProfileName?: string
): EffectiveGroupMembersResult => {
  const rawStr = settings.groupMembers[groupIdx] || '';
  let baseNames = rawStr
    .split(/[,;\n]+/)
    .map((p) => formatTitleCaseTRLocal(p))
    .filter(Boolean);

  if (baseNames.length === 0) {
    const fallbackGroupName = (settings.groupNames[groupIdx] || '').trim();
    const isGenericSlotLabel =
      !fallbackGroupName ||
      /^(\d+\s*\.?\s*(grup|gr|vardiya|ekip|küme|kume|tim|nöbet|nobet|bölük|boluk|posta)|(grup|gr|vardiya|ekip|küme|kume|tim|nöbet|nobet|posta)\s*\d+|[a-zçğıöşü]\s*(grubu|grup|vardiyası|vardiyasi|ekibi)|\d+\s*\.?)$/i.test(
        fallbackGroupName.toLocaleLowerCase('tr-TR').replace(/\s+/g, ' ').trim()
      );
    if (!isGenericSlotLabel) {
      baseNames = [formatTitleCaseTRLocal(fallbackGroupName)];
    }
  }

  let memberItems: EffectiveGroupMemberItem[] = baseNames.map((name) => ({ name }));

  if (!notes || notes.length === 0 || !isoDateStr) {
    return {
      membersText: memberItems.map((m) => m.name).join(', '),
      memberItems,
    };
  }

  const ref = getActiveReferenceForDate(isoDateStr, refHistory);
  const myGroupIdx = ref ? ref.myGroupIdx : 0;
  const myGroupRaw = settings.groupMembers[myGroupIdx] || '';
  const myGroupPeople = myGroupRaw
    .split(/[,;\n]+/)
    .map((p) => formatTitleCaseTRLocal(p))
    .filter(Boolean);

  const cleanProfileName =
    activeProfileName && activeProfileName.trim() !== 'Ana Profilim'
      ? formatTitleCaseTRLocal(activeProfileName)
      : '';

  const defaultMyPerson = cleanProfileName || myGroupPeople[0] || '';

  const applyReplacement = (outgoingName: string, incomingName: string) => {
    const cleanIncoming = formatTitleCaseTRLocal(incomingName);
    const cleanOutgoing = formatTitleCaseTRLocal(outgoingName);
    if (!cleanIncoming) return;

    if (cleanOutgoing) {
      const matchIdx = memberItems.findIndex((m) =>
        isSamePersonNameTR(m.name, cleanOutgoing)
      );
      if (matchIdx > -1) {
        const oldName = memberItems[matchIdx].name;
        memberItems[matchIdx] = {
          name: cleanIncoming,
          isSwappedIn: true,
          replacedName: oldName,
        };
        return;
      }
    }

    if (memberItems.length >= 1) {
      const oldName = memberItems[0].name;
      if (!isSamePersonNameTR(oldName, cleanIncoming)) {
        memberItems[0] = {
          name: cleanIncoming,
          isSwappedIn: true,
          replacedName: cleanOutgoing || oldName,
        };
      }
    } else {
      memberItems.push({
        name: cleanIncoming,
        isSwappedIn: true,
        replacedName: cleanOutgoing || undefined,
      });
    }
  };

  // 1. Apply Nöbet Değişimi (Swaps / Becayiş)
  for (const note of notes) {
    if (note.type !== 'Nöbet Değişimi') continue;

    const noteWithPerson = formatTitleCaseTRLocal(note.swapWithPerson || '');
    const noteMyPerson = formatTitleCaseTRLocal(note.swapMyPerson || defaultMyPerson);
    const notePersonGroupIdx = findWorkerGroupIdxInSettings(noteMyPerson, settings);
    const effectiveNoteOriginGroupIdx =
      notePersonGroupIdx !== null
        ? notePersonGroupIdx
        : typeof note.targetGroupIdx === 'number'
        ? note.targetGroupIdx
        : myGroupIdx;

    // DURUM 1: Devredilen nöbet günü (note.date === isoDateStr)
    if (note.date === isoDateStr) {
      const originNormalDay = querySingleDayForGroup(
        isoDateStr,
        effectiveNoteOriginGroupIdx,
        settings,
        refHistory,
        isSecurityNwhMode(settings) ? notes : []
      );
      const originNormalShift: 'GUNDUZ' | 'AKSAM' | null = originNormalDay.nightShift
        ? 'AKSAM'
        : originNormalDay.dayShift
        ? 'GUNDUZ'
        : null;

      const isOriginGroupOnThisShift =
        groupIdx === effectiveNoteOriginGroupIdx &&
        (shiftType === null || originNormalShift === null || shiftType === originNormalShift);

      const hasMyPersonInThisGroup =
        Boolean(noteMyPerson) &&
        memberItems.some((m) => isSamePersonNameTR(m.name, noteMyPerson));

      if (isOriginGroupOnThisShift || hasMyPersonInThisGroup) {
        if (noteWithPerson) {
          applyReplacement(noteMyPerson, noteWithPerson);
        } else if (noteMyPerson) {
          // Devredilen gün karşılık kişi yazılmamışsa kendi personeli listeden çıkar
          memberItems = memberItems.filter((m) => !isSamePersonNameTR(m.name, noteMyPerson));
        }
      }
    }

    // DURUM 2: Karşılık tutulan hedef nöbet günü (note.swapTargetDate === isoDateStr)
    if (note.swapTargetDate && note.swapTargetDate.trim() === isoDateStr) {
      const partnerGroupIdx = findSwappedPartnerGroupIdx(note, settings, refHistory);
      const shiftMatches =
        shiftType === null ||
        !note.swapShiftType ||
        shiftType === note.swapShiftType ||
        settings.is24HourSystem;

      if (shiftMatches && (partnerGroupIdx === groupIdx || partnerGroupIdx === null)) {
        const hasWithInTarget =
          Boolean(noteWithPerson) &&
          memberItems.some((m) => isSamePersonNameTR(m.name, noteWithPerson));
        const hasMyInTarget =
          Boolean(noteMyPerson) &&
          memberItems.some((m) => isSamePersonNameTR(m.name, noteMyPerson));

        if (hasWithInTarget && noteMyPerson) {
          applyReplacement(noteWithPerson, noteMyPerson);
        } else if (hasMyInTarget && noteWithPerson) {
          applyReplacement(noteMyPerson, noteWithPerson);
        } else if (partnerGroupIdx === groupIdx) {
          if (noteWithPerson && noteMyPerson) {
            applyReplacement(noteWithPerson, noteMyPerson);
          } else if (noteMyPerson && !memberItems.some((m) => isSamePersonNameTR(m.name, noteMyPerson))) {
            memberItems.push({
              name: noteMyPerson,
              isSwappedIn: true,
            });
          } else if (noteWithPerson) {
            applyReplacement('', noteWithPerson);
          }
        }
      }
    }
  }

  // Determine if this group is the active group on duty for `shiftType` on `isoDateStr`
  const thisGroupBaseDay = querySingleDayForGroup(
    isoDateStr,
    groupIdx,
    settings,
    refHistory,
    isSecurityNwhMode(settings) ? notes : []
  );
  const isThisGroupOnRequestedShift =
    shiftType === 'GUNDUZ'
      ? Boolean(thisGroupBaseDay.dayShift)
      : shiftType === 'AKSAM'
      ? Boolean(thisGroupBaseDay.nightShift)
      : Boolean(thisGroupBaseDay.dayShift || thisGroupBaseDay.nightShift);

  // 2. Apply Ek Nöbet & İcap Nöbeti (add person if assigned to this shift on isoDateStr, or remove from their morning shift if moved to evening on same day)
  for (const note of notes) {
    if (note.date !== isoDateStr) continue;
    const person = formatTitleCaseTRLocal(note.swapMyPerson || '');
    if (!person) continue;

    const lower = `${note.type} ${note.desc}`.toLocaleLowerCase('tr-TR');
    const isExtra = note.type === 'Ek Nöbet';
    const isShift24 = note.type === '24 Saat Nöbet';
    const isIcap =
      note.type === 'İcap Nöbeti' || lower.includes('icap') || lower.includes('i̇cap');

    if (!isExtra && !isIcap && !isShift24) continue;

    const noteShiftType: 'GUNDUZ' | 'AKSAM' =
      note.swapShiftType === 'AKSAM' ? 'AKSAM' : 'GUNDUZ';

    // If a member of THIS group was moved to the OTHER shift on the same day (e.g., from Morning to Evening), remove them from the Morning shift list
    if (
      shiftType !== null &&
      !settings.is24HourSystem &&
      noteShiftType !== shiftType &&
      isExtra
    ) {
      memberItems = memberItems.filter((m) => !isSamePersonNameTR(m.name, person));
      continue;
    }

    const matchesShift =
      isShift24 || shiftType === null || settings.is24HourSystem || noteShiftType === shiftType;

    const matchesTargetGroup =
      isThisGroupOnRequestedShift ||
      (typeof note.targetGroupIdx === 'number' && note.targetGroupIdx === groupIdx);

    if (matchesShift && matchesTargetGroup) {
      const alreadyExists = memberItems.some((m) => isSamePersonNameTR(m.name, person));
      if (!alreadyExists) {
        memberItems.push({
          name: person,
          isExtraShift: isExtra || isShift24,
          isIcap,
        });
      }
    }
  }

  // 3. Apply İzin / Rapor & Nöbet Boşa Çıkarma (Exclude anyone who is on leave or removed from duty on isoDateStr!)
  for (const note of notes) {
    if (note.date !== isoDateStr || note.type === 'Nöbet Değişimi') continue;
    const lower = `${note.type} ${note.desc}`.toLocaleLowerCase('tr-TR');
    const isLeave =
      note.type === 'İzin / Rapor' ||
      lower.includes('izin') ||
      lower.includes('rapor') ||
      lower.includes('yıllık') ||
      lower.includes('ücretsiz');
    const isCancelled = note.type === 'Nöbet Boşa Çıkarma';

    if (!isLeave && !isCancelled) continue;

    const person = formatTitleCaseTRLocal(note.swapMyPerson || defaultMyPerson);
    if (person) {
      memberItems = memberItems.filter((m) => !isSamePersonNameTR(m.name, person));
    }
  }

  return {
    membersText: memberItems.map((m) => m.name).join(', '),
    memberItems,
  };
};

export const getEffectiveGroupIdxForDate = (
  isoDateStr: string,
  settings: AppSettings,
  refHistory: RefRecord[],
  notes: NoteItem[] = []
): number => {
  const ref = getActiveReferenceForDate(isoDateStr, refHistory);
  if (!ref) return 0;
  const matchedWorkerGroupIdx = findWorkerGroupIdxInSettings(settings.activeWorkerName, settings);
  const myGroupIdx = matchedWorkerGroupIdx !== null ? matchedWorkerGroupIdx : ref.myGroupIdx;
  const d = createLocalDate(isoDateStr);
  const prevDateISO = toISODate(addDays(d, -1));

  // 1. Nöbet değişimi ile geleceğim hedef gün (swapTargetDate === isoDateStr)
  const takenOver = (notes || []).find(
    (it) =>
      it.type === 'Nöbet Değişimi' &&
      it.swapTargetDate &&
      it.swapTargetDate.trim() === isoDateStr
  );
  if (takenOver) {
    const partnerIdx = findSwappedPartnerGroupIdx(takenOver, settings, refHistory);
    if (partnerIdx !== null) return partnerIdx;
  }

  // 2. Değiştiğim gece nöbetinin ertesi günü (sabah çıkışı)
  const prevTakenNight = (notes || []).find(
    (it) =>
      it.type === 'Nöbet Değişimi' &&
      it.swapTargetDate &&
      it.swapTargetDate.trim() === prevDateISO &&
      it.swapShiftType === 'AKSAM'
  );
  if (prevTakenNight) {
    const partnerIdx = findSwappedPartnerGroupIdx(prevTakenNight, settings, refHistory);
    if (partnerIdx !== null) return partnerIdx;
  }

  // 3. Normalde kendi nöbetim olup devrettiğim gün (date === isoDateStr)
  const givenAway = (notes || []).find(
    (it) =>
      it.type === 'Nöbet Değişimi' &&
      it.date === isoDateStr &&
      it.swapTargetDate &&
      it.swapTargetDate.trim() !== ''
  );
  if (givenAway) {
    const partnerIdx = findSwappedPartnerGroupIdx(givenAway, settings, refHistory);
    if (partnerIdx !== null) return partnerIdx;
  }

  // 4. Normalde kendi gece nöbetim olup devrettiğim günün ertesi sabahı
  const prevGivenAway = (notes || []).find(
    (it) =>
      it.type === 'Nöbet Değişimi' &&
      it.date === prevDateISO &&
      it.swapTargetDate &&
      it.swapTargetDate.trim() !== ''
  );
  if (prevGivenAway) {
    const myPrevNormal = querySingleDayForGroup(prevDateISO, myGroupIdx, settings, refHistory, []);
    if (myPrevNormal.nightShift) {
      const partnerIdx = findSwappedPartnerGroupIdx(prevGivenAway, settings, refHistory);
      if (partnerIdx !== null) return partnerIdx;
    }
  }

  return myGroupIdx;
};

export interface NextShiftSummary {
  isoDate: string;
  shift: ShiftInstance;
  startsInHours: number;
  isCurrentlyActive: boolean;
}

export const findNextShiftForGroup = (
  fromDT: Date,
  groupIdx: number | null | undefined,
  settings: AppSettings,
  refHistory: RefRecord[],
  notes: NoteItem[] = []
): NextShiftSummary | null => {
  if (!refHistory || refHistory.length === 0) return null;

  for (let offset = -1; offset <= 14; offset++) {
    const checkDate = addDays(fromDT, offset);
    const iso = toISODate(checkDate);
    const dayResult = querySingleDayForGroup(iso, groupIdx, settings, refHistory, notes);
    const candidates = [dayResult.dayShift, dayResult.nightShift].filter(
      (s): s is ShiftInstance => s !== null
    );

    for (const sh of candidates) {
      if (fromDT.getTime() >= sh.startDT.getTime() && fromDT.getTime() < sh.endDT.getTime()) {
        return {
          isoDate: iso,
          shift: sh,
          startsInHours: 0,
          isCurrentlyActive: true,
        };
      }
      if (sh.startDT.getTime() > fromDT.getTime()) {
        const diffHours = Math.max(
          0,
          Math.round((sh.startDT.getTime() - fromDT.getTime()) / 3600000)
        );
        return {
          isoDate: iso,
          shift: sh,
          startsInHours: diffHours,
          isCurrentlyActive: false,
        };
      }
    }
  }

  return null;
};

export interface MonthShiftEvent {
  uid: string;
  start: Date;
  end: Date;
  title: string;
  description: string;
}

/**
 * Bir ayın nöbetleri, takvime eklenecek biçimde. groupIdx -1 kişinin kendi nöbetleri, -2 tüm gruplardır.
 * Takvime başka personelin adı yazılmaz (KVKK: amaç için gerekenden fazlası aktarılmaz).
 */
export const collectMonthShiftEvents = (
  year: number,
  month: number,
  groupIdx: number,
  settings: AppSettings,
  refs: RefRecord[],
  notes: NoteItem[]
): MonthShiftEvent[] => {
  const pad = (n: number) => String(n).padStart(2, '0');
  const fmtHM = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  const targetGroups: number[] =
    groupIdx === -2
      ? Array.from({ length: settings.numGroups }, (_, idx) => idx)
      : [groupIdx >= 0 ? groupIdx : -1];
  const daysInMonth = new Date(year, month, 0).getDate();
  const events: MonthShiftEvent[] = [];

  for (let day = 1; day <= daysInMonth; day++) {
    const dateStr = `${year}-${pad(month)}-${pad(day)}`;
    for (const gIdx of targetGroups) {
      const info = querySingleDayForGroup(dateStr, gIdx >= 0 ? gIdx : null, settings, refs, notes);
      if (info.statusText.startsWith('🟪 İzinli')) continue;
      for (const shift of [info.dayShift, info.nightShift]) {
        if (!shift) continue;
        const isDay = shift.shiftType === 'GUNDUZ';
        const name = settings.is24HourSystem ? '24 Saat Nöbeti' : isDay ? 'Gündüz Nöbeti' : 'Gece Nöbeti';
        events.push({
          uid: `vardiya112-${dateStr}-g${shift.groupIdx}-${isDay ? 'D' : 'N'}@vardiya112.app`,
          start: shift.startDT,
          end: shift.endDT,
          title: `${name} (${info.groupName})`,
          description: `Saat: ${fmtHM(shift.startDT)} - ${fmtHM(shift.endDT)} (${shift.durationHours} saat)`,
        });
      }
    }
  }
  return events;
};

export const buildICSContent = (
  year: number,
  month: number,
  groupIdx: number,
  settings: AppSettings,
  refs: RefRecord[],
  notes: NoteItem[],
  reminderMinutes = 60
): string => {
  const pad = (n: number) => String(n).padStart(2, '0');
  const fmtUTC = (d: Date) =>
    `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(
      d.getUTCHours()
    )}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}Z`;
  const escapeICS = (str: string) =>
    str
      .replace(/\\/g, '\\\\')
      .replace(/;/g, '\\;')
      .replace(/,/g, '\\,')
      .replace(/\r?\n/g, '\\n');

  const nowStamp = fmtUTC(new Date());
  const calTitle =
    groupIdx === -2
      ? `112 Tüm Gruplar Nöbet Takvimi (${pad(month)}/${year})`
      : `112 Vardiya Nöbet Takvimi (${pad(month)}/${year})`;
  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//112 Vardiya Sistemi//NONSGML v1.0//TR',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeICS(calTitle)}`,
  ];
  for (const event of collectMonthShiftEvents(year, month, groupIdx, settings, refs, notes)) {
    lines.push(
      'BEGIN:VEVENT',
      `UID:${event.uid}`,
      `DTSTAMP:${nowStamp}`,
      `DTSTART:${fmtUTC(event.start)}`,
      `DTEND:${fmtUTC(event.end)}`,
      `SUMMARY:${escapeICS(event.title)}`,
      `DESCRIPTION:${escapeICS(event.description)}`,
      'STATUS:CONFIRMED',
      'SEQUENCE:0',
      'TRANSP:OPAQUE',
      'BEGIN:VALARM',
      `TRIGGER:-PT${reminderMinutes}M`,
      'ACTION:DISPLAY',
      `DESCRIPTION:${escapeICS(event.title)}`,
      'END:VALARM',
      'END:VEVENT'
    );
  }
  lines.push('END:VCALENDAR');
  return lines.join('\r\n') + '\r\n';
};

export const runBuiltInTests = (): string[] => {
  const logs: string[] = [];
  const assertCond = (cond: boolean, msg: string) => {
    logs.push(cond ? `✅ GEÇTİ: ${msg}` : `❌ HATA: ${msg}`);
  };

  const testSettings: AppSettings = {
    shiftPreset: '112_5G',
    dayStart: '09:00',
    dayEnd: '19:00',
    nightStart: '19:00',
    nightEnd: '09:00',
    shift24Start: '08:00',
    is24HourSystem: false,
    restHours: 48,
    dayRestHours: 48,
    nightRestHours: 48,
    numGroups: 5,
    shiftTransition: 'ALTERNATE',
    groupCycleMode: '112_CLASSIC',
    groupNames: ['1. Grup', '2. Grup', '3. Grup', '4. Grup', '5. Grup'],
    groupMembers: ['', '', '', '', ''],
    theme: 'dark',
  };

  const testRefs: RefRecord[] = [
    { validFrom: '1970-01-01', myGroupIdx: 0, refDate: '2026-03-01', refType: 'GUNDUZ' },
  ];

  const d1 = querySingleDayForGroup('2026-03-01', 0, testSettings, testRefs, []);
  const d2 = querySingleDayForGroup('2026-03-02', 0, testSettings, testRefs, []);
  const d3 = querySingleDayForGroup('2026-03-03', 0, testSettings, testRefs, []);
  const d4 = querySingleDayForGroup('2026-03-04', 0, testSettings, testRefs, []);
  const d5 = querySingleDayForGroup('2026-03-05', 0, testSettings, testRefs, []);
  const d6 = querySingleDayForGroup('2026-03-06', 0, testSettings, testRefs, []);
  const d8 = querySingleDayForGroup('2026-03-08', 0, testSettings, testRefs, []);

  assertCond(
    d1.dayShift !== null &&
      d3.nightShift !== null &&
      d6.dayShift !== null &&
      d8.nightShift !== null,
    'Referans 1. gün gündüz ise 3. gün akşam, 6. gün gündüz, 8. gün akşam çıkmalı.'
  );
  assertCond(d2.isRestAllDay && d5.isRestAllDay, '2. ve 5. gün tam dinlenme çıkmalı.');
  assertCond(
    d4.morningCarryover !== null && d4.dayShift === null && d4.nightShift === null,
    "4. gün sadece 09:00'a kadar nöbet çıkmalı."
  );

  let allDaysValid = true;
  for (let i = 1; i <= 10; i++) {
    const iso = `2026-03-${String(i).padStart(2, '0')}`;
    let dG = 0;
    let nG = 0;
    for (let g = 0; g < 5; g++) {
      const info = querySingleDayForGroup(iso, g, testSettings, testRefs, []);
      if (info.dayShift) dG++;
      if (info.nightShift) nG++;
    }
    if (dG !== 1 || nG !== 1) allDaysValid = false;
  }
  assertCond(allDaysValid, 'Her gün tam olarak 1 gündüz grubu ve 1 akşam grubu bulunmalı.');

  let coverageValid = true;
  const baseT = new Date(2026, 2, 5, 0, 0, 0, 0);
  for (let m = 0; m < 24 * 60; m += 30) {
    const checkDT = addMinutes(baseT, m);
    const onDuty = whoIsOnDutyAt(checkDT, testSettings, testRefs);
    if (onDuty.length !== 1) coverageValid = false;
  }
  assertCond(coverageValid, '24 saatin her anında kesintisiz tam 1 grup nöbette olmalı.');

  assertCond(
    d1.dayShift?.durationHours === 10.0 && d3.nightShift?.durationHours === 14.0,
    'Gündüz nöbeti 10 saat, akşam nöbeti 14 saat sürmeli.'
  );

  // Test: Özel Asimetrik Dinlenme (4 Grup) Vardiya Çeşidi Doğrulaması
  const settingsCustomAsymmetric: AppSettings = {
    ...testSettings,
    shiftPreset: 'CUSTOM',
    dayStart: '08:00',
    dayEnd: '20:00',
    nightStart: '20:00',
    nightEnd: '08:00',
    restHours: 48,
    dayRestHours: 24,
    nightRestHours: 48,
    numGroups: 4,
    groupNames: ['1. Grup', '2. Grup', '3. Grup', '4. Grup'],
  };
  const k1 = querySingleDayForGroup('2026-03-01', 0, settingsCustomAsymmetric, [testRefs[0]], []);
  const k2 = querySingleDayForGroup('2026-03-02', 0, settingsCustomAsymmetric, [testRefs[0]], []);
  const k5 = querySingleDayForGroup('2026-03-05', 0, settingsCustomAsymmetric, [testRefs[0]], []);
  assertCond(
    k1.dayShift !== null && k2.nightShift !== null && k5.dayShift !== null,
    'Özel asimetrik dinlenme (4 Grup) sisteminde 1. gün gündüz, 2. gün gece, 5. gün tekrar gündüz olmalı.'
  );

  // Test: Shift Swap (Becayiş) ve Personel Değişimi
  const swapTestSettings: AppSettings = {
    ...testSettings,
    groupMembers: ['Personel A, Personel B', 'Personel C', 'Personel D, Personel E', 'Personel F', 'Personel G'],
  };
  const swapNotes: NoteItem[] = [
    {
      id: 1,
      date: '2026-03-01',
      type: 'Nöbet Değişimi',
      desc: 'Becayiş testi',
      isNewRef: false,
      swapTargetDate: '2026-03-02',
      swapShiftType: 'AKSAM',
      swapMyPerson: 'Personel A',
      swapWithPerson: 'Personel D',
    },
  ];
  const swappedOutDay = querySingleDayForGroup(
    '2026-03-01',
    0,
    swapTestSettings,
    [testRefs[0]],
    swapNotes
  );
  const swappedInDay = querySingleDayForGroup(
    '2026-03-02',
    0,
    swapTestSettings,
    [testRefs[0]],
    swapNotes
  );
  assertCond(
    swappedOutDay.dayShift === null && swappedInDay.nightShift !== null,
    'Nöbet değişimi (becayiş) yapılan gün izinli görünmeli, hedef günde yeni vardiya oluşmalı.'
  );

  const day1Members = getEffectiveGroupMembersForShift(
    '2026-03-01',
    0,
    'GUNDUZ',
    swapTestSettings,
    [testRefs[0]],
    swapNotes,
    'Personel A'
  );
  assertCond(
    day1Members.membersText.includes('Personel D') &&
      !day1Members.membersText.includes('Personel A'),
    'Becayiş yapılan günde eski personelin yerine nöbet değişimi yapılan kişi görünmeli.'
  );

  // Test: 24-Hour Block Shift Mode (24/72)
  const settings24: AppSettings = {
    ...testSettings,
    is24HourSystem: true,
    restHours: 72,
    shift24Start: '08:00',
    numGroups: 4,
  };
  const d24_1 = querySingleDayForGroup('2026-03-01', 0, settings24, [testRefs[0]], []);
  const d24_2 = querySingleDayForGroup('2026-03-02', 0, settings24, [testRefs[0]], []);
  const d24_5 = querySingleDayForGroup('2026-03-05', 0, settings24, [testRefs[0]], []);
  assertCond(
    (d24_1.dayShift !== null || d24_1.nightShift !== null) &&
      d24_2.dayShift === null &&
      (d24_5.dayShift !== null || d24_5.nightShift !== null),
    '24 saatlik blok sistemde (24/72) 1. gün nöbetten sonra 5. gün tekrar nöbet gelmeli.'
  );

  // Test 7: Revize Güvenlik Nöbet Sistemi (SECURITY_NWH)
  // - 4 kişi: Gece her gün döner; HS/Resmi tatil gündüz geceden çıkıştan 48 saat sonra (d-3 gece grubu); İcapçı d-2 gece grubu
  // - Uzun izin (> 1 gündüz + 1 gece): 3 kişi çalışılır, HS/Resmi tatil gündüz 24 saat sonra (d-2 gece grubu)
  // - Kısa izin (<= 1 gündüz + 1 gece): Sabah ve akşam vardiyasına o günün icapçısı gelir
  // - Aynı tarihlerde ikinci bir kişi izin alamaz
  const securitySettings: AppSettings = {
    ...testSettings,
    is24HourSystem: false,
    dayStart: '09:00',
    dayEnd: '18:00',
    nightStart: '18:00',
    nightEnd: '09:00',
    numGroups: 4,
    groupCycleMode: 'SECURITY_NWH',
    groupNames: ['1. Grup', '2. Grup', '3. Grup', '4. Grup'],
    groupMembers: ['Güvenlik A', 'Güvenlik B', 'Güvenlik C', 'Güvenlik D'],
  };
  // 4-Grup Güvenlik Döngüsü: 1. Grup (0) → 4. Grup (3) → 3. Grup (2) → 2. Grup (1) (1-4-3-2)
  // 2026-10-28 (Çarş): Grup 0 Gece -> 29 Ekim (Resmi Tatil): Grup 3 Gece, Grup 2 Gündüz (d-3=26 Ekim), Grup 1 İcapçı (d-2=27 Ekim)
  // 2026-10-30 (Cuma): Grup 2 Gece -> 2026-10-31 (Cumartesi, HS): Grup 1 Gece, Grup 0 Gündüz (48s sonra), Grup 3 İcapçı
  const secRefs: RefRecord[] = [
    { validFrom: '1970-01-01', myGroupIdx: 0, refDate: '2026-10-28', refType: 'AKSAM' },
  ];
  const wedPlan = resolveSecurityDaySchedule('2026-10-28', secRefs[0], securitySettings, []);
  const oct29Plan = resolveSecurityDaySchedule('2026-10-29', secRefs[0], securitySettings, []);
  const friPlan = resolveSecurityDaySchedule('2026-10-30', secRefs[0], securitySettings, []);
  const satPlan = resolveSecurityDaySchedule('2026-10-31', secRefs[0], securitySettings, []);
  assertCond(
    wedPlan.dayGroupIdx === null &&
      wedPlan.nightGroupIdx === 0 &&
      oct29Plan.dayGroupIdx === 2 &&
      oct29Plan.nightGroupIdx === 3 &&
      oct29Plan.standbyGroupIdx === 1 &&
      friPlan.nightGroupIdx === 2 &&
      satPlan.dayGroupIdx === 0 &&
      satPlan.nightGroupIdx === 1 &&
      satPlan.standbyGroupIdx === 3,
    'Güvenlik 4 kişilik normal düzende döngü 1→4→3→2 olmalı, hafta içi gündüz olmamalı, HS/tatilde 48 saat sonra gündüz ve d-2 icapçı olmalı.'
  );

  // Test 7b: Kısa izin (1 gündüz + 1 gece): Grup 0, 31 Ekim (S) ve 1 Kasım (A) izinli
  // -> 31 Ekim (S) vardiyasına 31 Ekim icapçısı (Grup 3) gelir, 1 Kasım (A) vardiyasına 1 Kasım icapçısı (Grup 2) gelir
  const shortLeaveNotes: NoteItem[] = [
    {
      id: 901,
      date: '2026-10-31',
      type: 'İzin / Rapor',
      desc: 'Yıllık İzin',
      isNewRef: false,
      swapMyPerson: 'Güvenlik A',
      targetGroupIdx: 0,
    },
    {
      id: 902,
      date: '2026-11-01',
      type: 'İzin / Rapor',
      desc: 'Yıllık İzin',
      isNewRef: false,
      swapMyPerson: 'Güvenlik A',
      targetGroupIdx: 0,
    },
  ];
  const shortSat = resolveSecurityDaySchedule('2026-10-31', secRefs[0], securitySettings, shortLeaveNotes);
  const shortSun = resolveSecurityDaySchedule('2026-11-01', secRefs[0], securitySettings, shortLeaveNotes);
  assertCond(
    shortSat.onLeaveKind === 'SHORT' &&
      shortSat.dayGroupIdx === 3 &&
      shortSat.dayCoveredByStandby === true &&
      shortSat.nightGroupIdx === 1 &&
      shortSun.onLeaveKind === 'SHORT' &&
      shortSun.nightGroupIdx === 2 &&
      shortSun.nightCoveredByStandby === true,
    'Güvenlik kısa izinde (1 gündüz + 1 gece) sabah vardiyasına o günün icapçısı, akşam vardiyasına akşam gününün icapçısı gelmeli.'
  );

  // Test 7c: Uzun süreli izin (> 1 gündüz + 1 gece): Grup 3, 2026-11-02 .. 2026-11-11 (10 gün) izinli
  // -> 3 kişi (Grup 0, 2, 1) geceyi 3 günde bir döner; HS (7-8 Kasım) gündüze 24 saat sonra (d-2 gece grubu) gelir
  const longLeaveNotes: NoteItem[] = expandDateRangeISO('2026-11-02', '2026-11-11').map((iso, idx) => ({
    id: 950 + idx,
    date: iso,
    type: 'İzin / Rapor',
    desc: 'Yıllık İzin',
    isNewRef: false,
    swapMyPerson: 'Güvenlik D',
    targetGroupIdx: 3,
  }));
  const llThu = resolveSecurityDaySchedule('2026-11-05', secRefs[0], securitySettings, longLeaveNotes);
  const llFri = resolveSecurityDaySchedule('2026-11-06', secRefs[0], securitySettings, longLeaveNotes);
  const llSat = resolveSecurityDaySchedule('2026-11-07', secRefs[0], securitySettings, longLeaveNotes);
  const llSun = resolveSecurityDaySchedule('2026-11-08', secRefs[0], securitySettings, longLeaveNotes);
  assertCond(
    llSat.mode === 'LONG_LEAVE_3' &&
      llSat.dayGroupIdx === llThu.nightGroupIdx &&
      llSun.dayGroupIdx === llFri.nightGroupIdx &&
      llSat.nightGroupIdx !== 3 &&
      llSun.nightGroupIdx !== 3 &&
      llSat.dayGroupIdx !== llSat.nightGroupIdx,
    'Güvenlik uzun süreli izinde 3 kişi çalışılırken hafta sonu/resmi tatil gündüzüne 24 saat sonra (d-2 gece grubu) gelinmeli.'
  );

  // Test 7d: Eşzamanlı izin engeli (Bir kişi izinliyken ikinci kişi izin alamaz)
  const conflictOther = findSecurityConcurrentLeaveConflict(
    ['2026-11-05', '2026-11-06'],
    'Güvenlik A',
    longLeaveNotes,
    securitySettings
  );
  const conflictSame = findSecurityConcurrentLeaveConflict(
    ['2026-11-05', '2026-11-06'],
    'Güvenlik D',
    longLeaveNotes,
    securitySettings
  );
  assertCond(
    conflictOther !== null &&
      conflictOther.conflictPerson === 'Güvenlik D' &&
      conflictSame === null,
    'Güvenlik sisteminde bir kişi izinliyken ikinci bir kişinin aynı tarihlerde izin alması engellenmeli.'
  );

  // Test 7e: Aralık 2026 Resmi Güvenlik Çizelgesi Referans Doğrulaması
  // Satır sırası: G0=Güvenlik 1, G1=Güvenlik 2, G2=Güvenlik 3, G3=Güvenlik 4; döngü 1-4-3-2 ([0, 3, 2, 1]); 30-31 Aralık G0 Y.İZİN
  const dec2026Settings: AppSettings = {
    ...securitySettings,
    groupMembers: ['Güvenlik 1', 'Güvenlik 2', 'Güvenlik 3', 'Güvenlik 4'],
  };
  const dec2026Ref: RefRecord = {
    validFrom: '1970-01-01',
    myGroupIdx: 1, // 5 Aralık G1 (2. Grup) Gece
    refDate: '2026-12-05',
    refType: 'AKSAM',
  };
  const dec2026Notes: NoteItem[] = [
    {
      id: 981,
      date: '2026-12-30',
      type: 'İzin / Rapor',
      desc: 'Yıllık İzin',
      isNewRef: false,
      swapMyPerson: 'Güvenlik 1',
      targetGroupIdx: 0,
    },
    {
      id: 982,
      date: '2026-12-31',
      type: 'İzin / Rapor',
      desc: 'Yıllık İzin',
      isNewRef: false,
      swapMyPerson: 'Güvenlik 1',
      targetGroupIdx: 0,
    },
  ];
  const d12 = resolveSecurityDaySchedule('2026-12-12', dec2026Ref, dec2026Settings, dec2026Notes);
  const d13 = resolveSecurityDaySchedule('2026-12-13', dec2026Ref, dec2026Settings, dec2026Notes);
  const d19 = resolveSecurityDaySchedule('2026-12-19', dec2026Ref, dec2026Settings, dec2026Notes);
  const d20 = resolveSecurityDaySchedule('2026-12-20', dec2026Ref, dec2026Settings, dec2026Notes);
  const d26 = resolveSecurityDaySchedule('2026-12-26', dec2026Ref, dec2026Settings, dec2026Notes);
  const d27 = resolveSecurityDaySchedule('2026-12-27', dec2026Ref, dec2026Settings, dec2026Notes);
  const d30 = resolveSecurityDaySchedule('2026-12-30', dec2026Ref, dec2026Settings, dec2026Notes);
  const d31 = resolveSecurityDaySchedule('2026-12-31', dec2026Ref, dec2026Settings, dec2026Notes);
  assertCond(
    d12.dayGroupIdx === 1 && d12.nightGroupIdx === 2 && d12.standbyGroupIdx === 0 &&
      d13.dayGroupIdx === 0 && d13.nightGroupIdx === 1 && d13.standbyGroupIdx === 3 &&
      d19.dayGroupIdx === 2 && d19.nightGroupIdx === 3 && d19.standbyGroupIdx === 1 &&
      d20.dayGroupIdx === 1 && d20.nightGroupIdx === 2 && d20.standbyGroupIdx === 0 &&
      d26.dayGroupIdx === 3 && d26.nightGroupIdx === 0 && d26.standbyGroupIdx === 2 &&
      d27.dayGroupIdx === 2 && d27.nightGroupIdx === 3 && d27.standbyGroupIdx === 1 &&
      d30.nightGroupIdx === 2 && d30.nightCoveredByStandby === true && d30.standbyGroupIdx === 1 &&
      d31.nightGroupIdx === 3 && d31.standbyGroupIdx === 2,
    'Aralık 2026 referans çizelgesinde tüm hafta sonu S/A nöbetleri, turuncu icapçılar ve 30-31 Aralık izin sonrası icapçı görevlendirmesi birebir eşleşmeli.'
  );

  // Test 7f: Kasım 2026 Resmi Güvenlik Çizelgesi Referans Doğrulaması (1–30 Kasım Tam Ay)
  // Satır sırası: G0=Güvenlik 1, G1=Güvenlik 2, G2=Güvenlik 3, G3=Güvenlik 4;
  // İzinler: 1-24 Kasım G3 Y.İZİN, 28-29 Kasım G2 Y.İZİN, 29-30 Kasım G0 Y.İZİN; 1 Kasım G1 Gece
  const nov2026Ref: RefRecord = {
    validFrom: '1970-01-01',
    myGroupIdx: 1,
    refDate: '2026-11-01',
    refType: 'AKSAM',
  };
  const nov2026Notes: NoteItem[] = [
    ...expandDateRangeISO('2026-11-01', '2026-11-24').map((iso, idx) => ({
      id: 990 + idx,
      date: iso,
      type: 'İzin / Rapor' as const,
      desc: 'Yıllık İzin',
      isNewRef: false,
      swapMyPerson: 'Güvenlik 4',
      targetGroupIdx: 3,
    })),
    ...expandDateRangeISO('2026-11-28', '2026-11-29').map((iso, idx) => ({
      id: 1020 + idx,
      date: iso,
      type: 'İzin / Rapor' as const,
      desc: 'Yıllık İzin',
      isNewRef: false,
      swapMyPerson: 'Güvenlik 3',
      targetGroupIdx: 2,
    })),
    ...expandDateRangeISO('2026-11-29', '2026-11-30').map((iso, idx) => ({
      id: 1030 + idx,
      date: iso,
      type: 'İzin / Rapor' as const,
      desc: 'Yıllık İzin',
      isNewRef: false,
      swapMyPerson: 'Güvenlik 1',
      targetGroupIdx: 0,
    })),
  ];
  const novPlans = Array.from({ length: 30 }, (_, idx) =>
    resolveSecurityDaySchedule(
      `2026-11-${String(idx + 1).padStart(2, '0')}`,
      nov2026Ref,
      dec2026Settings,
      nov2026Notes
    )
  );
  const novNightsOk = novPlans
    .slice(0, 24)
    .every((p, idx) => p.nightGroupIdx === [1, 0, 2][idx % 3] && p.mode === 'LONG_LEAVE_3');
  const novWeekendsOk =
    novPlans[0].dayGroupIdx === 0 &&
    novPlans[0].standbyGroupIdx === null &&
    novPlans[6].dayGroupIdx === 0 &&
    novPlans[6].standbyGroupIdx === null &&
    novPlans[7].dayGroupIdx === 2 &&
    novPlans[7].standbyGroupIdx === null &&
    novPlans[13].dayGroupIdx === 2 &&
    novPlans[13].standbyGroupIdx === null &&
    novPlans[14].dayGroupIdx === 1 &&
    novPlans[14].standbyGroupIdx === null &&
    novPlans[20].dayGroupIdx === 1 &&
    novPlans[20].standbyGroupIdx === null &&
    novPlans[21].dayGroupIdx === 0 &&
    novPlans[21].standbyGroupIdx === null;
  const novMondaysNoStandby = [1, 8, 15, 22].every((idx) => novPlans[idx].standbyGroupIdx === null);
  const novMidweekStandbyOk = [
    [2, 1], // 3 Kasım -> G1
    [3, 0], // 4 Kasım -> G0
    [4, 2], // 5 Kasım -> G2
    [5, 1], // 6 Kasım -> G1
    [10, 2], // 11 Kasım -> G2
    [11, 1], // 12 Kasım -> G1
    [12, 0], // 13 Kasım -> G0
    [16, 2], // 17 Kasım -> G2
    [17, 1], // 18 Kasım -> G1
    [18, 0], // 19 Kasım -> G0
    [19, 2], // 20 Kasım -> G2
  ].every(([idx, expectedStandby]) => novPlans[idx].standbyGroupIdx === expectedStandby);
  const novReturnAndEndMonthOk =
    novPlans[24].mode === 'NORMAL_4' &&
    novPlans[24].nightGroupIdx === 3 &&
    novPlans[24].standbyGroupIdx === 0 &&
    novPlans[25].nightGroupIdx === 0 &&
    novPlans[25].standbyGroupIdx === 2 &&
    novPlans[26].nightGroupIdx === 1 &&
    novPlans[26].standbyGroupIdx === 3 &&
    novPlans[27].shift24GroupIdx === 3 && // 28 Kasım Cumartesi: G3 24
    novPlans[27].standbyGroupIdx === null &&
    novPlans[28].shift24GroupIdx === 1 && // 29 Kasım Pazar: G1 24
    novPlans[28].standbyGroupIdx === null &&
    novPlans[29].nightGroupIdx === 2 && // 30 Kasım Pazartesi: G2 A
    novPlans[29].standbyGroupIdx === null;
  assertCond(
    novNightsOk && novWeekendsOk && novMondaysNoStandby && novMidweekStandbyOk && novReturnAndEndMonthOk,
    'Kasım 2026 referans çizelgesinde 3 kişilik uzun izin geceleri, 24 saat sonrası HS gündüzleri, Pazartesi dinlenme geçişi, Salı-Cuma d-2 icapçıları ve 25-30 Kasım izinden dönüş & 24s nöbet geçişi birebir eşleşmeli.'
  );

  // Test 17: Güvenlik 1-4-3-2 döngüsü + hafta sonu GUNDUZ referansı tüm personel grupları için aynı takvimi üretmeli
  const secWeekendRef: RefRecord = {
    validFrom: '2020-01-01',
    myGroupIdx: 1, // 2. Grup (G1) 12 Aralık 2026 Cumartesi S (Gündüz)
    refDate: '2026-12-12',
    refType: 'GUNDUZ',
  };
  const baseSatPlan = resolveSecurityDaySchedule('2026-12-12', secWeekendRef, dec2026Settings, []);
  const secOrder4 = getSecurityCycleOrder(4);
  const refOrderPos = secOrder4.indexOf(secWeekendRef.myGroupIdx);
  const allGroupsAligned = [0, 1, 2, 3].every((myG) => {
    const myOrderPos = secOrder4.indexOf(myG);
    const offset = (((myOrderPos - refOrderPos) % 4) + 4) % 4;
    const shifted = advanceSecuritySlot(secWeekendRef.refDate, secWeekendRef.refType, offset, 4);
    const shiftedRef: RefRecord = {
      validFrom: '2020-01-01',
      myGroupIdx: myG,
      refDate: shifted.date,
      refType: shifted.type,
    };
    const pSat = resolveSecurityDaySchedule('2026-12-12', shiftedRef, dec2026Settings, []);
    const pSun = resolveSecurityDaySchedule('2026-12-13', shiftedRef, dec2026Settings, []);
    const baseSun = resolveSecurityDaySchedule('2026-12-13', secWeekendRef, dec2026Settings, []);
    return (
      pSat.dayGroupIdx === baseSatPlan.dayGroupIdx &&
      pSat.nightGroupIdx === baseSatPlan.nightGroupIdx &&
      pSun.dayGroupIdx === baseSun.dayGroupIdx &&
      pSun.nightGroupIdx === baseSun.nightGroupIdx
    );
  });
  const dec13Plan = resolveSecurityDaySchedule('2026-12-13', secWeekendRef, dec2026Settings, []);
  const dec14Plan = resolveSecurityDaySchedule('2026-12-14', secWeekendRef, dec2026Settings, []);
  const dec15Plan = resolveSecurityDaySchedule('2026-12-15', secWeekendRef, dec2026Settings, []);
  assertCond(
    baseSatPlan.dayGroupIdx === 1 &&
      baseSatPlan.nightGroupIdx === 2 &&
      dec13Plan.nightGroupIdx === 1 &&
      dec14Plan.nightGroupIdx === 0 &&
      dec15Plan.nightGroupIdx === 3 &&
      allGroupsAligned,
    'Güvenlik modunda gece sırası 1-4-3-2 olmalı ve hafta sonu S referansı tüm gruplarda aynı nöbet sırasını korumalı.'
  );

  return logs;
};

export const countInclusiveDays = (startISO: string, endISO?: string): number => {
  if (!startISO) return 1;
  const targetEnd = endISO && endISO.trim() ? endISO.trim() : startISO;
  const [sy, sm, sd] = startISO.split('-').map((n) => parseInt(n, 10));
  const [ey, em, ed] = targetEnd.split('-').map((n) => parseInt(n, 10));
  if (!sy || !sm || !sd || !ey || !em || !ed) return 1;
  const s = new Date(sy, sm - 1, sd, 12, 0, 0, 0);
  const e = new Date(ey, em - 1, ed, 12, 0, 0, 0);
  const diff = Math.round((e.getTime() - s.getTime()) / 86400000);
  return diff >= 0 ? diff + 1 : 1;
};

export interface GroupedNoteRecord<T> {
  key: string;
  startDate: string;
  endDate: string;
  dayCount: number;
  type: string;
  personName: string;
  groupIdx?: number;
  swapWithPerson?: string;
  swapTargetDate?: string;
  swapShiftType?: 'GUNDUZ' | 'AKSAM';
  desc: string;
  items: T[];
}

/**
 * Birden fazla gün ardarda izin, rapor, icap, nöbet boşa çıkarma veya aynı türden kayıt alan
 * bir personel için her günün kaydını tek tek listelemek yerine ardışık günleri birleştirerek
 * "Başlangıç Tarihi – Bitiş Tarihi (X Gün)" şeklinde tek bir aralık kaydı olarak gruplar.
 */
export function groupConsecutiveRecords<
  T extends {
    date: string;
    type: string;
    desc?: string;
    personName?: string;
    swapMyPerson?: string;
    groupIdx?: number;
    targetGroupIdx?: number;
    swapWithPerson?: string;
    swapTargetDate?: string;
    swapShiftType?: 'GUNDUZ' | 'AKSAM';
  }
>(records: T[]): GroupedNoteRecord<T>[] {
  if (!records || records.length === 0) return [];

  // Sort ascending by person, type, and date so consecutive days sit adjacent
  const sorted = [...records].sort((a, b) => {
    const pA = (a.personName || a.swapMyPerson || '').trim().toLocaleLowerCase('tr-TR');
    const pB = (b.personName || b.swapMyPerson || '').trim().toLocaleLowerCase('tr-TR');
    if (pA !== pB) return pA.localeCompare(pB, 'tr-TR');
    if (a.type !== b.type) return a.type.localeCompare(b.type, 'tr-TR');
    return a.date.localeCompare(b.date);
  });

  const groups: GroupedNoteRecord<T>[] = [];

  for (const item of sorted) {
    const person = (item.personName || item.swapMyPerson || '').trim();
    const desc = (item.desc || '').trim();
    const gIdx =
      typeof item.groupIdx === 'number'
        ? item.groupIdx
        : typeof item.targetGroupIdx === 'number'
        ? item.targetGroupIdx
        : undefined;
    const isSwappable = item.type === 'Nöbet Değişimi';

    const lastGroup = groups.length > 0 ? groups[groups.length - 1] : null;
    let canMerge = false;

    if (
      lastGroup &&
      !isSwappable &&
      lastGroup.type === item.type &&
      isSamePersonNameTR(lastGroup.personName || 'Kişisel', person || 'Kişisel') &&
      (lastGroup.desc || '').toLocaleLowerCase('tr-TR') === desc.toLocaleLowerCase('tr-TR') &&
      (lastGroup.swapShiftType || 'GUNDUZ') === (item.swapShiftType || 'GUNDUZ')
    ) {
      if (item.date === lastGroup.endDate) {
        canMerge = true;
      } else {
        const nextDayAfterLast = toISODate(addDays(createLocalDate(lastGroup.endDate), 1));
        if (item.date === nextDayAfterLast) {
          canMerge = true;
        }
      }
    }

    if (canMerge && lastGroup) {
      if (item.date > lastGroup.endDate) {
        lastGroup.endDate = item.date;
        lastGroup.dayCount = countInclusiveDays(lastGroup.startDate, lastGroup.endDate);
      }
      lastGroup.items.push(item);
    } else {
      groups.push({
        key: `${person || 'local'}_${item.type}_${item.date}_${groups.length}`,
        startDate: item.date,
        endDate: item.date,
        dayCount: 1,
        type: item.type,
        personName: person,
        groupIdx: gIdx,
        swapWithPerson: item.swapWithPerson,
        swapTargetDate: item.swapTargetDate,
        swapShiftType: item.swapShiftType,
        desc,
        items: [item],
      });
    }
  }

  return groups.sort((a, b) => b.startDate.localeCompare(a.startDate));
}

