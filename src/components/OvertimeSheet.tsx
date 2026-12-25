import React, { useEffect, useState } from 'react';
import { estimateOvertimePay, type MonthOvertime } from '../utils/overtime';
import {
  getOvertimeSettings,
  OVERTIME_SETTINGS_CHANGED_EVENT,
  saveOvertimeSettings,
  type OvertimeSettings,
} from '../utils/overtimeSettings';
import { Btn, Field, LinkBtn, Sheet, TextInput } from './admin/ui';

const MONTHS = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];

const tl = (n: number) => n.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const toNum = (v: string): number | null => {
  const n = parseFloat(v.replace(',', '.'));
  return Number.isFinite(n) && n >= 0 ? n : null;
};

/** Saat ücreti ve üst sınır bu cihazda değişince yenilenir. */
export const useOvertimeSettings = (): OvertimeSettings => {
  const [stored, setStored] = useState(getOvertimeSettings);
  useEffect(() => {
    const sync = () => setStored(getOvertimeSettings());
    window.addEventListener(OVERTIME_SETTINGS_CHANGED_EVENT, sync);
    return () => window.removeEventListener(OVERTIME_SETTINGS_CHANGED_EVENT, sync);
  }, []);
  return stored;
};

/** Takvimdeki "Fazla" satırından açılır: ayın normu, çalışılan saat, fazla saat ve tahmini tutar. */
export const OvertimeSheet: React.FC<{
  year: number;
  month: number;
  result: MonthOvertime;
  isLight: boolean;
  onClose: () => void;
}> = ({ year, month, result, isLight, onClose }) => {
  const stored = useOvertimeSettings();
  const [editing, setEditing] = useState(stored.hourlyRate === null);
  const [rate, setRate] = useState(stored.hourlyRate === null ? '' : String(stored.hourlyRate));
  const [cap, setCap] = useState(stored.monthlyCap === null ? '' : String(stored.monthlyCap));
  const pay = estimateOvertimePay(result.overtimeHours, stored.hourlyRate, stored.monthlyCap);

  const save = () => {
    saveOvertimeSettings({ hourlyRate: toNum(rate), monthlyCap: toNum(cap) });
    setEditing(false);
  };

  return (
    <Sheet title={`Fazla mesai, ${MONTHS[month - 1]} ${year}`} isLight={isLight} onClose={onClose}>
      <div className="flex flex-col gap-4 min-w-0 text-ya-ink break-words">
        <p className="text-[34px] font-extrabold leading-none">
          {result.overtimeHours} <span className="text-lg font-bold">saat fazla</span>
        </p>
        <ul className="flex flex-col gap-1 text-[15px] leading-snug">
          <li>
            <b>{result.workedHours}</b> saat nöbet tuttun.
          </li>
          <li>
            Bu ayın normal süresi <b>{result.normHours}</b> saat ({result.workdays - result.leaveWorkdays} iş günü × 8 saat
            {result.leaveWorkdays > 0 ? `, ${result.leaveWorkdays} izin günü düşüldü` : ''}).
          </li>
        </ul>

        {editing ? (
          <div className="flex flex-col gap-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-start">
              <Field label="Saat ücreti (TL)" hint="Kurumunun uyguladığı">
                <TextInput type="number" inputMode="decimal" min={0} step="0.01" size={1} className="min-w-0" value={rate} onChange={(e) => setRate(e.target.value)} />
              </Field>
              <Field label="Aylık üst sınır" hint="Saat; yoksa boş bırak">
                <TextInput type="number" inputMode="numeric" min={0} size={1} className="min-w-0" value={cap} onChange={(e) => setCap(e.target.value)} />
              </Field>
            </div>
            <p className="text-[13px] leading-snug text-ya-sub">Bu bilgiler yalnız bu telefonda durur.</p>
            <div className="flex gap-2.5">
              <Btn className="flex-1" onClick={() => setEditing(false)}>
                Vazgeç
              </Btn>
              <Btn kind="solid" className="flex-1" onClick={save}>
                Kaydet
              </Btn>
            </div>
          </div>
        ) : pay.amount === null ? (
          <Btn className="self-stretch sm:self-start" onClick={() => setEditing(true)}>
            Tahmini tutarı görmek için saat ücretini yaz
          </Btn>
        ) : (
          <div className="flex flex-col gap-1.5">
            <p className="text-[15px] leading-snug">
              Tahmini tutar: <b>{tl(pay.amount)} TL</b> ({pay.paidHours} saat × {tl(stored.hourlyRate || 0)} TL)
            </p>
            {pay.cappedHours > 0 && (
              <p className="text-[15px] leading-snug">
                Aylık sınır {stored.monthlyCap} saat olduğu için {pay.cappedHours} saat hesaba katılmadı.
              </p>
            )}
            <LinkBtn className="self-start" onClick={() => setEditing(true)}>
              Ücreti düzenle
            </LinkBtn>
          </div>
        )}

        <p className="text-[13px] leading-snug text-ya-sub">
          Bu bir tahmindir. Kesin tutar ve hangi saatlerin ödeneceği kurumunun bordrosuna göre belirlenir.
        </p>
      </div>
    </Sheet>
  );
};
