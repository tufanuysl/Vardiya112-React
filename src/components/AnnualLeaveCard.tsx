import React, { useEffect, useState } from 'react';
import { NoteItem, UnitLeaveRequestDoc } from '../types';
import {
  ANNUAL_LEAVE_CHANGED_EVENT,
  countPendingAnnualLeaveDays,
  countUsedAnnualLeaveDays,
  getAnnualLeaveSettings,
  saveAnnualLeaveSettings,
} from '../utils/annualLeave';

interface AnnualLeaveCardProps {
  notes: NoteItem[];
  leaveRequests?: UnitLeaveRequestDoc[];
  isLight: boolean;
}

/** Kalan izin sayacı: yıllık izin hakkı, kullanılan, onay bekleyen ve kalan gün. */
export const AnnualLeaveCard: React.FC<AnnualLeaveCardProps> = ({
  notes,
  leaveRequests = [],
  isLight,
}) => {
  const year = new Date().getFullYear();
  const [stored, setStored] = useState(() => getAnnualLeaveSettings(year));
  const [editing, setEditing] = useState(false);
  const [allowanceInput, setAllowanceInput] = useState('');
  const [carryInput, setCarryInput] = useState('');

  useEffect(() => {
    const sync = () => setStored(getAnnualLeaveSettings(year));
    window.addEventListener(ANNUAL_LEAVE_CHANGED_EVENT, sync);
    return () => window.removeEventListener(ANNUAL_LEAVE_CHANGED_EVENT, sync);
  }, [year]);

  const used = countUsedAnnualLeaveDays(notes, year);
  const pending = countPendingAnnualLeaveDays(leaveRequests, year);
  const total = stored.allowance === null ? null : stored.allowance + stored.carryover;
  const remaining = total === null ? null : total - used;
  const usedFrac = total && total > 0 ? Math.min(1, used / total) : 0;

  const openEditor = () => {
    setAllowanceInput(stored.allowance === null ? '' : String(stored.allowance));
    setCarryInput(stored.carryover ? String(stored.carryover) : '');
    setEditing(true);
  };

  const save = () => {
    const a = parseInt(allowanceInput, 10);
    const c = parseInt(carryInput, 10);
    saveAnnualLeaveSettings(year, {
      allowance: Number.isFinite(a) && a >= 0 ? Math.min(a, 365) : null,
      carryover: Number.isFinite(c) && c >= 0 ? Math.min(c, 365) : 0,
    });
    setEditing(false);
  };

  const cardCls = isLight ? 'bg-white border-slate-200/90' : 'bg-slate-900/60 border-slate-800/90';
  const mutedCls = isLight ? 'text-slate-600' : 'text-slate-400';
  const inputCls = `w-full h-11 px-3 rounded-xl border text-sm font-bold outline-none ${
    isLight ? 'bg-slate-50 border-slate-200 text-slate-900' : 'bg-slate-950/60 border-slate-700 text-white'
  }`;

  return (
    <div className={`p-3.5 rounded-2xl border flex flex-col gap-3 ${cardCls}`}>
      <div className="flex items-center justify-between gap-2">
        <span className={`text-[11px] font-extrabold uppercase tracking-[0.06em] ${mutedCls}`}>
          Yıllık izin {year}
        </span>
        {!editing && (
          <button
            type="button"
            onClick={openEditor}
            className={`min-h-[36px] px-3 rounded-xl text-[11px] font-bold border cursor-pointer ${
              isLight
                ? 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-700'
                : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-200'
            }`}
          >
            {stored.allowance === null ? 'İzin hakkımı gir' : 'Düzenle'}
          </button>
        )}
      </div>

      {editing ? (
        <div className="flex flex-col gap-2.5">
          <label className="flex flex-col gap-1">
            <span className={`text-[11px] font-semibold ${mutedCls}`}>Bu yılki yıllık izin hakkım (gün)</span>
            <input
              type="number"
              inputMode="numeric"
              min={0}
              max={365}
              value={allowanceInput}
              onChange={(e) => setAllowanceInput(e.target.value)}
              className={inputCls}
              placeholder="Örn. 20"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className={`text-[11px] font-semibold ${mutedCls}`}>Geçen yıldan devreden (gün, varsa)</span>
            <input
              type="number"
              inputMode="numeric"
              min={0}
              max={365}
              value={carryInput}
              onChange={(e) => setCarryInput(e.target.value)}
              className={inputCls}
              placeholder="0"
            />
          </label>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={save}
              className="flex-1 min-h-[44px] rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-extrabold cursor-pointer"
            >
              Kaydet
            </button>
            <button
              type="button"
              onClick={() => setEditing(false)}
              className={`flex-1 min-h-[44px] rounded-xl border text-xs font-bold cursor-pointer ${
                isLight ? 'border-slate-200 text-slate-700' : 'border-slate-700 text-slate-200'
              }`}
            >
              Vazgeç
            </button>
          </div>
          <p className={`text-[11px] leading-snug ${mutedCls}`}>
            Hakkın yalnızca bu telefonda saklanır. Kullanılan günler uygulamadaki yıllık izin kayıtlarından sayılır.
          </p>
        </div>
      ) : remaining === null ? (
        <p className={`text-xs leading-snug ${mutedCls}`}>
          Bu yıl {used} gün yıllık izin kullandın. Kalan gününü görmek için yıllık izin hakkını gir.
        </p>
      ) : (
        <div className="flex items-center gap-4">
          <svg
            role="img"
            aria-label={`${total} günlük haktan ${used} gün kullanıldı, ${remaining} gün kaldı`}
            width="96"
            height="96"
            viewBox="0 0 120 120"
            className="shrink-0"
          >
            <circle cx="60" cy="60" r="50" fill="none" stroke="rgba(192,132,252,0.2)" strokeWidth="12" />
            <circle
              cx="60"
              cy="60"
              r="50"
              fill="none"
              stroke="#a855f7"
              strokeWidth="12"
              strokeLinecap="round"
              pathLength={100}
              strokeDasharray={`${usedFrac * 100} 100`}
              transform="rotate(-90 60 60)"
              className="transition-[stroke-dasharray] duration-700 ease-out"
            />
            <text
              x="60"
              y="60"
              textAnchor="middle"
              fontSize="30"
              fontWeight="900"
              fill="currentColor"
              className={isLight ? 'text-slate-900' : 'text-white'}
            >
              {remaining}
            </text>
            <text x="60" y="80" textAnchor="middle" fontSize="12" fontWeight="700" fill="#a855f7">
              gün kaldı
            </text>
          </svg>
          <div className="flex flex-col gap-1 text-xs">
            <span className={isLight ? 'text-slate-800' : 'text-slate-200'}>
              <b>{total}</b> gün hak
              {stored.carryover > 0 ? ` (${stored.carryover} devreden)` : ''}
            </span>
            <span className={isLight ? 'text-purple-700' : 'text-purple-300'}>
              <b>{used}</b> gün kullanıldı
            </span>
            {pending > 0 && (
              <span className={isLight ? 'text-amber-700' : 'text-amber-300'}>
                <b>{pending}</b> gün onay bekliyor
              </span>
            )}
            {remaining < 0 && (
              <span className={isLight ? 'text-rose-700' : 'text-rose-300'}>
                Kayıtlı izin, girdiğin haktan fazla görünüyor.
              </span>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
