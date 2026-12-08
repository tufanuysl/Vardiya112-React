import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  getDocsFromServer,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import {
  AdminAuthorityRole,
  AppRoleMode,
  AppSettings,
  AppThemeId,
  AuthorizedAdminDoc,
  DeveloperFeedbackCategory,
  DeveloperFeedbackDoc,
  DeveloperFeedbackStatus,
  FormApprovalStamp,
  GroupCycleMode,
  InstitutionType,
  InstitutionUnitDoc,
  LeaveRequestApprovalsMap,
  LeaveRequestStatus,
  NoteItem,
  RefRecord,
  RosterRecordType,
  UnitAnnouncementDoc,
  UnitLeaveRequestDoc,
  UnitProfileLockDoc,
  UnitRosterNoteDoc,
  UnitTableMetaDoc,
  UserCloudProfileDoc,
} from '../types';
import {
  generateVerificationCode,
  getRequestStageMeta,
} from '../utils/approvalWorkflow';
import {
  advanceSecuritySlot,
  getSecurityCycleOrder,
  getTechnicalCycleOrder,
  getTechnicalShiftGroupCount,
  isSamePersonNameTR,
  verifyGoogleAccountMatchesPerson,
} from '../shiftEngine';

export const KUTAHYA_TECHNICAL_DEFAULT_STAFF = [
  'Zülfü Geriş',
  'Mustafa Esen',
  'Suat Kinkav',
  'Mustafa Yıldırım',
  'Mehmet Ali Güder',
] as const;

export const KUTAHYA_TECHNICAL_DEFAULT_REF = {
  refDate: '2026-12-01',
  refGroupIdx: 3,
  refType: 'GUNDUZ' as const,
};

export const KUTAHYA_TECHNICAL_DEC2026_LEAVE = {
  personName: 'Mustafa Yıldırım',
  groupIdx: 3,
  startDate: '2026-12-11',
  endDate: '2026-12-15',
  type: 'İzin / Rapor' as const,
  desc: 'Yıllık İzin (Aralık 2026)',
};

export function normalizeGroupCycleMode(
  mode?: string | null,
  institutionType?: string | null,
  numGroups?: number | null
): GroupCycleMode {
  if (mode === 'TECHNICAL_5_2') return 'TECHNICAL_5_2';
  if (mode === 'SECURITY_NWH' || institutionType === 'GUVENLIK') return 'SECURITY_NWH';
  if (institutionType === 'TEKNIK' && (typeof numGroups !== 'number' || numGroups >= 5)) {
    return 'TECHNICAL_5_2';
  }
  if (mode === 'SEQUENTIAL') {
    return 'SEQUENTIAL';
  }
  return '112_CLASSIC';
}

export function normalizeInstitutionUnitDoc(
  data: Omit<InstitutionUnitDoc, 'id'>,
  id: string
): InstitutionUnitDoc {
  const defaultNumG = data.institutionType === 'GUVENLIK' ? 4 : 5;
  const rawNumG = typeof data.numGroups === 'number' && Number.isFinite(data.numGroups) ? data.numGroups : defaultNumG;
  const numGroups = Math.max(2, Math.min(10, Math.round(rawNumG)));
  const rawNames = Array.isArray(data.groupNames) ? data.groupNames : [];
  const rawMembers = Array.isArray(data.groupMembers) ? data.groupMembers : [];
  const groupNames = Array.from({ length: numGroups }, (_, idx) => {
    const val = typeof rawNames[idx] === 'string' ? rawNames[idx].trim() : '';
    return val || `${idx + 1}. Grup`;
  });
  const groupMembers = Array.from({ length: numGroups }, (_, idx) =>
    typeof rawMembers[idx] === 'string' ? rawMembers[idx] : ''
  );
  const rawRefDate = typeof data.refDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(data.refDate.trim())
    ? data.refDate.trim()
    : '2026-11-01';
  const rawRefIdx = typeof data.refGroupIdx === 'number' && Number.isFinite(data.refGroupIdx)
    ? Math.round(data.refGroupIdx)
    : 0;
  const refGroupIdx = ((rawRefIdx % numGroups) + numGroups) % numGroups;
  const refType: 'GUNDUZ' | 'AKSAM' = data.refType === 'AKSAM' ? 'AKSAM' : 'GUNDUZ';

  return {
    ...data,
    id,
    numGroups,
    groupNames,
    groupMembers,
    refDate: rawRefDate,
    refGroupIdx,
    refType,
    groupCycleMode: normalizeGroupCycleMode(
      data.groupCycleMode,
      data.institutionType,
      numGroups
    ),
  };
}

/**
 * Firestore security rules allow ['112_CLASSIC', 'SEQUENTIAL', 'SECURITY_NWH'] on existing live deployments.
 * For TECHNICAL_5_2 units (institutionType === 'TEKNIK', numGroups >= 5), persist as 'SEQUENTIAL' and
 * transparently hydrate back to 'TECHNICAL_5_2' on read so existing rules never reject writes.
 */
export function encodeGroupCycleModeForFirestore(
  mode?: string | null
): '112_CLASSIC' | 'SEQUENTIAL' | 'SECURITY_NWH' {
  if (mode === 'SECURITY_NWH') return 'SECURITY_NWH';
  if (mode === 'TECHNICAL_5_2' || mode === 'SEQUENTIAL') return 'SEQUENTIAL';
  return '112_CLASSIC';
}

export const SUPER_ADMIN_EMAIL = 'tufanuysal4545@gmail.com';

export function isUserSuperAdmin(email?: string | null): boolean {
  return (email || '').trim().toLowerCase() === SUPER_ADMIN_EMAIL;
}

/**
 * Only Super Admin or authorized admins whose role is NOT GROUP_SUPERVISOR
 * may enter the Bureau / Admin Portal. Grup Sorumlusu (GS) users perform their
 * approval duties strictly from their individual Personnel page.
 */
export function canAccessAdminPortal(
  isSuperAdmin: boolean,
  myAdminDoc?: AuthorizedAdminDoc | null
): boolean {
  if (isSuperAdmin) return true;
  if (!myAdminDoc) return false;
  return myAdminDoc.adminRole !== 'GROUP_SUPERVISOR';
}

export function isGroupSupervisorOnlyAdmin(
  isSuperAdmin: boolean,
  myAdminDoc?: AuthorizedAdminDoc | null
): boolean {
  return !isSuperAdmin && Boolean(myAdminDoc) && myAdminDoc?.adminRole === 'GROUP_SUPERVISOR';
}

export function isTestAdminRole(
  isSuperAdmin: boolean,
  myAdminDoc?: AuthorizedAdminDoc | null
): boolean {
  return !isSuperAdmin && Boolean(myAdminDoc) && myAdminDoc?.adminRole === 'TEST_ADMIN';
}

export const TEST_ADMIN_ASSIGNABLE_ROLES: AdminAuthorityRole[] = [
  'UNIT_SUPERVISOR',
  'ADMIN',
  'GROUP_SUPERVISOR',
];

export const ALL_UNITS_ADMIN_ROLES: ReadonlySet<AdminAuthorityRole> = new Set([
  'DIRECTOR',
  'BUREAU_ADMIN',
  'QUALITY_COORD',
]);

export function hasAllUnitsAdminAccess(
  isSuperAdmin: boolean,
  myAdminDoc?: AuthorizedAdminDoc | null
): boolean {
  if (isSuperAdmin) return true;
  if (!myAdminDoc || myAdminDoc.adminRole === 'GROUP_SUPERVISOR') return false;
  if (myAdminDoc.adminRole && ALL_UNITS_ADMIN_ROLES.has(myAdminDoc.adminRole)) {
    return true;
  }
  if (myAdminDoc.adminRole === 'UNIT_SUPERVISOR') {
    return false;
  }
  const scopedUnitCode = sanitizeUnitCode(myAdminDoc.unitCode || '');
  if (scopedUnitCode) return false;
  return sanitizeInstitutionType(myAdminDoc.institutionType, true) === 'ALL';
}

export function canManageSubordinateAdmins(
  isSuperAdmin: boolean,
  myAdminDoc?: AuthorizedAdminDoc | null
): boolean {
  return isSuperAdmin || isTestAdminRole(isSuperAdmin, myAdminDoc);
}

/**
 * Enforces role-based institution/unit scoping for administrators:
 * - Super Admin (Ana Yönetici): manages all units and all software/system controls.
 * - DIRECTOR (Kurum Müdürü), BUREAU_ADMIN (İdari Büro), QUALITY_COORD (Kalite Koordinasyon):
 *   see & access ALL institutions/units.
 * - UNIT_SUPERVISOR (Kurum Sorumlusu): strictly scoped to their own assigned unitCode or institutionType
 *   (e.g. Güvenlik, Teknik) — writes and edits shifts/rosters for their own institution ONLY.
 * - GROUP_SUPERVISOR or non-admin: cannot manage units in the Admin Portal.
 * - Legacy ADMIN / TEST_ADMIN: scoped by unitCode or institutionType (or ALL if explicitly set to ALL).
 */
export function canAdminManageUnit(
  unit: InstitutionUnitDoc | null | undefined,
  myAdminDoc?: AuthorizedAdminDoc | null,
  isSuperAdmin = false
): boolean {
  if (isSuperAdmin) return true;
  if (!unit || !myAdminDoc) return false;
  if (myAdminDoc.adminRole === 'GROUP_SUPERVISOR') return false;

  if (myAdminDoc.adminRole && ALL_UNITS_ADMIN_ROLES.has(myAdminDoc.adminRole)) {
    return true;
  }

  const scopedUnitCode = sanitizeUnitCode(myAdminDoc.unitCode || '');
  if (scopedUnitCode) {
    return sanitizeUnitCode(unit.unitCode || '') === scopedUnitCode;
  }

  const scopedType = sanitizeInstitutionType(myAdminDoc.institutionType, true);
  if (myAdminDoc.adminRole === 'UNIT_SUPERVISOR') {
    // Kurum Sorumlusu must match a specific institutionType (never wildcard ALL without a unit)
    if (scopedType === 'ALL') return false;
    return sanitizeInstitutionType(unit.institutionType, false) === scopedType;
  }

  if (scopedType === 'ALL') {
    return true;
  }

  const unitType = sanitizeInstitutionType(unit.institutionType, false);
  return unitType === scopedType;
}

export function canAdminCreateInstitutionCategory(
  institutionType: InstitutionType,
  myAdminDoc?: AuthorizedAdminDoc | null,
  isSuperAdmin = false
): boolean {
  if (isSuperAdmin) return true;
  if (!myAdminDoc || myAdminDoc.adminRole === 'GROUP_SUPERVISOR') return false;
  if (myAdminDoc.adminRole && ALL_UNITS_ADMIN_ROLES.has(myAdminDoc.adminRole)) {
    return true;
  }
  const scopedType = sanitizeInstitutionType(myAdminDoc.institutionType, true);
  if (myAdminDoc.adminRole === 'UNIT_SUPERVISOR') {
    if (scopedType === 'ALL') return false;
    return sanitizeInstitutionType(institutionType, false) === scopedType;
  }
  if (scopedType === 'ALL') return true;
  return sanitizeInstitutionType(institutionType, false) === scopedType;
}

export function getAdminAllowedInstitutionTypes(
  myAdminDoc?: AuthorizedAdminDoc | null,
  isSuperAdmin = false
): InstitutionTypeMeta[] {
  if (isSuperAdmin) return INSTITUTION_TYPES;
  if (!myAdminDoc || myAdminDoc.adminRole === 'GROUP_SUPERVISOR') return [];
  if (myAdminDoc.adminRole && ALL_UNITS_ADMIN_ROLES.has(myAdminDoc.adminRole)) {
    return INSTITUTION_TYPES;
  }
  const scopedType = sanitizeInstitutionType(myAdminDoc.institutionType, true);
  if (myAdminDoc.adminRole === 'UNIT_SUPERVISOR' && scopedType === 'ALL') {
    return [];
  }
  if (scopedType === 'ALL') return INSTITUTION_TYPES;
  const matched = INSTITUTION_TYPES.filter((it) => it.id === scopedType);
  return matched.length > 0 ? matched : [getInstitutionMeta(scopedType)];
}

export type InstitutionCategoryGroup = 'acil' | 'destek' | 'custom';

export interface InstitutionTypeMeta {
  id: InstitutionType;
  label: string;
  shortLabel: string;
  emoji: string;
  badgeClass: string;
  defaultUnitName: string;
  group: InstitutionCategoryGroup;
}

export const REMOVED_EXTERNAL_INSTITUTION_TYPES = new Set<string>([
  'POLIS',
  'JANDARMA',
  'SAGLIK_112',
  'ITFAIYE',
  'AFAD',
  'ORMAN',
  'SAHIL_GUVENLIK',
  'ZABITA',
]);

export function isRemovedExternalInstitutionType(type?: string | null): boolean {
  const upper = (type || '').trim().toUpperCase();
  if (!upper) return false;
  return REMOVED_EXTERNAL_INSTITUTION_TYPES.has(upper);
}

export const INSTITUTION_TYPES: InstitutionTypeMeta[] = [
  // 112 AÇM Ana Vardiya Birimleri
  {
    id: 'CAGRI_ALICI',
    label: '112 Çağrı Alıcı (AÇM)',
    shortLabel: 'Çağrı Alıcı',
    emoji: '🎧',
    badgeClass: 'bg-rose-500/20 text-rose-300 border-rose-500/40',
    defaultUnitName: '112 AÇM Çağrı Alıcı Birimi',
    group: 'acil',
  },
  {
    id: 'TEKNIK',
    label: '112 AÇM Teknik Personel (Bilişim / Sistem / Bakım)',
    shortLabel: 'Teknik Personel',
    emoji: '🛠️',
    badgeClass: 'bg-orange-500/20 text-orange-300 border-orange-500/40',
    defaultUnitName: '112 AÇM Teknik Personel Birimi',
    group: 'acil',
  },
  {
    id: 'GUVENLIK',
    label: '112 AÇM Güvenlik Personeli (Koruma)',
    shortLabel: 'Güvenlik',
    emoji: '🛂',
    badgeClass: 'bg-teal-500/20 text-teal-300 border-teal-500/40',
    defaultUnitName: '112 AÇM Güvenlik Personeli Birimi',
    group: 'acil',
  },

  {
    id: 'IDARI_BURO',
    label: '112 AÇM İdari Büro & Kalite Koordinasyon',
    shortLabel: 'İdari Büro',
    emoji: '📋',
    badgeClass: 'bg-purple-500/20 text-purple-300 border-purple-500/40',
    defaultUnitName: '112 AÇM İdari Büro Birimi',
    group: 'acil',
  },
  {
    id: 'HIZMETLI',
    label: '112 AÇM Destek / Hizmetli & Şoför',
    shortLabel: 'Destek / Hizmetli',
    emoji: '🏢',
    badgeClass: 'bg-slate-500/20 text-slate-300 border-slate-500/40',
    defaultUnitName: '112 AÇM Destek Hizmetleri Birimi',
    group: 'destek',
  },
  {
    id: 'DIGER',
    label: 'Diğer 112 AÇM Birimi',
    shortLabel: 'Diğer AÇM Birimi',
    emoji: '🏷️',
    badgeClass: 'bg-indigo-500/20 text-indigo-300 border-indigo-500/40',
    defaultUnitName: '112 AÇM Birimi',
    group: 'destek',
  },
];

export function isBuiltInInstitutionType(type?: string): boolean {
  if (!type) return false;
  return INSTITUTION_TYPES.some((it) => it.id === type);
}

