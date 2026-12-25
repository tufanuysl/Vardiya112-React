import React, { useState } from 'react';
import { ArrowDown, ArrowUp, FileUp } from 'lucide-react';
import { getSecurityCycleOrder, getTechnicalShiftGroupCount, toISODate } from '../../../shiftEngine';
import { resolveSlotPersonnelList } from '../../../services/institutionUnitService';
import { SHIFT_PRESETS } from '../../../storage';
import type { GroupCycleMode } from '../../../types';
import { isWeekendOrOfficialHoliday } from '../../../utils/turkishHolidays';
import type { AdminConsole } from '../../BureauAdminModal';
import { ShiftScheduleImporter } from '../../ShiftScheduleImporter';
import { hasAppServer } from '../../../config/appConfig';
import { dayMonth } from '../tr';
import { Btn, Card, Field, H2, IconBtn, Note, Notice, RadioCards, Segmented, Select, Sheet, Switch, TextInput } from '../ui';
import type { PageProps } from './pages';

const PRESETS = [
  { id: '112_5G', title: '112 Klasik', note: '5 grup. Gündüz, 48 saat boş, gece, 48 saat boş.' },
  { id: 'SECURITY_NWH_4G', title: 'Güvenlik', note: 'Hafta içi gece; hafta sonu ve tatilde gündüz ve gece.' },
  { id: 'TECHNICAL_5_2', title: 'Teknik ekip', note: '5 kişi dönüşümlü, izin olunca icapçı gelir.' },
] as const;
const REST_HOURS = [24, 48, 72, 96];

const TimePair: React.FC<{
  title: string;
  tone: string;
  start: string;
  end: string;
  onStart: (v: string) => void;
  onEnd: (v: string) => void;
  disabled: boolean;
  hours: number;
}> = ({ title, tone, start, end, onStart, onEnd, disabled, hours }) => (
  <fieldset disabled={disabled} className={`min-w-0 rounded-2xl px-3.5 pt-2.5 pb-3.5 flex flex-col gap-2 ${tone}`}>
    <legend className="sr-only">{title} saatleri</legend>
    <p className="text-[15px] font-bold">
      {title} <span className="font-medium">{String(hours).replace('.', ',')} saat</span>
    </p>
    <div className="flex items-center gap-2">
      <TextInput type="time" aria-label={`${title} başlangıcı`} value={start} onChange={(e) => onStart(e.target.value)} className="!px-2.5" />
      <span aria-hidden="true">–</span>
      <TextInput type="time" aria-label={`${title} bitişi`} value={end} onChange={(e) => onEnd(e.target.value)} className="!px-2.5" />
    </div>
  </fieldset>
);

const RestField: React.FC<{ label: string; value: number; disabled: boolean; onChange: (h: number) => void }> = ({ label, value, disabled, onChange }) => (
  <Field label={label}>
    <Select value={REST_HOURS.includes(value) ? value : 'other'} disabled={disabled} onChange={(e) => e.target.value !== 'other' && onChange(Number(e.target.value))}>
      {!REST_HOURS.includes(value) && <option value="other">{value} saat</option>}
      {REST_HOURS.map((h) => (
        <option key={h} value={h}>
          {h} saat
        </option>
      ))}
    </Select>
  </Field>
);

