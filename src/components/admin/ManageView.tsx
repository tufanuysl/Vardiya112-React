import React from 'react';
import {
  Building2,
  CalendarClock,
  CalendarRange,
  DatabaseBackup,
  HeartPulse,
  Download,
  Eye,
  History,
  HandHelping,
  Megaphone,
  Scale,
  RefreshCw,
  ShieldCheck,
  SunMoon,
  UserCog,
  type LucideIcon,
} from 'lucide-react';
import type { AdminConsole, AdminPage } from '../BureauAdminModal';
import { isRootSuperAdminEmail } from '../../utils/adminPermissions';
import { parseAnnouncementMeta } from '../../services/institutionUnitService';
import { UpdateCenter } from '../updates/UpdateCenter';
import { AdminsPage } from './manage/AdminsPage';
import { AnnouncementsPage } from './manage/AnnouncementsPage';
import { FairnessPage } from './manage/FairnessPage';
import type { PageProps } from './manage/pages';
import { ShiftsPage } from './manage/ShiftsPage';
import { OpenShiftsPage } from './manage/OpenShiftsPage';
import { LeavePlansPage } from './manage/LeavePlansPage';
import { AppearancePage, BackupPage, canDownloadApp, DownloadPage, HistoryPage, SupersPage, VisibilityPage } from './manage/SmallPages';
import { UnitsPage } from './manage/UnitsPage';
import { PulsePage } from './manage/PulsePage';
import { isSaveBarShown, SaveBar } from './SaveBar';
import { Btn, Card, PageTitle, Row, SubPage, useWide } from './ui';

const UpdatesPage: React.FC<PageProps> = ({ c }) =>
  c.appUpdate ? <UpdateCenter isLight={c.isLight} appUpdate={c.appUpdate} onTriggerToast={c.onTriggerToast} /> : null;

interface Item {
  id: AdminPage;
  title: string;
  Icon: LucideIcon;
  value?: string;
  view: React.FC<PageProps>;
}

const sectionsFor = (c: AdminConsole): Array<{ title: string; items: Item[] }> => {
  const ui = c.uiContext;
  const live = c.activeUnitAnnouncements.filter((a) => !parseAnnouncementMeta(a).isGroupChange).length;
  const admins = new Set(c.allAuthorizedAdmins.map((a) => a.email)).size;
  const root = c.isSuperAdmin && isRootSuperAdminEmail(c.currentUser?.email);
  const list = (items: Array<Item | false | undefined>) => items.filter((i): i is Item => Boolean(i));
  return [
    {
      title: 'Kurum',
      items: list([
        ui.canManageInstitutions && { id: 'units', title: 'Birimler', Icon: Building2, value: `${c.allUnits.length} birim`, view: UnitsPage },
        ui.canManageSettings && { id: 'shifts', title: 'Vardiya düzeni', Icon: CalendarClock, value: c.activeUnit ? `${c.numGroups} ${c.isPersonBasedUnit ? 'sıra' : 'grup'}` : undefined, view: ShiftsPage },
        (ui.canManageSettings || ui.canViewHistory) && { id: 'fairness', title: 'Nöbet dağılımı', Icon: Scale, view: FairnessPage },
        ui.canManageSettings && { id: 'announcements', title: 'Duyurular', Icon: Megaphone, value: live ? `${live} yayında` : undefined, view: AnnouncementsPage },
      ]),
    },
    {
      title: 'Nöbet',
      items: list([
        ui.canManageSettings && { id: 'open_shifts', title: 'Açık nöbetler', Icon: HandHelping, view: OpenShiftsPage },
      ]),
    },
    {
      title: 'İzin',
      items: list([
        (ui.canManageSettings || ui.canViewHistory) && { id: 'leave_plans', title: 'İzin planları', Icon: CalendarRange, view: LeavePlansPage },
      ]),
    },
    {
      title: 'Yetkiler',
      items: list([
        ui.canManageAdmins && { id: 'admins', title: 'Yöneticiler', Icon: UserCog, value: c.isSuperAdmin && admins ? `${admins} kişi` : undefined, view: AdminsPage },
        root && { id: 'supers', title: 'Süper yöneticiler', Icon: ShieldCheck, view: SupersPage },
        c.isSuperAdmin && { id: 'visibility', title: 'Çizelgeyi kim görür', Icon: Eye, view: VisibilityPage },
      ]),
    },
    {
      title: 'Uygulama',
      items: list([
        c.isSuperAdmin && c.appUpdate && { id: 'updates', title: 'Güncelleme', Icon: RefreshCw, view: UpdatesPage },
        ui.canViewHistory && { id: 'security_data', title: 'İşlem geçmişi', Icon: History, view: HistoryPage },
        (ui.canManageSettings || ui.canViewHistory) && { id: 'pulse', title: 'Nabız anketi', Icon: HeartPulse, view: PulsePage },
        ui.canViewHistory && { id: 'backup', title: 'Yedek', Icon: DatabaseBackup, view: BackupPage },
        canDownloadApp() && { id: 'download', title: 'Uygulamayı indir', Icon: Download, view: DownloadPage },
        { id: 'app_settings', title: 'Görünüm ve çıkış', Icon: SunMoon, view: AppearancePage },
      ]),
    },
  ].filter((s) => s.items.length > 0) as Array<{ title: string; items: Item[] }>;
};

