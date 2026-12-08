import React from 'react';
import {
  X,
  Pencil,
  Trash2,
  Plus,
  RotateCcw,
  Printer,
  Check,
  FileText,
  Download,
  Share2,
  Loader2,
} from 'lucide-react';
import { AppSettings, InstitutionUnitDoc } from '../../types';
import {
  getDefaultOfficialFooterNotes,
  getDefaultSecurityFooterNotes,
  getDefaultTechnicalFooterNotes,
  type OfficialFooterNoteItem,
} from '../../utils/rosterCanvasExport';
import {
  FOOTER_BG_PRESETS,
  type OfficialDocSignaturePrefs,
  type RosterRow,
} from './rosterMeta';

export interface RosterExportPreviewModalProps {
  previewPng: {
    dataUrl: string;
    fileName: string;
    canvas: HTMLCanvasElement;
  } | null;
  setPreviewPng: React.Dispatch<
    React.SetStateAction<{
      dataUrl: string;
      fileName: string;
      canvas: HTMLCanvasElement;
    } | null>
  >;
  activeExportTemplate: 'standard' | 'security' | 'technical';
  unitExportFormatLabel?: string;
  isTemplateLockedByUnit?: boolean;
  isAdminBureauMode: boolean;
  activeUnit: InstitutionUnitDoc | null;
  settings: AppSettings;
  officialDocMeta: OfficialDocSignaturePrefs;
  showOfficialMetaEditor: boolean;
  setShowOfficialMetaEditor: React.Dispatch<React.SetStateAction<boolean>>;
  officialEditorTab: 'header' | 'footer' | 'personnel';
  setOfficialEditorTab: React.Dispatch<React.SetStateAction<'header' | 'footer' | 'personnel'>>;
  rows: RosterRow[];
  pdfDownloadDone: boolean;
  downloadDone: boolean;
  shareDone: boolean;
  exportBusyAction?: null | 'pdf' | 'png' | 'share';
  parseSecurityPersonLabel: (
    rawLabel: string,
    personnelIds: Record<string, string>
  ) => { name: string; subLabel: string; lookupKey: string };
  handleRefreshPreviewWithMeta: (nextMeta: OfficialDocSignaturePrefs) => Promise<void>;
  handlePrintPreviewCanvas: (dataUrl: string, docTitle: string) => void;
  handleExportTablePdf: (
    mode: 'download' | 'share',
    existing?: { canvas: HTMLCanvasElement }
  ) => Promise<void>;
  handleExportTablePng: (
    mode: 'download' | 'share',
    existing?: { canvas: HTMLCanvasElement; fileName: string; dataUrl?: string }
  ) => Promise<void>;
}

