import { activeAdminView } from '../utils/adminPermissions';
import React, { useState, useEffect, useMemo, useRef } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import { auth, signOutBureau } from '../firebase';
import {
  AdminAuthorityRole,
  AppSettings,
  AuthorizedAdminDoc,
  GroupCycleMode,
  InstitutionType,
  InstitutionUnitDoc,
  NoteItem,
  RefRecord,
  RosterRecordType,
  UnitAnnouncementDoc,
  UnitLeaveRequestDoc,
  UnitRosterNoteDoc,
} from '../types';
import { DocumentViewerModal, PreviewDocumentItem } from './DocumentViewerModal';
import { RequestApprovalDrawerModal } from './RequestApprovalDrawerModal';
import {
  downloadOfficialPaperHtml,
  downloadOfficialPaperPng,
  OfficialLeavePetitionPaper,
  OfficialShiftSwapPaper,
  printOfficialPaperElement,
} from './OfficialLeaveSwapForms';
import { saveOrShareFile } from '../services/files/fileService';
import { isCapacitorNative } from '../services/platform/platformService';
import {
  canUserSignCurrentStage,
  getAdminRoleMeta,
  getRequestStageMeta,
  getWorkflowStepsForRequest,
  isLeaveRequestPendingStatus,
} from '../utils/approvalWorkflow';
import { ReportPhotoUploadBox } from './ReportPhotoUploadBox';
import { ReportPhotoAttachment } from '../utils/reportPhotoUtils';
import { ShiftScheduleImporter } from './ShiftScheduleImporter';
import { VardiyaGoogleAuthCard } from './VardiyaGoogleAuthCard';
import { resolvePrivateAttachmentDownloadUrl } from '../services/privateAttachmentService';
import {
  addAuthorizedAdminToCloud,
  addUnitAnnouncementToCloud,
  addUnitRosterNoteRangeToCloud,
  advanceUnitLeaveRequestStageInCloud,
  canAccessAdminPortal,
  canAdminCreateInstitutionCategory,
  canDeletePendingLeaveRequest,
  canManageSubordinateAdmins,
  deletePendingLeaveRequestInCloud,
  deleteUnitAnnouncementFromCloud,
  deleteUnitRosterNoteFromCloud,
  getActiveAdminAssignmentId,
  getInstitutionMeta,
  INSTITUTION_TYPES,
  isBuiltInInstitutionType,
  isGenericGroupLabel,
  isPreviewReadOnlyLocked,
  isRemovedExternalInstitutionType,
  isTestAdminRole,
  isUserSuperAdmin,
  manageUnitShiftGroupInCloud,
  TEST_ADMIN_ASSIGNABLE_ROLES,
  KUTAHYA_TECHNICAL_DEFAULT_REF,
  KUTAHYA_TECHNICAL_DEFAULT_STAFF,
  parseAnnouncementMeta,
  PersonnelGroupChangeItem,
  rejectOrDeleteUnitLeaveRequestInCloud,
  removeAuthorizedAdminFromCloud,
  resolveSlotPersonnelList,
  sanitizeInstitutionType,
  sanitizeUnitCode,
  saveInstitutionUnitToCloud,
  setActiveAdminAssignmentId,
  subscribeToAllAuthorizedAdmins,
  subscribeToMyAdminDoc,
  updateUnitRosterStructureInCloud,
  updateUnitSupervisorInCloud,
  validateUnitGroupOperation,
} from '../services/institutionUnitService';
import {
  SHIFT_PRESETS,
  formatMemberListTitleCaseTR,
  formatTitleCaseTR,
} from '../storage';
import { TURKISH_PROVINCES } from '../utils/weather';
import {
  countInclusiveDays,
  expandDateRangeISO,
  findSecurityConcurrentLeaveConflict,
  getSecurityCycleOrder,
  getShiftDurations,
  getTechnicalShiftGroupCount,
  groupConsecutiveRecords,
  isPersonBasedInstitutionUnit,
  isSamePersonNameTR,
  querySingleDayForGroup,
  resolveSecurityDaySchedule,
  resolveTechnicalDaySchedule,
  toISODate,
  trDateFormatter,
} from '../shiftEngine';
import {
  getShortTurkishWeekday,
  getTurkishOfficialHolidayName,
  isWeekendISO,
  isWeekendOrOfficialHoliday,
} from '../utils/turkishHolidays';
import {
  formatTimeHHMM,
  getDayShifts,
  getEffectiveGroupMembersForShift,
  isSecurityNwhMode,
  isTechnicalTeamMode,
  parseHM,
  whoIsOnDutyAt,
} from '../shiftEngine';
import { AdminConfirmDialog, ConfirmDialogState } from './AdminConfirmDialog';
import { AdminOverviewSection, OverviewTargetSection } from './AdminOverviewSection';
import { AdminAppSettingsSection } from './AdminAppSettingsSection';
import { UpdateCenter } from './updates/UpdateCenter';
import type { AppUpdateState } from '../hooks/useAppUpdate';
import { AdminSecurityDataSection } from './AdminSecurityDataSection';
import { AccessApprovalSection } from './AccessApprovalSection';
import { useAccessRequests } from '../services/accessApproval';
import { resolveAdminUiContext } from './AdminHierarchyAssignmentPanel';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Building2,
  CalendarClock,
  Check,
  CheckCircle2,
  ChevronDown,
  ClipboardList,
  Clock,
  Crown,
  Download,
  Eye,
  FileSpreadsheet,
  FileText,
  Hash,
  Layers,
  LayoutDashboard,
  LogOut,
  MapPin,
  Megaphone,
  Minus,
  Paperclip,
  Pencil,
  Plus,
  Printer,
  RefreshCw,
  Repeat,
  RotateCcw,
  Search,
  Settings2,
  Share2,
  ShieldCheck,
  Sparkles,
  Tag,
  Trash2,
  UserCheck,
  Users,
  X,
} from 'lucide-react';

interface BureauAdminModalProps {
  settings: AppSettings;
  refHistory: RefRecord[];
  notes?: NoteItem[];
  allUnits: InstitutionUnitDoc[];
  activeUnit: InstitutionUnitDoc | null;
  activeUnitCloudNotes: UnitRosterNoteDoc[];
  activeUnitLeaveRequests?: UnitLeaveRequestDoc[];
  activeUnitAnnouncements?: UnitAnnouncementDoc[];
  isLight: boolean;
  initialSection?: AdminSection;
  embeddedInWorkspace?: boolean;
  requestNewUnitNonce?: number;
  onConsumeNewUnitRequest?: () => void;
  onSectionChange?: (section: AdminSection) => void;
  onSelectActiveUnit: (
    unit: InstitutionUnitDoc | null,
    preferredGroupIdx?: number,
    preferredWorkerName?: string
  ) => void;
  onUpdateSettings?: (s: AppSettings) => void;
  onSaveNotes?: (notes: NoteItem[], refs: RefRecord[]) => void;
  onResetAll?: () => void;
  onOpenRosterTable: () => void;
  onOpenSettings?: (page?: 'main' | 'themes' | 'backup') => void;
  onPreviewDocument?: (doc: PreviewDocumentItem) => void;
  onResyncFromServer?: () => Promise<void>;
  onTriggerToast: (title: string, message: string) => void;
  onOpenPersonnelPanelPicker?: () => void;
  onInspectPersonnelPanel?: (target: {
    unit: InstitutionUnitDoc;
    groupIdx: number;
    personName: string;
  }) => void;
  canPreviewAdminPanels?: boolean;
  previewAdminOverride?: {
    adminDoc: AuthorizedAdminDoc;
    email: string;
    displayName: string;
  } | null;
  readOnlyPreview?: boolean;
  onSwitchToPersonnelMode?: () => void;
  onOpenFirstLaunchScreen?: () => void;
  onSwitchAssignment?: (assignmentId: string) => void;
  appUpdate?: AppUpdateState;
  onClose: () => void;
}

export type AdminSection =
  | 'overview'
  | 'staff'
  | 'shifts'
  | 'operations'
  | 'announcements'
  | 'security_data'
  | 'updates'
  | 'app_settings'
  | 'units'
  | 'identity'
  | 'shift_ref'
  | 'shift_system'
  | 'groups'
  | 'personnel'
  | 'reference'
  | 'records'
  | 'admins';

type CanonicalAdminSection =
  | 'overview'
  | 'staff'
  | 'shifts'
  | 'operations'
  | 'announcements'
  | 'security_data'
  | 'updates'
  | 'app_settings';

type StaffSubTab = 'personnel' | 'groups' | 'accounts';
type ShiftsSubTab = 'rules' | 'reference' | 'institution';
type InstitutionSubView = 'identity' | 'directory';
type SecuritySubTab = 'security' | 'history' | 'backup';
type RecordsSubView = 'pending' | 'create' | 'history';
type IdentityCategoryTab = 'acil' | 'destek' | 'custom';

const REST_PRESET_HOURS = [24, 48, 72, 96];

interface ResolvedAdminRoute {
  section: CanonicalAdminSection;
  staffTab?: StaffSubTab;
  shiftsTab?: ShiftsSubTab;
  instView?: InstitutionSubView;
  securityTab?: SecuritySubTab;
  recordsTab?: RecordsSubView;
}

const resolveAdminRoute = (sec?: AdminSection, subTab?: string): ResolvedAdminRoute => {
  if (!sec || sec === 'overview') return { section: 'overview' };
  if (sec === 'staff') {
    return {
      section: 'staff',
      staffTab: subTab === 'groups' ? 'groups' : 'personnel',
    };
  }
  if (sec === 'personnel') return { section: 'staff', staffTab: 'personnel' };
  if (sec === 'groups') return { section: 'staff', staffTab: 'groups' };

  if (sec === 'shifts') {
    if (subTab === 'reference') return { section: 'shifts', shiftsTab: 'reference' };
    if (subTab === 'institution' || subTab === 'identity') {
      return { section: 'shifts', shiftsTab: 'institution', instView: 'identity' };
    }
    if (subTab === 'directory' || subTab === 'units') {
      return { section: 'shifts', shiftsTab: 'institution', instView: 'directory' };
    }
    return { section: 'shifts', shiftsTab: 'rules' };
  }
  if (sec === 'shift_system' || sec === 'shift_ref') {
    return { section: 'shifts', shiftsTab: 'rules' };
  }
  if (sec === 'reference') {
    return { section: 'shifts', shiftsTab: 'reference' };
  }
  if (sec === 'identity') {
    return { section: 'shifts', shiftsTab: 'institution', instView: 'identity' };
  }
  if (sec === 'units') {
    return { section: 'shifts', shiftsTab: 'institution', instView: 'directory' };
  }

  if (sec === 'operations' || sec === 'records') {
    return {
      section: 'operations',
      recordsTab:
        subTab === 'pending' || subTab === 'create' || subTab === 'history'
          ? subTab
          : undefined,
    };
  }

  if (sec === 'announcements') return { section: 'announcements' };

  if (sec === 'admins') {
    return {
      section: 'security_data',
      securityTab: 'security',
    };
  }

  if (sec === 'security_data') {
    return {
      section: 'security_data',
      securityTab:
        subTab === 'backup' ? 'backup' : subTab === 'security' ? 'security' : 'history',
    };
  }

  if (sec === 'updates') return { section: 'updates' };
  if (sec === 'app_settings') return { section: 'app_settings' };

  return { section: 'overview' };
};

export const BureauAdminModal: React.FC<BureauAdminModalProps> = ({
  settings,
  refHistory,
  notes = [],
  allUnits,
  activeUnit,
  activeUnitCloudNotes,
  activeUnitLeaveRequests = [],
  activeUnitAnnouncements = [],
  isLight,
  initialSection,
  embeddedInWorkspace = false,
  requestNewUnitNonce = 0,
  onConsumeNewUnitRequest,
  onSectionChange,
  onSelectActiveUnit,
  onUpdateSettings,
  onSaveNotes,
  onResetAll,
  onOpenRosterTable,
  onPreviewDocument,
  onResyncFromServer,
  onTriggerToast,
  onOpenPersonnelPanelPicker,
  onInspectPersonnelPanel,
  canPreviewAdminPanels = false,
  previewAdminOverride = null,
  readOnlyPreview = false,
  onSwitchToPersonnelMode,
  onOpenFirstLaunchScreen,
  onSwitchAssignment,
  appUpdate,
  onClose,
}) => {
  const [currentUser, setCurrentUser] = useState<User | null>(() => auth.currentUser);
  const [authError, setAuthError] = useState<string>('');
  const [localPreviewDoc, setLocalPreviewDoc] = useState<PreviewDocumentItem | null>(null);
  const [confirmDialog, setConfirmDialog] = useState<ConfirmDialogState | null>(null);
  const [confirmBusy, setConfirmBusy] = useState<boolean>(false);

  const openDocumentPreview = (doc: PreviewDocumentItem) => {
    if (onPreviewDocument) {
      onPreviewDocument(doc);
    } else {
      setLocalPreviewDoc(doc);
    }
  };

  // Role & Authorization state
  const [ownAdminDoc, setOwnAdminDoc] = useState<AuthorizedAdminDoc | null>(null);
  const [allAuthorizedAdmins, setAllAuthorizedAdmins] = useState<AuthorizedAdminDoc[]>([]);
  const [newAdminEmail, setNewAdminEmail] = useState<string>('');
  const [newAdminName, setNewAdminName] = useState<string>('');
  const [newAdminInstType, setNewAdminInstType] = useState<InstitutionType | 'ALL'>('ALL');
  const [newAdminUnitCode, setNewAdminUnitCode] = useState<string>('');
  const [newAdminRole, setNewAdminRole] = useState<AdminAuthorityRole>('BUREAU_ADMIN');
  const [newAdminGroupIdx, setNewAdminGroupIdx] = useState<number>(-1);
  const [savingNewAdmin, setSavingNewAdmin] = useState<boolean>(false);
  const [pendingStageFilter, setPendingStageFilter] = useState<
    'ALL' | 'PENDING_PARTNER' | 'PENDING_GS' | 'PENDING_BUREAU' | 'PENDING_DIRECTOR' | 'APPROVED'
  >('ALL');
  const [reviewingLeaveRequest, setReviewingLeaveRequest] = useState<UnitLeaveRequestDoc | null>(
    null
  );

  // Unified 7-category navigation & internal segmented tab state
  const initialRoute = resolveAdminRoute(initialSection);
  const [adminSection, setAdminSection] = useState<CanonicalAdminSection>(initialRoute.section);
  const [staffSubTab, setStaffSubTab] = useState<StaffSubTab>(
    initialRoute.staffTab || 'personnel'
  );
  const [shiftsSubTab, setShiftsSubTab] = useState<ShiftsSubTab>(
    initialRoute.shiftsTab || 'rules'
  );
  const [institutionSubView, setInstitutionSubView] = useState<InstitutionSubView>(
    initialRoute.instView || 'identity'
  );
  const [securitySubTab, setSecuritySubTab] = useState<SecuritySubTab>(
    initialRoute.securityTab || 'security'
  );
  const [identityCategoryTab, setIdentityCategoryTab] = useState<IdentityCategoryTab>(() => {
    const initialMeta = getInstitutionMeta(activeUnit?.institutionType || 'CAGRI_ALICI');
    return initialMeta.group === 'destek'
      ? 'destek'
      : initialMeta.group === 'custom'
      ? 'custom'
      : 'acil';
  });
  const [refSetupMode, setRefSetupMode] = useState<'manual' | 'ai'>('manual');
  const [showAdvancedShiftOptions, setShowAdvancedShiftOptions] = useState<boolean>(false);
  const [recordsSubView, setRecordsSubView] = useState<RecordsSubView>(() =>
    activeUnitLeaveRequests.some((r) => isLeaveRequestPendingStatus(r.status)) ? 'pending' : 'create'
  );
  const [recordTypeFilter, setRecordTypeFilter] = useState<string>('ALL');

  // Personnel Management search, filter & inline edit state
  const [personnelSearchQuery, setPersonnelSearchQuery] = useState<string>('');
  const [personnelGroupFilter, setPersonnelGroupFilter] = useState<number | 'ALL'>('ALL');
  const [editingMemberKey, setEditingMemberKey] = useState<string | null>(null);
  const [editingMemberDraft, setEditingMemberDraft] = useState<string>('');
  const [gsAssignModal, setGsAssignModal] = useState<{
    gIdx: number;
    mIdx: number;
    personName: string;
    email: string;
    alsoGrantAdminAuth: boolean;
    saving: boolean;
    error: string;
  } | null>(null);
  const [unitSupervisorName, setUnitSupervisorName] = useState<string>(
    activeUnit?.unitSupervisorName || ''
  );
  const [unitSupervisorModal, setUnitSupervisorModal] = useState<{
    mode: 'shift_member' | 'external';
    selectedMemberName: string;
    externalName: string;
    email: string;
    alsoGrantAdminAuth: boolean;
    saving: boolean;
    error: string;
  } | null>(null);
  const [clearingUnitSupervisor, setClearingUnitSupervisor] = useState<boolean>(false);

  const navigateToSection = (sec: AdminSection, subTab?: string) => {
    const route = resolveAdminRoute(sec, subTab);
    setAdminSection(route.section);
    if (route.staffTab) setStaffSubTab(route.staffTab);
    if (route.shiftsTab) setShiftsSubTab(route.shiftsTab);
    if (route.instView) setInstitutionSubView(route.instView);
    if (route.securityTab) setSecuritySubTab(route.securityTab);
    if (route.recordsTab) setRecordsSubView(route.recordsTab);
    onSectionChange?.(route.section);
  };

  useEffect(() => {
    if (initialSection) {
      const route = resolveAdminRoute(initialSection);
      setAdminSection(route.section);
      if (route.staffTab) setStaffSubTab(route.staffTab);
      if (route.shiftsTab) setShiftsSubTab(route.shiftsTab);
      if (route.instView) setInstitutionSubView(route.instView);
      if (route.securityTab) setSecuritySubTab(route.securityTab);
      if (route.recordsTab) setRecordsSubView(route.recordsTab);
    }
  }, [initialSection]);

  // Institution Directory Filter State
  const [filterType, setFilterType] = useState<InstitutionType | 'ALL'>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [recordSearchQuery, setRecordSearchQuery] = useState<string>('');

  // Admin Editor Form State
  const [editingUnitId, setEditingUnitId] = useState<string | null>(
    activeUnit?.id || allUnits[0]?.id || null
  );
  const [isCreatingNewDraft, setIsCreatingNewDraft] = useState<boolean>(false);
  const [resyncingServer, setResyncingServer] = useState<boolean>(false);
  const pendingGroupChangesRef = React.useRef<PersonnelGroupChangeItem[]>([]);
  const editingUnitDoc = useMemo(
    () =>
      allUnits.find((u) => u.id === editingUnitId) ||
      (activeUnit && (!editingUnitId || activeUnit.id === editingUnitId) ? activeUnit : null),
    [allUnits, editingUnitId, activeUnit]
  );

  // Auto-select an existing server unit if units finish loading and user did not click "Yeni Kurum"
  useEffect(() => {
    if (!isCreatingNewDraft && !editingUnitId && (activeUnit?.id || allUnits.length > 0)) {
      setEditingUnitId(activeUnit?.id || allUnits[0].id);
    }
  }, [isCreatingNewDraft, editingUnitId, allUnits, activeUnit?.id]);

  // Keep workspace editor synced when admin switches active unit
  useEffect(() => {
    if (!isCreatingNewDraft && activeUnit?.id && activeUnit.id !== editingUnitId) {
      setEditingUnitId(activeUnit.id);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeUnit?.id]);

  useEffect(() => {
    if (requestNewUnitNonce > 0) {
      handlePrepareNewUnit();
      onConsumeNewUnitRequest?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [requestNewUnitNonce]);

  const [unitName, setUnitName] = useState<string>(
    activeUnit?.name || 'Manisa 112 Çağrı Alıcı Birimi'
  );
  const [unitType, setUnitType] = useState<InstitutionType>(
    activeUnit?.institutionType || 'CAGRI_ALICI'
  );
  const [customCategoryDraft, setCustomCategoryDraft] = useState<string>('');
  const [unitCity, setUnitCity] = useState<string>(
    activeUnit?.city || settings.weatherCity || 'Manisa'
  );
  const [unitCode, setUnitCode] = useState<string>(activeUnit?.unitCode || 'MANISA-112-CKM');
  const [announcement, setAnnouncement] = useState<string>('');
  const [announcementTitle, setAnnouncementTitle] = useState<string>('');
  const [announcementScope, setAnnouncementScope] = useState<'all' | 'individual'>('all');
  const [announcementTargetPerson, setAnnouncementTargetPerson] = useState<string>('');
  const [announcementAttachmentName, setAnnouncementAttachmentName] = useState<string>('');
  const [announcementAttachmentType, setAnnouncementAttachmentType] = useState<string>('');
  const [announcementAttachmentDataUrl, setAnnouncementAttachmentDataUrl] = useState<string>('');
  const [publishingAnnouncement, setPublishingAnnouncement] = useState<boolean>(false);

  // Admin "Yeni Kayıt Ekle" live official leave & shift-swap paper printout state
  const adminDraftPaperRef = useRef<HTMLDivElement | null>(null);
  const [showAdminDraftPaperPreview, setShowAdminDraftPaperPreview] = useState<boolean>(true);
  const [adminPaperBusy, setAdminPaperBusy] = useState<'print' | 'png' | 'share' | 'html' | null>(
    null
  );

  // Shift configuration in Admin Form
  const [numGroups, setNumGroups] = useState<number>(
    activeUnit?.numGroups || settings.numGroups || 5
  );
  const [is24Hour, setIs24Hour] = useState<boolean>(
    activeUnit ? activeUnit.is24HourSystem : settings.is24HourSystem
  );
  const [dayStart, setDayStart] = useState<string>(
    activeUnit?.dayStart || settings.dayStart || '09:00'
  );
  const [dayEnd, setDayEnd] = useState<string>(activeUnit?.dayEnd || settings.dayEnd || '19:00');
  const [nightStart, setNightStart] = useState<string>(
    activeUnit?.nightStart || settings.nightStart || '19:00'
  );
  const [nightEnd, setNightEnd] = useState<string>(
    activeUnit?.nightEnd || settings.nightEnd || '09:00'
  );
  const [shift24Start, setShift24Start] = useState<string>(
    activeUnit?.shift24Start || settings.shift24Start || '08:00'
  );
  const [restHours, setRestHours] = useState<number>(
    activeUnit?.restHours || settings.restHours || 72
  );
  const [dayRestHours, setDayRestHours] = useState<number>(
    activeUnit?.dayRestHours ?? settings.dayRestHours ?? settings.restHours ?? 72
  );
  const [nightRestHours, setNightRestHours] = useState<number>(
    activeUnit?.nightRestHours ?? settings.nightRestHours ?? settings.restHours ?? 72
  );
  const [shiftTransition, setShiftTransition] = useState<'ALTERNATE' | 'SAME'>(
    activeUnit?.shiftTransition || (settings.shiftTransition === 'SAME' ? 'SAME' : 'ALTERNATE')
  );
  const [groupCycleMode, setGroupCycleMode] = useState<GroupCycleMode>(
    activeUnit?.groupCycleMode || settings.groupCycleMode || '112_CLASSIC'
  );
  const [groupNames, setGroupNames] = useState<string[]>(
    activeUnit?.groupNames ||
      (settings.groupNames && settings.groupNames.length > 0 ? settings.groupNames : null) ||
      Array.from({ length: activeUnit?.numGroups || settings.numGroups || 5 }, (_, i) => `${i + 1}. Grup`)
  );
  const [groupMembers, setGroupMembers] = useState<string[]>(
    activeUnit?.groupMembers ||
      (settings.groupMembers && settings.groupMembers.length > 0 ? settings.groupMembers : null) ||
      Array.from({ length: activeUnit?.numGroups || settings.numGroups || 5 }, () => '')
  );
  const [refDate, setRefDate] = useState<string>(
    activeUnit?.refDate || refHistory[0]?.refDate || toISODate(new Date())
  );
  const [refGroupIdx, setRefGroupIdx] = useState<number>(
    activeUnit?.refGroupIdx ?? refHistory[0]?.myGroupIdx ?? 0
  );
  const [refType, setRefType] = useState<'GUNDUZ' | 'AKSAM'>(
    activeUnit?.refType || refHistory[0]?.refType || 'GUNDUZ'
  );

  const isSecurityUnit = useMemo<boolean>(
    () =>
      unitType === 'GUVENLIK' ||
      groupCycleMode === 'SECURITY_NWH' ||
      /güvenlik|guvenlik|koruma/i.test(`${unitName || ''} ${unitCode || ''}`),
    [unitType, groupCycleMode, unitName, unitCode]
  );

  const isPersonBasedUnit = useMemo<boolean>(
    () =>
      isSecurityUnit ||
      isPersonBasedInstitutionUnit({
        institutionType: unitType,
        groupCycleMode,
        name: unitName,
        unitCode,
      }),
    [isSecurityUnit, unitType, groupCycleMode, unitName, unitCode]
  );

  useEffect(() => {
    if (isSecurityUnit && shiftsSubTab === 'reference') {
      setShiftsSubTab('rules');
    }
  }, [isSecurityUnit, shiftsSubTab]);

  // Bureau Record Form
  const [noteDate, setNoteDate] = useState<string>(() => toISODate(new Date()));
  const [noteEndDate, setNoteEndDate] = useState<string>('');
  const [noteType, setNoteType] = useState<RosterRecordType>('İzin / Rapor');
  const [adminLeaveSubType, setAdminLeaveSubType] = useState<
    'Yıllık İzin' | 'İdari İzin' | 'Ücretsiz İzin' | 'Raporlu' | 'Mazeret İzni'
  >('Yıllık İzin');
  const [noteGroupIdx, setNoteGroupIdx] = useState<number>(0);
  const [notePersonName, setNotePersonName] = useState<string>('');
  const [noteSwapWithPerson, setNoteSwapWithPerson] = useState<string>('');
  const [noteSwapTargetDate, setNoteSwapTargetDate] = useState<string>('');
  const [noteSwapShiftType, setNoteSwapShiftType] = useState<'GUNDUZ' | 'AKSAM'>('GUNDUZ');
  const [noteDesc, setNoteDesc] = useState<string>('');
  const [adminReportPhoto, setAdminReportPhoto] = useState<ReportPhotoAttachment | null>(null);

  const [savingUnit, setSavingUnit] = useState<boolean>(false);
  const [savingNote, setSavingNote] = useState<boolean>(false);

  // Personnel management helper states
  const [quickAddByGroup, setQuickAddByGroup] = useState<Record<number, string>>({});
  const [expandedBulkByGroup, setExpandedBulkByGroup] = useState<Record<number, boolean>>({});

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setCurrentUser(u);
    });
    return () => unsub();
  }, []);

  const realIsSuperAdmin = useMemo(
    () => Boolean(currentUser?.emailVerified) && isUserSuperAdmin(currentUser?.email),
    [currentUser?.email, currentUser?.emailVerified]
  );

  useEffect(() => {
    const unsub = subscribeToMyAdminDoc(currentUser?.email, (docData) => {
      setOwnAdminDoc(docData);
    });
    return () => unsub();
  }, [currentUser?.email]);

  const [activeAssignmentIdState, setActiveAssignmentIdState] = useState<string | null>(() =>
    getActiveAdminAssignmentId()
  );

  const isPreviewingAdmin = Boolean(realIsSuperAdmin && previewAdminOverride);
  const isReadOnlyPreviewMode = Boolean(readOnlyPreview || isPreviewingAdmin || isPreviewReadOnlyLocked());
  const isSuperAdmin = isPreviewingAdmin ? false : realIsSuperAdmin;
  const access = useAccessRequests(isSuperAdmin);
  const myAdminDoc = useMemo(() => isPreviewingAdmin ? previewAdminOverride!.adminDoc : activeAdminView(ownAdminDoc, activeAssignmentIdState),
    [isPreviewingAdmin, previewAdminOverride, ownAdminDoc, activeAssignmentIdState]);
  useEffect(() => {
    if (activeAssignmentIdState && ownAdminDoc?.assignments?.length && !ownAdminDoc.assignments.some(a=>a.id===activeAssignmentIdState)) {
      setActiveAssignmentIdState(null);
      setActiveAdminAssignmentId(null);
    }
  }, [ownAdminDoc,activeAssignmentIdState]);
  const effectiveAdminEmail = isPreviewingAdmin
    ? previewAdminOverride!.email
    : currentUser?.email;
  const effectiveAdminUid = isPreviewingAdmin ? null : currentUser?.uid;
  const effectiveActiveAssignmentId = isPreviewingAdmin
    ? previewAdminOverride!.adminDoc.assignments?.[0]?.id || null
    : activeAssignmentIdState;

  const handleAssignmentSwitch = (assignmentId: string) => {
    setActiveAdminAssignmentId(assignmentId);
    setActiveAssignmentIdState(assignmentId);
    onSwitchAssignment?.(assignmentId);
  };

  const uiContext = useMemo(
    () =>
      resolveAdminUiContext({
        isSuperAdmin,
        userEmail: effectiveAdminEmail,
        userUid: effectiveAdminUid,
        myAdminDoc,
        activeUnit: editingUnitDoc || activeUnit,
        allUnits,
        activeAssignmentId: effectiveActiveAssignmentId,
      }),
    [
      isSuperAdmin,
      effectiveAdminEmail,
      effectiveAdminUid,
      myAdminDoc,
      editingUnitDoc,
      activeUnit,
      allUnits,
      effectiveActiveAssignmentId,
    ]
  );

  // Enforce GROUP_ADMIN group isolation on personnel filter
  useEffect(() => {
    if (uiContext.lockedGroupIdx !== null) {
      setPersonnelGroupFilter(uiContext.lockedGroupIdx);
    }
  }, [uiContext.lockedGroupIdx]);

  const isAuthorizedAdmin = canAccessAdminPortal(isSuperAdmin, myAdminDoc, {
    activeAssignmentId: effectiveActiveAssignmentId,
    knownUnits: allUnits,
  });

  const pendingLeaveRequests = useMemo(
    () =>
      activeUnitLeaveRequests.filter(
        (r) =>
          isLeaveRequestPendingStatus(r.status) &&
          (uiContext.lockedGroupIdx === null || r.groupIdx === uiContext.lockedGroupIdx)
      ),
    [activeUnitLeaveRequests, uiContext.lockedGroupIdx]
  );

  const approvedFormRequests = useMemo(
    () =>
      activeUnitLeaveRequests.filter(
        (r) =>
          r.status === 'APPROVED' &&
          (r.type === 'İzin / Rapor' || r.type === 'Nöbet Değişimi') &&
          (uiContext.lockedGroupIdx === null || r.groupIdx === uiContext.lockedGroupIdx)
      ),
    [activeUnitLeaveRequests, uiContext.lockedGroupIdx]
  );

  const filteredWorkflowRequests = useMemo(() => {
    if (pendingStageFilter === 'APPROVED') return approvedFormRequests;
    if (pendingStageFilter === 'ALL') return pendingLeaveRequests;
    if (pendingStageFilter === 'PENDING_DIRECTOR') {
      return pendingLeaveRequests.filter(
        (r) => r.status === 'PENDING_DIRECTOR' || r.status === 'PENDING'
      );
    }
    return pendingLeaveRequests.filter((r) => r.status === pendingStageFilter);
  }, [pendingStageFilter, pendingLeaveRequests, approvedFormRequests]);

  const deletableRequests = isReadOnlyPreviewMode
    ? []
    : filteredWorkflowRequests.filter(
        (r) =>
          isLeaveRequestPendingStatus(r.status) &&
          canDeletePendingLeaveRequest(activeUnit, r, myAdminDoc, isSuperAdmin, {
            user: currentUser,
            activeAssignmentId: activeAssignmentIdState,
            knownUnits: allUnits,
          })
      );
  const deletableRequestIds = new Set(deletableRequests.map((r) => r.id));
  const todayForRequests = toISODate(new Date());
  const pastDeletableRequests = deletableRequests.filter((r) =>
    [r.startDate, r.endDate, r.swapTargetDate].every((d) => !d || d < todayForRequests)
  );

  const confirmDeleteRequests = (requests: typeof pendingLeaveRequests) => {
    const shown = requests.slice(0, 5).map(
      (r) => `${r.personName} · ${r.type} · ${trDateFormatter(r.startDate)}`
    );
    setConfirmDialog({
      title: requests.length === 1 ? 'Bekleyen Talebi Sil' : `${requests.length} Bekleyen Talebi Sil`,
      description:
        'Talep sunucudan kalıcı olarak silinir, onay bekleyenlere artık bildirim olarak düşmez. Personele ret bildirimi gitmez ve bu işlem geri alınamaz.',
      confirmLabel: requests.length === 1 ? 'Kalıcı Olarak Sil' : `${requests.length} Talebi Sil`,
      variant: 'danger',
      details: requests.length > 5 ? [...shown, `ve ${requests.length - 5} talep daha`] : shown,
      onConfirm: async () => {
        setConfirmBusy(true);
        let deleted = 0;
        let firstError: unknown = null;
        for (const r of requests) {
          try {
            await deletePendingLeaveRequestInCloud(r.unitId, r.id, {
              unit: activeUnit,
              myAdminDoc,
              activeAssignmentId: activeAssignmentIdState,
            });
            deleted += 1;
          } catch (err) {
            firstError ??= err;
          }
        }
        setConfirmBusy(false);
        setConfirmDialog(null);
        if (deleted > 0) {
          onTriggerToast('Bekleyen Talepler Silindi', `${deleted} talep kalıcı olarak silindi.`);
        }
        if (firstError) {
          const reason = formatFriendlyError(firstError, 'Talep silinemedi.');
          setAuthError(
            requests.length === 1 ? reason : `${requests.length - deleted} talep silinemedi: ${reason}`
          );
        }
      },
    });
  };

  const isTestAdmin = isTestAdminRole(isSuperAdmin, myAdminDoc);
  const canManageAdmins = canManageSubordinateAdmins(isSuperAdmin, myAdminDoc, {
    activeAssignmentId: effectiveActiveAssignmentId,
    knownUnits: allUnits,
  });

  useEffect(() => {
    if (isTestAdmin) {
      if (!TEST_ADMIN_ASSIGNABLE_ROLES.includes(newAdminRole)) {
        setNewAdminRole('UNIT_SUPERVISOR');
      }
      if (myAdminDoc?.institutionType && myAdminDoc.institutionType !== 'ALL') {
        setNewAdminInstType(myAdminDoc.institutionType);
      }
      if (myAdminDoc?.unitCode) {
        setNewAdminUnitCode(sanitizeUnitCode(myAdminDoc.unitCode));
      }
    }
  }, [isTestAdmin, myAdminDoc?.institutionType, myAdminDoc?.unitCode, newAdminRole]);

  useEffect(() => {
    setAllAuthorizedAdmins([]);
    if (!isPreviewingAdmin && (isSuperAdmin || (currentUser?.email && uiContext.effectivePermissions.includes('admin.view')))) {
      const unsub = subscribeToAllAuthorizedAdmins((list) => {
        setAllAuthorizedAdmins(list);
      }, {
        addedByEmail: isSuperAdmin ? undefined : currentUser?.email || undefined,
        onError: () => onTriggerToast('Yönetici listesi yüklenemedi', 'Bağlantıyı ve listeleme yetkinizi kontrol edin.'),
      });
      return () => unsub();
    }
    setAllAuthorizedAdmins([]);
    return undefined;
  }, [isPreviewingAdmin, isSuperAdmin, uiContext.effectivePermissions.includes('admin.view'), currentUser?.email, effectiveActiveAssignmentId]);

  // Sync editor fields when editingUnitDoc changes
  useEffect(() => {
    if (!editingUnitDoc) return;
    setUnitName(editingUnitDoc.name);
    setUnitType(editingUnitDoc.institutionType);
    const syncedMeta = getInstitutionMeta(editingUnitDoc.institutionType);
    setIdentityCategoryTab(
      syncedMeta.group === 'destek'
        ? 'destek'
        : syncedMeta.group === 'custom'
        ? 'custom'
        : 'acil'
    );
    setUnitCity(editingUnitDoc.city);
    setUnitCode(editingUnitDoc.unitCode);
    setAnnouncement('');
    setAnnouncementTitle('');
    setAnnouncementScope('all');
    setAnnouncementTargetPerson('');
    setAnnouncementAttachmentName('');
    setAnnouncementAttachmentType('');
    setAnnouncementAttachmentDataUrl('');
    setNumGroups(editingUnitDoc.numGroups);
    setIs24Hour(editingUnitDoc.is24HourSystem);
    setDayStart(editingUnitDoc.dayStart);
    setDayEnd(editingUnitDoc.dayEnd);
    setNightStart(editingUnitDoc.nightStart);
    setNightEnd(editingUnitDoc.nightEnd);
    setShift24Start(editingUnitDoc.shift24Start);
    setRestHours(editingUnitDoc.restHours);
    setDayRestHours(editingUnitDoc.dayRestHours);
    setNightRestHours(editingUnitDoc.nightRestHours);
    setShiftTransition(editingUnitDoc.shiftTransition);
    setGroupCycleMode(editingUnitDoc.groupCycleMode);
    setGroupNames(editingUnitDoc.groupNames);
    setGroupMembers(editingUnitDoc.groupMembers);
    setUnitSupervisorName(editingUnitDoc.unitSupervisorName || '');
    setRefDate(editingUnitDoc.refDate);
    setRefGroupIdx(editingUnitDoc.refGroupIdx);
    setRefType(editingUnitDoc.refType);
  }, [editingUnitDoc]);

  const customCategoriesInUse = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    const consider = (raw?: string) => {
      if (!raw) return;
      const cleaned = raw.trim();
      if (
        !cleaned ||
        cleaned === 'ALL' ||
        isBuiltInInstitutionType(cleaned) ||
        isRemovedExternalInstitutionType(cleaned)
      ) {
        return;
      }
      const key = cleaned.toLocaleLowerCase('tr-TR');
      if (seen.has(key)) return;
      seen.add(key);
      list.push(cleaned);
    };
    consider(unitType);
    allUnits.forEach((u) => consider(u.institutionType));
    allAuthorizedAdmins.forEach((adm) => consider(adm.institutionType));
    return list;
  }, [unitType, allUnits, allAuthorizedAdmins]);

  const allCategoryMetas = useMemo(() => {
    const customMetas = customCategoriesInUse.map((c) => getInstitutionMeta(c));
    return [...INSTITUTION_TYPES, ...customMetas];
  }, [customCategoriesInUse]);

  const acilCategoryMetas = useMemo(
    () =>
      INSTITUTION_TYPES.filter(
        (it) =>
          it.group === 'acil' &&
          canAdminCreateInstitutionCategory(it.id, myAdminDoc, isSuperAdmin)
      ),
    [myAdminDoc, isSuperAdmin]
  );

  const destekCategoryMetas = useMemo(
    () =>
      INSTITUTION_TYPES.filter(
        (it) =>
          it.group === 'destek' &&
          canAdminCreateInstitutionCategory(it.id, myAdminDoc, isSuperAdmin)
      ),
    [myAdminDoc, isSuperAdmin]
  );

  const canUseCustomCategories =
    isSuperAdmin ||
    !myAdminDoc ||
    sanitizeInstitutionType(myAdminDoc.institutionType, true) === 'ALL';

  const selectedCategoryMeta = useMemo(() => getInstitutionMeta(unitType), [unitType]);

  const applySelectedCategory = (nextRaw: InstitutionType) => {
    const nextClean = sanitizeInstitutionType(nextRaw);
    if (!canAdminCreateInstitutionCategory(nextClean, myAdminDoc, isSuperAdmin)) {
      onTriggerToast(
        'Yetki Kapsamı Dışında',
        'Yalnızca sorumlu olduğunuz 112 AÇM birim kategorisi seçilebilir.'
      );
      return;
    }
    setUnitType(nextClean);
    const meta = getInstitutionMeta(nextClean);
    setIdentityCategoryTab(
      meta.group === 'destek' ? 'destek' : meta.group === 'custom' ? 'custom' : 'acil'
    );
    if (!editingUnitId) {
      setUnitName(`${unitCity} ${meta.defaultUnitName}`);
      const lockedCode = !isSuperAdmin ? sanitizeUnitCode(myAdminDoc?.unitCode || '') : '';
      setUnitCode(lockedCode || sanitizeUnitCode(`${unitCity}-${meta.shortLabel}-112`));
      const hasAnyEnteredPersonnel = groupMembers.some((m) => m.trim().length > 0);
      if (nextClean === 'GUVENLIK') {
        setIs24Hour(false);
        setDayStart('09:00');
        setDayEnd('18:00');
        setNightStart('18:00');
        setNightEnd('09:00');
        setGroupCycleMode('SECURITY_NWH');
        if (!hasAnyEnteredPersonnel) {
          setNumGroups(4);
          setGroupNames(['1. Grup', '2. Grup', '3. Grup', '4. Grup']);
          setGroupMembers(['', '', '', '']);
          setRefGroupIdx(0);
        }
        if (!isWeekendOrOfficialHoliday(refDate)) {
          setRefType('AKSAM');
        }
      } else if (nextClean === 'TEKNIK') {
        setIs24Hour(false);
        setDayStart('09:00');
        setDayEnd('19:00');
        setNightStart('19:00');
        setNightEnd('09:00');
        setShift24Start('08:30');
        setRestHours(48);
        setDayRestHours(48);
        setNightRestHours(48);
        setShiftTransition('ALTERNATE');
        setGroupCycleMode('TECHNICAL_5_2');
        if (!hasAnyEnteredPersonnel) {
          setNumGroups(5);
          setGroupNames(['1. Grup', '2. Grup', '3. Grup', '4. Grup', '5. Grup']);
          setGroupMembers(['', '', '', '', '']);
          setRefGroupIdx(0);
        } else if (refGroupIdx >= 5) {
          setRefGroupIdx(0);
        }
        setRefType('GUNDUZ');
      } else if (groupCycleMode === 'SECURITY_NWH' || groupCycleMode === 'TECHNICAL_5_2') {
        setIs24Hour(false);
        setDayStart('09:00');
        setDayEnd('19:00');
        setNightStart('19:00');
        setNightEnd('09:00');
        setRestHours(72);
        setDayRestHours(72);
        setNightRestHours(72);
        setShiftTransition('ALTERNATE');
        setGroupCycleMode('112_CLASSIC');
        if (!hasAnyEnteredPersonnel) {
          setNumGroups(5);
          setGroupNames(['1. Grup', '2. Grup', '3. Grup', '4. Grup', '5. Grup']);
          setGroupMembers(['', '', '', '', '']);
          setRefGroupIdx(0);
        }
        setRefType('GUNDUZ');
      }
    } else if (nextClean !== 'GUVENLIK' && groupCycleMode === 'SECURITY_NWH') {
      setGroupCycleMode('112_CLASSIC');
    } else if (nextClean !== 'TEKNIK' && groupCycleMode === 'TECHNICAL_5_2') {
      setGroupCycleMode('112_CLASSIC');
    }
  };

  const handleApplyCustomCategory = () => {
    const trimmed = customCategoryDraft.replace(/\s+/g, ' ').trim();
    if (trimmed.length < 2) return;
    applySelectedCategory(trimmed);
    setCustomCategoryDraft('');
  };

  const handleAutoSuggestIdentity = () => {
    const meta = getInstitutionMeta(unitType);
    setUnitName(`${unitCity} ${meta.defaultUnitName}`);
    setUnitCode(sanitizeUnitCode(`${unitCity}-${meta.shortLabel}-112`));
  };

  const filteredUnits = useMemo(() => {
    const q = searchQuery.trim().toLocaleLowerCase('tr-TR');
    return allUnits.filter((u) => {
      if (filterType !== 'ALL' && u.institutionType !== filterType) return false;
      if (!q) return true;
      const meta = getInstitutionMeta(u.institutionType);
      return (
        u.name.toLocaleLowerCase('tr-TR').includes(q) ||
        u.city.toLocaleLowerCase('tr-TR').includes(q) ||
        u.unitCode.toLocaleLowerCase('tr-TR').includes(q) ||
        meta.label.toLocaleLowerCase('tr-TR').includes(q)
      );
    });
  }, [allUnits, filterType, searchQuery]);

  const groupedCloudNotes = useMemo(
    () => groupConsecutiveRecords(activeUnitCloudNotes),
    [activeUnitCloudNotes]
  );

  const filteredCloudNotes = useMemo(() => {
    const q = recordSearchQuery.trim().toLocaleLowerCase('tr-TR');
    return groupedCloudNotes.filter((grp) => {
      if (recordTypeFilter !== 'ALL' && grp.type !== recordTypeFilter) {
        return false;
      }
      if (!q) return true;
      return (
        grp.personName.toLocaleLowerCase('tr-TR').includes(q) ||
        grp.type.toLocaleLowerCase('tr-TR').includes(q) ||
        (grp.desc || '').toLocaleLowerCase('tr-TR').includes(q) ||
        trDateFormatter(grp.startDate).includes(q) ||
        trDateFormatter(grp.endDate).includes(q)
      );
    });
  }, [groupedCloudNotes, recordSearchQuery, recordTypeFilter]);

  const allPersonnelByGroup = useMemo(() => {
    return Array.from({ length: numGroups }, (_, gIdx) => {
      return resolveSlotPersonnelList(groupNames[gIdx], groupMembers[gIdx]);
    });
  }, [groupNames, groupMembers, numGroups]);

  const totalPersonnelCount = useMemo(
    () => allPersonnelByGroup.reduce((sum, list) => sum + list.length, 0),
    [allPersonnelByGroup]
  );

  const flatPersonnelList = useMemo(() => {
    const list: Array<{ name: string; groupIdx: number; groupName: string }> = [];
    allPersonnelByGroup.forEach((members, gIdx) => {
      const gName = groupNames[gIdx] || `${gIdx + 1}. Grup`;
      members.forEach((m) => {
        list.push({ name: m, groupIdx: gIdx, groupName: gName });
      });
    });
    return list;
  }, [allPersonnelByGroup, groupNames]);

  const handleChangeGroupCount = (nextCount: number) => {
    if (!uiContext.canManageGroupsStructure) {
      onTriggerToast(
        'Yetki Kısıtı',
        'Nöbet grubu ekleme veya azaltma yetkiniz bulunmuyor (yalnızca kendi grubunuzu yönetebilirsiniz).'
      );
      return;
    }
    const clamped = Math.max(2, Math.min(10, nextCount));
    if (editingUnitDoc && clamped < numGroups) {
      const validation = validateUnitGroupOperation({
        unit: editingUnitDoc,
        action: 'delete',
        targetGroupIdx: numGroups - 1,
        newNumGroups: clamped,
        adminDoc: myAdminDoc,
        isSuperAdmin,
        activeAssignmentId: activeAssignmentIdState,
        knownUnits: allUnits,
      });
      if (!validation.allowed) {
        onTriggerToast('Grup Silme Engellendi', validation.reason || 'Bu grup silinemez.');
        return;
      }
    }
    setNumGroups(clamped);
    setGroupNames((prev) => {
      const copy = [...prev];
      while (copy.length < clamped) copy.push(`${copy.length + 1}. Grup`);
      return copy;
    });
    setGroupMembers((prev) => {
      const copy = [...prev];
      while (copy.length < clamped) copy.push('');
      return copy;
    });
    if (refGroupIdx >= clamped) {
      setRefGroupIdx(clamped - 1);
    }
  };

  const updateGroupMemberArray = (gIdx: number, nextList: string[]) => {
    const formatted = nextList.map((s) => formatTitleCaseTR(s)).filter(Boolean);
    setGroupMembers((prev) => {
      const copy = [...prev];
      while (copy.length <= gIdx) copy.push('');
      copy[gIdx] = formatted.join(', ');
      return copy;
    });
    setGroupNames((prev) => {
      const currentLabel = (prev[gIdx] || '').trim();
      if (!isGenericGroupLabel(currentLabel)) {
        const copy = [...prev];
        while (copy.length <= gIdx) copy.push(`${copy.length + 1}. Grup`);
        copy[gIdx] = formatted.length === 1 ? formatted[0] : `${gIdx + 1}. Grup`;
        return copy;
      }
      return prev;
    });
  };

  const handleQuickAddMembersToGroup = (gIdx: number, rawInput?: string) => {
    const text = (rawInput !== undefined ? rawInput : quickAddByGroup[gIdx] || '').trim();
    if (!text) return;
    const incoming = text
      .split(/[,;\n]+/)
      .map((s) => formatTitleCaseTR(s))
      .filter(Boolean);
    if (incoming.length === 0) return;
    const currentList = allPersonnelByGroup[gIdx] || [];
    updateGroupMemberArray(gIdx, [...currentList, ...incoming]);
    setQuickAddByGroup((prev) => ({ ...prev, [gIdx]: '' }));
  };

  const handleMoveMemberOrder = (gIdx: number, memberIdx: number, direction: -1 | 1) => {
    const currentList = [...(allPersonnelByGroup[gIdx] || [])];
    const targetIdx = memberIdx + direction;
    if (targetIdx < 0 || targetIdx >= currentList.length) return;
    const temp = currentList[memberIdx];
    currentList[memberIdx] = currentList[targetIdx];
    currentList[targetIdx] = temp;
    updateGroupMemberArray(gIdx, currentList);
  };

  const findLinkedGroupSupervisorAdmin = (
    gIdx: number,
    personName: string
  ): AuthorizedAdminDoc | null => {
    const targetUnit = editingUnitDoc || activeUnit;
    const targetCode = sanitizeUnitCode(targetUnit?.unitCode || unitCode || '');
    const exactMatch = allAuthorizedAdmins.find((a) => {
      const isGs =
        a.adminRole === 'GROUP_SUPERVISOR' ||
        a.hierarchyTier === 'GROUP_ADMIN' ||
        Boolean(
          a.assignments?.some(
            (asg) => asg.tier === 'GROUP_ADMIN' || asg.adminRole === 'GROUP_SUPERVISOR'
          )
        );
      if (!isGs) return false;
      const unitMatches =
        !targetCode ||
        sanitizeUnitCode(a.unitCode || '') === targetCode ||
        Boolean(
          a.assignments?.some(
            (asg) =>
              (targetUnit?.id && asg.unitId === targetUnit.id) ||
              sanitizeUnitCode(asg.unitCode || '') === targetCode
          )
        );
      if (!unitMatches) return false;
      const groupMatches =
        a.assignedGroupIdx === gIdx ||
        Boolean(a.assignments?.some((asg) => asg.groupIdx === gIdx));
      return groupMatches && isSamePersonNameTR(a.name || '', personName);
    });
    if (exactMatch) return exactMatch;
    return allAuthorizedAdmins.find((a) => isSamePersonNameTR(a.name || '', personName)) || null;
  };

  const handleOpenAssignGroupSupervisor = (gIdx: number, mIdx: number, personName: string) => {
    const existingAdmin = findLinkedGroupSupervisorAdmin(gIdx, personName);
    setGsAssignModal({
      gIdx,
      mIdx,
      personName,
      email: existingAdmin?.email || '',
      alsoGrantAdminAuth: Boolean(canManageAdmins && (mIdx === 0 || existingAdmin?.email)),
      saving: false,
      error: '',
    });
  };

  const handleConfirmAssignGroupSupervisor = async () => {
    if (!gsAssignModal) return;
    const { gIdx, mIdx, personName, email, alsoGrantAdminAuth } = gsAssignModal;
    const cleanEmail = email.trim().toLowerCase();
    const shouldGrantAuth = Boolean(alsoGrantAdminAuth && canManageAdmins && cleanEmail);

    if (alsoGrantAdminAuth && canManageAdmins && cleanEmail) {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        setGsAssignModal((prev) =>
          prev
            ? {
                ...prev,
                error: 'Lütfen geçerli bir Google e-posta adresi girin (ör. ad.soyad@gmail.com).',
              }
            : null
        );
        return;
      }
    } else if (alsoGrantAdminAuth && canManageAdmins && !cleanEmail && mIdx === 0) {
      setGsAssignModal((prev) =>
        prev
          ? {
              ...prev,
              error: 'GS onay yetkisi tanımlamak için Google e-posta adresi girin.',
            }
          : null
      );
      return;
    }

    setGsAssignModal((prev) => (prev ? { ...prev, saving: true, error: '' } : null));

    try {
      const targetUnit = editingUnitDoc || activeUnit;
      if (shouldGrantAuth && (!targetUnit || isCreatingNewDraft || !canEditSelectedUnit)) {
        throw new Error('Yetki vermeden önce kurumu kaydedin ve düzenleme iznini kontrol edin.');
      }
      const grant = shouldGrantAuth && targetUnit ? {
        email: cleanEmail, name: personName,
        institutionType: targetUnit.institutionType, unitCode: targetUnit.unitCode,
        unitId: targetUnit.id, city: targetUnit.city,
        adminRole: 'GROUP_SUPERVISOR', hierarchyTier: 'GROUP_ADMIN', assignedGroupIdx: gIdx,
      } as const : undefined;

      const groupLabel = groupNames[gIdx] || `${gIdx + 1}. Grup`;

      // 1) Promote person to index 0 (1. Sıra — Grup Sorumlusu) in the group's personnel list
      if (mIdx > 0) {
        const currentList = [...(allPersonnelByGroup[gIdx] || [])];
        if (mIdx < currentList.length) {
          const [picked] = currentList.splice(mIdx, 1);
          if (picked) {
            const reorderedList = [picked, ...currentList];
            const totalLen = Math.max(gIdx + 1, numGroups);
            const nextGroupMembers = Array.from({ length: totalLen }, (_, g) =>
              g === gIdx ? reorderedList.join(', ') : (allPersonnelByGroup[g] || []).join(', ')
            );
            const nextGroupNames = Array.from({ length: totalLen }, (_, g) => {
              const currentName = (groupNames[g] || `${g + 1}. Grup`).trim() || `${g + 1}. Grup`;
              const slotList = g === gIdx ? reorderedList : allPersonnelByGroup[g] || [];
              if (!isGenericGroupLabel(currentName)) {
                return slotList.length === 1 ? slotList[0] : `${g + 1}. Grup`;
              }
              return currentName;
            });



            if (targetUnit && !isCreatingNewDraft && canEditSelectedUnit) {
              await updateUnitRosterStructureInCloud({
                unit: targetUnit, grant, callerAdminDoc: myAdminDoc, activeAssignmentId: effectiveActiveAssignmentId,
                groupNames: nextGroupNames,
                groupMembers: nextGroupMembers,
              });
            }
            setGroupMembers(nextGroupMembers);
            setGroupNames(nextGroupNames);
          }
        }
      }

      if (mIdx === 0 && grant) await addAuthorizedAdminToCloud(grant, myAdminDoc, { activeAssignmentId: effectiveActiveAssignmentId });


      if (mIdx > 0 && shouldGrantAuth) {
        onTriggerToast(
          'Grup Sorumlusu Atandı',
          `${personName}, ${groupLabel} Grup Sorumlusu (1. sıra) olarak atandı ve ${cleanEmail} hesabına GS onay yetkisi tanımlandı.`
        );
      } else if (mIdx > 0) {
        onTriggerToast(
          'Grup Sorumlusu Atandı',
          `${personName}, ${groupLabel} Grup Sorumlusu olarak 1. sıraya atandı.`
        );
      } else if (shouldGrantAuth) {
        onTriggerToast(
          'Grup Sorumlusu Yetkisi Tanımlandı',
          `${personName} (${groupLabel}) için ${cleanEmail} hesabına GS onay yetkisi kaydedildi.`
        );
      }

      setGsAssignModal(null);
    } catch (err) {
      setGsAssignModal((prev) =>
        prev
          ? {
              ...prev,
              saving: false,
              error: formatFriendlyError(err, 'Grup sorumlusu atanırken bir hata oluştu.'),
            }
          : null
      );
    }
  };

  const handleOpenUnitSupervisorModal = (prefillPersonName?: string) => {
    const shiftNames = flatPersonnelList.map((p) => p.name);
    const currentSup = (prefillPersonName ?? unitSupervisorName ?? '').trim();
    const matchedShift = currentSup
      ? shiftNames.find((n) => isSamePersonNameTR(n, currentSup)) || ''
      : '';
    const defaultMode: 'shift_member' | 'external' = prefillPersonName
      ? matchedShift
        ? 'shift_member'
        : 'external'
      : currentSup
      ? matchedShift
        ? 'shift_member'
        : 'external'
      : shiftNames.length > 0
      ? 'shift_member'
      : 'external';
    const existingAdmin = currentSup
      ? allAuthorizedAdmins.find((a) => isSamePersonNameTR(a.name || '', currentSup)) || null
      : null;

    setUnitSupervisorModal({
      mode: defaultMode,
      selectedMemberName: matchedShift || shiftNames[0] || '',
      externalName: defaultMode === 'external' ? currentSup : '',
      email: existingAdmin?.email || '',
      alsoGrantAdminAuth: Boolean(canManageAdmins && existingAdmin?.email),
      saving: false,
      error: '',
    });
  };

  const handleConfirmUnitSupervisor = async () => {
    if (!unitSupervisorModal) return;
    const rawName =
      unitSupervisorModal.mode === 'shift_member'
        ? unitSupervisorModal.selectedMemberName.trim()
        : unitSupervisorModal.externalName.trim();
    if (!rawName) {
      setUnitSupervisorModal((prev) =>
        prev
          ? {
              ...prev,
              error:
                prev.mode === 'shift_member'
                  ? 'Lütfen vardiyalı personellerden bir kişi seçin.'
                  : 'Lütfen Birim Sorumlusu olarak atanacak personelin adını soyadını yazın.',
            }
          : null
      );
      return;
    }

    const formattedName = formatTitleCaseTR(rawName);
    const cleanEmail = unitSupervisorModal.email.trim().toLowerCase();
    const shouldGrantAuth = Boolean(
      unitSupervisorModal.alsoGrantAdminAuth && canManageAdmins && cleanEmail
    );

    if (unitSupervisorModal.alsoGrantAdminAuth && canManageAdmins && cleanEmail) {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        setUnitSupervisorModal((prev) =>
          prev
            ? {
                ...prev,
                error: 'Lütfen geçerli bir Google e-posta adresi girin (ör. ad.soyad@gmail.com).',
              }
            : null
        );
        return;
      }
    }

    setUnitSupervisorModal((prev) => (prev ? { ...prev, saving: true, error: '' } : null));

    try {
      const targetUnit = editingUnitDoc || activeUnit;
      if (shouldGrantAuth && (!targetUnit || isCreatingNewDraft || !canEditSelectedUnit)) {
        throw new Error('Yetki vermeden önce kurumu kaydedin ve düzenleme iznini kontrol edin.');
      }
      const grant = shouldGrantAuth && targetUnit ? {
        email: cleanEmail, name: formattedName,
        institutionType: targetUnit.institutionType, unitCode: targetUnit.unitCode,
        unitId: targetUnit.id, city: targetUnit.city,
        adminRole: 'UNIT_SUPERVISOR', hierarchyTier: 'INSTITUTION_ADMIN', assignedGroupIdx: -1,
      } as const : undefined;



      if (targetUnit && !isCreatingNewDraft && canEditSelectedUnit) {
        await updateUnitSupervisorInCloud({
          unit: targetUnit, grant, callerAdminDoc: myAdminDoc, activeAssignmentId: effectiveActiveAssignmentId,
          unitSupervisorName: formattedName,
        });
      }



      setUnitSupervisorName(formattedName);
      const modeDesc =
        unitSupervisorModal.mode === 'external' ? 'vardiya dışı Birim Sorumlusu' : 'Birim Sorumlusu';
      onTriggerToast(
        'Birim Sorumlusu Atandı',
        shouldGrantAuth
          ? `${formattedName} ${modeDesc} olarak kaydedildi ve ${cleanEmail} hesabına onay yetkisi tanımlandı.`
          : `${formattedName} bu birimin tek ${modeDesc} olarak kaydedildi.`
      );
      setUnitSupervisorModal(null);
    } catch (err) {
      setUnitSupervisorModal((prev) =>
        prev
          ? {
              ...prev,
              saving: false,
              error: formatFriendlyError(err, 'Birim sorumlusu kaydedilirken bir hata oluştu.'),
            }
          : null
      );
    }
  };

  const handleClearUnitSupervisor = async () => {
    const targetUnit = editingUnitDoc || activeUnit;
    setClearingUnitSupervisor(true);
    try {
      setUnitSupervisorName('');
      if (targetUnit && !isCreatingNewDraft && canEditSelectedUnit) {
        await updateUnitSupervisorInCloud({
          unit: targetUnit,
          unitSupervisorName: '',
        });
      }
      onTriggerToast(
        'Birim Sorumlusu Kaldırıldı',
        'Bu birimdeki Birim Sorumlusu ataması temizlendi.'
      );
    } catch (err) {
      setAuthError(formatFriendlyError(err, 'Birim sorumlusu kaldırılırken hata oluştu.'));
    } finally {
      setClearingUnitSupervisor(false);
    }
  };

  const handleTransferMemberGroup = (fromGIdx: number, memberIdx: number, toGIdx: number) => {
    if (fromGIdx === toGIdx) return;
    const sourceList = [...(allPersonnelByGroup[fromGIdx] || [])];
    const [person] = sourceList.splice(memberIdx, 1);
    if (!person) return;
    const destList = [...(allPersonnelByGroup[toGIdx] || []), person];
    const totalLen = Math.max(fromGIdx + 1, toGIdx + 1, numGroups);
    const nextGroupMembers = Array.from({ length: totalLen }, (_, g) => {
      if (g === fromGIdx) return sourceList.join(', ');
      if (g === toGIdx) return destList.join(', ');
      return (allPersonnelByGroup[g] || []).join(', ');
    });
    const nextGroupNames = Array.from({ length: totalLen }, (_, g) => {
      const currentName = (groupNames[g] || `${g + 1}. Grup`).trim() || `${g + 1}. Grup`;
      const slotList =
        g === fromGIdx ? sourceList : g === toGIdx ? destList : allPersonnelByGroup[g] || [];
      if (!isGenericGroupLabel(currentName)) {
        return slotList.length === 1 ? slotList[0] : `${g + 1}. Grup`;
      }
      return currentName;
    });

    setGroupMembers(nextGroupMembers);
    setGroupNames(nextGroupNames);

    const fromGroupLabel = groupNames[fromGIdx] || `${fromGIdx + 1}. Grup`;
    const toGroupLabel = groupNames[toGIdx] || `${toGIdx + 1}. Grup`;
    const changeItem: PersonnelGroupChangeItem = {
      personName: person,
      fromGroupIdx: fromGIdx,
      fromGroupName: fromGroupLabel,
      toGroupIdx: toGIdx,
      toGroupName: toGroupLabel,
    };
    pendingGroupChangesRef.current = [
      ...pendingGroupChangesRef.current.filter(
        (c) => !isSamePersonNameTR(c.personName, person)
      ),
      changeItem,
    ];

    const targetUnit = editingUnitDoc || activeUnit;
    if (targetUnit && !isCreatingNewDraft && canEditSelectedUnit) {
      void updateUnitRosterStructureInCloud({
        unit: targetUnit,
        groupNames: nextGroupNames,
        groupMembers: nextGroupMembers,
        explicitGroupChanges: [changeItem],
      })
        .then(() => {
          pendingGroupChangesRef.current = pendingGroupChangesRef.current.filter(
            (c) => !isSamePersonNameTR(c.personName, person)
          );
          onTriggerToast(
            'Personel Grubu Değiştirildi & Bildirim İletildi',
            `${person} personeli ${fromGroupLabel} → ${toGroupLabel} grubuna taşındı. İşlenmiş izinleri korundu ve bildirim kutusuna bildirim gönderildi.`
          );
        })
        .catch(() => {
          // Will still be saved when user clicks Kaydet
        });
    } else {
      onTriggerToast(
        'Personel Grubu Değiştirildi',
        `${person} personeli ${fromGroupLabel} → ${toGroupLabel} grubuna taşındı.`
      );
    }
  };

  const handleRemoveMemberFromGroup = (gIdx: number, memberIdx: number) => {
    const currentList = [...(allPersonnelByGroup[gIdx] || [])];
    currentList.splice(memberIdx, 1);
    updateGroupMemberArray(gIdx, currentList);
  };

  const handleRenameMemberInGroup = (gIdx: number, memberIdx: number, rawName: string) => {
    const cleaned = formatTitleCaseTR(rawName);
    if (!cleaned) return;
    const currentList = [...(allPersonnelByGroup[gIdx] || [])];
    if (memberIdx < 0 || memberIdx >= currentList.length) return;
    currentList[memberIdx] = cleaned;
    updateGroupMemberArray(gIdx, currentList);
    setEditingMemberKey(null);
    setEditingMemberDraft('');
  };

  const handleSwapGroupPair = (idxA: number, idxB: number) => {
    if (idxA === idxB || idxA < 0 || idxB < 0 || idxA >= numGroups || idxB >= numGroups) return;
    setGroupNames((prev) => {
      const copy = Array.from({ length: numGroups }, (_, i) => prev[i] || `${i + 1}. Grup`);
      const tmp = copy[idxA];
      copy[idxA] = copy[idxB];
      copy[idxB] = tmp;
      return copy;
    });
    setGroupMembers((prev) => {
      const copy = Array.from({ length: numGroups }, (_, i) => prev[i] || '');
      const tmp = copy[idxA];
      copy[idxA] = copy[idxB];
      copy[idxB] = tmp;
      return copy;
    });
    setRefGroupIdx((prev) => {
      if (prev === idxA) return idxB;
      if (prev === idxB) return idxA;
      return prev;
    });
  };

  const handleMoveGroupOrder = (gIdx: number, direction: -1 | 1) => {
    handleSwapGroupPair(gIdx, gIdx + direction);
  };

  const handleRemoveSpecificGroup = (gIdx: number) => {
    if (numGroups <= 2) return;
    if (!uiContext.canManageGroupsStructure) {
      onTriggerToast(
        'Yetki Kısıtı',
        'Grup Sorumlusu nöbet grubu silemez; yalnızca kendi grubunun personel listesini düzenleyebilir.'
      );
      return;
    }
    const membersInTarget = allPersonnelByGroup[gIdx] || [];
    if (membersInTarget.length > 0) {
      onTriggerToast(
        'Personel Koruması Aktif',
        `${groupNames[gIdx] || `${gIdx + 1}. Grup`} içinde ${membersInTarget.length} kayıtlı personel bulunuyor. Personel verilerini korumak için önce bu personelleri başka bir gruba aktarın.`
      );
      return;
    }
    if (editingUnitDoc) {
      const validation = validateUnitGroupOperation({
        unit: editingUnitDoc,
        action: 'delete',
        targetGroupIdx: gIdx,
        newNumGroups: numGroups - 1,
        adminDoc: myAdminDoc,
        isSuperAdmin,
        activeAssignmentId: activeAssignmentIdState,
        knownUnits: allUnits,
      });
      if (!validation.allowed) {
        onTriggerToast('Grup Silinemedi', validation.reason || 'Bu grup silinemez.');
        return;
      }
    }
    const nextCount = numGroups - 1;
    setGroupNames((prev) => {
      const copy = Array.from({ length: numGroups }, (_, i) => prev[i] || `${i + 1}. Grup`);
      copy.splice(gIdx, 1);
      return copy;
    });
    setGroupMembers((prev) => {
      const copy = Array.from({ length: numGroups }, (_, i) => prev[i] || '');
      copy.splice(gIdx, 1);
      return copy;
    });
    setNumGroups(nextCount);
    setRefGroupIdx((prev) => {
      if (prev === gIdx) return Math.min(gIdx, nextCount - 1);
      if (prev > gIdx) return prev - 1;
      return prev;
    });
    if (personnelGroupFilter !== 'ALL' && personnelGroupFilter >= nextCount) {
      setPersonnelGroupFilter('ALL');
    }
  };

  const effectiveDraftCycleMode = useMemo<GroupCycleMode>(() => {
    if (unitType === 'GUVENLIK' || groupCycleMode === 'SECURITY_NWH') return 'SECURITY_NWH';
    if (unitType === 'TEKNIK' || groupCycleMode === 'TECHNICAL_5_2') return 'TECHNICAL_5_2';
    return groupCycleMode || '112_CLASSIC';
  }, [unitType, groupCycleMode]);

  // Draft settings object for live 7-day shift & reference verification preview
  const draftPreviewSettings = useMemo<AppSettings>(
    () => ({
      ...settings,
      numGroups,
      is24HourSystem: is24Hour,
      dayStart,
      dayEnd,
      nightStart,
      nightEnd,
      shift24Start,
      restHours,
      dayRestHours,
      nightRestHours,
      shiftTransition,
      groupCycleMode: effectiveDraftCycleMode,
      groupNames: Array.from({ length: numGroups }, (_, i) => groupNames[i] || `${i + 1}. Grup`),
      groupMembers: Array.from({ length: numGroups }, (_, i) => groupMembers[i] || ''),
    }),
    [
      settings,
      numGroups,
      is24Hour,
      dayStart,
      dayEnd,
      nightStart,
      nightEnd,
      shift24Start,
      restHours,
      dayRestHours,
      nightRestHours,
      shiftTransition,
      effectiveDraftCycleMode,
      groupNames,
      groupMembers,
    ]
  );

  const shiftDurationInfo = useMemo(() => {
    const [dayHours, nightHours] = getShiftDurations(draftPreviewSettings);
    return { dayHours, nightHours };
  }, [draftPreviewSettings]);

  // Compute each person's monthly working hours (and shift count) for the active/current month
  const monthlyPersonnelHoursMap = useMemo(() => {
    const now = new Date();
    let targetY = now.getFullYear();
    let targetM = now.getMonth() + 1;
    if (refDate) {
      const [ry, rm] = refDate.split('-').map(Number);
      if (ry && rm && (ry !== targetY || rm !== targetM)) {
        targetY = ry;
        targetM = rm;
      }
    }
    const daysInMonth = new Date(targetY, targetM, 0).getDate();
    const { dayHours, nightHours } = shiftDurationInfo;
    const tempRef: RefRecord[] = [
      {
        validFrom: '1970-01-01',
        myGroupIdx: Math.max(0, Math.min(numGroups - 1, refGroupIdx)),
        refDate: refDate || toISODate(now),
        refType,
      },
    ];
    const allNotes = notes || [];

    // 1. Precompute base daily shifts per group
    const groupDailyCodes: Array<Array<'S' | 'A' | '24' | ''>> = Array.from(
      { length: numGroups },
      () => []
    );
    for (let d = 1; d <= daysInMonth; d++) {
      const iso = `${targetY}-${String(targetM).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      if (groupCycleMode === 'SECURITY_NWH') {
        const plan = resolveSecurityDaySchedule(iso, tempRef[0], draftPreviewSettings, allNotes);
        for (let g = 0; g < numGroups; g++) {
          if (plan.shift24GroupIdx === g) groupDailyCodes[g].push('24');
          else if (plan.dayGroupIdx === g) groupDailyCodes[g].push('S');
          else if (plan.nightGroupIdx === g) groupDailyCodes[g].push('A');
          else groupDailyCodes[g].push('');
        }
      } else if (groupCycleMode === 'TECHNICAL_5_2') {
        const plan = resolveTechnicalDaySchedule(iso, tempRef[0], draftPreviewSettings, allNotes);
        for (let g = 0; g < numGroups; g++) {
          if (plan.dayGroupIdx === g) groupDailyCodes[g].push('S');
          else if (plan.nightGroupIdx === g) groupDailyCodes[g].push('A');
          else if (plan.weekdayActiveGroupIdxs.includes(g)) groupDailyCodes[g].push('S');
          else groupDailyCodes[g].push('');
        }
      } else {
        for (let g = 0; g < numGroups; g++) {
          const res = querySingleDayForGroup(iso, g, draftPreviewSettings, tempRef, []);
          if (draftPreviewSettings.is24HourSystem) {
            groupDailyCodes[g].push(res.dayShift || res.nightShift ? '24' : '');
          } else if (res.dayShift) {
            groupDailyCodes[g].push('S');
          } else if (res.nightShift) {
            groupDailyCodes[g].push('A');
          } else {
            groupDailyCodes[g].push('');
          }
        }
      }
    }

    // 2. Compute per-person totals accounting for individual leave/swap/extra notes
    const result: Record<string, { hours: number; shifts: number; monthLabel: string }> = {};
    const monthNames = [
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
    const monthLabel = `${monthNames[(targetM - 1) % 12]} ${targetY}`;

    for (let g = 0; g < numGroups; g++) {
      const members = resolveSlotPersonnelList(groupNames[g], groupMembers[g]);
      for (let mIdx = 0; mIdx < members.length; mIdx++) {
        const person = members[mIdx];
        let hours = 0;
        let shifts = 0;
        for (let d = 1; d <= daysInMonth; d++) {
          const iso = `${targetY}-${String(targetM).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
          let code: 'S' | 'A' | '24' | '' = groupDailyCodes[g][d - 1] || '';

          for (const n of allNotes) {
            const matchesPerson =
              Boolean(n.swapMyPerson?.trim()) && isSamePersonNameTR(n.swapMyPerson || '', person);
            const matchesPartner =
              Boolean(n.swapWithPerson?.trim()) && isSamePersonNameTR(n.swapWithPerson || '', person);
            const matchesGroupOnly =
              !n.swapMyPerson?.trim() && n.targetGroupIdx === g;

            if (n.date === iso && (matchesPerson || matchesGroupOnly)) {
              const tLower = `${n.type} ${n.desc}`.toLocaleLowerCase('tr-TR');
              if (
                n.type === 'İzin / Rapor' ||
                tLower.includes('izin') ||
                tLower.includes('rapor') ||
                n.type === 'Nöbet Sil (Boşalt)'
              ) {
                code = '';
                break;
              }
              if (n.type === 'Ek Nöbet (Sabah)' || n.type === 'İcap (Sabah)') {
                code = 'S';
                break;
              }
              if (n.type === 'Ek Nöbet (Akşam)' || n.type === 'İcap (Akşam)') {
                code = 'A';
                break;
              }
              if (n.type === '24 Saat Nöbet') {
                code = '24';
                break;
              }
              if (n.type === 'Nöbet Değişimi') {
                code = '';
                break;
              }
            }
            if (n.type === 'Nöbet Değişimi') {
              const targetIso = n.swapTargetDate?.trim() || n.date;
              if (
                (n.date === iso && matchesPartner) ||
                (targetIso === iso && targetIso !== n.date && matchesPerson)
              ) {
                code = n.swapShiftType === 'AKSAM' ? 'A' : 'S';
                break;
              }
            }
          }

          if (code === '24') {
            shifts += 1;
            hours += 24;
          } else if (code === 'S') {
            shifts += 1;
            hours += dayHours;
          } else if (code === 'A') {
            shifts += 1;
            hours += nightHours;
          }
        }
        result[`${g}-${mIdx}`] = {
          hours: Math.round(hours),
          shifts,
          monthLabel,
        };
      }
    }
    return result;
  }, [
    refDate,
    refGroupIdx,
    refType,
    numGroups,
    groupCycleMode,
    draftPreviewSettings,
    shiftDurationInfo,
    groupNames,
    groupMembers,
    notes,
  ]);

  const sevenDayPreview = useMemo(() => {
    const baseISO = refDate || toISODate(new Date());
    const [y, m, d] = baseISO.split('-').map(Number);
    const startDt = new Date(y || 2026, (m || 1) - 1, d || 1);
    const tempRef: RefRecord[] = [
      {
        validFrom: '1970-01-01',
        myGroupIdx: Math.max(0, Math.min(numGroups - 1, refGroupIdx)),
        refDate: baseISO,
        refType,
      },
    ];
    const previewDaysCount =
      groupCycleMode === 'SECURITY_NWH' || groupCycleMode === 'TECHNICAL_5_2' ? 10 : 7;

    return Array.from({ length: previewDaysCount }, (_, offset) => {
      const dt = new Date(startDt.getFullYear(), startDt.getMonth(), startDt.getDate() + offset);
      const iso = toISODate(dt);
      const dayGroups: string[] = [];
      const nightGroups: string[] = [];
      let standbyLabel = '—';
      const getSlotDisplayLabel = (gIdx: number) => {
        const slotMembers = resolveSlotPersonnelList(groupNames[gIdx], groupMembers[gIdx]);
        const gLabel = groupNames[gIdx] || `${gIdx + 1}. Grup`;
        if (slotMembers.length === 1) return slotMembers[0];
        if ((groupCycleMode === 'SECURITY_NWH' || groupCycleMode === 'TECHNICAL_5_2') && slotMembers[0]) {
          return slotMembers[0];
        }
        return gLabel;
      };
      if (groupCycleMode === 'SECURITY_NWH') {
        const secPlan = resolveSecurityDaySchedule(iso, tempRef[0], draftPreviewSettings, notes || []);
        if (secPlan.shift24GroupIdx !== null && secPlan.shift24GroupIdx !== undefined) {
          const g24 = `${getSlotDisplayLabel(secPlan.shift24GroupIdx)} (24s)`;
          dayGroups.push(g24);
          nightGroups.push(g24);
        } else {
          if (secPlan.dayGroupIdx !== null) {
            dayGroups.push(getSlotDisplayLabel(secPlan.dayGroupIdx));
          }
          if (secPlan.nightGroupIdx !== null) {
            nightGroups.push(getSlotDisplayLabel(secPlan.nightGroupIdx));
          }
        }
        if (secPlan.standbyGroupIdx !== null) {
          standbyLabel = getSlotDisplayLabel(secPlan.standbyGroupIdx);
        }
      } else if (groupCycleMode === 'TECHNICAL_5_2') {
        const techPlan = resolveTechnicalDaySchedule(iso, tempRef[0], draftPreviewSettings, notes || []);
        if (techPlan.dayGroupIdx !== null) {
          const dayLbl = getSlotDisplayLabel(techPlan.dayGroupIdx);
          dayGroups.push(techPlan.dayCoveredByStandby ? `${dayLbl} (İcap)` : dayLbl);
        } else if (techPlan.weekdaySupportCover) {
          dayGroups.push('Sabit Gündüz (İcap Yok)');
        }
        if (techPlan.weekdayActiveGroupIdxs.length > 0) {
          dayGroups.push(`+${techPlan.weekdayActiveGroupIdxs.length} Mesai`);
        }
        if (techPlan.nightGroupIdx !== null) {
          const nightLbl = getSlotDisplayLabel(techPlan.nightGroupIdx);
          nightGroups.push(techPlan.nightCoveredByStandby ? `${nightLbl} (İcap)` : nightLbl);
        }
        if (techPlan.standbyGroupIdx !== null) {
          standbyLabel = getSlotDisplayLabel(techPlan.standbyGroupIdx);
        }
      } else {
        for (let g = 0; g < numGroups; g++) {
          const res = querySingleDayForGroup(iso, g, draftPreviewSettings, tempRef, []);
          const gLabel = getSlotDisplayLabel(g);
          if (res.dayShift) dayGroups.push(gLabel);
          if (res.nightShift) nightGroups.push(gLabel);
        }
      }
      const holidayName = getTurkishOfficialHolidayName(iso);
      const isWeekend = isWeekendISO(iso);
      return {
        iso,
        weekdayShort: getShortTurkishWeekday(iso),
        holidayName,
        isWeekend,
        isRefDay: offset === 0,
        dayLabel:
          dayGroups.join(', ') ||
          (groupCycleMode === 'SECURITY_NWH' && !isWeekend && !holidayName
            ? '— (Hafta İçi Yok)'
            : '—'),
        nightLabel: nightGroups.join(', ') || '—',
        standbyLabel,
      };
    });
  }, [refDate, refGroupIdx, refType, numGroups, draftPreviewSettings, groupNames, groupMembers, groupCycleMode, notes]);

  const canEditSelectedUnit = Boolean(currentUser && isAuthorizedAdmin);

  const formatFriendlyError = (err: unknown, fallback: string): string => {
    const raw = err instanceof Error ? err.message : String(err || fallback);
    if (raw.includes('auth/popup-closed-by-user') || raw.includes('auth/cancelled-popup-request')) {
      return 'Google giriş penceresi kapatıldı. Lütfen tekrar giriş yapın.';
    }
    if (raw.includes('auth/popup-blocked')) {
      return 'Tarayıcı açılır pencereyi engelledi. Lütfen açılır pencereye izin verin.';
    }
    if (raw.includes('Missing or insufficient permissions')) {
      return 'Bu işlem için Ana Yönetici tarafından yetkilendirilmiş Kurum İdari Büro Sorumlusu olmanız gerekiyor.';
    }
    return raw || fallback;
  };

  const handlePrepareNewUnit = (typeOverride?: InstitutionType) => {
    const scopedDefaultType =
      !isSuperAdmin && myAdminDoc && sanitizeInstitutionType(myAdminDoc.institutionType, true) !== 'ALL'
        ? sanitizeInstitutionType(myAdminDoc.institutionType, false)
        : 'CAGRI_ALICI';
    const candidateType = typeOverride || scopedDefaultType;
    const nextType = canAdminCreateInstitutionCategory(candidateType, myAdminDoc, isSuperAdmin)
      ? candidateType
      : scopedDefaultType;
    const meta = getInstitutionMeta(nextType);
    const city = settings.weatherCity || activeUnit?.city || 'Manisa';
    const todayISO = toISODate(new Date());
    const isSecurity = nextType === 'GUVENLIK';
    const nextNumGroups = isSecurity ? 4 : 5;
    const lockedUnitCode = !isSuperAdmin ? sanitizeUnitCode(myAdminDoc?.unitCode || '') : '';

    setIsCreatingNewDraft(true);
    setEditingUnitId(null);
    setUnitType(nextType);
    setIdentityCategoryTab(
      meta.group === 'destek' ? 'destek' : meta.group === 'custom' ? 'custom' : 'acil'
    );
    setUnitCity(city);
    setUnitName(`${city} ${meta.defaultUnitName}`);
    setUnitCode(lockedUnitCode || sanitizeUnitCode(`${city}-${meta.shortLabel}-112`));

    // Always start a new institution with a completely EMPTY personnel list & fresh schedule
    setNumGroups(nextNumGroups);
    setGroupNames(Array.from({ length: nextNumGroups }, (_, i) => `${i + 1}. Grup`));
    setGroupMembers(Array.from({ length: nextNumGroups }, () => ''));
    setQuickAddByGroup({});
    setExpandedBulkByGroup({});

    setIs24Hour(false);
    if (isSecurity) {
      setDayStart('09:00');
      setDayEnd('18:00');
      setNightStart('18:00');
      setNightEnd('09:00');
      setRestHours(48);
      setDayRestHours(48);
      setNightRestHours(48);
      setShiftTransition('ALTERNATE');
      setGroupCycleMode('SECURITY_NWH');
      setRefType(isWeekendOrOfficialHoliday(todayISO) ? 'GUNDUZ' : 'AKSAM');
    } else {
      setDayStart('09:00');
      setDayEnd('19:00');
      setNightStart('19:00');
      setNightEnd('09:00');
      setRestHours(72);
      setDayRestHours(72);
      setNightRestHours(72);
      setShiftTransition('ALTERNATE');
      setGroupCycleMode('112_CLASSIC');
      setRefType('GUNDUZ');
    }
    setShift24Start('08:00');
    setRefDate(todayISO);
    setRefGroupIdx(0);

    setAnnouncement('');
    setAnnouncementTitle('');
    setAnnouncementAttachmentName('');
    setAnnouncementAttachmentType('');
    setAnnouncementAttachmentDataUrl('');
    setAuthError('');
    navigateToSection('identity');
  };

  const handlePublishUnitToServer = async (): Promise<string | null> => {
    if (!currentUser || !isAuthorizedAdmin) return null;

    // GROUP_ADMIN single-group isolated save path (never modifies other groups or unit-level settings)
    if (uiContext.lockedGroupIdx !== null && editingUnitDoc) {
      setSavingUnit(true);
      setAuthError('');
      try {
        const gIdx = uiContext.lockedGroupIdx;
        const updatedUnit = await manageUnitShiftGroupInCloud({
          unit: editingUnitDoc,
          operation: 'edit',
          targetGroupIdx: gIdx,
          groupName: groupNames[gIdx] || `${gIdx + 1}. Grup`,
          groupMembers: groupMembers[gIdx] || '',
          adminDoc: myAdminDoc,
          activeAssignmentId: activeAssignmentIdState,
        });
        onSelectActiveUnit(updatedUnit, gIdx);
        onTriggerToast(
          'Nöbet Grubu Güncellendi',
          `${updatedUnit.groupNames[gIdx] || `${gIdx + 1}. Grup`} personel listesi buluta kaydedildi.`
        );
        return updatedUnit.id;
      } catch (err) {
        setAuthError(formatFriendlyError(err, 'Nöbet grubu güncellenirken hata oluştu.'));
        return null;
      } finally {
        setSavingUnit(false);
      }
    }

    if (!canAdminCreateInstitutionCategory(unitType, myAdminDoc, isSuperAdmin, {
      activeAssignmentId: activeAssignmentIdState,
      knownUnits: allUnits,
    })) {
      onTriggerToast(
        'Yetki Kapsamı Dışında',
        'Yalnızca sorumlu olduğunuz 112 AÇM birim kategorisinde kayıt yapabilirsiniz.'
      );
      return null;
    }
    const lockedCode =
      !isSuperAdmin && uiContext.hierarchyTier === 'INSTITUTION_ADMIN'
        ? sanitizeUnitCode(uiContext.activeUnitCode || myAdminDoc?.unitCode || '')
        : '';
    if (lockedCode && sanitizeUnitCode(unitCode) !== lockedCode) {
      onTriggerToast(
        'Kurum Kodu Yetki Kısıtı',
        `Bu yönetici hesabı yalnızca ${lockedCode} kurum kodunda değişiklik yapabilir.`
      );
      return null;
    }
    setSavingUnit(true);
    setAuthError('');
    try {
      const draftSettings: AppSettings = {
        ...settings,
        numGroups,
        is24HourSystem: is24Hour,
        dayStart,
        dayEnd,
        nightStart,
        nightEnd,
        shift24Start,
        restHours,
        dayRestHours,
        nightRestHours,
        shiftTransition,
        groupCycleMode,
        groupNames: Array.from({ length: numGroups }, (_, i) => groupNames[i] || `${i + 1}. Grup`),
        groupMembers: Array.from({ length: numGroups }, (_, i) => groupMembers[i] || ''),
      };

      const explicitChanges = [...pendingGroupChangesRef.current];
      const latestGeneralAnn =
        editingUnitDoc?.id && activeUnit?.id === editingUnitDoc.id
          ? activeUnitAnnouncements.find((a) => {
              const meta = parseAnnouncementMeta(a);
              return !meta.isGroupChange && !meta.isPersonal;
            })?.content || ''
          : '';

      const savedId = await saveInstitutionUnitToCloud({
        existingUnit: editingUnitDoc || activeUnit,
        name: unitName,
        institutionType: unitType,
        city: unitCity,
        unitCode,
        settings: draftSettings,
        refDate,
        refGroupIdx,
        refType,
        announcement: latestGeneralAnn,
        unitSupervisorName: isPersonBasedUnit ? unitSupervisorName.trim() : '',
        explicitGroupChanges: explicitChanges,
      });
      pendingGroupChangesRef.current = [];

      setIsCreatingNewDraft(false);
      setEditingUnitId(savedId);

      const publishedDoc: InstitutionUnitDoc = {
        id: savedId,
        name: unitName.trim(),
        institutionType: unitType,
        city: unitCity,
        unitCode: sanitizeUnitCode(unitCode),
        ownerUid: editingUnitDoc?.ownerUid || currentUser.uid,
        ownerName: isSuperAdmin
          ? currentUser.displayName || 'Ana Yönetici'
          : currentUser.displayName || currentUser.email || 'Kurum İdari Büro Sorumlusu',
        adminUids: editingUnitDoc?.adminUids || [currentUser.uid],
        numGroups,
        is24HourSystem: is24Hour,
        dayStart,
        dayEnd,
        nightStart,
        nightEnd,
        shift24Start,
        restHours,
        dayRestHours,
        nightRestHours,
        shiftTransition,
        groupCycleMode,
        groupNames: draftSettings.groupNames,
        groupMembers: draftSettings.groupMembers,
        unitSupervisorName: isPersonBasedUnit ? unitSupervisorName.trim() : '',
        refDate,
        refGroupIdx,
        refType,
        announcement: latestGeneralAnn,
      };
      onSelectActiveUnit(publishedDoc, publishedDoc.refGroupIdx);
      onTriggerToast(
        'Kurum Vardiyası Güncellendi',
        `${publishedDoc.name} (${publishedDoc.unitCode}) sunucuda canlı olarak yayınlandı.`
      );
      return savedId;
    } catch (err) {
      setAuthError(formatFriendlyError(err, 'Sunucuya kaydedilirken hata oluştu.'));
      return null;
    } finally {
      setSavingUnit(false);
    }
  };

  const handleSelectAnnouncementFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setAuthError(
        'Eklenen resmi yazı veya PDF dosyası en fazla 5 MB olabilir. Lütfen 5 MB altında bir PDF veya görsel seçin.'
      );
      e.target.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (dataUrl.length > 7_500_000) {
        setAuthError('Dosya boyutu sunucu sınırını aşıyor (maksimum 5 MB).');
        return;
      }
      setAnnouncementAttachmentName(file.name);
      setAnnouncementAttachmentType(file.type || 'application/pdf');
      setAnnouncementAttachmentDataUrl(dataUrl);
      setAuthError('');
    };
    reader.onerror = () => {
      setAuthError('Dosya okunamadı. Lütfen tekrar deneyin.');
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handlePublishAnnouncementToCloud = async () => {
    const cleanText = announcement.trim();
    if (!cleanText) {
      setAuthError('Lütfen yayınlanacak duyuru metnini yazın.');
      return;
    }
    const isIndividual = announcementScope === 'individual';
    const targetPerson = isIndividual ? announcementTargetPerson.trim() : '';
    if (isIndividual && !targetPerson) {
      setAuthError('Lütfen bireysel duyuru gönderilecek personeli seçin.');
      return;
    }
    setPublishingAnnouncement(true);
    setAuthError('');
    try {
      let targetUnitId = editingUnitDoc?.id || activeUnit?.id || null;
      if (!targetUnitId) {
        targetUnitId = await handlePublishUnitToServer();
      }
      if (!targetUnitId) {
        setAuthError('Önce kurumu sunucuya kaydetmelisiniz.');
        return;
      }

      await addUnitAnnouncementToCloud({
        unitId: targetUnitId,
        title:
          announcementTitle.trim() ||
          (isIndividual ? 'Bireysel Yönetici Duyurusu' : 'Resmi Kurum Duyurusu'),
        content: cleanText,
        attachmentName: announcementAttachmentName,
        attachmentType: announcementAttachmentType,
        attachmentDataUrl: announcementAttachmentDataUrl,
        targetPersonName: isIndividual ? targetPerson : undefined,
      });

      setAnnouncement('');
      setAnnouncementTitle('');
      setAnnouncementTargetPerson('');
      setAnnouncementAttachmentName('');
      setAnnouncementAttachmentType('');
      setAnnouncementAttachmentDataUrl('');
      onTriggerToast(
        isIndividual ? 'Bireysel Duyuru Gönderildi' : 'Resmi Duyuru Yayınlandı',
        isIndividual
          ? `${targetPerson} personeline özel duyuru başarıyla gönderildi.`
          : 'Duyuru ve ekli belge sunucuya kaydedildi, personel ekranına gönderildi.'
      );
    } catch (err) {
      setAuthError(formatFriendlyError(err, 'Duyuru yayınlanırken hata oluştu.'));
    } finally {
      setPublishingAnnouncement(false);
    }
  };

  const handleDeleteAnnouncementFromCloud = async (annId: string) => {
    const targetUnitId = editingUnitDoc?.id || activeUnit?.id;
    if (!targetUnitId) return;
    setAuthError('');
    try {
      await deleteUnitAnnouncementFromCloud(targetUnitId, annId);
      onTriggerToast('Duyuru Silindi', 'Seçilen duyuru sunucudan kaldırıldı.');
    } catch (err) {
      setAuthError(formatFriendlyError(err, 'Duyuru silinemedi.'));
    }
  };

  const handleOpenOrDownloadAttachment = async (ann: {
    attachmentName: string;
    attachmentType?: string;
    attachmentDataUrl: string;
  }) => {
    if (!ann.attachmentDataUrl) return;
    const meta = parseAnnouncementMeta({
      attachmentName: ann.attachmentName,
      attachmentType: ann.attachmentType || '',
      attachmentDataUrl: ann.attachmentDataUrl,
    });
    const fileName = meta.cleanAttachmentName || 'resmi_yazi.pdf';
    const mimeMatch = ann.attachmentDataUrl.match(/^data:([^;]+);/i);
    const mimeType =
      mimeMatch?.[1] ||
      meta.cleanAttachmentType ||
      (fileName.toLowerCase().endsWith('.png')
        ? 'image/png'
        : /\.(jpe?g)$/i.test(fileName)
        ? 'image/jpeg'
        : 'application/pdf');
    await saveOrShareFile({
      fileName,
      mimeType,
      dataUrl: ann.attachmentDataUrl,
      mode: 'download',
      title: fileName,
      text: 'Kurum Resmi Duyuru Eki',
      dialogTitle: 'Resmi Yazıyı İndir / Paylaş',
    });
  };

  const getAdminDraftPaperMeta = () => {
    const isSwap = noteType === 'Nöbet Değişimi';
    const safePerson = (notePersonName.trim() || 'personel')
      .replace(/\s+/g, '_')
      .toLocaleLowerCase('tr-TR');
    const safeDate = noteDate || toISODate(new Date());
    return {
      isSwap,
      docTitle: isSwap ? 'Nöbet Değişikliği Talep Formu' : 'Resmi İzin Dilekçesi',
      orientation: (isSwap ? 'landscape' : 'portrait') as 'landscape' | 'portrait',
      safeFileBase: `${isSwap ? 'nobet_degisim_formu' : 'izin_dilekcesi'}_${safePerson}_${safeDate}`,
    };
  };

  const handleAdminDraftPaperAction = async (mode: 'print' | 'share' | 'png' | 'html') => {
    const el = adminDraftPaperRef.current;
    if (!el) {
      onTriggerToast('Form Hazır Değil', 'Lütfen önce personel ve tarih bilgilerini kontrol edin.');
      return;
    }
    const { docTitle, orientation, safeFileBase } = getAdminDraftPaperMeta();
    setAdminPaperBusy(mode);
    try {
      if (mode === 'print') {
        if (isCapacitorNative()) {
          const res = await downloadOfficialPaperHtml(el, safeFileBase, docTitle, orientation);
          if (res.ok) {
            onTriggerToast(
              'Yazdırma Belgesi Hazır',
              'APK yazdırma / paylaşım paneli açıldı; buradan yazdırabilir veya kaydedebilirsiniz.'
            );
          } else {
            onTriggerToast('Hazırlanamadı', res.error || 'Yazdırma belgesi oluşturulamadı.');
          }
          return;
        }
        const ok = printOfficialPaperElement(el, docTitle, orientation);
        if (!ok) {
          onTriggerToast('Yazdırma Başlatılamadı', 'Tarayıcı yazdırma penceresi açılamadı.');
        }
        return;
      }

      if (mode === 'share') {
        const res = await downloadOfficialPaperPng(el, safeFileBase, 'share');
        if (res.ok) {
          onTriggerToast('Paylaşıma Hazır', `${docTitle} paylaşım ekranı açıldı.`);
        } else {
          onTriggerToast('Paylaşılamadı', res.error || 'Form görseli paylaşılamadı.');
        }
        return;
      }

      if (mode === 'png') {
        const res = await downloadOfficialPaperPng(el, safeFileBase, 'download');
        if (res.ok) {
          onTriggerToast('Görsel İndirildi', `${safeFileBase}.png kaydedildi.`);
        } else {
          onTriggerToast('İndirilemedi', res.error || 'Form görseli oluşturulamadı.');
        }
        return;
      }

      const res = await downloadOfficialPaperHtml(el, safeFileBase, docTitle, orientation);
      if (res.ok) {
        onTriggerToast('Belge İndirildi', `${safeFileBase}.html kaydedildi.`);
      } else {
        onTriggerToast('İndirilemedi', res.error || 'A4 belgesi oluşturulamadı.');
      }
    } finally {
      setAdminPaperBusy(null);
    }
  };

  const handleAddOfficialRosterRecord = async () => {
    if (!notePersonName.trim()) {
      setAuthError('Lütfen ilgili personeli seçin veya adını yazın.');
      return;
    }
    setSavingNote(true);
    setAuthError('');
    try {
      let targetUnitId = editingUnitDoc?.id || activeUnit?.id || null;
      if (!targetUnitId) {
        targetUnitId = await handlePublishUnitToServer();
      }
      if (!targetUnitId) {
        setAuthError(
          'Kurum sunucuda oluşturulamadı. Lütfen önce "Kurum & Vardiya" bölümünden kurumu kaydedin.'
        );
        return;
      }

      const effectiveEnd =
        noteType === 'İzin / Rapor' ||
        noteType === 'İcap Nöbeti' ||
        noteType === 'Nöbet Boşa Çıkarma' ||
        noteType === '24 Saat Nöbet'
          ? noteEndDate.trim() || undefined
          : undefined;

      if (noteType === 'İzin / Rapor') {
        const leaveDates = expandDateRangeISO(noteDate.trim(), effectiveEnd);
        const effSecSettings: AppSettings = { ...settings, groupCycleMode };
        const conflict = findSecurityConcurrentLeaveConflict(
          leaveDates,
          notePersonName.trim(),
          activeUnitCloudNotes.length > 0 ? activeUnitCloudNotes : notes || [],
          effSecSettings
        );
        if (conflict) {
          setAuthError(
            `Güvenlik sisteminde bir kişi izinliyken ikinci bir kişi izin alamaz. ${conflict.conflictPerson} (${conflict.conflictDates
              .slice(0, 3)
              .map(trDateFormatter)
              .join(', ')}${conflict.conflictDates.length > 3 ? ' ...' : ''}) zaten izinli.`
          );
          setSavingNote(false);
          return;
        }
      }

      if (
        noteType === 'Ek Nöbet' ||
        noteType === '24 Saat Nöbet' ||
        noteType === 'Nöbet Boşa Çıkarma' ||
        noteType === 'İzin / Rapor' ||
        noteType === 'İcap Nöbeti'
      ) {
        const sISO = noteDate.trim();
        const eISO = effectiveEnd && effectiveEnd >= sISO ? effectiveEnd : sISO;
        const conflictingCloud = activeUnitCloudNotes.filter(
          (cn) =>
            cn.date >= sISO &&
            cn.date <= eISO &&
            isSamePersonNameTR(cn.personName, notePersonName.trim()) &&
            (cn.type === 'Ek Nöbet' ||
              cn.type === '24 Saat Nöbet' ||
              cn.type === 'Nöbet Boşa Çıkarma' ||
              cn.type === 'İzin / Rapor' ||
              cn.type === 'İcap Nöbeti')
        );
        for (const cn of conflictingCloud) {
          await deleteUnitRosterNoteFromCloud(targetUnitId, cn.id);
        }
      }

      const effectiveNoteDesc =
        noteType === 'İzin / Rapor'
          ? noteDesc.trim()
            ? noteDesc.trim().toLowerCase().includes(adminLeaveSubType.toLowerCase())
              ? noteDesc.trim()
              : `${adminLeaveSubType} · ${noteDesc.trim()}`
            : adminLeaveSubType
          : noteDesc.trim();

      const activeAttachment =
        noteType === 'İzin / Rapor' && adminLeaveSubType === 'Raporlu' ? adminReportPhoto : null;

      const addedDays = await addUnitRosterNoteRangeToCloud({
        unitId: targetUnitId,
        startDate: noteDate,
        endDate: effectiveEnd,
        type: noteType,
        personName: notePersonName.trim(),
        groupIdx: noteGroupIdx,
        swapWithPerson: noteType === 'Nöbet Değişimi' ? noteSwapWithPerson.trim() : '',
        swapTargetDate: noteType === 'Nöbet Değişimi' ? noteSwapTargetDate.trim() : '',
        swapShiftType: noteSwapShiftType,
        desc: effectiveNoteDesc,
        attachmentName: activeAttachment?.attachmentName,
        attachmentType: activeAttachment?.attachmentType,
        attachmentDataUrl: activeAttachment?.attachmentDataUrl,
      });
      setNoteDesc('');
      setNoteEndDate('');
      setAdminReportPhoto(null);
      onTriggerToast(
        'Resmi Çizelge Kaydı Eklendi',
        addedDays > 1
          ? `${notePersonName} için ${addedDays} günlük ${noteType === 'İzin / Rapor' ? adminLeaveSubType : noteType} kaydı işlendi.`
          : `${notePersonName} için ${trDateFormatter(noteDate)} tarihli ${noteType === 'İzin / Rapor' ? adminLeaveSubType : noteType} kaydı işlendi.`
      );
    } catch (err) {
      setAuthError(formatFriendlyError(err, 'Kayıt eklenemedi.'));
    } finally {
      setSavingNote(false);
    }
  };

  const handleAddAuthorizedAdmin = async () => {
    if (!canManageAdmins) return;
    const cleanEmail = newAdminEmail.trim().toLowerCase();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setAuthError('Lütfen geçerli bir Google e-posta adresi girin (ör. ad.soyad@gmail.com).');
      return;
    }
    setSavingNewAdmin(true);
    setAuthError('');
    try {
      const effectiveRole: AdminAuthorityRole =
        isTestAdmin && !TEST_ADMIN_ASSIGNABLE_ROLES.includes(newAdminRole) ? 'UNIT_SUPERVISOR' : newAdminRole;
      await addAuthorizedAdminToCloud(
        {
          email: cleanEmail,
          name: newAdminName.trim() || cleanEmail.split('@')[0],
          institutionType: newAdminInstType,
          unitCode: newAdminUnitCode,
          adminRole: effectiveRole,
          assignedGroupIdx: effectiveRole === 'GROUP_SUPERVISOR' ? newAdminGroupIdx : -1,
        },
        myAdminDoc
      );
      onTriggerToast(
        'Yetkili Hesap Kaydedildi',
        `${cleanEmail} hesabı seçilen yetki rolüyle tanımlandı.`
      );
      setNewAdminEmail('');
      setNewAdminName('');
      if (!isTestAdmin || !myAdminDoc?.unitCode) {
        setNewAdminUnitCode('');
      }
      setNewAdminGroupIdx(-1);
    } catch (err) {
      setAuthError(formatFriendlyError(err, 'Admin eklenirken hata oluştu.'));
    } finally {
      setSavingNewAdmin(false);
    }
  };

  const handleRemoveAuthorizedAdmin = async (email: string) => {
    if (!canManageAdmins) return;
    setAuthError('');
    try {
      await removeAuthorizedAdminFromCloud(email, myAdminDoc);
      onTriggerToast('Admin Yetkisi Kaldırıldı', `${email} hesabının yönetici yetkisi iptal edildi.`);
    } catch (err) {
      setAuthError(formatFriendlyError(err, 'Admin silinemedi.'));
    }
  };

  // Unified Vardiya 112 Control Panel tokens (Obsidian Dark + High-Contrast Light Mode)
  const surfaceBg = isLight ? 'bg-[#F8FAFC] text-slate-900' : 'bg-[#090D16] text-slate-100';
  const sidebarBg = isLight
    ? 'bg-white border-slate-200/90'
    : 'bg-[#0D1322] border-slate-800/90';
  const borderHairline = isLight ? 'border-slate-200/90' : 'border-slate-800/90';
  const subtleCardBg = isLight
    ? 'bg-white border-slate-200/90 shadow-xs'
    : 'bg-[#0F172A] border-slate-800/90';
  const mutedText = isLight ? 'text-slate-500' : 'text-slate-400';
  const labelClass = `block text-xs font-semibold mb-1.5 ${
    isLight ? 'text-slate-700' : 'text-slate-300'
  }`;
  const inputClass = `w-full min-h-[44px] h-11 px-3.5 rounded-xl border text-sm font-medium outline-none transition-colors ${
    isLight
      ? 'bg-white border-slate-300 text-slate-900 placeholder:text-slate-400 focus:border-rose-500 focus:ring-2 focus:ring-rose-500/20'
      : 'bg-[#090D16] border-slate-800 text-slate-100 placeholder:text-slate-500 focus:border-rose-500 focus:ring-2 focus:ring-rose-500/25'
  }`;

  const isDraftMode = isCreatingNewDraft || !editingUnitDoc;
  const emptyGroupsCount = useMemo(
    () => allPersonnelByGroup.filter((members) => members.length === 0).length,
    [allPersonnelByGroup]
  );

  // Detect unsaved changes on the currently edited institution
  const hasUnsavedUnitChanges = useMemo(() => {
    if (!currentUser || !isAuthorizedAdmin) return false;
    if (isDraftMode) {
      return Boolean(unitName.trim() || totalPersonnelCount > 0);
    }
    if (!editingUnitDoc) return false;
    const savedNames = Array.from(
      { length: editingUnitDoc.numGroups },
      (_, i) => editingUnitDoc.groupNames?.[i] || `${i + 1}. Grup`
    );
    const curNames = Array.from(
      { length: numGroups },
      (_, i) => groupNames[i] || `${i + 1}. Grup`
    );
    const savedMembers = Array.from(
      { length: editingUnitDoc.numGroups },
      (_, i) => (editingUnitDoc.groupMembers?.[i] || '').trim()
    );
    const curMembers = Array.from(
      { length: numGroups },
      (_, i) => (groupMembers[i] || '').trim()
    );
    return (
      unitName.trim() !== (editingUnitDoc.name || '').trim() ||
      unitCity !== (editingUnitDoc.city || '') ||
      unitCode !== (editingUnitDoc.unitCode || '') ||
      unitType !== editingUnitDoc.institutionType ||
      numGroups !== editingUnitDoc.numGroups ||
      is24Hour !== Boolean(editingUnitDoc.is24HourSystem) ||
      dayStart !== editingUnitDoc.dayStart ||
      dayEnd !== editingUnitDoc.dayEnd ||
      nightStart !== editingUnitDoc.nightStart ||
      nightEnd !== editingUnitDoc.nightEnd ||
      shift24Start !== editingUnitDoc.shift24Start ||
      restHours !== editingUnitDoc.restHours ||
      dayRestHours !== (editingUnitDoc.dayRestHours ?? editingUnitDoc.restHours) ||
      nightRestHours !== (editingUnitDoc.nightRestHours ?? editingUnitDoc.restHours) ||
      shiftTransition !== (editingUnitDoc.shiftTransition || 'ALTERNATE') ||
      groupCycleMode !== (editingUnitDoc.groupCycleMode || '112_CLASSIC') ||
      refDate !== editingUnitDoc.refDate ||
      refGroupIdx !== editingUnitDoc.refGroupIdx ||
      refType !== editingUnitDoc.refType ||
      savedNames.join('|') !== curNames.join('|') ||
      savedMembers.join('|') !== curMembers.join('|')
    );
  }, [
    currentUser,
    isAuthorizedAdmin,
    isDraftMode,
    editingUnitDoc,
    unitName,
    unitCity,
    unitCode,
    unitType,
    numGroups,
    is24Hour,
    dayStart,
    dayEnd,
    nightStart,
    nightEnd,
    shift24Start,
    restHours,
    dayRestHours,
    nightRestHours,
    shiftTransition,
    groupCycleMode,
    refDate,
    refGroupIdx,
    refType,
    groupNames,
    groupMembers,
    totalPersonnelCount,
  ]);

  const hasRefChanged = Boolean(
    editingUnitDoc &&
      (refDate !== editingUnitDoc.refDate ||
        refGroupIdx !== editingUnitDoc.refGroupIdx ||
        refType !== editingUnitDoc.refType)
  );

  // Compare old saved reference vs new reference for 3 days so admin sees exact shift impact
  const refImpactComparison = useMemo(() => {
    if (!editingUnitDoc || !hasRefChanged) return [];
    const baseISO = refDate || toISODate(new Date());
    const [y, m, d] = baseISO.split('-').map(Number);
    const startDt = new Date(y || 2026, (m || 1) - 1, d || 1);
    const oldRef: RefRecord[] = [
      {
        validFrom: '1970-01-01',
        myGroupIdx: Math.max(0, Math.min(numGroups - 1, editingUnitDoc.refGroupIdx)),
        refDate: editingUnitDoc.refDate,
        refType: editingUnitDoc.refType,
      },
    ];
    const newRef: RefRecord[] = [
      {
        validFrom: '1970-01-01',
        myGroupIdx: Math.max(0, Math.min(numGroups - 1, refGroupIdx)),
        refDate: baseISO,
        refType,
      },
    ];

    return Array.from({ length: 3 }, (_, offset) => {
      const dt = new Date(startDt.getFullYear(), startDt.getMonth(), startDt.getDate() + offset);
      const iso = toISODate(dt);
      const oldDay: string[] = [];
      const oldNight: string[] = [];
      const newDay: string[] = [];
      const newNight: string[] = [];

      const getSlotDisplayLabel = (gIdx: number) => {
        const slotMembers = resolveSlotPersonnelList(groupNames[gIdx], groupMembers[gIdx]);
        const gLabel = groupNames[gIdx] || `${gIdx + 1}. Grup`;
        if (slotMembers.length === 1) return slotMembers[0];
        if (groupCycleMode === 'SECURITY_NWH' && slotMembers[0]) return slotMembers[0];
        return gLabel;
      };

      if (groupCycleMode === 'SECURITY_NWH') {
        const oldPlan = resolveSecurityDaySchedule(iso, oldRef[0], draftPreviewSettings, notes || []);
        const newPlan = resolveSecurityDaySchedule(iso, newRef[0], draftPreviewSettings, notes || []);
        if (oldPlan.dayGroupIdx !== null) oldDay.push(getSlotDisplayLabel(oldPlan.dayGroupIdx));
        if (oldPlan.nightGroupIdx !== null) oldNight.push(getSlotDisplayLabel(oldPlan.nightGroupIdx));
        if (newPlan.dayGroupIdx !== null) newDay.push(getSlotDisplayLabel(newPlan.dayGroupIdx));
        if (newPlan.nightGroupIdx !== null) newNight.push(getSlotDisplayLabel(newPlan.nightGroupIdx));
      } else {
        for (let g = 0; g < numGroups; g++) {
          const gLabel = getSlotDisplayLabel(g);
          const oRes = querySingleDayForGroup(iso, g, draftPreviewSettings, oldRef, []);
          const nRes = querySingleDayForGroup(iso, g, draftPreviewSettings, newRef, []);
          if (oRes.dayShift) oldDay.push(gLabel);
          if (oRes.nightShift) oldNight.push(gLabel);
          if (nRes.dayShift) newDay.push(gLabel);
          if (nRes.nightShift) newNight.push(gLabel);
        }
      }

      return {
        iso,
        oldSummary: is24Hour
          ? oldDay[0] || oldNight[0] || '—'
          : `S: ${oldDay[0] || '—'} · A: ${oldNight[0] || '—'}`,
        newSummary: is24Hour
          ? newDay[0] || newNight[0] || '—'
          : `S: ${newDay[0] || '—'} · A: ${newNight[0] || '—'}`,
      };
    });
  }, [
    editingUnitDoc,
    hasRefChanged,
    refDate,
    refGroupIdx,
    refType,
    numGroups,
    groupNames,
    groupMembers,
    groupCycleMode,
    notes,
    draftPreviewSettings,
    is24Hour,
  ]);

  // Live current duty status for Control Center home screen
  const liveDutySummary = useMemo(() => {
    const now = new Date();
    const todayISO = toISODate(now);
    const tempRef: RefRecord[] = [
      {
        validFrom: '1970-01-01',
        myGroupIdx: Math.max(0, Math.min(numGroups - 1, refGroupIdx)),
        refDate: refDate || todayISO,
        refType,
      },
    ];
    const activeShifts = whoIsOnDutyAt(now, draftPreviewSettings, tempRef, notes);
    const dayShifts = getDayShifts(now, draftPreviewSettings, tempRef, notes);
    const liveShift = activeShifts[0] || null;

    const [dayStartH] = parseHM(dayStart);
    const [nightStartH] = parseHM(nightStart);
    const curH = now.getHours();
    const isNightHour = curH >= nightStartH || curH < dayStartH;
    const isTechMode = isTechnicalTeamMode(draftPreviewSettings);
    const isSecMode = isSecurityNwhMode(draftPreviewSettings);

    if (liveShift) {
      const shiftDateISO = toISODate(liveShift.startDT);
      const eff = getEffectiveGroupMembersForShift(
        shiftDateISO,
        liveShift.groupIdx,
        is24Hour ? 'GUNDUZ' : liveShift.shiftType,
        draftPreviewSettings,
        tempRef,
        notes
      );

      let standbySuffix = '';
      if (isSecMode) {
        const secPlan = resolveSecurityDaySchedule(
          shiftDateISO,
          tempRef[0],
          draftPreviewSettings,
          notes
        );
        if (secPlan.standbyGroupIdx !== null && secPlan.standbyGroupIdx >= 0) {
          const standbyNames = resolveSlotPersonnelList(
            draftPreviewSettings.groupNames[secPlan.standbyGroupIdx],
            draftPreviewSettings.groupMembers[secPlan.standbyGroupIdx]
          );
          if (standbyNames.length > 0) {
            standbySuffix = ` · İcapçı: ${standbyNames.join(', ')}`;
          }
        }
      }

      const isSinglePersonSlot = eff.memberItems.length === 1;
      const primaryHeadline = isSinglePersonSlot
        ? eff.memberItems[0].name
        : liveShift.groupName;
      const secondaryMembers = isSinglePersonSlot
        ? liveShift.groupName !== eff.memberItems[0].name
          ? `${liveShift.groupName}${standbySuffix}`
          : standbySuffix.replace(/^\s*·\s*/, '')
        : `${eff.membersText}${standbySuffix}`;

      return {
        groupName: primaryHeadline,
        shiftLabel: is24Hour
          ? '24 Saat Nöbet'
          : liveShift.shiftType === 'GUNDUZ'
          ? 'Gündüz Vardiyası'
          : 'Gece Vardiyası',
        timeRange: `${formatTimeHHMM(liveShift.startDT)}–${formatTimeHHMM(liveShift.endDT)}`,
        isActive: true,
        onDutyMembers: secondaryMembers,
      };
    }

    // Technical Team weekday daytime when rotating S person took leave: covered by fixed daytime staff
    if (isTechMode && !isNightHour) {
      const techPlan = resolveTechnicalDaySchedule(
        todayISO,
        tempRef[0],
        draftPreviewSettings,
        notes
      );
      if (techPlan.weekdaySupportCover) {
        let nightLabel = '';
        if (dayShifts.nightShift) {
          const nightEff = getEffectiveGroupMembersForShift(
            todayISO,
            dayShifts.nightShift.groupIdx,
            'AKSAM',
            draftPreviewSettings,
            tempRef,
            notes
          );
          nightLabel = nightEff.membersText || dayShifts.nightShift.groupName;
        }
        return {
          groupName: 'Sabit Gündüz Personeli',
          shiftLabel: 'Hafta İçi Gündüz Mesaisi',
          timeRange: `${dayStart}–${dayEnd}`,
          isActive: true,
          onDutyMembers: nightLabel ? `Bu Akşam (${nightStart}): ${nightLabel}` : '',
        };
      }
    }

    // Security weekday daytime: no daytime guard, shift starts at nightStart (18:00)
    if (isSecMode && !isNightHour) {
      let nightGuardLabel = '';
      if (dayShifts.nightShift) {
        const nightEff = getEffectiveGroupMembersForShift(
          todayISO,
          dayShifts.nightShift.groupIdx,
          'AKSAM',
          draftPreviewSettings,
          tempRef,
          notes
        );
        nightGuardLabel = nightEff.membersText || dayShifts.nightShift.groupName;
      }
      return {
        groupName: 'Gündüz Nöbeti Yok',
        shiftLabel: 'Hafta İçi Gündüz',
        timeRange: `Akşam ${nightStart}–${nightEnd}`,
        isActive: false,
        onDutyMembers: nightGuardLabel ? `Bu Akşam (${nightStart}): ${nightGuardLabel}` : '',
      };
    }

    // Fallback for standard units if current time falls in a transition gap
    const fallbackShift = isNightHour
      ? dayShifts.nightShift || dayShifts.dayShift
      : dayShifts.dayShift || dayShifts.nightShift;

    if (!fallbackShift) {
      return {
        groupName: 'Nöbet Dışı / Boş',
        shiftLabel: isSecMode ? 'Hafta İçi Gündüz' : 'Tanımsız',
        timeRange: is24Hour ? `${shift24Start}` : `${dayStart}–${dayEnd}`,
        isActive: false,
        onDutyMembers: '',
      };
    }

    const fallbackDateISO = toISODate(fallbackShift.startDT);
    const fallbackEff = getEffectiveGroupMembersForShift(
      fallbackDateISO,
      fallbackShift.groupIdx,
      is24Hour ? 'GUNDUZ' : fallbackShift.shiftType,
      draftPreviewSettings,
      tempRef,
      notes
    );
    const isSingleFallback = fallbackEff.memberItems.length === 1;

    return {
      groupName: isSingleFallback ? fallbackEff.memberItems[0].name : fallbackShift.groupName,
      shiftLabel: is24Hour
        ? '24 Saat Nöbet'
        : fallbackShift.shiftType === 'GUNDUZ'
        ? 'Gündüz Vardiyası'
        : 'Gece Vardiyası',
      timeRange: `${formatTimeHHMM(fallbackShift.startDT)}–${formatTimeHHMM(fallbackShift.endDT)}`,
      isActive: true,
      onDutyMembers: isSingleFallback ? fallbackShift.groupName : fallbackEff.membersText,
    };
  }, [
    numGroups,
    refGroupIdx,
    refDate,
    refType,
    draftPreviewSettings,
    is24Hour,
    dayStart,
    dayEnd,
    shift24Start,
    nightStart,
    nightEnd,
    notes,
  ]);

  const handleDiscardChanges = () => {
    if (isDraftMode) {
      setIsCreatingNewDraft(false);
      const fallback = activeUnit || allUnits[0];
      if (fallback) {
        setEditingUnitId(fallback.id);
      }
      setAdminSection('overview');
      onTriggerToast('Taslak İptal Edildi', 'Kaydedilmemiş yeni kurum taslağı kapatıldı.');
      return;
    }
    if (!editingUnitDoc) return;
    setUnitName(editingUnitDoc.name);
    setUnitType(editingUnitDoc.institutionType);
    setUnitCity(editingUnitDoc.city);
    setUnitCode(editingUnitDoc.unitCode);
    setNumGroups(editingUnitDoc.numGroups);
    setIs24Hour(Boolean(editingUnitDoc.is24HourSystem));
    setDayStart(editingUnitDoc.dayStart);
    setDayEnd(editingUnitDoc.dayEnd);
    setNightStart(editingUnitDoc.nightStart);
    setNightEnd(editingUnitDoc.nightEnd);
    setShift24Start(editingUnitDoc.shift24Start);
    setRestHours(editingUnitDoc.restHours);
    setDayRestHours(editingUnitDoc.dayRestHours ?? editingUnitDoc.restHours);
    setNightRestHours(editingUnitDoc.nightRestHours ?? editingUnitDoc.restHours);
    setShiftTransition(editingUnitDoc.shiftTransition === 'SAME' ? 'SAME' : 'ALTERNATE');
    setGroupCycleMode(editingUnitDoc.groupCycleMode || '112_CLASSIC');
    setGroupNames(
      Array.from(
        { length: editingUnitDoc.numGroups },
        (_, i) => editingUnitDoc.groupNames?.[i] || `${i + 1}. Grup`
      )
    );
    setGroupMembers(
      Array.from(
        { length: editingUnitDoc.numGroups },
        (_, i) => editingUnitDoc.groupMembers?.[i] || ''
      )
    );
    setRefDate(editingUnitDoc.refDate);
    setRefGroupIdx(editingUnitDoc.refGroupIdx);
    setRefType(editingUnitDoc.refType);
    setAuthError('');
    onTriggerToast('Değişiklikler Geri Alındı', 'Kaydedilmemiş düzenlemeler iptal edildi.');
  };

  const handleRequestClose = () => {
    if (hasUnsavedUnitChanges) {
      setConfirmDialog({
        title: 'Kaydedilmemiş Değişiklikler Var',
        description:
          'Yaptığınız kurum, vardiya veya personel değişiklikleri henüz kaydedilmedi. Çıkarsanız bu düzenlemeler kaybolacak.',
        confirmLabel: 'Kaydetmeden Çık',
        cancelLabel: 'Düzenlemeye Dön',
        variant: 'warning',
        onConfirm: () => {
          setConfirmDialog(null);
          onClose();
        },
      });
      return;
    }
    onClose();
  };

  const handleRequestSwitchUnit = (val: string) => {
    const performSwitch = () => {
      if (val === '__NEW__') {
        handlePrepareNewUnit();
      } else {
        setIsCreatingNewDraft(false);
        setEditingUnitId(val);
        const found = allUnits.find((u) => u.id === val);
        if (found) onSelectActiveUnit(found, found.refGroupIdx);
      }
    };

    if (hasUnsavedUnitChanges) {
      setConfirmDialog({
        title: 'Kurum Değiştirilsin mi?',
        description:
          'Mevcut kurumda kaydedilmemiş değişiklikler var. Başka bir kuruma geçerseniz bu değişiklikler iptal edilir.',
        confirmLabel: 'Değişiklikleri Yoksay ve Geç',
        cancelLabel: 'Vazgeç',
        variant: 'warning',
        onConfirm: () => {
          setConfirmDialog(null);
          performSwitch();
        },
      });
      return;
    }
    performSwitch();
  };

  const handleRequestPublishUnit = () => {
    if (!unitName.trim() || unitName.trim().length < 2) {
      setAuthError('Lütfen geçerli bir kurum / birim adı girin (en az 2 karakter).');
      navigateToSection('identity');
      return;
    }
    if (!unitCode.trim() || unitCode.trim().length < 2) {
      setAuthError('Lütfen geçerli bir resmi kurum kodu girin.');
      navigateToSection('identity');
      return;
    }

    if (hasRefChanged && editingUnitDoc) {
      const oldGroupLabel =
        editingUnitDoc.groupNames?.[editingUnitDoc.refGroupIdx] ||
        `${editingUnitDoc.refGroupIdx + 1}. Grup`;
      const newGroupLabel = groupNames[refGroupIdx] || `${refGroupIdx + 1}. Grup`;
      setConfirmDialog({
        title: 'Referans Değişikliğini Onayla',
        description:
          'Referans tarihi, grubu veya vardiya türü değiştirildi. Bu işlem tüm grupların aylık nöbet döngüsünü yeniden hesaplayacaktır.',
        details: [
          `Önceki Referans: ${trDateFormatter(editingUnitDoc.refDate)} · ${oldGroupLabel} (${
            editingUnitDoc.refType === 'GUNDUZ' ? 'Sabah' : 'Akşam'
          })`,
          `Yeni Referans: ${trDateFormatter(refDate)} · ${newGroupLabel} (${
            refType === 'GUNDUZ' ? 'Sabah' : 'Akşam'
          })`,
          `Etkilenen Kadro: ${numGroups} grup, ${totalPersonnelCount} personel`,
        ],
        confirmLabel: 'Onayla ve Kaydet',
        cancelLabel: 'Geri Dön',
        variant: 'primary',
        onConfirm: async () => {
          setConfirmBusy(true);
          try {
            await handlePublishUnitToServer();
          } finally {
            setConfirmBusy(false);
            setConfirmDialog(null);
          }
        },
      });
      return;
    }

    void handlePublishUnitToServer();
  };

  interface SidebarNavItem {
    id: CanonicalAdminSection;
    label: string;
    shortLabel: string;
    icon: React.ReactNode;
    count?: number;
    highlight?: boolean;
  }

  // Role-filtered admin navigation (unauthorized categories hidden)
  const sidebarNavItems: SidebarNavItem[] = [
    {
      id: 'overview',
      label: 'Yönetici Ana Ekranı',
      shortLabel: 'Genel',
      icon: <LayoutDashboard className="w-4 h-4 shrink-0" />,
    },
    ...(uiContext.canManagePersonnelAndGroups
      ? [
          {
            id: 'staff' as CanonicalAdminSection,
            label: 'Personel ve Nöbet Grupları',
            shortLabel: 'Personel',
            icon: <Users className="w-4 h-4 shrink-0" />,
            count: totalPersonnelCount,
          },
        ]
      : []),
    ...(uiContext.canManageSettings || uiContext.canManageInstitutions
      ? [
          {
            id: 'shifts' as CanonicalAdminSection,
            label: 'Kurum & Vardiya Ayarları',
            shortLabel: 'Kurum',
            icon: <CalendarClock className="w-4 h-4 shrink-0" />,
            count: numGroups,
          },
        ]
      : []),
    ...(uiContext.canManageLeaveAndSwaps
      ? [
          {
            id: 'operations' as CanonicalAdminSection,
            label: 'İzin ve Becayiş Onayları',
            shortLabel: 'Onaylar',
            icon: <Repeat className="w-4 h-4 shrink-0" />,
            count:
              pendingLeaveRequests.length > 0
                ? pendingLeaveRequests.length
                : groupedCloudNotes.length,
            highlight: pendingLeaveRequests.length > 0,
          },
        ]
      : []),
    ...(uiContext.canManageSettings
      ? [
          {
            id: 'announcements' as CanonicalAdminSection,
            label: 'Duyuru ve Notlar',
            shortLabel: 'Duyurular',
            icon: <Megaphone className="w-4 h-4 shrink-0" />,
            count: activeUnitAnnouncements.length,
          },
        ]
      : []),
    ...(uiContext.canManageAdmins || uiContext.canViewHistory
      ? [
          {
            id: 'security_data' as CanonicalAdminSection,
            label: uiContext.canManageAdmins ? 'Yönetici & Yetki Geçmişi' : 'Yetki ve İşlem Geçmişi',
            shortLabel: 'Yetkiler',
            icon: <ShieldCheck className="w-4 h-4 shrink-0" />,
          },
        ]
      : []),
    ...(isSuperAdmin ? [{
      id: 'updates' as CanonicalAdminSection, label: 'Güncelleme Merkezi', shortLabel: 'Güncelleme',
      icon: <ShieldCheck className="w-4 h-4 shrink-0" />,
    }] : []),
    {
      id: 'app_settings',
      label: 'Uygulama Ayarları',
      shortLabel: 'Ayarlar',
      icon: <Settings2 className="w-4 h-4 shrink-0" />,
    },
  ];

  const sectionTitleMap: Record<CanonicalAdminSection, string> = {
    overview: 'Genel Bakış',
    staff: 'Personel ve Gruplar',
    shifts: 'Vardiya Sistemi',
    operations: 'Nöbet İşlemleri',
    announcements: 'Duyuru ve Notlar',
    security_data: 'Veri ve Güvenlik',
    updates: 'Güncelleme Merkezi',
    app_settings: 'Uygulama Ayarları',
  };

  const isUnitConfigSection = adminSection === 'staff' || adminSection === 'shifts';

  const showSaveFooter =
    Boolean(currentUser && isAuthorizedAdmin) &&
    // Güncelleme Merkezi'nin kendi "yayınla" düğmeleri var: çizelge taslağınınki karışıklık yaratır.
    adminSection !== 'updates' &&
    !(adminSection === 'staff' && staffSubTab === 'accounts') &&
    (isUnitConfigSection || hasUnsavedUnitChanges);

  const activeBreadcrumbLabel = isDraftMode
    ? 'Yeni Kurum Taslağı'
    : editingUnitDoc?.name || unitName;

  const handleSelectSection = (sec: CanonicalAdminSection) => {
    setAdminSection(sec);
    onSectionChange?.(sec);
  };

  const renderSidebarNavigation = () => (
    <div className="flex flex-col h-full">
      {/* Compact Brand + Active Institution Selector */}
      <div className={`p-3.5 border-b space-y-2.5 shrink-0 ${borderHairline}`}>
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-rose-600 text-white font-black font-['Outfit',sans-serif] text-xs flex items-center justify-center shrink-0 shadow-xs">
              112
            </div>
            <div className="min-w-0">
              <div className="text-xs font-extrabold font-['Outfit',sans-serif] tracking-tight truncate">
                Vardiya 112
              </div>
              <div className={`text-[10px] truncate ${mutedText}`}>Yönetim Merkezi</div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => handleRequestSwitchUnit('__NEW__')}
            className="h-8 px-2.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-bold inline-flex items-center gap-1 transition-colors cursor-pointer shrink-0 whitespace-nowrap shadow-xs"
            title="Yeni Kurum Oluştur"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Yeni</span>
          </button>
        </div>

        <select
          aria-label="Aktif Kurum Seçimi"
          value={editingUnitId || '__NEW__'}
          onChange={(e) => handleRequestSwitchUnit(e.target.value)}
          className={`w-full h-10 px-2.5 rounded-xl border text-xs font-semibold outline-none truncate cursor-pointer transition-colors ${
            isLight
              ? 'bg-slate-50 border-slate-200 text-slate-900 focus:border-rose-500'
              : 'bg-[#090D16] border-slate-800 text-slate-100 focus:border-rose-500'
          }`}
        >
          {(!editingUnitId || isCreatingNewDraft) && (
            <option value="__NEW__">+ Yeni Kurum Taslağı</option>
          )}
          {allUnits.map((u) => (
            <option key={u.id} value={u.id}>
              {u.city} · {u.name}
            </option>
          ))}
        </select>
      </div>

      {/* Strictly 7 Unified Categories */}
      <nav
        aria-label="Yönetici Paneli Kategorileri"
        className="flex-1 overflow-y-auto p-3 space-y-1"
      >
        {sidebarNavItems.map((item) => {
          const isActive = adminSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleSelectSection(item.id)}
              className={`w-full min-h-[44px] px-3 py-2 rounded-xl text-xs font-semibold flex items-center justify-between gap-2 transition-colors cursor-pointer border ${
                isActive
                  ? isLight
                    ? 'bg-rose-50 border-rose-200 text-rose-700 shadow-2xs'
                    : 'bg-rose-500/15 border-rose-500/35 text-rose-300'
                  : isLight
                  ? 'border-transparent text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                  : 'border-transparent text-slate-400 hover:bg-slate-800/60 hover:text-slate-100'
              }`}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <span className={isActive ? 'text-rose-500' : mutedText}>{item.icon}</span>
                <span className="truncate">{item.label}</span>
              </span>
              {typeof item.count === 'number' && (
                <span
                  className={`text-[11px] font-mono tabular-nums shrink-0 ${
                    item.highlight
                      ? 'px-1.5 py-0.5 rounded-md bg-rose-600 text-white font-bold'
                      : isActive
                      ? 'font-bold text-rose-500'
                      : 'opacity-65'
                  }`}
                >
                  {item.count}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Compact Session Footer (Zero duplicate settings links) */}
      <div className={`p-3 border-t space-y-2 shrink-0 ${borderHairline}`}>
        <div className="px-1 min-w-0">
          <div className="text-xs font-bold truncate">
            {isPreviewingAdmin
              ? previewAdminOverride?.displayName || 'Yönetici Önizleme'
              : currentUser?.displayName || 'Yetkili Yönetici'}
          </div>
          <div className={`text-[10px] truncate ${mutedText}`}>
            {isSuperAdmin
              ? 'Ana Yönetici'
              : myAdminDoc?.adminRole
              ? getAdminRoleMeta(myAdminDoc.adminRole).shortLabel
              : 'Yetkili Kurum İdari Büro Sorumlusu'}
          </div>
        </div>
        {onOpenPersonnelPanelPicker && (
          <button
            type="button"
            onClick={onOpenPersonnelPanelPicker}
            className={`w-full h-9 px-2.5 rounded-xl border text-[11px] font-bold flex items-center justify-center gap-1.5 transition cursor-pointer whitespace-nowrap ${
              canPreviewAdminPanels
                ? isLight
                  ? 'bg-amber-50 hover:bg-amber-100 border-amber-200 text-amber-800'
                  : 'bg-amber-950/45 hover:bg-amber-900/55 border-amber-500/35 text-amber-300'
                : isLight
                ? 'bg-indigo-50 hover:bg-indigo-100 border-indigo-200 text-indigo-700'
                : 'bg-indigo-950/45 hover:bg-indigo-900/55 border-indigo-500/35 text-indigo-300'
            }`}
            title={
              canPreviewAdminPanels
                ? 'Yönetici ve Personel Panellerini Önizle'
                : 'Kayıtlı Personel Bireysel Paneline Gir'
            }
          >
            <Eye className="w-3.5 h-3.5 shrink-0" />
            <span>{canPreviewAdminPanels ? 'Panel Önizle' : 'Personel Paneline Gir'}</span>
          </button>
        )}
        {onSwitchToPersonnelMode && (
          <button
            type="button"
            onClick={onSwitchToPersonnelMode}
            className={`w-full h-9 px-2.5 rounded-xl border text-[11px] font-bold flex items-center justify-center gap-1.5 transition cursor-pointer whitespace-nowrap ${
              isLight
                ? 'bg-sky-50 hover:bg-sky-100 border-sky-200 text-sky-700'
                : 'bg-sky-950/40 hover:bg-sky-900/50 border-sky-500/35 text-sky-300'
            }`}
            title="Personel Ekranına Geç"
          >
            <Users className="w-3.5 h-3.5 shrink-0" />
            <span>Personel Ekranına Geç</span>
          </button>
        )}
        <div className="flex items-center">
          <button
            type="button"
            onClick={() => void signOutBureau()}
            className={`w-full h-9 px-2.5 rounded-xl border text-[11px] font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer whitespace-nowrap ${
              isLight
                ? 'bg-rose-50 hover:bg-rose-100 border-rose-200 text-rose-600'
                : 'bg-rose-950/40 hover:bg-rose-900/50 border-rose-500/30 text-rose-400'
            }`}
            title="Oturumu Kapat"
          >
            <LogOut className="w-3.5 h-3.5 shrink-0" />
            <span>Oturumu Kapat</span>
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div
      data-no-swipe="true"
      onClick={embeddedInWorkspace ? undefined : handleRequestClose}
      className={
        embeddedInWorkspace
          ? `flex-1 w-full min-h-0 flex flex-col overflow-hidden relative ${surfaceBg}`
          : 'fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-1.5 sm:p-4 animate-fade-in'
      }
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={
          embeddedInWorkspace
            ? `flex-1 w-full min-h-0 flex flex-col overflow-hidden relative ${surfaceBg}`
            : `w-full max-w-6xl h-[94vh] sm:h-[90vh] rounded-2xl border shadow-2xl flex flex-col overflow-hidden relative ${surfaceBg} ${borderHairline}`
        }
      >
        {/* AUTH GATE: NOT SIGNED IN OR UNAUTHORIZED */}
        {!currentUser ? (
          <>
            <header
              className={`flex items-center justify-between gap-4 px-4 sm:px-5 py-3 border-b shrink-0 ${
                isLight ? 'bg-white border-slate-200' : 'bg-[#0d1320] border-slate-800'
              }`}
            >
              <div>
                <h2 className="text-sm sm:text-base font-bold tracking-tight">Yönetici Paneli</h2>
                <p className={`text-xs ${mutedText}`}>Kurum vardiya sunucusu ve çizelge yönetimi</p>
              </div>
              <button
                type="button"
                onClick={onClose}
                className={`w-10 h-10 rounded-xl border flex items-center justify-center transition cursor-pointer shrink-0 ${
                  isLight
                    ? 'bg-slate-100 hover:bg-slate-200 border-slate-200 text-slate-700'
                    : 'bg-slate-800/80 hover:bg-slate-700 border-slate-700 text-slate-300'
                }`}
                aria-label="Kapat"
              >
                <X className="w-4 h-4" />
              </button>
            </header>
            <div className="flex-1 overflow-y-auto p-4 sm:p-6 flex items-center justify-center">
              <div className="w-full max-w-md space-y-4">
                {authError && (
                  <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-400 text-xs font-medium flex items-center justify-between gap-2">
                    <span>{authError}</span>
                    <button
                      type="button"
                      onClick={() => setAuthError('')}
                      aria-label="Hata mesajını kapat"
                      className="p-1 hover:opacity-80 cursor-pointer shrink-0"
                    >
                      <X className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                )}
                <VardiyaGoogleAuthCard isLight={isLight} onError={(msg) => setAuthError(msg)} />
                {onOpenFirstLaunchScreen && (
                  <div className="text-center">
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenFirstLaunchScreen();
                      }}
                      className={`text-xs font-semibold underline cursor-pointer ${mutedText}`}
                    >
                      Giriş ekranına dön
                    </button>
                  </div>
                )}
              </div>
            </div>
          </>
        ) : !isAuthorizedAdmin ? (
          <>
            <header
              className={`flex items-center justify-between gap-4 px-4 sm:px-5 py-3 border-b shrink-0 ${
                isLight ? 'bg-white border-slate-200' : 'bg-[#0d1320] border-slate-800'
              }`}
            >
              <h2 className="text-sm sm:text-base font-bold tracking-tight">Yönetici Paneli</h2>
              <button
                type="button"
                onClick={onClose}
                className={`w-10 h-10 rounded-xl border flex items-center justify-center transition cursor-pointer shrink-0 ${
                  isLight
                    ? 'bg-slate-100 hover:bg-slate-200 border-slate-200 text-slate-700'
                    : 'bg-slate-800/80 hover:bg-slate-700 border-slate-700 text-slate-300'
                }`}
                aria-label="Kapat"
              >
                <X className="w-4 h-4" />
              </button>
            </header>
            <div className="flex-1 overflow-y-auto p-6 flex items-center justify-center">
              <div
                className={`w-full max-w-md p-6 rounded-2xl border text-center space-y-4 ${subtleCardBg}`}
              >
                <div className="w-12 h-12 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-500 flex items-center justify-center mx-auto">
                  <ShieldCheck className="w-6 h-6" />
                </div>
                <div className="space-y-1.5">
                  <h3 className="text-base font-bold">Yönetici Yetkisi Bulunamadı</h3>
                  <p className={`text-xs leading-relaxed ${mutedText}`}>
                    Giriş yapılan hesap: <strong className="font-mono">{currentUser.email}</strong>.
                    <br />
                    Kurum verilerini yönetebilmek için hesabınızın Ana Yönetici tarafından Yetkili
                    Kurum Adminleri listesine eklenmesi gerekir.
                  </p>
                </div>
                <div className="flex flex-col sm:flex-row items-center justify-center gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => void signOutBureau()}
                    className={`w-full sm:w-auto h-10 px-4 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer whitespace-nowrap ${
                      isLight
                        ? 'bg-white hover:bg-slate-100 border-slate-300 text-slate-700'
                        : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-200'
                    }`}
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Oturumu Kapat</span>
                  </button>
                </div>
              </div>
            </div>
          </>
        ) : (
          /* AUTHORIZED CONTROL CENTER WORKSPACE: DESKTOP SIDEBAR + MAIN PANEL */
          <div className="flex-1 min-h-0 flex overflow-hidden relative">
            {/* STANDALONE MODAL LEFT SIDEBAR (Tablet md+ & Desktop; hidden when already inside AdminWorkspaceShell) */}
            {!embeddedInWorkspace && (
              <aside className={`hidden md:flex md:flex-col w-56 xl:w-64 shrink-0 border-r ${sidebarBg}`}>
                {renderSidebarNavigation()}
              </aside>
            )}

            {/* RIGHT MAIN WORKSPACE */}
            <div className="flex-1 min-w-0 flex flex-col overflow-hidden">
              {/* COMPACT CONTEXTUAL TOP HEADER (Standalone modal mode only; AdminWorkspaceShell renders its own unified top bar) */}
              {!embeddedInWorkspace && (
              <header
                className={`px-3.5 sm:px-5 py-3 border-b flex items-center justify-between gap-2.5 shrink-0 ${
                  isLight
                    ? 'bg-white border-slate-200/90'
                    : 'bg-[#0D1322] border-slate-800/90'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-sm sm:text-base font-bold font-['Outfit',sans-serif] tracking-tight min-w-0">
                      <button
                        type="button"
                        onClick={() => handleSelectSection('overview')}
                        className={`shrink-0 transition-colors cursor-pointer ${
                          adminSection === 'overview'
                            ? ''
                            : `${mutedText} hover:text-rose-500 font-semibold`
                        }`}
                      >
                        Yönetim Merkezi
                      </button>
                      {adminSection !== 'overview' && (
                        <>
                          <span className={`font-normal shrink-0 ${mutedText}`} aria-hidden="true">
                            /
                          </span>
                          <span className="truncate">{sectionTitleMap[adminSection]}</span>
                        </>
                      )}
                    </div>
                    <div
                      className={`text-[11px] flex items-center gap-1.5 truncate font-mono tabular-nums mt-0.5 ${mutedText}`}
                    >
                      <span className="truncate font-sans font-semibold">{activeBreadcrumbLabel}</span>
                      <span aria-hidden="true">·</span>
                      <span>{numGroups} Grup</span>
                      <span aria-hidden="true">·</span>
                      <span>{totalPersonnelCount} Personel</span>
                      {hasUnsavedUnitChanges && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-sans text-amber-500 font-bold whitespace-nowrap">
                            Kaydedilmedi
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {activeUnit && !isDraftMode && (
                    <button
                      type="button"
                      onClick={() => {
                        if (hasUnsavedUnitChanges) {
                          handleRequestClose();
                        } else {
                          onClose();
                          onOpenRosterTable();
                        }
                      }}
                      className="hidden sm:inline-flex min-h-[40px] px-3.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 shadow-xs"
                    >
                      <FileSpreadsheet className="w-4 h-4 shrink-0" />
                      <span>Çizelge</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleRequestClose}
                    className={`w-10 h-10 rounded-xl border flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
                      isLight
                        ? 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-700'
                        : 'bg-[#090D16] hover:bg-slate-800 border-slate-800 text-slate-300'
                    }`}
                    aria-label="Kapat"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </header>
              )}

              {/* MOBILE-ONLY UNIFIED TOP COMMAND & INSTITUTION BAR (< 768px) */}
              <div
                className={`md:hidden px-2.5 py-1.5 border-b flex items-center gap-1.5 shrink-0 overflow-hidden ${
                  isLight ? 'bg-white border-slate-200/90' : 'bg-[#0D1322] border-slate-800/90'
                }`}
              >
                <div className="flex items-center gap-1.5 min-w-0 flex-1 overflow-hidden">
                  <Building2 className="w-4 h-4 text-rose-500 shrink-0" aria-hidden="true" />
                  <select
                    aria-label="Aktif Kurum Seçimi"
                    value={editingUnitId || '__NEW__'}
                    onChange={(e) => handleRequestSwitchUnit(e.target.value)}
                    className={`w-full min-w-0 h-9 px-2 rounded-xl border text-xs font-bold outline-none truncate cursor-pointer transition-colors ${
                      isLight
                        ? 'bg-slate-50 border-slate-200 text-slate-900 focus:border-rose-500'
                        : 'bg-[#090D16] border-slate-800 text-slate-100 focus:border-rose-500'
                    }`}
                  >
                    {(!editingUnitId || isCreatingNewDraft) && (
                      <option value="__NEW__">+ Yeni Kurum Taslağı</option>
                    )}
                    {allUnits.map((u) => {
                      const meta = getInstitutionMeta(u.institutionType);
                      return (
                        <option key={u.id} value={u.id}>
                          [{meta.shortLabel}] {u.name} ({u.city})
                        </option>
                      );
                    })}
                  </select>
                </div>

                <button
                  type="button"
                  onClick={() => handleRequestSwitchUnit('__NEW__')}
                  className={`w-9 h-9 sm:w-auto sm:px-2.5 rounded-xl border text-[11px] font-bold inline-flex items-center justify-center gap-1 transition-colors cursor-pointer shrink-0 whitespace-nowrap ${
                    isLight
                      ? 'bg-slate-100 hover:bg-slate-200 border-slate-200 text-slate-800'
                      : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-white'
                  }`}
                  title="Yeni Kurum Oluştur"
                  aria-label="Yeni Kurum Oluştur"
                >
                  <Plus className="w-4 h-4 shrink-0" />
                  <span className="hidden sm:inline">Yeni</span>
                </button>

                {onOpenPersonnelPanelPicker && (
                  <button
                    type="button"
                    onClick={onOpenPersonnelPanelPicker}
                    className={`w-9 h-9 sm:w-auto sm:px-2.5 rounded-xl border text-[11px] font-bold inline-flex items-center justify-center gap-1 transition-colors cursor-pointer shrink-0 whitespace-nowrap ${
                      canPreviewAdminPanels
                        ? isLight
                          ? 'bg-amber-50 hover:bg-amber-100 border-amber-200 text-amber-800'
                          : 'bg-amber-500/15 hover:bg-amber-500/25 border-amber-500/35 text-amber-300'
                        : isLight
                        ? 'bg-sky-50 hover:bg-sky-100 border-sky-200 text-sky-700'
                        : 'bg-sky-500/15 hover:bg-sky-500/25 border-sky-500/35 text-sky-300'
                    }`}
                    title={
                      canPreviewAdminPanels
                        ? 'Yönetici ve Personel Panellerini Önizle'
                        : 'Kayıtlı Personel Bireysel Paneline Gir'
                    }
                    aria-label={canPreviewAdminPanels ? 'Panel Önizle' : 'Personel Paneline Gir'}
                  >
                    <Eye className="w-4 h-4 shrink-0" />
                    <span className="hidden sm:inline">
                      {canPreviewAdminPanels ? 'Önizle' : 'Paneller'}
                    </span>
                  </button>
                )}

                {!embeddedInWorkspace && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        if (hasUnsavedUnitChanges) {
                          handleRequestClose();
                        } else {
                          onClose();
                          onOpenRosterTable();
                        }
                      }}
                      className="w-9 h-9 sm:w-auto sm:px-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-bold inline-flex items-center justify-center gap-1 transition-colors cursor-pointer shrink-0 whitespace-nowrap"
                      title="Nöbet Çizelgesi"
                      aria-label="Nöbet Çizelgesi"
                    >
                      <FileSpreadsheet className="w-4 h-4 shrink-0" />
                      <span className="hidden sm:inline">Çizelge</span>
                    </button>

                    {onSwitchToPersonnelMode && (
                      <button
                        type="button"
                        onClick={onSwitchToPersonnelMode}
                        className={`w-9 h-9 sm:w-auto sm:px-2.5 rounded-xl border text-[11px] font-bold inline-flex items-center justify-center gap-1 transition-colors cursor-pointer shrink-0 whitespace-nowrap ${
                          isLight
                            ? 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-700'
                            : 'bg-slate-800/80 hover:bg-slate-700 border-slate-700 text-slate-200'
                        }`}
                        title="Personel Ekranına Geç"
                        aria-label="Personel Ekranına Geç"
                      >
                        <Users className="w-4 h-4 shrink-0" />
                        <span className="hidden sm:inline">Personel</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => void signOutBureau()}
                      className={`w-9 h-9 rounded-xl border flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
                        isLight
                          ? 'bg-rose-50 hover:bg-rose-100 border-rose-200 text-rose-600'
                          : 'bg-rose-950/40 hover:bg-rose-900/50 border-rose-500/30 text-rose-400'
                      }`}
                      title="Oturumu Kapat"
                      aria-label="Oturumu Kapat"
                    >
                      <LogOut className="w-4 h-4" />
                    </button>
                  </>
                )}
              </div>

              {/* MOBILE-ONLY WRAPPED CATEGORY BAR (Only in standalone modal mode; embedded workspace uses persistent bottom nav + Daha Fazla sheet) */}
              {!embeddedInWorkspace && (
                <div
                  className={`md:hidden px-2.5 py-1.5 border-b shrink-0 ${
                    isLight ? 'bg-slate-50/95 border-slate-200/90' : 'bg-[#090D16] border-slate-800/90'
                  }`}
                >
                  <div className="max-w-md mx-auto flex flex-wrap items-center justify-center gap-1">
                    {sidebarNavItems.map((item) => {
                      const isActive = adminSection === item.id;
                      return (
                        <button
                          key={`mob-${item.id}`}
                          type="button"
                          onClick={() => handleSelectSection(item.id)}
                          className={`min-h-[34px] px-2 py-1 rounded-xl text-[11px] font-bold flex items-center justify-center gap-1 border transition-colors cursor-pointer leading-tight text-center ${
                            isActive
                              ? 'bg-rose-600 border-rose-500 text-white shadow-xs'
                              : isLight
                              ? 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                              : 'bg-[#0F172A] border-slate-800 text-slate-200 hover:bg-slate-800'
                          }`}
                        >
                          <span>{item.shortLabel}</span>
                          {item.highlight && typeof item.count === 'number' && (
                            <span
                              className={`text-[9.5px] font-mono tabular-nums font-bold px-1.5 rounded shrink-0 ${
                                isActive ? 'bg-white/20 text-white' : 'bg-rose-600 text-white'
                              }`}
                            >
                              {item.count}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* MAIN CONTENT PANEL (Compact low-scroll layout across all sections) */}
              <div
                role="tabpanel"
                className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden p-2.5 sm:p-5 xl:px-8 xl:py-6"
              >
                <div className="w-full max-w-[1320px] mx-auto space-y-2.5 sm:space-y-4">
                {/* Inline Validation / Error Banner */}
                {authError && (
                  <div
                    role="alert"
                    className={`p-3 rounded-xl border text-xs font-semibold flex items-center justify-between gap-2.5 ${
                      isLight
                        ? 'bg-rose-50 border-rose-300 text-rose-800'
                        : 'bg-rose-950/35 border-rose-500/40 text-rose-300'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <AlertTriangle className="w-4 h-4 text-rose-500 shrink-0" />
                      <span className="leading-snug">{authError}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setAuthError('')}
                      aria-label="Hata mesajını kapat"
                      className="w-8 h-8 rounded-lg inline-flex items-center justify-center hover:bg-rose-500/15 cursor-pointer shrink-0"
                    >
                      <X className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>
                )}

                {/* NEW INSTITUTION GUIDED STEPPER (Only shown while creating a new draft) */}
                {isDraftMode && isUnitConfigSection && (
                  <div
                    className={`p-3 rounded-2xl border space-y-2 ${
                      isLight
                        ? 'bg-rose-50/75 border-rose-200'
                        : 'bg-rose-950/20 border-rose-500/30'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div
                        className={`text-xs font-bold ${
                          isLight ? 'text-rose-700' : 'text-rose-300'
                        }`}
                      >
                        Yeni Kurum Kurulumu · Boş personel listesiyle başlar
                      </div>
                      {allUnits.length > 0 && (
                        <button
                          type="button"
                          onClick={handleDiscardChanges}
                          className={`text-xs font-semibold hover:underline cursor-pointer ${mutedText}`}
                        >
                          Taslağı İptal Et
                        </button>
                      )}
                    </div>
                    <div
                      className={`grid grid-cols-2 ${
                        isSecurityUnit ? 'sm:grid-cols-3' : 'sm:grid-cols-4'
                      } gap-1.5 sm:gap-2`}
                    >
                      {[
                        {
                          key: 'identity' as AdminSection,
                          step: '1. Kimlik',
                          active:
                            adminSection === 'shifts' &&
                            shiftsSubTab === 'institution' &&
                            institutionSubView === 'identity',
                        },
                        {
                          key: 'shift_system' as AdminSection,
                          step: '2. Vardiya',
                          active: adminSection === 'shifts' && shiftsSubTab === 'rules',
                        },
                        ...(!isSecurityUnit
                          ? [
                              {
                                key: 'reference' as AdminSection,
                                step: '3. Referans',
                                active: adminSection === 'shifts' && shiftsSubTab === 'reference',
                              },
                            ]
                          : []),
                        {
                          key: 'personnel' as AdminSection,
                          step: `${isSecurityUnit ? '3' : '4'}. Personel (${totalPersonnelCount})`,
                          active: adminSection === 'staff' && staffSubTab === 'personnel',
                        },
                      ].map((st) => (
                        <button
                          key={st.key}
                          type="button"
                          onClick={() => navigateToSection(st.key)}
                          className={`min-h-[38px] sm:min-h-[40px] px-2 py-1 rounded-xl text-[11px] sm:text-xs font-bold transition-colors cursor-pointer text-center leading-tight ${
                            st.active
                              ? 'bg-rose-600 text-white shadow-xs'
                              : isLight
                              ? 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
                              : 'bg-[#0F172A] border border-slate-800 text-slate-300 hover:bg-slate-800'
                          }`}
                        >
                          {st.step}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* CATEGORY B INTERNAL SEGMENTED BAR: PERSONEL VE GRUPLAR */}
                {adminSection === 'staff' && (
                  <div
                    className={`p-1 rounded-xl border grid ${isSuperAdmin ? 'grid-cols-3' : 'grid-cols-2'} gap-1 max-w-xl mx-auto md:mx-0 ${
                      isLight
                        ? 'bg-slate-100 border-slate-200'
                        : 'bg-[#0F172A] border-slate-800/90'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setStaffSubTab('personnel')}
                      className={`min-h-[38px] sm:min-h-[42px] px-2 sm:px-3 py-1 rounded-lg text-[11px] sm:text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer text-center leading-tight ${
                        staffSubTab === 'personnel'
                          ? isLight
                            ? 'bg-white text-rose-700 shadow-xs'
                            : 'bg-rose-600 text-white shadow-xs'
                          : `${mutedText} hover:text-slate-900 dark:hover:text-slate-100`
                      }`}
                    >
                      <Users className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">
                        {isSuperAdmin ? 'Liste' : 'Personel Listesi'} (
                        <span className="font-mono tabular-nums">{totalPersonnelCount}</span>)
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setStaffSubTab('groups')}
                      className={`min-h-[38px] sm:min-h-[42px] px-2 sm:px-3 py-1 rounded-lg text-[11px] sm:text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer text-center leading-tight ${
                        staffSubTab === 'groups'
                          ? isLight
                            ? 'bg-white text-rose-700 shadow-xs'
                            : 'bg-rose-600 text-white shadow-xs'
                          : `${mutedText} hover:text-slate-900 dark:hover:text-slate-100`
                      }`}
                    >
                      <Layers className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">
                        {isSuperAdmin ? 'Gruplar' : 'Grup Yapısı'} (<span className="font-mono tabular-nums">{numGroups}</span>)
                      </span>
                    </button>
                    {isSuperAdmin && (
                      <button
                        type="button"
                        onClick={() => setStaffSubTab('accounts')}
                        className={`min-h-[38px] sm:min-h-[42px] px-2 sm:px-3 py-1 rounded-lg text-[11px] sm:text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer text-center leading-tight ${
                          staffSubTab === 'accounts'
                            ? isLight
                              ? 'bg-white text-rose-700 shadow-xs'
                              : 'bg-rose-600 text-white shadow-xs'
                            : `${mutedText} hover:text-slate-900 dark:hover:text-slate-100`
                        }`}
                      >
                        <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">
                          Hesaplar
                          {access.pendingCount > 0 && (
                            <> (<span className="font-mono tabular-nums">{access.pendingCount}</span>)</>
                          )}
                        </span>
                      </button>
                    )}
                  </div>
                )}

                {/* CATEGORY C INTERNAL SEGMENTED BAR: VARDİYA SİSTEMİ */}
                {adminSection === 'shifts' && (
                  <div className="space-y-2">
                    <div
                      className={`p-1 rounded-xl border grid ${
                        isSecurityUnit ? 'grid-cols-2' : 'grid-cols-3'
                      } gap-1 max-w-2xl mx-auto md:mx-0 ${
                        isLight
                          ? 'bg-slate-100 border-slate-200'
                          : 'bg-[#0F172A] border-slate-800/90'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setShiftsSubTab('rules')}
                        className={`min-h-[38px] sm:min-h-[42px] px-1.5 sm:px-2.5 py-1 rounded-lg text-[11px] sm:text-xs font-bold transition-colors cursor-pointer text-center leading-tight ${
                          shiftsSubTab === 'rules'
                            ? isLight
                              ? 'bg-white text-rose-700 shadow-xs'
                              : 'bg-rose-600 text-white shadow-xs'
                            : `${mutedText} hover:text-slate-900 dark:hover:text-slate-100`
                        }`}
                      >
                        Vardiya ve Saatler
                      </button>
                      {!isSecurityUnit && (
                        <button
                          type="button"
                          onClick={() => setShiftsSubTab('reference')}
                          className={`min-h-[38px] sm:min-h-[42px] px-1.5 sm:px-2.5 py-1 rounded-lg text-[11px] sm:text-xs font-bold transition-colors cursor-pointer text-center leading-tight ${
                            shiftsSubTab === 'reference'
                              ? isLight
                                ? 'bg-white text-rose-700 shadow-xs'
                                : 'bg-rose-600 text-white shadow-xs'
                              : `${mutedText} hover:text-slate-900 dark:hover:text-slate-100`
                          }`}
                        >
                          Referans ve Döngü
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setShiftsSubTab('institution')}
                        className={`min-h-[38px] sm:min-h-[42px] px-1.5 sm:px-2.5 py-1 rounded-lg text-[11px] sm:text-xs font-bold transition-colors cursor-pointer text-center leading-tight ${
                          shiftsSubTab === 'institution'
                            ? isLight
                              ? 'bg-white text-rose-700 shadow-xs'
                              : 'bg-rose-600 text-white shadow-xs'
                            : `${mutedText} hover:text-slate-900 dark:hover:text-slate-100`
                        }`}
                      >
                        Kurumlar ve Kimlik
                      </button>
                    </div>

                    {shiftsSubTab === 'institution' && (
                      <div className="grid grid-cols-2 sm:flex sm:items-center gap-1.5 sm:gap-2">
                        <button
                          type="button"
                          onClick={() => setInstitutionSubView('identity')}
                          className={`min-h-[36px] sm:min-h-[38px] px-2.5 sm:px-3.5 rounded-xl border text-[11px] sm:text-xs font-bold transition-colors cursor-pointer text-center ${
                            institutionSubView === 'identity'
                              ? isLight
                                ? 'bg-rose-50 border-rose-300 text-rose-700'
                                : 'bg-rose-500/15 border-rose-500/40 text-rose-300'
                              : isLight
                              ? 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                              : 'bg-[#0F172A] border-slate-800 text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          Aktif Kurum Kimliği
                        </button>
                        <button
                          type="button"
                          onClick={() => setInstitutionSubView('directory')}
                          className={`min-h-[36px] sm:min-h-[38px] px-2.5 sm:px-3.5 rounded-xl border text-[11px] sm:text-xs font-bold transition-colors cursor-pointer tabular-nums text-center ${
                            institutionSubView === 'directory'
                              ? isLight
                                ? 'bg-rose-50 border-rose-300 text-rose-700'
                                : 'bg-rose-500/15 border-rose-500/40 text-rose-300'
                              : isLight
                              ? 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                              : 'bg-[#0F172A] border-slate-800 text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          Kayıtlı Kurumlar (<span className="font-mono">{allUnits.length}</span>)
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {/* =========================================================
                    CATEGORY A: GENEL BAKIŞ (CONTROL CENTER OVERVIEW)
                   ========================================================= */}
                {adminSection === 'overview' && (
                  <AdminOverviewSection
                    isLight={isLight}
                    adminDisplayName={currentUser?.displayName || 'Yönetici'}
                    isSuperAdmin={isSuperAdmin}
                    myAdminDoc={myAdminDoc}
                    userEmail={currentUser?.email}
                    userUid={currentUser?.uid}
                    activeAssignmentId={activeAssignmentIdState}
                    onSwitchAssignment={handleAssignmentSwitch}
                    editingUnitDoc={editingUnitDoc}
                    unitName={unitName}
                    unitCity={unitCity}
                    unitCode={unitCode}
                    allUnits={allUnits}
                    allUnitsCount={allUnits.length}
                    numGroups={numGroups}
                    emptyGroupsCount={emptyGroupsCount}
                    totalPersonnelCount={totalPersonnelCount}
                    hasUnsavedUnitChanges={hasUnsavedUnitChanges}
                    draftSettings={draftPreviewSettings}
                    refDate={refDate}
                    refGroupName={groupNames[refGroupIdx] || `${refGroupIdx + 1}. Grup`}
                    refType={refType}
                    liveDuty={liveDutySummary}
                    pendingLeaveRequests={pendingLeaveRequests}
                    recentCloudNotes={activeUnitCloudNotes}
                    recentAnnouncements={activeUnitAnnouncements}
                    onSelectUnit={(unitId) => handleRequestSwitchUnit(unitId)}
                    onOpenRosterTable={() => {
                      if (hasUnsavedUnitChanges) {
                        handleRequestClose();
                      } else {
                        if (!embeddedInWorkspace) {
                          onClose();
                        }
                        onOpenRosterTable();
                      }
                    }}
                    onNavigate={(target: OverviewTargetSection, subTab?: string) =>
                      navigateToSection(target, subTab)
                    }
                  />
                )}

                {/* =========================================================
                    CATEGORY C-3B: KAYITLI KURUMLAR (INSIDE VARDİYA SİSTEMİ > KURUMLAR)
                   ========================================================= */}
                {adminSection === 'shifts' &&
                  shiftsSubTab === 'institution' &&
                  institutionSubView === 'directory' && (
                  <div className="space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                      <div className="min-w-0">
                        <h3 className="text-base sm:text-lg font-bold font-['Outfit',sans-serif]">
                          Kayıtlı Kurumlar
                        </h3>
                        <p className={`text-xs mt-0.5 truncate ${mutedText}`}>
                          Yönetmek istediğiniz kurumu seçin veya sıfırdan yeni bir kurum ekleyin.
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {onResyncFromServer && (
                          <button
                            type="button"
                            disabled={resyncingServer}
                            onClick={async () => {
                              setResyncingServer(true);
                              try {
                                await onResyncFromServer();
                              } finally {
                                setResyncingServer(false);
                              }
                            }}
                            className={`min-h-[40px] px-3.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap disabled:opacity-50 ${
                              isLight
                                ? 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                                : 'bg-[#0F172A] border-slate-800 text-slate-200 hover:bg-slate-800'
                            }`}
                          >
                            <RefreshCw
                              className={`w-3.5 h-3.5 ${resyncingServer ? 'animate-spin' : ''}`}
                            />
                            <span>{resyncingServer ? 'Yenileniyor...' : 'Yenile'}</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handlePrepareNewUnit()}
                          className="min-h-[40px] px-4 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shadow-xs"
                        >
                          <Plus className="w-4 h-4" />
                          <span>Yeni Kurum</span>
                        </button>
                      </div>
                    </div>

                    {/* Search & Category Filters */}
                    <div className="space-y-2.5">
                      <div className="relative">
                        <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="text"
                          value={searchQuery}
                          onChange={(e) => setSearchQuery(e.target.value)}
                          placeholder="İl, kurum adı veya kurum kodu ile ara..."
                          className={`${inputClass} pl-10`}
                        />
                      </div>

                      <div className="flex flex-wrap items-center justify-center sm:justify-start gap-1.5">
                        <button
                          type="button"
                          onClick={() => setFilterType('ALL')}
                          className={`min-h-[36px] px-3 py-1 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                            filterType === 'ALL'
                              ? 'bg-rose-600 border-rose-500 text-white shadow-xs'
                              : isLight
                              ? 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                              : 'bg-[#0F172A] border-slate-800 text-slate-300 hover:bg-slate-800'
                          }`}
                        >
                          Tümü (<span className="font-mono tabular-nums">{allUnits.length}</span>)
                        </button>
                        {allCategoryMetas
                          .filter((inst) =>
                            canAdminCreateInstitutionCategory(inst.id, myAdminDoc, isSuperAdmin)
                          )
                          .map((inst) => {
                            const count = allUnits.filter(
                              (u) => u.institutionType === inst.id
                            ).length;
                            const isPrimaryCategory = inst.group === 'acil';
                            if (count === 0 && !isPrimaryCategory && filterType !== inst.id) {
                              return null;
                            }
                            const isSelected = filterType === inst.id;
                            return (
                              <button
                                key={inst.id}
                                type="button"
                                onClick={() => setFilterType(inst.id)}
                                className={`min-h-[36px] px-3 rounded-xl text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 ${
                                  isSelected
                                    ? 'bg-rose-600 border-rose-500 text-white shadow-xs'
                                    : isLight
                                    ? 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                                    : 'bg-[#0F172A] border-slate-800 text-slate-300 hover:bg-slate-800'
                                }`}
                              >
                                <span>{inst.shortLabel}</span>
                                <span className="font-mono tabular-nums opacity-80">({count})</span>
                              </button>
                            );
                          })}
                      </div>
                    </div>

                    {/* Directory List */}
                    {filteredUnits.length === 0 ? (
                      <div
                        className={`p-8 rounded-2xl border text-center space-y-3 ${subtleCardBg}`}
                      >
                        <p className={`text-sm font-medium ${mutedText}`}>
                          Bu filtreye uygun kayıtlı kurum bulunamadı.
                        </p>
                        <button
                          type="button"
                          onClick={() =>
                            handlePrepareNewUnit(filterType !== 'ALL' ? filterType : undefined)
                          }
                          className="min-h-[44px] px-4 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                        >
                          <Plus className="w-4 h-4" />
                          <span>
                            {filterType !== 'ALL'
                              ? `Yeni ${getInstitutionMeta(filterType).shortLabel} Birimi Oluştur`
                              : 'Yeni Kurum Oluştur'}
                          </span>
                        </button>
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
                        {filteredUnits.map((u) => {
                          const meta = getInstitutionMeta(u.institutionType);
                          const isConnected = activeUnit?.id === u.id && !isDraftMode;
                          const unitPersonnelCount = (u.groupMembers || []).reduce((acc, raw) => {
                            const count = raw
                              .split(/[,;\n]+/)
                              .map((s) => s.trim())
                              .filter(Boolean).length;
                            return acc + count;
                          }, 0);

                          return (
                            <div
                              key={u.id}
                              className={`p-4 rounded-2xl border flex flex-col justify-between gap-3.5 transition-colors ${
                                isConnected
                                  ? isLight
                                    ? 'bg-emerald-50/60 border-emerald-300 shadow-xs'
                                    : 'bg-emerald-500/10 border-emerald-500/40'
                                  : isLight
                                  ? 'bg-white border-slate-200 hover:border-slate-300 shadow-xs'
                                  : 'bg-[#0F172A] border-slate-800/90 hover:border-slate-700'
                              }`}
                            >
                              <div className="min-w-0 space-y-1.5">
                                <div className="flex items-center justify-between gap-2 min-w-0">
                                  <h4 className="text-sm font-bold truncate">{u.name}</h4>
                                  {isConnected && (
                                    <span
                                      className={`px-2 py-0.5 rounded-md border text-[10px] font-bold whitespace-nowrap shrink-0 ${
                                        isLight
                                          ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                                          : 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300'
                                      }`}
                                    >
                                      Aktif
                                    </span>
                                  )}
                                </div>
                                <div
                                  className={`text-xs flex items-center gap-1.5 flex-wrap tabular-nums ${mutedText}`}
                                >
                                  <span>{meta.shortLabel}</span>
                                  <span aria-hidden="true">·</span>
                                  <span>{u.city}</span>
                                  <span aria-hidden="true">·</span>
                                  <span className="font-mono">{u.unitCode}</span>
                                  <span aria-hidden="true">·</span>
                                  <span className="font-mono">{u.numGroups} Grup</span>
                                  <span aria-hidden="true">·</span>
                                  <span className="font-mono">{unitPersonnelCount} Personel</span>
                                </div>
                              </div>

                              <div className="flex items-center gap-2 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setIsCreatingNewDraft(false);
                                    setEditingUnitId(u.id);
                                    onSelectActiveUnit(u, u.refGroupIdx);
                                    setInstitutionSubView('identity');
                                  }}
                                  className={`min-h-[40px] flex-1 px-3 rounded-xl border text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                                    isLight
                                      ? 'bg-white hover:bg-slate-100 border-slate-300 text-slate-700'
                                      : 'bg-[#090D16] hover:bg-slate-800 border-slate-700 text-slate-200'
                                  }`}
                                >
                                  Düzenle
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setIsCreatingNewDraft(false);
                                    setEditingUnitId(u.id);
                                    onSelectActiveUnit(u, u.refGroupIdx);
                                    onTriggerToast(
                                      `${u.name} Seçildi`,
                                      'Kurum çizelgesi ve yönetim verileri yüklendi.'
                                    );
                                  }}
                                  className={`min-h-[40px] flex-1 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                                    isConnected
                                      ? 'bg-emerald-600 text-white'
                                      : 'bg-rose-600 hover:bg-rose-500 text-white'
                                  }`}
                                >
                                  {isConnected ? (
                                    <>
                                      <Check className="w-3.5 h-3.5" />
                                      <span>Seçili</span>
                                    </>
                                  ) : (
                                    <span>Seç</span>
                                  )}
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                {/* =========================================================
                    CATEGORY C-3A: KURUM KİMLİĞİ (INSIDE VARDİYA SİSTEMİ > KURUMLAR)
                   ========================================================= */}
                {adminSection === 'shifts' &&
                  shiftsSubTab === 'institution' &&
                  institutionSubView === 'identity' && (
                  <div className="space-y-5">
                    <div className="flex items-start justify-between gap-3 flex-wrap">
                      <div>
                        <h3 className="text-base sm:text-lg font-bold font-['Outfit',sans-serif]">
                          {editingUnitDoc ? 'Kurum Kimlik Bilgileri' : '1. Yeni Kurum Kimliği'}
                        </h3>
                        <p className={`text-xs mt-0.5 ${mutedText}`}>
                          Kurumun adını, ilini, bağlantı kodunu ve birim türünü düzenleyin.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={handleAutoSuggestIdentity}
                        className={`min-h-[40px] px-3.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer shrink-0 whitespace-nowrap ${
                          isLight
                            ? 'bg-white hover:bg-rose-50 border-slate-200 text-slate-700 hover:text-rose-700 hover:border-rose-200'
                            : 'bg-[#0F172A] hover:bg-rose-500/15 border-slate-800 text-slate-200 hover:text-rose-300 hover:border-rose-500/35'
                        }`}
                        title="Seçili il ve kategoriye göre birim adı ve kodu öner"
                      >
                        <Sparkles className="w-3.5 h-3.5 text-rose-500" />
                        <span>Ad &amp; Kod Öner</span>
                      </button>
                    </div>

                    {/* Step 1: Primary Fields First (City, Name, Code) */}
                    <section className={`p-4 sm:p-5 rounded-2xl border space-y-4 ${subtleCardBg}`}>
                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
                        <div className="sm:col-span-4">
                          <label className={`${labelClass} flex items-center gap-1.5`}>
                            <MapPin className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                            <span>İl</span>
                          </label>
                          <select
                            value={unitCity}
                            onChange={(e) => {
                              const nextCity = e.target.value;
                              setUnitCity(nextCity);
                              if (!editingUnitId) {
                                const meta = getInstitutionMeta(unitType);
                                setUnitName(`${nextCity} ${meta.defaultUnitName}`);
                                setUnitCode(
                                  sanitizeUnitCode(`${nextCity}-${meta.shortLabel}-112`)
                                );
                              }
                            }}
                            className={inputClass}
                          >
                            {TURKISH_PROVINCES.map((p) => (
                              <option key={p.name} value={p.name}>
                                {p.name}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="sm:col-span-8">
                          <label className={`${labelClass} flex items-center gap-1.5`}>
                            <Building2 className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                            <span>Kurum / Birim Adı</span>
                          </label>
                          <input
                            type="text"
                            value={unitName}
                            onChange={(e) => setUnitName(e.target.value)}
                            maxLength={100}
                            placeholder={`Örn: ${unitCity} ${selectedCategoryMeta.defaultUnitName}`}
                            className={inputClass}
                          />
                        </div>

                        <div className="sm:col-span-12">
                          <label className={`${labelClass} flex items-center gap-1.5`}>
                            <Hash className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                            <span>Resmi Kurum Kodu</span>
                          </label>
                          <input
                            type="text"
                            value={unitCode}
                            onChange={(e) => setUnitCode(sanitizeUnitCode(e.target.value))}
                            maxLength={40}
                            placeholder="KUTAHYA-GUVENLIK-112"
                            className={`${inputClass} font-mono uppercase`}
                          />
                        </div>
                      </div>
                    </section>

                    {/* Step 2: Compact Categorized Institution Type Selector */}
                    <section className={`p-4 sm:p-5 rounded-2xl border space-y-4 ${subtleCardBg}`}>
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                        <div>
                          <h4 className="text-sm font-bold">Birim Kategorisi</h4>
                          <p className={`text-xs mt-0.5 ${mutedText}`}>
                            Seçili tür:{' '}
                            <strong className={isLight ? 'text-slate-900' : 'text-slate-100'}>
                              {selectedCategoryMeta.label}
                            </strong>
                          </p>
                        </div>

                        {/* Clean Segmented Switcher (scoped to admin's authorized categories) */}
                        <div
                          className={`inline-flex p-1 rounded-xl border gap-1 self-start sm:self-auto ${
                            isLight ? 'bg-slate-100 border-slate-200' : 'bg-[#090D16] border-slate-800'
                          }`}
                        >
                          {[
                            ...(acilCategoryMetas.length > 0
                              ? [{ id: 'acil' as IdentityCategoryTab, label: '112 AÇM Birimleri' }]
                              : []),
                            ...(destekCategoryMetas.length > 0
                              ? [{ id: 'destek' as IdentityCategoryTab, label: 'Destek' }]
                              : []),
                            ...(canUseCustomCategories
                              ? [{ id: 'custom' as IdentityCategoryTab, label: 'Özel Birim' }]
                              : []),
                          ].map((tab) => (
                            <button
                              key={tab.id}
                              type="button"
                              onClick={() => setIdentityCategoryTab(tab.id)}
                              className={`min-h-[36px] px-3 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                                identityCategoryTab === tab.id
                                  ? isLight
                                    ? 'bg-white text-rose-700 shadow-xs'
                                    : 'bg-rose-600 text-white'
                                  : mutedText
                              }`}
                            >
                              {tab.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      {identityCategoryTab === 'acil' && (
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                          {acilCategoryMetas.map((inst) => {
                            const isSelected = unitType === inst.id;
                            return (
                              <button
                                key={inst.id}
                                type="button"
                                onClick={() => applySelectedCategory(inst.id)}
                                className={`min-h-[44px] px-3 rounded-xl border text-left transition-colors cursor-pointer flex items-center gap-2 ${
                                  isSelected
                                    ? isLight
                                      ? 'bg-rose-50 border-rose-400 text-rose-900 shadow-xs'
                                      : 'bg-rose-500/15 border-rose-500 text-white'
                                    : isLight
                                    ? 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                                    : 'bg-[#090D16] border-slate-800 text-slate-200 hover:border-slate-700'
                                }`}
                              >
                                <span className="text-sm leading-none shrink-0" aria-hidden="true">
                                  {inst.emoji}
                                </span>
                                <span className="text-xs font-semibold truncate flex-1">
                                  {inst.shortLabel}
                                </span>
                                {isSelected && (
                                  <Check className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                                )}
                              </button>
                            );
                          })}
                        </div>
                      )}

                      {identityCategoryTab === 'destek' && (
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                          {destekCategoryMetas.map((inst) => {
                            const isSelected = unitType === inst.id;
                            return (
                              <button
                                key={inst.id}
                                type="button"
                                onClick={() => applySelectedCategory(inst.id)}
                                className={`min-h-[44px] px-3 rounded-xl border text-left transition-colors cursor-pointer flex items-center gap-2 ${
                                  isSelected
                                    ? isLight
                                      ? 'bg-rose-50 border-rose-400 text-rose-900 shadow-xs'
                                      : 'bg-rose-500/15 border-rose-500 text-white'
                                    : isLight
                                    ? 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                                    : 'bg-[#090D16] border-slate-800 text-slate-200 hover:border-slate-700'
                                }`}
                              >
                                <span className="text-sm leading-none shrink-0" aria-hidden="true">
                                  {inst.emoji}
                                </span>
                                <span className="text-xs font-semibold truncate flex-1">
                                  {inst.shortLabel}
                                </span>
                                {isSelected && (
                                  <Check className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                                )}
                              </button>
                            );
                          })}
                        </div>
                      )}

                      {identityCategoryTab === 'custom' && (
                        <div className="space-y-3">
                          {customCategoriesInUse.length > 0 && (
                            <div className="flex flex-wrap gap-2">
                              {customCategoriesInUse.map((customCat) => {
                                const isSelected = unitType === customCat;
                                return (
                                  <button
                                    key={customCat}
                                    type="button"
                                    onClick={() => applySelectedCategory(customCat)}
                                    className={`min-h-[40px] px-3 rounded-xl border text-xs font-semibold transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                                      isSelected
                                        ? isLight
                                          ? 'bg-rose-50 border-rose-400 text-rose-900'
                                          : 'bg-rose-500/15 border-rose-500 text-white'
                                        : isLight
                                        ? 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                                        : 'bg-[#090D16] border-slate-800 text-slate-200 hover:border-slate-700'
                                    }`}
                                  >
                                    <Tag className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                                    <span>{customCat}</span>
                                    {isSelected && (
                                      <Check className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                                    )}
                                  </button>
                                );
                              })}
                            </div>
                          )}

                          <div className="flex flex-col sm:flex-row gap-2">
                            <div className="relative flex-1">
                              <Tag
                                className={`w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none ${mutedText}`}
                              />
                              <input
                                type="text"
                                value={customCategoryDraft}
                                onChange={(e) => setCustomCategoryDraft(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    e.preventDefault();
                                    handleApplyCustomCategory();
                                  }
                                }}
                                maxLength={40}
                                placeholder="Örn: Özel Güvenlik, Bilgi İşlem, Elektrik Bakım, Şoför..."
                                className={`${inputClass} pl-10`}
                              />
                            </div>
                            <button
                              type="button"
                              onClick={handleApplyCustomCategory}
                              disabled={customCategoryDraft.trim().length < 2}
                              className="min-h-[44px] px-4 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-40 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                            >
                              <Plus className="w-4 h-4" />
                              <span>Uygula</span>
                            </button>
                          </div>
                        </div>
                      )}
                    </section>
                  </div>
                )}

                {/* =========================================================
                    SECTION 2B: DUYURULAR (DEDICATED ANNOUNCEMENTS WORKSPACE)
                   ========================================================= */}
                {adminSection === 'announcements' && (
                  <div className="space-y-5 animate-fade-in">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                      <div className="min-w-0">
                        <h3 className="text-base sm:text-lg font-bold font-['Outfit',sans-serif]">
                          Duyurular ve Acil Durum Notları
                        </h3>
                        <p className={`text-xs mt-0.5 ${mutedText}`}>
                          {editingUnitDoc
                            ? `${editingUnitDoc.name} (${editingUnitDoc.city}) personellerine anlık duyuru, acil bildirim ve resmi yazı gönderin.`
                            : 'Duyuru yayınlamak için önce bir kurum seçin veya yeni kurumu kaydedin.'}
                        </p>
                      </div>
                      {editingUnitDoc && (
                        <div className="flex items-center gap-2 shrink-0 flex-wrap">
                          <span
                            className={`px-2.5 py-1 rounded-lg border text-xs font-mono tabular-nums font-semibold ${
                              isLight
                                ? 'bg-white border-slate-200 text-slate-700'
                                : 'bg-[#0F172A] border-slate-800 text-slate-300'
                            }`}
                          >
                            {activeUnitAnnouncements.length} aktif duyuru
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setNoteType('Not');
                              navigateToSection('operations', 'create');
                            }}
                            className={`min-h-[40px] px-3.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                              isLight
                                ? 'bg-white hover:bg-slate-100 border-slate-200 text-slate-700'
                                : 'bg-[#0F172A] hover:bg-slate-800 border-slate-800 text-slate-200'
                            }`}
                          >
                            <FileText className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                            <span>Tarihli Çizelge Notu Ekle</span>
                          </button>
                        </div>
                      )}
                    </div>

                    {!editingUnitDoc ? (
                      <div
                        className={`p-6 rounded-2xl border text-center space-y-3 ${subtleCardBg}`}
                      >
                        <Megaphone className="w-7 h-7 text-amber-500 mx-auto" />
                        <div className="space-y-1">
                          <h4 className="text-sm font-bold">Henüz Kayıtlı Bir Kurum Seçili Değil</h4>
                          <p className={`text-xs max-w-md mx-auto ${mutedText}`}>
                            Duyuru göndermek için kayıtlı kurumlarınızdan birini seçebilir veya oluşturduğunuz yeni kurumu önce kaydedebilirsiniz.
                          </p>
                        </div>
                        <div className="flex items-center justify-center gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => navigateToSection('units')}
                            className="min-h-[44px] px-4 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold transition-colors cursor-pointer"
                          >
                            Kurumlardan Seç
                          </button>
                          <button
                            type="button"
                            onClick={() => navigateToSection('identity')}
                            className={`min-h-[44px] px-4 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
                              isLight
                                ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                                : 'bg-[#090D16] border-slate-800 text-slate-200 hover:bg-slate-800'
                            }`}
                          >
                            Kurum Taslağına Dön
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
                        {/* Compose New Announcement (Left 5 cols on desktop) */}
                        <section className={`xl:col-span-5 p-4 sm:p-5 rounded-2xl border space-y-4 ${subtleCardBg}`}>
                          <div className="flex items-center justify-between gap-2 flex-wrap">
                            <h4 className="text-sm font-bold flex items-center gap-2">
                              <Megaphone className="w-4 h-4 text-rose-500 shrink-0" />
                              <span>Yeni Duyuru / Acil Bildirim Yayınla</span>
                            </h4>
                            <span className={`text-xs ${mutedText}`}>
                              Hedef:{' '}
                              <strong className={isLight ? 'text-slate-800' : 'text-slate-200'}>
                                {announcementScope === 'individual'
                                  ? announcementTargetPerson.trim() || 'Bireysel Personel'
                                  : editingUnitDoc.name}
                              </strong>
                            </span>
                          </div>

                          <div className="space-y-3.5">
                            {/* Scope selector: All Unit vs Individual Person */}
                            <div>
                              <label className={labelClass}>Gönderim Hedefi</label>
                              <div className="grid grid-cols-2 gap-2">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setAnnouncementScope('all');
                                    setAnnouncementTargetPerson('');
                                  }}
                                  className={`min-h-[44px] px-3 rounded-xl border text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                                    announcementScope === 'all'
                                      ? 'bg-rose-600 border-rose-500 text-white shadow-xs'
                                      : isLight
                                      ? 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                                      : 'bg-[#090D16] border-slate-800 text-slate-300 hover:bg-slate-800'
                                  }`}
                                >
                                  <Users className="w-3.5 h-3.5 shrink-0" />
                                  <span>Tüm Birim (Genel)</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setAnnouncementScope('individual')}
                                  className={`min-h-[44px] px-3 rounded-xl border text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                                    announcementScope === 'individual'
                                      ? 'bg-sky-600 border-sky-500 text-white shadow-xs'
                                      : isLight
                                      ? 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                                      : 'bg-[#090D16] border-slate-800 text-slate-300 hover:bg-slate-800'
                                  }`}
                                >
                                  <UserCheck className="w-3.5 h-3.5 shrink-0" />
                                  <span>Bireysel Personel</span>
                                </button>
                              </div>
                            </div>

                            {announcementScope === 'individual' && (
                              <div
                                className={`p-3.5 rounded-xl border space-y-2 ${
                                  isLight
                                    ? 'bg-sky-50/75 border-sky-200'
                                    : 'bg-sky-950/25 border-sky-500/35'
                                }`}
                              >
                                <label className={labelClass}>Alıcı Personel</label>
                                {flatPersonnelList.length > 0 ? (
                                  <select
                                    value={announcementTargetPerson}
                                    onChange={(e) => setAnnouncementTargetPerson(e.target.value)}
                                    className={inputClass}
                                  >
                                    <option value="">Duyuru gönderilecek personeli seçin...</option>
                                    {flatPersonnelList.map((p, idx) => (
                                      <option key={`ann-person-${p.name}-${idx}`} value={p.name}>
                                        {p.name} ({p.groupName})
                                      </option>
                                    ))}
                                  </select>
                                ) : (
                                  <input
                                    type="text"
                                    value={announcementTargetPerson}
                                    onChange={(e) => setAnnouncementTargetPerson(e.target.value)}
                                    placeholder="Personel Ad Soyad yazın..."
                                    className={inputClass}
                                  />
                                )}
                                <p
                                  className={`text-[11px] leading-snug ${
                                    isLight ? 'text-sky-800' : 'text-sky-200/90'
                                  }`}
                                >
                                  Bu duyuru yalnızca seçilen personelin gelen kutusunda &ldquo;Size
                                  Özel&rdquo; olarak görünür; genel birim duyuru bandını değiştirmez.
                                </p>
                              </div>
                            )}

                            <div>
                              <label className={labelClass}>Duyuru Başlığı (İsteğe Bağlı)</label>
                              <input
                                type="text"
                                value={announcementTitle}
                                onChange={(e) => setAnnouncementTitle(e.target.value)}
                                maxLength={140}
                                placeholder={
                                  announcementScope === 'individual'
                                    ? 'Örn: Kişisel Evrak / Nöbet Hatırlatması'
                                    : 'Örn: Aralık Ayı Nöbet Çizelgesi ve Resmi Yazı'
                                }
                                className={inputClass}
                              />
                            </div>

                            <div>
                              <label className={labelClass}>Duyuru Metni</label>
                              <textarea
                                rows={3}
                                value={announcement}
                                onChange={(e) => setAnnouncement(e.target.value)}
                                maxLength={1800}
                                placeholder={
                                  announcementScope === 'individual'
                                    ? 'Seçili personele iletmek istediğiniz özel duyuru veya bilgilendirme notunu yazın...'
                                    : 'Personellere iletmek istediğiniz açıklamayı veya acil durum notunu yazın...'
                                }
                                className={`w-full p-3.5 rounded-xl border text-sm font-medium outline-none transition-colors resize-y ${
                                  isLight
                                    ? 'bg-white border-slate-300 text-slate-900 placeholder:text-slate-400 focus:border-rose-500 focus:ring-2 focus:ring-rose-500/20'
                                    : 'bg-[#090D16] border-slate-800 text-slate-100 placeholder:text-slate-500 focus:border-rose-500 focus:ring-2 focus:ring-rose-500/25'
                                }`}
                              />
                            </div>

                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
                              <div className="flex items-center gap-2 flex-wrap">
                                <label
                                  className={`min-h-[42px] px-3.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                                    isLight
                                      ? 'bg-white hover:bg-slate-100 border-slate-300 text-slate-700'
                                      : 'bg-[#090D16] hover:bg-slate-800 border-slate-800 text-slate-200'
                                  }`}
                                >
                                  <Paperclip className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                                  <span>PDF / Görsel Ekle</span>
                                  <input
                                    type="file"
                                    accept=".pdf,application/pdf,image/*,.doc,.docx"
                                    onChange={handleSelectAnnouncementFile}
                                    className="hidden"
                                  />
                                </label>

                                {announcementAttachmentName ? (
                                  <div
                                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-xs font-semibold ${
                                      isLight
                                        ? 'bg-amber-50 border-amber-200 text-amber-900'
                                        : 'bg-amber-950/40 border-amber-500/40 text-amber-200'
                                    }`}
                                  >
                                    <button
                                      type="button"
                                      onClick={() =>
                                        openDocumentPreview({
                                          title: announcementTitle.trim() || 'Taslak Ekli Belge',
                                          fileName: announcementAttachmentName,
                                          mimeType: announcementAttachmentType,
                                          dataUrl: announcementAttachmentDataUrl,
                                        })
                                      }
                                      className="inline-flex items-center gap-1.5 min-w-0 hover:underline cursor-pointer"
                                      title="Belgeyi Önizle"
                                    >
                                      <Eye className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                                      <span className="max-w-[180px] truncate">
                                        {announcementAttachmentName}
                                      </span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setAnnouncementAttachmentName('');
                                        setAnnouncementAttachmentType('');
                                        setAnnouncementAttachmentDataUrl('');
                                      }}
                                      className="p-0.5 rounded hover:bg-black/10 cursor-pointer"
                                      title="Eki Kaldır"
                                      aria-label="Eki Kaldır"
                                    >
                                      <X className="w-3 h-3" aria-hidden="true" />
                                    </button>
                                  </div>
                                ) : (
                                  <span className={`text-xs ${mutedText}`}>
                                    İsteğe bağlı · Maks. 5 MB
                                  </span>
                                )}
                              </div>

                              <button
                                type="button"
                                disabled={
                                  publishingAnnouncement ||
                                  !announcement.trim() ||
                                  (announcementScope === 'individual' &&
                                    !announcementTargetPerson.trim())
                                }
                                onClick={() => void handlePublishAnnouncementToCloud()}
                                className={`min-h-[44px] px-4 rounded-xl disabled:opacity-45 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer shrink-0 whitespace-nowrap shadow-xs ${
                                  announcementScope === 'individual'
                                    ? 'bg-sky-600 hover:bg-sky-500'
                                    : 'bg-rose-600 hover:bg-rose-500'
                                }`}
                              >
                                {announcementScope === 'individual' ? (
                                  <UserCheck className="w-3.5 h-3.5 shrink-0" />
                                ) : (
                                  <Megaphone className="w-3.5 h-3.5 shrink-0" />
                                )}
                                <span>
                                  {publishingAnnouncement
                                    ? 'Gönderiliyor...'
                                    : announcementScope === 'individual'
                                    ? 'Bireysel Duyuru Gönder'
                                    : 'Duyuruyu Yayınla'}
                                </span>
                              </button>
                            </div>
                          </div>
                        </section>

                        {/* Published Announcements History (Right 7 cols on desktop) */}
                        <section className="xl:col-span-7 space-y-3">
                          <div className="flex items-center justify-between">
                            <h4 className="text-sm font-bold flex items-center gap-2">
                              <span>Yayınlanan Duyurular</span>
                              <span className={`font-mono tabular-nums text-xs ${mutedText}`}>
                                ({activeUnitAnnouncements.length})
                              </span>
                            </h4>
                          </div>

                          {activeUnitAnnouncements.length === 0 ? (
                            <div
                              className={`p-8 rounded-2xl border text-center text-xs ${subtleCardBg} ${mutedText}`}
                            >
                              Bu kurum için henüz yayınlanmış duyuru bulunmuyor. Yukarıdaki formdan ilk duyurunuzu gönderebilirsiniz.
                            </div>
                          ) : (
                            <div
                              className={`rounded-2xl border divide-y overflow-hidden ${borderHairline} ${
                                isLight
                                  ? 'divide-slate-200 bg-white shadow-xs'
                                  : 'divide-slate-800/90 bg-[#0F172A]'
                              }`}
                            >
                              {activeUnitAnnouncements.map((ann) => {
                                const annMeta = parseAnnouncementMeta(ann);
                                return (
                                  <div key={ann.id} className="p-4 flex flex-col gap-2">
                                    <div className="flex items-start justify-between gap-2.5">
                                      <div className="min-w-0 space-y-1">
                                        <div className="flex items-center gap-1.5 flex-wrap">
                                          <div className="text-sm font-bold truncate">
                                            {ann.title ||
                                              (annMeta.isPersonal
                                                ? 'Bireysel Yönetici Duyurusu'
                                                : 'Resmi Kurum Duyurusu')}
                                          </div>
                                          {annMeta.isPersonal ? (
                                            <span
                                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10.5px] font-bold ${
                                                isLight
                                                  ? 'bg-sky-50 border-sky-200 text-sky-800'
                                                  : 'bg-sky-500/15 border-sky-500/35 text-sky-300'
                                              }`}
                                            >
                                              <UserCheck className="w-3 h-3 shrink-0" />
                                              <span>Bireysel · {annMeta.targetPersonName}</span>
                                            </span>
                                          ) : annMeta.isGroupChange ? (
                                            <span
                                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10.5px] font-bold ${
                                                isLight
                                                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                                                  : 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300'
                                              }`}
                                            >
                                              <span>
                                                Grup Değişikliği · {annMeta.targetPersonName}
                                              </span>
                                            </span>
                                          ) : (
                                            <span
                                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10.5px] font-semibold ${
                                                isLight
                                                  ? 'bg-amber-50 border-amber-200 text-amber-800'
                                                  : 'bg-amber-500/10 border-amber-500/30 text-amber-300'
                                              }`}
                                            >
                                              <Users className="w-3 h-3 shrink-0" />
                                              <span>Tüm Birim</span>
                                            </span>
                                          )}
                                        </div>
                                        <div className={`text-xs ${mutedText}`}>
                                          {ann.authorName || 'Yönetici'}
                                        </div>
                                      </div>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setConfirmDialog({
                                            title: 'Duyuruyu Sil',
                                            description: annMeta.isPersonal
                                              ? `"${ann.title || 'Bireysel Duyuru'}" duyurusu ${annMeta.targetPersonName} personelinin ekranından kalıcı olarak kaldırılacak.`
                                              : `"${ann.title || 'Resmi Kurum Duyurusu'}" duyurusu tüm personellerin ekranından kalıcı olarak kaldırılacak.`,
                                            confirmLabel: 'Evet, Sil',
                                            variant: 'danger',
                                            onConfirm: async () => {
                                              setConfirmBusy(true);
                                              try {
                                                await handleDeleteAnnouncementFromCloud(ann.id);
                                                setConfirmDialog(null);
                                              } finally {
                                                setConfirmBusy(false);
                                              }
                                            },
                                          })
                                        }
                                        className={`w-10 h-10 rounded-xl border flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
                                          isLight
                                            ? 'bg-white hover:bg-rose-50 border-slate-200 text-rose-600'
                                            : 'bg-[#090D16] hover:bg-rose-950/60 border-slate-800 text-rose-400'
                                        }`}
                                        title="Duyuruyu Sil"
                                        aria-label="Duyuruyu Sil"
                                      >
                                        <Trash2 className="w-4 h-4" />
                                      </button>
                                    </div>

                                    <p className="text-xs sm:text-sm leading-relaxed whitespace-pre-wrap break-words">
                                      {ann.content}
                                    </p>

                                    {annMeta.hasFileAttachment && ann.attachmentDataUrl && (
                                      <div className="pt-1 flex items-center gap-2 flex-wrap">
                                        <button
                                          type="button"
                                          onClick={() =>
                                            openDocumentPreview({
                                              title: ann.title || 'Resmi Kurum Duyurusu',
                                              fileName:
                                                annMeta.cleanAttachmentName || 'resmi_yazi.pdf',
                                              mimeType: annMeta.cleanAttachmentType,
                                              dataUrl: ann.attachmentDataUrl,
                                            })
                                          }
                                          className={`min-h-[38px] px-3 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                                            isLight
                                              ? 'bg-amber-50 hover:bg-amber-100 border-amber-200 text-amber-900'
                                              : 'bg-amber-950/40 hover:bg-amber-900/50 border-amber-500/40 text-amber-200'
                                          }`}
                                          title="İndirmeden Uygulama İçinde Görüntüle"
                                        >
                                          <Eye className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                                          <span className="truncate max-w-[210px]">
                                            {annMeta.cleanAttachmentName ||
                                              'Resmi Yazı / PDF Görüntüle'}
                                          </span>
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => void handleOpenOrDownloadAttachment(ann)}
                                          className={`min-h-[38px] px-3 rounded-xl border text-xs font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer ${
                                            isLight
                                              ? 'bg-slate-100 hover:bg-slate-200 border-slate-200 text-slate-700'
                                              : 'bg-[#090D16] hover:bg-slate-800 border-slate-800 text-slate-300'
                                          }`}
                                          title="Cihaza İndir"
                                        >
                                          <Download className="w-3.5 h-3.5 shrink-0" />
                                          <span>İndir</span>
                                        </button>
                                      </div>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </section>
                      </div>
                    )}
                  </div>
                )}

                {/* =========================================================
                    CATEGORY C-1: VARDİYA VE SAATLER
                   ========================================================= */}
                {adminSection === 'shifts' && shiftsSubTab === 'rules' && (
                  <div className="space-y-5 animate-fade-in">
                    <div>
                      <h3 className="font-['Outfit',sans-serif] text-base sm:text-lg font-extrabold tracking-tight">
                        Vardiya ve Saat Yapısı
                      </h3>
                      <p className={`text-xs mt-0.5 ${mutedText}`}>
                        Çalışma düzenini (10/14 Klasik, 24 Saat veya Güvenlik Modu), vardiya saatlerini ve dinlenme kurallarını belirleyin.
                      </p>
                    </div>

                    {/* Vardiya Şablonları */}
                    <section className={`p-4 sm:p-5 rounded-2xl border space-y-4 ${subtleCardBg}`}>
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div>
                          <h4 className="font-['Outfit',sans-serif] text-sm font-bold tracking-tight">
                            Hazır Vardiya Sistemleri
                          </h4>
                          <p className={`text-xs mt-0.5 ${mutedText}`}>
                            Kurumunuza uygun standart şablonu seçin veya aşağıdan saatleri özelleştirin.
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5 self-start sm:self-auto shrink-0">
                          <button
                            type="button"
                            disabled={numGroups <= 2}
                            onClick={() => handleChangeGroupCount(numGroups - 1)}
                            aria-label="Grup sayısını azalt"
                            className={`w-10 h-10 rounded-xl border flex items-center justify-center disabled:opacity-30 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/70 ${
                              isLight
                                ? 'bg-white hover:bg-slate-100 border-slate-300 text-slate-700'
                                : 'bg-[#090D16] hover:bg-slate-800 border-slate-700 text-slate-200'
                            }`}
                          >
                            <Minus className="w-4 h-4" />
                          </button>
                          <span className="text-xs font-mono font-bold px-2.5 tabular-nums">
                            {numGroups} Grup
                          </span>
                          <button
                            type="button"
                            disabled={numGroups >= 10}
                            onClick={() => handleChangeGroupCount(numGroups + 1)}
                            aria-label="Grup sayısını artır"
                            className={`w-10 h-10 rounded-xl border flex items-center justify-center disabled:opacity-30 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/70 ${
                              isLight
                                ? 'bg-white hover:bg-slate-100 border-slate-300 text-slate-700'
                                : 'bg-[#090D16] hover:bg-slate-800 border-slate-700 text-slate-200'
                            }`}
                          >
                            <Plus className="w-4 h-4" />
                          </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {SHIFT_PRESETS.filter((p) => p.id !== 'CUSTOM').map((preset) => {
                          const targetMode = preset.groupCycleMode || '112_CLASSIC';
                          const isPresetActive =
                            preset.groupCycleMode === 'SECURITY_NWH'
                              ? groupCycleMode === 'SECURITY_NWH' &&
                                dayStart === preset.dayStart &&
                                dayEnd === preset.dayEnd &&
                                nightStart === preset.nightStart &&
                                nightEnd === preset.nightEnd
                              : is24Hour === preset.is24HourSystem &&
                                groupCycleMode === targetMode &&
                                dayStart === preset.dayStart &&
                                dayEnd === preset.dayEnd &&
                                nightStart === preset.nightStart &&
                                nightEnd === preset.nightEnd &&
                                numGroups === preset.numGroups &&
                                dayRestHours === preset.dayRestHours &&
                                nightRestHours === preset.nightRestHours;

                          return (
                            <button
                              key={preset.id}
                              type="button"
                              onClick={() => {
                                setIs24Hour(preset.is24HourSystem);
                                setDayStart(preset.dayStart);
                                setDayEnd(preset.dayEnd);
                                setNightStart(preset.nightStart);
                                setNightEnd(preset.nightEnd);
                                setShift24Start(preset.shift24Start);
                                setRestHours(preset.restHours);
                                setDayRestHours(preset.dayRestHours);
                                setNightRestHours(preset.nightRestHours);
                                handleChangeGroupCount(preset.numGroups);
                                setShiftTransition(preset.shiftTransition);
                                setGroupCycleMode(targetMode);
                                if (
                                  targetMode === 'SECURITY_NWH' &&
                                  refDate &&
                                  !isWeekendOrOfficialHoliday(refDate)
                                ) {
                                  setRefType('AKSAM');
                                }
                                if (targetMode === 'TECHNICAL_5_2') {
                                  const maxShift = getTechnicalShiftGroupCount(preset.numGroups);
                                  if (refGroupIdx >= maxShift) setRefGroupIdx(0);
                                  setRefType('GUNDUZ');
                                }
                              }}
                              className={`min-h-[60px] p-3.5 rounded-xl border text-left transition-colors cursor-pointer flex items-start justify-between gap-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/70 ${
                                isPresetActive
                                  ? isLight
                                    ? 'bg-rose-50/90 border-rose-400 text-slate-900 shadow-2xs'
                                    : 'bg-rose-950/35 border-rose-500/60 text-white shadow-2xs'
                                  : isLight
                                  ? 'bg-slate-50/75 hover:bg-slate-100/80 border-slate-200'
                                  : 'bg-[#090D16]/75 hover:bg-slate-900 border-slate-800'
                              }`}
                            >
                              <div className="min-w-0">
                                <div className="text-xs font-bold flex items-center gap-1.5">
                                  <span className="font-mono text-rose-500">{preset.shortBadge}</span>
                                  <span className={mutedText}>·</span>
                                  <span className="truncate">{preset.name}</span>
                                </div>
                                <div className={`text-[11px] mt-1 leading-snug ${mutedText}`}>
                                  {preset.desc}
                                </div>
                              </div>
                              <span
                                className={`px-2.5 py-1 rounded-lg text-[10px] font-bold shrink-0 ${
                                  isPresetActive
                                    ? 'bg-rose-600 text-white'
                                    : isLight
                                    ? 'bg-white border border-slate-200 text-slate-600'
                                    : 'bg-slate-800/90 text-slate-300'
                                }`}
                              >
                                {isPresetActive ? 'Aktif' : 'Seç'}
                              </span>
                            </button>
                          );
                        })}
                      </div>

                      {groupCycleMode === 'TECHNICAL_5_2' && (
                        <div
                          className={`p-3.5 rounded-xl border text-xs space-y-2.5 ${
                            isLight
                              ? 'bg-emerald-50/85 border-emerald-200 text-emerald-950'
                              : 'bg-emerald-950/30 border-emerald-500/35 text-emerald-100'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 flex-wrap">
                            <div className="font-bold">112 AÇM Teknik Ekip Vardiya Düzeni (5 Kişilik · 4-3-1-5-2) Aktif</div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  setUnitType('TEKNIK');
                                  setIs24Hour(false);
                                  setDayStart('09:00');
                                  setDayEnd('19:00');
                                  setNightStart('19:00');
                                  setNightEnd('09:00');
                                  setShift24Start('08:30');
                                  setRestHours(48);
                                  setDayRestHours(48);
                                  setNightRestHours(48);
                                  setShiftTransition('ALTERNATE');
                                  setGroupCycleMode('TECHNICAL_5_2');
                                  setNumGroups(5);
                                  setGroupNames([
                                    '1. Grup',
                                    '2. Grup',
                                    '3. Grup',
                                    '4. Grup',
                                    '5. Grup',
                                  ]);
                                  setGroupMembers([...KUTAHYA_TECHNICAL_DEFAULT_STAFF]);
                                  setRefDate(KUTAHYA_TECHNICAL_DEFAULT_REF.refDate);
                                  setRefGroupIdx(KUTAHYA_TECHNICAL_DEFAULT_REF.refGroupIdx);
                                  setRefType(KUTAHYA_TECHNICAL_DEFAULT_REF.refType);
                                  onTriggerToast(
                                    '5 Kişilik Teknik Vardiya Yüklendi',
                                    '5 kişilik (4→3→1→5→2) Aralık 2026 vardiya listesi ve başlangıç referansı dolduruldu. Kaydet ile yayınlayabilirsiniz.'
                                  );
                                }}
                                className="h-8 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold inline-flex items-center gap-1.5 transition cursor-pointer shrink-0"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>Aralık 2026 · 5 Kişilik Vardiya Yükle</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setShiftsSubTab('reference')}
                                className="h-8 px-3 rounded-lg bg-slate-800 hover:bg-slate-700 text-white text-[11px] font-bold inline-flex items-center gap-1.5 transition cursor-pointer shrink-0"
                              >
                                <CalendarClock className="w-3.5 h-3.5" />
                                <span>Referans Önizle →</span>
                              </button>
                            </div>
                          </div>
                          <p className="text-[11px] leading-relaxed opacity-90">
                            <strong>5 Kişilik Vardiyalı Sistem (4 → 3 → 1 → 5 → 2):</strong> Gündüz{' '}
                            <strong>S ({dayStart}–{dayEnd})</strong> ve Akşam{' '}
                            <strong>A ({nightStart}–{nightEnd})</strong> nöbetleri{' '}
                            <strong>4 → 3 → 1 → 5 → 2</strong> sırasıyla döner.{' '}
                            <strong>Hafta içi gündüz (S)</strong> izin alınırsa sabit gündüzcü personel olduğu için icaba kimse gelmez;{' '}
                            <strong>akşama (A)</strong> izin alınırsa o günün <strong>icapçı (Sarı Yedek)</strong> personeli icaba gelir ve 5&apos;li döngü 48s dinlenme korunarak otomatik hizalanır.
                          </p>
                        </div>
                      )}

                      {groupCycleMode === 'SECURITY_NWH' && (
                        <div
                          className={`p-3.5 rounded-xl border text-xs space-y-2.5 ${
                            isLight
                              ? 'bg-teal-50/80 border-teal-200 text-teal-950'
                              : 'bg-teal-950/30 border-teal-500/35 text-teal-100'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 flex-wrap">
                            <div className="font-bold">Revize Güvenlik Nöbet Sistemi Aktif</div>
                          </div>
                          <p className="text-[11px] leading-relaxed opacity-90">
                            <strong>Hafta içi (Pzt–Cum):</strong> Sadece <strong>{nightStart}–{nightEnd} (A)</strong> gece nöbeti döner.{' '}
                            <strong>Hafta sonu &amp; resmi tatiller:</strong> Geceden çıkan personel <strong>48 saat sonra</strong>{' '}
                            <strong>{dayStart}–{dayEnd} (S)</strong> gündüz vardiyasına gelir.{' '}
                            <strong>Uzun süreli izinde</strong> (1 gündüz + 1 geceden fazla) 3 kişi çalışılır ve hafta sonu/resmi tatil gündüzüne <strong>24 saat sonra</strong> gelinir.{' '}
                            <strong>Kısa izinde</strong> (en fazla 1 gündüz + 1 gece) sabah ve akşam vardiyalarına o günün <strong>icapçısı</strong> gelir.{' '}
                            <strong>Aynı anda en fazla 1 personel izin alabilir.</strong>
                          </p>
                        </div>
                      )}
                    </section>

                    {/* Vardiya Türü (10/14 vs 24 Saat) ve Saatler */}
                    <section className={`p-4 sm:p-5 rounded-2xl border space-y-4 ${subtleCardBg}`}>
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div>
                          <h4 className="font-['Outfit',sans-serif] text-sm font-bold tracking-tight">
                            Vardiya Başlangıç ve Bitiş Saatleri
                          </h4>
                          <p className={`text-xs mt-0.5 ${mutedText}`}>
                            Gündüz / gece veya 24 saatlik kesintisiz nöbet saatlerini ayarlayın.
                          </p>
                        </div>

                        {groupCycleMode !== 'SECURITY_NWH' && (
                          <div
                            className={`inline-flex p-1 rounded-xl border gap-1 self-start sm:self-auto ${
                              isLight
                                ? 'bg-slate-100 border-slate-200'
                                : 'bg-[#090D16] border-slate-800'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => setIs24Hour(false)}
                              className={`min-h-[38px] px-3.5 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/70 ${
                                !is24Hour
                                  ? 'bg-rose-600 text-white shadow-xs'
                                  : mutedText
                              }`}
                            >
                              Gündüz / Gece
                            </button>
                            <button
                              type="button"
                              onClick={() => setIs24Hour(true)}
                              className={`min-h-[38px] px-3.5 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/70 ${
                                is24Hour
                                  ? 'bg-rose-600 text-white shadow-xs'
                                  : mutedText
                              }`}
                            >
                              24 Saat Sistemi
                            </button>
                          </div>
                        )}
                      </div>

                      {is24Hour ? (
                        <div className="max-w-xs">
                          <label className={labelClass}>24 Saat Nöbet Başlangıç Saati</label>
                          <input
                            type="time"
                            value={shift24Start}
                            onChange={(e) => setShift24Start(e.target.value)}
                            className={`${inputClass} font-mono tabular-nums`}
                          />
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div
                            className={`p-3.5 rounded-xl border space-y-2.5 ${
                              isLight
                                ? 'bg-amber-50/55 border-amber-200/90'
                                : 'bg-amber-950/20 border-amber-500/25'
                            }`}
                          >
                            <div className="flex items-center justify-between">
                              <span
                                className={`text-xs font-bold ${
                                  isLight ? 'text-amber-700' : 'text-amber-400'
                                }`}
                              >
                                Sabah / Gündüz (S)
                              </span>
                              <span
                                className={`text-[11px] font-mono font-bold tabular-nums px-2 py-0.5 rounded-md ${
                                  isLight
                                    ? 'bg-amber-100 text-amber-800'
                                    : 'bg-amber-500/15 text-amber-300'
                                }`}
                              >
                                {shiftDurationInfo.dayHours} Saat
                              </span>
                            </div>
                            <div className="grid grid-cols-2 gap-2">
                              <div>
                                <label className={labelClass}>Başlangıç</label>
                                <input
                                  type="time"
                                  value={dayStart}
                                  onChange={(e) => setDayStart(e.target.value)}
                                  className={`${inputClass} font-mono tabular-nums`}
                                />
                              </div>
                              <div>
                                <label className={labelClass}>Bitiş</label>
                                <input
                                  type="time"
                                  value={dayEnd}
                                  onChange={(e) => setDayEnd(e.target.value)}
                                  className={`${inputClass} font-mono tabular-nums`}
                                />
                              </div>
                            </div>
                          </div>

                          <div
                            className={`p-3.5 rounded-xl border space-y-2.5 ${
                              isLight
                                ? 'bg-sky-50/55 border-sky-200/90'
                                : 'bg-sky-950/20 border-sky-500/25'
                            }`}
                          >
                            <div className="flex items-center justify-between">
                              <span
                                className={`text-xs font-bold ${
                                  isLight ? 'text-sky-700' : 'text-sky-400'
                                }`}
                              >
                                Akşam / Gece (A)
                              </span>
                              <span
                                className={`text-[11px] font-mono font-bold tabular-nums px-2 py-0.5 rounded-md ${
                                  isLight
                                    ? 'bg-sky-100 text-sky-800'
                                    : 'bg-sky-500/15 text-sky-300'
                                }`}
                              >
                                {shiftDurationInfo.nightHours} Saat
                              </span>
                            </div>
                            <div className="grid grid-cols-2 gap-2">
                              <div>
                                <label className={labelClass}>Başlangıç</label>
                                <input
                                  type="time"
                                  value={nightStart}
                                  onChange={(e) => setNightStart(e.target.value)}
                                  className={`${inputClass} font-mono tabular-nums`}
                                />
                              </div>
                              <div>
                                <label className={labelClass}>Bitiş</label>
                                <input
                                  type="time"
                                  value={nightEnd}
                                  onChange={(e) => setNightEnd(e.target.value)}
                                  className={`${inputClass} font-mono tabular-nums`}
                                />
                              </div>
                            </div>
                          </div>
                        </div>
                      )}

                      {/* Açılır/Kapanır Gelişmiş Döngü & Dinlenme Ayarları */}
                      <div className={`pt-3 border-t ${borderHairline}`}>
                        <button
                          type="button"
                          onClick={() => setShowAdvancedShiftOptions((v) => !v)}
                          className={`w-full min-h-[40px] py-1.5 flex items-center justify-between text-xs font-semibold transition-colors cursor-pointer rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/70 ${mutedText} hover:text-rose-500`}
                        >
                          <span className="text-left">
                            Gelişmiş Döngü ve Dinlenme Kuralları (
                            {groupCycleMode === 'SECURITY_NWH'
                              ? 'Güvenlik Modu'
                              : groupCycleMode === 'TECHNICAL_5_2'
                              ? 'Teknik Ekip (5 Kişilik · 4-3-1-5-2)'
                              : is24Hour
                              ? `24s · ${restHours}s İzin`
                              : `${groupCycleMode === 'SEQUENTIAL' ? 'Sıralı' : '112 Klasik'} · ${dayRestHours}s / ${nightRestHours}s İzin`}
                            )
                          </span>
                          <ChevronDown
                            className={`w-4 h-4 shrink-0 transition-transform ${
                              showAdvancedShiftOptions ? 'rotate-180' : ''
                            }`}
                          />
                        </button>

                        {showAdvancedShiftOptions && (
                          <div className="pt-3.5 space-y-3.5 animate-fade-in">
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                              <div>
                                <label className={labelClass}>Grup Döngü Sırası</label>
                                <select
                                  value={groupCycleMode}
                                  onChange={(e) => {
                                    const val = e.target.value as GroupCycleMode;
                                    const nextMode: GroupCycleMode =
                                      val === 'SECURITY_NWH'
                                        ? 'SECURITY_NWH'
                                        : val === 'TECHNICAL_5_2'
                                        ? 'TECHNICAL_5_2'
                                        : val === 'SEQUENTIAL'
                                        ? 'SEQUENTIAL'
                                        : '112_CLASSIC';
                                    setGroupCycleMode(nextMode);
                                    if (nextMode === 'SECURITY_NWH') {
                                      setIs24Hour(false);
                                      if (refDate && !isWeekendOrOfficialHoliday(refDate)) {
                                        setRefType('AKSAM');
                                      }
                                    } else if (nextMode === 'TECHNICAL_5_2') {
                                      setIs24Hour(false);
                                      setRestHours(48);
                                      setDayRestHours(48);
                                      setNightRestHours(48);
                                      const maxShift = getTechnicalShiftGroupCount(numGroups);
                                      if (refGroupIdx >= maxShift) setRefGroupIdx(0);
                                    }
                                  }}
                                  className={inputClass}
                                >
                                  <option value="112_CLASSIC">112 Klasik Döngü</option>
                                  <option value="SEQUENTIAL">Sıralı Döngü (1 → 2 → 3...)</option>
                                  <option value="TECHNICAL_5_2">
                                    Teknik Ekip Modu (5 Kişilik · 4-3-1-5-2 · Sarı Yedek)
                                  </option>
                                  <option value="SECURITY_NWH">
                                    Güvenlik Modu (Hafta İçi Gece · HS/Tatil S/A)
                                  </option>
                                </select>
                              </div>

                              {groupCycleMode !== 'SECURITY_NWH' && !is24Hour && (
                                <div>
                                  <label className={labelClass}>Vardiya Geçiş Düzeni</label>
                                  <select
                                    value={shiftTransition}
                                    onChange={(e) =>
                                      setShiftTransition(
                                        e.target.value === 'SAME' ? 'SAME' : 'ALTERNATE'
                                      )
                                    }
                                    className={inputClass}
                                  >
                                    <option value="ALTERNATE">Dönüşümlü (Gündüz ↔ Gece)</option>
                                    <option value="SAME">Sabit (Hep Aynı Vardiya)</option>
                                  </select>
                                </div>
                              )}
                            </div>

                            {groupCycleMode !== 'SECURITY_NWH' &&
                              (is24Hour ? (
                                <div className="max-w-md">
                                  <label className={labelClass}>24 Saat Nöbet Sonrası İzin (Saat)</label>
                                  <div className="flex items-center gap-1.5">
                                    <input
                                      type="number"
                                      min={12}
                                      max={168}
                                      value={restHours}
                                      onChange={(e) => {
                                        const val = parseInt(e.target.value, 10);
                                        if (val >= 12 && val <= 168) {
                                          setRestHours(val);
                                          setDayRestHours(val);
                                          setNightRestHours(val);
                                        }
                                      }}
                                      className={`${inputClass} font-mono tabular-nums`}
                                    />
                                    {REST_PRESET_HOURS.map((h) => (
                                      <button
                                        key={h}
                                        type="button"
                                        onClick={() => {
                                          setRestHours(h);
                                          setDayRestHours(h);
                                          setNightRestHours(h);
                                        }}
                                        className={`min-h-[44px] h-11 px-3 rounded-xl border text-xs font-mono font-bold tabular-nums cursor-pointer shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/70 ${
                                          restHours === h
                                            ? 'bg-rose-600 border-rose-500 text-white shadow-xs'
                                            : isLight
                                            ? 'bg-white hover:bg-slate-50 border-slate-300 text-slate-700'
                                            : 'bg-[#090D16] hover:bg-slate-800 border-slate-700 text-slate-300'
                                        }`}
                                      >
                                        {h}s
                                      </button>
                                    ))}
                                  </div>
                                </div>
                              ) : (
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                  <div>
                                    <label className={labelClass}>Gündüz Sonrası İzin (Saat)</label>
                                    <div className="flex items-center gap-1.5">
                                      <input
                                        type="number"
                                        min={12}
                                        max={168}
                                        value={dayRestHours}
                                        onChange={(e) => {
                                          const val = parseInt(e.target.value, 10);
                                          if (val >= 12 && val <= 168) setDayRestHours(val);
                                        }}
                                        className={`${inputClass} font-mono tabular-nums`}
                                      />
                                      {REST_PRESET_HOURS.map((h) => (
                                        <button
                                          key={`day-rest-${h}`}
                                          type="button"
                                          onClick={() => setDayRestHours(h)}
                                          className={`min-h-[44px] h-11 px-3 rounded-xl border text-xs font-mono font-bold tabular-nums cursor-pointer shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/70 ${
                                            dayRestHours === h
                                              ? 'bg-amber-500 border-amber-400 text-slate-950 shadow-xs'
                                              : isLight
                                              ? 'bg-white hover:bg-slate-50 border-slate-300 text-slate-700'
                                              : 'bg-[#090D16] hover:bg-slate-800 border-slate-700 text-slate-300'
                                          }`}
                                        >
                                          {h}s
                                        </button>
                                      ))}
                                    </div>
                                  </div>
                                  <div>
                                    <label className={labelClass}>Gece Sonrası İzin (Saat)</label>
                                    <div className="flex items-center gap-1.5">
                                      <input
                                        type="number"
                                        min={12}
                                        max={168}
                                        value={nightRestHours}
                                        onChange={(e) => {
                                          const val = parseInt(e.target.value, 10);
                                          if (val >= 12 && val <= 168) {
                                            setNightRestHours(val);
                                            setRestHours(val);
                                          }
                                        }}
                                        className={`${inputClass} font-mono tabular-nums`}
                                      />
                                      {REST_PRESET_HOURS.map((h) => (
                                        <button
                                          key={`night-rest-${h}`}
                                          type="button"
                                          onClick={() => {
                                            setNightRestHours(h);
                                            setRestHours(h);
                                          }}
                                          className={`min-h-[44px] h-11 px-3 rounded-xl border text-xs font-mono font-bold tabular-nums cursor-pointer shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/70 ${
                                            nightRestHours === h
                                              ? 'bg-rose-600 border-rose-500 text-white shadow-xs'
                                              : isLight
                                              ? 'bg-white hover:bg-slate-50 border-slate-300 text-slate-700'
                                              : 'bg-[#090D16] hover:bg-slate-800 border-slate-700 text-slate-300'
                                          }`}
                                        >
                                          {h}s
                                        </button>
                                      ))}
                                    </div>
                                  </div>
                                </div>
                              ))}
                          </div>
                        )}
                      </div>
                    </section>
                  </div>
                )}

                {/* =========================================================
                    CATEGORY B-2: GRUP YAPISI
                   ========================================================= */}
                {adminSection === 'staff' && staffSubTab === 'accounts' && isSuperAdmin && (
                  <AccessApprovalSection
                    isLight={isLight}
                    actorUid={currentUser?.uid || ''}
                    allUnits={allUnits}
                    requests={access.requests}
                    unavailable={access.unavailable}
                    onOpenConfirmDialog={setConfirmDialog}
                    onCloseConfirmDialog={() => setConfirmDialog(null)}
                    onSetConfirmBusy={setConfirmBusy}
                    onTriggerToast={onTriggerToast}
                  />
                )}

                {adminSection === 'staff' && staffSubTab === 'groups' && (
                  <div className="space-y-5 animate-fade-in">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <h3 className="font-['Outfit',sans-serif] text-base sm:text-lg font-extrabold tracking-tight">
                          Grup Yönetimi
                        </h3>
                        <p className={`text-xs mt-0.5 ${mutedText}`}>
                          {uiContext.lockedGroupIdx !== null
                            ? `Grup Sorumlusu (GROUP_ADMIN) yetkisiyle yalnızca ${
                                groupNames[uiContext.lockedGroupIdx] ||
                                `${uiContext.lockedGroupIdx + 1}. Grup`
                              } kapsamını düzenleyebilirsiniz.`
                            : 'Grup sayısını, isimlerini ve döngü sıralamasını düzenleyin. İçi dolu nöbet grupları personeli taşınmadan silinemez.'}
                        </p>
                      </div>
                      {uiContext.canManageGroupsStructure && (
                        <div className="flex items-center gap-2 shrink-0">
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={numGroups <= 2}
                              onClick={() => {
                                const lastIdx = numGroups - 1;
                                const lastMembers = allPersonnelByGroup[lastIdx] || [];
                                if (lastMembers.length > 0) {
                                  setAuthError(
                                    `${groupNames[lastIdx] || `${lastIdx + 1}. Grup`} içinde ${
                                      lastMembers.length
                                    } kayıtlı personel bulunuyor. Personeli başka gruba aktarmadan veya listeden kaldırmadan dolu nöbet grubunu silemezsiniz.`
                                  );
                                  return;
                                }
                                if (refGroupIdx === lastIdx) {
                                  setConfirmDialog({
                                    title: `${groupNames[lastIdx] || `${lastIdx + 1}. Grup`} Kaldırılsın mı?`,
                                    description: `Bu grup mevcut referans grubu olarak işaretli. Kaldırırsanız grup sayısı ${numGroups - 1} olarak güncellenecek.`,
                                    confirmLabel: 'Grubu Kaldır',
                                    variant: 'danger',
                                    onConfirm: () => {
                                      handleRemoveSpecificGroup(lastIdx);
                                      setConfirmDialog(null);
                                    },
                                  });
                                } else {
                                  handleRemoveSpecificGroup(lastIdx);
                                }
                              }}
                              aria-label="Grup azalt"
                              className={`w-10 h-10 rounded-xl border flex items-center justify-center disabled:opacity-30 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/70 ${
                                isLight
                                  ? 'bg-white hover:bg-slate-100 border-slate-300 text-slate-700'
                                  : 'bg-[#090D16] hover:bg-slate-800 border-slate-700 text-slate-200'
                              }`}
                            >
                              <Minus className="w-4 h-4" />
                            </button>
                            <span className="text-xs font-mono font-extrabold px-2 tabular-nums">
                              {numGroups} Grup
                            </span>
                            <button
                              type="button"
                              disabled={numGroups >= 10}
                              onClick={() => handleChangeGroupCount(numGroups + 1)}
                              className="min-h-[40px] h-10 px-3.5 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-35 text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/70"
                            >
                              <Plus className="w-4 h-4" />
                              <span>Grup Ekle</span>
                            </button>
                          </div>
                        </div>
                      )}
                    </div>

                    <div
                      className={`rounded-2xl border divide-y overflow-hidden ${borderHairline} ${
                        isLight
                          ? 'divide-slate-200 bg-white shadow-xs'
                          : 'divide-slate-800/90 bg-[#0F172A]'
                      }`}
                    >
                      {Array.from({ length: numGroups }, (_, gIdx) => {
                        if (uiContext.lockedGroupIdx !== null && uiContext.lockedGroupIdx !== gIdx) {
                          return null;
                        }
                        const members = allPersonnelByGroup[gIdx] || [];
                        const isRef = refGroupIdx === gIdx;
                        const isEmptyGroup = members.length === 0;
                        return (
                          <div
                            key={`grp-row-${gIdx}`}
                            className={`p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                              isEmptyGroup
                                ? isLight
                                  ? 'bg-amber-50/35'
                                  : 'bg-amber-950/10'
                                : ''
                            }`}
                          >
                            <div className="flex items-center gap-3 min-w-0 flex-1">
                              <span
                                className={`w-9 h-9 rounded-xl text-xs font-mono font-black flex items-center justify-center shrink-0 tabular-nums ${
                                  isRef
                                    ? 'bg-rose-600 text-white shadow-xs'
                                    : isEmptyGroup
                                    ? isLight
                                      ? 'bg-amber-100 text-amber-800 border border-amber-300'
                                      : 'bg-amber-500/15 text-amber-300 border border-amber-500/35'
                                    : isLight
                                    ? 'bg-slate-100 text-slate-700'
                                    : 'bg-slate-800 text-slate-200'
                                }`}
                              >
                                {gIdx + 1}
                              </span>
                              <div className="min-w-0 flex-1 space-y-1.5">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <input
                                    type="text"
                                    value={groupNames[gIdx] || `${gIdx + 1}. Grup`}
                                    onChange={(e) => {
                                      const next = Array.from(
                                        { length: numGroups },
                                        (_, i) => groupNames[i] || `${i + 1}. Grup`
                                      );
                                      next[gIdx] = e.target.value;
                                      setGroupNames(next);
                                    }}
                                    maxLength={40}
                                    aria-label={`${gIdx + 1}. Grup Adı`}
                                    className={`min-h-[40px] h-10 px-3 rounded-xl border text-xs sm:text-sm font-bold outline-none w-52 max-w-full transition-colors ${
                                      isLight
                                        ? 'bg-slate-50 border-slate-300 text-slate-900 focus:bg-white focus:border-rose-500 focus:ring-2 focus:ring-rose-500/20'
                                        : 'bg-[#090D16] border-slate-700 text-slate-100 focus:border-rose-500 focus:ring-2 focus:ring-rose-500/20'
                                    }`}
                                  />
                                  {isRef && (
                                    <span
                                      className={`px-2 py-0.5 rounded-md border text-[10px] font-bold whitespace-nowrap ${
                                        isLight
                                          ? 'bg-rose-50 border-rose-200 text-rose-700'
                                          : 'bg-rose-500/15 border-rose-500/35 text-rose-300'
                                      }`}
                                    >
                                      Referans Grubu
                                    </span>
                                  )}
                                  {isEmptyGroup && (
                                    <span
                                      className={`px-2 py-0.5 rounded-md border text-[10px] font-bold inline-flex items-center gap-1 whitespace-nowrap ${
                                        isLight
                                          ? 'bg-amber-50 border-amber-300 text-amber-800'
                                          : 'bg-amber-500/15 border-amber-500/35 text-amber-300'
                                      }`}
                                    >
                                      <AlertTriangle className="w-3 h-3 shrink-0" />
                                      <span>Boş grup</span>
                                    </span>
                                  )}
                                </div>
                                <div className={`text-xs flex items-center gap-1.5 flex-wrap font-mono tabular-nums ${mutedText}`}>
                                  <span>{members.length} Personel</span>
                                  {members[0] && (
                                    <>
                                      <span aria-hidden="true">·</span>
                                      <span className="font-sans truncate">Sorumlu: {members[0]}</span>
                                    </>
                                  )}
                                </div>
                              </div>
                            </div>

                            <div className="flex items-center gap-1.5 self-end sm:self-auto shrink-0">
                              {uiContext.canManageGroupsStructure && (
                                <>
                                  <button
                                    type="button"
                                    disabled={gIdx === 0}
                                    onClick={() => handleMoveGroupOrder(gIdx, -1)}
                                    title="Grubu Yukarı Taşı"
                                    aria-label="Grubu Yukarı Taşı"
                                    className={`w-10 h-10 rounded-xl border flex items-center justify-center disabled:opacity-25 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/70 ${
                                      isLight
                                        ? 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-700'
                                        : 'bg-[#090D16] hover:bg-slate-800 border-slate-700 text-slate-300'
                                    }`}
                                  >
                                    <ArrowUp className="w-4 h-4" aria-hidden="true" />
                                  </button>
                                  <button
                                    type="button"
                                    disabled={gIdx === numGroups - 1}
                                    onClick={() => handleMoveGroupOrder(gIdx, 1)}
                                    title="Grubu Aşağı Taşı"
                                    aria-label="Grubu Aşağı Taşı"
                                    className={`w-10 h-10 rounded-xl border flex items-center justify-center disabled:opacity-25 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/70 ${
                                      isLight
                                        ? 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-700'
                                        : 'bg-[#090D16] hover:bg-slate-800 border-slate-700 text-slate-300'
                                    }`}
                                  >
                                    <ArrowDown className="w-4 h-4" aria-hidden="true" />
                                  </button>
                                </>
                              )}
                              <button
                                type="button"
                                onClick={() => {
                                  setPersonnelGroupFilter(gIdx);
                                  setPersonnelSearchQuery('');
                                  setStaffSubTab('personnel');
                                }}
                                className={`min-h-[40px] h-10 px-3 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/70 ${
                                  isLight
                                    ? 'bg-white hover:bg-rose-50 border-slate-300 text-slate-700 hover:text-rose-700 hover:border-rose-200'
                                    : 'bg-[#090D16] hover:bg-rose-950/40 border-slate-700 text-slate-200 hover:text-rose-300 hover:border-rose-500/40'
                                }`}
                              >
                                <Users className="w-3.5 h-3.5 text-rose-500" />
                                <span>Personeller</span>
                              </button>
                              {uiContext.canManageGroupsStructure && numGroups > 2 && (
                                <button
                                  type="button"
                                  disabled={members.length > 0}
                                  onClick={() => {
                                    const gLabel = groupNames[gIdx] || `${gIdx + 1}. Grup`;
                                    if (members.length > 0) {
                                      setAuthError(
                                        `${gLabel} içinde ${members.length} personel kayıtlı. Personeli taşımadan dolu nöbet grubunu silemezsiniz.`
                                      );
                                      return;
                                    }
                                    if (isRef) {
                                      setConfirmDialog({
                                        title: `${gLabel} Silinsin mi?`,
                                        description: `${gLabel} mevcut referans grubudur. Boş olan bu grubu silmek istediğinizden emin misiniz?`,
                                        confirmLabel: 'Grubu Sil',
                                        variant: 'danger',
                                        onConfirm: () => {
                                          handleRemoveSpecificGroup(gIdx);
                                          setConfirmDialog(null);
                                        },
                                      });
                                    } else {
                                      handleRemoveSpecificGroup(gIdx);
                                    }
                                  }}
                                  title={
                                    members.length > 0
                                      ? `Grupta ${members.length} personel var — önce personeli başka gruba aktarın`
                                      : 'Grubu Sil'
                                  }
                                  aria-label="Grubu Sil"
                                  className={`w-10 h-10 rounded-xl border flex items-center justify-center transition-colors disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/70 ${
                                    isLight
                                      ? 'bg-white hover:bg-rose-50 border-slate-200 text-rose-600'
                                      : 'bg-[#090D16] hover:bg-rose-950/60 border-slate-700 text-rose-400'
                                  }`}
                                >
                                  <Trash2 className="w-4 h-4" aria-hidden="true" />
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* =========================================================
                    CATEGORY C-2: REFERANS VE DÖNGÜ AYARLARI
                   ========================================================= */}
                {adminSection === 'shifts' && shiftsSubTab === 'reference' && !isSecurityUnit && (
                  <div className="space-y-5 animate-fade-in">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                      <div>
                        <h3 className="font-['Outfit',sans-serif] text-base sm:text-lg font-extrabold tracking-tight">
                          Referans ve Döngü Ayarları
                        </h3>
                        <p className={`text-xs mt-0.5 ${mutedText}`}>
                          Bilinen bir nöbet gününü, nöbetçi grubu ve vardiyasını belirleyin. Tüm grupların döngüsü bu referansa göre hesaplanır.
                        </p>
                      </div>
                    </div>

                    {/* Kurulum Yöntemi: Manuel vs PDF / Fotoğraf */}
                    <div
                      className={`p-1 rounded-xl border grid grid-cols-2 gap-1.5 ${
                        isLight
                          ? 'bg-slate-100 border-slate-200/90'
                          : 'bg-[#090D16] border-slate-800'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setRefSetupMode('manual')}
                        className={`min-h-[44px] px-3 py-1.5 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer text-center leading-tight focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/70 ${
                          refSetupMode === 'manual'
                            ? isLight
                              ? 'bg-white text-slate-900 shadow-xs'
                              : 'bg-rose-600 text-white shadow-xs'
                            : isLight
                            ? 'text-slate-600 hover:text-slate-900'
                            : 'text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        <CheckCircle2
                          className={`w-4 h-4 shrink-0 ${
                            refSetupMode === 'manual'
                              ? isLight
                                ? 'text-rose-600'
                                : 'text-white'
                              : 'text-rose-500'
                          }`}
                        />
                        <span>Manuel Referans &amp; Doğrulama</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setRefSetupMode('ai')}
                        className={`min-h-[44px] px-3 py-1.5 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer text-center leading-tight focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/70 ${
                          refSetupMode === 'ai'
                            ? isLight
                              ? 'bg-white text-emerald-700 shadow-xs'
                              : 'bg-emerald-600 text-white shadow-xs'
                            : isLight
                            ? 'text-slate-600 hover:text-slate-900'
                            : 'text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        <FileText
                          className={`w-4 h-4 shrink-0 ${
                            refSetupMode === 'ai'
                              ? isLight
                                ? 'text-emerald-600'
                                : 'text-white'
                              : 'text-emerald-500'
                          }`}
                        />
                        <span>PDF / Fotoğraftan Kur</span>
                      </button>
                    </div>

                    {refSetupMode === 'ai' && (
                      <div className="space-y-3 animate-fade-in">
                        <ShiftScheduleImporter
                          settings={draftPreviewSettings}
                          refHistory={refHistory}
                          notes={notes}
                          isLight={isLight}
                          onUpdateSettings={(nextSettings) => {
                            setNumGroups(nextSettings.numGroups);
                            setIs24Hour(nextSettings.is24HourSystem);
                            setDayStart(nextSettings.dayStart);
                            setDayEnd(nextSettings.dayEnd);
                            setNightStart(nextSettings.nightStart);
                            setNightEnd(nextSettings.nightEnd);
                            setShift24Start(nextSettings.shift24Start);
                            setRestHours(nextSettings.restHours);
                            setDayRestHours(nextSettings.dayRestHours ?? nextSettings.restHours);
                            setNightRestHours(
                              nextSettings.nightRestHours ?? nextSettings.restHours
                            );
                            if (nextSettings.shiftTransition) {
                              setShiftTransition(
                                nextSettings.shiftTransition === 'SAME' ? 'SAME' : 'ALTERNATE'
                              );
                            }
                            if (nextSettings.groupCycleMode) {
                              setGroupCycleMode(nextSettings.groupCycleMode);
                            }
                            setGroupNames(nextSettings.groupNames);
                            setGroupMembers(nextSettings.groupMembers);
                            onUpdateSettings?.(nextSettings);
                          }}
                          onSaveNotes={(nextNotes, nextRefs) => {
                            onSaveNotes?.(nextNotes, nextRefs);
                          }}
                          onSyncLocalRefState={(gIdx, rDate, rType) => {
                            setRefGroupIdx(gIdx);
                            setRefDate(rDate);
                            setRefType(rType);
                          }}
                          onFeedback={(msg) => onTriggerToast('Çizelge Aktarıldı', msg)}
                        />
                        <button
                          type="button"
                          onClick={() => setRefSetupMode('manual')}
                          className={`w-full h-10 rounded-xl border text-xs font-semibold transition cursor-pointer ${
                            isLight
                              ? 'bg-white hover:bg-slate-50 border-slate-300 text-slate-700'
                              : 'bg-slate-900 hover:bg-slate-800 border-slate-700 text-slate-200'
                          }`}
                        >
                          ← Manuel Referans Ayarlarına Dön
                        </button>
                      </div>
                    )}

                    {refSetupMode === 'manual' && (
                      <>
                        {/* Referans Seçimi */}
                        <section className={`p-4 sm:p-5 rounded-2xl border space-y-4 ${subtleCardBg}`}>
                          <div>
                            <label className={labelClass}>
                              {groupCycleMode === 'SECURITY_NWH'
                                ? 'Referans Nöbetçi Güvenlik Personeli / Grubu'
                                : groupCycleMode === 'TECHNICAL_5_2'
                                ? 'Referans Nöbetçi Teknik Personel (5 Kişilik Vardiya)'
                                : 'Referans Nöbetçi Grup / Personel'}
                            </label>
                            <div
                              className={`grid grid-cols-2 ${
                                groupCycleMode === 'SECURITY_NWH' ? 'sm:grid-cols-4' : 'sm:grid-cols-5'
                              } gap-2`}
                            >
                              {Array.from({ length: numGroups }, (_, i) => {
                                const isTechWeekday =
                                  groupCycleMode === 'TECHNICAL_5_2' &&
                                  i >= getTechnicalShiftGroupCount(numGroups);
                                const isSelected = refGroupIdx === i && !isTechWeekday;
                                const slotMembers = resolveSlotPersonnelList(
                                  groupNames[i],
                                  groupMembers[i]
                                );
                                const singlePersonName =
                                  slotMembers.length === 1
                                    ? slotMembers[0]
                                    : groupCycleMode === 'SECURITY_NWH' ||
                                      groupCycleMode === 'TECHNICAL_5_2'
                                    ? slotMembers[0]
                                    : undefined;
                                const gLabel = groupNames[i] || `${i + 1}. Grup`;
                                const showPersonPrimary = Boolean(singlePersonName);
                                return (
                                  <button
                                    key={i}
                                    type="button"
                                    disabled={isTechWeekday}
                                    onClick={() => {
                                      if (!isTechWeekday) setRefGroupIdx(i);
                                    }}
                                    className={`min-h-[44px] py-2 px-2.5 rounded-xl border text-xs font-bold transition-colors flex flex-col justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/70 ${
                                      isTechWeekday
                                        ? 'opacity-50 cursor-not-allowed'
                                        : 'cursor-pointer'
                                    } ${
                                      showPersonPrimary ? 'text-left' : 'items-center text-center'
                                    } ${
                                      isSelected
                                        ? groupCycleMode === 'SECURITY_NWH'
                                          ? 'bg-teal-600 border-teal-500 text-white shadow-xs'
                                          : groupCycleMode === 'TECHNICAL_5_2'
                                          ? 'bg-emerald-600 border-emerald-500 text-white shadow-xs'
                                          : 'bg-rose-600 border-rose-500 text-white shadow-xs'
                                        : isLight
                                        ? 'bg-slate-50 hover:bg-slate-100 border-slate-300 text-slate-700'
                                        : 'bg-[#090D16] hover:bg-slate-800 border-slate-700 text-slate-200'
                                    }`}
                                  >
                                    <span className="truncate w-full">
                                      {showPersonPrimary ? singlePersonName : gLabel}
                                    </span>
                                    {showPersonPrimary && (
                                      <span
                                        className={`text-[10px] font-semibold truncate w-full ${
                                          isSelected ? 'text-white/85' : mutedText
                                        }`}
                                      >
                                        {isTechWeekday
                                          ? 'Hafta İçi Gündüz / Mesai'
                                          : isGenericGroupLabel(gLabel)
                                          ? `${i + 1}. Sıra · ${gLabel}`
                                          : `${i + 1}. Vardiya Personeli`}
                                      </span>
                                    )}
                                  </button>
                                );
                              })}
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                            <div>
                              <div className="flex items-center justify-between mb-1.5">
                                <label className="text-xs font-semibold">Referans Nöbet Tarihi</label>
                                <button
                                  type="button"
                                  onClick={() => {
                                    const todayIso = toISODate(new Date());
                                    setRefDate(todayIso);
                                    if (
                                      groupCycleMode === 'SECURITY_NWH' &&
                                      !isWeekendOrOfficialHoliday(todayIso)
                                    ) {
                                      setRefType('AKSAM');
                                    }
                                  }}
                                  className="text-[11px] font-bold text-rose-500 hover:text-rose-400 hover:underline cursor-pointer"
                                >
                                  Bugünü Seç
                                </button>
                              </div>
                              <input
                                type="date"
                                value={refDate}
                                onChange={(e) => {
                                  const nextISO = e.target.value;
                                  setRefDate(nextISO);
                                  if (
                                    groupCycleMode === 'SECURITY_NWH' &&
                                    nextISO &&
                                    !isWeekendOrOfficialHoliday(nextISO)
                                  ) {
                                    setRefType('AKSAM');
                                  }
                                }}
                                className={`${inputClass} font-mono tabular-nums`}
                              />
                            </div>

                            {!is24Hour && (
                              <div>
                                <label className={labelClass}>O Günkü Vardiya Türü</label>
                                <div className="grid grid-cols-2 gap-2">
                                  <button
                                    type="button"
                                    disabled={
                                      groupCycleMode === 'SECURITY_NWH' &&
                                      Boolean(refDate) &&
                                      !isWeekendOrOfficialHoliday(refDate)
                                    }
                                    onClick={() => setRefType('GUNDUZ')}
                                    className={`min-h-[44px] h-11 px-3 rounded-xl border text-xs font-bold transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/70 ${
                                      refType === 'GUNDUZ'
                                        ? 'bg-amber-500 border-amber-400 text-slate-950 shadow-xs'
                                        : isLight
                                        ? 'bg-slate-50 hover:bg-slate-100 border-slate-300 text-slate-700'
                                        : 'bg-[#090D16] hover:bg-slate-800 border-slate-700 text-slate-300'
                                    }`}
                                  >
                                    Sabah / Gündüz (S)
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setRefType('AKSAM')}
                                    className={`min-h-[44px] h-11 px-3 rounded-xl border text-xs font-bold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/70 ${
                                      refType === 'AKSAM'
                                        ? 'bg-rose-600 border-rose-500 text-white shadow-xs'
                                        : isLight
                                        ? 'bg-slate-50 hover:bg-slate-100 border-slate-300 text-slate-700'
                                        : 'bg-[#090D16] hover:bg-slate-800 border-slate-700 text-slate-300'
                                    }`}
                                  >
                                    Akşam / Gece (A)
                                  </button>
                                </div>
                                {groupCycleMode === 'SECURITY_NWH' &&
                                  Boolean(refDate) &&
                                  !isWeekendOrOfficialHoliday(refDate) && (
                                    <p className={`text-[11px] mt-1.5 ${mutedText}`}>
                                      Hafta içi günlerde güvenlik gündüz nöbeti yoktur; başlangıç Akşam ({nightStart}) üzerinden hesaplanır.
                                    </p>
                                  )}
                              </div>
                            )}
                          </div>

                          {groupCycleMode === 'SECURITY_NWH' && numGroups > 1 && (
                            <div
                              className={`pt-3 border-t space-y-2 ${borderHairline}`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-bold">
                                  Güvenlik Gece Nöbet Döngü Sırası (1 → {numGroups})
                                </span>
                                <span className={`text-[11px] ${mutedText}`}>
                                  Ardışık gece sırasını oklarla ayarlayın
                                </span>
                              </div>
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                                {(() => {
                                  const secOrder = getSecurityCycleOrder(numGroups);
                                  return secOrder.map((gIdx, pos) => {
                                    const firstMember = (groupMembers[gIdx] || '')
                                      .split(/[,;\n]+/)
                                      .map((s) => s.trim())
                                      .filter(Boolean)[0];
                                    const gLabel = groupNames[gIdx] || `${gIdx + 1}. Grup`;
                                    return (
                                      <div
                                        key={`bureau-sec-order-${pos}-${gIdx}`}
                                        className={`px-2.5 py-2 rounded-xl border flex items-center justify-between gap-2 text-xs ${
                                          refGroupIdx === gIdx
                                            ? isLight
                                              ? 'bg-teal-50 border-teal-300 text-teal-950'
                                              : 'bg-teal-950/35 border-teal-500/40 text-teal-100'
                                            : isLight
                                            ? 'bg-slate-50 border-slate-200 text-slate-800'
                                            : 'bg-slate-900/80 border-slate-800 text-slate-200'
                                        }`}
                                      >
                                        <div className="flex items-center gap-2 min-w-0">
                                          <span className="w-5 h-5 rounded-md bg-teal-600/20 text-teal-500 text-[10px] font-black flex items-center justify-center shrink-0">
                                            {pos + 1}
                                          </span>
                                          <span className="font-bold truncate">
                                            {firstMember ? `${firstMember} (${gLabel})` : gLabel}
                                          </span>
                                        </div>
                                        <div className="flex items-center gap-1 shrink-0">
                                          <button
                                            type="button"
                                            disabled={pos === 0}
                                            onClick={() =>
                                              handleSwapGroupPair(gIdx, secOrder[pos - 1])
                                            }
                                            className={`w-7 h-7 rounded-lg border flex items-center justify-center transition cursor-pointer disabled:opacity-30 ${
                                              isLight
                                                ? 'bg-white hover:bg-slate-100 border-slate-300 text-slate-700'
                                                : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-200'
                                            }`}
                                            title="Önceki Sıraya Al"
                                            aria-label="Önceki Sıraya Al"
                                          >
                                            <ArrowUp className="w-3.5 h-3.5" aria-hidden="true" />
                                          </button>
                                          <button
                                            type="button"
                                            disabled={pos === secOrder.length - 1}
                                            onClick={() =>
                                              handleSwapGroupPair(gIdx, secOrder[pos + 1])
                                            }
                                            className={`w-7 h-7 rounded-lg border flex items-center justify-center transition cursor-pointer disabled:opacity-30 ${
                                              isLight
                                                ? 'bg-white hover:bg-slate-100 border-slate-300 text-slate-700'
                                                : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-200'
                                            }`}
                                            title="Sonraki Sıraya Al"
                                            aria-label="Sonraki Sıraya Al"
                                          >
                                            <ArrowDown className="w-3.5 h-3.5" aria-hidden="true" />
                                          </button>
                                        </div>
                                      </div>
                                    );
                                  });
                                })()}
                              </div>
                            </div>
                          )}
                        </section>

                        {/* REFERANS DEĞİŞİKLİĞİ ETKİ ANALİZİ UYARISI */}
                        {hasRefChanged && editingUnitDoc && (
                          <section
                            className={`p-4 rounded-2xl border space-y-3 animate-fade-in ${
                              isLight
                                ? 'bg-amber-50/85 border-amber-300 text-amber-950'
                                : 'bg-amber-950/25 border-amber-500/40 text-amber-100'
                            }`}
                          >
                            <div className="flex items-start gap-2.5">
                              <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                              <div className="min-w-0">
                                <h4 className="text-xs sm:text-sm font-bold">
                                  Referans Değişikliği Tüm Grupları Etkileyecek
                                </h4>
                                <p className="text-[11px] leading-relaxed opacity-90 mt-0.5">
                                  Kaydettiğinizde tüm {numGroups} grubun geçmiş ve gelecek vardiya günleri yeni referansa göre güncellenir. Aşağıdaki karşılaştırmayı kontrol edin:
                                </p>
                              </div>
                            </div>

                            {refImpactComparison.length > 0 && (
                              <div className="overflow-x-auto">
                                <div
                                  className={`min-w-[400px] rounded-xl border overflow-hidden text-xs ${
                                    isLight
                                      ? 'bg-white border-amber-200 divide-y divide-amber-100'
                                      : 'bg-[#090D16]/85 border-amber-500/25 divide-y divide-slate-800'
                                  }`}
                                >
                                  <div className="grid grid-cols-3 px-3 py-2 text-[10px] font-bold uppercase tracking-wider opacity-75">
                                    <span>Tarih</span>
                                    <span>Mevcut Kayıtlı</span>
                                    <span className="text-rose-500">Yeni Döngü</span>
                                  </div>
                                  {refImpactComparison.map((row) => (
                                    <div
                                      key={`cmp-${row.iso}`}
                                      className="grid grid-cols-3 px-3 py-2 items-center gap-2"
                                    >
                                      <span className="font-mono tabular-nums font-semibold">
                                        {trDateFormatter(row.iso)}
                                      </span>
                                      <span className={`truncate ${mutedText}`}>{row.oldSummary}</span>
                                      <span className="font-bold text-rose-500 truncate">
                                        {row.newSummary}
                                      </span>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            )}
                          </section>
                        )}

                        {/* Canlı Döngü Doğrulama Önizlemesi */}
                        <section className={`p-4 sm:p-5 rounded-2xl border space-y-3 ${subtleCardBg}`}>
                          <div className="flex items-center justify-between gap-2 flex-wrap">
                            <h4 className="font-['Outfit',sans-serif] text-sm font-bold tracking-tight">
                              Canlı {sevenDayPreview.length} Günlük Döngü Doğrulaması
                            </h4>
                            <span className={`text-xs ${mutedText}`}>
                              Kaydetmeden önce nöbet sırasını teyit edin
                            </span>
                          </div>

                          <div className="overflow-x-auto">
                            <div
                              className={`min-w-[440px] rounded-xl border overflow-hidden ${borderHairline} ${
                                isLight ? 'bg-white' : 'bg-[#090D16]/80'
                              }`}
                            >
                              <div
                                className={`grid ${
                                  groupCycleMode === 'SECURITY_NWH' || groupCycleMode === 'TECHNICAL_5_2'
                                    ? 'grid-cols-4'
                                    : 'grid-cols-3'
                                } px-3.5 py-2.5 text-[11px] font-bold border-b ${borderHairline} ${
                                  isLight ? 'bg-slate-100 text-slate-600' : 'bg-slate-900/90 text-slate-400'
                                }`}
                              >
                                <span>Tarih / Gün</span>
                                <span className="font-mono tabular-nums">Sabah ({dayStart}–{dayEnd})</span>
                                <span className="font-mono tabular-nums">Akşam ({nightStart}–{nightEnd})</span>
                                {(groupCycleMode === 'SECURITY_NWH' || groupCycleMode === 'TECHNICAL_5_2') && (
                                  <span className="text-amber-500">
                                    {groupCycleMode === 'TECHNICAL_5_2' ? 'Sarı Yedek' : 'İcapçı'}
                                  </span>
                                )}
                              </div>
                              <div className={`divide-y ${isLight ? 'divide-slate-200' : 'divide-slate-800/90'}`}>
                                {sevenDayPreview.map((row) => (
                                  <div
                                    key={row.iso}
                                    className={`grid ${
                                      groupCycleMode === 'SECURITY_NWH' || groupCycleMode === 'TECHNICAL_5_2'
                                        ? 'grid-cols-4'
                                        : 'grid-cols-3'
                                    } px-3.5 py-2.5 text-xs items-center gap-2 ${
                                      row.isRefDay
                                        ? isLight
                                          ? 'bg-rose-50/80 font-bold'
                                          : 'bg-rose-950/30 font-bold'
                                        : row.holidayName
                                        ? isLight
                                          ? 'bg-rose-50/45'
                                          : 'bg-rose-950/15'
                                        : row.isWeekend
                                        ? isLight
                                          ? 'bg-sky-50/45'
                                          : 'bg-sky-950/15'
                                        : ''
                                    }`}
                                  >
                                    <div className="min-w-0">
                                      <div className="font-mono tabular-nums truncate flex items-center gap-1.5">
                                        <span>{trDateFormatter(row.iso)}</span>
                                        <span
                                          className={`text-[10px] font-sans font-semibold ${
                                            row.isWeekend || row.holidayName
                                              ? 'text-rose-400'
                                              : mutedText
                                          }`}
                                        >
                                          {row.weekdayShort}
                                        </span>
                                        {row.isRefDay && (
                                          <span className="text-[10px] font-sans font-bold text-rose-500">
                                            (Ref)
                                          </span>
                                        )}
                                      </div>
                                      {row.holidayName && (
                                        <div className="text-[10px] font-semibold text-rose-400 truncate">
                                          {row.holidayName}
                                        </div>
                                      )}
                                    </div>
                                    <span
                                      className={`font-semibold truncate ${
                                        row.dayLabel.startsWith('—')
                                          ? mutedText
                                          : isLight
                                          ? 'text-amber-700'
                                          : 'text-amber-400'
                                      }`}
                                    >
                                      {row.dayLabel}
                                    </span>
                                    <span
                                      className={`font-semibold truncate ${
                                        isLight ? 'text-sky-700' : 'text-sky-400'
                                      }`}
                                    >
                                      {row.nightLabel}
                                    </span>
                                    {(groupCycleMode === 'SECURITY_NWH' ||
                                      groupCycleMode === 'TECHNICAL_5_2') && (
                                      <span
                                        className={`font-semibold truncate ${
                                          isLight ? 'text-amber-700' : 'text-amber-400'
                                        }`}
                                      >
                                        {row.standbyLabel}
                                      </span>
                                    )}
                                  </div>
                                ))}
                              </div>
                            </div>
                          </div>
                        </section>
                      </>
                    )}
                  </div>
                )}

                {/* =========================================================
                    CATEGORY B-1: PERSONEL LİSTESİ
                   ========================================================= */}
                {adminSection === 'staff' && staffSubTab === 'personnel' && (
                  <div className="space-y-5 animate-fade-in">
                    <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2.5">
                      <div>
                        <h3 className="font-['Outfit',sans-serif] text-base sm:text-lg font-extrabold tracking-tight">
                          Personel Listesi
                        </h3>
                        <p className={`text-xs mt-0.5 ${mutedText}`}>
                          {isPersonBasedUnit ? (
                            <>
                              Bu birim personel bazlı çalışır. Tüm birim için tek bir{' '}
                              <strong>Birim Sorumlusu</strong> atanır (vardiyalı personelden 1
                              kişi veya vardiya dışı başka bir personel).
                            </>
                          ) : (
                            <>
                              1. isim <strong>Grup Sorumlusu</strong>, 2. isim{' '}
                              <strong>Sorumlu Yardımcısı</strong> olarak çizelgeye otomatik işlenir.
                            </>
                          )}
                        </p>
                      </div>

                      {totalPersonnelCount > 0 && uiContext.lockedGroupIdx === null && (
                        <button
                          type="button"
                          onClick={() => {
                            setConfirmDialog({
                              title: 'Tüm Personel Listesi Temizlensin mi?',
                              description: `${numGroups} gruptaki toplam ${totalPersonnelCount} personel kaydı boşaltılacak. Değişiklik kaydedilmeden sunucuya yansımaz.`,
                              confirmLabel: 'Listeyi Temizle',
                              variant: 'danger',
                              onConfirm: () => {
                                setGroupMembers(Array.from({ length: numGroups }, () => ''));
                                setQuickAddByGroup({});
                                setConfirmDialog(null);
                              },
                            });
                          }}
                          className={`min-h-[40px] h-10 px-3.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap self-start sm:self-auto shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/70 ${
                            isLight
                              ? 'bg-white hover:bg-rose-50 border-rose-200 text-rose-600'
                              : 'bg-rose-950/30 hover:bg-rose-950/60 border-rose-500/35 text-rose-300'
                          }`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Listeyi Temizle</span>
                        </button>
                      )}
                    </div>

                    {isPersonBasedUnit && (
                      <div
                        className={`rounded-2xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                          isLight
                            ? 'bg-amber-50/75 border-amber-200/90'
                            : 'bg-amber-950/20 border-amber-500/30'
                        }`}
                      >
                        <div className="flex items-start gap-3 min-w-0">
                          <div
                            className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                              isLight
                                ? 'bg-amber-100 text-amber-700 border border-amber-200'
                                : 'bg-amber-500/20 text-amber-300 border border-amber-500/35'
                            }`}
                          >
                            <Crown className="w-5 h-5" aria-hidden="true" />
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <h4 className="font-['Outfit',sans-serif] text-sm font-extrabold tracking-tight">
                                Birim Sorumlusu
                              </h4>
                              {unitSupervisorName.trim() ? (
                                <span
                                  className={`px-2 py-0.5 rounded-md text-[10px] font-bold border ${
                                    flatPersonnelList.some((p) =>
                                      isSamePersonNameTR(p.name, unitSupervisorName)
                                    )
                                      ? isLight
                                        ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                                        : 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
                                      : isLight
                                      ? 'bg-indigo-50 border-indigo-200 text-indigo-700'
                                      : 'bg-indigo-500/15 border-indigo-500/30 text-indigo-300'
                                  }`}
                                >
                                  {flatPersonnelList.some((p) =>
                                    isSamePersonNameTR(p.name, unitSupervisorName)
                                  )
                                    ? 'Vardiyalı Personel'
                                    : 'Vardiya Dışı Personel'}
                                </span>
                              ) : (
                                <span
                                  className={`px-2 py-0.5 rounded-md text-[10px] font-bold border ${
                                    isLight
                                      ? 'bg-slate-100 border-slate-200 text-slate-600'
                                      : 'bg-slate-800 border-slate-700 text-slate-300'
                                  }`}
                                >
                                  Atanmadı
                                </span>
                              )}
                            </div>
                            <p className="text-xs sm:text-sm font-bold mt-0.5 truncate">
                              {unitSupervisorName.trim() ||
                                'Henüz Birim Sorumlusu belirlenmedi'}
                            </p>
                            <p className={`text-[11px] mt-0.5 ${mutedText}`}>
                              Vardiyalı personellerden birini seçebilir veya vardiyasız çalışan başka
                              bir personeli (ör. gündüz teknik sorumlusu) atayabilirsiniz.
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 flex-wrap shrink-0 self-start sm:self-center">
                          {unitSupervisorName.trim() &&
                            onInspectPersonnelPanel &&
                            editingUnitDoc &&
                            (isSuperAdmin || isTestAdmin) && (
                              <button
                                type="button"
                                onClick={() => {
                                  const matchedShift = flatPersonnelList.find((p) =>
                                    isSamePersonNameTR(p.name, unitSupervisorName)
                                  );
                                  onInspectPersonnelPanel({
                                    unit: {
                                      ...editingUnitDoc,
                                      unitSupervisorName: unitSupervisorName.trim(),
                                    },
                                    groupIdx: matchedShift ? matchedShift.groupIdx : 0,
                                    personName: unitSupervisorName.trim(),
                                  });
                                }}
                                title="Birim Sorumlusunun Bireysel Paneline Gir"
                                className={`h-9 px-3 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                                  isLight
                                    ? 'bg-sky-50 hover:bg-sky-100 border-sky-200 text-sky-700'
                                    : 'bg-sky-950/45 hover:bg-sky-900/60 border-sky-500/40 text-sky-300'
                                }`}
                              >
                                <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>Paneline Gir</span>
                              </button>
                            )}
                          {canEditSelectedUnit && (
                            <button
                              type="button"
                              onClick={() => handleOpenUnitSupervisorModal()}
                              className="h-9 px-3.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors shadow-xs"
                            >
                              <Crown className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>
                                {unitSupervisorName.trim() ? 'Değiştir' : 'Birim Sorumlusu Ata'}
                              </span>
                            </button>
                          )}
                          {canEditSelectedUnit && unitSupervisorName.trim() && (
                            <button
                              type="button"
                              disabled={clearingUnitSupervisor}
                              onClick={() => void handleClearUnitSupervisor()}
                              className={`h-9 px-3 rounded-xl border text-xs font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors disabled:opacity-45 ${
                                isLight
                                  ? 'bg-white hover:bg-rose-50 border-rose-200 text-rose-600'
                                  : 'bg-rose-950/30 hover:bg-rose-950/60 border-rose-500/35 text-rose-300'
                              }`}
                            >
                              <X className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Kaldır</span>
                            </button>
                          )}
                        </div>
                      </div>
                    )}

                    {uiContext.lockedGroupIdx !== null && (
                      <div
                        className={`rounded-xl border px-3.5 py-2.5 text-xs font-semibold ${
                          isLight
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                            : 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300'
                        }`}
                      >
                        🔒 Grup Sorumlusu (GROUP_ADMIN) kapsamı aktif: Yalnızca{' '}
                        <strong>
                          {groupNames[uiContext.lockedGroupIdx] ||
                            `${uiContext.lockedGroupIdx + 1}. Grup`}
                        </strong>{' '}
                        personelini görüntüleyebilir ve düzenleyebilirsiniz.
                      </div>
                    )}

                    {/* Arama ve Grup Filtresi */}
                    <div className="space-y-2.5">
                      <div className="relative">
                        <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="text"
                          value={personnelSearchQuery}
                          onChange={(e) => setPersonnelSearchQuery(e.target.value)}
                          placeholder="Personel adı ara..."
                          className={`${inputClass} pl-10`}
                        />
                        {personnelSearchQuery && (
                          <button
                            type="button"
                            onClick={() => setPersonnelSearchQuery('')}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-200 cursor-pointer"
                            aria-label="Aramayı temizle"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        )}
                      </div>

                      {uiContext.lockedGroupIdx === null && (
                        <div className="flex flex-wrap items-center justify-center sm:justify-start gap-1.5">
                          <button
                            type="button"
                            onClick={() => setPersonnelGroupFilter('ALL')}
                            className={`min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors cursor-pointer font-mono tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/70 ${
                              personnelGroupFilter === 'ALL'
                                ? 'bg-rose-600 border-rose-500 text-white shadow-xs'
                                : isLight
                                ? 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                                : 'bg-[#0F172A] border-slate-800 text-slate-300 hover:bg-slate-800'
                            }`}
                          >
                            <span className="font-sans">Tümü</span> ({totalPersonnelCount})
                          </button>
                          {Array.from({ length: numGroups }, (_, idx) => {
                            const isSelected = personnelGroupFilter === idx;
                            const count = allPersonnelByGroup[idx]?.length || 0;
                            const isEmpty = count === 0;
                            return (
                              <button
                                key={`pfilter-${idx}`}
                                type="button"
                                onClick={() => setPersonnelGroupFilter(idx)}
                                className={`min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 font-mono tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/70 ${
                                  isSelected
                                    ? 'bg-rose-600 border-rose-500 text-white shadow-xs'
                                    : isEmpty
                                    ? isLight
                                      ? 'bg-amber-50 border-amber-300 text-amber-800 hover:bg-amber-100/70'
                                      : 'bg-amber-950/30 border-amber-500/40 text-amber-300 hover:bg-amber-950/50'
                                    : isLight
                                    ? 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                                    : 'bg-[#0F172A] border-slate-800 text-slate-300 hover:bg-slate-800'
                                }`}
                              >
                                {isEmpty && !isSelected && (
                                  <span className="w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0" />
                                )}
                                <span className="font-sans">
                                  {groupNames[idx] || `${idx + 1}. Grup`}
                                </span>
                                <span>({count})</span>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    {/* Grup Personel Kartları (2-column grid on desktop when viewing all groups) */}
                    <div
                      className={
                        personnelGroupFilter === 'ALL' && uiContext.lockedGroupIdx === null
                          ? 'grid grid-cols-1 xl:grid-cols-2 gap-4 items-start'
                          : 'space-y-4 max-w-3xl'
                      }
                    >
                      {Array.from({ length: numGroups }, (_, gIdx) => {
                        if (uiContext.lockedGroupIdx !== null && uiContext.lockedGroupIdx !== gIdx) {
                          return null;
                        }
                        if (personnelGroupFilter !== 'ALL' && personnelGroupFilter !== gIdx) {
                          return null;
                        }
                        const members = allPersonnelByGroup[gIdx] || [];
                        const isEmptyGroup = members.length === 0;
                        const qNorm = personnelSearchQuery.trim().toLocaleLowerCase('tr-TR');
                        const indexedMembers = members
                          .map((person, mIdx) => ({ person, mIdx }))
                          .filter(
                            ({ person }) =>
                              !qNorm || person.toLocaleLowerCase('tr-TR').includes(qNorm)
                          );
                        if (qNorm && indexedMembers.length === 0) {
                          return null;
                        }

                        const isBulkOpen = Boolean(expandedBulkByGroup[gIdx]);
                        const quickVal = quickAddByGroup[gIdx] || '';

                        return (
                          <div
                            key={gIdx}
                            className={`p-4 rounded-2xl border space-y-3.5 ${subtleCardBg} ${
                              isEmptyGroup
                                ? isLight
                                  ? 'border-amber-300/90'
                                  : 'border-amber-500/35'
                                : ''
                            }`}
                          >
                            {/* Grup Başlığı & Araçlar */}
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                              <div className="flex items-center gap-2.5 flex-wrap">
                                <span
                                  className={`w-8 h-8 rounded-lg text-xs font-mono font-black flex items-center justify-center shrink-0 tabular-nums ${
                                    isEmptyGroup
                                      ? isLight
                                        ? 'bg-amber-100 text-amber-800 border border-amber-300'
                                        : 'bg-amber-500/15 text-amber-300 border border-amber-500/35'
                                      : 'bg-rose-600 text-white shadow-xs'
                                  }`}
                                >
                                  {gIdx + 1}
                                </span>
                                <span className="font-['Outfit',sans-serif] text-sm font-bold tracking-tight">
                                  {groupNames[gIdx] || `${gIdx + 1}. Grup`}
                                </span>
                                <span className={`text-xs font-mono tabular-nums ${mutedText}`}>
                                  ({members.length} personel)
                                </span>
                                {isEmptyGroup && (
                                  <span
                                    className={`px-2 py-0.5 rounded-md border text-[10px] font-bold inline-flex items-center gap-1 ${
                                      isLight
                                        ? 'bg-amber-50 border-amber-300 text-amber-800'
                                        : 'bg-amber-500/15 border-amber-500/35 text-amber-300'
                                    }`}
                                  >
                                    <AlertTriangle className="w-3 h-3 shrink-0" />
                                    <span>Boş grup</span>
                                  </span>
                                )}
                              </div>

                              <button
                                type="button"
                                onClick={() =>
                                  setExpandedBulkByGroup((prev) => ({
                                    ...prev,
                                    [gIdx]: !prev[gIdx],
                                  }))
                                }
                                className={`min-h-[38px] px-3 rounded-xl border text-[11px] font-semibold transition-colors cursor-pointer self-start sm:self-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/70 ${
                                  isBulkOpen
                                    ? 'bg-rose-600 border-rose-500 text-white'
                                    : isLight
                                    ? 'bg-slate-50 hover:bg-slate-100 border-slate-300 text-slate-700'
                                    : 'bg-[#090D16] hover:bg-slate-800 border-slate-700 text-slate-300'
                                }`}
                              >
                                {isBulkOpen ? 'Toplu Alanı Kapat' : 'Toplu Liste Yapıştır'}
                              </button>
                            </div>

                            {/* Hızlı Personel Ekleme Satırı */}
                            <div className="flex items-center gap-2">
                              <input
                                type="text"
                                value={quickVal}
                                onChange={(e) =>
                                  setQuickAddByGroup((prev) => ({
                                    ...prev,
                                    [gIdx]: e.target.value,
                                  }))
                                }
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    e.preventDefault();
                                    handleQuickAddMembersToGroup(gIdx);
                                  }
                                }}
                                placeholder="Personel adı yazın (virgülle çoklu ekleyebilirsiniz)..."
                                className={inputClass}
                              />
                              <button
                                type="button"
                                disabled={!quickVal.trim()}
                                onClick={() => handleQuickAddMembersToGroup(gIdx)}
                                className="min-h-[44px] h-11 px-4 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-40 text-white text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer shrink-0 whitespace-nowrap shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/70"
                              >
                                <Plus className="w-4 h-4" />
                                <span>Ekle</span>
                              </button>
                            </div>

                            {/* Sıralı Personel Listesi (Satır İçi Düzenleme, Sıra ve Grup Aktarımı) */}
                            {indexedMembers.length === 0 ? (
                              <div
                                className={`p-4 rounded-xl border text-center text-xs ${
                                  isEmptyGroup
                                    ? isLight
                                      ? 'bg-amber-50/60 border-amber-200 text-amber-800'
                                      : 'bg-amber-950/20 border-amber-500/30 text-amber-200'
                                    : `${borderHairline} ${mutedText}`
                                }`}
                              >
                                Bu grupta henüz kayıtlı personel bulunmuyor.
                              </div>
                            ) : (
                              <div
                                className={`rounded-xl border divide-y overflow-hidden ${borderHairline} ${
                                  isLight
                                    ? 'divide-slate-200 bg-white'
                                    : 'divide-slate-800/90 bg-[#090D16]/70'
                                }`}
                              >
                                {indexedMembers.map(({ person, mIdx }) => {
                                  const rowKey = `${gIdx}-${mIdx}`;
                                  const isEditingThis = editingMemberKey === rowKey;
                                  const isUnitSupPerson = Boolean(
                                    isPersonBasedUnit &&
                                      unitSupervisorName.trim() &&
                                      isSamePersonNameTR(person, unitSupervisorName)
                                  );
                                  const isHighlightedLeader = isPersonBasedUnit
                                    ? isUnitSupPerson
                                    : mIdx === 0;
                                  const isHighlightedDeputy = !isPersonBasedUnit && mIdx === 1;
                                  const roleTag = isPersonBasedUnit
                                    ? isUnitSupPerson
                                      ? 'Birim Sorumlusu'
                                      : 'Personel'
                                    : mIdx === 0
                                    ? 'Grup Sorumlusu'
                                    : mIdx === 1
                                    ? 'Sorumlu Yrd.'
                                    : 'Personel';
                                  const roleColorClass = isHighlightedLeader
                                    ? isLight
                                      ? 'text-rose-600 font-bold'
                                      : 'text-rose-400 font-bold'
                                    : isHighlightedDeputy
                                    ? isLight
                                      ? 'text-sky-700 font-bold'
                                      : 'text-sky-400 font-bold'
                                    : mutedText;

                                  return (
                                    <div
                                      key={`${person}-${mIdx}`}
                                      className="px-3 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                                    >
                                      <div className="flex items-center gap-2.5 min-w-0 flex-1">
                                        <span
                                          className={`w-6 h-6 rounded-md text-[11px] font-mono font-bold flex items-center justify-center shrink-0 tabular-nums ${
                                            isHighlightedLeader
                                              ? isLight
                                                ? 'bg-rose-100 text-rose-700'
                                                : 'bg-rose-500/20 text-rose-400'
                                              : isHighlightedDeputy
                                              ? isLight
                                                ? 'bg-sky-100 text-sky-700'
                                                : 'bg-sky-500/20 text-sky-400'
                                              : isLight
                                              ? 'bg-slate-100 text-slate-600'
                                              : 'bg-slate-800 text-slate-400'
                                          }`}
                                        >
                                          {mIdx + 1}
                                        </span>

                                        {isEditingThis ? (
                                          <div className="flex items-center gap-1.5 flex-1 min-w-0">
                                            <input
                                              type="text"
                                              value={editingMemberDraft}
                                              autoFocus
                                              onChange={(e) => setEditingMemberDraft(e.target.value)}
                                              onKeyDown={(e) => {
                                                if (e.key === 'Enter') {
                                                  e.preventDefault();
                                                  handleRenameMemberInGroup(
                                                    gIdx,
                                                    mIdx,
                                                    editingMemberDraft
                                                  );
                                                } else if (e.key === 'Escape') {
                                                  setEditingMemberKey(null);
                                                  setEditingMemberDraft('');
                                                }
                                              }}
                                              className={`min-h-[38px] h-9 px-2.5 rounded-lg border text-xs font-bold outline-none flex-1 min-w-0 ${
                                                isLight
                                                  ? 'bg-white border-rose-500 text-slate-900 focus:ring-2 focus:ring-rose-500/20'
                                                  : 'bg-[#0F172A] border-rose-500 text-white focus:ring-2 focus:ring-rose-500/20'
                                              }`}
                                            />
                                            <button
                                              type="button"
                                              onClick={() =>
                                                handleRenameMemberInGroup(
                                                  gIdx,
                                                  mIdx,
                                                  editingMemberDraft
                                                )
                                              }
                                              className="w-9 h-9 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white flex items-center justify-center shrink-0 cursor-pointer"
                                              title="Adı Kaydet"
                                              aria-label="Adı Kaydet"
                                            >
                                              <Check className="w-4 h-4" aria-hidden="true" />
                                            </button>
                                            <button
                                              type="button"
                                              onClick={() => {
                                                setEditingMemberKey(null);
                                                setEditingMemberDraft('');
                                              }}
                                              className={`w-9 h-9 rounded-lg border flex items-center justify-center shrink-0 cursor-pointer ${
                                                isLight
                                                  ? 'bg-white border-slate-300 text-slate-600'
                                                  : 'bg-[#0F172A] border-slate-700 text-slate-300'
                                              }`}
                                              title="İptal"
                                              aria-label="Düzenlemeyi İptal Et"
                                            >
                                              <X className="w-4 h-4" aria-hidden="true" />
                                            </button>
                                          </div>
                                        ) : (
                                          <>
                                            <span className="text-xs sm:text-sm font-bold truncate">
                                              {person}
                                            </span>
                                            <span className={`text-[11px] shrink-0 ${roleColorClass}`}>
                                              · {roleTag}
                                            </span>
                                            {monthlyPersonnelHoursMap[rowKey] && (
                                              <span
                                                className={`ml-auto text-[10px] font-mono font-semibold tabular-nums px-2 py-0.5 rounded-md shrink-0 ${
                                                  isLight
                                                    ? 'bg-slate-100 text-slate-700'
                                                    : 'bg-slate-800/90 text-slate-300'
                                                }`}
                                                title={`${monthlyPersonnelHoursMap[rowKey].monthLabel}: ${monthlyPersonnelHoursMap[rowKey].hours} saat (${monthlyPersonnelHoursMap[rowKey].shifts} vardiya)`}
                                              >
                                                {monthlyPersonnelHoursMap[rowKey].hours} saat
                                              </span>
                                            )}
                                          </>
                                        )}
                                      </div>

                                      {!isEditingThis && (
                                        <div className="flex items-center gap-1.5 flex-wrap justify-end self-end sm:self-auto shrink-0">
                                          {canEditSelectedUnit && (
                                            <button
                                              type="button"
                                              onClick={() =>
                                                isPersonBasedUnit
                                                  ? handleOpenUnitSupervisorModal(person)
                                                  : handleOpenAssignGroupSupervisor(
                                                      gIdx,
                                                      mIdx,
                                                      person
                                                    )
                                              }
                                              title={
                                                isPersonBasedUnit
                                                  ? isUnitSupPerson
                                                    ? 'Aktif Birim Sorumlusu (Düzenle)'
                                                    : 'Birim Sorumlusu Olarak Ata'
                                                  : mIdx === 0
                                                  ? 'Aktif Grup Sorumlusu (GS Hesabı / Yetki Tanımla)'
                                                  : 'Grup Sorumlusu Olarak Ata'
                                              }
                                              aria-label={
                                                isPersonBasedUnit
                                                  ? isUnitSupPerson
                                                    ? `${person} birim sorumlusu ayarını düzenle`
                                                    : `${person} personelini birim sorumlusu ata`
                                                  : mIdx === 0
                                                  ? `${person} grup sorumlusu yetkisini düzenle`
                                                  : `${person} personelini grup sorumlusu ata`
                                              }
                                              className={`h-9 px-2 sm:px-2.5 rounded-lg border text-[11px] font-bold inline-flex items-center justify-center gap-1 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/70 ${
                                                isHighlightedLeader
                                                  ? isLight
                                                    ? 'bg-rose-50 hover:bg-rose-100 border-rose-200 text-rose-700'
                                                    : 'bg-rose-500/15 hover:bg-rose-500/25 border-rose-500/35 text-rose-300'
                                                  : isLight
                                                  ? 'bg-amber-50 hover:bg-amber-100 border-amber-200 text-amber-800'
                                                  : 'bg-amber-500/15 hover:bg-amber-500/25 border-amber-500/35 text-amber-300'
                                              }`}
                                            >
                                              <Crown className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                                              <span className="hidden sm:inline">
                                                {isPersonBasedUnit
                                                  ? isUnitSupPerson
                                                    ? 'BS'
                                                    : 'BS Ata'
                                                  : mIdx === 0
                                                  ? 'GS'
                                                  : 'GS Ata'}
                                              </span>
                                            </button>
                                          )}
                                          {onInspectPersonnelPanel &&
                                            editingUnitDoc &&
                                            (isSuperAdmin || isTestAdmin) && (
                                              <button
                                                type="button"
                                                onClick={() =>
                                                  onInspectPersonnelPanel({
                                                    unit: editingUnitDoc,
                                                    groupIdx: gIdx,
                                                    personName: person,
                                                  })
                                                }
                                                title="Bireysel Paneline Gir"
                                                aria-label={`${person} bireysel paneline gir`}
                                                className={`w-9 h-9 rounded-lg border flex items-center justify-center cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/70 ${
                                                  isLight
                                                    ? 'bg-sky-50 hover:bg-sky-100 border-sky-200 text-sky-700'
                                                    : 'bg-sky-950/45 hover:bg-sky-900/60 border-sky-500/40 text-sky-300'
                                                }`}
                                              >
                                                <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                                              </button>
                                            )}
                                          <button
                                            type="button"
                                            onClick={() => {
                                              setEditingMemberKey(rowKey);
                                              setEditingMemberDraft(person);
                                            }}
                                            title="Adı Düzenle"
                                            aria-label={`${person} adını düzenle`}
                                            className={`w-9 h-9 rounded-lg border flex items-center justify-center transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/70 ${
                                              isLight
                                                ? 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-700'
                                                : 'bg-[#0F172A] hover:bg-slate-800 border-slate-700 text-slate-300'
                                            }`}
                                          >
                                            <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                                          </button>
                                          <button
                                            type="button"
                                            disabled={mIdx === 0}
                                            onClick={() => handleMoveMemberOrder(gIdx, mIdx, -1)}
                                            title="Yukarı Taşı"
                                            aria-label={`${person} personelini yukarı taşı`}
                                            className={`w-9 h-9 rounded-lg border flex items-center justify-center disabled:opacity-25 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/70 ${
                                              isLight
                                                ? 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-700'
                                                : 'bg-[#0F172A] hover:bg-slate-800 border-slate-700 text-slate-300'
                                            }`}
                                          >
                                            <ArrowUp className="w-3.5 h-3.5" aria-hidden="true" />
                                          </button>
                                          <button
                                            type="button"
                                            disabled={mIdx === members.length - 1}
                                            onClick={() => handleMoveMemberOrder(gIdx, mIdx, 1)}
                                            title="Aşağı Taşı"
                                            aria-label={`${person} personelini aşağı taşı`}
                                            className={`w-9 h-9 rounded-lg border flex items-center justify-center disabled:opacity-25 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/70 ${
                                              isLight
                                                ? 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-700'
                                                : 'bg-[#0F172A] hover:bg-slate-800 border-slate-700 text-slate-300'
                                            }`}
                                          >
                                            <ArrowDown className="w-3.5 h-3.5" aria-hidden="true" />
                                          </button>

                                          <select
                                            aria-label="Grubunu Değiştir"
                                            value={gIdx}
                                            onChange={(e) =>
                                              handleTransferMemberGroup(
                                                gIdx,
                                                mIdx,
                                                parseInt(e.target.value, 10)
                                              )
                                            }
                                            className={`h-9 px-2 rounded-lg border text-[11px] font-semibold outline-none cursor-pointer focus:border-rose-500 ${
                                              isLight
                                                ? 'bg-slate-50 border-slate-200 text-slate-700'
                                                : 'bg-[#0F172A] border-slate-700 text-slate-300'
                                            }`}
                                          >
                                            {Array.from({ length: numGroups }, (_, targetG) => (
                                              <option key={targetG} value={targetG}>
                                                {groupNames[targetG] || `${targetG + 1}. Grup`}
                                              </option>
                                            ))}
                                          </select>

                                          <button
                                            type="button"
                                            onClick={() => handleRemoveMemberFromGroup(gIdx, mIdx)}
                                            title="Personeli Gruptan Çıkar"
                                            aria-label={`${person} personelini gruptan çıkar`}
                                            className={`w-9 h-9 rounded-lg border flex items-center justify-center transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/70 ${
                                              isLight
                                                ? 'bg-white hover:bg-rose-50 border-slate-200 text-rose-600'
                                                : 'bg-[#0F172A] hover:bg-rose-950/60 border-slate-700 text-rose-400'
                                            }`}
                                          >
                                            <X className="w-3.5 h-3.5" aria-hidden="true" />
                                          </button>
                                        </div>
                                      )}
                                    </div>
                                  );
                                })}
                              </div>
                            )}

                            {/* Toplu Metin Düzenleme Alanı */}
                            {isBulkOpen && (
                              <div className="pt-2 space-y-1.5">
                                <label className={`block text-[11px] font-semibold ${mutedText}`}>
                                  Toplu Personel Listesi (İsimleri virgülle veya alt alta yazın)
                                </label>
                                <textarea
                                  rows={3}
                                  value={groupMembers[gIdx] || ''}
                                  onChange={(e) => {
                                    const next = [...groupMembers];
                                    next[gIdx] = e.target.value;
                                    setGroupMembers(next);
                                  }}
                                  onBlur={(e) => {
                                    const next = [...groupMembers];
                                    next[gIdx] = formatMemberListTitleCaseTR(e.target.value);
                                    setGroupMembers(next);
                                  }}
                                  placeholder="1. Grup Sorumlusu, 2. Grup Sorumlusu Yardımcısı, 3. Personel..."
                                  className={`w-full p-3 rounded-xl border text-xs sm:text-sm font-medium outline-none resize-y transition-colors ${
                                    isLight
                                      ? 'bg-white border-slate-300 text-slate-900 placeholder:text-slate-400 focus:border-rose-500 focus:ring-2 focus:ring-rose-500/20'
                                      : 'bg-[#090D16] border-slate-700 text-slate-100 placeholder:text-slate-500 focus:border-rose-500 focus:ring-2 focus:ring-rose-500/20'
                                  }`}
                                />
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* =========================================================
                    CATEGORY D: NÖBET İŞLEMLERİ (İCAP, İZİN, NÖBET DEĞİŞİMİ & BECAYİŞ)
                   ========================================================= */}
                {adminSection === 'operations' && (
                  <div className="space-y-3 sm:space-y-4 animate-fade-in">
                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2 sm:gap-3">
                      <div>
                        <h3 className="font-['Outfit',sans-serif] text-base sm:text-lg font-extrabold tracking-tight">
                          Nöbet İşlemleri
                        </h3>
                        <p className={`hidden sm:block text-xs mt-0.5 ${mutedText}`}>
                          İcap, nöbet değişimi, becayiş, izin ve ek nöbet taleplerini onaylayın veya yeni kayıt ekleyin.
                        </p>
                      </div>

                      {/* Clean Segmented Sub-View Switcher (No truncated labels) */}
                      <div
                        className={`grid grid-cols-3 gap-1 p-1 rounded-xl border lg:min-w-[440px] shrink-0 ${
                          isLight
                            ? 'bg-slate-100 border-slate-200'
                            : 'bg-[#090D16] border-slate-800'
                        }`}
                      >
                      <button
                        type="button"
                        onClick={() => setRecordsSubView('pending')}
                        className={`min-h-[38px] sm:min-h-[42px] px-1.5 sm:px-2.5 py-1 sm:py-1.5 rounded-lg text-[10.5px] sm:text-xs font-bold transition-colors cursor-pointer text-center leading-tight focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/70 ${
                          recordsSubView === 'pending'
                            ? isLight
                              ? 'bg-white text-rose-700 shadow-xs'
                              : 'bg-rose-600 text-white shadow-xs'
                            : mutedText
                        }`}
                      >
                        Onay Bekleyen (<span className="font-mono tabular-nums">{pendingLeaveRequests.length}</span>)
                      </button>
                      <button
                        type="button"
                        onClick={() => setRecordsSubView('create')}
                        className={`min-h-[38px] sm:min-h-[42px] px-1.5 sm:px-2.5 py-1 sm:py-1.5 rounded-lg text-[10.5px] sm:text-xs font-bold transition-colors cursor-pointer text-center leading-tight focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/70 ${
                          recordsSubView === 'create'
                            ? isLight
                              ? 'bg-white text-rose-700 shadow-xs'
                              : 'bg-rose-600 text-white shadow-xs'
                            : mutedText
                        }`}
                      >
                        Yeni Kayıt Ekle
                      </button>
                      <button
                        type="button"
                        onClick={() => setRecordsSubView('history')}
                        className={`min-h-[38px] sm:min-h-[42px] px-1.5 sm:px-2.5 py-1 sm:py-1.5 rounded-lg text-[10.5px] sm:text-xs font-bold transition-colors cursor-pointer text-center leading-tight focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/70 ${
                          recordsSubView === 'history'
                            ? isLight
                              ? 'bg-white text-rose-700 shadow-xs'
                              : 'bg-rose-600 text-white shadow-xs'
                            : mutedText
                        }`}
                      >
                        Kayıtlar (<span className="font-mono tabular-nums">{groupedCloudNotes.length}</span>)
                      </button>
                    </div>
                    </div>

                    {/* SUB-VIEW A: PENDING & MULTI-STAGE WORKFLOW REQUESTS */}
                    {recordsSubView === 'pending' && (
                      <div className="space-y-3">
                        {/* Stage Filter Tabs (Centered wrapped — zero horizontal scroll) */}
                        <div className="flex flex-wrap items-center justify-center sm:justify-start gap-1.5">
                          {(
                            [
                              { id: 'ALL', label: `Tümü (${pendingLeaveRequests.length})` },
                              {
                                id: 'PENDING_PARTNER',
                                label: `Karşı Personel (${pendingLeaveRequests.filter((r) => r.status === 'PENDING_PARTNER').length})`,
                              },
                              {
                                id: 'PENDING_GS',
                                label: `GS Onayı (${pendingLeaveRequests.filter((r) => r.status === 'PENDING_GS').length})`,
                              },
                              {
                                id: 'PENDING_BUREAU',
                                label: `İdari Büro / Kalite (${pendingLeaveRequests.filter((r) => r.status === 'PENDING_BUREAU').length})`,
                              },
                              {
                                id: 'PENDING_DIRECTOR',
                                label: `Müdür Onayı (${pendingLeaveRequests.filter((r) => r.status === 'PENDING_DIRECTOR' || r.status === 'PENDING').length})`,
                              },
                              {
                                id: 'APPROVED',
                                label: `Onaylı Formlar (${approvedFormRequests.length})`,
                              },
                            ] as const
                          ).map((tab) => {
                            const active = pendingStageFilter === tab.id;
                            return (
                              <button
                                key={tab.id}
                                type="button"
                                onClick={() => setPendingStageFilter(tab.id)}
                                className={`min-h-[38px] px-3 rounded-xl border text-[11px] font-bold shrink-0 transition-colors cursor-pointer tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/70 ${
                                  active
                                    ? tab.id === 'APPROVED'
                                      ? 'bg-emerald-600 border-emerald-500 text-white shadow-xs'
                                      : 'bg-rose-600 border-rose-500 text-white shadow-xs'
                                    : isLight
                                    ? 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                                    : 'bg-[#0F172A] border-slate-800 text-slate-300 hover:text-white hover:bg-slate-800'
                                }`}
                              >
                                {tab.label}
                              </button>
                            );
                          })}
                        </div>

                        {deletableRequests.length > 1 && (
                          <div className="flex flex-wrap items-center justify-center sm:justify-end gap-2">
                            {[
                              { label: 'Tarihi geçenleri sil', list: pastDeletableRequests },
                              { label: 'Listedekilerin tümünü sil', list: deletableRequests },
                            ]
                              .filter(({ list }) => list.length > 0)
                              .map(({ label, list }) => (
                                <button
                                  key={label}
                                  type="button"
                                  onClick={() => confirmDeleteRequests(list)}
                                  className={`min-h-[40px] px-3 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/70 ${
                                    isLight
                                      ? 'bg-white hover:bg-rose-50 border-rose-300 text-rose-600'
                                      : 'bg-rose-950/35 hover:bg-rose-900/55 border-rose-500/40 text-rose-300'
                                  }`}
                                >
                                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                                  <span>{label} ({list.length})</span>
                                </button>
                              ))}
                          </div>
                        )}

                        {filteredWorkflowRequests.length === 0 ? (
                          <div
                            className={`p-8 rounded-2xl border text-center space-y-2 ${subtleCardBg}`}
                          >
                            <Clock className={`w-6 h-6 mx-auto ${mutedText}`} />
                            <p className="text-sm font-bold">
                              {pendingStageFilter === 'APPROVED'
                                ? 'Henüz onaylanmış resmi form yok'
                                : 'Bu aşamada bekleyen talep yok'}
                            </p>
                            <p className={`text-xs ${mutedText}`}>
                              Personeller izin dilekçesi veya nöbet değişim formu gönderdiğinde
                              aşama sırasına göre burada listelenir.
                            </p>
                          </div>
                        ) : (
                          <div
                            className={`rounded-2xl border divide-y overflow-hidden ${borderHairline} ${
                              isLight
                                ? 'divide-slate-200 bg-white shadow-xs'
                                : 'divide-slate-800/90 bg-[#0F172A]'
                            }`}
                          >
                            {filteredWorkflowRequests.map((req) => {
                              const reqDayCount = countInclusiveDays(req.startDate, req.endDate);
                              const stageMeta = getRequestStageMeta(req);
                              const wfSteps = getWorkflowStepsForRequest(req, activeUnit);
                              const isFormReq =
                                req.type === 'İzin / Rapor' || req.type === 'Nöbet Değişimi';
                              const isAlreadyApproved = req.status === 'APPROVED';
                              const stagePerm = canUserSignCurrentStage({
                                req,
                                workerName: myAdminDoc?.name || currentUser?.displayName || '',
                                myAdminDoc,
                                isSuperAdmin,
                                isAuthorizedAdmin,
                                isAdminPortal: true,
                                unit: activeUnit,
                                authUser: currentUser,
                                activeAssignmentId: activeAssignmentIdState,
                                knownUnits: allUnits,
                                fallbackGroupMembers: settings.groupMembers,
                                fallbackGroupNames: settings.groupNames,
                                authorizedAdmins: allAuthorizedAdmins,
                              });

                              return (
                              <div
                                key={req.id}
                                className="p-3.5 sm:p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
                              >
                                <div className="min-w-0 space-y-1.5 flex-1">
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <span className="text-sm font-bold truncate">
                                      {req.personName}
                                    </span>
                                    <span
                                      className={`px-2 py-0.5 rounded-md border text-[10px] font-bold ${stageMeta.colorClass}`}
                                    >
                                      {stageMeta.label}
                                    </span>
                                  </div>
                                  <div
                                    className={`text-xs flex items-center gap-1.5 flex-wrap tabular-nums ${mutedText}`}
                                  >
                                    <span className="font-semibold text-amber-500">
                                      {req.type === 'İcap Nöbeti'
                                        ? `İcap (${req.swapShiftType === 'AKSAM' ? 'Akşam - A' : 'Sabah - S'})`
                                        : req.type === 'Nöbet Değişimi'
                                        ? `Nöbet Değişimi (${req.swapShiftType === 'AKSAM' ? 'Akşam - A' : 'Sabah - S'})`
                                        : req.type}
                                    </span>
                                    <span aria-hidden="true">·</span>
                                    <span className="font-mono">
                                      {trDateFormatter(req.startDate)}
                                      {req.endDate && req.endDate !== req.startDate
                                        ? ` – ${trDateFormatter(req.endDate)}`
                                        : ''}
                                    </span>
                                    <span aria-hidden="true">·</span>
                                    <span className="font-bold text-emerald-500">
                                      {reqDayCount} Gün
                                    </span>
                                  </div>
                                  {(req.swapWithPerson || req.desc) && (
                                    <div className={`text-xs ${mutedText}`}>
                                      {req.swapWithPerson
                                        ? `Karşı Personel: ${req.swapWithPerson}${
                                            req.swapTargetDate
                                              ? ` (${trDateFormatter(req.swapTargetDate)})`
                                              : ''
                                          }${req.desc ? ` · ${req.desc}` : ''}`
                                        : req.desc}
                                    </div>
                                  )}

                                  {/* Compact Approval Chain Indicator */}
                                  {isFormReq && (
                                    <div className="flex items-center gap-1 flex-wrap pt-0.5">
                                      {wfSteps.map((st, idx) => (
                                        <span
                                          key={`${req.id}-${st.key}`}
                                          className={`px-1.5 py-0.5 rounded text-[10px] font-bold border ${
                                            st.status === 'done'
                                              ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-500'
                                              : st.status === 'current'
                                              ? 'bg-amber-500/15 border-amber-500/40 text-amber-500'
                                              : isLight
                                              ? 'bg-slate-100 border-slate-200 text-slate-400'
                                              : 'bg-slate-900 border-slate-800 text-slate-500'
                                          }`}
                                        >
                                          {st.status === 'done' ? '✓ ' : `${idx + 1}. `}
                                          {st.shortLabel}{st.status === 'skipped' && ' · Atlandı'}
                                        </span>
                                      ))}
                                    </div>
                                  )}

                                  {(req.attachmentDataUrl || req.attachmentStoragePath) && (
                                    <div className="pt-1 flex items-center gap-2">
                                      {req.attachmentDataUrl && !req.attachmentType?.includes('pdf') && (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            setLocalPreviewDoc({
                                              title: `${req.personName} · Rapor Fotoğrafı`,
                                              fileName:
                                                req.attachmentName || 'rapor_fotografi.jpg',
                                              mimeType: req.attachmentType || 'image/jpeg',
                                              dataUrl: req.attachmentDataUrl!,
                                            })
                                          }
                                          className="w-9 h-9 rounded-lg overflow-hidden border border-purple-500/40 shrink-0 bg-slate-900 cursor-pointer"
                                          title="Rapor Fotoğrafını Büyüt"
                                          aria-label="Rapor Fotoğrafını Büyüt"
                                        >
                                          <img
                                            src={req.attachmentDataUrl}
                                            alt={req.attachmentName || 'Rapor Fotoğrafı'}
                                            className="w-full h-full object-cover"
                                          />
                                        </button>
                                      )}
                                      <button
                                        type="button"
                                        onClick={async () => {
                                          try {
                                            const resolvedUrl =
                                              req.attachmentDataUrl ||
                                              (await resolvePrivateAttachmentDownloadUrl(
                                                req.attachmentStoragePath
                                              ));
                                            if (!resolvedUrl) {
                                              onTriggerToast?.(
                                                'Dosya Açılamadı',
                                                'Ek dosya görüntülenemedi veya bu belgeye erişim yetkiniz bulunmuyor.'
                                              );
                                              return;
                                            }
                                            setLocalPreviewDoc({
                                              title: `${req.personName} · Rapor Fotoğrafı`,
                                              fileName:
                                                req.attachmentName || 'rapor_fotografi.jpg',
                                              mimeType: req.attachmentType || 'image/jpeg',
                                              dataUrl: resolvedUrl,
                                            });
                                          } catch {
                                            onTriggerToast?.(
                                              'Dosya Açılamadı',
                                              'Ek dosya yüklenirken bir hata oluştu.'
                                            );
                                          }
                                        }}
                                        className={`h-8 px-2.5 rounded-lg border text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer ${
                                          isLight
                                            ? 'bg-purple-50 hover:bg-purple-100 border-purple-200 text-purple-800'
                                            : 'bg-purple-500/15 hover:bg-purple-500/25 border-purple-500/40 text-purple-200'
                                        }`}
                                      >
                                        <Eye className="w-3.5 h-3.5 shrink-0" />
                                        <span>Rapor Fotoğrafı</span>
                                      </button>
                                    </div>
                                  )}
                                </div>

                                <div className="flex flex-wrap items-center justify-between lg:justify-end gap-3 pt-2 lg:pt-0 border-t lg:border-t-0 border-slate-200/60 dark:border-slate-800/80 shrink-0 w-full lg:w-auto">
                                  {/* Reddet (solda / ayrılmış — yanlış basmayı önler) */}
                                  {!isAlreadyApproved && !isReadOnlyPreviewMode && !stagePerm.isSelfBlocked && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setConfirmDialog({
                                          title: 'Personel Talebini Reddet',
                                          description: `${req.personName} personelinin ${req.type} talebi reddedilecek ve personele bildirim gönderilecektir.`,
                                          confirmLabel: 'Talebi Reddet',
                                          variant: 'danger',
                                          inputLabel: 'Reddetme Gerekçesi (İsteğe Bağlı)',
                                          inputPlaceholder: 'Örn: Nöbetçi personel sayısı yetersiz...',
                                          inputMaxLength: 140,
                                          details: [
                                            `Tarih: ${trDateFormatter(req.startDate)}${
                                              req.endDate && req.endDate !== req.startDate
                                                ? ` – ${trDateFormatter(req.endDate)}`
                                                : ''
                                            } (${reqDayCount} Gün)`,
                                          ],
                                          onConfirm: async (reason?: string) => {
                                            setConfirmBusy(true);
                                            try {
                                              await rejectOrDeleteUnitLeaveRequestInCloud(
                                                req.unitId,
                                                req.id,
                                                reason,
                                                req.desc,
                                                myAdminDoc?.name || currentUser?.displayName || 'Yetkili Yönetici',
                                                {
                                                  unit: activeUnit,
                                                  myAdminDoc,
                                                  activeAssignmentId: activeAssignmentIdState,
                                                }
                                              );
                                              onTriggerToast(
                                                'Talep Reddedildi',
                                                `${req.personName} personeline ret bildirimi gönderildi.`
                                              );
                                              setConfirmDialog(null);
                                            } catch (err) {
                                              setAuthError(
                                                formatFriendlyError(err, 'Talep reddedilemedi.')
                                              );
                                              setConfirmDialog(null);
                                            } finally {
                                              setConfirmBusy(false);
                                            }
                                          },
                                        })
                                      }
                                      className={`min-h-[40px] h-10 px-3.5 rounded-xl border text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/70 ${
                                        isLight
                                          ? 'bg-white hover:bg-rose-50 border-rose-300 text-rose-600'
                                          : 'bg-rose-950/35 hover:bg-rose-900/55 border-rose-500/40 text-rose-300'
                                      }`}
                                    >
                                      <X className="w-3.5 h-3.5" />
                                      <span>Reddet</span>
                                    </button>
                                  )}

                                  {deletableRequestIds.has(req.id) && (
                                    <button
                                      type="button"
                                      onClick={() => confirmDeleteRequests([req])}
                                      title="Talebi sunucudan kalıcı olarak sil"
                                      className={`min-h-[40px] h-10 px-3 rounded-xl border text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/70 ${
                                        isLight
                                          ? 'bg-white hover:bg-slate-50 border-slate-300 text-slate-600'
                                          : 'bg-slate-900 hover:bg-slate-800 border-slate-700 text-slate-300'
                                      }`}
                                    >
                                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                                      <span>Sil</span>
                                    </button>
                                  )}

                                  {/* Form & Onay grubu (sağda / ayrılmış) */}
                                  <div className="flex flex-wrap items-center gap-2 ml-auto lg:ml-0">
                                    {isFormReq && (
                                      <button
                                        type="button"
                                        onClick={() => setReviewingLeaveRequest(req)}
                                        className={`min-h-[40px] h-10 px-3.5 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/70 ${
                                          isAlreadyApproved
                                            ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                                            : 'bg-sky-600 hover:bg-sky-500 text-white'
                                        }`}
                                      >
                                        {isAlreadyApproved ? (
                                          <>
                                            <Printer className="w-3.5 h-3.5" />
                                            <span>Formu Yazdır / İndir</span>
                                          </>
                                        ) : (
                                          <>
                                            <FileText className="w-3.5 h-3.5" />
                                            <span>Formu İncele & İmzala</span>
                                          </>
                                        )}
                                      </button>
                                    )}

                                    {!isAlreadyApproved &&
                                      (isReadOnlyPreviewMode ? (
                                        <span
                                          className={`min-h-[40px] h-10 px-3 rounded-xl border text-[11px] font-bold inline-flex items-center gap-1.5 whitespace-nowrap ${
                                            isLight
                                              ? 'bg-amber-50 border-amber-200 text-amber-800'
                                              : 'bg-amber-950/35 border-amber-500/35 text-amber-300'
                                          }`}
                                          title="İşlem için üst çubuktan “Vekâleten işlem yap” ile oturum açın."
                                        >
                                          Salt okunur önizleme · Vekâlet oturumu açın
                                        </span>
                                      ) : stagePerm.canSign ? (
                                        <>
                                          {stagePerm.canAdvanceCurrentStage !== false && (
                                            <button
                                              type="button"
                                              onClick={async () => {
                                                try {
                                                  if (req.type === 'İzin / Rapor') {
                                                    const reqDates = expandDateRangeISO(
                                                      req.startDate,
                                                      req.endDate || req.startDate
                                                    );
                                                    const effSecSettings: AppSettings = {
                                                      ...settings,
                                                      groupCycleMode,
                                                    };
                                                    const conflict = findSecurityConcurrentLeaveConflict(
                                                      reqDates,
                                                      req.personName,
                                                      activeUnitCloudNotes.length > 0
                                                        ? activeUnitCloudNotes
                                                        : notes || [],
                                                      effSecSettings
                                                    );
                                                    if (conflict) {
                                                      setAuthError(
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
                                                  const res = await advanceUnitLeaveRequestStageInCloud({
                                                    reqDoc: req,
                                                    signerName: signerLabel,
                                                    forceFinalApprove: false,
                                                    overrideNextStatus: stagePerm.personalNextStatus,
                                                    overrideApprovalKey: stagePerm.personalApprovalKey,
                                                    isAdminPortal: true,
                                                    unit: activeUnit,
                                                    myAdminDoc,
                                                    activeAssignmentId: activeAssignmentIdState,
                                                  });
                                                  if (res.nextStatus === 'APPROVED') {
                                                    onTriggerToast(
                                                      'Talep Onaylandı',
                                                      `${req.personName} için ${res.addedDays} günlük ${req.type} kaydı çizelgeye işlendi.`
                                                    );
                                                  } else {
                                                    const nextMeta = getRequestStageMeta({
                                                      ...req,
                                                      status: res.nextStatus,
                                                    });
                                                    onTriggerToast(
                                                      'Aşama Onaylandı',
                                                      `${req.personName} talebi bir sonraki aşamaya iletildi: ${nextMeta.label}`
                                                    );
                                                  }
                                                } catch (err) {
                                                  setAuthError(
                                                    formatFriendlyError(err, 'Talep onaylanamadı.')
                                                  );
                                                }
                                              }}
                                              className="min-h-[40px] h-10 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/70"
                                              title={stagePerm.reasonLabel || 'Mevcut aşamayı onayla'}
                                            >
                                              <Check className="w-3.5 h-3.5" />
                                              <span>
                                                {stagePerm.personalButtonLabel ||
                                                  stageMeta.actionButtonLabel}
                                              </span>
                                            </button>
                                          )}

                                          {stagePerm.canDirectFinalApprove &&
                                            stageMeta.nextStatus !== 'APPROVED' && (
                                              <button
                                                type="button"
                                                onClick={async () => {
                                                  try {
                                                    if (req.type === 'İzin / Rapor') {
                                                      const reqDates = expandDateRangeISO(
                                                        req.startDate,
                                                        req.endDate || req.startDate
                                                      );
                                                      const effSecSettings: AppSettings = {
                                                        ...settings,
                                                        groupCycleMode,
                                                      };
                                                      const conflict = findSecurityConcurrentLeaveConflict(
                                                        reqDates,
                                                        req.personName,
                                                        activeUnitCloudNotes.length > 0
                                                          ? activeUnitCloudNotes
                                                          : notes || [],
                                                        effSecSettings
                                                      );
                                                      if (conflict) {
                                                        setAuthError(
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
                                                    const res = await advanceUnitLeaveRequestStageInCloud({
                                                      reqDoc: req,
                                                      signerName: signerLabel,
                                                      forceFinalApprove: true,
                                                      isAdminPortal: true,
                                                      unit: activeUnit,
                                                      myAdminDoc,
                                                      activeAssignmentId: activeAssignmentIdState,
                                                    });
                                                    onTriggerToast(
                                                      'Doğrudan Müdür Onayı Verildi',
                                                      `${req.personName} için ${res.addedDays} günlük ${req.type} kaydı çizelgeye işlendi.`
                                                    );
                                                  } catch (err) {
                                                    setAuthError(
                                                      formatFriendlyError(err, 'Talep onaylanamadı.')
                                                    );
                                                  }
                                                }}
                                                className={`min-h-[40px] h-10 px-3.5 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/70 ${
                                                  isLight
                                                    ? 'bg-amber-50 hover:bg-amber-100 border-amber-300 text-amber-900'
                                                    : 'bg-amber-500/15 hover:bg-amber-500/25 border-amber-500/40 text-amber-300'
                                                }`}
                                                title="Ara aşamaları beklemeden doğrudan Kurum Müdürü son onayıyla çizelgeye işle"
                                              >
                                                <Check className="w-3.5 h-3.5" />
                                                <span>Doğrudan Müdür Onayı</span>
                                              </button>
                                            )}
                                        </>
                                      ) : (
                                        <span
                                          className={`min-h-[40px] h-10 px-3 rounded-xl border text-[11px] font-bold inline-flex items-center gap-1.5 whitespace-nowrap ${
                                            stagePerm.isSelfBlocked
                                              ? isLight
                                                ? 'bg-rose-50 border-rose-200 text-rose-700'
                                                : 'bg-rose-950/40 border-rose-500/40 text-rose-300'
                                              : isLight
                                              ? 'bg-amber-50 border-amber-200 text-amber-800'
                                              : 'bg-amber-950/35 border-amber-500/35 text-amber-300'
                                          }`}
                                          title={stagePerm.reasonLabel}
                                        >
                                          {stagePerm.waitingForLabel || stageMeta.shortLabel}
                                        </span>
                                      ))}
                                  </div>
                                </div>
                              </div>
                            );
                            })}
                          </div>
                        )}
                      </div>
                    )}

                    {/* SUB-VIEW B: CREATE NEW OFFICIAL RECORD */}
                    {recordsSubView === 'create' && (
                      <div className={`p-4 sm:p-5 rounded-xl border space-y-4 ${subtleCardBg}`}>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                          <div>
                            <label className={labelClass}>Kayıt Türü</label>
                            <select
                              value={
                                noteType === 'İzin / Rapor'
                                  ? `LEAVE:${adminLeaveSubType || 'Yıllık İzin'}`
                                  : noteType
                              }
                              onChange={(e) => {
                                const raw = e.target.value;
                                if (raw.startsWith('LEAVE:')) {
                                  const sub = raw.slice('LEAVE:'.length) as
                                    | 'Yıllık İzin'
                                    | 'İdari İzin'
                                    | 'Ücretsiz İzin'
                                    | 'Raporlu'
                                    | 'Mazeret İzni';
                                  setNoteType('İzin / Rapor');
                                  setAdminLeaveSubType(sub);
                                } else {
                                  setNoteType(raw as RosterRecordType);
                                }
                              }}
                              className={inputClass}
                            >
                              <optgroup label="İzin ve Rapor Kategorileri">
                                <option value="LEAVE:Yıllık İzin">Yıllık İzin</option>
                                <option value="LEAVE:Mazeret İzni">Mazeret İzni</option>
                                <option value="LEAVE:İdari İzin">İdari İzin</option>
                                <option value="LEAVE:Ücretsiz İzin">Ücretsiz İzin</option>
                                <option value="LEAVE:Raporlu">Raporlu</option>
                              </optgroup>
                              <optgroup label="Nöbet ve Büro İşlemleri">
                                <option value="İcap Nöbeti">İcap Nöbeti (S / A)</option>
                                <option value="Nöbet Boşa Çıkarma">Nöbeti Boşa Çıkar / İptal Et</option>
                                <option value="Ek Nöbet">Ek Nöbet Ata (S / A)</option>
                                <option value="24 Saat Nöbet">24 Saat Nöbet (Tam Gün · 24s)</option>
                                <option value="Nöbet Değişimi">Nöbet Değişimi (Becayiş)</option>
                                <option value="Not">Resmi Tablo Notu</option>
                                <option value="Görevlendirme">Görevlendirme</option>
                                <option value="Diğer">Diğer Büro Notu</option>
                              </optgroup>
                            </select>
                          </div>

                          <div>
                            <label className={labelClass}>Personel</label>
                            {flatPersonnelList.length > 0 ? (
                              <select
                                value={notePersonName}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  setNotePersonName(val);
                                  const found = flatPersonnelList.find((p) => p.name === val);
                                  if (found) setNoteGroupIdx(found.groupIdx);
                                }}
                                className={inputClass}
                              >
                                <option value="">Personel seçin...</option>
                                {flatPersonnelList.map((p, idx) => (
                                  <option key={`${p.name}-${idx}`} value={p.name}>
                                    {p.name} ({p.groupName})
                                  </option>
                                ))}
                              </select>
                            ) : (
                              <input
                                type="text"
                                value={notePersonName}
                                onChange={(e) => setNotePersonName(e.target.value)}
                                placeholder="Ad Soyad"
                                className={inputClass}
                              />
                            )}
                          </div>

                          <div>
                            <label className={labelClass}>
                              {noteType === 'İzin / Rapor' ||
                              noteType === 'İcap Nöbeti' ||
                              noteType === 'Nöbet Boşa Çıkarma' ||
                              noteType === '24 Saat Nöbet'
                                ? 'Başlangıç Tarihi'
                                : 'Tarih'}
                            </label>
                            <input
                              type="date"
                              value={noteDate}
                              onChange={(e) => setNoteDate(e.target.value)}
                              className={`${inputClass} font-mono tabular-nums`}
                            />
                          </div>

                          {(noteType === 'İzin / Rapor' ||
                            noteType === 'İcap Nöbeti' ||
                            noteType === 'Nöbet Boşa Çıkarma' ||
                            noteType === '24 Saat Nöbet') && (
                            <div>
                              <label className={labelClass}>
                                Bitiş Tarihi (Opsiyonel)
                                {noteEndDate && noteEndDate >= noteDate && (
                                  <span className="ml-1.5 font-mono text-emerald-500">
                                    · {countInclusiveDays(noteDate, noteEndDate)} Gün
                                  </span>
                                )}
                              </label>
                              <input
                                type="date"
                                value={noteEndDate}
                                min={noteDate}
                                onChange={(e) => setNoteEndDate(e.target.value)}
                                className={`${inputClass} font-mono tabular-nums`}
                              />
                            </div>
                          )}
                        </div>

                        {noteType === 'İzin / Rapor' && adminLeaveSubType === 'Raporlu' && (
                          <div>
                            <ReportPhotoUploadBox
                              value={adminReportPhoto}
                              onChange={setAdminReportPhoto}
                              isLight={isLight}
                              compact
                            />
                          </div>
                        )}

                        {/* Shift Type Selection for Ek Nöbet / İcap Nöbeti */}
                        {(noteType === 'Ek Nöbet' || noteType === 'İcap Nöbeti') && (
                          <div>
                            <label className={labelClass}>Vardiya Türü</label>
                            <div className="grid grid-cols-2 gap-2">
                              <button
                                type="button"
                                onClick={() => setNoteSwapShiftType('GUNDUZ')}
                                className={`min-h-[44px] h-11 px-3 rounded-xl border text-xs font-bold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/70 ${
                                  noteSwapShiftType === 'GUNDUZ'
                                    ? 'bg-amber-500 border-amber-400 text-slate-950 shadow-xs'
                                    : isLight
                                    ? 'bg-white hover:bg-slate-50 border-slate-300 text-slate-700'
                                    : 'bg-[#090D16] hover:bg-slate-800 border-slate-700 text-slate-300'
                                }`}
                              >
                                Sabah / Gündüz (S)
                              </button>
                              <button
                                type="button"
                                onClick={() => setNoteSwapShiftType('AKSAM')}
                                className={`min-h-[44px] h-11 px-3 rounded-xl border text-xs font-bold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/70 ${
                                  noteSwapShiftType === 'AKSAM'
                                    ? 'bg-rose-600 border-rose-500 text-white shadow-xs'
                                    : isLight
                                    ? 'bg-white hover:bg-slate-50 border-slate-300 text-slate-700'
                                    : 'bg-[#090D16] hover:bg-slate-800 border-slate-700 text-slate-300'
                                }`}
                              >
                                Akşam / Gece (A)
                              </button>
                            </div>
                          </div>
                        )}

                        {/* Extra Fields for Nöbet Değişimi */}
                        {noteType === 'Nöbet Değişimi' && (
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                            <div>
                              <label className={labelClass}>Karşı Personel</label>
                              {flatPersonnelList.length > 0 ? (
                                <select
                                  value={noteSwapWithPerson}
                                  onChange={(e) => setNoteSwapWithPerson(e.target.value)}
                                  className={inputClass}
                                >
                                  <option value="">Karşı personel seçin...</option>
                                  {flatPersonnelList.map((p, idx) => (
                                    <option key={`swap-${p.name}-${idx}`} value={p.name}>
                                      {p.name} ({p.groupName})
                                    </option>
                                  ))}
                                </select>
                              ) : (
                                <input
                                  type="text"
                                  value={noteSwapWithPerson}
                                  onChange={(e) => setNoteSwapWithPerson(e.target.value)}
                                  placeholder="Karşı Personel Adı"
                                  className={inputClass}
                                />
                              )}
                            </div>

                            <div>
                              <label className={labelClass}>Karşılık Tarihi</label>
                              <input
                                type="date"
                                value={noteSwapTargetDate}
                                onChange={(e) => setNoteSwapTargetDate(e.target.value)}
                                className={`${inputClass} font-mono tabular-nums`}
                              />
                            </div>

                            <div>
                              <label className={labelClass}>Karşılık Vardiya</label>
                              <select
                                value={noteSwapShiftType}
                                onChange={(e) =>
                                  setNoteSwapShiftType(
                                    e.target.value === 'AKSAM' ? 'AKSAM' : 'GUNDUZ'
                                  )
                                }
                                className={inputClass}
                              >
                                <option value="GUNDUZ">Sabah / Gündüz (S)</option>
                                <option value="AKSAM">Akşam / Gece (A)</option>
                              </select>
                            </div>
                          </div>
                        )}

                        <div>
                          <label className={labelClass}>Açıklama / Not</label>
                          <input
                            type="text"
                            value={noteDesc}
                            onChange={(e) => setNoteDesc(e.target.value)}
                            placeholder="Örn: Yıllık izin, rapor, icap veya görevlendirme açıklaması..."
                            className={inputClass}
                          />
                        </div>

                        {/* Live Printable / Shareable Official Leave & Shift Swap Form Output */}
                        {(noteType === 'İzin / Rapor' || noteType === 'Nöbet Değişimi') && (() => {
                          const isSwapPaper = noteType === 'Nöbet Değişimi';
                          const partnerMatch = isSwapPaper && noteSwapWithPerson
                            ? flatPersonnelList.find((p) =>
                                isSamePersonNameTR(p.name, noteSwapWithPerson)
                              )
                            : undefined;
                          const effectiveEndDate =
                            noteEndDate && noteEndDate >= noteDate ? noteEndDate : noteDate;
                          const previewUnit = editingUnitDoc || activeUnit;
                          return (
                            <div
                              className={`rounded-2xl border p-3.5 sm:p-4 space-y-3 ${
                                isLight
                                  ? 'bg-slate-50/90 border-slate-200'
                                  : 'bg-slate-950/60 border-slate-800'
                              }`}
                            >
                              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                                <div className="min-w-0">
                                  <div className="text-xs sm:text-sm font-extrabold flex items-center gap-1.5">
                                    <FileText className="w-4 h-4 text-sky-500 shrink-0" />
                                    <span>
                                      {isSwapPaper
                                        ? 'Nöbet Değişim Kağıdı Çıktısı'
                                        : 'İzin Kağıdı / Resmi Dilekçe Çıktısı'}
                                    </span>
                                  </div>
                                  <p className={`text-[11px] mt-0.5 ${mutedText}`}>
                                    Yukarıda girdiğiniz personel ve tarih bilgileri anlık olarak resmi
                                    forma işlenir. Kaydetmeden önce veya sonra yazdırabilir ya da
                                    paylaşabilirsiniz.
                                  </p>
                                </div>

                                <button
                                  type="button"
                                  onClick={() => setShowAdminDraftPaperPreview((prev) => !prev)}
                                  className={`h-8 px-3 rounded-lg border text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer shrink-0 self-start sm:self-center ${
                                    isLight
                                      ? 'bg-white hover:bg-slate-100 border-slate-300 text-slate-700'
                                      : 'bg-slate-900 hover:bg-slate-800 border-slate-700 text-slate-200'
                                  }`}
                                >
                                  <Eye className="w-3.5 h-3.5 text-sky-500 shrink-0" />
                                  <span>
                                    {showAdminDraftPaperPreview
                                      ? 'Önizlemeyi Gizle'
                                      : 'Çıktıyı Göster'}
                                  </span>
                                </button>
                              </div>

                              {/* Print / Share / Download Action Bar */}
                              <div className="flex flex-wrap items-center gap-2">
                                <button
                                  type="button"
                                  disabled={adminPaperBusy !== null}
                                  onClick={() => void handleAdminDraftPaperAction('print')}
                                  className="h-9 px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer"
                                >
                                  <Printer className="w-3.5 h-3.5 shrink-0" />
                                  <span>
                                    {adminPaperBusy === 'print' ? 'Hazırlanıyor...' : 'Yazdır'}
                                  </span>
                                </button>

                                <button
                                  type="button"
                                  disabled={adminPaperBusy !== null}
                                  onClick={() => void handleAdminDraftPaperAction('share')}
                                  className="h-9 px-3.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer"
                                >
                                  <Share2 className="w-3.5 h-3.5 shrink-0" />
                                  <span>
                                    {adminPaperBusy === 'share' ? 'Hazırlanıyor...' : 'Paylaş'}
                                  </span>
                                </button>

                                <button
                                  type="button"
                                  disabled={adminPaperBusy !== null}
                                  onClick={() => void handleAdminDraftPaperAction('png')}
                                  className={`h-9 px-3 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer disabled:opacity-50 ${
                                    isLight
                                      ? 'bg-white hover:bg-slate-100 border-slate-300 text-slate-800'
                                      : 'bg-slate-900 hover:bg-slate-800 border-slate-700 text-slate-100'
                                  }`}
                                >
                                  <Download className="w-3.5 h-3.5 text-sky-500 shrink-0" />
                                  <span>
                                    {adminPaperBusy === 'png' ? 'İndiriliyor...' : 'Görsel (PNG)'}
                                  </span>
                                </button>

                                <button
                                  type="button"
                                  disabled={adminPaperBusy !== null}
                                  onClick={() => void handleAdminDraftPaperAction('html')}
                                  className={`h-9 px-3 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer disabled:opacity-50 ${
                                    isLight
                                      ? 'bg-white hover:bg-slate-100 border-slate-300 text-slate-800'
                                      : 'bg-slate-900 hover:bg-slate-800 border-slate-700 text-slate-100'
                                  }`}
                                >
                                  <FileText className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                                  <span>
                                    {adminPaperBusy === 'html' ? 'İndiriliyor...' : 'Belge (A4)'}
                                  </span>
                                </button>
                              </div>

                              {/* Live Paper Container (kept mounted off-screen when collapsed so print/share always works) */}
                              <div
                                className={
                                  showAdminDraftPaperPreview
                                    ? 'overflow-x-auto rounded-xl border border-slate-300/80 bg-slate-200/70 p-2 sm:p-3'
                                    : 'fixed -left-[9999px] top-0 pointer-events-none opacity-0'
                                }
                              >
                                <div className="min-w-[680px] max-w-[920px] mx-auto shadow-md rounded-md overflow-hidden bg-white">
                                  {isSwapPaper ? (
                                    <OfficialShiftSwapPaper
                                      ref={adminDraftPaperRef}
                                      data={{
                                        personName: notePersonName.trim() || '........................',
                                        groupIdx: noteGroupIdx,
                                        startDate: noteDate,
                                        swapTargetDate: noteSwapTargetDate || noteDate,
                                        swapWithPerson:
                                          noteSwapWithPerson.trim() || '........................',
                                        partnerGroupIdx: partnerMatch?.groupIdx,
                                        swapShiftType: noteSwapShiftType,
                                        desc: noteDesc.trim(),
                                        status: 'APPROVED',
                                      }}
                                      unit={previewUnit}
                                      authorizedAdmins={allAuthorizedAdmins}
                                      showDigitalSignatures={false}
                                    />
                                  ) : (
                                    <OfficialLeavePetitionPaper
                                      ref={adminDraftPaperRef}
                                      data={{
                                        personName: notePersonName.trim() || '........................',
                                        startDate: noteDate,
                                        endDate: effectiveEndDate,
                                        leaveKindLabel: adminLeaveSubType,
                                        groupIdx: noteGroupIdx,
                                        desc: noteDesc.trim(),
                                        status: 'APPROVED',
                                      }}
                                      unit={previewUnit}
                                      authorizedAdmins={allAuthorizedAdmins}
                                      showDigitalSignatures={false}
                                    />
                                  )}
                                </div>
                              </div>
                            </div>
                          );
                        })()}

                        <div className="flex justify-end pt-1">
                          <button
                            type="button"
                            onClick={() => void handleAddOfficialRosterRecord()}
                            disabled={savingNote || !canEditSelectedUnit}
                            className="w-full sm:w-auto min-h-[44px] h-11 px-5 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-40 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/70"
                          >
                            <Plus className="w-4 h-4" />
                            <span>{savingNote ? 'Kaydediliyor...' : 'Çizelgeye Kaydet'}</span>
                          </button>
                        </div>
                      </div>
                    )}

                    {/* SUB-VIEW C: APPROVED CLOUD RECORDS HISTORY */}
                    {recordsSubView === 'history' && (
                      <div className="space-y-3">
                        {activeUnitCloudNotes.length > 0 && (
                          <div className="space-y-2.5">
                            <div className="relative">
                              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                              <input
                                type="text"
                                value={recordSearchQuery}
                                onChange={(e) => setRecordSearchQuery(e.target.value)}
                                placeholder="Personel, tarih veya kayıt türü ara..."
                                className={`${inputClass} pl-10`}
                              />
                            </div>

                            {/* Category filter chips (Centered wrapped — zero horizontal scroll) */}
                            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-1.5">
                              {[
                                { id: 'ALL', label: `Tümü (${groupedCloudNotes.length})` },
                                { id: 'İcap Nöbeti', label: 'İcap' },
                                { id: 'Nöbet Değişimi', label: 'Becayiş' },
                                { id: 'İzin / Rapor', label: 'İzin / Rapor' },
                                { id: 'Ek Nöbet', label: 'Ek Nöbet' },
                                { id: '24 Saat Nöbet', label: '24 Saat' },
                                { id: 'Not', label: 'Resmi Not' },
                              ].map((chip) => {
                                const active = recordTypeFilter === chip.id;
                                return (
                                  <button
                                    key={chip.id}
                                    type="button"
                                    onClick={() => setRecordTypeFilter(chip.id)}
                                    className={`min-h-[38px] px-3 rounded-xl border text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/70 ${
                                      active
                                        ? 'bg-rose-600 border-rose-500 text-white shadow-xs'
                                        : isLight
                                        ? 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                                        : 'bg-[#0F172A] border-slate-800 text-slate-300 hover:bg-slate-800'
                                    }`}
                                  >
                                    {chip.label}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        )}

                        {filteredCloudNotes.length === 0 ? (
                          <div
                            className={`p-8 rounded-2xl border text-center text-xs ${subtleCardBg} ${mutedText}`}
                          >
                            {recordSearchQuery.trim() || recordTypeFilter !== 'ALL'
                              ? 'Arama veya filtre kriterine uyan kayıt bulunamadı.'
                              : 'İşlenmiş resmi çizelge kaydı bulunmuyor.'}
                          </div>
                        ) : (
                          <div
                            className={`rounded-2xl border divide-y overflow-hidden ${borderHairline} ${
                              isLight
                                ? 'divide-slate-200 bg-white shadow-xs'
                                : 'divide-slate-800/90 bg-[#0F172A]'
                            }`}
                          >
                            {filteredCloudNotes.map((grp) => {
                              const attachedNote = grp.items.find((it) =>
                                Boolean(it.attachmentDataUrl || it.attachmentStoragePath)
                              );
                              return (
                              <div
                                key={grp.key}
                                className="p-3.5 flex items-center justify-between gap-3"
                              >
                                <div className="min-w-0 space-y-0.5">
                                  <div className="text-sm font-semibold truncate">
                                    {grp.personName}
                                  </div>
                                  <div
                                    className={`text-xs flex items-center gap-1.5 flex-wrap tabular-nums ${mutedText}`}
                                  >
                                    <span className="font-mono">
                                      {grp.startDate === grp.endDate
                                        ? trDateFormatter(grp.startDate)
                                        : `${trDateFormatter(grp.startDate)} – ${trDateFormatter(grp.endDate)}`}
                                    </span>
                                    <span aria-hidden="true">·</span>
                                    <span className="font-bold text-emerald-500">
                                      {grp.dayCount} Gün
                                    </span>
                                    <span aria-hidden="true">·</span>
                                    <span
                                      className={`font-semibold ${
                                        grp.type === 'İzin / Rapor'
                                          ? 'text-purple-400'
                                          : grp.type === 'İcap Nöbeti'
                                          ? 'text-amber-400'
                                          : 'text-sky-400'
                                      }`}
                                    >
                                      {grp.type === 'İcap Nöbeti'
                                        ? `İcap (${grp.swapShiftType === 'AKSAM' ? 'A' : 'S'})`
                                        : grp.type}
                                    </span>
                                    {(grp.swapWithPerson || grp.desc) && (
                                      <>
                                        <span aria-hidden="true">·</span>
                                        <span className="truncate">
                                          {grp.swapWithPerson
                                            ? `${grp.swapWithPerson}${
                                                grp.swapTargetDate
                                                  ? ` (${trDateFormatter(grp.swapTargetDate)})`
                                                  : ''
                                              }`
                                            : grp.desc}
                                        </span>
                                      </>
                                    )}
                                  </div>
                                </div>
                                <div className="flex items-center gap-1.5 shrink-0 flex-wrap justify-end">
                                  {(grp.type === 'İzin / Rapor' ||
                                    grp.type === 'Nöbet Değişimi') && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const firstItem = grp.items[0];
                                        const personMatch = flatPersonnelList.find((p) =>
                                          isSamePersonNameTR(p.name, grp.personName)
                                        );
                                        const partnerMatch = grp.swapWithPerson
                                          ? flatPersonnelList.find((p) =>
                                              isSamePersonNameTR(p.name, grp.swapWithPerson!)
                                            )
                                          : undefined;
                                        setReviewingLeaveRequest({
                                          id: `saved_${grp.key}`,
                                          unitId:
                                            firstItem?.unitId ||
                                            editingUnitDoc?.id ||
                                            activeUnit?.id ||
                                            '',
                                          personName: grp.personName,
                                          groupIdx:
                                            typeof firstItem?.groupIdx === 'number'
                                              ? firstItem.groupIdx
                                              : personMatch?.groupIdx ?? 0,
                                          type: grp.type as RosterRecordType,
                                          startDate: grp.startDate,
                                          endDate: grp.endDate,
                                          swapWithPerson: grp.swapWithPerson || '',
                                          swapTargetDate: grp.swapTargetDate || '',
                                          swapShiftType: grp.swapShiftType || 'GUNDUZ',
                                          partnerGroupIdx: partnerMatch?.groupIdx,
                                          desc: grp.desc || '',
                                          status: 'APPROVED',
                                        });
                                      }}
                                      className={`h-8 px-2.5 rounded-lg border text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap ${
                                        isLight
                                          ? 'bg-sky-50 hover:bg-sky-100 border-sky-200 text-sky-800'
                                          : 'bg-sky-500/15 hover:bg-sky-500/25 border-sky-500/40 text-sky-200'
                                      }`}
                                      title="Resmi Çıktıyı Görüntüle, Yazdır veya Paylaş"
                                    >
                                      <Printer className="w-3.5 h-3.5 shrink-0" />
                                      <span className="hidden sm:inline">Form / Yazdır</span>
                                      <span className="sm:hidden">Form</span>
                                    </button>
                                  )}
                                  {(attachedNote?.attachmentDataUrl ||
                                    attachedNote?.attachmentStoragePath) && (
                                    <button
                                      type="button"
                                      onClick={async () => {
                                        try {
                                          const resolvedUrl =
                                            attachedNote.attachmentDataUrl ||
                                            (await resolvePrivateAttachmentDownloadUrl(
                                              attachedNote.attachmentStoragePath
                                            ));
                                          if (!resolvedUrl) {
                                            onTriggerToast?.(
                                              'Dosya Açılamadı',
                                              'Ek dosya görüntülenemedi veya bu belgeye erişim yetkiniz bulunmuyor.'
                                            );
                                            return;
                                          }
                                          setLocalPreviewDoc({
                                            title: `${grp.personName} · Rapor Fotoğrafı`,
                                            fileName:
                                              attachedNote.attachmentName || 'rapor_fotografi.jpg',
                                            mimeType: attachedNote.attachmentType || 'image/jpeg',
                                            dataUrl: resolvedUrl,
                                          });
                                        } catch {
                                          onTriggerToast?.(
                                            'Dosya Açılamadı',
                                            'Ek dosya yüklenirken bir hata oluştu.'
                                          );
                                        }
                                      }}
                                      className={`h-8 px-2.5 rounded-lg border text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap ${
                                        isLight
                                          ? 'bg-purple-50 hover:bg-purple-100 border-purple-200 text-purple-800'
                                          : 'bg-purple-500/15 hover:bg-purple-500/25 border-purple-500/40 text-purple-200'
                                      }`}
                                      title="Rapor Fotoğrafını Görüntüle"
                                    >
                                      <Eye className="w-3.5 h-3.5 shrink-0" />
                                      <span className="hidden sm:inline">Rapor Fotoğrafı</span>
                                      <span className="sm:hidden">Rapor</span>
                                    </button>
                                  )}
                                  {canEditSelectedUnit && activeUnit && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setConfirmDialog({
                                          title: 'Çizelge Kaydını Sil',
                                        description: `${grp.personName} için kayıtlı ${grp.type} kaydı çizelgeden kalıcı olarak kaldırılacak.`,
                                        confirmLabel: 'Evet, Kaydı Sil',
                                        variant: 'danger',
                                        details: [
                                          `Tarih: ${
                                            grp.startDate === grp.endDate
                                              ? trDateFormatter(grp.startDate)
                                              : `${trDateFormatter(grp.startDate)} – ${trDateFormatter(grp.endDate)}`
                                          } (${grp.dayCount} Gün)`,
                                        ],
                                        onConfirm: async () => {
                                          setConfirmBusy(true);
                                          try {
                                            await Promise.all(
                                              grp.items.map((cn) =>
                                                deleteUnitRosterNoteFromCloud(activeUnit.id, cn.id)
                                              )
                                            );
                                            onTriggerToast(
                                              'Kayıt Silindi',
                                              grp.dayCount > 1
                                                ? `${grp.personName} için ${grp.dayCount} günlük ${grp.type} kaydı kaldırıldı.`
                                                : `${grp.personName} kaydı kaldırıldı.`
                                            );
                                            setConfirmDialog(null);
                                          } catch (err) {
                                            setAuthError(
                                              formatFriendlyError(err, 'Kayıt silinemedi.')
                                            );
                                            setConfirmDialog(null);
                                          } finally {
                                            setConfirmBusy(false);
                                          }
                                        },
                                      })
                                    }
                                    className={`w-9 h-9 rounded-xl border flex items-center justify-center transition cursor-pointer shrink-0 ${
                                      isLight
                                        ? 'bg-white hover:bg-rose-50 border-slate-200 text-rose-600'
                                        : 'bg-slate-900 hover:bg-rose-950/60 border-slate-800 text-rose-400'
                                    }`}
                                    title={grp.dayCount > 1 ? `${grp.dayCount} Günlük Kaydı Sil` : 'Kaydı Sil'}
                                    aria-label="Kaydı Sil"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                )}
                                </div>
                              </div>
                            );
                            })}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {/* =========================================================
                    CATEGORY F: VERİ VE GÜVENLİK (YETKİLER + YEDEKLEME)
                   ========================================================= */}
                {adminSection === 'security_data' && (
                  <AdminSecurityDataSection
                    isLight={isLight}
                    initialSubTab={securitySubTab}
                    currentUser={currentUser}
                    isSuperAdmin={isSuperAdmin}
                    myAdminDoc={myAdminDoc}
                    activeUnit={editingUnitDoc || activeUnit}
                    activeUnitLeaveRequests={activeUnitLeaveRequests}
                    allUnits={allUnits}
                    allAuthorizedAdmins={allAuthorizedAdmins}
                    allCategoryMetas={allCategoryMetas}
                    onSwitchAssignment={handleAssignmentSwitch}
                    newAdminEmail={newAdminEmail}
                    newAdminName={newAdminName}
                    newAdminInstType={newAdminInstType}
                    newAdminUnitCode={newAdminUnitCode}
                    newAdminRole={newAdminRole}
                    newAdminGroupIdx={newAdminGroupIdx}
                    savingNewAdmin={savingNewAdmin}
                    settings={settings}
                    refHistory={refHistory}
                    notes={notes}
                    resyncingServer={resyncingServer}
                    onChangeNewAdminEmail={setNewAdminEmail}
                    onChangeNewAdminName={setNewAdminName}
                    onChangeNewAdminInstType={setNewAdminInstType}
                    onChangeNewAdminUnitCode={setNewAdminUnitCode}
                    onChangeNewAdminRole={setNewAdminRole}
                    onChangeNewAdminGroupIdx={setNewAdminGroupIdx}
                    onAddAuthorizedAdmin={handleAddAuthorizedAdmin}
                    onRemoveAuthorizedAdmin={handleRemoveAuthorizedAdmin}
                    onSignOut={async () => {
                      await signOutBureau();
                    }}
                    onResyncFromServer={
                      onResyncFromServer
                        ? async () => {
                            setResyncingServer(true);
                            try {
                              await onResyncFromServer();
                            } finally {
                              setResyncingServer(false);
                            }
                          }
                        : undefined
                    }
                    onUpdateSettings={onUpdateSettings}
                    onSaveNotes={onSaveNotes}
                    onResetAll={onResetAll}
                    onOpenConfirmDialog={(d) => setConfirmDialog(d)}
                    onCloseConfirmDialog={() => setConfirmDialog(null)}
                    onSetConfirmBusy={setConfirmBusy}
                    onTriggerToast={onTriggerToast}
                  />
                )}

                {/* =========================================================
                    CATEGORY G: UYGULAMA AYARLARI (TEMA, KONUM, GERİ BİLDİRİM)
                   ========================================================= */}
                {adminSection === 'updates' && isSuperAdmin && appUpdate && (
                  <UpdateCenter isLight={isLight} appUpdate={appUpdate} onTriggerToast={onTriggerToast} />
                )}
                {adminSection === 'app_settings' && (
                  <AdminAppSettingsSection
                    settings={settings}
                    isLight={isLight}
                    appUpdate={appUpdate}
                    onUpdateSettings={onUpdateSettings}
                    onTriggerToast={onTriggerToast}
                  />
                )}
                </div>
              </div>

              {/* CONTEXTUAL STICKY SAVE / DISCARD FOOTER */}
              {showSaveFooter && (
                <footer
                  className={`px-2.5 sm:px-6 xl:px-8 py-2 sm:py-3 border-t shrink-0 ${
                    hasUnsavedUnitChanges
                      ? isLight
                        ? 'bg-amber-50/95 border-amber-300'
                        : 'bg-[#171412]/95 backdrop-blur-md border-amber-500/35'
                      : isLight
                      ? 'bg-white/95 backdrop-blur-md border-slate-200'
                      : 'bg-[#0D1322]/95 backdrop-blur-md border-slate-800/90'
                  }`}
                >
                  <div className="w-full max-w-[1320px] mx-auto flex items-center justify-between gap-2">
                  <div className={`text-[11px] sm:text-xs truncate min-w-0 flex items-center gap-2 ${mutedText}`}>
                    {hasUnsavedUnitChanges && (
                      <span className="w-2.5 h-2.5 rounded-full bg-amber-500 shrink-0 animate-pulse" />
                    )}
                    <span className="truncate">
                      {editingUnitDoc ? (
                        <>
                          <span className="hidden sm:inline">Düzenlenen: </span>
                          <strong className={isLight ? 'text-slate-900' : 'text-slate-100'}>
                            {unitName}
                          </strong>
                        </>
                      ) : (
                        <>
                          Yeni taslak ·{' '}
                          <span className="font-mono tabular-nums">{totalPersonnelCount}</span> kişi
                        </>
                      )}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 justify-end">
                    {hasUnsavedUnitChanges && editingUnitDoc && (
                      <button
                        type="button"
                        onClick={handleDiscardChanges}
                        disabled={savingUnit}
                        className={`min-h-[40px] h-10 px-3 sm:px-3.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/70 ${
                          isLight
                            ? 'bg-white hover:bg-slate-100 border-slate-300 text-slate-700'
                            : 'bg-[#0F172A] hover:bg-slate-800 border-slate-700 text-slate-200'
                        }`}
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">İptal / Geri Al</span>
                        <span className="sm:hidden">Geri Al</span>
                      </button>
                    )}

                    {isDraftMode &&
                      adminSection === 'shifts' &&
                      shiftsSubTab === 'institution' &&
                      institutionSubView === 'identity' && (
                        <button
                          type="button"
                          onClick={() => navigateToSection('shift_system')}
                          className={`min-h-[40px] h-10 px-3 sm:px-3.5 rounded-xl border text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/70 ${
                            isLight
                              ? 'bg-white hover:bg-slate-100 border-slate-300 text-slate-700'
                              : 'bg-[#0F172A] hover:bg-slate-800 border-slate-700 text-slate-200'
                          }`}
                        >
                          Vardiya →
                        </button>
                      )}
                    {isDraftMode && adminSection === 'shifts' && shiftsSubTab === 'rules' && (
                      <button
                        type="button"
                        onClick={() =>
                          navigateToSection(isSecurityUnit ? 'personnel' : 'reference')
                        }
                        className={`min-h-[40px] h-10 px-3 sm:px-3.5 rounded-xl border text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/70 ${
                          isLight
                            ? 'bg-white hover:bg-slate-100 border-slate-300 text-slate-700'
                            : 'bg-[#0F172A] hover:bg-slate-800 border-slate-700 text-slate-200'
                        }`}
                      >
                        {isSecurityUnit ? 'Personel →' : 'Referans →'}
                      </button>
                    )}
                    {isDraftMode && adminSection === 'shifts' && shiftsSubTab === 'reference' && (
                      <button
                        type="button"
                        onClick={() => navigateToSection('personnel')}
                        className={`min-h-[40px] h-10 px-3 sm:px-3.5 rounded-xl border text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/70 ${
                          isLight
                            ? 'bg-white hover:bg-slate-100 border-slate-300 text-slate-700'
                            : 'bg-[#0F172A] hover:bg-slate-800 border-slate-700 text-slate-200'
                        }`}
                      >
                        Personel →
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={handleRequestPublishUnit}
                      disabled={savingUnit || !canEditSelectedUnit}
                      className={`min-h-[40px] h-10 px-4 sm:px-5 rounded-xl disabled:opacity-40 text-white text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/70 ${
                        hasUnsavedUnitChanges || isDraftMode
                          ? 'bg-rose-600 hover:bg-rose-500 shadow-sm'
                          : 'bg-emerald-600 hover:bg-emerald-500'
                      }`}
                    >
                      <RefreshCw className={`w-3.5 h-3.5 sm:w-4 sm:h-4 ${savingUnit ? 'animate-spin' : ''}`} />
                      <span>
                        {savingUnit
                          ? 'Kaydediliyor...'
                          : editingUnitDoc
                          ? 'Kaydet'
                          : 'Yayınla'}
                      </span>
                    </button>
                  </div>
                  </div>
                </footer>
              )}
            </div>
          </div>
        )}
      </div>

      {localPreviewDoc && (
        <DocumentViewerModal
          documentItem={localPreviewDoc}
          isLight={isLight}
          onClose={() => setLocalPreviewDoc(null)}
        />
      )}

      {reviewingLeaveRequest && (
        <RequestApprovalDrawerModal
          requestDoc={reviewingLeaveRequest}
          unit={activeUnit}
          knownUnits={allUnits}
          authorizedAdmins={allAuthorizedAdmins}
          isLight={isLight}
          currentSignerName={myAdminDoc?.name || currentUser?.displayName || 'Yetkili Yönetici'}
          myAdminDoc={myAdminDoc}
          isSuperAdmin={isSuperAdmin}
          isAuthorizedAdmin={isAuthorizedAdmin}
          isAdminPortal={true}
          readOnlyPreview={isReadOnlyPreviewMode}
          onTriggerToast={onTriggerToast}
          onClose={() => setReviewingLeaveRequest(null)}
        />
      )}

      <AdminConfirmDialog
        dialog={confirmDialog}
        isLight={isLight}
        busy={confirmBusy}
        onClose={() => setConfirmDialog(null)}
      />

      {/* GRUP SORUMLUSU ATAMA MODALI */}
      {gsAssignModal && (
        <div
          onClick={() => {
            if (!gsAssignModal.saving) setGsAssignModal(null);
          }}
          className="fixed inset-0 z-[75] bg-black/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 animate-fade-in cursor-pointer"
          role="dialog"
          aria-modal="true"
          aria-label="Grup Sorumlusu Atama"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`w-full max-w-md rounded-2xl border shadow-2xl overflow-hidden cursor-default ${
              isLight
                ? 'bg-white border-slate-200 text-slate-900'
                : 'bg-[#0D1322] border-slate-800 text-slate-100'
            }`}
          >
            <div
              className={`px-4 py-3.5 border-b flex items-center justify-between gap-3 ${borderHairline}`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <div
                  className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                    isLight
                      ? 'bg-amber-100 text-amber-700'
                      : 'bg-amber-500/20 text-amber-300 border border-amber-500/35'
                  }`}
                >
                  <Crown className="w-4 h-4" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <h3 className="font-display text-sm font-extrabold truncate">
                    {gsAssignModal.mIdx === 0
                      ? 'Grup Sorumlusu Yetkisi'
                      : 'Grup Sorumlusu Olarak Ata'}
                  </h3>
                  <p className={`text-[11px] truncate ${mutedText}`}>
                    {groupNames[gsAssignModal.gIdx] || `${gsAssignModal.gIdx + 1}. Grup`} ·{' '}
                    {gsAssignModal.personName}
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={gsAssignModal.saving}
                onClick={() => setGsAssignModal(null)}
                className={`w-8 h-8 rounded-lg border flex items-center justify-center cursor-pointer disabled:opacity-40 ${
                  isLight
                    ? 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-600'
                    : 'bg-slate-900 hover:bg-slate-800 border-slate-700 text-slate-300'
                }`}
                aria-label="Kapat"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-3.5">
              <div
                className={`p-3 rounded-xl border text-xs leading-relaxed ${
                  isLight
                    ? 'bg-slate-50 border-slate-200 text-slate-700'
                    : 'bg-slate-900/60 border-slate-800 text-slate-300'
                }`}
              >
                {gsAssignModal.mIdx > 0 ? (
                  <>
                    <strong className={isLight ? 'text-slate-900' : 'text-white'}>
                      {gsAssignModal.personName}
                    </strong>{' '}
                    personeli{' '}
                    <strong>
                      {groupNames[gsAssignModal.gIdx] || `${gsAssignModal.gIdx + 1}. Grup`}
                    </strong>{' '}
                    listesinde <strong>1. sıraya (Grup Sorumlusu)</strong> alınacaktır. Çizelgede ve
                    izin onay zincirinde grup sorumlusu olarak görünür.
                  </>
                ) : (
                  <>
                    <strong className={isLight ? 'text-slate-900' : 'text-white'}>
                      {gsAssignModal.personName}
                    </strong>{' '}
                    şu anda{' '}
                    <strong>
                      {groupNames[gsAssignModal.gIdx] || `${gsAssignModal.gIdx + 1}. Grup`}
                    </strong>{' '}
                    için 1. sırada (Grup Sorumlusu) olarak kayıtlıdır.
                  </>
                )}
              </div>

              {canManageAdmins && (
                <div
                  className={`p-3 rounded-xl border space-y-2.5 ${
                    isLight
                      ? 'bg-amber-50/60 border-amber-200/80'
                      : 'bg-amber-950/20 border-amber-500/30'
                  }`}
                >
                  <label className="flex items-start gap-2.5 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={gsAssignModal.alsoGrantAdminAuth}
                      onChange={(e) =>
                        setGsAssignModal((prev) =>
                          prev
                            ? { ...prev, alsoGrantAdminAuth: e.target.checked, error: '' }
                            : null
                        )
                      }
                      className="mt-0.5 w-4 h-4 rounded accent-amber-600 cursor-pointer"
                    />
                    <span className="text-xs leading-snug">
                      <span className="font-bold block">
                        Google hesabına GS onay yetkisi tanımla (isteğe bağlı)
                      </span>
                      <span className={`text-[11px] ${mutedText}`}>
                        Grup sorumlularına yönetici paneli açılmaz; e-postası tanımlandığında kendi
                        bireysel personel sayfasından grup içi izin/becayiş onaylarını yapar.
                      </span>
                    </span>
                  </label>

                  {gsAssignModal.alsoGrantAdminAuth && (
                    <div className="space-y-1 pt-0.5">
                      <label className={`block text-[11px] font-semibold ${mutedText}`}>
                        Personelin Google E-posta Adresi
                      </label>
                      <input
                        type="email"
                        value={gsAssignModal.email}
                        onChange={(e) =>
                          setGsAssignModal((prev) =>
                            prev ? { ...prev, email: e.target.value, error: '' } : null
                          )
                        }
                        placeholder="ornek.personel@gmail.com"
                        className={`w-full h-10 px-3 rounded-xl border text-xs font-medium outline-none ${
                          isLight
                            ? 'bg-white border-slate-300 text-slate-900 focus:border-amber-500'
                            : 'bg-[#090D16] border-slate-700 text-slate-100 focus:border-amber-400'
                        }`}
                      />
                    </div>
                  )}
                </div>
              )}

              {gsAssignModal.error && (
                <div
                  className={`px-3 py-2 rounded-xl border text-xs font-semibold ${
                    isLight
                      ? 'bg-rose-50 border-rose-200 text-rose-700'
                      : 'bg-rose-950/40 border-rose-500/40 text-rose-300'
                  }`}
                >
                  {gsAssignModal.error}
                </div>
              )}
            </div>

            <div
              className={`px-4 py-3 border-t flex items-center justify-end gap-2 ${borderHairline}`}
            >
              <button
                type="button"
                disabled={gsAssignModal.saving}
                onClick={() => setGsAssignModal(null)}
                className={`h-9 px-3.5 rounded-xl border text-xs font-semibold cursor-pointer disabled:opacity-40 ${
                  isLight
                    ? 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-700'
                    : 'bg-slate-900 hover:bg-slate-800 border-slate-700 text-slate-200'
                }`}
              >
                Vazgeç
              </button>
              <button
                type="button"
                disabled={
                  gsAssignModal.saving ||
                  (gsAssignModal.mIdx === 0 && (!canManageAdmins || !gsAssignModal.alsoGrantAdminAuth))
                }
                onClick={() => void handleConfirmAssignGroupSupervisor()}
                className="h-9 px-4 rounded-xl bg-amber-600 hover:bg-amber-500 disabled:opacity-45 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition"
              >
                <Crown className="w-3.5 h-3.5" aria-hidden="true" />
                <span>
                  {gsAssignModal.saving
                    ? 'Kaydediliyor...'
                    : gsAssignModal.mIdx === 0
                    ? 'Yetkiyi Kaydet'
                    : 'Grup Sorumlusu Ata'}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* BİRİM SORUMLUSU ATAMA MODALI (TEKNİK & GÜVENLİK GİBİ PERSONEL BAZLI BİRİMLER) */}
      {unitSupervisorModal && (
        <div
          onClick={() => {
            if (!unitSupervisorModal.saving) setUnitSupervisorModal(null);
          }}
          className="fixed inset-0 z-[75] bg-black/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 animate-fade-in cursor-pointer"
          role="dialog"
          aria-modal="true"
          aria-label="Birim Sorumlusu Atama"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`w-full max-w-md rounded-2xl border shadow-2xl overflow-hidden cursor-default ${
              isLight
                ? 'bg-white border-slate-200 text-slate-900'
                : 'bg-[#0D1322] border-slate-800 text-slate-100'
            }`}
          >
            <div
              className={`px-4 py-3.5 border-b flex items-center justify-between gap-3 ${borderHairline}`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <div
                  className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                    isLight
                      ? 'bg-amber-100 text-amber-700'
                      : 'bg-amber-500/20 text-amber-300 border border-amber-500/35'
                  }`}
                >
                  <Crown className="w-4 h-4" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <h3 className="font-display text-sm font-extrabold truncate">
                    Birim Sorumlusu Belirle
                  </h3>
                  <p className={`text-[11px] truncate ${mutedText}`}>
                    {unitName || 'Personel Bazlı Birim'} · Tek Birim Sorumlusu
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={unitSupervisorModal.saving}
                onClick={() => setUnitSupervisorModal(null)}
                className={`w-8 h-8 rounded-lg border flex items-center justify-center cursor-pointer disabled:opacity-40 ${
                  isLight
                    ? 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-600'
                    : 'bg-slate-900 hover:bg-slate-800 border-slate-700 text-slate-300'
                }`}
                aria-label="Kapat"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-3.5">
              {/* Mod Seçici: Vardiyalı Personel vs Vardiya Dışı Personel */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setUnitSupervisorModal((prev) =>
                      prev
                        ? {
                            ...prev,
                            mode: 'shift_member',
                            selectedMemberName:
                              prev.selectedMemberName || flatPersonnelList[0]?.name || '',
                            error: '',
                          }
                        : null
                    )
                  }
                  className={`px-3 py-2.5 rounded-xl border text-xs font-bold transition-colors cursor-pointer text-center ${
                    unitSupervisorModal.mode === 'shift_member'
                      ? 'bg-amber-600 border-amber-500 text-white shadow-xs'
                      : isLight
                      ? 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-700'
                      : 'bg-slate-900 hover:bg-slate-800 border-slate-700 text-slate-300'
                  }`}
                >
                  Vardiyalı Personelden
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setUnitSupervisorModal((prev) =>
                      prev ? { ...prev, mode: 'external', error: '' } : null
                    )
                  }
                  className={`px-3 py-2.5 rounded-xl border text-xs font-bold transition-colors cursor-pointer text-center ${
                    unitSupervisorModal.mode === 'external'
                      ? 'bg-amber-600 border-amber-500 text-white shadow-xs'
                      : isLight
                      ? 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-700'
                      : 'bg-slate-900 hover:bg-slate-800 border-slate-700 text-slate-300'
                  }`}
                >
                  Vardiya Dışı Personel
                </button>
              </div>

              {unitSupervisorModal.mode === 'shift_member' ? (
                <div className="space-y-1.5">
                  <label className={`block text-[11px] font-semibold ${mutedText}`}>
                    Vardiyalı Personel Seçin
                  </label>
                  {flatPersonnelList.length === 0 ? (
                    <div
                      className={`p-3 rounded-xl border text-xs ${
                        isLight
                          ? 'bg-slate-50 border-slate-200 text-slate-600'
                          : 'bg-slate-900 border-slate-800 text-slate-400'
                      }`}
                    >
                      Bu birimde henüz vardiyalı personel eklenmemiş. Vardiya Dışı Personel
                      seçeneğini kullanabilirsiniz.
                    </div>
                  ) : (
                    <select
                      value={unitSupervisorModal.selectedMemberName}
                      onChange={(e) => {
                        const val = e.target.value;
                        const linked = allAuthorizedAdmins.find((a) =>
                          isSamePersonNameTR(a.name || '', val)
                        );
                        setUnitSupervisorModal((prev) =>
                          prev
                            ? {
                                ...prev,
                                selectedMemberName: val,
                                email: linked?.email || prev.email,
                                error: '',
                              }
                            : null
                        );
                      }}
                      className={`w-full h-10 px-3 rounded-xl border text-xs font-semibold outline-none ${
                        isLight
                          ? 'bg-white border-slate-300 text-slate-900 focus:border-amber-500'
                          : 'bg-[#090D16] border-slate-700 text-slate-100 focus:border-amber-400'
                      }`}
                    >
                      {flatPersonnelList.map((p, idx) => (
                        <option key={`${p.groupIdx}-${idx}-${p.name}`} value={p.name}>
                          {p.name} ({p.groupName})
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              ) : (
                <div className="space-y-1.5">
                  <label className={`block text-[11px] font-semibold ${mutedText}`}>
                    Vardiya Dışı Birim Sorumlusu Adı Soyadı
                  </label>
                  <input
                    type="text"
                    value={unitSupervisorModal.externalName}
                    onChange={(e) =>
                      setUnitSupervisorModal((prev) =>
                        prev ? { ...prev, externalName: e.target.value, error: '' } : null
                      )
                    }
                    placeholder="Örn: Mehmet Yılmaz (Gündüz Teknik Personel)"
                    className={`w-full h-10 px-3 rounded-xl border text-xs font-semibold outline-none ${
                      isLight
                        ? 'bg-white border-slate-300 text-slate-900 focus:border-amber-500'
                        : 'bg-[#090D16] border-slate-700 text-slate-100 focus:border-amber-400'
                    }`}
                  />
                  <p className={`text-[11px] ${mutedText}`}>
                    Bu kişi vardiya çizelgesinde nöbet tutmaz; yalnızca birimin Birim Sorumlusu
                    olarak izin ve nöbet değişimi onaylarını kendi bireysel sayfasından yürütür.
                  </p>
                </div>
              )}

              {canManageAdmins && (
                <div
                  className={`p-3 rounded-xl border space-y-2.5 ${
                    isLight
                      ? 'bg-amber-50/60 border-amber-200/80'
                      : 'bg-amber-950/20 border-amber-500/30'
                  }`}
                >
                  <label className="flex items-start gap-2.5 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={unitSupervisorModal.alsoGrantAdminAuth}
                      onChange={(e) =>
                        setUnitSupervisorModal((prev) =>
                          prev
                            ? { ...prev, alsoGrantAdminAuth: e.target.checked, error: '' }
                            : null
                        )
                      }
                      className="mt-0.5 w-4 h-4 rounded accent-amber-600 cursor-pointer"
                    />
                    <span className="text-xs leading-snug">
                      <span className="font-bold block">
                        Google hesabına Birim Sorumlusu onay yetkisi tanımla (isteğe bağlı)
                      </span>
                      <span className={`text-[11px] ${mutedText}`}>
                        Yönetici paneli açılmaz; tanımlı Google hesabıyla bireysel personel
                        sayfasından birim onaylarını yapar.
                      </span>
                    </span>
                  </label>

                  {unitSupervisorModal.alsoGrantAdminAuth && (
                    <div className="space-y-1 pt-0.5">
                      <label className={`block text-[11px] font-semibold ${mutedText}`}>
                        Sorumlunun Google E-posta Adresi
                      </label>
                      <input
                        type="email"
                        value={unitSupervisorModal.email}
                        onChange={(e) =>
                          setUnitSupervisorModal((prev) =>
                            prev ? { ...prev, email: e.target.value, error: '' } : null
                          )
                        }
                        placeholder="ornek.sorumlu@gmail.com"
                        className={`w-full h-10 px-3 rounded-xl border text-xs font-medium outline-none ${
                          isLight
                            ? 'bg-white border-slate-300 text-slate-900 focus:border-amber-500'
                            : 'bg-[#090D16] border-slate-700 text-slate-100 focus:border-amber-400'
                        }`}
                      />
                    </div>
                  )}
                </div>
              )}

              {unitSupervisorModal.error && (
                <div
                  className={`px-3 py-2 rounded-xl border text-xs font-semibold ${
                    isLight
                      ? 'bg-rose-50 border-rose-200 text-rose-700'
                      : 'bg-rose-950/40 border-rose-500/40 text-rose-300'
                  }`}
                >
                  {unitSupervisorModal.error}
                </div>
              )}
            </div>

            <div
              className={`px-4 py-3 border-t flex items-center justify-end gap-2 ${borderHairline}`}
            >
              <button
                type="button"
                disabled={unitSupervisorModal.saving}
                onClick={() => setUnitSupervisorModal(null)}
                className={`h-9 px-3.5 rounded-xl border text-xs font-semibold cursor-pointer disabled:opacity-40 ${
                  isLight
                    ? 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-700'
                    : 'bg-slate-900 hover:bg-slate-800 border-slate-700 text-slate-200'
                }`}
              >
                Vazgeç
              </button>
              <button
                type="button"
                disabled={unitSupervisorModal.saving}
                onClick={() => void handleConfirmUnitSupervisor()}
                className="h-9 px-4 rounded-xl bg-amber-600 hover:bg-amber-500 disabled:opacity-45 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition"
              >
                <Crown className="w-3.5 h-3.5" aria-hidden="true" />
                <span>
                  {unitSupervisorModal.saving ? 'Kaydediliyor...' : 'Birim Sorumlusu Kaydet'}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
