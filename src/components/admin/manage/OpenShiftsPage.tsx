import React, { useEffect, useState } from 'react';
import { groupLabelOf, toISODate } from '../../../shiftEngine';
import {
  createOpenShift,
  deleteOpenShift,
  fillOpenShift,
  parseVolunteer,
  subscribeToOpenShifts,
  type OpenShift,
  type OpenShiftType,
} from '../../../services/openShiftService';
import { availabilityByDay, subscribeToAvailability, type AvailabilityMark } from '../../../services/availabilityService';
import { Btn, Card, Empty, Field, H2, LinkBtn, Notice, Select, TextInput } from '../ui';
import type { PageProps } from './pages';

const MONTHS = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
const DAYS = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'];
export const readableDay = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number);
  return `${d} ${MONTHS[m - 1]} ${DAYS[new Date(y, m - 1, d, 12).getDay()]}`;
};
export const OPEN_SHIFT_LABEL: Record<OpenShiftType, string> = { GUNDUZ: 'Gündüz', AKSAM: 'Gece', '24': '24 saat' };

/** Yönetim > Açık nöbetler: boş kalan nöbeti ilan et, gönüllülerden birini seç. */
export const OpenShiftsPage: React.FC<PageProps> = ({ c }) => {
  const unitId = c.activeUnit?.id || null;
  const is24 = Boolean(c.saved?.settings.is24HourSystem);
  const [list, setList] = useState<OpenShift[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [date, setDate] = useState(toISODate(new Date()));
  const [type, setType] = useState<OpenShiftType>(is24 ? '24' : 'GUNDUZ');
  const [note, setNote] = useState('');
  // Birim değişince vardiya seçenekleri de değişebilir
  const shiftTypes: OpenShiftType[] = is24 ? ['24'] : ['GUNDUZ', 'AKSAM'];
  const shiftType = shiftTypes.includes(type) ? type : shiftTypes[0];

  // Birim değişince önceki birimin ilanı ve kişileri ekranda kalmasın
  useEffect(() => {
    setList([]);
    setError(null);
    if (!unitId) return undefined;
    return subscribeToOpenShifts(unitId, toISODate(new Date()), setList, (e) => setError(e.message));
  }, [unitId]);

  // Müsaitlik işaretleri: okunamazsa (kural henüz yayında değilse) yalnız bu satır görünmez.
  const [marks, setMarks] = useState<AvailabilityMark[]>([]);
  useEffect(() => {
    setMarks([]);
    if (!unitId) return undefined;
    return subscribeToAvailability(unitId, toISODate(new Date()), setMarks, () => setMarks([]));
  }, [unitId]);
  const availableOn = availabilityByDay(marks);

  const run = async (id: string, job: () => Promise<void>) => {
    setBusy(id);
    setError(null);
    try {
      await job();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  if (!unitId) return <Empty>Açık nöbet ilanı için birim seç.</Empty>;

  return (
    <div className="flex flex-col gap-4">
      {error && (
        <Notice tone="error" onClose={() => setError(null)}>
          {error}
        </Notice>
      )}
      <Card className="p-4 flex flex-col gap-3">
        <H2>Boş nöbeti ilan et</H2>
        <div className="grid grid-cols-2 gap-3 items-start">
          <Field label="Gün">
            <TextInput type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
          <Field label="Vardiya">
            <Select value={shiftType} onChange={(e) => setType(e.target.value as OpenShiftType)}>
              {shiftTypes.map((t) => (
                <option key={t} value={t}>
                  {OPEN_SHIFT_LABEL[t]}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <Field label="Not" hint="İsteğe bağlı, ör. raporlu personelin yeri">
          <TextInput value={note} maxLength={120} onChange={(e) => setNote(e.target.value)} />
        </Field>
        <Btn
          kind="solid"
          className="self-start"
          busy={busy === 'create'}
          disabled={!date || c.isReadOnlyPreviewMode}
          onClick={() =>
            run('create', async () => {
              await createOpenShift(unitId, { date, shiftType, note });
              setNote('');
            })
          }
        >
          İlan et
        </Btn>
        <p className="text-[13px] leading-snug text-ya-sub">
          İlan, kurumdaki doğrulanmış personele takas panosunda görünür. Seçtiğin kişiyi çizelgeye Ek Nöbet kaydıyla işlemen gerekir.
        </p>
      </Card>

      <section className="flex flex-col gap-2">
        <H2>İlanlar</H2>
        {list.length === 0 ? (
          <Empty>Açık nöbet ilanı yok.</Empty>
        ) : (
          list.map((s) => {
            const volunteers = s.volunteers.map(parseVolunteer).filter((v): v is NonNullable<typeof v> => v !== null);
            return (
              <Card key={s.id} className="p-4 flex flex-col gap-2">
                <div className="flex items-center justify-between gap-3">
                  <p className="text-[15px] font-bold">
                    {readableDay(s.date)}, {OPEN_SHIFT_LABEL[s.shiftType].toLocaleLowerCase('tr-TR')}
                  </p>
                  <LinkBtn onClick={() => run(s.id, () => deleteOpenShift(unitId, s.id))}>Kaldır</LinkBtn>
                </div>
                {s.note && <p className="text-[14px] text-ya-sub break-words">{s.note}</p>}
                {s.status !== 'FILLED' && (availableOn.get(s.date)?.length ?? 0) > 0 && (
                  <p className="text-[14px] leading-snug">
                    O gün müsait olduğunu işaretleyenler:{' '}
                    {availableOn
                      .get(s.date)!
                      .map((m) => `${m.name} (${groupLabelOf(c.draftPreviewSettings, m.groupIdx)})`)
                      .join(', ')}
                  </p>
                )}
                {s.status === 'FILLED' ? (
                  <div className="flex flex-col gap-2">
                    <Notice tone="ok">{s.filledName} seçildi.</Notice>
                    <LinkBtn className="self-start" onClick={() => c.navigateToSection('records', 'create')}>
                      Çizelgeye Ek Nöbet olarak işle
                    </LinkBtn>
                  </div>
                ) : volunteers.length === 0 ? (
                  <p className="text-[14px] text-ya-sub">Henüz gönüllü yok.</p>
                ) : (
                  <ul className="flex flex-col gap-1.5">
                    {volunteers.map((v) => (
                      <li key={v.raw} className="flex items-center justify-between gap-3">
                        <span className="text-[15px]">
                          {v.name} <span className="text-ya-sub">· {groupLabelOf(c.draftPreviewSettings, v.groupIdx)}</span>
                        </span>
                        <Btn busy={busy === s.id + v.uid} disabled={c.isReadOnlyPreviewMode} onClick={() => run(s.id + v.uid, () => fillOpenShift(unitId, s.id, v))}>
                          Seç
                        </Btn>
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
            );
          })
        )}
      </section>
    </div>
  );
};
