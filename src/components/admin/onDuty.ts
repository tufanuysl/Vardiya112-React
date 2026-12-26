import type { AppSettings, InstitutionUnitDoc, NoteItem, RefRecord, ShiftInstance, UnitRosterNoteDoc } from '../../types';
import {
  addDays,
  addMinutes,
  createLocalDate,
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
  type EffectiveGroupMemberItem,
} from '../../shiftEngine';
import {
  applyUnitDocToLocalState,
  convertCloudNotesToLocalNotes,
  isKutahyaSecurityGuardName,
  isLeakedSecurityRosterOnNonSecurityUnit,
  resolveSlotPersonnelList,
} from '../../services/institutionUnitService';

type Source = { settings: AppSettings; refs: RefRecord[]; notes: NoteItem[] };

export interface OnDuty {
  shift: ShiftInstance | null;
  /** Çizelgedeki kişiler; takas, ek nöbet ve icap işlenmiş hâliyle */
  people: EffectiveGroupMemberItem[];
  /** Güvenlikte o gecenin icapçısı */
  standby: string[];
  /** Teknik ekipte nöbetçi izinliyken gündüz işine sabit personelin bakması */
  dayStaff: boolean;
}

const MANUAL_DUTY = new Set(['24 Saat Nöbet', 'Ek Nöbet', 'Ek Nöbet (Sabah)', 'Ek Nöbet (Akşam)', 'İcap Nöbeti', 'İcap (Sabah)', 'İcap (Akşam)']);

const isAbsence = (n: NoteItem): boolean =>
  n.type !== 'Nöbet Değişimi' &&
  !MANUAL_DUTY.has(n.type) &&
  (['İzin / Rapor', 'Nöbet Boşa Çıkarma', 'Nöbet Sil (Boşalt)'].includes(n.type) ||
    /izin|rapor|yıllık|ücretsiz/.test(`${n.type} ${n.desc}`.toLocaleLowerCase('tr-TR')));

/** Elle girilen ek nöbet, icap ya da 24 saat kaydı şu an sürüyor mu? */
const runsNow = (n: NoteItem, now: Date, settings: AppSettings): boolean => {
  const [dayHours, nightHours] = getShiftDurations(settings);
  const full = n.type === '24 Saat Nöbet' || settings.is24HourSystem;
  const night = !full && (n.swapShiftType === 'AKSAM' || n.type.endsWith('(Akşam)'));
  const startsAt = settings.is24HourSystem ? settings.shift24Start || settings.dayStart : night ? settings.nightStart : settings.dayStart;
  const start = createLocalDate(n.date, startsAt || (night ? '19:00' : '09:00'));
  const end = addMinutes(start, Math.round(Math.max(1, full ? 24 : night ? nightHours : dayHours) * 60));
  return now >= start && now < end;
};

