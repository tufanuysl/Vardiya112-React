import React from 'react';
import type { AppSettings, RefRecord } from '../../types';
import { groupLabelOf, isSecurityNwhMode, querySingleDayForGroup, toISODate } from '../../shiftEngine';
import { isWeekendOrOfficialHoliday } from '../../utils/turkishHolidays';
import { addDays, dateOf, fullDay } from '../admin/tr';
import { Btn, Card, Field, H2, Row, Segmented, Select, TextInput, yaScope } from '../admin/ui';

/** Bir birime bağlı olmadan kullanan kişinin nöbet sırasını başlattığı sayfa. Birimlerde bunu yönetici seçer. */
export const OwnShiftStart: React.FC<{
  isLight: boolean;
  settings: AppSettings;
  groupIdx: number;
  date: string;
  shift: 'GUNDUZ' | 'AKSAM';
  onGroup: (idx: number) => void;
  onDate: (iso: string) => void;
  onShift: (shift: 'GUNDUZ' | 'AKSAM') => void;
  onSave: () => void;
}> = ({ isLight, settings, groupIdx, date, shift, onGroup, onDate, onShift, onSave }) => {
  const count = Math.max(1, settings.numGroups || 4);
  const nightOnly = isSecurityNwhMode(settings) && Boolean(date) && !isWeekendOrOfficialHoliday(date);
  const effective = nightOnly ? 'AKSAM' : shift;
  const start = date || toISODate(new Date());
  const ref: RefRecord = { validFrom: '1970-01-01', myGroupIdx: Math.min(count - 1, Math.max(0, groupIdx)), refDate: start, refType: effective };
  const upcoming = Array.from({ length: 21 }, (_, i) => addDays(start, i))
    .map((iso) => ({ iso, info: querySingleDayForGroup(iso, ref.myGroupIdx, settings, [ref], []) }))
    .filter(({ info }) => info.dayShift || info.nightShift)
    .slice(0, 5);

  return (
    <div className={`${yaScope(isLight)} !bg-transparent flex flex-col gap-5 pb-6 animate-fade-in`}>
      <p className="text-[15px] text-ya-sub leading-relaxed">Nöbet tuttuğun bir günü seç. Öteki nöbetlerin bu günden hesaplanır.</p>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Hangi gruptasın?">
          <Select value={ref.myGroupIdx} onChange={(e) => onGroup(Number(e.target.value))}>
            {Array.from({ length: count }, (_, i) => (
              <option key={i} value={i}>
                {groupLabelOf(settings, i)}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Nöbet tuttuğun gün">
          <TextInput type="date" value={date} onChange={(e) => onDate(e.target.value)} />
        </Field>
      </div>
      {!settings.is24HourSystem && (
        <div className="flex flex-col gap-1.5">
          <H2>O gün hangi nöbetteydin?</H2>
          {nightOnly ? (
            <p className="text-[15px] text-ya-sub">Hafta içi yalnız gece nöbeti var.</p>
          ) : (
            <Segmented
              label="O günkü nöbet"
              value={effective}
              options={[
                { id: 'GUNDUZ', label: `Gündüz, ${settings.dayStart}` },
                { id: 'AKSAM', label: `Gece, ${settings.nightStart}` },
              ]}
              onChange={onShift}
            />
          )}
        </div>
      )}
      <div className="flex flex-col gap-2">
        <H2>Buna göre nöbetlerin</H2>
        <Card>
          {upcoming.map(({ iso, info }) => (
            <Row key={iso} dense title={fullDay(dateOf(iso))} right={<span className="text-[15px] font-semibold">{info.dayShift && info.nightShift ? '24 saat' : info.dayShift ? 'Gündüz' : 'Gece'}</span>} />
          ))}
        </Card>
      </div>
      <Btn kind="solid" big disabled={!date} onClick={onSave}>
        Kaydet
      </Btn>
    </div>
  );
};
