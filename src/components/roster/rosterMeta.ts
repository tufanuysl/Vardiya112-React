import { OfficialFooterNoteItem } from '../../utils/rosterCanvasExport';

export const MONTH_NAMES_TR = [
  'Ocak',
  'Şubat',
  'Mart',
  'Nisan',
  'Mayıs',
  'Haziran',
  'Temmuz',
  'Ağustos',
  'Eylül',
  'Ekim',
  'Kasım',
  'Aralık',
];

export const WEEKDAY_UPPER_TR = [
  'PAZAR',
  'PAZARTESİ',
  'SALI',
  'ÇARŞAMBA',
  'PERŞEMBE',
  'CUMA',
  'CUMARTESİ',
];

export type ZoomLevel = 'overview' | 'compact' | 'normal' | 'large';
export type RosterMode = 'personnel' | 'groups';
export type EntryRoleMode = 'user' | 'admin';
export type TableThemeMode = 'classic' | 'modern' | 'dark' | 'contrast';

export interface TableVisualPrefs {
  tableTheme: TableThemeMode;
  highlightWeekends: boolean;
  zebraGroups: boolean;
  colorizeShiftCodes: boolean;
  highlightToday: boolean;
  boldGroupDividers: boolean;
  showLegend: boolean;
  showTotalsColumn: boolean;
  rowDensity: 'compact' | 'normal' | 'comfortable';
  fontScale: 'sm' | 'md' | 'lg';
  customTitle: string;
}

export const TABLE_PREFS_UNIT_PREFIX = 'vardiya112_roster_table_prefs_v2_';
export const CELL_HIGHLIGHTS_STORAGE_KEY = 'vardiya112_roster_cell_highlights_v1';
export const OFFICIAL_DOC_META_STORAGE_KEY = 'vardiya112_official_doc_meta_v1';
export const OFFICIAL_DOC_META_UNIT_PREFIX = 'vardiya112_official_doc_meta_v2_';

export interface OfficialDocSignaturePrefs {
  templateVariant: 'auto' | 'standard' | 'security' | 'technical';
  provinceName: string;
  institutionTitle: string;
  unitSubtitle: string;
  preparerHeading: string;
  preparerDate: string;
  preparerName: string;
  preparerTitle: string;
  securityPreparerName: string;
  securityPreparerTitle: string;
  technicalPreparerName: string;
  technicalPreparerTitle: string;
  reviewerHeading: string;
  reviewerDate: string;
  reviewerName: string;
  reviewerTitle: string;
  technicalReviewerName: string;
  technicalReviewerTitle: string;
  approverHeading: string;
  approverDate: string;
  approverName: string;
  approverTitle: string;
  securityApproverTitle: string;
  technicalApproverTitle: string;
  technicalMesaiHours: string;
  footerNotes: OfficialFooterNoteItem[] | null;
  securityFooterNotes: OfficialFooterNoteItem[] | null;
  technicalFooterNotes: OfficialFooterNoteItem[] | null;
  personnelIds: Record<string, string>;
  customRowOrder: string[];
}

export const DEFAULT_OFFICIAL_DOC_META: OfficialDocSignaturePrefs = {
  templateVariant: 'auto',
  provinceName: '',
  institutionTitle: '112 ACİL ÇAĞRI MERKEZİ MÜDÜRLÜĞÜ',
  unitSubtitle: 'KORUMA VE GÜVENLİK GÖREVLİSİ',
  preparerHeading: 'HAZIRLAYAN',
  preparerDate: '',
  preparerName: 'Ebru TURGUT',
  preparerTitle: 'VHKİ',
  securityPreparerName: 'Talha GÖKDAŞ',
  securityPreparerTitle: 'Koruma ve Güvenlik Görevlisi',
  technicalPreparerName: 'Samet TAŞ',
  technicalPreparerTitle: 'Tekniker',
  reviewerHeading: 'KONTROL EDEN',
  reviewerDate: '',
  reviewerName: 'Ebru TURGUT',
  reviewerTitle: 'Veri Hazırlama ve Kontrol İşletmeni',
  technicalReviewerName: 'Özgür CEYRAN',
  technicalReviewerTitle: 'Mühendis',
  approverHeading: 'ONAYLAYAN',
  approverDate: '',
  approverName: 'Tamer YİĞİT',
  approverTitle: 'İl 112 Acil Çağrı ve\nKoordinasyon Müdürü',
  securityApproverTitle: '112 Acil Çağrı Merkezi Müdürü',
  technicalApproverTitle: '112 AÇM Müdürü',
  technicalMesaiHours: '08:30-17:30',
  footerNotes: null,
  securityFooterNotes: null,
  technicalFooterNotes: null,
  personnelIds: {
    'ahmet peynirci': '28184163014',
    'fatma akturk': '48943471112',
    'talha gokdas': '37228863278',
    'mustafa kaynak': '23891313370',
  },
  customRowOrder: [],
};