/** Bir birimde şu an kim var: çizelge, takas, ek nöbet, icap ve sabit gündüz personeli birlikte. */
export const onDutyNow = (now: Date, { settings, refs, notes }: Source): OnDuty => {
  const shifts = whoIsOnDutyAt(now, settings, refs, notes);
  const people: EffectiveGroupMemberItem[] = [];
  const standby: string[] = [];
  const add = (item: EffectiveGroupMemberItem) => {
    const name = item.name.trim();
    if (name && !people.some((p) => isSamePersonNameTR(p.name, name))) people.push({ ...item, name });
  };

  for (const shift of shifts) {
    const iso = toISODate(shift.startDT);
    getEffectiveGroupMembersForShift(iso, shift.groupIdx, settings.is24HourSystem ? 'GUNDUZ' : shift.shiftType, settings, refs, notes).memberItems.forEach(add);
    const ref = isSecurityNwhMode(settings) ? getActiveReferenceForDate(iso, refs) : null;
    const idx = ref ? resolveSecurityDaySchedule(iso, ref, settings, notes).standbyGroupIdx : null;
    if (idx !== null && idx >= 0) {
      resolveSlotPersonnelList(settings.groupNames[idx], settings.groupMembers[idx]).forEach((name) => {
        if (!standby.includes(name)) standby.push(name);
      });
    }
  }

  const days = [toISODate(now), toISODate(addDays(now, -1))];
  for (const n of notes) {
    const person = n.swapMyPerson?.trim();
    if (!person || !days.includes(n.date) || !MANUAL_DUTY.has(n.type) || !runsNow(n, now, settings)) continue;
    const off = notes.some((x) => x.date === n.date && isAbsence(x) && x.swapMyPerson && isSamePersonNameTR(x.swapMyPerson, person));
    if (!off) add({ name: person, isExtraShift: !n.type.startsWith('İcap'), isIcap: n.type.startsWith('İcap') });
  }

  let dayStaff = false;
  if (people.length === 0 && isTechnicalTeamMode(settings)) {
    const hour = now.getHours();
    const ref = hour >= parseHM(settings.dayStart)[0] && hour < parseHM(settings.nightStart)[0] ? getActiveReferenceForDate(days[0], refs) : null;
    dayStaff = Boolean(ref && resolveTechnicalDaySchedule(days[0], ref, settings, notes).weekdaySupportCover);
  }
  return { shift: shifts[0] || null, people, standby: standby.filter((s) => !people.some((p) => isSamePersonNameTR(p.name, s))), dayStaff };
};

/** Güvenlik kadrosu yanlışlıkla başka birimin kaydına yazılmışsa o adları ayıklar. */
const withoutLeakedGuards = (unit: InstitutionUnitDoc): InstitutionUnitDoc => {
  if (!isLeakedSecurityRosterOnNonSecurityUnit(unit)) return unit;
  return {
    ...unit,
    groupCycleMode: unit.institutionType === 'TEKNIK' ? 'TECHNICAL_5_2' : '112_CLASSIC',
    groupNames: unit.groupNames.map((name, i) => (isKutahyaSecurityGuardName(name) ? `${i + 1}. Grup` : name)),
    groupMembers: unit.groupMembers.map((raw) =>
      (raw || '')
        .split(/[,;\n]+/)
        .map((s) => s.trim())
        .filter((s) => s && !isKutahyaSecurityGuardName(s))
        .join(', ')
    ),
  };
};

export const peopleOfUnit = (unit: InstitutionUnitDoc): string[] =>
  Array.from({ length: unit.numGroups }, (_, g) => resolveSlotPersonnelList(unit.groupNames?.[g], unit.groupMembers?.[g])).flat();

/** Açık olmayan bir birimin çizelge ayarları ve başlangıç noktası */
export const unitSource = (unit: InstitutionUnitDoc, settings: AppSettings): Pick<Source, 'settings' | 'refs'> => {
  const clean = withoutLeakedGuards(unit);
  const { nextSettings, nextRefs } = applyUnitDocToLocalState(clean, settings, [], clean.refGroupIdx, '');
  return { settings: nextSettings, refs: nextRefs };
};

/** Birimin çizelge kayıtları; yanlışlıkla başka birime yazılmış güvenlik kayıtları ayıklanır. */
export const unitNotes = (unit: InstitutionUnitDoc, raw: UnitRosterNoteDoc[]): UnitRosterNoteDoc[] => {
  if (unit.institutionType === 'GUVENLIK') return raw;
  const own = peopleOfUnit(unit);
  return raw.filter((n) => !isKutahyaSecurityGuardName(n.personName) || own.some((name) => isSamePersonNameTR(name, n.personName)));
};

/** Açık olmayan bir birimin nöbetlerini hesaplamaya yeten her şey */
export const unitDaySource = (unit: InstitutionUnitDoc, settings: AppSettings, raw: UnitRosterNoteDoc[]): Source => ({
  ...unitSource(unit, settings),
  notes: convertCloudNotesToLocalNotes(unitNotes(unit, raw)),
});
