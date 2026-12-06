import React, {
  useMemo,
  useState,
  useEffect,
  useLayoutEffect,
  useRef,
  useCallback,
} from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import { auth } from '../firebase';
import {
  AppSettings,
  AuthorizedAdminDoc,
  InstitutionUnitDoc,
  NoteItem,
  RefRecord,
  RosterRecordType,
  UnitLeaveRequestDoc,
  UnitRosterNoteDoc,
} from '../types';
import { AdminSection } from './BureauAdminModal';
import {
  querySingleDayForGroup,
  toISODate,
  getActiveReferenceForDate,
  findSwappedPartnerGroupIdx,
  trDateFormatter,
  getShiftDurations,
  countInclusiveDays,
  groupConsecutiveRecords,
  isSecurityNwhMode,
  getSecurityCycleOrder,
  resolveSecurityDaySchedule,
  findSecurityConcurrentLeaveConflict,
  expandDateRangeISO,
  SecurityDayResolution,
  isTechnicalTeamMode,
  getTechnicalShiftQueue,
  getTechnicalShiftGroupCount,
  resolveTechnicalDaySchedule,
  TechnicalDayResolution,
} from '../shiftEngine';
import {
  getTurkishOfficialHolidayName,
  isWeekendOrOfficialHoliday,
} from '../utils/turkishHolidays';
import {
  ArrowLeft,
  ArrowUp,
  ArrowDown,
  ArrowUpDown,
  ArrowLeftRight,
  Calendar,
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  Download,
  Share2,
  Check,
  ZoomIn,
  ZoomOut,
  Users,
  Layers,
  CalendarPlus,
  X,
  Building2,
  ShieldCheck,
  Plus,
  Trash2,
  Lock,
  UserCheck,
  Send,
  Clock,
  Pencil,
  RotateCcw,
  Wrench,
  Save,
  SlidersHorizontal,
  CheckSquare,
  Copy,
  StickyNote,
  FileText,
  Megaphone,
  ChevronUp,
  ChevronDown,
  MoreVertical,
  Printer,
  Eye,
} from 'lucide-react';
import { DocumentViewerModal, PreviewDocumentItem } from './DocumentViewerModal';
import {
  OfficialLeavePetitionPaper,
  OfficialShiftSwapPaper,
  printOfficialPaperElement,
} from './OfficialLeaveSwapForms';
import { ReportPhotoUploadBox } from './ReportPhotoUploadBox';
import { ReportPhotoAttachment } from '../utils/reportPhotoUtils';
import { useShare } from '../hooks/useShare';
import { getThemePreset } from '../themes';
import { AdminLiveStatusPanel } from './AdminLiveStatusPanel';
import {
  renderRosterToCanvasAsync,
  preloadOfficialExportLogos,
  canvasToA4LandscapePdfBlob,
  getDefaultOfficialFooterNotes,
  getDefaultSecurityFooterNotes,
  getDefaultTechnicalFooterNotes,
  OfficialFooterNoteItem,
} from '../utils/rosterCanvasExport';
import { VardiyaGoogleAuthCard } from './VardiyaGoogleAuthCard';
import {
  addUnitRosterNoteRangeToCloud,
  advanceUnitLeaveRequestStageInCloud,
  approveUnitLeaveRequestInCloud,
  deleteUnitRosterNoteFromCloud,
  detectPersonnelGroupChanges,
  getInstitutionMeta,
  isGenericGroupLabel,
  isUserSuperAdmin,
  KUTAHYA_TECHNICAL_DEC2026_LEAVE,
  KUTAHYA_TECHNICAL_DEFAULT_REF,
  KUTAHYA_TECHNICAL_DEFAULT_STAFF,
  rejectOrDeleteUnitLeaveRequestInCloud,
  resolveSlotPersonnelList,
  saveUnitTableMetaToCloud,
  submitUnitLeaveRequestToCloud,
  subscribeToMyAdminDoc,
  subscribeToUnitTableMeta,
  updateUnitRosterStructureInCloud,
} from '../services/institutionUnitService';
import { triggerHaptic } from '../utils/nativeBridge';
import {
  canUserSignCurrentStage,
  getRequestStageMeta,
  isLeaveRequestPendingStatus,
} from '../utils/approvalWorkflow';

interface ShiftRosterTableModalProps {
  settings: AppSettings;
  refHistory: RefRecord[];
  notes: NoteItem[];
  localNotes?: NoteItem[];
  activeUnitCloudNotes?: UnitRosterNoteDoc[];
  activeUnitLeaveRequests?: UnitLeaveRequestDoc[];
  onSaveLocalNotes?: (newLocalNotes: NoteItem[]) => void;
  onUpdateSettings?: (newSettings: AppSettings) => void;
  onSaveReference?: (nextRef: RefRecord, nextSettings?: AppSettings) => Promise<void> | void;
  onTriggerToast?: (title: string, message: string) => void;
  activeProfileName?: string;
  calendarYear: number;
  calendarMonth: number; // 1-12
  onMonthChange: (year: number, month: number) => void;
  onOpenNoteForDate: (isoDate: string) => void;
  allUnits?: InstitutionUnitDoc[];
  activeUnit?: InstitutionUnitDoc | null;
  isAdminBureauMode?: boolean;
  embeddedAsAdminHome?: boolean;
  desktopWorkspaceMode?: boolean;
  externalShowLivePanel?: boolean;
  embeddedInViewport?: boolean;
  isVisible?: boolean;
  showAdminWelcome?: boolean;
  onDismissAdminWelcome?: () => void;
  adminDisplayName?: string;
  dutyQueryDate?: string;
  dutyQueryTime?: string;
  pendingLeaveRequestsCount?: number;
  activeAnnouncementsCount?: number;
  onInspectPersonCalendar?: (personName: string, groupIdx: number) => void;
  onSelectUnit?: (unit: InstitutionUnitDoc | null) => void;
  onOpenBureauModal?: (section?: AdminSection) => void;
  onOpenAnnouncementModal?: () => void;
  onOpenSettings?: () => void;
  onClose: () => void;
}

const MONTH_NAMES_TR = [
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

const WEEKDAY_UPPER_TR = [
  'PAZAR',
  'PAZARTESİ',
  'SALI',
  'ÇARŞAMBA',
  'PERŞEMBE',
  'CUMA',
  'CUMARTESİ',
];

type ZoomLevel = 'overview' | 'compact' | 'normal' | 'large';
type RosterMode = 'personnel' | 'groups';
type EntryRoleMode = 'user' | 'admin';
type TableThemeMode = 'classic' | 'modern' | 'dark' | 'contrast';

interface TableVisualPrefs {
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

const TABLE_PREFS_UNIT_PREFIX = 'vardiya112_roster_table_prefs_v2_';
const CELL_HIGHLIGHTS_STORAGE_KEY = 'vardiya112_roster_cell_highlights_v1';
const OFFICIAL_DOC_META_STORAGE_KEY = 'vardiya112_official_doc_meta_v1';
const OFFICIAL_DOC_META_UNIT_PREFIX = 'vardiya112_official_doc_meta_v2_';

interface OfficialDocSignaturePrefs {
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

const DEFAULT_OFFICIAL_DOC_META: OfficialDocSignaturePrefs = {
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

const FOOTER_BG_PRESETS: Array<{ value: string; label: string; swatch: string }> = [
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

const sanitizeFooterNotesArray = (rawArr: unknown): OfficialFooterNoteItem[] | null => {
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

const sanitizeOfficialDocMeta = (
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

const loadOfficialDocMeta = (unitId?: string | null): OfficialDocSignaturePrefs => {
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

const DEFAULT_TABLE_PREFS: TableVisualPrefs = {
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

const CELL_HIGHLIGHT_SWATCHES: Array<{ id: string; label: string; hex: string }> = [
  { id: 'none', label: 'Renk Yok', hex: '' },
  { id: 'yellow', label: 'Sarı', hex: '#fef9c3' },
  { id: 'blue', label: 'Mavi', hex: '#dbeafe' },
  { id: 'green', label: 'Yeşil', hex: '#dcfce7' },
  { id: 'pink', label: 'Pembe', hex: '#fce7f3' },
  { id: 'purple', label: 'Lila', hex: '#f3e8ff' },
  { id: 'orange', label: 'Turuncu', hex: '#ffedd5' },
];

const loadTableVisualPrefs = (unitId?: string | null): TableVisualPrefs => {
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

const loadCellHighlights = (): Record<string, string> => {
  try {
    const raw = window.localStorage.getItem(CELL_HIGHLIGHTS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, string>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
};

interface RosterRow {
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

interface CellState {
  code: string; // 'S' | 'A' | '24' | 'RT' | 'İZİNLİ' | ''
  variant: 'normal' | 'swap-in' | 'swap-out' | 'leave' | 'note' | 'cleared' | 'extra' | 'shift24';
  detailLabel: string;
  boldText?: boolean;
  isOfficialHoliday?: boolean;
}

const normalizeTR = (value: string): string =>
  (value || '').trim().toLocaleLowerCase('tr-TR').replace(/\s+/g, ' ');

const isSamePersonTR = (a: string, b: string): boolean => {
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

const formatGroupTag = (rawName: string | undefined, idx: number): string => {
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

const enumerateDateRangeISO = (startISO: string, endISO?: string): string[] => {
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

export const ShiftRosterTableModal: React.FC<ShiftRosterTableModalProps> = ({
  settings,
  refHistory,
  notes,
  localNotes = [],
  activeUnitCloudNotes = [],
  activeUnitLeaveRequests = [],
  onSaveLocalNotes,
  onUpdateSettings,
  onSaveReference,
  onTriggerToast,
  activeProfileName,
  calendarYear,
  calendarMonth,
  onMonthChange,
  onOpenNoteForDate,
  allUnits = [],
  activeUnit = null,
  isAdminBureauMode = false,
  embeddedAsAdminHome = false,
  desktopWorkspaceMode = false,
  externalShowLivePanel = false,
  embeddedInViewport = false,
  isVisible = true,
  showAdminWelcome = false,
  onDismissAdminWelcome,
  adminDisplayName,
  dutyQueryDate,
  dutyQueryTime,
  pendingLeaveRequestsCount = 0,
  activeAnnouncementsCount = 0,
  onInspectPersonCalendar,
  onSelectUnit,
  onOpenBureauModal,
  onOpenAnnouncementModal,
  onOpenSettings,
  onClose,
}) => {
  const themePreset = getThemePreset(settings.theme);
  const isLight = themePreset.isLight;
  const isSandTheme = settings.theme === 'sand';

  // Open in full-roster 'overview' mode by default so the entire list & month is visible at once
  const [zoom, setZoom] = useState<ZoomLevel>('overview');
  const [rosterMode, setRosterMode] = useState<RosterMode>('personnel');
  const [showAdminLivePanel, setShowAdminLivePanel] = useState<boolean>(true);
  const [shareDone, setShareDone] = useState(false);
  const [downloadDone, setDownloadDone] = useState(false);
  const [pdfDownloadDone, setPdfDownloadDone] = useState(false);
  const [officialDocMeta, setOfficialDocMeta] = useState<OfficialDocSignaturePrefs>(() =>
    loadOfficialDocMeta(activeUnit?.id)
  );
  const [showOfficialMetaEditor, setShowOfficialMetaEditor] = useState(false);
  const [officialEditorTab, setOfficialEditorTab] = useState<'header' | 'footer' | 'personnel'>(
    'footer'
  );
  const [previewPng, setPreviewPng] = useState<{
    dataUrl: string;
    fileName: string;
    canvas: HTMLCanvasElement;
  } | null>(null);
  const [selectedCell, setSelectedCell] = useState<{
    rowKey: string;
    dayIndex: number;
  } | null>(null);

  // Table Visual Customization & Per-Cell Color Highlights (persisted locally per institution)
  const [tablePrefs, setTablePrefs] = useState<TableVisualPrefs>(() =>
    loadTableVisualPrefs(activeUnit?.id)
  );
  const [showCustomizePanel, setShowCustomizePanel] = useState<boolean>(false);
  const [showToolsSheet, setShowToolsSheet] = useState<boolean>(false);
  const [cellHighlights, setCellHighlights] = useState<Record<string, string>>(() =>
    loadCellHighlights()
  );

  // Direct Reference Setting Modal (Güvenlik, Teknik 5 Kişilik & Tüm Vardiya Sistemleri için Referans Ver)
  const isSecurityMode = activeUnit
    ? activeUnit.institutionType === 'GUVENLIK' || activeUnit.groupCycleMode === 'SECURITY_NWH'
    : isSecurityNwhMode(settings);
  const isTechnicalMode = activeUnit
    ? activeUnit.groupCycleMode === 'TECHNICAL_5_2' ||
      (activeUnit.institutionType === 'TEKNIK' && (activeUnit.numGroups || 5) >= 5)
    : isTechnicalTeamMode(settings);
  const canEditReference = Boolean(onSaveReference) && (isAdminBureauMode || !activeUnit);
  const [showReferenceModal, setShowReferenceModal] = useState<boolean>(false);
  const [refDraftGroupIdx, setRefDraftGroupIdx] = useState<number>(0);
  const [refDraftDate, setRefDraftDate] = useState<string>(() => toISODate(new Date()));
  const [refDraftType, setRefDraftType] = useState<'GUNDUZ' | 'AKSAM'>('AKSAM');
  const [refDraftGroupNames, setRefDraftGroupNames] = useState<string[]>([]);
  const [refDraftGroupMembers, setRefDraftGroupMembers] = useState<string[]>([]);
  const [refDraftOrderDirty, setRefDraftOrderDirty] = useState<boolean>(false);
  const [refSaving, setRefSaving] = useState<boolean>(false);
  const [refError, setRefError] = useState<string>('');

  const getDraftSecurityPersonLabel = useCallback(
    (gIdx: number, namesArr: string[], membersArr: string[]) => {
      const slotMembers = resolveSlotPersonnelList(namesArr[gIdx], membersArr[gIdx]);
      const gName = namesArr[gIdx] || `${gIdx + 1}. Grup`;
      if (slotMembers.length === 1) return slotMembers[0];
      if ((isSecurityMode || isTechnicalMode) && slotMembers[0]) return slotMembers[0];
      return gName;
    },
    [isSecurityMode, isTechnicalMode]
  );

  const openReferenceModal = useCallback(
    (prefill?: { groupIdx?: number; date?: string; shiftType?: 'GUNDUZ' | 'AKSAM' }) => {
      const safeNumG = Math.max(1, settings.numGroups || 4);
      const baseRef = refHistory[0];
      const initDate =
        prefill?.date ||
        activeUnit?.refDate ||
        baseRef?.refDate ||
        `${calendarYear}-${String(calendarMonth).padStart(2, '0')}-01`;
      const rawGroupIdx =
        typeof prefill?.groupIdx === 'number'
          ? prefill.groupIdx
          : typeof activeUnit?.refGroupIdx === 'number'
          ? activeUnit.refGroupIdx
          : typeof baseRef?.myGroupIdx === 'number'
          ? baseRef.myGroupIdx
          : 0;
      const initGroupIdx = Math.max(0, Math.min(safeNumG - 1, rawGroupIdx));
      let initType: 'GUNDUZ' | 'AKSAM' =
        prefill?.shiftType ||
        activeUnit?.refType ||
        baseRef?.refType ||
        (isSecurityMode ? 'AKSAM' : 'GUNDUZ');
      if (isSecurityMode && initDate && !isWeekendOrOfficialHoliday(initDate)) {
        initType = 'AKSAM';
      }

      setRefDraftDate(initDate);
      setRefDraftGroupIdx(initGroupIdx);
      setRefDraftType(initType);
      setRefDraftGroupNames(
        Array.from({ length: safeNumG }, (_, i) => settings.groupNames[i] || `${i + 1}. Grup`)
      );
      setRefDraftGroupMembers(
        Array.from({ length: safeNumG }, (_, i) => settings.groupMembers[i] || '')
      );
      setRefDraftOrderDirty(false);
      setRefError('');
      setShowReferenceModal(true);
    },
    [settings, refHistory, activeUnit, calendarYear, calendarMonth, isSecurityMode]
  );

  const handleSwapRefDraftGroups = useCallback((idxA: number, idxB: number) => {
    if (idxA === idxB || idxA < 0 || idxB < 0) return;
    setRefDraftGroupMembers((prevMembers) => {
      if (idxA >= prevMembers.length || idxB >= prevMembers.length) return prevMembers;
      const nextMembers = [...prevMembers];
      [nextMembers[idxA], nextMembers[idxB]] = [nextMembers[idxB], nextMembers[idxA]];
      return nextMembers;
    });
    setRefDraftGroupNames((prevNames) => {
      if (idxA >= prevNames.length || idxB >= prevNames.length) return prevNames;
      const nextNames = [...prevNames];
      [nextNames[idxA], nextNames[idxB]] = [nextNames[idxB], nextNames[idxA]];
      return nextNames;
    });
    setRefDraftGroupIdx((prevIdx) => {
      if (prevIdx === idxA) return idxB;
      if (prevIdx === idxB) return idxA;
      return prevIdx;
    });
    setRefDraftOrderDirty(true);
  }, []);

  const referenceModalPreview = useMemo(() => {
    if (!showReferenceModal) return [];
    const safeNumG = Math.max(1, settings.numGroups || 4);
    const baseISO = refDraftDate || toISODate(new Date());
    const [y, m, d] = baseISO.split('-').map(Number);
    const startDt = new Date(y || calendarYear, (m || 1) - 1, d || 1);
    const effType: 'GUNDUZ' | 'AKSAM' =
      isSecurityMode && !isWeekendOrOfficialHoliday(baseISO) ? 'AKSAM' : refDraftType;
    const draftRef: RefRecord = {
      validFrom: '1970-01-01',
      myGroupIdx: Math.max(0, Math.min(safeNumG - 1, refDraftGroupIdx)),
      refDate: baseISO,
      refType: effType,
    };
    const draftSettings: AppSettings = {
      ...settings,
      groupNames: refDraftGroupNames.length === safeNumG ? refDraftGroupNames : settings.groupNames,
      groupMembers:
        refDraftGroupMembers.length === safeNumG ? refDraftGroupMembers : settings.groupMembers,
    };
    const names = draftSettings.groupNames;
    const members = draftSettings.groupMembers;
    const dayCount = isSecurityMode || isTechnicalMode ? 10 : 7;
    const shortDays = ['Paz', 'Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt'];

    return Array.from({ length: dayCount }, (_, offset) => {
      const dt = new Date(startDt.getFullYear(), startDt.getMonth(), startDt.getDate() + offset);
      const iso = toISODate(dt);
      const holidayName = getTurkishOfficialHolidayName(iso);
      const isWeekend = dt.getDay() === 0 || dt.getDay() === 6;
      const dayGroups: string[] = [];
      const nightGroups: string[] = [];
      let standbyLabel = '—';

      if (isSecurityMode) {
        const plan = resolveSecurityDaySchedule(iso, draftRef, draftSettings, notes);
        if (plan.shift24GroupIdx !== null && plan.shift24GroupIdx !== undefined) {
          const lbl = `${getDraftSecurityPersonLabel(plan.shift24GroupIdx, names, members)} (24s)`;
          dayGroups.push(lbl);
          nightGroups.push(lbl);
        } else {
          if (plan.dayGroupIdx !== null) {
            dayGroups.push(getDraftSecurityPersonLabel(plan.dayGroupIdx, names, members));
          }
          if (plan.nightGroupIdx !== null) {
            nightGroups.push(getDraftSecurityPersonLabel(plan.nightGroupIdx, names, members));
          }
        }
        if (plan.standbyGroupIdx !== null) {
          standbyLabel = getDraftSecurityPersonLabel(plan.standbyGroupIdx, names, members);
        }
      } else if (isTechnicalMode) {
        const plan = resolveTechnicalDaySchedule(iso, draftRef, draftSettings, notes);
        if (plan.dayGroupIdx !== null) {
          const dayLbl = getDraftSecurityPersonLabel(plan.dayGroupIdx, names, members);
          dayGroups.push(plan.dayCoveredByStandby ? `${dayLbl} (İcap)` : dayLbl);
        } else if (plan.weekdaySupportCover) {
          dayGroups.push('Sabit Gündüz Personeli (İcap Yok)');
        }
        if (plan.nightGroupIdx !== null) {
          const nightLbl = getDraftSecurityPersonLabel(plan.nightGroupIdx, names, members);
          nightGroups.push(plan.nightCoveredByStandby ? `${nightLbl} (İcap)` : nightLbl);
        }
        if (plan.standbyGroupIdx !== null) {
          standbyLabel = getDraftSecurityPersonLabel(plan.standbyGroupIdx, names, members);
        }
      } else {
        for (let g = 0; g < safeNumG; g++) {
          const res = querySingleDayForGroup(iso, g, draftSettings, [draftRef], []);
          const lbl = getDraftSecurityPersonLabel(g, names, members);
          if (res.dayShift) dayGroups.push(lbl);
          if (res.nightShift) nightGroups.push(lbl);
        }
      }

      return {
        iso,
        weekdayShort: shortDays[dt.getDay()],
        holidayName,
        isWeekend,
        isRefDay: offset === 0,
        dayLabel:
          dayGroups.join(', ') ||
          (isSecurityMode && !isWeekend && !holidayName ? '— (Hafta İçi Yok)' : '—'),
        nightLabel: nightGroups.join(', ') || '—',
        standbyLabel,
      };
    });
  }, [
    showReferenceModal,
    settings,
    refDraftDate,
    refDraftGroupIdx,
    refDraftType,
    refDraftGroupNames,
    refDraftGroupMembers,
    calendarYear,
    isSecurityMode,
    isTechnicalMode,
    notes,
    getDraftSecurityPersonLabel,
  ]);

  const handleSaveReferenceModal = useCallback(async () => {
    if (!onSaveReference) return;
    if (!refDraftDate || !/^\d{4}-\d{2}-\d{2}$/.test(refDraftDate)) {
      setRefError('Lütfen geçerli bir referans tarihi seçin.');
      return;
    }
    setRefSaving(true);
    setRefError('');
    try {
      const safeNumG = Math.max(1, settings.numGroups || 4);
      const effType: 'GUNDUZ' | 'AKSAM' =
        isSecurityMode && !isWeekendOrOfficialHoliday(refDraftDate) ? 'AKSAM' : refDraftType;
      const nextRef: RefRecord = {
        validFrom: '1970-01-01',
        myGroupIdx: Math.max(0, Math.min(safeNumG - 1, refDraftGroupIdx)),
        refDate: refDraftDate,
        refType: effType,
      };
      const nextSettings: AppSettings | undefined = refDraftOrderDirty
        ? {
            ...settings,
            groupNames: refDraftGroupNames.slice(0, safeNumG),
            groupMembers: refDraftGroupMembers.slice(0, safeNumG),
          }
        : undefined;
      await onSaveReference(nextRef, nextSettings);
      const selectedLabel = getDraftSecurityPersonLabel(
        nextRef.myGroupIdx,
        refDraftGroupNames,
        refDraftGroupMembers
      );
      setShowReferenceModal(false);
      onTriggerToast?.(
        'Nöbet Referansı Kaydedildi',
        `${trDateFormatter(nextRef.refDate)} · ${selectedLabel} · ${
          settings.is24HourSystem
            ? '24 Saat'
            : nextRef.refType === 'GUNDUZ'
            ? 'Sabah / Gündüz (S)'
            : 'Akşam / Gece (A)'
        } olarak güncellendi.`
      );
    } catch (err) {
      setRefError(err instanceof Error ? err.message : 'Referans kaydedilirken hata oluştu.');
    } finally {
      setRefSaving(false);
    }
  }, [
    onSaveReference,
    refDraftDate,
    refDraftGroupIdx,
    refDraftType,
    refDraftOrderDirty,
    refDraftGroupNames,
    refDraftGroupMembers,
    settings,
    isSecurityMode,
    getDraftSecurityPersonLabel,
    onTriggerToast,
  ]);

  // Press-and-Hold + Drag Multi-Cell Bulk Selection State
  const [multiSelectMode, setMultiSelectMode] = useState<boolean>(false);
  const [selectedCellKeys, setSelectedCellKeys] = useState<Set<string>>(() => new Set());
  const [isDragSelecting, setIsDragSelecting] = useState<boolean>(false);
  const [bulkSaving, setBulkSaving] = useState<boolean>(false);
  const [showBulkNoteInput, setShowBulkNoteInput] = useState<boolean>(false);
  const [bulkNoteDraft, setBulkNoteDraft] = useState<string>('');

  const holdTimerRef = useRef<number | null>(null);
  const pointerStartRef = useRef<{ rowIdx: number; dayIdx: number; x: number; y: number } | null>(
    null
  );
  const dragAnchorRef = useRef<{ rowIdx: number; dayIdx: number } | null>(null);
  const lastDragTargetRef = useRef<{ rowIdx: number; dayIdx: number } | null>(null);
  const isDragSelectingRef = useRef<boolean>(false);
  const suppressNextClickRef = useRef<boolean>(false);
  const dragScrollLockRef = useRef<{ left: number; top: number } | null>(null);
  const dragPointerTypeRef = useRef<string>('');
  const [renderedBottomMode, setRenderedBottomMode] = useState<'bulk' | 'single' | 'idle'>('idle');

  // Full-table auto-fit viewport & natural sheet size measurements + Two-finger pinch-to-zoom
  const tableViewportRef = useRef<HTMLDivElement | null>(null);
  const sheetWrapperRef = useRef<HTMLDivElement | null>(null);
  const sheetContentRef = useRef<HTMLDivElement | null>(null);
  const rosterTableRef = useRef<HTMLTableElement | null>(null);
  const [viewportBox, setViewportBox] = useState<{ width: number; height: number }>({
    width: 0,
    height: 0,
  });
  const [sheetNaturalBox, setSheetNaturalBox] = useState<{ width: number; height: number }>({
    width: 0,
    height: 0,
  });
  const [pinchMultiplier, setPinchMultiplier] = useState<number>(1);
  const pinchMultiplierRef = useRef<number>(1);
  const isPinchingRef = useRef<boolean>(false);
  const pinchReleaseTimerRef = useRef<number | null>(null);
  const pinchSessionRef = useRef<{
    startDist: number;
    startMult: number;
    contentX: number;
    contentY: number;
  } | null>(null);
  const pendingScrollAdjustRef = useRef<{ scrollLeft: number; scrollTop: number } | null>(null);
  const [monthSwipeOffset, setMonthSwipeOffset] = useState<number>(0);
  const swipeClickTimerRef = useRef<number | null>(null);
  const swipeSessionRef = useRef<{
    startX: number;
    startY: number;
    startTime: number;
    isScrollableX: boolean;
    eligibleDir: 'both' | 'prev' | 'next' | 'none';
    lockedAxis: 'none' | 'x' | 'y';
    lastDx: number;
  } | null>(null);
  const multiSelectModeRef = useRef<boolean>(false);
  const isTableEditModeRef = useRef<boolean>(false);
  const handlePrevMonthRef = useRef<() => void>(() => {});
  const handleNextMonthRef = useRef<() => void>(() => {});

  // Auth & Role Tracking (Ana Yönetici vs Kurum Admini vs Bireysel Kullanıcı)
  const [currentUser, setCurrentUser] = useState<User | null>(() => auth.currentUser);
  const [myAdminDoc, setMyAdminDoc] = useState<AuthorizedAdminDoc | null>(null);

  // Pro Table Editing State (Inline Row Reorder / Swap / Rename + Group & Personnel Studio Modal)
  const [isTableEditMode, setIsTableEditMode] = useState<boolean>(false);
  const [isRowOrderMode, setIsRowOrderMode] = useState<boolean>(false);
  const [draftRowOrder, setDraftRowOrder] = useState<string[] | null>(null);
  const [savingRowOrder, setSavingRowOrder] = useState<boolean>(false);
  const [swapSourceSlot, setSwapSourceSlot] = useState<{
    groupIdx: number;
    memberIdx: number;
    personName: string;
  } | null>(null);
  const [inlineRenameSlot, setInlineRenameSlot] = useState<{
    groupIdx: number;
    memberIdx: number;
    value: string;
  } | null>(null);
  const [showStructureStudio, setShowStructureStudio] = useState<boolean>(false);
  const [studioGroupNames, setStudioGroupNames] = useState<string[]>([]);
  const [studioGroupMembers, setStudioGroupMembers] = useState<string[][]>([]);
  const [studioNewPersonByGroup, setStudioNewPersonByGroup] = useState<Record<number, string>>({});
  const [studioSwapPick, setStudioSwapPick] = useState<{ gIdx: number; mIdx: number } | null>(null);
  const [structureSaving, setStructureSaving] = useState<boolean>(false);
  const [quickCellSaving, setQuickCellSaving] = useState<boolean>(false);

  // In-Table Leave / On-Call / Clear Shift / Extra Shift / Note / Swap Entry Modal State & Top-Bar Active Role/Personnel
  const [showTableEntryModal, setShowTableEntryModal] = useState<boolean>(false);
  const [entryRoleMode, setEntryRoleMode] = useState<EntryRoleMode>(() =>
    isAdminBureauMode ? 'admin' : 'user'
  );
  const [entryType, setEntryType] = useState<RosterRecordType>('İzin / Rapor');
  const [entryLeaveSubType, setEntryLeaveSubType] = useState<
    'Yıllık İzin' | 'İdari İzin' | 'Ücretsiz İzin' | 'Raporlu' | 'Mazeret İzni'
  >('Yıllık İzin');
  const [entryStartDate, setEntryStartDate] = useState<string>(() => toISODate(new Date()));
  const [entryEndDate, setEntryEndDate] = useState<string>('');
  const [entryGroupIdx, setEntryGroupIdx] = useState<number>(0);
  const [entryPersonName, setEntryPersonName] = useState<string>('');
  const [entryShiftType, setEntryShiftType] = useState<'GUNDUZ' | 'AKSAM'>('GUNDUZ');
  const [entrySwapWithPerson, setEntrySwapWithPerson] = useState<string>('');
  const [entrySwapTargetDate, setEntrySwapTargetDate] = useState<string>('');
  const [entryDesc, setEntryDesc] = useState<string>('');
  const [entryError, setEntryError] = useState<string>('');
  const [entrySaving, setEntrySaving] = useState<boolean>(false);
  const [entryReportPhoto, setEntryReportPhoto] = useState<ReportPhotoAttachment | null>(null);
  const [previewDoc, setPreviewDoc] = useState<PreviewDocumentItem | null>(null);
  const [showMonthPickerModal, setShowMonthPickerModal] = useState<boolean>(false);
  const [monthPickerYear, setMonthPickerYear] = useState<number>(calendarYear);
  const [entryApplicantTitle, setEntryApplicantTitle] = useState<string>(() => {
    try {
      return localStorage.getItem('vardiya112_applicant_title_v1') || 'Çağrı Karşılama Personeli';
    } catch {
      return 'Çağrı Karşılama Personeli';
    }
  });
  const [showEntryLiveForm, setShowEntryLiveForm] = useState<boolean>(true);
  const entryLivePaperRef = useRef<HTMLDivElement | null>(null);

  const { shareCanvas, sharePdfBlob } = useShare();

  useEffect(() => {
    void preloadOfficialExportLogos();
  }, []);

  const officialDocMetaRef = useRef<OfficialDocSignaturePrefs>(officialDocMeta);
  const todayISO = toISODate(new Date());
  const isConfigured = refHistory && refHistory.length > 0;

  const applyingCloudTableMetaRef = useRef<boolean>(false);
  const tableMetaSyncTimerRef = useRef<number | null>(null);
  const tablePrefsRef = useRef<TableVisualPrefs>(tablePrefs);
  const cellHighlightsRef = useRef<Record<string, string>>(cellHighlights);
  const loadedUnitScopeRef = useRef<string>(activeUnit?.id || 'local');

  useEffect(() => {
    if (tableMetaSyncTimerRef.current !== null) {
      window.clearTimeout(tableMetaSyncTimerRef.current);
      tableMetaSyncTimerRef.current = null;
    }
    const nextScope = activeUnit?.id || 'local';
    const nextDocMeta = loadOfficialDocMeta(activeUnit?.id);
    const nextTablePrefs = loadTableVisualPrefs(activeUnit?.id);
    loadedUnitScopeRef.current = nextScope;
    officialDocMetaRef.current = nextDocMeta;
    tablePrefsRef.current = nextTablePrefs;
    setOfficialDocMeta(nextDocMeta);
    setTablePrefs(nextTablePrefs);
    setDraftRowOrder(null);
    setIsRowOrderMode(false);
  }, [activeUnit?.id]);

  useEffect(() => {
    officialDocMetaRef.current = officialDocMeta;
    const currentScope = activeUnit?.id || 'local';
    if (loadedUnitScopeRef.current !== currentScope) return;
    try {
      const scopedKey = `${OFFICIAL_DOC_META_UNIT_PREFIX}${currentScope}`;
      window.localStorage.setItem(scopedKey, JSON.stringify(officialDocMeta));
    } catch {
      // ignore storage quota errors
    }
  }, [officialDocMeta]);

  useEffect(() => {
    tablePrefsRef.current = tablePrefs;
    const currentScope = activeUnit?.id || 'local';
    if (loadedUnitScopeRef.current !== currentScope) return;
    try {
      const scopedKey = `${TABLE_PREFS_UNIT_PREFIX}${currentScope}`;
      window.localStorage.setItem(scopedKey, JSON.stringify(tablePrefs));
    } catch {
      // ignore storage quota errors
    }
  }, [tablePrefs]);

  useEffect(() => {
    cellHighlightsRef.current = cellHighlights;
    try {
      window.localStorage.setItem(CELL_HIGHLIGHTS_STORAGE_KEY, JSON.stringify(cellHighlights));
    } catch {
      // ignore storage quota errors
    }
  }, [cellHighlights]);

  useEffect(() => {
    return () => {
      if (tableMetaSyncTimerRef.current !== null) {
        window.clearTimeout(tableMetaSyncTimerRef.current);
      }
    };
  }, []);

  const unitScopeKey = activeUnit?.id || 'local';
  const getCellHighlightKey = useCallback(
    (rowKey: string, isoDate: string) => `${unitScopeKey}::${rowKey}::${isoDate}`,
    [unitScopeKey]
  );

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setCurrentUser(u);
    });
    return () => unsub();
  }, []);

  const isSuperAdmin = useMemo(
    () => Boolean(isAdminBureauMode) && isUserSuperAdmin(currentUser?.email),
    [isAdminBureauMode, currentUser?.email]
  );

  useEffect(() => {
    const unsub = subscribeToMyAdminDoc(currentUser?.email, (docData) => {
      setMyAdminDoc(docData);
    });
    return () => unsub();
  }, [currentUser?.email]);

  const isAuthorizedAdmin = Boolean(isAdminBureauMode) && (isSuperAdmin || Boolean(myAdminDoc));

  // Quick Institution Picker Sheet state & Long-Press handlers for the bottom "Yönetim" button
  const [showQuickUnitPickerSheet, setShowQuickUnitPickerSheet] = useState(false);
  const [quickUnitSearchQuery, setQuickUnitSearchQuery] = useState('');
  const adminBtnLongPressTimerRef = useRef<number | null>(null);
  const adminBtnLongPressFiredRef = useRef<boolean>(false);

  const clearAdminBtnLongPressTimer = useCallback(() => {
    if (adminBtnLongPressTimerRef.current !== null) {
      window.clearTimeout(adminBtnLongPressTimerRef.current);
      adminBtnLongPressTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      if (adminBtnLongPressTimerRef.current !== null) {
        window.clearTimeout(adminBtnLongPressTimerRef.current);
      }
    };
  }, []);

  const handleAdminButtonPointerDown = useCallback(() => {
    clearAdminBtnLongPressTimer();
    adminBtnLongPressFiredRef.current = false;
    adminBtnLongPressTimerRef.current = window.setTimeout(() => {
      adminBtnLongPressFiredRef.current = true;
      adminBtnLongPressTimerRef.current = null;
      triggerHaptic('medium');
      setQuickUnitSearchQuery('');
      setShowQuickUnitPickerSheet(true);
    }, 420);
  }, [clearAdminBtnLongPressTimer]);

  const handleAdminButtonPointerEnd = useCallback(() => {
    clearAdminBtnLongPressTimer();
  }, [clearAdminBtnLongPressTimer]);

  const handleAdminButtonClick = useCallback(
    (targetSection: AdminSection = 'overview') => {
      if (adminBtnLongPressFiredRef.current) {
        adminBtnLongPressFiredRef.current = false;
        return;
      }
      onOpenBureauModal?.(targetSection);
    },
    [onOpenBureauModal]
  );

  const filteredQuickUnits = useMemo(() => {
    const q = quickUnitSearchQuery.trim().toLocaleLowerCase('tr-TR');
    if (!q) return allUnits;
    return allUnits.filter((u) => {
      const meta = getInstitutionMeta(u.institutionType);
      const haystack = `${u.name} ${u.city} ${u.unitCode} ${meta.label} ${meta.shortLabel}`.toLocaleLowerCase('tr-TR');
      return haystack.includes(q);
    });
  }, [allUnits, quickUnitSearchQuery]);

  // Subscribe to shared cloud table styling & bulk cell highlights for the connected institution
  useEffect(() => {
    if (!activeUnit?.id) return;
    const scopePrefix = `${activeUnit.id}::`;
    const unsub = subscribeToUnitTableMeta(activeUnit.id, (meta) => {
      if (!meta) {
        setTablePrefs(loadTableVisualPrefs(activeUnit.id));
        setOfficialDocMeta(loadOfficialDocMeta(activeUnit.id));
        return;
      }
      applyingCloudTableMetaRef.current = true;
      setTablePrefs({
        tableTheme: meta.tableTheme || 'classic',
        fontScale: meta.fontSize || 'md',
        rowDensity: meta.rowDensity || 'normal',
        highlightWeekends: Boolean(meta.highlightWeekends),
        zebraGroups: Boolean(meta.zebraGroups),
        colorizeShiftCodes: Boolean(meta.colorizeShiftCodes),
        showTotalsColumn: Boolean(meta.showTotalsColumn),
        highlightToday: meta.highlightToday !== false,
        boldGroupDividers: meta.boldGroupDividers !== false,
        showLegend: meta.showLegend !== false,
        customTitle: typeof meta.customTitle === 'string' ? meta.customTitle : '',
      });
      setCellHighlights((prev) => {
        const next: Record<string, string> = {};
        // Preserve other scopes while replacing current unit scope cleanly from server truth
        for (const [k, v] of Object.entries(prev)) {
          if (!k.startsWith(scopePrefix)) {
            next[k] = v;
          }
        }
        if (meta.cellHighlights && typeof meta.cellHighlights === 'object') {
          for (const [rawKey, hexVal] of Object.entries(meta.cellHighlights)) {
            if (typeof hexVal === 'string' && hexVal.trim()) {
              const normalizedKey = rawKey.startsWith(scopePrefix)
                ? rawKey
                : `${scopePrefix}${rawKey}`;
              next[normalizedKey] = hexVal;
            }
          }
        }
        return next;
      });
      if (typeof meta.pdfDocMetaJson === 'string' && meta.pdfDocMetaJson.trim()) {
        try {
          const parsedPdf = JSON.parse(meta.pdfDocMetaJson) as Partial<OfficialDocSignaturePrefs>;
          setOfficialDocMeta(sanitizeOfficialDocMeta(parsedPdf));
        } catch {
          // ignore malformed pdfDocMetaJson
        }
      }
      window.setTimeout(() => {
        applyingCloudTableMetaRef.current = false;
      }, 0);
    });
    return () => unsub();
  }, [activeUnit?.id]);

  const scheduleTableMetaCloudSync = useCallback(
    (
      nextPrefs: TableVisualPrefs,
      nextAllHighlights: Record<string, string>,
      nextPdfMeta?: OfficialDocSignaturePrefs
    ) => {
      if (applyingCloudTableMetaRef.current) return;
      if (!activeUnit?.id || !isAuthorizedAdmin) return;

      if (tableMetaSyncTimerRef.current !== null) {
        window.clearTimeout(tableMetaSyncTimerRef.current);
      }

      const targetUnitId = activeUnit.id;
      const scopePrefix = `${targetUnitId}::`;
      const effectivePdfMeta = nextPdfMeta || officialDocMetaRef.current;
      tableMetaSyncTimerRef.current = window.setTimeout(() => {
        const unitRelativeHighlights: Record<string, string> = {};
        for (const [k, v] of Object.entries(nextAllHighlights)) {
          if (k.startsWith(scopePrefix) && typeof v === 'string' && v.trim()) {
            const relKey = k.slice(scopePrefix.length);
            if (relKey) {
              unitRelativeHighlights[relKey] = v;
            }
          }
        }
        let serializedPdfMeta: string | undefined;
        try {
          const rawJson = JSON.stringify(sanitizeOfficialDocMeta(effectivePdfMeta));
          if (rawJson.length <= 4000) {
            serializedPdfMeta = rawJson;
          }
        } catch {
          serializedPdfMeta = undefined;
        }
        void saveUnitTableMetaToCloud({
          unitId: targetUnitId,
          tableTheme: nextPrefs.tableTheme,
          fontSize: nextPrefs.fontScale,
          rowDensity: nextPrefs.rowDensity,
          highlightWeekends: nextPrefs.highlightWeekends,
          zebraGroups: nextPrefs.zebraGroups,
          colorizeShiftCodes: nextPrefs.colorizeShiftCodes,
          showTotalsColumn: nextPrefs.showTotalsColumn,
          highlightToday: nextPrefs.highlightToday,
          boldGroupDividers: nextPrefs.boldGroupDividers,
          showLegend: nextPrefs.showLegend,
          customTitle: nextPrefs.customTitle,
          cellHighlights: unitRelativeHighlights,
          pdfDocMetaJson: serializedPdfMeta,
        }).catch(() => {
          // Error already handled inside saveUnitTableMetaToCloud
        });
      }, 350);
    },
    [activeUnit?.id, isAuthorizedAdmin]
  );

  const updateTablePref = useCallback(
    <K extends keyof TableVisualPrefs>(key: K, value: TableVisualPrefs[K]) => {
      setTablePrefs((prev) => {
        const next = { ...prev, [key]: value };
        scheduleTableMetaCloudSync(next, cellHighlightsRef.current);
        return next;
      });
    },
    [scheduleTableMetaCloudSync]
  );

  const resetTablePrefs = useCallback(() => {
    setTablePrefs(DEFAULT_TABLE_PREFS);
    scheduleTableMetaCloudSync(DEFAULT_TABLE_PREFS, cellHighlightsRef.current);
    onTriggerToast?.('Özelleştirmeler Sıfırlandı', 'Tablo görünümü varsayılan ayarlara döndürüldü.');
  }, [onTriggerToast, scheduleTableMetaCloudSync]);

  // Enforce strict role mode: Personnel -> always 'user', Admin -> always 'admin' (no cross-role switching)
  useEffect(() => {
    if (!isAdminBureauMode) {
      setEntryRoleMode('user');
      setIsTableEditMode(false);
      setIsRowOrderMode(false);
      setDraftRowOrder(null);
      setShowStructureStudio(false);
      return;
    }
    setEntryRoleMode('admin');
  }, [isAdminBureauMode]);

  useEffect(() => {
    if (!isVisible) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (showTableEntryModal) {
          setShowTableEntryModal(false);
        } else if (showToolsSheet) {
          setShowToolsSheet(false);
        } else if (showCustomizePanel) {
          setShowCustomizePanel(false);
        } else if (selectedCellKeys.size > 0 || multiSelectMode) {
          setSelectedCellKeys(new Set());
          setMultiSelectMode(false);
          setShowBulkNoteInput(false);
        } else if (selectedCell) {
          setSelectedCell(null);
        } else if (!embeddedAsAdminHome) {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    isVisible,
    onClose,
    embeddedAsAdminHome,
    showTableEntryModal,
    showToolsSheet,
    showCustomizePanel,
    selectedCellKeys.size,
    multiSelectMode,
    selectedCell,
  ]);

  const handlePrevMonth = () => {
    setSelectedCell(null);
    setSelectedCellKeys(new Set());
    if (calendarMonth === 1) {
      onMonthChange(calendarYear - 1, 12);
    } else {
      onMonthChange(calendarYear, calendarMonth - 1);
    }
  };

  const handleNextMonth = () => {
    setSelectedCell(null);
    setSelectedCellKeys(new Set());
    if (calendarMonth === 12) {
      onMonthChange(calendarYear + 1, 1);
    } else {
      onMonthChange(calendarYear, calendarMonth + 1);
    }
  };

  handlePrevMonthRef.current = handlePrevMonth;
  handleNextMonthRef.current = handleNextMonth;
  multiSelectModeRef.current = multiSelectMode;
  isTableEditModeRef.current = isTableEditMode || isRowOrderMode;

  const prevMonthLabel =
    calendarMonth === 1
      ? `${MONTH_NAMES_TR[11]} ${calendarYear - 1}`
      : `${MONTH_NAMES_TR[calendarMonth - 2]} ${calendarYear}`;
  const nextMonthLabel =
    calendarMonth === 12
      ? `${MONTH_NAMES_TR[0]} ${calendarYear + 1}`
      : `${MONTH_NAMES_TR[calendarMonth]} ${calendarYear}`;

  // Base proportional zoom steps (1.0x -> 1.5x) continuing up to 3.5x max
  const PROPORTIONAL_ZOOM_STEPS = [1, 1.12, 1.25, 1.38, 1.5] as const;
  const MIN_ZOOM_MULT = PROPORTIONAL_ZOOM_STEPS[0];
  const MAX_ZOOM_MULT = 3.5;

  const formatZoomStepLabel = (mult: number): string => {
    const rounded = Number(mult.toFixed(2));
    if (Math.abs(rounded - 1) < 0.015) return '1.0x';
    if (Number.isInteger(rounded)) return `${rounded.toFixed(1)}x`;
    return `${rounded}x`;
  };

  // All days in selected month
  const days = useMemo(() => {
    const totalDays = new Date(calendarYear, calendarMonth, 0).getDate();
    const list: Array<{
      dayNum: number;
      isoDate: string;
      weekdayUpper: string;
      isWeekend: boolean;
      isToday: boolean;
    }> = [];
    for (let d = 1; d <= totalDays; d++) {
      const dt = new Date(calendarYear, calendarMonth - 1, d);
      const dow = dt.getDay(); // 0=Sun .. 6=Sat
      const iso = `${calendarYear}-${String(calendarMonth).padStart(2, '0')}-${String(d).padStart(
        2,
        '0'
      )}`;
      list.push({
        dayNum: d,
        isoDate: iso,
        weekdayUpper: WEEKDAY_UPPER_TR[dow],
        isWeekend: dow === 0 || dow === 6,
        isToday: iso === todayISO,
      });
    }
    return list;
  }, [calendarYear, calendarMonth, todayISO]);

  const activeMonthRef = useMemo(() => {
    const firstISO = `${calendarYear}-${String(calendarMonth).padStart(2, '0')}-01`;
    return getActiveReferenceForDate(firstISO, refHistory);
  }, [calendarYear, calendarMonth, refHistory]);

  const myGroupIdx = activeMonthRef ? activeMonthRef.myGroupIdx : 0;
  const cleanActiveProfile =
    (activeProfileName && activeProfileName.trim() && activeProfileName.trim() !== 'Ana Profilim'
      ? activeProfileName.trim()
      : '') ||
    settings.activeWorkerName?.trim() ||
    '';
  const activeProfileDisplayName =
    cleanActiveProfile || activeProfileName?.trim() || 'Aktif Profil';

  // All personnel flattened for quick selection inside the table entry modal
  // Supports both multi-member groups and 1-person-per-shift units where the person name is written directly in groupNames[g]
  const allTablePersonnel = useMemo(() => {
    const list: Array<{ name: string; groupIdx: number; groupName: string }> = [];
    for (let g = 0; g < settings.numGroups; g++) {
      const gName = settings.groupNames[g] || `${g + 1}. Grup`;
      const rawMembers = resolveSlotPersonnelList(settings.groupNames[g], settings.groupMembers[g]);
      rawMembers.forEach((m) => {
        list.push({ name: m, groupIdx: g, groupName: gName });
      });
    }
    return list;
  }, [settings.numGroups, settings.groupNames, settings.groupMembers]);

  const matchedActivePersonnel = useMemo(() => {
    if (!cleanActiveProfile) return null;
    return allTablePersonnel.find((p) => isSamePersonTR(p.name, cleanActiveProfile)) || null;
  }, [allTablePersonnel, cleanActiveProfile]);

  // True only when the active institution actually operates with multi-person shift groups.
  // For 1-person-per-shift units (e.g. Güvenlik or individual-slot rosters), group/personnel toggle is hidden.
  const isMultiPersonGroupBasedUnit = useMemo(() => {
    if (isSecurityNwhMode(settings)) return false;
    if (activeUnit?.institutionType === 'GUVENLIK') return false;
    for (let g = 0; g < settings.numGroups; g++) {
      const members = resolveSlotPersonnelList(settings.groupNames[g], settings.groupMembers[g]);
      if (members.length > 1) {
        return true;
      }
    }
    return false;
  }, [settings, activeUnit?.institutionType]);

  useEffect(() => {
    if (!isMultiPersonGroupBasedUnit && rosterMode !== 'personnel') {
      setRosterMode('personnel');
    }
  }, [isMultiPersonGroupBasedUnit, rosterMode]);

  // Build rows (supports multi-person groups AND 1-person-per-shift direct personnel name rows)
  const rows = useMemo<RosterRow[]>(() => {
    const result: RosterRow[] = [];
    let sira = 1;

    for (let g = 0; g < settings.numGroups; g++) {
      const groupTag = formatGroupTag(settings.groupNames[g], g);
      const rawMembers = resolveSlotPersonnelList(settings.groupNames[g], settings.groupMembers[g]);

      // When a shift/slot has exactly 1 person, always populate personName & display the person's name directly
      if (rawMembers.length === 1) {
        const person = rawMembers[0];
        const targetMatchName = cleanActiveProfile.trim();
        const isMe = isAdminBureauMode
          ? false
          : targetMatchName
          ? isSamePersonTR(person, targetMatchName)
          : g === myGroupIdx;
        result.push({
          rowKey: rosterMode === 'groups' ? `group-${g}` : `g${g}-m0`,
          siraNo: sira++,
          groupIdx: g,
          memberIdx: 0,
          groupMemberCount: 1,
          groupTag,
          personName: person,
          displayLabel: `(${groupTag}) ${person.toLocaleUpperCase('tr-TR')}`,
          tableNameLabel: person.toLocaleUpperCase('tr-TR'),
          roleColor: !isAdminBureauMode && g === myGroupIdx ? 'deputy' : 'leader',
          isFirstInGroup: true,
          groupRowSpan: 1,
          isLastInGroup: true,
          isCurrentUser: isMe,
        });
      } else if (rosterMode === 'groups' || rawMembers.length === 0) {
        const fallbackLabel =
          rawMembers.length > 0
            ? `${settings.groupNames[g] || `${g + 1}. Grup`} (${rawMembers.length} Kişi)`
            : settings.groupNames[g] || `${g + 1}. Grup`;
        result.push({
          rowKey: `group-${g}`,
          siraNo: sira++,
          groupIdx: g,
          memberIdx: -1,
          groupMemberCount: rawMembers.length,
          groupTag,
          personName: '',
          displayLabel: `(${groupTag}) ${fallbackLabel.toLocaleUpperCase('tr-TR')}`,
          tableNameLabel: fallbackLabel.toLocaleUpperCase('tr-TR'),
          roleColor: !isAdminBureauMode && g === myGroupIdx ? 'deputy' : 'leader',
          isFirstInGroup: true,
          groupRowSpan: 1,
          isLastInGroup: true,
          isCurrentUser: !isAdminBureauMode && g === myGroupIdx,
        });
      } else {
        rawMembers.forEach((person, memberIdx) => {
          const targetMatchName = cleanActiveProfile.trim();
          const isMe = isAdminBureauMode
            ? false
            : targetMatchName
            ? isSamePersonTR(person, targetMatchName)
            : g === myGroupIdx && memberIdx === 0;
          result.push({
            rowKey: `g${g}-m${memberIdx}`,
            siraNo: sira++,
            groupIdx: g,
            memberIdx,
            groupMemberCount: rawMembers.length,
            groupTag,
            personName: person,
            displayLabel: `(${groupTag}) ${person.toLocaleUpperCase('tr-TR')}`,
            tableNameLabel: person.toLocaleUpperCase('tr-TR'),
            roleColor: memberIdx === 0 ? 'leader' : memberIdx === 1 ? 'deputy' : 'member',
            isFirstInGroup: memberIdx === 0,
            groupRowSpan: memberIdx === 0 ? rawMembers.length : 0,
            isLastInGroup: memberIdx === rawMembers.length - 1,
            isCurrentUser: isMe,
          });
        });
      }
    }
    const customOrder = draftRowOrder !== null ? draftRowOrder : officialDocMeta.customRowOrder;
    let ordered = result;
    if (customOrder && customOrder.length > 0 && result.length > 1) {
      const orderIndexMap = new Map<string, number>();
      customOrder.forEach((key, idx) => orderIndexMap.set(key, idx));
      ordered = result
        .map((row, naturalIdx) => ({ row, naturalIdx }))
        .sort((a, b) => {
          const idxA = orderIndexMap.has(a.row.rowKey)
            ? (orderIndexMap.get(a.row.rowKey) as number)
            : Number.MAX_SAFE_INTEGER;
          const idxB = orderIndexMap.has(b.row.rowKey)
            ? (orderIndexMap.get(b.row.rowKey) as number)
            : Number.MAX_SAFE_INTEGER;
          if (idxA !== idxB) return idxA - idxB;
          return a.naturalIdx - b.naturalIdx;
        })
        .map((item) => item.row);
    }

    // Recompute sequential Sıra No and contiguous group rowSpan runs so HTML table & PDF never break
    const finalized: RosterRow[] = ordered.map((r) => ({ ...r }));
    let runStart = 0;
    while (runStart < finalized.length) {
      let runEnd = runStart;
      while (
        runEnd + 1 < finalized.length &&
        finalized[runEnd + 1].groupIdx === finalized[runStart].groupIdx
      ) {
        runEnd++;
      }
      const span = runEnd - runStart + 1;
      for (let k = runStart; k <= runEnd; k++) {
        finalized[k] = {
          ...finalized[k],
          siraNo: k + 1,
          isFirstInGroup: k === runStart,
          groupRowSpan: k === runStart ? span : 0,
          isLastInGroup: k === runEnd,
        };
      }
      runStart = runEnd + 1;
    }

    return finalized;
  }, [
    settings.numGroups,
    settings.groupNames,
    settings.groupMembers,
    rosterMode,
    myGroupIdx,
    cleanActiveProfile,
    isAdminBureauMode,
    officialDocMeta.customRowOrder,
    draftRowOrder,
  ]);

  // Keep entryPersonName initialized (preferring the active profile's personnel record)
  useEffect(() => {
    if (entryPersonName && allTablePersonnel.some((p) => p.name === entryPersonName)) {
      return;
    }
    const defaultPerson =
      matchedActivePersonnel ||
      allTablePersonnel.find((p) => p.groupIdx === myGroupIdx) ||
      allTablePersonnel[0];
    if (defaultPerson) {
      setEntryPersonName(defaultPerson.name);
      setEntryGroupIdx(defaultPerson.groupIdx);
    } else if (cleanActiveProfile) {
      setEntryPersonName(cleanActiveProfile);
      setEntryGroupIdx(myGroupIdx);
    }
  }, [allTablePersonnel, matchedActivePersonnel, cleanActiveProfile, myGroupIdx, entryPersonName]);

  // Precompute Security daily plans (48h normal / 24h long-leave 3-person / short-leave icapçı coverage & standby)
  const securityDayPlans = useMemo<Array<SecurityDayResolution | null>>(() => {
    if (!isConfigured || !isSecurityMode) {
      return days.map(() => null);
    }
    return days.map((day) => {
      const ref = getActiveReferenceForDate(day.isoDate, refHistory);
      if (!ref) return null;
      return resolveSecurityDaySchedule(day.isoDate, ref, settings, notes);
    });
  }, [days, settings, refHistory, isConfigured, notes, isSecurityMode]);

  // Precompute Technical Team daily plans (5 rotating S/A + yellow standby + 2 weekday S/RT)
  const technicalDayPlans = useMemo<Array<TechnicalDayResolution | null>>(() => {
    if (!isConfigured || !isTechnicalMode) {
      return days.map(() => null);
    }
    return days.map((day) => {
      const ref = getActiveReferenceForDate(day.isoDate, refHistory);
      if (!ref) return null;
      return resolveTechnicalDaySchedule(day.isoDate, ref, settings, notes);
    });
  }, [days, settings, refHistory, isConfigured, notes, isTechnicalMode]);

  // Precompute base shift matrix [groupIdx][dayIdx] -> 'S' | 'A' | '24' | ''
  const baseGroupMatrix = useMemo(() => {
    const matrix: Array<Array<'S' | 'A' | '24' | ''>> = [];
    const securityMode = isSecurityMode;
    const technicalMode = isTechnicalMode;
    for (let g = 0; g < settings.numGroups; g++) {
      const groupRow: Array<'S' | 'A' | '24' | ''> = [];
      for (let dIdx = 0; dIdx < days.length; dIdx++) {
        const day = days[dIdx];
        if (!isConfigured) {
          groupRow.push('');
          continue;
        }
        if (securityMode) {
          const plan = securityDayPlans[dIdx];
          if (!plan) {
            groupRow.push('');
          } else if (plan.shift24GroupIdx === g) {
            groupRow.push('24');
          } else if (plan.dayGroupIdx === g) {
            groupRow.push('S');
          } else if (plan.nightGroupIdx === g) {
            groupRow.push('A');
          } else {
            groupRow.push('');
          }
          continue;
        }
        if (technicalMode) {
          const plan = technicalDayPlans[dIdx];
          if (!plan) {
            groupRow.push('');
          } else if (plan.dayGroupIdx === g) {
            groupRow.push('S');
          } else if (plan.nightGroupIdx === g) {
            groupRow.push('A');
          } else if (plan.weekdayActiveGroupIdxs.includes(g)) {
            groupRow.push('S');
          } else {
            groupRow.push('');
          }
          continue;
        }
        const info = querySingleDayForGroup(day.isoDate, g, settings, refHistory, []);
        if (settings.is24HourSystem) {
          groupRow.push(info.dayShift || info.nightShift ? '24' : '');
        } else if (info.dayShift) {
          groupRow.push('S');
        } else if (info.nightShift) {
          groupRow.push('A');
        } else {
          groupRow.push('');
        }
      }
      matrix.push(groupRow);
    }
      return matrix;
  }, [days, settings, refHistory, isConfigured, securityDayPlans, technicalDayPlans, isSecurityMode, isTechnicalMode]);

  // Precompute resolved cell matrix for every row & day in a single memoized pass (O(1) lookup on render & PNG export)
  const cellMatrixByRow = useMemo<Record<string, CellState[]>>(() => {
    const describeBase = (code: string) => {
      if (code === '24') return `24 Saat Nöbeti (${settings.shift24Start})`;
      if (code === 'S') return `Sabah / Gündüz Nöbeti (${settings.dayStart} - ${settings.dayEnd})`;
      if (code === 'A') return `Akşam / Gece Nöbeti (${settings.nightStart} - ${settings.nightEnd})`;
      return 'İstirahat';
    };

    const securityMode = isSecurityMode;
    const technicalMode = isTechnicalMode;
    const buildDefaultCell = (groupIdx: number, dayIdx: number, baseCode: string): CellState => {
      if (securityMode) {
        const plan = securityDayPlans[dayIdx];
        if (plan) {
          if (plan.shift24GroupIdx === groupIdx) {
            return {
              code: '24',
              variant: 'shift24',
              detailLabel: `24 Saat Kesintisiz Nöbet (${settings.dayStart} - ${settings.nightEnd})`,
            };
          }
          if (plan.dayCoveredByStandby && plan.dayGroupIdx === groupIdx) {
            return {
              code: 'S',
              variant: 'normal',
              detailLabel: `Sabah / Gündüz Nöbeti (${settings.dayStart} - ${settings.dayEnd}) · İcapçı Görevi`,
            };
          }
          if (plan.nightCoveredByStandby && plan.nightGroupIdx === groupIdx) {
            return {
              code: 'A',
              variant: 'normal',
              detailLabel: `Akşam / Gece Nöbeti (${settings.nightStart} - ${settings.nightEnd}) · İcapçı Görevi`,
            };
          }
          if (!baseCode && plan.standbyGroupIdx === groupIdx) {
            return {
              code: '',
              variant: 'note',
              detailLabel: '🟨 İcapçı (Personel eksikliğinde Sabah/Akşam göreve gelecek yedek)',
            };
          }
        }
      }
      if (technicalMode) {
        const plan = technicalDayPlans[dayIdx];
        if (plan) {
          if (groupIdx >= plan.shiftCount) {
            if (plan.officialHolidayName && !plan.isWeekend) {
              return {
                code: 'RT',
                variant: 'normal',
                boldText: true,
                isOfficialHoliday: true,
                detailLabel: `Resmi Tatil (${plan.officialHolidayName})`,
              };
            }
            if (baseCode === 'S') {
              return {
                code: 'S',
                variant: 'normal',
                boldText: plan.weekdaySupportCover || plan.anyShiftWorkerOnLeave,
                detailLabel:
                  plan.weekdaySupportCover || plan.anyShiftWorkerOnLeave
                    ? `Hafta İçi Gündüz / Destek (${settings.dayStart} - ${settings.dayEnd})`
                    : `Hafta İçi Gündüz / Mesai (${settings.dayStart} - ${settings.dayEnd})`,
              };
            }
            return {
              code: '',
              variant: 'normal',
              detailLabel: 'Hafta Sonu İstirahati',
            };
          }
          if (plan.dayCoveredByStandby && plan.dayGroupIdx === groupIdx) {
            return {
              code: 'S',
              variant: 'normal',
              detailLabel: `Sabah / Gündüz Nöbeti (${settings.dayStart} - ${settings.dayEnd}) · İcapçı Görevi`,
            };
          }
          if (plan.nightCoveredByStandby && plan.nightGroupIdx === groupIdx) {
            return {
              code: 'A',
              variant: 'normal',
              detailLabel: `Akşam / Gece Nöbeti (${settings.nightStart} - ${settings.nightEnd}) · İcapçı Görevi`,
            };
          }
          if (!baseCode && plan.standbyGroupIdx === groupIdx) {
            return {
              code: '',
              variant: 'note',
              detailLabel: '🟨 İcapçı / Sarı Yedek (Akşam veya hafta sonu personel izinli olduğunda icaba gelecek kişi)',
            };
          }
        }
      }
      return {
        code: baseCode,
        variant: 'normal',
        detailLabel: describeBase(baseCode),
      };
    };

    const notesByDate = new Map<string, NoteItem[]>();
    if (notes && notes.length > 0) {
      for (const note of notes) {
        if (note.date) {
          const list = notesByDate.get(note.date) || [];
          list.push(note);
          notesByDate.set(note.date, list);
        }
        if (note.type === 'Nöbet Değişimi' && note.swapTargetDate?.trim()) {
          const target = note.swapTargetDate.trim();
          if (target !== note.date) {
            const list = notesByDate.get(target) || [];
            list.push(note);
            notesByDate.set(target, list);
          }
        }
      }
    }

    const partnerGroupCache = new Map<number, number | null>();
    const getPartnerGroup = (note: NoteItem) => {
      if (partnerGroupCache.has(note.id)) return partnerGroupCache.get(note.id) ?? null;
      const gIdx = findSwappedPartnerGroupIdx(note, settings, refHistory);
      partnerGroupCache.set(note.id, gIdx);
      return gIdx;
    };

    const result: Record<string, CellState[]> = {};

    for (const row of rows) {
      const rowCells: CellState[] = [];
      for (let dayIdx = 0; dayIdx < days.length; dayIdx++) {
        const day = days[dayIdx];
        const baseCode = baseGroupMatrix[row.groupIdx]?.[dayIdx] || '';
        const dayNotes = notesByDate.get(day.isoDate);

        if (!dayNotes || dayNotes.length === 0) {
          rowCells.push(buildDefaultCell(row.groupIdx, dayIdx, baseCode));
          continue;
        }

        let resolved: CellState | null = null;
        for (const note of dayNotes) {
          const explicitNotePerson = (note.swapMyPerson || '').trim();
          const currentNotePersonGroup = explicitNotePerson
            ? allTablePersonnel.find((p) => isSamePersonTR(p.name, explicitNotePerson))?.groupIdx
            : undefined;
          const sourceGroupIdx =
            typeof currentNotePersonGroup === 'number'
              ? currentNotePersonGroup
              : typeof note.targetGroupIdx === 'number'
              ? note.targetGroupIdx
              : myGroupIdx;

          if (note.type === 'Nöbet Değişimi') {
            const explicitSwapPerson = (note.swapMyPerson || '').trim();
            const mySwapPerson = (
              explicitSwapPerson ||
              (!isAdminBureauMode ? cleanActiveProfile : '') ||
              ''
            ).trim();
            const partnerSwapPerson = (note.swapWithPerson || '').trim();
            const cleanTargetDate = (note.swapTargetDate || '').trim();

            const isRowMyPerson = explicitSwapPerson
              ? Boolean(row.personName) && isSamePersonTR(row.personName, explicitSwapPerson)
              : mySwapPerson
              ? row.personName
                ? isSamePersonTR(row.personName, mySwapPerson)
                : row.groupIdx === sourceGroupIdx
              : row.isCurrentUser;

            const isRowPartnerPerson = partnerSwapPerson
              ? row.personName
                ? isSamePersonTR(row.personName, partnerSwapPerson)
                : false
              : false;

            const targetCode = settings.is24HourSystem
              ? '24'
              : note.swapShiftType === 'GUNDUZ'
              ? 'S'
              : 'A';

            // 1. Target date (or same-day move / single-date shift change to swapShiftType)
            if (cleanTargetDate === day.isoDate) {
              if (isRowMyPerson) {
                resolved = {
                  code: targetCode,
                  variant: 'swap-in',
                  detailLabel: `Becayiş Nöbeti (${
                    partnerSwapPerson ? `${partnerSwapPerson} yerine` : note.desc || 'Değişim'
                  })`,
                };
                break;
              }
              const partnerGroupIdx = getPartnerGroup(note);
              if (
                isRowPartnerPerson &&
                cleanTargetDate !== note.date &&
                (Boolean(row.personName) || partnerGroupIdx === row.groupIdx)
              ) {
                resolved = {
                  code: '',
                  variant: 'swap-out',
                  detailLabel: `Nöbet Değişimi (${mySwapPerson || 'Değişim'} devraldı)`,
                };
                break;
              }
            }

            // 2. Source date (note.date === day.isoDate)
            if (note.date === day.isoDate) {
              if (!cleanTargetDate && !partnerSwapPerson) {
                // Direct single-date shift change to swapShiftType (S or A)
                if (isRowMyPerson) {
                  resolved = {
                    code: targetCode,
                    variant: 'swap-in',
                    detailLabel: `Nöbet Değişimi (${
                      targetCode === 'A' ? 'Akşam - A' : targetCode === 'S' ? 'Sabah - S' : '24 Saat'
                    }${note.desc ? ` · ${note.desc}` : ''})`,
                  };
                  break;
                }
              } else if (cleanTargetDate !== day.isoDate) {
                if (isRowMyPerson) {
                  resolved = {
                    code: '',
                    variant: 'swap-out',
                    detailLabel: `Nöbet Değişimi (Devredildi${
                      partnerSwapPerson ? ` · ${partnerSwapPerson}` : ''
                    }${cleanTargetDate ? ` → ${trDateFormatter(cleanTargetDate)}` : ''})`,
                  };
                  break;
                }
                if (isRowPartnerPerson) {
                  const myNormalCode =
                    baseGroupMatrix[sourceGroupIdx]?.[dayIdx] ||
                    (note.swapShiftType === 'AKSAM' ? 'A' : 'S');
                  resolved = {
                    code: myNormalCode,
                    variant: 'swap-in',
                    detailLabel: `Becayiş Nöbeti (${mySwapPerson || 'Grubum'} yerine)`,
                  };
                  break;
                }
              }
            }
          } else if (note.date === day.isoDate) {
            const noteTargetPerson = (note.swapMyPerson || '').trim();
            const isRowTarget = noteTargetPerson
              ? Boolean(row.personName) && isSamePersonTR(row.personName, noteTargetPerson)
              : row.isCurrentUser;

            if (isRowTarget) {
              const lowerDesc = `${note.type} ${note.desc}`.toLocaleLowerCase('tr-TR');

              // 0. Nöbet Boşa Çıkarma -> Clears existing S/A shift to empty cell
              if (
                note.type === 'Nöbet Boşa Çıkarma' ||
                lowerDesc.includes('boşa çıkar') ||
                lowerDesc.includes('nöbet iptal')
              ) {
                resolved = {
                  code: '',
                  variant: 'cleared',
                  detailLabel: `⬜ Nöbet Boşa Çıkarıldı${note.desc ? ` · ${note.desc}` : ''}`,
                };
                break;
              }

              // 0b. Ek Nöbet -> Admin manually assigned S or A shift
              if (note.type === 'Ek Nöbet') {
                const extraCode = settings.is24HourSystem
                  ? '24'
                  : note.swapShiftType === 'AKSAM'
                  ? 'A'
                  : 'S';
                resolved = {
                  code: extraCode,
                  variant: 'extra',
                  detailLabel: `➕ Ek Nöbet (${
                    extraCode === 'A'
                      ? 'Akşam / Gece - A'
                      : extraCode === 'S'
                      ? 'Sabah / Gündüz - S'
                      : '24 Saat'
                  })${note.desc ? ` · ${note.desc}` : ''}`,
                };
                break;
              }

              // 0c. 24 Saat Nöbet -> Explicit 24-hour coverage (e.g., 2 security staff rotating 24h)
              if (note.type === '24 Saat Nöbet') {
                resolved = {
                  code: '24',
                  variant: 'shift24',
                  detailLabel: `⏱️ 24 Saat Nöbet (Tam Gün)${note.desc ? ` · ${note.desc}` : ''}`,
                };
                break;
              }

              // 1. İcap Nöbeti -> Yellow background ('note') with 'S' or 'A' (or '24')
              if (
                note.type === 'İcap Nöbeti' ||
                lowerDesc.includes('icap') ||
                lowerDesc.includes('i̇cap')
              ) {
                const icapCode = settings.is24HourSystem
                  ? '24'
                  : note.swapShiftType === 'AKSAM'
                  ? 'A'
                  : note.swapShiftType === 'GUNDUZ'
                  ? 'S'
                  : baseCode || 'S';
                resolved = {
                  code: icapCode,
                  variant: 'note',
                  detailLabel: `🟨 İcap Nöbeti (${
                    icapCode === 'A'
                      ? 'Akşam / Gece - A'
                      : icapCode === 'S'
                      ? 'Sabah / Gündüz - S'
                      : '24 Saat'
                  })${note.desc ? ` · ${note.desc}` : ''}`,
                };
                break;
              }

              // 2. İzin / Rapor / İdari İzin / Ücretsiz İzin -> Purple background ('leave')
              if (
                note.type === 'İzin / Rapor' ||
                lowerDesc.includes('izin') ||
                lowerDesc.includes('idari') ||
                lowerDesc.includes('i̇dari') ||
                lowerDesc.includes('rapor') ||
                lowerDesc.includes('yıllık') ||
                lowerDesc.includes('ücretsiz') ||
                lowerDesc.includes('ucretsiz')
              ) {
                const descOnlyLower = (note.desc || '').toLocaleLowerCase('tr-TR');
                const isIdari =
                  descOnlyLower.includes('idari') || descOnlyLower.includes('i̇dari');
                const isUcretsiz =
                  descOnlyLower.includes('ücretsiz') || descOnlyLower.includes('ucretsiz');
                const isRapor = descOnlyLower.includes('rapor');
                const leaveCode = isIdari
                  ? 'İDARİ'
                  : isUcretsiz
                  ? 'ÜCR.İZ'
                  : isRapor
                  ? 'RAPOR'
                  : securityMode
                  ? 'Y.İZİN'
                  : 'İZİNLİ';
                const leaveBadgeTitle = isIdari
                  ? 'İdari İzin'
                  : isUcretsiz
                  ? 'Ücretsiz İzin'
                  : isRapor
                  ? 'Raporlu'
                  : securityMode
                  ? 'Yıllık İzin (Y.İZİN)'
                  : 'İzinli';
                resolved = {
                  code: leaveCode,
                  variant: 'leave',
                  detailLabel: `🟪 ${leaveBadgeTitle}: ${note.desc || leaveBadgeTitle}`,
                };
                break;
              }

              // 3. Diğer Notlar / Görevlendirme
              resolved = {
                code: baseCode,
                variant: 'note',
                detailLabel: `${describeBase(baseCode)} · Not: ${note.desc || note.type}`,
              };
              break;
            }
          }
        }

        rowCells.push(resolved || buildDefaultCell(row.groupIdx, dayIdx, baseCode));
      }
      result[row.rowKey] = rowCells;
    }

    return result;
  }, [
    rows,
    days,
    baseGroupMatrix,
    securityDayPlans,
    technicalDayPlans,
    notes,
    rosterMode,
    myGroupIdx,
    cleanActiveProfile,
    settings,
    refHistory,
    isSecurityMode,
    isTechnicalMode,
  ]);

  const showGroupColumn = rosterMode === 'personnel';

  // Zoom + Density + Font Scale sizing tokens (compact single GRUP column + clean name column)
  const sizeConfig = useMemo(() => {
    const dense = tablePrefs.rowDensity === 'compact';
    const comfy = tablePrefs.rowDensity === 'comfortable';
    const fontSm = tablePrefs.fontScale === 'sm';
    const fontLg = tablePrefs.fontScale === 'lg';

    if (zoom === 'overview') {
      const grupPx = showGroupColumn ? 24 : 0;
      const siraPx = 26;
      const namePx = 122;
      return {
        grupPx,
        siraPx,
        namePx,
        dayMinPx: 22,
        grupW: 'w-[24px]',
        siraW: 'w-[26px]',
        siraLeft: showGroupColumn ? 'left-[24px]' : 'left-0',
        nameLeft: showGroupColumn ? 'left-[50px]' : 'left-[26px]',
        nameW: 'w-[122px]',
        numRowH: 'h-[22px]',
        wdTop: 'top-[22px]',
        headerH: 'h-[56px]',
        rowH: dense ? 'h-[21px]' : comfy ? 'h-[29px]' : 'h-[25px]',
        nameText: fontSm ? 'text-[9px]' : fontLg ? 'text-[11px]' : 'text-[10px]',
        cellText: fontSm ? 'text-[9px]' : fontLg ? 'text-[11px]' : 'text-[10px]',
        dayNumText: 'text-[10px]',
        weekdayText: 'text-[8px]',
        groupText: 'text-[8.5px]',
      };
    }
    if (zoom === 'compact') {
      const grupPx = showGroupColumn ? 24 : 0;
      const siraPx = 26;
      const namePx = 124;
      return {
        grupPx,
        siraPx,
        namePx,
        dayMinPx: 24,
        grupW: 'w-[24px]',
        siraW: 'w-[26px]',
        siraLeft: showGroupColumn ? 'left-[24px]' : 'left-0',
        nameLeft: showGroupColumn ? 'left-[50px]' : 'left-[26px]',
        nameW: 'w-[124px]',
        numRowH: 'h-[22px]',
        wdTop: 'top-[22px]',
        headerH: 'h-[58px]',
        rowH: dense ? 'h-[22px]' : comfy ? 'h-[31px]' : 'h-[26px]',
        nameText: fontSm ? 'text-[9px]' : fontLg ? 'text-[11px]' : 'text-[10px]',
        cellText: fontSm ? 'text-[9.5px]' : fontLg ? 'text-[11.5px]' : 'text-[10.5px]',
        dayNumText: 'text-[10px]',
        weekdayText: 'text-[8px]',
        groupText: 'text-[8.5px]',
      };
    }
    if (zoom === 'large') {
      const grupPx = showGroupColumn ? 30 : 0;
      const siraPx = 34;
      const namePx = 176;
      return {
        grupPx,
        siraPx,
        namePx,
        dayMinPx: 36,
        grupW: 'w-[30px]',
        siraW: 'w-[34px]',
        siraLeft: showGroupColumn ? 'left-[30px]' : 'left-0',
        nameLeft: showGroupColumn ? 'left-[64px]' : 'left-[34px]',
        nameW: 'w-[176px]',
        numRowH: 'h-[28px]',
        wdTop: 'top-[28px]',
        headerH: 'h-[80px]',
        rowH: dense ? 'h-[30px]' : comfy ? 'h-[44px]' : 'h-[36px]',
        nameText: fontSm ? 'text-[11px]' : fontLg ? 'text-[13.5px]' : 'text-[12px]',
        cellText: fontSm ? 'text-[11.5px]' : fontLg ? 'text-[14.5px]' : 'text-[13px]',
        dayNumText: 'text-[12px]',
        weekdayText: 'text-[9.5px]',
        groupText: 'text-[10px]',
      };
    }
    const grupPx = showGroupColumn ? 26 : 0;
    const siraPx = 30;
    const namePx = 148;
    return {
      grupPx,
      siraPx,
      namePx,
      dayMinPx: 30,
      grupW: 'w-[26px]',
      siraW: 'w-[30px]',
      siraLeft: showGroupColumn ? 'left-[26px]' : 'left-0',
      nameLeft: showGroupColumn ? 'left-[56px]' : 'left-[30px]',
      nameW: 'w-[148px]',
      numRowH: 'h-[24px]',
      wdTop: 'top-[24px]',
      headerH: 'h-[70px]',
      rowH: dense ? 'h-[25px]' : comfy ? 'h-[38px]' : 'h-[31px]',
      nameText: fontSm ? 'text-[10px]' : fontLg ? 'text-[12px]' : 'text-[11px]',
      cellText: fontSm ? 'text-[10.5px]' : fontLg ? 'text-[13px]' : 'text-[11.5px]',
      dayNumText: 'text-[11px]',
      weekdayText: 'text-[8.5px]',
      groupText: 'text-[9px]',
    };
  }, [zoom, showGroupColumn, tablePrefs.rowDensity, tablePrefs.fontScale]);

  const minTableWidthPx = useMemo(() => {
    const effectiveNamePx = isTableEditMode
      ? Math.max(sizeConfig.namePx, 236)
      : isRowOrderMode
      ? Math.max(sizeConfig.namePx, 192)
      : sizeConfig.namePx;
    const totalsPx = tablePrefs.showTotalsColumn ? 56 : 0;
    return sizeConfig.grupPx + sizeConfig.siraPx + effectiveNamePx + days.length * sizeConfig.dayMinPx + totalsPx;
  }, [sizeConfig, isTableEditMode, isRowOrderMode, tablePrefs.showTotalsColumn, days.length]);

  // Measure viewport and untransformed table sheet dimensions so 'overview' fills width cleanly & adapts on rotation
  useLayoutEffect(() => {
    const vp = tableViewportRef.current;
    const sheet = sheetContentRef.current;
    if (!vp) return;

    let orientTimer: number | null = null;
    const measure = () => {
      // Never recalculate viewport/scale while finger is actively drag-selecting cells
      if (isDragSelectingRef.current) return;
      const cs = window.getComputedStyle(vp);
      const padX = (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0);
      const padY = (parseFloat(cs.paddingTop) || 0) + (parseFloat(cs.paddingBottom) || 0);
      const vpW = Math.max(0, Math.floor(vp.clientWidth - padX));
      const vpH = Math.max(0, Math.floor(vp.clientHeight - padY));
      if (vpW > 0 && vpH > 0) {
        setViewportBox((prev) =>
          prev.width === vpW && prev.height === vpH ? prev : { width: vpW, height: vpH }
        );
      }
      if (sheet) {
        const natW = sheet.offsetWidth;
        const natH = sheet.offsetHeight;
        if (natW > 0 && natH > 0) {
          setSheetNaturalBox((prev) =>
            prev.width === natW && prev.height === natH ? prev : { width: natW, height: natH }
          );
        }
      }
    };

    const handleOrientationOrResize = () => {
      measure();
      if (orientTimer !== null) window.clearTimeout(orientTimer);
      orientTimer = window.setTimeout(() => {
        measure();
      }, 160);
    };

    measure();
    const ro = new ResizeObserver(() => measure());
    ro.observe(vp);
    if (sheet) ro.observe(sheet);
    window.addEventListener('orientationchange', handleOrientationOrResize);
    window.addEventListener('resize', handleOrientationOrResize);
    return () => {
      ro.disconnect();
      window.removeEventListener('orientationchange', handleOrientationOrResize);
      window.removeEventListener('resize', handleOrientationOrResize);
      if (orientTimer !== null) window.clearTimeout(orientTimer);
    };
  }, [
    zoom,
    rows.length,
    days.length,
    rosterMode,
    tablePrefs.rowDensity,
    tablePrefs.fontScale,
    tablePrefs.showTotalsColumn,
    tablePrefs.showLegend,
    isTableEditMode,
    isRowOrderMode,
    showCustomizePanel,
    showAdminLivePanel,
    externalShowLivePanel,
    desktopWorkspaceMode,
    isVisible,
    renderedBottomMode,
    isDragSelecting,
    embeddedAsAdminHome,
    showAdminWelcome,
  ]);

  const overviewMetrics = useMemo(() => {
    if (zoom !== 'overview' || viewportBox.width <= 0 || viewportBox.height <= 0) {
      return { scale: 1, sheetWidthPx: null as number | null };
    }
    const availW = Math.max(120, viewportBox.width - 6);
    const availH = Math.max(120, viewportBox.height - 6);
    const sheetChromeX = 24;
    const minNaturalW = minTableWidthPx + sheetChromeX;
    const natH = sheetNaturalBox.height > 0 ? sheetNaturalBox.height : 0;

    // On wide landscape viewports (tablet landscape & desktop), prioritize crisp full-width readability
    // with vertical scrolling when rows exceed a short landscape height, rather than crushing the entire
    // table horizontally into a tiny centered strip.
    const isLandscapeWide = availW >= 640 && availW > availH;
    const sheetWidthPx = availW >= minNaturalW ? Math.floor(availW) : minNaturalW;
    const scaleX = Math.min(1, availW / sheetWidthPx);
    const scaleY = natH > 0 ? Math.min(1, availH / natH) : 1;

    const rawScale = isLandscapeWide
      ? scaleY >= scaleX * 0.88
        ? Math.min(scaleX, scaleY)
        : scaleX
      : Math.min(scaleX, scaleY);

    const scale = Math.max(0.24, Math.min(1, Number(rawScale.toFixed(4))));

    return { scale, sheetWidthPx };
  }, [zoom, viewportBox.width, viewportBox.height, sheetNaturalBox.height, minTableWidthPx]);

  const overviewScale = overviewMetrics.scale;

  // Compute exact viewport-origin-aware scroll geometry so scaling anchors cleanly to focal point (viewport center by default)
  const getZoomSheetGeometry = useCallback(
    (vp: HTMLDivElement, mult: number) => {
      const cs = window.getComputedStyle(vp);
      const padL = parseFloat(cs.paddingLeft) || 0;
      const padR = parseFloat(cs.paddingRight) || 0;
      const padT = parseFloat(cs.paddingTop) || 0;
      const padB = parseFloat(cs.paddingBottom) || 0;
      const vpW = vp.clientWidth;
      const vpH = vp.clientHeight;
      const baseScale = zoom === 'overview' ? overviewScale : 1;
      const baseW =
        zoom === 'overview' && overviewMetrics.sheetWidthPx
          ? overviewMetrics.sheetWidthPx
          : sheetNaturalBox.width || sheetContentRef.current?.offsetWidth || 0;
      const baseH = sheetNaturalBox.height || sheetContentRef.current?.offsetHeight || 0;
      const effectiveScale = Math.max(0.1, baseScale * mult);
      const scaledW = Math.ceil(baseW * effectiveScale);
      const scaledH = Math.ceil(baseH * effectiveScale);
      const originX = padL + Math.max(0, (vpW - padL - padR - scaledW) / 2);
      const originY = padT + Math.max(0, (vpH - padT - padB - scaledH) / 2);
      const maxScrollX = Math.max(0, padL + scaledW + padR - vpW);
      const maxScrollY = Math.max(0, padT + scaledH + padB - vpH);
      return {
        vpW,
        vpH,
        effectiveScale,
        originX,
        originY,
        maxScrollX,
        maxScrollY,
      };
    },
    [zoom, overviewScale, overviewMetrics.sheetWidthPx, sheetNaturalBox.width, sheetNaturalBox.height]
  );

  // Keep left personnel names (GRUP, #, PERSONEL ADI SOYADI) and top day headers pinned via GPU translate3d while zoomed
  const syncPinnedTableAxes = useCallback(() => {
    const vp = tableViewportRef.current;
    const wrapper = sheetWrapperRef.current;
    const sheet = sheetContentRef.current;
    const tbl = rosterTableRef.current;
    if (!vp || !wrapper || !sheet) return;

    const isNativeSticky = zoom !== 'overview' && Math.abs(pinchMultiplierRef.current - 1) <= 0.01;
    if (isNativeSticky || !tbl) {
      sheet.style.setProperty('--roster-sticky-x', '0px');
      sheet.style.setProperty('--roster-sticky-y', '0px');
      sheet.dataset.scrolledX = vp.scrollLeft > 2 ? '1' : '0';
      return;
    }

    const baseScale = zoom === 'overview' ? overviewScale : 1;
    const scale = Math.max(0.1, baseScale * (pinchMultiplierRef.current || 1));
    const tableLeftInScroll = wrapper.offsetLeft + tbl.offsetLeft * scale;
    const tableTopInScroll = wrapper.offsetTop + tbl.offsetTop * scale;

    const hiddenLeftScreenPx = Math.max(0, vp.scrollLeft - tableLeftInScroll);
    const hiddenTopScreenPx = Math.max(0, vp.scrollTop - tableTopInScroll);

    const maxStickyX = Math.max(0, tbl.offsetWidth - 180);
    const maxStickyY = Math.max(0, tbl.offsetHeight - 90);

    const stickyX = Math.min(maxStickyX, hiddenLeftScreenPx / scale);
    const stickyY = Math.min(maxStickyY, hiddenTopScreenPx / scale);

    sheet.style.setProperty('--roster-sticky-x', `${stickyX.toFixed(2)}px`);
    sheet.style.setProperty('--roster-sticky-y', `${stickyY.toFixed(2)}px`);
    sheet.dataset.scrolledX = hiddenLeftScreenPx > 2 ? '1' : '0';
  }, [zoom, overviewScale]);

  const applyProportionalZoom = useCallback(
    (targetMult: number, focalOverride?: { x: number; y: number }) => {
      const clamped = Math.max(
        MIN_ZOOM_MULT,
        Math.min(MAX_ZOOM_MULT, Number(targetMult.toFixed(2)))
      );
      const nextMult = clamped < 1.03 ? MIN_ZOOM_MULT : clamped;
      const prevMult = pinchMultiplierRef.current || 1;
      const vp = tableViewportRef.current;

      if (zoom !== 'overview') {
        setZoom('overview');
      }

      if (vp && Math.abs(nextMult - prevMult) > 0.005) {
        if (nextMult <= 1.005) {
          pendingScrollAdjustRef.current = { scrollLeft: 0, scrollTop: 0 };
        } else {
          const prevGeo = getZoomSheetGeometry(vp, prevMult);
          const nextGeo = getZoomSheetGeometry(vp, nextMult);
          const focalX = focalOverride ? focalOverride.x : prevGeo.vpW / 2;
          const focalY = focalOverride ? focalOverride.y : prevGeo.vpH / 2;

          // Map viewport focal point into unscaled sheet coordinates, then re-project at next scale
          const sheetX = (vp.scrollLeft + focalX - prevGeo.originX) / prevGeo.effectiveScale;
          const sheetY = (vp.scrollTop + focalY - prevGeo.originY) / prevGeo.effectiveScale;

          const nextScrollLeft = Math.max(
            0,
            Math.min(nextGeo.maxScrollX, nextGeo.originX + sheetX * nextGeo.effectiveScale - focalX)
          );
          const nextScrollTop = Math.max(
            0,
            Math.min(nextGeo.maxScrollY, nextGeo.originY + sheetY * nextGeo.effectiveScale - focalY)
          );

          pendingScrollAdjustRef.current = {
            scrollLeft: nextScrollLeft,
            scrollTop: nextScrollTop,
          };
        }
      }

      pinchMultiplierRef.current = nextMult;
      setPinchMultiplier(nextMult);
    },
    [zoom, getZoomSheetGeometry, MIN_ZOOM_MULT, MAX_ZOOM_MULT]
  );

  const cycleZoom = useCallback(
    (dir: 1 | -1) => {
      const current = zoom === 'overview' ? pinchMultiplierRef.current : 1;
      const lastBaseStep = PROPORTIONAL_ZOOM_STEPS[PROPORTIONAL_ZOOM_STEPS.length - 1];
      if (dir > 0) {
        const nextBaseStep = PROPORTIONAL_ZOOM_STEPS.find((s) => s > current + 0.025);
        if (nextBaseStep !== undefined) {
          applyProportionalZoom(nextBaseStep);
        } else {
          const nextStep = Math.min(
            MAX_ZOOM_MULT,
            Math.floor((current + 0.025) / 0.25) * 0.25 + 0.25
          );
          applyProportionalZoom(Number(nextStep.toFixed(2)));
        }
      } else {
        if (current > lastBaseStep + 0.025) {
          const prevStep = Math.ceil((current - 0.025) / 0.25) * 0.25 - 0.25;
          applyProportionalZoom(Math.max(lastBaseStep, Number(prevStep.toFixed(2))));
        } else {
          const prevSteps = PROPORTIONAL_ZOOM_STEPS.filter((s) => s < current - 0.025);
          applyProportionalZoom(
            prevSteps.length > 0 ? prevSteps[prevSteps.length - 1] : MIN_ZOOM_MULT
          );
        }
      }
    },
    [zoom, applyProportionalZoom, MIN_ZOOM_MULT, MAX_ZOOM_MULT]
  );

  // Sync pinchMultiplierRef, commit viewport-centered scroll offset, and update pinned axes right after paint
  useLayoutEffect(() => {
    pinchMultiplierRef.current = pinchMultiplier;
    const pending = pendingScrollAdjustRef.current;
    const vp = tableViewportRef.current;
    if (pending && vp) {
      const liveMaxX = Math.max(0, vp.scrollWidth - vp.clientWidth);
      const liveMaxY = Math.max(0, vp.scrollHeight - vp.clientHeight);
      vp.scrollLeft = Math.max(0, Math.min(liveMaxX, pending.scrollLeft));
      vp.scrollTop = Math.max(0, Math.min(liveMaxY, pending.scrollTop));
      pendingScrollAdjustRef.current = null;
    } else if (vp && zoom === 'overview' && pinchMultiplier <= 1.01) {
      const liveMaxX = Math.max(0, vp.scrollWidth - vp.clientWidth);
      if (liveMaxX <= 2 && vp.scrollLeft !== 0) {
        vp.scrollLeft = 0;
      }
    }
    syncPinnedTableAxes();
  }, [
    pinchMultiplier,
    overviewScale,
    viewportBox.width,
    viewportBox.height,
    sheetNaturalBox.width,
    sheetNaturalBox.height,
    syncPinnedTableAxes,
  ]);

  // Passive scroll listener keeps pinned left personnel names & top day headers locked at 60fps with zero React re-renders
  useEffect(() => {
    const vp = tableViewportRef.current;
    if (!vp) return;
    const onScroll = () => syncPinnedTableAxes();
    vp.addEventListener('scroll', onScroll, { passive: true });
    syncPinnedTableAxes();
    return () => vp.removeEventListener('scroll', onScroll);
  }, [syncPinnedTableAxes, showAdminWelcome]);

  // Native two-finger pinch-to-zoom & Ctrl/trackpad wheel zoom (unrestricted upper zoom with viewport-anchored math)
  useEffect(() => {
    const vp = tableViewportRef.current;
    if (!vp) return;

    const handleTouchStart = (e: TouchEvent) => {
      if (e.touches.length < 2) return;

      // Immediately cancel any single-finger press-and-hold bulk selection so pinch never conflicts
      if (holdTimerRef.current !== null) {
        window.clearTimeout(holdTimerRef.current);
        holdTimerRef.current = null;
      }
      pointerStartRef.current = null;
      if (isDragSelectingRef.current) {
        isDragSelectingRef.current = false;
        setIsDragSelecting(false);
        dragAnchorRef.current = null;
        lastDragTargetRef.current = null;
        dragScrollLockRef.current = null;
        dragPointerTypeRef.current = '';
      }
      if (pinchReleaseTimerRef.current !== null) {
        window.clearTimeout(pinchReleaseTimerRef.current);
        pinchReleaseTimerRef.current = null;
      }

      isPinchingRef.current = true;
      suppressNextClickRef.current = true;

      const t1 = e.touches[0];
      const t2 = e.touches[1];
      const startDist = Math.max(12, Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY));
      const startMult = pinchMultiplierRef.current;
      const rect = vp.getBoundingClientRect();
      const midX = (t1.clientX + t2.clientX) / 2 - rect.left;
      const midY = (t1.clientY + t2.clientY) / 2 - rect.top;
      const startGeo = getZoomSheetGeometry(vp, startMult);

      pinchSessionRef.current = {
        startDist,
        startMult,
        contentX: (vp.scrollLeft + midX - startGeo.originX) / startGeo.effectiveScale,
        contentY: (vp.scrollTop + midY - startGeo.originY) / startGeo.effectiveScale,
      };
    };

    const handleTouchMove = (e: TouchEvent) => {
      if (e.touches.length !== 2 || !pinchSessionRef.current) return;
      e.preventDefault();

      const t1 = e.touches[0];
      const t2 = e.touches[1];
      const curDist = Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);
      const session = pinchSessionRef.current;

      const rawMult = session.startMult * (curDist / session.startDist);
      const nextMult = Math.max(MIN_ZOOM_MULT, Math.min(MAX_ZOOM_MULT, Number(rawMult.toFixed(3))));

      const rect = vp.getBoundingClientRect();
      const midX = (t1.clientX + t2.clientX) / 2 - rect.left;
      const midY = (t1.clientY + t2.clientY) / 2 - rect.top;
      const nextGeo = getZoomSheetGeometry(vp, nextMult);

      pendingScrollAdjustRef.current = {
        scrollLeft: Math.max(
          0,
          Math.min(nextGeo.maxScrollX, nextGeo.originX + session.contentX * nextGeo.effectiveScale - midX)
        ),
        scrollTop: Math.max(
          0,
          Math.min(nextGeo.maxScrollY, nextGeo.originY + session.contentY * nextGeo.effectiveScale - midY)
        ),
      };
      pinchMultiplierRef.current = nextMult;
      setPinchMultiplier(nextMult);
    };

    const handleTouchEnd = (e: TouchEvent) => {
      if (e.touches.length < 2) {
        pinchSessionRef.current = null;
        if (isPinchingRef.current) {
          if (Math.abs(pinchMultiplierRef.current - 1) < 0.03) {
            pendingScrollAdjustRef.current = { scrollLeft: 0, scrollTop: 0 };
            pinchMultiplierRef.current = 1;
            setPinchMultiplier(1);
          }
          pinchReleaseTimerRef.current = window.setTimeout(() => {
            isPinchingRef.current = false;
            suppressNextClickRef.current = false;
            pinchReleaseTimerRef.current = null;
          }, 140);
        }
      }
    };

    const handleWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();

      const prevMult = pinchMultiplierRef.current;
      const factor = Math.exp(-e.deltaY * 0.004);
      const rawNext = prevMult * factor;
      const clamped = Math.max(MIN_ZOOM_MULT, Math.min(MAX_ZOOM_MULT, Number(rawNext.toFixed(3))));
      const nextMult = Math.abs(clamped - 1) < 0.02 ? 1 : clamped;

      const rect = vp.getBoundingClientRect();
      const focalX = e.clientX - rect.left;
      const focalY = e.clientY - rect.top;
      const prevGeo = getZoomSheetGeometry(vp, prevMult);
      const nextGeo = getZoomSheetGeometry(vp, nextMult);
      const sheetX = (vp.scrollLeft + focalX - prevGeo.originX) / prevGeo.effectiveScale;
      const sheetY = (vp.scrollTop + focalY - prevGeo.originY) / prevGeo.effectiveScale;

      pendingScrollAdjustRef.current =
        nextMult <= 1.005
          ? { scrollLeft: 0, scrollTop: 0 }
          : {
              scrollLeft: Math.max(
                0,
                Math.min(nextGeo.maxScrollX, nextGeo.originX + sheetX * nextGeo.effectiveScale - focalX)
              ),
              scrollTop: Math.max(
                0,
                Math.min(nextGeo.maxScrollY, nextGeo.originY + sheetY * nextGeo.effectiveScale - focalY)
              ),
            };
      pinchMultiplierRef.current = nextMult;
      setPinchMultiplier(nextMult);
    };

    vp.addEventListener('touchstart', handleTouchStart, { passive: true });
    vp.addEventListener('touchmove', handleTouchMove, { passive: false });
    vp.addEventListener('touchend', handleTouchEnd, { passive: true });
    vp.addEventListener('touchcancel', handleTouchEnd, { passive: true });
    vp.addEventListener('wheel', handleWheel, { passive: false });

    return () => {
      if (pinchReleaseTimerRef.current !== null) {
        window.clearTimeout(pinchReleaseTimerRef.current);
        pinchReleaseTimerRef.current = null;
      }
      vp.removeEventListener('touchstart', handleTouchStart);
      vp.removeEventListener('touchmove', handleTouchMove);
      vp.removeEventListener('touchend', handleTouchEnd);
      vp.removeEventListener('touchcancel', handleTouchEnd);
      vp.removeEventListener('wheel', handleWheel);
    };
  }, [zoom, getZoomSheetGeometry, MIN_ZOOM_MULT, MAX_ZOOM_MULT, showAdminWelcome]);

  // Horizontal swipe on the roster sheet switches to previous / next month
  // (Works freely at 1.0x fit view, and as clean edge-pull when zoomed in so panning stays natural)
  useEffect(() => {
    const vp = tableViewportRef.current;
    if (!vp) return;

    const resetSwipe = () => {
      swipeSessionRef.current = null;
      setMonthSwipeOffset(0);
    };

    const onSwipeStart = (e: TouchEvent) => {
      if (e.touches.length !== 1) {
        resetSwipe();
        return;
      }
      if (
        isPinchingRef.current ||
        isDragSelectingRef.current ||
        multiSelectModeRef.current ||
        isTableEditModeRef.current
      ) {
        resetSwipe();
        return;
      }
      const targetEl = e.target as HTMLElement | null;
      if (targetEl && targetEl.closest('input, select, textarea')) {
        resetSwipe();
        return;
      }

      const maxScrollLeft = Math.max(0, vp.scrollWidth - vp.clientWidth);
      const isScrollableX = maxScrollLeft > 8;
      let eligibleDir: 'both' | 'prev' | 'next' | 'none' = 'both';
      if (isScrollableX) {
        const atLeft = vp.scrollLeft <= 6;
        const atRight = vp.scrollLeft >= maxScrollLeft - 6;
        if (atLeft && atRight) {
          eligibleDir = 'both';
        } else if (atLeft) {
          eligibleDir = 'prev';
        } else if (atRight) {
          eligibleDir = 'next';
        } else {
          eligibleDir = 'none';
        }
      }

      const t = e.touches[0];
      swipeSessionRef.current = {
        startX: t.clientX,
        startY: t.clientY,
        startTime: Date.now(),
        isScrollableX,
        eligibleDir,
        lockedAxis: 'none',
        lastDx: 0,
      };
    };

    const onSwipeMove = (e: TouchEvent) => {
      const s = swipeSessionRef.current;
      if (!s) return;
      if (
        e.touches.length !== 1 ||
        isPinchingRef.current ||
        isDragSelectingRef.current ||
        multiSelectModeRef.current
      ) {
        resetSwipe();
        return;
      }

      const t = e.touches[0];
      const dx = t.clientX - s.startX;
      const dy = t.clientY - s.startY;

      if (s.lockedAxis === 'none') {
        if (Math.hypot(dx, dy) < 12) return;
        const isHorizontal = Math.abs(dx) > Math.abs(dy) * 1.25;
        if (!isHorizontal) {
          s.lockedAxis = 'y';
          return;
        }
        const canMoveThisWay =
          (dx > 0 && (s.eligibleDir === 'both' || s.eligibleDir === 'prev')) ||
          (dx < 0 && (s.eligibleDir === 'both' || s.eligibleDir === 'next'));
        if (!canMoveThisWay) {
          s.lockedAxis = 'y';
          return;
        }
        s.lockedAxis = 'x';
        // Cancel cell press-and-hold timer immediately so swiping never triggers multi-select
        if (holdTimerRef.current !== null) {
          window.clearTimeout(holdTimerRef.current);
          holdTimerRef.current = null;
        }
        pointerStartRef.current = null;
      }

      if (s.lockedAxis === 'x') {
        if (
          s.isScrollableX &&
          ((s.eligibleDir === 'prev' && dx < -4) || (s.eligibleDir === 'next' && dx > 4))
        ) {
          resetSwipe();
          return;
        }
        e.preventDefault();
        s.lastDx = dx;
        const clampedVisual = Math.max(-54, Math.min(54, Math.round(dx * 0.35)));
        setMonthSwipeOffset(clampedVisual);
      }
    };

    const onSwipeEnd = () => {
      const s = swipeSessionRef.current;
      if (!s) return;
      if (s.lockedAxis === 'x') {
        const elapsed = Date.now() - s.startTime;
        const baseThreshold = s.isScrollableX ? 72 : 52;
        const isQuickFlick = !s.isScrollableX && elapsed < 260 && Math.abs(s.lastDx) >= 36;
        const shouldSwitchNext =
          (s.lastDx <= -baseThreshold || (isQuickFlick && s.lastDx < 0)) &&
          (s.eligibleDir === 'both' || s.eligibleDir === 'next');
        const shouldSwitchPrev =
          (s.lastDx >= baseThreshold || (isQuickFlick && s.lastDx > 0)) &&
          (s.eligibleDir === 'both' || s.eligibleDir === 'prev');

        if (shouldSwitchNext || shouldSwitchPrev) {
          suppressNextClickRef.current = true;
          if (swipeClickTimerRef.current !== null) {
            window.clearTimeout(swipeClickTimerRef.current);
          }
          swipeClickTimerRef.current = window.setTimeout(() => {
            suppressNextClickRef.current = false;
            swipeClickTimerRef.current = null;
          }, 180);

          if (shouldSwitchNext) {
            handleNextMonthRef.current();
          } else {
            handlePrevMonthRef.current();
          }
        }
      }
      resetSwipe();
    };

    vp.addEventListener('touchstart', onSwipeStart, { passive: true });
    vp.addEventListener('touchmove', onSwipeMove, { passive: false });
    vp.addEventListener('touchend', onSwipeEnd, { passive: true });
    vp.addEventListener('touchcancel', onSwipeEnd, { passive: true });

    return () => {
      if (swipeClickTimerRef.current !== null) {
        window.clearTimeout(swipeClickTimerRef.current);
        swipeClickTimerRef.current = null;
      }
      vp.removeEventListener('touchstart', onSwipeStart);
      vp.removeEventListener('touchmove', onSwipeMove);
      vp.removeEventListener('touchend', onSwipeEnd);
      vp.removeEventListener('touchcancel', onSwipeEnd);
    };
  }, [showAdminWelcome]);

  // Monthly shift count & total hours per row (for optional Totals column & PNG export)
  const rowTotalsMap = useMemo(() => {
    const [dayDurH, nightDurH] = getShiftDurations(settings);
    const map: Record<string, { shifts: number; hours: number }> = {};
    for (const row of rows) {
      const cells = cellMatrixByRow[row.rowKey] || [];
      let shifts = 0;
      let hours = 0;
      for (const c of cells) {
        if (!c || c.variant === 'leave' || c.variant === 'cleared' || c.variant === 'swap-out') {
          continue;
        }
        if (c.code === '24') {
          shifts += 1;
          hours += 24;
        } else if (c.code === 'S') {
          shifts += 1;
          hours += dayDurH;
        } else if (c.code === 'A') {
          shifts += 1;
          hours += nightDurH;
        }
      }
      map[row.rowKey] = { shifts, hours: Math.round(hours) };
    }
    return map;
  }, [rows, cellMatrixByRow, settings]);

  // Helper: in personnel view, each personnel member can only submit requests on their own row
  const isOwnRosterRow = useCallback(
    (row: RosterRow): boolean => {
      if (isAdminBureauMode) return true;
      if (row.isCurrentUser) return true;
      const myName = (matchedActivePersonnel?.name || cleanActiveProfile || '').trim();
      if (myName && row.personName) {
        return isSamePersonTR(row.personName, myName);
      }
      return row.groupIdx === myGroupIdx;
    },
    [isAdminBureauMode, matchedActivePersonnel, cleanActiveProfile, myGroupIdx]
  );

  // Compute rectangular multi-cell selection set between two grid coordinates
  const buildRectSelectionSet = useCallback(
    (r1: number, d1: number, r2: number, d2: number): Set<string> => {
      const minR = Math.max(0, Math.min(r1, r2));
      const maxR = Math.min(rows.length - 1, Math.max(r1, r2));
      const minD = Math.max(0, Math.min(d1, d2));
      const maxD = Math.min(days.length - 1, Math.max(d1, d2));
      const next = new Set<string>();
      for (let r = minR; r <= maxR; r++) {
        const rowObj = rows[r];
        if (!rowObj) continue;
        if (!isAdminBureauMode && !isOwnRosterRow(rowObj)) continue;
        for (let d = minD; d <= maxD; d++) {
          next.add(`${rowObj.rowKey}::${d}`);
        }
      }
      return next;
    },
    [rows, days.length, isAdminBureauMode, isOwnRosterRow]
  );

  const clearHoldTimer = useCallback(() => {
    if (holdTimerRef.current !== null) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
  }, []);

  const lockViewportScrollForDrag = useCallback(() => {
    const vp = tableViewportRef.current;
    if (vp) {
      dragScrollLockRef.current = { left: vp.scrollLeft, top: vp.scrollTop };
    }
    swipeSessionRef.current = null;
    setMonthSwipeOffset(0);
  }, []);

  // Global pointer & touch tracking for rock-solid, zero-shift press-and-hold drag multi-cell selection
  useEffect(() => {
    const vp = tableViewportRef.current;

    const updateDragSelectionAtPoint = (clientX: number, clientY: number) => {
      if (!isDragSelectingRef.current || !dragAnchorRef.current) return;
      const el = document.elementFromPoint(clientX, clientY);
      const cellEl = el?.closest<HTMLElement>('[data-roster-row][data-roster-day]');
      if (!cellEl) return;
      const rAttr = Number(cellEl.dataset.rosterRow);
      const dAttr = Number(cellEl.dataset.rosterDay);
      if (!Number.isFinite(rAttr) || !Number.isFinite(dAttr)) return;
      const prevTarget = lastDragTargetRef.current;
      if (prevTarget && prevTarget.rowIdx === rAttr && prevTarget.dayIdx === dAttr) return;
      lastDragTargetRef.current = { rowIdx: rAttr, dayIdx: dAttr };
      const anchor = dragAnchorRef.current;
      setSelectedCellKeys(buildRectSelectionSet(anchor.rowIdx, anchor.dayIdx, rAttr, dAttr));
    };

    const finishDragSelection = () => {
      clearHoldTimer();
      pointerStartRef.current = null;
      dragScrollLockRef.current = null;
      dragPointerTypeRef.current = '';
      lastDragTargetRef.current = null;
      if (isDragSelectingRef.current) {
        isDragSelectingRef.current = false;
        setIsDragSelecting(false);
        dragAnchorRef.current = null;
      }
    };

    const handlePointerMove = (e: PointerEvent) => {
      if (pointerStartRef.current && !isDragSelectingRef.current) {
        const dx = e.clientX - pointerStartRef.current.x;
        const dy = e.clientY - pointerStartRef.current.y;
        if (Math.hypot(dx, dy) > 10) {
          clearHoldTimer();
          pointerStartRef.current = null;
        }
      }
      if (!isDragSelectingRef.current || !dragAnchorRef.current) return;
      // On touch, handleTouchMove drives selection directly so native scroll prevention & coordinates stay synced
      if (e.pointerType === 'touch') return;
      updateDragSelectionAtPoint(e.clientX, e.clientY);
    };

    const handleTouchMove = (e: TouchEvent) => {
      if (pointerStartRef.current && !isDragSelectingRef.current && e.touches.length === 1) {
        const t = e.touches[0];
        const dx = t.clientX - pointerStartRef.current.x;
        const dy = t.clientY - pointerStartRef.current.y;
        if (Math.hypot(dx, dy) > 10) {
          clearHoldTimer();
          pointerStartRef.current = null;
        }
      }
      if (!isDragSelectingRef.current) return;
      if (e.cancelable) {
        e.preventDefault();
      }
      if (e.touches.length === 1 && dragAnchorRef.current) {
        const t = e.touches[0];
        updateDragSelectionAtPoint(t.clientX, t.clientY);
      }
    };

    const handleViewportScrollGuard = () => {
      if (!vp || !isDragSelectingRef.current || !dragScrollLockRef.current) return;
      const { left, top } = dragScrollLockRef.current;
      if (vp.scrollLeft !== left) vp.scrollLeft = left;
      if (vp.scrollTop !== top) vp.scrollTop = top;
    };

    const handlePointerCancel = (e: PointerEvent) => {
      // Mobile browsers often fire pointercancel right as touch moves even when touchmove prevents scroll;
      // keep touch drag alive until touchend/touchcancel fires.
      if (
        isDragSelectingRef.current &&
        (e.pointerType === 'touch' || dragPointerTypeRef.current === 'touch')
      ) {
        return;
      }
      finishDragSelection();
    };

    const handleTouchEndOrCancel = (e: TouchEvent) => {
      if (e.touches.length === 0) {
        finishDragSelection();
      }
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('touchmove', handleTouchMove, { passive: false, capture: true });
    window.addEventListener('pointerup', finishDragSelection);
    window.addEventListener('pointercancel', handlePointerCancel);
    window.addEventListener('touchend', handleTouchEndOrCancel);
    window.addEventListener('touchcancel', handleTouchEndOrCancel);
    vp?.addEventListener('scroll', handleViewportScrollGuard, { passive: true });
    return () => {
      clearHoldTimer();
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('touchmove', handleTouchMove, { capture: true });
      window.removeEventListener('pointerup', finishDragSelection);
      window.removeEventListener('pointercancel', handlePointerCancel);
      window.removeEventListener('touchend', handleTouchEndOrCancel);
      window.removeEventListener('touchcancel', handleTouchEndOrCancel);
      vp?.removeEventListener('scroll', handleViewportScrollGuard);
    };
  }, [buildRectSelectionSet, clearHoldTimer, showAdminWelcome]);

  const handleCellPointerDown = (
    e: React.PointerEvent<HTMLTableCellElement>,
    rIdx: number,
    dIdx: number
  ) => {
    if (isPinchingRef.current) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    clearHoldTimer();
    const rowObj = rows[rIdx];
    if (!rowObj) return;

    dragPointerTypeRef.current = e.pointerType;

    if (multiSelectMode) {
      if (!isAdminBureauMode && !isOwnRosterRow(rowObj)) {
        onTriggerToast?.(
          'Yalnızca Kendi Satırınız',
          'Çoklu gün seçimi yalnızca kendi vardiya satırınızda yapılabilir.'
        );
        return;
      }
      // Immediate zero-shift drag-selection when Bulk Select mode is toggled ON
      lockViewportScrollForDrag();
      dragAnchorRef.current = { rowIdx: rIdx, dayIdx: dIdx };
      lastDragTargetRef.current = { rowIdx: rIdx, dayIdx: dIdx };
      isDragSelectingRef.current = true;
      setIsDragSelecting(true);
      suppressNextClickRef.current = true;
      setSelectedCellKeys(new Set([`${rowObj.rowKey}::${dIdx}`]));
      setSelectedCell({ rowKey: rowObj.rowKey, dayIndex: dIdx });
      return;
    }

    if (!isAdminBureauMode && !isOwnRosterRow(rowObj)) {
      return;
    }

    pointerStartRef.current = { rowIdx: rIdx, dayIdx: dIdx, x: e.clientX, y: e.clientY };
    holdTimerRef.current = window.setTimeout(() => {
      try {
        if (typeof navigator !== 'undefined' && navigator.vibrate) {
          navigator.vibrate(18);
        }
      } catch {
        // ignore vibration errors
      }
      lockViewportScrollForDrag();
      dragAnchorRef.current = { rowIdx: rIdx, dayIdx: dIdx };
      lastDragTargetRef.current = { rowIdx: rIdx, dayIdx: dIdx };
      isDragSelectingRef.current = true;
      suppressNextClickRef.current = true;
      setIsDragSelecting(true);
      setMultiSelectMode(true);
      setSelectedCellKeys(new Set([`${rowObj.rowKey}::${dIdx}`]));
      setSelectedCell({ rowKey: rowObj.rowKey, dayIndex: dIdx });
    }, 260);
  };

  const handleCellClick = (
    e: React.MouseEvent<HTMLTableCellElement>,
    row: RosterRow,
    rIdx: number,
    dIdx: number,
    isoDate: string
  ) => {
    if (suppressNextClickRef.current) {
      suppressNextClickRef.current = false;
      return;
    }

    if (e.shiftKey && selectedCell) {
      if (!isAdminBureauMode && !isOwnRosterRow(row)) {
        onTriggerToast?.(
          'Yalnızca Kendi Satırınız',
          'Talep işlemek için yalnızca kendi vardiya satırınızdan gün seçebilirsiniz.'
        );
        return;
      }
      const anchorR = rows.findIndex((r) => r.rowKey === selectedCell.rowKey);
      if (anchorR >= 0) {
        setMultiSelectMode(true);
        setSelectedCellKeys(buildRectSelectionSet(anchorR, selectedCell.dayIndex, rIdx, dIdx));
        return;
      }
    }

    if (e.ctrlKey || e.metaKey || multiSelectMode) {
      if (!isAdminBureauMode && !isOwnRosterRow(row)) {
        onTriggerToast?.(
          'Yalnızca Kendi Satırınız',
          'Talep işlemek için yalnızca kendi vardiya satırınızdan gün seçebilirsiniz.'
        );
        return;
      }
      const key = `${row.rowKey}::${dIdx}`;
      setSelectedCellKeys((prev) => {
        const next = new Set(prev);
        if (next.has(key)) next.delete(key);
        else next.add(key);
        return next;
      });
      setSelectedCell({ rowKey: row.rowKey, dayIndex: dIdx });
      return;
    }

    setSelectedCellKeys(new Set());
    setSelectedCell({ rowKey: row.rowKey, dayIndex: dIdx });
    setEntryStartDate(isoDate);
    if (entryRoleMode === 'admin') {
      setEntryGroupIdx(row.groupIdx);
      if (row.personName) {
        setEntryPersonName(row.personName);
      }
    }
  };

  const handleSelectEntireRow = (row: RosterRow) => {
    setMultiSelectMode(true);
    const next = new Set<string>();
    for (let d = 0; d < days.length; d++) {
      next.add(`${row.rowKey}::${d}`);
    }
    setSelectedCellKeys(next);
    setSelectedCell({ rowKey: row.rowKey, dayIndex: 0 });
  };

  const handleSelectEntireDayColumn = (dIdx: number) => {
    setMultiSelectMode(true);
    const next = new Set<string>();
    for (const row of rows) {
      next.add(`${row.rowKey}::${dIdx}`);
    }
    setSelectedCellKeys(next);
    if (rows[0]) {
      setSelectedCell({ rowKey: rows[0].rowKey, dayIndex: dIdx });
    }
  };

  const clearBulkSelection = () => {
    setSelectedCellKeys(new Set());
    setMultiSelectMode(false);
    setShowBulkNoteInput(false);
    setBulkNoteDraft('');
  };

  const selectedCellsList = useMemo(() => {
    const list: Array<{ row: RosterRow; day: (typeof days)[number]; dayIndex: number }> = [];
    if (selectedCellKeys.size === 0) return list;
    const rowByKey = new Map(rows.map((r) => [r.rowKey, r]));
    selectedCellKeys.forEach((key) => {
      const sepIdx = key.lastIndexOf('::');
      if (sepIdx < 0) return;
      const rKey = key.slice(0, sepIdx);
      const dIdx = Number(key.slice(sepIdx + 2));
      const row = rowByKey.get(rKey);
      const day = days[dIdx];
      if (row && day) {
        list.push({ row, day, dayIndex: dIdx });
      }
    });
    return list;
  }, [selectedCellKeys, rows, days]);

  const selectedUniquePeopleCount = useMemo(
    () => new Set(selectedCellsList.map((item) => item.row.rowKey)).size,
    [selectedCellsList]
  );

  const selectedUniqueDaysCount = useMemo(
    () => new Set(selectedCellsList.map((item) => item.day.isoDate)).size,
    [selectedCellsList]
  );

  const selectedDetail = useMemo(() => {
    if (!selectedCell) return null;
    const row = rows.find((r) => r.rowKey === selectedCell.rowKey);
    const day = days[selectedCell.dayIndex];
    if (!row || !day) return null;
    const state = cellMatrixByRow[row.rowKey]?.[selectedCell.dayIndex];
    if (!state) return null;
    return {
      row,
      day,
      state,
    };
  }, [selectedCell, rows, days, cellMatrixByRow]);

  // Freeze bottom bar transitions while finger is down (isDragSelecting) so the table never shifts or rescales mid-drag
  const desiredBottomMode: 'bulk' | 'single' | 'idle' =
    selectedCellsList.length > 0 && (selectedCellsList.length > 1 || multiSelectMode)
      ? 'bulk'
      : selectedDetail
      ? 'single'
      : 'idle';

  useLayoutEffect(() => {
    if (!isDragSelecting) {
      setRenderedBottomMode(desiredBottomMode);
    }
  }, [isDragSelecting, desiredBottomMode]);

  const handleOpenTableEntryModal = (
    _preferredRole?: EntryRoleMode,
    customDateRange?: { start: string; end?: string }
  ) => {
    setEntryError('');
    const effectiveRole: EntryRoleMode = isAdminBureauMode ? 'admin' : 'user';
    setEntryRoleMode(effectiveRole);

    if (effectiveRole === 'user' && !customDateRange && selectedDetail && !isOwnRosterRow(selectedDetail.row)) {
      onTriggerToast?.(
        'Yalnızca Kendi Satırınız',
        'Personel ekranında yalnızca kendi vardiya satırınıza talep işleyebilirsiniz.'
      );
      return;
    }

    if (
      effectiveRole === 'user' &&
      (entryType === 'İcap Nöbeti' ||
        entryType === 'Nöbet Boşa Çıkarma' ||
        entryType === 'Ek Nöbet' ||
        entryType === '24 Saat Nöbet')
    ) {
      setEntryType('İzin / Rapor');
      setEntryLeaveSubType('Yıllık İzin');
    }

    const fallbackISO =
      calendarYear === new Date().getFullYear() && calendarMonth === new Date().getMonth() + 1
        ? todayISO
        : `${calendarYear}-${String(calendarMonth).padStart(2, '0')}-01`;

    setEntryStartDate(
      customDateRange?.start || (selectedDetail ? selectedDetail.day.isoDate : fallbackISO)
    );
    setEntryEndDate(
      customDateRange?.end && customDateRange.end > (customDateRange.start || '')
        ? customDateRange.end
        : ''
    );
    if (selectedDetail?.state.code === 'A') {
      setEntryShiftType('AKSAM');
    } else if (selectedDetail?.state.code === 'S') {
      setEntryShiftType('GUNDUZ');
    }

    if (effectiveRole === 'user') {
      if (matchedActivePersonnel) {
        setEntryPersonName(matchedActivePersonnel.name);
        setEntryGroupIdx(matchedActivePersonnel.groupIdx);
      } else if (cleanActiveProfile) {
        setEntryPersonName(cleanActiveProfile);
        setEntryGroupIdx(myGroupIdx);
      }
    } else if (selectedDetail) {
      setEntryGroupIdx(selectedDetail.row.groupIdx);
      if (selectedDetail.row.personName) {
        setEntryPersonName(selectedDetail.row.personName);
      }
    } else if (!entryPersonName) {
      const fallbackPerson =
        matchedActivePersonnel?.name ||
        cleanActiveProfile ||
        allTablePersonnel.find((p) => p.groupIdx === myGroupIdx)?.name ||
        allTablePersonnel[0]?.name ||
        '';
      setEntryPersonName(fallbackPerson);
    }
    setShowTableEntryModal(true);
  };

  const handleSaveTableEntry = async () => {
    setEntryError('');
    const targetPerson = (entryPersonName || cleanActiveProfile || '').trim();

    if (entryRoleMode === 'admin') {
      if (!currentUser || !isAuthorizedAdmin) {
        setEntryError(
          'Yönetici olarak tüm kuruma veri girebilmek için Ana Yönetici tarafından yetkilendirilmiş Kurum Admini hesabıyla giriş yapmalısınız.'
        );
        return;
      }
      if (!activeUnit) {
        setEntryError(
          'Resmi yönetici verisi girmek için önce üstteki Kurum menüsünden bir kurum seçin veya Büro panelinden kurumunuzu yayınlayın.'
        );
        return;
      }
      if (!targetPerson) {
        setEntryError('Lütfen işlem yapılacak personeli seçin.');
        return;
      }

      setEntrySaving(true);
      try {
        const effectiveEnd =
          entryType === 'İzin / Rapor' ||
          entryType === 'İcap Nöbeti' ||
          entryType === 'Nöbet Boşa Çıkarma' ||
          entryType === '24 Saat Nöbet'
            ? entryEndDate.trim() || undefined
            : undefined;

        if (entryType === 'İzin / Rapor') {
          const leaveDates = enumerateDateRangeISO(entryStartDate, effectiveEnd);
          const conflict = findSecurityConcurrentLeaveConflict(
            leaveDates,
            targetPerson,
            activeUnitCloudNotes.length > 0 ? activeUnitCloudNotes : notes,
            settings
          );
          if (conflict) {
            setEntryError(
              `Güvenlik sisteminde bir kişi izinliyken ikinci bir kişi izin alamaz. ${conflict.conflictPerson} zaten ${conflict.conflictDates
                .slice(0, 3)
                .map(trDateFormatter)
                .join(', ')}${conflict.conflictDates.length > 3 ? ' ...' : ''} tarihlerinde izinli.`
            );
            setEntrySaving(false);
            return;
          }
        }

        if (
          entryType === 'Ek Nöbet' ||
          entryType === '24 Saat Nöbet' ||
          entryType === 'Nöbet Boşa Çıkarma' ||
          entryType === 'İzin / Rapor' ||
          entryType === 'İcap Nöbeti' ||
          entryType === 'Nöbet Değişimi'
        ) {
          const targetDates = new Set(enumerateDateRangeISO(entryStartDate, effectiveEnd));
          if (entryType === 'Nöbet Değişimi' && entrySwapTargetDate.trim()) {
            targetDates.add(entrySwapTargetDate.trim());
          }
          const conflictingCloud = activeUnitCloudNotes.filter(
            (cn) =>
              (targetDates.has(cn.date) ||
                (cn.type === 'Nöbet Değişimi' &&
                  Boolean(cn.swapTargetDate?.trim()) &&
                  targetDates.has(cn.swapTargetDate!.trim()))) &&
              isSamePersonTR(cn.personName, targetPerson) &&
              (cn.type === 'Ek Nöbet' ||
                cn.type === '24 Saat Nöbet' ||
                cn.type === 'Nöbet Boşa Çıkarma' ||
                cn.type === 'İzin / Rapor' ||
                cn.type === 'İcap Nöbeti' ||
                cn.type === 'Nöbet Değişimi')
          );
          for (const cn of conflictingCloud) {
            await deleteUnitRosterNoteFromCloud(activeUnit.id, cn.id);
          }
        }

        const effectiveEntryDesc =
          entryType === 'İzin / Rapor'
            ? entryDesc.trim()
              ? entryDesc.trim().toLowerCase().includes(entryLeaveSubType.toLowerCase())
                ? entryDesc.trim()
                : `${entryLeaveSubType} · ${entryDesc.trim()}`
              : entryLeaveSubType
            : entryDesc.trim();

        const activeEntryAttachment =
          entryType === 'İzin / Rapor' && entryLeaveSubType === 'Raporlu'
            ? entryReportPhoto
            : null;

        const addedCount = await addUnitRosterNoteRangeToCloud({
          unitId: activeUnit.id,
          startDate: entryStartDate,
          endDate: effectiveEnd,
          type: entryType,
          personName: targetPerson,
          groupIdx: entryGroupIdx,
          swapWithPerson: entryType === 'Nöbet Değişimi' ? entrySwapWithPerson.trim() : '',
          swapTargetDate: entryType === 'Nöbet Değişimi' ? entrySwapTargetDate.trim() : '',
          swapShiftType: entryShiftType,
          desc: effectiveEntryDesc,
          attachmentName: activeEntryAttachment?.attachmentName,
          attachmentType: activeEntryAttachment?.attachmentType,
          attachmentDataUrl: activeEntryAttachment?.attachmentDataUrl,
        });
        setEntryDesc('');
        setEntryEndDate('');
        setEntryReportPhoto(null);
        onInspectPersonCalendar?.(targetPerson, entryGroupIdx);
        onTriggerToast?.(
          'Yönetici Kaydı Tabloya İşlendi',
          addedCount > 1
            ? `${targetPerson} için ${addedCount} günlük ${entryType === 'İzin / Rapor' ? entryLeaveSubType : entryType} kaydı kurum tablosuna ve kişinin bireysel takvimine işlendi.`
            : `${targetPerson} için ${trDateFormatter(entryStartDate)} tarihli ${entryType === 'İzin / Rapor' ? entryLeaveSubType : entryType} kaydı kurum tablosuna işlendi.`
        );
        setShowTableEntryModal(false);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err || 'Kayıt eklenemedi.');
        setEntryError(msg);
      } finally {
        setEntrySaving(false);
      }
      return;
    }

    // Standard User (Bireysel Kullanıcı): If connected to an institution unit, send to Yönetici Onayı!
    if (activeUnit) {
      if (!targetPerson) {
        setEntryError('Yönetici onayına göndermek için lütfen işlem yapılacak personeli seçin.');
        return;
      }
      if (entryType === 'İzin / Rapor') {
        const reqDates = enumerateDateRangeISO(entryStartDate, entryEndDate.trim() || entryStartDate);
        const conflict = findSecurityConcurrentLeaveConflict(
          reqDates,
          targetPerson,
          activeUnitCloudNotes.length > 0 ? activeUnitCloudNotes : notes,
          settings
        );
        if (conflict) {
          setEntryError(
            `Güvenlik sisteminde bir kişi izinliyken ikinci bir kişi izin alamaz. ${conflict.conflictPerson} bu tarihlerde (${conflict.conflictDates
              .slice(0, 3)
              .map(trDateFormatter)
              .join(', ')}${conflict.conflictDates.length > 3 ? ' ...' : ''}) zaten izinli.`
          );
          return;
        }
      }
      setEntrySaving(true);
      try {
        const effectiveEntryDesc =
          entryType === 'İzin / Rapor'
            ? entryDesc.trim()
              ? entryDesc.trim().toLowerCase().includes(entryLeaveSubType.toLowerCase())
                ? entryDesc.trim()
                : `${entryLeaveSubType} · ${entryDesc.trim()}`
              : entryLeaveSubType
            : entryDesc.trim();
        const activeEntryAttachment =
          entryType === 'İzin / Rapor' && entryLeaveSubType === 'Raporlu'
            ? entryReportPhoto
            : null;
        await submitUnitLeaveRequestToCloud({
          unitId: activeUnit.id,
          startDate: entryStartDate,
          endDate:
            entryType === 'İzin / Rapor' ||
            entryType === 'İcap Nöbeti' ||
            entryType === 'Nöbet Boşa Çıkarma' ||
            entryType === '24 Saat Nöbet'
              ? entryEndDate.trim() || entryStartDate
              : entryStartDate,
          type: entryType === 'Görevlendirme' ? 'Not' : entryType,
          personName: targetPerson,
          groupIdx: entryGroupIdx,
          swapWithPerson: entryType === 'Nöbet Değişimi' ? entrySwapWithPerson.trim() : '',
          swapTargetDate: entryType === 'Nöbet Değişimi' ? entrySwapTargetDate.trim() : '',
          swapShiftType: entryShiftType,
          desc: effectiveEntryDesc,
          attachmentName: activeEntryAttachment?.attachmentName,
          attachmentType: activeEntryAttachment?.attachmentType,
          attachmentDataUrl: activeEntryAttachment?.attachmentDataUrl,
        });
        setEntryDesc('');
        setEntryEndDate('');
        setEntryReportPhoto(null);
        onTriggerToast?.(
          'Yönetici Onayına Gönderildi',
          `${targetPerson} için ${entryType === 'İzin / Rapor' ? entryLeaveSubType : entryType} talebi yönetici onayına iletildi. Onaylandığında ana takvime ve tabloya otomatik işlenecektir.`
        );
        setShowTableEntryModal(false);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err || 'Onaya gönderilemedi.');
        setEntryError(msg);
      } finally {
        setEntrySaving(false);
      }
      return;
    }

    // Standard User (Bireysel Kullanıcı) Local Table & Calendar Entry (when not connected to a server unit)
    if (!onSaveLocalNotes) {
      onOpenNoteForDate(entryStartDate);
      return;
    }

    const datesToAdd =
      entryType === 'İzin / Rapor' ||
      entryType === 'İcap Nöbeti' ||
      entryType === 'Nöbet Boşa Çıkarma' ||
      entryType === '24 Saat Nöbet'
        ? enumerateDateRangeISO(entryStartDate, entryEndDate)
        : [entryStartDate];

    if (entryType === 'İzin / Rapor') {
      const conflict = findSecurityConcurrentLeaveConflict(
        datesToAdd,
        targetPerson || cleanActiveProfile,
        notes,
        settings
      );
      if (conflict) {
        setEntryError(
          `Güvenlik sisteminde bir kişi izinliyken ikinci bir kişi izin alamaz. ${conflict.conflictPerson} (${conflict.conflictDates
            .slice(0, 3)
            .map(trDateFormatter)
            .join(', ')}${conflict.conflictDates.length > 3 ? ' ...' : ''}) zaten izinli.`
        );
        return;
      }
    }

    const baseId = Date.now();
    const resolvedLocalDesc =
      entryType === 'İzin / Rapor'
        ? entryDesc.trim()
          ? entryDesc.trim().toLowerCase().includes(entryLeaveSubType.toLowerCase())
            ? entryDesc.trim()
            : `${entryLeaveSubType} · ${entryDesc.trim()}`
          : entryLeaveSubType
        : entryDesc.trim();
    const activeLocalAttachment =
      entryType === 'İzin / Rapor' && entryLeaveSubType === 'Raporlu' ? entryReportPhoto : null;
    const createdNotes: NoteItem[] = datesToAdd.map((iso, idx) => ({
      id: baseId + idx,
      date: iso,
      type: entryType,
      desc:
        resolvedLocalDesc ||
        (entryType === 'İzin / Rapor'
          ? entryLeaveSubType
          : entryType === 'İcap Nöbeti'
          ? `İcap Nöbeti (${entryShiftType === 'AKSAM' ? 'Akşam - A' : 'Sabah - S'})`
          : entryType === 'Nöbet Boşa Çıkarma'
          ? 'Nöbet Boşa Çıkarıldı'
          : entryType === 'Ek Nöbet'
          ? `Ek Nöbet (${entryShiftType === 'AKSAM' ? 'Akşam - A' : 'Sabah - S'})`
          : entryType === '24 Saat Nöbet'
          ? '24 Saat Nöbet (Tam Gün)'
          : entryType === 'Nöbet Değişimi'
          ? `Nöbet Değişimi (${entryShiftType === 'AKSAM' ? 'Akşam - A' : 'Sabah - S'})`
          : entryType),
      isNewRef: false,
      targetGroupIdx: entryGroupIdx,
      swapMyPerson: targetPerson,
      swapWithPerson: entryType === 'Nöbet Değişimi' ? entrySwapWithPerson.trim() : undefined,
      swapTargetDate: entryType === 'Nöbet Değişimi' ? entrySwapTargetDate.trim() : undefined,
      swapShiftType: entryShiftType,
      unitId: settings.activeUnitId,
      attachmentName: idx === 0 ? activeLocalAttachment?.attachmentName : undefined,
      attachmentType: idx === 0 ? activeLocalAttachment?.attachmentType : undefined,
      attachmentDataUrl: idx === 0 ? activeLocalAttachment?.attachmentDataUrl : undefined,
    }));
    setEntryReportPhoto(null);

    const targetDateSet = new Set(datesToAdd);
    if (entryType === 'Nöbet Değişimi' && entrySwapTargetDate.trim()) {
      targetDateSet.add(entrySwapTargetDate.trim());
    }
    const filteredLocalNotes = localNotes.filter((ln) => {
      if (
        entryType !== 'Ek Nöbet' &&
        entryType !== '24 Saat Nöbet' &&
        entryType !== 'Nöbet Boşa Çıkarma' &&
        entryType !== 'İzin / Rapor' &&
        entryType !== 'İcap Nöbeti' &&
        entryType !== 'Nöbet Değişimi'
      ) {
        return true;
      }
      const sameDate =
        targetDateSet.has(ln.date) ||
        (ln.type === 'Nöbet Değişimi' &&
          Boolean(ln.swapTargetDate?.trim()) &&
          targetDateSet.has(ln.swapTargetDate!.trim()));
      if (!sameDate) return true;
      const samePerson = ln.swapMyPerson
        ? isSamePersonTR(ln.swapMyPerson, targetPerson)
        : ln.targetGroupIdx === entryGroupIdx;
      return !samePerson;
    });

    onSaveLocalNotes([...filteredLocalNotes, ...createdNotes]);
    setEntryDesc('');
    setEntryEndDate('');
    if (targetPerson) {
      onInspectPersonCalendar?.(targetPerson, entryGroupIdx);
    }
    onTriggerToast?.(
      'Bireysel Tablo Kaydı Eklendi',
      createdNotes.length > 1
        ? `${createdNotes.length} günlük ${entryType} kaydı kişisel tablonuza ve takviminize eklendi.`
        : `${trDateFormatter(entryStartDate)} tarihli ${entryType} kaydı kişisel tablonuza eklendi.`
    );
    setShowTableEntryModal(false);
  };

  // =========================================================================
  // PRO TABLE STRUCTURE EDITING HELPERS (Group Names, Rename, Move ↑↓, Swap, Transfer)
  // =========================================================================
  const canEditTableStructure = activeUnit
    ? isAuthorizedAdmin
    : Boolean(onUpdateSettings);

  const parseMembersMatrix = (): string[][] => {
    return Array.from({ length: settings.numGroups }, (_, g) =>
      resolveSlotPersonnelList(settings.groupNames[g], settings.groupMembers[g])
    );
  };

  const persistRosterStructure = async (
    nextGroupNames: string[],
    nextMembersMatrix: string[][],
    toastTitle: string,
    toastMessage: string
  ) => {
    const serializedMembers = nextMembersMatrix.map((arr) =>
      arr
        .map((s) => s.trim())
        .filter(Boolean)
        .join(', ')
    );
    const cleanedNames = Array.from({ length: settings.numGroups }, (_, g) => {
      const rawName = (nextGroupNames[g] || `${g + 1}. Grup`).trim() || `${g + 1}. Grup`;
      const slotList = nextMembersMatrix[g] || [];
      // If user originally wrote the person's name directly as the slot name (1 shift = 1 person), keep it in sync
      if (slotList.length === 1 && !isGenericGroupLabel(rawName)) {
        return slotList[0];
      }
      return rawName;
    });

    const explicitGroupChanges = detectPersonnelGroupChanges({
      oldGroupNames:
        settings.groupNames && settings.groupNames.length > 0
          ? settings.groupNames
          : activeUnit?.groupNames,
      oldGroupMembers:
        settings.groupMembers && settings.groupMembers.some((m) => Boolean(m?.trim()))
          ? settings.groupMembers
          : activeUnit?.groupMembers,
      newGroupNames: cleanedNames,
      newGroupMembers: serializedMembers,
    });

    if (explicitGroupChanges.length > 0 && localNotes && localNotes.length > 0) {
      let localChanged = false;
      const migratedLocalNotes = localNotes.map((ln) => {
        const person = (ln.swapMyPerson || '').trim();
        if (!person) return ln;
        const matched = explicitGroupChanges.find((c) => isSamePersonTR(c.personName, person));
        if (matched && ln.targetGroupIdx !== matched.toGroupIdx) {
          localChanged = true;
          return { ...ln, targetGroupIdx: matched.toGroupIdx };
        }
        return ln;
      });
      if (localChanged) {
        onSaveLocalNotes?.(migratedLocalNotes);
      }
    }

    setStructureSaving(true);
    try {
      if (activeUnit) {
        if (!isAuthorizedAdmin) {
          onTriggerToast?.(
            'Yönetici Yetkisi Gerekli',
            'Kurum personel listesini değiştirmek için Yetkili Kurum Admini olarak giriş yapmalısınız.'
          );
          return;
        }
        await updateUnitRosterStructureInCloud({
          unit: activeUnit,
          groupNames: cleanedNames,
          groupMembers: serializedMembers,
          explicitGroupChanges,
        });
      } else if (onUpdateSettings) {
        onUpdateSettings({
          ...settings,
          groupNames: cleanedNames,
          groupMembers: serializedMembers,
        });
      }
      onTriggerToast?.(
        toastTitle,
        explicitGroupChanges.length > 0
          ? `${toastMessage} (${explicitGroupChanges.map((c) => `${c.personName}: ${c.fromGroupName} → ${c.toGroupName}`).join(', ')} bildirim kutusuna iletildi.)`
          : toastMessage
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err || 'Güncellenemedi.');
      onTriggerToast?.('Düzenleme Hatası', msg);
    } finally {
      setStructureSaving(false);
    }
  };

  const handleOpenStructureStudio = () => {
    if (activeUnit && !isAuthorizedAdmin) {
      setEntryRoleMode('admin');
      setShowTableEntryModal(true);
      return;
    }
    setStudioGroupNames(
      Array.from({ length: settings.numGroups }, (_, g) => settings.groupNames[g] || `${g + 1}. Grup`)
    );
    setStudioGroupMembers(parseMembersMatrix());
    setStudioNewPersonByGroup({});
    setStudioSwapPick(null);
    setShowStructureStudio(true);
  };

  const hasUnsavedRowOrder = useMemo(() => {
    if (draftRowOrder === null) return false;
    const saved = officialDocMeta.customRowOrder;
    if (draftRowOrder.length !== saved.length) return true;
    return draftRowOrder.some((k, idx) => k !== saved[idx]);
  }, [draftRowOrder, officialDocMeta.customRowOrder]);

  const effectiveCustomRowOrder =
    draftRowOrder !== null ? draftRowOrder : officialDocMeta.customRowOrder;

  const handleMoveDisplayRow = useCallback(
    (rowIndex: number, dir: -1 | 1) => {
      const targetIndex = rowIndex + dir;
      if (targetIndex < 0 || targetIndex >= rows.length) return;
      const nextOrder = rows.map((r) => r.rowKey);
      [nextOrder[rowIndex], nextOrder[targetIndex]] = [
        nextOrder[targetIndex],
        nextOrder[rowIndex],
      ];
      setDraftRowOrder(nextOrder);
      triggerHaptic('light');
    },
    [rows]
  );

  const handleResetDisplayRowOrder = useCallback(() => {
    setDraftRowOrder([]);
    triggerHaptic('light');
  }, []);

  const handleSaveDisplayRowOrder = useCallback(
    async (closeAfterSave = true) => {
      if (savingRowOrder) return;
      const orderToSave =
        draftRowOrder !== null ? draftRowOrder : officialDocMetaRef.current.customRowOrder;
      const nextMeta: OfficialDocSignaturePrefs = sanitizeOfficialDocMeta({
        ...officialDocMetaRef.current,
        customRowOrder: orderToSave,
      });

      setSavingRowOrder(true);
      try {
        officialDocMetaRef.current = nextMeta;
        setOfficialDocMeta(nextMeta);
        try {
          const scopedKey = `${OFFICIAL_DOC_META_UNIT_PREFIX}${activeUnit?.id || 'local'}`;
          window.localStorage.setItem(scopedKey, JSON.stringify(nextMeta));
        } catch {
          // ignore storage quota errors
        }

        if (activeUnit?.id && isAuthorizedAdmin) {
          if (tableMetaSyncTimerRef.current !== null) {
            window.clearTimeout(tableMetaSyncTimerRef.current);
            tableMetaSyncTimerRef.current = null;
          }
          const scopePrefix = `${activeUnit.id}::`;
          const unitRelativeHighlights: Record<string, string> = {};
          for (const [k, v] of Object.entries(cellHighlightsRef.current)) {
            if (k.startsWith(scopePrefix) && typeof v === 'string' && v.trim()) {
              const relKey = k.slice(scopePrefix.length);
              if (relKey) unitRelativeHighlights[relKey] = v;
            }
          }
          const rawJson = JSON.stringify(nextMeta);
          const serializedPdfMeta = rawJson.length <= 4000 ? rawJson : undefined;
          const curPrefs = tablePrefsRef.current;
          await saveUnitTableMetaToCloud({
            unitId: activeUnit.id,
            tableTheme: curPrefs.tableTheme,
            fontSize: curPrefs.fontScale,
            rowDensity: curPrefs.rowDensity,
            highlightWeekends: curPrefs.highlightWeekends,
            zebraGroups: curPrefs.zebraGroups,
            colorizeShiftCodes: curPrefs.colorizeShiftCodes,
            showTotalsColumn: curPrefs.showTotalsColumn,
            highlightToday: curPrefs.highlightToday,
            boldGroupDividers: curPrefs.boldGroupDividers,
            showLegend: curPrefs.showLegend,
            customTitle: curPrefs.customTitle,
            cellHighlights: unitRelativeHighlights,
            pdfDocMetaJson: serializedPdfMeta,
          });
        }

        setDraftRowOrder(null);
        if (closeAfterSave) {
          setIsRowOrderMode(false);
        }
        triggerHaptic('medium');
        onTriggerToast?.(
          'Sıralama Kaydedildi',
          orderToSave.length === 0
            ? 'Varsayılan personel sıralaması kaydedildi (vardiyalar değişmedi).'
            : 'Yeni personel görünüm sırası kaydedildi (vardiyalar değişmedi).'
        );
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err || 'Sıralama kaydedilemedi.');
        onTriggerToast?.('Sıralama Kayıt Hatası', msg);
      } finally {
        setSavingRowOrder(false);
      }
    },
    [activeUnit?.id, draftRowOrder, isAuthorizedAdmin, onTriggerToast, savingRowOrder]
  );

  const handleCancelDisplayRowOrder = useCallback(() => {
    setDraftRowOrder(null);
    setIsRowOrderMode(false);
  }, []);

  const handleApplyDec2026TechnicalRoster = useCallback(
    async () => {
      if (!onSaveReference || refSaving) return;
      setRefSaving(true);
      setRefError('');
      try {
        const staff = [...KUTAHYA_TECHNICAL_DEFAULT_STAFF];
        const staffCount = staff.length;
        const groupNames = Array.from({ length: staffCount }, (_, i) => `${i + 1}. Grup`);
        const nextSettings: AppSettings = {
          ...settings,
          is24HourSystem: false,
          dayStart: '09:00',
          dayEnd: '19:00',
          nightStart: '19:00',
          nightEnd: '09:00',
          shift24Start: '08:30',
          restHours: 48,
          dayRestHours: 48,
          nightRestHours: 48,
          shiftTransition: 'ALTERNATE',
          groupCycleMode: 'TECHNICAL_5_2',
          numGroups: staffCount,
          groupNames,
          groupMembers: [...staff],
        };
        const nextRef: RefRecord = {
          validFrom: '1970-01-01',
          myGroupIdx: KUTAHYA_TECHNICAL_DEFAULT_REF.refGroupIdx,
          refDate: KUTAHYA_TECHNICAL_DEFAULT_REF.refDate,
          refType: KUTAHYA_TECHNICAL_DEFAULT_REF.refType,
        };
        await onSaveReference(nextRef, nextSettings);

        // Ensure Mustafa Yıldırım's Dec 11-15 İZİNLİ span exists so Dec 11-31 matches the official PDF 100%
        const leaveDates = expandDateRangeISO(
          KUTAHYA_TECHNICAL_DEC2026_LEAVE.startDate,
          KUTAHYA_TECHNICAL_DEC2026_LEAVE.endDate
        );
        const missingLeaveDates = leaveDates.filter(
          (iso) =>
            !notes.some(
              (n) =>
                n.date === iso &&
                (isSamePersonTR(n.swapMyPerson || '', KUTAHYA_TECHNICAL_DEC2026_LEAVE.personName) ||
                  n.targetGroupIdx === KUTAHYA_TECHNICAL_DEC2026_LEAVE.groupIdx) &&
                `${n.type} ${n.desc}`.toLocaleLowerCase('tr-TR').includes('izin')
            )
        );
        if (missingLeaveDates.length > 0) {
          if (activeUnit?.id && isAuthorizedAdmin) {
            await addUnitRosterNoteRangeToCloud({
              unitId: activeUnit.id,
              startDate: missingLeaveDates[0],
              endDate: missingLeaveDates[missingLeaveDates.length - 1],
              type: KUTAHYA_TECHNICAL_DEC2026_LEAVE.type,
              personName: KUTAHYA_TECHNICAL_DEC2026_LEAVE.personName,
              groupIdx: KUTAHYA_TECHNICAL_DEC2026_LEAVE.groupIdx,
              desc: KUTAHYA_TECHNICAL_DEC2026_LEAVE.desc,
            });
          } else if (onSaveLocalNotes) {
            const baseId = Date.now();
            const created: NoteItem[] = missingLeaveDates.map((iso, idx) => ({
              id: baseId + idx,
              date: iso,
              type: KUTAHYA_TECHNICAL_DEC2026_LEAVE.type,
              desc: KUTAHYA_TECHNICAL_DEC2026_LEAVE.desc,
              isNewRef: false,
              targetGroupIdx: KUTAHYA_TECHNICAL_DEC2026_LEAVE.groupIdx,
              swapMyPerson: KUTAHYA_TECHNICAL_DEC2026_LEAVE.personName,
            }));
            onSaveLocalNotes([...notes, ...created]);
          }
        }

        setShowReferenceModal(false);
        onMonthChange(2026, 12);
        triggerHaptic('medium');
        onTriggerToast?.(
          'Aralık 2026 Teknik Listesi Uygulandı',
          '5 kişilik (4→3→1→5→2) Teknik vardiya döngüsü ve 11–15 Aralık izin kaydı Aralık 2026 çizelgesine entegre edildi.'
        );
      } catch (err) {
        setRefError(
          err instanceof Error ? err.message : 'Aralık 2026 teknik listesi uygulanırken hata oluştu.'
        );
      } finally {
        setRefSaving(false);
      }
    },
    [
      activeUnit?.id,
      isAuthorizedAdmin,
      notes,
      onMonthChange,
      onSaveLocalNotes,
      onSaveReference,
      onTriggerToast,
      refSaving,
      settings,
    ]
  );

  const handleInlineMoveMember = async (groupIdx: number, memberIdx: number, dir: -1 | 1) => {
    const matrix = parseMembersMatrix();
    const list = [...(matrix[groupIdx] || [])];
    const targetIdx = memberIdx + dir;
    if (targetIdx < 0 || targetIdx >= list.length) return;
    const movedName = list[memberIdx];
    [list[memberIdx], list[targetIdx]] = [list[targetIdx], list[memberIdx]];
    matrix[groupIdx] = list;
    await persistRosterStructure(
      settings.groupNames,
      matrix,
      'Personel Sırası Güncellendi',
      `${movedName} yeni sırasına taşındı (${targetIdx === 0 ? 'Grup Sorumlusu' : targetIdx === 1 ? 'Grup Sorumlusu Yrd.' : `${targetIdx + 1}. Sıra`}).`
    );
  };

  const handleInlineSwapClick = async (groupIdx: number, memberIdx: number, personName: string) => {
    if (!swapSourceSlot) {
      setSwapSourceSlot({ groupIdx, memberIdx, personName });
      onTriggerToast?.(
        'Yer Değiştirme Seçildi',
        `${personName} seçildi. Yerini değiştirmek istediğiniz diğer personelin ⇄ butonuna dokunun.`
      );
      return;
    }
    if (swapSourceSlot.groupIdx === groupIdx && swapSourceSlot.memberIdx === memberIdx) {
      setSwapSourceSlot(null);
      return;
    }

    const matrix = parseMembersMatrix();
    const aList = [...(matrix[swapSourceSlot.groupIdx] || [])];
    const bList =
      swapSourceSlot.groupIdx === groupIdx ? aList : [...(matrix[groupIdx] || [])];

    const nameA = aList[swapSourceSlot.memberIdx];
    const nameB = bList[memberIdx];
    if (!nameA || !nameB) {
      setSwapSourceSlot(null);
      return;
    }

    if (swapSourceSlot.groupIdx === groupIdx) {
      [aList[swapSourceSlot.memberIdx], aList[memberIdx]] = [nameB, nameA];
      matrix[groupIdx] = aList;
    } else {
      aList[swapSourceSlot.memberIdx] = nameB;
      bList[memberIdx] = nameA;
      matrix[swapSourceSlot.groupIdx] = aList;
      matrix[groupIdx] = bList;
    }

    setSwapSourceSlot(null);
    await persistRosterStructure(
      settings.groupNames,
      matrix,
      'Personel Yerleri Değiştirildi',
      `${nameA} ↔ ${nameB} tabloda anında yer değiştirdi.`
    );
  };

  const handleCommitInlineRename = async () => {
    if (!inlineRenameSlot) return;
    const clean = inlineRenameSlot.value.trim();
    if (!clean) {
      setInlineRenameSlot(null);
      return;
    }
    const matrix = parseMembersMatrix();
    const list = [...(matrix[inlineRenameSlot.groupIdx] || [])];
    const oldName = list[inlineRenameSlot.memberIdx];
    if (!oldName || oldName === clean) {
      setInlineRenameSlot(null);
      return;
    }
    list[inlineRenameSlot.memberIdx] = clean;
    matrix[inlineRenameSlot.groupIdx] = list;
    setInlineRenameSlot(null);
    await persistRosterStructure(
      settings.groupNames,
      matrix,
      'Personel Adı Güncellendi',
      `${oldName} → ${clean} olarak güncellendi.`
    );
  };

  // =========================================================================
  // 1-TAP QUICK CELL OVERRIDE (Clear Shift, Assign S/A, İzinli, İcap, Reset)
  // =========================================================================
  const handleQuickCellAction = async (
    actionType:
      | 'CLEAR'
      | 'ASSIGN_S'
      | 'ASSIGN_A'
      | 'ASSIGN_24'
      | 'LEAVE'
      | 'LEAVE_IDARI'
      | 'LEAVE_UCRETSIZ'
      | 'ICAP_S'
      | 'ICAP_A'
      | 'RESET'
  ) => {
    if (!selectedDetail) return;
    const targetDate = selectedDetail.day.isoDate;
    const targetPerson = (selectedDetail.row.personName || cleanActiveProfile || '').trim();
    const targetGroupIdx = selectedDetail.row.groupIdx;

    if (!targetPerson) {
      onTriggerToast?.('Personel Gerekli', 'Hızlı hücre işlemi için Personel görünümünde bir personel satırı seçin.');
      return;
    }

    if (activeUnit && !isAuthorizedAdmin) {
      setEntryRoleMode('admin');
      setShowTableEntryModal(true);
      return;
    }

    if (
      actionType === 'LEAVE' ||
      actionType === 'LEAVE_IDARI' ||
      actionType === 'LEAVE_UCRETSIZ'
    ) {
      const conflict = findSecurityConcurrentLeaveConflict(
        [targetDate],
        targetPerson,
        activeUnit && isAuthorizedAdmin && activeUnitCloudNotes.length > 0
          ? activeUnitCloudNotes
          : notes,
        settings
      );
      if (conflict) {
        onTriggerToast?.(
          'Eşzamanlı İzin Engeli (Güvenlik)',
          `Bir kişi izinliyken ikinci bir kişi izin alamaz. ${conflict.conflictPerson} ${trDateFormatter(targetDate)} tarihinde zaten izinli.`
        );
        return;
      }
    }

    setQuickCellSaving(true);
    try {
      // Remove any existing overrides for this person on this exact date first so the new state is clean
      const matchingCloud = activeUnitCloudNotes.filter(
        (cn) =>
          (cn.date === targetDate ||
            (cn.type === 'Nöbet Değişimi' && cn.swapTargetDate?.trim() === targetDate)) &&
          (isSamePersonTR(cn.personName, targetPerson) ||
            (cn.type === 'Nöbet Değişimi' && isSamePersonTR(cn.swapWithPerson, targetPerson)))
      );
      const matchingLocal = localNotes.filter(
        (ln) =>
          (ln.date === targetDate ||
            (ln.type === 'Nöbet Değişimi' && ln.swapTargetDate?.trim() === targetDate)) &&
          (ln.swapMyPerson
            ? isSamePersonTR(ln.swapMyPerson, targetPerson)
            : ln.targetGroupIdx === targetGroupIdx)
      );

      if (activeUnit && isAuthorizedAdmin) {
        for (const cn of matchingCloud) {
          await deleteUnitRosterNoteFromCloud(activeUnit.id, cn.id);
        }
      } else if (onSaveLocalNotes && matchingLocal.length > 0) {
        const removeIds = new Set(matchingLocal.map((it) => it.id));
        onSaveLocalNotes(localNotes.filter((it) => !removeIds.has(it.id)));
      }

      if (actionType === 'RESET') {
        onInspectPersonCalendar?.(targetPerson, targetGroupIdx);
        onTriggerToast?.(
          'Hücre Varsayılana Döndürüldü',
          `${targetPerson} · ${trDateFormatter(targetDate)} tarihindeki özel değişiklikler temizlendi.`
        );
        return;
      }

      const typeMap: Record<
        Exclude<typeof actionType, 'RESET'>,
        { type: RosterRecordType; shift: 'GUNDUZ' | 'AKSAM'; desc: string }
      > = {
        CLEAR: {
          type: 'Nöbet Boşa Çıkarma',
          shift: 'GUNDUZ',
          desc: 'Yönetici tarafından boşa çıkarıldı',
        },
        ASSIGN_S: {
          type: 'Ek Nöbet',
          shift: 'GUNDUZ',
          desc: 'Manuel Sabah (S) Nöbeti',
        },
        ASSIGN_A: {
          type: 'Ek Nöbet',
          shift: 'AKSAM',
          desc: 'Manuel Akşam (A) Nöbeti',
        },
        ASSIGN_24: {
          type: '24 Saat Nöbet',
          shift: 'GUNDUZ',
          desc: '24 Saat Nöbet (Tam Gün)',
        },
        LEAVE: {
          type: 'İzin / Rapor',
          shift: 'GUNDUZ',
          desc: 'İzinli',
        },
        LEAVE_IDARI: {
          type: 'İzin / Rapor',
          shift: 'GUNDUZ',
          desc: 'İdari İzin',
        },
        LEAVE_UCRETSIZ: {
          type: 'İzin / Rapor',
          shift: 'GUNDUZ',
          desc: 'Ücretsiz İzin',
        },
        ICAP_S: {
          type: 'İcap Nöbeti',
          shift: 'GUNDUZ',
          desc: 'İcap Nöbeti (S)',
        },
        ICAP_A: {
          type: 'İcap Nöbeti',
          shift: 'AKSAM',
          desc: 'İcap Nöbeti (A)',
        },
      };

      const cfg = typeMap[actionType];
      if (activeUnit && isAuthorizedAdmin) {
        await addUnitRosterNoteRangeToCloud({
          unitId: activeUnit.id,
          startDate: targetDate,
          type: cfg.type,
          personName: targetPerson,
          groupIdx: targetGroupIdx,
          swapShiftType: cfg.shift,
          desc: cfg.desc,
        });
      } else if (onSaveLocalNotes) {
        const removeIds = new Set(matchingLocal.map((it) => it.id));
        const filtered = localNotes.filter((it) => !removeIds.has(it.id));
        onSaveLocalNotes([
          ...filtered,
          {
            id: Date.now(),
            date: targetDate,
            type: cfg.type,
            desc: cfg.desc,
            isNewRef: false,
            targetGroupIdx,
            swapMyPerson: targetPerson,
            swapShiftType: cfg.shift,
            unitId: activeUnit?.id,
          },
        ]);
      }

      onInspectPersonCalendar?.(targetPerson, targetGroupIdx);
      onTriggerToast?.(
        'Tablo Hücresi Güncellendi',
        `${targetPerson} (${trDateFormatter(targetDate)}) → ${cfg.desc}`
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err || 'İşlem yapılamadı.');
      onTriggerToast?.('İşlem Hatası', msg);
    } finally {
      setQuickCellSaving(false);
    }
  };

  // =========================================================================
  // BULK MULTI-CELL ACTIONS (Color Highlight, Copy, Bulk Shift / Leave / Note)
  // =========================================================================
  const handleApplyCellHighlight = (hex: string) => {
    const targets =
      selectedCellsList.length > 0
        ? selectedCellsList
        : selectedDetail
        ? [
            {
              row: selectedDetail.row,
              day: selectedDetail.day,
              dayIndex: selectedCell?.dayIndex ?? 0,
            },
          ]
        : [];
    if (targets.length === 0) return;

    setCellHighlights((prev) => {
      const next = { ...prev };
      for (const t of targets) {
        const key = getCellHighlightKey(t.row.rowKey, t.day.isoDate);
        if (!hex) {
          delete next[key];
        } else {
          next[key] = hex;
        }
      }
      scheduleTableMetaCloudSync(tablePrefsRef.current, next);
      return next;
    });
    onTriggerToast?.(
      hex ? 'Hücre Rengi Uygulandı' : 'Hücre Rengi Temizlendi',
      `${targets.length} bölme güncellendi.`
    );
  };

  const handleCopyBulkSelection = async () => {
    if (selectedCellsList.length === 0) return;
    const sorted = [...selectedCellsList].sort((a, b) =>
      a.row.siraNo !== b.row.siraNo
        ? a.row.siraNo - b.row.siraNo
        : a.dayIndex - b.dayIndex
    );
    const lines = sorted.map((item) => {
      const cell = cellMatrixByRow[item.row.rowKey]?.[item.dayIndex];
      const code = cell?.code || 'İstirahat';
      return `${item.row.displayLabel} · ${trDateFormatter(item.day.isoDate)} (${item.day.weekdayUpper}): ${code}`;
    });
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      onTriggerToast?.('Seçim Kopyalandı', `${lines.length} bölme panoya kopyalandı.`);
    } catch {
      onTriggerToast?.('Kopyalanamadı', 'Tarayıcı pano erişimine izin vermedi.');
    }
  };

  const handleBulkCellsAction = async (
    actionType:
      | 'CLEAR'
      | 'ASSIGN_S'
      | 'ASSIGN_A'
      | 'ASSIGN_24'
      | 'LEAVE'
      | 'LEAVE_IDARI'
      | 'LEAVE_UCRETSIZ'
      | 'ICAP_S'
      | 'ICAP_A'
      | 'RESET'
      | 'NOTE',
    customNoteText?: string
  ) => {
    if (selectedCellsList.length === 0) return;

    const validTargets = selectedCellsList
      .map((t) => ({
        row: t.row,
        day: t.day,
        person: (t.row.personName || cleanActiveProfile || '').trim(),
        groupIdx: t.row.groupIdx,
      }))
      .filter((t) => Boolean(t.person));

    if (validTargets.length === 0) {
      onTriggerToast?.(
        'Personel Satırı Seçin',
        'Toplu nöbet/izin işlemi için Personel görünümünde hücre seçin.'
      );
      return;
    }

    if (activeUnit && !isAuthorizedAdmin) {
      onTriggerToast?.(
        'Yetki Gerekli',
        'Kurum çizelgesinde toplu veri değiştirmek için Kurum Yöneticisi yetkisi gerekir. Hücre renklendirme ve kopyalama özelliğini serbestçe kullanabilirsiniz.'
      );
      return;
    }

    if (
      actionType === 'LEAVE' ||
      actionType === 'LEAVE_IDARI' ||
      actionType === 'LEAVE_UCRETSIZ'
    ) {
      if (isSecurityNwhMode(settings)) {
        // 1. Seçilen hücreler arasında aynı gün 2 farklı personele izin verilmesini engelle
        const personByDate = new Map<string, string>();
        for (const t of validTargets) {
          const existingP = personByDate.get(t.day.isoDate);
          if (existingP && !isSamePersonTR(existingP, t.person)) {
            onTriggerToast?.(
              'Eşzamanlı İzin Engeli (Güvenlik)',
              `Bir kişi izinliyken ikinci bir kişi izin alamaz. ${trDateFormatter(t.day.isoDate)} tarihinde hem ${existingP} hem ${t.person} seçilemez.`
            );
            return;
          }
          personByDate.set(t.day.isoDate, t.person);
        }

        // 2. Mevcut izin kayıtlarıyla çakışma kontrolü
        const existingSource =
          activeUnit && isAuthorizedAdmin && activeUnitCloudNotes.length > 0
            ? activeUnitCloudNotes
            : notes;
        for (const t of validTargets) {
          const conflict = findSecurityConcurrentLeaveConflict(
            [t.day.isoDate],
            t.person,
            existingSource,
            settings
          );
          if (conflict) {
            onTriggerToast?.(
              'Eşzamanlı İzin Engeli (Güvenlik)',
              `Bir kişi izinliyken ikinci bir kişi izin alamaz. ${conflict.conflictPerson} ${trDateFormatter(t.day.isoDate)} tarihinde zaten izinli.`
            );
            return;
          }
        }
      }
    }

    setBulkSaving(true);
    try {
      // 1. Clean existing overrides for all targeted (person, date) cells
      const targetPairKeys = new Set(
        validTargets.map((t) => `${normalizeTR(t.person)}::${t.day.isoDate}`)
      );

      if (activeUnit && isAuthorizedAdmin) {
        const toDeleteCloud = activeUnitCloudNotes.filter((cn) =>
          targetPairKeys.has(`${normalizeTR(cn.personName)}::${cn.date}`)
        );
        await Promise.all(
          toDeleteCloud.map((cn) => deleteUnitRosterNoteFromCloud(activeUnit.id, cn.id))
        );
      }

      const cleanedLocal = localNotes.filter((ln) => {
        const p = (ln.swapMyPerson || '').trim();
        if (!p) return true;
        return !targetPairKeys.has(`${normalizeTR(p)}::${ln.date}`);
      });

      if (actionType === 'RESET') {
        if (!activeUnit && onSaveLocalNotes) {
          onSaveLocalNotes(cleanedLocal);
        }
        // Also clear custom color highlights on reset
        setCellHighlights((prev) => {
          const next = { ...prev };
          for (const t of selectedCellsList) {
            delete next[getCellHighlightKey(t.row.rowKey, t.day.isoDate)];
          }
          scheduleTableMetaCloudSync(tablePrefsRef.current, next);
          return next;
        });
        onTriggerToast?.(
          'Toplu Sıfırlama Tamamlandı',
          `${validTargets.length} bölme varsayılan nöbet düzenine döndürüldü.`
        );
        clearBulkSelection();
        return;
      }

      const typeMap: Record<
        Exclude<typeof actionType, 'RESET'>,
        { type: RosterRecordType; shift: 'GUNDUZ' | 'AKSAM'; desc: string }
      > = {
        CLEAR: {
          type: 'Nöbet Boşa Çıkarma',
          shift: 'GUNDUZ',
          desc: 'Toplu boşa çıkarıldı',
        },
        ASSIGN_S: {
          type: 'Ek Nöbet',
          shift: 'GUNDUZ',
          desc: 'Toplu Sabah (S) Nöbeti',
        },
        ASSIGN_A: {
          type: 'Ek Nöbet',
          shift: 'AKSAM',
          desc: 'Toplu Akşam (A) Nöbeti',
        },
        ASSIGN_24: {
          type: '24 Saat Nöbet',
          shift: 'GUNDUZ',
          desc: 'Toplu 24 Saat Nöbet',
        },
        LEAVE: {
          type: 'İzin / Rapor',
          shift: 'GUNDUZ',
          desc: 'İzinli',
        },
        LEAVE_IDARI: {
          type: 'İzin / Rapor',
          shift: 'GUNDUZ',
          desc: 'İdari İzin',
        },
        LEAVE_UCRETSIZ: {
          type: 'İzin / Rapor',
          shift: 'GUNDUZ',
          desc: 'Ücretsiz İzin',
        },
        ICAP_S: {
          type: 'İcap Nöbeti',
          shift: 'GUNDUZ',
          desc: 'İcap Nöbeti (S)',
        },
        ICAP_A: {
          type: 'İcap Nöbeti',
          shift: 'AKSAM',
          desc: 'İcap Nöbeti (A)',
        },
        NOTE: {
          type: 'Not',
          shift: 'GUNDUZ',
          desc: (customNoteText || '').trim() || 'Not',
        },
      };

      const cfg = typeMap[actionType];

      if (activeUnit && isAuthorizedAdmin) {
        // Deduplicate by (person, isoDate) and write concurrently in chunks
        const uniqueMap = new Map<string, (typeof validTargets)[number]>();
        for (const t of validTargets) {
          uniqueMap.set(`${normalizeTR(t.person)}::${t.day.isoDate}`, t);
        }
        const uniqueList = Array.from(uniqueMap.values());
        await Promise.all(
          uniqueList.map((t) =>
            addUnitRosterNoteRangeToCloud({
              unitId: activeUnit.id,
              startDate: t.day.isoDate,
              type: cfg.type,
              personName: t.person,
              groupIdx: t.groupIdx,
              swapShiftType: cfg.shift,
              desc: cfg.desc,
            })
          )
        );
      } else if (onSaveLocalNotes) {
        const baseId = Date.now();
        const newItems: NoteItem[] = validTargets.map((t, idx) => ({
          id: baseId + idx,
          date: t.day.isoDate,
          type: cfg.type,
          desc: cfg.desc,
          isNewRef: false,
          targetGroupIdx: t.groupIdx,
          swapMyPerson: t.person,
          swapShiftType: cfg.shift,
          unitId: activeUnit?.id,
        }));
        onSaveLocalNotes([...cleanedLocal, ...newItems]);
      }

      if (validTargets[0]) {
        onInspectPersonCalendar?.(validTargets[0].person, validTargets[0].groupIdx);
      }
      onTriggerToast?.(
        'Toplu İşlem Uygulandı',
        `${validTargets.length} bölme için "${cfg.desc}" kaydedildi.`
      );
      clearBulkSelection();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err || 'Toplu işlem yapılamadı.');
      onTriggerToast?.('Toplu İşlem Hatası', msg);
    } finally {
      setBulkSaving(false);
    }
  };

  const pendingLeaveRequests = useMemo(
    () => activeUnitLeaveRequests.filter((r) => isLeaveRequestPendingStatus(r.status)),
    [activeUnitLeaveRequests]
  );

  // Existing notes for the selected date in the Table Entry Modal (consecutive days grouped into a single range entry)
  const matchingLocalNotesForDate = useMemo(() => {
    const grouped = groupConsecutiveRecords(localNotes);
    return grouped.filter(
      (grp) =>
        (grp.startDate <= entryStartDate && grp.endDate >= entryStartDate) ||
        grp.swapTargetDate === entryStartDate
    );
  }, [localNotes, entryStartDate]);

  const matchingCloudNotesForDate = useMemo(() => {
    const grouped = groupConsecutiveRecords(activeUnitCloudNotes);
    return grouped.filter(
      (grp) =>
        (grp.startDate <= entryStartDate && grp.endDate >= entryStartDate) ||
        grp.swapTargetDate === entryStartDate
    );
  }, [activeUnitCloudNotes, entryStartDate]);

  const effectiveSheetTitle = useMemo(() => {
    if (tablePrefs.customTitle.trim()) {
      return tablePrefs.customTitle.trim().toLocaleUpperCase('tr-TR');
    }
    const unitPrefix = activeUnit?.name
      ? `${activeUnit.name.toLocaleUpperCase('tr-TR')} — `
      : settings.activeUnitName
      ? `${settings.activeUnitName.toLocaleUpperCase('tr-TR')} — `
      : '';
    return `${unitPrefix}${MONTH_NAMES_TR[calendarMonth - 1].toLocaleUpperCase(
      'tr-TR'
    )} ${calendarYear} AYLIK NÖBET ÇİZELGESİ`;
  }, [tablePrefs.customTitle, activeUnit?.name, settings.activeUnitName, calendarMonth, calendarYear]);

  const isSecurityUnit = useMemo(() => {
    if (activeUnit) {
      if (activeUnit.institutionType === 'GUVENLIK') return true;
      if (activeUnit.groupCycleMode === 'SECURITY_NWH') return true;
      const unitNameLower = (activeUnit.name || '').toLocaleLowerCase('tr-TR');
      return unitNameLower.includes('güvenlik') || unitNameLower.includes('koruma');
    }
    if (settings.groupCycleMode === 'SECURITY_NWH') return true;
    const localNameLower = (settings.activeUnitName || '').toLocaleLowerCase('tr-TR');
    return localNameLower.includes('güvenlik') || localNameLower.includes('koruma');
  }, [activeUnit, settings.groupCycleMode, settings.activeUnitName]);

  const isTechnicalUnit = useMemo(() => {
    if (activeUnit) {
      if (activeUnit.institutionType === 'TEKNIK') return true;
      if (activeUnit.groupCycleMode === 'TECHNICAL_5_2') return true;
      const unitNameLower = (activeUnit.name || '').toLocaleLowerCase('tr-TR');
      return unitNameLower.includes('teknik') || unitNameLower.includes('bilişim');
    }
    if (settings.groupCycleMode === 'TECHNICAL_5_2') return true;
    const localNameLower = (settings.activeUnitName || '').toLocaleLowerCase('tr-TR');
    return localNameLower.includes('teknik') || localNameLower.includes('bilişim');
  }, [activeUnit, settings.groupCycleMode, settings.activeUnitName]);

  const resolveEffectiveExportTemplate = useCallback(
    (docMeta: OfficialDocSignaturePrefs): 'standard' | 'security' | 'technical' => {
      if (docMeta.templateVariant === 'technical') return 'technical';
      if (docMeta.templateVariant === 'security') return 'security';
      if (docMeta.templateVariant === 'standard') return 'standard';
      if (isTechnicalUnit) return 'technical';
      return isSecurityUnit ? 'security' : 'standard';
    },
    [isSecurityUnit, isTechnicalUnit]
  );

  const activeExportTemplate = resolveEffectiveExportTemplate(officialDocMeta);

  const parseSecurityPersonLabel = useCallback(
    (rawLabel: string, personnelIds: Record<string, string>) => {
      const cleaned = (rawLabel || '').trim();
      const idMatch = cleaned.match(/^(.*?)[\s\-–—/]+(\d{10,11})$/);
      const baseName = (idMatch ? idMatch[1] : cleaned).trim().toLocaleUpperCase('tr-TR');
      const extractedId = idMatch ? idMatch[2] : '';
      const lookupKey = normalizeTR(baseName);
      const storedId =
        personnelIds[lookupKey] || personnelIds[normalizeTR(cleaned)] || extractedId || '';
      return {
        name: baseName || cleaned.toLocaleUpperCase('tr-TR'),
        subLabel: storedId.trim(),
        lookupKey,
      };
    },
    []
  );

  const buildRosterCanvasAsync = async (metaOverride?: OfficialDocSignaturePrefs) => {
    const docMeta = metaOverride || officialDocMeta;
    const effectiveTemplate = resolveEffectiveExportTemplate(docMeta);
    const isSecExport = effectiveTemplate === 'security';
    const isTechExport = effectiveTemplate === 'technical';
    const title = effectiveSheetTitle;
    const subtitle = settings.is24HourSystem
      ? `24 Saat Sistemi (${settings.shift24Start})`
      : settings.groupCycleMode === 'SECURITY_NWH'
      ? `Hafta İçi Gece (${settings.nightStart}-${settings.nightEnd}) · HS/Tatil S(${settings.dayStart}-${settings.dayEnd}) / A(${settings.nightStart}-${settings.nightEnd})`
      : `S: ${settings.dayStart}-${settings.dayEnd} · A: ${settings.nightStart}-${settings.nightEnd}`;
    const legendText = `Kırmızı: Grup Sorumlusu · Mavi: Grup Sorumlusu Yardımcısı · S: Sabah (${settings.dayStart}-${settings.dayEnd}) · A: Akşam (${settings.nightStart}-${settings.nightEnd}) · Sarı (S/A): İcap Nöbeti · Mavi Dolgu: Nöbet Değişimi · Mor: İzinli`;

    const resolvedProvince =
      docMeta.provinceName.trim() ||
      activeUnit?.city?.trim() ||
      settings.weatherCity?.trim() ||
      'KÜTAHYA';

    const shiftHoursNote = settings.is24HourSystem
      ? `24 Saat (${settings.shift24Start})`
      : settings.groupCycleMode === 'SECURITY_NWH'
      ? `Hafta İçi A(${settings.nightStart}-${settings.nightEnd}) · HS/Tatil S(${settings.dayStart}-${settings.dayEnd})-A(${settings.nightStart}-${settings.nightEnd})`
      : `S(${settings.dayStart}-${settings.dayEnd}) - A(${settings.nightStart}-${settings.nightEnd})`;

    const canvasRows = rows.map((r) => {
      if (isTechExport) {
        const cleanTechName = (r.personName || r.tableNameLabel || r.displayLabel)
          .replace(/^\([^)]+\)\s*/, '')
          .trim()
          .toLocaleUpperCase('tr-TR');
        return {
          ...r,
          displayLabel: cleanTechName,
          subLabel: undefined,
        };
      }
      if (!isSecExport) return r;
      const parsed = parseSecurityPersonLabel(
        r.personName || r.tableNameLabel,
        docMeta.personnelIds || {}
      );
      return {
        ...r,
        displayLabel: parsed.name,
        subLabel: parsed.subLabel || undefined,
      };
    });

    const secPreparerName = docMeta.securityPreparerName.trim() || 'Talha GÖKDAŞ';
    const techMesaiHours = docMeta.technicalMesaiHours?.trim() || '08:30-17:30';

    return renderRosterToCanvasAsync({
      title,
      subtitle,
      days,
      rows: canvasRows,
      getCell: (row, dayIdx) => {
        const st = cellMatrixByRow[row.rowKey]?.[dayIdx];
        return st
          ? {
              code: st.code,
              variant: st.variant,
              boldText: st.boldText,
              isOfficialHoliday: st.isOfficialHoliday,
            }
          : { code: '', variant: 'normal' };
      },
      getRowTotals: (row) => rowTotalsMap[row.rowKey] || { shifts: 0, hours: 0 },
      styleOptions: {
        tableTheme: tablePrefs.tableTheme,
        highlightWeekends: tablePrefs.highlightWeekends,
        zebraGroups: tablePrefs.zebraGroups,
        colorizeShiftCodes: false,
        highlightToday: tablePrefs.highlightToday,
        boldGroupDividers: tablePrefs.boldGroupDividers,
        showLegend: tablePrefs.showLegend,
        showTotalsColumn: tablePrefs.showTotalsColumn,
        rowDensity: tablePrefs.rowDensity,
      },
      legendText,
      officialMeta: {
        templateVariant: effectiveTemplate,
        provinceName: resolvedProvince,
        institutionTitle:
          docMeta.institutionTitle.trim() || '112 ACİL ÇAĞRI MERKEZİ MÜDÜRLÜĞÜ',
        unitSubtitle:
          docMeta.unitSubtitle.trim() || 'KORUMA VE GÜVENLİK GÖREVLİSİ',
        monthUpper: MONTH_NAMES_TR[calendarMonth - 1].toLocaleUpperCase('tr-TR'),
        year: calendarYear,
        month: calendarMonth,
        customScheduleTitle: tablePrefs.customTitle.trim() || undefined,
        shiftHoursNote,
        mesaiHoursLabel: `M: ${techMesaiHours}`,
        morningHoursLabel: `S: ${settings.dayStart || '09:00'}-${settings.dayEnd || '19:00'}`,
        nightHoursLabel: `A: ${settings.nightStart || '19:00'}-${settings.nightEnd || '09:00'}`,
        preparerHeading: isTechExport
          ? docMeta.preparerHeading === 'HAZIRLAYAN' || !docMeta.preparerHeading.trim()
            ? 'Hazırlayan'
            : docMeta.preparerHeading.trim()
          : docMeta.preparerHeading.trim() || 'HAZIRLAYAN',
        preparerDate: isTechExport
          ? docMeta.preparerDate.trim()
          : docMeta.preparerDate.trim() || undefined,
        preparerName: isTechExport
          ? docMeta.technicalPreparerName.trim() || 'Samet TAŞ'
          : isSecExport
          ? secPreparerName
          : docMeta.preparerName.trim() || 'Ebru TURGUT',
        preparerTitle: isTechExport
          ? docMeta.technicalPreparerTitle.trim() || 'Tekniker'
          : isSecExport
          ? docMeta.securityPreparerTitle.trim() || 'Koruma ve Güvenlik Görevlisi'
          : docMeta.preparerTitle.trim() || 'VHKİ',
        reviewerHeading: isTechExport
          ? docMeta.reviewerHeading === 'KONTROL EDEN' || !docMeta.reviewerHeading.trim()
            ? 'Kontrol Eden'
            : docMeta.reviewerHeading.trim()
          : docMeta.reviewerHeading.trim() || 'KONTROL EDEN',
        reviewerDate: isTechExport
          ? docMeta.reviewerDate.trim()
          : docMeta.reviewerDate.trim() || undefined,
        reviewerName: isTechExport
          ? docMeta.technicalReviewerName.trim() || 'Özgür CEYRAN'
          : docMeta.reviewerName.trim() || 'Ebru TURGUT',
        reviewerTitle: isTechExport
          ? docMeta.technicalReviewerTitle.trim() || 'Mühendis'
          : docMeta.reviewerTitle.trim() || 'Veri Hazırlama ve Kontrol İşletmeni',
        approverHeading: isTechExport
          ? docMeta.approverHeading === 'ONAYLAYAN' || !docMeta.approverHeading.trim()
            ? 'Onaylayan'
            : docMeta.approverHeading.trim()
          : docMeta.approverHeading.trim() || 'ONAYLAYAN',
        approverDate: docMeta.approverDate.trim() || undefined,
        approverName: docMeta.approverName.trim() || 'Tamer YİĞİT',
        approverTitle: isTechExport
          ? docMeta.technicalApproverTitle.trim() || '112 AÇM Müdürü'
          : isSecExport
          ? docMeta.securityApproverTitle.trim() || '112 Acil Çağrı Merkezi Müdürü'
          : docMeta.approverTitle.trim() || 'İl 112 Acil Çağrı ve\nKoordinasyon Müdürü',
        footerNotes: isTechExport
          ? docMeta.technicalFooterNotes ?? undefined
          : isSecExport
          ? docMeta.securityFooterNotes ?? undefined
          : docMeta.footerNotes ?? undefined,
      },
    });
  };

  const handleOpenPngPreview = async () => {
    const canEditOfficialMeta = isAdminBureauMode || !activeUnit;
    if (!canEditOfficialMeta) {
      setShowOfficialMetaEditor(false);
    }
    const canvas = await buildRosterCanvasAsync();
    const dataUrl = canvas.toDataURL('image/png');
    const prefix =
      activeExportTemplate === 'technical'
        ? 'teknik-ekip-nobet-cizelgesi'
        : activeExportTemplate === 'security'
        ? 'koruma-guvenlik-cizelge'
        : 'nobet-cizelgesi';
    const fileName = `${prefix}-${calendarYear}-${String(calendarMonth).padStart(2, '0')}.png`;
    setPreviewPng({ dataUrl, fileName, canvas });
  };

  const handleRefreshPreviewWithMeta = async (nextMeta: OfficialDocSignaturePrefs) => {
    setOfficialDocMeta(nextMeta);
    scheduleTableMetaCloudSync(tablePrefsRef.current, cellHighlightsRef.current, nextMeta);
    const canvas = await buildRosterCanvasAsync(nextMeta);
    const dataUrl = canvas.toDataURL('image/png');
    const effTpl = resolveEffectiveExportTemplate(nextMeta);
    const prefix =
      effTpl === 'technical'
        ? 'teknik-ekip-nobet-cizelgesi'
        : effTpl === 'security'
        ? 'koruma-guvenlik-cizelge'
        : 'nobet-cizelgesi';
    const fileName = `${prefix}-${calendarYear}-${String(calendarMonth).padStart(2, '0')}.png`;
    setPreviewPng({ dataUrl, fileName, canvas });
  };

  const handlePrintPreviewCanvas = (dataUrl: string, docTitle: string) => {
    try {
      const existingFrame = document.getElementById('vardiya112-print-frame');
      if (existingFrame) existingFrame.remove();

      const iframe = document.createElement('iframe');
      iframe.id = 'vardiya112-print-frame';
      iframe.style.position = 'fixed';
      iframe.style.right = '0';
      iframe.style.bottom = '0';
      iframe.style.width = '0';
      iframe.style.height = '0';
      iframe.style.border = '0';
      document.body.appendChild(iframe);

      const doc = iframe.contentWindow?.document;
      if (!doc || !iframe.contentWindow) {
        iframe.remove();
        onTriggerToast?.('Yazdırma Başlatılamadı', 'PDF İndir (A4) ile dosyayı kaydedip yazdırabilirsiniz.');
        return;
      }

      doc.open();
      doc.write(`<!doctype html>
<html lang="tr">
<head>
<meta charset="utf-8" />
<title>${docTitle.replace(/[<>&"]/g, '')}</title>
<style>
  @page { size: A4 landscape; margin: 0; }
  html, body { margin: 0; padding: 0; width: 100%; height: 100%; background: #fff; display: flex; align-items: center; justify-content: center; }
  img { max-width: 100%; max-height: 100vh; width: auto; height: auto; object-fit: contain; display: block; }
</style>
</head>
<body>
  <img id="roster-print-img" src="${dataUrl}" alt="Nöbet Çizelgesi" />
</body>
</html>`);
      doc.close();

      const triggerPrint = () => {
        try {
          iframe.contentWindow?.focus();
          iframe.contentWindow?.print();
        } catch {
          onTriggerToast?.('Yazdırma Desteklenmiyor', 'PDF İndir (A4) butonunu kullanarak yazdırabilirsiniz.');
        }
        window.setTimeout(() => {
          iframe.remove();
        }, 1500);
      };

      const imgEl = doc.getElementById('roster-print-img') as HTMLImageElement | null;
      if (imgEl && !imgEl.complete) {
        imgEl.onload = () => window.setTimeout(triggerPrint, 80);
        imgEl.onerror = () => iframe.remove();
      } else {
        window.setTimeout(triggerPrint, 80);
      }
    } catch {
      onTriggerToast?.('Yazdırma Başlatılamadı', 'PDF İndir (A4) butonunu kullanarak yazdırabilirsiniz.');
    }
  };

  const handleExportTablePng = async (
    mode: 'share' | 'download',
    existing?: { canvas: HTMLCanvasElement; fileName: string }
  ) => {
    const canvas = existing?.canvas || (await buildRosterCanvasAsync());
    const prefix = activeExportTemplate === 'security' ? 'koruma-guvenlik-cizelge' : 'nobet-cizelgesi';
    const fileName =
      existing?.fileName ||
      `${prefix}-${calendarYear}-${String(calendarMonth).padStart(2, '0')}.png`;
    const ok = await shareCanvas(canvas, fileName, mode);
    if (ok) {
      if (mode === 'download') {
        setDownloadDone(true);
        window.setTimeout(() => setDownloadDone(false), 2000);
      } else {
        setShareDone(true);
        window.setTimeout(() => setShareDone(false), 2000);
      }
    }
  };

  const handleExportTablePdf = async (
    mode: 'share' | 'download',
    existing?: { canvas: HTMLCanvasElement; fileName?: string }
  ) => {
    const canvas = existing?.canvas || (await buildRosterCanvasAsync());
    const pdfBlob = canvasToA4LandscapePdfBlob(canvas);
    const monthNameSafe = MONTH_NAMES_TR[calendarMonth - 1].toLocaleUpperCase('tr-TR');
    const prefix =
      activeExportTemplate === 'security' ? 'KORUMA-GUVENLIK-' : '';
    const fileName = `${prefix}${monthNameSafe}-${calendarYear}-NOBET-CIZELGESI.pdf`;
    const ok = await sharePdfBlob(pdfBlob, fileName, mode);
    if (ok) {
      if (mode === 'download') {
        setPdfDownloadDone(true);
        window.setTimeout(() => setPdfDownloadDone(false), 2000);
      } else {
        setShareDone(true);
        window.setTimeout(() => setShareDone(false), 2000);
      }
    }
  };

  // Theme-integrated Material Design 3 surface tokens across all 8 Vardiya 112 themes
  const chromeBarBgClass = isLight
    ? isSandTheme
      ? 'bg-[#FCFBF8] border-stone-200/90 text-stone-900'
      : 'bg-white border-slate-200/90 text-slate-900'
    : `${themePreset.modalBgClass} text-slate-100`;
  const chromeToolbarBgClass = isLight
    ? isSandTheme
      ? 'bg-[#F5F2EB]/95 border-stone-200/90 text-stone-900'
      : 'bg-slate-50/95 border-slate-200/90 text-slate-900'
    : `${themePreset.dockBgClass} text-slate-100`;
  const chromeSheetBgClass = isLight
    ? isSandTheme
      ? 'bg-[#FCFBF8] border-stone-300/90 text-stone-900'
      : 'bg-white border-slate-200 text-slate-900'
    : `${themePreset.modalBgClass} text-slate-100`;
  const chromeBorderClass = isLight
    ? isSandTheme
      ? 'border-stone-200/90'
      : 'border-slate-200/90'
    : 'border-white/10';
  const chromeSubtleBtnClass = isLight
    ? isSandTheme
      ? 'bg-white hover:bg-stone-100 active:bg-stone-200/70 border-stone-300/90 text-stone-800'
      : 'bg-white hover:bg-slate-100 active:bg-slate-200/70 border-slate-200/95 text-slate-800'
    : 'bg-white/[0.05] hover:bg-white/[0.10] active:bg-white/[0.14] border-white/12 text-slate-100';
  const chromeTonalBtnClass = isLight
    ? isSandTheme
      ? 'bg-stone-200/70 hover:bg-stone-200 text-stone-900'
      : 'bg-slate-100 hover:bg-slate-200/80 text-slate-900'
    : 'bg-white/[0.07] hover:bg-white/[0.12] text-slate-100';
  const chromeSegmentedBgClass = isLight
    ? isSandTheme
      ? 'bg-stone-200/70 border-stone-300/80'
      : 'bg-slate-100 border-slate-200/90'
    : 'bg-black/30 border-white/12';
  const chromeInputClass = isLight
    ? isSandTheme
      ? 'bg-white border-stone-300 text-stone-900 placeholder:text-stone-400 focus:border-orange-500'
      : 'bg-white border-slate-300 text-slate-900 placeholder:text-slate-400 focus:border-sky-600'
    : 'bg-slate-900/95 border-white/15 text-slate-100 placeholder:text-slate-400 focus:border-sky-400';
  const chromeMutedTextClass = isLight
    ? isSandTheme
      ? 'text-stone-600'
      : 'text-slate-500'
    : 'text-slate-400';
  const chromeDividerClass = isLight
    ? isSandTheme
      ? 'bg-stone-300/90'
      : 'bg-slate-200'
    : 'bg-white/12';
  const effectivePendingBadgeCount = Math.max(
    pendingLeaveRequestsCount,
    pendingLeaveRequests.length
  );
  const resolvedDutyDate = dutyQueryDate || todayISO;
  const resolvedDutyTime =
    dutyQueryTime ||
    `${String(new Date().getHours()).padStart(2, '0')}:${String(new Date().getMinutes()).padStart(2, '0')}`;

  const isOverviewFitted = zoom === 'overview' && pinchMultiplier <= 1.02;

  const handleToggleRowOrderMode = () => {
    if (activeUnit && !isAuthorizedAdmin) {
      setEntryRoleMode('admin');
      setShowTableEntryModal(true);
      return;
    }
    setIsTableEditMode(false);
    setSwapSourceSlot(null);
    setInlineRenameSlot(null);
    setMultiSelectMode(false);
    setSelectedCellKeys(new Set());
    setIsRowOrderMode((prev) => {
      const next = !prev;
      if (!next) {
        setDraftRowOrder(null);
      } else if (overviewScale < 0.72 && pinchMultiplierRef.current < 1.32) {
        applyProportionalZoom(1.32);
      }
      return next;
    });
  };

  const handleToggleInlineEditMode = () => {
    if (activeUnit && !isAuthorizedAdmin) {
      setEntryRoleMode('admin');
      setShowTableEntryModal(true);
      return;
    }
    setIsRowOrderMode(false);
    setDraftRowOrder(null);
    setRosterMode('personnel');
    setSwapSourceSlot(null);
    setInlineRenameSlot(null);
    setIsTableEditMode((prev) => {
      const next = !prev;
      if (next && overviewScale < 0.72 && pinchMultiplierRef.current < 1.38) {
        applyProportionalZoom(1.38);
      }
      return next;
    });
  };

  return (
    <div
      data-no-swipe="true"
      style={{
        backgroundColor: themePreset.bgPrimary,
        color: themePreset.textPrimary,
      }}
      className={
        embeddedAsAdminHome || embeddedInViewport
          ? 'relative flex-1 w-full h-full min-h-0 flex flex-col select-none overflow-hidden transition-colors duration-200'
          : 'fixed inset-0 z-40 flex flex-col select-none transition-colors duration-200'
      }
    >
      {/* TOP BAR: FULL-WIDTH COMPACT MONTH SWITCHER (Hidden on md+ in Desktop Workspace since merged into single-row toolbar) */}
      <header
        className={`flex items-center gap-1.5 px-2 sm:px-4 py-1.5 border-b flex-shrink-0 ${
          desktopWorkspaceMode && embeddedAsAdminHome ? 'md:hidden' : ''
        } ${!embeddedAsAdminHome && !embeddedInViewport ? 'safe-pt' : ''} ${chromeBarBgClass}`}
      >
        {!embeddedAsAdminHome && !embeddedInViewport && (
          <button
            type="button"
            onClick={onClose}
            className={`min-h-[38px] px-2.5 rounded-xl border text-xs font-semibold flex items-center gap-1 transition-all duration-150 active:scale-[0.97] cursor-pointer shrink-0 whitespace-nowrap ${chromeSubtleBtnClass}`}
            aria-label="Takvime Dön"
          >
            <ArrowLeft className="w-4 h-4 shrink-0" />
            <span className="hidden sm:inline">Takvim</span>
          </button>
        )}

        <div
          className={`flex-1 min-w-0 flex items-center justify-between gap-1 border rounded-xl p-0.5 ${chromeSegmentedBgClass}`}
        >
          <button
            type="button"
            onClick={handlePrevMonth}
            className={`w-10 h-9 rounded-lg flex items-center justify-center transition-all duration-150 active:scale-95 cursor-pointer shrink-0 ${
              isLight ? 'hover:bg-black/5 text-slate-700' : 'hover:bg-white/10 text-slate-200'
            }`}
            title={`Önceki Ay (${prevMonthLabel})`}
            aria-label="Önceki Ay"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => {
              setMonthPickerYear(calendarYear);
              setShowMonthPickerModal(true);
            }}
            className={`flex-1 min-w-0 h-9 rounded-lg flex items-center justify-center gap-1.5 font-display text-sm font-bold tracking-tight px-2 whitespace-nowrap tabular-nums select-none transition cursor-pointer ${
              isLight ? 'hover:bg-black/5 text-slate-900' : 'hover:bg-white/10 text-white'
            }`}
            title="Takvimden Ay ve Yıl Seç"
            aria-label="Takvimden Ay ve Yıl Seç"
          >
            <Calendar className="w-3.5 h-3.5 text-orange-500 shrink-0" />
            <span className="truncate">
              {MONTH_NAMES_TR[calendarMonth - 1]} {calendarYear}
            </span>
          </button>

          <button
            type="button"
            onClick={handleNextMonth}
            className={`w-10 h-9 rounded-lg flex items-center justify-center transition-all duration-150 active:scale-95 cursor-pointer shrink-0 ${
              isLight ? 'hover:bg-black/5 text-slate-700' : 'hover:bg-white/10 text-slate-200'
            }`}
            title={`Sonraki Ay (${nextMonthLabel})`}
            aria-label="Sonraki Ay"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* COMPACT ERGONOMIC CONTEXT & ACTION TOOLBAR */}
      <div
        className={`px-2 sm:px-4 py-1.5 border-b flex-shrink-0 space-y-1.5 ${chromeToolbarBgClass}`}
      >
        {/* Dedicated Full-Width Institution Selector Row for Admin View */}
        {isAdminBureauMode && (
          <button
            type="button"
            onClick={() => {
              triggerHaptic('light');
              setQuickUnitSearchQuery('');
              setShowQuickUnitPickerSheet(true);
            }}
            className={`w-full rounded-xl border px-2.5 py-2 flex items-center justify-between gap-2.5 text-left transition active:scale-[0.99] cursor-pointer ${
              showAdminWelcome
                ? isLight
                  ? 'bg-orange-50/90 hover:bg-orange-100/80 border-orange-300 text-slate-900'
                  : 'bg-orange-500/12 hover:bg-orange-500/18 border-orange-500/45 text-white'
                : isLight
                ? 'bg-slate-100/90 hover:bg-slate-200/75 border-slate-200/90 text-slate-900'
                : 'bg-slate-900/85 hover:bg-slate-900 border-slate-800 text-slate-100'
            }`}
            title="Kurum seçmek veya değiştirmek için dokunun"
          >
            <div className="flex items-center gap-2.5 min-w-0 flex-1">
              <div
                className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${chromeTonalBtnClass}`}
                aria-hidden="true"
              >
                <Building2 className="w-4 h-4" style={{ color: themePreset.accentHex }} />
              </div>

              <div className="min-w-0 flex-1">
                {showAdminWelcome ? (
                  <>
                    <div className="flex items-center gap-1.5 overflow-hidden">
                      <span
                        className={`text-[10px] font-extrabold uppercase tracking-wider px-1.5 py-0.5 rounded-md shrink-0 ${
                          isLight
                            ? 'bg-orange-200/80 text-orange-900'
                            : 'bg-orange-500/25 text-orange-200'
                        }`}
                      >
                        KURUM SEÇİMİ
                      </span>
                      <span className={`text-[10px] font-medium truncate ${chromeMutedTextClass}`}>
                        · {allUnits.length} Kayıtlı Birim
                      </span>
                    </div>
                    <div
                      className={`mt-0.5 text-xs sm:text-sm font-extrabold truncate ${
                        isLight ? 'text-slate-900' : 'text-white'
                      }`}
                    >
                      Çizelgeyi açmak için üstten kurum seçiniz
                    </div>
                  </>
                ) : (
                  <>
                    <div className="flex items-center gap-1.5 overflow-hidden">
                      <span
                        className={`text-[10px] font-extrabold uppercase tracking-wider px-1.5 py-0.5 rounded-md shrink-0 ${
                          isLight
                            ? 'bg-orange-100 text-orange-800 border border-orange-200'
                            : 'bg-orange-500/15 text-orange-300 border border-orange-500/30'
                        }`}
                      >
                        {activeUnit
                          ? getInstitutionMeta(activeUnit.institutionType).shortLabel
                          : 'Kurum'}
                      </span>
                      {activeUnit?.city && (
                        <span className={`text-[10px] font-bold uppercase tracking-wide shrink-0 ${chromeMutedTextClass}`}>
                          {activeUnit.city}
                        </span>
                      )}
                      <span className={`text-[10px] font-medium truncate ${chromeMutedTextClass}`}>
                        ·{' '}
                        {isMultiPersonGroupBasedUnit
                          ? `${activeUnit?.numGroups || settings.numGroups} Grup`
                          : `${allTablePersonnel.length || activeUnit?.numGroups || settings.numGroups} Personel`}
                      </span>
                    </div>

                    <div
                      className={`mt-0.5 text-xs sm:text-sm font-extrabold truncate ${
                        isLight ? 'text-slate-900' : 'text-white'
                      }`}
                    >
                      {activeUnit?.name || allUnits[0]?.name || 'Kayıtlı Kurum Seçin'}
                    </div>
                  </>
                )}
              </div>
            </div>

            <span
              className={`h-8 px-2.5 rounded-lg border text-[11px] font-bold inline-flex items-center gap-1 shrink-0 whitespace-nowrap ${
                showAdminWelcome
                  ? 'bg-orange-600 border-orange-500 text-white'
                  : isLight
                  ? 'bg-white border-slate-300 text-slate-800 shadow-2xs'
                  : 'bg-slate-800 border-slate-700 text-slate-100'
              }`}
            >
              <span>Kurum Seç</span>
              <ChevronDown className="w-3.5 h-3.5 opacity-80" />
            </span>
          </button>
        )}

        {!(isAdminBureauMode && showAdminWelcome) && (
        <div className="w-full flex items-center justify-between gap-x-2 gap-y-1.5 flex-wrap">
          {/* Left: Desktop Merged Month Switcher + Quick View Toggle (Admin) OR Personnel Identity (User) */}
          {isAdminBureauMode ? (
            <div className="flex items-center gap-1.5 min-w-0 shrink-0">
              {desktopWorkspaceMode && embeddedAsAdminHome && (
                <div
                  className={`hidden md:inline-flex items-center gap-0.5 border rounded-xl p-0.5 shrink-0 ${chromeSegmentedBgClass}`}
                >
                  <button
                    type="button"
                    onClick={handlePrevMonth}
                    className={`w-7 h-7 rounded-lg flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
                      isLight ? 'hover:bg-black/5 text-slate-700' : 'hover:bg-white/10 text-slate-200'
                    }`}
                    title={`Önceki Ay (${prevMonthLabel})`}
                    aria-label="Önceki Ay"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMonthPickerYear(calendarYear);
                      setShowMonthPickerModal(true);
                    }}
                    className={`min-w-[110px] xl:min-w-[128px] h-7 rounded-lg inline-flex items-center justify-center gap-1.5 font-display text-xs xl:text-[13px] font-bold tracking-tight px-2 whitespace-nowrap tabular-nums select-none transition cursor-pointer ${
                      isLight ? 'hover:bg-black/5 text-slate-900' : 'hover:bg-white/10 text-white'
                    }`}
                    title="Takvimden Ay ve Yıl Seç"
                    aria-label="Takvimden Ay ve Yıl Seç"
                  >
                    <Calendar className="w-3.5 h-3.5 text-orange-500 shrink-0" />
                    <span>
                      {MONTH_NAMES_TR[calendarMonth - 1]} {calendarYear}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={handleNextMonth}
                    className={`w-7 h-7 rounded-lg flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
                      isLight ? 'hover:bg-black/5 text-slate-700' : 'hover:bg-white/10 text-slate-200'
                    }`}
                    title={`Sonraki Ay (${nextMonthLabel})`}
                    aria-label="Sonraki Ay"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              )}

              {isMultiPersonGroupBasedUnit && (
                <button
                  type="button"
                  onClick={() => setRosterMode((m) => (m === 'personnel' ? 'groups' : 'personnel'))}
                  className={`h-8 px-2.5 rounded-xl border text-[11px] sm:text-xs font-semibold inline-flex items-center gap-1.5 transition-all duration-150 cursor-pointer whitespace-nowrap shrink-0 ${
                    rosterMode === 'personnel'
                      ? chromeSubtleBtnClass
                      : 'bg-sky-600 border-sky-500 text-white'
                  }`}
                  title="Personel İsimleri veya Grup Görünümü arasında geçiş yap"
                >
                  {rosterMode === 'personnel' ? (
                    <>
                      <Users className="w-3.5 h-3.5 shrink-0" />
                      <span>Personel</span>
                    </>
                  ) : (
                    <>
                      <Layers className="w-3.5 h-3.5 shrink-0" />
                      <span>Gruplar</span>
                    </>
                  )}
                </button>
              )}
            </div>
          ) : (
            <div className="flex items-center gap-1 sm:gap-1.5 min-w-0 flex-1">
              <div
                className={`min-w-0 flex-1 h-8 sm:min-h-[38px] px-2 sm:px-2.5 rounded-xl border text-[11px] sm:text-xs font-semibold flex items-center gap-1.5 overflow-hidden ${
                  isLight
                    ? 'bg-sky-50/90 border-sky-200 text-sky-950'
                    : 'bg-sky-950/50 border-sky-500/30 text-sky-100'
                }`}
                title={`${activeUnit?.name || 'Çizelge'} · ${
                  matchedActivePersonnel
                    ? `(${formatGroupTag(
                        matchedActivePersonnel.groupName,
                        matchedActivePersonnel.groupIdx
                      )}) ${matchedActivePersonnel.name}`
                    : activeProfileDisplayName
                }`}
              >
                <UserCheck className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-sky-500 shrink-0" />
                <span className="truncate">{activeProfileDisplayName}</span>
                {matchedActivePersonnel && isMultiPersonGroupBasedUnit && (
                  <span className={`hidden sm:inline font-medium shrink-0 ${isLight ? 'text-sky-700' : 'text-sky-300/85'}`}>
                    · {formatGroupTag(matchedActivePersonnel.groupName, matchedActivePersonnel.groupIdx)}
                  </span>
                )}
                {(activeUnit?.name || settings.activeUnitName) && (
                  <span className={`hidden md:inline font-medium truncate ${isLight ? 'text-sky-800/80' : 'text-sky-200/85'}`}>
                    · {activeUnit?.name || settings.activeUnitName}
                  </span>
                )}
              </div>

              <button
                type="button"
                onClick={() => handleOpenTableEntryModal('user')}
                className="w-8 h-8 sm:w-auto sm:min-h-[38px] sm:px-3 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold flex items-center justify-center gap-1 transition-all duration-150 active:scale-[0.97] cursor-pointer shrink-0 whitespace-nowrap shadow-xs"
                title="Talep Gir"
                aria-label="Talep Gir"
              >
                <Plus className="w-4 h-4 shrink-0" />
                <span className="hidden sm:inline">Talep Gir</span>
              </button>
            </div>
          )}

          {/* Right: Stepped Zoom + Multi-Select + Reference + Print + Tools (Wrap-safe across tablet & desktop) */}
          <div
            className={`flex items-center gap-1 sm:gap-1.5 flex-wrap justify-end ${
              isAdminBureauMode && !isMultiPersonGroupBasedUnit && !desktopWorkspaceMode
                ? 'w-full justify-between sm:w-auto sm:justify-end sm:ml-auto'
                : 'ml-auto'
            }`}
          >
            {/* Stepped Viewport-Centered Zoom Control (- | 1.0x..3.5x | +) */}
            <div
              className={`inline-flex items-center p-0.5 rounded-xl border shrink-0 ${chromeSegmentedBgClass}`}
            >
              <button
                type="button"
                onClick={() => cycleZoom(-1)}
                disabled={isOverviewFitted}
                className={`w-6 sm:w-7 h-7 rounded-[9px] disabled:opacity-30 flex items-center justify-center transition active:scale-95 cursor-pointer ${
                  isLight ? 'hover:bg-white/80 text-slate-700' : 'hover:bg-white/10 text-slate-200'
                }`}
                title="Kademeli Uzaklaştır"
                aria-label="Uzaklaştır"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                onClick={() => applyProportionalZoom(isOverviewFitted ? 1.12 : 1)}
                className={`h-7 min-w-[36px] sm:min-w-[40px] px-1 sm:px-1.5 rounded-[9px] text-[10.5px] sm:text-[11px] font-bold font-mono tabular-nums flex items-center justify-center transition-all duration-150 cursor-pointer whitespace-nowrap ${
                  !isOverviewFitted
                    ? 'bg-emerald-600 text-white shadow-2xs'
                    : isLight
                    ? 'text-slate-700 hover:text-slate-950 hover:bg-white/80'
                    : 'text-slate-200 hover:text-white hover:bg-white/10'
                }`}
                title={
                  isOverviewFitted
                    ? 'Kademeli Yakınlaştır (1.12x)'
                    : '1.0x Görünümüne Sıfırla'
                }
              >
                {formatZoomStepLabel(pinchMultiplier)}
              </button>

              <button
                type="button"
                onClick={() => cycleZoom(1)}
                disabled={pinchMultiplier >= MAX_ZOOM_MULT - 0.01}
                className={`w-6 sm:w-7 h-7 rounded-[9px] disabled:opacity-30 flex items-center justify-center transition active:scale-95 cursor-pointer ${
                  isLight ? 'hover:bg-white/80 text-slate-700' : 'hover:bg-white/10 text-slate-200'
                }`}
                title="Kademeli Yakınlaştır"
                aria-label="Yakınlaştır"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
            </div>

            {!isAdminBureauMode && isMultiPersonGroupBasedUnit && (
              <button
                type="button"
                onClick={() => setRosterMode((m) => (m === 'personnel' ? 'groups' : 'personnel'))}
                className={`hidden lg:inline-flex h-8 px-2.5 rounded-xl border text-xs font-semibold items-center gap-1.5 transition-all duration-150 cursor-pointer whitespace-nowrap shrink-0 ${
                  rosterMode === 'personnel'
                    ? chromeSubtleBtnClass
                    : 'bg-sky-600 border-sky-500 text-white'
                }`}
              >
                {rosterMode === 'personnel' ? (
                  <>
                    <Users className="w-3.5 h-3.5 shrink-0" />
                    <span>Personel</span>
                  </>
                ) : (
                  <>
                    <Layers className="w-3.5 h-3.5 shrink-0" />
                    <span>Gruplar</span>
                  </>
                )}
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                if (multiSelectMode) {
                  clearBulkSelection();
                } else {
                  setMultiSelectMode(true);
                  setShowCustomizePanel(false);
                }
              }}
              className={`h-8 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition-all duration-150 active:scale-[0.97] cursor-pointer whitespace-nowrap shrink-0 ${
                selectedCellsList.length > 0 ? 'px-2.5' : 'w-8 2xl:w-auto 2xl:px-2.5'
              } ${
                multiSelectMode || selectedCellsList.length > 1
                  ? 'bg-indigo-600 border-indigo-500 text-white shadow-xs'
                  : chromeSubtleBtnClass
              }`}
              title="Bölmeleri basılı tutup sürükleyerek veya dokunarak toplu seç"
              aria-label="Toplu Seç"
            >
              <CheckSquare className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
              {selectedCellsList.length > 0 ? (
                <span>Seçili ({selectedCellsList.length})</span>
              ) : (
                <span className="hidden 2xl:inline">Toplu Seç</span>
              )}
            </button>

            {canEditReference && (
              <button
                type="button"
                onClick={() => openReferenceModal()}
                className={`h-8 px-2.5 rounded-xl border text-[11px] sm:text-xs font-bold flex items-center justify-center gap-1.5 transition-all duration-150 active:scale-[0.97] cursor-pointer whitespace-nowrap shrink-0 ${
                  isSecurityMode
                    ? 'bg-teal-600 hover:bg-teal-500 border-teal-500 text-white shadow-xs'
                    : 'bg-orange-600 hover:bg-orange-500 border-orange-500 text-white shadow-xs'
                }`}
                title="Nöbet başlangıç tarihini, kişiyi ve döngü sırasını belirle (Referans Ver)"
                aria-label="Referans Ver"
              >
                <CalendarClock className="w-3.5 h-3.5 shrink-0" />
                <span>Referans</span>
              </button>
            )}

            {isAdminBureauMode && (
              <>
                <button
                  type="button"
                  onClick={handleToggleRowOrderMode}
                  className={`relative h-8 px-2.5 rounded-xl border text-[11px] sm:text-xs font-semibold flex items-center gap-1.5 transition-all duration-150 active:scale-[0.97] cursor-pointer whitespace-nowrap shrink-0 ${
                    isRowOrderMode
                      ? 'bg-emerald-600 border-emerald-500 text-white shadow-xs'
                      : chromeSubtleBtnClass
                  }`}
                  title="Vardiya günleri değişmeden personel sıralamasını yukarı/aşağı düzenle"
                  aria-label="Personel Sıralaması"
                >
                  <ArrowUpDown className="w-3.5 h-3.5 shrink-0" />
                  <span className="hidden sm:inline">{isRowOrderMode ? 'Sıralama Açık' : 'Sırala'}</span>
                  {officialDocMeta.customRowOrder.length > 0 && !isRowOrderMode && (
                    <span
                      className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0"
                      title="Özel personel sıralaması aktif"
                    />
                  )}
                </button>
                <span className={`hidden 2xl:block w-px h-5 shrink-0 ${chromeDividerClass}`} aria-hidden="true" />
                <button
                  type="button"
                  onClick={handleToggleInlineEditMode}
                  className={`hidden 2xl:inline-flex h-8 px-2.5 rounded-xl border text-xs font-semibold items-center gap-1.5 transition-all duration-150 cursor-pointer whitespace-nowrap shrink-0 ${
                    isTableEditMode
                      ? 'bg-amber-500 border-amber-400 text-slate-950 shadow-xs'
                      : chromeSubtleBtnClass
                  }`}
                  title="Tablo üzerinde doğrudan isim, görünüm sırası ve vardiya grubu yer değiştirme modunu aç/kapat"
                >
                  <ArrowLeftRight className="w-3.5 h-3.5 shrink-0" />
                  <span>{isTableEditMode ? 'Düzenleme Açık' : 'Sıra / Yer'}</span>
                </button>

                <button
                  type="button"
                  onClick={handleOpenStructureStudio}
                  className="hidden 2xl:inline-flex h-8 px-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold items-center gap-1.5 transition-all duration-150 cursor-pointer whitespace-nowrap shrink-0"
                  title="Grup adlarını, personel isimlerini ve sıralamayı düzenle"
                >
                  <Wrench className="w-3.5 h-3.5 shrink-0" />
                  <span>Grup / İsim</span>
                </button>

                {onOpenBureauModal && !embeddedAsAdminHome && (
                  <button
                    type="button"
                    onPointerDown={handleAdminButtonPointerDown}
                    onPointerUp={handleAdminButtonPointerEnd}
                    onPointerCancel={handleAdminButtonPointerEnd}
                    onPointerLeave={handleAdminButtonPointerEnd}
                    onContextMenu={(e) => e.preventDefault()}
                    onClick={() => handleAdminButtonClick('units')}
                    title="Dokun: Yönetim Merkezi · Basılı Tut: Hızlı Kurum Seç"
                    className="h-8 px-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer shrink-0 whitespace-nowrap select-none"
                  >
                    <ShieldCheck className="w-4 h-4 shrink-0" />
                    <span className="hidden sm:inline">
                      {isSuperAdmin ? 'Yönetici' : isAuthorizedAdmin ? 'Admin' : 'İdari Büro'}
                    </span>
                    {effectivePendingBadgeCount > 0 && (
                      <span className="px-1.5 py-0.5 rounded-md bg-amber-400 text-slate-950 text-[10px] font-bold leading-none tabular-nums">
                        {effectivePendingBadgeCount}
                      </span>
                    )}
                  </button>
                )}
              </>
            )}

            <button
              type="button"
              onClick={() => void handleOpenPngPreview()}
              className={`w-8 h-8 xl:w-auto xl:px-2.5 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition-all duration-150 active:scale-[0.97] cursor-pointer whitespace-nowrap shrink-0 ${chromeSubtleBtnClass}`}
              title="Resmi Çıktı Alma Ekranı (Yazdır / PDF / PNG)"
              aria-label="Resmi Çıktı Alma Ekranı"
            >
              <Printer className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
              <span className="hidden xl:inline">Çıktı / PDF</span>
            </button>

            <button
              type="button"
              onClick={() => void handleExportTablePng('share')}
              style={shareDone ? undefined : { backgroundColor: themePreset.accentHex }}
              className={`hidden md:inline-flex w-8 h-8 xl:w-auto xl:px-2.5 rounded-xl text-xs font-semibold items-center justify-center gap-1.5 transition-all duration-150 active:scale-[0.97] cursor-pointer whitespace-nowrap shrink-0 text-white hover:opacity-90 ${
                shareDone ? 'bg-emerald-600' : ''
              }`}
              title="Tabloyu Görsel Olarak Paylaş"
              aria-label="Paylaş"
            >
              {shareDone ? (
                <Check className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
              ) : (
                <Share2 className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
              )}
              <span className="hidden xl:inline">{shareDone ? 'Hazır' : 'Paylaş'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setShowCustomizePanel(false);
                setShowToolsSheet(true);
              }}
              className={`w-8 h-8 lg:w-auto lg:px-2.5 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition-all duration-150 active:scale-[0.97] cursor-pointer shrink-0 ${
                showToolsSheet
                  ? 'bg-sky-600 border-sky-500 text-white'
                  : chromeSubtleBtnClass
              }`}
              title="Tablo Araçları ve Diğer İşlemler"
              aria-label="Tablo Araçları ve Diğer İşlemler"
            >
              <MoreVertical className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
              <span className="hidden lg:inline">Araçlar</span>
            </button>
          </div>
        </div>
        )}
      </div>

      {/* DESKTOP & TABLET COLLAPSIBLE WIDESCREEN LIVE DUTY STRIP (Controlled by Top Bar "Canlı Nöbet" button) */}
      {desktopWorkspaceMode && embeddedAsAdminHome && isAdminBureauMode && externalShowLivePanel && (
        <div className={`hidden md:block px-4 py-2.5 border-b flex-shrink-0 ${chromeToolbarBgClass}`}>
          <AdminLiveStatusPanel
            settings={settings}
            refHistory={refHistory}
            allNotes={notes}
            activeProfileName={activeProfileName}
            dutyQueryDate={resolvedDutyDate}
            dutyQueryTime={resolvedDutyTime}
            allUnits={allUnits}
            activeUnit={activeUnit}
            widescreen={true}
            onOpenShiftRefSettings={
              onOpenBureauModal ? () => onOpenBureauModal('reference') : undefined
            }
          />
        </div>
      )}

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
                <div className={`rounded-2xl border divide-y overflow-hidden ${chromeBorderClass} ${isLight ? 'divide-slate-200/80' : 'divide-white/10'}`}>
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
                    <span className={`text-[11px] font-semibold shrink-0 ${multiSelectMode ? 'text-indigo-500' : chromeMutedTextClass}`}>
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
                        <span className={`text-[11px] font-semibold shrink-0 ${isRowOrderMode ? 'text-emerald-500' : chromeMutedTextClass}`}>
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
                        <span className={`text-[11px] font-semibold shrink-0 ${isTableEditMode ? 'text-amber-500' : chromeMutedTextClass}`}>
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
                  style={{ backgroundColor: themePreset.accentHex }}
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
                <SlidersHorizontal className="w-4 h-4 shrink-0" style={{ color: themePreset.accentHex }} />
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

      {/* UNCONFIGURED NOTICE */}
      {!isConfigured && (
        <div
          className={`px-3.5 py-2 border-b text-xs font-medium flex items-center justify-center gap-2.5 flex-wrap flex-shrink-0 ${
            isLight
              ? 'bg-amber-50 border-amber-200 text-amber-950'
              : 'bg-amber-500/15 border-amber-500/30 text-amber-200'
          }`}
        >
          <span>
            Vardiyaların otomatik dolması için referans nöbet başlangıcı tanımlayın.
          </span>
          {canEditReference && (
            <button
              type="button"
              onClick={() => openReferenceModal()}
              className={`px-3 py-1 rounded-lg text-xs font-bold text-white cursor-pointer transition ${
                isSecurityMode ? 'bg-teal-600 hover:bg-teal-500' : 'bg-orange-600 hover:bg-orange-500'
              }`}
            >
              Referans Ver
            </button>
          )}
        </div>
      )}

      {/* DISPLAY-ONLY ROW REORDER BANNER (Shifts Never Change) */}
      {isRowOrderMode && (
        <div
          className={`px-3 sm:px-4 py-2 border-b text-xs font-medium flex items-center justify-between gap-2 flex-wrap flex-shrink-0 ${
            isLight
              ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
              : 'bg-emerald-500/15 border-emerald-400/40 text-emerald-100'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            <ArrowUpDown className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span className="truncate">
              {hasUnsavedRowOrder
                ? 'Sıralama değiştirildi — kalıcı olması için "Sıralamayı Kaydet" butonuna basın (vardiyalar değişmez).'
                : 'Vardiya günleri değişmeden personeli ↑ / ↓ ile sıralayın, ardından "Sıralamayı Kaydet" butonuna basın.'}
            </span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
            {effectiveCustomRowOrder.length > 0 && (
              <button
                type="button"
                disabled={savingRowOrder}
                onClick={handleResetDisplayRowOrder}
                className={`min-h-[34px] px-2.5 sm:px-3 rounded-lg border text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition disabled:opacity-50 ${
                  isLight
                    ? 'bg-white border-emerald-300 text-emerald-800 hover:bg-emerald-100'
                    : 'bg-slate-900/80 border-emerald-400/40 text-emerald-200 hover:bg-slate-800'
                }`}
              >
                <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                <span>Varsayılan Sıra</span>
              </button>
            )}
            <button
              type="button"
              disabled={savingRowOrder}
              onClick={handleCancelDisplayRowOrder}
              className={`min-h-[34px] px-2.5 sm:px-3 rounded-lg border text-xs font-semibold cursor-pointer transition disabled:opacity-50 ${
                isLight
                  ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                  : 'bg-slate-900/70 border-white/15 text-slate-200 hover:bg-slate-800'
              }`}
            >
              İptal
            </button>
            <button
              type="button"
              disabled={savingRowOrder}
              onClick={() => void handleSaveDisplayRowOrder(true)}
              className="min-h-[34px] px-3.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 active:scale-[0.98] disabled:opacity-60 text-white text-xs font-bold flex items-center gap-1.5 shadow-xs cursor-pointer transition"
            >
              <Save className="w-3.5 h-3.5 shrink-0" />
              <span>{savingRowOrder ? 'Kaydediliyor...' : 'Sıralamayı Kaydet'}</span>
            </button>
          </div>
        </div>
      )}

      {/* INLINE EDIT MODE STATUS BANNER */}
      {isTableEditMode && (
        <div
          className={`px-3 sm:px-4 py-2 border-b text-xs font-medium flex items-center justify-between gap-2 flex-wrap flex-shrink-0 ${
            isLight
              ? 'bg-amber-50 border-amber-300 text-amber-950'
              : 'bg-amber-500/20 border-amber-400/40 text-amber-100'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            <ArrowLeftRight className="w-4 h-4 text-amber-500 shrink-0" />
            <span className="truncate">
              {swapSourceSlot
                ? `Vardiya grubu yer değiştirme seçili: "${swapSourceSlot.personName}" — hedef kişinin ⇄ butonuna dokunun.`
                : hasUnsavedRowOrder
                ? 'Sıralama değiştirildi — kaydetmek için "Sıralamayı Kaydet" butonuna basın.'
                : 'Satır düzenleme açık: ↑/↓ görünüm sırasını (vardiya değişmez), ⇄ vardiya grubunu değiştirir, ✎ ismi düzenler.'}
            </span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
            {hasUnsavedRowOrder && (
              <button
                type="button"
                disabled={savingRowOrder}
                onClick={() => void handleSaveDisplayRowOrder(false)}
                className="min-h-[34px] px-3.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 active:scale-[0.98] disabled:opacity-60 text-white text-xs font-bold flex items-center gap-1.5 shadow-xs cursor-pointer transition"
              >
                <Save className="w-3.5 h-3.5 shrink-0" />
                <span>{savingRowOrder ? 'Kaydediliyor...' : 'Sıralamayı Kaydet'}</span>
              </button>
            )}
            {effectiveCustomRowOrder.length > 0 && (
              <button
                type="button"
                disabled={savingRowOrder}
                onClick={handleResetDisplayRowOrder}
                className={`min-h-[34px] px-3 rounded-lg border text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition disabled:opacity-50 ${
                  isLight
                    ? 'bg-white border-amber-300 text-amber-900 hover:bg-amber-100'
                    : 'bg-slate-900/80 border-amber-400/40 text-amber-200 hover:bg-slate-800'
                }`}
              >
                <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                <span>Varsayılan Sıra</span>
              </button>
            )}
            {swapSourceSlot && (
              <button
                type="button"
                onClick={() => setSwapSourceSlot(null)}
                className="min-h-[34px] px-3 rounded-lg bg-slate-900 text-amber-300 text-xs font-semibold cursor-pointer"
              >
                Seçimi İptal Et
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setDraftRowOrder(null);
                setIsTableEditMode(false);
                setSwapSourceSlot(null);
                setInlineRenameSlot(null);
              }}
              className="min-h-[34px] px-3 rounded-lg bg-amber-400 text-slate-950 text-xs font-bold cursor-pointer"
            >
              {hasUnsavedRowOrder ? 'Vazgeç' : 'Bitir'}
            </button>
          </div>
        </div>
      )}

      {/* SCROLLABLE OFFICIAL ROSTER SHEET VIEWPORT */}
      {(() => {
        const isDarkSheet = tablePrefs.tableTheme === 'dark';
        const isModernSheet = tablePrefs.tableTheme === 'modern';
        const isContrastSheet = tablePrefs.tableTheme === 'contrast';

        const outerViewportBgColor = isDarkSheet
          ? themePreset.bgPrimary
          : isLight
          ? isSandTheme
            ? '#EAE5D9'
            : '#E5EAF2'
          : themePreset.bgPrimary;

        const sheetCardClass = isDarkSheet
          ? 'bg-[#0b1222] text-slate-100 border-slate-700/90 shadow-[0_6px_24px_rgba(0,0,0,0.4)]'
          : isModernSheet
          ? 'bg-white text-slate-900 border-slate-200/95 shadow-[0_4px_20px_rgba(15,23,42,0.08)]'
          : 'bg-white text-slate-900 border-slate-300 shadow-[0_4px_18px_rgba(15,23,42,0.09)]';

        const cellBorderColor = isDarkSheet
          ? 'border-slate-700/85'
          : isContrastSheet
          ? 'border-slate-950'
          : isModernSheet
          ? 'border-slate-200'
          : 'border-slate-400/90';

        const strongBorderColor = isDarkSheet
          ? 'border-slate-500'
          : isModernSheet
          ? 'border-slate-400'
          : 'border-slate-900';

        const strongBorderBottom = isDarkSheet
          ? 'border-b-slate-500'
          : isModernSheet
          ? 'border-b-slate-400'
          : 'border-b-slate-900';

        const strongBorderRight = isDarkSheet
          ? 'border-r-slate-500'
          : isModernSheet
          ? 'border-r-slate-400'
          : 'border-r-slate-900';

        const strongBorderLeft = isDarkSheet
          ? 'border-l-slate-500'
          : isModernSheet
          ? 'border-l-slate-400'
          : 'border-l-slate-900';

        const headerBaseBg = isDarkSheet
          ? 'bg-[#11192d] text-slate-100'
          : isModernSheet
          ? 'bg-slate-50 text-slate-900'
          : 'bg-slate-50 text-slate-900';

        const todayHeaderBg = isDarkSheet
          ? 'bg-[#0c3554] text-sky-100 border-t-2 border-t-sky-400'
          : 'bg-sky-100 text-sky-950 border-t-2 border-t-sky-600';

        const weekendHeaderBg = isDarkSheet ? 'bg-[#21182c]' : 'bg-rose-50';

        // Semantic Status Color Tokens (consistent light/dark design system)
        const semanticTokens = {
          swapIn: isDarkSheet
            ? { bg: 'bg-sky-500/30', text: 'text-sky-100 font-bold' }
            : { bg: 'bg-[#bae6fd]', text: 'text-sky-950 font-bold' },
          swapOut: isDarkSheet
            ? { bg: 'bg-yellow-400/25', text: 'text-yellow-200 font-bold' }
            : { bg: 'bg-[#fde047]', text: 'text-amber-950 font-bold' },
          leave: isSecurityMode
            ? {
                bg: 'bg-[#00B0F0]',
                text: 'text-[#002060] font-extrabold text-[7.5px] tracking-tighter',
              }
            : isDarkSheet
            ? { bg: 'bg-[#7c3aed]', text: 'text-white font-bold text-[7.5px] tracking-tighter' }
            : { bg: 'bg-[#6d28d9]', text: 'text-white font-bold text-[7.5px] tracking-tighter' },
          icap: isSecurityMode
            ? isDarkSheet
              ? { bg: 'bg-[#F4B400]/80', text: 'text-slate-950 font-bold' }
              : { bg: 'bg-[#F4B400]', text: 'text-slate-950 font-bold' }
            : isDarkSheet
            ? { bg: 'bg-amber-400/30', text: 'text-amber-100 font-bold' }
            : { bg: 'bg-[#fef08a]', text: 'text-amber-950 font-bold' },
          extra: isDarkSheet
            ? { bg: 'bg-emerald-500/30', text: 'text-emerald-100 font-bold' }
            : { bg: 'bg-[#bbf7d0]', text: 'text-emerald-950 font-bold' },
          shift24: isDarkSheet
            ? { bg: 'bg-orange-500/30', text: 'text-orange-100 font-extrabold' }
            : { bg: 'bg-[#fed7aa]', text: 'text-orange-950 font-extrabold' },
          cleared: isDarkSheet
            ? { bg: 'bg-slate-800/70', text: 'text-slate-500 font-medium' }
            : { bg: 'bg-slate-100', text: 'text-slate-400 font-medium' },
        };

        const effectiveScale = Number(
          ((zoom === 'overview' ? overviewScale : 1) * pinchMultiplier).toFixed(4)
        );
        const isPinchZoomed = Math.abs(pinchMultiplier - 1) > 0.01;
        const isTransformedSheet = Math.abs(effectiveScale - 1) > 0.001;
        const useStickyHeaders = zoom !== 'overview' && !isPinchZoomed;
        const useTransformSticky = !useStickyHeaders;
        const stickyCornerTransformStyle: React.CSSProperties | undefined = useTransformSticky
          ? {
              transform:
                'translate3d(var(--roster-sticky-x, 0px), var(--roster-sticky-y, 0px), 0)',
              willChange: 'transform',
            }
          : undefined;
        const stickyTopTransformStyle: React.CSSProperties | undefined = useTransformSticky
          ? {
              transform: 'translate3d(0px, var(--roster-sticky-y, 0px), 0)',
              willChange: 'transform',
            }
          : undefined;
        const stickyLeftTransformStyle: React.CSSProperties | undefined = useTransformSticky
          ? {
              transform: 'translate3d(var(--roster-sticky-x, 0px), 0px, 0)',
              willChange: 'transform',
            }
          : undefined;
        const effectiveEditNameW = 'w-[202px] sm:w-[234px]';
        const effectiveRowOrderNameW = 'w-[172px] sm:w-[202px]';
        const stickyNameShadow =
          useStickyHeaders || isPinchZoomed
            ? isDarkSheet
              ? 'shadow-[4px_0_10px_-2px_rgba(0,0,0,0.55)]'
              : 'shadow-[4px_0_10px_-3px_rgba(15,23,42,0.18)]'
            : '';

        if (isAdminBureauMode && showAdminWelcome) {
          return (
            <div
              style={{ backgroundColor: outerViewportBgColor }}
              className="relative flex-1 min-h-0 overflow-hidden flex items-center justify-center p-4 sm:p-6 select-none"
            >
              <div
                className={`w-full max-w-md rounded-3xl border p-6 sm:p-7 text-center space-y-4 ${
                  isLight
                    ? 'bg-white/95 border-slate-200/90 text-slate-900 shadow-lg'
                    : 'bg-[#0e1526]/95 border-slate-800 text-slate-100 shadow-2xl'
                }`}
              >
                <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-orange-500 to-amber-600 text-white font-display font-black text-sm flex items-center justify-center mx-auto shadow-sm">
                  112
                </div>

                <div className="space-y-1.5">
                  <div className="text-xs font-bold text-orange-500">
                    Hoş Geldiniz, {adminDisplayName || 'Yönetici'}
                  </div>
                  <h2 className="font-display text-lg sm:text-xl font-black tracking-tight">
                    Yönetici Nöbet ve Vardiya Paneli
                  </h2>
                  <p
                    className={`text-xs sm:text-[13px] leading-relaxed ${
                      isLight ? 'text-slate-600' : 'text-slate-400'
                    }`}
                  >
                    Aylık vardiya çizelgelerini görüntülemek, personel sıralamasını düzenlemek ve
                    izin işlemlerini yönetmek için üst kısımdan kurum seçiniz.
                  </p>
                </div>

                <div className="pt-1 flex flex-col gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic('light');
                      setQuickUnitSearchQuery('');
                      setShowQuickUnitPickerSheet(true);
                    }}
                    className="w-full h-11 px-4 rounded-2xl bg-gradient-to-r from-orange-600 to-amber-500 hover:from-orange-500 hover:to-amber-400 text-white text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-2 transition cursor-pointer"
                  >
                    <Building2 className="w-4 h-4 shrink-0" />
                    <span>Üstten Kurum Seç ({allUnits.length})</span>
                  </button>

                  {activeUnit && (
                    <button
                      type="button"
                      onClick={() => {
                        triggerHaptic('light');
                        onDismissAdminWelcome?.();
                      }}
                      className={`w-full h-10 px-4 rounded-2xl border text-xs font-bold inline-flex items-center justify-center gap-1.5 transition cursor-pointer truncate ${
                        isLight
                          ? 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-700'
                          : 'bg-slate-900/90 hover:bg-slate-800 border-slate-800 text-slate-200'
                      }`}
                    >
                      <span className="truncate">{activeUnit.name} Çizelgesini Aç</span>
                      <ChevronRight className="w-3.5 h-3.5 shrink-0" />
                    </button>
                  )}
                </div>

                <div
                  className={`pt-2 border-t text-[11px] font-mono tabular-nums flex items-center justify-center gap-2 ${
                    isLight
                      ? 'border-slate-200/80 text-slate-500'
                      : 'border-slate-800/80 text-slate-400'
                  }`}
                >
                  <span>
                    {MONTH_NAMES_TR[calendarMonth - 1]} {calendarYear}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{allUnits.length} Kurum</span>
                  {pendingLeaveRequestsCount > 0 && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="text-orange-500 font-bold">
                        {pendingLeaveRequestsCount} Bekleyen Talep
                      </span>
                    </>
                  )}
                </div>
              </div>
            </div>
          );
        }

        return (
          <div className="relative flex-1 min-h-0 flex flex-col">
            {/* ZERO-SHIFT FLOATING MULTI-SELECT HELPER (overlays without pushing or resizing the table) */}
            {multiSelectMode && (
              <div
                className={`absolute top-2 left-1/2 -translate-x-1/2 z-40 max-w-[calc(100%-16px)] rounded-xl border shadow-lg backdrop-blur-md transition-opacity ${
                  isDragSelecting
                    ? 'pointer-events-none px-3 py-1.5 flex items-center gap-1.5 text-[11px] font-bold'
                    : 'pointer-events-auto px-2.5 sm:px-3 py-1.5 flex items-center gap-2 text-xs font-medium'
                } ${
                  isLight
                    ? 'bg-indigo-50/95 border-indigo-300 text-indigo-950'
                    : 'bg-indigo-950/92 border-indigo-400/50 text-indigo-100'
                }`}
              >
                <CheckSquare className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                <span className="truncate whitespace-nowrap tabular-nums">
                  {isDragSelecting
                    ? `Sürükleniyor · ${selectedCellsList.length} bölme`
                    : `Toplu seçim · ${selectedCellsList.length} bölme`}
                </span>
                {!isDragSelecting && (
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        if (rows.length === 0 || days.length === 0) return;
                        setSelectedCellKeys(
                          buildRectSelectionSet(0, 0, rows.length - 1, days.length - 1)
                        );
                      }}
                      className="min-h-[28px] px-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-semibold cursor-pointer whitespace-nowrap"
                    >
                      Tümünü Seç
                    </button>
                    <button
                      type="button"
                      onClick={clearBulkSelection}
                      className={`min-h-[28px] px-2.5 rounded-lg text-[11px] font-semibold cursor-pointer whitespace-nowrap ${
                        isLight ? 'bg-slate-900 text-white' : 'bg-white text-slate-950'
                      }`}
                    >
                      Bitir
                    </button>
                  </div>
                )}
              </div>
            )}

            <div
              ref={tableViewportRef}
              style={{ backgroundColor: outerViewportBgColor }}
              className={`relative flex-1 min-h-0 overflow-auto overscroll-x-contain flex p-1.5 sm:p-2.5 ${
                isDragSelecting ? 'touch-none select-none' : 'touch-pan-x touch-pan-y'
              }`}
            >
            {monthSwipeOffset >= 14 && (
              <div
                className={`pointer-events-none fixed left-3 top-1/2 -translate-y-1/2 z-30 px-3 py-2 rounded-2xl border shadow-lg text-xs font-extrabold flex items-center gap-1.5 transition-colors ${
                  monthSwipeOffset >= 18
                    ? 'bg-sky-600 border-sky-400 text-white'
                    : isLight
                    ? 'bg-white/95 border-slate-300 text-slate-800'
                    : 'bg-slate-900/95 border-slate-700 text-slate-100'
                }`}
              >
                <ChevronLeft className="w-4 h-4 shrink-0" />
                <span>{prevMonthLabel}</span>
              </div>
            )}
            {monthSwipeOffset <= -14 && (
              <div
                className={`pointer-events-none fixed right-3 top-1/2 -translate-y-1/2 z-30 px-3 py-2 rounded-2xl border shadow-lg text-xs font-extrabold flex items-center gap-1.5 transition-colors ${
                  monthSwipeOffset <= -18
                    ? 'bg-sky-600 border-sky-400 text-white'
                    : isLight
                    ? 'bg-white/95 border-slate-300 text-slate-800'
                    : 'bg-slate-900/95 border-slate-700 text-slate-100'
                }`}
              >
                <span>{nextMonthLabel}</span>
                <ChevronRight className="w-4 h-4 shrink-0" />
              </div>
            )}

            <div
              ref={sheetWrapperRef}
              style={{
                ...(zoom === 'overview' &&
                isTransformedSheet &&
                overviewMetrics.sheetWidthPx &&
                sheetNaturalBox.height > 0
                  ? {
                      width: `${Math.ceil(overviewMetrics.sheetWidthPx * effectiveScale) + 1}px`,
                      height: `${Math.ceil(sheetNaturalBox.height * effectiveScale) + 1}px`,
                    }
                  : zoom === 'overview' && !isTransformedSheet && overviewMetrics.sheetWidthPx
                  ? {
                      width: `${overviewMetrics.sheetWidthPx}px`,
                    }
                  : zoom !== 'overview' &&
                    isTransformedSheet &&
                    sheetNaturalBox.width > 0 &&
                    sheetNaturalBox.height > 0
                  ? {
                      width: `${Math.ceil(sheetNaturalBox.width * effectiveScale) + 1}px`,
                      height: `${Math.ceil(sheetNaturalBox.height * effectiveScale) + 1}px`,
                    }
                  : {}),
                ...(monthSwipeOffset !== 0
                  ? {
                      transform: `translate3d(${monthSwipeOffset}px, 0, 0)`,
                      transition: 'none',
                    }
                  : {
                      transition: 'transform 180ms cubic-bezier(0.22, 1, 0.36, 1)',
                    }),
              }}
              className={
                zoom === 'overview' || isTransformedSheet
                  ? `relative shrink-0 m-auto ${isTransformedSheet ? 'overflow-hidden' : ''}`
                  : 'relative block w-full min-w-full my-auto'
              }
            >
              <div
                ref={sheetContentRef}
                style={
                  zoom === 'overview' && overviewMetrics.sheetWidthPx
                    ? {
                        width: `${overviewMetrics.sheetWidthPx}px`,
                        ...(isTransformedSheet
                          ? {
                              transform: `scale(${effectiveScale})`,
                              transformOrigin: 'top left',
                            }
                          : {}),
                      }
                    : isTransformedSheet
                    ? {
                        width:
                          sheetNaturalBox.width > 0 ? `${sheetNaturalBox.width}px` : undefined,
                        transform: `scale(${effectiveScale})`,
                        transformOrigin: 'top left',
                      }
                    : undefined
                }
                className={`relative ${
                  zoom === 'overview' ? 'block' : 'block w-full min-w-max'
                } rounded-xl border p-2 sm:p-2.5 ${sheetCardClass}`}
              >
                {/* Official Sheet Header Line */}
                <div
                  className={`flex items-center justify-between gap-3 pb-1.5 mb-1.5 border-b flex-nowrap ${
                    isDarkSheet ? 'border-slate-700/80' : 'border-slate-200'
                  }`}
                >
                  <h1
                    className={`font-display text-[11px] sm:text-sm font-bold tracking-tight uppercase truncate min-w-0 ${
                      isDarkSheet ? 'text-slate-100' : 'text-slate-900'
                    }`}
                  >
                    {effectiveSheetTitle}
                  </h1>
                  <span
                    className={`text-[9.5px] sm:text-[11px] font-medium whitespace-nowrap tabular-nums shrink-0 ${
                      isDarkSheet ? 'text-slate-400' : 'text-slate-600'
                    }`}
                  >
                    {settings.is24HourSystem
                      ? `24 Saat Sistemi (${settings.shift24Start})`
                      : settings.groupCycleMode === 'SECURITY_NWH'
                      ? `Güvenlik · Hafta İçi A(${settings.nightStart}-${settings.nightEnd}) · HS/Tatil S(${settings.dayStart}-${settings.dayEnd})`
                      : `S: ${settings.dayStart}-${settings.dayEnd} · A: ${settings.nightStart}-${settings.nightEnd}`}
                  </span>
                </div>

                {/* MATRIX TABLE (Full-width table-fixed: GPU-pinned left names & headers while zoomed) */}
                <table
                  ref={rosterTableRef}
                  style={
                    zoom !== 'overview' ? { minWidth: `${minTableWidthPx}px` } : undefined
                  }
                  className={`w-full border-separate border-spacing-0 table-fixed ${
                    isDarkSheet ? 'bg-[#0b1222] text-slate-100' : 'bg-white text-slate-900'
                  }`}
                >
                  <colgroup>
                    {showGroupColumn && <col className={sizeConfig.grupW} />}
                    <col className={sizeConfig.siraW} />
                    <col
                      className={
                        isTableEditMode
                          ? effectiveEditNameW
                          : isRowOrderMode
                          ? effectiveRowOrderNameW
                          : sizeConfig.nameW
                      }
                    />
                    {days.map((d) => (
                      <col key={`col-${d.isoDate}`} />
                    ))}
                    {tablePrefs.showTotalsColumn && (
                      <col className="w-[48px] sm:w-[56px]" />
                    )}
                  </colgroup>
                  <thead>
                    {/* Header Row 1: GRUP, #, PERSONEL ADI SOYADI, Day Numbers 1..31, Optional Totals */}
                    <tr className={headerBaseBg}>
                      {showGroupColumn && (
                        <th
                          rowSpan={2}
                          style={stickyCornerTransformStyle}
                          className={`${
                            useStickyHeaders ? 'sticky top-0 left-0 z-30' : 'relative z-40'
                          } border-t border-l border-r border-b-[2px] ${cellBorderColor} ${strongBorderBottom} ${headerBaseBg} text-center font-bold align-middle p-0 overflow-hidden ${sizeConfig.grupW}`}
                        >
                          <div className="w-full h-full flex items-center justify-center overflow-hidden">
                            <span
                              style={{
                                writingMode: 'vertical-rl',
                                transform: 'rotate(180deg)',
                              }}
                              className={`font-bold tracking-wider whitespace-nowrap leading-none ${sizeConfig.groupText}`}
                            >
                              GRUP
                            </span>
                          </div>
                        </th>
                      )}
                      <th
                        rowSpan={2}
                        style={stickyCornerTransformStyle}
                        className={`${
                          useStickyHeaders ? `sticky top-0 ${sizeConfig.siraLeft} z-30` : 'relative z-40'
                        } border-t ${!showGroupColumn ? 'border-l ' : ''}border-r border-b-[2px] ${cellBorderColor} ${strongBorderBottom} ${headerBaseBg} text-center font-bold leading-tight align-middle px-0.5 overflow-hidden ${sizeConfig.siraW} ${sizeConfig.dayNumText}`}
                      >
                        <div className="flex flex-col items-center justify-center leading-tight">
                          <span>{zoom === 'overview' ? '#' : 'NO'}</span>
                        </div>
                      </th>
                      <th
                        rowSpan={2}
                        style={stickyCornerTransformStyle}
                        className={`${
                          useStickyHeaders ? `sticky top-0 ${sizeConfig.nameLeft} z-30` : 'relative z-40'
                        } border-t border-r-[2px] border-b-[2px] ${cellBorderColor} ${strongBorderRight} ${strongBorderBottom} ${stickyNameShadow} ${headerBaseBg} text-left font-bold leading-tight align-middle px-2 overflow-hidden ${
                          isTableEditMode
                            ? effectiveEditNameW
                            : isRowOrderMode
                            ? effectiveRowOrderNameW
                            : sizeConfig.nameW
                        } ${sizeConfig.dayNumText}`}
                      >
                        <div className="flex flex-col items-start justify-center leading-tight truncate">
                          <span>{showGroupColumn ? 'PERSONEL' : 'GRUP'}</span>
                          <span className="opacity-75 font-semibold">
                            {showGroupColumn ? 'ADI SOYADI' : 'ADI'}
                          </span>
                        </div>
                      </th>
                      {days.map((d, dIdx) => {
                        const holidayName = getTurkishOfficialHolidayName(d.isoDate);
                        return (
                          <th
                            key={`num-${d.isoDate}`}
                            style={stickyTopTransformStyle}
                            onClick={() => {
                              if (multiSelectMode || selectedCellsList.length > 0) {
                                handleSelectEntireDayColumn(dIdx);
                              }
                            }}
                            title={
                              holidayName
                                ? `${d.dayNum} ${MONTH_NAMES_TR[calendarMonth - 1]} · Resmi Tatil: ${holidayName}`
                                : multiSelectMode
                                ? `${d.dayNum} ${MONTH_NAMES_TR[calendarMonth - 1]} sütununu toplu seç`
                                : undefined
                            }
                            className={`${
                              useStickyHeaders ? 'sticky top-0 z-20' : 'relative z-30'
                            } border-t border-r border-b ${cellBorderColor} text-center font-bold tabular-nums p-0 overflow-hidden ${sizeConfig.numRowH} ${sizeConfig.dayNumText} ${
                              multiSelectMode ? 'cursor-pointer hover:bg-indigo-500/20' : ''
                            } ${
                              tablePrefs.highlightToday && d.isToday
                                ? todayHeaderBg
                                : holidayName
                                ? isDarkSheet
                                  ? 'bg-[#421322] text-rose-200'
                                  : 'bg-rose-100 text-rose-900'
                                : tablePrefs.highlightWeekends && d.isWeekend
                                ? weekendHeaderBg
                                : headerBaseBg
                            }`}
                          >
                            {d.dayNum}
                          </th>
                        );
                      })}
                      {tablePrefs.showTotalsColumn && (
                        <th
                          rowSpan={2}
                          style={stickyTopTransformStyle}
                          className={`${
                            useStickyHeaders ? 'sticky top-0 z-20' : 'relative z-30'
                          } border-t border-r border-l-[2px] border-b-[2px] ${cellBorderColor} ${strongBorderLeft} ${strongBorderBottom} ${headerBaseBg} text-center font-bold leading-tight align-middle px-0.5 overflow-hidden ${sizeConfig.dayNumText}`}
                        >
                          <div className="flex flex-col items-center justify-center leading-tight">
                            <span>TOP</span>
                            <span className="text-[7px] opacity-70">NÖB/SA</span>
                          </div>
                        </th>
                      )}
                    </tr>

                    {/* Header Row 2: Vertical Rotated Turkish Weekday Names */}
                    <tr className={headerBaseBg}>
                      {days.map((d, dIdx) => {
                        const holidayName = getTurkishOfficialHolidayName(d.isoDate);
                        return (
                          <th
                            key={`wd-${d.isoDate}`}
                            style={stickyTopTransformStyle}
                            onClick={() => {
                              if (multiSelectMode || selectedCellsList.length > 0) {
                                handleSelectEntireDayColumn(dIdx);
                              }
                            }}
                            className={`${
                              useStickyHeaders ? `sticky ${sizeConfig.wdTop} z-20` : 'relative z-30'
                            } border-r border-b-[2px] ${cellBorderColor} ${strongBorderBottom} align-middle p-0 overflow-hidden ${sizeConfig.headerH} ${
                              multiSelectMode ? 'cursor-pointer hover:bg-indigo-500/20' : ''
                            } ${
                              tablePrefs.highlightToday && d.isToday
                                ? isDarkSheet
                                  ? 'bg-[#0c3554]'
                                  : 'bg-sky-100'
                                : holidayName
                                ? isDarkSheet
                                  ? 'bg-[#38101d]'
                                  : 'bg-rose-100'
                                : tablePrefs.highlightWeekends && d.isWeekend
                                ? weekendHeaderBg
                                : headerBaseBg
                            }`}
                          >
                            <div className="w-full h-full flex items-center justify-center overflow-hidden">
                              <span
                                style={{
                                  writingMode: 'vertical-rl',
                                  transform: 'rotate(180deg)',
                                }}
                                className={`font-semibold tracking-tight whitespace-nowrap leading-none ${sizeConfig.weekdayText} ${
                                  d.isWeekend || holidayName
                                    ? isDarkSheet
                                      ? 'text-rose-300'
                                      : 'text-rose-700'
                                    : isDarkSheet
                                    ? 'text-slate-300'
                                    : 'text-slate-700'
                                }`}
                              >
                                {d.weekdayUpper}
                              </span>
                            </div>
                          </th>
                        );
                      })}
                    </tr>
                  </thead>

                  <tbody>
                    {rows.map((row, rIdx) => {
                      const groupDividerBottomClass = tablePrefs.boldGroupDividers
                        ? `border-b-[2px] ${
                            isDarkSheet
                              ? 'border-b-slate-500'
                              : isModernSheet
                              ? 'border-b-slate-400'
                              : 'border-b-slate-900'
                          }`
                        : `border-b ${
                            isDarkSheet
                              ? 'border-b-slate-700/85'
                              : isModernSheet
                              ? 'border-b-slate-200'
                              : 'border-b-slate-400'
                          }`;

                      const groupBorderClass =
                        tablePrefs.boldGroupDividers && row.isLastInGroup
                          ? groupDividerBottomClass
                          : `border-b ${
                              isDarkSheet
                                ? 'border-b-slate-700/85'
                                : isModernSheet
                                ? 'border-b-slate-200'
                                : 'border-b-slate-400/90'
                            }`;

                      const isAltGroup = tablePrefs.zebraGroups && row.groupIdx % 2 === 1;
                      const highlightCurrentUserRow = !isAdminBureauMode && row.isCurrentUser;
                      const rowSurfaceBg = highlightCurrentUserRow
                        ? isDarkSheet
                          ? 'bg-[#2a2210]'
                          : 'bg-amber-50/90'
                        : isAltGroup
                        ? isDarkSheet
                          ? 'bg-[#121c30]'
                          : 'bg-slate-50/90'
                        : isDarkSheet
                        ? 'bg-[#0b1222]'
                        : 'bg-white';

                      // Opaque tonal surface on pinned name column so scrolling day cells never bleed through
                      const pinnedNameBg = highlightCurrentUserRow
                        ? isDarkSheet
                          ? 'bg-[#2d2411]'
                          : 'bg-amber-50'
                        : isAltGroup
                        ? isDarkSheet
                          ? 'bg-[#152036]'
                          : 'bg-slate-100'
                        : isDarkSheet
                        ? 'bg-[#0f172a]'
                        : 'bg-slate-50';

                      const groupColSurfaceBg =
                        !isAdminBureauMode && row.groupIdx === myGroupIdx
                          ? isDarkSheet
                            ? 'bg-[#0b2740] text-sky-200'
                            : 'bg-sky-50 text-sky-900'
                          : row.groupIdx % 2 === 1
                          ? isDarkSheet
                            ? 'bg-[#1e293b] text-slate-200'
                            : 'bg-slate-100 text-slate-800'
                          : isDarkSheet
                          ? 'bg-[#0f172a] text-slate-200'
                          : 'bg-slate-50 text-slate-900';

                      const nameColorClass =
                        row.roleColor === 'leader'
                          ? isDarkSheet
                            ? 'text-rose-300 font-bold'
                            : 'text-[#b91c1c] font-bold'
                          : row.roleColor === 'deputy'
                          ? isDarkSheet
                            ? 'text-sky-300 font-bold'
                            : 'text-[#1d4ed8] font-bold'
                          : isDarkSheet
                          ? 'text-slate-100 font-medium'
                          : 'text-slate-900 font-medium';

                      const rowTotal = rowTotalsMap[row.rowKey] || { shifts: 0, hours: 0 };

                      return (
                        <tr
                          key={row.rowKey}
                          className={`${sizeConfig.rowH} ${rowSurfaceBg} transition-colors duration-100`}
                        >
                          {/* Single Merged Vertical GRUP Column per Group (Pinned while zoomed) */}
                          {showGroupColumn && row.isFirstInGroup && (
                            <td
                              rowSpan={row.groupRowSpan}
                              title={row.groupTag}
                              style={stickyLeftTransformStyle}
                              className={`${
                                useStickyHeaders ? 'sticky left-0 z-10' : 'relative z-20'
                              } border-l border-r ${cellBorderColor} ${groupDividerBottomClass} text-center align-middle p-0 overflow-hidden ${sizeConfig.grupW} ${groupColSurfaceBg}`}
                            >
                              <div className="w-full h-full flex items-center justify-center overflow-hidden px-0.5">
                                {row.groupRowSpan >= 2 ? (
                                  <span
                                    style={{
                                      writingMode: 'vertical-rl',
                                      transform: 'rotate(180deg)',
                                    }}
                                    className={`font-bold tracking-tight whitespace-nowrap leading-none ${sizeConfig.groupText}`}
                                  >
                                    {row.groupTag}
                                  </span>
                                ) : (
                                  <span
                                    className={`font-bold tracking-tighter whitespace-nowrap leading-none truncate ${sizeConfig.groupText}`}
                                  >
                                    {row.groupTag.replace(/^Grup-/i, 'G')}
                                  </span>
                                )}
                              </div>
                            </td>
                          )}

                          {/* Pinned SIRA NO */}
                          <td
                            style={stickyLeftTransformStyle}
                            onClick={() => {
                              if (multiSelectMode || selectedCellsList.length > 0) {
                                handleSelectEntireRow(row);
                              }
                            }}
                            title={
                              multiSelectMode
                                ? `${row.displayLabel} satırının tamamını seç`
                                : undefined
                            }
                            className={`${
                              useStickyHeaders ? `sticky ${sizeConfig.siraLeft} z-10` : 'relative z-20'
                            } ${!showGroupColumn ? 'border-l ' : ''}border-r ${cellBorderColor} ${groupBorderClass} text-center font-semibold tabular-nums px-0.5 overflow-hidden ${sizeConfig.siraW} ${sizeConfig.nameText} ${pinnedNameBg} ${
                              isDarkSheet ? 'text-slate-400' : 'text-slate-500'
                            } ${multiSelectMode ? 'cursor-pointer hover:bg-indigo-500/20' : ''}`}
                          >
                            {row.siraNo}
                          </td>

                          {/* Pinned PERSONEL ADI SOYADI (Stays visible while zoomed & scrolling days) */}
                          <td
                            style={stickyLeftTransformStyle}
                            onClick={() => {
                              if (
                                !isTableEditMode &&
                                !isRowOrderMode &&
                                (multiSelectMode || selectedCellsList.length > 0)
                              ) {
                                handleSelectEntireRow(row);
                              }
                            }}
                            className={`${
                              useStickyHeaders ? `sticky ${sizeConfig.nameLeft} z-10` : 'relative z-20'
                            } border-r-[2px] ${strongBorderRight} ${stickyNameShadow} ${groupBorderClass} text-left px-1.5 sm:px-2 overflow-hidden ${
                              isTableEditMode
                                ? effectiveEditNameW
                                : isRowOrderMode
                                ? effectiveRowOrderNameW
                                : `${sizeConfig.nameW} truncate`
                            } ${sizeConfig.nameText} ${nameColorClass} ${
                              swapSourceSlot?.groupIdx === row.groupIdx &&
                              swapSourceSlot?.memberIdx === row.memberIdx
                                ? 'bg-amber-200 text-slate-950'
                                : pinnedNameBg
                            } ${
                              !isTableEditMode && !isRowOrderMode && multiSelectMode
                                ? 'cursor-pointer hover:bg-indigo-500/20'
                                : ''
                            }`}
                            title={row.displayLabel}
                          >
                            {isRowOrderMode ? (
                              <div className="flex items-center justify-between gap-1 w-full">
                                <span className="truncate flex-1 min-w-0">{row.tableNameLabel}</span>
                                {isAdminBureauMode && rowTotalsMap[row.rowKey] && (
                                  <span
                                    className={`text-[9px] font-mono font-semibold tabular-nums shrink-0 ${
                                      isDarkSheet ? 'text-slate-400' : 'text-slate-500'
                                    }`}
                                    title={`Aylık çalışma saati: ${rowTotalsMap[row.rowKey].hours} saat (${rowTotalsMap[row.rowKey].shifts} vardiya)`}
                                  >
                                    {rowTotalsMap[row.rowKey].hours}s
                                  </span>
                                )}
                                <div className="flex items-center gap-0.5 shrink-0">
                                  <button
                                    type="button"
                                    disabled={rIdx <= 0}
                                    onClick={() => handleMoveDisplayRow(rIdx, -1)}
                                    className="p-1 rounded bg-emerald-100 hover:bg-emerald-200 active:scale-95 disabled:opacity-25 text-emerald-950 cursor-pointer transition"
                                    title="Satırı Yukarı Al (Vardiya Değişmez)"
                                    aria-label={`${row.tableNameLabel} yukarı al`}
                                  >
                                    <ArrowUp className="w-3 h-3" />
                                  </button>
                                  <button
                                    type="button"
                                    disabled={rIdx >= rows.length - 1}
                                    onClick={() => handleMoveDisplayRow(rIdx, 1)}
                                    className="p-1 rounded bg-emerald-100 hover:bg-emerald-200 active:scale-95 disabled:opacity-25 text-emerald-950 cursor-pointer transition"
                                    title="Satırı Aşağı Al (Vardiya Değişmez)"
                                    aria-label={`${row.tableNameLabel} aşağı al`}
                                  >
                                    <ArrowDown className="w-3 h-3" />
                                  </button>
                                </div>
                              </div>
                            ) : isTableEditMode ? (
                              <div className="flex items-center justify-between gap-1 w-full">
                                {row.memberIdx >= 0 &&
                                inlineRenameSlot &&
                                inlineRenameSlot.groupIdx === row.groupIdx &&
                                inlineRenameSlot.memberIdx === row.memberIdx ? (
                                  <div className="flex items-center gap-0.5 flex-1 min-w-0">
                                    <input
                                      type="text"
                                      autoFocus
                                      value={inlineRenameSlot.value}
                                      onChange={(e) =>
                                        setInlineRenameSlot({
                                          ...inlineRenameSlot,
                                          value: e.target.value,
                                        })
                                      }
                                      onKeyDown={(e) => {
                                        if (e.key === 'Enter') void handleCommitInlineRename();
                                        if (e.key === 'Escape') setInlineRenameSlot(null);
                                      }}
                                      className="w-full min-w-0 px-1.5 py-0.5 text-[10px] font-semibold bg-white border border-sky-500 rounded text-slate-900 outline-none"
                                    />
                                    <button
                                      type="button"
                                      onClick={() => void handleCommitInlineRename()}
                                      className="p-1 rounded bg-emerald-600 text-white shrink-0 cursor-pointer"
                                      title="Kaydet"
                                    >
                                      <Check className="w-3 h-3" />
                                    </button>
                                  </div>
                                ) : (
                                  <div className="flex items-center justify-between gap-1 flex-1 min-w-0">
                                    <span className="truncate min-w-0">{row.tableNameLabel}</span>
                                    {isAdminBureauMode && rowTotalsMap[row.rowKey] && (
                                      <span
                                        className={`text-[9px] font-mono font-semibold tabular-nums shrink-0 ${
                                          isDarkSheet ? 'text-slate-400' : 'text-slate-500'
                                        }`}
                                        title={`Aylık çalışma saati: ${rowTotalsMap[row.rowKey].hours} saat (${rowTotalsMap[row.rowKey].shifts} vardiya)`}
                                      >
                                        {rowTotalsMap[row.rowKey].hours}s
                                      </span>
                                    )}
                                  </div>
                                )}

                                {(!inlineRenameSlot ||
                                  inlineRenameSlot.groupIdx !== row.groupIdx ||
                                  inlineRenameSlot.memberIdx !== row.memberIdx) && (
                                  <div className="flex items-center gap-0.5 shrink-0">
                                    <button
                                      type="button"
                                      disabled={rIdx <= 0}
                                      onClick={() => handleMoveDisplayRow(rIdx, -1)}
                                      className="p-1 rounded bg-slate-200 hover:bg-slate-300 disabled:opacity-30 text-slate-900 cursor-pointer"
                                      title="Satırı Yukarı Al (Vardiya Değişmez)"
                                    >
                                      <ArrowUp className="w-2.5 h-2.5" />
                                    </button>
                                    <button
                                      type="button"
                                      disabled={rIdx >= rows.length - 1}
                                      onClick={() => handleMoveDisplayRow(rIdx, 1)}
                                      className="p-1 rounded bg-slate-200 hover:bg-slate-300 disabled:opacity-30 text-slate-900 cursor-pointer"
                                      title="Satırı Aşağı Al (Vardiya Değişmez)"
                                    >
                                      <ArrowDown className="w-2.5 h-2.5" />
                                    </button>
                                    {row.memberIdx >= 0 && (
                                      <>
                                        <button
                                          type="button"
                                          disabled={structureSaving}
                                          onClick={() =>
                                            void handleInlineSwapClick(
                                              row.groupIdx,
                                              row.memberIdx,
                                              row.personName
                                            )
                                          }
                                          className={`p-1 rounded cursor-pointer ${
                                            swapSourceSlot?.groupIdx === row.groupIdx &&
                                            swapSourceSlot?.memberIdx === row.memberIdx
                                              ? 'bg-amber-500 text-slate-950'
                                              : swapSourceSlot
                                              ? 'bg-sky-600 text-white'
                                              : 'bg-sky-100 hover:bg-sky-200 text-sky-900'
                                          }`}
                                          title="Vardiya Grubu Yer Değiştir"
                                        >
                                          <ArrowLeftRight className="w-2.5 h-2.5" />
                                        </button>
                                        <button
                                          type="button"
                                          disabled={structureSaving}
                                          onClick={() =>
                                            setInlineRenameSlot({
                                              groupIdx: row.groupIdx,
                                              memberIdx: row.memberIdx,
                                              value: row.personName,
                                            })
                                          }
                                          className="p-1 rounded bg-amber-100 hover:bg-amber-200 text-amber-900 cursor-pointer"
                                          title="İsmi Düzenle"
                                        >
                                          <Pencil className="w-2.5 h-2.5" />
                                        </button>
                                      </>
                                    )}
                                  </div>
                                )}
                              </div>
                            ) : isAdminBureauMode && rowTotalsMap[row.rowKey] ? (
                              <div className="flex items-center justify-between gap-1 w-full">
                                <span className="truncate min-w-0">{row.tableNameLabel}</span>
                                <span
                                  className={`text-[9px] font-mono font-semibold tabular-nums shrink-0 ${
                                    isDarkSheet ? 'text-slate-400' : 'text-slate-500'
                                  }`}
                                  title={`Aylık çalışma saati: ${rowTotalsMap[row.rowKey].hours} saat (${rowTotalsMap[row.rowKey].shifts} vardiya)`}
                                >
                                  {rowTotalsMap[row.rowKey].hours}s
                                </span>
                              </div>
                            ) : (
                              row.tableNameLabel
                            )}
                          </td>

                          {/* Day Shift Cells (Consistent Semantic Design System + Press-and-Hold Multi-Select) */}
                          {days.map((day, dIdx) => {
                            const cell = cellMatrixByRow[row.rowKey]?.[dIdx] || {
                              code: '',
                              variant: 'normal' as const,
                              detailLabel: 'İstirahat',
                            };
                            const cellMultiKey = `${row.rowKey}::${dIdx}`;
                            const isMultiSelected = selectedCellKeys.has(cellMultiKey);
                            const isSingleSelected =
                              selectedCellKeys.size === 0 &&
                              selectedCell?.rowKey === row.rowKey &&
                              selectedCell?.dayIndex === dIdx;

                            let bgClass =
                              tablePrefs.highlightToday && day.isToday
                                ? isDarkSheet
                                  ? 'bg-sky-950/55'
                                  : 'bg-sky-50/90'
                                : tablePrefs.highlightWeekends && day.isWeekend
                                ? isDarkSheet
                                  ? 'bg-[#1a1527]'
                                  : 'bg-rose-50/65'
                                : rowSurfaceBg;

                            let textClass = isDarkSheet
                              ? cell.boldText
                                ? 'text-white font-extrabold'
                                : 'text-slate-100 font-semibold'
                              : cell.boldText
                              ? 'text-slate-950 font-extrabold'
                              : 'text-slate-900 font-semibold';

                            if (cell.isOfficialHoliday || cell.code === 'RT') {
                              textClass = isDarkSheet
                                ? 'text-rose-400 font-extrabold'
                                : 'text-red-700 font-extrabold';
                            }

                            if (cell.variant === 'swap-in') {
                              bgClass = semanticTokens.swapIn.bg;
                              textClass = semanticTokens.swapIn.text;
                            } else if (cell.variant === 'swap-out') {
                              bgClass = semanticTokens.swapOut.bg;
                              textClass = semanticTokens.swapOut.text;
                            } else if (cell.variant === 'leave') {
                              bgClass = semanticTokens.leave.bg;
                              textClass = semanticTokens.leave.text;
                            } else if (cell.variant === 'note') {
                              bgClass = semanticTokens.icap.bg;
                              textClass = semanticTokens.icap.text;
                            } else if (cell.variant === 'extra') {
                              bgClass = semanticTokens.extra.bg;
                              textClass = semanticTokens.extra.text;
                            } else if (cell.variant === 'shift24') {
                              bgClass = semanticTokens.shift24.bg;
                              textClass = semanticTokens.shift24.text;
                            } else if (cell.variant === 'cleared') {
                              bgClass = semanticTokens.cleared.bg;
                              textClass = semanticTokens.cleared.text;
                            }

                            return (
                              <td
                                key={`${row.rowKey}-${day.isoDate}`}
                                data-roster-row={rIdx}
                                data-roster-day={dIdx}
                                onPointerDown={(e) => handleCellPointerDown(e, rIdx, dIdx)}
                                onClick={(e) => handleCellClick(e, row, rIdx, dIdx, day.isoDate)}
                                onContextMenu={(e) => e.preventDefault()}
                                style={{
                                  WebkitTouchCallout: 'none',
                                  WebkitUserSelect: 'none',
                                }}
                                className={`relative border-r ${cellBorderColor} ${groupBorderClass} text-center align-middle p-0 cursor-pointer select-none transition-colors duration-100 overflow-hidden ${
                                  multiSelectMode || isDragSelecting ? 'touch-none' : ''
                                } ${bgClass} ${
                                  isMultiSelected
                                    ? 'ring-2 ring-inset ring-indigo-600 z-10'
                                    : isSingleSelected
                                    ? 'outline-2 outline-rose-600 -outline-offset-2 z-10'
                                    : ''
                                }`}
                              >
                                {isMultiSelected && (
                                  <span
                                    aria-hidden="true"
                                    className="pointer-events-none absolute inset-0 bg-indigo-500/25"
                                  />
                                )}
                                <span
                                  className={`relative block leading-none tabular-nums truncate ${
                                    cell.variant === 'leave'
                                      ? zoom === 'overview'
                                        ? 'text-[6.5px] sm:text-[7.5px]'
                                        : ''
                                      : sizeConfig.cellText
                                  } ${textClass}`}
                                >
                                  {cell.variant === 'leave' && zoom === 'overview'
                                    ? cell.code === 'İDARİ'
                                      ? 'İDR'
                                      : cell.code === 'ÜCR.İZ'
                                      ? 'ÜCR'
                                      : cell.code === 'RAPOR'
                                      ? 'RPR'
                                      : cell.code === 'Y.İZİN'
                                      ? 'Y.İZİN'
                                      : 'İZİN'
                                    : cell.code}
                                </span>
                              </td>
                            );
                          })}

                          {/* Optional Monthly Totals Column */}
                          {tablePrefs.showTotalsColumn && (
                            <td
                              className={`border-l-[2px] ${strongBorderColor} border-r ${cellBorderColor} ${groupBorderClass} text-center align-middle px-0.5 tabular-nums font-semibold overflow-hidden ${sizeConfig.nameText} ${pinnedNameBg}`}
                              title={`${row.displayLabel}: ${rowTotal.shifts} nöbet (${rowTotal.hours} saat)`}
                            >
                              {rowTotal.shifts}g/{rowTotal.hours}s
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>

                {/* Clean Semantic Legend */}
                {tablePrefs.showLegend && (
                  <div
                    className={`mt-2 pt-1.5 border-t flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[9.5px] sm:text-[10.5px] leading-snug ${
                      isDarkSheet
                        ? 'border-slate-700/80 text-slate-300'
                        : 'border-slate-200 text-slate-600'
                    }`}
                  >
                    <span
                      className={`font-semibold ${isDarkSheet ? 'text-rose-300' : 'text-[#b91c1c]'}`}
                    >
                      Kırmızı: Grup Sorumlusu
                    </span>
                    <span className="opacity-40" aria-hidden="true">·</span>
                    <span
                      className={`font-semibold ${isDarkSheet ? 'text-sky-300' : 'text-[#1d4ed8]'}`}
                    >
                      Mavi: Sorumlu Yrd.
                    </span>
                    <span className="opacity-40" aria-hidden="true">·</span>
                    <span className="tabular-nums">
                      <strong className={isDarkSheet ? 'text-white' : 'text-slate-900'}>S</strong>:
                      Sabah ({settings.dayStart}-{settings.dayEnd})
                    </span>
                    <span className="opacity-40" aria-hidden="true">·</span>
                    <span className="tabular-nums">
                      <strong className={isDarkSheet ? 'text-white' : 'text-slate-900'}>A</strong>:
                      Akşam ({settings.nightStart}-{settings.nightEnd})
                    </span>
                    <span className="opacity-40" aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1">
                      <span className={`inline-block w-2.5 h-2.5 rounded-[3px] border border-black/20 ${semanticTokens.icap.bg}`} />
                      <span>İcap</span>
                    </span>
                    <span className="opacity-40" aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1">
                      <span className={`inline-block w-2.5 h-2.5 rounded-[3px] border border-black/20 ${semanticTokens.extra.bg}`} />
                      <span>Ek Nöbet</span>
                    </span>
                    <span className="opacity-40" aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1">
                      <span className={`inline-block w-2.5 h-2.5 rounded-[3px] border border-black/20 ${semanticTokens.swapIn.bg}`} />
                      <span>Değişim</span>
                    </span>
                    <span className="opacity-40" aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1">
                      <span className={`inline-block w-2.5 h-2.5 rounded-[3px] border border-black/20 ${semanticTokens.shift24.bg}`} />
                      <span>24s Nöbet</span>
                    </span>
                    <span className="opacity-40" aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1">
                      <span className={`inline-block w-2.5 h-2.5 rounded-[3px] border border-black/20 ${semanticTokens.leave.bg}`} />
                      <span>İzinli</span>
                    </span>
                  </div>
                )}
              </div>
            </div>
            </div>
          </div>
        );
      })()}

      {/* BOTTOM BAR MODE A: M3 BULK MULTI-CELL ACTION PANEL */}
      {renderedBottomMode === 'bulk' && selectedCellsList.length > 0 ? (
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
      ) : (
        /* BOTTOM BAR MODE B: M3 SINGLE-CELL INSPECTION & QUICK-EDIT PANEL */
        renderedBottomMode === 'single' && selectedDetail && (
          <div
            className={`px-3 sm:px-4 py-2.5 border-t rounded-t-2xl shadow-[0_-6px_20px_rgba(0,0,0,0.12)] flex flex-col gap-2 flex-shrink-0 ${chromeBarBgClass}`}
          >
            <div className="flex items-center justify-between gap-2.5">
              <div className="min-w-0 flex-1">
                <div className={`text-[11px] font-medium truncate tabular-nums ${chromeMutedTextClass}`}>
                  {selectedDetail.day.dayNum} {MONTH_NAMES_TR[calendarMonth - 1]} {calendarYear} ·{' '}
                  {selectedDetail.day.weekdayUpper}
                  {rosterMode === 'personnel' && selectedDetail.row.roleColor === 'leader'
                    ? ' · Grup Sorumlusu'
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
        )
      )}

      {/* ADMIN HOME LOWER ZONE: MOBILE-ONLY COLLAPSIBLE LIVE STATUS CARD (Persistent mobile bottom nav lives in AdminWorkspaceShell) */}
      {embeddedAsAdminHome && isAdminBureauMode && !showAdminWelcome && renderedBottomMode === 'idle' && (
        <section
          aria-label="Yönetici Canlı Nöbet Durumu"
          className={`border-t flex flex-col flex-shrink-0 ${
            desktopWorkspaceMode ? 'md:hidden' : ''
          } ${chromeToolbarBgClass}`}
        >
          <div className="px-2.5 sm:px-4 pt-1 pb-1.5 flex flex-col gap-1.5">
            <div className="w-full max-w-5xl mx-auto flex items-center justify-center">
              <button
                type="button"
                onClick={() => setShowAdminLivePanel((prev) => !prev)}
                className={`min-h-[26px] px-3 rounded-full text-[11px] font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer ${
                  isLight
                    ? 'text-slate-500 hover:text-slate-800 hover:bg-black/5'
                    : 'text-slate-400 hover:text-slate-100 hover:bg-white/10'
                }`}
                title={showAdminLivePanel ? 'Canlı Nöbet Kartını Gizle' : 'Canlı Nöbet Kartını Göster'}
                aria-label={showAdminLivePanel ? 'Canlı Nöbet Kartını Gizle' : 'Canlı Nöbet Kartını Göster'}
              >
                {showAdminLivePanel ? (
                  <>
                    <ChevronDown className="w-3.5 h-3.5" />
                    <span>Durum Kartını Gizle</span>
                  </>
                ) : (
                  <>
                    <ChevronUp className="w-3.5 h-3.5" />
                    <span>Canlı Nöbet Durumunu Göster</span>
                  </>
                )}
              </button>
            </div>

            {showAdminLivePanel && (
              <AdminLiveStatusPanel
                settings={settings}
                refHistory={refHistory}
                allNotes={notes}
                activeProfileName={activeProfileName}
                dutyQueryDate={resolvedDutyDate}
                dutyQueryTime={resolvedDutyTime}
                allUnits={allUnits}
                activeUnit={activeUnit}
                onOpenShiftRefSettings={
                  onOpenBureauModal ? () => onOpenBureauModal('reference') : undefined
                }
              />
            )}
          </div>
        </section>
      )}

      {/* =====================================================================
          IN-TABLE LEAVE / ON-CALL (İCAP) / NOTE / SWAP ENTRY MODAL
          (WITH EXPLICIT YÖNETİCİ vs BİREYSEL KULLANICI DISTINCTION)
         ===================================================================== */}
      {showTableEntryModal && (
        <div
          onClick={() => setShowTableEntryModal(false)}
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-2.5 sm:p-4 animate-fade-in"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg max-h-[90vh] bg-slate-900 border border-slate-700 rounded-3xl shadow-2xl flex flex-col overflow-hidden text-slate-100"
          >
            {/* Header */}
            <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-slate-800 bg-slate-950/60 flex-shrink-0">
              <div className="min-w-0">
                <h2 className="text-sm font-black text-white truncate">
                  Tabloya İzin, İcap, Not veya Değişim İşle
                </h2>
                <p className="text-[11px] text-slate-400 truncate">
                  {isAdminBureauMode
                    ? 'Yetkili kurum yöneticisi (admin) resmi çizelge kaydı'
                    : 'Kendi izin, icap, nöbet değişimi veya not kaydınızı oluşturun'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowTableEntryModal(false)}
                className="w-8 h-8 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 flex items-center justify-center transition cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto p-4 space-y-3.5">
              {/* Role Mode Explanation Banner */}
              {!isAdminBureauMode || entryRoleMode === 'user' ? (
                <div className="p-2.5 rounded-2xl bg-sky-950/40 border border-sky-500/35 text-[11px] text-sky-200 font-semibold leading-snug">
                  👤 <strong>Personel Kaydı:</strong>{' '}
                  {activeUnit ? (
                    <>
                      Girdiğiniz izin, icap veya not talebi kurum onayına gönderilir. Onaylandığında
                      otomatik olarak <strong>takviminize ve aylık çizelgeye</strong> işlenir.
                    </>
                  ) : (
                    <>
                      Girdiğiniz izin, icap veya not kendi telefonunuzdaki tablonuza ve bireysel
                      takviminize kaydedilir.
                    </>
                  )}
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="p-2.5 rounded-2xl bg-rose-950/40 border border-rose-500/35 text-[11px] text-rose-200 font-semibold leading-snug">
                    🛡️ <strong>Yönetici (Admin) Resmi Veri Girişi:</strong> Girdiğiniz izin, icap veya
                    not doğrudan sunucuya işlenir; hem <strong>tüm kurumun ortak tablosunda</strong>{' '}
                    hem de <strong>ilgili personelin bireysel takviminde</strong> anında görünür.
                  </div>
                  {canEditReference && (
                    <div className="p-2.5 rounded-2xl bg-teal-950/40 border border-teal-500/35 flex items-center justify-between gap-2 flex-wrap">
                      <div className="text-[11px] text-teal-100 leading-snug min-w-0">
                        <div className="font-extrabold text-teal-300">
                          {isSecurityMode
                            ? 'Güvenlik Referans Başlangıcı Yap'
                            : 'Bu Hücreyi Nöbet Referansı Yap'}
                        </div>
                        <div className="text-teal-200/80 truncate">
                          {trDateFormatter(entryStartDate)} ·{' '}
                          {entryPersonName || settings.groupNames[entryGroupIdx] || `${entryGroupIdx + 1}. Grup`}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          const targetDate = entryStartDate;
                          const targetGroup = entryGroupIdx;
                          setShowTableEntryModal(false);
                          openReferenceModal({
                            groupIdx: targetGroup,
                            date: targetDate,
                            shiftType:
                              isSecurityMode && !isWeekendOrOfficialHoliday(targetDate)
                                ? 'AKSAM'
                                : isSecurityMode
                                ? 'AKSAM'
                                : 'GUNDUZ',
                          });
                        }}
                        className="px-3 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-[11px] font-extrabold flex items-center gap-1.5 transition cursor-pointer shrink-0"
                      >
                        <CalendarClock className="w-3.5 h-3.5" />
                        <span>Referans Ver</span>
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* Pending Approval Requests Banner: ONLY visible in Admin (İdari Büro) mode */}
              {isAdminBureauMode && pendingLeaveRequests.length > 0 && (
                <div className="p-3 rounded-2xl bg-amber-950/35 border border-amber-500/40 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-xs font-extrabold text-amber-300 flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5" />
                      <span>
                        Yönetici Onayı Bekleyen Talepler ({pendingLeaveRequests.length})
                      </span>
                    </div>
                    <span className="text-[10px] font-bold text-amber-200/80">
                      Onaylandığında Ana Takvime Geçer
                    </span>
                  </div>
                  <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
                    {pendingLeaveRequests.map((req) => {
                      const isFormReq =
                        req.type === 'İzin / Rapor' || req.type === 'Nöbet Değişimi';
                      const stageMeta = getRequestStageMeta(req);
                      const stagePerm = canUserSignCurrentStage({
                        req,
                        workerName:
                          myAdminDoc?.name ||
                          activeProfileName ||
                          currentUser?.displayName ||
                          '',
                        myAdminDoc,
                        isSuperAdmin,
                        isAuthorizedAdmin,
                        unit: activeUnit,
                        fallbackGroupMembers: settings.groupMembers,
                        fallbackGroupNames: settings.groupNames,
                      });

                      return (
                      <div
                        key={req.id}
                        className="p-2 rounded-xl bg-slate-950/90 border border-amber-500/30 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="font-extrabold text-white truncate flex items-center gap-1.5 flex-wrap">
                            <span>{req.personName}</span>
                            <span className="px-1.5 py-0.5 rounded-md bg-amber-500/20 text-amber-300 text-[10px] font-black">
                              {req.type === 'İcap Nöbeti'
                                ? `İcap (${req.swapShiftType === 'AKSAM' ? 'A' : 'S'})`
                                : req.type === 'Nöbet Değişimi'
                                ? `Değişim (${req.swapShiftType === 'AKSAM' ? 'Akşam - A' : 'Sabah - S'})`
                                : req.type}
                            </span>
                            <span className="px-1.5 py-0.5 rounded-md bg-purple-500/20 text-purple-300 text-[10px] font-black">
                              {countInclusiveDays(req.startDate, req.endDate || req.startDate)} Gün
                            </span>
                            <span
                              className={`px-1.5 py-0.5 rounded-md border text-[9.5px] font-bold ${stageMeta.colorClass}`}
                            >
                              {stageMeta.shortLabel}
                            </span>
                          </div>
                          <div className="text-[10.5px] text-slate-400 truncate">
                            {trDateFormatter(req.startDate)}
                            {req.endDate && req.endDate !== req.startDate
                              ? ` – ${trDateFormatter(req.endDate)} (${countInclusiveDays(
                                  req.startDate,
                                  req.endDate
                                )} Gün)`
                              : ''}{' '}
                            {req.desc ? `· ${req.desc}` : ''}
                          </div>
                        </div>

                        {isAuthorizedAdmin && activeUnit ? (
                          <div className="flex items-center gap-1 shrink-0">
                            {req.attachmentDataUrl && (
                              <button
                                type="button"
                                onClick={() =>
                                  setPreviewDoc({
                                    title: `${req.personName} · Rapor Fotoğrafı`,
                                    fileName: req.attachmentName || 'rapor_fotografi.jpg',
                                    mimeType: req.attachmentType || 'image/jpeg',
                                    dataUrl: req.attachmentDataUrl!,
                                  })
                                }
                                className="px-2 py-1 rounded-lg bg-purple-600/25 hover:bg-purple-600/40 border border-purple-400/40 text-purple-200 text-[10.5px] font-bold inline-flex items-center gap-1 cursor-pointer"
                                title="Rapor Fotoğrafını Görüntüle"
                              >
                                <Eye className="w-3 h-3" />
                                <span>Rapor</span>
                              </button>
                            )}
                            {stagePerm.canSign ? (
                              <button
                                type="button"
                                onClick={async () => {
                                  try {
                                    if (req.type === 'İzin / Rapor') {
                                      const reqDates = expandDateRangeISO(
                                        req.startDate,
                                        req.endDate || req.startDate
                                      );
                                      const conflict = findSecurityConcurrentLeaveConflict(
                                        reqDates,
                                        req.personName,
                                        activeUnitCloudNotes.length > 0
                                          ? activeUnitCloudNotes
                                          : notes,
                                        settings
                                      );
                                      if (conflict) {
                                        setEntryError(
                                          `Güvenlik sisteminde bir kişi izinliyken ikinci bir kişi izin alamaz. ${conflict.conflictPerson} (${conflict.conflictDates
                                            .slice(0, 3)
                                            .map(trDateFormatter)
                                            .join(', ')}${conflict.conflictDates.length > 3 ? ' ...' : ''}) zaten izinli.`
                                        );
                                        return;
                                      }
                                    }
                                    const signerLabel =
                                      myAdminDoc?.name ||
                                      currentUser?.displayName ||
                                      'Yetkili Yönetici';
                                    if (isFormReq) {
                                      const res = await advanceUnitLeaveRequestStageInCloud({
                                        reqDoc: req,
                                        signerName: signerLabel,
                                        overrideNextStatus: stagePerm.personalNextStatus,
                                        overrideApprovalKey: stagePerm.personalApprovalKey,
                                      });
                                      if (res.nextStatus === 'APPROVED') {
                                        onTriggerToast?.(
                                          'Talep Onaylandı & Ana Takvime İşlendi',
                                          `${req.personName} için ${res.addedDays} günlük ${req.type} kaydı ana takvime ve tabloya aktarıldı.`
                                        );
                                      } else {
                                        const nextMeta = getRequestStageMeta({
                                          ...req,
                                          status: res.nextStatus,
                                        });
                                        onTriggerToast?.(
                                          'Aşama Onaylandı',
                                          `${req.personName} talebi bir sonraki aşamaya iletildi: ${nextMeta.label}`
                                        );
                                      }
                                    } else {
                                      const daysCount = await approveUnitLeaveRequestInCloud(
                                        req,
                                        signerLabel
                                      );
                                      onTriggerToast?.(
                                        'Talep Onaylandı & Ana Takvime İşlendi',
                                        `${req.personName} için ${daysCount} günlük ${req.type} kaydı ana takvime ve tabloya aktarıldı.`
                                      );
                                    }
                                  } catch (e) {
                                    setEntryError(
                                      e instanceof Error ? e.message : 'Onaylama başarısız.'
                                    );
                                  }
                                }}
                                className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[10.5px] font-extrabold cursor-pointer"
                                title={stagePerm.reasonLabel || 'Aşamayı onayla'}
                              >
                                {stagePerm.personalButtonLabel || stageMeta.actionButtonLabel}
                              </button>
                            ) : (
                              <span
                                className={`px-2 py-1 rounded-lg border text-[10px] font-bold ${
                                  stagePerm.isSelfBlocked
                                    ? 'bg-rose-950/60 border-rose-500/40 text-rose-300'
                                    : 'bg-amber-950/50 border-amber-500/35 text-amber-300'
                                }`}
                                title={stagePerm.reasonLabel}
                              >
                                {stagePerm.waitingForLabel || stageMeta.shortLabel}
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={async () => {
                                try {
                                  await rejectOrDeleteUnitLeaveRequestInCloud(
                                    req.unitId,
                                    req.id,
                                    undefined,
                                    req.desc
                                  );
                                  onTriggerToast?.(
                                    'Talep Reddedildi',
                                    `${req.personName} personeline ret bildirimi gönderildi.`
                                  );
                                } catch (e) {
                                  setEntryError(
                                    e instanceof Error ? e.message : 'Reddetme başarısız.'
                                  );
                                }
                              }}
                              className="px-2 py-1 rounded-lg bg-rose-950 hover:bg-rose-900 text-rose-300 text-[10.5px] font-bold cursor-pointer"
                            >
                              Reddet
                            </button>
                          </div>
                        ) : (
                          <div className="flex items-center gap-1 shrink-0">
                            {req.attachmentDataUrl && (
                              <button
                                type="button"
                                onClick={() =>
                                  setPreviewDoc({
                                    title: `${req.personName} · Rapor Fotoğrafı`,
                                    fileName: req.attachmentName || 'rapor_fotografi.jpg',
                                    mimeType: req.attachmentType || 'image/jpeg',
                                    dataUrl: req.attachmentDataUrl!,
                                  })
                                }
                                className="px-2 py-0.5 rounded-md bg-purple-500/20 text-purple-200 text-[10px] font-extrabold inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Eye className="w-3 h-3" />
                                <span>Rapor</span>
                              </button>
                            )}
                            <span className="px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-300 text-[10px] font-extrabold shrink-0">
                              ⏳ Onay Bekliyor
                            </span>
                          </div>
                        )}
                      </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {entryError && (
                <div className="p-3 rounded-2xl bg-rose-500/15 border border-rose-500/40 text-rose-300 text-xs font-semibold">
                  {entryError}
                </div>
              )}

              {/* If Admin mode is selected, check if user is authorized by Ana Yönetici */}
              {entryRoleMode === 'admin' && !currentUser ? (
                <VardiyaGoogleAuthCard
                  isLight={false}
                  compact
                  onError={(msg) => setEntryError(msg)}
                />
              ) : entryRoleMode === 'admin' && !isAuthorizedAdmin ? (
                <div className="p-4 rounded-2xl bg-amber-950/30 border border-amber-500/40 text-center space-y-2.5">
                  <Lock className="w-7 h-7 text-amber-400 mx-auto" />
                  <div className="text-xs font-extrabold text-amber-200">
                    Hesabınızın ({currentUser?.email}) Kurum Admin Yetkisi Bulunmuyor
                  </div>
                  <p className="text-[11px] text-amber-200/80 leading-relaxed">
                    Kurum tablosuna resmi veri girebilmek için{' '}
                    <strong>Ana Yönetici</strong> tarafından admin olarak yetkilendirilmiş
                    olmanız gerekmektedir.
                  </p>
                </div>
              ) : (
                /* Data Entry Form (Active for Bireysel User OR Authorized Admin) */
                <div className="space-y-3">
                  {/* Record Type Selector Buttons — Separated Leave Categories, No Subcategory Strip, Admin-Only Actions Hidden for Personnel */}
                  <div>
                    <label className="block text-[11px] font-extrabold text-slate-400 mb-1.5">
                      Talep / İşlem Türü Seçin
                    </label>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                      {(
                        [
                          {
                            sub: 'Yıllık İzin' as const,
                            label: 'Yıllık İzin',
                            activeCls: 'bg-purple-600 border-purple-400 text-white',
                          },
                          {
                            sub: 'Mazeret İzni' as const,
                            label: 'Mazeret İzni',
                            activeCls: 'bg-indigo-600 border-indigo-400 text-white',
                          },
                          {
                            sub: 'İdari İzin' as const,
                            label: 'İdari İzin',
                            activeCls: 'bg-fuchsia-600 border-fuchsia-400 text-white',
                          },
                          {
                            sub: 'Ücretsiz İzin' as const,
                            label: 'Ücretsiz İzin',
                            activeCls: 'bg-violet-600 border-violet-400 text-white',
                          },
                          {
                            sub: 'Raporlu' as const,
                            label: 'Raporlu',
                            activeCls: 'bg-rose-600 border-rose-400 text-white',
                          },
                        ] as const
                      ).map((item) => {
                        const isSelected =
                          entryType === 'İzin / Rapor' && entryLeaveSubType === item.sub;
                        return (
                          <button
                            key={item.sub}
                            type="button"
                            onClick={() => {
                              setEntryType('İzin / Rapor');
                              setEntryLeaveSubType(item.sub);
                            }}
                            className={`py-2 px-2 rounded-xl text-[11.5px] font-extrabold border transition cursor-pointer ${
                              isSelected
                                ? item.activeCls
                                : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-600'
                            }`}
                          >
                            {item.label}
                          </button>
                        );
                      })}

                      <button
                        type="button"
                        onClick={() => setEntryType('Nöbet Değişimi')}
                        className={`py-2 px-2 rounded-xl text-[11.5px] font-extrabold border transition cursor-pointer ${
                          entryType === 'Nöbet Değişimi'
                            ? 'bg-sky-600 border-sky-400 text-white'
                            : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-600'
                        }`}
                      >
                        Nöbet Değişimi
                      </button>

                      {entryRoleMode === 'admin' && (
                        <>
                          <button
                            type="button"
                            onClick={() => setEntryType('İcap Nöbeti')}
                            className={`py-2 px-2 rounded-xl text-[11.5px] font-extrabold border transition cursor-pointer ${
                              entryType === 'İcap Nöbeti'
                                ? 'bg-[#fef08a] border-amber-500 text-slate-950'
                                : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-600'
                            }`}
                          >
                            İcap (S / A)
                          </button>

                          <button
                            type="button"
                            onClick={() => setEntryType('Nöbet Boşa Çıkarma')}
                            className={`py-2 px-2 rounded-xl text-[11.5px] font-extrabold border transition cursor-pointer ${
                              entryType === 'Nöbet Boşa Çıkarma'
                                ? 'bg-slate-200 border-white text-slate-950'
                                : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-600'
                            }`}
                          >
                            Nöbeti Boşa Çıkar
                          </button>

                          <button
                            type="button"
                            onClick={() => setEntryType('Ek Nöbet')}
                            className={`py-2 px-2 rounded-xl text-[11.5px] font-extrabold border transition cursor-pointer ${
                              entryType === 'Ek Nöbet'
                                ? 'bg-emerald-600 border-emerald-400 text-white'
                                : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-600'
                            }`}
                          >
                            Ek Nöbet (S / A)
                          </button>

                          <button
                            type="button"
                            onClick={() => setEntryType('24 Saat Nöbet')}
                            className={`py-2 px-2 rounded-xl text-[11.5px] font-extrabold border transition cursor-pointer ${
                              entryType === '24 Saat Nöbet'
                                ? 'bg-orange-500 border-orange-300 text-white'
                                : 'bg-orange-950/30 border-orange-500/40 text-orange-300 hover:bg-orange-500/20'
                            }`}
                          >
                            24 Saat Nöbet
                          </button>
                        </>
                      )}

                      <button
                        type="button"
                        onClick={() => setEntryType('Not')}
                        className={`py-2 px-2 rounded-xl text-[11.5px] font-extrabold border transition cursor-pointer ${
                          entryType === 'Not'
                            ? 'bg-amber-600 border-amber-400 text-white'
                            : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-600'
                        }`}
                      >
                        Tablo Notu
                      </button>
                    </div>
                  </div>

                  {/* Person & Group Selection (Locked to Own Identity in Personnel Mode) */}
                  {entryRoleMode === 'user' ? (
                    <div className="p-2.5 rounded-xl bg-emerald-950/30 border border-emerald-500/35 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-300">
                          Kendi Vardiya Satırınız
                        </div>
                        <div className="text-xs font-extrabold text-white mt-0.5">
                          {entryPersonName || matchedActivePersonnel?.name || cleanActiveProfile || 'Personel'} ·{' '}
                          {settings.groupNames[entryGroupIdx] || `${entryGroupIdx + 1}. Grup`}
                        </div>
                      </div>
                      <span className="px-2 py-0.5 rounded-lg bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 text-[10px] font-bold shrink-0">
                        Doğrulandı
                      </span>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-[10.5px] font-bold text-slate-400 mb-1">
                          İlgili Personel
                        </label>
                        {allTablePersonnel.length > 0 ? (
                          <select
                            value={entryPersonName}
                            onChange={(e) => {
                              const val = e.target.value;
                              setEntryPersonName(val);
                              const found = allTablePersonnel.find((p) => p.name === val);
                              if (found) setEntryGroupIdx(found.groupIdx);
                            }}
                            className="w-full px-2.5 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs font-bold outline-none"
                          >
                            <option value="">Personel Seçin...</option>
                            {allTablePersonnel.map((p, idx) => (
                              <option key={`${p.name}-${idx}`} value={p.name}>
                                ({p.groupName}) {p.name}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <input
                            type="text"
                            value={entryPersonName}
                            onChange={(e) => setEntryPersonName(e.target.value)}
                            placeholder="Personel Adı Soyadı"
                            className="w-full px-2.5 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs font-bold outline-none"
                          />
                        )}
                      </div>

                      <div>
                        <label className="block text-[10.5px] font-bold text-slate-400 mb-1">
                          Grup
                        </label>
                        <select
                          value={entryGroupIdx}
                          onChange={(e) => setEntryGroupIdx(parseInt(e.target.value, 10))}
                          className="w-full px-2.5 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs font-bold outline-none"
                        >
                          {Array.from({ length: settings.numGroups }, (_, i) => (
                            <option key={i} value={i}>
                              {settings.groupNames[i] || `${i + 1}. Grup`}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  )}

                  {/* Date & Optional End Date for Leave / On-Call / Cancel Shift */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[10.5px] font-bold text-slate-400 mb-1">
                        {entryType === 'İzin / Rapor' ||
                        entryType === 'İcap Nöbeti' ||
                        entryType === 'Nöbet Boşa Çıkarma' ||
                        entryType === '24 Saat Nöbet'
                          ? 'Başlangıç Tarihi'
                          : 'Tarih'}
                      </label>
                      <input
                        type="date"
                        value={entryStartDate}
                        onChange={(e) => setEntryStartDate(e.target.value)}
                        className="w-full px-2.5 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs font-bold outline-none"
                      />
                    </div>

                    {(entryType === 'İzin / Rapor' ||
                      entryType === 'İcap Nöbeti' ||
                      entryType === 'Nöbet Boşa Çıkarma' ||
                      entryType === '24 Saat Nöbet') && (
                      <div>
                        <label className="text-[10.5px] font-bold text-slate-400 flex items-center justify-between gap-1 mb-1">
                          <span>Bitiş Tarihi (Çok Günlü İse)</span>
                          {entryEndDate && entryEndDate >= entryStartDate && (
                            <span className="px-1.5 py-0.5 rounded-md bg-purple-500/20 text-purple-300 text-[10px] font-extrabold">
                              {countInclusiveDays(entryStartDate, entryEndDate)} Gün
                            </span>
                          )}
                        </label>
                        <input
                          type="date"
                          value={entryEndDate}
                          min={entryStartDate}
                          onChange={(e) => setEntryEndDate(e.target.value)}
                          className="w-full px-2.5 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs font-bold outline-none"
                        />
                      </div>
                    )}
                  </div>

                  {/* 24 Saat Nöbet Info (Admin Only) */}
                  {entryRoleMode === 'admin' && entryType === '24 Saat Nöbet' && (
                    <div className="p-2.5 rounded-2xl bg-orange-950/35 border border-orange-500/40 text-[11px] text-orange-200 leading-relaxed">
                      Personel eksikliğinde <strong>24 saat nöbet</strong> dönüşümü için seçili
                      gün(ler)e tam gün <strong>24</strong> kodu işlenir, aylık saate 24 saat olarak
                      eklenir ve takvimde turuncu rozetle gösterilir.
                    </div>
                  )}

                  {/* Nöbet Boşa Çıkarma Info (Admin Only) */}
                  {entryRoleMode === 'admin' && entryType === 'Nöbet Boşa Çıkarma' && (
                    <div className="p-2.5 rounded-2xl bg-slate-800/80 border border-slate-600 text-[11px] text-slate-200 leading-relaxed">
                      Seçili personelin bu tarihteki mevcut <strong>S / A</strong> nöbeti
                      tablodan kaldırılarak <strong>BOŞ</strong> hale getirilir ve bireysel
                      takviminde dinlenme olarak güncellenir.
                    </div>
                  )}

                  {/* İcap Nöbeti OR Ek Nöbet Shift Choice (Admin Only) */}
                  {entryRoleMode === 'admin' &&
                    (entryType === 'İcap Nöbeti' || entryType === 'Ek Nöbet') && (
                      <div
                        className={`p-3 rounded-2xl border space-y-1.5 ${
                          entryType === 'Ek Nöbet'
                            ? 'bg-emerald-950/35 border-emerald-500/40'
                            : 'bg-amber-500/15 border-amber-400/40'
                        }`}
                      >
                        <label
                          className={`block text-[11px] font-extrabold ${
                            entryType === 'Ek Nöbet' ? 'text-emerald-300' : 'text-amber-300'
                          }`}
                        >
                          {entryType === 'Ek Nöbet'
                            ? 'Eklenecek Manuel Nöbet (S veya A)'
                            : 'İcaba Gelinecek Nöbet (S veya A)'}
                        </label>
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            onClick={() => setEntryShiftType('GUNDUZ')}
                            className={`py-2 px-3 rounded-xl text-xs font-extrabold border transition cursor-pointer ${
                              entryShiftType === 'GUNDUZ'
                                ? entryType === 'Ek Nöbet'
                                  ? 'bg-emerald-600 border-emerald-400 text-white shadow-sm'
                                  : 'bg-[#fef08a] border-amber-500 text-slate-950 shadow-sm'
                                : 'bg-slate-950 border-slate-700 text-slate-300'
                            }`}
                          >
                            Sabah / Gündüz (S)
                          </button>
                          <button
                            type="button"
                            onClick={() => setEntryShiftType('AKSAM')}
                            className={`py-2 px-3 rounded-xl text-xs font-extrabold border transition cursor-pointer ${
                              entryShiftType === 'AKSAM'
                                ? entryType === 'Ek Nöbet'
                                  ? 'bg-emerald-600 border-emerald-400 text-white shadow-sm'
                                  : 'bg-[#fef08a] border-amber-500 text-slate-950 shadow-sm'
                                : 'bg-slate-950 border-slate-700 text-slate-300'
                            }`}
                          >
                            Akşam / Gece (A)
                          </button>
                        </div>
                      </div>
                    )}

                  {/* Nöbet Değişimi Fields */}
                  {entryType === 'Nöbet Değişimi' && (
                    <div className="p-3 rounded-2xl bg-sky-950/30 border border-sky-500/35 space-y-2.5">
                      <div>
                        <label className="block text-[10.5px] font-bold text-sky-300 mb-1.5">
                          Nöbet Vardiyası (Sabah / Akşam)
                        </label>
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            onClick={() => setEntryShiftType('GUNDUZ')}
                            className={`py-2 px-3 rounded-xl text-xs font-extrabold border transition cursor-pointer ${
                              entryShiftType === 'GUNDUZ'
                                ? 'bg-amber-500 border-amber-300 text-slate-950 shadow-sm'
                                : 'bg-slate-950 border-slate-700 text-slate-300 hover:bg-slate-900'
                            }`}
                          >
                            Sabah / Gündüz (S)
                          </button>
                          <button
                            type="button"
                            onClick={() => setEntryShiftType('AKSAM')}
                            className={`py-2 px-3 rounded-xl text-xs font-extrabold border transition cursor-pointer ${
                              entryShiftType === 'AKSAM'
                                ? 'bg-indigo-600 border-indigo-400 text-white shadow-sm'
                                : 'bg-slate-950 border-slate-700 text-slate-300 hover:bg-slate-900'
                            }`}
                          >
                            Akşam / Gece (A)
                          </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <div>
                          <label className="block text-[10.5px] font-bold text-sky-300 mb-1">
                            Yerine Nöbet Tutacak Personel
                          </label>
                          {allTablePersonnel.length > 0 ? (
                            <select
                              value={entrySwapWithPerson}
                              onChange={(e) => setEntrySwapWithPerson(e.target.value)}
                              className="w-full px-2.5 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs font-bold"
                            >
                              <option value="">Karşı Personel Seçin...</option>
                              {allTablePersonnel.map((p, idx) => (
                                <option key={`sw-${p.name}-${idx}`} value={p.name}>
                                  ({p.groupName}) {p.name}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <input
                              type="text"
                              value={entrySwapWithPerson}
                              onChange={(e) => setEntrySwapWithPerson(e.target.value)}
                              placeholder="Karşı Personel Adı"
                              className="w-full px-2.5 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs font-bold"
                            />
                          )}
                        </div>

                        <div>
                          <label className="block text-[10.5px] font-bold text-sky-300 mb-1">
                            Karşılık Nöbet Tarihi (Opsiyonel)
                          </label>
                          <input
                            type="date"
                            value={entrySwapTargetDate}
                            onChange={(e) => setEntrySwapTargetDate(e.target.value)}
                            className="w-full px-2.5 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs font-bold"
                          />
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Applicant Title input for Official Leave Petition */}
                  {entryType === 'İzin / Rapor' && (
                    <div>
                      <label className="block text-[10.5px] font-bold text-slate-400 mb-1">
                        Dilekçe Ünvanı
                      </label>
                      <input
                        type="text"
                        value={entryApplicantTitle}
                        onChange={(e) => {
                          setEntryApplicantTitle(e.target.value);
                          try {
                            localStorage.setItem('vardiya112_applicant_title_v1', e.target.value);
                          } catch {
                            // ignore storage quota errors
                          }
                        }}
                        placeholder="Örn: Çağrı Karşılama Personeli, Teknik Personel, Güvenlik Görevlisi..."
                        className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs font-semibold outline-none"
                      />
                    </div>
                  )}

                  {/* Report Photo Upload when Raporlu is selected */}
                  {entryType === 'İzin / Rapor' && entryLeaveSubType === 'Raporlu' && (
                    <ReportPhotoUploadBox
                      value={entryReportPhoto}
                      onChange={setEntryReportPhoto}
                      isLight={false}
                      compact
                    />
                  )}

                  {/* Note / Description Input */}
                  <div>
                    <label className="block text-[10.5px] font-bold text-slate-400 mb-1">
                      {entryType === 'İzin / Rapor'
                        ? `${entryLeaveSubType} Açıklaması / Gerekçesi`
                        : entryType === 'Nöbet Değişimi'
                        ? 'Değişim Gerekçesi'
                        : 'Açıklama / Tablo Notu'}
                    </label>
                    <input
                      type="text"
                      value={entryDesc}
                      onChange={(e) => setEntryDesc(e.target.value)}
                      placeholder={
                        entryType === 'İzin / Rapor'
                          ? `${entryLeaveSubType} için ek açıklama veya gerekçe...`
                          : entryType === 'İcap Nöbeti'
                          ? 'Örn: Çağrı Alıcı İcap, Takviye İcap...'
                          : 'Açıklama yazın...'
                      }
                      className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs font-semibold outline-none"
                    />
                  </div>

                  {/* LIVE REVISED OFFICIAL DOCUMENT PREVIEW FOR EACH SEPARATED LEAVE CATEGORY & SWAP */}
                  {(entryType === 'İzin / Rapor' || entryType === 'Nöbet Değişimi') && (
                    <div className="rounded-2xl border border-slate-700/80 bg-slate-950/75 p-2.5 space-y-2">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <div className="flex items-center gap-1.5">
                          <FileText className="w-4 h-4 text-sky-400 shrink-0" />
                          <span className="text-xs font-extrabold text-white">
                            {entryType === 'Nöbet Değişimi'
                              ? 'Resmi Nöbet Değişikliği Talep Formu'
                              : entryLeaveSubType === 'Raporlu'
                              ? 'Resmi Sağlık / İstirahat Raporu Bildirim Dilekçesi'
                              : `Resmi ${entryLeaveSubType} Dilekçesi`}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              printOfficialPaperElement(
                                entryLivePaperRef.current,
                                entryType === 'Nöbet Değişimi'
                                  ? 'Nöbet Değişikliği Talep Formu'
                                  : entryLeaveSubType === 'Raporlu'
                                  ? 'Sağlık İstirahat Raporu Bildirim Dilekçesi'
                                  : `${entryLeaveSubType} Dilekçesi`,
                                entryType === 'Nöbet Değişimi' ? 'landscape' : 'portrait'
                              )
                            }
                            className="px-2 py-1 rounded-lg border border-slate-700 bg-slate-800 hover:bg-slate-700 text-slate-200 text-[10.5px] font-bold inline-flex items-center gap-1 transition cursor-pointer"
                          >
                            <Printer className="w-3 h-3" />
                            <span>Yazdır</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setShowEntryLiveForm((v) => !v)}
                            className="px-2 py-1 rounded-lg border border-slate-700 bg-slate-800 text-slate-300 text-[10.5px] font-bold transition cursor-pointer"
                          >
                            {showEntryLiveForm ? 'Belgeyi Gizle' : 'Belgeyi Göster'}
                          </button>
                        </div>
                      </div>

                      {showEntryLiveForm && (
                        <div className="overflow-x-auto pb-1">
                          <div className="min-w-[440px]">
                            {entryType === 'Nöbet Değişimi' ? (
                              <OfficialShiftSwapPaper
                                ref={entryLivePaperRef}
                                unit={activeUnit}
                                compactPreview
                                showDigitalSignatures
                                data={{
                                  personName:
                                    entryPersonName ||
                                    matchedActivePersonnel?.name ||
                                    cleanActiveProfile ||
                                    '',
                                  groupIdx: entryGroupIdx,
                                  startDate: entryStartDate,
                                  swapTargetDate: entrySwapTargetDate || '',
                                  swapWithPerson: entrySwapWithPerson || '',
                                  partnerGroupIdx:
                                    allTablePersonnel.find((p) =>
                                      isSamePersonTR(p.name, entrySwapWithPerson)
                                    )?.groupIdx ?? -1,
                                  swapShiftType: entryShiftType,
                                  desc: entryDesc.trim(),
                                }}
                              />
                            ) : (
                              <OfficialLeavePetitionPaper
                                ref={entryLivePaperRef}
                                unit={activeUnit}
                                compactPreview
                                showDigitalSignatures
                                data={{
                                  personName:
                                    entryPersonName ||
                                    matchedActivePersonnel?.name ||
                                    cleanActiveProfile ||
                                    '',
                                  applicantTitle: entryApplicantTitle,
                                  startDate: entryStartDate,
                                  endDate: entryEndDate || entryStartDate,
                                  leaveKindLabel: entryLeaveSubType,
                                  groupIdx: entryGroupIdx,
                                  desc: entryDesc.trim(),
                                }}
                              />
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Submit Button */}
                  <button
                    type="button"
                    disabled={entrySaving}
                    onClick={() => void handleSaveTableEntry()}
                    className={`w-full py-2.5 px-4 rounded-2xl text-xs font-black flex items-center justify-center gap-2 shadow-lg transition cursor-pointer ${
                      entryRoleMode === 'admin'
                        ? 'bg-rose-600 hover:bg-rose-500 text-white'
                        : activeUnit
                        ? 'bg-indigo-600 hover:bg-indigo-500 text-white'
                        : 'bg-sky-600 hover:bg-sky-500 text-white'
                    }`}
                  >
                    {entryRoleMode === 'user' && activeUnit ? (
                      <Send className="w-4 h-4" />
                    ) : (
                      <Plus className="w-4 h-4" />
                    )}
                    <span>
                      {entrySaving
                        ? 'Gönderiliyor...'
                        : entryRoleMode === 'admin'
                        ? `Yönetici Olarak İşle (${entryType === 'İzin / Rapor' ? entryLeaveSubType : entryType})`
                        : activeUnit
                        ? `Yönetici Onayına Gönder (${entryType === 'İzin / Rapor' ? entryLeaveSubType : entryType})`
                        : `Kendi Takvimime Ekle (${entryType === 'İzin / Rapor' ? entryLeaveSubType : entryType})`}
                    </span>
                  </button>
                </div>
              )}

              {/* Existing Records on This Date (Consecutive days merged into a single range entry) */}
              {(matchingLocalNotesForDate.length > 0 || matchingCloudNotesForDate.length > 0) && (
                <div className="pt-2 border-t border-slate-800 space-y-2">
                  <div className="text-[11px] font-extrabold text-slate-400">
                    {trDateFormatter(entryStartDate)} Tarihini Kapsayan Kayıtlar
                  </div>

                  {matchingCloudNotesForDate.map((grp) => {
                    const attachedNote = grp.items.find((cn) => Boolean(cn.attachmentDataUrl));
                    return (
                    <div
                      key={grp.key}
                      className="p-2.5 rounded-xl bg-slate-950 border border-rose-500/30 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-extrabold text-white truncate flex items-center gap-1.5 flex-wrap">
                          <span className="px-1.5 py-0.5 rounded-md bg-rose-500/20 text-rose-300 text-[10px] font-black">
                            🛡️ Resmi
                          </span>
                          <span>{grp.personName}</span>
                          <span>·</span>
                          <span className="text-amber-300">{grp.type}</span>
                          <span className="px-1.5 py-0.5 rounded-md bg-purple-500/20 text-purple-300 text-[10px] font-black">
                            {grp.dayCount} Gün
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-400 truncate mt-0.5">
                          {trDateFormatter(grp.startDate)}
                          {grp.endDate !== grp.startDate
                            ? ` – ${trDateFormatter(grp.endDate)} (${grp.dayCount} Gün)`
                            : ''}{' '}
                          · {grp.desc || grp.type}
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        {attachedNote?.attachmentDataUrl && isAuthorizedAdmin && (
                          <button
                            type="button"
                            onClick={() =>
                              setPreviewDoc({
                                title: `${grp.personName} · Rapor Fotoğrafı`,
                                fileName: attachedNote.attachmentName || 'rapor_fotografi.jpg',
                                mimeType: attachedNote.attachmentType || 'image/jpeg',
                                dataUrl: attachedNote.attachmentDataUrl!,
                              })
                            }
                            className="px-2 py-1 rounded-lg bg-purple-600/25 hover:bg-purple-600/40 border border-purple-400/40 text-purple-200 text-[10.5px] font-bold inline-flex items-center gap-1 transition cursor-pointer"
                            title="Rapor Fotoğrafını Görüntüle"
                          >
                            <Eye className="w-3 h-3" />
                            <span>Rapor</span>
                          </button>
                        )}
                        {isAuthorizedAdmin && activeUnit && (
                          <button
                            type="button"
                            onClick={async () => {
                              await Promise.all(
                                grp.items.map((cn) =>
                                  deleteUnitRosterNoteFromCloud(activeUnit.id, cn.id)
                                )
                              );
                            }}
                            className="p-1.5 rounded-lg bg-rose-950/60 hover:bg-rose-900 text-rose-300 transition cursor-pointer shrink-0"
                            title={
                              grp.dayCount > 1
                                ? `${grp.dayCount} günlük resmi kayıt aralığını sil`
                                : 'Resmi Kaydı Sil'
                            }
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                  })}

                  {matchingLocalNotesForDate.map((grp) => {
                    const idSet = new Set(grp.items.map((it) => it.id));
                    return (
                      <div
                        key={grp.key}
                        className="p-2.5 rounded-xl bg-slate-950 border border-sky-500/30 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="font-extrabold text-white truncate flex items-center gap-1.5 flex-wrap">
                            <span className="px-1.5 py-0.5 rounded-md bg-sky-500/20 text-sky-300 text-[10px] font-black">
                              👤 Bireysel
                            </span>
                            <span>{grp.personName || 'Kişisel'}</span>
                            <span>·</span>
                            <span className="text-sky-300">{grp.type}</span>
                            <span className="px-1.5 py-0.5 rounded-md bg-purple-500/20 text-purple-300 text-[10px] font-black">
                              {grp.dayCount} Gün
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-400 truncate mt-0.5">
                            {trDateFormatter(grp.startDate)}
                            {grp.endDate !== grp.startDate
                              ? ` – ${trDateFormatter(grp.endDate)} (${grp.dayCount} Gün)`
                              : ''}{' '}
                            · {grp.desc || grp.type}
                          </div>
                        </div>
                        {onSaveLocalNotes && (
                          <button
                            type="button"
                            onClick={() =>
                              onSaveLocalNotes(localNotes.filter((item) => !idSet.has(item.id)))
                            }
                            className="p-1.5 rounded-lg bg-rose-950/60 hover:bg-rose-900 text-rose-300 transition cursor-pointer shrink-0"
                            title={
                              grp.dayCount > 1
                                ? `${grp.dayCount} günlük bireysel kayıt aralığını sil`
                                : 'Bireysel Kaydı Sil'
                            }
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          PRO GROUP & PERSONNEL STRUCTURE EDITOR STUDIO MODAL
          (Rename Groups, Rename People, Move ↑↓, Transfer Group, Swap Two People, Add/Delete)
         ===================================================================== */}
      {showStructureStudio && (
        <div
          onClick={() => setShowStructureStudio(false)}
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-2.5 sm:p-4 animate-fade-in"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-3xl max-h-[92vh] bg-slate-900 border border-slate-700 rounded-3xl shadow-2xl flex flex-col overflow-hidden text-white"
          >
            {/* Studio Header */}
            <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between gap-2 flex-shrink-0">
              <div className="min-w-0">
                <div className="text-[10px] font-black uppercase tracking-wider text-emerald-400">
                  {activeUnit
                    ? `🛡️ ${activeUnit.name} — CANLI TABLO YAPISI DÜZENLEYİCİ`
                    : '🛠️ YEREL TABLO GRUP & PERSONEL DÜZENLEYİCİ'}
                </div>
                <h2 className="text-sm sm:text-base font-black truncate">
                  Grup Adları, Personel İsimleri, Sıralama &amp; Yer Değiştirme
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowStructureStudio(false)}
                className="w-8 h-8 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 flex items-center justify-center cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Swap Instruction Banner */}
            {studioSwapPick && (
              <div className="px-4 py-2 bg-amber-500/20 border-b border-amber-400/40 text-amber-200 text-xs font-bold flex items-center justify-between gap-2 flex-shrink-0">
                <span>
                  ⇄ Yer Değiştirme Seçildi:{' '}
                  <strong>
                    {studioGroupMembers[studioSwapPick.gIdx]?.[studioSwapPick.mIdx]}
                  </strong>{' '}
                  — yerini değiştirmek istediğiniz diğer personelin <strong>⇄</strong> butonuna
                  tıklayın.
                </span>
                <button
                  type="button"
                  onClick={() => setStudioSwapPick(null)}
                  className="px-2 py-0.5 rounded-lg bg-slate-900 text-amber-300 text-[11px] font-extrabold cursor-pointer shrink-0"
                >
                  İptal
                </button>
              </div>
            )}

            {/* Scrollable Groups & Personnel Cards */}
            <div className="flex-1 overflow-y-auto p-3.5 sm:p-4 space-y-3.5">
              <div className="text-[11px] text-slate-400 leading-relaxed">
                Her grubun <strong>1. sırasındaki</strong> kişi tabloda{' '}
                <span className="text-rose-400 font-bold">Kırmızı (Grup Sorumlusu)</span>,{' '}
                <strong>2. sırasındaki</strong> kişi{' '}
                <span className="text-sky-400 font-bold">Mavi (Grup Sorumlusu Yrd.)</span> olarak
                görünür. İsimleri düzenleyebilir, ↑↓ ile sırayı değiştirebilir, ⇄ ile iki kişiyi
                (farklı gruplar arasında bile) takas edebilir veya grup seçicisiyle başka gruba
                aktarabilirsiniz.
              </div>

              {studioGroupMembers.map((members, gIdx) => (
                <div
                  key={`studio-grp-${gIdx}`}
                  className="p-3 rounded-2xl bg-slate-950/90 border border-slate-800 space-y-2.5"
                >
                  {/* Group Name Header Input */}
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 flex-1 min-w-0">
                      <span className="px-2 py-1 rounded-lg bg-indigo-500/20 border border-indigo-400/40 text-indigo-300 text-[10px] font-black shrink-0">
                        GRUP {gIdx + 1}
                      </span>
                      <input
                        type="text"
                        value={studioGroupNames[gIdx] || ''}
                        onChange={(e) => {
                          const next = [...studioGroupNames];
                          next[gIdx] = e.target.value;
                          setStudioGroupNames(next);
                        }}
                        placeholder={`${gIdx + 1}. Grup`}
                        className="flex-1 min-w-0 px-2.5 py-1.5 rounded-xl bg-slate-900 border border-slate-700 text-white text-xs font-extrabold outline-none focus:border-indigo-400"
                      />
                    </div>
                    <span className="text-[10.5px] font-bold text-slate-400 shrink-0">
                      {members.length} Personel
                    </span>
                  </div>

                  {/* Personnel Rows */}
                  <div className="space-y-1.5">
                    {members.map((person, mIdx) => {
                      const isSwapSelected =
                        studioSwapPick?.gIdx === gIdx && studioSwapPick?.mIdx === mIdx;
                      return (
                        <div
                          key={`st-${gIdx}-${mIdx}`}
                          className={`p-1.5 rounded-xl border flex flex-wrap sm:flex-nowrap items-center gap-1.5 transition ${
                            isSwapSelected
                              ? 'bg-amber-500/20 border-amber-400'
                              : 'bg-slate-900/90 border-slate-800'
                          }`}
                        >
                          {/* Rank Badge */}
                          <span
                            className={`w-7 h-7 rounded-lg text-[10px] font-black flex items-center justify-center shrink-0 ${
                              mIdx === 0
                                ? 'bg-rose-600/25 border border-rose-500/50 text-rose-300'
                                : mIdx === 1
                                ? 'bg-sky-600/25 border border-sky-500/50 text-sky-300'
                                : 'bg-slate-800 text-slate-400'
                            }`}
                            title={
                              mIdx === 0
                                ? 'Grup Sorumlusu (Kırmızı)'
                                : mIdx === 1
                                ? 'Grup Sorumlusu Yardımcısı (Mavi)'
                                : `${mIdx + 1}. Sıra`
                            }
                          >
                            {mIdx === 0 ? 'S1' : mIdx === 1 ? 'Y2' : mIdx + 1}
                          </span>

                          {/* Editable Name */}
                          <input
                            type="text"
                            value={person}
                            onChange={(e) => {
                              const next = studioGroupMembers.map((arr) => [...arr]);
                              next[gIdx][mIdx] = e.target.value;
                              setStudioGroupMembers(next);
                            }}
                            className="flex-1 min-w-[130px] px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-white text-xs font-bold outline-none focus:border-sky-400"
                          />

                          {/* Group Transfer Dropdown */}
                          <select
                            value={gIdx}
                            onChange={(e) => {
                              const targetG = parseInt(e.target.value, 10);
                              if (targetG === gIdx) return;
                              const next = studioGroupMembers.map((arr) => [...arr]);
                              const [moved] = next[gIdx].splice(mIdx, 1);
                              if (moved) {
                                next[targetG].push(moved);
                                setStudioGroupMembers(next);
                              }
                            }}
                            className="h-7 px-1.5 rounded-lg bg-slate-950 border border-slate-700 text-slate-200 text-[10.5px] font-bold outline-none cursor-pointer shrink-0"
                            title="Başka gruba aktar"
                          >
                            {studioGroupNames.map((gn, targetIdx) => (
                              <option key={`tr-${targetIdx}`} value={targetIdx}>
                                → {gn || `${targetIdx + 1}. Grup`}
                              </option>
                            ))}
                          </select>

                          {/* Action Buttons: Up, Down, Swap, Delete */}
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              disabled={mIdx === 0}
                              onClick={() => {
                                const next = studioGroupMembers.map((arr) => [...arr]);
                                [next[gIdx][mIdx - 1], next[gIdx][mIdx]] = [
                                  next[gIdx][mIdx],
                                  next[gIdx][mIdx - 1],
                                ];
                                setStudioGroupMembers(next);
                              }}
                              className="w-7 h-7 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-30 text-slate-200 flex items-center justify-center cursor-pointer"
                              title="Yukarı Taşı"
                            >
                              <ArrowUp className="w-3.5 h-3.5" />
                            </button>

                            <button
                              type="button"
                              disabled={mIdx === members.length - 1}
                              onClick={() => {
                                const next = studioGroupMembers.map((arr) => [...arr]);
                                [next[gIdx][mIdx + 1], next[gIdx][mIdx]] = [
                                  next[gIdx][mIdx],
                                  next[gIdx][mIdx + 1],
                                ];
                                setStudioGroupMembers(next);
                              }}
                              className="w-7 h-7 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-30 text-slate-200 flex items-center justify-center cursor-pointer"
                              title="Aşağı Taşı"
                            >
                              <ArrowDown className="w-3.5 h-3.5" />
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                if (!studioSwapPick) {
                                  setStudioSwapPick({ gIdx, mIdx });
                                  return;
                                }
                                if (studioSwapPick.gIdx === gIdx && studioSwapPick.mIdx === mIdx) {
                                  setStudioSwapPick(null);
                                  return;
                                }
                                const next = studioGroupMembers.map((arr) => [...arr]);
                                const tmp = next[studioSwapPick.gIdx][studioSwapPick.mIdx];
                                next[studioSwapPick.gIdx][studioSwapPick.mIdx] = next[gIdx][mIdx];
                                next[gIdx][mIdx] = tmp;
                                setStudioGroupMembers(next);
                                setStudioSwapPick(null);
                              }}
                              className={`w-7 h-7 rounded-lg flex items-center justify-center cursor-pointer ${
                                isSwapSelected
                                  ? 'bg-amber-400 text-slate-950'
                                  : studioSwapPick
                                  ? 'bg-sky-600 text-white animate-pulse'
                                  : 'bg-sky-950 hover:bg-sky-900 text-sky-300 border border-sky-500/30'
                              }`}
                              title="İki Kişinin Yerini Değiştir"
                            >
                              <ArrowLeftRight className="w-3.5 h-3.5" />
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                const next = studioGroupMembers.map((arr) => [...arr]);
                                next[gIdx].splice(mIdx, 1);
                                setStudioGroupMembers(next);
                              }}
                              className="w-7 h-7 rounded-lg bg-rose-950/70 hover:bg-rose-900 text-rose-300 flex items-center justify-center cursor-pointer"
                              title="Personeli Gruptan Kaldır"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Add New Person to This Group */}
                  <div className="flex items-center gap-1.5 pt-1">
                    <input
                      type="text"
                      value={studioNewPersonByGroup[gIdx] || ''}
                      onChange={(e) =>
                        setStudioNewPersonByGroup((prev) => ({
                          ...prev,
                          [gIdx]: e.target.value,
                        }))
                      }
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          const val = (studioNewPersonByGroup[gIdx] || '').trim();
                          if (!val) return;
                          const next = studioGroupMembers.map((arr) => [...arr]);
                          next[gIdx].push(val);
                          setStudioGroupMembers(next);
                          setStudioNewPersonByGroup((prev) => ({ ...prev, [gIdx]: '' }));
                        }
                      }}
                      placeholder={`${studioGroupNames[gIdx] || `${gIdx + 1}. Grup`} için yeni personel adı ekle...`}
                      className="flex-1 min-w-0 px-2.5 py-1.5 rounded-xl bg-slate-900 border border-slate-700 text-white text-xs outline-none focus:border-emerald-400"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const val = (studioNewPersonByGroup[gIdx] || '').trim();
                        if (!val) return;
                        const next = studioGroupMembers.map((arr) => [...arr]);
                        next[gIdx].push(val);
                        setStudioGroupMembers(next);
                        setStudioNewPersonByGroup((prev) => ({ ...prev, [gIdx]: '' }));
                      }}
                      className="h-8 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-extrabold flex items-center gap-1 cursor-pointer shrink-0"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Ekle</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {/* Studio Footer Save Button */}
            <div className="px-4 py-3 border-t border-slate-800 bg-slate-950/90 flex items-center justify-between gap-2 flex-shrink-0">
              <button
                type="button"
                onClick={() => setShowStructureStudio(false)}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold cursor-pointer"
              >
                Vazgeç
              </button>
              <button
                type="button"
                disabled={structureSaving}
                onClick={async () => {
                  await persistRosterStructure(
                    studioGroupNames,
                    studioGroupMembers,
                    'Tablo Grup & Personel Yapısı Kaydedildi',
                    activeUnit
                      ? `${activeUnit.name} tablosundaki tüm isim, sıra ve grup değişiklikleri canlı olarak sunucuda yayınlandı.`
                      : 'Tablodaki tüm grup adları ve personel değişiklikleri kaydedildi.'
                  );
                  setShowStructureStudio(false);
                }}
                className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-black flex items-center gap-1.5 shadow-lg cursor-pointer"
              >
                <Save className="w-4 h-4" />
                <span>
                  {structureSaving
                    ? 'Kaydediliyor...'
                    : activeUnit
                    ? 'Değişiklikleri Canlı Yayınla'
                    : 'Değişiklikleri Kaydet'}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* OFFICIAL ROSTER PRINT / EXPORT SCREEN, SIGNATURE & SECURITY TEMPLATE EDITOR */}
      {previewPng && (() => {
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
                  {/* Export Template Switcher */}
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
                  onClick={() =>
                    void handleExportTablePdf('download', {
                      canvas: previewPng.canvas,
                    })
                  }
                  className={`h-9 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer whitespace-nowrap ${
                    pdfDownloadDone
                      ? 'bg-emerald-600 text-white'
                      : 'bg-indigo-600 hover:bg-indigo-500 text-white'
                  }`}
                >
                  {pdfDownloadDone ? (
                    <Check className="w-4 h-4 shrink-0" />
                  ) : (
                    <FileText className="w-4 h-4 shrink-0" />
                  )}
                  <span>{pdfDownloadDone ? 'PDF İndirildi' : 'PDF İndir (A4)'}</span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    void handleExportTablePng('download', {
                      canvas: previewPng.canvas,
                      fileName: previewPng.fileName,
                    })
                  }
                  className={`h-9 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer whitespace-nowrap ${
                    downloadDone
                      ? 'bg-emerald-600 text-white'
                      : 'bg-slate-800 hover:bg-slate-700 border border-slate-700 text-white'
                  }`}
                >
                  {downloadDone ? (
                    <Check className="w-4 h-4 shrink-0" />
                  ) : (
                    <Download className="w-4 h-4 shrink-0" />
                  )}
                  <span>{downloadDone ? 'İndirildi' : 'PNG İndir'}</span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    void handleExportTablePng('share', {
                      canvas: previewPng.canvas,
                      fileName: previewPng.fileName,
                    })
                  }
                  className={`h-9 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer whitespace-nowrap ${
                    shareDone
                      ? 'bg-emerald-600 text-white'
                      : 'bg-rose-600 hover:bg-rose-500 text-white'
                  }`}
                >
                  {shareDone ? (
                    <Check className="w-4 h-4 shrink-0" />
                  ) : (
                    <Share2 className="w-4 h-4 shrink-0" />
                  )}
                  <span>{shareDone ? 'Hazır' : 'Paylaş'}</span>
                </button>
              </div>
            </div>
          </div>
        );
      })()}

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
                  })}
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

      {previewDoc && (
        <DocumentViewerModal
          documentItem={previewDoc}
          isLight={isLight}
          onClose={() => setPreviewDoc(null)}
        />
      )}
    </div>
  );
};
