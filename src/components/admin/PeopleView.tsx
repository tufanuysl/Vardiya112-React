import React, { useEffect, useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, Eye, Plus } from 'lucide-react';
import { formatTitleCaseTR } from '../../storage';
import { isSamePersonNameTR, toISODate } from '../../shiftEngine';
import type { AdminConsole } from '../BureauAdminModal';
import { useAccounts, type Accounts } from './accounts';
import { AccountsPane } from './AccountsPane';
import { nextShiftsOf, slotsOfDay } from './duty';
import { UnitButton } from './UnitPicker';
import { dateOf, dayMonth, requestLine, stagePlace, WEEKDAYS_SHORT } from './tr';
import {
  Btn, Card, CountTile, Empty, Field, H2, LinkBtn, MoreMenu, Note, PageTitle, Row, SearchInput, Segmented, Select, Sheet, SubPage, TextArea, TextInput, useWide,
} from './ui';

interface Person {
  g: number;
  m: number;
  name: string;
}

const kindWord = { day: 'gündüz', night: 'gece', full: '24 saat' } as const;
const chip = {
  day: 'bg-ya-day text-ya-dayink',
  night: 'bg-ya-night text-ya-nightink',
  full: 'bg-ya-full text-ya-fullink',
} as const;

const Label: React.FC<{ children: React.ReactNode }> = ({ children }) => <p className="text-[13.5px] text-ya-sub">{children}</p>;

