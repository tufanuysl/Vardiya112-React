import React from 'react';
import {
  Building2,
  CalendarClock,
  CalendarRange,
  DatabaseBackup,
  ClipboardList,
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
import { signOutBureau } from '../../firebase';
import { parseAnnouncementMeta } from '../../services/institutionUnitService';
import { SIGN_OUT_DIALOG } from '../AdminWorkspaceShell';
import { askConfirm } from './accounts';
import { requestLeave } from './leaveGuard';
import { isSurveyOpen, surveyOf } from '../../utils/survey';
import { UpdateCenter } from '../updates/UpdateCenter';
import { AdminsPage } from './manage/AdminsPage';
import { AnnouncementsPage } from './manage/AnnouncementsPage';
import { FairnessPage } from './manage/FairnessPage';
import type { PageProps } from './manage/pages';
import { ShiftsPage } from './manage/ShiftsPage';
import { OpenShiftsPage } from './manage/OpenShiftsPage';
import { LeavePlansPage } from './manage/LeavePlansPage';
import { AppearancePage, BackupPage, HistoryPage, SupersPage, VisibilityPage } from './manage/SmallPages';
import { UnitsPage } from './manage/UnitsPage';
import { SurveysPage } from './manage/SurveysPage';
import { PageUnit } from './PageUnit';
import { isSaveBarShown, SaveBar } from './SaveBar';
import { Btn, Card, PageTitle, Row, SubPage, useWide } from './ui';

const UpdatesPage: React.FC<PageProps> = ({ c }) =>
  c.appUpdate ? <UpdateCenter isLight={c.isLight} appUpdate={c.appUpdate} onTriggerToast={c.onTriggerToast} /> : null;

interface Item {
  id: AdminPage;
  title: string;
  Icon: LucideIcon;
  value?: string;
  /** Sayfa seçili birim içindir, üstünde birim seçimi durur */
  ofUnit?: boolean;
  view: React.FC<PageProps>;
}

const sectionsFor = (c: AdminConsole): Array<{ title: string; items: Item[] }> => {
  const ui = c.uiContext;
  const live = c.activeUnitAnnouncements.filter((a) => !parseAnnouncementMeta(a).isGroupChange && !surveyOf(a)).length;
  const openSurveys = c.activeUnitAnnouncements.filter((a) => isSurveyOpen(surveyOf(a), Date.now())).length;
  const admins = new Set(c.allAuthorizedAdmins.map((a) => a.email)).size;
  const root = c.isSuperAdmin && isRootSuperAdminEmail(c.currentUser?.email);
  const list = (items: Array<Item | false | undefined>) => items.filter((i): i is Item => Boolean(i));
  return [
    {
      title: 'Kurum',
      items: list([
        ui.canManageInstitutions && (c.canAddUnit || c.canEditPeople || c.allUnits.length > 1) && { id: 'units', title: 'Birimler', Icon: Building2, value: `${c.allUnits.length} birim`, view: UnitsPage },
        ui.canManageSettings && { id: 'shifts', title: 'Vardiya düzeni', Icon: CalendarClock, value: c.activeUnit ? `${c.numGroups} ${c.isPersonBasedUnit ? 'sıra' : 'grup'}` : undefined, ofUnit: true, view: ShiftsPage },
        (ui.canManageSettings || ui.canViewHistory) && { id: 'fairness', title: 'Nöbet dağılımı', Icon: Scale, ofUnit: true, view: FairnessPage },
        ui.canManageSettings && { id: 'announcements', title: 'Duyurular', Icon: Megaphone, value: live ? `${live} yayında` : undefined, ofUnit: true, view: AnnouncementsPage },
        (ui.canManageSettings || ui.canViewHistory) && { id: 'surveys', title: 'Anketler', Icon: ClipboardList, value: openSurveys ? `${openSurveys} açık` : undefined, ofUnit: true, view: SurveysPage },
      ]),
    },
    {
      title: 'Nöbet',
      items: list([
        ui.canManageSettings && { id: 'open_shifts', title: 'Açık nöbetler', Icon: HandHelping, ofUnit: true, view: OpenShiftsPage },
      ]),
    },
    {
      title: 'İzin',
      items: list([
        (ui.canManageSettings || ui.canViewHistory) && { id: 'leave_plans', title: 'İzin planları', Icon: CalendarRange, ofUnit: true, view: LeavePlansPage },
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
        ui.canViewHistory && { id: 'security_data', title: 'İşlem geçmişi', Icon: History, ofUnit: true, view: HistoryPage },
        ui.canViewHistory && { id: 'backup', title: 'Yedek', Icon: DatabaseBackup, view: BackupPage },
        { id: 'app_settings', title: 'Görünüm', Icon: SunMoon, view: AppearancePage },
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

  const unitChoice = current?.ofUnit && !c.isCreatingNewDraft && <PageUnit c={c} />;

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
        <div className="flex flex-col gap-2.5">
          {c.onSwitchToPersonnelMode && (
            <Btn big className="shrink-0" onClick={c.onSwitchToPersonnelMode}>
              Personel ekranına geç
            </Btn>
          )}
          {!c.isReadOnlyPreviewMode && (
            <Btn big className="shrink-0 md:hidden" onClick={() => requestLeave(() => askConfirm(c, SIGN_OUT_DIALOG, () => signOutBureau()))}>
              Çıkış yap
            </Btn>
          )}
        </div>
        {current && View && (
          <SubPage
            title={title}
            footer={isSaveBarShown(c) ? <SaveBar c={c} /> : undefined}
            onBack={() => (current.id === 'units' && c.unitEditing && !c.isCreatingNewDraft ? c.setUnitEditing(false) : c.navigateToSection('manage'))}
          >
            {unitChoice}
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
        {unitChoice}
        {View && <View c={c} wide />}
      </section>
    </div>
  );
};
