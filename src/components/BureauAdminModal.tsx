import { activeAdminView } from '../utils/adminPermissions';
import React, { useState, useEffect, useMemo, useRef } from 'react';
import { publishedSchedule } from './admin/schedule';
import { dayRange, recordWord, stagePlace } from './admin/tr';
import { requestLeave, setLeaveGuard } from './admin/leaveGuard';
import { onAuthStateChanged, User } from 'firebase/auth';
import { auth, signOutBureau } from '../firebase';
import {
  AppSettings,
  AdminPermissionKey,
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
import { saveOrShareFile } from '../services/files/fileService';
import { canUserSignCurrentStage, isLeaveRequestPendingStatus } from '../utils/approvalWorkflow';
import { ReportPhotoAttachment } from '../utils/reportPhotoUtils';
import { VardiyaGoogleAuthCard } from './VardiyaGoogleAuthCard';
import { resolvePrivateAttachmentDownloadUrl } from '../services/privateAttachmentService';
import {
  addAuthorizedAdminToCloud,
  addUnitAnnouncementToCloud,
  addUnitRosterNoteRangeToCloud,
  advanceUnitLeaveRequestStageInCloud,
  canAccessAdminPortal,
  canAdminManageUnit,
  canAdminCreateInstitutionCategory,
  canDeletePendingLeaveRequest,
  canManageSubordinateAdmins,
  deleteLeaveRequestInCloud,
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
  KUTAHYA_TECHNICAL_DEFAULT_REF,
  KUTAHYA_TECHNICAL_DEFAULT_STAFF,
  parseAnnouncementMeta,
  PersonnelGroupChangeItem,
  rejectOrDeleteUnitLeaveRequestInCloud,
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
import { formatTitleCaseTR } from '../storage';
import { removeSharedIdentityNumbers } from '../services/identityNumbers';
import { nameWithoutNumber } from '../utils/identityNumber';
import {
  expandDateRangeISO,
  findSecurityConcurrentLeaveConflict,
  getShiftDurations,
  groupConsecutiveRecords,
  dutyNameOf,
  groupLabelOf,
  isPersonBasedInstitutionUnit,
  isSamePersonNameTR,
  querySingleDayForGroup,
  resolveSecurityDaySchedule,
  resolveTechnicalDaySchedule,
  toISODate,
  trDateFormatter,
} from '../shiftEngine';
import { getShortTurkishWeekday, getTurkishOfficialHolidayName, isWeekendISO, isWeekendOrOfficialHoliday } from '../utils/turkishHolidays';
import { AdminConfirmDialog, ConfirmDialogState } from './AdminConfirmDialog';
import type { AppUpdateState } from '../hooks/useAppUpdate';
import { useAccessRequests } from '../services/accessApproval';
import { resolveAdminUiContext } from './admin/adminScope';
import { TodayView } from './admin/TodayView';
import { ApprovalsView } from './admin/ApprovalsView';
import { PeopleView } from './admin/PeopleView';
import { ManageView } from './admin/ManageView';
import { SaveBar } from './admin/SaveBar';
import { GroupSupervisorSheet, UnitSupervisorSheet } from './admin/SupervisorSheets';
import { Btn, Notice, yaScope } from './admin/ui';

interface BureauAdminModalProps {
  settings: AppSettings;
  refHistory: RefRecord[];
  notes?: NoteItem[];
  allUnits: InstitutionUnitDoc[];
  /** Kurumdaki bütün birimler; yönetici yalnız allUnits içindekilere dokunur, ötekilerin nöbetini görür */
  institutionUnits?: InstitutionUnitDoc[];
  /** Kurumdaki birimlerin bugün çevresindeki çizelge kayıtları */
  unitNotes?: ReadonlyMap<string, UnitRosterNoteDoc[]>;
  /** Açık olmayan ama yetkili olunan birimlerde onay bekleyen talepler */
  otherUnitRequests?: UnitLeaveRequestDoc[];
  activeUnit: InstitutionUnitDoc | null;
  activeUnitCloudNotes: UnitRosterNoteDoc[];
  activeUnitLeaveRequests?: UnitLeaveRequestDoc[];
  activeUnitAnnouncements?: UnitAnnouncementDoc[];
  isLight: boolean;
  initialSection?: AdminSection;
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
  | 'operations'
  | 'staff'
  | 'manage'
  | 'units'
  | 'shifts'
  | 'fairness'
  | 'announcements'
  | 'admins'
  | 'supers'
  | 'visibility'
  | 'updates'
  | 'security_data'
  | 'leave_plans'
  | 'backup'
  | 'surveys'
  | 'app_settings'
  | 'open_shifts'
  // Eski adlar: çizelge ve takvimdeki düğmeler hâlâ bunlarla açar
  | 'identity'
  | 'shift_ref'
  | 'shift_system'
  | 'groups'
  | 'personnel'
  | 'reference'
  | 'records';

export type AdminPage = Exclude<
  AdminSection,
  'identity' | 'shift_ref' | 'shift_system' | 'groups' | 'personnel' | 'reference' | 'records'
>;

export type StaffTab = 'people' | 'accounts';
export type ApprovalsTab = 'mine' | 'others' | 'done';
type IdentityCategoryTab = 'acil' | 'destek' | 'custom';

interface ResolvedAdminRoute {
  page: AdminPage;
  unitEditing?: boolean;
  staffTab?: StaffTab;
  approvalsTab?: ApprovalsTab;
  recordForm?: boolean;
}

const NO_UNIT_NOTES: ReadonlyMap<string, UnitRosterNoteDoc[]> = new Map();

const resolveAdminRoute = (sec?: AdminSection, subTab?: string): ResolvedAdminRoute => {
  switch (sec) {
    case undefined:
      return { page: 'overview' };
    case 'staff':
      return { page: 'staff', staffTab: subTab === 'accounts' ? 'accounts' : 'people' };
    case 'personnel':
    case 'groups':
      return { page: 'staff', staffTab: 'people' };
    case 'identity':
      return { page: 'units', unitEditing: true };
    case 'units':
      return { page: 'units', unitEditing: false };
    case 'shift_ref':
    case 'shift_system':
    case 'reference':
      return { page: 'shifts' };
    case 'operations':
    case 'records':
      return {
        page: 'operations',
        recordForm: subTab === 'create',
        approvalsTab: subTab === 'history' ? 'done' : subTab === 'pending' ? 'mine' : undefined,
      };
    default:
      return { page: sec };
  }
};

/** Panelin bütün durumu ve işlemleri. Sayfalar (components/admin) yalnız çizer, işi buradan ister. */
export const useAdminConsole = ({
  settings,
  refHistory,
  notes = [],
  allUnits,
  institutionUnits = allUnits,
  unitNotes = NO_UNIT_NOTES,
  otherUnitRequests = [],
  activeUnit,
  activeUnitCloudNotes,
  activeUnitLeaveRequests = [],
  activeUnitAnnouncements = [],
  isLight,
  initialSection,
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
}: BureauAdminModalProps) => {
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
  const initialRoute = resolveAdminRoute(initialSection);
  const [page, setPage] = useState<AdminPage>(initialRoute.page);
  const [unitEditing, setUnitEditing] = useState<boolean>(Boolean(initialRoute.unitEditing));
  const [staffTab, setStaffTab] = useState<StaffTab>(initialRoute.staffTab || 'people');
  const [approvalsTab, setApprovalsTab] = useState<ApprovalsTab>(initialRoute.approvalsTab || 'mine');
  const [recordFormOpen, setRecordFormOpen] = useState<boolean>(Boolean(initialRoute.recordForm));
  const [selectedRequestId, setSelectedRequestId] = useState<string | null>(null);
  const [identityCategoryTab, setIdentityCategoryTab] = useState<IdentityCategoryTab>(() => {
    const initialMeta = getInstitutionMeta(activeUnit?.institutionType || 'CAGRI_ALICI');
    return initialMeta.group === 'destek'
      ? 'destek'
      : initialMeta.group === 'custom'
      ? 'custom'
      : 'acil';
  });
  const [recordTypeFilter, setRecordTypeFilter] = useState<string>('ALL');

  // Personnel Management search, filter & inline edit state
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

  const applyRoute = (route: ResolvedAdminRoute) => {
    setPage(route.page);
    if (route.unitEditing !== undefined) setUnitEditing(route.unitEditing);
    if (route.staffTab) setStaffTab(route.staffTab);
    if (route.approvalsTab) setApprovalsTab(route.approvalsTab);
    if (route.recordForm !== undefined) setRecordFormOpen(route.recordForm);
  };

  // Buradan gidilen sayfa menüye bildirilir, menü de aynı sayfayı geri yollar; o geri dönüş yok sayılır
  const lastSectionRef = React.useRef<AdminSection | undefined>(initialSection);
  const navigateToSection = (sec: AdminSection, subTab?: string) => {
    const route = resolveAdminRoute(sec, subTab);
    applyRoute(route);
    lastSectionRef.current = route.page;
    onSectionChange?.(route.page);
  };

  useEffect(() => {
    if (initialSection === lastSectionRef.current) return;
    lastSectionRef.current = initialSection;
    applyRoute(resolveAdminRoute(initialSection));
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
  // Yeni birim hazırlanırken açık birim forma dolmasın: kişileri ve kodu yeni birime geçerdi
  const editingUnitDoc = useMemo(
    () =>
      isCreatingNewDraft
        ? null
        : allUnits.find((u) => u.id === editingUnitId) ||
          (activeUnit && (!editingUnitId || activeUnit.id === editingUnitId) ? activeUnit : null),
    [allUnits, editingUnitId, activeUnit, isCreatingNewDraft]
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
  const [announcementScope, setAnnouncementScope] = useState<'all' | 'units' | 'individual'>('all');
  const [announcementTargetPerson, setAnnouncementTargetPerson] = useState<string>('');
  const [announcementAttachmentName, setAnnouncementAttachmentName] = useState<string>('');
  const [announcementAttachmentType, setAnnouncementAttachmentType] = useState<string>('');
  const [announcementAttachmentDataUrl, setAnnouncementAttachmentDataUrl] = useState<string>('');
  const [publishingAnnouncement, setPublishingAnnouncement] = useState<boolean>(false);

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

  const finishedRequests = useMemo(
    () =>
      activeUnitLeaveRequests.filter(
        (r) =>
          (r.status === 'APPROVED' || r.status === 'REJECTED') &&
          (uiContext.lockedGroupIdx === null || r.groupIdx === uiContext.lockedGroupIdx)
      ),
    [activeUnitLeaveRequests, uiContext.lockedGroupIdx]
  );

  const signerName = myAdminDoc?.name || currentUser?.displayName || 'Yetkili Yönetici';

  /** Talebin ait olduğu birim; Bugün sayfasında açık olmayan birimlerin talepleri de görünür */
  const unitOf = (req: { unitId: string }) => allUnits.find((u) => u.id === req.unitId) || activeUnit;

  /** Yöneticinin bu birimde sayılan yetkilerden en az biri var mı? Sunucu kurallarıyla aynı ölçüdür. */
  const mayInUnit = (unit: InstitutionUnitDoc, permissions: AdminPermissionKey[]): boolean =>
    isSuperAdmin ||
    canAdminManageUnit(unit, myAdminDoc, false, { activeAssignmentId: effectiveActiveAssignmentId, knownUnits: allUnits, requiredPermission: permissions });

  const permissionFor = (req: UnitLeaveRequestDoc) =>
    canUserSignCurrentStage({
      req,
      workerName: myAdminDoc?.name || currentUser?.displayName || '',
      myAdminDoc,
      isSuperAdmin,
      isAuthorizedAdmin,
      isAdminPortal: true,
      unit: unitOf(req),
      authUser: currentUser,
      activeAssignmentId: activeAssignmentIdState,
      knownUnits: allUnits,
      fallbackGroupMembers: unitOf(req)?.groupMembers || settings.groupMembers,
      fallbackGroupNames: unitOf(req)?.groupNames || settings.groupNames,
      authorizedAdmins: allAuthorizedAdmins,
    });

  /** Biten talep onay belgesidir; kurallar onu yalnız süper yöneticiye sildirir. */
  const canDeleteRequest = (r: UnitLeaveRequestDoc) =>
    !isReadOnlyPreviewMode &&
    (isLeaveRequestPendingStatus(r.status)
      ? canDeletePendingLeaveRequest(activeUnit, r, myAdminDoc, isSuperAdmin, {
          user: currentUser,
          activeAssignmentId: activeAssignmentIdState,
          knownUnits: allUnits,
        })
      : isSuperAdmin);
  const deletableRequests = pendingLeaveRequests.filter(canDeleteRequest);
  const todayForRequests = toISODate(new Date());
  const pastDeletableRequests = deletableRequests.filter((r) =>
    [r.startDate, r.endDate, r.swapTargetDate].every((d) => !d || d < todayForRequests)
  );

  const isTestAdmin = isTestAdminRole(isSuperAdmin, myAdminDoc);
  const canManageAdmins = canManageSubordinateAdmins(isSuperAdmin, myAdminDoc, {
    activeAssignmentId: effectiveActiveAssignmentId,
    knownUnits: allUnits,
  });

  useEffect(() => {
    setAllAuthorizedAdmins([]);
    if (!isPreviewingAdmin && (isSuperAdmin || (currentUser?.email && uiContext.effectivePermissions.includes('admin.view')))) {
      const unsub = subscribeToAllAuthorizedAdmins((list) => {
        setAllAuthorizedAdmins(list);
      }, {
        addedByEmail: isSuperAdmin ? undefined : currentUser?.email || undefined,
        onError: () => onTriggerToast('Yönetici listesi yüklenemedi', 'Bağlantını kontrol et. Sürerse bu listeyi görme yetkin olmayabilir.'),
      });
      return () => unsub();
    }
    setAllAuthorizedAdmins([]);
    return undefined;
  }, [isPreviewingAdmin, isSuperAdmin, uiContext.effectivePermissions.includes('admin.view'), currentUser?.email, effectiveActiveAssignmentId]);

  // Eski sürümlerin çıktı ayarlarına yazdığı T.C. kimlik numaraları: ana yönetici girince bütün birimlerden silinir
  const identityCleanupRef = useRef('');
  const allUnitIds = allUnits.map((u) => u.id).join(',');
  useEffect(() => {
    if (!isSuperAdmin || isReadOnlyPreviewMode || !currentUser?.uid || !allUnitIds || identityCleanupRef.current === allUnitIds) return;
    identityCleanupRef.current = allUnitIds;
    void removeSharedIdentityNumbers(allUnitIds.split(','), currentUser.uid)
      .then((count) => {
        if (count > 0) onTriggerToast('T.C. kimlik numaraları silindi', `${count} birimin çıktı ayarlarından kaldırıldı.`);
      })
      .catch(() => undefined);
  }, [isSuperAdmin, isReadOnlyPreviewMode, currentUser?.uid, allUnitIds, onTriggerToast]);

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
        'Bu birim türü seçilemedi',
        'Yalnız sorumlu olduğun birim türünü seçebilirsin.'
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
      // Teknik ve güvenlikte grup yok, sıra numarası yazılır
      const gName = isPersonBasedUnit ? `${gIdx + 1}. sıra` : groupNames[gIdx] || `${gIdx + 1}. Grup`;
      members.forEach((m) => {
        list.push({ name: m, groupIdx: gIdx, groupName: gName });
      });
    });
    return list;
  }, [allPersonnelByGroup, groupNames, isPersonBasedUnit]);

  const handleChangeGroupCount = (nextCount: number) => {
    if (!uiContext.canManageGroupsStructure) {
      onTriggerToast(
        'Grup sayısı değiştirilemedi',
        'Yalnız kendi grubunun listesini düzenleyebilirsin.'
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
        onTriggerToast(isPersonBasedUnit ? 'Sıra silinemedi' : 'Grup silinemedi', validation.reason || 'Bu işlem yapılamaz.');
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

  const handleQuickAddMembersToGroup = (gIdx: number, rawInput: string) => {
    const text = rawInput.trim();
    if (!text) return;
    const incoming = text
      .split(/[,;\n]+/)
      .map((s) => formatTitleCaseTR(nameWithoutNumber(s)))
      .filter(Boolean);
    if (incoming.length === 0) return;
    const currentList = allPersonnelByGroup[gIdx] || [];
    updateGroupMemberArray(gIdx, [...currentList, ...incoming]);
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
          'Grup sorumlusu değişti',
          `${personName} artık ${groupLabel} sorumlusu. ${cleanEmail} hesabıyla talep onaylayabilir.`
        );
      } else if (mIdx > 0) {
        onTriggerToast(
          'Grup sorumlusu değişti',
          `${personName} artık ${groupLabel} sorumlusu.`
        );
      } else if (shouldGrantAuth) {
        onTriggerToast(
          'Onay yetkisi verildi',
          `${personName}, ${cleanEmail} hesabıyla ${groupLabel} taleplerini onaylayabilir.`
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
      onTriggerToast(
        'Birim sorumlusu kaydedildi',
        shouldGrantAuth
          ? `${formattedName}, ${cleanEmail} hesabıyla talep onaylayabilir.`
          : `${formattedName} bu birimin tek sorumlusu.`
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
        'Birim sorumlusu kaldırıldı',
        'Bu birimin artık sorumlusu yok.'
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
          onTriggerToast('Grubu değişti', `${person} artık ${toGroupLabel} listesinde. Bildirim gönderildi.`);
        })
        .catch(() => {
          // Kaydedilemeyen değişiklik ekranda yapılmış gibi durmasın
          pendingGroupChangesRef.current = pendingGroupChangesRef.current.filter(
            (c) => !isSamePersonNameTR(c.personName, person)
          );
          setGroupMembers(groupMembers);
          setGroupNames(groupNames);
          onTriggerToast('Grubu değişmedi', 'Değişiklik kaydedilemedi. Bağlantını kontrol edip yeniden dene.');
        });
    } else {
      onTriggerToast('Grubu değişti', `${person} artık ${toGroupLabel} listesinde.`);
    }
  };

  /** Teknik ve güvenlik: iki sıradaki kişi yer değiştirir, nöbetleri de değişir. Boş sıraya taşımak da budur. */
  const handleSwapSlotPeople = (from: number, to: number) => {
    if (from === to || from < 0 || to < 0 || from >= numGroups || to >= numGroups) return;
    const before = Array.from({ length: numGroups }, (_, g) => allPersonnelByGroup[g] || []);
    const after = before.map((list, g) => (g === from ? before[to] : g === to ? before[from] : list));
    const nextMembers = after.map((list) => list.join(', '));
    const nextNames = Array.from({ length: numGroups }, (_, g) => {
      const label = (groupNames[g] || '').trim();
      if (!label || isGenericGroupLabel(label)) return label || `${g + 1}. Grup`;
      return after[g].length === 1 ? after[g][0] : `${g + 1}. Grup`;
    });
    const changes: PersonnelGroupChangeItem[] = [
      ...before[from].map((name) => ({ personName: name, a: from, b: to })),
      ...before[to].map((name) => ({ personName: name, a: to, b: from })),
    ].map(({ personName, a, b }) => ({
      personName,
      fromGroupIdx: a,
      fromGroupName: `${a + 1}. sıra`,
      toGroupIdx: b,
      toGroupName: `${b + 1}. sıra`,
    }));
    const others = (list: PersonnelGroupChangeItem[]) =>
      list.filter((x) => !changes.some((y) => isSamePersonNameTR(x.personName, y.personName)));
    const said = changes.map((x) => `${x.personName} ${x.toGroupIdx + 1}. sırada`).join(', ');

    setGroupMembers(nextMembers);
    setGroupNames(nextNames);
    const targetUnit = editingUnitDoc || activeUnit;
    if (!targetUnit || isCreatingNewDraft || !canEditSelectedUnit) {
      pendingGroupChangesRef.current = [...others(pendingGroupChangesRef.current), ...changes];
      return;
    }
    void updateUnitRosterStructureInCloud({
      unit: targetUnit,
      groupNames: nextNames,
      groupMembers: nextMembers,
      explicitGroupChanges: changes,
    })
      .then(() => {
        pendingGroupChangesRef.current = others(pendingGroupChangesRef.current);
        onTriggerToast('Sırası değişti', `${said}. Bildirim gönderildi.`);
      })
      .catch(() => {
        setGroupMembers(groupMembers);
        setGroupNames(groupNames);
        onTriggerToast('Sırası değişmedi', 'Değişiklik kaydedilemedi. Bağlantını kontrol edip yeniden dene.');
      });
  };

  /** Teknik ve güvenlik: listeyi baştan yazar. Her yazı bir sıradır, boş yazı boş sıradır. */
  const handleSetSlotPeople = (names: string[]) => {
    const list = names.map((n) => formatTitleCaseTR(nameWithoutNumber(n)));
    while (list.length > 0 && !list[list.length - 1]) list.pop();
    const count = uiContext.canManageGroupsStructure ? Math.min(10, Math.max(numGroups, list.length)) : numGroups;
    if (count > numGroups) handleChangeGroupCount(count);
    setGroupMembers(Array.from({ length: count }, (_, g) => list[g] || ''));
    setGroupNames((prev) =>
      Array.from({ length: count }, (_, g) => {
        const label = (prev[g] || '').trim();
        return !label || isGenericGroupLabel(label) ? label || `${g + 1}. Grup` : list[g] || `${g + 1}. Grup`;
      })
    );
  };

  const handleRemoveMemberFromGroup = (gIdx: number, memberIdx: number) => {
    const currentList = [...(allPersonnelByGroup[gIdx] || [])];
    currentList.splice(memberIdx, 1);
    updateGroupMemberArray(gIdx, currentList);
  };

  const handleRenameMemberInGroup = (gIdx: number, memberIdx: number, rawName: string) => {
    const cleaned = formatTitleCaseTR(nameWithoutNumber(rawName));
    if (!cleaned) return;
    const currentList = [...(allPersonnelByGroup[gIdx] || [])];
    if (memberIdx < 0 || memberIdx >= currentList.length) return;
    currentList[memberIdx] = cleaned;
    updateGroupMemberArray(gIdx, currentList);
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
        isPersonBasedUnit ? 'Sıra silinemedi' : 'Grup silinemedi',
        'Yalnız kendi grubunun listesini düzenleyebilirsin.'
      );
      return;
    }
    const membersInTarget = allPersonnelByGroup[gIdx] || [];
    if (membersInTarget.length > 0) {
      onTriggerToast(
        isPersonBasedUnit ? 'Sıra silinemedi' : 'Grup silinemedi',
        isPersonBasedUnit
          ? `${gIdx + 1}. sırada ${membersInTarget.join(', ')} var. Önce listeden çıkar.`
          : `${groupNames[gIdx] || `${gIdx + 1}. Grup`} içinde ${membersInTarget.length} kişi var. Önce onları başka bir gruba taşı.`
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
        onTriggerToast(isPersonBasedUnit ? 'Sıra silinemedi' : 'Grup silinemedi', validation.reason || 'Bu işlem yapılamaz.');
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
        const gLabel = isPersonBasedUnit ? `${gIdx + 1}. sıra` : groupNames[gIdx] || `${gIdx + 1}. Grup`;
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
  // Düğmeler, sunucunun aynı işi kabul edeceği yöneticide açılır (firestore.rules, canAdminUpdateUnitDoc)
  const hasAny = (keys: AdminPermissionKey[]) => isSuperAdmin || keys.some((key) => uiContext.permissionSet.has(key));
  const canAddUnit = canEditSelectedUnit && hasAny(['institution.create', 'institution.edit']);
  const canEditPeople =
    canEditSelectedUnit &&
    (isCreatingNewDraft || hasAny(['personnel.edit', 'personnel.create', 'personnel.delete', 'group.edit', 'group.create', 'institution.edit']));
  const canEditShifts =
    canEditSelectedUnit &&
    (isCreatingNewDraft || hasAny(['institution.edit', 'shift.edit', 'shift.create', 'settings.edit', 'personnel.edit', 'group.edit']));

  const formatFriendlyError = (err: unknown, fallback: string): string => {
    const raw = err instanceof Error ? err.message : String(err || fallback);
    if (raw.includes('auth/popup-closed-by-user') || raw.includes('auth/cancelled-popup-request')) {
      return 'Google giriş penceresi kapatıldı. Lütfen tekrar giriş yapın.';
    }
    if (raw.includes('auth/popup-blocked')) {
      return 'Tarayıcı açılır pencereyi engelledi. Lütfen açılır pencereye izin verin.';
    }
    if (raw.includes('Missing or insufficient permissions')) {
      return 'Bu işlem için idari büro sorumlusu yetkisi gerekiyor. Süper yöneticiden iste.';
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
      setRestHours(48);
      setDayRestHours(48);
      setNightRestHours(48);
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
          'Kaydedildi',
          isPersonBasedUnit ? 'Personel listesi güncellendi.' : `${groupLabelOf(updatedUnit, gIdx)} listesi güncellendi.`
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
        'Kaydedilemedi',
        'Yalnız sorumlu olduğun birim türünde değişiklik yapabilirsin.'
      );
      return null;
    }
    const lockedCode =
      !isSuperAdmin && uiContext.hierarchyTier === 'INSTITUTION_ADMIN'
        ? sanitizeUnitCode(uiContext.activeUnitCode || myAdminDoc?.unitCode || '')
        : '';
    if (lockedCode && sanitizeUnitCode(unitCode) !== lockedCode) {
      onTriggerToast(
        'Kaydedilemedi',
        `Yalnız ${lockedCode} kodlu kurumda değişiklik yapabilirsin.`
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
          ? currentUser.displayName || 'Süper yönetici'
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
        'Kaydedildi',
        `${publishedDoc.name}: değişiklikler herkeste göründü.`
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

  /** Duyuru ve anketin tek seferde gönderilebileceği birimler */
  const broadcastUnits = institutionUnits.filter(
    (u) => allUnits.some((x) => x.id === u.id) && mayInUnit(u, ['institution.edit', 'shift.edit', 'personnel.edit', 'group.edit', 'group.create', 'settings.edit'])
  );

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

      const everyUnit = announcementScope === 'units' && broadcastUnits.length > 1;
      const targets = everyUnit ? broadcastUnits : [{ id: targetUnitId, name: '' }];
      const failed: string[] = [];
      for (const target of targets) {
        try {
          await addUnitAnnouncementToCloud({
            unitId: target.id,
            title:
              announcementTitle.trim() ||
              (isIndividual ? 'Bireysel Yönetici Duyurusu' : 'Resmi Kurum Duyurusu'),
            content: cleanText,
            attachmentName: announcementAttachmentName,
            attachmentType: announcementAttachmentType,
            attachmentDataUrl: announcementAttachmentDataUrl,
            targetPersonName: isIndividual ? targetPerson : undefined,
          });
        } catch (err) {
          if (targets.length === 1) throw err;
          failed.push(target.name);
        }
      }
      if (failed.length > 0) {
        setAuthError(
          failed.length === targets.length
            ? 'Duyuru yayınlanamadı. Bağlantını denetleyip yeniden dene.'
            : `Duyuru ${failed.join(' ve ')} için yayınlanamadı, öteki birimlere gitti. O birimi seçip yeniden yayınla.`
        );
        if (failed.length === targets.length) return;
      }

      setAnnouncement('');
      setAnnouncementTitle('');
      setAnnouncementTargetPerson('');
      setAnnouncementAttachmentName('');
      setAnnouncementAttachmentType('');
      setAnnouncementAttachmentDataUrl('');
      if (failed.length > 0) return;
      onTriggerToast(
        isIndividual ? 'Duyuru gönderildi' : 'Duyuru yayınlandı',
        isIndividual ? `Yalnız ${targetPerson} görecek.` : 'Bütün personelin bildirim kutusuna düştü.'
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
      onTriggerToast('Duyuru silindi', 'Artık kimse görmüyor.');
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

  const handleAddOfficialRosterRecord = async (): Promise<boolean> => {
    if (!notePersonName.trim()) {
      setAuthError('Lütfen ilgili personeli seçin veya adını yazın.');
      return false;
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
        return false;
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
          return false;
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
        'Çizelgeye işlendi',
        `${notePersonName}, ${noteType === 'İzin / Rapor' ? adminLeaveSubType : noteType}: ${trDateFormatter(noteDate)}${
          addedDays > 1 ? `, ${addedDays} gün` : ''
        }`
      );
      return true;
    } catch (err) {
      setAuthError(formatFriendlyError(err, 'Kayıt eklenemedi.'));
      return false;
    } finally {
      setSavingNote(false);
    }
  };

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
        const gLabel = isPersonBasedUnit ? `${gIdx + 1}. sıra` : groupNames[gIdx] || `${gIdx + 1}. Grup`;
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

  const handleDiscardChanges = () => {
    if (isDraftMode) {
      setIsCreatingNewDraft(false);
      const fallback = activeUnit || allUnits[0];
      if (fallback) {
        setEditingUnitId(fallback.id);
      }
      navigateToSection('units');
      onTriggerToast('Yeni birim iptal edildi', 'Hiçbir şey kaydedilmedi.');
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
    onTriggerToast('Değişiklikler geri alındı', 'Çizelge kayıtlı haliyle duruyor.');
  };

  const handleRequestSwitchUnit = (val: string, after?: () => void) => {
    const performSwitch = () => {
      if (val === '__NEW__') {
        handlePrepareNewUnit();
      } else if (val !== editingUnitId || isCreatingNewDraft) {
        setIsCreatingNewDraft(false);
        setEditingUnitId(val);
        const found = allUnits.find((u) => u.id === val);
        if (found) onSelectActiveUnit(found, found.refGroupIdx);
      }
      after?.();
    };

    if (val === editingUnitId && !isCreatingNewDraft) {
      performSwitch();
      return;
    }

    if (hasUnsavedUnitChanges) {
      setConfirmDialog({
        title: 'Değişiklikleri kaydetmedin',
        description: `${unitName.trim() || 'Birim'} için yaptığın değişiklikler kaybolacak.`,
        confirmLabel: 'Kaydetmeden geç',
        cancelLabel: 'Burada kal',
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
      setAuthError('Birimin adını yaz.');
      navigateToSection('identity');
      return;
    }
    if (!unitCode.trim() || unitCode.trim().length < 2) {
      setAuthError('Kurum kodunu yaz.');
      navigateToSection('identity');
      return;
    }

    if (hasRefChanged && editingUnitDoc) {
      const start = (iso: string, name: string, type: string) =>
        `${trDateFormatter(iso)}, ${name}${is24Hour ? '' : type === 'GUNDUZ' ? ', gündüz' : ', gece'}`;
      setConfirmDialog({
        title: 'Sıralama değişsin mi?',
        description: `${isPersonBasedUnit ? 'Herkesin' : 'Bütün grupların'} geçmiş ve gelecek nöbet günleri yeniden hesaplanacak.`,
        details: [
          `Şimdi: ${start(editingUnitDoc.refDate, dutyNameOf(editingUnitDoc, editingUnitDoc.refGroupIdx), editingUnitDoc.refType)}`,
          `Yeni: ${start(refDate, dutyNameOf({ institutionType: unitType, groupCycleMode, groupNames, groupMembers }, refGroupIdx), refType)}`,
        ],
        confirmLabel: 'Değiştir ve kaydet',
        cancelLabel: 'Vazgeç',
        variant: 'warning',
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

  // Çizelgede geçerli olan tek referans; Bugün sayfasındaki nöbet hesabı bunu kullanır
  const currentRefs = useMemo<RefRecord[]>(
    () => [
      {
        validFrom: '1970-01-01',
        myGroupIdx: Math.max(0, Math.min(numGroups - 1, refGroupIdx)),
        refDate: refDate || toISODate(new Date()),
        refType,
      },
    ],
    [numGroups, refGroupIdx, refDate, refType]
  );

  // Bugün sayfası ve talepler, düzenlenen taslağa değil yayındaki çizelgeye bakar
  const saved = useMemo(() => {
    if (!activeUnit) return { settings: draftPreviewSettings, refs: currentRefs, notes };
    return { ...publishedSchedule(activeUnit, settings), notes };
  }, [activeUnit, settings, notes, draftPreviewSettings, currentRefs]);

  // Kaydedilmemiş değişiklik varken çizelgeye, başka birime ya da personel ekranına geçişi sor
  const isEditingUnsaved = hasUnsavedUnitChanges && (isCreatingNewDraft || Boolean(editingUnitDoc));
  useEffect(() => {
    if (!isEditingUnsaved) return;
    setLeaveGuard((proceed) =>
      setConfirmDialog({
        title: 'Değişiklikleri kaydetmedin',
        description: `${unitName.trim() || 'Birim'} için yaptığın değişiklikler kaybolacak.`,
        confirmLabel: 'Kaydetmeden geç',
        cancelLabel: 'Burada kal',
        variant: 'warning',
        onConfirm: () => {
          setConfirmDialog(null);
          setLeaveGuard(null);
          proceed();
        },
      })
    );
    return () => setLeaveGuard(null);
  }, [isEditingUnsaved, unitName]);

  /** Güvenlikte aynı günlerde iki kişi izinli olamaz; çakışma varsa uyarı metni döner. */
  const securityLeaveConflict = (req: UnitLeaveRequestDoc): string | null => {
    // Başka birimin güvenlik izni Bugün sayfasında onaylanmaz, önce birimi açılır; bu denetim açık birim içindir
    if (req.type !== 'İzin / Rapor' || req.unitId !== activeUnit?.id) return null;
    const conflict = findSecurityConcurrentLeaveConflict(
      expandDateRangeISO(req.startDate, req.endDate || req.startDate),
      req.personName,
      activeUnitCloudNotes.length > 0 ? activeUnitCloudNotes : notes || [],
      { ...settings, groupCycleMode }
    );
    if (!conflict) return null;
    const days = conflict.conflictDates.slice(0, 3).map(trDateFormatter).join(', ');
    return `Güvenlikte aynı gün iki kişi izinli olamaz. ${conflict.conflictPerson} zaten izinli (${days}${
      conflict.conflictDates.length > 3 ? ' ve sonrası' : ''
    }).`;
  };

  /** Hata olursa hata metnini, olmazsa boş yazı döndürür. */
  const approveRequest = async (
    req: UnitLeaveRequestDoc,
    { direct = false, signatureDataUrl }: { direct?: boolean; signatureDataUrl?: string } = {}
  ): Promise<string> => {
    const conflict = securityLeaveConflict(req);
    if (conflict) return conflict;
    const permission = permissionFor(req);
    try {
      const res = await advanceUnitLeaveRequestStageInCloud({
        reqDoc: req,
        signerName,
        signatureDataUrl: signatureDataUrl || undefined,
        forceFinalApprove: direct,
        overrideNextStatus: direct ? undefined : permission.personalNextStatus,
        overrideApprovalKey: direct ? undefined : permission.personalApprovalKey,
        isAdminPortal: true,
        unit: unitOf(req),
        myAdminDoc,
        activeAssignmentId: activeAssignmentIdState,
      });
      onTriggerToast(
        'Onayladın',
        res.nextStatus === 'APPROVED'
          ? `${req.personName} için kayıt çizelgeye işlendi.`
          : `${req.personName} için sıradaki onay: ${stagePlace(res.nextStatus, isPersonBasedInstitutionUnit(unitOf(req))).toLocaleLowerCase('tr-TR')}.`
      );
      return '';
    } catch (err) {
      return formatFriendlyError(err, 'Talep onaylanamadı.');
    }
  };

  const rejectRequest = async (req: UnitLeaveRequestDoc, reason: string): Promise<string> => {
    try {
      await rejectOrDeleteUnitLeaveRequestInCloud(
        req.unitId,
        req.id,
        reason.trim() || undefined,
        req.desc,
        signerName,
        { unit: activeUnit, myAdminDoc, activeAssignmentId: activeAssignmentIdState }
      );
      onTriggerToast('Reddettin', `${req.personName} adlı kişiye bildirim gitti.`);
      return '';
    } catch (err) {
      return formatFriendlyError(err, 'Talep reddedilemedi.');
    }
  };

  const openReportPhoto = async (
    personName: string,
    file: { attachmentName?: string; attachmentType?: string; attachmentDataUrl?: string; attachmentStoragePath?: string }
  ) => {
    try {
      const url = file.attachmentDataUrl || (await resolvePrivateAttachmentDownloadUrl(file.attachmentStoragePath));
      if (!url) throw new Error('missing');
      setLocalPreviewDoc({
        title: `${personName}, rapor fotoğrafı`,
        fileName: file.attachmentName || 'rapor_fotografi.jpg',
        mimeType: file.attachmentType || 'image/jpeg',
        dataUrl: url,
      });
    } catch {
      onTriggerToast('Dosya açılamadı', 'Dosya silinmiş ya da bu dosyayı görme yetkin yok.');
    }
  };

  type RosterRecordGroup = (typeof groupedCloudNotes)[number];

  /** Çizelgedeki kaydı dilekçesi açılabilsin diye onaylı talep biçimine çevirir. */
  const recordToRequest = (grp: RosterRecordGroup): UnitLeaveRequestDoc => {
    const first = grp.items[0];
    const groupOf = (name?: string) => flatPersonnelList.find((p) => isSamePersonNameTR(p.name, name || ''))?.groupIdx;
    return {
      id: `saved_${grp.key}`,
      unitId: first?.unitId || editingUnitDoc?.id || activeUnit?.id || '',
      personName: grp.personName,
      groupIdx: typeof first?.groupIdx === 'number' ? first.groupIdx : groupOf(grp.personName) ?? 0,
      type: grp.type as RosterRecordType,
      startDate: grp.startDate,
      endDate: grp.endDate,
      swapWithPerson: grp.swapWithPerson || '',
      swapTargetDate: grp.swapTargetDate || '',
      swapShiftType: grp.swapShiftType || 'GUNDUZ',
      partnerGroupIdx: grp.swapWithPerson ? groupOf(grp.swapWithPerson) : undefined,
      desc: grp.desc || '',
      status: 'APPROVED',
      createdAt: first?.createdAt,
      attachmentName: first?.attachmentName,
      attachmentType: first?.attachmentType,
      attachmentDataUrl: first?.attachmentDataUrl,
      attachmentStoragePath: first?.attachmentStoragePath,
    };
  };

  /**
   * Talepleri ve çizelgeye işlenmiş kayıtları siler. Onaylı talebin çizelgedeki karşılığı
   * kendiliğinden silinmez; yönetici pencerede ayrıca seçer.
   */
  const confirmDelete = (entries: Array<{ req?: UnitLeaveRequestDoc; record?: RosterRecordGroup; keepPhoto?: boolean }>, onDone?: () => void) => {
    if (!activeUnit || entries.length === 0) return;
    const unitId = activeUnit.id;
    const requests = entries.filter((e) => e.req);
    const recordsOnly = entries.filter((e) => !e.req && e.record);
    const linked = requests.filter((e) => e.record).length;
    const one = entries.length === 1;
    const line = (e: (typeof entries)[number]) => {
      const x = e.req || e.record!;
      return `${x.personName}, ${recordWord(x).toLocaleLowerCase('tr-TR')}, ${dayRange(x.startDate, x.endDate)}`;
    };
    const shown = entries.slice(0, 5).map(line);
    setConfirmDialog({
      title: one ? (requests.length ? 'Talep silinsin mi?' : 'Kayıt çizelgeden silinsin mi?') : `${entries.length} kayıt silinsin mi?`,
      description: [
        requests.length > 0 &&
          (requests.length === 1
            ? 'Talep ve dilekçesi kalıcı olarak silinir, personelin listesinden de kalkar.'
            : 'Talepler ve dilekçeleri kalıcı olarak silinir, personelin listesinden de kalkar.'),
        requests.some((e) => isLeaveRequestPendingStatus(e.req!.status)) && 'Bekleyen talep için personele ret bildirimi gitmez.',
        recordsOnly.length > 0 &&
          (requests.length > 0 ? `${recordsOnly.length} tanesi çizelgeye elle girilmiş, çizelgeden de silinir.` : 'O günler çizelgede normal nöbet düzenine döner.'),
        'Geri alınamaz.',
      ]
        .filter(Boolean)
        .join(' '),
      details: entries.length > 5 ? [...shown, `ve ${entries.length - 5} kayıt daha`] : shown,
      checkLabel: linked ? (one ? 'Çizelgedeki kaydı da sil' : `${linked} talebin çizelgedeki kaydını da sil`) : undefined,
      checkHint: linked ? 'Seçmezsen çizelge olduğu gibi kalır.' : undefined,
      confirmLabel: one ? 'Sil' : `${entries.length} kaydı sil`,
      variant: 'danger',
      onConfirm: async (_input, withRecords) => {
        setConfirmBusy(true);
        let deleted = 0;
        let firstError: unknown = null;
        for (const e of entries) {
          try {
            if (e.record && (!e.req || withRecords)) {
              await Promise.all(e.record.items.map((n) => deleteUnitRosterNoteFromCloud(unitId, n.id, e.keepPhoto)));
            }
            if (e.req) {
              await deleteLeaveRequestInCloud(e.req.unitId, e.req.id, {
                unit: activeUnit,
                myAdminDoc,
                activeAssignmentId: activeAssignmentIdState,
                // Rapor fotoğrafı iki kayıtta ortaktır; çizelgedeki kalıyorsa silinmez.
                keepAttachment: Boolean(e.record) && !withRecords,
              });
            }
            deleted += 1;
          } catch (err) {
            firstError ??= err;
          }
        }
        setConfirmBusy(false);
        setConfirmDialog(null);
        if (deleted > 0) {
          onTriggerToast(one ? 'Silindi' : `${deleted} kayıt silindi`, one ? line(entries[0]) : 'Kalıcı olarak silindi.');
          onDone?.();
        }
        if (firstError) {
          const reason = formatFriendlyError(firstError, 'Kayıt silinemedi.');
          setAuthError(one ? reason : `${entries.length - deleted} kayıt silinemedi: ${reason}`);
        }
      },
    });
  };

  const handleResync = onResyncFromServer
    ? async () => {
        setResyncingServer(true);
        try {
          await onResyncFromServer();
        } finally {
          setResyncingServer(false);
        }
      }
    : undefined;

  const openRoster = () => requestLeave(onOpenRosterTable);

  /** Teknik ekibin Aralık 2026 listesini ve sıralamasını doldurur; kaydedene kadar yalnız taslaktır. */
  const loadTechnicalDefaults = () => {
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
    setGroupNames(['1. Grup', '2. Grup', '3. Grup', '4. Grup', '5. Grup']);
    setGroupMembers([...KUTAHYA_TECHNICAL_DEFAULT_STAFF]);
    setRefDate(KUTAHYA_TECHNICAL_DEFAULT_REF.refDate);
    setRefGroupIdx(KUTAHYA_TECHNICAL_DEFAULT_REF.refGroupIdx);
    setRefType(KUTAHYA_TECHNICAL_DEFAULT_REF.refType);
    onTriggerToast('Teknik listesi yüklendi', 'Aşağıdaki sıralamayı kontrol et, sonra Kaydet’e bas.');
  };

  return {
    // dışarıdan gelenler
    settings,
    refHistory,
    notes,
    allUnits,
    activeUnit,
    activeUnitCloudNotes,
    activeUnitLeaveRequests,
    activeUnitAnnouncements,
    isLight,
    appUpdate,
    onSelectActiveUnit,
    onUpdateSettings,
    onSaveNotes,
    onResetAll,
    onTriggerToast,
    onOpenPersonnelPanelPicker,
    onInspectPersonnelPanel,
    canPreviewAdminPanels,
    onSwitchToPersonnelMode,
    onOpenFirstLaunchScreen,
    onClose,
    // hesap ve yetki
    currentUser,
    isAuthorizedAdmin,
    isSuperAdmin,
    isPreviewingAdmin,
    isReadOnlyPreviewMode,
    isTestAdmin,
    myAdminDoc,
    signerName,
    adminName: isPreviewingAdmin ? previewAdminOverride!.displayName : currentUser?.displayName || 'Yönetici',
    effectiveAdminEmail,
    effectiveAdminUid,
    effectiveActiveAssignmentId,
    uiContext,
    access,
    canManageAdmins,
    canEditSelectedUnit,
    canAddUnit,
    canEditPeople,
    canEditShifts,
    mayInUnit,
    allAuthorizedAdmins,
    handleAssignmentSwitch,
    // pencere ve mesajlar
    authError,
    setAuthError,
    confirmDialog,
    setConfirmDialog,
    confirmBusy,
    setConfirmBusy,
    localPreviewDoc,
    setLocalPreviewDoc,
    openDocumentPreview,
    formatFriendlyError,
    // sayfalar
    page,
    navigateToSection,
    unitEditing,
    setUnitEditing,
    staffTab,
    setStaffTab,
    approvalsTab,
    setApprovalsTab,
    recordFormOpen,
    setRecordFormOpen,
    selectedRequestId,
    setSelectedRequestId,
    openRoster,
    // talepler ve kayıtlar
    pendingLeaveRequests,
    otherUnitRequests,
    finishedRequests,
    permissionFor,
    canDeleteRequest,
    deletableRequests,
    pastDeletableRequests,
    confirmDelete,
    approveRequest,
    rejectRequest,
    openReportPhoto,
    recordToRequest,
    groupedCloudNotes,
    filteredCloudNotes,
    recordSearchQuery,
    setRecordSearchQuery,
    recordTypeFilter,
    setRecordTypeFilter,
    // personel adına kayıt
    noteType,
    setNoteType,
    adminLeaveSubType,
    setAdminLeaveSubType,
    noteDate,
    setNoteDate,
    noteEndDate,
    setNoteEndDate,
    noteGroupIdx,
    setNoteGroupIdx,
    notePersonName,
    setNotePersonName,
    noteSwapWithPerson,
    setNoteSwapWithPerson,
    noteSwapTargetDate,
    setNoteSwapTargetDate,
    noteSwapShiftType,
    setNoteSwapShiftType,
    noteDesc,
    setNoteDesc,
    adminReportPhoto,
    setAdminReportPhoto,
    savingNote,
    handleAddOfficialRosterRecord,
    // birim
    editingUnitId,
    editingUnitDoc,
    isDraftMode,
    isCreatingNewDraft,
    isEditingUnsaved,
    hasUnsavedUnitChanges,
    unitName,
    setUnitName,
    unitType,
    unitCity,
    setUnitCity,
    unitCode,
    setUnitCode,
    savingUnit,
    handlePrepareNewUnit,
    handleRequestSwitchUnit,
    handleRequestPublishUnit,
    handleDiscardChanges,
    handleAutoSuggestIdentity,
    identityCategoryTab,
    setIdentityCategoryTab,
    acilCategoryMetas,
    destekCategoryMetas,
    customCategoriesInUse,
    canUseCustomCategories,
    customCategoryDraft,
    setCustomCategoryDraft,
    handleApplyCustomCategory,
    selectedCategoryMeta,
    applySelectedCategory,
    allCategoryMetas,
    filterType,
    setFilterType,
    searchQuery,
    setSearchQuery,
    filteredUnits,
    resyncingServer,
    handleResync,
    // vardiya düzeni
    isSecurityUnit,
    isPersonBasedUnit,
    numGroups,
    handleChangeGroupCount,
    is24Hour,
    setIs24Hour,
    dayStart,
    setDayStart,
    dayEnd,
    setDayEnd,
    nightStart,
    setNightStart,
    nightEnd,
    setNightEnd,
    shift24Start,
    setShift24Start,
    restHours,
    setRestHours,
    dayRestHours,
    setDayRestHours,
    nightRestHours,
    setNightRestHours,
    shiftTransition,
    setShiftTransition,
    groupCycleMode,
    setGroupCycleMode,
    effectiveDraftCycleMode,
    shiftDurationInfo,
    refDate,
    setRefDate,
    refGroupIdx,
    setRefGroupIdx,
    refType,
    setRefType,
    hasRefChanged,
    refImpactComparison,
    sevenDayPreview,
    loadTechnicalDefaults,
    draftPreviewSettings,
    currentRefs,
    saved,
    institutionUnits,
    unitNotes,
    // kişiler ve gruplar
    groupNames,
    setGroupNames,
    groupMembers,
    setGroupMembers,
    allPersonnelByGroup,
    flatPersonnelList,
    totalPersonnelCount,
    emptyGroupsCount,
    monthlyPersonnelHoursMap,
    handleQuickAddMembersToGroup,
    updateGroupMemberArray,
    handleMoveMemberOrder,
    handleOpenAssignGroupSupervisor,
    handleTransferMemberGroup,
    handleSwapSlotPeople,
    handleSetSlotPeople,
    handleRemoveMemberFromGroup,
    handleRenameMemberInGroup,
    handleSwapGroupPair,
    handleMoveGroupOrder,
    handleRemoveSpecificGroup,
    findLinkedGroupSupervisorAdmin,
    gsAssignModal,
    setGsAssignModal,
    handleConfirmAssignGroupSupervisor,
    unitSupervisorName,
    unitSupervisorModal,
    setUnitSupervisorModal,
    clearingUnitSupervisor,
    handleOpenUnitSupervisorModal,
    handleConfirmUnitSupervisor,
    handleClearUnitSupervisor,
    // duyurular
    announcement,
    setAnnouncement,
    announcementTitle,
    setAnnouncementTitle,
    announcementScope,
    broadcastUnits,
    setAnnouncementScope,
    announcementTargetPerson,
    setAnnouncementTargetPerson,
    announcementAttachmentName,
    setAnnouncementAttachmentName,
    announcementAttachmentType,
    setAnnouncementAttachmentType,
    announcementAttachmentDataUrl,
    setAnnouncementAttachmentDataUrl,
    publishingAnnouncement,
    handleSelectAnnouncementFile,
    handlePublishAnnouncementToCloud,
    handleDeleteAnnouncementFromCloud,
    handleOpenOrDownloadAttachment,
  };
};

export type AdminConsole = ReturnType<typeof useAdminConsole>;

/** Çizelge dışındaki yönetici sayfaları; menü AdminWorkspaceShell'dedir. */
export const BureauAdminModal: React.FC<BureauAdminModalProps> = (props) => {
  const c = useAdminConsole(props);
  const { isLight, page } = c;
  const scroller = React.useRef<HTMLDivElement>(null);
  useEffect(() => {
    scroller.current?.scrollTo({ top: 0 });
  }, [page]);

  if (!c.currentUser || !c.isAuthorizedAdmin) {
    return (
      <div className={`${yaScope(isLight)} flex-1 min-h-0 overflow-y-auto bg-ya-bg text-ya-ink px-4 py-8`}>
        <div className="w-full max-w-md mx-auto flex flex-col gap-4">
          {c.authError && (
            <Notice tone="error" onClose={() => c.setAuthError('')}>
              {c.authError}
            </Notice>
          )}
          {!c.currentUser ? (
            <>
              <VardiyaGoogleAuthCard isLight={isLight} onError={(msg) => c.setAuthError(msg)} />
              {c.onOpenFirstLaunchScreen && <Btn onClick={c.onOpenFirstLaunchScreen}>Giriş ekranına dön</Btn>}
            </>
          ) : (
            <>
              <h1 className="text-[22px] font-bold leading-tight">Yönetici yetkisi bulunamadı</h1>
              <p className="text-[15px] leading-relaxed">
                {c.currentUser.email} hesabının yönetici yetkisi yok. Süper yöneticinden bu e-postayı eklemesini iste.
              </p>
              {c.onSwitchToPersonnelMode && (
                <Btn kind="solid" onClick={c.onSwitchToPersonnelMode}>
                  Personel ekranına geç
                </Btn>
              )}
              <Btn onClick={() => void signOutBureau()}>Oturumu kapat</Btn>
            </>
          )}
        </div>
      </div>
    );
  }

  const View = page === 'overview' ? TodayView : page === 'operations' ? ApprovalsView : page === 'staff' ? PeopleView : ManageView;
  return (
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden bg-ya-bg text-ya-ink">
      <div ref={scroller} className="flex-1 min-h-0 overflow-y-auto">
        <div className="w-full max-w-[1720px] mx-auto px-4 pt-[18px] pb-8 lg:px-7 lg:pt-6 flex flex-col gap-3.5 lg:gap-5">
          {c.authError && (
            <Notice tone="error" onClose={() => c.setAuthError('')}>
              {c.authError}
            </Notice>
          )}
          <View c={c} />
        </div>
      </div>
      <SaveBar c={c} className="shrink-0 border-t border-ya-line bg-ya-card px-4 lg:px-7 py-3" />

      <GroupSupervisorSheet c={c} />
      <UnitSupervisorSheet c={c} />
      {c.localPreviewDoc && <DocumentViewerModal documentItem={c.localPreviewDoc} isLight={isLight} onClose={() => c.setLocalPreviewDoc(null)} />}
      <AdminConfirmDialog dialog={c.confirmDialog} isLight={isLight} busy={c.confirmBusy} onClose={() => c.setConfirmDialog(null)} />
    </div>
  );
};
