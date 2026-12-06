import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  CalendarClock,
  Check,
  ChevronRight,
  Clock,
  FileSpreadsheet,
  Megaphone,
  Repeat,
  ShieldCheck,
  Users,
} from 'lucide-react';
import {
  AppSettings,
  InstitutionUnitDoc,
  UnitAnnouncementDoc,
  UnitLeaveRequestDoc,
  UnitRosterNoteDoc,
} from '../types';
import { getInstitutionMeta } from '../services/institutionUnitService';
import { isTechnicalTeamMode, trDateFormatter } from '../shiftEngine';

export type OverviewTargetSection =
  | 'staff'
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
    if (pendingLeaveRequests.length > 0) {
      return {
        title: `${pendingLeaveRequests.length} personel talebi onay bekliyor`,
        actionLabel: 'İncele',
        onClick: () => onNavigate('operations', 'pending'),
      };
    }
    if (hasUnsavedUnitChanges) {
      return {
        title: 'Kaydedilmemiş vardiya değişiklikleri var',
        actionLabel: 'Aç',
        onClick: () => onNavigate('shifts', 'rules'),
      };
    }
    if (emptyGroupsCount > 0) {
      return {
        title: `${emptyGroupsCount} grupta personel atanmamış`,
        actionLabel: 'Düzenle',
        onClick: () => onNavigate('staff', 'personnel'),
      };
    }
    return null;
  }, [pendingLeaveRequests.length, hasUnsavedUnitChanges, emptyGroupsCount, onNavigate]);

  const quickModules = [
    {
      id: 'staff-personnel',
      title: 'Personel ve Sıralama',
      meta: `${totalPersonnelCount} personel · ${numGroups} grup`,
      icon: <Users className="w-4 h-4 text-orange-500 shrink-0" />,
      onClick: () => onNavigate('staff', 'personnel'),
    },
    {
      id: 'shifts-rules',
      title: 'Vardiya ve Saatler',
      meta: `${shiftSystemSummary} · ${shiftHoursSummary}`,
      icon: <CalendarClock className="w-4 h-4 text-amber-500 shrink-0" />,
      onClick: () => onNavigate('shifts', 'rules'),
    },
    {
      id: 'shifts-ref',
      title: 'Referans ve Döngü',
      meta: `${trDateFormatter(refDate)} (${
        draftSettings.is24HourSystem ? '24s' : refType === 'GUNDUZ' ? 'S' : 'A'
      }) · ${refGroupName}`,
      icon: <Clock className="w-4 h-4 text-orange-500 shrink-0" />,
      onClick: () => onNavigate('shifts', 'reference'),
    },
    {
      id: 'operations',
      title: 'İzin ve İcap İşlemleri',
      meta:
        pendingLeaveRequests.length > 0
          ? `${pendingLeaveRequests.length} bekleyen talep`
          : `${recentCloudNotes.length} çizelge kaydı`,
      badge: pendingLeaveRequests.length > 0 ? String(pendingLeaveRequests.length) : undefined,
      icon: <Repeat className="w-4 h-4 text-orange-500 shrink-0" />,
      onClick: () =>
        onNavigate('operations', pendingLeaveRequests.length > 0 ? 'pending' : 'add'),
    },
    {
      id: 'announcements',
      title: 'Resmi Duyurular',
      meta:
        recentAnnouncements.length > 0
          ? `${recentAnnouncements.length} aktif duyuru`
          : 'Duyuru yayınla',
      icon: <Megaphone className="w-4 h-4 text-amber-500 shrink-0" />,
      onClick: () => onNavigate('announcements'),
    },
    {
      id: 'security',
      title: 'Veri ve Yetkiler',
      meta: `${allUnitsCount} kurum · Bulut aktif`,
      icon: <ShieldCheck className="w-4 h-4 text-orange-500 shrink-0" />,
      onClick: () => onNavigate('security_data'),
    },
  ];

  const showDistinctDutyMembers = Boolean(
    liveDuty.onDutyMembers &&
      liveDuty.onDutyMembers.trim() &&
      liveDuty.onDutyMembers.trim().toLocaleLowerCase('tr-TR') !==
        liveDuty.groupName.trim().toLocaleLowerCase('tr-TR')
  );

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-2.5 sm:gap-3 select-none">
      {/* 1. UNIFIED LIVE DUTY & ACTIVE UNIT COMMAND CARD */}
      <section
        className={`rounded-2xl border p-3.5 sm:p-4 flex flex-col gap-3 shrink-0 ${cardSurface}`}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-center sm:text-left">
          <div className="min-w-0 flex-1">
            <div className={`text-[11px] font-semibold leading-snug ${mutedText}`}>
              Yönetim Merkezi · {adminDisplayName}
            </div>
            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-x-1.5 gap-y-0.5 mt-0.5">
              <h2 className="text-sm sm:text-base font-extrabold tracking-tight leading-snug">
                {editingUnitDoc?.name || unitName || 'Yeni Kurum Taslağı'}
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
                <span>Çizelgeyi Aç</span>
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

          <div className="flex flex-wrap items-center justify-center sm:justify-end gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('shifts', 'reference')}
              className={`min-h-[34px] px-3 py-1 rounded-lg border text-[11px] font-bold transition cursor-pointer ${
                isLight
                  ? 'bg-white hover:bg-slate-100 border-slate-200 text-slate-700'
                  : 'bg-slate-900 hover:bg-slate-800 border-slate-700 text-slate-200'
              }`}
            >
              Referans: {trDateFormatter(refDate)}
            </button>
            <button
              type="button"
              onClick={() =>
                onNavigate('operations', pendingLeaveRequests.length > 0 ? 'pending' : 'add')
              }
              className="min-h-[34px] px-3 py-1 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-[11px] font-bold transition cursor-pointer"
            >
              + İzin / İcap İşle
            </button>
          </div>
        </div>

        {/* Centered Wrapped Quick Unit Switcher (Zero horizontal scrolling, full names) */}
        {allUnits.length > 1 && (
          <div className="flex flex-wrap items-center justify-center sm:justify-start gap-1.5 pt-0.5">
            <span
              className={`inline-flex items-center gap-1 text-[11px] font-bold pr-1 ${mutedText}`}
            >
              <Building2 className="w-3.5 h-3.5 text-orange-500 shrink-0" />
              <span>Birimler:</span>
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

      {/* 2. COMPACT ALERT BAR (No truncated text) */}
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

      {/* 3. DIRECT 2x3 QUICK ACCESS GRID (Centered thumb-friendly cards, zero truncated labels) */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 sm:gap-2.5 shrink-0">
        {quickModules.map((mod) => (
          <button
            key={mod.id}
            type="button"
            onClick={mod.onClick}
            className={`p-3 sm:p-3.5 rounded-2xl border text-center sm:text-left flex flex-col items-center sm:items-stretch justify-between gap-2 transition cursor-pointer ${cardSurface} ${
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
              <div className={`text-[10.5px] sm:text-[11px] leading-snug mt-0.5 ${mutedText}`}>
                {mod.meta}
              </div>
            </div>
          </button>
        ))}
      </div>
    </div>
  );
};
