import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { KVKK_NOTICE, TERMS_OF_USE } from '../legal/kvkk';
import { LegalText } from './privacy/LegalText';
import { User } from 'firebase/auth';
import {
  AppRoleMode,
  AppSettings,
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
import { useBackLayer } from './admin/backLayers';
import { Btn, Card, CheckRow, Field, IconBtn, LinkBtn, Notice, Segmented, Sheet, TextInput, useWide, yaScope } from './admin/ui';
import { IntroSlides } from './login/IntroSlides';
import { formatTitleCaseTR } from '../storage';
import { ArrowLeft, Eye, EyeOff, Moon, Sun, X } from 'lucide-react';
import {
  isDesktopAdminOnlyMode,
  isElectronDesktop,
} from '../services/platform/platformService';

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
    kvkkAccepted?: boolean;
  }) => void;
}

const CONSENT_TEXT = 'Devam etmek için metni oku ve kutuyu işaretle.';
const GS_ONLY_TEXT = 'Grup sorumluları yönetici paneline girmez. İzin ve takasları kendi personel sayfandan onaylarsın.';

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

  // Kutu yalnız oturumu açık kişinin önceki onayıyla dolu gelir. Çıkış yapılmış telefonda kimin gireceği
  // bilinmez; önceki kullanıcının onayı yeni gelen kişinin yerine geçmesin.
  const [kvkkAccepted, setKvkkAccepted] = useState<boolean>(() =>
    Boolean(currentUser && (settings.kvkkAccepted || cloudUserProfile?.kvkkAccepted))
  );
  const [consentMissing, setConsentMissing] = useState<boolean>(false);
  const consentRef = useRef<HTMLDivElement>(null);
  const [showKvkkModal, setShowKvkkModal] = useState<boolean>(false);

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
    if (currentUser && (settings.kvkkAccepted || cloudUserProfile?.kvkkAccepted)) {
      setKvkkAccepted(true);
    }
  }, [currentUser, settings.kvkkAccepted, cloudUserProfile?.kvkkAccepted]);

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
          'Bu hesap hiçbir birimin personel listesinde bulunamadı. Kurum yöneticinden adını listeye eklemesini iste.'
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
        setErrorMsg(GS_ONLY_TEXT);
        return;
      }

      if (!canAccessAdminPortal(isSuperAdmin, myAdminDoc)) {
        pendingAutoEnterRef.current = null;
        setAuthBusy(false);
        if (!user.emailVerified) {
          setErrorMsg(
            'Önce e-posta adresini doğrula: gelen kutundaki bağlantıya bas, sonra yeniden dene. Google ile girersen buna gerek kalmaz.'
          );
        } else {
          setErrorMsg(
            'Bu hesabın yönetici yetkisi yok. Ana yöneticiden e-posta adresini birimine yönetici olarak eklemesini iste.'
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

  /** Onay kutusu boşsa uyarı kutunun altında çıkar ve kutu görünür yere gelir. */
  const hasConsent = () => {
    if (kvkkAccepted) return true;
    setConsentMissing(true);
    consentRef.current?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    return false;
  };

  const handleDirectGoogleLogin = async () => {
    setErrorMsg('');
    setCanRetryGoogle(false);
    setInfoMsg('');

    if (!hasConsent()) return;

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setCanRetryGoogle(true);
      setErrorMsg('İnternet bağlantın yok. Bağlanınca yeniden dene.');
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
        'Tarayıcın açıldı. Orada Google hesabını seç, sonra buraya dön.'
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

    if (!hasConsent()) return;

    const cleanIdentifier = identifierInput.trim();
    const cleanFullName = fullNameInput.replace(/\s+/g, ' ').trim();

    if (!cleanIdentifier) {
      setErrorMsg(
        selectedRole === 'admin'
          ? 'E-posta adresini yaz.'
          : 'Kullanıcı adını ya da e-posta adresini yaz.'
      );
      return;
    }

    if (passwordInput.length < 6) {
      setErrorMsg('Şifre en az 6 karakter olmalı.');
      return;
    }

    if (credentialsSubMode === 'register' && selectedRole === 'personnel' && cleanFullName.length < 3) {
      setErrorMsg('Adını ve soyadını yaz. Çizelgedeki adınla eşleştirilecek.');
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
          setInfoMsg('Doğrulama e-postası gönderildi. Gelen kutuna bak.');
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
        'Önce kayıtlı e-posta adresini yukarıya yaz, bağlantıyı oraya gönderelim.'
      );
      return;
    }
    setAuthBusy(true);
    try {
      await sendPasswordResetForUser(identifierInput);
      setInfoMsg('Şifre sıfırlama bağlantısı e-postana gönderildi.');
    } catch (err: unknown) {
      setErrorMsg(getTurkishAuthErrorMessage(err));
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSignOutAccount = async () => {
    pendingAutoEnterRef.current = null;
    clearCredentials();
    setKvkkAccepted(false);
    setAuthBusy(true);
    setErrorMsg('');
    setInfoMsg('');
    try {
      await signOutBureau();
    } catch {
      setErrorMsg('Oturum kapatılamadı. Yeniden dene.');
    } finally {
      setAuthBusy(false);
    }
  };

  const wide = useWide();
  // Telefonda önce slaytlar görünür; açık oturum varsa giriş penceresi kendiliğinden açılır.
  const [panelOpen, setPanelOpen] = useState(false);
  const panelRef = useRef<HTMLElement>(null);
  const openerRef = useRef<HTMLElement | null>(null);
  useEffect(() => {
    if (currentUser) setPanelOpen(true);
  }, [currentUser]);
  // Ekran okuyucu ve klavye kullanan da pencereyle birlikte ilerlesin; yazı alanı seçilmez ki klavye açılmasın.
  useEffect(() => {
    if (wide || !panelOpen) return;
    openerRef.current = document.activeElement as HTMLElement | null;
    panelRef.current?.focus({ preventScroll: true });
    return () => openerRef.current?.focus?.({ preventScroll: true });
  }, [panelOpen, wide]);
  const closePanel = () => {
    if (!authBusy) setPanelOpen(false);
  };
  useBackLayer(panelOpen && !wide, closePanel);

  const clearMessages = () => {
    setErrorMsg('');
    setInfoMsg('');
    setConsentMissing(false);
    setCanRetryGoogle(false);
  };
  const chooseRole = (role: AppRoleMode) => {
    if (role === selectedRole || authBusy) return;
    clearCredentials();
    clearMessages();
    setSelectedRole(role);
    if (role === 'admin') setCredentialsSubMode('login');
  };
  const chooseMethod = (method: AuthMethodTab, mode: CredentialsSubMode = 'login') => {
    if (authBusy) return;
    clearCredentials();
    clearMessages();
    setAuthMethod(method);
    setCredentialsSubMode(mode);
  };
  const openLogin = (role: AppRoleMode, register = false) => {
    chooseRole(role);
    chooseMethod(register ? 'credentials' : 'google', register ? 'register' : 'login');
    setPanelOpen(true);
  };
  // Şifre ekranındayken telefonun geri tuşu önce giriş seçeneklerine döner.
  const onPassword = authMethod === 'credentials';
  useBackLayer(panelOpen && !wide && onPassword, () => chooseMethod('google'));

  const isAdminLogin = selectedRole === 'admin';
  // Grup sorumlusu bu girişten geçemez; form yerine yol gösteren kart çıkar.
  const gsBlocked = isAdminLogin && Boolean(currentUser) && adminDocResolved && isGsOnly;
  const registering = credentialsSubMode === 'register' && !isAdminLogin;
  // Yönetici girişi de onayı kaydettiği için metin iki girişte de gösterilir.
  const consent = (
    <div ref={consentRef} className="flex flex-col gap-1">
      <div className={`flex items-center gap-1 rounded-[14px] border bg-ya-card pl-3.5 ${consentMissing ? 'border-ya-red' : 'border-ya-line'}`}>
        <div className="flex-1 min-w-0 py-0.5">
          <CheckRow
            checked={kvkkAccepted}
            onChange={(checked) => {
              setKvkkAccepted(checked);
              setConsentMissing(false);
            }}
          >
            <span className="block text-sm leading-snug">KVKK aydınlatma metnini okudum, kullanım koşullarını kabul ediyorum.</span>
          </CheckRow>
        </div>
        <LinkBtn className="my-0 px-3.5 shrink-0" onClick={() => setShowKvkkModal(true)}>
          Metni oku
        </LinkBtn>
      </div>
      {consentMissing && (
        <p role="alert" className="text-sm font-semibold leading-snug text-ya-red">
          {CONSENT_TEXT}
        </p>
      )}
    </div>
  );

  // İletiler asıl düğmenin hemen üstünde çıkar; klavye açıkken de görünür.
  const messages = (
    <>
      {errorMsg && !gsBlocked && <Notice tone="error">{errorMsg}</Notice>}
      {infoMsg && <Notice>{infoMsg}</Notice>}
    </>
  );

  const googleLogin = (
    <div className="flex flex-col gap-3.5">
      {consent}
      {messages}
      <Btn
        big
        busy={authBusy}
        kind="solid"
        icon={
          !currentUser && (
            <span className="w-7 h-7 -ml-1 rounded-full bg-white grid place-items-center shrink-0">
              <GoogleGLogo className="w-[18px] h-[18px]" />
            </span>
          )
        }
        onClick={() => void handleDirectGoogleLogin()}
      >
        {authBusy
          ? isElectronApp
            ? 'Tarayıcıda giriş bekleniyor'
            : 'Giriş yapılıyor'
          : currentUser
          ? isAdminLogin && canEnterPortalAsAdmin
            ? 'Yönetici paneline gir'
            : 'Bu hesapla devam et'
          : canRetryGoogle
          ? 'Google ile yeniden dene'
          : 'Google ile giriş yap'}
      </Btn>
      {isElectronApp && authBusy && <Btn onClick={() => void handleCancelDesktopGoogleLogin()}>Tarayıcıdaki girişi iptal et</Btn>}
      {!currentUser && (
        <Btn big disabled={authBusy} onClick={() => chooseMethod('credentials')}>
          {isAdminLogin ? 'E-posta ve şifreyle gir' : 'Kullanıcı adı ve şifreyle gir'}
        </Btn>
      )}
      {!currentUser && !isAdminLogin && (
        <p className="flex flex-wrap items-center justify-center gap-x-1.5 text-sm text-ya-sub">
          Hesabın yok mu?
          <LinkBtn className="my-0" disabled={authBusy} onClick={() => chooseMethod('credentials', 'register')}>
            Hesap oluştur
          </LinkBtn>
        </p>
      )}
    </div>
  );

  const passwordLogin = (
    <form onSubmit={(e) => void handleCredentialsSubmit(e)} noValidate className="pt-1.5 flex flex-col gap-3.5">
      {registering && (
        <Field label="Adın soyadın" hint="Çizelgede nasıl yazıyorsa öyle yaz.">
          <TextInput autoComplete="name" enterKeyHint="next" value={fullNameInput} onChange={(e) => setFullNameInput(e.target.value)} />
        </Field>
      )}
      <Field label={isAdminLogin ? 'E-posta adresin' : 'Kullanıcı adın ya da e-posta adresin'}>
        <TextInput
          type={isAdminLogin ? 'email' : 'text'}
          inputMode={isAdminLogin ? 'email' : undefined}
          autoComplete="username"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="next"
          value={identifierInput}
          onChange={(e) => setIdentifierInput(e.target.value)}
        />
      </Field>
      <div className="flex flex-col">
        <Field label="Şifren" hint={registering ? 'En az 6 karakter' : undefined}>
          <span className="relative block">
            <TextInput
              type={showPassword ? 'text' : 'password'}
              autoComplete={registering ? 'new-password' : 'current-password'}
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              enterKeyHint="go"
              className="pr-12"
              value={passwordInput}
              onChange={(e) => setPasswordInput(e.target.value)}
            />
            <IconBtn
              label={showPassword ? 'Şifreyi gizle' : 'Şifreyi göster'}
              className="absolute right-0.5 top-0.5 text-ya-sub"
              onClick={() => setShowPassword((shown) => !shown)}
            >
              {showPassword ? <EyeOff className="w-5 h-5" aria-hidden="true" /> : <Eye className="w-5 h-5" aria-hidden="true" />}
            </IconBtn>
          </span>
        </Field>
        {!registering && (
          <LinkBtn className="self-start my-0" disabled={authBusy} onClick={() => void handleForgotPassword()}>
            Şifremi unuttum
          </LinkBtn>
        )}
      </div>
      {consent}
      {/* Klavye açıkken ve kısa telefonda da asıl düğme hep görünür */}
      <div className="sticky bottom-0 z-[1] -mx-5 -mb-1 px-5 pt-2 pb-1 bg-ya-bg flex flex-col gap-2.5">
        {messages}
        <Btn big kind="solid" type="submit" busy={authBusy}>
          {authBusy ? 'Giriş yapılıyor' : registering ? 'Hesap oluştur' : 'Giriş yap'}
        </Btn>
      </div>
      {!isAdminLogin && (
        <p className="flex flex-wrap items-center justify-center gap-x-1.5 text-sm text-ya-sub">
          {registering ? 'Hesabın var mı?' : 'Hesabın yok mu?'}
          <LinkBtn className="my-0" disabled={authBusy} onClick={() => chooseMethod('credentials', registering ? 'login' : 'register')}>
            {registering ? 'Giriş yap' : 'Hesap oluştur'}
          </LinkBtn>
        </p>
      )}
    </form>
  );

  const waitingCard = awaitingApproval && currentUser;
  const heading = waitingCard
    ? ''
    : registering && onPassword
    ? 'Hesap oluştur'
    : isAdminLogin && (onPassword || isDesktopApp)
    ? 'Yönetici girişi'
    : onPassword
    ? 'Şifreyle giriş'
    : 'Giriş yap';
  const login = (
    <>
      <header className="shrink-0 w-full max-w-[420px] mx-auto pl-5 pr-2.5 pt-3.5 min-h-[58px] flex items-center gap-1">
        {!waitingCard && onPassword && (
          <IconBtn label="Giriş seçeneklerine dön" className="-ml-3" disabled={authBusy} onClick={() => chooseMethod('google')}>
            <ArrowLeft className="w-[22px] h-[22px]" aria-hidden="true" />
          </IconBtn>
        )}
        <h1 className="flex-1 min-w-0 text-2xl font-extrabold tracking-[-0.02em] leading-tight">{heading}</h1>
        {!wide && (
          <IconBtn label="Girişi kapat" disabled={authBusy} onClick={closePanel}>
            <X className="w-[22px] h-[22px]" aria-hidden="true" />
          </IconBtn>
        )}
      </header>
      <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain">
        <div className="w-full max-w-[420px] mx-auto px-5 pt-1 pb-[calc(env(safe-area-inset-bottom,0px)+16px)] flex flex-col gap-4">
          {waitingCard ? (
            <AccessPendingCard
              uid={currentUser.uid}
              name={deriveWorkerDisplayNameFromUser(currentUser, registeredName || cloudUserProfile?.workerName)}
              accountLabel={getMaskedAccountLabel(currentUser)}
              onRetry={onRetryAccess}
              onSignOut={() => void handleSignOutAccount()}
            />
          ) : (
            <>
              {!isDesktopApp && !onPassword && (
                <Segmented<AppRoleMode>
                  label="Nasıl gireceksin?"
                  value={selectedRole}
                  options={[
                    { id: 'personnel', label: 'Personel' },
                    { id: 'admin', label: 'Yönetici' },
                  ]}
                  onChange={chooseRole}
                />
              )}

              {currentUser && (
                <Card className="pl-4 pr-1.5 min-h-14 shrink-0 flex items-center justify-between gap-2">
                  <span className="min-w-0 flex flex-col">
                    <span className="text-[13px] text-ya-sub">Açık hesap</span>
                    <span className="text-[15px] font-semibold break-words">{getMaskedAccountLabel(currentUser)}</span>
                  </span>
                  <Btn kind="ghost" className="shrink-0" disabled={authBusy} onClick={() => void handleSignOutAccount()}>
                    Çıkış yap
                  </Btn>
                </Card>
              )}

              {gsBlocked && currentUser && (
                <Card className="p-4 flex flex-col gap-3">
                  <p className="text-[15px] leading-relaxed">
                    {isDesktopApp
                      ? 'Masaüstü uygulaması kurum yöneticileri içindir. Grup sorumluları onaylarını telefondaki ya da internetteki personel sayfasından verir.'
                      : GS_ONLY_TEXT}
                  </p>
                  {!isDesktopApp && (
                    <Btn
                      kind="solid"
                      onClick={() => {
                        chooseRole('personnel');
                        if (kvkkAccepted) void completePersonnelEntry(currentUser);
                      }}
                    >
                      Personel sayfama geç
                    </Btn>
                  )}
                </Card>
              )}

              {gsBlocked ? messages : onPassword ? passwordLogin : googleLogin}
            </>
          )}
        </div>
      </div>
    </>
  );

  return (
    <div className={`${yaScope(isLight)} relative w-full h-[100dvh] overflow-x-hidden overflow-y-auto bg-ya-bg text-ya-ink`}>
      {/* Pencere açıkken alt sınır kalkar ki klavye açılınca pencere ekrana sığsın */}
      <div className={`h-full flex ${panelOpen && !wide ? '' : 'min-h-[560px]'}`}>
        <IntroSlides
          className="flex-1 min-w-0 h-full"
          covered={panelOpen && !wide}
          onLeave={closePanel}
          topRight={
            <IconBtn
              label={isLight ? 'Koyu görünüme geç' : 'Açık görünüme geç'}
              className="!text-white hover:!bg-white/15"
              onClick={() => onUpdateSettings?.({ ...settings, theme: isLight ? 'dark' : 'light' })}
            >
              {isLight ? <Moon className="w-[22px] h-[22px]" aria-hidden="true" /> : <Sun className="w-[22px] h-[22px]" aria-hidden="true" />}
            </IconBtn>
          }
          actions={
            !wide && (
              <>
                <Btn big kind="solid" onClick={() => openLogin(isDesktopApp ? 'admin' : 'personnel')}>
                  Giriş yap
                </Btn>
                {!isDesktopApp && (
                  <div className="flex flex-wrap items-center justify-center gap-x-6 pt-1">
                    <LinkBtn className="my-0" onClick={() => openLogin('personnel', true)}>
                      Hesap oluştur
                    </LinkBtn>
                    <LinkBtn className="my-0" onClick={() => openLogin('admin')}>
                      Yönetici girişi
                    </LinkBtn>
                  </div>
                )}
              </>
            )
          }
        >
          {!wide && (
            <section ref={panelRef} tabIndex={-1} className="gx-panel outline-none" aria-label="Giriş" inert={!panelOpen}>
              {login}
            </section>
          )}
        </IntroSlides>
        {wide && (
          <main className="w-[480px] shrink-0 h-full border-l border-ya-line bg-ya-bg flex flex-col justify-center [&>div]:flex-initial">
            {login}
          </main>
        )}
      </div>

      {showKvkkModal && (
        <Sheet
          title="Aydınlatma metni ve koşullar"
          isLight={isLight}
          onClose={() => setShowKvkkModal(false)}
          footer={
            <div className="flex gap-2.5">
              <Btn onClick={() => setShowKvkkModal(false)}>Kapat</Btn>
              <Btn
                kind="solid"
                className="flex-1"
                onClick={() => {
                  setKvkkAccepted(true);
                  setConsentMissing(false);
                  setShowKvkkModal(false);
                }}
              >
                Okudum, kabul ediyorum
              </Btn>
            </div>
          }
        >
          <LegalText sections={[...KVKK_NOTICE, ...TERMS_OF_USE]} isLight={isLight} />
        </Sheet>
      )}
    </div>
  );
};
