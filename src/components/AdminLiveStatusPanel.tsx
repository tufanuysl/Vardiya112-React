import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowLeftRight, Clock, Moon, Plus, Sun } from 'lucide-react';
import { AppSettings, InstitutionUnitDoc, NoteItem, RefRecord } from '../types';
import {
  addDays,
  addMinutes,
  createLocalDate,
  EffectiveGroupMemberItem,
  getActiveReferenceForDate,
  getEffectiveGroupMembersForShift,
  getShiftDurations,
  isSamePersonNameTR,
  isSecurityNwhMode,
  isTechnicalTeamMode,
  parseHM,
  resolveSecurityDaySchedule,
  resolveTechnicalDaySchedule,
  toISODate,
  whoIsOnDutyAt,
} from '../shiftEngine';
import {
  applyUnitDocToLocalState,
  convertCloudNotesToLocalNotes,
  getInstitutionMeta,
  isKutahyaSecurityGuardName,
  isLeakedSecurityRosterOnNonSecurityUnit,
  resolveSlotPersonnelList,
  subscribeToUnitRosterNotes,
} from '../services/institutionUnitService';
import { getThemePreset } from '../themes';
import { DEFAULT_WEATHER_CITY, getProvinceByName } from '../utils/weather';

// Module-level cache prevents flicker when switching institutions in the admin roster table
const unitNotesCache = new Map<string, NoteItem[]>();

const sanitizeNonSecurityUnit = (rawUnit: InstitutionUnitDoc): InstitutionUnitDoc => {
  if (!isLeakedSecurityRosterOnNonSecurityUnit(rawUnit)) return rawUnit;
  const cleanedMembers = rawUnit.groupMembers.map((raw) =>
    (raw || '')
      .split(/[,;\n]+/)
      .map((s) => s.trim())
      .filter((s) => Boolean(s) && !isKutahyaSecurityGuardName(s))
      .join(', ')
  );
  const cleanedGroupNames = rawUnit.groupNames.map((gName, idx) =>
    isKutahyaSecurityGuardName(gName) ? `${idx + 1}. Grup` : gName
  );
  return {
    ...rawUnit,
    groupCycleMode:
      rawUnit.groupCycleMode === 'SECURITY_NWH'
        ? rawUnit.institutionType === 'TEKNIK'
          ? 'TECHNICAL_5_2'
          : '112_CLASSIC'
        : rawUnit.groupCycleMode,
    groupNames: cleanedGroupNames,
    groupMembers: cleanedMembers,
  };
};

interface AdminLiveStatusPanelProps {
  settings: AppSettings;
  refHistory: RefRecord[];
  allNotes: NoteItem[];
  activeProfileName?: string;
  dutyQueryDate?: string;
  dutyQueryTime?: string;
  allUnits?: InstitutionUnitDoc[];
  activeUnit?: InstitutionUnitDoc | null;
  widescreen?: boolean;
  onOpenShiftRefSettings?: () => void;
}

