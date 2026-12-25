import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, Download, FileText, Plus, Printer, Share2, Trash2, ZoomIn, ZoomOut } from 'lucide-react';
import type { AppSettings, InstitutionUnitDoc } from '../../types';
import {
  computeDefaultSignatureDate,
  getDefaultOfficialFooterNotes,
  getDefaultSecurityFooterNotes,
  getDefaultTechnicalFooterNotes,
  type OfficialFooterNoteItem,
} from '../../utils/rosterCanvasExport';
import { Btn, Card, Field, IconBtn, LinkBtn, Note, Row, Segmented, Select, Sheet, TextArea, TextInput } from '../admin/ui';
import { monthTitle } from '../admin/tr';
import { identityNumberHint, useOwnIdentityNumber } from '../privacy/OwnIdentityNumber';
import { nameWithoutNumber } from '../../utils/identityNumber';
import { buildPersonLockKey } from '../../utils/rosterIdentity';
import { FOOTER_BG_PRESETS, type OfficialDocSignaturePrefs, type RosterRow } from './rosterMeta';

/**
 * Resmi nöbet çizelgesinin çıktı penceresi: kâğıdın önizlemesi, kâğıttaki yazılar, yazdırma ve indirme.
 * Kâğıdın kendisi rosterCanvasExport içinde çizilir; buradan yalnız yazıları değişir.
 */

type Preview = { dataUrl: string; fileName: string; canvas: HTMLCanvasElement };
type Template = 'standard' | 'security' | 'technical';
type EditorTab = 'header' | 'footer' | 'personnel';

export interface RosterExportPreviewModalProps {
  isLight: boolean;
  year: number;
  month: number;
  previewPng: Preview | null;
  setPreviewPng: React.Dispatch<React.SetStateAction<Preview | null>>;
  activeExportTemplate: Template;
  unitExportFormatLabel: string;
  isTemplateLockedByUnit?: boolean;
  isAdminBureauMode: boolean;
  activeUnit: InstitutionUnitDoc | null;
  settings: AppSettings;
  officialDocMeta: OfficialDocSignaturePrefs;
  showOfficialMetaEditor: boolean;
  setShowOfficialMetaEditor: React.Dispatch<React.SetStateAction<boolean>>;
  officialEditorTab: EditorTab;
  setOfficialEditorTab: React.Dispatch<React.SetStateAction<EditorTab>>;
  rows: RosterRow[];
  pdfDownloadDone: boolean;
  downloadDone: boolean;
  shareDone: boolean;
  exportBusyAction?: null | 'pdf' | 'png' | 'share';
  /** Güvenlik çıktısına basılan numaralar: { kişi anahtarı: numara } */
  identityNumbers: Record<string, string>;
  onIdentityNumbersChanged: () => Promise<void>;
  handleRefreshPreviewWithMeta: (nextMeta: OfficialDocSignaturePrefs) => Promise<void>;
  handlePrintPreviewCanvas: (dataUrl: string, docTitle: string) => void;
  handleExportTablePdf: (mode: 'download' | 'share', existing?: { canvas: HTMLCanvasElement }) => Promise<void>;
  handleExportTablePng: (
    mode: 'download' | 'share',
    existing?: { canvas: HTMLCanvasElement; fileName: string; dataUrl?: string }
  ) => Promise<void>;
}

/** Kâğıttaki tek satırlık yazılar */
type TextKey = {
  [K in keyof OfficialDocSignaturePrefs]: OfficialDocSignaturePrefs[K] extends string ? K : never;
}[Exclude<keyof OfficialDocSignaturePrefs, 'templateVariant'>];

interface PaperField {
  key: TextKey;
  label: string;
  placeholder?: string;
  hint?: string;
  lines?: number;
}
interface FieldGroup {
  title: string;
  fields: PaperField[];
}

const name = (key: TextKey): PaperField => ({ key, label: 'Ad soyad', placeholder: 'Ad Soyad' });

