import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  Eye,
  MapPin,
  Search,
  ShieldCheck,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import {
  AdminAuthorityRole,
  AdminHierarchyTier,
  AdminPermissionKey,
  AdminScopedAssignment,
  AuthorizedAdminDoc,
  InstitutionUnitDoc,
} from '../types';
import {
  getInstitutionMeta,
  resolveSlotPersonnelList,
  subscribeToAllAuthorizedAdmins,
} from '../services/institutionUnitService';
import {
  ROOT_SUPER_ADMIN_EMAIL,
  getConservativeLegacyPermissionsForRole,
  isRootSuperAdminEmail,
  normalizeAuthorizedAdminDoc,
  normalizeCityKeyTR,
  normalizeUnitCodeKey,
} from '../utils/adminPermissions';
import { getAdminRoleMeta } from '../utils/approvalWorkflow';
import { isPersonBasedInstitutionUnit, isSamePersonNameTR } from '../shiftEngine';

export interface PersonnelInspectionTarget {
  unit: InstitutionUnitDoc;
  groupIdx: number;
  personName: string;
}

export interface AdminPanelPreviewTarget {
  key: string;
  mode: 'registered_admin' | 'role_template';
  label: string;
  roleShortLabel: string;
  scopeSummary: string;
  email: string;
  adminDoc: AuthorizedAdminDoc;
  preferredUnitId?: string;
}

interface PersonnelPanelPickerModalProps {
  isOpen: boolean;
  isLight: boolean;
  accessibleUnits: InstitutionUnitDoc[];
  activeUnitId?: string;
  currentInspected?: { unitId: string; personName: string } | null;
  roleLabel: string;
  canInspectAdminPanels?: boolean;
  initialTab?: 'personnel' | 'admin';
  currentAdminPreviewKey?: string | null;
  onSelectPersonnel: (target: PersonnelInspectionTarget) => void;
  onSelectAdminPreview?: (target: AdminPanelPreviewTarget) => void;
  onClose: () => void;
}

interface RosterPersonRow {
  key: string;
  unit: InstitutionUnitDoc;
  groupIdx: number;
  groupLabel: string;
  personName: string;
  isGroupSupervisor: boolean;
  isUnitSupervisor: boolean;
  isExternalSupervisor?: boolean;
  searchIndex: string;
}

interface RoleTemplateSpec {
  id: string;
  title: string;
  subtitle: string;
  tier: Exclude<AdminHierarchyTier, 'SUPER_ADMIN' | 'PERSONNEL'>;
  adminRole: AdminAuthorityRole;
  shortLabel: string;
  accent: 'cyan' | 'rose' | 'indigo' | 'emerald' | 'amber' | 'sky';
}

const ADMIN_ROLE_TEMPLATES: readonly RoleTemplateSpec[] = [
  {
    id: 'PROVINCE_ADMIN',
    title: 'İl Yöneticisi',
    subtitle: 'Seçili ildeki tüm kurumlar, kadro ve alt yönetici atamaları',
    tier: 'PROVINCE_ADMIN',
    adminRole: 'DIRECTOR',
    shortLabel: 'İl Yöneticisi',
    accent: 'cyan',
  },
  {
    id: 'DIRECTOR',
    title: 'Kurum Müdürü',
    subtitle: 'Seçili kurumda nihai izin onayı, kadro ve yönetici atama yetkisi',
    tier: 'INSTITUTION_ADMIN',
    adminRole: 'DIRECTOR',
    shortLabel: 'Kurum Müdürü',
    accent: 'rose',
  },
  {
    id: 'BUREAU_ADMIN',
    title: 'İdari Büro',
    subtitle: 'Seçili kurumda 2. aşama izin/becayiş onayı ve personel yönetimi',
    tier: 'INSTITUTION_ADMIN',
    adminRole: 'BUREAU_ADMIN',
    shortLabel: 'İdari Büro',
    accent: 'indigo',
  },
  {
    id: 'QUALITY_COORD',
    title: 'Kalite Koordinasyon',
    subtitle: 'Seçili kurumda izleme, rapor dışa aktarma ve büro onay yetkisi',
    tier: 'INSTITUTION_ADMIN',
    adminRole: 'QUALITY_COORD',
    shortLabel: 'Kalite Koord.',
    accent: 'sky',
  },
  {
    id: 'UNIT_SUPERVISOR',
    title: 'Kurum Sorumlusu',
    subtitle: 'Seçili kurumda operasyon, vardiya düzenleme ve onay işlemleri',
    tier: 'INSTITUTION_ADMIN',
    adminRole: 'UNIT_SUPERVISOR',
    shortLabel: 'Kurum Sorumlusu',
    accent: 'amber',
  },
  {
    id: 'ADMIN',
    title: 'Yetkili Kurum İdari Büro Sorumlusu',
    subtitle: 'Standart kurum yöneticisi paneli ve vardiya yönetimi',
    tier: 'INSTITUTION_ADMIN',
    adminRole: 'ADMIN',
    shortLabel: 'Kurum İdari Büro Sorumlusu',
    accent: 'indigo',
  },
  {
    id: 'TEST_ADMIN',
    title: 'Test Admini',
    subtitle: 'Seçili kurumda test yönetimi ve personel paneli inceleme görünümü',
    tier: 'INSTITUTION_ADMIN',
    adminRole: 'TEST_ADMIN',
    shortLabel: 'Test Admini',
    accent: 'sky',
  },
] as const;

const normalizeTR = (value: string): string =>
  (value || '').trim().toLocaleLowerCase('tr-TR');