export function sanitizeInstitutionType(
  raw?: string | null,
  allowAll = false
): InstitutionType {
  const cleaned = (raw || '').replace(/\s+/g, ' ').trim().slice(0, 40);
  if (!cleaned || cleaned.length < 2) {
    return allowAll ? 'ALL' : 'CAGRI_ALICI';
  }
  const upper = cleaned.toUpperCase();
  if (allowAll && upper === 'ALL') {
    return 'ALL';
  }
  if (isRemovedExternalInstitutionType(upper)) {
    return 'CAGRI_ALICI';
  }
  const matchedBuiltIn = INSTITUTION_TYPES.find(
    (it) => it.id === upper || it.label.toLowerCase() === cleaned.toLowerCase()
  );
  if (matchedBuiltIn) {
    return matchedBuiltIn.id;
  }
  return cleaned;
}

export function getInstitutionMeta(type?: InstitutionType): InstitutionTypeMeta {
  if (!type || !String(type).trim()) {
    return INSTITUTION_TYPES[0];
  }
  const builtIn = INSTITUTION_TYPES.find((it) => it.id === type);
  if (builtIn) {
    return builtIn;
  }
  const customLabel = String(type).replace(/\s+/g, ' ').trim().slice(0, 40);
  const shortLabel = customLabel.length > 20 ? `${customLabel.slice(0, 19)}…` : customLabel;
  return {
    id: customLabel,
    label: customLabel,
    shortLabel,
    emoji: '🏷️',
    badgeClass: 'bg-violet-500/20 text-violet-300 border-violet-500/40',
    defaultUnitName: `${customLabel} Birimi`,
    group: 'custom',
  };
}

export function sanitizeUnitCode(raw: string): string {
  const trMap: Record<string, string> = {
    ç: 'C',
    Ç: 'C',
    ğ: 'G',
    Ğ: 'G',
    ı: 'I',
    İ: 'I',
    ö: 'O',
    Ö: 'O',
    ş: 'S',
    Ş: 'S',
    ü: 'U',
    Ü: 'U',
  };
  const replaced = (raw || '')
    .split('')
    .map((c) => trMap[c] || c)
    .join('')
    .toUpperCase()
    .replace(/[^A-Z0-9_-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40);
  return replaced.length >= 2 ? replaced : 'KURUM-112';
}

export function makeSafeDocId(raw: string): string {
  const cleaned = sanitizeUnitCode(raw)
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .slice(0, 96);
  return cleaned || `unit-${Date.now()}`;
}

function clampString(val: string | undefined, maxLen: number, fallback = ''): string {
  const v = (val ?? fallback).trim();
  return v.slice(0, maxLen);
}

function ensureHHMM(val: string | undefined, fallback: string): string {
  const v = (val || '').trim();
  return /^[0-2][0-9]:[0-5][0-9]$/.test(v) ? v : fallback;
}

function ensureISODate(val: string | undefined, fallback: string): string {
  const v = (val || '').trim();
  return /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(v) ? v : fallback;
}

/**
 * Checks whether a group/slot label is a generic group/shift title (e.g. "1. Grup", "Grup 2", "3. Vardiya", "A Grubu")
 * versus a real personnel name written directly into the slot when 1 shift = 1 person.
 */
export function isGenericGroupLabel(label?: string | null): boolean {
  const raw = (label || '').trim();
  if (!raw) return true;
  const norm = raw
    .toLocaleLowerCase('tr-TR')
    .replace(/\s+/g, ' ')
    .trim();
  if (
    /^(\d+\s*\.?\s*(grup|gr|vardiya|ekip|küme|kume|tim|nöbet|nobet|bölük|boluk|posta)|(grup|gr|vardiya|ekip|küme|kume|tim|nöbet|nobet|posta)\s*\d+|[a-zçğıöşü]\s*(grubu|grup|vardiyası|vardiyasi|ekibi))$/i.test(
      norm
    )
  ) {
    return true;
  }
  if (/^\d+\s*\.?$/.test(norm)) {
    return true;
  }
  return false;
}

/**
 * Resolves the personnel list for a group/shift slot across any institution.
 * - If `groupMembersRaw` has explicit names, returns them.
 * - If `groupMembersRaw` is empty and `groupName` is a direct personnel name (not a generic "1. Grup" label),
 *   returns `[groupName.trim()]` so 1-person-per-shift institutions work seamlessly whether the user writes
 *   the personnel name in the group title or in the member field.
 */
export function resolveSlotPersonnelList(
  groupName?: string | null,
  groupMembersRaw?: string | null
): string[] {
  const explicitMembers = (groupMembersRaw || '')
    .split(/[,;\n]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (explicitMembers.length > 0) {
    return explicitMembers;
  }
  const cleanGroupName = (groupName || '').trim();
  if (cleanGroupName && !isGenericGroupLabel(cleanGroupName)) {
    return [cleanGroupName];
  }
  return [];
}

export const KUTAHYA_SECURITY_DEFAULT_GUARDS: readonly string[] = [] as const;

export function isKutahyaSecurityGuardName(_name?: string | null): boolean {
  return false;
}

/**
 * Detects if a non-GUVENLIK institution unit (e.g. Teknik Personel) was accidentally
 * configured with the SECURITY_NWH cycle mode.
 */
export function isLeakedSecurityRosterOnNonSecurityUnit(
  unit?: InstitutionUnitDoc | null
): boolean {
  if (!unit) return false;
  const isSecurityInstitution =
    unit.institutionType === 'GUVENLIK' ||
    /güvenlik|guvenlik|koruma/i.test(`${unit.name || ''} ${unit.unitCode || ''}`);
  if (isSecurityInstitution) return false;

  return unit.groupCycleMode === 'SECURITY_NWH';
}


/**
 * Subscribes to all published 112 AÇM InstitutionUnits in Firestore so any 112 AÇM
 * personnel can select their unit and view its live roster.
 */
export function subscribeToAllUnits(
  onUnits: (units: InstitutionUnitDoc[]) => void,
  onError?: (err: unknown) => void
): () => void {
  const path = 'units';
  const q = query(
    collection(db, path),
    where('numGroups', '>=', 2),
    where('numGroups', '<=', 10)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const list: InstitutionUnitDoc[] = [];
      snapshot.forEach((docSnap) => {
        const data = docSnap.data() as Omit<InstitutionUnitDoc, 'id'>;
        if (isRemovedExternalInstitutionType(data.institutionType)) return;
        list.push(normalizeInstitutionUnitDoc(data, docSnap.id));
      });
      onUnits(list);
    },
    (error) => {
      if (onError) onError(error);
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch {
        // Prevent uncaught synchronous snapshot error from crashing React
      }
    }
  );
}

/**
 * Forces a fresh fetch of all published 112 AÇM InstitutionUnits directly from the Firestore server
 * (bypassing stale local browser cache after an app reset or device sync).
 */
export async function fetchAllUnitsFromServer(): Promise<InstitutionUnitDoc[]> {
  const path = 'units';
  const q = query(
    collection(db, path),
    where('numGroups', '>=', 2),
    where('numGroups', '<=', 10)
  );
  try {
    const snapshot = await getDocsFromServer(q);
    const list: InstitutionUnitDoc[] = [];
    snapshot.forEach((docSnap) => {
      const data = docSnap.data() as Omit<InstitutionUnitDoc, 'id'>;
      if (isRemovedExternalInstitutionType(data.institutionType)) return;
      list.push(normalizeInstitutionUnitDoc(data, docSnap.id));
    });
    return list;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
    return [];
  }
}

/**
 * Subscribes only to the `/rosterNotes` subcollection of an InstitutionUnit in real time
 * (used for resolving on-duty Teknik & Güvenlik personnel on the personnel home screen).
 */
export function subscribeToUnitRosterNotes(
  unitId: string,
  onNotesChange: (notes: UnitRosterNoteDoc[]) => void
): () => void {
  const notesPath = `units/${unitId}/rosterNotes`;
  const notesQuery = query(
    collection(db, 'units', unitId, 'rosterNotes'),
    where('unitId', '==', unitId)
  );
  return onSnapshot(
    notesQuery,
    (snap) => {
      const list: UnitRosterNoteDoc[] = [];
      snap.forEach((d) => {
        const data = d.data() as Omit<UnitRosterNoteDoc, 'id'>;
        list.push({ ...data, id: d.id });
      });
      list.sort((a, b) => b.id.localeCompare(a.id));
      onNotesChange(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, notesPath);
      } catch {
        // Non-fatal fallback
      }
      onNotesChange([]);
    }
  );
}

/**
 * Subscribes to a single InstitutionUnit document and its `/rosterNotes` subcollection in real time.
 */
export function subscribeToActiveUnit(
  unitId: string,
  onUnitChange: (unit: InstitutionUnitDoc | null) => void,
  onNotesChange: (notes: UnitRosterNoteDoc[]) => void,
  onLeaveRequestsChange?: (requests: UnitLeaveRequestDoc[]) => void,
  onProfileLocksChange?: (locks: UnitProfileLockDoc[]) => void,
  onAnnouncementsChange?: (announcements: UnitAnnouncementDoc[]) => void
): () => void {
  const unitPath = `units/${unitId}`;
  const notesPath = `units/${unitId}/rosterNotes`;
  const reqsPath = `units/${unitId}/leaveRequests`;
  const locksPath = `units/${unitId}/profileLocks`;
  const annsPath = `units/${unitId}/announcements`;

  const unsubUnit = onSnapshot(
    doc(db, 'units', unitId),
    (snap) => {
      if (!snap.exists()) {
        onUnitChange(null);
        return;
      }
      const data = snap.data() as Omit<InstitutionUnitDoc, 'id'>;
      onUnitChange(normalizeInstitutionUnitDoc(data, snap.id));
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, unitPath);
      } catch {
        // Non-fatal fallback
      }
    }
  );

  const notesQuery = query(
    collection(db, 'units', unitId, 'rosterNotes'),
    where('unitId', '==', unitId)
  );
  const unsubNotes = onSnapshot(
    notesQuery,
    (snap) => {
      const list: UnitRosterNoteDoc[] = [];
      snap.forEach((d) => {
        const data = d.data() as Omit<UnitRosterNoteDoc, 'id'>;
        list.push({ ...data, id: d.id });
      });
      list.sort((a, b) => b.id.localeCompare(a.id));
      onNotesChange(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, notesPath);
      } catch {
        // Non-fatal fallback
      }
      onNotesChange([]);
    }
  );

  let unsubReqs = () => {};
  if (onLeaveRequestsChange) {
    const reqsQuery = query(
      collection(db, 'units', unitId, 'leaveRequests'),
      where('unitId', '==', unitId)
    );
    unsubReqs = onSnapshot(
      reqsQuery,
      (snap) => {
        const list: UnitLeaveRequestDoc[] = [];
        snap.forEach((d) => {
          const data = d.data() as Omit<UnitLeaveRequestDoc, 'id'>;
          list.push({ ...data, id: d.id });
        });
        onLeaveRequestsChange(list);
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.LIST, reqsPath);
        } catch {
          // Non-fatal fallback
        }
        onLeaveRequestsChange([]);
      }
    );
  }

  let unsubLocks = () => {};
  if (onProfileLocksChange) {
    const locksQuery = query(
      collection(db, 'units', unitId, 'profileLocks'),
      where('unitId', '==', unitId)
    );
    unsubLocks = onSnapshot(
      locksQuery,
      (snap) => {
        const list: UnitProfileLockDoc[] = [];
        snap.forEach((d) => {
          const data = d.data() as Omit<UnitProfileLockDoc, 'id'>;
          list.push({ ...data, id: d.id });
        });
        onProfileLocksChange(list);
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.LIST, locksPath);
        } catch {
          // Non-fatal fallback
        }
        onProfileLocksChange([]);
      }
    );
  }

  let unsubAnns = () => {};
  if (onAnnouncementsChange) {
    const annsQuery = query(
      collection(db, 'units', unitId, 'announcements'),
      where('unitId', '==', unitId)
    );
    unsubAnns = onSnapshot(
      annsQuery,
      (snap) => {
        const rawList: UnitAnnouncementDoc[] = [];
        snap.forEach((d) => {
          const data = d.data() as Omit<UnitAnnouncementDoc, 'id'>;
          rawList.push({ ...data, id: d.id });
        });
        rawList.sort((a, b) => b.id.localeCompare(a.id));

        const hydratedList = rawList.map((ann) => {
          if (ann.attachmentDataUrl && ann.attachmentDataUrl.startsWith('__CHUNKED__:')) {
            const cached = announcementChunkDataCache.get(ann.id);
            return {
              ...ann,
              attachmentDataUrl: cached || '',
            };
          }
          return ann;
        });

        onAnnouncementsChange(hydratedList);

        // Asynchronously fetch and reassemble any chunked attachment not yet in memory cache
        const pendingChunked = rawList.filter(
          (ann) =>
            ann.attachmentDataUrl &&
            ann.attachmentDataUrl.startsWith('__CHUNKED__:') &&
            !announcementChunkDataCache.has(ann.id)
        );

        if (pendingChunked.length > 0) {
          void Promise.all(
            pendingChunked.map(async (ann) => {
              try {
                const chunksQ = query(
                  collection(db, 'units', unitId, 'announcements', ann.id, 'chunks'),
                  where('unitId', '==', unitId),
                  where('announcementId', '==', ann.id)
                );
                const chunkSnap = await getDocs(chunksQ);
                const chunks: Array<{ chunkIndex: number; chunkData: string }> = [];
                chunkSnap.forEach((cd) => {
                  const cData = cd.data();
                  chunks.push({
                    chunkIndex: Number(cData.chunkIndex || 0),
                    chunkData: String(cData.chunkData || ''),
                  });
                });
                chunks.sort((a, b) => a.chunkIndex - b.chunkIndex);
                const fullDataUrl = chunks.map((c) => c.chunkData).join('');
                if (fullDataUrl) {
                  announcementChunkDataCache.set(ann.id, fullDataUrl);
                }
              } catch {
                // Non-fatal chunk hydration error
              }
            })
          ).then(() => {
            const updatedList = rawList.map((ann) => {
              if (ann.attachmentDataUrl && ann.attachmentDataUrl.startsWith('__CHUNKED__:')) {
                return {
                  ...ann,
                  attachmentDataUrl: announcementChunkDataCache.get(ann.id) || '',
                };
              }
              return ann;
            });
            onAnnouncementsChange(updatedList);
          });
        }
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.LIST, annsPath);
        } catch {
          // Non-fatal fallback
        }
        onAnnouncementsChange([]);
      }
    );
  }

  return () => {
    unsubUnit();
    unsubNotes();
    unsubReqs();
    unsubLocks();
    unsubAnns();
  };
}

/**
 * Converts a Firestore UnitRosterNoteDoc list into NoteItem[] so the existing shiftEngine
 * and ShiftRosterTableModal automatically highlight every person's official leaves & swaps!
 * Dynamically resolves the person's current group index from `unitOrGroups` if provided so
 * transferring a person to a new group never orphans or hides their existing leaves/swaps.
 */
