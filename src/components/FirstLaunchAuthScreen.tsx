import React, { useState, useMemo, useEffect, useRef } from 'react';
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
  findPersonnelUnitMatch,
  getInstitutionMeta,
  resolveSlotPersonnelList,
} from '../services/institutionUnitService';
import { signInBureauWithGoogle, signOutBureau } from '../firebase';
import {
  isSamePersonNameTR,
  toISODate,
  verifyGoogleAccountMatchesPerson,
} from '../shiftEngine';
import { formatTitleCaseTR } from '../storage';
import { THEME_PRESETS, getThemePreset } from '../themes';
import { TURKISH_PROVINCES } from '../utils/weather';
import {
  AlertTriangle,
  Building2,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Crown,
  FileText,
  Info,
  LogOut,
  MapPin,
  Moon,
  Palette,
  ShieldCheck,
  Sun,
  User as UserIcon,
  UserPlus,
  Users,
  X,
} from 'lucide-react';

const LOGIN_COMPATIBLE_THEME_IDS: AppThemeId[] = ['dark', 'light'];

const stripLeadingCityTR = (text: string, city: string): string => {
  const cleanCity = city.trim();
  if (!cleanCity) return text;
  const lowerText = text.toLocaleLowerCase('tr-TR');
  const lowerCity = cleanCity.toLocaleLowerCase('tr-TR');
  if (lowerText.startsWith(lowerCity)) {
    const nextChar = text.slice(cleanCity.length, cleanCity.length + 1);
    if (!nextChar || /[\s\-–—·•:/,()]/.test(nextChar)) {
      return text
        .slice(cleanCity.length)
        .replace(/^[\s\-–—·•:/,]+/, '')
        .trim();
    }
  }
  return text;
};

const formatLoginUnitLabel = (unit: InstitutionUnitDoc, selectedCityName?: string): string => {
  let label = (unit.name || '').trim();
  const cityCandidates = [selectedCityName, unit.city]
    .map((c) => (c || '').trim())
    .filter(Boolean);

  for (const city of cityCandidates) {
    label = stripLeadingCityTR(label, city);
  }

  label = label
    .replace(/^112\b[\s\-–—·•:/]*/iu, '')
    .replace(/^(?:acil\s+çağrı\s+merkezi|açm|acm)\b[\s\-–—·•:/]+/iu, '')
    .replace(/[\s\-–—·•:/]+112$/iu, '')
    .trim();

  if (!label) {
    return getInstitutionMeta(unit.institutionType).shortLabel || unit.name;
  }
  return label;
};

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
    {/* Soft ambient crimson aura behind the logo */}
    <div
      className="pointer-events-none absolute -inset-x-10 -inset-y-4 rounded-full blur-2xl opacity-65 animate-pulse"
      style={{
        background:
          'radial-gradient(circle at 52% 48%, rgba(220, 38, 38, 0.34) 0%, rgba(185, 28, 28, 0.12) 48%, transparent 78%)',
      }}
    />

    {/* Vector Headset + VARDİYA + Heartbeat Pulse + 112 Lockup */}
    <svg
      viewBox="0 0 430 124"
      className="relative z-10 w-[268px] sm:w-[306px] h-auto overflow-visible drop-shadow-[0_6px_22px_rgba(220,38,38,0.28)]"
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

      {/* Left Headset Silhouette wrapping around VARDİYA */}
      {/* Outer Headband Arc */}
      <path
        d="M 44 49 C 46 11, 128 8, 138 43"
        fill="none"
        stroke="url(#v112-red-grad)"
        strokeWidth="7.5"
        strokeLinecap="round"
      />
      {/* Left Earcup Outer Dome */}
      <path
        d="M 33 48 C 21 51, 21 78, 33 81 Z"
        fill="url(#v112-red-grad)"
      />
      {/* Left Earcup Cushion Vertical Pill */}
      <rect
        x="36.5"
        y="43"
        width="10"
        height="41"
        rx="5"
        fill="url(#v112-red-grad)"
      />
      {/* Lower Microphone Boom Arm */}
      <path
        d="M 43 81 C 50 103, 76 111, 102 109"
        fill="none"
        stroke="url(#v112-red-grad)"
        strokeWidth="4.8"
        strokeLinecap="round"
      />
      {/* Microphone Tip Capsule */}
      <rect
        x="96"
        y="103.5"
        width="24"
        height="10.5"
        rx="5.25"
        fill="url(#v112-red-grad)"
      />

      {/* VARDİYA Typography */}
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

      {/* ECG Heartbeat Line under VARDİYA */}
      <path
        d="M 102 95 L 178 95 L 182 90 L 186 101 L 192 78 L 198 113 L 204 86 L 208 99 L 212 95 L 245 95"
        fill="none"
        stroke="url(#v112-red-grad)"
        strokeWidth="2.6"
        strokeLinecap="round"
        strokeLinejoin="round"
        filter="url(#v112-red-glow)"
      />

      {/* Big Bold Italic 112 on the Right */}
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

    {/* Slogan underneath logo — no unnecessary flanking lines */}
    <p
      className={`relative z-10 mt-1 text-[10.5px] sm:text-[11.5px] font-semibold tracking-[0.42em] uppercase ${
        isLight ? 'text-zinc-600' : 'text-zinc-400/90'
      }`}
    >
      DAİMA GÖREVDE
    </p>
  </div>
);

