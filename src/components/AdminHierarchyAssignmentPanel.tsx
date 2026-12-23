import { AdminAccountTools, accountStatus } from './AdminAccountTools';
import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Building2,
  Calendar,
  Check,
  CheckCircle2,
  CheckSquare,
  Crown,
  FileSignature,
  FileText,
  KeyRound,
  Layers,
  Lock,
  MapPin,
  Pencil,
  RefreshCw,
  Settings,
  Shield,
  Square,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import {
  AdminAuthorityRole,
  AdminHierarchyTier,
  AdminPermissionKey,
  AdminScopedAssignment,
  AuthorizedAdminDoc,
  InstitutionType,
  InstitutionUnitDoc,
  UnitLeaveRequestDoc,
} from '../types';
import {
  ALL_VALID_PERMISSION_KEYS,
  HIERARCHY_TIER_RANK,
  MAX_ADMIN_ASSIGNMENTS,
  PERMISSION_MODULES,
  ROOT_SUPER_ADMIN_EMAIL,
  canDelegateAssignment,
  getConservativeLegacyPermissionsForRole,
  isScopeWithinParentScope,
  normalizeAuthorizedAdminDoc,
  normalizeCityKeyTR,
  normalizeUnitCodeKey,
  resolveEffectivePermissions,
} from '../utils/adminPermissions';
import {
  INSTITUTION_TYPES,
  canAccessAdminPortal,
  canAdminManageUnit,
  canManageSubordinateAdmins,
  getActiveAdminAssignmentId,
  getInstitutionMeta,
  removeAdminScopedAssignmentFromCloud,
  setActiveAdminAssignmentId,
  upsertAdminScopedAssignmentInCloud,
} from '../services/institutionUnitService';
import { getAdminRoleMeta } from '../utils/approvalWorkflow';

export type AdminDashboardCategoryKey =
  | 'institution_management'
  | 'personnel_and_groups'
  | 'admin_assignments'
  | 'leave_and_swap_approvals'
  | 'institution_settings'
  | 'permissions_and_history';

export interface AdminDashboardCategoryMeta {
  key: AdminDashboardCategoryKey;
  title: string;
  shortTitle: string;
  description: string;
  badgeText: string;
}

export const ADMIN_DASHBOARD_CATEGORIES: readonly AdminDashboardCategoryMeta[] = [
  {
    key: 'institution_management',
    title: 'Kurum Yönetimi',
    shortTitle: 'Kurum Yönetimi',
    description: 'İl ve kurum tanımları, kurum kodu, aktif birim seçimi ve yeni kurum oluşturma.',
    badgeText: 'Kurum',
  },
  {
    key: 'personnel_and_groups',
    title: 'Personel ve Nöbet Grupları',
    shortTitle: 'Personel & Gruplar',
    description: 'Nöbet grupları (2-10), grup adları, personel listesi ve grup içi personel atamaları.',
    badgeText: 'Kadro',
  },
  {
    key: 'admin_assignments',
    title: 'Yönetici Atamaları',
    shortTitle: 'Yönetici Atamaları',
    description: 'Hiyerarşik yönetici tanımlama, çoklu görev ataması ve devredilebilir yetki matrisi.',
    badgeText: 'Yetki Devri',
  },
  {
    key: 'leave_and_swap_approvals',
    title: 'İzin ve Becayiş Onayları',
    shortTitle: 'İzin & Becayiş',
    description: 'Çok aşamalı izin/becayiş onay akışı (Partner → GS → Büro → Müdür), ret ve resmi kayıtlar.',
    badgeText: 'Onay Akışı',
  },
  {
    key: 'institution_settings',
    title: 'Kurum Ayarları',
    shortTitle: 'Kurum Ayarları',
    description: 'Vardiya saatleri, 12/24 ve 10/14 çalışma sistemi, referans tarihi, duyurular ve görünüm.',
    badgeText: 'Vardiya & Sistem',
  },
  {
    key: 'permissions_and_history',
    title: 'Yetki ve İşlem Geçmişi',
    shortTitle: 'Yetki & Geçmiş',
    description: 'Aktif yetki matrisi, çoklu görev geçişi, yönetici atama kayıtları ve dijital onay geçmişi.',
    badgeText: 'Denetim',
  },
] as const;

export const HIERARCHY_TIER_META: Readonly<
  Record<
    AdminHierarchyTier,
    {
      label: string;
      shortLabel: string;
      badgeClass: string;
      description: string;
    }
  >
> = {
  SUPER_ADMIN: {
    label: 'Süper Yönetici (Türkiye Geneli)',
    shortLabel: 'SUPER_ADMIN',
    badgeClass: 'bg-amber-500/20 text-amber-200 border-amber-400/50',
    description: 'Türkiye genelinde tüm iller, kurumlar, gruplar ve yöneticiler üzerinde tam yetki.',
  },
  PROVINCE_ADMIN: {
    label: 'İl Yöneticisi',
    shortLabel: 'PROVINCE_ADMIN',
    badgeClass: 'bg-cyan-500/20 text-cyan-200 border-cyan-400/50',
    description: 'Atandığı ildeki tüm kurumları, grupları ve alt yöneticileri kapsayan yönetim yetkisi.',
  },
  INSTITUTION_ADMIN: {
    label: 'Kurum İdari Büro Sorumlusu',
    shortLabel: 'INSTITUTION_ADMIN',
    badgeClass: 'bg-indigo-500/20 text-indigo-200 border-indigo-400/50',
    description: 'Atandığı kurumdaki nöbet grupları, personel, vardiya ve grup sorumluları üzerinde yetki.',
  },
  GROUP_ADMIN: {
    label: 'Grup Sorumlusu',
    shortLabel: 'GROUP_ADMIN',
    badgeClass: 'bg-emerald-500/20 text-emerald-200 border-emerald-400/50',
    description: 'Yalnızca kendi atandığı nöbet grubu ve grup personeli kapsamında işlem yetkisi.',
  },
  PERSONNEL: {
    label: 'Personel',
    shortLabel: 'PERSONNEL',
    badgeClass: 'bg-slate-500/20 text-slate-300 border-slate-500/40',
    description: 'Standart personel görünümü; yönetici paneli yetkisi bulunmaz.',
  },
};

export const PERMISSION_KEY_LABELS_TR: Readonly<Record<AdminPermissionKey, string>> = {
  'admin.panel.access': 'Yönetici Paneline Giriş',
  'leave.approve_gs': 'Grup Sorumlusu (1. Aşama) İzin Onayı',
  'leave.approve_bureau': 'Kalite / İdari Büro (2. Aşama) İzin Onayı',
  'leave.approve_director': 'Müdür (Son Aşama) Nihai İzin Onayı',
  'personnel.view': 'Personel Görüntüleme',
  'personnel.create': 'Personel Ekleme',
  'personnel.edit': 'Personel Düzenleme',
  'personnel.delete': 'Personel Silme',
  'personnel.approve': 'Personel Onayı',
  'personnel.export': 'Personel Dışa Aktarma',
  'shift.view': 'Vardiya Görüntüleme',
  'shift.create': 'Vardiya Oluşturma',
  'shift.edit': 'Vardiya Düzenleme',
  'shift.delete': 'Vardiya Silme',
  'shift.approve': 'Vardiya Onayı',
  'shift.export': 'Vardiya Çizelgesi Dışa Aktarma',
  'leave.view': 'İzin & Becayiş Görüntüleme',
  'leave.create': 'Resmi İzin / Becayiş Kaydı Ekleme',
  'leave.edit': 'İzin / Becayiş Düzenleme',
  'leave.delete': 'İzin / Becayiş Silme & Reddetme',
  'leave.approve': 'Genel İzin / Becayiş Onaylama',
  'leave.export': 'İzin Raporu Dışa Aktarma',
  'report.view': 'Rapor & İstatistik Görüntüleme',
  'report.create': 'Rapor Oluşturma',
  'report.edit': 'Rapor Düzenleme',
  'report.delete': 'Rapor Silme',
  'report.approve': 'Rapor Onaylama',
  'report.export': 'Rapor Dışa Aktarma',
  'group.view': 'Nöbet Gruplarını Görüntüleme',
  'group.create': 'Yeni Nöbet Grubu Ekleme',
  'group.edit': 'Nöbet Grubu Düzenleme',
  'group.delete': 'Nöbet Grubu Silme',
  'group.approve': 'Nöbet Grubu Onayı',
  'group.export': 'Nöbet Grubu Dışa Aktarma',
  'institution.view': 'Kurum Bilgisi Görüntüleme',
  'institution.create': 'Yeni Kurum Oluşturma',
  'institution.edit': 'Kurum Kimliği & Yapısı Düzenleme',
  'institution.delete': 'Kurum Silme',
  'institution.approve': 'Kurum Onayı',
  'institution.export': 'Kurum Verisi Dışa Aktarma',
  'admin.view': 'Yöneticileri Görüntüleme',
  'admin.create': 'Alt Yönetici Ekleme / Yetki Devri',
  'admin.edit': 'Alt Yönetici Yetkisi Düzenleme',
  'admin.delete': 'Alt Yönetici Yetkisi Kaldırma',
  'admin.approve': 'Yönetici Onayı',
  'admin.export': 'Yönetici Listesi Dışa Aktarma',
  'settings.view': 'Kurum Ayarlarını Görüntüleme',
  'settings.create': 'Ayar Şablonu Oluşturma',
  'settings.edit': 'Kurum & Sistem Ayarlarını Düzenleme',
  'settings.delete': 'Ayar Sıfırlama',
  'settings.approve': 'Ayar Onayı',
  'settings.export': 'Yedek / Ayar Dışa Aktarma',
} as unknown as Readonly<Record<AdminPermissionKey, string>>;

export function getPermissionLabelTR(key: AdminPermissionKey): string {
  const mapped = (PERMISSION_KEY_LABELS_TR as Record<string, string>)[key];
  if (mapped) return mapped;
  return key;
}

export interface ResolvedAdminUiContext {
  canAccessPortal: boolean;
  isSuperAdmin: boolean;
  hierarchyTier: AdminHierarchyTier;
  tierMeta: {
    label: string;
    shortLabel: string;
    badgeClass: string;
    description: string;
  };
  needsReview: boolean;
  reviewReason?: string;
  assignments: AdminScopedAssignment[];
  activeAssignment: AdminScopedAssignment | null;
  activeAssignmentId: string | null;
  activeCity: string;
  activeUnitCode: string;
  activeUnitId: string;
  activeInstitutionType: 'ALL' | InstitutionType;
  activeGroupIdx: number;
  lockedGroupIdx: number | null;
  activeScopeSummary: string;
  effectivePermissions: AdminPermissionKey[];
  permissionSet: ReadonlySet<AdminPermissionKey>;
  delegablePermissions: AdminPermissionKey[];
  delegableTiers: Array<Exclude<AdminHierarchyTier, 'SUPER_ADMIN' | 'PERSONNEL'>>;
  visibleCategories: AdminDashboardCategoryMeta[];
  visibleCategoryKeys: AdminDashboardCategoryKey[];
  canManageInstitutions: boolean;
  canManagePersonnelAndGroups: boolean;
  canManageGroupsStructure: boolean;
  canManageAdmins: boolean;
  canManageLeaveAndSwaps: boolean;
  canApproveFinalDirector: boolean;
  canManageSettings: boolean;
  canViewHistory: boolean;
}

