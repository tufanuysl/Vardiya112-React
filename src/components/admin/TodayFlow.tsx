import React from 'react';
import { toISODate } from '../../shiftEngine';
import type { DayFlow, DutySlot } from './duty';
import { addDays, clock, dayMonth } from './tr';
import { Empty } from './ui';

/** Kurumda tek birim varken Bugün sayfasının gün akışı: biten, süren ve gelecek nöbetler */

export const paleColors: Record<DutySlot['kind'], string> = {
  day: 'bg-ya-day text-ya-dayink',
  night: 'bg-ya-night text-ya-nightink',
  full: 'bg-ya-full text-ya-fullink',
};
export const strongColors: Record<DutySlot['kind'], string> = {
  day: 'bg-ya-sun text-ya-sunink',
  night: 'bg-ya-moon text-ya-moonink',
  full: 'bg-ya-whole text-ya-wholeink',
};
const railColors: Record<DutySlot['kind'], string> = { day: 'bg-ya-sun', night: 'bg-ya-moon', full: 'bg-ya-whole' };
const EMPTY_RAIL = 'bg-ya-line';

/** Bugünün saati tek başına yazılır; başka günün saatinin önüne günü gelir. */
export const dayWord = (at: Date, now: Date): string => {
  const iso = toISODate(at);
  const today = toISODate(now);
  if (iso === today) return '';
  if (iso === addDays(today, -1)) return 'Dün';
  return iso === addDays(today, 1) ? 'Yarın' : dayMonth(iso);
};
export const whenText = (at: Date, now: Date): string => [dayWord(at, now), clock(at)].filter(Boolean).join(' ');

/** Akıştaki bir olay: yöneticiden bir şey bekleyen talep ya da hesap */
export interface Waiting {
  id: string;
  at: number;
  /** Birden çok birimi olan yönetici için birimin kısa adı */
  where?: string;
  title: string;
  notes: string[];
  actions: React.ReactNode;
}

export const Notes: React.FC<{ lines: string[] }> = ({ lines }) => (
  <>
    {lines.filter(Boolean).map((line) => (
      <p key={line} className="text-[15px] leading-snug text-ya-sub break-words">
        {line}
      </p>
    ))}
  </>
);

/* Telefon: günün akışı yukarıdan aşağı */

const Step: React.FC<{
  at: Date | null;
  now: Date;
  rail: string;
  title: string;
  notes?: string[];
  duty?: boolean;
  first?: boolean;
  last?: boolean;
  children?: React.ReactNode;
}> = ({ at, now, rail, title, notes = [], duty, first, last, children }) => {
  const day = at ? dayWord(at, now) : '';
  return (
    <li className="flex gap-3.5">
      <span className="w-[52px] shrink-0 text-right leading-snug tabular-nums">
        {day && <span className="block text-[15px] font-bold">{day}</span>}
        {at && <span className={`block ${day ? 'text-[13px] text-ya-sub' : 'text-[15px] font-bold'}`}>{clock(at)}</span>}
      </span>
      <span aria-hidden="true" className={`w-3.5 shrink-0 ${rail} ${first ? 'rounded-t-[7px]' : ''} ${last ? 'rounded-b-[7px]' : ''}`} />
      <div className={`flex-1 min-w-0 flex flex-col gap-0.5 ${last ? 'pb-1' : 'pb-6'}`}>
        <p className={`font-bold leading-snug break-words ${duty ? 'text-[19px] tracking-[-0.01em]' : 'text-[17px]'}`}>{title}</p>
        <Notes lines={notes} />
        {children && <div className="mt-2">{children}</div>}
      </div>
    </li>
  );
};

export const PhoneFlow: React.FC<{ flow: DayFlow; waiting: Waiting[]; now: Date }> = ({ flow, waiting, now }) => {
  const { now: current, next, later, standby } = flow;
  const railNow = current ? railColors[current.kind] : EMPTY_RAIL;
  const dutyStart = current?.start.getTime() ?? Infinity;
  const before = waiting.filter((w) => w.at < dutyStart);
  const during = waiting.filter((w) => w.at >= dutyStart);
  const event = (w: Waiting, rail: string, first: boolean) => (
    <Step key={w.id} at={w.at ? new Date(w.at) : null} now={now} rail={rail} title={w.title} notes={w.notes} first={first}>
      {w.actions}
    </Step>
  );
  const comingSlots = [next, later].filter((s): s is DutySlot => Boolean(s));

  return (
    <ol className="max-w-[680px] flex flex-col">
      {before.map((w, i) => event(w, EMPTY_RAIL, i === 0))}
      {current && (
        <Step
          duty
          at={current.start}
          now={now}
          rail={railNow}
          title={`${current.title} nöbeti aldı`}
          notes={[current.members, standby && `İcapçı: ${standby}`]}
          first={before.length === 0}
        />
      )}
      {during.map((w) => event(w, railNow, false))}
      <li>
        <div className="flex items-center">
          <span className="w-[52px] shrink-0 text-right text-[15px] font-extrabold text-ya-red tabular-nums">{clock(now)}</span>
          <span aria-hidden="true" className={`w-3.5 h-[26px] ml-3.5 shrink-0 ${railNow} ${!current && waiting.length === 0 ? 'rounded-t-[7px]' : ''}`} />
          <span aria-hidden="true" className="flex-1 h-[3px] -ml-5 rounded-sm bg-ya-redbtn" />
          <span className="ml-2.5 text-[15px] font-bold text-ya-red">{current ? 'Şimdi' : 'Şimdi nöbette kimse yok'}</span>
        </div>
        <span aria-hidden="true" className={`block w-3.5 h-5 ml-[66px] ${railNow} ${comingSlots.length === 0 ? 'rounded-b-[7px]' : ''}`} />
      </li>
      {comingSlots.map((s, i) => (
        <Step
          duty
          key={s.key}
          at={s.start}
          now={now}
          rail={railColors[s.kind]}
          title={`${s.title} nöbeti alacak`}
          notes={[s.members]}
          last={i === comingSlots.length - 1}
        />
      ))}
    </ol>
  );
};

