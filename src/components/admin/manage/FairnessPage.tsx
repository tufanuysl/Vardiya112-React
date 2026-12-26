import React, { useMemo, useState } from 'react';
import { dutyNameOf, toISODate } from '../../../shiftEngine';
import { computeGroupFairness, computePersonFairness, isAboveAverage, type FairnessRecord } from '../../../utils/fairness';
import { Card, Empty, H2, Select } from '../ui';
import type { PageProps } from './pages';

const Cell: React.FC<{ value: number; all: number[] }> = ({ value, all }) => {
  const high = isAboveAverage(value, all);
  return (
    <td className={`px-3 py-2.5 text-right tabular-nums ${high ? 'font-extrabold text-ya-red' : ''}`}>
      {value}
      {high && <span className="sr-only"> (ortalamanın üstünde)</span>}
    </td>
  );
};

/** Yönetim > Nöbet dağılımı: yıl içinde kim ne kadar bayram, hafta sonu, gece ve takas tuttu. */
export const FairnessPage: React.FC<PageProps> = ({ c }) => {
  const thisYear = new Date().getFullYear();
  const [year, setYear] = useState(thisYear);
  const lock = c.uiContext.lockedGroupIdx;
  const groupName = (g: number) => dutyNameOf(c.draftPreviewSettings, g);

  const groups = useMemo(() => {
    if (!c.saved) return [];
    const until = year === thisYear ? toISODate(new Date()) : undefined;
    const rows = computeGroupFairness(year, c.saved.settings, c.saved.refs, until);
    return lock === null ? rows : rows.filter((r) => r.groupIdx === lock);
  }, [c.saved, year, thisYear, lock]);

  const people = useMemo(() => {
    const records: FairnessRecord[] = (c.activeUnitCloudNotes || []).map((n) => ({
      date: n.date,
      type: n.type,
      personName: n.personName,
      groupIdx: n.groupIdx,
      swapWithPerson: n.swapWithPerson,
    }));
    const rows = computePersonFairness(year, records);
    return lock === null ? rows : rows.filter((r) => r.groupIdx === lock || r.groupIdx === -1);
  }, [c.activeUnitCloudNotes, year, lock]);

  if (!c.activeUnit || !c.saved) return <Empty>Nöbet dağılımını görmek için birim seç.</Empty>;

  const col = <K extends keyof (typeof groups)[number]>(k: K) => groups.map((g) => g[k] as number);
  const pcol = <K extends keyof (typeof people)[number]>(k: K) => people.map((p) => p[k] as number);
  const th = 'px-3 py-2.5 text-right font-semibold text-ya-sub';

  return (
    <div className="flex flex-col gap-4">
      <div className="w-full sm:w-[200px]">
        <Select aria-label="Hangi yıl?" value={String(year)} onChange={(e) => setYear(Number(e.target.value))}>
          {[thisYear, thisYear - 1, thisYear - 2].map((y) => (
            <option key={y} value={y}>
              {y}
              {y === thisYear ? ' (bugüne kadar)' : ''}
            </option>
          ))}
        </Select>
      </div>
      <p className="text-sm leading-relaxed text-ya-sub max-w-[68ch]">
        Kırmızı sayılar ortalamadan belirgin yüksek. Grup sayıları çizelge düzeninden, kişi sayıları birimdeki takas, icap
        ve ek nöbet kayıtlarından hesaplanır.
      </p>

      <section className="flex flex-col gap-2">
        <H2>Gruplar</H2>
        <Card className="overflow-x-auto">
          <table className="w-full text-[15px]">
            <thead>
              <tr>
                <th className="px-3 py-2.5 text-left font-semibold text-ya-sub">Grup</th>
                <th className={th}>Nöbet</th>
                <th className={th}>Gece</th>
                <th className={th}>Hafta sonu</th>
                <th className={th}>Bayram ve tatil</th>
              </tr>
            </thead>
            <tbody>
              {groups.map((g) => (
                <tr key={g.groupIdx} className="border-t border-ya-line">
                  <td className="px-3 py-2.5 font-semibold">{groupName(g.groupIdx)}</td>
                  <Cell value={g.total} all={col('total')} />
                  <Cell value={g.night} all={col('night')} />
                  <Cell value={g.weekend} all={col('weekend')} />
                  <Cell value={g.holiday} all={col('holiday')} />
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      </section>

      <section className="flex flex-col gap-2">
        <H2>Kişiler</H2>
        {people.length === 0 ? (
          <Empty>{year} için takas, icap ya da ek nöbet kaydı yok.</Empty>
        ) : (
          <Card className="overflow-x-auto">
            <table className="w-full text-[15px]">
              <thead>
                <tr>
                  <th className="px-3 py-2.5 text-left font-semibold text-ya-sub">Kişi</th>
                  <th className={th}>Takasla verdi</th>
                  <th className={th}>Takasla aldı</th>
                  <th className={th}>İcap</th>
                  <th className={th}>Ek nöbet</th>
                </tr>
              </thead>
              <tbody>
                {people.map((p) => (
                  <tr key={p.name} className="border-t border-ya-line">
                    <td className="px-3 py-2.5 font-semibold">{p.name}</td>
                    <Cell value={p.swapsGiven} all={pcol('swapsGiven')} />
                    <Cell value={p.swapsTaken} all={pcol('swapsTaken')} />
                    <Cell value={p.icap} all={pcol('icap')} />
                    <Cell value={p.extra} all={pcol('extra')} />
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        )}
      </section>
    </div>
  );
};
