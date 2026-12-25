import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpDown,
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Ellipsis,
  List,
  Printer,
  Share2,
  SquareCheckBig,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { AppSettings, InstitutionUnitDoc, NoteItem, RefRecord } from '../../types';
import { getInstitutionMeta } from '../../services/institutionUnitService';
import { toISODate } from '../../shiftEngine';
import { formatTitleCaseTR } from '../../storage';
import { dutyPicture } from '../admin/duty';
import { useBackLayer } from '../admin/backLayers';
import { clock, dateOf, dayMonth, fullDay, untilTime } from '../admin/tr';
import { Btn, Card, Empty, IconBtn, LinkBtn, MoreMenu, Row, SearchInput, TextInput, yaScope, type MenuItem } from '../admin/ui';
import { unitLine, unitNote } from '../admin/unitLabel';
import { UnitPicker } from '../admin/UnitPicker';
import type { BulkCellActionType, QuickCellActionType, RosterDaySummary } from './RosterBulkActionBar';
import { DutyDetails } from './DutyDetails';
import type { CellState, RosterRow } from './rosterMeta';

/**
 * Yöneticinin çizelge sayfasında tablonun üstünde ve altında duran panel.
 * Tablonun kendisi ShiftRosterTableModal'dadır; buradakiler yalnız düğmelerdir.
 */

const toolClass = (on: boolean) =>
  `min-h-11 px-3 rounded-xl inline-flex items-center gap-2 text-[15px] font-semibold whitespace-nowrap transition cursor-pointer ${
    on ? 'bg-ya-pill text-ya-pillink' : 'hover:bg-ya-hover'
  }`;

const Tool: React.FC<{ Icon: typeof List; label: string; on?: boolean; pressable?: boolean; busy?: boolean; onClick: () => void }> = ({
  Icon,
  label,
  on = false,
  pressable,
  busy,
  onClick,
}) => (
  <button type="button" title={label} aria-label={label} aria-pressed={pressable ? on : undefined} disabled={busy} onClick={onClick} className={`${toolClass(on)} disabled:opacity-50`}>
    <Icon className="w-[19px] h-[19px] shrink-0" aria-hidden="true" />
    <span className="hidden min-[1180px]:inline">{label}</span>
  </button>
);

interface TopBarProps {
  isLight: boolean;
  monthLabel: string;
  prevMonthLabel: string;
  nextMonthLabel: string;
  onPrevMonth: () => void;
  onNextMonth: () => void;
  onPickMonth: () => void;
  units: InstitutionUnitDoc[];
  activeUnit: InstitutionUnitDoc | null;
  onSelectUnit?: (unit: InstitutionUnitDoc) => void;
  multiSelectOn: boolean;
  onToggleMultiSelect: () => void;
  rowOrderOn: boolean;
  onToggleRowOrder: () => void;
  canShowGroups: boolean;
  groupsOn: boolean;
  onToggleGroups: () => void;
  exportBusy: boolean;
  onPrint: () => void;
  onShare: () => void;
  moreItems: Array<MenuItem | false>;
}

