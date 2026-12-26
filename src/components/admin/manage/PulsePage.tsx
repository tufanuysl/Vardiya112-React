import React, { useEffect, useState } from 'react';
import { getPulseResult } from '../../../services/pulseService';
import { PULSE_MIN_RESPONSES, PULSE_QUESTIONS, pulseAverages, pulseMonthKey } from '../../../utils/pulse';
import { Card, Empty, H2 } from '../ui';

const MONTHS = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
const monthName = (key: string) => `${MONTHS[Number(key.slice(5, 7)) - 1]} ${key.slice(0, 4)}`;

interface MonthAverage {
  month: string;
  count: number;
  avg: number[];
}

/** Anketler sayfasının sonunda: personelin ayda bir yanıtladığı üç sorunun son altı aydaki ortalaması. */
export const PulseResults: React.FC<{ unitId: string }> = ({ unitId }) => {
  const [rows, setRows] = useState<MonthAverage[] | null>(null);

  useEffect(() => {
    setRows(null);
    const now = new Date();
    const months = Array.from({ length: 6 }, (_, i) => pulseMonthKey(new Date(now.getFullYear(), now.getMonth() - i, 15)));
    let alive = true;
    void Promise.all(
      months.map(async (month): Promise<MonthAverage[]> => {
        const result = await getPulseResult(unitId, month);
        const avg = result ? pulseAverages(result) : null;
        return result && avg ? [{ month, count: result.count, avg }] : [];
      })
    ).then((r) => alive && setRows(r.flat()));
    return () => {
      alive = false;
    };
  }, [unitId]);

  return (
    <section className="flex flex-col gap-2.5">
      <H2>Aylık nabız anketi</H2>
      <p className="text-sm leading-relaxed text-ya-sub max-w-[68ch]">
        Personel ayda bir, Ayarlar sayfasından üç soruyu 1 ile 5 arasında yanıtlar, 5 en iyisidir. Bir ayda {PULSE_MIN_RESPONSES} kişiden az yanıt gelirse sonuç
        gösterilmez.
      </p>
      {rows === null ? (
        <p className="text-[15px] text-ya-sub">Yükleniyor…</p>
      ) : rows.length === 0 ? (
        <Empty>Son altı ayda gösterecek kadar yanıt yok.</Empty>
      ) : (
        rows.map(({ month, count, avg }) => (
          <Card key={month} className="p-4 flex flex-col gap-2">
            <p className="text-[15px] font-bold">
              {monthName(month)}, <span className="font-normal text-ya-sub">{count} yanıt</span>
            </p>
            <ul className="flex flex-col gap-1">
              {PULSE_QUESTIONS.map((q, i) => (
                <li key={q} className="flex items-center justify-between gap-3 text-[15px]">
                  <span>{q}</span>
                  <b className={`tabular-nums ${avg[i] <= 2.5 ? 'text-ya-red' : ''}`}>{avg[i].toLocaleString('tr-TR')}</b>
                </li>
              ))}
            </ul>
          </Card>
        ))
      )}
    </section>
  );
};
