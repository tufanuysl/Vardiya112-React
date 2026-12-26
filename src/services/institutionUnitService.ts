import { gsSlotGroup, needsPartnerGs, openGsSlots, signedOutsideGsStage } from '../utils/swapSupervisors';
import { activeAdminSession, type AdminSession } from '../utils/adminSession';
import { writeApprovedRoster } from './approvedRoster';
import { confirmSigner, resolveSigner, withParaf, writeParaf } from './paraf';
import { directStage, DIRECT_LABEL } from '../utils/directApproval';
import { isGenericGroupLabel, resolveSlotPersonnelList, buildPersonLockKey } from '../utils/rosterIdentity';
export { isGenericGroupLabel, resolveSlotPersonnelList, buildPersonLockKey };
import {
  orderBy, limit, type Transaction,
  collection,
  deleteDoc as clouddeleteDoc,
  doc,
  Firestore,
  getDoc,
  getDocs,
  getDocsFromServer,
  onSnapshot,
  query,
  runTransaction as cloudrunTransaction,
  serverTimestamp,
  setDoc as cloudsetDoc,
  updateDoc as cloudupdateDoc,
  where,
  writeBatch as cloudwriteBatch,
  type Query,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError as rawHandleFirestoreError, OperationType } from '../firebase';
import {
  AdminAuthorityRole,
  AdminHierarchyTier,
  AdminPermissionKey,
  AdminScopedAssignment,
  ApproveManualPersonnelLinkInput,
  AppRoleMode,
  AppSettings,
  AppThemeId,
  AuthorizedAdminDoc,
  ConsumePersonnelInvitationInput,
  CreatePersonnelInvitationInput,
  CreatePersonnelInvitationResult,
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
  LinkPersonnelAccountInput,
  LinkPersonnelAccountResult,
  ManualLinkApprovalDoc,
  NoteItem,
  PersonnelConsistencyCheckResult,
  PersonnelDirectoryDoc,
  PersonnelInvitationDoc,
  ProfileVerificationStatus,
  RefRecord,
  RosterNotePrivateDetailDoc,
  RosterRecordType,
  UnitAnnouncementDoc,
  UnitLeaveRequestDoc,
  UnitProfileLockDoc,
  UnitRosterNoteDoc,
  UnitTableMetaDoc,
  UserCloudProfileDoc,
} from '../types';
import {
  deletePrivateAttachmentFromStorage,
  uploadPrivateAttachmentToStorage,
} from './privateAttachmentService';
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
  isRootSuperAdminEmail,
  isSuperAdminEmail,
  canonicalCity,
  normalizeCityKeyTR,
  normalizeUnitCodeKey,
  PermissibleAuthUser,
  resolveEffectivePermissions,
  ROOT_SUPER_ADMIN_EMAIL,
  sanitizePermissionKeys,
} from '../utils/adminPermissions';
import {
  generateVerificationCode,
  findPersonGroupIndicesInRoster,
  getRequestStageMeta, isLeaveRequestPendingStatus } from '../utils/approvalWorkflow';
import {
  advanceSecuritySlot,
  getSecurityCycleOrder,
  getTechnicalCycleOrder,
  getTechnicalShiftGroupCount,
  isPersonBasedInstitutionUnit,
  isSamePersonNameTR,
  verifyGoogleAccountMatchesPerson,
} from '../shiftEngine';

export const KUTAHYA_TECHNICAL_DEFAULT_STAFF = [
  '1. Teknik Personel',
  '2. Teknik Personel',
  '3. Teknik Personel',
  '4. Teknik Personel',
  '5. Teknik Personel',
] as const;

export const KUTAHYA_TECHNICAL_DEFAULT_REF = {
  refDate: '2026-12-01',
  refGroupIdx: 3,
  refType: 'GUNDUZ' as const,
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
    unitSupervisorName:
      typeof data.unitSupervisorName === 'string' ? data.unitSupervisorName.trim() : '',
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
  return isSuperAdminEmail(email);
}

// ============================================================================
// CENTRAL PERMISSION ENGINE RUNTIME & TEST CONTEXT
// ============================================================================
let cachedLoadedUnits: InstitutionUnitDoc[] = [];
const cachedUnitsListeners = new Set<() => void>();
let activeAdminAssignmentIdCache: string | null = null;
// Root panel actions use the actor's own Firebase account. Personnel previews stay locked.
let previewLocked = false;
let rootPanelSession: AdminSession | null = null;
export class PreviewReadOnlyError extends Error {}

export function setPreviewReadOnly(value: boolean, session: AdminSession | null = null) {
  previewLocked = value;
  rootPanelSession = value ? session : null;
}
export function isPreviewReadOnlyLocked(): boolean {
  return Boolean(
    previewLocked &&
      !activeAdminSession(
        rootPanelSession,
        auth.currentUser,
        rootPanelSession?.unitId,
        rootPanelSession?.email
      )
  );
}
function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  if (
    error instanceof PreviewReadOnlyError ||
    (error instanceof Error && error.message.includes('Önizleme salt okunur'))
  ) {
    throw error;
  }
  return rawHandleFirestoreError(error, operationType, path);
}
function assertPreviewWritable() {
  if (isPreviewReadOnlyLocked()) {
    throw new PreviewReadOnlyError('Önizleme salt okunur. İşlem için geçerli bir vekâlet oturumu açın.');
  }
}
function guardPreview<T extends (...args: any[])=>any>(write:T):T {
  return ((...args:Parameters<T>)=>{
    assertPreviewWritable();
    return write(...args);
  }) as T;
}
const runTransaction=guardPreview(cloudrunTransaction);
const writeBatch=guardPreview(cloudwriteBatch);
const setDoc=guardPreview(cloudsetDoc);
const deleteDoc=guardPreview(clouddeleteDoc);
const updateDoc=guardPreview(cloudupdateDoc);

let runtimeTestDbOverride: Firestore | null = null;
let runtimeTestUserOverride: (PermissibleAuthUser & { displayName?: string | null }) | null | undefined = undefined;

