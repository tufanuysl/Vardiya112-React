import React, { useEffect, useMemo, useState } from 'react';
import { subscribeToLeavePlans } from '../../../services/leavePlanService';
import { buildPlanRows, periodDays, type LeavePlan } from '../../../utils/leavePlan';
import { Card, Empty, Notice, Select } from '../ui';
import type { PageProps } from './pages';
import { groupLabelOf } from '../../../shiftEngine';

const MONTHS = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'];
const fmt = (iso: string) => `${Number(iso.slice(8, 10))} ${MONTHS[Number(iso.slice(5, 7)) - 1]}`;

/** Yönetim > İzin planları: personelin yıllık izin istekleri, aynı gruptaki çakışmalar işaretli. */
export const LeavePlansPage: React.FC<PageProps> = ({ c }) => {
  const unitId = c.activeUnit?.id || null;
  const now = new Date();
  const [year, setYear] = useState(now.getMonth() >= 10 ? now.getFullYear() + 1 : now.getFullYear());
  const [plans, setPlans] = useState<LeavePlan[]>([]);
  const [error, setError] = useState<string | null>(null);
  const lock = c.uiContext.lockedGroupIdx;

  useEffect(() => {
    if (!unitId) return undefined;
    setError(null);
    return subscribeToLeavePlans(unitId, year, setPlans, (e) => setError(e.message));
  }, [unitId, year]);

  const rows = useMemo(() => buildPlanRows(lock === null ? plans : plans.filter((p) => p.groupIdx === lock)), [plans, lock]);
  const clashes = rows.filter((r) => r.clashesWith.length > 0).length;

  if (!unitId) return <Empty>İzin planlarını görmek için birim seç.</Empty>;

  return (
    <div className="flex flex-col gap-4">
      <div className="w-full sm:w-[200px]">
        <Select aria-label="Hangi yıl?" value={String(year)} onChange={(e) => setYear(Number(e.target.value))}>
          {[now.getFullYear() + 1, now.getFullYear()].map((y) => (
            <option key={y} value={y}>
              {y}
            </option>
          ))}
        </Select>
      </div>
      {error && <Notice tone="error">{error}</Notice>}
      {rows.length === 0 ? (
        <Empty>{year} için girilmiş izin planı yok. Personel planını Dilekçelerim sayfasından girer.</Empty>
      ) : (
        <>
          <p className="text-sm leading-relaxed text-ya-sub">
            {plans.length} kişi plan girdi{clashes > 0 ? `; ${clashes} dönem aynı gruptan biriyle çakışıyor` : ', çakışma yok'}.
          </p>
          <Card>
            {rows.map((r, i) => (
              <div key={`${r.plan.id}-${i}`} className="px-4 py-3 border-t first:border-t-0 border-ya-line flex flex-col gap-0.5">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-[15px] font-semibold">{r.plan.personName}</span>
                  <span className="text-[14px] tabular-nums">
                    {fmt(r.period.start)} - {fmt(r.period.end)} · {periodDays(r.period)} gün
                  </span>
                </div>
                <span className="text-[13px] text-ya-sub">{groupLabelOf(c.draftPreviewSettings, r.plan.groupIdx)}</span>
                {r.clashesWith.length > 0 && (
                  <span className="text-[13px] font-semibold text-ya-red">Çakışıyor: {r.clashesWith.join(', ')}</span>
                )}
                {r.plan.note && <span className="text-[13px] text-ya-sub break-words">{r.plan.note}</span>}
              </div>
            ))}
          </Card>
        </>
      )}
    </div>
  );
};
