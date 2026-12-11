import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  CalendarClock,
  Check,
  ChevronRight,
  Clock,
  FileSpreadsheet,
  History,
  Megaphone,
  Repeat,
  ShieldCheck,
  Users,
} from 'lucide-react';
import {
  AppSettings,
  AuthorizedAdminDoc,
  InstitutionUnitDoc,
  UnitAnnouncementDoc,
  UnitLeaveRequestDoc,
  UnitRosterNoteDoc,
} from '../types';
import { getInstitutionMeta } from '../services/institutionUnitService';
import { isTechnicalTeamMode, trDateFormatter } from '../shiftEngine';
import {
  AdminDashboardCategoryKey,
  AdminHierarchyScopeBanner,
  resolveAdminUiContext,
} from './AdminHierarchyAssignmentPanel';

export type OverviewTargetSection =
  | 'units'
  | 'staff'
  | 'admins'
  | 'shifts'
  | 'operations'
  | 'announcements'
  | 'security_data'
  | 'app_settings';

interface LiveDutySummary {
  groupName: string;
  shiftLabel: string;
  timeRange: string;
  isActive: boolean;
  onDutyMembers?: string;
}

interface AdminOverviewSectionProps {
  isLight: boolean;
  adminDisplayName: string;
  isSuperAdmin?: boolean;
  myAdminDoc?: AuthorizedAdminDoc | null;
  userEmail?: string | null;
  userUid?: string | null;
  activeAssignmentId?: string | null;
  onSwitchAssignment?: (assignmentId: string) => void;
  editingUnitDoc: InstitutionUnitDoc | null;
  unitName: string;
  unitCity: string;
  unitCode: string;
  allUnits?: InstitutionUnitDoc[];
  allUnitsCount: number;
  numGroups: number;
  emptyGroupsCount: number;
  totalPersonnelCount: number;
  hasUnsavedUnitChanges: boolean;
  draftSettings: AppSettings;
  refDate: string;
  refGroupName: string;
  refType: 'GUNDUZ' | 'AKSAM';
  liveDuty: LiveDutySummary;
  pendingLeaveRequests: UnitLeaveRequestDoc[];
  recentCloudNotes: UnitRosterNoteDoc[];
  recentAnnouncements: UnitAnnouncementDoc[];
  onSelectUnit?: (unitId: string) => void;
  onOpenRosterTable?: () => void;
  onNavigate: (section: OverviewTargetSection, subTab?: string) => void;
}

