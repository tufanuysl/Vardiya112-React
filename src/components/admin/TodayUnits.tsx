import React from 'react';
import { ChevronRight } from 'lucide-react';
import type { InstitutionUnitDoc } from '../../types';
import { isPersonBasedInstitutionUnit } from '../../shiftEngine';
import type { DayFlow, DutySlot } from './duty';
import type { OnDuty } from './onDuty';
import { dayWord, paleColors, strongColors } from './TodayFlow';
import { atTime, clock, untilTime } from './tr';
import { unitNote } from './unitLabel';

/**
 * Bugün sayfasında kurumun bütün birimleri: her satırda nöbetten çıkan, şu an nöbette olan ve sıradaki.
 * Bilgisayarda üç sütun yan yana, telefonda süren nöbet üstte, öteki ikisi altında durur.
 */

export interface UnitDuty {
  unit: InstitutionUnitDoc;
  /** Yöneticinin düzenleyebildiği birim; ötekilerde yalnız nöbet görünür */
  managed: boolean;
  flow: DayFlow;
  duty: OnDuty;
}

const day = (at: Date, now: Date): string => {
  const word = dayWord(at, now);
  return word ? `${word} ` : '';
};

const Cell: React.FC<{ slot: DutySlot; time: string; className: string }> = ({ slot, time, className }) => (
  <div className={`min-w-0 px-4 py-3 rounded-2xl ${paleColors[slot.kind]} ${className}`}>
    <p className="text-sm font-semibold leading-snug">{time}</p>
    <p className="mt-1 text-[17px] font-bold leading-snug tracking-[-0.01em] break-words">{slot.title}</p>
    {slot.members && <p className="mt-0.5 text-[15px] leading-snug break-words">{slot.members}</p>}
  </div>
);

const EmptyCell: React.FC<{ children: React.ReactNode; className: string }> = ({ children, className }) => (
  <div className={`min-w-0 px-4 py-3 rounded-2xl border-2 border-dashed border-ya-line text-[15px] leading-snug text-ya-sub ${className}`}>{children}</div>
);

const NowCell: React.FC<{ item: UnitDuty; now: Date; className: string }> = ({ item, now, className }) => {
  const { flow, duty } = item;
  const slot = flow.now;
  const extra = duty.people.filter((p) => p.isExtraShift).map((p) => p.name);
  const onCall = [...new Set([...duty.people.filter((p) => p.isIcap).map((p) => p.name), ...duty.standby, ...(flow.standby ? [flow.standby] : [])])];
  const others = (
    <>
      {extra.length > 0 && <p className="mt-0.5 text-[15px] leading-snug break-words">Ek nöbet: {extra.join(', ')}</p>}
      {onCall.length > 0 && <p className="mt-0.5 text-[15px] leading-snug break-words">İcapçı: {onCall.join(', ')}</p>}
    </>
  );
  if (!slot) {
    return (
      <EmptyCell className={className}>
        <p className="font-semibold">{duty.dayStaff ? 'Sabit gündüz personeli çalışıyor' : extra.length ? 'Şu an yalnız ek nöbet var' : 'Şu an nöbet yok'}</p>
        {others}
      </EmptyCell>
    );
  }
  const total = slot.end.getTime() - slot.start.getTime();
  const done = total > 0 ? Math.min(100, Math.max(0, ((now.getTime() - slot.start.getTime()) / total) * 100)) : 0;
  return (
    <div className={`min-w-0 px-4 py-3 rounded-2xl flex flex-col ${strongColors[slot.kind]} ${className}`}>
      <p className="text-sm font-semibold leading-snug">
        <span className="lg:hidden">Şu an nöbette, </span>
        {day(slot.end, now)}
        {untilTime(slot.end)} kadar
      </p>
      <p className={`mt-1 font-extrabold leading-[1.15] tracking-[-0.02em] break-words ${slot.title.length > 26 ? 'text-xl' : 'text-[26px]'}`}>{slot.title}</p>
      {slot.members && <p className="mt-0.5 text-[15px] font-medium leading-snug break-words">{slot.members}</p>}
      {others}
      <span aria-hidden="true" className="mt-auto pt-3 block">
        <span className="block h-1.5 rounded-full bg-current/20 overflow-hidden">
          <span className="block h-full rounded-full bg-current" style={{ width: `${done}%` }} />
        </span>
      </span>
    </div>
  );
};

