import React from 'react';
import {
  CheckSquare,
  Copy,
  X,
  CalendarPlus,
  StickyNote,
  RotateCcw,
  Lock,
} from 'lucide-react';
import { InstitutionUnitDoc } from '../../types';
import { isPersonBasedInstitutionUnit } from '../../shiftEngine';
import {
  MONTH_NAMES_TR,
  type CellState,
  type EntryRoleMode,
  type RosterMode,
  type RosterRow,
} from './rosterMeta';

export type QuickCellActionType =
  | 'CLEAR'
  | 'ASSIGN_S'
  | 'ASSIGN_A'
  | 'ASSIGN_24'
  | 'LEAVE'
  | 'LEAVE_IDARI'
  | 'LEAVE_UCRETSIZ'
  | 'ICAP_S'
  | 'ICAP_A'
  | 'RESET';

export type BulkCellActionType = QuickCellActionType | 'NOTE';

export interface RosterDaySummary {
  dayNum: number;
  isoDate: string;
  weekdayUpper: string;
}

export interface RosterBulkActionBarProps {
  renderedBottomMode: 'bulk' | 'single' | 'idle';
  isLight: boolean;
  chromeBarBgClass: string;
  chromeMutedTextClass: string;
  chromeSubtleBtnClass: string;
  chromeBorderClass: string;
  chromeInputClass: string;
  calendarYear: number;
  calendarMonth: number;
  rosterMode: RosterMode;
  isAdminBureauMode: boolean;
  entryRoleMode: EntryRoleMode;
  canEditTableStructure: boolean;
  activeUnit: InstitutionUnitDoc | null;
  selectedCellsList: Array<{ row: RosterRow; day: RosterDaySummary; dayIndex: number }>;
  selectedUniquePeopleCount: number;
  selectedUniqueDaysCount: number;
  selectedDetail: {
    row: RosterRow;
    day: RosterDaySummary;
    state: CellState;
  } | null;
  setSelectedCell: React.Dispatch<
    React.SetStateAction<{ rowKey: string; dayIndex: number } | null>
  >;
  bulkSaving: boolean;
  quickCellSaving: boolean;
  showBulkNoteInput: boolean;
  setShowBulkNoteInput: React.Dispatch<React.SetStateAction<boolean>>;
  bulkNoteDraft: string;
  setBulkNoteDraft: React.Dispatch<React.SetStateAction<string>>;
  isOwnRosterRow: (row: RosterRow) => boolean;
  handleCopyBulkSelection: () => Promise<void>;
  clearBulkSelection: () => void;
  handleOpenTableEntryModal: (
    preferredRole?: EntryRoleMode,
    customDateRange?: { start: string; end?: string }
  ) => void;
  handleBulkCellsAction: (
    actionType: BulkCellActionType,
    customNoteText?: string
  ) => Promise<void>;
  handleQuickCellAction: (actionType: QuickCellActionType) => Promise<void>;
}

