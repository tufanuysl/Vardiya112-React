import React, { useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Btn, IconBtn, Sheet } from '../admin/ui';
import { MONTH_NAMES_TR } from './rosterMeta';

/** Çizelgenin ayını seçme penceresi */
export const RosterMonthPicker: React.FC<{
  isLight: boolean;
  year: number;
  month: number;
  onPick: (year: number, month: number) => void;
  onClose: () => void;
}> = ({ isLight, year, month, onPick, onClose }) => {
  const [shown, setShown] = useState(year);
  const now = new Date();
  const thisMonth = now.getMonth() + 1;
  const thisYear = now.getFullYear();
  const pick = (y: number, m: number) => {
    onPick(y, m);
    onClose();
  };
  return (
    <Sheet isLight={isLight} title="Ay seç" onClose={onClose}>
      <div className="flex items-center justify-between">
        <IconBtn label="Önceki yıl" onClick={() => setShown(shown - 1)}>
          <ChevronLeft className="w-[22px] h-[22px]" aria-hidden="true" />
        </IconBtn>
        <p aria-live="polite" className="text-xl font-bold tabular-nums">
          {shown}
        </p>
        <IconBtn label="Sonraki yıl" onClick={() => setShown(shown + 1)}>
          <ChevronRight className="w-[22px] h-[22px]" aria-hidden="true" />
        </IconBtn>
      </div>
      <div className="grid grid-cols-3 gap-2">
        {MONTH_NAMES_TR.map((name, i) => {
          const on = shown === year && i + 1 === month;
          const current = shown === thisYear && i + 1 === thisMonth;
          return (
            <Btn key={name} kind={on ? 'solid' : 'outline'} aria-current={on ? 'date' : undefined} className="flex-col !gap-0 !px-1 min-h-[52px]" onClick={() => pick(shown, i + 1)}>
              {name}
              {current && <span className="text-xs font-medium opacity-80">Bu ay</span>}
            </Btn>
          );
        })}
      </div>
      {!(year === thisYear && month === thisMonth) && <Btn onClick={() => pick(thisYear, thisMonth)}>Bu aya dön</Btn>}
    </Sheet>
  );
};
