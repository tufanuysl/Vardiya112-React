import React, { useEffect, useMemo, useState } from 'react';
import {
  CalendarDays,
  ChevronDown,
  CircleCheck,
  ExternalLink,
  House,
  PanelLeftClose,
  PanelLeftOpen,
  SlidersHorizontal,
  Users,
} from 'lucide-react';
import { AuthorizedAdminDoc, InstitutionUnitDoc } from '../types';
import type { AdminSection } from './BureauAdminModal';
import { getInstitutionMeta } from '../services/institutionUnitService';
import { resolveAdminUiContext } from './admin/adminScope';
import { UnitPicker } from './admin/UnitPicker';
import { requestLeave } from './admin/leaveGuard';
import { yaScope } from './admin/ui';

/** Yönetici panelinin sayfaları. İlk dördü menüde tek başına durur, gerisi Yönetim'in altındadır. */
export type AdminWorkspaceView =
  | 'overview'
  | 'roster'
  | 'operations'
  | 'staff'
  | 'manage'
  | 'units'
  | 'shifts'
  | 'announcements'
  | 'admins'
  | 'supers'
  | 'visibility'
  | 'updates'
  | 'security_data'
  | 'backup'
  | 'download'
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
  /** Onay bekleyen hesaplar; yalnız süper yöneticide dolu gelir */
  pendingAccessCount?: number;
  adminDisplayName: string;
  adminRoleLabel?: string;
  isSuperAdmin: boolean;
  myAdminDoc?: AuthorizedAdminDoc | null;
  userEmail?: string | null;
  userUid?: string | null;
  activeAssignmentId?: string | null;
  onSwitchToPersonnelMode?: () => void;
  children: React.ReactNode;
}

type MenuPage = 'overview' | 'roster' | 'operations' | 'staff' | 'manage';

const menuPageOf = (view: AdminWorkspaceView): MenuPage =>
  view === 'overview' || view === 'roster' || view === 'operations' || view === 'staff' ? view : 'manage';

export const mapAdminSectionToWorkspaceView = (section?: AdminSection): AdminWorkspaceView => {
  switch (section) {
    case 'units':
    case 'identity':
      return 'units';
    case 'staff':
    case 'personnel':
    case 'groups':
      return 'staff';
    case 'shifts':
    case 'shift_ref':
    case 'shift_system':
    case 'reference':
      return 'shifts';
    case 'operations':
    case 'records':
      return 'operations';
    case 'manage':
    case 'admins':
    case 'supers':
    case 'visibility':
    case 'announcements':
    case 'security_data':
    case 'backup':
    case 'download':
    case 'updates':
    case 'app_settings':
      return section;
    default:
      return 'overview';
  }
};