const getInitials = (name: string): string => {
  const parts = (name || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'PR';
  if (parts.length === 1) return parts[0].slice(0, 2).toLocaleUpperCase('tr-TR');
  return `${parts[0][0] || ''}${parts[parts.length - 1][0] || ''}`.toLocaleUpperCase('tr-TR');
};

export const AdminOverviewSection: React.FC<AdminOverviewSectionProps> = ({
  isLight,
  adminDisplayName,
  isSuperAdmin = false,
  myAdminDoc = null,
  userEmail = null,
  userUid = null,
  activeAssignmentId,
  onSwitchAssignment,
  editingUnitDoc,
  unitName,
  unitCity,
  allUnits = [],
  allUnitsCount,
  numGroups,
  emptyGroupsCount,
  totalPersonnelCount,
  hasUnsavedUnitChanges,
  draftSettings,
  refDate,
  refGroupName,
  refType,
  liveDuty,
  pendingLeaveRequests,
  recentCloudNotes,
  recentAnnouncements,
  onSelectUnit,
  onOpenRosterTable,
  onNavigate,
}) => {
  const [clockNow, setClockNow] = useState<Date>(() => new Date());

  useEffect(() => {
    const timer = window.setInterval(() => {
      setClockNow(new Date());
    }, 15000);
    return () => window.clearInterval(timer);
  }, []);

  const formattedClockTime = useMemo(() => {
    const hh = String(clockNow.getHours()).padStart(2, '0');
    const mm = String(clockNow.getMinutes()).padStart(2, '0');
    return `${hh}:${mm}`;
  }, [clockNow]);

  const uiContext = useMemo(
    () =>
      resolveAdminUiContext({
        isSuperAdmin,
        userEmail,
        userUid,
        myAdminDoc,
        activeUnit: editingUnitDoc,
        allUnits,
        activeAssignmentId,
      }),
    [
      isSuperAdmin,
      userEmail,
      userUid,
      myAdminDoc,
      editingUnitDoc,
      allUnits,
      activeAssignmentId,
    ]
  );

  const cardSurface = isLight
    ? 'bg-white border-slate-200 text-slate-900 shadow-xs'
    : 'bg-[#0F172A] border-slate-800 text-slate-100';
  const innerSurface = isLight
    ? 'bg-slate-50 border-slate-200/80'
    : 'bg-[#090D16]/75 border-slate-800/85';
  const dividerClass = isLight ? 'divide-slate-200/85' : 'divide-slate-800/85';
  const mutedText = isLight ? 'text-slate-500' : 'text-slate-400';

  const isTechMode = isTechnicalTeamMode(draftSettings);

  const shiftSystemSummary = isTechMode
    ? '5 Kişilik Teknik (4-3-1-5-2)'
    : draftSettings.groupCycleMode === 'SECURITY_NWH'
    ? 'Güvenlik Modu'
    : draftSettings.is24HourSystem
    ? '24 Saat Sistemi'
    : '10/14 Gündüz · Gece';

  const shiftHoursSummary = draftSettings.is24HourSystem
    ? `${draftSettings.shift24Start} · 24s`
    : `${draftSettings.dayStart}–${draftSettings.dayEnd} / ${draftSettings.nightStart}–${draftSettings.nightEnd}`;

  const primaryAlert = useMemo(() => {
    if (pendingLeaveRequests.length > 0 && uiContext.canManageLeaveAndSwaps) {
      return {
        title: `${pendingLeaveRequests.length} personel izin/becayiş talebi onay bekliyor`,
        actionLabel: 'Onay Ekranını Aç',
        onClick: () => onNavigate('operations', 'pending'),
      };
    }
    if (hasUnsavedUnitChanges && uiContext.canManageSettings) {
      return {
        title: 'Kaydedilmemiş vardiya değişiklikleri var',
        actionLabel: 'Ayarları Aç',
        onClick: () => onNavigate('shifts', 'rules'),
      };
    }
    if (emptyGroupsCount > 0 && uiContext.canManagePersonnelAndGroups) {
      return {
        title: `${emptyGroupsCount} grupta personel atanmamış`,
        actionLabel: 'Düzenle',
        onClick: () => onNavigate('staff', 'personnel'),
      };
    }
    return null;
  }, [
    pendingLeaveRequests.length,
    hasUnsavedUnitChanges,
    emptyGroupsCount,
    uiContext,
    onNavigate,
  ]);

  const groupRows = useMemo(() => {
    const normalizedLive = (liveDuty.groupName || '').trim().toLocaleLowerCase('tr-TR');
    return Array.from({ length: numGroups }, (_, idx) => {
      const name = (draftSettings.groupNames?.[idx] || '').trim() || `${idx + 1}. Grup`;
      const members = (draftSettings.groupMembers?.[idx] || '')
        .split(/[,;\n]+/)
        .map((s) => s.trim())
        .filter(Boolean);
      const isLiveGroup =
        liveDuty.isActive &&
        Boolean(normalizedLive) &&
        (normalizedLive === name.toLocaleLowerCase('tr-TR') ||
          normalizedLive.includes(name.toLocaleLowerCase('tr-TR')));
      return {
        idx,
        name,
        memberCount: members.length,
        leadName: members[0] || '',
        isLiveGroup,
        isEmpty: members.length === 0,
      };
    }).filter((row) => uiContext.lockedGroupIdx === null || uiContext.lockedGroupIdx === row.idx);
  }, [
    numGroups,
    draftSettings.groupNames,
    draftSettings.groupMembers,
    liveDuty.groupName,
    liveDuty.isActive,
    uiContext.lockedGroupIdx,
  ]);

  const categoryCards = useMemo(() => {
    const mapCategoryCard = (key: AdminDashboardCategoryKey) => {
      switch (key) {
        case 'institution_management':
          return {
            id: key,
            title: 'Kurum Yönetimi',
            meta: `${allUnitsCount} aktif kurum · ${unitCity || 'İl'} (${
              editingUnitDoc?.unitCode || 'KURUM'
            })`,
            badge: undefined,
            icon: <Building2 className="w-4 h-4 text-rose-500 shrink-0" />,
            onClick: () => onNavigate('units'),
          };
        case 'personnel_and_groups':
          return {
            id: key,
            title: 'Personel ve Nöbet Grupları',
            meta:
              uiContext.lockedGroupIdx !== null
                ? `Yalnızca ${
                    editingUnitDoc?.groupNames[uiContext.lockedGroupIdx] ||
                    `${uiContext.lockedGroupIdx + 1}. Grup`
                  } kapsamı`
                : `${totalPersonnelCount} personel · ${numGroups} nöbet grubu`,
            badge: undefined,
            icon: <Users className="w-4 h-4 text-rose-500 shrink-0" />,
            onClick: () => onNavigate('staff', 'personnel'),
          };
        case 'admin_assignments':
          return {
            id: key,
            title: 'Yönetici Atamaları',
            meta: `Hiyerarşik yetki devri · Çoklu görev (${uiContext.delegablePermissions.length} devredilebilir izin)`,
            badge: undefined,
            icon: <ShieldCheck className="w-4 h-4 text-sky-500 shrink-0" />,
            onClick: () => onNavigate('admins'),
          };
        case 'leave_and_swap_approvals':
          return {
            id: key,
            title: 'İzin ve Becayiş Onayları',
            meta:
              pendingLeaveRequests.length > 0
                ? `${pendingLeaveRequests.length} bekleyen onay talebi`
                : `${recentCloudNotes.length} resmi izin/becayiş kaydı`,
            badge:
              pendingLeaveRequests.length > 0 ? String(pendingLeaveRequests.length) : undefined,
            icon: <Repeat className="w-4 h-4 text-amber-500 shrink-0" />,
            onClick: () =>
              onNavigate('operations', pendingLeaveRequests.length > 0 ? 'pending' : 'create'),
          };
        case 'institution_settings': {
          const isSecOverviewUnit =
            editingUnitDoc?.institutionType === 'GUVENLIK' ||
            draftSettings.groupCycleMode === 'SECURITY_NWH' ||
            /güvenlik|guvenlik|koruma/i.test(`${unitName || ''} ${editingUnitDoc?.unitCode || ''}`);
          return {
            id: key,
            title: 'Kurum Ayarları',
            meta: isSecOverviewUnit
              ? `${shiftSystemSummary} · ${shiftHoursSummary} · ${recentAnnouncements.length} duyuru`
              : `${shiftSystemSummary} · ${shiftHoursSummary} · Ref: ${trDateFormatter(refDate)} (${
                  draftSettings.is24HourSystem ? '24s' : refType === 'GUNDUZ' ? 'S' : 'A'
                } · ${refGroupName}) · ${recentAnnouncements.length} duyuru`,
            badge: undefined,
            icon: <CalendarClock className="w-4 h-4 text-emerald-500 shrink-0" />,
            onClick: () => onNavigate('shifts', 'rules'),
          };
        }
        case 'permissions_and_history':
          return {
            id: key,
            title: 'Yetki ve İşlem Geçmişi',
            meta: `${uiContext.effectivePermissions.length} efektif izin · Dijital imza ve denetim geçmişi`,
            badge: undefined,
            icon: <History className="w-4 h-4 text-indigo-400 shrink-0" />,
            onClick: () => onNavigate('security_data', 'history'),
          };
      }
    };

    return uiContext.visibleCategories.map((cat) => mapCategoryCard(cat.key));
  }, [
    uiContext,
    allUnitsCount,
    unitCity,
    unitName,
    editingUnitDoc,
    totalPersonnelCount,
    numGroups,
    pendingLeaveRequests.length,
    recentCloudNotes.length,
    shiftSystemSummary,
    shiftHoursSummary,
    refDate,
    draftSettings.is24HourSystem,
    draftSettings.groupCycleMode,
    refType,
    refGroupName,
    recentAnnouncements.length,
    onNavigate,
  ]);

  const showDistinctDutyMembers = Boolean(
    liveDuty.onDutyMembers &&
      liveDuty.onDutyMembers.trim() &&
      liveDuty.onDutyMembers.trim().toLocaleLowerCase('tr-TR') !==
        liveDuty.groupName.trim().toLocaleLowerCase('tr-TR')
  );

  const visiblePendingPreview = pendingLeaveRequests.slice(0, 4);
  const visibleAnnouncementsPreview = recentAnnouncements.slice(0, 3);
  const visibleNotesPreview = recentCloudNotes.slice(0, 4);

  const showAnnouncementsCard = uiContext.canManageSettings;
  const showRecentOpsCard = uiContext.canManageLeaveAndSwaps || uiContext.canViewHistory;

  const [mobileOverviewTab, setMobileOverviewTab] = useState<'modules' | 'ops' | 'feed'>('modules');

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-2.5 sm:gap-4">
      {/* 1. PAGE HEADER & PRIMARY ACTION */}
      <div className="flex items-center justify-between gap-2 sm:gap-3">
        <div className="min-w-0 flex-1">
          <h1 className="font-display text-base sm:text-2xl font-bold tracking-tight leading-tight truncate">
            Yönetici Ana Ekranı
          </h1>
          <p className={`text-[11px] sm:text-sm mt-0.5 sm:mt-1 truncate ${mutedText}`}>
            <span className={isLight ? 'font-semibold text-slate-700' : 'font-semibold text-slate-200'}>
              {editingUnitDoc?.name || unitName || 'Kurum Seçilmedi'}
            </span>
            {unitCity ? ` · ${unitCity}` : ''}
            <span className="hidden sm:inline"> · {adminDisplayName}</span>
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span
            className={`inline-flex items-center gap-1 sm:gap-1.5 h-8 sm:h-10 px-2 sm:px-3 rounded-xl border font-mono text-[11px] sm:text-sm font-bold tabular-nums ${
              isLight
                ? 'bg-white border-slate-200 text-slate-700'
                : 'bg-[#0F172A] border-slate-800 text-slate-200'
            }`}
          >
            <Clock className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-rose-500 shrink-0" />
            <span>{formattedClockTime}</span>
          </span>
          {onOpenRosterTable && (
            <button
              type="button"
              onClick={onOpenRosterTable}
              className="hidden md:inline-flex min-h-[40px] px-4 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-[13px] font-semibold items-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <FileSpreadsheet className="w-4 h-4 shrink-0" />
              <span>Nöbet Çizelgesi</span>
            </button>
          )}
        </div>
      </div>

      {/* HIERARCHICAL TIER, ACTIVE SCOPE & MULTI-ASSIGNMENT SWITCHER BANNER */}
      <AdminHierarchyScopeBanner
        uiContext={uiContext}
        allUnits={allUnits}
        onSwitchAssignment={onSwitchAssignment}
        compact
        isLight={isLight}
      />

      {/* QUICK UNIT SWITCHER (Desktop/tablet pill strip; mobile uses compact top select) */}
      {allUnits.length > 1 && (
        <div
          className={`hidden md:flex px-3.5 py-2.5 rounded-2xl border flex-wrap items-center gap-1.5 ${cardSurface}`}
        >
          <span
            className={`inline-flex items-center gap-1.5 text-[11px] font-semibold pr-1.5 ${mutedText}`}
          >
            <Building2 className="w-3.5 h-3.5 text-rose-500 shrink-0" />
            <span>Kapsamdaki Birimler:</span>
          </span>
          {allUnits.map((unit) => {
            const isSelected = editingUnitDoc?.id === unit.id;
            const meta = getInstitutionMeta(unit.institutionType);
            return (
              <button
                key={unit.id}
                type="button"
                onClick={() => onSelectUnit?.(unit.id)}
                className={`min-h-[34px] px-2.5 py-1 rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                  isSelected
                    ? 'bg-rose-600 border-rose-500 text-white'
                    : isLight
                    ? 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-700'
                    : 'bg-[#090D16] hover:bg-slate-800 border-slate-800 text-slate-300'
                }`}
              >
                <span className="font-mono text-[10px] opacity-85">[{meta.shortLabel}]</span>
                <span className="leading-tight text-left">{unit.name}</span>
                {isSelected && <Check className="w-3 h-3 shrink-0" />}
              </button>
            );
          })}
        </div>
      )}

      {/* 2. 4-CARD KPI ROW (Mobile: compact 2x2 grid; Desktop: 4 columns) */}
      <section aria-label="Temel Göstergeler" className="grid grid-cols-2 xl:grid-cols-4 gap-2 sm:gap-3">
        {/* KPI 1: ŞU AN NÖBETÇİ */}
        <div
          className={`p-2.5 sm:p-4 rounded-xl sm:rounded-2xl border flex flex-col justify-between gap-1.5 sm:gap-2.5 min-w-0 ${cardSurface}`}
        >
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <span className={`text-[10px] font-bold uppercase tracking-wider leading-tight ${mutedText}`}>
              Şu An Nöbetçi
            </span>
            <span
              className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border text-[9.5px] sm:text-[10px] font-semibold shrink-0 ${
                liveDuty.isActive
                  ? isLight
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                    : 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300'
                  : isLight
                  ? 'bg-slate-100 border-slate-200 text-slate-600'
                  : 'bg-slate-800 border-slate-700 text-slate-400'
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  liveDuty.isActive ? 'bg-emerald-500' : 'bg-slate-400'
                }`}
              />
              <span>{liveDuty.isActive ? 'Canlı' : 'Beklemede'}</span>
            </span>
          </div>

          <div className="min-w-0">
            <div className="font-display text-sm sm:text-xl font-bold tracking-tight leading-snug break-words">
              {liveDuty.groupName}
            </div>
            <div className={`text-[11px] sm:text-xs font-mono tabular-nums mt-0.5 leading-snug break-words ${mutedText}`}>
              {liveDuty.shiftLabel} · {liveDuty.timeRange}
            </div>
            {showDistinctDutyMembers && (
              <div
                className={`text-[11px] font-medium mt-1.5 leading-snug break-words ${
                  isLight ? 'text-slate-700' : 'text-slate-200'
                }`}
              >
                {liveDuty.onDutyMembers}
              </div>
            )}
          </div>
        </div>

        {/* KPI 2: BEKLEYEN ONAY */}
        <button
          type="button"
          disabled={!uiContext.canManageLeaveAndSwaps}
          onClick={() => onNavigate('operations', 'pending')}
          className={`p-2.5 sm:p-4 rounded-xl sm:rounded-2xl border text-left flex flex-col justify-between gap-1.5 sm:gap-2 min-w-0 transition-colors ${cardSurface} ${
            uiContext.canManageLeaveAndSwaps
              ? isLight
                ? 'hover:border-amber-300 cursor-pointer'
                : 'hover:border-amber-500/45 cursor-pointer'
              : 'cursor-default opacity-80'
          }`}
        >
          <div className="flex items-center justify-between gap-1.5">
            <span className={`text-[9.5px] sm:text-[10px] font-bold uppercase tracking-wider truncate ${mutedText}`}>
              Bekleyen Onay
            </span>
            <Repeat className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-amber-500 shrink-0" />
          </div>
          <div className="min-w-0">
            <div
              className={`font-mono text-xl sm:text-3xl font-bold tabular-nums leading-none ${
                pendingLeaveRequests.length > 0
                  ? 'text-amber-500'
                  : isLight
                  ? 'text-slate-900'
                  : 'text-slate-100'
              }`}
            >
              {pendingLeaveRequests.length}
            </div>
            <div className={`text-[10.5px] sm:text-[11px] mt-1 sm:mt-1.5 truncate ${mutedText}`}>
              {pendingLeaveRequests.length > 0
                ? 'İzin ve becayiş talebi'
                : 'Onay bekleyen talep yok'}
            </div>
          </div>
        </button>

        {/* KPI 3: TOPLAM PERSONEL */}
        <button
          type="button"
          disabled={!uiContext.canManagePersonnelAndGroups}
          onClick={() => onNavigate('staff', 'personnel')}
          className={`p-2.5 sm:p-4 rounded-xl sm:rounded-2xl border text-left flex flex-col justify-between gap-1.5 sm:gap-2 min-w-0 transition-colors ${cardSurface} ${
            uiContext.canManagePersonnelAndGroups
              ? isLight
                ? 'hover:border-rose-300 cursor-pointer'
                : 'hover:border-rose-500/45 cursor-pointer'
              : 'cursor-default opacity-80'
          }`}
        >
          <div className="flex items-center justify-between gap-1.5">
            <span className={`text-[9.5px] sm:text-[10px] font-bold uppercase tracking-wider truncate ${mutedText}`}>
              Toplam Personel
            </span>
            <Users className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-rose-500 shrink-0" />
          </div>
          <div className="min-w-0">
            <div className="font-mono text-xl sm:text-3xl font-bold tabular-nums leading-none">
              {totalPersonnelCount}
            </div>
            <div className={`text-[10.5px] sm:text-[11px] font-mono tabular-nums mt-1 sm:mt-1.5 truncate ${mutedText}`}>
              {numGroups} nöbet grubu
            </div>
          </div>
        </button>

        {/* KPI 4: BOŞ GRUP */}
        <button
          type="button"
          disabled={!uiContext.canManagePersonnelAndGroups}
          onClick={() => onNavigate('staff', 'personnel')}
          className={`p-2.5 sm:p-4 rounded-xl sm:rounded-2xl border text-left flex flex-col justify-between gap-1.5 sm:gap-2 min-w-0 transition-colors ${
            emptyGroupsCount > 0
              ? isLight
                ? 'bg-amber-50/75 border-amber-300 text-amber-950 hover:border-amber-400'
                : 'bg-amber-950/20 border-amber-500/45 text-amber-100 hover:border-amber-400/70'
              : cardSurface
          } ${uiContext.canManagePersonnelAndGroups ? 'cursor-pointer' : 'cursor-default opacity-80'}`}
        >
          <div className="flex items-center justify-between gap-1.5">
            <span
              className={`text-[9.5px] sm:text-[10px] font-bold uppercase tracking-wider truncate ${
                emptyGroupsCount > 0
                  ? isLight
                    ? 'text-amber-800'
                    : 'text-amber-300'
                  : mutedText
              }`}
            >
              Boş Grup
            </span>
            <AlertTriangle
              className={`w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0 ${
                emptyGroupsCount > 0 ? 'text-amber-500' : 'text-emerald-500'
              }`}
            />
          </div>
          <div className="min-w-0">
            <div
              className={`font-mono text-xl sm:text-3xl font-bold tabular-nums leading-none ${
                emptyGroupsCount > 0 ? 'text-amber-500' : 'text-emerald-500'
              }`}
            >
              {emptyGroupsCount}
            </div>
            <div
              className={`text-[10.5px] sm:text-[11px] mt-1 sm:mt-1.5 truncate ${
                emptyGroupsCount > 0
                  ? isLight
                    ? 'text-amber-800/85'
                    : 'text-amber-200/80'
                  : mutedText
              }`}
            >
              {emptyGroupsCount > 0 ? 'Personel ataması gerekiyor' : 'Tüm gruplar dolu'}
            </div>
          </div>
        </button>
      </section>

      {/* 3. PRIORITY ALERT BAR */}
      {primaryAlert && (
        <div
          className={`px-3 py-2 sm:px-4 sm:py-3 rounded-xl sm:rounded-2xl border flex items-center justify-between gap-2 sm:gap-3 ${
            isLight
              ? 'bg-amber-50 border-amber-200 text-amber-950'
              : 'bg-amber-950/25 border-amber-500/35 text-amber-100'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0 flex-1 text-[11px] sm:text-[13px] font-semibold leading-snug">
            <AlertTriangle className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-amber-500 shrink-0" />
            <span className="line-clamp-2">{primaryAlert.title}</span>
          </div>
          <button
            type="button"
            onClick={primaryAlert.onClick}
            className="min-h-[34px] sm:min-h-[38px] px-2.5 sm:px-3.5 rounded-lg sm:rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-[11px] sm:text-xs font-semibold shrink-0 transition-colors cursor-pointer whitespace-nowrap"
          >
            {primaryAlert.actionLabel}
          </button>
        </div>
      )}

      {/* MOBILE-ONLY COMPACT OVERVIEW SEGMENTED SWITCHER (< 768px — Prevents long vertical scroll) */}
      <div
        role="tablist"
        aria-label="Ana Ekran Bölümleri"
        className={`md:hidden p-1 rounded-xl border grid grid-cols-3 gap-1 ${
          isLight ? 'bg-slate-100 border-slate-200' : 'bg-[#0F172A] border-slate-800'
        }`}
      >
        <button
          type="button"
          role="tab"
          aria-selected={mobileOverviewTab === 'modules'}
          onClick={() => setMobileOverviewTab('modules')}
          className={`min-h-[34px] px-1.5 rounded-lg text-[11px] font-bold transition-colors cursor-pointer text-center truncate ${
            mobileOverviewTab === 'modules'
              ? isLight
                ? 'bg-white text-rose-700 shadow-xs'
                : 'bg-rose-600 text-white shadow-xs'
              : mutedText
          }`}
        >
          Hızlı İşlemler
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mobileOverviewTab === 'ops'}
          onClick={() => setMobileOverviewTab('ops')}
          className={`min-h-[34px] px-1.5 rounded-lg text-[11px] font-bold transition-colors cursor-pointer text-center flex items-center justify-center gap-1 truncate ${
            mobileOverviewTab === 'ops'
              ? isLight
                ? 'bg-white text-rose-700 shadow-xs'
                : 'bg-rose-600 text-white shadow-xs'
              : mutedText
          }`}
        >
          <span className="truncate">Talepler &amp; Gruplar</span>
          {pendingLeaveRequests.length > 0 && (
            <span
              className={`px-1 rounded text-[9.5px] font-mono tabular-nums ${
                mobileOverviewTab === 'ops'
                  ? isLight
                    ? 'bg-rose-100 text-rose-700'
                    : 'bg-white/20 text-white'
                  : 'bg-rose-600 text-white'
              }`}
            >
              {pendingLeaveRequests.length}
            </span>
          )}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mobileOverviewTab === 'feed'}
          onClick={() => setMobileOverviewTab('feed')}
          className={`min-h-[34px] px-1.5 rounded-lg text-[11px] font-bold transition-colors cursor-pointer text-center truncate ${
            mobileOverviewTab === 'feed'
              ? isLight
                ? 'bg-white text-rose-700 shadow-xs'
                : 'bg-rose-600 text-white shadow-xs'
              : mutedText
          }`}
        >
          Duyuru &amp; Kayıt
        </button>
      </div>

      {/* 4. MID 2-COLUMN OPERATIONAL ROW (Bekleyen Talepler + Nöbet Grupları) */}
      <div
        className={`${
          mobileOverviewTab === 'ops' ? 'grid' : 'hidden md:grid'
        } grid-cols-1 lg:grid-cols-12 gap-3 sm:gap-4`}
      >
        {uiContext.canManageLeaveAndSwaps && (
          <section className={`lg:col-span-7 rounded-2xl border flex flex-col overflow-hidden ${cardSurface}`}>
            <div
              className={`px-3.5 sm:px-4 py-2.5 sm:py-3.5 border-b flex items-center justify-between gap-2 ${
                isLight ? 'border-slate-200/85' : 'border-slate-800/85'
              }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                <h2 className="font-display text-sm sm:text-base font-bold truncate">
                  Bekleyen Talepler
                </h2>
                {pendingLeaveRequests.length > 0 && (
                  <span className="px-2 py-0.5 rounded-md bg-rose-600 text-white text-[11px] font-mono font-bold tabular-nums">
                    {pendingLeaveRequests.length}
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => onNavigate('operations', 'pending')}
                className="text-xs font-semibold text-rose-500 hover:text-rose-400 inline-flex items-center gap-1 cursor-pointer shrink-0"
              >
                <span>Tümünü Gör</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {visiblePendingPreview.length === 0 ? (
              <div className="p-4 sm:p-6 text-center space-y-1 flex-1 flex flex-col items-center justify-center">
                <Clock className={`w-5 h-5 ${mutedText}`} />
                <div className="text-xs sm:text-sm font-semibold">Bekleyen talep bulunmuyor</div>
                <p className={`text-[11px] sm:text-xs ${mutedText}`}>
                  Personeller izin veya becayiş talebi gönderdiğinde burada özetlenir.
                </p>
              </div>
            ) : (
              <div className={`divide-y ${dividerClass}`}>
                {visiblePendingPreview.map((req) => (
                  <div
                    key={req.id}
                    className="px-3.5 sm:px-4 py-2.5 sm:py-3 flex items-center justify-between gap-2.5"
                  >
                    <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
                      <div
                        className={`w-8 h-8 sm:w-9 sm:h-9 rounded-full font-display font-bold text-xs flex items-center justify-center shrink-0 ${
                          isLight
                            ? 'bg-slate-100 text-slate-700'
                            : 'bg-slate-800 text-slate-200'
                        }`}
                      >
                        {getInitials(req.personName)}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-xs sm:text-sm font-semibold truncate">{req.personName}</span>
                          <span
                            className={`px-1.5 sm:px-2 py-0.5 rounded-md border text-[9.5px] sm:text-[10px] font-semibold ${
                              req.type === 'Nöbet Değişimi'
                                ? isLight
                                  ? 'bg-sky-50 border-sky-200 text-sky-700'
                                  : 'bg-sky-500/15 border-sky-500/35 text-sky-300'
                                : req.type === 'İcap Nöbeti'
                                ? isLight
                                  ? 'bg-amber-50 border-amber-200 text-amber-800'
                                  : 'bg-amber-500/15 border-amber-500/35 text-amber-300'
                                : isLight
                                ? 'bg-rose-50 border-rose-200 text-rose-700'
                                : 'bg-rose-500/15 border-rose-500/35 text-rose-300'
                            }`}
                          >
                            {req.type}
                          </span>
                        </div>
                        <div className={`text-[11px] sm:text-xs font-mono tabular-nums mt-0.5 truncate ${mutedText}`}>
                          {trDateFormatter(req.startDate)}
                          {req.endDate && req.endDate !== req.startDate
                            ? ` – ${trDateFormatter(req.endDate)}`
                            : ''}
                          {req.swapWithPerson ? ` · ${req.swapWithPerson}` : ''}
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => onNavigate('operations', 'pending')}
                      className={`min-h-[34px] sm:min-h-[36px] px-2.5 sm:px-3 rounded-xl border text-[11px] sm:text-xs font-semibold inline-flex items-center justify-center gap-1 transition-colors cursor-pointer shrink-0 ${
                        isLight
                          ? 'bg-white hover:bg-rose-50 border-slate-200 hover:border-rose-200 text-slate-700 hover:text-rose-700'
                          : 'bg-[#090D16] hover:bg-rose-500/15 border-slate-800 hover:border-rose-500/35 text-slate-200 hover:text-rose-200'
                      }`}
                    >
                      <span>İncele</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* Nöbet Grupları Özeti */}
        <section
          className={`${
            uiContext.canManageLeaveAndSwaps ? 'lg:col-span-5' : 'lg:col-span-12'
          } rounded-2xl border flex flex-col overflow-hidden ${cardSurface}`}
        >
          <div
            className={`px-3.5 sm:px-4 py-2.5 sm:py-3.5 border-b flex items-center justify-between gap-2 ${
              isLight ? 'border-slate-200/85' : 'border-slate-800/85'
            }`}
          >
            <div className="flex items-center gap-2 min-w-0">
              <h2 className="font-display text-sm sm:text-base font-bold truncate">
                Nöbet Grupları
              </h2>
              <span className={`text-xs font-mono tabular-nums ${mutedText}`}>
                {numGroups} Grup
              </span>
            </div>
            {uiContext.canManagePersonnelAndGroups && (
              <button
                type="button"
                onClick={() => onNavigate('staff', 'personnel')}
                className="text-xs font-semibold text-rose-500 hover:text-rose-400 inline-flex items-center gap-1 cursor-pointer shrink-0"
              >
                <span>Yönet</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className={`divide-y ${dividerClass}`}>
            {groupRows.map((row) => (
              <button
                key={`ov-grp-${row.idx}`}
                type="button"
                disabled={!uiContext.canManagePersonnelAndGroups}
                onClick={() => onNavigate('staff', 'personnel')}
                className={`w-full px-3.5 sm:px-4 py-2 sm:py-2.5 flex items-center justify-between gap-2.5 text-left transition-colors ${
                  uiContext.canManagePersonnelAndGroups
                    ? isLight
                      ? 'hover:bg-slate-50 cursor-pointer'
                      : 'hover:bg-slate-800/40 cursor-pointer'
                    : 'cursor-default'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className={`w-7 h-7 rounded-lg font-mono text-xs font-bold tabular-nums flex items-center justify-center shrink-0 ${
                      row.isLiveGroup
                        ? 'bg-emerald-600 text-white'
                        : row.isEmpty
                        ? isLight
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-amber-500/20 text-amber-300'
                        : isLight
                        ? 'bg-slate-100 text-slate-700'
                        : 'bg-slate-800 text-slate-300'
                    }`}
                  >
                    {row.idx + 1}
                  </span>
                  <div className="min-w-0">
                    <div className="text-xs sm:text-sm font-semibold truncate">{row.name}</div>
                    <div className={`text-[11px] font-mono tabular-nums truncate ${mutedText}`}>
                      {row.memberCount} personel
                      {row.leadName ? ` · ${row.leadName}` : ''}
                    </div>
                  </div>
                </div>

                <span
                  className={`px-2 py-0.5 rounded-md border text-[10px] font-semibold shrink-0 ${
                    row.isLiveGroup
                      ? isLight
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                        : 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300'
                      : row.isEmpty
                      ? isLight
                        ? 'bg-amber-50 border-amber-200 text-amber-800'
                        : 'bg-amber-500/15 border-amber-500/35 text-amber-300'
                      : isLight
                      ? 'bg-slate-100 border-slate-200 text-slate-600'
                      : 'bg-slate-800/80 border-slate-700 text-slate-400'
                  }`}
                >
                  {row.isLiveGroup ? 'Nöbetçi' : row.isEmpty ? 'Boş grup' : 'Dinlenme'}
                </span>
              </button>
            ))}
          </div>
        </section>
      </div>

      {/* 5. BOTTOM 3-COLUMN ROW (Son Duyurular + Son İşlemler + Rol Filtreli Hızlı İşlemler) */}
      <div
        className={`${
          mobileOverviewTab === 'modules' || mobileOverviewTab === 'feed'
            ? 'grid'
            : 'hidden md:grid'
        } grid-cols-1 lg:grid-cols-12 gap-3 sm:gap-4`}
      >
        {showAnnouncementsCard && (
          <section
            className={`${
              mobileOverviewTab === 'feed' ? 'flex' : 'hidden md:flex'
            } lg:col-span-4 rounded-2xl border flex-col overflow-hidden ${cardSurface}`}
          >
            <div
              className={`px-3.5 sm:px-4 py-2.5 sm:py-3 border-b flex items-center justify-between gap-2 ${
                isLight ? 'border-slate-200/85' : 'border-slate-800/85'
              }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                <Megaphone className="w-4 h-4 text-rose-500 shrink-0" />
                <h2 className="font-display text-sm font-bold truncate">Son Duyurular</h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('announcements')}
                className="text-xs font-semibold text-rose-500 hover:text-rose-400 cursor-pointer shrink-0"
              >
                Tümü
              </button>
            </div>

            {visibleAnnouncementsPreview.length === 0 ? (
              <div className={`p-4 sm:p-5 text-center text-xs ${mutedText}`}>
                Yayınlanmış duyuru bulunmuyor.
              </div>
            ) : (
              <div className={`divide-y ${dividerClass}`}>
                {visibleAnnouncementsPreview.map((ann) => (
                  <button
                    key={ann.id}
                    type="button"
                    onClick={() => onNavigate('announcements')}
                    className={`w-full px-3.5 sm:px-4 py-2 sm:py-2.5 text-left transition-colors cursor-pointer ${
                      isLight ? 'hover:bg-slate-50' : 'hover:bg-slate-800/40'
                    }`}
                  >
                    <div className="text-xs sm:text-[13px] font-semibold truncate">{ann.title}</div>
                    <p className={`text-[11px] line-clamp-2 mt-0.5 ${mutedText}`}>{ann.content}</p>
                  </button>
                ))}
              </div>
            )}
          </section>
        )}

        {showRecentOpsCard && (
          <section
            className={`${
              mobileOverviewTab === 'feed' ? 'flex' : 'hidden md:flex'
            } lg:col-span-4 rounded-2xl border flex-col overflow-hidden ${cardSurface}`}
          >
            <div
              className={`px-3.5 sm:px-4 py-2.5 sm:py-3 border-b flex items-center justify-between gap-2 ${
                isLight ? 'border-slate-200/85' : 'border-slate-800/85'
              }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                <History className="w-4 h-4 text-sky-500 shrink-0" />
                <h2 className="font-display text-sm font-bold truncate">Son İşlemler</h2>
              </div>
              <button
                type="button"
                onClick={() =>
                  onNavigate(
                    uiContext.canManageLeaveAndSwaps ? 'operations' : 'security_data',
                    'history'
                  )
                }
                className="text-xs font-semibold text-rose-500 hover:text-rose-400 cursor-pointer shrink-0"
              >
                Kayıtlar
              </button>
            </div>

            {visibleNotesPreview.length === 0 ? (
              <div className={`p-4 sm:p-5 text-center text-xs ${mutedText}`}>
                Henüz işlenmiş çizelge kaydı yok.
              </div>
            ) : (
              <div className={`divide-y ${dividerClass}`}>
                {visibleNotesPreview.map((note) => (
                  <div
                    key={note.id}
                    className="px-3.5 sm:px-4 py-2 sm:py-2.5 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="text-xs sm:text-[13px] font-semibold truncate">
                        {note.personName}
                      </div>
                      <div className={`text-[11px] truncate ${mutedText}`}>{note.type}</div>
                    </div>
                    <span className={`text-[11px] font-mono tabular-nums shrink-0 ${mutedText}`}>
                      {trDateFormatter(note.date)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* Hızlı İşlemler (6 Rol Filtreli Yönetim Modülü) */}
        <section
          className={`${
            mobileOverviewTab === 'modules' ? 'flex' : 'hidden md:flex'
          } ${
            showAnnouncementsCard && showRecentOpsCard
              ? 'lg:col-span-4'
              : showAnnouncementsCard || showRecentOpsCard
              ? 'lg:col-span-8'
              : 'lg:col-span-12'
          } rounded-2xl border p-3 sm:p-4 flex-col gap-2.5 sm:gap-3 ${cardSurface}`}
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-xs sm:text-sm font-bold">Hızlı İşlemler</h2>
            <span className={`text-[10.5px] sm:text-[11px] font-mono tabular-nums ${mutedText}`}>
              {categoryCards.length} modül
            </span>
          </div>

          <div
            className={`grid gap-2 ${
              showAnnouncementsCard && showRecentOpsCard
                ? 'grid-cols-2'
                : 'grid-cols-2 xl:grid-cols-3'
            }`}
          >
            {categoryCards.map((mod) => (
              <button
                key={mod.id}
                type="button"
                onClick={mod.onClick}
                className={`p-2.5 sm:p-3 rounded-xl border text-left flex flex-col justify-between gap-1.5 sm:gap-2 min-w-0 transition-colors cursor-pointer ${innerSurface} ${
                  isLight
                    ? 'hover:border-rose-300 hover:bg-rose-50/40'
                    : 'hover:border-rose-500/40 hover:bg-slate-800/70'
                }`}
              >
                <div className="w-full flex items-center justify-between gap-1.5">
                  <div
                    className={`w-7 h-7 rounded-lg border flex items-center justify-center shrink-0 ${
                      isLight
                        ? 'bg-white border-slate-200'
                        : 'bg-[#0F172A] border-slate-800'
                    }`}
                  >
                    {mod.icon}
                  </div>
                  <div className="flex items-center gap-1">
                    {mod.badge && (
                      <span className="px-1.5 py-0.5 rounded-md bg-rose-600 text-white text-[10px] font-mono font-bold tabular-nums">
                        {mod.badge}
                      </span>
                    )}
                    <ChevronRight className={`w-3.5 h-3.5 ${mutedText}`} />
                  </div>
                </div>

                <div className="w-full min-w-0">
                  <div className="text-[11.5px] sm:text-xs font-bold leading-snug truncate">{mod.title}</div>
                  <div className={`text-[10px] sm:text-[10.5px] leading-snug mt-0.5 line-clamp-1 sm:line-clamp-2 ${mutedText}`}>
                    {mod.meta}
                  </div>
                </div>
              </button>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
};
