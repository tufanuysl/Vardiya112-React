import { RefreshCw } from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import {
  Bell,
  Building2,
  CalendarClock,
  ChevronRight,
  Download,
  Eye,
  FileSpreadsheet,
  History,
  LayoutDashboard,
  LogOut,
  Megaphone,
  Monitor,
  MoreHorizontal,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Repeat,
  Settings2,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import { AuthorizedAdminDoc, InstitutionUnitDoc } from '../types';
import { AdminSection } from './BureauAdminModal';
import { getInstitutionMeta } from '../services/institutionUnitService';
import { trDateFormatter } from '../shiftEngine';
import { isCapacitorNative, isDesktopAdminOnlyMode } from '../services/platform/platformService';
import { resolveAdminUiContext } from './AdminHierarchyAssignmentPanel';
import { DesktopBuildPanel } from './DesktopBuildPanel';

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
  | 'updates'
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
  /** Onay bekleyen hesaplar; yalnız ana yöneticide dolu gelir */
  pendingAccessCount?: number;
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
  canPreviewAdminPanels?: boolean;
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
  updates: 'Güncelleme Merkezi',
  app_settings: 'Uygulama Ayarları',
};

type NavGroupKey = 'operasyon' | 'yonetim' | 'sistem';

const NAV_GROUP_LABELS: Record<NavGroupKey, string> = {
  operasyon: 'Operasyon',
  yonetim: 'Yönetim',
  sistem: 'Sistem',
};