export const PeopleView: React.FC<{ c: AdminConsole }> = ({ c }) => {
  const wide = useWide();
  const accounts = useAccounts(c);
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<Person | null>(null);
  /** g: grup ya da sıra; -1: yeni sıra */
  const [adding, setAdding] = useState<{ g: number; text: string } | null>(null);
  /** g: grup; -1: teknik ve güvenlikte bütün liste */
  const [listEdit, setListEdit] = useState<{ g: number; text: string } | null>(null);
  const [groupRename, setGroupRename] = useState<{ g: number; text: string } | null>(null);
  const [renaming, setRenaming] = useState<string | null>(null);

  const locked = c.uiContext.lockedGroupIdx;
  const canEdit = c.canEditSelectedUnit;
  const canShape = canEdit && c.uiContext.canManageGroupsStructure;
  const unit = c.editingUnitDoc || c.activeUnit;
  // Teknik ve güvenlikte grup yok: tek liste, her kişinin bir sırası var
  const bySlot = c.isPersonBasedUnit;
  const groups = Array.from({ length: c.numGroups }, (_, g) => g).filter((g) => locked === null || g === locked);

  // Seçili kişi taşınınca ya da adı düzelince peşinden git
  const lists = c.allPersonnelByGroup;
  const current = useMemo<Person | null>(() => {
    if (!selected) return null;
    if (lists[selected.g]?.[selected.m] === selected.name) return selected;
    for (let g = 0; g < lists.length; g += 1) {
      const m = lists[g].indexOf(selected.name);
      if (m >= 0) return { g, m, name: selected.name };
    }
    return null;
  }, [selected, lists]);
  const first = groups.flatMap((g) => (lists[g] || []).map((name, m) => ({ g, m, name })))[0] || null;
  const shown = current || (wide ? first : null);
  useEffect(() => setRenaming(null), [shown?.name, shown?.g]);

  const today = toISODate(new Date());
  const source = { settings: c.draftPreviewSettings, refs: c.currentRefs, notes: c.notes };
  const todaySlots = useMemo(
    () => slotsOfDay(today, source),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [today, c.draftPreviewSettings, c.currentRefs, c.notes]
  );
  const slotOf = (g: number) => todaySlots.find((s) => s.groupIdx === g);
  const isOnLeave = (name: string) =>
    c.groupedCloudNotes.some((r) => r.type === 'İzin / Rapor' && r.startDate <= today && r.endDate >= today && isSamePersonNameTR(r.personName, name));

  const groupTitle = (g: number) => {
    if (bySlot) return `${g + 1}. sıra`;
    const name = c.groupNames[g] || `${g + 1}. Grup`;
    return (lists[g] || []).length === 1 && isSamePersonNameTR(name, lists[g][0]) ? `${g + 1}. sıra` : name;
  };
  const emptySlots = bySlot ? groups.filter((g) => (lists[g] || []).length === 0) : [];
  const canGrow = canShape && c.numGroups < 10;
  const roleOf = ({ g, m, name }: Person) => {
    if (bySlot) return c.unitSupervisorName && isSamePersonNameTR(name, c.unitSupervisorName) ? 'Birim sorumlusu' : '';
    return m === 0 ? 'Grup sorumlusu' : m === 1 ? 'Sorumlu yardımcısı' : '';
  };
  const hoursOf = ({ g, m }: Person) => c.monthlyPersonnelHoursMap[`${g}-${m}`];
  const matchesQuery = (name: string, g: number) =>
    `${name} ${bySlot ? '' : groupTitle(g)}`.toLocaleLowerCase('tr-TR').includes(query.trim().toLocaleLowerCase('tr-TR'));

  const accountCount = c.isSuperAdmin ? c.access.pendingCount : 0;
  const tabs = c.isSuperAdmin && (
    <Segmented
      label="Personel sayfası bölümü"
      value={c.staffTab}
      className="lg:w-[340px]"
      options={[
        { id: 'people', label: `Kişiler ${c.totalPersonnelCount}` },
        { id: 'accounts', label: accountCount ? `Hesap onayı ${accountCount}` : 'Hesap onayı' },
      ]}
      onChange={c.setStaffTab}
    />
  );

  const openAdd = (g?: number) =>
    setAdding({ g: g ?? (bySlot ? emptySlots[0] ?? (canGrow ? -1 : groups[0] ?? 0) : shown?.g ?? groups[0] ?? 0), text: '' });
  const addPeople = (g: number, text: string) => {
    if (!bySlot) {
      c.handleQuickAddMembersToGroup(g, text);
      return;
    }
    // Yazılan adlar seçilen sıradan başlayarak boş sıralara yerleşir, yer kalmazsa yeni sıra açılır
    const names = text.split(/[,;\n]+/).map((n) => n.trim()).filter(Boolean);
    const next = Array.from({ length: c.numGroups }, (_, i) => (lists[i] || []).join(', '));
    const free = [...(g >= 0 ? [g] : []), ...(g >= 0 ? emptySlots.filter((x) => x !== g) : [])];
    names.forEach((name) => {
      const at = free.shift();
      if (at !== undefined) next[at] = name;
      else next.push(name);
    });
    c.handleSetSlotPeople(next);
    if (next.length > (canShape ? 10 : c.numGroups)) c.onTriggerToast('Hepsi eklenemedi', `Listede en çok ${canShape ? 10 : c.numGroups} sıra olabilir.`);
  };
  const pageMenu = (
    <MoreMenu
      label="Liste işlemleri"
      items={[
        canGrow && { label: bySlot ? 'Boş sıra ekle' : 'Grup ekle', onClick: () => c.handleChangeGroupCount(c.numGroups + 1) },
        bySlot && canEdit && locked === null && {
          label: 'Listeyi yazarak düzenle',
          onClick: () => setListEdit({ g: -1, text: groups.map((g) => (lists[g] || []).join(', ')).join('\n') }),
        },
        c.canPreviewAdminPanels && c.onOpenPersonnelPanelPicker && { label: 'Bir personelin ekranını önizle', onClick: c.onOpenPersonnelPanelPicker },
        canEdit &&
          locked === null &&
          c.totalPersonnelCount > 0 && {
            label: 'Listeyi temizle',
            danger: true,
            onClick: () =>
              c.setConfirmDialog({
                title: 'Listedeki herkes çıkarılsın mı?',
                description: `${bySlot ? 'Listedeki' : `${c.numGroups} gruptaki`} ${c.totalPersonnelCount} kişi çıkar. Kaydedene kadar çizelge değişmez.`,
                confirmLabel: 'Listeyi temizle',
                variant: 'danger',
                onConfirm: () => {
                  c.setGroupMembers(Array.from({ length: c.numGroups }, () => ''));
                  c.setConfirmDialog(null);
                },
              }),
          },
      ]}
    />
  );
  const actions = c.staffTab === 'people' && unit && (
    <>
      {canEdit && (
        <Btn kind={wide ? 'solid' : 'outline'} icon={<Plus className="w-[18px] h-[18px]" aria-hidden="true" />} onClick={() => openAdd()}>
          {wide ? 'Kişi ekle' : 'Ekle'}
        </Btn>
      )}
      {pageMenu}
    </>
  );

  const groupMenu = (g: number) =>
    canEdit && !bySlot && (
      <MoreMenu
        label={`${groupTitle(g)} için işlemler`}
        items={[
          { label: 'Bu gruba kişi ekle', onClick: () => openAdd(g) },
          { label: 'Listeyi yazarak düzenle', onClick: () => setListEdit({ g, text: (lists[g] || []).join('\n') }) },
          canShape && { label: 'Grubun adını değiştir', onClick: () => setGroupRename({ g, text: c.groupNames[g] || `${g + 1}. Grup` }) },
          canShape && g > 0 && { label: 'Grubu yukarı al', onClick: () => c.handleMoveGroupOrder(g, -1) },
          canShape && g < c.numGroups - 1 && { label: 'Grubu aşağı al', onClick: () => c.handleMoveGroupOrder(g, 1) },
          canShape && c.numGroups > 2 && { label: 'Grubu sil', danger: true, onClick: () => c.handleRemoveSpecificGroup(g) },
        ]}
      />
    );

  const supervisorCard = c.isPersonBasedUnit && (
    <Card>
      <Row
        title="Birim sorumlusu"
        note={
          c.unitSupervisorName
            ? `${c.unitSupervisorName}${c.flatPersonnelList.some((p) => isSamePersonNameTR(p.name, c.unitSupervisorName)) ? '' : ', nöbet tutmuyor'}`
            : 'Henüz seçilmedi'
        }
        right={
          canEdit && (
            <span className="flex items-center gap-1">
              <LinkBtn onClick={() => c.handleOpenUnitSupervisorModal()}>{c.unitSupervisorName ? 'Değiştir' : 'Seç'}</LinkBtn>
              {c.unitSupervisorName && (
                <MoreMenu
                  label="Birim sorumlusu için işlemler"
                  items={[
                    c.onInspectPersonnelPanel &&
                      c.editingUnitDoc &&
                      (c.isSuperAdmin || c.isTestAdmin) && {
                        label: 'Ekranını önizle',
                        onClick: () =>
                          c.onInspectPersonnelPanel!({
                            unit: { ...c.editingUnitDoc!, unitSupervisorName: c.unitSupervisorName.trim() },
                            groupIdx: c.flatPersonnelList.find((p) => isSamePersonNameTR(p.name, c.unitSupervisorName))?.groupIdx ?? 0,
                            personName: c.unitSupervisorName.trim(),
                          }),
                      },
                    { label: 'Sorumluluğu kaldır', danger: true, disabled: c.clearingUnitSupervisor, onClick: () => void c.handleClearUnitSupervisor() },
                  ]}
                />
              )}
            </span>
          )
        }
      />
    </Card>
  );

  const visibleGroups = groups
    .map((g) => ({
      g,
      people: (lists[g] || []).map((name, m) => ({ g, m, name })).filter((p) => !query.trim() || matchesQuery(p.name, g)),
    }))
    .filter((x) => !query.trim() || x.people.length > 0);

  const statusOfGroup = (g: number) => {
    const slot = slotOf(g);
    return slot ? `Bugün ${kindWord[slot.kind]}` : 'Bugün nöbeti yok';
  };

  const showAccounts = accounts.enabled && !accounts.unavailable;
  const cols = showAccounts ? 'grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)_50px_40px_68px] xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_86px_64px_92px]' : 'grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)_40px_68px] xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_64px_92px]';

  const slotNo = (g: number) => <span className="w-6 shrink-0 text-[15px] font-semibold tabular-nums text-ya-sub">{g + 1}</span>;
  const emptySlotRow = (g: number) => (
    <div key={`bos-${g}`} className="min-h-[52px] pl-3.5 pr-1.5 flex items-center gap-2.5 border-t border-ya-line first:border-t-0">
      {slotNo(g)}
      <span className="flex-1 text-[15px] text-ya-sub">Boş sıra</span>
      {canEdit && <LinkBtn onClick={() => openAdd(g)}>Kişi ekle</LinkBtn>}
      {canShape && c.numGroups > 2 && (
        <MoreMenu label={`${g + 1}. sıra için işlemler`} items={[{ label: 'Boş sırayı sil', danger: true, onClick: () => c.handleRemoveSpecificGroup(g) }]} />
      )}
    </div>
  );

  const table = (
    <Card>
      <div className={`grid ${cols} gap-2.5 xl:gap-3 px-4 py-2.5 text-[13.5px] text-ya-sub`} aria-hidden="true">
        <span>{bySlot ? 'Sıra ve ad' : 'Ad'}</span>
        <span>Görevi</span>
        {showAccounts && <span>Hesabı</span>}
        <span className="text-right">Saat</span>
        <span>Bugün</span>
      </div>
      {visibleGroups.length === 0 && <p className="px-4 py-5 border-t border-ya-line text-[15px] text-ya-sub">Aramana uyan kişi yok.</p>}
      {visibleGroups.map(({ g, people }) => {
        const slot = slotOf(g);
        return (
          <section key={g} aria-label={groupTitle(g)}>
            {!bySlot && (
              <div className="min-h-11 pl-4 pr-1.5 flex items-center gap-3 border-t border-ya-line bg-ya-bg">
                <h3 className="text-sm font-bold truncate">{groupTitle(g)}</h3>
                <span className="flex-1 text-[13.5px] text-ya-sub truncate">{statusOfGroup(g)}</span>
                {groupMenu(g)}
              </div>
            )}
            {bySlot && people.length === 0 && <div className="border-t border-ya-line">{emptySlotRow(g)}</div>}
            {!bySlot && people.length === 0 && (
              <p className="px-4 min-h-12 flex items-center justify-between gap-3 border-t border-ya-line text-[15px] text-ya-sub">
                Bu grupta kimse yok
                {canEdit && <LinkBtn onClick={() => openAdd(g)}>Kişi ekle</LinkBtn>}
              </p>
            )}
            {people.map((p) => {
              const on = shown?.g === p.g && shown.m === p.m;
              const leave = isOnLeave(p.name);
              const account = showAccounts && unit ? accounts.accountOf(unit.id, p.name) : null;
              return (
                <button
                  key={`${p.g}-${p.m}`}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setSelected(p)}
                  className={`w-full min-h-12 px-4 py-1.5 grid ${cols} gap-2.5 xl:gap-3 items-center border-t border-ya-line text-left text-[15px] leading-snug transition cursor-pointer ${
                    on ? 'bg-ya-select' : 'hover:bg-ya-hover'
                  }`}
                >
                  <span className="min-w-0 flex items-center gap-1.5">
                    {bySlot && slotNo(p.g)}
                    <span className={`truncate ${on ? 'font-bold' : 'font-semibold'}`}>{p.name}</span>
                  </span>
                  <span className="truncate text-sm text-ya-sub">{roleOf(p)}</span>
                  {showAccounts && <span className="text-sm text-ya-sub">{account ? 'Bağlı' : 'Yok'}</span>}
                  <span className="text-right tabular-nums">{hoursOf(p)?.hours ?? 0}</span>
                  <span>
                    {leave ? (
                      <span className="inline-block px-2 py-0.5 rounded-md bg-ya-leave text-ya-leaveink text-[13px] font-semibold">İzinli</span>
                    ) : slot ? (
                      <span className={`inline-block px-2 py-0.5 rounded-md text-[13px] font-semibold first-letter:uppercase ${chip[slot.kind]}`}>{kindWord[slot.kind]}</span>
                    ) : null}
                  </span>
                </button>
              );
            })}
          </section>
        );
      })}
    </Card>
  );

  const phoneList = (
    <>
      {accountCount > 0 && (
        <Card>
          <Row
            lead={<CountTile>{accountCount}</CountTile>}
            title="Hesap onay bekliyor"
            note="Onaylamadığın hesaplar talep gönderemez"
            onClick={() => c.setStaffTab('accounts')}
          />
        </Card>
      )}
      {visibleGroups.length === 0 && <Empty>Aramana uyan kişi yok.</Empty>}
      {bySlot && visibleGroups.length > 0 && (
        <Card>
          {visibleGroups.map(({ g, people }) =>
            people.length === 0
              ? emptySlotRow(g)
              : people.map((p) => {
                  const slot = slotOf(g);
                  return (
                    <Row
                      key={`${p.g}-${p.m}`}
                      lead={slotNo(g)}
                      title={p.name}
                      note={[isOnLeave(p.name) ? 'Bugün izinli' : slot ? `Bugün ${kindWord[slot.kind]}` : '', roleOf(p)].filter(Boolean).join(', ') || undefined}
                      right={`${hoursOf(p)?.hours ?? 0} saat`}
                      onClick={() => setSelected(p)}
                    />
                  );
                })
          )}
        </Card>
      )}
      {!bySlot && visibleGroups.map(({ g, people }) => (
        <section key={g} aria-label={groupTitle(g)} className="flex flex-col gap-1.5">
          <div className="flex items-center gap-2 min-h-11">
            <h2 className="text-base font-bold truncate">{groupTitle(g)}</h2>
            <span className="flex-1 text-sm text-ya-sub truncate">{statusOfGroup(g)}</span>
            {groupMenu(g)}
          </div>
          <Card>
            {people.length === 0 && (
              <Row title={<span className="text-ya-sub">Bu grupta kimse yok</span>} right={canEdit && <LinkBtn onClick={() => openAdd(g)}>Kişi ekle</LinkBtn>} />
            )}
            {people.map((p) => (
              <Row
                key={`${p.g}-${p.m}`}
                title={p.name}
                note={[isOnLeave(p.name) ? 'Bugün izinli' : '', roleOf(p)].filter(Boolean).join(', ') || undefined}
                right={`${hoursOf(p)?.hours ?? 0} saat`}
                onClick={() => setSelected(p)}
              />
            ))}
          </Card>
        </section>
      ))}
    </>
  );

  const personBody = shown && (
    <PersonDetails
      c={c}
      p={shown}
      accounts={accounts}
      role={roleOf(shown)}
      wide={wide}
      groupTitle={groupTitle}
      renaming={renaming}
      setRenaming={setRenaming}
      onRenamed={(name) => setSelected({ ...shown, name })}
      onMoved={(m) => setSelected({ ...shown, m })}
    />
  );
  const personMenu = shown && (
    <MoreMenu
      label={`${shown.name} için işlemler`}
      items={[
        canEdit && { label: 'Adını düzelt', onClick: () => setRenaming(shown.name) },
        c.onInspectPersonnelPanel &&
          c.editingUnitDoc &&
          (c.isSuperAdmin || c.isTestAdmin) && {
            label: 'Ekranını önizle',
            onClick: () => c.onInspectPersonnelPanel!({ unit: c.editingUnitDoc!, groupIdx: shown.g, personName: shown.name }),
          },
        canEdit && {
          label: 'Listeden çıkar',
          danger: true,
          onClick: () =>
            c.setConfirmDialog({
              title: `${shown.name} listeden çıkarılsın mı?`,
              description: 'Çizelgede adı görünmez. Kaydedene kadar değişiklik uygulanmaz.',
              confirmLabel: 'Listeden çıkar',
              variant: 'danger',
              onConfirm: () => {
                c.handleRemoveMemberFromGroup(shown.g, shown.m);
                setSelected(null);
                c.setConfirmDialog(null);
              },
            }),
        },
      ]}
    />
  );

  const sheets = (
    <>
      {adding && (
        <Sheet
          isLight={c.isLight}
          title="Kişi ekle"
          onClose={() => setAdding(null)}
          footer={
            <div className="flex gap-2.5 sm:justify-end">
              <Btn className="flex-1 sm:flex-none" onClick={() => setAdding(null)}>
                Vazgeç
              </Btn>
              <Btn
                kind="green"
                className="flex-1 sm:flex-none"
                disabled={!adding.text.trim()}
                onClick={() => {
                  addPeople(adding.g, adding.text);
                  setAdding(null);
                }}
              >
                Listeye ekle
              </Btn>
            </div>
          }
        >
          {bySlot && emptySlots.length + (canGrow ? 1 : 0) > 1 && (
            <Field label="Hangi sıraya?">
              <Select value={adding.g} onChange={(e) => setAdding({ ...adding, g: Number(e.target.value) })}>
                {emptySlots.map((g) => (
                  <option key={g} value={g}>
                    {g + 1}. sıra, boş
                  </option>
                ))}
                {canGrow && <option value={-1}>{c.numGroups + 1}. sıra, yeni</option>}
              </Select>
            </Field>
          )}
          {!bySlot && groups.length > 1 && (
            <Field label="Hangi grup?">
              <Select value={adding.g} onChange={(e) => setAdding({ ...adding, g: Number(e.target.value) })}>
                {groups.map((g) => (
                  <option key={g} value={g}>
                    {groupTitle(g)}, {(lists[g] || []).length} kişi
                  </option>
                ))}
              </Select>
            </Field>
          )}
          <Field label="Adı soyadı" hint="Birden fazla kişi için her satıra bir ad yaz ya da listeyi yapıştır.">
            <TextArea autoFocus rows={4} value={adding.text} onChange={(e) => setAdding({ ...adding, text: e.target.value })} />
          </Field>
        </Sheet>
      )}
      {listEdit && (
        <Sheet
          isLight={c.isLight}
          title={listEdit.g < 0 ? 'Listeyi düzenle' : `${groupTitle(listEdit.g)} listesi`}
          onClose={() => setListEdit(null)}
          footer={
            <div className="flex gap-2.5 sm:justify-end">
              <Btn className="flex-1 sm:flex-none" onClick={() => setListEdit(null)}>
                Vazgeç
              </Btn>
              <Btn
                kind="green"
                className="flex-1 sm:flex-none"
                onClick={() => {
                  if (listEdit.g < 0) c.handleSetSlotPeople(listEdit.text.split('\n'));
                  else c.updateGroupMemberArray(listEdit.g, listEdit.text.split(/[,;\n]+/));
                  setListEdit(null);
                }}
              >
                Listeyi değiştir
              </Btn>
            </div>
          }
        >
          <Field
            label="Her satıra bir ad"
            hint={bySlot ? 'İlk satır 1. sıradaki kişidir. Boş bıraktığın satır boş sıra olur.' : 'İlk sıradaki grup sorumlusu, ikinci sıradaki yardımcısı olur.'}
          >
            <TextArea autoFocus rows={8} value={listEdit.text} onChange={(e) => setListEdit({ ...listEdit, text: e.target.value })} />
          </Field>
        </Sheet>
      )}
      {groupRename && (
        <Sheet
          isLight={c.isLight}
          title="Grubun adı"
          onClose={() => setGroupRename(null)}
          footer={
            <div className="flex gap-2.5 sm:justify-end">
              <Btn className="flex-1 sm:flex-none" onClick={() => setGroupRename(null)}>
                Vazgeç
              </Btn>
              <Btn
                kind="green"
                className="flex-1 sm:flex-none"
                onClick={() => {
                  const { g, text } = groupRename;
                  c.setGroupNames((prev) =>
                    Array.from({ length: Math.max(prev.length, c.numGroups) }, (_, i) =>
                      i === g ? text.trim() || `${g + 1}. Grup` : prev[i] || `${i + 1}. Grup`
                    )
                  );
                  setGroupRename(null);
                }}
              >
                Adı değiştir
              </Btn>
            </div>
          }
        >
          <Field label="Yeni ad">
            <TextInput autoFocus maxLength={60} value={groupRename.text} onChange={(e) => setGroupRename({ ...groupRename, text: e.target.value })} />
          </Field>
        </Sheet>
      )}
    </>
  );

  const canPickUnit = c.allUnits.length > 1 || c.uiContext.canManageInstitutions;
  const unitButton = canPickUnit && (
    <UnitButton
      className="lg:max-w-[440px]"
      isLight={c.isLight}
      units={c.allUnits}
      activeUnit={unit}
      onSelect={(u) => {
        setSelected(null);
        setQuery('');
        c.onSelectActiveUnit(u, u.refGroupIdx);
      }}
      onAdd={c.uiContext.canManageInstitutions ? () => c.handlePrepareNewUnit() : undefined}
    />
  );

  if (!unit && !c.isCreatingNewDraft) {
    return (
      <>
        <PageTitle actions={!wide && c.staffTab === 'people' ? undefined : tabs}>Personel</PageTitle>
        {!wide && tabs}
        {c.staffTab === 'accounts' && c.isSuperAdmin ? (
          <AccountsPane c={c} accounts={accounts} />
        ) : (
          <>
            {unitButton}
            <Empty>Personelini görmek için önce birim seç.</Empty>
          </>
        )}
      </>
    );
  }

  if (!wide) {
    return (
      <>
        <PageTitle actions={actions}>Personel</PageTitle>
        {tabs}
        {c.staffTab === 'accounts' && c.isSuperAdmin ? (
          <AccountsPane c={c} accounts={accounts} />
        ) : (
          <>
            {unitButton}
            <SearchInput value={query} onChange={setQuery} placeholder={bySlot ? 'Ad ara' : 'Ad ya da grup ara'} label="Personel ara" />
            {supervisorCard}
            {phoneList}
          </>
        )}
        {shown && (
          <SubPage title={roleOf(shown) || 'Personel'} onBack={() => setSelected(null)} right={personMenu}>
            {personBody}
          </SubPage>
        )}
        {sheets}
      </>
    );
  }

  return (
    <>
      <PageTitle actions={actions}>Personel</PageTitle>
      {c.staffTab === 'people' && unitButton}
      <div className="flex flex-wrap items-center gap-3">
        {tabs}
        {c.staffTab === 'people' && (
          <SearchInput className="w-full max-w-[340px]" value={query} onChange={setQuery} placeholder={bySlot ? 'Ad ara' : 'Ad ya da grup ara'} label="Personel ara" />
        )}
      </div>
      {c.staffTab === 'accounts' && c.isSuperAdmin ? (
        <AccountsPane c={c} accounts={accounts} />
      ) : (
        <div className="flex items-start gap-6">
          <div className="flex-1 min-w-0 flex flex-col gap-3.5">
            {supervisorCard}
            {table}
          </div>
          {shown && (
            <aside aria-label="Kişinin bilgileri" className="w-[290px] 2xl:w-[340px] shrink-0 sticky top-0">
              <Card className="px-4 pt-3 pb-4 flex flex-col gap-4">
                <div className="flex items-start gap-1 -mr-2.5">
                  <h2 className="flex-1 min-w-0 pt-2 text-xl font-bold leading-tight break-words">{shown.name}</h2>
                  {personMenu}
                </div>
                {personBody}
              </Card>
            </aside>
          )}
        </div>
      )}
      {sheets}
    </>
  );
};