interface FirstLaunchAuthScreenProps {
  settings: AppSettings;
  refHistory: RefRecord[];
  allUnits: InstitutionUnitDoc[];
  activeUnit: InstitutionUnitDoc | null;
  currentUser: User | null;
  myAdminDoc: AuthorizedAdminDoc | null;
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

export const FirstLaunchAuthScreen: React.FC<FirstLaunchAuthScreenProps> = ({
  settings,
  refHistory,
  allUnits,
  activeUnit,
  currentUser,
  cloudUserProfile = null,
  isSuperAdmin,
  isAuthorizedAdmin,
  isLight,
  initialWorkerRole = '',
  initialAvatarColor = 'emerald',
  onUpdateSettings,
  onCompleteLogin,
}) => {
  // Always default to 'personnel' (Personel Girişi) on initial launch
  const [selectedRole, setSelectedRole] = useState<AppRoleMode>('personnel');
  const [showThemeMenu, setShowThemeMenu] = useState<boolean>(false);
  const [callCenterImgError, setCallCenterImgError] = useState<boolean>(false);
  const themeMenuRef = useRef<HTMLDivElement | null>(null);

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
      autoThemeEnabled: false,
    });
    setShowThemeMenu(false);
  };

  // Interactive horizontal touch swipe + smooth sliding height between Personel & Yönetici panels
  const swipeStartRef = useRef<{ x: number; y: number; locked: 'x' | 'y' | null } | null>(null);
  const [swipeOffset, setSwipeOffset] = useState<number>(0);
  const [isSwiping, setIsSwiping] = useState<boolean>(false);
  const personnelPanelRef = useRef<HTMLDivElement | null>(null);
  const adminPanelRef = useRef<HTMLDivElement | null>(null);
  const [activePanelHeight, setActivePanelHeight] = useState<number | undefined>(undefined);

  useEffect(() => {
    const targetEl =
      selectedRole === 'personnel' ? personnelPanelRef.current : adminPanelRef.current;
    if (!targetEl) return;

    const measure = () => {
      const h = Math.ceil(targetEl.getBoundingClientRect().height);
      if (h > 0) setActivePanelHeight(h);
    };

    measure();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(measure);
      ro.observe(targetEl);
      return () => ro.disconnect();
    }
    return undefined;
  }, [selectedRole]);

  // Build list of provinces that have active registered institutions on the server
  const serverProvinces = useMemo(() => {
    const map = new Map<string, { city: string; count: number }>();
    allUnits.forEach((u) => {
      const rawCity = (u.city || 'Kütahya').trim();
      const key = rawCity.toLocaleLowerCase('tr-TR');
      const existing = map.get(key);
      if (existing) {
        existing.count += 1;
      } else {
        map.set(key, { city: rawCity, count: 1 });
      }
    });
    const list = Array.from(map.values());
    list.sort((a, b) => {
      if (isSamePersonNameTR(a.city, 'Kütahya')) return -1;
      if (isSamePersonNameTR(b.city, 'Kütahya')) return 1;
      return a.city.localeCompare(b.city, 'tr');
    });
    return list;
  }, [allUnits]);

  const otherProvinces = useMemo(() => {
    return TURKISH_PROVINCES.filter(
      (p) => !serverProvinces.some((sp) => isSamePersonNameTR(sp.city, p.name))
    );
  }, [serverProvinces]);

  const hasSavedLocalLogin = Boolean(
    settings.onboardingCompleted &&
      (settings.personnelUnitId ||
        settings.activeUnitId ||
        settings.activeWorkerName ||
        settings.appRoleMode === 'admin')
  );

  // Resolve the institution that this personnel ACTUALLY belongs to (never inheriting an admin-browsed institution)
  const personnelOwnMatch = useMemo(
    () =>
      findPersonnelUnitMatch(
        allUnits,
        settings.personnelUnitId,
        [settings.activeWorkerName, cloudUserProfile?.workerName],
        currentUser
      ),
    [
      allUnits,
      settings.personnelUnitId,
      settings.activeWorkerName,
      cloudUserProfile?.workerName,
      currentUser,
    ]
  );

  const initialPersonnelUnit = useMemo(() => {
    if (personnelOwnMatch) return personnelOwnMatch.unit;
    if (settings.personnelUnitId) {
      const bySaved = allUnits.find((u) => u.id === settings.personnelUnitId);
      if (bySaved) return bySaved;
    }
    if (settings.appRoleMode !== 'admin') {
      if (activeUnit) return activeUnit;
      if (settings.activeUnitId) {
        return allUnits.find((u) => u.id === settings.activeUnitId) || null;
      }
    }
    return null;
  }, [
    personnelOwnMatch,
    settings.personnelUnitId,
    settings.appRoleMode,
    settings.activeUnitId,
    activeUnit,
    allUnits,
  ]);

  // Step 1: Selected Province (İl) — defaults to personnel's own institution province
  const [selectedCity, setSelectedCity] = useState<string>(() => {
    if (initialPersonnelUnit?.city) return initialPersonnelUnit.city;
    if (!hasSavedLocalLogin) return '';
    return settings.weatherCity || '';
  });

  // Step 2: Selected Institution Unit ID — defaults to personnel's own institution
  const [selectedUnitId, setSelectedUnitId] = useState<string>(() => {
    if (initialPersonnelUnit?.id) return initialPersonnelUnit.id;
    if (!hasSavedLocalLogin) return '';
    if (settings.personnelUnitId) return settings.personnelUnitId;
    if (settings.appRoleMode !== 'admin' && settings.activeUnitId) return settings.activeUnitId;
    return '';
  });

  // Step 3: Group Index — prefers matched group inside personnel's own institution
  const [selectedGroupIdx, setSelectedGroupIdx] = useState<number | null>(() => {
    if (personnelOwnMatch) return personnelOwnMatch.groupIdx;
    if (!hasSavedLocalLogin) return null;
    return typeof refHistory[0]?.myGroupIdx === 'number' ? refHistory[0].myGroupIdx : null;
  });

  // Step 4: Personnel Name — empty ('') until user selects or saved login exists
  const [workerName, setWorkerName] = useState<string>(() => {
    if (personnelOwnMatch?.memberName) return personnelOwnMatch.memberName;
    if (!hasSavedLocalLogin) return '';
    return settings.activeWorkerName || '';
  });

  const [localRefDate] = useState<string>(() =>
    hasSavedLocalLogin && refHistory[0]?.refDate ? refHistory[0].refDate : toISODate(new Date())
  );
  const [localRefType] = useState<'GUNDUZ' | 'AKSAM'>(() =>
    hasSavedLocalLogin && refHistory[0]?.refType ? refHistory[0].refType : 'GUNDUZ'
  );

  // Mandatory KVKK & Legal Consent State (must read the text before approving)
  const [kvkkAccepted, setKvkkAccepted] = useState<boolean>(() =>
    hasSavedLocalLogin ? Boolean(settings.kvkkAccepted) : false
  );
  const [kvkkReadCompleted, setKvkkReadCompleted] = useState<boolean>(() =>
    hasSavedLocalLogin ? Boolean(settings.kvkkAccepted) : false
  );
  const [showKvkkModal, setShowKvkkModal] = useState<boolean>(false);
  const [kvkkModalScrolledToEnd, setKvkkModalScrolledToEnd] = useState<boolean>(false);
  const kvkkScrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!showKvkkModal) {
      setKvkkModalScrolledToEnd(false);
      return;
    }
    const rafId = window.requestAnimationFrame(() => {
      const el = kvkkScrollRef.current;
      if (!el) return;
      if (el.scrollHeight <= el.clientHeight + 16) {
        setKvkkModalScrolledToEnd(true);
      } else {
        setKvkkModalScrolledToEnd(false);
      }
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [showKvkkModal]);

  const handleKvkkScroll = () => {
    const el = kvkkScrollRef.current;
    if (!el || kvkkModalScrolledToEnd) return;
    if (el.scrollTop + el.clientHeight >= el.scrollHeight - 20) {
      setKvkkModalScrolledToEnd(true);
    }
  };

  const handleKvkkCheckboxInteraction = () => {
    setErrorMsg('');
    if (!kvkkReadCompleted) {
      setShowKvkkModal(true);
      return;
    }
    setHasManuallyEditedForm(true);
    setKvkkAccepted((prev) => !prev);
  };

  const [hasManuallyEditedForm, setHasManuallyEditedForm] = useState<boolean>(false);
  const [hasManuallyEditedAdminForm, setHasManuallyEditedAdminForm] = useState<boolean>(false);
  const [hasRestoredCloudProfile, setHasRestoredCloudProfile] = useState<boolean>(false);

  // Separate Admin (İdari Büro) Form State — completely independent from Personnel Login selections
  const initialAdminUnit = useMemo(() => {
    if (settings.adminUnitId) {
      const byAdminId = allUnits.find((u) => u.id === settings.adminUnitId);
      if (byAdminId) return byAdminId;
    }
    if (settings.appRoleMode === 'admin') {
      if (activeUnit) return activeUnit;
      if (settings.activeUnitId) {
        return allUnits.find((u) => u.id === settings.activeUnitId) || null;
      }
    }
    return null;
  }, [settings.adminUnitId, settings.appRoleMode, settings.activeUnitId, activeUnit, allUnits]);

  const [adminSelectedCity, setAdminSelectedCity] = useState<string>(() => {
    if (initialAdminUnit?.city) return initialAdminUnit.city;
    return '';
  });

  const [adminSelectedUnitId, setAdminSelectedUnitId] = useState<string>(() => {
    if (initialAdminUnit?.id) return initialAdminUnit.id;
    if (settings.adminUnitId) return settings.adminUnitId;
    return '';
  });

  // Strict per-role authentication session tracker:
  // Even if the same person is both an admin and a personnel, authenticating for Personnel NEVER auto-authenticates Admin, and vice versa.
  const [verifiedRoleSession, setVerifiedRoleSession] = useState<AppRoleMode | null>(null);

  const switchRoleTab = (nextRole: AppRoleMode) => {
    setSelectedRole(nextRole);
    setErrorMsg('');
    if (
      nextRole === 'personnel' &&
      personnelOwnMatch &&
      (!hasManuallyEditedForm || selectedUnitId !== personnelOwnMatch.unit.id)
    ) {
      setSelectedCity(personnelOwnMatch.unit.city || '');
      setSelectedUnitId(personnelOwnMatch.unit.id);
      setSelectedGroupIdx(personnelOwnMatch.groupIdx);
      if (personnelOwnMatch.memberName) {
        setWorkerName(personnelOwnMatch.memberName);
      }
    }
  };

  // Restore saved fields once units load, always prioritizing the personnel's own matched institution in personnel tab
  useEffect(() => {
    if (hasManuallyEditedForm) return;

    if (selectedRole === 'personnel' && personnelOwnMatch) {
      if (selectedCity !== (personnelOwnMatch.unit.city || '')) {
        setSelectedCity(personnelOwnMatch.unit.city || '');
      }
      if (selectedUnitId !== personnelOwnMatch.unit.id) {
        setSelectedUnitId(personnelOwnMatch.unit.id);
      }
      if (selectedGroupIdx !== personnelOwnMatch.groupIdx) {
        setSelectedGroupIdx(personnelOwnMatch.groupIdx);
      }
      if (personnelOwnMatch.memberName && workerName !== personnelOwnMatch.memberName) {
        setWorkerName(personnelOwnMatch.memberName);
      }
      if (cloudUserProfile && !hasRestoredCloudProfile) {
        if (cloudUserProfile.kvkkAccepted) {
          setKvkkReadCompleted(true);
          setKvkkAccepted(true);
        }
        setHasRestoredCloudProfile(true);
      }
      return;
    }

    const fallbackUnitId =
      selectedRole === 'admin'
        ? settings.adminUnitId || settings.activeUnitId
        : settings.personnelUnitId ||
          (settings.appRoleMode !== 'admin' ? settings.activeUnitId : '');
    if (hasSavedLocalLogin && allUnits.length > 0 && fallbackUnitId) {
      const savedUnit = allUnits.find((u) => u.id === fallbackUnitId);
      if (savedUnit) {
        if (!selectedCity) setSelectedCity(savedUnit.city || '');
        if (!selectedUnitId) setSelectedUnitId(savedUnit.id);
      }
    }

    if (cloudUserProfile && !hasRestoredCloudProfile) {
      const hasCloudData = Boolean(
        cloudUserProfile.activeUnitId ||
          cloudUserProfile.activeUnitCity ||
          cloudUserProfile.workerName
      );
      if (hasCloudData) {
        const matchedCloudUnit = cloudUserProfile.activeUnitId
          ? allUnits.find((u) => u.id === cloudUserProfile.activeUnitId)
          : undefined;

        const restoredCity =
          matchedCloudUnit?.city || cloudUserProfile.activeUnitCity || selectedCity;
        if (restoredCity) {
          setSelectedCity(restoredCity);
        }
        if (matchedCloudUnit?.id || cloudUserProfile.activeUnitId) {
          setSelectedUnitId(matchedCloudUnit?.id || cloudUserProfile.activeUnitId || '');
        }
        if (
          typeof cloudUserProfile.myGroupIdx === 'number' &&
          cloudUserProfile.myGroupIdx >= 0
        ) {
          setSelectedGroupIdx(cloudUserProfile.myGroupIdx);
        }
        if (cloudUserProfile.workerName) {
          setWorkerName(cloudUserProfile.workerName);
        }
        if (cloudUserProfile.kvkkAccepted) {
          setKvkkReadCompleted(true);
          setKvkkAccepted(true);
        }
        if (!allUnits.length && cloudUserProfile.activeUnitId) {
          return;
        }
      }
      setHasRestoredCloudProfile(true);
    }
  }, [
    allUnits,
    selectedRole,
    personnelOwnMatch,
    hasSavedLocalLogin,
    hasManuallyEditedForm,
    hasRestoredCloudProfile,
    cloudUserProfile,
    settings.activeUnitId,
    settings.personnelUnitId,
    settings.adminUnitId,
    settings.appRoleMode,
    selectedCity,
    selectedUnitId,
    selectedGroupIdx,
    workerName,
    kvkkAccepted,
  ]);

  // Restore saved Admin institution independently once allUnits loads
  useEffect(() => {
    if (hasManuallyEditedAdminForm || allUnits.length === 0) return;
    const savedAdminUnitId =
      settings.adminUnitId || (settings.appRoleMode === 'admin' ? settings.activeUnitId : '');
    if (savedAdminUnitId) {
      const found = allUnits.find((u) => u.id === savedAdminUnitId);
      if (found) {
        if (!adminSelectedCity) setAdminSelectedCity(found.city || '');
        if (!adminSelectedUnitId) setAdminSelectedUnitId(found.id);
      }
    }
  }, [
    allUnits,
    hasManuallyEditedAdminForm,
    settings.adminUnitId,
    settings.appRoleMode,
    settings.activeUnitId,
    adminSelectedCity,
    adminSelectedUnitId,
  ]);

  // Filter server units by Step 1 (selectedCity for Personnel)
  const cityUnits = useMemo(() => {
    if (!selectedCity || selectedCity === '__LOCAL__') return [];
    return allUnits.filter((u) => isSamePersonNameTR(u.city || 'Kütahya', selectedCity));
  }, [allUnits, selectedCity]);

  const chosenUnit = useMemo(() => {
    if (!selectedCity || selectedCity === '__LOCAL__' || !selectedUnitId) return null;
    return cityUnits.find((u) => u.id === selectedUnitId) || null;
  }, [selectedCity, selectedUnitId, cityUnits]);

  // Filter server units by Step 1 (adminSelectedCity for Admin)
  const adminCityUnits = useMemo(() => {
    if (!adminSelectedCity || adminSelectedCity === '__LOCAL__') return [];
    return allUnits.filter((u) => isSamePersonNameTR(u.city || 'Kütahya', adminSelectedCity));
  }, [allUnits, adminSelectedCity]);

  const adminChosenUnit = useMemo(() => {
    if (!adminSelectedCity || adminSelectedCity === '__LOCAL__' || !adminSelectedUnitId)
      return null;
    return adminCityUnits.find((u) => u.id === adminSelectedUnitId) || null;
  }, [adminSelectedCity, adminSelectedUnitId, adminCityUnits]);

  const effectiveNumGroups = chosenUnit ? chosenUnit.numGroups : settings.numGroups;
  const effectiveGroupNames = chosenUnit ? chosenUnit.groupNames : settings.groupNames;
  const effectiveGroupMembers = chosenUnit ? chosenUnit.groupMembers : settings.groupMembers;

  const [errorMsg, setErrorMsg] = useState<string>('');
  const [authBusy, setAuthBusy] = useState<boolean>(false);

  // Personnel list for the selected group on the server
  const groupMemberList = useMemo(() => {
    if (selectedGroupIdx === null || selectedGroupIdx < 0) return [];
    return resolveSlotPersonnelList(
      effectiveGroupNames[selectedGroupIdx],
      effectiveGroupMembers[selectedGroupIdx]
    );
  }, [effectiveGroupNames, effectiveGroupMembers, selectedGroupIdx]);

  useEffect(() => {
    if (selectedGroupIdx !== null && selectedGroupIdx >= effectiveNumGroups) {
      setSelectedGroupIdx(null);
    }
  }, [effectiveNumGroups, selectedGroupIdx]);

  // Verify that the signed-in Google account matches the selected personnel name
  const googleIdentityCheck = useMemo(
    () => verifyGoogleAccountMatchesPerson(workerName, currentUser),
    [workerName, currentUser]
  );

  // If the signed-in Google user matches a member inside the chosen institution, find them for 1-click selection
  const matchedMemberInUnit = useMemo(() => {
    if (!chosenUnit || !currentUser) return null;
    for (let gIdx = 0; gIdx < chosenUnit.numGroups; gIdx++) {
      const members = resolveSlotPersonnelList(
        chosenUnit.groupNames[gIdx],
        chosenUnit.groupMembers[gIdx]
      );
      const found = members.find((m) => verifyGoogleAccountMatchesPerson(m, currentUser).matched);
      if (found) {
        return {
          groupIdx: gIdx,
          groupName: chosenUnit.groupNames[gIdx] || `${gIdx + 1}. Grup`,
          name: found,
        };
      }
    }
    return null;
  }, [chosenUnit, currentUser]);

  const handleGoogleSignIn = async (targetRole: AppRoleMode) => {
    setErrorMsg('');
    setAuthBusy(true);
    try {
      await signInBureauWithGoogle();
      setVerifiedRoleSession(targetRole);
    } catch (err: unknown) {
      const raw = err instanceof Error ? err.message : String(err || '');
      if (raw.includes('popup-closed-by-user') || raw.includes('cancelled-popup-request')) {
        setErrorMsg('Google giriş penceresi kapatıldı.');
      } else {
        setErrorMsg('Google ile giriş yapılamadı. Lütfen tekrar deneyin.');
      }
    } finally {
      setAuthBusy(false);
    }
  };

  const handleGoogleSignOut = async () => {
    setErrorMsg('');
    setVerifiedRoleSession(null);
    try {
      await signOutBureau();
    } catch {
      // ignore
    }
  };

  const isPersonnelSessionVerified = Boolean(currentUser) && verifiedRoleSession === 'personnel';
  const isAdminSessionVerified = Boolean(currentUser) && verifiedRoleSession === 'admin';

  const handlePersonnelSubmit = () => {
    setErrorMsg('');
    const cleanName = formatTitleCaseTR(workerName.trim());

    if (!selectedCity) {
      setErrorMsg('Lütfen il seçimi yapın.');
      return;
    }

    if (selectedCity !== '__LOCAL__' && !chosenUnit) {
      setErrorMsg('Lütfen kurum seçimi yapın.');
      return;
    }

    if (selectedGroupIdx === null || selectedGroupIdx < 0) {
      setErrorMsg('Lütfen nöbet grubunuzu seçin.');
      return;
    }

    if (chosenUnit && groupMemberList.length > 0 && !cleanName) {
      setErrorMsg('Lütfen listeden personel adınızı seçin.');
      return;
    }

    if (!cleanName) {
      setErrorMsg('Lütfen personel adınızı seçin veya girin.');
      return;
    }

    if (!currentUser || !isPersonnelSessionVerified) {
      setErrorMsg('Lütfen Google hesabınızla personel girişini doğrulayın.');
      return;
    }

    if (!verifyGoogleAccountMatchesPerson(cleanName, currentUser).matched) {
      const googleDisplay = isSuperAdmin
        ? currentUser.displayName || 'Google Hesabı'
        : currentUser.displayName || currentUser.email || 'Google Hesabı';
      setErrorMsg(
        `Google hesap adınız ("${googleDisplay}") seçtiğiniz "${cleanName}" ismiyle eşleşmiyor.`
      );
      return;
    }

    if (!kvkkAccepted) {
      setErrorMsg('Devam etmek için KVKK ve Kullanım Koşullarını onaylamalısınız.');
      return;
    }

    onCompleteLogin({
      roleMode: 'personnel',
      selectedUnit: chosenUnit,
      selectedCity: selectedCity !== '__LOCAL__' ? selectedCity : undefined,
      groupIdx: selectedGroupIdx,
      workerName: cleanName,
      workerRole: (initialWorkerRole || '').trim() || '112 Personeli',
      avatarColor: initialAvatarColor || 'emerald',
      localRefDate,
      localRefType,
      kvkkAccepted: true,
    });
  };

  const handleAdminSubmit = (openBureauCreator = false) => {
    setErrorMsg('');
    if (!adminSelectedCity) {
      setErrorMsg('Lütfen il seçimi yapın.');
      return;
    }
    if (adminCityUnits.length > 0 && !adminChosenUnit) {
      setErrorMsg('Lütfen kurum seçimi yapın.');
      return;
    }
    if (!currentUser || !isAdminSessionVerified) {
      setErrorMsg('Lütfen Google hesabınızla yönetici girişini doğrulayın.');
      return;
    }
    if (!isAuthorizedAdmin) {
      setErrorMsg('Bu Google hesabının yönetici yetkisi bulunmuyor.');
      return;
    }
    onCompleteLogin({
      roleMode: 'admin',
      selectedUnit: adminChosenUnit || null,
      selectedCity: adminSelectedCity !== '__LOCAL__' ? adminSelectedCity : undefined,
      groupIdx: adminChosenUnit?.refGroupIdx ?? 0,
      workerName: '',
      openBureauCreator,
      kvkkAccepted: true,
    });
  };

  const maskedAccountLabel = currentUser
    ? isSuperAdmin
      ? currentUser.displayName || 'Ana Yönetici Hesabı'
      : currentUser.displayName || currentUser.email || 'Google Hesabı'
    : '';

  const canEnterPersonnel =
    Boolean(selectedCity) &&
    (selectedCity === '__LOCAL__' || Boolean(chosenUnit)) &&
    selectedGroupIdx !== null &&
    selectedGroupIdx >= 0 &&
    Boolean(workerName.trim()) &&
    isPersonnelSessionVerified &&
    googleIdentityCheck.matched &&
    kvkkAccepted;

  const canEnterAdmin =
    Boolean(adminSelectedCity) &&
    (adminCityUnits.length === 0 || Boolean(adminChosenUnit)) &&
    isAdminSessionVerified &&
    isAuthorizedAdmin;

  // Theme-adaptive anthracite & crimson styling (strictly 2 compatible themes: dark & light)
  const outerCanvasStyle = useMemo<React.CSSProperties>(() => {
    if (isLight) {
      return {
        background:
          'radial-gradient(circle at 50% 10%, rgba(220, 38, 38, 0.09) 0%, #F4F5F8 55%, #E8ECF2 100%)',
      };
    }
    return {
      background:
        'radial-gradient(circle at 50% 8%, rgba(220, 38, 38, 0.18) 0%, #090D16 46%, #040406 100%)',
    };
  }, [isLight]);

  const glassCardClass = isLight
    ? 'bg-white/92 border-zinc-300/90 shadow-[0_16px_45px_rgba(15,23,42,0.12)]'
    : 'bg-[#121318]/88 border-white/[0.09] shadow-[0_20px_55px_rgba(0,0,0,0.82),inset_0_1px_0_rgba(255,255,255,0.08)]';

  const fieldBoxClass = isLight
    ? 'bg-zinc-100/90 border-zinc-300/90 text-zinc-900 focus-within:border-red-500/80'
    : 'bg-[#0b0c10]/95 border-white/[0.11] text-zinc-100 focus-within:border-red-500/75';

  const selectResetClass = `w-full h-full bg-transparent text-xs sm:text-[13px] font-semibold outline-none appearance-none cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed truncate ${
    isLight ? 'text-zinc-900' : 'text-zinc-100'
  }`;

  const optionBgClass = isLight ? 'bg-white text-zinc-900' : 'bg-[#121318] text-zinc-100';

  const labelTextClass = `flex items-center gap-1.5 text-[11.5px] font-semibold mb-1.5 truncate ${
    isLight ? 'text-zinc-700' : 'text-zinc-300'
  }`;

  const activeRedTabClass =
    'bg-gradient-to-b from-[#dc2626] via-[#b91c1c] to-[#991b1b] text-white border border-red-400/60 shadow-[0_0_22px_rgba(220,38,38,0.52),inset_0_1px_1px_rgba(255,255,255,0.28)]';

  const inactiveTabClass = isLight
    ? 'text-zinc-600 hover:text-zinc-900 border border-transparent'
    : 'text-zinc-300/85 hover:text-white border border-transparent';

  const primaryRedCtaClass =
    'group relative w-full h-12 sm:h-[50px] rounded-full bg-gradient-to-r from-[#881313] via-[#dc2626] to-[#991b1b] hover:from-[#991b1b] hover:via-[#ef4444] hover:to-[#b91c1c] active:scale-[0.99] disabled:opacity-45 disabled:pointer-events-none text-white text-sm sm:text-[15px] font-bold tracking-wide border border-red-400/55 shadow-[0_6px_26px_rgba(220,38,38,0.48),inset_0_1px_1px_rgba(255,255,255,0.3)] flex items-center justify-center transition-all duration-200 cursor-pointer overflow-hidden';

  return (
    <div
      style={outerCanvasStyle}
      className={`fixed inset-0 z-50 h-[100dvh] w-full overflow-y-auto overflow-x-hidden select-none ${
        isLight ? 'text-zinc-900' : 'text-zinc-100'
      }`}
    >
      <div className="relative min-h-full w-full flex flex-col justify-center">
      {/* Subtle Ambient Red Light Effects (No harsh/unnecessary top lines) */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden z-0">
        <div
          className="absolute -top-24 left-1/2 -translate-x-1/2 w-[480px] h-[240px] rounded-full blur-3xl opacity-45"
          style={{
            background:
              'radial-gradient(circle, rgba(220, 38, 38, 0.36) 0%, rgba(153, 27, 27, 0.08) 60%, transparent 100%)',
          }}
        />
        <div
          className="absolute top-[38%] -left-24 w-64 h-64 rounded-full blur-3xl opacity-20"
          style={{
            background: `radial-gradient(circle, ${activeThemePreset.accentHex}44 0%, transparent 75%)`,
          }}
        />
        <div
          className="absolute top-[42%] -right-24 w-64 h-64 rounded-full blur-3xl opacity-25"
          style={{
            background: 'radial-gradient(circle, rgba(220, 38, 38, 0.35) 0%, transparent 75%)',
          }}
        />
      </div>

      {/* 5. ALT BÖLÜM: Sinematik 112 Acil Çağrı Merkezi Arka Plan Fotoğrafı */}
      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-[5] w-full max-w-[960px] mx-auto h-[42dvh] min-h-[220px] max-h-[400px] select-none overflow-hidden flex items-stretch">
        {!callCenterImgError ? (
          <div
            className="relative w-full flex-1"
            style={{
              WebkitMaskImage:
                'linear-gradient(to bottom, transparent 0%, rgba(0,0,0,0.35) 22%, rgba(0,0,0,0.86) 52%, black 78%)',
              maskImage:
                'linear-gradient(to bottom, transparent 0%, rgba(0,0,0,0.35) 22%, rgba(0,0,0,0.86) 52%, black 78%)',
            }}
          >
            <img
              src="/assets/login-112-callcenter.png"
              alt="112 Acil Çağrı Merkezi"
              referrerPolicy="no-referrer"
              onError={() => setCallCenterImgError(true)}
              className={`absolute inset-0 w-full h-full object-cover object-[50%_38%] filter blur-[0.45px] brightness-90 contrast-105 ${
                isLight ? 'opacity-80' : 'opacity-85'
              }`}
            />
          </div>
        ) : (
          <div className="w-full flex-1 bg-gradient-to-t from-black via-red-950/25 to-transparent flex items-center justify-center">
            <div className="px-4 py-1.5 rounded-xl border border-red-500/40 bg-black/60 text-red-500 font-black text-sm tracking-widest uppercase">
              112 ACİL ÇAĞRI
            </div>
          </div>
        )}
        <div className="absolute inset-x-0 bottom-0 h-12 bg-gradient-to-t from-black/75 to-transparent z-10" />
      </div>

      {/* Top-Right Compact Theme Selector Button (2 Compatible Themes Only) */}
      <div ref={themeMenuRef} className="fixed top-3 right-3 z-40">
        <button
          type="button"
          onClick={() => setShowThemeMenu((prev) => !prev)}
          title={`Tema Seçimi (${activeThemePreset.name})`}
          aria-label="Tema Seçimi"
          className={`h-8 px-2.5 rounded-full border backdrop-blur-md flex items-center gap-1.5 text-[11px] font-semibold transition-all duration-150 active:scale-95 cursor-pointer ${
            isLight
              ? 'bg-white/85 hover:bg-white border-zinc-300 text-zinc-800 shadow-sm'
              : 'bg-[#14151c]/85 hover:bg-[#1c1e28] border-white/15 text-zinc-200 shadow-[0_4px_14px_rgba(0,0,0,0.5)]'
          }`}
        >
          <Palette className="w-3.5 h-3.5 text-red-500 shrink-0" />
          {isLight ? (
            <Sun className="w-3 h-3 text-amber-500 shrink-0" />
          ) : (
            <Moon className="w-3 h-3 text-red-400 shrink-0" />
          )}
          <span className="hidden sm:inline max-w-[92px] truncate">{activeThemePreset.name}</span>
        </button>

        {showThemeMenu && (
          <div
            className={`mt-1.5 w-44 rounded-2xl border p-1.5 backdrop-blur-xl shadow-2xl animate-fade-in ${
              isLight
                ? 'bg-white/95 border-zinc-200 text-zinc-900'
                : 'bg-[#12131a]/95 border-white/15 text-zinc-100'
            }`}
          >
            <div className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider opacity-60">
              Tema Seçimi
            </div>
            <div className="grid grid-cols-1 gap-0.5">
              {loginThemes.map((preset) => {
                const isSelected = preset.id === activeLoginThemeId;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => handleSelectTheme(preset.id)}
                    className={`w-full px-2.5 py-2 rounded-xl text-left text-xs font-semibold flex items-center justify-between gap-2 transition cursor-pointer ${
                      isSelected
                        ? isLight
                          ? 'bg-red-50 text-red-700'
                          : 'bg-red-500/20 text-white border border-red-500/35'
                        : isLight
                        ? 'hover:bg-zinc-100 text-zinc-700'
                        : 'hover:bg-white/[0.06] text-zinc-300'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      {preset.isLight ? (
                        <Sun className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                      ) : (
                        <Moon className="w-3.5 h-3.5 text-red-400 shrink-0" />
                      )}
                      <span className="truncate">{preset.name}</span>
                    </div>
                    {isSelected && <Check className="w-3.5 h-3.5 text-red-500 shrink-0" />}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Main Content Column — Vertically Centered on Page */}
      <div className="relative z-20 w-full max-w-[430px] mx-auto my-auto px-3.5 py-6 sm:py-8 flex flex-col gap-3 shrink-0">
        {/* 1. ÜST BÖLÜM: Vardiya 112 Logo & DAİMA GÖREVDE Slogan */}
        <Vardiya112HeroLogo isLight={isLight} />

        {/* 2. GİRİŞ TÜRLERİ: Kaydırmalı Kırmızı Neon Pill Switcher */}
        <div
          className={`relative grid grid-cols-2 p-1 rounded-full border backdrop-blur-xl ${
            isLight
              ? 'bg-zinc-200/90 border-zinc-300/90 shadow-inner'
              : 'bg-[#13141a]/90 border-white/[0.09] shadow-[inset_0_2px_6px_rgba(0,0,0,0.65)]'
          }`}
        >
          {/* Sliding Active Red Glow Pill */}
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute top-1 bottom-1 left-1 w-[calc(50%-4px)] rounded-full transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${activeRedTabClass} ${
              selectedRole === 'admin' ? 'translate-x-full' : 'translate-x-0'
            }`}
          />

          <button
            type="button"
            onClick={() => switchRoleTab('personnel')}
            className={`relative z-10 h-10 sm:h-11 px-3 rounded-full text-xs sm:text-[13.5px] font-bold flex items-center justify-center gap-2 transition-colors duration-200 cursor-pointer whitespace-nowrap ${
              selectedRole === 'personnel' ? 'text-white' : inactiveTabClass
            }`}
          >
            <UserPlus className="w-4 h-4 shrink-0" />
            <span>Personel Girişi</span>
          </button>

          <button
            type="button"
            onClick={() => switchRoleTab('admin')}
            className={`relative z-10 h-10 sm:h-11 px-3 rounded-full text-xs sm:text-[13.5px] font-bold flex items-center justify-center gap-2 transition-colors duration-200 cursor-pointer whitespace-nowrap ${
              selectedRole === 'admin' ? 'text-white' : inactiveTabClass
            }`}
          >
            <Crown className="w-4 h-4 shrink-0" />
            <span>Yönetici Girişi</span>
          </button>
        </div>

        {/* 3 & 4. GİRİŞ PANELİ: Antrasit Cam Efektli Kart + Sağa-Sola Kaydırma Animasyonu */}
        <div
          className={`rounded-[26px] border backdrop-blur-xl p-3.5 sm:p-4 transition-all duration-200 overflow-hidden ${glassCardClass}`}
          onTouchStart={(e) => {
            if (e.touches.length !== 1) return;
            swipeStartRef.current = {
              x: e.touches[0].clientX,
              y: e.touches[0].clientY,
              locked: null,
            };
          }}
          onTouchMove={(e) => {
            const start = swipeStartRef.current;
            if (!start || e.touches.length !== 1) return;
            const dx = e.touches[0].clientX - start.x;
            const dy = e.touches[0].clientY - start.y;
            if (!start.locked) {
              if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) * 1.2) {
                start.locked = 'x';
                setIsSwiping(true);
              } else if (Math.abs(dy) > 10) {
                start.locked = 'y';
              }
            }
            if (start.locked === 'x') {
              const resistance =
                (selectedRole === 'personnel' && dx > 0) || (selectedRole === 'admin' && dx < 0)
                  ? 0.25
                  : 0.85;
              setSwipeOffset(Math.max(-160, Math.min(160, dx * resistance)));
            }
          }}
          onTouchEnd={(e) => {
            const start = swipeStartRef.current;
            swipeStartRef.current = null;
            setIsSwiping(false);
            setSwipeOffset(0);
            if (!start || start.locked !== 'x' || e.changedTouches.length !== 1) return;
            const dx = e.changedTouches[0].clientX - start.x;
            if (dx < -50 && selectedRole === 'personnel') {
              switchRoleTab('admin');
            } else if (dx > 50 && selectedRole === 'admin') {
              switchRoleTab('personnel');
            }
          }}
          onTouchCancel={() => {
            swipeStartRef.current = null;
            setIsSwiping(false);
            setSwipeOffset(0);
          }}
        >
          {errorMsg && (
            <div className="mb-3 px-3 py-2 rounded-xl bg-red-500/15 border border-red-500/40 text-red-400 text-xs font-semibold flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 text-red-400" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Horizontal Sliding Track */}
          <div
            className="overflow-hidden transition-[height] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
            style={{ height: activePanelHeight ? `${activePanelHeight}px` : 'auto' }}
          >
            <div
              className={`flex items-start w-[200%] ${
                isSwiping
                  ? 'transition-none'
                  : 'transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]'
              }`}
              style={{
                transform: `translate3d(calc(${
                  selectedRole === 'personnel' ? '0%' : '-50%'
                } + ${swipeOffset}px), 0, 0)`,
              }}
            >
              {/* PANEL 1: PERSONEL GİRİŞ ALANLARI */}
              <div
                ref={personnelPanelRef}
                aria-hidden={selectedRole !== 'personnel'}
                className={`w-1/2 shrink-0 pr-1 space-y-2.5 sm:space-y-3 transition-opacity duration-200 ${
                  selectedRole === 'personnel' ? 'opacity-100' : 'opacity-40 pointer-events-none'
                }`}
              >
              {/* Row 1: İl & Kurum */}
              <div className="grid grid-cols-12 gap-2.5">
                <div className="col-span-5">
                  <label className={labelTextClass}>
                    <Info className="w-3.5 h-3.5 opacity-70 shrink-0" />
                    <span>İl</span>
                  </label>
                  <div
                    className={`relative h-10 sm:h-11 px-2.5 rounded-xl border flex items-center gap-1.5 transition-colors ${fieldBoxClass}`}
                  >
                    <MapPin className="w-3.5 h-3.5 text-red-500 shrink-0 pointer-events-none" />
                    <select
                      value={selectedCity}
                      onChange={(e) => {
                        const nextCity = e.target.value;
                        setHasManuallyEditedForm(true);
                        setSelectedCity(nextCity);
                        setSelectedUnitId('');
                        setSelectedGroupIdx(null);
                        setWorkerName('');
                        setErrorMsg('');
                      }}
                      className={`${selectResetClass} pr-4`}
                    >
                      <option value="" className={optionBgClass}>
                        İl seçin...
                      </option>
                      {serverProvinces.length > 0 && (
                        <optgroup label="Kayıtlı İller" className={optionBgClass}>
                          {serverProvinces.map((sp) => (
                            <option
                              key={`srv-${sp.city}`}
                              value={sp.city}
                              className={optionBgClass}
                            >
                              {sp.city}
                            </option>
                          ))}
                        </optgroup>
                      )}
                      <optgroup label="Tüm İller" className={optionBgClass}>
                        {otherProvinces.map((p) => (
                          <option key={`prov-${p.name}`} value={p.name} className={optionBgClass}>
                            {p.name}
                          </option>
                        ))}
                      </optgroup>
                    </select>
                    <ChevronDown className="w-3.5 h-3.5 opacity-60 pointer-events-none absolute right-2.5" />
                  </div>
                </div>

                <div className="col-span-7">
                  <label className={labelTextClass}>
                    <span>Kurum</span>
                  </label>
                  {!selectedCity ? (
                    <div
                      className={`relative h-10 sm:h-11 px-2.5 rounded-xl border flex items-center gap-1.5 opacity-60 ${fieldBoxClass}`}
                    >
                      <Building2 className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                      <select disabled value="" className={`${selectResetClass} pr-4`}>
                        <option value="">Önce il seçin...</option>
                      </select>
                      <ChevronDown className="w-3.5 h-3.5 opacity-60 pointer-events-none absolute right-2.5" />
                    </div>
                  ) : cityUnits.length > 0 ? (
                    <div
                      className={`relative h-10 sm:h-11 px-2.5 rounded-xl border flex items-center gap-1.5 transition-colors ${fieldBoxClass}`}
                    >
                      <span className="w-5 h-5 rounded-md bg-sky-500/20 border border-sky-400/35 flex items-center justify-center text-sky-400 shrink-0 pointer-events-none">
                        <Building2 className="w-3 h-3" />
                      </span>
                      <select
                        value={selectedUnitId}
                        onChange={(e) => {
                          setHasManuallyEditedForm(true);
                          setSelectedUnitId(e.target.value);
                          setSelectedGroupIdx(null);
                          setWorkerName('');
                          setErrorMsg('');
                        }}
                        className={`${selectResetClass} pr-4`}
                      >
                        <option value="" className={optionBgClass}>
                          Kurum seçin...
                        </option>
                        {cityUnits.map((u) => (
                          <option key={u.id} value={u.id} className={optionBgClass}>
                            {formatLoginUnitLabel(u, selectedCity)}
                          </option>
                        ))}
                      </select>
                      <ChevronDown className="w-3.5 h-3.5 opacity-60 pointer-events-none absolute right-2.5" />
                    </div>
                  ) : (
                    <div
                      className={`h-10 sm:h-11 px-2.5 rounded-xl border flex items-center justify-between gap-1 text-[11px] font-bold ${
                        isLight
                          ? 'bg-amber-50 border-amber-200 text-amber-800'
                          : 'bg-amber-950/30 border-amber-500/30 text-amber-300'
                      }`}
                    >
                      <span className="truncate">Bu ilde kayıtlı kurum yok</span>
                    </div>
                  )}
                </div>
              </div>

              {/* Row 2: Nöbet Grubu & Personel */}
              <div className="grid grid-cols-12 gap-2.5">
                <div className="col-span-5">
                  <label className={labelTextClass}>
                    <Users className="w-3.5 h-3.5 opacity-75 shrink-0" />
                    <span>Nöbet Grubu</span>
                  </label>
                  <div
                    className={`relative h-10 sm:h-11 px-2.5 rounded-xl border flex items-center transition-colors ${fieldBoxClass}`}
                  >
                    <select
                      disabled={!chosenUnit}
                      value={selectedGroupIdx !== null ? String(selectedGroupIdx) : ''}
                      onChange={(e) => {
                        setHasManuallyEditedForm(true);
                        const val = e.target.value;
                        if (val === '') {
                          setSelectedGroupIdx(null);
                          setWorkerName('');
                        } else {
                          const nextIdx = parseInt(val, 10);
                          setSelectedGroupIdx(nextIdx);
                          const slotMembers = resolveSlotPersonnelList(
                            effectiveGroupNames[nextIdx],
                            effectiveGroupMembers[nextIdx]
                          );
                          setWorkerName(slotMembers.length === 1 ? slotMembers[0] : '');
                        }
                        setErrorMsg('');
                      }}
                      className={`${selectResetClass} pr-4`}
                    >
                      <option value="" className={optionBgClass}>
                        {!chosenUnit ? 'Önce kurum seçin...' : 'Grup seçin...'}
                      </option>
                      {chosenUnit &&
                        Array.from({ length: effectiveNumGroups }, (_, idx) => {
                          const gName = effectiveGroupNames[idx] || `${idx + 1}. Grup`;
                          return (
                            <option key={idx} value={String(idx)} className={optionBgClass}>
                              {gName}
                            </option>
                          );
                        })}
                    </select>
                    <ChevronDown className="w-3.5 h-3.5 opacity-60 pointer-events-none absolute right-2.5" />
                  </div>
                </div>

                <div className="col-span-7">
                  <label className={labelTextClass}>
                    <UserIcon className="w-3.5 h-3.5 opacity-75 shrink-0" />
                    <span>Personel</span>
                  </label>
                  {selectedGroupIdx === null || !chosenUnit ? (
                    <div
                      className={`relative h-10 sm:h-11 px-2.5 rounded-xl border flex items-center opacity-60 ${fieldBoxClass}`}
                    >
                      <select disabled value="" className={`${selectResetClass} pr-4`}>
                        <option value="">Önce grup seçin...</option>
                      </select>
                      <ChevronDown className="w-3.5 h-3.5 opacity-60 pointer-events-none absolute right-2.5" />
                    </div>
                  ) : groupMemberList.length > 0 ? (
                    <div
                      className={`relative h-10 sm:h-11 px-2.5 rounded-xl border flex items-center transition-colors ${fieldBoxClass}`}
                    >
                      <select
                        value={workerName}
                        onChange={(e) => {
                          setHasManuallyEditedForm(true);
                          setWorkerName(e.target.value);
                          setErrorMsg('');
                        }}
                        className={`${selectResetClass} pr-4`}
                      >
                        <option value="" className={optionBgClass}>
                          Personel seçin...
                        </option>
                        {groupMemberList.map((m) => (
                          <option
                            key={`member-${selectedGroupIdx}-${m}`}
                            value={m}
                            className={optionBgClass}
                          >
                            {m}
                          </option>
                        ))}
                      </select>
                      <ChevronDown className="w-3.5 h-3.5 opacity-60 pointer-events-none absolute right-2.5" />
                    </div>
                  ) : (
                    <div
                      className={`relative h-10 sm:h-11 px-2.5 rounded-xl border flex items-center transition-colors ${fieldBoxClass}`}
                    >
                      <input
                        type="text"
                        value={workerName}
                        onChange={(e) => {
                          setHasManuallyEditedForm(true);
                          setWorkerName(e.target.value);
                          setErrorMsg('');
                        }}
                        placeholder="Adınız Soyadınız"
                        className="w-full h-full bg-transparent text-xs sm:text-[13px] font-semibold outline-none"
                      />
                    </div>
                  )}
                </div>
              </div>

              {/* Row 3: Google Hesabı Doğrulama */}
              <div>
                <label className={labelTextClass}>
                  <GoogleGLogo className="w-3.5 h-3.5 shrink-0" />
                  <span>Google Hesabı</span>
                </label>

                {isPersonnelSessionVerified && currentUser ? (
                  googleIdentityCheck.matched ? (
                    <div
                      className={`min-h-[44px] px-3 py-1.5 rounded-xl border flex items-center justify-between gap-2 text-xs ${
                        isLight
                          ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                          : 'bg-emerald-950/35 border-emerald-500/40 text-emerald-200'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
                        <div className="min-w-0">
                          <div className="font-bold truncate">{workerName}</div>
                          <div className="text-[10.5px] opacity-80 truncate">
                            {maskedAccountLabel}
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleGoogleSignOut()}
                        className="text-[11px] font-bold opacity-85 hover:opacity-100 shrink-0 flex items-center gap-1 cursor-pointer"
                      >
                        <LogOut className="w-3.5 h-3.5" />
                        <span>Çıkış</span>
                      </button>
                    </div>
                  ) : (
                    <div
                      className={`p-2.5 rounded-xl border space-y-2 text-xs ${
                        isLight
                          ? 'bg-red-50 border-red-300 text-red-900'
                          : 'bg-red-950/40 border-red-500/45 text-red-200'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-start gap-2 min-w-0">
                          <AlertTriangle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                          <div className="min-w-0 space-y-0.5">
                            <div className="font-bold text-red-400">
                              {workerName.trim()
                                ? 'Google Hesap İsmi Eşleşmiyor'
                                : 'Personel Adınızı Seçin'}
                            </div>
                            <div className="text-[11px] leading-snug opacity-90">
                              Google: <strong>{maskedAccountLabel}</strong> · Seçili:{' '}
                              <strong>{workerName || 'Seçilmedi'}</strong>
                            </div>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => void handleGoogleSignOut()}
                          className="text-[11px] font-bold text-red-300 hover:text-white shrink-0 flex items-center gap-1 px-2 py-1 rounded-lg bg-red-500/20 cursor-pointer"
                        >
                          <LogOut className="w-3 h-3" />
                          <span>Değiştir</span>
                        </button>
                      </div>

                      {matchedMemberInUnit && (
                        <button
                          type="button"
                          onClick={() => {
                            setHasManuallyEditedForm(true);
                            setSelectedGroupIdx(matchedMemberInUnit.groupIdx);
                            setWorkerName(matchedMemberInUnit.name);
                            setErrorMsg('');
                          }}
                          className="w-full py-1.5 px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold flex items-center justify-center gap-1.5 transition cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate">
                            Kendi Kaydımı Seç: {matchedMemberInUnit.name} (
                            {matchedMemberInUnit.groupName})
                          </span>
                        </button>
                      )}
                    </div>
                  )
                ) : (
                  <button
                    type="button"
                    disabled={authBusy}
                    onClick={() => void handleGoogleSignIn('personnel')}
                    className={`w-full h-11 px-3 rounded-xl border text-xs sm:text-[13.5px] font-bold flex items-center justify-center gap-2.5 transition-all duration-150 active:scale-[0.99] cursor-pointer whitespace-nowrap ${
                      isLight
                        ? 'bg-zinc-100 hover:bg-zinc-200/80 border-zinc-300 text-zinc-900'
                        : 'bg-[#0b0c10]/95 hover:bg-[#161821] border-white/[0.12] text-zinc-100 shadow-[inset_0_1px_0_rgba(255,255,255,0.05)]'
                    }`}
                  >
                    <GoogleGLogo className="w-4 h-4 shrink-0" />
                    <span className="truncate">
                      {authBusy ? 'Google bağlantısı açılıyor...' : 'Google ile Doğrula'}
                    </span>
                  </button>
                )}
              </div>

              {/* Row 4: KVKK Aydınlatma Metni, Açık Rıza ve Kullanım Koşulları */}
              <div className="pt-0.5 flex items-start gap-2.5">
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={kvkkAccepted}
                  aria-label="KVKK Aydınlatma Metni ve Kullanım Koşulları onayı"
                  onClick={handleKvkkCheckboxInteraction}
                  className={`mt-0.5 w-5 h-5 rounded-md border flex items-center justify-center transition-all cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500/70 ${
                    kvkkAccepted
                      ? 'bg-gradient-to-b from-red-500 to-red-700 border-red-400 text-white shadow-[0_0_10px_rgba(220,38,38,0.45)]'
                      : !kvkkReadCompleted
                      ? isLight
                        ? 'bg-zinc-200/80 border-zinc-400/80 text-transparent hover:border-red-500'
                        : 'bg-[#0b0c10] border-white/20 text-transparent hover:border-red-400/70'
                      : isLight
                      ? 'bg-zinc-100 border-zinc-400 text-transparent hover:border-red-500'
                      : 'bg-[#0b0c10] border-white/30 text-transparent hover:border-red-400/80'
                  }`}
                >
                  <Check className="w-3.5 h-3.5 stroke-[3]" />
                </button>

                <div className="text-[11.5px] leading-relaxed min-w-0 flex-1">
                  <span
                    onClick={handleKvkkCheckboxInteraction}
                    className={`font-medium cursor-pointer ${
                      isLight ? 'text-zinc-700' : 'text-zinc-200/90'
                    }`}
                  >
                    6698 sayılı KVKK Aydınlatma Metni, Açık Rıza ve Kullanım Koşullarını okudum,
                    onaylıyorum.
                  </span>{' '}
                  <button
                    type="button"
                    onClick={() => setShowKvkkModal(true)}
                    className="inline-flex items-center gap-1 text-red-500 hover:text-red-400 font-bold underline underline-offset-2 cursor-pointer ml-1"
                  >
                    <FileText className="w-3.5 h-3.5 shrink-0" />
                    <span>Metni Oku</span>
                  </button>
                  {!kvkkReadCompleted && !kvkkAccepted && (
                    <div
                      className={`mt-0.5 text-[10.5px] font-medium ${
                        isLight ? 'text-red-600/85' : 'text-red-400/85'
                      }`}
                    >
                      Onaylamak için önce metni okuyun.
                    </div>
                  )}
                </div>
              </div>

              {/* Row 5: Personel Girişi Yap Primary Red Pill CTA */}
              <div className="pt-1">
                <button
                  type="button"
                  disabled={!canEnterPersonnel}
                  onClick={handlePersonnelSubmit}
                  className={primaryRedCtaClass}
                >
                  <span>Personel Girişi Yap</span>
                  <ChevronRight className="w-5 h-5 absolute right-4 opacity-90 group-hover:translate-x-0.5 transition-transform" />
                </button>
              </div>
              </div>

              {/* PANEL 2: YÖNETİCİ GİRİŞ ALANLARI (Sadece İl, Kurum, Google Doğrulama ve Yönetici Girişi Yap) */}
              <div
                ref={adminPanelRef}
                aria-hidden={selectedRole !== 'admin'}
                className={`w-1/2 shrink-0 pl-1 space-y-3 transition-opacity duration-200 ${
                  selectedRole === 'admin' ? 'opacity-100' : 'opacity-40 pointer-events-none'
                }`}
              >
              {/* Row 1: İl & Kurum — Separate Admin State */}
              <div className="grid grid-cols-12 gap-2.5">
                <div className="col-span-5">
                  <label className={labelTextClass}>
                    <Info className="w-3.5 h-3.5 opacity-70 shrink-0" />
                    <span>İl</span>
                  </label>
                  <div
                    className={`relative h-10 sm:h-11 px-2.5 rounded-xl border flex items-center gap-1.5 transition-colors ${fieldBoxClass}`}
                  >
                    <MapPin className="w-3.5 h-3.5 text-red-500 shrink-0 pointer-events-none" />
                    <select
                      value={adminSelectedCity === '__LOCAL__' ? '' : adminSelectedCity}
                      onChange={(e) => {
                        setHasManuallyEditedAdminForm(true);
                        setAdminSelectedCity(e.target.value);
                        setAdminSelectedUnitId('');
                        setErrorMsg('');
                      }}
                      className={`${selectResetClass} pr-4`}
                    >
                      <option value="" className={optionBgClass}>
                        İl seçin...
                      </option>
                      {serverProvinces.length > 0 && (
                        <optgroup label="Kayıtlı İller" className={optionBgClass}>
                          {serverProvinces.map((sp) => (
                            <option
                              key={`adm-srv-${sp.city}`}
                              value={sp.city}
                              className={optionBgClass}
                            >
                              {sp.city}
                            </option>
                          ))}
                        </optgroup>
                      )}
                      <optgroup label="Tüm İller" className={optionBgClass}>
                        {otherProvinces.map((p) => (
                          <option
                            key={`adm-prov-${p.name}`}
                            value={p.name}
                            className={optionBgClass}
                          >
                            {p.name}
                          </option>
                        ))}
                      </optgroup>
                    </select>
                    <ChevronDown className="w-3.5 h-3.5 opacity-60 pointer-events-none absolute right-2.5" />
                  </div>
                </div>

                <div className="col-span-7">
                  <label className={labelTextClass}>
                    <span>Kurum</span>
                  </label>
                  {!adminSelectedCity || adminSelectedCity === '__LOCAL__' ? (
                    <div
                      className={`relative h-10 sm:h-11 px-2.5 rounded-xl border flex items-center gap-1.5 opacity-60 ${fieldBoxClass}`}
                    >
                      <Building2 className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                      <select disabled value="" className={`${selectResetClass} pr-4`}>
                        <option value="">Önce il seçin...</option>
                      </select>
                      <ChevronDown className="w-3.5 h-3.5 opacity-60 pointer-events-none absolute right-2.5" />
                    </div>
                  ) : adminCityUnits.length > 0 ? (
                    <div
                      className={`relative h-10 sm:h-11 px-2.5 rounded-xl border flex items-center gap-1.5 transition-colors ${fieldBoxClass}`}
                    >
                      <span className="w-5 h-5 rounded-md bg-sky-500/20 border border-sky-400/35 flex items-center justify-center text-sky-400 shrink-0 pointer-events-none">
                        <Building2 className="w-3 h-3" />
                      </span>
                      <select
                        value={adminSelectedUnitId}
                        onChange={(e) => {
                          setHasManuallyEditedAdminForm(true);
                          setAdminSelectedUnitId(e.target.value);
                          setErrorMsg('');
                        }}
                        className={`${selectResetClass} pr-4`}
                      >
                        <option value="" className={optionBgClass}>
                          Kurum seçin...
                        </option>
                        {adminCityUnits.map((u) => (
                          <option key={u.id} value={u.id} className={optionBgClass}>
                            {formatLoginUnitLabel(u, adminSelectedCity)}
                          </option>
                        ))}
                      </select>
                      <ChevronDown className="w-3.5 h-3.5 opacity-60 pointer-events-none absolute right-2.5" />
                    </div>
                  ) : (
                    <div
                      className={`h-10 sm:h-11 px-3 rounded-xl border flex items-center text-[11px] font-bold ${fieldBoxClass}`}
                    >
                      Yeni Kurum Oluşturulabilir
                    </div>
                  )}
                </div>
              </div>

              {/* Row 2: Google ile Doğrulama — Separate Admin Session Verification */}
              <div>
                <label className={labelTextClass}>
                  <GoogleGLogo className="w-3.5 h-3.5 shrink-0" />
                  <span>Google Hesabı</span>
                </label>
                {isAdminSessionVerified && currentUser ? (
                  <div
                    className={`min-h-[44px] px-3 py-2 rounded-xl border flex items-center justify-between gap-2 text-xs ${
                      isAuthorizedAdmin
                        ? isLight
                          ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                          : 'bg-emerald-950/35 border-emerald-500/40 text-emerald-200'
                        : isLight
                        ? 'bg-red-50 border-red-300 text-red-900'
                        : 'bg-red-950/40 border-red-500/45 text-red-200'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <ShieldCheck className="w-4 h-4 shrink-0" />
                      <div className="min-w-0">
                        <div className="font-bold truncate">
                          {isSuperAdmin
                            ? 'Ana Yönetici'
                            : isAuthorizedAdmin
                            ? 'Kurum Yöneticisi'
                            : 'Yönetici Yetkisi Bulunmuyor'}
                        </div>
                        {!isSuperAdmin && (
                          <div className="text-[11px] opacity-80 truncate">
                            {maskedAccountLabel}
                          </div>
                        )}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleGoogleSignOut()}
                      className="text-[11px] font-bold opacity-85 hover:opacity-100 shrink-0 flex items-center gap-1 cursor-pointer"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      <span>Çıkış</span>
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={authBusy}
                    onClick={() => void handleGoogleSignIn('admin')}
                    className={`w-full h-11 px-3 rounded-xl border text-xs sm:text-[13.5px] font-bold flex items-center justify-center gap-2.5 transition-all duration-150 active:scale-[0.99] cursor-pointer whitespace-nowrap ${
                      isLight
                        ? 'bg-zinc-100 hover:bg-zinc-200/80 border-zinc-300 text-zinc-900'
                        : 'bg-[#0b0c10]/95 hover:bg-[#161821] border-white/[0.12] text-zinc-100 shadow-[inset_0_1px_0_rgba(255,255,255,0.05)]'
                    }`}
                  >
                    <GoogleGLogo className="w-4 h-4 shrink-0" />
                    <span>{authBusy ? 'Doğrulanıyor...' : 'Google ile Doğrula'}</span>
                  </button>
                )}
              </div>

              {/* Row 3: Yönetici Girişi Yap Primary Red Pill CTA */}
              <div className="space-y-2 pt-1">
                <button
                  type="button"
                  disabled={!canEnterAdmin}
                  onClick={() => handleAdminSubmit(false)}
                  className={primaryRedCtaClass}
                >
                  <span>Yönetici Girişi Yap</span>
                  <ChevronRight className="w-5 h-5 absolute right-4 opacity-90 group-hover:translate-x-0.5 transition-transform" />
                </button>

                {canEnterAdmin && (
                  <button
                    type="button"
                    onClick={() => handleAdminSubmit(true)}
                    className={`w-full h-9 rounded-full text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer whitespace-nowrap ${
                      isLight
                        ? 'text-zinc-600 hover:bg-zinc-200/70'
                        : 'text-zinc-400 hover:bg-white/[0.06] hover:text-zinc-200'
                    }`}
                  >
                    <Building2 className="w-3.5 h-3.5 shrink-0" />
                    <span>Yönetim Panelini Aç</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
      </div>
      </div>

      {/* KVKK AYDINLATMA METNİ & KULLANIM KOŞULLARI MODALI */}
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
                  KVKK Aydınlatma Metni &amp; Kullanım Koşulları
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
              <div className="space-y-1">
                <h3 className="font-extrabold text-red-500">
                  1. 6698 Sayılı KVKK Aydınlatma Metni
                </h3>
                <p className={isLight ? 'text-zinc-600' : 'text-zinc-300'}>
                  Vardiya 112 uygulaması kapsamında Google hesabınız üzerinden sağlanan temel kimlik
                  bilgileri (ad, e-posta, kullanıcı kimliği) ile seçtiğiniz il, kurum, nöbet grubu,
                  personel adı ve oluşturduğunuz bireysel izin/nöbet değişimi/not kayıtları yalnızca
                  nöbet çizelgesi takibi, kurum içi vardiya senkronizasyonu ve kimlik doğrulama
                  amacıyla işlenmektedir.
                </p>
              </div>

              <div className="space-y-1">
                <h3 className="font-extrabold text-red-500">
                  2. Açık Rıza ve Veri Gizliliği
                </h3>
                <p className={isLight ? 'text-zinc-600' : 'text-zinc-300'}>
                  Kişisel vardiya notlarınız, izin ve nöbet değişimi talepleriniz yalnızca seçili
                  personel hesabınıza özel olarak ayrıştırılır ve yetkili kurum idari bürosu onay
                  süreçleri dışında üçüncü kişi veya ticari kuruluşlarla paylaşılmaz. 6698 sayılı
                  Kanun&apos;un 11. maddesi kapsamındaki bilgi talep etme, düzeltme ve silme
                  haklarınız saklıdır.
                </p>
              </div>

              <div className="space-y-1">
                <h3 className="font-extrabold text-red-500">
                  3. Kullanım Koşulları ve Sorumluluk
                </h3>
                <p className={isLight ? 'text-zinc-600' : 'text-zinc-300'}>
                  Uygulamada yer alan vardiya, icap ve nöbet değişimi kayıtları planlama ve
                  bilgilendirme kolaylığı sağlar. Resmi nöbet listelerinde kurum idari bürosunun
                  onaylı çizelgeleri esas alınır. Kullanıcı, yalnızca kendi adına doğru personel
                  seçimi yaparak işlem gerçekleştirmeyi kabul eder.
                </p>
              </div>
            </div>

            <div
              className={`px-4 py-3 border-t flex items-center justify-between gap-2 ${
                isLight ? 'bg-zinc-50 border-zinc-200' : 'bg-[#181922] border-white/10'
              }`}
            >
              {!kvkkModalScrolledToEnd ? (
                <span className="text-[11px] font-semibold text-red-400">
                  Onaylamak için metnin sonuna kaydırın
                </span>
              ) : (
                <span className="text-[11px] font-semibold text-emerald-500">
                  Metin okundu
                </span>
              )}
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    if (kvkkModalScrolledToEnd) {
                      setKvkkReadCompleted(true);
                    }
                    setShowKvkkModal(false);
                  }}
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
                  disabled={!kvkkModalScrolledToEnd}
                  onClick={() => {
                    setHasManuallyEditedForm(true);
                    setKvkkReadCompleted(true);
                    setKvkkAccepted(true);
                    setErrorMsg('');
                    setShowKvkkModal(false);
                  }}
                  className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-red-600 to-red-700 hover:from-red-500 hover:to-red-600 disabled:opacity-40 disabled:pointer-events-none text-white text-xs font-extrabold cursor-pointer shadow-md shadow-red-600/25"
                >
                  Okudum, Onaylıyorum
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