export function resolveAdminUiContext(params: {
  isSuperAdmin: boolean;
  userEmail?: string | null;
  userUid?: string | null;
  myAdminDoc?: AuthorizedAdminDoc | null;
  activeUnit?: InstitutionUnitDoc | null;
  allUnits?: ReadonlyArray<InstitutionUnitDoc>;
  activeAssignmentId?: string | null;
}): ResolvedAdminUiContext {
  const knownUnits = params.allUnits || (params.activeUnit ? [params.activeUnit] : []);
  const cleanEmail = (
    params.userEmail ||
    params.myAdminDoc?.email ||
    (params.isSuperAdmin ? ROOT_SUPER_ADMIN_EMAIL : '')
  )
    .trim()
    .toLowerCase();

  const syntheticUser = cleanEmail
    ? {
        uid: params.userUid || params.myAdminDoc?.uid || `uid:${cleanEmail}`,
        email: cleanEmail,
        emailVerified: true,
      }
    : null;

  const requestedAssignmentId =
    params.activeAssignmentId !== undefined
      ? params.activeAssignmentId
      : getActiveAdminAssignmentId();

  const normalized = normalizeAuthorizedAdminDoc(params.myAdminDoc || null, knownUnits);

  // Pick effective active assignment when user has multiple assignments
  let selectedAssignmentId = requestedAssignmentId || null;
  if (
    !params.isSuperAdmin &&
    normalized.effectiveAssignments.length > 0 &&
    (!selectedAssignmentId ||
      !normalized.effectiveAssignments.some((a) => a.id === selectedAssignmentId))
  ) {
    // Prefer an assignment matching activeUnit if available, else the first assignment with admin.panel.access, else first assignment
    const unitMatch = params.activeUnit
      ? normalized.effectiveAssignments.find((a) => {
          if (normalizeCityKeyTR(a.city) !== normalizeCityKeyTR(params.activeUnit?.city)) {
            return false;
          }
          if (a.tier === 'PROVINCE_ADMIN') return true;
          return (
            (a.unitId && a.unitId === params.activeUnit?.id) ||
            (a.unitCode &&
              normalizeUnitCodeKey(a.unitCode) ===
                normalizeUnitCodeKey(params.activeUnit?.unitCode))
          );
        })
      : null;
    const panelMatch = normalized.effectiveAssignments.find((a) =>
      a.permissions.includes('admin.panel.access')
    );
    selectedAssignmentId =
      unitMatch?.id || panelMatch?.id || normalized.effectiveAssignments[0]?.id || null;
  }

  const resolution = resolveEffectivePermissions({
    user: syntheticUser,
    adminDoc: params.myAdminDoc || null,
    isSuperAdmin: params.isSuperAdmin,
    activeAssignmentId: selectedAssignmentId,
    knownUnits,
  });

  const canPortal = canAccessAdminPortal(params.isSuperAdmin, params.myAdminDoc, {
    user: syntheticUser,
    activeAssignmentId: selectedAssignmentId,
    knownUnits,
  });

  const hierarchyTier: AdminHierarchyTier = resolution.isSuperAdmin
    ? 'SUPER_ADMIN'
    : canPortal
    ? resolution.hierarchyTier
    : 'PERSONNEL';

  const activeAssign = resolution.matchedAssignment;
  const permSet = new Set<AdminPermissionKey>(
    canPortal || resolution.isSuperAdmin ? resolution.effectivePermissions : []
  );

  const activeCity = resolution.isSuperAdmin
    ? params.activeUnit?.city || 'Türkiye Geneli'
    : activeAssign?.city || normalized.resolvedCity || params.activeUnit?.city || '';
  const activeUnitCode = resolution.isSuperAdmin
    ? params.activeUnit?.unitCode || 'TÜM-KURUMLAR'
    : activeAssign?.unitCode || normalized.resolvedUnitCode || params.activeUnit?.unitCode || '';
  const activeUnitId = resolution.isSuperAdmin
    ? params.activeUnit?.id || ''
    : activeAssign?.unitId || normalized.resolvedUnitId || params.activeUnit?.id || '';
  const activeInstitutionType: 'ALL' | InstitutionType = resolution.isSuperAdmin
    ? 'ALL'
    : activeAssign?.institutionType || normalized.resolvedInstitutionType || 'ALL';
  const activeGroupIdx =
    hierarchyTier === 'GROUP_ADMIN'
      ? activeAssign?.groupIdx ?? normalized.resolvedGroupIdx ?? 0
      : -1;

  const lockedGroupIdx =
    hierarchyTier === 'GROUP_ADMIN' && activeGroupIdx >= 0 ? activeGroupIdx : null;

  let activeScopeSummary = 'Kapsam Tanımsız';
  if (hierarchyTier === 'SUPER_ADMIN') {
    activeScopeSummary = params.activeUnit
      ? `Türkiye Geneli • Aktif: ${params.activeUnit.city} / ${params.activeUnit.name} (${params.activeUnit.unitCode})`
      : 'Türkiye Geneli • Tüm İller ve Kurumlar';
  } else if (hierarchyTier === 'PROVINCE_ADMIN') {
    activeScopeSummary = `${activeCity || 'İl'} İl Geneli${
      params.activeUnit ? ` • Aktif Kurum: ${params.activeUnit.name} (${params.activeUnit.unitCode})` : ' • Tüm Kurumlar'
    }`;
  } else if (hierarchyTier === 'INSTITUTION_ADMIN') {
    const unitLabel =
      params.activeUnit &&
      normalizeUnitCodeKey(params.activeUnit.unitCode) === normalizeUnitCodeKey(activeUnitCode)
        ? `${params.activeUnit.name} (${params.activeUnit.unitCode})`
        : activeUnitCode || 'Kurum';
    activeScopeSummary = `${activeCity || 'İl'} • ${unitLabel}`;
  } else if (hierarchyTier === 'GROUP_ADMIN') {
    const groupLabel =
      params.activeUnit &&
      lockedGroupIdx !== null &&
      params.activeUnit.groupNames[lockedGroupIdx]
        ? params.activeUnit.groupNames[lockedGroupIdx]
        : `${(lockedGroupIdx ?? 0) + 1}. Grup`;
    activeScopeSummary = `${activeCity || 'İl'} • ${activeUnitCode || 'Kurum'} • Yalnızca ${groupLabel}`;
  } else {
    activeScopeSummary = 'Personel Kapsamı (Yönetici Yetkisi Yok)';
  }

  // Delegable tiers & permissions (strictly subset of caller's active permissions)
  let delegableTiers: Array<Exclude<AdminHierarchyTier, 'SUPER_ADMIN' | 'PERSONNEL'>> = [];
  if (hierarchyTier === 'SUPER_ADMIN') {
    delegableTiers = ['PROVINCE_ADMIN', 'INSTITUTION_ADMIN', 'GROUP_ADMIN'];
  } else if (hierarchyTier === 'PROVINCE_ADMIN' && (permSet.has('admin.create') || permSet.has('admin.edit'))) {
    delegableTiers = ['INSTITUTION_ADMIN', 'GROUP_ADMIN'];
  } else if (hierarchyTier === 'INSTITUTION_ADMIN' && (permSet.has('admin.create') || permSet.has('admin.edit'))) {
    delegableTiers = ['INSTITUTION_ADMIN', 'GROUP_ADMIN'];
  }

  const delegablePermissions: AdminPermissionKey[] =
    hierarchyTier === 'SUPER_ADMIN'
      ? Array.from(ALL_VALID_PERMISSION_KEYS)
      : delegableTiers.length > 0
      ? Array.from(ALL_VALID_PERMISSION_KEYS).filter((k) => permSet.has(k))
      : [];

  // Category visibility rules (strictly hidden if unauthorized)
  const canManageInstitutions =
    hierarchyTier === 'SUPER_ADMIN' ||
    ((hierarchyTier === 'PROVINCE_ADMIN' || hierarchyTier === 'INSTITUTION_ADMIN') &&
      (permSet.has('institution.view') ||
        permSet.has('institution.create') ||
        permSet.has('institution.edit') ||
        permSet.has('institution.delete')));

  const canManagePersonnelAndGroups =
    hierarchyTier === 'SUPER_ADMIN' ||
    (hierarchyTier !== 'PERSONNEL' &&
      (permSet.has('personnel.view') ||
        permSet.has('personnel.create') ||
        permSet.has('personnel.edit') ||
        permSet.has('personnel.delete') ||
        permSet.has('group.view') ||
        permSet.has('group.create') ||
        permSet.has('group.edit') ||
        permSet.has('group.delete')));

  const canManageGroupsStructure =
    hierarchyTier === 'SUPER_ADMIN' ||
    ((hierarchyTier === 'PROVINCE_ADMIN' || hierarchyTier === 'INSTITUTION_ADMIN') &&
      (permSet.has('group.create') ||
        permSet.has('group.delete') ||
        permSet.has('institution.edit')));

  const canManageAdmins =
    hierarchyTier === 'SUPER_ADMIN' ||
    ((hierarchyTier === 'PROVINCE_ADMIN' || hierarchyTier === 'INSTITUTION_ADMIN') &&
      (permSet.has('admin.view') ||
        permSet.has('admin.create') ||
        permSet.has('admin.edit') ||
        permSet.has('admin.delete')));

  const canManageLeaveAndSwaps =
    hierarchyTier === 'SUPER_ADMIN' ||
    (hierarchyTier !== 'PERSONNEL' &&
      (permSet.has('leave.view') ||
        permSet.has('leave.create') ||
        permSet.has('leave.edit') ||
        permSet.has('leave.delete') ||
        permSet.has('leave.approve') ||
        permSet.has('leave.approve_gs') ||
        permSet.has('leave.approve_bureau') ||
        permSet.has('leave.approve_director')));

  const canApproveFinalDirector =
    hierarchyTier === 'SUPER_ADMIN' ||
    (hierarchyTier !== 'PERSONNEL' && permSet.has('leave.approve_director'));

  const canManageSettings =
    hierarchyTier === 'SUPER_ADMIN' ||
    ((hierarchyTier === 'PROVINCE_ADMIN' || hierarchyTier === 'INSTITUTION_ADMIN') &&
      (permSet.has('settings.view') ||
        permSet.has('settings.edit') ||
        permSet.has('shift.edit') ||
        permSet.has('institution.edit')));

  const canViewHistory =
    hierarchyTier === 'SUPER_ADMIN' ||
    (hierarchyTier !== 'PERSONNEL' &&
      canPortal &&
      (permSet.has('admin.panel.access') ||
        permSet.has('report.view') ||
        permSet.has('admin.view') ||
        permSet.has('leave.view') ||
        permSet.has('shift.view')));

  const visibleCategories = ADMIN_DASHBOARD_CATEGORIES.filter((cat) => {
    switch (cat.key) {
      case 'institution_management':
        return canManageInstitutions;
      case 'personnel_and_groups':
        return canManagePersonnelAndGroups;
      case 'admin_assignments':
        return canManageAdmins;
      case 'leave_and_swap_approvals':
        return canManageLeaveAndSwaps;
      case 'institution_settings':
        return canManageSettings;
      case 'permissions_and_history':
        return canViewHistory;
      default:
        return false;
    }
  });

  return {
    canAccessPortal: canPortal,
    isSuperAdmin: resolution.isSuperAdmin,
    hierarchyTier,
    tierMeta: HIERARCHY_TIER_META[hierarchyTier],
    needsReview: normalized.needsReview,
    reviewReason: normalized.reviewReason,
    assignments: normalized.effectiveAssignments,
    activeAssignment: activeAssign,
    activeAssignmentId: selectedAssignmentId,
    activeCity,
    activeUnitCode,
    activeUnitId,
    activeInstitutionType,
    activeGroupIdx,
    lockedGroupIdx,
    activeScopeSummary,
    effectivePermissions: Array.from(permSet),
    permissionSet: permSet,
    delegablePermissions,
    delegableTiers,
    visibleCategories,
    visibleCategoryKeys: visibleCategories.map((c) => c.key),
    canManageInstitutions,
    canManagePersonnelAndGroups,
    canManageGroupsStructure,
    canManageAdmins,
    canManageLeaveAndSwaps,
    canApproveFinalDirector,
    canManageSettings,
    canViewHistory,
  };
}

export interface ScopedAdminViewRecord {
  adminDoc: AuthorizedAdminDoc;
  normalized: ReturnType<typeof normalizeAuthorizedAdminDoc>;
  visibleAssignments: AdminScopedAssignment[];
  canCallerModify: boolean;
}

