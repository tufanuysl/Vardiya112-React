import React, { useEffect, useState } from 'react';
import { NoteItem, UnitLeaveRequestDoc } from '../types';
import {
  ANNUAL_LEAVE_CHANGED_EVENT,
  ANNUAL_LEAVE_PRESETS,
  computeCarryoverExpiry,
  countPendingAnnualLeaveDays,
  countUsedAnnualLeaveDays,
  getAnnualLeaveSettings,
  saveAnnualLeaveSettings,
  suggestCarryoverFromPreviousYear,
} from '../utils/annualLeave';
import { Btn, Card, Field, LinkBtn, TextInput, yaScope } from './admin/ui';

const toDays = (value: string): number | null => {
  const n = parseInt(value, 10);
  return Number.isFinite(n) && n >= 0 ? Math.min(n, 365) : null;
};

/** Yıllık izin hakkını yazma alanı; Dilekçelerim sayfasında ve izin penceresinde kullanılır. */
export const AnnualLeaveForm: React.FC<{ year: number; onDone: () => void; notes?: NoteItem[] }> = ({
  year,
  onDone,
  notes,
}) => {
  const [stored] = useState(() => getAnnualLeaveSettings(year));
  // Bu yıl için henüz bir şey yazılmamışsa geçen yılın kayıtlarından devreden gün önerilir.
  const [suggested] = useState(() =>
    stored.allowance === null && !stored.carryover && notes ? suggestCarryoverFromPreviousYear(notes, year) : null
  );
  const [allowance, setAllowance] = useState(stored.allowance === null ? '' : String(stored.allowance));
  const [carry, setCarry] = useState(
    stored.carryover ? String(stored.carryover) : suggested ? String(suggested) : ''
  );
  const save = () => {
    saveAnnualLeaveSettings(year, { allowance: toDays(allowance), carryover: toDays(carry) ?? 0 });
    onDone();
  };
  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-3 items-start">
        <Field label={`${year} hakkın`} hint="Gün sayısı">
          <TextInput type="number" inputMode="numeric" min={0} max={365} value={allowance} onChange={(e) => setAllowance(e.target.value)} />
        </Field>
        <Field label="Geçen yıldan kalan" hint={suggested ? 'Geçen yılki kayıtlarına göre' : 'Yoksa boş bırak'}>
          <TextInput type="number" inputMode="numeric" min={0} max={365} value={carry} onChange={(e) => setCarry(e.target.value)} />
        </Field>
      </div>
      <div className="flex flex-wrap gap-2" aria-label="Hazır izin hakları">
        {ANNUAL_LEAVE_PRESETS.map((p) => (
          <Btn key={p.days} kind={allowance === String(p.days) ? 'solid' : 'outline'} aria-pressed={allowance === String(p.days)} onClick={() => setAllowance(String(p.days))}>
            {p.label}
          </Btn>
        ))}
      </div>
      <p className="text-[13px] leading-snug text-ya-sub">
        Memurlarda hak hizmet yılına göre 20 ya da 30 gündür; sözleşmeli ve işçi personelde farklı olabilir. Bu bilgi yalnız bu telefonda durur. Kullandığın günler uygulamadaki yıllık izin kayıtlarından sayılır.
      </p>
      <div className="flex gap-2.5">
        <Btn className="flex-1" onClick={onDone}>
          Vazgeç
        </Btn>
        <Btn kind="solid" className="flex-1" onClick={save}>
          Kaydet
        </Btn>
      </div>
    </div>
  );
};

/** İzin hakkı bu cihazda değişince yenilenir. */
export const useAnnualLeaveSettings = (year: number) => {
  const [stored, setStored] = useState(() => getAnnualLeaveSettings(year));
  useEffect(() => {
    const sync = () => setStored(getAnnualLeaveSettings(year));
    sync();
    window.addEventListener(ANNUAL_LEAVE_CHANGED_EVENT, sync);
    return () => window.removeEventListener(ANNUAL_LEAVE_CHANGED_EVENT, sync);
  }, [year]);
  return stored;
};

interface AnnualLeaveCardProps {
  notes: NoteItem[];
  leaveRequests?: UnitLeaveRequestDoc[];
  isLight: boolean;
}

