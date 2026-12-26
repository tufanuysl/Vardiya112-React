import { TURKISH_PROVINCES } from './provinces.ts';
import type {
  AdminAuthorityRole,
  AdminHierarchyTier,
  AdminPermissionKey,
  AdminScopedAssignment,
  AuthorizedAdminDoc,
  InstitutionType,
  InstitutionUnitDoc,
  PermissionAction,
  PermissionModule,
  SpecialPermissionKey,
} from '../types.ts';

const ROOT_SUPER_ADMIN_SALT = 'vardiya112-root-v1:';
const ROOT_SUPER_ADMIN_EMAIL_SHA256 =
  'c0a850f4dbe95ca46c0c52e3b92ec139c5588b170939e1506f7388fa7813d62d';

const SHA256_K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

export function sha256HexUtf8Sync(input: string): string {
  const utf8 = new TextEncoder().encode(input);
  const bitLen = utf8.length * 8;
  const paddedLen = Math.ceil((utf8.length + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(utf8);
  padded[utf8.length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(paddedLen - 4, bitLen >>> 0, false);

  let h0 = 0x6a09e667;
  let h1 = 0xbb67ae85;
  let h2 = 0x3c6ef372;
  let h3 = 0xa54ff53a;
  let h4 = 0x510e527f;
  let h5 = 0x9b05688c;
  let h6 = 0x1f83d9ab;
  let h7 = 0x5be0cd19;
  const w = new Uint32Array(64);

  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i++) {
      w[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i++) {
      const s0 = ((w[i - 15] >>> 7) | (w[i - 15] << 25)) ^ ((w[i - 15] >>> 18) | (w[i - 15] << 14)) ^ (w[i - 15] >>> 3);
      const s1 = ((w[i - 2] >>> 17) | (w[i - 2] << 15)) ^ ((w[i - 2] >>> 19) | (w[i - 2] << 13)) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }

    let a = h0;
    let b = h1;
    let c = h2;
    let d = h3;
    let e = h4;
    let f = h5;
    let g = h6;
    let h = h7;

    for (let i = 0; i < 64; i++) {
      const S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + SHA256_K[i] + w[i]) >>> 0;
      const S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;

      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    h0 = (h0 + a) >>> 0;
    h1 = (h1 + b) >>> 0;
    h2 = (h2 + c) >>> 0;
    h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0;
    h5 = (h5 + f) >>> 0;
    h6 = (h6 + g) >>> 0;
    h7 = (h7 + h) >>> 0;
  }

  return [h0, h1, h2, h3, h4, h5, h6, h7]
    .map((v) => v.toString(16).padStart(8, '0'))
    .join('');
}

function readConfiguredSuperAdminEmail(): string {
  try {
    const viteEnv = (import.meta as unknown as { env?: Record<string, unknown> })?.env;
    const fromVite = typeof viteEnv?.VITE_SUPER_ADMIN_EMAIL === 'string'
      ? viteEnv.VITE_SUPER_ADMIN_EMAIL.trim().toLowerCase()
      : '';
    if (fromVite) return fromVite;
  } catch {
    // ignore in non-Vite runtimes
  }
  try {
    if (typeof process !== 'undefined' && process?.env?.SUPER_ADMIN_EMAIL) {
      return String(process.env.SUPER_ADMIN_EMAIL).trim().toLowerCase();
    }
  } catch {
    // ignore in browser runtimes
  }
  return '';
}

/**
 * Fallback label for audit fields when no explicit admin email is available.
 * Never embeds a personal email address in source code.
 */
export const ROOT_SUPER_ADMIN_EMAIL =
  readConfiguredSuperAdminEmail() || 'super-admin@vardiya112.app';

export function isRootSuperAdminEmail(email?: string | null): boolean {
  const clean = (email || '').trim().toLowerCase();
  if (!clean) return false;
  const configured = readConfiguredSuperAdminEmail();
  if (configured && clean === configured) {
    return true;
  }
  return sha256HexUtf8Sync(`${ROOT_SUPER_ADMIN_SALT}${clean}`) === ROOT_SUPER_ADMIN_EMAIL_SHA256;
}

let grantedSuperAdminEmail = '';

/** Oturumdaki hesap ana yönetici tarafından süper yönetici yapıldıysa services/superAdmins.ts burayı doldurur. */
export function setGrantedSuperAdminEmail(email: string | null): void {
  grantedSuperAdminEmail = (email || '').trim().toLowerCase();
}

export function isSuperAdminEmail(email?: string | null): boolean {
  const clean = (email || '').trim().toLowerCase();
  return isRootSuperAdminEmail(clean) || (clean !== '' && clean === grantedSuperAdminEmail);
}

export const PERMISSION_MODULES: readonly PermissionModule[] = [
  'personnel',
  'shift',
  'leave',
  'report',
  'group',
  'institution',
  'admin',
  'settings',
] as const;

export const PERMISSION_ACTIONS: readonly PermissionAction[] = [
  'view',
  'create',
  'edit',
  'delete',
  'approve',
  'export',
] as const;

export const SPECIAL_PERMISSION_KEYS: readonly SpecialPermissionKey[] = [
  'admin.panel.access',
  'leave.approve_gs',
  'leave.approve_bureau',
  'leave.approve_director',
] as const;

export const ALL_VALID_PERMISSION_KEYS: ReadonlySet<AdminPermissionKey> = new Set<AdminPermissionKey>([
  ...PERMISSION_MODULES.flatMap((mod) =>
    PERMISSION_ACTIONS.map((act) => `${mod}.${act}` as AdminPermissionKey)
  ),
  ...SPECIAL_PERMISSION_KEYS,
]);

export const HIERARCHY_TIER_RANK: Readonly<Record<AdminHierarchyTier, number>> = {
  SUPER_ADMIN: 4,
  PROVINCE_ADMIN: 3,
  INSTITUTION_ADMIN: 2,
  GROUP_ADMIN: 1,
  PERSONNEL: 0,
};

export const MAX_ADMIN_ASSIGNMENTS = 5;

export interface PermissibleAuthUser {
  uid?: string | null;
  email?: string | null;
  emailVerified?: boolean | null;
}

/**
 * Target operational context for evaluating permissions and scope isolation.
 */
export interface AdminTargetScope {
  city?: string | null;
  unitId?: string | null;
  unitCode?: string | null;
  institutionType?: InstitutionType | 'ALL' | null;
  groupIdx?: number | null;
  unitNumGroups?: number | null;
  activeAssignmentId?: string | null;
}

/**
 * Reference unit metadata used during normalization and scope resolution.
 */
export type UnitScopeReference = Pick<
  InstitutionUnitDoc,
  'id' | 'city' | 'unitCode' | 'institutionType' | 'numGroups'
>;

export type LegacyNormalizationStatus =
  | 'EXPLICIT_ASSIGNMENTS'
  | 'RESOLVED_BY_EXPLICIT_SCOPE'
  | 'RESOLVED_BY_UNIT_CODE'
  | 'AMBIGUOUS_NEEDS_REVIEW'
  | 'INVALID_RECORD';

export interface NormalizedAuthorizedAdminResult {
  /** Original document with all legacy fields preserved intact (never mutated). */
  rawDoc: AuthorizedAdminDoc | null;
  isValidRecord: boolean;
  needsReview: boolean;
  status: LegacyNormalizationStatus;
  reviewReason?: string;
  resolvedTier: AdminHierarchyTier;
  resolvedCity: string;
  resolvedUnitId: string;
  resolvedUnitCode: string;
  resolvedInstitutionType: 'ALL' | InstitutionType;
  resolvedGroupIdx: number;
  /** Validated, deduplicated assignments available for this admin (empty if needsReview). */
  effectiveAssignments: AdminScopedAssignment[];
  /** Alias of effectiveAssignments for service layer ergonomics. */
  assignments: AdminScopedAssignment[];
}

export interface EffectivePermissionsResolution {
  allowed: boolean;
  isSuperAdmin: boolean;
  needsReview: boolean;
  effectiveTier: AdminHierarchyTier;
  hierarchyTier: AdminHierarchyTier;
  matchedAssignment: AdminScopedAssignment | null;
  matchedAssignments: AdminScopedAssignment[];
  permissions: ReadonlySet<AdminPermissionKey>;
  grantedPermissions: AdminPermissionKey[];
  effectivePermissions: AdminPermissionKey[];
  canAccessAdminPanel: boolean;
  denialReason?: string;
}

export interface ScopeComparisonResult {
  withinScope: boolean;
  reason?: string;
}

export interface DelegationCheckResult {
  canDelegate: boolean;
  allowed: boolean;
  reason?: string;
}

/**
 * Normalizes Turkish city names for deterministic case-insensitive comparison
 * (e.g. "kütahya" -> "KÜTAHYA", "İstanbul" -> "İSTANBUL").
 */
export function normalizeCityKeyTR(city?: string | null): string {
  const cleaned = (city || '').replace(/\s+/g, ' ').trim();
  if (!cleaned) return '';
  const upper = cleaned.toLocaleUpperCase('tr-TR');
  if (upper === 'ALL' || upper === 'TÜRKİYE' || upper === 'TURKIYE') {
    return 'ALL';
  }
  return upper;
}

/**
 * İl adını tek yazıma getirir. Firestore kuralları büyük harfe çevirirken Türkçe “i” harfini tanımaz;
 * “İZMİR” ile “İzmir” kayıtlı olsaydı yönetici kendi ilinde yetkisiz kalırdı.
 */
export function canonicalCity(city: string): string {
  const key = normalizeCityKeyTR(city);
  return TURKISH_PROVINCES.find((p) => normalizeCityKeyTR(p.name) === key)?.name ?? city;
}

export function normalizeUnitCodeKey(unitCode?: string | null): string {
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
  return (unitCode || '')
    .trim()
    .split('')
    .map((ch) => trMap[ch] || ch)
    .join('')
    .toUpperCase()
    .replace(/[^A-Z0-9_-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

export function normalizeUnitIdKey(unitId?: string | null): string {
  return (unitId || '').trim().toLowerCase();
}

export function normalizeInstitutionTypeKey(
  instType?: string | null
): 'ALL' | InstitutionType {
  const cleaned = (instType || '').replace(/\s+/g, ' ').trim();
  if (!cleaned) return '';
  if (cleaned.toUpperCase() === 'ALL') return 'ALL';
  return cleaned.toUpperCase();
}

export function isKnownPermissionKey(key: unknown): key is AdminPermissionKey {
  return typeof key === 'string' && ALL_VALID_PERMISSION_KEYS.has(key as AdminPermissionKey);
}

/**
 * Filters and deduplicates an array of candidate permission keys.
 * Unknown or malformed permission strings are strictly rejected.
 */
export function sanitizePermissionKeys(
  rawPermissions: readonly unknown[] | null | undefined
): { valid: AdminPermissionKey[]; rejected: string[] } {
  if (!Array.isArray(rawPermissions)) {
    return { valid: [], rejected: [] };
  }
  const seen = new Set<AdminPermissionKey>();
  const valid: AdminPermissionKey[] = [];
  const rejected: string[] = [];

  for (const item of rawPermissions) {
    if (isKnownPermissionKey(item)) {
      if (!seen.has(item)) {
        seen.add(item);
        valid.push(item);
      }
    } else {
      rejected.push(String(item));
    }
  }
  return { valid, rejected };
}

/**
 * Validates that groupIdx is an integer in [0..9] and within unitNumGroups if provided.
 */
export function isValidGroupIndex(
  groupIdx: unknown,
  unitNumGroups?: number | null
): groupIdx is number {
  if (typeof groupIdx !== 'number' || !Number.isInteger(groupIdx)) {
    return false;
  }
  if (groupIdx < 0 || groupIdx > 9) {
    return false;
  }
  if (
    typeof unitNumGroups === 'number' &&
    Number.isInteger(unitNumGroups) &&
    unitNumGroups >= 1 &&
    groupIdx >= unitNumGroups
  ) {
    return false;
  }
  return true;
}

/**
 * Checks whether the caller is a verified Super Admin (the root account or one it added).
 */
export function isVerifiedSuperAdminUser(
  params?:
    | {
        isSuperAdmin?: boolean;
        userEmail?: string | null;
        uid?: string | null;
        email?: string | null;
        emailVerified?: boolean | null;
      }
    | PermissibleAuthUser
    | null
): boolean {
  if (!params) return false;
  const p = params as {
    isSuperAdmin?: boolean;
    userEmail?: string | null;
    uid?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
  };
  if ('email' in p && p.email !== undefined && p.userEmail === undefined) {
    if (!p.uid || p.emailVerified === false) {
      return false;
    }
    const cleanAuthEmail = (p.email || '').trim().toLowerCase();
    return isSuperAdminEmail(cleanAuthEmail) && p.isSuperAdmin !== false;
  }
  const cleanEmail = (p.userEmail || '').trim().toLowerCase();
  if (p.isSuperAdmin === true) {
    // If email is provided, it must match a super admin account or explicit super admin flag
    if (!cleanEmail || isSuperAdminEmail(cleanEmail)) {
      return true;
    }
  }
  return isSuperAdminEmail(cleanEmail) && p.isSuperAdmin !== false;
}

/**
 * Derives conservative default permissions for legacy records ONLY AFTER their scope
 * (city + unitCode/unitId) has been deterministically verified.
 * Note:
 * - Every permission remains independent when explicitly configured.
 * - GROUP_SUPERVISOR NEVER gets 'admin.panel.access' automatically (only 'leave.approve_gs').
 * - Only DIRECTOR gets 'leave.approve_director' by default among legacy roles.
 */
export function getConservativeLegacyPermissionsForRole(
  adminRole?: AdminAuthorityRole
): AdminPermissionKey[] {
  switch (adminRole) {
    case 'GROUP_SUPERVISOR':
      return ['leave.approve_gs', 'leave.view', 'shift.view'];
    case 'DIRECTOR':
      return [
        'admin.panel.access',
        'personnel.view',
        'personnel.create',
        'personnel.edit',
        'personnel.delete',
        'shift.view',
        'shift.create',
        'shift.edit',
        'shift.delete',
        'shift.export',
        'leave.view',
        'leave.create',
        'leave.edit',
        'leave.delete',
        'leave.approve',
        'leave.approve_director',
        'leave.export',
        'report.view',
        'report.create',
        'report.export',
        'group.view',
        'group.create',
        'group.edit',
        'group.delete',
        'institution.view',
        'institution.edit',
        'admin.view',
        'admin.create',
        'admin.edit',
        'admin.delete',
      ];
    case 'BUREAU_ADMIN':
      return [
        'admin.panel.access',
        'personnel.view',
        'personnel.create',
        'personnel.edit',
        'shift.view',
        'shift.create',
        'shift.edit',
        'shift.export',
        'leave.view',
        'leave.create',
        'leave.edit',
        'leave.approve',
        'leave.approve_bureau',
        'leave.export',
        'report.view',
        'report.create',
        'report.export',
        'group.view',
        'group.create',
        'group.edit',
        'institution.view',
      ];
    case 'QUALITY_COORD':
      return getConservativeLegacyPermissionsForRole('BUREAU_ADMIN');
    case 'UNIT_SUPERVISOR':
      return [
        ...getConservativeLegacyPermissionsForRole('GROUP_SUPERVISOR'),
        'admin.panel.access', 'personnel.view', 'group.view', 'institution.view',
        'shift.create', 'shift.edit', 'shift.export',
      ];
    case 'TEST_ADMIN':
      return [
        'admin.panel.access',
        'personnel.view',
        'personnel.create',
        'personnel.edit',
        'shift.view',
        'shift.create',
        'shift.edit',
        'shift.export',
        'leave.view',
        'leave.create',
        'leave.edit',
        'leave.approve',
        'leave.approve_bureau',
        'report.view',
        'report.export',
        'group.view',
        'group.create',
        'group.edit',
        'institution.view',
        'institution.edit',
        'admin.view',
        'admin.create',
        'admin.edit',
        'admin.delete',
      ];
    case 'ADMIN':
    default:
      return [
        'admin.panel.access',
        'personnel.view',
        'personnel.edit',
        'shift.view',
        'shift.edit',
        'shift.export',
        'leave.view',
        'leave.approve',
        'leave.approve_bureau',
        'report.view',
        'report.export',
        'group.view',
        'group.edit',
        'institution.view',
      ];
  }
}

/**
 * Validates a single explicit AdminScopedAssignment entry against known units and strict bounds.
 */
function validateScopedAssignment(
  raw: AdminScopedAssignment,
  knownUnits: readonly UnitScopeReference[]
): { valid: boolean; normalized?: AdminScopedAssignment; error?: string } {
  if (!raw || typeof raw !== 'object') {
    return { valid: false, error: 'Geçersiz atama nesnesi.' };
  }
  const id = (raw.id || '').trim();
  if (!id) {
    return { valid: false, error: 'Atama kimliği (id) zorunludur.' };
  }

  const tier = raw.tier;
  if (
    tier !== 'PROVINCE_ADMIN' &&
    tier !== 'INSTITUTION_ADMIN' &&
    tier !== 'GROUP_ADMIN'
  ) {
    return {
      valid: false,
      error: `Geçersiz veya izin verilmeyen atama hiyerarşi seviyesi: ${String(tier)}`,
    };
  }

  const { valid: validPerms, rejected: rejectedPerms } = sanitizePermissionKeys(raw.permissions);
  if (rejectedPerms.length > 0) {
    return {
      valid: false,
      error: `Bilinmeyen yetki anahtarı reddedildi: ${rejectedPerms.join(', ')}`,
    };
  }

  let cleanCity = normalizeCityKeyTR(raw.city);
  const cleanUnitId = normalizeUnitIdKey(raw.unitId);
  let cleanUnitCode = normalizeUnitCodeKey(raw.unitCode);
  let cleanInstType = normalizeInstitutionTypeKey(raw.institutionType) || 'ALL';

  // Resolve unit by unitId first (priority), or by unambiguous unitCode
  let matchedUnit: UnitScopeReference | undefined;
  if (cleanUnitId) {
    matchedUnit = knownUnits.find((u) => normalizeUnitIdKey(u.id) === cleanUnitId);
    if (knownUnits.length > 0 && !matchedUnit) {
      return {
        valid: false,
        error: `Atamadaki kurum kimliği (unitId=${cleanUnitId}) sistemdeki kurumlarla eşleşmiyor.`,
      };
    }
  } else if (cleanUnitCode && knownUnits.length > 0) {
    const codeMatches = knownUnits.filter(
      (u) => normalizeUnitCodeKey(u.unitCode) === cleanUnitCode
    );
    if (codeMatches.length === 1) {
      matchedUnit = codeMatches[0];
    } else if (codeMatches.length > 1 && cleanCity && cleanCity !== 'ALL') {
      const cityAndCodeMatches = codeMatches.filter(
        (u) => normalizeCityKeyTR(u.city) === cleanCity
      );
      if (cityAndCodeMatches.length === 1) {
        matchedUnit = cityAndCodeMatches[0];
      }
    }
  }

  if (matchedUnit) {
    const unitCity = normalizeCityKeyTR(matchedUnit.city);
    if (cleanCity && cleanCity !== 'ALL' && unitCity && cleanCity !== unitCity) {
      return {
        valid: false,
        error: `Atama ili (${cleanCity}) ile kurumun ili (${unitCity}) uyuşmuyor.`,
      };
    }
    cleanCity = unitCity || cleanCity;
    cleanUnitCode = normalizeUnitCodeKey(matchedUnit.unitCode) || cleanUnitCode;
    if (!cleanInstType || cleanInstType === 'ALL') {
      cleanInstType = normalizeInstitutionTypeKey(matchedUnit.institutionType) || 'ALL';
    }
  }

  // Enforce tier-specific scope requirements
  if (!cleanCity || cleanCity === 'ALL') {
    return {
      valid: false,
      error: 'Süper Yönetici dışındaki tüm atamalarda belirli bir il (city) zorunludur.',
    };
  }

  if (tier === 'PROVINCE_ADMIN') {
    return {
      valid: true,
      normalized: {
        id,
        tier: 'PROVINCE_ADMIN',
        adminRole: raw.adminRole || 'ADMIN',
        city: cleanCity,
        unitId: '',
        unitCode: '',
        institutionType: 'ALL',
        groupIdx: -1,
        permissions: validPerms,
        assignedByEmail: (raw.assignedByEmail || '').trim().toLowerCase(),
      },
    };
  }

  // INSTITUTION_ADMIN and GROUP_ADMIN require a specific institution scope (unitId or unitCode)
  if (!cleanUnitId && !cleanUnitCode) {
    return {
      valid: false,
      error: `${tier} ataması için kurum kimliği (unitId veya unitCode) zorunludur.`,
    };
  }

  if (tier === 'INSTITUTION_ADMIN') {
    if (raw.groupIdx !== undefined && raw.groupIdx !== -1) {
      return {
        valid: false,
        error: 'Kurum İdari Büro Sorumlusu atamasında groupIdx -1 (tüm gruplar) olmalıdır.',
      };
    }
    return {
      valid: true,
      normalized: {
        id,
        tier: 'INSTITUTION_ADMIN',
        adminRole: raw.adminRole || 'ADMIN',
        city: cleanCity,
        unitId: matchedUnit ? normalizeUnitIdKey(matchedUnit.id) : cleanUnitId,
        unitCode: cleanUnitCode,
        institutionType: cleanInstType,
        groupIdx: -1,
        permissions: validPerms,
        assignedByEmail: (raw.assignedByEmail || '').trim().toLowerCase(),
      },
    };
  }

  // GROUP_ADMIN requires a valid integer groupIdx in 0..9 and within matchedUnit.numGroups
  if (!isValidGroupIndex(raw.groupIdx, matchedUnit?.numGroups)) {
    return {
      valid: false,
      error: `Grup Sorumlusu için geçersiz groupIdx (${String(raw.groupIdx)}). 0-9 aralığında tam sayı olmalı ve kurum grup sayısını aşmamalıdır.`,
    };
  }

  return {
    valid: true,
    normalized: {
      id,
      tier: 'GROUP_ADMIN',
      adminRole: raw.adminRole || 'GROUP_SUPERVISOR',
      city: cleanCity,
      unitId: matchedUnit ? normalizeUnitIdKey(matchedUnit.id) : cleanUnitId,
      unitCode: cleanUnitCode,
      institutionType: cleanInstType,
      groupIdx: raw.groupIdx,
      permissions: validPerms,
      assignedByEmail: (raw.assignedByEmail || '').trim().toLowerCase(),
    },
  };
}

/**
 * Safely normalizes an existing or new AuthorizedAdminDoc without mutating any legacy fields
 * and without guessing province/institution scope when data is ambiguous.
 *
 * Critical guarantees:
 * 1. Never mutates `adminDoc` or overwrites legacy `adminRole`.
 * 2. Never defaults missing `city` to "Kütahya" or nationwide ('ALL').
 * 3. Never grants nationwide authority to legacy DIRECTOR, BUREAU_ADMIN, or QUALITY_COORD
 *    just because they had `institutionType: 'ALL'` and `unitCode: ''` in the legacy system.
 * 4. If `city` is missing on a legacy record, attempts to resolve it deterministically via
 *    `unitCode` from `knownUnits`. If no unique unit match exists, marks `needsReview: true`
 *    and grants zero effective assignments (`effectiveAssignments: []`).
 */
export function normalizeAuthorizedAdminDoc(
  adminDoc: AuthorizedAdminDoc | null | undefined,
  knownUnits: readonly UnitScopeReference[] = []
): NormalizedAuthorizedAdminResult {
  if (!adminDoc || typeof adminDoc !== 'object' || !adminDoc.email) {
    return {
      rawDoc: adminDoc ?? null,
      isValidRecord: false,
      needsReview: false,
      status: 'INVALID_RECORD',
      reviewReason: 'Yönetici kaydı bulunamadı veya geçersiz.',
      resolvedTier: 'PERSONNEL',
      resolvedCity: '',
      resolvedUnitId: '',
      resolvedUnitCode: '',
      resolvedInstitutionType: 'ALL',
      resolvedGroupIdx: -1,
      effectiveAssignments: [],
      assignments: [],
    };
  }

  // Shallow clone rawDoc reference check: preserve all original fields unchanged
  const rawCopy: AuthorizedAdminDoc = { ...adminDoc };

  const now = Date.now();
  const inactive = adminDoc.suspended || (adminDoc.startsAtMs ?? 0) > now ||
    (adminDoc.endsAtMs ?? Number.MAX_SAFE_INTEGER) <= now;
  if (inactive || adminDoc.needsReview === true) {
    return {
      rawDoc: rawCopy,
      isValidRecord: true,
      needsReview: true,
      status: 'AMBIGUOUS_NEEDS_REVIEW',
      reviewReason: inactive ? 'Görev askıda veya geçerlilik süresi dışında.' : 'Yönetici kaydı manuel inceleme (needsReview) olarak işaretlenmiş.',
      resolvedTier: 'PERSONNEL',
      resolvedCity: '',
      resolvedUnitId: '',
      resolvedUnitCode: '',
      resolvedInstitutionType: 'ALL',
      resolvedGroupIdx: -1,
      effectiveAssignments: [],
      assignments: [],
    };
  }

  // 1. If explicit assignments array is present on the document, validate each assignment strictly
  if (Array.isArray(adminDoc.assignments) && adminDoc.assignments.length > 0) {
    if (adminDoc.assignments.length > MAX_ADMIN_ASSIGNMENTS) {
      return {
        rawDoc: rawCopy,
        isValidRecord: true,
        needsReview: true,
        status: 'AMBIGUOUS_NEEDS_REVIEW',
        reviewReason: `Bir yönetici belgesinde en fazla ${MAX_ADMIN_ASSIGNMENTS} atama bulunabilir (mevcut: ${adminDoc.assignments.length}).`,
        resolvedTier: 'PERSONNEL',
        resolvedCity: '',
        resolvedUnitId: '',
        resolvedUnitCode: '',
        resolvedInstitutionType: 'ALL',
        resolvedGroupIdx: -1,
        effectiveAssignments: [],
        assignments: [],
      };
    }

    const validAssignments: AdminScopedAssignment[] = [];
    const seenIds = new Set<string>();
    const errors: string[] = [];

    for (const rawAssign of adminDoc.assignments) {
      const check = validateScopedAssignment(rawAssign, knownUnits);
      if (check.valid && check.normalized) {
        if (seenIds.has(check.normalized.id)) {
          errors.push(`Tekrarlanan atama kimliği (id=${check.normalized.id}).`);
        } else {
          seenIds.add(check.normalized.id);
          validAssignments.push(check.normalized);
        }
      } else if (check.error) {
        errors.push(check.error);
      }
    }

    if (validAssignments.length === 0 || errors.length > 0) {
      return {
        rawDoc: rawCopy,
        isValidRecord: true,
        needsReview: true,
        status: 'AMBIGUOUS_NEEDS_REVIEW',
        reviewReason:
          errors.join(' | ') || 'Çoklu atama kayıtları doğrulanamadı (inceleme gerekli).',
        resolvedTier: 'PERSONNEL',
        resolvedCity: '',
        resolvedUnitId: '',
        resolvedUnitCode: '',
        resolvedInstitutionType: 'ALL',
        resolvedGroupIdx: -1,
        effectiveAssignments: [],
        assignments: [],
      };
    }

    const primary = validAssignments[0];
    return {
      rawDoc: rawCopy,
      isValidRecord: true,
      needsReview: false,
      status: 'EXPLICIT_ASSIGNMENTS',
      resolvedTier: primary.tier,
      resolvedCity: primary.city,
      resolvedUnitId: primary.unitId,
      resolvedUnitCode: primary.unitCode,
      resolvedInstitutionType: primary.institutionType,
      resolvedGroupIdx: primary.groupIdx,
      effectiveAssignments: validAssignments,
      assignments: validAssignments,
    };
  }

  // 2. Legacy or single-record normalization
  const legacyRole: AdminAuthorityRole = adminDoc.adminRole || 'ADMIN';
  const explicitCity = normalizeCityKeyTR(adminDoc.city);
  const rawUnitCode = normalizeUnitCodeKey(adminDoc.unitCode);
  const rawInstType = normalizeInstitutionTypeKey(adminDoc.institutionType) || 'ALL';

  // Validate explicit permissions if provided on doc
  let resolvedPermissions: AdminPermissionKey[];
  if (Array.isArray(adminDoc.permissions)) {
    const { valid, rejected } = sanitizePermissionKeys(adminDoc.permissions);
    if (rejected.length > 0) {
      return {
        rawDoc: rawCopy,
        isValidRecord: true,
        needsReview: true,
        status: 'AMBIGUOUS_NEEDS_REVIEW',
        reviewReason: `Kayıtta tanınmayan yetki anahtarları tespit edildi: ${rejected.join(', ')}`,
        resolvedTier: 'PERSONNEL',
        resolvedCity: '',
        resolvedUnitId: '',
        resolvedUnitCode: rawUnitCode,
        resolvedInstitutionType: rawInstType,
        resolvedGroupIdx: -1,
        effectiveAssignments: [],
        assignments: [],
      };
    }
    resolvedPermissions = valid;
  } else {
    resolvedPermissions = getConservativeLegacyPermissionsForRole(legacyRole);
  }

  // Try to match unit via unitCode in knownUnits
  let matchedUnit: UnitScopeReference | undefined;
  let normalizationStatus: LegacyNormalizationStatus = 'RESOLVED_BY_EXPLICIT_SCOPE';

  if (rawUnitCode) {
    const matchingByCode = knownUnits.filter(
      (u) => normalizeUnitCodeKey(u.unitCode) === rawUnitCode
    );
    if (matchingByCode.length === 1) {
      matchedUnit = matchingByCode[0];
      if (!explicitCity) {
        normalizationStatus = 'RESOLVED_BY_UNIT_CODE';
      }
    } else if (matchingByCode.length > 1 && explicitCity && explicitCity !== 'ALL') {
      const matchingByCodeAndCity = matchingByCode.filter(
        (u) => normalizeCityKeyTR(u.city) === explicitCity
      );
      if (matchingByCodeAndCity.length === 1) {
        matchedUnit = matchingByCodeAndCity[0];
      } else {
        return {
          rawDoc: rawCopy,
          isValidRecord: true,
          needsReview: true,
          status: 'AMBIGUOUS_NEEDS_REVIEW',
          reviewReason: `unitCode (${rawUnitCode}) birden fazla kurumla eşleşiyor; net kurum kimliği belirlenemedi.`,
          resolvedTier: 'PERSONNEL',
          resolvedCity: '',
          resolvedUnitId: '',
          resolvedUnitCode: rawUnitCode,
          resolvedInstitutionType: rawInstType,
          resolvedGroupIdx: -1,
          effectiveAssignments: [],
          assignments: [],
        };
      }
    } else if (matchingByCode.length > 1) {
      return {
        rawDoc: rawCopy,
        isValidRecord: true,
        needsReview: true,
        status: 'AMBIGUOUS_NEEDS_REVIEW',
        reviewReason: `unitCode (${rawUnitCode}) farklı illerde birden fazla kurumla eşleşiyor ve il (city) belirtilmemiş.`,
        resolvedTier: 'PERSONNEL',
        resolvedCity: '',
        resolvedUnitId: '',
        resolvedUnitCode: rawUnitCode,
        resolvedInstitutionType: rawInstType,
        resolvedGroupIdx: -1,
        effectiveAssignments: [],
        assignments: [],
      };
    }
  }

  const resolvedCity =
    explicitCity && explicitCity !== 'ALL'
      ? explicitCity
      : matchedUnit
      ? normalizeCityKeyTR(matchedUnit.city)
      : '';

  // If city could not be deterministically resolved (or was wildcard 'ALL'), mark needsReview!
  // Never default to Kütahya and never grant automatic nationwide authority to DIRECTOR/BUREAU_ADMIN/QUALITY_COORD.
  if (!resolvedCity || resolvedCity === 'ALL') {
    return {
      rawDoc: rawCopy,
      isValidRecord: true,
      needsReview: true,
      status: 'AMBIGUOUS_NEEDS_REVIEW',
      reviewReason: rawUnitCode
        ? `unitCode (${rawUnitCode}) için sistemde eşleşen bir kurum/il bulunamadı.`
        : `Eski yönetici kaydında (${legacyRole}) il (city) ve kurum kodu (unitCode) tanımlı değil; otomatik Türkiye geneli veya varsayılan il yetkisi verilmedi.`,
      resolvedTier: 'PERSONNEL',
      resolvedCity: '',
      resolvedUnitId: '',
      resolvedUnitCode: rawUnitCode,
      resolvedInstitutionType: rawInstType,
      resolvedGroupIdx: -1,
      effectiveAssignments: [],
      assignments: [],
    };
  }

  // Determine hierarchical tier without guessing when unit scope is missing
  const explicitTier = adminDoc.hierarchyTier;
  let resolvedTier: AdminHierarchyTier;

  if (explicitTier === 'PROVINCE_ADMIN') {
    resolvedTier = 'PROVINCE_ADMIN';
  } else if (
    explicitTier === 'GROUP_ADMIN' ||
    legacyRole === 'GROUP_SUPERVISOR'
  ) {
    resolvedTier = 'GROUP_ADMIN';
  } else if (explicitTier === 'INSTITUTION_ADMIN') {
    resolvedTier = 'INSTITUTION_ADMIN';
  } else {
    // Legacy role without explicit hierarchyTier:
    // Require either a resolved unitCode or a specific institutionType in that city
    if (!rawUnitCode && (!rawInstType || rawInstType === 'ALL')) {
      return {
        rawDoc: rawCopy,
        isValidRecord: true,
        needsReview: true,
        status: 'AMBIGUOUS_NEEDS_REVIEW',
        reviewReason: `Eski yönetici kaydında (${legacyRole}) il (${resolvedCity}) mevcut ancak kurum kodu (unitCode) veya açık hiyerarşik seviye (hierarchyTier) belirtilmemiş.`,
        resolvedTier: 'PERSONNEL',
        resolvedCity,
        resolvedUnitId: '',
        resolvedUnitCode: '',
        resolvedInstitutionType: rawInstType,
        resolvedGroupIdx: -1,
        effectiveAssignments: [],
        assignments: [],
      };
    }
    resolvedTier = 'INSTITUTION_ADMIN';
  }

  // For INSTITUTION_ADMIN and GROUP_ADMIN, if no unitCode and no specific institutionType exist, require review
  if (
    (resolvedTier === 'INSTITUTION_ADMIN' || resolvedTier === 'GROUP_ADMIN') &&
    !rawUnitCode &&
    (!rawInstType || rawInstType === 'ALL')
  ) {
    return {
      rawDoc: rawCopy,
      isValidRecord: true,
      needsReview: true,
      status: 'AMBIGUOUS_NEEDS_REVIEW',
      reviewReason: `${resolvedTier} seviyesi için belirli bir kurum kodu (unitCode) veya kurum türü zorunludur.`,
      resolvedTier: 'PERSONNEL',
      resolvedCity,
      resolvedUnitId: '',
      resolvedUnitCode: '',
      resolvedInstitutionType: rawInstType,
      resolvedGroupIdx: -1,
      effectiveAssignments: [],
      assignments: [],
    };
  }

  // Validate groupIdx for GROUP_ADMIN
  let resolvedGroupIdx = -1;
  if (resolvedTier === 'GROUP_ADMIN') {
    if (!rawUnitCode && !matchedUnit) {
      return {
        rawDoc: rawCopy,
        isValidRecord: true,
        needsReview: true,
        status: 'AMBIGUOUS_NEEDS_REVIEW',
        reviewReason: 'Grup Sorumlusu (GROUP_ADMIN / GROUP_SUPERVISOR) kaydında kurum kodu (unitCode) eksik.',
        resolvedTier: 'PERSONNEL',
        resolvedCity,
        resolvedUnitId: '',
        resolvedUnitCode: '',
        resolvedInstitutionType: rawInstType,
        resolvedGroupIdx: -1,
        effectiveAssignments: [],
        assignments: [],
      };
    }
    if (!isValidGroupIndex(adminDoc.assignedGroupIdx, matchedUnit?.numGroups)) {
      return {
        rawDoc: rawCopy,
        isValidRecord: true,
        needsReview: true,
        status: 'AMBIGUOUS_NEEDS_REVIEW',
        reviewReason: `Grup Sorumlusu kaydında geçersiz veya eksik assignedGroupIdx (${String(adminDoc.assignedGroupIdx)}).`,
        resolvedTier: 'PERSONNEL',
        resolvedCity,
        resolvedUnitId: matchedUnit ? normalizeUnitIdKey(matchedUnit.id) : '',
        resolvedUnitCode: rawUnitCode,
        resolvedInstitutionType: rawInstType,
        resolvedGroupIdx: -1,
        effectiveAssignments: [],
        assignments: [],
      };
    }
    resolvedGroupIdx = adminDoc.assignedGroupIdx;
  }

  const resolvedUnitId = matchedUnit ? normalizeUnitIdKey(matchedUnit.id) : '';
  const resolvedInstitutionType =
    matchedUnit && (!rawInstType || rawInstType === 'ALL')
      ? normalizeInstitutionTypeKey(matchedUnit.institutionType)
      : rawInstType;

  const singleAssignment: AdminScopedAssignment = {
    id: `legacy_${normalizeUnitIdKey(adminDoc.email)}_${resolvedCity.toLowerCase()}_${rawUnitCode.toLowerCase() || 'scope'}`,
    tier: resolvedTier,
    adminRole: legacyRole,
    city: resolvedCity,
    unitId: resolvedTier === 'PROVINCE_ADMIN' ? '' : resolvedUnitId,
    unitCode: resolvedTier === 'PROVINCE_ADMIN' ? '' : rawUnitCode,
    institutionType: resolvedTier === 'PROVINCE_ADMIN' ? 'ALL' : resolvedInstitutionType,
    groupIdx: resolvedTier === 'GROUP_ADMIN' ? resolvedGroupIdx : -1,
    permissions: resolvedPermissions,
    assignedByEmail: (adminDoc.addedByEmail || '').trim().toLowerCase(),
  };

  return {
    rawDoc: rawCopy,
    isValidRecord: true,
    needsReview: false,
    status: normalizationStatus,
    resolvedTier,
    resolvedCity,
    resolvedUnitId: singleAssignment.unitId,
    resolvedUnitCode: singleAssignment.unitCode,
    resolvedInstitutionType: singleAssignment.institutionType,
    resolvedGroupIdx: singleAssignment.groupIdx,
    effectiveAssignments: [singleAssignment],
    assignments: [singleAssignment],
  };
}

/**
 * Checks whether a single assignment covers the requested target scope.
 * Enforces strict hierarchy isolation:
 * - PROVINCE_ADMIN: target.city must match assignment.city.
 * - INSTITUTION_ADMIN: target.city must match assignment.city, and target unit (by unitId priority, then unitCode/institutionType) must match.
 * - GROUP_ADMIN: target unit must match AND target.groupIdx must be a valid integer matching assignment.groupIdx.
 */
function doesAssignmentMatchTargetScope(
  assignment: AdminScopedAssignment,
  targetScope?: AdminTargetScope | null
): boolean {
  // If an explicit activeAssignmentId is requested, strictly require that exact assignment id
  if (
    targetScope?.activeAssignmentId &&
    targetScope.activeAssignmentId.trim() !== '' &&
    assignment.id !== targetScope.activeAssignmentId.trim()
  ) {
    return false;
  }

  // If no target scope is provided (e.g., general portal entry check), any valid assignment can be inspected
  if (!targetScope) {
    return true;
  }

  const targetCity = normalizeCityKeyTR(targetScope.city);
  const targetUnitId = normalizeUnitIdKey(targetScope.unitId);
  const targetUnitCode = normalizeUnitCodeKey(targetScope.unitCode);
  const targetInstType = normalizeInstitutionTypeKey(targetScope.institutionType);

  const assignCity = normalizeCityKeyTR(assignment.city);
  const assignUnitId = normalizeUnitIdKey(assignment.unitId);
  const assignUnitCode = normalizeUnitCodeKey(assignment.unitCode);
  const assignInstType = normalizeInstitutionTypeKey(assignment.institutionType);

  // 1. Province check
  if (!assignCity || assignCity === 'ALL') {
    return false;
  }
  if (targetCity && targetCity !== assignCity) {
    return false;
  }

  if (assignment.tier === 'PROVINCE_ADMIN') {
    // Province admin MUST know which city the target belongs to
    if (!targetCity) {
      return false;
    }
    if (
      targetScope.groupIdx !== undefined &&
      targetScope.groupIdx !== null &&
      targetScope.groupIdx !== -1 &&
      !isValidGroupIndex(targetScope.groupIdx, targetScope.unitNumGroups)
    ) {
      return false;
    }
    return true;
  }

  // 2. Institution check for INSTITUTION_ADMIN and GROUP_ADMIN
  // Priority 1: unitId match if both assignment and target have unitId
  if (assignUnitId && targetUnitId) {
    if (assignUnitId !== targetUnitId) {
      return false;
    }
  } else if (assignUnitId && !targetUnitId) {
    // If assignment is pinned to a unitId, target must either match unitCode+city or fail
    if (!targetUnitCode || !assignUnitCode || assignUnitCode !== targetUnitCode) {
      return false;
    }
  } else if (assignUnitCode) {
    if (!targetUnitCode || assignUnitCode !== targetUnitCode) {
      return false;
    }
  } else if (assignInstType && assignInstType !== 'ALL') {
    if (!targetInstType || assignInstType !== targetInstType || !targetCity) {
      return false;
    }
  } else {
    return false;
  }

  // Validate target groupIdx bounds if provided
  if (
    targetScope.groupIdx !== undefined &&
    targetScope.groupIdx !== null &&
    targetScope.groupIdx !== -1 &&
    !isValidGroupIndex(targetScope.groupIdx, targetScope.unitNumGroups)
  ) {
    return false;
  }

  if (assignment.tier === 'INSTITUTION_ADMIN') {
    return true;
  }

  // 3. Group check for GROUP_ADMIN
  if (assignment.tier === 'GROUP_ADMIN') {
    if (!isValidGroupIndex(assignment.groupIdx, targetScope.unitNumGroups)) {
      return false;
    }
    // Group admin can ONLY act when targetScope specifies their exact groupIdx
    if (
      targetScope.groupIdx === undefined ||
      targetScope.groupIdx === null ||
      !isValidGroupIndex(targetScope.groupIdx, targetScope.unitNumGroups)
    ) {
      return false;
    }
    return assignment.groupIdx === targetScope.groupIdx;
  }

  return false;
}

/**
 * Resolves the effective permissions for a user in a specific target scope.
 *
 * Security Rules:
 * - Default-deny: returns `allowed: false` and empty permissions unless verified.
 * - Never merges permissions across different institutions/cities/groups when operating on a target scope.
 * - Only merges assignments that genuinely cover the exact same target scope (or the single `activeAssignmentId` if specified).
 * - Group Admins (`GROUP_ADMIN`) never get `canAccessAdminPanel: true` unless `admin.panel.access` is explicitly in their matched permissions.
 */
export function resolveEffectivePermissions(params: {
  adminDoc?: AuthorizedAdminDoc | null;
  isSuperAdmin?: boolean;
  userEmail?: string | null;
  targetScope?: AdminTargetScope | null;
  knownUnits?: readonly UnitScopeReference[];
  user?: PermissibleAuthUser | null;
  targetUnit?: Partial<InstitutionUnitDoc> | null;
  unit?: Partial<InstitutionUnitDoc> | null;
  targetGroupIdx?: number | null;
  activeAssignmentId?: string | null;
}): EffectivePermissionsResolution {
  const {
    adminDoc,
    isSuperAdmin,
    userEmail,
    targetScope,
    knownUnits = [],
    user,
    targetGroupIdx,
    activeAssignmentId,
  } = params;
  const targetUnit = params.targetUnit ?? params.unit;

  const makeDenied = (
    denialReason: string,
    needsReview = false
  ): EffectivePermissionsResolution => ({
    allowed: false,
    isSuperAdmin: false,
    needsReview,
    effectiveTier: 'PERSONNEL',
    hierarchyTier: 'PERSONNEL',
    matchedAssignment: null,
    matchedAssignments: [],
    permissions: new Set<AdminPermissionKey>(),
    grantedPermissions: [],
    effectivePermissions: [],
    canAccessAdminPanel: false,
    denialReason,
  });

  // If user is explicitly passed, enforce UID, email, and emailVerified
  if (user !== undefined && isSuperAdmin !== true) {
    if (!user || !user.uid || !user.email || user.emailVerified === false) {
      return makeDenied('Doğrulanmış kullanıcı oturumu (UID ve e-posta) bulunamadı.');
    }
  }

  const effectiveUserEmail = userEmail ?? user?.email ?? null;
  const effectiveIsSuperAdmin =
    isSuperAdmin !== undefined
      ? isSuperAdmin
      : user
      ? isVerifiedSuperAdminUser(user)
      : false;

  const cleanRequestedAssignmentId =
    typeof activeAssignmentId === 'string' && activeAssignmentId.trim() !== ''
      ? activeAssignmentId.trim()
      : targetScope?.activeAssignmentId && targetScope.activeAssignmentId.trim() !== ''
      ? targetScope.activeAssignmentId.trim()
      : null;

  const effectiveTargetScope: AdminTargetScope | null =
    targetScope ||
    targetUnit ||
    (targetGroupIdx !== undefined && targetGroupIdx !== null)
      ? {
          city: targetScope?.city ?? targetUnit?.city ?? null,
          unitId: targetScope?.unitId ?? targetUnit?.id ?? null,
          unitCode: targetScope?.unitCode ?? targetUnit?.unitCode ?? null,
          institutionType:
            targetScope?.institutionType ?? targetUnit?.institutionType ?? null,
          groupIdx:
            targetScope?.groupIdx !== undefined
              ? targetScope.groupIdx
              : targetGroupIdx ?? null,
          unitNumGroups:
            targetScope?.unitNumGroups ?? targetUnit?.numGroups ?? null,
          activeAssignmentId: cleanRequestedAssignmentId,
        }
      : null;

  const effectiveKnownUnits: readonly UnitScopeReference[] =
    targetUnit && (targetUnit.id || targetUnit.unitCode) && targetUnit.city
      ? [
          ...knownUnits,
          ...(knownUnits.some(
            (u) =>
              (targetUnit.id && normalizeUnitIdKey(u.id) === normalizeUnitIdKey(targetUnit.id)) ||
              (targetUnit.unitCode &&
                normalizeUnitCodeKey(u.unitCode) === normalizeUnitCodeKey(targetUnit.unitCode) &&
                normalizeCityKeyTR(u.city) === normalizeCityKeyTR(targetUnit.city))
          )
            ? []
            : [
                {
                  id: targetUnit.id || '',
                  city: targetUnit.city,
                  unitCode: targetUnit.unitCode || '',
                  institutionType: targetUnit.institutionType || 'CAGRI_ALICI',
                  numGroups: targetUnit.numGroups || 5,
                },
              ]),
        ]
      : knownUnits;

  // Validate target groupIdx if provided even for Super Admin
  if (
    effectiveTargetScope?.groupIdx !== undefined &&
    effectiveTargetScope?.groupIdx !== null &&
    effectiveTargetScope?.groupIdx !== -1 &&
    !isValidGroupIndex(effectiveTargetScope.groupIdx, effectiveTargetScope.unitNumGroups)
  ) {
    return makeDenied(
      `Geçersiz grup indeksi (groupIdx=${String(effectiveTargetScope.groupIdx)}).`
    );
  }

  if (
    isVerifiedSuperAdminUser({
      isSuperAdmin: effectiveIsSuperAdmin,
      userEmail: effectiveUserEmail,
    })
  ) {
    const allPerms = Array.from(ALL_VALID_PERMISSION_KEYS);
    const superAssignment: AdminScopedAssignment = {
      id: 'super_admin_root',
      tier: 'SUPER_ADMIN',
      adminRole: 'ADMIN',
      city: 'ALL',
      unitId: '',
      unitCode: '',
      institutionType: 'ALL',
      groupIdx: -1,
      permissions: allPerms,
      assignedByEmail: ROOT_SUPER_ADMIN_EMAIL,
    };
    return {
      allowed: true,
      isSuperAdmin: true,
      needsReview: false,
      effectiveTier: 'SUPER_ADMIN',
      hierarchyTier: 'SUPER_ADMIN',
      matchedAssignment: superAssignment,
      matchedAssignments: [superAssignment],
      permissions: new Set<AdminPermissionKey>(ALL_VALID_PERMISSION_KEYS),
      grantedPermissions: allPerms,
      effectivePermissions: allPerms,
      canAccessAdminPanel: true,
    };
  }

  // Enforce UID and email binding when `user` is provided for non-super-admins
  if (user && adminDoc) {
    if (
      adminDoc.uid &&
      adminDoc.uid.trim() !== '' &&
      adminDoc.uid.trim() !== (user.uid || '').trim()
    ) {
      return makeDenied('Yönetici kaydı UID bilgisi oturum açan kullanıcıyla eşleşmiyor.');
    }
    if (
      adminDoc.email &&
      adminDoc.email.trim().toLowerCase() !== (user.email || '').trim().toLowerCase()
    ) {
      return makeDenied('Yönetici kaydı e-posta bilgisi oturum açan kullanıcıyla eşleşmiyor.');
    }
  }

  const normalized = normalizeAuthorizedAdminDoc(adminDoc, effectiveKnownUnits);
  if (!normalized.isValidRecord) {
    return makeDenied(normalized.reviewReason || 'Yönetici kaydı bulunamadı.', false);
  }

  if (normalized.needsReview || normalized.effectiveAssignments.length === 0) {
    return makeDenied(
      normalized.reviewReason || 'Yönetici kapsamı belirsiz olduğu için inceleme gerekiyor.',
      true
    );
  }

  // Enrich targetScope from effectiveKnownUnits if unitId or unitCode is provided without city/unitNumGroups
  let enrichedTargetScope = effectiveTargetScope;
  if (effectiveTargetScope) {
    const tUnitId = normalizeUnitIdKey(effectiveTargetScope.unitId);
    const tUnitCode = normalizeUnitCodeKey(effectiveTargetScope.unitCode);
    const matchedKnownUnit = tUnitId
      ? effectiveKnownUnits.find((u) => normalizeUnitIdKey(u.id) === tUnitId)
      : tUnitCode
      ? effectiveKnownUnits.find((u) => normalizeUnitCodeKey(u.unitCode) === tUnitCode)
      : undefined;

    if (matchedKnownUnit) {
      if (
        effectiveTargetScope.city &&
        normalizeCityKeyTR(effectiveTargetScope.city) !==
          normalizeCityKeyTR(matchedKnownUnit.city)
      ) {
        return makeDenied('Hedef kurum ile hedef il bilgisi uyuşmuyor.');
      }
      enrichedTargetScope = {
        ...effectiveTargetScope,
        city: effectiveTargetScope.city || matchedKnownUnit.city,
        unitId: effectiveTargetScope.unitId || matchedKnownUnit.id,
        unitCode: effectiveTargetScope.unitCode || matchedKnownUnit.unitCode,
        institutionType:
          effectiveTargetScope.institutionType || matchedKnownUnit.institutionType,
        unitNumGroups: effectiveTargetScope.unitNumGroups ?? matchedKnownUnit.numGroups,
      };
    }
  }

  const matching = normalized.effectiveAssignments.filter((assign) => {
    if (cleanRequestedAssignmentId && assign.id !== cleanRequestedAssignmentId) {
      return false;
    }
    return doesAssignmentMatchTargetScope(assign, enrichedTargetScope);
  });

  if (matching.length === 0) {
    return makeDenied('Bu il, kurum veya nöbet grubu kapsamında tanımlı yetkiniz bulunmuyor.');
  }

  // Prevent cross-scope permission merging when no specific targetScope or activeAssignmentId is supplied!
  const assignmentsToEvaluate =
    !enrichedTargetScope ||
    (!cleanRequestedAssignmentId &&
      !enrichedTargetScope.city &&
      !enrichedTargetScope.unitId &&
      !enrichedTargetScope.unitCode)
      ? [matching[0]]
      : matching;

  const effectivePerms = new Set<AdminPermissionKey>();
  let highestTier: AdminHierarchyTier = 'PERSONNEL';
  for (const assign of assignmentsToEvaluate) {
    if (HIERARCHY_TIER_RANK[assign.tier] > HIERARCHY_TIER_RANK[highestTier]) {
      highestTier = assign.tier;
    }
    for (const perm of assign.permissions) {
      if (isKnownPermissionKey(perm)) {
        effectivePerms.add(perm);
      }
    }
  }

  const canAccessAdminPanel = effectivePerms.has('admin.panel.access');

  const grantedList = Array.from(effectivePerms);
  return {
    allowed: effectivePerms.size > 0,
    isSuperAdmin: false,
    needsReview: false,
    effectiveTier: highestTier,
    hierarchyTier: highestTier,
    matchedAssignment: assignmentsToEvaluate[0],
    matchedAssignments: assignmentsToEvaluate,
    permissions: effectivePerms,
    grantedPermissions: grantedList,
    effectivePermissions: grantedList,
    canAccessAdminPanel,
  };
}

/**
 * Checks whether an admin holds a specific granular permission key in the given target scope.
 * Defaults to false (access denied) for any unknown permission, out-of-scope target, or ambiguous record.
 */
export function hasAdminPermission(params: {
  adminDoc?: AuthorizedAdminDoc | null;
  isSuperAdmin?: boolean;
  userEmail?: string | null;
  permission: AdminPermissionKey | string;
  targetScope?: AdminTargetScope | null;
  knownUnits?: readonly UnitScopeReference[];
  user?: PermissibleAuthUser | null;
  targetUnit?: Partial<InstitutionUnitDoc> | null;
  unit?: Partial<InstitutionUnitDoc> | null;
  targetGroupIdx?: number | null;
  activeAssignmentId?: string | null;
}): boolean {
  const { permission } = params;
  const resolvedTargetUnit = params.targetUnit ?? params.unit;
  if (!isKnownPermissionKey(permission)) {
    return false;
  }

  if (params.user !== undefined && params.isSuperAdmin !== true) {
    if (!params.user || !params.user.uid || !params.user.email || params.user.emailVerified === false) {
      return false;
    }
  }

  const effectiveUserEmail = params.userEmail ?? params.user?.email ?? null;
  const effectiveIsSuperAdmin =
    params.isSuperAdmin !== undefined
      ? params.isSuperAdmin
      : params.user
      ? isVerifiedSuperAdminUser(params.user)
      : false;

  if (
    !isVerifiedSuperAdminUser({
      isSuperAdmin: effectiveIsSuperAdmin,
      userEmail: effectiveUserEmail,
    }) &&
    params.user &&
    params.adminDoc
  ) {
    if (
      params.adminDoc.uid &&
      params.adminDoc.uid.trim() !== '' &&
      params.adminDoc.uid.trim() !== (params.user.uid || '').trim()
    ) {
      return false;
    }
    if (
      params.adminDoc.email &&
      params.adminDoc.email.trim().toLowerCase() !== (params.user.email || '').trim().toLowerCase()
    ) {
      return false;
    }
  }

  const effectiveTargetScope: AdminTargetScope | null =
    params.targetScope ||
    resolvedTargetUnit ||
    (params.targetGroupIdx !== undefined && params.targetGroupIdx !== null) ||
    (params.activeAssignmentId !== undefined &&
      params.activeAssignmentId !== null &&
      params.activeAssignmentId !== '')
      ? {
          city: params.targetScope?.city ?? resolvedTargetUnit?.city ?? null,
          unitId: params.targetScope?.unitId ?? resolvedTargetUnit?.id ?? null,
          unitCode: params.targetScope?.unitCode ?? resolvedTargetUnit?.unitCode ?? null,
          institutionType:
            params.targetScope?.institutionType ?? resolvedTargetUnit?.institutionType ?? null,
          groupIdx:
            params.targetScope?.groupIdx !== undefined
              ? params.targetScope.groupIdx
              : params.targetGroupIdx ?? null,
          unitNumGroups:
            params.targetScope?.unitNumGroups ?? resolvedTargetUnit?.numGroups ?? null,
          activeAssignmentId:
            params.targetScope?.activeAssignmentId ?? params.activeAssignmentId ?? null,
        }
      : null;

  // Special check: panel access without a specific unit checks if any valid assignment has 'admin.panel.access'
  if (
    permission === 'admin.panel.access' &&
    (!effectiveTargetScope ||
      (!effectiveTargetScope.activeAssignmentId &&
        !effectiveTargetScope.city &&
        !effectiveTargetScope.unitId &&
        !effectiveTargetScope.unitCode))
  ) {
    if (
      isVerifiedSuperAdminUser({
        isSuperAdmin: effectiveIsSuperAdmin,
        userEmail: effectiveUserEmail,
      })
    ) {
      return true;
    }
    const normalized = normalizeAuthorizedAdminDoc(params.adminDoc, params.knownUnits || []);
    if (!normalized.isValidRecord || normalized.needsReview) {
      return false;
    }
    return normalized.effectiveAssignments.some((a) =>
      a.permissions.includes('admin.panel.access')
    );
  }

  // For any operational permission (other than global panel access check), a concrete target scope or activeAssignmentId is required
  // when the user is not Super Admin.
  if (
    !isVerifiedSuperAdminUser({
      isSuperAdmin: effectiveIsSuperAdmin,
      userEmail: effectiveUserEmail,
    }) &&
    permission !== 'admin.panel.access'
  ) {
    const ts = effectiveTargetScope;
    const hasConcreteTarget = Boolean(
      ts && (ts.activeAssignmentId || ts.unitId || ts.unitCode || ts.city)
    );
    if (!hasConcreteTarget) {
      return false;
    }
  }

  const resolution = resolveEffectivePermissions({
    ...params,
    isSuperAdmin: effectiveIsSuperAdmin,
    userEmail: effectiveUserEmail,
    targetScope: effectiveTargetScope,
  });
  if (!resolution.allowed) {
    return false;
  }

  return resolution.permissions.has(permission);
}

/**
 * Verifies whether `childScope` is strictly contained within `parentScope`.
 * Used both for hierarchical scope checks and subordinate admin delegation.
 */
export function isScopeWithinParentScope(params: {
  parentTier: AdminHierarchyTier;
  parentScope: AdminTargetScope;
  childTier: AdminHierarchyTier;
  childScope: AdminTargetScope;
  knownUnits?: readonly UnitScopeReference[];
}): ScopeComparisonResult {
  const { parentTier, parentScope, childTier, childScope, knownUnits = [] } = params;

  // Validate child groupIdx if present
  if (
    childScope.groupIdx !== undefined &&
    childScope.groupIdx !== null &&
    childScope.groupIdx !== -1 &&
    !isValidGroupIndex(childScope.groupIdx, childScope.unitNumGroups)
  ) {
    return {
      withinScope: false,
      reason: `Alt kapsamda geçersiz grup indeksi (groupIdx=${String(childScope.groupIdx)}).`,
    };
  }

  if (parentTier === 'SUPER_ADMIN') {
    return { withinScope: true };
  }

  if (parentTier === 'PERSONNEL' || parentTier === 'GROUP_ADMIN') {
    // Group admin is at the leaf of the admin hierarchy; can only match their exact group
    if (parentTier === 'GROUP_ADMIN' && childTier === 'PERSONNEL') {
      const pCity = normalizeCityKeyTR(parentScope.city);
      const cCity = normalizeCityKeyTR(childScope.city);
      const pUnitId = normalizeUnitIdKey(parentScope.unitId);
      const cUnitId = normalizeUnitIdKey(childScope.unitId);
      const pUnitCode = normalizeUnitCodeKey(parentScope.unitCode);
      const cUnitCode = normalizeUnitCodeKey(childScope.unitCode);

      const sameCity = Boolean(pCity && pCity !== 'ALL' && pCity === cCity);
      const sameUnit =
        (pUnitId && cUnitId && pUnitId === cUnitId) ||
        (!pUnitId && pUnitCode && cUnitCode && pUnitCode === cUnitCode);
      const sameGroup =
        isValidGroupIndex(parentScope.groupIdx, parentScope.unitNumGroups) &&
        parentScope.groupIdx === childScope.groupIdx;

      if (sameCity && sameUnit && sameGroup) {
        return { withinScope: true };
      }
    }
    return {
      withinScope: false,
      reason: `${parentTier} seviyesi alt yönetici kapsamı içeremez.`,
    };
  }

  // Enrich parent and child from knownUnits if unitId/unitCode provided
  const findUnit = (s: AdminTargetScope) => {
    const uId = normalizeUnitIdKey(s.unitId);
    const uCode = normalizeUnitCodeKey(s.unitCode);
    if (uId) return knownUnits.find((u) => normalizeUnitIdKey(u.id) === uId);
    if (uCode) return knownUnits.find((u) => normalizeUnitCodeKey(u.unitCode) === uCode);
    return undefined;
  };

  const parentUnit = findUnit(parentScope);
  const childUnit = findUnit(childScope);

  const parentCity = normalizeCityKeyTR(parentScope.city || parentUnit?.city);
  const childCity = normalizeCityKeyTR(childScope.city || childUnit?.city);

  if (!parentCity || parentCity === 'ALL' || !childCity || childCity === 'ALL') {
    return {
      withinScope: false,
      reason: 'Üst ve alt kapsamda belirli bir il (city) tanımlı olmalıdır.',
    };
  }

  if (parentCity !== childCity) {
    return {
      withinScope: false,
      reason: `İl kapsamı uyuşmazlığı: Üst kapsam (${parentCity}), hedef kapsam (${childCity}).`,
    };
  }

  if (parentTier === 'PROVINCE_ADMIN') {
    if (
      childTier !== 'INSTITUTION_ADMIN' &&
      childTier !== 'GROUP_ADMIN' &&
      childTier !== 'PERSONNEL'
    ) {
      return {
        withinScope: false,
        reason: 'İl Yöneticisi yalnızca kendi ilindeki Kurum veya Grup kapsamlarını yönetebilir.',
      };
    }
    return { withinScope: true };
  }

  if (parentTier === 'INSTITUTION_ADMIN') {
    if (
      childTier !== 'INSTITUTION_ADMIN' &&
      childTier !== 'GROUP_ADMIN' &&
      childTier !== 'PERSONNEL'
    ) {
      return {
        withinScope: false,
        reason: 'Kurum İdari Büro Sorumlusu kendi hiyerarşik seviyesinin üstünde kapsam tanımlayamaz.',
      };
    }

    const pUnitId = normalizeUnitIdKey(parentScope.unitId || parentUnit?.id);
    const cUnitId = normalizeUnitIdKey(childScope.unitId || childUnit?.id);
    const pUnitCode = normalizeUnitCodeKey(parentScope.unitCode || parentUnit?.unitCode);
    const cUnitCode = normalizeUnitCodeKey(childScope.unitCode || childUnit?.unitCode);

    if (pUnitId && cUnitId) {
      if (pUnitId !== cUnitId) {
        return {
          withinScope: false,
          reason: `Kurum kimliği (unitId) uyuşmazlığı: Üst kurum (${pUnitId}), hedef kurum (${cUnitId}).`,
        };
      }
      return { withinScope: true };
    }

    if (pUnitCode && cUnitCode && pUnitCode === cUnitCode) {
      return { withinScope: true };
    }

    return {
      withinScope: false,
      reason: 'Alt kapsam, üst yöneticinin kurum kimliğiyle (unitId / unitCode) eşleşmiyor.',
    };
  }

  return { withinScope: false, reason: 'Bilinmeyen hiyerarşi seviyesi.' };
}

/**
 * Validates whether a caller admin is permitted to delegate/create a specific `candidateAssignment`.
 *
 * Enforces all 4 delegation laws:
 * 1. Caller must have `admin.create` (or `admin.edit`) permission in the target scope.
 * 2. Caller cannot assign a tier higher than their own tier (and GROUP_ADMIN can never assign admins).
 *    - SUPER_ADMIN can assign PROVINCE_ADMIN, INSTITUTION_ADMIN, GROUP_ADMIN.
 *    - PROVINCE_ADMIN can assign INSTITUTION_ADMIN, GROUP_ADMIN within their city.
 *    - INSTITUTION_ADMIN can assign subordinate INSTITUTION_ADMIN or GROUP_ADMIN within their own institution.
 * 3. `candidateAssignment` scope must be strictly within the caller's matching assignment scope.
 * 4. Caller can NEVER grant any permission that the caller does not personally possess in that scope.
 */
export function canDelegateAssignment(params: {
  operation?: 'admin.create' | 'admin.edit' | 'admin.delete';
  callerAdminDoc?: AuthorizedAdminDoc | null;
  callerIsSuperAdmin?: boolean;
  callerEmail?: string | null;
  activeCallerAssignmentId?: string | null;
  candidateAssignment?: AdminScopedAssignment;
  knownUnits?: readonly UnitScopeReference[];
  callerUser?: PermissibleAuthUser | null;
  targetAssignment?: AdminScopedAssignment;
  targetUnit?: Partial<InstitutionUnitDoc> | null;
  activeAssignmentId?: string | null;
}): DelegationCheckResult {
  const {
    callerAdminDoc,
    callerIsSuperAdmin,
    callerEmail,
    activeCallerAssignmentId,
    candidateAssignment,
    knownUnits = [],
    callerUser,
    targetAssignment,
    targetUnit,
    activeAssignmentId,
  } = params;

  const deny = (reason: string): DelegationCheckResult => ({
    canDelegate: false,
    allowed: false,
    reason,
  });

  const allow = (): DelegationCheckResult => ({
    canDelegate: true,
    allowed: true,
  });

  const effectiveCandidate = candidateAssignment ?? targetAssignment;
  if (!effectiveCandidate) {
    return deny('Hedef yönetici ataması belirtilmedi.');
  }

  if (callerUser !== undefined && callerIsSuperAdmin !== true) {
    if (
      !callerUser ||
      !callerUser.uid ||
      !callerUser.email ||
      callerUser.emailVerified === false
    ) {
      return deny('Atamayı yapan kullanıcının oturumu doğrulanamadı.');
    }
  }

  const effectiveCallerEmail = callerEmail ?? callerUser?.email ?? null;
  const effectiveCallerIsSuperAdmin =
    callerIsSuperAdmin !== undefined
      ? callerIsSuperAdmin
      : callerUser
      ? isVerifiedSuperAdminUser(callerUser)
      : false;
  const effectiveActiveAssignmentId =
    activeCallerAssignmentId ?? activeAssignmentId ?? null;

  const effectiveKnownUnits: readonly UnitScopeReference[] =
    targetUnit && (targetUnit.id || targetUnit.unitCode) && targetUnit.city
      ? [
          ...knownUnits,
          ...(knownUnits.some(
            (u) =>
              (targetUnit.id && normalizeUnitIdKey(u.id) === normalizeUnitIdKey(targetUnit.id)) ||
              (targetUnit.unitCode &&
                normalizeUnitCodeKey(u.unitCode) === normalizeUnitCodeKey(targetUnit.unitCode) &&
                normalizeCityKeyTR(u.city) === normalizeCityKeyTR(targetUnit.city))
          )
            ? []
            : [
                {
                  id: targetUnit.id || '',
                  city: targetUnit.city,
                  unitCode: targetUnit.unitCode || '',
                  institutionType: targetUnit.institutionType || 'CAGRI_ALICI',
                  numGroups: targetUnit.numGroups || 5,
                },
              ]),
        ]
      : knownUnits;

  // Validate candidateAssignment structure, permissions, and groupIdx bounds first
  const candidateValidation = validateScopedAssignment(
    effectiveCandidate,
    effectiveKnownUnits
  );
  if (!candidateValidation.valid || !candidateValidation.normalized) {
    return deny(candidateValidation.error || 'Hedef yönetici ataması geçersiz.');
  }
  const cleanCandidate = candidateValidation.normalized;
  if (params.operation !== 'admin.delete' && cleanCandidate.adminRole === 'TEST_ADMIN' &&
      cleanCandidate.permissions.includes('leave.approve_director')) {
    return deny('Test Yöneticisi müdür onayı veremez.');
  }

  // Super Admin can delegate any valid PROVINCE_ADMIN, INSTITUTION_ADMIN, or GROUP_ADMIN assignment
  if (
    isVerifiedSuperAdminUser({
      isSuperAdmin: effectiveCallerIsSuperAdmin,
      userEmail: effectiveCallerEmail,
    })
  ) {
    return allow();
  }

  if (callerUser && callerAdminDoc) {
    if (
      callerAdminDoc.uid &&
      callerAdminDoc.uid.trim() !== '' &&
      callerAdminDoc.uid.trim() !== (callerUser.uid || '').trim()
    ) {
      return deny('Atamayı yapan yöneticinin UID bilgisi oturumla eşleşmiyor.');
    }
    if (
      callerAdminDoc.email &&
      callerAdminDoc.email.trim().toLowerCase() !==
        (callerUser.email || '').trim().toLowerCase()
    ) {
      return deny('Atamayı yapan yöneticinin e-posta bilgisi oturumla eşleşmiyor.');
    }
  }

  const normalizedCaller = normalizeAuthorizedAdminDoc(callerAdminDoc, effectiveKnownUnits);
  if (!normalizedCaller.isValidRecord || normalizedCaller.needsReview) {
    return deny(
      normalizedCaller.reviewReason ||
        'Atamayı yapan yöneticinin yetki kaydı doğrulanamadı.'
    );
  }

  const candidateTargetUnit = cleanCandidate.unitId
    ? effectiveKnownUnits.find((u) => normalizeUnitIdKey(u.id) === cleanCandidate.unitId)
    : cleanCandidate.unitCode
    ? effectiveKnownUnits.find((u) => normalizeUnitCodeKey(u.unitCode) === cleanCandidate.unitCode)
    : undefined;

  const candidateScope: AdminTargetScope = {
    city: cleanCandidate.city,
    unitId: cleanCandidate.unitId,
    unitCode: cleanCandidate.unitCode,
    institutionType: cleanCandidate.institutionType,
    groupIdx: cleanCandidate.groupIdx,
    unitNumGroups: candidateTargetUnit?.numGroups,
    activeAssignmentId: effectiveActiveAssignmentId || undefined,
  };

  // Find caller assignment(s) that cover the candidate's target scope
  const candidatePool = effectiveActiveAssignmentId
    ? normalizedCaller.effectiveAssignments.filter((a) => a.id === effectiveActiveAssignmentId)
    : normalizedCaller.effectiveAssignments;

  if (candidatePool.length === 0) {
    return deny('Seçili aktif yönetici ataması bulunamadı.');
  }

  let lastFailureReason = 'Bu kapsamda alt yönetici atama yetkiniz bulunmuyor.';

  for (const callerAssign of candidatePool) {
    const callerRank = HIERARCHY_TIER_RANK[callerAssign.tier];
    const targetRank = HIERARCHY_TIER_RANK[cleanCandidate.tier];

    if (callerAssign.tier === 'GROUP_ADMIN' || callerAssign.tier === 'PERSONNEL') {
      lastFailureReason = 'Grup Sorumlusu alt yönetici atayamaz.';
      continue;
    }

    if (callerAssign.tier === 'PROVINCE_ADMIN' && targetRank >= callerRank) {
      lastFailureReason =
        'İl Yöneticisi kendi seviyesinde (PROVINCE_ADMIN) veya üstünde yönetici atayamaz.';
      continue;
    }

    if (callerAssign.tier === 'INSTITUTION_ADMIN' && targetRank > callerRank) {
      lastFailureReason =
        'Kurum İdari Büro Sorumlusu kendi hiyerarşik seviyesinin üstünde yönetici atayamaz.';
      continue;
    }

    // 2. Scope containment check
    const scopeCheck = isScopeWithinParentScope({
      parentTier: callerAssign.tier,
      parentScope: {
        city: callerAssign.city,
        unitId: callerAssign.unitId,
        unitCode: callerAssign.unitCode,
        institutionType: callerAssign.institutionType,
        groupIdx: callerAssign.groupIdx,
      },
      childTier: cleanCandidate.tier,
      childScope: candidateScope,
      knownUnits: effectiveKnownUnits,
    });

    if (!scopeCheck.withinScope) {
      lastFailureReason = scopeCheck.reason || 'Hedef atama kapsamı yetki alanınızın dışında.';
      continue;
    }

    // Check the requested operation on the same assignment as the delegated scope.
    const callerPermSet = new Set<AdminPermissionKey>(callerAssign.permissions);
    if (!callerPermSet.has(params.operation ?? 'admin.create')) {
      lastFailureReason = `Bu kapsamda ${params.operation ?? 'admin.create'} yetkiniz bulunmuyor.`;
      continue;
    }

    // 4. Subset of permissions check: caller cannot grant any permission they do not hold in this assignment
    const missingPerms = cleanCandidate.permissions.filter((p) => !callerPermSet.has(p));
    if (missingPerms.length > 0) {
      lastFailureReason = `Kendinizde bulunmayan yetkileri devredemezsiniz: ${missingPerms.join(', ')}`;
      continue;
    }

    return allow();
  }

  return deny(lastFailureReason);
}


// Compatibility view for components that still read a single role or unit.
// Preserve the full assignment list for explicit scope checks and switching.
export function activeAdminView(doc: AuthorizedAdminDoc | null, id?: string | null): AuthorizedAdminDoc | null {
  const a = doc?.assignments?.find(task => task.id === id) ?? doc?.assignments?.[0];
  if (!doc || !a) return doc;
  return { ...doc, adminRole: a.adminRole, hierarchyTier: a.tier, city: a.city,
    institutionType: a.institutionType, unitCode: a.unitCode, permissions: a.permissions,
    assignedGroupIdx: a.groupIdx };
}