export const AdminLiveStatusPanel: React.FC<AdminLiveStatusPanelProps> = ({
  settings,
  refHistory,
  allNotes,
  activeProfileName,
  allUnits = [],
  activeUnit = null,
  widescreen = false,
  onOpenShiftRefSettings,
}) => {
  const themePreset = getThemePreset(settings.theme);
  const isLight = themePreset.isLight;

  // Live real-time clock so the province status card always shows who is on duty RIGHT NOW
  const [liveNow, setLiveNow] = useState<Date>(() => new Date());
  useEffect(() => {
    const tick = () => setLiveNow(new Date());
    const id = window.setInterval(tick, 30_000);
    return () => window.clearInterval(id);
  }, []);

  // Strictly province-based (il bazlı): anchored to configured province (or first available unit city),
  // NEVER changes when the admin switches between institutions on the roster screen.
  const selectedCityName = useMemo(() => {
    const firstUnitCity = (allUnits || []).find((u) => (u.city || '').trim())?.city;
    return getProvinceByName(settings.weatherCity || firstUnitCity || DEFAULT_WEATHER_CITY).name;
  }, [settings.weatherCity, allUnits]);

  // Keep cache warm whenever notes arrive for whichever unit happens to be active in the roster
  useEffect(() => {
    if (activeUnit?.id) {
      unitNotesCache.set(activeUnit.id, allNotes);
    }
  }, [activeUnit?.id, allNotes]);

  // Resolve all units belonging to this province (strictly province-scoped)
  const provinceCoreUnits = useMemo(() => {
    const units = allUnits || [];
    const sameCityUnits = units.filter((u) =>
      isSamePersonNameTR(u.city || DEFAULT_WEATHER_CITY, selectedCityName)
    );
    const scopedUnits = sameCityUnits.length > 0 ? sameCityUnits : units;

    const matchCagri = (u: InstitutionUnitDoc) =>
      u.institutionType === 'CAGRI_ALICI' ||
      /çağrı\s*alıcı|cagri\s*alici|çağrı\s*karşılayıcı|cagri\s*karsilayici/i.test(
        `${u.name || ''} ${u.unitCode || ''} ${u.institutionType || ''}`
      );

    const matchTeknik = (u: InstitutionUnitDoc) =>
      u.institutionType === 'TEKNIK' ||
      /teknik|bilişim|bilisim|sistem/i.test(
        `${u.name || ''} ${u.unitCode || ''} ${u.institutionType || ''}`
      );

    const matchGuvenlik = (u: InstitutionUnitDoc) =>
      u.institutionType === 'GUVENLIK' ||
      u.groupCycleMode === 'SECURITY_NWH' ||
      /güvenlik|guvenlik|koruma/i.test(
        `${u.name || ''} ${u.unitCode || ''} ${u.institutionType || ''}`
      );

    const cagriUnit = scopedUnits.find(matchCagri) || null;
    const teknikUnit = scopedUnits.find(matchTeknik) || null;
    const guvenlikUnit = scopedUnits.find(matchGuvenlik) || null;

    // Primary province hero unit is ALWAYS the province's 112 Çağrı Alıcı unit
    // (falls back to first configured unit in the province only if no Çağrı Alıcı unit exists).
    const primaryUnit =
      cagriUnit ||
      scopedUnits.find((u) => Boolean(u.refDate)) ||
      scopedUnits[0] ||
      null;

    const coreIds = new Set(
      [primaryUnit?.id, teknikUnit?.id, guvenlikUnit?.id].filter(Boolean) as string[]
    );
    const otherUnits = scopedUnits.filter((u) => !coreIds.has(u.id));

    return {
      primaryUnit,
      cagriUnit,
      teknikUnit,
      guvenlikUnit,
      otherUnits,
    };
  }, [allUnits, selectedCityName]);

  const [primaryCloudNotes, setPrimaryCloudNotes] = useState<NoteItem[]>(() =>
    provinceCoreUnits.primaryUnit?.id
      ? unitNotesCache.get(provinceCoreUnits.primaryUnit.id) || []
      : []
  );
  const [teknikCloudNotes, setTeknikCloudNotes] = useState<NoteItem[]>(() =>
    provinceCoreUnits.teknikUnit?.id
      ? unitNotesCache.get(provinceCoreUnits.teknikUnit.id) || []
      : []
  );
  const [guvenlikCloudNotes, setGuvenlikCloudNotes] = useState<NoteItem[]>(() =>
    provinceCoreUnits.guvenlikUnit?.id
      ? unitNotesCache.get(provinceCoreUnits.guvenlikUnit.id) || []
      : []
  );

  // Subscribe to primary province unit notes independently of whichever institution is open in the roster
  useEffect(() => {
    const pUnit = provinceCoreUnits.primaryUnit;
    if (!pUnit) {
      setPrimaryCloudNotes([]);
      return;
    }
    const cached = unitNotesCache.get(pUnit.id);
    if (cached) setPrimaryCloudNotes(cached);

    const cleanUnit = sanitizeNonSecurityUnit(pUnit);
    const validMembers: string[] = [];
    for (let g = 0; g < cleanUnit.numGroups; g++) {
      validMembers.push(
        ...resolveSlotPersonnelList(cleanUnit.groupNames?.[g], cleanUnit.groupMembers?.[g])
      );
    }

    const unsub = subscribeToUnitRosterNotes(pUnit.id, (rawNotes) => {
      const filtered =
        pUnit.institutionType === 'GUVENLIK'
          ? rawNotes
          : rawNotes.filter(
              (cn) =>
                !isKutahyaSecurityGuardName(cn.personName) ||
                validMembers.some((m) => isSamePersonNameTR(m, cn.personName))
            );
      const converted = convertCloudNotesToLocalNotes(filtered);
      unitNotesCache.set(pUnit.id, converted);
      setPrimaryCloudNotes(converted);
    });
    return () => unsub();
  }, [provinceCoreUnits.primaryUnit]);

  // Subscribe to province Teknik cloud notes
  useEffect(() => {
    const tUnit = provinceCoreUnits.teknikUnit;
    if (!tUnit) {
      setTeknikCloudNotes([]);
      return;
    }
    const cached = unitNotesCache.get(tUnit.id);
    if (cached) setTeknikCloudNotes(cached);

    const unsub = subscribeToUnitRosterNotes(tUnit.id, (rawNotes) => {
      const validMembers: string[] = [];
      for (let g = 0; g < tUnit.numGroups; g++) {
        validMembers.push(
          ...resolveSlotPersonnelList(tUnit.groupNames?.[g], tUnit.groupMembers?.[g])
        );
      }
      const filtered = rawNotes.filter(
        (cn) =>
          !isKutahyaSecurityGuardName(cn.personName) ||
          validMembers.some((m) => isSamePersonNameTR(m, cn.personName))
      );
      const converted = convertCloudNotesToLocalNotes(filtered);
      unitNotesCache.set(tUnit.id, converted);
      setTeknikCloudNotes(converted);
    });
    return () => unsub();
  }, [provinceCoreUnits.teknikUnit]);

  // Subscribe to province Güvenlik cloud notes
  useEffect(() => {
    const gUnit = provinceCoreUnits.guvenlikUnit;
    if (!gUnit) {
      setGuvenlikCloudNotes([]);
      return;
    }
    const cached = unitNotesCache.get(gUnit.id);
    if (cached) setGuvenlikCloudNotes(cached);

    const unsub = subscribeToUnitRosterNotes(gUnit.id, (rawNotes) => {
      const converted = convertCloudNotesToLocalNotes(rawNotes);
      unitNotesCache.set(gUnit.id, converted);
      setGuvenlikCloudNotes(converted);
    });
    return () => unsub();
  }, [provinceCoreUnits.guvenlikUnit]);

  // Primary unit settings/refs/notes are ALWAYS anchored to the province's primary 112 unit,
  // completely independent of which institution roster the admin is viewing.
  const { panelSettings, panelRefs, panelNotes, panelUnit } = useMemo(() => {
    const pUnit = provinceCoreUnits.primaryUnit;
    if (pUnit) {
      const cleanUnit = sanitizeNonSecurityUnit(pUnit);
      const { nextSettings, nextRefs } = applyUnitDocToLocalState(
        cleanUnit,
        settings,
        [],
        cleanUnit.refGroupIdx,
        ''
      );
      const effectiveNotes =
        pUnit.id === activeUnit?.id && allNotes.length > 0 ? allNotes : primaryCloudNotes;
      return {
        panelSettings: nextSettings,
        panelRefs: nextRefs,
        panelNotes: effectiveNotes,
        panelUnit: cleanUnit,
      };
    }
    return {
      panelSettings: settings,
      panelRefs: refHistory,
      panelNotes: allNotes,
      panelUnit: null,
    };
  }, [provinceCoreUnits.primaryUnit, activeUnit?.id, settings, refHistory, allNotes, primaryCloudNotes]);

  const isConfigured = panelRefs && panelRefs.length > 0;

  const isPanelUnitTeknik = useMemo(() => {
    if (!panelUnit) return isTechnicalTeamMode(panelSettings);
    return (
      isTechnicalTeamMode(panelSettings) ||
      panelUnit.institutionType === 'TEKNIK' ||
      (Boolean(provinceCoreUnits.teknikUnit?.id) &&
        panelUnit.id === provinceCoreUnits.teknikUnit?.id) ||
      /teknik|bilişim|bilisim|sistem/i.test(
        `${panelUnit.name || ''} ${panelUnit.unitCode || ''} ${panelUnit.institutionType || ''}`
      )
    );
  }, [panelUnit, panelSettings, provinceCoreUnits.teknikUnit?.id]);

  const isPanelSecurity = useMemo(
    () => isSecurityNwhMode(panelSettings) || panelUnit?.institutionType === 'GUVENLIK',
    [panelSettings, panelUnit?.institutionType]
  );

  const liveTodayISO = useMemo(() => toISODate(liveNow), [liveNow]);
  const liveClockText = useMemo(
    () =>
      `${String(liveNow.getHours()).padStart(2, '0')}:${String(liveNow.getMinutes()).padStart(
        2,
        '0'
      )}`,
    [liveNow]
  );

  const [dayStartH] = parseHM(panelSettings.dayStart);
  const [nightStartH] = parseHM(panelSettings.nightStart);
  const curHour = liveNow.getHours();
  const isNightHour = curHour >= nightStartH || curHour < dayStartH;

  // Strictly evaluate who is ON DUTY RIGHT NOW at liveNow
  const currentShifts = useMemo(
    () => whoIsOnDutyAt(liveNow, panelSettings, panelRefs, panelNotes),
    [liveNow, panelSettings, panelRefs, panelNotes]
  );
  const currentSh = currentShifts[0] || null;
  const curIsNight = currentSh ? currentSh.shiftType === 'AKSAM' : isNightHour;

  const { progressFrac, remainText } = useMemo(() => {
    if (!currentSh) {
      if (isPanelSecurity && !isNightHour) {
        return {
          progressFrac: 0,
          remainText: `Akşam ${panelSettings.nightStart}–${panelSettings.nightEnd}`,
        };
      }
      if (isPanelUnitTeknik && !isNightHour) {
        return {
          progressFrac: 0,
          remainText: `Gündüz ${panelSettings.dayStart}–${panelSettings.dayEnd}`,
        };
      }
      return {
        progressFrac: 0,
        remainText: panelSettings.is24HourSystem
          ? `${panelSettings.shift24Start} · 24 Saat`
          : isNightHour
          ? `${panelSettings.nightStart}–${panelSettings.nightEnd}`
          : `${panelSettings.dayStart}–${panelSettings.dayEnd}`,
      };
    }
    const totalMs = Math.max(1, currentSh.endDT.getTime() - currentSh.startDT.getTime());
    const elMs = liveNow.getTime() - currentSh.startDT.getTime();
    const frac = Math.min(1, Math.max(0, elMs / totalMs));
    const remMin = Math.max(0, Math.floor((currentSh.endDT.getTime() - liveNow.getTime()) / 60000));
    const remH = Math.floor(remMin / 60);
    const remM = remMin % 60;
    return {
      progressFrac: frac,
      remainText: `${remH} sa ${remM} dk kaldı`,
    };
  }, [currentSh, liveNow, panelSettings, isPanelSecurity, isPanelUnitTeknik, isNightHour]);

  // Personnel currently on duty RIGHT NOW in the primary province unit
  const activeGroupMemberItems = useMemo<EffectiveGroupMemberItem[]>(() => {
    const items: EffectiveGroupMemberItem[] = [];
    const seen = new Set<string>();

    const pushUnique = (item: EffectiveGroupMemberItem) => {
      const key = item.name.toLocaleLowerCase('tr-TR').trim();
      if (!key || seen.has(key)) return;
      seen.add(key);
      items.push(item);
    };

    const effectiveShiftDateISO = currentSh ? toISODate(currentSh.startDT) : liveTodayISO;

    if (currentSh) {
      const primaryItems = getEffectiveGroupMembersForShift(
        effectiveShiftDateISO,
        currentSh.groupIdx,
        panelSettings.is24HourSystem ? 'GUNDUZ' : currentSh.shiftType,
        panelSettings,
        panelRefs,
        panelNotes,
        activeProfileName
      ).memberItems;
      primaryItems.forEach(pushUnique);
    }

    // Technical Team weekday daytime fallback when rotating S person is on leave (covered by fixed daytime staff)
    if (isConfigured && isPanelUnitTeknik && !currentSh && !isNightHour) {
      const ref = getActiveReferenceForDate(liveTodayISO, panelRefs);
      if (ref) {
        const techPlan = resolveTechnicalDaySchedule(
          liveTodayISO,
          ref,
          panelSettings,
          panelNotes
        );
        if (techPlan.weekdaySupportCover) {
          pushUnique({
            name: 'Sabit Gündüz Personeli (Hafta İçi Mesai)',
          });
        }
      }
    }

    // In SECURITY_NWH mode, include tonight's active standby (İcapçı) guard if a shift is currently running
    if (isConfigured && isSecurityNwhMode(panelSettings) && currentSh) {
      const ref = getActiveReferenceForDate(effectiveShiftDateISO, panelRefs);
      if (ref) {
        const secPlan = resolveSecurityDaySchedule(
          effectiveShiftDateISO,
          ref,
          panelSettings,
          panelNotes
        );
        if (secPlan.standbyGroupIdx !== null && secPlan.standbyGroupIdx >= 0) {
          const standbyNames = resolveSlotPersonnelList(
            panelSettings.groupNames[secPlan.standbyGroupIdx],
            panelSettings.groupMembers[secPlan.standbyGroupIdx]
          );
          standbyNames.forEach((name) => {
            const key = name.toLocaleLowerCase('tr-TR').trim();
            if (key && !seen.has(key)) {
              pushUnique({
                name: `${name} (İcapçı)`,
                isIcap: true,
              });
            }
          });
        }
      }
    }

    return items;
  }, [
    currentSh,
    liveTodayISO,
    panelSettings,
    panelRefs,
    panelNotes,
    activeProfileName,
    isConfigured,
    isNightHour,
    isPanelUnitTeknik,
  ]);

  // Strictly resolve who is ON DUTY RIGHT NOW for any province support/secondary unit
  const resolveSupportUnitDutyNames = useCallback(
    (rawUnit: InstitutionUnitDoc | null, externalNotes: NoteItem[]): string => {
      if (!rawUnit) return '';
      if (panelUnit?.id && rawUnit.id === panelUnit.id) return '';

      const unitDoc = sanitizeNonSecurityUnit(rawUnit);
      const allMembers: string[] = [];
      for (let g = 0; g < unitDoc.numGroups; g++) {
        allMembers.push(
          ...resolveSlotPersonnelList(unitDoc.groupNames?.[g], unitDoc.groupMembers?.[g])
        );
      }
      if (allMembers.length === 0) return '';

      const { nextSettings: uSettings, nextRefs: uRefs } = applyUnitDocToLocalState(
        unitDoc,
        settings,
        [],
        unitDoc.refGroupIdx,
        ''
      );
      if (!uRefs || uRefs.length === 0) return '';

      const unitNotes =
        unitDoc.id === activeUnit?.id && allNotes.length > 0 ? allNotes : externalNotes;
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

      // 1) Strictly resolve currently active scheduled shifts at liveNow (including overnight carryover)
      const liveUnitShifts = whoIsOnDutyAt(liveNow, uSettings, uRefs, secNotes);
      for (const liveUnitSh of liveUnitShifts) {
        const shiftDateISO = toISODate(liveUnitSh.startDT);
        const res = getEffectiveGroupMembersForShift(
          shiftDateISO,
          liveUnitSh.groupIdx,
          uSettings.is24HourSystem ? 'GUNDUZ' : liveUnitSh.shiftType,
          uSettings,
          uRefs,
          unitNotes
        );
        for (const item of res.memberItems) {
          pushUniqueName(item.name);
        }

        // Security active shift: also surface tonight's standby guard if assigned
        if (isSecurityNwhMode(uSettings)) {
          const ref = getActiveReferenceForDate(shiftDateISO, uRefs);
          if (ref) {
            const secPlan = resolveSecurityDaySchedule(shiftDateISO, ref, uSettings, unitNotes);
            if (secPlan.standbyGroupIdx !== null && secPlan.standbyGroupIdx >= 0) {
              const standbyNames = resolveSlotPersonnelList(
                uSettings.groupNames[secPlan.standbyGroupIdx],
                uSettings.groupMembers[secPlan.standbyGroupIdx]
              );
              standbyNames.forEach((sName) => pushUniqueName(`${sName} (İcapçı)`));
            }
          }
        }
      }

      // 2) Also include explicit manual duty notes (24 Saat / Ek Nöbet / İcap) whose exact time window contains liveNow
      const queryTodayISO = toISODate(liveNow);
      const queryYesterdayISO = toISODate(addDays(liveNow, -1));
      const queryMs = liveNow.getTime();

      const isPersonOffOnDate = (personName: string, dateISO: string): boolean =>
        unitNotes.some((n) => {
          if (n.date !== dateISO || n.type === 'Nöbet Değişimi') return false;
          const lower = `${n.type} ${n.desc}`.toLocaleLowerCase('tr-TR');
          const isOff =
            n.type === 'İzin / Rapor' ||
            n.type === 'Nöbet Boşa Çıkarma' ||
            n.type === 'Nöbet Sil (Boşalt)' ||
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
        const isManualDutyNote =
          n.type === '24 Saat Nöbet' ||
          n.type === 'Ek Nöbet' ||
          n.type === 'Ek Nöbet (Sabah)' ||
          n.type === 'Ek Nöbet (Akşam)' ||
          n.type === 'İcap Nöbeti' ||
          n.type === 'İcap (Sabah)' ||
          n.type === 'İcap (Akşam)';
        if (!isManualDutyNote) continue;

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
          const isNightNote =
            n.swapShiftType === 'AKSAM' ||
            n.type === 'Ek Nöbet (Akşam)' ||
            n.type === 'İcap (Akşam)';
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

      // 3) Technical weekday daytime fallback when rotating S person is on leave
      if (liveNames.length === 0 && isTechnicalTeamMode(uSettings) && !isNightHour) {
        const ref = getActiveReferenceForDate(queryTodayISO, uRefs);
        if (ref) {
          const techPlan = resolveTechnicalDaySchedule(queryTodayISO, ref, uSettings, unitNotes);
          if (techPlan.weekdaySupportCover) {
            pushUniqueName('Sabit Gündüz Personeli');
          }
        }
      }

      return liveNames.join(', ');
    },
    [panelUnit?.id, settings, activeUnit?.id, allNotes, liveNow, isNightHour]
  );

  // Build full list of currently on-duty support/other units across the province
  const provinceSupportRows = useMemo(() => {
    const rows: Array<{ id: string; label: string; names: string }> = [];

    const teknikNames = resolveSupportUnitDutyNames(provinceCoreUnits.teknikUnit, teknikCloudNotes);
    if (teknikNames) {
      rows.push({
        id: provinceCoreUnits.teknikUnit?.id || 'teknik',
        label: 'Teknik',
        names: teknikNames,
      });
    }

    const guvenlikNames = resolveSupportUnitDutyNames(
      provinceCoreUnits.guvenlikUnit,
      guvenlikCloudNotes
    );
    if (guvenlikNames) {
      rows.push({
        id: provinceCoreUnits.guvenlikUnit?.id || 'guvenlik',
        label: 'Güvenlik',
        names: guvenlikNames,
      });
    }

    for (const otherUnit of provinceCoreUnits.otherUnits) {
      const cachedNotes = unitNotesCache.get(otherUnit.id) || [];
      const names = resolveSupportUnitDutyNames(otherUnit, cachedNotes);
      if (names) {
        const meta = getInstitutionMeta(otherUnit.institutionType);
        rows.push({
          id: otherUnit.id,
          label: meta.shortLabel || otherUnit.name,
          names,
        });
      }
    }

    return rows;
  }, [
    provinceCoreUnits.teknikUnit,
    provinceCoreUnits.guvenlikUnit,
    provinceCoreUnits.otherUnits,
    teknikCloudNotes,
    guvenlikCloudNotes,
    resolveSupportUnitDutyNames,
  ]);

  const pctNum = Math.round(Math.min(100, Math.max(0, progressFrac * 100)));

  const cardSurfaceClass = isLight
    ? 'bg-white border-slate-200 shadow-xs text-slate-900'
    : 'bg-[#0F172A] border-slate-800 text-slate-100';

  const dividerClass = isLight ? 'border-slate-200/85' : 'border-slate-800/90';

  const mutedTextClass = isLight ? 'text-slate-600' : 'text-slate-400';

  const headerTitle = useMemo(() => {
    if (!isConfigured) return `${selectedCityName} 112`;
    if (isPanelUnitTeknik) {
      if (activeGroupMemberItems.length === 1) {
        return `Teknik · ${activeGroupMemberItems[0].name}`;
      }
      if (currentSh) {
        const rawGName = (currentSh.groupName || '').trim();
        return /grup/i.test(rawGName)
          ? `Teknik · ${rawGName}`
          : `Teknik · ${currentSh.groupIdx + 1}. Grup`;
      }
      return 'Teknik Ekip';
    }
    if (isPanelSecurity) {
      if (currentSh && activeGroupMemberItems.length > 0) {
        return `Güvenlik · ${activeGroupMemberItems[0].name}`;
      }
      if (!currentSh && !isNightHour) {
        return 'Güvenlik · Gündüz Nöbeti Yok';
      }
    }
    if (currentSh) return currentSh.groupName;
    if (activeGroupMemberItems.length > 0) return activeGroupMemberItems[0].name;
    return `${selectedCityName} 112`;
  }, [
    isConfigured,
    selectedCityName,
    isPanelUnitTeknik,
    isPanelSecurity,
    isNightHour,
    currentSh,
    activeGroupMemberItems,
  ]);

  return (
    <div
      className={`relative w-full ${
        widescreen ? 'max-w-none rounded-xl' : 'max-w-5xl mx-auto rounded-2xl'
      } border overflow-hidden transition-colors duration-200 ${cardSurfaceClass}`}
    >
      <div className="flex items-stretch">
        {/* Left: Province 112 Emblem Zone (Full legible province name, zero tiny clipping) */}
        <div
          className={`w-[74px] sm:w-[92px] px-1.5 sm:px-2 py-2.5 shrink-0 flex flex-col items-center justify-center gap-1.5 border-r ${dividerClass} ${
            isLight ? 'bg-slate-50/90' : 'bg-[#090D16]/75'
          }`}
        >
          <div className="w-full px-1 py-0.5 rounded-md bg-rose-600 flex items-center justify-center">
            <span className="font-display text-[9px] sm:text-[9.5px] font-bold tracking-wide text-white uppercase leading-tight text-center break-words">
              {selectedCityName.toLocaleUpperCase('tr-TR')}
            </span>
          </div>

          <img
            src="/assets/official-112-badge.png"
            alt={`${selectedCityName} 112 Acil Çağrı Merkezi`}
            draggable={false}
            className="w-11 h-11 sm:w-14 sm:h-14 object-contain rounded-xl select-none"
          />
        </div>

        {/* Right: Province-Wide Live On-Duty Status (Fully Legible, Zero Clipping, Independent of Active Institution) */}
        <div className="flex-1 min-w-0 px-3 sm:px-4 py-2.5 flex flex-col justify-between gap-2">
          {/* Top Header Row: Wraps cleanly on narrow screens so title, phase & remaining time never get cut off */}
          <div
            className={`flex flex-wrap items-center justify-between gap-x-2.5 gap-y-1.5 pb-2 border-b ${dividerClass}`}
          >
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 min-w-0">
              <span
                className={`w-2 h-2 rounded-full shrink-0 ${
                  currentSh ? 'bg-emerald-500' : 'bg-slate-400'
                }`}
                aria-hidden="true"
              />
              <span
                className={`font-display text-[13px] sm:text-[15px] font-bold tracking-tight leading-snug break-words ${
                  isLight ? 'text-slate-900' : 'text-slate-100'
                }`}
              >
                {headerTitle}
              </span>

              <button
                type="button"
                onClick={() => onOpenShiftRefSettings?.()}
                title="Vardiya Saatleri ve Referans Ayarlarını Aç"
                className={`min-h-[26px] px-2 rounded-lg text-[11px] font-semibold leading-none shrink-0 inline-flex items-center gap-1 border transition-colors cursor-pointer whitespace-nowrap ${
                  curIsNight
                    ? isLight
                      ? 'bg-indigo-50 hover:bg-indigo-100 border-indigo-200 text-indigo-800'
                      : 'bg-indigo-500/15 hover:bg-indigo-500/25 border-indigo-400/35 text-indigo-200'
                    : isLight
                    ? 'bg-amber-50 hover:bg-amber-100 border-amber-200 text-amber-900'
                    : 'bg-amber-500/15 hover:bg-amber-500/25 border-amber-400/35 text-amber-200'
                }`}
              >
                {panelSettings.is24HourSystem ? (
                  <Clock className="w-3 h-3 shrink-0" aria-hidden="true" />
                ) : curIsNight ? (
                  <Moon className="w-3 h-3 shrink-0" aria-hidden="true" />
                ) : (
                  <Sun className="w-3 h-3 shrink-0" aria-hidden="true" />
                )}
                <span>
                  {panelSettings.is24HourSystem ? '24 Saat' : curIsNight ? 'Gece' : 'Gündüz'}
                </span>
              </button>
            </div>

            <div
              className={`text-[11px] sm:text-xs font-mono tabular-nums flex flex-wrap items-center gap-x-1.5 gap-y-0.5 ${
                isLight ? 'text-slate-700' : 'text-slate-200'
              }`}
            >
              <span className={`font-semibold ${mutedTextClass}`}>{liveClockText}</span>
              {currentSh && (
                <>
                  <span className="opacity-40" aria-hidden="true">
                    ·
                  </span>
                  <span className="font-bold text-rose-500">%{pctNum}</span>
                </>
              )}
              {remainText && (
                <>
                  <span className="opacity-40" aria-hidden="true">
                    ·
                  </span>
                  <span className="font-medium whitespace-nowrap">{remainText}</span>
                </>
              )}
            </div>
          </div>

          {/* Middle & Bottom: Full Unclipped List of Currently On-Duty Personnel + Province Units */}
          <div
            className={`flex flex-col ${
              widescreen ? 'lg:flex-row lg:items-start lg:justify-between gap-2.5' : 'gap-2'
            } min-w-0`}
          >
            {/* Primary Unit On-Duty Staff (Zero max-h slicing — every person is fully readable) */}
            <div className={`flex flex-wrap items-baseline gap-x-2 gap-y-1 min-w-0 ${widescreen ? 'flex-1' : ''}`}>
              {isConfigured && activeGroupMemberItems.length > 0 ? (
                activeGroupMemberItems.map((item, idx) => {
                  const isSpecial = item.isSwappedIn || item.isExtraShift || item.isIcap;
                  const displayName =
                    isPanelUnitTeknik && !/^teknik\s*:/i.test(item.name)
                      ? `Teknik: ${item.name}`
                      : item.name;
                  return (
                    <span
                      key={`${item.name}-${idx}`}
                      className={`text-xs leading-snug inline-flex items-center gap-1 break-words ${
                        item.isSwappedIn
                          ? isLight
                            ? 'px-1.5 py-0.5 rounded-md bg-sky-50 text-sky-900 font-semibold border border-sky-200'
                            : 'px-1.5 py-0.5 rounded-md bg-sky-500/15 text-sky-200 font-semibold border border-sky-400/35'
                          : item.isExtraShift
                          ? isLight
                            ? 'px-1.5 py-0.5 rounded-md bg-emerald-50 text-emerald-900 font-semibold border border-emerald-200'
                            : 'px-1.5 py-0.5 rounded-md bg-emerald-500/15 text-emerald-200 font-semibold border border-emerald-400/35'
                          : item.isIcap
                          ? isLight
                            ? 'px-1.5 py-0.5 rounded-md bg-amber-50 text-amber-900 font-semibold border border-amber-200'
                            : 'px-1.5 py-0.5 rounded-md bg-amber-500/15 text-amber-200 font-semibold border border-amber-400/35'
                          : isLight
                          ? 'text-slate-800 font-medium'
                          : 'text-slate-100 font-medium'
                      }`}
                    >
                      {item.isSwappedIn && <ArrowLeftRight className="w-2.5 h-2.5 shrink-0" />}
                      {item.isExtraShift && <Plus className="w-2.5 h-2.5 shrink-0" />}
                      {item.isIcap && <Clock className="w-2.5 h-2.5 shrink-0" />}
                      <span>{displayName}</span>
                      {!isSpecial && idx < activeGroupMemberItems.length - 1 && (
                        <span className={`ml-1 ${mutedTextClass} opacity-45`} aria-hidden="true">
                          ·
                        </span>
                      )}
                    </span>
                  );
                })
              ) : (
                <span className={`text-xs font-medium leading-snug ${mutedTextClass}`}>
                  {isConfigured
                    ? 'Şu an aktif nöbetçi personel bulunmuyor'
                    : 'İl geneli vardiya kurulumu bekleniyor'}
                </span>
              )}
            </div>

            {/* Province Support & Other Active Units (Teknik, Güvenlik, etc. — zero truncation) */}
            {provinceSupportRows.length > 0 && (
              <div
                className={`text-[11.5px] leading-snug flex flex-col sm:flex-row sm:flex-wrap gap-x-3 gap-y-1 min-w-0 ${
                  widescreen
                    ? `pt-1.5 lg:pt-0 lg:pl-3 border-t lg:border-t-0 lg:border-l lg:max-w-[46%] ${dividerClass}`
                    : `pt-1.5 border-t ${dividerClass}`
                } ${mutedTextClass}`}
              >
                {provinceSupportRows.map((row) => (
                  <div key={row.id} className="whitespace-normal break-words min-w-0">
                    <span className="font-semibold">{row.label}:</span>{' '}
                    <span
                      className={
                        isLight ? 'text-slate-900 font-semibold' : 'text-slate-100 font-semibold'
                      }
                    >
                      {row.names}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Bottom Progress Line Bar */}
      <div
        className={`absolute inset-x-0 bottom-0 h-[3px] pointer-events-none ${
          isLight ? 'bg-slate-200' : 'bg-slate-800'
        }`}
      >
        <div
          className="h-full bg-rose-500 transition-all duration-500 ease-out"
          style={{
            width: `${pctNum}%`,
          }}
        />
      </div>
    </div>
  );
};
