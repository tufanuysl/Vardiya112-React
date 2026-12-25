import React, { useEffect, useState } from 'react';
import { getPulseResult } from '../../../services/pulseService';
import { PULSE_MIN_RESPONSES, PULSE_QUESTIONS, pulseAverages, pulseMonthKey, type PulseResult } from '../../../utils/pulse';
import { Card, Empty } from '../ui';
import type { PageProps } from './pages';

const MONTHS = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
const monthName = (key: string) => `${MONTHS[Number(key.slice(5, 7)) - 1]} ${key.slice(0, 4)}`;

/** Yönetim > Nabız anketi: son altı ayın birim ortalamaları (5 yanıttan azsa gösterilmez). */
export const PulsePage: React.FC<PageProps> = ({ c }) => {
  const unitId = c.activeUnit?.id || null;
  const [rows, setRows] = useState<Array<{ month: string; result: PulseResult | null }> | null>(null);

  useEffect(() => {
    if (!unitId) return;
    const now = new Date();
    const months = Array.from({ length: 6 }, (_, i) => pulseMonthKey(new Date(now.getFullYear(), now.getMonth() - i, 15)));
    let alive = true;
    Promise.all(months.map(async (month) => ({ month, result: await getPulseResult(unitId, month) }))).then((r) => alive && setRows(r));
    return () => {
      alive = false;
    };
  }, [unitId]);

  if (!unitId) return <Empty>Anket sonuçları için birim seç.</Empty>;

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm leading-relaxed text-ya-sub max-w-[68ch]">
        Personel ayda bir, Ayarlar'dan üç soruyu 1-5 arası yanıtlar. Yanıtlar kişiyle bağlanmaz; bir ayda {PULSE_MIN_RESPONSES}
        kişiden az yanıt varsa sonuç gösterilmez. 5 en iyi demektir.
      </p>
      {rows === null ? (
        <p className="text-[15px] text-ya-sub">Yükleniyor…</p>
      ) : (
        rows.map(({ month, result }) => {
          const avg = result ? pulseAverages(result) : null;
          return (
            <Card key={month} className="p-4 flex flex-col gap-2">
              <p className="text-[15px] font-bold">{monthName(month)}</p>
              {avg ? (
                <>
                  <p className="text-[13px] text-ya-sub">{result?.count} yanıt</p>
                  <ul className="flex flex-col gap-1">
                    {PULSE_QUESTIONS.map((q, i) => (
                      <li key={q} className="flex items-center justify-between gap-3 text-[15px]">
                        <span>{q}</span>
                        <b className={`tabular-nums ${avg[i] <= 2.5 ? 'text-ya-red' : ''}`}>{avg[i].toLocaleString('tr-TR')}</b>
                      </li>
                    ))}
                  </ul>
                </>
              ) : (
                <p className="text-[14px] text-ya-sub">Gösterecek kadar yanıt yok.</p>
              )}
            </Card>
          );
        })
      )}
    </div>
  );
};
