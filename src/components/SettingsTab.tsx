import { useLeaveSubmission } from '../hooks/useLeaveSubmission';
import React, { useState, useRef, useEffect } from 'react';
import { User } from 'firebase/auth';
import {
  AppSettings,
  InstitutionUnitDoc,
  NoteItem,
  ProfileAvatarColor,
  RefRecord,
  ShiftPresetOption,
  UnitLeaveRequestDoc,
  UnitProfileLockDoc,
  UserProfile,
} from '../types';
import {
  trDateFormatter,
  toISODate,
  addDays,
  createLocalDate,
  countInclusiveDays,
  expandDateRangeISO,
  findSecurityConcurrentLeaveConflict,
  runBuiltInTests,
  querySingleDayForGroup,
  groupConsecutiveRecords,
  isSamePersonNameTR,
  isSecurityNwhMode,
  resolveSecurityDaySchedule,
} from '../shiftEngine';
import {
  getTurkishOfficialHolidayName,
  isWeekendOrOfficialHoliday,
} from '../utils/turkishHolidays';
import {
  AVATAR_COLORS,
  SHIFT_PRESETS,
  formatMemberListTitleCaseTR,
  formatTitleCaseTR,
} from '../storage';
import { AdminSection } from './BureauAdminModal';
import { requestSystemNotificationPermission } from './ToastNotification';
import {
  PHONE_ALARM_SYNC_EVENT,
  PhoneAlarmSyncState,
  exportMonthlyShiftsWithNativeAlarmICS,
  findNextUpcomingShiftForUser,
  getPhoneAlarmSyncState,
  isAndroidDevice,
  isShiftSyncedToPhoneAlarm,
  openDeviceNativeAlarmClock,
  syncNativeLocalNotificationsForShifts,
  triggerShiftAlarmFeedback,
} from '../services/notifications/shiftAlarmService';
import { ShiftScheduleImporter } from './ShiftScheduleImporter';
import { APP_RELEASE_HISTORY, APP_VERSION_LABEL } from './DeveloperInfoModal';
import { CalendarFeedCard } from './CalendarFeedCard';
import { DeveloperFeedbackCard } from './DeveloperFeedbackCard';
import { EveningReminderCard } from './EveningReminderCard';
import type { AppUpdateState } from '../hooks/useAppUpdate';
import {
  addUnitRosterNoteRangeToCloud,
} from '../services/institutionUnitService';
import { resolvePrivateAttachmentDownloadUrl } from '../services/privateAttachmentService';
import { THEME_PRESETS, calculateSunTimes, getThemePreset, isLightTheme } from '../themes';
import { PWAInstallButton } from './PWAInstallButton';
import { AnnualLeaveCard } from './AnnualLeaveCard';
import { saveOrShareFile } from '../services/files/fileService';
import { copyTextToClipboard } from '../services/share/shareService';
import { requestCurrentLocation } from '../services/permissions/permissionService';
import { isCapacitorNative } from '../services/platform/platformService';
import {
  acquireMicrophoneStream,
  ensureMicrophoneAccess,
  ensureNativeSpeechRecognitionPlugin,
  getWebSpeechRecognitionCtor,
  pickBestAudioRecordingMimeType,
  transcribeVoiceAudioBlob,
} from '../services/audio/voiceInputService';
import { formatFriendlyApiError } from '../services/api/apiClient';
import {
  DEFAULT_WEATHER_CITY,
  findNearestProvinceByCoords,
  TURKISH_PROVINCES,
} from '../utils/weather';
import {
  ChevronRight,
  ChevronLeft,
  ChevronDown,
  Trash2,
  X,
  Plus,
  Minus,
  Mic,
  MicOff,
  Loader2,
  Download,
  Upload,
  Copy,
  Users,
  ShieldCheck,
  Calendar,
  Clock,
  Bell,
  Database,
  Check,
  CheckCircle2,
  FileText,
  Info,
  Activity,
  Palette,
  Sun,
  Moon,
  MapPin,
  LogOut,
  RefreshCw,
  Building2,
  MessageSquarePlus,
  Eye,
  PenTool,
  Printer,
  Star,
  ArrowLeftRight,
} from 'lucide-react';
import { ReportPhotoUploadBox } from './ReportPhotoUploadBox';
import { ReportPhotoAttachment } from '../utils/reportPhotoUtils';
import { DocumentViewerModal, PreviewDocumentItem } from './DocumentViewerModal';
import {
  SavedSignatureItem,
  SIGNATURES_UPDATED_EVENT,
  SignaturePadBox,
  addSavedSignatureToStorage,
  deleteSavedSignatureFromStorage,
  getSavedSignatureFromStorage,
  getSavedSignaturesFromStorage,
  setDefaultSavedSignatureInStorage,
} from './SignaturePadBox';
import { findPersonGroupIndicesInRoster } from '../utils/approvalWorkflow';

const PROFILE_AVATAR_BG: Record<ProfileAvatarColor, string> = {
  emerald: 'bg-emerald-600 text-white',
  sky: 'bg-sky-600 text-white',
  amber: 'bg-amber-500 text-white',
  rose: 'bg-rose-600 text-white',
  indigo: 'bg-indigo-600 text-white',
};

const PERSONNEL_ROLE_PRESETS = [
  '112 AÇM Personeli',
  'Çağrı Karşılama Personeli',
  'Grup Sorumlusu (GS)',
  'Teknik Personel',
  'Güvenlik Personeli',
  'İdari Büro Personeli',
  'Kalite Koordinasyon',
  'Kurum Müdürü',
  'Destek Personeli',
];

interface SettingsTabProps {
  settings: AppSettings;
  refHistory: RefRecord[];
  notes: NoteItem[];
  profiles: UserProfile[];
  activeProfileId: string;
  defaultDate: string;
  initialPage?: SettingsSubPage;
  onUpdateSettings: (s: AppSettings) => void;
  onSaveNotes: (notes: NoteItem[], refs: RefRecord[]) => void;
  onSelectProfile: (profileId: string) => void;
  onSaveProfile: (
    profile: UserProfile,
    updatedSettings?: AppSettings,
    makeActive?: boolean
  ) => void;
  onDeleteProfile: (profileId: string) => void;
  onDeleteRef: (idx: number) => void;
  onResetAll: () => void;
  onResyncFromServer?: () => Promise<void>;
  onLockSystem?: () => void;
  onOpenDevModal: () => void;
  onOpenTestModal: () => void;
  activeUnit?: InstitutionUnitDoc | null;
  activeUnitProfileLocks?: UnitProfileLockDoc[];
  approvedPetitions?: UnitLeaveRequestDoc[];
  onOpenPetitionModal?: (req: UnitLeaveRequestDoc) => void;
  currentUser?: User | null;
  isAuthorizedAdmin?: boolean;
  onOpenFirstLaunchScreen?: () => void;
  onSwitchToAdminMode?: () => void;
  onSignOut?: () => Promise<void>;
  onOpenBureauModal?: (section?: AdminSection) => void;
  onTriggerToast?: (title: string, message: string) => void;
  onTriggerTestReminder?: (title: string, message: string) => void;
  appUpdate?: AppUpdateState;
  onClose?: () => void;
  onOpenSwapBoard?: () => void;
  /** Başka bir kişinin paneli önizleniyor: cihaza ve hesaba bağlı kartlar gizlenir. */
  isPreview?: boolean;
}

export type SettingsSubPage =
  | 'main'
  | 'profiles'
  | 'petitions'
  | 'signatures'
  | 'reference'
  | 'shift-hours'
  | 'groups'
  | 'notes'
  | 'themes'
  | 'backup'
  | 'diagnostics'
  | 'feedback'
  | 'about';

const NOTE_TYPES = [
  'İzin / Rapor',
  'Yıllık İzin',
  'İdari İzin',
  'Mazeret İzni',
  'Ücretsiz İzin',
  'Raporlu',
  'Nöbet Değişimi',
  'İcap Nöbeti',
  '24 Saat Nöbet',
  'Ek Nöbet',
  'Görevlendirme',
  'Nöbet Boşa Çıkarma',
  'Grup Değişikliği',
  'Acil Durum',
  'Not',
  'Diğer',
];

const LEAVE_SUB_TYPES = [
  'Yıllık İzin',
  'İdari İzin',
  'Ücretsiz İzin',
  'Raporlu',
  'Mazeret İzni',
] as const;
type LeaveSubType = (typeof LEAVE_SUB_TYPES)[number];

const isLeaveSelectionType = (t: string): boolean =>
  t === 'İzin / Rapor' ||
  t === 'Yıllık İzin' ||
  t === 'İdari İzin' ||
  t === 'Mazeret İzni' ||
  t === 'Ücretsiz İzin' ||
  t === 'Raporlu';

const isMultiDayNoteType = (t: string): boolean =>
  isLeaveSelectionType(t) ||
  t === 'İcap Nöbeti' ||
  t === '24 Saat Nöbet' ||
  t === 'Ek Nöbet' ||
  t === 'Görevlendirme';

const REST_PRESETS = [24, 48, 72, 96];