export const AdminRosterTopBar: React.FC<TopBarProps> = (p) => {
  const [picking, setPicking] = useState(false);
  return (
    <header className={`${yaScope(p.isLight)} shrink-0 bg-ya-bg text-ya-ink px-4 pt-2.5 pb-1.5 md:px-7 md:py-3 flex flex-col md:flex-row md:items-center gap-x-3`}>
      <button type="button" onClick={() => setPicking(true)} className="md:hidden self-start max-w-full min-h-11 flex items-center gap-1.5 cursor-pointer">
        <span className="text-[15px] font-semibold truncate">{p.activeUnit ? unitLine(p.activeUnit) : 'Birim seç'}</span>
        <ChevronDown className="w-[18px] h-[18px] shrink-0 text-ya-sub" aria-hidden="true" />
      </button>
      <div className="flex-1 min-w-0 flex items-center md:gap-1.5 -mr-2.5 md:mr-0">
        <h1 className="flex-1 md:flex-none min-w-0">
          <button
            type="button"
            title="Ay seç"
            onClick={p.onPickMonth}
            className="min-h-11 max-w-full text-left text-[26px] lg:text-[28px] leading-tight font-bold tracking-[-0.02em] truncate cursor-pointer hover:underline underline-offset-4 decoration-2"
          >
            {p.monthLabel}
          </button>
        </h1>
        <IconBtn label={`Önceki ay, ${p.prevMonthLabel}`} onClick={p.onPrevMonth}>
          <ChevronLeft className="w-[22px] h-[22px]" aria-hidden="true" />
        </IconBtn>
        <IconBtn label={`Sonraki ay, ${p.nextMonthLabel}`} onClick={p.onNextMonth}>
          <ChevronRight className="w-[22px] h-[22px]" aria-hidden="true" />
        </IconBtn>
      </div>
      <div role="group" aria-label="Çizelge araçları" className="hidden md:flex items-center min-[1180px]:gap-0.5 -mr-3">
        <Tool Icon={SquareCheckBig} label="Toplu seç" pressable on={p.multiSelectOn} onClick={p.onToggleMultiSelect} />
        <Tool Icon={ArrowUpDown} label="Sırala" pressable on={p.rowOrderOn} onClick={p.onToggleRowOrder} />
        {p.canShowGroups && <Tool Icon={List} label="Grup özeti" pressable on={p.groupsOn} onClick={p.onToggleGroups} />}
        <Tool Icon={Printer} label="Yazdır" busy={p.exportBusy} onClick={p.onPrint} />
        <Tool Icon={Share2} label="Paylaş" busy={p.exportBusy} onClick={p.onShare} />
        <MoreMenu
          label="Diğer işlemler"
          items={p.moreItems}
          trigger={
            <>
              <Ellipsis className="w-[19px] h-[19px] shrink-0" aria-hidden="true" />
              <span className="hidden min-[1180px]:inline">Diğer</span>
            </>
          }
        />
      </div>
      {picking && (
        <UnitPicker isLight={p.isLight} units={p.units} activeUnit={p.activeUnit} onSelect={(u) => p.onSelectUnit?.(u)} onClose={() => setPicking(false)} />
      )}
    </header>
  );
};

/** Sıralama ya da yerinde düzenleme açıkken tablonun üstünde duran satır. */
export const AdminRosterModeBar: React.FC<{
  isLight: boolean;
  text: string;
  saving: boolean;
  canReset: boolean;
  onReset: () => void;
  unsaved: boolean;
  onSave: () => void;
  onClose: () => void;
}> = ({ isLight, text, saving, canReset, onReset, unsaved, onSave, onClose }) => {
  useBackLayer(true, onClose);
  return (
    <div className={`${yaScope(isLight)} shrink-0 bg-ya-select text-ya-ink px-4 md:px-7 py-2.5 flex flex-wrap items-center gap-x-4 gap-y-2`}>
      <p role="status" className="flex-1 min-w-[220px] text-[15px] leading-snug">
        {text}
      </p>
      <div className="flex flex-wrap gap-2">
        {canReset && (
          <Btn kind="ghost" disabled={saving} onClick={onReset}>
            İlk sıraya döndür
          </Btn>
        )}
        <Btn disabled={saving} onClick={onClose}>
          {unsaved ? 'Vazgeç' : 'Bitir'}
        </Btn>
        {unsaved && (
          <Btn kind="green" busy={saving} onClick={onSave}>
            Sırayı kaydet
          </Btn>
        )}
      </div>
    </div>
  );
};

