import React, { useMemo, useState, useRef } from 'react';
import { createPortal } from 'react-dom';
import { AppSettings, InstitutionUnitDoc, NoteItem, RefRecord } from '../types';
import {
  dutyNameOf,
  isPersonBasedInstitutionUnit,
  groupLabelOf,
  querySingleDayForGroup,
  getEffectiveGroupIdxForDate,
  getEffectiveGroupMembersForShift,
  toISODate,
  trDateFormatter,
  isSamePersonNameTR,
  isSecurityNwhMode,
} from '../shiftEngine';
import { getTurkishOfficialHolidayName } from '../utils/turkishHolidays';
import { computeMonthOvertime, countWorkdaysAmong } from '../utils/overtime';
import { OvertimeSheet } from './OvertimeSheet';
import {
  CalendarPlus2,
  ChevronLeft,
  ChevronRight,
  AlarmClock,
  ArrowLeftRight,
  CalendarDays,
  CalendarOff,
  CalendarPlus,
  Clock,
  Hourglass,
  Landmark,
  Moon,
  PhoneCall,
  Plus,
  Sofa,
  Star,
  Sun,
  Sunrise,
  Users,
  X,
  Share2,
  Copy,
  Check,
  Table2,
  ShieldCheck,
  Megaphone,
  Settings,
  Building2,
  Loader2,
  Timer,
} from 'lucide-react';
import { useShare } from '../hooks/useShare';
import { copyTextToClipboard, shareTextOrCopy } from '../services/share/shareService';
import { isOutdatedApkShell } from '../services/platform/nativeShell';
import { AdminSection } from './BureauAdminModal';
import { getThemePreset } from '../themes';
import { unitLine } from './admin/unitLabel';
import { addMonthToPhoneCalendar } from '../services/calendar/phoneCalendarService';

// Bir nöbetin, gösterilen aydaki resmi tatil/bayram günlerine denk gelen saatleri (00:00-24:00 dilimleri).
const holidayOverlapHours = (start: Date, end: Date, year: number, month: number): number => {
  let total = 0;
  const cursor = new Date(start.getFullYear(), start.getMonth(), start.getDate());
  while (cursor.getTime() < end.getTime()) {
    const dayStart = cursor.getTime();
    const next = new Date(cursor.getFullYear(), cursor.getMonth(), cursor.getDate() + 1);
    if (cursor.getFullYear() === year && cursor.getMonth() + 1 === month) {
      const iso = `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, '0')}-${String(
        cursor.getDate()
      ).padStart(2, '0')}`;
      if (getTurkishOfficialHolidayName(iso)) {
        const from = Math.max(start.getTime(), dayStart);
        const to = Math.min(end.getTime(), next.getTime());
        if (to > from) total += (to - from) / 3600000;
      }
    }
    cursor.setTime(next.getTime());
  }
  return total;
};

// Takvim hücresinde gösterilen kısa, okunur etiket (veri değişmez, yalnızca görünüm).
const getCellDisplayLabel = (label: string): string => {
  switch (label) {
    case 'Gündüz':
      // "Gündüz" dar telefonlarda hücreye sığmıyor; uygulamanın Tüm gruplar görünümündeki "Sabah" kullanılır.
      return 'Sabah';
    case 'İZİNLİ':
      return 'İzinli';
    case 'RAPOR':
      return 'Rapor';
    case 'İDARİ':
      return 'İdari';
    case 'ÜCR.İZ':
      return 'Ücr.İz';
    case '24 Saat':
      return '24 Sa';
    default:
      return label.replace(/^İcap \((.+)\)$/, 'İcap $1');
  }
};

interface CalendarTabProps {
  settings: AppSettings;
  refHistory: RefRecord[];
  notes: NoteItem[];
  allNotes?: NoteItem[];
  isAdminBureauMode?: boolean;
  allUnits?: InstitutionUnitDoc[];
  activeUnit?: InstitutionUnitDoc | null;
  onSelectUnit?: (unit: InstitutionUnitDoc) => void;
  embeddedInAdminHome?: boolean;
  inspectedPersonName?: string;
  onInspectedPersonChange?: (personName: string) => void;
  pendingLeaveRequestsCount?: number;
  calendarYear: number;
  calendarMonth: number; // 1-12
  calendarGroupIdx: number; // -1 for auto / my group, -2 for all groups
  onMonthChange: (year: number, month: number) => void;
  onGroupChange: (idx: number) => void;
  onDayClick: (isoDate: string) => void;
  singleQueryDate: string;
  dutyQueryTime: string;
  isLiveDutyMode: boolean;
  onSingleDateChange: (date: string) => void;
  onDutyDateChange: (date: string) => void;
  onDutyTimeChange: (time: string) => void;
  onResetLive: () => void;
  onOpenRosterTable: () => void;
  onOpenBureauModal?: (section?: AdminSection) => void;
  onOpenAnnouncementModal?: () => void;
  onOpenSettings?: () => void;
  onNotify?: (title: string, message: string) => void;
}

const WEEKDAYS = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'];

