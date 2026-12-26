import type {
  AdminHierarchyTier,
  AdminPermissionKey,
  AdminScopedAssignment,
  AuthorizedAdminDoc,
  InstitutionType,
  InstitutionUnitDoc,
} from '../../types';
import {
  ALL_VALID_PERMISSION_KEYS,
  HIERARCHY_TIER_RANK,
  ROOT_SUPER_ADMIN_EMAIL,
  isScopeWithinParentScope,
  normalizeAuthorizedAdminDoc,
  normalizeCityKeyTR,
  normalizeUnitCodeKey,
  resolveEffectivePermissions,
} from '../../utils/adminPermissions';
import { canAccessAdminPortal, getActiveAdminAssignmentId } from '../../services/institutionUnitService';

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
    description: 'Vardiya saatleri, 12/24 ve 10/14 çalışma sistemi, nöbet başlangıcı, duyurular ve görünüm.',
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