const OPS: Array<{ title: string; items: Array<{ id: QuickCellActionType; label: string; tone: string }> }> = [
  {
    title: 'Nöbet',
    items: [
      { id: 'ASSIGN_S', label: 'S', tone: '' },
      { id: 'ASSIGN_A', label: 'A', tone: '' },
      { id: 'ASSIGN_24', label: '24 saat', tone: 'bg-ya-full text-ya-fullink border-transparent' },
      { id: 'CLEAR', label: 'Boşa çıkar', tone: '' },
    ],
  },
  {
    title: 'İzin',
    items: [
      { id: 'LEAVE', label: 'Yıllık', tone: 'bg-ya-leave text-ya-leaveink border-transparent' },
      { id: 'LEAVE_IDARI', label: 'İdari', tone: 'bg-ya-leave text-ya-leaveink border-transparent' },
      { id: 'LEAVE_UCRETSIZ', label: 'Ücretsiz', tone: 'bg-ya-leave text-ya-leaveink border-transparent' },
    ],
  },
  {
    title: 'İcap',
    items: [
      { id: 'ICAP_S', label: 'İcap S', tone: 'bg-ya-standby text-ya-standbyink border-transparent' },
      { id: 'ICAP_A', label: 'İcap A', tone: 'bg-ya-standby text-ya-standbyink border-transparent' },
    ],
  },
];

const CellOps: React.FC<{ busy: boolean; onRun: (id: QuickCellActionType) => void }> = ({ busy, onRun }) => (
  <div className="flex flex-col gap-2 lg:flex-row lg:flex-wrap lg:gap-x-6">
    {OPS.map((g) => (
      <div key={g.title} role="group" aria-label={g.title} className="flex items-center gap-2">
        <span className="w-[42px] lg:w-auto shrink-0 text-[13px] lg:text-sm font-semibold text-ya-sub">{g.title}</span>
        {g.items.map((i) => (
          <button
            key={i.id}
            type="button"
            disabled={busy}
            onClick={() => onRun(i.id)}
            className={`flex-1 lg:flex-none min-h-11 px-1.5 lg:px-4 rounded-xl border border-ya-fieldline text-sm lg:text-[15px] font-semibold whitespace-nowrap transition cursor-pointer hover:brightness-95 active:scale-[.98] disabled:opacity-50 ${
              i.id === 'CLEAR' ? 'grow-[1.6]' : ''
            } ${i.tone || 'hover:bg-ya-hover'}`}
          >
            {i.label}
          </button>
        ))}
      </div>
    ))}
  </div>
);

interface BottomBarProps {
  isLight: boolean;
  mode: 'bulk' | 'single' | 'idle';
  multiSelectOn: boolean;
  settings: AppSettings;
  refs: RefRecord[];
  notes: NoteItem[];
  zoomLabel: string;
  canZoomOut: boolean;
  canZoomIn: boolean;
  onZoom: (step: 1 | -1) => void;
  onResetZoom: () => void;
  onToggleMultiSelect: () => void;
  rowOrderOn: boolean;
  onToggleRowOrder: () => void;
  exportBusy: boolean;
  onPrint: () => void;
  moreItems: Array<MenuItem | false>;
  detailsOpen: boolean;
  onToggleDetails: () => void;
  units: InstitutionUnitDoc[];
  activeUnit: InstitutionUnitDoc | null;
  onOpenHours?: () => void;
  canEdit: boolean;
  busy: boolean;
  selected: Array<{ row: RosterRow; day: RosterDaySummary; dayIndex: number }>;
  cell: { row: RosterRow; day: RosterDaySummary; state: CellState } | null;
  onCellAction: (id: QuickCellActionType) => void;
  onBulkAction: (id: BulkCellActionType, note?: string) => void;
  onOpenForm: () => void;
  onOpenFormForSelection: () => void;
  onSelectAll: () => void;
  onClearSelection: () => void;
  onCopySelection: () => void;
  onCloseCell: () => void;
  onFinishSelection: () => void;
}

const personOf = (row: RosterRow) => formatTitleCaseTR(row.personName || row.displayLabel);

const cellWords = (state: CellState): string => {
  const text = state.detailLabel
    .replace(/\p{Extended_Pictographic}\uFE0F?\s*/gu, '')
    .replace(/\s·\s/g, ', ')
    .replace(/^(.+?): \1(?=,|$)/, '$1')
    .trim();
  return text || (state.code ? state.code : 'Nöbeti yok');
};