export function setCachedLoadedUnitsForPermissions(units: ReadonlyArray<InstitutionUnitDoc>): void {
  cachedLoadedUnits = Array.isArray(units) ? [...units] : [];
  for (const listener of cachedUnitsListeners) {
    try {
      listener();
    } catch {
      // Non-fatal listener callback error
    }
  }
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

function resolveRequestedAssignmentId(explicitAssignmentId?: string | null): string | null {
  if (explicitAssignmentId !== undefined) {
    const trimmed = (explicitAssignmentId || '').trim();
    return trimmed || null;
  }
  return activeAdminAssignmentIdCache;
}

export function setServiceRuntimeTestContext(ctx: {
  db?: Firestore | null;
  user?: (PermissibleAuthUser & { displayName?: string | null }) | null | undefined;
  currentUser?: (PermissibleAuthUser & { displayName?: string | null }) | null | undefined;
  knownUnits?: ReadonlyArray<InstitutionUnitDoc>;
  activeAssignmentId?: string | null;
} | null): void {
  const isProdRuntime =
    (typeof import.meta !== 'undefined' &&
      Boolean((import.meta as unknown as { env?: { PROD?: boolean } }).env?.PROD)) ||
    (typeof process !== 'undefined' && process.env?.NODE_ENV === 'production');
  if (isProdRuntime && ctx !== null) {
    throw new Error('FORBIDDEN: Service runtime test context cannot be enabled in production.');
  }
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
    if (activeUser && isSuperAdminEmail(liveEmail)) {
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
  const requestedAssignId = resolveRequestedAssignmentId(options?.activeAssignmentId);

  const primaryRes = resolveEffectivePermissions({
    user,
    adminDoc: myAdminDoc,
    activeAssignmentId: requestedAssignId,
    knownUnits,
  });

  if (primaryRes.isSuperAdmin) return true;
  if (
    primaryRes.hierarchyTier !== 'GROUP_ADMIN' &&
    primaryRes.canAccessAdminPanel &&
    primaryRes.effectivePermissions.includes('admin.panel.access')
  ) {
    return true;
  }

  // If no explicit activeAssignmentId was forced, check if ANY non-GROUP_ADMIN valid assignment on a multi-assignment doc grants admin.panel.access
  if (!requestedAssignId && myAdminDoc) {
    const normalized = normalizeAuthorizedAdminDoc(myAdminDoc, knownUnits);
    if (!normalized.needsReview && normalized.assignments.length > 1) {
      for (const assign of normalized.assignments) {
        if (assign.tier === 'GROUP_ADMIN') continue;
        const res = resolveEffectivePermissions({
          user,
          adminDoc: myAdminDoc,
          activeAssignmentId: assign.id,
          knownUnits,
        });
        if (
          res.hierarchyTier !== 'GROUP_ADMIN' &&
          res.canAccessAdminPanel &&
          res.effectivePermissions.includes('admin.panel.access')
        ) {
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
    return (
      virtualRes.hierarchyTier !== 'GROUP_ADMIN' &&
      virtualRes.canAccessAdminPanel &&
      virtualRes.effectivePermissions.includes('admin.panel.access')
    );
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
    activeAssignmentId: resolveRequestedAssignmentId(options?.activeAssignmentId),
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
    activeAssignmentId: resolveRequestedAssignmentId(options?.activeAssignmentId),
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
  const requestedAssignId = resolveRequestedAssignmentId(options?.activeAssignmentId);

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

  if (!requestedAssignId && myAdminDoc) {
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

  const requestedAssignId = resolveRequestedAssignmentId(options?.activeAssignmentId);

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
  if (!requestedAssignId && primaryRes.matchedAssignments.length > 1) {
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


/**
 * Resolves the personnel list for a group/shift slot across any institution.
 * - If `groupMembersRaw` has explicit names, returns them.
 * - If `groupMembersRaw` is empty and `groupName` is a direct personnel name (not a generic "1. Grup" label),
 *   returns `[groupName.trim()]` so 1-person-per-shift institutions work seamlessly whether the user writes
 *   the personnel name in the group title or in the member field.
 */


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
let unitCityScope: string[] | null = null;

/** İl ayrımı açıkken yalnız bu illerin birimleri istenir; kurallar da ötekileri vermez. `null`: hepsi. */
export function setUnitCityScope(cities: string[] | null): void {
  unitCityScope = cities;
}

function unitListQueries(activeDb: Firestore, cities = unitCityScope) {
  const units = collection(activeDb, 'units');
  return cities
    ? cities.map((city) => query(units, where('city', '==', city)))
    : [query(units, where('numGroups', '>=', 2), where('numGroups', '<=', 10))];
}

export function subscribeToAllUnits(
  onUnits: (units: InstitutionUnitDoc[], fromCache: boolean) => void,
  onError?: (err: unknown) => void
): () => void {
  const parts = unitListQueries(getActiveDb()).map(() => null as { units: InstitutionUnitDoc[]; fromCache: boolean } | null);
  const stops = unitListQueries(getActiveDb()).map((q, index) =>
    subscribeToUnitList(
      q,
      (units, fromCache) => {
        parts[index] = { units, fromCache };
        if (parts.some((p) => !p)) return;
        const all = parts.length === 1 ? units : parts.flatMap((p) => p!.units);
        setCachedLoadedUnitsForPermissions(all);
        onUnits(all, parts.some((p) => p!.fromCache));
      },
      onError
    )
  );
  return () => stops.forEach((stop) => stop());
}

function subscribeToUnitList(
  q: Query,
  onUnits: (units: InstitutionUnitDoc[], fromCache: boolean) => void,
  onError?: (err: unknown) => void
): () => void {
  const path = 'units';
  let list: InstitutionUnitDoc[] | null = null;
  return onSnapshot(
    q,
    // Önbellekteki liste sunucudakiyle aynıysa onay yalnız üstveri olarak gelir; erişim durumu buna bakar.
    { includeMetadataChanges: true },
    (snapshot) => {
      if (list && snapshot.docChanges().length === 0) {
        onUnits(list, snapshot.metadata.fromCache);
        return;
      }
      const next: InstitutionUnitDoc[] = [];
      snapshot.forEach((docSnap) => {
        const data = docSnap.data() as Omit<InstitutionUnitDoc, 'id'>;
        if (isRemovedExternalInstitutionType(data.institutionType)) return;
        next.push(normalizeInstitutionUnitDoc(data, docSnap.id));
      });
      list = next;
      onUnits(next, snapshot.metadata.fromCache);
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
export async function fetchAllUnitsFromServer(cities?: string[]): Promise<InstitutionUnitDoc[]> {
  const path = 'units';
  try {
    const snapshots = await Promise.all(unitListQueries(getActiveDb(), cities).map((q) => getDocsFromServer(q)));
    const list: InstitutionUnitDoc[] = [];
    snapshots.flatMap((snapshot) => snapshot.docs).forEach((docSnap) => {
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

const SAFE_PUBLIC_ROSTER_LABELS = new Set<string>([
  '',
  'izin / rapor',
  'izin/rapor',
  'izinli',
  'idari izin',
  'ücretsiz izin',
  'ucretsiz izin',
  'yıllık izin',
  'yillik izin',
  'nöbet değişimi',
  'nobet degisimi',
  'icap nöbeti',
  'icap nöbeti (s)',
  'icap nöbeti (a)',
  '24 saat nöbet',
  '24 saat nöbet (tam gün)',
  'ek nöbet',
  'manuel sabah (s) nöbeti',
  'manuel akşam (a) nöbeti',
  'toplu sabah (s) nöbeti',
  'toplu akşam (a) nöbeti',
  'toplu 24 saat nöbet',
  'yönetici tarafından boşa çıkarıldı',
  'toplu boşa çıkarıldı',
  'nöbet boşa çıkarma',
  'görevlendirme',
  'not',
  'diğer',
  'diger',
]);

/**
 * Strips free-text personal excuse descriptions or medical explanations before writing
 * to the publicly readable `/units/{unitId}/rosterNotes` shift-marker collection.
 * Preserves only generic operational shift labels needed by `shiftEngine.ts` and the
 * general monthly shift table.
 */
export function sanitizePublicRosterNoteDesc(
  type: RosterRecordType,
  rawDesc?: string | null
): string {
  const clean = (rawDesc || '').trim();
  if (!clean) return '';
  const lower = clean.toLocaleLowerCase('tr-TR');
  if (SAFE_PUBLIC_ROSTER_LABELS.has(lower)) {
    return clampString(clean, 80, '');
  }
  if (type === 'İzin / Rapor') {
    if (lower.includes('idari') || lower.includes('i̇dari')) return 'İdari İzin';
    if (lower.includes('ücretsiz') || lower.includes('ucretsiz')) return 'Ücretsiz İzin';
    // Rapor sağlık verisidir (KVKK m.6): ortak çizelgeye yazılmaz, korumalı ayrıntı kaydında kalır.
    return 'İzinli';
  }
  if (type === 'Nöbet Değişimi') return 'Nöbet Değişimi';
  if (type === 'İcap Nöbeti') return 'İcap Nöbeti';
  if (type === 'Nöbet Boşa Çıkarma') return 'Nöbet Boşa Çıkarma';
  if (type === 'Ek Nöbet') return 'Ek Nöbet';
  if (type === '24 Saat Nöbet') return '24 Saat Nöbet';
  if (type === 'Görevlendirme') return 'Görevlendirme';
  return 'Not';
}

/**
 * Determines whether a roster record contains sensitive personal excuse details or attachments
 * that must be stored in the protected `/units/{unitId}/rosterNoteDetails` collection.
 */
export function hasSensitiveRosterNoteContent(params: {
  type: RosterRecordType;
  desc?: string | null;
  attachmentDataUrl?: string | null;
  attachmentStoragePath?: string | null;
}): boolean {
  if ((params.attachmentDataUrl || '').trim()) return true;
  if ((params.attachmentStoragePath || '').trim()) return true;
  const raw = (params.desc || '').trim();
  if (!raw) return false;
  const publicLabel = sanitizePublicRosterNoteDesc(params.type, raw);
  return raw.toLocaleLowerCase('tr-TR') !== publicLabel.toLocaleLowerCase('tr-TR');
}

export function resolveViewerPrivateQueryScope(params: {
  unitId: string;
  unit?: InstitutionUnitDoc | null;
  user?: (PermissibleAuthUser & { displayName?: string | null }) | null;
  myAdminDoc?: AuthorizedAdminDoc | null;
  isSuperAdmin?: boolean;
  activeAssignmentId?: string | null;
  knownUnits?: ReadonlyArray<InstitutionUnitDoc>;
  requiredPerms: AdminPermissionKey[];
}): { mode: 'none' | 'unit_admin' | 'group_admin' | 'self'; groupIdx?: number; groupIdxs?: number[]; uid?: string } {
  const user = params.user;
  if (!user || !user.uid) {
    return { mode: 'none' };
  }
  if (params.isSuperAdmin || isVerifiedSuperAdminUser(user)) {
    return { mode: 'unit_admin', uid: user.uid };
  }
  const baseKnownUnits = params.knownUnits ?? cachedLoadedUnits;
  const targetUnit =
    params.unit || baseKnownUnits.find((u) => u.id === params.unitId) || null;
  if (params.myAdminDoc && targetUnit) {
    const knownUnitsForScope = baseKnownUnits.some((u) => u.id === targetUnit.id)
      ? baseKnownUnits
      : [targetUnit, ...baseKnownUnits];
    const requestedAssignId = resolveRequestedAssignmentId(params.activeAssignmentId);
    const unitWideAllowed = canAdminManageUnit(targetUnit, params.myAdminDoc, false, {
      user,
      activeAssignmentId: requestedAssignId,
      knownUnits: knownUnitsForScope,
      requiredPermission: params.requiredPerms,
    });
    if (unitWideAllowed) {
      const resolved = resolveEffectivePermissions({
        user,
        adminDoc: params.myAdminDoc,
        targetUnit,
        activeAssignmentId: requestedAssignId,
        knownUnits: knownUnitsForScope,
      });
      const expandGroupsForUnit = (groups: number[]): number[] => {
        if (!isPersonBasedInstitutionUnit(targetUnit)) return groups;
        const count = Math.max(1, targetUnit.numGroups || 1);
        return Array.from({ length: count }, (_, idx) => idx);
      };
      if (
        resolved.effectiveTier === 'GROUP_ADMIN' &&
        resolved.matchedAssignment &&
        isValidGroupIndex(resolved.matchedAssignment.groupIdx, targetUnit.numGroups)
      ) {
        const groupIdxs = expandGroupsForUnit([resolved.matchedAssignment.groupIdx]);
        return {
          mode: 'group_admin',
          groupIdx: groupIdxs[0],
          groupIdxs,
          uid: user.uid,
        };
      }
      if (
        resolved.effectiveTier === 'GROUP_ADMIN' &&
        typeof params.myAdminDoc.assignedGroupIdx === 'number' &&
        isValidGroupIndex(params.myAdminDoc.assignedGroupIdx, targetUnit.numGroups)
      ) {
        const groupIdxs = expandGroupsForUnit([params.myAdminDoc.assignedGroupIdx]);
        return {
          mode: 'group_admin',
          groupIdx: groupIdxs[0],
          groupIdxs,
          uid: user.uid,
        };
      }
      return { mode: 'unit_admin', uid: user.uid };
    }
    // Check group-specific access across all supervised groups if caller is a GROUP_ADMIN
    const candidateGroupIdxs = new Set<number>();
    if (
      typeof params.myAdminDoc.assignedGroupIdx === 'number' &&
      isValidGroupIndex(params.myAdminDoc.assignedGroupIdx, targetUnit.numGroups)
    ) {
      candidateGroupIdxs.add(params.myAdminDoc.assignedGroupIdx);
    }
    for (const a of params.myAdminDoc.assignments || []) {
      if (a.tier === 'GROUP_ADMIN' && isValidGroupIndex(a.groupIdx, targetUnit.numGroups)) {
        candidateGroupIdxs.add(a.groupIdx);
      }
    }
    const normalizedForCandidates = normalizeAuthorizedAdminDoc(
      params.myAdminDoc,
      knownUnitsForScope
    );
    for (const a of normalizedForCandidates.effectiveAssignments) {
      if (a.tier === 'GROUP_ADMIN' && isValidGroupIndex(a.groupIdx, targetUnit.numGroups)) {
        candidateGroupIdxs.add(a.groupIdx);
      }
    }
    const allowedGroups: number[] = [];
    for (const gIdx of candidateGroupIdxs) {
      const groupAllowed = canAdminManageUnit(targetUnit, params.myAdminDoc, false, {
        user,
        activeAssignmentId: requestedAssignId,
        knownUnits: knownUnitsForScope,
        requiredPermission: params.requiredPerms,
        targetGroupIdx: gIdx,
      });
      if (groupAllowed) {
        allowedGroups.push(gIdx);
      }
    }
    if (allowedGroups.length > 0) {
      allowedGroups.sort((a, b) => a - b);
      const effectiveGroups = isPersonBasedInstitutionUnit(targetUnit)
        ? Array.from({ length: Math.max(1, targetUnit.numGroups || 1) }, (_, idx) => idx)
        : allowedGroups;
      return {
        mode: 'group_admin',
        groupIdx: effectiveGroups[0],
        groupIdxs: effectiveGroups,
        uid: user.uid,
      };
    }
  }
  return { mode: 'self', uid: user.uid };
}

/**
 * Merges authorized private roster note details into public shift markers in memory.
 * Unauthorized/unauthenticated viewers never receive private excuse text or report photos.
 */
export function mergeRosterNotesWithPrivateDetails(
  publicNotes: UnitRosterNoteDoc[],
  privateDetails: RosterNotePrivateDetailDoc[],
  isSignedInViewer: boolean
): UnitRosterNoteDoc[] {
  const detailsByNoteId = new Map<string, RosterNotePrivateDetailDoc>();
  for (const det of privateDetails) {
    detailsByNoteId.set(det.noteId || det.id, det);
  }
  return publicNotes.map((note) => {
    const priv = detailsByNoteId.get(note.id);
    if (priv) {
      return {
        ...note,
        desc: priv.privateDesc || note.desc,
        ownerUid: priv.ownerUid || note.ownerUid,
        hasPrivateDetail: true,
        attachmentStoragePath: priv.attachmentStoragePath || note.attachmentStoragePath,
        attachmentName: priv.attachmentName || note.attachmentName,
        attachmentType: priv.attachmentType || note.attachmentType,
        attachmentDataUrl: priv.attachmentDataUrl || note.attachmentDataUrl,
      };
    }
    if (!isSignedInViewer) {
      // Defensive client-side redaction for legacy pre-migration records when unauthenticated
      return {
        ...note,
        desc: sanitizePublicRosterNoteDesc(note.type, note.desc),
        attachmentName: undefined,
        attachmentType: undefined,
        attachmentDataUrl: undefined,
        attachmentStoragePath: undefined,
      };
    }
    return note;
  });
}

function getScopeSignature(scope: {
  mode: 'none' | 'unit_admin' | 'group_admin' | 'self';
  groupIdx?: number;
  groupIdxs?: number[];
  uid?: string;
}): string {
  if (scope.mode === 'group_admin') {
    const groups =
      scope.groupIdxs && scope.groupIdxs.length > 0
        ? scope.groupIdxs
        : typeof scope.groupIdx === 'number'
          ? [scope.groupIdx]
          : [];
    return `group_admin:${groups.join(',')}:${scope.uid || ''}`;
  }
  return `${scope.mode}:${scope.uid || ''}`;
}

/**
 * Subscribes to a single InstitutionUnit document, its sanitized `/rosterNotes` shift markers,
 * and (ONLY when signed in with verified scope) protected `/rosterNoteDetails`, `/leaveRequests`,
 * `/personnelDirectory`, `/profileLocks`, and `/announcements`.
 */
export function subscribeToActiveUnit(
  unitId: string,
  onUnitChange: (unit: InstitutionUnitDoc | null) => void,
  onNotesChange: (notes: UnitRosterNoteDoc[]) => void,
  onLeaveRequestsChange?: (requests: UnitLeaveRequestDoc[]) => void,
  onProfileLocksChange?: (locks: UnitProfileLockDoc[]) => void,
  onAnnouncementsChange?: (announcements: UnitAnnouncementDoc[]) => void,
  viewerContext?: {
    user?: (PermissibleAuthUser & { displayName?: string | null }) | null;
    myAdminDoc?: AuthorizedAdminDoc | null;
    isSuperAdmin?: boolean;
    activeAssignmentId?: string | null;
    onLeaveReadError?: (message: string) => void;
    onPersonnelDirectoryChange?: (records: PersonnelDirectoryDoc[]) => void;
  }
): () => void {
  const activeDb = getActiveDb();
  const activeUser = getActiveCloudAuthUser(viewerContext?.user);
  const unitPath = `units/${unitId}`;
  const notesPath = `units/${unitId}/rosterNotes`;
  const detailsPath = `units/${unitId}/rosterNoteDetails`;
  const directoryPath = `units/${unitId}/personnelDirectory`;
  const reqsPath = `units/${unitId}/leaveRequests`;
  const locksPath = `units/${unitId}/profileLocks`;
  const annsPath = `units/${unitId}/announcements`;

  let latestPublicNotes: UnitRosterNoteDoc[] = [];
  let latestPrivateDetails: RosterNotePrivateDetailDoc[] = [];
  let resolvedUnitForScope: InstitutionUnitDoc | null =
    cachedLoadedUnits.find((u) => u.id === unitId) || null;
  let disposed = false;

  const emitMergedNotes = () => {
    const merged = mergeRosterNotesWithPrivateDetails(
      latestPublicNotes,
      latestPrivateDetails,
      Boolean(activeUser?.uid)
    );
    onNotesChange(merged);
  };

  // Scoped subscription to protected `/units/{unitId}/rosterNoteDetails`
  let unsubPrivateDetails = () => {};
  let privateDetailsScopeSig = '';
  let privateDetailsPermissionBlocked = false;

  const syncPrivateDetailsSubscription = (forceAttach = false) => {
    if (disposed || privateDetailsPermissionBlocked) return;
    if (!forceAttach && !latestPublicNotes.some((n) => n.hasPrivateDetail === true)) {
      return;
    }
    const detailsScope = resolveViewerPrivateQueryScope({
      unitId,
      unit: resolvedUnitForScope,
      user: activeUser,
      myAdminDoc: viewerContext?.myAdminDoc,
      isSuperAdmin: viewerContext?.isSuperAdmin,
      activeAssignmentId: viewerContext?.activeAssignmentId,
      requiredPerms: [
        'report.view',
        'leave.view',
        'shift.view',
        'shift.edit',
        'leave.approve_gs',
        'leave.approve_bureau',
        'leave.approve_director',
        'leave.approve',
      ],
    });
    const nextSig = getScopeSignature(detailsScope);
    if (nextSig === privateDetailsScopeSig) return;
    privateDetailsScopeSig = nextSig;
    unsubPrivateDetails();
    unsubPrivateDetails = () => {};

    if (detailsScope.mode === 'none') {
      latestPrivateDetails = [];
      emitMergedNotes();
      return;
    }

    if (detailsScope.mode === 'group_admin') {
      const targetGroups =
        detailsScope.groupIdxs && detailsScope.groupIdxs.length > 0
          ? detailsScope.groupIdxs
          : typeof detailsScope.groupIdx === 'number'
            ? [detailsScope.groupIdx]
            : [];
      const perGroupLists = new Map<number, RosterNotePrivateDetailDoc[]>();
      const emitGroupedDetails = () => {
        const byId = new Map<string, RosterNotePrivateDetailDoc>();
        for (const grpList of perGroupLists.values()) {
          for (const d of grpList) byId.set(d.id, d);
        }
        latestPrivateDetails = Array.from(byId.values());
        emitMergedNotes();
      };
      const unsubs = targetGroups.map((gIdx) =>
        onSnapshot(
          query(
            collection(activeDb, 'units', unitId, 'rosterNoteDetails'),
            where('unitId', '==', unitId),
            where('groupIdx', '==', gIdx)
          ),
          (snap) => {
            const list: RosterNotePrivateDetailDoc[] = [];
            snap.forEach((d) => {
              const data = d.data() as Omit<RosterNotePrivateDetailDoc, 'id'>;
              list.push({ ...data, id: d.id });
            });
            perGroupLists.set(gIdx, list);
            emitGroupedDetails();
          },
          (error) => {
            const code = (error as { code?: string })?.code || '';
            const msg = error instanceof Error ? error.message : String(error);
            if (code === 'permission-denied' || msg.includes('Missing or insufficient permissions')) {
              privateDetailsPermissionBlocked = true;
              console.warn(`[Vardiya112] ${detailsPath} erişimi henüz aktif değil veya kapsam dışı.`);
            } else {
              try {
                handleFirestoreError(error, OperationType.LIST, detailsPath);
              } catch {
                // Non-fatal fallback when viewer lacks private access
              }
            }
            perGroupLists.set(gIdx, []);
            emitGroupedDetails();
          }
        )
      );
      unsubPrivateDetails = () => {
        for (const u of unsubs) u();
      };
      return;
    }

    const detailsQuery =
      detailsScope.mode === 'unit_admin'
        ? query(
            collection(activeDb, 'units', unitId, 'rosterNoteDetails'),
            where('unitId', '==', unitId)
          )
        : query(
            collection(activeDb, 'units', unitId, 'rosterNoteDetails'),
            where('unitId', '==', unitId),
            where('ownerUid', '==', detailsScope.uid || '')
          );

    unsubPrivateDetails = onSnapshot(
      detailsQuery,
      (snap) => {
        const list: RosterNotePrivateDetailDoc[] = [];
        snap.forEach((d) => {
          const data = d.data() as Omit<RosterNotePrivateDetailDoc, 'id'>;
          list.push({ ...data, id: d.id });
        });
        latestPrivateDetails = list;
        emitMergedNotes();
      },
      (error) => {
        const code = (error as { code?: string })?.code || '';
        const msg = error instanceof Error ? error.message : String(error);
        if (code === 'permission-denied' || msg.includes('Missing or insufficient permissions')) {
          privateDetailsPermissionBlocked = true;
          console.warn(`[Vardiya112] ${detailsPath} erişimi henüz aktif değil veya kapsam dışı.`);
        } else {
          try {
            handleFirestoreError(error, OperationType.LIST, detailsPath);
          } catch {
            // Non-fatal fallback when viewer lacks private access
          }
        }
        latestPrivateDetails = [];
        emitMergedNotes();
      }
    );
  };

  // Scoped subscription to protected `/units/{unitId}/personnelDirectory` (when requested by caller)
  let unsubDirectory = () => {};
  let directoryScopeSig = '';
  const syncDirectorySubscription = () => {
    if (disposed || !viewerContext?.onPersonnelDirectoryChange) return;
    const onDir = viewerContext.onPersonnelDirectoryChange;
    const dirScope = resolveViewerPrivateQueryScope({
      unitId,
      unit: resolvedUnitForScope,
      user: activeUser,
      myAdminDoc: viewerContext?.myAdminDoc,
      isSuperAdmin: viewerContext?.isSuperAdmin,
      activeAssignmentId: viewerContext?.activeAssignmentId,
      requiredPerms: [
        'personnel.view',
        'personnel.edit',
        'personnel.create',
        'shift.view',
        'group.view',
        'institution.view',
      ],
    });
    const nextSig = getScopeSignature(dirScope);
    if (nextSig === directoryScopeSig) return;
    directoryScopeSig = nextSig;
    unsubDirectory();
    unsubDirectory = () => {};

    if (dirScope.mode === 'none') {
      onDir([]);
      return;
    }

    if (dirScope.mode === 'group_admin') {
      const targetGroups =
        dirScope.groupIdxs && dirScope.groupIdxs.length > 0
          ? dirScope.groupIdxs
          : typeof dirScope.groupIdx === 'number'
            ? [dirScope.groupIdx]
            : [];
      const perGroupLists = new Map<number, PersonnelDirectoryDoc[]>();
      const emitMergedDir = () => {
        const byId = new Map<string, PersonnelDirectoryDoc>();
        for (const grpList of perGroupLists.values()) {
          for (const rec of grpList) byId.set(rec.id, rec);
        }
        onDir(Array.from(byId.values()));
      };
      const unsubs = targetGroups.map((gIdx) =>
        onSnapshot(
          query(
            collection(activeDb, 'units', unitId, 'personnelDirectory'),
            where('unitId', '==', unitId),
            where('groupIdx', '==', gIdx)
          ),
          (snap) => {
            const list: PersonnelDirectoryDoc[] = [];
            snap.forEach((d) => {
              const data = d.data() as Omit<PersonnelDirectoryDoc, 'id'>;
              list.push({ ...data, id: d.id });
            });
            perGroupLists.set(gIdx, list);
            emitMergedDir();
          },
          (error) => {
            const code = (error as { code?: string })?.code || '';
            const msg = error instanceof Error ? error.message : String(error);
            if (code === 'permission-denied' || msg.includes('Missing or insufficient permissions')) {
              console.warn(`[Vardiya112] ${directoryPath} erişimi henüz aktif değil veya kapsam dışı.`);
            } else {
              try {
                handleFirestoreError(error, OperationType.LIST, directoryPath);
              } catch {
                // Non-fatal fallback
              }
            }
            perGroupLists.set(gIdx, []);
            emitMergedDir();
          }
        )
      );
      unsubDirectory = () => {
        for (const u of unsubs) u();
      };
      return;
    }

    const dirQuery =
      dirScope.mode === 'unit_admin'
        ? query(
            collection(activeDb, 'units', unitId, 'personnelDirectory'),
            where('unitId', '==', unitId)
          )
        : query(
            collection(activeDb, 'units', unitId, 'personnelDirectory'),
            where('unitId', '==', unitId),
            where('ownerUid', '==', dirScope.uid || '')
          );
    unsubDirectory = onSnapshot(
      dirQuery,
      (snap) => {
        const list: PersonnelDirectoryDoc[] = [];
        snap.forEach((d) => {
          const data = d.data() as Omit<PersonnelDirectoryDoc, 'id'>;
          list.push({ ...data, id: d.id });
        });
        onDir(list);
      },
      (error) => {
        const code = (error as { code?: string })?.code || '';
        const msg = error instanceof Error ? error.message : String(error);
        if (code === 'permission-denied' || msg.includes('Missing or insufficient permissions')) {
          console.warn(`[Vardiya112] ${directoryPath} erişimi henüz aktif değil veya kapsam dışı.`);
        } else {
          try {
            handleFirestoreError(error, OperationType.LIST, directoryPath);
          } catch {
            // Non-fatal fallback
          }
        }
        onDir([]);
      }
    );
  };

  let unsubReqs = () => {};
  let unsubPartnerReqs = () => {};
  let reqsScopeSig = '';
  const syncLeaveRequestsSubscription = () => {
    if (disposed || !onLeaveRequestsChange) return;
    const reqScope = resolveViewerPrivateQueryScope({
      unitId,
      unit: resolvedUnitForScope,
      user: activeUser,
      myAdminDoc: viewerContext?.myAdminDoc,
      isSuperAdmin: viewerContext?.isSuperAdmin,
      activeAssignmentId: viewerContext?.activeAssignmentId,
      requiredPerms: [
        'leave.view',
        'leave.approve',
        'leave.approve_gs',
        'leave.approve_bureau',
        'leave.approve_director',
        'report.view',
        'shift.view',
      ],
    });
    const nextSig = getScopeSignature(reqScope);
    if (nextSig === reqsScopeSig) return;
    reqsScopeSig = nextSig;
    viewerContext?.onLeaveReadError?.('');
    const reportReadFailure = (code: string, group?: number) => {
      if (disposed || reqsScopeSig !== nextSig) return;
      const scope = group === undefined ? 'Kurum' : (group + 1) + '. grup';
      viewerContext?.onLeaveReadError?.(scope + ' izin talepleri yüklenemedi. ' +
        (code === 'permission-denied' ? 'GS görev kapsamını ve Firebase okuma iznini kontrol edin.' : 'Bağlantınızı kontrol edin.'));
    };
    unsubReqs();
    unsubReqs = () => {};
    unsubPartnerReqs();
    unsubPartnerReqs = () => {};

    if (reqScope.mode === 'none') {
      onLeaveRequestsChange([]);
      return;
    }

    if (reqScope.mode === 'unit_admin') {
      const reqsQuery = query(
        collection(activeDb, 'units', unitId, 'leaveRequests'),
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
          reportReadFailure(error.code);
          try {
            handleFirestoreError(error, OperationType.LIST, reqsPath);
          } catch {
            // Non-fatal fallback
          }
          onLeaveRequestsChange([]);
        }
      );
      return;
    }

    // Strictly scoped listener for either verified GROUP_ADMIN (all assigned groups + own requests)
    // or regular personnel (only their own requesterUid), merged with PENDING_PARTNER swap
    // requests explicitly addressed to their verified partnerUid.
    const perGroupLists = new Map<number, UnitLeaveRequestDoc[]>();
    let selfList: UnitLeaveRequestDoc[] = [];
    let partnerList: UnitLeaveRequestDoc[] = [];
    const emitMergedRequests = () => {
      const byId = new Map<string, UnitLeaveRequestDoc>();
      for (const grpList of perGroupLists.values()) {
        for (const r of grpList) byId.set(r.id, r);
      }
      for (const r of selfList) byId.set(r.id, r);
      for (const r of partnerList) byId.set(r.id, r);
      onLeaveRequestsChange(Array.from(byId.values()));
    };

    if (reqScope.mode === 'group_admin') {
      const targetGroups =
        reqScope.groupIdxs && reqScope.groupIdxs.length > 0
          ? reqScope.groupIdxs
          : typeof reqScope.groupIdx === 'number'
            ? [reqScope.groupIdx]
            : [];
      const groupUnsubs = targetGroups.map((gIdx) =>
        onSnapshot(
          query(
            collection(activeDb, 'units', unitId, 'leaveRequests'),
            where('unitId', '==', unitId),
            where('groupIdx', '==', gIdx)
          ),
          (snap) => {
            const list: UnitLeaveRequestDoc[] = [];
            snap.forEach((d) => {
              const data = d.data() as Omit<UnitLeaveRequestDoc, 'id'>;
              list.push({ ...data, id: d.id });
            });
            perGroupLists.set(gIdx, list);
            emitMergedRequests();
          },
          (error) => {
            reportReadFailure(error.code, gIdx);
            try {
              handleFirestoreError(error, OperationType.LIST, reqsPath);
            } catch {
              // Non-fatal fallback
            }
            perGroupLists.set(gIdx, []);
            emitMergedRequests();
          }
        )
      );
      // Swaps from other groups that also need this supervisor's signature.
      const partnerGroupUnsubs = targetGroups.map((gIdx) =>
        onSnapshot(
          query(
            collection(activeDb, 'units', unitId, 'leaveRequests'),
            where('unitId', '==', unitId),
            where('type', '==', 'Nöbet Değişimi'),
            where('partnerGroupIdx', '==', gIdx)
          ),
          (snap) => {
            perGroupLists.set(-1 - gIdx, snap.docs.map((d) => ({ ...(d.data() as Omit<UnitLeaveRequestDoc, 'id'>), id: d.id })));
            emitMergedRequests();
          },
          () => {
            perGroupLists.delete(-1 - gIdx);
            emitMergedRequests();
          }
        )
      );
      let unsubSelf = () => {};
      if (reqScope.uid) {
        unsubSelf = onSnapshot(
          query(
            collection(activeDb, 'units', unitId, 'leaveRequests'),
            where('unitId', '==', unitId),
            where('requesterUid', '==', reqScope.uid)
          ),
          (snap) => {
            const list: UnitLeaveRequestDoc[] = [];
            snap.forEach((d) => {
              const data = d.data() as Omit<UnitLeaveRequestDoc, 'id'>;
              list.push({ ...data, id: d.id });
            });
            selfList = list;
            emitMergedRequests();
          },
          () => {
            selfList = [];
            emitMergedRequests();
          }
        );
      }
      unsubReqs = () => {
        for (const u of [...groupUnsubs, ...partnerGroupUnsubs]) u();
        unsubSelf();
      };
    } else {
      const primaryQuery = query(
        collection(activeDb, 'units', unitId, 'leaveRequests'),
        where('unitId', '==', unitId),
        where('requesterUid', '==', reqScope.uid || '')
      );
      unsubReqs = onSnapshot(
        primaryQuery,
        (snap) => {
          const list: UnitLeaveRequestDoc[] = [];
          snap.forEach((d) => {
            const data = d.data() as Omit<UnitLeaveRequestDoc, 'id'>;
            list.push({ ...data, id: d.id });
          });
          selfList = list;
          emitMergedRequests();
        },
        (error) => {
          try {
            handleFirestoreError(error, OperationType.LIST, reqsPath);
          } catch {
            // Non-fatal fallback
          }
          selfList = [];
          emitMergedRequests();
        }
      );
    }

    if (reqScope.uid) {
      const partnerQuery = query(
        collection(activeDb, 'units', unitId, 'leaveRequests'),
        where('unitId', '==', unitId),
        where('partnerUid', '==', reqScope.uid),
        where('status', '==', 'PENDING_PARTNER')
      );
      unsubPartnerReqs = onSnapshot(
        partnerQuery,
        (snap) => {
          const list: UnitLeaveRequestDoc[] = [];
          snap.forEach((d) => {
            const data = d.data() as Omit<UnitLeaveRequestDoc, 'id'>;
            list.push({ ...data, id: d.id });
          });
          partnerList = list;
          emitMergedRequests();
        },
        (error) => {
          const code = (error as { code?: string })?.code || '';
          const msg = error instanceof Error ? error.message : String(error);
          if (code === 'permission-denied' || msg.includes('Missing or insufficient permissions')) {
            console.warn(`[Vardiya112] ${reqsPath} partner sorgusu erişim kapsamı dışında.`);
          } else {
            try {
              handleFirestoreError(error, OperationType.LIST, reqsPath);
            } catch {
              // Non-fatal fallback
            }
          }
          partnerList = [];
          emitMergedRequests();
        }
      );
    }
  };

  let unsubLocks = () => {};
  let locksScopeSig = '';
  const syncProfileLocksSubscription = () => {
    if (disposed || !onProfileLocksChange) return;
    const lockScope = resolveViewerPrivateQueryScope({
      unitId,
      unit: resolvedUnitForScope,
      user: activeUser,
      myAdminDoc: viewerContext?.myAdminDoc,
      isSuperAdmin: viewerContext?.isSuperAdmin,
      activeAssignmentId: viewerContext?.activeAssignmentId,
      requiredPerms: [
        'personnel.view',
        'personnel.edit',
        'personnel.create',
        'personnel.approve',
        'shift.view',
        'group.view',
      ],
    });
    const nextSig = getScopeSignature(lockScope);
    if (nextSig === locksScopeSig) return;
    locksScopeSig = nextSig;
    unsubLocks();
    unsubLocks = () => {};

    if (lockScope.mode === 'none') {
      onProfileLocksChange([]);
      return;
    }

    if (lockScope.mode === 'group_admin') {
      const targetGroups =
        lockScope.groupIdxs && lockScope.groupIdxs.length > 0
          ? lockScope.groupIdxs
          : typeof lockScope.groupIdx === 'number'
            ? [lockScope.groupIdx]
            : [];
      const perGroupLists = new Map<number, UnitProfileLockDoc[]>();
      const emitMergedLocks = () => {
        const byId = new Map<string, UnitProfileLockDoc>();
        for (const grpList of perGroupLists.values()) {
          for (const l of grpList) byId.set(l.id, l);
        }
        onProfileLocksChange(Array.from(byId.values()));
      };
      const unsubs = targetGroups.map((gIdx) =>
        onSnapshot(
          query(
            collection(activeDb, 'units', unitId, 'profileLocks'),
            where('unitId', '==', unitId),
            where('groupIdx', '==', gIdx)
          ),
          (snap) => {
            const list: UnitProfileLockDoc[] = [];
            snap.forEach((d) => {
              const data = d.data() as Omit<UnitProfileLockDoc, 'id'>;
              list.push({ ...data, id: d.id });
            });
            perGroupLists.set(gIdx, list);
            emitMergedLocks();
          },
          (error) => {
            const code = (error as { code?: string })?.code || '';
            const msg = error instanceof Error ? error.message : String(error);
            if (code === 'permission-denied' || msg.includes('Missing or insufficient permissions')) {
              console.warn(`[Vardiya112] ${locksPath} erişimi henüz aktif değil veya kapsam dışı.`);
            } else {
              try {
                handleFirestoreError(error, OperationType.LIST, locksPath);
              } catch {
                // Non-fatal fallback
              }
            }
            perGroupLists.set(gIdx, []);
            emitMergedLocks();
          }
        )
      );
      unsubLocks = () => {
        for (const u of unsubs) u();
      };
      return;
    }

    const locksQuery =
      lockScope.mode === 'unit_admin'
        ? query(
            collection(activeDb, 'units', unitId, 'profileLocks'),
            where('unitId', '==', unitId)
          )
        : query(
            collection(activeDb, 'units', unitId, 'profileLocks'),
            where('unitId', '==', unitId),
            where('ownerUid', '==', lockScope.uid || '')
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
        const code = (error as { code?: string })?.code || '';
        const msg = error instanceof Error ? error.message : String(error);
        if (code === 'permission-denied' || msg.includes('Missing or insufficient permissions')) {
          console.warn(`[Vardiya112] ${locksPath} erişimi henüz aktif değil veya kapsam dışı.`);
        } else {
          try {
            handleFirestoreError(error, OperationType.LIST, locksPath);
          } catch {
            // Non-fatal fallback
          }
        }
        onProfileLocksChange([]);
      }
    );
  };

  const syncAllScopedSubscriptions = () => {
    syncPrivateDetailsSubscription(false);
    syncDirectorySubscription();
    syncLeaveRequestsSubscription();
    syncProfileLocksSubscription();
  };

  const unsubUnit = onSnapshot(
    doc(activeDb, 'units', unitId),
    (snap) => {
      if (!snap.exists()) {
        resolvedUnitForScope = null;
        onUnitChange(null);
        return;
      }
      const data = snap.data() as Omit<InstitutionUnitDoc, 'id'>;
      const normalizedUnit = normalizeInstitutionUnitDoc(data, snap.id);
      upsertCachedUnit(normalizedUnit);
      resolvedUnitForScope = normalizedUnit;
      syncAllScopedSubscriptions();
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

  // Attach initial scoped subscriptions (and upgrade them seamlessly as soon as normalizedUnit or allUnits arrive)
  syncAllScopedSubscriptions();
  const handleCachedUnitsUpdated = () => {
    syncAllScopedSubscriptions();
  };
  cachedUnitsListeners.add(handleCachedUnitsUpdated);

  const notesQuery = query(
    collection(activeDb, 'units', unitId, 'rosterNotes'),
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
      latestPublicNotes = list;
      if (list.some((n) => n.hasPrivateDetail === true)) {
        syncPrivateDetailsSubscription(true);
      }
      emitMergedNotes();
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, notesPath);
      } catch {
        // Non-fatal fallback
      }
      latestPublicNotes = [];
      emitMergedNotes();
    }
  );

  let unsubAnns = () => {};
  if (onAnnouncementsChange) {
    const annsQuery = query(
      collection(activeDb, 'units', unitId, 'announcements'),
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
                  collection(activeDb, 'units', unitId, 'announcements', ann.id, 'chunks'),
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
    disposed = true;
    cachedUnitsListeners.delete(handleCachedUnitsUpdated);
    unsubUnit();
    unsubNotes();
    unsubPrivateDetails();
    unsubDirectory();
    unsubReqs();
    unsubPartnerReqs();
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
      hasPrivateDetail: cn.hasPrivateDetail || undefined,
      attachmentName: cn.attachmentName || undefined,
      attachmentType: cn.attachmentType || undefined,
      attachmentDataUrl: cn.attachmentDataUrl || undefined,
      attachmentStoragePath: cn.attachmentStoragePath || undefined,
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

export interface PersonnelGroupTransferSyncSummary {
  rosterNotesUpdated: number;
  rosterNoteDetailsUpdated: number;
  personnelDirectoryUpdated: number;
  leaveRequestsUpdated: number;
  totalBatchesCommitted: number;
}

/**
 * Atomically migrates existing `/rosterNotes`, `/rosterNoteDetails`, `/personnelDirectory`,
 * and `/leaveRequests` documents in Firestore for transferred personnel so their public shift
 * markers, private excuse details, personnel directory records, and leave requests stay
 * consistently attached to their new `groupIdx` (`toGroupIdx`) and old Group Admins immediately
 * lose access to their private data.
 */
export async function migrateTransferredPersonnelRecordsInCloud(
  unitId: string,
  changes: PersonnelGroupChangeItem[],
  options?: {
    unit?: InstitutionUnitDoc | null;
    callerAdminDoc?: AuthorizedAdminDoc | null;
    user?: (PermissibleAuthUser & { displayName?: string | null }) | null;
    activeAssignmentId?: string | null;
  }
): Promise<PersonnelGroupTransferSyncSummary> {
  const summary: PersonnelGroupTransferSyncSummary = {
    rosterNotesUpdated: 0,
    rosterNoteDetailsUpdated: 0,
    personnelDirectoryUpdated: 0,
    leaveRequestsUpdated: 0,
    totalBatchesCommitted: 0,
  };
  if (!unitId || changes.length === 0) return summary;

  const activeDb = getActiveDb();
  const activeUser = getActiveCloudAuthUser(options?.user);
  if (!activeUser || activeUser.emailVerified === false) {
    throw new Error('Personel grup aktarımı senkronizasyonu için doğrulanmış yönetici oturumu gereklidir.');
  }

  const targetUnit = await resolveTargetUnitForLeaveRequest(activeDb, unitId, options?.unit);
  const maxGroupIdx = targetUnit ? targetUnit.numGroups - 1 : 9;
  for (const c of changes) {
    if (
      !Number.isInteger(c.toGroupIdx) ||
      c.toGroupIdx < 0 ||
      c.toGroupIdx > maxGroupIdx
    ) {
      throw new Error(`Geçersiz hedef grup indeksi: ${c.toGroupIdx}`);
    }
  }

  const isSuper = isVerifiedSuperAdminUser(activeUser);
  if (!isSuper) {
    const callerAdminDoc = await resolveCallerAdminDocForWrite(
      activeDb,
      activeUser,
      options?.callerAdminDoc
    );
    if (!targetUnit || !callerAdminDoc) {
      throw new Error('Personel grup aktarımı kayıtlarını güncelleme yetkiniz bulunmuyor.');
    }
    for (const c of changes) {
      const canFrom = canAdminManageUnit(targetUnit, callerAdminDoc, false, {
        user: activeUser,
        activeAssignmentId: options?.activeAssignmentId,
        requiredPermission: ['personnel.edit', 'group.edit', 'institution.edit', 'shift.edit'],
        targetGroupIdx: c.fromGroupIdx,
      });
      const canTo = canAdminManageUnit(targetUnit, callerAdminDoc, false, {
        user: activeUser,
        activeAssignmentId: options?.activeAssignmentId,
        requiredPermission: ['personnel.edit', 'group.edit', 'institution.edit', 'shift.edit'],
        targetGroupIdx: c.toGroupIdx,
      });
      if (!canFrom || !canTo) {
        throw new Error(
          'Personel grup aktarımı için hem kaynak hem hedef grupta düzenleme yetkisi gereklidir.'
        );
      }
    }
  }

  const changeByPersonKey = new Map<string, PersonnelGroupChangeItem>();
  for (const c of changes) {
    const key = buildPersonLockKey(c.personName);
    if (key) changeByPersonKey.set(key, c);
  }
  const matchChange = (personName?: string | null, personKey?: string | null) => {
    const cleanKey = (personKey || '').trim();
    if (cleanKey && changeByPersonKey.has(cleanKey)) {
      return changeByPersonKey.get(cleanKey);
    }
    if (personName) {
      const derivedKey = buildPersonLockKey(personName);
      if (derivedKey && changeByPersonKey.has(derivedKey)) {
        return changeByPersonKey.get(derivedKey);
      }
      return changes.find((c) => isSamePersonNameTR(c.personName, personName));
    }
    return undefined;
  };

  // Read all 4 collections consistently from activeDb BEFORE applying any mutations
  const [notesSnap, detailsSnap, directorySnap, reqsSnap] = await Promise.all([
    getDocs(query(collection(activeDb, 'units', unitId, 'rosterNotes'), where('unitId', '==', unitId))),
    getDocs(query(collection(activeDb, 'units', unitId, 'rosterNoteDetails'), where('unitId', '==', unitId))),
    getDocs(query(collection(activeDb, 'units', unitId, 'personnelDirectory'), where('unitId', '==', unitId))),
    getDocs(query(collection(activeDb, 'units', unitId, 'leaveRequests'), where('unitId', '==', unitId))),
  ]);

  type PendingOp = {
    collectionKey: 'rosterNotes' | 'rosterNoteDetails' | 'personnelDirectory' | 'leaveRequests';
    ref: ReturnType<typeof doc>;
    toGroupIdx: number;
  };
  const pendingOps: PendingOp[] = [];

  notesSnap.forEach((d) => {
    const data = d.data() as Omit<UnitRosterNoteDoc, 'id'>;
    const matched = matchChange(data.personName);
    if (matched && data.groupIdx !== matched.toGroupIdx) {
      pendingOps.push({
        collectionKey: 'rosterNotes',
        ref: doc(activeDb, 'units', unitId, 'rosterNotes', d.id),
        toGroupIdx: matched.toGroupIdx,
      });
    }
  });

  detailsSnap.forEach((d) => {
    const data = d.data() as Omit<RosterNotePrivateDetailDoc, 'id'>;
    const matched = matchChange(data.personName, data.personKey);
    if (matched && data.groupIdx !== matched.toGroupIdx) {
      pendingOps.push({
        collectionKey: 'rosterNoteDetails',
        ref: doc(activeDb, 'units', unitId, 'rosterNoteDetails', d.id),
        toGroupIdx: matched.toGroupIdx,
      });
    }
  });

  directorySnap.forEach((d) => {
    const data = d.data() as Omit<PersonnelDirectoryDoc, 'id'>;
    const matched = matchChange(data.personName, data.personKey || d.id);
    if (matched && data.groupIdx !== matched.toGroupIdx) {
      pendingOps.push({
        collectionKey: 'personnelDirectory',
        ref: doc(activeDb, 'units', unitId, 'personnelDirectory', d.id),
        toGroupIdx: matched.toGroupIdx,
      });
    }
  });

  reqsSnap.forEach((d) => {
    const data = d.data() as Omit<UnitLeaveRequestDoc, 'id'>;
    const matched = matchChange(data.personName);
    if (matched && data.groupIdx !== matched.toGroupIdx) {
      pendingOps.push({
        collectionKey: 'leaveRequests',
        ref: doc(activeDb, 'units', unitId, 'leaveRequests', d.id),
        toGroupIdx: matched.toGroupIdx,
      });
    }
  });

  if (pendingOps.length === 0) {
    return summary;
  }

  // Commit atomically using chunked writeBatch (<= 450 ops per batch) to prevent partial state
  const MAX_BATCH_OPS = 450;
  for (let i = 0; i < pendingOps.length; i += MAX_BATCH_OPS) {
    const chunk = pendingOps.slice(i, i + MAX_BATCH_OPS);
    const batch = writeBatch(activeDb);
    for (const op of chunk) {
      batch.update(op.ref, {
        groupIdx: op.toGroupIdx,
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
    summary.totalBatchesCommitted += 1;
    for (const op of chunk) {
      if (op.collectionKey === 'rosterNotes') summary.rosterNotesUpdated += 1;
      else if (op.collectionKey === 'rosterNoteDetails') summary.rosterNoteDetailsUpdated += 1;
      else if (op.collectionKey === 'personnelDirectory') summary.personnelDirectoryUpdated += 1;
      else if (op.collectionKey === 'leaveRequests') summary.leaveRequestsUpdated += 1;
    }
  }

  return summary;
}

/**
 * Emits a targeted personal notification document into `/units/{unitId}/announcements`
 * for each worker whose shift group was changed by the Director or Bureau Admin, and
 * atomically migrates their existing rosterNotes, rosterNoteDetails, personnelDirectory,
 * and leaveRequests to their new group index.
 */
export async function emitPersonnelGroupChangeNotifications(
  unitId: string,
  changes: PersonnelGroupChangeItem[],
  options?: {
    unit?: InstitutionUnitDoc | null;
    callerAdminDoc?: AuthorizedAdminDoc | null;
    user?: (PermissibleAuthUser & { displayName?: string | null }) | null;
    activeAssignmentId?: string | null;
  }
): Promise<PersonnelGroupTransferSyncSummary> {
  const activeDb = getActiveDb();
  const user = getActiveCloudAuthUser(options?.user);
  if (!user || !unitId || changes.length === 0) {
    return {
      rosterNotesUpdated: 0,
      rosterNoteDetailsUpdated: 0,
      personnelDirectoryUpdated: 0,
      leaveRequestsUpdated: 0,
      totalBatchesCommitted: 0,
    };
  }

  // Atomically migrate all 4 collections FIRST so access scopes stay strictly synchronized
  const syncSummary = await migrateTransferredPersonnelRecordsInCloud(unitId, changes, {
    ...options,
    user,
  });

  const authorName = clampString(
    user.displayName || user.email || 'İdari Büro / Kurum Müdürü',
    100,
    'İdari Büro / Kurum Müdürü'
  );
  const safeAuthorName = authorName.length >= 1 ? authorName : 'İdari Büro / Kurum Müdürü';
  const nowMs = Date.now();
  // Teknik ve güvenlikte grup yok; kişiye sırası yazılır
  const personBased = isPersonBasedInstitutionUnit(options?.unit);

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
      personBased
        ? `Sayın ${change.personName}, nöbet sıranız yönetici (${safeAuthorName}) tarafından ${change.fromGroupIdx + 1}. sıradan ${change.toGroupIdx + 1}. sıraya alınmıştır. İşlenmiş izinleriniz ve nöbet çizelgeniz yeni sıranıza aktarılmıştır.`
        : `Sayın ${change.personName}, vardiya çalışma grubunuz yönetici (${safeAuthorName}) tarafından ${change.fromGroupName} grubundan ${change.toGroupName} grubuna değiştirilmiştir. İşlenmiş izinleriniz ve nöbet çizelgeniz yeni grubunuza otomatik olarak aktarılmıştır.`,
      2000,
      ''
    );

    const payload = {
      unitId,
      title: personBased ? `Nöbet Sırası Değişikliği (${change.personName})` : `Vardiya Grubu Değişikliği (${change.personName})`,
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
      await setDoc(doc(activeDb, 'units', unitId, 'announcements', annId), payload);
    } catch {
      // Non-fatal if notification write fails
    }
  }

  return syncSummary;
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
  const requestedAssignId = resolveRequestedAssignmentId(input.activeAssignmentId);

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
          reason: 'Bu nöbet grubu için yetkiniz bulunmuyor: Grup Sorumlusu kurum nöbet grubu ekleyemez veya silemez.',
        };
      }
      if (input.newNumGroups !== undefined && input.newNumGroups !== currentNumGroups) {
        return {
          allowed: false,
          reason: 'Bu nöbet grubu için yetkiniz bulunmuyor: Grup Sorumlusu toplam grup sayısını değiştiremez.',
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
  unitSupervisorName?: string;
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
  const cleanCity = canonicalCity(clampString(params.city, 50, 'Manisa'));
  const safeCity = cleanCity.length >= 2 ? cleanCity : 'Manisa';
  const ownerName = clampString(user.displayName || user.email || 'Kurum İdari Büro Sorumlusu', 100, 'Kurum İdari Büro Sorumlusu');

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
      ...(params.unitSupervisorName !== undefined
        ? { unitSupervisorName: clampString(params.unitSupervisorName, 100, '') }
        : existingDocData.unitSupervisorName !== undefined
        ? { unitSupervisorName: clampString(existingDocData.unitSupervisorName, 100, '') }
        : {}),
      updatedAt: serverTimestamp(),
    };

    try {
      await updateDoc(doc(activeDb, 'units', unitId), updatePayload);
      if (groupChanges.length > 0) {
        await emitPersonnelGroupChangeNotifications(unitId, groupChanges, {
          unit: existingNormalized,
          callerAdminDoc: params.callerAdminDoc,
          user,
          activeAssignmentId: params.activeAssignmentId,
        });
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
      ...(params.unitSupervisorName !== undefined && params.unitSupervisorName.trim().length > 0
        ? { unitSupervisorName: clampString(params.unitSupervisorName, 100, '') }
        : {}),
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
  grant?: AddAuthorizedAdminInput;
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
    const patch = { groupNames: cleanGroupNames, groupMembers: cleanGroupMembers };
    if (params.grant) {
      await addAuthorizedAdminToCloud(params.grant, params.callerAdminDoc, {
        user, activeAssignmentId: params.activeAssignmentId,
        roster: { unitId: params.unit.id, patch },
      });
    } else {
      await updateDoc(doc(activeDb, 'units', params.unit.id), { ...patch, updatedAt: serverTimestamp() });
    }
    if (groupChanges.length > 0) {
      await emitPersonnelGroupChangeNotifications(params.unit.id, groupChanges, {
        unit: params.unit,
        callerAdminDoc: params.callerAdminDoc,
        user,
        activeAssignmentId: params.activeAssignmentId,
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

/**
 * Updates the designated Birim Sorumlusu (unitSupervisorName) on a person-based unit (Teknik / Güvenlik).
 * Supports both an active shift personnel member or an external/non-shift personnel name.
 */
export async function updateUnitSupervisorInCloud(params: {
  grant?: AddAuthorizedAdminInput;
  unit: InstitutionUnitDoc;
  unitSupervisorName: string;
  callerAdminDoc?: AuthorizedAdminDoc | null;
  user?: (PermissibleAuthUser & { displayName?: string | null }) | null;
  activeAssignmentId?: string | null;
}): Promise<void> {
  const activeDb = getActiveDb();
  const user = getActiveCloudAuthUser(params.user);
  if (!user || user.emailVerified === false) {
    throw new Error('Birim sorumlusu atamak için doğrulanmış yönetici girişi yapmalısınız.');
  }

  const isSuper = isVerifiedSuperAdminUser(user);
  if (!isSuper) {
    const callerAdminDoc = await resolveCallerAdminDocForWrite(activeDb, user, params.callerAdminDoc);
    const canEdit = canAdminManageUnit(params.unit, callerAdminDoc, false, {
      user,
      activeAssignmentId: params.activeAssignmentId,
      requiredPermission: ['institution.edit', 'personnel.edit', 'group.edit', 'settings.edit'],
    });
    if (!canEdit) {
      throw new Error('Bu birimde birim sorumlusu atama yetkiniz bulunmuyor.');
    }
  }

  const cleanSupervisor = clampString(params.unitSupervisorName, 100, '');
  const path = `units/${params.unit.id}`;
  try {
    const patch = { unitSupervisorName: cleanSupervisor };
    if (params.grant) {
      await addAuthorizedAdminToCloud(params.grant, params.callerAdminDoc, {
        user, activeAssignmentId: params.activeAssignmentId,
        roster: { unitId: params.unit.id, patch },
      });
    } else {
      await updateDoc(doc(activeDb, 'units', params.unit.id), { ...patch, updatedAt: serverTimestamp() });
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
      await emitPersonnelGroupChangeNotifications(params.unit.id, groupChanges, {
        unit: params.unit,
        callerAdminDoc: params.callerAdminDoc,
        user,
        activeAssignmentId: params.activeAssignmentId,
      });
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
  /** `confirmed` false: yanıt telefondaki kopyadan geldi; sunucudaki kayıt farklı olabilir. */
  onProfile: (profile: UserCloudProfileDoc | null, confirmed: boolean) => void
): () => void {
  if (!uid) {
    onProfile(null, true);
    return () => {};
  }
  let last = '';
  return onSnapshot(
    doc(db, 'userProfiles', uid),
    { includeMetadataChanges: true },
    (snap) => {
      const profile = snap.exists() ? (snap.data() as UserCloudProfileDoc) : null;
      const confirmed = !snap.metadata.fromCache;
      // Yalnız "kaydediliyor" bilgisi değiştiyse ekran boşuna yenilenmesin.
      const key = JSON.stringify([profile, confirmed]);
      if (key === last) return;
      last = key;
      onProfile(profile, confirmed);
    },
    () => {
      onProfile(null, false);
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
  unitCode?: string;
  appRoleMode: AppRoleMode;
  workerName: string;
  personKey?: string;
  personnelKey?: string;
  myGroupIdx: number;
  groupIdx?: number;
  verificationStatus?: ProfileVerificationStatus;
  kvkkAccepted: boolean;
  theme: AppThemeId;
  defaultStartTab: 'home' | 'calendar';
  user?: (PermissibleAuthUser & { displayName?: string | null }) | null;
  db?: Firestore | null;
}): Promise<void> {
  const activeDb = getActiveDb(params.db);
  const user = getActiveCloudAuthUser(params.user);
  if (!user || !user.uid) return;

  const path = `userProfiles/${user.uid}`;
  const profileRef = doc(activeDb, 'userProfiles', user.uid);

  const safeTheme = clampString(params.theme, 20, 'dark');
  const safeGroupIdx = Math.min(9, Math.max(0, Math.round(params.groupIdx ?? params.myGroupIdx ?? 0)));
  const cleanUnitCode = params.unitCode ? normalizeUnitCodeKey(params.unitCode).slice(0, 40) : undefined;
  const cleanPersonnelKey = (params.personnelKey || params.personKey || '').trim().slice(0, 80);

  const baseFields: Record<string, unknown> = {
    activeUnitId: clampString(params.activeUnitId, 128, ''),
    activeUnitCity: clampString(params.activeUnitCity, 50, ''),
    appRoleMode: params.appRoleMode === 'admin' ? ('admin' as const) : ('personnel' as const),
    workerName: clampString(params.workerName, 100, ''),
    myGroupIdx: safeGroupIdx,
    kvkkAccepted: Boolean(params.kvkkAccepted),
    theme: safeTheme.length >= 2 ? safeTheme : 'dark',
    defaultStartTab: params.defaultStartTab === 'calendar' ? ('calendar' as const) : ('home' as const),
    updatedAt: serverTimestamp(),
  };

  if (cleanUnitCode !== undefined) {
    baseFields.unitCode = cleanUnitCode;
  }

  // Stage 6.4A.1: Never allow self-binding a personnelKey or VERIFIED status via preference sync
  // unless an authoritative profileLock owned by user.uid already exists in the active unit.
  let hasVerifiedLockOwnership = false;
  const targetUnitId = clampString(params.activeUnitId, 128, '');
  if (targetUnitId && cleanPersonnelKey) {
    try {
      const lockSnap = await getDoc(
        doc(activeDb, 'units', targetUnitId, 'profileLocks', cleanPersonnelKey)
      );
      if (lockSnap.exists()) {
        const lockData = lockSnap.data() as UnitProfileLockDoc;
        if (
          lockData.ownerUid === user.uid &&
          (lockData.verificationStatus || 'UNVERIFIED') === 'VERIFIED'
        ) {
          hasVerifiedLockOwnership = true;
        }
      }
    } catch {
      hasVerifiedLockOwnership = false;
    }
  }

  if (cleanPersonnelKey && hasVerifiedLockOwnership) {
    baseFields.personKey = cleanPersonnelKey;
    baseFields.personnelKey = cleanPersonnelKey;
  }

  let existingData: UserCloudProfileDoc | null = null;
  try {
    const existingSnap = await getDoc(profileRef);
    if (existingSnap.exists()) {
      existingData = existingSnap.data() as UserCloudProfileDoc;
    }
  } catch {
    existingData = null;
  }

  if (existingData) {
    const updateFields: Record<string, unknown> = { ...baseFields };
    // Keep groupIdx in sync only if explicitly provided or already present on the stored document
    if (params.groupIdx !== undefined || typeof existingData.groupIdx === 'number') {
      updateFields.groupIdx = safeGroupIdx;
    }
    // Only update verificationStatus when explicitly requested (never downgrade an existing VERIFIED profile
    // or inject new fields into legacy profiles during routine preference sync).
    if (params.verificationStatus !== undefined) {
      updateFields.verificationStatus =
        params.verificationStatus === 'VERIFIED' && !hasVerifiedLockOwnership
          ? 'UNVERIFIED'
          : params.verificationStatus;
    }
    try {
      await updateDoc(profileRef, updateFields);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  } else {
    const createFields: Record<string, unknown> = {
      ownerUid: user.uid,
      ...baseFields,
      groupIdx: safeGroupIdx,
      verificationStatus: params.verificationStatus
        ? params.verificationStatus === 'VERIFIED' && !hasVerifiedLockOwnership
          ? 'UNVERIFIED'
          : params.verificationStatus
        : hasVerifiedLockOwnership
          ? 'VERIFIED'
          : 'UNVERIFIED',
      createdAt: serverTimestamp(),
    };
    try {
      await setDoc(profileRef, createFields);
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
 * Resolves a verified personnel UID from `/units/{unitId}/profileLocks/{personKey}` if claimed.
 * Never guesses or binds an unmatched person to another user.
 */
async function resolveVerifiedOwnerUidForPerson(
  activeDb: Firestore,
  unitId: string,
  personName: string,
  explicitOwnerUid?: string | null
): Promise<{ ownerUid: string; personKey: string }> {
  const personKey = buildPersonLockKey(personName);
  const cleanExplicit = (explicitOwnerUid || '').trim().slice(0, 128);
  if (cleanExplicit) {
    return { ownerUid: cleanExplicit, personKey };
  }
  if (!personKey || personKey.length < 2) {
    return { ownerUid: '', personKey: '' };
  }
  try {
    const lockSnap = await getDoc(doc(activeDb, 'units', unitId, 'profileLocks', personKey));
    if (lockSnap.exists()) {
      const data = lockSnap.data() as Partial<UnitProfileLockDoc>;
      if (typeof data.ownerUid === 'string' && data.ownerUid.trim()) {
        return { ownerUid: data.ownerUid.trim().slice(0, 128), personKey };
      }
    }
  } catch {
    // Non-fatal when profileLock does not exist
  }
  return { ownerUid: '', personKey };
}

/**
 * Adds an official bureau roster note with strict Public/Private privacy separation:
 * 1) Public `/units/{unitId}/rosterNotes/{noteId}` stores ONLY non-sensitive shift-table metadata
 *    (NEVER personal excuse descriptions or medical report photos).
 * 2) Protected `/units/{unitId}/rosterNoteDetails/{noteId}` stores sensitive excuse text (`privateDesc`)
 *    and Firebase Storage path / protected attachment metadata, readable ONLY by the verified owner
 *    and scope-authorized admins.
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
  ownerUid?: string;
  attachmentName?: string;
  attachmentType?: string;
  attachmentDataUrl?: string;
  attachmentStoragePath?: string;
  unit?: InstitutionUnitDoc | null;
  user?: (PermissibleAuthUser & { displayName?: string | null }) | null;
}): Promise<string> {
  assertPreviewWritable();
  const activeDb = getActiveDb();
  const user = getActiveCloudAuthUser(params.user);
  if (!user) {
    throw new Error('Büro kaydı eklemek için yönetici girişi yapmalısınız.');
  }

  const noteId = `note_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const path = `units/${params.unitId}/rosterNotes/${noteId}`;

  const cleanPerson = clampString(params.personName, 100, 'Personel');
  const safePerson = cleanPerson.length >= 2 ? cleanPerson : 'Personel';
  const safeGroupIdx = Math.min(9, Math.max(0, Math.round(params.groupIdx || 0)));
  const safeDate = ensureISODate(params.date, '2026-11-01');
  const cleanTargetDate = params.swapTargetDate?.trim()
    ? ensureISODate(params.swapTargetDate, '')
    : '';
  const rawDesc = clampString(params.desc, 500, '');
  const publicDesc = sanitizePublicRosterNoteDesc(params.type, rawDesc);
  const rawAttachmentDataUrl = (params.attachmentDataUrl || '').trim();
  const existingStoragePath = (params.attachmentStoragePath || '').trim();
  if (rawAttachmentDataUrl.length > 750_000) {
    throw new Error('Rapor fotoğrafı boyutu sunucu sınırını aşıyor.');
  }

  const needsPrivateDetail = hasSensitiveRosterNoteContent({
    type: params.type,
    desc: rawDesc,
    attachmentDataUrl: rawAttachmentDataUrl,
    attachmentStoragePath: existingStoragePath,
  });

  const { ownerUid: resolvedOwnerUid, personKey } = await resolveVerifiedOwnerUidForPerson(
    activeDb,
    params.unitId,
    safePerson,
    params.ownerUid
  );

  // Public shift marker payload — NEVER stores excuse text or report photo Data URL!
  const publicPayload: Record<string, unknown> = {
    unitId: params.unitId,
    date: safeDate,
    type: params.type,
    personName: safePerson,
    groupIdx: safeGroupIdx,
    swapWithPerson: clampString(params.swapWithPerson, 100, ''),
    swapTargetDate: cleanTargetDate,
    swapShiftType: params.swapShiftType === 'AKSAM' ? ('AKSAM' as const) : ('GUNDUZ' as const),
    desc: clampString(publicDesc, 240, ''),
    authorUid: user.uid,
    hasPrivateDetail: needsPrivateDetail,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (resolvedOwnerUid) {
    publicPayload.ownerUid = resolvedOwnerUid;
  }

  try {
    await setDoc(doc(activeDb, 'units', params.unitId, 'rosterNotes', noteId), publicPayload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }

  if (needsPrivateDetail) {
    const parentUnit = await resolveTargetUnitForLeaveRequest(activeDb, params.unitId, params.unit);
    let storagePath = existingStoragePath;
    if (!storagePath && rawAttachmentDataUrl) {
      const uploadedPath = await uploadPrivateAttachmentToStorage({
        unitId: params.unitId,
        groupIdx: safeGroupIdx,
        recordId: noteId,
        ownerUid: resolvedOwnerUid || null,
        dataUrl: rawAttachmentDataUrl,
        fileName: params.attachmentName,
        mimeType: params.attachmentType,
      });
      if (uploadedPath) {
        storagePath = uploadedPath;
      }
    }

    const detailPath = `units/${params.unitId}/rosterNoteDetails/${noteId}`;
    const detailPayload = {
      noteId,
      unitId: params.unitId,
      city: clampString(parentUnit?.city, 50, 'Bilinmiyor'),
      unitCode: clampString(parentUnit?.unitCode, 40, 'UNIT'),
      groupIdx: safeGroupIdx,
      ownerUid: resolvedOwnerUid,
      personKey,
      personName: safePerson,
      recordType: params.type,
      date: safeDate,
      privateDesc: rawDesc,
      attachmentStoragePath: clampString(storagePath, 300, ''),
      attachmentName: rawAttachmentDataUrl || storagePath
        ? clampString(params.attachmentName, 160, 'rapor_fotografi.jpg')
        : '',
      attachmentType: rawAttachmentDataUrl || storagePath
        ? clampString(params.attachmentType, 80, 'image/jpeg')
        : '',
      // Keep fallback dataUrl ONLY inside protected private collection if Storage upload is unavailable
      attachmentDataUrl: storagePath ? '' : rawAttachmentDataUrl,
      authorUid: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    try {
      await setDoc(
        doc(activeDb, 'units', params.unitId, 'rosterNoteDetails', noteId),
        detailPayload
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, detailPath);
    }
  }

  return noteId;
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
  ownerUid?: string;
  attachmentName?: string;
  attachmentType?: string;
  attachmentDataUrl?: string;
  attachmentStoragePath?: string;
  unit?: InstitutionUnitDoc | null;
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
      attachmentStoragePath: count === 0 ? params.attachmentStoragePath : undefined,
    });
    count++;
    cursor.setDate(cursor.getDate() + 1);
  }
  return count;
}

export async function deleteUnitRosterNoteFromCloud(
  unitId: string,
  noteId: string,
  /** The approved request still shows the same report photo. */
  keepAttachment = false
): Promise<void> {
  const activeDb = getActiveDb();
  const path = `units/${unitId}/rosterNotes/${noteId}`;
  try {
    // Clean up any associated private detail & Storage attachment first (best-effort)
    try {
      const detailRef = doc(activeDb, 'units', unitId, 'rosterNoteDetails', noteId);
      const detailSnap = await getDoc(detailRef);
      if (detailSnap.exists()) {
        const det = detailSnap.data() as Partial<RosterNotePrivateDetailDoc>;
        if (det.attachmentStoragePath && !keepAttachment) {
          await deletePrivateAttachmentFromStorage(det.attachmentStoragePath);
        }
        await deleteDoc(detailRef);
      }
    } catch {
      // Non-fatal if private detail does not exist
    }
    await deleteDoc(doc(activeDb, 'units', unitId, 'rosterNotes', noteId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

/**
 * Creates or updates a protected personal record inside `/units/{unitId}/personnelDirectory/{personKey}`.
 * Enforces Stage 1-4 hierarchical permissions & unit/group binding before writing to Firestore.
 */
export async function upsertPersonnelDirectoryRecordInCloud(params: {
  unit: InstitutionUnitDoc;
  personName: string;
  groupIdx: number;
  ownerUid?: string;
  title?: string;
  phone?: string;
  email?: string;
  employeeCode?: string;
  privateNotes?: string;
  isGroupSupervisor?: boolean;
  callerAdminDoc?: AuthorizedAdminDoc | null;
  user?: (PermissibleAuthUser & { displayName?: string | null }) | null;
  activeAssignmentId?: string | null;
}): Promise<string> {
  const activeDb = getActiveDb();
  const user = getActiveCloudAuthUser(params.user);
  if (!user || !user.uid) {
    throw new Error('Özel personel kaydı oluşturmak için oturum açmalısınız.');
  }

  const safeName = clampString(params.personName, 100, '');
  if (safeName.length < 2) {
    throw new Error('Geçerli bir personel adı (en az 2 karakter) girilmelidir.');
  }
  const personKey = buildPersonLockKey(safeName);
  if (personKey.length < 2) {
    throw new Error('Personel anahtarı üretilemedi.');
  }

  const safeGroupIdx = Math.min(
    Math.max(0, (params.unit.numGroups || 5) - 1),
    Math.max(0, Math.round(params.groupIdx || 0))
  );

  const isSuper = isVerifiedSuperAdminUser(user);
  if (!isSuper) {
    const callerAdminDoc = await resolveCallerAdminDocForWrite(
      activeDb,
      user,
      params.callerAdminDoc
    );
    const allowed = canAdminManageUnit(params.unit, callerAdminDoc, false, {
      user,
      activeAssignmentId: params.activeAssignmentId,
      requiredPermission: ['personnel.create', 'personnel.edit'],
      targetGroupIdx: safeGroupIdx,
    });
    if (!allowed) {
      throw new Error(
        'Bu kurum veya nöbet grubu için özel personel dizinini düzenleme yetkiniz bulunmuyor.'
      );
    }
  }

  const docPath = `units/${params.unit.id}/personnelDirectory/${personKey}`;
  const docRef = doc(activeDb, 'units', params.unit.id, 'personnelDirectory', personKey);

  try {
    const existingSnap = await getDoc(docRef);
    const baseFields = {
      unitId: params.unit.id,
      city: clampString(params.unit.city, 50, ''),
      unitCode: clampString(params.unit.unitCode, 40, ''),
      personKey,
      personName: safeName,
      groupIdx: safeGroupIdx,
      ownerUid: clampString(params.ownerUid, 128, ''),
      title: clampString(params.title, 80, ''),
      phone: clampString(params.phone, 32, ''),
      email: clampString(params.email?.toLowerCase(), 120, ''),
      employeeCode: clampString(params.employeeCode, 40, ''),
      privateNotes: clampString(params.privateNotes, 400, ''),
      isGroupSupervisor: Boolean(params.isGroupSupervisor),
      updatedAt: serverTimestamp(),
    };

    if (existingSnap.exists()) {
      await updateDoc(docRef, baseFields);
    } else {
      await setDoc(docRef, {
        ...baseFields,
        createdByUid: user.uid,
        createdAt: serverTimestamp(),
      });
    }
    return personKey;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, docPath);
  }
}

/**
 * Deletes a protected record from `/units/{unitId}/personnelDirectory/{personKey}`.
 */
export async function deletePersonnelDirectoryRecordInCloud(params: {
  unit: InstitutionUnitDoc;
  personKey: string;
  groupIdx: number;
  callerAdminDoc?: AuthorizedAdminDoc | null;
  user?: (PermissibleAuthUser & { displayName?: string | null }) | null;
  activeAssignmentId?: string | null;
}): Promise<void> {
  const activeDb = getActiveDb();
  const user = getActiveCloudAuthUser(params.user);
  if (!user || !user.uid) {
    throw new Error('Özel personel kaydını silmek için oturum açmalısınız.');
  }

  const isSuper = isVerifiedSuperAdminUser(user);
  if (!isSuper) {
    const callerAdminDoc = await resolveCallerAdminDocForWrite(
      activeDb,
      user,
      params.callerAdminDoc
    );
    const allowed = canAdminManageUnit(params.unit, callerAdminDoc, false, {
      user,
      activeAssignmentId: params.activeAssignmentId,
      requiredPermission: ['personnel.delete', 'personnel.edit'],
      targetGroupIdx: params.groupIdx,
    });
    if (!allowed) {
      throw new Error('Bu personel kaydını silme yetkiniz bulunmuyor.');
    }
  }

  const docPath = `units/${params.unit.id}/personnelDirectory/${params.personKey}`;
  try {
    await deleteDoc(doc(activeDb, 'units', params.unit.id, 'personnelDirectory', params.personKey));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, docPath);
  }
}

/**
 * One-time scoped fetch of `/units/{unitId}/personnelDirectory` honoring the caller's exact scope.
 */
export async function fetchUnitPersonnelDirectoryForCaller(params: {
  unit: InstitutionUnitDoc;
  myAdminDoc?: AuthorizedAdminDoc | null;
  isSuperAdmin?: boolean;
  user?: (PermissibleAuthUser & { displayName?: string | null }) | null;
  activeAssignmentId?: string | null;
}): Promise<PersonnelDirectoryDoc[]> {
  const activeDb = getActiveDb();
  const user = getActiveCloudAuthUser(params.user);
  const scope = resolveViewerPrivateQueryScope({
    unitId: params.unit.id,
    unit: params.unit,
    user,
    myAdminDoc: params.myAdminDoc,
    isSuperAdmin: params.isSuperAdmin,
    activeAssignmentId: params.activeAssignmentId,
    requiredPerms: [
      'personnel.view',
      'personnel.edit',
      'personnel.create',
      'shift.view',
      'group.view',
      'institution.view',
    ],
  });
  if (scope.mode === 'none') return [];

  const q =
    scope.mode === 'unit_admin'
      ? query(
          collection(activeDb, 'units', params.unit.id, 'personnelDirectory'),
          where('unitId', '==', params.unit.id)
        )
      : scope.mode === 'group_admin' && typeof scope.groupIdx === 'number'
        ? query(
            collection(activeDb, 'units', params.unit.id, 'personnelDirectory'),
            where('unitId', '==', params.unit.id),
            where('groupIdx', '==', scope.groupIdx)
          )
        : query(
            collection(activeDb, 'units', params.unit.id, 'personnelDirectory'),
            where('unitId', '==', params.unit.id),
            where('ownerUid', '==', scope.uid || '')
          );

  const snap = await getDocs(q);
  const rows: PersonnelDirectoryDoc[] = [];
  snap.forEach((d) => {
    rows.push({ ...(d.data() as Omit<PersonnelDirectoryDoc, 'id'>), id: d.id });
  });
  return rows;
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
    user.displayName || user.email || 'Kurum İdari Büro Sorumlusu',
    100,
    'Kurum İdari Büro Sorumlusu'
  );
  const safeAuthorName = authorName.length >= 1 ? authorName : 'Kurum İdari Büro Sorumlusu';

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
      if (!meta.isGroupChange && !meta.isPersonal && !data.surveyOptions) {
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
 * leave petitions start at PENDING_GS, and other notes (e.g. İcap) start at PENDING for the bureau.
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
  partnerUid?: string;
  applicantSignatureDataUrl?: string;
  attachmentName?: string;
  attachmentType?: string;
  attachmentDataUrl?: string;
  user?: (PermissibleAuthUser & { displayName?: string | null }) | null;
}): Promise<string> {
  assertPreviewWritable();
  const activeDb = getActiveDb();
  const activeUser = getActiveCloudAuthUser(params.user);
  if (!activeUser || !activeUser.uid) {
    throw new Error('İzin veya nöbet değişimi talebi göndermek için oturum açmalısınız.');
  }
  const reqId = `req_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const path = `units/${params.unitId}/leaveRequests/${reqId}`;

  const startISO = ensureISODate(params.startDate, '2026-11-01');
  const endISO =
    params.endDate && params.endDate.trim()
      ? ensureISODate(params.endDate, startISO)
      : startISO;
  const cleanPerson = clampString(params.personName, 100, 'Personel');
  const safePerson = cleanPerson.length >= 2 ? cleanPerson : 'Personel';
  const routeLeave = params.type === 'İzin / Rapor';
  const unitRef = doc(activeDb, 'units', params.unitId);
  const requestRef = doc(unitRef, 'leaveRequests', reqId);
  const swapPartner = clampString(params.swapWithPerson, 100, '');
  // The live roster decides which supervisor receives the request, never a stale local calendar.
  const resolveRouting = async (tx: Transaction): Promise<{ groupIdx: number; partnerGroupIdx?: number }> => {
    const snapshot = await tx.get(unitRef);
    if (!snapshot.exists()) throw new Error('Talep için kurum kaydı bulunamadı.');
    const unit = normalizeInstitutionUnitDoc(snapshot.data() as Omit<InstitutionUnitDoc, 'id'>, params.unitId);
    const groups = findPersonGroupIndicesInRoster(safePerson, unit);
    const partnerGroups = swapPartner ? findPersonGroupIndicesInRoster(swapPartner, unit) : [];
    const partnerGroupIdx =
      partnerGroups.length === 1 ? partnerGroups[0] : partnerGroups.find((g) => g === params.partnerGroupIdx);
    const partner = partnerGroupIdx === undefined ? {} : { partnerGroupIdx };
    const isSuper = isVerifiedSuperAdminUser(activeUser);
    // The partner's group decides whether a second supervisor must sign.
    if (!isSuper && params.type === 'Nöbet Değişimi' && swapPartner && partnerGroupIdx === undefined) {
      throw new Error('Karşı personelin nöbet grubu kurum çizelgesinde belirlenemedi. Grup kaydını kontrol edin.');
    }
    if (isSuper && !routeLeave && groups.length !== 1) {
      return { groupIdx: Math.min(9, Math.max(0, Math.round(params.groupIdx || 0))), ...partner };
    }
    if (!groups.length) throw new Error('Personel güncel kurum çizelgesinde bulunamadı. Grup kaydını kontrol edin.');
    if (isSuper) {
      if (groups.length !== 1) throw new Error('Personel birden fazla grupta kayıtlı.');
      return { groupIdx: groups[0], ...partner };
    }
    const key = buildPersonLockKey(safePerson);
    const lock = (await tx.get(doc(unitRef, 'profileLocks', key))).data();
    if (!lock || lock.ownerUid !== activeUser.uid || lock.unitId !== params.unitId ||
        lock.verificationStatus !== 'VERIFIED' || lock.personKey !== key) {
      throw new Error('Talepteki personel ile doğrulanmış kurum hesabınız eşleşmiyor.');
    }
    if (groups.length === 1) return { groupIdx: groups[0], ...partner };
    if (groups.includes(lock.groupIdx)) return { groupIdx: lock.groupIdx as number, ...partner };
    throw new Error('Birden fazla grup kaydı var. Personelin bağlı olduğu grup doğrulanamadı.');
  };
  // Attachments are stored under the same group as the request. Recheck after upload.
  const safeGroupIdx = params.attachmentDataUrl?.trim()
    ? (await runTransaction(activeDb, resolveRouting)).groupIdx
    : Math.min(9, Math.max(0, Math.round(params.groupIdx || 0)));
  const cleanSwapWith = swapPartner;
  const cleanTargetDate = params.swapTargetDate?.trim()
    ? ensureISODate(params.swapTargetDate, '')
    : '';
  const rawAttachmentDataUrl = (params.attachmentDataUrl || '').trim();
  if (rawAttachmentDataUrl.length > 750_000) {
    throw new Error('Rapor fotoğrafı boyutu sunucu sınırını aşıyor.');
  }

  let initialStatus: LeaveRequestStatus = routeLeave || params.type === 'Nöbet Değişimi' ? 'PENDING_GS' : 'PENDING';
  if (params.type === 'Nöbet Değişimi' && cleanSwapWith) {
    initialStatus = 'PENDING_PARTNER';
  }

  const verificationCode = generateVerificationCode(`${params.unitId}:${safePerson}:${startISO}`);
  const currentUid = activeUser.uid;

  let resolvedPartnerUid = '';
  if (cleanSwapWith) {
    const resolved = await resolveVerifiedOwnerUidForPerson(
      activeDb,
      params.unitId,
      cleanSwapWith,
      params.partnerUid
    );
    resolvedPartnerUid = resolved.ownerUid;
    if (resolvedPartnerUid && resolvedPartnerUid === currentUid) {
      throw new Error('Güvenlik kuralı gereği kendinizi nöbet değişimi karşı personeli olarak seçemezsiniz.');
    }
  }

  const isPetition = routeLeave || params.type === 'Nöbet Değişimi';
  const signer = {
    ...(await resolveSigner(activeDb, currentUid, { fallback: activeUser.displayName || 'Ana yönetici' })),
    deviceCheck: isPetition && (await confirmSigner()),
  };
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
    groupIdx: safeGroupIdx,
    swapWithPerson: cleanSwapWith,
    swapTargetDate: cleanTargetDate,
    swapShiftType: params.swapShiftType === 'AKSAM' ? ('AKSAM' as const) : ('GUNDUZ' as const),
    desc: clampString(params.desc, 240, ''),
    status: initialStatus,
    requesterUid: clampString(currentUid, 128, ''),
    verificationCode,
    approvals: {
      applicant: applicantStamp,
    },
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (resolvedPartnerUid) {
    payload.partnerUid = clampString(resolvedPartnerUid, 128, '');
  }
  if (params.applicantTitle?.trim()) {
    payload.applicantTitle = clampString(params.applicantTitle, 80, '');
  }
  if (typeof params.partnerGroupIdx === 'number' && params.partnerGroupIdx >= -1 && params.partnerGroupIdx <= 9) {
    payload.partnerGroupIdx = Math.round(params.partnerGroupIdx);
  }

  if (rawAttachmentDataUrl) {
    const uploadedStoragePath = await uploadPrivateAttachmentToStorage({
      unitId: params.unitId,
      groupIdx: safeGroupIdx,
      recordId: reqId,
      ownerUid: currentUid,
      dataUrl: rawAttachmentDataUrl,
      fileName: params.attachmentName,
      mimeType: params.attachmentType,
    });
    payload.attachmentName = clampString(params.attachmentName, 160, 'rapor_fotografi.jpg');
    payload.attachmentType = clampString(params.attachmentType, 80, 'image/jpeg');
    if (uploadedStoragePath) {
      payload.attachmentStoragePath = clampString(uploadedStoragePath, 300, '');
    } else {
      payload.attachmentDataUrl = rawAttachmentDataUrl;
    }
  }

  try {
    await withParaf((record) => runTransaction(activeDb, async tx => {
      const routing = await resolveRouting(tx);
      if (rawAttachmentDataUrl && routing.groupIdx !== safeGroupIdx) {
        throw new Error('Dosya yüklenirken grup değişti. Talebi tekrar gönderin.');
      }
      tx.set(requestRef, { ...payload, ...routing });
      if (record) writeParaf(tx, requestRef, 'applicant', payload as unknown as UnitLeaveRequestDoc, applicantStamp.verificationCode, signer);
    }));
    return reqId;
  } catch (error) {
    if (error instanceof Error && !('code' in error)) throw error;
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

// Only leave and swap requests still waiting for a supervisor can move to a verified current group.
export function pendingLeaveDestination(unit: InstitutionUnitDoc, r: UnitLeaveRequestDoc) {
  if (r.unitId !== unit.id || r.status !== 'PENDING_GS' ||
      (r.type !== 'İzin / Rapor' && r.type !== 'Nöbet Değişimi') ||
      !r.requesterUid || r.approvals?.gs?.approved || r.approvals?.director?.approved) return null;
  const groups = findPersonGroupIndicesInRoster(r.personName, unit);
  return groups.length === 1 && groups[0] !== r.groupIdx ? groups[0] : null;
}

export async function correctPendingLeaveGroup(r: UnitLeaveRequestDoc, destination: number) {
  const db = getActiveDb();
  if (!isVerifiedSuperAdminUser(getActiveCloudAuthUser())) throw new Error('Süper yönetici yetkisi gerekiyor.');
  const unitRef = doc(db, 'units', r.unitId);
  const ref = doc(unitRef, 'leaveRequests', r.id);
  const key = buildPersonLockKey(r.personName);
  await runTransaction(db, async tx => {
    const unit = await tx.get(unitRef);
    const current = (await tx.get(ref)).data() as UnitLeaveRequestDoc | undefined;
    const lock = (await tx.get(doc(unitRef, 'profileLocks', key))).data();
    if (!current || !unit.exists() || current.personName !== r.personName ||
        current.requesterUid !== r.requesterUid || current.groupIdx !== r.groupIdx ||
        pendingLeaveDestination(normalizeInstitutionUnitDoc(unit.data() as Omit<InstitutionUnitDoc, 'id'>, unit.id), current) !== destination) {
      throw new Error('Talep veya grup bilgisi değişti. Kaydı yeniden kontrol edin.');
    }
    if (lock?.ownerUid !== current.requesterUid || lock?.unitId !== unit.id ||
        lock?.personKey !== key || lock?.verificationStatus !== 'VERIFIED' || lock.groupIdx !== destination) {
      throw new Error('Doğrulanmış personel kaydı güncel grupla eşleşmiyor. Önce personel bağlantısını kontrol edin.');
    }
    tx.update(ref, { groupIdx: destination, updatedAt: serverTimestamp() });
  });
}

// In person-based units a supervisor of any group reviews the whole unit.
function supervisorGroupsFor(unit: InstitutionUnitDoc, groupIdx: number): number[] {
  return isPersonBasedInstitutionUnit(unit)
    ? Array.from({ length: Math.max(1, unit.numGroups) }, (_, i) => i)
    : [groupIdx];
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
  assertPreviewWritable();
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
  const hasSignedReqBefore = signedOutsideGsStage(reqDoc, user?.uid, Boolean(forceFinalApprove));
  // The Super Admin may finish requests filed on behalf of staff, but never one they are a party to.
  const superMayReview =
    isAdminPortal &&
    Boolean(cleanSigner && user && isVerifiedSuperAdminUser(user)) &&
    !isSamePersonNameTR(cleanSigner, reqDoc.swapWithPerson || '');
  if (isSignerSelf || isGoogleSelf || (isUidSelf && !superMayReview)) {
    throw new Error(
      'Güvenlik kuralı gereği kendi oluşturduğunuz izin veya nöbet değişimi talebini kendiniz onaylayamazsınız.'
    );
  }
  if (hasSignedReqBefore && !superMayReview) {
    throw new Error(
      'Bağımsız onay kuralı gereği daha önce imzaladığınız bir talepte sonraki aşamayı onaylayamazsınız.'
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
  }
  const direct = !!forceFinalApprove && isOfficialForm && reqDoc.status !== 'PENDING_DIRECTOR';
  if (direct && (!isAdminPortal || !directStage(reqDoc))) {
    throw new Error('Doğrudan müdür onayı için geçerli bir aşama ve değişimlerde karşı personel onayı gerekir.');
  }

  const stageMeta = getRequestStageMeta(reqDoc);
  let targetStatus: LeaveRequestStatus = forceFinalApprove
    ? 'APPROVED'
    : overrideNextStatus || stageMeta.nextStatus;
  let targetKey: keyof LeaveRequestApprovalsMap = forceFinalApprove
    ? 'director'
    : overrideApprovalKey || stageMeta.approvalKey;

  const isGsStep = isOfficialForm && !direct && reqDoc.status === 'PENDING_GS';
  const gsUnit = isGsStep ? await resolveTargetUnitForLeaveRequest(activeDb, reqDoc.unitId, params.unit) : null;
  if (isOfficialForm && !direct) {
    if (reqDoc.status === 'PENDING_PARTNER') {
      targetStatus = 'PENDING_GS';
      targetKey = 'partner';
    } else if (reqDoc.status === 'PENDING_GS') {
      const open = openGsSlots(reqDoc, gsUnit);
      targetStatus = open.length > 1 ? 'PENDING_GS' : 'PENDING_BUREAU';
      targetKey = open.find((slot) => slot === overrideApprovalKey) || open[0] || 'gs';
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

  // Central Permission Engine & Verified Partner/GS Enforcement
  const isSuper = Boolean(user && isVerifiedSuperAdminUser(user));
  if (!user || !user.uid) {
    throw new Error('Onay ve imza işlemi için doğrulanmış kullanıcı oturumu gereklidir.');
  }

  let callerAdminDoc: AuthorizedAdminDoc | null = null;
  if (!isSuper) {
    if (reqDoc.status === 'PENDING_PARTNER') {
      const expectedPartnerUid = (reqDoc.partnerUid || '').trim();
      if (!expectedPartnerUid || expectedPartnerUid !== user.uid) {
        throw new Error(
          'Bu onay aşaması için yetkiniz bulunmuyor: PENDING_PARTNER becayiş talebi yalnızca doğrulanmış karşı personel (partnerUid) tarafından onaylanabilir.'
        );
      }
    } else {
      callerAdminDoc = await resolveCallerAdminDocForWrite(activeDb, user, params.myAdminDoc);
      const targetUnit = await resolveTargetUnitForLeaveRequest(activeDb, reqDoc.unitId, params.unit);

      if (user.emailVerified === false) {
        throw new Error('Bu onay aşaması için yetkiniz bulunmuyor: doğrulanmış e-posta gereklidir.');
      }
      if (!targetUnit) {
        throw new Error('Bu kurum üzerinde işlem yapamazsınız: hedef kurum bulunamadı.');
      }
      if (!callerAdminDoc) {
        throw new Error('Bu onay aşaması için yetkiniz bulunmuyor: doğrulanmış yetki kaydı bulunamadı.');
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
      } else if (reqDoc.status === 'PENDING_GS' || reqDoc.status === 'PENDING') {
        const isPersonBasedTarget = isPersonBasedInstitutionUnit(targetUnit);
        // Each supervisor signs for their own group, matching the Firestore rules.
        const slotGroup = gsSlotGroup(reqDoc, targetKey === 'partnerGs' ? 'partnerGs' : 'gs');
        const canGsApprove = supervisorGroupsFor(targetUnit, slotGroup).some((targetGroupIdx) =>
          canAdminManageUnit(targetUnit, callerAdminDoc, false, {
            user,
            activeAssignmentId: params.activeAssignmentId,
            requiredPermission: ['leave.approve_gs', 'leave.approve_bureau', 'leave.approve_director'],
            targetGroupIdx,
          })
        );
        if (!canGsApprove) {
          throw new Error(
            isPersonBasedTarget
              ? 'Bu onay aşaması için yetkiniz bulunmuyor: ilgili birim için Birim Sorumlusu (leave.approve_gs) yetkiniz bulunmamaktadır.'
              : 'Bu onay aşaması için yetkiniz bulunmuyor: ilgili nöbet grubu için Grup Sorumlusu (leave.approve_gs) yetkiniz bulunmamaktadır.'
          );
        }
      }
    }
  }

  const signerUid = user?.uid || '';
  const stampCode = generateVerificationCode(
    `${reqDoc.id}:${targetKey}:${signerUid || cleanSigner}`
  );
  const isPersonBasedStampUnit = isPersonBasedInstitutionUnit(params.unit);
  const stamp = sanitizeApprovalStamp({
    signedBy: cleanSigner || user?.displayName || user?.email || 'Yetkili',
    signerUid,
    roleLabel:
      direct ? DIRECT_LABEL : signerRoleLabel?.trim() ||
      (targetKey === 'director'
        ? isOfficialForm
          ? 'Onaylayan · Kurum Müdürü'
          : 'Onaylayan · Yetkili Yönetici'
        : targetKey === 'gs'
          ? isPersonBasedStampUnit
            ? 'Birim Sorumlusu'
            : 'Grup Sorumlusu (GS)'
          : targetKey === 'partnerGs'
            ? 'Karşı Grup Sorumlusu (GS)'
          : targetKey === 'partner'
            ? 'Nöbet Değişen Karşı Personel'
            : stageMeta.signerRoleLabel),
    signedAtIso: new Date().toISOString(),
    signatureDataUrl,
    verificationCode: stampCode,
    approved: true,
  });

  const signer = {
    ...(await resolveSigner(activeDb, signerUid, { admin: callerAdminDoc?.name, fallback: stamp.signedBy })),
    deviceCheck: await confirmSigner(),
  };
  const path = `units/${reqDoc.unitId}/leaveRequests/${reqDoc.id}`;
  const reqRef = doc(activeDb, 'units', reqDoc.unitId, 'leaveRequests', reqDoc.id);
  let addedDays = 0;

  try {
    await withParaf((record) => runTransaction(activeDb, async (transaction) => {
      const liveSnap = await transaction.get(reqRef);
      const sourceData = liveSnap.exists()
        ? (liveSnap.data() as UnitLeaveRequestDoc)
        : reqDoc;

      if (sourceData.status === 'APPROVED' || sourceData.status === 'REJECTED') {
        throw new Error(
          'Bu talep zaten sonuçlandırılmış; onaylanmış veya reddedilmiş talepler tekrar onaylanamaz.'
        );
      }
      if (direct && (!directStage(sourceData) || (sourceData.requesterUid === user.uid && !superMayReview) ||
          sourceData.unitId !== reqDoc.unitId || sourceData.type !== reqDoc.type ||
          sourceData.groupIdx !== reqDoc.groupIdx || sourceData.personName !== reqDoc.personName)) {
        throw new Error('Talep başka bir yetkili tarafından değiştirildi. Yeniden açın.');
      }
      if (liveSnap.exists() && sourceData.status !== reqDoc.status) {
        throw new Error(
          'Talep durumu başka bir yetkili tarafından güncellendiği için işlem durduruldu.'
        );
      }
      if (
        !isSuper &&
        sourceData.status === 'PENDING_PARTNER' &&
        (!sourceData.partnerUid || sourceData.partnerUid !== user.uid)
      ) {
        throw new Error(
          'Bu onay aşaması için yetkiniz bulunmuyor: doğrulanmış karşı personel (partnerUid) uyuşmuyor.'
        );
      }
      if (
        !superMayReview &&
        ((sourceData.requesterUid && sourceData.requesterUid === user.uid) ||
          signedOutsideGsStage(sourceData, user.uid, direct))
      ) {
        throw new Error(
          'Bağımsız onay kuralı gereği kendi oluşturduğunuz veya daha önce imzaladığınız talebi onaylayamazsınız.'
        );
      }
      if (sourceData.approvals?.[targetKey]?.approved === true) {
        throw new Error('Bu onay aşaması zaten tamamlanmış; çift onay engellendi.');
      }

      // The other supervisor may have signed meanwhile, so the live record decides the next stage.
      let signedKeys: (keyof LeaveRequestApprovalsMap)[] = [targetKey];
      if (isGsStep) {
        const open = openGsSlots(sourceData, gsUnit);
        // The Super Admin's supervisor approval stands for every missing group signature.
        if (isSuper) signedKeys = open;
        else if (!open.some((slot) => slot === targetKey)) {
          throw new Error('Bu onay aşaması zaten tamamlanmış; aynı aşama ikinci kez onaylanamaz.');
        }
        targetStatus = open.length > signedKeys.length ? 'PENDING_GS' : 'PENDING_BUREAU';
      }
      const updatePayload: Record<string, unknown> = {
        status: targetStatus,
        updatedAt: serverTimestamp(),
      };
      for (const key of signedKeys) updatePayload[`approvals.${key}`] = stamp;
      if (!sourceData.verificationCode && !reqDoc.verificationCode) {
        updatePayload.verificationCode = generateVerificationCode(reqDoc.id);
      }

      // The decision and its roster records commit together or not at all.
      if (targetStatus === 'APPROVED') {
        const unitRef = doc(activeDb, 'units', reqDoc.unitId);
        const unitSnap = await transaction.get(unitRef);
        if (!unitSnap.exists()) throw new Error('Kurum bulunamadı.');
        addedDays = writeApprovedRoster(transaction, unitRef, unitSnap.data() as InstitutionUnitDoc, sourceData, signerUid,
          direct ? undefined : { maxDays: 180, publicDesc: sanitizePublicRosterNoteDesc(sourceData.type, sourceData.desc) });
      }
      transaction.update(reqRef, updatePayload);
      if (record) {
        for (const key of signedKeys) writeParaf(transaction, reqRef, key, sourceData, stamp.verificationCode, signer);
      }
    }));
  } catch (error) {
    if (
      error instanceof Error &&
      !('code' in error) &&
      (error.message.includes('zaten sonuçlandırılmış') ||
        error.message.includes('çift onay') ||
        error.message.includes('başka bir yetkili') ||
        error.message.includes('yetkiniz bulunmuyor') ||
        error.message.includes('bağımsız') ||
        error.message.includes('Bağımsız') ||
        error.message.includes('Güvenlik kuralı') ||
        error.message.includes('Kurum bulunamadı') ||
        error.message.includes('Geçerli bir tarih') ||
        error.message.includes('Onaylanacak tarih'))
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, path);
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
  assertPreviewWritable();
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

  const signer = user?.uid
    ? {
        ...(await resolveSigner(activeDb, user.uid, {
          admin: callerAdminDoc?.name,
          fallback: rejectedByName || user.displayName || 'Ana yönetici',
        })),
        deviceCheck: await confirmSigner(),
      }
    : null;

  try {
    await withParaf((record) => runTransaction(activeDb, async (transaction) => {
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

      if (!user || !user.uid) {
        throw new Error('Bu onay aşaması için yetkiniz bulunmuyor: doğrulanmış oturum gereklidir.');
      }

      let refusedByPartnerGs = false;
      const hasSignedAnyStage = Object.values(liveData.approvals || {}).some(
        (s) => s && typeof s === 'object' && s.signerUid === user.uid
      );
      const isRequesterSelf = Boolean(liveData.requesterUid && liveData.requesterUid === user.uid);
      if (!isSuper && (hasSignedAnyStage || isRequesterSelf)) {
        throw new Error(
          'Bağımsız onay kuralı gereği kendi oluşturduğunuz veya daha önce imzaladığınız talebi reddedemezsiniz; işlemi başka bir yetkili yapmalıdır.'
        );
      }

      if (!isSuper) {
        if (liveData.status === 'PENDING_PARTNER') {
          const isVerifiedPartner = Boolean(
            liveData.partnerUid && liveData.partnerUid === user.uid
          );
          const isBureauOrDirector = Boolean(
            targetUnit &&
              callerAdminDoc &&
              canAdminManageUnit(targetUnit, callerAdminDoc, false, {
                user,
                activeAssignmentId: options?.activeAssignmentId,
                requiredPermission: ['leave.approve_bureau', 'leave.approve_director'],
                targetGroupIdx: liveData.groupIdx,
              })
          );
          if (!isVerifiedPartner && !isBureauOrDirector) {
            throw new Error(
              'Bu onay aşaması için yetkiniz bulunmuyor: PENDING_PARTNER talebi yalnızca doğrulanmış karşı personel veya yetkili yönetici tarafından reddedilebilir.'
            );
          }
        } else {
          if (!targetUnit || !callerAdminDoc) {
            throw new Error('Bu onay aşaması için yetkiniz bulunmuyor.');
          }
          const requiredPerms: AdminPermissionKey[] =
            liveData.status === 'PENDING_BUREAU' || liveData.status === 'PENDING_DIRECTOR'
              ? ['leave.approve_bureau', 'leave.approve_director']
              : ['leave.approve_gs', 'leave.approve_bureau', 'leave.approve_director'];
          const isGsStage = liveData.status === 'PENDING_GS' || liveData.status === 'PENDING';
          const mayReviewGroup = (groupIdx: number) =>
            (isGsStage ? supervisorGroupsFor(targetUnit, groupIdx) : [groupIdx]).some((targetGroupIdx) =>
              canAdminManageUnit(targetUnit, callerAdminDoc, false, {
                user,
                activeAssignmentId: options?.activeAssignmentId,
                requiredPermission: requiredPerms,
                targetGroupIdx,
              })
            );
          const allowed = mayReviewGroup(liveData.groupIdx);
          refusedByPartnerGs =
            !allowed &&
            liveData.status === 'PENDING_GS' &&
            needsPartnerGs(liveData, targetUnit) &&
            mayReviewGroup(gsSlotGroup(liveData, 'partnerGs'));
          if (!allowed && !refusedByPartnerGs) {
            throw new Error('Bu onay aşaması için yetkiniz bulunmuyor.');
          }
        }
      }

      const rawRejectedBy = clampString(
        rejectedByName || user?.displayName || user?.email || 'Yetkili',
        100,
        'Yetkili'
      );
      const safeRejectedBy = rawRejectedBy.startsWith('Vekâleten')
        ? rawRejectedBy.replace(/^Vekâleten(?:\s*[•·-]\s*)?/, '').trim() || 'Yetkili'
        : rawRejectedBy;

      const payload: Record<string, unknown> = {
        status: 'REJECTED',
        rejectedBy: safeRejectedBy,
        updatedAt: serverTimestamp(),
      };
      // Records which group's supervisor refused; the rules check the matching group.
      if (refusedByPartnerGs) {
        payload['approvals.partnerGs'] = sanitizeApprovalStamp({
          signedBy: safeRejectedBy,
          signerUid: user.uid,
          roleLabel: 'Karşı Grup Sorumlusu (GS)',
          signedAtIso: new Date().toISOString(),
          verificationCode: generateVerificationCode(),
          approved: false,
        });
      }

      if (cleanReason) {
        payload.rejectionReason = clampString(cleanReason, 200, '');
        const baseDesc = (existingDesc || liveData.desc || '').trim();
        const combined = baseDesc
          ? `${baseDesc} · Red Nedeni: ${cleanReason}`
          : `Red Nedeni: ${cleanReason}`;
        // Kısaltılmış gerekçe imzalanan açıklamadan ayrılamaz; sığmazsa yalnız kendi alanında durur.
        if (combined.length <= 240) payload.desc = combined;
      }

      transaction.update(reqRef, payload);
      if (record && signer) writeParaf(transaction, reqRef, 'rejected', liveData, '', signer);
    }));
  } catch (error) {
    if (
      error instanceof Error &&
      !('code' in error) &&
      (error.message.includes('zaten sonuçlandırılmış') ||
        error.message.includes('yetkiniz bulunmuyor') ||
        error.message.includes('bulunamadı') ||
        error.message.includes('Bağımsız') ||
        error.message.includes('bağımsız') ||
        error.message.includes('reddedemezsiniz'))
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

/** Whether the signed-in admin may permanently delete a pending request (mirrors the Firestore delete rule). */
export function canDeletePendingLeaveRequest(
  unit: InstitutionUnitDoc | null | undefined,
  req: Pick<UnitLeaveRequestDoc, 'groupIdx'>,
  myAdminDoc: AuthorizedAdminDoc | null | undefined,
  isSuperAdmin: boolean,
  options?: AdminPermissionHelperOptions
): boolean {
  return canAdminManageUnit(unit, myAdminDoc, isSuperAdmin, {
    ...options,
    requiredPermission: ['leave.delete', 'leave.approve_director'],
    targetGroupIdx: req.groupIdx,
  });
}

/**
 * Permanently deletes a request. A pending one stops notifying its reviewers; unlike a
 * rejection this is not an approval decision, so an admin who signed an earlier stage may
 * still clean it up. Finished requests are records: only a super admin may delete them.
 */
export async function deleteLeaveRequestInCloud(
  unitId: string,
  reqId: string,
  options?: {
    unit?: InstitutionUnitDoc | null;
    myAdminDoc?: AuthorizedAdminDoc | null;
    user?: (PermissibleAuthUser & { displayName?: string | null }) | null;
    activeAssignmentId?: string | null;
    /** The roster record stays and still shows the same report photo. */
    keepAttachment?: boolean;
  }
): Promise<void> {
  assertPreviewWritable();
  const activeDb = getActiveDb();
  const user = getActiveCloudAuthUser(options?.user);
  if (!user?.uid) throw new Error('Talebi silmek için doğrulanmış oturum gereklidir.');
  const isSuper = isVerifiedSuperAdminUser(user);
  const adminDoc = isSuper ? null : await resolveCallerAdminDocForWrite(activeDb, user, options?.myAdminDoc);
  const unit = isSuper ? null : await resolveTargetUnitForLeaveRequest(activeDb, unitId, options?.unit);
  const reqRef = doc(activeDb, 'units', unitId, 'leaveRequests', reqId);
  let attachmentPath = '';
  let refusal = '';

  try {
    await runTransaction(activeDb, async (transaction) => {
      attachmentPath = '';
      refusal = '';
      const snap = await transaction.get(reqRef);
      if (!snap.exists()) return; // Already removed by another admin.
      const live = snap.data() as UnitLeaveRequestDoc;
      if (!isSuper && !isLeaveRequestPendingStatus(live.status)) {
        refusal = 'Bu talep sonuçlandırılmış; biten talepleri yalnız süper yönetici silebilir.';
      } else if (
        !isSuper &&
        !canDeletePendingLeaveRequest(unit, live, adminDoc, false, {
          user,
          activeAssignmentId: options?.activeAssignmentId,
        })
      ) {
        refusal = 'Bu talebi silmek için yetkiniz bulunmuyor.';
      } else {
        attachmentPath = live.attachmentStoragePath || '';
        transaction.delete(reqRef);
      }
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `units/${unitId}/leaveRequests/${reqId}`);
  }
  if (refusal) throw new Error(refusal);
  if (attachmentPath && !options?.keepAttachment) await deletePrivateAttachmentFromStorage(attachmentPath);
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
  let timer: ReturnType<typeof setTimeout> | undefined;
  const stop = onSnapshot(doc(activeDb, 'authorizedAdmins', cleanEmail), snap => {
    clearTimeout(timer);
    if (!snap.exists()) return onResult(null);
    const rawDoc = snap.data() as AuthorizedAdminDoc;
    function refresh() {
      const now = Date.now();
      const next = [rawDoc.startsAtMs, rawDoc.endsAtMs].filter((t): t is number =>
        typeof t === 'number' && t > now && t < Number.MAX_SAFE_INTEGER).sort((a,b)=>a-b)[0];
      if (next) timer = setTimeout(refresh, Math.min(2147483647, next-now+10));
      if (rawDoc.suspended || (rawDoc.startsAtMs ?? 0) > now || (rawDoc.endsAtMs ?? Infinity) <= now)
        return onResult(null);
      const normalized = normalizeAuthorizedAdminDoc(rawDoc, cachedLoadedUnits);
      onResult({
        ...rawDoc,
        ...(rawDoc.needsReview === true ? { needsReview: true } : {}),
        assignments: rawDoc.assignments?.length ? rawDoc.assignments : normalized.effectiveAssignments,
      });
    }
    refresh();
  }, () => { clearTimeout(timer); onResult(null); });
  return () => { clearTimeout(timer); stop(); };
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
    if (rawDoc.suspended || (rawDoc.startsAtMs ?? 0) > Date.now() || (rawDoc.endsAtMs ?? Infinity) <= Date.now()) return null;
    const normalized = normalizeAuthorizedAdminDoc(rawDoc, cachedLoadedUnits);
    return {
      ...rawDoc,
      ...(rawDoc.needsReview === true ? { needsReview: true } : {}),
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
  options?: { addedByEmail?: string; onError?: () => void }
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
      options?.onError?.();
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
  const city = canonicalCity(clampString(assignment.city, 50, '').trim());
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
  roster?: { unitId: string; patch: { groupNames: string[]; groupMembers: string[] } | { unitSupervisorName: string } };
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

  if (!isSuper && (isRootSuperAdminEmail(cleanEmail) || cleanEmail === callerEmail)) {
    throw new Error('Bu işlem için yetkiniz bulunmuyor: kendi yetkinizi veya Süper Yönetici kaydını değiştiremezsiniz.');
  }

  const authoritativeCallerDoc = await resolveCallerAdminDocForWrite(activeDb, user, callerAdminDoc);
  const baseKnownUnits = options?.knownUnits ?? cachedLoadedUnits;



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

  const safeRole: AdminAuthorityRole = params.adminRole || (params.hierarchyTier === 'GROUP_ADMIN' ? 'GROUP_SUPERVISOR' : 'UNIT_SUPERVISOR');
  if (safeRole === 'ADMIN') throw new Error('Geçerli bir görev seçin.');
  const targetTier: Exclude<AdminHierarchyTier, 'SUPER_ADMIN' | 'PERSONNEL'> =
    params.hierarchyTier ||
    (safeRole === 'GROUP_SUPERVISOR' ? 'GROUP_ADMIN' : 'INSTITUTION_ADMIN');

  // Resolve caller's active scope when caller is not Super Admin
  const callerResolution = resolveEffectivePermissions({
    user,
    adminDoc: authoritativeCallerDoc,
    activeAssignmentId: resolveRequestedAssignmentId(options?.activeAssignmentId),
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
      throw new Error('Grup Sorumlusu ataması için geçerli bir kurum kodu zorunludur.');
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
        callerResolution.effectivePermissions
      );
      effectiveAssignPerms = defaultRolePerms.filter((p) => callerPermsSet.has(p));
    } else {
      effectiveAssignPerms = defaultRolePerms;
    }
  }

  // Grup Sorumluları yönetici paneli kullanmaz; kendi bireysel sayfalarından işlem yapar.
  if (targetTier === 'GROUP_ADMIN') {
    effectiveAssignPerms = effectiveAssignPerms.filter((p) => p !== 'admin.panel.access');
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

  if (!candidateAssignment) {
    throw new Error('Yönetici ataması için geçerli bir il ve görev kapsamı seçin.');
  }

  const cleanName = clampString(params.name, 100, cleanEmail.split('@')[0]);
  const safeName = cleanName.length >= 2 ? cleanName : 'Kurum İdari Büro Sorumlusu';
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
      if (alreadyExists && options?.roster && !existingSnap.data()?.assignments?.some(
        (a: AdminScopedAssignment) => a.tier === candidateAssignment.tier && a.unitId === candidateAssignment.unitId &&
          a.groupIdx === candidateAssignment.groupIdx && a.adminRole === candidateAssignment.adminRole
      )) throw new Error('Bu hesapta başka bir görev var. Önce yönetici panelinden atamayı düzenleyin.');
      if (params.assignmentId && !alreadyExists) throw new Error('Kayıt değişti. Listeyi yenileyin.');
      {
        const knownUnitsForDelegation = resolvedTargetUnit ? [resolvedTargetUnit, ...baseKnownUnits.filter(u => u.id !== resolvedTargetUnit.id)] : baseKnownUnits;
        const delegationRes = canDelegateAssignment({
          operation: alreadyExists ? 'admin.edit' : 'admin.create',
          callerUser: user,
          callerAdminDoc: authoritativeCallerDoc,
          targetAssignment: candidateAssignment,
          targetUnit: resolvedTargetUnit,
          activeCallerAssignmentId: resolveRequestedAssignmentId(options?.activeAssignmentId),
          knownUnits: knownUnitsForDelegation,
        });
        if (!delegationRes.allowed) {
          throw new Error(delegationRes.reason || 'Bu işlem için yetkiniz bulunmuyor.');
        }


      }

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

      {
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
        if (params.replaceExistingAssignments || (params.assignmentId && existingData && !existingData.assignments?.length)) {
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

          if (!params.assignmentId && !options?.roster && (sameIdIndex >= 0 || sameScopeIndex >= 0))
            throw new Error('Bu görev zaten mevcut. Düzenle seçeneğini kullanın.');
          if (params.assignmentId && sameIdIndex < 0 && existingData?.assignments?.length) {
            throw new Error('Görev değişti veya kaldırıldı. Listeyi yenileyin.');
          }
          if (sameScopeIndex >= 0 && sameIdIndex >= 0 && sameScopeIndex !== sameIdIndex)
            throw new Error('Bu kapsamda başka bir görev mevcut.');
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
          unitCode: primary.unitCode || '',
          adminRole: primary.adminRole || safeRole,
          assignedGroupIdx: primaryGroupIdx,
          hierarchyTier: primaryTier,
          city: primary.city,
          permissions: primary.permissions,
          assignments: nextAssignments,
          addedByEmail: alreadyExists && existingData?.addedByEmail ? existingData.addedByEmail : addedByEmail,
          updatedAt: serverTimestamp(),
        };

        if (options?.roster) {
          if (candidateAssignment.unitId !== options.roster.unitId) throw new Error('Atama kurumu uyuşmuyor.');
          transaction.update(doc(activeDb, 'units', options.roster.unitId), {
            ...options.roster.patch, updatedAt: serverTimestamp(),
          });
        }
        recordAdminEvent(transaction, activeDb, callerEmail, cleanEmail, alreadyExists ? 'Güncellendi' : 'Atandı', existingData?.assignments, nextAssignments);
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


    });
  } catch (error) {
    const code = (error as {code?: string} | null)?.code;
    if (code === 'permission-denied') {
      throw new Error('Firebase kaydı reddetti. Atama yetkinizi ve bu projede authorizedAdmins ile adminEvents kurallarının yayımlandığını kontrol edin.');
    }
    if (code === 'unavailable' || code === 'deadline-exceeded') {
      throw new Error('Firebase bağlantısı kurulamadı. Bağlantınızı ve yönetici listesini kontrol edip tekrar deneyin.');
    }
    if (error instanceof Error && !code) throw error;
    throw new Error('Yönetici ataması kaydedilemedi.' + (code ? ' Firebase (' + code + ')' : ''));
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

  if (!isSuper && (isRootSuperAdminEmail(cleanEmail) || cleanEmail === callerEmail)) {
    throw new Error('Bu işlem için yetkiniz bulunmuyor: kendi yetkinizi veya Süper Yönetici kaydını silemezsiniz.');
  }

  const authoritativeCallerDoc = await resolveCallerAdminDocForWrite(activeDb, user, callerAdminDoc);
  const baseKnownUnits = options?.knownUnits ?? cachedLoadedUnits;

  if (!isSuper && !resolveEffectivePermissions({
    user, adminDoc: authoritativeCallerDoc, activeAssignmentId: resolveRequestedAssignmentId(options?.activeAssignmentId),
    knownUnits: baseKnownUnits,
  }).effectivePermissions.includes('admin.delete')) throw new Error('Yönetici kaldırma izniniz yok.');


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
              operation: 'admin.delete',
              callerUser: user,
              callerAdminDoc: authoritativeCallerDoc,
              targetAssignment: rem,
              activeCallerAssignmentId: resolveRequestedAssignmentId(options?.activeAssignmentId),
              knownUnits: baseKnownUnits,
            });
            if (!check.allowed) {
              throw new Error(check.reason || 'Bu işlem için yetkiniz bulunmuyor.');
            }
          }
        }

        if (remaining.length > 0) {
          const primary = remaining[0];
          recordAdminEvent(transaction, activeDb, callerEmail, cleanEmail, "Görev kaldırıldı", existingData.assignments, remaining);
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
              operation: 'admin.delete',
            callerUser: user,
            callerAdminDoc: authoritativeCallerDoc,
            targetAssignment: assign,
            activeCallerAssignmentId: resolveRequestedAssignmentId(options?.activeAssignmentId),
            knownUnits: baseKnownUnits,
          });
          if (!check.allowed) {
            throw new Error(check.reason || 'Bu işlem için yetkiniz bulunmuyor.');
          }
        }
      }

      recordAdminEvent(transaction, activeDb, callerEmail, cleanEmail, "Yönetici kaldırıldı", existingData.assignments);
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
  unitCode?: string;
  personName: string;
  groupIdx: number;
  existingLocks?: UnitProfileLockDoc[];
  isAdmin?: boolean;
  user?: (PermissibleAuthUser & { displayName?: string | null }) | null;
}): Promise<UnitProfileLockDoc> {
  const activeDb = getActiveDb();
  const user = getActiveCloudAuthUser(params.user);
  if (!user || !user.uid || user.emailVerified === false) {
    throw new Error(
      'Profilinizi kimlik korumasına almak için doğrulanmış Google hesabınızla giriş yapmalısınız.'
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
  const cleanUnitCode = params.unitCode ? normalizeUnitCodeKey(params.unitCode).slice(0, 40) : undefined;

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
  const lockRef = doc(activeDb, 'units', params.unitId, 'profileLocks', personKey);
  const safeGroupIdx = Math.max(0, Math.min(9, Math.round(params.groupIdx)));

  // Double-check live server doc to prevent race conditions (never rely on cross-unit existence oracle)
  try {
    const existingSnap = await getDoc(lockRef).catch(() => null);
    if (existingSnap && existingSnap.exists()) {
      const existingData = existingSnap.data() as UnitProfileLockDoc;
      if (existingData.ownerUid !== user.uid) {
        throw new Error(
          `"${existingData.personName}" profili başka bir doğrulanmış Google hesabına kilitlidir.`
        );
      }
      if (existingData.verificationStatus !== 'VERIFIED') {
        throw new Error(
          'INVITATION_REQUIRED: Doğrulanmamış veya inceleme durumundaki profil kilidi davet veya yönetici onayı olmadan doğrulanamaz.'
        );
      }
      const updatePayload: Record<string, unknown> = {
        personnelKey: personKey,
        personName: cleanName,
        ownerDisplayLabel: 'Doğrulanmış Google Hesabı',
        updatedAt: serverTimestamp(),
      };
      if (cleanUnitCode) {
        updatePayload.unitCode = cleanUnitCode;
      }
      await updateDoc(lockRef, updatePayload);
      return {
        ...existingData,
        id: personKey,
        ...(cleanUnitCode ? { unitCode: cleanUnitCode } : {}),
        personKey,
        personnelKey: personKey,
        personName: cleanName,
        groupIdx: existingData.groupIdx,
        verificationStatus: 'VERIFIED',
      };
    }

    const payload: Record<string, unknown> = {
      unitId: params.unitId,
      ...(cleanUnitCode ? { unitCode: cleanUnitCode } : {}),
      personKey,
      personnelKey: personKey,
      personName: cleanName,
      groupIdx: safeGroupIdx,
      ownerUid: user.uid,
      ownerDisplayLabel: 'Doğrulanmış Google Hesabı',
      verificationStatus: 'VERIFIED',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    try {
      await setDoc(lockRef, payload);
    } catch (writeErr) {
      const msg = writeErr instanceof Error ? writeErr.message : String(writeErr);
      if (msg.includes('PERMISSION_DENIED') || msg.includes('permission-denied') || msg.includes('Missing or insufficient permissions')) {
        throw new Error(
          'INVITATION_REQUIRED: Henüz sahiplenilmemiş personel kaydını bağlamak için tek kullanımlık yönetici daveti veya yönetici onayı zorunludur.'
        );
      }
      throw writeErr;
    }

    return {
      id: personKey,
      unitId: params.unitId,
      ...(cleanUnitCode ? { unitCode: cleanUnitCode } : {}),
      personKey,
      personnelKey: personKey,
      personName: cleanName,
      groupIdx: safeGroupIdx,
      ownerUid: user.uid,
      ownerDisplayLabel: 'Doğrulanmış Google Hesabı',
      verificationStatus: 'VERIFIED',
    };
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes('kilitlidir') || error.message.includes('INVITATION_REQUIRED'))
    ) {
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
  user?: (PermissibleAuthUser & { displayName?: string | null }) | null;
}): Promise<void> {
  const activeDb = getActiveDb();
  const user = getActiveCloudAuthUser(params.user);
  if (!user || !user.uid || user.emailVerified === false) {
    throw new Error('Profil kilidini kaldırmak için Google hesabınızla giriş yapmalısınız.');
  }
  const path = `units/${params.unitId}/profileLocks/${params.personKey}`;
  try {
    await deleteDoc(doc(activeDb, 'units', params.unitId, 'profileLocks', params.personKey));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
    throw error;
  }
}

/**
 * AŞAMA 6.4A.1: Generates a high-entropy 256-bit (32-byte) URL-safe random token (`base64url`).
 * Raw token is NEVER stored in Firestore; only its SHA-256 hex digest (`tokenHash`) is persisted.
 */
export function generateSecureInvitationToken(byteLength = 32): string {
  const safeLen = Math.max(32, Math.min(64, Math.floor(byteLength)));
  const bytes = new Uint8Array(safeLen);
  if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.getRandomValues === 'function') {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    throw new Error('CRYPTO_UNAVAILABLE: Güvenli rastgele sayı üreteci (CSPRNG) kullanılamıyor.');
  }
  // RFC 4648 Base64URL encoding without padding (43 chars for 32 bytes / 256-bit entropy)
  const b64UrlAlphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i];
    const hasB1 = i + 1 < bytes.length;
    const hasB2 = i + 2 < bytes.length;
    const b1 = hasB1 ? bytes[i + 1] : 0;
    const b2 = hasB2 ? bytes[i + 2] : 0;

    out += b64UrlAlphabet[(b0 >> 2) & 0x3f];
    out += b64UrlAlphabet[((b0 & 0x03) << 4) | ((b1 >> 4) & 0x0f)];
    if (hasB1) {
      out += b64UrlAlphabet[((b1 & 0x0f) << 2) | ((b2 >> 6) & 0x03)];
    }
    if (hasB2) {
      out += b64UrlAlphabet[b2 & 0x3f];
    }
  }
  return out;
}

/**
 * AŞAMA 6.4A.1: Computes the 64-character lowercase SHA-256 hex digest of a raw invitation token.
 */
export async function hashPersonnelInvitationToken(rawToken: string): Promise<string> {
  const clean = (rawToken || '').trim();
  if (clean.length < 16 || clean.length > 256) {
    throw new Error('INVITATION_INVALID: Geçersiz davet kodu formatı.');
  }
  if (
    typeof globalThis.crypto === 'undefined' ||
    !globalThis.crypto.subtle ||
    typeof globalThis.crypto.subtle.digest !== 'function'
  ) {
    throw new Error('CRYPTO_UNAVAILABLE: SHA-256 özetleme motoru kullanılamıyor.');
  }
  const encoded = new TextEncoder().encode(clean);
  const digestBuffer = await globalThis.crypto.subtle.digest('SHA-256', encoded);
  const hashBytes = new Uint8Array(digestBuffer);
  let hex = '';
  for (let i = 0; i < hashBytes.length; i++) {
    hex += hashBytes[i].toString(16).padStart(2, '0');
  }
  return hex;
}

const DEFAULT_INVITATION_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
const MAX_INVITATION_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

/**
 * AŞAMA 6.4A.1: Creates a single-use, time-bounded, personnel-bound cryptographic invitation
 * (`/units/{unitId}/personnelInvitations/{tokenHash}`).
 *
 * Enforces:
 * - Only scope-authorized Admins (`personnel.edit`, `personnel.create`, or `personnel.approve` on target unit & groupIdx) or Super Admin can create invitations.
 * - Target personnel must exist uniquely in the unit's official roster at `groupIdx` and must not already be locked in `profileLocks`.
 * - Prevents uncontrolled multiple active invitations for the same `personnelKey` (`ACTIVE_INVITATION_EXISTS` unless `revokeExistingActive === true`).
 * - Stores ONLY `tokenHash` (64-char SHA-256 hex) in Firestore — NEVER the raw token.
 */
export async function createPersonnelInvitationInCloud(
  params: CreatePersonnelInvitationInput & { db?: Firestore | null }
): Promise<CreatePersonnelInvitationResult> {
  const activeDb = getActiveDb(params.db);
  const user = getActiveCloudAuthUser(params.user);

  if (!user || !user.uid || user.emailVerified !== true) {
    throw new Error(
      'UNAUTHENTICATED: Personel daveti oluşturmak için e-posta doğrulaması tamamlanmış yönetici oturumu gereklidir.'
    );
  }

  const cleanUnitId = (params.unitId || '').trim();
  const cleanUnitCode = normalizeUnitCodeKey(params.unitCode);
  const cleanInputName = clampString(params.personName, 100, '');
  if (!cleanUnitId || !cleanUnitCode || cleanUnitCode.length < 2) {
    throw new Error('INVALID_UNIT: Geçerli bir kurum kimliği (unitId) ve kurum kodu (unitCode) zorunludur.');
  }
  if (cleanInputName.length < 2) {
    throw new Error('INVALID_PERSONNEL: Geçerli bir personel adı (en az 2 karakter) zorunludur.');
  }

  const derivedKey = buildPersonLockKey(cleanInputName);
  const targetPersonnelKey = (params.personnelKey || derivedKey).trim();
  if (!derivedKey || derivedKey.length < 2 || targetPersonnelKey !== derivedKey) {
    throw new Error(
      'PERSONNEL_KEY_MISMATCH: Personel tekil anahtarı (personnelKey) personel adıyla tam eşleşmelidir.'
    );
  }

  if (!Number.isInteger(params.groupIdx) || params.groupIdx < 0) {
    throw new Error('GROUP_IDX_MISMATCH: Geçersiz nöbet grubu indeksi (groupIdx).');
  }

  const unitSnap = await getDoc(doc(activeDb, 'units', cleanUnitId));
  if (!unitSnap.exists()) {
    throw new Error(`UNIT_NOT_FOUND: "${cleanUnitId}" kurumu bulunamadı.`);
  }
  const unitData = { ...(unitSnap.data() as Omit<InstitutionUnitDoc, 'id'>), id: cleanUnitId };
  const authoritativeUnitCode = normalizeUnitCodeKey(unitData.unitCode);
  if (authoritativeUnitCode !== cleanUnitCode) {
    throw new Error(
      `UNIT_CODE_MISMATCH: Girilen kurum kodu (${cleanUnitCode}) kurumun resmi koduyla (${authoritativeUnitCode}) uyuşmuyor.`
    );
  }

  const numGroups = typeof unitData.numGroups === 'number' ? unitData.numGroups : 0;
  if (params.groupIdx < 0 || params.groupIdx >= numGroups) {
    throw new Error(
      `GROUP_IDX_MISMATCH: Grup indeksi (${params.groupIdx}) kurumun geçerli grup aralığı (0..${numGroups - 1}) dışında.`
    );
  }

  // Verify caller Admin scope permission for this exact unit and groupIdx
  const isSuper = Boolean(params.isSuperAdmin) || isVerifiedSuperAdminUser(user);
  const callerAdminDoc = await resolveCallerAdminDocForWrite(activeDb, user, params.callerAdminDoc);
  const scopeRes = resolveEffectivePermissions({
    user,
    isSuperAdmin: isSuper,
    adminDoc: callerAdminDoc,
    unit: unitData,
    targetGroupIdx: params.groupIdx,
    knownUnits: [unitData],
  });
  const canManagePersonnelInScope =
    scopeRes.allowed &&
    (['personnel.edit', 'personnel.create', 'personnel.approve'] as const).some((perm) =>
      hasAdminPermission({
        user,
        isSuperAdmin: isSuper,
        adminDoc: callerAdminDoc,
        unit: unitData,
        targetGroupIdx: params.groupIdx,
        permission: perm,
        knownUnits: [unitData],
      })
    );

  if (!canManagePersonnelInScope) {
    throw new Error(
      `FORBIDDEN_SCOPE: Bu kurum (${authoritativeUnitCode}) veya nöbet grubu (Grup ${params.groupIdx + 1}) için personel daveti oluşturma yetkiniz bulunmamaktadır.`
    );
  }

  // Verify target personnel exists uniquely in official roster
  const matchingRosterEntries: Array<{ groupIdx: number; memberName: string; key: string }> = [];
  for (let g = 0; g < numGroups; g++) {
    const slotList = resolveSlotPersonnelList(unitData.groupNames?.[g], unitData.groupMembers?.[g]);
    for (const memberName of slotList) {
      const memberKey = buildPersonLockKey(memberName);
      if (memberKey === targetPersonnelKey) {
        matchingRosterEntries.push({ groupIdx: g, memberName, key: memberKey });
      }
    }
  }
  if (matchingRosterEntries.length > 1) {
    throw new Error(
      `NEEDS_MANUAL_REVIEW: "${cleanInputName}" (${targetPersonnelKey}) kurum listesinde mükerrer bulundu.`
    );
  }
  if (matchingRosterEntries.length === 0) {
    throw new Error(
      `PERSONNEL_NOT_FOUND: "${cleanInputName}" (${targetPersonnelKey}) kurumun resmi personel listesinde bulunamadı.`
    );
  }
  const officialEntry = matchingRosterEntries[0];
  if (!isSamePersonNameTR(officialEntry.memberName, cleanInputName)) {
    throw new Error('PERSONNEL_NAME_MISMATCH: Personel adı resmi kayıtla birebir eşleşmiyor.');
  }
  if (officialEntry.groupIdx !== params.groupIdx) {
    throw new Error(
      `GROUP_IDX_MISMATCH: "${officialEntry.memberName}" resmi listede ${officialEntry.groupIdx + 1}. Grupta kayıtlıdır.`
    );
  }

  // Ensure personnel is not already locked to an existing account
  const existingLockSnap = await getDoc(
    doc(activeDb, 'units', cleanUnitId, 'profileLocks', targetPersonnelKey)
  );
  if (existingLockSnap.exists()) {
    throw new Error(
      `CONFLICT: "${officialEntry.memberName}" (${targetPersonnelKey}) kaydı zaten doğrulanmış bir kullanıcı hesabına bağlıdır.`
    );
  }

  const nowMs = Date.now();
  const ttlMs =
    typeof params.expiresInMs === 'number'
      ? Math.max(1000, Math.min(MAX_INVITATION_TTL_MS, Math.floor(params.expiresInMs)))
      : DEFAULT_INVITATION_TTL_MS;
  const expiresAtMs = nowMs + ttlMs;

  // Query existing invitations in this group scope to prevent multiple uncontrolled active invitations
  const groupInvSnap = await getDocs(
    query(
      collection(activeDb, 'units', cleanUnitId, 'personnelInvitations'),
      where('unitId', '==', cleanUnitId),
      where('groupIdx', '==', officialEntry.groupIdx)
    )
  );
  const activeInvDocs: PersonnelInvitationDoc[] = [];
  groupInvSnap.forEach((d) => {
    const data = d.data() as Omit<PersonnelInvitationDoc, 'id'>;
    if (
      data.personnelKey === targetPersonnelKey &&
      data.status === 'ACTIVE' &&
      typeof data.expiresAtMs === 'number' &&
      data.expiresAtMs > nowMs
    ) {
      activeInvDocs.push({ ...data, id: d.id });
    }
  });

  if (activeInvDocs.length > 0 && params.revokeExistingActive !== true) {
    throw new Error(
      `ACTIVE_INVITATION_EXISTS: "${officialEntry.memberName}" (${targetPersonnelKey}) için zaten aktif bir davet bulunmaktadır. Yeni davet oluşturmak için önce mevcut daveti iptal edin veya revokeExistingActive=true kullanın.`
    );
  }

  const rawToken = generateSecureInvitationToken(32);
  const tokenHash = await hashPersonnelInvitationToken(rawToken);

  const batch = writeBatch(activeDb);
  for (const oldInv of activeInvDocs) {
    batch.update(doc(activeDb, 'units', cleanUnitId, 'personnelInvitations', oldInv.tokenHash), {
      status: 'REVOKED',
      revokedByUid: String(user.uid),
      revokedAtMs: nowMs,
      updatedAt: serverTimestamp(),
    });
  }

  const invRef = doc(activeDb, 'units', cleanUnitId, 'personnelInvitations', tokenHash);
  batch.set(invRef, {
    unitId: cleanUnitId,
    unitCode: authoritativeUnitCode,
    personnelKey: targetPersonnelKey,
    personName: officialEntry.memberName,
    groupIdx: officialEntry.groupIdx,
    tokenHash,
    status: 'ACTIVE',
    expiresAtMs,
    consumedByUid: '',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  await batch.commit();

  const invitationDoc: PersonnelInvitationDoc = {
    id: tokenHash,
    unitId: cleanUnitId,
    unitCode: authoritativeUnitCode,
    personnelKey: targetPersonnelKey,
    personName: officialEntry.memberName,
    groupIdx: officialEntry.groupIdx,
    tokenHash,
    status: 'ACTIVE',
    expiresAtMs,
    consumedByUid: '',
  };

  return {
    invitation: invitationDoc,
    rawToken,
    tokenHash,
  };
}

/**
 * AŞAMA 6.4A.1: Revokes an active one-time personnel invitation so it can never be consumed.
 */
export async function revokePersonnelInvitationInCloud(params: {
  unitId: string;
  tokenHash?: string;
  rawToken?: string;
  user?: (PermissibleAuthUser & { displayName?: string | null }) | null;
  callerAdminDoc?: AuthorizedAdminDoc | null;
  isSuperAdmin?: boolean;
  db?: Firestore | null;
}): Promise<void> {
  const activeDb = getActiveDb(params.db);
  const user = getActiveCloudAuthUser(params.user);
  if (!user || !user.uid || user.emailVerified !== true) {
    throw new Error('UNAUTHENTICATED: Davet iptali için doğrulanmış yönetici oturumu gereklidir.');
  }

  const cleanUnitId = (params.unitId || '').trim();
  const targetHash = params.tokenHash
    ? params.tokenHash.trim().toLowerCase()
    : params.rawToken
    ? await hashPersonnelInvitationToken(params.rawToken)
    : '';
  if (!cleanUnitId || !/^[a-f0-9]{64}$/.test(targetHash)) {
    throw new Error('INVITATION_INVALID: Geçerli bir unitId ve 64 karakterlik tokenHash zorunludur.');
  }

  const [unitSnap, invSnap] = await Promise.all([
    getDoc(doc(activeDb, 'units', cleanUnitId)),
    getDoc(doc(activeDb, 'units', cleanUnitId, 'personnelInvitations', targetHash)),
  ]);
  if (!unitSnap.exists()) {
    throw new Error(`UNIT_NOT_FOUND: "${cleanUnitId}" kurumu bulunamadı.`);
  }
  if (!invSnap.exists()) {
    throw new Error('INVITATION_NOT_FOUND: İptal edilecek davet kaydı bulunamadı.');
  }

  const unitData = { ...(unitSnap.data() as Omit<InstitutionUnitDoc, 'id'>), id: cleanUnitId };
  const invData = invSnap.data() as PersonnelInvitationDoc;

  const isSuper = Boolean(params.isSuperAdmin) || isVerifiedSuperAdminUser(user);
  const callerAdminDoc = await resolveCallerAdminDocForWrite(activeDb, user, params.callerAdminDoc);
  const scopeRes = resolveEffectivePermissions({
    user,
    isSuperAdmin: isSuper,
    adminDoc: callerAdminDoc,
    unit: unitData,
    targetGroupIdx: invData.groupIdx,
    knownUnits: [unitData],
  });
  const canRevokeInScope =
    scopeRes.allowed &&
    (['personnel.edit', 'personnel.create', 'personnel.approve'] as const).some((perm) =>
      hasAdminPermission({
        user,
        isSuperAdmin: isSuper,
        adminDoc: callerAdminDoc,
        unit: unitData,
        targetGroupIdx: invData.groupIdx,
        permission: perm,
        knownUnits: [unitData],
      })
    );

  if (!canRevokeInScope) {
    throw new Error(
      'FORBIDDEN_SCOPE: Bu kurum veya nöbet grubundaki personel davetini iptal etme yetkiniz bulunmamaktadır.'
    );
  }

  if (invData.status !== 'ACTIVE') {
    throw new Error(`INVITATION_NOT_ACTIVE: Davet zaten "${invData.status}" durumunda.`);
  }

  await updateDoc(doc(activeDb, 'units', cleanUnitId, 'personnelInvitations', targetHash), {
    status: 'REVOKED',
    revokedByUid: String(user.uid),
    revokedAtMs: Date.now(),
    updatedAt: serverTimestamp(),
  });
}

/**
 * AŞAMA 6.4A & 6.4A.1: Atomically links a verified Firebase Auth user account (`uid`, `emailVerified === true`)
 * to an official unit personnel record across `/units/{unitId}/profileLocks/{personnelKey}` and `/userProfiles/{uid}`
 * inside a single Firestore transaction.
 *
 * Stage 6.4A.1 Ownership Proof Enforcement:
 * - Unlinked personnel records (`profileLocks` empty and no pre-bound `personnelDirectory` ownership)
 *   CANNOT be claimed merely by knowing `unitCode`, `personName`, and `groupIdx`.
 * - Requires a valid, active, unexpired one-time cryptographic `invitationToken` bound to the exact
 *   `unitId`, `unitCode`, `personnelKey`, and `groupIdx`, which is atomically marked `CONSUMED` in the same transaction.
 */
export async function linkPersonnelAccountInCloud(
  params: LinkPersonnelAccountInput & {
    simulateFailureAfterLockWrite?: boolean;
    db?: Firestore | null;
  }
): Promise<LinkPersonnelAccountResult> {
  const activeDb = getActiveDb(params.db);
  const user = getActiveCloudAuthUser(params.user);

  // 1. Verify Firebase Auth session (uid + emailVerified)
  if (!user || !user.uid || user.emailVerified !== true) {
    throw new Error(
      'UNAUTHENTICATED: Personel hesap eşleştirmesi için e-posta doğrulaması tamamlanmış (emailVerified=true) oturum gereklidir.'
    );
  }

  const cleanUnitId = (params.unitId || '').trim();
  const cleanUnitCode = normalizeUnitCodeKey(params.unitCode);
  const cleanInputName = clampString(params.personName, 100, '');
  if (!cleanUnitId || !cleanUnitCode || cleanUnitCode.length < 2) {
    throw new Error('INVALID_UNIT: Geçerli bir kurum kimliği (unitId) ve kurum kodu (unitCode) zorunludur.');
  }
  if (cleanInputName.length < 2) {
    throw new Error('INVALID_PERSONNEL: Geçerli bir personel adı (en az 2 karakter) zorunludur.');
  }

  const derivedKey = buildPersonLockKey(cleanInputName);
  const targetPersonnelKey = (params.personnelKey || derivedKey).trim();
  if (
    !derivedKey ||
    derivedKey.length < 2 ||
    !targetPersonnelKey ||
    targetPersonnelKey !== derivedKey
  ) {
    throw new Error(
      'PERSONNEL_KEY_MISMATCH: Personel tekil anahtarı (personnelKey) personel adıyla tam eşleşmelidir; isim benzerliğiyle otomatik eşleştirme yapılamaz.'
    );
  }

  if (!Number.isInteger(params.groupIdx) || params.groupIdx < 0) {
    throw new Error('GROUP_IDX_MISMATCH: Geçersiz nöbet grubu indeksi (groupIdx).');
  }

  const hasRawToken = typeof params.invitationToken === 'string' && params.invitationToken.trim().length > 0;
  const computedTokenHash = hasRawToken
    ? await hashPersonnelInvitationToken(params.invitationToken!.trim())
    : '';

  // Pre-transaction check: ensure this UID does not already hold a different profileLock in this unit
  const existingLocksForUidSnap = await getDocs(
    query(
      collection(activeDb, 'units', cleanUnitId, 'profileLocks'),
      where('unitId', '==', cleanUnitId),
      where('ownerUid', '==', user.uid)
    )
  );
  let userAlreadyOwnsTargetLock = false;
  for (const d of existingLocksForUidSnap.docs) {
    const lk = d.data() as Partial<UnitProfileLockDoc>;
    const lkKey = (lk.personnelKey || lk.personKey || d.id || '').trim();
    if (lkKey && lkKey !== targetPersonnelKey) {
      throw new Error(
        `CONFLICT: Kullanıcı hesabınız (${user.uid}) bu kurumda zaten "${lkKey}" personel kaydına bağlıdır. Aynı UID ikinci bir personel kaydına bağlanamaz.`
      );
    }
    if (lkKey === targetPersonnelKey) {
      userAlreadyOwnsTargetLock = true;
    }
  }

  const unitRef = doc(activeDb, 'units', cleanUnitId);
  const lockRef = doc(activeDb, 'units', cleanUnitId, 'profileLocks', targetPersonnelKey);
  const userProfileRef = doc(activeDb, 'userProfiles', user.uid);
  const invRef = computedTokenHash
    ? doc(activeDb, 'units', cleanUnitId, 'personnelInvitations', computedTokenHash)
    : null;

  try {
    const txResult = await runTransaction(activeDb, async (tx) => {
      const userProfileSnap = await tx.get(userProfileRef);
      if (userProfileSnap.exists()) {
        const preExistingProfile = userProfileSnap.data() as UserCloudProfileDoc;
        const preBoundKey = (preExistingProfile.personnelKey || preExistingProfile.personKey || '').trim();
        const preActiveUnitId = (preExistingProfile.activeUnitId || '').trim();
        if (preBoundKey && preActiveUnitId && preActiveUnitId !== cleanUnitId) {
          throw new Error(
            `CONFLICT: Bu hesap zaten başka bir kurum kaydına bağlıdır (${preActiveUnitId}/${preBoundKey}). Kurum değişikliği için yetkili yönetici onayıyla atomik devir gereklidir.`
          );
        }
      }

      const [unitSnap, lockSnap, invSnap] = await Promise.all([
        tx.get(unitRef),
        userAlreadyOwnsTargetLock ? tx.get(lockRef) : Promise.resolve(null),
        invRef ? tx.get(invRef) : Promise.resolve(null),
      ]);

      if (!unitSnap.exists()) {
        throw new Error(`UNIT_NOT_FOUND: "${cleanUnitId}" kurumu bulunamadı.`);
      }

      const unitData = unitSnap.data() as InstitutionUnitDoc;
      const authoritativeUnitCode = normalizeUnitCodeKey(unitData.unitCode);
      if (!authoritativeUnitCode || authoritativeUnitCode !== cleanUnitCode) {
        throw new Error(
          `UNIT_CODE_MISMATCH: Girilen kurum kodu (${cleanUnitCode}) kurumun resmi koduyla (${authoritativeUnitCode}) uyuşmuyor.`
        );
      }

      const numGroups = typeof unitData.numGroups === 'number' ? unitData.numGroups : 0;
      if (params.groupIdx < 0 || params.groupIdx >= numGroups) {
        throw new Error(
          `GROUP_IDX_MISMATCH: Grup indeksi (${params.groupIdx}) kurumun geçerli grup aralığı (0..${numGroups - 1}) dışında.`
        );
      }

      // Scan official roster across all groups in the unit to detect exact matches and duplicates
      const matchingRosterEntries: Array<{ groupIdx: number; memberName: string; key: string }> = [];
      for (let g = 0; g < numGroups; g++) {
        const slotList = resolveSlotPersonnelList(unitData.groupNames?.[g], unitData.groupMembers?.[g]);
        for (const memberName of slotList) {
          const memberKey = buildPersonLockKey(memberName);
          if (memberKey === targetPersonnelKey) {
            matchingRosterEntries.push({ groupIdx: g, memberName, key: memberKey });
          }
        }
      }

      // Rule 8: Ambiguous or duplicate personnel name in the unit MUST be rejected with NEEDS_MANUAL_REVIEW
      if (matchingRosterEntries.length > 1) {
        throw new Error(
          `NEEDS_MANUAL_REVIEW: "${cleanInputName}" (${targetPersonnelKey}) anahtarı kurum listesinde ${matchingRosterEntries.length} kez (mükerrer/belirsiz) bulundu. Otomatik eşleştirme reddedildi.`
        );
      }

      // Rule 7: Zero fuzzy / name-similarity auto-matching; person must exist by exact deterministic key
      if (matchingRosterEntries.length === 0) {
        throw new Error(
          `PERSONNEL_NOT_FOUND: "${cleanInputName}" (${targetPersonnelKey}) kurumun resmi personel listesinde bulunamadı. İsim benzerliğiyle otomatik eşleştirme yapılmaz.`
        );
      }

      const officialEntry = matchingRosterEntries[0];
      if (!isSamePersonNameTR(officialEntry.memberName, cleanInputName)) {
        throw new Error(
          `PERSONNEL_NAME_MISMATCH: Personel adı resmi kayıtla birebir eşleşmiyor.`
        );
      }

      // Rule 2: Person's groupIdx must match their official group in the unit
      if (officialEntry.groupIdx !== params.groupIdx) {
        throw new Error(
          `GROUP_IDX_MISMATCH: "${officialEntry.memberName}" resmi listede ${officialEntry.groupIdx + 1}. Grupta (groupIdx=${officialEntry.groupIdx}) kayıtlıdır; gönderilen groupIdx=${params.groupIdx} geçersizdir.`
        );
      }

      // Rule 5: Same personnel record cannot be bound to a second UID
      if (lockSnap && lockSnap.exists()) {
        const existingLock = lockSnap.data() as UnitProfileLockDoc;
        if (existingLock.ownerUid && existingLock.ownerUid !== user.uid) {
          throw new Error(
            `CONFLICT: "${officialEntry.memberName}" (${targetPersonnelKey}) kaydı zaten başka bir kullanıcı hesabına (UID) bağlıdır.`
          );
        }
        const existingLockStatus = existingLock.verificationStatus || 'UNVERIFIED';
        if (
          existingLockStatus === 'CONFLICT' ||
          existingLockStatus === 'NEEDS_MANUAL_REVIEW' ||
          (existingLockStatus !== 'VERIFIED' && !computedTokenHash)
        ) {
          throw new Error(
            `CONFLICT: "${targetPersonnelKey}" profil kilidi "${existingLockStatus}" durumunda olduğu için otomatik eşleştirme engellendi.`
          );
        }
      }

      // Rule 6: Same UID cannot be bound to a second personnel record or overwrite another unit binding
      if (userProfileSnap.exists()) {
        const existingProfile = userProfileSnap.data() as UserCloudProfileDoc;
        const existingBoundKey = (
          existingProfile.personnelKey ||
          existingProfile.personKey ||
          (existingProfile.activeUnitId === cleanUnitId && existingProfile.workerName
            ? buildPersonLockKey(existingProfile.workerName)
            : '')
        ).trim();
        const existingActiveUnitId = String(existingProfile.activeUnitId || '').trim();

        if (existingBoundKey && existingActiveUnitId && existingActiveUnitId !== cleanUnitId) {
          throw new Error(
            `CONFLICT: Kullanıcı hesabınız (${user.uid}) zaten başka bir kuruma ("${existingActiveUnitId}") bağlıdır. Kurum değişikliği yalnızca yetkili atomik devir ile yapılabilir.`
          );
        }
        if (existingBoundKey && existingBoundKey !== targetPersonnelKey) {
          throw new Error(
            `CONFLICT: Kullanıcı hesabınız (${user.uid}) zaten "${existingBoundKey}" personel kaydına bağlıdır. Aynı UID ikinci bir personel kaydına bağlanamaz.`
          );
        }
        if (
          existingProfile.verificationStatus === 'CONFLICT' ||
          existingProfile.verificationStatus === 'NEEDS_MANUAL_REVIEW' ||
          (existingBoundKey &&
            existingProfile.verificationStatus &&
            existingProfile.verificationStatus !== 'VERIFIED')
        ) {
          throw new Error(
            `CONFLICT: Kullanıcı profiliniz "${existingProfile.verificationStatus}" durumunda olduğu için işlem reddedildi.`
          );
        }
      }

      const nowMs = Date.now();
      if (computedTokenHash) {
        if (!invRef || !invSnap || !invSnap.exists()) {
          throw new Error('INVITATION_INVALID: Geçersiz veya bulunamayan personel davet kodu.');
        }
        const invData = invSnap.data() as PersonnelInvitationDoc;
        if (invData.status === 'REVOKED') {
          throw new Error(
            'INVITATION_REVOKED: Bu personel daveti yönetici tarafından iptal edilmiştir (REVOKED).'
          );
        }
        if (invData.status === 'CONSUMED' || invData.consumedByUid) {
          throw new Error(
            'INVITATION_ALREADY_CONSUMED: Bu tek kullanımlık personel daveti daha önce kullanılmıştır (CONSUMED).'
          );
        }
        if (invData.status !== 'ACTIVE') {
          throw new Error(`INVITATION_INVALID: Davet durumu aktif değil (${invData.status}).`);
        }
        if (typeof invData.expiresAtMs !== 'number' || invData.expiresAtMs <= nowMs) {
          throw new Error('INVITATION_EXPIRED: Bu personel davetinin geçerlilik süresi dolmuştur.');
        }
        if (
          invData.unitId !== cleanUnitId ||
          normalizeUnitCodeKey(invData.unitCode) !== authoritativeUnitCode
        ) {
          throw new Error(
            `INVITATION_SCOPE_MISMATCH: Davet kodu bu kuruma (${authoritativeUnitCode}) ait değildir.`
          );
        }
        if (
          invData.personnelKey !== targetPersonnelKey ||
          !isSamePersonNameTR(invData.personName, officialEntry.memberName) ||
          invData.groupIdx !== officialEntry.groupIdx
        ) {
          throw new Error(
            `INVITATION_PERSONNEL_MISMATCH: Davet kodu "${officialEntry.memberName}" (${targetPersonnelKey}, Grup ${officialEntry.groupIdx + 1}) kaydına ait değildir; başka bir personel için kullanılamaz.`
          );
        }

        // Write 0: Atomically mark the one-time invitation as CONSUMED
        tx.update(invRef, {
          status: 'CONSUMED',
          consumedByUid: String(user.uid),
          consumedAtMs: nowMs,
          updatedAt: serverTimestamp(),
        });
      }

      const existingUserProfileData = userProfileSnap.exists()
        ? (userProfileSnap.data() as UserCloudProfileDoc)
        : null;
      const safeCity = clampString(params.activeUnitCity || unitData.city, 50, 'Kütahya');
      const safeRole: AppRoleMode =
        params.appRoleMode === 'admin' || params.appRoleMode === 'personnel'
          ? params.appRoleMode
          : existingUserProfileData?.appRoleMode === 'admin'
            ? 'admin'
            : 'personnel';
      const resolvedTheme =
        typeof params.theme === 'string' && params.theme.trim().length >= 2
          ? clampString(params.theme, 20, 'dark')
          : typeof existingUserProfileData?.theme === 'string' &&
              existingUserProfileData.theme.trim().length >= 2
            ? clampString(existingUserProfileData.theme, 20, 'dark')
            : 'dark';
      const resolvedStartTab: 'home' | 'calendar' =
        params.defaultStartTab === 'calendar' || params.defaultStartTab === 'home'
          ? params.defaultStartTab
          : existingUserProfileData?.defaultStartTab === 'calendar'
            ? 'calendar'
            : 'home';
      const resolvedKvkkAccepted =
        typeof params.kvkkAccepted === 'boolean'
          ? params.kvkkAccepted
          : typeof existingUserProfileData?.kvkkAccepted === 'boolean'
            ? existingUserProfileData.kvkkAccepted
            : true;

      // Write 1: /units/{unitId}/profileLocks/{personnelKey}
      if (lockSnap && lockSnap.exists()) {
        tx.update(lockRef, {
          unitCode: authoritativeUnitCode,
          personnelKey: targetPersonnelKey,
          personName: officialEntry.memberName,
          ownerDisplayLabel: 'Doğrulanmış Google Hesabı',
          ...(computedTokenHash
            ? { verificationStatus: 'VERIFIED', proofTokenHash: computedTokenHash }
            : {}),
          updatedAt: serverTimestamp(),
        });
      } else {
        tx.set(lockRef, {
          unitId: cleanUnitId,
          unitCode: authoritativeUnitCode,
          personKey: targetPersonnelKey,
          personnelKey: targetPersonnelKey,
          personName: officialEntry.memberName,
          groupIdx: officialEntry.groupIdx,
          ownerUid: user.uid,
          ownerDisplayLabel: 'Doğrulanmış Google Hesabı',
          verificationStatus: 'VERIFIED',
          ...(computedTokenHash ? { proofTokenHash: computedTokenHash } : {}),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      if (params.simulateFailureAfterLockWrite) {
        throw new Error('TRANSACTION_ABORTED: Atomik transaction testi için kasıtlı hata.');
      }

      // Write 2: /userProfiles/{uid} (Preserves existing preferences & createdAt when document exists)
      if (userProfileSnap.exists()) {
        tx.update(userProfileRef, {
          activeUnitId: cleanUnitId,
          activeUnitCity: safeCity,
          unitCode: authoritativeUnitCode,
          appRoleMode: safeRole,
          workerName: officialEntry.memberName,
          personKey: targetPersonnelKey,
          personnelKey: targetPersonnelKey,
          myGroupIdx: officialEntry.groupIdx,
          groupIdx: officialEntry.groupIdx,
          verificationStatus: 'VERIFIED',
          ...(computedTokenHash ? { proofTokenHash: computedTokenHash } : {}),
          kvkkAccepted: resolvedKvkkAccepted,
          theme: resolvedTheme.length >= 2 ? resolvedTheme : 'dark',
          defaultStartTab: resolvedStartTab,
          updatedAt: serverTimestamp(),
        });
      } else {
        tx.set(userProfileRef, {
          ownerUid: user.uid,
          activeUnitId: cleanUnitId,
          activeUnitCity: safeCity,
          unitCode: authoritativeUnitCode,
          appRoleMode: safeRole,
          workerName: officialEntry.memberName,
          personKey: targetPersonnelKey,
          personnelKey: targetPersonnelKey,
          myGroupIdx: officialEntry.groupIdx,
          groupIdx: officialEntry.groupIdx,
          verificationStatus: 'VERIFIED',
          ...(computedTokenHash ? { proofTokenHash: computedTokenHash } : {}),
          kvkkAccepted: resolvedKvkkAccepted,
          theme: resolvedTheme.length >= 2 ? resolvedTheme : 'dark',
          defaultStartTab: resolvedStartTab,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      const profileLockDoc: UnitProfileLockDoc = {
        id: targetPersonnelKey,
        unitId: cleanUnitId,
        unitCode: authoritativeUnitCode,
        personKey: targetPersonnelKey,
        personnelKey: targetPersonnelKey,
        personName: officialEntry.memberName,
        groupIdx: officialEntry.groupIdx,
        ownerUid: String(user.uid),
        ownerDisplayLabel: 'Doğrulanmış Google Hesabı',
        verificationStatus: 'VERIFIED',
        ...(computedTokenHash ? { proofTokenHash: computedTokenHash } : {}),
      };

      const userProfileDoc: UserCloudProfileDoc = {
        ownerUid: String(user.uid),
        activeUnitId: cleanUnitId,
        activeUnitCity: safeCity,
        unitCode: authoritativeUnitCode,
        appRoleMode: safeRole,
        workerName: officialEntry.memberName,
        personKey: targetPersonnelKey,
        personnelKey: targetPersonnelKey,
        myGroupIdx: officialEntry.groupIdx,
        groupIdx: officialEntry.groupIdx,
        verificationStatus: 'VERIFIED',
        ...(computedTokenHash ? { proofTokenHash: computedTokenHash } : {}),
        kvkkAccepted: resolvedKvkkAccepted,
        theme: (resolvedTheme.length >= 2 ? resolvedTheme : 'dark') as AppThemeId,
        defaultStartTab: resolvedStartTab,
        ...(Array.isArray(existingUserProfileData?.deletedAnnouncementIds)
          ? { deletedAnnouncementIds: existingUserProfileData.deletedAnnouncementIds }
          : {}),
        ...(Array.isArray(existingUserProfileData?.deletedRejectedReqIds)
          ? { deletedRejectedReqIds: existingUserProfileData.deletedRejectedReqIds }
          : {}),
      };

      return {
        status: 'VERIFIED' as const,
        ownerUid: String(user.uid),
        unitId: cleanUnitId,
        unitCode: authoritativeUnitCode,
        personnelKey: targetPersonnelKey,
        personName: officialEntry.memberName,
        groupIdx: officialEntry.groupIdx,
        ...(computedTokenHash ? { proofTokenHash: computedTokenHash } : {}),
        profileLock: profileLockDoc,
        userProfile: userProfileDoc,
      };
    });

    return txResult;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (
      !computedTokenHash &&
      (msg.includes('PERMISSION_DENIED') ||
        msg.includes('permission-denied') ||
        msg.includes('Missing or insufficient permissions'))
    ) {
      throw new Error(
        `INVITATION_REQUIRED: "${cleanInputName}" (${targetPersonnelKey}) kaydını sahiplenmek için geçerli bir tek kullanımlık personel daveti (invitationToken) veya yönetici onayı zorunludur.`
      );
    }
    if (
      computedTokenHash &&
      (msg.includes('PERMISSION_DENIED') ||
        msg.includes('permission-denied') ||
        msg.includes('Missing or insufficient permissions'))
    ) {
      throw new Error(
        'INVITATION_ALREADY_CONSUMED: Bu tek kullanımlık personel daveti daha önce kullanılmıştır veya bu davet üzerinde erişim yetkiniz bulunmamaktadır.'
      );
    }
    throw err;
  }
}

/**
 * AŞAMA 6.4A.1: Dedicated one-time invitation consumption entry point.
 * Validates and atomically consumes `invitationToken`, creating `profileLocks` and `userProfiles` in a single transaction.
 */
export async function consumePersonnelInvitationInCloud(
  params: ConsumePersonnelInvitationInput & {
    db?: Firestore | null;
  }
): Promise<LinkPersonnelAccountResult> {
  const cleanToken = (params.invitationToken || '').trim();
  if (!cleanToken) {
    throw new Error('INVITATION_REQUIRED: Geçerli bir tek kullanımlık personel davet kodu (invitationToken) zorunludur.');
  }
  return linkPersonnelAccountInCloud({
    ...params,
    invitationToken: cleanToken,
  });
}

/**
 * AŞAMA 6.4A.1: Auditable manual Admin approval flow for linking a verified personnel user account (`targetOwnerUid`)
 * to an official personnel record when an invitation token cannot be used.
 *
 * Enforces:
 * - Caller must be an authenticated, `emailVerified === true` Admin with scope-authorized permission
 *   (`personnel.edit`, `personnel.create`, or `personnel.approve`) on the target unit AND `groupIdx`.
 * - Anti-self-claim: Admin CANNOT manually approve linking their own UID (`SELF_APPROVAL_FORBIDDEN`).
 * - Mandatory audit record in `/units/{unitId}/manualLinkApprovals/{approvalId}` written atomically
 *   in the same transaction as `/units/{unitId}/profileLocks/{personnelKey}` and `/userProfiles/{targetOwnerUid}`.
 */
export async function approveManualPersonnelAccountLinkInCloud(
  params: ApproveManualPersonnelLinkInput & { db?: Firestore | null }
): Promise<LinkPersonnelAccountResult> {
  const activeDb = getActiveDb(params.db);
  const user = getActiveCloudAuthUser(params.user);

  if (!user || !user.uid || user.emailVerified !== true) {
    throw new Error(
      'UNAUTHENTICATED: Manuel personel eşleştirme onayı için doğrulanmış yönetici oturumu gereklidir.'
    );
  }

  const cleanTargetUid = (params.targetOwnerUid || '').trim();
  if (!cleanTargetUid || !/^[a-zA-Z0-9_\-]{1,128}$/.test(cleanTargetUid)) {
    throw new Error('INVALID_TARGET_UID: Bağlanacak kullanıcı hesabı kimliği (targetOwnerUid) geçersiz.');
  }
  if (cleanTargetUid === user.uid) {
    throw new Error(
      'SELF_APPROVAL_FORBIDDEN: Yönetici kendi kullanıcı hesabını (UID) manuel onay akışıyla personel kaydına bağlayamaz.'
    );
  }

  const cleanReason = clampString(params.reason, 300, '');
  if (cleanReason.length < 3) {
    throw new Error('INVALID_APPROVAL_REASON: Manuel eşleştirme onayı için en az 3 karakterlik gerekçe zorunludur.');
  }

  const cleanUnitId = (params.unitId || '').trim();
  const cleanUnitCode = normalizeUnitCodeKey(params.unitCode);
  const cleanInputName = clampString(params.personName, 100, '');
  if (!cleanUnitId || !cleanUnitCode || cleanUnitCode.length < 2) {
    throw new Error('INVALID_UNIT: Geçerli bir kurum kimliği (unitId) ve kurum kodu (unitCode) zorunludur.');
  }
  if (cleanInputName.length < 2) {
    throw new Error('INVALID_PERSONNEL: Geçerli bir personel adı (en az 2 karakter) zorunludur.');
  }

  const derivedKey = buildPersonLockKey(cleanInputName);
  const targetPersonnelKey = (params.personnelKey || derivedKey).trim();
  if (!derivedKey || derivedKey.length < 2 || targetPersonnelKey !== derivedKey) {
    throw new Error(
      'PERSONNEL_KEY_MISMATCH: Personel tekil anahtarı (personnelKey) personel adıyla tam eşleşmelidir.'
    );
  }

  if (!Number.isInteger(params.groupIdx) || params.groupIdx < 0) {
    throw new Error('GROUP_IDX_MISMATCH: Geçersiz nöbet grubu indeksi (groupIdx).');
  }

  const unitSnapPre = await getDoc(doc(activeDb, 'units', cleanUnitId));
  if (!unitSnapPre.exists()) {
    throw new Error(`UNIT_NOT_FOUND: "${cleanUnitId}" kurumu bulunamadı.`);
  }
  const unitDataPre = { ...(unitSnapPre.data() as Omit<InstitutionUnitDoc, 'id'>), id: cleanUnitId };
  const authoritativeUnitCodePre = normalizeUnitCodeKey(unitDataPre.unitCode);
  if (authoritativeUnitCodePre !== cleanUnitCode) {
    throw new Error(
      `UNIT_CODE_MISMATCH: Girilen kurum kodu (${cleanUnitCode}) kurumun resmi koduyla (${authoritativeUnitCodePre}) uyuşmuyor.`
    );
  }

  // Verify caller Admin scope permission for this exact unit and groupIdx
  const isSuper = Boolean(params.isSuperAdmin) || isVerifiedSuperAdminUser(user);
  const callerAdminDoc = await resolveCallerAdminDocForWrite(activeDb, user, params.callerAdminDoc);
  const scopeRes = resolveEffectivePermissions({
    user,
    isSuperAdmin: isSuper,
    adminDoc: callerAdminDoc,
    unit: unitDataPre,
    targetGroupIdx: params.groupIdx,
    knownUnits: [unitDataPre],
  });
  const canApproveInScope =
    scopeRes.allowed &&
    (['personnel.edit', 'personnel.create', 'personnel.approve'] as const).some((perm) =>
      hasAdminPermission({
        user,
        isSuperAdmin: isSuper,
        adminDoc: callerAdminDoc,
        unit: unitDataPre,
        targetGroupIdx: params.groupIdx,
        permission: perm,
        knownUnits: [unitDataPre],
      })
    );

  if (!canApproveInScope) {
    throw new Error(
      `FORBIDDEN_SCOPE: Bu kurum (${authoritativeUnitCodePre}) veya nöbet grubu (Grup ${params.groupIdx + 1}) için manuel personel eşleştirme onayı verme yetkiniz bulunmamaktadır.`
    );
  }

  // Pre-transaction check: ensure targetOwnerUid does not already hold a different profileLock in this unit
  const isGroupScopedApprover = !isSuper && scopeRes.effectiveTier === 'GROUP_ADMIN';
  const existingLocksForTargetSnap = await getDocs(
    isGroupScopedApprover
      ? query(
          collection(activeDb, 'units', cleanUnitId, 'profileLocks'),
          where('unitId', '==', cleanUnitId),
          where('groupIdx', '==', params.groupIdx),
          where('ownerUid', '==', cleanTargetUid)
        )
      : query(
          collection(activeDb, 'units', cleanUnitId, 'profileLocks'),
          where('unitId', '==', cleanUnitId),
          where('ownerUid', '==', cleanTargetUid)
        )
  );
  for (const d of existingLocksForTargetSnap.docs) {
    const lk = d.data() as Partial<UnitProfileLockDoc>;
    const lkKey = (lk.personnelKey || lk.personKey || d.id || '').trim();
    if (lkKey && lkKey !== targetPersonnelKey) {
      throw new Error(
        `CONFLICT: Hedef kullanıcı hesabı (${cleanTargetUid}) bu kurumda zaten "${lkKey}" personel kaydına bağlıdır.`
      );
    }
  }

  const approvalId = `mla_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  const unitRef = doc(activeDb, 'units', cleanUnitId);
  const lockRef = doc(activeDb, 'units', cleanUnitId, 'profileLocks', targetPersonnelKey);
  const targetProfileRef = doc(activeDb, 'userProfiles', cleanTargetUid);
  const approvalRef = doc(activeDb, 'units', cleanUnitId, 'manualLinkApprovals', approvalId);

  const txResult = await runTransaction(activeDb, async (tx) => {
    const [unitSnap, lockSnap, targetProfileSnap] = await Promise.all([
      tx.get(unitRef),
      tx.get(lockRef),
      tx.get(targetProfileRef),
    ]);

    if (!unitSnap.exists()) {
      throw new Error(`UNIT_NOT_FOUND: "${cleanUnitId}" kurumu bulunamadı.`);
    }

    const unitData = unitSnap.data() as InstitutionUnitDoc;
    const authoritativeUnitCode = normalizeUnitCodeKey(unitData.unitCode);
    const numGroups = typeof unitData.numGroups === 'number' ? unitData.numGroups : 0;
    if (params.groupIdx < 0 || params.groupIdx >= numGroups) {
      throw new Error(
        `GROUP_IDX_MISMATCH: Grup indeksi (${params.groupIdx}) kurumun geçerli grup aralığı dışında.`
      );
    }

    const matchingRosterEntries: Array<{ groupIdx: number; memberName: string; key: string }> = [];
    for (let g = 0; g < numGroups; g++) {
      const slotList = resolveSlotPersonnelList(unitData.groupNames?.[g], unitData.groupMembers?.[g]);
      for (const memberName of slotList) {
        const memberKey = buildPersonLockKey(memberName);
        if (memberKey === targetPersonnelKey) {
          matchingRosterEntries.push({ groupIdx: g, memberName, key: memberKey });
        }
      }
    }
    if (matchingRosterEntries.length > 1) {
      throw new Error(
        `NEEDS_MANUAL_REVIEW: "${cleanInputName}" (${targetPersonnelKey}) kurum listesinde mükerrer bulundu.`
      );
    }
    if (matchingRosterEntries.length === 0) {
      throw new Error(
        `PERSONNEL_NOT_FOUND: "${cleanInputName}" (${targetPersonnelKey}) kurumun resmi personel listesinde bulunamadı.`
      );
    }
    const officialEntry = matchingRosterEntries[0];
    if (!isSamePersonNameTR(officialEntry.memberName, cleanInputName)) {
      throw new Error('PERSONNEL_NAME_MISMATCH: Personel adı resmi kayıtla birebir eşleşmiyor.');
    }
    if (officialEntry.groupIdx !== params.groupIdx) {
      throw new Error(
        `GROUP_IDX_MISMATCH: "${officialEntry.memberName}" resmi listede ${officialEntry.groupIdx + 1}. Grupta kayıtlıdır.`
      );
    }

    if (lockSnap.exists()) {
      const existingLock = lockSnap.data() as UnitProfileLockDoc;
      if (existingLock.ownerUid && existingLock.ownerUid !== cleanTargetUid) {
        throw new Error(
          `CONFLICT: "${officialEntry.memberName}" (${targetPersonnelKey}) kaydı zaten başka bir kullanıcı hesabına bağlıdır.`
        );
      }
    }

    const existingTargetProfile = targetProfileSnap.exists()
      ? (targetProfileSnap.data() as UserCloudProfileDoc)
      : null;
    if (existingTargetProfile) {
      const existingBoundKey = (
        existingTargetProfile.personnelKey ||
        existingTargetProfile.personKey ||
        ''
      ).trim();
      if (
        existingTargetProfile.activeUnitId === cleanUnitId &&
        existingBoundKey &&
        existingBoundKey !== targetPersonnelKey
      ) {
        throw new Error(
          `CONFLICT: Hedef kullanıcı hesabı (${cleanTargetUid}) bu kurumda zaten "${existingBoundKey}" personel kaydına bağlıdır.`
        );
      }
    }

    const safeDisplayLabel = clampString(
      params.targetOwnerDisplayLabel || 'Yönetici Onaylı Hesap',
      40,
      'Yönetici Onaylı Hesap'
    );
    const cleanAdminEmail = clampString(
      (user.email || '').trim().toLowerCase(),
      120,
      'admin@vardiya112.local'
    );
    const safeCity = clampString(unitData.city, 50, 'Kütahya');
    const preservedTheme =
      typeof existingTargetProfile?.theme === 'string' &&
      existingTargetProfile.theme.trim().length >= 2
        ? clampString(existingTargetProfile.theme, 20, 'dark')
        : 'dark';
    const preservedStartTab: 'home' | 'calendar' =
      existingTargetProfile?.defaultStartTab === 'calendar' ? 'calendar' : 'home';
    const preservedKvkkAccepted =
      typeof existingTargetProfile?.kvkkAccepted === 'boolean'
        ? existingTargetProfile.kvkkAccepted
        : false;
    const preservedRoleMode: AppRoleMode =
      existingTargetProfile?.appRoleMode === 'admin' ? 'admin' : 'personnel';

    // Write 0: Mandatory ManualLinkApproval audit document
    tx.set(approvalRef, {
      approvalId,
      unitId: cleanUnitId,
      unitCode: authoritativeUnitCode,
      personnelKey: targetPersonnelKey,
      personName: officialEntry.memberName,
      groupIdx: officialEntry.groupIdx,
      targetOwnerUid: cleanTargetUid,
      targetOwnerDisplayLabel: safeDisplayLabel,
      approvedByUid: String(user.uid),
      approvedByEmail: cleanAdminEmail,
      reason: cleanReason,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    // Write 1: /units/{unitId}/profileLocks/{personnelKey} (Preserves createdAt if lock already exists)
    if (lockSnap.exists()) {
      tx.update(lockRef, {
        unitCode: authoritativeUnitCode,
        personnelKey: targetPersonnelKey,
        personName: officialEntry.memberName,
        groupIdx: officialEntry.groupIdx,
        ownerUid: cleanTargetUid,
        ownerDisplayLabel: safeDisplayLabel,
        verificationStatus: 'VERIFIED',
        manualApprovalId: approvalId,
        approvedByUid: String(user.uid),
        updatedAt: serverTimestamp(),
      });
    } else {
      tx.set(lockRef, {
        unitId: cleanUnitId,
        unitCode: authoritativeUnitCode,
        personKey: targetPersonnelKey,
        personnelKey: targetPersonnelKey,
        personName: officialEntry.memberName,
        groupIdx: officialEntry.groupIdx,
        ownerUid: cleanTargetUid,
        ownerDisplayLabel: safeDisplayLabel,
        verificationStatus: 'VERIFIED',
        manualApprovalId: approvalId,
        approvedByUid: String(user.uid),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    // Write 2: /userProfiles/{targetOwnerUid} (Preserves existing preferences & createdAt when document exists)
    if (targetProfileSnap.exists()) {
      tx.update(targetProfileRef, {
        activeUnitId: cleanUnitId,
        activeUnitCity: safeCity,
        unitCode: authoritativeUnitCode,
        appRoleMode: preservedRoleMode,
        workerName: officialEntry.memberName,
        personKey: targetPersonnelKey,
        personnelKey: targetPersonnelKey,
        myGroupIdx: officialEntry.groupIdx,
        groupIdx: officialEntry.groupIdx,
        verificationStatus: 'VERIFIED',
        manualApprovalId: approvalId,
        kvkkAccepted: preservedKvkkAccepted,
        theme: preservedTheme,
        defaultStartTab: preservedStartTab,
        updatedAt: serverTimestamp(),
      });
    } else {
      tx.set(targetProfileRef, {
        ownerUid: cleanTargetUid,
        activeUnitId: cleanUnitId,
        activeUnitCity: safeCity,
        unitCode: authoritativeUnitCode,
        appRoleMode: 'personnel',
        workerName: officialEntry.memberName,
        personKey: targetPersonnelKey,
        personnelKey: targetPersonnelKey,
        myGroupIdx: officialEntry.groupIdx,
        groupIdx: officialEntry.groupIdx,
        verificationStatus: 'VERIFIED',
        manualApprovalId: approvalId,
        // Aydınlatma metnini kişi kendisi onaylar; yönetici onun yerine işaretleyemez.
        kvkkAccepted: false,
        theme: 'dark',
        defaultStartTab: 'home',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    const profileLockDoc: UnitProfileLockDoc = {
      id: targetPersonnelKey,
      unitId: cleanUnitId,
      unitCode: authoritativeUnitCode,
      personKey: targetPersonnelKey,
      personnelKey: targetPersonnelKey,
      personName: officialEntry.memberName,
      groupIdx: officialEntry.groupIdx,
      ownerUid: cleanTargetUid,
      ownerDisplayLabel: safeDisplayLabel,
      verificationStatus: 'VERIFIED',
      manualApprovalId: approvalId,
      approvedByUid: String(user.uid),
    };

    const userProfileDoc: UserCloudProfileDoc = {
      ownerUid: cleanTargetUid,
      activeUnitId: cleanUnitId,
      activeUnitCity: safeCity,
      unitCode: authoritativeUnitCode,
      appRoleMode: preservedRoleMode,
      workerName: officialEntry.memberName,
      personKey: targetPersonnelKey,
      personnelKey: targetPersonnelKey,
      myGroupIdx: officialEntry.groupIdx,
      groupIdx: officialEntry.groupIdx,
      verificationStatus: 'VERIFIED',
      manualApprovalId: approvalId,
      kvkkAccepted: preservedKvkkAccepted,
      theme: preservedTheme as AppThemeId,
      defaultStartTab: preservedStartTab,
      ...(Array.isArray(existingTargetProfile?.deletedAnnouncementIds)
        ? { deletedAnnouncementIds: existingTargetProfile.deletedAnnouncementIds }
        : {}),
      ...(Array.isArray(existingTargetProfile?.deletedRejectedReqIds)
        ? { deletedRejectedReqIds: existingTargetProfile.deletedRejectedReqIds }
        : {}),
    };

    return {
      status: 'VERIFIED' as const,
      ownerUid: cleanTargetUid,
      unitId: cleanUnitId,
      unitCode: authoritativeUnitCode,
      personnelKey: targetPersonnelKey,
      personName: officialEntry.memberName,
      groupIdx: officialEntry.groupIdx,
      manualApprovalId: approvalId,
      profileLock: profileLockDoc,
      userProfile: userProfileDoc,
    };
  });

  return txResult;
}

/**
 * AŞAMA 6.4A: Cross-verifies `/userProfiles/{uid}` and `/units/{unitId}/profileLocks/{personnelKey}`.
 * Neither document alone is trusted; any missing document or mismatch across `ownerUid`, `unitId`,
 * `unitCode`, `personnelKey`, `groupIdx`, or `verificationStatus` returns `consistent: false` (`CONFLICT` / `UNVERIFIED`).
 */
export async function verifyPersonnelAccountLinkConsistencyInCloud(params: {
  unitId: string;
  unitCode?: string;
  personnelKey: string;
  groupIdx?: number;
  user?: (PermissibleAuthUser & { displayName?: string | null }) | null;
  db?: Firestore | null;
}): Promise<PersonnelConsistencyCheckResult> {
  const activeDb = getActiveDb(params.db);
  const user = getActiveCloudAuthUser(params.user);
  const cleanUnitId = (params.unitId || '').trim();
  const cleanUnitCode = params.unitCode ? normalizeUnitCodeKey(params.unitCode) : '';
  const cleanKey = (params.personnelKey || '').trim();

  if (!user || !user.uid || user.emailVerified !== true) {
    return {
      consistent: false,
      status: 'UNVERIFIED',
      reason: 'Doğrulanmış kullanıcı oturumu (emailVerified=true) bulunamadı.',
      ownerUid: user?.uid || '',
      unitId: cleanUnitId,
      unitCode: cleanUnitCode,
      personnelKey: cleanKey,
      groupIdx: params.groupIdx ?? -1,
    };
  }

  if (!cleanUnitId || !cleanKey) {
    return {
      consistent: false,
      status: 'UNVERIFIED',
      reason: 'unitId veya personnelKey eksik.',
      ownerUid: user.uid,
      unitId: cleanUnitId,
      unitCode: cleanUnitCode,
      personnelKey: cleanKey,
      groupIdx: params.groupIdx ?? -1,
    };
  }

  const [lockSnap, profileSnap] = await Promise.all([
    getDoc(doc(activeDb, 'units', cleanUnitId, 'profileLocks', cleanKey)).catch(() => null),
    getDoc(doc(activeDb, 'userProfiles', user.uid)),
  ]);

  if (!lockSnap || !lockSnap.exists() || !profileSnap.exists()) {
    return {
      consistent: false,
      status: (lockSnap && lockSnap.exists()) || profileSnap.exists() ? 'CONFLICT' : 'UNVERIFIED',
      reason:
        'Tek bir koleksiyondaki kayıt tek başına güvenilir kabul edilmez; hem userProfiles hem profileLocks kaydı mevcut olmalıdır.',
      ownerUid: user.uid,
      unitId: cleanUnitId,
      unitCode: cleanUnitCode,
      personnelKey: cleanKey,
      groupIdx: params.groupIdx ?? -1,
    };
  }

  const lockData = lockSnap.data() as UnitProfileLockDoc;
  const profData = profileSnap.data() as UserCloudProfileDoc;

  const lockStatus = lockData.verificationStatus || 'UNVERIFIED';
  const profStatus = profData.verificationStatus || 'UNVERIFIED';
  if (lockStatus !== 'VERIFIED' || profStatus !== 'VERIFIED') {
    return {
      consistent: false,
      status: 'CONFLICT',
      reason: `Doğrulama durumu geçersiz (lock=${lockStatus}, profile=${profStatus}).`,
      ownerUid: user.uid,
      unitId: cleanUnitId,
      unitCode: cleanUnitCode,
      personnelKey: cleanKey,
      groupIdx: lockData.groupIdx,
    };
  }

  if (lockData.ownerUid !== user.uid || profData.ownerUid !== user.uid) {
    return {
      consistent: false,
      status: 'CONFLICT',
      reason: 'ownerUid uyuşmazlığı tespit edildi.',
      ownerUid: user.uid,
      unitId: cleanUnitId,
      unitCode: cleanUnitCode,
      personnelKey: cleanKey,
      groupIdx: lockData.groupIdx,
    };
  }

  if (lockData.unitId !== cleanUnitId || profData.activeUnitId !== cleanUnitId) {
    return {
      consistent: false,
      status: 'CONFLICT',
      reason: 'unitId / activeUnitId uyuşmazlığı tespit edildi.',
      ownerUid: user.uid,
      unitId: cleanUnitId,
      unitCode: cleanUnitCode,
      personnelKey: cleanKey,
      groupIdx: lockData.groupIdx,
    };
  }

  const lockPersonKey = (lockData.personnelKey || lockData.personKey || '').trim();
  const profPersonKey = (profData.personnelKey || profData.personKey || '').trim();
  if (
    lockData.personKey !== cleanKey ||
    lockPersonKey !== cleanKey ||
    (profPersonKey && profPersonKey !== cleanKey)
  ) {
    return {
      consistent: false,
      status: 'CONFLICT',
      reason: 'personnelKey / personKey uyuşmazlığı tespit edildi.',
      ownerUid: user.uid,
      unitId: cleanUnitId,
      unitCode: cleanUnitCode,
      personnelKey: cleanKey,
      groupIdx: lockData.groupIdx,
    };
  }

  const profGroupIdx = typeof profData.groupIdx === 'number' ? profData.groupIdx : profData.myGroupIdx;
  if (
    lockData.groupIdx !== profData.myGroupIdx ||
    lockData.groupIdx !== profGroupIdx ||
    (params.groupIdx !== undefined && lockData.groupIdx !== params.groupIdx)
  ) {
    return {
      consistent: false,
      status: 'CONFLICT',
      reason: 'groupIdx / myGroupIdx uyuşmazlığı tespit edildi.',
      ownerUid: user.uid,
      unitId: cleanUnitId,
      unitCode: cleanUnitCode,
      personnelKey: cleanKey,
      groupIdx: lockData.groupIdx,
    };
  }

  const lockUnitCode = lockData.unitCode ? normalizeUnitCodeKey(lockData.unitCode) : '';
  const profUnitCode = profData.unitCode ? normalizeUnitCodeKey(profData.unitCode) : '';
  if (
    (lockUnitCode && profUnitCode && lockUnitCode !== profUnitCode) ||
    (cleanUnitCode && lockUnitCode && lockUnitCode !== cleanUnitCode) ||
    (cleanUnitCode && profUnitCode && profUnitCode !== cleanUnitCode)
  ) {
    return {
      consistent: false,
      status: 'CONFLICT',
      reason: 'unitCode uyuşmazlığı tespit edildi.',
      ownerUid: user.uid,
      unitId: cleanUnitId,
      unitCode: lockUnitCode || profUnitCode || cleanUnitCode,
      personnelKey: cleanKey,
      groupIdx: lockData.groupIdx,
    };
  }

  return {
    consistent: true,
    status: 'VERIFIED',
    ownerUid: user.uid,
    unitId: cleanUnitId,
    unitCode: lockUnitCode || profUnitCode || cleanUnitCode,
    personnelKey: cleanKey,
    groupIdx: lockData.groupIdx,
  };
}

/**
 * AŞAMA 6.4A: Fetches the signed-in personnel user's own private `/personnelDirectory/{personnelKey}` record
 * ONLY after verifying cross-collection consistency between `/userProfiles/{uid}` and `/profileLocks/{personnelKey}`.
 */
export async function getVerifiedSelfPersonnelDirectoryRecordFromCloud(params: {
  unit: InstitutionUnitDoc;
  personnelKey: string;
  user?: (PermissibleAuthUser & { displayName?: string | null }) | null;
  db?: Firestore | null;
}): Promise<PersonnelDirectoryDoc | null> {
  const activeDb = getActiveDb(params.db);
  const consistency = await verifyPersonnelAccountLinkConsistencyInCloud({
    unitId: params.unit.id,
    unitCode: params.unit.unitCode,
    personnelKey: params.personnelKey,
    user: params.user,
    db: params.db,
  });

  if (!consistency.consistent) {
    throw new Error(
      `CONFLICT: ${consistency.reason || 'userProfiles ve profileLocks kayıtları tutarsız.'}`
    );
  }

  const snap = await getDoc(
    doc(activeDb, 'units', params.unit.id, 'personnelDirectory', consistency.personnelKey)
  );
  if (!snap.exists()) return null;
  return { ...(snap.data() as Omit<PersonnelDirectoryDoc, 'id'>), id: snap.id };
}

/**
 * AŞAMA 6.4A: Compatibility layer between `personnelDirectory` and `units.groupMembers`.
 * Uses validated `personnelDirectory` entries when present and falls back to `unit.groupMembers`
 * without deleting `groupMembers` or exposing private fields (`phone`, `email`, `employeeCode`, `privateNotes`).
 */
export function resolveUnitPersonnelRosterCompat(params: {
  unit: InstitutionUnitDoc;
  directoryDocs?: PersonnelDirectoryDoc[] | null;
}): Array<{
  personnelKey: string;
  personName: string;
  groupIdx: number;
  source: 'personnelDirectory' | 'groupMembers_fallback';
  ownerUid: string;
  isGroupSupervisor: boolean;
  title: string;
}> {
  const { unit, directoryDocs } = params;
  const numGroups = typeof unit.numGroups === 'number' ? unit.numGroups : 0;
  const unitCodeNorm = normalizeUnitCodeKey(unit.unitCode);
  const byKey = new Map<
    string,
    {
      personnelKey: string;
      personName: string;
      groupIdx: number;
      source: 'personnelDirectory' | 'groupMembers_fallback';
      ownerUid: string;
      isGroupSupervisor: boolean;
      title: string;
    }
  >();

  // 1. Authoritative validated personnelDirectory entries first
  for (const d of directoryDocs || []) {
    if (!d || d.unitId !== unit.id) continue;
    if (d.unitCode && normalizeUnitCodeKey(d.unitCode) !== unitCodeNorm) continue;
    if (!Number.isInteger(d.groupIdx) || d.groupIdx < 0 || d.groupIdx >= numGroups) continue;
    const key = (d.personKey || buildPersonLockKey(d.personName)).trim();
    if (!key) continue;
    byKey.set(key, {
      personnelKey: key,
      personName: d.personName,
      groupIdx: d.groupIdx,
      source: 'personnelDirectory',
      ownerUid: d.ownerUid || '',
      isGroupSupervisor: Boolean(d.isGroupSupervisor),
      title: d.title || '',
    });
  }

  // 2. Safe fallback from unit.groupMembers for any roster member not yet in personnelDirectory
  for (let g = 0; g < numGroups; g++) {
    const members = resolveSlotPersonnelList(unit.groupNames?.[g], unit.groupMembers?.[g]);
    for (const memberName of members) {
      const key = buildPersonLockKey(memberName);
      if (!key || byKey.has(key)) continue;
      byKey.set(key, {
        personnelKey: key,
        personName: memberName,
        groupIdx: g,
        source: 'groupMembers_fallback',
        ownerUid: '',
        isGroupSupervisor: false,
        title: '',
      });
    }
  }

  return Array.from(byKey.values());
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

  // 3. Non-shift / external Birim Sorumlusu (unitSupervisorName) on person-based units (e.g. daytime Teknik / Güvenlik supervisor)
  const cleanUnitSupervisor = (unit.unitSupervisorName || '').trim();
  if (cleanUnitSupervisor) {
    if (cleanNames.some((cand) => isSamePersonNameTR(cleanUnitSupervisor, cand))) {
      return { groupIdx: 0, memberName: cleanUnitSupervisor, matchedBy: 'name' };
    }
    if (currentUser && verifyGoogleAccountMatchesPerson(cleanUnitSupervisor, currentUser).matched) {
      return { groupIdx: 0, memberName: cleanUnitSupervisor, matchedBy: 'google' };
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



export interface AdminEvent {
  actor: string;
  target: string;
  action: string;
  at: { toDate(): Date } | null;
  before: AdminScopedAssignment[];
  after: AdminScopedAssignment[];
}

function recordAdminEvent(tx: Transaction, database: Firestore, actor: string, target: string,
  action: string, before: AdminScopedAssignment[] = [], after: AdminScopedAssignment[] = []) {
  tx.set(doc(collection(database, 'adminEvents')), {
    actor, target, action, before, after, at: serverTimestamp(),
  });
}

export function watchAdminEvents(receive: (events: AdminEvent[]) => void, failed: () => void) {
  return onSnapshot(query(collection(getActiveDb(), 'adminEvents'), orderBy('at', 'desc'), limit(100)),
    snap => receive(snap.docs.map(d => d.data() as AdminEvent)), failed);
}

export type AdminChange =
  | { kind: 'status'; suspended: boolean }
  | { kind: 'period'; startsAtMs: number; endsAtMs: number }
  | { kind: 'transfer'; owner: string }
  | { kind: 'revoke'; permission: AdminPermissionKey };

export async function changeAdminAccounts(emails: string[], change: AdminChange) {
  const user = auth.currentUser;
  const actor = user?.email?.toLowerCase();
  if (!actor || !user?.emailVerified || !isSuperAdminEmail(actor)) throw new Error('Süper yönetici gerekli.');
  if (!emails.length || emails.length > 50 || emails.some(e => e === actor || isRootSuperAdminEmail(e)))
    throw new Error('1–50 farklı alt hesap seçin.');
  const database = getActiveDb();
  await runTransaction(database, async tx => {
    const refs = [...new Set(emails)].map(email => doc(database, 'authorizedAdmins', email));
    const snapshots = await Promise.all(refs.map(ref => tx.get(ref)));
    const owner = change.kind === 'transfer'
      ? (await tx.get(doc(database, 'authorizedAdmins', change.owner))).data() as AuthorizedAdminDoc | undefined
      : undefined;
    for (const snap of snapshots) {
      if (!snap.exists()) throw new Error('Liste değişti. Yenileyin.');
      const current = snap.data() as AuthorizedAdminDoc;
      const tasks = current.assignments || [];
      let patch: Partial<AuthorizedAdminDoc>;
      let action: string;
      switch (change.kind) {
        case 'status':
          patch = { suspended: change.suspended };
          action = change.suspended ? 'Askıya alındı' : 'Etkinleştirildi';
          break;
        case 'period':
          if (!(change.startsAtMs >= 0 && change.endsAtMs > change.startsAtMs && change.endsAtMs > Date.now()))
            throw new Error('Geçerli bir başlangıç ve bitiş seçin.');
          patch = { startsAtMs: change.startsAtMs, endsAtMs: change.endsAtMs };
          action = 'Görev süresi ' + (change.startsAtMs ? new Date(change.startsAtMs).toLocaleString('tr-TR') : 'Şimdi') +
            ' – ' + (change.endsAtMs === Number.MAX_SAFE_INTEGER ? 'Süresiz' : new Date(change.endsAtMs).toLocaleString('tr-TR'));
          break;
        case 'transfer':
          if (!owner || change.owner === snap.id || tasks.length !== 1 ||
              !owner.permissions?.includes('admin.view') ||
              !canDelegateAssignment({ callerAdminDoc: owner, callerEmail: owner.email,
                candidateAssignment: tasks[0], activeCallerAssignmentId: owner.assignments?.[0]?.id,
                knownUnits: cachedLoadedUnits }).allowed)
            throw new Error('Devir için aynı kapsamda, gerekli izinleri taşıyan bir sorumlu ve tek görevli hedef seçin.');
          patch = { addedByEmail: change.owner };
          action = 'Yönetim devri ' + current.addedByEmail + ' → ' + change.owner;
          break;
        case 'revoke': {
          if (!tasks.length) throw new Error('Önce eski kayda kapsamlı bir görev atayın.');
          const assignments = tasks.map(task => ({ ...task, permissions: task.permissions.filter(p => p !== change.permission) }));
          patch = { assignments, permissions: assignments[0].permissions };
          action = 'Tüm görevlerden kaldırıldı • ' + change.permission;
          break;
        }
      }
      const primary = (patch.assignments ?? tasks)[0];
      if (primary) Object.assign(patch, {
        unitCode: primary.unitCode, city: primary.city, institutionType: primary.institutionType,
        hierarchyTier: primary.tier, adminRole: primary.adminRole, assignedGroupIdx: primary.groupIdx,
        permissions: primary.permissions,
      });
      tx.update(snap.ref, { ...patch, updatedAt: serverTimestamp() });
      recordAdminEvent(tx, database, actor, snap.id, action, tasks, patch.assignments || tasks);
    }
  });
}