/** Her biçimin kâğıtta bulunan yazıları; imzalar soldan sağa kâğıttaki sırayla */
const PAPER_FIELDS: Record<Template, FieldGroup[]> = {
  standard: [
    { title: 'Başlık', fields: [{ key: 'provinceName', label: 'İl' }, { key: 'institutionTitle', label: 'Kurumun adı' }] },
    {
      title: 'Soldaki imza',
      fields: [
        { key: 'preparerHeading', label: 'İmza başlığı', placeholder: 'HAZIRLAYAN' },
        { key: 'preparerDate', label: 'Tarih (isteğe bağlı)' },
        name('preparerName'),
        { key: 'preparerTitle', label: 'Unvan' },
      ],
    },
    {
      title: 'Sağdaki imza',
      fields: [
        { key: 'approverHeading', label: 'İmza başlığı', placeholder: 'ONAYLAYAN' },
        { key: 'approverDate', label: 'Tarih (isteğe bağlı)' },
        name('approverName'),
        { key: 'approverTitle', label: 'Unvan', hint: 'Kâğıtta alt satıra geçmek için Enter’a bas.', lines: 2 },
      ],
    },
  ],
  technical: [
    {
      title: 'Başlık',
      fields: [
        { key: 'provinceName', label: 'İl' },
        { key: 'institutionTitle', label: 'Kurumun adı' },
        { key: 'technicalMesaiHours', label: 'Mesai saati kutusu (M)', placeholder: '08:30-17:30' },
      ],
    },
    {
      title: 'Hazırlayan',
      fields: [name('technicalPreparerName'), { key: 'technicalPreparerTitle', label: 'Unvan', placeholder: 'Tekniker' }],
    },
    {
      title: 'Kontrol eden',
      fields: [name('technicalReviewerName'), { key: 'technicalReviewerTitle', label: 'Unvan', placeholder: 'Mühendis' }],
    },
    {
      title: 'Onaylayan',
      fields: [
        name('approverName'),
        { key: 'approverDate', label: 'Onay tarihi' },
        { key: 'technicalApproverTitle', label: 'Unvan', placeholder: '112 AÇM Müdürü' },
      ],
    },
  ],
  security: [
    {
      title: 'Başlık',
      fields: [
        { key: 'provinceName', label: 'İl' },
        { key: 'institutionTitle', label: 'Kurumun adı' },
        { key: 'unitSubtitle', label: 'Birim alt başlığı', placeholder: 'KORUMA VE GÜVENLİK GÖREVLİSİ' },
      ],
    },
    {
      title: 'Soldaki imza',
      fields: [
        { key: 'approverHeading', label: 'İmza başlığı', placeholder: 'ONAYLAYAN' },
        { key: 'approverDate', label: 'Tarih (isteğe bağlı)' },
        name('approverName'),
        { key: 'securityApproverTitle', label: 'Unvan', placeholder: '112 Acil Çağrı Merkezi Müdürü' },
      ],
    },
    {
      title: 'Ortadaki imza',
      fields: [
        { key: 'reviewerHeading', label: 'İmza başlığı', placeholder: 'KONTROL EDEN' },
        { key: 'reviewerDate', label: 'Tarih (isteğe bağlı)' },
        name('reviewerName'),
        { key: 'reviewerTitle', label: 'Unvan', placeholder: 'Veri Hazırlama ve Kontrol İşletmeni' },
      ],
    },
    {
      title: 'Sağdaki imza',
      fields: [
        { key: 'preparerHeading', label: 'İmza başlığı', placeholder: 'HAZIRLAYAN' },
        { key: 'preparerDate', label: 'Tarih (isteğe bağlı)' },
        name('securityPreparerName'),
        { key: 'securityPreparerTitle', label: 'Unvan', placeholder: 'Koruma ve Güvenlik Görevlisi' },
      ],
    },
  ],
};

const MAX_NOTES = 14;

