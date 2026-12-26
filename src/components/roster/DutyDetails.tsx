import React, { useEffect, useMemo, useState } from 'react';
import type { AppSettings, InstitutionUnitDoc, NoteItem, RefRecord } from '../../types';
import { isPersonBasedInstitutionUnit, isSamePersonNameTR, toISODate } from '../../shiftEngine';
import {
  convertCloudNotesToLocalNotes,
  getInstitutionMeta,
  isKutahyaSecurityGuardName,
  subscribeToUnitRosterNotes,
} from '../../services/institutionUnitService';
import type { DutyPicture } from '../admin/duty';
import { onDutyNow, peopleOfUnit, unitSource, type OnDuty } from '../admin/onDuty';
import { clock, dayMonth } from '../admin/tr';
import { LinkBtn } from '../admin/ui';

/**
 * Çizelgenin altındaki "2. Grup nöbette" satırının açılan ayrıntısı.
 * Satırda yazan grubu ve adları yinelemez; yalnız orada olmayanları gösterir.
 */

const Line: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => (
  <div className="flex gap-3 text-sm leading-snug">
    <dt className="w-[112px] shrink-0 text-ya-sub break-words">{label}</dt>
    <dd className="flex-1 min-w-0 font-semibold break-words">{children}</dd>
  </div>
);

const names = (duty: OnDuty): string =>
  [
    ...duty.people.map((p) => (p.isIcap ? `${p.name} (icapçı)` : p.name)),
    ...duty.standby.map((name) => `${name} (icapçı)`),
    ...(duty.dayStaff ? ['Sabit gündüz personeli'] : []),
  ].join(', ');

// Birim değiştirince satırlar boşalıp dolmasın diye son gelen kayıtlar elde tutulur
const noteCache = new Map<string, NoteItem[]>();

/** Açık olmayan bir birimde şu an kimin nöbette olduğu */
const OtherUnit: React.FC<{ unit: InstitutionUnitDoc; label: string; settings: AppSettings; now: Date }> = ({ unit, label, settings, now }) => {
  const [notes, setNotes] = useState<NoteItem[]>(() => noteCache.get(unit.id) || []);
  useEffect(
    () =>
      subscribeToUnitRosterNotes(unit.id, (raw) => {
        const own = peopleOfUnit(unit);
        const kept =
          unit.institutionType === 'GUVENLIK'
            ? raw
            : raw.filter((n) => !isKutahyaSecurityGuardName(n.personName) || own.some((name) => isSamePersonNameTR(name, n.personName)));
        const list = convertCloudNotesToLocalNotes(kept);
        noteCache.set(unit.id, list);
        setNotes(list);
      }),
    [unit]
  );
  const source = useMemo(() => unitSource(unit, settings), [unit, settings]);
  const duty = useMemo(() => onDutyNow(now, { ...source, notes }), [now, source, notes]);
  const people = names(duty);
  const group = duty.people.length > 1 && duty.shift && !isPersonBasedInstitutionUnit(unit) ? duty.shift.groupName : '';
  return (
    <Line label={label}>
      {people ? (
        <>
          {group && `${group}: `}
          {people}
        </>
      ) : (
        <span className="font-normal text-ya-sub">Şu an nöbetçi yok</span>
      )}
    </Line>
  );
};

interface DutyDetailsProps {
  now: Date;
  duty: DutyPicture;
  settings: AppSettings;
  refs: RefRecord[];
  notes: NoteItem[];
  units: InstitutionUnitDoc[];
  activeUnit: InstitutionUnitDoc | null;
  onOpenHours?: () => void;
}