export function convertCloudNotesToLocalNotes(
  cloudNotes: UnitRosterNoteDoc[],
  unitOrGroups?: {
    numGroups?: number;
    groupNames?: string[];
    groupMembers?: string[];
  } | null
): NoteItem[] {
  const numG =
    unitOrGroups?.numGroups ||
    Math.max(unitOrGroups?.groupNames?.length || 0, unitOrGroups?.groupMembers?.length || 0);
  const currentGroupByPerson: Array<{ name: string; groupIdx: number }> = [];
  if (unitOrGroups && numG > 0) {
    for (let g = 0; g < numG; g++) {
      const members = resolveSlotPersonnelList(
        unitOrGroups.groupNames?.[g],
        unitOrGroups.groupMembers?.[g]
      );
      for (const m of members) {
        currentGroupByPerson.push({ name: m, groupIdx: g });
      }
    }
  }

  return cloudNotes.map((cn, idx) => {
    let hash = 0;
    for (let i = 0; i < cn.id.length; i++) {
      hash = (hash * 31 + cn.id.charCodeAt(i)) | 0;
    }
    const numericId = 900000 + Math.abs(hash) + idx;
    const matchedCurrent = cn.personName
      ? currentGroupByPerson.find((p) => isSamePersonNameTR(p.name, cn.personName))
      : undefined;
    const resolvedGroupIdx =
      typeof matchedCurrent?.groupIdx === 'number' ? matchedCurrent.groupIdx : cn.groupIdx;

    return {
      id: numericId,
      cloudNoteId: cn.id,
      date: cn.date,
      type: cn.type,
      desc: cn.desc || `${cn.personName} (${cn.type})`,
      isNewRef: false,
      swapMyPerson: cn.personName,
      swapWithPerson: cn.swapWithPerson || undefined,
      swapTargetDate: cn.swapTargetDate || undefined,
      swapShiftType: cn.swapShiftType,
      targetGroupIdx: resolvedGroupIdx,
      unitId: cn.unitId,
      attachmentName: cn.attachmentName || undefined,
      attachmentType: cn.attachmentType || undefined,
      attachmentDataUrl: cn.attachmentDataUrl || undefined,
    };
  });
}

const recentGroupChangeNotifMap = new Map<string, number>();

export interface PersonnelGroupChangeItem {
  personName: string;
  fromGroupIdx: number;
  fromGroupName: string;
  toGroupIdx: number;
  toGroupName: string;
}

/**
 * Compares previous and updated groupMembers/groupNames arrays on a unit and returns
 * every personnel whose assigned group index changed (e.g. moved from 1. Grup to 3. Grup).
 */
export function detectPersonnelGroupChanges(params: {
  oldGroupNames?: string[] | null;
  oldGroupMembers?: string[] | null;
  newGroupNames?: string[] | null;
  newGroupMembers?: string[] | null;
}): PersonnelGroupChangeItem[] {
  const oldMembersArr = params.oldGroupMembers || [];
  const oldNamesArr = params.oldGroupNames || [];
  const newMembersArr = params.newGroupMembers || [];
  const newNamesArr = params.newGroupNames || [];

  const oldLen = Math.max(oldMembersArr.length, oldNamesArr.length);
  const newLen = Math.max(newMembersArr.length, newNamesArr.length);
  if (oldLen === 0 || newLen === 0) return [];

  const oldGroupByPerson: Array<{ personName: string; groupIdx: number; groupName: string }> = [];
  for (let g = 0; g < oldLen; g++) {
    const gName = (oldNamesArr[g] || '').trim() || `${g + 1}. Grup`;
    const list = resolveSlotPersonnelList(oldNamesArr[g], oldMembersArr[g]);
    for (const person of list) {
      if (!oldGroupByPerson.some((item) => isSamePersonNameTR(item.personName, person))) {
        oldGroupByPerson.push({ personName: person, groupIdx: g, groupName: gName });
      }
    }
  }

  if (oldGroupByPerson.length === 0) return [];

  const changes: PersonnelGroupChangeItem[] = [];
  for (let toG = 0; toG < newLen; toG++) {
    const toGroupName = (newNamesArr[toG] || '').trim() || `${toG + 1}. Grup`;
    const list = resolveSlotPersonnelList(newNamesArr[toG], newMembersArr[toG]);
    for (const person of list) {
      const prevEntry = oldGroupByPerson.find((item) =>
        isSamePersonNameTR(item.personName, person)
      );
      if (prevEntry && prevEntry.groupIdx !== toG) {
        changes.push({
          personName: person,
          fromGroupIdx: prevEntry.groupIdx,
          fromGroupName: prevEntry.groupName,
          toGroupIdx: toG,
          toGroupName,
        });
      }
    }
  }

  return changes;
}

function mergePersonnelGroupChanges(
  detected: PersonnelGroupChangeItem[],
  explicit?: PersonnelGroupChangeItem[]
): PersonnelGroupChangeItem[] {
  const combined = [...(explicit || []), ...detected];
  const unique: PersonnelGroupChangeItem[] = [];
  for (const item of combined) {
    if (!item || !item.personName || item.fromGroupIdx === item.toGroupIdx) continue;
    const exists = unique.some(
      (u) =>
        isSamePersonNameTR(u.personName, item.personName) && u.toGroupIdx === item.toGroupIdx
    );
    if (!exists) {
      unique.push(item);
    }
  }
  return unique;
}

/**
 * Migrates existing `/rosterNotes` and `/leaveRequests` documents in Firestore for transferred
 * personnel so their processed leaves, shift swaps, on-call duties, and requests stay attached
 * to their new group index (`toGroupIdx`).
 */
async function migrateTransferredPersonnelRecordsInCloud(
  unitId: string,
  changes: PersonnelGroupChangeItem[]
): Promise<void> {
  if (!unitId || changes.length === 0) return;

  try {
    const notesQuery = query(
      collection(db, 'units', unitId, 'rosterNotes'),
      where('unitId', '==', unitId)
    );
    const notesSnap = await getDocs(notesQuery);
    const noteUpdates: Promise<void>[] = [];
    notesSnap.forEach((d) => {
      const data = d.data() as Omit<UnitRosterNoteDoc, 'id'>;
      const matchedChange = changes.find((c) => isSamePersonNameTR(c.personName, data.personName));
      if (matchedChange && data.groupIdx !== matchedChange.toGroupIdx) {
        noteUpdates.push(
          updateDoc(doc(db, 'units', unitId, 'rosterNotes', d.id), {
            groupIdx: matchedChange.toGroupIdx,
            updatedAt: serverTimestamp(),
          }).catch(() => {})
        );
      }
    });
    if (noteUpdates.length > 0) {
      await Promise.all(noteUpdates);
    }
  } catch {
    // Non-fatal if note migration encounters transient error
  }

  try {
    const reqsQuery = query(
      collection(db, 'units', unitId, 'leaveRequests'),
      where('unitId', '==', unitId)
    );
    const reqsSnap = await getDocs(reqsQuery);
    const reqUpdates: Promise<void>[] = [];
    reqsSnap.forEach((d) => {
      const data = d.data() as Omit<UnitLeaveRequestDoc, 'id'>;
      const matchedChange = changes.find((c) => isSamePersonNameTR(c.personName, data.personName));
      if (matchedChange && data.groupIdx !== matchedChange.toGroupIdx) {
        reqUpdates.push(
          updateDoc(doc(db, 'units', unitId, 'leaveRequests', d.id), {
            groupIdx: matchedChange.toGroupIdx,
            updatedAt: serverTimestamp(),
          }).catch(() => {})
        );
      }
    });
    if (reqUpdates.length > 0) {
      await Promise.all(reqUpdates);
    }
  } catch {
    // Non-fatal if request migration encounters transient error
  }
}

/**
 * Emits a targeted personal notification document into `/units/{unitId}/announcements`
 * for each worker whose shift group was changed by the Director or Bureau Admin, and
 * migrates their existing rosterNotes/leaveRequests to their new group index.
 */
