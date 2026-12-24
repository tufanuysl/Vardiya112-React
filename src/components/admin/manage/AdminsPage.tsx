import React, { useEffect, useMemo, useState } from 'react';
import { Plus } from 'lucide-react';
import type { AdminAuthorityRole, AdminHierarchyTier, AdminPermissionKey, AdminScopedAssignment, InstitutionType } from '../../../types';
import {
  changeAdminAccounts,
  canAdminManageUnit,
  INSTITUTION_TYPES,
  removeAdminScopedAssignmentFromCloud,
  upsertAdminScopedAssignmentInCloud,
  type AdminChange,
} from '../../../services/institutionUnitService';
import { saveOrShareFile } from '../../../services/files/fileService';
import { toISODate } from '../../../shiftEngine';
import {
  canDelegateAssignment,
  getConservativeLegacyPermissionsForRole,
  MAX_ADMIN_ASSIGNMENTS,
  normalizeAuthorizedAdminDoc,
  normalizeCityKeyTR,
  normalizeUnitCodeKey,
  ROOT_SUPER_ADMIN_EMAIL,
} from '../../../utils/adminPermissions';
import { TURKISH_PROVINCES } from '../../../utils/weather';
import type { AdminConsole } from '../../BureauAdminModal';
import { filterVisibleSubordinateAdmins, type ScopedAdminViewRecord } from '../adminScope';
import { askConfirm } from '../accounts';
import { dayMonth } from '../tr';
import { Btn, Card, CheckRow, Empty, Field, H2, LinkBtn, MoreMenu, Note, Notice, RadioCards, SearchInput, Select, Sheet, TextInput } from '../ui';
import type { PageProps } from './pages';

type Tier = Exclude<AdminHierarchyTier, 'SUPER_ADMIN' | 'PERSONNEL'>;

const ROLES: Array<{ id: AdminAuthorityRole; title: string; note: string }> = [
  { id: 'GROUP_SUPERVISOR', title: 'Grup sorumlusu', note: 'Kendi grubunun izin ve takas taleplerini onaylar.' },
  { id: 'UNIT_SUPERVISOR', title: 'Birim sorumlusu', note: 'Grup sorumlusu onaylarını verir, çizelgeyi düzenler.' },
  { id: 'BUREAU_ADMIN', title: 'İdari büro sorumlusu', note: 'Çizelgeyi düzenler, ikinci onayı verir, duyuru yazar.' },
  { id: 'QUALITY_COORD', title: 'Kalite koordinatörü', note: 'İdari büro sorumlusuyla aynı işleri yapar.' },
  { id: 'DIRECTOR', title: 'Kurum müdürü', note: 'Son onayı verir.' },
  { id: 'TEST_ADMIN', title: 'Deneme yöneticisi', note: 'Atandığı yerde deneme yapar, müdür onayı veremez.' },
];
export const roleName = (role?: string) => ROLES.find((r) => r.id === role)?.title || 'Görevi seçilmemiş';

const MODULES: Array<{ id: string; title: string }> = [
  { id: 'leave', title: 'İzin ve takaslar' },
  { id: 'personnel', title: 'Personel' },
  { id: 'shift', title: 'Çizelge' },
  { id: 'group', title: 'Gruplar' },
  { id: 'institution', title: 'Birimler' },
  { id: 'admin', title: 'Yöneticiler' },
  { id: 'settings', title: 'Ayarlar ve duyurular' },
  { id: 'report', title: 'Raporlar' },
];
const ACTIONS: Record<string, string> = {
  view: 'Görür',
  create: 'Ekler',
  edit: 'Değiştirir',
  delete: 'Siler',
  approve: 'Onaylar',
  export: 'Dışa aktarır',
};
const SPECIAL: Partial<Record<AdminPermissionKey, string>> = {
  'admin.panel.access': 'Yönetici paneline girer',
  'leave.approve_gs': 'Grup sorumlusu onayı verir',
  'leave.approve_bureau': 'İdari büro onayı verir',
  'leave.approve_director': 'Müdür onayı verir',
};
export const permissionName = (key: AdminPermissionKey): string => {
  if (SPECIAL[key]) return SPECIAL[key]!;
  const [mod, action] = key.split('.');
  return `${MODULES.find((m) => m.id === mod)?.title || mod}: ${(ACTIONS[action] || action).toLocaleLowerCase('tr-TR')}`;
};