export const DutyDetails: React.FC<DutyDetailsProps> = ({ now, duty, settings, refs, notes, units, activeUnit, onOpenHours }) => {
  const { now: current, next, standby } = duty;
  const here = useMemo(() => onDutyNow(now, { settings, refs, notes }), [now, settings, refs, notes]);
  const swapped = here.people.filter((p) => p.isSwappedIn);
  const extra = here.people.filter((p) => p.isExtraShift);
  const onCall = [...here.people.filter((p) => p.isIcap).map((p) => p.name), ...(here.standby.length ? here.standby : standby ? [standby] : [])];

  const city = (activeUnit?.city || settings.weatherCity || '').trim().toLocaleLowerCase('tr-TR');
  const others = units.filter(
    (u) => u.id !== activeUnit?.id && Boolean(u.refDate) && (!city || (u.city || '').trim().toLocaleLowerCase('tr-TR') === city) && peopleOfUnit(u).length > 0
  );
  const labelOf = (unit: InstitutionUnitDoc) =>
    others.some((u) => u.id !== unit.id && u.institutionType === unit.institutionType) ? unit.name : getInstitutionMeta(unit.institutionType).shortLabel;

  const total = current ? current.end.getTime() - current.start.getTime() : 0;
  const share = current && total > 0 ? Math.min(100, Math.max(0, ((now.getTime() - current.start.getTime()) / total) * 100)) : 0;
  const left = current ? Math.max(0, Math.floor((current.end.getTime() - now.getTime()) / 60_000)) : 0;
  const leftText = [left >= 60 && `${Math.floor(left / 60)} saat`, (left % 60 > 0 || left < 60) && `${left % 60} dakika`].filter(Boolean).join(' ');

  const hasOwnLines = Boolean((current && next) || swapped.length || extra.length || onCall.length || here.dayStaff);
  return (
    <div className="max-h-[42dvh] overflow-y-auto flex flex-col gap-3.5 lg:flex-row lg:gap-10">
      {current && (
        <div className="shrink-0 lg:w-[290px] flex flex-col gap-1.5">
          <p className="text-[15px] font-semibold leading-snug">Nöbetin bitmesine {leftText} var</p>
          <div className="flex items-center gap-2.5 text-[13px] text-ya-sub tabular-nums">
            {clock(current.start)}
            <span className="flex-1 h-2 rounded-full bg-ya-select overflow-hidden">
              <span className="block h-full rounded-full bg-ya-redbtn" style={{ width: `${share}%` }} />
            </span>
            {clock(current.end)}
          </div>
        </div>
      )}
      {hasOwnLines && (
        <dl className="lg:flex-1 min-w-0 flex flex-col gap-1.5">
          {here.dayStaff && <Line label="Gündüz mesaisi">Sabit gündüz personeli</Line>}
          {swapped.length > 0 && <Line label="Takasla gelen">{swapped.map((p) => (p.replacedName ? `${p.name} (${p.replacedName} yerine)` : p.name)).join(', ')}</Line>}
          {extra.length > 0 && <Line label="Ek nöbet">{extra.map((p) => p.name).join(', ')}</Line>}
          {onCall.length > 0 && <Line label="İcapçı">{onCall.join(', ')}</Line>}
          {current && next && (
            <Line label="Sıradaki nöbet">
              {next.start.getTime() !== current.end.getTime() &&
                `${toISODate(next.start) === toISODate(now) ? 'bugün' : dayMonth(toISODate(next.start))} ${clock(next.start)}, `}
              {next.title}
              {next.members && `: ${next.members}`}
            </Line>
          )}
        </dl>
      )}
      {others.length > 0 && (
        <section aria-label="Öteki birimlerde şu an nöbette olanlar" className="lg:flex-1 min-w-0 flex flex-col gap-1.5">
          <h3 className="text-sm font-bold">Öteki birimlerde nöbette</h3>
          <dl className="flex flex-col gap-1.5">
            {others.map((u) => (
              <OtherUnit key={u.id} unit={u} label={labelOf(u)} settings={settings} now={now} />
            ))}
          </dl>
        </section>
      )}
      {onOpenHours && (
        <LinkBtn className="self-start shrink-0 lg:-mt-3" onClick={onOpenHours}>
          Vardiya saatleri
        </LinkBtn>
      )}
    </div>
  );
};
