import React from 'react';
import {
  CheckSquare,
  Copy,
  X,
  CalendarPlus,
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
  calendarYear: number;
  calendarMonth: number;
  rosterMode: RosterMode;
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
  isOwnRosterRow: (row: RosterRow) => boolean;
  handleCopyBulkSelection: () => Promise<void>;
  clearBulkSelection: () => void;
  handleOpenTableEntryModal: (
    preferredRole?: EntryRoleMode,
    customDateRange?: { start: string; end?: string }
  ) => void;
}

export const RosterBulkActionBar: React.FC<RosterBulkActionBarProps> = ({
  renderedBottomMode,
  isLight,
  chromeBarBgClass,
  chromeMutedTextClass,
  chromeSubtleBtnClass,
  chromeBorderClass,
  calendarYear,
  calendarMonth,
  rosterMode,
  activeUnit,
  selectedCellsList,
  selectedUniquePeopleCount,
  selectedUniqueDaysCount,
  selectedDetail,
  setSelectedCell,
  isOwnRosterRow,
  handleCopyBulkSelection,
  clearBulkSelection,
  handleOpenTableEntryModal,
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
        {selectedCellsList.length > 0 &&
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
            {isOwnRosterRow(selectedDetail.row) ? (
              <button
                type="button"
                onClick={() => handleOpenTableEntryModal('user')}
                className="min-h-[40px] px-3.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold flex items-center gap-1.5 transition active:scale-[0.97] cursor-pointer shrink-0 whitespace-nowrap"
                title="Detaylı veya çok günlü veri giriş ekranını aç"
              >
                <CalendarPlus className="w-4 h-4" />
                <span>Talep İşle</span>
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
      </div>
    );
  }

  return null;
};
