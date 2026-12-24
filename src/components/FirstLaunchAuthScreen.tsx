import React, { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import { KVKK_NOTICE, TERMS_OF_USE } from '../legal/kvkk';
import { LegalText } from './privacy/LegalText';
import { User } from 'firebase/auth';
import {
  AppRoleMode,
  AppSettings,
  AppThemeId,
  AuthorizedAdminDoc,
  InstitutionUnitDoc,
  ProfileAvatarColor,
  RefRecord,
  UserCloudProfileDoc,
} from '../types';
import {
  canAccessAdminPortal,
  canAdminManageUnit,
  fetchAllUnitsFromServer,
  fetchMyAdminDocFromServer,
  findPersonnelUnitMatch,
  isGroupSupervisorOnlyAdmin,
  isTestAdminRole,
  isUserSuperAdmin,
  pickTestAdminPersonnelFallback,
} from '../services/institutionUnitService';
import {
  auth,
  getTurkishAuthErrorMessage,
  registerWithUsernamePassword,
  sendPasswordResetForUser,
  signInBureauWithGoogle,
  signInWithUsernamePassword,
  signOutBureau,
} from '../firebase';
import { toISODate } from '../shiftEngine';
import { fetchMyApprovedProfile, isPermissionDenied } from '../services/accessApproval';
import { loadSuperGrant } from '../services/superAdmins';
import { AccessPendingCard } from './AccessPendingCard';
import { formatTitleCaseTR } from '../storage';
import { THEME_PRESETS, getThemePreset } from '../themes';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronRight,
  Crown,
  Download,
  Eye,
  EyeOff,
  FileText,
  KeyRound,
  Lock,
  LogOut,
  Moon,
  Palette,
  RefreshCw,
  ShieldCheck,
  Sun,
  User as UserIcon,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  isCapacitorNative,
  isDesktopAdminOnlyMode,
  isElectronDesktop,
} from '../services/platform/platformService';

const LOGIN_COMPATIBLE_THEME_IDS: AppThemeId[] = ['dark', 'light'];

const GoogleGLogo: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
    <path
      fill="#EA4335"
      d="M12 5c1.69 0 3.2.61 4.4 1.79l3.28-3.28C17.68 1.64 15.08.5 12 .5 7.45.5 3.51 3.11 1.62 6.95l3.84 2.98C6.37 7.11 8.96 5 12 5z"
    />
    <path
      fill="#4285F4"
      d="M23.49 12.27c0-.81-.07-1.6-.21-2.36H12v4.51h6.45c-.28 1.48-1.12 2.74-2.39 3.59l3.86 3c2.26-2.09 3.57-5.17 3.57-8.74z"
    />
    <path
      fill="#FBBC05"
      d="M5.46 14.07A7.01 7.01 0 0 1 5.09 12c0-.72.13-1.42.37-2.07L1.62 6.95A11.49 11.49 0 0 0 .5 12c0 1.85.44 3.6 1.12 5.05l3.84-2.98z"
    />
    <path
      fill="#34A853"
      d="M12 23.5c3.11 0 5.72-1.03 7.63-2.79l-3.86-3c-1.03.69-2.35 1.11-3.77 1.11-3.04 0-5.63-2.06-6.54-4.84l-3.84 2.98C3.51 20.89 7.45 23.5 12 23.5z"
    />
  </svg>
);

const Vardiya112HeroLogo: React.FC<{ isLight: boolean }> = ({ isLight }) => (
  <div className="relative flex flex-col items-center justify-center select-none">
    <div
      className="pointer-events-none absolute -inset-x-10 -inset-y-4 rounded-full blur-2xl opacity-65 animate-pulse"
      style={{
        background:
          'radial-gradient(circle at 52% 48%, rgba(220, 38, 38, 0.34) 0%, rgba(185, 28, 28, 0.12) 48%, transparent 78%)',
      }}
    />

    <svg
      viewBox="0 0 430 124"
      className="relative z-10 w-[260px] sm:w-[300px] h-auto overflow-visible drop-shadow-[0_6px_22px_rgba(220,38,38,0.28)]"
      role="img"
      aria-label="Vardiya 112"
    >
      <defs>
        <linearGradient id="v112-red-grad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#ff2e38" />
          <stop offset="55%" stopColor="#e11d2a" />
          <stop offset="100%" stopColor="#99111b" />
        </linearGradient>
        <linearGradient id="v112-word-grad" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor={isLight ? '#18181b' : '#ffffff'} />
          <stop offset="100%" stopColor={isLight ? '#27272a' : '#e4e4e7'} />
        </linearGradient>
        <filter id="v112-red-glow" x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="2.5" result="blur" />
          <feComposite in="SourceGraphic" in2="blur" operator="over" />
        </filter>
      </defs>

      <path
        d="M 44 49 C 46 11, 128 8, 138 43"
        fill="none"
        stroke="url(#v112-red-grad)"
        strokeWidth="7.5"
        strokeLinecap="round"
      />
      <path d="M 33 48 C 21 51, 21 78, 33 81 Z" fill="url(#v112-red-grad)" />
      <rect x="36.5" y="43" width="10" height="41" rx="5" fill="url(#v112-red-grad)" />
      <path
        d="M 43 81 C 50 103, 76 111, 102 109"
        fill="none"
        stroke="url(#v112-red-grad)"
        strokeWidth="4.8"
        strokeLinecap="round"
      />
      <rect x="96" y="103.5" width="24" height="10.5" rx="5.25" fill="url(#v112-red-grad)" />

      <text
        x="61"
        y="79"
        fill="url(#v112-word-grad)"
        fontFamily="'Plus Jakarta Sans', 'Outfit', 'Arial Black', sans-serif"
        fontWeight="900"
        fontStyle="italic"
        fontSize="43"
        letterSpacing="-0.8"
      >
        VARDİYA
      </text>

      <path
        d="M 102 95 L 178 95 L 182 90 L 186 101 L 192 78 L 198 113 L 204 86 L 208 99 L 212 95 L 245 95"
        fill="none"
        stroke="url(#v112-red-grad)"
        strokeWidth="2.6"
        strokeLinecap="round"
        strokeLinejoin="round"
        filter="url(#v112-red-glow)"
      />

      <text
        x="266"
        y="94"
        fill="url(#v112-red-grad)"
        fontFamily="'Plus Jakarta Sans', 'Outfit', 'Arial Black', sans-serif"
        fontWeight="900"
        fontStyle="italic"
        fontSize="82"
        letterSpacing="-3.5"
        filter="url(#v112-red-glow)"
      >
        112
      </text>
    </svg>

    <p
      className={`relative z-10 mt-1 text-[10.5px] sm:text-[11.5px] font-semibold tracking-[0.42em] uppercase ${
        isLight ? 'text-zinc-600' : 'text-zinc-400/90'
      }`}
    >
      DAİMA GÖREVDE
    </p>
  </div>
);

