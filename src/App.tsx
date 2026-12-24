import { activeAdminSession, type AdminSession } from './utils/adminSession';
import { DirectorNotices } from './components/DirectorNotices';
import { bureauNoticeGroups } from './utils/directApproval';
import { PersonnelLeaveContext, type LeaveConfirmation } from './hooks/useLeaveSubmission';
import { DelegationBar } from './components/DelegationBar';
import { DelegationNotices } from './components/DelegationHistory';
import { setPreviewReadOnly } from './services/institutionUnitService';
import { activeAdminView, isRootSuperAdminEmail, normalizeAuthorizedAdminDoc } from './utils/adminPermissions';
import { getAdminRoleMeta } from './utils/approvalWorkflow';
import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import { auth, signOutBureau } from './firebase';
import {
  AppRoleMode,
  AppSettings,
  AuthorizedAdminDoc,
  InstitutionUnitDoc,
  NoteItem,
  RefRecord,
  UnitAnnouncementDoc,
  UnitLeaveRequestDoc,
  UnitRosterNoteDoc,
  UserCloudProfileDoc,
  UserProfile,
} from './types';
import {
  loadStoredSettings,
  saveStoredSettings,
  loadStoredRefHistory,
  saveStoredRefHistory,
  loadStoredNotes,
  saveStoredNotes,
  loadStoredNotesForWorker,
  saveStoredNotesForWorker,
  loadStoredConfigured,
  saveStoredConfigured,
  loadStoredProfiles,
  saveStoredProfiles,
  loadActiveProfileId,
  saveActiveProfileId,
  loadLastSyncTimestamp,
  saveLastSyncTimestamp,
  findMatchingGroupByName,
  resetAllStorage,
  DEFAULT_SETTINGS,
  DEFAULT_REFS,
} from './storage';
import {
  toISODate,
  querySingleDayForGroup,
  addMinutes,
  formatTimeHHMM,
  isSamePersonNameTR,
  verifyGoogleAccountMatchesPerson,
} from './shiftEngine';
import { HomeTab } from './components/HomeTab';
import { CalendarTab } from './components/CalendarTab';
import { PrivacyPromptHost } from './components/privacy/PrivacyPromptHost';
import { SettingsTab, SettingsSubPage } from './components/SettingsTab';
import { QuickNoteModal } from './components/QuickNoteModal';
import { DeveloperInfoModal } from './components/DeveloperInfoModal';
import { BuiltInTestModal } from './components/BuiltInTestModal';
import { ProfileManagerModal } from './components/ProfileManagerModal';
import { ShiftRosterTableModal } from './components/ShiftRosterTableModal';
import { AdminSection, BureauAdminModal } from './components/BureauAdminModal';
import {
  AdminWorkspaceShell,
  AdminWorkspaceView,
  mapAdminSectionToWorkspaceView,
} from './components/AdminWorkspaceShell';
import { DocumentViewerModal, PreviewDocumentItem } from './components/DocumentViewerModal';
import { NativeApkFileSheet } from './components/NativeApkFileSheet';
import { FirstLaunchAuthScreen } from './components/FirstLaunchAuthScreen';
import { ensureAccessRequest, fetchMyApprovedProfile, isPermissionDenied, linkOwnAccount, useAccessRequests, watchAccessPolicy } from './services/accessApproval';
import { watchSuperGrant } from './services/superAdmins';
import {
  ToastNotification,
  ToastMessage,
  SwipeableTimedTopPill,
} from './components/ToastNotification';
import { OfflineIndicator } from './components/OfflineIndicator';
import { MainAppSkeleton } from './components/AppSkeletonScreen';
import { BOOT_THEME_KEY } from './boot/bootScreen';
import { AppUpdateBanner } from './components/AppUpdateBanner';
import { useAppUpdate } from './hooks/useAppUpdate';
import { getThemePreset, normalizeThemeId, resolveEffectiveThemeId } from './themes';
import { isDesktopAdminOnlyMode, syncSystemChrome } from './services/platform/platformService';
import {
  clearAllNativeAlarms,
  syncEveningReminderNotifications,
  syncNativeLocalNotificationsForShifts,
  triggerShiftAlarmFeedback,
} from './services/notifications/shiftAlarmService';
import {
  EVENING_REMINDER_CHANGED_EVENT,
  getEveningReminderPrefs,
} from './utils/eveningReminder';
import { useAndroidBackButton, useOnlineStatus } from './hooks/useAppLifecycle';
import { refreshCalendarFeedIfNeeded } from './services/calendar/calendarFeedService';
import { SwapBoardSheet } from './components/SwapBoardSheet';
import { syncHomeWidget } from './services/widget/homeWidgetService';
import { useSwipeTabs } from './hooks/useSwipeTabs';
import { usePersonalInbox } from './hooks/usePersonalInbox';
import { AndroidChromeAuthBridgeOverlay } from './components/roster/AndroidChromeAuthBridgeOverlay';
import { PersonalInboxAnnouncementsModal } from './components/roster/PersonalInboxAnnouncementsModal';
import {
  correctPendingLeaveGroup,
  pendingLeaveDestination,
  applyUnitDocToLocalState,
  canAccessAdminPortal,
  canAdminManageUnit,
  convertCloudNotesToLocalNotes,
  deleteUnitRosterNoteFromCloud,
  fetchAllUnitsFromServer,
  findMemberInUnit,
  findPersonnelUnitMatch,
  getActiveAdminAssignmentId,
  getInstitutionMeta,
  isGroupSupervisorOnlyAdmin,
  isKutahyaSecurityGuardName,
  isLeakedSecurityRosterOnNonSecurityUnit,
  isTestAdminRole,
  isUserSuperAdmin,
  pickTestAdminPersonnelFallback,
  resolveSlotPersonnelList,
  saveUserCloudProfileToCloud,
  setActiveAdminAssignmentId,
  subscribeToActiveUnit,
  subscribeToAllUnits,
  setUnitCityScope,
  subscribeToMyAdminDoc,
  subscribeToUserCloudProfile,
  syncUnitSettingsToCloud,
} from './services/institutionUnitService';
import {
  AlertCircle,
  ArrowLeft,
  Bell,
  Building2,
  CheckCircle2,
  Crown,
  Eye,
  Megaphone,
  Settings,
  ShieldCheck,
  Siren,
  Users,
  X,
} from 'lucide-react';
import { RequestApprovalDrawerModal } from './components/RequestApprovalDrawerModal';
import {
  AdminPanelPreviewTarget,
  PersonnelInspectionTarget,
  PersonnelPanelPickerModal,
} from './components/PersonnelPanelPickerModal';
import { isLeaveRequestPendingStatus } from './utils/approvalWorkflow';

const IMPERSONATED_PERSONNEL_STORAGE_KEY = 'VARDIYA_112_IMPERSONATED_PERSONNEL';

interface ImpersonatedPersonnelSession {
  unitId: string;
  unitName: string;
  groupIdx: number;
  personName: string;
}