export const FOOTER_BG_PRESETS: Array<{ value: string; label: string; swatch: string }> = [
  { value: '', label: 'Düz Satır (*)', swatch: 'transparent' },
  { value: '#FFC000', label: 'Sarı (Yedek)', swatch: '#FFC000' },
  { value: 'RT', label: 'RT (Resmi Tatil)', swatch: '#C00000' },
  { value: '#00B0F0', label: 'Mavi (Y.İzin)', swatch: '#00B0F0' },
  { value: '#F4B400', label: 'Turuncu (İcap)', swatch: '#F4B400' },
  { value: '#FF0000', label: 'Kırmızı', swatch: '#FF0000' },
  { value: '#4472C4', label: 'Lacivert', swatch: '#4472C4' },
  { value: '#FED7AA', label: 'Açık Turuncu', swatch: '#FED7AA' },
  { value: '#BBF7D0', label: 'Yeşil', swatch: '#BBF7D0' },
];

export const sanitizeFooterNotesArray = (rawArr: unknown): OfficialFooterNoteItem[] | null => {
  if (!Array.isArray(rawArr)) return null;
  return rawArr.slice(0, 14).map((item) => ({
    bg:
      item &&
      typeof (item as OfficialFooterNoteItem).bg === 'string' &&
      (item as OfficialFooterNoteItem).bg!.trim()
        ? (item as OfficialFooterNoteItem).bg!.trim().slice(0, 20)
        : null,
    text:
      item && typeof (item as OfficialFooterNoteItem).text === 'string'
        ? (item as OfficialFooterNoteItem).text.slice(0, 320)
        : '',
  }));
};

