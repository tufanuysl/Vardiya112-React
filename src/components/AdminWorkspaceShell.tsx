import React, { useEffect, useMemo, useState } from 'react';
import {
  Building2,
  CalendarClock,
  Clock,
  Download,
  FileSpreadsheet,
  History,
  LayoutDashboard,
  LogOut,
  Megaphone,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Repeat,
  Settings2,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { AuthorizedAdminDoc, InstitutionUnitDoc } from '../types';
import { AdminSection } from './BureauAdminModal';
import { getInstitutionMeta } from '../services/institutionUnitService';
import { trDateFormatter } from '../shiftEngine';
import { isCapacitorNative } from '../services/platform/platformService';
import { resolveAdminUiContext } from './AdminHierarchyAssignmentPanel';

export type AdminWorkspaceView =
  | 'roster'
  | 'overview'
  | 'units'
  | 'staff'
  | 'admins'
  | 'shifts'
  | 'operations'
  | 'announcements'
  | 'security_data'
  | 'app_settings';

interface AdminWorkspaceShellProps {
  isLight: boolean;
  activeView: AdminWorkspaceView;
  onSelectView: (view: AdminWorkspaceView) => void;
  allUnits: InstitutionUnitDoc[];
  activeUnit: InstitutionUnitDoc | null;
  onSelectUnit: (unit: InstitutionUnitDoc | null) => void;
  onRequestNewUnit: () => void;
  pendingLeaveRequestsCount: number;
  activeAnnouncementsCount: number;
  dutyQueryDate: string;
  dutyQueryTime: string;
  showDesktopLivePanel: boolean;
  onToggleDesktopLivePanel: () => void;
  adminDisplayName: string;
  adminRoleLabel?: string;
  isSuperAdmin: boolean;
  myAdminDoc?: AuthorizedAdminDoc | null;
  userEmail?: string | null;
  userUid?: string | null;
  activeAssignmentId?: string | null;
  onOpenPersonnelPanelPicker?: () => void;
  onSwitchToPersonnelMode?: () => void;
  onOpenFirstLaunchScreen?: () => void;
  onSignOut: () => void;
  children: React.ReactNode;
}

const VIEW_LABELS: Record<AdminWorkspaceView, string> = {
  overview: 'Yönetici Ana Ekranı',
  roster: 'Nöbet Çizelgesi',
  units: 'Kurum Yönetimi',
  staff: 'Personel ve Nöbet Grupları',
  admins: 'Yönetici Atamaları',
  shifts: 'Kurum Ayarları',
  operations: 'İzin ve Becayiş Onayları',
  announcements: 'Duyurular',
  security_data: 'Yetki ve İşlem Geçmişi',
  app_settings: 'Uygulama Ayarları',
};

export const mapAdminSectionToWorkspaceView = (section?: AdminSection): AdminWorkspaceView => {
  if (!section || section === 'overview') return 'overview';
  if (section === 'units' || section === 'identity') return 'units';
  if (section === 'staff' || section === 'personnel' || section === 'groups') return 'staff';
  if (section === 'admins') return 'admins';
  if (
    section === 'shifts' ||
    section === 'shift_ref' ||
    section === 'shift_system' ||
    section === 'reference'
  ) {
    return 'shifts';
  }
  if (section === 'operations' || section === 'records') return 'operations';
  if (section === 'announcements') return 'announcements';
  if (section === 'security_data') return 'security_data';
  if (section === 'app_settings') return 'app_settings';
  return 'overview';
};

export const AdminWorkspaceShell: React.FC<AdminWorkspaceShellProps> = ({
  isLight,
  activeView,
  onSelectView,
  allUnits,
  activeUnit,
  onSelectUnit,
  onRequestNewUnit,
  pendingLeaveRequestsCount,
  activeAnnouncementsCount,
  dutyQueryDate,
  dutyQueryTime,
  showDesktopLivePanel,
  onToggleDesktopLivePanel,
  adminDisplayName,
  adminRoleLabel,
  isSuperAdmin,
  myAdminDoc = null,
  userEmail = null,
  userUid = null,
  activeAssignmentId = null,
  onSwitchToPersonnelMode,
  onSignOut,
  children,
}) => {
  // Compact icon rail on tablet portrait & landscape (768–1279px), expanded sidebar on desktop (1280px+)
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 1280 : false
  );

  // Keep sidebar ergonomic when rotating a tablet or crossing desktop threshold
  useEffect(() => {
    let lastWasDesktop = typeof window !== 'undefined' ? window.innerWidth >= 1280 : true;
    const handleResize = () => {
      const isDesktopNow = window.innerWidth >= 1280;
      if (isDesktopNow !== lastWasDesktop) {
        lastWasDesktop = isDesktopNow;
        setSidebarCollapsed(!isDesktopNow);
      }
    };
    window.addEventListener('resize', handleResize);
    window.addEventListener('orientationchange', handleResize);
    return () => {
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('orientationchange', handleResize);
    };
  }, []);

  // Desktop keyboard shortcut: Ctrl+B / Cmd+B toggles sidebar rail
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b') {
        const tag = (e.target as HTMLElement | null)?.tagName?.toLowerCase();
        if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
        e.preventDefault();
        setSidebarCollapsed((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const totalPersonnelCount = useMemo(() => {
    if (!activeUnit) return 0;
    return (activeUnit.groupMembers || []).reduce((acc, raw) => {
      const count = (raw || '')
        .split(/[,;\n]+/)
        .map((s) => s.trim())
        .filter(Boolean).length;
      return acc + count;
    }, 0);
  }, [activeUnit]);

  const uiContext = useMemo(
    () =>
      resolveAdminUiContext({
        isSuperAdmin,
        userEmail,
        userUid,
        myAdminDoc,
        activeUnit,
        allUnits,
        activeAssignmentId,
      }),
    [isSuperAdmin, userEmail, userUid, myAdminDoc, activeUnit, allUnits, activeAssignmentId]
  );

  const navItems: Array<{
    id: AdminWorkspaceView;
    label: string;
    icon: React.ReactNode;
    count?: number;
    highlight?: boolean;
  }> = useMemo(() => {
    const items: Array<{
      id: AdminWorkspaceView;
      label: string;
      icon: React.ReactNode;
      count?: number;
      highlight?: boolean;
    }> = [
      {
        id: 'overview',
        label: 'Yönetici Ana Ekranı',
        icon: <LayoutDashboard className="w-[18px] h-[18px] shrink-0" />,
      },
      {
        id: 'roster',
        label: 'Nöbet Çizelgesi',
        icon: <FileSpreadsheet className="w-[18px] h-[18px] shrink-0" />,
      },
    ];

    if (uiContext.canManageInstitutions) {
      items.push({
        id: 'units',
        label: 'Kurum Yönetimi',
        icon: <Building2 className="w-[18px] h-[18px] shrink-0" />,
        count: allUnits.length > 0 ? allUnits.length : undefined,
      });
    }
    if (uiContext.canManagePersonnelAndGroups) {
      items.push({
        id: 'staff',
        label: 'Personel ve Nöbet Grupları',
        icon: <Users className="w-[18px] h-[18px] shrink-0" />,
      });
    }
    if (uiContext.canManageAdmins) {
      items.push({
        id: 'admins',
        label: 'Yönetici Atamaları',
        icon: <ShieldCheck className="w-[18px] h-[18px] shrink-0" />,
      });
    }
    if (uiContext.canManageLeaveAndSwaps) {
      items.push({
        id: 'operations',
        label: 'İzin ve Becayiş Onayları',
        icon: <Repeat className="w-[18px] h-[18px] shrink-0" />,
        count: pendingLeaveRequestsCount > 0 ? pendingLeaveRequestsCount : undefined,
        highlight: pendingLeaveRequestsCount > 0,
      });
    }
    if (uiContext.canManageSettings) {
      items.push({
        id: 'shifts',
        label: 'Kurum Ayarları',
        icon: <CalendarClock className="w-[18px] h-[18px] shrink-0" />,
      });
      items.push({
        id: 'announcements',
        label: 'Duyurular',
        icon: <Megaphone className="w-[18px] h-[18px] shrink-0" />,
        count: activeAnnouncementsCount > 0 ? activeAnnouncementsCount : undefined,
      });
    }
    if (uiContext.canViewHistory) {
      items.push({
        id: 'security_data',
        label: 'Yetki ve İşlem Geçmişi',
        icon: <History className="w-[18px] h-[18px] shrink-0" />,
      });
    }
    items.push({
      id: 'app_settings',
      label: 'Uygulama Ayarları',
      icon: <Settings2 className="w-[18px] h-[18px] shrink-0" />,
    });

    return items;
  }, [uiContext, allUnits.length, pendingLeaveRequestsCount, activeAnnouncementsCount]);

  const sidebarSurface = isLight
    ? 'bg-white border-slate-200/90 text-slate-900'
    : 'bg-[#0b111e] border-slate-800/90 text-slate-100';
  const topBarSurface = isLight
    ? 'bg-white/95 border-slate-200/90 text-slate-900'
    : 'bg-[#0d1424]/95 border-slate-800/90 text-slate-100';
  const borderHairline = isLight ? 'border-slate-200/90' : 'border-slate-800/85';
  const mutedText = isLight ? 'text-slate-500' : 'text-slate-400';

  return (
    <div className="flex-1 w-full min-h-0 flex overflow-hidden relative z-10">
      {/* DESKTOP & TABLET PERSISTENT LEFT SIDEBAR (md: >= 768px) */}
      <aside
        aria-label="Yönetici Gezinme Menüsü"
        className={`hidden md:flex flex-col shrink-0 border-r transition-[width] duration-200 ease-out select-none ${sidebarSurface} ${
          sidebarCollapsed ? 'w-[68px]' : 'w-[248px] xl:w-[264px]'
        }`}
      >
        {/* Brand & Quick Institution Switcher */}
        <div
          className={`border-b shrink-0 ${borderHairline} ${
            sidebarCollapsed ? 'p-2.5 flex flex-col items-center gap-2' : 'p-3.5 space-y-2.5'
          }`}
        >
          <div
            className={`flex items-center ${
              sidebarCollapsed ? 'justify-center' : 'justify-between gap-2'
            }`}
          >
            <button
              type="button"
              onClick={() => onSelectView('overview')}
              className="flex items-center gap-2.5 min-w-0 text-left cursor-pointer"
              title="Vardiya 112 · Yönetim Merkezi"
            >
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-orange-500 to-amber-600 text-white font-display font-black text-xs flex items-center justify-center shrink-0">
                112
              </div>
              {!sidebarCollapsed && (
                <div className="min-w-0">
                  <div className="font-display text-sm font-extrabold tracking-tight truncate leading-tight">
                    Vardiya 112
                  </div>
                  <div className={`text-[11px] truncate ${mutedText}`}>Yönetim Merkezi</div>
                </div>
              )}
            </button>

            {!sidebarCollapsed && uiContext.canManageInstitutions && (
              <button
                type="button"
                onClick={onRequestNewUnit}
                className="h-8 px-2.5 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-[11px] font-bold inline-flex items-center gap-1 transition-colors cursor-pointer shrink-0 whitespace-nowrap"
                title="Yeni Kurum Oluştur"
              >
                <Plus className="w-3.5 h-3.5 shrink-0" />
                <span>Yeni</span>
              </button>
            )}
          </div>

          {!sidebarCollapsed ? (
            <div className="relative">
              <Building2
                className={`w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none ${
                  isLight ? 'text-orange-600' : 'text-orange-400'
                }`}
              />
              <select
                aria-label="Aktif Kurum Seçimi"
                value={activeUnit?.id || allUnits[0]?.id || ''}
                onChange={(e) => {
                  const found = allUnits.find((u) => u.id === e.target.value) || null;
                  if (found) onSelectUnit(found);
                }}
                className={`w-full h-9 pl-8 pr-2.5 rounded-xl border text-xs font-semibold outline-none truncate cursor-pointer transition-colors ${
                  isLight
                    ? 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-900 focus:border-orange-500'
                    : 'bg-slate-900/90 hover:bg-slate-900 border-slate-800 text-slate-100 focus:border-orange-500/70'
                }`}
              >
                {allUnits.length === 0 && <option value="">Kayıtlı kurum yok</option>}
                {allUnits.map((u) => {
                  const meta = getInstitutionMeta(u.institutionType);
                  return (
                    <option key={u.id} value={u.id}>
                      [{meta.shortLabel}] {u.name} · {u.city}
                    </option>
                  );
                })}
              </select>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setSidebarCollapsed(false)}
              className={`w-10 h-10 rounded-xl border flex items-center justify-center transition-colors cursor-pointer ${
                isLight
                  ? 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-orange-600'
                  : 'bg-slate-900 hover:bg-slate-800 border-slate-800 text-orange-400'
              }`}
              title={
                activeUnit
                  ? `Aktif Kurum: ${activeUnit.name} (Değiştirmek için menüyü genişletin)`
                  : 'Kurum Seç'
              }
              aria-label="Kurum Seç"
            >
              <Building2 className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Navigation Links */}
        <nav
          aria-label="Ana Yönetim Ekranları"
          className={`flex-1 overflow-y-auto space-y-1 ${sidebarCollapsed ? 'p-2' : 'p-2.5'}`}
        >
          {navItems.map((item) => {
            const isActive = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectView(item.id)}
                title={item.label}
                aria-current={isActive ? 'page' : undefined}
                className={`relative w-full min-h-[40px] rounded-xl text-xs font-semibold flex items-center transition-colors cursor-pointer border ${
                  sidebarCollapsed ? 'justify-center px-0' : 'justify-between gap-2 px-3'
                } ${
                  isActive
                    ? isLight
                      ? 'bg-orange-50 border-orange-200 text-orange-700'
                      : 'bg-orange-500/15 border-orange-500/35 text-orange-300'
                    : isLight
                    ? 'border-transparent text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                    : 'border-transparent text-slate-400 hover:bg-slate-800/65 hover:text-slate-100'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <span className={isActive ? 'text-orange-500' : mutedText}>{item.icon}</span>
                  {!sidebarCollapsed && <span className="truncate whitespace-nowrap">{item.label}</span>}
                </span>

                {!sidebarCollapsed && typeof item.count === 'number' && (
                  <span
                    className={`text-[11px] font-mono tabular-nums shrink-0 ${
                      item.highlight
                        ? 'px-1.5 py-0.5 rounded-md bg-orange-600 text-white font-bold'
                        : isActive
                        ? 'font-bold text-orange-500'
                        : mutedText
                    }`}
                  >
                    {item.count}
                  </span>
                )}

                {sidebarCollapsed && item.highlight && typeof item.count === 'number' && (
                  <span className="absolute top-1 right-1 min-w-[16px] h-[16px] px-1 rounded-full bg-orange-600 text-white text-[9.5px] font-mono font-bold tabular-nums flex items-center justify-center leading-none">
                    {item.count}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Footer Account & Session Actions */}
        <div
          className={`border-t shrink-0 ${borderHairline} ${
            sidebarCollapsed ? 'p-2 flex flex-col items-center gap-1.5' : 'p-3 space-y-2'
          }`}
        >
          {!sidebarCollapsed && (
            <div className="px-1 min-w-0 space-y-0.5">
              <div className="text-xs font-bold truncate">{adminDisplayName}</div>
              <div className={`text-[11px] font-semibold truncate ${mutedText}`}>
                {uiContext.tierMeta.label}
              </div>
              <div className={`text-[10px] truncate opacity-80 ${mutedText}`}>
                {adminRoleLabel ? `${adminRoleLabel} · ` : ''}
                {uiContext.activeScopeSummary}
              </div>
            </div>
          )}

          {!isCapacitorNative() && (
            <a
              href="/api/apk/download/Vardiya112.apk"
              download="Vardiya112.apk"
              title="Vardiya 112 Android APK İndir"
              className={`h-9 rounded-xl border border-emerald-500/40 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white text-[11px] font-bold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap shadow-xs ${
                sidebarCollapsed ? 'w-10 px-0' : 'w-full px-3'
              }`}
            >
              <Download className="w-3.5 h-3.5 shrink-0" />
              {!sidebarCollapsed && <span>Android APK İndir</span>}
            </a>
          )}

          {onSwitchToPersonnelMode && (
            <button
              type="button"
              onClick={onSwitchToPersonnelMode}
              title="Personel Ekranına Geç"
              aria-label="Personel Ekranına Geç"
              className={`min-h-[44px] rounded-xl border text-[11px] font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                sidebarCollapsed ? 'w-11 px-0' : 'w-full px-3'
              } ${
                isLight
                  ? 'bg-sky-50 hover:bg-sky-100 border-sky-200 text-sky-800'
                  : 'bg-sky-950/40 hover:bg-sky-900/50 border-sky-500/35 text-sky-200'
              }`}
            >
              <Users className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              {!sidebarCollapsed && <span>Personel Ekranına Geç</span>}
            </button>
          )}

          <div className="flex items-center w-full justify-center">
            <button
              type="button"
              onClick={onSignOut}
              className={`h-9 rounded-xl border text-[11px] font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                sidebarCollapsed ? 'w-10 px-0' : 'w-full px-3'
              } ${
                isLight
                  ? 'bg-rose-50 hover:bg-rose-100 border-rose-200 text-rose-600'
                  : 'bg-rose-950/40 hover:bg-rose-900/50 border-rose-500/30 text-rose-400'
              }`}
              title="Oturumu Kapat"
              aria-label="Oturumu Kapat"
            >
              <LogOut className="w-3.5 h-3.5 shrink-0" />
              {!sidebarCollapsed && <span>Oturumu Kapat</span>}
            </button>
          </div>
        </div>
      </aside>

      {/* RIGHT WORKSPACE VIEWPORT (Top Context Bar + Active Screen) */}
      <div className="flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden">
        {/* DESKTOP & TABLET CONTEXTUAL TOP BAR */}
        <header
          className={`hidden md:flex items-center justify-between gap-3 h-12 px-3 xl:px-5 border-b shrink-0 select-none overflow-hidden ${topBarSurface}`}
        >
          {/* Left: Collapse Toggle + Breadcrumb + Quiet Inline Unit Metadata */}
          <div className="flex items-center gap-2.5 min-w-0 flex-1 overflow-hidden">
            <button
              type="button"
              onClick={() => setSidebarCollapsed((prev) => !prev)}
              className={`w-8 h-8 rounded-lg border flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
                isLight
                  ? 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-600'
                  : 'bg-slate-900 hover:bg-slate-800 border-slate-800 text-slate-300'
              }`}
              title={
                sidebarCollapsed
                  ? 'Yan Menüyü Genişlet (Ctrl+B)'
                  : 'Yan Menüyü Daralt (Ctrl+B)'
              }
              aria-label="Yan Menüyü Aç/Daralt"
            >
              {sidebarCollapsed ? (
                <PanelLeftOpen className="w-4 h-4" />
              ) : (
                <PanelLeftClose className="w-4 h-4" />
              )}
            </button>

            <div className="flex items-center gap-2 min-w-0 flex-1 overflow-hidden text-xs sm:text-[13px]">
              <button
                type="button"
                onClick={() => onSelectView('overview')}
                className={`hidden lg:inline font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${mutedText} hover:text-orange-500`}
              >
                Yönetim Merkezi
              </button>
              <span className={`hidden lg:inline opacity-40 shrink-0 ${mutedText}`} aria-hidden="true">
                /
              </span>
              <span className="font-display font-bold truncate shrink-0 max-w-[190px] sm:max-w-[240px]">
                {VIEW_LABELS[activeView]}
              </span>

              {activeUnit && (
                <>
                  <span className={`hidden xl:inline opacity-35 shrink-0 ${mutedText}`} aria-hidden="true">
                    ·
                  </span>
                  <span
                    className={`hidden xl:inline truncate min-w-0 text-xs font-medium ${mutedText}`}
                    title={`${activeUnit.name} (${activeUnit.city})`}
                  >
                    {activeUnit.name}
                  </span>
                  <span className={`hidden 2xl:inline opacity-35 shrink-0 ${mutedText}`} aria-hidden="true">
                    ·
                  </span>
                  <span
                    className={`hidden 2xl:inline text-xs font-mono tabular-nums whitespace-nowrap shrink-0 ${mutedText}`}
                  >
                    {activeUnit.numGroups} Grup · {totalPersonnelCount} Personel
                  </span>
                </>
              )}
            </div>
          </div>

          {/* Right: Live Clock + Contextual Primary Action */}
          <div className="flex items-center gap-2.5 shrink-0">
            <span
              className={`hidden xl:inline-flex items-center gap-1.5 text-xs font-mono tabular-nums whitespace-nowrap ${mutedText}`}
            >
              <span>{trDateFormatter(dutyQueryDate)}</span>
              <span aria-hidden="true">·</span>
              <span>{dutyQueryTime}</span>
            </span>

            {activeView === 'roster' ? (
              <button
                type="button"
                onClick={onToggleDesktopLivePanel}
                className={`h-8 px-3 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  showDesktopLivePanel
                    ? 'bg-orange-600 border-orange-500 text-white'
                    : isLight
                    ? 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-700'
                    : 'bg-slate-900 hover:bg-slate-800 border-slate-700 text-slate-200'
                }`}
                title="Canlı Nöbet Durumu Şeridini Göster / Gizle"
              >
                <Clock className="w-3.5 h-3.5 shrink-0" />
                <span>Canlı Nöbet</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onSelectView('roster')}
                className="h-8 px-3.5 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 shrink-0" />
                <span>Nöbet Çizelgesi</span>
              </button>
            )}
          </div>
        </header>

        {/* MAIN CONTENT AREA */}
        <main className="flex-1 w-full min-h-0 flex flex-col overflow-hidden">{children}</main>

        {/* PERSISTENT MOBILE ADMIN BOTTOM BAR (< 768px) — Stays visible across Çizelge, Duyurular, and Yönetim */}
        <nav
          aria-label="Mobil Yönetim Gezinme Çubuğu"
          className={`md:hidden shrink-0 border-t px-2 pt-1.5 pb-[max(0.45rem,env(safe-area-inset-bottom))] select-none z-30 ${
            isLight
              ? 'bg-white/95 border-slate-200/95 shadow-[0_-4px_16px_-6px_rgba(15,23,42,0.08)]'
              : 'bg-[#0b111e]/95 border-slate-800/90 shadow-[0_-4px_20px_-6px_rgba(0,0,0,0.45)]'
          }`}
        >
          <div className="max-w-md mx-auto grid grid-cols-3 gap-1.5">
            {/* LEFT: Duyurular */}
            <button
              type="button"
              onClick={() => onSelectView('announcements')}
              aria-current={activeView === 'announcements' ? 'page' : undefined}
              className={`relative min-h-[50px] px-2 py-1.5 rounded-xl border flex flex-col items-center justify-center gap-1 transition cursor-pointer ${
                activeView === 'announcements'
                  ? 'bg-gradient-to-r from-orange-600 to-amber-500 border-orange-400/80 text-white shadow-xs'
                  : isLight
                  ? 'bg-slate-50 border-slate-200/90 text-slate-700 hover:bg-slate-100'
                  : 'bg-slate-900/90 border-slate-800 text-slate-300 hover:bg-slate-800'
              }`}
            >
              <Megaphone className="w-4 h-4 shrink-0" />
              <span className="text-[11px] font-extrabold leading-none">Duyurular</span>
              {activeAnnouncementsCount > 0 && (
                <span
                  className={`absolute top-1 right-1.5 min-w-[17px] h-[17px] px-1 rounded-full text-[9.5px] font-mono font-bold tabular-nums flex items-center justify-center leading-none ${
                    activeView === 'announcements'
                      ? 'bg-white text-orange-600'
                      : 'bg-amber-500 text-white'
                  }`}
                >
                  {activeAnnouncementsCount}
                </span>
              )}
            </button>

            {/* CENTER: Çizelge */}
            <button
              type="button"
              onClick={() => onSelectView('roster')}
              aria-current={activeView === 'roster' ? 'page' : undefined}
              className={`relative min-h-[50px] px-2 py-1.5 rounded-xl border flex flex-col items-center justify-center gap-1 transition cursor-pointer ${
                activeView === 'roster'
                  ? 'bg-gradient-to-r from-orange-600 to-amber-500 border-orange-400/80 text-white shadow-xs'
                  : isLight
                  ? 'bg-slate-50 border-slate-200/90 text-slate-700 hover:bg-slate-100'
                  : 'bg-slate-900/90 border-slate-800 text-slate-300 hover:bg-slate-800'
              }`}
            >
              <FileSpreadsheet className="w-4 h-4 shrink-0" />
              <span className="text-[11px] font-extrabold leading-none">Çizelge</span>
            </button>

            {/* RIGHT: Yönetim */}
            <button
              type="button"
              onClick={() => onSelectView('overview')}
              aria-current={
                activeView !== 'roster' && activeView !== 'announcements' ? 'page' : undefined
              }
              className={`relative min-h-[50px] px-2 py-1.5 rounded-xl border flex flex-col items-center justify-center gap-1 transition cursor-pointer ${
                activeView !== 'roster' && activeView !== 'announcements'
                  ? 'bg-gradient-to-r from-orange-600 to-amber-500 border-orange-400/80 text-white shadow-xs'
                  : isLight
                  ? 'bg-slate-50 border-slate-200/90 text-slate-700 hover:bg-slate-100'
                  : 'bg-slate-900/90 border-slate-800 text-slate-300 hover:bg-slate-800'
              }`}
            >
              <LayoutDashboard className="w-4 h-4 shrink-0" />
              <span className="text-[11px] font-extrabold leading-none">Yönetim</span>
              {pendingLeaveRequestsCount > 0 && (
                <span
                  className={`absolute top-1 right-1.5 min-w-[17px] h-[17px] px-1 rounded-full text-[9.5px] font-mono font-bold tabular-nums flex items-center justify-center leading-none ${
                    activeView !== 'roster' && activeView !== 'announcements'
                      ? 'bg-white text-orange-600'
                      : 'bg-orange-600 text-white'
                  }`}
                >
                  {pendingLeaveRequestsCount}
                </span>
              )}
            </button>
          </div>
        </nav>
      </div>
    </div>
  );
};
