import type { AppSettings, InstitutionUnitDoc, RefRecord } from '../../types';

/** Kurumun yayındaki çizelgesi; düzenlenen taslak ya da kişisel takvim buna karışmaz. */
export const publishedSchedule = (unit: InstitutionUnitDoc, base: AppSettings): { settings: AppSettings; refs: RefRecord[] } => ({
  settings: {
    ...base,
    numGroups: unit.numGroups,
    is24HourSystem: unit.is24HourSystem,
    dayStart: unit.dayStart,
    dayEnd: unit.dayEnd,
    nightStart: unit.nightStart,
    nightEnd: unit.nightEnd,
    shift24Start: unit.shift24Start,
    restHours: unit.restHours,
    dayRestHours: unit.dayRestHours,
    nightRestHours: unit.nightRestHours,
    shiftTransition: unit.shiftTransition,
    groupCycleMode: unit.groupCycleMode,
    groupNames: Array.from({ length: unit.numGroups }, (_, i) => unit.groupNames[i] || `${i + 1}. Grup`),
    groupMembers: Array.from({ length: unit.numGroups }, (_, i) => unit.groupMembers[i] || ''),
  },
  refs: [
    {
      validFrom: '1970-01-01',
      myGroupIdx: Math.max(0, Math.min(unit.numGroups - 1, unit.refGroupIdx)),
      refDate: unit.refDate,
      refType: unit.refType,
    },
  ],
});