export const RosterBulkActionBar: React.FC<RosterBulkActionBarProps> = ({
  renderedBottomMode,
  isLight,
  chromeBarBgClass,
  chromeMutedTextClass,
  chromeSubtleBtnClass,
  chromeBorderClass,
  chromeInputClass,
  calendarYear,
  calendarMonth,
  rosterMode,
  isAdminBureauMode,
  entryRoleMode,
  canEditTableStructure,
  activeUnit,
  selectedCellsList,
  selectedUniquePeopleCount,
  selectedUniqueDaysCount,
  selectedDetail,
  setSelectedCell,
  bulkSaving,
  quickCellSaving,
  showBulkNoteInput,
  setShowBulkNoteInput,
  bulkNoteDraft,
  setBulkNoteDraft,
  isOwnRosterRow,
  handleCopyBulkSelection,
  clearBulkSelection,
  handleOpenTableEntryModal,
  handleBulkCellsAction,
  handleQuickCellAction,
}) => {
  if (renderedBottomMode === 'bulk' && selectedCellsList.length > 0) {
    return (
      <div
        className={`px-3 sm:px-4 py-2.5 border-t rounded-t-2xl shadow-[0_-6px_20px_rgba(0,0,0,0.12)] flex flex-col gap-2.5 flex-shrink-0 ${chromeBarBgClass}`}
      >
        {/* Summary + Copy / Clear */}
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0 flex items-center gap-2">
            <CheckSquare className="w-4 h-4 text-indigo-500 shrink-0" />
            <div className="min-w-0">
              <div className="text-xs font-bold truncate tabular-nums">
                {selectedCellsList.length} bölme seçili
                <span className={`font-medium ${chromeMutedTextClass}`}>
                  {' '}
                  · {selectedUniquePeopleCount} satır · {selectedUniqueDaysCount} gün
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => void handleCopyBulkSelection()}
              className={`min-h-[36px] px-3 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition active:scale-[0.97] cursor-pointer whitespace-nowrap ${chromeSubtleBtnClass}`}
              title="Seçili bölmeleri metin olarak kopyala"
            >
              <Copy className="w-3.5 h-3.5" />
              <span>Kopyala</span>
            </button>
            <button
              type="button"
              onClick={clearBulkSelection}
              className={`min-h-[36px] px-3 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition active:scale-[0.97] cursor-pointer whitespace-nowrap ${chromeSubtleBtnClass}`}
            >
              <X className="w-3.5 h-3.5" />
              <span>Temizle</span>
            </button>
          </div>
        </div>

        {/* Personnel Multi-Day Own-Row Request Action */}
        {!isAdminBureauMode &&
          selectedCellsList.length > 0 &&
          selectedCellsList.every((c) => isOwnRosterRow(c.row)) && (
            <div className={`pt-2 border-t flex items-center justify-between gap-2 ${chromeBorderClass}`}>
              <span className={`text-[11px] font-semibold ${chromeMutedTextClass}`}>
                Kendi satırınızda {selectedCellsList.length} gün seçildi
              </span>
              <button
                type="button"
                onClick={() => {
                  const sortedDates = [...selectedCellsList]
                    .map((c) => c.day.isoDate)
                    .sort();
                  handleOpenTableEntryModal('user', {
                    start: sortedDates[0],
                    end: sortedDates[sortedDates.length - 1],
                  });
                }}
                className="min-h-[38px] px-3.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-extrabold inline-flex items-center gap-1.5 transition active:scale-[0.97] cursor-pointer whitespace-nowrap"
              >
                <CalendarPlus className="w-4 h-4" />
                <span>Seçili Günlere Talep İşle</span>
              </button>
            </div>
          )}

        {/* Bulk Shift / Leave / Icap / Note Overrides (Admin ONLY) */}
        {isAdminBureauMode && (canEditTableStructure || !activeUnit) && (
          <div className={`space-y-2 pt-2 border-t ${chromeBorderClass}`}>
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
              <span className={`text-[11px] font-semibold shrink-0 ${chromeMutedTextClass}`}>
                Toplu İşlem:
              </span>
              <button
                type="button"
                disabled={bulkSaving}
                onClick={() => void handleBulkCellsAction('CLEAR')}
                className={`min-h-[36px] px-3 rounded-xl border text-xs font-semibold shrink-0 whitespace-nowrap cursor-pointer disabled:opacity-40 transition active:scale-[0.97] ${chromeSubtleBtnClass}`}
              >
                Boşa Çıkar
              </button>
              <button
                type="button"
                disabled={bulkSaving}
                onClick={() => void handleBulkCellsAction('ASSIGN_S')}
                className="min-h-[36px] px-3 rounded-xl bg-emerald-700 hover:bg-emerald-600 text-white text-xs font-semibold shrink-0 whitespace-nowrap cursor-pointer disabled:opacity-40 transition active:scale-[0.97]"
              >
                S Ata
              </button>
              <button
                type="button"
                disabled={bulkSaving}
                onClick={() => void handleBulkCellsAction('ASSIGN_A')}
                className="min-h-[36px] px-3 rounded-xl bg-emerald-800 hover:bg-emerald-700 text-white text-xs font-semibold shrink-0 whitespace-nowrap cursor-pointer disabled:opacity-40 transition active:scale-[0.97]"
              >
                A Ata
              </button>
              <button
                type="button"
                disabled={bulkSaving}
                onClick={() => void handleBulkCellsAction('ASSIGN_24')}
                className="min-h-[36px] px-3 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-semibold shrink-0 whitespace-nowrap cursor-pointer disabled:opacity-40 transition active:scale-[0.97]"
              >
                24s Ata
              </button>
              <button
                type="button"
                disabled={bulkSaving}
                onClick={() => void handleBulkCellsAction('LEAVE')}
                className="min-h-[36px] px-3 rounded-xl bg-[#6d28d9] hover:bg-[#7c3aed] text-white text-xs font-semibold shrink-0 whitespace-nowrap cursor-pointer disabled:opacity-40 transition active:scale-[0.97]"
              >
                İzinli
              </button>
              <button
                type="button"
                disabled={bulkSaving}
                onClick={() => void handleBulkCellsAction('LEAVE_IDARI')}
                className="min-h-[36px] px-3 rounded-xl bg-purple-800 hover:bg-purple-700 text-white text-xs font-semibold shrink-0 whitespace-nowrap cursor-pointer disabled:opacity-40 transition active:scale-[0.97]"
              >
                İdari İzin
              </button>
              <button
                type="button"
                disabled={bulkSaving}
                onClick={() => void handleBulkCellsAction('LEAVE_UCRETSIZ')}
                className="min-h-[36px] px-3 rounded-xl bg-fuchsia-800 hover:bg-fuchsia-700 text-white text-xs font-semibold shrink-0 whitespace-nowrap cursor-pointer disabled:opacity-40 transition active:scale-[0.97]"
              >
                Ücretsiz İzin
              </button>
              <button
                type="button"
                disabled={bulkSaving}
                onClick={() => void handleBulkCellsAction('ICAP_S')}
                className="min-h-[36px] px-3 rounded-xl bg-[#fef08a] hover:bg-amber-300 text-amber-950 text-xs font-bold shrink-0 whitespace-nowrap cursor-pointer disabled:opacity-40 transition active:scale-[0.97]"
              >
                İcap S
              </button>
              <button
                type="button"
                disabled={bulkSaving}
                onClick={() => void handleBulkCellsAction('ICAP_A')}
                className="min-h-[36px] px-3 rounded-xl bg-[#fde047] hover:bg-amber-400 text-amber-950 text-xs font-bold shrink-0 whitespace-nowrap cursor-pointer disabled:opacity-40 transition active:scale-[0.97]"
              >
                İcap A
              </button>
              <button
                type="button"
                disabled={bulkSaving}
                onClick={() => setShowBulkNoteInput((prev) => !prev)}
                className={`min-h-[36px] px-3 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 whitespace-nowrap cursor-pointer disabled:opacity-40 transition active:scale-[0.97] ${
                  showBulkNoteInput
                    ? 'bg-sky-600 border-sky-500 text-white'
                    : chromeSubtleBtnClass
                }`}
              >
                <StickyNote className="w-3.5 h-3.5" />
                <span>Toplu Not</span>
              </button>
              <button
                type="button"
                disabled={bulkSaving}
                onClick={() => void handleBulkCellsAction('RESET')}
                className="min-h-[36px] px-3 rounded-xl bg-rose-950 hover:bg-rose-900 border border-rose-500/40 text-rose-200 text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 whitespace-nowrap cursor-pointer disabled:opacity-40 transition active:scale-[0.97]"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Varsayılana Döndür</span>
              </button>
            </div>

            {showBulkNoteInput && (
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={bulkNoteDraft}
                  onChange={(e) => setBulkNoteDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && bulkNoteDraft.trim()) {
                      void handleBulkCellsAction('NOTE', bulkNoteDraft);
                    }
                  }}
                  placeholder="Seçili bölmelere eklenecek notu yazın..."
                  className={`flex-1 min-h-[40px] px-3 rounded-xl border text-xs font-medium outline-none ${chromeInputClass}`}
                />
                <button
                  type="button"
                  disabled={bulkSaving || !bulkNoteDraft.trim()}
                  onClick={() => void handleBulkCellsAction('NOTE', bulkNoteDraft)}
                  className="min-h-[40px] px-4 rounded-xl bg-sky-600 hover:bg-sky-500 disabled:opacity-40 text-white text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
                >
                  {bulkSaving ? 'İşleniyor...' : 'Uygula'}
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    );
  }

  if (renderedBottomMode === 'single' && selectedDetail) {
    return (
      <div
        className={`px-3 sm:px-4 py-2.5 border-t rounded-t-2xl shadow-[0_-6px_20px_rgba(0,0,0,0.12)] flex flex-col gap-2 flex-shrink-0 ${chromeBarBgClass}`}
      >
        <div className="flex items-center justify-between gap-2.5">
          <div className="min-w-0 flex-1">
            <div className={`text-[11px] font-medium truncate tabular-nums ${chromeMutedTextClass}`}>
              {selectedDetail.day.dayNum} {MONTH_NAMES_TR[calendarMonth - 1]} {calendarYear} ·{' '}
              {selectedDetail.day.weekdayUpper}
              {rosterMode === 'personnel' && selectedDetail.row.roleColor === 'leader'
                ? isPersonBasedInstitutionUnit(activeUnit)
                  ? ' · Birim Sorumlusu'
                  : ' · Grup Sorumlusu'
                : rosterMode === 'personnel' && selectedDetail.row.roleColor === 'deputy'
                ? ' · Sorumlu Yrd.'
                : ''}
            </div>
            <div className="font-display text-xs sm:text-[13px] font-bold truncate mt-0.5">
              {selectedDetail.row.displayLabel} — {selectedDetail.state.detailLabel}
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {isAdminBureauMode || isOwnRosterRow(selectedDetail.row) ? (
              <button
                type="button"
                onClick={() =>
                  handleOpenTableEntryModal(isAdminBureauMode ? entryRoleMode : 'user')
                }
                className={`min-h-[40px] px-3.5 rounded-xl text-white text-xs font-semibold flex items-center gap-1.5 transition active:scale-[0.97] cursor-pointer shrink-0 whitespace-nowrap ${
                  isAdminBureauMode && entryRoleMode === 'admin'
                    ? 'bg-[#dc2626] hover:bg-rose-600'
                    : 'bg-sky-600 hover:bg-sky-500'
                }`}
                title="Detaylı veya çok günlü veri giriş ekranını aç"
              >
                <CalendarPlus className="w-4 h-4" />
                <span>
                  {isAdminBureauMode && entryRoleMode === 'admin'
                    ? 'Detaylı İşle'
                    : 'Talep İşle'}
                </span>
              </button>
            ) : (
              <span
                className={`min-h-[36px] px-2.5 rounded-xl border text-[11px] font-semibold inline-flex items-center gap-1.5 shrink-0 ${
                  isLight
                    ? 'bg-slate-100 border-slate-200 text-slate-600'
                    : 'bg-slate-900 border-slate-800 text-slate-400'
                }`}
              >
                <Lock className="w-3.5 h-3.5 shrink-0" />
                <span>Sadece kendi satırınıza talep işlenebilir</span>
              </span>
            )}
            <button
              type="button"
              onClick={() => setSelectedCell(null)}
              className={`w-10 h-10 rounded-xl border flex items-center justify-center transition active:scale-95 cursor-pointer shrink-0 ${chromeSubtleBtnClass}`}
              title="Hücre Seçimini Kapat"
              aria-label="Hücre Seçimini Kapat"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* 1-TAP QUICK CELL OVERRIDE BAR (Admin ONLY — Cell coloring removed) */}
        {isAdminBureauMode &&
          (entryRoleMode === 'admin' || !activeUnit) &&
          canEditTableStructure &&
          selectedDetail.row.personName && (
            <div
              className={`flex flex-wrap items-center gap-1.5 pt-2 border-t ${chromeBorderClass}`}
            >
              <button
                type="button"
                disabled={quickCellSaving}
                onClick={() => void handleQuickCellAction('CLEAR')}
                className={`min-h-[34px] px-2.5 rounded-xl border text-[11px] font-semibold shrink-0 whitespace-nowrap cursor-pointer disabled:opacity-40 transition active:scale-[0.97] ${chromeSubtleBtnClass}`}
                title="Var olan S veya A nöbetini boşa çıkar (kutucuğu boşalt)"
              >
                Boşa Çıkar
              </button>
              <button
                type="button"
                disabled={quickCellSaving}
                onClick={() => void handleQuickCellAction('ASSIGN_S')}
                className="min-h-[34px] px-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-600 text-white text-[11px] font-semibold shrink-0 whitespace-nowrap cursor-pointer disabled:opacity-40 transition active:scale-[0.97]"
              >
                S Ata
              </button>
              <button
                type="button"
                disabled={quickCellSaving}
                onClick={() => void handleQuickCellAction('ASSIGN_A')}
                className="min-h-[34px] px-2.5 rounded-xl bg-emerald-800 hover:bg-emerald-700 text-white text-[11px] font-semibold shrink-0 whitespace-nowrap cursor-pointer disabled:opacity-40 transition active:scale-[0.97]"
              >
                A Ata
              </button>
              <button
                type="button"
                disabled={quickCellSaving}
                onClick={() => void handleQuickCellAction('ASSIGN_24')}
                className="min-h-[34px] px-2.5 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-[11px] font-semibold shrink-0 whitespace-nowrap cursor-pointer disabled:opacity-40 transition active:scale-[0.97]"
                title="24 Saat Tam Gün Nöbet Ata"
              >
                24s Ata
              </button>
              <button
                type="button"
                disabled={quickCellSaving}
                onClick={() => void handleQuickCellAction('LEAVE')}
                className="min-h-[34px] px-2.5 rounded-xl bg-[#6d28d9] hover:bg-[#7c3aed] text-white text-[11px] font-semibold shrink-0 whitespace-nowrap cursor-pointer disabled:opacity-40 transition active:scale-[0.97]"
              >
                Yıllık İzin
              </button>
              <button
                type="button"
                disabled={quickCellSaving}
                onClick={() => void handleQuickCellAction('LEAVE_IDARI')}
                className="min-h-[34px] px-2.5 rounded-xl bg-purple-800 hover:bg-purple-700 text-white text-[11px] font-semibold shrink-0 whitespace-nowrap cursor-pointer disabled:opacity-40 transition active:scale-[0.97]"
              >
                İdari İzin
              </button>
              <button
                type="button"
                disabled={quickCellSaving}
                onClick={() => void handleQuickCellAction('LEAVE_UCRETSIZ')}
                className="min-h-[34px] px-2.5 rounded-xl bg-fuchsia-800 hover:bg-fuchsia-700 text-white text-[11px] font-semibold shrink-0 whitespace-nowrap cursor-pointer disabled:opacity-40 transition active:scale-[0.97]"
              >
                Ücretsiz İzin
              </button>
              <button
                type="button"
                disabled={quickCellSaving}
                onClick={() => void handleQuickCellAction('ICAP_S')}
                className="min-h-[34px] px-2.5 rounded-xl bg-[#fef08a] hover:bg-amber-300 text-amber-950 text-[11px] font-bold shrink-0 whitespace-nowrap cursor-pointer disabled:opacity-40 transition active:scale-[0.97]"
              >
                İcap S
              </button>
              <button
                type="button"
                disabled={quickCellSaving}
                onClick={() => void handleQuickCellAction('ICAP_A')}
                className="min-h-[34px] px-2.5 rounded-xl bg-[#fde047] hover:bg-amber-400 text-amber-950 text-[11px] font-bold shrink-0 whitespace-nowrap cursor-pointer disabled:opacity-40 transition active:scale-[0.97]"
              >
                İcap A
              </button>
              {selectedDetail.state.variant !== 'normal' && (
                <button
                  type="button"
                  disabled={quickCellSaving}
                  onClick={() => void handleQuickCellAction('RESET')}
                  className="min-h-[34px] px-2.5 rounded-xl bg-rose-950 hover:bg-rose-900 border border-rose-500/40 text-rose-200 text-[11px] font-semibold inline-flex items-center gap-1 shrink-0 whitespace-nowrap cursor-pointer disabled:opacity-40 transition active:scale-[0.97]"
                  title="Özel kaydı silip grubun standart nöbetine geri döndür"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Sıfırla</span>
                </button>
              )}
            </div>
          )}
      </div>
    );
  }

  return null;
};