export const sanitizeOfficialDocMeta = (
  raw: Partial<OfficialDocSignaturePrefs> | null | undefined
): OfficialDocSignaturePrefs => {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_OFFICIAL_DOC_META };
  const cleanPersonnelIds: Record<string, string> = {
    ...DEFAULT_OFFICIAL_DOC_META.personnelIds,
  };
  if (raw.personnelIds && typeof raw.personnelIds === 'object') {
    let count = 0;
    for (const [k, v] of Object.entries(raw.personnelIds)) {
      if (count >= 80) break;
      if (typeof k === 'string' && typeof v === 'string') {
        const cleanK = k.trim().slice(0, 80);
        const cleanV = v.trim().slice(0, 32);
        if (cleanK && cleanV) {
          cleanPersonnelIds[cleanK] = cleanV;
          count++;
        }
      }
    }
  }
  const rawVariant = raw.templateVariant;
  const templateVariant: 'auto' | 'standard' | 'security' | 'technical' =
    rawVariant === 'standard' || rawVariant === 'security' || rawVariant === 'technical'
      ? rawVariant
      : 'auto';
  return {
    templateVariant,
    provinceName: typeof raw.provinceName === 'string' ? raw.provinceName.slice(0, 80) : '',
    institutionTitle:
      typeof raw.institutionTitle === 'string'
        ? raw.institutionTitle.slice(0, 140)
        : DEFAULT_OFFICIAL_DOC_META.institutionTitle,
    unitSubtitle:
      typeof raw.unitSubtitle === 'string'
        ? raw.unitSubtitle.slice(0, 120)
        : DEFAULT_OFFICIAL_DOC_META.unitSubtitle,
    preparerHeading:
      typeof raw.preparerHeading === 'string'
        ? raw.preparerHeading.slice(0, 50)
        : DEFAULT_OFFICIAL_DOC_META.preparerHeading,
    preparerDate: typeof raw.preparerDate === 'string' ? raw.preparerDate.slice(0, 30) : '',
    preparerName:
      typeof raw.preparerName === 'string'
        ? raw.preparerName.slice(0, 80)
        : DEFAULT_OFFICIAL_DOC_META.preparerName,
    preparerTitle:
      typeof raw.preparerTitle === 'string'
        ? raw.preparerTitle.slice(0, 140)
        : DEFAULT_OFFICIAL_DOC_META.preparerTitle,
    securityPreparerName:
      typeof raw.securityPreparerName === 'string'
        ? raw.securityPreparerName.slice(0, 80)
        : DEFAULT_OFFICIAL_DOC_META.securityPreparerName,
    securityPreparerTitle:
      typeof raw.securityPreparerTitle === 'string'
        ? raw.securityPreparerTitle.slice(0, 140)
        : DEFAULT_OFFICIAL_DOC_META.securityPreparerTitle,
    technicalPreparerName:
      typeof raw.technicalPreparerName === 'string'
        ? raw.technicalPreparerName.slice(0, 80)
        : DEFAULT_OFFICIAL_DOC_META.technicalPreparerName,
    technicalPreparerTitle:
      typeof raw.technicalPreparerTitle === 'string'
        ? raw.technicalPreparerTitle.slice(0, 140)
        : DEFAULT_OFFICIAL_DOC_META.technicalPreparerTitle,
    reviewerHeading:
      typeof raw.reviewerHeading === 'string'
        ? raw.reviewerHeading.slice(0, 50)
        : DEFAULT_OFFICIAL_DOC_META.reviewerHeading,
    reviewerDate: typeof raw.reviewerDate === 'string' ? raw.reviewerDate.slice(0, 30) : '',
    reviewerName:
      typeof raw.reviewerName === 'string'
        ? raw.reviewerName.slice(0, 80)
        : DEFAULT_OFFICIAL_DOC_META.reviewerName,
    reviewerTitle:
      typeof raw.reviewerTitle === 'string'
        ? raw.reviewerTitle.slice(0, 140)
        : DEFAULT_OFFICIAL_DOC_META.reviewerTitle,
    technicalReviewerName:
      typeof raw.technicalReviewerName === 'string'
        ? raw.technicalReviewerName.slice(0, 80)
        : DEFAULT_OFFICIAL_DOC_META.technicalReviewerName,
    technicalReviewerTitle:
      typeof raw.technicalReviewerTitle === 'string'
        ? raw.technicalReviewerTitle.slice(0, 140)
        : DEFAULT_OFFICIAL_DOC_META.technicalReviewerTitle,
    approverHeading:
      typeof raw.approverHeading === 'string'
        ? raw.approverHeading.slice(0, 50)
        : DEFAULT_OFFICIAL_DOC_META.approverHeading,
    approverDate: typeof raw.approverDate === 'string' ? raw.approverDate.slice(0, 30) : '',
    approverName:
      typeof raw.approverName === 'string'
        ? raw.approverName.slice(0, 80)
        : DEFAULT_OFFICIAL_DOC_META.approverName,
    approverTitle:
      typeof raw.approverTitle === 'string'
        ? raw.approverTitle.slice(0, 140)
        : DEFAULT_OFFICIAL_DOC_META.approverTitle,
    securityApproverTitle:
      typeof raw.securityApproverTitle === 'string'
        ? raw.securityApproverTitle.slice(0, 140)
        : DEFAULT_OFFICIAL_DOC_META.securityApproverTitle,
    technicalApproverTitle:
      typeof raw.technicalApproverTitle === 'string'
        ? raw.technicalApproverTitle.slice(0, 140)
        : DEFAULT_OFFICIAL_DOC_META.technicalApproverTitle,
    technicalMesaiHours:
      typeof raw.technicalMesaiHours === 'string'
        ? raw.technicalMesaiHours.slice(0, 40)
        : DEFAULT_OFFICIAL_DOC_META.technicalMesaiHours,
    footerNotes: sanitizeFooterNotesArray(raw.footerNotes),
    securityFooterNotes: sanitizeFooterNotesArray(raw.securityFooterNotes),
    technicalFooterNotes: sanitizeFooterNotesArray(raw.technicalFooterNotes),
    personnelIds: cleanPersonnelIds,
    customRowOrder: Array.isArray(raw.customRowOrder)
      ? Array.from(
          new Set(
            raw.customRowOrder
              .filter((item): item is string => typeof item === 'string')
              .map((item) => item.trim().slice(0, 40))
              .filter(Boolean)
          )
        ).slice(0, 120)
      : [],
  };
};

export const loadOfficialDocMeta = (unitId?: string | null): OfficialDocSignaturePrefs => {
  try {
    const scopedKey = `${OFFICIAL_DOC_META_UNIT_PREFIX}${unitId || 'local'}`;
    const scopedRaw = window.localStorage.getItem(scopedKey);
    if (scopedRaw) {
      return sanitizeOfficialDocMeta(JSON.parse(scopedRaw) as Partial<OfficialDocSignaturePrefs>);
    }
    const legacyRaw = window.localStorage.getItem(OFFICIAL_DOC_META_STORAGE_KEY);
    if (legacyRaw) {
      return sanitizeOfficialDocMeta(JSON.parse(legacyRaw) as Partial<OfficialDocSignaturePrefs>);
    }
    return { ...DEFAULT_OFFICIAL_DOC_META };
  } catch {
    return { ...DEFAULT_OFFICIAL_DOC_META };
  }
};

