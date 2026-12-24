import React from 'react';
import { ChevronRight } from 'lucide-react';
import type { UnitLeaveRequestDoc } from '../../types';
import { requestLine, swapDays } from '../admin/tr';
import { yaScope } from '../admin/ui';

const names = (requests: UnitLeaveRequestDoc[]): string => {
  const unique = Array.from(new Set(requests.map((r) => r.personName)));
  return unique.length > 2 ? `${unique.slice(0, 2).join(', ')} ve ${unique.length - 2} kişi daha` : unique.join(' ve ');
};

/** Alt menünün üstündeki şerit: sırası bu kişide olan talepler. */
export const ApprovalStrip: React.FC<{ requests: UnitLeaveRequestDoc[]; isLight: boolean; onOpen: () => void }> = ({
  requests,
  isLight,
  onOpen,
}) => {
  if (requests.length === 0) return null;
  const only = requests.length === 1 ? requests[0] : null;
  const partner = only?.status === 'PENDING_PARTNER';
  return (
    <button
      type="button"
      onClick={onOpen}
      className={`${yaScope(isLight)} w-full max-w-md min-h-[56px] pl-2 pr-2.5 py-1.5 rounded-[18px] border border-ya-line bg-ya-card text-ya-ink shadow-[0_4px_14px_rgba(15,23,42,.16)] flex items-center gap-3 text-left hover:bg-ya-hover transition cursor-pointer`}
    >
      <span className="min-w-10 h-10 px-1.5 rounded-xl grid place-items-center bg-ya-greenbtn text-white text-[17px] font-extrabold tabular-nums shrink-0" aria-hidden="true">
        {requests.length}
      </span>
      <span className="flex-1 min-w-0 flex flex-col gap-0.5">
        <span className="text-[15px] font-bold leading-snug">
          {!only ? `${requests.length} talep onayını bekliyor` : partner ? `${only.personName} seninle takas istiyor` : `${only.personName} onayını bekliyor`}
        </span>
        <span className="text-[13px] leading-snug text-ya-sub">{!only ? names(requests) : partner ? swapDays(only) : requestLine(only)}</span>
      </span>
      <ChevronRight className="w-5 h-5 shrink-0 text-ya-sub" aria-hidden="true" />
    </button>
  );
};
