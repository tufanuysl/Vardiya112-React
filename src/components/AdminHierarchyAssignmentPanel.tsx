import React, { useMemo, useState } from 'react';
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
    label: 'Kurum Yöneticisi',
    shortLabel: 'INSTITUTION_ADMIN',
    badgeClass: 'bg-indigo-500/20 text-indigo-200 border-indigo-400/50',
    description: 'Atandığı kurumdaki nöbet grupları, personel, vardiya ve grup yöneticileri üzerinde yetki.',
  },
  GROUP_ADMIN: {
    label: 'Grup Yöneticisi',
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
  } else if (hierarchyTier === 'PROVINCE_ADMIN' && permSet.has('admin.create')) {
    delegableTiers = ['INSTITUTION_ADMIN', 'GROUP_ADMIN'];
  } else if (hierarchyTier === 'INSTITUTION_ADMIN' && permSet.has('admin.create')) {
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
    const norm = normalizeAuthorizedAdminDoc(docItem, allUnits);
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
      if (
        (docItem.addedByEmail || '').trim().toLowerCase() === cleanCallerEmail ||
        (assign.assignedByEmail || '').trim().toLowerCase() === cleanCallerEmail
      ) {
        return true;
      }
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

export interface AdminHierarchyScopeBannerProps {
  uiContext: ResolvedAdminUiContext;
  allUnits: InstitutionUnitDoc[];
  onSwitchAssignment?: (assignmentId: string) => void;
  compact?: boolean;
}

export const AdminHierarchyScopeBanner: React.FC<AdminHierarchyScopeBannerProps> = ({
  uiContext,
  allUnits,
  onSwitchAssignment,
  compact = false,
}) => {
  const handleSelectAssignment = (assignmentId: string) => {
    setActiveAdminAssignmentId(assignmentId);
    if (onSwitchAssignment) {
      onSwitchAssignment(assignmentId);
    }
  };

  return (
    <div
      className={`rounded-xl border border-slate-800/90 bg-slate-900/80 ${
        compact ? 'p-3' : 'p-3.5 sm:p-4'
      } space-y-2.5`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-black uppercase tracking-wider border ${uiContext.tierMeta.badgeClass}`}
          >
            <span>🛡️</span>
            <span>{uiContext.tierMeta.label}</span>
          </span>
          <span className="px-2 py-0.5 rounded bg-slate-950/90 border border-slate-800 text-[10px] font-mono font-bold text-slate-400">
            {uiContext.tierMeta.shortLabel}
          </span>
          <span className="text-xs font-bold text-slate-200 truncate">
            {uiContext.activeScopeSummary}
          </span>
        </div>

        <div className="flex items-center gap-2 text-[11px] font-bold text-slate-400">
          <span className="px-2 py-0.5 rounded bg-slate-950/80 border border-slate-800 text-indigo-300">
            {uiContext.effectivePermissions.length} Aktif Yetki
          </span>
          {uiContext.canApproveFinalDirector && (
            <span className="px-2 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/30 text-emerald-300">
              🏛️ Müdür Son Onay Yetkili
            </span>
          )}
        </div>
      </div>

      {uiContext.needsReview && (
        <div className="rounded-lg border border-amber-500/40 bg-amber-950/30 px-3 py-2 text-xs text-amber-200 flex items-start gap-2">
          <span className="text-sm shrink-0">⚠️</span>
          <div>
            <p className="font-black">Eski Yönetici Kaydı İnceleme Gerektiriyor (needsReview)</p>
            <p className="text-[11px] text-amber-300/90 mt-0.5">
              {uiContext.reviewReason ||
                'Bu yönetici kaydında il veya kurum kodu belirsiz olduğu için güvenlik nedeniyle geniş yetki verilmedi. Lütfen Süper Yönetici üzerinden il ve kurum kapsamını güncelleyin.'}
            </p>
          </div>
        </div>
      )}

      {!uiContext.isSuperAdmin && uiContext.assignments.length > 1 && (
        <div className="pt-2 border-t border-slate-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="text-[11px] font-black text-cyan-300 flex items-center gap-1.5">
            <span>🔄</span>
            <span>
              Çoklu Görev Ataması ({uiContext.assignments.length}/{MAX_ADMIN_ASSIGNMENTS}) — Aktif
              Kapsam Seçin:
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
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-black transition-all border ${
                    isSelected
                      ? 'bg-cyan-600 text-white border-cyan-400 shadow-sm'
                      : 'bg-slate-950/80 text-slate-300 border-slate-800 hover:border-slate-700 hover:text-white'
                  }`}
                >
                  #{idx + 1} {scopeLabel}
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
    defaultTier === 'GROUP_ADMIN' ? 'GROUP_SUPERVISOR' : 'ADMIN'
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
      defaultTier === 'GROUP_ADMIN' ? 'GROUP_SUPERVISOR' : 'ADMIN'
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
    return filtered.length > 0 ? filtered : manageableUnits;
  }, [manageableUnits, selectedCity]);

  const resolvedSelectedUnit = useMemo(() => {
    if (selectedUnitId) {
      const byId = allUnits.find((u) => u.id === selectedUnitId);
      if (byId) return byId;
    }
    return unitsInSelectedCity[0] || activeUnit || null;
  }, [selectedUnitId, allUnits, unitsInSelectedCity, activeUnit]);

  const availableRolesForTier = useMemo((): AdminAuthorityRole[] => {
    if (selectedTier === 'PROVINCE_ADMIN') {
      return ['DIRECTOR', 'BUREAU_ADMIN', 'QUALITY_COORD', 'ADMIN'];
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
        'ADMIN',
        'TEST_ADMIN',
      ];
    }
    return ['UNIT_SUPERVISOR', 'BUREAU_ADMIN', 'QUALITY_COORD', 'ADMIN'];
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
            'admin.panel.access',
            'group.view',
            'group.edit',
            'personnel.view',
            'personnel.edit',
            'leave.view',
            'leave.approve_gs',
            'shift.view',
          ]
        : [];
    const combined = Array.from(new Set([...baseDefaults, ...extraForTier])).filter((p) =>
      delegableSet.has(p)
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

  const resetForm = () => {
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
    setEditingAssignmentId(assign.id);
    setTargetEmail(adminDoc.email);
    setTargetName(adminDoc.name);
    const tier: Exclude<AdminHierarchyTier, 'SUPER_ADMIN' | 'PERSONNEL'> =
      assign.tier === 'PROVINCE_ADMIN' ||
      assign.tier === 'INSTITUTION_ADMIN' ||
      assign.tier === 'GROUP_ADMIN'
        ? assign.tier
        : 'INSTITUTION_ADMIN';
    setSelectedTier(tier);
    setSelectedRole(assign.adminRole || (tier === 'GROUP_ADMIN' ? 'GROUP_SUPERVISOR' : 'ADMIN'));
    setSelectedCity(assign.city || activeUnit?.city || uiContext.activeCity || 'Kütahya');
    const matchedUnit = allUnits.find(
      (u) =>
        (assign.unitId && u.id === assign.unitId) ||
        (assign.unitCode &&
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

  const handleSaveAssignment = async (e: React.FormEvent) => {
    e.preventDefault();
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
      setErrorMsg('Kurum veya Grup yöneticisi ataması için geçerli bir kurum seçilmelidir.');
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
          permissions: selectedPermissions,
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
      setErrorMsg(err instanceof Error ? err.message : 'Yönetici ataması kaydedilemedi.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRemoveSingleAssignment = async (
    adminEmail: string,
    assignment: AdminScopedAssignment,
    totalAssignmentsCount: number
  ) => {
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

  const visibleSubordinateAdmins = useMemo(
    () =>
      filterVisibleSubordinateAdmins({
        allAdmins: authorizedAdmins,
        callerUiContext: uiContext,
        callerEmail: userEmail,
        allUnits,
      }),
    [authorizedAdmins, uiContext, userEmail, allUnits]
  );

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
        { key: 'PARTNER_GS', stamp: approvals.partnerGs },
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

  return (
    <div className="space-y-5">
      {/* Active Hierarchy Tier & Multi-Assignment Scope Banner */}
      <AdminHierarchyScopeBanner
        uiContext={uiContext}
        allUnits={allUnits}
        onSwitchAssignment={handleAssignmentSwitch}
      />

      {errorMsg && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-950/40 px-4 py-3 text-xs font-bold text-rose-200 flex items-center justify-between gap-3">
          <span>⚠️ {errorMsg}</span>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            className="text-rose-300 hover:text-white font-black"
          >
            ✕
          </button>
        </div>
      )}

      {successMsg && (
        <div className="rounded-xl border border-emerald-500/40 bg-emerald-950/40 px-4 py-3 text-xs font-bold text-emerald-200 flex items-center justify-between gap-3">
          <span>✅ {successMsg}</span>
          <button
            type="button"
            onClick={() => setSuccessMsg(null)}
            className="text-emerald-300 hover:text-white font-black"
          >
            ✕
          </button>
        </div>
      )}

      {/* SECTION 1: YÖNETİCİ ATAMALARI (Hiyerarşik Çoklu Atama & Yetki Devri) */}
      {showAssignmentsSection && (
        <div className="space-y-4">
          {!uiContext.canManageAdmins ? (
            <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-5 text-center">
              <p className="text-sm font-black text-slate-300">
                🔒 Yönetici Atama Yetkiniz Bulunmuyor
              </p>
              <p className="text-xs text-slate-400 mt-1">
                Alt yönetici tanımlama ve yetki devri işlemleri yalnızca yetkili Süper Yönetici, İl
                Yöneticisi veya Kurum Yöneticisi hesapları tarafından yapılabilir.
              </p>
            </div>
          ) : (
            <>
              <form
                onSubmit={handleSaveAssignment}
                className="rounded-xl border border-slate-800/90 bg-slate-900/75 p-4 sm:p-5 space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
                  <div>
                    <h3 className="text-sm font-black text-white flex items-center gap-2">
                      <span>👑</span>
                      <span>
                        {editingAssignmentId
                          ? `Yönetici Atamasını Düzenle (${editingAssignmentId})`
                          : 'Yeni Hiyerarşik Yönetici / Çoklu Görev Ataması'}
                      </span>
                    </h3>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      Yalnızca kendi kapsamınız içerisindeki birimlere ve kendinizde bulunan
                      yetkilerin alt kümesini devredebilirsiniz. (Maksimum {MAX_ADMIN_ASSIGNMENTS}{' '}
                      bağımsız atama)
                    </p>
                  </div>
                  {editingAssignmentId && (
                    <button
                      type="button"
                      onClick={resetForm}
                      className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-black"
                    >
                      Yeni Atama Moduna Dön
                    </button>
                  )}
                </div>

                {/* Row 1: Email & Name */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-black uppercase tracking-wider text-slate-400 mb-1">
                      Google E-Posta Adresi
                    </label>
                    <input
                      type="email"
                      required
                      value={targetEmail}
                      onChange={(e) => setTargetEmail(e.target.value)}
                      placeholder="ornek.personel@gmail.com"
                      className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-xs font-bold text-white focus:border-indigo-500 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-black uppercase tracking-wider text-slate-400 mb-1">
                      Ad Soyad / Unvan
                    </label>
                    <input
                      type="text"
                      required
                      value={targetName}
                      onChange={(e) => setTargetName(e.target.value)}
                      placeholder="Örn: Ahmet Yılmaz (112 AÇM Müdürü)"
                      className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-xs font-bold text-white focus:border-indigo-500 focus:outline-none"
                    />
                  </div>
                </div>

                {/* Row 2: Hierarchy Tier & Role */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-black uppercase tracking-wider text-slate-400 mb-1">
                      Hiyerarşi Seviyesi (Kapsam Katmanı)
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
                      {uiContext.delegableTiers.map((tierKey) => {
                        const meta = HIERARCHY_TIER_META[tierKey];
                        const active = selectedTier === tierKey;
                        return (
                          <button
                            key={tierKey}
                            type="button"
                            onClick={() => handleTierChange(tierKey)}
                            className={`px-2.5 py-2 rounded-lg text-left border transition-all ${
                              active
                                ? 'bg-indigo-600/25 border-indigo-400 text-white'
                                : 'bg-slate-950/80 border-slate-800 text-slate-400 hover:text-slate-200'
                            }`}
                          >
                            <div className="text-[11px] font-black">{meta.label}</div>
                            <div className="text-[9px] font-mono opacity-75">{meta.shortLabel}</div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-black uppercase tracking-wider text-slate-400 mb-1">
                      İdari Rol / Onay Makamı
                    </label>
                    <select
                      value={selectedRole}
                      onChange={(e) => handleRoleChange(e.target.value as AdminAuthorityRole)}
                      className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-xs font-bold text-white focus:border-indigo-500 focus:outline-none"
                    >
                      {availableRolesForTier.map((rKey) => {
                        const rMeta = getAdminRoleMeta(rKey);
                        return (
                          <option key={rKey} value={rKey}>
                            {rMeta.label}
                          </option>
                        );
                      })}
                    </select>
                    <p className="text-[10px] text-slate-400 mt-1">
                      {getAdminRoleMeta(selectedRole).description}
                    </p>
                  </div>
                </div>

                {/* Row 3: Scope Selectors (City, Institution, Shift Group) */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                  {/* City Selector */}
                  <div>
                    <label className="block text-[11px] font-black uppercase tracking-wider text-slate-400 mb-1">
                      İl Kapsamı (City)
                    </label>
                    {uiContext.hierarchyTier === 'SUPER_ADMIN' ? (
                      <>
                        <input
                          type="text"
                          list="tr-cities-list"
                          value={selectedCity}
                          onChange={(e) => setSelectedCity(e.target.value)}
                          placeholder="Örn: Kütahya"
                          className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-xs font-bold text-white focus:border-indigo-500 focus:outline-none"
                        />
                        <datalist id="tr-cities-list">
                          {TURKISH_CITIES_SUGGESTIONS.map((c) => (
                            <option key={c} value={c} />
                          ))}
                        </datalist>
                      </>
                    ) : (
                      <div className="px-3 py-2 rounded-lg bg-slate-950/90 border border-slate-800 text-xs font-black text-cyan-300">
                        📍 {uiContext.activeCity || selectedCity} (Kendi İlinizle Sınırlı)
                      </div>
                    )}
                  </div>

                  {/* Institution or Institution Type Selector */}
                  {selectedTier === 'PROVINCE_ADMIN' ? (
                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-black uppercase tracking-wider text-slate-400 mb-1">
                        İl Geneli Kurum Türü Kapsamı
                      </label>
                      <select
                        value={selectedInstitutionType}
                        onChange={(e) =>
                          setSelectedInstitutionType(e.target.value as 'ALL' | InstitutionType)
                        }
                        className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-xs font-bold text-white focus:border-indigo-500 focus:outline-none"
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
                    <div>
                      <label className="block text-[11px] font-black uppercase tracking-wider text-slate-400 mb-1">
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
                        className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-xs font-bold text-white focus:border-indigo-500 focus:outline-none"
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
                      <label className="block text-[11px] font-black uppercase tracking-wider text-slate-400 mb-1">
                        Atanacak Nöbet Grubu
                      </label>
                      <select
                        value={selectedGroupIdx}
                        onChange={(e) => setSelectedGroupIdx(Number(e.target.value))}
                        className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-xs font-bold text-emerald-300 focus:border-emerald-500 focus:outline-none"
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

                {/* Row 4: Delegable Granular Permissions Checklist */}
                <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3.5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h4 className="text-xs font-black text-slate-200">
                        Devredilebilir İzin Anahtarları ({selectedPermissions.length} /{' '}
                        {uiContext.delegablePermissions.length} seçili)
                      </h4>
                      <p className="text-[10px] text-slate-400">
                        Yalnızca sizin aktif görevinizde sahip olduğunuz izinler listelenir. Her
                        izin birbirinden bağımsızdır.
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => applyRolePresetPermissions(selectedRole, selectedTier)}
                        className="px-2.5 py-1 rounded-md bg-indigo-500/20 hover:bg-indigo-500/30 border border-indigo-500/40 text-[10px] font-black text-indigo-200"
                      >
                        Varsayılan Rol İzinleri
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setSelectedPermissions(
                            uiContext.delegablePermissions.filter(
                              (p) => p.endsWith('.view') || p === 'admin.panel.access'
                            )
                          )
                        }
                        className="px-2.5 py-1 rounded-md bg-slate-800 hover:bg-slate-700 text-[10px] font-black text-slate-300"
                      >
                        Salt Görüntüleme
                      </button>
                      <button
                        type="button"
                        onClick={() => setSelectedPermissions([...uiContext.delegablePermissions])}
                        className="px-2.5 py-1 rounded-md bg-slate-800 hover:bg-slate-700 text-[10px] font-black text-slate-300"
                      >
                        Tüm Devredilebilir İzinler
                      </button>
                    </div>
                  </div>

                  {/* Special / Portal / Approval Stage Permissions */}
                  <div className="space-y-1.5">
                    <div className="text-[10px] font-black uppercase tracking-wider text-amber-300">
                      Özel Panel ve İzin Onay Aşaması Yetkileri
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {(
                        [
                          'admin.panel.access',
                          'leave.approve_gs',
                          'leave.approve_bureau',
                          'leave.approve_director',
                        ] as AdminPermissionKey[]
                      )
                        .filter((k) => uiContext.delegablePermissions.includes(k))
                        .map((permKey) => {
                          const checked = selectedPermissions.includes(permKey);
                          return (
                            <button
                              key={permKey}
                              type="button"
                              onClick={() => togglePermission(permKey)}
                              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border transition-all flex items-center gap-1.5 ${
                                checked
                                  ? 'bg-amber-500/20 border-amber-400 text-amber-100'
                                  : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200'
                              }`}
                            >
                              <span>{checked ? '☑' : '☐'}</span>
                              <span>{getPermissionLabelTR(permKey)}</span>
                            </button>
                          );
                        })}
                    </div>
                  </div>

                  {/* Module Permissions Grid */}
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-2.5 pt-1">
                    {PERMISSION_MODULES.map((mod) => {
                      const modulePerms = uiContext.delegablePermissions.filter((p) =>
                        p.startsWith(`${mod}.`) &&
                        p !== 'admin.panel.access' &&
                        p !== 'leave.approve_gs' &&
                        p !== 'leave.approve_bureau' &&
                        p !== 'leave.approve_director'
                      );
                      if (modulePerms.length === 0) return null;

                      const modTitleMap: Record<string, string> = {
                        personnel: '👥 Personel',
                        shift: '📅 Vardiya',
                        leave: '📝 İzin & Becayiş',
                        group: '🔢 Nöbet Grubu',
                        institution: '🏛️ Kurum',
                        admin: '👑 Yönetici',
                        report: '📊 Rapor',
                        settings: '⚙️ Ayarlar',
                      };

                      return (
                        <div
                          key={mod}
                          className="rounded-lg border border-slate-800/90 bg-slate-900/60 p-2.5 space-y-1.5"
                        >
                          <div className="text-[11px] font-black text-slate-200 border-b border-slate-800 pb-1">
                            {modTitleMap[mod] || mod}
                          </div>
                          <div className="flex flex-col gap-1">
                            {modulePerms.map((permKey) => {
                              const checked = selectedPermissions.includes(permKey);
                              return (
                                <label
                                  key={permKey}
                                  onClick={() => togglePermission(permKey)}
                                  className={`cursor-pointer px-2 py-1 rounded text-[11px] font-semibold flex items-center gap-1.5 transition-colors ${
                                    checked
                                      ? 'bg-indigo-500/20 text-indigo-200'
                                      : 'text-slate-400 hover:text-slate-200'
                                  }`}
                                >
                                  <span>{checked ? '☑' : '☐'}</span>
                                  <span className="truncate">{getPermissionLabelTR(permKey)}</span>
                                </label>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Validation & Submit Row */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2">
                  <div className="text-xs">
                    {liveDelegationPreview.allowed ? (
                      <span className="text-emerald-300 font-bold">
                        ✓ Yetki motoru doğrulaması uygun: Bu atama kapsamınız içinde devredilebilir.
                      </span>
                    ) : (
                      <span className="text-amber-300 font-bold">
                        ⚠️ {liveDelegationPreview.reason}
                      </span>
                    )}
                  </div>
                  <button
                    type="submit"
                    disabled={isSubmitting || !liveDelegationPreview.allowed}
                    className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-xs font-black shadow-md transition-all"
                  >
                    {isSubmitting
                      ? 'Kaydediliyor...'
                      : editingAssignmentId
                      ? 'Atamayı Güncelle'
                      : 'Yönetici Atamasını Kaydet'}
                  </button>
                </div>
              </form>

              {/* Assigned Administrators & Multi-Assignments List */}
              <div className="rounded-xl border border-slate-800/90 bg-slate-900/75 p-4 sm:p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-black text-white">
                      Kapsamınızdaki Yetkili Yöneticiler ve Görev Atamaları (
                      {visibleSubordinateAdmins.length})
                    </h3>
                    <p className="text-[11px] text-slate-400">
                      Çoklu ataması bulunan yöneticilerin her görevi ayrı kart olarak gösterilir.
                      Tek bir görevi kaldırdığınızda yöneticinin diğer görevleri korunur.
                    </p>
                  </div>
                </div>

                {visibleSubordinateAdmins.length === 0 ? (
                  <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-4 text-center text-xs text-slate-400">
                    Kapsamınızda kayıtlı yönetici ataması bulunamadı.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {visibleSubordinateAdmins.map((rec) => {
                      const { adminDoc, normalized, visibleAssignments } = rec;
                      return (
                        <div
                          key={adminDoc.email}
                          className="rounded-xl border border-slate-800 bg-slate-950/80 p-3.5 space-y-2.5"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-xs font-black text-white">
                                  {adminDoc.name}
                                </span>
                                <span className="text-[11px] font-mono text-slate-400">
                                  {adminDoc.email}
                                </span>
                                <span className="px-2 py-0.5 rounded bg-slate-900 border border-slate-800 text-[10px] font-bold text-cyan-300">
                                  {visibleAssignments.length} / {MAX_ADMIN_ASSIGNMENTS} Atama
                                </span>
                                {normalized.needsReview && (
                                  <span className="px-2 py-0.5 rounded bg-amber-500/20 border border-amber-500/40 text-[10px] font-black text-amber-300">
                                    ⚠️ İnceleme Gerekli (needsReview)
                                  </span>
                                )}
                              </div>
                            </div>
                            <div className="text-[10px] text-slate-500">
                              İlk Ekleyen: {adminDoc.addedByEmail || ROOT_SUPER_ADMIN_EMAIL}
                            </div>
                          </div>

                          {/* Individual Scoped Assignments */}
                          <div className="grid grid-cols-1 gap-2">
                            {visibleAssignments.map((assign, aIdx) => {
                              const tierInfo = HIERARCHY_TIER_META[assign.tier];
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
                                  className="rounded-lg border border-slate-800/90 bg-slate-900/75 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                                >
                                  <div className="space-y-1 min-w-0">
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      <span className="text-[10px] font-mono font-black text-slate-400">
                                        #{aIdx + 1}
                                      </span>
                                      <span
                                        className={`px-2 py-0.5 rounded text-[10px] font-black border ${tierInfo.badgeClass}`}
                                      >
                                        {tierInfo.label}
                                      </span>
                                      <span
                                        className={`px-2 py-0.5 rounded text-[10px] font-bold border ${roleInfo.badgeClass}`}
                                      >
                                        {roleInfo.shortLabel}
                                      </span>
                                      <span className="px-2 py-0.5 rounded bg-slate-950 border border-slate-800 text-[10px] font-bold text-slate-200">
                                        📍 {assign.city || 'Belirsiz İl'}
                                      </span>
                                      {assign.tier !== 'PROVINCE_ADMIN' && (
                                        <span className="px-2 py-0.5 rounded bg-slate-950 border border-slate-800 text-[10px] font-bold text-indigo-300">
                                          🏛️ {unitObj?.name || assign.unitCode || 'Kurum'} (
                                          {assign.unitCode || unitObj?.unitCode})
                                        </span>
                                      )}
                                      {assign.tier === 'PROVINCE_ADMIN' && (
                                        <span className="px-2 py-0.5 rounded bg-slate-950 border border-slate-800 text-[10px] font-bold text-cyan-300">
                                          {assign.institutionType === 'ALL'
                                            ? 'Tüm Kurum Türleri'
                                            : `${instMeta.emoji} ${instMeta.shortLabel}`}
                                        </span>
                                      )}
                                      {assign.tier === 'GROUP_ADMIN' && assign.groupIdx >= 0 && (
                                        <span className="px-2 py-0.5 rounded bg-emerald-500/20 border border-emerald-500/40 text-[10px] font-black text-emerald-300">
                                          🔢{' '}
                                          {unitObj?.groupNames[assign.groupIdx] ||
                                            `${assign.groupIdx + 1}. Grup`}
                                        </span>
                                      )}
                                    </div>

                                    <div className="flex flex-wrap items-center gap-1 pt-0.5">
                                      <span className="text-[10px] font-bold text-slate-400 mr-1">
                                        Yetkiler ({assign.permissions.length}):
                                      </span>
                                      {assign.permissions.slice(0, 8).map((pKey) => (
                                        <span
                                          key={pKey}
                                          className="px-1.5 py-0.5 rounded bg-slate-950 border border-slate-800 text-[9px] font-mono text-slate-300"
                                        >
                                          {pKey}
                                        </span>
                                      ))}
                                      {assign.permissions.length > 8 && (
                                        <span className="px-1.5 py-0.5 rounded bg-slate-950 text-[9px] font-bold text-slate-400">
                                          +{assign.permissions.length - 8} diğer
                                        </span>
                                      )}
                                    </div>
                                  </div>

                                  <div className="flex items-center gap-2 shrink-0">
                                    <button
                                      type="button"
                                      onClick={() => loadAssignmentIntoForm(adminDoc, assign)}
                                      className="px-2.5 py-1.5 rounded-lg bg-indigo-500/20 hover:bg-indigo-500/30 border border-indigo-500/40 text-indigo-200 text-[11px] font-black"
                                    >
                                      Düzenle
                                    </button>
                                    <button
                                      type="button"
                                      disabled={isSubmitting}
                                      onClick={() =>
                                        handleRemoveSingleAssignment(
                                          adminDoc.email,
                                          assign,
                                          normalized.effectiveAssignments.length
                                        )
                                      }
                                      className="px-2.5 py-1.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 border border-rose-500/40 text-rose-200 text-[11px] font-black"
                                    >
                                      {normalized.effectiveAssignments.length > 1
                                        ? 'Bu Atamayı Kaldır'
                                        : 'Yöneticiyi Kaldır'}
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
        <div className="space-y-4">
          {/* Active Effective Permission Matrix */}
          <div className="rounded-xl border border-slate-800/90 bg-slate-900/75 p-4 sm:p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2.5">
              <div>
                <h3 className="text-sm font-black text-white">
                  🔐 Aktif Görev Yetki Matrisi ({uiContext.effectivePermissions.length} İzin)
                </h3>
                <p className="text-[11px] text-slate-400">
                  Merkezi yetki motoru (resolveEffectivePermissions) tarafından aktif kapsamınız
                  için doğrulanmış efektif izinleriniz.
                </p>
              </div>
              <span
                className={`px-2.5 py-1 rounded-md text-[11px] font-black border ${uiContext.tierMeta.badgeClass}`}
              >
                {uiContext.tierMeta.shortLabel}
              </span>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {uiContext.effectivePermissions.map((perm) => (
                <span
                  key={perm}
                  className="px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-800 text-[11px] font-bold text-slate-200 flex items-center gap-1.5"
                >
                  <span className="text-emerald-400">✓</span>
                  <span>{getPermissionLabelTR(perm)}</span>
                  <span className="text-[9px] font-mono text-slate-500">({perm})</span>
                </span>
              ))}
            </div>
          </div>

          {/* Digital Signature & Leave/Swap Approval History */}
          <div className="rounded-xl border border-slate-800/90 bg-slate-900/75 p-4 sm:p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2.5">
              <div>
                <h3 className="text-sm font-black text-white">
                  ✍️ İzin ve Becayiş Dijital Onay & İşlem Geçmişi ({signedLeaveApprovalHistory.length}
                  )
                </h3>
                <p className="text-[11px] text-slate-400">
                  Çok aşamalı onay sürecinde (Partner → GS → Büro → Müdür) atılan imzalar ve
                  doğrulama kodları.
                </p>
              </div>
            </div>

            {signedLeaveApprovalHistory.length === 0 ? (
              <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-4 text-center text-xs text-slate-400">
                Bu kapsamda henüz imzalanmış izin veya becayiş onay kaydı bulunmuyor.
              </div>
            ) : (
              <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                {signedLeaveApprovalHistory.slice(0, 40).map((item, idx) => (
                  <div
                    key={`${item.requestId}_${item.stageKey}_${idx}`}
                    className="rounded-lg border border-slate-800 bg-slate-950/80 px-3 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                  >
                    <div className="space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-black text-white">{item.personName}</span>
                        <span className="px-2 py-0.5 rounded bg-indigo-500/15 border border-indigo-500/30 text-[10px] font-bold text-indigo-300">
                          {item.roleLabel}
                        </span>
                        <span className="text-[11px] text-slate-400">
                          İmzalayan: <strong className="text-slate-200">{item.signedBy}</strong>
                          {item.signedByEmail ? ` (${item.signedByEmail})` : ''}
                        </span>
                      </div>
                      <div className="text-[10px] text-slate-500">
                        Talep Tarihi: {item.startDate} • Durum: {item.status}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {item.verificationCode && (
                        <span className="px-2 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/30 font-mono text-[10px] font-bold text-emerald-300">
                          Kod: {item.verificationCode}
                        </span>
                      )}
                      <span className="text-[10px] font-mono text-slate-400">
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
