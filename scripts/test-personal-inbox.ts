import { decision, type Mandate } from '../src/utils/delegationPolicy';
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
import { canUserSignCurrentStage, getUserSupervisedGroupIndices } from '../src/utils/approvalWorkflow';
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
  assert.ok(!inboxAction({ ...owner, supervised: [1] }, { ...gs, partnerGroupIdx: 0 }));
  // A swap between two groups reaches both supervisors until each has signed.
  const other = { ...gs, partnerUid: 'x', swapWithPerson: 'Veli Tan' };
  assert.ok(inboxAction({ ...owner, supervised: [1] }, other));
  const half = { ...other, approvals: { gs: { signerUid: 'x', approved: true } } } as UnitLeaveRequestDoc;
  assert.ok(inboxAction({ ...owner, supervised: [1] }, half));
  assert.ok(!inboxAction({ ...owner, supervised: [0] }, half));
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

test('Kişi bazlı birimde (Teknik/Güvenlik) GS farklı gruptaki personelin izin talebini görür ve imzalayabilir', () => {
  const techUnit = {
    id: 'techUnit',
    city: 'Ankara',
    unitCode: 'T112',
    institutionType: 'TEKNIK',
    groupCycleMode: 'TECHNICAL_5_2',
    numGroups: 3,
    groupNames: ['1. Grup', '2. Grup', '3. Grup'],
    groupMembers: ['Balı Çelik', 'Veli Demir', 'Mehmet Ali Kaya'],
  } as unknown as InstitutionUnitDoc;

  const baliAdmin = {
    name: 'Balı Çelik',
    email: 'bali@example.org',
    assignments: [
      {
        id: 'bali_gs',
        tier: 'GROUP_ADMIN',
        adminRole: 'GROUP_SUPERVISOR',
        city: techUnit.city,
        unitId: techUnit.id,
        unitCode: techUnit.unitCode,
        institutionType: techUnit.institutionType,
        permissions: ['leave.view', 'leave.approve_gs'],
        groupIdx: 0,
        assignedByEmail: 'director@example.org',
      },
    ],
  } as unknown as AuthorizedAdminDoc;

  const mehmetLeave = {
    id: 'req_mehmet',
    unitId: techUnit.id,
    personName: 'Mehmet Ali Kaya',
    requesterUid: 'mehmet_uid',
    type: 'Yıllık İzin',
    groupIdx: 2,
    status: 'PENDING_GS',
  } as unknown as UnitLeaveRequestDoc;

  setCachedLoadedUnitsForPermissions([techUnit]);
  setActiveAdminAssignmentId(null);
  try {
    const scope = resolveViewerPrivateQueryScope({
      unitId: techUnit.id,
      unit: techUnit,
      user: { uid: 'bali_uid', email: 'bali@example.org', emailVerified: true },
      myAdminDoc: baliAdmin,
      isSuperAdmin: false,
      activeAssignmentId: null,
      knownUnits: [techUnit],
      requiredPerms: ['leave.view', 'leave.approve_gs'],
    });
    assert.equal(scope.mode, 'group_admin');
    assert.deepEqual(scope.groupIdxs, [0, 1, 2]);

    const supervised = inboxGroups(techUnit, 'Balı Çelik', baliAdmin, [techUnit], 'bali_uid');
    assert.deepEqual(supervised, [0, 1, 2]);

    const baliOwner: InboxOwner = {
      unitId: techUnit.id,
      name: 'Balı Çelik',
      uid: 'bali_uid',
      group: 0,
      preview: false,
      supervised,
    };
    assert.ok(inboxAction(baliOwner, mehmetLeave));

    const signCheck = canUserSignCurrentStage({
      req: mehmetLeave,
      workerName: 'Balı Çelik',
      myAdminDoc: { ...baliAdmin, uid: 'bali_uid' },
      isSuperAdmin: false,
      isAuthorizedAdmin: true,
      isAdminPortal: false,
      unit: techUnit,
      authUser: { uid: 'bali_uid', email: 'bali@example.org', emailVerified: true },
      knownUnits: [techUnit],
    });
    assert.equal(signCheck.canSign, true);
    assert.equal(signCheck.personalActionRole, 'GS');
  } finally {
    setActiveAdminAssignmentId(null);
    setCachedLoadedUnitsForPermissions([]);
  }
});