const MONTH_NAMES_TR = [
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

export const CalendarTab: React.FC<CalendarTabProps> = ({
  settings,
  refHistory,
  notes,
  allNotes,
  isAdminBureauMode = false,
  allUnits,
  activeUnit,
  onSelectUnit,
  embeddedInAdminHome = false,
  inspectedPersonName,
  onInspectedPersonChange,
  pendingLeaveRequestsCount = 0,
  calendarYear,
  calendarMonth,
  calendarGroupIdx,
  onMonthChange,
  onGroupChange,
  onDayClick,
  singleQueryDate,
  isLiveDutyMode,
  onSingleDateChange,
  onDutyDateChange,
  onResetLive,
  onNotify,
  onOpenRosterTable,
  onOpenBureauModal,
  onOpenAnnouncementModal,
  onOpenSettings,
}) => {
  const themePreset = getThemePreset(settings.theme);
  const isLight = themePreset.isLight;
  const nowDate = new Date();
  const todayISO = toISODate(nowDate);
  const isCurrentMonth =
    calendarYear === nowDate.getFullYear() && calendarMonth === nowDate.getMonth() + 1;
  const isTodaySelected = singleQueryDate === todayISO;
  const { shareElement } = useShare();
  const screenRef = useRef<HTMLDivElement>(null);
  const [shiftFilter, setShiftFilter] = useState<'all' | 'day' | 'night'>('all');
  const [adminEventFilter, setAdminEventFilter] = useState<
    'all' | 'leave' | 'idari_ucretsiz' | 'icap_swap'
  >('all');
  const [copiedSchedule, setCopiedSchedule] = useState(false);
  const [addingToCalendar, setAddingToCalendar] = useState(false);
  const [overtimeOpen, setOvertimeOpen] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [shareDone, setShareDone] = useState(false);
  const [showMonthPicker, setShowMonthPicker] = useState(false);
  const [inspectedGroupPopupIdx, setInspectedGroupPopupIdx] = useState<number | null>(null);
  const [localInspectedPerson, setLocalInspectedPerson] = useState<string>('');

  const effectiveInspectedPerson = (inspectedPersonName ?? localInspectedPerson).trim();
  const handleSelectInspectedPerson = (name: string) => {
    setLocalInspectedPerson(name);
    onInspectedPersonChange?.(name);
  };

  // Track initial touch coordinates only to cancel day long-press when user starts swiping
  const dayTouchStartRef = useRef<{ x: number; y: number } | null>(null);

  // Ay değişince ızgara, gidilen yöne doğru kısa bir kayma ile gelir (ilk açılışta animasyon yok).
  const monthKey = calendarYear * 12 + calendarMonth;
  const lastMonthKeyRef = useRef(monthKey);
  const monthSlideDirRef = useRef<'next' | 'prev' | 'none'>('none');
  if (lastMonthKeyRef.current !== monthKey) {
    monthSlideDirRef.current = monthKey > lastMonthKeyRef.current ? 'next' : 'prev';
    lastMonthKeyRef.current = monthKey;
  }
  const monthSlideClass =
    monthSlideDirRef.current === 'next'
      ? 'cal-slide-next'
      : monthSlideDirRef.current === 'prev'
      ? 'cal-slide-prev'
      : '';

  const handlePrevMonth = () => {
    if (calendarMonth === 1) {
      onMonthChange(calendarYear - 1, 12);
    } else {
      onMonthChange(calendarYear, calendarMonth - 1);
    }
  };

  const handleNextMonth = () => {
    if (calendarMonth === 12) {
      onMonthChange(calendarYear + 1, 1);
    } else {
      onMonthChange(calendarYear, calendarMonth + 1);
    }
  };

  // Teknik ve güvenlikte grup yok; kişi adı ya da sıra numarası yazılır
  const personBased = isPersonBasedInstitutionUnit(activeUnit || settings);

  // -2 is the General All-Groups View; -1 is Individual Calendar (Bireysel Takvim / Grubum)
  const isGuestAllGroups = calendarGroupIdx === -2;

  const allUnitPersonnel = useMemo(() => {
    const list: Array<{ name: string; groupIdx: number; groupName: string }> = [];
    for (let g = 0; g < settings.numGroups; g++) {
      const gName = groupLabelOf(settings, g);
      const rawMembers = (settings.groupMembers[g] || '')
        .split(/[,;\n]+/)
        .map((s) => s.trim())
        .filter(Boolean);
      rawMembers.forEach((m) => {
        list.push({ name: m, groupIdx: g, groupName: gName });
      });
    }
    return list;
  }, [settings.numGroups, settings.groupNames, settings.groupMembers]);

  // Resolve the active person whose individual calendar is displayed when not in All-Groups (-2) view
  const activeCalendarWorker = useMemo(() => {
    // Bir grup seçiliyken takvim o grubun ortak nöbet düzenidir; kimsenin kişisel izni karışmaz.
    if (calendarGroupIdx >= 0) return '';
    const ownWorker = (settings.activeWorkerName || '').trim();
    if (!isAdminBureauMode) {
      return ownWorker;
    }

    const sourceNotes = allNotes || notes;

    if (calendarGroupIdx === -1) {
      if (effectiveInspectedPerson) return effectiveInspectedPerson;
      if (ownWorker) return ownWorker;
      const latestNoteWithPerson = sourceNotes.find((it) => Boolean(it.swapMyPerson?.trim()));
      if (latestNoteWithPerson?.swapMyPerson) {
        return latestNoteWithPerson.swapMyPerson.trim();
      }
      return allUnitPersonnel[0]?.name || '';
    }

    return ownWorker;
  }, [
    isAdminBureauMode,
    settings.activeWorkerName,
    effectiveInspectedPerson,
    calendarGroupIdx,
    allUnitPersonnel,
    allNotes,
    notes,
  ]);

  const effectiveSettingsForCalendar = useMemo<AppSettings>(() => {
    if (calendarGroupIdx < 0 && (!activeCalendarWorker || settings.activeWorkerName === activeCalendarWorker)) {
      return settings;
    }
    return {
      ...settings,
      activeWorkerName: activeCalendarWorker,
    };
  }, [settings, activeCalendarWorker, calendarGroupIdx]);

  const effectiveNotesForCalendar = useMemo<NoteItem[]>(() => {
    const sourceNotes = allNotes || notes;
    // Güvenlik sisteminde diğer personelin uzun/kısa izinleri tüm nöbet & icapçı düzenini belirler;
    // querySingleDayForGroup bireysel notları isNoteForThisView ile zaten filtreler.
    if (isSecurityNwhMode(effectiveSettingsForCalendar)) {
      return sourceNotes;
    }
    if (calendarGroupIdx >= 0) return [];
    if (!activeCalendarWorker) {
      return notes;
    }
    if (
      !isAdminBureauMode &&
      settings.activeWorkerName &&
      isSamePersonNameTR(settings.activeWorkerName, activeCalendarWorker) &&
      notes.length > 0
    ) {
      return notes;
    }
    return sourceNotes.filter((it) => {
      const np = (it.swapMyPerson || '').trim();
      const sp = (it.swapWithPerson || '').trim();
      if (!np && !sp && !it.cloudNoteId) {
        return true;
      }
      return (
        (Boolean(np) && isSamePersonNameTR(activeCalendarWorker, np)) ||
        (it.type === 'Nöbet Değişimi' &&
          Boolean(sp) &&
          isSamePersonNameTR(activeCalendarWorker, sp))
      );
    });
  }, [
    isAdminBureauMode,
    calendarGroupIdx,
    activeCalendarWorker,
    effectiveSettingsForCalendar,
    settings.activeWorkerName,
    notes,
    allNotes,
  ]);

  const formatCompactGroupLabel = (gIdx: number): string => {
    const raw = dutyNameOf(settings, gIdx);
    const matchNum = raw.match(/^(\d+)\.\s*Grup$/i) || raw.match(/^Grup\s*(\d+)$/i);
    if (matchNum) {
      return `${matchNum[1]}.G`;
    }
    if (personBased) return /^\d+\. sıra$/.test(raw) ? raw.split('.')[0] : raw.split(/\s+/)[0].slice(0, 6);
    const cleaned = raw.replace(/\.?\s*Grup$/i, '').trim();
    return cleaned.length > 5 ? cleaned.slice(0, 5) : cleaned;
  };

  const {
    cells,
    dayCount,
    nightCount,
    restCount,
    totalHours,
    holidayHours,
    leaveDates,
    monthHasHoliday,
    monthGeneralLeaveDays,
    monthGeneralIdariUcretsizDays,
    monthGeneralIcapAndSwaps,
  } = useMemo(() => {
    const firstDay = new Date(calendarYear, calendarMonth - 1, 1);
    const lastDay = new Date(calendarYear, calendarMonth, 0).getDate();
    const startWeekday = (firstDay.getDay() + 6) % 7;

    let dayC = 0;
    let nightC = 0;
    let restC = 0;
    let hours = 0;
    let generalLeaves = 0;
    let generalIdariUcretsiz = 0;
    let generalIcapSwaps = 0;
    const leaveDayList: string[] = [];

    const generalSourceNotes = isAdminBureauMode ? allNotes || notes : [];

    const cellList: Array<{
      dayNum: number | null;
      isoDate: string;
      shiftKind: 'none' | 'day' | 'night' | '24h' | 'leave' | 'icap' | 'note';
      shortLabel: string;
      dayGroupLabel: string;
      nightGroupLabel: string;
      dayLeaveCount: number;
      dayIdariUcretsizCount: number;
      dayIcapSwapCount: number;
      dayShift24Count: number;
      hasPersonalNote: boolean;
      isToday: boolean;
      holidayName: string;
    }> = [];

    for (let i = 0; i < startWeekday; i++) {
      cellList.push({
        dayNum: null,
        isoDate: '',
        shiftKind: 'none',
        shortLabel: '',
        dayGroupLabel: '',
        nightGroupLabel: '',
        dayLeaveCount: 0,
        dayIdariUcretsizCount: 0,
        dayIcapSwapCount: 0,
        dayShift24Count: 0,
        hasPersonalNote: false,
        isToday: false,
        holidayName: '',
      });
    }

    const isConfigured = refHistory && refHistory.length > 0;

    // Önceki ayın son gecesi bu ayın ilk gününe (ör. 31 Aralık gecesi -> 1 Ocak) taşabilir.
    let holidayHrs = 0;
    {
      const prev = new Date(calendarYear, calendarMonth - 1, 0);
      const prevIso = `${prev.getFullYear()}-${String(prev.getMonth() + 1).padStart(2, '0')}-${String(
        prev.getDate()
      ).padStart(2, '0')}`;
      const prevInfo = querySingleDayForGroup(
        prevIso,
        calendarGroupIdx >= 0 ? calendarGroupIdx : null,
        effectiveSettingsForCalendar,
        refHistory,
        effectiveNotesForCalendar
      );
      if (!prevInfo.statusText.startsWith('🟪 İzinli')) {
        for (const sh of [prevInfo.dayShift, prevInfo.nightShift]) {
          if (sh) holidayHrs += holidayOverlapHours(sh.startDT, sh.endDT, calendarYear, calendarMonth);
        }
      }
    }

    for (let d = 1; d <= lastDay; d++) {
      const iso = `${calendarYear}-${String(calendarMonth).padStart(2, '0')}-${String(d).padStart(
        2,
        '0'
      )}`;
      const info = querySingleDayForGroup(
        iso,
        calendarGroupIdx >= 0 ? calendarGroupIdx : null,
        effectiveSettingsForCalendar,
        refHistory,
        effectiveNotesForCalendar
      );

      // General institution summary counts (ONLY computed in Admin Bureau mode; filtered by selected group/person if active)
      let dLeaves = 0;
      let dIdariUcretsiz = 0;
      let dIcapSwaps = 0;
      let dShift24 = 0;
      if (isAdminBureauMode) {
        const generalDayNotes = generalSourceNotes.filter((it) => {
          const matchesDate =
            it.date === iso ||
            (it.type === 'Nöbet Değişimi' && it.swapTargetDate?.trim() === iso);
          if (!matchesDate) return false;

          if (calendarGroupIdx === -1 && activeCalendarWorker) {
            const p1 = (it.swapMyPerson || '').trim();
            const p2 = (it.swapWithPerson || '').trim();
            return (
              (Boolean(p1) && isSamePersonNameTR(p1, activeCalendarWorker)) ||
              (it.type === 'Nöbet Değişimi' &&
                Boolean(p2) &&
                isSamePersonNameTR(p2, activeCalendarWorker))
            );
          }

          if (calendarGroupIdx >= 0) {
            if (typeof it.targetGroupIdx === 'number') {
              return it.targetGroupIdx === calendarGroupIdx;
            }
            const p1 = (it.swapMyPerson || '').trim();
            if (p1) {
              const found = allUnitPersonnel.find((p) => isSamePersonNameTR(p.name, p1));
              if (found) return found.groupIdx === calendarGroupIdx;
            }
          }
          return true;
        });

        for (const gn of generalDayNotes) {
          const lower = `${gn.type} ${gn.desc}`.toLocaleLowerCase('tr-TR');
          if (
            gn.type === 'İzin / Rapor' ||
            lower.includes('izin') ||
            lower.includes('idari') ||
            lower.includes('ücretsiz') ||
            lower.includes('ucretsiz') ||
            lower.includes('rapor')
          ) {
            if (gn.date === iso) {
              dLeaves++;
              generalLeaves++;
              if (
                lower.includes('idari') ||
                lower.includes('ücretsiz') ||
                lower.includes('ucretsiz')
              ) {
                dIdariUcretsiz++;
                generalIdariUcretsiz++;
              }
            }
          } else if (gn.type === '24 Saat Nöbet') {
            dShift24++;
            dIcapSwaps++;
            if (gn.date === iso) {
              generalIcapSwaps++;
            }
          } else if (
            gn.type === 'İcap Nöbeti' ||
            gn.type === 'Nöbet Değişimi' ||
            gn.type === 'Ek Nöbet'
          ) {
            dIcapSwaps++;
            if (gn.date === iso) {
              generalIcapSwaps++;
            }
          }
        }
      }

      // Strictly personal plain note belonging ONLY to the active calendar worker on this exact date
      const hasPersonalNote =
        (info.notes || []).some(
          (it) =>
            it.date === iso &&
            it.type !== 'Nöbet Değişimi' &&
            it.type !== 'İzin / Rapor' &&
            it.type !== 'İcap Nöbeti' &&
            it.type !== 'Ek Nöbet' &&
            it.type !== '24 Saat Nöbet' &&
            it.type !== 'Nöbet Boşa Çıkarma'
        );

      let shiftKind: 'none' | 'day' | 'night' | '24h' | 'leave' | 'icap' | 'note' = 'none';
      let shortLabel = '';

      if (info.statusText.startsWith('🟪 İzinli')) {
        shiftKind = 'leave';
        leaveDayList.push(iso);
        const lowerStatus = info.statusText.toLocaleLowerCase('tr-TR');
        shortLabel =
          lowerStatus.includes('idari') || lowerStatus.includes('i̇dari')
            ? 'İDARİ'
            : lowerStatus.includes('ücretsiz') || lowerStatus.includes('ucretsiz')
            ? 'ÜCR.İZ'
            : lowerStatus.includes('rapor') && !lowerStatus.includes('izin / rapor')
            ? 'RAPOR'
            : 'İZİNLİ';
        restC++;
      } else if (info.statusText.startsWith('🟨 İcap Nöbeti')) {
        shiftKind = 'icap';
        const icapCode = info.statusText.includes('(A)')
          ? 'A'
          : info.statusText.includes('(24)')
          ? '24'
          : 'S';
        shortLabel = `İcap (${icapCode})`;
        if (info.dayShift) {
          dayC++;
          hours += info.dayShift.durationHours;
        } else if (info.nightShift) {
          nightC++;
          hours += info.nightShift.durationHours;
        } else {
          restC++;
        }
      } else if (info.statusText.startsWith('🟠 24 Saat Nöbet')) {
        shiftKind = '24h';
        shortLabel = '24 Saat';
        dayC++;
        hours += 24.0;
      } else if (settings.is24HourSystem) {
        if (info.dayShift || info.nightShift) {
          shiftKind = '24h';
          shortLabel = '24s';
          dayC++;
          hours += 24.0;
        } else {
          restC++;
        }
      } else {
        if (info.dayShift) {
          shiftKind = 'day';
          shortLabel = 'Gündüz';
          dayC++;
          hours += info.dayShift.durationHours;
        } else if (info.nightShift) {
          shiftKind = 'night';
          shortLabel = 'Gece';
          nightC++;
          hours += info.nightShift.durationHours;
        } else {
          restC++;
        }
      }

      if (shiftKind === 'none' && hasPersonalNote) {
        shiftKind = 'note';
        shortLabel = 'Not';
      }

      let dayGroupLabel = '-';
      let nightGroupLabel = '-';
      if (isConfigured) {
        const groupQueryNotes = isSecurityNwhMode(settings) ? allNotes || notes : [];
        for (let g = 0; g < settings.numGroups; g++) {
          const gInfo = querySingleDayForGroup(iso, g, settings, refHistory, groupQueryNotes);
          const lbl = formatCompactGroupLabel(g);
          if (gInfo.dayShift) dayGroupLabel = lbl;
          if (gInfo.nightShift) nightGroupLabel = lbl;
        }
      }

      // Tatil ve bayram nöbetleri: gün işaretlenir, tatil gününe denk gelen nöbet saatleri ayrıca toplanır.
      const holidayName = getTurkishOfficialHolidayName(iso) || '';
      if (shiftKind !== 'leave') {
        for (const sh of [info.dayShift, info.nightShift]) {
          if (sh) holidayHrs += holidayOverlapHours(sh.startDT, sh.endDT, calendarYear, calendarMonth);
        }
      }

      cellList.push({
        dayNum: d,
        isoDate: iso,
        shiftKind,
        shortLabel,
        dayGroupLabel,
        nightGroupLabel,
        dayLeaveCount: dLeaves,
        dayIdariUcretsizCount: dIdariUcretsiz,
        dayIcapSwapCount: dIcapSwaps,
        dayShift24Count: dShift24,
        hasPersonalNote,
        isToday: iso === todayISO,
        holidayName,
      });
    }

    while (cellList.length % 7 !== 0) {
      cellList.push({
        dayNum: null,
        isoDate: '',
        shiftKind: 'none',
        shortLabel: '',
        dayGroupLabel: '',
        nightGroupLabel: '',
        dayLeaveCount: 0,
        dayIdariUcretsizCount: 0,
        dayIcapSwapCount: 0,
        dayShift24Count: 0,
        hasPersonalNote: false,
        isToday: false,
        holidayName: '',
      });
    }

    return {
      cells: cellList,
      dayCount: dayC,
      nightCount: nightC,
      restCount: restC,
      totalHours: Math.round(hours),
      holidayHours: Math.round(holidayHrs),
      leaveDates: leaveDayList,
      monthHasHoliday: cellList.some((c) => Boolean(c.holidayName)),
      monthGeneralLeaveDays: generalLeaves,
      monthGeneralIdariUcretsizDays: generalIdariUcretsiz,
      monthGeneralIcapAndSwaps: generalIcapSwaps,
    };
  }, [
    calendarYear,
    calendarMonth,
    calendarGroupIdx,
    activeCalendarWorker,
    allUnitPersonnel,
    settings,
    effectiveSettingsForCalendar,
    effectiveNotesForCalendar,
    refHistory,
    notes,
    allNotes,
    isAdminBureauMode,
    todayISO,
  ]);

  const handleAddToPhoneCalendar = async () => {
    if (addingToCalendar) return;
    setAddingToCalendar(true);
    try {
      const res = await addMonthToPhoneCalendar({
        year: calendarYear,
        month: calendarMonth,
        groupIdx: calendarGroupIdx,
        settings: effectiveSettingsForCalendar,
        refHistory,
        notes: effectiveNotesForCalendar,
      });
      if (res.status !== 'declined') onNotify?.(res.title, res.message);
    } finally {
      setAddingToCalendar(false);
    }
  };

  const buildMonthText = (): string => {
    const lastDay = new Date(calendarYear, calendarMonth, 0).getDate();

    if (isGuestAllGroups) {
      const lines: string[] = [
        `${personBased ? 'Herkes' : 'Tüm gruplar'} - ${MONTH_NAMES_TR[calendarMonth - 1]} ${calendarYear} Nöbet Çizelgesi`,
      ];
      for (let d = 1; d <= lastDay; d++) {
        const iso = `${calendarYear}-${String(calendarMonth).padStart(2, '0')}-${String(d).padStart(
          2,
          '0'
        )}`;
        const dt = new Date(calendarYear, calendarMonth - 1, d);
        const wd = WEEKDAYS[(dt.getDay() + 6) % 7];
        let dayG = '-';
        let nightG = '-';
        const groupQueryNotes = isSecurityNwhMode(settings) ? allNotes || notes : [];
        for (let g = 0; g < settings.numGroups; g++) {
          const gInfo = querySingleDayForGroup(iso, g, settings, refHistory, groupQueryNotes);
          const gName = dutyNameOf(settings, g);
          if (gInfo.dayShift) dayG = gName;
          if (gInfo.nightShift) nightG = gName;
        }
        lines.push(`${trDateFormatter(iso)} ${wd} -> ☀️ Gündüz: ${dayG} | 🌙 Gece: ${nightG}`);
      }
      return lines.join('\n');
    }

    const firstInfo = querySingleDayForGroup(
      `${calendarYear}-${String(calendarMonth).padStart(2, '0')}-01`,
      calendarGroupIdx >= 0 ? calendarGroupIdx : null,
      effectiveSettingsForCalendar,
      refHistory,
      effectiveNotesForCalendar
    );
    const lines: string[] = [
      `${personBased ? activeCalendarWorker || dutyNameOf(settings, calendarGroupIdx) : activeCalendarWorker ? `${activeCalendarWorker} (${firstInfo.groupName})` : firstInfo.groupName} - ${MONTH_NAMES_TR[calendarMonth - 1]} ${calendarYear} Nöbet Listesi`,
    ];

    for (let d = 1; d <= lastDay; d++) {
      const iso = `${calendarYear}-${String(calendarMonth).padStart(2, '0')}-${String(d).padStart(
        2,
        '0'
      )}`;
      const info = querySingleDayForGroup(
        iso,
        calendarGroupIdx >= 0 ? calendarGroupIdx : null,
        effectiveSettingsForCalendar,
        refHistory,
        effectiveNotesForCalendar
      );
      if (info.dayShift || info.nightShift) {
        const dt = new Date(calendarYear, calendarMonth - 1, d);
        const wd = WEEKDAYS[(dt.getDay() + 6) % 7];
        const label = settings.is24HourSystem
          ? '24 Saat'
          : info.dayShift
          ? 'Gündüz'
          : 'Gece';
        lines.push(`${trDateFormatter(iso)} ${wd}: ${label}`);
      }
    }

    lines.push(`Toplam: ${dayCount + nightCount} nöbet (${totalHours} saat)`);

    return lines.join('\n');
  };

  const monthTitle = `${MONTH_NAMES_TR[calendarMonth - 1]} ${calendarYear}`;

  const handleCopyMonthText = async () => {
    if (await copyTextToClipboard(buildMonthText())) {
      setCopiedSchedule(true);
      window.setTimeout(() => setCopiedSchedule(false), 2000);
      onNotify?.('Kopyalandı', `${monthTitle} nöbetlerini istediğin yere yapıştırabilirsin.`);
    } else {
      onNotify?.('Kopyalanamadı', 'Yeniden dene.');
    }
  };

  const handleShareMonth = async () => {
    if (sharing) return;
    setSharing(true);
    try {
      // Eski APK görsel paylaşamaz; aynı listeyi metin olarak paylaşır.
      const ok = isOutdatedApkShell()
        ? (await shareTextOrCopy({ title: `${monthTitle} Nöbet Listesi`, text: buildMonthText() })).ok
        : Boolean(
            screenRef.current &&
              (await shareElement(
                screenRef.current,
                `vardiya-${calendarYear}-${String(calendarMonth).padStart(2, '0')}.png`
              ))
          );
      if (ok) {
        setShareDone(true);
        window.setTimeout(() => setShareDone(false), 2000);
      } else {
        onNotify?.('Paylaşılamadı', 'Takvimin resmi hazırlanamadı. Yeniden dene.');
      }
    } finally {
      setSharing(false);
    }
  };

  const longPressTimerRef = useRef<number | null>(null);
  const longPressTriggeredRef = useRef<boolean>(false);

  const clearLongPressTimer = () => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  // Gün ızgarasında parmakla sağa sola kaydırınca ay değişir; sayfa geçişi ızgaranın dışında kalır.
  const monthGridRef = useRef<HTMLDivElement | null>(null);
  const monthSwipeRef = useRef<{ x: number; y: number; at: number; dx: number; axis: 'x' | 'y' | null } | null>(null);

  const moveMonthGrid = (dx: number, animate: boolean) => {
    const grid = monthGridRef.current;
    if (!grid) return;
    grid.style.transition = animate ? 'transform 180ms ease-out, opacity 180ms ease-out' : 'none';
    grid.style.transform = dx ? `translate3d(${dx}px, 0, 0)` : '';
    grid.style.opacity = dx ? String(Math.max(0.45, 1 - Math.abs(dx) / 420)) : '';
  };

  const monthSwipeHandlers: React.HTMLAttributes<HTMLDivElement> = {
    onTouchStart: (e) => {
      const t = e.touches[0];
      monthSwipeRef.current =
        e.touches.length === 1 ? { x: t.clientX, y: t.clientY, at: Date.now(), dx: 0, axis: null } : null;
    },
    onTouchMove: (e) => {
      const swipe = monthSwipeRef.current;
      if (!swipe) return;
      const dx = e.touches[0].clientX - swipe.x;
      const dy = e.touches[0].clientY - swipe.y;
      if (!swipe.axis) {
        if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
        swipe.axis = Math.abs(dx) > Math.abs(dy) * 1.1 ? 'x' : 'y';
      }
      if (swipe.axis !== 'x') return;
      swipe.dx = dx;
      moveMonthGrid(dx, false);
    },
    onTouchEnd: () => {
      const swipe = monthSwipeRef.current;
      monthSwipeRef.current = null;
      if (swipe?.axis !== 'x') return;
      // Kaydırmanın sonunda parmağın altındaki gün seçilmesin.
      longPressTriggeredRef.current = true;
      const quick = Date.now() - swipe.at < 300 && Math.abs(swipe.dx) > 30;
      if (quick || Math.abs(swipe.dx) > 70) {
        moveMonthGrid(0, false);
        if (swipe.dx < 0) handleNextMonth();
        else handlePrevMonth();
      } else {
        moveMonthGrid(0, true);
      }
    },
    onTouchCancel: () => {
      monthSwipeRef.current = null;
      moveMonthGrid(0, true);
    },
  };

  const handleDayPointerDown = (isoDate: string) => {
    clearLongPressTimer();
    longPressTriggeredRef.current = false;
    longPressTimerRef.current = window.setTimeout(() => {
      longPressTriggeredRef.current = true;
      try {
        if (typeof navigator !== 'undefined' && navigator.vibrate) {
          navigator.vibrate(15);
        }
      } catch {
        // ignore
      }
      onSingleDateChange(isoDate);
      if (isAdminBureauMode) {
        onDutyDateChange(isoDate);
      }
      onDayClick(isoDate);
    }, 420);
  };

  const handleDayPointerUpOrCancel = () => {
    clearLongPressTimer();
  };

  const handleDayShortClick = (isoDate: string) => {
    if (longPressTriggeredRef.current) {
      longPressTriggeredRef.current = false;
      return;
    }
    onSingleDateChange(isoDate);
    if (isAdminBureauMode) {
      onDutyDateChange(isoDate);
    }
  };

  const isConfigured = refHistory && refHistory.length > 0;
  const effectiveGroupIdx = useMemo(
    () =>
      getEffectiveGroupIdxForDate(
        singleQueryDate,
        effectiveSettingsForCalendar,
        refHistory,
        effectiveNotesForCalendar
      ),
    [singleQueryDate, effectiveSettingsForCalendar, refHistory, effectiveNotesForCalendar]
  );
  const selectedDayGroupStatuses = useMemo(
    () =>
      Array.from({ length: settings.numGroups }, (_, i) =>
        querySingleDayForGroup(
          singleQueryDate,
          i,
          effectiveSettingsForCalendar,
          refHistory,
          !isGuestAllGroups && i === effectiveGroupIdx ? effectiveNotesForCalendar : []
        )
      ),
    [
      singleQueryDate,
      settings.numGroups,
      effectiveSettingsForCalendar,
      refHistory,
      isGuestAllGroups,
      effectiveGroupIdx,
      effectiveNotesForCalendar,
    ]
  );

  const selectedDayAdminRecords = useMemo(() => {
    if (!isAdminBureauMode) return [];
    const sourceNotes = allNotes || notes;
    return sourceNotes.filter((it) => {
      const matchesDate =
        it.date === singleQueryDate ||
        (it.type === 'Nöbet Değişimi' && it.swapTargetDate?.trim() === singleQueryDate);
      if (!matchesDate) return false;

      if (calendarGroupIdx === -1 && activeCalendarWorker) {
        const p1 = (it.swapMyPerson || '').trim();
        const p2 = (it.swapWithPerson || '').trim();
        return (
          (Boolean(p1) && isSamePersonNameTR(p1, activeCalendarWorker)) ||
          (it.type === 'Nöbet Değişimi' &&
            Boolean(p2) &&
            isSamePersonNameTR(p2, activeCalendarWorker))
        );
      }

      if (calendarGroupIdx >= 0) {
        if (typeof it.targetGroupIdx === 'number') {
          return it.targetGroupIdx === calendarGroupIdx;
        }
        const p1 = (it.swapMyPerson || '').trim();
        if (p1) {
          const found = allUnitPersonnel.find((p) => isSamePersonNameTR(p.name, p1));
          if (found) return found.groupIdx === calendarGroupIdx;
        }
      }

      if (adminEventFilter !== 'all') {
        const lower = `${it.type} ${it.desc}`.toLocaleLowerCase('tr-TR');
        const isLeave =
          it.type === 'İzin / Rapor' ||
          lower.includes('izin') ||
          lower.includes('idari') ||
          lower.includes('ücretsiz') ||
          lower.includes('ucretsiz') ||
          lower.includes('rapor');
        const isIdariUcretsiz =
          lower.includes('idari') ||
          lower.includes('ücretsiz') ||
          lower.includes('ucretsiz');
        const isIcapSwap =
          it.type === 'İcap Nöbeti' ||
          it.type === 'Nöbet Değişimi' ||
          it.type === 'Ek Nöbet';

        if (adminEventFilter === 'leave' && !isLeave) return false;
        if (adminEventFilter === 'idari_ucretsiz' && !isIdariUcretsiz) return false;
        if (adminEventFilter === 'icap_swap' && !isIcapSwap) return false;
      }

      return true;
    });
  }, [
    isAdminBureauMode,
    allNotes,
    notes,
    singleQueryDate,
    calendarGroupIdx,
    activeCalendarWorker,
    allUnitPersonnel,
    adminEventFilter,
  ]);

  const adminSelectedPersonGroupIdx = useMemo(() => {
    if (calendarGroupIdx >= 0) return calendarGroupIdx;
    if (calendarGroupIdx === -1 && activeCalendarWorker) {
      const found = allUnitPersonnel.find((p) =>
        isSamePersonNameTR(p.name, activeCalendarWorker)
      );
      if (found) return found.groupIdx;
    }
    return -2;
  }, [calendarGroupIdx, activeCalendarWorker, allUnitPersonnel]);

  const filteredAdminPersonnelList = useMemo(() => {
    if (adminSelectedPersonGroupIdx >= 0) {
      return allUnitPersonnel.filter((p) => p.groupIdx === adminSelectedPersonGroupIdx);
    }
    return allUnitPersonnel;
  }, [allUnitPersonnel, adminSelectedPersonGroupIdx]);

  const isLiveTodayActive =
    isCurrentMonth &&
    isLiveDutyMode &&
    isTodaySelected &&
    calendarGroupIdx === -2 &&
    shiftFilter === 'all' &&
    adminEventFilter === 'all';

  const dropdownSelectValue = useMemo(() => {
    if (isGuestAllGroups) return '-2';
    if (
      isAdminBureauMode &&
      calendarGroupIdx === -1 &&
      activeCalendarWorker &&
      allUnitPersonnel.some((p) => isSamePersonNameTR(p.name, activeCalendarWorker))
    ) {
      const matched = allUnitPersonnel.find((p) =>
        isSamePersonNameTR(p.name, activeCalendarWorker)
      );
      if (matched) return `person:${matched.name}`;
    }
    return String(calendarGroupIdx);
  }, [
    isGuestAllGroups,
    isAdminBureauMode,
    calendarGroupIdx,
    activeCalendarWorker,
    allUnitPersonnel,
  ]);

  // Fazla mesai: ayın normal süresiyle nöbet saatini karşılaştırır (yalnız kişisel takvimde)
  const overtime = useMemo(
    () =>
      computeMonthOvertime({
        year: calendarYear,
        month: calendarMonth,
        workedHours: totalHours,
        leaveWorkdays: countWorkdaysAmong(leaveDates),
      }),
    [calendarYear, calendarMonth, totalHours, leaveDates]
  );

  return (
    <div
      ref={screenRef}
      className={`${
        embeddedInAdminHome ? 'w-full gap-2.5' : 'h-full max-h-full w-full [justify-content:safe_center] gap-2 overflow-y-auto no-scrollbar'
      } max-w-[400px] mx-auto flex flex-col items-center`}
    >
      {/* 1. ROUNDED CALENDAR CARD */}
      <div
        onTouchStart={(e) => {
          const t = e.touches[0];
          if (t) {
            dayTouchStartRef.current = { x: t.clientX, y: t.clientY };
          }
        }}
        onTouchMove={(e) => {
          const start = dayTouchStartRef.current;
          const t = e.touches[0];
          if (!start || !t) return;
          if (Math.abs(t.clientX - start.x) > 7 || Math.abs(t.clientY - start.y) > 7) {
            clearLongPressTimer();
          }
        }}
        onTouchEnd={() => {
          dayTouchStartRef.current = null;
          clearLongPressTimer();
        }}
        onTouchCancel={() => {
          dayTouchStartRef.current = null;
          clearLongPressTimer();
        }}
        className={`w-full shrink-0 rounded-3xl border p-3.5 flex flex-col transition relative overflow-hidden ${
          isLight
            ? 'bg-white/95 border-slate-200 shadow-sm'
            : 'bg-[#111622]/90 border-slate-800/90 shadow-lg'
        }`}
      >
        {/* Card Top Header: Row 1 (Full-width Centered Month Switcher) & Row 2+3 (Detailed Filters) */}
        <div className="flex flex-col gap-1.5 mb-2 flex-shrink-0">
          {/* Row 1: Full-Width Centered Month Navigation */}
          <div className="w-full flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={handlePrevMonth}
              className={`w-11 h-11 min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center transition cursor-pointer active:scale-90 no-share shrink-0 ${
                isLight
                  ? 'bg-slate-100 hover:bg-slate-200/80 text-slate-700'
                  : 'bg-slate-900/80 hover:bg-slate-800 text-slate-200'
              }`}
              aria-label="Önceki Ay"
            >
              <ChevronLeft className="w-4 h-4" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => setShowMonthPicker((v) => !v)}
              className={`flex-1 min-h-[44px] py-1 px-3 rounded-xl text-sm sm:text-base font-black tracking-tight text-center truncate transition cursor-pointer whitespace-nowrap ${
                isLight ? 'hover:bg-slate-100 text-slate-900' : 'hover:bg-slate-800/80 text-white'
              }`}
              title="Ay ve yıl seç"
              aria-expanded={showMonthPicker}
            >
              <span key={monthKey} className={`inline-block ${monthSlideClass}`}>
                {MONTH_NAMES_TR[calendarMonth - 1]} {calendarYear}
              </span>
            </button>

            <button
              type="button"
              onClick={handleNextMonth}
              className={`w-11 h-11 min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center transition cursor-pointer active:scale-90 no-share shrink-0 ${
                isLight
                  ? 'bg-slate-100 hover:bg-slate-200/80 text-slate-700'
                  : 'bg-slate-900/80 hover:bg-slate-800 text-slate-200'
              }`}
              aria-label="Sonraki Ay"
            >
              <ChevronRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          {isAdminBureauMode ? (
            /* ADMIN DETAILED FILTER BAR (Institution Switcher + Group + Personnel Selectors & Shift/Record Filter Chips) */
            <div className="flex flex-col gap-1.5 no-share">
              {/* Filter Line 0: Institution Switcher (View & switch all registered institutions right on Admin Calendar) */}
              {allUnits && allUnits.length > 0 && onSelectUnit && (
                <div className="flex items-center gap-1.5 min-w-0">
                  <div
                    className={`flex items-center gap-1.5 flex-1 min-w-0 h-7 px-2 rounded-xl border ${
                      isLight
                        ? 'bg-sky-50/90 border-sky-200 text-sky-900'
                        : 'bg-sky-500/12 border-sky-500/35 text-sky-200'
                    }`}
                  >
                    <Building2 className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                    <select
                      value={activeUnit?.id || ''}
                      onChange={(e) => {
                        const chosen = allUnits.find((u) => u.id === e.target.value);
                        if (chosen) {
                          handleSelectInspectedPerson('');
                          onGroupChange(-2);
                          onSelectUnit(chosen);
                        }
                      }}
                      className={`w-full min-w-0 bg-transparent text-[10.5px] font-extrabold outline-none cursor-pointer truncate ${
                        isLight ? 'text-sky-900' : 'text-sky-100'
                      }`}
                      title="Kurumlar Arası Geçiş Yap"
                    >
                      {!activeUnit && (
                        <option value="" className="bg-slate-900 text-white">
                          Kurum seçin ({allUnits.length} kayıtlı kurum)...
                        </option>
                      )}
                      {allUnits.map((u) => (
                        <option key={u.id} value={u.id} className="bg-slate-900 text-white">
                          {unitLine(u)}
                        </option>
                      ))}
                    </select>
                  </div>
                  <span
                    className={`h-7 px-2 rounded-xl border text-[10px] font-black flex items-center shrink-0 whitespace-nowrap tabular-nums ${
                      isLight
                        ? 'bg-slate-100 border-slate-200 text-slate-600'
                        : 'bg-slate-900/90 border-slate-800 text-slate-300'
                    }`}
                    title="Sistemde kayıtlı toplam kurum sayısı"
                  >
                    {allUnits.length} Kurum
                  </span>
                </div>
              )}

              {/* Filter Line 1: Group Filter + Personnel Filter + Reset/Today Button */}
              <div className="flex items-center gap-1.5 min-w-0">
                {/* 1. Group Scope Filter Dropdown */}
                <select
                  value={String(adminSelectedPersonGroupIdx)}
                  onChange={(e) => {
                    const gVal = parseInt(e.target.value, 10);
                    handleSelectInspectedPerson('');
                    onGroupChange(gVal);
                  }}
                  className={`h-7 px-2 rounded-xl text-[10.5px] font-extrabold border outline-none cursor-pointer transition min-w-0 flex-1 truncate ${
                    adminSelectedPersonGroupIdx === -2 && calendarGroupIdx === -2
                      ? isLight
                        ? 'bg-slate-100 border-slate-300 text-slate-800'
                        : 'bg-slate-900/90 border-slate-700/90 text-slate-200'
                      : isLight
                      ? 'bg-indigo-50 border-indigo-300 text-indigo-700'
                      : 'bg-indigo-500/20 border-indigo-500/40 text-indigo-200'
                  }`}
                  title={personBased ? 'Sıraya göre göster' : 'Gruba göre göster'}
                >
                  <option value="-2" className="bg-slate-900 text-white">
                    {personBased ? 'Herkes' : 'Tüm gruplar'} ({settings.numGroups})
                  </option>
                  {Array.from({ length: settings.numGroups }, (_, i) => (
                    <option key={i} value={String(i)} className="bg-slate-900 text-white">
                      {dutyNameOf(settings, i)}
                    </option>
                  ))}
                </select>

                {/* 2. Personnel Filter Dropdown (Filtered by selected group or all personnel) */}
                <select
                  value={
                    calendarGroupIdx === -1 && activeCalendarWorker
                      ? `person:${activeCalendarWorker}`
                      : ''
                  }
                  onChange={(e) => {
                    const val = e.target.value;
                    if (!val) {
                      handleSelectInspectedPerson('');
                      onGroupChange(
                        adminSelectedPersonGroupIdx >= 0 ? adminSelectedPersonGroupIdx : -2
                      );
                      return;
                    }
                    if (val.startsWith('person:')) {
                      const pName = val.slice('person:'.length);
                      handleSelectInspectedPerson(pName);
                      onGroupChange(-1);
                    }
                  }}
                  className={`h-7 px-2 rounded-xl text-[10.5px] font-extrabold border outline-none cursor-pointer transition min-w-0 flex-[1.25] truncate ${
                    calendarGroupIdx === -1 && activeCalendarWorker
                      ? isLight
                        ? 'bg-rose-50 border-rose-300 text-rose-700'
                        : 'bg-rose-500/20 border-rose-500/45 text-rose-200'
                      : isLight
                      ? 'bg-slate-100 border-slate-300 text-slate-700'
                      : 'bg-slate-900/90 border-slate-700/90 text-slate-300'
                  }`}
                  title="Personele Göre Bireysel Takvim Filtrele"
                >
                  <option value="" className="bg-slate-900 text-white">
                    Tüm Personeller ({filteredAdminPersonnelList.length})
                  </option>
                  {filteredAdminPersonnelList.map((p, idx) => (
                    <option
                      key={`adm-p-${p.groupIdx}-${idx}`}
                      value={`person:${p.name}`}
                      className="bg-slate-900 text-white"
                    >
                      {personBased ? p.name : `${p.name} (${formatCompactGroupLabel(p.groupIdx)})`}
                    </option>
                  ))}
                </select>

                {/* 3. Dedicated "Canlı" (Live Today & Reset) Button in the Calendar Header */}
                <button
                  type="button"
                  onClick={() => {
                    const now = new Date();
                    setShiftFilter('all');
                    setAdminEventFilter('all');
                    handleSelectInspectedPerson('');
                    onGroupChange(-2);
                    onMonthChange(now.getFullYear(), now.getMonth() + 1);
                    onSingleDateChange(toISODate(now));
                    onResetLive();
                  }}
                  className={`h-7 px-2.5 rounded-xl text-[10px] font-black border transition cursor-pointer shrink-0 flex items-center gap-1.5 whitespace-nowrap ${
                    isLiveTodayActive
                      ? isLight
                        ? 'bg-emerald-100 border-emerald-400 text-emerald-800 shadow-2xs'
                        : 'bg-emerald-500/20 border-emerald-500/50 text-emerald-300 shadow-2xs'
                      : 'bg-emerald-600 hover:bg-emerald-500 border-emerald-400 text-white shadow-xs'
                  }`}
                  title="Canlı Nöbet Saatine ve Bugüne Dön"
                >
                  <span className="relative flex h-2 w-2 shrink-0">
                    <span
                      className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${
                        isLiveTodayActive ? 'bg-emerald-400' : 'bg-emerald-200'
                      }`}
                    />
                    <span
                      className={`relative inline-flex rounded-full h-2 w-2 ${
                        isLiveTodayActive ? 'bg-emerald-500' : 'bg-white'
                      }`}
                    />
                  </span>
                  <span>Canlı</span>
                </button>
              </div>

              {/* Filter Line 2: Detailed Shift & Record Type Filter Chips */}
              <div className="flex items-center gap-1 overflow-x-auto no-scrollbar pb-0.5">
                <button
                  type="button"
                  onClick={() => {
                    setShiftFilter('all');
                    setAdminEventFilter('all');
                  }}
                  className={`h-6 px-2 rounded-lg text-[10px] font-extrabold border transition cursor-pointer shrink-0 whitespace-nowrap ${
                    shiftFilter === 'all' && adminEventFilter === 'all'
                      ? isLight
                        ? 'bg-slate-900 border-slate-900 text-white'
                        : 'bg-slate-200 border-white text-slate-950'
                      : isLight
                      ? 'bg-slate-100 border-slate-200 text-slate-600 hover:bg-slate-200'
                      : 'bg-slate-900/80 border-slate-800 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Tümü
                </button>

                <button
                  type="button"
                  onClick={() =>
                    setShiftFilter((prev) => (prev === 'day' ? 'all' : 'day'))
                  }
                  className={`h-6 px-2 rounded-lg text-[10px] font-extrabold border transition cursor-pointer shrink-0 whitespace-nowrap flex items-center gap-1 ${
                    shiftFilter === 'day'
                      ? 'bg-amber-500/25 border-amber-400 text-amber-300'
                      : isLight
                      ? 'bg-slate-100 border-slate-200 text-slate-600 hover:bg-amber-50'
                      : 'bg-slate-900/80 border-slate-800 text-slate-400 hover:text-amber-300'
                  }`}
                >
                  <Sun className="w-3 h-3 shrink-0" aria-hidden="true" />
                  <span>Gündüz</span>
                </button>

                {!settings.is24HourSystem && (
                  <button
                    type="button"
                    onClick={() =>
                      setShiftFilter((prev) => (prev === 'night' ? 'all' : 'night'))
                    }
                    className={`h-6 px-2 rounded-lg text-[10px] font-extrabold border transition cursor-pointer shrink-0 whitespace-nowrap flex items-center gap-1 ${
                      shiftFilter === 'night'
                        ? 'bg-indigo-500/25 border-indigo-400 text-indigo-200'
                        : isLight
                        ? 'bg-slate-100 border-slate-200 text-slate-600 hover:bg-indigo-50'
                        : 'bg-slate-900/80 border-slate-800 text-slate-400 hover:text-indigo-300'
                    }`}
                  >
                    <Moon className="w-3 h-3 shrink-0" aria-hidden="true" />
                    <span>Gece</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() =>
                    setAdminEventFilter((prev) => (prev === 'leave' ? 'all' : 'leave'))
                  }
                  className={`h-6 px-2 rounded-lg text-[10px] font-extrabold border transition cursor-pointer shrink-0 whitespace-nowrap flex items-center gap-1 ${
                    adminEventFilter === 'leave'
                      ? 'bg-purple-600 border-purple-400 text-white'
                      : isLight
                      ? 'bg-slate-100 border-slate-200 text-slate-600 hover:bg-purple-50'
                      : 'bg-slate-900/80 border-slate-800 text-slate-400 hover:text-purple-300'
                  }`}
                >
                  <CalendarOff className="w-3 h-3 shrink-0" aria-hidden="true" />
                  <span>İzin/Rapor</span>
                  {monthGeneralLeaveDays > 0 && (
                    <span className="px-1 rounded bg-purple-500/30 text-[9px] font-black">
                      {monthGeneralLeaveDays}
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() =>
                    setAdminEventFilter((prev) =>
                      prev === 'idari_ucretsiz' ? 'all' : 'idari_ucretsiz'
                    )
                  }
                  className={`h-6 px-2 rounded-lg text-[10px] font-extrabold border transition cursor-pointer shrink-0 whitespace-nowrap flex items-center gap-1 ${
                    adminEventFilter === 'idari_ucretsiz'
                      ? 'bg-fuchsia-600 border-fuchsia-400 text-white'
                      : isLight
                      ? 'bg-slate-100 border-slate-200 text-slate-600 hover:bg-fuchsia-50'
                      : 'bg-slate-900/80 border-slate-800 text-slate-400 hover:text-fuchsia-300'
                  }`}
                >
                  <Landmark className="w-3 h-3 shrink-0" aria-hidden="true" />
                  <span>İdari/Ücretsiz</span>
                  {monthGeneralIdariUcretsizDays > 0 && (
                    <span className="px-1 rounded bg-fuchsia-500/30 text-[9px] font-black">
                      {monthGeneralIdariUcretsizDays}
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() =>
                    setAdminEventFilter((prev) =>
                      prev === 'icap_swap' ? 'all' : 'icap_swap'
                    )
                  }
                  className={`h-6 px-2 rounded-lg text-[10px] font-extrabold border transition cursor-pointer shrink-0 whitespace-nowrap flex items-center gap-1 ${
                    adminEventFilter === 'icap_swap'
                      ? 'bg-amber-500 border-amber-300 text-slate-950'
                      : isLight
                      ? 'bg-slate-100 border-slate-200 text-slate-600 hover:bg-amber-50'
                      : 'bg-slate-900/80 border-slate-800 text-slate-400 hover:text-amber-300'
                  }`}
                >
                  <ArrowLeftRight className="w-3 h-3 shrink-0" aria-hidden="true" />
                  <span>İcap/Değişim</span>
                  {monthGeneralIcapAndSwaps > 0 && (
                    <span className="px-1 rounded bg-amber-500/30 text-[9px] font-black">
                      {monthGeneralIcapAndSwaps}
                    </span>
                  )}
                </button>
              </div>
            </div>
          ) : (
            /* STANDARD PERSONNEL ROW 2: Balanced "Bireysel | Genel" Toggle + Evenly Spaced Action Buttons, plus Full-Width Group/Person Selector below */
            <div className="flex flex-col gap-2 no-share">
              <div className="flex items-center justify-between gap-2">
                {/* Compact Segmented Bireysel / Genel Switcher */}
                <div
                  className={`inline-flex items-center p-0.5 rounded-xl border shrink-0 ${
                    isLight
                      ? 'bg-slate-100 border-slate-200/90'
                      : 'bg-slate-900/90 border-slate-800'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onGroupChange(-1)}
                    aria-pressed={!isGuestAllGroups}
                    className={`h-8 px-3.5 rounded-lg text-[11px] font-extrabold transition-all duration-150 active:scale-95 cursor-pointer flex items-center whitespace-nowrap ${
                      !isGuestAllGroups
                        ? 'bg-rose-600 text-white shadow-2xs'
                        : isLight
                        ? 'text-slate-700 hover:text-slate-950'
                        : 'text-slate-300 hover:text-white'
                    }`}
                    title="Bireysel Nöbet Takvimim"
                  >
                    <span>Bireysel</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onGroupChange(-2)}
                    aria-pressed={isGuestAllGroups}
                    className={`h-8 px-3.5 rounded-lg text-[11px] font-extrabold transition-all duration-150 active:scale-95 cursor-pointer flex items-center whitespace-nowrap ${
                      isGuestAllGroups
                        ? 'bg-rose-600 text-white shadow-2xs'
                        : isLight
                        ? 'text-slate-700 hover:text-slate-950'
                        : 'text-slate-300 hover:text-white'
                    }`}
                    title="Genel (Tüm Gruplar) Nöbet Takvimi"
                  >
                    <span>Genel</span>
                  </button>
                </div>

                {/* Live Green Dot + Export / Copy / Share Evenly Spaced Icon Buttons */}
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      const now = new Date();
                      onMonthChange(now.getFullYear(), now.getMonth() + 1);
                      onSingleDateChange(toISODate(now));
                      onResetLive();
                    }}
                    className={`w-9 h-9 rounded-xl border flex items-center justify-center transition cursor-pointer shrink-0 ${
                      isCurrentMonth && isLiveDutyMode && isTodaySelected
                        ? isLight
                          ? 'bg-emerald-50 border-emerald-400/80'
                          : 'bg-emerald-500/20 border-emerald-400/50'
                        : isLight
                        ? 'bg-slate-50 border-slate-200/80 hover:bg-slate-100'
                        : 'bg-slate-900/70 border-slate-800 hover:bg-slate-800'
                    }`}
                    title="Canlı · Bugüne Dön"
                    aria-label="Canlı Bugüne Dön"
                  >
                    <span className="relative flex h-2.5 w-2.5" aria-hidden="true">
                      {isCurrentMonth && isLiveDutyMode && isTodaySelected && (
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                      )}
                      <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-600" />
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={handleCopyMonthText}
                    className={`w-9 h-9 rounded-xl border flex items-center justify-center transition cursor-pointer shrink-0 ${
                      copiedSchedule
                        ? isLight
                          ? 'bg-emerald-50 border-emerald-300 text-emerald-700'
                          : 'bg-emerald-500/15 border-emerald-500/40 text-emerald-400'
                        : isLight
                        ? 'bg-slate-50 border-slate-200/80 text-slate-600 hover:text-slate-950 hover:bg-slate-100'
                        : 'bg-slate-900/70 border-slate-800 text-slate-300 hover:text-white hover:bg-slate-800'
                    }`}
                    title="Metin Olarak Kopyala"
                    aria-label="Aylık Nöbet Listesini Kopyala"
                  >
                    {copiedSchedule ? <Check className="w-4 h-4" aria-hidden="true" /> : <Copy className="w-4 h-4" aria-hidden="true" />}
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleAddToPhoneCalendar()}
                    disabled={addingToCalendar}
                    className={`w-9 h-9 rounded-xl border flex items-center justify-center transition cursor-pointer shrink-0 ${
                      isLight
                        ? 'bg-slate-50 border-slate-200/80 text-slate-600 hover:text-slate-950 hover:bg-slate-100'
                        : 'bg-slate-900/70 border-slate-800 text-slate-300 hover:text-white hover:bg-slate-800'
                    }`}
                    title="Telefon takvimine ekle"
                    aria-label="Telefon takvimine ekle"
                  >
                    {addingToCalendar ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> : <CalendarPlus className="w-4 h-4" aria-hidden="true" />}
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleShareMonth()}
                    disabled={sharing}
                    className={`w-9 h-9 rounded-xl border flex items-center justify-center transition cursor-pointer shrink-0 ${
                      shareDone
                        ? isLight
                          ? 'bg-emerald-50 border-emerald-300 text-emerald-700'
                          : 'bg-emerald-500/15 border-emerald-500/40 text-emerald-400'
                        : isLight
                        ? 'bg-slate-50 border-slate-200/80 text-slate-600 hover:text-slate-950 hover:bg-slate-100'
                        : 'bg-slate-900/70 border-slate-800 text-slate-300 hover:text-white hover:bg-slate-800'
                    }`}
                    title="Görsel Paylaş"
                    aria-label="Takvim Görselini Paylaş"
                  >
                    {sharing ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> : shareDone ? <Check className="w-4 h-4" aria-hidden="true" /> : <Share2 className="w-4 h-4" aria-hidden="true" />}
                  </button>
                </div>
              </div>

              {/* Clean Full-Width Group / Personnel Selector Dropdown when in Bireysel mode */}
              {!isGuestAllGroups && (
                <select
                  value={dropdownSelectValue}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (val.startsWith('person:')) {
                      const pName = val.slice('person:'.length);
                      handleSelectInspectedPerson(pName);
                      onGroupChange(-1);
                      return;
                    }
                    onGroupChange(parseInt(val, 10));
                  }}
                  className={`w-full h-8 px-3 rounded-xl text-xs font-bold border outline-none cursor-pointer transition truncate ${
                    isLight
                      ? 'bg-rose-50/90 border-rose-200 text-rose-700'
                      : 'bg-rose-500/15 border-rose-500/30 text-rose-200'
                  }`}
                >
                  <option value="-1" className="bg-slate-900 text-white">
                    {settings.activeWorkerName || (personBased ? 'Ben' : 'Grubum')}
                  </option>
                  <optgroup label={personBased ? 'Öteki kişiler' : 'Diğer gruplar'} className="bg-slate-900 text-white">
                    {Array.from({ length: settings.numGroups }, (_, i) => (
                      <option key={i} value={String(i)} className="bg-slate-900 text-white">
                        {dutyNameOf(settings, i)}
                      </option>
                    ))}
                  </optgroup>
                </select>
              )}
            </div>
          )}
        </div>

        {/* Quick 12-Month Grid Overlay Popover when Month Title is tapped (opens on top without shifting layout) */}
        {showMonthPicker && (
          <>
            <div
              className="fixed inset-0 z-40"
              onClick={() => setShowMonthPicker(false)}
            />
            <div
              className={`absolute top-12 left-3 right-3 z-50 p-3 rounded-2xl border shadow-2xl backdrop-blur-md animate-fade-in no-share ${
                isLight
                  ? 'bg-white/98 border-slate-300 text-slate-900 shadow-slate-900/20'
                  : 'bg-[#0b0f19]/98 border-slate-700 text-white shadow-black/70'
              }`}
            >
              <div className="flex items-center justify-between mb-2 px-1">
                <button
                  type="button"
                  onClick={() => onMonthChange(calendarYear - 1, calendarMonth)}
                  aria-label={`${calendarYear - 1} yılına geç`}
                  className={`min-h-[40px] px-3.5 rounded-xl text-xs font-extrabold cursor-pointer ${
                    isLight
                      ? 'bg-slate-100 hover:bg-slate-200 text-slate-800'
                      : 'bg-slate-800 hover:bg-slate-700 text-white'
                  }`}
                >
                  ‹ {calendarYear - 1}
                </button>
                <span className="text-xs font-black">{calendarYear} Yılı</span>
                <button
                  type="button"
                  onClick={() => onMonthChange(calendarYear + 1, calendarMonth)}
                  aria-label={`${calendarYear + 1} yılına geç`}
                  className={`min-h-[40px] px-3.5 rounded-xl text-xs font-extrabold cursor-pointer ${
                    isLight
                      ? 'bg-slate-100 hover:bg-slate-200 text-slate-800'
                      : 'bg-slate-800 hover:bg-slate-700 text-white'
                  }`}
                >
                  {calendarYear + 1} ›
                </button>
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {MONTH_NAMES_TR.map((mName, mIdx) => {
                  const activeM = mIdx + 1 === calendarMonth;
                  return (
                    <button
                      key={mName}
                      type="button"
                      onClick={() => {
                        onMonthChange(calendarYear, mIdx + 1);
                        setShowMonthPicker(false);
                      }}
                      aria-pressed={activeM}
                      className={`min-h-[40px] py-2 rounded-xl text-xs font-extrabold transition cursor-pointer ${
                        activeM
                          ? 'bg-rose-600 text-white shadow-xs'
                          : isLight
                          ? 'bg-slate-100 hover:bg-slate-200 text-slate-800'
                          : 'bg-slate-900 hover:bg-slate-800 text-slate-300'
                      }`}
                    >
                      {mName}
                    </button>
                  );
                })}
              </div>
            </div>
          </>
        )}

        {/* Weekday Header */}
        <div
          className={`grid grid-cols-7 gap-1 text-center pb-1.5 mb-1.5 border-b flex-shrink-0 ${
            isLight ? 'border-slate-200/80' : 'border-slate-800/80'
          }`}
        >
          {WEEKDAYS.map((wd, i) => (
            <div
              key={wd}
              className={`text-[11px] font-extrabold uppercase tracking-wider ${
                i >= 5
                  ? isLight
                    ? 'text-rose-700'
                    : 'text-rose-300'
                  : isLight
                  ? 'text-slate-600'
                  : 'text-slate-300'
              }`}
            >
              {wd}
            </div>
          ))}
        </div>

        {/* Fixed-Height Vertically Centered Day Grid Container */}
        <div
          ref={monthGridRef}
          data-no-swipe
          {...monthSwipeHandlers}
          className={`${
            embeddedInAdminHome ? 'min-h-[268px] sm:min-h-[276px]' : 'h-[306px] sm:h-[318px] [@media(max-height:800px)]:h-auto'
          } w-full flex flex-col justify-center touch-pan-y`}
        >
          <div key={monthKey} className={`w-full grid grid-cols-7 gap-1 ${monthSlideClass}`}>
            {cells.map((cell, idx) => {
              // Seçili gün, hiçbir nöbet rengiyle karışmayan nötr ve kalın bir çerçeveyle gösterilir.
              const selectedDayRingClass = isLight
                ? 'ring-2 ring-slate-900 border-slate-900'
                : 'ring-2 ring-white border-white';
              const cellHeightClass = embeddedInAdminHome
                ? 'h-[44px] min-h-[44px]'
                : 'h-[46px] sm:h-[48px] min-h-[44px] [@media(max-height:800px)]:h-[44px]';
              if (!cell.dayNum) {
                return (
                  <div
                    key={`empty-${idx}`}
                    className={`${cellHeightClass} rounded-xl border border-transparent ${
                      isLight ? 'bg-slate-50/40' : 'bg-slate-900/20'
                    }`}
                  />
                );
              }

              const isSelectedDay = cell.isoDate === singleQueryDate;
              const matchesAdminEventFilter =
                !isAdminBureauMode ||
                adminEventFilter === 'all' ||
                (adminEventFilter === 'leave' && cell.dayLeaveCount > 0) ||
                (adminEventFilter === 'idari_ucretsiz' && cell.dayIdariUcretsizCount > 0) ||
                (adminEventFilter === 'icap_swap' && cell.dayIcapSwapCount > 0);

              // MODE A: MISAFIR / TÜM GRUPLAR SPLIT CELL VIEW (Top: Morning Group, Bottom: Night Group)
              if (isGuestAllGroups) {
                const dimMorning = shiftFilter === 'night';
                const dimNight = shiftFilter === 'day';

                return (
                  <button
                    key={cell.isoDate}
                    type="button"
                    aria-label={`${trDateFormatter(cell.isoDate)}${
                      cell.holidayName ? ` (${cell.holidayName})` : ''
                    } - Gündüz ${cell.dayGroupLabel}, Gece ${cell.nightGroupLabel}`}
                    title={cell.holidayName || undefined}
                    aria-pressed={isSelectedDay}
                    onPointerDown={() => handleDayPointerDown(cell.isoDate)}
                    onPointerUp={handleDayPointerUpOrCancel}
                    onPointerLeave={handleDayPointerUpOrCancel}
                    onPointerCancel={handleDayPointerUpOrCancel}
                    onContextMenu={(e) => e.preventDefault()}
                    onClick={() => handleDayShortClick(cell.isoDate)}
                    className={`relative ${cellHeightClass} rounded-xl border flex flex-col overflow-hidden transition cursor-pointer ${
                      isLight
                        ? 'bg-slate-100 border-slate-200/90'
                        : 'bg-[#0c101a] border-slate-800/90'
                    } ${
                      cell.isToday
                        ? 'ring-2 ring-sky-500 border-sky-500 shadow-[0_0_10px_rgba(14,165,233,0.25)]'
                        : isSelectedDay
                        ? selectedDayRingClass
                        : adminEventFilter !== 'all' && matchesAdminEventFilter
                        ? 'ring-1.5 ring-purple-400 border-purple-400'
                        : ''
                    } ${
                      adminEventFilter !== 'all' && !matchesAdminEventFilter
                        ? 'opacity-35'
                        : 'opacity-100'
                    }`}
                  >
                    {/* Top Mini Day Number Header + General Leave/Event Indicator */}
                    <div
                      className={`h-[13px] w-full px-1 flex items-center justify-between shrink-0 ${
                        cell.isToday
                          ? isLight
                            ? 'bg-sky-100 text-sky-900'
                            : 'bg-sky-500/20 text-sky-200'
                          : isLight
                          ? 'bg-slate-200/70 text-slate-800'
                          : 'bg-slate-900/90 text-slate-200'
                      }`}
                    >
                      <span className="text-[10px] font-black leading-none mx-auto tabular-nums">
                        {cell.holidayName && (
                          <Star
                            className={`inline-block w-2 h-2 mr-px align-baseline fill-current ${
                              isLight ? 'text-amber-600' : 'text-amber-300'
                            }`}
                            aria-hidden="true"
                          />
                        )}
                        {cell.dayNum}
                      </span>
                      {isAdminBureauMode && cell.dayShift24Count > 0 ? (
                        <span
                          className="px-0.5 rounded bg-orange-500 text-white text-[8px] font-black leading-none shrink-0"
                          title={`${cell.dayShift24Count} personel 24 Saat Nöbet`}
                        >
                          24s
                        </span>
                      ) : isAdminBureauMode && cell.dayLeaveCount > 0 ? (
                        <span
                          className={`px-0.5 rounded text-white text-[8px] font-black leading-none shrink-0 ${
                            cell.dayIdariUcretsizCount > 0 ? 'bg-fuchsia-600' : 'bg-purple-600'
                          }`}
                          title={`${cell.dayLeaveCount} personel izinli/raporlu`}
                        >
                          {cell.dayLeaveCount}İ
                        </span>
                      ) : isAdminBureauMode && cell.dayIcapSwapCount > 0 ? (
                        <span
                          className="px-0.5 rounded bg-amber-500 text-slate-950 text-[8px] font-black leading-none shrink-0"
                          title={`${cell.dayIcapSwapCount} icap/değişim kaydı`}
                        >
                          {cell.dayIcapSwapCount}D
                        </span>
                      ) : null}
                    </div>

                    {/* Upper Split Half: Sabah / Gündüz Group */}
                    <div
                      className={`flex-1 w-full flex items-center justify-center gap-0.5 px-0.5 transition ${
                        isLight
                          ? 'bg-amber-100/85 text-amber-900'
                          : 'bg-amber-500/20 text-amber-300'
                      } ${dimMorning ? 'opacity-35' : 'opacity-100'}`}
                    >
                      <Sun className="w-2.5 h-2.5 shrink-0" aria-hidden="true" />
                      <span className="text-[9.5px] font-extrabold leading-[1.3] tracking-tight truncate">
                        {cell.dayGroupLabel}
                      </span>
                    </div>

                    {/* Lower Split Half: Gece / Akşam Group */}
                    <div
                      className={`flex-1 w-full flex items-center justify-center gap-0.5 px-0.5 border-t transition ${
                        isLight
                          ? 'bg-indigo-100/85 text-indigo-900 border-indigo-200/60'
                          : 'bg-indigo-500/25 text-indigo-200 border-white/5'
                      } ${dimNight ? 'opacity-35' : 'opacity-100'}`}
                    >
                      <Moon className="w-2.5 h-2.5 shrink-0" aria-hidden="true" />
                      <span className="text-[9.5px] font-extrabold leading-[1.3] tracking-tight truncate">
                        {cell.nightGroupLabel}
                      </span>
                    </div>
                  </button>
                );
              }

              // MODE B: SINGLE GROUP OR INDIVIDUAL PERSONNEL VIEW
              const isDimmed =
                (shiftFilter === 'day' && cell.shiftKind !== 'day' && cell.shiftKind !== '24h') ||
                (shiftFilter === 'night' && cell.shiftKind !== 'night') ||
                (adminEventFilter !== 'all' && !matchesAdminEventFilter);

              let cellStyle = isLight
                ? 'bg-slate-100/70 hover:bg-slate-200/70 border-slate-200/60 text-slate-600'
                : 'bg-slate-900/50 hover:bg-slate-800/70 border-slate-800/60 text-slate-400';
              let badgeColor = '';

              if (cell.shiftKind === 'leave') {
                cellStyle = 'bg-[#7e22ce] hover:bg-purple-600 border-purple-400 text-white';
                badgeColor = 'text-purple-100 font-black';
              } else if (cell.shiftKind === 'icap') {
                cellStyle = 'bg-[#fef08a] hover:bg-[#fde047] border-amber-500 text-slate-950';
                badgeColor = 'text-slate-950 font-black';
              } else if (cell.shiftKind === 'day') {
                cellStyle = isLight
                  ? 'bg-amber-50 hover:bg-amber-100/80 border-amber-300 text-amber-950'
                  : 'bg-amber-500/30 hover:bg-amber-500/40 border-amber-400 text-white';
                badgeColor = isLight ? 'text-amber-700' : 'text-amber-200';
              } else if (cell.shiftKind === 'night') {
                cellStyle = isLight
                  ? 'bg-indigo-50 hover:bg-indigo-100/80 border-indigo-300 text-indigo-950'
                  : 'bg-indigo-500/35 hover:bg-indigo-500/45 border-indigo-400 text-white';
                badgeColor = isLight ? 'text-indigo-700' : 'text-indigo-200';
              } else if (cell.shiftKind === '24h') {
                const isExplicit24 = cell.shortLabel === '24 Saat';
                cellStyle = isExplicit24
                  ? isLight
                    ? 'bg-orange-100 hover:bg-orange-200/80 border-orange-400 text-orange-950'
                    : 'bg-orange-500/30 hover:bg-orange-500/40 border-orange-400 text-white'
                  : isLight
                  ? 'bg-indigo-50 hover:bg-indigo-100/80 border-indigo-300 text-indigo-950'
                  : 'bg-indigo-500/35 hover:bg-indigo-500/45 border-indigo-400 text-white';
                badgeColor = isExplicit24
                  ? isLight
                    ? 'text-orange-800 font-black'
                    : 'text-orange-300 font-black'
                  : isLight
                  ? 'text-indigo-700'
                  : 'text-indigo-200';
              } else if (cell.shiftKind === 'note') {
                cellStyle = isLight
                  ? 'bg-sky-50/90 hover:bg-sky-100/80 border-sky-300 text-sky-950'
                  : 'bg-sky-500/20 hover:bg-sky-500/30 border-sky-400/70 text-sky-50';
                badgeColor = isLight ? 'text-sky-700' : 'text-sky-200';
              }

              const modeBStatusText = cell.shortLabel || 'İstirahat';

              return (
                <button
                  key={cell.isoDate}
                  type="button"
                  aria-label={`${trDateFormatter(cell.isoDate)}${
                    cell.holidayName ? ` (${cell.holidayName})` : ''
                  } - ${modeBStatusText}`}
                  title={cell.holidayName || undefined}
                  aria-pressed={isSelectedDay}
                  onPointerDown={() => handleDayPointerDown(cell.isoDate)}
                  onPointerUp={handleDayPointerUpOrCancel}
                  onPointerLeave={handleDayPointerUpOrCancel}
                  onPointerCancel={handleDayPointerUpOrCancel}
                  onContextMenu={(e) => e.preventDefault()}
                  onClick={() => handleDayShortClick(cell.isoDate)}
                  className={`relative ${cellHeightClass} px-0.5 rounded-xl border flex flex-col items-center justify-center gap-0.5 overflow-hidden transition cursor-pointer ${cellStyle} ${
                    cell.isToday
                      ? 'ring-2 ring-sky-500 border-sky-500 shadow-[0_0_10px_rgba(14,165,233,0.25)]'
                      : isSelectedDay
                      ? selectedDayRingClass
                      : ''
                  } ${
                    cell.hasPersonalNote && cell.shiftKind !== 'note'
                      ? 'border-b-2 border-b-sky-400'
                      : ''
                  } ${isDimmed ? 'opacity-35' : 'opacity-100'}`}
                >
                  {cell.holidayName && (
                    <Star
                      aria-hidden="true"
                      className={`absolute top-1 right-1 w-2 h-2 fill-current ${
                        cell.shiftKind === 'leave'
                          ? 'text-amber-200'
                          : cell.shiftKind === 'icap'
                          ? 'text-amber-800'
                          : isLight
                          ? 'text-amber-600'
                          : 'text-amber-300'
                      }`}
                    />
                  )}
                  {/* Day Number */}
                  <span
                    className={`text-[13px] leading-none tabular-nums ${
                      cell.isToday
                        ? cell.shiftKind === 'leave' || cell.shiftKind === 'icap'
                          ? 'font-black'
                          : isLight
                          ? 'font-black text-sky-800'
                          : 'font-black text-sky-300'
                        : cell.shiftKind !== 'none'
                        ? 'font-extrabold'
                        : 'font-semibold'
                    }`}
                  >
                    {cell.dayNum}
                  </span>

                  {/* Nöbet etiketi: renk dışında yazıyla da ayırt edilir */}
                  {cell.shortLabel ? (
                    <span
                      className={`text-[10px] sm:text-[11px] font-bold tracking-tight leading-[1.3] max-w-full truncate ${badgeColor}`}
                    >
                      {getCellDisplayLabel(cell.shortLabel)}
                    </span>
                  ) : (
                    <span
                      className={`text-[10px] font-semibold leading-none ${
                        isLight ? 'text-slate-600' : 'text-slate-400'
                      }`}
                    >
                      İst.
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Selected Day Special Records Summary Strip at Bottom of Calendar Card (İzinli, İdari/Ücretsiz, Değişim, İcap Personnel) */}
        {isAdminBureauMode && (
          <div
            className={`mt-1.5 pt-1.5 border-t min-h-[26px] flex items-center gap-1.5 overflow-x-auto no-scrollbar ${
              isLight ? 'border-slate-200/80' : 'border-slate-800/80'
            }`}
          >
            <span
              className={`text-[9.5px] font-black shrink-0 tabular-nums ${
                isLight ? 'text-slate-700' : 'text-slate-300'
              }`}
            >
              {trDateFormatter(singleQueryDate)}:
            </span>
            {selectedDayAdminRecords.length > 0 ? (
              selectedDayAdminRecords.map((rec, rIdx) => {
                const lower = `${rec.type} ${rec.desc}`.toLocaleLowerCase('tr-TR');
                const isIdariUcretsiz =
                  lower.includes('idari') ||
                  lower.includes('ücretsiz') ||
                  lower.includes('ucretsiz');
                const isLeave =
                  rec.type === 'İzin / Rapor' ||
                  lower.includes('izin') ||
                  isIdariUcretsiz ||
                  lower.includes('rapor');
                const isSwap = rec.type === 'Nöbet Değişimi';
                const label =
                  isSwap && rec.swapWithPerson
                    ? `${rec.swapMyPerson} ⇄ ${rec.swapWithPerson}`
                    : `${rec.swapMyPerson || ''} (${rec.desc || rec.type})`;
                return (
                  <span
                    key={`${rec.id}-${rIdx}`}
                    className={`px-1.5 py-0.5 rounded-md text-[9px] font-extrabold shrink-0 whitespace-nowrap border ${
                      isIdariUcretsiz
                        ? isLight
                          ? 'bg-fuchsia-100 border-fuchsia-300 text-fuchsia-800'
                          : 'bg-fuchsia-500/20 border-fuchsia-500/40 text-fuchsia-200'
                        : isLeave
                        ? isLight
                          ? 'bg-purple-100 border-purple-300 text-purple-800'
                          : 'bg-purple-500/20 border-purple-500/40 text-purple-200'
                        : isSwap
                        ? isLight
                          ? 'bg-sky-100 border-sky-300 text-sky-800'
                          : 'bg-sky-500/20 border-sky-500/40 text-sky-200'
                        : isLight
                        ? 'bg-amber-100 border-amber-300 text-amber-800'
                        : 'bg-amber-500/20 border-amber-500/40 text-amber-200'
                    }`}
                  >
                    {label}
                  </span>
                );
              })
            ) : (
              <span
                className={`text-[9.5px] font-semibold truncate ${
                  isLight ? 'text-slate-600' : 'text-slate-300'
                }`}
              >
                İzin, değişim veya icap kaydı bulunmuyor
              </span>
            )}
          </div>
        )}
      </div>

      {!isConfigured && (
        <div
          className={`w-full rounded-2xl border px-3.5 py-2.5 flex items-center justify-between gap-3 flex-shrink-0 ${
            isLight
              ? 'bg-amber-50 border-amber-300 text-amber-950'
              : 'bg-amber-500/12 border-amber-500/35 text-amber-100'
          }`}
        >
          <div className="min-w-0">
            <div className="text-xs font-extrabold">Henüz nöbet çizelgesi yok</div>
            <div className="text-[11px] opacity-85">
              Aylık takvimin dolması için başlangıç nöbetini ekleyin.
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              if (isAdminBureauMode && onOpenBureauModal) {
                onOpenBureauModal('shifts');
              } else {
                onOpenRosterTable();
              }
            }}
            className="min-h-[44px] px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-extrabold whitespace-nowrap shrink-0 transition cursor-pointer"
          >
            Çizelge ekle
          </button>
        </div>
      )}

      {/* 2. FIVE GROUP STATUS CARDS FOR THE SELECTED DAY (Admin mode only — removed on Personnel Calendar) */}
      {isAdminBureauMode && (
      <div className="w-full flex-shrink-0 relative z-40">
        <div
          className="grid gap-1.5"
          style={{
            gridTemplateColumns: `repeat(${Math.min(5, settings.numGroups)}, minmax(0, 1fr))`,
          }}
        >
          {selectedDayGroupStatuses.map((gInfo, i) => {
            const isPopupOpen = inspectedGroupPopupIdx === i;
            const isHighlighted =
              isPopupOpen ||
              (calendarGroupIdx >= 0
                ? i === calendarGroupIdx
                : isGuestAllGroups
                ? Boolean(gInfo.dayShift || gInfo.nightShift)
                : i === effectiveGroupIdx);

            let statusLabel = 'İstirahat';
            let StatusIcon = Sofa;
            let cardBgClass = isLight
              ? 'bg-slate-100/95 border-slate-200/90 text-slate-700'
              : 'bg-[#101521]/95 border-slate-800/90 text-slate-300';
            let labelColorClass = isLight ? 'text-slate-700' : 'text-slate-300';

            if (isConfigured) {
              if (gInfo.statusText.startsWith('🟪 İzinli')) {
                statusLabel = 'İzinli';
                StatusIcon = CalendarOff;
                cardBgClass = isLight
                  ? 'bg-purple-50/95 border-purple-300'
                  : 'bg-purple-950/60 border-purple-500/45';
                labelColorClass = isLight ? 'text-purple-800' : 'text-purple-200';
              } else if (gInfo.statusText.startsWith('🟨 İcap Nöbeti')) {
                statusLabel = gInfo.nightShift ? 'İcap (A)' : 'İcap (S)';
                StatusIcon = PhoneCall;
                cardBgClass = isLight
                  ? 'bg-amber-50/95 border-amber-300'
                  : 'bg-amber-950/50 border-amber-500/45';
                labelColorClass = isLight ? 'text-amber-800' : 'text-amber-200';
              } else if (gInfo.nightShift) {
                statusLabel = 'Gece';
                StatusIcon = Moon;
                cardBgClass = isLight
                  ? 'bg-indigo-50/95 border-indigo-300'
                  : 'bg-[#13162b]/95 border-indigo-500/40';
                labelColorClass = isLight ? 'text-indigo-800' : 'text-indigo-200';
              } else if (gInfo.dayShift) {
                statusLabel = settings.is24HourSystem ? '24 Saat' : 'Gündüz';
                StatusIcon = settings.is24HourSystem ? AlarmClock : Sun;
                cardBgClass = isLight
                  ? 'bg-amber-50/95 border-amber-300'
                  : 'bg-[#1f1912]/95 border-amber-500/45';
                labelColorClass = isLight ? 'text-amber-800' : 'text-amber-200';
              } else if (gInfo.morningCarryover) {
                statusLabel = 'Sabah çıkış';
                StatusIcon = Sunrise;
                cardBgClass = isLight
                  ? 'bg-sky-50/95 border-sky-300'
                  : 'bg-[#0f1d27]/95 border-sky-500/45';
                labelColorClass = isLight ? 'text-sky-800' : 'text-sky-200';
              }
            }

            const highlightFrameClass = isHighlighted
              ? 'border-2 !border-[var(--highlight-border,var(--accent))] ring-1 ring-[var(--highlight-ring,var(--accent-soft))] [box-shadow:var(--highlight-shadow,0_0_15px_var(--accent-soft))]'
              : 'border';

            const rawName = dutyNameOf(settings, i);
            const shortHeader =
              rawName === `${i + 1}. Grup` ? `${i + 1}` : rawName.replace('. Grup', '');

            return (
              <button
                key={i}
                type="button"
                aria-label={`${rawName} - ${statusLabel}`}
                aria-expanded={isPopupOpen}
                onClick={() =>
                  setInspectedGroupPopupIdx((prev) => (prev === i ? null : i))
                }
                className={`py-1.5 px-1 rounded-2xl flex flex-col items-center justify-between min-w-[44px] ${
                  embeddedInAdminHome ? 'min-h-[50px] sm:min-h-[54px]' : 'min-h-[70px]'
                } transition cursor-pointer ${cardBgClass} ${highlightFrameClass}`}
              >
                <span
                  className={`text-xs font-extrabold leading-[1.3] truncate max-w-full ${
                    isHighlighted
                      ? 'text-[var(--highlight-text,var(--accent))]'
                      : isLight
                      ? 'text-slate-800'
                      : 'text-white'
                  }`}
                >
                  {shortHeader}
                </span>

                <StatusIcon className={`w-5 h-5 my-0.5 shrink-0 ${labelColorClass}`} aria-hidden="true" />

                <span
                  className={`text-[9px] sm:text-[9.5px] font-bold leading-none tracking-tighter whitespace-nowrap max-w-full ${labelColorClass}`}
                >
                  {statusLabel}
                </span>
              </button>
            );
          })}
        </div>

        {/* Floating Group Personnel Popover (Opens on top of the calendar without shifting the page or altering calendar filters) */}
        {inspectedGroupPopupIdx !== null && inspectedGroupPopupIdx < settings.numGroups && (() => {
          const selGroupInfo = querySingleDayForGroup(
            singleQueryDate,
            inspectedGroupPopupIdx,
            settings,
            refHistory,
            []
          );
          const effDateISO = selGroupInfo.dayShift
            ? singleQueryDate
            : selGroupInfo.nightShift
            ? singleQueryDate
            : selGroupInfo.morningCarryover
            ? toISODate(selGroupInfo.morningCarryover.startDT)
            : singleQueryDate;
          const effShiftType: 'GUNDUZ' | 'AKSAM' | null = selGroupInfo.dayShift
            ? 'GUNDUZ'
            : selGroupInfo.nightShift
            ? 'AKSAM'
            : selGroupInfo.morningCarryover
            ? 'AKSAM'
            : null;

          const { memberItems } = getEffectiveGroupMembersForShift(
            effDateISO,
            inspectedGroupPopupIdx,
            effShiftType,
            settings,
            refHistory,
            allNotes || notes,
            settings.activeWorkerName
          );

          const groupStatusBadge = selGroupInfo.nightShift
            ? 'Gece Nöbeti'
            : selGroupInfo.dayShift
            ? 'Gündüz Nöbeti'
            : selGroupInfo.morningCarryover
            ? 'Sabah Çıkışı'
            : 'İstirahat';

          return (
            <>
              <div
                className="fixed inset-0 z-40"
                onClick={() => setInspectedGroupPopupIdx(null)}
              />
              <div
                className={`absolute left-0 right-0 bottom-full mb-2 z-50 p-3 rounded-2xl border shadow-2xl backdrop-blur-md animate-fade-in flex flex-col gap-2 ${
                  isLight
                    ? 'bg-white/98 border-slate-300 text-slate-900 shadow-slate-900/20'
                    : 'bg-[#0b0f19]/98 border-slate-700 text-white shadow-black/75'
                }`}
              >
                <div className="flex items-center justify-between gap-2 border-b pb-1.5 border-slate-500/20">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <Users className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span className="text-xs font-extrabold truncate text-[var(--highlight-text,var(--accent))]">
                      {personBased ? dutyNameOf(settings, inspectedGroupPopupIdx) : `${groupLabelOf(settings, inspectedGroupPopupIdx)} personeli`}
                    </span>
                    <span className="px-1.5 py-0.5 rounded-md bg-slate-500/15 text-[9.5px] font-bold shrink-0">
                      {groupStatusBadge}
                    </span>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    {onOpenBureauModal && (
                      <button
                        type="button"
                        onClick={() => {
                          setInspectedGroupPopupIdx(null);
                          onOpenBureauModal('personnel');
                        }}
                        className="text-[10.5px] font-bold text-indigo-400 hover:text-indigo-300 px-2 py-0.5 rounded-lg bg-indigo-500/15 cursor-pointer"
                      >
                        Düzenle
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setInspectedGroupPopupIdx(null)}
                      aria-label="Kapat"
                      className="min-w-[32px] min-h-[32px] flex items-center justify-center text-[11px] font-bold text-slate-400 hover:text-rose-400 px-1.5 py-0.5 rounded-lg cursor-pointer"
                    >
                      <X className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                {memberItems.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto pr-0.5">
                    {memberItems.map((item, idx) => (
                      <span
                        key={`${item.name}-${idx}`}
                        className={`px-2.5 py-1 rounded-xl text-[11px] font-semibold leading-snug break-words flex items-center gap-1 border ${
                          item.isSwappedIn
                            ? isLight
                              ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                              : 'bg-emerald-950/75 text-emerald-200 border-emerald-500/40'
                            : item.isExtraShift || item.isIcap
                            ? isLight
                              ? 'bg-amber-50 text-amber-900 border-amber-300'
                              : 'bg-amber-950/75 text-amber-200 border-amber-500/40'
                            : isLight
                            ? 'bg-slate-100 text-slate-800 border-slate-200/80'
                            : 'bg-slate-800/90 text-slate-100 border-slate-700/70'
                        }`}
                      >
                        {item.isSwappedIn && <ArrowLeftRight className="w-3 h-3 shrink-0" aria-hidden="true" />}
                        {item.isExtraShift && <Plus className="w-3 h-3 shrink-0" aria-hidden="true" />}
                        {item.isIcap && <PhoneCall className="w-3 h-3 shrink-0" aria-hidden="true" />}
                        <span>{item.name}</span>
                        {item.isSwappedIn && item.replacedName && (
                          <span className="text-[10px] opacity-75 font-medium">
                            ({item.replacedName} yerine)
                          </span>
                        )}
                      </span>
                    ))}
                  </div>
                ) : (
                  <div className="text-xs text-slate-400 py-1">
                    {personBased ? 'Bu sırada kimse yok.' : 'Bu grupta kimse yok.'}
                  </div>
                )}
              </div>
            </>
          );
        })()}
      </div>
      )}

      {/* 3. PROMINENT FULL-WIDTH MONTHLY ROSTER TABLE BUTTON + HARMONIOUS ADMIN PANEL & SETTINGS BUTTONS BELOW IT */}
      <div className="w-full min-w-0 flex-shrink-0 flex flex-col gap-1.5 relative z-30 no-share">
        <button
          type="button"
          onClick={onOpenRosterTable}
          className={`w-full ${
            embeddedInAdminHome ? 'h-9.5' : 'h-11'
          } px-4 rounded-2xl border text-xs sm:text-sm font-black tracking-wide flex items-center justify-center gap-2 shadow-md transition cursor-pointer active:scale-[0.99] whitespace-nowrap ${
            isLight
              ? 'bg-indigo-600 border-indigo-500 text-white hover:bg-indigo-500 shadow-indigo-500/20'
              : 'bg-gradient-to-r from-indigo-600 to-blue-600 border-indigo-400/50 text-white hover:from-indigo-500 hover:to-blue-500 shadow-indigo-950/50'
          }`}
          title="Tüm Gruplar ve Personeller Aylık Resmi Nöbet Çizelgesi Tablosu"
        >
          <Table2 className="w-4 h-4 shrink-0" />
          <span className="truncate">AYLIK NÖBET ÇİZELGESİ TABLOSUNU AÇ</span>
        </button>

        {!isAdminBureauMode && (
          <button
            type="button"
            onClick={() => onDayClick(singleQueryDate)}
            className={`w-full h-11 px-4 rounded-2xl border text-sm font-bold flex items-center justify-center gap-2 transition cursor-pointer active:scale-[0.99] whitespace-nowrap ${
              isLight
                ? 'bg-white border-slate-300 text-slate-900 hover:bg-slate-50'
                : 'bg-slate-900/80 border-slate-600 text-white hover:bg-slate-800'
            }`}
          >
            <CalendarPlus2 className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span className="truncate">{activeUnit ? 'İzin ya da takas iste' : 'İzin ya da not ekle'}</span>
          </button>
        )}

        {embeddedInAdminHome &&
          isAdminBureauMode &&
          (onOpenBureauModal || onOpenAnnouncementModal || onOpenSettings) && (
            <div className="w-full flex items-center gap-1.5 min-w-0">
              {onOpenBureauModal && (
                <button
                  type="button"
                  onClick={() => onOpenBureauModal('units')}
                  className={`flex-1 min-w-0 h-9.5 px-2.5 rounded-2xl border text-[11px] sm:text-xs font-black tracking-wide flex items-center justify-center gap-1.5 shadow-md transition cursor-pointer active:scale-[0.99] whitespace-nowrap ${
                    pendingLeaveRequestsCount > 0
                      ? 'bg-gradient-to-r from-amber-500 to-orange-500 border-amber-300 text-slate-950 hover:from-amber-400 hover:to-orange-400 shadow-amber-950/40'
                      : isLight
                      ? 'bg-rose-600 border-rose-500 text-white hover:bg-rose-500 shadow-rose-500/20'
                      : 'bg-gradient-to-r from-rose-600 to-pink-600 border-rose-400/50 text-white hover:from-rose-500 hover:to-pink-500 shadow-rose-950/50'
                  }`}
                  title="Kurum, Vardiya, Grup, Personel, İzin ve Duyuru Yönetim Paneli"
                >
                  <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">YÖNETİCİ PANELİ</span>
                  {pendingLeaveRequestsCount > 0 && (
                    <span className="px-1.5 py-0.5 rounded-full text-[9.5px] font-black leading-none bg-slate-950 text-amber-300 shrink-0">
                      {pendingLeaveRequestsCount}
                    </span>
                  )}
                </button>
              )}

              {onOpenAnnouncementModal && (
                <button
                  type="button"
                  onClick={onOpenAnnouncementModal}
                  className={`h-9.5 px-3 rounded-2xl border text-[11px] sm:text-xs font-black tracking-wide flex items-center justify-center gap-1.5 shadow-md transition cursor-pointer active:scale-[0.99] whitespace-nowrap shrink-0 ${
                    isLight
                      ? 'bg-amber-500 border-amber-400 text-slate-950 hover:bg-amber-400 shadow-amber-500/20'
                      : 'bg-gradient-to-r from-amber-500 to-amber-400 border-amber-300/70 text-slate-950 hover:from-amber-400 hover:to-amber-300 shadow-amber-950/40'
                  }`}
                  title="Yeni Genel Kurum Duyurusu Ekle ve Yayınlanan Duyuruları Yönet"
                >
                  <Megaphone className="w-3.5 h-3.5 shrink-0" />
                  <span>DUYURU EKLE</span>
                </button>
              )}

              {onOpenSettings && (
                <button
                  type="button"
                  onClick={onOpenSettings}
                  className={`h-9.5 px-3 rounded-2xl border text-[11px] sm:text-xs font-black tracking-wide flex items-center justify-center gap-1.5 shadow-md transition cursor-pointer active:scale-[0.99] whitespace-nowrap shrink-0 ${
                    isLight
                      ? 'bg-slate-800 border-slate-700 text-white hover:bg-slate-700 shadow-slate-500/15'
                      : 'bg-slate-800/95 border-slate-600/70 text-slate-100 hover:bg-slate-700 hover:text-white shadow-slate-950/50'
                  }`}
                  title="Uygulama, Tema ve Hesap Ayarları"
                >
                  <Settings className="w-3.5 h-3.5 shrink-0" />
                  <span>AYARLAR</span>
                </button>
              )}
            </div>
          )}
      </div>

      {/* 4. BOTTOM FILTER & MONTHLY SUMMARY CARD (Hidden when embedded in Admin Home Screen) */}
      {!embeddedInAdminHome && (
        <div
          className="w-full rounded-3xl border p-2.5 flex flex-col gap-2 flex-shrink-0 no-share [background-image:var(--summary-bg,linear-gradient(to_right,var(--surface),var(--surface-2)))] border-[var(--summary-border,var(--border))] [box-shadow:var(--summary-shadow,0_10px_15px_-3px_rgba(0,0,0,0.1))]"
        >
          {/* Filter Pills */}
          <div className="flex items-center justify-between gap-1.5">
            <button
              type="button"
              onClick={() => setShiftFilter('all')}
              className={`flex-1 min-h-[44px] py-1.5 rounded-xl text-[11px] font-bold transition cursor-pointer ${
                shiftFilter === 'all'
                  ? isLight
                    ? 'bg-slate-900 text-white shadow-xs'
                    : 'bg-white/15 text-white border border-white/15'
                  : isLight
                  ? 'text-slate-700 hover:text-slate-950 bg-slate-200/70'
                  : 'text-slate-300 hover:text-white bg-black/25'
              }`}
            >
              {isGuestAllGroups ? 'Tümü' : `Tümü (${dayCount + nightCount})`}
            </button>

            <button
              type="button"
              onClick={() => setShiftFilter(shiftFilter === 'day' ? 'all' : 'day')}
              className={`flex-1 min-h-[44px] py-1.5 rounded-xl text-[11px] font-bold transition flex items-center justify-center gap-1 cursor-pointer ${
                shiftFilter === 'day'
                  ? isLight
                    ? 'bg-amber-100 text-amber-950 border border-amber-400'
                    : 'bg-amber-500/25 text-amber-200 border border-amber-500/40'
                  : isLight
                  ? 'text-slate-700 hover:text-amber-900 bg-slate-200/70'
                  : 'text-slate-300 hover:text-amber-200 bg-black/25'
              }`}
            >
              {settings.is24HourSystem ? (
                <AlarmClock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              ) : (
                <Sun className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              )}
              <span>
                {isGuestAllGroups
                  ? 'Sabah'
                  : settings.is24HourSystem
                  ? `24s (${dayCount})`
                  : `Sabah (${dayCount})`}
              </span>
            </button>

            {!settings.is24HourSystem && (
              <button
                type="button"
                onClick={() => setShiftFilter(shiftFilter === 'night' ? 'all' : 'night')}
                className={`flex-1 min-h-[44px] py-1.5 rounded-xl text-[11px] font-bold transition flex items-center justify-center gap-1 cursor-pointer ${
                  shiftFilter === 'night'
                    ? isLight
                      ? 'bg-indigo-100 text-indigo-950 border border-indigo-400'
                      : 'bg-indigo-500/25 text-indigo-200 border border-indigo-500/40'
                    : isLight
                    ? 'text-slate-700 hover:text-indigo-900 bg-slate-200/70'
                    : 'text-slate-300 hover:text-indigo-200 bg-black/25'
                }`}
              >
                <Moon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{isGuestAllGroups ? 'Gece' : `Gece (${nightCount})`}</span>
              </button>
            )}
          </div>

          {/* Monthly Summary Row or Admin General Institution Summary */}
          <div
            className={`flex items-center justify-around flex-wrap gap-1.5 pt-1.5 border-t text-[10.5px] font-bold ${
              isLight ? 'border-rose-200/70 text-slate-800' : 'border-white/10 text-slate-200'
            }`}
          >
            {isGuestAllGroups ? (
              isAdminBureauMode ? (
                <>
                  <div className="flex items-center gap-1">
                    <Building2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>{personBased ? `${settings.numGroups} sıra` : `${settings.numGroups} grup`}</span>
                  </div>
                  <div className={`flex items-center gap-1 ${isLight ? 'text-purple-800' : 'text-purple-300'}`}>
                    <CalendarOff className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>Aylık İzin: {monthGeneralLeaveDays} gün</span>
                  </div>
                  <div className={`flex items-center gap-1 ${isLight ? 'text-amber-800' : 'text-amber-300'}`}>
                    <PhoneCall className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>İcap/Değişim: {monthGeneralIcapAndSwaps}</span>
                  </div>
                  {pendingLeaveRequestsCount > 0 && (
                    <button
                      type="button"
                      onClick={() => onOpenBureauModal?.('records')}
                      className={`flex items-center gap-1 underline cursor-pointer ${
                        isLight ? 'text-amber-800' : 'text-amber-300'
                      }`}
                    >
                      <Hourglass className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>{pendingLeaveRequestsCount} Onay Bekliyor</span>
                    </button>
                  )}
                </>
              ) : (
                <>
                  <div className={`flex items-center gap-1 ${isLight ? 'text-amber-800' : 'text-amber-300'}`}>
                    <Sun className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>
                      Sabah: {settings.dayStart}-{settings.dayEnd}
                    </span>
                  </div>
                  <div className={`flex items-center gap-1 ${isLight ? 'text-indigo-800' : 'text-indigo-300'}`}>
                    <Moon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>
                      Gece: {settings.nightStart}-{settings.nightEnd}
                    </span>
                  </div>
                </>
              )
            ) : (
              <>
                <div className="flex items-center gap-1">
                  <CalendarDays className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>Nöbet: {dayCount + nightCount} gün</span>
                </div>
                <div className="flex items-center gap-1">
                  <Sofa className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>Dinlenme: {restCount} gün</span>
                </div>
                <div className="flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>Toplam: {totalHours} sa</span>
                </div>
                {!isAdminBureauMode && (
                  <button
                    type="button"
                    onClick={() => setOvertimeOpen(true)}
                    aria-label={`Fazla mesai: ${overtime.overtimeHours} saat. Ayrıntı için dokun.`}
                    className="flex items-center gap-1 underline underline-offset-2 cursor-pointer"
                  >
                    <Timer className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>Fazla: {overtime.overtimeHours} sa</span>
                  </button>
                )}
                {monthHasHoliday && (
                  <div className={`flex items-center gap-1 ${isLight ? 'text-amber-800' : 'text-amber-300'}`}>
                    <Star className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>Tatil: {holidayHours} sa</span>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}
      {/* Takvim kaydırmalı şeridin içinde durur; pencere şeride göre değil ekrana göre açılsın */}
      {overtimeOpen &&
        createPortal(
          <OvertimeSheet
            year={calendarYear}
            month={calendarMonth}
            result={overtime}
            notes={notes}
            isLight={isLight}
            onClose={() => setOvertimeOpen(false)}
          />,
          document.body
        )}
    </div>
  );
};
