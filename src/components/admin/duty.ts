import type { AppSettings, NoteItem, RefRecord, ShiftInstance } from '../../types';
import {
  isPersonBasedInstitutionUnit,
  isSamePersonNameTR,
  getDayShifts,
  getEffectiveGroupMembersForShift,
  isSecurityNwhMode,
  resolveSecurityDaySchedule,
  toISODate,
  whoIsOnDutyAt,
} from '../../shiftEngine';
import { resolveSlotPersonnelList } from '../../services/institutionUnitService';
import { addDays } from './tr';

export interface DutySlot {
  key: string;
  groupIdx: number;
  /** Büyük yazılan ad: grup adı; tek kişilik gruplarda kişinin adı */
  title: string;
  members: string;
  kind: 'day' | 'night' | 'full';
  start: Date;
  end: Date;
}

export interface DutyPicture {
  now: DutySlot | null;
  next: DutySlot | null;
  /** Çizgide gösterilen nöbet günü: gündüz ve gece */
  bar: DutySlot[];
  /** Güvenlikte o günün icapçısı */
  standby: string;
}

/** Bugün sayfasının akışı: biten, süren ve gelecek iki nöbet */
export interface DayFlow extends DutyPicture {
  prev: DutySlot | null;
  later: DutySlot | null;
}

type Source = { settings: AppSettings; refs: RefRecord[]; notes: NoteItem[] };

const toSlot = (shift: ShiftInstance, { settings, refs, notes }: Source): DutySlot => {
  const full = settings.is24HourSystem || shift.durationHours >= 24;
  const eff = getEffectiveGroupMembersForShift(
    toISODate(shift.startDT),
    shift.groupIdx,
    full ? 'GUNDUZ' : shift.shiftType,
    settings,
    refs,
    notes
  );
  // İzin yüzünden tek kişi kalan grup yine grup adıyla anılır
  const single =
    eff.memberItems.length === 1 &&
    resolveSlotPersonnelList(settings.groupNames[shift.groupIdx], settings.groupMembers[shift.groupIdx]).length <= 1;
  const names = eff.memberItems.map((m) => m.name).join(', ') || eff.membersText;
  // Teknik ve güvenlikte grup yok: nöbeti kişinin adı anlatır
  const personBased = isPersonBasedInstitutionUnit(settings);
  return {
    key: `${shift.groupIdx}-${shift.startDT.getTime()}`,
    groupIdx: shift.groupIdx,
    title: personBased ? names || `${shift.groupIdx + 1}. sıra` : single ? eff.memberItems[0].name : shift.groupName,
    members: personBased ? '' : single ? (shift.groupName === eff.memberItems[0].name ? '' : shift.groupName) : names,
    kind: full ? 'full' : shift.shiftType === 'GUNDUZ' ? 'day' : 'night',
    start: shift.startDT,
    end: shift.endDT,
  };
};

export const slotsOfDay = (iso: string, source: Source): DutySlot[] => {
  const { dayShift, nightShift } = getDayShifts(iso, source.settings, source.refs, source.notes);
  const list = [dayShift, nightShift].filter((s): s is ShiftInstance => Boolean(s));
  const slots = list.map((s) => toSlot(s, source));
  // 24 saatlik düzende iki vardiya da aynı nöbeti gösterir
  return slots.filter((slot, i) => slots.findIndex((x) => x.key === slot.key) === i);
};

const upcomingSlots = (now: Date, current: DutySlot | null, source: Source): DutySlot[] =>
  [0, 1, 2, 3, 4]
    .flatMap((days) => slotsOfDay(addDays(toISODate(now), days), source))
    .filter((s) => s.start.getTime() > now.getTime() || (current && s.start.getTime() >= current.end.getTime()))
    .sort((a, b) => a.start.getTime() - b.start.getTime());

export const dutyPicture = (now: Date, source: Source): DutyPicture => {
  const today = toISODate(now);
  const live = whoIsOnDutyAt(now, source.settings, source.refs, source.notes)[0];
  const current = live ? toSlot(live, source) : null;
  const barDay = current ? toISODate(current.start) : today;

  let standby = '';
  if (isSecurityNwhMode(source.settings) && source.refs[0]) {
    const plan = resolveSecurityDaySchedule(barDay, source.refs[0], source.settings, source.notes);
    if (plan.standbyGroupIdx !== null && plan.standbyGroupIdx >= 0) {
      standby = resolveSlotPersonnelList(
        source.settings.groupNames[plan.standbyGroupIdx],
        source.settings.groupMembers[plan.standbyGroupIdx]
      ).join(', ');
    }
  }
  return { now: current, next: upcomingSlots(now, current, source)[0] || null, bar: slotsOfDay(barDay, source), standby };
};

export const dayFlow = (now: Date, source: Source): DayFlow => {
  const picture = dutyPicture(now, source);
  const from = (picture.now?.start ?? now).getTime();
  const past = [-4, -3, -2, -1, 0]
    .flatMap((days) => slotsOfDay(addDays(toISODate(now), days), source))
    .filter((s) => s.end.getTime() <= from)
    .sort((a, b) => b.end.getTime() - a.end.getTime());
  const nextStart = picture.next?.start.getTime() ?? Infinity;
  return {
    ...picture,
    prev: past[0] || null,
    later: upcomingSlots(now, picture.now, source).find((s) => s.start.getTime() > nextStart) || null,
  };
};

/** Kişinin takas ve izinler işlendikten sonraki sıradaki nöbetleri */
export const nextShiftsOf = (person: string, now: Date, count: number, source: Source): Array<{ iso: string; kind: DutySlot['kind'] }> => {
  const today = toISODate(now);
  const found: Array<{ iso: string; kind: DutySlot['kind'] }> = [];
  for (let i = 0; i < 45 && found.length < count; i += 1) {
    const iso = addDays(today, i);
    const { dayShift, nightShift } = getDayShifts(iso, source.settings, source.refs, source.notes);
    const seen = new Set<string>();
    [dayShift, nightShift].forEach((shift) => {
      if (!shift || shift.startDT.getTime() <= now.getTime()) return;
      const slot = toSlot(shift, source);
      if (seen.has(slot.key)) return;
      seen.add(slot.key);
      const eff = getEffectiveGroupMembersForShift(
        iso,
        shift.groupIdx,
        slot.kind === 'full' ? 'GUNDUZ' : shift.shiftType,
        source.settings,
        source.refs,
        source.notes
      );
      if (eff.memberItems.some((m) => isSamePersonNameTR(m.name, person))) found.push({ iso, kind: slot.kind });
    });
  }
  return found.slice(0, count);
};