const GroupLabel: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <h2 className="px-1 text-[13px] leading-snug font-semibold text-ya-sub">{children}</h2>
);

export const ManageView: React.FC<{ c: AdminConsole }> = ({ c }) => {
  const wide = useWide();
  const sections = sectionsFor(c);
  const items = sections.flatMap((s) => s.items);
  const current = items.find((i) => i.id === c.page) || (wide ? items[0] : undefined);
  const View = current?.view;
  const title = c.isCreatingNewDraft && current?.id === 'units' ? 'Yeni birim' : c.unitEditing && current?.id === 'units' ? 'Birimi düzenle' : current?.title;

  if (!wide) {
    return (
      <>
        <PageTitle>Yönetim</PageTitle>
        {sections.map((s) => (
          <section key={s.title} aria-label={s.title} className="flex flex-col gap-1.5">
            <GroupLabel>{s.title}</GroupLabel>
            <Card>
              {s.items.map((i) => (
                <Row key={i.id} dense lead={<i.Icon className="w-5 h-5 shrink-0 text-ya-sub" strokeWidth={1.9} aria-hidden="true" />} title={i.title} right={i.value} onClick={() => c.navigateToSection(i.id)} />
              ))}
            </Card>
          </section>
        ))}
        {c.onSwitchToPersonnelMode && (
          <Btn big className="shrink-0" onClick={c.onSwitchToPersonnelMode}>
            Personel ekranına geç
          </Btn>
        )}
        {current && View && (
          <SubPage
            title={title}
            footer={isSaveBarShown(c) ? <SaveBar c={c} /> : undefined}
            onBack={() => (current.id === 'units' && c.unitEditing && !c.isCreatingNewDraft ? c.setUnitEditing(false) : c.navigateToSection('manage'))}
          >
            <View c={c} wide={false} />
          </SubPage>
        )}
      </>
    );
  }

  return (
    <div className="flex items-start gap-6 xl:gap-8">
      <nav aria-label="Yönetim bölümleri" className="w-[236px] xl:w-[264px] shrink-0 sticky top-0 flex flex-col">
        <h1 className="text-[28px] leading-tight font-bold tracking-[-0.02em] min-h-11 flex items-center">Yönetim</h1>
        {sections.map((s) => (
          <div key={s.title} className="pt-3.5 flex flex-col gap-1.5">
            <GroupLabel>{s.title}</GroupLabel>
            <Card className="p-1 flex flex-col">
              {s.items.map((i) => {
                const on = i.id === current?.id;
                return (
                  <button
                    key={i.id}
                    type="button"
                    aria-current={on ? 'page' : undefined}
                    onClick={() => c.navigateToSection(i.id)}
                    className={`px-2.5 min-h-11 rounded-[14px] flex items-center gap-2.5 text-left text-[15px] leading-tight transition cursor-pointer ${
                      on ? 'bg-ya-select font-bold' : 'font-medium hover:bg-ya-hover'
                    }`}
                  >
                    <i.Icon className={`w-[19px] h-[19px] shrink-0 ${on ? '' : 'text-ya-sub'}`} strokeWidth={1.9} aria-hidden="true" />
                    <span className="flex-1 min-w-0">{i.title}</span>
                    {i.value && <span className="text-[13px] font-normal text-ya-sub shrink-0">{i.value}</span>}
                  </button>
                );
              })}
            </Card>
          </div>
        ))}
      </nav>
      <section aria-label={title} className="flex-1 min-w-0 flex flex-col gap-4">
        <h2 className="text-[22px] font-bold tracking-[-0.01em] leading-tight min-h-11 flex items-center">{title}</h2>
        {View && <View c={c} wide />}
      </section>
    </div>
  );
};