const loadStoredImpersonatedPersonnel = (): ImpersonatedPersonnelSession | null => {
  try {
    const raw = sessionStorage.getItem(IMPERSONATED_PERSONNEL_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ImpersonatedPersonnelSession> | null;
    if (
      parsed &&
      typeof parsed.unitId === 'string' &&
      parsed.unitId &&
      typeof parsed.personName === 'string' &&
      parsed.personName.trim() &&
      typeof parsed.groupIdx === 'number'
    ) {
      return {
        unitId: parsed.unitId,
        unitName: typeof parsed.unitName === 'string' ? parsed.unitName : '',
        groupIdx: parsed.groupIdx,
        personName: parsed.personName.trim(),
      };
    }
    return null;
  } catch {
    return null;
  }
};

export const App: React.FC = () => {
  // Read localStorage once on initial boot (instead of parsing JSON redundantly across 6 hooks)
  const initialBootRef = React.useRef<{
    configured: boolean;
    settings: AppSettings;
    refHistory: RefRecord[];
    notes: NoteItem[];
    profiles: UserProfile[];
    activeProfileId: string;
  } | null>(null);
  if (!initialBootRef.current) {
    const bootSettings = loadStoredSettings();
    const bootRefs = loadStoredRefHistory();
    const bootNotes = loadStoredNotes();
    const bootProfiles = loadStoredProfiles(bootSettings, bootRefs, bootNotes);
    initialBootRef.current = {
      configured: loadStoredConfigured(),
      settings: bootSettings,
      refHistory: bootRefs,
      notes: bootNotes,
      profiles: bootProfiles,
      activeProfileId: loadActiveProfileId(bootProfiles),
    };
  }
  const boot = initialBootRef.current;

  const appUpdate = useAppUpdate();

  const [configured, setConfigured] = useState<boolean>(boot.configured);
  const [settings, setSettings] = useState<AppSettings>(boot.settings);
  const [refHistory, setRefHistory] = useState<RefRecord[]>(boot.refHistory);
  const [notes, setNotes] = useState<NoteItem[]>(boot.notes);

  const [profiles, setProfiles] = useState<UserProfile[]>(boot.profiles);
  const [activeProfileId, setActiveProfileId] = useState<string>(boot.activeProfileId);
  const [showProfileModal, setShowProfileModal] = useState<boolean>(false);

  // Minimal 2-Tab Navigation: 'home' | 'calendar' (initializes from user's preferred defaultStartTab)
  const [activeTab, setActiveTab] = useState<'home' | 'calendar'>(() =>
    boot.settings.defaultStartTab === 'calendar' ? 'calendar' : 'home'
  );
  const dockLongPressTimerRef = React.useRef<number | null>(null);
  const [showSettingsModal, setShowSettingsModal] = useState<boolean>(false);

  // Live Duty Clock & Manual Date/Time
  const [isLiveDutyMode, setIsLiveDutyMode] = useState<boolean>(true);
  const [dutyQueryDate, setDutyQueryDate] = useState<string>(() => toISODate(new Date()));
  const [dutyQueryTime, setDutyQueryTime] = useState<string>(() => {
    const now = new Date();
    return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  });
  const [singleQueryDate, setSingleQueryDate] = useState<string>(() => toISODate(new Date()));

  // Calendar Navigation (Defaults to -2 All Groups if logged in as Admin / İdari Büro)
  const now = new Date();
  const [calendarYear, setCalendarYear] = useState<number>(now.getFullYear());
  const [calendarMonth, setCalendarMonth] = useState<number>(now.getMonth() + 1);
  const [calendarGroupIdx, setCalendarGroupIdx] = useState<number>(() =>
    boot.settings.appRoleMode === 'admin' ? -2 : -1
  );

  // First-Launch Full-Screen Login & Role Selection Gate (strict fail-closed until explicitly completed)
  const [showFirstLaunchAuth, setShowFirstLaunchAuth] = useState<boolean>(() => {
    const bootRole: AppRoleMode = boot.settings.appRoleMode === 'admin' ? 'admin' : 'personnel';
    return (
      !boot.settings.onboardingCompleted ||
      !boot.settings.verifiedAuthRole ||
      boot.settings.verifiedAuthRole !== bootRole
    );
  });

  // Modals
  const [showDevModal, setShowDevModal] = useState<boolean>(false);
  const [showTestModal, setShowTestModal] = useState<boolean>(false);
  const [showRosterTable, setShowRosterTable] = useState<boolean>(false);
  const [hasMountedRoster, setHasMountedRoster] = useState<boolean>(false);
  const [showBureauModal, setShowBureauModal] = useState<boolean>(false);
  const [bureauInitialSection, setBureauInitialSection] = useState<AdminSection>('overview');
  const [adminWorkspaceView, setAdminWorkspaceView] = useState<AdminWorkspaceView>('roster');
  const [adminRosterUnitSelected, setAdminRosterUnitSelected] = useState<boolean>(false);
  const [showDesktopLivePanel, setShowDesktopLivePanel] = useState<boolean>(false);
  const [newUnitRequestNonce, setNewUnitRequestNonce] = useState<number>(0);
  const [isAdminWideViewport, setIsAdminWideViewport] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 768 : true
  );
  const settingsBackRef = React.useRef<(() => boolean) | null>(null);
  const [settingsInitialPage, setSettingsInitialPage] = useState<SettingsSubPage>('main');
  const openDelegatedRequest = React.useRef<((request: UnitLeaveRequestDoc) => boolean) | null>(null);
  const [showAnnouncementModal, setShowAnnouncementModal] = useState<boolean>(false);
  const [previewDocument, setPreviewDocument] = useState<PreviewDocumentItem | null>(null);
  const [selectedCalendarDateForNote, setSelectedCalendarDateForNote] = useState<string | null>(null);
  // Nöbet takas panosu ve panodan açılan doldurulmuş değişim formu
  const [showSwapBoard, setShowSwapBoard] = useState(false);
  const [swapFormPrefill, setSwapFormPrefill] = useState<{
    withPerson: string;
    shiftType: 'GUNDUZ' | 'AKSAM';
  } | null>(null);
  const [sunClockNow, setSunClockNow] = useState<Date>(() => new Date());

  // Multi-Institution Cloud Server State (Firestore) & Role State (Yönetici / Admin / Çalışan)
  const isOnline = useOnlineStatus();
  const [lastSyncAt, setLastSyncAt] = useState<number | null>(() => loadLastSyncTimestamp());
  const markShiftDataSynced = useCallback(() => {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
    setLastSyncAt(saveLastSyncTimestamp(Date.now()));
  }, []);
  const [allUnits, setAllUnits] = useState<InstitutionUnitDoc[]>([]);
  const [unitsLoaded, setUnitsLoaded] = useState<boolean>(false);
  // Sunucuya ulaşılamadan gelen boş liste "kurum yok" demek değildir.
  const [unitsUnreachable, setUnitsUnreachable] = useState(false);
  // Çizelge yalnız onaylı hesaplara açık ve bu hesap henüz onaylı değil
  const [accessDenied, setAccessDenied] = useState(false);
  const [unitsRetry, setUnitsRetry] = useState(0);
  const [activeUnit, setActiveUnit] = useState<InstitutionUnitDoc | null>(null);
  const [activeUnitCloudNotes, setActiveUnitCloudNotes] = useState<UnitRosterNoteDoc[]>([]);
  const [leaveReadError, setLeaveReadError] = useState('');
  const [correctingLeave, setCorrectingLeave] = useState(false);
  const [leaveRetry, setLeaveRetry] = useState(0);
  const [activeUnitLeaveRequests, setActiveUnitLeaveRequests] = useState<UnitLeaveRequestDoc[]>([]);
  const [activeUnitAnnouncements, setActiveUnitAnnouncements] = useState<UnitAnnouncementDoc[]>([]);
  const [announcementsLoadedUnitId, setAnnouncementsLoadedUnitId] = useState<string | null>(null);
  const [currentUser, setCurrentUser] = useState<User | null>(() => auth.currentUser);
  const [authResolved, setAuthResolved] = useState<boolean>(() => Boolean(auth.currentUser));
  // Never restore a role from browser storage or carry it across account changes.
  const [adminSnapshot, setAdminSnapshot] = useState<{
    uid: string;
    email: string;
    doc: AuthorizedAdminDoc | null;
  } | null>(null);
  const currentAdminSnapshot = adminSnapshot &&
    adminSnapshot.uid === currentUser?.uid && adminSnapshot.email === currentUser?.email
      ? adminSnapshot : null;

  const adminDocResolved = !currentUser?.email || currentAdminSnapshot !== null;
  const [cloudUserProfile, setCloudUserProfile] = useState<UserCloudProfileDoc | null>(null);
  // Hangi hesabın profili okundu? Hesap değişince eski sonuç yenisi için geçerli sayılmaz.
  const [resolvedProfileUid, setResolvedProfileUid] = useState<string | null>(null);
  const cloudUserProfileResolved = !currentUser?.uid || resolvedProfileUid === currentUser.uid;
  // Süre dolması profilin olmadığı anlamına gelmez; yalnız sunucunun yanıtı kesindir.
  const [confirmedProfileUid, setConfirmedProfileUid] = useState<string | null>(null);
  const cloudUserProfileConfirmed = !currentUser?.uid || confirmedProfileUid === currentUser.uid;
  // Kişi metni henüz onaylamadıysa profili yönetici onayı açmıştır; oradaki tema kişinin seçimi değildir.
  const ownSavedTheme = cloudUserProfile?.kvkkAccepted ? cloudUserProfile.theme : undefined;
  const [impersonatedPersonnel, setImpersonatedPersonnel] =
    useState<ImpersonatedPersonnelSession | null>(() => loadStoredImpersonatedPersonnel());
  const [previewAdminSession, setPreviewAdminSession] = useState<AdminPanelPreviewTarget | null>(
    null
  );
  const [showPersonnelPickerModal, setShowPersonnelPickerModal] = useState<boolean>(false);
  const [panelPickerInitialTab, setPanelPickerInitialTab] = useState<
    'admin' | 'personnel' | undefined
  >(undefined);

  // Refs to prevent echo loops & stale closures during real-time Firestore sync
  const settingsRef = React.useRef<AppSettings>(settings);
  const activeUnitRef = React.useRef<InstitutionUnitDoc | null>(activeUnit);
  const configuredRef = React.useRef<boolean>(configured);
  const applyingCloudUnitRef = React.useRef<boolean>(false);
  const unitSettingsSyncTimerRef = React.useRef<number | null>(null);
  const impersonatedPersonnelRef = React.useRef<ImpersonatedPersonnelSession | null>(
    impersonatedPersonnel
  );

  const clearImpersonatedPersonnel = useCallback(() => {
    impersonatedPersonnelRef.current = null;
    setImpersonatedPersonnel(null);
    try {
      sessionStorage.removeItem(IMPERSONATED_PERSONNEL_STORAGE_KEY);
    } catch {
      // ignore storage errors
    }
  }, []);

  useEffect(() => {
    settingsRef.current = settings;
  }, [settings]);

  useEffect(() => {
    const handleResize = () => {
      setIsAdminWideViewport(window.innerWidth >= 768);
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useEffect(() => {
    activeUnitRef.current = activeUnit;
  }, [activeUnit]);

  useEffect(() => {
    configuredRef.current = configured;
  }, [configured]);

  useEffect(() => {
    return () => {
      if (unitSettingsSyncTimerRef.current !== null) {
        window.clearTimeout(unitSettingsSyncTimerRef.current);
      }
    };
  }, []);

  const [isAndroidAuthBridge, setIsAndroidAuthBridge] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return new URLSearchParams(window.location.search).get('android_auth') === '1';
  });

  useEffect(() => {
    let settled = false;
    const safetyTimer = window.setTimeout(() => {
      if (!settled) {
        setAuthResolved(true);
      }
    }, 2200);
    try {
      localStorage.removeItem('VARDIYA_112_CACHED_ADMIN_DOC');
    } catch {
      // Storage can be disabled. This key is never read.
    }
    const unsub = onAuthStateChanged(auth, (u) => {
      settled = true;
      window.clearTimeout(safetyTimer);
      setCurrentUser(u);
      setAuthResolved(true);
      if (!u) {
        impersonatedPersonnelRef.current = null;
        setImpersonatedPersonnel(null);
        setPreviewAdminSession(null);
        setShowPersonnelPickerModal(false);
        try {
          sessionStorage.removeItem(IMPERSONATED_PERSONNEL_STORAGE_KEY);
        } catch {
          // ignore
        }
      }
    });
    return () => {
      window.clearTimeout(safetyTimer);
      unsub();
    };
  }, []);

  const [superGranted, setSuperGranted] = useState(false);
  useEffect(() => {
    setAdminSnapshot(null);
    if (!currentUser?.email) return;
    const { uid, email } = currentUser;
    let active = true;
    let adminDoc: AuthorizedAdminDoc | null | undefined;
    let granted: boolean | undefined;
    // Bağlantı yavaşsa elde olan kayıtla devam edilir.
    const timer = window.setTimeout(() => {
      if (active) setAdminSnapshot({ uid, email, doc: adminDoc ?? null });
    }, 2200);
    // Yönetici kaydı ile süper yönetici kaydı birlikte sonuçlanır; yetki yarım bilgiyle hesaplanmaz.
    const settle = () => {
      if (!active || adminDoc === undefined || granted === undefined) return;
      window.clearTimeout(timer);
      setSuperGranted(granted);
      setAdminSnapshot({ uid, email, doc: adminDoc });
    };
    const stopGrant = watchSuperGrant(currentUser, (value) => {
      granted = value;
      settle();
    });
    const unsub = subscribeToMyAdminDoc(email, (doc) => {
      adminDoc = doc;
      settle();
    });
    return () => {
      active = false;
      window.clearTimeout(timer);
      stopGrant();
      setSuperGranted(false);
      unsub();
    };
  }, [currentUser?.uid, currentUser?.email]);

  useEffect(() => {
    const uid = currentUser?.uid;
    setResolvedProfileUid(null);
    setConfirmedProfileUid(null);
    if (!uid) {
      setCloudUserProfile(null);
      return;
    }
    const safetyTimer = window.setTimeout(() => setResolvedProfileUid(uid), 2500);
    const unsub = subscribeToUserCloudProfile(uid, (prof, confirmed) => {
      window.clearTimeout(safetyTimer);
      setCloudUserProfile(prof);
      setResolvedProfileUid(uid);
      if (confirmed) setConfirmedProfileUid(uid);
    });
    return () => {
      window.clearTimeout(safetyTimer);
      unsub();
    };
  }, [currentUser?.uid]);

  const [activeAssignmentId, setActiveAssignmentIdState] = useState<string | null>(() =>
    getActiveAdminAssignmentId()
  );

  const myAdminDoc = useMemo(() => {
    const raw = currentAdminSnapshot?.doc ?? null;
    if (!raw) return null;
    const normalized = normalizeAuthorizedAdminDoc(raw, allUnits);
    const hydrated =
      Array.isArray(raw.assignments) && raw.assignments.length > 0
        ? raw
        : normalized.effectiveAssignments.length > 0
          ? { ...raw, assignments: normalized.effectiveAssignments }
          : raw;
    return activeAdminView(hydrated, activeAssignmentId);
  }, [currentAdminSnapshot, activeAssignmentId, allUnits]);
  useEffect(() => {
    if (activeAssignmentId && myAdminDoc?.assignments?.length && !myAdminDoc.assignments.some(a=>a.id===activeAssignmentId)) {
      setActiveAdminAssignmentId(null);
      setActiveAssignmentIdState(null);
    }
  }, [myAdminDoc,activeAssignmentId]);

  const handleSwitchAdminAssignment = useCallback((assignmentId: string) => {
    setActiveAdminAssignmentId(assignmentId);
    setActiveAssignmentIdState(assignmentId);
  }, []);

  const isSuperAdmin = useMemo(
    () => Boolean(currentUser?.emailVerified) && (superGranted || isUserSuperAdmin(currentUser?.email)),
    [currentUser?.email, currentUser?.emailVerified, superGranted]
  );
  const isAuthorizedAdmin = useMemo(
    () =>
      Boolean(currentUser) &&
      canAccessAdminPortal(isSuperAdmin, myAdminDoc, {
        knownUnits: allUnits,
        activeAssignmentId,
      }),
    [currentUser, isSuperAdmin, myAdminDoc, allUnits, activeAssignmentId]
  );
  const isPreviewingAdminPanel = Boolean(isSuperAdmin && previewAdminSession);
  const [adminSession, setAdminSession] = useState<AdminSession | null>(null);
  const rootPanel = isPreviewingAdminPanel && !impersonatedPersonnel &&
    previewAdminSession?.mode === 'registered_admin' &&
    activeAdminSession(adminSession, currentUser, activeUnit?.id, previewAdminSession.email);
  const previewAdminOverride = useMemo(
    () =>
      isPreviewingAdminPanel && !rootPanel && previewAdminSession
        ? {
            adminDoc: previewAdminSession.adminDoc,
            email: previewAdminSession.email,
            displayName: previewAdminSession.label,
          }
        : null,
    [isPreviewingAdminPanel, previewAdminSession, rootPanel]
  );
  const accessibleAdminUnits = useMemo(
    () =>
      allUnits.filter((u) =>
        canAdminManageUnit(
          u,
          previewAdminOverride ? previewAdminOverride.adminDoc : myAdminDoc,
          previewAdminOverride ? false : isSuperAdmin,
          {
            knownUnits: allUnits,
            activeAssignmentId: previewAdminOverride
              ? previewAdminOverride.adminDoc.assignments?.[0]?.id || null
              : activeAssignmentId,
          }
        )
      ),
    [allUnits, myAdminDoc, isSuperAdmin, activeAssignmentId, previewAdminOverride]
  );
  const pendingLeaveRequestsCount = useMemo(
    () => activeUnitLeaveRequests.filter((r) => isLeaveRequestPendingStatus(r.status)).length,
    [activeUnitLeaveRequests]
  );
  const [selectedFormRequestModal, setSelectedFormRequestModal] =
    useState<UnitLeaveRequestDoc | null>(null);

  // Toast Notification State
  const [activeToast, setActiveToast] = useState<ToastMessage | null>(null);
  const lastNotifiedKeyRef = React.useRef<string>('');

  const triggerShiftToast = useCallback(
    (title: string, message: string, type: ToastMessage['type'] = 'custom') => {
      const newToast: ToastMessage = {
        id: String(Date.now()),
        title,
        message,
        type,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };
      setActiveToast(newToast);
      if (type === 'day-start' || type === 'night-start' || type === 'shift-end') {
        triggerShiftAlarmFeedback(title, message);
      }
    },
    []
  );

  const previousGrants = React.useRef<{uid: string; value: string} | null>(null);
  useEffect(() => {
    if (!currentAdminSnapshot) { previousGrants.current = null; return; }
    const {uid, doc} = currentAdminSnapshot;
    const value = JSON.stringify(doc?.assignments || []);
    const last = previousGrants.current;
    if (last?.uid === uid && last.value !== value) {
      triggerShiftToast('Yönetim görevleri', doc ? 'Görev veya izinleriniz güncellendi.' : 'Yönetici erişiminiz sona erdi.', 'custom');
    }
    previousGrants.current = {uid, value};
  }, [currentAdminSnapshot, triggerShiftToast]);

  // Live Clock and Shift Arrival Monitoring (minute-gated to save mobile CPU & battery)
  const lastCheckedMinuteRef = React.useRef<string>('');

  useEffect(() => {
    const hasNotifiedShiftKey = (key: string): boolean => {
      if (lastNotifiedKeyRef.current === key) return true;
      try {
        return window.localStorage.getItem('VARDIYA_112_LAST_REMINDER_KEY') === key;
      } catch {
        return false;
      }
    };

    const markNotifiedShiftKey = (key: string) => {
      lastNotifiedKeyRef.current = key;
      try {
        window.localStorage.setItem('VARDIYA_112_LAST_REMINDER_KEY', key);
      } catch {
        // ignore storage restrictions
      }
    };

    const checkTick = () => {
      const currentDate = new Date();
      const iso = toISODate(currentDate);
      const time = `${String(currentDate.getHours()).padStart(2, '0')}:${String(
        currentDate.getMinutes()
      ).padStart(2, '0')}`;
      const minuteKey = `${iso}_${time}`;

      if (!document.hidden && (isLiveDutyMode || settings.appRoleMode !== 'admin')) {
        setDutyQueryDate((prev) => (prev === iso ? prev : iso));
        setDutyQueryTime((prev) => (prev === time ? prev : time));
      }

      if (refHistory.length === 0) return;
      if (settings.appRoleMode === 'admin') return;
      if (lastCheckedMinuteRef.current === minuteKey) return;
      lastCheckedMinuteRef.current = minuteKey;

      const myDayInfo = querySingleDayForGroup(iso, null, settings, refHistory, notes);
      const gName = myDayInfo.groupName || 'Grubunuz';

      if (settings.is24HourSystem) {
        if ((myDayInfo.dayShift || myDayInfo.nightShift) && time === settings.shift24Start) {
          const key = `${iso}_${time}_24h_start`;
          if (!hasNotifiedShiftKey(key)) {
            markNotifiedShiftKey(key);
            triggerShiftToast(
              '24 Saat Nöbet Başladı',
              `${gName} için 24 saatlik nöbet görevi başladı.`,
              'day-start'
            );
          }
        }
      } else {
        if (myDayInfo.dayShift && time === settings.dayStart) {
          const key = `${iso}_${time}_day_start`;
          if (!hasNotifiedShiftKey(key)) {
            markNotifiedShiftKey(key);
            triggerShiftToast(
              'Gündüz Nöbeti Başladı',
              `${gName} için ${settings.dayStart} - ${settings.dayEnd} gündüz nöbeti başladı.`,
              'day-start'
            );
          }
        }
        if (myDayInfo.nightShift && time === settings.nightStart) {
          const key = `${iso}_${time}_night_start`;
          if (!hasNotifiedShiftKey(key)) {
            markNotifiedShiftKey(key);
            triggerShiftToast(
              'Gece Nöbeti Başladı',
              `${gName} için ${settings.nightStart} - ${settings.nightEnd} gece nöbeti başladı.`,
              'night-start'
            );
          }
        }
        if (myDayInfo.morningCarryover && time === settings.nightEnd) {
          const key = `${iso}_${time}_night_end`;
          if (!hasNotifiedShiftKey(key)) {
            markNotifiedShiftKey(key);
            triggerShiftToast(
              'Nöbet Tamamlandı',
              `Sabah ${settings.nightEnd} itibarıyla nöbet tamamlandı. İyi istirahatler!`,
              'shift-end'
            );
          }
        }
      }

      // Window-aware Shift Reminder Check (fires reliably even if phone screen was off at the exact minute)
      const leadMin = settings.reminderMinutesBefore ?? 30;
      if (leadMin > 0) {
        const candidateDates = [currentDate, addMinutes(currentDate, 24 * 60)];
        for (const candDate of candidateDates) {
          const candISO = toISODate(candDate);
          const candInfo = querySingleDayForGroup(candISO, null, settings, refHistory, notes);
          if (!candInfo.dayShift && !candInfo.nightShift) continue;

          const isNight = !settings.is24HourSystem && Boolean(candInfo.nightShift && !candInfo.dayShift);
          const targetStart = settings.is24HourSystem
            ? settings.shift24Start
            : candInfo.dayShift
            ? settings.dayStart
            : candInfo.nightShift
            ? settings.nightStart
            : null;
          if (!targetStart) continue;

          const [hh, mm] = targetStart.split(':').map((n) => parseInt(n, 10));
          if (!Number.isFinite(hh) || !Number.isFinite(mm)) continue;

          const shiftStartDT = new Date(
            candDate.getFullYear(),
            candDate.getMonth(),
            candDate.getDate(),
            hh,
            mm,
            0,
            0
          );
          const diffMin = Math.round((shiftStartDT.getTime() - currentDate.getTime()) / 60000);

          if (diffMin > 0 && diffMin <= leadMin) {
            const preKey = `${candISO}_${targetStart}_pre_${leadMin}`;
            if (!hasNotifiedShiftKey(preKey)) {
              markNotifiedShiftKey(preKey);
              const shiftLabel = settings.is24HourSystem
                ? '24 Saat'
                : isNight
                ? 'Gece'
                : 'Gündüz';
              triggerShiftToast(
                `Nöbete ${diffMin} Dakika Kaldı`,
                `${gName} ${shiftLabel} nöbetiniz saat ${targetStart} itibarıyla başlayacak.`,
                isNight ? 'night-start' : 'day-start'
              );
            }
            break;
          }
        }
      }
    };

    checkTick();
    const timer = window.setInterval(checkTick, 5000);
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        checkTick();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [isLiveDutyMode, settings, refHistory, notes, triggerShiftToast]);

  const persistUserCloudProfile = useCallback(
    (
      nextSettings: AppSettings,
      targetUnit: InstitutionUnitDoc | null,
      targetRefs: RefRecord[]
    ) => {
      if (!auth.currentUser) return;
      if (impersonatedPersonnelRef.current) return;
      const isAdminRole = nextSettings.appRoleMode === 'admin';
      // Never overwrite the personnel's bound institution in Firestore when an admin inspects another unit
      const preservedPersonnelUnitId = isAdminRole
        ? nextSettings.personnelUnitId ||
          cloudUserProfile?.activeUnitId ||
          targetUnit?.id ||
          nextSettings.activeUnitId ||
          ''
        : targetUnit?.id || nextSettings.personnelUnitId || nextSettings.activeUnitId || '';
      const preservedPersonnelUnit = preservedPersonnelUnitId
        ? allUnits.find((u) => u.id === preservedPersonnelUnitId) || null
        : null;
      const preservedCity = isAdminRole
        ? preservedPersonnelUnit?.city ||
          cloudUserProfile?.activeUnitCity ||
          targetUnit?.city ||
          nextSettings.weatherCity ||
          ''
        : targetUnit?.city || nextSettings.weatherCity || '';
      const preservedGroupIdx = isAdminRole
        ? typeof cloudUserProfile?.myGroupIdx === 'number'
          ? cloudUserProfile.myGroupIdx
          : targetRefs[0]?.myGroupIdx ?? 0
        : targetRefs[0]?.myGroupIdx ?? 0;

      void saveUserCloudProfileToCloud({
        activeUnitId: preservedPersonnelUnitId,
        activeUnitCity: preservedCity,
        appRoleMode: isAdminRole ? 'admin' : 'personnel',
        workerName: nextSettings.activeWorkerName || cloudUserProfile?.workerName || '',
        myGroupIdx: preservedGroupIdx,
        kvkkAccepted: Boolean(nextSettings.kvkkAccepted),
        theme: nextSettings.theme || 'dark',
        defaultStartTab: nextSettings.defaultStartTab === 'calendar' ? 'calendar' : 'home',
      }).catch(() => {
        // Non-blocking background persistence
      });
    },
    [allUnits, cloudUserProfile?.activeUnitId, cloudUserProfile?.activeUnitCity, cloudUserProfile?.myGroupIdx, cloudUserProfile?.workerName]
  );

  const scheduleAdminUnitSettingsSync = useCallback(
    (nextSettings: AppSettings, refRecord?: RefRecord | null) => {
      if (applyingCloudUnitRef.current) return;
      const unit = activeUnitRef.current;
      if (
        !unit ||
        nextSettings.appRoleMode !== 'admin' ||
        !isAuthorizedAdmin ||
        !canAdminManageUnit(unit, myAdminDoc, isSuperAdmin, {
          knownUnits: allUnits,
          activeAssignmentId,
        }) ||
        !auth.currentUser
      ) {
        return;
      }

      const targetUnitId = unit.id;
      if (unitSettingsSyncTimerRef.current !== null) {
        window.clearTimeout(unitSettingsSyncTimerRef.current);
      }

      unitSettingsSyncTimerRef.current = window.setTimeout(() => {
        unitSettingsSyncTimerRef.current = null;
        const latestUnit = activeUnitRef.current;
        if (!latestUnit || latestUnit.id !== targetUnitId) return;
        void syncUnitSettingsToCloud({
          unit: latestUnit,
          settings: nextSettings,
          refRecord: refRecord ?? null,
        }).catch(() => {
          // Error already handled inside syncUnitSettingsToCloud
        });
      }, 450);
    },
    [isAuthorizedAdmin, myAdminDoc, isSuperAdmin]
  );

  const handleUpdateSettings = useCallback(
    (newSettings: AppSettings) => {
      const prevSettings = settingsRef.current;
      if (
        newSettings.defaultStartTab &&
        newSettings.defaultStartTab !== prevSettings.defaultStartTab
      ) {
        setActiveTab(newSettings.defaultStartTab);
      }
      setSettings(newSettings);
      settingsRef.current = newSettings;
      saveStoredSettings(newSettings);

      // Sync unit-level shift/group/personnel edits made in SettingsTab or PDF Importer to Firestore
      const unitConfigChanged =
        newSettings.numGroups !== prevSettings.numGroups ||
        newSettings.is24HourSystem !== prevSettings.is24HourSystem ||
        newSettings.dayStart !== prevSettings.dayStart ||
        newSettings.dayEnd !== prevSettings.dayEnd ||
        newSettings.nightStart !== prevSettings.nightStart ||
        newSettings.nightEnd !== prevSettings.nightEnd ||
        newSettings.shift24Start !== prevSettings.shift24Start ||
        newSettings.restHours !== prevSettings.restHours ||
        newSettings.dayRestHours !== prevSettings.dayRestHours ||
        newSettings.nightRestHours !== prevSettings.nightRestHours ||
        newSettings.shiftTransition !== prevSettings.shiftTransition ||
        newSettings.groupCycleMode !== prevSettings.groupCycleMode ||
        JSON.stringify(newSettings.groupNames) !== JSON.stringify(prevSettings.groupNames) ||
        JSON.stringify(newSettings.groupMembers) !== JSON.stringify(prevSettings.groupMembers);

      if (unitConfigChanged) {
        scheduleAdminUnitSettingsSync(newSettings);
      }

      // Persist personal theme / defaultStartTab preference to user's cloud profile
      if (
        newSettings.theme !== prevSettings.theme ||
        newSettings.defaultStartTab !== prevSettings.defaultStartTab
      ) {
        persistUserCloudProfile(newSettings, activeUnitRef.current, refHistoryRef.current);
      }
    },
    [
      scheduleAdminUnitSettingsSync,
      persistUserCloudProfile,
    ]
  );

  const handleSaveNotes = useCallback(
    (newNotes: NoteItem[], newRefs: RefRecord[]) => {
      const localOnlyNotes = newNotes.filter((n) => !n.cloudNoteId);
      const currentUnitId = activeUnitRef.current?.id;
      const activeWorker =
        (impersonatedPersonnelRef.current?.personName || '').trim() ||
        (settingsRef.current.activeWorkerName || '').trim();
      const scopedNotes = localOnlyNotes.map((n) => ({
        ...n,
        unitId: n.unitId || currentUnitId,
        swapMyPerson:
          settingsRef.current.appRoleMode !== 'admin' && activeWorker
            ? n.swapMyPerson || activeWorker
            : n.swapMyPerson,
      }));
      const prevPrimaryRef = refHistoryRef.current[0];
      const nextPrimaryRef = newRefs[0];
      setNotes(scopedNotes);
      setRefHistory(newRefs);
      refHistoryRef.current = newRefs;
      if (activeWorker) {
        saveStoredNotesForWorker(scopedNotes, activeWorker, currentUnitId);
      }
      saveStoredNotes(scopedNotes);
      saveStoredRefHistory(newRefs);
      if (newRefs.length > 0 && !configuredRef.current) {
        setConfigured(true);
        configuredRef.current = true;
        saveStoredConfigured(true);
      }

      const refChanged =
        Boolean(nextPrimaryRef) &&
        (!prevPrimaryRef ||
          prevPrimaryRef.refDate !== nextPrimaryRef.refDate ||
          prevPrimaryRef.myGroupIdx !== nextPrimaryRef.myGroupIdx ||
          prevPrimaryRef.refType !== nextPrimaryRef.refType);

      if (refChanged && nextPrimaryRef) {
        scheduleAdminUnitSettingsSync(settingsRef.current, nextPrimaryRef);
      }

      // Sync active profile's refHistory, notes, and groupIdx
      setProfiles((prev) => {
        const next = prev.map((p) =>
          p.id === activeProfileId
            ? {
                ...p,
                groupIdx: newRefs[0] ? newRefs[0].myGroupIdx : p.groupIdx,
                isGroupConfirmed: newRefs.length > 0 ? true : p.isGroupConfirmed,
                refHistory: newRefs,
                notes: scopedNotes,
              }
            : p
        );
        saveStoredProfiles(next);
        return next;
      });
    },
    [activeProfileId, scheduleAdminUnitSettingsSync]
  );

  const refHistoryRef = React.useRef<RefRecord[]>(refHistory);
  useEffect(() => {
    refHistoryRef.current = refHistory;
  }, [refHistory]);

  const handleSaveDirectReference = useCallback(
    async (nextRef: RefRecord, nextSettings?: AppSettings) => {
      const finalSettings = nextSettings ? { ...settingsRef.current, ...nextSettings } : settingsRef.current;
      if (nextSettings) {
        setSettings(finalSettings);
        settingsRef.current = finalSettings;
        saveStoredSettings(finalSettings);
      }

      const updatedRefs = [...refHistoryRef.current];
      const normalizedRef: RefRecord = {
        validFrom: nextRef.validFrom || '1970-01-01',
        myGroupIdx: Math.max(0, Math.min(Math.max(1, finalSettings.numGroups) - 1, nextRef.myGroupIdx)),
        refDate: nextRef.refDate,
        refType: nextRef.refType,
      };
      if (updatedRefs.length > 0) {
        updatedRefs[0] = normalizedRef;
      } else {
        updatedRefs.push(normalizedRef);
      }

      setRefHistory(updatedRefs);
      refHistoryRef.current = updatedRefs;
      saveStoredRefHistory(updatedRefs);
      if (!configuredRef.current) {
        setConfigured(true);
        configuredRef.current = true;
        saveStoredConfigured(true);
      }

      setProfiles((prev) => {
        const next = prev.map((p) =>
          p.id === activeProfileId
            ? {
                ...p,
                groupIdx: normalizedRef.myGroupIdx,
                isGroupConfirmed: true,
                refHistory: updatedRefs,
              }
            : p
        );
        saveStoredProfiles(next);
        return next;
      });

      const unit = activeUnitRef.current;
      if (
        unit &&
        finalSettings.appRoleMode === 'admin' &&
        isAuthorizedAdmin &&
        auth.currentUser
      ) {
        if (unitSettingsSyncTimerRef.current !== null) {
          window.clearTimeout(unitSettingsSyncTimerRef.current);
          unitSettingsSyncTimerRef.current = null;
        }
        await syncUnitSettingsToCloud({
          unit,
          settings: finalSettings,
          refRecord: normalizedRef,
        });
      }
    },
    [activeProfileId, isAuthorizedAdmin]
  );

  const isolateNotesForWorker = useCallback(
    (sourceNotes: NoteItem[], targetWorkerName?: string): NoteItem[] => {
      const cleanWorker = (targetWorkerName || '').trim();
      if (!cleanWorker || cleanWorker === 'Ana Profilim') {
        return [];
      }
      return (sourceNotes || []).filter((it) => {
        const np = (it.swapMyPerson || '').trim();
        const sp = (it.swapWithPerson || '').trim();
        return (
          (Boolean(np) && isSamePersonNameTR(cleanWorker, np)) ||
          (it.type === 'Nöbet Değişimi' && Boolean(sp) && isSamePersonNameTR(cleanWorker, sp))
        );
      });
    },
    []
  );

  const handleSelectProfile = useCallback(
    (profileId: string) => {
      const target = profiles.find((p) => p.id === profileId);
      if (!target) return;
      const targetWorker =
        target.name && target.name.trim() !== 'Ana Profilim' ? target.name.trim() : '';

      if (
        settings.appRoleMode !== 'admin' &&
        targetWorker &&
        !verifyGoogleAccountMatchesPerson(targetWorker, currentUser).matched
      ) {
        triggerShiftToast(
          'Kimlik Eşleşmedi',
          `"${targetWorker}" profili giriş yaptığınız Google hesabının ismiyle eşleşmediği için açılamaz.`,
          'custom'
        );
        return;
      }

      const isolatedNotes = targetWorker
        ? isolateNotesForWorker(target.notes || [], targetWorker)
        : target.notes || [];

      setActiveProfileId(target.id);
      saveActiveProfileId(target.id);
      setRefHistory(target.refHistory || []);
      refHistoryRef.current = target.refHistory || [];
      setNotes(isolatedNotes);
      saveStoredRefHistory(target.refHistory || []);
      saveStoredNotes(isolatedNotes);
      setSettings((prev) => {
        const next: AppSettings = {
          ...prev,
          activeWorkerName: targetWorker || undefined,
        };
        saveStoredSettings(next);
        return next;
      });
      const hasRef = Array.isArray(target.refHistory) && target.refHistory.length > 0;
      setConfigured(hasRef);
      saveStoredConfigured(hasRef);
    },
    [profiles, settings.appRoleMode, currentUser, isolateNotesForWorker, triggerShiftToast]
  );

  const handleSaveProfile = useCallback(
    (
      savedProfile: UserProfile,
      updatedSettings?: AppSettings,
      makeActive: boolean = true
    ) => {
      const cleanProfileWorker =
        savedProfile.name && savedProfile.name.trim() !== 'Ana Profilim'
          ? savedProfile.name.trim()
          : '';

      if (
        settings.appRoleMode !== 'admin' &&
        cleanProfileWorker &&
        !verifyGoogleAccountMatchesPerson(cleanProfileWorker, currentUser).matched
      ) {
        triggerShiftToast(
          'Google Hesap İsmi Eşleşmiyor',
          `Yalnızca Google hesabınızla eşleşen kendi adınızla profil kaydedebilirsiniz.`,
          'custom'
        );
        return;
      }

      const sanitizedProfile: UserProfile = {
        ...savedProfile,
        notes: cleanProfileWorker
          ? isolateNotesForWorker(savedProfile.notes || [], cleanProfileWorker)
          : savedProfile.notes || [],
      };

      if (updatedSettings) {
        setSettings(updatedSettings);
        saveStoredSettings(updatedSettings);
      }

      setProfiles((prev) => {
        const exists = prev.some((p) => p.id === sanitizedProfile.id);
        const next = exists
          ? prev.map((p) => (p.id === sanitizedProfile.id ? sanitizedProfile : p))
          : [...prev, sanitizedProfile];
        saveStoredProfiles(next);
        return next;
      });

      if (makeActive || sanitizedProfile.id === activeProfileId) {
        setActiveProfileId(sanitizedProfile.id);
        saveActiveProfileId(sanitizedProfile.id);
        setRefHistory(sanitizedProfile.refHistory || []);
        refHistoryRef.current = sanitizedProfile.refHistory || [];
        setNotes(sanitizedProfile.notes || []);
        saveStoredRefHistory(sanitizedProfile.refHistory || []);
        saveStoredNotes(sanitizedProfile.notes || []);
        const hasRef =
          Array.isArray(sanitizedProfile.refHistory) && sanitizedProfile.refHistory.length > 0;
        setConfigured(hasRef);
        saveStoredConfigured(hasRef);
      }
    },
    [activeProfileId, settings.appRoleMode, currentUser, isolateNotesForWorker, triggerShiftToast]
  );

  const handleDeleteProfile = useCallback(
    (profileId: string) => {
      setProfiles((prev) => {
        if (prev.length <= 1) return prev;
        const next = prev.filter((p) => p.id !== profileId);
        saveStoredProfiles(next);
        if (profileId === activeProfileId && next[0]) {
          const fallback = next[0];
          const fbWorker =
            fallback.name && fallback.name.trim() !== 'Ana Profilim'
              ? fallback.name.trim()
              : '';
          const fbNotes = fbWorker
            ? isolateNotesForWorker(fallback.notes || [], fbWorker)
            : fallback.notes || [];
          setActiveProfileId(fallback.id);
          saveActiveProfileId(fallback.id);
          setRefHistory(fallback.refHistory || []);
          refHistoryRef.current = fallback.refHistory || [];
          setNotes(fbNotes);
          saveStoredRefHistory(fallback.refHistory || []);
          saveStoredNotes(fbNotes);
          setSettings((sPrev) => {
            const nextSettings = {
              ...sPrev,
              activeWorkerName: fbWorker || undefined,
            };
            saveStoredSettings(nextSettings);
            return nextSettings;
          });
        }
        return next;
      });
    },
    [activeProfileId, isolateNotesForWorker]
  );

  const handleDeleteRef = useCallback(
    (idx: number) => {
      if (idx >= 0) {
        const updated = refHistory.filter((_, i) => i !== idx);
        setRefHistory(updated);
        refHistoryRef.current = updated;
        saveStoredRefHistory(updated);
        if (updated.length === 0) {
          setConfigured(false);
          saveStoredConfigured(false);
        }
      }
    },
    [refHistory]
  );

  const handleResetAll = useCallback(() => {
    // Cancel any pending debounced unit sync so reset never pushes empty defaults to Firestore
    if (unitSettingsSyncTimerRef.current !== null) {
      window.clearTimeout(unitSettingsSyncTimerRef.current);
      unitSettingsSyncTimerRef.current = null;
    }

    // Close all open modals cleanly so Settings never stays stuck above the login screen
    setShowSettingsModal(false);
    setShowBureauModal(false);
    setShowRosterTable(false);
    setShowProfileModal(false);
    setSelectedCalendarDateForNote(null);

    // Clear ONLY local device storage (server institutions, personnel, roster notes, and table styles remain intact!)
    resetAllStorage();
    setActiveUnit(null);
    activeUnitRef.current = null;
    setActiveUnitCloudNotes([]);
    setActiveUnitLeaveRequests([]);
    setSettings(DEFAULT_SETTINGS);
    settingsRef.current = DEFAULT_SETTINGS;
    setRefHistory(DEFAULT_REFS);
    refHistoryRef.current = DEFAULT_REFS;
    setNotes([]);
    setConfigured(false);
    configuredRef.current = false;
    const freshProfiles = loadStoredProfiles(DEFAULT_SETTINGS, DEFAULT_REFS, []);
    setProfiles(freshProfiles);
    setActiveProfileId(freshProfiles[0].id);
    setShowFirstLaunchAuth(true);

    // Force-fetch fresh institution list directly from Firestore server
    void fetchAllUnitsFromServer()
      .then((freshUnits) => {
        if (freshUnits.length > 0) {
          setAllUnits(freshUnits);
        }
      })
      .catch(() => {
        // Realtime listener will keep units synced
      });

    triggerShiftToast(
      'Cihaz Önbelleği Sıfırlandı',
      'Sunucuya kayıtlı kurum, personel, nöbet ve izin verileriniz korundu. Giriş yaptığınızda sunucudan otomatik yüklenecektir.',
      'custom'
    );
  }, [triggerShiftToast]);

  const handleResyncFromServer = useCallback(async () => {
    try {
      const freshUnits = await fetchAllUnitsFromServer();
      setAllUnits(freshUnits);
      const currentUnitId = activeUnitRef.current?.id || settingsRef.current.activeUnitId;
      if (currentUnitId) {
        const refreshed = freshUnits.find((u) => u.id === currentUnitId);
        if (refreshed) {
          setActiveUnit(refreshed);
          activeUnitRef.current = refreshed;
          applyingCloudUnitRef.current = true;
          const prev = settingsRef.current;
          const latestRefs = refHistoryRef.current;
          const preferredGrp =
            prev.appRoleMode === 'admin' ? refreshed.refGroupIdx : latestRefs[0]?.myGroupIdx;
          const { nextSettings, nextRefs } = applyUnitDocToLocalState(
            refreshed,
            prev,
            latestRefs,
            preferredGrp,
            prev.activeWorkerName
          );
          setSettings(nextSettings);
          settingsRef.current = nextSettings;
          saveStoredSettings(nextSettings);
          setRefHistory(nextRefs);
          refHistoryRef.current = nextRefs;
          saveStoredRefHistory(nextRefs);
          setConfigured(true);
          configuredRef.current = true;
          saveStoredConfigured(true);
          window.setTimeout(() => {
            applyingCloudUnitRef.current = false;
          }, 0);
        }
      }
      markShiftDataSynced();
      triggerShiftToast(
        'Sunucu Verileri Yenilendi',
        `${freshUnits.length} kurum ve güncel vardiya kayıtları sunucudan tekrar yüklendi.`,
        'custom'
      );
    } catch {
      triggerShiftToast(
        'Sunucu Bağlantı Uyarısı',
        'Sunucudan veriler alınamadı. İnternet bağlantınızı kontrol edip tekrar deneyin.',
        'custom'
      );
    }
  }, [triggerShiftToast, markShiftDataSynced]);

  useEffect(() => {
    if (!settings.autoThemeEnabled) return;
    setSunClockNow(new Date());
    const intervalId = window.setInterval(() => {
      setSunClockNow(new Date());
    }, 30000);
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        setSunClockNow(new Date());
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [settings.autoThemeEnabled, settings.autoThemeLat, settings.autoThemeLng]);

  const retryUnits = useCallback(() => {
    setUnitsUnreachable(false);
    setUnitsLoaded(false);
    setUnitsRetry((n) => n + 1);
  }, []);

  // 1. Subscribe to all published InstitutionUnits in Firestore
  // Kurum ve çizelge verisi kişisel veridir; yalnız oturum açılınca okunur.
  const signedInUid = currentUser?.uid || '';
  const [provinceOnly, setProvinceOnly] = useState<boolean | null>(null);
  useEffect(() => {
    setProvinceOnly(null);
    if (!signedInUid) return undefined;
    return watchAccessPolicy((policy) => setProvinceOnly(policy.provinceOnly), () => setProvinceOnly(false));
  }, [signedInUid]);
  // İl ayrımı açıkken istenecek iller. `null`: hepsi. `undefined`: kişinin kaydı daha okunmadı.
  const unitCities = useMemo(() => {
    if (provinceOnly === null) return undefined;
    if (!provinceOnly) return null;
    if (!currentAdminSnapshot || resolvedProfileUid !== signedInUid) return undefined;
    if (isSuperAdmin) return null;
    const mine = cloudUserProfile?.verificationStatus === 'VERIFIED' ? [cloudUserProfile.activeUnitCity] : [];
    const duties = (currentAdminSnapshot.doc?.assignments ?? []).map((a) => a.city);
    const cities = [...new Set([...mine, ...duties].filter(Boolean))];
    // Onaysız hesapta sorgu reddedilir ve onay bekleme kartı açılır.
    return cities.length ? cities.join('|') : null;
  }, [provinceOnly, currentAdminSnapshot, resolvedProfileUid, signedInUid, isSuperAdmin, cloudUserProfile]);
  useEffect(() => {
    if (!signedInUid) {
      setAllUnits([]);
      setUnitsLoaded(false);
      setAccessDenied(false);
      return;
    }
    if (unitCities === undefined) return;
    setUnitCityScope(unitCities?.split('|') ?? null);
    const unsub = subscribeToAllUnits(
      (units, fromCache) => {
        if (!fromCache) setAccessDenied(false);
        setAllUnits(units);
        setUnitsLoaded(true);
        setUnitsUnreachable(fromCache && units.length === 0);
        if (units.length > 0) {
          markShiftDataSynced();
        }
      },
      (err) => {
        setUnitsUnreachable(true);
        if (!isPermissionDenied(err)) return;
        setAllUnits([]);
        setAccessDenied(true);
      }
    );
    return () => unsub();
    // Onay gelince ya da kaldırılınca liste yeniden istenir.
  }, [signedInUid, markShiftDataSynced, unitsRetry, cloudUserProfile?.verificationStatus, unitCities]);

  // 2. Subscribe to the worker's currently active InstitutionUnit & its official bureau roster notes + leave requests + announcements
  useEffect(() => {
    if (unitSettingsSyncTimerRef.current !== null) {
      window.clearTimeout(unitSettingsSyncTimerRef.current);
      unitSettingsSyncTimerRef.current = null;
    }

    const unitId = signedInUid ? settings.activeUnitId : '';
    if (!unitId) {
      setActiveUnit(null);
      activeUnitRef.current = null;
      setActiveUnitCloudNotes([]);
      setActiveUnitLeaveRequests([]);
      setActiveUnitAnnouncements([]);
      setAnnouncementsLoadedUnitId(null);
      return;
    }

    const unsub = subscribeToActiveUnit(
      unitId,
      (rawUnitDoc) => {
        let unitDoc = rawUnitDoc;
        // Auto-heal if a non-Security unit (e.g. Teknik Personel) had Security's 4 guards or SECURITY_NWH leaked into it
        if (unitDoc && isLeakedSecurityRosterOnNonSecurityUnit(unitDoc)) {
          const cleanedMembers = unitDoc.groupMembers.map((raw) => {
            const kept = (raw || '')
              .split(/[,;\n]+/)
              .map((s) => s.trim())
              .filter((s) => Boolean(s) && !isKutahyaSecurityGuardName(s));
            return kept.join(', ');
          });
          const cleanedGroupNames = unitDoc.groupNames.map((gName, idx) =>
            isKutahyaSecurityGuardName(gName) ? `${idx + 1}. Grup` : gName
          );
          const cleanedMode =
            unitDoc.groupCycleMode === 'SECURITY_NWH'
              ? unitDoc.institutionType === 'TEKNIK'
                ? 'TECHNICAL_5_2'
                : '112_CLASSIC'
              : unitDoc.groupCycleMode;
          unitDoc = {
            ...unitDoc,
            groupCycleMode: cleanedMode,
            groupNames: cleanedGroupNames,
            groupMembers: cleanedMembers,
          };
          if (
            settingsRef.current.appRoleMode === 'admin' &&
            auth.currentUser
          ) {
            const healedSettings: AppSettings = {
              ...settingsRef.current,
              numGroups: unitDoc.numGroups,
              is24HourSystem: unitDoc.is24HourSystem,
              dayStart: unitDoc.dayStart,
              dayEnd: unitDoc.dayEnd,
              nightStart: unitDoc.nightStart,
              nightEnd: unitDoc.nightEnd,
              shift24Start: unitDoc.shift24Start,
              restHours: unitDoc.restHours,
              dayRestHours: unitDoc.dayRestHours,
              nightRestHours: unitDoc.nightRestHours,
              shiftTransition: unitDoc.shiftTransition,
              groupCycleMode: cleanedMode,
              groupNames: cleanedGroupNames,
              groupMembers: cleanedMembers,
            };
            void syncUnitSettingsToCloud({
              unit: unitDoc,
              settings: healedSettings,
              refRecord: {
                validFrom: '2020-01-01',
                myGroupIdx: unitDoc.refGroupIdx,
                refDate: unitDoc.refDate,
                refType: unitDoc.refType,
              },
            }).catch(() => {});
          }
        }

        setActiveUnit(unitDoc);
        activeUnitRef.current = unitDoc;
        if (unitDoc) {
          applyingCloudUnitRef.current = true;
          const prev = settingsRef.current;
          const latestRefs = refHistoryRef.current;
          const activeProf =
            profiles.find((p) => p.id === activeProfileId) || profiles[0];
          const fallbackProfName =
            activeProf?.name && activeProf.name.trim() !== 'Ana Profilim'
              ? activeProf.name.trim()
              : '';
          const preferredWorker =
            prev.activeWorkerName?.trim() ||
            fallbackProfName ||
            cloudUserProfile?.workerName?.trim() ||
            undefined;
          const preferredGrp =
            prev.appRoleMode === 'admin' && !preferredWorker
              ? unitDoc.refGroupIdx
              : latestRefs[0]?.myGroupIdx;
          const { nextSettings, nextRefs } = applyUnitDocToLocalState(
            unitDoc,
            prev,
            latestRefs,
            preferredGrp,
            preferredWorker
          );
          setSettings(nextSettings);
          settingsRef.current = nextSettings;
          saveStoredSettings(nextSettings);
          setRefHistory(nextRefs);
          refHistoryRef.current = nextRefs;
          saveStoredRefHistory(nextRefs);

          // Keep the worker's active profile synchronized with any admin group transfer or reference update!
          if (prev.appRoleMode !== 'admin' && nextRefs.length > 0) {
            const newGroupIdx = nextRefs[0].myGroupIdx;
            setProfiles((prevProfiles) => {
              const updated = prevProfiles.map((p) => {
                if (
                  p.id === activeProfileId ||
                  (prev.activeWorkerName && isSamePersonNameTR(p.name, prev.activeWorkerName))
                ) {
                  return {
                    ...p,
                    groupIdx: newGroupIdx,
                    refHistory: nextRefs,
                  };
                }
                return p;
              });
              saveStoredProfiles(updated);
              return updated;
            });
          }

          if (!configuredRef.current) {
            setConfigured(true);
            configuredRef.current = true;
            saveStoredConfigured(true);
          }
          markShiftDataSynced();
          window.setTimeout(() => {
            applyingCloudUnitRef.current = false;
          }, 0);
        }
      },
      (cloudNotes) => {
        const currentUnit = activeUnitRef.current;
        const isCurrentSecurity =
          currentUnit?.institutionType === 'GUVENLIK' ||
          /güvenlik|guvenlik|koruma/i.test(`${currentUnit?.name || ''} ${currentUnit?.unitCode || ''}`);

        if (currentUnit && !isCurrentSecurity) {
          const validUnitMembers: string[] = [];
          for (let g = 0; g < currentUnit.numGroups; g++) {
            validUnitMembers.push(
              ...resolveSlotPersonnelList(currentUnit.groupNames[g], currentUnit.groupMembers[g])
            );
          }
          const leakedNotes = cloudNotes.filter(
            (cn) =>
              isKutahyaSecurityGuardName(cn.personName) &&
              !validUnitMembers.some((m) => isSamePersonNameTR(m, cn.personName))
          );
          if (leakedNotes.length > 0) {
            const cleanCloudNotes = cloudNotes.filter(
              (cn) => !leakedNotes.some((ln) => ln.id === cn.id)
            );
            setActiveUnitCloudNotes(cleanCloudNotes);
            if (settingsRef.current.appRoleMode === 'admin' && auth.currentUser) {
              for (const ln of leakedNotes) {
                void deleteUnitRosterNoteFromCloud(currentUnit.id, ln.id).catch(() => {});
              }
            }
            return;
          }
        }
        setActiveUnitCloudNotes(cloudNotes);
      },
      (leaveRequests) => {
        setActiveUnitLeaveRequests(leaveRequests);
      },
      undefined,
      (announcements) => {
        setActiveUnitAnnouncements(announcements);
        setAnnouncementsLoadedUnitId(unitId);
      },
      {
        user: currentUser,
        myAdminDoc,
        isSuperAdmin,
        activeAssignmentId: settings.appRoleMode === 'admin' ? activeAssignmentId : null,
        onLeaveReadError: setLeaveReadError,
      }
    );

    return () => unsub();
  }, [
    settings.activeUnitId,
    settings.appRoleMode,
    activeProfileId,
    currentUser,
    myAdminDoc,
    isSuperAdmin,
    activeAssignmentId,
    leaveRetry,
    unitsLoaded,
  ]);

  const handleSelectActiveUnit = useCallback(
    (unit: InstitutionUnitDoc | null, preferredGroupIdx?: number, preferredWorkerName?: string) => {
      if (unitSettingsSyncTimerRef.current !== null) {
        window.clearTimeout(unitSettingsSyncTimerRef.current);
        unitSettingsSyncTimerRef.current = null;
      }
      const prev = settingsRef.current;
      const isAdminSelection = prev.appRoleMode === 'admin';

      if (
        isAdminSelection &&
        unit &&
        !canAdminManageUnit(unit, myAdminDoc, isSuperAdmin, {
          knownUnits: allUnits,
          activeAssignmentId,
        })
      ) {
        triggerShiftToast(
          'Yetki Kapsamı Dışında',
          'Bu birim kategorisi için yönetici yetkiniz bulunmuyor.',
          'custom'
        );
        return;
      }

      if (!unit) {
        setActiveUnit(null);
        activeUnitRef.current = null;
        setActiveUnitCloudNotes([]);
        setActiveUnitLeaveRequests([]);
        setActiveUnitAnnouncements([]);
        setAnnouncementsLoadedUnitId(null);
        const cleared: AppSettings = {
          ...prev,
          activeUnitId: undefined,
          adminUnitId: isAdminSelection ? undefined : prev.adminUnitId,
          personnelUnitId: isAdminSelection ? prev.personnelUnitId : undefined,
          activeUnitName: undefined,
          activeUnitCode: undefined,
          activeUnitType: undefined,
          activeUnitAnnouncement: undefined,
          activeWorkerName: isAdminSelection ? prev.activeWorkerName : undefined,
        };
        setSettings(cleared);
        settingsRef.current = cleared;
        saveStoredSettings(cleared);
        if (!isAdminSelection) {
          persistUserCloudProfile(cleared, null, refHistoryRef.current);
        }
        return;
      }

      const isSwitchingToDifferentUnit = unit.id !== prev.activeUnitId;
      setActiveUnit(unit);
      activeUnitRef.current = unit;
      if (isSwitchingToDifferentUnit) {
        setActiveUnitCloudNotes([]);
        setActiveUnitLeaveRequests([]);
        setActiveUnitAnnouncements([]);
        setAnnouncementsLoadedUnitId(null);
      }
      applyingCloudUnitRef.current = true;
      const { nextSettings, nextRefs } = applyUnitDocToLocalState(
        unit,
        prev,
        refHistoryRef.current,
        preferredGroupIdx,
        preferredWorkerName
      );
      const roleBoundSettings: AppSettings = {
        ...nextSettings,
        adminUnitId: isAdminSelection ? unit.id : prev.adminUnitId,
        personnelUnitId: isAdminSelection ? prev.personnelUnitId : unit.id,
      };
      setSettings(roleBoundSettings);
      settingsRef.current = roleBoundSettings;
      saveStoredSettings(roleBoundSettings);
      setRefHistory(nextRefs);
      refHistoryRef.current = nextRefs;
      saveStoredRefHistory(nextRefs);
      if (!configuredRef.current) {
        setConfigured(true);
        configuredRef.current = true;
        saveStoredConfigured(true);
      }
      window.setTimeout(() => {
        applyingCloudUnitRef.current = false;
      }, 0);
      // Admin browsing different institutions must NOT overwrite the personnel's own cloud unit binding
      if (!isAdminSelection) {
        persistUserCloudProfile(roleBoundSettings, unit, nextRefs);
      }
    },
    [persistUserCloudProfile, myAdminDoc, isSuperAdmin, triggerShiftToast]
  );

  // Personnel Institution Ownership Guard:
  // In Personnel mode, always guarantee that the active institution & roster belong to the logged-in
  // personnel's own institution — never stuck on a different institution last browsed in Admin mode.
  useEffect(() => {
    if (
      settings.appRoleMode === 'admin' ||
      showFirstLaunchAuth ||
      allUnits.length === 0 ||
      isSuperAdmin ||
      isTestAdminRole(isSuperAdmin, myAdminDoc)
    ) {
      return;
    }

    const activeProfForUnit =
      profiles.find((p) => p.id === activeProfileId) || profiles[0];
    const candidateNames = [
      settings.activeWorkerName,
      activeProfForUnit?.name && activeProfForUnit.name.trim() !== 'Ana Profilim'
        ? activeProfForUnit.name
        : '',
      cloudUserProfile?.workerName,
    ];

    const currentUnit = settings.activeUnitId
      ? allUnits.find((u) => u.id === settings.activeUnitId) || null
      : null;

    // If current active unit already contains this personnel, simply remember it as personnelUnitId
    if (currentUnit && findMemberInUnit(currentUnit, candidateNames, currentUser)) {
      if (settings.personnelUnitId !== currentUnit.id) {
        const synced: AppSettings = {
          ...settingsRef.current,
          personnelUnitId: currentUnit.id,
        };
        setSettings(synced);
        settingsRef.current = synced;
        saveStoredSettings(synced);
      }
      return;
    }

    // Only auto-rebind if personnel is using server institutions (or has a saved personnelUnitId)
    if (!settings.activeUnitId && !settings.personnelUnitId) {
      return;
    }

    const ownMatch = findPersonnelUnitMatch(
      allUnits,
      settings.personnelUnitId,
      candidateNames,
      currentUser
    );

    if (
      ownMatch &&
      (ownMatch.matchedByMember || Boolean(settings.personnelUnitId)) &&
      ownMatch.unit.id !== settings.activeUnitId
    ) {
      setActiveUnit(ownMatch.unit);
      activeUnitRef.current = ownMatch.unit;
      applyingCloudUnitRef.current = true;
      const prev = settingsRef.current;
      const latestRefs = refHistoryRef.current;
      const resolvedWorker = ownMatch.memberName || prev.activeWorkerName;
      const { nextSettings, nextRefs } = applyUnitDocToLocalState(
        ownMatch.unit,
        prev,
        latestRefs,
        ownMatch.groupIdx,
        resolvedWorker
      );
      const reboundSettings: AppSettings = {
        ...nextSettings,
        personnelUnitId: ownMatch.unit.id,
        adminUnitId: prev.adminUnitId,
      };
      setSettings(reboundSettings);
      settingsRef.current = reboundSettings;
      saveStoredSettings(reboundSettings);
      setRefHistory(nextRefs);
      refHistoryRef.current = nextRefs;
      saveStoredRefHistory(nextRefs);
      if (nextRefs.length > 0) {
        const reboundGroupIdx = nextRefs[0].myGroupIdx;
        setProfiles((prevProfiles) => {
          const updated = prevProfiles.map((p) => {
            if (
              p.id === activeProfileId ||
              (resolvedWorker && isSamePersonNameTR(p.name, resolvedWorker))
            ) {
              return { ...p, groupIdx: reboundGroupIdx, refHistory: nextRefs };
            }
            return p;
          });
          saveStoredProfiles(updated);
          return updated;
        });
      }
      if (!configuredRef.current) {
        setConfigured(true);
        configuredRef.current = true;
        saveStoredConfigured(true);
      }
      window.setTimeout(() => {
        applyingCloudUnitRef.current = false;
      }, 0);
      persistUserCloudProfile(reboundSettings, ownMatch.unit, nextRefs);
    }
  }, [
    settings.appRoleMode,
    settings.activeUnitId,
    settings.personnelUnitId,
    settings.activeWorkerName,
    showFirstLaunchAuth,
    allUnits,
    profiles,
    activeProfileId,
    cloudUserProfile?.workerName,
    currentUser,
    isSuperAdmin,
    myAdminDoc,
    persistUserCloudProfile,
  ]);

  // Admin Institution Guard:
  // In Admin view, strictly confine the active unit to units within the admin's authorized scope.
  useEffect(() => {
    if (settings.appRoleMode !== 'admin' || showFirstLaunchAuth || !adminDocResolved) {
      return;
    }
    if (accessibleAdminUnits.length === 0) {
      if (activeUnit || settings.activeUnitId) {
        handleSelectActiveUnit(null);
      }
      return;
    }
    const hasValidActiveUnit =
      Boolean(settings.activeUnitId) &&
      accessibleAdminUnits.some((u) => u.id === settings.activeUnitId);
    if (!hasValidActiveUnit) {
      const targetAdminUnit =
        (settings.adminUnitId && accessibleAdminUnits.find((u) => u.id === settings.adminUnitId)) ||
        accessibleAdminUnits[0];
      if (targetAdminUnit) {
        handleSelectActiveUnit(targetAdminUnit);
      }
    }
  }, [
    settings.appRoleMode,
    settings.activeUnitId,
    settings.adminUnitId,
    showFirstLaunchAuth,
    adminDocResolved,
    accessibleAdminUnits,
    activeUnit,
    handleSelectActiveUnit,
  ]);

  const { pendingCount: pendingAccessCount } = useAccessRequests(isSuperAdmin && settings.appRoleMode === 'admin');
  const isAdminBureauMode =
    settings.appRoleMode === 'admin' && Boolean(currentUser) && isAuthorizedAdmin;
  const effectiveIsAdmin = isAdminBureauMode && isAuthorizedAdmin;
  const effectiveIsSuperAdmin = isAdminBureauMode && isSuperAdmin;

  // Greet the administrator on the Roster screen with the clean Admin Welcome View until a unit is selected from the top
  const prevAdminEntryRef = React.useRef<boolean>(false);
  useEffect(() => {
    const isActiveAdminView = isAdminBureauMode && !showFirstLaunchAuth;
    if (isActiveAdminView && !prevAdminEntryRef.current) {
      setAdminWorkspaceView('roster');
      setAdminRosterUnitSelected(false);
      setBureauInitialSection('overview');
    }
    prevAdminEntryRef.current = isActiveAdminView;
  }, [isAdminBureauMode, showFirstLaunchAuth]);

  const invalidateLocalLoginSession = useCallback(() => {
    const current = settingsRef.current;
    if (!current.onboardingCompleted && !current.verifiedAuthRole) return;
    const cleared: AppSettings = {
      ...current,
      onboardingCompleted: false,
      verifiedAuthRole: undefined,
    };
    setSettings(cleared);
    settingsRef.current = cleared;
    saveStoredSettings(cleared);
  }, []);

  const enterLoginGate = useCallback(
    async (shouldSignOut = false) => {
      clearImpersonatedPersonnel();
      setPreviewAdminSession(null);
      setShowPersonnelPickerModal(false);
      setShowSettingsModal(false);
      setShowBureauModal(false);
      setShowProfileModal(false);
      invalidateLocalLoginSession();
      setShowFirstLaunchAuth(true);

      if (shouldSignOut) {
        void clearAllNativeAlarms();
        try {
          await signOutBureau();
        } catch {
          // ignore signOut errors; local app session is already invalidated
        }
      }
    },
    [clearImpersonatedPersonnel, invalidateLocalLoginSession]
  );

  const activeProfileForAuthGuard =
    profiles.find((p) => p.id === activeProfileId) || profiles[0];
  const guardWorkerName =
    (settings.activeWorkerName || '').trim() ||
    (activeProfileForAuthGuard?.name &&
    activeProfileForAuthGuard.name.trim() !== 'Ana Profilim'
      ? activeProfileForAuthGuard.name.trim()
      : '');
  const currentRoleMode: AppRoleMode =
    settings.appRoleMode === 'admin' ? 'admin' : 'personnel';

  const hasCompletedLocalLogin = Boolean(
    settings.onboardingCompleted &&
      settings.verifiedAuthRole &&
      settings.verifiedAuthRole === currentRoleMode
  );

  const hasPersonnelUnitBinding = Boolean(settings.activeUnitId || settings.personnelUnitId);

  const hasOptimisticPersonnelSession = Boolean(
    !showFirstLaunchAuth &&
      hasCompletedLocalLogin &&
      currentRoleMode !== 'admin' &&
      settings.kvkkAccepted &&
      guardWorkerName &&
      hasPersonnelUnitBinding
  );
  const isTestAdminUser = isTestAdminRole(isSuperAdmin, myAdminDoc);
  const canInspectPersonnelPanels = Boolean(isSuperAdmin || isTestAdminUser);
  const isImpersonatingPersonnel = Boolean(impersonatedPersonnel && canInspectPersonnelPanels);
  const leaveConfirmation = React.useRef<LeaveConfirmation | null>(null);
  const previewOnly = isImpersonatingPersonnel || isPreviewingAdminPanel;
  const isReadOnlyPreview = Boolean(previewOnly && !rootPanel);
  React.useLayoutEffect(() => {
    setPreviewReadOnly(previewOnly, rootPanel ? adminSession : null);
    return () => setPreviewReadOnly(false);
  }, [previewOnly, rootPanel, adminSession]);

  const canBypassPersonnelRosterCheck = isSuperAdmin || isImpersonatingPersonnel;

  useEffect(() => {
    if (adminDocResolved && impersonatedPersonnel && !canInspectPersonnelPanels) {
      clearImpersonatedPersonnel();
    }
  }, [adminDocResolved, impersonatedPersonnel, canInspectPersonnelPanels, clearImpersonatedPersonnel]);

  useEffect(() => {
    if (previewAdminSession && !isSuperAdmin) {
      setPreviewAdminSession(null);
    }
  }, [previewAdminSession, isSuperAdmin]);

  const openPanelPicker = useCallback((tab?: 'admin' | 'personnel') => {
    setPanelPickerInitialTab(tab);
    setShowPersonnelPickerModal(true);
  }, []);

  const adminPersonnelRosterMatch = useMemo(() => {
    if (!currentUser || !isAuthorizedAdmin) return null;
    return findPersonnelUnitMatch(
      allUnits,
      settings.personnelUnitId || settings.activeUnitId || '',
      [settings.personnelWorkerName, myAdminDoc?.name, currentUser.displayName],
      currentUser
    );
  }, [
    allUnits,
    currentUser,
    isAuthorizedAdmin,
    myAdminDoc?.name,
    settings.activeUnitId,
    settings.personnelUnitId,
    settings.personnelWorkerName,
  ]);

  const isAdminRegisteredAsPersonnel = Boolean(
    adminPersonnelRosterMatch?.matchedByMember &&
      adminPersonnelRosterMatch.unit &&
      adminPersonnelRosterMatch.memberName
  );

  // Only authorized admins can quick-switch between Admin and Personnel portals.
  // Non-Super-Admin admins can switch to Personnel ONLY if they are registered in a unit's shift roster.
  // Ana Yönetici (isSuperAdmin) can enter and exit everywhere freely.
  const canSwitchToPersonnelPortal = Boolean(
    !isDesktopAdminOnlyMode() &&
      (isSuperAdmin || (isAuthorizedAdmin && isAdminRegisteredAsPersonnel))
  );
  const canSwitchToAdminPortal = Boolean(isSuperAdmin || isAuthorizedAdmin);

  // Desktop app is strictly Admin-only: never stay in personnel mode
  useEffect(() => {
    if (isDesktopAdminOnlyMode() && !showFirstLaunchAuth && currentRoleMode !== 'admin') {
      setShowFirstLaunchAuth(true);
    }
  }, [showFirstLaunchAuth, currentRoleMode]);

  const isAuthSessionChecking =
    !showFirstLaunchAuth &&
    hasCompletedLocalLogin &&
    !hasOptimisticPersonnelSession &&
    (!authResolved || (Boolean(currentUser) && !adminDocResolved));

  const isWorkerIdentityValidForUser = useCallback(
    (workerName: string, user: User | null): boolean => {
      const cleanName = (workerName || '').trim();
      if (!user || !cleanName || cleanName === '112 Personeli') return false;
      if (canBypassPersonnelRosterCheck) return true;
      // Hesaptaki ad çizelgedekinden farklı olabilir; yöneticinin onayı okunmadan kişi geri çevrilmez.
      if (!cloudUserProfileConfirmed) return true;
      if (
        cloudUserProfile?.ownerUid === user.uid &&
        cloudUserProfile.verificationStatus === 'VERIFIED' &&
        isSamePersonNameTR(cleanName, cloudUserProfile.workerName)
      ) {
        return true;
      }
      if (verifyGoogleAccountMatchesPerson(cleanName, user).matched) return true;
      if (myAdminDoc?.name && isSamePersonNameTR(cleanName, myAdminDoc.name)) return true;
      const emailLocal = (user.email || '')
        .split('@')[0]
        .replace(/[._-]+/g, ' ')
        .replace(/\d+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
      if (emailLocal && isSamePersonNameTR(cleanName, emailLocal)) return true;
      return false;
    },
    [canBypassPersonnelRosterCheck, myAdminDoc?.name, cloudUserProfile, cloudUserProfileConfirmed]
  );

  const isRegisteredPersonnelInLoadedUnits = useMemo(() => {
    if (currentRoleMode === 'admin') return true;
    if (canBypassPersonnelRosterCheck) return true;
    if (!hasPersonnelUnitBinding) return false;
    if (!unitsLoaded || allUnits.length === 0) return true;
    const match = findPersonnelUnitMatch(
      allUnits,
      settings.personnelUnitId || settings.activeUnitId,
      [guardWorkerName, myAdminDoc?.name, currentUser?.displayName],
      currentUser
    );
    return Boolean(match && match.matchedByMember && match.unit);
  }, [
    currentRoleMode,
    canBypassPersonnelRosterCheck,
    hasPersonnelUnitBinding,
    unitsLoaded,
    allUnits,
    settings.personnelUnitId,
    settings.activeUnitId,
    guardWorkerName,
    myAdminDoc?.name,
    currentUser,
  ]);

  const canUseOfflineCachedShiftData = Boolean(
    !isOnline &&
      !showFirstLaunchAuth &&
      hasCompletedLocalLogin &&
      currentRoleMode === 'personnel' &&
      (hasOptimisticPersonnelSession || refHistory.length > 0)
  );

  const isSessionVerifiedForMainUI = Boolean(
    canUseOfflineCachedShiftData ||
      (!showFirstLaunchAuth &&
        hasCompletedLocalLogin &&
        ((!authResolved && hasOptimisticPersonnelSession) ||
          (authResolved &&
            currentUser &&
            (currentRoleMode === 'admin'
              ? adminDocResolved && isAuthorizedAdmin
              : !accessDenied &&
                Boolean(settings.kvkkAccepted) &&
                Boolean(guardWorkerName) &&
                (!adminDocResolved
                  ? hasOptimisticPersonnelSession || hasPersonnelUnitBinding
                  : canBypassPersonnelRosterCheck ||
                    (hasPersonnelUnitBinding &&
                      isRegisteredPersonnelInLoadedUnits &&
                      isWorkerIdentityValidForUser(guardWorkerName, currentUser)))))))
  );

  // Enforce mandatory authentication (Google or Username/Password), explicit completed login,
  // registered personnel roster membership, separate role authorization, & KVKK acceptance
  useEffect(() => {
    if (!authResolved) return;
    // When offline, preserve access to the user's last saved shift data instead of locking them out
    if (!isOnline && canUseOfflineCachedShiftData) return;
    if (!currentUser) {
      setShowBureauModal(false);
      setShowSettingsModal(false);
      invalidateLocalLoginSession();
      setShowFirstLaunchAuth(true);
      return;
    }
    if (!hasCompletedLocalLogin) {
      setShowBureauModal(false);
      setShowFirstLaunchAuth(true);
      return;
    }
    if (currentRoleMode === 'admin' && adminDocResolved && !isAuthorizedAdmin) {
      setShowBureauModal(false);
      setShowSettingsModal(false);
      invalidateLocalLoginSession();
      setShowFirstLaunchAuth(true);
      return;
    }
    if (currentRoleMode !== 'admin') {
      // Wait for adminDocResolved so Ana Yönetici in Personnel mode is never prematurely signed out
      if (!adminDocResolved) return;
      if (accessDenied) {
        // Oturum kapatılmaz; giriş ekranı onayı bekler ve gelince devam eder.
        setShowBureauModal(false);
        setShowSettingsModal(false);
        invalidateLocalLoginSession();
        setShowFirstLaunchAuth(true);
        return;
      }
      if (
        !settings.kvkkAccepted ||
        !guardWorkerName ||
        (!canBypassPersonnelRosterCheck &&
          (!hasPersonnelUnitBinding ||
            !isRegisteredPersonnelInLoadedUnits ||
            !isWorkerIdentityValidForUser(guardWorkerName, currentUser)))
      ) {
        setShowBureauModal(false);
        setShowSettingsModal(false);
        invalidateLocalLoginSession();
        setShowFirstLaunchAuth(true);
        if (!canBypassPersonnelRosterCheck && (!hasPersonnelUnitBinding || !isRegisteredPersonnelInLoadedUnits)) {
          void signOutBureau().catch(() => {});
        }
      }
    }
  }, [
    authResolved,
    adminDocResolved,
    isOnline,
    canUseOfflineCachedShiftData,
    currentUser,
    isAuthorizedAdmin,
    accessDenied,
    canBypassPersonnelRosterCheck,
    currentRoleMode,
    hasCompletedLocalLogin,
    settings.kvkkAccepted,
    guardWorkerName,
    hasPersonnelUnitBinding,
    isRegisteredPersonnelInLoadedUnits,
    isWorkerIdentityValidForUser,
    invalidateLocalLoginSession,
  ]);

  // Onaysız personelin talebi kendiliğinden açılır; izin talebi ve takas panosu da bu onayı ister.
  const needsAccountApproval =
    isSessionVerifiedForMainUI &&
    isOnline &&
    currentRoleMode === 'personnel' &&
    !isSuperAdmin &&
    !previewOnly &&
    cloudUserProfileResolved &&
    cloudUserProfile?.verificationStatus !== 'VERIFIED';
  useEffect(() => {
    if (!needsAccountApproval || !signedInUid) return;
    let active = true;
    void fetchMyApprovedProfile(signedInUid)
      .then((approved) => (approved ? null : ensureAccessRequest(guardWorkerName)))
      .then((request) => {
        if (!active || !request?.created) return;
        triggerShiftToast(
          'Hesabın onaya gönderildi',
          'Yöneticin onaylayınca izin talebi ve takas panosunu kullanabilirsin.',
          'custom'
        );
      });
    return () => {
      active = false;
    };
  }, [needsAccountApproval, signedInUid, guardWorkerName, triggerShiftToast]);

  const activateOrCreateIsolatedWorkerProfile = useCallback(
    (
      workerName: string,
      groupIdx: number,
      targetRefs: RefRecord[],
      matchedSourceLabel?: string,
      workerRole?: string,
      avatarColor?: UserProfile['avatarColor']
    ) => {
      const cleanWorker = workerName.trim();
      if (!cleanWorker) return;
      const cleanRole = workerRole?.trim() || '';

      setProfiles((prev) => {
        const existingMatch = prev.find((p) => isSamePersonNameTR(p.name, cleanWorker));
        if (existingMatch) {
          const isolated = isolateNotesForWorker(existingMatch.notes || [], cleanWorker);
          const updatedList = prev.map((p) =>
            p.id === existingMatch.id
              ? {
                  ...p,
                  name: cleanWorker,
                  role: cleanRole || p.role || '112 Personeli',
                  avatarColor: avatarColor || p.avatarColor || 'emerald',
                  groupIdx,
                  isGroupConfirmed: true,
                  matchedSource: matchedSourceLabel || p.matchedSource,
                  refHistory: targetRefs,
                  notes: isolated,
                }
              : p
          );
          saveStoredProfiles(updatedList);
          setActiveProfileId(existingMatch.id);
          saveActiveProfileId(existingMatch.id);
          setNotes(isolated);
          saveStoredNotes(isolated);
          return updatedList;
        }

        const currentActive = prev.find((p) => p.id === activeProfileId) || prev[0];
        const isCurrentPlaceholder =
          !currentActive || !currentActive.name || currentActive.name === 'Ana Profilim';

        if (isCurrentPlaceholder && currentActive) {
          const isolated = isolateNotesForWorker(currentActive.notes || [], cleanWorker);
          const updatedList = prev.map((p) =>
            p.id === currentActive.id
              ? {
                  ...p,
                  name: cleanWorker,
                  role: cleanRole || p.role || '112 Personeli',
                  avatarColor: avatarColor || p.avatarColor || 'emerald',
                  groupIdx,
                  isGroupConfirmed: true,
                  matchedSource: matchedSourceLabel || p.matchedSource,
                  refHistory: targetRefs,
                  notes: isolated,
                }
              : p
          );
          saveStoredProfiles(updatedList);
          setActiveProfileId(currentActive.id);
          saveActiveProfileId(currentActive.id);
          setNotes(isolated);
          saveStoredNotes(isolated);
          return updatedList;
        }

        // Current active profile belonged to a DIFFERENT personnel -> create a clean separate profile for this personnel with empty notes
        const newProfile: UserProfile = {
          id: `profile-${Date.now()}`,
          name: cleanWorker,
          role: cleanRole || '112 Personeli',
          avatarColor: avatarColor || 'sky',
          groupIdx,
          isGroupConfirmed: true,
          matchedSource: matchedSourceLabel || 'Kurum Girişi',
          refHistory: targetRefs,
          notes: [],
          createdAt: new Date().toISOString(),
        };
        const updatedList = [...prev, newProfile];
        saveStoredProfiles(updatedList);
        setActiveProfileId(newProfile.id);
        saveActiveProfileId(newProfile.id);
        setNotes([]);
        saveStoredNotes([]);
        return updatedList;
      });
    },
    [activeProfileId, isolateNotesForWorker]
  );

  const handleCompleteFirstLaunchLogin = useCallback(
    (params: {
      roleMode: AppRoleMode;
      selectedUnit: InstitutionUnitDoc | null;
      selectedCity?: string;
      groupIdx: number;
      workerName: string;
      workerRole?: string;
      avatarColor?: UserProfile['avatarColor'];
      localRefDate?: string;
      localRefType?: 'GUNDUZ' | 'AKSAM';
      openBureauCreator?: boolean;
      kvkkAccepted?: boolean;
    }) => {
      const {
        roleMode,
        selectedUnit,
        selectedCity,
        groupIdx,
        workerName,
        workerRole,
        avatarColor,
        localRefDate,
        localRefType,
        openBureauCreator,
        kvkkAccepted,
      } = params;

      const activeAuthUser = currentUser || auth.currentUser;
      if (!activeAuthUser) {
        triggerShiftToast(
          'Oturum Gerekli',
          'Uygulamaya giriş yapabilmek için Google veya kullanıcı adı/şifre ile oturum açmalısınız.',
          'custom'
        );
        return;
      }

      if (isDesktopAdminOnlyMode() && roleMode !== 'admin') {
        triggerShiftToast(
          'Yalnızca Yönetici Girişi',
          'Masaüstü uygulaması yalnızca yetkili kurum yöneticileri içindir.',
          'custom'
        );
        return;
      }

      if (roleMode === 'admin') {
        if (
          isGroupSupervisorOnlyAdmin(isSuperAdmin, myAdminDoc, {
            knownUnits: allUnits,
            activeAssignmentId,
          })
        ) {
          triggerShiftToast(
            'Grup Sorumlusu Yetkisi',
            'Grup sorumluları yönetici paneline girmez; onay işlemlerini bireysel personel sayfasından yapar.',
            'custom'
          );
          return;
        }
        if (
          !canAccessAdminPortal(isSuperAdmin, myAdminDoc, {
            knownUnits: allUnits,
            activeAssignmentId,
          })
        ) {
          triggerShiftToast(
            'Yönetici Yetkisi Gerekli',
            'Admin girişi yalnızca yetkili hesaplar tarafından yapılabilir.',
            'custom'
          );
          return;
        }
        if (
          selectedUnit &&
          !canAdminManageUnit(selectedUnit, myAdminDoc, isSuperAdmin, {
            knownUnits: allUnits,
            activeAssignmentId,
          })
        ) {
          triggerShiftToast(
            'Yetki Kapsamı Dışında',
            'Seçili birim kategorisi yönetici yetki alanınızda değil.',
            'custom'
          );
          return;
        }
      }

      const isBypassAllowedForPersonnel =
        isSuperAdmin || isUserSuperAdmin(activeAuthUser.email);

      if (roleMode === 'personnel' && !isBypassAllowedForPersonnel) {
        const verifiedMember = selectedUnit
          ? findMemberInUnit(selectedUnit, [workerName, activeAuthUser.displayName], activeAuthUser)
          : null;
        if (!selectedUnit || !verifiedMember) {
          triggerShiftToast(
            'Personel Kaydı Bulunamadı',
            'Bu hesap herhangi bir 112 AÇM biriminde kayıtlı personel olarak tanımlı değil.',
            'custom'
          );
          void signOutBureau().catch(() => {});
          return;
        }
      }

      if (
        roleMode === 'personnel' &&
        !isBypassAllowedForPersonnel &&
        !isWorkerIdentityValidForUser(workerName, activeAuthUser)
      ) {
        triggerShiftToast(
          'Hesap Kimliği Eşleşmiyor',
          'Hesap bilginiz ile personel profili doğrulanamadı. Lütfen kendi hesabınızla giriş yapın.',
          'custom'
        );
        return;
      }

      if (roleMode === 'personnel' && !kvkkAccepted && !settings.kvkkAccepted) {
        triggerShiftToast(
          'KVKK Onayı Zorunlu',
          'Personel girişi için KVKK Aydınlatma Metni ve Kullanım Koşullarını onaylamalısınız.',
          'custom'
        );
        return;
      }

      const consentTimestamp = settings.kvkkAcceptedAt || new Date().toISOString();

      const cleanPersonnelName = workerName.trim();
      const preservedPersonnelWorkerName =
        roleMode === 'personnel'
          ? cleanPersonnelName
          : settingsRef.current.personnelWorkerName?.trim() ||
            settingsRef.current.activeWorkerName?.trim() ||
            '';
      const preservedPersonnelGroupIdx =
        roleMode === 'personnel'
          ? groupIdx
          : typeof settingsRef.current.personnelGroupIdx === 'number'
          ? settingsRef.current.personnelGroupIdx
          : undefined;

      if (selectedUnit) {
        setActiveUnit(selectedUnit);
        activeUnitRef.current = selectedUnit;
        const { nextSettings, nextRefs } = applyUnitDocToLocalState(
          selectedUnit,
          settingsRef.current,
          refHistoryRef.current,
          roleMode === 'admin' ? selectedUnit.refGroupIdx : groupIdx,
          roleMode === 'personnel' ? cleanPersonnelName || undefined : undefined
        );
        const finalizedSettings: AppSettings = {
          ...nextSettings,
          weatherCity: selectedCity || selectedUnit.city || nextSettings.weatherCity,
          theme: normalizeThemeId(ownSavedTheme || nextSettings.theme),
          defaultStartTab: cloudUserProfile?.defaultStartTab || nextSettings.defaultStartTab,
          personnelUnitId:
            roleMode === 'personnel' ? selectedUnit.id : settingsRef.current.personnelUnitId,
          adminUnitId:
            roleMode === 'admin' ? selectedUnit.id : settingsRef.current.adminUnitId,
          activeWorkerName: roleMode === 'personnel' ? cleanPersonnelName || undefined : undefined,
          personnelWorkerName: preservedPersonnelWorkerName || undefined,
          personnelGroupIdx: preservedPersonnelGroupIdx,
          appRoleMode: roleMode,
          verifiedAuthRole: roleMode,
          onboardingCompleted: true,
          kvkkAccepted: true,
          kvkkAcceptedAt: consentTimestamp,
        };
        setSettings(finalizedSettings);
        settingsRef.current = finalizedSettings;
        saveStoredSettings(finalizedSettings);
        setRefHistory(nextRefs);
        refHistoryRef.current = nextRefs;
        saveStoredRefHistory(nextRefs);
        setConfigured(true);
        configuredRef.current = true;
        saveStoredConfigured(true);
        persistUserCloudProfile(finalizedSettings, selectedUnit, nextRefs);

        if (roleMode === 'personnel' && workerName) {
          activateOrCreateIsolatedWorkerProfile(
            workerName,
            groupIdx,
            nextRefs,
            selectedUnit.name,
            workerRole,
            avatarColor
          );
        }
      } else {
        const fallbackRefs: RefRecord[] =
          refHistoryRef.current.length > 0
            ? refHistoryRef.current.map((r, idx) =>
                idx === 0 ? { ...r, myGroupIdx: groupIdx } : r
              )
            : [
                {
                  validFrom: '2020-01-01',
                  myGroupIdx: groupIdx,
                  refDate: localRefDate || toISODate(new Date()),
                  refType: localRefType || 'GUNDUZ',
                },
              ];

        const finalizedSettings: AppSettings = {
          ...settingsRef.current,
          weatherCity: selectedCity || settingsRef.current.weatherCity,
          theme: normalizeThemeId(ownSavedTheme || settingsRef.current.theme),
          defaultStartTab:
            cloudUserProfile?.defaultStartTab || settingsRef.current.defaultStartTab,
          activeUnitId: undefined,
          personnelUnitId:
            roleMode === 'personnel' ? undefined : settingsRef.current.personnelUnitId,
          adminUnitId:
            roleMode === 'admin' ? undefined : settingsRef.current.adminUnitId,
          activeUnitName: undefined,
          activeUnitCode: undefined,
          activeUnitType: undefined,
          activeUnitAnnouncement: undefined,
          activeWorkerName: roleMode === 'personnel' ? cleanPersonnelName || undefined : undefined,
          personnelWorkerName: preservedPersonnelWorkerName || undefined,
          personnelGroupIdx: preservedPersonnelGroupIdx,
          appRoleMode: roleMode,
          verifiedAuthRole: roleMode,
          onboardingCompleted: true,
          kvkkAccepted: true,
          kvkkAcceptedAt: consentTimestamp,
        };
        setActiveUnit(null);
        activeUnitRef.current = null;
        setSettings(finalizedSettings);
        settingsRef.current = finalizedSettings;
        saveStoredSettings(finalizedSettings);
        setRefHistory(fallbackRefs);
        refHistoryRef.current = fallbackRefs;
        saveStoredRefHistory(fallbackRefs);
        setConfigured(true);
        configuredRef.current = true;
        saveStoredConfigured(true);
        persistUserCloudProfile(finalizedSettings, null, fallbackRefs);

        if (roleMode === 'personnel' && workerName) {
          activateOrCreateIsolatedWorkerProfile(
            workerName,
            groupIdx,
            fallbackRefs,
            'Kişisel Kurulum',
            workerRole,
            avatarColor
          );
        }
      }

      setCalendarGroupIdx(roleMode === 'admin' ? -2 : -1);
      setShowFirstLaunchAuth(false);
      if (roleMode === 'admin' && openBureauCreator) {
        setShowBureauModal(true);
      } else if (roleMode !== 'admin') {
        setShowBureauModal(false);
      }
    },
    [
      currentUser,
      isSuperAdmin,
      myAdminDoc,
      isWorkerIdentityValidForUser,
      settings,
      cloudUserProfile,
      persistUserCloudProfile,
      activateOrCreateIsolatedWorkerProfile,
      triggerShiftToast,
    ]
  );

  const handleInspectPersonnelPanel = useCallback(
    ({ unit, groupIdx, personName }: PersonnelInspectionTarget) => {
      if (!currentUser || !canInspectPersonnelPanels) return;
      if (
        !isSuperAdmin &&
        !canAdminManageUnit(unit, myAdminDoc, false, {
          knownUnits: allUnits,
          activeAssignmentId,
        })
      ) {
        triggerShiftToast(
          'Yetki Sınırı',
          'Yalnızca yetkili olduğunuz kurumlardaki kayıtlı personellerin panellerine girebilirsiniz.',
          'custom'
        );
        return;
      }

      const cleanName = (personName || '').trim();
      if (!cleanName) return;

      // Verify target person exists in this unit's registered roster
      let resolvedGroupIdx = Math.max(0, Math.min(groupIdx, Math.max(0, (unit.numGroups || 1) - 1)));
      let canonicalName = '';
      for (let g = 0; g < Math.max(unit.numGroups || 0, (unit.groupNames || []).length); g++) {
        const members = resolveSlotPersonnelList(unit.groupNames?.[g], unit.groupMembers?.[g]);
        const hit = members.find((m) => isSamePersonNameTR(m, cleanName));
        if (hit) {
          canonicalName = hit;
          resolvedGroupIdx = g;
          break;
        }
      }
      if (
        !canonicalName &&
        unit.unitSupervisorName &&
        isSamePersonNameTR(unit.unitSupervisorName, cleanName)
      ) {
        canonicalName = unit.unitSupervisorName.trim();
        resolvedGroupIdx = 0;
      }
      if (!canonicalName) {
        triggerShiftToast(
          'Personel Bulunamadı',
          `${cleanName} seçili kurumun kayıtlı vardiya listesinde bulunamadı.`,
          'custom'
        );
        return;
      }

      const nextSession: ImpersonatedPersonnelSession = {
        unitId: unit.id,
        unitName: unit.name,
        groupIdx: resolvedGroupIdx,
        personName: canonicalName,
      };
      setPreviewAdminSession(null);
      impersonatedPersonnelRef.current = nextSession;
      setImpersonatedPersonnel(nextSession);
      try {
        sessionStorage.setItem(IMPERSONATED_PERSONNEL_STORAGE_KEY, JSON.stringify(nextSession));
      } catch {
        // ignore storage errors
      }

      const prevSettings = settingsRef.current;
      const consentTimestamp = prevSettings.kvkkAcceptedAt || new Date().toISOString();

      setActiveUnit(unit);
      activeUnitRef.current = unit;
      const { nextSettings, nextRefs } = applyUnitDocToLocalState(
        unit,
        prevSettings,
        refHistoryRef.current,
        resolvedGroupIdx,
        canonicalName
      );

      // Preserve the admin's own personnel/admin bindings while inspecting another employee's panel
      const inspectedSettings: AppSettings = {
        ...nextSettings,
        weatherCity: unit.city || nextSettings.weatherCity,
        personnelUnitId: prevSettings.personnelUnitId,
        personnelWorkerName: prevSettings.personnelWorkerName,
        personnelGroupIdx: prevSettings.personnelGroupIdx,
        adminUnitId: prevSettings.adminUnitId || unit.id,
        activeWorkerName: canonicalName,
        appRoleMode: 'personnel',
        verifiedAuthRole: 'personnel',
        onboardingCompleted: true,
        kvkkAccepted: true,
        kvkkAcceptedAt: consentTimestamp,
      };

      setSettings(inspectedSettings);
      settingsRef.current = inspectedSettings;
      saveStoredSettings(inspectedSettings);
      setRefHistory(nextRefs);
      refHistoryRef.current = nextRefs;
      saveStoredRefHistory(nextRefs);
      setConfigured(true);
      configuredRef.current = true;
      saveStoredConfigured(true);

      activateOrCreateIsolatedWorkerProfile(
        canonicalName,
        resolvedGroupIdx,
        nextRefs,
        unit.name,
        '112 Personeli'
      );

      setCalendarGroupIdx(-1);
      setShowFirstLaunchAuth(false);
      setShowBureauModal(false);
      setShowSettingsModal(false);
      setShowPersonnelPickerModal(false);
      setShowRosterTable(false);
      setActiveTab('home');
    },
    [
      activateOrCreateIsolatedWorkerProfile,
      canInspectPersonnelPanels,
      currentUser,
      isSuperAdmin,
      myAdminDoc,
      triggerShiftToast,
    ]
  );

  const handleSelectAdminPreview = useCallback(
    (target: AdminPanelPreviewTarget) => {
      if (!currentUser || !isSuperAdmin) return;
      clearImpersonatedPersonnel();
      setPreviewAdminSession(target);
      setShowPersonnelPickerModal(false);
      setShowSettingsModal(false);
      setShowRosterTable(false);
      setShowFirstLaunchAuth(false);

      const scopedUnits = allUnits.filter((u) =>
        canAdminManageUnit(u, target.adminDoc, false, {
          knownUnits: allUnits,
          activeAssignmentId: target.adminDoc.assignments?.[0]?.id || null,
        })
      );
      const preferredUnit =
        (target.preferredUnitId && scopedUnits.find((u) => u.id === target.preferredUnitId)) ||
        scopedUnits[0] ||
        null;

      const prevSettings = settingsRef.current;
      const consentTimestamp = prevSettings.kvkkAcceptedAt || new Date().toISOString();
      if (prevSettings.appRoleMode !== 'admin') {
        const nextAdminSettings: AppSettings = {
          ...prevSettings,
          appRoleMode: 'admin',
          verifiedAuthRole: 'admin',
          onboardingCompleted: true,
          kvkkAccepted: true,
          kvkkAcceptedAt: consentTimestamp,
          adminUnitId: preferredUnit?.id || prevSettings.adminUnitId,
        };
        setSettings(nextAdminSettings);
        settingsRef.current = nextAdminSettings;
        saveStoredSettings(nextAdminSettings);
      }

      if (preferredUnit) {
        handleSelectActiveUnit(preferredUnit, preferredUnit.refGroupIdx);
      } else {
        handleSelectActiveUnit(null);
      }

      setAdminRosterUnitSelected(true);
      setBureauInitialSection('overview');
      setAdminWorkspaceView('overview');
      triggerShiftToast(
        'Yönetici Paneli Önizlemesi',
        `${target.label} (${target.roleShortLabel}) görünümü açıldı.`,
        'custom'
      );
    },
    [
      allUnits,
      clearImpersonatedPersonnel,
      currentUser,
      handleSelectActiveUnit,
      isSuperAdmin,
      triggerShiftToast,
    ]
  );

  const handleExitAdminPreview = useCallback(() => {
    setPreviewAdminSession(null);
    triggerShiftToast(
      'Ana Yönetici Görünümü',
      'Tam yetkili Ana Yönetici paneline geri dönüldü.',
      'custom'
    );
  }, [triggerShiftToast]);

  const handleSwitchPortalRole = useCallback(
    (targetRole: AppRoleMode) => {
      if (!currentUser || !isAuthorizedAdmin) return;
      clearImpersonatedPersonnel();
      setPreviewAdminSession(null);
      setShowPersonnelPickerModal(false);
      if (targetRole === 'personnel') {
        if (!canSwitchToPersonnelPortal) {
          triggerShiftToast(
            'Personel Geçişi Kapalı',
            'Yönetici hesabınız herhangi bir vardiya listesinde kayıtlı personel olmadığı için personel sayfasına geçiş yapılamaz.',
            'custom'
          );
          return;
        }
        const matched =
          adminPersonnelRosterMatch ||
          findPersonnelUnitMatch(
            allUnits,
            settingsRef.current.personnelUnitId || settingsRef.current.activeUnitId || '',
            [settingsRef.current.personnelWorkerName, myAdminDoc?.name, currentUser.displayName],
            currentUser
          );
        if (matched && matched.matchedByMember && matched.unit && matched.memberName) {
          handleCompleteFirstLaunchLogin({
            roleMode: 'personnel',
            selectedUnit: matched.unit,
            selectedCity: matched.unit.city,
            groupIdx: matched.groupIdx,
            workerName: matched.memberName,
            workerRole: isSuperAdmin
              ? 'Ana Yönetici (Personel Modu)'
              : isTestAdminUser
              ? 'Test Admini (Personel Modu)'
              : '112 Personeli',
            kvkkAccepted: true,
          });
          return;
        }
        // Only Ana Yönetici (isSuperAdmin) may enter Personnel preview without being listed in a roster
        if (!isSuperAdmin) {
          return;
        }
        const fallback = pickTestAdminPersonnelFallback(
          allUnits,
          myAdminDoc,
          isSuperAdmin,
          currentUser.displayName
        );
        handleCompleteFirstLaunchLogin({
          roleMode: 'personnel',
          selectedUnit: fallback.unit,
          selectedCity: fallback.unit?.city || settingsRef.current.weatherCity,
          groupIdx: fallback.groupIdx,
          workerName: fallback.workerName,
          workerRole: 'Ana Yönetici (Personel Önizleme)',
          kvkkAccepted: true,
        });
        return;
      }

      if (!canSwitchToAdminPortal) return;
      const targetAdminUnit =
        accessibleAdminUnits.find((u) => u.id === settingsRef.current.adminUnitId) ||
        accessibleAdminUnits[0] ||
        null;
      setShowSettingsModal(false);
      handleCompleteFirstLaunchLogin({
        roleMode: 'admin',
        selectedUnit: targetAdminUnit,
        selectedCity: targetAdminUnit?.city || settingsRef.current.weatherCity,
        groupIdx: targetAdminUnit?.refGroupIdx ?? 0,
        workerName: '',
        openBureauCreator: !targetAdminUnit,
        kvkkAccepted: true,
      });
    },
    [
      accessibleAdminUnits,
      adminPersonnelRosterMatch,
      allUnits,
      canSwitchToAdminPortal,
      canSwitchToPersonnelPortal,
      clearImpersonatedPersonnel,
      currentUser,
      handleCompleteFirstLaunchLogin,
      isAuthorizedAdmin,
      isSuperAdmin,
      isTestAdminUser,
      myAdminDoc,
      triggerShiftToast,
    ]
  );

  // Merge personal local notes with official bureau cloud notes STRICTLY isolated to the active institution
  const combinedNotes = useMemo<NoteItem[]>(() => {
    if (!activeUnit) {
      return notes;
    }

    const isSecurityInstitution =
      activeUnit.institutionType === 'GUVENLIK' ||
      /güvenlik|guvenlik|koruma/i.test(`${activeUnit.name || ''} ${activeUnit.unitCode || ''}`);

    const activeUnitMembers: string[] = [];
    for (let g = 0; g < activeUnit.numGroups; g++) {
      activeUnitMembers.push(
        ...resolveSlotPersonnelList(activeUnit.groupNames[g], activeUnit.groupMembers[g])
      );
    }

    const filteredCloudNotes = activeUnitCloudNotes.filter((cn) => {
      if (cn.unitId && cn.unitId !== activeUnit.id) return false;
      if (
        !isSecurityInstitution &&
        isKutahyaSecurityGuardName(cn.personName) &&
        !activeUnitMembers.some((m) => isSamePersonNameTR(m, cn.personName))
      ) {
        return false;
      }
      return true;
    });

    const cloudConverted = convertCloudNotesToLocalNotes(filteredCloudNotes, activeUnit);

    const matchingLocalNotes = notes.filter((ln) => {
      // Never leak Kütahya Security guard notes into a non-Security institution
      if (
        !isSecurityInstitution &&
        isKutahyaSecurityGuardName(ln.swapMyPerson) &&
        !activeUnitMembers.some((m) => isSamePersonNameTR(m, ln.swapMyPerson || ''))
      ) {
        return false;
      }
      // Deduplicate any local note that already exists in official cloud notes for the same date, type, and person
      const isDuplicateOfCloud = cloudConverted.some(
        (cn) =>
          cn.date === ln.date &&
          cn.type === ln.type &&
          isSamePersonNameTR(cn.swapMyPerson || '', ln.swapMyPerson || '') &&
          isSamePersonNameTR(cn.swapWithPerson || '', ln.swapWithPerson || '')
      );
      if (isDuplicateOfCloud) {
        return false;
      }
      if (ln.unitId) {
        return ln.unitId === activeUnit.id;
      }
      // For legacy local notes without unitId, only include if the note's person is explicitly in this activeUnit
      const notePerson = (ln.swapMyPerson || '').trim();
      if (!notePerson) return false;
      return activeUnitMembers.some((m) => isSamePersonNameTR(m, notePerson));
    });

    return [...cloudConverted, ...matchingLocalNotes];
  }, [notes, activeUnit, activeUnitCloudNotes]);

  const activeProfile =
    profiles.find((p) => p.id === activeProfileId) || profiles[0];

  // Resolve the active individual worker name (from unit worker selection, cloud profile, active profile, or verified Google account match)
  const effectiveWorkerName = useMemo(() => {
    const profileName = (activeProfile?.name || '').trim();
    const isGenericProfileName =
      !profileName ||
      profileName === 'Ana Profilim' ||
      profileName === 'Varsayılan' ||
      profileName === 'Profil 1';

    const candidates = [
      isImpersonatingPersonnel ? (impersonatedPersonnel?.personName || '').trim() : '',
      (settings.activeWorkerName || '').trim(),
      isImpersonatingPersonnel ? '' : (cloudUserProfile?.workerName || '').trim(),
      isGenericProfileName ? '' : profileName,
    ].filter(Boolean);

    const allMembers: string[] = [];
    for (let g = 0; g < settings.numGroups; g++) {
      const members = resolveSlotPersonnelList(settings.groupNames[g], settings.groupMembers[g]);
      allMembers.push(...members);
    }

    // 1. Prefer any candidate that matches an official member in settings.groupMembers or 1-person groupNames
    for (const cand of candidates) {
      const canonical = allMembers.find((m) => isSamePersonNameTR(m, cand));
      if (canonical) return canonical;
    }

    // 2. Next, check if the signed-in Google account matches an official member in settings.groupMembers
    if (!isImpersonatingPersonnel && currentUser && allMembers.length > 0) {
      const googleMatched = allMembers.find(
        (m) => verifyGoogleAccountMatchesPerson(m, currentUser).matched
      );
      if (googleMatched) return googleMatched;
      if (currentUser.displayName) {
        const displayMatched = allMembers.find((m) =>
          isSamePersonNameTR(m, currentUser.displayName || '')
        );
        if (displayMatched) return displayMatched;
      }
    }

    // 3. Fallback to first candidate if present
    return candidates[0] || '';
  }, [
    isImpersonatingPersonnel,
    impersonatedPersonnel?.personName,
    settings.activeWorkerName,
    settings.numGroups,
    settings.groupNames,
    settings.groupMembers,
    activeProfile?.name,
    cloudUserProfile?.workerName,
    currentUser,
  ]);

  // Load strictly isolated local notes whenever the active personnel or active unit changes
  useEffect(() => {
    if (settings.appRoleMode === 'admin') return;
    const workerNotes = loadStoredNotesForWorker(effectiveWorkerName, activeUnit?.id);
    setNotes(workerNotes);
  }, [effectiveWorkerName, activeUnit?.id, settings.appRoleMode]);

  // Strictly personal notes for individual calendar / home / quick-note views:
  // 1) Logging in as another personnel MUST NEVER show the previous personnel's leaves/swaps/notes!
  // 2) Another member of the same group taking leave MUST NOT appear on this user's personal calendar!
  // 3) Admin shift changes (Nöbet Değişimi, Ek Nöbet, İcap, İzin, Nöbet Boşa Çıkarma) immediately reflect on the worker's calendar!
  const personalCombinedNotes = useMemo<NoteItem[]>(() => {
    const myGroupIdx =
      refHistory && refHistory.length > 0 ? refHistory[refHistory.length - 1].myGroupIdx : 0;

    if (settings.appRoleMode === 'admin') {
      // When admin selects a specific group (calendarGroupIdx >= 0) or has an activeWorkerName, filter appropriately
      return combinedNotes.filter((it) => {
        if (effectiveWorkerName) {
          const notePerson = (it.swapMyPerson || '').trim();
          const swapPartner = (it.swapWithPerson || '').trim();
          return (
            (Boolean(notePerson) && isSamePersonNameTR(effectiveWorkerName, notePerson)) ||
            (it.type === 'Nöbet Değişimi' &&
              Boolean(swapPartner) &&
              isSamePersonNameTR(effectiveWorkerName, swapPartner))
          );
        }
        return false;
      });
    }

    return combinedNotes.filter((it) => {
      const notePerson = (it.swapMyPerson || '').trim();
      const swapPartner = (it.swapWithPerson || '').trim();

      // When logged in as a specific named personnel, ONLY notes explicitly belonging to this personnel
      // (or where this personnel is the swap partner) appear on the individual calendar.
      if (effectiveWorkerName) {
        return (
          (Boolean(notePerson) && isSamePersonNameTR(effectiveWorkerName, notePerson)) ||
          (it.type === 'Nöbet Değişimi' &&
            Boolean(swapPartner) &&
            isSamePersonNameTR(effectiveWorkerName, swapPartner))
        );
      }

      // If an institution is selected in individual mode but no worker name is resolved yet, never show unit notes
      if (activeUnit) {
        return false;
      }

      // If no worker name is set (anonymous local usage), never show cloud notes
      if (it.cloudNoteId) {
        return false;
      }

      if (typeof it.targetGroupIdx === 'number' && it.targetGroupIdx !== myGroupIdx) {
        return false;
      }

      if (notePerson) {
        return false;
      }

      return true;
    });
  }, [
    combinedNotes,
    effectiveWorkerName,
    refHistory,
    settings.appRoleMode,
    activeUnit,
  ]);

  const effectiveThemeId = useMemo(
    () => resolveEffectiveThemeId(settings, sunClockNow),
    [settings, sunClockNow]
  );
  const effectiveSettings = useMemo(() => {
    const needsTheme = settings.theme !== effectiveThemeId;
    const needsWorker =
      Boolean(effectiveWorkerName) && settings.activeWorkerName !== effectiveWorkerName;
    if (!needsTheme && !needsWorker) return settings;
    return {
      ...settings,
      theme: effectiveThemeId,
      activeWorkerName: effectiveWorkerName || settings.activeWorkerName,
    };
  }, [settings, effectiveThemeId, effectiveWorkerName]);

  // Akşam hatırlatması, takvim linki ve ana ekran widget'ı. Sunucuda onaylanan izin ve değişimleri de
  // içeren kişisel liste kullanılır. Önizlemede çalışmaz, yoksa cihaza başkasının nöbetleri yazılır.
  const [eveningPrefsVersion, setEveningPrefsVersion] = useState(0);
  useEffect(() => {
    const handleChange = () => setEveningPrefsVersion((v) => v + 1);
    window.addEventListener(EVENING_REMINDER_CHANGED_EVENT, handleChange);
    return () => window.removeEventListener(EVENING_REMINDER_CHANGED_EVENT, handleChange);
  }, []);

  // Nöbet alarmları: onaylı izin ve takaslar dahil edilir, izinli günde alarm çalmaz.
  useEffect(() => {
    if (previewOnly || showFirstLaunchAuth || impersonatedPersonnel) return;
    const timer = window.setTimeout(() => {
      void syncNativeLocalNotificationsForShifts(
        effectiveSettings,
        refHistory,
        personalCombinedNotes
      );
    }, 1200);
    return () => window.clearTimeout(timer);
  }, [previewOnly, showFirstLaunchAuth, impersonatedPersonnel, effectiveSettings, refHistory, personalCombinedNotes]);

  useEffect(() => {
    if (previewOnly || showFirstLaunchAuth || impersonatedPersonnel) return;
    const timer = window.setTimeout(() => {
      void syncEveningReminderNotifications(
        effectiveSettings,
        refHistory,
        personalCombinedNotes,
        getEveningReminderPrefs()
      );
    }, 1500);
    return () => window.clearTimeout(timer);
  }, [previewOnly, showFirstLaunchAuth, impersonatedPersonnel, eveningPrefsVersion, effectiveSettings, refHistory, personalCombinedNotes]);

  useEffect(() => {
    if (previewOnly) return;
    const timer = window.setTimeout(() => {
      void refreshCalendarFeedIfNeeded(effectiveSettings, refHistory, personalCombinedNotes);
    }, 4000);
    return () => window.clearTimeout(timer);
  }, [previewOnly, currentUser?.uid, effectiveSettings, refHistory, personalCombinedNotes]);

  useEffect(() => {
    if (previewOnly) return;
    const sync = () => void syncHomeWidget(effectiveSettings, refHistory, personalCombinedNotes);
    const timer = window.setTimeout(sync, 1500);
    const handleVisible = () => {
      if (document.visibilityState === 'visible') sync();
    };
    document.addEventListener('visibilitychange', handleVisible);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', handleVisible);
    };
  }, [previewOnly, effectiveSettings, refHistory, personalCombinedNotes]);
  const themePreset = getThemePreset(effectiveThemeId);
  const isLight = themePreset.isLight;

  const isPersonnelHomeSkyVisible =
    isSessionVerifiedForMainUI &&
    !isAdminBureauMode &&
    !showRosterTable &&
    activeTab === 'home' &&
    !effectiveSettings.disable3DAnimation;
  const activeStatusBarHex = isPersonnelHomeSkyVisible
    ? themePreset.homeStatusBarHex
    : themePreset.bgPrimary;

  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute('data-theme', themePreset.id);
    try {
      localStorage.setItem(BOOT_THEME_KEY, themePreset.id);
    } catch {
      // Depolama kapalıysa açılış ekranı ayarlardaki temayı kullanır.
    }
    if (themePreset.isLight) {
      root.classList.add('light');
      root.classList.remove('dark');
    } else {
      root.classList.add('dark');
      root.classList.remove('light');
    }
    void syncSystemChrome({
      isLight: themePreset.isLight,
      themeColorHex: activeStatusBarHex,
    });
  }, [themePreset, activeStatusBarHex]);

  // Android hardware back button support (Capacitor App plugin) — closes active overlays step-by-step
  useAndroidBackButton(
    useCallback(() => {
      if (showPersonnelPickerModal) {
        setShowPersonnelPickerModal(false);
        return true;
      }
      if (previewDocument) {
        setPreviewDocument(null);
        return true;
      }
      if (selectedCalendarDateForNote) {
        setSelectedCalendarDateForNote(null);
        return true;
      }
      if (showAnnouncementModal) {
        setShowAnnouncementModal(false);
        return true;
      }
      if (showSettingsModal) {
        if (settingsBackRef.current?.()) return true;
        setShowSettingsModal(false);
        return true;
      }
      if (showBureauModal) {
        setShowBureauModal(false);
        return true;
      }
      if (showProfileModal) {
        setShowProfileModal(false);
        return true;
      }
      if (showDevModal) {
        setShowDevModal(false);
        return true;
      }
      if (showTestModal) {
        setShowTestModal(false);
        return true;
      }
      if (showRosterTable) {
        setShowRosterTable(false);
        return true;
      }
      if (!isAdminBureauMode && activeTab === 'calendar') {
        setActiveTab('home');
        return true;
      }
      return false;
    }, [
      showPersonnelPickerModal,
      previewDocument,
      selectedCalendarDateForNote,
      showAnnouncementModal,
      showSettingsModal,
      showBureauModal,
      showProfileModal,
      showDevModal,
      showTestModal,
      showRosterTable,
      isAdminBureauMode,
      activeTab,
    ])
  );

  useEffect(() => {
    if (isAdminBureauMode && activeTab !== 'home') {
      setActiveTab('home');
    }
  }, [isAdminBureauMode, activeTab]);

  useEffect(() => {
    if (showRosterTable && !hasMountedRoster) {
      setHasMountedRoster(true);
    }
  }, [showRosterTable, hasMountedRoster]);

  const {
    carouselTrackRef,
    skipSlideTransition,
    switchPersonnelTab,
    swipeHandlers,
  } = useSwipeTabs({
    activeTab,
    setActiveTab,
    isAdminBureauMode,
    showRosterTable,
    setShowRosterTable,
  });

  const {
    activePersonnelIdentity,
    adminNonGroupAnnouncements,
    adminGroupChangeNotifications,
    personnelVisibleAnnouncements,
    personnelGroupChangeNotifications,
    personnelVisibleRejectedRequests,
    unreadAnnouncements,
    unreadGroupChangeNotifications,
    unreadRejectedLeaveRequests,
    userSupervisedGroups,
    personnelActionableRequests,
    personnelApprovedPetitions,
    hasUnreadAnnouncement,
    hasUnreadRejectedLeaveRequest,
    totalPersonnelInboxCount,
    totalUnreadPersonalNotifCount,
    hasUnreadPersonalNotif,
    busyInboxApprovalId,
    inboxRejectingId,
    setInboxRejectingId,
    inboxRejectReason,
    setInboxRejectReason,
    adminAnnTitle,
    setAdminAnnTitle,
    adminAnnContent,
    setAdminAnnContent,
    adminAnnAttachName,
    setAdminAnnAttachName,
    adminAnnAttachType,
    setAdminAnnAttachType,
    adminAnnAttachDataUrl,
    setAdminAnnAttachDataUrl,
    publishingAdminAnn,
    handleOpenAnnouncementModal,
    handleDeletePersonalAnnouncement,
    handleDeletePersonalRejectedRequest,
    handleClearAllPersonalNotifications,
    handleMarkAllAnnouncementsReadAndClose,
    handleMarkAllRejectedRequestsReadAndClose,
    handleQuickApproveFromPersonalInbox,
    handleQuickRejectFromPersonalInbox,
    handleDownloadAnnouncementAttachment,
    handleSelectAdminAnnouncementFile,
    handlePublishAdminAnnouncement,
    handleDeleteAdminAnnouncement,
  } = usePersonalInbox({
    preview: isImpersonatingPersonnel ? impersonatedPersonnel : null,
    activeUnit,
    activeUnitRef,
    settings,
    settingsRef,
    refHistoryRef,
    activeProfile,
    effectiveWorkerName,
    currentUser,
    myAdminDoc,
    isAdminBureauMode,
    isSuperAdmin,
    isAuthorizedAdmin,
    isSessionVerifiedForMainUI,
    activeUnitAnnouncements,
    announcementsLoadedUnitId,
    activeUnitLeaveRequests,
    cloudUserProfile,
    cloudUserProfileResolved,
    setShowAnnouncementModal,
    triggerShiftToast,
    knownUnits: allUnits,
  });

  return (
    <PersonnelLeaveContext.Provider value={isImpersonatingPersonnel ? leaveConfirmation : null}>
    <div
      className={`relative w-full h-dvh max-h-screen ${
        isPersonnelHomeSkyVisible ? '' : 'safe-pt'
      } transition-colors duration-200 overflow-hidden flex flex-col justify-between bg-[var(--bg)] text-[var(--text)]`}
    >
      {currentUser && !previewOnly && !isSuperAdmin && <DelegationNotices key={currentUser.uid} uid={currentUser.uid} manager={!!myAdminDoc} units={allUnits} isLight={isLight} />}
      {previewOnly && (
        <DelegationBar
          key={JSON.stringify([currentUser?.uid, activeUnit?.id, previewAdminSession?.key, impersonatedPersonnel?.personName])}
          requestOpener={openDelegatedRequest}
          onAdminSession={setAdminSession}
          actor={isRootSuperAdminEmail(currentUser?.email) ? currentUser : null}
          unit={activeUnit}
          person={isImpersonatingPersonnel && impersonatedPersonnel?.unitId===activeUnit?.id ? impersonatedPersonnel?.personName : undefined}
          target={isPreviewingAdminPanel && previewAdminSession?.mode==='registered_admin' ? previewAdminSession : null}
          requests={isImpersonatingPersonnel ? personnelActionableRequests : activeUnitLeaveRequests}
          exit={()=>isPreviewingAdminPanel ? handleExitAdminPreview() : handleSwitchPortalRole('admin')}
        />
      )}
      {activeUnit && currentUser?.emailVerified && isSessionVerifiedForMainUI && (
        <DirectorNotices
          key={JSON.stringify([currentUser.uid, activeUnit.id, previewAdminSession?.key, impersonatedPersonnel?.personName, previewOnly])}
          storageKey={`director-notices:${currentUser.uid}:${activeUnit.id}:${previewOnly ? 'preview' : 'own'}`}
          preview={previewOnly}
          requests={activeUnitLeaveRequests.filter(r => r.unitId === activeUnit.id)}
          groups={isAdminBureauMode
            ? bureauNoticeGroups(activeUnit, previewAdminOverride?.adminDoc ?? myAdminDoc, previewAdminOverride ? null : activeAssignmentId)
            : userSupervisedGroups}
        />
      )}
      {activeUnit && isSuperAdmin && isAdminBureauMode && !previewOnly && isSessionVerifiedForMainUI && (
        <div className="shrink-0 max-h-28 overflow-auto">
          {activeUnitLeaveRequests.map(r => {
            const group = pendingLeaveDestination(activeUnit, r);
            if (group === null) return null;
            return (
              <div key={r.id} className="bg-amber-100 text-amber-950 px-3 py-2 text-xs">
                {r.personName} · {r.startDate} · {r.type} {r.groupIdx + 1}. grupta bekliyor.
                <button type="button" disabled={correctingLeave} className="ml-2 font-bold underline"
                  onClick={async () => {
                    setCorrectingLeave(true);
                    try {
                      await correctPendingLeaveGroup(r, group);
                      triggerShiftToast('Grup düzeltildi', 'Talep güncel grubun GS onayına iletildi.', 'custom');
                    } catch (err) {
                      triggerShiftToast('Grup düzeltilemedi', err instanceof Error ? err.message : 'İşlem başarısız.', 'custom');
                    } finally {
                      setCorrectingLeave(false);
                    }
                  }}>
                  {group + 1}. grubun GS onayına yönlendir
                </button>
              </div>
            );
          })}
        </div>
      )}
      {activeUnit && leaveReadError && isSessionVerifiedForMainUI && (
        <div role="alert" className="shrink-0 px-3 py-2 text-xs bg-amber-100 text-amber-950">
          {leaveReadError}{' '}
          <button type="button" className="underline font-bold" onClick={() => setLeaveRetry(n => n + 1)}>
            Tekrar dene
          </button>
        </div>
      )}
      {/* Offline Connection Indicator (Web/PWA & Mobile) */}
      <OfflineIndicator lastUpdatedAt={lastSyncAt} />

      {/* Server-Connected In-App Live Update Banner / Mandatory Update Modal */}
      <AppUpdateBanner update={appUpdate} isLight={isLight} />

      {/* Toast Notification */}
      <ToastNotification
        toast={activeToast}
        onClose={() => setActiveToast(null)}
      />

      {/* FIRST-LAUNCH FULL-SCREEN LOGIN & ROLE SELECTION GATE (Strict Fail-Closed Guard) */}
      {isAuthSessionChecking && !isAndroidAuthBridge ? (
        <MainAppSkeleton
          isLight={isLight}
          label="Oturum açılıyor"
          variant={isAdminBureauMode ? 'admin' : 'personnel'}
          groupCount={effectiveSettings.numGroups}
        />
      ) : !isSessionVerifiedForMainUI && !isAndroidAuthBridge ? (
        <FirstLaunchAuthScreen
          settings={effectiveSettings}
          refHistory={refHistory}
          allUnits={allUnits}
          unitsLoaded={unitsLoaded || unitsUnreachable}
          accessDenied={accessDenied}
          onRetryAccess={retryUnits}
          activeUnit={activeUnit}
          currentUser={currentUser}
          myAdminDoc={myAdminDoc}
          adminDocResolved={adminDocResolved}
          cloudUserProfile={cloudUserProfile}
          isSuperAdmin={isSuperAdmin}
          isAuthorizedAdmin={isAuthorizedAdmin}
          isLight={isLight}
          initialWorkerRole={activeProfile?.role}
          initialAvatarColor={activeProfile?.avatarColor}
          onUpdateSettings={handleUpdateSettings}
          onCompleteLogin={handleCompleteFirstLaunchLogin}
        />
      ) : (
        <>
          {/* FLOATING NOTIFICATION BUTTONS STAYING DIRECTLY ON TOP OF THE THEME (TIMED + SWIPE TO DISMISS) */}
          {!isAdminBureauMode &&
            !showRosterTable &&
            (personnelActionableRequests.length > 0 ||
              hasUnreadAnnouncement ||
              hasUnreadRejectedLeaveRequest) && (
              <div className="fixed top-3 right-3 z-40 pointer-events-none flex flex-col items-end gap-1.5">
                {personnelActionableRequests.length > 0 && (
                  <SwipeableTimedTopPill
                    pillKey={`act-${personnelActionableRequests.map((r) => `${r.id}:${r.status}`).join(',')}`}
                    durationMs={5000}
                  >
                    <button
                      type="button"
                      onClick={handleOpenAnnouncementModal}
                      title="Onayınızı Bekleyen Talep"
                      aria-label="Onayınızı Bekleyen Talep"
                      className="relative flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-extrabold shadow-xl transition cursor-pointer bg-amber-500 text-slate-950 border-amber-300 hover:bg-amber-400"
                    >
                      <Crown className="w-3.5 h-3.5 shrink-0" />
                      <span className="max-w-[165px] truncate">Onay Bekleyen Talep</span>
                      <span className="px-1.5 py-0.5 rounded-full text-[9.5px] font-black leading-none bg-slate-950 text-amber-300">
                        {personnelActionableRequests.length}
                      </span>
                    </button>
                  </SwipeableTimedTopPill>
                )}

                {hasUnreadRejectedLeaveRequest && (
                  <SwipeableTimedTopPill
                    pillKey={`rej-${unreadRejectedLeaveRequests.map((r) => r.id).join(',')}`}
                    durationMs={4500}
                    onDismiss={handleMarkAllRejectedRequestsReadAndClose}
                  >
                    <button
                      type="button"
                      onClick={handleOpenAnnouncementModal}
                      title="Reddedilen İzin / Rapor Talebi"
                      aria-label="Reddedilen İzin / Rapor Talebi"
                      className="relative flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-extrabold shadow-xl transition cursor-pointer bg-rose-600 text-white border-rose-400 hover:bg-rose-500"
                    >
                      <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                      <span className="max-w-[155px] truncate">Talep Reddedildi</span>
                      <span className="px-1.5 py-0.5 rounded-full text-[9.5px] font-black leading-none bg-white text-rose-700">
                        {unreadRejectedLeaveRequests.length}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={handleMarkAllRejectedRequestsReadAndClose}
                      title="Reddetme Bildirimini Kapat"
                      aria-label="Reddetme Bildirimini Kapat"
                      className={`w-7 h-7 rounded-full border flex items-center justify-center shadow-lg transition cursor-pointer ${
                        isLight
                          ? 'bg-white/95 text-slate-700 border-slate-300 hover:bg-slate-100'
                          : 'bg-slate-900/95 text-slate-200 border-slate-700 hover:bg-slate-800'
                      }`}
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </SwipeableTimedTopPill>
                )}

                {hasUnreadAnnouncement && (
                  <SwipeableTimedTopPill
                    pillKey={`ann-${unreadAnnouncements.map((a) => a.id).join(',')}-${unreadGroupChangeNotifications.map((g) => g.id).join(',')}`}
                    durationMs={4500}
                    onDismiss={handleMarkAllAnnouncementsReadAndClose}
                  >
                    <button
                      type="button"
                      onClick={handleOpenAnnouncementModal}
                      title="Genel Kurum Duyurusu"
                      aria-label="Genel Kurum Duyurusu"
                      className="relative flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-extrabold shadow-xl transition cursor-pointer bg-amber-500 text-slate-950 border-amber-300 hover:bg-amber-400"
                    >
                      <Bell className="w-3.5 h-3.5 shrink-0" />
                      <span className="max-w-[140px] truncate">Genel Duyuru</span>
                      <span className="px-1.5 py-0.5 rounded-full text-[9.5px] font-black leading-none bg-slate-950 text-amber-300">
                        {unreadAnnouncements.length + unreadGroupChangeNotifications.length}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={handleMarkAllAnnouncementsReadAndClose}
                      title="Duyuru Bildirimini Kapat"
                      aria-label="Duyuru Bildirimini Kapat"
                      className={`w-7 h-7 rounded-full border flex items-center justify-center shadow-lg transition cursor-pointer ${
                        isLight
                          ? 'bg-white/95 text-slate-700 border-slate-300 hover:bg-slate-100'
                          : 'bg-slate-900/95 text-slate-200 border-slate-700 hover:bg-slate-800'
                      }`}
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </SwipeableTimedTopPill>
                )}
              </div>
            )}

          {/* MAIN VIEWPORT (Desktop/Tablet Unified Admin Console in Admin Mode | 2-Page Swipe Carousel in Personnel Mode) */}
          {isAdminBureauMode ? (
            <div className="flex-1 w-full min-h-0 flex flex-col overflow-hidden">
              {isPreviewingAdminPanel && previewAdminSession && (
                <div
                  className={`w-full shrink-0 z-30 border-b px-2.5 sm:px-4 py-1.5 flex items-center justify-between gap-2 ${
                    isLight
                      ? 'bg-amber-50/95 border-amber-200 text-slate-900'
                      : 'bg-[#1a1306]/95 border-amber-500/35 text-amber-50'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 ${
                        isLight
                          ? 'bg-amber-600 text-white'
                          : 'bg-amber-500/25 text-amber-300 border border-amber-400/40'
                      }`}
                    >
                      <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                    </span>
                    <div className="min-w-0 leading-tight">
                      <div className="text-[11px] sm:text-xs font-extrabold truncate">
                        {rootPanel ? 'Süper yönetici · Kendi hesabınızla işlem yapıyorsunuz' : 'Önizleme: ' + previewAdminSession.label}
                      </div>
                      <div
                        className={`text-[10px] truncate ${
                          isLight ? 'text-amber-900/75' : 'text-amber-200/75'
                        }`}
                      >
                        {previewAdminSession.roleShortLabel} · {previewAdminSession.scopeSummary}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => openPanelPicker('admin')}
                      className={`h-7 px-2.5 rounded-lg border text-[11px] font-bold inline-flex items-center gap-1 transition cursor-pointer whitespace-nowrap ${
                        isLight
                          ? 'bg-white hover:bg-amber-100/70 border-amber-300 text-amber-900'
                          : 'bg-amber-950/60 hover:bg-amber-900/70 border-amber-500/45 text-amber-200'
                      }`}
                      title="Başka Yönetici veya Personel Paneli Seç"
                    >
                      <Eye className="w-3 h-3 shrink-0" aria-hidden="true" />
                      <span>Değiştir</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleExitAdminPreview}
                      className="h-7 px-2.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-bold inline-flex items-center gap-1 transition cursor-pointer whitespace-nowrap"
                      title="Ana Yönetici Görünümüne Dön"
                    >
                      <ArrowLeft className="w-3 h-3 shrink-0" aria-hidden="true" />
                      <span>Ana Yönetici</span>
                    </button>
                  </div>
                </div>
              )}

              <AdminWorkspaceShell
                isLight={isLight}
                activeView={adminWorkspaceView}
                onSelectView={(view) => {
                  setAdminWorkspaceView(view);
                  if (view !== 'roster') {
                    setBureauInitialSection(view);
                  }
                }}
                allUnits={accessibleAdminUnits}
                activeUnit={activeUnit}
                onSelectUnit={(unit) => {
                  setAdminRosterUnitSelected(true);
                  handleSelectActiveUnit(unit, unit?.refGroupIdx);
                }}
                onRequestNewUnit={() => {
                  setBureauInitialSection('identity');
                  setAdminWorkspaceView('units');
                  setNewUnitRequestNonce((n) => n + 1);
                }}
                pendingLeaveRequestsCount={pendingLeaveRequestsCount}
                pendingAccessCount={pendingAccessCount}
                activeAnnouncementsCount={activeUnitAnnouncements.length}
                dutyQueryDate={dutyQueryDate}
                dutyQueryTime={dutyQueryTime}
                showDesktopLivePanel={showDesktopLivePanel}
                onToggleDesktopLivePanel={() => setShowDesktopLivePanel((v) => !v)}
                adminDisplayName={
                  previewAdminOverride
                    ? previewAdminOverride.displayName
                    : currentUser?.displayName || 'Yetkili Yönetici'
                }
                adminRoleLabel={
                  previewAdminOverride
                    ? previewAdminSession?.roleShortLabel || 'Yönetici Önizleme'
                    : effectiveIsSuperAdmin
                    ? 'Ana Yönetici'
                    : getAdminRoleMeta(myAdminDoc?.assignments?.find(a => a.id === activeAssignmentId)?.adminRole ?? myAdminDoc?.adminRole).shortLabel
                }
                isSuperAdmin={previewAdminOverride ? false : effectiveIsSuperAdmin}
                myAdminDoc={previewAdminOverride ? previewAdminOverride.adminDoc : myAdminDoc}
                userEmail={previewAdminOverride ? previewAdminOverride.email : currentUser?.email}
                userUid={previewAdminOverride ? null : currentUser?.uid}
                activeAssignmentId={
                  previewAdminOverride
                    ? previewAdminOverride.adminDoc.assignments?.[0]?.id || null
                    : activeAssignmentId
                }
                canPreviewAdminPanels={isSuperAdmin}
                onOpenPersonnelPanelPicker={
                  canInspectPersonnelPanels
                    ? () => openPanelPicker(isSuperAdmin ? 'admin' : 'personnel')
                    : undefined
                }
                onSwitchToPersonnelMode={
                  canSwitchToPersonnelPortal ? () => handleSwitchPortalRole('personnel') : undefined
                }
                onOpenFirstLaunchScreen={() => {
                  void enterLoginGate(false);
                }}
                onSignOut={() => {
                  void enterLoginGate(true);
                }}
              >
              {/* Roster Table (kept mounted for instant tab switching & preserved scroll/zoom) */}
              <div
                className={
                  adminWorkspaceView === 'roster'
                    ? 'flex-1 w-full min-h-0 flex flex-col overflow-hidden'
                    : 'hidden'
                }
              >
                <ShiftRosterTableModal
                  key="admin_home_roster"
                  settings={effectiveSettings}
                  refHistory={refHistory}
                  notes={combinedNotes}
                  localNotes={notes}
                  activeUnitCloudNotes={activeUnitCloudNotes}
                  activeUnitLeaveRequests={activeUnitLeaveRequests}
                  onSaveLocalNotes={(newLocalNotes) => handleSaveNotes(newLocalNotes, refHistory)}
                  onUpdateSettings={handleUpdateSettings}
                  onSaveReference={handleSaveDirectReference}
                  onTriggerToast={(title, msg) => triggerShiftToast(title, msg, 'custom')}
                  activeProfileName={undefined}
                  calendarYear={calendarYear}
                  calendarMonth={calendarMonth}
                  onMonthChange={(y, m) => {
                    setCalendarYear(y);
                    setCalendarMonth(m);
                  }}
                  onOpenNoteForDate={(iso) => setSelectedCalendarDateForNote(iso)}
                  allUnits={accessibleAdminUnits}
                  unitsLoaded={unitsLoaded}
                  unitsUnreachable={unitsUnreachable}
                  onRetryUnits={retryUnits}
                  activeUnit={activeUnit}
                  isAdminBureauMode={true}
                  readOnlyPreview={isReadOnlyPreview}
                  embeddedAsAdminHome={true}
                  desktopWorkspaceMode={isAdminWideViewport}
                  externalShowLivePanel={showDesktopLivePanel}
                  isVisible={adminWorkspaceView === 'roster'}
                  showAdminWelcome={!adminRosterUnitSelected}
                  onDismissAdminWelcome={() => setAdminRosterUnitSelected(true)}
                  adminDisplayName={currentUser?.displayName || 'Yetkili Yönetici'}
                  dutyQueryDate={dutyQueryDate}
                  dutyQueryTime={dutyQueryTime}
                  pendingLeaveRequestsCount={pendingLeaveRequestsCount}
                  activeAnnouncementsCount={activeUnitAnnouncements.length}
                  onSelectUnit={(unit) => {
                    setAdminRosterUnitSelected(true);
                    handleSelectActiveUnit(unit, unit?.refGroupIdx);
                  }}
                  onOpenBureauModal={(section = 'overview') => {
                    setBureauInitialSection(section);
                    setAdminWorkspaceView(mapAdminSectionToWorkspaceView(section));
                  }}
                  onOpenAnnouncementModal={handleOpenAnnouncementModal}
                  onOpenSettings={() => {
                    setBureauInitialSection('app_settings');
                    setAdminWorkspaceView('app_settings');
                  }}
                  onClose={() => setAdminWorkspaceView('overview')}
                />
              </div>

              {/* Embedded Full-Viewport Management Console across Desktop, Tablet, and Mobile */}
              {adminWorkspaceView !== 'roster' && (
                <BureauAdminModal key={rootPanel ? 'root-session' : 'standard'}
                  settings={effectiveSettings}
                  refHistory={refHistory}
                  notes={combinedNotes}
                  allUnits={accessibleAdminUnits}
                  activeUnit={activeUnit}
                  activeUnitCloudNotes={activeUnitCloudNotes}
                  activeUnitLeaveRequests={activeUnitLeaveRequests}
                  activeUnitAnnouncements={activeUnitAnnouncements}
                  isLight={isLight}
                  initialSection={bureauInitialSection}
                  embeddedInWorkspace={true}
                  requestNewUnitNonce={newUnitRequestNonce}
                  onConsumeNewUnitRequest={() => setNewUnitRequestNonce(0)}
                  onSectionChange={(sec) => {
                    setBureauInitialSection(sec);
                    setAdminWorkspaceView(mapAdminSectionToWorkspaceView(sec));
                  }}
                  onSelectActiveUnit={(unit, grpIdx) => {
                    setAdminRosterUnitSelected(true);
                    handleSelectActiveUnit(unit, grpIdx);
                  }}
                  onUpdateSettings={handleUpdateSettings}
                  onSaveNotes={handleSaveNotes}
                  onResetAll={handleResetAll}
                  onResyncFromServer={handleResyncFromServer}
                  onOpenRosterTable={() => {
                    setAdminRosterUnitSelected(true);
                    setAdminWorkspaceView('roster');
                  }}
                  onPreviewDocument={(doc) => setPreviewDocument(doc)}
                  onOpenPersonnelPanelPicker={
                    canInspectPersonnelPanels
                      ? () => openPanelPicker(isSuperAdmin ? 'admin' : 'personnel')
                      : undefined
                  }
                  onInspectPersonnelPanel={
                    canInspectPersonnelPanels ? handleInspectPersonnelPanel : undefined
                  }
                  canPreviewAdminPanels={isSuperAdmin}
                  previewAdminOverride={previewAdminOverride}
                  readOnlyPreview={isReadOnlyPreview}
                  onSwitchToPersonnelMode={
                    canSwitchToPersonnelPortal ? () => handleSwitchPortalRole('personnel') : undefined
                  }
                  onTriggerToast={(title, msg) => triggerShiftToast(title, msg, 'custom')}
                  onOpenFirstLaunchScreen={() => {
                    void enterLoginGate(false);
                  }}
                  onSwitchAssignment={handleSwitchAdminAssignment}
                  appUpdate={appUpdate}
                  onClose={() => setAdminWorkspaceView('roster')}
                />
              )}
              </AdminWorkspaceShell>
            </div>
          ) : (
            <>
              {isImpersonatingPersonnel && impersonatedPersonnel && (
                <div
                  className={`w-full shrink-0 z-30 border-b px-2.5 sm:px-4 py-1.5 flex items-center justify-between gap-2 ${
                    isPersonnelHomeSkyVisible ? 'safe-pt' : ''
                  } ${
                    isLight
                      ? 'bg-[#dbeafe]/95 border-indigo-200/90 text-slate-900'
                      : 'bg-[#081024]/95 border-indigo-500/30 text-slate-100'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 ${
                        isLight
                          ? 'bg-indigo-600 text-white'
                          : 'bg-indigo-500/25 text-indigo-300 border border-indigo-400/35'
                      }`}
                    >
                      <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                    </span>
                    <div className="min-w-0 leading-tight">
                      <div className="text-[11px] sm:text-xs font-extrabold truncate">
                        {impersonatedPersonnel.personName}
                      </div>
                      <div
                        className={`text-[10px] truncate ${
                          isLight ? 'text-slate-600' : 'text-slate-400'
                        }`}
                      >
                        {impersonatedPersonnel.unitName} · Personel Paneli
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => openPanelPicker('personnel')}
                      className={`h-7 px-2.5 rounded-lg border text-[11px] font-bold inline-flex items-center gap-1 transition cursor-pointer whitespace-nowrap ${
                        isLight
                          ? 'bg-white hover:bg-indigo-50 border-indigo-200 text-indigo-700'
                          : 'bg-indigo-950/60 hover:bg-indigo-900/70 border-indigo-500/40 text-indigo-200'
                      }`}
                      title="Başka Personel Seç"
                    >
                      <Users className="w-3 h-3 shrink-0" aria-hidden="true" />
                      <span>Değiştir</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSwitchPortalRole('admin')}
                      className="h-7 px-2.5 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-[11px] font-bold inline-flex items-center gap-1 transition cursor-pointer whitespace-nowrap"
                      title="Yönetici Paneline Dön"
                    >
                      <ArrowLeft className="w-3 h-3 shrink-0" aria-hidden="true" />
                      <span>Yönetici</span>
                    </button>
                  </div>
                </div>
              )}

              {showRosterTable && (
                <main className="flex-1 w-full min-h-0 overflow-hidden relative z-10 flex flex-col">
                  <ShiftRosterTableModal
                    key={`personnel_${activeUnit?.id || settings.activeUnitId || 'local'}`}
                    settings={effectiveSettings}
                    refHistory={refHistory}
                    notes={combinedNotes}
                    localNotes={notes}
                    activeUnitCloudNotes={activeUnitCloudNotes}
                    activeUnitLeaveRequests={activeUnitLeaveRequests}
                    onSaveLocalNotes={(newLocalNotes) => handleSaveNotes(newLocalNotes, refHistory)}
                    onUpdateSettings={handleUpdateSettings}
                    onSaveReference={handleSaveDirectReference}
                    onTriggerToast={(title, msg) => triggerShiftToast(title, msg, 'custom')}
                    activeProfileName={effectiveWorkerName || activeProfile?.name}
                    calendarYear={calendarYear}
                    calendarMonth={calendarMonth}
                    onMonthChange={(y, m) => {
                      setCalendarYear(y);
                      setCalendarMonth(m);
                    }}
                    onOpenNoteForDate={(iso) => setSelectedCalendarDateForNote(iso)}
                    allUnits={allUnits}
                    unitsLoaded={unitsLoaded}
                    unitsUnreachable={unitsUnreachable}
                    onRetryUnits={retryUnits}
                    activeUnit={activeUnit}
                    isAdminBureauMode={false}
                    readOnlyPreview={isReadOnlyPreview}
                    embeddedInViewport={true}
                    isVisible={showRosterTable}
                    onClose={() => setShowRosterTable(false)}
                  />
                </main>
              )}

              <main
                className={
                  showRosterTable
                    ? 'hidden'
                    : 'flex-1 w-full pb-1 overflow-hidden relative z-10 flex flex-col justify-center touch-pan-y'
                }
                {...swipeHandlers}
              >
            <div
              ref={carouselTrackRef}
              className={`flex w-[200%] h-full will-change-transform ${
                skipSlideTransition
                  ? ''
                  : 'transition-transform duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)]'
              }`}
              style={{
                transform: `translate3d(${
                  isAdminBureauMode || activeTab === 'home' ? '0%' : '-50%'
                }, 0, 0)`,
              }}
            >
              {/* Slide 1: Nöbet (or Unified Admin Dashboard with miniature top-left 3D Earth + Embedded Calendar) */}
              <div
                className={`w-1/2 h-full ${
                  isAdminBureauMode ? 'px-1.5 pt-3.5 sm:pt-4 pb-2.5' : 'p-0'
                } flex flex-col justify-center overflow-visible flex-shrink-0`}
              >
                <HomeTab
                  settings={effectiveSettings}
                  refHistory={refHistory}
                  notes={personalCombinedNotes}
                  allNotes={combinedNotes}
                  isAdminBureauMode={isAdminBureauMode}
                  allUnits={allUnits}
                  activeUnit={activeUnit}
                  onSelectUnit={
                    isAdminBureauMode
                      ? (u) => handleSelectActiveUnit(u, u.refGroupIdx)
                      : undefined
                  }
                  pendingLeaveRequestsCount={isAdminBureauMode ? pendingLeaveRequestsCount : 0}
                  activeProfileName={effectiveWorkerName || activeProfile?.name}
                  dutyQueryDate={isAdminBureauMode ? dutyQueryDate : toISODate(new Date())}
                  dutyQueryTime={dutyQueryTime}
                  isLiveDutyMode={isAdminBureauMode ? isLiveDutyMode : true}
                  onDutyDateChange={(d) => {
                    if (!isAdminBureauMode) return;
                    setIsLiveDutyMode(false);
                    setDutyQueryDate(d);
                  }}
                  onDutyTimeChange={(t) => {
                    if (!isAdminBureauMode) return;
                    setIsLiveDutyMode(false);
                    setDutyQueryTime(t);
                  }}
                  onResetLive={() => {
                    setIsLiveDutyMode(true);
                    const now = new Date();
                    setDutyQueryDate(toISODate(now));
                    setDutyQueryTime(
                      `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(
                        2,
                        '0'
                      )}`
                    );
                  }}
                  singleQueryDate={isAdminBureauMode ? singleQueryDate : dutyQueryDate}
                  onSingleDateChange={isAdminBureauMode ? setSingleQueryDate : () => {}}
                  onOpenQuickNote={(d) => setSelectedCalendarDateForNote(d)}
                  onOpenSettings={() => {
                    setSettingsInitialPage('main');
                    setShowSettingsModal(true);
                  }}
                  onOpenBureauModal={
                    isAdminBureauMode
                      ? (section = 'overview') => {
                          setBureauInitialSection(section);
                          setShowBureauModal(true);
                        }
                      : undefined
                  }
                  onOpenAnnouncementModal={handleOpenAnnouncementModal}
                  calendarYear={calendarYear}
                  calendarMonth={calendarMonth}
                  calendarGroupIdx={calendarGroupIdx}
                  onMonthChange={(y, m) => {
                    setCalendarYear(y);
                    setCalendarMonth(m);
                  }}
                  onGroupChange={setCalendarGroupIdx}
                  onOpenRosterTable={() => setShowRosterTable(true)}
                  isActive={
                    (isAdminBureauMode || activeTab === 'home') &&
                    !showRosterTable &&
                    !showBureauModal &&
                    !showSettingsModal &&
                    !showProfileModal
                  }
                />
              </div>

              {/* Slide 2: Takvim (Personnel Mode) */}
              <div className="w-1/2 h-full px-2.5 pt-3 safe-pt flex flex-col justify-center overflow-hidden flex-shrink-0">
                <CalendarTab
                  onNotify={(title, message) => triggerShiftToast(title, message, 'custom')}
                  settings={effectiveSettings}
                  refHistory={refHistory}
                  notes={personalCombinedNotes}
                  allNotes={combinedNotes}
                  isAdminBureauMode={isAdminBureauMode}
                  allUnits={allUnits}
                  activeUnit={activeUnit}
                  onSelectUnit={
                    isAdminBureauMode
                      ? (u) => handleSelectActiveUnit(u, u.refGroupIdx)
                      : undefined
                  }
                  pendingLeaveRequestsCount={isAdminBureauMode ? pendingLeaveRequestsCount : 0}
                  calendarYear={calendarYear}
                  calendarMonth={calendarMonth}
                  calendarGroupIdx={calendarGroupIdx}
                  onMonthChange={(y, m) => {
                    setCalendarYear(y);
                    setCalendarMonth(m);
                  }}
                  onGroupChange={setCalendarGroupIdx}
                  onDayClick={(iso) => setSelectedCalendarDateForNote(iso)}
                  singleQueryDate={singleQueryDate}
                  dutyQueryTime={dutyQueryTime}
                  isLiveDutyMode={isLiveDutyMode}
                  onSingleDateChange={setSingleQueryDate}
                  onDutyDateChange={(d) => {
                    if (!isAdminBureauMode) return;
                    setIsLiveDutyMode(false);
                    setDutyQueryDate(d);
                  }}
                  onDutyTimeChange={(t) => {
                    if (!isAdminBureauMode) return;
                    setIsLiveDutyMode(false);
                    setDutyQueryTime(t);
                  }}
                  onResetLive={() => {
                    setIsLiveDutyMode(true);
                    const now = new Date();
                    setDutyQueryDate(toISODate(now));
                    setDutyQueryTime(
                      `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(
                        2,
                        '0'
                      )}`
                    );
                  }}
                  onOpenRosterTable={() => setShowRosterTable(true)}
                  onOpenBureauModal={
                    isAdminBureauMode
                      ? (section = 'overview') => {
                          setBureauInitialSection(section);
                          setShowBureauModal(true);
                        }
                      : undefined
                  }
                />
              </div>
            </div>
          </main>
            </>
          )}

      {/* THUMB-FRIENDLY BOTTOM NAVIGATION DOCK (Personnel Mode Only — Stays Fixed Above/Below Roster Table) */}
      {!isAdminBureauMode && (
        <div
          className={`w-full flex flex-col items-center pt-2 px-3 dock-safe-pb flex-shrink-0 z-30 no-share relative gap-1.5 ${
            showRosterTable
              ? isLight
                ? 'border-t border-slate-200/90'
                : 'border-t border-white/10'
              : ''
          }`}
        >
          {personnelActionableRequests.length > 0 && (
            <button
              type="button"
              onClick={handleOpenAnnouncementModal}
              className={`w-full max-w-md px-3.5 py-2 rounded-2xl border flex items-center justify-between gap-2 text-left shadow-md transition active:scale-[0.99] cursor-pointer ${
                isLight
                  ? 'bg-emerald-600 text-white border-emerald-500 hover:bg-emerald-500'
                  : 'bg-emerald-600/95 text-white border-emerald-400/50 hover:bg-emerald-500'
              }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                <Crown className="w-4 h-4 text-amber-300 shrink-0" />
                <div className="min-w-0">
                  <div className="text-[11px] font-black truncate">
                    {userSupervisedGroups.length > 0
                      ? `Grup Sorumlusu (GS) Onayınızı Bekleyen ${personnelActionableRequests.length} Talep Var`
                      : `Onayınızı Bekleyen ${personnelActionableRequests.length} Form Talebi Var`}
                  </div>
                  <div className="text-[10px] font-semibold opacity-90 truncate">
                    {personnelActionableRequests[0].personName} · {personnelActionableRequests[0].type} — {isImpersonatingPersonnel ? 'Önizleme' : 'Bildirim kutusundan hemen onaylayın'}
                  </div>
                </div>
              </div>
              <span className="px-2.5 py-1 rounded-xl bg-white text-emerald-800 text-[10.5px] font-black shrink-0">
                {isImpersonatingPersonnel ? "İncele" : "Onayla"} →
              </span>
            </button>
          )}
          <nav
            aria-label="Ana gezinme"
            className="w-full max-w-md flex items-center justify-between gap-1 p-1.5 rounded-full border shadow-lg transition-all select-none bg-[var(--dock-bg,var(--surface-2))] border-[var(--dock-border,var(--border))] [box-shadow:var(--dock-shadow,0_10px_15px_-3px_rgba(0,0,0,0.4))]"
          >
            {/* Nöbet ve Takvim sekmeleri: seçili sekmenin zemini, sayfa kaydırmasıyla aynı hızda kayar */}
            <div className="relative flex-[2] min-w-0 flex items-center gap-1">
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 left-0 w-[calc(50%_-_2px)] rounded-full bg-[var(--dock-active-bg,var(--accent))] shadow-xs transition-[transform,opacity] duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)]"
              style={{
                transform: activeTab === 'calendar' ? 'translateX(calc(100% + 4px))' : 'none',
                opacity: showRosterTable ? 0 : 1,
              }}
            />
            <button
              type="button"
              onPointerDown={() => {
                if (dockLongPressTimerRef.current) window.clearTimeout(dockLongPressTimerRef.current);
                dockLongPressTimerRef.current = window.setTimeout(() => {
                  handleUpdateSettings({ ...settings, defaultStartTab: 'home' });
                  setShowRosterTable(false);
                  setActiveTab('home');
                  triggerShiftToast(
                    'Nöbet Ekranı Ana Sayfa Yapıldı',
                    'Uygulama açılışında ilk olarak Nöbet sayfası açılacak.',
                    'custom'
                  );
                }, 550);
              }}
              onPointerUp={() => {
                if (dockLongPressTimerRef.current) window.clearTimeout(dockLongPressTimerRef.current);
              }}
              onPointerCancel={() => {
                if (dockLongPressTimerRef.current) window.clearTimeout(dockLongPressTimerRef.current);
              }}
              onPointerLeave={() => {
                if (dockLongPressTimerRef.current) window.clearTimeout(dockLongPressTimerRef.current);
              }}
              onClick={() => switchPersonnelTab('home')}
              title="Nöbet Ana Ekranı"
              aria-current={!showRosterTable && activeTab === 'home' ? 'page' : undefined}
              className={`relative z-10 flex-1 min-h-[44px] min-w-[44px] py-2 px-2.5 rounded-full text-xs font-extrabold flex items-center justify-center gap-1 transition-all duration-150 active:scale-95 cursor-pointer ${
                !showRosterTable && activeTab === 'home'
                  ? 'text-[var(--dock-active-text,var(--bg))]'
                  : isLight
                  ? 'text-slate-700 hover:text-slate-950 hover:bg-slate-100'
                  : 'text-slate-300 hover:text-white hover:bg-slate-800/60'
              }`}
            >
              <Siren className="w-[18px] h-[18px] shrink-0" aria-hidden="true" />
              <span>Nöbet</span>
            </button>

            <button
              type="button"
              onPointerDown={() => {
                if (dockLongPressTimerRef.current) window.clearTimeout(dockLongPressTimerRef.current);
                dockLongPressTimerRef.current = window.setTimeout(() => {
                  handleUpdateSettings({ ...settings, defaultStartTab: 'calendar' });
                  switchPersonnelTab('calendar');
                  triggerShiftToast(
                    'Takvim Ana Sayfa Yapıldı',
                    'Uygulama açılışında ilk olarak Takvim sayfası açılacak.',
                    'custom'
                  );
                }, 550);
              }}
              onPointerUp={() => {
                if (dockLongPressTimerRef.current) window.clearTimeout(dockLongPressTimerRef.current);
              }}
              onPointerCancel={() => {
                if (dockLongPressTimerRef.current) window.clearTimeout(dockLongPressTimerRef.current);
              }}
              onPointerLeave={() => {
                if (dockLongPressTimerRef.current) window.clearTimeout(dockLongPressTimerRef.current);
              }}
              onClick={() => switchPersonnelTab('calendar')}
              title="Takvim Ekranı (Ana sayfa yapmak için basılı tutun)"
              aria-current={!showRosterTable && activeTab === 'calendar' ? 'page' : undefined}
              className={`relative z-10 flex-1 min-h-[44px] min-w-[44px] py-2 px-2.5 rounded-full text-xs font-extrabold flex items-center justify-center gap-1.5 transition-all duration-150 active:scale-95 cursor-pointer ${
                !showRosterTable && activeTab === 'calendar'
                  ? 'text-[var(--dock-active-text,var(--bg))]'
                  : isLight
                  ? 'text-slate-700 hover:text-slate-950 hover:bg-slate-100'
                  : 'text-slate-300 hover:text-white hover:bg-slate-800/60'
              }`}
            >
              <svg
                viewBox="0 0 24 24"
                className="w-[18px] h-[18px] shrink-0"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <rect x="3" y="4" width="18" height="17" rx="3" />
                <path d="M8 2v4M16 2v4M3 9h18" />
                <text
                  x="12"
                  y="17.8"
                  textAnchor="middle"
                  fill="currentColor"
                  stroke="none"
                  fontSize="9.5"
                  fontWeight="800"
                  fontFamily="var(--font-sans)"
                >
                  {new Date().getDate()}
                </text>
              </svg>
              <span>Takvim</span>
            </button>

            </div>

            <div className={`w-px h-5 ${isLight ? 'bg-slate-200' : 'bg-slate-800'}`} aria-hidden="true" />

            {/* Personnel Individual Notification Inbox Button */}
            <button
              type="button"
              onClick={handleOpenAnnouncementModal}
              className={`relative min-h-[44px] min-w-[44px] h-11 px-3 rounded-full flex items-center justify-center gap-1.5 text-xs font-extrabold transition-all duration-150 active:scale-95 cursor-pointer shrink-0 ${
                hasUnreadRejectedLeaveRequest
                  ? 'bg-rose-600 text-white shadow-xs hover:bg-rose-500'
                  : hasUnreadPersonalNotif
                  ? 'bg-amber-500 text-slate-950 shadow-xs hover:bg-amber-400'
                  : isLight
                  ? 'bg-slate-100 text-slate-700 hover:bg-slate-200 hover:text-slate-900'
                  : 'bg-slate-800/90 text-slate-200 hover:bg-slate-700 hover:text-white'
              }`}
              title="Bireysel Bildirim Kutusu"
              aria-label="Bireysel Bildirim Kutusu"
            >
              <Bell className="w-[18px] h-[18px] shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">Bildirimler</span>
              {hasUnreadPersonalNotif && (
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[10px] font-black leading-none animate-pulse ${
                    hasUnreadRejectedLeaveRequest
                      ? 'bg-white text-rose-700'
                      : 'bg-slate-950 text-amber-300'
                  }`}
                >
                  {totalUnreadPersonalNotifCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                setSettingsInitialPage('main');
                setShowSettingsModal(true);
              }}
              className={`min-h-[44px] min-w-[44px] h-11 px-3 rounded-full flex items-center justify-center gap-1 text-xs font-bold transition-all duration-150 active:scale-95 cursor-pointer shrink-0 ${
                isLight
                  ? 'bg-slate-100 text-slate-700 hover:bg-slate-200 hover:text-slate-900'
                  : 'bg-slate-800/90 text-slate-200 hover:bg-slate-700 hover:text-white'
              }`}
              title="Ayarlar"
              aria-label="Ayarlar"
            >
              <Settings className="w-[18px] h-[18px]" aria-hidden="true" />
              <span className="hidden sm:inline">Ayarlar</span>
            </button>
          </nav>
        </div>
      )}
      </>
      )}

      {/* BUREAU / MULTI-INSTITUTION SERVER MODAL (Mobile fallback; on md+ embedded inside AdminWorkspaceShell) */}
      {isAdminBureauMode && showBureauModal && !isAdminWideViewport && (
        <BureauAdminModal key={rootPanel ? 'root-session' : 'standard'}
          settings={effectiveSettings}
          refHistory={refHistory}
          notes={combinedNotes}
          allUnits={accessibleAdminUnits}
          activeUnit={activeUnit}
          activeUnitCloudNotes={activeUnitCloudNotes}
          activeUnitLeaveRequests={activeUnitLeaveRequests}
          activeUnitAnnouncements={activeUnitAnnouncements}
          isLight={isLight}
          initialSection={bureauInitialSection}
          onSelectActiveUnit={handleSelectActiveUnit}
          onUpdateSettings={handleUpdateSettings}
          onSaveNotes={handleSaveNotes}
          onResetAll={handleResetAll}
          onResyncFromServer={handleResyncFromServer}
          onOpenRosterTable={() => {
            setShowBureauModal(false);
            if (!isAdminBureauMode) {
              setShowRosterTable(true);
            }
          }}
          onPreviewDocument={(doc) => setPreviewDocument(doc)}
          onOpenPersonnelPanelPicker={
            canInspectPersonnelPanels
              ? () => openPanelPicker(isSuperAdmin ? 'admin' : 'personnel')
              : undefined
          }
          onInspectPersonnelPanel={
            canInspectPersonnelPanels ? handleInspectPersonnelPanel : undefined
          }
          canPreviewAdminPanels={isSuperAdmin}
          previewAdminOverride={previewAdminOverride}
          onSwitchToPersonnelMode={
            canSwitchToPersonnelPortal ? () => handleSwitchPortalRole('personnel') : undefined
          }
          onTriggerToast={(title, msg) => triggerShiftToast(title, msg, 'custom')}
          onOpenFirstLaunchScreen={() => {
            void enterLoginGate(false);
          }}
          onSwitchAssignment={handleSwitchAdminAssignment}
          appUpdate={appUpdate}
          onClose={() => setShowBureauModal(false)}
        />
      )}

      {/* PROFILE MANAGER MODAL (Personnel mode only) */}
      {!isAdminBureauMode && showProfileModal && (
        <ProfileManagerModal
          profiles={profiles}
          activeProfileId={activeProfileId}
          settings={effectiveSettings}
          activeRefHistory={refHistory}
          isLight={isLight}
          activeUnit={activeUnit}
          currentUser={currentUser}
          isAuthorizedAdmin={effectiveIsAdmin}
          onTriggerToast={(title, msg) => triggerShiftToast(title, msg, 'custom')}
          onSelectProfile={(id) => {
            handleSelectProfile(id);
          }}
          onSaveProfile={(prof, updatedSettings, makeActive) => {
            handleSaveProfile(prof, updatedSettings, makeActive);
            triggerShiftToast(
              'Profil ve Grup Onaylandı',
              `${prof.name} profili ${
                (updatedSettings || settings).groupNames[prof.groupIdx] ||
                `${prof.groupIdx + 1}. Grup`
              } ile onaylı olarak eşleştirildi.`,
              'custom'
            );
          }}
          onDeleteProfile={handleDeleteProfile}
          onClose={() => setShowProfileModal(false)}
        />
      )}

      {/* SETTINGS MODAL */}
      {showSettingsModal && (
        <div
          onClick={() => setShowSettingsModal(false)}
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 animate-fade-in cursor-pointer"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-3xl h-[88vh] max-h-[760px] rounded-2xl sm:rounded-3xl border overflow-hidden shadow-2xl flex flex-col cursor-default bg-[var(--surface)] border-[var(--border)]"
          >
            <SettingsTab
              settings={effectiveSettings}
              refHistory={refHistory}
              notes={personalCombinedNotes}
              profiles={profiles}
              activeProfileId={activeProfileId}
              defaultDate={singleQueryDate}
              initialPage={settingsInitialPage}
              backRef={settingsBackRef}
              activeUnit={activeUnit}
              currentUser={currentUser}
              isAuthorizedAdmin={effectiveIsAdmin}
              onSwitchToAdminMode={
                canSwitchToAdminPortal && !isAdminBureauMode
                  ? () => handleSwitchPortalRole('admin')
                  : undefined
              }
              onOpenFirstLaunchScreen={() => {
                void enterLoginGate(false);
              }}
              onSignOut={async () => {
                await enterLoginGate(true);
              }}
              onOpenBureauModal={
                isAdminBureauMode
                  ? (section = 'overview') => {
                      setShowSettingsModal(false);
                      setBureauInitialSection(section);
                      setShowBureauModal(true);
                    }
                  : undefined
              }
              onTriggerToast={(title, msg) => triggerShiftToast(title, msg, 'custom')}
              onUpdateSettings={handleUpdateSettings}
              onSaveNotes={handleSaveNotes}
              onSelectProfile={handleSelectProfile}
              onSaveProfile={handleSaveProfile}
              onDeleteProfile={handleDeleteProfile}
              onDeleteRef={handleDeleteRef}
              onResetAll={handleResetAll}
              onResyncFromServer={handleResyncFromServer}
              onOpenDevModal={() => setShowDevModal(true)}
              onOpenTestModal={() => setShowTestModal(true)}
              onTriggerTestReminder={(title, msg) => triggerShiftToast(title, msg, 'test')}
              approvedPetitions={personnelApprovedPetitions}
              onOpenPetitionModal={(req) => {
                setShowSettingsModal(false);
                setSelectedFormRequestModal(req);
              }}
              appUpdate={appUpdate}
              onClose={() => setShowSettingsModal(false)}
              isPreview={previewOnly}
              onOpenSwapBoard={
                isAdminBureauMode || previewOnly
                  ? undefined
                  : () => {
                      setShowSettingsModal(false);
                      setShowSwapBoard(true);
                    }
              }
            />
          </div>
        </div>
      )}

      {/* MODALS */}
      {showDevModal && (
        <DeveloperInfoModal settings={effectiveSettings} onDismiss={() => setShowDevModal(false)} />
      )}

      {showTestModal && (
        <BuiltInTestModal settings={effectiveSettings} onDismiss={() => setShowTestModal(false)} />
      )}

      {/* ANDROID APK CHROME GOOGLE AUTH BRIDGE OVERLAY (?android_auth=1) */}
      <AndroidChromeAuthBridgeOverlay
        isOpen={isAndroidAuthBridge}
        currentUser={currentUser}
        onClose={() => setIsAndroidAuthBridge(false)}
      />

      {canInspectPersonnelPanels && showPersonnelPickerModal && (
        <PersonnelPanelPickerModal
          isOpen={showPersonnelPickerModal}
          isLight={isLight}
          accessibleUnits={isSuperAdmin ? allUnits : accessibleAdminUnits}
          activeUnitId={activeUnit?.id}
          currentInspected={
            isImpersonatingPersonnel && impersonatedPersonnel
              ? {
                  unitId: impersonatedPersonnel.unitId,
                  personName: impersonatedPersonnel.personName,
                }
              : null
          }
          roleLabel={isSuperAdmin ? 'Ana Yönetici' : 'Test Admini'}
          canInspectAdminPanels={isSuperAdmin}
          initialTab={panelPickerInitialTab}
          currentAdminPreviewKey={previewAdminSession?.key || null}
          onSelectPersonnel={handleInspectPersonnelPanel}
          onSelectAdminPreview={isSuperAdmin ? handleSelectAdminPreview : undefined}
          onClose={() => setShowPersonnelPickerModal(false)}
        />
      )}

      {selectedCalendarDateForNote && (
        <QuickNoteModal
          dateISO={selectedCalendarDateForNote}
          settings={effectiveSettings}
          refHistory={refHistory}
          notes={isAdminBureauMode ? combinedNotes : personalCombinedNotes}
          allNotes={combinedNotes}
          activeProfileName={effectiveWorkerName || activeProfile?.name}
          activeUnit={activeUnit}
          activeUnitLeaveRequests={activeUnitLeaveRequests}
          myAdminDoc={previewAdminOverride ? previewAdminOverride.adminDoc : isImpersonatingPersonnel ? null : myAdminDoc}
          isSuperAdmin={isReadOnlyPreview ? false : isSuperAdmin}
          isAuthorizedAdmin={previewAdminOverride ? true : isImpersonatingPersonnel ? false : isAuthorizedAdmin}
          currentUserUid={currentUser?.uid}
          isAdminBureauMode={isAdminBureauMode}
          readOnlyPreview={isReadOnlyPreview}
          onRememberWorkerName={(workerName) => {
            const clean = workerName.trim();
            if (clean && !settings.activeWorkerName?.trim()) {
              handleUpdateSettings({ ...settings, activeWorkerName: clean });
            }
          }}
          onTriggerToast={(title, msg) => triggerShiftToast(title, msg, 'custom')}
          onSaveNote={(newNote) => {
            const updated = [...notes, newNote];
            handleSaveNotes(updated, refHistory);
          }}
          onSaveNotesBatch={(notesToAdd) => {
            const updated = [...notes, ...notesToAdd];
            handleSaveNotes(updated, refHistory);
          }}
          onDeleteNote={(id) => {
            const updated = notes.filter((it) => it.id !== id);
            handleSaveNotes(updated, refHistory);
          }}
          onDeleteNotesBatch={(idsToRemove) => {
            const removeSet = new Set(idsToRemove);
            const updated = notes.filter((it) => !removeSet.has(it.id));
            handleSaveNotes(updated, refHistory);
          }}
          onGoToDetail={
            isAdminBureauMode
              ? () => {
                  setSingleQueryDate(selectedCalendarDateForNote);
                  setSelectedCalendarDateForNote(null);
                  setActiveTab('home');
                }
              : undefined
          }
          onDismiss={() => {
            setSelectedCalendarDateForNote(null);
            setSwapFormPrefill(null);
          }}
          initialNoteType={swapFormPrefill ? 'Nöbet Değişimi' : undefined}
          initialSwapWithPerson={swapFormPrefill?.withPerson}
          initialSwapShiftType={swapFormPrefill?.shiftType}
        />
      )}

      <PrivacyPromptHost isLight={isLight} />

      {showSwapBoard && !isAdminBureauMode && !previewOnly && (
        <SwapBoardSheet
          unitId={activeUnit?.id || null}
          currentUid={currentUser?.uid || null}
          verified={
            cloudUserProfile?.verificationStatus === 'VERIFIED' && cloudUserProfile.activeUnitId === activeUnit?.id
              ? true
              : cloudUserProfileConfirmed
              ? false
              : null
          }
          workerName={guardWorkerName}
          onLinkSelf={
            isSuperAdmin && activeUnit && currentUser
              ? () => linkOwnAccount(activeUnit, guardWorkerName, currentUser.uid)
              : undefined
          }
          settings={effectiveSettings}
          refHistory={refHistory}
          notes={personalCombinedNotes}
          isLight={isLight}
          onClose={() => setShowSwapBoard(false)}
          onStartSwapForm={(offer) => {
            setShowSwapBoard(false);
            setSwapFormPrefill({
              withPerson: offer.ownerName,
              shiftType: offer.shiftType === 'AKSAM' ? 'AKSAM' : 'GUNDUZ',
            });
            setSelectedCalendarDateForNote(offer.date);
          }}
        />
      )}

      {/* GENERAL ANNOUNCEMENTS MODAL (Personnel Reader + Admin Direct Publisher & Manager) */}
      <PersonalInboxAnnouncementsModal
        preview={isImpersonatingPersonnel}
        onDelegateRequest={isImpersonatingPersonnel && isSuperAdmin ? (request) => {
          if (openDelegatedRequest.current?.(request)) setShowAnnouncementModal(false);
        } : undefined}
        isOpen={showAnnouncementModal}
        onClose={() => setShowAnnouncementModal(false)}
        isLight={isLight}
        isAdminBureauMode={isAdminBureauMode}
        activeUnit={activeUnit}
        settings={settings}
        currentUser={currentUser}
        myAdminDoc={myAdminDoc}
        isSuperAdmin={isSuperAdmin}
        isAuthorizedAdmin={Boolean(myAdminDoc)}
        activePersonnelIdentity={activePersonnelIdentity}
        totalPersonnelInboxCount={totalPersonnelInboxCount}
        userSupervisedGroups={userSupervisedGroups}
        adminNonGroupAnnouncements={adminNonGroupAnnouncements}
        adminGroupChangeNotifications={adminGroupChangeNotifications}
        personnelActionableRequests={personnelActionableRequests}
        personnelGroupChangeNotifications={personnelGroupChangeNotifications}
        personnelVisibleRejectedRequests={personnelVisibleRejectedRequests}
        personnelVisibleAnnouncements={personnelVisibleAnnouncements}
        busyInboxApprovalId={busyInboxApprovalId}
        inboxRejectingId={inboxRejectingId}
        setInboxRejectingId={setInboxRejectingId}
        inboxRejectReason={inboxRejectReason}
        setInboxRejectReason={setInboxRejectReason}
        adminAnnTitle={adminAnnTitle}
        setAdminAnnTitle={setAdminAnnTitle}
        adminAnnContent={adminAnnContent}
        setAdminAnnContent={setAdminAnnContent}
        adminAnnAttachName={adminAnnAttachName}
        setAdminAnnAttachName={setAdminAnnAttachName}
        adminAnnAttachType={adminAnnAttachType}
        setAdminAnnAttachType={setAdminAnnAttachType}
        adminAnnAttachDataUrl={adminAnnAttachDataUrl}
        setAdminAnnAttachDataUrl={setAdminAnnAttachDataUrl}
        publishingAdminAnn={publishingAdminAnn}
        handleSelectAdminAnnouncementFile={handleSelectAdminAnnouncementFile}
        handlePublishAdminAnnouncement={handlePublishAdminAnnouncement}
        handleDeleteAdminAnnouncement={handleDeleteAdminAnnouncement}
        handleDownloadAnnouncementAttachment={handleDownloadAnnouncementAttachment}
        handleQuickApproveFromPersonalInbox={handleQuickApproveFromPersonalInbox}
        handleQuickRejectFromPersonalInbox={handleQuickRejectFromPersonalInbox}
        handleDeletePersonalAnnouncement={handleDeletePersonalAnnouncement}
        handleDeletePersonalRejectedRequest={handleDeletePersonalRejectedRequest}
        handleClearAllPersonalNotifications={handleClearAllPersonalNotifications}
        setPreviewDocument={setPreviewDocument}
        setSelectedFormRequestModal={setSelectedFormRequestModal}
        knownUnits={allUnits}
      />

      {previewDocument && (
        <DocumentViewerModal
          documentItem={previewDocument}
          isLight={isLight}
          onClose={() => setPreviewDocument(null)}
        />
      )}

      <NativeApkFileSheet
        isLight={isLight}
        onTriggerToast={(title, msg) => triggerShiftToast(title, msg, 'custom')}
      />

      {selectedFormRequestModal && (
        <RequestApprovalDrawerModal
          requestDoc={selectedFormRequestModal}
          unit={activeUnit}
          knownUnits={allUnits}
          isLight={isLight}
          currentSignerName={
            activePersonnelIdentity || myAdminDoc?.name || currentUser?.displayName || 'Personel'
          }
          myAdminDoc={previewAdminOverride ? previewAdminOverride.adminDoc : isImpersonatingPersonnel ? null : myAdminDoc}
          isSuperAdmin={isReadOnlyPreview ? false : isSuperAdmin}
          isAuthorizedAdmin={previewAdminOverride ? true : isImpersonatingPersonnel ? false : isAuthorizedAdmin}
          isAdminPortal={isAdminBureauMode}
          readOnlyPreview={isReadOnlyPreview}
          fallbackGroupMembers={settings.groupMembers}
          fallbackGroupNames={settings.groupNames}
          onTriggerToast={(title, msg) => triggerShiftToast(title, msg, 'custom')}
          onClose={() => setSelectedFormRequestModal(null)}
        />
      )}
    </div>
    </PersonnelLeaveContext.Provider>
  );
};