const CountBadge: React.FC<{ count: number; className?: string }> = ({ count, className = '' }) => (
  <span className={`h-[22px] min-w-[22px] px-1.5 rounded-full bg-ya-redbtn text-white text-xs font-bold grid place-items-center tabular-nums ${className}`}>
    {count > 99 ? '99+' : count}
  </span>
);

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
  adminDisplayName,
  adminRoleLabel,
  isSuperAdmin,
  myAdminDoc = null,
  userEmail = null,
  userUid = null,
  activeAssignmentId = null,
  onSwitchToPersonnelMode,
  children,
}) => {
  // 768–1279 arası (tablet, küçük pencere) dar menü, daha genişte yazılı menü
  const [collapsed, setCollapsed] = useState<boolean>(() => window.innerWidth < 1280);
  const [unitPickerOpen, setUnitPickerOpen] = useState(false);

  useEffect(() => {
    let wasDesktop = window.innerWidth >= 1280;
    const onResize = () => {
      const desktop = window.innerWidth >= 1280;
      if (desktop !== wasDesktop) {
        wasDesktop = desktop;
        setCollapsed(!desktop);
      }
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Ctrl+B / Cmd+B menüyü daraltıp açar
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== 'b') return;
      const tag = (e.target as HTMLElement | null)?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
      e.preventDefault();
      setCollapsed((prev) => !prev);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const uiContext = useMemo(
    () => resolveAdminUiContext({ isSuperAdmin, userEmail, userUid, myAdminDoc, activeUnit, allUnits, activeAssignmentId }),
    [isSuperAdmin, userEmail, userUid, myAdminDoc, activeUnit, allUnits, activeAssignmentId]
  );

  const activePage = menuPageOf(activeView);
  const menu = (
    [
      { id: 'overview', label: 'Bugün', Icon: House, count: 0, show: true },
      { id: 'roster', label: 'Çizelge', Icon: CalendarDays, count: 0, show: true },
      { id: 'operations', label: 'Onaylar', Icon: CircleCheck, count: pendingLeaveRequestsCount, show: uiContext.canManageLeaveAndSwaps },
      { id: 'staff', label: 'Personel', Icon: Users, count: pendingAccessCount, show: uiContext.canManagePersonnelAndGroups },
      { id: 'manage', label: 'Yönetim', Icon: SlidersHorizontal, count: 0, show: true },
    ] as const
  ).filter((item) => item.show);

  const go = (id: MenuPage) => {
    if (id === activePage && id !== 'manage') return;
    // Düzenlenen birim yalnız Çizelge'ye geçince kapanır; öteki sayfalar aynı taslağı gösterir.
    if (id === 'roster') requestLeave(() => onSelectView(id));
    else onSelectView(id);
  };

  const unitTitle = activeUnit?.name || 'Birim seç';
  const unitNote = activeUnit ? `${getInstitutionMeta(activeUnit.institutionType).shortLabel}, ${activeUnit.city}` : `${allUnits.length} birim`;

  return (
    <div
      className={`${yaScope(isLight)} flex-1 w-full min-h-0 flex flex-col md:flex-row overflow-hidden relative z-10 bg-ya-bg text-ya-ink`}
    >
      <aside
        aria-label="Yönetici menüsü"
        className={`hidden md:flex flex-col shrink-0 bg-ya-card border-r border-ya-line select-none ${
          collapsed ? 'w-[76px] px-3 py-5 items-center' : 'w-[236px] px-3.5 pt-5 pb-4'
        }`}
      >
        <button
          type="button"
          onClick={() => setUnitPickerOpen(true)}
          aria-label={`Birim değiştir. Açık olan: ${unitTitle}`}
          title={collapsed ? unitTitle : undefined}
          className={`min-h-[52px] rounded-[13px] border border-ya-line hover:bg-ya-hover transition cursor-pointer flex items-center text-left ${
            collapsed ? 'w-[52px] justify-center' : 'w-full px-3.5 py-1.5 gap-2'
          }`}
        >
          {!collapsed && (
            <span className="flex-1 min-w-0">
              <span className="block text-[15px] font-bold leading-tight line-clamp-2">{unitTitle}</span>
              <span className="block text-[13px] leading-snug text-ya-sub truncate">{unitNote}</span>
            </span>
          )}
          <ChevronDown className="w-[18px] h-[18px] shrink-0 text-ya-sub" aria-hidden="true" />
        </button>

        <nav aria-label="Sayfalar" className="mt-[18px] w-full flex-1 min-h-0 overflow-y-auto flex flex-col gap-1">
          {menu.map(({ id, label, Icon, count }) => {
            const on = id === activePage;
            return (
              <button
                key={id}
                type="button"
                onClick={() => go(id)}
                aria-current={on ? 'page' : undefined}
                aria-label={count > 0 ? `${label}, ${count} bekleyen` : label}
                title={collapsed ? label : undefined}
                className={`relative min-h-[46px] shrink-0 rounded-[13px] flex items-center transition cursor-pointer text-[15px] ${
                  collapsed ? 'w-[52px] justify-center' : 'w-full px-3.5 gap-3.5'
                } ${on ? 'bg-ya-pill text-ya-pillink font-bold' : 'font-medium hover:bg-ya-hover'}`}
              >
                <Icon className="w-[21px] h-[21px] shrink-0" strokeWidth={1.9} aria-hidden="true" />
                {!collapsed && <span className="flex-1 text-left">{label}</span>}
                {count > 0 && <CountBadge count={count} className={collapsed ? 'absolute top-0 right-0 h-5 min-w-5 text-[11px]' : ''} />}
              </button>
            );
          })}
        </nav>

        <div className={`shrink-0 w-full pt-3 border-t border-ya-line flex flex-col gap-1 ${collapsed ? 'items-center' : ''}`}>
          <div className={`flex items-center gap-2 ${collapsed ? '' : 'pl-3.5'}`}>
            {!collapsed && (
              <span className="flex-1 min-w-0">
                <span className="block text-[15px] font-semibold leading-tight truncate">{adminDisplayName}</span>
                {adminRoleLabel && <span className="block text-[13px] leading-snug text-ya-sub truncate">{adminRoleLabel}</span>}
              </span>
            )}
            <button
              type="button"
              onClick={() => setCollapsed((v) => !v)}
              aria-label={collapsed ? 'Menüyü genişlet' : 'Menüyü daralt'}
              title={`${collapsed ? 'Menüyü genişlet' : 'Menüyü daralt'} (Ctrl+B)`}
              className="w-11 h-11 rounded-xl grid place-items-center shrink-0 text-ya-sub hover:bg-ya-hover hover:text-ya-ink transition cursor-pointer"
            >
              {collapsed ? <PanelLeftOpen className="w-5 h-5" aria-hidden="true" /> : <PanelLeftClose className="w-5 h-5" aria-hidden="true" />}
            </button>
          </div>
          {onSwitchToPersonnelMode && (
            <button
              type="button"
              onClick={() => requestLeave(onSwitchToPersonnelMode)}
              aria-label="Personel ekranına geç"
              title={collapsed ? 'Personel ekranına geç' : undefined}
              className={`min-h-11 rounded-xl flex items-center text-[15px] font-semibold hover:bg-ya-hover transition cursor-pointer ${
                collapsed ? 'w-11 justify-center' : 'w-full px-3.5 gap-2.5'
              }`}
            >
              <ExternalLink className="w-[19px] h-[19px] shrink-0" aria-hidden="true" />
              {!collapsed && <span className="whitespace-nowrap">Personel ekranına geç</span>}
            </button>
          )}
        </div>
      </aside>

      <div className="flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden">{children}</div>

      <nav
        aria-label="Sayfalar"
        className="md:hidden shrink-0 bg-ya-card border-t border-ya-line px-2 pt-2 pb-[calc(env(safe-area-inset-bottom,0px)+10px)] flex gap-0.5"
      >
        {menu.map(({ id, label, Icon, count }) => {
          const on = id === activePage;
          return (
            <button
              key={id}
              type="button"
              onClick={() => go(id)}
              aria-current={on ? 'page' : undefined}
              aria-label={count > 0 ? `${label}, ${count} bekleyen` : label}
              className={`relative flex-1 min-w-0 min-h-14 rounded-2xl flex flex-col items-center justify-center gap-1 cursor-pointer transition ${
                on ? 'bg-ya-pill text-ya-pillink font-bold' : 'font-medium text-ya-sub'
              }`}
            >
              <span className="relative">
                <Icon className="w-[22px] h-[22px]" strokeWidth={1.9} aria-hidden="true" />
                {count > 0 && <CountBadge count={count} className="absolute -top-2 left-3.5 !h-[18px] !min-w-[18px] !px-1 !text-[11px]" />}
              </span>
              <span className="text-xs leading-none">{label}</span>
            </button>
          );
        })}
      </nav>

      {unitPickerOpen && (
        <UnitPicker
          isLight={isLight}
          units={allUnits}
          activeUnit={activeUnit}
          onSelect={onSelectUnit}
          onAdd={uiContext.canManageInstitutions ? onRequestNewUnit : undefined}
          onClose={() => setUnitPickerOpen(false)}
        />
      )}
    </div>
  );
};