const accountStatus = (a: { suspended?: boolean; startsAtMs?: number; endsAtMs?: number }): string => {
  if (a.suspended) return 'Askıda';
  if (a.startsAtMs && a.startsAtMs > Date.now()) return `${dayMonth(toISODate(new Date(a.startsAtMs)))} günü başlayacak`;
  if (a.endsAtMs && a.endsAtMs <= Date.now()) return 'Süresi doldu';
  if (a.endsAtMs && a.endsAtMs < Number.MAX_SAFE_INTEGER) return `${dayMonth(toISODate(new Date(a.endsAtMs)))} gününe kadar`;
  return '';
};

interface Draft {
  assignmentId: string;
  name: string;
  email: string;
  role: AdminAuthorityRole;
  tier: Tier;
  city: string;
  unitId: string;
  institutionType: 'ALL' | InstitutionType;
  groupIdx: number;
  permissions: AdminPermissionKey[];
}

export const AdminsPage: React.FC<PageProps> = ({ c, wide }) => {
  const { uiContext: ui, allUnits, isSuperAdmin, allAuthorizedAdmins } = c;
  const [query, setQuery] = useState('');
  const [draft, setDraft] = useState<Draft | null>(null);
  const [bulk, setBulk] = useState<string[] | null>(null);
  const may = (key: AdminPermissionKey) => (isSuperAdmin || ui.effectivePermissions.includes(key)) && !c.isReadOnlyPreviewMode;

  const records = useMemo(
    () => filterVisibleSubordinateAdmins({ allAdmins: allAuthorizedAdmins, callerUiContext: ui, callerEmail: c.effectiveAdminEmail, allUnits }),
    [allAuthorizedAdmins, ui, c.effectiveAdminEmail, allUnits]
  );
  const unitOf = (a: AdminScopedAssignment) =>
    allUnits.find((u) => (a.unitId && u.id === a.unitId) || (a.unitCode && normalizeUnitCodeKey(u.unitCode) === normalizeUnitCodeKey(a.unitCode)));
  const placeOf = (a: AdminScopedAssignment) => {
    if (a.tier === 'PROVINCE_ADMIN') return `${a.city}, bütün birimler`;
    const unit = unitOf(a);
    const name = unit?.name || a.unitCode || a.city;
    return a.tier === 'GROUP_ADMIN' && a.groupIdx >= 0 ? `${name}, ${unit?.groupNames[a.groupIdx] || `${a.groupIdx + 1}. Grup`}` : name;
  };
  const shown = records.filter((r) =>
    `${r.adminDoc.name} ${r.adminDoc.email} ${r.visibleAssignments.map((a) => `${roleName(a.adminRole)} ${placeOf(a)}`).join(' ')}`
      .toLocaleLowerCase('tr-TR')
      .includes(query.trim().toLocaleLowerCase('tr-TR'))
  );

  const presetFor = (role: AdminAuthorityRole, tier: Tier): AdminPermissionKey[] => {
    const extra: AdminPermissionKey[] =
      tier === 'PROVINCE_ADMIN'
        ? ['admin.panel.access', 'institution.view', 'institution.create', 'institution.edit', 'admin.view', 'admin.create', 'admin.edit', 'admin.delete', 'settings.view', 'settings.edit']
        : tier === 'GROUP_ADMIN'
        ? ['leave.view', 'leave.approve_gs', 'shift.view']
        : [];
    return [...new Set([...getConservativeLegacyPermissionsForRole(tier === 'GROUP_ADMIN' ? 'GROUP_SUPERVISOR' : role), ...extra])].filter(
      (p) => ui.delegablePermissions.includes(p) && (tier !== 'GROUP_ADMIN' || p !== 'admin.panel.access')
    );
  };

  const startNew = () => {
    const role: AdminAuthorityRole = ui.delegableTiers.includes('GROUP_ADMIN') ? 'GROUP_SUPERVISOR' : 'UNIT_SUPERVISOR';
    const tier: Tier = role === 'GROUP_SUPERVISOR' ? 'GROUP_ADMIN' : 'INSTITUTION_ADMIN';
    setDraft({
      assignmentId: '',
      name: '',
      email: '',
      role,
      tier,
      city: c.activeUnit?.city || ui.activeCity || '',
      unitId: c.activeUnit?.id || ui.activeUnitId || '',
      institutionType: 'ALL',
      groupIdx: 0,
      permissions: presetFor(role, tier),
    });
  };
  const startEdit = (r: ScopedAdminViewRecord, a: AdminScopedAssignment) => {
    const tier: Tier = a.tier === 'PROVINCE_ADMIN' || a.tier === 'GROUP_ADMIN' ? a.tier : 'INSTITUTION_ADMIN';
    setDraft({
      assignmentId: a.id,
      name: r.adminDoc.name,
      email: r.adminDoc.email,
      role: a.adminRole || (tier === 'GROUP_ADMIN' ? 'GROUP_SUPERVISOR' : 'UNIT_SUPERVISOR'),
      tier,
      city: a.city || ui.activeCity,
      unitId: unitOf(a)?.id || a.unitId || '',
      institutionType: a.institutionType || 'ALL',
      groupIdx: Math.max(0, a.groupIdx),
      permissions: a.permissions.filter((p) => ui.delegablePermissions.includes(p)),
    });
  };
  const remove = (r: ScopedAdminViewRecord, a: AdminScopedAssignment) => {
    const others = r.normalized.effectiveAssignments.length - 1;
    askConfirm(
      c,
      {
        title: `${r.adminDoc.name} artık ${roleName(a.adminRole).toLocaleLowerCase('tr-TR')} olmasın mı?`,
        description: `${placeOf(a)}. ${others > 0 ? `Öteki ${others} görevi kalır.` : 'Başka görevi yok, yönetici yetkisi tamamen kalkar.'}`,
        confirmLabel: 'Yetkisini al',
        variant: 'danger',
      },
      async () => {
        try {
          await removeAdminScopedAssignmentFromCloud(
            {
              email: r.adminDoc.email,
              assignmentId: a.id,
              unitId: a.unitId || undefined,
              unitCode: a.unitCode || undefined,
              groupIdx: a.tier === 'GROUP_ADMIN' ? a.groupIdx : undefined,
            },
            c.myAdminDoc,
            { activeAssignmentId: ui.activeAssignmentId, knownUnits: allUnits }
          );
          c.onTriggerToast('Yetkisi alındı', r.adminDoc.name);
        } catch (err) {
          c.setAuthError(c.formatFriendlyError(err, 'Yetki alınamadı.'));
        }
      }
    );
  };
  const exportList = async () => {
    const cell = (v: string) => `"${v.replace(/"/g, '""')}"`;
    const lines = [['Ad', 'E-posta', 'Görevi', 'Yeri', 'Durumu', 'Ekleyen', 'Yetkileri'].map(cell).join(';')];
    shown.forEach((r) =>
      r.visibleAssignments.forEach((a) =>
        lines.push(
          [
            r.adminDoc.name,
            r.adminDoc.email,
            roleName(a.adminRole),
            placeOf(a),
            accountStatus(r.adminDoc) || 'Etkin',
            r.adminDoc.addedByEmail || '',
            a.permissions.map(permissionName).join(', '),
          ]
            .map(cell)
            .join(';')
        )
      )
    );
    const res = await saveOrShareFile({
      fileName: `yoneticiler_${toISODate(new Date())}.csv`,
      mimeType: 'text/csv',
      textContent: `\uFEFF${lines.join('\r\n')}`,
      mode: 'download',
      title: 'Yönetici listesi',
      text: 'Yönetici listesi',
      dialogTitle: 'Yönetici listesini kaydet',
    });
    if (!res.ok) c.onTriggerToast('Liste indirilemedi', res.error || 'Yeniden dene.');
  };

  const list = (
    <section className="flex flex-col gap-3 min-w-0">
      <div className="flex items-center gap-2">
        {records.length > 6 ? (
          <SearchInput className="flex-1" value={query} onChange={setQuery} placeholder="Ad, görev ya da yer ara" label="Yönetici ara" />
        ) : (
          <span className="flex-1 text-[15px] text-ya-sub">{records.length ? `${records.length} kişi` : ''}</span>
        )}
        {!draft && may('admin.create') && !wide && (
          <Btn kind="solid" icon={<Plus className="w-[18px] h-[18px]" aria-hidden="true" />} onClick={startNew}>
            Ekle
          </Btn>
        )}
        <MoreMenu
          label="Yönetici işlemleri"
          items={[
            isSuperAdmin && !c.isReadOnlyPreviewMode && records.length > 0 && { label: 'Süre, askı ve devir', onClick: () => setBulk([]) },
            c.canPreviewAdminPanels && c.onOpenPersonnelPanelPicker && { label: 'Bir yöneticinin panelini önizle', onClick: c.onOpenPersonnelPanelPicker },
            may('admin.export') && records.length > 0 && { label: 'Listeyi indir', onClick: () => void exportList() },
          ]}
        />
      </div>
      {shown.length === 0 ? (
        <Empty>{records.length === 0 ? 'Senin eklediğin ya da görebildiğin yönetici yok.' : 'Aramana uyan yönetici yok.'}</Empty>
      ) : (
        <Card>
          {shown.map((r) =>
            r.visibleAssignments.map((a) => {
              const status = accountStatus(r.adminDoc);
              return (
                <div key={`${r.adminDoc.email}-${a.id}`} className="pl-4 pr-1.5 py-2 min-h-[62px] flex items-center gap-2 border-t border-ya-line first:border-t-0">
                  <div className="flex-1 min-w-0">
                    <p className="text-[15px] font-semibold leading-snug break-words">{r.adminDoc.name || r.adminDoc.email}</p>
                    <p className="text-sm leading-snug text-ya-sub break-words">
                      {roleName(a.adminRole)}, {placeOf(a)}
                    </p>
                    {(status || r.normalized.needsReview) && (
                      <p className="text-sm font-semibold text-ya-red">{status || 'Eski kayıt. Görevini yeniden seç.'}</p>
                    )}
                  </div>
                  <MoreMenu
                    label={`${r.adminDoc.name} için işlemler`}
                    items={[
                      r.canCallerModify && may('admin.edit') && { label: 'Görevini düzenle', onClick: () => startEdit(r, a) },
                      isSuperAdmin && !c.isReadOnlyPreviewMode && { label: 'Süre, askı ve devir', onClick: () => setBulk([r.adminDoc.email]) },
                      r.canCallerModify && may('admin.delete') && { label: 'Yetkisini al', danger: true, onClick: () => remove(r, a) },
                    ]}
                  />
                </div>
              );
            })
          )}
        </Card>
      )}
      {isSuperAdmin && (
        <LinkBtn className="self-start" onClick={() => c.navigateToSection('security_data')}>
          Yetki değişikliklerinin geçmişi
        </LinkBtn>
      )}
    </section>
  );

  const form = draft && <AdminForm key={draft.assignmentId || 'yeni'} c={c} draft={draft} setDraft={setDraft} presetFor={presetFor} onDone={() => setDraft(null)} />;

  return (
    <>
      {wide ? (
        <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)] gap-6 items-start">
          {list}
          {form ? (
            <Card className="px-4 pt-3.5 pb-4 flex flex-col gap-4">
              <H2>{draft!.assignmentId ? `${draft!.name}, görevini düzenle` : 'Yönetici ekle'}</H2>
              {form}
            </Card>
          ) : (
            may('admin.create') && (
              <Btn kind="solid" className="justify-self-start" icon={<Plus className="w-[18px] h-[18px]" aria-hidden="true" />} onClick={startNew}>
                Yönetici ekle
              </Btn>
            )
          )}
        </div>
      ) : (
        <>
          {list}
          {form && (
            <Sheet isLight={c.isLight} title={draft!.assignmentId ? 'Görevini düzenle' : 'Yönetici ekle'} onClose={() => setDraft(null)}>
              {form}
            </Sheet>
          )}
        </>
      )}
      {bulk && <AccountToolsSheet c={c} selected={bulk} setSelected={setBulk} onClose={() => setBulk(null)} />}
    </>
  );
};