/* Bilgisayar: biten, süren ve gelecek nöbetler yan yana; üstteki çizgide şu an */

interface Segment {
  key: string;
  start: Date;
  end: Date;
  slot: DutySlot | null;
}
/** Nöbetler arasında boşluk varsa (hafta içi gündüzü boş güvenlik gibi) o da çizgide dar bir yer tutar. */
const toSegments = (slots: DutySlot[]): Segment[] =>
  slots.flatMap((slot, i) => {
    const before = slots[i - 1];
    const segment: Segment = { key: slot.key, start: slot.start, end: slot.end, slot };
    return before && slot.start.getTime() - before.end.getTime() > 60_000
      ? [{ key: `bos-${slot.key}`, start: before.end, end: slot.start, slot: null }, segment]
      : [segment];
  });

export const WideFlow: React.FC<{ flow: DayFlow; now: Date }> = ({ flow, now }) => {
  const { prev, now: current, next, later, standby } = flow;
  const segments = toSegments([prev, current, next, later].filter((s): s is DutySlot => Boolean(s)));
  if (segments.length === 0) return <Empty>Bu birimin nöbet düzeni henüz tanımlı değil.</Empty>;

  const weight = (s: Segment) => (s.slot ? 1 : 0.55);
  const total = segments.reduce((sum, s) => sum + weight(s), 0);
  const time = now.getTime();
  let mark = 0;
  segments.forEach((s) => {
    const part = (time - s.start.getTime()) / (s.end.getTime() - s.start.getTime());
    mark += (Math.min(1, Math.max(0, part)) * weight(s) * 100) / total;
  });
  const left = `${mark}%`;
  const stateOf = (s: DutySlot) =>
    s.key === current?.key ? 'Şu an nöbette' : s.key === prev?.key ? 'Bitti' : s.key === next?.key ? 'Sonraki nöbet' : 'Ardından';

  return (
    <div className="overflow-x-auto -mx-1 px-1">
      <div className="min-w-[700px]">
        <div aria-hidden="true" className="relative h-[52px]">
          <span
            className="absolute top-0 text-[15px] font-extrabold text-ya-red whitespace-nowrap tabular-nums"
            style={{ left, transform: `translateX(-${mark < 4 ? 0 : mark > 96 ? 100 : 50}%)` }}
          >
            {clock(now)}
          </span>
          <span className="absolute inset-x-0 top-[33px] h-1.5 rounded-full bg-ya-line" />
          <span className="absolute left-0 top-[33px] h-1.5 rounded-full bg-ya-redbtn" style={{ width: left }} />
          <span className="absolute top-[26px] w-5 h-5 -ml-2.5 rounded-full border-4 border-ya-card bg-ya-redbtn shadow-[0_0_0_1px_#E11D48]" style={{ left }} />
        </div>
        <ol className="grid" style={{ gridTemplateColumns: segments.map((s) => `minmax(0,${weight(s)}fr)`).join(' ') }}>
          {segments.map((s, i) => {
            const on = s.slot && s.slot.key === current?.key;
            return (
              <li key={s.key} className={`min-w-0 flex flex-col gap-1.5 ${i < segments.length - 1 ? 'pr-1.5' : ''}`}>
                <span className="text-[15px] font-semibold text-ya-sub tabular-nums">{whenText(s.start, now)}</span>
                {s.slot ? (
                  <div
                    className={`flex-1 min-h-[210px] px-[18px] py-4 rounded-2xl flex flex-col justify-between gap-6 ${
                      s.slot.key === prev?.key || s.slot.key === later?.key ? paleColors[s.slot.kind] : strongColors[s.slot.kind]
                    }`}
                  >
                    <p className="text-[15px] font-semibold">{stateOf(s.slot)}</p>
                    <div className="min-w-0">
                      <p
                        className={`font-extrabold leading-[1.1] tracking-[-0.025em] break-words ${
                          s.slot.title.length > 18 ? 'text-xl' : on ? 'text-[34px]' : 'text-[26px]'
                        }`}
                      >
                        {s.slot.title}
                      </p>
                      {s.slot.members && <p className="mt-1.5 text-[15px] font-medium leading-relaxed break-words">{s.slot.members}</p>}
                      {on && standby && <p className="mt-1.5 text-[15px] font-medium leading-relaxed">İcapçı: {standby}</p>}
                    </div>
                  </div>
                ) : (
                  <div className="flex-1 px-3 py-4 rounded-2xl border-2 border-dashed border-ya-line text-[15px] font-semibold text-ya-sub">Nöbet yok</div>
                )}
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
};