const UnitName: React.FC<{ item: UnitDuty; onOpen?: () => void }> = ({ item, onOpen }) => {
  const note = unitNote(item.unit);
  const name = (
    <>
      <span className="block text-[17px] font-bold leading-snug break-words">{item.unit.name}</span>
      {note && <span className="block text-sm leading-snug text-ya-sub">{note}</span>}
    </>
  );
  if (!onOpen) return <div className="min-w-0">{name}</div>;
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={`${item.unit.name} çizelgesini aç`}
      className="w-full min-w-0 min-h-11 flex items-center lg:items-start gap-1.5 text-left cursor-pointer group"
    >
      <span className="flex-1 min-w-0 group-hover:underline underline-offset-4">{name}</span>
      <ChevronRight className="w-5 h-5 shrink-0 text-ya-sub lg:mt-0.5" aria-hidden="true" />
    </button>
  );
};

const COLUMNS = 'lg:grid lg:grid-cols-[minmax(130px,190px)_minmax(0,1fr)_minmax(0,1.35fr)_minmax(0,1fr)] lg:gap-x-2.5';

const UnitRow: React.FC<{ item: UnitDuty; now: Date; onOpen?: () => void }> = ({ item, now, onOpen }) => {
  const { prev, next } = item.flow;
  const none = isPersonBasedInstitutionUnit(item.unit) ? 'Nöbet yok' : 'Grup yok';
  return (
    <li className={`${COLUMNS} grid grid-cols-2 gap-1.5 lg:gap-y-0`}>
      <div className="col-span-2 lg:col-span-1 lg:py-3 lg:pr-2">
        <UnitName item={item} onOpen={onOpen} />
      </div>
      <NowCell item={item} now={now} className="col-span-2 lg:col-span-1 lg:col-start-3 lg:row-start-1" />
      {prev ? (
        <Cell slot={prev} time={`${day(prev.end, now)}${atTime(prev.end)} çıktı`} className="lg:col-start-2 lg:row-start-1" />
      ) : (
        <EmptyCell className="lg:col-start-2 lg:row-start-1">{none}</EmptyCell>
      )}
      {next ? (
        <Cell slot={next} time={`${day(next.start, now)}${atTime(next.start)} başlayacak`} className="lg:col-start-4 lg:row-start-1" />
      ) : (
        <EmptyCell className="lg:col-start-4 lg:row-start-1">{none}</EmptyCell>
      )}
    </li>
  );
};

export const TodayUnits: React.FC<{ items: UnitDuty[]; now: Date; onOpen: (unit: InstitutionUnitDoc) => void }> = ({ items, now, onOpen }) => {
  const own = items.filter((i) => i.managed);
  const others = items.filter((i) => !i.managed);
  const list = (label: string, group: UnitDuty[]) => (
    <ul aria-label={label} className="flex flex-col gap-6 lg:gap-2.5">
      {group.map((item) => (
        <UnitRow key={item.unit.id} item={item} now={now} onOpen={item.managed ? () => onOpen(item.unit) : undefined} />
      ))}
    </ul>
  );
  return (
    <div className="flex flex-col gap-6 lg:gap-3">
      <div aria-hidden="true" className={`hidden ${COLUMNS} text-[15px] font-semibold text-ya-sub`}>
        <span />
        <span className="px-1">Nöbetten çıkan</span>
        <span className="px-1 flex items-baseline justify-between gap-3">
          Şu an nöbette
          <span className="font-extrabold text-ya-red tabular-nums">{clock(now)}</span>
        </span>
        <span className="px-1">Sıradaki</span>
      </div>
      {own.length > 0 && list(own.length === 1 ? 'Senin birimin' : 'Birimlerin', own)}
      {others.length > 0 && (
        <>
          {own.length > 0 && (
            <h2 className="mt-1 pt-4 border-t border-ya-line text-[15px] font-semibold leading-snug text-ya-sub">Kurumun öteki birimleri</h2>
          )}
          {list('Kurumun öteki birimleri', others)}
        </>
      )}
    </div>
  );
};
