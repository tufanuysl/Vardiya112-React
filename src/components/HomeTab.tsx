import React, { useState, useMemo, useEffect, useCallback, useRef } from 'react';
import { AppSettings, InstitutionUnitDoc, NoteItem, RefRecord } from '../types';
import {
  parseHM,
  querySingleDayForGroup,
  getEffectiveGroupIdxForDate,
  getEffectiveGroupMembersForShift,
  getShiftDurations,
  whoIsOnDutyAt,
  toISODate,
  createLocalDate,
  addDays,
  addMinutes,
  trDateFormatter,
  isSecurityNwhMode,
  isTechnicalTeamMode,
  isSamePersonNameTR,
  getDayShifts,
} from '../shiftEngine';
import { Real3DEarth } from './Real3DEarth';
import { CalendarTab } from './CalendarTab';
import { AdminSection } from './BureauAdminModal';
import { getThemePreset } from '../themes';
import {
  DEFAULT_WEATHER_CITY,
  LiveWeatherInfo,
  fetchLiveWeatherForCity,
  getProvinceByName,
  loadCachedWeather,
} from '../utils/weather';
import {
  applyUnitDocToLocalState,
  convertCloudNotesToLocalNotes,
  getInstitutionMeta,
  isKutahyaSecurityGuardName,
  isLeakedSecurityRosterOnNonSecurityUnit,
  resolveSlotPersonnelList,
  subscribeToUnitRosterNotes,
} from '../services/institutionUnitService';

const formatCompactPersonCardName = (
  fullName: string
): { primary: string; secondary?: string } => {
  const clean = (fullName || '').trim().replace(/\s+/g, ' ');
  if (!clean) return { primary: '—' };
  const parts = clean.split(' ');
  if (parts.length === 1) {
    return { primary: parts[0] };
  }
  return {
    primary: parts.slice(0, -1).join(' '),
    secondary: parts[parts.length - 1],
  };
};

const TR_SHORT_DAYS = ['Paz', 'Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt'];

function getTurkishLocativeSuffix(num: number): string {
  const n = Math.abs(Math.floor(num));
  const last = n % 10;
  if (last === 0) {
    if (n === 40) return "'ta";
    if (n === 20 || n === 50) return "'de";
    return "'da";
  }
  switch (last) {
    case 1:
    case 2:
    case 7:
    case 8:
      return "'de";
    case 3:
    case 4:
    case 5:
      return "'te";
    default:
      return "'da";
  }
}

