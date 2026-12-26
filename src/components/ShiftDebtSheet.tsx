import React, { useEffect, useMemo, useState } from 'react';
import type { AppSettings } from '../types';
import { toISODate } from '../shiftEngine';
import {
  computeDebtBalances,
  getShiftDebts,
  newShiftDebtId,
  saveShiftDebts,
  SHIFT_DEBTS_CHANGED_EVENT,
  sortShiftDebts,
  type DebtDirection,
  type ShiftDebt,
} from '../utils/shiftDebt';
import { Btn, Field, LinkBtn, Segmented, Sheet, TextInput } from './admin/ui';

const MONTHS = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
const readable = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number);
  return `${d} ${MONTHS[m - 1]} ${y}`;
};

const membersOf = (settings: AppSettings) =>
  Array.from(
    new Set(
      (settings.groupMembers || [])
        .flatMap((raw) => (raw || '').split(/[,;\n]+/))
        .map((s) => s.trim())
        .filter(Boolean)
    )
  ).sort((a, b) => a.localeCompare(b, 'tr'));

/** Ayarlar > Nöbet borç defteri: karşılığı sonra verilecek değişimlerin kişisel kaydı. */
export const ShiftDebtSheet: React.FC<{ settings: AppSettings; isLight: boolean; onClose: () => void }> = ({
  settings,
  isLight,
  onClose,
}) => {
  const [list, setList] = useState<ShiftDebt[]>(getShiftDebts);
  const [adding, setAdding] = useState(false);
  const [person, setPerson] = useState('');
  const [direction, setDirection] = useState<DebtDirection>('i_owe');
  const [date, setDate] = useState(toISODate(new Date()));
  const [note, setNote] = useState('');

  useEffect(() => {
    const sync = () => setList(getShiftDebts());
    window.addEventListener(SHIFT_DEBTS_CHANGED_EVENT, sync);
    return () => window.removeEventListener(SHIFT_DEBTS_CHANGED_EVENT, sync);
  }, []);

  const balances = useMemo(() => computeDebtBalances(list), [list]);
  const sorted = useMemo(() => sortShiftDebts(list), [list]);
  const names = useMemo(() => membersOf(settings), [settings]);

  const write = (next: ShiftDebt[]) => {
    setList(next);
    saveShiftDebts(next);
  };
  const add = () => {
    if (!person.trim() || !date) return;
    write([
      ...list,
      { id: newShiftDebtId(), person: person.trim(), direction, date, note: note.trim(), settled: false, settledOn: '' },
    ]);
    setAdding(false);
    setPerson('');
    setNote('');
  };
  const settle = (id: string, settled: boolean) =>
    write(list.map((d) => (d.id === id ? { ...d, settled, settledOn: settled ? toISODate(new Date()) : '' } : d)));
  const remove = (id: string) => write(list.filter((d) => d.id !== id));

  return (
    <Sheet title="Nöbet borç defteri" isLight={isLight} onClose={onClose}>
      <div className="flex flex-col gap-4 text-ya-ink min-w-0">
        {balances.length === 0 ? (
          <p className="text-[15px] leading-snug text-ya-sub">
            Açık nöbet borcu yok. Biri senin yerine girdiğinde ya da sen birinin yerine girdiğinde buraya yaz, ödenince işaretle.
          </p>
        ) : (
          <ul className="flex flex-col gap-1 text-[15px] leading-snug">
            {balances.map((b) => (
              <li key={b.person}>
                <b>{b.person}:</b>{' '}
                {b.net > 0
                  ? `sana ${b.net} nöbet borçlu`
                  : b.net < 0
                  ? `sen ${-b.net} nöbet borçlusun`
                  : `${b.open} açık kayıt birbirini götürüyor`}
              </li>
            ))}
          </ul>
        )}

        {adding ? (
          <div className="flex flex-col gap-3">
            <Segmented<DebtDirection>
              label="Kim kimin yerine girdi"
              value={direction}
              options={[
                { id: 'i_owe', label: 'O benim yerime girdi' },
                { id: 'owes_me', label: 'Ben onun yerine girdim' },
              ]}
              onChange={setDirection}
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-start">
              <Field label="Kişi">
                <TextInput
                  value={person}
                  maxLength={100}
                  list="shift-debt-people"
                  autoComplete="off"
                  onChange={(e) => setPerson(e.target.value)}
                />
                <datalist id="shift-debt-people">
                  {names.map((n) => (
                    <option key={n} value={n} />
                  ))}
                </datalist>
              </Field>
              <Field label="Nöbet günü">
                <TextInput type="date" value={date} onChange={(e) => setDate(e.target.value)} />
              </Field>
            </div>
            <Field label="Not" hint="İsteğe bağlı">
              <TextInput value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} />
            </Field>
            <div className="flex gap-2.5">
              <Btn className="flex-1" onClick={() => setAdding(false)}>
                Vazgeç
              </Btn>
              <Btn kind="solid" className="flex-1" disabled={!person.trim() || !date} onClick={add}>
                Kaydet
              </Btn>
            </div>
          </div>
        ) : (
          <Btn kind="solid" className="self-stretch sm:self-start" onClick={() => setAdding(true)}>
            Yeni kayıt
          </Btn>
        )}

        {sorted.length > 0 && (
          <ul className="flex flex-col gap-2.5">
            {sorted.map((d) => (
              <li key={d.id} className={`flex flex-col gap-1 ${d.settled ? 'opacity-60' : ''}`}>
                <p className="text-[15px] leading-snug">
                  <b>{readable(d.date)}</b> ·{' '}
                  {d.direction === 'i_owe' ? `${d.person} senin yerine girdi` : `Sen ${d.person} için nöbete girdin`}
                  {d.settled ? `, ${readable(d.settledOn || d.date)} tarihinde ödendi` : ''}
                </p>
                {d.note && <p className="text-[14px] text-ya-sub break-words">{d.note}</p>}
                <div className="flex gap-4">
                  <LinkBtn onClick={() => settle(d.id, !d.settled)}>{d.settled ? 'Ödenmedi say' : 'Ödendi'}</LinkBtn>
                  <LinkBtn onClick={() => remove(d.id)}>Sil</LinkBtn>
                </div>
              </li>
            ))}
          </ul>
        )}

        <p className="text-[13px] leading-snug text-ya-sub">
          Bu defter yalnız bu telefonda durur, karşı taraf görmez. Resmî değişim her zamanki dilekçe ve onaylarla yapılır.
        </p>
      </div>
    </Sheet>
  );
};