/** Kalan izin sayacı: yıllık izin hakkı, kullanılan, onay bekleyen ve kalan gün. */
export const AnnualLeaveCard: React.FC<AnnualLeaveCardProps> = ({ notes, leaveRequests = [], isLight }) => {
  const year = new Date().getFullYear();
  const stored = useAnnualLeaveSettings(year);
  const [editing, setEditing] = useState(false);

  const used = countUsedAnnualLeaveDays(notes, year);
  const pending = countPendingAnnualLeaveDays(leaveRequests, year);
  const total = stored.allowance === null ? null : stored.allowance + stored.carryover;
  const remaining = total === null ? null : total - used;
  const usedFrac = total && total > 0 ? Math.min(1, used / total) : 0;
  const expiry = computeCarryoverExpiry(stored, used, pending, year);

  return (
    <Card className={`${yaScope(isLight)} text-ya-ink p-4 flex flex-col gap-3`}>
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-base font-bold leading-snug">Yıllık iznin, {year}</h3>
        {!editing && remaining !== null && <LinkBtn onClick={() => setEditing(true)}>Düzenle</LinkBtn>}
      </div>

      {editing ? (
        <AnnualLeaveForm year={year} notes={notes} onDone={() => setEditing(false)} />
      ) : remaining === null ? (
        <>
          <p className="text-[15px] leading-relaxed text-ya-sub">
            {used > 0 ? `Bu yıl ${used} gün kullandın. ` : ''}Kaç günün kaldığını görmek için izin hakkını yaz.
          </p>
          <Btn className="self-start" onClick={() => setEditing(true)}>
            İzin hakkımı yaz
          </Btn>
        </>
      ) : (
        <div className="flex items-center gap-4">
          <svg
            role="img"
            aria-label={`${total} günlük haktan ${used} gün kullanıldı, ${remaining} gün kaldı`}
            width="96"
            height="96"
            viewBox="0 0 120 120"
            className="shrink-0 text-ya-ink"
          >
            <circle cx="60" cy="60" r="50" fill="none" stroke="var(--ya-leave)" strokeWidth="12" />
            <circle
              cx="60"
              cy="60"
              r="50"
              fill="none"
              stroke="var(--ya-leaveink)"
              strokeWidth="12"
              strokeLinecap="round"
              pathLength={100}
              strokeDasharray={`${usedFrac * 100} 100`}
              transform="rotate(-90 60 60)"
              className="transition-[stroke-dasharray] duration-700 ease-out"
            />
            <text x="60" y="60" textAnchor="middle" fontSize="30" fontWeight="800" fill="currentColor">
              {remaining}
            </text>
            <text x="60" y="80" textAnchor="middle" fontSize="14" fontWeight="600" fill="currentColor">
              gün kaldı
            </text>
          </svg>
          <ul className="flex flex-col gap-1 text-[15px] leading-snug">
            <li>
              <b>{total}</b> gün hak{stored.carryover > 0 ? `, ${stored.carryover} günü geçen yıldan` : ''}
            </li>
            <li>
              <b>{used}</b> gün kullanıldı
            </li>
            {pending > 0 && (
              <li>
                <b>{pending}</b> gün onay bekliyor
              </li>
            )}
            {remaining < 0 && <li className="text-ya-red font-semibold">Kayıtlı izin, yazdığın haktan fazla.</li>}
          </ul>
        </div>
      )}

      {!editing && expiry.carryLeft > 0 && (
        <div
          role="status"
          className={`rounded-xl border px-3.5 py-3 text-[14px] leading-snug ${
            expiry.urgent ? 'border-ya-red text-ya-red font-semibold' : 'border-ya-line text-ya-ink'
          }`}
        >
          Geçen yıldan kalan <b>{expiry.carryLeft} gün</b> 31 Aralık {year} tarihinde düşecek
          {expiry.daysUntil > 0 ? `, ${expiry.daysUntil} gün kaldı` : ''}.
          {pending > 0 && expiry.carryLeftAfterPending < expiry.carryLeft
            ? ` Onay bekleyen izinlerin onaylanırsa ${expiry.carryLeftAfterPending} gün kalır.`
            : ''}
        </div>
      )}
      {!editing && expiry.urgent && expiry.nextYearCarry !== null && expiry.nextYearCarry > 0 && (
        <p className="text-[13px] leading-snug text-ya-sub">
          Bu yılın hakkından {expiry.nextYearCarry} gün {year + 1} yılına devreder; onu {year + 1} sonuna kadar kullanman
          gerekir.
        </p>
      )}
    </Card>
  );
};