export const DEFAULT_TABLE_PREFS: TableVisualPrefs = {
  tableTheme: 'classic',
  highlightWeekends: false,
  zebraGroups: false,
  colorizeShiftCodes: false,
  highlightToday: true,
  boldGroupDividers: true,
  showLegend: true,
  showTotalsColumn: false,
  rowDensity: 'normal',
  fontScale: 'md',
  customTitle: '',
};

export const CELL_HIGHLIGHT_SWATCHES: Array<{ id: string; label: string; hex: string }> = [
  { id: 'none', label: 'Renk Yok', hex: '' },
  { id: 'yellow', label: 'Sarı', hex: '#fef9c3' },
  { id: 'blue', label: 'Mavi', hex: '#dbeafe' },
  { id: 'green', label: 'Yeşil', hex: '#dcfce7' },
  { id: 'pink', label: 'Pembe', hex: '#fce7f3' },
  { id: 'purple', label: 'Lila', hex: '#f3e8ff' },
  { id: 'orange', label: 'Turuncu', hex: '#ffedd5' },
];

export const loadTableVisualPrefs = (unitId?: string | null): TableVisualPrefs => {
  try {
    const scopedKey = `${TABLE_PREFS_UNIT_PREFIX}${unitId || 'local'}`;
    const raw = window.localStorage.getItem(scopedKey);
    if (!raw) return { ...DEFAULT_TABLE_PREFS };
    const parsed = JSON.parse(raw) as Partial<TableVisualPrefs>;
    return { ...DEFAULT_TABLE_PREFS, ...parsed };
  } catch {
    return { ...DEFAULT_TABLE_PREFS };
  }
};

export const loadCellHighlights = (): Record<string, string> => {
  try {
    const raw = window.localStorage.getItem(CELL_HIGHLIGHTS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, string>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
};

export interface RosterRow {
  rowKey: string;
  siraNo: number;
  groupIdx: number;
  memberIdx: number;
  groupMemberCount: number;
  groupTag: string;
  personName: string;
  displayLabel: string; // Official export label: "(Grup-1) BALI ÇELİKTEN"
  tableNameLabel: string; // Clean in-app table label without repeated group prefix: "BALI ÇELİKTEN"
  roleColor: 'leader' | 'deputy' | 'member';
  isFirstInGroup: boolean;
  groupRowSpan: number;
  isLastInGroup: boolean;
  isCurrentUser: boolean;
}

export interface CellState {
  code: string; // 'S' | 'A' | '24' | 'RT' | 'İZİNLİ' | ''
  variant: 'normal' | 'swap-in' | 'swap-out' | 'leave' | 'note' | 'cleared' | 'extra' | 'shift24';
  detailLabel: string;
  boldText?: boolean;
  isOfficialHoliday?: boolean;
}

export const normalizeTR = (value: string): string =>
  (value || '').trim().toLocaleLowerCase('tr-TR').replace(/\s+/g, ' ');

export const isSamePersonTR = (a: string, b: string): boolean => {
  const na = normalizeTR(a);
  const nb = normalizeTR(b);
  if (!na || !nb) return false;
  if (na === nb) return true;
  const pa = na.split(' ');
  const pb = nb.split(' ');
  if (pa[0] === pb[0] && pa[0].length >= 3 && (pa.length === 1 || pb.length === 1)) {
    return true;
  }
  return false;
};

export const formatGroupTag = (rawName: string | undefined, idx: number): string => {
  const cleaned = (rawName || `${idx + 1}. Grup`).trim();
  const numMatch =
    cleaned.match(/^(\d+)\.\s*Grup$/i) ||
    cleaned.match(/^Grup[\s-]*(\d+)$/i) ||
    cleaned.match(/^(\d+)$/);
  if (numMatch) {
    return `Grup-${numMatch[1]}`;
  }
  return cleaned;
};

export const enumerateDateRangeISO = (startISO: string, endISO?: string): string[] => {
  const s = (startISO || '').trim();
  const e = (endISO || '').trim();
  if (!e || e <= s) return [s];
  const [sy, sm, sd] = s.split('-').map(Number);
  const [ey, em, ed] = e.split('-').map(Number);
  const startDt = new Date(sy, sm - 1, sd);
  const endDt = new Date(ey, em - 1, ed);
  const list: string[] = [];
  const cur = new Date(startDt);
  let safety = 0;
  while (cur <= endDt && safety < 45) {
    const y = cur.getFullYear();
    const m = String(cur.getMonth() + 1).padStart(2, '0');
    const d = String(cur.getDate()).padStart(2, '0');
    list.push(`${y}-${m}-${d}`);
    cur.setDate(cur.getDate() + 1);
    safety++;
  }
  return list.length > 0 ? list : [s];
};
