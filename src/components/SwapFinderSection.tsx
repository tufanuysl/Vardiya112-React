import React, { useMemo, useState } from 'react';
import { Search, X } from 'lucide-react';
import type { AppSettings, RefRecord } from '../types';
import { getActiveReferenceForDate, groupLabelOf } from '../shiftEngine';
import { findSwapCandidates, isSwapFinderSupported, type SwapTakeOption } from '../utils/swapFinder';

const TR_DAYS = ['Paz', 'Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt'];
const TR_MONTHS = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'];

const shortDate = (iso: string): string => {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(y, m - 1, d, 12);
  return `${d} ${TR_MONTHS[m - 1]} ${TR_DAYS[dt.getDay()]}`;
};

const typeLabel = (t: SwapTakeOption['shiftType'], settings: AppSettings) =>
  settings.is24HourSystem ? '24 Sa' : t === 'AKSAM' ? 'Gece' : 'Sabah';

interface Props {
  settings: AppSettings;
  refHistory: RefRecord[];
  /** Önümüzdeki günlerde kişinin kendi nöbetleri. */
  myShifts: Array<{ iso: string; label: string }>;
  isLight: boolean;
  onStartSwapWith: (giveDate: string, person: string, takeDate: string, takeShiftType: 'GUNDUZ' | 'AKSAM') => void;
}

/** Takas panosunda "Kim müsait?": vermek istenen nöbet için o gün boş olan grupları ve karşılık nöbetleri gösterir. */
export const SwapFinderSection: React.FC<Props> = ({ settings, refHistory, myShifts, isLight, onStartSwapWith }) => {
  const [open, setOpen] = useState(false);
  const [giveDate, setGiveDate] = useState('');
  const [picked, setPicked] = useState<Record<number, number>>({});

  const myGroupIdx = giveDate ? getActiveReferenceForDate(giveDate, refHistory)?.myGroupIdx ?? null : null;
  const candidates = useMemo(
    () =>
      giveDate && myGroupIdx !== null && myGroupIdx >= 0
        ? findSwapCandidates(giveDate, myGroupIdx, settings, refHistory)
        : [],
    [giveDate, myGroupIdx, settings, refHistory]
  );

  if (!isSwapFinderSupported(settings)) return null;

  const muted = isLight ? 'text-slate-600' : 'text-slate-400';
  const rowClass = isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-900/70 border-slate-800';
  const chipBase = isLight ? 'bg-white border-slate-300 text-slate-800' : 'bg-slate-800 border-slate-700 text-slate-100';
  const chipOn = isLight ? 'bg-slate-900 border-slate-900 text-white' : 'bg-white border-white text-slate-900';

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={`min-h-[44px] rounded-xl border border-dashed text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer ${
          isLight ? 'border-slate-400 text-slate-700' : 'border-slate-600 text-slate-200'
        }`}
      >
        <Search className="w-4 h-4" />
        Kim müsait? Takas bul
      </button>
    );
  }

  return (
    <section className={`rounded-2xl border p-3 flex flex-col gap-2.5 ${rowClass}`} aria-label="Takas bulucu">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-xs font-bold">Hangi nöbetin için takas arıyorsun?</h3>
        <button
          type="button"
          aria-label="Takas bulucuyu kapat"
          onClick={() => {
            setOpen(false);
            setGiveDate('');
          }}
          className={`w-9 h-9 rounded-lg flex items-center justify-center cursor-pointer ${muted}`}
        >
          <X className="w-4 h-4" />
        </button>
      </div>
      {myShifts.length === 0 ? (
        <p className={`text-[13px] ${muted}`}>Önümüzdeki 30 günde nöbetin görünmüyor.</p>
      ) : (
        <div className="flex flex-wrap gap-1.5">
          {myShifts.map((s) => (
            <button
              key={s.iso}
              type="button"
              aria-pressed={giveDate === s.iso}
              onClick={() => {
                setGiveDate(s.iso);
                setPicked({});
              }}
              className={`min-h-[40px] px-2.5 rounded-xl border text-[11px] font-bold tabular-nums cursor-pointer ${
                giveDate === s.iso ? chipOn : chipBase
              }`}
            >
              {shortDate(s.iso)} · {s.label}
            </button>
          ))}
        </div>
      )}

      {giveDate && (
        <div className="flex flex-col gap-2">
          {candidates.length === 0 ? (
            <p className={`text-[13px] ${muted}`}>O gün boşta olan grup bulunamadı.</p>
          ) : (
            <>
              <p className={`text-[12px] leading-snug ${muted}`}>
                {shortDate(giveDate)} günü nöbeti olmayanlar. Karşılığında alabileceğin nöbetler iki tarafın dinlenmesine
                göre sıralandı.
              </p>
              <ul className="flex flex-col gap-2">
                {candidates.map((c) => {
                  const optIdx = picked[c.groupIdx] ?? 0;
                  const opt = c.options[optIdx];
                  const people = c.members.length > 0 ? c.members : [groupLabelOf(settings, c.groupIdx)];
                  return (
                    <li
                      key={c.groupIdx}
                      className={`rounded-xl border p-2.5 flex flex-col gap-2 ${
                        isLight ? 'bg-white border-slate-200' : 'bg-slate-950 border-slate-800'
                      }`}
                    >
                      <div className="text-[13px] font-extrabold">
                        {groupLabelOf(settings, c.groupIdx)}
                        {c.members.length > 0 && <span className={`font-semibold ${muted}`}> · {c.members.join(', ')}</span>}
                      </div>
                      {c.options.length === 0 ? (
                        <p className={`text-[12px] ${muted}`}>
                          İki hafta içinde karşılık verebileceği uygun nöbet yok; yalnız senin yerine girebilir.
                        </p>
                      ) : (
                        <>
                          <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Karşılığında alacağın nöbet">
                            {c.options.map((o, i) => (
                              <button
                                key={`${o.date}-${o.shiftType}`}
                                type="button"
                                role="radio"
                                aria-checked={i === optIdx}
                                onClick={() => setPicked((p) => ({ ...p, [c.groupIdx]: i }))}
                                className={`min-h-[36px] px-2 rounded-lg border text-[11px] font-bold tabular-nums cursor-pointer ${
                                  i === optIdx ? chipOn : chipBase
                                }`}
                              >
                                {shortDate(o.date)} · {typeLabel(o.shiftType, settings)}
                              </button>
                            ))}
                          </div>
                          <p
                            className={`text-[12px] leading-snug ${
                              opt.shortestRest === null ? 'text-emerald-600' : isLight ? 'text-amber-700' : 'text-amber-300'
                            }`}
                          >
                            {opt.shortestRest === null
                              ? 'İki tarafın dinlenmesi de düzende kalıyor.'
                              : `Birinizin dinlenmesi ${opt.shortestRest} saate iniyor.`}
                          </p>
                          <div className="flex flex-wrap gap-1.5">
                            {people.map((name) => (
                              <button
                                key={name}
                                type="button"
                                onClick={() => onStartSwapWith(giveDate, name, opt.date, opt.shiftType)}
                                className="min-h-[36px] px-2.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-extrabold cursor-pointer"
                              >
                                {name} ile dilekçe aç
                              </button>
                            ))}
                          </div>
                        </>
                      )}
                    </li>
                  );
                })}
              </ul>
              <p className={`text-[12px] leading-snug ${muted}`}>
                İzinli ya da raporlu olanlar listede görünebilir. Asıl değişim yine dilekçe ve onaylarla yapılır.
              </p>
            </>
          )}
        </div>
      )}
    </section>
  );
};