function deriveWorkerDisplayNameFromUser(user: User, fallbackName?: string): string {
  const cleanFallback = (fallbackName || '').replace(/\s+/g, ' ').trim();
  if (cleanFallback && cleanFallback !== 'Ana Profilim') {
    return formatTitleCaseTR(cleanFallback);
  }
  const cleanDisplay = (user.displayName || '').replace(/\s+/g, ' ').trim();
  if (cleanDisplay) {
    return formatTitleCaseTR(cleanDisplay);
  }
  const emailLocal = (user.email || '').split('@')[0] || '';
  const spaced = emailLocal
    .replace(/[._-]+/g, ' ')
    .replace(/\d+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (spaced.length >= 2) {
    return formatTitleCaseTR(spaced);
  }
  return '112 Personeli';
}

function getMaskedAccountLabel(user: User): string {
  const email = (user.email || '').trim();
  const [local, domain] = email.split('@');
  if (!local || !domain) return 'Hesap bağlı';
  if (domain === 'vardiya112.app') return `@${local.slice(0, 1)}•••`;
  const visible = local.length <= 3 ? local.slice(0, 1) : local.slice(0, 3);
  return `${visible}***@${domain}`;
}

interface FirstLaunchAuthScreenProps {
  settings: AppSettings;
  refHistory: RefRecord[];
  allUnits: InstitutionUnitDoc[];
  unitsLoaded?: boolean;
  /** Çizelge yalnız onaylı hesaplara açık ve bu hesap onaylı değil */
  accessDenied?: boolean;
  onRetryAccess?: () => void;
  activeUnit: InstitutionUnitDoc | null;
  currentUser: User | null;
  myAdminDoc: AuthorizedAdminDoc | null;
  adminDocResolved?: boolean;
  cloudUserProfile?: UserCloudProfileDoc | null;
  isSuperAdmin: boolean;
  isAuthorizedAdmin: boolean;
  isLight: boolean;
  initialWorkerRole?: string;
  initialAvatarColor?: ProfileAvatarColor;
  onUpdateSettings?: (newSettings: AppSettings) => void;
  onCompleteLogin: (params: {
    roleMode: AppRoleMode;
    selectedUnit: InstitutionUnitDoc | null;
    selectedCity?: string;
    groupIdx: number;
    workerName: string;
    workerRole?: string;
    avatarColor?: ProfileAvatarColor;
    localRefDate?: string;
    localRefType?: 'GUNDUZ' | 'AKSAM';
    openBureauCreator?: boolean;
    kvkkAccepted?: boolean;
  }) => void;
}

type AuthMethodTab = 'google' | 'credentials';
type CredentialsSubMode = 'login' | 'register';

export const FirstLaunchAuthScreen: React.FC<FirstLaunchAuthScreenProps> = ({
  settings,
  allUnits,
  unitsLoaded = true,
  accessDenied = false,
  onRetryAccess = () => {},
  activeUnit,
  currentUser,
  myAdminDoc,
  adminDocResolved = true,
  cloudUserProfile = null,
  isSuperAdmin,
  isAuthorizedAdmin,
  isLight,
  initialWorkerRole = '',
  initialAvatarColor = 'emerald',
  onUpdateSettings,
  onCompleteLogin,
}) => {
  const isDesktopApp = isDesktopAdminOnlyMode();
  const isElectronApp = isElectronDesktop();
  const [selectedRole, setSelectedRole] = useState<AppRoleMode>(() =>
    isDesktopApp ? 'admin' : 'personnel'
  );
  const [authMethod, setAuthMethod] = useState<AuthMethodTab>('google');
  const [credentialsSubMode, setCredentialsSubMode] = useState<CredentialsSubMode>('login');

  // Credentials form state
  const [identifierInput, setIdentifierInput] = useState<string>('');
  const [passwordInput, setPasswordInput] = useState<string>('');
  const [fullNameInput, setFullNameInput] = useState<string>('');
  const [showPassword, setShowPassword] = useState<boolean>(false);

  const clearCredentials = () => {
    setIdentifierInput('');
    setFullNameInput('');
    setPasswordInput('');
    setShowPassword(false);
  };

  useEffect(() => {
    const hidePassword = () => setShowPassword(false);
    document.addEventListener('visibilitychange', hidePassword);
    window.addEventListener('pagehide', hidePassword);
    return () => {
      document.removeEventListener('visibilitychange', hidePassword);
      window.removeEventListener('pagehide', hidePassword);
    };
  }, []);

  // Theme & visuals
  const [showThemeMenu, setShowThemeMenu] = useState<boolean>(false);
  const [callCenterImgError, setCallCenterImgError] = useState<boolean>(false);
  const themeMenuRef = useRef<HTMLDivElement | null>(null);

  // KVKK state (auto-satisfied if already accepted in local settings or cloud profile)
  const [kvkkAccepted, setKvkkAccepted] = useState<boolean>(() =>
    Boolean(settings.kvkkAccepted || cloudUserProfile?.kvkkAccepted)
  );
  const [showKvkkModal, setShowKvkkModal] = useState<boolean>(false);
  const [kvkkModalScrolledToEnd, setKvkkModalScrolledToEnd] = useState<boolean>(false);
  const kvkkScrollRef = useRef<HTMLDivElement | null>(null);

  // Async & feedback state
  const [authBusy, setAuthBusy] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [canRetryGoogle, setCanRetryGoogle] = useState<boolean>(false);
  const [infoMsg, setInfoMsg] = useState<string>('');
  // Kayıt olurken yazılan ad; onay talebi bu adla açılır.
  const [registeredName, setRegisteredName] = useState<string>('');

  // Pending explicit auto-enter ref (ONLY armed when user clicks a login button!)
  const pendingAutoEnterRef = useRef<{
    role: AppRoleMode;
    explicitFullName?: string;
    armedAt: number;
  } | null>(null);

  useEffect(() => {
    if (settings.kvkkAccepted || cloudUserProfile?.kvkkAccepted) {
      setKvkkAccepted(true);
    }
  }, [settings.kvkkAccepted, cloudUserProfile?.kvkkAccepted]);

  const loginThemes = useMemo(
    () => THEME_PRESETS.filter((t) => LOGIN_COMPATIBLE_THEME_IDS.includes(t.id)),
    []
  );
  const activeLoginThemeId: AppThemeId = isLight ? 'light' : 'dark';
  const activeThemePreset = useMemo(
    () => getThemePreset(activeLoginThemeId),
    [activeLoginThemeId]
  );

  useEffect(() => {
    if (!showThemeMenu) return;
    const handleOutsideClick = (e: MouseEvent) => {
      if (themeMenuRef.current && !themeMenuRef.current.contains(e.target as Node)) {
        setShowThemeMenu(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [showThemeMenu]);

  const handleSelectTheme = (themeId: AppThemeId) => {
    onUpdateSettings?.({
      ...settings,
      theme: themeId,
    });
    setShowThemeMenu(false);
  };

  // Detect whether signed-in user is strictly a Group Supervisor (GS)
  const isGsOnly = useMemo(
    () => isGroupSupervisorOnlyAdmin(isSuperAdmin, myAdminDoc),
    [isSuperAdmin, myAdminDoc]
  );

  const canEnterPortalAsAdmin = useMemo(
    () => canAccessAdminPortal(isSuperAdmin, myAdminDoc),
    [isSuperAdmin, myAdminDoc]
  );

  const accessibleAdminUnits = useMemo(
    () => allUnits.filter((u) => canAdminManageUnit(u, myAdminDoc, isSuperAdmin)),
    [allUnits, myAdminDoc, isSuperAdmin]
  );

  const completePersonnelEntry = useCallback(
    async (user: User, explicitFullName?: string) => {
      const isCloudProfileForUser = Boolean(
        cloudUserProfile && currentUser && currentUser.uid === user.uid
      );
      const preferredUnitId =
        isCloudProfileForUser && cloudUserProfile?.activeUnitId
          ? cloudUserProfile.activeUnitId
          : '';
      // Strictly match ONLY against the currently signed-in account's own identity
      // (never stale names from a previous user stored locally on this device)
      const candidateNames = [
        explicitFullName,
        user.displayName,
        isCloudProfileForUser ? cloudUserProfile?.workerName : undefined,
      ];
      const identityPayload = {
        displayName: explicitFullName || user.displayName,
        email: user.email,
      };

      // Yöneticinin onayladığı kayıt, hesaptaki görünen addan önce gelir.
      const approved =
        isCloudProfileForUser && cloudUserProfile?.verificationStatus === 'VERIFIED'
          ? cloudUserProfile
          : await fetchMyApprovedProfile(user.uid);
      const findIn = (units: InstitutionUnitDoc[]) => {
        const own = approved && findPersonnelUnitMatch(units, approved.activeUnitId, [approved.workerName], null);
        return own?.matchedByMember ? own : findPersonnelUnitMatch(units, preferredUnitId, candidateNames, identityPayload);
      };

      let unitsPool = allUnits;
      let matched = findIn(unitsPool);

      // If not matched locally (or units have not loaded yet), double-check directly against Firestore server
      if (!matched || !matched.matchedByMember || !matched.unit || !matched.memberName) {
        try {
          // İl ayrımı açıksa bütün liste istenemez; onaylı kişinin kendi ili yeter.
          const freshUnits = await fetchAllUnitsFromServer(approved ? [approved.activeUnitCity] : undefined);
          if (freshUnits.length > 0) {
            unitsPool = freshUnits;
            matched = findIn(freshUnits);
          }
        } catch (err) {
          if (isPermissionDenied(err)) {
            // Oturum açık kalır; bekleme kartı onay talebini açar ve onay gelince girişi tamamlar.
            pendingAutoEnterRef.current = null;
            setRegisteredName(explicitFullName || '');
            setAuthBusy(false);
            // Buraya metin onaylanmadan gelinmez; uygulama kapanıp açılsa da yeniden sorulmasın.
            if (!settings.kvkkAccepted) onUpdateSettings?.({ ...settings, kvkkAccepted: true });
            return;
          }
          // keep local match result
        }
      }

      // Only Ana Yönetici (Super Admin) can bypass shift roster registration to preview Personnel mode.
      // All other admins/personnel must be registered in a unit's shift roster to enter Personnel mode.
      let effectiveAdminDoc = myAdminDoc;
      await loadSuperGrant(user);
      const effectiveIsSuperAdmin = isSuperAdmin || isUserSuperAdmin(user.email);
      if (!effectiveIsSuperAdmin && (!adminDocResolved || !effectiveAdminDoc)) {
        effectiveAdminDoc = await fetchMyAdminDocFromServer(user.email);
      }
      const allowSuperAdminPersonnelBypass = effectiveIsSuperAdmin;

      let resolvedUnit: InstitutionUnitDoc | null = null;
      let resolvedGroupIdx = 0;
      let resolvedWorkerName = '';

      if (matched && matched.matchedByMember && matched.unit && matched.memberName) {
        resolvedUnit = matched.unit;
        resolvedGroupIdx = matched.groupIdx;
        resolvedWorkerName = matched.memberName;
      } else if (allowSuperAdminPersonnelBypass) {
        const fallback = pickTestAdminPersonnelFallback(
          unitsPool,
          effectiveAdminDoc,
          effectiveIsSuperAdmin,
          explicitFullName || user.displayName || deriveWorkerDisplayNameFromUser(user)
        );
        resolvedUnit = fallback.unit;
        resolvedGroupIdx = fallback.groupIdx;
        resolvedWorkerName = fallback.workerName;
      } else {
        // STRICT FAIL-CLOSED: Reject any account (including admins) not explicitly registered in a unit's shift roster
        pendingAutoEnterRef.current = null;
        setAuthBusy(false);
        setInfoMsg('');
        setCanRetryGoogle(false);
        setErrorMsg(
          'Bu hesap herhangi bir birimin vardiya listesinde kayıtlı personel olarak bulunamadı. Personel sayfasına girmek için vardiya listesinde kayıtlı olmanız gerekir.'
        );
        try {
          await signOutBureau();
        } catch {
          // ignore sign-out error
        }
        return;
      }

      pendingAutoEnterRef.current = null;
      setAuthBusy(false);
      setErrorMsg('');
      setInfoMsg('');

      onCompleteLogin({
        roleMode: 'personnel',
        selectedUnit: resolvedUnit,
        selectedCity: resolvedUnit?.city || settings.weatherCity,
        groupIdx: resolvedGroupIdx,
        workerName: resolvedWorkerName,
        workerRole: allowSuperAdminPersonnelBypass
          ? 'Ana Yönetici (Personel Önizleme)'
          : initialWorkerRole || '112 Personeli',
        avatarColor: initialAvatarColor,
        localRefDate: toISODate(new Date()),
        localRefType: 'GUNDUZ',
        kvkkAccepted: true,
      });
    },
    [
      adminDocResolved,
      allUnits,
      cloudUserProfile,
      currentUser,
      initialAvatarColor,
      initialWorkerRole,
      isSuperAdmin,
      myAdminDoc,
      onCompleteLogin,
      onUpdateSettings,
      settings,
    ]
  );

  const completeAdminEntry = useCallback(
    (user: User) => {
      if (isGroupSupervisorOnlyAdmin(isSuperAdmin, myAdminDoc)) {
        pendingAutoEnterRef.current = null;
        setAuthBusy(false);
        setErrorMsg(
          'Grup Sorumlusu (GS) yetkiniz bireysel personel sayfasında aktiftir. Yönetici paneline girmenize gerek yoktur; onay işlemlerinizi kendi personel ekranınızdan yapabilirsiniz.'
        );
        return;
      }

      if (!canAccessAdminPortal(isSuperAdmin, myAdminDoc)) {
        pendingAutoEnterRef.current = null;
        setAuthBusy(false);
        if (!user.emailVerified) {
          setErrorMsg(
            'Yönetici girişi için e-posta adresinizin doğrulanmış olması gerekir. Gelen kutunuzdaki doğrulama bağlantısına tıklayıp tekrar deneyin veya Google ile giriş yapın.'
          );
        } else {
          setErrorMsg(
            'Bu hesap için tanımlı bir kurum yöneticisi yetkisi bulunmuyor. Ana yönetici tarafından e-posta adresinizin ilgili 112 AÇM birimine atanması gerekir.'
          );
        }
        return;
      }

      const preferredAdminUnitId = settings.adminUnitId || activeUnit?.id || '';
      const targetUnit =
        accessibleAdminUnits.find((u) => u.id === preferredAdminUnitId) ||
        accessibleAdminUnits[0] ||
        null;

      pendingAutoEnterRef.current = null;
      setAuthBusy(false);
      setErrorMsg('');
      setInfoMsg('');

      onCompleteLogin({
        roleMode: 'admin',
        selectedUnit: targetUnit,
        selectedCity: targetUnit?.city || settings.weatherCity,
        groupIdx: targetUnit?.refGroupIdx ?? 0,
        workerName: '',
        openBureauCreator: !targetUnit,
        kvkkAccepted: true,
      });
    },
    [
      accessibleAdminUnits,
      activeUnit?.id,
      isSuperAdmin,
      myAdminDoc,
      onCompleteLogin,
      settings.adminUnitId,
      settings.weatherCity,
    ]
  );

  // Reactive one-step auto-entry after explicit sign-in completes
  useEffect(() => {
    const pending = pendingAutoEnterRef.current;
    if (!pending) return;

    const activeUser = currentUser || auth.currentUser;
    if (!activeUser) return;

    // Expire stale pending requests older than 5 minutes (allows system-browser Google Sign-In)
    if (Date.now() - pending.armedAt > 5 * 60_000) {
      pendingAutoEnterRef.current = null;
      setAuthBusy(false);
      return;
    }

    if (pending.role === 'personnel') {
      if (!unitsLoaded && allUnits.length === 0) return;
      pendingAutoEnterRef.current = null;
      void completePersonnelEntry(activeUser, pending.explicitFullName);
      return;
    }

    // For admin role, wait until adminDocResolved confirms myAdminDoc and the unit list has arrived
    if (!adminDocResolved || (!unitsLoaded && allUnits.length === 0)) return;
    completeAdminEntry(activeUser);
  }, [
    currentUser,
    adminDocResolved,
    unitsLoaded,
    allUnits.length,
    isAuthorizedAdmin,
    isSuperAdmin,
    myAdminDoc,
    completePersonnelEntry,
    completeAdminEntry,
  ]);

  // Ad ve e-posta talep olarak gideceği için kart, metin onaylanıp giriş yapılmadan açılmaz.
  const consentSaved = Boolean(settings.kvkkAccepted || cloudUserProfile?.kvkkAccepted);
  const awaitingApproval =
    accessDenied &&
    consentSaved &&
    Boolean(currentUser) &&
    selectedRole === 'personnel' &&
    !isDesktopApp &&
    !authBusy;
  const wasAwaitingApprovalRef = useRef(false);
  useEffect(() => {
    if (awaitingApproval) {
      wasAwaitingApprovalRef.current = true;
      setErrorMsg('');
    } else if (!currentUser) {
      wasAwaitingApprovalRef.current = false;
    } else if (wasAwaitingApprovalRef.current && !accessDenied && unitsLoaded) {
      wasAwaitingApprovalRef.current = false;
      if (kvkkAccepted) void completePersonnelEntry(currentUser, registeredName || undefined);
    }
  }, [awaitingApproval, accessDenied, currentUser, unitsLoaded, kvkkAccepted, registeredName, completePersonnelEntry]);

  const handleDirectGoogleLogin = async () => {
    setErrorMsg('');
    setCanRetryGoogle(false);
    setInfoMsg('');

    if (selectedRole === 'personnel' && !kvkkAccepted) {
      setErrorMsg('KVKK Aydınlatma Metni ve Kullanım Koşulları onaylanmadı. Kutuyu işaretleyip devam edin.');
      return;
    }

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setCanRetryGoogle(true);
      setErrorMsg('İnternet bağlantısı yok. Bağlantınızı açıp "Tekrar dene" düğmesine basın.');
      return;
    }

    const existingUser = currentUser || auth.currentUser;
    if (existingUser) {
      // Already signed into Firebase — verify and complete entry!
      if (selectedRole === 'personnel') {
        setAuthBusy(true);
        await completePersonnelEntry(existingUser);
      } else if (!adminDocResolved) {
        pendingAutoEnterRef.current = { role: 'admin', armedAt: Date.now() };
        setAuthBusy(true);
      } else {
        completeAdminEntry(existingUser);
      }
      return;
    }

    setAuthBusy(true);
    if (isElectronApp) {
      setInfoMsg(
        'Varsayılan tarayıcınız açıldı. Açılan sekmede Google hesabınızı seçip girişi onaylayın.'
      );
    }
    pendingAutoEnterRef.current = {
      role: isDesktopApp ? 'admin' : selectedRole,
      armedAt: Date.now(),
    };

    try {
      const result = await signInBureauWithGoogle();
      if (!result) {
        // Redirect flow started on Capacitor Android WebView
        return;
      }
      if (pendingAutoEnterRef.current) {
        pendingAutoEnterRef.current.armedAt = Date.now();
      }
      if (!isDesktopApp && selectedRole === 'personnel') {
        pendingAutoEnterRef.current = null;
        await completePersonnelEntry(result.user);
      }
      // For admin role, wait for onAuthStateChanged + subscribeToMyAdminDoc in the useEffect above
    } catch (err: unknown) {
      pendingAutoEnterRef.current = null;
      setAuthBusy(false);
      setInfoMsg('');
      setCanRetryGoogle(true);
      setErrorMsg(getTurkishAuthErrorMessage(err));
    }
  };

  const handleCancelDesktopGoogleLogin = async () => {
    const bridge = (
      window as unknown as {
        vardiyaDesktop?: { cancelGoogleSignIn?: () => Promise<boolean> };
      }
    ).vardiyaDesktop;
    pendingAutoEnterRef.current = null;
    setInfoMsg('');
    if (bridge?.cancelGoogleSignIn) {
      await bridge.cancelGoogleSignIn().catch(() => {});
    }
    setAuthBusy(false);
  };

  const handleCredentialsSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setInfoMsg('');

    if (selectedRole === 'personnel' && !kvkkAccepted) {
      setErrorMsg('Giriş yapabilmek için KVKK Aydınlatma Metni ve Kullanım Koşullarını onaylayın.');
      return;
    }

    const cleanIdentifier = identifierInput.trim();
    const cleanFullName = fullNameInput.replace(/\s+/g, ' ').trim();

    if (!cleanIdentifier) {
      setErrorMsg(
        selectedRole === 'admin'
          ? 'Lütfen yetkili e-posta adresinizi girin.'
          : 'Lütfen kullanıcı adınızı veya e-posta adresinizi girin.'
      );
      return;
    }

    if (passwordInput.length < 6) {
      setErrorMsg('Şifre en az 6 karakter olmalıdır.');
      return;
    }

    if (credentialsSubMode === 'register' && selectedRole === 'personnel' && cleanFullName.length < 3) {
      setErrorMsg('Kurum çizelgesiyle eşleşebilmek için ad ve soyadınızı girin.');
      return;
    }

    setAuthBusy(true);

    // Yeni kayıtta giriş, personel listesi kontrolünden sonra aşağıda tamamlanır.
    const registering = credentialsSubMode === 'register' && selectedRole === 'personnel';
    if (!registering) {
      pendingAutoEnterRef.current = {
        role: selectedRole,
        explicitFullName: cleanFullName || undefined,
        armedAt: Date.now(),
      };
    }

    try {
      if (registering) {
        const { credential, verificationSent } = await registerWithUsernamePassword(
          cleanIdentifier,
          passwordInput,
          cleanFullName,
          async () => {
            const units = await fetchAllUnitsFromServer().catch((err) => {
              if (isPermissionDenied(err)) return null;
              throw err;
            });
            // Liste yalnız onaylı hesaplara açıksa kaydı yönetici inceler.
            if (!units) return true;
            const match = findPersonnelUnitMatch(units, '', [cleanFullName], {
              displayName: cleanFullName,
              email: cleanIdentifier.includes('@') ? cleanIdentifier : undefined,
            });
            return Boolean(match?.matchedByMember && match.unit);
          }
        );
        if (verificationSent) {
          setInfoMsg('Doğrulama e-postası gönderildi.');
        }
        pendingAutoEnterRef.current = null;
        await completePersonnelEntry(credential.user, cleanFullName);
      } else {
        const cred = await signInWithUsernamePassword(cleanIdentifier, passwordInput);
        if (selectedRole === 'personnel') {
          pendingAutoEnterRef.current = null;
          await completePersonnelEntry(cred.user);
        }
        // Admin role will auto-resolve in useEffect once adminDocResolved completes
      }
    } catch (err: unknown) {
      pendingAutoEnterRef.current = null;
      setAuthBusy(false);
      setErrorMsg(getTurkishAuthErrorMessage(err));
    }
  };

  const handleForgotPassword = async () => {
    setErrorMsg('');
    setInfoMsg('');
    if (!identifierInput.trim() || !identifierInput.includes('@')) {
      setErrorMsg(
        'Şifre sıfırlama bağlantısı göndermek için yukarıya kayıtlı e-posta adresinizi yazın.'
      );
      return;
    }
    setAuthBusy(true);
    try {
      await sendPasswordResetForUser(identifierInput);
      setInfoMsg('Şifre sıfırlama bağlantısı e-posta adresinize gönderildi.');
    } catch (err: unknown) {
      setErrorMsg(getTurkishAuthErrorMessage(err));
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSignOutAccount = async () => {
    pendingAutoEnterRef.current = null;
    clearCredentials();
    setAuthBusy(true);
    setErrorMsg('');
    setInfoMsg('');
    try {
      await signOutBureau();
    } catch {
      setErrorMsg('Oturum kapatılamadı. Lütfen tekrar çıkış yapın.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleKvkkScroll = () => {
    const el = kvkkScrollRef.current;
    if (!el) return;
    if (el.scrollHeight - el.scrollTop - el.clientHeight <= 24) {
      setKvkkModalScrolledToEnd(true);
    }
  };

  useEffect(() => {
    if (!showKvkkModal) return;
    setKvkkModalScrolledToEnd(false);
    const raf = window.requestAnimationFrame(() => {
      const el = kvkkScrollRef.current;
      if (el && el.scrollHeight <= el.clientHeight + 24) {
        setKvkkModalScrolledToEnd(true);
      }
    });
    return () => window.cancelAnimationFrame(raf);
  }, [showKvkkModal]);

  const inputBoxClass = isLight
    ? 'bg-zinc-100/95 border-zinc-300 text-zinc-900 placeholder:text-zinc-400 focus-within:border-red-500/80'
    : 'bg-[#0b0c10]/95 border-white/[0.10] text-zinc-100 placeholder:text-zinc-500 focus-within:border-red-500/75 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]';

  const labelTextClass = `flex items-center gap-1.5 text-[11px] font-bold tracking-wide mb-1.5 ${
    isLight ? 'text-zinc-700' : 'text-zinc-300'
  }`;

  const primaryRedCtaClass =
    'group relative w-full h-12 sm:h-[52px] rounded-xl bg-gradient-to-b from-[#ea2835] via-[#d31724] to-[#ab101b] hover:from-[#f33340] hover:via-[#df1b29] hover:to-[#b8131f] disabled:opacity-45 disabled:pointer-events-none text-white font-extrabold text-[14px] sm:text-[15px] tracking-wide flex items-center justify-center gap-2.5 shadow-[0_10px_28px_rgba(220,38,38,0.42),inset_0_1px_0_rgba(255,255,255,0.22)] transition-all duration-150 active:scale-[0.985] cursor-pointer';

  const activeUser = currentUser;

  return (
    <div
      className={`relative min-h-[100dvh] w-full flex flex-col items-center justify-center px-4 py-6 sm:py-8 overflow-x-hidden overflow-y-auto ${
        isLight ? 'bg-zinc-100 text-zinc-900' : 'bg-[#070709] text-zinc-100'
      }`}
    >
      {/* Background atmosphere */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        {!callCenterImgError && (
          <img
            src="/112-call-center-bg.png"
            alt=""
            aria-hidden="true"
            onError={() => setCallCenterImgError(true)}
            className={`absolute inset-0 w-full h-full object-cover object-center transition-opacity duration-700 ${
              isLight
                ? 'opacity-[0.14] scale-105 blur-[1px]'
                : 'opacity-[0.34] scale-[1.03] saturate-[1.1] contrast-[1.06]'
            }`}
          />
        )}
        <div
          className="absolute inset-0"
          style={{
            background: isLight
              ? 'linear-gradient(180deg, rgba(244,244,245,0.88) 0%, rgba(244,244,245,0.72) 48%, rgba(228,228,231,0.92) 100%)'
              : 'linear-gradient(180deg, rgba(6,7,10,0.84) 0%, rgba(8,9,13,0.68) 42%, rgba(5,6,9,0.94) 100%)',
          }}
        />
        <div
          className="absolute -top-24 left-1/2 -translate-x-1/2 w-[540px] h-[360px] rounded-full blur-3xl"
          style={{
            background: isLight
              ? 'radial-gradient(ellipse at center, rgba(220,38,38,0.14) 0%, transparent 70%)'
              : 'radial-gradient(ellipse at center, rgba(220,38,38,0.22) 0%, transparent 70%)',
          }}
        />
      </div>

      {/* Top-right compact controls (Theme + APK Download on web only) */}
      <div className="fixed top-3.5 right-3.5 sm:top-5 sm:right-5 z-40 flex items-center gap-2">
        {!isCapacitorNative() && !isDesktopApp && (
          <a
            href="/api/apk/download"
            download="Vardiya112.apk"
            title="Android APK İndir"
            aria-label="Android APK İndir"
            className={`h-9 w-9 rounded-full border backdrop-blur-md flex items-center justify-center transition-all cursor-pointer shadow-lg ${
              isLight
                ? 'bg-white/90 hover:bg-white border-zinc-300 text-emerald-700'
                : 'bg-[#121319]/85 hover:bg-[#1a1c24] border-white/15 text-emerald-400'
            }`}
          >
            <Download className="w-4 h-4" />
          </a>
        )}

        <div ref={themeMenuRef} className="relative">
          <button
            type="button"
            onClick={() => setShowThemeMenu((prev) => !prev)}
            aria-label={`Tema Seç (${activeThemePreset.name})`}
            aria-expanded={showThemeMenu}
            className={`min-h-[44px] min-w-[44px] px-3 rounded-full border backdrop-blur-md flex items-center justify-center gap-1.5 text-[11px] font-bold transition-all cursor-pointer shadow-lg ${
              isLight
                ? 'bg-white/90 hover:bg-white border-zinc-300 text-zinc-800'
                : 'bg-[#121319]/85 hover:bg-[#1a1c24] border-white/15 text-zinc-200'
            }`}
          >
            {isLight ? (
              <Sun className="w-3.5 h-3.5 text-amber-500" aria-hidden="true" />
            ) : (
              <Moon className="w-3.5 h-3.5 text-red-400" aria-hidden="true" />
            )}
            <span className="hidden sm:inline">{activeThemePreset.name}</span>
          </button>

          {showThemeMenu && (
            <div
              className={`absolute right-0 mt-2 w-40 rounded-2xl border p-1.5 shadow-2xl backdrop-blur-xl ${
                isLight
                  ? 'bg-white/95 border-zinc-200 text-zinc-900'
                  : 'bg-[#14161e]/95 border-white/15 text-zinc-100'
              }`}
            >
              <div className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider opacity-60 flex items-center gap-1.5">
                <Palette className="w-3 h-3" />
                <span>Görünüm</span>
              </div>
              {loginThemes.map((preset) => {
                const selected = preset.id === activeLoginThemeId;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => handleSelectTheme(preset.id)}
                    className={`w-full px-2.5 py-2 rounded-xl text-xs font-bold flex items-center justify-between transition cursor-pointer ${
                      selected
                        ? 'bg-red-600 text-white'
                        : isLight
                        ? 'hover:bg-zinc-100 text-zinc-700'
                        : 'hover:bg-white/10 text-zinc-300'
                    }`}
                  >
                    <span>{preset.name}</span>
                    {selected && <Check className="w-3.5 h-3.5" />}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Main Centered Login Column */}
      <div className="relative z-10 w-full max-w-[420px] flex flex-col items-center">
        <div className="mb-5 sm:mb-6">
          <Vardiya112HeroLogo isLight={isLight} />
        </div>

        {/* Auth Card */}
        <div
          className={`w-full rounded-[24px] border backdrop-blur-2xl overflow-hidden transition-colors ${
            isLight
              ? 'bg-white/92 border-zinc-200/90 shadow-[0_20px_55px_rgba(0,0,0,0.10)]'
              : 'bg-[#111218]/92 border-white/[0.10] shadow-[0_24px_65px_rgba(0,0,0,0.72),inset_0_1px_0_rgba(255,255,255,0.06)]'
          }`}
        >
          {/* Role Switcher Tabs (Web/Mobile) or Admin-Only Header (Desktop) */}
          {isDesktopApp ? (
            <div
              className={`px-4 py-3 border-b flex items-center justify-center gap-2 ${
                isLight ? 'bg-zinc-100/90 border-zinc-200' : 'bg-[#0b0c10]/90 border-white/[0.07]'
              }`}
            >
              <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-[12px] bg-gradient-to-b from-[#e42431] to-[#b5121d] text-white text-xs sm:text-[13px] font-extrabold shadow-[0_4px_16px_rgba(220,38,38,0.35)]">
                <Crown className="w-3.5 h-3.5 shrink-0" />
                <span>Yönetici Girişi · Masaüstü</span>
              </span>
            </div>
          ) : (
            <div
              className={`relative grid grid-cols-2 p-1.5 border-b ${
                isLight ? 'bg-zinc-100/90 border-zinc-200' : 'bg-[#0b0c10]/90 border-white/[0.07]'
              }`}
            >
              <div
                className={`pointer-events-none absolute top-1.5 bottom-1.5 w-[calc(50%-6px)] rounded-[14px] bg-gradient-to-b from-[#e42431] to-[#b5121d] shadow-[0_4px_16px_rgba(220,38,38,0.35)] transition-transform duration-200 ease-out ${
                  selectedRole === 'admin' ? 'translate-x-full' : 'translate-x-0'
                }`}
                style={{ left: '6px' }}
              />
              <button
                type="button"
                aria-pressed={selectedRole === 'personnel'}
                disabled={authBusy}
                onClick={() => {
                  if (selectedRole === 'personnel') return;
                  clearCredentials();
                  setSelectedRole('personnel');
                  setErrorMsg('');
                  setInfoMsg('');
                }}
                className={`relative z-10 min-h-11 rounded-[14px] text-xs sm:text-[13px] font-extrabold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                  selectedRole === 'personnel'
                    ? 'text-white'
                    : isLight
                    ? 'text-zinc-600 hover:text-zinc-900'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <Users className="w-3.5 h-3.5 shrink-0" />
                <span>Personel Girişi</span>
              </button>
              <button
                type="button"
                aria-pressed={selectedRole === 'admin'}
                disabled={authBusy}
                onClick={() => {
                  if (selectedRole === 'admin') return;
                  clearCredentials();
                  setSelectedRole('admin');
                  setCredentialsSubMode('login');
                  setErrorMsg('');
                  setInfoMsg('');
                }}
                className={`relative z-10 min-h-11 rounded-[14px] text-xs sm:text-[13px] font-extrabold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                  selectedRole === 'admin'
                    ? 'text-white'
                    : isLight
                    ? 'text-zinc-600 hover:text-zinc-900'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <Crown className="w-3.5 h-3.5 shrink-0" />
                <span>Yönetici Girişi</span>
              </button>
            </div>
          )}

          {awaitingApproval && currentUser ? (
            <AccessPendingCard
              uid={currentUser.uid}
              name={deriveWorkerDisplayNameFromUser(currentUser, registeredName || cloudUserProfile?.workerName)}
              accountLabel={getMaskedAccountLabel(currentUser)}
              isLight={isLight}
              onRetry={onRetryAccess}
              onSignOut={() => void handleSignOutAccount()}
            />
          ) : (
          <div className="p-5 sm:p-6 space-y-4">
            {/* Compact Heading + Auth Method Selector */}
            <div className="space-y-3">
              <div key={selectedRole} className="text-center motion-safe:animate-[fadeIn_180ms_ease-out]">
                <h1
                  className={`text-[15px] sm:text-base font-black tracking-tight ${
                    isLight ? 'text-zinc-900' : 'text-white'
                  }`}
                >
                  {selectedRole === 'personnel'
                    ? 'Personel hesabı'
                    : 'Yönetici hesabı'}
                </h1>
                <p
                  className={`mt-0.5 text-[11.5px] leading-relaxed ${
                    isLight ? 'text-zinc-500' : 'text-zinc-400'
                  }`}
                >
                  {selectedRole === 'personnel'
                    ? 'Nöbet çizelgenizi görmek için giriş yapın.'
                    : 'Yetkili olduğunuz birimleri yönetmek için giriş yapın.'}
                </p>
              </div>

              {/* Auth Method Toggle: Google | Şifre ile giriş */}
              <div
                className={`grid grid-cols-2 p-1 rounded-xl border ${
                  isLight
                    ? 'bg-zinc-100 border-zinc-200/90'
                    : 'bg-[#0b0c10] border-white/[0.08]'
                }`}
              >
                <button
                  type="button"
                  aria-pressed={authMethod === 'google'}
                  disabled={authBusy}
                  onClick={() => {
                    if (authMethod === 'google') return;
                    clearCredentials();
                    setAuthMethod('google');
                    setErrorMsg('');
                    setInfoMsg('');
                  }}
                  className={`min-h-11 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                    authMethod === 'google'
                      ? isLight
                        ? 'bg-white text-zinc-900 shadow-sm'
                        : 'bg-[#1c1e28] text-white shadow-sm'
                      : isLight
                      ? 'text-zinc-500 hover:text-zinc-800'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  <GoogleGLogo className="w-3.5 h-3.5 shrink-0" />
                  <span>Google Hesabı</span>
                </button>
                <button
                  type="button"
                  aria-pressed={authMethod === 'credentials'}
                  disabled={authBusy}
                  onClick={() => {
                    if (authMethod === 'credentials') return;
                    clearCredentials();
                    setAuthMethod('credentials');
                    if (selectedRole === 'admin') {
                      setCredentialsSubMode('login');
                    }
                    setErrorMsg('');
                    setInfoMsg('');
                  }}
                  className={`min-h-11 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                    authMethod === 'credentials'
                      ? isLight
                        ? 'bg-white text-zinc-900 shadow-sm'
                        : 'bg-[#1c1e28] text-white shadow-sm'
                      : isLight
                      ? 'text-zinc-500 hover:text-zinc-800'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  <KeyRound className="w-3.5 h-3.5 shrink-0 text-red-500" />
                  <span>Şifre ile giriş</span>
                </button>
              </div>
            </div>

            {/* Active Session Notice (if already authenticated in Firebase while on login screen) */}
            {activeUser && (
              <div
                className={`px-3 py-2.5 rounded-xl border flex items-center justify-between gap-2 text-xs ${
                  isLight
                    ? 'bg-zinc-50 border-zinc-200 text-zinc-800'
                    : 'bg-white/[0.04] border-white/[0.09] text-zinc-200'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0" />
                  <div className="min-w-0">
                    <div className="font-bold truncate text-[12px]">
                      Aktif oturum
                    </div>
                    <div className="text-[10.5px] opacity-70 truncate">
                      {getMaskedAccountLabel(activeUser)}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={authBusy}
                  onClick={() => void handleSignOutAccount()}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold flex items-center gap-1 shrink-0 transition cursor-pointer ${
                    isLight
                      ? 'bg-zinc-200/80 hover:bg-zinc-300 text-zinc-800'
                      : 'bg-white/[0.08] hover:bg-white/[0.14] text-zinc-200'
                  }`}
                >
                  <LogOut className="w-3 h-3" />
                  <span>Çıkış</span>
                </button>
              </div>
            )}

            {/* GS-Only Helpful Redirect Card on Admin Tab */}
            {selectedRole === 'admin' && activeUser && adminDocResolved && isGsOnly && (
              <div
                className={`p-3.5 rounded-xl border space-y-2.5 ${
                  isLight
                    ? 'bg-amber-50 border-amber-300 text-amber-950'
                    : 'bg-amber-950/35 border-amber-500/40 text-amber-100'
                }`}
              >
                <div className="flex items-start gap-2 text-xs leading-relaxed">
                  <ShieldCheck className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-extrabold">Grup Sorumlusu (GS) Yetkisi</div>
                    <p className="mt-0.5 opacity-90 text-[11.5px]">
                      {isDesktopApp
                        ? 'Masaüstü uygulaması yalnızca kurum yöneticileri içindir. Grup sorumluları onay işlemlerini mobil veya web personel ekranından yapabilir.'
                        : 'Grup sorumluları için yönetici paneline giriş gerekmez. Onay işlemlerinizi doğrudan kendi personel sayfanızdan yapabilirsiniz.'}
                    </p>
                  </div>
                </div>
                {!isDesktopApp && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedRole('personnel');
                      setKvkkAccepted(true);
                      completePersonnelEntry(activeUser);
                    }}
                    className="w-full h-9 rounded-lg bg-amber-500 hover:bg-amber-400 text-zinc-950 text-xs font-extrabold flex items-center justify-center gap-1.5 transition cursor-pointer"
                  >
                    <span>Personel Sayfama Geç</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            )}

            {/* Error & Info Banners */}
            {errorMsg && (
              <div
                role="alert"
                className={`px-3.5 py-3 rounded-xl border text-[11.5px] font-semibold space-y-2.5 leading-relaxed ${
                  isLight
                    ? 'bg-red-50 border-red-300 text-red-900'
                    : 'bg-red-950/45 border-red-500/40 text-red-100'
                }`}
              >
                <div className="flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-red-500 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{errorMsg}</span>
                </div>
                {canRetryGoogle && authMethod === 'google' && (
                  <button
                    type="button"
                    disabled={authBusy}
                    onClick={() => void handleDirectGoogleLogin()}
                    className={`w-full min-h-[44px] px-3 py-2 rounded-lg text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition cursor-pointer disabled:opacity-50 ${
                      isLight
                        ? 'bg-red-600 hover:bg-red-700 text-white'
                        : 'bg-red-600 hover:bg-red-500 text-white'
                    }`}
                  >
                    <RefreshCw className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>Tekrar dene</span>
                  </button>
                )}
              </div>
            )}

            {infoMsg && (
              <div role="status"
                className={`px-3 py-2.5 rounded-xl border text-[11.5px] font-semibold flex items-start gap-2 leading-relaxed ${
                  isLight
                    ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                    : 'bg-emerald-950/40 border-emerald-500/40 text-emerald-200'
                }`}
              >
                <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                <span>{infoMsg}</span>
              </div>
            )}

            {/* AUTH METHOD 1: SINGLE-BUTTON GOOGLE SIGN-IN */}
            {authMethod === 'google' ? (
              <div className="space-y-3.5 pt-1 motion-safe:animate-[fadeIn_180ms_ease-out]">
                {selectedRole === 'personnel' && (
                  <div className="flex items-start gap-2.5">
                    <button
                      type="button"
                      role="checkbox"
                      aria-checked={kvkkAccepted}
                      aria-label="KVKK aydınlatma metnini okudum, kullanım koşullarını kabul ediyorum"
                      onClick={() => {
                        setKvkkAccepted((prev) => !prev);
                        setErrorMsg('');
                      }}
                      className={`mt-0.5 w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition cursor-pointer ${
                        kvkkAccepted
                          ? 'bg-red-600 border-red-500 text-white shadow-sm shadow-red-600/40'
                          : isLight
                          ? 'bg-white border-zinc-400 hover:border-red-500'
                          : 'bg-[#0b0c10] border-white/25 hover:border-red-400'
                      }`}
                    >
                      {kvkkAccepted && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                    </button>
                    <div className="text-[11.5px] leading-snug">
                      <span
                        onClick={() => {
                          setKvkkAccepted((prev) => !prev);
                          setErrorMsg('');
                        }}
                        className={`cursor-pointer ${isLight ? 'text-zinc-700' : 'text-zinc-300'}`}
                      >
                        KVKK aydınlatma metnini okudum, kullanım koşullarını kabul ediyorum.
                      </span>{' '}
                      <button
                        type="button"
                        onClick={() => setShowKvkkModal(true)}
                        className="inline-flex items-center gap-1 text-red-500 hover:text-red-400 font-bold underline underline-offset-2 cursor-pointer ml-0.5"
                      >
                        <FileText className="w-3 h-3 shrink-0" />
                        <span>Metni Oku</span>
                      </button>
                    </div>
                  </div>
                )}

                <button
                  type="button"
                  disabled={authBusy}
                  onClick={() => void handleDirectGoogleLogin()}
                  className={primaryRedCtaClass}
                >
                  <span className="w-6 h-6 rounded-full bg-white flex items-center justify-center shadow-sm shrink-0">
                    <GoogleGLogo className="w-3.5 h-3.5" />
                  </span>
                  <span>
                    {authBusy
                      ? isElectronApp
                        ? 'Tarayıcıda Giriş Bekleniyor...'
                        : 'Giriş Yapılıyor...'
                      : selectedRole === 'admin' && activeUser && canEnterPortalAsAdmin
                      ? 'Yönetici Paneline Gir'
                      : 'Google ile Giriş Yap'}
                  </span>
                  <ChevronRight className="w-4 h-4 absolute right-4 opacity-85 group-hover:translate-x-0.5 transition-transform" />
                </button>

                {isElectronApp && authBusy && (
                  <button
                    type="button"
                    onClick={() => void handleCancelDesktopGoogleLogin()}
                    className={`w-full min-h-[38px] rounded-xl border text-xs font-bold transition cursor-pointer ${
                      isLight
                        ? 'bg-zinc-100 hover:bg-zinc-200 border-zinc-300 text-zinc-700'
                        : 'bg-white/[0.05] hover:bg-white/[0.1] border-white/10 text-zinc-300'
                    }`}
                  >
                    Tarayıcı Girişini İptal Et
                  </button>
                )}
              </div>
            ) : (
              /* AUTH METHOD 2: USERNAME & PASSWORD */
              <form onSubmit={(e) => void handleCredentialsSubmit(e)} className="space-y-3 motion-safe:animate-[fadeIn_180ms_ease-out]">
                {selectedRole === 'personnel' && (
                  <div className="flex items-center justify-center gap-4 pb-0.5">
                    <button
                      type="button"
                      aria-pressed={credentialsSubMode === 'login'}
                      disabled={authBusy}
                      onClick={() => {
                        if (credentialsSubMode === 'login') return;
                        clearCredentials();
                        setCredentialsSubMode('login');
                        setErrorMsg('');
                        setInfoMsg('');
                      }}
                      className={`text-xs font-extrabold pb-1 border-b-2 transition cursor-pointer ${
                        credentialsSubMode === 'login'
                          ? 'border-red-500 text-red-500'
                          : isLight
                          ? 'border-transparent text-zinc-500 hover:text-zinc-800'
                          : 'border-transparent text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      Giriş Yap
                    </button>
                    <button
                      type="button"
                      aria-pressed={credentialsSubMode === 'register'}
                      disabled={authBusy}
                      onClick={() => {
                        if (credentialsSubMode === 'register') return;
                        clearCredentials();
                        setCredentialsSubMode('register');
                        setErrorMsg('');
                        setInfoMsg('');
                      }}
                      className={`text-xs font-extrabold pb-1 border-b-2 transition flex items-center gap-1 cursor-pointer ${
                        credentialsSubMode === 'register'
                          ? 'border-red-500 text-red-500'
                          : isLight
                          ? 'border-transparent text-zinc-500 hover:text-zinc-800'
                          : 'border-transparent text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      <UserPlus className="w-3.5 h-3.5" />
                      <span>Yeni Hesap Oluştur</span>
                    </button>
                  </div>
                )}

                {selectedRole === 'personnel' && credentialsSubMode === 'register' && (
                  <div>
                    <label htmlFor="login-name" className={labelTextClass}>
                      <UserIcon className="w-3.5 h-3.5 text-red-500 shrink-0" />
                      <span>Ad Soyad</span>
                    </label>
                    <div className={`h-11 px-3 rounded-xl border flex items-center ${inputBoxClass}`}>
                      <input
                        id="login-name" type="text"
                        autoComplete="name"
                        value={fullNameInput}
                        onChange={(e) => setFullNameInput(e.target.value)}
                        placeholder="Örn: Ahmet Yılmaz"
                        className="w-full bg-transparent text-xs sm:text-[13px] font-semibold outline-none"
                      />
                    </div>
                  </div>
                )}

                <div>
                  <label htmlFor="login-identifier" className={labelTextClass}>
                    <UserIcon className="w-3.5 h-3.5 text-red-500 shrink-0" />
                    <span>
                      {selectedRole === 'admin'
                        ? 'Yetkili E-posta Adresi'
                        : 'Kullanıcı Adı veya E-posta'}
                    </span>
                  </label>
                  <div className={`h-11 px-3 rounded-xl border flex items-center ${inputBoxClass}`}>
                    <input
                      id="login-identifier" type={selectedRole === 'admin' ? 'email' : 'text'}
                      autoComplete="username"
                      value={identifierInput}
                      onChange={(e) => setIdentifierInput(e.target.value)}
                      placeholder={
                        selectedRole === 'admin'
                          ? 'yonetici@kurum.gov.tr'
                          : 'kullanici.adi veya ornek@gmail.com'
                      }
                      className="w-full bg-transparent text-xs sm:text-[13px] font-semibold outline-none"
                    />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label htmlFor="login-password" className="flex items-center gap-1.5 text-[11px] font-bold tracking-wide text-inherit opacity-85">
                      <Lock className="w-3.5 h-3.5 text-red-500 shrink-0" />
                      <span>Şifre</span>
                    </label>
                    {credentialsSubMode === 'login' && (
                      <button
                        type="button"
                        onClick={() => void handleForgotPassword()}
                        className="text-[11px] font-bold text-red-500 hover:text-red-400 cursor-pointer"
                      >
                        Şifremi Unuttum
                      </button>
                    )}
                  </div>
                  <div
                    className={`h-11 px-3 rounded-xl border flex items-center gap-2 ${inputBoxClass}`}
                  >
                    <input
                      id="login-password" type={showPassword ? 'text' : 'password'}
                      autoComplete={
                        credentialsSubMode === 'register' ? 'new-password' : 'current-password'
                      }
                      value={passwordInput}
                      onChange={(e) => setPasswordInput(e.target.value)}
                      placeholder="En az 6 karakter"
                      className="w-full bg-transparent text-xs sm:text-[13px] font-semibold outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Şifreyi Gizle' : 'Şifreyi Göster'}
                      className="-mr-3 grid size-11 place-items-center opacity-75 hover:opacity-100 cursor-pointer shrink-0"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {selectedRole === 'personnel' && (
                  <div className="flex items-start gap-2.5 pt-0.5">
                    <button
                      type="button"
                      role="checkbox"
                      aria-checked={kvkkAccepted}
                      aria-label="KVKK aydınlatma metnini okudum, kullanım koşullarını kabul ediyorum"
                      onClick={() => {
                        setKvkkAccepted((prev) => !prev);
                        setErrorMsg('');
                      }}
                      className={`mt-0.5 w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition cursor-pointer ${
                        kvkkAccepted
                          ? 'bg-red-600 border-red-500 text-white shadow-sm shadow-red-600/40'
                          : isLight
                          ? 'bg-white border-zinc-400 hover:border-red-500'
                          : 'bg-[#0b0c10] border-white/25 hover:border-red-400'
                      }`}
                    >
                      {kvkkAccepted && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                    </button>
                    <div className="text-[11.5px] leading-snug">
                      <span
                        onClick={() => {
                          setKvkkAccepted((prev) => !prev);
                          setErrorMsg('');
                        }}
                        className={`cursor-pointer ${isLight ? 'text-zinc-700' : 'text-zinc-300'}`}
                      >
                        KVKK aydınlatma metnini okudum, kullanım koşullarını kabul ediyorum.
                      </span>{' '}
                      <button
                        type="button"
                        onClick={() => setShowKvkkModal(true)}
                        className="inline-flex items-center gap-1 text-red-500 hover:text-red-400 font-bold underline underline-offset-2 cursor-pointer ml-0.5"
                      >
                        <FileText className="w-3 h-3 shrink-0" />
                        <span>Metni Oku</span>
                      </button>
                    </div>
                  </div>
                )}

                <button type="submit" disabled={authBusy} className={primaryRedCtaClass}>
                  <span>
                    {authBusy
                      ? 'İşleniyor...'
                      : credentialsSubMode === 'register' && selectedRole === 'personnel'
                      ? 'Hesap Oluştur ve Giriş Yap'
                      : 'Giriş Yap'}
                  </span>
                  <ChevronRight className="w-4 h-4 absolute right-4 opacity-85 group-hover:translate-x-0.5 transition-transform" />
                </button>
              </form>
            )}
          </div>
          )}
        </div>
      </div>

      {/* KVKK Modal */}
      {showKvkkModal && (
        <div
          onClick={() => setShowKvkkModal(false)}
          className="fixed inset-0 z-[70] bg-black/80 backdrop-blur-sm flex items-center justify-center p-3.5"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`w-full max-w-md max-h-[82dvh] rounded-2xl border shadow-2xl flex flex-col overflow-hidden ${
              isLight
                ? 'bg-white border-zinc-200 text-zinc-900'
                : 'bg-[#12131a] border-white/15 text-zinc-100'
            }`}
          >
            <div
              className={`px-4 py-3 border-b flex items-center justify-between gap-2 ${
                isLight ? 'bg-zinc-50 border-zinc-200' : 'bg-[#181922] border-white/10'
              }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                <FileText className="w-4 h-4 text-red-500 shrink-0" />
                <h2 className="text-xs sm:text-sm font-black truncate">
                  KVKK aydınlatma metni ve koşullar
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowKvkkModal(false)}
                className="w-7 h-7 rounded-lg bg-zinc-800/70 hover:bg-zinc-700 text-zinc-200 flex items-center justify-center cursor-pointer"
                aria-label="Kapat"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div
              ref={kvkkScrollRef}
              onScroll={handleKvkkScroll}
              className="flex-1 overflow-y-auto p-4 space-y-3 text-xs leading-relaxed"
            >
              <LegalText sections={[...KVKK_NOTICE, ...TERMS_OF_USE]} isLight={isLight} />
            </div>

            <div
              className={`px-4 py-3 border-t flex items-center justify-between gap-2 ${
                isLight ? 'bg-zinc-50 border-zinc-200' : 'bg-[#181922] border-white/10'
              }`}
            >
              <span
                className={`text-[11px] font-semibold ${
                  kvkkModalScrolledToEnd ? 'text-emerald-500' : 'text-zinc-400'
                }`}
              >
                {kvkkModalScrolledToEnd ? 'Metin okundu' : 'Aydınlatma metni'}
              </span>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setShowKvkkModal(false)}
                  className={`px-3 py-2 rounded-xl text-xs font-bold cursor-pointer ${
                    isLight
                      ? 'bg-zinc-200 text-zinc-700 hover:bg-zinc-300'
                      : 'bg-zinc-800 text-zinc-300 hover:bg-zinc-700'
                  }`}
                >
                  Kapat
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setKvkkAccepted(true);
                    setErrorMsg('');
                    setShowKvkkModal(false);
                  }}
                  className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-red-600 to-red-700 hover:from-red-500 hover:to-red-600 text-white text-xs font-extrabold cursor-pointer shadow-md shadow-red-600/25"
                >
                  Okudum, kabul ediyorum
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