const getInitials = (fullName: string): string => {
  const parts = (fullName || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'P';
  if (parts.length === 1) return parts[0].slice(0, 2).toLocaleUpperCase('tr-TR');
  return `${parts[0][0] || ''}${parts[parts.length - 1][0] || ''}`.toLocaleUpperCase('tr-TR');
};

const getTierLabelTR = (tier: AdminHierarchyTier): string => {
  switch (tier) {
    case 'SUPER_ADMIN':
      return 'Ana Yönetici';
    case 'PROVINCE_ADMIN':
      return 'İl Yöneticisi';
    case 'INSTITUTION_ADMIN':
      return 'Kurum İdari Büro Sorumlusu';
    case 'GROUP_ADMIN':
      return 'Grup Sorumlusu';
    default:
      return 'Personel';
  }
};

export const PersonnelPanelPickerModal: React.FC<PersonnelPanelPickerModalProps> = ({
  isOpen,
  isLight,
  accessibleUnits,
  activeUnitId,
  currentInspected,
  roleLabel,
  canInspectAdminPanels = false,
  initialTab,
  currentAdminPreviewKey = null,
  onSelectPersonnel,
  onSelectAdminPreview,
  onClose,
}) => {
  const adminTabEnabled = Boolean(canInspectAdminPanels && onSelectAdminPreview);
  const [activeTab, setActiveTab] = useState<'admin' | 'personnel'>(() => {
    if (!adminTabEnabled) return 'personnel';
    if (initialTab) return initialTab;
    return currentAdminPreviewKey ? 'admin' : 'admin';
  });

  // Personnel tab states
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedUnitFilter, setSelectedUnitFilter] = useState<string>('ALL');

  // Admin preview tab states (Super Admin only)
  const [adminSearchQuery, setAdminSearchQuery] = useState<string>('');
  const [templateUnitId, setTemplateUnitId] = useState<string>(
    activeUnitId || accessibleUnits[0]?.id || ''
  );
  const [registeredAdmins, setRegisteredAdmins] = useState<AuthorizedAdminDoc[]>([]);
  const [loadingAdmins, setLoadingAdmins] = useState<boolean>(false);

  useEffect(() => {
    if (!isOpen) return;
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    setSearchQuery('');
    setAdminSearchQuery('');
    if (adminTabEnabled) {
      if (initialTab) {
        setActiveTab(initialTab);
      } else if (currentInspected && !currentAdminPreviewKey) {
        setActiveTab('personnel');
      } else {
        setActiveTab('admin');
      }
    } else {
      setActiveTab('personnel');
    }

    if (accessibleUnits.length === 1) {
      setSelectedUnitFilter(accessibleUnits[0].id);
    } else if (
      selectedUnitFilter !== 'ALL' &&
      !accessibleUnits.some((u) => u.id === selectedUnitFilter)
    ) {
      setSelectedUnitFilter('ALL');
    }

    const preferredUnit =
      (activeUnitId && accessibleUnits.find((u) => u.id === activeUnitId)) ||
      accessibleUnits[0] ||
      null;
    if (preferredUnit) {
      setTemplateUnitId(preferredUnit.id);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, accessibleUnits.length, adminTabEnabled, initialTab]);

  useEffect(() => {
    if (!isOpen || !adminTabEnabled) {
      setRegisteredAdmins([]);
      setLoadingAdmins(false);
      return;
    }
    setLoadingAdmins(true);
    const unsub = subscribeToAllAuthorizedAdmins((list) => {
      setRegisteredAdmins(
        list.filter((d) => !isRootSuperAdminEmail(d.email))
      );
      setLoadingAdmins(false);
    });
    return () => unsub();
  }, [isOpen, adminTabEnabled]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const selectedTemplateUnit = useMemo<InstitutionUnitDoc | null>(() => {
    return (
      accessibleUnits.find((u) => u.id === templateUnitId) ||
      accessibleUnits.find((u) => u.id === activeUnitId) ||
      accessibleUnits[0] ||
      null
    );
  }, [accessibleUnits, templateUnitId, activeUnitId]);

  const allPersonnelRows = useMemo<RosterPersonRow[]>(() => {
    const rows: RosterPersonRow[] = [];
    for (const unit of accessibleUnits) {
      const personBased = isPersonBasedInstitutionUnit(unit);
      const unitSupervisorName = personBased ? (unit.unitSupervisorName || '').trim() : '';
      const numGroups = Math.max(
        unit.numGroups || 0,
        (unit.groupNames || []).length,
        (unit.groupMembers || []).length
      );
      const seenInUnit = new Set<string>();
      const unitRows: RosterPersonRow[] = [];
      for (let g = 0; g < numGroups; g++) {
        const rawGroupName = (unit.groupNames?.[g] || '').trim();
        const members = resolveSlotPersonnelList(rawGroupName, unit.groupMembers?.[g]);
        members.forEach((person, mIdx) => {
          const cleanName = person.trim();
          if (!cleanName) return;
          const dedupeKey = normalizeTR(cleanName);
          if (seenInUnit.has(dedupeKey)) return;
          seenInUnit.add(dedupeKey);

          const groupLabel =
            rawGroupName && !isSamePersonNameTR(rawGroupName, cleanName)
              ? rawGroupName
              : `${g + 1}. Sıra`;

          const isUnitSup = Boolean(
            personBased &&
              unitSupervisorName &&
              isSamePersonNameTR(unitSupervisorName, cleanName)
          );

          unitRows.push({
            key: `${unit.id}__${g}__${dedupeKey}`,
            unit,
            groupIdx: g,
            groupLabel,
            personName: cleanName,
            isGroupSupervisor: !personBased && mIdx === 0,
            isUnitSupervisor: isUnitSup,
            searchIndex: normalizeTR(
              `${cleanName} ${unit.name} ${unit.city || ''} ${unit.unitCode || ''} ${groupLabel} ${
                isUnitSup ? 'birim sorumlusu' : ''
              }`
            ),
          });
        });
      }

      if (personBased && unitSupervisorName) {
        const supKey = normalizeTR(unitSupervisorName);
        if (!seenInUnit.has(supKey)) {
          unitRows.unshift({
            key: `${unit.id}__unit_sup__${supKey}`,
            unit,
            groupIdx: 0,
            groupLabel: 'Vardiya Dışı · Birim Sorumlusu',
            personName: unitSupervisorName,
            isGroupSupervisor: false,
            isUnitSupervisor: true,
            isExternalSupervisor: true,
            searchIndex: normalizeTR(
              `${unitSupervisorName} ${unit.name} ${unit.city || ''} ${unit.unitCode || ''} birim sorumlusu vardiya disi`
            ),
          });
        }
      }

      rows.push(...unitRows);
    }
    return rows;
  }, [accessibleUnits]);

  const filteredSections = useMemo(() => {
    const q = normalizeTR(searchQuery);
    const filtered = allPersonnelRows.filter((row) => {
      if (selectedUnitFilter !== 'ALL' && row.unit.id !== selectedUnitFilter) {
        return false;
      }
      if (!q) return true;
      return row.searchIndex.includes(q);
    });

    const map = new Map<string, { unit: InstitutionUnitDoc; rows: RosterPersonRow[] }>();
    for (const row of filtered) {
      const existing = map.get(row.unit.id);
      if (existing) {
        existing.rows.push(row);
      } else {
        map.set(row.unit.id, { unit: row.unit, rows: [row] });
      }
    }

    const sections = Array.from(map.values());
    if (activeUnitId && selectedUnitFilter === 'ALL') {
      sections.sort((a, b) => {
        if (a.unit.id === activeUnitId) return -1;
        if (b.unit.id === activeUnitId) return 1;
        return a.unit.name.localeCompare(b.unit.name, 'tr');
      });
    }
    return sections;
  }, [allPersonnelRows, searchQuery, selectedUnitFilter, activeUnitId]);

  const filteredCount = useMemo(
    () => filteredSections.reduce((acc, s) => acc + s.rows.length, 0),
    [filteredSections]
  );

  const normalizedRegisteredAdmins = useMemo(() => {
    const q = normalizeTR(adminSearchQuery);
    return registeredAdmins
      .map((doc) => {
        const normalized = normalizeAuthorizedAdminDoc(doc, accessibleUnits);
        const primaryAssignment = normalized.effectiveAssignments[0] || null;
        const effectiveRole: AdminAuthorityRole =
          primaryAssignment?.adminRole || doc.adminRole || 'ADMIN';
        const roleMeta = getAdminRoleMeta(effectiveRole);
        const tierLabel = getTierLabelTR(normalized.resolvedTier);

        const matchedUnit = accessibleUnits.find((u) => {
          if (primaryAssignment?.unitId && u.id === primaryAssignment.unitId) return true;
          const targetCode = normalizeUnitCodeKey(
            primaryAssignment?.unitCode || normalized.resolvedUnitCode || doc.unitCode
          );
          if (targetCode && normalizeUnitCodeKey(u.unitCode) === targetCode) return true;
          return false;
        });

        const matchedCityUnit =
          matchedUnit ||
          accessibleUnits.find((u) => {
            const targetCity = normalizeCityKeyTR(
              primaryAssignment?.city || normalized.resolvedCity || doc.city
            );
            return Boolean(targetCity && targetCity !== 'ALL' && normalizeCityKeyTR(u.city) === targetCity);
          }) ||
          null;

        let scopeSummary = '';
        if (normalized.resolvedTier === 'PROVINCE_ADMIN') {
          const cityName = primaryAssignment?.city || normalized.resolvedCity || doc.city || 'İl';
          scopeSummary = `${cityName} İli (Tüm Kurumlar)`;
        } else if (normalized.resolvedTier === 'GROUP_ADMIN') {
          const gIdx = primaryAssignment?.groupIdx ?? normalized.resolvedGroupIdx ?? doc.assignedGroupIdx ?? 0;
          const gLabel = matchedUnit?.groupNames?.[gIdx] || `${gIdx + 1}. Grup`;
          scopeSummary = `${matchedUnit?.name || doc.unitCode || 'Kurum'} · ${gLabel}`;
        } else if (matchedUnit) {
          scopeSummary = `${matchedUnit.name}${matchedUnit.city ? ` · ${matchedUnit.city}` : ''}`;
        } else if (doc.unitCode) {
          scopeSummary = doc.unitCode;
        } else if (doc.institutionType && doc.institutionType !== 'ALL') {
          scopeSummary = getInstitutionMeta(doc.institutionType).label;
        } else {
          scopeSummary = doc.city || 'Kapsam Belirtilmemiş';
        }

        const searchIndex = normalizeTR(
          `${doc.name || ''} ${doc.email || ''} ${roleMeta.label} ${tierLabel} ${scopeSummary} ${doc.unitCode || ''} ${doc.city || ''}`
        );

        return {
          doc,
          normalized,
          primaryAssignment,
          effectiveRole,
          roleMeta,
          tierLabel,
          matchedUnit: matchedUnit || matchedCityUnit,
          scopeSummary,
          searchIndex,
        };
      })
      .filter((item) => {
        // Grup Sorumluları yönetici paneli kullanmaz; kendi bireysel personel sayfalarından işlem yaparlar.
        const isGroupSupervisorOnly =
          item.normalized.resolvedTier === 'GROUP_ADMIN' ||
          (item.effectiveRole === 'GROUP_SUPERVISOR' &&
            item.normalized.resolvedTier !== 'PROVINCE_ADMIN' &&
            item.normalized.resolvedTier !== 'INSTITUTION_ADMIN');
        if (isGroupSupervisorOnly) return false;
        return !q ? true : item.searchIndex.includes(q);
      })
      .sort((a, b) => (a.doc.name || a.doc.email).localeCompare(b.doc.name || b.doc.email, 'tr'));
  }, [registeredAdmins, accessibleUnits, adminSearchQuery]);

  const handleSelectRoleTemplate = (spec: RoleTemplateSpec) => {
    if (!onSelectAdminPreview) return;
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }

    const unit = selectedTemplateUnit;
    const city = unit?.city || 'Manisa';
    const unitId = spec.tier === 'PROVINCE_ADMIN' ? '' : unit?.id || '';
    const unitCode = spec.tier === 'PROVINCE_ADMIN' ? '' : unit?.unitCode || '';
    const instType = spec.tier === 'PROVINCE_ADMIN' ? 'ALL' : unit?.institutionType || 'ALL';

    const basePerms = getConservativeLegacyPermissionsForRole(spec.adminRole);
    const previewPerms: AdminPermissionKey[] = Array.from(
      new Set<AdminPermissionKey>([
        'admin.panel.access',
        ...basePerms,
        ...(spec.tier === 'PROVINCE_ADMIN'
          ? (['institution.create', 'institution.delete', 'settings.view', 'settings.edit'] as AdminPermissionKey[])
          : []),
      ])
    );

    const assignmentId = `preview_${spec.id}_${unitId || normalizeCityKeyTR(city) || 'all'}`;
    const assignment: AdminScopedAssignment = {
      id: assignmentId,
      tier: spec.tier,
      adminRole: spec.adminRole,
      city,
      unitId,
      unitCode,
      institutionType: instType,
      groupIdx: -1,
      permissions: previewPerms,
      assignedByEmail: ROOT_SUPER_ADMIN_EMAIL,
    };

    const previewEmail = `onizleme.${spec.id.toLowerCase()}@vardiya112.local`;
    const previewDoc: AuthorizedAdminDoc = {
      email: previewEmail,
      name: `${spec.title} (Önizleme)`,
      institutionType: instType,
      unitCode,
      adminRole: spec.adminRole,
      assignedGroupIdx: -1,
      addedByEmail: ROOT_SUPER_ADMIN_EMAIL,
      hierarchyTier: spec.tier,
      city,
      permissions: previewPerms,
      assignments: [assignment],
      needsReview: false,
    };

    const scopeSummary =
      spec.tier === 'PROVINCE_ADMIN'
        ? `${city} İli (Tüm Kurumlar)`
        : unit
        ? `${unit.name}${unit.city ? ` · ${unit.city}` : ''}`
        : city;

    onSelectAdminPreview({
      key: `template:${spec.id}:${unitId || city}`,
      mode: 'role_template',
      label: spec.title,
      roleShortLabel: spec.shortLabel,
      scopeSummary,
      email: previewEmail,
      adminDoc: previewDoc,
      preferredUnitId: unit?.id,
    });
  };

  const handleSelectRegisteredAdmin = (item: (typeof normalizedRegisteredAdmins)[number]) => {
    if (!onSelectAdminPreview) return;
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }

    const baseDoc = item.doc;
    const baseAssignments =
      item.normalized.effectiveAssignments.length > 0
        ? item.normalized.effectiveAssignments.map((a) => ({
            ...a,
            permissions: Array.from(
              new Set<AdminPermissionKey>([
                'admin.panel.access',
                ...a.permissions,
              ])
            ),
          }))
        : [
            {
              id: `preview_reg_${baseDoc.email}`,
              tier:
                item.normalized.resolvedTier === 'SUPER_ADMIN' ||
                item.normalized.resolvedTier === 'PERSONNEL'
                  ? ('INSTITUTION_ADMIN' as const)
                  : item.normalized.resolvedTier,
              adminRole: item.effectiveRole,
              city: item.normalized.resolvedCity || baseDoc.city || item.matchedUnit?.city || '',
              unitId: item.normalized.resolvedUnitId || item.matchedUnit?.id || '',
              unitCode: item.normalized.resolvedUnitCode || baseDoc.unitCode || item.matchedUnit?.unitCode || '',
              institutionType: baseDoc.institutionType || item.matchedUnit?.institutionType || 'ALL',
              groupIdx:
                item.normalized.resolvedTier === 'GROUP_ADMIN'
                  ? Math.max(0, item.normalized.resolvedGroupIdx ?? baseDoc.assignedGroupIdx ?? 0)
                  : -1,
              permissions: Array.from(
                new Set<AdminPermissionKey>([
                  'admin.panel.access',
                  ...getConservativeLegacyPermissionsForRole(item.effectiveRole),
                ])
              ),
              assignedByEmail: baseDoc.addedByEmail || ROOT_SUPER_ADMIN_EMAIL,
            },
          ];

    const previewDoc: AuthorizedAdminDoc = {
      ...baseDoc,
      needsReview: false,
      hierarchyTier: baseAssignments[0].tier,
      permissions: baseAssignments[0].permissions,
      assignments: baseAssignments,
    };

    onSelectAdminPreview({
      key: `registered:${baseDoc.email.trim().toLowerCase()}`,
      mode: 'registered_admin',
      label: baseDoc.name || baseDoc.email,
      roleShortLabel:
        baseAssignments[0].tier === 'PROVINCE_ADMIN'
          ? 'İl Yöneticisi'
          : item.roleMeta.shortLabel,
      scopeSummary: item.scopeSummary,
      email: baseDoc.email.trim().toLowerCase(),
      adminDoc: previewDoc,
      preferredUnitId: item.matchedUnit?.id,
    });
  };

  if (!isOpen) return null;

  const surfaceCls = isLight
    ? 'bg-white border-slate-200 text-slate-900'
    : 'bg-[#0b1120] border-slate-800 text-slate-100';
  const subtleBorder = isLight ? 'border-slate-200/90' : 'border-slate-800/90';
  const mutedText = isLight ? 'text-slate-500' : 'text-slate-400';

  const getTemplateAccentCls = (accent: RoleTemplateSpec['accent'], isSelected: boolean) => {
    if (isSelected) {
      return isLight
        ? 'bg-amber-50 border-amber-400 ring-1 ring-amber-400/50'
        : 'bg-amber-500/15 border-amber-400/70 ring-1 ring-amber-400/35';
    }
    switch (accent) {
      case 'cyan':
        return isLight
          ? 'bg-white hover:bg-cyan-50/60 border-slate-200 hover:border-cyan-300'
          : 'bg-slate-900/55 hover:bg-cyan-950/35 border-slate-800 hover:border-cyan-500/40';
      case 'rose':
        return isLight
          ? 'bg-white hover:bg-rose-50/60 border-slate-200 hover:border-rose-300'
          : 'bg-slate-900/55 hover:bg-rose-950/35 border-slate-800 hover:border-rose-500/40';
      case 'emerald':
        return isLight
          ? 'bg-white hover:bg-emerald-50/60 border-slate-200 hover:border-emerald-300'
          : 'bg-slate-900/55 hover:bg-emerald-950/35 border-slate-800 hover:border-emerald-500/40';
      case 'amber':
        return isLight
          ? 'bg-white hover:bg-amber-50/60 border-slate-200 hover:border-amber-300'
          : 'bg-slate-900/55 hover:bg-amber-950/35 border-slate-800 hover:border-amber-500/40';
      case 'sky':
        return isLight
          ? 'bg-white hover:bg-sky-50/60 border-slate-200 hover:border-sky-300'
          : 'bg-slate-900/55 hover:bg-sky-950/35 border-slate-800 hover:border-sky-500/40';
      default:
        return isLight
          ? 'bg-white hover:bg-indigo-50/60 border-slate-200 hover:border-indigo-300'
          : 'bg-slate-900/55 hover:bg-indigo-950/35 border-slate-800 hover:border-indigo-500/40';
    }
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-[70] bg-black/75 backdrop-blur-xs flex items-center justify-center p-2.5 sm:p-4 animate-fade-in cursor-pointer"
      role="dialog"
      aria-modal="true"
      aria-label={adminTabEnabled ? 'Panel Önizleme' : 'Personel Bireysel Paneline Gir'}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-2xl h-[88vh] max-h-[760px] rounded-2xl sm:rounded-3xl border shadow-2xl flex flex-col overflow-hidden cursor-default ${surfaceCls}`}
      >
        {/* Header */}
        <div
          className={`px-4 sm:px-5 py-3.5 border-b flex items-center justify-between gap-3 shrink-0 ${subtleBorder}`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                activeTab === 'admin' && adminTabEnabled
                  ? isLight
                    ? 'bg-amber-100 text-amber-700'
                    : 'bg-amber-500/20 text-amber-300 border border-amber-500/35'
                  : isLight
                  ? 'bg-indigo-100 text-indigo-700'
                  : 'bg-indigo-500/20 text-indigo-300 border border-indigo-500/30'
              }`}
            >
              {activeTab === 'admin' && adminTabEnabled ? (
                <ShieldCheck className="w-5 h-5" aria-hidden="true" />
              ) : (
                <UserCheck className="w-5 h-5" aria-hidden="true" />
              )}
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-sm sm:text-base font-extrabold tracking-tight truncate">
                {adminTabEnabled ? 'Panel Önizleme' : 'Personel Bireysel Paneline Gir'}
              </h2>
              <p className={`text-[11px] sm:text-xs truncate ${mutedText}`}>
                {adminTabEnabled
                  ? `${roleLabel} · ${normalizedRegisteredAdmins.length} yetkili yönetici · ${allPersonnelRows.length} personel`
                  : `${roleLabel} yetkisi · ${accessibleUnits.length} kurum · ${allPersonnelRows.length} kayıtlı personel`}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className={`w-9 h-9 rounded-xl border flex items-center justify-center transition cursor-pointer shrink-0 ${
              isLight
                ? 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-600'
                : 'bg-slate-900 hover:bg-slate-800 border-slate-700 text-slate-300'
            }`}
            title="Kapat"
            aria-label="Kapat"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mode Tabs (Super Admin only: Admin Panels vs Personnel Panels) */}
        {adminTabEnabled && (
          <div
            className={`px-4 sm:px-5 py-2.5 border-b shrink-0 grid grid-cols-2 gap-2 ${subtleBorder} ${
              isLight ? 'bg-slate-50/90' : 'bg-slate-950/60'
            }`}
          >
            <button
              type="button"
              onClick={() => setActiveTab('admin')}
              className={`h-10 px-3 rounded-xl border text-xs font-bold inline-flex items-center justify-center gap-2 transition cursor-pointer ${
                activeTab === 'admin'
                  ? isLight
                    ? 'bg-amber-600 border-amber-600 text-white shadow-xs'
                    : 'bg-amber-500/20 border-amber-400/60 text-amber-200'
                  : isLight
                  ? 'bg-white hover:bg-slate-100 border-slate-200 text-slate-600'
                  : 'bg-slate-900/70 hover:bg-slate-800 border-slate-800 text-slate-400'
              }`}
            >
              <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Yönetici Panelleri</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('personnel')}
              className={`h-10 px-3 rounded-xl border text-xs font-bold inline-flex items-center justify-center gap-2 transition cursor-pointer ${
                activeTab === 'personnel'
                  ? isLight
                    ? 'bg-indigo-600 border-indigo-600 text-white shadow-xs'
                    : 'bg-indigo-500/20 border-indigo-400/60 text-indigo-200'
                  : isLight
                  ? 'bg-white hover:bg-slate-100 border-slate-200 text-slate-600'
                  : 'bg-slate-900/70 hover:bg-slate-800 border-slate-800 text-slate-400'
              }`}
            >
              <Users className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Personel Panelleri</span>
            </button>
          </div>
        )}

        {/* TAB 1: ADMIN PANELS (Super Admin Only) */}
        {adminTabEnabled && activeTab === 'admin' ? (
          <>
            <div className="flex-1 overflow-y-auto px-4 sm:px-5 py-4 space-y-5">
              {/* Section A: Role Templates */}
              <section className="space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h3 className="text-xs sm:text-sm font-extrabold tracking-tight">
                      Rol Şablonu ile Önizle
                    </h3>
                    <p className={`text-[11px] ${mutedText}`}>
                      Seçili kurum veya il kapsamında yönetici rollerinin panelini birebir görün. Grup sorumlularını Personel Panelleri sekmesinden bireysel sayfalarında inceleyebilirsiniz.
                    </p>
                  </div>
                </div>

                {/* Scope selector for templates */}
                <div
                  className={`p-3 rounded-2xl border ${subtleBorder} ${
                    isLight ? 'bg-slate-50/75' : 'bg-slate-900/40'
                  }`}
                >
                  <div className="space-y-1">
                    <label className={`block text-[10px] font-bold uppercase tracking-wider ${mutedText}`}>
                      Önizleme Kurumu / İli
                    </label>
                    <div className="relative">
                      <Building2
                        className={`w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none ${
                          isLight ? 'text-amber-600' : 'text-amber-400'
                        }`}
                        aria-hidden="true"
                      />
                      <select
                        aria-label="Önizleme Kurumu"
                        value={selectedTemplateUnit?.id || ''}
                        onChange={(e) => setTemplateUnitId(e.target.value)}
                        className={`w-full h-9 pl-8 pr-2.5 rounded-xl border text-xs font-semibold outline-none truncate cursor-pointer ${
                          isLight
                            ? 'bg-white border-slate-200 text-slate-800 focus:border-amber-500'
                            : 'bg-slate-950 border-slate-700 text-slate-100 focus:border-amber-400'
                        }`}
                      >
                        {accessibleUnits.map((u) => {
                          const meta = getInstitutionMeta(u.institutionType);
                          return (
                            <option key={u.id} value={u.id}>
                              [{meta.shortLabel}] {u.name} · {u.city}
                            </option>
                          );
                        })}
                      </select>
                    </div>
                  </div>
                </div>

                {/* Role Template Cards */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {ADMIN_ROLE_TEMPLATES.map((spec) => {
                    const unitScopeId =
                      spec.tier === 'PROVINCE_ADMIN'
                        ? selectedTemplateUnit?.city || 'Manisa'
                        : selectedTemplateUnit?.id || '';
                    const expectedKey = `template:${spec.id}:${unitScopeId}`;
                    const isActivePreview = currentAdminPreviewKey === expectedKey;

                    return (
                      <button
                        key={spec.id}
                        type="button"
                        onClick={() => handleSelectRoleTemplate(spec)}
                        className={`p-3 rounded-2xl border text-left transition cursor-pointer flex items-center justify-between gap-2.5 ${getTemplateAccentCls(
                          spec.accent,
                          isActivePreview
                        )}`}
                      >
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex items-center gap-1.5">
                            <span className="text-xs sm:text-[13px] font-extrabold truncate">
                              {spec.title}
                            </span>
                            {isActivePreview && (
                              <span
                                className={`text-[10px] font-bold px-1.5 py-0.5 rounded-md ${
                                  isLight
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : 'bg-emerald-500/20 text-emerald-300'
                                }`}
                              >
                                Açık
                              </span>
                            )}
                          </div>
                          <p className={`text-[11px] leading-snug line-clamp-2 ${mutedText}`}>
                            {spec.subtitle}
                          </p>
                        </div>
                        <span
                          className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                            isLight
                              ? 'bg-slate-100 text-slate-700'
                              : 'bg-slate-800 text-slate-200'
                          }`}
                        >
                          <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                        </span>
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* Section B: Registered Authorized Admins */}
              <section className="space-y-2.5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h3 className="text-xs sm:text-sm font-extrabold tracking-tight">
                      Kayıtlı Yetkili Yöneticiler ({normalizedRegisteredAdmins.length})
                    </h3>
                    <p className={`text-[11px] ${mutedText}`}>
                      Sistemde tanımlı gerçek yönetici hesaplarının yetki kapsamıyla panellerini önizleyin.
                    </p>
                  </div>
                </div>

                <div className="relative">
                  <Search
                    className={`w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none ${mutedText}`}
                    aria-hidden="true"
                  />
                  <input
                    type="text"
                    value={adminSearchQuery}
                    onChange={(e) => setAdminSearchQuery(e.target.value)}
                    placeholder="Yönetici adı, e-posta, rol, il veya kurum ara..."
                    className={`w-full h-10 pl-9 pr-9 rounded-xl border text-xs sm:text-sm font-medium outline-none transition ${
                      isLight
                        ? 'bg-white border-slate-200 text-slate-900 placeholder:text-slate-400 focus:border-amber-500'
                        : 'bg-slate-900 border-slate-700 text-slate-100 placeholder:text-slate-500 focus:border-amber-400'
                    }`}
                  />
                  {adminSearchQuery && (
                    <button
                      type="button"
                      onClick={() => setAdminSearchQuery('')}
                      className={`w-7 h-7 rounded-lg flex items-center justify-center absolute right-1.5 top-1/2 -translate-y-1/2 cursor-pointer ${
                        isLight
                          ? 'text-slate-400 hover:text-slate-700 hover:bg-slate-100'
                          : 'text-slate-500 hover:text-slate-200 hover:bg-slate-800'
                      }`}
                      aria-label="Aramayı temizle"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {loadingAdmins ? (
                  <div
                    className={`p-6 rounded-2xl border text-center text-xs ${subtleBorder} ${mutedText}`}
                  >
                    Kayıtlı yöneticiler yükleniyor...
                  </div>
                ) : normalizedRegisteredAdmins.length === 0 ? (
                  <div
                    className={`p-6 rounded-2xl border text-center space-y-1 ${subtleBorder} ${mutedText}`}
                  >
                    <div className="text-xs font-bold">
                      {adminSearchQuery
                        ? 'Aramaya uygun kayıtlı yönetici bulunamadı'
                        : 'Henüz başka kayıtlı yetkili yönetici bulunmuyor'}
                    </div>
                    <p className="text-[11px]">
                      Yukarıdaki rol şablonlarıyla tüm yönetici panellerini anında önizleyebilirsiniz.
                    </p>
                  </div>
                ) : (
                  <div
                    className={`rounded-2xl border divide-y overflow-hidden ${
                      isLight
                        ? 'border-slate-200/90 divide-slate-100 bg-white'
                        : 'border-slate-800/90 divide-slate-800/70 bg-slate-900/45'
                    }`}
                  >
                    {normalizedRegisteredAdmins.map((item) => {
                      const regKey = `registered:${item.doc.email.trim().toLowerCase()}`;
                      const isCurrent = currentAdminPreviewKey === regKey;
                      return (
                        <button
                          key={regKey}
                          type="button"
                          onClick={() => handleSelectRegisteredAdmin(item)}
                          className={`w-full px-3 sm:px-3.5 py-2.5 flex items-center justify-between gap-3 text-left transition cursor-pointer ${
                            isCurrent
                              ? isLight
                                ? 'bg-amber-50/90'
                                : 'bg-amber-500/15'
                              : isLight
                              ? 'hover:bg-slate-50 active:bg-slate-100'
                              : 'hover:bg-slate-800/60 active:bg-slate-800'
                          }`}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div
                              className={`w-9 h-9 rounded-xl font-bold text-xs flex items-center justify-center shrink-0 ${
                                isCurrent
                                  ? 'bg-amber-600 text-white'
                                  : isLight
                                  ? 'bg-amber-50 text-amber-800 border border-amber-200/80'
                                  : 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                              }`}
                            >
                              {getInitials(item.doc.name || item.doc.email)}
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 min-w-0">
                                <span className="text-xs sm:text-sm font-bold truncate">
                                  {item.doc.name || item.doc.email}
                                </span>
                                <span
                                  className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold shrink-0 ${
                                    isLight
                                      ? 'bg-slate-100 text-slate-700'
                                      : 'bg-slate-800 text-slate-300'
                                  }`}
                                >
                                  {item.normalized.resolvedTier === 'PROVINCE_ADMIN'
                                    ? 'İl Yöneticisi'
                                    : item.roleMeta.shortLabel}
                                </span>
                              </div>
                              <div className={`text-[11px] truncate ${mutedText}`}>
                                {item.doc.email}
                              </div>
                              <div className={`text-[10px] truncate flex items-center gap-1 ${mutedText}`}>
                                <MapPin className="w-3 h-3 shrink-0 opacity-75" aria-hidden="true" />
                                <span className="truncate">{item.scopeSummary}</span>
                              </div>
                            </div>
                          </div>

                          {isCurrent ? (
                            <span
                              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 shrink-0 ${
                                isLight
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                              }`}
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Açık</span>
                            </span>
                          ) : (
                            <span
                              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 shrink-0 ${
                                isLight
                                  ? 'bg-amber-600 text-white'
                                  : 'bg-amber-500/20 text-amber-200 border border-amber-400/35'
                              }`}
                            >
                              <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Önizle</span>
                              <ArrowRight className="w-3 h-3 hidden sm:inline" aria-hidden="true" />
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </section>
            </div>

            <div
              className={`px-4 sm:px-5 py-2.5 border-t flex items-center justify-between gap-2 text-[11px] shrink-0 ${subtleBorder} ${mutedText}`}
            >
              <span>Yalnızca Ana Yönetici kullanabilir</span>
              <span className="truncate">
                Üst şeritten tek dokunuşla Ana Yöneticiye dönebilirsiniz.
              </span>
            </div>
          </>
        ) : (
          /* TAB 2: PERSONNEL PANELS */
          <>
            {/* Search & Institution Filter Bar */}
            <div
              className={`px-4 sm:px-5 py-3 border-b shrink-0 grid grid-cols-1 sm:grid-cols-[1fr_230px] gap-2.5 ${subtleBorder} ${
                isLight ? 'bg-slate-50/75' : 'bg-slate-950/45'
              }`}
            >
              <div className="relative">
                <Search
                  className={`w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none ${mutedText}`}
                  aria-hidden="true"
                />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Personel adı, kurum, il veya grup ara..."
                  className={`w-full h-10 pl-9 pr-9 rounded-xl border text-xs sm:text-sm font-medium outline-none transition ${
                    isLight
                      ? 'bg-white border-slate-200 text-slate-900 placeholder:text-slate-400 focus:border-indigo-500'
                      : 'bg-slate-900 border-slate-700 text-slate-100 placeholder:text-slate-500 focus:border-indigo-400'
                  }`}
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className={`w-7 h-7 rounded-lg flex items-center justify-center absolute right-1.5 top-1/2 -translate-y-1/2 cursor-pointer ${
                      isLight
                        ? 'text-slate-400 hover:text-slate-700 hover:bg-slate-100'
                        : 'text-slate-500 hover:text-slate-200 hover:bg-slate-800'
                    }`}
                    aria-label="Aramayı temizle"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <div className="relative">
                <Building2
                  className={`w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none ${
                    isLight ? 'text-indigo-600' : 'text-indigo-400'
                  }`}
                  aria-hidden="true"
                />
                <select
                  aria-label="Kurum Filtresi"
                  value={selectedUnitFilter}
                  onChange={(e) => setSelectedUnitFilter(e.target.value)}
                  className={`w-full h-10 pl-8 pr-3 rounded-xl border text-xs font-semibold outline-none truncate cursor-pointer transition ${
                    isLight
                      ? 'bg-white border-slate-200 text-slate-800 focus:border-indigo-500'
                      : 'bg-slate-900 border-slate-700 text-slate-100 focus:border-indigo-400'
                  }`}
                >
                  {accessibleUnits.length > 1 && (
                    <option value="ALL">Tüm Kurumlar ({accessibleUnits.length})</option>
                  )}
                  {accessibleUnits.map((u) => {
                    const meta = getInstitutionMeta(u.institutionType);
                    return (
                      <option key={u.id} value={u.id}>
                        [{meta.shortLabel}] {u.name} · {u.city}
                      </option>
                    );
                  })}
                </select>
              </div>
            </div>

            {/* Personnel List */}
            <div className="flex-1 overflow-y-auto px-4 sm:px-5 py-3 space-y-4">
              {filteredSections.length === 0 ? (
                <div className="py-14 text-center space-y-2">
                  <div
                    className={`w-12 h-12 rounded-2xl mx-auto flex items-center justify-center ${
                      isLight ? 'bg-slate-100 text-slate-400' : 'bg-slate-900 text-slate-500'
                    }`}
                  >
                    <Users className="w-6 h-6" />
                  </div>
                  <div className="text-sm font-bold">Eşleşen kayıtlı personel bulunamadı</div>
                  <p className={`text-xs max-w-xs mx-auto ${mutedText}`}>
                    Arama metnini veya seçili kurum filtresini değiştirerek tekrar deneyin.
                  </p>
                </div>
              ) : (
                filteredSections.map(({ unit, rows }) => {
                  const meta = getInstitutionMeta(unit.institutionType);
                  return (
                    <section key={unit.id} className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2 px-1">
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase tracking-wide shrink-0 ${
                              isLight
                                ? 'bg-indigo-50 text-indigo-700 border border-indigo-200'
                                : 'bg-indigo-500/15 text-indigo-300 border border-indigo-500/30'
                            }`}
                          >
                            {meta.shortLabel}
                          </span>
                          <h3 className="text-xs font-extrabold truncate">
                            {unit.name}
                            {unit.city ? (
                              <span className={`font-medium ${mutedText}`}> · {unit.city}</span>
                            ) : null}
                          </h3>
                        </div>
                        <span
                          className={`text-[11px] font-mono tabular-nums shrink-0 ${mutedText}`}
                        >
                          {rows.length} kişi
                        </span>
                      </div>

                      <div
                        className={`rounded-2xl border divide-y overflow-hidden ${
                          isLight
                            ? 'border-slate-200/90 divide-slate-100 bg-white'
                            : 'border-slate-800/90 divide-slate-800/70 bg-slate-900/45'
                        }`}
                      >
                        {rows.map((row) => {
                          const isCurrent = Boolean(
                            currentInspected &&
                              currentInspected.unitId === row.unit.id &&
                              isSamePersonNameTR(currentInspected.personName, row.personName)
                          );
                          return (
                            <button
                              key={row.key}
                              type="button"
                              onClick={() => {
                                if (document.activeElement instanceof HTMLElement) {
                                  document.activeElement.blur();
                                }
                                onSelectPersonnel({
                                  unit: row.unit,
                                  groupIdx: row.groupIdx,
                                  personName: row.personName,
                                });
                              }}
                              className={`w-full px-3 sm:px-3.5 py-2.5 flex items-center justify-between gap-3 text-left transition cursor-pointer ${
                                isCurrent
                                  ? isLight
                                    ? 'bg-indigo-50/90'
                                    : 'bg-indigo-500/15'
                                  : isLight
                                  ? 'hover:bg-slate-50 active:bg-slate-100'
                                  : 'hover:bg-slate-800/60 active:bg-slate-800'
                              }`}
                            >
                              <div className="flex items-center gap-3 min-w-0">
                                <div
                                  className={`w-9 h-9 rounded-xl font-bold text-xs flex items-center justify-center shrink-0 ${
                                    isCurrent
                                      ? 'bg-indigo-600 text-white'
                                      : isLight
                                      ? 'bg-slate-100 text-slate-700'
                                      : 'bg-slate-800 text-slate-200'
                                  }`}
                                >
                                  {getInitials(row.personName)}
                                </div>
                                <div className="min-w-0">
                                  <div className="flex items-center gap-1.5 min-w-0">
                                    <span className="text-xs sm:text-sm font-bold truncate">
                                      {row.personName}
                                    </span>
                                    {row.isUnitSupervisor && (
                                      <span
                                        className={`px-1.5 py-0.5 rounded text-[9.5px] font-extrabold shrink-0 ${
                                          isLight
                                            ? 'bg-amber-50 text-amber-800 border border-amber-200/90'
                                            : 'bg-amber-500/15 text-amber-300 border border-amber-500/35'
                                        }`}
                                      >
                                        Birim Sorumlusu
                                      </span>
                                    )}
                                    {row.isGroupSupervisor && (
                                      <span
                                        className={`px-1.5 py-0.5 rounded text-[9.5px] font-extrabold shrink-0 ${
                                          isLight
                                            ? 'bg-rose-50 text-rose-700 border border-rose-200/80'
                                            : 'bg-rose-500/15 text-rose-300 border border-rose-500/30'
                                        }`}
                                      >
                                        GS
                                      </span>
                                    )}
                                  </div>
                                  <div className={`text-[11px] truncate ${mutedText}`}>
                                    {row.groupLabel}
                                  </div>
                                </div>
                              </div>

                              {isCurrent ? (
                                <span
                                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 shrink-0 ${
                                    isLight
                                      ? 'bg-emerald-100 text-emerald-800'
                                      : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                                  }`}
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                                  <span>Açık</span>
                                </span>
                              ) : (
                                <span
                                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 shrink-0 transition ${
                                    isLight
                                      ? 'bg-indigo-600 text-white'
                                      : 'bg-indigo-500/20 text-indigo-200 border border-indigo-400/35'
                                  }`}
                                >
                                  <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                                  <span>Panele Gir</span>
                                  <ArrowRight className="w-3 h-3 hidden sm:inline" aria-hidden="true" />
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </section>
                  );
                })
              )}
            </div>

            {/* Footer info */}
            <div
              className={`px-4 sm:px-5 py-2.5 border-t flex items-center justify-between gap-2 text-[11px] shrink-0 ${subtleBorder} ${mutedText}`}
            >
              <span>
                Gösterilen:{' '}
                <strong className={isLight ? 'text-slate-800' : 'text-slate-200'}>
                  {filteredCount}
                </strong>{' '}
                personel
              </span>
              <span className="truncate">
                Üst şeritten tek dokunuşla yönetici paneline dönebilirsiniz.
              </span>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