test('Türkçe/ASCII ve UID eşleşmesi korunur, kurum ve il yetkileri kişisel GS kutusunu genişletmez', () => {
  const baliAdmin = {
    name: 'Balı Çelik',
    email: 'bali@example.org',
    assignments: [
      {
        ...task,
        id: 'bali_job',
        groupIdx: 0,
      },
    ],
  } as unknown as AuthorizedAdminDoc;

  // Türkçe I/ı ve ş/ç ASCII katlaması
  assert.deepEqual(inboxGroups(unit, 'Bali Celik', baliAdmin, [unit]), [0]);
  assert.deepEqual(inboxGroups(unit, 'BALI ÇELİK', baliAdmin, [unit]), [0]);

  // Doğrulanmış oturumdan gelen uid, admin.name farklı olsa bile inboxGroups tarafından kabul edilir
  const withSessionUid = { ...baliAdmin, uid: 'bali_uid', name: 'B. Çelik' };
  assert.deepEqual(inboxGroups(unit, 'Balı Çelik', withSessionUid, [unit], 'bali_uid'), [0]);
  assert.deepEqual(inboxGroups(unit, 'Balı Çelik', withSessionUid, [unit], 'wrong_uid'), []);

  // Panelde GS onay yetkisi kişisel görev ataması değildir.
  const bureauWithGs = {
    name: 'Balı Çelik',
    email: 'bali@example.org',
    assignments: [
      {
        ...task,
        id: 'bureau_gs',
        tier: 'INSTITUTION_ADMIN',
        adminRole: 'BUREAU_ADMIN',
        groupIdx: -1,
      },
    ],
  } as unknown as AuthorizedAdminDoc;
  assert.deepEqual(inboxGroups(unit, 'Balı Çelik', bureauWithGs, [unit]), []);

  const provinceWithGs = {
    name: 'Balı Çelik',
    email: 'bali@example.org',
    assignments: [
      {
        ...task,
        id: 'prov_gs',
        tier: 'PROVINCE_ADMIN',
        adminRole: 'PROVINCE_ADMIN',
        unitId: '',
        unitCode: '',
        groupIdx: -1,
      },
    ],
  } as unknown as AuthorizedAdminDoc;
  assert.deepEqual(inboxGroups(unit, 'Balı Çelik', provinceWithGs, [unit]), []);

  const testAdminWithGs = {
    name: 'Balı Çelik',
    email: 'bali@example.org',
    assignments: [
      {
        ...task,
        id: 'test_gs',
        tier: 'INSTITUTION_ADMIN',
        adminRole: 'TEST_ADMIN',
        groupIdx: -1,
      },
    ],
  } as unknown as AuthorizedAdminDoc;
  assert.deepEqual(inboxGroups(unit, 'Balı Çelik', testAdminWithGs, [unit]), []);
});

test('getUserSupervisedGroupIndices e-posta doğrulamalı hesap sahibi ve kişi bazlı birimlerde yetkiyi korur', () => {
  const shortNameAdmin = {
    name: 'B. Çelik',
    email: 'bali@example.org',
    assignments: [
      {
        ...task,
        id: 'bali_gs',
        groupIdx: 0,
      },
    ],
  } as unknown as AuthorizedAdminDoc;

  const techUnit = {
    ...unit,
    id: 'tech2',
    institutionType: 'GUVENLIK',
    groupCycleMode: 'SECURITY_NWH',
    numGroups: 3,
    groupNames: ['1. Grup', '2. Grup', '3. Grup'],
    groupMembers: ['Balı Çelik', 'Veli Demir', 'Mehmet Ali Kaya'],
  } as unknown as InstitutionUnitDoc;

  const techAdmin = {
    ...shortNameAdmin,
    assignments: [
      {
        ...task,
        id: 'bali_tech_gs',
        unitId: techUnit.id,
        unitCode: techUnit.unitCode,
        institutionType: techUnit.institutionType,
        groupIdx: 0,
      },
    ],
  } as unknown as AuthorizedAdminDoc;

  assert.deepEqual(
    getUserSupervisedGroupIndices('Balı Çelik', techAdmin, techUnit, undefined, undefined, {
      authUser: { uid: 'bali_uid', email: 'bali@example.org', emailVerified: true },
      knownUnits: [techUnit],
    }),
    [0, 1, 2],
  );

  // Sahte veya eşleşmeyen e-posta ve uyuşmayan isimle yetki verilmez
  assert.deepEqual(
    getUserSupervisedGroupIndices('Balı Çelik', techAdmin, techUnit, undefined, undefined, {
      authUser: { uid: 'other_uid', email: 'other@example.org', emailVerified: true },
      knownUnits: [techUnit],
    }),
    [],
  );
  assert.deepEqual(
    getUserSupervisedGroupIndices('Balı Çelik', null, techUnit, undefined, undefined, {
      authUser: { uid: 'bali_uid', email: 'bali@example.org', emailVerified: true },
      knownUnits: [techUnit],
    }),
    [],
  );
});


import { bureauNoticeGroups, DIRECT_LABEL, directlyApproved } from '../src/utils/directApproval';
import { getWorkflowStepsForRequest } from '../src/utils/approvalWorkflow';

