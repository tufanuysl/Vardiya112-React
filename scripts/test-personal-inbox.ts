import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { AuthorizedAdminDoc, InstitutionUnitDoc, UnitLeaveRequestDoc } from '../src/types';
import {
  addressedTo,
  inboxAction,
  inboxGroups,
  uniqueGroup,
  type InboxOwner,
} from '../src/utils/personalInboxPolicy';
import { canUserSignCurrentStage } from '../src/utils/approvalWorkflow';
import {
  resolveViewerPrivateQueryScope,
  setActiveAdminAssignmentId,
  setCachedLoadedUnitsForPermissions,
} from '../src/services/institutionUnitService';
const unit = {
  id: 'unitA',
  city: 'Ankara',
  unitCode: 'A112',
  institutionType: 'CAGRI_ALICI',
  numGroups: 2,
  groupNames: ['1. Grup', '2. Grup'],
  groupMembers: ['Ali Can', 'Ayşe Kaya, Işıl Çelik'],
} as InstitutionUnitDoc;
const owner: InboxOwner = {
  unitId: unit.id,
  name: 'Ayşe Kaya',
  uid: 'ayse',
  group: 1,
  preview: false,
  supervised: [],
};
const req = {
  unitId: unit.id,
  personName: 'Ali Can',
  requesterUid: 'ali',
  type: 'Nöbet Değişimi',
  groupIdx: 0,
  swapWithPerson: owner.name,
  partnerUid: owner.uid,
  partnerGroupIdx: 1,
  status: 'PENDING_PARTNER',
} as UnitLeaveRequestDoc;
const gs = { ...req, status: 'PENDING_GS' as const };
const task = {
  tier: 'GROUP_ADMIN',
  id: 'job',
  adminRole: 'GROUP_SUPERVISOR',
  city: unit.city,
  unitCode: unit.unitCode,
  unitId: unit.id,
  institutionType: unit.institutionType,
  permissions: ['leave.approve_gs'],
  groupIdx: 0,
  assignedByEmail: 'manager@example.org',
};
const admin = {
  name: owner.name,
  email: 'ayse@example.org',
  assignments: [task],
} as unknown as AuthorizedAdminDoc;
test('Karşı personel için UID, isim ve kurum birlikte eşleşmeli', () => {
  assert.ok(inboxAction(owner, req));
  for (const change of [{ uid: 'other' }, { name: 'Ali Can' }, { unitId: 'unitB' }, { uid: '' }])
    assert.ok(!inboxAction({ ...owner, ...change }, req));
  assert.ok(!inboxAction(owner, { ...req, partnerUid: '' }));
});
test('Hesapsız önizlemede başka personelin bildirimi gösterilmez', () => {
  const preview = { ...owner, uid: '', name: 'Işıl Çelik', preview: true };
  assert.equal(uniqueGroup(unit, preview.name), 1);
  assert.ok(!inboxAction(preview, req));
  const r = { ...req, swapWithPerson: preview.name, partnerUid: undefined };
  assert.ok(inboxAction(preview, r));
  assert.ok(!inboxAction(preview, { ...r, partnerGroupIdx: 0 }));
  assert.ok(!inboxAction(preview, gs));
  assert.ok(!inboxAction(null, r));
});
test('Grup sorumlusu sadece atandığı grubu görür', () => {
  const supervised = inboxGroups(unit, owner.name, admin);
  assert.deepEqual(supervised, [0]);
  assert.ok(inboxAction({ ...owner, supervised }, gs));
  assert.ok(!inboxAction({ ...owner, supervised: [1] }, gs));
  assert.deepEqual(inboxGroups(unit, 'Işıl Çelik', admin), []);
  assert.deepEqual(inboxGroups(unit, owner.name, { ...admin, suspended: true }), []);
  assert.deepEqual(
    inboxGroups(unit, owner.name, {
      ...admin,
      assignments: [{ ...admin.assignments![0], adminRole: 'TEST_ADMIN' }],
    }),
    [],
  );
});
test('Aynı talebi imzalamış kişi ikinci aşamada bildirim almaz', () => {
  const signed = {
    ...gs,
    approvals: { partner: { signerUid: owner.uid, approved: true } },
  } as UnitLeaveRequestDoc;
  assert.ok(!inboxAction({ ...owner, supervised: [0] }, signed));
  assert.ok(!inboxAction({ ...owner, supervised: [0] }, { ...gs, requesterUid: owner.uid }));
});
test('Ret ve kişisel dilekçe aynı isimli başka hesaba taşınmaz', () => {
  const rejected = { ...req, status: 'REJECTED' as const };
  assert.ok(!addressedTo(owner, rejected));
  assert.ok(addressedTo({ ...owner, name: 'Ali Can', uid: 'ali' }, rejected));
  assert.ok(!addressedTo({ ...owner, name: 'Ali Can' }, rejected));
  assert.ok(!addressedTo(owner, { ...req, partnerUid: 'other' }, true));
});
test('Çok birimli yetkili GS bilinen birimler geç yüklense de ve isimde fazladan boşluk olsa da kendi grubunu görür', () => {
  const unitB = {
    ...unit,
    id: 'unitB',
    unitCode: 'B112',
  } as InstitutionUnitDoc;
  const multiAdmin = {
    ...admin,
    name: '  Ayşe   Kaya  ',
    assignments: [
      task,
      {
        ...task,
        id: 'jobB',
        unitId: unitB.id,
        unitCode: unitB.unitCode,
        groupIdx: 1,
      },
    ],
  } as unknown as AuthorizedAdminDoc;

  // İsimde fazladan boşluk olsa dahi hem uniqueGroup/addressedTo/inboxAction hem inboxGroups doğru eşleşir
  assert.equal(uniqueGroup(unit, '  Ayşe   Kaya '), 1);
  assert.ok(inboxAction({ ...owner, name: 'Ayşe   Kaya' }, req));

  // Birim geç yüklenmesi: knownUnits eksik (sadece [unit]) iken multi-unit görev henüz çözümlenmez;
  // tüm birimler yüklendiğinde ([unit, unitB]) her kurumdaki gerçek grup yetkisi açılır.
  assert.deepEqual(inboxGroups(unit, 'Ayşe Kaya', multiAdmin, [unit]), []);
  assert.deepEqual(inboxGroups(unit, 'Ayşe Kaya', multiAdmin, [unit, unitB]), [0]);
  assert.deepEqual(inboxGroups(unitB, 'Ayşe   Kaya', multiAdmin, [unit, unitB]), [1]);

  // Birim önbelleği boşken 'self' olan kapsam, birimler yüklendiğinde 'group_admin' kapsamına yükselir
  setActiveAdminAssignmentId(null);
  setCachedLoadedUnitsForPermissions([]);
  try {
    const beforeLoad = resolveViewerPrivateQueryScope({
      unitId: unit.id,
      unit,
      user: { uid: owner.uid, email: 'ayse@example.org', emailVerified: true },
      myAdminDoc: multiAdmin,
      isSuperAdmin: false,
      activeAssignmentId: null,
      knownUnits: [],
      requiredPerms: ['leave.view', 'leave.approve_gs'],
    });
    assert.equal(beforeLoad.mode, 'self');

    setCachedLoadedUnitsForPermissions([unit, unitB]);
    const afterLoad = resolveViewerPrivateQueryScope({
      unitId: unit.id,
      unit,
      user: { uid: owner.uid, email: 'ayse@example.org', emailVerified: true },
      myAdminDoc: multiAdmin,
      isSuperAdmin: false,
      activeAssignmentId: null,
      knownUnits: [unit, unitB],
      requiredPerms: ['leave.view', 'leave.approve_gs'],
    });
    assert.equal(afterLoad.mode, 'group_admin');
    assert.deepEqual(afterLoad.groupIdxs, [0]);
  } finally {
    setActiveAdminAssignmentId(null);
    setCachedLoadedUnitsForPermissions([]);
  }
});
test('Birim Sorumlusu (UNIT_SUPERVISOR) unitId veya legacy kurum türü kapsamı ile tüm grupları görür', () => {
  const unitSupervisorWithId = {
    name: owner.name,
    email: 'ayse@example.org',
    assignments: [
      {
        id: 'unit_sup_id',
        tier: 'INSTITUTION_ADMIN',
        adminRole: 'UNIT_SUPERVISOR',
        city: unit.city,
        unitId: unit.id,
        unitCode: '',
        institutionType: unit.institutionType,
        groupIdx: -1,
        permissions: ['leave.approve_gs', 'leave.view'],
        assignedByEmail: 'manager@example.org',
      },
    ],
  } as unknown as AuthorizedAdminDoc;
  assert.deepEqual(inboxGroups(unit, owner.name, unitSupervisorWithId, [unit]), [0, 1]);

  const unitSupervisorLegacy = {
    name: owner.name,
    email: 'ayse@example.org',
    adminRole: 'UNIT_SUPERVISOR',
    hierarchyTier: 'INSTITUTION_ADMIN',
    city: unit.city,
    unitCode: '',
    institutionType: unit.institutionType,
    permissions: ['leave.approve_gs', 'leave.view'],
  } as unknown as AuthorizedAdminDoc;
  assert.deepEqual(inboxGroups(unit, owner.name, unitSupervisorLegacy, [unit]), [0, 1]);
  assert.deepEqual(
    inboxGroups({ ...unit, institutionType: 'KMM_EKIPLER' }, owner.name, unitSupervisorLegacy, [unit]),
    [],
  );
  assert.deepEqual(
    inboxGroups({ ...unit, city: 'İzmir' }, owner.name, unitSupervisorLegacy, [unit]),
    [],
  );
});
test('Farklı kurumda aktif görev varken personel modunda activeAssignmentId null ile ezilir ve GS talepleri okunur', () => {
  const unitB = {
    ...unit,
    id: 'unitB',
    unitCode: 'B112',
  } as InstitutionUnitDoc;
  const multiGs = {
    name: owner.name,
    email: 'ayse@example.org',
    assignments: [
      task,
      {
        ...task,
        id: 'jobB',
        unitId: unitB.id,
        unitCode: unitB.unitCode,
        groupIdx: 1,
      },
    ],
  } as unknown as AuthorizedAdminDoc;

  setCachedLoadedUnitsForPermissions([unit, unitB]);
  setActiveAdminAssignmentId('jobB');
  try {
    const scope = resolveViewerPrivateQueryScope({
      unitId: unit.id,
      unit,
      user: { uid: owner.uid, email: 'ayse@example.org', emailVerified: true },
      myAdminDoc: multiGs,
      isSuperAdmin: false,
      activeAssignmentId: null,
      knownUnits: [unit, unitB],
      requiredPerms: ['leave.view', 'leave.approve_gs'],
    });
    assert.equal(scope.mode, 'group_admin');
    assert.deepEqual(scope.groupIdxs, [0]);

    const signCheck = canUserSignCurrentStage({
      req: { ...gs, type: 'İzin / Rapor', swapWithPerson: '', partnerUid: '' },
      workerName: owner.name,
      myAdminDoc: multiGs,
      isSuperAdmin: false,
      isAuthorizedAdmin: true,
      isAdminPortal: false,
      unit,
      authUser: { uid: owner.uid, email: 'ayse@example.org', emailVerified: true },
      knownUnits: [unit, unitB],
    });
    assert.equal(signCheck.canSign, true);
    assert.equal(signCheck.personalActionRole, 'GS');
  } finally {
    setActiveAdminAssignmentId(null);
    setCachedLoadedUnitsForPermissions([]);
  }
});
test('Kayıtlı ve kayıtsız personel önizlemesinde yalnızca kişinin gerçek yetkileri ve grup sınırı uygulanır', () => {
  // Kayıtlı personel önizlemesi (yetkili GS değil) -> kendi karşı onayını görür, GS talebini görmez
  const registeredRegularPreview: InboxOwner = {
    unitId: unit.id,
    name: owner.name,
    uid: owner.uid,
    group: 1,
    preview: true,
    supervised: [],
  };
  assert.ok(inboxAction(registeredRegularPreview, req));
  assert.ok(!inboxAction(registeredRegularPreview, { ...req, partnerUid: 'other' }));
  assert.ok(!inboxAction(registeredRegularPreview, { ...req, partnerUid: '' }));
  assert.ok(!inboxAction(registeredRegularPreview, gs));

  // Kayıtlı GS önizlemesi -> sadece gerçekte sorumlu olduğu grubun (0) talebini görür, grup 1 talebini görmez
  const registeredGsPreview: InboxOwner = {
    ...registeredRegularPreview,
    supervised: inboxGroups(unit, owner.name, admin, [unit]),
  };
  assert.ok(inboxAction(registeredGsPreview, gs));
  assert.ok(!inboxAction(registeredGsPreview, { ...gs, groupIdx: 1 }));

  // Kayıtsız personel önizlemesi (uid: '') -> yalnızca partnerUid olmayan ve kendi grubundaki PENDING_PARTNER talebini görür, GS aşamasını asla görmez
  const unregisteredPreview: InboxOwner = {
    unitId: unit.id,
    name: 'Işıl Çelik',
    uid: '',
    group: 1,
    preview: true,
    supervised: [0],
  };
  assert.ok(
    inboxAction(unregisteredPreview, {
      ...req,
      swapWithPerson: 'Işıl Çelik',
      partnerUid: '',
      partnerGroupIdx: 1,
    }),
  );
  assert.ok(
    !inboxAction(unregisteredPreview, {
      ...req,
      swapWithPerson: 'Işıl Çelik',
      partnerUid: 'claimed_uid',
      partnerGroupIdx: 1,
    }),
  );
  assert.ok(!inboxAction(unregisteredPreview, gs));
});

test('Doğrulanmış GS hesabında görünen ad farklı olsa da vekâleten açılan izin kutuya düşer', () => {
  const account = { ...admin, uid: owner.uid, name: 'Ayşe K.' };
  const supervised = inboxGroups(unit, owner.name, account, [unit], owner.uid);
  assert.deepEqual(supervised, [0]);
  assert.deepEqual(inboxGroups(unit, owner.name, account, [unit], 'other'), []);
  assert.deepEqual(inboxGroups(unit, owner.name, account), []);
  const preview = { ...owner, preview: true, supervised };
  const leave = {
    ...gs, type: 'İzin / Rapor', requesterUid: '',
    approvals: { applicant: { approved: true, signerUid: 'chief' } },
  } as UnitLeaveRequestDoc;
  assert.ok(inboxAction(preview, leave));
  assert.ok(!inboxAction(preview, { ...leave, groupIdx: 1 }));
  assert.ok(!inboxAction(preview, { ...leave, status: 'PENDING_BUREAU' }));
});
