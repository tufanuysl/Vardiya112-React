import {
  collection,
  deleteDoc,
  doc,
  Firestore,
  getDoc,
  getDocs,
  getDocsFromServer,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import {
  AdminAuthorityRole,
  AdminHierarchyTier,
  AdminPermissionKey,
  AdminScopedAssignment,
  AppRoleMode,
  AppSettings,
  AppThemeId,
  AuthorizedAdminDoc,
  DeveloperFeedbackCategory,
  DeveloperFeedbackDoc,
  DeveloperFeedbackStatus,
  EffectiveAdminPermissionResolution,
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
  ALL_VALID_PERMISSION_KEYS,
  canDelegateAssignment,
  getConservativeLegacyPermissionsForRole,
  hasAdminPermission,
  isKnownPermissionKey,
  isScopeWithinParentScope,
  isValidGroupIndex,
  isVerifiedSuperAdminUser,
  MAX_ADMIN_ASSIGNMENTS,
  normalizeAuthorizedAdminDoc,
  normalizeCityKeyTR,
  normalizeUnitCodeKey,
  PermissibleAuthUser,
  resolveEffectivePermissions,
  ROOT_SUPER_ADMIN_EMAIL,
  sanitizePermissionKeys,
} from '../utils/adminPermissions';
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

export const SUPER_ADMIN_EMAIL = ROOT_SUPER_ADMIN_EMAIL;

export function isUserSuperAdmin(email?: string | null): boolean {
  return (email || '').trim().toLowerCase() === SUPER_ADMIN_EMAIL;
}

// ============================================================================
// CENTRAL PERMISSION ENGINE RUNTIME & TEST CONTEXT
// ============================================================================
let cachedLoadedUnits: InstitutionUnitDoc[] = [];
let activeAdminAssignmentIdCache: string | null = null;
let runtimeTestDbOverride: Firestore | null = null;
let runtimeTestUserOverride: (PermissibleAuthUser & { displayName?: string | null }) | null | undefined = undefined;

export function setCachedLoadedUnitsForPermissions(units: ReadonlyArray<InstitutionUnitDoc>): void {
  cachedLoadedUnits = Array.isArray(units) ? [...units] : [];
}

export function getCachedLoadedUnitsForPermissions(): ReadonlyArray<InstitutionUnitDoc> {
  return cachedLoadedUnits;
}

function upsertCachedUnit(unit: InstitutionUnitDoc | null | undefined): void {
  if (!unit || !unit.id) return;
  const idx = cachedLoadedUnits.findIndex((u) => u.id === unit.id);
  if (idx >= 0) {
    cachedLoadedUnits[idx] = unit;
  } else {
    cachedLoadedUnits.push(unit);
  }
}

export function setActiveAdminAssignmentId(assignmentId: string | null | undefined): void {
  const trimmed = (assignmentId || '').trim();
  activeAdminAssignmentIdCache = trimmed || null;
}

export function getActiveAdminAssignmentId(): string | null {
  return activeAdminAssignmentIdCache;
}

export function setServiceRuntimeTestContext(ctx: {
  db?: Firestore | null;
  user?: (PermissibleAuthUser & { displayName?: string | null }) | null | undefined;
  currentUser?: (PermissibleAuthUser & { displayName?: string | null }) | null | undefined;
  knownUnits?: ReadonlyArray<InstitutionUnitDoc>;
  activeAssignmentId?: string | null;
} | null): void {
  if (!ctx) {
    runtimeTestDbOverride = null;
    runtimeTestUserOverride = undefined;
    activeAdminAssignmentIdCache = null;
    return;
  }
  if ('db' in ctx) {
    runtimeTestDbOverride = ctx.db ?? null;
  }
  if ('user' in ctx) {
    runtimeTestUserOverride = ctx.user;
  } else if ('currentUser' in ctx) {
    runtimeTestUserOverride = ctx.currentUser;
  }
  if (ctx.knownUnits) {
    setCachedLoadedUnitsForPermissions(ctx.knownUnits);
  }
  if ('activeAssignmentId' in ctx) {
    setActiveAdminAssignmentId(ctx.activeAssignmentId);
  }
}

function getActiveDb(overrideDb?: Firestore | null): Firestore {
  return overrideDb || runtimeTestDbOverride || db;
}

function getActiveCloudAuthUser(
  overrideUser?: (PermissibleAuthUser & { displayName?: string | null }) | null
): (PermissibleAuthUser & { displayName?: string | null }) | null {
  if (overrideUser !== undefined) return overrideUser;
  if (runtimeTestUserOverride !== undefined) return runtimeTestUserOverride;
  const current = auth.currentUser;
  if (!current) return null;
  return {
    uid: current.uid,
    email: current.email,
    emailVerified: current.emailVerified,
    displayName: current.displayName,
  };
}

/**
 * Resolves the effective PermissibleAuthUser for synchronous permission helper calls.
 * - If `explicitUser` is passed in options (including `null`), uses `explicitUser` strictly.
 * - If runtime test user override or live `auth.currentUser` is present and matches `myAdminDoc.email` (or super admin), uses its real UID and `emailVerified` status.
 * - If evaluating an `AuthorizedAdminDoc` directly without `explicitUser`, synthesizes a verified user matching `myAdminDoc.email` and `myAdminDoc.uid`.
 */
function resolveHelperAuthUser(
  isSuperAdmin: boolean,
  myAdminDoc?: AuthorizedAdminDoc | null,
  explicitUser?: PermissibleAuthUser | null
): PermissibleAuthUser | null {
  if (explicitUser !== undefined) {
    return explicitUser;
  }
  const activeUser =
    runtimeTestUserOverride !== undefined ? runtimeTestUserOverride : auth.currentUser;
  const liveEmail = (activeUser?.email || '').trim().toLowerCase();
  const docEmail = (myAdminDoc?.email || '').trim().toLowerCase();

  if (isSuperAdmin) {
    if (activeUser && liveEmail === SUPER_ADMIN_EMAIL) {
      return {
        uid: activeUser.uid,
        email: activeUser.email,
        emailVerified: activeUser.emailVerified,
      };
    }
    return {
      uid: activeUser?.uid || 'super-admin-uid',
      email: SUPER_ADMIN_EMAIL,
      emailVerified: activeUser ? activeUser.emailVerified : true,
    };
  }

  if (activeUser && docEmail && liveEmail === docEmail) {
    return {
      uid: activeUser.uid,
      email: activeUser.email,
      emailVerified: activeUser.emailVerified,
    };
  }

  if (docEmail && docEmail.includes('@')) {
    return {
      uid: myAdminDoc?.uid || `admin:${docEmail}`,
      email: docEmail,
      emailVerified: true,
    };
  }

  if (activeUser) {
    return {
      uid: activeUser.uid,
      email: activeUser.email,
      emailVerified: activeUser.emailVerified,
    };
  }

  return null;
}

export interface AdminPermissionHelperOptions {
  user?: PermissibleAuthUser | null;
  activeAssignmentId?: string | null;
  knownUnits?: ReadonlyArray<InstitutionUnitDoc>;
  requiredPermission?: AdminPermissionKey | ReadonlyArray<AdminPermissionKey>;
  targetGroupIdx?: number | null;
  city?: string | null;
}

/**
 * Evaluates whether the caller can enter the Admin Portal (`admin.panel.access`).
 * Connects directly to the central permission engine (`resolveEffectivePermissions`).
 * - Super Admin: allowed.
 * - Ambiguous legacy records (`needsReview === true`, missing city & unitCode): DENIED.
 * - Group Supervisor / GROUP_ADMIN without `admin.panel.access`: DENIED.
 * - Multi-assignment admins: allowed if the active assignment (or any valid assignment when no activeAssignmentId is locked) holds `admin.panel.access`.
 */
export function canAccessAdminPortal(
  isSuperAdmin: boolean,
  myAdminDoc?: AuthorizedAdminDoc | null,
  options?: AdminPermissionHelperOptions
): boolean {
  const user = resolveHelperAuthUser(isSuperAdmin, myAdminDoc, options?.user);
  const knownUnits = options?.knownUnits ?? cachedLoadedUnits;
  const requestedAssignId = options?.activeAssignmentId ?? activeAdminAssignmentIdCache;

  const primaryRes = resolveEffectivePermissions({
    user,
    adminDoc: myAdminDoc,
    activeAssignmentId: requestedAssignId,
    knownUnits,
  });

  if (primaryRes.isSuperAdmin) return true;
  if (primaryRes.canAccessAdminPanel && primaryRes.effectivePermissions.includes('admin.panel.access')) {
    return true;
  }

  // If no explicit activeAssignmentId was forced, check if ANY valid assignment on a multi-assignment doc grants admin.panel.access
  if (!options?.activeAssignmentId && myAdminDoc) {
    const normalized = normalizeAuthorizedAdminDoc(myAdminDoc, knownUnits);
    if (!normalized.needsReview && normalized.assignments.length > 1) {
      for (const assign of normalized.assignments) {
        const res = resolveEffectivePermissions({
          user,
          adminDoc: myAdminDoc,
          activeAssignmentId: assign.id,
          knownUnits,
        });
        if (res.canAccessAdminPanel && res.effectivePermissions.includes('admin.panel.access')) {
          return true;
        }
      }
    }
  }

  // Legacy single-unit fallback ONLY when knownUnits has not loaded yet, doc has a specific unitCode (>=2 chars) or city, and is not GROUP_SUPERVISOR
  if (
    knownUnits.length === 0 &&
    myAdminDoc &&
    !Array.isArray(myAdminDoc.assignments) &&
    !myAdminDoc.city &&
    (myAdminDoc.unitCode || '').trim().length >= 2 &&
    user &&
    user.emailVerified !== false &&
    (user.email || '').trim().toLowerCase() === (myAdminDoc.email || '').trim().toLowerCase()
  ) {
    const virtualUnit = {
      id: `virtual_${myAdminDoc.unitCode}`,
      name: myAdminDoc.unitCode || 'Kurum',
      city: 'Kütahya',
      unitCode: (myAdminDoc.unitCode || '').trim(),
      institutionType: (myAdminDoc.institutionType && myAdminDoc.institutionType !== 'ALL'
        ? myAdminDoc.institutionType
        : 'CAGRI_ALICI') as InstitutionType,
      numGroups: 5,
    } as InstitutionUnitDoc;
    const virtualRes = resolveEffectivePermissions({
      user,
      adminDoc: myAdminDoc,
      knownUnits: [virtualUnit],
    });
    return virtualRes.canAccessAdminPanel && virtualRes.effectivePermissions.includes('admin.panel.access');
  }

  return false;
}

export function isGroupSupervisorOnlyAdmin(
  isSuperAdmin: boolean,
  myAdminDoc?: AuthorizedAdminDoc | null,
  options?: AdminPermissionHelperOptions
): boolean {
  if (isSuperAdmin || !myAdminDoc) return false;
  const user = resolveHelperAuthUser(false, myAdminDoc, options?.user);
  const knownUnits = options?.knownUnits ?? cachedLoadedUnits;
  const res = resolveEffectivePermissions({
    user,
    adminDoc: myAdminDoc,
    activeAssignmentId: options?.activeAssignmentId ?? activeAdminAssignmentIdCache,
    knownUnits,
  });
  if (res.hierarchyTier === 'GROUP_ADMIN' && !canAccessAdminPortal(false, myAdminDoc, options)) {
    return true;
  }
  return myAdminDoc.adminRole === 'GROUP_SUPERVISOR' && !canAccessAdminPortal(false, myAdminDoc, options);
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

/**
 * Checks whether the administrator has nationwide all-units access (`SUPER_ADMIN`),
 * or province-wide all-units access within a specified `options.city` (`PROVINCE_ADMIN`).
 * Legacy ambiguous records without city/unitCode NEVER receive all-units access.
 */
export function hasAllUnitsAdminAccess(
  isSuperAdmin: boolean,
  myAdminDoc?: AuthorizedAdminDoc | null,
  options?: AdminPermissionHelperOptions
): boolean {
  const user = resolveHelperAuthUser(isSuperAdmin, myAdminDoc, options?.user);
  const knownUnits = options?.knownUnits ?? cachedLoadedUnits;
  const res = resolveEffectivePermissions({
    user,
    adminDoc: myAdminDoc,
    activeAssignmentId: options?.activeAssignmentId ?? activeAdminAssignmentIdCache,
    knownUnits,
  });

  if (res.isSuperAdmin && res.hierarchyTier === 'SUPER_ADMIN') {
    return true;
  }

  if (options?.city) {
    const targetCityKey = normalizeCityKeyTR(options.city);
    if (!targetCityKey || targetCityKey === 'ALL') return false;
    const normalized = normalizeAuthorizedAdminDoc(myAdminDoc, knownUnits);
    if (normalized.needsReview) return false;
    return normalized.assignments.some(
      (a) =>
        a.tier === 'PROVINCE_ADMIN' &&
        normalizeCityKeyTR(a.city) === targetCityKey &&
        a.permissions.includes('admin.panel.access')
    );
  }

  return false;
}

/**
 * Checks whether the administrator is authorized to create/manage subordinate admins (`admin.create`)
 * within their hierarchical scope (`SUPER_ADMIN`, `PROVINCE_ADMIN`, or `INSTITUTION_ADMIN`).
 * `GROUP_ADMIN` and `PERSONNEL` can NEVER manage subordinate admins.
 */
export function canManageSubordinateAdmins(
  isSuperAdmin: boolean,
  myAdminDoc?: AuthorizedAdminDoc | null,
  options?: AdminPermissionHelperOptions & { unit?: InstitutionUnitDoc | null }
): boolean {
  const user = resolveHelperAuthUser(isSuperAdmin, myAdminDoc, options?.user);
  const knownUnits = options?.knownUnits ?? cachedLoadedUnits;
  const requestedAssignId = options?.activeAssignmentId ?? activeAdminAssignmentIdCache;

  const primaryRes = resolveEffectivePermissions({
    user,
    adminDoc: myAdminDoc,
    unit: options?.unit,
    activeAssignmentId: requestedAssignId,
    knownUnits,
  });

  if (primaryRes.isSuperAdmin) return true;
  if (
    !primaryRes.needsReview &&
    (primaryRes.hierarchyTier === 'PROVINCE_ADMIN' || primaryRes.hierarchyTier === 'INSTITUTION_ADMIN') &&
    primaryRes.effectivePermissions.includes('admin.create')
  ) {
    return true;
  }

  if (!options?.activeAssignmentId && myAdminDoc) {
    const normalized = normalizeAuthorizedAdminDoc(myAdminDoc, knownUnits);
    if (!normalized.needsReview && normalized.assignments.length > 1) {
      for (const assign of normalized.assignments) {
        if (assign.tier !== 'PROVINCE_ADMIN' && assign.tier !== 'INSTITUTION_ADMIN') continue;
        const res = resolveEffectivePermissions({
          user,
          adminDoc: myAdminDoc,
          unit: options?.unit,
          activeAssignmentId: assign.id,
          knownUnits,
        });
        if (!res.needsReview && res.effectivePermissions.includes('admin.create')) {
          return true;
        }
      }
    }
  }

  // Fallback for legacy single-unit TEST_ADMIN / DIRECTOR with valid unitCode when knownUnits has not yet populated
  if (
    knownUnits.length === 0 &&
    !options?.unit &&
    myAdminDoc &&
    !Array.isArray(myAdminDoc.assignments) &&
    !myAdminDoc.city &&
    (myAdminDoc.unitCode || '').trim().length >= 2 &&
    user &&
    user.emailVerified !== false &&
    (user.email || '').trim().toLowerCase() === (myAdminDoc.email || '').trim().toLowerCase()
  ) {
    const virtualUnit = {
      id: `virtual_${myAdminDoc.unitCode}`,
      name: myAdminDoc.unitCode || 'Kurum',
      city: 'Kütahya',
      unitCode: (myAdminDoc.unitCode || '').trim(),
      institutionType: (myAdminDoc.institutionType && myAdminDoc.institutionType !== 'ALL'
        ? myAdminDoc.institutionType
        : 'CAGRI_ALICI') as InstitutionType,
      numGroups: 5,
    } as InstitutionUnitDoc;
    const virtualRes = resolveEffectivePermissions({
      user,
      adminDoc: myAdminDoc,
      knownUnits: [virtualUnit],
    });
    return (
      !virtualRes.needsReview &&
      (virtualRes.hierarchyTier === 'PROVINCE_ADMIN' || virtualRes.hierarchyTier === 'INSTITUTION_ADMIN') &&
      virtualRes.effectivePermissions.includes('admin.create')
    );
  }

  return false;
}

/**
 * Enforces hierarchical scope (`SUPER_ADMIN` > `PROVINCE_ADMIN` > `INSTITUTION_ADMIN` > `GROUP_ADMIN`)
 * and granular permissions on a target `InstitutionUnitDoc` via the central permission engine.
 * - Never merges permissions across distinct assignments in a multi-assignment record.
 * - Denies cross-province, cross-institution, cross-group, and ambiguous legacy records.
 */
export function canAdminManageUnit(
  unit: (Pick<InstitutionUnitDoc, 'institutionType' | 'unitCode'> & Partial<InstitutionUnitDoc>) | null | undefined,
  myAdminDoc?: AuthorizedAdminDoc | null,
  isSuperAdmin = false,
  options?: AdminPermissionHelperOptions
): boolean {
  const user = resolveHelperAuthUser(isSuperAdmin, myAdminDoc, options?.user);
  if (isSuperAdmin && isVerifiedSuperAdminUser(user)) {
    return true;
  }
  if (!unit || !myAdminDoc || !user || user.emailVerified === false) {
    return false;
  }

  const baseKnownUnits = options?.knownUnits ?? cachedLoadedUnits;
  const cleanUnitCode = sanitizeUnitCode(unit.unitCode || '');
  const matchedKnownUnit = baseKnownUnits.find(
    (ku) =>
      (unit.id && ku.id === unit.id) ||
      (cleanUnitCode && sanitizeUnitCode(ku.unitCode || '') === cleanUnitCode && (!unit.city || normalizeCityKeyTR(ku.city) === normalizeCityKeyTR(unit.city)))
  );

  const hydratedUnit: InstitutionUnitDoc = {
    id: unit.id || matchedKnownUnit?.id || `unit_${cleanUnitCode || 'temp'}`,
    name: unit.name || matchedKnownUnit?.name || cleanUnitCode || 'Kurum',
    city:
      unit.city ||
      matchedKnownUnit?.city ||
      (!Array.isArray(myAdminDoc.assignments) &&
      !myAdminDoc.city &&
      cleanUnitCode &&
      sanitizeUnitCode(myAdminDoc.unitCode || '') === cleanUnitCode
        ? 'Kütahya'
        : ''),
    unitCode: cleanUnitCode || matchedKnownUnit?.unitCode || '',
    institutionType: sanitizeInstitutionType(
      unit.institutionType || matchedKnownUnit?.institutionType || 'CAGRI_ALICI',
      false
    ),
    ownerUid: unit.ownerUid || matchedKnownUnit?.ownerUid || 'owner',
    ownerName: unit.ownerName || matchedKnownUnit?.ownerName || 'Yönetici',
    adminUids: unit.adminUids || matchedKnownUnit?.adminUids || ['owner'],
    numGroups: unit.numGroups ?? matchedKnownUnit?.numGroups ?? 5,
    is24HourSystem: unit.is24HourSystem ?? true,
    dayStart: unit.dayStart || '09:00',
    dayEnd: unit.dayEnd || '19:00',
    nightStart: unit.nightStart || '19:00',
    nightEnd: unit.nightEnd || '09:00',
    shift24Start: unit.shift24Start || '08:00',
    restHours: unit.restHours ?? 72,
    dayRestHours: unit.dayRestHours ?? 24,
    nightRestHours: unit.nightRestHours ?? 48,
    shiftTransition: unit.shiftTransition || 'ALTERNATE',
    groupCycleMode: unit.groupCycleMode || '112_CLASSIC',
    groupNames: unit.groupNames || ['1. Grup', '2. Grup'],
    groupMembers: unit.groupMembers || ['', ''],
    refDate: unit.refDate || '2026-11-01',
    refGroupIdx: unit.refGroupIdx ?? 0,
    refType: unit.refType || 'GUNDUZ',
    announcement: unit.announcement || '',
  };

  const knownUnitsWithTarget = baseKnownUnits.some((u) => u.id === hydratedUnit.id)
    ? baseKnownUnits
    : [hydratedUnit, ...baseKnownUnits];

  const requiredPerms: ReadonlyArray<AdminPermissionKey> = options?.requiredPermission
    ? Array.isArray(options.requiredPermission)
      ? options.requiredPermission
      : [options.requiredPermission as AdminPermissionKey]
    : [
        'admin.panel.access',
        'institution.edit',
        'shift.edit',
        'personnel.edit',
        'group.edit',
        'settings.edit',
      ];

  const requestedAssignId = options?.activeAssignmentId ?? activeAdminAssignmentIdCache;

  const checkSingleResolution = (res: EffectiveAdminPermissionResolution): boolean => {
    if (res.isSuperAdmin) return true;
    if (res.needsReview || res.hierarchyTier === 'PERSONNEL' || !res.matchedAssignment) {
      return false;
    }
    // For standard institution-level management (when no specific group/permission option was passed),
    // GROUP_ADMIN without admin.panel.access cannot manage the whole institution
    if (
      !options?.requiredPermission &&
      options?.targetGroupIdx === undefined &&
      res.hierarchyTier === 'GROUP_ADMIN' &&
      !res.effectivePermissions.includes('admin.panel.access')
    ) {
      return false;
    }
    if (!options?.requiredPermission) {
      return (
        res.effectivePermissions.includes('admin.panel.access') &&
        requiredPerms.some((p) => res.effectivePermissions.includes(p))
      );
    }
    return requiredPerms.some((p) => res.effectivePermissions.includes(p));
  };

  const primaryRes = resolveEffectivePermissions({
    user,
    adminDoc: myAdminDoc,
    unit: hydratedUnit,
    targetGroupIdx: options?.targetGroupIdx,
    activeAssignmentId: requestedAssignId,
    knownUnits: knownUnitsWithTarget,
  });

  if (checkSingleResolution(primaryRes)) {
    return true;
  }

  // If no explicit activeAssignmentId was forced, evaluate each matching assignment atomically (never merging permissions across assignments)
  if (!options?.activeAssignmentId && primaryRes.matchedAssignments.length > 1) {
    for (const assign of primaryRes.matchedAssignments) {
      const assignRes = resolveEffectivePermissions({
        user,
        adminDoc: myAdminDoc,
        unit: hydratedUnit,
        targetGroupIdx: options?.targetGroupIdx,
        activeAssignmentId: assign.id,
        knownUnits: knownUnitsWithTarget,
      });
      if (checkSingleResolution(assignRes)) {
        return true;
      }
    }
  }

  return false;
}

export function canAdminCreateInstitutionCategory(
  institutionType: InstitutionType,
  myAdminDoc?: AuthorizedAdminDoc | null,
  isSuperAdmin = false,
  options?: AdminPermissionHelperOptions
): boolean {
  if (isSuperAdmin) return true;
  if (!myAdminDoc || !canAccessAdminPortal(false, myAdminDoc, options)) return false;

  const knownUnits = options?.knownUnits ?? cachedLoadedUnits;
  const normalized = normalizeAuthorizedAdminDoc(myAdminDoc, knownUnits);
  const targetType = sanitizeInstitutionType(institutionType, false);

  if (!normalized.needsReview && normalized.assignments.length > 0) {
    return normalized.assignments.some((a) => {
      if (a.tier === 'GROUP_ADMIN') return false;
      const hasPerm =
        a.permissions.includes('institution.create') ||
        a.permissions.includes('institution.edit') ||
        a.permissions.includes('admin.panel.access');
      if (!hasPerm) return false;
      const aType = sanitizeInstitutionType(a.institutionType || 'ALL', true);
      return aType === 'ALL' || aType === targetType;
    });
  }

  const scopedType = sanitizeInstitutionType(myAdminDoc.institutionType, true);
  if (myAdminDoc.adminRole === 'UNIT_SUPERVISOR' && scopedType === 'ALL') {
    return false;
  }
  if (scopedType === 'ALL') return Boolean(myAdminDoc.city || myAdminDoc.unitCode);
  return targetType === scopedType;
}

export function getAdminAllowedInstitutionTypes(
  myAdminDoc?: AuthorizedAdminDoc | null,
  isSuperAdmin = false,
  options?: AdminPermissionHelperOptions
): InstitutionTypeMeta[] {
  if (isSuperAdmin) return INSTITUTION_TYPES;
  if (!myAdminDoc || !canAccessAdminPortal(false, myAdminDoc, options)) return [];
  return INSTITUTION_TYPES.filter((it) =>
    canAdminCreateInstitutionCategory(it.id, myAdminDoc, false, options)
  );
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
  const activeDb = getActiveDb();
  const path = 'units';
  const q = query(
    collection(activeDb, path),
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
      setCachedLoadedUnitsForPermissions(list);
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
  const activeDb = getActiveDb();
  const path = 'units';
  const q = query(
    collection(activeDb, path),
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
    setCachedLoadedUnitsForPermissions(list);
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
  const activeDb = getActiveDb();
  const notesPath = `units/${unitId}/rosterNotes`;
  const notesQuery = query(
    collection(activeDb, 'units', unitId, 'rosterNotes'),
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
  const activeDb = getActiveDb();
  const unitPath = `units/${unitId}`;
  const notesPath = `units/${unitId}/rosterNotes`;
  const reqsPath = `units/${unitId}/leaveRequests`;
  const locksPath = `units/${unitId}/profileLocks`;
  const annsPath = `units/${unitId}/announcements`;

  const unsubUnit = onSnapshot(
    doc(activeDb, 'units', unitId),
    (snap) => {
      if (!snap.exists()) {
        onUnitChange(null);
        return;
      }
      const data = snap.data() as Omit<InstitutionUnitDoc, 'id'>;
      const normalizedUnit = normalizeInstitutionUnitDoc(data, snap.id);
      upsertCachedUnit(normalizedUnit);
      onUnitChange(normalizedUnit);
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

async function resolveCallerAdminDocForWrite(
  activeDb: Firestore,
  user: PermissibleAuthUser,
  fallbackAdminDoc?: AuthorizedAdminDoc | null
): Promise<AuthorizedAdminDoc | null> {
  if (isVerifiedSuperAdminUser(user)) {
    return fallbackAdminDoc || null;
  }
  const cleanEmail = (user.email || '').trim().toLowerCase();
  if (!cleanEmail) return fallbackAdminDoc || null;
  try {
    const snap = await getDoc(doc(activeDb, 'authorizedAdmins', cleanEmail));
    if (snap.exists()) {
      return snap.data() as AuthorizedAdminDoc;
    }
  } catch {
    // Fall back to provided doc if offline
  }
  return fallbackAdminDoc || null;
}

export interface ValidateUnitGroupOperationInput {
  unit: InstitutionUnitDoc;
  action: 'view' | 'create' | 'edit' | 'delete' | 'update_members' | 'rename';
  targetGroupIdx?: number;
  newNumGroups?: number;
  newGroupNames?: ReadonlyArray<string>;
  newGroupMembers?: ReadonlyArray<string>;
  adminDoc?: AuthorizedAdminDoc | null;
  user?: PermissibleAuthUser | null;
  isSuperAdmin?: boolean;
  activeAssignmentId?: string | null;
  knownUnits?: ReadonlyArray<InstitutionUnitDoc>;
  allowDeleteNonEmptyGroup?: boolean;
}

export interface UnitGroupOperationValidationResult {
  allowed: boolean;
  reason?: string;
}

/**
 * Validates shift group & personnel operations against the central permission engine:
 * - Verifies caller authentication (`emailVerified === true`) and target institution scope.
 * - Verifies `numGroups` stays within `[2, 10]` and `targetGroupIdx` stays within `[0, numGroups - 1]`.
 * - Enforces granular permissions (`group.view`, `group.create`, `group.edit`, `group.delete`, `personnel.edit`).
 * - Enforces strict group-level isolation for `GROUP_ADMIN` (`assignedGroupIdx` only; cannot add/remove institution groups).
 * - Protects existing personnel records from accidental deletion when removing or renaming shift groups.
 */
export function validateUnitGroupOperation(
  input: ValidateUnitGroupOperationInput
): UnitGroupOperationValidationResult {
  const { unit } = input;
  const action: 'view' | 'create' | 'edit' | 'delete' =
    input.action === 'update_members' || input.action === 'rename' ? 'edit' : input.action;
  if (!unit || !unit.id || !unit.city || !unit.unitCode) {
    return { allowed: false, reason: 'Geçerli bir kurum kaydı bulunamadı.' };
  }

  const isSuper = Boolean(input.isSuperAdmin);
  const user = resolveHelperAuthUser(isSuper, input.adminDoc, input.user);
  if (!user || user.emailVerified === false) {
    return { allowed: false, reason: 'Bu işlem için doğrulanmış yönetici oturumu gereklidir.' };
  }

  const currentNumGroups = unit.numGroups;
  if (
    typeof currentNumGroups !== 'number' ||
    !Number.isInteger(currentNumGroups) ||
    currentNumGroups < 2 ||
    currentNumGroups > 10
  ) {
    return { allowed: false, reason: 'Kurum nöbet grubu sayısı 2 ile 10 arasında olmalıdır.' };
  }

  if (input.newNumGroups !== undefined) {
    if (
      typeof input.newNumGroups !== 'number' ||
      !Number.isInteger(input.newNumGroups) ||
      input.newNumGroups < 2 ||
      input.newNumGroups > 10
    ) {
      return {
        allowed: false,
        reason: 'Kurum nöbet grubu sayısı en az 2, en fazla 10 olabilir (2..10 sınırı).',
      };
    }
  }

  if (input.targetGroupIdx !== undefined) {
    const maxAllowedIdx =
      action === 'create' && input.newNumGroups
        ? Math.min(9, input.newNumGroups - 1)
        : currentNumGroups - 1;
    if (!isValidGroupIndex(input.targetGroupIdx, maxAllowedIdx + 1)) {
      return {
        allowed: false,
        reason: `Geçersiz nöbet grubu indeksi (${input.targetGroupIdx}). Grup indeksi 0 ile ${maxAllowedIdx} arasında olmalıdır.`,
      };
    }
  }

  const knownUnits = input.knownUnits
    ? input.knownUnits.some((u) => u.id === unit.id)
      ? input.knownUnits
      : [unit, ...input.knownUnits]
    : [unit, ...cachedLoadedUnits];
  const requestedAssignId = input.activeAssignmentId ?? activeAdminAssignmentIdCache;

  const res = resolveEffectivePermissions({
    user,
    adminDoc: input.adminDoc,
    isSuperAdmin: isSuper,
    unit,
    targetGroupIdx: input.targetGroupIdx,
    activeAssignmentId: requestedAssignId,
    knownUnits,
  });

  if (!res.isSuperAdmin) {
    if (!input.adminDoc) {
      return { allowed: false, reason: 'Bu kurum üzerinde işlem yapamazsınız.' };
    }
    if (
      input.adminDoc.uid &&
      input.adminDoc.uid.trim() !== '' &&
      input.adminDoc.uid.trim() !== (user.uid || '').trim()
    ) {
      return { allowed: false, reason: 'Yönetici kaydı UID bilgisi oturum açan kullanıcıyla eşleşmiyor.' };
    }
    if (
      input.adminDoc.email &&
      input.adminDoc.email.trim().toLowerCase() !== (user.email || '').trim().toLowerCase()
    ) {
      return { allowed: false, reason: 'Yönetici kaydı e-posta bilgisi oturum açan kullanıcıyla eşleşmiyor.' };
    }

    const normalized = normalizeAuthorizedAdminDoc(input.adminDoc, knownUnits);
    if (!normalized.isValidRecord || normalized.needsReview || normalized.effectiveAssignments.length === 0) {
      return { allowed: false, reason: 'Bu kurum üzerinde işlem yapamazsınız.' };
    }

    const unitCityKey = normalizeCityKeyTR(unit.city);
    const unitCodeKey = normalizeUnitCodeKey(unit.unitCode);
    const unitIdLower = (unit.id || '').trim().toLowerCase();

    const unitMatchingAssignments = normalized.effectiveAssignments.filter((assign) => {
      if (requestedAssignId && assign.id !== requestedAssignId) return false;
      if (assign.tier === 'SUPER_ADMIN') return true;
      if (normalizeCityKeyTR(assign.city) !== unitCityKey) return false;
      if (assign.tier === 'PROVINCE_ADMIN') {
        return assign.institutionType === 'ALL' || assign.institutionType === unit.institutionType;
      }
      if (assign.tier === 'INSTITUTION_ADMIN' || assign.tier === 'GROUP_ADMIN') {
        const assignIdLower = (assign.unitId || '').trim().toLowerCase();
        const assignCodeKey = normalizeUnitCodeKey(assign.unitCode);
        const matchesId = Boolean(assignIdLower && unitIdLower && assignIdLower === unitIdLower);
        const matchesCode = Boolean(assignCodeKey && unitCodeKey && assignCodeKey === unitCodeKey);
        return matchesId || matchesCode;
      }
      return false;
    });

    if (unitMatchingAssignments.length === 0) {
      return { allowed: false, reason: 'Bu kurum üzerinde işlem yapamazsınız.' };
    }

    // Check if the caller is a GROUP_ADMIN on this unit
    const isGroupAdminForUnit = unitMatchingAssignments.every((a) => a.tier === 'GROUP_ADMIN');
    if (isGroupAdminForUnit) {
      if (action === 'create' || action === 'delete') {
        return {
          allowed: false,
          reason: 'Bu nöbet grubu için yetkiniz bulunmuyor: Grup Yöneticisi kurum nöbet grubu ekleyemez veya silemez.',
        };
      }
      if (input.newNumGroups !== undefined && input.newNumGroups !== currentNumGroups) {
        return {
          allowed: false,
          reason: 'Bu nöbet grubu için yetkiniz bulunmuyor: Grup Yöneticisi toplam grup sayısını değiştiremez.',
        };
      }
      const allowedGroupIndices = new Set(
        unitMatchingAssignments
          .filter((a) => a.tier === 'GROUP_ADMIN' && isValidGroupIndex(a.groupIdx, currentNumGroups))
          .map((a) => a.groupIdx)
      );
      if (input.targetGroupIdx !== undefined && !allowedGroupIndices.has(input.targetGroupIdx)) {
        return {
          allowed: false,
          reason: 'Bu nöbet grubu için yetkiniz bulunmuyor.',
        };
      }
      // If full arrays were passed, ensure no group outside allowedGroupIndices was modified
      if (input.newGroupNames || input.newGroupMembers) {
        for (let g = 0; g < currentNumGroups; g++) {
          const oldName = (unit.groupNames[g] || '').trim();
          const newName = input.newGroupNames ? (input.newGroupNames[g] || '').trim() : oldName;
          const oldMem = (unit.groupMembers[g] || '').trim();
          const newMem = input.newGroupMembers ? (input.newGroupMembers[g] || '').trim() : oldMem;
          if ((oldName !== newName || oldMem !== newMem) && !allowedGroupIndices.has(g)) {
            return {
              allowed: false,
              reason: 'Bu nöbet grubu için yetkiniz bulunmuyor.',
            };
          }
        }
      }
    }

    // Verify required granular permissions atomically per matching assignment
    const candidateAssignments =
      res.matchedAssignments.length > 0 ? res.matchedAssignments : unitMatchingAssignments;

    const hasActionPermission = candidateAssignments.some((assign) => {
      if (
        assign.tier === 'GROUP_ADMIN' &&
        input.targetGroupIdx !== undefined &&
        assign.groupIdx !== input.targetGroupIdx
      ) {
        return false;
      }
      const perms = assign.permissions;
      if (action === 'view') {
        return (
          perms.includes('group.view') ||
          perms.includes('shift.view') ||
          perms.includes('personnel.view')
        );
      }
      if (action === 'create') {
        return perms.includes('group.create') || perms.includes('institution.edit');
      }
      if (action === 'delete') {
        return perms.includes('group.delete') || perms.includes('institution.edit');
      }
      if (action === 'edit') {
        const numGroupsIncreased =
          input.newNumGroups !== undefined && input.newNumGroups > currentNumGroups;
        const numGroupsDecreased =
          input.newNumGroups !== undefined && input.newNumGroups < currentNumGroups;
        if (
          numGroupsIncreased &&
          !perms.includes('group.create') &&
          !perms.includes('group.edit') &&
          !perms.includes('institution.edit')
        ) {
          return false;
        }
        if (
          numGroupsDecreased &&
          !perms.includes('group.delete') &&
          !perms.includes('group.edit') &&
          !perms.includes('institution.edit')
        ) {
          return false;
        }
        const membersChanged =
          input.action === 'update_members' ||
          Boolean(
            input.newGroupMembers &&
              input.newGroupMembers.some(
                (m, idx) => (m || '').trim() !== (unit.groupMembers[idx] || '').trim()
              )
          );
        const namesChanged =
          input.action === 'rename' ||
          Boolean(
            input.newGroupNames &&
              input.newGroupNames.some(
                (n, idx) => (n || '').trim() !== (unit.groupNames[idx] || '').trim()
              )
          );
        if (membersChanged && !namesChanged) {
          return (
            perms.includes('personnel.edit') ||
            perms.includes('personnel.create') ||
            perms.includes('personnel.delete') ||
            perms.includes('group.edit') ||
            perms.includes('institution.edit')
          );
        }
        return (
          perms.includes('group.edit') ||
          perms.includes('personnel.edit') ||
          perms.includes('institution.edit')
        );
      }
      return false;
    });

    if (!hasActionPermission) {
      return {
        allowed: false,
        reason: 'Bu işlem için yetkiniz bulunmuyor.',
      };
    }
  }

  // Personnel data protection checks when deleting a group or shrinking numGroups
  if (action === 'delete' && !input.allowDeleteNonEmptyGroup) {
    const idxToDelete =
      input.targetGroupIdx !== undefined ? input.targetGroupIdx : currentNumGroups - 1;
    const existingPersonnel = resolveSlotPersonnelList(
      unit.groupNames[idxToDelete],
      unit.groupMembers[idxToDelete]
    );
    if (existingPersonnel.length > 0) {
      return {
        allowed: false,
        reason: `Silinmek istenen nöbet grubunda (${unit.groupNames[idxToDelete] || `${idxToDelete + 1}. Grup`}) kayıtlı personel bulunduğu için grup silinemez. Mevcut personel kayıtlarının korunması için önce personelleri başka bir gruba aktarın.`,
      };
    }
  }

  if (
    input.newNumGroups !== undefined &&
    input.newNumGroups < currentNumGroups &&
    !input.allowDeleteNonEmptyGroup
  ) {
    const survivingPersonnel = new Set<string>();
    const nextNames = input.newGroupNames || unit.groupNames;
    const nextMembers = input.newGroupMembers || unit.groupMembers;
    for (let g = 0; g < input.newNumGroups; g++) {
      for (const p of resolveSlotPersonnelList(nextNames[g], nextMembers[g])) {
        survivingPersonnel.add(p.toLocaleLowerCase('tr-TR'));
      }
    }
    for (let g = input.newNumGroups; g < currentNumGroups; g++) {
      const removedGroupStaff = resolveSlotPersonnelList(unit.groupNames[g], unit.groupMembers[g]);
      const unmigratedStaff = removedGroupStaff.filter(
        (p) => !survivingPersonnel.has(p.toLocaleLowerCase('tr-TR'))
      );
      if (unmigratedStaff.length > 0) {
        return {
          allowed: false,
          reason: `Kaldırılan nöbet grubunda (${unit.groupNames[g] || `${g + 1}. Grup`}) kayıtlı personel (${unmigratedStaff[0]}) bulunduğu için grup sayısı düşürülemez.`,
        };
      }
    }
  }

  return { allowed: true };
}

/**
 * Granular Shift Group CRUD service (`create`, `edit`, `delete`) on an InstitutionUnit in Firestore.
 * Enforces `group.create`, `group.edit`, `group.delete`, `numGroups` bounds (`2..10`),
 * `groupIdx` bounds (`0..numGroups-1`), and protects existing personnel records from accidental wipe.
 */
export async function manageUnitShiftGroupInCloud(params: {
  unit: InstitutionUnitDoc;
  operation: 'create' | 'edit' | 'delete';
  targetGroupIdx?: number;
  groupName?: string;
  groupMembers?: string;
  adminDoc?: AuthorizedAdminDoc | null;
  user?: (PermissibleAuthUser & { displayName?: string | null }) | null;
  activeAssignmentId?: string | null;
  allowDeleteNonEmptyGroup?: boolean;
}): Promise<InstitutionUnitDoc> {
  const activeDb = getActiveDb();
  const user = getActiveCloudAuthUser(params.user);
  if (!user || user.emailVerified === false) {
    throw new Error('Bu işlem için doğrulanmış yönetici oturumu gereklidir.');
  }

  const isSuper = isVerifiedSuperAdminUser(user);
  const callerAdminDoc = await resolveCallerAdminDocForWrite(activeDb, user, params.adminDoc);

  const unitRef = doc(activeDb, 'units', params.unit.id);
  let authoritativeUnit = params.unit;
  try {
    const liveSnap = await getDoc(unitRef);
    if (liveSnap.exists()) {
      authoritativeUnit = normalizeInstitutionUnitDoc(
        liveSnap.data() as Omit<InstitutionUnitDoc, 'id'>,
        liveSnap.id
      );
    }
  } catch {
    // Use params.unit if offline
  }

  const currentNumGroups = authoritativeUnit.numGroups;
  let nextNumGroups = currentNumGroups;
  const nextGroupNames = [...authoritativeUnit.groupNames];
  const nextGroupMembers = [...authoritativeUnit.groupMembers];

  if (params.operation === 'create') {
    nextNumGroups = currentNumGroups + 1;
    const validation = validateUnitGroupOperation({
      unit: authoritativeUnit,
      action: 'create',
      newNumGroups: nextNumGroups,
      adminDoc: callerAdminDoc,
      user,
      isSuperAdmin: isSuper,
      activeAssignmentId: params.activeAssignmentId,
    });
    if (!validation.allowed) {
      throw new Error(validation.reason || 'Bu işlem için yetkiniz bulunmuyor.');
    }
    const cleanNewName = clampString(params.groupName, 60, `${nextNumGroups}. Grup`);
    nextGroupNames.push(cleanNewName.length >= 1 ? cleanNewName : `${nextNumGroups}. Grup`);
    nextGroupMembers.push(clampString(params.groupMembers, 1200, ''));
  } else if (params.operation === 'delete') {
    nextNumGroups = currentNumGroups - 1;
    const delIdx =
      params.targetGroupIdx !== undefined ? params.targetGroupIdx : currentNumGroups - 1;
    const validation = validateUnitGroupOperation({
      unit: authoritativeUnit,
      action: 'delete',
      targetGroupIdx: delIdx,
      newNumGroups: nextNumGroups,
      adminDoc: callerAdminDoc,
      user,
      isSuperAdmin: isSuper,
      activeAssignmentId: params.activeAssignmentId,
      allowDeleteNonEmptyGroup: params.allowDeleteNonEmptyGroup,
    });
    if (!validation.allowed) {
      throw new Error(validation.reason || 'Bu işlem için yetkiniz bulunmuyor.');
    }
    nextGroupNames.splice(delIdx, 1);
    nextGroupMembers.splice(delIdx, 1);
  } else {
    // operation === 'edit'
    const editIdx = params.targetGroupIdx ?? 0;
    if (!isValidGroupIndex(editIdx, currentNumGroups)) {
      throw new Error(
        `Geçersiz nöbet grubu indeksi (${editIdx}). Grup indeksi 0 ile ${currentNumGroups - 1} arasında olmalıdır.`
      );
    }
    if (params.groupName !== undefined) {
      const cleanName = clampString(params.groupName, 60, `${editIdx + 1}. Grup`);
      nextGroupNames[editIdx] = cleanName.length >= 1 ? cleanName : `${editIdx + 1}. Grup`;
    }
    if (params.groupMembers !== undefined) {
      nextGroupMembers[editIdx] = clampString(params.groupMembers, 1200, '');
    }
    const validation = validateUnitGroupOperation({
      unit: authoritativeUnit,
      action: 'edit',
      targetGroupIdx: editIdx,
      newNumGroups: nextNumGroups,
      newGroupNames: nextGroupNames,
      newGroupMembers: nextGroupMembers,
      adminDoc: callerAdminDoc,
      user,
      isSuperAdmin: isSuper,
      activeAssignmentId: params.activeAssignmentId,
    });
    if (!validation.allowed) {
      throw new Error(validation.reason || 'Bu işlem için yetkiniz bulunmuyor.');
    }
  }

  const nextRefGroupIdx =
    authoritativeUnit.refGroupIdx >= nextNumGroups ? 0 : authoritativeUnit.refGroupIdx;
  const path = `units/${authoritativeUnit.id}`;

  try {
    await updateDoc(unitRef, {
      numGroups: nextNumGroups,
      groupNames: nextGroupNames,
      groupMembers: nextGroupMembers,
      refGroupIdx: nextRefGroupIdx,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }

  const updatedUnit: InstitutionUnitDoc = {
    ...authoritativeUnit,
    numGroups: nextNumGroups,
    groupNames: nextGroupNames,
    groupMembers: nextGroupMembers,
    refGroupIdx: nextRefGroupIdx,
  };
  upsertCachedUnit(updatedUnit);
  return updatedUnit;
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
  callerAdminDoc?: AuthorizedAdminDoc | null;
  user?: (PermissibleAuthUser & { displayName?: string | null }) | null;
  activeAssignmentId?: string | null;
  allowDeleteNonEmptyGroup?: boolean;
}): Promise<string> {
  const activeDb = getActiveDb();
  const user = getActiveCloudAuthUser(params.user);
  if (!user || !user.uid || user.emailVerified === false) {
    throw new Error('Veri girişi için doğrulanmış Büro / Yönetici girişi yapmalısınız.');
  }
  const callerUid: string = user.uid;

  const rawNumGroups = params.settings.numGroups ?? 5;
  if (typeof rawNumGroups === 'number' && (rawNumGroups < 2 || rawNumGroups > 10)) {
    throw new Error('Kurum nöbet grubu sayısı en az 2, en fazla 10 olabilir.');
  }

  const cleanCode = sanitizeUnitCode(params.unitCode);
  const unitId = params.existingUnit?.id || makeSafeDocId(`${params.city}-${cleanCode}`);
  const numGroups = Math.min(10, Math.max(2, Math.round(rawNumGroups)));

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

  const isSuper = isVerifiedSuperAdminUser(user);
  const callerAdminDoc = await resolveCallerAdminDocForWrite(activeDb, user, params.callerAdminDoc);

  const path = `units/${unitId}`;
  const existingDocData: Partial<InstitutionUnitDoc> | null = params.existingUnit || null;
  if (!existingDocData) {
    try {
      const snap = await getDoc(doc(activeDb, 'units', unitId));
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
    const existingNormalized = normalizeInstitutionUnitDoc(
      {
        name: existingDocData.name || safeName,
        institutionType: existingDocData.institutionType || sanitizeInstitutionType(params.institutionType),
        city: existingDocData.city || safeCity,
        unitCode: existingDocData.unitCode || cleanCode,
        ownerUid: existingDocData.ownerUid || callerUid,
        ownerName: existingDocData.ownerName || ownerName,
        adminUids: existingDocData.adminUids || [callerUid],
        numGroups: existingDocData.numGroups || numGroups,
        is24HourSystem: existingDocData.is24HourSystem ?? true,
        dayStart: existingDocData.dayStart || '09:00',
        dayEnd: existingDocData.dayEnd || '19:00',
        nightStart: existingDocData.nightStart || '19:00',
        nightEnd: existingDocData.nightEnd || '09:00',
        shift24Start: existingDocData.shift24Start || '08:00',
        restHours: existingDocData.restHours ?? 72,
        dayRestHours: existingDocData.dayRestHours ?? 24,
        nightRestHours: existingDocData.nightRestHours ?? 48,
        shiftTransition: existingDocData.shiftTransition || 'ALTERNATE',
        groupCycleMode: existingDocData.groupCycleMode || '112_CLASSIC',
        groupNames: existingDocData.groupNames || groupNames,
        groupMembers: existingDocData.groupMembers || groupMembers,
        refDate: existingDocData.refDate || '2026-11-01',
        refGroupIdx: existingDocData.refGroupIdx ?? 0,
        refType: existingDocData.refType || 'GUNDUZ',
        announcement: existingDocData.announcement || '',
      },
      unitId
    );

    if (!isSuper) {
      const canManageTarget = canAdminManageUnit(existingNormalized, callerAdminDoc, false, {
        user,
        activeAssignmentId: params.activeAssignmentId,
        requiredPermission: [
          'institution.edit',
          'shift.edit',
          'personnel.edit',
          'group.edit',
          'group.create',
          'group.delete',
          'settings.edit',
        ],
      });
      if (!canManageTarget) {
        throw new Error('Bu kurum üzerinde işlem yapamazsınız.');
      }

      const groupOpValidation = validateUnitGroupOperation({
        unit: existingNormalized,
        action: 'edit',
        newNumGroups: numGroups,
        newGroupNames: groupNames,
        newGroupMembers: groupMembers,
        adminDoc: callerAdminDoc,
        user,
        isSuperAdmin: false,
        activeAssignmentId: params.activeAssignmentId,
        allowDeleteNonEmptyGroup: params.allowDeleteNonEmptyGroup,
      });
      if (!groupOpValidation.allowed) {
        throw new Error(groupOpValidation.reason || 'Bu işlem için yetkiniz bulunmuyor.');
      }
    }

    const detectedChanges = detectPersonnelGroupChanges({
      oldGroupNames: existingDocData.groupNames,
      oldGroupMembers: existingDocData.groupMembers,
      newGroupNames: groupNames,
      newGroupMembers: groupMembers,
    });
    const groupChanges = mergePersonnelGroupChanges(detectedChanges, params.explicitGroupChanges);

    const existingOwnerUid = existingDocData.ownerUid || callerUid;
    const existingAdmins = Array.isArray(existingDocData.adminUids) && existingDocData.adminUids.length > 0
      ? existingDocData.adminUids.slice(0, 10)
      : [existingOwnerUid];
    if (!existingAdmins.includes(callerUid) && existingAdmins.length < 10) {
      existingAdmins.push(callerUid);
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
      await updateDoc(doc(activeDb, 'units', unitId), updatePayload);
      if (groupChanges.length > 0) {
        await emitPersonnelGroupChangeNotifications(unitId, groupChanges);
      }
      return unitId;
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  } else {
    const safeInstType = sanitizeInstitutionType(params.institutionType);
    const candidateUnitForPerm: InstitutionUnitDoc = {
      id: unitId,
      name: safeName,
      institutionType: safeInstType,
      city: safeCity,
      unitCode: cleanCode,
      ownerUid: callerUid,
      ownerName,
      adminUids: [callerUid],
      numGroups,
      is24HourSystem: Boolean(params.settings.is24HourSystem),
      dayStart: ensureHHMM(params.settings.dayStart, '09:00'),
      dayEnd: ensureHHMM(params.settings.dayEnd, '19:00'),
      nightStart: ensureHHMM(params.settings.nightStart, '19:00'),
      nightEnd: ensureHHMM(params.settings.nightEnd, '09:00'),
      shift24Start: ensureHHMM(params.settings.shift24Start, '08:00'),
      restHours: 72,
      dayRestHours: 24,
      nightRestHours: 48,
      shiftTransition: 'ALTERNATE',
      groupCycleMode: '112_CLASSIC',
      groupNames,
      groupMembers,
      refDate: '2026-11-01',
      refGroupIdx: safeRefGroupIdx,
      refType: 'GUNDUZ',
      announcement: '',
    };

    if (!isSuper) {
      const canCreateTarget = canAdminManageUnit(candidateUnitForPerm, callerAdminDoc, false, {
        user,
        activeAssignmentId: params.activeAssignmentId,
        requiredPermission: ['institution.create', 'institution.edit'],
      });
      if (!canCreateTarget) {
        throw new Error('Bu kurum üzerinde işlem yapamazsınız: yeni kurum oluşturma yetkiniz bulunmuyor.');
      }
    }

    const createPayload = {
      name: safeName,
      institutionType: safeInstType,
      city: safeCity,
      unitCode: cleanCode,
      ownerUid: callerUid,
      ownerName,
      adminUids: [callerUid],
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
      await setDoc(doc(activeDb, 'units', unitId), createPayload);
      upsertCachedUnit(candidateUnitForPerm);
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
  callerAdminDoc?: AuthorizedAdminDoc | null;
  user?: (PermissibleAuthUser & { displayName?: string | null }) | null;
  activeAssignmentId?: string | null;
}): Promise<void> {
  const activeDb = getActiveDb();
  const user = getActiveCloudAuthUser(params.user);
  if (!user || user.emailVerified === false) {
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

  const isSuper = isVerifiedSuperAdminUser(user);
  if (!isSuper) {
    const callerAdminDoc = await resolveCallerAdminDocForWrite(activeDb, user, params.callerAdminDoc);
    const validation = validateUnitGroupOperation({
      unit: params.unit,
      action: 'edit',
      newNumGroups: numGroups,
      newGroupNames: cleanGroupNames,
      newGroupMembers: cleanGroupMembers,
      adminDoc: callerAdminDoc,
      user,
      isSuperAdmin: false,
      activeAssignmentId: params.activeAssignmentId,
    });
    if (!validation.allowed) {
      throw new Error(validation.reason || 'Bu işlem için yetkiniz bulunmuyor.');
    }
  }

  const detectedChanges = detectPersonnelGroupChanges({
    oldGroupNames: params.unit.groupNames,
    oldGroupMembers: params.unit.groupMembers,
    newGroupNames: cleanGroupNames,
    newGroupMembers: cleanGroupMembers,
  });
  const groupChanges = mergePersonnelGroupChanges(detectedChanges, params.explicitGroupChanges);

  const path = `units/${params.unit.id}`;
  try {
    await updateDoc(doc(activeDb, 'units', params.unit.id), {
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
  callerAdminDoc?: AuthorizedAdminDoc | null;
  user?: (PermissibleAuthUser & { displayName?: string | null }) | null;
  activeAssignmentId?: string | null;
}): Promise<void> {
  const activeDb = getActiveDb();
  const user = getActiveCloudAuthUser(params.user);
  if (!user || user.emailVerified === false) return;

  const rawNumGroups = params.settings.numGroups || params.unit.numGroups || 5;
  if (rawNumGroups < 2 || rawNumGroups > 10) {
    throw new Error('Kurum nöbet grubu sayısı 2 ile 10 arasında olmalıdır.');
  }
  const numGroups = Math.min(10, Math.max(2, Math.round(rawNumGroups)));
  const cleanGroupNames = Array.from({ length: numGroups }, (_, i) => {
    const raw = clampString(params.settings.groupNames[i], 60, `${i + 1}. Grup`);
    return raw.length >= 1 ? raw : `${i + 1}. Grup`;
  });
  const cleanGroupMembers = Array.from({ length: numGroups }, (_, i) =>
    clampString(params.settings.groupMembers[i], 1200, '')
  );

  const isSuper = isVerifiedSuperAdminUser(user);
  if (!isSuper) {
    const callerAdminDoc = await resolveCallerAdminDocForWrite(activeDb, user, params.callerAdminDoc);
    const canSync = canAdminManageUnit(params.unit, callerAdminDoc, false, {
      user,
      activeAssignmentId: params.activeAssignmentId,
      requiredPermission: [
        'institution.edit',
        'shift.edit',
        'settings.edit',
        'personnel.edit',
        'group.edit',
      ],
    });
    if (!canSync) {
      throw new Error('Bu kurum üzerinde işlem yapamazsınız.');
    }
    const groupValidation = validateUnitGroupOperation({
      unit: params.unit,
      action: 'edit',
      newNumGroups: numGroups,
      newGroupNames: cleanGroupNames,
      newGroupMembers: cleanGroupMembers,
      adminDoc: callerAdminDoc,
      user,
      isSuperAdmin: false,
      activeAssignmentId: params.activeAssignmentId,
    });
    if (!groupValidation.allowed) {
      throw new Error(groupValidation.reason || 'Bu işlem için yetkiniz bulunmuyor.');
    }
  }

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
    await updateDoc(doc(activeDb, 'units', params.unit.id), updatePayload);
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
  user?: (PermissibleAuthUser & { displayName?: string | null }) | null;
}): Promise<string> {
  const activeDb = getActiveDb();
  const user = getActiveCloudAuthUser(params.user);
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
    await setDoc(doc(activeDb, 'units', params.unitId, 'rosterNotes', noteId), payload);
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
  user?: (PermissibleAuthUser & { displayName?: string | null }) | null;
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
  const activeDb = getActiveDb();
  const path = `units/${unitId}/rosterNotes/${noteId}`;
  try {
    await deleteDoc(doc(activeDb, 'units', unitId, 'rosterNotes', noteId));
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
  const activeDb = getActiveDb();
  const user = getActiveCloudAuthUser();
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
        await setDoc(doc(activeDb, 'units', params.unitId, 'announcements', annId, 'chunks', chunkId), {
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
    await setDoc(doc(activeDb, 'units', params.unitId, 'announcements', annId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }

  // Only general announcements sync onto the public parent unit summary banner
  if (!isIndividual) {
    try {
      await updateDoc(doc(activeDb, 'units', params.unitId), {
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
  const activeDb = getActiveDb();
  try {
    await updateDoc(doc(activeDb, 'units', unitId), {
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
  const activeDb = getActiveDb();
  const path = `units/${unitId}/announcements/${announcementId}`;
  try {
    const chunksQ = query(
      collection(activeDb, 'units', unitId, 'announcements', announcementId, 'chunks'),
      where('unitId', '==', unitId),
      where('announcementId', '==', announcementId)
    );
    const chunkSnap = await getDocs(chunksQ);
    await Promise.all(
      chunkSnap.docs.map((cd) =>
        deleteDoc(doc(activeDb, 'units', unitId, 'announcements', announcementId, 'chunks', cd.id))
      )
    );
  } catch {
    // Ignore chunk cleanup errors if announcement had no chunks
  }
  announcementChunkDataCache.delete(announcementId);
  try {
    await deleteDoc(doc(activeDb, 'units', unitId, 'announcements', announcementId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }

  // Keep parent unit summary banner synchronized with remaining general announcements (or empty if none remain)
  try {
    const remainingQ = query(
      collection(activeDb, 'units', unitId, 'announcements'),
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
    await updateDoc(doc(activeDb, 'units', unitId), {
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
  user?: (PermissibleAuthUser & { displayName?: string | null }) | null;
}): Promise<string> {
  const activeDb = getActiveDb();
  const activeUser = getActiveCloudAuthUser(params.user);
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
  const currentUid = activeUser?.uid || '';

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
    await setDoc(doc(activeDb, 'units', params.unitId, 'leaveRequests', reqId), payload);
    return reqId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

async function resolveTargetUnitForLeaveRequest(
  activeDb: Firestore,
  unitId: string,
  explicitUnit?: InstitutionUnitDoc | null
): Promise<InstitutionUnitDoc | null> {
  if (explicitUnit && explicitUnit.id === unitId) {
    return explicitUnit;
  }
  const cached = cachedLoadedUnits.find((u) => u.id === unitId);
  if (cached) return cached;
  try {
    const snap = await getDoc(doc(activeDb, 'units', unitId));
    if (snap.exists()) {
      const normalized = normalizeInstitutionUnitDoc(
        snap.data() as Omit<InstitutionUnitDoc, 'id'>,
        snap.id
      );
      upsertCachedUnit(normalized);
      return normalized;
    }
  } catch {
    // Non-fatal
  }
  return explicitUnit || null;
}

/**
 * Advances a multi-stage leave/swap request by one approval stage, recording the signer's
 * digital stamp (drawn signature + verified account + timestamp + verification code).
 * - Enforces stage-specific granular permissions (`leave.approve_gs`, `leave.approve_bureau`, `leave.approve_director`)
 *   and target unit/group scope via the central permission engine.
 * - Uses `runTransaction` to guarantee atomic stage transitions, prevent double-approval,
 *   and block retroactive changes to finalized (`APPROVED` / `REJECTED`) requests.
 * - If the target stage reaches 'APPROVED', automatically writes the official record(s)
 *   into `/units/{unitId}/rosterNotes`.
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
  unit?: InstitutionUnitDoc | null;
  myAdminDoc?: AuthorizedAdminDoc | null;
  user?: (PermissibleAuthUser & { displayName?: string | null }) | null;
  activeAssignmentId?: string | null;
}): Promise<{ nextStatus: LeaveRequestStatus; addedDays: number }> {
  const activeDb = getActiveDb();
  const user = getActiveCloudAuthUser(params.user);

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

  if (reqDoc.status === 'APPROVED' || reqDoc.status === 'REJECTED') {
    throw new Error(
      'Bu talep zaten sonuçlandırılmış; onaylanmış veya reddedilmiş talepler tekrar onaylanamaz veya değiştirilemez.'
    );
  }

  const cleanSigner = (signerName || '').trim();
  if (!user && !cleanSigner) {
    throw new Error('Onay ve imza işlemi için personel veya yönetici oturumu gereklidir.');
  }

  // Strict Anti-Self-Approval Guard based on active signer identity
  const isSignerSelf = Boolean(
    cleanSigner && isSamePersonNameTR(cleanSigner, reqDoc.personName)
  );
  const isUidSelf = Boolean(
    user?.uid && reqDoc.requesterUid && user.uid === reqDoc.requesterUid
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

  // Prevent double approval if the current stage stamp is already marked approved
  if (reqDoc.approvals?.[targetKey]?.approved === true) {
    throw new Error('Bu onay aşaması zaten tamamlanmış; aynı aşama ikinci kez onaylanamaz.');
  }

  // Central Permission Engine Verification for Admin & GS stages
  const isSuper = Boolean(user && isVerifiedSuperAdminUser(user));
  if (!isSuper && user) {
    const callerAdminDoc = await resolveCallerAdminDocForWrite(activeDb, user, params.myAdminDoc);
    const targetUnit = await resolveTargetUnitForLeaveRequest(activeDb, reqDoc.unitId, params.unit);

    const requiresAdminPermissionCheck =
      isAdminPortal ||
      reqDoc.status === 'PENDING_BUREAU' ||
      reqDoc.status === 'PENDING_DIRECTOR' ||
      targetStatus === 'APPROVED' ||
      Boolean(callerAdminDoc);

    if (requiresAdminPermissionCheck && reqDoc.status !== 'PENDING_PARTNER') {
      if (user.emailVerified === false) {
        throw new Error('Bu onay aşaması için yetkiniz bulunmuyor: doğrulanmış e-posta gereklidir.');
      }
      if (!targetUnit) {
        throw new Error('Bu kurum üzerinde işlem yapamazsınız: hedef kurum bulunamadı.');
      }
      if (!callerAdminDoc) {
        throw new Error('Bu onay aşaması için yetkiniz bulunmuyor.');
      }

      if (targetStatus === 'APPROVED' || reqDoc.status === 'PENDING_DIRECTOR') {
        const requiredFinalPerms: AdminPermissionKey[] = isOfficialForm
          ? ['leave.approve_director']
          : ['leave.approve_director', 'leave.approve_bureau', 'leave.approve'];
        const canFinalApprove = canAdminManageUnit(targetUnit, callerAdminDoc, false, {
          user,
          activeAssignmentId: params.activeAssignmentId,
          requiredPermission: requiredFinalPerms,
          targetGroupIdx: reqDoc.groupIdx,
        });
        if (!canFinalApprove) {
          throw new Error(
            'Bu onay aşaması için yetkiniz bulunmuyor: Kurum Müdürü son onayı için leave.approve_director yetkisi ve kurum kapsamı zorunludur.'
          );
        }
      } else if (reqDoc.status === 'PENDING_BUREAU') {
        const canBureauApprove = canAdminManageUnit(targetUnit, callerAdminDoc, false, {
          user,
          activeAssignmentId: params.activeAssignmentId,
          requiredPermission: ['leave.approve_bureau', 'leave.approve_director'],
          targetGroupIdx: reqDoc.groupIdx,
        });
        if (!canBureauApprove) {
          throw new Error(
            'Bu onay aşaması için yetkiniz bulunmuyor: Kalite / İdari Büro onayı için leave.approve_bureau yetkisi ve kurum kapsamı zorunludur.'
          );
        }
      } else if (reqDoc.status === 'PENDING_GS') {
        const canGsPrimary = canAdminManageUnit(targetUnit, callerAdminDoc, false, {
          user,
          activeAssignmentId: params.activeAssignmentId,
          requiredPermission: ['leave.approve_gs', 'leave.approve_bureau', 'leave.approve_director'],
          targetGroupIdx: reqDoc.groupIdx,
        });
        const canGsPartner =
          reqDoc.type === 'Nöbet Değişimi' &&
          typeof reqDoc.partnerGroupIdx === 'number' &&
          reqDoc.partnerGroupIdx >= 0 &&
          canAdminManageUnit(targetUnit, callerAdminDoc, false, {
            user,
            activeAssignmentId: params.activeAssignmentId,
            requiredPermission: ['leave.approve_gs', 'leave.approve_bureau', 'leave.approve_director'],
            targetGroupIdx: reqDoc.partnerGroupIdx,
          });
        if (!canGsPrimary && !canGsPartner) {
          throw new Error(
            'Bu onay aşaması için yetkiniz bulunmuyor: ilgili nöbet grubu için Grup Sorumlusu (leave.approve_gs) yetkiniz bulunmamaktadır.'
          );
        }
      }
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

  const path = `units/${reqDoc.unitId}/leaveRequests/${reqDoc.id}`;
  const reqRef = doc(activeDb, 'units', reqDoc.unitId, 'leaveRequests', reqDoc.id);

  try {
    await runTransaction(activeDb, async (transaction) => {
      const liveSnap = await transaction.get(reqRef);
      const sourceData = liveSnap.exists()
        ? (liveSnap.data() as UnitLeaveRequestDoc)
        : reqDoc;

      if (sourceData.status === 'APPROVED' || sourceData.status === 'REJECTED') {
        throw new Error(
          'Bu talep zaten sonuçlandırılmış; onaylanmış veya reddedilmiş talepler tekrar onaylanamaz.'
        );
      }
      if (liveSnap.exists() && sourceData.status !== reqDoc.status) {
        throw new Error(
          'Talep durumu başka bir yetkili tarafından güncellendiği için işlem durduruldu.'
        );
      }
      if (sourceData.approvals?.[targetKey]?.approved === true) {
        throw new Error('Bu onay aşaması zaten tamamlanmış; çift onay engellendi.');
      }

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
      const baseApprovals = sourceData.approvals || reqDoc.approvals;
      if (baseApprovals && typeof baseApprovals === 'object') {
        for (const k of validApprovalKeys) {
          const prevStamp = baseApprovals[k];
          if (prevStamp && typeof prevStamp === 'object') {
            existingApprovals[k] = sanitizeApprovalStamp(prevStamp);
          }
        }
      }
      existingApprovals[targetKey] = stamp;

      const updatePayload: Record<string, unknown> = {
        status: targetStatus,
        approvals: existingApprovals,
        updatedAt: serverTimestamp(),
      };
      if (!sourceData.verificationCode && !reqDoc.verificationCode) {
        updatePayload.verificationCode = generateVerificationCode(reqDoc.id);
      }

      transaction.update(reqRef, updatePayload);
    });
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes('zaten sonuçlandırılmış') ||
        error.message.includes('çift onay') ||
        error.message.includes('başka bir yetkili') ||
        error.message.includes('yetkiniz bulunmuyor'))
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, path);
  }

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
      user,
    });
  }

  return { nextStatus: targetStatus, addedDays };
}

/**
 * Authorized Admin directly approves a worker's auxiliary note request (e.g. İcap / Ek Nöbet):
 * 1. Marks the request as `'APPROVED'` and stamps the director/admin approval in a transaction.
 * 2. Writes the official record(s) into `/units/{unitId}/rosterNotes` across `startDate..endDate`.
 */
export async function approveUnitLeaveRequestInCloud(
  reqDoc: UnitLeaveRequestDoc,
  signerName?: string,
  signatureDataUrl?: string,
  options?: {
    unit?: InstitutionUnitDoc | null;
    myAdminDoc?: AuthorizedAdminDoc | null;
    user?: (PermissibleAuthUser & { displayName?: string | null }) | null;
    activeAssignmentId?: string | null;
  }
): Promise<number> {
  const user = getActiveCloudAuthUser(options?.user);
  const res = await advanceUnitLeaveRequestStageInCloud({
    reqDoc,
    signerName: signerName || user?.displayName || user?.email || 'Yetkili Yönetici',
    signerRoleLabel: 'Onaylayan · Kurum Müdürü',
    signatureDataUrl,
    forceFinalApprove: true,
    isAdminPortal: true,
    unit: options?.unit,
    myAdminDoc: options?.myAdminDoc,
    user,
    activeAssignmentId: options?.activeAssignmentId,
  });
  return res.addedDays;
}

/**
 * Authorized Admin or eligible stage signer rejects a leave/swap request by marking status `'REJECTED'`
 * so the requesting worker receives a real-time and persistent rejection notification.
 * Uses `runTransaction` to block retroactive rejection of already `APPROVED` or `REJECTED` requests.
 */
export async function rejectOrDeleteUnitLeaveRequestInCloud(
  unitId: string,
  reqId: string,
  rejectionReason?: string,
  existingDesc?: string,
  rejectedByName?: string,
  options?: {
    unit?: InstitutionUnitDoc | null;
    myAdminDoc?: AuthorizedAdminDoc | null;
    user?: (PermissibleAuthUser & { displayName?: string | null }) | null;
    activeAssignmentId?: string | null;
  }
): Promise<void> {
  const activeDb = getActiveDb();
  const user = getActiveCloudAuthUser(options?.user);
  const path = `units/${unitId}/leaveRequests/${reqId}`;
  const reqRef = doc(activeDb, 'units', unitId, 'leaveRequests', reqId);
  const cleanReason = (rejectionReason || '').trim();

  const isSuper = Boolean(user && isVerifiedSuperAdminUser(user));
  const callerAdminDoc =
    !isSuper && user
      ? await resolveCallerAdminDocForWrite(activeDb, user, options?.myAdminDoc)
      : null;
  const targetUnit =
    !isSuper && user
      ? await resolveTargetUnitForLeaveRequest(activeDb, unitId, options?.unit)
      : null;

  try {
    await runTransaction(activeDb, async (transaction) => {
      const liveSnap = await transaction.get(reqRef);
      if (!liveSnap.exists()) {
        throw new Error('İlgili izin veya nöbet değişimi talebi bulunamadı.');
      }
      const liveData = liveSnap.data() as UnitLeaveRequestDoc;
      if (liveData.status === 'APPROVED' || liveData.status === 'REJECTED') {
        throw new Error(
          'Bu talep zaten sonuçlandırılmış; onaylanmış veya reddedilmiş talepler sonradan değiştirilemez.'
        );
      }

      if (!isSuper && user && (callerAdminDoc || liveData.status === 'PENDING_BUREAU' || liveData.status === 'PENDING_DIRECTOR')) {
        if (!targetUnit || !callerAdminDoc) {
          throw new Error('Bu onay aşaması için yetkiniz bulunmuyor.');
        }
        const requiredPerms: AdminPermissionKey[] =
          liveData.status === 'PENDING_BUREAU' || liveData.status === 'PENDING_DIRECTOR'
            ? ['leave.approve_bureau', 'leave.approve_director']
            : ['leave.approve_gs', 'leave.approve_bureau', 'leave.approve_director'];
        const allowed = canAdminManageUnit(targetUnit, callerAdminDoc, false, {
          user,
          activeAssignmentId: options?.activeAssignmentId,
          requiredPermission: requiredPerms,
          targetGroupIdx: liveData.groupIdx,
        });
        if (!allowed) {
          throw new Error('Bu onay aşaması için yetkiniz bulunmuyor.');
        }
      }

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
        const baseDesc = (existingDesc || liveData.desc || '').trim();
        const combined = baseDesc
          ? `${baseDesc} · Red Nedeni: ${cleanReason}`
          : `Red Nedeni: ${cleanReason}`;
        payload.desc = clampString(combined, 240, '');
      }

      transaction.update(reqRef, payload);
    });
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes('zaten sonuçlandırılmış') ||
        error.message.includes('yetkiniz bulunmuyor') ||
        error.message.includes('bulunamadı'))
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

/**
 * Checks whether a signed-in user's email is in `/authorizedAdmins/{email}` and
 * enriches the received document via the central permission engine (`normalizeAuthorizedAdminDoc`).
 */
export function subscribeToMyAdminDoc(
  email: string | null | undefined,
  onResult: (adminDoc: AuthorizedAdminDoc | null) => void
): () => void {
  const activeDb = getActiveDb();
  const cleanEmail = (email || '').trim().toLowerCase();
  if (!cleanEmail || !cleanEmail.includes('@')) {
    onResult(null);
    return () => {};
  }
  return onSnapshot(
    doc(activeDb, 'authorizedAdmins', cleanEmail),
    (snap) => {
      if (!snap.exists()) {
        onResult(null);
        return;
      }
      const rawDoc = snap.data() as AuthorizedAdminDoc;
      const normalized = normalizeAuthorizedAdminDoc(rawDoc, cachedLoadedUnits);
      const enrichedDoc: AuthorizedAdminDoc = {
        ...rawDoc,
        needsReview: normalized.needsReview,
        assignments:
          Array.isArray(rawDoc.assignments) && rawDoc.assignments.length > 0
            ? rawDoc.assignments
            : normalized.effectiveAssignments,
      };
      onResult(enrichedDoc);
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
  const activeDb = getActiveDb();
  const cleanEmail = (email || '').trim().toLowerCase();
  if (!cleanEmail || !cleanEmail.includes('@')) return null;
  try {
    const snap = await getDoc(doc(activeDb, 'authorizedAdmins', cleanEmail));
    if (!snap.exists()) return null;
    const rawDoc = snap.data() as AuthorizedAdminDoc;
    const normalized = normalizeAuthorizedAdminDoc(rawDoc, cachedLoadedUnits);
    return {
      ...rawDoc,
      needsReview: normalized.needsReview,
      assignments:
        Array.isArray(rawDoc.assignments) && rawDoc.assignments.length > 0
          ? rawDoc.assignments
          : normalized.effectiveAssignments,
    };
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
  const activeDb = getActiveDb();
  const path = 'authorizedAdmins';
  const cleanAddedBy = (options?.addedByEmail || '').trim().toLowerCase();
  const q = cleanAddedBy
    ? query(collection(activeDb, path), where('addedByEmail', '==', cleanAddedBy))
    : query(collection(activeDb, path));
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
 * Serializes an `AdminScopedAssignment` to the exact 10-field map structure required by
 * `isValidScopedAssignment` in `firestore.rules` (`assign.size() == 10`).
 */
export function serializeScopedAssignmentForFirestore(
  assignment: Partial<AdminScopedAssignment> & {
    tier: Exclude<AdminHierarchyTier, 'SUPER_ADMIN' | 'PERSONNEL'>;
    city: string;
  },
  fallbackAssignedByEmail: string
): AdminScopedAssignment {
  const tier = assignment.tier;
  const validRoles: ReadonlyArray<AdminAuthorityRole> = [
    'DIRECTOR',
    'BUREAU_ADMIN',
    'QUALITY_COORD',
    'UNIT_SUPERVISOR',
    'TEST_ADMIN',
    'GROUP_SUPERVISOR',
    'ADMIN',
  ];
  const adminRole: AdminAuthorityRole =
    assignment.adminRole && validRoles.includes(assignment.adminRole)
      ? assignment.adminRole
      : tier === 'GROUP_ADMIN'
        ? 'GROUP_SUPERVISOR'
        : 'ADMIN';
  const city = clampString(assignment.city, 50, '').trim();
  const unitId = clampString(assignment.unitId || '', 128, '').trim();
  const unitCode = sanitizeUnitCode(assignment.unitCode || '');
  const institutionType = sanitizeInstitutionType(assignment.institutionType || 'ALL', true);
  const groupIdx =
    tier === 'GROUP_ADMIN' &&
    typeof assignment.groupIdx === 'number' &&
    Number.isInteger(assignment.groupIdx) &&
    assignment.groupIdx >= 0 &&
    assignment.groupIdx <= 9
      ? assignment.groupIdx
      : -1;
  const permissions = sanitizePermissionKeys(assignment.permissions || []).valid;
  const assignedByEmail = clampString(
    (assignment.assignedByEmail || fallbackAssignedByEmail || SUPER_ADMIN_EMAIL).trim().toLowerCase(),
    120,
    SUPER_ADMIN_EMAIL
  );
  const id = clampString(
    (assignment.id || '').trim() ||
      `assign_${tier.toLowerCase()}_${normalizeCityKeyTR(city).toLowerCase() || 'city'}_${(unitCode || 'all').toLowerCase()}_${groupIdx >= 0 ? groupIdx : 'all'}`,
    128,
    'assign_default'
  );

  return {
    id,
    tier,
    adminRole,
    city,
    unitId,
    unitCode,
    institutionType,
    groupIdx,
    permissions,
    assignedByEmail,
  };
}

export interface AddAuthorizedAdminInput {
  email: string;
  name: string;
  institutionType?: 'ALL' | InstitutionType;
  unitCode?: string;
  unitId?: string;
  city?: string;
  adminRole?: AdminAuthorityRole;
  hierarchyTier?: Exclude<AdminHierarchyTier, 'SUPER_ADMIN' | 'PERSONNEL'>;
  assignedGroupIdx?: number;
  permissions?: ReadonlyArray<AdminPermissionKey>;
  assignmentId?: string;
  replaceExistingAssignments?: boolean;
}

export interface AdminMutationRuntimeOptions {
  user?: (PermissibleAuthUser & { displayName?: string | null }) | null;
  activeAssignmentId?: string | null;
  knownUnits?: ReadonlyArray<InstitutionUnitDoc>;
  rejectDuplicateAssignmentId?: boolean;
}

/**
 * Adds or updates an authorized administrator in `/authorizedAdmins/{email}` using the Stage 1/2
 * hierarchical permission engine and atomic Firestore transactions (`runTransaction`):
 * - Enforces `SUPER_ADMIN` > `PROVINCE_ADMIN` > `INSTITUTION_ADMIN` > `GROUP_ADMIN` delegation hierarchy.
 * - Verifies target unit existence and authoritative `city`/`unitCode`/`institutionType`/`numGroups`.
 * - Enforces permission subset delegation (`canDelegateAssignment`): no admin can grant a permission they do not hold.
 * - Preserves existing assignments on multi-assignment records up to the 5-assignment limit (`assignments.size() <= 5`).
 * - Enforces the 1-assignment limit for subordinate admin delegations (`targetData.assignments.size() == 1`).
 */
export async function addAuthorizedAdminToCloud(
  params: AddAuthorizedAdminInput,
  callerAdminDoc?: AuthorizedAdminDoc | null,
  options?: AdminMutationRuntimeOptions
): Promise<void> {
  const activeDb = getActiveDb();
  const user = getActiveCloudAuthUser(options?.user);
  if (!user || !user.email || user.emailVerified === false) {
    throw new Error('Bu işlem için doğrulanmış yönetici oturumu gereklidir.');
  }

  const callerEmail = (user.email || '').trim().toLowerCase();
  const isSuper = isVerifiedSuperAdminUser(user);

  const cleanEmail = (params.email || '').trim().toLowerCase();
  if (!/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(cleanEmail)) {
    throw new Error('Lütfen geçerli bir Google e-posta adresi girin (örn: personel@gmail.com).');
  }

  if (!isSuper && (cleanEmail === SUPER_ADMIN_EMAIL || cleanEmail === callerEmail)) {
    throw new Error('Bu işlem için yetkiniz bulunmuyor: kendi yetkinizi veya Süper Yönetici kaydını değiştiremezsiniz.');
  }

  const authoritativeCallerDoc = await resolveCallerAdminDocForWrite(activeDb, user, callerAdminDoc);
  const baseKnownUnits = options?.knownUnits ?? cachedLoadedUnits;

  if (!isSuper) {
    const canManage = canManageSubordinateAdmins(false, authoritativeCallerDoc, {
      user,
      activeAssignmentId: options?.activeAssignmentId,
      knownUnits: baseKnownUnits,
    });
    if (!canManage) {
      throw new Error('Bu işlem için yetkiniz bulunmuyor: alt yönetici tanımlama (admin.create) yetkiniz yok.');
    }
  }

  // Validate explicit permissions array if provided
  if (params.permissions !== undefined) {
    if (!Array.isArray(params.permissions)) {
      throw new Error('Geçersiz yetki listesi formatı.');
    }
    for (const p of params.permissions) {
      if (!isKnownPermissionKey(p)) {
        throw new Error(`Geçersiz yetki anahtarı: "${String(p)}".`);
      }
    }
  }

  const safeRole: AdminAuthorityRole = params.adminRole || (params.hierarchyTier === 'GROUP_ADMIN' ? 'GROUP_SUPERVISOR' : 'ADMIN');
  const targetTier: Exclude<AdminHierarchyTier, 'SUPER_ADMIN' | 'PERSONNEL'> =
    params.hierarchyTier ||
    (safeRole === 'GROUP_SUPERVISOR' ? 'GROUP_ADMIN' : 'INSTITUTION_ADMIN');

  // Resolve caller's active scope when caller is not Super Admin
  const callerResolution = resolveEffectivePermissions({
    user,
    adminDoc: authoritativeCallerDoc,
    activeAssignmentId: options?.activeAssignmentId ?? activeAdminAssignmentIdCache,
    knownUnits: baseKnownUnits,
  });

  let safeInstType = sanitizeInstitutionType(params.institutionType || 'ALL', true);
  let safeUnitCode = sanitizeUnitCode(params.unitCode || '');
  let safeUnitId = (params.unitId || '').trim();
  let safeCity = clampString(params.city || '', 50, '').trim();

  // All-institution oversight roles when created by Super Admin without explicit unitCode/tier
  if (isSuper && !params.hierarchyTier && !safeUnitCode && !safeUnitId && ALL_UNITS_ADMIN_ROLES.has(safeRole)) {
    safeInstType = 'ALL';
    safeUnitCode = '';
  }

  // Inherit scope from caller for subordinate admin creation when omitted by legacy UI
  if (!isSuper && callerResolution.matchedAssignment) {
    if (!safeCity) {
      safeCity = callerResolution.matchedAssignment.city;
    }
    if (callerResolution.hierarchyTier === 'INSTITUTION_ADMIN') {
      if (!safeUnitCode && callerResolution.matchedAssignment.unitCode) {
        safeUnitCode = callerResolution.matchedAssignment.unitCode;
      }
      if (
        safeInstType === 'ALL' &&
        callerResolution.matchedAssignment.institutionType &&
        callerResolution.matchedAssignment.institutionType !== 'ALL'
      ) {
        safeInstType = sanitizeInstitutionType(callerResolution.matchedAssignment.institutionType, true);
      }
    }
  }

  // Resolve target unit from Firestore or knownUnits when unitId or unitCode is specified
  let resolvedTargetUnit: InstitutionUnitDoc | null = null;
  if (safeUnitId) {
    try {
      const unitSnap = await getDoc(doc(activeDb, 'units', safeUnitId));
      if (!unitSnap.exists()) {
        throw new Error('Atama yapılacak hedef kurum bulunamadı.');
      }
      resolvedTargetUnit = normalizeInstitutionUnitDoc(
        unitSnap.data() as Omit<InstitutionUnitDoc, 'id'>,
        unitSnap.id
      );
      upsertCachedUnit(resolvedTargetUnit);
    } catch (err) {
      if (err instanceof Error && err.message.includes('hedef kurum bulunamadı')) {
        throw err;
      }
      resolvedTargetUnit = baseKnownUnits.find((u) => u.id === safeUnitId) || null;
      if (!resolvedTargetUnit) {
        throw new Error('Atama yapılacak hedef kurum bulunamadı.');
      }
    }
  } else if (safeUnitCode) {
    const matchedFromKnown = baseKnownUnits.filter(
      (u) =>
        normalizeUnitCodeKey(u.unitCode) === normalizeUnitCodeKey(safeUnitCode) &&
        (!safeCity || normalizeCityKeyTR(u.city) === normalizeCityKeyTR(safeCity))
    );
    if (matchedFromKnown.length === 1) {
      resolvedTargetUnit = matchedFromKnown[0];
    } else {
      try {
        const q = query(collection(activeDb, 'units'), where('unitCode', '==', safeUnitCode));
        const qSnap = await getDocs(q);
        const matches: InstitutionUnitDoc[] = [];
        qSnap.forEach((d) => {
          const u = normalizeInstitutionUnitDoc(d.data() as Omit<InstitutionUnitDoc, 'id'>, d.id);
          if (!safeCity || normalizeCityKeyTR(u.city) === normalizeCityKeyTR(safeCity)) {
            matches.push(u);
          }
        });
        if (matches.length === 1) {
          resolvedTargetUnit = matches[0];
          upsertCachedUnit(resolvedTargetUnit);
        }
      } catch {
        // Non-fatal fallback
      }
    }
  }

  // If a target unit was resolved, bind authoritative unit fields
  if (resolvedTargetUnit) {
    if (
      safeCity &&
      normalizeCityKeyTR(safeCity) !== normalizeCityKeyTR(resolvedTargetUnit.city)
    ) {
      throw new Error('Bu kurum üzerinde işlem yapamazsınız: hedef kurum seçilen il kapsamında değil.');
    }
    safeCity = resolvedTargetUnit.city;
    safeUnitCode = resolvedTargetUnit.unitCode;
    safeUnitId = resolvedTargetUnit.id;
    if (safeInstType === 'ALL') {
      safeInstType = resolvedTargetUnit.institutionType;
    }
  }

  // Kurum Sorumlusu must be bound to a specific institution category or unit code
  if (safeRole === 'UNIT_SUPERVISOR' && safeInstType === 'ALL' && !safeUnitCode) {
    throw new Error(
      'Kurum Sorumlusu için sorumlu olacağı birimi (ör. Güvenlik, Teknik) veya kurum kodunu seçmelisiniz.'
    );
  }

  const rawGroupIdx =
    typeof params.assignedGroupIdx === 'number' && Number.isFinite(params.assignedGroupIdx)
      ? Math.round(params.assignedGroupIdx)
      : -1;
  const safeGroupIdx = targetTier === 'GROUP_ADMIN' ? rawGroupIdx : -1;

  if (targetTier === 'GROUP_ADMIN') {
    const maxGroups = resolvedTargetUnit?.numGroups ?? 10;
    if (!isValidGroupIndex(safeGroupIdx, maxGroups)) {
      throw new Error(
        `Bu nöbet grubu için yetkiniz bulunmuyor: geçersiz nöbet grubu indeksi (${safeGroupIdx}).`
      );
    }
    if (safeUnitCode.length < 2) {
      throw new Error('Grup Yöneticisi ataması için geçerli bir kurum kodu zorunludur.');
    }
  }

  // Determine permissions for the candidate assignment
  let effectiveAssignPerms: AdminPermissionKey[];
  if (params.permissions !== undefined) {
    effectiveAssignPerms = sanitizePermissionKeys(params.permissions).valid;
  } else {
    const defaultRolePerms = getConservativeLegacyPermissionsForRole(safeRole);
    if (!isSuper && authoritativeCallerDoc) {
      const callerPermsSet = new Set<AdminPermissionKey>(
        Array.isArray(authoritativeCallerDoc.permissions)
          ? sanitizePermissionKeys(authoritativeCallerDoc.permissions).valid
          : callerResolution.effectivePermissions
      );
      effectiveAssignPerms = defaultRolePerms.filter((p) => callerPermsSet.has(p));
    } else {
      effectiveAssignPerms = defaultRolePerms;
    }
  }

  const hasStructuredScope = Boolean(
    safeCity &&
      safeCity.toUpperCase() !== 'ALL' &&
      (targetTier === 'PROVINCE_ADMIN' || safeUnitCode.length >= 2 || safeInstType !== 'ALL')
  );

  const addedByEmail = callerEmail || SUPER_ADMIN_EMAIL;
  const candidateAssignment: AdminScopedAssignment | null = hasStructuredScope
    ? serializeScopedAssignmentForFirestore(
        {
          id: params.assignmentId,
          tier: targetTier,
          adminRole: safeRole,
          city: safeCity,
          unitId: safeUnitId,
          unitCode: safeUnitCode,
          institutionType: safeInstType,
          groupIdx: safeGroupIdx,
          permissions: effectiveAssignPerms,
          assignedByEmail: addedByEmail,
        },
        addedByEmail
      )
    : null;

  // Validate delegation hierarchy, scope containment, and permission subset via the central permission engine
  if (candidateAssignment || !isSuper) {
    if (!candidateAssignment) {
      throw new Error(
        'Bu kurum üzerinde işlem yapamazsınız: yönetici ataması için il ve kurum kapsamı belirsiz.'
      );
    }
    const knownUnitsForDelegation = resolvedTargetUnit
      ? [resolvedTargetUnit, ...baseKnownUnits.filter((u) => u.id !== resolvedTargetUnit?.id)]
      : baseKnownUnits;

    const delegationRes = canDelegateAssignment({
      callerUser: user,
      callerAdminDoc: authoritativeCallerDoc,
      targetAssignment: candidateAssignment,
      targetUnit: resolvedTargetUnit,
      activeCallerAssignmentId: options?.activeAssignmentId ?? activeAdminAssignmentIdCache,
      knownUnits: knownUnitsForDelegation,
    });
    if (!delegationRes.allowed) {
      throw new Error(delegationRes.reason || 'Bu işlem için yetkiniz bulunmuyor.');
    }

    // Extra Firestore Rules parity check when caller has top-level explicit permissions array
    if (
      !isSuper &&
      authoritativeCallerDoc &&
      Array.isArray(authoritativeCallerDoc.permissions)
    ) {
      const topCallerSet = new Set(sanitizePermissionKeys(authoritativeCallerDoc.permissions).valid);
      for (const perm of candidateAssignment.permissions) {
        if (!topCallerSet.has(perm)) {
          throw new Error(
            `Bu işlem için yetkiniz bulunmuyor: kendinizde bulunmayan "${perm}" yetkisini başka bir yöneticiye devredemezsiniz.`
          );
        }
      }
    }
  }

  const cleanName = clampString(params.name, 100, cleanEmail.split('@')[0]);
  const safeName = cleanName.length >= 2 ? cleanName : 'Kurum Admini';
  const path = `authorizedAdmins/${cleanEmail}`;
  const adminRef = doc(activeDb, 'authorizedAdmins', cleanEmail);

  try {
    await runTransaction(activeDb, async (transaction) => {
      let existingSnap;
      try {
        existingSnap = await transaction.get(adminRef);
      } catch (readErr) {
        if (!isSuper) {
          throw new Error(
            'Bu e-posta adresi üst düzey bir yöneticiye veya başka bir yetkiliye ait olduğu için değiştirilemez.'
          );
        }
        throw readErr;
      }

      const alreadyExists = existingSnap.exists();
      const existingData = alreadyExists ? (existingSnap.data() as AuthorizedAdminDoc) : null;

      if (alreadyExists && existingData && !isSuper) {
        const ownedByCaller =
          (existingData.addedByEmail || '').trim().toLowerCase() === callerEmail;
        if (!ownedByCaller) {
          throw new Error(
            'Bu işlem için yetkiniz bulunmuyor: başka bir yönetici tarafından oluşturulan kaydı değiştiremezsiniz.'
          );
        }
      }

      if (candidateAssignment) {
        let existingAssignments: AdminScopedAssignment[] = [];
        if (alreadyExists && existingData) {
          if (Array.isArray(existingData.assignments) && existingData.assignments.length > 0) {
            existingAssignments = existingData.assignments.map((a) =>
              serializeScopedAssignmentForFirestore(
                {
                  ...a,
                  tier:
                    a.tier === 'PROVINCE_ADMIN' ||
                    a.tier === 'INSTITUTION_ADMIN' ||
                    a.tier === 'GROUP_ADMIN'
                      ? a.tier
                      : 'INSTITUTION_ADMIN',
                  city: a.city || safeCity,
                },
                existingData.addedByEmail || addedByEmail
              )
            );
          } else if (existingData.city && existingData.city.toUpperCase() !== 'ALL') {
            const legacyTier: Exclude<AdminHierarchyTier, 'SUPER_ADMIN' | 'PERSONNEL'> =
              existingData.hierarchyTier &&
              (existingData.hierarchyTier === 'PROVINCE_ADMIN' ||
                existingData.hierarchyTier === 'INSTITUTION_ADMIN' ||
                existingData.hierarchyTier === 'GROUP_ADMIN')
                ? existingData.hierarchyTier
                : existingData.adminRole === 'GROUP_SUPERVISOR'
                  ? 'GROUP_ADMIN'
                  : 'INSTITUTION_ADMIN';
            existingAssignments = [
              serializeScopedAssignmentForFirestore(
                {
                  tier: legacyTier,
                  adminRole: existingData.adminRole || 'ADMIN',
                  city: existingData.city,
                  unitCode: existingData.unitCode || '',
                  institutionType: existingData.institutionType || 'ALL',
                  groupIdx:
                    legacyTier === 'GROUP_ADMIN' ? (existingData.assignedGroupIdx ?? 0) : -1,
                  permissions: Array.isArray(existingData.permissions)
                    ? existingData.permissions
                    : getConservativeLegacyPermissionsForRole(existingData.adminRole || 'ADMIN'),
                  assignedByEmail: existingData.addedByEmail || addedByEmail,
                },
                existingData.addedByEmail || addedByEmail
              ),
            ];
          }
        }

        let nextAssignments: AdminScopedAssignment[];
        if (params.replaceExistingAssignments) {
          nextAssignments = [candidateAssignment];
        } else {
          const sameIdIndex = existingAssignments.findIndex(
            (a) => a.id === candidateAssignment.id
          );
          if (sameIdIndex >= 0 && options?.rejectDuplicateAssignmentId) {
            throw new Error('Aynı atama kimliği (ID) ile mükerrer atama yapılamaz.');
          }
          const sameScopeIndex = existingAssignments.findIndex(
            (a) =>
              a.tier === candidateAssignment.tier &&
              normalizeCityKeyTR(a.city) === normalizeCityKeyTR(candidateAssignment.city) &&
              normalizeUnitCodeKey(a.unitCode) === normalizeUnitCodeKey(candidateAssignment.unitCode) &&
              a.institutionType === candidateAssignment.institutionType &&
              a.groupIdx === candidateAssignment.groupIdx
          );

          if (sameIdIndex >= 0) {
            nextAssignments = [...existingAssignments];
            nextAssignments[sameIdIndex] = candidateAssignment;
          } else if (!params.assignmentId && sameScopeIndex >= 0) {
            nextAssignments = [...existingAssignments];
            nextAssignments[sameScopeIndex] = candidateAssignment;
          } else {
            nextAssignments = [...existingAssignments, candidateAssignment];
          }
        }

        // Subordinate admins delegated by non-Super Admin are strictly limited to 1 assignment (firestore.rules line 336)
        if (!isSuper && nextAssignments.length > 1) {
          throw new Error(
            'Alt yönetici atamalarında tek atama kuralı geçerlidir; çoklu kurum ataması yalnızca Süper Yönetici tarafından yapılabilir.'
          );
        }

        if (nextAssignments.length > MAX_ADMIN_ASSIGNMENTS) {
          throw new Error(
            'Yönetici atama sınırına ulaşıldı. Bir yöneticiye en fazla 5 bağımsız atama tanımlanabilir.'
          );
        }

        const primary = nextAssignments[0];
        const primaryTier = primary.tier;
        const primaryGroupIdx = primaryTier === 'GROUP_ADMIN' ? (primary.groupIdx ?? 0) : -1;

        const structuredFields = {
          name: safeName,
          institutionType: primary.institutionType || safeInstType,
          unitCode: primary.unitCode || safeUnitCode,
          adminRole: primary.adminRole || safeRole,
          assignedGroupIdx: primaryGroupIdx,
          hierarchyTier: primaryTier,
          city: primary.city,
          permissions: primary.permissions,
          assignments: nextAssignments,
          addedByEmail: alreadyExists && existingData?.addedByEmail ? existingData.addedByEmail : addedByEmail,
          updatedAt: serverTimestamp(),
        };

        if (alreadyExists) {
          transaction.update(adminRef, structuredFields);
        } else {
          transaction.set(adminRef, {
            email: cleanEmail,
            ...structuredFields,
            createdAt: serverTimestamp(),
          });
        }
        return;
      }

      // Legacy Super Admin fallback when creating an unscoped legacy admin without city/assignments
      if (alreadyExists) {
        transaction.update(adminRef, {
          name: safeName,
          institutionType: safeInstType,
          unitCode: safeUnitCode,
          adminRole: safeRole,
          assignedGroupIdx: safeGroupIdx,
          addedByEmail: existingData?.addedByEmail || addedByEmail,
          updatedAt: serverTimestamp(),
        });
      } else {
        transaction.set(adminRef, {
          email: cleanEmail,
          name: safeName,
          institutionType: safeInstType,
          unitCode: safeUnitCode,
          adminRole: safeRole,
          assignedGroupIdx: safeGroupIdx,
          addedByEmail,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    });
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes('atama sınırına ulaşıldı') ||
        error.message.includes('tek atama kuralı') ||
        error.message.includes('mükerrer atama') ||
        error.message.includes('yetkiniz bulunmuyor') ||
        error.message.includes('değiştirilemez'))
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

/**
 * Explicit helper to add or update a single scoped assignment on `/authorizedAdmins/{email}`
 * without overwriting other existing assignments on the same administrator record.
 */
export async function upsertAdminScopedAssignmentInCloud(
  params: AddAuthorizedAdminInput,
  callerAdminDoc?: AuthorizedAdminDoc | null,
  options?: AdminMutationRuntimeOptions
): Promise<void> {
  return addAuthorizedAdminToCloud(
    {
      ...params,
      replaceExistingAssignments: false,
    },
    callerAdminDoc,
    options
  );
}

export interface RemoveAdminAssignmentOptions extends AdminMutationRuntimeOptions {
  assignmentId?: string;
  unitCode?: string;
  unitId?: string;
  groupIdx?: number;
}

/**
 * Removes either a specific scoped assignment (preserving any remaining assignments on a multi-assignment admin)
 * or the entire `/authorizedAdmins/{email}` document when the last assignment is removed (or full removal is requested).
 */
export async function removeAuthorizedAdminFromCloud(
  email: string,
  callerAdminDoc?: AuthorizedAdminDoc | null,
  options?: RemoveAdminAssignmentOptions
): Promise<void> {
  const activeDb = getActiveDb();
  const user = getActiveCloudAuthUser(options?.user);
  if (!user || !user.email || user.emailVerified === false) {
    throw new Error('Bu işlem için doğrulanmış yönetici oturumu gereklidir.');
  }

  const callerEmail = (user.email || '').trim().toLowerCase();
  const isSuper = isVerifiedSuperAdminUser(user);
  const cleanEmail = (email || '').trim().toLowerCase();

  if (!isSuper && (cleanEmail === SUPER_ADMIN_EMAIL || cleanEmail === callerEmail)) {
    throw new Error('Bu işlem için yetkiniz bulunmuyor: kendi yetkinizi veya Süper Yönetici kaydını silemezsiniz.');
  }

  const authoritativeCallerDoc = await resolveCallerAdminDocForWrite(activeDb, user, callerAdminDoc);
  const baseKnownUnits = options?.knownUnits ?? cachedLoadedUnits;

  if (!isSuper) {
    const canManage = canManageSubordinateAdmins(false, authoritativeCallerDoc, {
      user,
      activeAssignmentId: options?.activeAssignmentId,
      knownUnits: baseKnownUnits,
    });
    if (!canManage) {
      throw new Error('Bu işlem için yetkiniz bulunmuyor: yönetici yetkisi kaldırma izniniz yok.');
    }
  }

  const path = `authorizedAdmins/${cleanEmail}`;
  const adminRef = doc(activeDb, 'authorizedAdmins', cleanEmail);
  const targetAssignmentId = (options?.assignmentId || '').trim();
  const targetUnitCode = sanitizeUnitCode(options?.unitCode || '');
  const targetUnitId = (options?.unitId || '').trim();
  const hasSpecificAssignmentFilter = Boolean(
    targetAssignmentId || targetUnitCode || targetUnitId || options?.groupIdx !== undefined
  );

  try {
    await runTransaction(activeDb, async (transaction) => {
      const snap = await transaction.get(adminRef);
      if (!snap.exists()) {
        return;
      }
      const existingData = snap.data() as AuthorizedAdminDoc;

      if (!isSuper) {
        const ownedByCaller =
          (existingData.addedByEmail || '').trim().toLowerCase() === callerEmail;
        if (!ownedByCaller) {
          throw new Error(
            'Bu işlem için yetkiniz bulunmuyor: başka bir yönetici tarafından oluşturulan kaydı silemezsiniz.'
          );
        }
      }

      const existingAssignments = Array.isArray(existingData.assignments)
        ? existingData.assignments.map((a) =>
            serializeScopedAssignmentForFirestore(
              {
                ...a,
                tier:
                  a.tier === 'PROVINCE_ADMIN' ||
                  a.tier === 'INSTITUTION_ADMIN' ||
                  a.tier === 'GROUP_ADMIN'
                    ? a.tier
                    : 'INSTITUTION_ADMIN',
                city: a.city || existingData.city || 'Kütahya',
              },
              existingData.addedByEmail || callerEmail
            )
          )
        : [];

      if (hasSpecificAssignmentFilter && existingAssignments.length > 0) {
        const remaining = existingAssignments.filter((a) => {
          if (targetAssignmentId && a.id === targetAssignmentId) {
            return false;
          }
          if (
            !targetAssignmentId &&
            targetUnitId &&
            a.unitId === targetUnitId &&
            (options?.groupIdx === undefined || a.groupIdx === options.groupIdx)
          ) {
            return false;
          }
          if (
            !targetAssignmentId &&
            !targetUnitId &&
            targetUnitCode &&
            normalizeUnitCodeKey(a.unitCode) === normalizeUnitCodeKey(targetUnitCode) &&
            (options?.groupIdx === undefined || a.groupIdx === options.groupIdx)
          ) {
            return false;
          }
          return true;
        });

        if (remaining.length === existingAssignments.length) {
          throw new Error('Silinmek istenen yönetici ataması bulunamadı.');
        }

        // Verify caller has delegation authority over the removed assignment(s)
        if (!isSuper) {
          const removedList = existingAssignments.filter((a) => !remaining.includes(a));
          for (const rem of removedList) {
            const check = canDelegateAssignment({
              callerUser: user,
              callerAdminDoc: authoritativeCallerDoc,
              targetAssignment: rem,
              activeCallerAssignmentId: options?.activeAssignmentId ?? activeAdminAssignmentIdCache,
              knownUnits: baseKnownUnits,
            });
            if (!check.allowed) {
              throw new Error(check.reason || 'Bu işlem için yetkiniz bulunmuyor.');
            }
          }
        }

        if (remaining.length > 0) {
          const primary = remaining[0];
          transaction.update(adminRef, {
            institutionType: primary.institutionType || 'ALL',
            unitCode: primary.unitCode || '',
            adminRole: primary.adminRole || 'ADMIN',
            assignedGroupIdx: primary.tier === 'GROUP_ADMIN' ? (primary.groupIdx ?? 0) : -1,
            hierarchyTier: primary.tier,
            city: primary.city,
            permissions: primary.permissions,
            assignments: remaining,
            updatedAt: serverTimestamp(),
          });
          return;
        }
      }

      // Full document removal when no remaining assignments exist or full deletion was requested
      if (!isSuper && existingAssignments.length > 0) {
        for (const assign of existingAssignments) {
          const check = canDelegateAssignment({
            callerUser: user,
            callerAdminDoc: authoritativeCallerDoc,
            targetAssignment: assign,
            activeCallerAssignmentId: options?.activeAssignmentId ?? activeAdminAssignmentIdCache,
            knownUnits: baseKnownUnits,
          });
          if (!check.allowed) {
            throw new Error(check.reason || 'Bu işlem için yetkiniz bulunmuyor.');
          }
        }
      }

      transaction.delete(adminRef);
    });
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes('yetkiniz bulunmuyor') ||
        error.message.includes('silemezsiniz') ||
        error.message.includes('bulunamadı'))
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

/**
 * Explicit helper to remove a single scoped assignment from a multi-assignment admin
 * while preserving their remaining assignments (or deleting the doc if it was their last assignment).
 */
export async function removeAdminScopedAssignmentFromCloud(
  params: {
    email: string;
    assignmentId?: string;
    unitCode?: string;
    unitId?: string;
    groupIdx?: number;
  },
  callerAdminDoc?: AuthorizedAdminDoc | null,
  options?: AdminMutationRuntimeOptions
): Promise<void> {
  return removeAuthorizedAdminFromCloud(params.email, callerAdminDoc, {
    ...options,
    assignmentId: params.assignmentId,
    unitCode: params.unitCode,
    unitId: params.unitId,
    groupIdx: params.groupIdx,
  });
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