const PersonDetails: React.FC<{
  c: AdminConsole;
  p: Person;
  accounts: Accounts;
  role: string;
  wide: boolean;
  groupTitle: (g: number) => string;
  renaming: string | null;
  setRenaming: (text: string | null) => void;
  onRenamed: (name: string) => void;
  onMoved: (m: number) => void;
}> = ({ c, p, accounts, role, wide, groupTitle, renaming, setRenaming, onRenamed, onMoved }) => {
  const canEdit = c.canEditSelectedUnit;
  const bySlot = c.isPersonBasedUnit;
  const unit = c.editingUnitDoc || c.activeUnit;
  const hours = c.monthlyPersonnelHoursMap[`${p.g}-${p.m}`];
  const count = (c.allPersonnelByGroup[p.g] || []).length;
  const next = useMemo(
    () => nextShiftsOf(p.name, new Date(), 3, { settings: c.draftPreviewSettings, refs: c.currentRefs, notes: c.notes }),
    [p.name, c.draftPreviewSettings, c.currentRefs, c.notes]
  );
  const admin = c.canManageAdmins ? c.findLinkedGroupSupervisorAdmin(p.g, p.name) : null;
  const account = unit && accounts.enabled ? accounts.accountOf(unit.id, p.name) : null;
  const today = toISODate(new Date());
  const upcoming = c.groupedCloudNotes
    .filter((g) => (isSamePersonNameTR(g.personName, p.name) || isSamePersonNameTR(g.swapWithPerson || '', p.name)) && g.endDate >= today)
    .slice(0, 4);
  const pending = c.pendingLeaveRequests.filter((r) => isSamePersonNameTR(r.personName, p.name));

  const heading = !wide && (
    <>
      <h2 className="text-[26px] font-bold tracking-[-0.02em] leading-tight break-words">{p.name}</h2>
    </>
  );
  const summary = hours && (
    <p className="text-[15px] leading-snug text-ya-sub -mt-2">
      {hours.monthLabel}: {hours.shifts} nöbet, {hours.hours} saat
    </p>
  );
  const leader = c.isPersonBasedUnit ? role === 'Birim sorumlusu' : p.m === 0;
  const saveName = () => {
    const name = formatTitleCaseTR(renaming || '');
    if (name && name !== p.name) {
      c.handleRenameMemberInGroup(p.g, p.m, name);
      onRenamed(name);
    }
    setRenaming(null);
  };

  const block = (title: string, rows: React.ReactNode, empty?: string) => (
    <section className="flex flex-col gap-1.5">
      {wide ? <Label>{title}</Label> : <H2>{title}</H2>}
      {rows ? wide ? <div className="-mx-1.5">{rows}</div> : <Card>{rows}</Card> : empty && <p className="text-[15px] font-semibold">{empty}</p>}
    </section>
  );
  const line = (key: string, title: React.ReactNode, onClick?: () => void) =>
    wide ? (
      onClick ? (
        <button key={key} type="button" onClick={onClick} className="w-full min-h-9 px-1.5 py-1 rounded-lg text-left text-[15px] font-semibold leading-snug hover:bg-ya-hover cursor-pointer">
          {title}
        </button>
      ) : (
        <p key={key} className="px-1.5 py-1 text-[15px] font-semibold leading-snug">
          {title}
        </p>
      )
    ) : (
      <Row key={key} dense title={title} onClick={onClick} />
    );
  const openRecord = (id: string, tab: 'pending' | 'history') => {
    c.setSelectedRequestId(id);
    c.navigateToSection('operations', tab);
  };
  const canOpen = c.uiContext.canManageLeaveAndSwaps;

  return (
    <>
      {heading}
      {summary}
      {renaming !== null && (
        <form
          className="flex flex-col gap-2.5"
          onSubmit={(e) => {
            e.preventDefault();
            saveName();
          }}
        >
          <Field label="Adı soyadı">
            <TextInput autoFocus value={renaming} maxLength={80} onChange={(e) => setRenaming(e.target.value)} />
          </Field>
          <div className="flex gap-2">
            <Btn className="flex-1" onClick={() => setRenaming(null)}>
              Vazgeç
            </Btn>
            <Btn type="submit" kind="green" className="flex-1">
              Düzelt
            </Btn>
          </div>
        </form>
      )}

      {block(
        'Sıradaki nöbetleri',
        next.length > 0
          ? next.map((s) =>
              line(
                s.iso + s.kind,
                <>
                  {dayMonth(s.iso)} {WEEKDAYS_SHORT[dateOf(s.iso).getDay()]}, {kindWord[s.kind]}
                </>
              )
            )
          : null,
        'Yakında nöbeti yok'
      )}

      {bySlot && canEdit && c.numGroups > 1 ? (
        <Field label="Nöbet sırası" hint={c.isCreatingNewDraft ? undefined : 'Seçtiğin sıradaki kişiyle yer ve nöbet değişir. Hemen kaydedilir, bildirim gider.'}>
          <Select
            value={p.g}
            onChange={(e) => {
              const to = Number(e.target.value);
              if (c.isCreatingNewDraft) {
                c.handleSwapSlotPeople(p.g, to);
                return;
              }
              const other = (c.allPersonnelByGroup[to] || []).join(', ');
              c.setConfirmDialog({
                title: other ? `${p.name} ile ${other} yer değiştirsin mi?` : `${p.name} ${to + 1}. sıraya geçsin mi?`,
                description: other
                  ? 'Nöbetleri de değişir. Çizelge hemen güncellenir ve ikisine de bildirim gider.'
                  : 'Çizelge hemen güncellenir ve kişiye bildirim gider.',
                confirmLabel: 'Değiştir',
                variant: 'primary',
                onConfirm: () => {
                  c.handleSwapSlotPeople(p.g, to);
                  c.setConfirmDialog(null);
                },
              });
            }}
          >
            {Array.from({ length: c.numGroups }, (_, g) => (
              <option key={g} value={g}>
                {g + 1}. sıra{g === p.g ? '' : `, ${(c.allPersonnelByGroup[g] || []).join(', ') || 'boş'}`}
              </option>
            ))}
          </Select>
        </Field>
      ) : bySlot ? (
        block('Nöbet sırası', null, groupTitle(p.g))
      ) : canEdit && c.numGroups > 1 ? (
        <Field label="Grubu" hint={c.isCreatingNewDraft ? undefined : 'Değiştirince hemen kaydedilir, kişiye bildirim gider.'}>
          <Select
            value={p.g}
            onChange={(e) => {
              const to = Number(e.target.value);
              if (c.isCreatingNewDraft) {
                c.handleTransferMemberGroup(p.g, p.m, to);
                return;
              }
              c.setConfirmDialog({
                title: `${p.name} ${groupTitle(to)} listesine geçsin mi?`,
                description: 'Çizelge hemen değişir ve kişiye bildirim gider. İşlenmiş izinleri korunur.',
                confirmLabel: 'Değiştir',
                variant: 'primary',
                onConfirm: () => {
                  c.handleTransferMemberGroup(p.g, p.m, to);
                  c.setConfirmDialog(null);
                },
              });
            }}
          >
            {Array.from({ length: c.numGroups }, (_, g) => (
              <option key={g} value={g}>
                {groupTitle(g)}
              </option>
            ))}
          </Select>
        </Field>
      ) : (
        block('Grubu', null, groupTitle(p.g))
      )}

      <section className="flex flex-col gap-1.5">
        {wide ? <Label>Görevi</Label> : <H2>Görevi</H2>}
        <p className="text-[15px] font-semibold leading-snug">
          {role || 'Personel'}
          {!c.isPersonBasedUnit && count > 1 ? `, listede ${p.m + 1}. sırada` : ''}
        </p>
        {canEdit && (
          <div className="flex flex-wrap gap-2 pt-1">
            {!c.isPersonBasedUnit && count > 1 && (
              <>
                <Btn
                  aria-label="Listede yukarı al"
                  className="!px-3"
                  disabled={p.m === 0}
                  onClick={() => {
                    c.handleMoveMemberOrder(p.g, p.m, -1);
                    onMoved(p.m - 1);
                  }}
                >
                  <ArrowUp className="w-[18px] h-[18px]" aria-hidden="true" />
                </Btn>
                <Btn
                  aria-label="Listede aşağı al"
                  className="!px-3"
                  disabled={p.m === count - 1}
                  onClick={() => {
                    c.handleMoveMemberOrder(p.g, p.m, 1);
                    onMoved(p.m + 1);
                  }}
                >
                  <ArrowDown className="w-[18px] h-[18px]" aria-hidden="true" />
                </Btn>
              </>
            )}
            {(!leader || c.canManageAdmins) && (
              <Btn
                className="flex-1"
                onClick={() => (c.isPersonBasedUnit ? c.handleOpenUnitSupervisorModal(p.name) : c.handleOpenAssignGroupSupervisor(p.g, p.m, p.name))}
              >
                {leader ? 'Onay yetkisi' : c.isPersonBasedUnit ? 'Birim sorumlusu yap' : 'Grup sorumlusu yap'}
              </Btn>
            )}
          </div>
        )}
      </section>

      {accounts.enabled && !accounts.unavailable && (
        <section className="flex flex-col gap-0.5">
          {wide ? <Label>Hesabı</Label> : <H2>Hesabı</H2>}
          <p className="text-[15px] font-semibold leading-snug">{account ? 'Bağlı ve onaylı' : 'Bağlı hesap yok'}</p>
          {account && (
            <LinkBtn className="self-start text-ya-red" onClick={() => accounts.revoke(account)}>
              Erişimi kaldır
            </LinkBtn>
          )}
        </section>
      )}
      {c.canManageAdmins && (
        <section className="flex flex-col gap-0.5">
          {wide ? <Label>Yetkisi</Label> : <H2>Yetkisi</H2>}
          <p className="text-[15px] font-semibold leading-snug">{admin ? 'Yönetici paneline girebilir' : 'Yalnız kendi ekranını görür'}</p>
        </section>
      )}

      {(upcoming.length > 0 || pending.length > 0) &&
        block('İzin ve takasları', [
          ...pending.map((r) =>
            line(
              r.id,
              <>
                {requestLine(r)}
                <span className="block text-[13.5px] font-normal text-ya-sub">{stagePlace(r.status)}</span>
              </>,
              canOpen ? () => openRecord(r.id, 'pending') : undefined
            )
          ),
          ...upcoming.map((g) =>
            line(g.key, requestLine(c.recordToRequest(g)), canOpen ? () => openRecord(`saved_${g.key}`, 'history') : undefined)
          ),
        ])}

      {!wide && c.onInspectPersonnelPanel && c.editingUnitDoc && (c.isSuperAdmin || c.isTestAdmin) && (
        <Btn
          big
          icon={<Eye className="w-5 h-5" aria-hidden="true" />}
          onClick={() => c.onInspectPersonnelPanel!({ unit: c.editingUnitDoc!, groupIdx: p.g, personName: p.name })}
        >
          Ekranını önizle
        </Btn>
      )}
      {!canEdit && <Note>Bu birimde yalnız bakabilirsin.</Note>}
    </>
  );
};
