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
    ? 'bg-white border-slate-200/90'
    : 'bg-[#0e1525]/95 border-slate-800/90';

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
            icon: <Building2 className="w-4 h-4 text-orange-500 shrink-0" />,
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
            icon: <Users className="w-4 h-4 text-orange-500 shrink-0" />,
            onClick: () => onNavigate('staff', 'personnel'),
          };
        case 'admin_assignments':
          return {
            id: key,
            title: 'Yönetici Atamaları',
            meta: `Hiyerarşik yetki devri · Çoklu görev (${uiContext.delegablePermissions.length} devredilebilir izin)`,
            badge: undefined,
            icon: <ShieldCheck className="w-4 h-4 text-indigo-400 shrink-0" />,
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
            icon: <Repeat className="w-4 h-4 text-orange-500 shrink-0" />,
            onClick: () =>
              onNavigate('operations', pendingLeaveRequests.length > 0 ? 'pending' : 'create'),
          };
        case 'institution_settings':
          return {
            id: key,
            title: 'Kurum Ayarları',
            meta: `${shiftSystemSummary} · ${shiftHoursSummary} · Ref: ${trDateFormatter(refDate)} (${
              draftSettings.is24HourSystem ? '24s' : refType === 'GUNDUZ' ? 'S' : 'A'
            } · ${refGroupName}) · ${recentAnnouncements.length} duyuru`,
            badge: undefined,
            icon: <CalendarClock className="w-4 h-4 text-amber-500 shrink-0" />,
            onClick: () => onNavigate('shifts', 'rules'),
          };
        case 'permissions_and_history':
          return {
            id: key,
            title: 'Yetki ve İşlem Geçmişi',
            meta: `${uiContext.effectivePermissions.length} efektif izin · Dijital imza ve denetim geçmişi`,
            badge: undefined,
            icon: <History className="w-4 h-4 text-cyan-400 shrink-0" />,
            onClick: () => onNavigate('security_data', 'history'),
          };
      }
    };

    return uiContext.visibleCategories.map((cat) => mapCategoryCard(cat.key));
  }, [
    uiContext,
    allUnitsCount,
    unitCity,
    editingUnitDoc,
    totalPersonnelCount,
    numGroups,
    pendingLeaveRequests.length,
    recentCloudNotes.length,
    shiftSystemSummary,
    shiftHoursSummary,
    refDate,
    draftSettings.is24HourSystem,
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

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-2.5 sm:gap-3">
      {/* HIERARCHICAL TIER, ACTIVE SCOPE & MULTI-ASSIGNMENT SWITCHER BANNER */}
      <AdminHierarchyScopeBanner
        uiContext={uiContext}
        allUnits={allUnits}
        onSwitchAssignment={onSwitchAssignment}
        compact
      />

      {/* 1. UNIFIED LIVE DUTY & ACTIVE UNIT COMMAND CARD (No duplicate actions) */}
      <section
        className={`rounded-2xl border p-3.5 sm:p-4 flex flex-col gap-3 shrink-0 ${cardSurface}`}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-center sm:text-left">
          <div className="min-w-0 flex-1">
            <div className={`text-[11px] font-semibold leading-snug ${mutedText}`}>
              Yönetici Ana Ekranı · {adminDisplayName}
            </div>
            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-x-1.5 gap-y-0.5 mt-0.5">
              <h2 className="text-sm sm:text-base font-extrabold tracking-tight leading-snug">
                {editingUnitDoc?.name || unitName || 'Kurum Seçilmedi'}
              </h2>
              <span className={`text-[11px] font-mono ${mutedText}`}>· {unitCity}</span>
            </div>
          </div>

          <div className="flex items-center justify-center sm:justify-end gap-2 shrink-0">
            <span className="font-mono text-xs sm:text-sm font-black tabular-nums text-orange-500">
              {formattedClockTime}
            </span>
            {onOpenRosterTable && (
              <button
                type="button"
                onClick={onOpenRosterTable}
                className="h-9 px-3.5 rounded-xl bg-gradient-to-r from-orange-600 to-amber-500 hover:from-orange-500 hover:to-amber-400 text-white text-xs font-extrabold inline-flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 shrink-0" />
                <span>Nöbet Çizelgesi</span>
              </button>
            )}
          </div>
        </div>

        {/* Live On-Duty Status Strip */}
        <div
          className={`px-3 py-2.5 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-3 text-center sm:text-left ${
            liveDuty.isActive
              ? isLight
                ? 'bg-orange-50/85 border-orange-200/90'
                : 'bg-orange-500/12 border-orange-500/35'
              : isLight
              ? 'bg-slate-50 border-slate-200'
              : 'bg-slate-900/80 border-slate-800'
          }`}
        >
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-1.5 text-[11px] font-bold text-orange-500">
              <Clock className="w-3.5 h-3.5 shrink-0" />
              <span>Şu An Görevde ({formattedClockTime})</span>
              <span className={`font-mono font-semibold tabular-nums ${mutedText}`}>
                · {liveDuty.shiftLabel} ({liveDuty.timeRange})
              </span>
            </div>
            <div className="text-sm sm:text-base font-black tracking-tight leading-snug mt-0.5">
              {liveDuty.groupName}
            </div>
            {showDistinctDutyMembers && (
              <div className={`text-xs font-semibold leading-snug mt-0.5 ${mutedText}`}>
                {liveDuty.onDutyMembers}
              </div>
            )}
          </div>
        </div>

        {/* Centered Wrapped Quick Unit Switcher (Filtered to units in caller's scope) */}
        {allUnits.length > 1 && (
          <div className="flex flex-wrap items-center justify-center sm:justify-start gap-1.5 pt-0.5">
            <span
              className={`inline-flex items-center gap-1 text-[11px] font-bold pr-1 ${mutedText}`}
            >
              <Building2 className="w-3.5 h-3.5 text-orange-500 shrink-0" />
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
                  className={`min-h-[32px] px-2.5 py-1 rounded-lg border text-[11px] font-bold inline-flex items-center gap-1 transition cursor-pointer ${
                    isSelected
                      ? 'bg-orange-600 border-orange-500 text-white'
                      : isLight
                      ? 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-700'
                      : 'bg-slate-900 hover:bg-slate-800 border-slate-800 text-slate-300'
                  }`}
                >
                  <span>[{meta.shortLabel}]</span>
                  <span className="leading-tight text-left">{unit.name}</span>
                  {isSelected && <Check className="w-3 h-3 shrink-0" />}
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* 2. COMPACT ALERT BAR */}
      {primaryAlert && (
        <div
          className={`px-3 py-2.5 rounded-xl border flex flex-wrap items-center justify-between gap-2 shrink-0 ${
            isLight
              ? 'bg-orange-50 border-orange-200 text-slate-900'
              : 'bg-orange-500/10 border-orange-500/30 text-white'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0 flex-1 text-xs font-bold leading-snug">
            <AlertTriangle className="w-4 h-4 text-orange-500 shrink-0" />
            <span>{primaryAlert.title}</span>
          </div>
          <button
            type="button"
            onClick={primaryAlert.onClick}
            className="min-h-[32px] px-3 rounded-lg bg-orange-600 text-white text-[11px] font-bold shrink-0 cursor-pointer"
          >
            {primaryAlert.actionLabel}
          </button>
        </div>
      )}

      {/* 3. 6 AUTHORIZED ADMIN CATEGORIES GRID (Unauthorized categories strictly hidden) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 shrink-0">
        {categoryCards.map((mod) => (
          <button
            key={mod.id}
            type="button"
            onClick={mod.onClick}
            className={`p-3.5 rounded-2xl border text-left flex flex-col justify-between gap-2.5 transition cursor-pointer ${cardSurface} ${
              isLight
                ? 'hover:border-orange-300 hover:bg-orange-50/30'
                : 'hover:border-orange-500/40 hover:bg-[#131c31]'
            }`}
          >
            <div className="w-full flex items-center justify-between gap-1.5">
              <div
                className={`w-8 h-8 rounded-xl border flex items-center justify-center shrink-0 ${
                  isLight
                    ? 'bg-orange-50 border-orange-200/80'
                    : 'bg-orange-500/10 border-orange-500/25'
                }`}
              >
                {mod.icon}
              </div>
              <div className="flex items-center gap-1">
                {mod.badge && (
                  <span className="px-1.5 py-0.5 rounded-md bg-orange-600 text-white text-[10px] font-mono font-bold tabular-nums">
                    {mod.badge}
                  </span>
                )}
                <ChevronRight className={`w-3.5 h-3.5 ${mutedText}`} />
              </div>
            </div>

            <div className="w-full min-w-0">
              <div className="text-xs sm:text-sm font-extrabold leading-snug">{mod.title}</div>
              <div className={`text-[11px] leading-snug mt-0.5 ${mutedText}`}>{mod.meta}</div>
            </div>
          </button>
        ))}
      </div>
    </div>
  );
};