const AdminForm: React.FC<{
  c: AdminConsole;
  draft: Draft;
  setDraft: React.Dispatch<React.SetStateAction<Draft | null>>;
  presetFor: (role: AdminAuthorityRole, tier: Tier) => AdminPermissionKey[];
  onDone: () => void;
}> = ({ c, draft: d, setDraft, presetFor, onDone }) => {
  const { uiContext: ui, allUnits, isSuperAdmin } = c;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [advanced, setAdvanced] = useState(false);
  const set = (patch: Partial<Draft>) => {
    setError('');
    setDraft((prev) => (prev ? { ...prev, ...patch } : prev));
  };

  const units = useMemo(
    () => allUnits.filter((u) => canAdminManageUnit(u, c.myAdminDoc, isSuperAdmin, { activeAssignmentId: ui.activeAssignmentId, knownUnits: allUnits })),
    [allUnits, c.myAdminDoc, isSuperAdmin, ui.activeAssignmentId]
  );
  const unit = units.find((u) => u.id === d.unitId) || null;
  const canProvince = ui.delegableTiers.includes('PROVINCE_ADMIN');
  const canUnit = ui.delegableTiers.includes('INSTITUTION_ADMIN');
  const roles = ROLES.filter((r) => {
    if (r.id === 'GROUP_SUPERVISOR') return ui.delegableTiers.includes('GROUP_ADMIN');
    if (r.id === 'DIRECTOR' || r.id === 'TEST_ADMIN') return isSuperAdmin;
    return canUnit;
  });
  const provinceRole = d.role === 'DIRECTOR' || d.role === 'BUREAU_ADMIN' || d.role === 'QUALITY_COORD';

  const pickRole = (role: AdminAuthorityRole) => {
    const tier: Tier = role === 'GROUP_SUPERVISOR' ? 'GROUP_ADMIN' : role === 'DIRECTOR' && canProvince ? 'PROVINCE_ADMIN' : 'INSTITUTION_ADMIN';
    set({ role, tier, permissions: presetFor(role, tier) });
  };
  const pickPlace = (value: string) => {
    if (value === 'province') set({ tier: 'PROVINCE_ADMIN', institutionType: 'ALL', permissions: presetFor(d.role, 'PROVINCE_ADMIN') });
    else {
      const next = units.find((u) => u.id === value);
      const tier: Tier = d.role === 'GROUP_SUPERVISOR' ? 'GROUP_ADMIN' : 'INSTITUTION_ADMIN';
      set({
        tier,
        unitId: value,
        city: next?.city || d.city,
        groupIdx: 0,
        ...(tier !== d.tier ? { permissions: presetFor(d.role, tier) } : {}),
      });
    }
  };

  const province = d.tier === 'PROVINCE_ADMIN';
  const target = province ? null : unit;
  const boundCity = ui.hierarchyTier === 'PROVINCE_ADMIN' || ui.hierarchyTier === 'INSTITUTION_ADMIN';
  const scope = {
    city: boundCity ? ui.activeCity || d.city : target?.city || d.city,
    unitId: target?.id || '',
    unitCode: province ? '' : target?.unitCode || ui.activeUnitCode || '',
    institutionType: (province ? d.institutionType : target?.institutionType || ui.activeInstitutionType || 'CAGRI_ALICI') as 'ALL' | InstitutionType,
    groupIdx: d.tier === 'GROUP_ADMIN' ? d.groupIdx : -1,
  };

  const problem = useMemo(() => {
    const operation = d.assignmentId ? 'admin.edit' : 'admin.create';
    if (!ROLES.some((r) => r.id === d.role)) return 'Ne yapabileceğini seç.';
    if (!province && !target) return 'Birim seç.';
    if (!ui.canManageAdmins || (!isSuperAdmin && !ui.effectivePermissions.includes(operation))) return 'Yönetici ekleme yetkin yok.';
    const check = canDelegateAssignment({
      callerAdminDoc: c.myAdminDoc,
      callerIsSuperAdmin: isSuperAdmin,
      callerEmail: c.effectiveAdminEmail,
      activeCallerAssignmentId: ui.activeAssignmentId,
      operation,
      candidateAssignment: {
        id: d.assignmentId || 'preview_assign',
        tier: d.tier,
        adminRole: d.role,
        ...scope,
        permissions: d.permissions,
        assignedByEmail: (c.effectiveAdminEmail || ROOT_SUPER_ADMIN_EMAIL).trim().toLowerCase(),
      },
      knownUnits: allUnits,
    });
    return check.allowed ? '' : check.reason || 'Bu görevi veremezsin.';
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [d, target, ui, isSuperAdmin, allUnits]);

  const save = async () => {
    const email = d.email.trim().toLowerCase();
    const name = d.name.trim();
    if (name.length < 2) return setError('Adını ve soyadını yaz.');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return setError('Giriş yaptığı e-postayı tam yaz.');
    if (d.permissions.length === 0) return setError('En az bir yetki seç.');
    if (problem) return setError(problem);
    const existing = c.allAuthorizedAdmins.find((a) => a.email.trim().toLowerCase() === email);
    if (existing && !d.assignmentId) {
      const count = normalizeAuthorizedAdminDoc(existing, allUnits).effectiveAssignments.length;
      if (count >= MAX_ADMIN_ASSIGNMENTS) return setError(`Bir kişinin en çok ${MAX_ADMIN_ASSIGNMENTS} görevi olabilir.`);
      if (!isSuperAdmin && count >= 1) return setError('Bu kişinin zaten bir görevi var. İkinci görevi yalnız süper yönetici verir.');
    }
    setBusy(true);
    try {
      await upsertAdminScopedAssignmentInCloud(
        {
          email,
          name,
          hierarchyTier: d.tier,
          adminRole: d.role,
          city: scope.city,
          unitId: scope.unitId,
          unitCode: scope.unitCode,
          institutionType: scope.institutionType,
          assignedGroupIdx: scope.groupIdx,
          permissions: d.tier === 'GROUP_ADMIN' ? d.permissions.filter((p) => p !== 'admin.panel.access') : d.permissions,
          assignmentId: d.assignmentId || undefined,
        },
        c.myAdminDoc,
        { activeAssignmentId: ui.activeAssignmentId, knownUnits: allUnits }
      );
      c.onTriggerToast(d.assignmentId ? 'Görevi değişti' : 'Yönetici eklendi', `${name}, ${roleName(d.role).toLocaleLowerCase('tr-TR')}`);
      onDone();
    } catch (err) {
      setError(c.formatFriendlyError(err, 'Yönetici kaydedilemedi.'));
    } finally {
      setBusy(false);
    }
  };

  const toggle = (key: AdminPermissionKey, on: boolean) => set({ permissions: on ? [...d.permissions, key] : d.permissions.filter((p) => p !== key) });
  const allowed = ui.delegablePermissions.filter((p) => d.tier !== 'GROUP_ADMIN' || p !== 'admin.panel.access');
  const names = [...new Set((unit ? c.flatPersonnelList : []).map((p) => p.name))];
  const place = province ? `${scope.city} ilindeki bütün birimlerde` : `${target?.name || ''}${d.tier === 'GROUP_ADMIN' ? ` ${target?.groupNames[d.groupIdx] || `${d.groupIdx + 1}. Grup`}` : ''} için`;

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Kim?">
          <TextInput list="yonetici-adlari" autoComplete="off" maxLength={100} placeholder="Adı soyadı" value={d.name} onChange={(e) => set({ name: e.target.value })} />
          <datalist id="yonetici-adlari">
            {names.map((n) => (
              <option key={n} value={n} />
            ))}
          </datalist>
        </Field>
        <Field label="Giriş yaptığı e-posta">
          <TextInput
            type="email"
            inputMode="email"
            autoComplete="off"
            maxLength={120}
            disabled={Boolean(d.assignmentId)}
            value={d.email}
            onChange={(e) => set({ email: e.target.value })}
          />
        </Field>
      </div>
      <div className="flex flex-col gap-2">
        <span className="text-[15px] lg:text-sm font-bold">Ne yapabilsin?</span>
        <RadioCards label="Ne yapabilsin?" className="grid gap-2" value={d.role} options={roles} onChange={pickRole} />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Nerede?">
          <Select value={province ? 'province' : d.unitId} onChange={(e) => pickPlace(e.target.value)}>
            <option value="">Birim seç</option>
            {canProvince && provinceRole && <option value="province">Bütün il</option>}
            {(isSuperAdmin || d.role !== 'DIRECTOR' ? units : []).map((u) => (
              <option key={u.id} value={u.id}>
                {u.name}
              </option>
            ))}
          </Select>
        </Field>
        {d.tier === 'GROUP_ADMIN' && target && (
          <Field label="Hangi grup?">
            <Select value={d.groupIdx} onChange={(e) => set({ groupIdx: Number(e.target.value) })}>
              {Array.from({ length: target.numGroups }, (_, g) => (
                <option key={g} value={g}>
                  {target.groupNames[g] || `${g + 1}. Grup`}
                </option>
              ))}
            </Select>
          </Field>
        )}
        {province && (
          <>
            <Field label="Hangi il?">
              <Select value={scope.city} disabled={boundCity} onChange={(e) => set({ city: e.target.value })}>
                {!TURKISH_PROVINCES.some((p) => normalizeCityKeyTR(p.name) === normalizeCityKeyTR(scope.city)) && <option value={scope.city}>{scope.city || 'İl seç'}</option>}
                {TURKISH_PROVINCES.map((p) => (
                  <option key={p.name} value={p.name}>
                    {p.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Hangi birimler?">
              <Select value={d.institutionType} onChange={(e) => set({ institutionType: e.target.value as Draft['institutionType'] })}>
                <option value="ALL">İldeki bütün birimler</option>
                {INSTITUTION_TYPES.map((t) => (
                  <option key={t.id} value={t.id}>
                    Yalnız {t.label}
                  </option>
                ))}
              </Select>
            </Field>
          </>
        )}
      </div>

      <div className="flex flex-col gap-2.5">
        <LinkBtn className="self-start" aria-expanded={advanced} onClick={() => setAdvanced((v) => !v)}>
          {advanced ? 'Yetki listesini kapat' : `Yetkileri tek tek seç (${d.permissions.length})`}
        </LinkBtn>
        {advanced && (
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap gap-2">
              <Btn onClick={() => set({ permissions: presetFor(d.role, d.tier) })}>Göreve göre</Btn>
              <Btn onClick={() => set({ permissions: allowed.filter((p) => p.endsWith('.view') || p === 'admin.panel.access') })}>Yalnız görsün</Btn>
              <Btn onClick={() => set({ permissions: allowed })}>Hepsi</Btn>
            </div>
            {[{ id: 'special', title: 'Panel ve onaylar' }, ...MODULES].map((m) => {
              const keys = allowed.filter((p) => (m.id === 'special' ? Boolean(SPECIAL[p]) : p.startsWith(`${m.id}.`) && !SPECIAL[p]));
              if (keys.length === 0) return null;
              return (
                <fieldset key={m.id} className="min-w-0">
                  <legend className="text-sm font-bold pb-0.5">{m.title}</legend>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-3">
                    {keys.map((key) => (
                      <CheckRow key={key} checked={d.permissions.includes(key)} onChange={(on) => toggle(key, on)}>
                        {SPECIAL[key] || ACTIONS[key.split('.')[1]] || key}
                      </CheckRow>
                    ))}
                  </div>
                </fieldset>
              );
            })}
          </div>
        )}
      </div>

      {error ? (
        <Notice tone="error">{error}</Notice>
      ) : (
        d.name.trim() && !problem && (
          <p className="text-[15px] leading-relaxed">
            {d.name.trim()}, {place} {roleName(d.role).toLocaleLowerCase('tr-TR')} olacak.
            {d.tier === 'GROUP_ADMIN' && ' Onayları kendi personel ekranından verir.'}
          </p>
        )
      )}
      {!error && problem && (province || target) && <Notice>{problem}</Notice>}
      <div className="flex gap-2.5">
        <Btn className="flex-1" disabled={busy} onClick={onDone}>
          Vazgeç
        </Btn>
        <Btn kind="green" className="flex-1" busy={busy} disabled={Boolean(problem) || c.isReadOnlyPreviewMode} onClick={() => void save()}>
          {d.assignmentId ? 'Kaydet' : 'Yönetici yap'}
        </Btn>
      </div>
    </>
  );
};

/** Yalnız süper yönetici: süre verme, askıya alma, sorumluluğu devretme, bir yetkiyi topluca alma. */
const AccountToolsSheet: React.FC<{ c: AdminConsole; selected: string[]; setSelected: (emails: string[]) => void; onClose: () => void }> = ({
  c,
  selected,
  setSelected,
  onClose,
}) => {
  const [task, setTask] = useState<'period' | 'suspend' | 'resume' | 'transfer' | 'revoke'>('period');
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [owner, setOwner] = useState('');
  const [permission, setPermission] = useState<AdminPermissionKey>('admin.create');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => setError(''), [task, selected]);
  const accounts = c.allAuthorizedAdmins;

  const save = async () => {
    if (selected.length === 0) return setError('En az bir kişi seç.');
    if (selected.length > 50) return setError('Tek seferde en çok 50 kişi seçebilirsin.');
    if (task === 'transfer' && !owner) return setError('Sorumluluğu kimin alacağını seç.');
    const change: AdminChange =
      task === 'period'
        ? {
            kind: 'period',
            startsAtMs: start ? new Date(`${start}T00:00`).getTime() : 0,
            endsAtMs: end ? new Date(`${end}T23:59`).getTime() : Number.MAX_SAFE_INTEGER,
          }
        : task === 'transfer'
        ? { kind: 'transfer', owner }
        : task === 'revoke'
        ? { kind: 'revoke', permission }
        : { kind: 'status', suspended: task === 'suspend' };
    setBusy(true);
    try {
      await changeAdminAccounts(selected, change);
      c.onTriggerToast('Kaydedildi', `${selected.length} yöneticinin bütün görevlerine uygulandı.`);
      onClose();
    } catch (err) {
      setError(c.formatFriendlyError(err, 'İşlem kaydedilemedi.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet
      isLight={c.isLight}
      title="Süre, askı ve devir"
      onClose={onClose}
      footer={
        <div className="flex gap-2.5 sm:justify-end">
          <Btn className="flex-1 sm:flex-none" disabled={busy} onClick={onClose}>
            Vazgeç
          </Btn>
          <Btn kind={task === 'suspend' || task === 'revoke' ? 'dangerSolid' : 'green'} className="flex-1 sm:flex-none" busy={busy} onClick={() => void save()}>
            {task === 'suspend' ? 'Askıya al' : task === 'resume' ? 'Askıdan çıkar' : task === 'transfer' ? 'Devret' : task === 'revoke' ? 'Yetkiyi al' : 'Süreyi kaydet'}
          </Btn>
        </div>
      }
    >
      <Field label="Ne yapılacak?">
        <Select value={task} onChange={(e) => setTask(e.target.value as typeof task)}>
          <option value="period">Görev süresi ver</option>
          <option value="suspend">Geçici olarak askıya al</option>
          <option value="resume">Askıdan çıkar</option>
          <option value="transfer">Yönetim sorumluluğunu devret</option>
          <option value="revoke">Bir yetkiyi al</option>
        </Select>
      </Field>
      {task === 'period' && (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Başlangıç" hint="Boşsa hemen başlar">
            <TextInput type="date" value={start} onChange={(e) => setStart(e.target.value)} />
          </Field>
          <Field label="Bitiş" hint="Boşsa süresiz">
            <TextInput type="date" value={end} min={start || undefined} onChange={(e) => setEnd(e.target.value)} />
          </Field>
        </div>
      )}
      {task === 'transfer' && (
        <Field label="Kim devralacak?" hint="Seçtiğin yöneticileri bundan sonra bu kişi yönetir.">
          <Select value={owner} onChange={(e) => setOwner(e.target.value)}>
            <option value="">Kişi seç</option>
            {accounts
              .filter((a) => !selected.includes(a.email) && a.permissions?.includes('admin.create') && !a.suspended)
              .map((a) => (
                <option key={a.email} value={a.email}>
                  {a.name}, {a.email}
                </option>
              ))}
          </Select>
        </Field>
      )}
      {task === 'revoke' && (
        <Field label="Hangi yetki?">
          <Select value={permission} onChange={(e) => setPermission(e.target.value as AdminPermissionKey)}>
            {c.uiContext.delegablePermissions.map((key) => (
              <option key={key} value={key}>
                {permissionName(key)}
              </option>
            ))}
          </Select>
        </Field>
      )}
      <fieldset className="min-w-0 flex flex-col gap-1">
        <legend className="text-[15px] lg:text-sm font-bold pb-1">Kimler?</legend>
        <Card className="px-3.5">
          {accounts.map((a) => (
            <CheckRow
              key={a.email}
              checked={selected.includes(a.email)}
              onChange={(on) => setSelected(on ? [...selected, a.email] : selected.filter((x) => x !== a.email))}
            >
              {a.name}
              {accountStatus(a) && <span className="text-ya-sub">, {accountStatus(a).toLocaleLowerCase('tr-TR')}</span>}
            </CheckRow>
          ))}
        </Card>
      </fieldset>
      <Note>Seçilen kişilerin bütün görevlerine uygulanır.</Note>
      {error && <Notice tone="error">{error}</Notice>}
    </Sheet>
  );
};