export const AdminRosterBottomBar: React.FC<BottomBarProps> = (p) => {
  const [note, setNote] = useState<string | null>(null);
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(timer);
  }, []);
  const duty = useMemo(() => dutyPicture(now, { settings: p.settings, refs: p.refs, notes: p.notes }), [now, p.settings, p.refs, p.notes]);

  const bulk = p.mode === 'bulk' || (p.mode === 'idle' && p.multiSelectOn);
  const single = p.mode === 'single' && p.cell;
  useBackLayer(Boolean(bulk || single), () => (bulk ? p.onFinishSelection() : p.onCloseCell()));
  useEffect(() => {
    if (!bulk) setNote(null);
  }, [bulk]);

  const shell = 'shrink-0 border-t border-ya-line bg-ya-card text-ya-ink px-3.5 py-3 md:px-7 flex flex-col gap-2.5';

  if (single && p.cell) {
    const { row, day, state } = p.cell;
    const canRun = p.canEdit && Boolean(row.personName);
    return (
      <section aria-label="Seçili hücre" className={`${yaScope(p.isLight)} ${shell}`}>
        <div className="flex items-center gap-2">
          <div aria-live="polite" className="flex-1 min-w-0">
            <p className="text-[17px] font-bold leading-snug break-words">
              {personOf(row)}, {fullDay(dateOf(day.isoDate))}
            </p>
            <p className="text-sm leading-snug text-ya-sub break-words">{cellWords(state)}</p>
          </div>
          <div className="hidden md:flex gap-2">
            {canRun && state.variant !== 'normal' && (
              <Btn disabled={p.busy} onClick={() => p.onCellAction('RESET')}>
                Sıfırla
              </Btn>
            )}
            {p.canEdit && (
              <Btn kind="solid" onClick={p.onOpenForm}>
                Detaylı işle
              </Btn>
            )}
          </div>
          <IconBtn label="Kapat" onClick={p.onCloseCell} className="-mr-2">
            <X className="w-[22px] h-[22px]" aria-hidden="true" />
          </IconBtn>
        </div>
        {canRun && <CellOps busy={p.busy} onRun={p.onCellAction} />}
        {p.canEdit && (
          <div className="md:hidden flex gap-2">
            {canRun && state.variant !== 'normal' && (
              <Btn className="flex-1" disabled={p.busy} onClick={() => p.onCellAction('RESET')}>
                Sıfırla
              </Btn>
            )}
            <Btn kind="solid" className="flex-[2]" onClick={p.onOpenForm}>
              Detaylı işle
            </Btn>
          </div>
        )}
      </section>
    );
  }

  if (bulk) {
    const count = p.selected.length;
    const names = [...new Set(p.selected.map((s) => personOf(s.row)))];
    const actions = (cls: string) => (
      <>
        <Btn className={cls} disabled={p.busy} aria-expanded={note !== null} onClick={() => setNote((v) => (v === null ? '' : null))}>
          Not ekle
        </Btn>
        <Btn className={cls} disabled={p.busy} onClick={() => p.onBulkAction('RESET')}>
          Sıfırla
        </Btn>
        {names.length === 1 && (
          <Btn kind="solid" className={cls} onClick={p.onOpenFormForSelection}>
            Kayıt gir
          </Btn>
        )}
      </>
    );
    return (
      <section aria-label="Toplu seçim" className={`${yaScope(p.isLight)} ${shell}`}>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
          <div aria-live="polite" className="flex-1 md:flex-none min-w-0">
            <p className="text-[17px] font-bold leading-snug">{count ? `${count} hücre seçili` : 'Toplu seçim'}</p>
            <p className="text-sm leading-snug text-ya-sub">
              {!count ? 'Tabloda parmağını sürükleyerek hücreleri seç' : names.length > 2 ? `${names.length} kişi` : names.join(', ')}
            </p>
          </div>
          <div className="order-last md:order-none w-full md:w-auto md:flex-1 flex gap-5">
            <LinkBtn onClick={p.onSelectAll}>Tümünü seç</LinkBtn>
            {count > 0 && <LinkBtn onClick={p.onCopySelection}>Kopyala</LinkBtn>}
            {count > 0 && <LinkBtn onClick={p.onClearSelection}>Seçimi temizle</LinkBtn>}
          </div>
          {p.canEdit && count > 0 && <div className="hidden md:flex gap-2">{actions('')}</div>}
          <Btn onClick={p.onFinishSelection}>Bitir</Btn>
        </div>
        {p.canEdit && count > 0 && (
          <>
            {note !== null && (
              <form
                className="flex gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (note.trim()) p.onBulkAction('NOTE', note);
                }}
              >
                <TextInput autoFocus aria-label="Seçili hücrelere not" placeholder="Seçili hücrelere yazılacak not" value={note} onChange={(e) => setNote(e.target.value)} />
                <Btn type="submit" kind="solid" className="shrink-0" busy={p.busy} disabled={!note.trim()}>
                  Notu ekle
                </Btn>
              </form>
            )}
            <CellOps busy={p.busy} onRun={p.onBulkAction} />
            <div className="md:hidden flex gap-2">{actions('flex-1 !px-2')}</div>
          </>
        )}
      </section>
    );
  }

  const { now: current, next } = duty;
  const mini = (Icon: typeof List, label: string, onClick: () => void, on = false) => (
    <button
      type="button"
      onClick={onClick}
      className={`flex-1 min-w-0 min-h-[52px] rounded-xl flex flex-col items-center justify-center gap-1 text-xs font-semibold whitespace-nowrap cursor-pointer transition ${
        on ? 'bg-ya-pill text-ya-pillink' : 'hover:bg-ya-hover'
      }`}
    >
      <Icon className="w-[21px] h-[21px]" aria-hidden="true" />
      {label}
    </button>
  );
  return (
    <section aria-label="Nöbet durumu ve yakınlaştırma" className={`${yaScope(p.isLight)} ${shell}`}>
      <div className="flex flex-col gap-2.5 md:flex-row md:flex-wrap md:items-center md:gap-x-4">
        <button
          type="button"
          aria-expanded={p.detailsOpen}
          onClick={p.onToggleDetails}
          className="flex-1 min-w-0 min-h-11 px-0.5 flex items-start md:items-center gap-2.5 text-left cursor-pointer rounded-xl hover:bg-ya-hover"
        >
          <span aria-hidden="true" className={`w-[9px] h-[9px] mt-1.5 md:mt-0 shrink-0 rounded-full ${current ? 'bg-ya-redbtn' : 'bg-ya-fieldline'}`} />
          <span className={`flex-1 min-w-0 text-[15px] leading-snug ${p.detailsOpen ? '' : 'md:truncate'}`}>
            {current ? (
              <>
                <b className="font-bold">{current.title} nöbette</b>, {untilTime(current.end)} kadar
              </>
            ) : next ? (
              <>
                Şu an nöbet yok. Sıradaki {next.title}, {dayMonth(toISODate(next.start))} {clock(next.start)}
              </>
            ) : (
              'Nöbet düzeni tanımlı değil'
            )}
            {current?.members && <span className={`block md:inline text-[13px] md:text-[15px] text-ya-sub ${p.detailsOpen ? '' : 'truncate'}`}> {current.members}</span>}
          </span>
          {p.detailsOpen ? (
            <ChevronDown className="w-[18px] h-[18px] shrink-0 text-ya-sub" aria-hidden="true" />
          ) : (
            <ChevronUp className="w-[18px] h-[18px] shrink-0 text-ya-sub" aria-hidden="true" />
          )}
        </button>
        {p.detailsOpen && (
          <div className="min-w-0 pl-[19px] pb-1 md:order-last md:basis-full">
            <DutyDetails
              now={now}
              duty={duty}
              settings={p.settings}
              refs={p.refs}
              notes={p.notes}
              units={p.units}
              activeUnit={p.activeUnit}
              onOpenHours={p.onOpenHours}
            />
          </div>
        )}
        <div className="flex items-center gap-0.5">
          <div role="group" aria-label="Yakınlaştırma" className="shrink-0 mr-1 md:mr-0 flex items-center rounded-[14px] border border-ya-line">
            <IconBtn label="Uzaklaştır" disabled={!p.canZoomOut} onClick={() => p.onZoom(-1)}>
              <ZoomOut className="w-[21px] h-[21px]" aria-hidden="true" />
            </IconBtn>
            <button type="button" title="Sığdır" aria-label={`Yakınlık ${p.zoomLabel}, sığdırmak için dokun`} onClick={p.onResetZoom} className="min-w-[34px] min-h-11 text-[13px] md:text-sm font-semibold tabular-nums cursor-pointer">
              {p.zoomLabel}
            </button>
            <IconBtn label="Yakınlaştır" disabled={!p.canZoomIn} onClick={() => p.onZoom(1)}>
              <ZoomIn className="w-[21px] h-[21px]" aria-hidden="true" />
            </IconBtn>
          </div>
          <div className="md:hidden flex-1 min-w-0 flex items-center gap-0.5">
            {mini(SquareCheckBig, 'Toplu seç', p.onToggleMultiSelect)}
            {mini(ArrowUpDown, 'Sırala', p.onToggleRowOrder, p.rowOrderOn)}
            {mini(Printer, 'Yazdır', p.onPrint)}
            <MoreMenu
              label="Diğer işlemler"
              items={p.moreItems}
              trigger={
                <span className="flex flex-col items-center gap-1 text-xs">
                  <Ellipsis className="w-[21px] h-[21px]" aria-hidden="true" />
                  Diğer
                </span>
              }
            />
          </div>
        </div>
      </div>
    </section>
  );
};

