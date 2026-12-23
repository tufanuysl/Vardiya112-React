import { useLeaveSubmission } from '../hooks/useLeaveSubmission';
import { copyTextToClipboard } from '../services/share/shareService';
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
  groupConsecutiveRecords,
  isSecurityNwhMode,
  isPersonBasedInstitutionUnit,
  resolveSecurityDaySchedule,
  findSecurityConcurrentLeaveConflict,
  expandDateRangeISO,
  SecurityDayResolution,
  isTechnicalTeamMode,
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
import {
  addUnitRosterNoteRangeToCloud,
  deleteUnitRosterNoteFromCloud,
  detectPersonnelGroupChanges,
  getInstitutionMeta,
  isGenericGroupLabel,
  isUserSuperAdmin,
  KUTAHYA_TECHNICAL_DEFAULT_REF,
  KUTAHYA_TECHNICAL_DEFAULT_STAFF,
  resolveSlotPersonnelList,
  saveUnitTableMetaToCloud,
  subscribeToMyAdminDoc,
  subscribeToUnitTableMeta,
  updateUnitRosterStructureInCloud,
} from '../services/institutionUnitService';
import { triggerHaptic } from '../utils/nativeBridge';
import { isLeaveRequestPendingStatus } from '../utils/approvalWorkflow';
import {
  MONTH_NAMES_TR,
  WEEKDAY_UPPER_TR,
  CELL_HIGHLIGHT_SWATCHES,
  DEFAULT_OFFICIAL_DOC_META,
  DEFAULT_TABLE_PREFS,
  loadOfficialDocMeta,
  loadTableVisualPrefs,
  loadCellHighlights,
  sanitizeOfficialDocMeta,
  normalizeTR,
  isSamePersonTR,
  formatGroupTag,
  enumerateDateRangeISO,
  OFFICIAL_DOC_META_UNIT_PREFIX,
  TABLE_PREFS_UNIT_PREFIX,
  CELL_HIGHLIGHTS_STORAGE_KEY,
  type ZoomLevel,
  type RosterMode,
  type EntryRoleMode,
  type TableVisualPrefs,
  type OfficialDocSignaturePrefs,
  type RosterRow,
  type CellState,
} from './roster/rosterMeta';
import { RosterToolsAndCustomizationSheets } from './roster/RosterToolsAndCustomizationSheets';
import { RosterBulkActionBar } from './roster/RosterBulkActionBar';
import { RosterEntryModal } from './roster/RosterEntryModal';
import { RosterStructureStudioModal } from './roster/RosterStructureStudioModal';
import { RosterExportPreviewModal } from './roster/RosterExportPreviewModal';
import { RosterReferenceAndPickerModals } from './roster/RosterReferenceAndPickerModals';
import { RosterTableSkeleton } from './AppSkeletonScreen';
import {
  useRosterViewportZoom,
  isDesktopWheelZoomDevice,
  MIN_ZOOM_MULT,
  MAX_ZOOM_MULT,
} from '../hooks/useRosterViewportZoom';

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
  unitsLoaded?: boolean;
  unitsUnreachable?: boolean;
  onRetryUnits?: () => void;
  activeUnit?: InstitutionUnitDoc | null;
  isAdminBureauMode?: boolean;
  readOnlyPreview?: boolean;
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
  unitsLoaded = true,
  unitsUnreachable = false,
  onRetryUnits,
  activeUnit = null,
  isAdminBureauMode = false,
  readOnlyPreview = false,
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

  const [monthSwipeOffset, setMonthSwipeOffset] = useState<number>(0);
  const [unitSwipeOffset, setUnitSwipeOffset] = useState<number>(0);
  const swipeClickTimerRef = useRef<number | null>(null);
  const wheelAccumRef = useRef<number>(0);
  const wheelResetTimerRef = useRef<number | null>(null);
  const wheelSwitchCooldownRef = useRef<number>(0);
  const emptyTouchStartYRef = useRef<number | null>(null);
  const swipeSessionRef = useRef<{
    startX: number;
    startY: number;
    startTime: number;
    isScrollableX: boolean;
    isScrollableY: boolean;
    eligibleDirX: 'both' | 'prev' | 'next' | 'none';
    eligibleDirY: 'both' | 'prev' | 'next' | 'none';
    lockedAxis: 'none' | 'x' | 'y_unit' | 'y_scroll';
    lastDx: number;
    lastDy: number;
  } | null>(null);
  const multiSelectModeRef = useRef<boolean>(false);
  const isTableEditModeRef = useRef<boolean>(false);
  const handlePrevMonthRef = useRef<() => void>(() => {});
  const handleNextMonthRef = useRef<() => void>(() => {});
  const canSwitchUnitsRef = useRef<boolean>(false);
  const handlePrevUnitRef = useRef<() => void>(() => {});
  const handleNextUnitRef = useRef<() => void>(() => {});

  // Auth & Role Tracking (Ana Yönetici vs Kurum İdari Büro Sorumlusu vs Bireysel Kullanıcı)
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
  const { submitLeave } = useLeaveSubmission();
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
    setIsTableEditMode(false);
    setSelectedCell(null);
    setSelectedCellKeys(new Set());
    setMultiSelectMode(false);
    setMonthSwipeOffset(0);
    setUnitSwipeOffset(0);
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

  const canSwitchUnits = Boolean(onSelectUnit) && allUnits.length > 1;
  const activeUnitIndex = useMemo(() => {
    if (allUnits.length === 0) return -1;
    if (!activeUnit) return 0;
    const idx = allUnits.findIndex((u) => u.id === activeUnit.id);
    return idx >= 0 ? idx : 0;
  }, [allUnits, activeUnit]);

  const prevUnit = useMemo(() => {
    if (!canSwitchUnits || activeUnitIndex < 0) return null;
    return allUnits[(activeUnitIndex - 1 + allUnits.length) % allUnits.length] || null;
  }, [canSwitchUnits, allUnits, activeUnitIndex]);

  const nextUnit = useMemo(() => {
    if (!canSwitchUnits || activeUnitIndex < 0) return null;
    return allUnits[(activeUnitIndex + 1) % allUnits.length] || null;
  }, [canSwitchUnits, allUnits, activeUnitIndex]);

  const handlePrevUnit = useCallback(() => {
    if (!prevUnit || !onSelectUnit) return;
    triggerHaptic('light');
    setSelectedCell(null);
    setSelectedCellKeys(new Set());
    onDismissAdminWelcome?.();
    onSelectUnit(prevUnit);
  }, [prevUnit, onSelectUnit, onDismissAdminWelcome]);

  const handleNextUnit = useCallback(() => {
    if (!nextUnit || !onSelectUnit) return;
    triggerHaptic('light');
    setSelectedCell(null);
    setSelectedCellKeys(new Set());
    onDismissAdminWelcome?.();
    onSelectUnit(nextUnit);
  }, [nextUnit, onSelectUnit, onDismissAdminWelcome]);

  canSwitchUnitsRef.current = canSwitchUnits;
  handlePrevUnitRef.current = handlePrevUnit;
  handleNextUnitRef.current = handleNextUnit;

  const prevMonthLabel =
    calendarMonth === 1
      ? `${MONTH_NAMES_TR[11]} ${calendarYear - 1}`
      : `${MONTH_NAMES_TR[calendarMonth - 2]} ${calendarYear}`;
  const nextMonthLabel =
    calendarMonth === 12
      ? `${MONTH_NAMES_TR[0]} ${calendarYear + 1}`
      : `${MONTH_NAMES_TR[calendarMonth]} ${calendarYear}`;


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

  const isPersonBasedUnit = useMemo<boolean>(
    () => isPersonBasedInstitutionUnit(activeUnit || settings),
    [activeUnit, settings]
  );

  // True only when the active institution actually operates with multi-person shift groups.
  // For 1-person-per-shift units (e.g. Güvenlik, Teknik or individual-slot rosters), group/personnel toggle is hidden.
  const isMultiPersonGroupBasedUnit = useMemo(() => {
    if (isPersonBasedUnit) return false;
    if (isSecurityNwhMode(settings)) return false;
    if (activeUnit?.institutionType === 'GUVENLIK') return false;
    for (let g = 0; g < settings.numGroups; g++) {
      const members = resolveSlotPersonnelList(settings.groupNames[g], settings.groupMembers[g]);
      if (members.length > 1) {
        return true;
      }
    }
    return false;
  }, [isPersonBasedUnit, settings, activeUnit?.institutionType]);

  useEffect(() => {
    if (!isMultiPersonGroupBasedUnit && rosterMode !== 'personnel') {
      setRosterMode('personnel');
    }
  }, [isMultiPersonGroupBasedUnit, rosterMode]);

  // Build rows (supports multi-person groups AND 1-person-per-shift direct personnel name rows)
  const rows = useMemo<RosterRow[]>(() => {
    const result: RosterRow[] = [];
    let sira = 1;
    const unitSupervisorName = (activeUnit?.unitSupervisorName || '').trim();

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
        const isUnitSup = Boolean(
          isPersonBasedUnit && unitSupervisorName && isSamePersonTR(person, unitSupervisorName)
        );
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
          roleColor: isPersonBasedUnit
            ? isUnitSup
              ? 'leader'
              : 'member'
            : !isAdminBureauMode && g === myGroupIdx
            ? 'deputy'
            : 'leader',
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
          roleColor: isPersonBasedUnit
            ? 'member'
            : !isAdminBureauMode && g === myGroupIdx
            ? 'deputy'
            : 'leader',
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
          const isUnitSup = Boolean(
            isPersonBasedUnit && unitSupervisorName && isSamePersonTR(person, unitSupervisorName)
          );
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
            roleColor: isPersonBasedUnit
              ? isUnitSup
                ? 'leader'
                : 'member'
              : memberIdx === 0
              ? 'leader'
              : memberIdx === 1
              ? 'deputy'
              : 'member',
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
    isPersonBasedUnit,
    activeUnit?.unitSupervisorName,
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

  const handleCancelDragSelectForZoom = useCallback(() => {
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
      dragPointerTypeRef.current = "";
    }
  }, []);

  const {
    tableViewportRef,
    sheetWrapperRef,
    sheetContentRef,
    rosterTableRef,
    sheetNaturalBox,
    pinchMultiplier,
    setPinchMultiplier,
    pinchMultiplierRef,
    isPinchingRef,
    overviewMetrics,
    overviewScale,
    applyProportionalZoom,
    cycleZoom,
  } = useRosterViewportZoom({
    zoom,
    setZoom,
    minTableWidthPx,
    rowsLength: rows.length,
    daysLength: days.length,
    rosterMode,
    tablePrefs,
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
    isDragSelectingRef,
    suppressNextClickRef,
    onCancelDragSelect: handleCancelDragSelectForZoom,
  });

  // Reset viewport scroll & zoom cleanly when switching between institution rosters
  useEffect(() => {
    setPinchMultiplier(1);
    const vp = tableViewportRef.current;
    if (vp) {
      vp.scrollTop = 0;
      vp.scrollLeft = 0;
    }
  }, [activeUnit?.id, setPinchMultiplier, tableViewportRef]);

  // Horizontal swipe switches previous / next month; vertical swipe & wheel-edge scroll switches previous / next institution roster
  // (Works freely at 1.0x fit view, and as clean edge-pull when zoomed or scrollable so panning stays natural)
  useEffect(() => {
    const vp = tableViewportRef.current;
    if (!vp) return;

    const resetSwipe = () => {
      swipeSessionRef.current = null;
      setMonthSwipeOffset(0);
      setUnitSwipeOffset(0);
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
      let eligibleDirX: 'both' | 'prev' | 'next' | 'none' = 'both';
      if (isScrollableX) {
        const atLeft = vp.scrollLeft <= 6;
        const atRight = vp.scrollLeft >= maxScrollLeft - 6;
        if (atLeft && atRight) {
          eligibleDirX = 'both';
        } else if (atLeft) {
          eligibleDirX = 'prev';
        } else if (atRight) {
          eligibleDirX = 'next';
        } else {
          eligibleDirX = 'none';
        }
      }

      const maxScrollTop = Math.max(0, vp.scrollHeight - vp.clientHeight);
      const isScrollableY = maxScrollTop > 8;
      let eligibleDirY: 'both' | 'prev' | 'next' | 'none' = 'none';
      if (canSwitchUnitsRef.current) {
        if (!isScrollableY) {
          eligibleDirY = 'both';
        } else {
          const atTop = vp.scrollTop <= 6;
          const atBottom = vp.scrollTop >= maxScrollTop - 6;
          if (atTop && atBottom) {
            eligibleDirY = 'both';
          } else if (atTop) {
            eligibleDirY = 'prev';
          } else if (atBottom) {
            eligibleDirY = 'next';
          } else {
            eligibleDirY = 'none';
          }
        }
      }

      const t = e.touches[0];
      swipeSessionRef.current = {
        startX: t.clientX,
        startY: t.clientY,
        startTime: Date.now(),
        isScrollableX,
        isScrollableY,
        eligibleDirX,
        eligibleDirY,
        lockedAxis: 'none',
        lastDx: 0,
        lastDy: 0,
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
        const isHorizontal = Math.abs(dx) > Math.abs(dy) * 1.2;
        const isVertical = Math.abs(dy) > Math.abs(dx) * 1.2;

        if (isHorizontal) {
          const canMoveX =
            (dx > 0 && (s.eligibleDirX === 'both' || s.eligibleDirX === 'prev')) ||
            (dx < 0 && (s.eligibleDirX === 'both' || s.eligibleDirX === 'next'));
          if (!canMoveX) {
            s.lockedAxis = 'y_scroll';
            return;
          }
          s.lockedAxis = 'x';
          if (holdTimerRef.current !== null) {
            window.clearTimeout(holdTimerRef.current);
            holdTimerRef.current = null;
          }
          pointerStartRef.current = null;
        } else if (isVertical) {
          const canMoveY =
            (dy > 0 && (s.eligibleDirY === 'both' || s.eligibleDirY === 'prev')) ||
            (dy < 0 && (s.eligibleDirY === 'both' || s.eligibleDirY === 'next'));
          if (!canMoveY) {
            s.lockedAxis = 'y_scroll';
            return;
          }
          s.lockedAxis = 'y_unit';
          if (holdTimerRef.current !== null) {
            window.clearTimeout(holdTimerRef.current);
            holdTimerRef.current = null;
          }
          pointerStartRef.current = null;
        } else {
          return;
        }
      }

      if (s.lockedAxis === 'x') {
        if (
          s.isScrollableX &&
          ((s.eligibleDirX === 'prev' && dx < -4) || (s.eligibleDirX === 'next' && dx > 4))
        ) {
          resetSwipe();
          return;
        }
        e.preventDefault();
        s.lastDx = dx;
        const clampedVisual = Math.max(-54, Math.min(54, Math.round(dx * 0.35)));
        setMonthSwipeOffset(clampedVisual);
      } else if (s.lockedAxis === 'y_unit') {
        if (
          s.isScrollableY &&
          ((s.eligibleDirY === 'prev' && dy < -4) || (s.eligibleDirY === 'next' && dy > 4))
        ) {
          resetSwipe();
          return;
        }
        e.preventDefault();
        s.lastDy = dy;
        const clampedVisualY = Math.max(-54, Math.min(54, Math.round(dy * 0.35)));
        setUnitSwipeOffset(clampedVisualY);
      }
    };

    const onSwipeEnd = () => {
      const s = swipeSessionRef.current;
      if (!s) return;
      const elapsed = Date.now() - s.startTime;

      if (s.lockedAxis === 'x') {
        const baseThreshold = s.isScrollableX ? 72 : 52;
        const isQuickFlick = !s.isScrollableX && elapsed < 260 && Math.abs(s.lastDx) >= 36;
        const shouldSwitchNext =
          (s.lastDx <= -baseThreshold || (isQuickFlick && s.lastDx < 0)) &&
          (s.eligibleDirX === 'both' || s.eligibleDirX === 'next');
        const shouldSwitchPrev =
          (s.lastDx >= baseThreshold || (isQuickFlick && s.lastDx > 0)) &&
          (s.eligibleDirX === 'both' || s.eligibleDirX === 'prev');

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
      } else if (s.lockedAxis === 'y_unit') {
        const baseThresholdY = s.isScrollableY ? 64 : 46;
        const isQuickFlickY = !s.isScrollableY && elapsed < 260 && Math.abs(s.lastDy) >= 32;
        const shouldSwitchNextUnit =
          (s.lastDy <= -baseThresholdY || (isQuickFlickY && s.lastDy < 0)) &&
          (s.eligibleDirY === 'both' || s.eligibleDirY === 'next');
        const shouldSwitchPrevUnit =
          (s.lastDy >= baseThresholdY || (isQuickFlickY && s.lastDy > 0)) &&
          (s.eligibleDirY === 'both' || s.eligibleDirY === 'prev');

        if (shouldSwitchNextUnit || shouldSwitchPrevUnit) {
          suppressNextClickRef.current = true;
          if (swipeClickTimerRef.current !== null) {
            window.clearTimeout(swipeClickTimerRef.current);
          }
          swipeClickTimerRef.current = window.setTimeout(() => {
            suppressNextClickRef.current = false;
            swipeClickTimerRef.current = null;
          }, 180);

          if (shouldSwitchNextUnit) {
            handleNextUnitRef.current();
          } else {
            handlePrevUnitRef.current();
          }
        }
      }
      resetSwipe();
    };

    const onWheelUnitSwitch = (e: WheelEvent) => {
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.shiftKey) return;
      // Desktop mouse wheel is dedicated to cursor-anchored table zoom
      if (isDesktopWheelZoomDevice(desktopWorkspaceMode)) return;
      if (
        !canSwitchUnitsRef.current ||
        isPinchingRef.current ||
        isDragSelectingRef.current ||
        multiSelectModeRef.current ||
        isTableEditModeRef.current
      ) {
        return;
      }
      if (Math.abs(e.deltaY) < 4 || Math.abs(e.deltaX) > Math.abs(e.deltaY)) {
        return;
      }

      const maxScrollTop = Math.max(0, vp.scrollHeight - vp.clientHeight);
      const isScrollableY = maxScrollTop > 8;
      const atTop = vp.scrollTop <= 2;
      const atBottom = vp.scrollTop >= maxScrollTop - 2;

      if (isScrollableY) {
        if (e.deltaY > 0 && !atBottom) {
          wheelAccumRef.current = 0;
          return;
        }
        if (e.deltaY < 0 && !atTop) {
          wheelAccumRef.current = 0;
          return;
        }
      }

      const now = Date.now();
      if (now - wheelSwitchCooldownRef.current < 550) {
        e.preventDefault();
        return;
      }

      // Reset accumulator if direction reversed
      if (
        (wheelAccumRef.current > 0 && e.deltaY < 0) ||
        (wheelAccumRef.current < 0 && e.deltaY > 0)
      ) {
        wheelAccumRef.current = 0;
      }

      e.preventDefault();
      wheelAccumRef.current += e.deltaY;

      const visual = Math.max(-42, Math.min(42, Math.round(-wheelAccumRef.current * 0.28)));
      setUnitSwipeOffset(visual);

      if (wheelResetTimerRef.current !== null) {
        window.clearTimeout(wheelResetTimerRef.current);
      }
      wheelResetTimerRef.current = window.setTimeout(() => {
        wheelAccumRef.current = 0;
        setUnitSwipeOffset(0);
        wheelResetTimerRef.current = null;
      }, 220);

      if (Math.abs(wheelAccumRef.current) >= 95) {
        const goNext = wheelAccumRef.current > 0;
        wheelSwitchCooldownRef.current = now;
        wheelAccumRef.current = 0;
        if (wheelResetTimerRef.current !== null) {
          window.clearTimeout(wheelResetTimerRef.current);
          wheelResetTimerRef.current = null;
        }
        setUnitSwipeOffset(0);
        if (goNext) {
          handleNextUnitRef.current();
        } else {
          handlePrevUnitRef.current();
        }
      }
    };

    vp.addEventListener('touchstart', onSwipeStart, { passive: true });
    vp.addEventListener('touchmove', onSwipeMove, { passive: false });
    vp.addEventListener('touchend', onSwipeEnd, { passive: true });
    vp.addEventListener('touchcancel', onSwipeEnd, { passive: true });
    vp.addEventListener('wheel', onWheelUnitSwitch, { passive: false });

    return () => {
      if (swipeClickTimerRef.current !== null) {
        window.clearTimeout(swipeClickTimerRef.current);
        swipeClickTimerRef.current = null;
      }
      if (wheelResetTimerRef.current !== null) {
        window.clearTimeout(wheelResetTimerRef.current);
        wheelResetTimerRef.current = null;
      }
      vp.removeEventListener('touchstart', onSwipeStart);
      vp.removeEventListener('touchmove', onSwipeMove);
      vp.removeEventListener('touchend', onSwipeEnd);
      vp.removeEventListener('touchcancel', onSwipeEnd);
      vp.removeEventListener('wheel', onWheelUnitSwitch);
    };
  }, [showAdminWelcome, isConfigured, rows.length, desktopWorkspaceMode]);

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
    setUnitSwipeOffset(0);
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
      if (readOnlyPreview) {
        setEntryError('Önizleme salt okunur. İşlem için üst çubuktan “Vekâleten işlem yap” ile oturum açın.');
        return;
      }
      if (!currentUser || !isAuthorizedAdmin) {
        setEntryError(
          'Yönetici olarak tüm kuruma veri girebilmek için Ana Yönetici tarafından yetkilendirilmiş Kurum İdari Büro Sorumlusu hesabıyla giriş yapmalısınız.'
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
        if (!await submitLeave({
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
        })) return;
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
            'Kurum personel listesini değiştirmek için Yetkili Kurum İdari Büro Sorumlusu olarak giriş yapmalısınız.'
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

        setShowReferenceModal(false);
        onMonthChange(2026, 12);
        triggerHaptic('medium');
        onTriggerToast?.(
          'Aralık 2026 Teknik Listesi Uygulandı',
          '5 kişilik (4→3→1→5→2) Teknik vardiya döngüsü Aralık 2026 çizelgesine entegre edildi.'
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
    if (await copyTextToClipboard(lines.join('\n'))) {
      onTriggerToast?.('Seçim Kopyalandı', `${lines.length} bölme panoya kopyalandı.`);
    } else {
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
        'Kurum çizelgesinde toplu veri değiştirmek için Kurum İdari Büro Sorumlusu yetkisi gerekir. Hücre renklendirme ve kopyalama özelliğini serbestçe kullanabilirsiniz.'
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

  const lockedUnitExportTemplate = useMemo<'standard' | 'security' | 'technical' | null>(() => {
    if (!activeUnit) return null;
    if (isSecurityUnit) return 'security';
    if (isTechnicalUnit) return 'technical';
    return 'standard';
  }, [activeUnit, isSecurityUnit, isTechnicalUnit]);

  const resolveEffectiveExportTemplate = useCallback(
    (docMeta: OfficialDocSignaturePrefs): 'standard' | 'security' | 'technical' => {
      // When bound to a real unit: Çağrı Alıcı -> Standard 112, Güvenlik -> Güvenlik, Teknik -> Teknik, others -> own unit standard format
      if (lockedUnitExportTemplate) {
        return lockedUnitExportTemplate;
      }
      if (docMeta.templateVariant === 'technical') return 'technical';
      if (docMeta.templateVariant === 'security') return 'security';
      if (docMeta.templateVariant === 'standard') return 'standard';
      if (isTechnicalUnit) return 'technical';
      return isSecurityUnit ? 'security' : 'standard';
    },
    [lockedUnitExportTemplate, isSecurityUnit, isTechnicalUnit]
  );

  const activeExportTemplate = resolveEffectiveExportTemplate(officialDocMeta);

  const isStandard112CallUnit = useMemo(() => {
    if (!activeUnit) return activeExportTemplate === 'standard';
    return activeUnit.institutionType === 'CAGRI_ALICI';
  }, [activeUnit, activeExportTemplate]);

  const unitExportFormatLabel = useMemo(() => {
    if (activeExportTemplate === 'security') {
      return `${activeUnit?.name ? `${activeUnit.name} · ` : ''}Güvenlik Formatı`;
    }
    if (activeExportTemplate === 'technical') {
      return `${activeUnit?.name ? `${activeUnit.name} · ` : ''}Teknik Birim Formatı`;
    }
    if (activeUnit && !isStandard112CallUnit) {
      return `${activeUnit.name} Birim Formatı`;
    }
    return 'Standart 112 Formatı';
  }, [activeExportTemplate, activeUnit, isStandard112CallUnit]);

  const [exportBusyAction, setExportBusyAction] = useState<null | 'pdf' | 'png' | 'share'>(null);

  const toAsciiExportSlug = (raw: string): string =>
    raw
      .replace(/[ğĞ]/g, 'g')
      .replace(/[üÜ]/g, 'u')
      .replace(/[şŞ]/g, 's')
      .replace(/[ıİ]/g, 'i')
      .replace(/[öÖ]/g, 'o')
      .replace(/[çÇ]/g, 'c')
      .replace(/[^a-zA-Z0-9_-]+/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '');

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
    const legendText = isPersonBasedUnit
      ? `Kırmızı: Birim Sorumlusu · S: Sabah (${settings.dayStart}-${settings.dayEnd}) · A: Akşam (${settings.nightStart}-${settings.nightEnd}) · Sarı (S/A): İcap Nöbeti · Mavi Dolgu: Nöbet Değişimi · Mor: İzinli`
      : `Kırmızı: Grup Sorumlusu · Mavi: Grup Sorumlusu Yardımcısı · S: Sabah (${settings.dayStart}-${settings.dayEnd}) · A: Akşam (${settings.nightStart}-${settings.nightEnd}) · Sarı (S/A): İcap Nöbeti · Mavi Dolgu: Nöbet Değişimi · Mor: İzinli`;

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

    const secPreparerName = docMeta.securityPreparerName.trim();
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
        institutionTitle: (() => {
          const customTitle = docMeta.institutionTitle.trim();
          const isDefault112Title =
            !customTitle ||
            customTitle.toLocaleUpperCase('tr-TR') === '112 ACİL ÇAĞRI MERKEZİ MÜDÜRLÜĞÜ';
          if (activeUnit && !isStandard112CallUnit && !isSecExport && !isTechExport && isDefault112Title) {
            return activeUnit.name.toLocaleUpperCase('tr-TR');
          }
          return customTitle || '112 ACİL ÇAĞRI MERKEZİ MÜDÜRLÜĞÜ';
        })(),
        unitSubtitle:
          docMeta.unitSubtitle.trim() ||
          (isSecExport
            ? 'KORUMA VE GÜVENLİK GÖREVLİSİ'
            : activeUnit?.name
            ? activeUnit.name.toLocaleUpperCase('tr-TR')
            : 'KORUMA VE GÜVENLİK GÖREVLİSİ'),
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
          ? docMeta.technicalPreparerName.trim()
          : isSecExport
          ? secPreparerName
          : docMeta.preparerName.trim(),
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
          ? docMeta.technicalReviewerName.trim()
          : docMeta.reviewerName.trim(),
        reviewerTitle: isTechExport
          ? docMeta.technicalReviewerTitle.trim() || 'Mühendis'
          : docMeta.reviewerTitle.trim() || 'Veri Hazırlama ve Kontrol İşletmeni',
        approverHeading: isTechExport
          ? docMeta.approverHeading === 'ONAYLAYAN' || !docMeta.approverHeading.trim()
            ? 'Onaylayan'
            : docMeta.approverHeading.trim()
          : docMeta.approverHeading.trim() || 'ONAYLAYAN',
        approverDate: docMeta.approverDate.trim() || undefined,
        approverName: docMeta.approverName.trim(),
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
    existing?: { canvas: HTMLCanvasElement; fileName: string; dataUrl?: string }
  ) => {
    const busyKey = mode === 'share' ? 'share' : 'png';
    setExportBusyAction(busyKey);
    try {
      const canvas = existing?.canvas || (await buildRosterCanvasAsync());
      const customUnitSlug =
        activeUnit && !isStandard112CallUnit && activeExportTemplate === 'standard'
          ? toAsciiExportSlug(activeUnit.name).toLowerCase()
          : '';
      const prefix =
        activeExportTemplate === 'technical'
          ? 'teknik-ekip-nobet-cizelgesi'
          : activeExportTemplate === 'security'
          ? 'koruma-guvenlik-cizelge'
          : customUnitSlug
          ? `${customUnitSlug}-nobet-cizelgesi`
          : 'nobet-cizelgesi';
      const rawFileName =
        existing?.fileName ||
        `${prefix}-${calendarYear}-${String(calendarMonth).padStart(2, '0')}.png`;
      const baseNoExt = rawFileName.replace(/\.png$/i, '');
      const safeFileName = `${toAsciiExportSlug(baseNoExt) || 'nobet-cizelgesi'}.png`;
      const ok = await shareCanvas(canvas, safeFileName, mode, existing?.dataUrl);
      if (ok) {
        if (mode === 'download') {
          setDownloadDone(true);
          window.setTimeout(() => setDownloadDone(false), 2000);
          onTriggerToast?.('PNG Hazır', `${safeFileName} indirildi.`);
        } else {
          setShareDone(true);
          window.setTimeout(() => setShareDone(false), 2000);
        }
      } else {
        onTriggerToast?.(
          mode === 'share' ? 'Paylaşım Başarısız' : 'PNG İndirilemedi',
          'Dosya oluşturulamadı veya paylaşım desteklenmedi. Lütfen tekrar deneyin.'
        );
      }
    } catch {
      onTriggerToast?.(
        mode === 'share' ? 'Paylaşım Hatası' : 'PNG İndirme Hatası',
        'Görsel hazırlanırken bir sorun oluştu. Lütfen tekrar deneyin.'
      );
    } finally {
      setExportBusyAction(null);
    }
  };

  const handleExportTablePdf = async (
    mode: 'share' | 'download',
    existing?: { canvas: HTMLCanvasElement; fileName?: string }
  ) => {
    setExportBusyAction(mode === 'share' ? 'share' : 'pdf');
    try {
      const canvas = existing?.canvas || (await buildRosterCanvasAsync());
      const pdfBlob = canvasToA4LandscapePdfBlob(canvas);
      const monthNameAscii = toAsciiExportSlug(
        MONTH_NAMES_TR[calendarMonth - 1]
      ).toUpperCase();
      const customUnitPrefix =
        activeUnit && !isStandard112CallUnit && activeExportTemplate === 'standard'
          ? `${toAsciiExportSlug(activeUnit.name).toUpperCase()}-`
          : '';
      const prefix =
        activeExportTemplate === 'technical'
          ? 'TEKNIK-EKIP-'
          : activeExportTemplate === 'security'
          ? 'KORUMA-GUVENLIK-'
          : customUnitPrefix;
      const fileName = `${prefix}${monthNameAscii}-${calendarYear}-NOBET-CIZELGESI.pdf`;
      const ok = await sharePdfBlob(pdfBlob, fileName, mode);
      if (ok) {
        if (mode === 'download') {
          setPdfDownloadDone(true);
          window.setTimeout(() => setPdfDownloadDone(false), 2000);
          onTriggerToast?.('PDF Hazır', `${fileName} indirildi.`);
        } else {
          setShareDone(true);
          window.setTimeout(() => setShareDone(false), 2000);
        }
      } else {
        onTriggerToast?.(
          'PDF İndirilemedi',
          'PDF belgesi oluşturulamadı. Lütfen tekrar deneyin.'
        );
      }
    } catch {
      onTriggerToast?.(
        'PDF İndirme Hatası',
        'PDF belgesi hazırlanırken bir sorun oluştu. Lütfen tekrar deneyin.'
      );
    } finally {
      setExportBusyAction(null);
    }
  };

  // Theme-integrated Material Design 3 surface tokens (Gece Uzay & Gündüz Açık)
  const chromeBarBgClass = isLight
    ? 'bg-white border-slate-200/90 text-slate-900'
    : 'bg-[var(--surface)] border-[var(--border)] text-slate-100';
  const chromeToolbarBgClass = isLight
    ? 'bg-slate-50/95 border-slate-200/90 text-slate-900'
    : 'bg-[var(--dock-bg,var(--surface-2))] border-[var(--dock-border,var(--border))] [box-shadow:var(--dock-shadow,0_10px_15px_-3px_rgba(0,0,0,0.4))] text-slate-100';
  const chromeSheetBgClass = isLight
    ? 'bg-white border-slate-200 text-slate-900'
    : 'bg-[var(--surface)] border-[var(--border)] text-slate-100';
  const chromeBorderClass = isLight ? 'border-slate-200/90' : 'border-white/10';
  const chromeSubtleBtnClass = isLight
    ? 'bg-white hover:bg-slate-100 active:bg-slate-200/70 border-slate-200/95 text-slate-800'
    : 'bg-white/[0.05] hover:bg-white/[0.10] active:bg-white/[0.14] border-white/12 text-slate-100';
  const chromeTonalBtnClass = isLight
    ? 'bg-slate-100 hover:bg-slate-200/80 text-slate-900'
    : 'bg-white/[0.07] hover:bg-white/[0.12] text-slate-100';
  const chromeSegmentedBgClass = isLight
    ? 'bg-slate-100 border-slate-200/90'
    : 'bg-black/30 border-white/12';
  const chromeInputClass = isLight
    ? 'bg-white border-slate-300 text-slate-900 placeholder:text-slate-400 focus:border-sky-600'
    : 'bg-slate-900/95 border-white/15 text-slate-100 placeholder:text-slate-400 focus:border-sky-400';
  const chromeMutedTextClass = isLight ? 'text-slate-500' : 'text-slate-400';
  const chromeDividerClass = isLight ? 'bg-slate-200' : 'bg-white/12';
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
      className={
        embeddedAsAdminHome || embeddedInViewport
          ? 'relative flex-1 w-full h-full min-h-0 flex flex-col overflow-hidden transition-colors duration-200 bg-[var(--bg)] text-[var(--text)]'
          : 'fixed inset-0 z-40 flex flex-col transition-colors duration-200 bg-[var(--bg)] text-[var(--text)]'
      }
    >
      {/* TOP BAR: FULL-WIDTH COMPACT MONTH SWITCHER (Hidden on md+ in Desktop Workspace and during Admin Welcome) */}
      {!(isAdminBureauMode && showAdminWelcome) && (
      <header
        className={`flex items-center gap-1.5 px-2 sm:px-4 py-1 sm:py-1.5 border-b flex-shrink-0 ${
          desktopWorkspaceMode && embeddedAsAdminHome ? 'md:hidden' : ''
        } ${!embeddedAsAdminHome && !embeddedInViewport ? 'safe-pt' : ''} ${chromeBarBgClass}`}
      >
        {!embeddedAsAdminHome && !embeddedInViewport && (
          <button
            type="button"
            onClick={onClose}
            className={`min-h-[36px] px-2.5 rounded-xl border text-xs font-semibold flex items-center gap-1 transition-all duration-150 active:scale-[0.97] cursor-pointer shrink-0 whitespace-nowrap ${chromeSubtleBtnClass}`}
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
            className={`w-9 sm:w-10 h-8 sm:h-9 rounded-lg flex items-center justify-center transition-all duration-150 active:scale-95 cursor-pointer shrink-0 ${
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
            className={`flex-1 min-w-0 h-8 sm:h-9 rounded-lg flex items-center justify-center gap-1.5 font-display text-xs sm:text-sm font-bold tracking-tight px-2 whitespace-nowrap tabular-nums select-none transition cursor-pointer ${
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
            className={`w-9 sm:w-10 h-8 sm:h-9 rounded-lg flex items-center justify-center transition-all duration-150 active:scale-95 cursor-pointer shrink-0 ${
              isLight ? 'hover:bg-black/5 text-slate-700' : 'hover:bg-white/10 text-slate-200'
            }`}
            title={`Sonraki Ay (${nextMonthLabel})`}
            aria-label="Sonraki Ay"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </header>
      )}

      {/* COMPACT ERGONOMIC CONTEXT & ACTION TOOLBAR (Hidden during Admin Welcome since institutions are listed directly below) */}
      {!(isAdminBureauMode && showAdminWelcome) && (
      <div
        className={`px-2 sm:px-4 py-1 sm:py-1.5 border-b flex-shrink-0 space-y-1 sm:space-y-1.5 ${chromeToolbarBgClass}`}
      >
        {/* Dedicated Full-Width Institution Selector Row for Admin View (+ Quick Up/Down Roster Switcher) */}
        {isAdminBureauMode && (
          <div className="w-full flex items-stretch gap-1.5">
            <button
              type="button"
              onClick={() => {
                triggerHaptic('light');
                setQuickUnitSearchQuery('');
                setShowQuickUnitPickerSheet(true);
              }}
              className={`flex-1 min-w-0 rounded-xl border px-2 sm:px-2.5 py-1.5 sm:py-2 flex items-center justify-between gap-2 text-left transition active:scale-[0.99] cursor-pointer ${
                isLight
                  ? 'bg-slate-100/90 hover:bg-slate-200/75 border-slate-200/90 text-slate-900'
                  : 'bg-slate-900/85 hover:bg-slate-900 border-slate-800 text-slate-100'
              }`}
              title="Kurum değiştirmek için dokunun · Çizelgeyi yukarı/aşağı kaydırarak hızlı geçiş yapabilirsiniz"
            >
              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                <div
                  className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${chromeTonalBtnClass}`}
                  aria-hidden="true"
                >
                  <Building2 className="w-4 h-4" style={{ color: themePreset.accentHex }} />
                </div>

                <div className="min-w-0 flex-1">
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
                      {canSwitchUnits && activeUnitIndex >= 0
                        ? ` · ${activeUnitIndex + 1}/${allUnits.length}`
                        : ''}
                    </span>
                  </div>

                  <div
                    className={`mt-0.5 text-xs sm:text-sm font-extrabold truncate ${
                      isLight ? 'text-slate-900' : 'text-white'
                    }`}
                  >
                    {activeUnit?.name || allUnits[0]?.name || 'Kayıtlı Kurum'}
                  </div>
                </div>
              </div>

              <span
                className={`h-8 px-2.5 rounded-lg border text-[11px] font-bold inline-flex items-center gap-1 shrink-0 whitespace-nowrap ${
                  isLight
                    ? 'bg-white border-slate-300 text-slate-800 shadow-2xs'
                    : 'bg-slate-800 border-slate-700 text-slate-100'
                }`}
              >
                <span>Değiştir</span>
                <ChevronDown className="w-3.5 h-3.5 opacity-80" />
              </span>
            </button>

            {canSwitchUnits && (
              <div
                className={`flex flex-col border rounded-xl overflow-hidden shrink-0 ${chromeSegmentedBgClass}`}
              >
                <button
                  type="button"
                  onClick={handlePrevUnit}
                  className={`flex-1 w-8 flex items-center justify-center transition-colors cursor-pointer border-b ${
                    isLight
                      ? 'border-slate-200/90 hover:bg-black/5 text-slate-700'
                      : 'border-white/10 hover:bg-white/10 text-slate-200'
                  }`}
                  title={prevUnit ? `Önceki Çizelge: ${prevUnit.name}` : 'Önceki Çizelge'}
                  aria-label={prevUnit ? `Önceki Çizelge: ${prevUnit.name}` : 'Önceki Çizelge'}
                >
                  <ChevronUp className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={handleNextUnit}
                  className={`flex-1 w-8 flex items-center justify-center transition-colors cursor-pointer ${
                    isLight ? 'hover:bg-black/5 text-slate-700' : 'hover:bg-white/10 text-slate-200'
                  }`}
                  title={nextUnit ? `Sonraki Çizelge: ${nextUnit.name}` : 'Sonraki Çizelge'}
                  aria-label={nextUnit ? `Sonraki Çizelge: ${nextUnit.name}` : 'Sonraki Çizelge'}
                >
                  <ChevronDown className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>
        )}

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
                  className={`h-8 px-2 sm:px-2.5 rounded-xl border text-[11px] sm:text-xs font-semibold inline-flex items-center gap-1 sm:gap-1.5 transition-all duration-150 cursor-pointer whitespace-nowrap shrink-0 ${
                    rosterMode === 'personnel'
                      ? chromeSubtleBtnClass
                      : 'bg-sky-600 border-sky-500 text-white'
                  }`}
                  title="Personel İsimleri veya Grup Görünümü arasında geçiş yap"
                  aria-label={rosterMode === 'personnel' ? 'Personel Görünümü' : 'Grup Görünümü'}
                >
                  {rosterMode === 'personnel' ? (
                    <>
                      <Users className="w-3.5 h-3.5 shrink-0" />
                      <span className="hidden sm:inline">Personel</span>
                    </>
                  ) : (
                    <>
                      <Layers className="w-3.5 h-3.5 shrink-0" />
                      <span className="hidden sm:inline">Gruplar</span>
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
                title="Kademeli Uzaklaştır (Mouse tekerleği ile de yakınlaştırıp uzaklaştırabilirsiniz)"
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
                    ? 'Kademeli Yakınlaştır (1.12x) · Masaüstünde mouse tekerleği ile zoom'
                    : '1.0x Görünümüne Sıfırla · Tekerlek tık+sürükle ile kaydır'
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
                title="Kademeli Yakınlaştır (Mouse tekerleği ile de yakınlaştırıp uzaklaştırabilirsiniz)"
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

            {isAdminBureauMode && (
              <>
                <button
                  type="button"
                  onClick={handleToggleRowOrderMode}
                  className={`relative h-8 w-8 sm:w-auto sm:px-2.5 rounded-xl border text-[11px] sm:text-xs font-semibold flex items-center justify-center gap-1.5 transition-all duration-150 active:scale-[0.97] cursor-pointer whitespace-nowrap shrink-0 ${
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
      </div>
      )}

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

      <RosterToolsAndCustomizationSheets
        isLight={isLight}
        themeAccentHex={themePreset.accentHex}
        chromeSheetBgClass={chromeSheetBgClass}
        chromeBorderClass={chromeBorderClass}
        chromeMutedTextClass={chromeMutedTextClass}
        chromeSubtleBtnClass={chromeSubtleBtnClass}
        chromeSegmentedBgClass={chromeSegmentedBgClass}
        chromeInputClass={chromeInputClass}
        showToolsSheet={showToolsSheet}
        setShowToolsSheet={setShowToolsSheet}
        showCustomizePanel={showCustomizePanel}
        setShowCustomizePanel={setShowCustomizePanel}
        isMultiPersonGroupBasedUnit={isMultiPersonGroupBasedUnit}
        rosterMode={rosterMode}
        setRosterMode={setRosterMode}
        canEditReference={canEditReference}
        isSecurityMode={isSecurityMode}
        openReferenceModal={openReferenceModal}
        multiSelectMode={multiSelectMode}
        setMultiSelectMode={setMultiSelectMode}
        clearBulkSelection={clearBulkSelection}
        isAdminBureauMode={isAdminBureauMode}
        isRowOrderMode={isRowOrderMode}
        officialDocMeta={officialDocMeta}
        handleToggleRowOrderMode={handleToggleRowOrderMode}
        isTableEditMode={isTableEditMode}
        handleToggleInlineEditMode={handleToggleInlineEditMode}
        handleOpenStructureStudio={handleOpenStructureStudio}
        handleOpenPngPreview={handleOpenPngPreview}
        handleExportTablePng={handleExportTablePng}
        tablePrefs={tablePrefs}
        updateTablePref={updateTablePref}
        resetTablePrefs={resetTablePrefs}
      />

      {/* UNCONFIGURED NOTICE (shown only if welcome card isn't active and user opened the table without reference) */}
      {!isConfigured && rows.length > 0 && !(isAdminBureauMode && showAdminWelcome) && (
        <div
          className={`px-3.5 py-2 border-b text-xs font-medium flex items-center justify-center gap-2.5 flex-wrap flex-shrink-0 ${
            isLight
              ? 'bg-amber-50 border-amber-200 text-amber-950'
              : 'bg-amber-500/15 border-amber-500/30 text-amber-200'
          }`}
        >
          <span>Henüz nöbet çizelgesi yok. Başlangıç nöbet tarihini ekleyerek çizelgeyi oluşturun.</span>
          {(canEditReference || onOpenBureauModal || onOpenSettings) && (
            <button
              type="button"
              onClick={() => {
                if (canEditReference) {
                  openReferenceModal();
                } else if (onOpenBureauModal) {
                  onOpenBureauModal('shifts');
                } else {
                  onOpenSettings?.();
                }
              }}
              className={`min-h-[36px] px-3 py-1 rounded-lg text-xs font-bold text-white cursor-pointer transition ${
                isSecurityMode ? 'bg-teal-600 hover:bg-teal-500' : 'bg-orange-600 hover:bg-orange-500'
              }`}
            >
              Çizelge ekle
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
          ? '#E5EAF2'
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

        // Yöneticide kayıtlı ayar olsa da kurumlar gelmeden "çizelge yok" denmemeli.
        if (
          allUnits.length === 0 &&
          (!unitsLoaded || unitsUnreachable) &&
          (!isConfigured || (isAdminBureauMode && showAdminWelcome))
        ) {
          return (
            <RosterTableSkeleton
              isLight={isLight}
              unreachable={unitsUnreachable}
              onRetry={onRetryUnits}
            />
          );
        }

        if (isAdminBureauMode && showAdminWelcome) {
          const hasNoUnits = allUnits.length === 0;
          const welcomeQuery = quickUnitSearchQuery.trim().toLocaleLowerCase('tr-TR');
          const visibleWelcomeUnits = welcomeQuery
            ? allUnits.filter((unit) => {
                const meta = getInstitutionMeta(unit.institutionType);
                const haystack = `${unit.name} ${unit.city || ''} ${unit.unitCode || ''} ${meta.label} ${meta.shortLabel}`.toLocaleLowerCase('tr-TR');
                return haystack.includes(welcomeQuery);
              })
            : allUnits;

          return (
            <div
              style={{ backgroundColor: outerViewportBgColor }}
              className="relative flex-1 min-h-0 overflow-y-auto flex flex-col items-center p-4 sm:p-6"
            >
              <div
                className={`w-full max-w-xl my-auto rounded-3xl border p-5 sm:p-6 space-y-4 ${
                  isLight
                    ? 'bg-white/95 border-slate-200/90 text-slate-900 shadow-lg'
                    : 'bg-[#0e1526]/95 border-slate-800 text-slate-100 shadow-2xl'
                }`}
              >
                <div className="flex items-center gap-3.5">
                  <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-orange-500 to-amber-600 text-white font-display font-black text-sm flex items-center justify-center shrink-0 shadow-sm">
                    {hasNoUnits ? <CalendarPlus className="w-5 h-5" aria-hidden="true" /> : '112'}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-bold text-orange-500 truncate">
                      {hasNoUnits ? 'Nöbet Çizelgesi' : `Hoş Geldiniz, ${adminDisplayName || 'Yönetici'}`}
                    </div>
                    <h2 className="font-display text-base sm:text-lg font-black tracking-tight truncate">
                      {hasNoUnits ? 'Henüz nöbet çizelgesi yok' : 'Yönetici Nöbet ve Vardiya Paneli'}
                    </h2>
                    <p
                      className={`text-xs leading-relaxed ${
                        isLight ? 'text-slate-600' : 'text-slate-400'
                      }`}
                    >
                      {hasNoUnits
                        ? 'İlk kurumunuzu ve başlangıç nöbet tarihini tanımlayarak aylık çizelgeyi oluşturun.'
                        : 'Çizelgesini açmak istediğiniz kurumu aşağıdan seçin.'}
                    </p>
                  </div>
                </div>

                {hasNoUnits ? (
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic('light');
                      if (onOpenBureauModal) {
                        onOpenBureauModal('identity');
                      } else if (canEditReference) {
                        openReferenceModal();
                      } else {
                        onOpenSettings?.();
                      }
                    }}
                    className="w-full min-h-[44px] h-11 px-4 rounded-2xl bg-gradient-to-r from-orange-600 to-amber-500 hover:from-orange-500 hover:to-amber-400 text-white text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-2 transition cursor-pointer"
                  >
                    <CalendarPlus className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>Çizelge ekle</span>
                  </button>
                ) : (
                  <div className="space-y-2.5">
                    {allUnits.length >= 6 && (
                      <input
                        type="text"
                        value={quickUnitSearchQuery}
                        onChange={(e) => setQuickUnitSearchQuery(e.target.value)}
                        placeholder="Kurum adı, kategori veya il ara..."
                        className={`w-full h-10 px-3.5 rounded-xl border text-xs font-semibold outline-none transition-colors ${
                          isLight
                            ? 'bg-slate-50 border-slate-300 text-slate-900 placeholder:text-slate-400 focus:border-orange-500'
                            : 'bg-slate-900 border-slate-800 text-white placeholder:text-slate-500 focus:border-orange-500'
                        }`}
                      />
                    )}

                    <div className="flex flex-col gap-2">
                      {visibleWelcomeUnits.length === 0 ? (
                        <div
                          className={`p-5 rounded-2xl border text-center text-xs font-semibold ${
                            isLight
                              ? 'bg-slate-50 border-slate-200 text-slate-500'
                              : 'bg-slate-900/60 border-slate-800 text-slate-400'
                          }`}
                        >
                          Eşleşen kurum bulunamadı.
                        </div>
                      ) : (
                        visibleWelcomeUnits.map((unit) => {
                          const meta = getInstitutionMeta(unit.institutionType);
                          const isPersonUnit = isPersonBasedInstitutionUnit(unit);
                          const totalMembers = (unit.groupMembers || []).reduce((acc, gStr, idx) => {
                            return (
                              acc +
                              resolveSlotPersonnelList(unit.groupNames?.[idx], gStr).length
                            );
                          }, 0);
                          const systemSummary =
                            unit.groupCycleMode === 'SECURITY_NWH'
                              ? 'Güvenlik Vardiyası'
                              : unit.groupCycleMode === 'TECHNICAL_5_2'
                              ? 'Teknik Vardiya'
                              : unit.is24HourSystem
                              ? `24 Saat (${unit.shift24Start})`
                              : `${unit.dayStart}-${unit.dayEnd} / ${unit.nightStart}-${unit.nightEnd}`;

                          return (
                            <button
                              key={unit.id}
                              type="button"
                              onClick={() => {
                                triggerHaptic('light');
                                setQuickUnitSearchQuery('');
                                onSelectUnit?.(unit);
                                onDismissAdminWelcome?.();
                              }}
                              className={`w-full p-3.5 rounded-2xl border text-left transition-all flex items-center justify-between gap-3 cursor-pointer active:scale-[0.99] group ${
                                isLight
                                  ? 'bg-slate-50/80 hover:bg-orange-50/75 border-slate-200/90 hover:border-orange-300 text-slate-900'
                                  : 'bg-slate-900/75 hover:bg-slate-900 border-slate-800 hover:border-orange-500/50 text-slate-100'
                              }`}
                            >
                              <div className="flex items-center gap-3 min-w-0 flex-1">
                                <div
                                  className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 transition-colors ${
                                    isLight
                                      ? 'bg-white border border-slate-200 text-orange-600 group-hover:border-orange-300'
                                      : 'bg-slate-800/90 border border-slate-700 text-orange-400 group-hover:border-orange-500/40'
                                  }`}
                                  aria-hidden="true"
                                >
                                  <Building2 className="w-4 h-4" />
                                </div>

                                <div className="min-w-0 flex-1 space-y-0.5">
                                  <div className="flex items-center gap-1.5 flex-wrap">
                                    <span
                                      className={`text-[10px] font-extrabold uppercase tracking-wider px-1.5 py-0.5 rounded-md ${
                                        isLight
                                          ? 'bg-orange-100 text-orange-800 border border-orange-200/80'
                                          : 'bg-orange-500/15 text-orange-300 border border-orange-500/30'
                                      }`}
                                    >
                                      {meta.shortLabel}
                                    </span>
                                    {unit.city && (
                                      <span
                                        className={`text-[10.5px] font-bold uppercase ${
                                          isLight ? 'text-slate-500' : 'text-slate-400'
                                        }`}
                                      >
                                        {unit.city}
                                      </span>
                                    )}
                                  </div>
                                  <div className="text-sm font-extrabold truncate">
                                    {unit.name}
                                  </div>
                                  <div
                                    className={`text-[11px] font-medium truncate ${
                                      isLight ? 'text-slate-500' : 'text-slate-400'
                                    }`}
                                  >
                                    {isPersonUnit
                                      ? `${totalMembers || unit.numGroups} Personel`
                                      : `${unit.numGroups} Grup${totalMembers > 0 ? ` · ${totalMembers} Personel` : ''}`}
                                    {' · '}
                                    {systemSummary}
                                  </div>
                                </div>
                              </div>

                              <ChevronRight
                                className={`w-4 h-4 shrink-0 transition-transform group-hover:translate-x-0.5 ${
                                  isLight ? 'text-slate-400 group-hover:text-orange-600' : 'text-slate-500 group-hover:text-orange-400'
                                }`}
                                aria-hidden="true"
                              />
                            </button>
                          );
                        })
                      )}
                    </div>
                  </div>
                )}

                <div
                  className={`pt-2.5 border-t text-[11px] font-mono tabular-nums flex items-center justify-center gap-2 ${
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

        if (!isConfigured || rows.length === 0) {
          return (
            <div
              style={{ backgroundColor: outerViewportBgColor }}
              className="relative flex-1 min-h-0 overflow-auto flex items-center justify-center p-4 sm:p-6"
              onTouchStart={(e) => {
                if (!canSwitchUnits || e.touches.length !== 1) {
                  emptyTouchStartYRef.current = null;
                  return;
                }
                emptyTouchStartYRef.current = e.touches[0].clientY;
              }}
              onTouchEnd={(e) => {
                if (!canSwitchUnits || emptyTouchStartYRef.current === null) return;
                const endY = e.changedTouches[0]?.clientY;
                const dy = typeof endY === 'number' ? endY - emptyTouchStartYRef.current : 0;
                emptyTouchStartYRef.current = null;
                if (dy <= -52) {
                  handleNextUnit();
                } else if (dy >= 52) {
                  handlePrevUnit();
                }
              }}
            >
              <div
                className={`w-full max-w-md rounded-3xl border p-6 sm:p-7 text-center space-y-4 ${
                  isLight
                    ? 'bg-white/95 border-slate-200/90 text-slate-900 shadow-lg'
                    : 'bg-[#0e1526]/95 border-slate-800 text-slate-100 shadow-2xl'
                }`}
              >
                <div
                  className={`w-12 h-12 rounded-2xl mx-auto flex items-center justify-center ${
                    isLight ? 'bg-orange-100 text-orange-700' : 'bg-orange-500/15 text-orange-300'
                  }`}
                >
                  <CalendarPlus className="w-6 h-6" aria-hidden="true" />
                </div>
                <div className="space-y-1.5">
                  <h2 className="font-display text-lg font-black tracking-tight">
                    Henüz nöbet çizelgesi yok
                  </h2>
                  <p
                    className={`text-xs sm:text-[13px] leading-relaxed ${
                      isLight ? 'text-slate-600' : 'text-slate-300'
                    }`}
                  >
                    Başlangıç nöbet tarihini ve grupları ekleyerek aylık nöbet çizelgesini hemen
                    oluşturabilirsiniz.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic('light');
                    if (canEditReference) {
                      openReferenceModal();
                    } else if (onOpenBureauModal) {
                      onOpenBureauModal('shifts');
                    } else if (onOpenSettings) {
                      onOpenSettings();
                    }
                  }}
                  className="w-full min-h-[44px] px-4 py-2.5 rounded-2xl bg-gradient-to-r from-orange-600 to-amber-500 hover:from-orange-500 hover:to-amber-400 text-white text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-2 transition cursor-pointer"
                >
                  <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Çizelge ekle</span>
                </button>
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
            {canSwitchUnits && prevUnit && unitSwipeOffset >= 14 && (
              <div
                className={`pointer-events-none fixed top-24 left-1/2 -translate-x-1/2 z-30 max-w-[calc(100vw-32px)] px-3.5 py-2 rounded-2xl border shadow-lg text-xs font-extrabold flex items-center gap-1.5 transition-colors ${
                  unitSwipeOffset >= 18
                    ? 'bg-orange-600 border-orange-400 text-white'
                    : isLight
                    ? 'bg-white/95 border-slate-300 text-slate-800'
                    : 'bg-slate-900/95 border-slate-700 text-slate-100'
                }`}
              >
                <ChevronUp className="w-4 h-4 shrink-0" />
                <span className="truncate">{prevUnit.name}</span>
                <span className="font-mono text-[10.5px] opacity-80 shrink-0 tabular-nums">
                  {((activeUnitIndex - 1 + allUnits.length) % allUnits.length) + 1}/{allUnits.length}
                </span>
              </div>
            )}
            {canSwitchUnits && nextUnit && unitSwipeOffset <= -14 && (
              <div
                className={`pointer-events-none fixed bottom-28 left-1/2 -translate-x-1/2 z-30 max-w-[calc(100vw-32px)] px-3.5 py-2 rounded-2xl border shadow-lg text-xs font-extrabold flex items-center gap-1.5 transition-colors ${
                  unitSwipeOffset <= -18
                    ? 'bg-orange-600 border-orange-400 text-white'
                    : isLight
                    ? 'bg-white/95 border-slate-300 text-slate-800'
                    : 'bg-slate-900/95 border-slate-700 text-slate-100'
                }`}
              >
                <span className="truncate">{nextUnit.name}</span>
                <span className="font-mono text-[10.5px] opacity-80 shrink-0 tabular-nums">
                  {((activeUnitIndex + 1) % allUnits.length) + 1}/{allUnits.length}
                </span>
                <ChevronDown className="w-4 h-4 shrink-0" />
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
                ...(monthSwipeOffset !== 0 || unitSwipeOffset !== 0
                  ? {
                      transform: `translate3d(${monthSwipeOffset}px, ${unitSwipeOffset}px, 0)`,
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
                                      aria-label="İsmi Kaydet"
                                    >
                                      <Check className="w-3 h-3" aria-hidden="true" />
                                    </button>
                                  </div>
                                ) : (
                                  <div className="flex items-center justify-between gap-1 flex-1 min-w-0">
                                    <span className="truncate min-w-0">{row.tableNameLabel}</span>
                                    {isAdminBureauMode && rowTotalsMap[row.rowKey] && (
                                      <span
                                        className={`text-[9px] font-mono font-semibold tabular-nums shrink-0 ${
                                          isDarkSheet ? 'text-slate-300' : 'text-slate-600'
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
                                      aria-label={`${row.personName} satırını yukarı al`}
                                    >
                                      <ArrowUp className="w-2.5 h-2.5" aria-hidden="true" />
                                    </button>
                                    <button
                                      type="button"
                                      disabled={rIdx >= rows.length - 1}
                                      onClick={() => handleMoveDisplayRow(rIdx, 1)}
                                      className="p-1 rounded bg-slate-200 hover:bg-slate-300 disabled:opacity-30 text-slate-900 cursor-pointer"
                                      title="Satırı Aşağı Al (Vardiya Değişmez)"
                                      aria-label={`${row.personName} satırını aşağı al`}
                                    >
                                      <ArrowDown className="w-2.5 h-2.5" aria-hidden="true" />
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
                                          aria-label={`${row.personName} için vardiya grubu yer değiştir`}
                                        >
                                          <ArrowLeftRight className="w-2.5 h-2.5" aria-hidden="true" />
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
                                          aria-label={`${row.personName} ismini düzenle`}
                                        >
                                          <Pencil className="w-2.5 h-2.5" aria-hidden="true" />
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
                      {isPersonBasedUnit ? 'Kırmızı: Birim Sorumlusu' : 'Kırmızı: Grup Sorumlusu'}
                    </span>
                    {!isPersonBasedUnit && (
                      <>
                        <span className="opacity-40" aria-hidden="true">·</span>
                        <span
                          className={`font-semibold ${isDarkSheet ? 'text-sky-300' : 'text-[#1d4ed8]'}`}
                        >
                          Mavi: Sorumlu Yrd.
                        </span>
                      </>
                    )}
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

      <RosterBulkActionBar
        renderedBottomMode={renderedBottomMode}
        isLight={isLight}
        chromeBarBgClass={chromeBarBgClass}
        chromeMutedTextClass={chromeMutedTextClass}
        chromeSubtleBtnClass={chromeSubtleBtnClass}
        chromeBorderClass={chromeBorderClass}
        chromeInputClass={chromeInputClass}
        calendarYear={calendarYear}
        calendarMonth={calendarMonth}
        rosterMode={rosterMode}
        isAdminBureauMode={isAdminBureauMode}
        entryRoleMode={entryRoleMode}
        canEditTableStructure={canEditTableStructure}
        activeUnit={activeUnit}
        selectedCellsList={selectedCellsList}
        selectedUniquePeopleCount={selectedUniquePeopleCount}
        selectedUniqueDaysCount={selectedUniqueDaysCount}
        selectedDetail={selectedDetail}
        setSelectedCell={setSelectedCell}
        bulkSaving={bulkSaving}
        quickCellSaving={quickCellSaving}
        showBulkNoteInput={showBulkNoteInput}
        setShowBulkNoteInput={setShowBulkNoteInput}
        bulkNoteDraft={bulkNoteDraft}
        setBulkNoteDraft={setBulkNoteDraft}
        isOwnRosterRow={isOwnRosterRow}
        handleCopyBulkSelection={handleCopyBulkSelection}
        clearBulkSelection={clearBulkSelection}
        handleOpenTableEntryModal={handleOpenTableEntryModal}
        handleBulkCellsAction={handleBulkCellsAction}
        handleQuickCellAction={handleQuickCellAction}
      />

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

      <RosterEntryModal
        showTableEntryModal={showTableEntryModal}
        setShowTableEntryModal={setShowTableEntryModal}
        isAdminBureauMode={isAdminBureauMode}
        readOnlyPreview={readOnlyPreview}
        entryRoleMode={entryRoleMode}
        activeUnit={activeUnit}
        canEditReference={canEditReference}
        isSecurityMode={isSecurityMode}
        entryStartDate={entryStartDate}
        setEntryStartDate={setEntryStartDate}
        entryEndDate={entryEndDate}
        setEntryEndDate={setEntryEndDate}
        entryGroupIdx={entryGroupIdx}
        setEntryGroupIdx={setEntryGroupIdx}
        entryPersonName={entryPersonName}
        setEntryPersonName={setEntryPersonName}
        entryType={entryType}
        setEntryType={setEntryType}
        entryLeaveSubType={entryLeaveSubType}
        setEntryLeaveSubType={setEntryLeaveSubType}
        entryShiftType={entryShiftType}
        setEntryShiftType={setEntryShiftType}
        entrySwapWithPerson={entrySwapWithPerson}
        setEntrySwapWithPerson={setEntrySwapWithPerson}
        entrySwapTargetDate={entrySwapTargetDate}
        setEntrySwapTargetDate={setEntrySwapTargetDate}
        entryApplicantTitle={entryApplicantTitle}
        setEntryApplicantTitle={setEntryApplicantTitle}
        entryReportPhoto={entryReportPhoto}
        setEntryReportPhoto={setEntryReportPhoto}
        entryDesc={entryDesc}
        setEntryDesc={setEntryDesc}
        entryError={entryError}
        setEntryError={setEntryError}
        entrySaving={entrySaving}
        showEntryLiveForm={showEntryLiveForm}
        setShowEntryLiveForm={setShowEntryLiveForm}
        entryLivePaperRef={entryLivePaperRef}
        settings={settings}
        notes={notes}
        localNotes={localNotes}
        activeUnitCloudNotes={activeUnitCloudNotes}
        pendingLeaveRequests={pendingLeaveRequests}
        matchingLocalNotesForDate={matchingLocalNotesForDate}
        matchingCloudNotesForDate={matchingCloudNotesForDate}
        allTablePersonnel={allTablePersonnel}
        matchedActivePersonnel={matchedActivePersonnel}
        cleanActiveProfile={cleanActiveProfile}
        activeProfileName={activeProfileName}
        currentUser={currentUser}
        myAdminDoc={myAdminDoc}
        isSuperAdmin={isSuperAdmin}
        isAuthorizedAdmin={isAuthorizedAdmin}
        setPreviewDoc={setPreviewDoc}
        openReferenceModal={openReferenceModal}
        handleSaveTableEntry={handleSaveTableEntry}
        onSaveLocalNotes={onSaveLocalNotes}
        onTriggerToast={onTriggerToast}
      />

      <RosterStructureStudioModal
        showStructureStudio={showStructureStudio}
        setShowStructureStudio={setShowStructureStudio}
        activeUnit={activeUnit}
        studioSwapPick={studioSwapPick}
        setStudioSwapPick={setStudioSwapPick}
        studioGroupNames={studioGroupNames}
        setStudioGroupNames={setStudioGroupNames}
        studioGroupMembers={studioGroupMembers}
        setStudioGroupMembers={setStudioGroupMembers}
        studioNewPersonByGroup={studioNewPersonByGroup}
        setStudioNewPersonByGroup={setStudioNewPersonByGroup}
        structureSaving={structureSaving}
        persistRosterStructure={persistRosterStructure}
      />

      <RosterExportPreviewModal
        previewPng={previewPng}
        setPreviewPng={setPreviewPng}
        activeExportTemplate={activeExportTemplate}
        unitExportFormatLabel={unitExportFormatLabel}
        isTemplateLockedByUnit={Boolean(activeUnit)}
        isAdminBureauMode={isAdminBureauMode}
        activeUnit={activeUnit}
        settings={settings}
        officialDocMeta={officialDocMeta}
        showOfficialMetaEditor={showOfficialMetaEditor}
        setShowOfficialMetaEditor={setShowOfficialMetaEditor}
        officialEditorTab={officialEditorTab}
        setOfficialEditorTab={setOfficialEditorTab}
        rows={rows}
        pdfDownloadDone={pdfDownloadDone}
        downloadDone={downloadDone}
        shareDone={shareDone}
        exportBusyAction={exportBusyAction}
        parseSecurityPersonLabel={parseSecurityPersonLabel}
        handleRefreshPreviewWithMeta={handleRefreshPreviewWithMeta}
        handlePrintPreviewCanvas={handlePrintPreviewCanvas}
        handleExportTablePdf={handleExportTablePdf}
        handleExportTablePng={handleExportTablePng}
      />

      <RosterReferenceAndPickerModals
        isLight={isLight}
        chromeMutedTextClass={chromeMutedTextClass}
        settings={settings}
        activeUnit={activeUnit}
        allUnits={allUnits}
        filteredQuickUnits={filteredQuickUnits}
        calendarYear={calendarYear}
        calendarMonth={calendarMonth}
        onMonthChange={onMonthChange}
        showReferenceModal={showReferenceModal}
        setShowReferenceModal={setShowReferenceModal}
        isSecurityMode={isSecurityMode}
        isTechnicalMode={isTechnicalMode}
        isTechnicalUnit={isTechnicalUnit}
        refSaving={refSaving}
        refError={refError}
        refDraftGroupIdx={refDraftGroupIdx}
        setRefDraftGroupIdx={setRefDraftGroupIdx}
        refDraftDate={refDraftDate}
        setRefDraftDate={setRefDraftDate}
        refDraftType={refDraftType}
        setRefDraftType={setRefDraftType}
        refDraftGroupNames={refDraftGroupNames}
        refDraftGroupMembers={refDraftGroupMembers}
        referenceModalPreview={referenceModalPreview}
        getDraftSecurityPersonLabel={getDraftSecurityPersonLabel}
        handleSwapRefDraftGroups={handleSwapRefDraftGroups}
        handleSaveReferenceModal={handleSaveReferenceModal}
        handleApplyDec2026TechnicalRoster={handleApplyDec2026TechnicalRoster}
        showQuickUnitPickerSheet={showQuickUnitPickerSheet}
        setShowQuickUnitPickerSheet={setShowQuickUnitPickerSheet}
        quickUnitSearchQuery={quickUnitSearchQuery}
        setQuickUnitSearchQuery={setQuickUnitSearchQuery}
        onSelectUnit={onSelectUnit}
        onDismissAdminWelcome={onDismissAdminWelcome}
        onTriggerToast={onTriggerToast}
        onOpenBureauModal={onOpenBureauModal}
        showMonthPickerModal={showMonthPickerModal}
        setShowMonthPickerModal={setShowMonthPickerModal}
        monthPickerYear={monthPickerYear}
        setMonthPickerYear={setMonthPickerYear}
      />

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
