import React from 'react';
import {
  AlertTriangle,
  CalendarClock,
  ChevronRight,
  Clock,
  Repeat,
  Users,
} from 'lucide-react';
import {
  AppSettings,
  InstitutionUnitDoc,
  UnitAnnouncementDoc,
  UnitLeaveRequestDoc,
  UnitRosterNoteDoc,
} from '../types';
import { trDateFormatter } from '../shiftEngine';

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
  onNavigate: (section: OverviewTargetSection, subTab?: string) => void;
}

export const AdminOverviewSection: React.FC<AdminOverviewSectionProps> = ({
  isLight,
  adminDisplayName,
  editingUnitDoc,
  unitName,
  unitCity,
  unitCode,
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
  onNavigate,
}) => {
  const cardSurface = isLight
    ? 'bg-white border-slate-200/90'
    : 'bg-[#0e1525]/90 border-slate-800/85 backdrop-blur-sm';

  const mutedText = isLight ? 'text-slate-500' : 'text-slate-400';

  const shiftSystemSummary =
    draftSettings.groupCycleMode === 'SECURITY_NWH'
      ? 'Güvenlik Modu'
      : draftSettings.is24HourSystem
      ? '24 Saat Sistemi'
      : '10/14 Gündüz · Gece';

  const shiftHoursSummary = draftSettings.is24HourSystem
    ? `${draftSettings.shift24Start} · 24s`
    : `${draftSettings.dayStart}–${draftSettings.dayEnd} / ${draftSettings.nightStart}–${draftSettings.nightEnd}`;

  // Real, actionable alerts only (zero fake warnings)
  const alerts: Array<{
    id: string;
    title: string;
    detail: string;
    actionLabel: string;
    tone: 'amber' | 'orange';
    onClick: () => void;
  }> = [];

  if (pendingLeaveRequests.length > 0) {
    alerts.push({
      id: 'pending-requests',
      title: `${pendingLeaveRequests.length} personel talebi onay bekliyor`,
      detail: 'İzin, icap veya nöbet değişimi taleplerini inceleyip çizelgeye işleyin.',
      actionLabel: 'Talepleri İncele',
      tone: 'orange',
      onClick: () => onNavigate('operations', 'pending'),
    });
  }

  if (hasUnsavedUnitChanges) {
    alerts.push({
      id: 'unsaved-changes',
      title: 'Kaydedilmemiş kurum veya vardiya değişiklikleri var',
      detail: 'Değişikliklerin tüm personellere yansıması için alt çubuktan kaydedin.',
      actionLabel: 'Vardiya Sistemine Git',
      tone: 'amber',
      onClick: () => onNavigate('shifts', 'rules'),
    });
  }

  if (emptyGroupsCount > 0) {
    alerts.push({
      id: 'empty-groups',
      title: `${emptyGroupsCount} nöbet grubunda henüz personel atanmamış`,
      detail: 'Çizelgede eksik görünmemesi için boş gruplara personel ekleyin.',
      actionLabel: 'Grupları Düzenle',
      tone: 'amber',
      onClick: () => onNavigate('staff', 'personnel'),
    });
  }

  // Strictly 3 core operational workspaces (NOT 11 duplicate sub-action cards)
  const coreWorkspaces = [
    {
      id: 'staff' as const,
      title: 'Personel ve Gruplar',
      summary: `${numGroups} grup · ${totalPersonnelCount} kayıtlı personel`,
      detail: 'Kadro arama, personel düzenleme, grup atama ve sıralama',
      icon: <Users className="w-4 h-4 text-orange-400" />,
      badge: undefined as string | undefined,
    },
    {
      id: 'shifts' as const,
      title: 'Vardiya Sistemi',
      summary: `${shiftSystemSummary} · ${shiftHoursSummary}`,
      detail: 'Vardiya saatleri, döngü kuralları, referans tarih ve kurum bilgileri',
      icon: <CalendarClock className="w-4 h-4 text-amber-400" />,
      badge: undefined as string | undefined,
    },
    {
      id: 'operations' as const,
      title: 'Nöbet İşlemleri',
      summary:
        pendingLeaveRequests.length > 0
          ? `${pendingLeaveRequests.length} onay bekleyen talep`
          : `${recentCloudNotes.length} resmi çizelge kaydı`,
      detail: 'İcap, nöbet değişimi, becayiş, izin ve ek nöbet kayıtları',
      icon: <Repeat className="w-4 h-4 text-orange-400" />,
      badge: pendingLeaveRequests.length > 0 ? String(pendingLeaveRequests.length) : undefined,
    },
  ];

  const recentActivityItems = [
    ...pendingLeaveRequests.slice(0, 2).map((req) => ({
      id: `req-${req.id}`,
      title: `${req.personName} · ${req.type}`,
      meta: `${trDateFormatter(req.startDate)} · Onay bekliyor`,
      onClick: () => onNavigate('operations', 'pending'),
    })),
    ...recentCloudNotes.slice(0, 3).map((note) => ({
      id: `note-${note.id}`,
      title: `${note.personName || 'Kurum Kaydı'} · ${note.type}`,
      meta: `${trDateFormatter(note.date)}${note.desc ? ` · ${note.desc}` : ''}`,
      onClick: () => onNavigate('operations', 'history'),
    })),
    ...recentAnnouncements.slice(0, 2).map((ann) => ({
      id: `ann-${ann.id}`,
      title: ann.title || 'Resmi Kurum Duyurusu',
      meta: ann.content.slice(0, 76),
      onClick: () => onNavigate('announcements'),
    })),
  ].slice(0, 5);

  return (
    <div className="space-y-6 animate-fade-in">
      {/* 1. WELCOME & SYSTEM STATUS HERO */}
      <section className={`rounded-2xl border p-5 sm:p-6 ${cardSurface}`}>
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <div className={`text-xs font-medium ${mutedText}`}>
              Hoş geldiniz, {adminDisplayName}
            </div>
            <h3 className="text-lg sm:text-xl font-extrabold tracking-tight truncate">
              {editingUnitDoc?.name || unitName || 'Yeni Kurum Taslağı'}
            </h3>
            <div className={`text-xs flex items-center gap-2 flex-wrap tabular-nums ${mutedText}`}>
              <span>{unitCity}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono">{unitCode || 'TASLAK'}</span>
              <span aria-hidden="true">·</span>
              <span>{allUnitsCount} kayıtlı kurum</span>
              <span aria-hidden="true">·</span>
              <span
                className={
                  editingUnitDoc
                    ? 'text-emerald-500 font-semibold'
                    : 'text-amber-500 font-semibold'
                }
              >
                {editingUnitDoc ? 'Sunucu aktif' : 'Taslak kaydedilmedi'}
              </span>
            </div>
          </div>
        </div>

        {/* 4 CORE SYSTEM KPIs */}
        <div
          className={`grid grid-cols-2 lg:grid-cols-4 gap-3 mt-5 pt-5 border-t ${
            isLight ? 'border-slate-200/80' : 'border-slate-800/80'
          }`}
        >
          {/* Active Duty KPI with controlled subtle orange glow */}
          <div
            className={`p-3.5 rounded-xl border ${
              isLight
                ? 'bg-orange-50/75 border-orange-200/90'
                : 'bg-gradient-to-br from-orange-500/[0.11] to-amber-500/[0.03] border-orange-500/35 shadow-[0_0_24px_-10px_rgba(249,115,22,0.45)]'
            }`}
          >
            <div
              className={`text-xs font-medium flex items-center gap-1.5 ${
                isLight ? 'text-orange-700' : 'text-orange-300'
              }`}
            >
              <Clock className="w-3.5 h-3.5 shrink-0" />
              <span>Güncel Nöbet</span>
            </div>
            <div className="text-sm sm:text-base font-extrabold mt-1.5 truncate">
              {liveDuty.groupName}
            </div>
            <div className={`text-xs mt-0.5 font-mono tabular-nums truncate ${mutedText}`}>
              {liveDuty.shiftLabel} · {liveDuty.timeRange}
            </div>
            {liveDuty.onDutyMembers && (
              <div
                className={`text-[11px] font-semibold mt-1 line-clamp-2 leading-snug ${
                  isLight ? 'text-slate-700' : 'text-slate-200'
                }`}
                title={liveDuty.onDutyMembers}
              >
                {liveDuty.onDutyMembers}
              </div>
            )}
          </div>

          {/* Kadro Summary */}
          <div
            className={`p-3.5 rounded-xl border ${
              isLight ? 'bg-slate-50/80 border-slate-200/80' : 'bg-[#090f1d] border-slate-800/85'
            }`}
          >
            <div className={`text-xs font-medium ${mutedText}`}>Personel ve Gruplar</div>
            <div className="text-sm sm:text-base font-extrabold mt-1.5 tabular-nums">
              {totalPersonnelCount} Personel
            </div>
            <div className={`text-xs mt-0.5 tabular-nums truncate ${mutedText}`}>
              {numGroups} aktif grup · Ort.{' '}
              {numGroups > 0 ? Math.round((totalPersonnelCount / numGroups) * 10) / 10 : 0} kişi
            </div>
          </div>

          {/* Shift System */}
          <div
            className={`p-3.5 rounded-xl border ${
              isLight ? 'bg-slate-50/80 border-slate-200/80' : 'bg-[#090f1d] border-slate-800/85'
            }`}
          >
            <div className={`text-xs font-medium ${mutedText}`}>Aktif Vardiya Sistemi</div>
            <div className="text-sm sm:text-base font-extrabold mt-1.5 truncate">
              {shiftSystemSummary}
            </div>
            <div className={`text-xs mt-0.5 font-mono tabular-nums truncate ${mutedText}`}>
              {shiftHoursSummary}
            </div>
          </div>

          {/* Reference Anchor */}
          <div
            className={`p-3.5 rounded-xl border ${
              isLight ? 'bg-slate-50/80 border-slate-200/80' : 'bg-[#090f1d] border-slate-800/85'
            }`}
          >
            <div className={`text-xs font-medium ${mutedText}`}>Referans Başlangıcı</div>
            <div className="text-sm sm:text-base font-extrabold mt-1.5 font-mono tabular-nums truncate">
              {trDateFormatter(refDate)}
            </div>
            <div className={`text-xs mt-0.5 truncate ${mutedText}`}>
              {refGroupName} ·{' '}
              {draftSettings.is24HourSystem
                ? '24 Saat'
                : refType === 'GUNDUZ'
                ? 'Sabah (S)'
                : 'Akşam (A)'}
            </div>
          </div>
        </div>
      </section>

      {/* DESKTOP 12-COLUMN SPLIT BELOW KPI STRIP */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        <div className="xl:col-span-8 space-y-5">
          {/* 2. ACTIONABLE ALERTS & NOTIFICATIONS (Only rendered when real alerts exist) */}
          {alerts.length > 0 && (
            <section className="space-y-2.5">
              <h4 className={`text-xs font-semibold px-0.5 ${mutedText}`}>Önemli Bildirimler</h4>
              <div className="space-y-2">
                {alerts.map((al) => (
                  <div
                    key={al.id}
                    className={`p-3.5 sm:p-4 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                      al.tone === 'orange'
                        ? isLight
                          ? 'bg-orange-50/80 border-orange-200'
                          : 'bg-orange-500/[0.08] border-orange-500/30'
                        : isLight
                        ? 'bg-amber-50/80 border-amber-200'
                        : 'bg-amber-500/[0.07] border-amber-500/25'
                    }`}
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      <AlertTriangle
                        className={`w-4 h-4 mt-0.5 shrink-0 ${
                          al.tone === 'orange' ? 'text-orange-500' : 'text-amber-500'
                        }`}
                      />
                      <div className="min-w-0">
                        <div className="text-xs sm:text-sm font-bold">{al.title}</div>
                        <div className={`text-xs mt-0.5 ${mutedText}`}>{al.detail}</div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={al.onClick}
                      className="h-9 px-3.5 rounded-xl bg-gradient-to-r from-orange-600 to-amber-500 hover:from-orange-500 hover:to-amber-400 text-white text-xs font-bold transition cursor-pointer whitespace-nowrap shrink-0"
                    >
                      {al.actionLabel}
                    </button>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* 3. FOCUSED PRIMARY ACCESS (3 Core Modules Only — Zero Clutter) */}
          <section className="space-y-2.5">
            <h4 className={`text-xs font-semibold px-0.5 ${mutedText}`}>Hızlı Erişim</h4>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {coreWorkspaces.map((ws) => (
                <button
                  key={ws.id}
                  type="button"
                  onClick={() => onNavigate(ws.id)}
                  className={`p-4 rounded-2xl border text-left flex flex-col justify-between gap-3 transition cursor-pointer group ${cardSurface} ${
                    isLight
                      ? 'hover:border-orange-300 hover:bg-orange-50/25'
                      : 'hover:border-orange-500/45 hover:bg-[#121b30]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div
                      className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 ${
                        isLight
                          ? 'bg-orange-50 border-orange-200/80'
                          : 'bg-orange-500/10 border-orange-500/25'
                      }`}
                    >
                      {ws.icon}
                    </div>
                    <div className="flex items-center gap-1.5">
                      {ws.badge && (
                        <span className="px-2 py-0.5 rounded-md bg-orange-500 text-white text-[11px] font-mono font-bold tabular-nums">
                          {ws.badge}
                        </span>
                      )}
                      <ChevronRight
                        className={`w-4 h-4 transition-transform group-hover:translate-x-0.5 ${mutedText} group-hover:text-orange-400`}
                      />
                    </div>
                  </div>
                  <div className="space-y-1">
                    <div className="text-sm font-bold">{ws.title}</div>
                    <div className="text-xs font-semibold text-orange-500 tabular-nums truncate">
                      {ws.summary}
                    </div>
                    <p className={`text-xs leading-relaxed ${mutedText}`}>{ws.detail}</p>
                  </div>
                </button>
              ))}
            </div>
          </section>
        </div>

        {/* 4. RECENT ADMIN ACTIVITY (Right 4 cols on desktop) */}
        <section className="xl:col-span-4 space-y-2.5">
          <div className="flex items-center justify-between px-0.5">
            <h4 className={`text-xs font-semibold ${mutedText}`}>Son Yönetim İşlemleri</h4>
            {recentActivityItems.length > 0 && (
              <button
                type="button"
                onClick={() => onNavigate('operations', 'history')}
                className="text-xs font-semibold text-orange-500 hover:text-orange-400 transition cursor-pointer whitespace-nowrap"
              >
                Tümünü Gör
              </button>
            )}
          </div>

          <div className={`rounded-2xl border overflow-hidden ${cardSurface}`}>
            {recentActivityItems.length === 0 ? (
              <div className={`p-6 text-center text-xs ${mutedText}`}>
                Henüz kayıtlı işlem, talep veya duyuru bulunmuyor.
              </div>
            ) : (
              <div className={`divide-y ${isLight ? 'divide-slate-200/80' : 'divide-slate-800/80'}`}>
                {recentActivityItems.map((act) => (
                  <button
                    key={act.id}
                    type="button"
                    onClick={act.onClick}
                    className={`w-full px-4 py-3 text-left flex items-center justify-between gap-3 transition cursor-pointer ${
                      isLight ? 'hover:bg-slate-50' : 'hover:bg-slate-800/40'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-xs sm:text-sm font-semibold truncate">{act.title}</div>
                      <div className={`text-xs truncate mt-0.5 ${mutedText}`}>{act.meta}</div>
                    </div>
                    <ChevronRight className={`w-4 h-4 shrink-0 ${mutedText}`} />
                  </button>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