/** Kâğıt; dokununca büyür, büyükken kaydırılarak okunur. */
const PaperPreview: React.FC<{ preview: Preview; title: string }> = ({ preview, title }) => {
  const [large, setLarge] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  // Büyütünce dokunulan yer ekranda kalsın
  const point = useRef({ x: 0, y: 0 });
  useEffect(() => {
    const el = box.current;
    if (!el || !large) return;
    el.scrollLeft = point.current.x * el.scrollWidth - el.clientWidth / 2;
    el.scrollTop = point.current.y * el.scrollHeight - el.clientHeight / 2;
  }, [large]);
  return (
    <div className="relative min-w-0">
      <div ref={box} className={`rounded-xl border border-ya-line bg-white ${large ? 'overflow-auto max-h-[62dvh]' : 'overflow-hidden'}`}>
        <img
          src={preview.dataUrl}
          alt={title}
          draggable={false}
          onClick={(e) => {
            const at = e.currentTarget.getBoundingClientRect();
            point.current = { x: (e.clientX - at.left) / at.width, y: (e.clientY - at.top) / at.height };
            setLarge((v) => !v);
          }}
          className={`block h-auto max-w-none ${large ? 'w-[260%] lg:w-[190%] cursor-zoom-out' : 'w-full cursor-zoom-in'}`}
        />
      </div>
      <IconBtn
        label={large ? 'Kâğıdı sığdır' : 'Kâğıdı büyüt'}
        aria-pressed={large}
        onClick={() => {
          point.current = { x: 0, y: 0 };
          setLarge((v) => !v);
        }}
        className="absolute right-2 bottom-2 border border-ya-line bg-ya-card shadow-md"
      >
        {large ? <ZoomOut className="w-[21px] h-[21px]" aria-hidden="true" /> : <ZoomIn className="w-[21px] h-[21px]" aria-hidden="true" />}
      </IconBtn>
    </div>
  );
};