export function filterVisibleSubordinateAdmins(params: {
  allAdmins: ReadonlyArray<AuthorizedAdminDoc>;
  callerUiContext: ResolvedAdminUiContext;
  callerEmail?: string | null;
  allUnits: ReadonlyArray<InstitutionUnitDoc>;
}): ScopedAdminViewRecord[] {
  const { allAdmins, callerUiContext, callerEmail, allUnits } = params;
  if (!callerUiContext.canManageAdmins) {
    return [];
  }
  const cleanCallerEmail = (callerEmail || '').trim().toLowerCase();

  const results: ScopedAdminViewRecord[] = [];

  for (const docItem of allAdmins) {
    // Account status controls access, but must not hide tasks from the administrative inventory.
    const norm = normalizeAuthorizedAdminDoc({ ...docItem, suspended: false, startsAtMs: 0, endsAtMs: Number.MAX_SAFE_INTEGER }, allUnits);
    if (callerUiContext.isSuperAdmin) {
      results.push({
        adminDoc: docItem,
        normalized: norm,
        visibleAssignments:
          norm.effectiveAssignments.length > 0
            ? norm.effectiveAssignments
            : [
                {
                  id: `legacy_${docItem.email}`,
                  tier: norm.resolvedTier === 'PERSONNEL' ? 'INSTITUTION_ADMIN' : norm.resolvedTier,
                  adminRole: docItem.adminRole || 'ADMIN',
                  city: docItem.city || norm.resolvedCity || 'Belirsiz',
                  unitId: norm.resolvedUnitId || '',
                  unitCode: docItem.unitCode || norm.resolvedUnitCode || '',
                  institutionType: docItem.institutionType || 'ALL',
                  groupIdx:
                    typeof docItem.assignedGroupIdx === 'number' ? docItem.assignedGroupIdx : -1,
                  permissions: Array.isArray(docItem.permissions) ? docItem.permissions : [],
                  assignedByEmail: docItem.addedByEmail || ROOT_SUPER_ADMIN_EMAIL,
                },
              ],
        canCallerModify: true,
      });
      continue;
    }

    // For PROVINCE_ADMIN and INSTITUTION_ADMIN, filter assignments strictly within caller's active scope
    const matchingAssignments = norm.effectiveAssignments.filter((assign) => {
      const scopeCheck = isScopeWithinParentScope({
        parentTier: callerUiContext.hierarchyTier,
        parentScope: {
          city: callerUiContext.activeCity,
          unitId: callerUiContext.activeUnitId,
          unitCode: callerUiContext.activeUnitCode,
          institutionType: callerUiContext.activeInstitutionType,
          groupIdx: callerUiContext.activeGroupIdx,
        },
        childTier: assign.tier,
        childScope: {
          city: assign.city,
          unitId: assign.unitId,
          unitCode: assign.unitCode,
          institutionType: assign.institutionType,
          groupIdx: assign.groupIdx,
        },
        knownUnits: allUnits,
      });
      return scopeCheck.withinScope;
    });

    if (matchingAssignments.length > 0) {
      const ownedByCaller =
        (docItem.addedByEmail || '').trim().toLowerCase() === cleanCallerEmail;
      results.push({
        adminDoc: docItem,
        normalized: norm,
        visibleAssignments: matchingAssignments,
        canCallerModify:
          ownedByCaller &&
          HIERARCHY_TIER_RANK[callerUiContext.hierarchyTier] >=
            HIERARCHY_TIER_RANK[matchingAssignments[0].tier],
      });
    }
  }

  return results;
}

function getTierBadgeClasses(tier: AdminHierarchyTier, isLight: boolean): string {
  switch (tier) {
    case 'SUPER_ADMIN':
      return isLight
        ? 'bg-amber-50 text-amber-700 border-amber-300'
        : 'bg-amber-500/15 text-amber-300 border-amber-500/35';
    case 'PROVINCE_ADMIN':
      return isLight
        ? 'bg-sky-50 text-sky-700 border-sky-300'
        : 'bg-sky-500/15 text-sky-300 border-sky-500/35';
    case 'INSTITUTION_ADMIN':
      return isLight
        ? 'bg-rose-50 text-rose-700 border-rose-300'
        : 'bg-rose-500/15 text-rose-300 border-rose-500/35';
    case 'GROUP_ADMIN':
      return isLight
        ? 'bg-emerald-50 text-emerald-700 border-emerald-300'
        : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35';
    default:
      return isLight
        ? 'bg-slate-100 text-slate-600 border-slate-300'
        : 'bg-slate-800 text-slate-300 border-slate-700';
  }
}

export interface AdminHierarchyScopeBannerProps {
  uiContext: ResolvedAdminUiContext;
  allUnits: InstitutionUnitDoc[];
  onSwitchAssignment?: (assignmentId: string) => void;
  compact?: boolean;
  isLight?: boolean;
}