export const SettingsTab: React.FC<SettingsTabProps> = ({
  settings,
  refHistory,
  notes,
  profiles,
  activeProfileId,
  defaultDate,
  initialPage = 'main',
  onUpdateSettings,
  onSaveNotes,
  onSaveProfile,
  onDeleteRef,
  onResetAll,
  onResyncFromServer,
  activeUnit = null,
  activeUnitProfileLocks = [],
  approvedPetitions = [],
  onOpenPetitionModal,
  currentUser = null,
  onSwitchToAdminMode,
  onSignOut,
  onOpenBureauModal,
  onTriggerToast,
  appUpdate,
  onClose,
  onOpenSwapBoard,
  isPreview = false,
}) => {
  const isAdminMode = settings.appRoleMode === 'admin';
  const isLight = isLightTheme(settings.theme);
  const currentThemePreset = getThemePreset(settings.theme);
  const activeProfile =
    profiles.find((p) => p.id === activeProfileId) || profiles[0];

  const [activePage, setActivePage] = useState<SettingsSubPage>(initialPage);
  const [showDiagnosticsTests, setShowDiagnosticsTests] = useState(false);
  // Onay mührü: onaylanan bir talep bu cihazda ilk kez görüldüğünde mühür basılır gibi iner.
  const approvalStampAnimRef = useRef<Record<string, boolean>>({});
  const shouldAnimateApprovalStamp = (id: string): boolean => {
    if (id in approvalStampAnimRef.current) return approvalStampAnimRef.current[id];
    let animate = false;
    try {
      const key = 'vardiya112.approvalStampSeen';
      const seen: string[] = JSON.parse(localStorage.getItem(key) || '[]');
      if (!seen.includes(id)) {
        animate = true;
        localStorage.setItem(key, JSON.stringify([...seen, id].slice(-300)));
      }
    } catch {
      animate = false;
    }
    approvalStampAnimRef.current[id] = animate;
    return animate;
  };
  const [showJsonPasteRestore, setShowJsonPasteRestore] = useState(false);
  const [confirmSignOut, setConfirmSignOut] = useState(false);
  const [isSigningOut, setIsSigningOut] = useState(false);
  const [reportPhoto, setReportPhoto] = useState<ReportPhotoAttachment | null>(null);
  const [previewDoc, setPreviewDoc] = useState<PreviewDocumentItem | null>(null);
  const [petitionFilter, setPetitionFilter] = useState<'ALL' | 'LEAVE' | 'SWAP'>('ALL');
  const activeSignatureOwner =
    (settings.activeWorkerName || '').trim() ||
    (activeProfile?.name && activeProfile.name !== 'Ana Profilim'
      ? activeProfile.name.trim()
      : '') ||
    (currentUser?.displayName || '').trim();

  const [savedSignatures, setSavedSignatures] = useState<SavedSignatureItem[]>(() =>
    getSavedSignaturesFromStorage(activeSignatureOwner)
  );
  const [newSigName, setNewSigName] = useState('');
  const [newSigDraft, setNewSigDraft] = useState('');

  useEffect(() => {
    setActivePage(initialPage);
  }, [initialPage]);

  useEffect(() => {
    const syncSigs = () =>
      setSavedSignatures(getSavedSignaturesFromStorage(activeSignatureOwner));
    syncSigs();
    window.addEventListener(SIGNATURES_UPDATED_EVENT, syncSigs);
    return () => window.removeEventListener(SIGNATURES_UPDATED_EVENT, syncSigs);
  }, [activeSignatureOwner]);

  const [profileRoleDraft, setProfileRoleDraft] = useState<string>(
    activeProfile?.role || '112 Personeli'
  );
  const [profileColorDraft, setProfileColorDraft] = useState<ProfileAvatarColor>(
    activeProfile?.avatarColor || 'emerald'
  );

  useEffect(() => {
    setProfileRoleDraft(activeProfile?.role || '112 Personeli');
    setProfileColorDraft(activeProfile?.avatarColor || 'emerald');
  }, [activeProfile?.id, activeProfile?.role, activeProfile?.avatarColor]);
  const [statusFeedback, setStatusFeedback] = useState<string | null>(null);
  const [showResetConfirm, setShowResetConfirm] = useState(false);
  const [showAdvancedResetZone, setShowAdvancedResetZone] = useState(false);
  const [resetConfirmChecked, setResetConfirmChecked] = useState(false);
  const [isResyncingServer, setIsResyncingServer] = useState(false);
  const [locatingSun, setLocatingSun] = useState(false);
  const [notifPermission, setNotifPermission] = useState<string>(() => {
    if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
    return Notification.permission;
  });
  const [phoneAlarmSyncState, setPhoneAlarmSyncState] = useState<PhoneAlarmSyncState>(() =>
    getPhoneAlarmSyncState()
  );

  useEffect(() => {
    const syncAlarmUi = () => setPhoneAlarmSyncState(getPhoneAlarmSyncState());
    window.addEventListener(PHONE_ALARM_SYNC_EVENT, syncAlarmUi);
    return () => window.removeEventListener(PHONE_ALARM_SYNC_EVENT, syncAlarmUi);
  }, []);
  const sunTimes = calculateSunTimes(new Date(), settings.autoThemeLat, settings.autoThemeLng);

  // Reference Setup State
  const primaryRef = refHistory[0] || {
    validFrom: '1970-01-01',
    myGroupIdx: 0,
    refDate: defaultDate || toISODate(new Date()),
    refType: 'GUNDUZ' as const,
  };
  const [refGroupIdx, setRefGroupIdx] = useState<number>(
    primaryRef.myGroupIdx >= 0 ? primaryRef.myGroupIdx : 0
  );
  const [refDateVal, setRefDateVal] = useState<string>(
    primaryRef.refDate || defaultDate || toISODate(new Date())
  );
  const [refShiftType, setRefShiftType] = useState<'GUNDUZ' | 'AKSAM'>(
    primaryRef.refType || 'GUNDUZ'
  );

  useEffect(() => {
    const r = refHistory[0];
    if (r) {
      setRefGroupIdx(r.myGroupIdx >= 0 ? r.myGroupIdx : 0);
      setRefDateVal(r.refDate || defaultDate || toISODate(new Date()));
      setRefShiftType(r.refType || 'GUNDUZ');
    }
  }, [activeProfileId, refHistory, defaultDate]);

  // Shift Hours & Rest State
  const [restHoursInput, setRestHoursInput] = useState(String(settings.restHours));
  const [refSetupMode, setRefSetupMode] = useState<'manual' | 'ai'>('manual');
  const [showAdvancedHours, setShowAdvancedHours] = useState<boolean>(false);

  // Groups & Personnel State
  const [expandedGroupIdx, setExpandedGroupIdx] = useState<number | null>(
    primaryRef.myGroupIdx >= 0 ? primaryRef.myGroupIdx : 0
  );
  const [listeningGroupIdx, setListeningGroupIdx] = useState<number | null>(null);
  const [voiceModeLabel, setVoiceModeLabel] = useState<'none' | 'native' | 'web-speech' | 'recorder'>('none');
  const [isTranscribingVoice, setIsTranscribingVoice] = useState<boolean>(false);
  const [interimSpeech, setInterimSpeech] = useState<string>('');
  const [voiceErrorMsg, setVoiceErrorMsg] = useState<string | null>(null);
  const [quickDictationText, setQuickDictationText] = useState<string>('');
  const recognitionRef = useRef<any>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recordAutoStopTimerRef = useRef<number | null>(null);
  const activeVoiceModeRef = useRef<'none' | 'native' | 'web-speech' | 'recorder'>('none');
  const nativePartialListenerRef = useRef<any>(null);
  const nativeListeningListenerRef = useRef<any>(null);
  const nativeStopResolverRef = useRef<(() => void) | null>(null);
  const shouldKeepListeningRef = useRef<number | null>(null);
  const uncommittedInterimRef = useRef<string>('');
  const pauseCommitTimerRef = useRef<number | null>(null);
  const dictationTimerRef = useRef<number | null>(null);
  const quickInputRef = useRef<HTMLInputElement | null>(null);
  const settingsRef = useRef<AppSettings>(settings);
  const onUpdateSettingsRef = useRef(onUpdateSettings);

  useEffect(() => {
    settingsRef.current = settings;
    onUpdateSettingsRef.current = onUpdateSettings;
  }, [settings, onUpdateSettings]);

  const clearVoiceTimers = () => {
    if (pauseCommitTimerRef.current !== null) {
      window.clearTimeout(pauseCommitTimerRef.current);
      pauseCommitTimerRef.current = null;
    }
    if (dictationTimerRef.current !== null) {
      window.clearTimeout(dictationTimerRef.current);
      dictationTimerRef.current = null;
    }
    if (recordAutoStopTimerRef.current !== null) {
      window.clearTimeout(recordAutoStopTimerRef.current);
      recordAutoStopTimerRef.current = null;
    }
  };

  const cleanupMediaStream = () => {
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {
          // ignore
        }
      });
      mediaStreamRef.current = null;
    }
  };

  const cleanupNativeSpeech = async () => {
    if (nativeStopResolverRef.current) {
      const resolveWait = nativeStopResolverRef.current;
      nativeStopResolverRef.current = null;
      resolveWait();
    }
    if (nativePartialListenerRef.current) {
      try {
        await nativePartialListenerRef.current.remove?.();
      } catch {
        // ignore
      }
      nativePartialListenerRef.current = null;
    }
    if (nativeListeningListenerRef.current) {
      try {
        await nativeListeningListenerRef.current.remove?.();
      } catch {
        // ignore
      }
      nativeListeningListenerRef.current = null;
    }
    const nativePlugin = await ensureNativeSpeechRecognitionPlugin();
    if (nativePlugin && activeVoiceModeRef.current === 'native') {
      try {
        // Android SpeechRecognition.stop() does not resolve the Capacitor call promise; guard with timeout.
        await Promise.race([
          Promise.resolve(nativePlugin.stop?.()),
          new Promise<void>((resolve) => window.setTimeout(resolve, 400)),
        ]);
      } catch {
        // ignore
      }
    }
  };

  const abortAllVoiceSessions = () => {
    shouldKeepListeningRef.current = null;
    clearVoiceTimers();
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
    }
    if (mediaRecorderRef.current) {
      try {
        mediaRecorderRef.current.onstop = null;
        if (mediaRecorderRef.current.state !== 'inactive') {
          mediaRecorderRef.current.stop();
        }
      } catch {
        // ignore
      }
      mediaRecorderRef.current = null;
    }
    audioChunksRef.current = [];
    uncommittedInterimRef.current = '';
    cleanupMediaStream();
    void cleanupNativeSpeech();
    activeVoiceModeRef.current = 'none';
    setVoiceModeLabel('none');
    setListeningGroupIdx(null);
    setInterimSpeech('');
  };

  useEffect(() => {
    if (activePage !== 'groups') {
      abortAllVoiceSessions();
    }
  }, [activePage]);

  useEffect(() => {
    return () => {
      abortAllVoiceSessions();
    };
  }, []);

  // Notes & Exceptions State
  const [notesTab, setNotesTab] = useState<'list' | 'add' | 'chain'>('list');
  const [noteDate, setNoteDate] = useState(defaultDate);
  const [noteEndDate, setNoteEndDate] = useState('');
  const [noteType, setNoteType] = useState('İzin / Rapor');
  const [leaveSubType, setLeaveSubType] = useState<LeaveSubType>('Yıllık İzin');
  const [noteDesc, setNoteDesc] = useState('');
  const { submitLeave, personnelPreview } = useLeaveSubmission();
  const [approvalSelected, setSendForAdminApproval] = useState<boolean>(() =>
    Boolean(activeUnit)
  );
  const sendForAdminApproval = personnelPreview || approvalSelected;
  const [submittingNoteApproval, setSubmittingNoteApproval] = useState<boolean>(false);
  const [isNewRef, setIsNewRef] = useState(false);
  const [newRefGroup, setNewRefGroup] = useState(
    primaryRef.myGroupIdx >= 0 ? primaryRef.myGroupIdx : 0
  );
  const [newRefShiftType, setNewRefShiftType] = useState<'GUNDUZ' | 'AKSAM'>('GUNDUZ');
  const [swapTargetDate, setSwapTargetDate] = useState(defaultDate);
  const [swapShiftType, setSwapShiftType] = useState<'GUNDUZ' | 'AKSAM'>('GUNDUZ');
  const [swapWithPerson, setSwapWithPerson] = useState('');
  const [swapGroupFilter, setSwapGroupFilter] = useState<number | 'ALL'>('ALL');
  const [swapMyPerson, setSwapMyPerson] = useState(() => {
    if (settings.activeWorkerName?.trim()) {
      return formatTitleCaseTR(settings.activeWorkerName);
    }
    const cleanProf =
      activeProfile?.name && activeProfile.name.trim() !== 'Ana Profilim'
        ? formatTitleCaseTR(activeProfile.name)
        : '';
    if (cleanProf) return cleanProf;
    const myIdx = primaryRef.myGroupIdx >= 0 ? primaryRef.myGroupIdx : 0;
    const firstMem = (settings.groupMembers[myIdx] || '')
      .split(/[,;\n]+/)
      .map((s) => formatTitleCaseTR(s))
      .filter(Boolean)[0];
    return firstMem || '';
  });

  // Diagnostics State
  const [testResults, setTestResults] = useState<string[]>(() => runBuiltInTests());

  // Backup State
  const [importJsonText, setImportJsonText] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const showTemporaryFeedback = (msg: string) => {
    setStatusFeedback(msg);
    window.setTimeout(() => {
      setStatusFeedback((prev) => (prev === msg ? null : prev));
    }, 2200);
  };

  const toTurkishTitleCase = (word: string): string => {
    if (!word) return '';
    return (
      word.charAt(0).toLocaleUpperCase('tr-TR') +
      word.slice(1).toLocaleLowerCase('tr-TR')
    );
  };

  const parseSpokenNamesToPeople = (transcript: string): string[] => {
    const cleaned = transcript
      .replace(/[.!?]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (!cleaned) return [];

    // Improved splitting: split by words related to separating names, but keep names intact
    const rawSegments = cleaned
      .split(/\s*(?:,|;|\bvirgül\b|\bnoktalı virgül\b|\bve\b|\bile\b)\s*/gi)
      .map((s) => s.trim())
      .filter(Boolean);

    const people: string[] = [];

    for (const seg of rawSegments) {
      const words = seg
        .split(/\s+/)
        .map((w) => toTurkishTitleCase(w.trim()))
        .filter(Boolean);

      if (words.length === 0) continue;

      // Group words into 2-3 word segments for names
      if (words.length <= 3) {
        people.push(words.join(' '));
      } else {
        let idx = 0;
        while (idx < words.length) {
          if (words.length - idx === 3) {
            people.push(words.slice(idx, idx + 3).join(' '));
            idx += 3;
          } else if (words.length - idx >= 2) {
            people.push(words.slice(idx, idx + 2).join(' '));
            idx += 2;
          } else {
            people.push(words[idx]);
            idx += 1;
          }
        }
      }
    }

    // Ensure they are separated by commas when finally joined
    return people.map(p => p.trim());
  };

  const appendPeopleToGroup = (groupIdx: number, newPeople: string[]) => {
    if (newPeople.length === 0) return;
    const currentSettings = settingsRef.current;
    const updatedMembers = [...currentSettings.groupMembers];
    while (updatedMembers.length <= groupIdx) {
      updatedMembers.push('');
    }

    const existingList = (updatedMembers[groupIdx] || '')
      .split(',')
      .map((p) => p.trim())
      .filter(Boolean);

    const combined = [...existingList, ...newPeople];
    updatedMembers[groupIdx] = combined.join(', ');

    onUpdateSettingsRef.current({
      ...currentSettings,
      groupMembers: updatedMembers,
    });
  };

  const flushUncommittedInterim = (groupIdx: number) => {
    const pending = uncommittedInterimRef.current.trim();
    if (!pending) return;
    uncommittedInterimRef.current = '';
    setInterimSpeech('');
    const parsed = parseSpokenNamesToPeople(pending);
    if (parsed.length > 0) {
      appendPeopleToGroup(groupIdx, parsed);
      showTemporaryFeedback(`+ ${parsed.join(', ')}`);
    }
  };

  const transcribeRecordedAudio = async (groupIdx: number, audioBlob: Blob) => {
    if (!audioBlob || audioBlob.size < 400) {
      setVoiceErrorMsg('Ses kaydı çok kısa. İsimleri söyleyip Durdur butonuna basın.');
      return;
    }

    setIsTranscribingVoice(true);
    setVoiceErrorMsg(null);
    try {
      const transcript = await transcribeVoiceAudioBlob(audioBlob);
      const parsed = parseSpokenNamesToPeople(transcript);
      if (parsed.length > 0) {
        appendPeopleToGroup(groupIdx, parsed);
        showTemporaryFeedback(`+ ${parsed.join(', ')}`);
      } else {
        setVoiceErrorMsg('Konuşmada isim algılanamadı. Mikrofona yakın konuşup tekrar deneyin.');
      }
    } catch (err: unknown) {
      setVoiceErrorMsg(formatFriendlyApiError(err));
    } finally {
      setIsTranscribingVoice(false);
    }
  };

  const startAudioRecorderFallback = async (groupIdx: number): Promise<boolean> => {
    if (typeof MediaRecorder === 'undefined') {
      return false;
    }

    try {
      const stream = await acquireMicrophoneStream();
      mediaStreamRef.current = stream;

      const chosenType = pickBestAudioRecordingMimeType();

      const recorder = chosenType
        ? new MediaRecorder(stream, { mimeType: chosenType })
        : new MediaRecorder(stream);

      audioChunksRef.current = [];
      recorder.ondataavailable = (ev: BlobEvent) => {
        if (ev.data && ev.data.size > 0) {
          audioChunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = () => {
        const chunks = [...audioChunksRef.current];
        audioChunksRef.current = [];
        const finalType = recorder.mimeType || chosenType || 'audio/webm';
        cleanupMediaStream();
        mediaRecorderRef.current = null;
        activeVoiceModeRef.current = 'none';
        setVoiceModeLabel('none');
        setListeningGroupIdx(null);
        setInterimSpeech('');
        if (chunks.length > 0) {
          const audioBlob = new Blob(chunks, { type: finalType });
          void transcribeRecordedAudio(groupIdx, audioBlob);
        } else {
          setVoiceErrorMsg('Ses kaydı alınamadı. Mikrofon iznini kontrol edip tekrar deneyin.');
        }
      };

      mediaRecorderRef.current = recorder;
      activeVoiceModeRef.current = 'recorder';
      setVoiceModeLabel('recorder');
      shouldKeepListeningRef.current = groupIdx;
      setListeningGroupIdx(groupIdx);
      setInterimSpeech('');
      setVoiceErrorMsg(null);
      try {
        recorder.start(250);
      } catch {
        recorder.start();
      }
      showTemporaryFeedback('Ses kaydediliyor...');

      // Auto-stop after 20 seconds so recording never hangs
      recordAutoStopTimerRef.current = window.setTimeout(() => {
        if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
          try {
            mediaRecorderRef.current.stop();
          } catch {
            // ignore
          }
        }
      }, 20000);

      return true;
    } catch (err: unknown) {
      cleanupMediaStream();
      const errName = err instanceof Error ? err.name : '';
      if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError') {
        setVoiceErrorMsg(
          isCapacitorNative()
            ? 'Mikrofon izni verilmedi. Telefon Ayarları > Uygulamalar > Vardiya 112 > İzinler bölümünden Mikrofon iznini açın.'
            : 'Mikrofon izni verilmedi. Tarayıcı adres çubuğundan mikrofon iznini açın.'
        );
      } else {
        setVoiceErrorMsg('Mikrofon başlatılamadı. Cihaz mikrofon iznini kontrol edin.');
      }
      return false;
    }
  };

  const startNativeCapacitorSpeech = async (groupIdx: number): Promise<boolean> => {
    const nativePlugin = await ensureNativeSpeechRecognitionPlugin();
    if (!nativePlugin || typeof nativePlugin.start !== 'function') {
      return false;
    }

    try {
      if (typeof nativePlugin.available === 'function') {
        const avail = await nativePlugin.available();
        if (avail && avail.available === false) return false;
      }

      if (typeof nativePlugin.requestPermissions === 'function') {
        const perm = await nativePlugin.requestPermissions();
        if (perm && perm.speechRecognition === 'denied') {
          setVoiceErrorMsg(
            'Mikrofon izni reddedildi. Uygulama ayarlarından Mikrofon iznini açın.'
          );
          return true;
        }
      }

      activeVoiceModeRef.current = 'native';
      setVoiceModeLabel('native');
      shouldKeepListeningRef.current = groupIdx;
      setListeningGroupIdx(groupIdx);
      setInterimSpeech('');
      setVoiceErrorMsg(null);
      showTemporaryFeedback('Dinleniyor...');

      if (typeof nativePlugin.addListener === 'function') {
        nativePartialListenerRef.current = await nativePlugin.addListener(
          'partialResults',
          (data: { matches?: string[] }) => {
            const first = data?.matches?.[0] || '';
            if (first) {
              uncommittedInterimRef.current = first;
              setInterimSpeech(first);
            }
          }
        );
      }

      // With partialResults: true, nativePlugin.start() resolves immediately once listening starts
      // on both Android and iOS; wait for listeningState:'stopped' or manual stop before committing.
      const sessionEndedPromise = new Promise<void>((resolve) => {
        let settled = false;
        const finish = () => {
          if (settled) return;
          settled = true;
          window.clearTimeout(maxWaitTimer);
          nativeStopResolverRef.current = null;
          resolve();
        };
        const maxWaitTimer = window.setTimeout(finish, 25_000);
        nativeStopResolverRef.current = finish;

        if (typeof nativePlugin.addListener === 'function') {
          void nativePlugin
            .addListener('listeningState', (data: { status?: string }) => {
              if (data?.status === 'stopped') {
                // Allow trailing onResults partialResults event on Android to arrive cleanly
                window.setTimeout(finish, 450);
              }
            })
            .then((handle: any) => {
              if (settled) {
                void handle?.remove?.();
              } else {
                nativeListeningListenerRef.current = handle;
              }
            })
            .catch(() => {});
        }
      });

      const result = await nativePlugin.start({
        language: 'tr-TR',
        maxResults: 1,
        prompt: 'Personel isimlerini söyleyin',
        partialResults: true,
        popup: false,
      });

      const directMatch = (result?.matches?.[0] || '').trim();
      if (!directMatch) {
        await sessionEndedPromise;
      }

      const spokenText = (directMatch || uncommittedInterimRef.current || '').trim();
      await cleanupNativeSpeech();
      activeVoiceModeRef.current = 'none';
      setVoiceModeLabel('none');
      shouldKeepListeningRef.current = null;
      setListeningGroupIdx(null);
      uncommittedInterimRef.current = '';
      setInterimSpeech('');

      if (spokenText) {
        const parsed = parseSpokenNamesToPeople(spokenText);
        if (parsed.length > 0) {
          appendPeopleToGroup(groupIdx, parsed);
          showTemporaryFeedback(`+ ${parsed.join(', ')}`);
        }
      }
      return true;
    } catch {
      await cleanupNativeSpeech();
      activeVoiceModeRef.current = 'none';
      setVoiceModeLabel('none');
      shouldKeepListeningRef.current = null;
      setListeningGroupIdx(null);
      uncommittedInterimRef.current = '';
      setInterimSpeech('');
      return false;
    }
  };

  const startRecognitionInstance = (groupIdx: number) => {
    const SpeechRecognitionAPI = getWebSpeechRecognitionCtor();

    if (!SpeechRecognitionAPI) {
      // Automatically switch to MediaRecorder + AI transcription (works in Capacitor Android/iOS WebView)
      void startAudioRecorderFallback(groupIdx);
      return;
    }

    try {
      const recognition = new SpeechRecognitionAPI();
      recognition.lang = 'tr-TR';
      recognition.continuous = false;
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;

      recognition.onstart = () => {
        activeVoiceModeRef.current = 'web-speech';
        setVoiceModeLabel('web-speech');
        setListeningGroupIdx(groupIdx);
        setVoiceErrorMsg(null);
      };

      recognition.onresult = (event: any) => {
        let interimTranscript = '';
        const newlyFinalizedPeople: string[] = [];

        for (let i = event.resultIndex; i < event.results.length; i++) {
          const result = event.results[i];
          const text = result[0]?.transcript || '';
          if (result.isFinal) {
            const parsed = parseSpokenNamesToPeople(text);
            newlyFinalizedPeople.push(...parsed);
          } else {
            interimTranscript += text;
          }
        }

        if (newlyFinalizedPeople.length > 0) {
          if (pauseCommitTimerRef.current !== null) {
            window.clearTimeout(pauseCommitTimerRef.current);
            pauseCommitTimerRef.current = null;
          }
          uncommittedInterimRef.current = '';
          setInterimSpeech('');
          appendPeopleToGroup(groupIdx, newlyFinalizedPeople);
          showTemporaryFeedback(`+ ${newlyFinalizedPeople.join(', ')}`);
        } else {
          const cleanInterim = interimTranscript.trim();
          uncommittedInterimRef.current = cleanInterim;
          setInterimSpeech(cleanInterim);

          if (pauseCommitTimerRef.current !== null) {
            window.clearTimeout(pauseCommitTimerRef.current);
          }
          if (cleanInterim) {
            pauseCommitTimerRef.current = window.setTimeout(() => {
              flushUncommittedInterim(groupIdx);
              if (recognitionRef.current && shouldKeepListeningRef.current === groupIdx) {
                try {
                  recognitionRef.current.stop();
                } catch {
                  // ignore
                }
              }
            }, 1300);
          }
        }
      };

      recognition.onerror = (event: any) => {
        const err = event?.error;
        if (err === 'not-allowed' || err === 'service-not-allowed') {
          shouldKeepListeningRef.current = null;
          activeVoiceModeRef.current = 'none';
          setVoiceModeLabel('none');
          setListeningGroupIdx(null);
          setInterimSpeech('');
          setVoiceErrorMsg(
            isCapacitorNative()
              ? 'Mikrofon izni engellendi. Uygulama izinlerinden Mikrofonu açın.'
              : 'Mikrofon izni engellendi. Aşağıdaki hızlı ekleme kutusunu kullanabilirsiniz.'
          );
          window.setTimeout(() => quickInputRef.current?.focus(), 80);
        } else if (err === 'audio-capture') {
          shouldKeepListeningRef.current = null;
          activeVoiceModeRef.current = 'none';
          setVoiceModeLabel('none');
          setListeningGroupIdx(null);
          setInterimSpeech('');
          setVoiceErrorMsg('Mikrofon cihazı bulunamadı.');
        } else if (err === 'network' || err === 'language-not-supported') {
          // Fall back to universal MediaRecorder if Web Speech engine fails
          shouldKeepListeningRef.current = null;
          activeVoiceModeRef.current = 'none';
          setVoiceModeLabel('none');
          setListeningGroupIdx(null);
          void startAudioRecorderFallback(groupIdx);
        }
      };

      recognition.onend = () => {
        flushUncommittedInterim(groupIdx);
        if (shouldKeepListeningRef.current === groupIdx) {
          window.setTimeout(() => {
            if (shouldKeepListeningRef.current === groupIdx) {
              startRecognitionInstance(groupIdx);
            }
          }, 120);
        } else {
          activeVoiceModeRef.current = 'none';
          setVoiceModeLabel('none');
          setListeningGroupIdx((prev) => (prev === groupIdx ? null : prev));
          setInterimSpeech('');
        }
      };

      recognitionRef.current = recognition;
      recognition.start();
    } catch {
      // Fallback to MediaRecorder + AI transcription
      void startAudioRecorderFallback(groupIdx);
    }
  };

  const handleToggleVoiceInput = async (groupIdx: number) => {
    setVoiceErrorMsg(null);
    if (isTranscribingVoice) return;

    // STOP currently active session
    if (listeningGroupIdx === groupIdx || shouldKeepListeningRef.current === groupIdx) {
      shouldKeepListeningRef.current = null;
      clearVoiceTimers();

      if (activeVoiceModeRef.current === 'recorder' && mediaRecorderRef.current) {
        if (mediaRecorderRef.current.state === 'recording') {
          try {
            mediaRecorderRef.current.stop();
          } catch {
            abortAllVoiceSessions();
          }
          return;
        }
      }

      if (activeVoiceModeRef.current === 'native') {
        flushUncommittedInterim(groupIdx);
        await cleanupNativeSpeech();
        activeVoiceModeRef.current = 'none';
        setVoiceModeLabel('none');
        setListeningGroupIdx(null);
        setInterimSpeech('');
        showTemporaryFeedback('Sesle ekleme tamamlandı');
        return;
      }

      flushUncommittedInterim(groupIdx);
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {
          // ignore
        }
      }
      activeVoiceModeRef.current = 'none';
      setVoiceModeLabel('none');
      setListeningGroupIdx(null);
      setInterimSpeech('');
      showTemporaryFeedback('Sesle ekleme tamamlandı');
      return;
    }

    // Abort any other group's active voice session
    abortAllVoiceSessions();

    // Layer 1: Native Capacitor SpeechRecognition plugin (dynamically registered in Capacitor 8 builds)
    const nativeSpeechPlugin = await ensureNativeSpeechRecognitionPlugin();
    if (nativeSpeechPlugin) {
      const handledNative = await startNativeCapacitorSpeech(groupIdx);
      if (handledNative) return;
    }

    // Layer 2: Browser Web Speech API (Chrome/Safari/Edge)
    const SpeechRecognitionAPI = getWebSpeechRecognitionCtor();

    if (SpeechRecognitionAPI) {
      try {
        await ensureMicrophoneAccess();
      } catch (err: unknown) {
        setVoiceErrorMsg(
          err instanceof Error
            ? err.message
            : 'Mikrofon izni verilmedi. Aşağıdaki kutuda klavye mikrofonunu kullanabilirsiniz.'
        );
        window.setTimeout(() => quickInputRef.current?.focus(), 80);
        return;
      }

      shouldKeepListeningRef.current = groupIdx;
      setListeningGroupIdx(groupIdx);
      setInterimSpeech('');
      showTemporaryFeedback('Dinleniyor...');
      startRecognitionInstance(groupIdx);
      return;
    }

    // Layer 3: Universal MediaRecorder + Cloud AI Transcription (works inside Capacitor Android WebView!)
    const startedRecorder = await startAudioRecorderFallback(groupIdx);
    if (!startedRecorder) {
      setVoiceErrorMsg(
        'Mikrofon başlatılamadı. Uygulama mikrofon iznini kontrol edin veya aşağıdaki kutuyu kullanın.'
      );
      window.setTimeout(() => quickInputRef.current?.focus(), 80);
    }
  };

  const handleCommitQuickDictation = (groupIdx: number, rawValue?: string) => {
    if (dictationTimerRef.current !== null) {
      window.clearTimeout(dictationTimerRef.current);
      dictationTimerRef.current = null;
    }
    const textToParse = (rawValue !== undefined ? rawValue : quickDictationText).trim();
    if (!textToParse) return;
    const parsed = parseSpokenNamesToPeople(textToParse);
    if (parsed.length > 0) {
      appendPeopleToGroup(groupIdx, parsed);
      showTemporaryFeedback(`+ ${parsed.join(', ')}`);
    }
    setQuickDictationText('');
  };

  const handleUpdateGroupCount = (newCount: number) => {
    const clamped = Math.max(2, Math.min(10, newCount));
    const names = [...settings.groupNames];
    while (names.length < clamped) names.push(`${names.length + 1}. Grup`);
    const mems = [...settings.groupMembers];
    while (mems.length < clamped) mems.push('');
    onUpdateSettings({
      ...settings,
      numGroups: clamped,
      groupNames: names.slice(0, clamped),
      groupMembers: mems.slice(0, clamped),
    });
    if (refGroupIdx >= clamped) {
      setRefGroupIdx(clamped - 1);
    }
    showTemporaryFeedback(`${clamped} grup`);
  };

  const handleSavePrimaryRef = () => {
    const updatedRefs = [...refHistory];
    const effShiftType: 'GUNDUZ' | 'AKSAM' =
      isSecurityNwhMode(settings) && refDateVal && !isWeekendOrOfficialHoliday(refDateVal)
        ? 'AKSAM'
        : refShiftType;
    const newPrimary: RefRecord = {
      validFrom: '1970-01-01',
      myGroupIdx: refGroupIdx,
      refDate: refDateVal,
      refType: effShiftType,
    };
    if (updatedRefs.length > 0) {
      updatedRefs[0] = newPrimary;
    } else {
      updatedRefs.push(newPrimary);
    }
    onSaveNotes(notes, updatedRefs);
    showTemporaryFeedback('Referans kaydedildi');
    setActivePage('main');
  };

  const handleSaveNote = async () => {
    const cleanWith = formatTitleCaseTR(swapWithPerson);
    const cleanMy = formatTitleCaseTR(swapMyPerson);
    const partnerPart = cleanWith ? ` (${cleanWith} ile)` : '';

    const isLeave = isLeaveSelectionType(noteType);
    const canonicalType = isLeave ? 'İzin / Rapor' : noteType;
    const effectiveLeaveSub: LeaveSubType =
      noteType === 'Yıllık İzin' ||
      noteType === 'İdari İzin' ||
      noteType === 'Mazeret İzni' ||
      noteType === 'Ücretsiz İzin' ||
      noteType === 'Raporlu'
        ? noteType
        : leaveSubType;

    const rawDesc = noteDesc.trim();
    const resolvedLeaveDesc = isLeave
      ? !rawDesc
        ? effectiveLeaveSub
        : rawDesc.toLocaleLowerCase('tr-TR').includes(effectiveLeaveSub.toLocaleLowerCase('tr-TR'))
        ? rawDesc
        : `${effectiveLeaveSub} · ${rawDesc}`
      : rawDesc;

    const finalDesc =
      canonicalType === 'Nöbet Değişimi' && !rawDesc
        ? `${trDateFormatter(noteDate)} nöbeti → ${trDateFormatter(swapTargetDate)} (${
            swapShiftType === 'GUNDUZ' ? 'Gündüz' : 'Gece'
          })${partnerPart} ile değiştirildi.`
        : resolvedLeaveDesc ||
          (isLeave
            ? effectiveLeaveSub
            : canonicalType === 'İcap Nöbeti'
            ? `İcap Nöbeti (${swapShiftType === 'AKSAM' ? 'Gece' : 'Gündüz'})`
            : canonicalType === 'Ek Nöbet'
            ? `Ek Nöbet (${swapShiftType === 'AKSAM' ? 'Gece' : 'Gündüz'})`
            : canonicalType === '24 Saat Nöbet'
            ? '24 Saat Nöbet (Tam Gün)'
            : canonicalType);

    const resolvedOwner =
      cleanMy ||
      (settings.activeWorkerName || '').trim() ||
      (activeProfile?.name && activeProfile.name !== 'Ana Profilim'
        ? activeProfile.name.trim()
        : '');

    const curGroupIdx =
      refHistory.length > 0 ? refHistory[refHistory.length - 1].myGroupIdx : 0;

    const isMultiDay = isMultiDayNoteType(noteType);
    const effectiveEnd =
      isMultiDay && noteEndDate.trim() && noteEndDate.trim() >= noteDate
        ? noteEndDate.trim()
        : noteDate;
    const totalDays = Math.min(60, countInclusiveDays(noteDate, effectiveEnd));

    if (isLeave && isSecurityNwhMode(settings) && resolvedOwner) {
      const requestedDates = expandDateRangeISO(noteDate, effectiveEnd);
      const conflict = findSecurityConcurrentLeaveConflict(
        requestedDates,
        resolvedOwner,
        notes,
        settings
      );
      if (conflict) {
        onTriggerToast?.(
          'Eşzamanlı İzin Engeli (Güvenlik)',
          `Bir kişi izinliyken ikinci bir kişi izin alamaz. ${conflict.conflictPerson} (${conflict.conflictDates
            .slice(0, 3)
            .map(trDateFormatter)
            .join(', ')}${conflict.conflictDates.length > 3 ? ' ...' : ''}) zaten izinli.`
        );
        showTemporaryFeedback('Çakışan izin tespit edildi');
        return;
      }
    }

    const cloudRecordType = (
      canonicalType === 'Nöbet Değişimi' ||
      canonicalType === 'İzin / Rapor' ||
      canonicalType === 'İcap Nöbeti' ||
      canonicalType === 'Nöbet Boşa Çıkarma' ||
      canonicalType === 'Ek Nöbet' ||
      canonicalType === '24 Saat Nöbet' ||
      canonicalType === 'Görevlendirme' ||
      canonicalType === 'Not' ||
      canonicalType === 'Diğer'
        ? canonicalType
        : 'Not'
    ) as
      | 'Nöbet Değişimi'
      | 'İzin / Rapor'
      | 'İcap Nöbeti'
      | 'Nöbet Boşa Çıkarma'
      | 'Ek Nöbet'
      | '24 Saat Nöbet'
      | 'Görevlendirme'
      | 'Not'
      | 'Diğer';

    const activeAttachment =
      isLeave && effectiveLeaveSub === 'Raporlu' ? reportPhoto : null;

    if (isAdminMode && activeUnit && !isNewRef) {
      setSubmittingNoteApproval(true);
      try {
        const addedDays = await addUnitRosterNoteRangeToCloud({
          unitId: activeUnit.id,
          startDate: noteDate,
          endDate: isMultiDay && effectiveEnd > noteDate ? effectiveEnd : undefined,
          type: cloudRecordType,
          personName: resolvedOwner || 'Personel',
          groupIdx: curGroupIdx,
          swapWithPerson: canonicalType === 'Nöbet Değişimi' ? cleanWith : '',
          swapTargetDate: canonicalType === 'Nöbet Değişimi' ? swapTargetDate : '',
          swapShiftType,
          desc: finalDesc,
          attachmentName: activeAttachment?.attachmentName,
          attachmentType: activeAttachment?.attachmentType,
          attachmentDataUrl: activeAttachment?.attachmentDataUrl,
        });
        onTriggerToast?.(
          'Kurum Sunucusuna Kaydedildi',
          addedDays > 1
            ? `${resolvedOwner || 'Personel'} için ${trDateFormatter(noteDate)} – ${trDateFormatter(
                effectiveEnd
              )} (${addedDays} Gün) ${canonicalType} kaydı işlendi.`
            : `${resolvedOwner || 'Personel'} için ${canonicalType} kaydı resmi kurum sunucusuna işlendi.`
        );
        setNoteDesc('');
        setNoteEndDate('');
        setSwapWithPerson('');
        setReportPhoto(null);
        setNotesTab('list');
        showTemporaryFeedback('Sunucuya kaydedildi');
        return;
      } catch {
        // Fallback to local save below if offline
      } finally {
        setSubmittingNoteApproval(false);
      }
    }

    if (!isAdminMode && activeUnit && sendForAdminApproval) {
      setSubmittingNoteApproval(true);
      try {
        const applicantPersonName = resolvedOwner || settings.activeWorkerName || 'Personel';
        const resolvedApplicantGroups = findPersonGroupIndicesInRoster(
          applicantPersonName,
          activeUnit,
          settings.groupMembers,
          settings.groupNames
        );
        const resolvedApplicantGroupIdx =
          resolvedApplicantGroups.length > 0 ? resolvedApplicantGroups[0] : curGroupIdx;
        if (!await submitLeave({
          unitId: activeUnit.id,
          startDate: noteDate,
          endDate: effectiveEnd,
          type: cloudRecordType,
          personName: applicantPersonName,
          groupIdx: resolvedApplicantGroupIdx,
          swapWithPerson: canonicalType === 'Nöbet Değişimi' ? cleanWith : '',
          swapTargetDate: canonicalType === 'Nöbet Değişimi' ? swapTargetDate : '',
          swapShiftType,
          desc: finalDesc,
          applicantSignatureDataUrl: personnelPreview ? undefined : getSavedSignatureFromStorage(applicantPersonName) || undefined,
          attachmentName: activeAttachment?.attachmentName,
          attachmentType: activeAttachment?.attachmentType,
          attachmentDataUrl: activeAttachment?.attachmentDataUrl,
        })) return;
        onTriggerToast?.(
          'Onay Süreci Başlatıldı',
          totalDays > 1
            ? `${applicantPersonName} için ${trDateFormatter(noteDate)} – ${trDateFormatter(
                effectiveEnd
              )} (${totalDays} Gün) ${canonicalType} talebi Grup Sorumlusu (GS) onayına iletildi.`
            : `${applicantPersonName} için ${canonicalType} talebi Grup Sorumlusu (GS) onayına iletildi.`
        );
        setNoteDesc('');
        setNoteEndDate('');
        setSwapWithPerson('');
        setReportPhoto(null);
        setNotesTab('list');
        showTemporaryFeedback('Onaya gönderildi');
        return;
      } catch (err) {
        const isOffline = typeof navigator !== 'undefined' && navigator.onLine === false;
        if (isLeave || personnelPreview || !isOffline) {
          const reason =
            err instanceof Error && err.message.trim()
              ? err.message.trim()
              : 'Talep kurum sunucusuna iletilemedi.';
          onTriggerToast?.(
            'Onay Talebi Gönderilemedi',
            `${reason} İstek GS/yönetici ekranına düşmedi. Lütfen kontrol edip tekrar deneyin.`
          );
          showTemporaryFeedback('Onaya gönderilemedi');
          return;
        }
        onTriggerToast?.(
          'Çevrimdışı Yerel Kayıt',
          'İnternet bağlantısı olmadığı için talep yalnızca yerel takvime kaydedildi; GS onayına gönderilmedi.'
        );
      } finally {
        setSubmittingNoteApproval(false);
      }
    }

    const startD = createLocalDate(noteDate);
    const baseId = Date.now();
    const newNotesBatch: NoteItem[] = [];
    for (let i = 0; i < totalDays; i++) {
      const curISO = toISODate(addDays(startD, i));
      newNotesBatch.push({
        id: baseId + i,
        date: curISO,
        type: canonicalType,
        desc: finalDesc,
        isNewRef: i === 0 ? isNewRef : false,
        unitId: activeUnit?.id,
        swapTargetDate: canonicalType === 'Nöbet Değişimi' ? swapTargetDate : '',
        swapShiftType:
          canonicalType === 'Nöbet Değişimi' ||
          canonicalType === 'İcap Nöbeti' ||
          canonicalType === 'Ek Nöbet'
            ? swapShiftType
            : 'GUNDUZ',
        swapWithPerson: canonicalType === 'Nöbet Değişimi' ? cleanWith : undefined,
        swapMyPerson: resolvedOwner || settings.activeWorkerName || undefined,
        targetGroupIdx: curGroupIdx,
        attachmentName: i === 0 ? activeAttachment?.attachmentName : undefined,
        attachmentType: i === 0 ? activeAttachment?.attachmentType : undefined,
        attachmentDataUrl: i === 0 ? activeAttachment?.attachmentDataUrl : undefined,
      });
    }
    setReportPhoto(null);

    const updatedNotes = [...notes, ...newNotesBatch];
    const updatedRefs = [...refHistory];

    if (isNewRef) {
      const existingIdx = updatedRefs.findIndex((r) => r.validFrom === noteDate);
      const newRec: RefRecord = {
        validFrom: noteDate,
        myGroupIdx: newRefGroup,
        refDate: noteDate,
        refType: newRefShiftType,
      };
      if (existingIdx > -1) {
        updatedRefs[existingIdx] = newRec;
      } else {
        updatedRefs.push(newRec);
      }
      updatedRefs.sort((a, b) => a.validFrom.localeCompare(b.validFrom));
    }

    onSaveNotes(updatedNotes, updatedRefs);
    setNoteDesc('');
    setNoteEndDate('');
    setSwapWithPerson('');
    setIsNewRef(false);
    setNotesTab('list');
    showTemporaryFeedback(totalDays > 1 ? `${totalDays} günlük kayıt eklendi` : 'Kayıt eklendi');
  };

  const activeGroupIdx = refHistory.length > 0 ? refHistory[refHistory.length - 1].myGroupIdx : 0;
  const activeGroupName =
    refHistory.length > 0
      ? settings.groupNames[activeGroupIdx] || `${activeGroupIdx + 1}. Grup`
      : 'Tanımlanmadı';

  const buildBackupPayload = () => {
    return JSON.stringify(
      {
        version: '2.1',
        exportedAt: new Date().toISOString(),
        settings,
        refHistory,
        notes,
      },
      null,
      2
    );
  };

  const handleDownloadBackup = async () => {
    const dataStr = buildBackupPayload();
    const fileName = `vardiya112_yedek_${toISODate(new Date())}.json`;

    const res = await saveOrShareFile({
      fileName,
      mimeType: 'application/json',
      textContent: dataStr,
      mode: 'download',
      title: 'Vardiya 112 Yedek',
      text: 'Vardiya 112 JSON Yedek Dosyası',
      dialogTitle: 'Yedek Dosyasını Kaydet / Paylaş',
    });

    if (res.ok) {
      if (res.method === 'capacitor-share' || res.method === 'web-share') {
        showTemporaryFeedback('Yedek paylaşıldı');
      } else if (res.method !== 'cancelled') {
        showTemporaryFeedback('Yedek indirildi');
      }
    } else {
      showTemporaryFeedback(res.error || 'Yedek kaydedilemedi, Panoya Kopyala seçeneğini deneyin');
    }
  };

  const handleCopyBackup = async () => {
    const copied = await copyTextToClipboard(buildBackupPayload());
    showTemporaryFeedback(copied ? 'Panoya kopyalandı' : 'Kopyalanamadı');
  };

  const applyBackupPayload = (rawJson: string) => {
    try {
      const parsed = JSON.parse(rawJson);
      if (!parsed || typeof parsed !== 'object' || !parsed.settings) {
        showTemporaryFeedback('Geçersiz format');
        return;
      }
      const nextSettings: AppSettings = {
        ...settings,
        ...parsed.settings,
        groupNames: Array.isArray(parsed.settings.groupNames)
          ? parsed.settings.groupNames
          : settings.groupNames,
        groupMembers: Array.isArray(parsed.settings.groupMembers)
          ? parsed.settings.groupMembers
          : settings.groupMembers,
      };
      const nextRefs: RefRecord[] = Array.isArray(parsed.refHistory)
        ? parsed.refHistory
        : refHistory;
      const nextNotes: NoteItem[] = Array.isArray(parsed.notes) ? parsed.notes : notes;

      onUpdateSettings(nextSettings);
      onSaveNotes(nextNotes, nextRefs);
      setImportJsonText('');
      showTemporaryFeedback('Yedek yüklendi');
      setActivePage('main');
    } catch {
      showTemporaryFeedback('Yedek okunamadı');
    }
  };

  const pageTitles: Record<SettingsSubPage, string> = {
    main: 'Ayarlar',
    profiles: 'Profil Bilgilerim',
    petitions: 'Dilekçelerim',
    signatures: 'İmzalarım',
    reference: 'Nöbet Referansı ve Vardiya Saatleri',
    'shift-hours': 'Nöbet Referansı ve Vardiya Saatleri',
    groups: 'Gruplar ve Personel',
    notes: 'Becayiş ve Notlar',
    themes: 'Görünüm ve Temalar',
    backup: 'Yedekleme',
    diagnostics: 'Sistem Doğrulama',
    feedback: 'Geliştiriciye Bildir',
    about: 'Hakkında',
  };

  const handleApplyPreset = (preset: ShiftPresetOption) => {
    const clamped = preset.numGroups;
    const names = [...settings.groupNames];
    while (names.length < clamped) names.push(`${names.length + 1}. Grup`);
    const mems = [...settings.groupMembers];
    while (mems.length < clamped) mems.push('');

    setRestHoursInput(String(preset.restHours));
    const nextGroupIdx = refGroupIdx >= clamped ? clamped - 1 : refGroupIdx;
    if (refGroupIdx >= clamped) {
      setRefGroupIdx(nextGroupIdx);
    }

    onUpdateSettings({
      ...settings,
      shiftPreset: preset.id,
      is24HourSystem: preset.is24HourSystem,
      dayStart: preset.dayStart,
      dayEnd: preset.dayEnd,
      nightStart: preset.nightStart,
      nightEnd: preset.nightEnd,
      shift24Start: preset.shift24Start,
      restHours: preset.restHours,
      dayRestHours: preset.dayRestHours,
      nightRestHours: preset.nightRestHours,
      numGroups: clamped,
      shiftTransition: preset.shiftTransition,
      groupCycleMode: preset.groupCycleMode ?? settings.groupCycleMode ?? '112_CLASSIC',
      groupNames: names.slice(0, clamped),
      groupMembers: mems.slice(0, clamped),
    });
    showTemporaryFeedback(preset.shortBadge);
  };

  const groupCardClass = 'bg-transparent';
  const dividerClass = 'divide-y divide-slate-500/10';
  const rowHoverClass = isLight
    ? 'hover:bg-slate-100/60 active:bg-slate-200/50'
    : 'hover:bg-slate-800/40 active:bg-slate-800/60';
  const subSurfaceClass = isLight
    ? 'bg-slate-100 text-slate-800'
    : 'bg-slate-900/50 text-slate-100';
  const inputClass = isLight
    ? 'bg-slate-100 border-transparent text-slate-900 focus:border-slate-300'
    : 'bg-slate-900/70 border-transparent text-white focus:border-slate-600';

  const primaryBtnClass = isLight
    ? 'bg-slate-900 hover:bg-slate-800 text-white'
    : 'bg-white hover:bg-slate-200 text-slate-900';

  const secondaryBtnClass = isLight
    ? 'bg-slate-100 hover:bg-slate-200/80 text-slate-700'
    : 'bg-slate-800/80 hover:bg-slate-800 text-slate-300';

  const sectionLabelClass = 'text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-2 mt-4';
  const listDivideClass = isLight ? 'divide-y divide-slate-200/50' : 'divide-y divide-slate-800/50';
  const groupedNotes = groupConsecutiveRecords(notes);

  const settingsNavItems: Array<{
    id: SettingsSubPage;
    label: string;
    shortLabel: string;
    icon: React.ReactNode;
    badge?: number;
  }> = [
    {
      id: 'main',
      label: 'Genel ve Bildirimler',
      shortLabel: 'Genel',
      icon: <Bell className="w-4 h-4 shrink-0" />,
    },
    ...(isAdminMode || !activeUnit
      ? [
          {
            id: 'reference' as const,
            label: 'Nöbet Referansı',
            shortLabel: 'Referans',
            icon: <Clock className="w-4 h-4 shrink-0" />,
          },
        ]
      : []),
    ...(!isAdminMode && activeProfile
      ? [
          {
            id: 'profiles' as const,
            label: 'Profil Bilgilerim',
            shortLabel: 'Profilim',
            icon: <Users className="w-4 h-4 shrink-0" />,
          },
        ]
      : []),
    ...(!isAdminMode
      ? [
          {
            id: 'petitions' as const,
            label: 'Dilekçelerim',
            shortLabel: 'Dilekçeler',
            icon: <FileText className="w-4 h-4 shrink-0" />,
            badge: approvedPetitions.length > 0 ? approvedPetitions.length : undefined,
          },
        ]
      : []),
    {
      id: 'signatures',
      label: 'İmzalarım',
      shortLabel: 'İmzalarım',
      icon: <PenTool className="w-4 h-4 shrink-0" />,
      badge: savedSignatures.length > 0 ? savedSignatures.length : undefined,
    },
    {
      id: 'themes',
      label: 'Görünüm ve Temalar',
      shortLabel: 'Tema',
      icon: <Palette className="w-4 h-4 shrink-0" />,
    },
    ...(!isAdminMode || groupedNotes.length > 0
      ? [
          {
            id: 'notes' as const,
            label: 'Becayiş ve Notlar',
            shortLabel: 'Notlar',
            icon: <Calendar className="w-4 h-4 shrink-0" />,
            badge: groupedNotes.length > 0 ? groupedNotes.length : undefined,
          },
        ]
      : []),
    {
      id: 'backup',
      label: 'Yedekleme ve Veri',
      shortLabel: 'Yedekleme',
      icon: <Database className="w-4 h-4 shrink-0" />,
    },
    {
      id: 'feedback',
      label: 'Geliştiriciye Bildir',
      shortLabel: 'Geri Bildirim',
      icon: <MessageSquarePlus className="w-4 h-4 shrink-0" />,
    },
    {
      id: 'about',
      label: 'Hakkında ve Sistem',
      shortLabel: 'Hakkında',
      icon: <Info className="w-4 h-4 shrink-0" />,
    },
  ];

  const shellBorderClass = isLight ? 'border-slate-200/80' : 'border-slate-800/85';
  const sidebarSurfaceClass = isLight ? 'bg-slate-50/90' : 'bg-[#0b101c]/90';

  return (
    <div className="flex flex-col w-full h-full overflow-hidden">
      {/* TOP CONTEXTUAL HEADER WITH BREADCRUMB */}
      <div
        className={`flex items-center justify-between px-4 sm:px-5 py-3 border-b shrink-0 ${
          isLight
            ? 'bg-white border-slate-200/80 text-slate-900'
            : 'bg-[#0d1320] border-slate-800/90 text-white'
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">
          {activePage !== 'main' && (
            <button
              type="button"
              onClick={() => setActivePage('main')}
              className={`md:hidden h-8 px-2 -ml-1 rounded-lg text-xs font-semibold inline-flex items-center gap-0.5 transition cursor-pointer shrink-0 ${
                isLight
                  ? 'text-orange-600 hover:bg-orange-50'
                  : 'text-orange-400 hover:bg-orange-500/10'
              }`}
            >
              <ChevronLeft className="w-4 h-4" />
              <span>Genel</span>
            </button>
          )}
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-[11px] text-slate-400 leading-none mb-0.5">
              <span>Uygulama Ayarları</span>
              {activePage !== 'main' && (
                <>
                  <span aria-hidden="true">/</span>
                  <span className="truncate font-semibold text-orange-500">
                    {pageTitles[activePage]}
                  </span>
                </>
              )}
            </div>
            <h2 className="text-sm sm:text-base font-extrabold tracking-tight truncate">
              {pageTitles[activePage]}
            </h2>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {statusFeedback && (
            <span className="px-2.5 py-1 rounded-lg bg-emerald-500/15 text-emerald-500 text-[11px] font-bold animate-fade-in whitespace-nowrap">
              {statusFeedback}
            </span>
          )}
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className={`w-9 h-9 rounded-xl flex items-center justify-center transition cursor-pointer ${
                isLight
                  ? 'text-slate-500 hover:text-slate-900 hover:bg-slate-100'
                  : 'text-slate-400 hover:text-white hover:bg-slate-800'
              }`}
              aria-label="Kapat"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* MOBILE COMPACT CATEGORY GRID (FIXED, ZERO HORIZONTAL SCROLL) */}
      <div
        className={`md:hidden grid grid-cols-3 gap-1.5 px-3 py-2 border-b shrink-0 ${shellBorderClass} ${
          isLight ? 'bg-slate-50/90' : 'bg-[#0b101c]'
        }`}
      >
        {settingsNavItems.map((item) => {
          const isActive = activePage === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActivePage(item.id)}
              className={`h-9 px-2 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition cursor-pointer truncate ${
                isActive
                  ? 'bg-orange-600 text-white shadow-xs'
                  : isLight
                  ? 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
                  : 'bg-slate-900 border border-slate-800 text-slate-300 hover:bg-slate-800'
              }`}
            >
              {item.icon}
              <span className="truncate">{item.shortLabel}</span>
              {item.badge !== undefined && (
                <span
                  className={`px-1 py-0.5 rounded-md text-[10px] font-mono tabular-nums shrink-0 ${
                    isActive ? 'bg-white/20 text-white' : 'bg-slate-500/20 text-slate-400'
                  }`}
                >
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* BODY: DESKTOP LEFT SIDEBAR + SCROLLABLE CATEGORY CONTENT */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        {/* Desktop Sidebar */}
        <aside
          className={`hidden md:flex md:w-56 shrink-0 flex-col justify-between border-r p-3 overflow-y-auto ${shellBorderClass} ${sidebarSurfaceClass}`}
        >
          <nav className="space-y-1" aria-label="Ayar Kategorileri">
            {settingsNavItems.map((item) => {
              const isActive = activePage === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActivePage(item.id)}
                  className={`w-full h-10 px-3 rounded-xl text-xs font-semibold flex items-center justify-between gap-2 transition cursor-pointer ${
                    isActive
                      ? 'bg-orange-600 text-white shadow-xs'
                      : isLight
                      ? 'text-slate-700 hover:bg-slate-200/70'
                      : 'text-slate-300 hover:bg-slate-800/70'
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    {item.icon}
                    <span className="truncate">{item.label}</span>
                  </span>
                  {item.badge !== undefined && (
                    <span
                      className={`px-1.5 py-0.5 rounded-md text-[10px] font-mono tabular-nums ${
                        isActive ? 'bg-white/20 text-white' : 'bg-slate-500/20 text-slate-400'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Bottom Role Summary in Sidebar */}
          <div className={`mt-4 pt-3 border-t space-y-2 ${shellBorderClass}`}>
            {isAdminMode && onOpenBureauModal && (
              <button
                type="button"
                onClick={() => {
                  if (onClose) onClose();
                  onOpenBureauModal('overview');
                }}
                className="w-full h-9 px-3 rounded-xl bg-orange-600/15 hover:bg-orange-600/25 border border-orange-500/30 text-orange-500 text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer"
              >
                <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                <span>Kontrol Merkezi</span>
              </button>
            )}
            <div className="px-1 text-[10.5px] text-slate-400 flex items-center justify-between">
              <span>{isAdminMode ? 'Yönetici Modu' : 'Personel Modu'}</span>
              <span className="font-mono">{appUpdate?.localVersion || APP_VERSION_LABEL}</span>
            </div>
          </div>
        </aside>

        {/* Right Scrollable Category Panel */}
        <div className="flex-1 min-w-0 overflow-y-auto p-4 sm:p-5">
      {/* =====================================================================
          REFERENCE SETTING PAGE (NÖBET REFERANSI — GÜVENLİK & TÜM SİSTEMLER)
         ===================================================================== */}
      {activePage === 'reference' && (() => {
        const isSec = isSecurityNwhMode(settings);
        const safeNumG = Math.max(1, settings.numGroups || 4);
        const effRefType: 'GUNDUZ' | 'AKSAM' =
          isSec && refDateVal && !isWeekendOrOfficialHoliday(refDateVal)
            ? 'AKSAM'
            : refShiftType;
        const getLabelForGroup = (gIdx: number) => {
          const firstMember = (settings.groupMembers[gIdx] || '')
            .split(/[,;\n]+/)
            .map((s) => s.trim())
            .filter(Boolean)[0];
          const gName = settings.groupNames[gIdx] || `${gIdx + 1}. Grup`;
          return isSec && firstMember ? firstMember : gName;
        };

        const previewRef: RefRecord = {
          validFrom: '1970-01-01',
          myGroupIdx: Math.max(0, Math.min(safeNumG - 1, refGroupIdx)),
          refDate: refDateVal || toISODate(new Date()),
          refType: effRefType,
        };
        const [py, pm, pd] = previewRef.refDate.split('-').map(Number);
        const startDt = new Date(py || 2026, (pm || 1) - 1, pd || 1);
        const shortDays = ['Paz', 'Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt'];
        const previewRows = Array.from({ length: isSec ? 8 : 6 }, (_, offset) => {
          const dt = new Date(startDt.getFullYear(), startDt.getMonth(), startDt.getDate() + offset);
          const iso = toISODate(dt);
          const hol = getTurkishOfficialHolidayName(iso);
          const isWknd = dt.getDay() === 0 || dt.getDay() === 6;
          let dayLbl = '—';
          let nightLbl = '—';
          let standbyLbl = '—';
          if (isSec) {
            const plan = resolveSecurityDaySchedule(iso, previewRef, settings, notes);
            if (plan.shift24GroupIdx !== null && plan.shift24GroupIdx !== undefined) {
              dayLbl = `${getLabelForGroup(plan.shift24GroupIdx)} (24s)`;
              nightLbl = dayLbl;
            } else {
              dayLbl =
                plan.dayGroupIdx !== null
                  ? getLabelForGroup(plan.dayGroupIdx)
                  : !isWknd && !hol
                  ? '— (Hafta İçi Yok)'
                  : '—';
              nightLbl = plan.nightGroupIdx !== null ? getLabelForGroup(plan.nightGroupIdx) : '—';
            }
            if (plan.standbyGroupIdx !== null) {
              standbyLbl = getLabelForGroup(plan.standbyGroupIdx);
            }
          } else {
            const dArr: string[] = [];
            const nArr: string[] = [];
            for (let g = 0; g < safeNumG; g++) {
              const r = querySingleDayForGroup(iso, g, settings, [previewRef], []);
              const lbl = settings.groupNames[g] || `${g + 1}. Grup`;
              if (r.dayShift) dArr.push(lbl);
              if (r.nightShift) nArr.push(lbl);
            }
            dayLbl = dArr.join(', ') || '—';
            nightLbl = nArr.join(', ') || '—';
          }
          return {
            iso,
            weekdayShort: shortDays[dt.getDay()],
            hol,
            isWknd,
            dayLbl,
            nightLbl,
            standbyLbl,
          };
        });

        return (
          <div className="flex flex-col gap-4 pb-5 animate-fade-in">
            <div
              className={`p-3.5 rounded-2xl border space-y-2 ${
                isSec
                  ? isLight
                    ? 'bg-teal-50/80 border-teal-200 text-teal-950'
                    : 'bg-teal-950/30 border-teal-500/35 text-teal-100'
                  : isLight
                  ? 'bg-slate-50 border-slate-200 text-slate-800'
                  : 'bg-slate-900/60 border-slate-800 text-slate-200'
              }`}
            >
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="text-xs font-extrabold">
                  {isSec ? 'Güvenlik Nöbet Referansı Ayarla' : 'Nöbet Başlangıç Referansı'}
                </div>
                {isAdminMode && onOpenBureauModal && (
                  <button
                    type="button"
                    onClick={() => {
                      if (onClose) onClose();
                      onOpenBureauModal('reference');
                    }}
                    className="text-[11px] font-bold text-orange-500 hover:underline cursor-pointer"
                  >
                    Kontrol Merkezinde Aç →
                  </button>
                )}
              </div>
              <p className="text-[11px] leading-relaxed opacity-85">
                {isSec
                  ? `Hafta içi yalnızca Akşam (${settings.nightStart}–${settings.nightEnd}) nöbeti bulunur. Hafta sonu veya resmi tatil seçildiğinde Sabah (S) referansı da verilebilir.`
                  : 'Seçtiğiniz tarih ve vardiya başlangıç noktası kabul edilerek tüm aylık nöbet döngüsü otomatik hesaplanır.'}
              </p>
            </div>

            <div className="space-y-2">
              <label className="block text-xs font-bold">
                {isSec ? 'Referans Nöbetçi Güvenlik Personeli' : 'Referans Nöbetçi Grup'}
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {Array.from({ length: safeNumG }, (_, i) => {
                  const firstMember = (settings.groupMembers[i] || '')
                    .split(/[,;\n]+/)
                    .map((s) => s.trim())
                    .filter(Boolean)[0];
                  const gName = settings.groupNames[i] || `${i + 1}. Grup`;
                  const isSel = refGroupIdx === i;
                  return (
                    <button
                      key={`set-ref-g-${i}`}
                      type="button"
                      onClick={() => setRefGroupIdx(i)}
                      className={`p-2.5 rounded-xl border text-left transition cursor-pointer ${
                        isSel
                          ? isSec
                            ? 'bg-teal-600 border-teal-500 text-white'
                            : 'bg-orange-600 border-orange-500 text-white'
                          : isLight
                          ? 'bg-slate-50 border-slate-200 text-slate-800 hover:bg-slate-100'
                          : 'bg-slate-900 border-slate-800 text-slate-200 hover:bg-slate-800'
                      }`}
                    >
                      <div className="text-xs font-extrabold truncate">
                        {isSec && firstMember ? firstMember : gName}
                      </div>
                      {isSec && firstMember && (
                        <div className={`text-[10px] truncate ${isSel ? 'text-white/80' : 'text-slate-400'}`}>
                          {i + 1}. Sıra · {gName}
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold">Referans Tarihi</label>
                  <button
                    type="button"
                    onClick={() => {
                      const todayIso = toISODate(new Date());
                      setRefDateVal(todayIso);
                      if (isSec && !isWeekendOrOfficialHoliday(todayIso)) {
                        setRefShiftType('AKSAM');
                      }
                    }}
                    className="text-[11px] font-bold text-orange-500 hover:underline cursor-pointer"
                  >
                    Bugün
                  </button>
                </div>
                <input
                  type="date"
                  value={refDateVal}
                  onChange={(e) => {
                    const nextIso = e.target.value;
                    setRefDateVal(nextIso);
                    if (isSec && nextIso && !isWeekendOrOfficialHoliday(nextIso)) {
                      setRefShiftType('AKSAM');
                    }
                  }}
                  className={`w-full h-10 px-3 rounded-xl text-xs font-bold font-mono border outline-none ${inputClass}`}
                />
              </div>

              {!settings.is24HourSystem && (
                <div className="space-y-1.5">
                  <label className="block text-xs font-bold">O Günkü Vardiya Türü</label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={isSec && Boolean(refDateVal) && !isWeekendOrOfficialHoliday(refDateVal)}
                      onClick={() => setRefShiftType('GUNDUZ')}
                      className={`h-10 rounded-xl text-xs font-bold border transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                        effRefType === 'GUNDUZ'
                          ? 'bg-amber-500 border-amber-400 text-slate-950'
                          : secondaryBtnClass
                      }`}
                    >
                      Sabah (S)
                    </button>
                    <button
                      type="button"
                      onClick={() => setRefShiftType('AKSAM')}
                      className={`h-10 rounded-xl text-xs font-bold border transition cursor-pointer ${
                        effRefType === 'AKSAM'
                          ? isSec
                            ? 'bg-teal-600 border-teal-500 text-white'
                            : 'bg-orange-600 border-orange-500 text-white'
                          : secondaryBtnClass
                      }`}
                    >
                      Akşam (A)
                    </button>
                  </div>
                </div>
              )}
            </div>

            <div
              className={`rounded-2xl border overflow-hidden text-xs ${
                isLight
                  ? 'bg-white border-slate-200 divide-y divide-slate-100'
                  : 'bg-slate-950/60 border-slate-800 divide-y divide-slate-800'
              }`}
            >
              <div
                className={`grid ${
                  isSec ? 'grid-cols-12' : 'grid-cols-10'
                } px-3 py-2 text-[10px] font-black uppercase tracking-wider text-slate-400`}
              >
                <span className="col-span-4">Tarih</span>
                <span className="col-span-3">Sabah (S)</span>
                <span className="col-span-3">Akşam (A)</span>
                {isSec && <span className="col-span-2 text-right">İcapçı</span>}
              </div>
              {previewRows.map((row) => (
                <div
                  key={`set-prev-${row.iso}`}
                  className={`grid ${isSec ? 'grid-cols-12' : 'grid-cols-10'} px-3 py-2 items-center gap-1`}
                >
                  <span className="col-span-4 font-mono text-[11px] font-bold truncate">
                    {trDateFormatter(row.iso)} {row.weekdayShort}
                  </span>
                  <span className="col-span-3 text-[11px] font-semibold text-amber-500 truncate">
                    {row.dayLbl}
                  </span>
                  <span className="col-span-3 text-[11px] font-bold text-teal-500 truncate">
                    {row.nightLbl}
                  </span>
                  {isSec && (
                    <span className="col-span-2 text-right text-[11px] font-semibold text-orange-400 truncate">
                      {row.standbyLbl}
                    </span>
                  )}
                </div>
              ))}
            </div>

            <button
              type="button"
              onClick={handleSavePrimaryRef}
              className={`w-full h-11 rounded-xl text-xs font-extrabold text-white transition cursor-pointer ${
                isSec ? 'bg-teal-600 hover:bg-teal-500' : 'bg-orange-600 hover:bg-orange-500'
              }`}
            >
              Referansı Kaydet ve Uygula
            </button>
          </div>
        );
      })()}

      {/* =====================================================================
          MAIN SETTINGS DASHBOARD (GENEL & BİLDİRİMLER)
         ===================================================================== */}
      {activePage === 'main' && (() => {
        const totalPersonnelCount = settings.groupMembers
          .slice(0, settings.numGroups)
          .reduce((acc, raw) => {
            const count = (raw || '')
              .split(',')
              .map((s) => s.trim())
              .filter(Boolean).length;
            return acc + count;
          }, 0);

        const cardBoxClass = isLight
          ? 'bg-white border-slate-200/85 shadow-2xs'
          : 'bg-slate-900/55 border-slate-800/85';

        const iconBoxClass = (color: 'sky' | 'emerald' | 'indigo' | 'amber' | 'rose' | 'purple' | 'slate') => {
          const map = {
            sky: isLight ? 'bg-sky-500/12 text-sky-600' : 'bg-sky-500/15 text-sky-400',
            emerald: isLight ? 'bg-emerald-500/12 text-emerald-600' : 'bg-emerald-500/15 text-emerald-400',
            indigo: isLight ? 'bg-indigo-500/12 text-indigo-600' : 'bg-indigo-500/15 text-indigo-400',
            amber: isLight ? 'bg-amber-500/12 text-amber-600' : 'bg-amber-500/15 text-amber-400',
            rose: isLight ? 'bg-rose-500/12 text-rose-600' : 'bg-rose-500/15 text-rose-400',
            purple: isLight ? 'bg-purple-500/12 text-purple-600' : 'bg-purple-500/15 text-purple-400',
            slate: isLight ? 'bg-slate-200/70 text-slate-700' : 'bg-slate-800 text-slate-300',
          };
          return `w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${map[color]}`;
        };

        return (
          <div className="flex flex-col gap-4 pb-5 animate-fade-in">
            {/* PWA Install Action (Auto-hides when already installed or inside Capacitor APK/IPA) */}
            <PWAInstallButton isLight={isLight} />

            {/* =================================================================
                1. HESAP & KURUM KARTI (PERSONEL vs YÖNETİCİ)
               ================================================================= */}
            <section>
              <div className="flex items-center justify-between mb-1.5 px-1">
                <span className="text-[10.5px] font-bold uppercase tracking-wider text-slate-400">
                  {isAdminMode ? 'Yönetici & Kurum Bilgisi' : 'Profilim & Kurum'}
                </span>
                <span
                  className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                    isAdminMode
                      ? 'bg-rose-500/15 text-rose-400 border border-rose-500/25'
                      : 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/25'
                  }`}
                >
                  {isAdminMode ? 'Yönetici Modu' : 'Personel Modu'}
                </span>
              </div>

              <div className={`rounded-2xl border px-3.5 ${cardBoxClass} ${listDivideClass}`}>
                {!isAdminMode ? (
                  <>
                    {/* Personel Profil Satırı (Tekil Giriş Profili - Yeni Profil Ekleme Yok) */}
                    <button
                      type="button"
                      onClick={() => setActivePage('profiles')}
                      className="w-full py-3 flex items-center justify-between gap-3 text-left cursor-pointer group"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className={`w-9 h-9 rounded-xl font-black text-xs flex items-center justify-center shrink-0 shadow-2xs ${
                            PROFILE_AVATAR_BG[activeProfile?.avatarColor || 'emerald']
                          }`}
                        >
                          {(settings.activeWorkerName || activeProfile?.name || 'P')
                            .trim()
                            .slice(0, 2)
                            .toLocaleUpperCase('tr-TR')}
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-extrabold truncate flex items-center gap-1.5">
                            <span className="truncate">
                              {settings.activeWorkerName || activeProfile?.name || 'Personel'}
                            </span>
                            {activeProfile?.role && (
                              <span className="text-[10px] font-semibold text-slate-400 truncate">
                                · {activeProfile.role}
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-400 truncate mt-0.5">
                            {activeUnit?.name || settings.activeUnitName || 'Kurum Kaydı'} ·{' '}
                            <strong className="text-emerald-500">{activeGroupName}</strong>
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-1 text-slate-400 group-hover:text-sky-500 transition shrink-0">
                        <span className="text-[11px] font-semibold">Bilgilerim</span>
                        <ChevronRight className="w-4 h-4" />
                      </div>
                    </button>

                    {/* Vardiya Özeti (Kompakt Tek Satır) */}
                    <div className="py-2.5 flex items-center justify-between gap-2 text-[11px]">
                      <span className="text-slate-400 font-medium">Vardiya Düzeni</span>
                      <span className="font-bold truncate">
                        {settings.is24HourSystem
                          ? `24 Saat (${settings.shift24Start})`
                          : `${settings.dayStart}–${settings.dayEnd} / ${settings.nightStart}–${settings.nightEnd}`}{' '}
                        · {settings.numGroups} Grup
                      </span>
                    </div>

                    {/* Onaylanmış Dilekçelerim */}
                    <button
                      type="button"
                      onClick={() => setActivePage('petitions')}
                      className="w-full py-3 flex items-center justify-between gap-3 text-left cursor-pointer group"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className={iconBoxClass('emerald')}>
                          <FileText className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-bold">Dilekçelerim</div>
                          <div className="text-[10.5px] text-slate-400 truncate">
                            Onaylanan izin, rapor ve nöbet değişimi dilekçeleri
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-1 text-slate-400 group-hover:text-emerald-500 transition shrink-0">
                        {approvedPetitions.length > 0 && (
                          <span className="text-[11px] font-mono tabular-nums font-semibold">
                            {approvedPetitions.length}
                          </span>
                        )}
                        <ChevronRight className="w-4 h-4" />
                      </div>
                    </button>

                    {/* Nöbet Takas Panosu */}
                    {onOpenSwapBoard && (
                      <button
                        type="button"
                        onClick={onOpenSwapBoard}
                        className="w-full py-3 flex items-center justify-between gap-3 text-left cursor-pointer group"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className={iconBoxClass('rose')}>
                            <ArrowLeftRight className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <div className="text-xs font-bold">Nöbet Takas Panosu</div>
                            <div className="text-[10.5px] text-slate-400 truncate">
                              Devretmek istediğin nöbeti ilan et, ilanlara talip ol
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-1 text-slate-400 group-hover:text-rose-500 transition shrink-0">
                          <ChevronRight className="w-4 h-4" />
                        </div>
                      </button>
                    )}

                    {/* Kayıtlı İmzalarım */}
                    <button
                      type="button"
                      onClick={() => setActivePage('signatures')}
                      className="w-full py-3 flex items-center justify-between gap-3 text-left cursor-pointer group"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className={iconBoxClass('sky')}>
                          <PenTool className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-bold">İmzalarım</div>
                          <div className="text-[10.5px] text-slate-400 truncate">
                            Dilekçe ve onaylarda kullanılan kayıtlı imzalarınız
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-1 text-slate-400 group-hover:text-sky-500 transition shrink-0">
                        {savedSignatures.length > 0 && (
                          <span className="text-[11px] font-mono tabular-nums font-semibold">
                            {savedSignatures.length}
                          </span>
                        )}
                        <ChevronRight className="w-4 h-4" />
                      </div>
                    </button>

                    {/* Kişisel Notlar ve Nöbet Değişimlerim */}
                    <button
                      type="button"
                      onClick={() => setActivePage('notes')}
                      className="w-full py-3 flex items-center justify-between gap-3 text-left cursor-pointer group"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className={iconBoxClass('amber')}>
                          <Calendar className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-bold">Nöbet Değişimi ve Notlarım</div>
                          <div className="text-[10.5px] text-slate-400 truncate">
                            Becayiş, izin ve kişisel takvim kayıtlarınız
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-1 text-slate-400 group-hover:text-sky-500 transition shrink-0">
                        {groupedNotes.length > 0 && (
                          <span className="text-[11px] font-semibold">{groupedNotes.length}</span>
                        )}
                        <ChevronRight className="w-4 h-4" />
                      </div>
                    </button>
                  </>
                ) : (
                  <>
                    {/* Yönetici Hesabı ve Yetki Bilgisi */}
                    <div className="py-3 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className={iconBoxClass('rose')}>
                          <ShieldCheck className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-extrabold truncate">
                            {currentUser?.displayName || currentUser?.email || 'Kurum İdari Büro Sorumlusu'}
                          </div>
                          <div className="text-[11px] text-slate-400 truncate mt-0.5">
                            {currentUser?.email
                              ? `${currentUser.email} · Yetkili Yönetici`
                              : 'Yetkili yönetici oturumu aktif'}
                          </div>
                        </div>
                      </div>
                      <span className="px-2 py-0.5 rounded-lg text-[10px] font-bold bg-emerald-500/15 text-emerald-500 shrink-0">
                        Aktif
                      </span>
                    </div>

                    {/* Aktif Kurum Özeti & Yönetici Paneli */}
                    <div className="py-3 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className={iconBoxClass('indigo')}>
                          <Building2 className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-extrabold truncate">
                            {activeUnit?.name || settings.activeUnitName || '112 Acil Çağrı Merkezi'}
                          </div>
                          <div className="text-[10.5px] text-slate-400 truncate mt-0.5">
                            {settings.weatherCity || activeUnit?.city || 'İl Seçilmedi'} ·{' '}
                            {settings.numGroups} Grup · {totalPersonnelCount} Personel ·{' '}
                            {settings.is24HourSystem
                              ? `24s (${settings.shift24Start})`
                              : `${settings.dayStart}–${settings.dayEnd} / ${settings.nightStart}–${settings.nightEnd}`}
                          </div>
                        </div>
                      </div>

                      {onOpenBureauModal && (
                        <button
                          type="button"
                          onClick={() => {
                            if (onClose) onClose();
                            onOpenBureauModal('overview');
                          }}
                          className="h-9 px-3.5 rounded-xl text-xs font-bold bg-orange-600 hover:bg-orange-500 text-white shrink-0 transition cursor-pointer shadow-2xs whitespace-nowrap"
                        >
                          Kontrol Merkezi
                        </button>
                      )}
                    </div>
                  </>
                )}
              </div>
            </section>

            {/* =================================================================
                2. GÖRÜNÜM VE KONUM AYARLARI
               ================================================================= */}
            <section>
              <div className="flex items-center justify-between mb-1.5 px-1">
                <span className="text-[10.5px] font-bold uppercase tracking-wider text-slate-400">
                  Görünüm ve Konum
                </span>
              </div>

              <div className={`rounded-2xl border px-3.5 ${cardBoxClass} ${listDivideClass}`}>
                {/* Tema Seçimi */}
                <button
                  type="button"
                  onClick={() => setActivePage('themes')}
                  className="w-full py-3 flex items-center justify-between gap-3 text-left cursor-pointer group"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className={iconBoxClass('purple')}>
                      <Palette className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-bold flex items-center gap-1.5">
                        <span>Uygulama Teması</span>
                        {settings.autoThemeEnabled && (
                          <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-md bg-amber-500/15 text-amber-500">
                            Otomatik
                          </span>
                        )}
                      </div>
                      <div className="text-[10.5px] text-slate-400 truncate">
                        {currentThemePreset.name}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <div className="flex items-center -space-x-1">
                      {currentThemePreset.previewSwatches.map((hex, idx) => (
                        <span
                          key={idx}
                          className="w-3.5 h-3.5 rounded-full border border-white/30"
                          style={{ backgroundColor: hex }}
                        />
                      ))}
                    </div>
                    <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-sky-500 transition" />
                  </div>
                </button>

                {/* Bulunulan İl Seçimi */}
                <div className="py-2.5 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className={iconBoxClass('sky')}>
                      <MapPin className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-bold">Bulunulan İl</div>
                      <div className="text-[10.5px] text-slate-400 truncate">
                        {isAdminMode ? 'Kurum ili ve başlık etiketi' : 'Hava durumu ve konum ili'}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={locatingSun}
                      onClick={async () => {
                        setLocatingSun(true);
                        try {
                          const coords = await requestCurrentLocation(15000, false);
                          const nearest = findNearestProvinceByCoords(coords.lat, coords.lng);
                          onUpdateSettings({
                            ...settings,
                            weatherCity: nearest.name,
                            autoThemeLat: coords.lat,
                            autoThemeLng: coords.lng,
                          });
                          showTemporaryFeedback(`${nearest.name} (GPS) seçildi`);
                        } catch (err) {
                          const msg =
                            err instanceof Error
                              ? err.message
                              : 'GPS konum izni alınamadı';
                          showTemporaryFeedback(msg);
                          onTriggerToast?.('GPS Konum Alınamadı', msg);
                        } finally {
                          setLocatingSun(false);
                        }
                      }}
                      className={`px-2 py-1.5 rounded-xl text-[11px] font-bold border flex items-center gap-1 transition cursor-pointer disabled:opacity-50 ${
                        isLight
                          ? 'bg-sky-50 hover:bg-sky-100 border-sky-200 text-sky-700'
                          : 'bg-sky-950/60 hover:bg-sky-900/70 border-sky-500/40 text-sky-300'
                      }`}
                      title="GPS ile Bul"
                    >
                      <MapPin className="w-3 h-3" />
                      <span>{locatingSun ? '...' : 'GPS'}</span>
                    </button>

                    <select
                      value={settings.weatherCity || DEFAULT_WEATHER_CITY}
                      onChange={(e) => {
                        const nextCity = e.target.value;
                        onUpdateSettings({ ...settings, weatherCity: nextCity });
                        showTemporaryFeedback(`${nextCity} seçildi`);
                      }}
                      aria-label="Bulunulan İl Seçimi"
                      className={`px-2.5 py-1.5 rounded-xl text-xs font-bold border outline-none cursor-pointer shrink-0 max-w-[120px] ${
                        isLight
                          ? 'bg-slate-100 border-slate-200 text-slate-900'
                          : 'bg-slate-800/90 border-slate-700 text-white'
                      }`}
                    >
                      {TURKISH_PROVINCES.map((prov) => (
                        <option
                          key={prov.plate}
                          value={prov.name}
                          className="bg-slate-900 text-white"
                        >
                          {prov.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Sadece Personel Modunda: Açılış Sekmesi Tercihi */}
                {!isAdminMode && (
                  <div className="py-2.5 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className={iconBoxClass('indigo')}>
                        <Sun className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-bold">Açılış Sayfası</div>
                        <div className="text-[10.5px] text-slate-400 truncate">
                          Uygulama açıldığında ilk gösterilecek ekran
                        </div>
                      </div>
                    </div>
                    <div
                      className={`flex items-center p-0.5 rounded-xl border shrink-0 ${
                        isLight
                          ? 'bg-slate-100 border-slate-200/80'
                          : 'bg-slate-900 border-slate-800'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          onUpdateSettings({ ...settings, defaultStartTab: 'home' });
                          showTemporaryFeedback('Nöbet ekranı seçildi');
                        }}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                          (settings.defaultStartTab || 'home') === 'home'
                            ? isLight
                              ? 'bg-slate-900 text-white shadow-2xs'
                              : 'bg-emerald-500 text-slate-950 shadow-2xs'
                            : 'text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        Nöbet
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onUpdateSettings({ ...settings, defaultStartTab: 'calendar' });
                          showTemporaryFeedback('Takvim seçildi');
                        }}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                          settings.defaultStartTab === 'calendar'
                            ? isLight
                              ? 'bg-slate-900 text-white shadow-2xs'
                              : 'bg-emerald-500 text-slate-950 shadow-2xs'
                            : 'text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        Takvim
                      </button>
                    </div>
                  </div>
                )}

                {/* 3D Animasyonu Kapat (Pil ve Performans Tasarrufu) */}
                <div className="py-2.5 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className={iconBoxClass('emerald')}>
                      <Activity className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-bold">3D Animasyonu Kapat</div>
                      <div className="text-[10.5px] text-slate-400 truncate">
                        Pil tasarrufu için 3D dünya yerine statik görsel göster
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={Boolean(settings.disable3DAnimation)}
                    aria-label="3D animasyonu kapat"
                    onClick={() => {
                      const nextVal = !settings.disable3DAnimation;
                      onUpdateSettings({ ...settings, disable3DAnimation: nextVal });
                      showTemporaryFeedback(
                        nextVal ? '3D animasyon kapatıldı' : '3D animasyon açıldı'
                      );
                    }}
                    className={`min-h-[44px] min-w-[44px] px-3 py-1.5 rounded-xl text-[11px] font-bold border transition cursor-pointer shrink-0 flex items-center justify-center ${
                      settings.disable3DAnimation
                        ? isLight
                          ? 'bg-emerald-600 border-emerald-600 text-white'
                          : 'bg-emerald-500 border-emerald-500 text-slate-950'
                        : isLight
                        ? 'bg-slate-100 hover:bg-slate-200 border-slate-200 text-slate-700'
                        : 'bg-slate-800/90 hover:bg-slate-800 border-slate-700 text-slate-300'
                    }`}
                  >
                    {settings.disable3DAnimation ? 'Kapalı (Statik)' : 'Açık (3D)'}
                  </button>
                </div>
              </div>
            </section>

            {settings.appRoleMode !== 'admin' && !isPreview && (
              <CalendarFeedCard
                settings={settings}
                refHistory={refHistory}
                notes={notes}
                isLight={isLight}
                isSignedIn={Boolean(currentUser)}
                onFeedback={showTemporaryFeedback}
              />
            )}

            {/* =================================================================
                3. NÖBET HATIRLATICI VE TELEFON ALARMI (PERSONEL MODU)
               ================================================================= */}
            {settings.appRoleMode !== 'admin' && (() => {
              const currentLead = settings.reminderMinutesBefore ?? 30;
              const autoSyncEnabled = settings.autoPhoneAlarmSync !== false && currentLead > 0;
              const nextUpcomingShift = findNextUpcomingShiftForUser(settings, refHistory, notes);
              const isNextShiftSyncedToClock = isShiftSyncedToPhoneAlarm(nextUpcomingShift);
              const hasNativeSchedule =
                phoneAlarmSyncState.isNativeAvailable &&
                phoneAlarmSyncState.nativeScheduledCount > 0;

              const handleToggleAutoPhoneAlarm = async () => {
                if (autoSyncEnabled) {
                  const nextSettings: AppSettings = {
                    ...settings,
                    autoPhoneAlarmSync: false,
                    reminderMinutesBefore: 0,
                  };
                  onUpdateSettings(nextSettings);
                  await syncNativeLocalNotificationsForShifts(nextSettings, refHistory, notes);
                  showTemporaryFeedback('Otomatik telefon alarmı kapatıldı');
                  return;
                }

                const targetLead = currentLead > 0 ? currentLead : 30;
                if (notifPermission === 'default') {
                  const perm = await requestSystemNotificationPermission();
                  setNotifPermission(perm);
                }
                const nextSettings: AppSettings = {
                  ...settings,
                  autoPhoneAlarmSync: true,
                  reminderMinutesBefore: targetLead,
                };
                onUpdateSettings(nextSettings);
                const nativeRes = await syncNativeLocalNotificationsForShifts(
                  nextSettings,
                  refHistory,
                  notes
                );
                const computedNext = findNextUpcomingShiftForUser(nextSettings, refHistory, notes);

                if (computedNext && isAndroidDevice()) {
                  const res = openDeviceNativeAlarmClock(computedNext);
                  showTemporaryFeedback(
                    res.method === 'google_calendar'
                      ? `Google Takvim hatırlatıcısı ${res.alarmHHMM} için açıldı — Kaydet'e basın`
                      : `Telefon alarmı ${res.alarmHHMM} için otomatik bağlandı`
                  );
                } else if (nativeRes.syncedCount > 0) {
                  showTemporaryFeedback(
                    `${nativeRes.syncedCount} nöbet telefon alarm sistemine bağlandı`
                  );
                } else {
                  showTemporaryFeedback('Otomatik telefon alarmı açıldı');
                }
              };

              return (
                <section>
                  <div className="flex items-center justify-between mb-1.5 px-1">
                    <span className="text-xs font-semibold text-slate-400">
                      Nöbet Hatırlatıcı ve Telefon Alarmı
                    </span>
                    <span
                      className={`text-[11px] font-semibold ${
                        autoSyncEnabled ? 'text-emerald-500' : 'text-slate-400'
                      }`}
                    >
                      {autoSyncEnabled
                        ? isNextShiftSyncedToClock || hasNativeSchedule
                          ? 'Telefon Alarmına Bağlı'
                          : 'Otomatik Açık'
                        : 'Kapalı'}
                    </span>
                  </div>

                  <div className={`rounded-2xl border p-4 flex flex-col gap-3.5 ${cardBoxClass}`}>
                    {/* Auto Phone Alarm Master Toggle */}
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className={iconBoxClass('emerald')}>
                          <Bell className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-bold">
                            Telefon Alarmına Otomatik Bağla
                          </div>
                          <div className="text-[11px] text-slate-400 leading-snug">
                            Uygulama sesi olmadan telefonun kendi alarm ve bildirim sistemini kullanır
                          </div>
                        </div>
                      </div>

                      <button
                        type="button"
                        role="switch"
                        aria-checked={autoSyncEnabled}
                        aria-label="Telefon Alarmına Otomatik Bağla"
                        onClick={() => void handleToggleAutoPhoneAlarm()}
                        className="min-h-[44px] min-w-[52px] flex items-center justify-end shrink-0 cursor-pointer"
                      >
                        <span
                          className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                            autoSyncEnabled
                              ? 'bg-emerald-600'
                              : isLight
                              ? 'bg-slate-300'
                              : 'bg-slate-700'
                          }`}
                        >
                          <span
                            className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
                              autoSyncEnabled ? 'translate-x-6' : 'translate-x-1'
                            }`}
                          />
                        </span>
                      </button>
                    </div>

                    {/* Lead Time Segmented Selector */}
                    <div className="grid grid-cols-5 gap-1.5">
                      {[
                        { label: 'Kapalı', val: 0 },
                        { label: '15 dk', val: 15 },
                        { label: '30 dk', val: 30 },
                        { label: '1 saat', val: 60 },
                        { label: '2 saat', val: 120 },
                      ].map((opt) => {
                        const isSelected = autoSyncEnabled
                          ? currentLead === opt.val
                          : opt.val === 0;
                        return (
                          <button
                            key={opt.val}
                            type="button"
                            onClick={async () => {
                              if (opt.val > 0 && notifPermission === 'default') {
                                const res = await requestSystemNotificationPermission();
                                setNotifPermission(res);
                              }
                              const nextSettings: AppSettings = {
                                ...settings,
                                reminderMinutesBefore: opt.val,
                                autoPhoneAlarmSync: opt.val > 0,
                              };
                              onUpdateSettings(nextSettings);
                              await syncNativeLocalNotificationsForShifts(
                                nextSettings,
                                refHistory,
                                notes
                              );

                              if (opt.val === 0) {
                                showTemporaryFeedback('Nöbet hatırlatıcı kapatıldı');
                                return;
                              }

                              if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
                                try {
                                  navigator.vibrate(40);
                                } catch {
                                  // ignore
                                }
                              }

                              showTemporaryFeedback(
                                opt.val >= 60
                                  ? `${opt.val / 60} saat önce nöbet hatırlatıcı ayarlandı`
                                  : `${opt.val} dk önce nöbet hatırlatıcı ayarlandı`
                              );
                            }}
                            className={`h-10 px-1 rounded-xl text-[11px] font-bold whitespace-nowrap transition cursor-pointer ${
                              isSelected
                                ? opt.val === 0
                                  ? 'bg-rose-600 text-white shadow-2xs'
                                  : primaryBtnClass
                                : secondaryBtnClass
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>

                    {/* Next Upcoming Shift & Direct Phone Alarm Integration */}
                    <div
                      className={`pt-3 border-t flex flex-col gap-3 ${
                        isLight ? 'border-slate-200/80' : 'border-slate-800/80'
                      }`}
                    >
                      {nextUpcomingShift ? (
                        <div className="flex items-center justify-between gap-3">
                          <div className="min-w-0 space-y-0.5">
                            <div className="text-xs font-bold truncate">
                              {nextUpcomingShift.displayDate} · {nextUpcomingShift.shiftLabel}
                            </div>
                            <div className="text-[11px] text-slate-400 tabular-nums">
                              Vardiya {nextUpcomingShift.shiftStartHHMM} - {nextUpcomingShift.shiftEndHHMM}
                              {' · '}
                              {nextUpcomingShift.leadMinutes} dk önce
                            </div>
                          </div>

                          <div className="text-right shrink-0">
                            <div className="text-base font-bold font-mono tabular-nums leading-none">
                              {nextUpcomingShift.alarmHHMM}
                            </div>
                            <div
                              className={`text-[10.5px] font-semibold mt-0.5 ${
                                isNextShiftSyncedToClock || hasNativeSchedule
                                  ? 'text-emerald-500'
                                  : 'text-slate-400'
                              }`}
                            >
                              {isNextShiftSyncedToClock
                                ? 'Saatle eşli'
                                : hasNativeSchedule
                                ? `${phoneAlarmSyncState.nativeScheduledCount} nöbet eşli`
                                : 'Alarm saati'}
                            </div>
                          </div>
                        </div>
                      ) : (
                        <div className="text-[11px] text-slate-400">
                          Yaklaşan nöbet kaydınız oluştuğunda telefon alarm saati otomatik hesaplanır.
                        </div>
                      )}

                      {notifPermission !== 'granted' && notifPermission !== 'unsupported' && (
                        <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400">
                          <span>Sistem bildirimleri için izin gerekli</span>
                          <button
                            type="button"
                            onClick={async () => {
                              const res = await requestSystemNotificationPermission();
                              setNotifPermission(res);
                              showTemporaryFeedback(
                                res === 'granted'
                                  ? 'Sistem bildirim izni açıldı'
                                  : 'Cihaz ayarlarından izin verin'
                              );
                            }}
                            className="font-bold text-sky-500 hover:text-sky-400 whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            İzni Aç
                          </button>
                        </div>
                      )}

                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          disabled={!nextUpcomingShift}
                          onClick={async () => {
                            if (!nextUpcomingShift) return;
                            const nextSettings: AppSettings = {
                              ...settings,
                              autoPhoneAlarmSync: true,
                              reminderMinutesBefore: currentLead > 0 ? currentLead : 30,
                            };
                            if (!settings.autoPhoneAlarmSync || currentLead <= 0) {
                              onUpdateSettings(nextSettings);
                            }
                            void syncNativeLocalNotificationsForShifts(
                              nextSettings,
                              refHistory,
                              notes
                            );
                            const res = openDeviceNativeAlarmClock(nextUpcomingShift);
                            if (res.method === 'google_calendar') {
                              showTemporaryFeedback(
                                `Google Takvim hatırlatıcısı ${res.alarmHHMM} için açıldı — Kaydet'e basın`
                              );
                            } else if (res.method === 'android_intent') {
                              showTemporaryFeedback(
                                `Telefon Saat uygulaması ${res.alarmHHMM} için açıldı`
                              );
                            } else {
                              showTemporaryFeedback(
                                `${res.alarmHHMM} alarmı telefon takvim/saat sistemine aktarıldı`
                              );
                            }
                          }}
                          className="h-11 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white text-xs font-bold flex items-center justify-center gap-1.5 whitespace-nowrap transition cursor-pointer"
                        >
                          <Clock className="w-3.5 h-3.5 shrink-0" />
                          <span>
                            {isNextShiftSyncedToClock
                              ? 'Alarmı Güncelle'
                              : 'Telefon Alarmına Kur'}
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            const now = new Date();
                            const res = exportMonthlyShiftsWithNativeAlarmICS({
                              year: now.getFullYear(),
                              month: now.getMonth(),
                              settings,
                              refHistory,
                              notes,
                            });
                            if (res.eventCount > 0) {
                              showTemporaryFeedback(
                                `${res.monthLabel} (${res.eventCount} nöbet) takvim alarmına hazırlandı`
                              );
                            } else {
                              showTemporaryFeedback('Bu ay için nöbet kaydı bulunamadı');
                            }
                          }}
                          className={`h-11 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 whitespace-nowrap transition cursor-pointer ${
                            isLight
                              ? 'bg-white hover:bg-slate-100 border-slate-300 text-slate-800'
                              : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-100'
                          }`}
                        >
                          <Calendar className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                          <span>Aylık Takvime Ekle</span>
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          const testTitle = nextUpcomingShift
                            ? `Nöbet Hatırlatıcı Testi — ${nextUpcomingShift.shiftLabel}`
                            : 'Vardiya 112 Hatırlatıcı Testi';
                          const testBody = nextUpcomingShift
                            ? `${nextUpcomingShift.displayDate} ${nextUpcomingShift.shiftStartHHMM} vardiyanız için hatırlatıcı aktif (${nextUpcomingShift.leadMinutes} dk önce).`
                            : 'Titreşimli nöbet hatırlatıcı cihazınızda aktif olarak çalışıyor.';
                          triggerShiftAlarmFeedback(testTitle, testBody);
                          showTemporaryFeedback('Hatırlatıcı testi çalıştırıldı (titreşim aktif)');
                        }}
                        className={`w-full h-10 px-3 rounded-xl border text-[11px] font-bold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                          isLight
                            ? 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-700'
                            : 'bg-slate-900/70 hover:bg-slate-800 border-slate-800 text-slate-300'
                        }`}
                      >
                        <Bell className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                        <span>Hatırlatıcıyı Test Et (Titreşim &amp; Bildirim)</span>
                      </button>
                    </div>
                  </div>
                </section>
              );
            })()}

            {settings.appRoleMode !== 'admin' && !isPreview && (
              <EveningReminderCard
                settings={settings}
                refHistory={refHistory}
                notes={notes}
                isLight={isLight}
              />
            )}

            {/* =================================================================
                4. VERİ, SENKRONİZASYON VE HESAP İŞLEMLERİ
               ================================================================= */}
            <section>
              <div className="flex items-center justify-between mb-1.5 px-1">
                <span className="text-[10.5px] font-bold uppercase tracking-wider text-slate-400">
                  Veri ve Hesap
                </span>
              </div>

              <div className={`rounded-2xl border px-3.5 ${cardBoxClass} ${listDivideClass}`}>
                {onResyncFromServer && (
                  <button
                    type="button"
                    disabled={isResyncingServer}
                    onClick={async () => {
                      setIsResyncingServer(true);
                      try {
                        await onResyncFromServer();
                      } finally {
                        setIsResyncingServer(false);
                      }
                    }}
                    className="w-full py-3 flex items-center justify-between gap-3 text-left cursor-pointer group disabled:opacity-60"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className={iconBoxClass('emerald')}>
                        <RefreshCw
                          className={`w-4 h-4 ${isResyncingServer ? 'animate-spin' : ''}`}
                        />
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-bold">
                          {isResyncingServer ? 'Veriler Yenileniyor...' : 'Verileri Senkronize Et'}
                        </div>
                        <div className="text-[10.5px] text-slate-400 truncate">
                          Güncel kurum ve nöbet listesini yenile
                        </div>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-emerald-500 transition shrink-0" />
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setActivePage('backup')}
                  className="w-full py-3 flex items-center justify-between gap-3 text-left cursor-pointer group"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className={iconBoxClass('sky')}>
                      <Database className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-bold">Yedekleme ve Geri Yükleme</div>
                      <div className="text-[10.5px] text-slate-400 truncate">
                        Verilerinizi yedek dosyası olarak indirin veya yükleyin
                      </div>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-sky-500 transition shrink-0" />
                </button>

                <button
                  type="button"
                  onClick={() => setActivePage('feedback')}
                  className="w-full py-3 flex items-center justify-between gap-3 text-left cursor-pointer group"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className={iconBoxClass('amber')}>
                      <MessageSquarePlus className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-bold">Geliştiriciye Öneri & Hata Bildir</div>
                      <div className="text-[10.5px] text-slate-400 truncate">
                        Özellik isteği, tavsiye veya hata bildirimi gönderin
                      </div>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-orange-500 transition shrink-0" />
                </button>

                <button
                  type="button"
                  onClick={() => setActivePage('about')}
                  className="w-full py-3 flex items-center justify-between gap-3 text-left cursor-pointer group"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className={iconBoxClass('indigo')}>
                      <Info className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-bold">Uygulama Hakkında</div>
                      <div className="text-[10.5px] text-slate-400 truncate">
                        Sürüm ve geliştirici bilgileri
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 text-slate-400 group-hover:text-sky-500 transition shrink-0">
                    <span className="text-[11px] font-semibold">
                      {appUpdate?.localVersion || APP_VERSION_LABEL}
                    </span>
                    <ChevronRight className="w-4 h-4" />
                  </div>
                </button>

              </div>
            </section>

            {/* =================================================================
                4b. YÖNETİCİ PANELİNE GEÇİŞ (TEST ADMİNİ / ANA YÖNETİCİ)
               ================================================================= */}
            {onSwitchToAdminMode && !isAdminMode && (
              <section>
                <div className="flex items-center justify-between mb-1.5 px-1">
                  <span className="text-[10.5px] font-bold uppercase tracking-wider text-orange-500">
                    Yönetici Geçişi
                  </span>
                </div>
                <div
                  className={`rounded-2xl border p-3.5 flex items-center justify-between gap-3 ${
                    isLight
                      ? 'bg-orange-50/80 border-orange-200/90'
                      : 'bg-orange-950/25 border-orange-500/30'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className={iconBoxClass('amber')}>
                      <ShieldCheck className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div
                        className={`text-xs font-extrabold ${
                          isLight ? 'text-orange-950' : 'text-orange-100'
                        }`}
                      >
                        Yönetici Paneline Geç
                      </div>
                      <div className="text-[10.5px] text-slate-400 truncate">
                        Çıkış yapmadan yönetim ekranına dön
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={onSwitchToAdminMode}
                    className="h-9 px-3.5 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-bold flex items-center gap-1.5 transition cursor-pointer shrink-0 whitespace-nowrap"
                  >
                    <ShieldCheck className="w-3.5 h-3.5" />
                    <span>Yönetici</span>
                  </button>
                </div>
              </section>
            )}

            {/* =================================================================
                5. OTURUM ÇIKIŞI
               ================================================================= */}
            {onSignOut && (
              <section>
                <div className="flex items-center justify-between mb-1.5 px-1">
                  <span className="text-[10.5px] font-bold uppercase tracking-wider text-rose-400">
                    Oturum
                  </span>
                </div>

                <div
                  className={`rounded-2xl border p-3.5 transition ${
                    isLight
                      ? 'bg-rose-50/70 border-rose-200/90'
                      : 'bg-rose-950/25 border-rose-500/25'
                  }`}
                >
                  {!confirmSignOut ? (
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className={iconBoxClass('rose')}>
                          <LogOut className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <div
                            className={`text-xs font-extrabold ${
                              isLight ? 'text-rose-900' : 'text-rose-200'
                            }`}
                          >
                            Oturumu Kapat
                          </div>
                          <div className="text-[10.5px] text-slate-400 truncate">
                            {currentUser?.email
                              ? `${currentUser.email} hesabından çıkış yap`
                              : 'Aktif oturumdan güvenli çıkış yap'}
                          </div>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => setConfirmSignOut(true)}
                        className="h-9 px-3.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold flex items-center gap-1.5 transition cursor-pointer shrink-0 shadow-2xs whitespace-nowrap"
                      >
                        <LogOut className="w-3.5 h-3.5" />
                        <span>Oturumu Kapat</span>
                      </button>
                    </div>
                  ) : (
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div
                          className={`text-xs font-extrabold ${
                            isLight ? 'text-rose-900' : 'text-rose-200'
                          }`}
                        >
                          Oturumdan çıkmak istediğinize emin misiniz?
                        </div>
                        <div className="text-[10.5px] text-slate-400 mt-0.5">
                          Mevcut oturumunuz kapatılacak ve giriş ekranına yönlendirileceksiniz.
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={isSigningOut}
                          onClick={() => setConfirmSignOut(false)}
                          className={`h-9 px-3 rounded-xl border text-xs font-bold transition cursor-pointer disabled:opacity-50 ${
                            isLight
                              ? 'bg-white hover:bg-slate-100 border-slate-300 text-slate-700'
                              : 'bg-slate-900 hover:bg-slate-800 border-slate-700 text-slate-200'
                          }`}
                        >
                          Vazgeç
                        </button>
                        <button
                          type="button"
                          disabled={isSigningOut}
                          onClick={async () => {
                            setIsSigningOut(true);
                            try {
                              await onSignOut();
                            } finally {
                              setIsSigningOut(false);
                              setConfirmSignOut(false);
                            }
                          }}
                          className="h-9 px-3.5 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-60 text-white text-xs font-bold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap"
                        >
                          {isSigningOut ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <LogOut className="w-3.5 h-3.5" />
                          )}
                          <span>{isSigningOut ? 'Çıkış Yapılıyor...' : 'Evet, Çıkış Yap'}</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </section>
            )}
          </div>
        );
      })()}

      {/* =====================================================================
          SUB-PAGE 0: PROFİL BİLGİLERİM (TEKİL DOĞRULANMIŞ PERSONEL PROFİLİ)
         ===================================================================== */}
      {activePage === 'profiles' && activeProfile && (
        <div className="flex flex-col gap-4 pb-6 animate-fade-in">
          {/* Verified Login Identity Summary (Read-only from Login Screen) */}
          <div
            className={`p-4 rounded-2xl border flex flex-col gap-3 ${
              isLight
                ? 'bg-white border-slate-200/85 shadow-2xs'
                : 'bg-slate-900/55 border-slate-800/85'
            }`}
          >
            <div className="flex items-center gap-3">
              <div
                className={`w-12 h-12 rounded-2xl font-black text-base flex items-center justify-center shrink-0 shadow-xs ${
                  PROFILE_AVATAR_BG[profileColorDraft]
                }`}
              >
                {(settings.activeWorkerName || activeProfile.name || 'P')
                  .trim()
                  .slice(0, 2)
                  .toLocaleUpperCase('tr-TR')}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-sm font-extrabold truncate">
                    {settings.activeWorkerName || activeProfile.name}
                  </span>
                  <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-emerald-500">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    Doğrulandı
                  </span>
                </div>
                <div className="text-[11px] text-slate-400 truncate mt-0.5">
                  {activeUnit?.name || settings.activeUnitName || 'Kurum Kaydı'} ·{' '}
                  <strong className="text-emerald-500">{activeGroupName}</strong>
                </div>
              </div>
            </div>

            <div className={`pt-2 border-t text-xs space-y-2 ${isLight ? 'border-slate-100' : 'border-slate-800/80'}`}>
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-400">İl / Kurum</span>
                <span className="font-bold text-right truncate">
                  {activeUnit?.city || settings.weatherCity || '—'} ·{' '}
                  {activeUnit?.name || settings.activeUnitName || '—'}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-400">Nöbet Grubu</span>
                <span className="font-bold text-emerald-500">{activeGroupName}</span>
              </div>
              {currentUser?.email && (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-400">Google Hesabı</span>
                  <span className="font-semibold truncate max-w-[200px]">{currentUser.email}</span>
                </div>
              )}
            </div>
          </div>

          {/* Optional Personal Display Preferences (Unvan & Renk) */}
          <div
            className={`p-4 rounded-2xl border flex flex-col gap-3.5 ${
              isLight
                ? 'bg-white border-slate-200/85 shadow-2xs'
                : 'bg-slate-900/55 border-slate-800/85'
            }`}
          >
            <div>
              <label className="text-[11px] font-bold text-slate-400 block mb-1.5">
                Unvan / Görev
              </label>
              <input
                type="text"
                list="settings-worker-role-presets"
                value={profileRoleDraft}
                onChange={(e) => setProfileRoleDraft(e.target.value)}
                placeholder="Örn: Çağrı Karşılama Personeli, Grup Sorumlusu, Teknik Personel..."
                className={`w-full px-3 py-2 rounded-xl text-xs font-semibold border outline-none ${inputClass}`}
              />
              <datalist id="settings-worker-role-presets">
                {PERSONNEL_ROLE_PRESETS.map((item) => (
                  <option key={item} value={item} />
                ))}
              </datalist>
            </div>

            <div>
              <label className="text-[11px] font-bold text-slate-400 block mb-1.5">
                Profil Rengi
              </label>
              <div className="flex items-center gap-2.5">
                {AVATAR_COLORS.map((col) => {
                  const isSel = profileColorDraft === col;
                  return (
                    <button
                      key={col}
                      type="button"
                      onClick={() => setProfileColorDraft(col)}
                      aria-label={`Profil rengi: ${col}`}
                      aria-pressed={isSel}
                      className={`w-8 h-8 rounded-full flex items-center justify-center transition cursor-pointer ${
                        PROFILE_AVATAR_BG[col]
                      } ${
                        isSel
                          ? 'ring-2 ring-offset-2 ring-emerald-400 scale-110'
                          : 'opacity-60 hover:opacity-100'
                      }`}
                    >
                      {isSel && <Check className="w-4 h-4" aria-hidden="true" />}
                    </button>
                  );
                })}
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                onSaveProfile(
                  {
                    ...activeProfile,
                    role: profileRoleDraft.trim() || '112 AÇM Personeli',
                    avatarColor: profileColorDraft,
                  },
                  undefined,
                  true
                );
                showTemporaryFeedback('Profil bilgileri güncellendi ✓');
                setActivePage('main');
              }}
              className="w-full py-2.5 rounded-xl text-xs font-extrabold bg-emerald-600 hover:bg-emerald-500 text-white transition cursor-pointer shadow-xs"
            >
              Değişiklikleri Kaydet
            </button>
          </div>
        </div>
      )}

      {/* =====================================================================
          SUB-PAGE 4: BECAYİŞ VE NOTLAR
         ===================================================================== */}
      {activePage === 'notes' && (() => {
        return (
        <div className="flex flex-col gap-4 pb-4 animate-fade-in">
          <div className="flex items-center gap-1">
            {[
              { id: 'list' as const, label: `Kayıtlar (${groupedNotes.length})` },
              { id: 'add' as const, label: 'Yeni Ekle' },
              ...(isAdminMode
                ? [{ id: 'chain' as const, label: `Referanslar (${refHistory.length})` }]
                : []),
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setNotesTab(t.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  notesTab === t.id ? primaryBtnClass : secondaryBtnClass
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {notesTab === 'list' && (
            <div className={listDivideClass}>
              {groupedNotes.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-400">
                  Henüz kayıtlı becayiş veya not bulunmuyor.
                </div>
              ) : (
                groupedNotes.map((grp) => {
                  const hasCloudNote = grp.items.some((it) => Boolean(it.cloudNoteId));
                  const attachedItem = grp.items.find((it) =>
                    Boolean(it.attachmentDataUrl || it.attachmentStoragePath)
                  );
                  return (
                    <div key={grp.key} className="py-3 flex items-center justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-xs font-bold font-mono tabular-nums">
                            {grp.startDate === grp.endDate
                              ? trDateFormatter(grp.startDate)
                              : `${trDateFormatter(grp.startDate)} – ${trDateFormatter(grp.endDate)}`}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="text-xs font-bold text-emerald-500">
                            {grp.dayCount} Gün
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="text-xs font-bold text-sky-500">{grp.type}</span>
                          {grp.swapWithPerson && (
                            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-emerald-500/15 text-emerald-400">
                              🔄 {grp.personName ? `${grp.personName} ⇄ ` : ''}
                              {grp.swapWithPerson}
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-slate-400 mt-0.5 truncate">{grp.desc}</div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {(attachedItem?.attachmentDataUrl ||
                          attachedItem?.attachmentStoragePath) && (
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                const resolvedUrl =
                                  attachedItem.attachmentDataUrl ||
                                  (await resolvePrivateAttachmentDownloadUrl(
                                    attachedItem.attachmentStoragePath
                                  ));
                                if (!resolvedUrl) {
                                  showTemporaryFeedback(
                                    'Ek dosya açılamadı veya erişim yetkiniz yok'
                                  );
                                  return;
                                }
                                setPreviewDoc({
                                  title: `${grp.personName || 'Personel'} · Rapor Fotoğrafı`,
                                  fileName: attachedItem.attachmentName || 'rapor_fotografi.jpg',
                                  mimeType: attachedItem.attachmentType || 'image/jpeg',
                                  dataUrl: resolvedUrl,
                                });
                              } catch {
                                showTemporaryFeedback('Ek dosya yüklenirken hata oluştu');
                              }
                            }}
                            className="px-2 py-1 rounded-lg bg-purple-600/20 hover:bg-purple-600/35 border border-purple-500/40 text-purple-400 text-[10.5px] font-bold flex items-center gap-1 transition cursor-pointer"
                            title="Rapor Fotoğrafını Görüntüle"
                          >
                            <Eye className="w-3 h-3" />
                            <span>Rapor</span>
                          </button>
                        )}
                        {!hasCloudNote && (
                          <button
                            type="button"
                            onClick={() => {
                              const removeIds = new Set(grp.items.map((it) => it.id));
                              const updated = notes.filter((it) => !removeIds.has(it.id));
                              onSaveNotes(updated, refHistory);
                              showTemporaryFeedback('Silindi');
                            }}
                            className="p-1.5 text-slate-400 hover:text-rose-500 transition cursor-pointer"
                            title={grp.dayCount > 1 ? `${grp.dayCount} Günlük Kaydı Sil` : 'Kaydı Sil'}
                            aria-label={grp.dayCount > 1 ? `${grp.dayCount} Günlük Kaydı Sil` : 'Kaydı Sil'}
                          >
                            <Trash2 className="w-4 h-4" aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}

          {notesTab === 'add' && (
            <div className="flex flex-col gap-3.5">
              {/* Hızlı Kayıt Türü Seçici — İzin kategorileri tek tek ayrıldı, yönetici işlemleri sadece yöneticide */}
              <div className="flex flex-col gap-1.5">
                <label className="text-[11px] font-semibold text-slate-400">
                  Hızlı Talep / Kayıt Türü Seçimi
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                  {(
                    [
                      {
                        sub: 'Yıllık İzin' as LeaveSubType,
                        label: 'Yıllık İzin',
                        activeCls: 'bg-purple-600 border-purple-400 text-white',
                      },
                      {
                        sub: 'Mazeret İzni' as LeaveSubType,
                        label: 'Mazeret İzni',
                        activeCls: 'bg-indigo-600 border-indigo-400 text-white',
                      },
                      {
                        sub: 'İdari İzin' as LeaveSubType,
                        label: 'İdari İzin',
                        activeCls: 'bg-fuchsia-600 border-fuchsia-400 text-white',
                      },
                      {
                        sub: 'Ücretsiz İzin' as LeaveSubType,
                        label: 'Ücretsiz İzin',
                        activeCls: 'bg-violet-600 border-violet-400 text-white',
                      },
                      {
                        sub: 'Raporlu' as LeaveSubType,
                        label: 'Raporlu',
                        activeCls: 'bg-rose-600 border-rose-400 text-white',
                      },
                    ] as const
                  ).map((item) => {
                    const active =
                      noteType === item.sub ||
                      (noteType === 'İzin / Rapor' && leaveSubType === item.sub);
                    return (
                      <button
                        key={item.sub}
                        type="button"
                        onClick={() => {
                          setLeaveSubType(item.sub);
                          setNoteType(item.sub);
                        }}
                        className={`px-2.5 py-2 rounded-xl text-xs font-extrabold border transition cursor-pointer ${
                          active ? item.activeCls : secondaryBtnClass
                        }`}
                      >
                        {item.label}
                      </button>
                    );
                  })}

                  <button
                    type="button"
                    onClick={() => setNoteType('Nöbet Değişimi')}
                    className={`px-2.5 py-2 rounded-xl text-xs font-extrabold border transition cursor-pointer ${
                      noteType === 'Nöbet Değişimi' ? primaryBtnClass : secondaryBtnClass
                    }`}
                  >
                    Nöbet Değişimi
                  </button>

                  {isAdminMode && (
                    <>
                      <button
                        type="button"
                        onClick={() => setNoteType('İcap Nöbeti')}
                        className={`px-2.5 py-2 rounded-xl text-xs font-extrabold border transition cursor-pointer ${
                          noteType === 'İcap Nöbeti'
                            ? 'bg-[#fef08a] border-amber-500 text-slate-950'
                            : secondaryBtnClass
                        }`}
                      >
                        İcap Nöbeti (S/A)
                      </button>

                      <button
                        type="button"
                        onClick={() => setNoteType('24 Saat Nöbet')}
                        className={`px-2.5 py-2 rounded-xl text-xs font-extrabold border transition cursor-pointer ${
                          noteType === '24 Saat Nöbet'
                            ? 'bg-orange-500 border-orange-300 text-white'
                            : secondaryBtnClass
                        }`}
                      >
                        24 Saat Nöbet
                      </button>

                      <button
                        type="button"
                        onClick={() => setNoteType('Ek Nöbet')}
                        className={`px-2.5 py-2 rounded-xl text-xs font-extrabold border transition cursor-pointer ${
                          noteType === 'Ek Nöbet'
                            ? 'bg-sky-600 border-sky-400 text-white'
                            : secondaryBtnClass
                        }`}
                      >
                        Ek Nöbet
                      </button>
                    </>
                  )}

                  <button
                    type="button"
                    onClick={() => setNoteType('Görevlendirme')}
                    className={`px-2.5 py-2 rounded-xl text-xs font-extrabold border transition cursor-pointer ${
                      noteType === 'Görevlendirme'
                        ? 'bg-teal-600 border-teal-400 text-white'
                        : secondaryBtnClass
                    }`}
                  >
                    Görevlendirme
                  </button>

                  <button
                    type="button"
                    onClick={() => setNoteType('Not')}
                    className={`px-2.5 py-2 rounded-xl text-xs font-extrabold border transition cursor-pointer ${
                      noteType === 'Not' || noteType === 'Diğer'
                        ? primaryBtnClass
                        : secondaryBtnClass
                    }`}
                  >
                    Not / Diğer
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="text-[11px] text-slate-400 mb-1 block">
                    {noteType === 'Nöbet Değişimi'
                      ? 'Devredilen Nöbet Tarihi'
                      : isMultiDayNoteType(noteType)
                      ? 'Başlangıç Tarihi'
                      : 'Tarih'}
                  </label>
                  <input
                    type="date"
                    value={noteDate}
                    onChange={(e) => setNoteDate(e.target.value)}
                    className={`w-full p-2 rounded-lg text-xs font-semibold border outline-none ${inputClass}`}
                  />
                </div>
                <div>
                  <label className="text-[11px] text-slate-400 mb-1 block">Tür (Tüm Seçenekler)</label>
                  <select
                    value={noteType === 'İzin / Rapor' ? leaveSubType : noteType}
                    onChange={(e) => {
                      const val = e.target.value;
                      setNoteType(val);
                      if (
                        val === 'Yıllık İzin' ||
                        val === 'İdari İzin' ||
                        val === 'Mazeret İzni' ||
                        val === 'Ücretsiz İzin' ||
                        val === 'Raporlu'
                      ) {
                        setLeaveSubType(val);
                      }
                    }}
                    className={`w-full p-2 rounded-lg text-xs font-semibold border outline-none ${inputClass}`}
                  >
                    {NOTE_TYPES.filter((t) => {
                      if (t === 'İzin / Rapor') return false;
                      if (
                        !isAdminMode &&
                        (t === 'İcap Nöbeti' ||
                          t === '24 Saat Nöbet' ||
                          t === 'Ek Nöbet' ||
                          t === 'Nöbet Boşa Çıkarma')
                      ) {
                        return false;
                      }
                      return true;
                    }).map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Çok Günlü Bitiş Tarihi & Vardiya Seçimi (İzin / İcap / 24 Saat / Ek Nöbet / Görevlendirme) */}
              {isMultiDayNoteType(noteType) && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="text-[11px] text-slate-400 flex items-center justify-between gap-1 mb-1">
                      <span>Bitiş Tarihi (Çok Günlü İse)</span>
                      {noteEndDate && noteEndDate >= noteDate && (
                        <span className="px-1.5 py-0.5 rounded-md bg-purple-500/20 text-purple-400 text-[10px] font-extrabold">
                          {countInclusiveDays(noteDate, noteEndDate)} Gün
                        </span>
                      )}
                    </label>
                    <input
                      type="date"
                      min={noteDate}
                      value={noteEndDate}
                      onChange={(e) => setNoteEndDate(e.target.value)}
                      className={`w-full p-2 rounded-lg text-xs font-semibold border outline-none ${inputClass}`}
                    />
                  </div>

                  {(noteType === 'İcap Nöbeti' || noteType === 'Ek Nöbet') && (
                    <div>
                      <label className="text-[11px] text-slate-400 mb-1 block">
                        {noteType} Vardiyası
                      </label>
                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          onClick={() => setSwapShiftType('GUNDUZ')}
                          className={`py-2 rounded-lg text-xs font-semibold cursor-pointer ${
                            swapShiftType === 'GUNDUZ'
                              ? 'bg-amber-500 text-white'
                              : secondaryBtnClass
                          }`}
                        >
                          ☀️ Gündüz
                        </button>
                        <button
                          type="button"
                          onClick={() => setSwapShiftType('AKSAM')}
                          className={`py-2 rounded-lg text-xs font-semibold cursor-pointer ${
                            swapShiftType === 'AKSAM'
                              ? 'bg-indigo-600 text-white'
                              : secondaryBtnClass
                          }`}
                        >
                          🌙 Gece
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {noteType === 'Nöbet Değişimi' && (() => {
                // Tüm gruplardaki personelleri (settings + aktif kurum birimi + profil kilitleri) topla
                const totalGroups = Math.max(
                  settings.numGroups || 0,
                  activeUnit?.numGroups || 0,
                  settings.groupMembers?.length || 0,
                  activeUnit?.groupMembers?.length || 0
                );
                const allGroups: Array<{ groupIdx: number; groupName: string; people: string[] }> =
                  [];
                for (let g = 0; g < totalGroups; g++) {
                  const gName =
                    settings.groupNames?.[g] || activeUnit?.groupNames?.[g] || `${g + 1}. Grup`;
                  const combinedRaw = [
                    settings.groupMembers?.[g] || '',
                    activeUnit?.groupMembers?.[g] || '',
                  ]
                    .filter(Boolean)
                    .join(',');
                  const seen: string[] = [];
                  combinedRaw
                    .split(/[,;\n]+/)
                    .map((p) => formatTitleCaseTR(p))
                    .filter(Boolean)
                    .forEach((name) => {
                      if (!seen.some((existing) => isSamePersonNameTR(existing, name))) {
                        seen.push(name);
                      }
                    });
                  (activeUnitProfileLocks || []).forEach((lock) => {
                    if (lock.groupIdx === g && lock.personName?.trim()) {
                      const formatted = formatTitleCaseTR(lock.personName);
                      if (
                        formatted &&
                        !seen.some((existing) => isSamePersonNameTR(existing, formatted))
                      ) {
                        seen.push(formatted);
                      }
                    }
                  });
                  allGroups.push({ groupIdx: g, groupName: gName, people: seen });
                }

                // Karşılık gününde nöbetçi olan hedef grubu bul
                let targetGroupIdx: number | null = null;
                let targetGroupTitle = '';
                if (refHistory.length > 0 && swapTargetDate) {
                  for (let g = 0; g < settings.numGroups; g++) {
                    const gInfo = querySingleDayForGroup(swapTargetDate, g, settings, refHistory, []);
                    const matched = settings.is24HourSystem
                      ? Boolean(gInfo.dayShift || gInfo.nightShift)
                      : swapShiftType === 'GUNDUZ'
                      ? Boolean(gInfo.dayShift)
                      : Boolean(gInfo.nightShift);
                    if (matched) {
                      targetGroupIdx = g;
                      targetGroupTitle = settings.groupNames[g] || `${g + 1}. Grup`;
                      break;
                    }
                  }
                }

                const groupsWithPeople = allGroups.filter((g) => g.people.length > 0);
                const orderedGroups =
                  targetGroupIdx !== null
                    ? [
                        ...groupsWithPeople.filter((g) => g.groupIdx === targetGroupIdx),
                        ...groupsWithPeople.filter((g) => g.groupIdx !== targetGroupIdx),
                      ]
                    : groupsWithPeople;

                const allCandidates = orderedGroups.flatMap((g) =>
                  g.people.map((name) => ({ name, groupIdx: g.groupIdx, groupName: g.groupName }))
                );
                const selectedPartnerMeta = swapWithPerson.trim()
                  ? allCandidates.find((c) => isSamePersonNameTR(c.name, swapWithPerson)) || null
                  : null;

                const baseCandidates =
                  swapGroupFilter === 'ALL'
                    ? allCandidates
                    : allCandidates.filter((c) => c.groupIdx === swapGroupFilter);
                const queryTR = swapWithPerson.trim().toLocaleLowerCase('tr-TR');
                const visibleCandidates =
                  !queryTR || Boolean(selectedPartnerMeta)
                    ? baseCandidates
                    : baseCandidates.filter(
                        (c) =>
                          c.name.toLocaleLowerCase('tr-TR').includes(queryTR) ||
                          c.groupName.toLocaleLowerCase('tr-TR').includes(queryTR)
                      );

                const myGroupPeople = allGroups[activeGroupIdx]?.people || [];

                return (
                  <div
                    className={`p-3 rounded-xl border flex flex-col gap-3 ${
                      isLight
                        ? 'bg-slate-50 border-slate-200/80'
                        : 'bg-slate-900/50 border-slate-800'
                    }`}
                  >
                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="text-[11px] text-slate-400 mb-1 block">
                          Karşılık Tarihi
                        </label>
                        <input
                          type="date"
                          value={swapTargetDate}
                          onChange={(e) => setSwapTargetDate(e.target.value)}
                          className={`w-full p-2 rounded-lg text-xs font-semibold border outline-none ${inputClass}`}
                        />
                      </div>
                      <div>
                        <label className="text-[11px] text-slate-400 mb-1 block">Vardiya</label>
                        <div className="grid grid-cols-2 gap-1.5">
                          <button
                            type="button"
                            onClick={() => setSwapShiftType('GUNDUZ')}
                            className={`py-2 rounded-lg text-xs font-semibold cursor-pointer ${
                              swapShiftType === 'GUNDUZ'
                                ? 'bg-amber-500 text-white'
                                : secondaryBtnClass
                            }`}
                          >
                            ☀️ Gündüz
                          </button>
                          <button
                            type="button"
                            onClick={() => setSwapShiftType('AKSAM')}
                            className={`py-2 rounded-lg text-xs font-semibold cursor-pointer ${
                              swapShiftType === 'AKSAM'
                                ? 'bg-indigo-600 text-white'
                                : secondaryBtnClass
                            }`}
                          >
                            🌙 Gece
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* Nöbet Değişimi Yapılan Kişi */}
                    <div className="flex flex-col gap-2 pt-2 border-t border-slate-500/10">
                      <div className="flex items-center justify-between gap-2">
                        <label className="text-xs font-bold text-emerald-500">
                          Nöbet Değişimi Yapılan Kişi
                        </label>
                        {selectedPartnerMeta ? (
                          <span className="text-[10px] font-bold text-emerald-400">
                            ✓ {selectedPartnerMeta.groupName}
                          </span>
                        ) : targetGroupTitle ? (
                          <span className="text-[10px] font-semibold text-slate-400">
                            Hedef Gün: {targetGroupTitle}
                          </span>
                        ) : null}
                      </div>

                      {orderedGroups.length > 0 && (
                        <select
                          value={selectedPartnerMeta ? selectedPartnerMeta.name : ''}
                          onChange={(e) => {
                            if (e.target.value) setSwapWithPerson(e.target.value);
                          }}
                          className={`w-full p-2 rounded-lg text-xs font-bold border outline-none cursor-pointer ${inputClass}`}
                        >
                          <option value="">Tüm personellerden seçin...</option>
                          {orderedGroups.map((grp) => (
                            <optgroup
                              key={`st-swap-grp-${grp.groupIdx}`}
                              label={
                                targetGroupIdx === grp.groupIdx
                                  ? `★ ${grp.groupName} (Hedef Gün Nöbetçi)`
                                  : grp.groupName
                              }
                            >
                              {grp.people.map((person) => (
                                <option key={`st-swap-opt-${grp.groupIdx}-${person}`} value={person}>
                                  {person} ({grp.groupName})
                                </option>
                              ))}
                            </optgroup>
                          ))}
                        </select>
                      )}

                      <input
                        type="text"
                        value={swapWithPerson}
                        onChange={(e) => setSwapWithPerson(e.target.value)}
                        placeholder="İsim ara veya manuel yaz (Örn: Ahmet Yılmaz)..."
                        className={`w-full p-2 rounded-lg text-xs font-semibold border outline-none ${inputClass}`}
                      />

                      {orderedGroups.length > 0 && (
                        <div className="flex flex-col gap-1.5">
                          <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
                            <button
                              type="button"
                              onClick={() => setSwapGroupFilter('ALL')}
                              className={`px-2 py-0.5 rounded-md text-[10px] font-bold shrink-0 transition cursor-pointer ${
                                swapGroupFilter === 'ALL'
                                  ? 'bg-emerald-600 text-white'
                                  : secondaryBtnClass
                              }`}
                            >
                              Tümü ({allCandidates.length})
                            </button>
                            {orderedGroups.map((grp) => (
                              <button
                                key={`st-tab-${grp.groupIdx}`}
                                type="button"
                                onClick={() => setSwapGroupFilter(grp.groupIdx)}
                                className={`px-2 py-0.5 rounded-md text-[10px] font-bold shrink-0 transition cursor-pointer ${
                                  swapGroupFilter === grp.groupIdx
                                    ? 'bg-emerald-600 text-white'
                                    : secondaryBtnClass
                                }`}
                              >
                                {targetGroupIdx === grp.groupIdx ? '★ ' : ''}
                                {grp.groupName}
                              </button>
                            ))}
                          </div>
                          {visibleCandidates.length > 0 && (
                            <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto pt-0.5">
                              {visibleCandidates.map((cand) => {
                                const isSel = isSamePersonNameTR(swapWithPerson, cand.name);
                                return (
                                  <button
                                    key={`st-chip-${cand.groupIdx}-${cand.name}`}
                                    type="button"
                                    onClick={() => setSwapWithPerson(cand.name)}
                                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer flex items-center gap-1 ${
                                      isSel
                                        ? 'bg-emerald-600 text-white'
                                        : secondaryBtnClass
                                    }`}
                                  >
                                    <span>{cand.name}</span>
                                    {swapGroupFilter === 'ALL' && (
                                      <span
                                        className={`text-[9.5px] font-semibold ${
                                          isSel ? 'text-emerald-100' : 'text-slate-400'
                                        }`}
                                      >
                                        · {cand.groupName}
                                      </span>
                                    )}
                                  </button>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Kendi Grubumdan Değişen Personel */}
                    <div className="flex flex-col gap-1.5 pt-2 border-t border-slate-500/10">
                      <label className="text-[11px] font-semibold text-slate-400">
                        Kendi Grubunuzdan Değişen Personel (Sizin İsminiz)
                      </label>
                      <input
                        type="text"
                        value={swapMyPerson}
                        onChange={(e) => setSwapMyPerson(e.target.value)}
                        placeholder="Kendi isminiz (Örn: Tufan Uysal)..."
                        className={`w-full p-2 rounded-lg text-xs font-semibold border outline-none ${inputClass}`}
                      />
                      {myGroupPeople.length > 1 && (
                        <div className="flex flex-wrap gap-1.5 pt-0.5">
                          {myGroupPeople.map((person) => {
                            const isSel =
                              swapMyPerson.trim().toLocaleLowerCase('tr-TR') ===
                              person.toLocaleLowerCase('tr-TR');
                            return (
                              <button
                                key={person}
                                type="button"
                                onClick={() => setSwapMyPerson(person)}
                                className={`px-2 py-0.5 rounded-lg text-[10.5px] font-semibold transition cursor-pointer ${
                                  isSel ? 'bg-sky-600 text-white' : secondaryBtnClass
                                }`}
                              >
                                {person}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })()}

              {(noteType === 'Raporlu' ||
                (noteType === 'İzin / Rapor' && leaveSubType === 'Raporlu')) && (
                <ReportPhotoUploadBox
                  value={reportPhoto}
                  onChange={setReportPhoto}
                  isLight={isLight}
                  compact
                />
              )}

              <div>
                <label className="text-[11px] text-slate-400 mb-1 block">Açıklama</label>
                <input
                  type="text"
                  placeholder="İsteğe bağlı not..."
                  value={noteDesc}
                  onChange={(e) => setNoteDesc(e.target.value)}
                  className={`w-full p-2 rounded-lg text-xs border outline-none ${inputClass}`}
                />
              </div>

              {isAdminMode && (
                <>
                  <div className="py-2 flex items-center justify-between border-t border-slate-500/10">
                    <span className="text-xs font-medium">Yeni Referans Başlangıcı</span>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={isNewRef}
                      aria-label="Yeni Referans Başlangıcı"
                      onClick={() => setIsNewRef(!isNewRef)}
                      className={`w-10 h-5.5 rounded-full transition-colors p-0.5 cursor-pointer flex items-center ${
                        isNewRef
                          ? 'bg-sky-500 justify-end'
                          : isLight
                          ? 'bg-slate-300 justify-start'
                          : 'bg-slate-700 justify-start'
                      }`}
                    >
                      <span className="w-4.5 h-4.5 rounded-full bg-white shadow-xs" />
                    </button>
                  </div>

                  {isNewRef && (
                    <div className="grid grid-cols-2 gap-2">
                      <select
                        value={newRefGroup}
                        onChange={(e) => setNewRefGroup(parseInt(e.target.value, 10))}
                        className={`p-2 rounded-lg text-xs font-semibold border outline-none ${inputClass}`}
                      >
                        {Array.from({ length: settings.numGroups }, (_, i) => {
                          const firstMember = (settings.groupMembers[i] || '')
                            .split(/[,;\n]+/)
                            .map((s) => s.trim())
                            .filter(Boolean)[0];
                          const gLabel = settings.groupNames[i] || `${i + 1}. Grup`;
                          return (
                            <option key={i} value={i}>
                              {isSecurityNwhMode(settings) && firstMember
                                ? `${firstMember} (${gLabel})`
                                : gLabel}
                            </option>
                          );
                        })}
                      </select>
                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          disabled={
                            isSecurityNwhMode(settings) &&
                            Boolean(noteDate) &&
                            !isWeekendOrOfficialHoliday(noteDate)
                          }
                          onClick={() => setNewRefShiftType('GUNDUZ')}
                          className={`py-2 rounded-lg text-xs font-semibold cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                            newRefShiftType === 'GUNDUZ' &&
                            !(
                              isSecurityNwhMode(settings) &&
                              Boolean(noteDate) &&
                              !isWeekendOrOfficialHoliday(noteDate)
                            )
                              ? 'bg-amber-500 text-white'
                              : secondaryBtnClass
                          }`}
                        >
                          Gündüz
                        </button>
                        <button
                          type="button"
                          onClick={() => setNewRefShiftType('AKSAM')}
                          className={`py-2 rounded-lg text-xs font-semibold cursor-pointer ${
                            newRefShiftType === 'AKSAM' ||
                            (isSecurityNwhMode(settings) &&
                              Boolean(noteDate) &&
                              !isWeekendOrOfficialHoliday(noteDate))
                              ? 'bg-indigo-600 text-white'
                              : secondaryBtnClass
                          }`}
                        >
                          Gece
                        </button>
                      </div>
                    </div>
                  )}
                </>
              )}

              {!isAdminMode && activeUnit && (
                <div
                  className={`p-3 rounded-xl border flex items-center justify-between gap-3 ${
                    isLight
                      ? 'bg-emerald-50/70 border-emerald-200/80'
                      : 'bg-emerald-950/25 border-emerald-500/30'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-emerald-500">
                      Yönetici Onayına Gönder ({activeUnit.name})
                    </div>
                    <div className="text-[10.5px] text-slate-400">
                      {personnelPreview ? 'Vekâleten izin talebi gerekçe ve onayınızla GS’ye iletilir.' : 'Açık olduğunda izin/değişim talebiniz resmi kurum çizelgesi için yönetici onayına iletilir. Kapatırsanız yalnızca kişisel takviminize kaydedilir.'}
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    disabled={personnelPreview}
                    aria-checked={sendForAdminApproval}
                    aria-label="Yönetici Onayına Gönder"
                    onClick={() => setSendForAdminApproval(!sendForAdminApproval)}
                    className={`w-10 h-5.5 rounded-full transition-colors p-0.5 cursor-pointer flex items-center shrink-0 ${
                      sendForAdminApproval
                        ? 'bg-emerald-500 justify-end'
                        : isLight
                        ? 'bg-slate-300 justify-start'
                        : 'bg-slate-700 justify-start'
                    }`}
                  >
                    <span className="w-4.5 h-4.5 rounded-full bg-white shadow-xs" />
                  </button>
                </div>
              )}

              <button
                type="button"
                disabled={submittingNoteApproval}
                onClick={() => void handleSaveNote()}
                className={`w-full py-2.5 rounded-xl text-xs font-bold transition cursor-pointer disabled:opacity-50 ${primaryBtnClass}`}
              >
                {submittingNoteApproval
                  ? 'İşleniyor...'
                  : !isAdminMode && activeUnit && sendForAdminApproval
                  ? 'Yönetici Onayına Gönder'
                  : 'Kaydet'}
              </button>
            </div>
          )}

          {isAdminMode && notesTab === 'chain' && (
            <div className={listDivideClass}>
              {refHistory.map((r, idx) => (
                <div key={idx} className="py-3 flex items-center justify-between text-xs">
                  <div>
                    <div className="font-bold">
                      {settings.groupNames[r.myGroupIdx] || `${r.myGroupIdx + 1}. Grup`} ·{' '}
                      {r.refType === 'GUNDUZ' ? 'Gündüz' : 'Gece'}
                    </div>
                    <div className="text-[11px] text-slate-400">
                      {trDateFormatter(r.refDate)}
                    </div>
                  </div>
                  {idx > 0 ? (
                    <button
                      type="button"
                      onClick={() => {
                        onDeleteRef(idx);
                        showTemporaryFeedback('Kaldırıldı');
                      }}
                      className="text-xs font-semibold text-rose-500 cursor-pointer"
                    >
                      Sil
                    </button>
                  ) : (
                    <span className="text-[11px] text-slate-400">Ana Referans</span>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
        );
      })()}

      {/* =====================================================================
          SUB-PAGE 5: YEDEKLEME VE VERİ YÖNETİMİ
         ===================================================================== */}
      {activePage === 'backup' && (
        <div className="flex flex-col gap-4 pb-4 animate-fade-in">
          {/* Cloud Resync Card */}
          {onResyncFromServer && (
            <div
              className={`p-4 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                isLight
                  ? 'bg-white border-slate-200/85 shadow-2xs'
                  : 'bg-slate-900/55 border-slate-800/85'
              }`}
            >
              <div className="min-w-0">
                <div className="text-xs font-extrabold flex items-center gap-1.5">
                  <RefreshCw className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                  <span>Sunucu Senkronizasyonu</span>
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5">
                  Buluttaki güncel kurum, vardiya, izin ve duyuru verilerini cihaza yeniden çekin.
                </div>
              </div>
              <button
                type="button"
                disabled={isResyncingServer}
                onClick={async () => {
                  setIsResyncingServer(true);
                  try {
                    await onResyncFromServer();
                    showTemporaryFeedback('Sunucu verileri yenilendi');
                  } finally {
                    setIsResyncingServer(false);
                  }
                }}
                className="h-10 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-bold inline-flex items-center justify-center gap-2 transition cursor-pointer shrink-0 whitespace-nowrap"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isResyncingServer ? 'animate-spin' : ''}`} />
                <span>{isResyncingServer ? 'Yenileniyor...' : 'Şimdi Senkronize Et'}</span>
              </button>
            </div>
          )}

          {/* Export / Download & Copy JSON Backup */}
          <div
            className={`p-4 rounded-2xl border flex flex-col gap-3 ${
              isLight
                ? 'bg-white border-slate-200/85 shadow-2xs'
                : 'bg-slate-900/55 border-slate-800/85'
            }`}
          >
            <div>
              <div className="text-xs font-extrabold">Veri Dışa Aktarma (JSON Yedek)</div>
              <div className="text-[11px] text-slate-400 mt-0.5">
                Vardiya ayarlarınızı, referans geçmişinizi ve takvim notlarınızı yedek dosyası olarak kaydedin veya panoya kopyalayın.
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                onClick={handleDownloadBackup}
                className="h-10 px-3.5 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-bold flex items-center justify-center gap-2 cursor-pointer transition"
              >
                <Download className="w-4 h-4 shrink-0" />
                <span>JSON Dosyası İndir</span>
              </button>
              <button
                type="button"
                onClick={handleCopyBackup}
                className={`h-10 px-3.5 rounded-xl text-xs font-bold flex items-center justify-center gap-2 cursor-pointer transition ${secondaryBtnClass}`}
              >
                <Copy className="w-4 h-4 shrink-0" />
                <span>Panoya Kopyala</span>
              </button>
            </div>
          </div>

          {/* Import / Restore Backup */}
          <div
            className={`p-4 rounded-2xl border flex flex-col gap-3 ${
              isLight
                ? 'bg-white border-slate-200/85 shadow-2xs'
                : 'bg-slate-900/55 border-slate-800/85'
            }`}
          >
            <div>
              <div className="text-xs font-extrabold">Yedekten Geri Yükle</div>
              <div className="text-[11px] text-slate-400 mt-0.5">
                Daha önce aldığınız JSON yedek dosyasını seçerek veya içeriğini yapıştırarak ayarlarınızı geri yükleyin.
              </div>
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                const reader = new FileReader();
                reader.onload = (ev) => {
                  const content = String(ev.target?.result || '');
                  if (content) applyBackupPayload(content);
                };
                reader.readAsText(file);
              }}
            />

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className={`flex-1 h-10 px-3.5 rounded-xl text-xs font-bold flex items-center justify-center gap-2 cursor-pointer transition ${secondaryBtnClass}`}
              >
                <Upload className="w-4 h-4 text-orange-500 shrink-0" />
                <span>JSON Yedek Dosyası Seç</span>
              </button>
              <button
                type="button"
                onClick={() => setShowJsonPasteRestore((v) => !v)}
                className={`h-10 px-3.5 rounded-xl text-xs font-semibold cursor-pointer transition ${secondaryBtnClass}`}
              >
                {showJsonPasteRestore ? 'Metin Alanını Gizle' : 'JSON Metni Yapıştır'}
              </button>
            </div>

            {showJsonPasteRestore && (
              <div className="space-y-2 pt-1 animate-fade-in">
                <textarea
                  rows={4}
                  value={importJsonText}
                  onChange={(e) => setImportJsonText(e.target.value)}
                  placeholder='{"version":"2.1","settings":...}'
                  className={`w-full p-2.5 rounded-xl border text-xs font-mono outline-none resize-y ${inputClass}`}
                />
                <button
                  type="button"
                  disabled={!importJsonText.trim()}
                  onClick={() => applyBackupPayload(importJsonText)}
                  className="h-9 px-4 rounded-xl bg-orange-600 hover:bg-orange-500 disabled:opacity-40 text-white text-xs font-bold cursor-pointer transition"
                >
                  Yapıştırılan Yedeği Yükle
                </button>
              </div>
            )}
          </div>

          {/* Gelişmiş Veri Yönetimi (Yanlışlıkla Tıklamayı Önlemek İçin Gizli Alan) */}
          <div className="pt-1">
            <button
              type="button"
              onClick={() => setShowAdvancedResetZone((v) => !v)}
              className="w-full py-2.5 px-3 rounded-xl text-xs font-semibold text-slate-400 hover:text-slate-300 flex items-center justify-between transition cursor-pointer"
            >
              <span>Gelişmiş Cihaz Veri Yönetimi</span>
              <span>{showAdvancedResetZone ? 'Gizle ▲' : 'Göster ▼'}</span>
            </button>

            {showAdvancedResetZone && (
              <div
                className={`mt-2 p-4 rounded-2xl border flex flex-col gap-3 animate-fade-in ${
                  isLight
                    ? 'bg-rose-50/70 border-rose-200/80'
                    : 'bg-rose-950/20 border-rose-500/25'
                }`}
              >
                <div className="text-xs text-slate-400 leading-relaxed">
                  Bu işlem yalnızca bu cihazdaki yerel önbelleği ve oturum tercihlerini sıfırlar.
                  Sunucudaki kurum ve nöbet verileriniz silinmez.
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setResetConfirmChecked(false);
                    setShowResetConfirm(true);
                  }}
                  className="w-full h-10 px-3 rounded-xl text-xs font-bold border border-rose-500/40 text-rose-500 hover:bg-rose-500/10 flex items-center justify-center gap-1.5 transition cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>Cihaz Verilerini Sıfırla...</span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* =====================================================================
          SUB-PAGE 7: UYGULAMA HAKKINDA & SİSTEM DOĞRULAMA
         ===================================================================== */}
      {activePage === 'about' && (
        <div className="flex flex-col gap-3.5 pb-4 animate-fade-in text-xs">
          {/* App & Version Card */}
          <div
            className={`p-4 rounded-2xl border flex items-center justify-between gap-3 ${
              isLight
                ? 'bg-white border-slate-200/85 text-slate-900 shadow-2xs'
                : 'bg-slate-900/55 border-slate-800/85 text-white'
            }`}
          >
            <div className="flex items-center gap-3 min-w-0">
              <img
                src="/vardiya112logo.png"
                alt="Vardiya 112"
                className="w-11 h-11 rounded-2xl border border-orange-500/40 object-cover shrink-0"
              />
              <div className="min-w-0">
                <div className="font-extrabold text-sm truncate">Vardiya 112</div>
                <div className="text-slate-400 text-[11px] truncate">
                  Nöbet ve Vardiya Takip Uygulaması
                </div>
              </div>
            </div>
            <span className="px-2.5 py-1 rounded-lg text-[10px] font-extrabold bg-emerald-500/15 text-emerald-500 border border-emerald-500/25 shrink-0">
              {appUpdate?.localVersion || APP_VERSION_LABEL}
            </span>
          </div>

          {/* Server-Connected In-App Update Card */}
          {appUpdate && (
            <div
              className={`p-3.5 rounded-2xl border flex items-center justify-between gap-3 flex-wrap ${
                appUpdate.updateAvailable
                  ? isLight
                    ? 'bg-emerald-50/80 border-emerald-200 text-slate-900'
                    : 'bg-emerald-950/25 border-emerald-500/35 text-white'
                  : isLight
                  ? 'bg-white border-slate-200/85 text-slate-800'
                  : 'bg-slate-900/55 border-slate-800/85 text-white'
              }`}
            >
              <label className="flex w-full gap-2 text-xs items-center">
                <input type="checkbox" checked={appUpdate.autoDownload} onChange={e => appUpdate.setAutoDownload(e.target.checked)} />
                <span>Uygulama açıkken uyumlu güncellemeleri otomatik indir. Kurulum için onayımı bekle.
                  {appUpdate.preparation === 'downloading' && ' Arka planda indiriliyor…'}
                  {appUpdate.preparation === 'failed' && ' İndirme başarısız. Elle yeniden deneyebilirsiniz.'}
                </span>
              </label>
              <div className="min-w-0">
                <div className="text-xs font-extrabold flex items-center gap-1.5">
                  <RefreshCw
                    className={`w-3.5 h-3.5 text-emerald-500 shrink-0 ${
                      appUpdate.isChecking ? 'animate-spin' : ''
                    }`}
                  />
                  <span>
                    {appUpdate.updateAvailable
                      ? `Yeni Sürüm Hazır (${appUpdate.latestVersion})`
                      : 'Sunucu Güncelleme Durumu'}
                  </span>
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5">
                  {appUpdate.updatePhase === 'downloading'
                    ? `Güncelleme paketi indiriliyor (%${appUpdate.progressPercent})...`
                    : appUpdate.updatePhase === 'verifying'
                    ? 'SHA-256 güvenlik ve bütünlük doğrulaması yapılıyor...'
                    : appUpdate.updatePhase === 'installing'
                    ? 'Yeni sürüm kuruluyor...'
                    : appUpdate.updatePhase === 'error'
                    ? appUpdate.errorMessage || 'Güncelleme başarısız oldu.'
                    : appUpdate.updateAvailable
                    ? `${appUpdate.releaseTitle}${
                        (appUpdate.hasOtaPackage ? appUpdate.otaSizeBytes : appUpdate.apkSizeBytes)
                          ? ` • ${(
                              (appUpdate.hasOtaPackage
                                ? appUpdate.otaSizeBytes
                                : appUpdate.apkSizeBytes) /
                              (1024 * 1024)
                            ).toFixed(1)} MB`
                          : ''
                      }`
                    : `Kurulu sürüm (${appUpdate.localVersion}) sunucuyla güncel.`}
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                {appUpdate.updatePhase === 'downloading' ? (
                  <button
                    type="button"
                    onClick={() => void appUpdate.cancelDownload()}
                    className="h-8 px-3 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-extrabold inline-flex items-center gap-1.5 transition cursor-pointer"
                  >
                    <span>İptal ({appUpdate.progressPercent}%)</span>
                  </button>
                ) : (
                  appUpdate.updateAvailable && (
                    <button
                      type="button"
                      disabled={appUpdate.isApplying || appUpdate.isDownloadingApk}
                      onClick={() => void appUpdate.applyUpdate()}
                      className="h-8 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-[11px] font-extrabold inline-flex items-center gap-1.5 transition cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>
                        {appUpdate.hasOtaPackage
                          ? appUpdate.preparation === 'ready' ? 'Şimdi uygula' : 'İndir ve Güncelle'
                          : appUpdate.isNativeApk
                          ? 'APK İndir ve Kur'
                          : 'Güncelle'}
                      </span>
                    </button>
                  )
                )}
                <button
                  type="button"
                  disabled={appUpdate.isChecking}
                  onClick={async () => {
                    const res = await appUpdate.checkForUpdates({ manual: true });
                    if (res.error) {
                      onTriggerToast?.('Bağlantı Hatası', res.error);
                    } else if (res.hasUpdate) {
                      onTriggerToast?.(
                        'Yeni Güncelleme Var',
                        `${res.latestVersion} sürümü yüklenmeye hazır.`
                      );
                    } else {
                      onTriggerToast?.(
                        'Uygulama Güncel',
                        `En güncel sürümü (${appUpdate.localVersion}) kullanıyorsunuz.`
                      );
                    }
                  }}
                  className={`h-8 px-3 rounded-xl border text-[11px] font-semibold inline-flex items-center gap-1.5 transition cursor-pointer ${
                    isLight
                      ? 'bg-slate-50 hover:bg-slate-100 border-slate-300 text-slate-700'
                      : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-200'
                  }`}
                >
                  <RefreshCw
                    className={`w-3 h-3 ${appUpdate.isChecking ? 'animate-spin' : ''}`}
                  />
                  <span>{appUpdate.isChecking ? 'Kontrol...' : 'Denetle'}</span>
                </button>
              </div>
            </div>
          )}

          {/* Short Plain-Language Intro */}
          <p
            className={`p-3.5 rounded-2xl border text-[11.5px] leading-relaxed ${
              isLight
                ? 'bg-slate-50 border-slate-200/80 text-slate-600'
                : 'bg-slate-900/40 border-slate-800/80 text-slate-300'
            }`}
          >
            Nöbet usulü çalışan personelin vardiya günlerini, izinlerini, kurum duyurularını ve
            aylık nöbet çizelgelerini kolayca takip edebilmesi için hazırlanmıştır.
          </p>

          {/* Collapsible Calculation Verification Tests */}
          <div
            className={`rounded-2xl border overflow-hidden ${
              isLight
                ? 'bg-white border-slate-200/85'
                : 'bg-slate-900/55 border-slate-800/85'
            }`}
          >
            <button
              type="button"
              onClick={() => {
                if (!showDiagnosticsTests) {
                  setTestResults(runBuiltInTests());
                }
                setShowDiagnosticsTests((v) => !v);
              }}
              className="w-full p-3.5 flex items-center justify-between gap-2 text-left cursor-pointer"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <Activity className="w-4 h-4 text-orange-500 shrink-0" />
                <div className="min-w-0">
                  <div className="text-xs font-bold">Hesaplama Motoru Doğrulama</div>
                  <div className="text-[10.5px] text-slate-400 truncate">
                    {testResults.length} yerleşik nöbet döngüsü testi hazır
                  </div>
                </div>
              </div>
              <ChevronDown
                className={`w-4 h-4 text-slate-400 transition-transform ${
                  showDiagnosticsTests ? 'rotate-180' : ''
                }`}
              />
            </button>
            {showDiagnosticsTests && (
              <div
                className={`px-3.5 pb-3.5 pt-2 border-t space-y-1.5 ${
                  isLight ? 'border-slate-100' : 'border-slate-800'
                }`}
              >
                {testResults.map((line, i) => (
                  <div
                    key={i}
                    className={`text-[11px] font-mono px-2.5 py-1.5 rounded-lg ${
                      line.includes('✅') || line.includes('PASS') || line.includes('BAŞARILI')
                        ? isLight
                          ? 'bg-emerald-50 text-emerald-800'
                          : 'bg-emerald-950/35 text-emerald-300'
                        : isLight
                        ? 'bg-slate-50 text-slate-700'
                        : 'bg-slate-800/60 text-slate-300'
                    }`}
                  >
                    {line}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Simple Timeline from v1.0 to Latest */}
          <div className="flex flex-col gap-2">
            <div
              className={`px-1 text-[10.5px] font-extrabold uppercase tracking-wider ${
                isLight ? 'text-slate-500' : 'text-slate-400'
              }`}
            >
              İlk Sürümden Bugüne Neler Yapıldı?
            </div>

            {APP_RELEASE_HISTORY.map((rel) => (
              <div
                key={rel.version}
                className={`p-3.5 rounded-2xl border ${
                  rel.isLatest
                    ? isLight
                      ? 'bg-emerald-50/70 border-emerald-200 text-slate-700'
                      : 'bg-emerald-950/25 border-emerald-500/35 text-slate-200'
                    : isLight
                    ? 'bg-white border-slate-200/85 text-slate-700'
                    : 'bg-slate-900/50 border-slate-800/85 text-slate-300'
                }`}
              >
                <div className="flex items-center gap-2 mb-1.5">
                  <span
                    className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold ${
                      rel.isLatest
                        ? 'bg-emerald-600 text-white'
                        : isLight
                        ? 'bg-slate-100 text-slate-700 border border-slate-200'
                        : 'bg-slate-800 text-slate-300'
                    }`}
                  >
                    {rel.version}
                  </span>
                  <span className="text-xs font-bold">{rel.title}</span>
                </div>
                <ul className="text-[11.5px] space-y-1.5 leading-relaxed list-disc pl-4">
                  {rel.items.map((item, idx) => (
                    <li key={idx}>
                      {item.lead && <strong className="font-bold">{item.lead} </strong>}
                      {item.text}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>

          {/* Developer Card */}
          <div
            className={`p-3.5 rounded-2xl border flex items-center gap-3 ${
              isLight
                ? 'bg-white border-slate-200/85 text-slate-900 shadow-2xs'
                : 'bg-slate-900/55 border-slate-800/85 text-white'
            }`}
          >
            <div className="w-10 h-10 rounded-full overflow-hidden border-2 border-orange-500/80 bg-gradient-to-br from-orange-500 to-rose-600 shrink-0 flex items-center justify-center text-xs font-black tracking-tight text-white shadow-xs">
              112
            </div>
            <div className="min-w-0">
              <div className="font-extrabold text-xs truncate">Vardiya 112</div>
              <div className="text-slate-400 text-[11px] truncate">
                Uygulama Geliştirme Ekibi
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          SUB-PAGE: DİLEKÇELERİM (ONAYLANMIŞ RESMİ İZİN, RAPOR & DEĞİŞİM FORMLARI)
         ===================================================================== */}
      {activePage === 'petitions' && (() => {
        const filteredPetitions = approvedPetitions.filter((req) => {
          if (petitionFilter === 'LEAVE') return req.type === 'İzin / Rapor';
          if (petitionFilter === 'SWAP') return req.type === 'Nöbet Değişimi';
          return true;
        });

        return (
          <div className="flex flex-col gap-3.5 pb-8 animate-fade-in">
            {/* Kalan izin sayacı */}
            {!isPreview && <AnnualLeaveCard notes={notes} leaveRequests={approvedPetitions} isLight={isLight} />}
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="text-xs text-slate-400">
                Yalnızca kendi hesabınıza ait resmi izin, rapor ve nöbet değişimi dilekçeleriniz burada listelenir.
              </div>
              <div
                className={`inline-flex p-0.5 rounded-xl border ${
                  isLight ? 'bg-slate-100 border-slate-200' : 'bg-slate-900 border-slate-800'
                }`}
              >
                {(
                  [
                    { id: 'ALL', label: `Tümü (${approvedPetitions.length})` },
                    { id: 'LEAVE', label: 'İzin / Rapor' },
                    { id: 'SWAP', label: 'Nöbet Değişimi' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setPetitionFilter(tab.id)}
                    className={`h-7 px-2.5 rounded-lg text-[11px] font-semibold transition cursor-pointer whitespace-nowrap ${
                      petitionFilter === tab.id
                        ? 'bg-orange-600 text-white'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            {filteredPetitions.length === 0 ? (
              <div
                className={`p-6 rounded-2xl border text-center space-y-1.5 ${
                  isLight
                    ? 'bg-slate-50 border-slate-200 text-slate-600'
                    : 'bg-slate-900/55 border-slate-800 text-slate-400'
                }`}
              >
                <FileText className="w-6 h-6 mx-auto opacity-50" />
                <div className="text-xs font-extrabold">Kayıtlı Dilekçeniz Bulunmuyor</div>
                <p className="text-[11px] leading-relaxed max-w-sm mx-auto">
                  Gönderdiğiniz izin, rapor veya nöbet değişimi taleplerinin resmi dilekçeleri sadece sizin dilekçe kutunuzda saklanır.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {filteredPetitions.map((req) => {
                  const days = countInclusiveDays(req.startDate, req.endDate || req.startDate);
                  const statusLabel =
                    req.status === 'APPROVED'
                      ? 'Onaylandı'
                      : req.status === 'REJECTED'
                      ? 'Reddedildi'
                      : req.status === 'PENDING_PARTNER'
                      ? 'Karşı Personel Onayı Bekliyor'
                      : req.status === 'PENDING_GS' || req.status === 'PENDING'
                      ? 'GS Onayı Bekliyor'
                      : req.status === 'PENDING_BUREAU'
                      ? 'İdari Büro Onayı Bekliyor'
                      : 'Kurum Müdürü Onayı Bekliyor';
                  const statusColorClass =
                    req.status === 'APPROVED'
                      ? 'text-emerald-500'
                      : req.status === 'REJECTED'
                      ? 'text-rose-500'
                      : 'text-amber-500';
                  const approverParts = [
                    req.approvals?.partner?.signedBy
                      ? `Partner: ${req.approvals.partner.signedBy}`
                      : null,
                    req.approvals?.gs?.signedBy ? `GS: ${req.approvals.gs.signedBy}` : null,
                    req.approvals?.partnerGs?.approved
                      ? `Karşı GS: ${req.approvals.partnerGs.signedBy}`
                      : null,
                    req.approvals?.bureau?.signedBy
                      ? `Büro: ${req.approvals.bureau.signedBy}`
                      : null,
                    req.approvals?.director?.signedBy
                      ? `Müdür: ${req.approvals.director.signedBy}`
                      : null,
                  ].filter(Boolean);

                  return (
                    <div
                      key={req.id}
                      className={`relative p-3.5 rounded-2xl border space-y-2.5 ${
                        isLight
                          ? 'bg-white border-slate-200/90'
                          : 'bg-slate-900/60 border-slate-800/90'
                      }`}
                    >
                      {req.status === 'APPROVED' && (
                        <span
                          aria-hidden="true"
                          className={`pointer-events-none absolute right-3 bottom-3 z-10 px-2 py-1 rounded-lg border-[3px] text-[12px] font-black tracking-[0.08em] -rotate-12 opacity-90 ${
                            isLight
                              ? 'border-emerald-600 text-emerald-700'
                              : 'border-emerald-500 text-emerald-400'
                          } ${shouldAnimateApprovalStamp(req.id) ? 'approval-stamp-in' : ''}`}
                        >
                          ONAYLANDI
                        </span>
                      )}
                      <div className="flex items-start justify-between gap-2 flex-wrap">
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-xs font-extrabold">{req.type}</span>
                            <span className={`text-[11px] font-semibold ${statusColorClass}`}>
                              · {statusLabel}
                            </span>
                            {req.type === 'İzin / Rapor' && (
                              <span className="text-[11px] font-mono tabular-nums text-slate-400">
                                · {days} Gün
                              </span>
                            )}
                          </div>
                          <div className="text-xs font-mono tabular-nums font-semibold text-slate-400">
                            {trDateFormatter(req.startDate)}
                            {req.swapTargetDate
                              ? ` ⇄ ${trDateFormatter(req.swapTargetDate)}`
                              : req.endDate && req.endDate !== req.startDate
                              ? ` – ${trDateFormatter(req.endDate)}`
                              : ''}
                            {req.swapWithPerson ? ` · ${req.swapWithPerson}` : ''}
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          {(req.attachmentDataUrl || req.attachmentStoragePath) && (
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
                                    showTemporaryFeedback(
                                      'Rapor eki açılamadı veya erişim yetkiniz yok'
                                    );
                                    return;
                                  }
                                  setPreviewDoc({
                                    title: `${req.type} · Ekli Rapor`,
                                    fileName: req.attachmentName || 'rapor_eki.jpg',
                                    mimeType: req.attachmentType || 'image/jpeg',
                                    dataUrl: resolvedUrl,
                                  });
                                } catch {
                                  showTemporaryFeedback('Rapor eki yüklenirken hata oluştu');
                                }
                              }}
                              className={`h-8 px-2.5 rounded-xl border text-[11px] font-bold inline-flex items-center gap-1 transition cursor-pointer ${
                                isLight
                                  ? 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-700'
                                  : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-200'
                              }`}
                            >
                              <Eye className="w-3.5 h-3.5" />
                              <span>Rapor Eki</span>
                            </button>
                          )}
                          {onOpenPetitionModal && (
                            <button
                              type="button"
                              onClick={() => onOpenPetitionModal(req)}
                              className="h-8 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold inline-flex items-center gap-1.5 transition cursor-pointer"
                            >
                              <Printer className="w-3.5 h-3.5" />
                              <span>Dilekçeyi Gör / Yazdır</span>
                            </button>
                          )}
                        </div>
                      </div>

                      {req.desc && (
                        <p className="text-[11px] text-slate-400 leading-snug">{req.desc}</p>
                      )}

                      {approverParts.length > 0 && (
                        <div
                          className={`pt-2 border-t text-[10.5px] text-slate-400 flex items-center gap-1.5 flex-wrap ${
                            isLight ? 'border-slate-100' : 'border-slate-800/80'
                          }`}
                        >
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                          <span>{approverParts.join(' · ')}</span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        );
      })()}

      {/* =====================================================================
          SUB-PAGE: İMZALARIM (KAYITLI DİJİTAL ISLAK İMZALAR)
         ===================================================================== */}
      {activePage === 'signatures' && (
        <div className="flex flex-col gap-4 pb-8 animate-fade-in">
          {/* Saved Signatures Gallery */}
          <div className="space-y-2">
            <div className="flex items-center justify-between px-0.5">
              <span className="text-xs font-bold">Kayıtlı İmzalarım ({savedSignatures.length})</span>
              <span className="text-[11px] text-slate-400">
                Dilekçe ve onaylarda tek tıkla kullanılır
              </span>
            </div>

            {savedSignatures.length === 0 ? (
              <div
                className={`p-5 rounded-2xl border text-center space-y-1.5 ${
                  isLight
                    ? 'bg-slate-50 border-slate-200 text-slate-600'
                    : 'bg-slate-900/55 border-slate-800 text-slate-400'
                }`}
              >
                <PenTool className="w-5 h-5 mx-auto opacity-50" />
                <div className="text-xs font-bold">Henüz kayıtlı imzanız yok</div>
                <p className="text-[11px]">
                  Aşağıdaki imza alanından yeni bir imza çizip kaydedebilirsiniz.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {savedSignatures.map((sig) => (
                  <div
                    key={sig.id}
                    className={`p-3 rounded-2xl border space-y-2.5 ${
                      sig.isDefault
                        ? isLight
                          ? 'bg-emerald-50/40 border-emerald-400'
                          : 'bg-emerald-950/20 border-emerald-500/45'
                        : isLight
                        ? 'bg-white border-slate-200'
                        : 'bg-slate-900/60 border-slate-800'
                    }`}
                  >
                    <div className="rounded-xl bg-white border border-slate-200 h-20 flex items-center justify-center p-2 overflow-hidden">
                      <img
                        src={sig.dataUrl}
                        alt={sig.name}
                        className="max-h-full max-w-full object-contain"
                      />
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-xs font-bold truncate flex items-center gap-1.5">
                          <span className="truncate">{sig.name}</span>
                          {sig.isDefault && (
                            <span className="text-[10px] font-bold text-emerald-500 shrink-0">
                              · Varsayılan
                            </span>
                          )}
                        </div>
                        <div className="text-[10px] font-mono tabular-nums text-slate-400">
                          {new Date(sig.createdAt).toLocaleDateString('tr-TR')}
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        {!sig.isDefault && (
                          <button
                            type="button"
                            onClick={() => {
                              setSavedSignatures(
                                setDefaultSavedSignatureInStorage(sig.id, activeSignatureOwner)
                              );
                              showTemporaryFeedback('Varsayılan imza güncellendi');
                            }}
                            className={`h-8 px-2.5 rounded-lg border text-[10.5px] font-bold inline-flex items-center gap-1 transition cursor-pointer ${
                              isLight
                                ? 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-700'
                                : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-200'
                            }`}
                            title="Varsayılan imza yap"
                          >
                            <Star className="w-3 h-3 text-amber-500" />
                            <span>Varsayılan</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setSavedSignatures(
                              deleteSavedSignatureFromStorage(sig.id, activeSignatureOwner)
                            );
                            showTemporaryFeedback('İmza silindi');
                          }}
                          className={`w-8 h-8 rounded-lg border flex items-center justify-center transition cursor-pointer ${
                            isLight
                              ? 'bg-white hover:bg-rose-50 border-slate-200 text-rose-600'
                              : 'bg-slate-800 hover:bg-rose-950/50 border-slate-700 text-rose-400'
                          }`}
                          title="İmzayı Sil"
                          aria-label="İmzayı Sil"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Draw & Save New Signature */}
          <div
            className={`p-4 rounded-2xl border space-y-3 ${
              isLight ? 'bg-white border-slate-200/90' : 'bg-slate-900/55 border-slate-800/85'
            }`}
          >
            <div className="text-xs font-bold">Yeni İmza Ekle</div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                İmza Adı (İsteğe Bağlı)
              </label>
              <input
                type="text"
                maxLength={40}
                value={newSigName}
                onChange={(e) => setNewSigName(e.target.value)}
                placeholder="Örn: Resmi İmzam, Kısa Paraf"
                className={`w-full h-9 px-3 rounded-xl border text-xs font-semibold outline-none ${inputClass}`}
              />
            </div>

            <SignaturePadBox
              value={newSigDraft}
              onChange={setNewSigDraft}
              signerName={activeSignatureOwner}
              isLight={isLight}
              compact
              hideSaveButton
              label="İmzanızı Çizin"
            />

            <button
              type="button"
              disabled={!newSigDraft}
              onClick={() => {
                if (!newSigDraft) return;
                const nextList = addSavedSignatureToStorage(
                  newSigDraft,
                  newSigName.trim() || undefined,
                  true,
                  activeSignatureOwner
                );
                setSavedSignatures(nextList);
                setNewSigDraft('');
                setNewSigName('');
                showTemporaryFeedback('İmza kaydedildi ✓');
              }}
              className="w-full h-9.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
            >
              <Check className="w-3.5 h-3.5" />
              <span>İmzayı Kaydet ve Varsayılan Yap</span>
            </button>
          </div>
        </div>
      )}

      {/* =====================================================================
          SUB-PAGE: THEMES & AUTO SUNRISE/SUNSET APPEARANCE (COMPACT & REFINED)
         ===================================================================== */}
      {activePage === 'themes' && (
        <div className="flex flex-col gap-3.5 pb-8 animate-fade-in">
          {/* Compact Mode Switcher */}
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <span className="text-xs font-semibold text-slate-400">
              {settings.autoThemeEnabled ? 'Gün ışığına göre otomatik' : currentThemePreset.name}
            </span>
            <div
              className={`inline-grid grid-cols-2 p-0.5 rounded-xl border ${
                isLight ? 'bg-slate-100 border-slate-200/90' : 'bg-slate-900/80 border-slate-800'
              }`}
            >
              <button
                type="button"
                onClick={() => {
                  if (settings.autoThemeEnabled) {
                    onUpdateSettings({ ...settings, autoThemeEnabled: false });
                    showTemporaryFeedback('Manuel tema modu');
                  }
                }}
                className={`h-7 px-3 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1.5 transition cursor-pointer whitespace-nowrap ${
                  !settings.autoThemeEnabled
                    ? 'bg-orange-600 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Palette className="w-3 h-3" />
                <span>Manuel</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!settings.autoThemeEnabled) {
                    const currentIsLight = isLightTheme(settings.theme);
                    onUpdateSettings({
                      ...settings,
                      autoThemeEnabled: true,
                      autoThemeDay:
                        settings.autoThemeDay || (currentIsLight ? settings.theme : 'light'),
                      autoThemeNight:
                        settings.autoThemeNight || (!currentIsLight ? settings.theme : 'dark'),
                    });
                    showTemporaryFeedback('Otomatik gün geçişi açıldı');
                  }
                }}
                className={`h-7 px-3 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1.5 transition cursor-pointer whitespace-nowrap ${
                  settings.autoThemeEnabled
                    ? 'bg-orange-600 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {sunTimes.isDaytime ? (
                  <Sun className="w-3 h-3" />
                ) : (
                  <Moon className="w-3 h-3" />
                )}
                <span>Gün Işığı</span>
              </button>
            </div>
          </div>

          {!settings.autoThemeEnabled ? (
            <div className="grid grid-cols-2 gap-2.5">
              {THEME_PRESETS.map((tp) => {
                const isSelected = (settings.theme || 'dark') === tp.id;
                return (
                  <button
                    key={tp.id}
                    type="button"
                    onClick={() => {
                      onUpdateSettings({
                        ...settings,
                        theme: tp.id,
                        autoThemeEnabled: false,
                      });
                      showTemporaryFeedback(`${tp.name} uygulandı`);
                    }}
                    className={`min-h-[52px] px-3 py-2.5 rounded-xl border text-left flex items-center gap-2.5 transition cursor-pointer ${
                      isSelected
                        ? isLight
                          ? 'bg-orange-50/90 border-orange-500 text-slate-950 ring-1 ring-orange-500/20'
                          : 'bg-orange-500/15 border-orange-400 text-white ring-1 ring-orange-400/25'
                        : isLight
                        ? 'bg-white hover:bg-slate-50 border-slate-200/90 text-slate-800'
                        : 'bg-slate-900/60 hover:bg-slate-800/70 border-slate-800/90 text-slate-200'
                    }`}
                  >
                    <span
                      className={`w-7 h-7 rounded-lg shrink-0 border flex items-end justify-end p-0.5 ${
                        tp.isLight ? 'border-slate-300/80' : 'border-black/20'
                      }`}
                      style={{ backgroundColor: tp.bgPrimary }}
                    >
                      <span
                        className="w-3 h-3 rounded-full border border-white/60"
                        style={{ backgroundColor: tp.accentHex }}
                      />
                    </span>
                    <span className="text-xs font-bold truncate flex-1">{tp.name}</span>
                    {isSelected && (
                      <span className="w-4 h-4 rounded-full bg-orange-500 text-white flex items-center justify-center shrink-0">
                        <Check className="w-2.5 h-2.5 stroke-[3]" />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              {/* Compact Sun Times Bar */}
              <div
                className={`px-3.5 py-2.5 rounded-xl border flex items-center justify-between gap-2 flex-wrap ${
                  isLight
                    ? 'bg-white border-slate-200/90'
                    : 'bg-slate-900/65 border-slate-800'
                }`}
              >
                <div className="text-xs flex items-center gap-2 flex-wrap">
                  <span className="font-bold">
                    {sunTimes.isDaytime ? 'Gündüz Açık aktif' : 'Gece Uzay aktif'}
                  </span>
                  <span aria-hidden="true" className="text-slate-400">
                    ·
                  </span>
                  <span className="font-mono tabular-nums text-slate-400">
                    Doğuş {sunTimes.sunriseText} / Batış {sunTimes.sunsetText}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    disabled={locatingSun}
                    onClick={async () => {
                      setLocatingSun(true);
                      try {
                        const coords = await requestCurrentLocation(15000, false);
                        const nearest = findNearestProvinceByCoords(coords.lat, coords.lng);
                        onUpdateSettings({
                          ...settings,
                          autoThemeLat: coords.lat,
                          autoThemeLng: coords.lng,
                          weatherCity: nearest.name,
                        });
                        showTemporaryFeedback(`Konum güncellendi (${nearest.name})`);
                      } catch (err) {
                        const msg =
                          err instanceof Error ? err.message : 'GPS konum izni alınamadı';
                        showTemporaryFeedback(msg);
                        onTriggerToast?.('GPS Konum Alınamadı', msg);
                      } finally {
                        setLocatingSun(false);
                      }
                    }}
                    className={`h-7 px-2.5 rounded-lg text-[11px] font-bold flex items-center gap-1 transition cursor-pointer disabled:opacity-50 ${
                      isLight
                        ? 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                        : 'bg-slate-800 hover:bg-slate-700 text-slate-200'
                    }`}
                  >
                    <MapPin className="w-3 h-3 text-amber-500" />
                    <span>{locatingSun ? '...' : 'GPS'}</span>
                  </button>
                  {sunTimes.usingCustomLocation && (
                    <button
                      type="button"
                      onClick={() => {
                        onUpdateSettings({
                          ...settings,
                          autoThemeLat: undefined,
                          autoThemeLng: undefined,
                        });
                        showTemporaryFeedback('Varsayılan konuma dönüldü');
                      }}
                      className="h-7 px-2 rounded-lg text-[11px] font-semibold text-slate-400 hover:text-rose-400 transition cursor-pointer"
                    >
                      Sıfırla
                    </button>
                  )}
                </div>
              </div>
              <div className="text-[11px] text-slate-400 px-0.5">
                Gündüz saatlerinde Gündüz Açık, gece saatlerinde Gece Uzay otomatik uygulanır.
              </div>
            </div>
          )}

          {/* 3D Animasyonu Kapat Seçeneği */}
          <div
            className={`px-3.5 py-3 rounded-xl border flex items-center justify-between gap-3 ${
              isLight ? 'bg-white border-slate-200/90' : 'bg-slate-900/65 border-slate-800'
            }`}
          >
            <div className="min-w-0">
              <div className="text-xs font-bold">3D Animasyonu Kapat</div>
              <div className="text-[11px] text-slate-400">
                Kapalıyken 3D WebGL dünya yerine pil dostu statik görsel gösterilir.
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={Boolean(settings.disable3DAnimation)}
              aria-label="3D animasyonu kapat"
              onClick={() => {
                const nextVal = !settings.disable3DAnimation;
                onUpdateSettings({ ...settings, disable3DAnimation: nextVal });
                showTemporaryFeedback(
                  nextVal ? '3D animasyon kapatıldı' : '3D animasyon açıldı'
                );
              }}
              className={`min-h-[44px] min-w-[44px] px-3 py-1.5 rounded-xl text-[11px] font-bold border transition cursor-pointer shrink-0 flex items-center justify-center ${
                settings.disable3DAnimation
                  ? 'bg-orange-600 border-orange-600 text-white'
                  : isLight
                  ? 'bg-slate-100 hover:bg-slate-200 border-slate-200 text-slate-700'
                  : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-200'
              }`}
            >
              {settings.disable3DAnimation ? 'Kapalı (Statik)' : 'Açık (3D)'}
            </button>
          </div>
        </div>
      )}

      {/* =====================================================================
          SUB-PAGE: GELİŞTİRİCİYE ÖNERİ, ÖZELLİK VE HATA BİLDİRİMİ (E-POSTA)
         ===================================================================== */}
      {activePage === 'feedback' && (
        <div className="flex flex-col gap-4 pb-6 animate-fade-in">
          <DeveloperFeedbackCard
            isLight={isLight}
            appRole={isAdminMode ? 'admin' : 'personnel'}
            senderDefaultName={
              settings.activeWorkerName || activeProfile?.name || currentUser?.displayName || ''
            }
            unitName={activeUnit?.name || settings.activeUnitName || ''}
            onTriggerToast={(title) => showTemporaryFeedback(title)}
          />
        </div>
      )}
        </div>
      </div>

      {/* RESET CONFIRMATION DIALOG */}
      {showResetConfirm && (
        <div
          onClick={() => {
            setShowResetConfirm(false);
            setResetConfirmChecked(false);
          }}
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`w-full max-w-xs rounded-2xl p-5 border shadow-2xl animate-fade-in ${
              isLight
                ? 'bg-white border-slate-200 text-slate-900'
                : 'bg-[#111622] border-slate-800 text-white'
            }`}
          >
            <div className="flex items-center gap-2 text-rose-500 mb-1.5">
              <Trash2 className="w-4 h-4 shrink-0" />
              <div className="text-sm font-extrabold">Veri Sıfırlama Onayı</div>
            </div>
            <p className="text-xs text-slate-400 leading-relaxed mb-3">
              Bu cihazdaki yerel önbellek ve oturum bilgileriniz temizlenecektir. Sunucuya kayıtlı
              kurum, personel, nöbet ve izin verileriniz silinmez.
            </p>

            <label
              className={`flex items-start gap-2.5 p-2.5 rounded-xl border text-[11px] font-semibold mb-4 cursor-pointer select-none ${
                isLight
                  ? 'bg-slate-50 border-slate-200 text-slate-700'
                  : 'bg-slate-900/70 border-slate-800 text-slate-200'
              }`}
            >
              <input
                type="checkbox"
                checked={resetConfirmChecked}
                onChange={(e) => setResetConfirmChecked(e.target.checked)}
                className="mt-0.5 rounded accent-rose-600 cursor-pointer"
              />
              <span>Cihazdaki yerel uygulama verilerini sıfırlamayı onaylıyorum.</span>
            </label>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setShowResetConfirm(false);
                  setResetConfirmChecked(false);
                }}
                className={`py-2 rounded-xl text-xs font-semibold cursor-pointer ${secondaryBtnClass}`}
              >
                Vazgeç
              </button>
              <button
                type="button"
                disabled={!resetConfirmChecked}
                onClick={() => {
                  if (!resetConfirmChecked) return;
                  setShowResetConfirm(false);
                  setResetConfirmChecked(false);
                  setShowAdvancedResetZone(false);
                  onResetAll();
                  setActivePage('main');
                }}
                className="py-2 rounded-xl text-xs font-bold bg-rose-600 hover:bg-rose-700 disabled:opacity-35 disabled:cursor-not-allowed text-white cursor-pointer transition"
              >
                Onayla ve Sıfırla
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