/** Açılıp kapanan bölüm: kapalıyken yalnız adı ve kısa bilgisi görünür. */
const Section: React.FC<{ title: string; note: string; open: boolean; onToggle: () => void; children: React.ReactNode }> = ({
  title,
  note,
  open,
  onToggle,
  children,
}) => (
  <div className="border-t border-ya-line first:border-t-0">
    <button
      type="button"
      aria-expanded={open}
      onClick={onToggle}
      className="w-full min-h-[58px] px-3.5 lg:px-4 py-2.5 flex items-center gap-3 text-left hover:bg-ya-hover transition cursor-pointer"
    >
      <span className="flex-1 min-w-0 flex flex-col gap-0.5">
        <span className="text-[15px] font-semibold leading-snug">{title}</span>
        <span className="text-[13px] leading-snug text-ya-sub">{note}</span>
      </span>
      <ChevronDown className={`w-[18px] h-[18px] shrink-0 text-ya-sub transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
    </button>
    {open && <div className="px-3.5 lg:px-4 pt-1 pb-4 flex flex-col gap-4">{children}</div>}
  </div>
);

const ExportWindow: React.FC<RosterExportPreviewModalProps & { previewPng: Preview }> = ({
  isLight,
  year,
  month,
  previewPng,
  setPreviewPng,
  activeExportTemplate,
  unitExportFormatLabel,
  isTemplateLockedByUnit = false,
  isAdminBureauMode,
  activeUnit,
  settings,
  officialDocMeta: meta,
  showOfficialMetaEditor,
  setShowOfficialMetaEditor,
  officialEditorTab,
  setOfficialEditorTab,
  rows,
  pdfDownloadDone,
  downloadDone,
  shareDone,
  exportBusyAction = null,
  identityNumbers,
  onIdentityNumbersChanged,
  handleRefreshPreviewWithMeta,
  handlePrintPreviewCanvas,
  handleExportTablePdf,
  handleExportTablePng,
}) => {
  const isSecurity = activeExportTemplate === 'security';
  const isTechnical = activeExportTemplate === 'technical';
  const canEdit = isAdminBureauMode || !activeUnit;
  const change = (part: Partial<OfficialDocSignaturePrefs>) => void handleRefreshPreviewWithMeta({ ...meta, ...part });

  const hoursNote = settings.is24HourSystem
    ? `24 Saat (${settings.shift24Start})`
    : settings.groupCycleMode === 'SECURITY_NWH'
    ? `Hafta İçi A(${settings.nightStart}-${settings.nightEnd}) · HS/Tatil S(${settings.dayStart}-${settings.dayEnd})-A(${settings.nightStart}-${settings.nightEnd})`
    : `S(${settings.dayStart}-${settings.dayEnd}) - A(${settings.nightStart}-${settings.nightEnd})`;
  const notesKey = isTechnical ? 'technicalFooterNotes' : isSecurity ? 'securityFooterNotes' : 'footerNotes';
  const footerNotes: OfficialFooterNoteItem[] =
    meta[notesKey] ??
    (isTechnical
      ? getDefaultTechnicalFooterNotes()
      : isSecurity
      ? getDefaultSecurityFooterNotes(
          meta.securityPreparerName,
          `SABAH giriş ${settings.dayStart} çıkış ${settings.dayEnd} AKŞAM giriş ${settings.nightStart} çıkış ${settings.nightEnd}`
        )
      : getDefaultOfficialFooterNotes(hoursNote));
  const setNotes = (next: OfficialFooterNoteItem[] | null) => change({ [notesKey]: next });
  const setNote = (at: number, part: Partial<OfficialFooterNoteItem>) => setNotes(footerNotes.map((n, i) => (i === at ? { ...n, ...part } : n)));

  const openTab = showOfficialMetaEditor ? officialEditorTab : null;
  const toggle = (tab: EditorTab) => {
    setShowOfficialMetaEditor(openTab !== tab);
    setOfficialEditorTab(tab);
  };

  const people = isSecurity
    ? rows.map((row) => {
        const personName = nameWithoutNumber(row.personName || row.tableNameLabel);
        return { key: row.rowKey, name: personName, entered: Boolean(identityNumbers[buildPersonLockKey(personName)]) };
      })
    : [];
  const enteredCount = people.filter((p) => p.entered).length;
  const identity = useOwnIdentityNumber({
    unitId: isSecurity && previewPng ? activeUnit?.id ?? null : null,
    isLight,
    onChanged: () => void onIdentityNumbersChanged(),
  });

  // Boş bırakılan tarih kâğıda bu örnekteki gibi basılır
  const placeholderOf = (field: PaperField) =>
    field.key === 'provinceName'
      ? activeUnit?.city || settings.weatherCity || 'KÜTAHYA'
      : field.key.endsWith('Date')
      ? computeDefaultSignatureDate(year, month, isSecurity ? '......' : '....')
      : field.placeholder;

  const monthLabel = monthTitle(year, month);
  const busy = exportBusyAction !== null;
  const file = { canvas: previewPng.canvas, fileName: previewPng.fileName, dataUrl: previewPng.dataUrl };
  const icon = (Icon: typeof Printer, done = false) =>
    done ? <Check className="w-[19px] h-[19px] shrink-0" aria-hidden="true" /> : <Icon className="w-[19px] h-[19px] shrink-0" aria-hidden="true" />;

  return (
    <Sheet
      isLight={isLight}
      wide={canEdit ? 'page' : true}
      title="Çizelge çıktısı"
      note={`${monthLabel}, ${unitExportFormatLabel}, A4 yatay`}
      onClose={() => setPreviewPng(null)}
      footer={
        <div className="grid grid-cols-2 sm:flex sm:justify-end gap-2.5">
          <Btn
            kind="solid"
            className="sm:order-last sm:min-w-[132px]"
            disabled={busy}
            icon={icon(Printer)}
            onClick={() => handlePrintPreviewCanvas(previewPng.dataUrl, previewPng.fileName)}
          >
            Yazdır
          </Btn>
          <Btn
            disabled={busy}
            busy={exportBusyAction === 'share'}
            icon={icon(Share2, shareDone)}
            onClick={() => void handleExportTablePng('share', file)}
          >
            Paylaş
          </Btn>
          <Btn
            disabled={busy}
            busy={exportBusyAction === 'pdf'}
            icon={icon(FileText, pdfDownloadDone)}
            onClick={() => void handleExportTablePdf('download', { canvas: previewPng.canvas })}
          >
            {pdfDownloadDone ? 'PDF indirildi' : 'PDF indir'}
          </Btn>
          <Btn
            disabled={busy}
            busy={exportBusyAction === 'png'}
            icon={icon(Download, downloadDone)}
            onClick={() => void handleExportTablePng('download', file)}
          >
            {downloadDone ? 'Resim indirildi' : 'Resim indir'}
          </Btn>
        </div>
      }
    >
      <div className={canEdit ? 'grid gap-4 lg:grid-cols-[minmax(0,1fr)_380px] lg:gap-5' : ''}>
        <div className={canEdit ? 'min-w-0 lg:sticky lg:top-0 lg:self-start' : ''}>
          <PaperPreview preview={previewPng} title={`${monthLabel} nöbet çizelgesi`} />
        </div>
        {!canEdit && isSecurity && identity.status !== 'other-unit' && (
          <div className="mt-4 flex flex-col gap-2.5">
            <Card>
              <Row title="Kendi T.C. kimlik numaran" note={identityNumberHint(identity)} onClick={identity.open} />
            </Card>
            <Note>Kâğıda yalnız kendi numaran basılır. Bütün personelin numarası, çizelge yetkisi olan yöneticinin aldığı çıktıda görünür.</Note>
          </div>
        )}
        {canEdit && (
          <div className="min-w-0 flex flex-col gap-4">
            {!isTemplateLockedByUnit && (
              <Segmented
                label="Kâğıdın biçimi"
                value={activeExportTemplate}
                options={[
                  { id: 'standard', label: 'Standart 112' },
                  { id: 'technical', label: 'Teknik ekip' },
                  { id: 'security', label: 'Güvenlik' },
                ]}
                onChange={(templateVariant) => change({ templateVariant })}
              />
            )}
            <section className="flex flex-col gap-2.5">
              <h3 className="text-base font-bold leading-snug">Kâğıttaki yazılar</h3>
              <Card>
                <Section
                  title="Tablo altı açıklamalar"
                  note={footerNotes.length ? `${footerNotes.length} satır` : 'Açıklama yok'}
                  open={openTab === 'footer'}
                  onToggle={() => toggle('footer')}
                >
                  {footerNotes.map((item, i) => {
                    const color = FOOTER_BG_PRESETS.find((p) => p.value === (item.bg || ''));
                    return (
                      <div key={`footer-note-${i}`} role="group" aria-label={`${i + 1}. açıklama`} className="flex flex-col gap-2">
                        <div className="flex items-center gap-2">
                          <span
                            aria-hidden="true"
                            className="w-6 h-6 shrink-0 rounded-md border border-ya-fieldline"
                            style={{ background: color?.swatch || item.bg || 'transparent' }}
                          />
                          <span className="flex-1 min-w-0">
                            <Select aria-label={`${i + 1}. açıklamanın rengi`} value={item.bg || ''} onChange={(e) => setNote(i, { bg: e.target.value || null })}>
                              {FOOTER_BG_PRESETS.map((p) => (
                                <option key={p.label} value={p.value}>
                                  {p.label}
                                </option>
                              ))}
                            </Select>
                          </span>
                          <IconBtn label={`${i + 1}. açıklamayı sil`} className="text-ya-red" onClick={() => setNotes(footerNotes.filter((_, x) => x !== i))}>
                            <Trash2 className="w-5 h-5" aria-hidden="true" />
                          </IconBtn>
                        </div>
                        <TextArea
                          rows={2}
                          aria-label={`${i + 1}. açıklamanın yazısı`}
                          placeholder="Tablonun altında görünecek açıklama"
                          value={item.text}
                          onChange={(e) => setNote(i, { text: e.target.value })}
                        />
                      </div>
                    );
                  })}
                  <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
                    <Btn
                      icon={<Plus className="w-[18px] h-[18px]" aria-hidden="true" />}
                      disabled={footerNotes.length >= MAX_NOTES}
                      onClick={() => setNotes([...footerNotes, { bg: null, text: '' }])}
                    >
                      Satır ekle
                    </Btn>
                    <LinkBtn disabled={meta[notesKey] === null} onClick={() => setNotes(null)}>
                      Hazır açıklamalara dön
                    </LinkBtn>
                  </div>
                </Section>

                <Section title="Başlık ve imzalar" note="Kurumun adı, imza atacak kişiler" open={openTab === 'header'} onToggle={() => toggle('header')}>
                  {PAPER_FIELDS[activeExportTemplate].map((group) => (
                    <fieldset key={group.title} className="min-w-0 flex flex-col gap-3">
                      <legend className="mb-2.5 text-[15px] font-bold leading-snug">{group.title}</legend>
                      {group.fields.map((field) => (
                        <Field key={field.key} label={<span className="font-medium">{field.label}</span>} hint={field.hint}>
                          {field.lines ? (
                            <TextArea rows={field.lines} value={meta[field.key]} onChange={(e) => change({ [field.key]: e.target.value })} />
                          ) : (
                            <TextInput value={meta[field.key]} placeholder={placeholderOf(field)} onChange={(e) => change({ [field.key]: e.target.value })} />
                          )}
                        </Field>
                      ))}
                    </fieldset>
                  ))}
                </Section>

                {isSecurity && activeUnit && (
                  <Section
                    title="T.C. kimlik numaraları"
                    note={`${people.length} kişiden ${enteredCount} kişi girdi`}
                    open={openTab === 'personnel'}
                    onToggle={() => toggle('personnel')}
                  >
                    <Note>
                      Numarayı herkes kendisi girer: Ayarlar, Gizlilik ve KVKK sayfası. Girenlerin numarası kâğıtta adının altında çıkar, girmeyenlerin yeri boş kalır.
                    </Note>
                    <ul className="flex flex-col">
                      {people.map((p) => (
                        <li key={p.key} className="min-h-11 py-2 flex items-center justify-between gap-3 border-b border-ya-line last:border-0 text-[15px]">
                          <span className="min-w-0 break-words">{p.name}</span>
                          <span className={`shrink-0 text-sm ${p.entered ? 'font-semibold text-ya-green' : 'text-ya-sub'}`}>{p.entered ? 'Girdi' : 'Girmedi'}</span>
                        </li>
                      ))}
                    </ul>
                    {(identity.status === 'empty' || identity.status === 'saved') && (
                      <LinkBtn onClick={identity.open}>{identity.status === 'saved' ? 'Kendi numaranı gör ya da sil' : 'Kendi numaranı gir'}</LinkBtn>
                    )}
                  </Section>
                )}
              </Card>
              <Note>{activeUnit ? `Değişikliklerin ${activeUnit.name} için kendiliğinden kaydedilir.` : 'Değişikliklerin kendiliğinden kaydedilir.'}</Note>
            </section>
          </div>
        )}
      </div>
      {identity.sheet}
    </Sheet>
  );
};

/** Personelde çizelge alt menünün gerisinde bir katmandadır; pencere düğmeleri örtülmesin diye sayfanın en üstünde açılır. */
export const RosterExportPreviewModal: React.FC<RosterExportPreviewModalProps> = ({ previewPng, ...rest }) =>
  previewPng ? createPortal(<ExportWindow previewPng={previewPng} {...rest} />, document.body) : null;