export const AdminHierarchyScopeBanner: React.FC<AdminHierarchyScopeBannerProps> = ({
  uiContext,
  allUnits,
  onSwitchAssignment,
  compact = false,
  isLight = false,
}) => {
  const handleSelectAssignment = (assignmentId: string) => {
    setActiveAdminAssignmentId(assignmentId);
    if (onSwitchAssignment) {
      onSwitchAssignment(assignmentId);
    }
  };

  const tierBadgeCls = getTierBadgeClasses(uiContext.hierarchyTier, isLight);

  return (
    <div
      className={`rounded-xl sm:rounded-2xl border ${
        isLight
          ? 'bg-white border-slate-200/90 text-slate-900 shadow-xs'
          : 'bg-[#0F172A] border-slate-800/90 text-slate-100'
      } ${compact ? 'p-2 sm:p-3.5' : 'p-3.5 sm:p-5'} space-y-2 sm:space-y-3`}
    >
      <div className="flex flex-wrap items-center justify-between gap-1.5 sm:gap-2.5">
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1 overflow-hidden">
          <span
            className={`inline-flex items-center gap-1 sm:gap-1.5 px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-lg text-[10.5px] sm:text-[11px] font-bold tracking-wide border shrink-0 ${tierBadgeCls}`}
          >
            <Shield className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
            <span className="truncate max-w-[170px] sm:max-w-none">{uiContext.tierMeta.label}</span>
          </span>
          <span
            className={`hidden sm:inline-flex px-2 py-0.5 rounded-md border text-[10px] font-mono font-semibold shrink-0 ${
              isLight
                ? 'bg-slate-50 border-slate-200 text-slate-500'
                : 'bg-[#090D16] border-slate-800 text-slate-400'
            }`}
          >
            {uiContext.tierMeta.shortLabel}
          </span>
          <span
            className={`text-[11px] sm:text-xs font-semibold truncate min-w-0 ${
              isLight ? 'text-slate-700' : 'text-slate-200'
            }`}
          >
            {uiContext.activeScopeSummary}
          </span>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 text-[10.5px] sm:text-[11px] font-semibold shrink-0">
          <span
            className={`px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-lg border font-mono tabular-nums whitespace-nowrap ${
              isLight
                ? 'bg-sky-50 border-sky-200 text-sky-700'
                : 'bg-sky-500/10 border-sky-500/30 text-sky-300'
            }`}
          >
            {uiContext.effectivePermissions.length} <span className="hidden sm:inline">Aktif </span>Yetki
          </span>
          {uiContext.canApproveFinalDirector && (
            <span
              className={`${compact ? 'hidden sm:inline-flex' : 'inline-flex'} items-center gap-1.5 px-2.5 py-1 rounded-lg border whitespace-nowrap ${
                isLight
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                  : 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
              }`}
            >
              <Building2 className="w-3.5 h-3.5 shrink-0" />
              <span>Müdür Son Onay Yetkili</span>
            </span>
          )}
        </div>
      </div>

      {uiContext.needsReview && (
        <div
          className={`rounded-xl border px-3.5 py-2.5 text-xs flex items-start gap-2.5 ${
            isLight
              ? 'border-amber-300 bg-amber-50 text-amber-900'
              : 'border-amber-500/35 bg-amber-950/30 text-amber-200'
          }`}
        >
          <AlertTriangle className="w-4 h-4 shrink-0 text-amber-500 mt-0.5" />
          <div>
            <p className="font-bold">Eski Yönetici Kaydı İnceleme Gerektiriyor (needsReview)</p>
            <p
              className={`text-[11px] mt-0.5 leading-relaxed ${
                isLight ? 'text-amber-800/90' : 'text-amber-300/90'
              }`}
            >
              {uiContext.reviewReason ||
                'Bu yönetici kaydında il veya kurum kodu belirsiz olduğu için güvenlik nedeniyle geniş yetki verilmedi. Lütfen Süper Yönetici üzerinden il ve kurum kapsamını güncelleyin.'}
            </p>
          </div>
        </div>
      )}

      {!uiContext.isSuperAdmin && uiContext.assignments.length > 1 && (
        <div
          className={`pt-3 border-t flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 ${
            isLight ? 'border-slate-200' : 'border-slate-800/90'
          }`}
        >
          <div
            className={`text-[11px] font-bold flex items-center gap-1.5 ${
              isLight ? 'text-sky-700' : 'text-sky-300'
            }`}
          >
            <RefreshCw className="w-3.5 h-3.5 shrink-0" />
            <span>
              Çoklu Görev Ataması (
              <span className="font-mono tabular-nums">
                {uiContext.assignments.length}/{MAX_ADMIN_ASSIGNMENTS}
              </span>
              ) — Aktif Kapsam Seçin:
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {uiContext.assignments.map((assign, idx) => {
              const isSelected = assign.id === uiContext.activeAssignmentId;
              const matchedUnit = allUnits.find(
                (u) =>
                  (assign.unitId && u.id === assign.unitId) ||
                  (assign.unitCode &&
                    normalizeUnitCodeKey(u.unitCode) === normalizeUnitCodeKey(assign.unitCode))
              );
              const scopeLabel =
                assign.tier === 'PROVINCE_ADMIN'
                  ? `${assign.city} İl Geneli`
                  : assign.tier === 'GROUP_ADMIN'
                  ? `${assign.city} • ${matchedUnit?.name || assign.unitCode} (${
                      assign.groupIdx + 1
                    }. Grup)`
                  : `${assign.city} • ${matchedUnit?.name || assign.unitCode}`;

              return (
                <button
                  key={assign.id}
                  type="button"
                  onClick={() => handleSelectAssignment(assign.id)}
                  className={`min-h-[38px] px-3 py-1.5 rounded-xl text-[11px] font-bold transition-colors border cursor-pointer focus:outline-none focus:ring-2 focus:ring-rose-500/40 ${
                    isSelected
                      ? 'bg-rose-600 text-white border-rose-500 shadow-xs'
                      : isLight
                      ? 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                      : 'bg-[#090D16] text-slate-300 border-slate-800 hover:border-slate-700 hover:text-white'
                  }`}
                >
                  <span className="font-mono tabular-nums">#{idx + 1}</span> {scopeLabel}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};

export interface AdminHierarchyAssignmentPanelProps {
  mode: 'assignments' | 'history' | 'both';
  isSuperAdmin: boolean;
  userEmail?: string | null;
  userUid?: string | null;
  myAdminDoc?: AuthorizedAdminDoc | null;
  activeUnit: InstitutionUnitDoc | null;
  allUnits: InstitutionUnitDoc[];
  authorizedAdmins: AuthorizedAdminDoc[];
  cloudLeaveRequests?: UnitLeaveRequestDoc[];
  onSwitchAssignment?: (assignmentId: string) => void;
  onShowToast?: (msg: string) => void;
  isLight?: boolean;
}

const TURKISH_CITIES_SUGGESTIONS = [
  'Kütahya',
  'İstanbul',
  'Ankara',
  'İzmir',
  'Bursa',
  'Antalya',
  'Konya',
  'Adana',
  'Gaziantep',
  'Kocaeli',
  'Mersin',
  'Eskişehir',
  'Manisa',
  'Kayseri',
  'Samsun',
  'Balıkesir',
  'Afyonkarahisar',
  'Uşak',
  'Bilecik',
  'Denizli',
  'Sakarya',
  'Trabzon',
  'Erzurum',
  'Diyarbakır',
];

export const AdminHierarchyAssignmentPanel: React.FC<AdminHierarchyAssignmentPanelProps> = ({
  mode,
  isSuperAdmin,
  userEmail,
  userUid,
  myAdminDoc,
  activeUnit,
  allUnits,
  authorizedAdmins,
  cloudLeaveRequests = [],
  onSwitchAssignment,
  onShowToast,
  isLight = false,
}) => {
  const [activeAssignmentIdState, setActiveAssignmentIdState] = useState<string | null>(() =>
    getActiveAdminAssignmentId()
  );

  const uiContext = useMemo(
    () =>
      resolveAdminUiContext({
        isSuperAdmin,
        userEmail,
        userUid,
        myAdminDoc,
        activeUnit,
        allUnits,
        activeAssignmentId: activeAssignmentIdState,
      }),
    [
      isSuperAdmin,
      userEmail,
      userUid,
      myAdminDoc,
      activeUnit,
      allUnits,
      activeAssignmentIdState,
    ]
  );

  const handleAssignmentSwitch = (newId: string) => {
    setActiveAdminAssignmentId(newId);
    setActiveAssignmentIdState(newId);
    if (onSwitchAssignment) {
      onSwitchAssignment(newId);
    }
    if (onShowToast) {
      onShowToast('Aktif yönetici görev kapsamı değiştirildi.');
    }
  };

  // Form state for adding/editing a scoped assignment
  const defaultTier: Exclude<AdminHierarchyTier, 'SUPER_ADMIN' | 'PERSONNEL'> =
    uiContext.delegableTiers.includes('INSTITUTION_ADMIN')
      ? 'INSTITUTION_ADMIN'
      : uiContext.delegableTiers[0] || 'GROUP_ADMIN';

  const [editingAssignmentId, setEditingAssignmentId] = useState<string>('');
  const [targetEmail, setTargetEmail] = useState<string>('');
  const [targetName, setTargetName] = useState<string>('');
  const [selectedTier, setSelectedTier] =
    useState<Exclude<AdminHierarchyTier, 'SUPER_ADMIN' | 'PERSONNEL'>>(defaultTier);
  const [selectedRole, setSelectedRole] = useState<AdminAuthorityRole>(
    defaultTier === 'GROUP_ADMIN' ? 'GROUP_SUPERVISOR' : 'UNIT_SUPERVISOR'
  );
  const [selectedCity, setSelectedCity] = useState<string>(
    activeUnit?.city || uiContext.activeCity || 'Kütahya'
  );
  const [selectedUnitId, setSelectedUnitId] = useState<string>(
    activeUnit?.id || uiContext.activeUnitId || ''
  );
  const [selectedInstitutionType, setSelectedInstitutionType] = useState<'ALL' | InstitutionType>(
    activeUnit?.institutionType || 'ALL'
  );
  const [selectedGroupIdx, setSelectedGroupIdx] = useState<number>(0);
  const [selectedPermissions, setSelectedPermissions] = useState<AdminPermissionKey[]>(() => {
    const roleDefaults = getConservativeLegacyPermissionsForRole(
      defaultTier === 'GROUP_ADMIN' ? 'GROUP_SUPERVISOR' : 'UNIT_SUPERVISOR'
    );
    const delegableSet = new Set(uiContext.delegablePermissions);
    return roleDefaults.filter((p) => delegableSet.has(p));
  });

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Units filtered by caller's scope and selected city
  const manageableUnits = useMemo(() => {
    return allUnits.filter((u) =>
      canAdminManageUnit(u, myAdminDoc, isSuperAdmin, {
        activeAssignmentId: uiContext.activeAssignmentId,
        knownUnits: allUnits,
      })
    );
  }, [allUnits, myAdminDoc, isSuperAdmin, uiContext.activeAssignmentId]);

  const unitsInSelectedCity = useMemo(() => {
    const cityKey = normalizeCityKeyTR(selectedCity);
    if (!cityKey) return manageableUnits;
    const filtered = manageableUnits.filter((u) => normalizeCityKeyTR(u.city) === cityKey);
    return filtered;
  }, [manageableUnits, selectedCity]);

  const resolvedSelectedUnit = useMemo(() => {
    if (selectedUnitId) {
      const byId = unitsInSelectedCity.find((u) => u.id === selectedUnitId);
      if (byId) return byId;
    }
    return selectedUnitId ? null : unitsInSelectedCity[0] || null;
  }, [selectedUnitId, unitsInSelectedCity]);

  const availableRolesForTier = useMemo((): AdminAuthorityRole[] => {
    if (selectedTier === 'PROVINCE_ADMIN') {
      return ['DIRECTOR', 'BUREAU_ADMIN', 'QUALITY_COORD'];
    }
    if (selectedTier === 'GROUP_ADMIN') {
      return ['GROUP_SUPERVISOR'];
    }
    if (uiContext.isSuperAdmin) {
      return [
        'DIRECTOR',
        'BUREAU_ADMIN',
        'QUALITY_COORD',
        'UNIT_SUPERVISOR',
        'TEST_ADMIN',
      ];
    }
    return ['UNIT_SUPERVISOR', 'BUREAU_ADMIN', 'QUALITY_COORD'];
  }, [selectedTier, uiContext.isSuperAdmin]);

  const applyRolePresetPermissions = (
    role: AdminAuthorityRole,
    tier: Exclude<AdminHierarchyTier, 'SUPER_ADMIN' | 'PERSONNEL'>
  ) => {
    const delegableSet = new Set(uiContext.delegablePermissions);
    const baseDefaults = getConservativeLegacyPermissionsForRole(
      tier === 'GROUP_ADMIN' ? 'GROUP_SUPERVISOR' : role
    );
    const extraForTier: AdminPermissionKey[] =
      tier === 'PROVINCE_ADMIN'
        ? [
            'admin.panel.access',
            'institution.view',
            'institution.create',
            'institution.edit',
            'admin.view',
            'admin.create',
            'admin.edit',
            'admin.delete',
            'settings.view',
            'settings.edit',
          ]
        : tier === 'GROUP_ADMIN'
        ? [
            'leave.view',
            'leave.approve_gs',
            'shift.view',
          ]
        : [];
    const combined = Array.from(new Set([...baseDefaults, ...extraForTier])).filter(
      (p) => delegableSet.has(p) && (tier !== 'GROUP_ADMIN' || p !== 'admin.panel.access')
    );
    setSelectedPermissions(combined);
  };

  const handleTierChange = (
    nextTier: Exclude<AdminHierarchyTier, 'SUPER_ADMIN' | 'PERSONNEL'>
  ) => {
    setSelectedTier(nextTier);
    const nextRole: AdminAuthorityRole =
      nextTier === 'GROUP_ADMIN'
        ? 'GROUP_SUPERVISOR'
        : nextTier === 'PROVINCE_ADMIN'
        ? 'DIRECTOR'
        : 'UNIT_SUPERVISOR';
    setSelectedRole(nextRole);
    applyRolePresetPermissions(nextRole, nextTier);
  };

  const handleRoleChange = (nextRole: AdminAuthorityRole) => {
    setSelectedRole(nextRole);
    applyRolePresetPermissions(nextRole, selectedTier);
  };

  const togglePermission = (perm: AdminPermissionKey) => {
    if (!uiContext.delegablePermissions.includes(perm)) return;
    setSelectedPermissions((prev) =>
      prev.includes(perm) ? prev.filter((p) => p !== perm) : [...prev, perm]
    );
  };

  const [step, setStep] = useState(0);
  const resetForm = () => {
    setStep(0);
    setEditingAssignmentId('');
    setTargetEmail('');
    setTargetName('');
    const tier = uiContext.delegableTiers.includes('INSTITUTION_ADMIN')
      ? 'INSTITUTION_ADMIN'
      : uiContext.delegableTiers[0] || 'GROUP_ADMIN';
    setSelectedTier(tier);
    const role = tier === 'GROUP_ADMIN' ? 'GROUP_SUPERVISOR' : 'UNIT_SUPERVISOR';
    setSelectedRole(role);
    setSelectedCity(activeUnit?.city || uiContext.activeCity || 'Kütahya');
    setSelectedUnitId(activeUnit?.id || uiContext.activeUnitId || '');
    setSelectedGroupIdx(0);
    applyRolePresetPermissions(role, tier);
    setErrorMsg(null);
  };

  const loadAssignmentIntoForm = (
    adminDoc: AuthorizedAdminDoc,
    assign: AdminScopedAssignment
  ) => {
    setStep(0);
    setEditingAssignmentId(assign.id);
    requestAnimationFrame(()=>document.getElementById('admin-assignment-form')?.scrollIntoView({block:'start'}));
    setTargetEmail(adminDoc.email);
    setTargetName(adminDoc.name);
    const tier: Exclude<AdminHierarchyTier, 'SUPER_ADMIN' | 'PERSONNEL'> =
      assign.tier === 'PROVINCE_ADMIN' ||
      assign.tier === 'INSTITUTION_ADMIN' ||
      assign.tier === 'GROUP_ADMIN'
        ? assign.tier
        : 'INSTITUTION_ADMIN';
    setSelectedTier(tier);
    setSelectedRole(assign.adminRole || (tier === 'GROUP_ADMIN' ? 'GROUP_SUPERVISOR' : 'UNIT_SUPERVISOR'));
    setSelectedCity(assign.city || activeUnit?.city || uiContext.activeCity || 'Kütahya');
    const matchedUnit = allUnits.find(
      (u) =>
        (assign.unitId && u.id === assign.unitId) ||
        (assign.unitCode && normalizeCityKeyTR(u.city) === normalizeCityKeyTR(assign.city) &&
          normalizeUnitCodeKey(u.unitCode) === normalizeUnitCodeKey(assign.unitCode))
    );
    setSelectedUnitId(matchedUnit?.id || assign.unitId || '');
    setSelectedInstitutionType(assign.institutionType || matchedUnit?.institutionType || 'ALL');
    setSelectedGroupIdx(assign.groupIdx >= 0 ? assign.groupIdx : 0);
    const delegableSet = new Set(uiContext.delegablePermissions);
    setSelectedPermissions(assign.permissions.filter((p) => delegableSet.has(p)));
    setErrorMsg(null);
    setSuccessMsg(null);
  };

  // Live preview validation via canDelegateAssignment
  const liveDelegationPreview = useMemo(() => {
    const operation = editingAssignmentId ? 'admin.edit' : 'admin.create';
    if (selectedRole === 'ADMIN') return { allowed: false, reason: 'Geçerli bir görev seçin.' };
    if (selectedTier !== 'PROVINCE_ADMIN' && !resolvedSelectedUnit)
      return { allowed:false, reason:'Seçili ilde geçerli bir kurum seçin.' };
    if (!isSuperAdmin && !uiContext.effectivePermissions.includes(operation)) {
      return { allowed: false, reason: 'Bu işlem için yetkiniz yok.' };
    }
    if (!uiContext.canManageAdmins) {
      return { allowed: false, reason: 'Alt yönetici atama yetkiniz bulunmuyor.' };
    }
    const targetUnit = selectedTier === 'PROVINCE_ADMIN' ? null : resolvedSelectedUnit;
    const candidate: AdminScopedAssignment = {
      id: editingAssignmentId || 'preview_assign',
      tier: selectedTier,
      adminRole: selectedRole,
      city:
        uiContext.hierarchyTier === 'PROVINCE_ADMIN' ||
        uiContext.hierarchyTier === 'INSTITUTION_ADMIN'
          ? uiContext.activeCity || selectedCity
          : targetUnit?.city || selectedCity || 'Kütahya',
      unitId: selectedTier === 'PROVINCE_ADMIN' ? '' : targetUnit?.id || '',
      unitCode:
        selectedTier === 'PROVINCE_ADMIN'
          ? ''
          : targetUnit?.unitCode || uiContext.activeUnitCode || '',
      institutionType:
        selectedTier === 'PROVINCE_ADMIN'
          ? selectedInstitutionType
          : targetUnit?.institutionType || uiContext.activeInstitutionType || 'CAGRI_ALICI',
      groupIdx: selectedTier === 'GROUP_ADMIN' ? selectedGroupIdx : -1,
      permissions: selectedPermissions,
      assignedByEmail: (userEmail || ROOT_SUPER_ADMIN_EMAIL).trim().toLowerCase(),
    };
    return canDelegateAssignment({
      callerAdminDoc: myAdminDoc,
      callerIsSuperAdmin: isSuperAdmin,
      callerEmail: userEmail,
      activeCallerAssignmentId: uiContext.activeAssignmentId,
      operation,
      candidateAssignment: candidate,
      knownUnits: allUnits,
    });
  }, [
    uiContext,
    selectedTier,
    selectedRole,
    selectedCity,
    selectedInstitutionType,
    selectedGroupIdx,
    selectedPermissions,
    editingAssignmentId,
    resolvedSelectedUnit,
    userEmail,
    myAdminDoc,
    isSuperAdmin,
    allUnits,
  ]);

  // Embedded previews may disable native form submission and modal dialogs.
  // The explicit save button on the summary is the final confirmation.
  const advanceAssignment = (container: HTMLElement) => {
    if (isSubmitting || step >= 4) return;
    const fields = container.querySelectorAll<HTMLInputElement | HTMLSelectElement>(
      'fieldset:not([hidden]) input, fieldset:not([hidden]) select'
    );
    for (const field of fields) {
      if (!field.reportValidity()) return;
    }
    setErrorMsg(null);
    setSuccessMsg(null);
    setStep(step + 1);
  };

  const handleSaveAssignment = async () => {
    if (isSubmitting || step !== 4) return;
    setErrorMsg(null);
    setSuccessMsg(null);

    const cleanTargetEmail = targetEmail.trim().toLowerCase();
    const cleanTargetName = targetName.trim();
    if (!cleanTargetEmail || !cleanTargetEmail.includes('@')) {
      setErrorMsg('Lütfen geçerli bir Google e-posta adresi girin.');
      return;
    }
    if (cleanTargetName.length < 2) {
      setErrorMsg('Lütfen yönetici ad soyad / unvan bilgisini girin.');
      return;
    }
    if (selectedPermissions.length === 0) {
      setErrorMsg('En az 1 devredilebilir yetki seçmelisiniz.');
      return;
    }
    if (!liveDelegationPreview.allowed) {
      setErrorMsg(
        liveDelegationPreview.reason || 'Seçilen kapsam veya yetkiler devredilemez.'
      );
      return;
    }

    const targetUnit = selectedTier === 'PROVINCE_ADMIN' ? null : resolvedSelectedUnit;
    if (selectedTier !== 'PROVINCE_ADMIN' && !targetUnit && !uiContext.activeUnitCode) {
      setErrorMsg('Kurum İdari Büro Sorumlusu veya Grup Sorumlusu ataması için geçerli bir kurum seçilmelidir.');
      return;
    }

    // Check 5-assignment limit before calling cloud
    const existingAdmin = authorizedAdmins.find(
      (a) => a.email.trim().toLowerCase() === cleanTargetEmail
    );
    if (existingAdmin && !editingAssignmentId) {
      const normExisting = normalizeAuthorizedAdminDoc(existingAdmin, allUnits);
      if (normExisting.effectiveAssignments.length >= MAX_ADMIN_ASSIGNMENTS) {
        setErrorMsg(
          `Bir yöneticiye en fazla ${MAX_ADMIN_ASSIGNMENTS} bağımsız görev ataması tanımlanabilir.`
        );
        return;
      }
      if (!isSuperAdmin && normExisting.effectiveAssignments.length >= 1) {
        setErrorMsg(
          'Alt yönetici atamalarında tek atama kuralı geçerlidir; çoklu kurum ataması yalnızca Süper Yönetici tarafından yapılabilir.'
        );
        return;
      }
    }

    setIsSubmitting(true);
    try {
      await upsertAdminScopedAssignmentInCloud(
        {
          email: cleanTargetEmail,
          name: cleanTargetName,
          hierarchyTier: selectedTier,
          adminRole: selectedRole,
          city:
            uiContext.hierarchyTier === 'PROVINCE_ADMIN' ||
            uiContext.hierarchyTier === 'INSTITUTION_ADMIN'
              ? uiContext.activeCity || selectedCity
              : targetUnit?.city || selectedCity || 'Kütahya',
          unitId: selectedTier === 'PROVINCE_ADMIN' ? '' : targetUnit?.id || '',
          unitCode:
            selectedTier === 'PROVINCE_ADMIN'
              ? ''
              : targetUnit?.unitCode || uiContext.activeUnitCode || '',
          institutionType:
            selectedTier === 'PROVINCE_ADMIN'
              ? selectedInstitutionType
              : targetUnit?.institutionType || uiContext.activeInstitutionType || 'CAGRI_ALICI',
          assignedGroupIdx: selectedTier === 'GROUP_ADMIN' ? selectedGroupIdx : -1,
          permissions:
            selectedTier === 'GROUP_ADMIN'
              ? selectedPermissions.filter((p) => p !== 'admin.panel.access')
              : selectedPermissions,
          assignmentId: editingAssignmentId || undefined,
        },
        myAdminDoc,
        {
          activeAssignmentId: uiContext.activeAssignmentId,
          knownUnits: allUnits,
        }
      );

      const actionLabel = editingAssignmentId ? 'güncellendi' : 'eklendi';
      setSuccessMsg(`${cleanTargetName} (${cleanTargetEmail}) yönetici ataması ${actionLabel}.`);
      if (onShowToast) {
        onShowToast(`Yönetici ataması ${actionLabel}: ${cleanTargetName}`);
      }
      resetForm();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Yönetici ataması kaydedilemedi.';
      setErrorMsg(message);
      onShowToast?.(message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRemoveSingleAssignment = async (
    adminEmail: string,
    assignment: AdminScopedAssignment,
    totalAssignmentsCount: number
  ) => {
    if (!window.confirm(`${adminEmail} • ${assignment.city} ${assignment.unitCode || ''} • ${getAdminRoleMeta(assignment.adminRole).label}\n${totalAssignmentsCount > 1 ? 'Yalnızca bu görev kaldırılacak.' : 'Son görev ve yönetici kaydı kaldırılacak.'} Devam edilsin mi?`)) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    setIsSubmitting(true);
    try {
      await removeAdminScopedAssignmentFromCloud(
        {
          email: adminEmail,
          assignmentId: assignment.id,
          unitId: assignment.unitId || undefined,
          unitCode: assignment.unitCode || undefined,
          groupIdx: assignment.tier === 'GROUP_ADMIN' ? assignment.groupIdx : undefined,
        },
        myAdminDoc,
        {
          activeAssignmentId: uiContext.activeAssignmentId,
          knownUnits: allUnits,
        }
      );
      const msg =
        totalAssignmentsCount > 1
          ? `${adminEmail} kullanıcısının "${assignment.id}" ataması kaldırıldı (diğer ${
              totalAssignmentsCount - 1
            } ataması korundu).`
          : `${adminEmail} yönetici kaydı tamamen kaldırıldı.`;
      setSuccessMsg(msg);
      if (onShowToast) {
        onShowToast(msg);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Yönetici ataması kaldırılamadı.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const [search, setSearch] = useState('');
  const [checkedEmails, setCheckedEmails] = useState<string[]>([]);
  const visibleSubordinateAdmins = useMemo(
    () =>
      filterVisibleSubordinateAdmins({
        allAdmins: authorizedAdmins,
        callerUiContext: uiContext,
        callerEmail: userEmail,
        allUnits,
      }),
    [authorizedAdmins, uiContext, userEmail, allUnits]
  ).filter(({adminDoc,visibleAssignments}) => [adminDoc.name,adminDoc.email,adminDoc.addedByEmail,accountStatus(adminDoc),
      ...visibleAssignments.flatMap(a => [a.city, a.unitCode, getAdminRoleMeta(a.adminRole).label])]
    .join(' ').toLocaleLowerCase('tr-TR').includes(search.trim().toLocaleLowerCase('tr-TR')));
  const oldPermissions = authorizedAdmins.find(a=>a.email===targetEmail)?.assignments?.find(a=>a.id===editingAssignmentId)?.permissions || [];
  const added = selectedPermissions.filter(p=>!oldPermissions.includes(p));
  const removed = oldPermissions.filter(p=>!selectedPermissions.includes(p));

  const signedLeaveApprovalHistory = useMemo(() => {
    const items: Array<{
      requestId: string;
      personName: string;
      leaveType: string;
      startDate: string;
      status: string;
      stageKey: string;
      signedBy: string;
      signedByEmail?: string;
      roleLabel: string;
      signedAtIso: string;
      verificationCode?: string;
    }> = [];

    for (const req of cloudLeaveRequests) {
      if (
        uiContext.lockedGroupIdx !== null &&
        req.groupIdx !== uiContext.lockedGroupIdx
      ) {
        continue;
      }
      const approvals = req.approvals || {};
      const stages: Array<{
        key: string;
        stamp?: {
          signedBy: string;
          signerUid?: string;
          roleLabel: string;
          signedAtIso: string;
          verificationCode?: string;
        };
      }> = [
        { key: 'PARTNER', stamp: approvals.partner },
        { key: 'GS', stamp: approvals.gs },
        { key: 'PARTNER_GS', stamp: approvals.partnerGs?.approved ? approvals.partnerGs : undefined },
        { key: 'QUALITY', stamp: approvals.quality },
        { key: 'BUREAU', stamp: approvals.bureau },
        { key: 'DIRECTOR', stamp: approvals.director },
      ];
      for (const st of stages) {
        if (st.stamp && st.stamp.signedBy) {
          items.push({
            requestId: req.id,
            personName: req.personName,
            leaveType: req.type,
            startDate: req.startDate,
            status: req.status,
            stageKey: st.key,
            signedBy: st.stamp.signedBy,
            signedByEmail: st.stamp.signerUid,
            roleLabel: st.stamp.roleLabel,
            signedAtIso: st.stamp.signedAtIso,
            verificationCode: st.stamp.verificationCode,
          });
        }
      }
    }
    return items.sort((a, b) => b.signedAtIso.localeCompare(a.signedAtIso));
  }, [cloudLeaveRequests, uiContext.lockedGroupIdx]);

  const showAssignmentsSection = mode === 'assignments' || mode === 'both';
  const showHistorySection = mode === 'history' || mode === 'both';

  const cardSurface = isLight
    ? 'bg-white border-slate-200/90 text-slate-900 shadow-xs'
    : 'bg-[#0F172A] border-slate-800/90 text-slate-100';
  const subtleSurface = isLight
    ? 'bg-slate-50 border-slate-200/90'
    : 'bg-[#090D16] border-slate-800/90';
  const dividerBorder = isLight ? 'border-slate-200' : 'border-slate-800/90';
  const mutedText = isLight ? 'text-slate-500' : 'text-slate-400';
  const labelText = isLight ? 'text-slate-600' : 'text-slate-400';
  const inputCls = isLight
    ? 'w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-slate-900 placeholder:text-slate-400 focus:border-rose-500 focus:ring-2 focus:ring-rose-500/20 focus:outline-none transition-colors'
    : 'w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-[#090D16] border border-slate-800 text-xs font-semibold text-slate-100 placeholder:text-slate-500 focus:border-rose-500 focus:ring-2 focus:ring-rose-500/25 focus:outline-none transition-colors';

  const modMetaMap: Record<string, { label: string; icon: React.ReactNode }> = {
    personnel: { label: 'Personel', icon: <Users className="w-3.5 h-3.5 text-sky-500" /> },
    shift: { label: 'Vardiya', icon: <Calendar className="w-3.5 h-3.5 text-rose-500" /> },
    leave: { label: 'İzin & Becayiş', icon: <FileText className="w-3.5 h-3.5 text-amber-500" /> },
    group: { label: 'Nöbet Grubu', icon: <Layers className="w-3.5 h-3.5 text-emerald-500" /> },
    institution: { label: 'Kurum', icon: <Building2 className="w-3.5 h-3.5 text-sky-500" /> },
    admin: { label: 'Yönetici', icon: <Crown className="w-3.5 h-3.5 text-amber-500" /> },
    report: { label: 'Rapor', icon: <BarChart3 className="w-3.5 h-3.5 text-emerald-500" /> },
    settings: { label: 'Ayarlar', icon: <Settings className="w-3.5 h-3.5 text-slate-400" /> },
  };

  return (
    <div className="space-y-5">
      {/* Active Hierarchy Tier & Multi-Assignment Scope Banner */}
      <AdminHierarchyScopeBanner
        uiContext={uiContext}
        allUnits={allUnits}
        onSwitchAssignment={handleAssignmentSwitch}
        isLight={isLight}
      />

      {errorMsg && step !== 4 && (
        <div
          role="alert"
          className={`rounded-xl border px-4 py-3 text-xs font-semibold flex items-center justify-between gap-3 ${
            isLight
              ? 'border-rose-300 bg-rose-50 text-rose-800'
              : 'border-rose-500/40 bg-rose-950/35 text-rose-200'
          }`}
        >
          <span className="inline-flex items-center gap-2 min-w-0">
            <AlertTriangle className="w-4 h-4 text-rose-500 shrink-0" />
            <span>{errorMsg}</span>
          </span>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            aria-label="Hata mesajını kapat"
            className={`w-8 h-8 rounded-lg inline-flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
              isLight ? 'text-rose-600 hover:bg-rose-100' : 'text-rose-300 hover:bg-rose-900/50'
            }`}
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {successMsg && (
        <div
          role="status"
          className={`rounded-xl border px-4 py-3 text-xs font-semibold flex items-center justify-between gap-3 ${
            isLight
              ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
              : 'border-emerald-500/40 bg-emerald-950/35 text-emerald-200'
          }`}
        >
          <span className="inline-flex items-center gap-2 min-w-0">
            <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
            <span>{successMsg}</span>
          </span>
          <button
            type="button"
            onClick={() => setSuccessMsg(null)}
            aria-label="Başarı mesajını kapat"
            className={`w-8 h-8 rounded-lg inline-flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
              isLight
                ? 'text-emerald-700 hover:bg-emerald-100'
                : 'text-emerald-300 hover:bg-emerald-900/50'
            }`}
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* SECTION 1: YÖNETİCİ ATAMALARI (Hiyerarşik Çoklu Atama & Yetki Devri) */}
      {showAssignmentsSection && (
        <div className="space-y-5">
          {!uiContext.canManageAdmins ? (
            <div className={`rounded-2xl border p-6 text-center space-y-2 ${cardSurface}`}>
              <div
                className={`w-11 h-11 rounded-xl border mx-auto flex items-center justify-center ${
                  isLight
                    ? 'bg-slate-100 border-slate-200 text-slate-500'
                    : 'bg-[#090D16] border-slate-800 text-slate-400'
                }`}
              >
                <Lock className="w-5 h-5" />
              </div>
              <p className="text-sm font-bold">Yönetici Atama Yetkiniz Bulunmuyor</p>
              <p className={`text-xs max-w-md mx-auto leading-relaxed ${mutedText}`}>
                Alt yönetici tanımlama ve yetki devri işlemleri yalnızca yetkili Süper Yönetici, İl
                Yöneticisi veya Kurum İdari Büro Sorumlusu hesapları tarafından yapılabilir.
              </p>
            </div>
          ) : (
            <>
              {(isSuperAdmin || uiContext.effectivePermissions.includes(editingAssignmentId ? 'admin.edit' : 'admin.create')) && <div
                role="group"
                aria-label="Yönetici ataması"
                id="admin-assignment-form"
                onKeyDown={(event) => {
                  if (event.key === 'Enter' && event.target instanceof HTMLInputElement && !event.nativeEvent.isComposing) {
                    event.preventDefault();
                    advanceAssignment(event.currentTarget);
                  }
                }}
                className={`rounded-2xl border p-4 sm:p-5 space-y-5 ${cardSurface}`}
              >
                <div
                  className={`flex flex-wrap items-start justify-between gap-3 border-b pb-4 ${dividerBorder}`}
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <div
                      className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${
                        isLight
                          ? 'bg-rose-50 border-rose-200 text-rose-600'
                          : 'bg-rose-500/15 border-rose-500/35 text-rose-400'
                      }`}
                    >
                      <Crown className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-sm sm:text-base font-bold font-['Outfit',sans-serif]">
                        {editingAssignmentId
                          ? `Yönetici Atamasını Düzenle (${editingAssignmentId})`
                          : 'Yeni Hiyerarşik Yönetici / Çoklu Görev Ataması'}
                      </h3>
                      <p className={`text-xs mt-0.5 leading-relaxed ${mutedText}`}>
                        Yalnızca kendi kapsamınız içerisindeki birimlere ve kendinizde bulunan
                        yetkilerin alt kümesini devredebilirsiniz. (Maksimum{' '}
                        <span className="font-mono tabular-nums font-semibold">
                          {MAX_ADMIN_ASSIGNMENTS}
                        </span>{' '}
                        bağımsız atama)
                      </p>
                    </div>
                  </div>
                  {editingAssignmentId && (
                    <button
                      type="button"
                      onClick={resetForm}
                      className={`min-h-[40px] px-3.5 py-1.5 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
                        isLight
                          ? 'bg-slate-100 hover:bg-slate-200 border-slate-200 text-slate-700'
                          : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-200'
                      }`}
                    >
                      Yeni Atama Moduna Dön
                    </button>
                  )}
                </div>

                <nav aria-label="Atama adımları" className="flex flex-wrap gap-2">
                  {['Kişi','Kapsam','Görev','İzinler','Özet'].map((label,i)=>
                    <button type="button" key={label} disabled={isSubmitting || i>step} aria-current={i===step?'step':undefined}
                      className={i===step?'rounded-lg bg-sky-700 p-2 text-white':'p-2 disabled:opacity-50'}
                      onClick={()=>setStep(i)}>{i+1}. {label}</button>)}
                </nav>
                <fieldset hidden={step!==0} disabled={step!==0}>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label
                      className={`block text-[11px] font-bold uppercase tracking-wider mb-1.5 ${labelText}`}
                    >
                      Google E-Posta Adresi
                    </label>
                    <input
                      type="email"
                      required
                      readOnly={!!editingAssignmentId} value={targetEmail}
                      onChange={(e) => setTargetEmail(e.target.value)}
                      placeholder="ornek.personel@gmail.com"
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label
                      className={`block text-[11px] font-bold uppercase tracking-wider mb-1.5 ${labelText}`}
                    >
                      Ad Soyad / Unvan
                    </label>
                    <input
                      type="text"
                      required
                      list="admin-personnel"
                      value={targetName}
                      onChange={(e) => setTargetName(e.target.value)}
                      placeholder="Örn: Ahmet Yılmaz (112 AÇM Müdürü)"
                      className={inputCls}
                    />
                    <datalist id="admin-personnel">{Array.from(new Set(manageableUnits.flatMap(u=>u.groupMembers || []).flatMap(m=>m.split(',')).map(n=>n.trim()).filter(Boolean))).map(n=><option key={n} value={n}/>)}</datalist>
                  </div>
                </div>

                </fieldset>
                <fieldset hidden={step!==1} disabled={step!==1} className="space-y-3">
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  <div>
                    <label
                      className={`block text-[11px] font-bold uppercase tracking-wider mb-1.5 ${labelText}`}
                    >
                      Hiyerarşi Seviyesi (Kapsam Katmanı)
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      {uiContext.delegableTiers.map((tierKey) => {
                        const meta = HIERARCHY_TIER_META[tierKey];
                        const active = selectedTier === tierKey;
                        return (
                          <button
                            key={tierKey}
                            type="button"
                            onClick={() => handleTierChange(tierKey)}
                            className={`min-h-[48px] px-3 py-2 rounded-xl text-left border transition-colors cursor-pointer focus:outline-none focus:ring-2 focus:ring-rose-500/40 ${
                              active
                                ? isLight
                                  ? 'bg-rose-50 border-rose-400 text-rose-900 shadow-xs'
                                  : 'bg-rose-500/15 border-rose-500 text-white'
                                : isLight
                                ? 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                                : 'bg-[#090D16] border-slate-800 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                            }`}
                          >
                            <div className="text-[11px] font-bold leading-snug">{meta.label}</div>
                            <div
                              className={`text-[9px] font-mono mt-0.5 ${
                                active
                                  ? isLight
                                    ? 'text-rose-600'
                                    : 'text-rose-300'
                                  : mutedText
                              }`}
                            >
                              {meta.shortLabel}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                </div>
                {/* Row 3: Scope Selectors (City, Institution, Shift Group) */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-1">
                  {/* City Selector */}
                  <div>
                    <label
                      className={`block text-[11px] font-bold uppercase tracking-wider mb-1.5 ${labelText}`}
                    >
                      İl Kapsamı (City)
                    </label>
                    {uiContext.hierarchyTier === 'SUPER_ADMIN' ? (
                      <>
                        <input
                          type="text"
                          list="tr-cities-list"
                          value={selectedCity}
                          onChange={(e) => { setSelectedCity(e.target.value); setSelectedUnitId(''); setSelectedGroupIdx(0); }}
                          placeholder="Örn: Kütahya"
                          className={inputCls}
                        />
                        <datalist id="tr-cities-list">
                          {TURKISH_CITIES_SUGGESTIONS.map((c) => (
                            <option key={c} value={c} />
                          ))}
                        </datalist>
                      </>
                    ) : (
                      <div
                        className={`min-h-[44px] px-3.5 py-2 rounded-xl border text-xs font-bold flex items-center gap-2 ${
                          isLight
                            ? 'bg-sky-50 border-sky-200 text-sky-800'
                            : 'bg-[#090D16] border-slate-800 text-sky-300'
                        }`}
                      >
                        <MapPin className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">
                          {uiContext.activeCity || selectedCity} (Kendi İlinizle Sınırlı)
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Institution or Institution Type Selector */}
                  {selectedTier === 'PROVINCE_ADMIN' ? (
                    <div className="sm:col-span-2">
                      <label
                        className={`block text-[11px] font-bold uppercase tracking-wider mb-1.5 ${labelText}`}
                      >
                        İl Geneli Kurum Türü Kapsamı
                      </label>
                      <select
                        value={selectedInstitutionType}
                        onChange={(e) =>
                          setSelectedInstitutionType(e.target.value as 'ALL' | InstitutionType)
                        }
                        className={inputCls}
                      >
                        <option value="ALL">Tüm 112 AÇM Birimleri (ALL)</option>
                        {INSTITUTION_TYPES.map((it) => (
                          <option key={it.id} value={it.id}>
                            {it.emoji} {it.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  ) : (
                    <div className={selectedTier === 'GROUP_ADMIN' ? '' : 'sm:col-span-2'}>
                      <label
                        className={`block text-[11px] font-bold uppercase tracking-wider mb-1.5 ${labelText}`}
                      >
                        Atanacak Kurum (Unit)
                      </label>
                      <select
                        value={resolvedSelectedUnit?.id || ''}
                        onChange={(e) => {
                          const found = allUnits.find((u) => u.id === e.target.value);
                          setSelectedUnitId(e.target.value);
                          if (found) {
                            setSelectedCity(found.city);
                            setSelectedInstitutionType(found.institutionType);
                          }
                        }}
                        className={inputCls}
                      >
                        {unitsInSelectedCity.length === 0 ? (
                          <option value="">Kapsamınızda kurum bulunamadı</option>
                        ) : (
                          unitsInSelectedCity.map((u) => (
                            <option key={u.id} value={u.id}>
                              {u.city} — {u.name} ({u.unitCode})
                            </option>
                          ))
                        )}
                      </select>
                    </div>
                  )}

                  {/* Group Selector when GROUP_ADMIN */}
                  {selectedTier === 'GROUP_ADMIN' && (
                    <div>
                      <label
                        className={`block text-[11px] font-bold uppercase tracking-wider mb-1.5 ${labelText}`}
                      >
                        Atanacak Nöbet Grubu
                      </label>
                      <select
                        value={selectedGroupIdx}
                        onChange={(e) => setSelectedGroupIdx(Number(e.target.value))}
                        className={`${inputCls} ${
                          isLight ? 'text-emerald-700' : 'text-emerald-300'
                        }`}
                      >
                        {Array.from(
                          { length: resolvedSelectedUnit?.numGroups || 5 },
                          (_, gIdx) => (
                            <option key={gIdx} value={gIdx}>
                              {resolvedSelectedUnit?.groupNames[gIdx] || `${gIdx + 1}. Grup`} (İndeks{' '}
                              {gIdx})
                            </option>
                          )
                        )}
                      </select>
                    </div>
                  )}
                </div>

                </fieldset>
                <fieldset hidden={step!==2} disabled={step!==2}>
                  <div>
                    <label
                      className={`block text-[11px] font-bold uppercase tracking-wider mb-1.5 ${labelText}`}
                    >
                      İdari Rol / Onay Makamı
                    </label>
                    <select
                      value={selectedRole}
                      onChange={(e) => handleRoleChange(e.target.value as AdminAuthorityRole)}
                      className={inputCls}
                    >
                      {selectedRole === 'ADMIN' && <option disabled value="ADMIN">Görev seçin</option>}
                      {availableRolesForTier.map((rKey) => {
                        const rMeta = getAdminRoleMeta(rKey);
                        return (
                          <option key={rKey} value={rKey}>
                            {rMeta.label}
                          </option>
                        );
                      })}
                    </select>
                    <p className={`text-[11px] mt-1.5 leading-relaxed ${mutedText}`}>
                      {getAdminRoleMeta(selectedRole).description}
                    </p>
                  </div>
                </fieldset>
                <fieldset hidden={step!==3} disabled={step!==3}>
                <div className={`rounded-xl border p-4 space-y-4 ${subtleSurface}`}>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h4 className="text-xs font-bold flex items-center gap-2">
                        <span>Devredilebilir İzin Anahtarları</span>
                        <span
                          className={`px-2 py-0.5 rounded-md text-[10px] font-mono tabular-nums font-bold border ${
                            isLight
                              ? 'bg-white border-slate-200 text-slate-700'
                              : 'bg-[#0F172A] border-slate-700 text-slate-300'
                          }`}
                        >
                          {selectedPermissions.length} / {uiContext.delegablePermissions.length}{' '}
                          seçili
                        </span>
                      </h4>
                      <p className={`text-[11px] mt-0.5 ${mutedText}`}>
                        Yalnızca sizin aktif görevinizde sahip olduğunuz izinler listelenir. Her
                        izin birbirinden bağımsızdır.
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => applyRolePresetPermissions(selectedRole, selectedTier)}
                        className={`min-h-[34px] px-3 py-1 rounded-lg border text-[11px] font-bold transition-colors cursor-pointer ${
                          isLight
                            ? 'bg-rose-50 hover:bg-rose-100 border-rose-200 text-rose-700'
                            : 'bg-rose-500/15 hover:bg-rose-500/25 border-rose-500/35 text-rose-300'
                        }`}
                      >
                        Varsayılan Rol İzinleri
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setSelectedPermissions(
                            uiContext.delegablePermissions.filter(
                              (p) =>
                                (p.endsWith('.view') || p === 'admin.panel.access') &&
                                (selectedTier !== 'GROUP_ADMIN' || p !== 'admin.panel.access')
                            )
                          )
                        }
                        className={`min-h-[34px] px-3 py-1 rounded-lg border text-[11px] font-semibold transition-colors cursor-pointer ${
                          isLight
                            ? 'bg-white hover:bg-slate-100 border-slate-200 text-slate-700'
                            : 'bg-slate-800/80 hover:bg-slate-700 border-slate-700 text-slate-200'
                        }`}
                      >
                        Salt Görüntüleme
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setSelectedPermissions(
                            uiContext.delegablePermissions.filter(
                              (p) => selectedTier !== 'GROUP_ADMIN' || p !== 'admin.panel.access'
                            )
                          )
                        }
                        className={`min-h-[34px] px-3 py-1 rounded-lg border text-[11px] font-semibold transition-colors cursor-pointer ${
                          isLight
                            ? 'bg-white hover:bg-slate-100 border-slate-200 text-slate-700'
                            : 'bg-slate-800/80 hover:bg-slate-700 border-slate-700 text-slate-200'
                        }`}
                      >
                        Tüm Devredilebilir İzinler
                      </button>
                    </div>
                  </div>

                  {/* Special / Portal / Approval Stage Permissions */}
                  <div className="space-y-2">
                    <div
                      className={`text-[10px] font-bold uppercase tracking-wider ${
                        isLight ? 'text-amber-700' : 'text-amber-300'
                      }`}
                    >
                      Özel Panel ve İzin Onay Aşaması Yetkileri
                    </div>
                    {selectedTier === 'GROUP_ADMIN' && (
                      <p className={`text-[11px] ${mutedText}`}>
                        Grup sorumlularına yönetici paneli açılmaz; tüm grup onay işlemlerini kendi
                        bireysel personel sayfalarından yaparlar.
                      </p>
                    )}
                    <div className="flex flex-wrap gap-2">
                      {(
                        [
                          'admin.panel.access',
                          'leave.approve_gs',
                          'leave.approve_bureau',
                          'leave.approve_director',
                        ] as AdminPermissionKey[]
                      )
                        .filter(
                          (k) =>
                            uiContext.delegablePermissions.includes(k) &&
                            (selectedTier !== 'GROUP_ADMIN' || k !== 'admin.panel.access')
                        )
                        .map((permKey) => {
                          const checked = selectedPermissions.includes(permKey);
                          return (
                            <button
                              key={permKey}
                              type="button"
                              onClick={() => togglePermission(permKey)}
                              className={`min-h-[38px] px-3 py-1.5 rounded-xl text-[11px] font-semibold border transition-colors flex items-center gap-2 cursor-pointer focus:outline-none focus:ring-2 focus:ring-amber-500/40 ${
                                checked
                                  ? isLight
                                    ? 'bg-amber-50 border-amber-400 text-amber-900'
                                    : 'bg-amber-500/15 border-amber-400/70 text-amber-200'
                                  : isLight
                                  ? 'bg-white border-slate-200 text-slate-600 hover:border-slate-300 hover:text-slate-900'
                                  : 'bg-[#0F172A] border-slate-800 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                              }`}
                            >
                              {checked ? (
                                <CheckSquare className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                              ) : (
                                <Square className="w-3.5 h-3.5 opacity-50 shrink-0" />
                              )}
                              <span>{getPermissionLabelTR(permKey)}</span>
                            </button>
                          );
                        })}
                    </div>
                  </div>

                  {/* Module Permissions Grid */}
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-2.5 pt-1">
                    {PERMISSION_MODULES.map((mod) => {
                      const modulePerms = uiContext.delegablePermissions.filter(
                        (p) =>
                          p.startsWith(`${mod}.`) &&
                          p !== 'admin.panel.access' &&
                          p !== 'leave.approve_gs' &&
                          p !== 'leave.approve_bureau' &&
                          p !== 'leave.approve_director'
                      );
                      if (modulePerms.length === 0) return null;

                      const modMeta = modMetaMap[mod] || { label: mod, icon: null };

                      return (
                        <div
                          key={mod}
                          className={`rounded-xl border p-3 space-y-2 ${
                            isLight
                              ? 'bg-white border-slate-200/90'
                              : 'bg-[#0F172A] border-slate-800/90'
                          }`}
                        >
                          <div
                            className={`text-[11px] font-bold border-b pb-1.5 flex items-center gap-1.5 ${dividerBorder}`}
                          >
                            {modMeta.icon}
                            <span>{modMeta.label}</span>
                          </div>
                          <div className="flex flex-col gap-1">
                            {modulePerms.map((permKey) => {
                              const checked = selectedPermissions.includes(permKey);
                              return (
                                <button
                                  key={permKey}
                                  type="button"
                                  onClick={() => togglePermission(permKey)}
                                  className={`min-h-[32px] w-full text-left cursor-pointer px-2 py-1 rounded-lg text-[11px] font-medium flex items-center gap-1.5 transition-colors ${
                                    checked
                                      ? isLight
                                        ? 'bg-rose-50 text-rose-800 font-semibold'
                                        : 'bg-rose-500/15 text-rose-200 font-semibold'
                                      : isLight
                                      ? 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                                      : 'text-slate-400 hover:bg-slate-800/60 hover:text-slate-200'
                                  }`}
                                >
                                  {checked ? (
                                    <CheckSquare className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                                  ) : (
                                    <Square className="w-3.5 h-3.5 opacity-45 shrink-0" />
                                  )}
                                  <span className="truncate">{getPermissionLabelTR(permKey)}</span>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                </fieldset>
                {step===4 && <section className="space-y-2 text-sm">
                  <strong>{targetName} • {targetEmail}</strong>
                  <p>{selectedCity} • {selectedTier !== 'PROVINCE_ADMIN' && resolvedSelectedUnit?.unitCode} {selectedTier === 'GROUP_ADMIN' && (selectedGroupIdx+1)+'. Grup'} • {getAdminRoleMeta(selectedRole).label}</p>
                  <p>Seçilen izinler • {selectedPermissions.map(p=>PERMISSION_KEY_LABELS_TR[p]).join(', ')}</p>
                  <p>Eklenen • {added.length} / Kaldırılan • {removed.map(p=>PERMISSION_KEY_LABELS_TR[p]).join(', ') || 'Yok'}</p>
                </section>}
                <div className="flex justify-between">
                  <button type="button" disabled={step===0 || isSubmitting} onClick={()=>setStep(step-1)}>Geri</button>
                  {step<4 && <button type="button" onClick={event => {
                    const container = event.currentTarget.closest<HTMLElement>('#admin-assignment-form');
                    if (container) advanceAssignment(container);
                  }} className="rounded-lg bg-sky-700 px-5 py-2 text-white"
                    disabled={(step===1 && (selectedCity.trim().length < 2 || (selectedTier!=='PROVINCE_ADMIN' && !resolvedSelectedUnit))) || (step===0 && targetName.trim().length<2) || (step===2 && !availableRolesForTier.includes(selectedRole)) || (step===3 && !selectedPermissions.length)}>İleri</button>}
                </div>
                {step===4 && <>
                {errorMsg && <p role="alert" className="rounded-lg border border-rose-500 p-3 text-sm">{errorMsg}</p>}
                <div
                  className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t ${dividerBorder}`}
                >
                  <div className="text-xs">
                    {liveDelegationPreview.allowed ? (
                      <span
                        className={`inline-flex items-center gap-1.5 font-semibold ${
                          isLight ? 'text-emerald-700' : 'text-emerald-400'
                        }`}
                      >
                        <CheckCircle2 className="w-4 h-4 shrink-0" />
                        <span>
                          Yetki motoru doğrulaması uygun: Bu atama kapsamınız içinde devredilebilir.
                        </span>
                      </span>
                    ) : (
                      <span
                        className={`inline-flex items-center gap-1.5 font-semibold ${
                          isLight ? 'text-amber-700' : 'text-amber-300'
                        }`}
                      >
                        <AlertTriangle className="w-4 h-4 shrink-0" />
                        <span>{liveDelegationPreview.reason}</span>
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={handleSaveAssignment}
                    disabled={isSubmitting || !liveDelegationPreview.allowed}
                    className="min-h-[44px] px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-white text-xs font-bold shadow-xs transition-colors cursor-pointer disabled:cursor-not-allowed shrink-0"
                  >
                    {isSubmitting
                      ? 'Kaydediliyor...'
                      : editingAssignmentId
                      ? 'Atamayı Güncelle'
                      : 'Yönetici Atamasını Kaydet'}
                  </button>
                </div>
                </>}
              </div>}

              {/* Assigned Administrators & Multi-Assignments List */}
              <div className={`rounded-2xl border p-4 sm:p-5 space-y-4 ${cardSurface}`}>
                <div className={`border-b pb-3 ${dividerBorder}`}>
                  <h3 className="text-sm sm:text-base font-bold font-['Outfit',sans-serif] flex items-center gap-2">
                    <span>Kapsamınızdaki Yetkili Yöneticiler ve Görev Atamaları</span>
                    <span
                      className={`px-2 py-0.5 rounded-md text-xs font-mono tabular-nums border ${
                        isLight
                          ? 'bg-slate-100 border-slate-200 text-slate-700'
                          : 'bg-[#090D16] border-slate-800 text-slate-300'
                      }`}
                    >
                      {visibleSubordinateAdmins.length}
                    </span>
                  </h3>
                  <p className={`text-xs mt-0.5 ${mutedText}`}>
                    Çoklu ataması bulunan yöneticilerin her görevi ayrı kart olarak gösterilir. Tek
                    bir görevi kaldırdığınızda yöneticinin diğer görevleri korunur.
                  </p>
                </div>

                <input className={inputCls} type="search" placeholder="Ad, e-posta, il, kurum, görev veya durum ara" value={search} onChange={e=>setSearch(e.target.value)}/>
                <details className="text-sm">
                  <summary>İl ve kurumlara göre görev dağılımı</summary>
                  {Array.from(new Set(visibleSubordinateAdmins.flatMap(r=>r.visibleAssignments.map(a=>a.city)))).sort().map(city=>
                    <details key={city} className="ml-3 py-1">
                      <summary>{city}</summary>
                      {visibleSubordinateAdmins.flatMap(r=>r.visibleAssignments.filter(a=>a.city===city).map(a=>
                        <p className="ml-4" key={r.adminDoc.email+a.id}>{a.unitCode || 'İl geneli'} {a.tier==='GROUP_ADMIN' && (a.groupIdx+1)+'. Grup'} • {r.adminDoc.name} • {getAdminRoleMeta(a.adminRole).label}</p>))}
                    </details>)}
                </details>
                {isSuperAdmin && <AdminAccountTools accounts={authorizedAdmins} labels={PERMISSION_KEY_LABELS_TR}
                  selected={checkedEmails.filter(email=>visibleSubordinateAdmins.some(r=>r.adminDoc.email===email))} clear={()=>setCheckedEmails([])}/>}
                {(isSuperAdmin || uiContext.effectivePermissions.includes('admin.export')) &&
                  <button type="button" className="text-xs underline" onClick={()=>{
                    const data = visibleSubordinateAdmins.map(({adminDoc:a,visibleAssignments})=>({
                      email:a.email, name:a.name, owner:a.addedByEmail, status:accountStatus(a), assignments:visibleAssignments
                    }));
                    const link = document.createElement('a');
                    link.href=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));
                    link.download='yonetici-yetkileri.json';
                    link.click();
                    setTimeout(()=>URL.revokeObjectURL(link.href),1000);
                  }}>Filtrelenmiş yetki raporunu indir</button>}
                {visibleSubordinateAdmins.length === 0 ? (
                  <div
                    className={`rounded-xl border p-6 text-center text-xs ${subtleSurface} ${mutedText}`}
                  >
                    Kapsamınızda kayıtlı yönetici ataması bulunamadı.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {visibleSubordinateAdmins.map((rec) => {
                      const { adminDoc, normalized, visibleAssignments } = rec;
                      return (
                        <div
                          key={adminDoc.email}
                          className={`rounded-xl border p-4 space-y-3 ${subtleSurface}`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                {isSuperAdmin && <input type="checkbox" aria-label={adminDoc.email} checked={checkedEmails.includes(adminDoc.email)}
                                  onChange={e=>setCheckedEmails(e.target.checked?[...checkedEmails,adminDoc.email]:checkedEmails.filter(x=>x!==adminDoc.email))}/>}
                                <span className="text-sm font-bold">{adminDoc.name}</span>
                                <span className="text-xs">{accountStatus(adminDoc)} {adminDoc.endsAtMs && adminDoc.endsAtMs < Number.MAX_SAFE_INTEGER ? ' • '+new Date(adminDoc.endsAtMs).toLocaleString('tr-TR') : ''}</span>
                                <span className={`text-xs font-mono ${mutedText}`}>
                                  {adminDoc.email}
                                </span>
                                <span
                                  className={`px-2 py-0.5 rounded-md border text-[10px] font-mono tabular-nums font-bold ${
                                    isLight
                                      ? 'bg-sky-50 border-sky-200 text-sky-700'
                                      : 'bg-sky-500/10 border-sky-500/30 text-sky-300'
                                  }`}
                                >
                                  {visibleAssignments.length} / {MAX_ADMIN_ASSIGNMENTS} Atama
                                </span>
                                {normalized.needsReview && (
                                  <span
                                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-bold ${
                                      isLight
                                        ? 'bg-amber-50 border-amber-300 text-amber-700'
                                        : 'bg-amber-500/15 border-amber-500/40 text-amber-300'
                                    }`}
                                  >
                                    <AlertTriangle className="w-3 h-3" />
                                    <span>İnceleme Gerekli (needsReview)</span>
                                  </span>
                                )}
                              </div>
                            </div>
                            <div className={`text-[11px] ${mutedText}`}>
                              İlk Ekleyen:{' '}
                              <span className="font-mono">
                                {adminDoc.addedByEmail || ROOT_SUPER_ADMIN_EMAIL}
                              </span>
                            </div>
                          </div>

                          {/* Individual Scoped Assignments */}
                          <div className="grid grid-cols-1 gap-2.5">
                            {visibleAssignments.map((assign, aIdx) => {
                              const tierInfo = HIERARCHY_TIER_META[assign.tier];
                              const tierBadgeCls = getTierBadgeClasses(assign.tier, isLight);
                              const roleInfo = getAdminRoleMeta(assign.adminRole);
                              const unitObj = allUnits.find(
                                (u) =>
                                  (assign.unitId && u.id === assign.unitId) ||
                                  (assign.unitCode &&
                                    normalizeUnitCodeKey(u.unitCode) ===
                                      normalizeUnitCodeKey(assign.unitCode))
                              );
                              const instMeta = getInstitutionMeta(
                                assign.institutionType === 'ALL'
                                  ? undefined
                                  : assign.institutionType
                              );

                              return (
                                <div
                                  key={assign.id}
                                  className={`rounded-xl border p-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3 ${
                                    isLight
                                      ? 'bg-white border-slate-200/90'
                                      : 'bg-[#0F172A] border-slate-800/90'
                                  }`}
                                >
                                  <div className="space-y-2 min-w-0">
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      <span
                                        className={`text-[10px] font-mono tabular-nums font-bold ${mutedText}`}
                                      >
                                        #{aIdx + 1}
                                      </span>
                                      <span
                                        className={`px-2 py-0.5 rounded-md text-[10px] font-bold border ${tierBadgeCls}`}
                                      >
                                        {tierInfo.label}
                                      </span>
                                      <span
                                        className={`px-2 py-0.5 rounded-md text-[10px] font-semibold border ${
                                          isLight
                                            ? 'bg-slate-100 border-slate-200 text-slate-700'
                                            : roleInfo.badgeClass
                                        }`}
                                      >
                                        {roleInfo.shortLabel}
                                      </span>
                                      <span
                                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-semibold ${
                                          isLight
                                            ? 'bg-slate-50 border-slate-200 text-slate-700'
                                            : 'bg-[#090D16] border-slate-800 text-slate-200'
                                        }`}
                                      >
                                        <MapPin className="w-3 h-3 text-rose-500" />
                                        <span>{assign.city || 'Belirsiz İl'}</span>
                                      </span>
                                      {assign.tier !== 'PROVINCE_ADMIN' && (
                                        <span
                                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-semibold ${
                                            isLight
                                              ? 'bg-sky-50 border-sky-200 text-sky-700'
                                              : 'bg-[#090D16] border-slate-800 text-sky-300'
                                          }`}
                                        >
                                          <Building2 className="w-3 h-3 shrink-0" />
                                          <span>
                                            {unitObj?.name || assign.unitCode || 'Kurum'} (
                                            {assign.unitCode || unitObj?.unitCode})
                                          </span>
                                        </span>
                                      )}
                                      {assign.tier === 'PROVINCE_ADMIN' && (
                                        <span
                                          className={`px-2 py-0.5 rounded-md border text-[10px] font-semibold ${
                                            isLight
                                              ? 'bg-sky-50 border-sky-200 text-sky-700'
                                              : 'bg-[#090D16] border-slate-800 text-sky-300'
                                          }`}
                                        >
                                          {assign.institutionType === 'ALL'
                                            ? 'Tüm Kurum Türleri'
                                            : `${instMeta.emoji} ${instMeta.shortLabel}`}
                                        </span>
                                      )}
                                      {assign.tier === 'GROUP_ADMIN' && assign.groupIdx >= 0 && (
                                        <span
                                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-bold ${
                                            isLight
                                              ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                                              : 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300'
                                          }`}
                                        >
                                          <Layers className="w-3 h-3 shrink-0" />
                                          <span>
                                            {unitObj?.groupNames[assign.groupIdx] ||
                                              `${assign.groupIdx + 1}. Grup`}
                                          </span>
                                        </span>
                                      )}
                                    </div>

                                    <div className="flex flex-wrap items-center gap-1">
                                      <span className={`text-[10px] font-semibold mr-1 ${mutedText}`}>
                                        Yetkiler (
                                        <span className="font-mono tabular-nums">
                                          {assign.permissions.length}
                                        </span>
                                        ):
                                      </span>
                                      {assign.permissions.slice(0, 8).map((pKey) => (
                                        <span
                                          key={pKey}
                                          className={`px-1.5 py-0.5 rounded border text-[9px] font-mono ${
                                            isLight
                                              ? 'bg-slate-50 border-slate-200 text-slate-600'
                                              : 'bg-[#090D16] border-slate-800 text-slate-300'
                                          }`}
                                        >
                                          {pKey}
                                        </span>
                                      ))}
                                      {assign.permissions.length > 8 && (
                                        <span
                                          className={`px-1.5 py-0.5 rounded text-[9px] font-mono font-semibold ${
                                            isLight
                                              ? 'bg-slate-100 text-slate-600'
                                              : 'bg-[#090D16] text-slate-400'
                                          }`}
                                        >
                                          +{assign.permissions.length - 8} diğer
                                        </span>
                                      )}
                                    </div>
                                  </div>

                                  <div className="flex items-center gap-2 shrink-0">
                                    <button
                                      type="button"
                                      disabled={!rec.canCallerModify || (!isSuperAdmin && !uiContext.effectivePermissions.includes("admin.edit"))}
                                      onClick={() => loadAssignmentIntoForm(adminDoc, assign)}
                                      className={`min-h-[40px] px-3 py-1.5 rounded-xl border text-[11px] font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                                        isLight
                                          ? 'bg-slate-100 hover:bg-slate-200 border-slate-200 text-slate-800'
                                          : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-100'
                                      }`}
                                    >
                                      <Pencil className="w-3.5 h-3.5" />
                                      <span>Düzenle</span>
                                    </button>
                                    <button
                                      type="button"
                                      disabled={isSubmitting || !rec.canCallerModify || (!isSuperAdmin && !uiContext.effectivePermissions.includes("admin.delete"))}
                                      onClick={() =>
                                        handleRemoveSingleAssignment(
                                          adminDoc.email,
                                          assign,
                                          normalized.effectiveAssignments.length
                                        )
                                      }
                                      className={`min-h-[40px] px-3 py-1.5 rounded-xl border text-[11px] font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50 ${
                                        isLight
                                          ? 'bg-rose-50 hover:bg-rose-100 border-rose-200 text-rose-700'
                                          : 'bg-rose-500/15 hover:bg-rose-500/25 border-rose-500/35 text-rose-300'
                                      }`}
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                      <span>
                                        {normalized.effectiveAssignments.length > 1
                                          ? 'Bu Atamayı Kaldır'
                                          : 'Yöneticiyi Kaldır'}
                                      </span>
                                    </button>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      )}

      {/* SECTION 2: YETKİ VE İŞLEM GEÇMİŞİ (Resolved Permission Matrix & Audit History) */}
      {showHistorySection && (
        <div className="space-y-5">
          {/* Active Effective Permission Matrix */}
          <div className={`rounded-2xl border p-4 sm:p-5 space-y-4 ${cardSurface}`}>
            <div
              className={`flex flex-wrap items-center justify-between gap-2.5 border-b pb-3 ${dividerBorder}`}
            >
              <div className="flex items-start gap-3 min-w-0">
                <div
                  className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${
                    isLight
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-600'
                      : 'bg-emerald-500/15 border-emerald-500/35 text-emerald-400'
                  }`}
                >
                  <KeyRound className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm sm:text-base font-bold font-['Outfit',sans-serif] flex items-center gap-2 flex-wrap">
                    <span>Aktif Görev Yetki Matrisi</span>
                    <span
                      className={`px-2 py-0.5 rounded-md text-xs font-mono tabular-nums border ${
                        isLight
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                          : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                      }`}
                    >
                      {uiContext.effectivePermissions.length} İzin
                    </span>
                  </h3>
                  <p className={`text-xs mt-0.5 ${mutedText}`}>
                    Merkezi yetki motoru (resolveEffectivePermissions) tarafından aktif kapsamınız
                    için doğrulanmış efektif izinleriniz.
                  </p>
                </div>
              </div>
              <span
                className={`px-2.5 py-1 rounded-lg text-[11px] font-mono font-bold border ${getTierBadgeClasses(
                  uiContext.hierarchyTier,
                  isLight
                )}`}
              >
                {uiContext.tierMeta.shortLabel}
              </span>
            </div>

            <div className="flex flex-wrap gap-2">
              {uiContext.effectivePermissions.map((perm) => (
                <span
                  key={perm}
                  className={`px-2.5 py-1.5 rounded-xl border text-[11px] font-semibold flex items-center gap-1.5 ${
                    isLight
                      ? 'bg-slate-50 border-slate-200 text-slate-800'
                      : 'bg-[#090D16] border-slate-800 text-slate-200'
                  }`}
                >
                  <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                  <span>{getPermissionLabelTR(perm)}</span>
                  <span className={`text-[9px] font-mono ${mutedText}`}>({perm})</span>
                </span>
              ))}
            </div>
          </div>

          {/* Digital Signature & Leave/Swap Approval History */}
          <div className={`rounded-2xl border p-4 sm:p-5 space-y-4 ${cardSurface}`}>
            <div className={`border-b pb-3 flex items-start gap-3 ${dividerBorder}`}>
              <div
                className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${
                  isLight
                    ? 'bg-sky-50 border-sky-200 text-sky-600'
                    : 'bg-sky-500/15 border-sky-500/35 text-sky-400'
                }`}
              >
                <FileSignature className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h3 className="text-sm sm:text-base font-bold font-['Outfit',sans-serif] flex items-center gap-2 flex-wrap">
                  <span>İzin ve Becayiş Dijital Onay & İşlem Geçmişi</span>
                  <span
                    className={`px-2 py-0.5 rounded-md text-xs font-mono tabular-nums border ${
                      isLight
                        ? 'bg-slate-100 border-slate-200 text-slate-700'
                        : 'bg-[#090D16] border-slate-800 text-slate-300'
                    }`}
                  >
                    {signedLeaveApprovalHistory.length}
                  </span>
                </h3>
                <p className={`text-xs mt-0.5 ${mutedText}`}>
                  Çok aşamalı onay sürecinde (Partner → GS → Büro → Müdür) atılan imzalar ve
                  doğrulama kodları.
                </p>
              </div>
            </div>

            {signedLeaveApprovalHistory.length === 0 ? (
              <div
                className={`rounded-xl border p-6 text-center text-xs ${subtleSurface} ${mutedText}`}
              >
                Bu kapsamda henüz imzalanmış izin veya becayiş onay kaydı bulunmuyor.
              </div>
            ) : (
              <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
                {signedLeaveApprovalHistory.slice(0, 40).map((item, idx) => (
                  <div
                    key={`${item.requestId}_${item.stageKey}_${idx}`}
                    className={`rounded-xl border px-3.5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs ${subtleSurface}`}
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold">{item.personName}</span>
                        <span
                          className={`px-2 py-0.5 rounded-md border text-[10px] font-bold ${
                            isLight
                              ? 'bg-sky-50 border-sky-200 text-sky-700'
                              : 'bg-sky-500/15 border-sky-500/30 text-sky-300'
                          }`}
                        >
                          {item.roleLabel}
                        </span>
                        <span className={`text-[11px] ${mutedText}`}>
                          İmzalayan:{' '}
                          <strong className={isLight ? 'text-slate-900' : 'text-slate-100'}>
                            {item.signedBy}
                          </strong>
                          {item.signedByEmail ? ` (${item.signedByEmail})` : ''}
                        </span>
                      </div>
                      <div className={`text-[11px] font-mono tabular-nums ${mutedText}`}>
                        Talep Tarihi: {item.startDate} • Durum: {item.status}
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {item.verificationCode && (
                        <span
                          className={`px-2.5 py-0.5 rounded-md border font-mono text-[10px] font-bold ${
                            isLight
                              ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                              : 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
                          }`}
                        >
                          Kod: {item.verificationCode}
                        </span>
                      )}
                      <span className={`text-[11px] font-mono tabular-nums ${mutedText}`}>
                        {item.signedAtIso.slice(0, 16).replace('T', ' ')}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
