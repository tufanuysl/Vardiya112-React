import React, { useEffect, useState } from 'react';
import { getMyLeavePlan, saveMyLeavePlan } from '../services/leavePlanService';
import { formatPeriod, MAX_PERIODS, parsePeriod, periodDays } from '../utils/leavePlan';
import { Btn, Card, Field, LinkBtn, Notice, TextInput, yaScope } from './admin/ui';

const fmt = (iso: string) => `${iso.slice(8, 10)}.${iso.slice(5, 7)}`;

/** Dilekçelerim > Yıllık izin planım: yılın izin isteklerini (en çok üç dönem) yöneticiye bildirir. */
export const LeavePlanCard: React.FC<{ unitId: string; uid: string; isLight: boolean }> = ({ unitId, uid, isLight }) => {
  const now = new Date();
  // Kasım ve aralıkta gelecek yılın planı istenir.
  const year = now.getMonth() >= 10 ? now.getFullYear() + 1 : now.getFullYear();
  const [periods, setPeriods] = useState<Array<{ start: string; end: string }>>([]);
  const [note, setNote] = useState('');
  const [saved, setSaved] = useState<string[] | null>(null);
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    getMyLeavePlan(unitId, uid, year)
      .then((p) => {
        if (!alive) return;
        const list = (p?.periods || []).map(parsePeriod).filter((x): x is NonNullable<typeof x> => x !== null);
        setSaved(p?.periods || []);
        setPeriods(list);
        setNote(p?.note || '');
      })
      .catch((e) => alive && setError((e as Error).message));
    return () => {
      alive = false;
    };
  }, [unitId, uid, year]);

  const valid = periods.every((p) => parsePeriod(`${p.start}..${p.end}`) && p.start.startsWith(`${year}-`));

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      const list = periods.map((p) => formatPeriod(p));
      await saveMyLeavePlan(unitId, year, list, note);
      setSaved(list);
      setEditing(false);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className={`${yaScope(isLight)} text-ya-ink p-4 flex flex-col gap-3`}>
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-base font-bold leading-snug">Yıllık izin planım, {year}</h3>
        {!editing && saved && saved.length > 0 && <LinkBtn onClick={() => setEditing(true)}>Düzenle</LinkBtn>}
      </div>
      {error && <Notice tone="error">{error}</Notice>}
      {editing ? (
        <div className="flex flex-col gap-3">
          {periods.map((p, i) => (
            <div key={i} className="grid grid-cols-[1fr_1fr_auto] gap-2 items-end">
              <Field label={`${i + 1}. dönem başı`}>
                <TextInput type="date" value={p.start} onChange={(e) => setPeriods(periods.map((x, j) => (j === i ? { ...x, start: e.target.value } : x)))} />
              </Field>
              <Field label="Sonu">
                <TextInput type="date" value={p.end} onChange={(e) => setPeriods(periods.map((x, j) => (j === i ? { ...x, end: e.target.value } : x)))} />
              </Field>
              <LinkBtn className="mb-3" onClick={() => setPeriods(periods.filter((_, j) => j !== i))}>
                Sil
              </LinkBtn>
            </div>
          ))}
          {periods.length < MAX_PERIODS && (
            <LinkBtn className="self-start" onClick={() => setPeriods([...periods, { start: `${year}-07-01`, end: `${year}-07-10` }])}>
              Dönem ekle
            </LinkBtn>
          )}
          <Field label="Not" hint="İsteğe bağlı, ör. ilk tercihim birinci dönem">
            <TextInput value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} />
          </Field>
          <p className="text-[13px] leading-snug text-ya-sub">
            Bu bir dilekçe değil; yöneticin izinleri dağıtırken görür. İzni yine her zamanki dilekçeyle istersin.
          </p>
          <div className="flex gap-2.5">
            <Btn className="flex-1" onClick={() => setEditing(false)}>
              Vazgeç
            </Btn>
            <Btn kind="solid" className="flex-1" busy={busy} disabled={!valid} onClick={save}>
              Kaydet
            </Btn>
          </div>
        </div>
      ) : saved === null ? (
        <p className="text-[15px] text-ya-sub">Yükleniyor…</p>
      ) : saved.length === 0 ? (
        <>
          <p className="text-[15px] leading-relaxed text-ya-sub">
            İzin almak istediğin dönemleri yöneticine şimdiden bildir; çakışmaları erken görsün.
          </p>
          <Btn
            className="self-start"
            onClick={() => {
              if (periods.length === 0) setPeriods([{ start: `${year}-07-01`, end: `${year}-07-10` }]);
              setEditing(true);
            }}
          >
            Dönem ekle
          </Btn>
        </>
      ) : (
        <ul className="flex flex-col gap-1 text-[15px]">
          {saved.map(parsePeriod).map((p, i) =>
            p ? (
              <li key={i}>
                <b>{i + 1}.</b> {fmt(p.start)} - {fmt(p.end)} ({periodDays(p)} gün)
              </li>
            ) : null
          )}
          {note && <li className="text-ya-sub text-[14px]">{note}</li>}
        </ul>
      )}
    </Card>
  );
};