const getDisplayInitials = (name: string): string => {
  const parts = (name || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'YN';
  if (parts.length === 1) return parts[0].slice(0, 2).toLocaleUpperCase('tr-TR');
  return `${parts[0][0] || ''}${parts[parts.length - 1][0] || ''}`.toLocaleUpperCase('tr-TR');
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
  if (section === 'updates') return 'updates';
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
  pendingAccessCount = 0,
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
  canPreviewAdminPanels = false,
  onOpenPersonnelPanelPicker,
  onSwitchToPersonnelMode,
  onSignOut,
  children,
}) => {
  // Compact icon rail on tablet portrait & landscape (768–1279px), expanded sidebar on desktop (1280px+)
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 1280 : false
  );
  const [mobileMoreOpen, setMobileMoreOpen] = useState<boolean>(false);
  const [desktopBuildModalOpen, setDesktopBuildModalOpen] = useState<boolean>(false);

  // Keep sidebar ergonomic when rotating a tablet or crossing desktop threshold
  useEffect(() => {
    let lastWasDesktop = typeof window !== 'undefined' ? window.innerWidth >= 1280 : true;
    const handleResize = () => {
      const isDesktopNow = window.innerWidth >= 1280;
      if (isDesktopNow !== lastWasDesktop) {
        lastWasDesktop = isDesktopNow;
        setSidebarCollapsed(!isDesktopNow);
      }
      if (window.innerWidth >= 768) {
        setMobileMoreOpen(false);
      }
    };
    window.addEventListener('resize', handleResize);
    window.addEventListener('orientationchange', handleResize);
    return () => {
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('orientationchange', handleResize);
    };
  }, []);

  // Desktop keyboard shortcut: Ctrl+B / Cmd+B toggles sidebar rail; Escape closes mobile sheet
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && mobileMoreOpen) {
        setMobileMoreOpen(false);
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b') {
        const tag = (e.target as HTMLElement | null)?.tagName?.toLowerCase();
        if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
        e.preventDefault();
        setSidebarCollapsed((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [mobileMoreOpen]);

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
    group: NavGroupKey;
    icon: React.ReactNode;
    count?: number;
    highlight?: boolean;
  }> = useMemo(() => {
    const items: Array<{
      id: AdminWorkspaceView;
      label: string;
      group: NavGroupKey;
      icon: React.ReactNode;
      count?: number;
      highlight?: boolean;
    }> = [
      {
        id: 'overview',
        label: 'Yönetici Ana Ekranı',
        group: 'operasyon',
        icon: <LayoutDashboard className="w-[18px] h-[18px] shrink-0" />,
      },
      {
        id: 'roster',
        label: 'Nöbet Çizelgesi',
        group: 'operasyon',
        icon: <FileSpreadsheet className="w-[18px] h-[18px] shrink-0" />,
      },
    ];

    if (uiContext.canManageLeaveAndSwaps) {
      items.push({
        id: 'operations',
        label: 'İzin ve Becayiş Onayları',
        group: 'operasyon',
        icon: <Repeat className="w-[18px] h-[18px] shrink-0" />,
        count: pendingLeaveRequestsCount > 0 ? pendingLeaveRequestsCount : undefined,
        highlight: pendingLeaveRequestsCount > 0,
      });
    }
    if (uiContext.canManageSettings) {
      items.push({
        id: 'announcements',
        label: 'Duyurular',
        group: 'operasyon',
        icon: <Megaphone className="w-[18px] h-[18px] shrink-0" />,
        count: activeAnnouncementsCount > 0 ? activeAnnouncementsCount : undefined,
      });
    }
    if (uiContext.canManageInstitutions) {
      items.push({
        id: 'units',
        label: 'Kurum Yönetimi',
        group: 'yonetim',
        icon: <Building2 className="w-[18px] h-[18px] shrink-0" />,
        count: allUnits.length > 0 ? allUnits.length : undefined,
      });
    }
    if (uiContext.canManagePersonnelAndGroups) {
      items.push({
        id: 'staff',
        label: 'Personel ve Nöbet Grupları',
        group: 'yonetim',
        icon: <Users className="w-[18px] h-[18px] shrink-0" />,
        count: pendingAccessCount > 0 ? pendingAccessCount : undefined,
        highlight: pendingAccessCount > 0,
      });
    }
    if (uiContext.canManageAdmins) {
      items.push({
        id: 'admins',
        label: 'Yönetici Atamaları',
        group: 'yonetim',
        icon: <ShieldCheck className="w-[18px] h-[18px] shrink-0" />,
      });
    }
    if (uiContext.canManageSettings) {
      items.push({
        id: 'shifts',
        label: 'Kurum Ayarları',
        group: 'yonetim',
        icon: <CalendarClock className="w-[18px] h-[18px] shrink-0" />,
      });
    }
    if (uiContext.canViewHistory) {
      items.push({
        id: 'security_data',
        label: 'Yetki ve İşlem Geçmişi',
        group: 'sistem',
        icon: <History className="w-[18px] h-[18px] shrink-0" />,
      });
    }
    if (uiContext.isSuperAdmin) items.push({
      id: 'updates', label: 'Güncelleme Merkezi', group: 'sistem',
      icon: <RefreshCw className="w-[18px] h-[18px] shrink-0" />,
    });
    items.push({
      id: 'app_settings',
      label: 'Uygulama Ayarları',
      group: 'sistem',
      icon: <Settings2 className="w-[18px] h-[18px] shrink-0" />,
    });

    return items;
  }, [uiContext, allUnits.length, pendingLeaveRequestsCount, pendingAccessCount, activeAnnouncementsCount]);

  const groupedNavSections = useMemo(() => {
    const order: NavGroupKey[] = ['operasyon', 'yonetim', 'sistem'];
    return order
      .map((key) => ({
        key,
        label: NAV_GROUP_LABELS[key],
        items: navItems.filter((item) => item.group === key),
      }))
      .filter((section) => section.items.length > 0);
  }, [navItems]);

  const adminInitials = useMemo(() => getDisplayInitials(adminDisplayName), [adminDisplayName]);

  // Mobile 5-slot primary tabs (matches the 4 buttons rendered in the bottom nav bar)
  const mobilePrimaryViews = useMemo(() => {
    const primary: AdminWorkspaceView[] = ['overview', 'roster'];
    primary.push(uiContext.canManageLeaveAndSwaps ? 'operations' : 'announcements');
    primary.push(uiContext.canManagePersonnelAndGroups ? 'staff' : 'app_settings');
    return primary;
  }, [uiContext.canManageLeaveAndSwaps, uiContext.canManagePersonnelAndGroups]);

  const mobileMoreNavItems = useMemo(
    () => navItems.filter((item) => !mobilePrimaryViews.includes(item.id)),
    [navItems, mobilePrimaryViews]
  );

  const isMobileMoreActive =
    mobileMoreOpen || !mobilePrimaryViews.includes(activeView);

  const mobileMoreBadgeCount = useMemo(() => {
    let total = 0;
    if (!mobilePrimaryViews.includes('operations') && uiContext.canManageLeaveAndSwaps) {
      total += pendingLeaveRequestsCount;
    }
    if (!mobilePrimaryViews.includes('announcements') && uiContext.canManageSettings) {
      total += activeAnnouncementsCount;
    }
    return total;
  }, [
    mobilePrimaryViews,
    uiContext.canManageLeaveAndSwaps,
    uiContext.canManageSettings,
    pendingLeaveRequestsCount,
    activeAnnouncementsCount,
  ]);

  const shellCanvas = isLight ? 'bg-[#F8FAFC] text-slate-900' : 'bg-[#090D16] text-slate-100';
  const sidebarSurface = isLight
    ? 'bg-white border-slate-200 text-slate-900'
    : 'bg-[#0C1220] border-slate-800/90 text-slate-100';
  const topBarSurface = isLight
    ? 'bg-white/95 border-slate-200 text-slate-900'
    : 'bg-[#0C1220]/95 border-slate-800/90 text-slate-100';
  const borderHairline = isLight ? 'border-slate-200' : 'border-slate-800/85';
  const mutedText = isLight ? 'text-slate-500' : 'text-slate-400';

  const handleMobileNavigate = (view: AdminWorkspaceView) => {
    setMobileMoreOpen(false);
    onSelectView(view);
  };

  return (
    <div className={`flex-1 w-full min-h-0 flex overflow-hidden relative z-10 ${shellCanvas}`}>
      {/* DESKTOP & TABLET PERSISTENT LEFT SIDEBAR (md: >= 768px) */}
      <aside
        aria-label="Yönetici Gezinme Menüsü"
        className={`hidden md:flex flex-col shrink-0 border-r transition-[width] duration-200 ease-out select-none ${sidebarSurface} ${
          sidebarCollapsed ? 'w-[72px]' : 'w-[256px] xl:w-[264px]'
        }`}
      >
        {/* Brand & Active Institution Selector */}
        <div
          className={`border-b shrink-0 ${borderHairline} ${
            sidebarCollapsed ? 'p-3 flex flex-col items-center gap-2.5' : 'px-4 py-3.5 space-y-3'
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
              className="flex items-center gap-2.5 min-w-0 text-left cursor-pointer rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
              title="Vardiya 112 · Yönetim Paneli"
            >
              <div className="w-9 h-9 rounded-xl bg-rose-600 text-white font-display font-extrabold text-xs tracking-tight flex items-center justify-center shrink-0">
                112
              </div>
              {!sidebarCollapsed && (
                <div className="min-w-0">
                  <div className="font-display text-sm font-bold tracking-tight truncate leading-tight">
                    Vardiya 112
                  </div>
                  <div className={`text-[11px] font-medium truncate ${mutedText}`}>
                    Yönetim Paneli
                  </div>
                </div>
              )}
            </button>

            {!sidebarCollapsed && uiContext.canManageInstitutions && (
              <button
                type="button"
                onClick={onRequestNewUnit}
                className="h-8 px-2.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer shrink-0 whitespace-nowrap"
                title="Yeni Kurum Oluştur"
              >
                <Plus className="w-3.5 h-3.5 shrink-0" />
                <span>Yeni</span>
              </button>
            )}
          </div>

          {!sidebarCollapsed ? (
            <div className="space-y-1">
              <div
                className={`text-[10px] font-bold uppercase tracking-wider px-0.5 ${mutedText}`}
              >
                Aktif Kurum
              </div>
              <div className="relative">
                <Building2
                  className={`w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none ${
                    isLight ? 'text-rose-600' : 'text-rose-400'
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
                      ? 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-900 focus:border-rose-500'
                      : 'bg-[#090D16] hover:bg-slate-900 border-slate-800 text-slate-100 focus:border-rose-500'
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
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setSidebarCollapsed(false)}
              className={`w-10 h-10 rounded-xl border flex items-center justify-center transition-colors cursor-pointer ${
                isLight
                  ? 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-rose-600'
                  : 'bg-[#090D16] hover:bg-slate-800 border-slate-800 text-rose-400'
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

        {/* Grouped Navigation Links */}
        <nav
          aria-label="Ana Yönetim Ekranları"
          className={`flex-1 overflow-y-auto ${
            sidebarCollapsed ? 'p-2.5 space-y-2' : 'px-3 py-3 space-y-4'
          }`}
        >
          {groupedNavSections.map((section, sectionIndex) => (
            <div key={section.key} className="space-y-1">
              {!sidebarCollapsed ? (
                <div
                  className={`px-2.5 pb-1 text-[10px] font-bold uppercase tracking-wider ${
                    isLight ? 'text-slate-400' : 'text-slate-500'
                  }`}
                >
                  {section.label}
                </div>
              ) : (
                sectionIndex > 0 && <div className={`mx-2 my-1.5 border-t ${borderHairline}`} />
              )}

              {section.items.map((item) => {
                const isActive = activeView === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onSelectView(item.id)}
                    title={item.label}
                    aria-current={isActive ? 'page' : undefined}
                    className={`relative w-full min-h-[40px] rounded-xl text-[13px] font-medium flex items-center transition-colors cursor-pointer border ${
                      sidebarCollapsed ? 'justify-center px-0' : 'justify-between gap-2 px-3'
                    } ${
                      isActive
                        ? isLight
                          ? 'bg-rose-50 border-rose-200/90 text-rose-700 font-semibold'
                          : 'bg-rose-500/15 border-rose-500/30 text-rose-200 font-semibold'
                        : isLight
                        ? 'border-transparent text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                        : 'border-transparent text-slate-400 hover:bg-slate-800/60 hover:text-slate-100'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={
                          isActive
                            ? isLight
                              ? 'text-rose-600'
                              : 'text-rose-400'
                            : mutedText
                        }
                      >
                        {item.icon}
                      </span>
                      {!sidebarCollapsed && (
                        <span className="truncate whitespace-nowrap">{item.label}</span>
                      )}
                    </span>

                    {!sidebarCollapsed && typeof item.count === 'number' && (
                      <span
                        className={`text-[11px] font-mono tabular-nums shrink-0 ${
                          item.highlight
                            ? 'min-w-[20px] h-5 px-1.5 rounded-md bg-rose-600 text-white font-bold inline-flex items-center justify-center'
                            : isActive
                            ? isLight
                              ? 'font-bold text-rose-600'
                              : 'font-bold text-rose-300'
                            : mutedText
                        }`}
                      >
                        {item.count}
                      </span>
                    )}

                    {sidebarCollapsed && item.highlight && typeof item.count === 'number' && (
                      <span className="absolute top-1 right-1 min-w-[16px] h-[16px] px-1 rounded-full bg-rose-600 text-white text-[9.5px] font-mono font-bold tabular-nums flex items-center justify-center leading-none">
                        {item.count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        {/* Footer Account & Session Actions */}
        <div
          className={`border-t shrink-0 ${borderHairline} ${
            sidebarCollapsed ? 'p-2.5 flex flex-col items-center gap-2' : 'p-3.5 space-y-2.5'
          }`}
        >
          {!sidebarCollapsed && (
            <div
              className={`flex items-center gap-2.5 p-2 rounded-xl border ${
                isLight
                  ? 'bg-slate-50 border-slate-200/80'
                  : 'bg-[#090D16]/80 border-slate-800/80'
              }`}
            >
              <div
                className={`w-9 h-9 rounded-full font-display font-bold text-xs flex items-center justify-center shrink-0 ${
                  isLight
                    ? 'bg-rose-100 text-rose-700'
                    : 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                }`}
              >
                {adminInitials}
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-xs font-bold truncate leading-tight">{adminDisplayName}</div>
                <div className={`text-[11px] font-medium truncate ${mutedText}`}>
                  {uiContext.tierMeta.label}
                </div>
                <div className={`text-[10px] truncate opacity-80 ${mutedText}`}>
                  {adminRoleLabel ? `${adminRoleLabel} · ` : ''}
                  {uiContext.activeScopeSummary}
                </div>
              </div>
              <button
                type="button"
                onClick={onSignOut}
                className={`w-8 h-8 rounded-lg border flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
                  isLight
                    ? 'bg-white hover:bg-rose-50 border-slate-200 hover:border-rose-200 text-slate-500 hover:text-rose-600'
                    : 'bg-slate-900 hover:bg-rose-950/60 border-slate-800 hover:border-rose-500/40 text-slate-400 hover:text-rose-400'
                }`}
                title="Oturumu Kapat"
                aria-label="Oturumu Kapat"
              >
                <LogOut className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {!isCapacitorNative() && !isDesktopAdminOnlyMode() && (
            <a
              href="/api/apk/download/Vardiya112.apk"
              download="Vardiya112.apk"
              title="Vardiya 112 Android APK İndir"
              className={`h-9 rounded-xl border text-[11px] font-semibold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                sidebarCollapsed ? 'w-10 px-0' : 'w-full px-3'
              } ${
                isLight
                  ? 'bg-emerald-50 hover:bg-emerald-100 border-emerald-200 text-emerald-700'
                  : 'bg-emerald-500/15 hover:bg-emerald-500/25 border-emerald-500/30 text-emerald-300'
              }`}
            >
              <Download className="w-3.5 h-3.5 shrink-0" />
              {!sidebarCollapsed && <span>Android APK İndir</span>}
            </a>
          )}

          {!isCapacitorNative() && uiContext.isSuperAdmin && (
            <button
              type="button"
              onClick={() => setDesktopBuildModalOpen(true)}
              title="Windows ve Linux Masaüstü Uygulaması Çıktısı Al"
              aria-label="Masaüstü Çıktı Al (Windows / Linux)"
              className={`h-9 rounded-xl border text-[11px] font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                sidebarCollapsed ? 'w-10 px-0' : 'w-full px-3'
              } ${
                isLight
                  ? 'bg-indigo-50 hover:bg-indigo-100 border-indigo-200 text-indigo-700'
                  : 'bg-indigo-500/15 hover:bg-indigo-500/25 border-indigo-500/35 text-indigo-300'
              }`}
            >
              <Monitor className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              {!sidebarCollapsed && <span>Masaüstü Çıktı Al</span>}
            </button>
          )}

          {onOpenPersonnelPanelPicker && (
            <button
              type="button"
              onClick={onOpenPersonnelPanelPicker}
              title={
                canPreviewAdminPanels
                  ? 'Yönetici ve Personel Panellerini Önizle'
                  : 'Personel Panellerini Görüntüle'
              }
              aria-label={
                canPreviewAdminPanels ? 'Panel Önizle' : 'Personel Panellerini Görüntüle'
              }
              className={`min-h-[40px] rounded-xl border text-[11px] font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                sidebarCollapsed ? 'w-10 px-0' : 'w-full px-3'
              } ${
                canPreviewAdminPanels
                  ? isLight
                    ? 'bg-amber-50 hover:bg-amber-100 border-amber-200 text-amber-800'
                    : 'bg-amber-500/15 hover:bg-amber-500/25 border-amber-500/35 text-amber-300'
                  : isLight
                  ? 'bg-sky-50 hover:bg-sky-100 border-sky-200 text-sky-700'
                  : 'bg-sky-500/15 hover:bg-sky-500/25 border-sky-500/35 text-sky-300'
              }`}
            >
              <Eye className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              {!sidebarCollapsed && (
                <span>{canPreviewAdminPanels ? 'Panel Önizle' : 'Personel Panelleri'}</span>
              )}
            </button>
          )}

          {onSwitchToPersonnelMode && (
            <button
              type="button"
              onClick={onSwitchToPersonnelMode}
              title="Personel Ekranına Geç"
              aria-label="Personel Ekranına Geç"
              className={`min-h-[40px] rounded-xl border text-[11px] font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                sidebarCollapsed ? 'w-10 px-0' : 'w-full px-3'
              } ${
                isLight
                  ? 'bg-white hover:bg-slate-100 border-slate-200 text-slate-700'
                  : 'bg-slate-900 hover:bg-slate-800 border-slate-800 text-slate-200'
              }`}
            >
              <Users className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              {!sidebarCollapsed && <span>Personel Ekranına Geç</span>}
            </button>
          )}

          {sidebarCollapsed && (
            <button
              type="button"
              onClick={onSignOut}
              className={`w-10 h-10 rounded-xl border flex items-center justify-center transition-colors cursor-pointer ${
                isLight
                  ? 'bg-rose-50 hover:bg-rose-100 border-rose-200 text-rose-600'
                  : 'bg-rose-950/40 hover:bg-rose-900/50 border-rose-500/30 text-rose-400'
              }`}
              title="Oturumu Kapat"
              aria-label="Oturumu Kapat"
            >
              <LogOut className="w-4 h-4 shrink-0" />
            </button>
          )}
        </div>
      </aside>

      {/* RIGHT WORKSPACE VIEWPORT (Top Context Bar + Active Screen + Mobile Bottom Nav) */}
      <div className="flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden">
        {/* DESKTOP & TABLET CONTEXTUAL TOP BAR */}
        <header
          className={`hidden md:flex items-center justify-between gap-3 h-14 px-4 xl:px-6 border-b shrink-0 select-none overflow-hidden ${topBarSurface}`}
        >
          {/* Left: Collapse Toggle + Breadcrumb + Quiet Inline Unit Metadata */}
          <div className="flex items-center gap-3 min-w-0 flex-1 overflow-hidden">
            <button
              type="button"
              onClick={() => setSidebarCollapsed((prev) => !prev)}
              className={`w-9 h-9 rounded-xl border flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
                isLight
                  ? 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-600'
                  : 'bg-[#090D16] hover:bg-slate-800 border-slate-800 text-slate-300'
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
                className={`hidden lg:inline font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${mutedText} hover:text-rose-500`}
              >
                Yönetim Merkezi
              </button>
              <span
                className={`hidden lg:inline opacity-40 shrink-0 ${mutedText}`}
                aria-hidden="true"
              >
                /
              </span>
              <span className="font-display font-bold truncate shrink-0 max-w-[200px] sm:max-w-[260px]">
                {VIEW_LABELS[activeView]}
              </span>

              {activeUnit && (
                <>
                  <span
                    className={`hidden xl:inline opacity-35 shrink-0 ${mutedText}`}
                    aria-hidden="true"
                  >
                    ·
                  </span>
                  <span
                    className={`hidden xl:inline truncate min-w-0 text-xs font-medium ${mutedText}`}
                    title={`${activeUnit.name} (${activeUnit.city})`}
                  >
                    {activeUnit.name}
                  </span>
                  <span
                    className={`hidden 2xl:inline opacity-35 shrink-0 ${mutedText}`}
                    aria-hidden="true"
                  >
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

          {/* Right: Live Mono Clock + Notification Shortcut + Contextual Primary Action */}
          <div className="flex items-center gap-2.5 shrink-0">
            <span
              className={`hidden xl:inline-flex items-center gap-1.5 text-xs font-mono tabular-nums whitespace-nowrap px-2.5 py-1.5 rounded-lg border ${
                isLight
                  ? 'bg-slate-50 border-slate-200/80 text-slate-600'
                  : 'bg-[#090D16] border-slate-800 text-slate-300'
              }`}
            >
              <span>{trDateFormatter(dutyQueryDate)}</span>
              <span className="opacity-40" aria-hidden="true">
                ·
              </span>
              <span className={isLight ? 'font-bold text-slate-900' : 'font-bold text-slate-100'}>
                {dutyQueryTime}
              </span>
            </span>

            {uiContext.canManageLeaveAndSwaps && (
              <button
                type="button"
                onClick={() => onSelectView('operations')}
                className={`relative w-9 h-9 rounded-xl border flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
                  activeView === 'operations'
                    ? isLight
                      ? 'bg-rose-50 border-rose-200 text-rose-600'
                      : 'bg-rose-500/15 border-rose-500/35 text-rose-300'
                    : isLight
                    ? 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-600'
                    : 'bg-[#090D16] hover:bg-slate-800 border-slate-800 text-slate-300'
                }`}
                title={
                  pendingLeaveRequestsCount > 0
                    ? `${pendingLeaveRequestsCount} bekleyen izin/becayiş talebi`
                    : 'İzin ve Becayiş Onayları'
                }
                aria-label="İzin ve Becayiş Onayları"
              >
                <Bell className="w-4 h-4" />
                {pendingLeaveRequestsCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[17px] h-[17px] px-1 rounded-full bg-rose-600 text-white text-[9.5px] font-mono font-bold tabular-nums flex items-center justify-center leading-none">
                    {pendingLeaveRequestsCount}
                  </span>
                )}
              </button>
            )}

            {activeView === 'roster' ? (
              <button
                type="button"
                onClick={onToggleDesktopLivePanel}
                className={`h-9 px-3.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  showDesktopLivePanel
                    ? isLight
                      ? 'bg-emerald-50 border-emerald-300 text-emerald-700'
                      : 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                    : isLight
                    ? 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-700'
                    : 'bg-[#090D16] hover:bg-slate-800 border-slate-800 text-slate-200'
                }`}
                title="Canlı Nöbet Durumu Şeridini Göster / Gizle"
              >
                <span
                  className={`w-2 h-2 rounded-full shrink-0 ${
                    showDesktopLivePanel ? 'bg-emerald-500' : 'bg-slate-400'
                  }`}
                />
                <span>Canlı Durum</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onSelectView('roster')}
                className="h-9 px-3.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 shrink-0" />
                <span>Nöbet Çizelgesi</span>
              </button>
            )}
          </div>
        </header>

        {/* MAIN CONTENT AREA */}
        <main className="flex-1 w-full min-h-0 flex flex-col overflow-hidden">{children}</main>

        {/* PERSISTENT MOBILE ADMIN BOTTOM BAR (< 768px) */}
        <nav
          aria-label="Mobil Yönetim Gezinme Çubuğu"
          className={`md:hidden shrink-0 border-t px-1 pt-1 pb-[max(0.35rem,env(safe-area-inset-bottom))] select-none z-30 ${
            isLight
              ? 'bg-white/95 border-slate-200 shadow-[0_-4px_16px_-6px_rgba(15,23,42,0.08)]'
              : 'bg-[#0C1220]/95 border-slate-800/90 shadow-[0_-4px_20px_-6px_rgba(0,0,0,0.45)]'
          }`}
        >
          <div className="max-w-lg mx-auto grid grid-cols-5 gap-0.5">
            {/* 1. Ana Ekran */}
            <button
              type="button"
              onClick={() => handleMobileNavigate('overview')}
              aria-current={activeView === 'overview' && !mobileMoreOpen ? 'page' : undefined}
              className={`relative min-h-[44px] px-1 py-1 rounded-xl flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
                activeView === 'overview' && !mobileMoreOpen
                  ? isLight
                    ? 'bg-rose-50 text-rose-600 font-bold'
                    : 'bg-rose-500/15 text-rose-400 font-bold'
                  : isLight
                  ? 'text-slate-500 hover:bg-slate-100'
                  : 'text-slate-400 hover:bg-slate-800/60'
              }`}
            >
              <LayoutDashboard className="w-[17px] h-[17px] shrink-0" />
              <span className="text-[10px] leading-none truncate max-w-full">Ana Ekran</span>
            </button>

            {/* 2. Çizelge */}
            <button
              type="button"
              onClick={() => handleMobileNavigate('roster')}
              aria-current={activeView === 'roster' && !mobileMoreOpen ? 'page' : undefined}
              className={`relative min-h-[44px] px-1 py-1 rounded-xl flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
                activeView === 'roster' && !mobileMoreOpen
                  ? isLight
                    ? 'bg-rose-50 text-rose-600 font-bold'
                    : 'bg-rose-500/15 text-rose-400 font-bold'
                  : isLight
                  ? 'text-slate-500 hover:bg-slate-100'
                  : 'text-slate-400 hover:bg-slate-800/60'
              }`}
            >
              <FileSpreadsheet className="w-[17px] h-[17px] shrink-0" />
              <span className="text-[10px] leading-none truncate max-w-full">Çizelge</span>
            </button>

            {/* 3. Onaylar (or Duyurular if no leave/swap permission) */}
            {uiContext.canManageLeaveAndSwaps ? (
              <button
                type="button"
                onClick={() => handleMobileNavigate('operations')}
                aria-current={activeView === 'operations' && !mobileMoreOpen ? 'page' : undefined}
                className={`relative min-h-[44px] px-1 py-1 rounded-xl flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
                  activeView === 'operations' && !mobileMoreOpen
                    ? isLight
                      ? 'bg-rose-50 text-rose-600 font-bold'
                      : 'bg-rose-500/15 text-rose-400 font-bold'
                    : isLight
                    ? 'text-slate-500 hover:bg-slate-100'
                    : 'text-slate-400 hover:bg-slate-800/60'
                }`}
              >
                <Repeat className="w-[17px] h-[17px] shrink-0" />
                <span className="text-[10px] leading-none truncate max-w-full">Onaylar</span>
                {pendingLeaveRequestsCount > 0 && (
                  <span className="absolute top-0.5 right-1.5 min-w-[15px] h-[15px] px-1 rounded-full bg-rose-600 text-white text-[9px] font-mono font-bold tabular-nums flex items-center justify-center leading-none">
                    {pendingLeaveRequestsCount}
                  </span>
                )}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => handleMobileNavigate('announcements')}
                aria-current={
                  activeView === 'announcements' && !mobileMoreOpen ? 'page' : undefined
                }
                className={`relative min-h-[44px] px-1 py-1 rounded-xl flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
                  activeView === 'announcements' && !mobileMoreOpen
                    ? isLight
                      ? 'bg-rose-50 text-rose-600 font-bold'
                      : 'bg-rose-500/15 text-rose-400 font-bold'
                    : isLight
                    ? 'text-slate-500 hover:bg-slate-100'
                    : 'text-slate-400 hover:bg-slate-800/60'
                }`}
              >
                <Megaphone className="w-[17px] h-[17px] shrink-0" />
                <span className="text-[10px] leading-none truncate max-w-full">Duyurular</span>
                {activeAnnouncementsCount > 0 && (
                  <span className="absolute top-0.5 right-1.5 min-w-[15px] h-[15px] px-1 rounded-full bg-rose-600 text-white text-[9px] font-mono font-bold tabular-nums flex items-center justify-center leading-none">
                    {activeAnnouncementsCount}
                  </span>
                )}
              </button>
            )}

            {/* 4. Personel (or Ayarlar fallback) */}
            {uiContext.canManagePersonnelAndGroups ? (
              <button
                type="button"
                onClick={() => handleMobileNavigate('staff')}
                aria-current={activeView === 'staff' && !mobileMoreOpen ? 'page' : undefined}
                className={`relative min-h-[44px] px-1 py-1 rounded-xl flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
                  activeView === 'staff' && !mobileMoreOpen
                    ? isLight
                      ? 'bg-rose-50 text-rose-600 font-bold'
                      : 'bg-rose-500/15 text-rose-400 font-bold'
                    : isLight
                    ? 'text-slate-500 hover:bg-slate-100'
                    : 'text-slate-400 hover:bg-slate-800/60'
                }`}
              >
                <Users className="w-[17px] h-[17px] shrink-0" />
                <span className="text-[10px] leading-none truncate max-w-full">Personel</span>
                {pendingAccessCount > 0 && (
                  <span className="absolute top-0.5 right-1.5 min-w-[15px] h-[15px] px-1 rounded-full bg-rose-600 text-white text-[9px] font-mono font-bold tabular-nums flex items-center justify-center leading-none">
                    {pendingAccessCount}
                  </span>
                )}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => handleMobileNavigate('app_settings')}
                aria-current={
                  activeView === 'app_settings' && !mobileMoreOpen ? 'page' : undefined
                }
                className={`relative min-h-[44px] px-1 py-1 rounded-xl flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
                  activeView === 'app_settings' && !mobileMoreOpen
                    ? isLight
                      ? 'bg-rose-50 text-rose-600 font-bold'
                      : 'bg-rose-500/15 text-rose-400 font-bold'
                    : isLight
                    ? 'text-slate-500 hover:bg-slate-100'
                    : 'text-slate-400 hover:bg-slate-800/60'
                }`}
              >
                <Settings2 className="w-[17px] h-[17px] shrink-0" />
                <span className="text-[10px] leading-none truncate max-w-full">Ayarlar</span>
              </button>
            )}

            {/* 5. Daha fazla */}
            <button
              type="button"
              onClick={() => setMobileMoreOpen((prev) => !prev)}
              aria-expanded={mobileMoreOpen}
              aria-label="Daha fazla menü öğesi"
              className={`relative min-h-[44px] px-1 py-1 rounded-xl flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
                isMobileMoreActive
                  ? isLight
                    ? 'bg-rose-50 text-rose-600 font-bold'
                    : 'bg-rose-500/15 text-rose-400 font-bold'
                  : isLight
                  ? 'text-slate-500 hover:bg-slate-100'
                  : 'text-slate-400 hover:bg-slate-800/60'
              }`}
            >
              <MoreHorizontal className="w-[17px] h-[17px] shrink-0" />
              <span className="text-[10px] leading-none truncate max-w-full">Daha fazla</span>
              {mobileMoreBadgeCount > 0 && (
                <span className="absolute top-0.5 right-1.5 min-w-[15px] h-[15px] px-1 rounded-full bg-rose-600 text-white text-[9px] font-mono font-bold tabular-nums flex items-center justify-center leading-none">
                  {mobileMoreBadgeCount}
                </span>
              )}
            </button>
          </div>
        </nav>
      </div>

      {/* MOBILE "DAHA FAZLA" SHEET (< 768px) */}
      {mobileMoreOpen && (
        <div
          className="md:hidden fixed inset-0 z-50 flex flex-col justify-end bg-slate-950/70 backdrop-blur-xs"
          onClick={() => setMobileMoreOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Yönetici Menüsü — Daha Fazla"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`w-full max-h-[86dvh] rounded-t-3xl border-t flex flex-col overflow-hidden ${
              isLight
                ? 'bg-[#F8FAFC] border-slate-200 text-slate-900'
                : 'bg-[#090D16] border-slate-800 text-slate-100'
            }`}
          >
            {/* Sheet Header */}
            <div
              className={`px-4 py-3.5 border-b flex items-center justify-between gap-2 shrink-0 ${borderHairline} ${
                isLight ? 'bg-white' : 'bg-[#0C1220]'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-lg bg-rose-600 text-white font-display font-extrabold text-xs flex items-center justify-center shrink-0">
                  112
                </div>
                <div className="min-w-0">
                  <div className="font-display text-sm font-bold leading-tight truncate">
                    Daha Fazla
                  </div>
                  <div className={`text-[11px] font-mono tabular-nums ${mutedText}`}>
                    {trDateFormatter(dutyQueryDate)} · {dutyQueryTime}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMobileMoreOpen(false)}
                className={`w-10 h-10 rounded-xl border flex items-center justify-center cursor-pointer ${
                  isLight
                    ? 'bg-slate-50 border-slate-200 text-slate-600'
                    : 'bg-slate-900 border-slate-800 text-slate-300'
                }`}
                aria-label="Menüyü Kapat"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Sheet Scrollable Content */}
            <div className="flex-1 overflow-y-auto p-4 space-y-4 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
              {/* Profile & Active Institution Card */}
              <div
                className={`p-3.5 rounded-2xl border space-y-3 ${
                  isLight ? 'bg-white border-slate-200' : 'bg-[#0F172A] border-slate-800'
                }`}
              >
                <div className="flex items-center gap-3">
                  <div
                    className={`w-11 h-11 rounded-full font-display font-bold text-sm flex items-center justify-center shrink-0 ${
                      isLight
                        ? 'bg-rose-100 text-rose-700'
                        : 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                    }`}
                  >
                    {adminInitials}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-bold truncate">{adminDisplayName}</div>
                    <div className={`text-xs font-medium truncate ${mutedText}`}>
                      {uiContext.tierMeta.label}
                      {adminRoleLabel ? ` · ${adminRoleLabel}` : ''}
                    </div>
                    <div className={`text-[11px] truncate opacity-80 ${mutedText}`}>
                      {uiContext.activeScopeSummary}
                    </div>
                  </div>
                </div>

                {/* Institution Switcher + New */}
                <div className="flex items-center gap-2">
                  <div className="relative flex-1 min-w-0">
                    <Building2
                      className={`w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none ${
                        isLight ? 'text-rose-600' : 'text-rose-400'
                      }`}
                    />
                    <select
                      aria-label="Aktif Kurum Seçimi"
                      value={activeUnit?.id || allUnits[0]?.id || ''}
                      onChange={(e) => {
                        const found = allUnits.find((u) => u.id === e.target.value) || null;
                        if (found) onSelectUnit(found);
                      }}
                      className={`w-full h-11 pl-9 pr-3 rounded-xl border text-xs font-semibold outline-none truncate cursor-pointer ${
                        isLight
                          ? 'bg-slate-50 border-slate-200 text-slate-900 focus:border-rose-500'
                          : 'bg-[#090D16] border-slate-800 text-slate-100 focus:border-rose-500'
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
                  {uiContext.canManageInstitutions && (
                    <button
                      type="button"
                      onClick={() => {
                        setMobileMoreOpen(false);
                        onRequestNewUnit();
                      }}
                      className="h-11 px-3.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Yeni</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Navigation List (Only views not already shown in the bottom bar) */}
              {mobileMoreNavItems.length > 0 && (
                <div
                  className={`rounded-2xl border divide-y overflow-hidden ${
                    isLight
                      ? 'bg-white border-slate-200 divide-slate-200/80'
                      : 'bg-[#0F172A] border-slate-800 divide-slate-800/80'
                  }`}
                >
                  {mobileMoreNavItems.map((item) => {
                    const isActive = activeView === item.id;
                    return (
                      <button
                        key={`mob-more-${item.id}`}
                        type="button"
                        onClick={() => handleMobileNavigate(item.id)}
                        className={`w-full min-h-[50px] px-4 py-2.5 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer ${
                          isActive
                            ? isLight
                              ? 'bg-rose-50 text-rose-700'
                              : 'bg-rose-500/15 text-rose-200'
                            : isLight
                            ? 'hover:bg-slate-50 text-slate-800'
                            : 'hover:bg-slate-800/50 text-slate-200'
                        }`}
                      >
                        <span className="flex items-center gap-3 min-w-0">
                          <span
                            className={
                              isActive
                                ? isLight
                                  ? 'text-rose-600'
                                  : 'text-rose-400'
                                : mutedText
                            }
                          >
                            {item.icon}
                          </span>
                          <span className="text-sm font-medium truncate">{item.label}</span>
                        </span>

                        <span className="flex items-center gap-2 shrink-0">
                          {typeof item.count === 'number' && (
                            <span
                              className={`text-xs font-mono tabular-nums ${
                                item.highlight
                                  ? 'min-w-[22px] h-5 px-1.5 rounded-md bg-rose-600 text-white font-bold inline-flex items-center justify-center'
                                  : mutedText
                              }`}
                            >
                              {item.count}
                            </span>
                          )}
                          <ChevronRight className={`w-4 h-4 ${mutedText}`} />
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Action Buttons */}
              <div className="space-y-2.5">
                {!isCapacitorNative() && !isDesktopAdminOnlyMode() && (
                  <a
                    href="/api/apk/download/Vardiya112.apk"
                    download="Vardiya112.apk"
                    className={`w-full min-h-[46px] px-4 rounded-xl border text-xs font-semibold flex items-center justify-center gap-2 transition-colors ${
                      isLight
                        ? 'bg-emerald-50 hover:bg-emerald-100 border-emerald-200 text-emerald-700'
                        : 'bg-emerald-500/15 hover:bg-emerald-500/25 border-emerald-500/30 text-emerald-300'
                    }`}
                  >
                    <Download className="w-4 h-4 shrink-0" />
                    <span>Android APK İndir</span>
                  </a>
                )}

                {!isCapacitorNative() && uiContext.isSuperAdmin && (
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMoreOpen(false);
                      setDesktopBuildModalOpen(true);
                    }}
                    className={`w-full min-h-[46px] px-4 rounded-xl border text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                      isLight
                        ? 'bg-indigo-50 hover:bg-indigo-100 border-indigo-200 text-indigo-700'
                        : 'bg-indigo-500/15 hover:bg-indigo-500/25 border-indigo-500/35 text-indigo-300'
                    }`}
                  >
                    <Monitor className="w-4 h-4 shrink-0" />
                    <span>Masaüstü Çıktı Al (Win / Linux)</span>
                  </button>
                )}

                {onOpenPersonnelPanelPicker && (
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMoreOpen(false);
                      onOpenPersonnelPanelPicker();
                    }}
                    className={`w-full min-h-[44px] px-4 rounded-xl border text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                      canPreviewAdminPanels
                        ? isLight
                          ? 'bg-amber-50 hover:bg-amber-100 border-amber-200 text-amber-800'
                          : 'bg-amber-500/15 hover:bg-amber-500/25 border-amber-500/35 text-amber-300'
                        : isLight
                        ? 'bg-sky-50 hover:bg-sky-100 border-sky-200 text-sky-700'
                        : 'bg-sky-500/15 hover:bg-sky-500/25 border-sky-500/35 text-sky-300'
                    }`}
                  >
                    <Eye className="w-4 h-4 shrink-0" />
                    <span>
                      {canPreviewAdminPanels
                        ? 'Yönetici & Personel Panellerini Önizle'
                        : 'Personel Panellerini Görüntüle'}
                    </span>
                  </button>
                )}

                {onSwitchToPersonnelMode && (
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMoreOpen(false);
                      onSwitchToPersonnelMode();
                    }}
                    className={`w-full min-h-[44px] px-4 rounded-xl border text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                      isLight
                        ? 'bg-white hover:bg-slate-100 border-slate-200 text-slate-800'
                        : 'bg-[#0F172A] hover:bg-slate-800 border-slate-800 text-slate-100'
                    }`}
                  >
                    <Users className="w-4 h-4 shrink-0" />
                    <span>Personel Ekranına Geç</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setMobileMoreOpen(false);
                    onSignOut();
                  }}
                  className={`w-full min-h-[46px] px-4 rounded-xl border text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                    isLight
                      ? 'bg-rose-50 hover:bg-rose-100 border-rose-200 text-rose-600'
                      : 'bg-rose-950/35 hover:bg-rose-900/50 border-rose-500/35 text-rose-400'
                  }`}
                >
                  <LogOut className="w-4 h-4 shrink-0" />
                  <span>Oturumu Kapat</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {desktopBuildModalOpen && uiContext.isSuperAdmin && (
        <DesktopBuildPanel
          mode="modal"
          isLight={isLight}
          onClose={() => setDesktopBuildModalOpen(false)}
        />
      )}
    </div>
  );
};
