import React from 'react';
import {
  CalendarClock,
  X,
  Check,
  ArrowUp,
  ArrowDown,
  Save,
  Building2,
  Plus,
  Calendar,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { AppSettings, InstitutionUnitDoc } from '../../types';
import { type AdminSection } from '../BureauAdminModal';
import {
  toISODate,
  trDateFormatter,
  getSecurityCycleOrder,
  getTechnicalShiftGroupCount,
  getTechnicalShiftQueue,
} from '../../shiftEngine';
import { isWeekendOrOfficialHoliday } from '../../utils/turkishHolidays';
import {
  getInstitutionMeta,
  isGenericGroupLabel,
  resolveSlotPersonnelList,
} from '../../services/institutionUnitService';
import { triggerHaptic } from '../../utils/nativeBridge';
import { MONTH_NAMES_TR } from './rosterMeta';

export interface ReferenceModalPreviewRow {
  iso: string;
  weekdayShort: string;
  holidayName: string | null;
  isWeekend: boolean;
  isRefDay: boolean;
  dayLabel: string;
  nightLabel: string;
  standbyLabel: string;
}

export interface RosterReferenceAndPickerModalsProps {
  isLight: boolean;
  chromeMutedTextClass: string;
  settings: AppSettings;
  activeUnit: InstitutionUnitDoc | null;
  allUnits: InstitutionUnitDoc[];
  filteredQuickUnits: InstitutionUnitDoc[];
  calendarYear: number;
  calendarMonth: number;
  onMonthChange: (year: number, month: number) => void;
  // Direct Reference Modal
  showReferenceModal: boolean;
  setShowReferenceModal: React.Dispatch<React.SetStateAction<boolean>>;
  isSecurityMode: boolean;
  isTechnicalMode: boolean;
  isTechnicalUnit: boolean;
  refSaving: boolean;
  refError: string;
  refDraftGroupIdx: number;
  setRefDraftGroupIdx: React.Dispatch<React.SetStateAction<number>>;
  refDraftDate: string;
  setRefDraftDate: React.Dispatch<React.SetStateAction<string>>;
  refDraftType: 'GUNDUZ' | 'AKSAM';
  setRefDraftType: React.Dispatch<React.SetStateAction<'GUNDUZ' | 'AKSAM'>>;
  refDraftGroupNames: string[];
  refDraftGroupMembers: string[];
  referenceModalPreview: ReferenceModalPreviewRow[];
  getDraftSecurityPersonLabel: (
    gIdx: number,
    namesArr: string[],
    membersArr: string[]
  ) => string;
  handleSwapRefDraftGroups: (idxA: number, idxB: number) => void;
  handleSaveReferenceModal: () => Promise<void>;
  handleApplyDec2026TechnicalRoster: () => Promise<void>;
  // Quick Institution Picker Sheet
  showQuickUnitPickerSheet: boolean;
  setShowQuickUnitPickerSheet: React.Dispatch<React.SetStateAction<boolean>>;
  quickUnitSearchQuery: string;
  setQuickUnitSearchQuery: React.Dispatch<React.SetStateAction<string>>;
  onSelectUnit?: (unit: InstitutionUnitDoc | null) => void;
  onDismissAdminWelcome?: () => void;
  onTriggerToast?: (title: string, message: string) => void;
  onOpenBureauModal?: (section?: AdminSection) => void;
  // Interactive Month / Year Picker Modal
  showMonthPickerModal: boolean;
  setShowMonthPickerModal: React.Dispatch<React.SetStateAction<boolean>>;
  monthPickerYear: number;
  setMonthPickerYear: React.Dispatch<React.SetStateAction<number>>;
}

export const RosterReferenceAndPickerModals: React.FC<RosterReferenceAndPickerModalsProps> = ({
  isLight,
  chromeMutedTextClass,
  settings,
  activeUnit,
  allUnits,
  filteredQuickUnits,
  calendarYear,
  calendarMonth,
  onMonthChange,
  showReferenceModal,
  setShowReferenceModal,
  isSecurityMode,
  isTechnicalMode,
  isTechnicalUnit,
  refSaving,
  refError,
  refDraftGroupIdx,
  setRefDraftGroupIdx,
  refDraftDate,
  setRefDraftDate,
  refDraftType,
  setRefDraftType,
  refDraftGroupNames,
  refDraftGroupMembers,
  referenceModalPreview,
  getDraftSecurityPersonLabel,
  handleSwapRefDraftGroups,
  handleSaveReferenceModal,
  handleApplyDec2026TechnicalRoster,
  showQuickUnitPickerSheet,
  setShowQuickUnitPickerSheet,
  quickUnitSearchQuery,
  setQuickUnitSearchQuery,
  onSelectUnit,
  onDismissAdminWelcome,
  onTriggerToast,
  onOpenBureauModal,
  showMonthPickerModal,
  setShowMonthPickerModal,
  monthPickerYear,
  setMonthPickerYear,
}) => {
  return (
    <>
      {/* DIRECT REFERENCE SETTING MODAL (GÜVENLİK & TÜM SİSTEMLER) */}
      {showReferenceModal && (
        <div
          onClick={() => !refSaving && setShowReferenceModal(false)}
          className="fixed inset-0 z-[70] bg-black/75 backdrop-blur-xs flex items-center justify-center p-2.5 sm:p-4 animate-fade-in"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`w-full max-w-2xl max-h-[92vh] rounded-3xl border shadow-2xl flex flex-col overflow-hidden ${
              isLight
                ? 'bg-white border-slate-200 text-slate-900'
                : 'bg-[#101624] border-slate-700 text-slate-100'
            }`}
          >
            {/* Header */}
            <div
              className={`px-4 sm:px-5 py-3.5 border-b flex items-center justify-between gap-3 shrink-0 ${
                isSecurityMode
                  ? isLight
                    ? 'bg-teal-50/90 border-teal-200'
                    : 'bg-teal-950/35 border-teal-500/30'
                  : isLight
                  ? 'bg-orange-50/80 border-orange-200'
                  : 'bg-slate-950/70 border-slate-800'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <div
                  className={`w-9 h-9 rounded-2xl flex items-center justify-center shrink-0 ${
                    isSecurityMode
                      ? 'bg-teal-600 text-white'
                      : 'bg-orange-600 text-white'
                  }`}
                >
                  <CalendarClock className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <div
                    className={`text-[10px] font-black uppercase tracking-wider truncate ${
                      isSecurityMode ? 'text-teal-500' : 'text-orange-500'
                    }`}
                  >
                    {activeUnit?.name || settings.activeUnitName || 'Nöbet Çizelgesi'} ·{' '}
                    {isSecurityMode
                      ? 'Güvenlik Nöbet Sistemi'
                      : settings.is24HourSystem
                      ? '24 Saat Sistemi'
                      : 'Gündüz / Gece Sistemi'}
                  </div>
                  <h2 className="text-sm sm:text-base font-black truncate">
                    {isSecurityMode
                      ? 'Güvenlik Nöbet Referansı Ver'
                      : 'Nöbet Başlangıç Referansı Ver'}
                  </h2>
                </div>
              </div>
              <button
                type="button"
                disabled={refSaving}
                onClick={() => setShowReferenceModal(false)}
                className={`w-8 h-8 rounded-xl flex items-center justify-center transition cursor-pointer shrink-0 ${
                  isLight
                    ? 'bg-white/90 hover:bg-slate-200 text-slate-600 border border-slate-200'
                    : 'bg-slate-800 hover:bg-slate-700 text-slate-300'
                }`}
                aria-label="Kapat"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
              {refError && (
                <div className="p-3 rounded-2xl bg-rose-500/15 border border-rose-500/40 text-rose-400 text-xs font-semibold">
                  {refError}
                </div>
              )}

              {isSecurityMode && (
                <div
                  className={`p-3 rounded-2xl border text-xs leading-relaxed ${
                    isLight
                      ? 'bg-teal-50/75 border-teal-200 text-teal-950'
                      : 'bg-teal-950/25 border-teal-500/30 text-teal-100'
                  }`}
                >
                  <strong>Güvenlik Referansı Nasıl Verilir?</strong> Herhangi bir günde nöbet tutan
                  güvenlik görevlisini, tarihini ve o günkü vardiyasını seçin.{' '}
                  <strong>Hafta içi</strong> sadece <strong>Akşam ({settings.nightStart}–{settings.nightEnd})</strong>{' '}
                  nöbeti vardır; <strong>hafta sonu / resmi tatil</strong> seçerseniz{' '}
                  <strong>Sabah (S)</strong> veya <strong>Akşam (A)</strong> seçebilirsiniz. Tüm
                  aylık döngü ve icapçılar bu referansa göre otomatik hesaplanır.
                </div>
              )}

              {(isTechnicalMode || isTechnicalUnit) && (
                <div
                  className={`p-3.5 rounded-2xl border text-xs space-y-2.5 ${
                    isLight
                      ? 'bg-emerald-50/85 border-emerald-200 text-emerald-950'
                      : 'bg-emerald-950/30 border-emerald-500/35 text-emerald-100'
                  }`}
                >
                  <div className="font-bold">
                    5 Kişilik Teknik Ekip Vardiya Sistemi (4 → 3 → 1 → 5 → 2 · Aralık 2026)
                  </div>
                  <p className="text-[11px] leading-relaxed opacity-90">
                    Vardiya sırası <strong>4 → 3 → 1 → 5 → 2</strong> (Mustafa Yıldırım → Suat → Zülfü → Mehmet Ali → Mustafa Esen) şeklinde döner.{' '}
                    <strong>Hafta içi gündüz (S)</strong> izin alınırsa sabit gündüzcü personel olduğu için icaba kimse gelmez;{' '}
                    <strong>akşama (A)</strong> izin alınırsa o günün <strong>icapçı (Sarı Yedek)</strong> personeli icaba gelir ve 5&apos;li döngü 48s dinlenmeyle hizalanır.
                  </p>
                  <div className="flex flex-wrap items-center gap-2 pt-0.5">
                    <button
                      type="button"
                      disabled={refSaving}
                      onClick={() => void handleApplyDec2026TechnicalRoster()}
                      className="h-8 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer transition"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Aralık 2026 · 5 Kişilik Vardiya Yükle</span>
                    </button>
                  </div>
                </div>
              )}

              {/* 1. Personel / Grup Seçimi */}
              <div className="space-y-2">
                <label className="block text-xs font-bold">
                  {isSecurityMode
                    ? '1. Referans Nöbetçi Güvenlik Personeli'
                    : isTechnicalMode
                    ? '1. Referans Nöbetçi Teknik Personel (5 Kişilik Vardiya)'
                    : '1. Referans Nöbetçi Grup / Personel'}
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {Array.from(
                    {
                      length: isTechnicalMode
                        ? getTechnicalShiftGroupCount(settings.numGroups)
                        : Math.max(1, settings.numGroups),
                    },
                    (_, i) => {
                      const isSelected = refDraftGroupIdx === i;
                      const slotMembers = resolveSlotPersonnelList(
                        refDraftGroupNames[i],
                        refDraftGroupMembers[i]
                      );
                      const singlePersonName =
                        slotMembers.length === 1
                          ? slotMembers[0]
                          : isSecurityMode
                          ? slotMembers[0]
                          : undefined;
                      const gName = refDraftGroupNames[i] || `${i + 1}. Grup`;
                      const primaryTitle = singlePersonName || gName;
                      const secondarySubtitle = singlePersonName
                        ? isGenericGroupLabel(gName)
                          ? `${i + 1}. Sıra · ${gName}`
                          : `${i + 1}. Vardiya Personeli`
                        : slotMembers.length > 1
                        ? `${slotMembers.length} Personel · ${slotMembers[0]}`
                        : `${i + 1}. Sıra`;
                      return (
                        <button
                          key={i}
                          type="button"
                          onClick={() => setRefDraftGroupIdx(i)}
                          className={`p-2.5 rounded-xl border text-left transition cursor-pointer ${
                            isSelected
                              ? isSecurityMode
                                ? 'bg-teal-600 border-teal-500 text-white shadow-sm'
                                : 'bg-orange-600 border-orange-500 text-white shadow-sm'
                              : isLight
                              ? 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-800'
                              : 'bg-slate-900 hover:bg-slate-800 border-slate-700 text-slate-200'
                          }`}
                        >
                          <div className="text-xs font-extrabold truncate">{primaryTitle}</div>
                          <div
                            className={`text-[10.5px] font-semibold truncate mt-0.5 ${
                              isSelected
                                ? 'text-white/85'
                                : isLight
                                ? 'text-slate-500'
                                : 'text-slate-400'
                            }`}
                          >
                            {secondarySubtitle}
                          </div>
                        </button>
                      );
                    }
                  )}
                </div>
              </div>

              {/* 2. Tarih ve Vardiya Türü */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-xs font-bold">2. Referans Tarihi</label>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          const firstIso = `${calendarYear}-${String(calendarMonth).padStart(
                            2,
                            '0'
                          )}-01`;
                          setRefDraftDate(firstIso);
                          if (isSecurityMode && !isWeekendOrOfficialHoliday(firstIso)) {
                            setRefDraftType('AKSAM');
                          }
                        }}
                        className={`text-[11px] font-bold hover:underline cursor-pointer ${
                          isSecurityMode ? 'text-teal-500' : 'text-orange-500'
                        }`}
                      >
                        Ayın 1&apos;i
                      </button>
                      <span className="text-slate-500 text-[10px]">·</span>
                      <button
                        type="button"
                        onClick={() => {
                          const todayIso = toISODate(new Date());
                          setRefDraftDate(todayIso);
                          if (isSecurityMode && !isWeekendOrOfficialHoliday(todayIso)) {
                            setRefDraftType('AKSAM');
                          }
                        }}
                        className={`text-[11px] font-bold hover:underline cursor-pointer ${
                          isSecurityMode ? 'text-teal-500' : 'text-orange-500'
                        }`}
                      >
                        Bugün
                      </button>
                    </div>
                  </div>
                  <input
                    type="date"
                    value={refDraftDate}
                    onChange={(e) => {
                      const nextIso = e.target.value;
                      setRefDraftDate(nextIso);
                      if (isSecurityMode && nextIso && !isWeekendOrOfficialHoliday(nextIso)) {
                        setRefDraftType('AKSAM');
                      }
                    }}
                    className={`w-full h-10 px-3 rounded-xl border text-xs font-bold font-mono tabular-nums outline-none ${
                      isLight
                        ? 'bg-slate-50 border-slate-300 text-slate-900'
                        : 'bg-slate-950 border-slate-700 text-white'
                    }`}
                  />
                </div>

                {!settings.is24HourSystem && (
                  <div className="space-y-1.5">
                    <label className="block text-xs font-bold">3. O Günkü Vardiya Türü</label>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        disabled={
                          isSecurityMode &&
                          Boolean(refDraftDate) &&
                          !isWeekendOrOfficialHoliday(refDraftDate)
                        }
                        onClick={() => setRefDraftType('GUNDUZ')}
                        className={`h-10 px-3 rounded-xl border text-xs font-extrabold transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                          refDraftType === 'GUNDUZ'
                            ? 'bg-amber-500 border-amber-400 text-slate-950 shadow-xs'
                            : isLight
                            ? 'bg-slate-50 hover:bg-slate-100 border-slate-300 text-slate-700'
                            : 'bg-slate-900 hover:bg-slate-800 border-slate-700 text-slate-300'
                        }`}
                      >
                        Sabah / Gündüz (S)
                      </button>
                      <button
                        type="button"
                        onClick={() => setRefDraftType('AKSAM')}
                        className={`h-10 px-3 rounded-xl border text-xs font-extrabold transition cursor-pointer ${
                          refDraftType === 'AKSAM'
                            ? isSecurityMode
                              ? 'bg-teal-600 border-teal-500 text-white shadow-xs'
                              : 'bg-orange-600 border-orange-500 text-white shadow-xs'
                            : isLight
                            ? 'bg-slate-50 hover:bg-slate-100 border-slate-300 text-slate-700'
                            : 'bg-slate-900 hover:bg-slate-800 border-slate-700 text-slate-300'
                        }`}
                      >
                        Akşam / Gece (A)
                      </button>
                    </div>
                    {isSecurityMode &&
                      Boolean(refDraftDate) &&
                      !isWeekendOrOfficialHoliday(refDraftDate) && (
                        <p
                          className={`text-[11px] leading-snug ${
                            isLight ? 'text-slate-500' : 'text-slate-400'
                          }`}
                        >
                          Hafta içi gündüz nöbeti yoktur; Akşam ({settings.nightStart}) seçilidir.
                          Hafta sonu/tatil seçerseniz Sabah (S) aktif olur.
                        </p>
                      )}
                  </div>
                )}
              </div>

              {/* Güvenlik Gece Nöbet Döngü Sırası (Inline Reorder) */}
              {isSecurityMode && settings.numGroups > 1 && (
                <div
                  className={`p-3.5 rounded-2xl border space-y-2.5 ${
                    isLight
                      ? 'bg-slate-50 border-slate-200'
                      : 'bg-slate-950/60 border-slate-800'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold">
                      Gece Nöbet Döngü Sırası (1. Gece → {settings.numGroups}. Gece)
                    </span>
                    <span className={`text-[10.5px] ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                      Sırayı oklarla ayarlayın
                    </span>
                  </div>
                  <div className="space-y-1.5">
                    {(() => {
                      const secOrder = getSecurityCycleOrder(settings.numGroups);
                      return secOrder.map((gIdx, pos) => {
                        const label = getDraftSecurityPersonLabel(
                          gIdx,
                          refDraftGroupNames,
                          refDraftGroupMembers
                        );
                        const gTag = refDraftGroupNames[gIdx] || `${gIdx + 1}. Grup`;
                        const isRefRow = refDraftGroupIdx === gIdx;
                        return (
                          <div
                            key={`sec-order-${pos}-${gIdx}`}
                            className={`px-3 py-2 rounded-xl border flex items-center justify-between gap-2 text-xs ${
                              isRefRow
                                ? isLight
                                  ? 'bg-teal-50 border-teal-300 text-teal-950'
                                  : 'bg-teal-950/40 border-teal-500/40 text-teal-100'
                                : isLight
                                ? 'bg-white border-slate-200 text-slate-800'
                                : 'bg-slate-900 border-slate-800 text-slate-200'
                            }`}
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <span
                                className={`w-5 h-5 rounded-md text-[10px] font-black flex items-center justify-center shrink-0 ${
                                  isRefRow
                                    ? 'bg-teal-600 text-white'
                                    : isLight
                                    ? 'bg-slate-200 text-slate-700'
                                    : 'bg-slate-800 text-slate-300'
                                }`}
                              >
                                {pos + 1}
                              </span>
                              <span className="font-bold truncate">
                                {label === gTag ? gTag : `${label} (${gTag})`}
                              </span>
                              {isRefRow && (
                                <span className="text-[10px] font-black px-1.5 py-0.5 rounded bg-teal-600/20 text-teal-500 shrink-0">
                                  Referans
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                disabled={pos === 0}
                                onClick={() =>
                                  handleSwapRefDraftGroups(gIdx, secOrder[pos - 1])
                                }
                                className={`w-7 h-7 rounded-lg border flex items-center justify-center transition cursor-pointer disabled:opacity-30 ${
                                  isLight
                                    ? 'bg-slate-50 hover:bg-slate-100 border-slate-300 text-slate-700'
                                    : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-200'
                                }`}
                                title="Yukarı Taşı"
                                aria-label="Yukarı Taşı"
                              >
                                <ArrowUp className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={pos === secOrder.length - 1}
                                onClick={() =>
                                  handleSwapRefDraftGroups(gIdx, secOrder[pos + 1])
                                }
                                className={`w-7 h-7 rounded-lg border flex items-center justify-center transition cursor-pointer disabled:opacity-30 ${
                                  isLight
                                    ? 'bg-slate-50 hover:bg-slate-100 border-slate-300 text-slate-700'
                                    : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-200'
                                }`}
                                title="Aşağı Taşı"
                                aria-label="Aşağı Taşı"
                              >
                                <ArrowDown className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        );
                      });
                    })()}
                  </div>
                </div>
              )}

              {/* Teknik Ekip 5 Kişilik Vardiya Döngü Sırası (Inline Reorder) */}
              {isTechnicalMode && getTechnicalShiftGroupCount(settings.numGroups) > 1 && (
                <div
                  className={`p-3.5 rounded-2xl border space-y-2.5 ${
                    isLight
                      ? 'bg-slate-50 border-slate-200'
                      : 'bg-slate-950/60 border-slate-800'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold">
                      5 Kişilik Teknik Vardiya Sırası (4 → 3 → 1 → 5 → 2 · S → A → S → A)
                    </span>
                    <span className={`text-[10.5px] ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                      Sırayı oklarla ayarlayın
                    </span>
                  </div>
                  <div className="space-y-1.5">
                    {(() => {
                      const techQueue = getTechnicalShiftQueue(
                        getTechnicalShiftGroupCount(settings.numGroups),
                        refDraftGroupMembers,
                        refDraftGroupNames
                      );
                      return techQueue.map((gIdx, pos) => {
                        const label = getDraftSecurityPersonLabel(
                          gIdx,
                          refDraftGroupNames,
                          refDraftGroupMembers
                        );
                        const isRefRow = refDraftGroupIdx === gIdx;
                        const turnTag = pos % 2 === 0 ? 'S' : 'A';
                        return (
                          <div
                            key={`tech-order-${pos}-${gIdx}`}
                            className={`px-3 py-2 rounded-xl border flex items-center justify-between gap-2 text-xs ${
                              isRefRow
                                ? isLight
                                  ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
                                  : 'bg-emerald-950/40 border-emerald-500/40 text-emerald-100'
                                : isLight
                                ? 'bg-white border-slate-200 text-slate-800'
                                : 'bg-slate-900 border-slate-800 text-slate-200'
                            }`}
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <span
                                className={`w-5 h-5 rounded-md text-[10px] font-black flex items-center justify-center shrink-0 ${
                                  isRefRow
                                    ? 'bg-emerald-600 text-white'
                                    : isLight
                                    ? 'bg-slate-200 text-slate-700'
                                    : 'bg-slate-800 text-slate-300'
                                }`}
                              >
                                {gIdx + 1}
                              </span>
                              <span className="font-bold truncate">{label}</span>
                              <span
                                className={`text-[10px] font-bold px-1.5 py-0.5 rounded shrink-0 ${
                                  turnTag === 'S'
                                    ? isLight
                                      ? 'bg-amber-100 text-amber-800'
                                      : 'bg-amber-500/20 text-amber-300'
                                    : isLight
                                    ? 'bg-indigo-100 text-indigo-800'
                                    : 'bg-indigo-500/20 text-indigo-300'
                                }`}
                              >
                                {pos + 1}. Nöbet ({turnTag})
                              </span>
                              {isRefRow && (
                                <span className="text-[10px] font-black px-1.5 py-0.5 rounded bg-emerald-600/20 text-emerald-500 shrink-0">
                                  Referans
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                disabled={pos === 0}
                                onClick={() =>
                                  handleSwapRefDraftGroups(gIdx, techQueue[pos - 1])
                                }
                                className={`w-7 h-7 rounded-lg border flex items-center justify-center transition cursor-pointer disabled:opacity-30 ${
                                  isLight
                                    ? 'bg-slate-50 hover:bg-slate-100 border-slate-300 text-slate-700'
                                    : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-200'
                                }`}
                                title="Yukarı Taşı"
                                aria-label="Yukarı Taşı"
                              >
                                <ArrowUp className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={pos === techQueue.length - 1}
                                onClick={() =>
                                  handleSwapRefDraftGroups(gIdx, techQueue[pos + 1])
                                }
                                className={`w-7 h-7 rounded-lg border flex items-center justify-center transition cursor-pointer disabled:opacity-30 ${
                                  isLight
                                    ? 'bg-slate-50 hover:bg-slate-100 border-slate-300 text-slate-700'
                                    : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-200'
                                }`}
                                title="Aşağı Taşı"
                                aria-label="Aşağı Taşı"
                              >
                                <ArrowDown className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        );
                      });
                    })()}
                  </div>
                </div>
              )}

              {/* Canlı 10 Günlük Önizleme */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold">
                    Canlı {referenceModalPreview.length} Günlük Nöbet Önizlemesi
                  </span>
                  <span className={`text-[11px] ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                    Kaydetmeden önce sıralamayı kontrol edin
                  </span>
                </div>
                <div
                  className={`rounded-2xl border overflow-hidden text-xs ${
                    isLight
                      ? 'bg-white border-slate-200 divide-y divide-slate-100'
                      : 'bg-slate-950/70 border-slate-800 divide-y divide-slate-800/80'
                  }`}
                >
                  <div
                    className={`grid ${
                      isSecurityMode || isTechnicalMode ? 'grid-cols-12' : 'grid-cols-10'
                    } px-3 py-2 text-[10px] font-black uppercase tracking-wider ${
                      isLight ? 'bg-slate-50 text-slate-500' : 'bg-slate-900/90 text-slate-400'
                    }`}
                  >
                    <span className="col-span-4">Tarih</span>
                    <span className="col-span-3">Sabah (S)</span>
                    <span className="col-span-3">Akşam (A)</span>
                    {(isSecurityMode || isTechnicalMode) && (
                      <span className="col-span-2 text-right">
                        {isTechnicalMode ? 'Sarı Yedek' : 'İcapçı'}
                      </span>
                    )}
                  </div>
                  {referenceModalPreview.map((row) => (
                    <div
                      key={`ref-prev-${row.iso}`}
                      className={`grid ${
                        isSecurityMode || isTechnicalMode ? 'grid-cols-12' : 'grid-cols-10'
                      } px-3 py-2 items-center gap-1 ${
                        row.isRefDay
                          ? isLight
                            ? 'bg-teal-50/70'
                            : 'bg-teal-950/35'
                          : row.isWeekend || row.holidayName
                          ? isLight
                            ? 'bg-amber-50/45'
                            : 'bg-amber-500/[0.06]'
                          : ''
                      }`}
                    >
                      <div className="col-span-4 min-w-0">
                        <div className="font-mono tabular-nums font-bold text-[11px] truncate">
                          {trDateFormatter(row.iso)}{' '}
                          <span className="opacity-70">{row.weekdayShort}</span>
                        </div>
                        {row.holidayName && (
                          <div className="text-[9.5px] font-bold text-rose-500 truncate">
                            {row.holidayName}
                          </div>
                        )}
                      </div>
                      <div className="col-span-3 font-semibold text-[11px] truncate text-amber-500">
                        {row.dayLabel}
                      </div>
                      <div
                        className={`col-span-3 font-bold text-[11px] truncate ${
                          isSecurityMode ? 'text-teal-500' : 'text-sky-400'
                        }`}
                      >
                        {row.nightLabel}
                      </div>
                      {(isSecurityMode || isTechnicalMode) && (
                        <div className="col-span-2 text-right font-semibold text-[11px] truncate text-orange-400">
                          {row.standbyLabel}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Footer */}
            <div
              className={`px-4 sm:px-5 py-3 border-t flex items-center justify-between gap-2 shrink-0 ${
                isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/80 border-slate-800'
              }`}
            >
              <button
                type="button"
                disabled={refSaving}
                onClick={() => setShowReferenceModal(false)}
                className={`h-10 px-4 rounded-xl border text-xs font-bold transition cursor-pointer ${
                  isLight
                    ? 'bg-white hover:bg-slate-100 border-slate-300 text-slate-700'
                    : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-200'
                }`}
              >
                Vazgeç
              </button>
              <button
                type="button"
                disabled={refSaving}
                onClick={() => void handleSaveReferenceModal()}
                className={`h-10 px-5 rounded-xl text-white text-xs font-black flex items-center gap-2 transition cursor-pointer disabled:opacity-60 shadow-sm ${
                  isSecurityMode
                    ? 'bg-teal-600 hover:bg-teal-500'
                    : 'bg-orange-600 hover:bg-orange-500'
                }`}
              >
                <Save className="w-4 h-4" />
                <span>{refSaving ? 'Kaydediliyor...' : 'Referansı Kaydet ve Uygula'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =================================================================
          HIZLI KURUM SEÇİCİ (QUICK INSTITUTION SWITCHER BOTTOM SHEET)
          Triggered via Top Institution Bar OR Long-Press on Bottom "Yönetim" Button
         ================================================================= */}
      {showQuickUnitPickerSheet && (
        <div
          className="fixed inset-0 z-[130] bg-black/75 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 animate-fade-in"
          onClick={() => setShowQuickUnitPickerSheet(false)}
        >
          <div
            className={`w-full sm:max-w-lg max-h-[85vh] rounded-t-3xl sm:rounded-3xl border shadow-2xl flex flex-col overflow-hidden ${
              isLight
                ? 'bg-white border-slate-200 text-slate-900'
                : 'bg-[#0b1220] border-slate-800 text-white'
            }`}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Drag handle for mobile bottom sheet */}
            <div className="sm:hidden pt-2.5 pb-1 flex justify-center">
              <div
                className={`w-10 h-1.5 rounded-full ${
                  isLight ? 'bg-slate-300' : 'bg-slate-700'
                }`}
              />
            </div>

            <div
              className={`px-4 sm:px-5 py-3.5 border-b flex items-center justify-between gap-3 ${
                isLight ? 'border-slate-200 bg-slate-50/70' : 'border-slate-800 bg-slate-900/50'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <div
                  className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                    isLight
                      ? 'bg-orange-100 text-orange-700 border border-orange-200'
                      : 'bg-orange-500/20 text-orange-300 border border-orange-500/30'
                  }`}
                >
                  <Building2 className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-black tracking-tight truncate">
                    Hızlı Kurum ve Birim Seçimi
                  </h3>
                  <p className={`text-[11px] truncate ${chromeMutedTextClass}`}>
                    Çizelgesini yönetmek istediğiniz kuruma dokunun ({allUnits.length} kurum)
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowQuickUnitPickerSheet(false)}
                className={`w-8 h-8 rounded-xl border flex items-center justify-center transition cursor-pointer shrink-0 ${
                  isLight
                    ? 'bg-white hover:bg-slate-100 border-slate-300 text-slate-600'
                    : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-300'
                }`}
                aria-label="Kapat"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {allUnits.length > 4 && (
              <div
                className={`px-4 py-2.5 border-b ${
                  isLight ? 'border-slate-200 bg-white' : 'border-slate-800/80 bg-slate-950/40'
                }`}
              >
                <input
                  type="text"
                  value={quickUnitSearchQuery}
                  onChange={(e) => setQuickUnitSearchQuery(e.target.value)}
                  placeholder="Kurum adı, kategori veya il ara..."
                  className={`w-full h-9 px-3 rounded-xl border text-xs font-semibold outline-none ${
                    isLight
                      ? 'bg-slate-50 border-slate-300 text-slate-900 placeholder:text-slate-400'
                      : 'bg-slate-900 border-slate-800 text-white placeholder:text-slate-500'
                  }`}
                />
              </div>
            )}

            <div className="p-3 sm:p-4 overflow-y-auto space-y-2 flex-1">
              {filteredQuickUnits.length === 0 ? (
                <div
                  className={`p-6 rounded-2xl border text-center text-xs font-semibold ${
                    isLight
                      ? 'bg-slate-50 border-slate-200 text-slate-500'
                      : 'bg-slate-900/60 border-slate-800 text-slate-400'
                  }`}
                >
                  Eşleşen kurum bulunamadı.
                </div>
              ) : (
                filteredQuickUnits.map((unit) => {
                  const isSelected = activeUnit?.id === unit.id;
                  const meta = getInstitutionMeta(unit.institutionType);
                  const totalMembers = (unit.groupMembers || []).reduce((acc, gStr, idx) => {
                    return (
                      acc +
                      resolveSlotPersonnelList(unit.groupNames?.[idx], gStr).length
                    );
                  }, 0);
                  const systemSummary =
                    unit.groupCycleMode === 'SECURITY_NWH'
                      ? 'Güvenlik (1-4-3-2)'
                      : unit.is24HourSystem
                      ? `24 Saat (${unit.shift24Start})`
                      : `${unit.dayStart}-${unit.dayEnd} / ${unit.nightStart}-${unit.nightEnd}`;

                  return (
                    <button
                      key={unit.id}
                      type="button"
                      onClick={() => {
                        triggerHaptic('light');
                        onSelectUnit?.(unit);
                        onDismissAdminWelcome?.();
                        setShowQuickUnitPickerSheet(false);
                        onTriggerToast?.(
                          'Kurum Seçildi',
                          `${unit.name} çizelgesi ve nöbet sistemi yüklendi.`
                        );
                      }}
                      className={`w-full p-3.5 rounded-2xl border text-left transition-all flex items-center justify-between gap-3 cursor-pointer active:scale-[0.99] ${
                        isSelected
                          ? isLight
                            ? 'bg-orange-50/90 border-orange-400 ring-2 ring-orange-500/20 text-slate-900'
                            : 'bg-orange-500/15 border-orange-500/60 ring-2 ring-orange-500/20 text-white'
                          : isLight
                          ? 'bg-white hover:bg-slate-50 border-slate-200 text-slate-800'
                          : 'bg-slate-900/75 hover:bg-slate-900 border-slate-800 text-slate-100'
                      }`}
                    >
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span
                            className={`text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-md ${
                              isSelected
                                ? 'bg-orange-500 text-white'
                                : isLight
                                ? 'bg-slate-100 text-slate-700 border border-slate-200'
                                : 'bg-slate-800 text-slate-300 border border-slate-700'
                            }`}
                          >
                            {meta.shortLabel}
                          </span>
                          <span className={`text-[10.5px] font-bold uppercase ${chromeMutedTextClass}`}>
                            {unit.city}
                          </span>
                          <span className={`text-[10.5px] font-mono ${chromeMutedTextClass}`}>
                            · #{unit.unitCode}
                          </span>
                        </div>

                        <div className="text-xs sm:text-sm font-extrabold leading-snug break-words">
                          {unit.name}
                        </div>

                        <div className={`text-[11px] font-medium flex items-center gap-2 flex-wrap ${chromeMutedTextClass}`}>
                          <span>{unit.numGroups} Grup</span>
                          <span>·</span>
                          <span>{totalMembers} Personel</span>
                          <span>·</span>
                          <span>{systemSummary}</span>
                        </div>
                      </div>

                      <div
                        className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 border ${
                          isSelected
                            ? 'bg-orange-500 border-orange-400 text-white shadow-xs'
                            : isLight
                            ? 'border-slate-300 bg-slate-50 text-transparent'
                            : 'border-slate-700 bg-slate-800 text-transparent'
                        }`}
                      >
                        <Check className="w-4 h-4" />
                      </div>
                    </button>
                  );
                })
              )}
            </div>

            {onOpenBureauModal && (
              <div
                className={`px-4 py-3 border-t flex items-center justify-between gap-2 ${
                  isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/80 border-slate-800'
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    setShowQuickUnitPickerSheet(false);
                    onOpenBureauModal('units');
                  }}
                  className={`w-full h-10 px-4 rounded-xl border text-xs font-bold flex items-center justify-center gap-2 transition cursor-pointer ${
                    isLight
                      ? 'bg-white hover:bg-slate-100 border-slate-300 text-slate-800'
                      : 'bg-slate-900 hover:bg-slate-800 border-slate-700 text-slate-200'
                  }`}
                >
                  <Plus className="w-4 h-4 text-orange-500" />
                  <span>Kurumları Düzenle veya Yeni Kurum Ekle</span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* INTERACTIVE MONTH / YEAR CALENDAR PICKER MODAL */}
      {showMonthPickerModal && (
        <div
          onClick={() => setShowMonthPickerModal(false)}
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4 animate-fade-in"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`w-full max-w-sm rounded-2xl border shadow-2xl overflow-hidden ${
              isLight
                ? 'bg-white border-slate-200 text-slate-900'
                : 'bg-[#0e1628] border-slate-700/90 text-slate-100'
            }`}
          >
            <div
              className={`px-4 py-3 border-b flex items-center justify-between gap-2 ${
                isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/70 border-slate-800'
              }`}
            >
              <div className="flex items-center gap-2">
                <Calendar className="w-4 h-4 text-orange-500 shrink-0" />
                <span className="font-display text-sm font-extrabold">Ay ve Yıl Seçin</span>
              </div>
              <button
                type="button"
                onClick={() => setShowMonthPickerModal(false)}
                className={`w-8 h-8 rounded-lg flex items-center justify-center transition cursor-pointer ${
                  isLight ? 'hover:bg-slate-200 text-slate-600' : 'hover:bg-slate-800 text-slate-300'
                }`}
                aria-label="Kapat"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-3.5">
              {/* Year Switcher */}
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setMonthPickerYear((y) => y - 1)}
                  className={`w-10 h-10 rounded-xl border flex items-center justify-center transition cursor-pointer ${
                    isLight
                      ? 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-700'
                      : 'bg-slate-900 hover:bg-slate-800 border-slate-700 text-slate-200'
                  }`}
                  aria-label="Önceki Yıl"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>

                <span className="font-display text-lg font-black tabular-nums tracking-tight">
                  {monthPickerYear}
                </span>

                <button
                  type="button"
                  onClick={() => setMonthPickerYear((y) => y + 1)}
                  className={`w-10 h-10 rounded-xl border flex items-center justify-center transition cursor-pointer ${
                    isLight
                      ? 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-700'
                      : 'bg-slate-900 hover:bg-slate-800 border-slate-700 text-slate-200'
                  }`}
                  aria-label="Sonraki Yıl"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>

              {/* 12-Month Grid */}
              <div className="grid grid-cols-3 gap-2">
                {MONTH_NAMES_TR.map((mName, idx) => {
                  const mNum = idx + 1;
                  const isSelected = monthPickerYear === calendarYear && mNum === calendarMonth;
                  const nowDt = new Date();
                  const isCurrentRealMonth =
                    monthPickerYear === nowDt.getFullYear() && mNum === nowDt.getMonth() + 1;
                  return (
                    <button
                      key={mName}
                      type="button"
                      onClick={() => {
                        onMonthChange(monthPickerYear, mNum);
                        setShowMonthPickerModal(false);
                      }}
                      className={`min-h-[42px] px-2 rounded-xl border text-xs font-extrabold transition cursor-pointer ${
                        isSelected
                          ? 'bg-gradient-to-r from-orange-600 to-amber-500 border-orange-400 text-white shadow-sm'
                          : isCurrentRealMonth
                          ? isLight
                            ? 'bg-orange-50 border-orange-300 text-orange-800 hover:bg-orange-100'
                            : 'bg-orange-500/15 border-orange-500/45 text-orange-200 hover:bg-orange-500/25'
                          : isLight
                          ? 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-700'
                          : 'bg-slate-900/80 hover:bg-slate-800 border-slate-800 text-slate-200'
                      }`}
                    >
                      {mName}
                    </button>
                  );
                })}
              </div>

              {/* Quick Jump to Today */}
              <button
                type="button"
                onClick={() => {
                  const now = new Date();
                  onMonthChange(now.getFullYear(), now.getMonth() + 1);
                  setShowMonthPickerModal(false);
                }}
                className={`w-full min-h-[38px] rounded-xl border text-xs font-bold transition cursor-pointer ${
                  isLight
                    ? 'bg-slate-100 hover:bg-slate-200 border-slate-200 text-slate-800'
                    : 'bg-slate-900 hover:bg-slate-800 border-slate-700 text-slate-200'
                }`}
              >
                Bugünkü Aya Dön
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
