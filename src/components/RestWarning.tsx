import React from 'react';
import { AlertTriangle } from 'lucide-react';
import type { SwapRestResult } from '../utils/restCheck';

/**
 * Nöbet değişiminin yarattığı dinlenme sorunlarını gösterir. Uyarıdır; kaydı ya da onayı durdurmaz.
 */
export const RestWarning: React.FC<{
  result: SwapRestResult;
  /** "Sen" ya da isteyenin adı */
  requesterLabel: string;
  partnerLabel?: string;
  /** Altındaki açıklama */
  note?: string;
  className?: string;
}> = ({ result, requesterLabel, partnerLabel, note = 'Bu yalnız bir uyarı. Değişimi yine de kaydedebilirsin.', className = '' }) => {
  const rows = [
    ...result.requester.map((i) => ({ who: requesterLabel, text: i.message, key: `r-${i.kind}-${i.date}` })),
    ...result.partner.map((i) => ({ who: partnerLabel || 'Karşı kişi', text: i.message, key: `p-${i.kind}-${i.date}` })),
  ];
  if (rows.length === 0) return null;
  return (
    <div
      role="status"
      className={`px-3.5 py-3 rounded-[14px] flex gap-2.5 text-[15px] leading-snug bg-ya-select text-ya-ink ${className}`}
    >
      <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5 text-amber-500" aria-hidden="true" />
      <div className="flex-1 min-w-0 break-words">
        <p className="font-bold">Dinlenme süresi kısalıyor</p>
        <ul className="mt-1 flex flex-col gap-1">
          {rows.map((r) => (
            <li key={r.key}>
              <b>{r.who}:</b> {r.text}
            </li>
          ))}
        </ul>
        <p className="mt-1.5 text-sm text-ya-sub">{note}</p>
      </div>
    </div>
  );
};
