import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import { auth, getLastGoogleIdToken, signInBureauWithGoogle, signOutBureau } from './firebase';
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
  loadStoredConfigured,
  saveStoredConfigured,
  loadStoredProfiles,
  saveStoredProfiles,
  loadActiveProfileId,
  saveActiveProfileId,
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
  trDateFormatter,
  countInclusiveDays,
} from './shiftEngine';
import { HomeTab } from './components/HomeTab';
import { CalendarTab } from './components/CalendarTab';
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
import { ToastNotification, ToastMessage } from './components/ToastNotification';
import { OfflineIndicator } from './components/PWAInstallButton';
import { AppUpdateBanner } from './components/AppUpdateBanner';
import { useAppUpdate } from './hooks/useAppUpdate';
import { getThemePreset, resolveEffectiveThemeId } from './themes';
import { saveOrShareFile } from './services/files/fileService';
import { syncSystemChrome } from './services/platform/platformService';
import {
  syncNativeLocalNotificationsForShifts,
  triggerShiftAlarmFeedback,
} from './services/notifications/shiftAlarmService';
import { useAndroidBackButton } from './hooks/useAppLifecycle';
import {
  addUnitAnnouncementToCloud,
  advanceUnitLeaveRequestStageInCloud,
  applyUnitDocToLocalState,
  canAccessAdminPortal,
  canAdminManageUnit,
  clearUnitAnnouncementSummaryInCloud,
  convertCloudNotesToLocalNotes,
  deleteUnitAnnouncementFromCloud,
  deleteUnitRosterNoteFromCloud,
  fetchAllUnitsFromServer,
  findMemberInUnit,
  findPersonnelUnitMatch,
  getInstitutionMeta,
  isGroupSupervisorOnlyAdmin,
  isKutahyaSecurityGuardName,
  isLeakedSecurityRosterOnNonSecurityUnit,
  isTestAdminRole,
  isUserSuperAdmin,
  parseAnnouncementMeta,
  pickTestAdminPersonnelFallback,
  rejectOrDeleteUnitLeaveRequestInCloud,
  resolveSlotPersonnelList,
  saveUserCloudProfileToCloud,
  saveUserInboxDeletionsToCloud,
  subscribeToActiveUnit,
  subscribeToAllUnits,
  subscribeToMyAdminDoc,
  subscribeToUserCloudProfile,
  syncUnitSettingsToCloud,
} from './services/institutionUnitService';
import {
  AlertCircle,
  Bell,
  Building2,
  Check,
  CheckCircle2,
  Crown,
  Download,
  Eye,
  FileText,
  Megaphone,
  Paperclip,
  Settings,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { RequestApprovalDrawerModal } from './components/RequestApprovalDrawerModal';
import { getSavedSignatureFromStorage } from './components/SignaturePadBox';
import {
  canUserSignCurrentStage,
  getRequestStageMeta,
  getUserSupervisedGroupIndices,
  isLeaveRequestPendingStatus,
} from './utils/approvalWorkflow';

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
  const swipeOffsetRef = React.useRef<number>(0);
  const carouselTrackRef = React.useRef<HTMLDivElement | null>(null);
  const swipeStartRef = React.useRef<{
    x: number;
    y: number;
    startTime: number;
    lastX: number;
    lastTime: number;
    velocity: number;
    width: number;
    active: boolean;
    locked: 'x' | 'y' | null;
  } | null>(null);
  const didSwipeDragRef = React.useRef<boolean>(false);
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
  const [skipSlideTransition, setSkipSlideTransition] = useState<boolean>(false);
  const [showBureauModal, setShowBureauModal] = useState<boolean>(false);
  const [bureauInitialSection, setBureauInitialSection] = useState<AdminSection>('overview');
  const [adminWorkspaceView, setAdminWorkspaceView] = useState<AdminWorkspaceView>('roster');
  const [adminRosterUnitSelected, setAdminRosterUnitSelected] = useState<boolean>(false);
  const [showDesktopLivePanel, setShowDesktopLivePanel] = useState<boolean>(false);
  const [newUnitRequestNonce, setNewUnitRequestNonce] = useState<number>(0);
  const [isAdminWideViewport, setIsAdminWideViewport] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 768 : true
  );
  const [settingsInitialPage, setSettingsInitialPage] = useState<SettingsSubPage>('main');
  const [showAnnouncementModal, setShowAnnouncementModal] = useState<boolean>(false);
  const [previewDocument, setPreviewDocument] = useState<PreviewDocumentItem | null>(null);
  const [selectedCalendarDateForNote, setSelectedCalendarDateForNote] = useState<string | null>(null);
  const [sunClockNow, setSunClockNow] = useState<Date>(() => new Date());

  // Multi-Institution Cloud Server State (Firestore) & Role State (Yönetici / Admin / Çalışan)
  const [allUnits, setAllUnits] = useState<InstitutionUnitDoc[]>([]);
  const [unitsLoaded, setUnitsLoaded] = useState<boolean>(false);
  const [activeUnit, setActiveUnit] = useState<InstitutionUnitDoc | null>(null);
  const [activeUnitCloudNotes, setActiveUnitCloudNotes] = useState<UnitRosterNoteDoc[]>([]);
  const [activeUnitLeaveRequests, setActiveUnitLeaveRequests] = useState<UnitLeaveRequestDoc[]>([]);
  const [activeUnitAnnouncements, setActiveUnitAnnouncements] = useState<UnitAnnouncementDoc[]>([]);
  const [announcementsLoadedUnitId, setAnnouncementsLoadedUnitId] = useState<string | null>(null);
  const cleanedStaleAnnouncementUnitsRef = React.useRef<Set<string>>(new Set());
  const [currentUser, setCurrentUser] = useState<User | null>(() => auth.currentUser);
  const [authResolved, setAuthResolved] = useState<boolean>(() => Boolean(auth.currentUser));
  const [myAdminDoc, setMyAdminDoc] = useState<AuthorizedAdminDoc | null>(() => {
    try {
      const raw = localStorage.getItem('VARDIYA_112_CACHED_ADMIN_DOC');
      if (!raw) return null;
      const parsed = JSON.parse(raw) as AuthorizedAdminDoc | null;
      if (parsed && typeof parsed === 'object' && typeof parsed.email === 'string') {
        return parsed;
      }
      return null;
    } catch {
      return null;
    }
  });
  const [adminDocResolved, setAdminDocResolved] = useState<boolean>(false);
  const [cloudUserProfile, setCloudUserProfile] = useState<UserCloudProfileDoc | null>(null);
  const [cloudUserProfileResolved, setCloudUserProfileResolved] = useState<boolean>(false);

  // Refs to prevent echo loops & stale closures during real-time Firestore sync
  const settingsRef = React.useRef<AppSettings>(settings);
  const activeUnitRef = React.useRef<InstitutionUnitDoc | null>(activeUnit);
  const configuredRef = React.useRef<boolean>(configured);
  const applyingCloudUnitRef = React.useRef<boolean>(false);
  const unitSettingsSyncTimerRef = React.useRef<number | null>(null);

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
  const [androidBridgeToken, setAndroidBridgeToken] = useState<string>(
    () => getLastGoogleIdToken() || ''
  );
  const [androidBridgeCopied, setAndroidBridgeCopied] = useState<boolean>(false);
  const [androidBridgeBusy, setAndroidBridgeBusy] = useState<boolean>(false);
  const [androidBridgeError, setAndroidBridgeError] = useState<string>('');

  useEffect(() => {
    let settled = false;
    const safetyTimer = window.setTimeout(() => {
      if (!settled) {
        setAuthResolved(true);
      }
    }, 2200);
    const unsub = onAuthStateChanged(auth, (u) => {
      settled = true;
      window.clearTimeout(safetyTimer);
      setCurrentUser(u);
      setAuthResolved(true);
      if (!u) {
        try {
          localStorage.removeItem('VARDIYA_112_CACHED_ADMIN_DOC');
        } catch {
          // ignore
        }
      }
      const tok = getLastGoogleIdToken();
      if (tok) setAndroidBridgeToken(tok);
    });
    return () => {
      window.clearTimeout(safetyTimer);
      unsub();
    };
  }, []);

  useEffect(() => {
    if (!currentUser?.email) {
      setAdminDocResolved(true);
      if (authResolved) {
        setMyAdminDoc(null);
      }
      return;
    }
    let settled = false;
    setAdminDocResolved(false);
    const safetyTimer = window.setTimeout(() => {
      if (!settled) {
        setAdminDocResolved(true);
      }
    }, 2200);
    const unsub = subscribeToMyAdminDoc(currentUser.email, (docData) => {
      settled = true;
      window.clearTimeout(safetyTimer);
      setMyAdminDoc(docData);
      setAdminDocResolved(true);
      try {
        if (docData && canAccessAdminPortal(false, docData)) {
          localStorage.setItem('VARDIYA_112_CACHED_ADMIN_DOC', JSON.stringify(docData));
        } else {
          localStorage.removeItem('VARDIYA_112_CACHED_ADMIN_DOC');
        }
      } catch {
        // ignore
      }
    });
    return () => {
      window.clearTimeout(safetyTimer);
      unsub();
    };
  }, [currentUser?.email, authResolved]);

  useEffect(() => {
    if (!currentUser?.uid) {
      setCloudUserProfile(null);
      setCloudUserProfileResolved(true);
      return;
    }
    setCloudUserProfileResolved(false);
    const safetyTimer = window.setTimeout(() => {
      setCloudUserProfileResolved(true);
    }, 2500);
    const unsub = subscribeToUserCloudProfile(currentUser.uid, (prof) => {
      window.clearTimeout(safetyTimer);
      setCloudUserProfile(prof);
      setCloudUserProfileResolved(true);
    });
    return () => {
      window.clearTimeout(safetyTimer);
      unsub();
    };
  }, [currentUser?.uid]);

  const isSuperAdmin = useMemo(
    () => Boolean(currentUser?.emailVerified) && isUserSuperAdmin(currentUser?.email),
    [currentUser?.email, currentUser?.emailVerified]
  );
  const isAuthorizedAdmin = useMemo(
    () => Boolean(currentUser) && canAccessAdminPortal(isSuperAdmin, myAdminDoc),
    [currentUser, isSuperAdmin, myAdminDoc]
  );
  const accessibleAdminUnits = useMemo(
    () => allUnits.filter((u) => canAdminManageUnit(u, myAdminDoc, isSuperAdmin)),
    [allUnits, myAdminDoc, isSuperAdmin]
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

  // Automatically keep phone's native alarm & notification system synced with personnel shifts
  useEffect(() => {
    void syncNativeLocalNotificationsForShifts(settings, refHistory, notes);
  }, [
    settings.appRoleMode,
    settings.reminderMinutesBefore,
    settings.autoPhoneAlarmSync,
    settings.is24HourSystem,
    settings.dayStart,
    settings.nightStart,
    settings.shift24Start,
    settings.activeUnitId,
    refHistory,
    notes,
  ]);

  const persistUserCloudProfile = useCallback(
    (
      nextSettings: AppSettings,
      targetUnit: InstitutionUnitDoc | null,
      targetRefs: RefRecord[]
    ) => {
      if (!auth.currentUser) return;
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
        !canAdminManageUnit(unit, myAdminDoc, isSuperAdmin) ||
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

      // Check if active profile's name now matches a group in updated groupMembers
      const activeProf = profiles.find((p) => p.id === activeProfileId);
      if (activeProf && activeProf.name && activeProf.name !== 'Ana Profilim') {
        const match = findMatchingGroupByName(
          activeProf.name,
          newSettings.groupMembers,
          newSettings.groupNames
        );
        if (match && match.groupIdx !== activeProf.groupIdx) {
          triggerShiftToast(
            'Otomatik Grup Eşleşmesi Tespit Edildi',
            `${activeProf.name} ismi ${match.groupName} personel listesinde bulundu. Profil ekranından onaylayabilirsiniz.`,
            'custom'
          );
        }
      }
    },
    [
      profiles,
      activeProfileId,
      triggerShiftToast,
      scheduleAdminUnitSettingsSync,
      persistUserCloudProfile,
    ]
  );

  const handleSaveNotes = useCallback(
    (newNotes: NoteItem[], newRefs: RefRecord[]) => {
      const localOnlyNotes = newNotes.filter((n) => !n.cloudNoteId);
      const currentUnitId = activeUnitRef.current?.id;
      const scopedNotes = currentUnitId
        ? localOnlyNotes.map((n) => (n.unitId ? n : { ...n, unitId: currentUnitId }))
        : localOnlyNotes;
      const prevPrimaryRef = refHistoryRef.current[0];
      const nextPrimaryRef = newRefs[0];
      setNotes(scopedNotes);
      setRefHistory(newRefs);
      refHistoryRef.current = newRefs;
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
  }, [triggerShiftToast]);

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

  // 1. Subscribe to all published InstitutionUnits in Firestore
  useEffect(() => {
    const unsub = subscribeToAllUnits((units) => {
      setAllUnits(units);
      setUnitsLoaded(true);
    });
    return () => unsub();
  }, []);

  // 2. Subscribe to the worker's currently active InstitutionUnit & its official bureau roster notes + leave requests + announcements
  useEffect(() => {
    if (unitSettingsSyncTimerRef.current !== null) {
      window.clearTimeout(unitSettingsSyncTimerRef.current);
      unitSettingsSyncTimerRef.current = null;
    }

    const unitId = settings.activeUnitId;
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
      }
    );

    return () => unsub();
  }, [settings.activeUnitId, activeProfileId]);

  const handleSelectActiveUnit = useCallback(
    (unit: InstitutionUnitDoc | null, preferredGroupIdx?: number, preferredWorkerName?: string) => {
      if (unitSettingsSyncTimerRef.current !== null) {
        window.clearTimeout(unitSettingsSyncTimerRef.current);
        unitSettingsSyncTimerRef.current = null;
      }
      const prev = settingsRef.current;
      const isAdminSelection = prev.appRoleMode === 'admin';

      if (isAdminSelection && unit && !canAdminManageUnit(unit, myAdminDoc, isSuperAdmin)) {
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
      setShowSettingsModal(false);
      setShowBureauModal(false);
      setShowProfileModal(false);
      invalidateLocalLoginSession();
      setShowFirstLaunchAuth(true);

      if (shouldSignOut) {
        try {
          await signOutBureau();
        } catch {
          // ignore signOut errors; local app session is already invalidated
        }
      }
    },
    [invalidateLocalLoginSession]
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
  const hasOptimisticAdminSession = Boolean(
    !showFirstLaunchAuth &&
      hasCompletedLocalLogin &&
      currentRoleMode === 'admin' &&
      myAdminDoc &&
      canAccessAdminPortal(false, myAdminDoc)
  );

  const isTestAdminUser = isTestAdminRole(isSuperAdmin, myAdminDoc);
  const canDualPortalAccess = isTestAdminUser || isSuperAdmin;

  const isAuthSessionChecking =
    !showFirstLaunchAuth &&
    hasCompletedLocalLogin &&
    !hasOptimisticPersonnelSession &&
    !hasOptimisticAdminSession &&
    (!authResolved || (Boolean(currentUser) && !adminDocResolved));

  const isWorkerIdentityValidForUser = useCallback(
    (workerName: string, user: User | null): boolean => {
      const cleanName = (workerName || '').trim();
      if (!user || !cleanName || cleanName === '112 Personeli') return false;
      if (canDualPortalAccess) return true;
      if (verifyGoogleAccountMatchesPerson(cleanName, user).matched) return true;
      const emailLocal = (user.email || '')
        .split('@')[0]
        .replace(/[._-]+/g, ' ')
        .replace(/\d+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
      if (emailLocal && isSamePersonNameTR(cleanName, emailLocal)) return true;
      return false;
    },
    [canDualPortalAccess]
  );

  const isRegisteredPersonnelInLoadedUnits = useMemo(() => {
    if (currentRoleMode === 'admin') return true;
    if (canDualPortalAccess) return true;
    if (!hasPersonnelUnitBinding) return false;
    if (!unitsLoaded || allUnits.length === 0) return true;
    const match = findPersonnelUnitMatch(
      allUnits,
      settings.personnelUnitId || settings.activeUnitId,
      [guardWorkerName, currentUser?.displayName],
      currentUser
    );
    return Boolean(match && match.matchedByMember && match.unit);
  }, [
    currentRoleMode,
    canDualPortalAccess,
    hasPersonnelUnitBinding,
    unitsLoaded,
    allUnits,
    settings.personnelUnitId,
    settings.activeUnitId,
    guardWorkerName,
    currentUser,
  ]);

  const isSessionVerifiedForMainUI = Boolean(
    !showFirstLaunchAuth &&
      hasCompletedLocalLogin &&
      ((!authResolved && (hasOptimisticPersonnelSession || hasOptimisticAdminSession)) ||
        (authResolved &&
          currentUser &&
          (currentRoleMode === 'admin'
            ? adminDocResolved
              ? isAuthorizedAdmin
              : hasOptimisticAdminSession
            : Boolean(settings.kvkkAccepted) &&
              Boolean(guardWorkerName) &&
              (!adminDocResolved
                ? hasOptimisticPersonnelSession || hasPersonnelUnitBinding
                : canDualPortalAccess ||
                  (hasPersonnelUnitBinding &&
                    isRegisteredPersonnelInLoadedUnits &&
                    isWorkerIdentityValidForUser(guardWorkerName, currentUser))))))
  );

  // Enforce mandatory authentication (Google or Username/Password), explicit completed login,
  // registered personnel roster membership, separate role authorization, & KVKK acceptance
  useEffect(() => {
    if (!authResolved) return;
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
      // Wait for adminDocResolved so Test Admin / Super Admin accounts in Personnel mode are never prematurely signed out
      if (!adminDocResolved) return;
      if (
        !settings.kvkkAccepted ||
        !guardWorkerName ||
        (!canDualPortalAccess &&
          (!hasPersonnelUnitBinding ||
            !isRegisteredPersonnelInLoadedUnits ||
            !isWorkerIdentityValidForUser(guardWorkerName, currentUser)))
      ) {
        setShowBureauModal(false);
        setShowSettingsModal(false);
        invalidateLocalLoginSession();
        setShowFirstLaunchAuth(true);
        if (!canDualPortalAccess && (!hasPersonnelUnitBinding || !isRegisteredPersonnelInLoadedUnits)) {
          void signOutBureau().catch(() => {});
        }
      }
    }
  }, [
    authResolved,
    adminDocResolved,
    currentUser,
    isAuthorizedAdmin,
    canDualPortalAccess,
    currentRoleMode,
    hasCompletedLocalLogin,
    settings.kvkkAccepted,
    guardWorkerName,
    hasPersonnelUnitBinding,
    isRegisteredPersonnelInLoadedUnits,
    isWorkerIdentityValidForUser,
    invalidateLocalLoginSession,
  ]);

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

      if (roleMode === 'admin') {
        if (isGroupSupervisorOnlyAdmin(isSuperAdmin, myAdminDoc)) {
          triggerShiftToast(
            'Grup Sorumlusu Yetkisi',
            'Grup sorumluları yönetici paneline girmez; onay işlemlerini bireysel personel sayfasından yapar.',
            'custom'
          );
          return;
        }
        if (!canAccessAdminPortal(isSuperAdmin, myAdminDoc)) {
          triggerShiftToast(
            'Yönetici Yetkisi Gerekli',
            'Admin girişi yalnızca yetkili hesaplar tarafından yapılabilir.',
            'custom'
          );
          return;
        }
        if (selectedUnit && !canAdminManageUnit(selectedUnit, myAdminDoc, isSuperAdmin)) {
          triggerShiftToast(
            'Yetki Kapsamı Dışında',
            'Seçili birim kategorisi yönetici yetki alanınızda değil.',
            'custom'
          );
          return;
        }
      }

      const isBypassAllowedForPersonnel =
        canDualPortalAccess ||
        isUserSuperAdmin(activeAuthUser.email) ||
        isTestAdminRole(isSuperAdmin, myAdminDoc);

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
          theme: cloudUserProfile?.theme || nextSettings.theme,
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
          theme: cloudUserProfile?.theme || settingsRef.current.theme,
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

      triggerShiftToast(
        roleMode === 'admin' ? 'İdari Büro Girişi Yapıldı' : 'Personel Girişi Yapıldı',
        roleMode === 'admin'
          ? 'Genel kurum takvimi ve günlük idari büro özeti aktif edildi.'
          : `${workerName || 'Personel'} olarak nöbet takviminiz hazırlandı.`,
        'custom'
      );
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

  const handleSwitchPortalRole = useCallback(
    (targetRole: AppRoleMode) => {
      if (!canDualPortalAccess || !currentUser) return;
      if (targetRole === 'personnel') {
        const matched = findPersonnelUnitMatch(
          allUnits,
          settingsRef.current.personnelUnitId || settingsRef.current.activeUnitId || '',
          [settingsRef.current.personnelWorkerName, currentUser.displayName],
          currentUser
        );
        if (matched && matched.matchedByMember && matched.unit && matched.memberName) {
          handleCompleteFirstLaunchLogin({
            roleMode: 'personnel',
            selectedUnit: matched.unit,
            selectedCity: matched.unit.city,
            groupIdx: matched.groupIdx,
            workerName: matched.memberName,
            workerRole: isTestAdminUser
              ? 'Test Admini (Personel Modu)'
              : 'Ana Yönetici (Personel Önizleme)',
            kvkkAccepted: true,
          });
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
          workerRole: isTestAdminUser
            ? 'Test Admini (Personel Modu)'
            : 'Ana Yönetici (Personel Önizleme)',
          kvkkAccepted: true,
        });
        return;
      }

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
      allUnits,
      canDualPortalAccess,
      currentUser,
      handleCompleteFirstLaunchLogin,
      isSuperAdmin,
      isTestAdminUser,
      myAdminDoc,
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
      (settings.activeWorkerName || '').trim(),
      (cloudUserProfile?.workerName || '').trim(),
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
    if (currentUser && allMembers.length > 0) {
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
    settings.activeWorkerName,
    settings.numGroups,
    settings.groupNames,
    settings.groupMembers,
    activeProfile?.name,
    cloudUserProfile?.workerName,
    currentUser,
  ]);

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
  const themePreset = getThemePreset(effectiveThemeId);
  const isLight = themePreset.isLight;

  useEffect(() => {
    const root = document.documentElement;
    if (themePreset.isLight) {
      root.classList.add('light');
      root.classList.remove('dark');
    } else {
      root.classList.add('dark');
      root.classList.remove('light');
    }
    root.style.setProperty('--bg-primary', themePreset.bgPrimary);
    root.style.setProperty('--text-primary', themePreset.textPrimary);
    void syncSystemChrome({
      isLight: themePreset.isLight,
      themeColorHex: themePreset.bgPrimary,
    });
  }, [themePreset]);

  // Android hardware back button support (Capacitor App plugin) — closes active overlays step-by-step
  useAndroidBackButton(
    useCallback(() => {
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

  const switchPersonnelTab = (targetTab: 'home' | 'calendar') => {
    if (showRosterTable) {
      setSkipSlideTransition(true);
      setShowRosterTable(false);
      setActiveTab(targetTab);
      window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => {
          setSkipSlideTransition(false);
        });
      });
    } else {
      setActiveTab(targetTab);
    }
  };

  const setGlobalSwipingFlag = (swiping: boolean) => {
    (window as Window & { __vardiyaSwiping?: boolean }).__vardiyaSwiping = swiping;
  };

  const finishHorizontalSwipe = () => {
    const state = swipeStartRef.current;
    if (!state || !state.active) return;
    const offset = swipeOffsetRef.current;
    const velocity = state.velocity;
    const slideWidth = Math.max(240, state.width || window.innerWidth || 360);
    const distThreshold = slideWidth * 0.18;
    let nextTab = activeTab;
    if (!isAdminBureauMode && state.locked === 'x') {
      if (
        activeTab === 'home' &&
        (offset < -distThreshold || (offset < -18 && velocity < -0.28))
      ) {
        nextTab = 'calendar';
      } else if (
        activeTab === 'calendar' &&
        (offset > distThreshold || (offset > 18 && velocity > 0.28))
      ) {
        nextTab = 'home';
      }
    }
    swipeStartRef.current = null;
    swipeOffsetRef.current = 0;
    setGlobalSwipingFlag(false);
    const track = carouselTrackRef.current;
    if (track) {
      track.style.transition = 'transform 260ms cubic-bezier(0.22, 1, 0.36, 1)';
      track.style.transform = `translate3d(${
        isAdminBureauMode || nextTab === 'home' ? '0%' : '-50%'
      }, 0, 0)`;
    }
    if (nextTab !== activeTab) {
      setActiveTab(nextTab);
    }
  };

  // General Announcement Notification State for Personnel (Server-persisted + Dismissible once read)
  const activeUnitKeyForAnnouncement = activeUnit?.id || settings.activeUnitId || 'default';

  const activePersonnelIdentity = useMemo(() => {
    const w = (
      effectiveWorkerName ||
      settings.activeWorkerName ||
      settings.personnelWorkerName ||
      ''
    ).trim();
    if (w) return w;
    if (activeProfile?.name && activeProfile.name.trim() !== 'Ana Profilim') {
      return activeProfile.name.trim();
    }
    return '';
  }, [
    effectiveWorkerName,
    settings.activeWorkerName,
    settings.personnelWorkerName,
    activeProfile?.name,
  ]);

  // Auto-clean pre-existing stale parent unit.announcement summary once real subcollection confirms 0 general announcements
  useEffect(() => {
    if (
      !isAdminBureauMode ||
      !(isSuperAdmin || isAuthorizedAdmin) ||
      !activeUnit?.id ||
      announcementsLoadedUnitId !== activeUnit.id
    ) {
      return;
    }
    if (!(activeUnit.announcement || '').trim()) return;
    const hasRealGeneralAnnouncement = activeUnitAnnouncements.some((a) => {
      const meta = parseAnnouncementMeta(a);
      return !meta.isGroupChange && !meta.isPersonal;
    });
    if (hasRealGeneralAnnouncement) return;
    if (cleanedStaleAnnouncementUnitsRef.current.has(activeUnit.id)) return;
    cleanedStaleAnnouncementUnitsRef.current.add(activeUnit.id);
    void clearUnitAnnouncementSummaryInCloud(activeUnit.id);
  }, [
    isAdminBureauMode,
    isSuperAdmin,
    isAuthorizedAdmin,
    activeUnit?.id,
    activeUnit?.announcement,
    announcementsLoadedUnitId,
    activeUnitAnnouncements,
  ]);

  // Real non-group-change announcements for Admin view (subcollection is the single source of truth)
  const adminNonGroupAnnouncements = useMemo<UnitAnnouncementDoc[]>(() => {
    return activeUnitAnnouncements.filter((a) => !parseAnnouncementMeta(a).isGroupChange);
  }, [activeUnitAnnouncements]);

  // Build unified list of general public announcements + individual (bireysel) announcements addressed to this personnel
  // Never fabricate synthetic legacy_ announcements from stale unit.announcement banners.
  const unifiedAnnouncements = useMemo<UnitAnnouncementDoc[]>(() => {
    return activeUnitAnnouncements.filter((a) => {
      const meta = parseAnnouncementMeta(a);
      if (meta.isGroupChange) return false;
      if (meta.isPersonal) {
        if (!meta.targetPersonName) return false;
        if (activePersonnelIdentity) {
          return isSamePersonNameTR(meta.targetPersonName, activePersonnelIdentity);
        }
        return isSuperAdmin || isAuthorizedAdmin;
      }
      return true;
    });
  }, [
    activeUnitAnnouncements,
    activePersonnelIdentity,
    isSuperAdmin,
    isAuthorizedAdmin,
  ]);

  const personalInboxStorageKey = useMemo(() => {
    const normalizedPerson = activePersonnelIdentity
      .trim()
      .replace(/\s+/g, ' ')
      .toLocaleLowerCase('tr-TR')
      .replace(/\s+/g, '_');
    const personPart = normalizedPerson || activeProfile?.id || 'default_user';
    return `${activeUnitKeyForAnnouncement}__${personPart}`;
  }, [activeUnitKeyForAnnouncement, activePersonnelIdentity, activeProfile?.id]);

  const personalInboxUidKey = useMemo(() => {
    if (!currentUser?.uid || activeUnitKeyForAnnouncement === 'default') return '';
    return `${activeUnitKeyForAnnouncement}__uid_${currentUser.uid}`;
  }, [activeUnitKeyForAnnouncement, currentUser?.uid]);

  const readMergedStoredIdList = useCallback((keys: string[]): string[] => {
    const merged = new Set<string>();
    for (const key of keys) {
      if (!key) continue;
      try {
        const raw = window.localStorage.getItem(key);
        if (!raw) continue;
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          for (const item of parsed) {
            if (typeof item === 'string' && item) {
              merged.add(item);
            }
          }
        }
      } catch {
        // ignore storage parse errors
      }
    }
    return Array.from(merged);
  }, []);

  const writeStoredIdListToKeys = useCallback((keys: string[], nextIds: string[]) => {
    const payload = JSON.stringify(nextIds);
    for (const key of keys) {
      if (!key) continue;
      try {
        window.localStorage.setItem(key, payload);
      } catch {
        // ignore storage write errors
      }
    }
  }, []);

  const personalInboxGlobalUidKey = useMemo(() => {
    if (!currentUser?.uid) return '';
    return `uid_${currentUser.uid}`;
  }, [currentUser?.uid]);

  const dismissedAnnStorageKeys = useMemo(
    () =>
      Array.from(
        new Set(
          [
            `VARDIYA_112_DISMISSED_ANNS_${personalInboxStorageKey}`,
            personalInboxUidKey ? `VARDIYA_112_DISMISSED_ANNS_${personalInboxUidKey}` : '',
            personalInboxGlobalUidKey
              ? `VARDIYA_112_DISMISSED_ANNS_${personalInboxGlobalUidKey}`
              : '',
            `VARDIYA_112_DISMISSED_ANNS_${activeUnitKeyForAnnouncement}`,
          ].filter(Boolean)
        )
      ),
    [
      personalInboxStorageKey,
      personalInboxUidKey,
      personalInboxGlobalUidKey,
      activeUnitKeyForAnnouncement,
    ]
  );

  const deletedAnnStorageKeys = useMemo(
    () =>
      Array.from(
        new Set(
          [
            `VARDIYA_112_DELETED_ANNS_${personalInboxStorageKey}`,
            personalInboxUidKey ? `VARDIYA_112_DELETED_ANNS_${personalInboxUidKey}` : '',
            personalInboxGlobalUidKey
              ? `VARDIYA_112_DELETED_ANNS_${personalInboxGlobalUidKey}`
              : '',
          ].filter(Boolean)
        )
      ),
    [personalInboxStorageKey, personalInboxUidKey, personalInboxGlobalUidKey]
  );

  const dismissedRejectedStorageKeys = useMemo(
    () =>
      Array.from(
        new Set(
          [
            `VARDIYA_112_DISMISSED_REJECTED_REQS_${personalInboxStorageKey}`,
            personalInboxUidKey ? `VARDIYA_112_DISMISSED_REJECTED_REQS_${personalInboxUidKey}` : '',
            personalInboxGlobalUidKey
              ? `VARDIYA_112_DISMISSED_REJECTED_REQS_${personalInboxGlobalUidKey}`
              : '',
            `VARDIYA_112_DISMISSED_REJECTED_REQS_${activeUnitKeyForAnnouncement}`,
          ].filter(Boolean)
        )
      ),
    [
      personalInboxStorageKey,
      personalInboxUidKey,
      personalInboxGlobalUidKey,
      activeUnitKeyForAnnouncement,
    ]
  );

  const deletedRejectedStorageKeys = useMemo(
    () =>
      Array.from(
        new Set(
          [
            `VARDIYA_112_DELETED_REJECTED_REQS_${personalInboxStorageKey}`,
            personalInboxUidKey ? `VARDIYA_112_DELETED_REJECTED_REQS_${personalInboxUidKey}` : '',
            personalInboxGlobalUidKey
              ? `VARDIYA_112_DELETED_REJECTED_REQS_${personalInboxGlobalUidKey}`
              : '',
          ].filter(Boolean)
        )
      ),
    [personalInboxStorageKey, personalInboxUidKey, personalInboxGlobalUidKey]
  );

  const [inboxStorageRevision, setInboxStorageRevision] = useState<number>(0);
  const syncedLocalInboxBackfillRef = React.useRef<string>('');

  const localDeletedPersonalAnnIds = useMemo(
    () => readMergedStoredIdList(deletedAnnStorageKeys),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [deletedAnnStorageKeys, readMergedStoredIdList, inboxStorageRevision]
  );
  const localDeletedPersonalRejectedReqIds = useMemo(
    () => readMergedStoredIdList(deletedRejectedStorageKeys),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [deletedRejectedStorageKeys, readMergedStoredIdList, inboxStorageRevision]
  );

  const cloudDeletedPersonalAnnIds = useMemo(
    () =>
      Array.isArray(cloudUserProfile?.deletedAnnouncementIds)
        ? cloudUserProfile.deletedAnnouncementIds.filter((id): id is string => typeof id === 'string' && id.length > 0)
        : [],
    [cloudUserProfile?.deletedAnnouncementIds]
  );
  const cloudDeletedPersonalRejectedReqIds = useMemo(
    () =>
      Array.isArray(cloudUserProfile?.deletedRejectedReqIds)
        ? cloudUserProfile.deletedRejectedReqIds.filter((id): id is string => typeof id === 'string' && id.length > 0)
        : [],
    [cloudUserProfile?.deletedRejectedReqIds]
  );

  const dismissedAnnouncementIds = useMemo(
    () => readMergedStoredIdList(dismissedAnnStorageKeys),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [dismissedAnnStorageKeys, readMergedStoredIdList, inboxStorageRevision]
  );
  const deletedPersonalAnnIds = useMemo(
    () => Array.from(new Set([...localDeletedPersonalAnnIds, ...cloudDeletedPersonalAnnIds])),
    [localDeletedPersonalAnnIds, cloudDeletedPersonalAnnIds]
  );
  const dismissedRejectedReqIds = useMemo(
    () => readMergedStoredIdList(dismissedRejectedStorageKeys),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [dismissedRejectedStorageKeys, readMergedStoredIdList, inboxStorageRevision]
  );
  const deletedPersonalRejectedReqIds = useMemo(
    () =>
      Array.from(
        new Set([...localDeletedPersonalRejectedReqIds, ...cloudDeletedPersonalRejectedReqIds])
      ),
    [localDeletedPersonalRejectedReqIds, cloudDeletedPersonalRejectedReqIds]
  );
  const toastedRejectedReqIdsRef = React.useRef<Set<string>>(new Set());

  const buildInboxCloudFallbackProfile = useCallback(
    () => ({
      activeUnitId:
        activeUnitRef.current?.id ||
        settingsRef.current.personnelUnitId ||
        settingsRef.current.activeUnitId ||
        '',
      activeUnitCity:
        activeUnitRef.current?.city || settingsRef.current.weatherCity || '',
      appRoleMode:
        settingsRef.current.appRoleMode === 'admin'
          ? ('admin' as const)
          : ('personnel' as const),
      workerName:
        activePersonnelIdentity ||
        settingsRef.current.activeWorkerName ||
        cloudUserProfile?.workerName ||
        '',
      myGroupIdx: refHistoryRef.current[0]?.myGroupIdx ?? cloudUserProfile?.myGroupIdx ?? 0,
      kvkkAccepted: Boolean(settingsRef.current.kvkkAccepted),
      theme: settingsRef.current.theme || 'dark',
      defaultStartTab:
        settingsRef.current.defaultStartTab === 'calendar'
          ? ('calendar' as const)
          : ('home' as const),
    }),
    [activePersonnelIdentity, cloudUserProfile?.myGroupIdx, cloudUserProfile?.workerName]
  );

  // Mirror cloud-saved inbox deletions into localStorage and backfill any local-only deletions once to Firestore
  useEffect(() => {
    if (!currentUser?.uid || !cloudUserProfileResolved) return;

    const missingLocalAnns = cloudDeletedPersonalAnnIds.filter(
      (id) => !localDeletedPersonalAnnIds.includes(id)
    );
    if (missingLocalAnns.length > 0) {
      writeStoredIdListToKeys(
        deletedAnnStorageKeys,
        Array.from(new Set([...localDeletedPersonalAnnIds, ...cloudDeletedPersonalAnnIds]))
      );
    }

    const missingLocalReqs = cloudDeletedPersonalRejectedReqIds.filter(
      (id) => !localDeletedPersonalRejectedReqIds.includes(id)
    );
    if (missingLocalReqs.length > 0) {
      writeStoredIdListToKeys(
        deletedRejectedStorageKeys,
        Array.from(
          new Set([...localDeletedPersonalRejectedReqIds, ...cloudDeletedPersonalRejectedReqIds])
        )
      );
    }

    const missingCloudAnns = localDeletedPersonalAnnIds.filter(
      (id) => !cloudDeletedPersonalAnnIds.includes(id)
    );
    const missingCloudReqs = localDeletedPersonalRejectedReqIds.filter(
      (id) => !cloudDeletedPersonalRejectedReqIds.includes(id)
    );
    if (missingCloudAnns.length === 0 && missingCloudReqs.length === 0) return;

    const sig = `${currentUser.uid}|a:${missingCloudAnns.join(',')}|r:${missingCloudReqs.join(',')}`;
    if (syncedLocalInboxBackfillRef.current === sig) return;
    syncedLocalInboxBackfillRef.current = sig;

    void saveUserInboxDeletionsToCloud({
      deletedAnnouncementIds: deletedPersonalAnnIds,
      deletedRejectedReqIds: deletedPersonalRejectedReqIds,
      fallbackProfile: buildInboxCloudFallbackProfile(),
    }).catch(() => {
      // Non-blocking background sync
    });
  }, [
    currentUser?.uid,
    cloudUserProfileResolved,
    cloudDeletedPersonalAnnIds,
    cloudDeletedPersonalRejectedReqIds,
    localDeletedPersonalAnnIds,
    localDeletedPersonalRejectedReqIds,
    deletedPersonalAnnIds,
    deletedPersonalRejectedReqIds,
    deletedAnnStorageKeys,
    deletedRejectedStorageKeys,
    writeStoredIdListToKeys,
    buildInboxCloudFallbackProfile,
  ]);

  const persistDismissedAnnouncementIds = useCallback(
    (nextIds: string[]) => {
      const targetKeys = [
        `VARDIYA_112_DISMISSED_ANNS_${personalInboxStorageKey}`,
        personalInboxUidKey ? `VARDIYA_112_DISMISSED_ANNS_${personalInboxUidKey}` : '',
        personalInboxGlobalUidKey ? `VARDIYA_112_DISMISSED_ANNS_${personalInboxGlobalUidKey}` : '',
      ].filter(Boolean);
      writeStoredIdListToKeys(targetKeys, nextIds);
      setInboxStorageRevision((v) => v + 1);
    },
    [personalInboxStorageKey, personalInboxUidKey, personalInboxGlobalUidKey, writeStoredIdListToKeys]
  );

  const persistDeletedPersonalAnnIds = useCallback(
    (nextIds: string[], skipCloudSync = false) => {
      const deduped = Array.from(new Set(nextIds));
      writeStoredIdListToKeys(deletedAnnStorageKeys, deduped);
      setInboxStorageRevision((v) => v + 1);
      if (!skipCloudSync && auth.currentUser) {
        void saveUserInboxDeletionsToCloud({
          deletedAnnouncementIds: deduped,
          deletedRejectedReqIds: deletedPersonalRejectedReqIds,
          fallbackProfile: buildInboxCloudFallbackProfile(),
        }).catch(() => {
          // Non-blocking cloud sync
        });
      }
    },
    [
      deletedAnnStorageKeys,
      writeStoredIdListToKeys,
      deletedPersonalRejectedReqIds,
      buildInboxCloudFallbackProfile,
    ]
  );

  const persistDismissedRejectedReqIds = useCallback(
    (nextIds: string[]) => {
      const targetKeys = [
        `VARDIYA_112_DISMISSED_REJECTED_REQS_${personalInboxStorageKey}`,
        personalInboxUidKey ? `VARDIYA_112_DISMISSED_REJECTED_REQS_${personalInboxUidKey}` : '',
        personalInboxGlobalUidKey
          ? `VARDIYA_112_DISMISSED_REJECTED_REQS_${personalInboxGlobalUidKey}`
          : '',
      ].filter(Boolean);
      writeStoredIdListToKeys(targetKeys, nextIds);
      setInboxStorageRevision((v) => v + 1);
    },
    [personalInboxStorageKey, personalInboxUidKey, personalInboxGlobalUidKey, writeStoredIdListToKeys]
  );

  const persistDeletedPersonalRejectedReqIds = useCallback(
    (nextIds: string[], skipCloudSync = false) => {
      const deduped = Array.from(new Set(nextIds));
      writeStoredIdListToKeys(deletedRejectedStorageKeys, deduped);
      setInboxStorageRevision((v) => v + 1);
      if (!skipCloudSync && auth.currentUser) {
        void saveUserInboxDeletionsToCloud({
          deletedAnnouncementIds: deletedPersonalAnnIds,
          deletedRejectedReqIds: deduped,
          fallbackProfile: buildInboxCloudFallbackProfile(),
        }).catch(() => {
          // Non-blocking cloud sync
        });
      }
    },
    [
      deletedRejectedStorageKeys,
      writeStoredIdListToKeys,
      deletedPersonalAnnIds,
      buildInboxCloudFallbackProfile,
    ]
  );

  const isInboxCloudReady = !currentUser?.uid || cloudUserProfileResolved;

  // Personnel-only visible lists (individual deletions sync to user's own cloud profile, never touching other users)
  const personnelVisibleAnnouncements = useMemo(
    () =>
      isInboxCloudReady
        ? unifiedAnnouncements.filter((a) => !deletedPersonalAnnIds.includes(a.id))
        : [],
    [isInboxCloudReady, unifiedAnnouncements, deletedPersonalAnnIds]
  );

  const adminGroupChangeNotifications = useMemo<UnitAnnouncementDoc[]>(
    () =>
      activeUnitAnnouncements.filter(
        (ann) => ann.attachmentType === 'GROUP_CHANGE_NOTIF' && Boolean(ann.attachmentName)
      ),
    [activeUnitAnnouncements]
  );

  // Targeted group-change notifications addressed to the logged-in personnel
  // (Also visible to authorized admins/super admins testing in Personnel mode or when no specific worker name is locked yet)
  const personnelGroupChangeNotifications = useMemo<UnitAnnouncementDoc[]>(() => {
    if (isAdminBureauMode || !isSessionVerifiedForMainUI || !isInboxCloudReady) {
      return [];
    }
    return activeUnitAnnouncements.filter((ann) => {
      if (ann.attachmentType !== 'GROUP_CHANGE_NOTIF' || !ann.attachmentName) {
        return false;
      }
      if (deletedPersonalAnnIds.includes(ann.id)) {
        return false;
      }
      if (!activePersonnelIdentity || isSuperAdmin || isAuthorizedAdmin) {
        return true;
      }
      return isSamePersonNameTR(ann.attachmentName, activePersonnelIdentity);
    });
  }, [
    isAdminBureauMode,
    isSessionVerifiedForMainUI,
    isInboxCloudReady,
    activePersonnelIdentity,
    isSuperAdmin,
    isAuthorizedAdmin,
    activeUnitAnnouncements,
    deletedPersonalAnnIds,
  ]);

  const personnelVisibleRejectedRequests = useMemo(() => {
    if (
      isAdminBureauMode ||
      !isSessionVerifiedForMainUI ||
      !activePersonnelIdentity ||
      !isInboxCloudReady
    ) {
      return [];
    }
    return activeUnitLeaveRequests.filter(
      (req) =>
        req.status === 'REJECTED' &&
        isSamePersonNameTR(req.personName, activePersonnelIdentity) &&
        !deletedPersonalRejectedReqIds.includes(req.id)
    );
  }, [
    isAdminBureauMode,
    isSessionVerifiedForMainUI,
    activePersonnelIdentity,
    isInboxCloudReady,
    activeUnitLeaveRequests,
    deletedPersonalRejectedReqIds,
  ]);

  const unreadAnnouncements = useMemo(
    () => personnelVisibleAnnouncements.filter((a) => !dismissedAnnouncementIds.includes(a.id)),
    [personnelVisibleAnnouncements, dismissedAnnouncementIds]
  );

  const unreadGroupChangeNotifications = useMemo(
    () =>
      personnelGroupChangeNotifications.filter(
        (a) => !dismissedAnnouncementIds.includes(a.id)
      ),
    [personnelGroupChangeNotifications, dismissedAnnouncementIds]
  );

  const unreadRejectedLeaveRequests = useMemo(
    () =>
      personnelVisibleRejectedRequests.filter(
        (req) => !dismissedRejectedReqIds.includes(req.id)
      ),
    [personnelVisibleRejectedRequests, dismissedRejectedReqIds]
  );

  const userSupervisedGroups = useMemo(() => {
    const signerIdentity = activePersonnelIdentity || myAdminDoc?.name || '';
    return getUserSupervisedGroupIndices(
      signerIdentity,
      myAdminDoc,
      activeUnit,
      settings.groupMembers,
      settings.groupNames
    );
  }, [
    activePersonnelIdentity,
    myAdminDoc,
    activeUnit,
    settings.groupMembers,
    settings.groupNames,
  ]);

  // Requests awaiting THIS personnel's signature (Swap Partner on PENDING_PARTNER or GS on PENDING_GS / PENDING)
  const personnelActionableRequests = useMemo(() => {
    if (isAdminBureauMode || !isSessionVerifiedForMainUI) return [];
    const signerIdentity = activePersonnelIdentity || myAdminDoc?.name || '';
    if (!signerIdentity && !myAdminDoc) return [];
    return activeUnitLeaveRequests.filter((req) => {
      if (!isLeaveRequestPendingStatus(req.status)) return false;
      const perm = canUserSignCurrentStage({
        req,
        workerName: signerIdentity,
        myAdminDoc,
        isSuperAdmin,
        isAuthorizedAdmin,
        unit: activeUnit,
        fallbackGroupMembers: settings.groupMembers,
        fallbackGroupNames: settings.groupNames,
      });
      return perm.canSign;
    });
  }, [
    isAdminBureauMode,
    isSessionVerifiedForMainUI,
    activePersonnelIdentity,
    myAdminDoc,
    isSuperAdmin,
    isAuthorizedAdmin,
    activeUnit,
    settings.groupMembers,
    settings.groupNames,
    activeUnitLeaveRequests,
  ]);

  const [busyInboxApprovalId, setBusyInboxApprovalId] = useState<string | null>(null);
  const [inboxRejectingId, setInboxRejectingId] = useState<string | null>(null);
  const [inboxRejectReason, setInboxRejectReason] = useState<string>('');
  const toastedActionableReqIdsRef = React.useRef<Set<string>>(new Set());
  const toastedGroupChangeIdsRef = React.useRef<Set<string>>(new Set());

  // Approved official leave / report / shift swap petitions stored in Settings → Dilekçelerim
  const personnelApprovedPetitions = useMemo(() => {
    if (!isSessionVerifiedForMainUI || !activePersonnelIdentity) return [];
    return activeUnitLeaveRequests
      .filter(
        (req) =>
          (req.type === 'İzin / Rapor' || req.type === 'Nöbet Değişimi') &&
          req.status === 'APPROVED' &&
          (isSamePersonNameTR(req.personName, activePersonnelIdentity) ||
            (req.swapWithPerson && isSamePersonNameTR(req.swapWithPerson, activePersonnelIdentity)))
      )
      .sort((a, b) => {
        const toMs = (v: unknown): number =>
          typeof v === 'number'
            ? v
            : typeof (v as { toMillis?: () => number } | null)?.toMillis === 'function'
            ? (v as { toMillis: () => number }).toMillis()
            : 0;
        const diff = (toMs(b.updatedAt) || toMs(b.createdAt)) - (toMs(a.updatedAt) || toMs(a.createdAt));
        return diff !== 0 ? diff : (b.startDate || '').localeCompare(a.startDate || '');
      });
  }, [
    isSessionVerifiedForMainUI,
    activePersonnelIdentity,
    activeUnitLeaveRequests,
  ]);

  const hasUnreadAnnouncement =
    unreadAnnouncements.length > 0 || unreadGroupChangeNotifications.length > 0;
  const hasUnreadRejectedLeaveRequest = unreadRejectedLeaveRequests.length > 0;
  const totalPersonnelInboxCount =
    personnelActionableRequests.length +
    personnelGroupChangeNotifications.length +
    personnelVisibleAnnouncements.length +
    personnelVisibleRejectedRequests.length;
  const totalUnreadPersonalNotifCount =
    personnelActionableRequests.length +
    unreadGroupChangeNotifications.length +
    unreadAnnouncements.length +
    unreadRejectedLeaveRequests.length;
  const hasUnreadPersonalNotif = totalUnreadPersonalNotifCount > 0;

  const handleOpenAnnouncementModal = useCallback(() => {
    if (!isAdminBureauMode) {
      if (
        personnelVisibleAnnouncements.length > 0 ||
        personnelGroupChangeNotifications.length > 0
      ) {
        const allAnnIds = Array.from(
          new Set([
            ...dismissedAnnouncementIds,
            ...personnelVisibleAnnouncements.map((a) => a.id),
            ...personnelGroupChangeNotifications.map((a) => a.id),
          ])
        );
        persistDismissedAnnouncementIds(allAnnIds);
      }
      if (personnelVisibleRejectedRequests.length > 0) {
        const allReqIds = Array.from(
          new Set([
            ...dismissedRejectedReqIds,
            ...personnelVisibleRejectedRequests.map((r) => r.id),
          ])
        );
        persistDismissedRejectedReqIds(allReqIds);
      }
    }
    setShowAnnouncementModal(true);
  }, [
    isAdminBureauMode,
    personnelVisibleAnnouncements,
    personnelGroupChangeNotifications,
    personnelVisibleRejectedRequests,
    dismissedAnnouncementIds,
    dismissedRejectedReqIds,
    persistDismissedAnnouncementIds,
    persistDismissedRejectedReqIds,
  ]);

  const handleDeletePersonalAnnouncement = useCallback(
    (annId: string) => {
      const nextDeleted = Array.from(new Set([...deletedPersonalAnnIds, annId]));
      persistDeletedPersonalAnnIds(nextDeleted);
      const nextDismissed = Array.from(new Set([...dismissedAnnouncementIds, annId]));
      persistDismissedAnnouncementIds(nextDismissed);
    },
    [
      deletedPersonalAnnIds,
      dismissedAnnouncementIds,
      persistDeletedPersonalAnnIds,
      persistDismissedAnnouncementIds,
    ]
  );

  const handleDeletePersonalRejectedRequest = useCallback(
    (reqId: string) => {
      const nextDeleted = Array.from(new Set([...deletedPersonalRejectedReqIds, reqId]));
      persistDeletedPersonalRejectedReqIds(nextDeleted);
      const nextDismissed = Array.from(new Set([...dismissedRejectedReqIds, reqId]));
      persistDismissedRejectedReqIds(nextDismissed);
    },
    [
      deletedPersonalRejectedReqIds,
      dismissedRejectedReqIds,
      persistDeletedPersonalRejectedReqIds,
      persistDismissedRejectedReqIds,
    ]
  );

  const handleClearAllPersonalNotifications = useCallback(() => {
    let nextAnnIds = deletedPersonalAnnIds;
    let nextReqIds = deletedPersonalRejectedReqIds;

    if (
      personnelVisibleAnnouncements.length > 0 ||
      personnelGroupChangeNotifications.length > 0
    ) {
      nextAnnIds = Array.from(
        new Set([
          ...deletedPersonalAnnIds,
          ...personnelVisibleAnnouncements.map((a) => a.id),
          ...personnelGroupChangeNotifications.map((a) => a.id),
        ])
      );
      persistDeletedPersonalAnnIds(nextAnnIds, true);
      persistDismissedAnnouncementIds(
        Array.from(new Set([...dismissedAnnouncementIds, ...nextAnnIds]))
      );
    }
    if (personnelVisibleRejectedRequests.length > 0) {
      nextReqIds = Array.from(
        new Set([
          ...deletedPersonalRejectedReqIds,
          ...personnelVisibleRejectedRequests.map((r) => r.id),
        ])
      );
      persistDeletedPersonalRejectedReqIds(nextReqIds, true);
      persistDismissedRejectedReqIds(
        Array.from(new Set([...dismissedRejectedReqIds, ...nextReqIds]))
      );
    }
    if (auth.currentUser) {
      void saveUserInboxDeletionsToCloud({
        deletedAnnouncementIds: nextAnnIds,
        deletedRejectedReqIds: nextReqIds,
        fallbackProfile: buildInboxCloudFallbackProfile(),
      }).catch(() => {
        // Non-blocking cloud sync
      });
    }
    triggerShiftToast(
      'Bildirim Kutusu Temizlendi',
      'Tüm bildirimler hesabınız için kalıcı olarak silindi.',
      'custom'
    );
  }, [
    personnelVisibleAnnouncements,
    personnelGroupChangeNotifications,
    personnelVisibleRejectedRequests,
    deletedPersonalAnnIds,
    dismissedAnnouncementIds,
    deletedPersonalRejectedReqIds,
    dismissedRejectedReqIds,
    persistDeletedPersonalAnnIds,
    persistDismissedAnnouncementIds,
    persistDeletedPersonalRejectedReqIds,
    persistDismissedRejectedReqIds,
    buildInboxCloudFallbackProfile,
    triggerShiftToast,
  ]);

  const handleMarkAllAnnouncementsReadAndClose = useCallback(() => {
    const allIds = Array.from(
      new Set([
        ...dismissedAnnouncementIds,
        ...personnelVisibleAnnouncements.map((a) => a.id),
        ...personnelGroupChangeNotifications.map((a) => a.id),
      ])
    );
    persistDismissedAnnouncementIds(allIds);
    setShowAnnouncementModal(false);
  }, [
    dismissedAnnouncementIds,
    personnelVisibleAnnouncements,
    personnelGroupChangeNotifications,
    persistDismissedAnnouncementIds,
  ]);

  const handleMarkAllRejectedRequestsReadAndClose = useCallback(() => {
    if (unreadRejectedLeaveRequests.length > 0) {
      const allIds = Array.from(
        new Set([...dismissedRejectedReqIds, ...unreadRejectedLeaveRequests.map((r) => r.id)])
      );
      persistDismissedRejectedReqIds(allIds);
    }
  }, [dismissedRejectedReqIds, unreadRejectedLeaveRequests, persistDismissedRejectedReqIds]);

  const handleQuickApproveFromPersonalInbox = useCallback(
    async (req: UnitLeaveRequestDoc) => {
      const signerIdentity =
        activePersonnelIdentity || myAdminDoc?.name || currentUser?.displayName || 'Yetkili';
      const perm = canUserSignCurrentStage({
        req,
        workerName: signerIdentity,
        myAdminDoc,
        isSuperAdmin,
        isAuthorizedAdmin,
        unit: activeUnit,
        fallbackGroupMembers: settings.groupMembers,
        fallbackGroupNames: settings.groupNames,
      });
      setBusyInboxApprovalId(req.id);
      try {
        const savedSig = getSavedSignatureFromStorage();
        const res = await advanceUnitLeaveRequestStageInCloud({
          reqDoc: req,
          signerName: signerIdentity,
          signatureDataUrl: savedSig || undefined,
          overrideNextStatus: perm.personalNextStatus,
          overrideApprovalKey: perm.personalApprovalKey,
        });
        if (perm.personalApprovalKey === 'gs' || res.nextStatus === 'PENDING_BUREAU') {
          triggerShiftToast(
            '👑 Grup Sorumlusu (GS) Onayı Verildi',
            `${req.personName} (${req.type}) talebi onaylandı ve İdari Büroya iletildi.`,
            'custom'
          );
        } else if (perm.personalApprovalKey === 'partner' || res.nextStatus === 'PENDING_GS') {
          triggerShiftToast(
            '✓ Karşı Personel Onayı Verildi',
            `${req.personName} nöbet değişimi talebi onaylandı ve Grup Sorumlusuna (GS) iletildi.`,
            'custom'
          );
        } else {
          triggerShiftToast(
            '✓ Talep Onaylandı',
            `${req.personName} (${req.type}) talebi bir sonraki aşamaya iletildi.`,
            'custom'
          );
        }
      } catch (err) {
        triggerShiftToast(
          'Onay İşlemi Tamamlanamadı',
          err instanceof Error ? err.message : 'Talep onaylanırken bir hata oluştu.',
          'custom'
        );
      } finally {
        setBusyInboxApprovalId(null);
      }
    },
    [
      activePersonnelIdentity,
      myAdminDoc,
      currentUser?.displayName,
      isSuperAdmin,
      isAuthorizedAdmin,
      activeUnit,
      settings.groupMembers,
      settings.groupNames,
      triggerShiftToast,
    ]
  );

  const handleQuickRejectFromPersonalInbox = useCallback(
    async (req: UnitLeaveRequestDoc) => {
      const signerIdentity =
        activePersonnelIdentity || myAdminDoc?.name || currentUser?.displayName || 'Grup Sorumlusu';
      setBusyInboxApprovalId(req.id);
      try {
        await rejectOrDeleteUnitLeaveRequestInCloud(
          req.unitId,
          req.id,
          inboxRejectReason.trim() || undefined,
          req.desc,
          signerIdentity
        );
        setInboxRejectingId(null);
        setInboxRejectReason('');
        triggerShiftToast(
          'Talep Reddedildi',
          `${req.personName} personeline ret bildirimi gönderildi.`,
          'custom'
        );
      } catch (err) {
        triggerShiftToast(
          'İşlem Başarısız',
          err instanceof Error ? err.message : 'Talep reddedilemedi.',
          'custom'
        );
      } finally {
        setBusyInboxApprovalId(null);
      }
    },
    [
      activePersonnelIdentity,
      myAdminDoc?.name,
      currentUser?.displayName,
      inboxRejectReason,
      triggerShiftToast,
    ]
  );

  // Trigger instant in-app notification whenever a new GS / Partner approval request arrives in the user's personal inbox
  useEffect(() => {
    if (isAdminBureauMode || personnelActionableRequests.length === 0) return;
    const newlyArrived = personnelActionableRequests.filter(
      (req) => !toastedActionableReqIdsRef.current.has(`${req.id}:${req.status}`)
    );
    if (newlyArrived.length === 0) return;
    newlyArrived.forEach((req) =>
      toastedActionableReqIdsRef.current.add(`${req.id}:${req.status}`)
    );
    const latest = newlyArrived[0];
    const isGsStage = latest.status === 'PENDING_GS' || userSupervisedGroups.includes(latest.groupIdx);
    triggerShiftToast(
      isGsStage
        ? '👑 GS Onay Talebi Bildirim Kutunuzda'
        : '✍️ Nöbet Değişimi Onay Talebi',
      `${latest.personName} · ${latest.type} (${trDateFormatter(
        latest.startDate
      )}) bildirim kutunuzdan onayınızı bekliyor.`,
      'custom'
    );
  }, [
    isAdminBureauMode,
    personnelActionableRequests,
    userSupervisedGroups,
    triggerShiftToast,
  ]);

  // Trigger instant in-app notification whenever the admin changes this worker's shift group
  useEffect(() => {
    if (isAdminBureauMode || unreadGroupChangeNotifications.length === 0) return;
    const newlyChanged = unreadGroupChangeNotifications.filter(
      (ann) => !toastedGroupChangeIdsRef.current.has(ann.id)
    );
    if (newlyChanged.length === 0) return;
    newlyChanged.forEach((ann) => toastedGroupChangeIdsRef.current.add(ann.id));
    const latest = newlyChanged[0];
    triggerShiftToast(
      '🔄 Vardiya Grubunuz Değiştirildi',
      latest.content,
      'custom'
    );
  }, [isAdminBureauMode, unreadGroupChangeNotifications, triggerShiftToast]);

  // Trigger instant in-app + OS notification & tone whenever a new rejection arrives for this worker
  useEffect(() => {
    if (unreadRejectedLeaveRequests.length === 0) return;
    const newlyRejected = unreadRejectedLeaveRequests.filter(
      (req) => !toastedRejectedReqIdsRef.current.has(req.id)
    );
    if (newlyRejected.length === 0) return;

    newlyRejected.forEach((req) => toastedRejectedReqIdsRef.current.add(req.id));
    const latest = newlyRejected[0];
    const dateRange =
      latest.endDate && latest.endDate !== latest.startDate
        ? `${trDateFormatter(latest.startDate)} – ${trDateFormatter(latest.endDate)}`
        : trDateFormatter(latest.startDate);
    const reasonText =
      latest.desc && latest.desc.includes('Red Nedeni:')
        ? ` (${latest.desc.slice(latest.desc.indexOf('Red Nedeni:'))})`
        : '';

    triggerShiftToast(
      'Talebiniz Yönetici Tarafından Reddedildi',
      `${latest.type} (${dateRange}) talebiniz reddedildi.${reasonText}`,
      'rejected'
    );
  }, [unreadRejectedLeaveRequests, triggerShiftToast]);

  const handleDownloadAnnouncementAttachment = useCallback(
    async (ann: UnitAnnouncementDoc) => {
      if (!ann.attachmentDataUrl) return;
      const meta = parseAnnouncementMeta(ann);
      const fileName = meta.cleanAttachmentName || 'resmi_yazi.pdf';
      const mimeType = meta.cleanAttachmentType || 'application/pdf';
      const res = await saveOrShareFile({
        fileName,
        mimeType,
        dataUrl: ann.attachmentDataUrl,
        mode: 'download',
        title: ann.title || 'Resmi Duyuru Eki',
        text: fileName,
        dialogTitle: 'Duyuru Ekini Kaydet / Aç',
        preferFileOpener: true,
      });

      if (!res.ok) {
        triggerShiftToast(
          'Dosya İndirilemedi',
          res.error || 'Duyuru eki cihazınıza kaydedilemedi. Lütfen önizleme üzerinden Paylaş seçeneğini deneyin.',
          'custom'
        );
      }
    },
    [triggerShiftToast]
  );

  // Admin Quick Announcement Publisher State
  const [adminAnnTitle, setAdminAnnTitle] = useState<string>('');
  const [adminAnnContent, setAdminAnnContent] = useState<string>('');
  const [adminAnnAttachName, setAdminAnnAttachName] = useState<string>('');
  const [adminAnnAttachType, setAdminAnnAttachType] = useState<string>('');
  const [adminAnnAttachDataUrl, setAdminAnnAttachDataUrl] = useState<string>('');
  const [publishingAdminAnn, setPublishingAdminAnn] = useState<boolean>(false);

  const handleSelectAdminAnnouncementFile = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;
      if (file.size > 5 * 1024 * 1024) {
        triggerShiftToast(
          'Dosya Boyutu Sınırı',
          'Eklenen resmi yazı veya PDF dosyası en fazla 5 MB olabilir.',
          'custom'
        );
        e.target.value = '';
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        const result = typeof reader.result === 'string' ? reader.result : '';
        if (result) {
          setAdminAnnAttachName(file.name);
          setAdminAnnAttachType(file.type || 'application/pdf');
          setAdminAnnAttachDataUrl(result);
        }
      };
      reader.readAsDataURL(file);
      e.target.value = '';
    },
    [triggerShiftToast]
  );

  const handlePublishAdminAnnouncement = useCallback(async () => {
    const targetUnitId = activeUnit?.id || settings.activeUnitId;
    if (!targetUnitId) {
      triggerShiftToast(
        'Aktif Kurum Seçilmedi',
        'Duyuru yayınlamak için önce Yönetici Panelinden bir kurum seçmeli veya oluşturmalısınız.',
        'custom'
      );
      return;
    }
    const cleanContent = adminAnnContent.trim();
    if (!cleanContent) {
      triggerShiftToast('Duyuru Metni Boş', 'Lütfen yayınlanacak duyuru metnini yazın.', 'custom');
      return;
    }
    setPublishingAdminAnn(true);
    try {
      await addUnitAnnouncementToCloud({
        unitId: targetUnitId,
        title: adminAnnTitle.trim() || 'Resmi Kurum Duyurusu',
        content: cleanContent,
        attachmentName: adminAnnAttachName,
        attachmentType: adminAnnAttachType,
        attachmentDataUrl: adminAnnAttachDataUrl,
      });
      setAdminAnnTitle('');
      setAdminAnnContent('');
      setAdminAnnAttachName('');
      setAdminAnnAttachType('');
      setAdminAnnAttachDataUrl('');
      triggerShiftToast(
        'Duyuru Sunucuya Kaydedildi',
        'Yeni kurum duyurusu tüm personellere bildirim olarak yayınlandı.',
        'custom'
      );
    } catch (err) {
      triggerShiftToast(
        'Duyuru Yayınlanamadı',
        err instanceof Error ? err.message : 'Sunucu bağlantı hatası oluştu.',
        'custom'
      );
    } finally {
      setPublishingAdminAnn(false);
    }
  }, [
    activeUnit?.id,
    settings.activeUnitId,
    adminAnnTitle,
    adminAnnContent,
    adminAnnAttachName,
    adminAnnAttachType,
    adminAnnAttachDataUrl,
    triggerShiftToast,
  ]);

  const handleDeleteAdminAnnouncement = useCallback(
    async (annId: string) => {
      const targetUnitId = activeUnit?.id || settings.activeUnitId;
      if (!targetUnitId) return;
      try {
        await deleteUnitAnnouncementFromCloud(targetUnitId, annId);
        triggerShiftToast('Duyuru Silindi', 'Seçilen duyuru sunucudan kaldırıldı.', 'custom');
      } catch (err) {
        triggerShiftToast(
          'Silinemedi',
          err instanceof Error ? err.message : 'Duyuru silinirken hata oluştu.',
          'custom'
        );
      }
    },
    [activeUnit?.id, settings.activeUnitId, triggerShiftToast]
  );

  return (
    <div
      style={{
        backgroundColor: themePreset.bgPrimary,
        color: themePreset.textPrimary,
      }}
      className="relative w-full h-dvh max-h-screen safe-pt transition-colors duration-200 overflow-hidden flex flex-col justify-between"
    >
      {/* Offline Connection Indicator (Web/PWA & Mobile) */}
      <OfflineIndicator />

      {/* Server-Connected In-App Live Update Banner / Mandatory Update Modal */}
      <AppUpdateBanner update={appUpdate} isLight={isLight} />

      {/* Toast Notification */}
      <ToastNotification
        toast={activeToast}
        onClose={() => setActiveToast(null)}
      />

      {/* FIRST-LAUNCH FULL-SCREEN LOGIN & ROLE SELECTION GATE (Strict Fail-Closed Guard) */}
      {isAuthSessionChecking && !isAndroidAuthBridge ? (
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-3 bg-[#090a0d] text-zinc-200 select-none">
          <div className="w-8 h-8 rounded-full border-2 border-red-500/30 border-t-red-500 animate-spin" />
          <div className="text-xs font-semibold tracking-wide text-zinc-400">
            Oturum doğrulanıyor...
          </div>
        </div>
      ) : !isSessionVerifiedForMainUI && !isAndroidAuthBridge ? (
        <FirstLaunchAuthScreen
          settings={effectiveSettings}
          refHistory={refHistory}
          allUnits={allUnits}
          unitsLoaded={unitsLoaded}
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
          {/* FLOATING NOTIFICATION BUTTONS STAYING DIRECTLY ON TOP OF THE THEME */}
          {!isAdminBureauMode &&
            !showRosterTable &&
            (hasUnreadAnnouncement || hasUnreadRejectedLeaveRequest) && (
              <div className="fixed top-3 right-3 z-40 pointer-events-none flex flex-col items-end gap-1.5">
                {hasUnreadRejectedLeaveRequest && (
                  <div className="pointer-events-auto flex items-center gap-1 animate-fade-in">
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
                  </div>
                )}

                {hasUnreadAnnouncement && (
                  <div className="pointer-events-auto flex items-center gap-1">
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
                  </div>
                )}
              </div>
            )}

          {/* MAIN VIEWPORT (Desktop/Tablet Unified Admin Console in Admin Mode | 2-Page Swipe Carousel in Personnel Mode) */}
          {isAdminBureauMode ? (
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
                setAdminWorkspaceView('shifts');
                setNewUnitRequestNonce((n) => n + 1);
              }}
              pendingLeaveRequestsCount={pendingLeaveRequestsCount}
              activeAnnouncementsCount={activeUnitAnnouncements.length}
              dutyQueryDate={dutyQueryDate}
              dutyQueryTime={dutyQueryTime}
              showDesktopLivePanel={showDesktopLivePanel}
              onToggleDesktopLivePanel={() => setShowDesktopLivePanel((v) => !v)}
              adminDisplayName={currentUser?.displayName || 'Yetkili Yönetici'}
              adminRoleLabel={
                effectiveIsSuperAdmin
                  ? 'Ana Yönetici'
                  : myAdminDoc?.adminRole === 'TEST_ADMIN'
                  ? 'Test Admini'
                  : myAdminDoc?.adminRole === 'DIRECTOR'
                  ? 'Kurum Müdürü'
                  : myAdminDoc?.adminRole === 'BUREAU_ADMIN'
                  ? 'İdari Büro'
                  : myAdminDoc?.adminRole === 'QUALITY_COORD'
                  ? 'Kalite Koord.'
                  : 'Yetkili Kurum Admini'
              }
              isSuperAdmin={effectiveIsSuperAdmin}
              onSwitchToPersonnelMode={
                canDualPortalAccess ? () => handleSwitchPortalRole('personnel') : undefined
              }
              onOpenFirstLaunchScreen={() => {
                void enterLoginGate(false);
              }}
              onSignOut={() => {
                void signOutBureau();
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
                  key={`admin_home_${activeUnit?.id || settings.activeUnitId || 'local'}`}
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
                  activeUnit={activeUnit}
                  isAdminBureauMode={true}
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
                <BureauAdminModal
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
                  onSwitchToPersonnelMode={
                    canDualPortalAccess ? () => handleSwitchPortalRole('personnel') : undefined
                  }
                  onTriggerToast={(title, msg) => triggerShiftToast(title, msg, 'custom')}
                  onOpenFirstLaunchScreen={() => {
                    void enterLoginGate(false);
                  }}
                  appUpdate={appUpdate}
                  onClose={() => setAdminWorkspaceView('roster')}
                />
              )}
            </AdminWorkspaceShell>
          ) : (
            <>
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
                    activeProfileName={activeProfile?.name}
                    calendarYear={calendarYear}
                    calendarMonth={calendarMonth}
                    onMonthChange={(y, m) => {
                      setCalendarYear(y);
                      setCalendarMonth(m);
                    }}
                    onOpenNoteForDate={(iso) => setSelectedCalendarDateForNote(iso)}
                    allUnits={allUnits}
                    activeUnit={activeUnit}
                    isAdminBureauMode={false}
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
                    : 'flex-1 max-w-md mx-auto w-full pb-1 overflow-hidden relative z-10 flex flex-col justify-center touch-pan-y select-none'
                }
            onTouchStart={(e) => {
              if (isAdminBureauMode || e.touches.length !== 1) return;
              const target = e.target as HTMLElement | null;
              if (target?.closest('input, select, textarea, [data-no-swipe]')) return;
              const touch = e.touches[0];
              const nowTs = performance.now();
              const slideWidth =
                carouselTrackRef.current?.parentElement?.clientWidth || window.innerWidth || 360;
              swipeOffsetRef.current = 0;
              didSwipeDragRef.current = false;
              swipeStartRef.current = {
                x: touch.clientX,
                y: touch.clientY,
                startTime: nowTs,
                lastX: touch.clientX,
                lastTime: nowTs,
                velocity: 0,
                width: slideWidth,
                active: true,
                locked: null,
              };
            }}
            onTouchMove={(e) => {
              if (isAdminBureauMode) return;
              const state = swipeStartRef.current;
              if (!state || !state.active) return;
              const touch = e.touches[0];
              const dx = touch.clientX - state.x;
              const dy = touch.clientY - state.y;

              if (!state.locked) {
                if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return;
                state.locked = Math.abs(dx) > Math.abs(dy) * 1.08 ? 'x' : 'y';
                if (state.locked === 'x') {
                  setGlobalSwipingFlag(true);
                }
              }

              if (state.locked === 'x') {
                didSwipeDragRef.current = true;
                const nowTs = performance.now();
                const dt = Math.max(1, nowTs - state.lastTime);
                const instVel = (touch.clientX - state.lastX) / dt;
                state.velocity = state.velocity * 0.45 + instVel * 0.55;
                state.lastX = touch.clientX;
                state.lastTime = nowTs;

                const effOffset =
                  (activeTab === 'home' && dx > 0) || (activeTab === 'calendar' && dx < 0)
                    ? dx * 0.22
                    : Math.max(-state.width, Math.min(state.width, dx));
                swipeOffsetRef.current = effOffset;
                const track = carouselTrackRef.current;
                if (track) {
                  const basePx = activeTab === 'home' ? 0 : -state.width;
                  track.style.transition = 'none';
                  track.style.transform = `translate3d(${basePx + effOffset}px, 0, 0)`;
                }
              }
            }}
            onTouchEnd={finishHorizontalSwipe}
            onTouchCancel={finishHorizontalSwipe}
            onMouseDown={(e) => {
              if (isAdminBureauMode || e.button !== 0) return;
              const target = e.target as HTMLElement | null;
              if (target?.closest('canvas, input, select, textarea, [data-no-swipe]')) return;
              const nowTs = performance.now();
              const slideWidth =
                carouselTrackRef.current?.parentElement?.clientWidth || window.innerWidth || 360;
              swipeOffsetRef.current = 0;
              swipeStartRef.current = {
                x: e.clientX,
                y: e.clientY,
                startTime: nowTs,
                lastX: e.clientX,
                lastTime: nowTs,
                velocity: 0,
                width: slideWidth,
                active: true,
                locked: null,
              };
              didSwipeDragRef.current = false;
            }}
            onMouseMove={(e) => {
              if (isAdminBureauMode) return;
              const state = swipeStartRef.current;
              if (!state || !state.active) return;
              const dx = e.clientX - state.x;
              const dy = e.clientY - state.y;

              if (!state.locked) {
                if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return;
                state.locked = Math.abs(dx) > Math.abs(dy) * 1.08 ? 'x' : 'y';
                if (state.locked === 'x') {
                  setGlobalSwipingFlag(true);
                }
              }

              if (state.locked === 'x') {
                didSwipeDragRef.current = true;
                const nowTs = performance.now();
                const dt = Math.max(1, nowTs - state.lastTime);
                const instVel = (e.clientX - state.lastX) / dt;
                state.velocity = state.velocity * 0.45 + instVel * 0.55;
                state.lastX = e.clientX;
                state.lastTime = nowTs;

                const effOffset =
                  (activeTab === 'home' && dx > 0) || (activeTab === 'calendar' && dx < 0)
                    ? dx * 0.22
                    : Math.max(-state.width, Math.min(state.width, dx));
                swipeOffsetRef.current = effOffset;
                const track = carouselTrackRef.current;
                if (track) {
                  const basePx = activeTab === 'home' ? 0 : -state.width;
                  track.style.transition = 'none';
                  track.style.transform = `translate3d(${basePx + effOffset}px, 0, 0)`;
                }
              }
            }}
            onMouseUp={finishHorizontalSwipe}
            onMouseLeave={finishHorizontalSwipe}
            onClickCapture={(e) => {
              if (didSwipeDragRef.current) {
                e.stopPropagation();
                e.preventDefault();
                didSwipeDragRef.current = false;
              }
            }}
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
                  isAdminBureauMode ? 'px-1.5 pt-3.5 sm:pt-4 pb-2.5' : 'px-4 pt-3'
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
              <div className="w-1/2 h-full px-2.5 pt-3 flex flex-col justify-center overflow-hidden flex-shrink-0">
                <CalendarTab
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
          {!showRosterTable && personnelActionableRequests.length > 0 && (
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
                    {personnelActionableRequests[0].personName} · {personnelActionableRequests[0].type} — Bildirim kutusundan hemen onaylayın
                  </div>
                </div>
              </div>
              <span className="px-2.5 py-1 rounded-xl bg-white text-emerald-800 text-[10.5px] font-black shrink-0">
                Onayla →
              </span>
            </button>
          )}
          <nav
            className={`w-full max-w-md flex items-center justify-between gap-1 p-1.5 rounded-full border shadow-lg transition-all ${themePreset.dockBgClass}`}
          >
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
              className={`flex-1 py-2 px-2.5 rounded-full text-xs font-extrabold flex items-center justify-center gap-1 transition-all duration-150 active:scale-95 cursor-pointer ${
                !showRosterTable && activeTab === 'home'
                  ? themePreset.dockActiveBtnClass
                  : isLight
                  ? 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                  : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
              }`}
            >
              <span className="text-sm leading-none">🚨</span>
              <span>Nöbet</span>
              {(settings.defaultStartTab || 'home') === 'home' && (
                <span className="text-[9px] text-amber-400 leading-none" title="Varsayılan Ana Sayfa">
                  ★
                </span>
              )}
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
              className={`flex-1 py-2 px-2.5 rounded-full text-xs font-extrabold flex items-center justify-center gap-1 transition-all duration-150 active:scale-95 cursor-pointer ${
                !showRosterTable && activeTab === 'calendar'
                  ? themePreset.dockActiveBtnClass
                  : isLight
                  ? 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                  : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
              }`}
            >
              <span className="text-sm leading-none">📅</span>
              <span>Takvim</span>
              {settings.defaultStartTab === 'calendar' && (
                <span className="text-[9px] text-amber-400 leading-none" title="Varsayılan Ana Sayfa">
                  ★
                </span>
              )}
            </button>

            <div className={`w-px h-5 ${isLight ? 'bg-slate-200' : 'bg-slate-800'}`} />

            {/* Personnel Individual Notification Inbox Button */}
            <button
              type="button"
              onClick={handleOpenAnnouncementModal}
              className={`relative h-9 px-3 rounded-full flex items-center justify-center gap-1.5 text-xs font-extrabold transition-all duration-150 active:scale-95 cursor-pointer shrink-0 ${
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
              <Bell className="w-4 h-4 shrink-0" />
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
              className={`h-9 px-2.5 rounded-full flex items-center justify-center gap-1 text-xs font-bold transition-all duration-150 active:scale-95 cursor-pointer shrink-0 ${
                isLight
                  ? 'bg-slate-100 text-slate-700 hover:bg-slate-200 hover:text-slate-900'
                  : 'bg-slate-800/90 text-slate-200 hover:bg-slate-700 hover:text-white'
              }`}
              title="Ayarlar"
              aria-label="Ayarlar"
            >
              <Settings className="w-4 h-4" />
              <span className="hidden sm:inline">Ayarlar</span>
            </button>
          </nav>
        </div>
      )}
      </>
      )}

      {/* BUREAU / MULTI-INSTITUTION SERVER MODAL (Mobile fallback; on md+ embedded inside AdminWorkspaceShell) */}
      {isAdminBureauMode && showBureauModal && !isAdminWideViewport && (
        <BureauAdminModal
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
          onTriggerToast={(title, msg) => triggerShiftToast(title, msg, 'custom')}
          onOpenFirstLaunchScreen={() => {
            void enterLoginGate(false);
          }}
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
            const prof = profiles.find((p) => p.id === id);
            if (prof) {
              triggerShiftToast(
                `${prof.name} Profili Aktif`,
                `${settings.groupNames[prof.groupIdx] || `${prof.groupIdx + 1}. Grup`} nöbet düzeni yüklendi.`,
                'custom'
              );
            }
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
            className={`w-full max-w-3xl h-[88vh] max-h-[760px] rounded-2xl sm:rounded-3xl border overflow-hidden shadow-2xl flex flex-col cursor-default ${themePreset.modalBgClass}`}
          >
            <SettingsTab
              settings={effectiveSettings}
              refHistory={refHistory}
              notes={personalCombinedNotes}
              profiles={profiles}
              activeProfileId={activeProfileId}
              defaultDate={singleQueryDate}
              initialPage={settingsInitialPage}
              activeUnit={activeUnit}
              currentUser={currentUser}
              isAuthorizedAdmin={effectiveIsAdmin}
              onSwitchToAdminMode={
                canDualPortalAccess && !isAdminBureauMode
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
      {isAndroidAuthBridge && (
        <div className="fixed inset-0 z-[90] bg-slate-950/95 backdrop-blur-md flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-3xl border border-emerald-500/40 bg-slate-900 text-white shadow-2xl p-5 space-y-4">
            <div className="flex items-center gap-3">
              <img
                src="/vardiya112logo.png"
                alt="Vardiya 112"
                className="w-12 h-12 rounded-2xl border border-rose-500/50 object-cover shrink-0"
              />
              <div>
                <div className="text-[10px] font-black uppercase tracking-wider text-emerald-400">
                  VARDİYA 112 · ANDROID APK GİRİŞ KÖPRÜSÜ
                </div>
                <h2 className="text-base font-black">Chrome Üzerinden APK Giriş Kodu Al</h2>
              </div>
            </div>

            <p className="text-xs text-slate-300 leading-relaxed">
              Android APK içindeki WebView Google açılır penceresini engellediğinde, burada Chrome
              ile giriş yapıp oluşturulan tek seferlik <strong>Vardiya 112 Giriş Anahtarını</strong>{' '}
              kopyalayarak uygulamadaki alana yapıştırabilirsiniz.
            </p>

            {androidBridgeError && (
              <div className="p-2.5 rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-300 text-xs font-semibold">
                {androidBridgeError}
              </div>
            )}

            <button
              type="button"
              disabled={androidBridgeBusy}
              onClick={async () => {
                setAndroidBridgeBusy(true);
                setAndroidBridgeError('');
                try {
                  await signInBureauWithGoogle();
                  const tok = getLastGoogleIdToken();
                  if (tok) {
                    setAndroidBridgeToken(tok);
                  } else {
                    setAndroidBridgeError(
                      'Giriş yapıldı ancak tarayıcı ID Token dönmedi. Lütfen tekrar deneyin.'
                    );
                  }
                } catch (err) {
                  setAndroidBridgeError(
                    err instanceof Error ? err.message : 'Google girişi yapılamadı.'
                  );
                } finally {
                  setAndroidBridgeBusy(false);
                }
              }}
              className="w-full py-2.5 px-4 rounded-2xl bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-white text-xs font-extrabold transition cursor-pointer"
            >
              {androidBridgeBusy
                ? 'Google Hesabı Doğrulanıyor...'
                : '1. Vardiya 112 — Google ile Giriş Yap'}
            </button>

            {androidBridgeToken && (
              <div className="p-3 rounded-2xl bg-emerald-950/50 border border-emerald-500/40 space-y-2">
                <div className="text-[11px] font-extrabold text-emerald-300">
                  ✅ Giriş Kodu Hazır ({currentUser?.email || 'Doğrulandı'})
                </div>
                <textarea
                  readOnly
                  rows={3}
                  value={androidBridgeToken}
                  className="w-full p-2 rounded-xl bg-slate-950 border border-slate-800 text-[10px] font-mono text-emerald-200 outline-none"
                />
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(androidBridgeToken);
                      setAndroidBridgeCopied(true);
                      setTimeout(() => setAndroidBridgeCopied(false), 3000);
                    } catch {
                      // ignore
                    }
                  }}
                  className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black transition cursor-pointer"
                >
                  {androidBridgeCopied
                    ? '✓ Kopyalandı! Şimdi Vardiya 112 APK Uygulamasına Dönün'
                    : '2. Giriş Kodunu Kopyala (APK İçine Yapıştırın)'}
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={() => {
                setIsAndroidAuthBridge(false);
                try {
                  const cleanUrl = window.location.pathname;
                  window.history.replaceState({}, '', cleanUrl);
                } catch {
                  // ignore
                }
              }}
              className="w-full py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold transition cursor-pointer"
            >
              Web Uygulamasına Geç
            </button>
          </div>
        </div>
      )}

      {selectedCalendarDateForNote && (
        <QuickNoteModal
          dateISO={selectedCalendarDateForNote}
          settings={effectiveSettings}
          refHistory={refHistory}
          notes={isAdminBureauMode ? combinedNotes : personalCombinedNotes}
          allNotes={combinedNotes}
          activeProfileName={activeProfile?.name}
          activeUnit={activeUnit}
          activeUnitLeaveRequests={activeUnitLeaveRequests}
          myAdminDoc={myAdminDoc}
          isSuperAdmin={isSuperAdmin}
          isAuthorizedAdmin={isAuthorizedAdmin}
          currentUserUid={currentUser?.uid}
          isAdminBureauMode={isAdminBureauMode}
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
          onDismiss={() => setSelectedCalendarDateForNote(null)}
        />
      )}

      {/* GENERAL ANNOUNCEMENTS MODAL (Personnel Reader + Admin Direct Publisher & Manager) */}
      {showAnnouncementModal && (
        <div
          onClick={() => setShowAnnouncementModal(false)}
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4 animate-fade-in"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`w-full max-w-lg rounded-3xl border shadow-2xl overflow-hidden flex flex-col ${
              isLight
                ? 'bg-white border-slate-200 text-slate-900'
                : 'bg-[#111622] border-slate-800 text-white'
            }`}
          >
            {/* Header */}
            <div
              className={`px-5 py-4 border-b flex items-center justify-between gap-3 ${
                isLight ? 'border-slate-100 bg-amber-50/60' : 'border-slate-800/80 bg-amber-950/20'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-10 h-10 rounded-2xl bg-amber-500/20 border border-amber-500/40 flex items-center justify-center text-amber-400 shrink-0">
                  {isAdminBureauMode ? (
                    <Megaphone className="w-5 h-5" />
                  ) : (
                    <Bell className="w-5 h-5" />
                  )}
                </div>
                <div className="min-w-0">
                  <div className="text-[10px] font-black uppercase tracking-wider text-amber-500 truncate">
                    {activeUnit?.name || settings.activeUnitName || 'Kurum Bildirimi'}
                  </div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm sm:text-base font-black truncate">
                      {isAdminBureauMode
                        ? 'Kurum Duyurusu Ekle & Yönet'
                        : 'Bireysel Bildirim Kutusu'}
                    </h3>
                    {!isAdminBureauMode && totalPersonnelInboxCount > 0 && (
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-black shrink-0 ${
                          isLight
                            ? 'bg-amber-200/80 text-amber-900'
                            : 'bg-amber-500/20 text-amber-300'
                        }`}
                      >
                        {totalPersonnelInboxCount}
                      </span>
                    )}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowAnnouncementModal(false)}
                className={`w-8 h-8 rounded-xl flex items-center justify-center transition cursor-pointer shrink-0 ${
                  isLight
                    ? 'bg-slate-100 hover:bg-slate-200 text-slate-600'
                    : 'bg-slate-800 hover:bg-slate-700 text-slate-300'
                }`}
                aria-label="Kapat"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Body */}
            <div className="p-4 sm:p-5 space-y-4 max-h-[75vh] overflow-y-auto">
              {/* ADMIN ANNOUNCEMENT CREATOR FORM */}
              {isAdminBureauMode && (
                <div
                  className={`p-3.5 sm:p-4 rounded-2xl border space-y-3 ${
                    isLight
                      ? 'bg-amber-50/50 border-amber-200/90'
                      : 'bg-slate-900/80 border-amber-500/30'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-black uppercase tracking-wide text-amber-500 flex items-center gap-1.5">
                      <Megaphone className="w-3.5 h-3.5" />
                      <span>Yeni Genel Duyuru Yayınla</span>
                    </span>
                    <span
                      className={`text-[10.5px] font-semibold ${
                        isLight ? 'text-slate-500' : 'text-slate-400'
                      }`}
                    >
                      Sunucuya Kaydedilir · PDF Eklenebilir
                    </span>
                  </div>

                  <div className="space-y-2.5">
                    <div>
                      <label
                        className={`block text-[11px] font-extrabold mb-1 ${
                          isLight ? 'text-slate-700' : 'text-slate-300'
                        }`}
                      >
                        Duyuru Başlığı (İsteğe Bağlı)
                      </label>
                      <input
                        type="text"
                        value={adminAnnTitle}
                        onChange={(e) => setAdminAnnTitle(e.target.value)}
                        maxLength={140}
                        placeholder="Örn: Kasım Ayı Resmi Nöbet Çizelgesi ve Resmi Yazı"
                        className={`w-full h-9.5 px-3 rounded-xl border text-xs font-semibold outline-none transition ${
                          isLight
                            ? 'bg-white border-slate-300 text-slate-900 focus:border-amber-500'
                            : 'bg-slate-950 border-slate-700 text-white focus:border-amber-400'
                        }`}
                      />
                    </div>

                    <div>
                      <label
                        className={`block text-[11px] font-extrabold mb-1 ${
                          isLight ? 'text-slate-700' : 'text-slate-300'
                        }`}
                      >
                        Duyuru Metni
                      </label>
                      <textarea
                        rows={3}
                        value={adminAnnContent}
                        onChange={(e) => setAdminAnnContent(e.target.value)}
                        maxLength={1800}
                        placeholder="Tüm personellere bildirim olarak gösterilecek duyuru metnini buraya yazın..."
                        className={`w-full p-2.5 rounded-xl border text-xs font-semibold outline-none transition resize-none ${
                          isLight
                            ? 'bg-white border-slate-300 text-slate-900 focus:border-amber-500'
                            : 'bg-slate-950 border-slate-700 text-white focus:border-amber-400'
                        }`}
                      />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                      <div className="flex items-center gap-2 flex-wrap min-w-0">
                        <label
                          className={`h-9 px-3 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer ${
                            isLight
                              ? 'bg-white hover:bg-slate-100 border-slate-300 text-slate-700'
                              : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-200'
                          }`}
                        >
                          <Paperclip className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                          <span>Resmi Yazı / PDF Ekle (Maks. 5 MB)</span>
                          <input
                            type="file"
                            accept=".pdf,application/pdf,image/*,.doc,.docx"
                            onChange={handleSelectAdminAnnouncementFile}
                            className="hidden"
                          />
                        </label>

                        {adminAnnAttachName && (
                          <div
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl border text-[11px] font-bold ${
                              isLight
                                ? 'bg-amber-100 border-amber-300 text-amber-900'
                                : 'bg-amber-950/50 border-amber-500/40 text-amber-200'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() =>
                                setPreviewDocument({
                                  title: adminAnnTitle.trim() || 'Taslak Ekli Belge',
                                  fileName: adminAnnAttachName,
                                  mimeType: adminAnnAttachType,
                                  dataUrl: adminAnnAttachDataUrl,
                                })
                              }
                              className="inline-flex items-center gap-1.5 min-w-0 hover:underline cursor-pointer"
                              title="Belgeyi Önizle"
                            >
                              <Eye className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                              <span className="max-w-[160px] truncate">{adminAnnAttachName}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setAdminAnnAttachName('');
                                setAdminAnnAttachType('');
                                setAdminAnnAttachDataUrl('');
                              }}
                              className="p-0.5 rounded hover:bg-black/10 cursor-pointer"
                              title="Eki Kaldır"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </div>
                        )}
                      </div>

                      <button
                        type="button"
                        disabled={publishingAdminAnn || !adminAnnContent.trim()}
                        onClick={() => void handlePublishAdminAnnouncement()}
                        className="h-9 px-4 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-45 text-slate-950 text-xs font-black inline-flex items-center justify-center gap-1.5 transition cursor-pointer shrink-0 shadow-xs"
                      >
                        <Megaphone className="w-3.5 h-3.5 shrink-0" />
                        <span>
                          {publishingAdminAnn ? 'Yayınlanıyor...' : 'Duyuruyu Yayınla'}
                        </span>
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* ADMIN LIST VS PERSONNEL INDIVIDUAL NOTIFICATION INBOX */}
              {isAdminBureauMode ? (
                <div className="space-y-3">
                  {adminGroupChangeNotifications.length > 0 && (
                    <div className="space-y-2">
                      <div className="text-xs font-extrabold text-purple-500">
                        🔄 Gönderilen Personel Grup Değişikliği Bildirimleri (
                        {adminGroupChangeNotifications.length})
                      </div>
                      {adminGroupChangeNotifications.map((ann) => (
                        <div
                          key={`adm_grp_${ann.id}`}
                          className={`p-3.5 rounded-2xl border space-y-1.5 transition ${
                            isLight
                              ? 'bg-purple-50/85 border-purple-300 text-slate-900'
                              : 'bg-purple-950/30 border-purple-500/40 text-slate-100'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 flex-wrap">
                            <div className="flex items-center gap-1.5 flex-wrap min-w-0">
                              <span className="px-2 py-0.5 rounded-lg text-[10px] font-black uppercase tracking-wider bg-purple-600 text-white shrink-0">
                                🔄 Grup Değişikliği
                              </span>
                              <span className="text-xs font-extrabold truncate">
                                Alıcı: {ann.attachmentName}
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => void handleDeleteAdminAnnouncement(ann.id)}
                              className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-500/15 transition cursor-pointer shrink-0"
                              title="Bildirimi Sil"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                          <div className="text-xs font-semibold leading-relaxed whitespace-pre-wrap break-words">
                            {ann.content}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  <div
                    className={`text-xs font-extrabold ${
                      isLight ? 'text-slate-700' : 'text-slate-300'
                    }`}
                  >
                    Yayınlanan Kurum Duyuruları ({adminNonGroupAnnouncements.length})
                  </div>

                  {adminNonGroupAnnouncements.length > 0 ? (
                    adminNonGroupAnnouncements.map((ann) => (
                      <div
                        key={ann.id}
                        className={`p-3.5 sm:p-4 rounded-2xl border space-y-2 transition ${
                          isLight
                            ? 'bg-amber-50/70 border-amber-300 text-slate-900'
                            : 'bg-amber-950/25 border-amber-500/40 text-slate-100'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <span className="text-xs font-extrabold truncate flex-1 min-w-0">
                            {ann.title || 'Resmi Kurum Duyurusu'}
                          </span>
                          <button
                            type="button"
                            onClick={() => void handleDeleteAdminAnnouncement(ann.id)}
                            className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-500/15 transition cursor-pointer shrink-0"
                            title="Duyuruyu Tüm Personellerden Sil"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <div className="text-xs sm:text-sm font-semibold leading-relaxed whitespace-pre-wrap break-words">
                          {ann.content}
                        </div>

                        {ann.attachmentDataUrl && (
                          <div className="pt-1 flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                setPreviewDocument({
                                  title: ann.title || 'Resmi Kurum Duyurusu',
                                  fileName: ann.attachmentName || 'resmi_yazi.pdf',
                                  mimeType: ann.attachmentType,
                                  dataUrl: ann.attachmentDataUrl!,
                                })
                              }
                              className={`flex-1 sm:flex-initial px-3 py-1.5 rounded-xl border text-xs font-bold inline-flex items-center justify-center gap-2 transition cursor-pointer ${
                                isLight
                                  ? 'bg-amber-500 hover:bg-amber-600 border-amber-500 text-white shadow-2xs'
                                  : 'bg-amber-500 hover:bg-amber-400 border-amber-400 text-slate-950'
                              }`}
                            >
                              <Eye className="w-3.5 h-3.5 shrink-0" />
                              <span className="truncate max-w-[200px]">
                                {ann.attachmentName || 'Resmi Yazı / PDF Dosyası'}
                              </span>
                              <span className="text-[10px] font-black uppercase tracking-wide opacity-90 shrink-0">
                                Görüntüle
                              </span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDownloadAnnouncementAttachment(ann)}
                              className={`px-2.5 py-1.5 rounded-xl border text-xs font-bold inline-flex items-center justify-center gap-1.5 transition cursor-pointer ${
                                isLight
                                  ? 'bg-white hover:bg-amber-50 border-amber-300 text-amber-900'
                                  : 'bg-slate-900 hover:bg-slate-800 border-amber-500/40 text-amber-200'
                              }`}
                              title="Dosyayı Cihaza İndir"
                            >
                              <Download className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                              <span>İndir</span>
                            </button>
                          </div>
                        )}
                      </div>
                    ))
                  ) : (
                    <div
                      className={`p-5 rounded-2xl border text-center space-y-1.5 ${
                        isLight
                          ? 'bg-slate-50 border-slate-200 text-slate-600'
                          : 'bg-slate-900/60 border-slate-800 text-slate-400'
                      }`}
                    >
                      <Bell className="w-6 h-6 mx-auto opacity-50" />
                      <div className="text-xs font-extrabold">
                        Aktif Genel Duyuru Bulunmuyor
                      </div>
                      <p className="text-[11px] leading-relaxed">
                        Yukarıdaki alandan yeni bir duyuru metni veya resmi yazı PDF dosyası
                        ekleyerek tüm personellere yayınlayabilirsiniz.
                      </p>
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-3">
                  {userSupervisedGroups.length > 0 && (
                    <div
                      className={`p-3 rounded-2xl border flex items-center gap-2.5 ${
                        isLight
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                          : 'bg-emerald-950/30 border-emerald-500/35 text-emerald-200'
                      }`}
                    >
                      <div className="w-8 h-8 rounded-xl bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center shrink-0">
                        <Crown className="w-4 h-4 text-emerald-500" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-black">
                          {userSupervisedGroups
                            .map((g) => settings.groupNames[g] || `${g + 1}. Grup`)
                            .join(', ')}{' '}
                          Grup Sorumlusu (GS) Yetkiniz Aktif
                        </div>
                        <div className="text-[10.5px] opacity-80 leading-snug">
                          Yönetici ekranına girmenize gerek kalmadan grubunuzun izin ve nöbet değişimi
                          taleplerini doğrudan bu bildirim kutusundan onaylayabilirsiniz.
                        </div>
                      </div>
                    </div>
                  )}

                  {totalPersonnelInboxCount > 0 ? (
                    <>
                      <p
                        className={`text-[11px] font-medium ${
                          isLight ? 'text-slate-500' : 'text-slate-400'
                        }`}
                      >
                        Sildiğiniz bildirimler yalnızca sizin bireysel kutunuzdan kaldırılır.
                      </p>

                      {/* ACTIONABLE REQUESTS AWAITING THIS USER'S SIGNATURE (PARTNER / GS / BUREAU / DIRECTOR) */}
                      {personnelActionableRequests.length > 0 && (
                        <div className="space-y-2.5">
                          <div className="text-[11px] font-black uppercase tracking-wider text-emerald-500 flex items-center gap-1.5">
                            <ShieldCheck className="w-3.5 h-3.5" />
                            <span>
                              {userSupervisedGroups.length > 0
                                ? `Grup Sorumlusu (GS) & Değişim Onayınızı Bekleyen Talepler (${personnelActionableRequests.length})`
                                : `Onayınızı & İmzanızı Bekleyen Formlar (${personnelActionableRequests.length})`}
                            </span>
                          </div>
                          {personnelActionableRequests.map((req) => {
                            const stageInfo = getRequestStageMeta(req);
                            const signerIdentity =
                              activePersonnelIdentity ||
                              myAdminDoc?.name ||
                              currentUser?.displayName ||
                              '';
                            const perm = canUserSignCurrentStage({
                              req,
                              workerName: signerIdentity,
                              myAdminDoc,
                              isSuperAdmin,
                              isAuthorizedAdmin,
                              unit: activeUnit,
                              fallbackGroupMembers: settings.groupMembers,
                              fallbackGroupNames: settings.groupNames,
                            });
                            const isBusyThis = busyInboxApprovalId === req.id;
                            const isRejectingThis = inboxRejectingId === req.id;
                            const groupLabel =
                              activeUnit?.groupNames?.[req.groupIdx] ||
                              settings.groupNames[req.groupIdx] ||
                              `${req.groupIdx + 1}. Grup`;

                            return (
                              <div
                                key={`act_${req.id}`}
                                className={`p-3.5 rounded-2xl border space-y-2.5 ${
                                  isLight
                                    ? 'bg-emerald-50/85 border-emerald-200 text-slate-900'
                                    : 'bg-emerald-950/30 border-emerald-500/40 text-slate-100'
                                }`}
                              >
                                <div className="flex items-start justify-between gap-2 flex-wrap">
                                  <div className="min-w-0">
                                    <div className="flex items-center gap-1.5 flex-wrap">
                                      <span className="text-xs font-extrabold">
                                        {req.personName}
                                      </span>
                                      <span
                                        className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold ${
                                          isLight
                                            ? 'bg-white border border-emerald-200 text-emerald-800'
                                            : 'bg-slate-900 border border-emerald-500/30 text-emerald-300'
                                        }`}
                                      >
                                        {groupLabel}
                                      </span>
                                      <span className="text-xs font-bold text-emerald-500">
                                        · {req.type}
                                      </span>
                                    </div>
                                    <div className="text-[11px] font-mono font-bold opacity-85 mt-0.5">
                                      {trDateFormatter(req.startDate)}
                                      {req.swapTargetDate
                                        ? ` ⇄ ${trDateFormatter(req.swapTargetDate)}`
                                        : req.endDate && req.endDate !== req.startDate
                                        ? ` – ${trDateFormatter(req.endDate)} (${countInclusiveDays(
                                            req.startDate,
                                            req.endDate
                                          )} Gün)`
                                        : ''}
                                      {req.swapWithPerson ? ` · Karşı: ${req.swapWithPerson}` : ''}
                                    </div>
                                    {req.desc && (
                                      <div
                                        className={`text-[11px] mt-1 leading-snug ${
                                          isLight ? 'text-slate-600' : 'text-slate-300'
                                        }`}
                                      >
                                        {req.desc}
                                      </div>
                                    )}
                                  </div>
                                  <span
                                    className={`px-2 py-0.5 rounded-md border text-[10px] font-bold shrink-0 ${stageInfo.colorClass}`}
                                  >
                                    {perm.personalActionRole === 'GS'
                                      ? '👑 GS Onayı Bekliyor'
                                      : stageInfo.label}
                                  </span>
                                </div>

                                {isRejectingThis && (
                                  <div className="space-y-2 pt-1">
                                    <input
                                      type="text"
                                      value={inboxRejectReason}
                                      onChange={(e) => setInboxRejectReason(e.target.value)}
                                      maxLength={160}
                                      placeholder="Reddetme gerekçesi (isteğe bağlı)..."
                                      className={`w-full h-8.5 px-3 rounded-xl border text-xs font-medium outline-none ${
                                        isLight
                                          ? 'bg-white border-rose-300 text-slate-900'
                                          : 'bg-slate-950 border-rose-500/40 text-white'
                                      }`}
                                    />
                                    <div className="flex items-center justify-end gap-2">
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setInboxRejectingId(null);
                                          setInboxRejectReason('');
                                        }}
                                        className="px-2.5 py-1 rounded-lg text-xs font-semibold opacity-75 cursor-pointer"
                                      >
                                        Vazgeç
                                      </button>
                                      <button
                                        type="button"
                                        disabled={isBusyThis}
                                        onClick={() => void handleQuickRejectFromPersonalInbox(req)}
                                        className="px-3 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer"
                                      >
                                        {isBusyThis ? 'İşleniyor...' : 'Reddetmeyi Onayla'}
                                      </button>
                                    </div>
                                  </div>
                                )}

                                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                                  <div className="flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      disabled={isBusyThis}
                                      onClick={() => {
                                        if (isRejectingThis) {
                                          setInboxRejectingId(null);
                                          setInboxRejectReason('');
                                        } else {
                                          setInboxRejectingId(req.id);
                                          setInboxRejectReason('');
                                        }
                                      }}
                                      className={`px-2.5 py-1.5 rounded-xl border text-[11px] font-bold transition cursor-pointer ${
                                        isLight
                                          ? 'bg-white hover:bg-rose-50 border-rose-200 text-rose-600'
                                          : 'bg-rose-950/40 hover:bg-rose-900/50 border-rose-500/35 text-rose-300'
                                      }`}
                                    >
                                      Reddet
                                    </button>
                                    <button
                                      type="button"
                                      disabled={isBusyThis}
                                      onClick={() => {
                                        setShowAnnouncementModal(false);
                                        setSelectedFormRequestModal(req);
                                      }}
                                      className={`px-2.5 py-1.5 rounded-xl border text-[11px] font-bold inline-flex items-center gap-1 transition cursor-pointer ${
                                        isLight
                                          ? 'bg-white hover:bg-slate-100 border-slate-300 text-slate-700'
                                          : 'bg-slate-900 hover:bg-slate-800 border-slate-700 text-slate-200'
                                      }`}
                                      title="Resmi A4 kağıdını incele ve ıslak imza çiz"
                                    >
                                      <FileText className="w-3.5 h-3.5" />
                                      <span>Formu & İmzayı Gör</span>
                                    </button>
                                  </div>

                                  <button
                                    type="button"
                                    disabled={isBusyThis}
                                    onClick={() => void handleQuickApproveFromPersonalInbox(req)}
                                    className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-extrabold inline-flex items-center gap-1.5 shadow-xs transition cursor-pointer"
                                  >
                                    <Check className="w-3.5 h-3.5" />
                                    <span>
                                      {isBusyThis
                                        ? 'Onaylanıyor...'
                                        : perm.personalButtonLabel ||
                                          'GS Olarak Onayla (İdari Büroya İlet)'}
                                    </span>
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}

                      {/* TARGETED GROUP CHANGE NOTIFICATIONS FOR THIS PERSONNEL */}
                      {personnelGroupChangeNotifications.length > 0 && (
                        <div className="space-y-2">
                          <div className="text-[11px] font-black uppercase tracking-wider text-indigo-500 flex items-center gap-1.5">
                            <Bell className="w-3.5 h-3.5" />
                            <span>
                              Vardiya Grubu Değişikliği Bildirimleri ({personnelGroupChangeNotifications.length})
                            </span>
                          </div>
                          {personnelGroupChangeNotifications.map((ann) => (
                            <div
                              key={`grpchg_${ann.id}`}
                              className={`p-3.5 sm:p-4 rounded-2xl border space-y-2 transition ${
                                isLight
                                  ? 'bg-indigo-50/80 border-indigo-200 text-slate-900'
                                  : 'bg-indigo-950/30 border-indigo-500/40 text-slate-100'
                              }`}
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div className="flex items-center gap-1.5 flex-wrap min-w-0">
                                  <span className="px-2 py-0.5 rounded-lg text-[10px] font-black uppercase tracking-wider bg-indigo-600 text-white shrink-0">
                                    🔄 Grup Değişikliği
                                  </span>
                                  <span className="text-xs font-extrabold truncate">
                                    {ann.title || 'Vardiya Grubu Değişikliği Bildirimi'}
                                  </span>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => handleDeletePersonalAnnouncement(ann.id)}
                                  className={`px-2 py-1 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 transition cursor-pointer shrink-0 ${
                                    isLight
                                      ? 'text-rose-600 hover:bg-rose-100'
                                      : 'text-rose-400 hover:bg-rose-500/20'
                                  }`}
                                  title="Bu bildirimi sil"
                                  aria-label="Bu bildirimi sil"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                  <span>Sil</span>
                                </button>
                              </div>
                              <div className="text-xs sm:text-sm font-semibold leading-relaxed whitespace-pre-wrap break-words">
                                {ann.content}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}

                      {/* REJECTED LEAVE / REPORT REQUEST NOTIFICATIONS */}
                      {personnelVisibleRejectedRequests.map((req) => {
                        const days = countInclusiveDays(req.startDate, req.endDate || req.startDate);
                        return (
                          <div
                            key={`rej_${req.id}`}
                            className={`p-3.5 sm:p-4 rounded-2xl border space-y-2 transition ${
                              isLight
                                ? 'bg-rose-50/75 border-rose-200 text-slate-900'
                                : 'bg-rose-950/25 border-rose-500/35 text-slate-100'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex items-center gap-1.5 flex-wrap min-w-0">
                                <span className="px-2 py-0.5 rounded-lg text-[10px] font-black uppercase tracking-wider bg-rose-600 text-white inline-flex items-center gap-1 shrink-0">
                                  <AlertCircle className="w-3 h-3" />
                                  <span>Talep Reddedildi</span>
                                </span>
                                <span className="text-xs font-extrabold text-rose-500 truncate">
                                  {req.type} · {days} Gün
                                </span>
                              </div>
                              <button
                                type="button"
                                onClick={() => handleDeletePersonalRejectedRequest(req.id)}
                                className={`px-2 py-1 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 transition cursor-pointer shrink-0 ${
                                  isLight
                                    ? 'text-rose-600 hover:bg-rose-100'
                                    : 'text-rose-400 hover:bg-rose-500/20'
                                }`}
                                title="Bu bildirimi sil"
                                aria-label="Bu bildirimi sil"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                <span>Sil</span>
                              </button>
                            </div>

                            <div className="text-xs font-mono font-bold tabular-nums">
                              {trDateFormatter(req.startDate)}
                              {req.endDate && req.endDate !== req.startDate
                                ? ` – ${trDateFormatter(req.endDate)}`
                                : ''}
                            </div>

                            {req.desc && (
                              <div
                                className={`text-xs leading-relaxed whitespace-pre-wrap break-words ${
                                  isLight ? 'text-slate-700' : 'text-slate-300'
                                }`}
                              >
                                {req.desc}
                              </div>
                            )}
                          </div>
                        );
                      })}

                      {/* GENERAL & INDIVIDUAL INSTITUTIONAL ANNOUNCEMENTS */}
                      {personnelVisibleAnnouncements.map((ann) => {
                        const annMeta = parseAnnouncementMeta(ann);
                        return (
                        <div
                          key={ann.id}
                          className={`p-3.5 sm:p-4 rounded-2xl border space-y-2 transition ${
                            annMeta.isPersonal
                              ? isLight
                                ? 'bg-indigo-50/70 border-indigo-200 text-slate-900'
                                : 'bg-indigo-950/35 border-indigo-500/40 text-slate-100'
                              : isLight
                              ? 'bg-amber-50/60 border-amber-200 text-slate-900'
                              : 'bg-slate-900/70 border-slate-700/80 text-slate-100'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-center gap-1.5 min-w-0 flex-1 flex-wrap">
                              <span
                                className={`px-2 py-0.5 rounded-lg text-[10px] font-black uppercase tracking-wider shrink-0 ${
                                  annMeta.isPersonal
                                    ? isLight
                                      ? 'bg-indigo-200/90 text-indigo-900'
                                      : 'bg-indigo-500/25 text-indigo-200'
                                    : isLight
                                    ? 'bg-amber-200/80 text-amber-900'
                                    : 'bg-amber-500/20 text-amber-300'
                                }`}
                              >
                                {annMeta.isPersonal ? 'Bireysel Duyuru · Size Özel' : 'Kurum Duyurusu'}
                              </span>
                              <span className="text-xs font-extrabold truncate">
                                {ann.title || (annMeta.isPersonal ? 'Bireysel Duyuru' : 'Resmi Kurum Duyurusu')}
                              </span>
                            </div>

                            <button
                              type="button"
                              onClick={() => handleDeletePersonalAnnouncement(ann.id)}
                              className={`px-2 py-1 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 transition cursor-pointer shrink-0 ${
                                isLight
                                  ? 'text-rose-600 hover:bg-rose-100'
                                  : 'text-rose-400 hover:bg-rose-500/20'
                              }`}
                              title="Bu bildirimi sil"
                              aria-label="Bu bildirimi sil"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>Sil</span>
                            </button>
                          </div>

                          <div className="text-xs sm:text-sm font-semibold leading-relaxed whitespace-pre-wrap break-words">
                            {ann.content}
                          </div>

                          {annMeta.hasFileAttachment && ann.attachmentDataUrl && (
                            <div className="pt-1 flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                onClick={() =>
                                  setPreviewDocument({
                                    title: ann.title || 'Resmi Kurum Duyurusu',
                                    fileName: annMeta.cleanAttachmentName || 'resmi_yazi.pdf',
                                    mimeType: annMeta.cleanAttachmentType,
                                    dataUrl: ann.attachmentDataUrl!,
                                  })
                                }
                                className={`flex-1 sm:flex-initial px-3 py-1.5 rounded-xl border text-xs font-bold inline-flex items-center justify-center gap-2 transition cursor-pointer ${
                                  isLight
                                    ? 'bg-amber-500 hover:bg-amber-600 border-amber-500 text-white shadow-2xs'
                                    : 'bg-amber-500 hover:bg-amber-400 border-amber-400 text-slate-950'
                                }`}
                              >
                                <Eye className="w-3.5 h-3.5 shrink-0" />
                                <span className="truncate max-w-[200px]">
                                  {annMeta.cleanAttachmentName || 'Resmi Yazı / PDF Dosyası'}
                                </span>
                                <span className="text-[10px] font-black uppercase tracking-wide opacity-90 shrink-0">
                                  Görüntüle
                                </span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDownloadAnnouncementAttachment(ann)}
                                className={`px-2.5 py-1.5 rounded-xl border text-xs font-bold inline-flex items-center justify-center gap-1.5 transition cursor-pointer ${
                                  isLight
                                    ? 'bg-white hover:bg-amber-50 border-amber-300 text-amber-900'
                                    : 'bg-slate-900 hover:bg-slate-800 border-amber-500/40 text-amber-200'
                                }`}
                                title="Dosyayı Cihaza İndir"
                              >
                                <Download className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                                <span>İndir</span>
                              </button>
                            </div>
                          )}
                        </div>
                        );
                      })}
                    </>
                  ) : (
                    <div
                      className={`p-6 rounded-2xl border text-center space-y-1.5 ${
                        isLight
                          ? 'bg-slate-50 border-slate-200 text-slate-600'
                          : 'bg-slate-900/60 border-slate-800 text-slate-400'
                      }`}
                    >
                      <Bell className="w-6 h-6 mx-auto opacity-50" />
                      <div className="text-xs font-extrabold">Bildirim Kutunuz Boş</div>
                      <p className="text-[11px] leading-relaxed">
                        Yeni bir kurum duyurusu veya izin/rapor talep bildirimi geldiğinde burada
                        görünecektir.
                      </p>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Footer */}
            <div
              className={`px-5 py-3 border-t flex items-center gap-2 ${
                !isAdminBureauMode && totalPersonnelInboxCount > 0
                  ? 'justify-between'
                  : 'justify-end'
              } ${
                isLight ? 'border-slate-100 bg-slate-50/60' : 'border-slate-800/80 bg-slate-950/40'
              }`}
            >
              {!isAdminBureauMode && totalPersonnelInboxCount > 0 && (
                <button
                  type="button"
                  onClick={handleClearAllPersonalNotifications}
                  className={`px-3.5 py-2 rounded-xl border text-xs font-extrabold inline-flex items-center gap-1.5 transition cursor-pointer ${
                    isLight
                      ? 'bg-rose-50 hover:bg-rose-100 border-rose-200 text-rose-700'
                      : 'bg-rose-950/40 hover:bg-rose-900/50 border-rose-500/35 text-rose-300'
                  }`}
                >
                  <Trash2 className="w-3.5 h-3.5 shrink-0" />
                  <span>Tümünü Sil</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setShowAnnouncementModal(false)}
                className="px-5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-black transition cursor-pointer"
              >
                Kapat
              </button>
            </div>
          </div>
        </div>
      )}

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
          isLight={isLight}
          currentSignerName={
            activePersonnelIdentity || myAdminDoc?.name || currentUser?.displayName || 'Personel'
          }
          myAdminDoc={myAdminDoc}
          isSuperAdmin={isSuperAdmin}
          isAuthorizedAdmin={isAuthorizedAdmin}
          fallbackGroupMembers={settings.groupMembers}
          fallbackGroupNames={settings.groupNames}
          onTriggerToast={(title, msg) => triggerShiftToast(title, msg, 'custom')}
          onClose={() => setSelectedFormRequestModal(null)}
        />
      )}
    </div>
  );
};