export const RosterExportPreviewModal: React.FC<RosterExportPreviewModalProps> = ({
  previewPng,
  setPreviewPng,
  activeExportTemplate,
  unitExportFormatLabel,
  isTemplateLockedByUnit = false,
  isAdminBureauMode,
  activeUnit,
  settings,
  officialDocMeta,
  showOfficialMetaEditor,
  setShowOfficialMetaEditor,
  officialEditorTab,
  setOfficialEditorTab,
  rows,
  pdfDownloadDone,
  downloadDone,
  shareDone,
  exportBusyAction = null,
  parseSecurityPersonLabel,
  handleRefreshPreviewWithMeta,
  handlePrintPreviewCanvas,
  handleExportTablePdf,
  handleExportTablePng,
}) => {
  if (!previewPng) return null;

  const isSecExport = activeExportTemplate === 'security';
  const isTechExport = activeExportTemplate === 'technical';
  const canEditOfficialMeta = isAdminBureauMode || !activeUnit;
  const currentShiftHoursNote = settings.is24HourSystem
    ? `24 Saat (${settings.shift24Start})`
    : settings.groupCycleMode === 'SECURITY_NWH'
    ? `Hafta İçi A(${settings.nightStart}-${settings.nightEnd}) · HS/Tatil S(${settings.dayStart}-${settings.dayEnd})-A(${settings.nightStart}-${settings.nightEnd})`
    : `S(${settings.dayStart}-${settings.dayEnd}) - A(${settings.nightStart}-${settings.nightEnd})`;
  const securityShiftHoursLine = `SABAH giriş ${settings.dayStart} çıkış ${settings.dayEnd} AKŞAM giriş ${settings.nightStart} çıkış ${settings.nightEnd}`;
  const editableFooterNotes: OfficialFooterNoteItem[] = isTechExport
    ? officialDocMeta.technicalFooterNotes ?? getDefaultTechnicalFooterNotes()
    : isSecExport
    ? officialDocMeta.securityFooterNotes ??
      getDefaultSecurityFooterNotes(
        officialDocMeta.securityPreparerName,
        securityShiftHoursLine
      )
    : officialDocMeta.footerNotes ?? getDefaultOfficialFooterNotes(currentShiftHoursNote);
  const updateActiveFooterNotes = (nextNotes: OfficialFooterNoteItem[] | null) =>
    void handleRefreshPreviewWithMeta(
      isTechExport
        ? { ...officialDocMeta, technicalFooterNotes: nextNotes }
        : isSecExport
        ? { ...officialDocMeta, securityFooterNotes: nextNotes }
        : { ...officialDocMeta, footerNotes: nextNotes }
    );

  return (
    <div
      onClick={() => setPreviewPng(null)}
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 overflow-hidden"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-5xl max-h-[94dvh] sm:max-h-[92vh] bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl flex flex-col overflow-hidden"
      >
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 px-3 sm:px-4 py-2.5 border-b border-slate-800 flex-shrink-0">
          <div className="flex items-center justify-between gap-2 min-w-0">
            <div className="min-w-0">
              <h2 className="text-xs sm:text-sm font-extrabold text-white truncate">
                {isTechExport
                  ? 'Teknik Ekip Nöbet Çizelgesi Çıktı Ekranı'
                  : isSecExport
                  ? 'Koruma ve Güvenlik Çıktı Alma Ekranı'
                  : 'Resmi Nöbet Çizelgesi Çıktı Alma Ekranı'}
              </h2>
              <p className="hidden sm:block text-[11px] text-slate-400 truncate">
                A4 yatay resmi formatta yazdırabilir, PDF/PNG indirebilir veya paylaşabilirsiniz.
              </p>
            </div>

            <button
              type="button"
              onClick={() => setPreviewPng(null)}
              className="sm:hidden w-8 h-8 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 flex items-center justify-center transition cursor-pointer shrink-0"
              aria-label="Kapat"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex items-center justify-between sm:justify-end gap-1.5 max-w-full overflow-x-auto no-scrollbar shrink-0">
            {/* Unit-locked format label (Çağrı Alıcı -> Standart 112, Güvenlik -> Güvenlik, Teknik -> Teknik, diğerleri -> kendi birimi) */}
            {isTemplateLockedByUnit ? (
              <div
                className={`inline-flex items-center px-2.5 py-1 rounded-lg border text-[10.5px] sm:text-[11px] font-bold whitespace-nowrap shrink-0 ${
                  isTechExport
                    ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300'
                    : isSecExport
                    ? 'bg-amber-500/15 border-amber-500/35 text-amber-300'
                    : 'bg-sky-500/15 border-sky-500/35 text-sky-300'
                }`}
              >
                {unitExportFormatLabel ||
                  (isTechExport
                    ? 'Teknik Birim Formatı'
                    : isSecExport
                    ? 'Güvenlik Birimi Formatı'
                    : 'Standart 112 Formatı')}
              </div>
            ) : (
              <div className="inline-flex items-center p-0.5 rounded-lg bg-slate-950 border border-slate-700/80 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    void handleRefreshPreviewWithMeta({
                      ...officialDocMeta,
                      templateVariant: 'standard',
                    })
                  }
                  className={`px-2 sm:px-2.5 py-1 rounded-md text-[10.5px] sm:text-[11px] font-bold transition cursor-pointer whitespace-nowrap ${
                    !isSecExport && !isTechExport
                      ? 'bg-sky-600 text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Standart 112
                </button>
                <button
                  type="button"
                  onClick={() =>
                    void handleRefreshPreviewWithMeta({
                      ...officialDocMeta,
                      templateVariant: 'technical',
                    })
                  }
                  className={`px-2 sm:px-2.5 py-1 rounded-md text-[10.5px] sm:text-[11px] font-bold transition cursor-pointer whitespace-nowrap ${
                    isTechExport
                      ? 'bg-emerald-600 text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Teknik Ekip
                </button>
                <button
                  type="button"
                  onClick={() =>
                    void handleRefreshPreviewWithMeta({
                      ...officialDocMeta,
                      templateVariant: 'security',
                    })
                  }
                  className={`px-2 sm:px-2.5 py-1 rounded-md text-[10.5px] sm:text-[11px] font-bold transition cursor-pointer whitespace-nowrap ${
                    isSecExport
                      ? 'bg-amber-500 text-slate-950'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Güvenlik
                </button>
              </div>
            )}

            <div className="flex items-center gap-1.5 shrink-0">
              {canEditOfficialMeta && (
                <button
                  type="button"
                  onClick={() => setShowOfficialMetaEditor((v) => !v)}
                  className={`h-8 px-2.5 rounded-lg text-[10.5px] sm:text-[11px] font-bold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap border ${
                    showOfficialMetaEditor
                      ? 'bg-indigo-600 border-indigo-500 text-white'
                      : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-200'
                  }`}
                >
                  <Pencil className="w-3.5 h-3.5 shrink-0" />
                  <span>İçerik & İmzalar</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setPreviewPng(null)}
                className="hidden sm:flex w-8 h-8 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 items-center justify-center transition cursor-pointer shrink-0"
                aria-label="Kapat"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        {canEditOfficialMeta && showOfficialMetaEditor && (
          <div className="px-3 sm:px-4 py-2.5 bg-slate-950/90 border-b border-slate-800 flex-shrink-0 text-xs max-h-[38vh] sm:max-h-[44vh] overflow-y-auto overflow-x-hidden space-y-2.5">
            {/* Section Tabs */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex flex-wrap items-center p-0.5 rounded-xl bg-slate-900 border border-slate-800">
                <button
                  type="button"
                  onClick={() => setOfficialEditorTab('footer')}
                  className={`px-3 py-1.5 rounded-lg text-[11px] font-extrabold transition cursor-pointer ${
                    officialEditorTab === 'footer'
                      ? 'bg-indigo-600 text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Tablo Altı Açıklamalar ({editableFooterNotes.length})
                </button>
                <button
                  type="button"
                  onClick={() => setOfficialEditorTab('header')}
                  className={`px-3 py-1.5 rounded-lg text-[11px] font-extrabold transition cursor-pointer ${
                    officialEditorTab === 'header'
                      ? 'bg-indigo-600 text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Üst Başlık & İmzalar
                </button>
                {isSecExport && (
                  <button
                    type="button"
                    onClick={() => setOfficialEditorTab('personnel')}
                    className={`px-3 py-1.5 rounded-lg text-[11px] font-extrabold transition cursor-pointer ${
                      officialEditorTab === 'personnel'
                        ? 'bg-indigo-600 text-white'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    Personel T.C. / Alt Bilgi ({rows.length})
                  </button>
                )}
              </div>
              <span className="text-[10.5px] font-semibold text-slate-400">
                {activeUnit?.name
                  ? `${activeUnit.name} için kaydedilir`
                  : 'Bu kurum için otomatik kaydedilir'}
              </span>
            </div>

            {officialEditorTab === 'footer' ? (
              <div className="space-y-2">
                <div className="space-y-1.5">
                  {editableFooterNotes.map((item, idx) => (
                    <div
                      key={`footer-note-${idx}`}
                      className="flex items-start gap-1.5 p-2 rounded-xl bg-slate-900/90 border border-slate-800"
                    >
                      <select
                        value={item.bg || ''}
                        onChange={(e) => {
                          const nextNotes = editableFooterNotes.map((n, i) =>
                            i === idx ? { ...n, bg: e.target.value || null } : n
                          );
                          updateActiveFooterNotes(nextNotes);
                        }}
                        className="h-8 px-1.5 rounded-lg bg-slate-950 border border-slate-700 text-white text-[10.5px] font-bold outline-none shrink-0 w-[114px]"
                        title="Satır Vurgu Rengi / İşareti"
                      >
                        {FOOTER_BG_PRESETS.map((preset) => (
                          <option key={preset.label} value={preset.value}>
                            {preset.label}
                          </option>
                        ))}
                      </select>

                      <textarea
                        rows={2}
                        value={item.text}
                        placeholder="PDF alt açıklama satırını yazın..."
                        onChange={(e) => {
                          const nextNotes = editableFooterNotes.map((n, i) =>
                            i === idx ? { ...n, text: e.target.value } : n
                          );
                          updateActiveFooterNotes(nextNotes);
                        }}
                        className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-white text-[11px] font-medium leading-snug outline-none focus:border-indigo-500 resize-none"
                      />

                      <button
                        type="button"
                        onClick={() => {
                          const nextNotes = editableFooterNotes.filter((_, i) => i !== idx);
                          updateActiveFooterNotes(nextNotes);
                        }}
                        className="w-8 h-8 rounded-lg bg-rose-950/70 hover:bg-rose-900 border border-rose-500/40 text-rose-300 flex items-center justify-center shrink-0 cursor-pointer transition"
                        title="Bu açıklama satırını sil"
                        aria-label="Satırı sil"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      if (editableFooterNotes.length >= 14) return;
                      const nextNotes: OfficialFooterNoteItem[] = [
                        ...editableFooterNotes,
                        { bg: null, text: '' },
                      ];
                      updateActiveFooterNotes(nextNotes);
                    }}
                    disabled={editableFooterNotes.length >= 14}
                    className="h-8 px-3 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white text-[11px] font-extrabold flex items-center gap-1.5 cursor-pointer transition"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Yeni Açıklama Satırı Ekle</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => updateActiveFooterNotes(null)}
                    className="h-8 px-3 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-[11px] font-bold flex items-center gap-1.5 cursor-pointer transition"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Varsayılan Açıklamalara Dön</span>
                  </button>
                </div>
              </div>
            ) : officialEditorTab === 'personnel' && isSecExport ? (
              <div className="space-y-2">
                <p className="text-[11px] text-slate-400">
                  Personel adının hemen alt satırında yer alacak T.C. Kimlik No veya sicil bilgisini girebilirsiniz.
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {rows.map((r) => {
                    const parsed = parseSecurityPersonLabel(
                      r.personName || r.tableNameLabel,
                      officialDocMeta.personnelIds || {}
                    );
                    return (
                      <div
                        key={`sec-tc-${r.rowKey}`}
                        className="flex items-center gap-2 p-2 rounded-xl bg-slate-900/90 border border-slate-800"
                      >
                        <span className="w-6 h-6 rounded-md bg-slate-800 text-slate-300 text-[11px] font-bold flex items-center justify-center shrink-0 tabular-nums">
                          {r.siraNo}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="text-[11px] font-bold text-white truncate">
                            {parsed.name}
                          </div>
                          <input
                            type="text"
                            inputMode="numeric"
                            value={parsed.subLabel}
                            placeholder="T.C. Kimlik No (Opsiyonel)"
                            onChange={(e) => {
                              const nextIds = { ...(officialDocMeta.personnelIds || {}) };
                              const val = e.target.value.slice(0, 32);
                              if (val.trim()) {
                                nextIds[parsed.lookupKey] = val;
                              } else {
                                delete nextIds[parsed.lookupKey];
                              }
                              void handleRefreshPreviewWithMeta({
                                ...officialDocMeta,
                                personnelIds: nextIds,
                              });
                            }}
                            className="mt-1 w-full h-7 px-2 rounded-md bg-slate-950 border border-slate-700 text-slate-100 text-[11px] tabular-nums outline-none focus:border-indigo-500"
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : isTechExport ? (
              <div className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div>
                    <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                      İl / Valilik
                    </label>
                    <input
                      type="text"
                      value={officialDocMeta.provinceName}
                      placeholder={activeUnit?.city || settings.weatherCity || 'KÜTAHYA'}
                      onChange={(e) =>
                        void handleRefreshPreviewWithMeta({
                          ...officialDocMeta,
                          provinceName: e.target.value,
                        })
                      }
                      className="w-full h-8 px-2.5 rounded-lg bg-slate-900 border border-slate-700 text-white text-xs outline-none focus:border-indigo-500"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                      Kurum / Müdürlük Adı
                    </label>
                    <input
                      type="text"
                      value={officialDocMeta.institutionTitle}
                      onChange={(e) =>
                        void handleRefreshPreviewWithMeta({
                          ...officialDocMeta,
                          institutionTitle: e.target.value,
                        })
                      }
                      className="w-full h-8 px-2.5 rounded-lg bg-slate-900 border border-slate-700 text-white text-xs outline-none focus:border-indigo-500"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                      Mesai Saati Kutusu (M)
                    </label>
                    <input
                      type="text"
                      value={officialDocMeta.technicalMesaiHours}
                      placeholder="08:30-17:30"
                      onChange={(e) =>
                        void handleRefreshPreviewWithMeta({
                          ...officialDocMeta,
                          technicalMesaiHours: e.target.value,
                        })
                      }
                      className="w-full h-8 px-2.5 rounded-lg bg-slate-900 border border-slate-700 text-white text-xs outline-none focus:border-indigo-500"
                    />
                  </div>
                </div>

                {/* 3-Column Technical Signatures: Hazırlayan (Left) · Kontrol Eden (Center) · Onaylayan (Right) */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1 border-t border-slate-800/90">
                  <div className="space-y-1 p-2.5 rounded-xl bg-slate-900/70 border border-slate-800">
                    <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Hazırlayan Ad Soyad
                    </label>
                    <input
                      type="text"
                      value={officialDocMeta.technicalPreparerName}
                      placeholder="Samet TAŞ"
                      onChange={(e) =>
                        void handleRefreshPreviewWithMeta({
                          ...officialDocMeta,
                          technicalPreparerName: e.target.value,
                        })
                      }
                      className="w-full h-8 px-2.5 rounded-lg bg-slate-950 border border-slate-700 text-white text-xs outline-none focus:border-indigo-500"
                    />
                    <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 pt-1">
                      Hazırlayan Unvan
                    </label>
                    <input
                      type="text"
                      value={officialDocMeta.technicalPreparerTitle}
                      placeholder="Tekniker"
                      onChange={(e) =>
                        void handleRefreshPreviewWithMeta({
                          ...officialDocMeta,
                          technicalPreparerTitle: e.target.value,
                        })
                      }
                      className="w-full h-8 px-2.5 rounded-lg bg-slate-950 border border-slate-700 text-white text-xs outline-none focus:border-indigo-500"
                    />
                  </div>

                  <div className="space-y-1 p-2.5 rounded-xl bg-slate-900/70 border border-slate-800">
                    <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Kontrol Eden Ad Soyad
                    </label>
                    <input
                      type="text"
                      value={officialDocMeta.technicalReviewerName}
                      placeholder="Özgür CEYRAN"
                      onChange={(e) =>
                        void handleRefreshPreviewWithMeta({
                          ...officialDocMeta,
                          technicalReviewerName: e.target.value,
                        })
                      }
                      className="w-full h-8 px-2.5 rounded-lg bg-slate-950 border border-slate-700 text-white text-xs outline-none focus:border-indigo-500"
                    />
                    <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 pt-1">
                      Kontrol Eden Unvan
                    </label>
                    <input
                      type="text"
                      value={officialDocMeta.technicalReviewerTitle}
                      placeholder="Mühendis"
                      onChange={(e) =>
                        void handleRefreshPreviewWithMeta({
                          ...officialDocMeta,
                          technicalReviewerTitle: e.target.value,
                        })
                      }
                      className="w-full h-8 px-2.5 rounded-lg bg-slate-950 border border-slate-700 text-white text-xs outline-none focus:border-indigo-500"
                    />
                  </div>

                  <div className="space-y-1 p-2.5 rounded-xl bg-slate-900/70 border border-slate-800">
                    <div className="grid grid-cols-2 gap-1.5">
                      <div>
                        <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400">
                          Onaylayan Ad Soyad
                        </label>
                        <input
                          type="text"
                          value={officialDocMeta.approverName}
                          placeholder="Tamer YİĞİT"
                          onChange={(e) =>
                            void handleRefreshPreviewWithMeta({
                              ...officialDocMeta,
                              approverName: e.target.value,
                            })
                          }
                          className="w-full h-8 px-2 rounded-lg bg-slate-950 border border-slate-700 text-white text-xs outline-none focus:border-indigo-500"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400">
                          Onay Tarihi
                        </label>
                        <input
                          type="text"
                          value={officialDocMeta.approverDate}
                          placeholder="..../11/2026"
                          onChange={(e) =>
                            void handleRefreshPreviewWithMeta({
                              ...officialDocMeta,
                              approverDate: e.target.value,
                            })
                          }
                          className="w-full h-8 px-2 rounded-lg bg-slate-950 border border-slate-700 text-white text-xs outline-none focus:border-indigo-500"
                        />
                      </div>
                    </div>
                    <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 pt-1">
                      Onaylayan Unvan
                    </label>
                    <input
                      type="text"
                      value={officialDocMeta.technicalApproverTitle}
                      placeholder="112 AÇM Müdürü"
                      onChange={(e) =>
                        void handleRefreshPreviewWithMeta({
                          ...officialDocMeta,
                          technicalApproverTitle: e.target.value,
                        })
                      }
                      className="w-full h-8 px-2.5 rounded-lg bg-slate-950 border border-slate-700 text-white text-xs outline-none focus:border-indigo-500"
                    />
                  </div>
                </div>
              </div>
            ) : isSecExport ? (
              <div className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div>
                    <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                      İl / Valilik
                    </label>
                    <input
                      type="text"
                      value={officialDocMeta.provinceName}
                      placeholder={activeUnit?.city || settings.weatherCity || 'KÜTAHYA'}
                      onChange={(e) =>
                        void handleRefreshPreviewWithMeta({
                          ...officialDocMeta,
                          provinceName: e.target.value,
                        })
                      }
                      className="w-full h-8 px-2.5 rounded-lg bg-slate-900 border border-slate-700 text-white text-xs outline-none focus:border-indigo-500"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                      Kurum / Müdürlük Adı
                    </label>
                    <input
                      type="text"
                      value={officialDocMeta.institutionTitle}
                      onChange={(e) =>
                        void handleRefreshPreviewWithMeta({
                          ...officialDocMeta,
                          institutionTitle: e.target.value,
                        })
                      }
                      className="w-full h-8 px-2.5 rounded-lg bg-slate-900 border border-slate-700 text-white text-xs outline-none focus:border-indigo-500"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                      Birim Alt Başlığı
                    </label>
                    <input
                      type="text"
                      value={officialDocMeta.unitSubtitle}
                      placeholder="KORUMA VE GÜVENLİK GÖREVLİSİ"
                      onChange={(e) =>
                        void handleRefreshPreviewWithMeta({
                          ...officialDocMeta,
                          unitSubtitle: e.target.value,
                        })
                      }
                      className="w-full h-8 px-2.5 rounded-lg bg-slate-900 border border-slate-700 text-white text-xs outline-none focus:border-indigo-500"
                    />
                  </div>
                </div>

                {/* 3-Column Official Security Signatures: ONAYLAYAN · KONTROL EDEN · HAZIRLAYAN */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1 border-t border-slate-800/90">
                  {/* Column 1 (Left): ONAYLAYAN */}
                  <div className="space-y-1 p-2.5 rounded-xl bg-slate-900/70 border border-slate-800">
                    <div className="grid grid-cols-2 gap-1.5">
                      <div>
                        <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400">
                          Sol İmza Başlığı
                        </label>
                        <input
                          type="text"
                          value={officialDocMeta.approverHeading}
                          placeholder="ONAYLAYAN"
                          onChange={(e) =>
                            void handleRefreshPreviewWithMeta({
                              ...officialDocMeta,
                              approverHeading: e.target.value,
                            })
                          }
                          className="w-full h-8 px-2 rounded-lg bg-slate-950 border border-slate-700 text-white text-xs outline-none focus:border-indigo-500"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400">
                          Tarih (Ops.)
                        </label>
                        <input
                          type="text"
                          value={officialDocMeta.approverDate}
                          placeholder="....../11/2026"
                          onChange={(e) =>
                            void handleRefreshPreviewWithMeta({
                              ...officialDocMeta,
                              approverDate: e.target.value,
                            })
                          }
                          className="w-full h-8 px-2 rounded-lg bg-slate-950 border border-slate-700 text-white text-xs outline-none focus:border-indigo-500"
                        />
                      </div>
                    </div>
                    <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 pt-1">
                      Onaylayan Ad Soyad
                    </label>
                    <input
                      type="text"
                      value={officialDocMeta.approverName}
                      onChange={(e) =>
                        void handleRefreshPreviewWithMeta({
                          ...officialDocMeta,
                          approverName: e.target.value,
                        })
                      }
                      className="w-full h-8 px-2.5 rounded-lg bg-slate-950 border border-slate-700 text-white text-xs outline-none focus:border-indigo-500"
                    />
                    <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 pt-1">
                      Onaylayan Unvan
                    </label>
                    <input
                      type="text"
                      value={officialDocMeta.securityApproverTitle}
                      placeholder="112 Acil Çağrı Merkezi Müdürü"
                      onChange={(e) =>
                        void handleRefreshPreviewWithMeta({
                          ...officialDocMeta,
                          securityApproverTitle: e.target.value,
                        })
                      }
                      className="w-full h-8 px-2.5 rounded-lg bg-slate-950 border border-slate-700 text-white text-xs outline-none focus:border-indigo-500"
                    />
                  </div>

                  {/* Column 2 (Center): KONTROL EDEN */}
                  <div className="space-y-1 p-2.5 rounded-xl bg-slate-900/70 border border-slate-800">
                    <div className="grid grid-cols-2 gap-1.5">
                      <div>
                        <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400">
                          Orta İmza Başlığı
                        </label>
                        <input
                          type="text"
                          value={officialDocMeta.reviewerHeading}
                          placeholder="KONTROL EDEN"
                          onChange={(e) =>
                            void handleRefreshPreviewWithMeta({
                              ...officialDocMeta,
                              reviewerHeading: e.target.value,
                            })
                          }
                          className="w-full h-8 px-2 rounded-lg bg-slate-950 border border-slate-700 text-white text-xs outline-none focus:border-indigo-500"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400">
                          Tarih (Ops.)
                        </label>
                        <input
                          type="text"
                          value={officialDocMeta.reviewerDate}
                          placeholder="....../11/2026"
                          onChange={(e) =>
                            void handleRefreshPreviewWithMeta({
                              ...officialDocMeta,
                              reviewerDate: e.target.value,
                            })
                          }
                          className="w-full h-8 px-2 rounded-lg bg-slate-950 border border-slate-700 text-white text-xs outline-none focus:border-indigo-500"
                        />
                      </div>
                    </div>
                    <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 pt-1">
                      Kontrol Eden Ad Soyad
                    </label>
                    <input
                      type="text"
                      value={officialDocMeta.reviewerName}
                      placeholder="Ebru TURGUT"
                      onChange={(e) =>
                        void handleRefreshPreviewWithMeta({
                          ...officialDocMeta,
                          reviewerName: e.target.value,
                        })
                      }
                      className="w-full h-8 px-2.5 rounded-lg bg-slate-950 border border-slate-700 text-white text-xs outline-none focus:border-indigo-500"
                    />
                    <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 pt-1">
                      Kontrol Eden Unvan
                    </label>
                    <input
                      type="text"
                      value={officialDocMeta.reviewerTitle}
                      placeholder="Veri Hazırlama ve Kontrol İşletmeni"
                      onChange={(e) =>
                        void handleRefreshPreviewWithMeta({
                          ...officialDocMeta,
                          reviewerTitle: e.target.value,
                        })
                      }
                      className="w-full h-8 px-2.5 rounded-lg bg-slate-950 border border-slate-700 text-white text-xs outline-none focus:border-indigo-500"
                    />
                  </div>

                  {/* Column 3 (Right): HAZIRLAYAN */}
                  <div className="space-y-1 p-2.5 rounded-xl bg-slate-900/70 border border-slate-800">
                    <div className="grid grid-cols-2 gap-1.5">
                      <div>
                        <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400">
                          Sağ İmza Başlığı
                        </label>
                        <input
                          type="text"
                          value={officialDocMeta.preparerHeading}
                          placeholder="HAZIRLAYAN"
                          onChange={(e) =>
                            void handleRefreshPreviewWithMeta({
                              ...officialDocMeta,
                              preparerHeading: e.target.value,
                            })
                          }
                          className="w-full h-8 px-2 rounded-lg bg-slate-950 border border-slate-700 text-white text-xs outline-none focus:border-indigo-500"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400">
                          Tarih (Ops.)
                        </label>
                        <input
                          type="text"
                          value={officialDocMeta.preparerDate}
                          placeholder="....../11/2026"
                          onChange={(e) =>
                            void handleRefreshPreviewWithMeta({
                              ...officialDocMeta,
                              preparerDate: e.target.value,
                            })
                          }
                          className="w-full h-8 px-2 rounded-lg bg-slate-950 border border-slate-700 text-white text-xs outline-none focus:border-indigo-500"
                        />
                      </div>
                    </div>
                    <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 pt-1">
                      Hazırlayan Ad Soyad
                    </label>
                    <input
                      type="text"
                      value={officialDocMeta.securityPreparerName}
                      placeholder="Talha GÖKDAŞ"
                      onChange={(e) =>
                        void handleRefreshPreviewWithMeta({
                          ...officialDocMeta,
                          securityPreparerName: e.target.value,
                        })
                      }
                      className="w-full h-8 px-2.5 rounded-lg bg-slate-950 border border-slate-700 text-white text-xs outline-none focus:border-indigo-500"
                    />
                    <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 pt-1">
                      Hazırlayan Unvan
                    </label>
                    <input
                      type="text"
                      value={officialDocMeta.securityPreparerTitle}
                      placeholder="Koruma ve Güvenlik Görevlisi"
                      onChange={(e) =>
                        void handleRefreshPreviewWithMeta({
                          ...officialDocMeta,
                          securityPreparerTitle: e.target.value,
                        })
                      }
                      className="w-full h-8 px-2.5 rounded-lg bg-slate-950 border border-slate-700 text-white text-xs outline-none focus:border-indigo-500"
                    />
                  </div>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div className="space-y-1">
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    İl / Valilik
                  </label>
                  <input
                    type="text"
                    value={officialDocMeta.provinceName}
                    placeholder={activeUnit?.city || settings.weatherCity || 'KÜTAHYA'}
                    onChange={(e) =>
                      void handleRefreshPreviewWithMeta({
                        ...officialDocMeta,
                        provinceName: e.target.value,
                      })
                    }
                    className="w-full h-8 px-2.5 rounded-lg bg-slate-900 border border-slate-700 text-white text-xs outline-none focus:border-indigo-500"
                  />
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 pt-1">
                    Kurum / Müdürlük Adı
                  </label>
                  <input
                    type="text"
                    value={officialDocMeta.institutionTitle}
                    onChange={(e) =>
                      void handleRefreshPreviewWithMeta({
                        ...officialDocMeta,
                        institutionTitle: e.target.value,
                      })
                    }
                    className="w-full h-8 px-2.5 rounded-lg bg-slate-900 border border-slate-700 text-white text-xs outline-none focus:border-indigo-500"
                  />
                </div>

                <div className="space-y-1">
                  <div className="grid grid-cols-2 gap-1.5">
                    <div>
                      <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        Sol İmza Başlığı
                      </label>
                      <input
                        type="text"
                        value={officialDocMeta.preparerHeading}
                        placeholder="HAZIRLAYAN"
                        onChange={(e) =>
                          void handleRefreshPreviewWithMeta({
                            ...officialDocMeta,
                            preparerHeading: e.target.value,
                          })
                        }
                        className="w-full h-8 px-2 rounded-lg bg-slate-900 border border-slate-700 text-white text-xs outline-none focus:border-indigo-500"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        Tarih (Ops.)
                      </label>
                      <input
                        type="text"
                        value={officialDocMeta.preparerDate}
                        placeholder="..../11/2026"
                        onChange={(e) =>
                          void handleRefreshPreviewWithMeta({
                            ...officialDocMeta,
                            preparerDate: e.target.value,
                          })
                        }
                        className="w-full h-8 px-2 rounded-lg bg-slate-900 border border-slate-700 text-white text-xs outline-none focus:border-indigo-500"
                      />
                    </div>
                  </div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 pt-1">
                    Hazırlayan Ad Soyad
                  </label>
                  <input
                    type="text"
                    value={officialDocMeta.preparerName}
                    onChange={(e) =>
                      void handleRefreshPreviewWithMeta({
                        ...officialDocMeta,
                        preparerName: e.target.value,
                      })
                    }
                    className="w-full h-8 px-2.5 rounded-lg bg-slate-900 border border-slate-700 text-white text-xs outline-none focus:border-indigo-500"
                  />
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 pt-1">
                    Hazırlayan Unvan
                  </label>
                  <input
                    type="text"
                    value={officialDocMeta.preparerTitle}
                    onChange={(e) =>
                      void handleRefreshPreviewWithMeta({
                        ...officialDocMeta,
                        preparerTitle: e.target.value,
                      })
                    }
                    className="w-full h-8 px-2.5 rounded-lg bg-slate-900 border border-slate-700 text-white text-xs outline-none focus:border-indigo-500"
                  />
                </div>

                <div className="space-y-1">
                  <div className="grid grid-cols-2 gap-1.5">
                    <div>
                      <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        Sağ İmza Başlığı
                      </label>
                      <input
                        type="text"
                        value={officialDocMeta.approverHeading}
                        placeholder="ONAYLAYAN"
                        onChange={(e) =>
                          void handleRefreshPreviewWithMeta({
                            ...officialDocMeta,
                            approverHeading: e.target.value,
                          })
                        }
                        className="w-full h-8 px-2 rounded-lg bg-slate-900 border border-slate-700 text-white text-xs outline-none focus:border-indigo-500"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        Tarih (Ops.)
                      </label>
                      <input
                        type="text"
                        value={officialDocMeta.approverDate}
                        placeholder="..../11/2026"
                        onChange={(e) =>
                          void handleRefreshPreviewWithMeta({
                            ...officialDocMeta,
                            approverDate: e.target.value,
                          })
                        }
                        className="w-full h-8 px-2 rounded-lg bg-slate-900 border border-slate-700 text-white text-xs outline-none focus:border-indigo-500"
                      />
                    </div>
                  </div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 pt-1">
                    Onaylayan Ad Soyad
                  </label>
                  <input
                    type="text"
                    value={officialDocMeta.approverName}
                    onChange={(e) =>
                      void handleRefreshPreviewWithMeta({
                        ...officialDocMeta,
                        approverName: e.target.value,
                      })
                    }
                    className="w-full h-8 px-2.5 rounded-lg bg-slate-900 border border-slate-700 text-white text-xs outline-none focus:border-indigo-500"
                  />
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 pt-1">
                    Onaylayan Unvan (Satır için Enter)
                  </label>
                  <textarea
                    rows={2}
                    value={officialDocMeta.approverTitle}
                    onChange={(e) =>
                      void handleRefreshPreviewWithMeta({
                        ...officialDocMeta,
                        approverTitle: e.target.value,
                      })
                    }
                    className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-white text-xs outline-none focus:border-indigo-500 resize-none"
                  />
                </div>
              </div>
            )}
          </div>
        )}

        <div className="flex-1 min-h-0 overflow-auto bg-slate-950/80 p-2 sm:p-3 flex items-center justify-center">
          <img
            src={previewPng.dataUrl}
            alt={previewPng.fileName}
            className="max-w-full max-h-full w-auto h-auto object-contain rounded-lg border border-slate-700 bg-white shadow-xl select-auto"
          />
        </div>

        <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center justify-end gap-1.5 sm:gap-2 px-3 sm:px-4 py-2.5 border-t border-slate-800 bg-slate-900 flex-shrink-0">
          <button
            type="button"
            onClick={() =>
              handlePrintPreviewCanvas(previewPng.dataUrl, previewPng.fileName)
            }
            className="h-9 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer whitespace-nowrap"
          >
            <Printer className="w-4 h-4 shrink-0" />
            <span>Yazdır (A4)</span>
          </button>

          <button
            type="button"
            disabled={exportBusyAction !== null}
            onClick={() =>
              void handleExportTablePdf('download', {
                canvas: previewPng.canvas,
              })
            }
            className={`h-9 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer disabled:opacity-60 whitespace-nowrap ${
              pdfDownloadDone
                ? 'bg-emerald-600 text-white'
                : 'bg-indigo-600 hover:bg-indigo-500 text-white'
            }`}
          >
            {exportBusyAction === 'pdf' ? (
              <Loader2 className="w-4 h-4 animate-spin shrink-0" />
            ) : pdfDownloadDone ? (
              <Check className="w-4 h-4 shrink-0" />
            ) : (
              <FileText className="w-4 h-4 shrink-0" />
            )}
            <span>
              {exportBusyAction === 'pdf'
                ? 'Hazırlanıyor...'
                : pdfDownloadDone
                ? 'PDF İndirildi'
                : 'PDF İndir (A4)'}
            </span>
          </button>

          <button
            type="button"
            disabled={exportBusyAction !== null}
            onClick={() =>
              void handleExportTablePng('download', {
                canvas: previewPng.canvas,
                fileName: previewPng.fileName,
                dataUrl: previewPng.dataUrl,
              })
            }
            className={`h-9 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer disabled:opacity-60 whitespace-nowrap ${
              downloadDone
                ? 'bg-emerald-600 text-white'
                : 'bg-slate-800 hover:bg-slate-700 border border-slate-700 text-white'
            }`}
          >
            {exportBusyAction === 'png' ? (
              <Loader2 className="w-4 h-4 animate-spin shrink-0" />
            ) : downloadDone ? (
              <Check className="w-4 h-4 shrink-0" />
            ) : (
              <Download className="w-4 h-4 shrink-0" />
            )}
            <span>
              {exportBusyAction === 'png'
                ? 'Hazırlanıyor...'
                : downloadDone
                ? 'İndirildi'
                : 'PNG İndir'}
            </span>
          </button>

          <button
            type="button"
            disabled={exportBusyAction !== null}
            onClick={() =>
              void handleExportTablePng('share', {
                canvas: previewPng.canvas,
                fileName: previewPng.fileName,
                dataUrl: previewPng.dataUrl,
              })
            }
            className={`h-9 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer disabled:opacity-60 whitespace-nowrap ${
              shareDone
                ? 'bg-emerald-600 text-white'
                : 'bg-rose-600 hover:bg-rose-500 text-white'
            }`}
          >
            {exportBusyAction === 'share' ? (
              <Loader2 className="w-4 h-4 animate-spin shrink-0" />
            ) : shareDone ? (
              <Check className="w-4 h-4 shrink-0" />
            ) : (
              <Share2 className="w-4 h-4 shrink-0" />
            )}
            <span>
              {exportBusyAction === 'share'
                ? 'Hazırlanıyor...'
                : shareDone
                ? 'Hazır'
                : 'Paylaş'}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};