/** Birim seçilmemişken ya da hiç birim yokken tablonun yerinde görünür. */
export const AdminRosterWelcome: React.FC<{
  isLight: boolean;
  units: InstitutionUnitDoc[];
  onSelect: (unit: InstitutionUnitDoc) => void;
  onAdd?: () => void;
}> = ({ isLight, units, onSelect, onAdd }) => {
  const [query, setQuery] = useState('');
  const q = query.trim().toLocaleLowerCase('tr-TR');
  const shown = units.filter((u) => !q || `${u.name} ${u.city} ${u.unitCode} ${getInstitutionMeta(u.institutionType).label}`.toLocaleLowerCase('tr-TR').includes(q));
  return (
    <div className={`${yaScope(isLight)} flex-1 min-h-0 overflow-y-auto bg-ya-bg text-ya-ink px-4 py-6`}>
      <div className="w-full max-w-xl mx-auto flex flex-col gap-4">
        <h1 className="text-[26px] leading-tight font-bold tracking-[-0.02em]">Çizelge</h1>
        {units.length === 0 ? (
          <Empty action={onAdd && <Btn kind="solid" icon={<CalendarDays className="w-[18px] h-[18px]" aria-hidden="true" />} onClick={onAdd}>Birim ekle</Btn>}>
            Henüz çizelge yok. Birimini ekleyince çizelgesi burada açılır.
          </Empty>
        ) : (
          <>
            <p className="text-[15px]">Hangi birimin çizelgesi açılsın?</p>
            {units.length > 6 && <SearchInput value={query} onChange={setQuery} placeholder="Birim ya da il ara" label="Birim ara" />}
            {shown.length === 0 ? (
              <Empty>Aramana uyan birim yok.</Empty>
            ) : (
              <Card>
                {shown.map((u) => (
                  <Row key={u.id} title={u.name} note={unitNote(u)} onClick={() => onSelect(u)} />
                ))}
              </Card>
            )}
          </>
        )}
      </div>
    </div>
  );
};
