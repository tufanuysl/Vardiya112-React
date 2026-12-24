import React from 'react';
import type { AdminConsole, AdminPage } from '../BureauAdminModal';
import { isRootSuperAdminEmail } from '../../utils/adminPermissions';
import { parseAnnouncementMeta } from '../../services/institutionUnitService';
import { UpdateCenter } from '../updates/UpdateCenter';
import { AdminsPage } from './manage/AdminsPage';
import { AnnouncementsPage } from './manage/AnnouncementsPage';
import type { PageProps } from './manage/pages';
import { ShiftsPage } from './manage/ShiftsPage';
import { AppearancePage, BackupPage, canDownloadApp, DownloadPage, HistoryPage, SupersPage, VisibilityPage } from './manage/SmallPages';
import { UnitsPage } from './manage/UnitsPage';
import { isSaveBarShown, SaveBar } from './SaveBar';
import { Btn, Card, H2, PageTitle, Row, SubPage, useWide } from './ui';

const UpdatesPage: React.FC<PageProps> = ({ c }) =>
  c.appUpdate ? <UpdateCenter isLight={c.isLight} appUpdate={c.appUpdate} onTriggerToast={c.onTriggerToast} /> : null;

interface Item {
  id: AdminPage;
  title: string;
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
        ui.canManageInstitutions && { id: 'units', title: 'Birimler', value: `${c.allUnits.length} birim`, view: UnitsPage },
        ui.canManageSettings && { id: 'shifts', title: 'Vardiya düzeni', value: c.activeUnit ? `${c.numGroups} ${c.isPersonBasedUnit ? 'sıra' : 'grup'}` : undefined, view: ShiftsPage },
        ui.canManageSettings && { id: 'announcements', title: 'Duyurular', value: live ? `${live} yayında` : undefined, view: AnnouncementsPage },
      ]),
    },
    {
      title: 'Yetkiler',
      items: list([
        ui.canManageAdmins && { id: 'admins', title: 'Yöneticiler', value: c.isSuperAdmin && admins ? `${admins} kişi` : undefined, view: AdminsPage },
        root && { id: 'supers', title: 'Süper yöneticiler', view: SupersPage },
        c.isSuperAdmin && { id: 'visibility', title: 'Çizelgeyi kim görür', view: VisibilityPage },
      ]),
    },
    {
      title: 'Uygulama',
      items: list([
        c.isSuperAdmin && c.appUpdate && { id: 'updates', title: 'Güncelleme', view: UpdatesPage },
        ui.canViewHistory && { id: 'security_data', title: 'İşlem geçmişi', view: HistoryPage },
        ui.canViewHistory && { id: 'backup', title: 'Yedek', view: BackupPage },
        canDownloadApp() && { id: 'download', title: 'Uygulamayı indir', view: DownloadPage },
        { id: 'app_settings', title: 'Görünüm ve çıkış', view: AppearancePage },
      ]),
    },
  ].filter((s) => s.items.length > 0) as Array<{ title: string; items: Item[] }>;
};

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
          <section key={s.title} className="flex flex-col gap-2">
            <H2>{s.title}</H2>
            <Card>
              {s.items.map((i) => (
                <Row key={i.id} dense title={i.title} right={i.value} onClick={() => c.navigateToSection(i.id)} />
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
      <nav aria-label="Yönetim bölümleri" className="w-[214px] xl:w-[246px] shrink-0 sticky top-0 flex flex-col">
        <h1 className="text-[28px] leading-tight font-bold tracking-[-0.02em] min-h-11 flex items-center">Yönetim</h1>
        {sections.map((s) => (
          <div key={s.title} className="pt-3 flex flex-col">
            <h2 className="pb-1 text-[15px] font-bold">{s.title}</h2>
            {s.items.map((i) => {
              const on = i.id === current?.id;
              return (
                <button
                  key={i.id}
                  type="button"
                  aria-current={on ? 'page' : undefined}
                  onClick={() => c.navigateToSection(i.id)}
                  className={`-mx-3 px-3 min-h-11 rounded-xl flex items-center justify-between gap-3 text-left text-[15px] transition cursor-pointer ${
                    on ? 'bg-ya-select font-bold' : 'font-medium hover:bg-ya-hover'
                  }`}
                >
                  {i.title}
                  {i.value && <span className="text-[13.5px] font-normal text-ya-sub shrink-0">{i.value}</span>}
                </button>
              );
            })}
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