function formatTRClockPhrase(dt: Date): string {
  const hh = dt.getHours();
  const mm = dt.getMinutes();
  const period =
    hh >= 5 && hh < 12
      ? 'sabah'
      : hh >= 12 && hh < 17
      ? 'öğleden sonra'
      : hh >= 17 && hh < 22
      ? 'akşam'
      : 'gece';
  const timePart =
    mm === 0 ? `${hh}` : `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
  const suffix = getTurkishLocativeSuffix(mm === 0 ? hh : mm);
  return `${period} ${timePart}${suffix}`;
}

interface HomeTabProps {
  settings: AppSettings;
  refHistory: RefRecord[];
  notes: NoteItem[];
  allNotes?: NoteItem[];
  isAdminBureauMode?: boolean;
  allUnits?: InstitutionUnitDoc[];
  activeUnit?: InstitutionUnitDoc | null;
  onSelectUnit?: (unit: InstitutionUnitDoc) => void;
  pendingLeaveRequestsCount?: number;
  activeProfileName?: string;
  dutyQueryDate: string;
  dutyQueryTime: string;
  isLiveDutyMode: boolean;
  onDutyDateChange: (date: string) => void;
  onDutyTimeChange: (time: string) => void;
  onResetLive: () => void;
  singleQueryDate: string;
  onSingleDateChange: (date: string) => void;
  onOpenQuickNote: (date: string) => void;
  onOpenSettings: () => void;
  onOpenBureauModal?: (section?: AdminSection) => void;
  onOpenAnnouncementModal?: () => void;
  calendarYear?: number;
  calendarMonth?: number;
  calendarGroupIdx?: number;
  onMonthChange?: (year: number, month: number) => void;
  onGroupChange?: (idx: number) => void;
  onOpenRosterTable?: () => void;
  isActive?: boolean;
}

export const HomeTab: React.FC<HomeTabProps> = ({
  settings,
  refHistory,
  notes,
  allNotes,
  isAdminBureauMode = false,
  allUnits,
  activeUnit,
  onSelectUnit,
  pendingLeaveRequestsCount = 0,
  activeProfileName,
  dutyQueryTime,
  isLiveDutyMode,
  onDutyDateChange,
  onDutyTimeChange,
  onResetLive,
  singleQueryDate,
  onSingleDateChange,
  onOpenQuickNote,
  onOpenSettings,
  onOpenBureauModal,
  onOpenAnnouncementModal,
  calendarYear,
  calendarMonth,
  calendarGroupIdx = -2,
  onMonthChange,
  onGroupChange,
  onOpenRosterTable,
  isActive = true,
}) => {
  const [selectedGroupIdx, setSelectedGroupIdx] = useState<number | null>(null);

  const selectedCityName = getProvinceByName(
    settings.weatherCity || activeUnit?.city || DEFAULT_WEATHER_CITY
  ).name;
  const [weather, setWeather] = useState<LiveWeatherInfo | null>(() =>
    loadCachedWeather(selectedCityName)
  );
  const [weatherLoading, setWeatherLoading] = useState<boolean>(false);

  const refreshWeather = useCallback(
    async (city: string, force = false) => {
      setWeatherLoading(true);
      const fresh = await fetchLiveWeatherForCity(city, force);
      if (fresh) {
        setWeather(fresh);
      }
      setWeatherLoading(false);
    },
    []
  );

  useEffect(() => {
    const cached = loadCachedWeather(selectedCityName);
    setWeather(cached);
    void refreshWeather(selectedCityName, false);

    const intervalId = window.setInterval(() => {
      if (!document.hidden) {
        void refreshWeather(selectedCityName, false);
      }
    }, 15 * 60 * 1000);

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        const latest = loadCachedWeather(selectedCityName);
        if (!latest || Date.now() - latest.updatedAt > 10 * 60 * 1000) {
          void refreshWeather(selectedCityName, false);
        }
      }
    };
    const handleOnline = () => {
      void refreshWeather(selectedCityName, true);
    };

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('online', handleOnline);

    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('online', handleOnline);
    };
  }, [selectedCityName, refreshWeather]);

  const themePreset = getThemePreset(settings.theme);
  const isLight = themePreset.isLight;
  const isConfigured = refHistory && refHistory.length > 0;

  const liveTodayISO = toISODate(new Date());
  const effectiveQueryDate = isAdminBureauMode ? singleQueryDate : liveTodayISO;

  const [h, m] = parseHM(dutyQueryTime);
  const queryD = useMemo(() => {
    try {
      return createLocalDate(effectiveQueryDate);
    } catch {
      return new Date();
    }
  }, [effectiveQueryDate]);

  const queryDT = useMemo(() => {
    const d = new Date(queryD);
    d.setHours(h, m, 0, 0);
    return d;
  }, [queryD, h, m]);

  const todayDisplayText = useMemo(() => {
    const trMonths = [
      'Ocak',
      'Şubat',
      'Mart',
      'Nisan',
      'Mayıs',
      'Haziran',
      'Temmuz',
      'Ağustos',
      'Eylül',
      'Ekim',
      'Kasım',
      'Aralık',
    ];
    const trDays = [
      'Pazar',
      'Pazartesi',
      'Salı',
      'Çarşamba',
      'Perşembe',
      'Cuma',
      'Cumartesi',
    ];
    return `${queryD.getDate()} ${trMonths[queryD.getMonth()]} ${queryD.getFullYear()} · ${trDays[queryD.getDay()]}`;
  }, [queryD]);

  // Active shift at queryDT (with fallback to singleQueryDate's scheduled shift when weekday daytime in SECURITY_NWH has only an evening shift)
  const currentShifts = useMemo(
    () => whoIsOnDutyAt(queryDT, settings, refHistory, allNotes || notes),
    [queryDT, settings, refHistory, allNotes, notes]
  );
  const dayShiftsOnQueryDate = useMemo(
    () => getDayShifts(queryD, settings, refHistory, allNotes || notes),
    [queryD, settings, refHistory, allNotes, notes]
  );
  const [dayStartH] = parseHM(settings.dayStart);
  const [nightStartH] = parseHM(settings.nightStart);
  const isNightHour = h >= nightStartH || h < dayStartH;
  const isSecurityActiveUnit =
    isSecurityNwhMode(settings) || activeUnit?.institutionType === 'GUVENLIK';
  const isTeknikActiveUnit =
    activeUnit?.institutionType === 'TEKNIK' ||
    /teknik|bilişim|bilisim|sistem|bakım|bakim/i.test(
      `${activeUnit?.name || ''} ${activeUnit?.unitCode || ''} ${activeUnit?.institutionType || ''}`
    );
  const currentSh =
    currentShifts[0] ||
    (isSecurityActiveUnit || isTeknikActiveUnit
      ? null
      : isNightHour
      ? dayShiftsOnQueryDate.nightShift || dayShiftsOnQueryDate.dayShift
      : dayShiftsOnQueryDate.dayShift || dayShiftsOnQueryDate.nightShift) ||
    null;
  const curIsNight = currentSh ? currentSh.shiftType === 'AKSAM' : isNightHour;

  // Progress & remaining time of active shift
  const { progressFrac, remainText } = useMemo(() => {
    if (!currentSh) {
      return { progressFrac: 0, remainText: '' };
    }
    const totalMs = Math.max(1, currentSh.endDT.getTime() - currentSh.startDT.getTime());
    const elMs = queryDT.getTime() - currentSh.startDT.getTime();
    const frac = Math.min(1, Math.max(0, elMs / totalMs));
    const remMin = Math.max(0, Math.floor((currentSh.endDT.getTime() - queryDT.getTime()) / 60000));
    const remH = Math.floor(remMin / 60);
    const remM = remMin % 60;
    return {
      progressFrac: frac,
      remainText: `${remH} sa ${remM} dk kaldı`,
    };
  }, [currentSh, queryDT]);

  // Effective group index on effectiveQueryDate (moves to the swapped partner's group on swap days)
  const effectiveMyGroupIdx = useMemo(
    () => getEffectiveGroupIdxForDate(effectiveQueryDate, settings, refHistory, notes),
    [effectiveQueryDate, settings, refHistory, notes]
  );

  const securityAwareNotes = useMemo(
    () => (isSecurityNwhMode(settings) ? allNotes || notes : notes),
    [settings, allNotes, notes]
  );

  // User's own personal status for the bottom summary card (always shows only the user's own status)
  const myInfo = useMemo(
    () => querySingleDayForGroup(effectiveQueryDate, null, settings, refHistory, securityAwareNotes),
    [effectiveQueryDate, settings, refHistory, securityAwareNotes]
  );

  const isOnLeaveToday = myInfo.statusText.startsWith('🟪 İzinli');
  const isIcapToday = myInfo.statusText.startsWith('🟨 İcap Nöbeti');

  const myActiveShift = useMemo(() => {
    if (!isConfigured || isOnLeaveToday) return null;
    const nowMs = queryDT.getTime();
    const candidates = [myInfo.morningCarryover, myInfo.dayShift, myInfo.nightShift];
    return (
      candidates.find(
        (sh) => sh && nowMs >= sh.startDT.getTime() && nowMs < sh.endDT.getTime()
      ) || null
    );
  }, [isConfigured, isOnLeaveToday, queryDT, myInfo]);

  // Natural Turkish guidance for the bottom card (when current shift ends or when next shift starts)
  const nextShiftText = useMemo(() => {
    if (!isConfigured) return 'Kurulum bekleniyor';
    if (myActiveShift) {
      const endPhrase = formatTRClockPhrase(myActiveShift.endDT);
      const capitalized =
        endPhrase.charAt(0).toLocaleUpperCase('tr-TR') + endPhrase.slice(1);
      return `${capitalized} nöbetten çıkıyorsun`;
    }
    const nowMs = queryDT.getTime();
    for (let offset = 0; offset <= 14; offset++) {
      const info =
        offset === 0
          ? myInfo
          : querySingleDayForGroup(
              toISODate(addDays(queryD, offset)),
              null,
              settings,
              refHistory,
              securityAwareNotes
            );
      if (info.statusText.startsWith('🟪 İzinli')) continue;
      const candidates = [info.dayShift, info.nightShift].filter(
        (sh): sh is NonNullable<typeof sh> => Boolean(sh)
      );
      const upcoming = candidates.find((sh) => sh.startDT.getTime() > nowMs);
      if (upcoming) {
        const dayLbl =
          offset === 0 ? 'Bugün' : offset === 1 ? 'Yarın' : `${offset} gün sonra`;
        const clockPhrase = formatTRClockPhrase(upcoming.startDT);
        const shiftTypePhrase = settings.is24HourSystem
          ? '24 saat nöbetine'
          : upcoming.shiftType === 'AKSAM'
          ? 'gece nöbetine'
          : 'gündüz nöbetine';
        return `${dayLbl} ${clockPhrase} ${shiftTypePhrase} gideceksin`;
      }
    }
    return 'Yakın zamanda planlı nöbetin yok';
  }, [isConfigured, myActiveShift, queryDT, queryD, myInfo, settings, refHistory, securityAwareNotes]);

  // 7-day weekly strip starting from today for the user's own schedule
  const myWeekStrip = useMemo(() => {
    if (!isConfigured) return [];
    // Şerit her zaman pazartesiden pazara sabit; sorgulanan gün (bugün) içinde vurgulanır.
    const weekStart = addDays(queryD, -((queryD.getDay() + 6) % 7));
    const queryISO = toISODate(queryD);
    return Array.from({ length: 7 }, (_, offset) => {
      const d = addDays(weekStart, offset);
      const iso = toISODate(d);
      const isQueryDay = iso === queryISO;
      const info = isQueryDay
        ? myInfo
        : querySingleDayForGroup(iso, null, settings, refHistory, securityAwareNotes);

      let code: 'G' | 'A' | '24' | 'İ' | 'İz' = 'İ';
      let label = 'İstirahat';
      let colorVar = 'var(--week-rest)';

      if (info.statusText.startsWith('🟪 İzinli')) {
        // İzin günü önceden "İstirahat" görünüyordu; artık izin olarak ayrı renkte gösterilir.
        const isReport = info.statusText.toLocaleLowerCase('tr-TR').includes('rapor');
        code = 'İz';
        label = isReport ? 'Raporlu' : 'İzinli';
        colorVar = 'var(--week-leave, #C084FC)';
      } else {
        if (info.dayShift && settings.is24HourSystem) {
          code = '24';
          label = '24 Saat Nöbeti';
          colorVar = 'var(--week-24)';
        } else if (info.dayShift) {
          code = 'G';
          label = 'Gündüz Nöbeti';
          colorVar = 'var(--week-day)';
        } else if (info.nightShift) {
          code = 'A';
          label = 'Akşam Nöbeti';
          colorVar = 'var(--week-night)';
        }
      }

      return {
        iso,
        dayShort: TR_SHORT_DAYS[d.getDay()],
        dayNum: d.getDate(),
        isToday: isQueryDay,
        code,
        label,
        colorVar,
      };
    });
  }, [isConfigured, queryD, myInfo, settings, refHistory, securityAwareNotes]);

  // User's primary status text for the bottom split card (natural second-person Turkish)
  const { bigStatus, accentBarColor, statusIcon } = useMemo(() => {
    if (!isConfigured) {
      return {
        bigStatus: 'Kurulum bekleniyor',
        accentBarColor: 'bg-rose-500',
        statusIcon: '⚙️',
      };
    }
    if (isOnLeaveToday) {
      const isReport = myInfo.statusText.toLocaleLowerCase('tr-TR').includes('rapor');
      return {
        bigStatus: isReport ? 'Raporlusun' : 'İzinlisin',
        accentBarColor: 'bg-purple-500',
        statusIcon: '🟪',
      };
    }
    if (isIcapToday) {
      return {
        bigStatus: 'İcap nöbetindesin',
        accentBarColor: 'bg-yellow-400',
        statusIcon: '🟨',
      };
    }
    if (myActiveShift) {
      if (settings.is24HourSystem) {
        return {
          bigStatus: '24 saat nöbetindesin',
          accentBarColor: 'bg-amber-500',
          statusIcon: '⏰',
        };
      }
      if (myActiveShift.shiftType === 'AKSAM') {
        return {
          bigStatus: 'Akşam nöbetindesin',
          accentBarColor: 'bg-rose-500',
          statusIcon: '🌙',
        };
      }
      return {
        bigStatus: 'Gündüz nöbetindesin',
        accentBarColor: 'bg-amber-500',
        statusIcon: '☀️',
      };
    }
    return {
      bigStatus: 'İstirahattesin',
      accentBarColor: 'bg-slate-500',
      statusIcon: '🛋️',
    };
  }, [isConfigured, isOnLeaveToday, isIcapToday, myInfo.statusText, myActiveShift, settings.is24HourSystem]);

  const activeGroupMemberDetails = useMemo(() => {
    if (!currentSh) {
      return { membersText: '', memberItems: [] };
    }
    const shiftStartISO = toISODate(currentSh.startDT);
    return getEffectiveGroupMembersForShift(
      shiftStartISO,
      currentSh.groupIdx,
      currentSh.shiftType,
      settings,
      refHistory,
      allNotes || notes,
      activeProfileName
    );
  }, [currentSh, settings, refHistory, allNotes, notes, activeProfileName]);

  const activeGroupMembers = activeGroupMemberDetails.membersText;
  const activeGroupMemberItems = activeGroupMemberDetails.memberItems;

  // Locate other institutions in the same province (Teknik, Güvenlik, 112 Çağrı, etc.) for the globe & admin summary
  const citySupportUnits = useMemo(() => {
    const units = allUnits || [];
    const sameCityUnits = units.filter((u) =>
      isSamePersonNameTR(u.city || 'Kütahya', selectedCityName)
    );

    const matchTeknik = (u: InstitutionUnitDoc) =>
      u.institutionType === 'TEKNIK' ||
      /teknik|bilişim|bilisim|sistem|bakım|bakim/i.test(
        `${u.name || ''} ${u.unitCode || ''} ${u.institutionType || ''}`
      );

    const matchGuvenlik = (u: InstitutionUnitDoc) =>
      u.institutionType === 'GUVENLIK' ||
      u.groupCycleMode === 'SECURITY_NWH' ||
      /güvenlik|guvenlik|koruma/i.test(
        `${u.name || ''} ${u.unitCode || ''} ${u.institutionType || ''}`
      );

    const matchCagri = (u: InstitutionUnitDoc) =>
      u.institutionType === 'CAGRI_ALICI' ||
      /çağrı|cagri|ckm/i.test(`${u.name || ''} ${u.unitCode || ''}`);

    const teknikUnit = sameCityUnits.find(matchTeknik) || units.find(matchTeknik) || null;
    const guvenlikUnit = sameCityUnits.find(matchGuvenlik) || units.find(matchGuvenlik) || null;
    const cagriUnit = sameCityUnits.find(matchCagri) || null;

    // Collect all other institutions in the same province (excluding activeUnit)
    const otherSameCityMap = new Map<string, InstitutionUnitDoc>();
    const pushOtherUnit = (u: InstitutionUnitDoc | null) => {
      if (!u || u.id === activeUnit?.id) return;
      if (!otherSameCityMap.has(u.id)) {
        otherSameCityMap.set(u.id, u);
      }
    };

    pushOtherUnit(teknikUnit);
    pushOtherUnit(guvenlikUnit);
    pushOtherUnit(cagriUnit);
    for (const u of sameCityUnits) {
      if (otherSameCityMap.size >= 4) break;
      pushOtherUnit(u);
    }

    return {
      teknikUnit,
      guvenlikUnit,
      cagriUnit,
      otherUnits: Array.from(otherSameCityMap.values()),
    };
  }, [allUnits, selectedCityName, activeUnit?.id]);

  const [otherUnitsCloudNotes, setOtherUnitsCloudNotes] = useState<Record<string, NoteItem[]>>({});

  const otherUnitIdsKey = useMemo(
    () => citySupportUnits.otherUnits.map((u) => u.id).join('|'),
    [citySupportUnits.otherUnits]
  );

  useEffect(() => {
    const unitsToWatch = citySupportUnits.otherUnits;
    if (unitsToWatch.length === 0) {
      setOtherUnitsCloudNotes({});
      return;
    }

    const unsubs: Array<() => void> = [];
    for (const targetUnit of unitsToWatch) {
      const isSecurityUnit =
        targetUnit.institutionType === 'GUVENLIK' ||
        targetUnit.groupCycleMode === 'SECURITY_NWH' ||
        /güvenlik|guvenlik|koruma/i.test(`${targetUnit.name || ''} ${targetUnit.unitCode || ''}`);
      const validMembers: string[] = [];
      for (let g = 0; g < targetUnit.numGroups; g++) {
        validMembers.push(
          ...resolveSlotPersonnelList(targetUnit.groupNames[g], targetUnit.groupMembers[g])
        );
      }

      const unsub = subscribeToUnitRosterNotes(targetUnit.id, (rawNotes) => {
        const filtered = isSecurityUnit
          ? rawNotes
          : rawNotes.filter(
              (cn) =>
                !isKutahyaSecurityGuardName(cn.personName) ||
                validMembers.some((m) => isSamePersonNameTR(m, cn.personName))
            );
        setOtherUnitsCloudNotes((prev) => ({
          ...prev,
          [targetUnit.id]: convertCloudNotesToLocalNotes(filtered),
        }));
      });
      unsubs.push(unsub);
    }

    return () => {
      unsubs.forEach((fn) => fn());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [otherUnitIdsKey]);

  const resolveSupportUnitDutyNames = useCallback(
    (
      rawUnit: InstitutionUnitDoc | null,
      externalNotes: NoteItem[],
      includeTodayScheduledFallback = false
    ): string => {
      if (!rawUnit) return '';
      let unitDoc = rawUnit;
      if (isLeakedSecurityRosterOnNonSecurityUnit(unitDoc)) {
        const cleanedMembers = unitDoc.groupMembers.map((raw) =>
          (raw || '')
            .split(/[,;\n]+/)
            .map((s) => s.trim())
            .filter((s) => Boolean(s) && !isKutahyaSecurityGuardName(s))
            .join(', ')
        );
        const cleanedGroupNames = unitDoc.groupNames.map((gName, idx) =>
          isKutahyaSecurityGuardName(gName) ? `${idx + 1}. Grup` : gName
        );
        unitDoc = {
          ...unitDoc,
          groupCycleMode:
            unitDoc.groupCycleMode === 'SECURITY_NWH'
              ? unitDoc.institutionType === 'TEKNIK'
                ? 'TECHNICAL_5_2'
                : '112_CLASSIC'
              : unitDoc.groupCycleMode,
          groupNames: cleanedGroupNames,
          groupMembers: cleanedMembers,
        };
      }

      const allMembers: string[] = [];
      for (let g = 0; g < unitDoc.numGroups; g++) {
        allMembers.push(...resolveSlotPersonnelList(unitDoc.groupNames[g], unitDoc.groupMembers[g]));
      }
      if (allMembers.length === 0) return '';

      const { nextSettings: uSettings, nextRefs: uRefs } = applyUnitDocToLocalState(
        unitDoc,
        settings,
        [],
        unitDoc.refGroupIdx,
        ''
      );
      const unitNotes =
        unitDoc.id === activeUnit?.id ? allNotes || notes : externalNotes;
      const secNotes =
        isSecurityNwhMode(uSettings) || isTechnicalTeamMode(uSettings) ? unitNotes : [];
      const [uDayHours, uNightHours] = getShiftDurations(uSettings);

      const liveNames: string[] = [];
      const pushUniqueName = (rawName: string) => {
        const clean = rawName.trim();
        if (!clean) return;
        if (liveNames.some((existing) => isSamePersonNameTR(existing, clean))) return;
        liveNames.push(clean);
      };

      // 1. Strictly resolve currently active scheduled shifts at queryDT (including overnight carryover)
      const liveUnitShifts = whoIsOnDutyAt(queryDT, uSettings, uRefs, secNotes);
      for (const liveSh of liveUnitShifts) {
        const liveRes = getEffectiveGroupMembersForShift(
          toISODate(liveSh.startDT),
          liveSh.groupIdx,
          uSettings.is24HourSystem ? 'GUNDUZ' : liveSh.shiftType,
          uSettings,
          uRefs,
          unitNotes
        );
        for (const item of liveRes.memberItems) {
          pushUniqueName(item.name);
        }
      }

      // 2. Also include explicit manual duty notes (24 Saat / Ek Nöbet / İcap) whose exact time window contains queryDT
      const queryTodayISO = toISODate(queryDT);
      const queryYesterdayISO = toISODate(addDays(queryDT, -1));
      const queryMs = queryDT.getTime();

      const isPersonOffOnDate = (personName: string, dateISO: string): boolean =>
        unitNotes.some((n) => {
          if (n.date !== dateISO || n.type === 'Nöbet Değişimi') return false;
          const lower = `${n.type} ${n.desc}`.toLocaleLowerCase('tr-TR');
          const isOff =
            n.type === 'İzin / Rapor' ||
            n.type === 'Nöbet Boşa Çıkarma' ||
            lower.includes('izin') ||
            lower.includes('rapor') ||
            lower.includes('yıllık') ||
            lower.includes('ücretsiz');
          if (!isOff || !n.swapMyPerson) return false;
          return isSamePersonNameTR(n.swapMyPerson, personName);
        });

      for (const n of unitNotes) {
        if (!n.swapMyPerson) continue;
        if (n.date !== queryTodayISO && n.date !== queryYesterdayISO) continue;
        if (n.type !== '24 Saat Nöbet' && n.type !== 'Ek Nöbet' && n.type !== 'İcap Nöbeti') {
          continue;
        }

        let startDT: Date;
        let durHours: number;
        if (n.type === '24 Saat Nöbet' || uSettings.is24HourSystem) {
          startDT = createLocalDate(
            n.date,
            uSettings.is24HourSystem
              ? uSettings.shift24Start || uSettings.dayStart || '09:00'
              : uSettings.dayStart || '09:00'
          );
          durHours = 24;
        } else {
          const isNightNote = n.swapShiftType === 'AKSAM';
          startDT = createLocalDate(
            n.date,
            isNightNote ? uSettings.nightStart || '19:00' : uSettings.dayStart || '09:00'
          );
          durHours = isNightNote ? uNightHours : uDayHours;
        }

        const endDT = addMinutes(startDT, Math.round(Math.max(1, durHours) * 60));
        if (queryMs >= startDT.getTime() && queryMs < endDT.getTime()) {
          const person = n.swapMyPerson.trim();
          if (person && !isPersonOffOnDate(person, n.date)) {
            pushUniqueName(person);
          }
        }
      }

      // 3. When requested for other same-city institutions on the globe, fall back to today's scheduled shifts
      if (includeTodayScheduledFallback && liveNames.length === 0) {
        const dayShifts = getDayShifts(queryD, uSettings, uRefs, secNotes);
        const scheduledCandidates = [dayShifts.dayShift, dayShifts.nightShift].filter(
          (sh): sh is NonNullable<typeof sh> => Boolean(sh)
        );
        for (const sh of scheduledCandidates) {
          const res = getEffectiveGroupMembersForShift(
            toISODate(sh.startDT),
            sh.groupIdx,
            uSettings.is24HourSystem ? 'GUNDUZ' : sh.shiftType,
            uSettings,
            uRefs,
            unitNotes
          );
          for (const item of res.memberItems) {
            pushUniqueName(item.name);
          }
        }
        for (const n of unitNotes) {
          if (!n.swapMyPerson || n.date !== queryTodayISO) continue;
          if (n.type !== '24 Saat Nöbet' && n.type !== 'Ek Nöbet' && n.type !== 'İcap Nöbeti') {
            continue;
          }
          const person = n.swapMyPerson.trim();
          if (person && !isPersonOffOnDate(person, n.date)) {
            pushUniqueName(person);
          }
        }
      }

      return liveNames.join(', ');
    },
    [settings, activeUnit?.id, allNotes, notes, queryDT, queryD]
  );

  const teknikOnDutyText = useMemo(
    () =>
      resolveSupportUnitDutyNames(
        citySupportUnits.teknikUnit,
        citySupportUnits.teknikUnit
          ? otherUnitsCloudNotes[citySupportUnits.teknikUnit.id] || []
          : [],
        false
      ),
    [resolveSupportUnitDutyNames, citySupportUnits.teknikUnit, otherUnitsCloudNotes]
  );

  const guvenlikOnDutyText = useMemo(
    () =>
      resolveSupportUnitDutyNames(
        citySupportUnits.guvenlikUnit,
        citySupportUnits.guvenlikUnit
          ? otherUnitsCloudNotes[citySupportUnits.guvenlikUnit.id] || []
          : [],
        false
      ),
    [resolveSupportUnitDutyNames, citySupportUnits.guvenlikUnit, otherUnitsCloudNotes]
  );

  const isCurrentUnitTeknik =
    activeUnit?.institutionType === 'TEKNIK' ||
    isTechnicalTeamMode(settings) ||
    (Boolean(activeUnit?.id) && activeUnit?.id === citySupportUnits.teknikUnit?.id);
  const isCurrentUnitGuvenlik =
    activeUnit?.institutionType === 'GUVENLIK' ||
    isSecurityNwhMode(settings) ||
    (Boolean(activeUnit?.id) && activeUnit?.id === citySupportUnits.guvenlikUnit?.id);

  const isPersonBasedUnit = useMemo(() => {
    if (isCurrentUnitTeknik || isCurrentUnitGuvenlik) {
      return true;
    }
    const slotCounts: number[] = [];
    for (let g = 0; g < settings.numGroups; g++) {
      const slotMembers = resolveSlotPersonnelList(
        settings.groupNames[g],
        settings.groupMembers[g]
      );
      if (slotMembers.length > 0) {
        slotCounts.push(slotMembers.length);
      }
    }
    return slotCounts.length > 0 && slotCounts.every((c) => c === 1);
  }, [isCurrentUnitTeknik, isCurrentUnitGuvenlik, settings]);

  const globeOtherUnitDutyRows = useMemo(() => {
    const rows: Array<{ id: string; label: string; text: string }> = [];
    const seenLabels = new Set<string>();

    for (const unit of citySupportUnits.otherUnits) {
      if (unit.id === activeUnit?.id) continue;
      const isUnitTeknik =
        unit.institutionType === 'TEKNIK' ||
        /teknik|bilişim|bilisim|sistem|bakım|bakim/i.test(
          `${unit.name || ''} ${unit.unitCode || ''} ${unit.institutionType || ''}`
        );
      const isUnitGuvenlik =
        unit.institutionType === 'GUVENLIK' ||
        unit.groupCycleMode === 'SECURITY_NWH' ||
        /güvenlik|guvenlik|koruma/i.test(`${unit.name || ''} ${unit.unitCode || ''}`);
      const isUnitCagri =
        unit.institutionType === 'CAGRI_ALICI' ||
        /çağrı|cagri|ckm/i.test(`${unit.name || ''} ${unit.unitCode || ''}`);

      if (isCurrentUnitTeknik && isUnitTeknik) continue;
      if (isCurrentUnitGuvenlik && isUnitGuvenlik) continue;

      const label = isUnitTeknik
        ? 'Teknik'
        : isUnitGuvenlik
        ? 'Güvenlik'
        : isUnitCagri
        ? '112 Çağrı'
        : getInstitutionMeta(unit.institutionType).shortLabel || unit.name;

      if (seenLabels.has(label)) continue;

      const dutyNames = resolveSupportUnitDutyNames(
        unit,
        otherUnitsCloudNotes[unit.id] || [],
        true
      );
      if (!dutyNames) continue;

      seenLabels.add(label);
      rows.push({ id: unit.id, label, text: dutyNames });
    }

    return rows;
  }, [
    citySupportUnits.otherUnits,
    activeUnit?.id,
    isCurrentUnitTeknik,
    isCurrentUnitGuvenlik,
    resolveSupportUnitDutyNames,
    otherUnitsCloudNotes,
  ]);

  const activePersonBasedOnDutyText = useMemo(() => {
    if (!isConfigured || !isPersonBasedUnit) return '';
    const liveNames: string[] = [];
    const pushUnique = (raw: string) => {
      const clean = raw.trim();
      if (!clean) return;
      if (liveNames.some((existing) => isSamePersonNameTR(existing, clean))) return;
      liveNames.push(clean);
    };

    if (currentShifts.length > 0) {
      for (const sh of currentShifts) {
        const res = getEffectiveGroupMembersForShift(
          toISODate(sh.startDT),
          sh.groupIdx,
          settings.is24HourSystem ? 'GUNDUZ' : sh.shiftType,
          settings,
          refHistory,
          allNotes || notes,
          activeProfileName
        );
        for (const item of res.memberItems) {
          pushUnique(item.name);
        }
      }
    } else if (currentSh) {
      for (const item of activeGroupMemberItems) {
        pushUnique(item.name);
      }
    }

    if (liveNames.length === 0 && activeUnit) {
      const fallback = resolveSupportUnitDutyNames(activeUnit, allNotes || notes, false);
      if (fallback) {
        fallback.split(/[,;\n]+/).forEach(pushUnique);
      }
    }

    return liveNames.join(', ');
  }, [
    isConfigured,
    isPersonBasedUnit,
    currentShifts,
    currentSh,
    activeGroupMemberItems,
    settings,
    refHistory,
    allNotes,
    notes,
    activeProfileName,
    activeUnit,
    resolveSupportUnitDutyNames,
  ]);

  const hasLivePrimaryDuty = !isConfigured
    ? false
    : isPersonBasedUnit
    ? Boolean(activePersonBasedOnDutyText.trim())
    : Boolean(currentSh && (currentShifts.length > 0 || activeGroupMembers.trim()));

  const shiftLabel = !isConfigured
    ? 'Hazır'
    : hasLivePrimaryDuty
    ? settings.is24HourSystem
      ? '24 Saat Nöbeti'
      : curIsNight
      ? 'Akşam Nöbeti'
      : 'Gündüz Nöbeti'
    : '';

  const isTodaySelected = isAdminBureauMode ? singleQueryDate === liveTodayISO : true;

  const groupStatusList = useMemo(
    () =>
      Array.from({ length: settings.numGroups }, (_, i) =>
        querySingleDayForGroup(
          effectiveQueryDate,
          i,
          settings,
          refHistory,
          isSecurityNwhMode(settings) || isTechnicalTeamMode(settings) ? allNotes || notes : []
        )
      ),
    [effectiveQueryDate, settings, refHistory, allNotes, notes]
  );

  // Nöbet değişim geçişi: ilk açılışta oynamaz. Bir grubun durumu değişince (ör. 09:00 / 19:00 devri)
  // simge ve durum yazısı yeni anahtarla yeniden oluşur ve kısa bir canlanmayla gelir.
  const prevGroupStatusRef = useRef<Record<number, string>>({});
  const animatedGroupStatusRef = useRef<Set<string>>(new Set());
  const getShiftChangeAnimClass = (groupIdx: number, status: string) => {
    const prev = prevGroupStatusRef.current[groupIdx];
    if (prev !== undefined && prev !== status) {
      animatedGroupStatusRef.current.add(`${groupIdx}|${status}`);
    }
    prevGroupStatusRef.current[groupIdx] = status;
    return animatedGroupStatusRef.current.has(`${groupIdx}|${status}`) ? 'tile-status-in' : '';
  };

  // Siren ışığıyla yenileme: sayfanın en üstündeyken aşağı çekilince nöbet bilgisi ve hava durumu yenilenir.
  const PULL_TRIGGER_PX = 64;
  const pullStartYRef = useRef<number | null>(null);
  const [pullDistance, setPullDistance] = useState(0);
  const [isSirenRefreshing, setIsSirenRefreshing] = useState(false);
  const sirenTimerRef = useRef<number | null>(null);
  useEffect(
    () => () => {
      if (sirenTimerRef.current) window.clearTimeout(sirenTimerRef.current);
    },
    []
  );
  const handlePullStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (isAdminBureauMode || isSirenRefreshing) return;
    const t = e.touches[0];
    pullStartYRef.current = e.currentTarget.scrollTop <= 0 && t ? t.clientY : null;
  };
  const handlePullMove = (e: React.TouchEvent<HTMLDivElement>) => {
    const start = pullStartYRef.current;
    const t = e.touches[0];
    if (start === null || !t) return;
    const dy = t.clientY - start;
    // 4 px adımlarla güncellenir; her parmak hareketinde sayfa yeniden çizilmesin
    const next = dy > 0 ? Math.round(Math.min(110, dy * 0.5) / 4) * 4 : 0;
    setPullDistance((prev) => (prev === next ? prev : next));
  };
  const handlePullEnd = () => {
    const reached = pullDistance >= PULL_TRIGGER_PX;
    pullStartYRef.current = null;
    setPullDistance(0);
    if (!reached) return;
    setIsSirenRefreshing(true);
    onResetLive();
    void refreshWeather(selectedCityName, true);
    if (sirenTimerRef.current) window.clearTimeout(sirenTimerRef.current);
    sirenTimerRef.current = window.setTimeout(() => setIsSirenRefreshing(false), 1400);
  };

  const pctNum = Math.round(Math.min(100, Math.max(0, progressFrac * 100)));

  if (isAdminBureauMode) {
    return (
      <div className="h-full max-h-full w-full flex flex-col items-center justify-start gap-2.5 pt-3 sm:pt-4 pb-2 px-2.5 overflow-y-auto overflow-x-hidden">
        {/* 1. TOP ADMIN HEADER: Framed Miniature 3D Rotating Earth on Left + Flush-Aligned Horizontal Bar Column on Right */}
        <div className="w-full max-w-[400px] flex items-stretch gap-2 shrink-0">
          {/* Top-Left Framed 112 Acil Çağrı Merkezi & Selected Province Badge Card (No 3D Earth in Admin Mode) */}
          <div
            className={`w-[98px] sm:w-[104px] rounded-2xl border p-2 shrink-0 flex flex-col items-center justify-center relative overflow-hidden shadow-xs ${
              isLight
                ? 'bg-white/95 border-slate-200/90'
                : 'bg-[#101521]/95 border-slate-800/90'
            }`}
          >
            {/* Top Province Pill */}
            <div className="relative z-10 mb-1 px-2.5 py-0.5 rounded-full bg-gradient-to-b from-[#ef4444] to-[#dc2626] border border-rose-300/80 shadow-[0_2px_6px_rgba(220,38,38,0.45)] max-w-[88px] flex items-center justify-center">
              <span className="font-display text-[8.5px] sm:text-[9px] font-black tracking-wider text-white uppercase leading-none truncate">
                {selectedCityName.toLocaleUpperCase('tr-TR')}
              </span>
            </div>

            {/* Official 112 Acil Çağrı Badge Image */}
            <img
              src="/assets/official-112-badge.png"
              alt={`${selectedCityName} 112 Acil Çağrı Merkezi`}
              draggable={false}
              className="w-[70px] h-[70px] sm:w-[74px] sm:h-[74px] object-contain rounded-[13px] shadow-[0_4px_14px_rgba(220,38,38,0.32)] select-none"
            />
          </div>

          {/* Right: Horizontally Aligned Bar-Form Info Container (flex-1 min-w-0, stretched to match Earth card height) */}
          <div className="flex-1 min-w-0 flex flex-col justify-between gap-1.5">
            {/* Live Shift Status Card */}
            <div
              className={`relative flex-1 w-full min-w-0 rounded-2xl border px-3 py-2 flex flex-col justify-between gap-1.5 overflow-hidden transition shadow-xs ${
                isLight
                  ? 'bg-white/95 border-slate-200/90'
                  : 'bg-[#101521]/95 border-slate-800/90'
              }`}
            >
              {/* Bottom Progress Line Bar */}
              <div
                className={`absolute inset-x-0 bottom-0 h-[3px] pointer-events-none ${
                  isLight ? 'bg-slate-200/85' : 'bg-white/10'
                }`}
              >
                <div
                  className="h-full transition-all duration-500 ease-out"
                  style={{
                    width: `${pctNum}%`,
                    backgroundColor: themePreset.accentHex,
                  }}
                />
              </div>

              {/* Upper Horizontal Line: Active Group + Shift Badge + Remaining Time (%) */}
              <div
                className={`relative z-10 flex items-center justify-between gap-1.5 min-w-0 pb-1 border-b ${
                  isLight ? 'border-slate-200/70' : 'border-slate-800/80'
                }`}
              >
                <div className="flex items-center gap-1.5 min-w-0 flex-1 overflow-hidden">
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: themePreset.accentHex }}
                    aria-hidden="true"
                  />
                  <span
                    className={`font-display text-[13.5px] sm:text-[14.5px] font-black tracking-tight leading-none truncate min-w-0 ${
                      isLight ? 'text-slate-900' : 'text-white'
                    }`}
                    title={isConfigured && currentSh ? currentSh.groupName : '112'}
                  >
                    {isConfigured && currentSh ? currentSh.groupName : isConfigured ? '--' : '112'}
                  </span>
                  <button
                    type="button"
                    onClick={() => onOpenBureauModal?.('shift_ref')}
                    title="Vardiya Saatleri ve Referans Ayarlarını Aç"
                    className={`px-1.5 py-0.5 rounded-md text-[9px] font-extrabold leading-none truncate shrink-0 border transition cursor-pointer ${
                      curIsNight
                        ? isLight
                          ? 'bg-indigo-100/90 hover:bg-indigo-200 border-indigo-300 text-indigo-800'
                          : 'bg-indigo-950/80 hover:bg-indigo-900 border-indigo-400/40 text-indigo-200'
                        : isLight
                        ? 'bg-amber-100/90 hover:bg-amber-200 border-amber-300 text-amber-900'
                        : 'bg-amber-950/80 hover:bg-amber-900 border-amber-400/40 text-amber-200'
                    }`}
                  >
                    {settings.is24HourSystem ? '⏰ 24 Saat' : curIsNight ? '🌙 Gece' : '☀️ Gündüz'}
                  </button>
                </div>

                {remainText ? (
                  <div
                    className={`px-1.5 py-0.5 rounded-md text-[9px] font-extrabold tabular-nums whitespace-nowrap shrink-0 ${
                      isLight
                        ? 'bg-slate-100/90 text-slate-700'
                        : 'bg-slate-900/75 text-slate-200'
                    }`}
                  >
                    <span className="text-[var(--highlight-text,var(--accent))]">%{pctNum}</span>
                    <span className="mx-0.5 opacity-60" aria-hidden="true">•</span>
                    <span>{remainText}</span>
                  </div>
                ) : null}
              </div>

              {/* Lower Section: Complete On-Duty Personnel List */}
              <div className="relative z-10 flex flex-col gap-1 min-w-0">
                <div className="flex flex-wrap items-center gap-1 min-w-0">
                  {isConfigured && activeGroupMemberItems.length > 0 ? (
                    activeGroupMemberItems.map((item, idx) => {
                      const isActiveUnitTeknik =
                        activeUnit?.institutionType === 'TEKNIK' ||
                        activeUnit?.id === citySupportUnits.teknikUnit?.id;
                      return (
                        <span
                          key={`${item.name}-${idx}`}
                          className={`px-1.5 py-0.5 rounded-md text-[9.5px] font-bold leading-tight break-words inline-flex items-center gap-0.5 border ${
                            item.isSwappedIn
                              ? isLight
                                ? 'bg-emerald-50/95 text-emerald-800 border-emerald-300'
                                : 'bg-emerald-950/75 text-emerald-200 border-emerald-500/40'
                              : item.isExtraShift || item.isIcap
                              ? isLight
                                ? 'bg-amber-50/95 text-amber-900 border-amber-300'
                                : 'bg-amber-950/75 text-amber-200 border-amber-500/40'
                              : isLight
                              ? 'bg-slate-100/95 text-slate-800 border-slate-200/90'
                              : 'bg-slate-900/80 text-slate-100 border-slate-700/70'
                          }`}
                        >
                          {item.isSwappedIn && <span className="text-[8.5px]">🔄</span>}
                          {item.isExtraShift && <span className="text-[8.5px]">➕</span>}
                          {item.isIcap && <span className="text-[8.5px]">🟨</span>}
                          <span>
                            {isActiveUnitTeknik ? `Teknik: ${item.name}` : item.name}
                          </span>
                        </span>
                      );
                    })
                  ) : (
                    <span
                      className={`text-[10px] font-semibold leading-tight ${
                        isLight ? 'text-slate-600' : 'text-slate-300'
                      }`}
                    >
                      {isConfigured
                        ? 'Bu vardiyada aktif nöbetçi personel bulunmuyor'
                        : 'Kurum vardiya kurulumu bekleniyor'}
                    </span>
                  )}
                </div>

                {((teknikOnDutyText && activeUnit?.id !== citySupportUnits.teknikUnit?.id) ||
                  (guvenlikOnDutyText && activeUnit?.id !== citySupportUnits.guvenlikUnit?.id)) && (
                  <div
                    className={`flex flex-wrap items-center gap-x-2 gap-y-0.5 pt-0.5 border-t text-[9.5px] font-semibold leading-tight ${
                      isLight
                        ? 'border-slate-200/70 text-slate-600'
                        : 'border-slate-800/80 text-slate-300'
                    }`}
                  >
                    {teknikOnDutyText && activeUnit?.id !== citySupportUnits.teknikUnit?.id && (
                      <span>
                        <span className="opacity-80">Teknik:</span>{' '}
                        <span className={isLight ? 'text-slate-900 font-bold' : 'text-white font-bold'}>
                          {teknikOnDutyText}
                        </span>
                      </span>
                    )}
                    {teknikOnDutyText &&
                      activeUnit?.id !== citySupportUnits.teknikUnit?.id &&
                      guvenlikOnDutyText &&
                      activeUnit?.id !== citySupportUnits.guvenlikUnit?.id && (
                        <span className="opacity-40">•</span>
                      )}
                    {guvenlikOnDutyText && activeUnit?.id !== citySupportUnits.guvenlikUnit?.id && (
                      <span>
                        <span className="opacity-80">Güvenlik:</span>{' '}
                        <span className={isLight ? 'text-slate-900 font-bold' : 'text-white font-bold'}>
                          {guvenlikOnDutyText}
                        </span>
                      </span>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* 2. EMBEDDED CALENDAR + 5 GROUP CARDS + MONTHLY ROSTER TABLE BUTTON + ADMIN PANEL, ANNOUNCEMENT & SETTINGS BUTTONS */}
        {typeof calendarYear === 'number' &&
          typeof calendarMonth === 'number' &&
          onMonthChange &&
          onGroupChange &&
          onOpenRosterTable && (
            <div className="w-full flex flex-col items-center shrink-0">
              <CalendarTab
                settings={settings}
                refHistory={refHistory}
                notes={notes}
                allNotes={allNotes}
                isAdminBureauMode={true}
                allUnits={allUnits}
                activeUnit={activeUnit}
                onSelectUnit={onSelectUnit}
                embeddedInAdminHome={true}
                pendingLeaveRequestsCount={pendingLeaveRequestsCount}
                calendarYear={calendarYear}
                calendarMonth={calendarMonth}
                calendarGroupIdx={calendarGroupIdx}
                onMonthChange={onMonthChange}
                onGroupChange={onGroupChange}
                onDayClick={onOpenQuickNote}
                singleQueryDate={singleQueryDate}
                dutyQueryTime={dutyQueryTime}
                isLiveDutyMode={isLiveDutyMode}
                onSingleDateChange={onSingleDateChange}
                onDutyDateChange={onDutyDateChange}
                onDutyTimeChange={onDutyTimeChange}
                onResetLive={onResetLive}
                onOpenRosterTable={onOpenRosterTable}
                onOpenBureauModal={onOpenBureauModal}
                onOpenAnnouncementModal={onOpenAnnouncementModal}
                onOpenSettings={onOpenSettings}
              />
            </div>
          )}
      </div>
    );
  }

  const globeGroupName = !isConfigured
    ? '112'
    : isPersonBasedUnit
    ? ''
    : !hasLivePrimaryDuty || !currentSh
    ? ''
    : currentSh.groupName;

  const globePrimaryMembers = !isConfigured
    ? ''
    : isPersonBasedUnit
    ? activePersonBasedOnDutyText
    : hasLivePrimaryDuty
    ? activeGroupMembers
    : '';

  const groupGridCols = isPersonBasedUnit
    ? settings.numGroups <= 4
      ? Math.max(1, settings.numGroups)
      : settings.numGroups === 5
      ? 5
      : settings.numGroups === 6
      ? 3
      : 4
    : Math.min(5, Math.max(1, settings.numGroups));

  return (
    <div
      data-home-scroll="true"
      onTouchStart={handlePullStart}
      onTouchMove={handlePullMove}
      onTouchEnd={handlePullEnd}
      onTouchCancel={handlePullEnd}
      className="relative isolate h-full max-h-full w-full flex flex-col items-center justify-center gap-2.5 pt-0 pb-1 px-0 overflow-y-auto overflow-x-hidden"
    >
      {/* Gece-gündüz devri: zemin, nöbet gündüzden geceye (veya tersine) geçerken yavaşça renk değiştirir */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10">
        <div
          className="absolute inset-0 transition-opacity duration-[1800ms] ease-in-out bg-[radial-gradient(120%_70%_at_50%_0%,rgba(99,102,241,0.22),transparent_70%)]"
          style={{ opacity: curIsNight ? 1 : 0 }}
        />
        <div
          className="absolute inset-0 transition-opacity duration-[1800ms] ease-in-out bg-[radial-gradient(120%_70%_at_50%_0%,rgba(245,158,11,0.18),transparent_70%)]"
          style={{ opacity: curIsNight ? 0 : 1 }}
        />
      </div>

      {/* Siren ışığıyla yenileme: çekerken ışık belirir, bırakınca kırmızıdan maviye süzülür */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute top-0 inset-x-0 z-50 h-1.5 siren-bar ${
          isSirenRefreshing ? 'siren-sweep' : ''
        }`}
        style={{
          opacity: isSirenRefreshing ? undefined : Math.min(1, pullDistance / PULL_TRIGGER_PX),
        }}
      />
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute top-0 inset-x-0 z-40 h-16 siren-bar blur-2xl ${
          isSirenRefreshing ? 'siren-sweep' : ''
        }`}
        style={{
          opacity: isSirenRefreshing
            ? undefined
            : Math.min(0.55, (pullDistance / PULL_TRIGGER_PX) * 0.55),
        }}
      />
      <span className="sr-only" role="status">
        {isSirenRefreshing ? 'Nöbet bilgisi yenileniyor' : ''}
      </span>
      {/* 1. 3D EARTH HERO WITH CENTERED OVERLAY & CURVED ARC */}
      <div className="w-full flex-shrink-0 flex items-center justify-center relative z-0 safe-pt pt-3">
        <Real3DEarth
          groupName={globeGroupName}
          shiftType={shiftLabel}
          isNight={curIsNight}
          isLight={isLight}
          themeId={settings.theme}
          members={globePrimaryMembers}
          otherUnitDutyRows={globeOtherUnitDutyRows}
          remainText={hasLivePrimaryDuty ? remainText : ''}
          progressFrac={hasLivePrimaryDuty ? progressFrac : 0}
          isPaused={!isActive}
          isActive={isActive}
          disable3DAnimation={Boolean(settings.disable3DAnimation)}
          cityName={selectedCityName}
          topDateText={todayDisplayText}
        />

        {/* Only allow non-live date return badge outside personnel live-locked mode */}
        {isAdminBureauMode && (!isLiveDutyMode || !isTodaySelected) && (
          <button
            type="button"
            onClick={() => {
              setSelectedGroupIdx(null);
              onSingleDateChange(toISODate(new Date()));
              onResetLive();
            }}
            className="absolute bottom-1 z-30 px-3 py-1 rounded-full bg-emerald-600/90 hover:bg-emerald-500 border border-emerald-400/50 text-white text-[11px] font-bold flex items-center gap-1.5 shadow-lg cursor-pointer transition"
          >
            <span className="w-2 h-2 rounded-full bg-emerald-200 animate-pulse" />
            <span>
              {trDateFormatter(effectiveQueryDate)} {dutyQueryTime} • Canlıya Dön
            </span>
          </button>
        )}
      </div>

      <div className="w-full px-4 flex flex-col items-center gap-2.5 shrink-0">
      {/* 2. VERTICAL GROUP / PERSONNEL CARDS WITH EXPRESSIVE ICONS */}
      <div className="w-full max-w-sm mt-[10px] relative z-30 shrink-0">
        <div
          className="grid gap-2"
          style={{
            gridTemplateColumns: `repeat(${groupGridCols}, minmax(0, 1fr))`,
          }}
        >
          {groupStatusList.map((gInfo, i) => {
            const isHighlighted = i === effectiveMyGroupIdx;

            let statusLabel = 'İstirahat';
            let iconEmoji = '🛋️';
            let cardBgClass = isLight
              ? 'bg-slate-100/95 border-slate-200/90 text-slate-700'
              : 'bg-[#101521]/95 border-slate-800/90 text-slate-300';
            let labelColorClass = isLight ? 'text-slate-700' : 'text-slate-300';

            if (isConfigured) {
              if (gInfo.nightShift) {
                statusLabel = 'Gece';
                iconEmoji = '🌙';
                cardBgClass = isLight
                  ? 'bg-indigo-50/95 border-indigo-300'
                  : 'bg-[#13162b]/95 border-indigo-500/40';
                labelColorClass = isLight ? 'text-indigo-800' : 'text-indigo-200';
              } else if (gInfo.dayShift) {
                statusLabel = settings.is24HourSystem ? '24 Saat' : 'Gündüz';
                iconEmoji = settings.is24HourSystem ? '⏰' : '☀️';
                cardBgClass = isLight
                  ? 'bg-amber-50/95 border-amber-300'
                  : 'bg-[#1f1912]/95 border-amber-500/45';
                labelColorClass = isLight ? 'text-amber-800' : 'text-amber-200';
              } else if (gInfo.morningCarryover) {
                statusLabel = 'Sabah çıkış';
                iconEmoji = '🌅';
                cardBgClass = isLight
                  ? 'bg-sky-50/95 border-sky-300'
                  : 'bg-[#0f1d27]/95 border-sky-500/45';
                labelColorClass = isLight ? 'text-sky-800' : 'text-sky-200';
              }
            }

            const shiftChangeAnimClass = getShiftChangeAnimClass(i, statusLabel);

            // Kalan süre halkası: kendi grubun şu an nöbetteyse kutucuğun kenarı nöbet ilerledikçe dolar.
            const myActiveShift = isHighlighted
              ? [gInfo.dayShift, gInfo.nightShift].find(
                  (sh) =>
                    sh &&
                    queryDT.getTime() >= sh.startDT.getTime() &&
                    queryDT.getTime() < sh.endDT.getTime()
                )
              : undefined;
            const myShiftProgress = myActiveShift
              ? Math.min(
                  1,
                  Math.max(
                    0,
                    (queryDT.getTime() - myActiveShift.startDT.getTime()) /
                      Math.max(1, myActiveShift.endDT.getTime() - myActiveShift.startDT.getTime())
                  )
                )
              : null;

            const highlightFrameClass = isHighlighted
              ? 'border-2 !border-[var(--highlight-border,var(--accent))] ring-1 ring-[var(--highlight-ring,var(--accent-soft))] [box-shadow:var(--highlight-shadow,0_0_15px_var(--accent-soft))]'
              : 'border';

            const rawName = settings.groupNames[i] || `${i + 1}. Grup`;
            const shortHeader = rawName === `${i + 1}. Grup` ? `${i + 1}` : rawName.replace('. Grup', '');
            const slotMembers = isPersonBasedUnit
              ? resolveSlotPersonnelList(settings.groupNames[i], settings.groupMembers[i])
              : [];
            const personFullName = isPersonBasedUnit ? slotMembers[0] || rawName : rawName;
            const personNameLines = isPersonBasedUnit
              ? formatCompactPersonCardName(personFullName)
              : null;

            return (
              <button
                key={i}
                type="button"
                onClick={() => setSelectedGroupIdx(selectedGroupIdx === i ? null : i)}
                title={isPersonBasedUnit ? `${personFullName} · ${statusLabel}` : undefined}
                aria-label={`${personFullName}${
                  isHighlighted ? (isPersonBasedUnit ? ' (Sen)' : ' (Senin grubun)') : ''
                } - ${statusLabel}`}
                aria-expanded={selectedGroupIdx === i}
                className={`relative ${
                  isPersonBasedUnit ? 'pt-3 pb-2 px-1.5 min-h-[96px]' : 'py-2 px-1 min-h-[88px]'
                } rounded-2xl flex flex-col items-center justify-between min-w-[44px] [transition:transform_150ms_ease,background-color_700ms_ease,border-color_700ms_ease,box-shadow_700ms_ease] active:scale-95 cursor-pointer ${cardBgClass} ${highlightFrameClass}`}
              >
                {myShiftProgress !== null && (
                  <svg
                    aria-hidden="true"
                    className="pointer-events-none absolute -inset-[2px] w-[calc(100%_+_4px)] h-[calc(100%_+_4px)] overflow-visible"
                  >
                    <rect
                      x="1.5%"
                      y="1%"
                      width="97%"
                      height="98%"
                      rx="16"
                      fill="none"
                      stroke="var(--highlight-border, var(--accent))"
                      strokeWidth="3"
                      strokeLinecap="round"
                      pathLength={100}
                      strokeDasharray="100"
                      strokeDashoffset={100 - myShiftProgress * 100}
                      className="transition-[stroke-dashoffset] duration-1000 ease-linear"
                    />
                  </svg>
                )}
                {isPersonBasedUnit && personNameLines ? (
                  <>
                    {isHighlighted && (
                      <span className="absolute -top-2.5 right-1.5 px-1.5 py-[2px] rounded-full text-[10px] font-extrabold leading-none shadow-xs bg-[var(--self-badge-bg)] text-[var(--self-badge-text)]">
                        Sen
                      </span>
                    )}
                    <div className="w-full flex flex-col items-center justify-center min-h-[24px] px-0.5">
                      <span
                        className={`w-full text-center font-display text-[10.5px] sm:text-[11px] font-extrabold tracking-tight leading-[1.15] truncate ${
                          isHighlighted
                            ? 'text-[var(--highlight-text,var(--accent))]'
                            : isLight
                            ? 'text-slate-900'
                            : 'text-white'
                        }`}
                      >
                        {personNameLines.primary}
                      </span>
                      {personNameLines.secondary && (
                        <span
                          className={`w-full text-center font-display text-[9.5px] sm:text-[10px] font-bold tracking-tight leading-[1.15] truncate opacity-90 ${
                            isHighlighted
                              ? 'text-[var(--highlight-text,var(--accent))]'
                              : isLight
                              ? 'text-slate-700'
                              : 'text-slate-200'
                          }`}
                        >
                          {personNameLines.secondary}
                        </span>
                      )}
                    </div>
                  </>
                ) : (
                  <div className="flex items-center justify-center gap-1 max-w-full px-0.5">
                    <span
                      className={`font-display text-[15px] font-extrabold tracking-tight leading-none truncate ${
                        isHighlighted
                          ? 'text-[var(--highlight-text,var(--accent))]'
                          : isLight
                          ? 'text-slate-800'
                          : 'text-white'
                      }`}
                    >
                      {shortHeader}
                    </span>
                    {isHighlighted && (
                      <span className="px-1 py-[2px] rounded text-[10px] font-extrabold leading-none bg-[var(--self-badge-bg)] text-[var(--self-badge-text)] shrink-0">
                        Sen
                      </span>
                    )}
                  </div>
                )}

                <span
                  key={`icon-${statusLabel}`}
                  className={`${
                    isPersonBasedUnit ? 'text-xl my-0.5' : 'text-2xl my-1'
                  } leading-none select-none inline-block ${shiftChangeAnimClass}`}
                  aria-hidden="true"
                >
                  {iconEmoji}
                </span>

                <span
                  key={`label-${statusLabel}`}
                  className={`${
                    isPersonBasedUnit ? 'text-[9.5px] sm:text-[10px]' : 'text-[10px]'
                  } font-semibold leading-none tracking-[-0.01em] whitespace-nowrap ${labelColorClass} ${shiftChangeAnimClass}`}
                >
                  {statusLabel}
                </span>
              </button>
            );
          })}
        </div>

        {/* Floating Group Members Popover when any group box is tapped (multi-line wrapped, no truncation, with Becayiş replacement) */}
        {selectedGroupIdx !== null && selectedGroupIdx < settings.numGroups && (() => {
          const selGroupInfo = querySingleDayForGroup(
            effectiveQueryDate,
            selectedGroupIdx,
            settings,
            refHistory,
            isSecurityNwhMode(settings) || isTechnicalTeamMode(settings) ? allNotes || notes : []
          );
          const effDateISO = selGroupInfo.dayShift
            ? effectiveQueryDate
            : selGroupInfo.nightShift
            ? effectiveQueryDate
            : selGroupInfo.morningCarryover
            ? toISODate(selGroupInfo.morningCarryover.startDT)
            : effectiveQueryDate;
          const effShiftType: 'GUNDUZ' | 'AKSAM' | null = selGroupInfo.dayShift
            ? 'GUNDUZ'
            : selGroupInfo.nightShift
            ? 'AKSAM'
            : selGroupInfo.morningCarryover
            ? 'AKSAM'
            : null;

          const { memberItems } = getEffectiveGroupMembersForShift(
            effDateISO,
            selectedGroupIdx,
            effShiftType,
            settings,
            refHistory,
            allNotes || notes,
            activeProfileName
          );

          const selectedSlotMembers = isPersonBasedUnit
            ? resolveSlotPersonnelList(
                settings.groupNames[selectedGroupIdx],
                settings.groupMembers[selectedGroupIdx]
              )
            : [];
          const popoverTitle = isPersonBasedUnit
            ? selectedSlotMembers[0] ||
              settings.groupNames[selectedGroupIdx] ||
              `${selectedGroupIdx + 1}. Personel`
            : `${settings.groupNames[selectedGroupIdx] || `${selectedGroupIdx + 1}. Grup`} Personelleri`;

          let popoverMemberRows = [memberItems];
          if (memberItems.length === 5) {
            popoverMemberRows = [memberItems.slice(0, 3), memberItems.slice(3, 5)];
          } else if (memberItems.length === 4) {
            popoverMemberRows = [memberItems.slice(0, 2), memberItems.slice(2, 4)];
          } else if (memberItems.length === 6) {
            popoverMemberRows = [memberItems.slice(0, 3), memberItems.slice(3, 6)];
          }

          return (
            <div
              className="absolute left-0 right-0 top-full mt-2 z-40 p-3 rounded-2xl border shadow-2xl backdrop-blur-md animate-fade-in flex flex-col gap-2 bg-[var(--popover-bg,var(--surface-2))] border-[var(--popover-border,var(--border))] text-[var(--popover-text,var(--text))] [box-shadow:var(--popover-shadow,0_25px_50px_-12px_rgba(0,0,0,0.6))]"
            >
              <div className="flex items-center justify-between gap-2 border-b pb-1.5 border-slate-500/15">
                <div className="flex items-center gap-1.5">
                  <span className="text-xs leading-none">👥</span>
                  <span className="text-xs font-extrabold text-[var(--highlight-text,var(--accent))]">
                    {popoverTitle}
                  </span>
                  {!isPersonBasedUnit && memberItems.length > 0 && (
                    <span className={`text-[10px] font-bold ${isLight ? 'text-slate-600' : 'text-slate-300'}`}>
                      ({memberItems.length} Kişi)
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedGroupIdx(null)}
                  className={`min-h-[44px] min-w-[44px] -my-2 -mr-1.5 text-[11px] font-bold px-2.5 rounded-lg cursor-pointer inline-flex items-center justify-center ${
                    isLight
                      ? 'text-slate-600 hover:text-rose-700'
                      : 'text-slate-300 hover:text-rose-300'
                  }`}
                  aria-label="Personel listesini kapat"
                >
                  Kapat ✕
                </button>
              </div>

              {memberItems.length > 0 ? (
                <div className="flex flex-col items-center gap-1.5 max-h-36 overflow-y-auto pr-0.5">
                  {popoverMemberRows.map((rowItems, rIdx) => (
                    <div
                      key={`pop-row-${rIdx}`}
                      className="flex flex-wrap items-center justify-center gap-1.5 w-full"
                    >
                      {rowItems.map((item, idx) => (
                        <span
                          key={`${item.name}-${rIdx}-${idx}`}
                          className={`px-2 py-1 rounded-xl text-[11px] font-semibold leading-snug break-words flex items-center gap-1 ${
                            item.isSwappedIn
                              ? isLight
                                ? 'bg-emerald-50 text-emerald-800 border border-emerald-300'
                                : 'bg-emerald-950/60 text-emerald-300 border border-emerald-500/40'
                              : isLight
                              ? 'bg-slate-100 text-slate-800 border border-slate-200/80'
                              : 'bg-slate-800/90 text-slate-100 border border-slate-700/70'
                          }`}
                        >
                          {item.isSwappedIn && <span className="text-[10px]">🔄</span>}
                          <span>
                            {isCurrentUnitTeknik ? `Teknik: ${item.name}` : item.name}
                          </span>
                          {item.isSwappedIn && item.replacedName && (
                            <span className="text-[10px] opacity-75 font-medium">
                              ({item.replacedName} yerine)
                            </span>
                          )}
                        </span>
                      ))}
                    </div>
                  ))}
                </div>
              ) : (
                <div className={`text-xs py-1 ${isLight ? 'text-slate-600' : 'text-slate-300'}`}>
                  Bu grup için henüz personel tanımlanmamış.
                </div>
              )}
            </div>
          );
        })()}
      </div>

      {/* 3. BOTTOM SPLIT STATUS & LIVE WEATHER CARD */}
      <div
        className="w-full max-w-sm rounded-3xl border p-3.5 sm:p-4 overflow-hidden transition shrink-0 [background-image:var(--summary-bg,linear-gradient(to_right,var(--surface),var(--surface-2)))] border-[var(--summary-border,var(--border))] [box-shadow:var(--summary-shadow,0_10px_15px_-3px_rgba(0,0,0,0.1))]"
      >
        {!isConfigured ? (
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0 text-left">
              <div
                className={`text-xs sm:text-sm font-extrabold tracking-tight ${
                  isLight ? 'text-slate-900' : 'text-white'
                }`}
              >
                Henüz nöbet çizelgesi yok
              </div>
              <p
                className={`mt-0.5 text-[11px] leading-snug ${
                  isLight ? 'text-slate-600' : 'text-slate-300'
                }`}
              >
                Nöbet döngüsünü ve başlangıç tarihini ekleyin.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                if (onOpenRosterTable) {
                  onOpenRosterTable();
                } else {
                  onOpenSettings();
                }
              }}
              className="min-h-[44px] px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-extrabold whitespace-nowrap shrink-0 transition cursor-pointer shadow-sm"
            >
              Çizelge ekle
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-[1.24fr_auto_0.88fr] items-center gap-2.5 sm:gap-3">
            {/* Left Column: Today's Status & Next Shift (no Bugün/date row) */}
            <div className="flex flex-col justify-center text-left min-w-0">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="text-sm leading-none shrink-0" aria-hidden="true">
                  {statusIcon}
                </span>
                <div
                  className={`font-display font-extrabold tracking-[-0.02em] leading-snug break-words ${
                    bigStatus.length > 17
                      ? 'text-[14.5px] sm:text-[16px]'
                      : bigStatus.length > 14
                      ? 'text-[16px] sm:text-[17.5px]'
                      : 'text-[18px] sm:text-[20px]'
                  } ${isLight ? 'text-slate-900' : 'text-white'}`}
                  title={bigStatus}
                >
                  {bigStatus}
                </div>
              </div>

              <div className="mt-1.5 flex items-start gap-1.5 min-w-0">
                <span
                  className={`w-1.5 h-1.5 rounded-full shrink-0 mt-1.5 ${accentBarColor}`}
                  aria-hidden="true"
                />
                <div className="min-w-0 flex-1">
                  <p
                    className={`text-[11px] sm:text-[11.5px] font-semibold leading-snug ${
                      isLight ? 'text-slate-700' : 'text-slate-200'
                    }`}
                  >
                    {nextShiftText}
                  </p>
                  {myInfo.notes.length > 0 && (
                    <span
                      className={`mt-0.5 inline-block text-[10px] font-bold ${
                        isLight ? 'text-amber-800' : 'text-amber-300'
                      }`}
                    >
                      {myInfo.notes.length} notun var
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Vertical Divider */}
            <div className="w-px h-14 shrink-0 bg-[var(--summary-divider,var(--border))]" aria-hidden="true" />

            {/* Right Column: Selected Province Live Weather */}
            <div className="flex flex-col justify-center text-left min-w-0 overflow-hidden">
              <div className="flex items-center justify-between gap-1 min-w-0">
                <div className="flex items-center gap-1 min-w-0">
                  <span className="text-[10px] leading-none shrink-0" aria-hidden="true">📍</span>
                  <span className="text-[10px] font-extrabold uppercase tracking-[0.1em] truncate text-[var(--summary-kicker,var(--accent))]">
                    {selectedCityName}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    void refreshWeather(selectedCityName, true);
                  }}
                  className={`min-w-[44px] min-h-[44px] -mr-2.5 -my-3 rounded-lg text-xs font-bold transition cursor-pointer shrink-0 flex items-center justify-center ${
                    weatherLoading ? 'animate-spin opacity-70' : ''
                  } ${
                    isLight
                      ? 'text-slate-600 hover:text-slate-900 hover:bg-black/5'
                      : 'text-slate-300 hover:text-white hover:bg-white/10'
                  }`}
                  title="Hava Durumunu Güncelle"
                  aria-label="Hava Durumunu Güncelle"
                >
                  ↻
                </button>
              </div>

              <div
                className={`font-display mt-1 flex items-center gap-1.5 text-[19px] sm:text-[21px] font-extrabold tracking-[-0.02em] leading-tight tabular-nums ${
                  isLight ? 'text-slate-900' : 'text-white'
                }`}
              >
                {weather ? (
                  <>
                    <span className="text-[18px] leading-none shrink-0">{weather.emoji}</span>
                    <span>{weather.temp}°</span>
                  </>
                ) : weatherLoading ? (
                  <span className="sk sk-wave h-[18px] w-14 my-[3px]" aria-hidden="true" />
                ) : (
                  <span className="text-[16px] opacity-60">--°</span>
                )}
              </div>

              <div
                className={`mt-1.5 text-[10px] sm:text-[10.5px] font-semibold leading-tight truncate ${
                  isLight ? 'text-slate-600' : 'text-slate-300/95'
                }`}
                title={weather ? `${weather.label} · His. ${weather.feelsLike}°` : undefined}
              >
                {weather
                  ? `${weather.label} · His. ${weather.feelsLike}°`
                  : weatherLoading
                  ? 'Hava durumu alınıyor...'
                  : 'Hava durumu alınamadı'}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* 4. FRAMELESS SINGLE-LINE 7-DAY WEEKLY SHIFT STRIP */}
      {isConfigured && myWeekStrip.length > 0 && (
        <div
          className="w-full max-w-sm px-2 pt-1 shrink-0"
          role="list"
          aria-label="Bu hafta nöbet dağılımı"
        >
          <div className="relative grid grid-cols-7 items-center">
            <div
              className="pointer-events-none absolute left-3 right-3 top-1/2 -translate-y-1/2 h-px bg-[var(--border)]"
              aria-hidden="true"
            />
            {myWeekStrip.map((day) => (
              <div
                key={day.iso}
                role="listitem"
                aria-current={day.isToday ? 'date' : undefined}
                aria-label={`${day.isToday ? 'Bugün ' : ''}${day.dayShort} ${day.dayNum}: ${day.label}`}
                title={`${day.isToday ? 'Bugün · ' : ''}${day.dayShort} ${day.dayNum} · ${day.label}`}
                className="relative z-10 flex flex-col items-center"
              >
                <div className="h-4 flex items-end justify-center pb-0.5">
                  <span
                    className={`leading-none ${
                      day.isToday
                        ? 'text-[11px] font-black text-[var(--highlight-text,var(--accent))]'
                        : 'text-[11px] font-semibold text-[var(--text-muted)]'
                    }`}
                  >
                    {day.dayShort}
                  </span>
                </div>
                <div className="relative h-5 flex items-center justify-center">
                  {day.isToday && (
                    <span
                      className="today-ripple absolute w-3.5 h-3.5 rounded-full bg-[var(--accent)]"
                      aria-hidden="true"
                    />
                  )}
                  <span
                    className={`relative rounded-full shrink-0 ${
                      day.isToday
                        ? 'today-beat w-3.5 h-3.5 border-2 border-[var(--bg)] ring-4 ring-[var(--accent-soft)]'
                        : 'w-1.5 h-1.5 opacity-80'
                    }`}
                    style={{ backgroundColor: day.isToday ? 'var(--accent)' : day.colorVar }}
                    aria-hidden="true"
                  />
                </div>
                <div className="h-4 flex flex-col items-center justify-start pt-0.5 gap-0.5">
                  <span
                    className={`font-mono leading-none tabular-nums ${
                      day.isToday ? 'text-[12.5px] font-black' : 'text-[11px] font-bold opacity-80'
                    }`}
                    style={{ color: day.isToday ? 'var(--text)' : day.colorVar }}
                  >
                    {day.code}
                  </span>
                  {day.isToday && (
                    <span
                      className="w-4 h-[2px] rounded-full bg-[var(--accent)]"
                      aria-hidden="true"
                    />
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
      </div>
    </div>
  );
};