export async function emitPersonnelGroupChangeNotifications(
  unitId: string,
  changes: PersonnelGroupChangeItem[]
): Promise<void> {
  const user = auth.currentUser;
  if (!user || !unitId || changes.length === 0) return;

  // Migrate the personnel's processed leaves/swaps/requests to their new group in Firestore
  void migrateTransferredPersonnelRecordsInCloud(unitId, changes);

  const authorName = clampString(
    user.displayName || user.email || 'İdari Büro / Kurum Müdürü',
    100,
    'İdari Büro / Kurum Müdürü'
  );
  const safeAuthorName = authorName.length >= 1 ? authorName : 'İdari Büro / Kurum Müdürü';
  const nowMs = Date.now();

  for (let i = 0; i < changes.length; i++) {
    const change = changes[i];
    const dedupeKey = `${unitId}:${change.personName.toLocaleLowerCase('tr-TR')}:${change.fromGroupIdx}->${change.toGroupIdx}`;
    const lastSent = recentGroupChangeNotifMap.get(dedupeKey) || 0;
    if (nowMs - lastSent < 2500) {
      continue;
    }
    recentGroupChangeNotifMap.set(dedupeKey, nowMs);

    const annId = `ann_${nowMs}_grp_${i}_${Math.random().toString(36).slice(2, 6)}`;
    const content = clampString(
      `Sayın ${change.personName}, vardiya çalışma grubunuz yönetici (${safeAuthorName}) tarafından ${change.fromGroupName} grubundan ${change.toGroupName} grubuna değiştirilmiştir. İşlenmiş izinleriniz ve nöbet çizelgeniz yeni grubunuza otomatik olarak aktarılmıştır.`,
      2000,
      ''
    );

    const payload = {
      unitId,
      title: `Vardiya Grubu Değişikliği (${change.personName})`,
      content,
      authorName: safeAuthorName,
      authorUid: user.uid,
      attachmentName: clampString(change.personName, 160, ''),
      attachmentType: 'GROUP_CHANGE_NOTIF',
      attachmentDataUrl: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    try {
      await setDoc(doc(db, 'units', unitId, 'announcements', annId), payload);
    } catch {
      // Non-fatal if notification write fails
    }
  }
}

/**
 * Creates or updates an InstitutionUnit in Firestore (Strict blueprint-validated payload).
 */
export async function saveInstitutionUnitToCloud(params: {
  existingUnit?: InstitutionUnitDoc | null;
  name: string;
  institutionType: InstitutionType;
  city: string;
  unitCode: string;
  settings: AppSettings;
  refDate: string;
  refGroupIdx: number;
  refType: 'GUNDUZ' | 'AKSAM';
  announcement: string;
  explicitGroupChanges?: PersonnelGroupChangeItem[];
}): Promise<string> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Veri girişi için Büro / Yönetici girişi yapmalısınız.');
  }

  const cleanCode = sanitizeUnitCode(params.unitCode);
  const unitId = params.existingUnit?.id || makeSafeDocId(`${params.city}-${cleanCode}`);
  const numGroups = Math.min(10, Math.max(2, Math.round(params.settings.numGroups || 5)));

  const groupNames = Array.from({ length: numGroups }, (_, i) => {
    const raw = clampString(params.settings.groupNames[i], 60, `${i + 1}. Grup`);
    return raw.length >= 1 ? raw : `${i + 1}. Grup`;
  });

  const groupMembers = Array.from({ length: numGroups }, (_, i) =>
    clampString(params.settings.groupMembers[i], 1200, '')
  );

  const safeRefGroupIdx = Math.min(numGroups - 1, Math.max(0, Math.round(params.refGroupIdx || 0)));
  const cleanName = clampString(params.name, 100, '112 Kurum Birimi');
  const safeName = cleanName.length >= 2 ? cleanName : '112 Kurum Birimi';
  const cleanCity = clampString(params.city, 50, 'Manisa');
  const safeCity = cleanCity.length >= 2 ? cleanCity : 'Manisa';
  const ownerName = clampString(user.displayName || user.email || 'Büro Yöneticisi', 100, 'Büro Yöneticisi');

  const path = `units/${unitId}`;
  const existingDocData: Partial<InstitutionUnitDoc> | null = params.existingUnit || null;
  if (!existingDocData) {
    try {
      const snap = await getDoc(doc(db, 'units', unitId));
      if (snap.exists()) {
        const existingServerUnit = snap.data() as Partial<InstitutionUnitDoc>;
        throw new Error(
          `Sunucuda "${existingServerUnit.name || unitId}" (${cleanCode}) koduyla zaten kayıtlı bir kurum mevcut. Mevcut personel listesinin yanlışlıkla sıfırlanmaması için lütfen "Kurumlar" sekmesinden mevcut kurumu seçip düzenleyin veya farklı bir Kurum Kodu girin.`
        );
      }
    } catch (err) {
      if (err instanceof Error && err.message.includes('zaten kayıtlı bir kurum mevcut')) {
        throw err;
      }
      // Proceed with create if getDoc fails transiently
    }
  }

  if (existingDocData) {
    const detectedChanges = detectPersonnelGroupChanges({
      oldGroupNames: existingDocData.groupNames,
      oldGroupMembers: existingDocData.groupMembers,
      newGroupNames: groupNames,
      newGroupMembers: groupMembers,
    });
    const groupChanges = mergePersonnelGroupChanges(detectedChanges, params.explicitGroupChanges);

    const existingOwnerUid = existingDocData.ownerUid || user.uid;
    const existingAdmins = Array.isArray(existingDocData.adminUids) && existingDocData.adminUids.length > 0
      ? existingDocData.adminUids.slice(0, 10)
      : [existingOwnerUid];
    if (!existingAdmins.includes(user.uid) && existingAdmins.length < 10) {
      existingAdmins.push(user.uid);
    }

    const safeInstType = sanitizeInstitutionType(params.institutionType);
    const updatePayload = {
      name: safeName,
      institutionType: safeInstType,
      city: safeCity,
      unitCode: cleanCode,
      ownerName,
      adminUids: existingAdmins,
      numGroups,
      is24HourSystem: Boolean(params.settings.is24HourSystem),
      dayStart: ensureHHMM(params.settings.dayStart, '09:00'),
      dayEnd: ensureHHMM(params.settings.dayEnd, '19:00'),
      nightStart: ensureHHMM(params.settings.nightStart, '19:00'),
      nightEnd: ensureHHMM(params.settings.nightEnd, '09:00'),
      shift24Start: ensureHHMM(params.settings.shift24Start, '08:00'),
      restHours: Math.min(168, Math.max(12, Math.round(params.settings.restHours || 72))),
      dayRestHours: Math.min(
        168,
        Math.max(12, Math.round(params.settings.dayRestHours ?? params.settings.restHours ?? 72))
      ),
      nightRestHours: Math.min(
        168,
        Math.max(12, Math.round(params.settings.nightRestHours ?? params.settings.restHours ?? 72))
      ),
      shiftTransition:
        params.settings.shiftTransition === 'SAME' ? ('SAME' as const) : ('ALTERNATE' as const),
      groupCycleMode: encodeGroupCycleModeForFirestore(params.settings.groupCycleMode),
      groupNames,
      groupMembers,
      refDate: ensureISODate(params.refDate, '2026-11-01'),
      refGroupIdx: safeRefGroupIdx,
      refType: params.refType === 'AKSAM' ? ('AKSAM' as const) : ('GUNDUZ' as const),
      announcement: clampString(params.announcement, 400, ''),
      updatedAt: serverTimestamp(),
    };

    try {
      await updateDoc(doc(db, 'units', unitId), updatePayload);
      if (groupChanges.length > 0) {
        await emitPersonnelGroupChangeNotifications(unitId, groupChanges);
      }
      return unitId;
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  } else {
    const safeInstType = sanitizeInstitutionType(params.institutionType);
    const createPayload = {
      name: safeName,
      institutionType: safeInstType,
      city: safeCity,
      unitCode: cleanCode,
      ownerUid: user.uid,
      ownerName,
      adminUids: [user.uid],
      numGroups,
      is24HourSystem: Boolean(params.settings.is24HourSystem),
      dayStart: ensureHHMM(params.settings.dayStart, '09:00'),
      dayEnd: ensureHHMM(params.settings.dayEnd, '19:00'),
      nightStart: ensureHHMM(params.settings.nightStart, '19:00'),
      nightEnd: ensureHHMM(params.settings.nightEnd, '09:00'),
      shift24Start: ensureHHMM(params.settings.shift24Start, '08:00'),
      restHours: Math.min(168, Math.max(12, Math.round(params.settings.restHours || 72))),
      dayRestHours: Math.min(
        168,
        Math.max(12, Math.round(params.settings.dayRestHours ?? params.settings.restHours ?? 72))
      ),
      nightRestHours: Math.min(
        168,
        Math.max(12, Math.round(params.settings.nightRestHours ?? params.settings.restHours ?? 72))
      ),
      shiftTransition:
        params.settings.shiftTransition === 'SAME' ? ('SAME' as const) : ('ALTERNATE' as const),
      groupCycleMode: encodeGroupCycleModeForFirestore(params.settings.groupCycleMode),
      groupNames,
      groupMembers,
      refDate: ensureISODate(params.refDate, '2026-11-01'),
      refGroupIdx: safeRefGroupIdx,
      refType: params.refType === 'AKSAM' ? ('AKSAM' as const) : ('GUNDUZ' as const),
      announcement: clampString(params.announcement, 400, ''),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    try {
      await setDoc(doc(db, 'units', unitId), createPayload);
      return unitId;
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  }
}

/**
 * Updates only the groupNames and groupMembers arrays on an existing InstitutionUnit
 * directly from the Monthly Roster Table (rename person, reorder ↑↓, transfer group, swap positions, rename group).
 */
export async function updateUnitRosterStructureInCloud(params: {
  unit: InstitutionUnitDoc;
  groupNames: string[];
  groupMembers: string[];
  explicitGroupChanges?: PersonnelGroupChangeItem[];
}): Promise<void> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Tablo personel ve grup yapısını düzenlemek için yönetici girişi yapmalısınız.');
  }

  const numGroups = Math.min(10, Math.max(2, Math.round(params.unit.numGroups || 5)));
  const cleanGroupNames = Array.from({ length: numGroups }, (_, i) => {
    const raw = clampString(params.groupNames[i], 60, `${i + 1}. Grup`);
    return raw.length >= 1 ? raw : `${i + 1}. Grup`;
  });
  const cleanGroupMembers = Array.from({ length: numGroups }, (_, i) =>
    clampString(params.groupMembers[i], 1200, '')
  );

  const detectedChanges = detectPersonnelGroupChanges({
    oldGroupNames: params.unit.groupNames,
    oldGroupMembers: params.unit.groupMembers,
    newGroupNames: cleanGroupNames,
    newGroupMembers: cleanGroupMembers,
  });
  const groupChanges = mergePersonnelGroupChanges(detectedChanges, params.explicitGroupChanges);

  const path = `units/${params.unit.id}`;
  try {
    await updateDoc(doc(db, 'units', params.unit.id), {
      groupNames: cleanGroupNames,
      groupMembers: cleanGroupMembers,
      updatedAt: serverTimestamp(),
    });
    if (groupChanges.length > 0) {
      await emitPersonnelGroupChangeNotifications(params.unit.id, groupChanges);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

/**
 * Syncs SettingsTab / PDF-Photo Importer edits (shift hours, rest hours, groups, personnel, reference date)
 * directly to the active InstitutionUnit document in Firestore so admin changes survive app resets.
 */
export async function syncUnitSettingsToCloud(params: {
  unit: InstitutionUnitDoc;
  settings: AppSettings;
  refRecord?: RefRecord | null;
}): Promise<void> {
  const user = auth.currentUser;
  if (!user) return;

  const numGroups = Math.min(10, Math.max(2, Math.round(params.settings.numGroups || params.unit.numGroups || 5)));
  const cleanGroupNames = Array.from({ length: numGroups }, (_, i) => {
    const raw = clampString(params.settings.groupNames[i], 60, `${i + 1}. Grup`);
    return raw.length >= 1 ? raw : `${i + 1}. Grup`;
  });
  const cleanGroupMembers = Array.from({ length: numGroups }, (_, i) =>
    clampString(params.settings.groupMembers[i], 1200, '')
  );

  const groupChanges = detectPersonnelGroupChanges({
    oldGroupNames: params.unit.groupNames,
    oldGroupMembers: params.unit.groupMembers,
    newGroupNames: cleanGroupNames,
    newGroupMembers: cleanGroupMembers,
  });

  const restHours = Math.min(168, Math.max(12, Math.round(params.settings.restHours || params.unit.restHours || 48)));
  const dayRestHours = Math.min(
    168,
    Math.max(12, Math.round(params.settings.dayRestHours ?? restHours))
  );
  const nightRestHours = Math.min(
    168,
    Math.max(12, Math.round(params.settings.nightRestHours ?? restHours))
  );

  const updatePayload: Record<string, unknown> = {
    numGroups,
    is24HourSystem: Boolean(params.settings.is24HourSystem),
    dayStart: ensureHHMM(params.settings.dayStart, params.unit.dayStart || '09:00'),
    dayEnd: ensureHHMM(params.settings.dayEnd, params.unit.dayEnd || '19:00'),
    nightStart: ensureHHMM(params.settings.nightStart, params.unit.nightStart || '19:00'),
    nightEnd: ensureHHMM(params.settings.nightEnd, params.unit.nightEnd || '09:00'),
    shift24Start: ensureHHMM(params.settings.shift24Start, params.unit.shift24Start || '08:00'),
    restHours,
    dayRestHours,
    nightRestHours,
    shiftTransition:
      params.settings.shiftTransition === 'SAME' ? ('SAME' as const) : ('ALTERNATE' as const),
    groupCycleMode: encodeGroupCycleModeForFirestore(params.settings.groupCycleMode),
    groupNames: cleanGroupNames,
    groupMembers: cleanGroupMembers,
    updatedAt: serverTimestamp(),
  };

  if (params.refRecord) {
    updatePayload.refDate = ensureISODate(params.refRecord.refDate, params.unit.refDate || '2026-11-01');
    updatePayload.refGroupIdx = Math.min(
      numGroups - 1,
      Math.max(0, Math.round(params.refRecord.myGroupIdx || 0))
    );
    updatePayload.refType =
      params.refRecord.refType === 'AKSAM' ? ('AKSAM' as const) : ('GUNDUZ' as const);
  } else if (params.unit.refGroupIdx >= numGroups) {
    updatePayload.refGroupIdx = 0;
  }

  const path = `units/${params.unit.id}`;
  try {
    await updateDoc(doc(db, 'units', params.unit.id), updatePayload);
    if (groupChanges.length > 0) {
      await emitPersonnelGroupChangeNotifications(params.unit.id, groupChanges);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

/**
 * Subscribes to shared Monthly Roster Table styling & bulk cell color highlights (`/units/{unitId}/tableMeta/style`).
 */
export function subscribeToUnitTableMeta(
  unitId: string | null | undefined,
  onMeta: (meta: UnitTableMetaDoc | null) => void
): () => void {
  if (!unitId) {
    onMeta(null);
    return () => {};
  }
  const path = `units/${unitId}/tableMeta/style`;
  return onSnapshot(
    doc(db, 'units', unitId, 'tableMeta', 'style'),
    (snap) => {
      if (!snap.exists()) {
        onMeta(null);
        return;
      }
      onMeta(snap.data() as UnitTableMetaDoc);
    },
    (error) => {
      // Non-fatal fallback if offline or not yet initialized
      if (error instanceof Error && error.message.includes('Missing or insufficient permissions')) {
        try {
          handleFirestoreError(error, OperationType.GET, path);
        } catch {
          // Non-fatal fallback
        }
      }
      onMeta(null);
    }
  );
}

/**
 * Saves shared Monthly Roster Table styling & bulk cell color highlights to `/units/{unitId}/tableMeta/style`.
 * Strictly enforces blueprint constraints (customTitle <= 120 chars, cellHighlights <= 500 entries).
 */
export async function saveUnitTableMetaToCloud(params: {
  unitId: string;
  tableTheme: 'classic' | 'modern' | 'dark' | 'contrast';
  fontSize: 'sm' | 'md' | 'lg';
  rowDensity: 'compact' | 'normal' | 'comfortable';
  highlightWeekends: boolean;
  zebraGroups: boolean;
  colorizeShiftCodes: boolean;
  showTotalsColumn: boolean;
  highlightToday: boolean;
  boldGroupDividers: boolean;
  showLegend: boolean;
  customTitle: string;
  cellHighlights: Record<string, string>;
  pdfDocMetaJson?: string;
}): Promise<void> {
  const user = auth.currentUser;
  if (!user) return;

  const sanitizedHighlights: Record<string, string> = {};
  const entries = Object.entries(params.cellHighlights || {});
  for (let i = 0; i < entries.length && Object.keys(sanitizedHighlights).length < 500; i++) {
    const [k, v] = entries[i];
    if (typeof k === 'string' && k.length > 0 && k.length <= 160 && typeof v === 'string' && v.length > 0 && v.length <= 32) {
      sanitizedHighlights[k] = v;
    }
  }

  const allowedThemes = ['classic', 'modern', 'dark', 'contrast'] as const;
  const allowedFonts = ['sm', 'md', 'lg'] as const;
  const allowedDensity = ['compact', 'normal', 'comfortable'] as const;

  const safeTheme = allowedThemes.includes(params.tableTheme) ? params.tableTheme : 'classic';
  const safeFont = allowedFonts.includes(params.fontSize) ? params.fontSize : 'md';
  const safeDensity = allowedDensity.includes(params.rowDensity) ? params.rowDensity : 'normal';
  const safeCustomTitle = clampString(params.customTitle, 120, '');

  const path = `units/${params.unitId}/tableMeta/style`;
  const metaRef = doc(db, 'units', params.unitId, 'tableMeta', 'style');

  const commonFields: Record<string, unknown> = {
    tableTheme: safeTheme,
    fontSize: safeFont,
    rowDensity: safeDensity,
    highlightWeekends: Boolean(params.highlightWeekends),
    zebraGroups: Boolean(params.zebraGroups),
    colorizeShiftCodes: Boolean(params.colorizeShiftCodes),
    showTotalsColumn: Boolean(params.showTotalsColumn),
    highlightToday: Boolean(params.highlightToday),
    boldGroupDividers: Boolean(params.boldGroupDividers),
    showLegend: Boolean(params.showLegend),
    customTitle: safeCustomTitle,
    cellHighlights: sanitizedHighlights,
    updatedByUid: user.uid,
    updatedAt: serverTimestamp(),
  };

  if (typeof params.pdfDocMetaJson === 'string') {
    commonFields.pdfDocMetaJson = params.pdfDocMetaJson.slice(0, 4000);
  }

  let alreadyExists = false;
  try {
    const existingSnap = await getDoc(metaRef);
    alreadyExists = existingSnap.exists();
  } catch {
    alreadyExists = false;
  }

  if (alreadyExists) {
    try {
      await updateDoc(metaRef, commonFields);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  } else {
    try {
      await setDoc(metaRef, {
        unitId: params.unitId,
        ...commonFields,
        createdAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  }
}

/**
 * Subscribes to the signed-in Google user's cloud session recovery profile (`/userProfiles/{uid}`).
 */
export function subscribeToUserCloudProfile(
  uid: string | null | undefined,
  onProfile: (profile: UserCloudProfileDoc | null) => void
): () => void {
  if (!uid) {
    onProfile(null);
    return () => {};
  }
  return onSnapshot(
    doc(db, 'userProfiles', uid),
    (snap) => {
      if (!snap.exists()) {
        onProfile(null);
        return;
      }
      onProfile(snap.data() as UserCloudProfileDoc);
    },
    () => {
      onProfile(null);
    }
  );
}

/**
 * Saves the signed-in Google user's connected institution, role, group, and preferences to `/userProfiles/{uid}`
 * so resetting the device or switching devices restores their server link automatically (zero PII).
 */
export async function saveUserCloudProfileToCloud(params: {
  activeUnitId: string;
  activeUnitCity: string;
  appRoleMode: AppRoleMode;
  workerName: string;
  myGroupIdx: number;
  kvkkAccepted: boolean;
  theme: AppThemeId;
  defaultStartTab: 'home' | 'calendar';
}): Promise<void> {
  const user = auth.currentUser;
  if (!user) return;

  const path = `userProfiles/${user.uid}`;
  const profileRef = doc(db, 'userProfiles', user.uid);

  const safeTheme = clampString(params.theme, 20, 'dark');
  const commonFields = {
    activeUnitId: clampString(params.activeUnitId, 128, ''),
    activeUnitCity: clampString(params.activeUnitCity, 50, ''),
    appRoleMode: params.appRoleMode === 'admin' ? ('admin' as const) : ('personnel' as const),
    workerName: clampString(params.workerName, 100, ''),
    myGroupIdx: Math.min(9, Math.max(0, Math.round(params.myGroupIdx || 0))),
    kvkkAccepted: Boolean(params.kvkkAccepted),
    theme: safeTheme.length >= 2 ? safeTheme : 'dark',
    defaultStartTab: params.defaultStartTab === 'calendar' ? ('calendar' as const) : ('home' as const),
    updatedAt: serverTimestamp(),
  };

  let alreadyExists = false;
  try {
    const existingSnap = await getDoc(profileRef);
    alreadyExists = existingSnap.exists();
  } catch {
    alreadyExists = false;
  }

  if (alreadyExists) {
    try {
      await updateDoc(profileRef, commonFields);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  } else {
    try {
      await setDoc(profileRef, {
        ownerUid: user.uid,
        ...commonFields,
        createdAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  }
}

function sanitizeBoundedInboxIdList(ids: unknown, maxItems = 200): string[] {
  if (!Array.isArray(ids)) return [];
  const seen = new Set<string>();
  const cleaned: string[] = [];
  for (const raw of ids) {
    if (typeof raw !== 'string') continue;
    const trimmed = raw.trim().slice(0, 128);
    if (!trimmed || seen.has(trimmed)) continue;
    seen.add(trimmed);
    cleaned.push(trimmed);
  }
  return cleaned.length > maxItems ? cleaned.slice(cleaned.length - maxItems) : cleaned;
}

/**
 * Permanently syncs the signed-in user's individually deleted notification IDs
 * (announcements + rejected leave requests) to `/userProfiles/{uid}` so
 * reinstalling the APK, clearing cache, or switching devices never resurrects
 * notifications the user already deleted from their personal inbox.
 */
export async function saveUserInboxDeletionsToCloud(params: {
  deletedAnnouncementIds?: string[];
  deletedRejectedReqIds?: string[];
  fallbackProfile?: {
    activeUnitId?: string;
    activeUnitCity?: string;
    appRoleMode?: AppRoleMode;
    workerName?: string;
    myGroupIdx?: number;
    kvkkAccepted?: boolean;
    theme?: AppThemeId;
    defaultStartTab?: 'home' | 'calendar';
  };
}): Promise<void> {
  const user = auth.currentUser;
  if (!user) return;

  const path = `userProfiles/${user.uid}`;
  const profileRef = doc(db, 'userProfiles', user.uid);

  let existingData: UserCloudProfileDoc | null = null;
  try {
    const existingSnap = await getDoc(profileRef);
    if (existingSnap.exists()) {
      existingData = existingSnap.data() as UserCloudProfileDoc;
    }
  } catch {
    existingData = null;
  }

  const prevAnnIds = sanitizeBoundedInboxIdList(existingData?.deletedAnnouncementIds);
  const prevReqIds = sanitizeBoundedInboxIdList(existingData?.deletedRejectedReqIds);

  const mergedAnnIds = sanitizeBoundedInboxIdList([
    ...prevAnnIds,
    ...(params.deletedAnnouncementIds || []),
  ]);
  const mergedReqIds = sanitizeBoundedInboxIdList([
    ...prevReqIds,
    ...(params.deletedRejectedReqIds || []),
  ]);

  if (existingData) {
    const annChanged =
      mergedAnnIds.length !== prevAnnIds.length ||
      mergedAnnIds.some((id, idx) => id !== prevAnnIds[idx]);
    const reqChanged =
      mergedReqIds.length !== prevReqIds.length ||
      mergedReqIds.some((id, idx) => id !== prevReqIds[idx]);
    if (!annChanged && !reqChanged) {
      return;
    }
    try {
      await updateDoc(profileRef, {
        deletedAnnouncementIds: mergedAnnIds,
        deletedRejectedReqIds: mergedReqIds,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  } else {
    const fb = params.fallbackProfile;
    const safeTheme = clampString(fb?.theme || 'dark', 20, 'dark');
    try {
      await setDoc(profileRef, {
        ownerUid: user.uid,
        activeUnitId: clampString(fb?.activeUnitId || '', 128, ''),
        activeUnitCity: clampString(fb?.activeUnitCity || '', 50, ''),
        appRoleMode: fb?.appRoleMode === 'admin' ? 'admin' : 'personnel',
        workerName: clampString(fb?.workerName || '', 100, ''),
        myGroupIdx: Math.min(9, Math.max(0, Math.round(fb?.myGroupIdx || 0))),
        kvkkAccepted: Boolean(fb?.kvkkAccepted),
        theme: safeTheme.length >= 2 ? safeTheme : 'dark',
        defaultStartTab: fb?.defaultStartTab === 'calendar' ? 'calendar' : 'home',
        deletedAnnouncementIds: mergedAnnIds,
        deletedRejectedReqIds: mergedReqIds,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  }
}

/**
 * Adds an official bureau roster note (Becayiş, İzin/Rapor, İcap Nöbeti, Nöbet Boşa Çıkarma, Ek Nöbet, Görevlendirme, Not) to `/units/{unitId}/rosterNotes/{noteId}`.
 */
export async function addUnitRosterNoteToCloud(params: {
  unitId: string;
  date: string;
  type: RosterRecordType;
  personName: string;
  groupIdx: number;
  swapWithPerson?: string;
  swapTargetDate?: string;
  swapShiftType?: 'GUNDUZ' | 'AKSAM';
  desc?: string;
  attachmentName?: string;
  attachmentType?: string;
  attachmentDataUrl?: string;
}): Promise<string> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Büro kaydı eklemek için yönetici girişi yapmalısınız.');
  }

  const noteId = `note_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const path = `units/${params.unitId}/rosterNotes/${noteId}`;

  const cleanPerson = clampString(params.personName, 100, 'Personel');
  const safePerson = cleanPerson.length >= 2 ? cleanPerson : 'Personel';
  const cleanTargetDate = params.swapTargetDate?.trim()
    ? ensureISODate(params.swapTargetDate, '')
    : '';
  const rawAttachmentDataUrl = (params.attachmentDataUrl || '').trim();
  if (rawAttachmentDataUrl.length > 750_000) {
    throw new Error('Rapor fotoğrafı boyutu sunucu sınırını aşıyor.');
  }

  const payload: Record<string, unknown> = {
    unitId: params.unitId,
    date: ensureISODate(params.date, '2026-11-01'),
    type: params.type,
    personName: safePerson,
    groupIdx: Math.min(9, Math.max(0, Math.round(params.groupIdx || 0))),
    swapWithPerson: clampString(params.swapWithPerson, 100, ''),
    swapTargetDate: cleanTargetDate,
    swapShiftType: params.swapShiftType === 'AKSAM' ? ('AKSAM' as const) : ('GUNDUZ' as const),
    desc: clampString(params.desc, 240, ''),
    authorUid: user.uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (rawAttachmentDataUrl) {
    payload.attachmentName = clampString(params.attachmentName, 160, 'rapor_fotografi.jpg');
    payload.attachmentType = clampString(params.attachmentType, 80, 'image/jpeg');
    payload.attachmentDataUrl = rawAttachmentDataUrl;
  }

  try {
    await setDoc(doc(db, 'units', params.unitId, 'rosterNotes', noteId), payload);
    return noteId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

/**
 * Adds a range of official bureau roster notes (e.g., multi-day annual leave / report / icap)
 * across startDate .. endDate inclusive (max 31 days per batch).
 */
export async function addUnitRosterNoteRangeToCloud(params: {
  unitId: string;
  startDate: string;
  endDate?: string;
  type: RosterRecordType;
  personName: string;
  groupIdx: number;
  swapWithPerson?: string;
  swapTargetDate?: string;
  swapShiftType?: 'GUNDUZ' | 'AKSAM';
  desc?: string;
  attachmentName?: string;
  attachmentType?: string;
  attachmentDataUrl?: string;
}): Promise<number> {
  const startISO = ensureISODate(params.startDate, '2026-11-01');
  const endISO =
    params.endDate && params.endDate.trim() && params.type !== 'Nöbet Değişimi'
      ? ensureISODate(params.endDate, startISO)
      : startISO;

  const [sy, sm, sd] = startISO.split('-').map((n) => parseInt(n, 10));
  const [ey, em, ed] = endISO.split('-').map((n) => parseInt(n, 10));
  const startDT = new Date(sy, sm - 1, sd);
  const endDT = new Date(ey, em - 1, ed);

  if (endDT.getTime() <= startDT.getTime()) {
    await addUnitRosterNoteToCloud({
      ...params,
      date: startISO,
    });
    return 1;
  }

  let count = 0;
  const cursor = new Date(startDT);
  while (cursor.getTime() <= endDT.getTime() && count < 31) {
    const iso = `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, '0')}-${String(
      cursor.getDate()
    ).padStart(2, '0')}`;
    // Store the attachment once on the first day of the range so multi-day reports stay lightweight
    await addUnitRosterNoteToCloud({
      ...params,
      date: iso,
      attachmentName: count === 0 ? params.attachmentName : undefined,
      attachmentType: count === 0 ? params.attachmentType : undefined,
      attachmentDataUrl: count === 0 ? params.attachmentDataUrl : undefined,
    });
    count++;
    cursor.setDate(cursor.getDate() + 1);
  }
  return count;
}

export async function deleteUnitRosterNoteFromCloud(
  unitId: string,
  noteId: string
): Promise<void> {
  const path = `units/${unitId}/rosterNotes/${noteId}`;
  try {
    await deleteDoc(doc(db, 'units', unitId, 'rosterNotes', noteId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export const MAX_ANNOUNCEMENT_FILE_BYTES = 5 * 1024 * 1024; // 5 MB
export const MAX_ANNOUNCEMENT_DATA_URL_LENGTH = 7_500_000;
const SINGLE_DOC_DATA_URL_THRESHOLD = 750_000;
const ANNOUNCEMENT_CHUNK_SIZE = 700_000;
const announcementChunkDataCache = new Map<string, string>();

export const PERSONAL_ANNOUNCEMENT_TYPE = 'PERSONAL_ANNOUNCEMENT';
export const PERSONAL_ANNOUNCEMENT_FILE_PREFIX = 'PERSONAL|';

export interface ParsedAnnouncementMeta {
  isGroupChange: boolean;
  isPersonal: boolean;
  targetPersonName: string;
  cleanAttachmentName: string;
  cleanAttachmentType: string;
  hasFileAttachment: boolean;
}

/**
 * Decodes general vs. individual (bireysel) vs. group-change announcement metadata
 * while staying 100% within the strict Firestore rules schema for `/units/{unitId}/announcements`.
 */
export function parseAnnouncementMeta(
  ann: Pick<UnitAnnouncementDoc, 'attachmentName' | 'attachmentType' | 'attachmentDataUrl'>
): ParsedAnnouncementMeta {
  const rawType = (ann.attachmentType || '').trim();
  const rawName = (ann.attachmentName || '').trim();
  const hasData = Boolean((ann.attachmentDataUrl || '').trim());

  if (rawType === 'GROUP_CHANGE_NOTIF') {
    return {
      isGroupChange: true,
      isPersonal: false,
      targetPersonName: rawName,
      cleanAttachmentName: '',
      cleanAttachmentType: '',
      hasFileAttachment: false,
    };
  }

  if (rawType === PERSONAL_ANNOUNCEMENT_TYPE) {
    return {
      isGroupChange: false,
      isPersonal: true,
      targetPersonName: rawName,
      cleanAttachmentName: '',
      cleanAttachmentType: '',
      hasFileAttachment: false,
    };
  }

  if (rawType.startsWith(PERSONAL_ANNOUNCEMENT_FILE_PREFIX)) {
    const cleanMime = rawType.slice(PERSONAL_ANNOUNCEMENT_FILE_PREFIX.length).trim() || 'application/pdf';
    let targetPersonName = '';
    let cleanFileName = rawName;
    if (rawName.startsWith('@')) {
      const sepIdx = rawName.indexOf('|');
      if (sepIdx > 1) {
        targetPersonName = rawName.slice(1, sepIdx).trim();
        cleanFileName = rawName.slice(sepIdx + 1).trim();
      } else {
        targetPersonName = rawName.slice(1).trim();
        cleanFileName = 'resmi_belge';
      }
    }
    return {
      isGroupChange: false,
      isPersonal: true,
      targetPersonName,
      cleanAttachmentName: cleanFileName || 'resmi_belge',
      cleanAttachmentType: cleanMime,
      hasFileAttachment: hasData,
    };
  }

  return {
    isGroupChange: false,
    isPersonal: false,
    targetPersonName: '',
    cleanAttachmentName: rawName,
    cleanAttachmentType: rawType,
    hasFileAttachment: hasData,
  };
}

/**
 * Publishes an official general or individual (bireysel) announcement (with optional attached
 * official letter / PDF / image up to 5 MB) to `/units/{unitId}/announcements/{annId}`.
 * General announcements also update the summary announcement text on `/units/{unitId}`;
 * individual announcements never overwrite the public unit banner.
 */
export async function addUnitAnnouncementToCloud(params: {
  unitId: string;
  title?: string;
  content: string;
  targetPersonName?: string;
  attachmentName?: string;
  attachmentType?: string;
  attachmentDataUrl?: string;
}): Promise<string> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Duyuru yayınlamak için yönetici girişi yapmalısınız.');
  }

  const cleanContent = clampString(params.content, 2000, '');
  if (!cleanContent) {
    throw new Error('Lütfen duyuru metnini yazın.');
  }

  const cleanTargetPerson = clampString(params.targetPersonName, 75, '');
  const isIndividual = Boolean(cleanTargetPerson);

  const defaultTitle = isIndividual
    ? `Bireysel Duyuru (${cleanTargetPerson})`
    : 'Resmi Kurum Duyurusu';
  const cleanTitle = clampString(params.title, 140, defaultTitle);
  const safeTitle = cleanTitle.length >= 1 ? cleanTitle : defaultTitle;
  const authorName = clampString(
    user.displayName || user.email || 'Kurum Yöneticisi',
    100,
    'Kurum Yöneticisi'
  );
  const safeAuthorName = authorName.length >= 1 ? authorName : 'Kurum Yöneticisi';

  const safeAttachmentName = clampString(params.attachmentName, 160, '');
  const safeAttachmentType = clampString(params.attachmentType, 80, '');
  const rawDataUrl = (params.attachmentDataUrl || '').trim();
  if (rawDataUrl.length > MAX_ANNOUNCEMENT_DATA_URL_LENGTH) {
    throw new Error('Eklenen resmi yazı / PDF dosyası çok büyük (en fazla 5 MB olmalıdır).');
  }

  const annId = `ann_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const path = `units/${params.unitId}/announcements/${annId}`;

  let storedAttachmentDataUrl = rawDataUrl;

  if (rawDataUrl.length > SINGLE_DOC_DATA_URL_THRESHOLD) {
    const chunks: string[] = [];
    for (let offset = 0; offset < rawDataUrl.length; offset += ANNOUNCEMENT_CHUNK_SIZE) {
      chunks.push(rawDataUrl.slice(offset, offset + ANNOUNCEMENT_CHUNK_SIZE));
    }
    if (chunks.length > 16) {
      throw new Error('Eklenen resmi yazı / PDF dosyası en fazla 5 MB olabilir.');
    }

    for (let idx = 0; idx < chunks.length; idx++) {
      const chunkId = `chunk_${String(idx).padStart(2, '0')}`;
      const chunkPath = `units/${params.unitId}/announcements/${annId}/chunks/${chunkId}`;
      try {
        await setDoc(doc(db, 'units', params.unitId, 'announcements', annId, 'chunks', chunkId), {
          unitId: params.unitId,
          announcementId: annId,
          chunkIndex: idx,
          chunkData: chunks[idx],
          createdAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, chunkPath);
      }
    }

    announcementChunkDataCache.set(annId, rawDataUrl);
    storedAttachmentDataUrl = `__CHUNKED__:${chunks.length}`;
  }

  let storedAttachmentName = rawDataUrl ? safeAttachmentName : '';
  let storedAttachmentType = rawDataUrl ? safeAttachmentType : '';

  if (isIndividual) {
    if (rawDataUrl) {
      const realMime = safeAttachmentType || 'application/pdf';
      storedAttachmentType = clampString(
        `${PERSONAL_ANNOUNCEMENT_FILE_PREFIX}${realMime}`,
        80,
        `${PERSONAL_ANNOUNCEMENT_FILE_PREFIX}application/pdf`
      );
      storedAttachmentName = clampString(
        `@${cleanTargetPerson}|${safeAttachmentName || 'resmi_belge'}`,
        160,
        `@${cleanTargetPerson}|resmi_belge`
      );
    } else {
      storedAttachmentType = PERSONAL_ANNOUNCEMENT_TYPE;
      storedAttachmentName = clampString(cleanTargetPerson, 160, '');
    }
  }

  const payload = {
    unitId: params.unitId,
    title: safeTitle,
    content: cleanContent,
    authorName: safeAuthorName,
    authorUid: user.uid,
    attachmentName: storedAttachmentName,
    attachmentType: storedAttachmentType,
    attachmentDataUrl: storedAttachmentDataUrl,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'units', params.unitId, 'announcements', annId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }

  // Only general announcements sync onto the public parent unit summary banner
  if (!isIndividual) {
    try {
      await updateDoc(doc(db, 'units', params.unitId), {
        announcement: clampString(cleanContent, 400, ''),
        updatedAt: serverTimestamp(),
      });
    } catch {
      // Non-fatal if parent summary update fails
    }
  }

  return annId;
}

export async function clearUnitAnnouncementSummaryInCloud(unitId: string): Promise<void> {
  if (!unitId) return;
  try {
    await updateDoc(doc(db, 'units', unitId), {
      announcement: '',
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-fatal if caller lacks write scope or summary already cleared
  }
}

export async function deleteUnitAnnouncementFromCloud(
  unitId: string,
  announcementId: string
): Promise<void> {
  const path = `units/${unitId}/announcements/${announcementId}`;
  try {
    const chunksQ = query(
      collection(db, 'units', unitId, 'announcements', announcementId, 'chunks'),
      where('unitId', '==', unitId),
      where('announcementId', '==', announcementId)
    );
    const chunkSnap = await getDocs(chunksQ);
    await Promise.all(
      chunkSnap.docs.map((cd) =>
        deleteDoc(doc(db, 'units', unitId, 'announcements', announcementId, 'chunks', cd.id))
      )
    );
  } catch {
    // Ignore chunk cleanup errors if announcement had no chunks
  }
  announcementChunkDataCache.delete(announcementId);
  try {
    await deleteDoc(doc(db, 'units', unitId, 'announcements', announcementId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }

  // Keep parent unit summary banner synchronized with remaining general announcements (or empty if none remain)
  try {
    const remainingQ = query(
      collection(db, 'units', unitId, 'announcements'),
      where('unitId', '==', unitId)
    );
    const remainingSnap = await getDocs(remainingQ);
    const remainingGeneral: Array<{ id: string; content: string }> = [];
    remainingSnap.forEach((d) => {
      if (d.id === announcementId) return;
      const data = d.data() as Omit<UnitAnnouncementDoc, 'id'>;
      const meta = parseAnnouncementMeta(data);
      if (!meta.isGroupChange && !meta.isPersonal) {
        remainingGeneral.push({ id: d.id, content: String(data.content || '') });
      }
    });
    remainingGeneral.sort((a, b) => b.id.localeCompare(a.id));
    const nextSummary =
      remainingGeneral.length > 0 ? clampString(remainingGeneral[0].content, 400, '') : '';
    await updateDoc(doc(db, 'units', unitId), {
      announcement: nextSummary,
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-fatal if parent summary sync fails
  }
}

function sanitizeApprovalStamp(stamp: FormApprovalStamp): FormApprovalStamp {
  const cleaned: FormApprovalStamp = {
    signedBy: clampString(stamp.signedBy, 100, 'Personel'),
    signerUid: clampString(stamp.signerUid, 128, ''),
    roleLabel: clampString(stamp.roleLabel, 80, 'Yetkili'),
    signedAtIso: clampString(stamp.signedAtIso, 40, new Date().toISOString()),
    verificationCode: clampString(stamp.verificationCode, 32, generateVerificationCode()),
    approved: Boolean(stamp.approved),
  };
  const sig = (stamp.signatureDataUrl || '').trim();
  if (sig && sig.length <= 50000) {
    cleaned.signatureDataUrl = sig;
  }
  return cleaned;
}

/**
 * Any individual worker can submit a leave, on-call (icap), shift swap, or note request
 * to their connected institution unit. Shift swaps start at PENDING_PARTNER (when partner is chosen),
 * Leave petitions start at PENDING_GS, and other notes start at PENDING.
 */
export async function submitUnitLeaveRequestToCloud(params: {
  unitId: string;
  startDate: string;
  endDate?: string;
  type: RosterRecordType;
  personName: string;
  groupIdx: number;
  swapWithPerson?: string;
  swapTargetDate?: string;
  swapShiftType?: 'GUNDUZ' | 'AKSAM';
  desc?: string;
  applicantTitle?: string;
  partnerGroupIdx?: number;
  applicantSignatureDataUrl?: string;
  attachmentName?: string;
  attachmentType?: string;
  attachmentDataUrl?: string;
}): Promise<string> {
  const reqId = `req_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const path = `units/${params.unitId}/leaveRequests/${reqId}`;

  const startISO = ensureISODate(params.startDate, '2026-11-01');
  const endISO =
    params.endDate && params.endDate.trim()
      ? ensureISODate(params.endDate, startISO)
      : startISO;
  const cleanPerson = clampString(params.personName, 100, 'Personel');
  const safePerson = cleanPerson.length >= 2 ? cleanPerson : 'Personel';
  const cleanSwapWith = clampString(params.swapWithPerson, 100, '');
  const cleanTargetDate = params.swapTargetDate?.trim()
    ? ensureISODate(params.swapTargetDate, '')
    : '';
  const rawAttachmentDataUrl = (params.attachmentDataUrl || '').trim();
  if (rawAttachmentDataUrl.length > 750_000) {
    throw new Error('Rapor fotoğrafı boyutu sunucu sınırını aşıyor.');
  }

  let initialStatus: LeaveRequestStatus = 'PENDING_GS';
  if (params.type === 'Nöbet Değişimi' && cleanSwapWith) {
    initialStatus = 'PENDING_PARTNER';
  }

  const verificationCode = generateVerificationCode(`${params.unitId}:${safePerson}:${startISO}`);
  const currentUid = auth.currentUser?.uid || '';

  const applicantStamp = sanitizeApprovalStamp({
    signedBy: safePerson,
    signerUid: currentUid,
    roleLabel: 'Talep Eden Personel',
    signedAtIso: new Date().toISOString(),
    signatureDataUrl: params.applicantSignatureDataUrl,
    verificationCode,
    approved: true,
  });

  const payload: Record<string, unknown> = {
    unitId: params.unitId,
    startDate: startISO,
    endDate: endISO < startISO ? startISO : endISO,
    type: params.type,
    personName: safePerson,
    groupIdx: Math.min(9, Math.max(0, Math.round(params.groupIdx || 0))),
    swapWithPerson: cleanSwapWith,
    swapTargetDate: cleanTargetDate,
    swapShiftType: params.swapShiftType === 'AKSAM' ? ('AKSAM' as const) : ('GUNDUZ' as const),
    desc: clampString(params.desc, 240, ''),
    status: initialStatus,
    verificationCode,
    approvals: {
      applicant: applicantStamp,
    },
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (params.applicantTitle?.trim()) {
    payload.applicantTitle = clampString(params.applicantTitle, 80, '');
  }
  if (typeof params.partnerGroupIdx === 'number' && params.partnerGroupIdx >= -1 && params.partnerGroupIdx <= 9) {
    payload.partnerGroupIdx = Math.round(params.partnerGroupIdx);
  }
  if (currentUid) {
    payload.requesterUid = clampString(currentUid, 128, '');
  }

  if (rawAttachmentDataUrl) {
    payload.attachmentName = clampString(params.attachmentName, 160, 'rapor_fotografi.jpg');
    payload.attachmentType = clampString(params.attachmentType, 80, 'image/jpeg');
    payload.attachmentDataUrl = rawAttachmentDataUrl;
  }

  try {
    await setDoc(doc(db, 'units', params.unitId, 'leaveRequests', reqId), payload);
    return reqId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

/**
 * Advances a multi-stage leave/swap request by one approval stage, recording the signer's
 * digital stamp (drawn signature + verified account + timestamp + verification code).
 * If the target stage reaches 'APPROVED', automatically writes the official record(s)
 * into `/units/{unitId}/rosterNotes`.
 */
export async function advanceUnitLeaveRequestStageInCloud(params: {
  reqDoc: UnitLeaveRequestDoc;
  signerName: string;
  signerRoleLabel?: string;
  signatureDataUrl?: string;
  forceFinalApprove?: boolean;
  isAdminPortal?: boolean;
  overrideNextStatus?: LeaveRequestStatus;
  overrideApprovalKey?: keyof LeaveRequestApprovalsMap;
}): Promise<{ nextStatus: LeaveRequestStatus; addedDays: number }> {
  const user = auth.currentUser;

  const {
    reqDoc,
    signerName,
    signerRoleLabel,
    signatureDataUrl,
    forceFinalApprove,
    isAdminPortal = false,
    overrideNextStatus,
    overrideApprovalKey,
  } = params;

  const cleanSigner = (signerName || '').trim();
  if (!user && !cleanSigner) {
    throw new Error('Onay ve imza işlemi için personel veya yönetici oturumu gereklidir.');
  }

  // Strict Anti-Self-Approval Guard based on active signer identity
  const isSignerSelf = Boolean(
    cleanSigner && isSamePersonNameTR(cleanSigner, reqDoc.personName)
  );
  const isUidSelf = Boolean(
    !cleanSigner && user?.uid && reqDoc.requesterUid && user.uid === reqDoc.requesterUid
  );
  const isGoogleSelf =
    !cleanSigner && verifyGoogleAccountMatchesPerson(reqDoc.personName, user).matched;
  if (isSignerSelf || isUidSelf || isGoogleSelf) {
    throw new Error(
      'Güvenlik kuralı gereği kendi oluşturduğunuz izin veya nöbet değişimi talebini kendiniz onaylayamazsınız.'
    );
  }

  // Strict stage-by-stage enforcement for official multi-stage forms (İzin / Rapor & Nöbet Değişimi)
  const isOfficialForm = reqDoc.type === 'İzin / Rapor' || reqDoc.type === 'Nöbet Değişimi';
  if (isOfficialForm) {
    if (reqDoc.status === 'PENDING_PARTNER' && isAdminPortal) {
      throw new Error(
        'Bu nöbet değişimi talebi henüz karşı personel tarafından kendi bireysel sayfasından onaylanmamıştır.'
      );
    }
    if (reqDoc.status === 'PENDING_BUREAU' && !isAdminPortal) {
      throw new Error(
        'Kalite Kontrol / İdari Büro onayı GS veya personel sayfasından verilemez; yetkili yönetici sisteminden giriş yapılmalıdır.'
      );
    }
    if (reqDoc.status === 'PENDING_DIRECTOR' && !isAdminPortal) {
      throw new Error(
        'Kurum Müdürü son onayı GS veya personel sayfasından verilemez; yalnızca Kurum Müdürü sistemi ile giriş yapılarak onay verilebilir.'
      );
    }
    if (
      forceFinalApprove &&
      (reqDoc.status === 'PENDING_PARTNER' ||
        reqDoc.status === 'PENDING_GS' ||
        reqDoc.status === 'PENDING_BUREAU')
    ) {
      throw new Error(
        'Resmi izin ve nöbet değişimi taleplerinde ara onay aşamaları (GS ve Kalite / İdari Büro) atlanarak doğrudan son onay verilemez.'
      );
    }
  }

  const stageMeta = getRequestStageMeta(reqDoc);
  let targetStatus: LeaveRequestStatus = forceFinalApprove
    ? 'APPROVED'
    : overrideNextStatus || stageMeta.nextStatus;
  let targetKey: keyof LeaveRequestApprovalsMap = forceFinalApprove
    ? 'director'
    : overrideApprovalKey || stageMeta.approvalKey;

  // Guarantee strict sequential progression on official forms
  if (isOfficialForm) {
    if (reqDoc.status === 'PENDING_PARTNER') {
      targetStatus = 'PENDING_GS';
      targetKey = 'partner';
    } else if (reqDoc.status === 'PENDING_GS') {
      targetStatus = 'PENDING_BUREAU';
      targetKey = 'gs';
    } else if (reqDoc.status === 'PENDING_BUREAU') {
      targetStatus = 'PENDING_DIRECTOR';
      targetKey = reqDoc.type === 'Nöbet Değişimi' ? 'bureau' : 'quality';
    } else if (reqDoc.status === 'PENDING_DIRECTOR') {
      targetStatus = 'APPROVED';
      targetKey = 'director';
    }
  }

  const signerUid = user?.uid || '';
  const stampCode = generateVerificationCode(
    `${reqDoc.id}:${targetKey}:${signerUid || cleanSigner}`
  );
  const stamp = sanitizeApprovalStamp({
    signedBy: cleanSigner || user?.displayName || user?.email || 'Yetkili',
    signerUid,
    roleLabel:
      signerRoleLabel?.trim() ||
      (targetKey === 'director'
        ? 'Onaylayan · Kurum Müdürü'
        : targetKey === 'gs'
          ? 'Grup Sorumlusu (GS)'
          : targetKey === 'partner'
            ? 'Nöbet Değişen Karşı Personel'
            : stageMeta.signerRoleLabel),
    signedAtIso: new Date().toISOString(),
    signatureDataUrl,
    verificationCode: stampCode,
    approved: true,
  });

  const existingApprovals: LeaveRequestApprovalsMap = {};
  const validApprovalKeys: Array<keyof LeaveRequestApprovalsMap> = [
    'applicant',
    'partner',
    'gs',
    'partnerGs',
    'bureau',
    'quality',
    'director',
  ];
  if (reqDoc.approvals && typeof reqDoc.approvals === 'object') {
    for (const k of validApprovalKeys) {
      const prevStamp = reqDoc.approvals[k];
      if (prevStamp && typeof prevStamp === 'object') {
        existingApprovals[k] = sanitizeApprovalStamp(prevStamp);
      }
    }
  }
  existingApprovals[targetKey] = stamp;

  let addedDays = 0;
  if (targetStatus === 'APPROVED') {
    addedDays = await addUnitRosterNoteRangeToCloud({
      unitId: reqDoc.unitId,
      startDate: reqDoc.startDate,
      endDate: reqDoc.endDate,
      type: reqDoc.type,
      personName: reqDoc.personName,
      groupIdx: reqDoc.groupIdx,
      swapWithPerson: reqDoc.swapWithPerson,
      swapTargetDate: reqDoc.swapTargetDate,
      swapShiftType: reqDoc.swapShiftType,
      desc: reqDoc.desc,
      attachmentName: reqDoc.attachmentName,
      attachmentType: reqDoc.attachmentType,
      attachmentDataUrl: reqDoc.attachmentDataUrl,
    });
  }

  const path = `units/${reqDoc.unitId}/leaveRequests/${reqDoc.id}`;
  const updatePayload: Record<string, unknown> = {
    status: targetStatus,
    approvals: existingApprovals,
    updatedAt: serverTimestamp(),
  };
  if (!reqDoc.verificationCode) {
    updatePayload.verificationCode = generateVerificationCode(reqDoc.id);
  }

  try {
    await updateDoc(doc(db, 'units', reqDoc.unitId, 'leaveRequests', reqDoc.id), updatePayload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }

  return { nextStatus: targetStatus, addedDays };
}

/**
 * Authorized Admin directly approves a worker's auxiliary note request (e.g. İcap / Ek Nöbet):
 * 1. Writes the official record(s) into `/units/{unitId}/rosterNotes` across `startDate..endDate`.
 * 2. Marks the request as `'APPROVED'` and stamps the director/admin approval.
 */
export async function approveUnitLeaveRequestInCloud(
  reqDoc: UnitLeaveRequestDoc,
  signerName?: string,
  signatureDataUrl?: string
): Promise<number> {
  const user = auth.currentUser;
  const res = await advanceUnitLeaveRequestStageInCloud({
    reqDoc,
    signerName: signerName || user?.displayName || user?.email || 'Yetkili Yönetici',
    signerRoleLabel: 'Onaylayan · Kurum Müdürü',
    signatureDataUrl,
    forceFinalApprove: true,
    isAdminPortal: true,
  });
  return res.addedDays;
}

/**
 * Authorized Admin or eligible stage signer rejects a leave/swap request by marking status `'REJECTED'`
 * so the requesting worker receives a real-time and persistent rejection notification.
 */
export async function rejectOrDeleteUnitLeaveRequestInCloud(
  unitId: string,
  reqId: string,
  rejectionReason?: string,
  existingDesc?: string,
  rejectedByName?: string
): Promise<void> {
  const user = auth.currentUser;
  const path = `units/${unitId}/leaveRequests/${reqId}`;
  const cleanReason = (rejectionReason || '').trim();
  const payload: Record<string, unknown> = {
    status: 'REJECTED',
    rejectedBy: clampString(
      rejectedByName || user?.displayName || user?.email || 'Yetkili',
      100,
      'Yetkili'
    ),
    updatedAt: serverTimestamp(),
  };

  if (cleanReason) {
    payload.rejectionReason = clampString(cleanReason, 200, '');
    const baseDesc = (existingDesc || '').trim();
    const combined = baseDesc
      ? `${baseDesc} · Red Nedeni: ${cleanReason}`
      : `Red Nedeni: ${cleanReason}`;
    payload.desc = clampString(combined, 240, '');
  }

  try {
    await updateDoc(doc(db, 'units', unitId, 'leaveRequests', reqId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

/**
 * Checks whether a signed-in user's email is in `/authorizedAdmins/{email}`.
 */
export function subscribeToMyAdminDoc(
  email: string | null | undefined,
  onResult: (adminDoc: AuthorizedAdminDoc | null) => void
): () => void {
  const cleanEmail = (email || '').trim().toLowerCase();
  if (!cleanEmail || !cleanEmail.includes('@')) {
    onResult(null);
    return () => {};
  }
  return onSnapshot(
    doc(db, 'authorizedAdmins', cleanEmail),
    (snap) => {
      if (!snap.exists()) {
        onResult(null);
        return;
      }
      onResult(snap.data() as AuthorizedAdminDoc);
    },
    () => {
      onResult(null);
    }
  );
}

/**
 * One-shot fetch of the signed-in user's `/authorizedAdmins/{email}` document.
 * Prevents race conditions during personnel login when a Test Admin signs in directly.
 */
export async function fetchMyAdminDocFromServer(
  email: string | null | undefined
): Promise<AuthorizedAdminDoc | null> {
  const cleanEmail = (email || '').trim().toLowerCase();
  if (!cleanEmail || !cleanEmail.includes('@')) return null;
  try {
    const snap = await getDoc(doc(db, 'authorizedAdmins', cleanEmail));
    if (!snap.exists()) return null;
    return snap.data() as AuthorizedAdminDoc;
  } catch {
    return null;
  }
}

/**
 * Resolves a usable Personnel view context (unit, groupIdx, workerName) for a Test Admin
 * (or Super Admin) who enters the Personnel portal without being explicitly listed on a roster.
 * Prefers a populated unit within the admin's scope so every personnel feature (including
 * tapping their own shift row to test leave/swap requests) works immediately.
 */
export function pickTestAdminPersonnelFallback(
  units: InstitutionUnitDoc[],
  myAdminDoc: AuthorizedAdminDoc | null | undefined,
  isSuperAdmin: boolean,
  fallbackDisplayName?: string | null
): {
  unit: InstitutionUnitDoc | null;
  groupIdx: number;
  workerName: string;
} {
  const scopedUnits = units.filter((u) => canAdminManageUnit(u, myAdminDoc, isSuperAdmin));
  const pool = scopedUnits.length > 0 ? scopedUnits : units;

  const extractMembers = (raw?: string): string[] =>
    (raw || '')
      .split(/[,;\n]+/)
      .map((s) => s.trim())
      .filter(Boolean);

  for (const unit of pool) {
    const groups = Array.isArray(unit.groupMembers) ? unit.groupMembers : [];
    for (let gIdx = 0; gIdx < groups.length; gIdx++) {
      const members = extractMembers(groups[gIdx]);
      if (members.length > 0) {
        return {
          unit,
          groupIdx: gIdx,
          workerName: members[0],
        };
      }
    }
  }

  const firstUnit = pool[0] || null;
  const cleanFallback =
    (fallbackDisplayName || '').trim() ||
    (myAdminDoc?.name || '').trim() ||
    'Test Personeli';
  return {
    unit: firstUnit,
    groupIdx: firstUnit?.refGroupIdx ?? 0,
    workerName: cleanFallback,
  };
}

/**
 * Subscribes to `/authorizedAdmins` (Super Admin lists all; Test Admin lists only subordinate admins they added).
 */
export function subscribeToAllAuthorizedAdmins(
  onAdmins: (admins: AuthorizedAdminDoc[]) => void,
  options?: { addedByEmail?: string }
): () => void {
  const path = 'authorizedAdmins';
  const cleanAddedBy = (options?.addedByEmail || '').trim().toLowerCase();
  const q = cleanAddedBy
    ? query(collection(db, path), where('addedByEmail', '==', cleanAddedBy))
    : query(collection(db, path));
  return onSnapshot(
    q,
    (snap) => {
      const list: AuthorizedAdminDoc[] = [];
      snap.forEach((d) => {
        list.push(d.data() as AuthorizedAdminDoc);
      });
      onAdmins(list);
    },
    () => {
      onAdmins([]);
    }
  );
}

/**
 * Super Admin (`tufanuysal4545@gmail.com`) can add/update any authorized admin role.
 * Test Admin (`TEST_ADMIN`) can ONLY add/update subordinate roles (`ADMIN`, `GROUP_SUPERVISOR`)
 * within their own scope, and can NEVER modify Super Admin, Director, Bureau Admin, Quality Coord,
 * other Test Admins, themselves, or admins created by someone else.
 */
export async function addAuthorizedAdminToCloud(
  params: {
    email: string;
    name: string;
    institutionType: 'ALL' | InstitutionType;
    unitCode?: string;
    adminRole?: AdminAuthorityRole;
    assignedGroupIdx?: number;
  },
  callerAdminDoc?: AuthorizedAdminDoc | null
): Promise<void> {
  const user = auth.currentUser;
  const callerEmail = (user?.email || '').trim().toLowerCase();
  const isSuper = Boolean(user && isUserSuperAdmin(callerEmail));
  const isTestAdmin = Boolean(user && !isSuper && callerAdminDoc?.adminRole === 'TEST_ADMIN');

  if (!user || (!isSuper && !isTestAdmin)) {
    throw new Error('Yeni kurum admini ekleme yetkisi sadece Ana Yönetici ve Test Adminine aittir.');
  }

  const cleanEmail = (params.email || '').trim().toLowerCase();
  if (!/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(cleanEmail)) {
    throw new Error('Lütfen geçerli bir Google e-posta adresi girin (örn: personel@gmail.com).');
  }

  const safeRole: AdminAuthorityRole = params.adminRole || 'ADMIN';

  let safeInstType = sanitizeInstitutionType(params.institutionType, true);
  let safeUnitCode = clampString(params.unitCode, 40, '');

  // All-institution oversight roles always store ALL scope cleanly
  if (ALL_UNITS_ADMIN_ROLES.has(safeRole)) {
    safeInstType = 'ALL';
    safeUnitCode = '';
  }

  // Kurum Sorumlusu must be bound to a specific institution category or unit code
  if (safeRole === 'UNIT_SUPERVISOR' && safeInstType === 'ALL' && !safeUnitCode) {
    throw new Error(
      'Kurum Sorumlusu için sorumlu olacağı birimi (ör. Güvenlik, Teknik) veya kurum kodunu seçmelisiniz.'
    );
  }

  if (isTestAdmin) {
    if (cleanEmail === SUPER_ADMIN_EMAIL || cleanEmail === callerEmail) {
      throw new Error('Test Admini kendi yetkisini veya Ana Yönetici kaydını değiştiremez.');
    }
    if (!TEST_ADMIN_ASSIGNABLE_ROLES.includes(safeRole)) {
      throw new Error(
        'Test Admini yalnızca kendi alt statüsünde Kurum Sorumlusu, Kurum Admini veya Grup Sorumlusu ekleyebilir (Müdür, İdari Büro, Kalite Koord. veya Test Admini tanımlayamaz).'
      );
    }
    const callerUnitCode = sanitizeUnitCode(callerAdminDoc?.unitCode || '');
    const callerInstType = sanitizeInstitutionType(callerAdminDoc?.institutionType || 'ALL', true);
    if (callerUnitCode) {
      safeUnitCode = callerUnitCode;
      safeInstType = callerInstType;
    } else if (callerInstType !== 'ALL') {
      safeInstType = callerInstType;
    }
  }

  const cleanName = clampString(params.name, 100, cleanEmail.split('@')[0]);
  const safeName = cleanName.length >= 2 ? cleanName : 'Kurum Admini';
  const safeGroupIdx =
    safeRole === 'GROUP_SUPERVISOR' &&
    typeof params.assignedGroupIdx === 'number' &&
    params.assignedGroupIdx >= -1 &&
    params.assignedGroupIdx <= 9
      ? Math.round(params.assignedGroupIdx)
      : -1;
  const addedByEmail = callerEmail || SUPER_ADMIN_EMAIL;
  const path = `authorizedAdmins/${cleanEmail}`;
  const adminRef = doc(db, 'authorizedAdmins', cleanEmail);

  let alreadyExists = false;
  let existingData: AuthorizedAdminDoc | null = null;
  try {
    const existingSnap = await getDoc(adminRef);
    alreadyExists = existingSnap.exists();
    if (alreadyExists) {
      existingData = existingSnap.data() as AuthorizedAdminDoc;
    }
  } catch (err) {
    if (isTestAdmin) {
      // Firestore denies reading an existing higher-tier or other-owner admin doc
      throw new Error(
        'Bu e-posta adresi üst düzey bir yöneticiye (Müdür, İdari Büro, Kalite Koord., Ana Yönetici) veya başka bir yetkiliye ait olduğu için değiştirilemez.'
      );
    }
    void err;
    alreadyExists = false;
  }

  if (alreadyExists) {
    if (isTestAdmin) {
      const existingRole = existingData?.adminRole;
      const ownedByCaller =
        (existingData?.addedByEmail || '').trim().toLowerCase() === callerEmail;
      if (!ownedByCaller || !existingRole || !TEST_ADMIN_ASSIGNABLE_ROLES.includes(existingRole)) {
        throw new Error(
          'Test Admini üst düzey yöneticileri (Müdür, İdari Büro, Ana Yönetici vb.) veya başkasının eklediği adminleri değiştiremez.'
        );
      }
    }
    try {
      await updateDoc(adminRef, {
        name: safeName,
        institutionType: safeInstType,
        unitCode: safeUnitCode,
        adminRole: safeRole,
        assignedGroupIdx: safeGroupIdx,
        addedByEmail,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
    return;
  }

  const createPayload = {
    email: cleanEmail,
    name: safeName,
    institutionType: safeInstType,
    unitCode: safeUnitCode,
    adminRole: safeRole,
    assignedGroupIdx: safeGroupIdx,
    addedByEmail,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(adminRef, createPayload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function removeAuthorizedAdminFromCloud(
  email: string,
  callerAdminDoc?: AuthorizedAdminDoc | null
): Promise<void> {
  const user = auth.currentUser;
  const callerEmail = (user?.email || '').trim().toLowerCase();
  const isSuper = Boolean(user && isUserSuperAdmin(callerEmail));
  const isTestAdmin = Boolean(user && !isSuper && callerAdminDoc?.adminRole === 'TEST_ADMIN');

  if (!user || (!isSuper && !isTestAdmin)) {
    throw new Error('Admin yetkisi kaldırma işlemi sadece Ana Yönetici ve yetkili Test Admini tarafından yapılabilir.');
  }
  const cleanEmail = (email || '').trim().toLowerCase();
  if (isTestAdmin) {
    if (cleanEmail === SUPER_ADMIN_EMAIL || cleanEmail === callerEmail) {
      throw new Error('Test Admini kendi yetkisini veya Ana Yönetici kaydını silemez.');
    }
  }
  const path = `authorizedAdmins/${cleanEmail}`;
  try {
    await deleteDoc(doc(db, 'authorizedAdmins', cleanEmail));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

/**
 * Generates an ASCII-safe deterministic document key for a personnel name (matches `^[a-z0-9_\-]+$`, 2..80 chars).
 */
export function buildPersonLockKey(personName: string): string {
  const trMap: Record<string, string> = {
    ç: 'c',
    Ç: 'c',
    ğ: 'g',
    Ğ: 'g',
    ı: 'i',
    İ: 'i',
    I: 'i',
    ö: 'o',
    Ö: 'o',
    ş: 's',
    Ş: 's',
    ü: 'u',
    Ü: 'u',
  };
  const replaced = (personName || '')
    .trim()
    .split('')
    .map((ch) => trMap[ch] || ch)
    .join('')
    .toLowerCase();
  const slug = replaced
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 80);
  return slug;
}

/**
 * Finds the active UnitProfileLockDoc matching a given personnel name.
 */
export function findProfileLockForPerson(
  personName: string,
  locks: UnitProfileLockDoc[]
): UnitProfileLockDoc | null {
  const clean = (personName || '').trim();
  if (!clean || !locks || locks.length === 0) return null;
  const targetKey = buildPersonLockKey(clean);
  for (const lk of locks) {
    if (lk.personKey === targetKey || isSamePersonNameTR(lk.personName, clean)) {
      return lk;
    }
  }
  return null;
}

/**
 * Returns the lock document if `personName` is locked by a DIFFERENT Google account (blocking impersonation).
 */
export function isPersonLockedByAnotherUser(
  personName: string,
  locks: UnitProfileLockDoc[],
  currentUid?: string | null
): UnitProfileLockDoc | null {
  const lk = findProfileLockForPerson(personName, locks);
  if (!lk) return null;
  if (currentUid && lk.ownerUid === currentUid) return null;
  return lk;
}

/**
 * Claims and locks a personnel profile name in `/units/{unitId}/profileLocks/{personKey}` to the signed-in Google account.
 * Prevents any other user from opening a profile under this name or seeing personal leave/roster data.
 */
export async function claimUnitProfileLockInCloud(params: {
  unitId: string;
  personName: string;
  groupIdx: number;
  existingLocks?: UnitProfileLockDoc[];
  isAdmin?: boolean;
}): Promise<UnitProfileLockDoc> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error(
      'Profilinizi kimlik korumasına almak için önce Google hesabınızla giriş yapmalısınız.'
    );
  }
  const cleanName = clampString(params.personName, 100, '');
  if (cleanName.length < 2) {
    throw new Error('Lütfen en az 2 karakterlik geçerli bir personel adı girin.');
  }
  const personKey = buildPersonLockKey(cleanName);
  if (personKey.length < 2) {
    throw new Error('Personel adı kilitleme için geçerli harf veya rakam içermelidir.');
  }

  const locksList = params.existingLocks || [];
  const existingForName = findProfileLockForPerson(cleanName, locksList);
  if (existingForName && existingForName.ownerUid !== user.uid) {
    throw new Error(
      `"${existingForName.personName}" profili başka bir doğrulanmış Google hesabına kilitlidir. Başkasının adına profil açamaz veya izin verilerini göremezsiniz.`
    );
  }

  // Anti-squatting: a standard user can only hold 1 verified personnel profile lock per unit
  if (!params.isAdmin) {
    const otherOwnedLock = locksList.find(
      (lk) => lk.ownerUid === user.uid && lk.personKey !== personKey
    );
    if (otherOwnedLock) {
      throw new Error(
        `Google hesabınız bu kurumda zaten "${otherOwnedLock.personName}" profiline kilitlidir. Başka bir personel adını kilitlemek için önce mevcut profil kilidinizi kaldırın.`
      );
    }
  }

  const path = `units/${params.unitId}/profileLocks/${personKey}`;
  const lockRef = doc(db, 'units', params.unitId, 'profileLocks', personKey);

  // Double-check live server doc to prevent race conditions
  try {
    const existingSnap = await getDoc(lockRef);
    if (existingSnap.exists()) {
      const existingData = existingSnap.data() as UnitProfileLockDoc;
      if (existingData.ownerUid !== user.uid) {
        throw new Error(
          `"${existingData.personName}" profili başka bir doğrulanmış Google hesabına kilitlidir.`
        );
      }
      // Already owned by this user — update group/name if changed
      await updateDoc(lockRef, {
        personName: cleanName,
        groupIdx: Math.max(0, Math.min(9, Math.round(params.groupIdx))),
        ownerDisplayLabel: 'Doğrulanmış Google Hesabı',
        updatedAt: serverTimestamp(),
      });
      return {
        ...existingData,
        id: personKey,
        personName: cleanName,
        groupIdx: Math.max(0, Math.min(9, Math.round(params.groupIdx))),
      };
    }

    const payload = {
      unitId: params.unitId,
      personKey,
      personName: cleanName,
      groupIdx: Math.max(0, Math.min(9, Math.round(params.groupIdx))),
      ownerUid: user.uid,
      ownerDisplayLabel: 'Doğrulanmış Google Hesabı',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    await setDoc(lockRef, payload);
    return {
      id: personKey,
      unitId: params.unitId,
      personKey,
      personName: cleanName,
      groupIdx: payload.groupIdx,
      ownerUid: user.uid,
      ownerDisplayLabel: payload.ownerDisplayLabel,
    };
  } catch (error) {
    if (error instanceof Error && error.message.includes('kilitlidir')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.CREATE, path);
    throw error;
  }
}

/**
 * Releases a personnel profile lock (only callable by the verified lock owner or an Authorized Unit Admin).
 */
export async function releaseUnitProfileLockInCloud(params: {
  unitId: string;
  personKey: string;
}): Promise<void> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Profil kilidini kaldırmak için Google hesabınızla giriş yapmalısınız.');
  }
  const path = `units/${params.unitId}/profileLocks/${params.personKey}`;
  try {
    await deleteDoc(doc(db, 'units', params.unitId, 'profileLocks', params.personKey));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
    throw error;
  }
}

/**
 * Applies a cloud InstitutionUnitDoc onto the local AppSettings and RefRecord[]
 * while preserving the worker's own selected personal group (myGroupIdx) if already set.
 */
export function applyUnitDocToLocalState(
  unit: InstitutionUnitDoc,
  currentSettings: AppSettings,
  currentRefs: RefRecord[],
  preferredMyGroupIdx?: number,
  preferredWorkerName?: string
): { nextSettings: AppSettings; nextRefs: RefRecord[] } {
  const effectiveCycleMode = normalizeGroupCycleMode(
    unit.groupCycleMode,
    unit.institutionType,
    unit.numGroups
  );

  const nextSettings: AppSettings = {
    ...currentSettings,
    numGroups: unit.numGroups,
    is24HourSystem: unit.is24HourSystem,
    dayStart: unit.dayStart,
    dayEnd: unit.dayEnd,
    nightStart: unit.nightStart,
    nightEnd: unit.nightEnd,
    shift24Start: unit.shift24Start,
    restHours: unit.restHours,
    dayRestHours: unit.dayRestHours,
    nightRestHours: unit.nightRestHours,
    shiftTransition: unit.shiftTransition,
    groupCycleMode: effectiveCycleMode,
    groupNames: unit.groupNames,
    groupMembers: unit.groupMembers,
    weatherCity: unit.city || currentSettings.weatherCity,
    activeUnitId: unit.id,
    activeUnitName: unit.name,
    activeUnitCode: unit.unitCode,
    activeUnitType: unit.institutionType,
    activeUnitAnnouncement: unit.announcement,
    activeWorkerName:
      preferredWorkerName !== undefined ? preferredWorkerName : currentSettings.activeWorkerName,
  };

  // Calculate the worker's own reference record aligned with the unit's official reference anchor!
  // In the unit doc, `unit.refGroupIdx` works `unit.refType` on `unit.refDate`.
  const resolvedWorkerName =
    preferredWorkerName !== undefined ? preferredWorkerName : currentSettings.activeWorkerName;

  let matchedWorkerGroupIdx: number | undefined;
  if (resolvedWorkerName && resolvedWorkerName.trim()) {
    for (let g = 0; g < unit.numGroups; g++) {
      const members = resolveSlotPersonnelList(unit.groupNames[g], unit.groupMembers[g]);
      if (members.some((m) => isSamePersonNameTR(m, resolvedWorkerName))) {
        matchedWorkerGroupIdx = g;
        break;
      }
    }
  }

  const myGroup =
    typeof matchedWorkerGroupIdx === 'number'
      ? matchedWorkerGroupIdx
      : typeof preferredMyGroupIdx === 'number' &&
        preferredMyGroupIdx >= 0 &&
        preferredMyGroupIdx < unit.numGroups
      ? preferredMyGroupIdx
      : currentRefs[0] && currentRefs[0].myGroupIdx < unit.numGroups
      ? currentRefs[0].myGroupIdx
      : unit.refGroupIdx;

  // Offset refDate so that `unit.refGroupIdx` always has `unit.refType` on `unit.refDate`
  // even when the worker selects a different `myGroupIdx` as their personal group!
  let adjustedRefDate = unit.refDate;
  let adjustedRefType: 'GUNDUZ' | 'AKSAM' = unit.refType;

  if (effectiveCycleMode === 'SECURITY_NWH') {
    const secOrder = getSecurityCycleOrder(unit.numGroups);
    const unitAnchorPos = Math.max(0, secOrder.indexOf(unit.refGroupIdx));
    const myPos = Math.max(0, secOrder.indexOf(myGroup));
    const slotOffset = (((myPos - unitAnchorPos) % unit.numGroups) + unit.numGroups) % unit.numGroups;
    const shifted = advanceSecuritySlot(unit.refDate, unit.refType, slotOffset, unit.numGroups);
    adjustedRefDate = shifted.date;
    adjustedRefType = shifted.type;
  } else if (effectiveCycleMode === 'TECHNICAL_5_2') {
    const shiftCount = getTechnicalShiftGroupCount(unit.numGroups);
    const techOrder = getTechnicalCycleOrder(shiftCount, unit.groupMembers, unit.groupNames);
    const safeUnitRefIdx =
      unit.refGroupIdx >= 0 && unit.refGroupIdx < shiftCount ? unit.refGroupIdx : 0;
    const rawAnchorPos = Math.max(0, techOrder.indexOf(safeUnitRefIdx));
    const unitDayPos =
      unit.refType === 'AKSAM'
        ? (((rawAnchorPos + 2) % shiftCount) + shiftCount) % shiftCount
        : rawAnchorPos;
    // For rotating shift staff (0..shiftCount-1), anchor to their own GUNDUZ date;
    // for weekday-only staff (shiftCount..numGroups-1), anchor to Group 0's GUNDUZ date
    // while keeping myGroupIdx = myGroup so personal calendar & 5-person rotation stay 100% aligned.
    const targetAnchorGroup = myGroup < shiftCount ? myGroup : 0;
    const targetPos = Math.max(0, techOrder.indexOf(targetAnchorGroup));
    const dayOffset = (((targetPos - unitDayPos) % shiftCount) + shiftCount) % shiftCount;

    const [y, m, d] = unit.refDate.split('-').map((v) => parseInt(v, 10));
    const dt = new Date(y, m - 1, d);
    dt.setDate(dt.getDate() + dayOffset);
    adjustedRefDate = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(
      dt.getDate()
    ).padStart(2, '0')}`;
    adjustedRefType = 'GUNDUZ';
  } else {
    const useClassic112Order =
      unit.numGroups === 5 && (effectiveCycleMode ?? '112_CLASSIC') === '112_CLASSIC';
    const cycleOrder = useClassic112Order
      ? [0, 4, 2, 3, 1]
      : Array.from({ length: unit.numGroups }, (_, i) => i);

    const unitAnchorPos = Math.max(0, cycleOrder.indexOf(unit.refGroupIdx));
    const myPos = Math.max(0, cycleOrder.indexOf(myGroup));
    const dayOffset = (((myPos - unitAnchorPos) % unit.numGroups) + unit.numGroups) % unit.numGroups;

    const [y, m, d] = unit.refDate.split('-').map((v) => parseInt(v, 10));
    const dt = new Date(y, m - 1, d);
    dt.setDate(dt.getDate() + dayOffset);
    adjustedRefDate = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(
      dt.getDate()
    ).padStart(2, '0')}`;
  }

  const nextRefs: RefRecord[] = [
    {
      validFrom: '2020-01-01',
      myGroupIdx: myGroup,
      refDate: adjustedRefDate,
      refType: adjustedRefType,
    },
  ];

  return { nextSettings, nextRefs };
}

export interface UnitMemberMatch {
  groupIdx: number;
  memberName: string;
  matchedBy: 'name' | 'google';
}

export interface PersonnelUnitMatch {
  unit: InstitutionUnitDoc;
  groupIdx: number;
  memberName: string;
  matchedByMember: boolean;
}

export function findMemberInUnit(
  unit: InstitutionUnitDoc | null | undefined,
  candidateNames: Array<string | null | undefined>,
  currentUser?: { displayName?: string | null; email?: string | null } | null
): UnitMemberMatch | null {
  if (!unit) return null;
  const cleanNames = candidateNames
    .map((n) => (n || '').trim())
    .filter((n) => Boolean(n) && n !== 'Ana Profilim');

  // 1. Exact Turkish-aware name match against explicit personnel candidate names (including 1-person-per-shift direct groupNames)
  if (cleanNames.length > 0) {
    for (let g = 0; g < unit.numGroups; g++) {
      const members = resolveSlotPersonnelList(unit.groupNames[g], unit.groupMembers[g]);
      for (const m of members) {
        if (cleanNames.some((cand) => isSamePersonNameTR(m, cand))) {
          return { groupIdx: g, memberName: m, matchedBy: 'name' };
        }
      }
    }
  }

  // 2. Verified Google account identity match against unit's member list
  if (currentUser) {
    for (let g = 0; g < unit.numGroups; g++) {
      const members = resolveSlotPersonnelList(unit.groupNames[g], unit.groupMembers[g]);
      for (const m of members) {
        if (verifyGoogleAccountMatchesPerson(m, currentUser).matched) {
          return { groupIdx: g, memberName: m, matchedBy: 'google' };
        }
      }
    }
  }

  return null;
}

/**
 * Resolves the institution unit that a personnel truly belongs to.
 * Prioritizes the personnel's saved unit if they are listed in it, otherwise searches all units
 * by personnel name / Google identity so an admin's browsed institution can never stay stuck
 * on the personnel side.
 */
export function findPersonnelUnitMatch(
  units: InstitutionUnitDoc[],
  preferredPersonnelUnitId: string | null | undefined,
  candidateNames: Array<string | null | undefined>,
  currentUser?: { displayName?: string | null; email?: string | null } | null
): PersonnelUnitMatch | null {
  if (!units || units.length === 0) return null;

  const cleanPreferredId = (preferredPersonnelUnitId || '').trim();
  const preferredUnit = cleanPreferredId
    ? units.find((u) => u.id === cleanPreferredId) || null
    : null;

  // 1. If preferred personnel unit contains this person, it is an authoritative match
  if (preferredUnit) {
    const m = findMemberInUnit(preferredUnit, candidateNames, currentUser);
    if (m) {
      return {
        unit: preferredUnit,
        groupIdx: m.groupIdx,
        memberName: m.memberName,
        matchedByMember: true,
      };
    }
  }

  // 2. Search all units for an exact personnel name match first
  const cleanNames = candidateNames
    .map((n) => (n || '').trim())
    .filter((n) => Boolean(n) && n !== 'Ana Profilim');
  if (cleanNames.length > 0) {
    for (const u of units) {
      const m = findMemberInUnit(u, cleanNames, null);
      if (m) {
        return {
          unit: u,
          groupIdx: m.groupIdx,
          memberName: m.memberName,
          matchedByMember: true,
        };
      }
    }
  }

  // 3. Search all units for a verified Google account identity match
  if (currentUser) {
    for (const u of units) {
      const m = findMemberInUnit(u, [], currentUser);
      if (m) {
        return {
          unit: u,
          groupIdx: m.groupIdx,
          memberName: m.memberName,
          matchedByMember: true,
        };
      }
    }
  }

  // 4. Fallback to saved preferred personnel unit if it still exists
  if (preferredUnit) {
    return {
      unit: preferredUnit,
      groupIdx: preferredUnit.refGroupIdx,
      memberName: cleanNames[0] || '',
      matchedByMember: false,
    };
  }

  return null;
}

// ============================================================================
// DEVELOPER FEEDBACK (/developerFeedback/{feedbackId}) — Hidden-Recipient Cloud Inbox
// ============================================================================
export interface SubmitDeveloperFeedbackInput {
  category: DeveloperFeedbackCategory;
  subject: string;
  message: string;
  senderName?: string;
  contactNote?: string;
  appRole: AppRoleMode;
  unitName?: string;
  appVersion: string;
}

export async function submitDeveloperFeedbackToCloud(
  input: SubmitDeveloperFeedbackInput
): Promise<string | null> {
  const user = auth.currentUser;
  if (!user) {
    return null;
  }

  const cleanSubject = input.subject.trim().slice(0, 120);
  const cleanMessage = input.message.trim().slice(0, 2000);
  if (cleanSubject.length < 3 || cleanMessage.length < 10) {
    throw new Error('Konu en az 3, açıklama en az 10 karakter olmalıdır.');
  }

  const allowedCategories: DeveloperFeedbackCategory[] = ['feature', 'suggestion', 'bug', 'other'];
  const cleanCategory: DeveloperFeedbackCategory = allowedCategories.includes(input.category)
    ? input.category
    : 'other';

  const feedbackId = `fb_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const path = `developerFeedback/${feedbackId}`;
  const docRef = doc(db, 'developerFeedback', feedbackId);

  const payload = {
    category: cleanCategory,
    subject: cleanSubject,
    message: cleanMessage,
    senderName: (input.senderName || user.displayName || '').trim().slice(0, 80),
    contactNote: (input.contactNote || '').trim().slice(0, 100),
    appRole: input.appRole === 'admin' ? 'admin' : 'personnel',
    unitName: (input.unitName || '').trim().slice(0, 100),
    appVersion: (input.appVersion || 'v3.1').trim().slice(0, 32) || 'v3.1',
    status: 'NEW' as DeveloperFeedbackStatus,
    authorUid: user.uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(docRef, payload);
    return feedbackId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export function subscribeToDeveloperFeedbacks(
  onUpdate: (items: DeveloperFeedbackDoc[]) => void,
  onError?: (err: unknown) => void
): () => void {
  const colRef = collection(db, 'developerFeedback');
  return onSnapshot(
    colRef,
    (snap) => {
      const list: DeveloperFeedbackDoc[] = snap.docs
        .map((d) => {
          const data = d.data() || {};
          return {
            id: d.id,
            category: (data.category as DeveloperFeedbackCategory) || 'other',
            subject: String(data.subject || ''),
            message: String(data.message || ''),
            senderName: String(data.senderName || ''),
            contactNote: String(data.contactNote || ''),
            appRole: (data.appRole === 'admin' ? 'admin' : 'personnel') as AppRoleMode,
            unitName: String(data.unitName || ''),
            appVersion: String(data.appVersion || ''),
            status: (data.status as DeveloperFeedbackStatus) || 'NEW',
            authorUid: String(data.authorUid || ''),
            createdAt: data.createdAt,
            updatedAt: data.updatedAt,
          };
        })
        .sort((a, b) => {
          const getMs = (ts: unknown): number => {
            if (!ts) return 0;
            if (typeof ts === 'object' && ts !== null && 'toMillis' in ts) {
              return (ts as { toMillis: () => number }).toMillis();
            }
            return 0;
          };
          return getMs(b.createdAt) - getMs(a.createdAt);
        });
      onUpdate(list);
    },
    (err) => {
      if (onError) onError(err);
    }
  );
}

export async function updateDeveloperFeedbackStatusInCloud(
  feedbackId: string,
  status: DeveloperFeedbackStatus
): Promise<void> {
  const cleanId = feedbackId.trim();
  if (!cleanId) return;
  const path = `developerFeedback/${cleanId}`;
  try {
    await updateDoc(doc(db, 'developerFeedback', cleanId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteDeveloperFeedbackFromCloud(feedbackId: string): Promise<void> {
  const cleanId = feedbackId.trim();
  if (!cleanId) return;
  const path = `developerFeedback/${cleanId}`;
  try {
    await deleteDoc(doc(db, 'developerFeedback', cleanId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}