test('Doğrudan müdür onayı sadece yönetici ekranında ve karşı personel onayından sonra açılır', () => {
  const director = { ...admin, name: 'Müdür', uid: 'director', assignments: [{
    ...task, tier: 'INSTITUTION_ADMIN', adminRole: 'DIRECTOR', groupIdx: -1,
    permissions: ['admin.panel.access', 'leave.approve_director'],
  }] } as AuthorizedAdminDoc;
  const opts = { workerName: 'Müdür', myAdminDoc: director, isAdminPortal: true, unit,
    authUser: { uid: 'director', email: admin.email, emailVerified: true }, isAuthorizedAdmin: true };
  const leave = { ...gs, type: 'İzin / Rapor' as const };
  assert.ok(canUserSignCurrentStage({ ...opts, req: leave }).canDirectFinalApprove);
  assert.ok(!canUserSignCurrentStage({ ...opts, req: leave, isAdminPortal: false }).canDirectFinalApprove);
  assert.ok(!canUserSignCurrentStage({ ...opts, req: gs }).canDirectFinalApprove);
  assert.ok(!canUserSignCurrentStage({ ...opts, req }).canDirectFinalApprove);
  const swap = { ...gs, approvals: { partner: { approved: true, signerUid: 'other' } } } as UnitLeaveRequestDoc;
  assert.ok(canUserSignCurrentStage({ ...opts, req: swap }).canDirectFinalApprove);
  const approved = { ...swap, status: 'APPROVED', approvals: { ...swap.approvals,
    director: { approved: true, roleLabel: DIRECT_LABEL, signerUid: 'director' } } } as UnitLeaveRequestDoc;
  assert.ok(directlyApproved(approved));
  assert.equal(getWorkflowStepsForRequest(approved).filter(s => s.status === 'skipped').length, 2);
  assert.ok(!directlyApproved(swap));
});
test('Müdür bilgilendirmesi idari büronun kurum ve görevine bağlıdır', () => {
  const office = { ...admin, assignments: [{ ...task, tier: 'INSTITUTION_ADMIN',
    adminRole:'BUREAU_ADMIN', groupIdx:-1, permissions:['admin.panel.access','leave.approve_bureau'] }] } as AuthorizedAdminDoc;
  assert.deepEqual(bureauNoticeGroups(unit,office,null), [0,1]);
  assert.deepEqual(bureauNoticeGroups(unit,office,'other'), []);
  assert.deepEqual(bureauNoticeGroups({...unit,id:'other',unitCode:'X112'},office,null), []);
  assert.deepEqual(bureauNoticeGroups(unit,{...office,suspended:true},null), []);
  assert.deepEqual(bureauNoticeGroups(unit,admin,null), []);
});

test('2. gruptaki yöneticinin bireysel kutusuna 1. grup izinleri düşmez', () => {
  const province = { ...task, id: 'province', tier: 'PROVINCE_ADMIN', adminRole: 'PROVINCE_ADMIN',
    unitId: '', unitCode: '', groupIdx: -1 };
  const leave = { ...gs, type: 'İzin / Rapor' } as UnitLeaveRequestDoc;
  for (const assignments of [[province], [province, { ...task, groupIdx: 1 }]]) {
    const account = { ...admin, uid: owner.uid, assignments } as unknown as AuthorizedAdminDoc;
    const supervised = inboxGroups(unit, owner.name, account, [unit], owner.uid);
    assert.deepEqual(supervised, assignments.length === 1 ? [] : [1]);
    for (const preview of [false, true]) {
      const viewer = { ...owner, preview, supervised };
      assert.equal(inboxAction(viewer, leave), false);
      assert.equal(inboxAction(viewer, { ...gs, partnerGroupIdx: 0 }), false);
      assert.equal(inboxAction(viewer, { ...leave, groupIdx: 1 }), assignments.length === 2);
      assert.ok(inboxAction(viewer, req));
    }
  }
});

test('GS önizlemesinde talebi görmek vekâleten onay yetkisi vermez', () => {
  const viewer = { ...owner, preview: true, supervised: inboxGroups(unit, owner.name, admin, [unit]) };
  const leave = { ...gs, type: 'İzin / Rapor' } as UnitLeaveRequestDoc;
  const mandate: Mandate = {
    session: 'test', expires: Date.now() + 60000, personnel: true,
    targetUid: viewer.uid, name: viewer.name, email: admin.email, assignmentId: task.id, admin,
  };
  assert.ok(inboxAction(viewer, leave));
  assert.equal(decision({ ...mandate, admin: null }, unit, leave, 'root'), null);
  assert.equal(decision(mandate, unit, leave, 'ali'), null);
  assert.equal(decision(mandate, unit, { ...leave, groupIdx: 1 }, 'root'), null);
  assert.equal(decision(mandate, unit, leave, 'root')?.key, 'gs');
});
