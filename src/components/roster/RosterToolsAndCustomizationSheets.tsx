import React from 'react';
import {
  ArrowLeftRight,
  ArrowUpDown,
  CalendarClock,
  Check,
  CheckSquare,
  ChevronRight,
  Layers,
  Printer,
  RotateCcw,
  Share2,
  SlidersHorizontal,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import {
  OfficialDocSignaturePrefs,
  RosterMode,
  TableThemeMode,
  TableVisualPrefs,
} from './rosterMeta';

export interface RosterToolsAndCustomizationSheetsProps {
  isLight: boolean;
  themeAccentHex: string;
  chromeSheetBgClass: string;
  chromeBorderClass: string;
  chromeMutedTextClass: string;
  chromeSubtleBtnClass: string;
  chromeSegmentedBgClass: string;
  chromeInputClass: string;
  showToolsSheet: boolean;
  setShowToolsSheet: React.Dispatch<React.SetStateAction<boolean>>;
  showCustomizePanel: boolean;
  setShowCustomizePanel: React.Dispatch<React.SetStateAction<boolean>>;
  isMultiPersonGroupBasedUnit: boolean;
  rosterMode: RosterMode;
  setRosterMode: React.Dispatch<React.SetStateAction<RosterMode>>;
  canEditReference: boolean;
  isSecurityMode: boolean;
  openReferenceModal: () => void;
  multiSelectMode: boolean;
  setMultiSelectMode: React.Dispatch<React.SetStateAction<boolean>>;
  clearBulkSelection: () => void;
  isAdminBureauMode: boolean;
  isRowOrderMode: boolean;
  officialDocMeta: OfficialDocSignaturePrefs;
  handleToggleRowOrderMode: () => void;
  isTableEditMode: boolean;
  handleToggleInlineEditMode: () => void;
  handleOpenStructureStudio: () => void;
  handleOpenPngPreview: () => Promise<void> | void;
  handleExportTablePng: (mode: 'download' | 'share') => Promise<void> | void;
  tablePrefs: TableVisualPrefs;
  updateTablePref: <K extends keyof TableVisualPrefs>(key: K, val: TableVisualPrefs[K]) => void;
  resetTablePrefs: () => void;
}

export const RosterToolsAndCustomizationSheets: React.FC<RosterToolsAndCustomizationSheetsProps> = ({
  isLight,
  themeAccentHex,
  chromeSheetBgClass,
  chromeBorderClass,
  chromeMutedTextClass,
  chromeSubtleBtnClass,
  chromeSegmentedBgClass,
  chromeInputClass,
  showToolsSheet,
  setShowToolsSheet,
  showCustomizePanel,
  setShowCustomizePanel,
  isMultiPersonGroupBasedUnit,
  rosterMode,
  setRosterMode,
  canEditReference,
  isSecurityMode,
  openReferenceModal,
  multiSelectMode,
  setMultiSelectMode,
  clearBulkSelection,
  isAdminBureauMode,
  isRowOrderMode,
  officialDocMeta,
  handleToggleRowOrderMode,
  isTableEditMode,
  handleToggleInlineEditMode,
  handleOpenStructureStudio,
  handleOpenPngPreview,
  handleExportTablePng,
  tablePrefs,
  updateTablePref,
  resetTablePrefs,
}) => {
  return (
    <>
      {/* M3 OVERFLOW BOTTOM SHEET: SECONDARY TABLE TOOLS & EXPORT ACTIONS */}
      {showToolsSheet && (
        <div
          onClick={() => setShowToolsSheet(false)}
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[2px] flex items-end md:items-center justify-center md:p-4 animate-fade-in"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`w-full md:max-w-md rounded-t-3xl md:rounded-3xl border shadow-2xl overflow-hidden max-h-[86vh] flex flex-col ${chromeSheetBgClass}`}
          >
            {/* Drag Handle */}
            <div className="pt-2.5 pb-1 flex justify-center md:hidden">
              <span className={`w-10 h-1 rounded-full ${isLight ? 'bg-slate-300' : 'bg-white/20'}`} />
            </div>

            <div className={`px-4 py-3 border-b flex items-center justify-between gap-2 ${chromeBorderClass}`}>
              <div>
                <h2 className="font-display text-sm font-bold tracking-tight">Tablo Araçları</h2>
                <p className={`text-[11px] font-medium ${chromeMutedTextClass}`}>
                  Düzenleme araçları, görünüm ve dışa aktarım
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowToolsSheet(false)}
                className={`w-9 h-9 rounded-xl border flex items-center justify-center cursor-pointer transition ${chromeSubtleBtnClass}`}
                aria-label="Araçlar Menüsünü Kapat"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-4 overflow-y-auto">
              {/* Section 1: Roster View Mode (Only shown for multi-person group-based institutions) */}
              {isMultiPersonGroupBasedUnit && (
                <div className="space-y-2">
                  <span className={`block text-xs font-semibold ${chromeMutedTextClass}`}>
                    Listeleme Modu
                  </span>
                  <div className={`grid grid-cols-2 gap-1 p-1 rounded-2xl border ${chromeSegmentedBgClass}`}>
                    <button
                      type="button"
                      onClick={() => {
                        setRosterMode('personnel');
                        setShowToolsSheet(false);
                      }}
                      className={`min-h-[42px] px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 transition cursor-pointer ${
                        rosterMode === 'personnel'
                          ? isLight
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'bg-white/15 text-white shadow-xs'
                          : chromeMutedTextClass
                      }`}
                    >
                      <Users className="w-4 h-4" />
                      <span>Personel Listesi</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setRosterMode('groups');
                        setShowToolsSheet(false);
                      }}
                      className={`min-h-[42px] px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 transition cursor-pointer ${
                        rosterMode === 'groups'
                          ? 'bg-sky-600 text-white shadow-xs'
                          : chromeMutedTextClass
                      }`}
                    >
                      <Layers className="w-4 h-4" />
                      <span>Grup Özeti</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Section 3: Interactive Tools List */}
              <div className="space-y-1.5">
                <span className={`block text-xs font-semibold ${chromeMutedTextClass}`}>
                  Düzenleme ve Görünüm
                </span>
                <div
                  className={`rounded-2xl border divide-y overflow-hidden ${chromeBorderClass} ${
                    isLight ? 'divide-slate-200/80' : 'divide-white/10'
                  }`}
                >
                  {canEditReference && (
                    <button
                      type="button"
                      onClick={() => {
                        setShowToolsSheet(false);
                        openReferenceModal();
                      }}
                      className="w-full min-h-[48px] px-3.5 py-2.5 flex items-center justify-between gap-3 text-left transition hover:bg-black/[0.03] dark:hover:bg-white/[0.04] cursor-pointer"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <CalendarClock
                          className={`w-4 h-4 shrink-0 ${
                            isSecurityMode ? 'text-teal-500' : 'text-orange-500'
                          }`}
                        />
                        <div className="min-w-0">
                          <div className="text-xs font-semibold">
                            {isSecurityMode
                              ? 'Güvenlik Referansı Ver / Döngü Ayarla'
                              : 'Referans Ver / Nöbet Başlangıcı Ayarla'}
                          </div>
                          <div className={`text-[11px] truncate ${chromeMutedTextClass}`}>
                            Başlangıç tarihi, nöbetçi personel/grup ve gece döngü sırasını belirle
                          </div>
                        </div>
                      </div>
                      <ChevronRight className={`w-4 h-4 shrink-0 ${chromeMutedTextClass}`} />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setShowToolsSheet(false);
                      setShowCustomizePanel(true);
                    }}
                    className="w-full min-h-[48px] px-3.5 py-2.5 flex items-center justify-between gap-3 text-left transition hover:bg-black/[0.03] dark:hover:bg-white/[0.04] cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <SlidersHorizontal className="w-4 h-4 text-sky-500 shrink-0" />
                      <div className="min-w-0">
                        <div className="text-xs font-semibold">Tablo Görünümünü Özelleştir</div>
                        <div className={`text-[11px] truncate ${chromeMutedTextClass}`}>
                          Tema, yazı boyutu, yoğunluk, hafta sonu ve toplam sütunu
                        </div>
                      </div>
                    </div>
                    <ChevronRight className={`w-4 h-4 shrink-0 ${chromeMutedTextClass}`} />
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setShowToolsSheet(false);
                      if (multiSelectMode) {
                        clearBulkSelection();
                      } else {
                        setMultiSelectMode(true);
                      }
                    }}
                    className="w-full min-h-[48px] px-3.5 py-2.5 flex items-center justify-between gap-3 text-left transition hover:bg-black/[0.03] dark:hover:bg-white/[0.04] cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <CheckSquare className="w-4 h-4 text-indigo-500 shrink-0" />
                      <div className="min-w-0">
                        <div className="text-xs font-semibold">
                          {multiSelectMode ? 'Toplu Seçimi Kapat' : 'Toplu Hücre Seçimi'}
                        </div>
                        <div className={`text-[11px] truncate ${chromeMutedTextClass}`}>
                          Birden fazla hücreye toplu izin, nöbet veya renk uygula
                        </div>
                      </div>
                    </div>
                    <span
                      className={`text-[11px] font-semibold shrink-0 ${
                        multiSelectMode ? 'text-indigo-500' : chromeMutedTextClass
                      }`}
                    >
                      {multiSelectMode ? 'Açık' : 'Kapalı'}
                    </span>
                  </button>

                  {isAdminBureauMode && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setShowToolsSheet(false);
                          handleToggleRowOrderMode();
                        }}
                        className="w-full min-h-[48px] px-3.5 py-2.5 flex items-center justify-between gap-3 text-left transition hover:bg-black/[0.03] dark:hover:bg-white/[0.04] cursor-pointer"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <ArrowUpDown className="w-4 h-4 text-emerald-500 shrink-0" />
                          <div className="min-w-0">
                            <div className="text-xs font-semibold">
                              {isRowOrderMode ? 'Personel Sıralamasını Kapat' : 'Personel Sıralaması (↑↓)'}
                            </div>
                            <div className={`text-[11px] truncate ${chromeMutedTextClass}`}>
                              Vardiya listesi değişmeden satırları yukarı/aşağı taşı
                            </div>
                          </div>
                        </div>
                        <span
                          className={`text-[11px] font-semibold shrink-0 ${
                            isRowOrderMode ? 'text-emerald-500' : chromeMutedTextClass
                          }`}
                        >
                          {isRowOrderMode ? 'Açık' : officialDocMeta.customRowOrder.length > 0 ? 'Özel' : 'Kapalı'}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setShowToolsSheet(false);
                          handleToggleInlineEditMode();
                        }}
                        className="w-full min-h-[48px] px-3.5 py-2.5 flex items-center justify-between gap-3 text-left transition hover:bg-black/[0.03] dark:hover:bg-white/[0.04] cursor-pointer"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <ArrowLeftRight className="w-4 h-4 text-amber-500 shrink-0" />
                          <div className="min-w-0">
                            <div className="text-xs font-semibold">
                              {isTableEditMode ? 'Satır Düzenlemeyi Kapat' : 'Satır Sırası / Yer Değiştir'}
                            </div>
                            <div className={`text-[11px] truncate ${chromeMutedTextClass}`}>
                              Tablo üzerinde isim, görünüm sırası ve grup yer değişimi yap
                            </div>
                          </div>
                        </div>
                        <span
                          className={`text-[11px] font-semibold shrink-0 ${
                            isTableEditMode ? 'text-amber-500' : chromeMutedTextClass
                          }`}
                        >
                          {isTableEditMode ? 'Açık' : 'Kapalı'}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setShowToolsSheet(false);
                          handleOpenStructureStudio();
                        }}
                        className="w-full min-h-[48px] px-3.5 py-2.5 flex items-center justify-between gap-3 text-left transition hover:bg-black/[0.03] dark:hover:bg-white/[0.04] cursor-pointer"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <Wrench className="w-4 h-4 text-emerald-500 shrink-0" />
                          <div className="min-w-0">
                            <div className="text-xs font-semibold">Grup ve Personel Düzenleyici</div>
                            <div className={`text-[11px] truncate ${chromeMutedTextClass}`}>
                              Grup isimleri, yeni personel ekleme ve transfer işlemleri
                            </div>
                          </div>
                        </div>
                        <ChevronRight className={`w-4 h-4 shrink-0 ${chromeMutedTextClass}`} />
                      </button>
                    </>
                  )}
                </div>
              </div>

              {/* Section 4: Export & Share */}
              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setShowToolsSheet(false);
                    void handleOpenPngPreview();
                  }}
                  className={`min-h-[44px] px-3 rounded-xl border text-xs font-semibold flex items-center justify-center gap-2 transition active:scale-[0.98] cursor-pointer ${chromeSubtleBtnClass}`}
                >
                  <Printer className="w-4 h-4 shrink-0" />
                  <span>Çıktı Al / PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowToolsSheet(false);
                    void handleExportTablePng('share');
                  }}
                  style={{ backgroundColor: themeAccentHex }}
                  className="min-h-[44px] px-3 rounded-xl text-white text-xs font-semibold flex items-center justify-center gap-2 transition hover:opacity-90 active:scale-[0.98] cursor-pointer"
                >
                  <Share2 className="w-4 h-4 shrink-0" />
                  <span>Görsel Paylaş</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* M3 BOTTOM SHEET: LIVE TABLE CUSTOMIZATION STUDIO */}
      {showCustomizePanel && (
        <div
          onClick={() => setShowCustomizePanel(false)}
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[2px] flex items-end md:items-center justify-center md:p-4 animate-fade-in"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`w-full md:max-w-xl rounded-t-3xl md:rounded-3xl border shadow-2xl overflow-hidden max-h-[86vh] flex flex-col ${chromeSheetBgClass}`}
          >
            {/* Mobile Drag Handle */}
            <div className="pt-2.5 pb-1 flex justify-center md:hidden">
              <span className={`w-10 h-1 rounded-full ${isLight ? 'bg-slate-300' : 'bg-white/20'}`} />
            </div>

            <div className={`px-4 py-3 border-b flex items-center justify-between gap-2 ${chromeBorderClass}`}>
              <div className="flex items-center gap-2.5 min-w-0">
                <SlidersHorizontal className="w-4 h-4 shrink-0" style={{ color: themeAccentHex }} />
                <span className="font-display text-sm font-bold truncate">
                  Tablo Görünüm Özelleştirme
                </span>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={resetTablePrefs}
                  className={`min-h-[36px] px-3 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap ${chromeSubtleBtnClass}`}
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Sıfırla</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowCustomizePanel(false)}
                  className="min-h-[36px] px-3.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold transition cursor-pointer whitespace-nowrap"
                >
                  Tamam
                </button>
              </div>
            </div>

            <div className="p-4 space-y-4 overflow-y-auto">
              {/* Theme, Font Size & Density */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1.5">
                  <span className={`block text-xs font-semibold ${chromeMutedTextClass}`}>
                    Tablo Teması
                  </span>
                  <div className="grid grid-cols-2 gap-1.5">
                    {(
                      [
                        { id: 'classic', label: 'Klasik' },
                        { id: 'modern', label: 'Modern' },
                        { id: 'dark', label: 'Koyu' },
                        { id: 'contrast', label: 'Kontrast' },
                      ] as Array<{ id: TableThemeMode; label: string }>
                    ).map((themeOpt) => (
                      <button
                        key={themeOpt.id}
                        type="button"
                        onClick={() => updateTablePref('tableTheme', themeOpt.id)}
                        className={`min-h-[38px] px-2 rounded-xl border text-xs font-semibold transition cursor-pointer truncate ${
                          tablePrefs.tableTheme === themeOpt.id
                            ? 'bg-sky-600 border-sky-500 text-white'
                            : chromeSubtleBtnClass
                        }`}
                      >
                        {themeOpt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <span className={`block text-xs font-semibold ${chromeMutedTextClass}`}>
                    Yazı Boyutu
                  </span>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        { id: 'sm', label: 'Küçük' },
                        { id: 'md', label: 'Normal' },
                        { id: 'lg', label: 'Büyük' },
                      ] as Array<{ id: 'sm' | 'md' | 'lg'; label: string }>
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => updateTablePref('fontScale', opt.id)}
                        className={`min-h-[38px] px-2 rounded-xl border text-xs font-semibold transition cursor-pointer ${
                          tablePrefs.fontScale === opt.id
                            ? 'bg-sky-600 border-sky-500 text-white'
                            : chromeSubtleBtnClass
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <span className={`block text-xs font-semibold ${chromeMutedTextClass}`}>
                    Satır Yüksekliği
                  </span>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        { id: 'compact', label: 'Sıkışık' },
                        { id: 'normal', label: 'Dengeli' },
                        { id: 'comfortable', label: 'Ferah' },
                      ] as Array<{ id: 'compact' | 'normal' | 'comfortable'; label: string }>
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => updateTablePref('rowDensity', opt.id)}
                        className={`min-h-[38px] px-2 rounded-xl border text-xs font-semibold transition cursor-pointer ${
                          tablePrefs.rowDensity === opt.id
                            ? 'bg-sky-600 border-sky-500 text-white'
                            : chromeSubtleBtnClass
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Visual Toggles */}
              <div className="space-y-1.5">
                <span className={`block text-xs font-semibold ${chromeMutedTextClass}`}>
                  Görsel Yardımcılar
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  {(
                    [
                      { key: 'highlightWeekends', label: 'Hafta Sonu Vurgusu' },
                      { key: 'zebraGroups', label: 'Grup Renk Şeridi' },
                      { key: 'showTotalsColumn', label: 'Toplam Nöbet / Saat Sütunu' },
                      { key: 'highlightToday', label: 'Bugün Vurgusu' },
                      { key: 'boldGroupDividers', label: 'Kalın Grup Çizgisi' },
                      { key: 'showLegend', label: 'Alt Açıklama Satırı' },
                    ] as Array<{
                      key:
                        | 'highlightWeekends'
                        | 'zebraGroups'
                        | 'showTotalsColumn'
                        | 'highlightToday'
                        | 'boldGroupDividers'
                        | 'showLegend';
                      label: string;
                    }>
                  ).map((toggle) => {
                    const active = tablePrefs[toggle.key];
                    return (
                      <button
                        key={toggle.key}
                        type="button"
                        onClick={() => updateTablePref(toggle.key, !active)}
                        className={`min-h-[42px] px-3 rounded-xl border text-xs font-semibold flex items-center justify-between gap-2 transition cursor-pointer ${
                          active
                            ? isLight
                              ? 'bg-emerald-50 border-emerald-400 text-emerald-900'
                              : 'bg-emerald-500/15 border-emerald-400/60 text-emerald-200'
                            : chromeSubtleBtnClass
                        }`}
                      >
                        <span className="truncate">{toggle.label}</span>
                        <span
                          className={`w-5 h-5 rounded-md flex items-center justify-center shrink-0 border ${
                            active
                              ? 'bg-emerald-600 border-emerald-500 text-white'
                              : isLight
                              ? 'border-slate-300 bg-white'
                              : 'border-white/20 bg-white/5'
                          }`}
                        >
                          {active && <Check className="w-3.5 h-3.5" />}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Custom Title Override */}
              <div className="space-y-1.5">
                <span className={`block text-xs font-semibold ${chromeMutedTextClass}`}>
                  Özel Tablo Başlığı
                </span>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={tablePrefs.customTitle}
                    onChange={(e) => updateTablePref('customTitle', e.target.value)}
                    placeholder="Boş bırakılırsa kurum ve ay başlığı otomatik kullanılır..."
                    className={`flex-1 min-h-[42px] px-3 rounded-xl border text-xs font-medium outline-none ${chromeInputClass}`}
                  />
                  {tablePrefs.customTitle && (
                    <button
                      type="button"
                      onClick={() => updateTablePref('customTitle', '')}
                      className={`min-h-[42px] px-3 rounded-xl border text-xs font-semibold cursor-pointer shrink-0 ${chromeSubtleBtnClass}`}
                    >
                      Temizle
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