export const ShiftsPage: React.FC<PageProps> = ({ c }) => {
  const [importing, setImporting] = useState(false);
  const disabled = !c.canEditSelectedUnit;
  const security = c.groupCycleMode === 'SECURITY_NWH';
  const technical = c.groupCycleMode === 'TECHNICAL_5_2';
  const nightOnly = (iso: string) => security && Boolean(iso) && !isWeekendOrOfficialHoliday(iso);

  // Başlama saatleri birimden birime değişir; düzeni dönüş sırası ve dinlenme süresi belirler
  const active: string | null = security
    ? 'SECURITY_NWH_4G'
    : technical
      ? 'TECHNICAL_5_2'
      : c.groupCycleMode === '112_CLASSIC' && c.numGroups === 5 && !c.is24Hour && c.dayRestHours === 48 && c.nightRestHours === 48
        ? '112_5G'
        : null;
  const applyPreset = (id: string) => {
    const p = SHIFT_PRESETS.find((x) => x.id === id);
    if (!p) return;
    const mode = p.groupCycleMode || '112_CLASSIC';
    c.setIs24Hour(p.is24HourSystem);
    c.setDayStart(p.dayStart);
    c.setDayEnd(p.dayEnd);
    c.setNightStart(p.nightStart);
    c.setNightEnd(p.nightEnd);
    c.setShift24Start(p.shift24Start);
    c.setRestHours(p.restHours);
    c.setDayRestHours(p.dayRestHours);
    c.setNightRestHours(p.nightRestHours);
    c.handleChangeGroupCount(p.numGroups);
    c.setShiftTransition(p.shiftTransition);
    c.setGroupCycleMode(mode);
    if (mode === 'SECURITY_NWH' && c.refDate && !isWeekendOrOfficialHoliday(c.refDate)) c.setRefType('AKSAM');
    if (mode === 'TECHNICAL_5_2') {
      if (c.refGroupIdx >= getTechnicalShiftGroupCount(p.numGroups)) c.setRefGroupIdx(0);
      c.setRefType('GUNDUZ');
    }
  };
  const changeCycle = (mode: GroupCycleMode) => {
    c.setGroupCycleMode(mode);
    if (mode === 'SECURITY_NWH') {
      c.setIs24Hour(false);
      if (c.refDate && !isWeekendOrOfficialHoliday(c.refDate)) c.setRefType('AKSAM');
    } else if (mode === 'TECHNICAL_5_2') {
      c.setIs24Hour(false);
      c.setRestHours(48);
      c.setDayRestHours(48);
      c.setNightRestHours(48);
      if (c.refGroupIdx >= getTechnicalShiftGroupCount(c.numGroups)) c.setRefGroupIdx(0);
    }
  };
  const changeDate = (iso: string) => {
    c.setRefDate(iso);
    if (nightOnly(iso)) c.setRefType('AKSAM');
  };
  const slotName = (g: number) => {
    const people = resolveSlotPersonnelList(c.groupNames[g], c.groupMembers[g]);
    return people.length === 1 || ((security || technical) && people[0]) ? people[0] : c.groupNames[g] || `${g + 1}. Grup`;
  };
  const shiftSlots = technical ? getTechnicalShiftGroupCount(c.numGroups) : c.numGroups;
  const standbyCol = security || technical;
  const cols = standbyCol ? 'grid-cols-[1.15fr_1fr_1fr_1fr]' : 'grid-cols-[1.2fr_1fr_1fr]';

  return (
    <div className="flex flex-col gap-5">
      <RadioCards
        label="Hazır düzenler"
        value={active}
        disabled={disabled}
        className="grid gap-2.5 md:grid-cols-3"
        options={PRESETS.map((p) => ({ ...p, id: p.id as string }))}
        onChange={(id) => id !== active && applyPreset(id)}
      />
      {technical && !disabled && (
        <Btn className="self-start" onClick={() => c.loadTechnicalDefaults()}>
          Aralık 2026 teknik listesini yükle
        </Btn>
      )}
      <section className="flex flex-col gap-2.5">
        <H2>Saatler</H2>
        {!security && (
          <label className="min-h-11 flex items-center justify-between gap-4 max-w-[420px] text-[15px] font-semibold">
            Nöbetler 24 saat sürsün
            <Switch label="Nöbetler 24 saat sürsün" disabled={disabled} checked={c.is24Hour} onChange={() => c.setIs24Hour(!c.is24Hour)} />
          </label>
        )}
        <div className="grid gap-3 sm:grid-cols-2 min-[1760px]:grid-cols-4 items-end">
          {c.is24Hour ? (
            <Field label="Nöbet kaçta başlar?">
              <TextInput type="time" disabled={disabled} value={c.shift24Start} onChange={(e) => c.setShift24Start(e.target.value)} />
            </Field>
          ) : (
            <>
              <TimePair title="Gündüz (S)" tone="bg-ya-day text-ya-dayink" hours={c.shiftDurationInfo.dayHours} start={c.dayStart} end={c.dayEnd} onStart={c.setDayStart} onEnd={c.setDayEnd} disabled={disabled} />
              <TimePair title="Gece (A)" tone="bg-ya-night text-ya-nightink" hours={c.shiftDurationInfo.nightHours} start={c.nightStart} end={c.nightEnd} onStart={c.setNightStart} onEnd={c.setNightEnd} disabled={disabled} />
            </>
          )}
          {!security &&
            (c.is24Hour ? (
              <RestField
                label="Nöbetten sonra dinlenme"
                value={c.restHours}
                disabled={disabled}
                onChange={(h) => {
                  c.setRestHours(h);
                  c.setDayRestHours(h);
                  c.setNightRestHours(h);
                }}
              />
            ) : (
              <>
                <RestField label="Gündüzden sonra dinlenme" value={c.dayRestHours} disabled={disabled} onChange={c.setDayRestHours} />
                <RestField
                  label="Geceden sonra dinlenme"
                  value={c.nightRestHours}
                  disabled={disabled}
                  onChange={(h) => {
                    c.setNightRestHours(h);
                    c.setRestHours(h);
                  }}
                />
              </>
            ))}
        </div>
      </section>

      <section className="flex flex-col gap-2.5">
        <H2>Sıralama</H2>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          <Field label={standbyCol ? 'Kaç sıra var?' : 'Kaç grup var?'}>
            <Select value={c.numGroups} disabled={disabled || !c.uiContext.canManageGroupsStructure} onChange={(e) => c.handleChangeGroupCount(Number(e.target.value))}>
              {Array.from({ length: 9 }, (_, i) => i + 2).map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Sıra nasıl döner?">
            <Select value={c.groupCycleMode} disabled={disabled} onChange={(e) => changeCycle(e.target.value as GroupCycleMode)}>
              <option value="112_CLASSIC">112 klasik sırası</option>
              <option value="SEQUENTIAL">Sırayla (1, 2, 3…)</option>
              <option value="TECHNICAL_5_2">Teknik ekip sırası (4, 3, 1, 5, 2)</option>
              <option value="SECURITY_NWH">Güvenlik sırası</option>
            </Select>
          </Field>
          {!security && !c.is24Hour && (
            <Field label="Gündüz ve gece">
              <Select value={c.shiftTransition} disabled={disabled} onChange={(e) => c.setShiftTransition(e.target.value === 'SAME' ? 'SAME' : 'ALTERNATE')}>
                <option value="ALTERNATE">Bir gündüz, bir gece</option>
                <option value="SAME">Hep aynı vardiya</option>
              </Select>
            </Field>
          )}
          <Field label="Sıralama kimden başlasın?">
            <Select value={c.refGroupIdx} disabled={disabled} onChange={(e) => c.setRefGroupIdx(Number(e.target.value))}>
              {Array.from({ length: shiftSlots }, (_, g) => (
                <option key={g} value={g}>
                  {slotName(g)}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={c.is24Hour ? 'Hangi gün nöbetteydi?' : 'Hangi gün?'} hint={c.refDate ? undefined : 'Bildiğin herhangi bir nöbet gününü seç.'}>
            <span className="flex gap-2">
              <TextInput type="date" disabled={disabled} value={c.refDate} onChange={(e) => changeDate(e.target.value)} />
              <Btn className="shrink-0 !px-3" disabled={disabled} onClick={() => changeDate(toISODate(new Date()))}>
                Bugün
              </Btn>
            </span>
          </Field>
          {!c.is24Hour && (
            <div className="flex flex-col gap-1.5">
              <span className="text-[15px] lg:text-sm font-bold">O gün hangi nöbeti tuttu?</span>
              {nightOnly(c.refDate) ? (
                <p className="min-h-12 flex items-center text-[15px] text-ya-sub">Gece. Hafta içi gündüz nöbeti yok.</p>
              ) : (
                <Segmented
                  label="O gün hangi nöbeti tuttu?"
                  value={c.refType}
                  options={[
                    { id: 'GUNDUZ', label: 'Gündüz (S)' },
                    { id: 'AKSAM', label: 'Gece (A)' },
                  ]}
                  onChange={(v) => !disabled && c.setRefType(v)}
                />
              )}
            </div>
          )}
        </div>
      </section>

      {security && c.numGroups > 1 && <SecurityOrder c={c} disabled={disabled} slotName={slotName} />}

      {c.hasRefChanged && c.editingUnitDoc && c.refImpactComparison.length > 0 && (
        <section className="flex flex-col gap-2.5">
          <Notice tone="error">Kaydedince bütün grupların geçmiş ve gelecek nöbet günleri yeniden hesaplanır.</Notice>
          <Card>
            <div className="grid grid-cols-[1fr_1.4fr_1.4fr] gap-3 px-4 py-2.5 text-[13.5px] text-ya-sub">
              <span>Gün</span>
              <span>Şimdi</span>
              <span>Kaydedince</span>
            </div>
            {c.refImpactComparison.map((row) => (
              <div key={row.iso} className="grid grid-cols-[1fr_1.4fr_1.4fr] gap-3 px-4 py-2.5 border-t border-ya-line text-[15px]">
                <span className="font-semibold">{dayMonth(row.iso)}</span>
                <span className="text-ya-sub">{row.oldSummary}</span>
                <span className="font-semibold">{row.newSummary}</span>
              </div>
            ))}
          </Card>
        </section>
      )}

      <section className="flex flex-col gap-2.5">
        <H2>Böyle dönecek</H2>
        <Card>
          <div className={`grid ${cols} gap-2 px-4 py-2.5 text-[13.5px] text-ya-sub`}>
            <span>Gün</span>
            <span>Gündüz</span>
            <span>Gece</span>
            {standbyCol && <span>İcapçı</span>}
          </div>
          {c.sevenDayPreview.map((row) => (
            <div key={row.iso} title={row.holidayName || undefined} className={`grid ${cols} gap-2 px-4 min-h-11 py-2 items-center border-t border-ya-line text-[15px] leading-snug`}>
              <span className={`${row.isRefDay ? 'font-bold' : ''} ${row.holidayName ? 'text-ya-red' : ''}`}>
                {dayMonth(row.iso)} <span className="text-sm text-ya-sub">{row.weekdayShort}</span>
              </span>
              <span className="min-w-0 break-words">{row.dayLabel}</span>
              <span className="min-w-0 break-words">{row.nightLabel}</span>
              {standbyCol && <span className="min-w-0 break-words text-ya-sub">{row.standbyLabel}</span>}
            </div>
          ))}
        </Card>
      </section>

      {!security && !disabled && hasAppServer() && (
        <section className="flex flex-col gap-2 items-start">
          <Btn icon={<FileUp className="w-[18px] h-[18px]" aria-hidden="true" />} onClick={() => setImporting(true)}>
            PDF ya da fotoğraftan kur
          </Btn>
          <Note>Elindeki çizelgeyi yükle; saatler, gruplar ve sıralama ondan okunur.</Note>
        </section>
      )}
      {importing && (
        <Sheet isLight={c.isLight} wide title="PDF ya da fotoğraftan kur" onClose={() => setImporting(false)}>
          <ShiftScheduleImporter
            settings={c.draftPreviewSettings}
            refHistory={c.refHistory}
            notes={c.notes}
            isLight={c.isLight}
            onUpdateSettings={(next) => {
              c.handleChangeGroupCount(next.numGroups);
              c.setIs24Hour(next.is24HourSystem);
              c.setDayStart(next.dayStart);
              c.setDayEnd(next.dayEnd);
              c.setNightStart(next.nightStart);
              c.setNightEnd(next.nightEnd);
              c.setShift24Start(next.shift24Start);
              c.setRestHours(next.restHours);
              c.setDayRestHours(next.dayRestHours ?? next.restHours);
              c.setNightRestHours(next.nightRestHours ?? next.restHours);
              if (next.shiftTransition) c.setShiftTransition(next.shiftTransition === 'SAME' ? 'SAME' : 'ALTERNATE');
              if (next.groupCycleMode) c.setGroupCycleMode(next.groupCycleMode);
              c.setGroupNames(next.groupNames);
              c.setGroupMembers(next.groupMembers);
              c.onUpdateSettings?.(next);
            }}
            onSaveNotes={(nextNotes, nextRefs) => c.onSaveNotes?.(nextNotes, nextRefs)}
            onSyncLocalRefState={(g, date, type) => {
              c.setRefGroupIdx(g);
              c.setRefDate(date);
              c.setRefType(type);
            }}
            onFeedback={(msg) => c.onTriggerToast('Çizelge okundu', msg)}
          />
        </Sheet>
      )}
      {disabled && <Note>Bu birimde yalnız bakabilirsin.</Note>}
    </div>
  );
};

const SecurityOrder: React.FC<{ c: AdminConsole; disabled: boolean; slotName: (g: number) => string }> = ({ c, disabled, slotName }) => {
  const order = getSecurityCycleOrder(c.numGroups);
  return (
    <section className="flex flex-col gap-2.5">
      <H2>Gece nöbeti sırası</H2>
      <Card className="max-w-[560px]">
        {order.map((g, pos) => (
          <div key={`${pos}-${g}`} className="min-h-[52px] pl-4 pr-1.5 flex items-center gap-3 border-t border-ya-line first:border-t-0">
            <span className="w-5 text-ya-sub tabular-nums">{pos + 1}</span>
            <span className="flex-1 min-w-0 text-[15px] font-semibold break-words">{slotName(g)}</span>
            <IconBtn label={`${slotName(g)} önceki sıraya`} disabled={disabled || pos === 0} onClick={() => c.handleSwapGroupPair(g, order[pos - 1])}>
              <ArrowUp className="w-[18px] h-[18px]" aria-hidden="true" />
            </IconBtn>
            <IconBtn label={`${slotName(g)} sonraki sıraya`} disabled={disabled || pos === order.length - 1} onClick={() => c.handleSwapGroupPair(g, order[pos + 1])}>
              <ArrowDown className="w-[18px] h-[18px]" aria-hidden="true" />
            </IconBtn>
          </div>
        ))}
      </Card>
    </section>
  );
};
