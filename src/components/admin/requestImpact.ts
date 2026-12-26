import type { AppSettings, RefRecord, UnitLeaveRequestDoc } from '../../types';
import { findSwappedPartnerGroupIdx, querySingleDayForGroup } from '../../shiftEngine';
import { checkSwapRest } from '../../utils/restCheck';
import { addDays, dayCount, dayMonth } from './tr';

/** Talep onaylanırsa çizelgede ne olur? Talep ayrıntısı ve Bugün sayfası aynı hesabı gösterir. */
type Saved = { settings: AppSettings; refs: RefRecord[] } | null;

/** Kişi izinli olunca boş kalacak nöbetler: "29 Aralık gündüz" */
export const emptyShiftsOf = (req: UnitLeaveRequestDoc, saved: Saved): string[] => {
  if (req.type !== 'İzin / Rapor' || !saved) return [];
  const list: string[] = [];
  const total = Math.min(62, dayCount(req.startDate, req.endDate));
  for (let i = 0; i < total; i += 1) {
    const iso = addDays(req.startDate, i);
    const res = querySingleDayForGroup(iso, req.groupIdx, saved.settings, saved.refs, []);
    if (saved.settings.is24HourSystem) {
      if (res.dayShift || res.nightShift) list.push(`${dayMonth(iso)} 24 saat`);
    } else {
      if (res.dayShift) list.push(`${dayMonth(iso)} gündüz`);
      if (res.nightShift) list.push(`${dayMonth(iso)} gece`);
    }
  }
  return list;
};

/** Değişim iki taraftan birinin dinlenmesini kısaltıyorsa onaylayan görsün (yalnız uyarı) */
export const swapRestOf = (req: UnitLeaveRequestDoc, saved: Saved): ReturnType<typeof checkSwapRest> => {
  if (req.type !== 'Nöbet Değişimi' || !saved || !req.swapTargetDate || !req.startDate) return { requester: [], partner: [] };
  const { settings, refs } = saved;
  const partnerGroupIdx =
    typeof req.partnerGroupIdx === 'number' && req.partnerGroupIdx >= 0
      ? req.partnerGroupIdx
      : findSwappedPartnerGroupIdx(
          { id: 0, date: req.startDate, type: req.type, desc: '', isNewRef: false, swapTargetDate: req.swapTargetDate, swapShiftType: req.swapShiftType },
          settings,
          refs
        );
  return checkSwapRest(
    { requesterGroupIdx: req.groupIdx, giveDate: req.startDate, partnerGroupIdx, takeDate: req.swapTargetDate, takeShiftType: req.swapShiftType },
    settings,
    refs
  );
};
