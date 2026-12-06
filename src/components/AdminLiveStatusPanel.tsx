import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowLeftRight, Clock, Moon, Plus, Sun } from 'lucide-react';
import { AppSettings, InstitutionUnitDoc, NoteItem, RefRecord } from '../types';
import {
  addDays,
  addMinutes,
  createLocalDate,
  EffectiveGroupMemberItem,
  getActiveReferenceForDate,
  getDayShifts,
  getEffectiveGroupMembersForShift,
  getShiftDurations,
  isSamePersonNameTR,
  isSecurityNwhMode,
  isTechnicalTeamMode,
  parseHM,
  querySingleDayForGroup,
  resolveSecurityDaySchedule,
  resolveTechnicalDaySchedule,
  toISODate,
  whoIsOnDutyAt,
} from '../shiftEngine';
import {
  applyUnitDocToLocalState,
  convertCloudNotesToLocalNotes,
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
  dutyQueryDate: string;
  dutyQueryTime: string;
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
  dutyQueryDate,
  dutyQueryTime,
  allUnits = [],
  activeUnit = null,
  widescreen = false,
  onOpenShiftRefSettings,
}) => {
  const themePreset = getThemePreset(settings.theme);
  const isLight = themePreset.isLight;
  const isSand = settings.theme === 'sand';
  const selectedCityName = getProvinceByName(
    activeUnit?.city || settings.weatherCity || DEFAULT_WEATHER_CITY
  ).name;

  // Keep cache warm for whichever unit is currently active in the admin roster table
  useEffect(() => {
    if (activeUnit?.id) {
      unitNotesCache.set(activeUnit.id, allNotes);
    }
  }, [activeUnit?.id, allNotes]);

  // Core Province 112 Units for the support status row (112 Çağrı Alıcı, Teknik, Güvenlik)
  const provinceCoreUnits = useMemo(() => {
    const units = allUnits || [];
    const sameCityUnits = units.filter((u) =>
      isSamePersonNameTR(u.city || 'Kütahya', selectedCityName)
    );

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

    const cagriUnit = sameCityUnits.find(matchCagri) || units.find(matchCagri) || null;
    const teknikUnit = sameCityUnits.find(matchTeknik) || units.find(matchTeknik) || null;
    const guvenlikUnit = sameCityUnits.find(matchGuvenlik) || units.find(matchGuvenlik) || null;

    return { cagriUnit, teknikUnit, guvenlikUnit };
  }, [allUnits, selectedCityName]);

  const [cagriCloudNotes, setCagriCloudNotes] = useState<NoteItem[]>(() =>
    provinceCoreUnits.cagriUnit?.id
      ? unitNotesCache.get(provinceCoreUnits.cagriUnit.id) || []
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

  // Subscribe to Çağrı Alıcı cloud notes whenever admin is viewing another institution
  useEffect(() => {
    const cUnit = provinceCoreUnits.cagriUnit;
    if (!cUnit) {
      setCagriCloudNotes([]);
      return;
    }
    if (cUnit.id === activeUnit?.id) {
      unitNotesCache.set(cUnit.id, allNotes);
      setCagriCloudNotes(allNotes);
      return;
    }
    const cached = unitNotesCache.get(cUnit.id);
    if (cached) setCagriCloudNotes(cached);

    const cleanUnit = sanitizeNonSecurityUnit(cUnit);
    const validMembers: string[] = [];
    for (let g = 0; g < cleanUnit.numGroups; g++) {
      validMembers.push(
        ...resolveSlotPersonnelList(cleanUnit.groupNames?.[g], cleanUnit.groupMembers?.[g])
      );
    }

    const unsub = subscribeToUnitRosterNotes(cUnit.id, (rawNotes) => {
      const filtered = rawNotes.filter(
        (cn) =>
          !isKutahyaSecurityGuardName(cn.personName) ||
          validMembers.some((m) => isSamePersonNameTR(m, cn.personName))
      );
      const converted = convertCloudNotesToLocalNotes(filtered);
      unitNotesCache.set(cUnit.id, converted);
      setCagriCloudNotes(converted);
    });
    return () => unsub();
  }, [provinceCoreUnits.cagriUnit, activeUnit?.id, allNotes]);

  // Subscribe to Teknik cloud notes
  useEffect(() => {
    const tUnit = provinceCoreUnits.teknikUnit;
    if (!tUnit) {
      setTeknikCloudNotes([]);
      return;
    }
    if (tUnit.id === activeUnit?.id) {
      unitNotesCache.set(tUnit.id, allNotes);
      setTeknikCloudNotes(allNotes);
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
  }, [provinceCoreUnits.teknikUnit, activeUnit?.id, allNotes]);

  // Subscribe to Güvenlik cloud notes
  useEffect(() => {
    const gUnit = provinceCoreUnits.guvenlikUnit;
    if (!gUnit) {
      setGuvenlikCloudNotes([]);
      return;
    }
    if (gUnit.id === activeUnit?.id) {
      unitNotesCache.set(gUnit.id, allNotes);
      setGuvenlikCloudNotes(allNotes);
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
  }, [provinceCoreUnits.guvenlikUnit, activeUnit?.id, allNotes]);

  // Primary unit powering the top section of the Admin status card reflects the currently selected activeUnit
  // (falling back to the province's 112 Çağrı Alıcı unit only if no unit is active).
  const { panelSettings, panelRefs, panelNotes, panelUnit } = useMemo(() => {
    if (activeUnit) {
      return {
        panelSettings: settings,
        panelRefs: refHistory,
        panelNotes: allNotes,
        panelUnit: activeUnit,
      };
    }
    const cUnit = provinceCoreUnits.cagriUnit;
    if (cUnit) {
      const cleanCagri = sanitizeNonSecurityUnit(cUnit);
      const { nextSettings, nextRefs } = applyUnitDocToLocalState(
        cleanCagri,
        settings,
        [],
        cleanCagri.refGroupIdx,
        ''
      );
      return {
        panelSettings: nextSettings,
        panelRefs: nextRefs,
        panelNotes: cagriCloudNotes,
        panelUnit: cleanCagri,
      };
    }
    return {
      panelSettings: settings,
      panelRefs: refHistory,
      panelNotes: allNotes,
      panelUnit: activeUnit,
    };
  }, [provinceCoreUnits.cagriUnit, activeUnit, settings, refHistory, allNotes, cagriCloudNotes]);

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

  const [h, m] = parseHM(dutyQueryTime);

  const queryD = useMemo(() => {
    try {
      return createLocalDate(dutyQueryDate);
    } catch {
      return new Date();
    }
  }, [dutyQueryDate]);

  const queryDT = useMemo(() => {
    const base = new Date(queryD);
    base.setHours(h, m, 0, 0);
    return base;
  }, [queryD, h, m]);

  const currentShifts = useMemo(
    () => whoIsOnDutyAt(queryDT, panelSettings, panelRefs, panelNotes),
    [queryDT, panelSettings, panelRefs, panelNotes]
  );
  const currentSh = currentShifts[0] || null;

  const dayShifts = useMemo(
    () => getDayShifts(queryD, panelSettings, panelRefs, panelNotes),
    [queryD, panelSettings, panelRefs, panelNotes]
  );

  const [dayStartH] = parseHM(panelSettings.dayStart);
  const [nightStartH] = parseHM(panelSettings.nightStart);
  const isNightHour = h >= nightStartH || h < dayStartH;

  // Always prioritize the live on-duty shift at queryDT (including overnight 00:00–09:00 carryover from yesterday).
  // Only fall back to dutyQueryDate's scheduled shift when no shift is actively running and not in Security/Teknik special off-shift modes.
  const effectiveSh = useMemo(() => {
    if (currentSh) {
      return currentSh;
    }
    if (isPanelUnitTeknik || isPanelSecurity) {
      return null;
    }
    if (isNightHour) {
      return dayShifts.nightShift || dayShifts.dayShift || null;
    }
    return dayShifts.dayShift || dayShifts.nightShift || null;
  }, [currentSh, isNightHour, dayShifts, isPanelUnitTeknik, isPanelSecurity]);

  const curIsNight = effectiveSh ? effectiveSh.shiftType === 'AKSAM' : isNightHour;

  const { progressFrac, remainText } = useMemo(() => {
    if (!currentSh) {
      if (effectiveSh) {
        return {
          progressFrac: 0,
          remainText: panelSettings.is24HourSystem
            ? `${panelSettings.shift24Start} · 24 Saat`
            : effectiveSh.shiftType === 'AKSAM'
            ? `${panelSettings.nightStart}–${panelSettings.nightEnd}`
            : `${panelSettings.dayStart}–${panelSettings.dayEnd}`,
        };
      }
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
  }, [currentSh, effectiveSh, queryDT, panelSettings, isPanelSecurity, isPanelUnitTeknik, isNightHour]);

  const activeGroupMemberItems = useMemo<EffectiveGroupMemberItem[]>(() => {
    const items: EffectiveGroupMemberItem[] = [];
    const seen = new Set<string>();

    const pushUnique = (item: EffectiveGroupMemberItem) => {
      const key = item.name.toLocaleLowerCase('tr-TR').trim();
      if (!key || seen.has(key)) return;
      seen.add(key);
      items.push(item);
    };

    const effectiveShiftDateISO = effectiveSh ? toISODate(effectiveSh.startDT) : dutyQueryDate;

    if (effectiveSh) {
      const primaryItems = getEffectiveGroupMembersForShift(
        effectiveShiftDateISO,
        effectiveSh.groupIdx,
        panelSettings.is24HourSystem ? 'GUNDUZ' : effectiveSh.shiftType,
        panelSettings,
        panelRefs,
        panelNotes,
        activeProfileName
      ).memberItems;
      primaryItems.forEach(pushUnique);
    }

    // Technical Team weekday daytime when rotating S person took leave: covered by fixed daytime staff
    if (isConfigured && isPanelUnitTeknik && !effectiveSh && !isNightHour) {
      const ref = getActiveReferenceForDate(dutyQueryDate, panelRefs);
      if (ref) {
        const techPlan = resolveTechnicalDaySchedule(
          dutyQueryDate,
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

    // Security mode weekday daytime (before 18:00): no daytime guard, show tonight's scheduled guard clearly
    if (isConfigured && isPanelSecurity && !effectiveSh && !isNightHour && dayShifts.nightShift) {
      const nightItems = getEffectiveGroupMembersForShift(
        dutyQueryDate,
        dayShifts.nightShift.groupIdx,
        'AKSAM',
        panelSettings,
        panelRefs,
        panelNotes,
        activeProfileName
      ).memberItems;
      nightItems.forEach((it) =>
        pushUnique({
          ...it,
          name: `Gündüz Nöbeti Yok · Akşam (${panelSettings.nightStart}): ${it.name}`,
        })
      );
    }

    // In SECURITY_NWH mode, also show that shift day's standby (İcapçı) guard if an active shift exists
    if (isConfigured && isSecurityNwhMode(panelSettings) && (effectiveSh || curIsNight)) {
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

    // Fallback: if still empty, check any group on dutyQueryDate (skip for Security & Teknik so only live on-duty personnel appear)
    if (items.length === 0 && isConfigured && !isPanelSecurity && !isPanelUnitTeknik) {
      for (let g = 0; g < panelSettings.numGroups; g++) {
        const gInfo = querySingleDayForGroup(
          dutyQueryDate,
          g,
          panelSettings,
          panelRefs,
          isSecurityNwhMode(panelSettings) || isTechnicalTeamMode(panelSettings)
            ? panelNotes
            : []
        );
        if (gInfo.dayShift || gInfo.nightShift) {
          const st = gInfo.dayShift ? 'GUNDUZ' : 'AKSAM';
          const gItems = getEffectiveGroupMembersForShift(
            dutyQueryDate,
            g,
            st,
            panelSettings,
            panelRefs,
            panelNotes,
            activeProfileName
          ).memberItems;
          gItems.forEach(pushUnique);
        }
      }
    }

    return items;
  }, [
    effectiveSh,
    dutyQueryDate,
    panelSettings,
    panelRefs,
    panelNotes,
    activeProfileName,
    dayShifts,
    isConfigured,
    curIsNight,
    isNightHour,
    isPanelUnitTeknik,
    isPanelSecurity,
  ]);

  const resolveSupportUnitDutyNames = useCallback(
    (rawUnit: InstitutionUnitDoc | null, externalNotes: NoteItem[]): string => {
      if (!rawUnit) return '';
      // Only omit from the support row if this exact unit is already being rendered as the primary panel unit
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
      const unitNotes = unitDoc.id === activeUnit?.id ? allNotes : externalNotes;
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

      // 1) Strictly resolve currently active scheduled shifts at queryDT (including overnight carryover)
      const liveUnitShifts = whoIsOnDutyAt(queryDT, uSettings, uRefs, secNotes);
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
      }

      // 2) Also include explicit manual duty notes (24 Saat / Ek Nöbet / İcap) whose exact time window contains queryDT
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
        if (!isManualDutyNote) {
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

      // 3) Technical weekday daytime fallback when rotating S person is on leave (covered by fixed daytime staff)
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
    [panelUnit?.id, settings, activeUnit?.id, allNotes, queryDT, isNightHour]
  );

  const teknikOnDutyText = useMemo(
    () => resolveSupportUnitDutyNames(provinceCoreUnits.teknikUnit, teknikCloudNotes),
    [resolveSupportUnitDutyNames, provinceCoreUnits.teknikUnit, teknikCloudNotes]
  );

  const guvenlikOnDutyText = useMemo(
    () => resolveSupportUnitDutyNames(provinceCoreUnits.guvenlikUnit, guvenlikCloudNotes),
    [resolveSupportUnitDutyNames, provinceCoreUnits.guvenlikUnit, guvenlikCloudNotes]
  );

  const pctNum = Math.round(Math.min(100, Math.max(0, progressFrac * 100)));

  const cardSurfaceClass = isLight
    ? isSand
      ? 'bg-[#FCFBF8] border-stone-300/85 shadow-[0_1px_3px_rgba(28,25,23,0.06)]'
      : 'bg-white border-slate-200/95 shadow-[0_1px_3px_rgba(15,23,42,0.06)]'
    : `${themePreset.modalBgClass} shadow-[0_2px_8px_rgba(0,0,0,0.28)]`;

  const dividerClass = isLight
    ? isSand
      ? 'border-stone-200/90'
      : 'border-slate-200/80'
    : 'border-white/10';

  const mutedTextClass = isLight
    ? isSand
      ? 'text-stone-600'
      : 'text-slate-500'
    : 'text-slate-400';

  const headerTitle = useMemo(() => {
    if (!isConfigured) return '112';
    if (isPanelUnitTeknik) {
      if (activeGroupMemberItems.length === 1) {
        return `Teknik · ${activeGroupMemberItems[0].name}`;
      }
      if (effectiveSh) {
        const rawGName = (effectiveSh.groupName || '').trim();
        return /grup/i.test(rawGName)
          ? `Teknik · ${rawGName}`
          : `Teknik · ${effectiveSh.groupIdx + 1}. Grup`;
      }
      return 'Teknik Ekip';
    }
    if (isPanelSecurity) {
      if (effectiveSh && activeGroupMemberItems.length > 0) {
        return `Güvenlik · ${activeGroupMemberItems[0].name}`;
      }
      if (!effectiveSh && !isNightHour) {
        return 'Güvenlik · Gündüz Nöbeti Yok';
      }
    }
    if (effectiveSh) return effectiveSh.groupName;
    if (activeGroupMemberItems.length > 0) return activeGroupMemberItems[0].name;
    return '--';
  }, [isConfigured, isPanelUnitTeknik, isPanelSecurity, isNightHour, effectiveSh, activeGroupMemberItems]);

  return (
    <div
      className={`relative w-full ${
        widescreen ? 'max-w-none rounded-xl' : 'max-w-5xl mx-auto rounded-2xl'
      } border overflow-hidden transition-colors duration-200 ${cardSurfaceClass}`}
    >
      <div className="flex items-stretch">
        {/* Left: Authentic 112 Acil Çağrı Merkezi & Province Emblem Zone */}
        <div
          className={`w-[84px] sm:w-[96px] px-2 py-2 shrink-0 flex flex-col items-center justify-center border-r ${dividerClass} ${
            isLight
              ? isSand
                ? 'bg-stone-100/60'
                : 'bg-slate-50/80'
              : 'bg-white/[0.025]'
          }`}
        >
          <div className="relative z-10 mb-1 px-2 py-0.5 rounded-full bg-gradient-to-b from-[#ef4444] to-[#dc2626] border border-rose-300/80 shadow-[0_1px_4px_rgba(220,38,38,0.35)] max-w-[76px] flex items-center justify-center">
            <span className="font-display text-[7.5px] sm:text-[8px] font-black tracking-wider text-white uppercase leading-none truncate">
              {selectedCityName.toLocaleUpperCase('tr-TR')}
            </span>
          </div>

          <img
            src="/assets/official-112-badge.png"
            alt={`${selectedCityName} 112 Acil Çağrı Merkezi`}
            draggable={false}
            className="w-[62px] h-[62px] sm:w-[68px] sm:h-[68px] object-contain rounded-[11px] shadow-[0_2px_8px_rgba(220,38,38,0.22)] select-none"
          />
        </div>

        {/* Right: Live Group, Shift Phase, Remaining Time & On-Duty Personnel (Consistent Across All Institutions) */}
        <div className="flex-1 min-w-0 px-3 sm:px-4 py-2 flex flex-col justify-between gap-1.5">
          {/* Top Row: Group Identity + Shift Type Button + Tabular Progress */}
          <div className={`flex items-center justify-between gap-2 min-w-0 pb-1.5 border-b ${dividerClass}`}>
            <div className="flex items-center gap-2 min-w-0 flex-1 overflow-hidden">
              <span
                className={`font-display text-[13px] sm:text-[15px] font-bold tracking-tight leading-none truncate min-w-0 ${
                  isLight ? 'text-slate-900' : 'text-white'
                }`}
                title={headerTitle}
              >
                {headerTitle}
              </span>

              <button
                type="button"
                onClick={() => onOpenShiftRefSettings?.()}
                title="Vardiya Saatleri ve Referans Ayarlarını Aç"
                className={`min-h-[26px] px-2 rounded-lg text-[11px] font-semibold leading-none shrink-0 inline-flex items-center gap-1 border transition-all duration-150 active:scale-[0.97] cursor-pointer whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-1 ${
                  curIsNight
                    ? isLight
                      ? 'bg-indigo-50 hover:bg-indigo-100 border-indigo-200 text-indigo-800'
                      : 'bg-indigo-500/15 hover:bg-indigo-500/25 border-indigo-400/35 text-indigo-200'
                    : isLight
                    ? 'bg-amber-50 hover:bg-amber-100 border-amber-200 text-amber-900'
                    : 'bg-amber-500/15 hover:bg-amber-500/25 border-amber-400/35 text-amber-200'
                }`}
              >
                {curIsNight ? (
                  <Moon className="w-3 h-3 shrink-0" />
                ) : (
                  <Sun className="w-3 h-3 shrink-0" />
                )}
                <span>
                  {panelSettings.is24HourSystem ? '24 Saat' : curIsNight ? 'Gece' : 'Gündüz'}
                </span>
              </button>
            </div>

            {remainText ? (
              <div
                className={`text-[11px] sm:text-xs font-semibold tabular-nums whitespace-nowrap shrink-0 flex items-center gap-1.5 ${
                  isLight ? 'text-slate-700' : 'text-slate-200'
                }`}
              >
                {currentSh && (
                  <>
                    <span className="font-mono font-bold" style={{ color: themePreset.accentHex }}>
                      %{pctNum}
                    </span>
                    <span className="opacity-35" aria-hidden="true">
                      ·
                    </span>
                  </>
                )}
                <span className="font-medium">{remainText}</span>
              </div>
            ) : null}
          </div>

          {/* Bottom Row: Clean Scannable On-Duty Personnel List + Support Units (Teknik & Güvenlik) */}
          <div
            className={`flex flex-col ${
              widescreen ? 'lg:flex-row lg:items-center lg:justify-between gap-2.5' : 'gap-1'
            } min-w-0`}
          >
            <div
              className={`flex flex-wrap items-center gap-x-2 gap-y-1 min-w-0 ${
                widescreen ? 'flex-1' : 'max-h-[52px] overflow-y-auto no-scrollbar'
              }`}
            >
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
                      className={`text-[11px] sm:text-xs leading-snug inline-flex items-center gap-1 ${
                        item.isSwappedIn
                          ? isLight
                            ? 'px-1.5 py-0.5 rounded-md bg-sky-50 text-sky-900 font-semibold border border-sky-200/80'
                            : 'px-1.5 py-0.5 rounded-md bg-sky-500/15 text-sky-200 font-semibold border border-sky-400/30'
                          : item.isExtraShift
                          ? isLight
                            ? 'px-1.5 py-0.5 rounded-md bg-emerald-50 text-emerald-900 font-semibold border border-emerald-200/80'
                            : 'px-1.5 py-0.5 rounded-md bg-emerald-500/15 text-emerald-200 font-semibold border border-emerald-400/30'
                          : item.isIcap
                          ? isLight
                            ? 'px-1.5 py-0.5 rounded-md bg-amber-50 text-amber-900 font-semibold border border-amber-200/80'
                            : 'px-1.5 py-0.5 rounded-md bg-amber-500/15 text-amber-200 font-semibold border border-amber-400/30'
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
                <span className={`text-[11px] sm:text-xs font-medium leading-tight ${mutedTextClass}`}>
                  {isConfigured
                    ? 'Bu vardiyada aktif nöbetçi personel bulunmuyor'
                    : 'Kurum vardiya kurulumu bekleniyor'}
                </span>
              )}
            </div>

            {(teknikOnDutyText || guvenlikOnDutyText) && (
              <div
                className={`text-[10.5px] sm:text-[11px] font-medium leading-tight flex flex-wrap items-center gap-x-2 gap-y-0.5 ${
                  widescreen
                    ? `pt-1 lg:pt-0 lg:pl-3 border-t lg:border-t-0 lg:border-l shrink-0 ${dividerClass}`
                    : `pt-0.5 border-t ${dividerClass}`
                } ${mutedTextClass}`}
              >
                {teknikOnDutyText && (
                  <span className="truncate max-w-full">
                    <span className="font-semibold opacity-80">Teknik:</span>{' '}
                    <span className={isLight ? 'text-slate-800 font-semibold' : 'text-slate-200 font-semibold'}>
                      {teknikOnDutyText}
                    </span>
                  </span>
                )}
                {teknikOnDutyText && guvenlikOnDutyText && (
                  <span className="opacity-40" aria-hidden="true">
                    •
                  </span>
                )}
                {guvenlikOnDutyText && (
                  <span className="truncate max-w-full">
                    <span className="font-semibold opacity-80">Güvenlik:</span>{' '}
                    <span className={isLight ? 'text-slate-800 font-semibold' : 'text-slate-200 font-semibold'}>
                      {guvenlikOnDutyText}
                    </span>
                  </span>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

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
    </div>
  );
};
