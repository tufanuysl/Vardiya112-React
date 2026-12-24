import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { readFileSync } from 'node:fs';
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { serverTimestamp, type Firestore } from 'firebase/firestore';
import type { AuthorizedAdminDoc, InstitutionUnitDoc, UnitLeaveRequestDoc } from '../src/types';
import { canUserSignCurrentStage, getWorkflowStepsForRequest } from '../src/utils/approvalWorkflow';
import {
  advanceUnitLeaveRequestStageInCloud,
  deleteLeaveRequestInCloud,
  rejectOrDeleteUnitLeaveRequestInCloud,
  setServiceRuntimeTestContext,
  submitUnitLeaveRequestToCloud,
} from '../src/services/institutionUnitService';

let env: RulesTestEnvironment;
const unit = {
  id: 'birim1', unitCode: 'A112', city: 'Kütahya', name: 'Merkez', institutionType: 'CAGRI_ALICI',
  numGroups: 2, groupNames: ['1. Grup', '2. Grup'], groupMembers: ['Ayşe Kaya, Ali Can', 'Ece Işık, Veli Tan'],
} as InstitutionUnitDoc;
const technical = {
  ...unit, id: 'teknik', unitCode: 'T112', institutionType: 'TEKNIK', groupCycleMode: 'TECHNICAL_5_2',
} as InstitutionUnitDoc;
const units = [unit, technical, ...[2, 3, 4, 5].map((n) => ({ ...unit, id: 'birim' + n, unitCode: 'B11' + n }))];
const user = (uid: string) => ({ uid, email: uid + '@example.org', emailVerified: true });
const admin = (uid: string, name: string, task: object) => ({
  name, email: user(uid).email,
  // Four unrelated posts first, so every rule is exercised at the five-assignment maximum.
  assignments: [...[2, 3, 4, 5].map((n) => ({
    id: 'other' + n, tier: 'GROUP_ADMIN', adminRole: 'GROUP_SUPERVISOR', unitId: 'birim' + n, unitCode: 'B11' + n,
    city: unit.city, groupIdx: 1, institutionType: unit.institutionType,
    permissions: ['leave.approve_gs', 'leave.view'], assignedByEmail: 'owner@example.org',
  })), {
    id: 't', tier: 'GROUP_ADMIN', adminRole: 'GROUP_SUPERVISOR', unitId: unit.id, unitCode: unit.unitCode,
    city: unit.city, groupIdx: 0, institutionType: unit.institutionType,
    permissions: ['leave.approve_gs', 'leave.view'], assignedByEmail: 'owner@example.org', ...task,
  }],
}) as unknown as AuthorizedAdminDoc;
const office = (adminRole: string, permission: string) => ({
  tier: 'INSTITUTION_ADMIN', adminRole, groupIdx: -1, permissions: ['admin.panel.access', 'leave.view', permission],
});
const admins: Record<string, AuthorizedAdminDoc> = {
  ayse: admin('ayse', 'Ayşe Kaya', {}),
  ece: admin('ece', 'Ece Işık', { groupIdx: 1 }),
  buro: admin('buro', 'Büro Görevlisi', office('BUREAU_ADMIN', 'leave.approve_bureau')),
  mudur: admin('mudur', 'Kurum Müdürü', office('DIRECTOR', 'leave.approve_director')),
  teknik: admin('teknik', 'Teknik Sorumlu', {
    unitId: technical.id, unitCode: technical.unitCode, institutionType: 'TEKNIK', adminRole: 'UNIT_SUPERVISOR', groupIdx: 1,
  }),
};
const people: Record<string, [string, string, number]> = {
  ayse: ['Ayşe Kaya', 'ayse_kaya', 0], ali: ['Ali Can', 'ali_can', 0],
  ece: ['Ece Işık', 'ece_isik', 1], veli: ['Veli Tan', 'veli_tan', 1],
};
const db = (uid: string) => env.authenticatedContext(uid, { email: user(uid).email, email_verified: true }).firestore();
const stamp = (signerUid: string) => ({ approved: true, signerUid, signedBy: signerUid, roleLabel: 'Test' });
const record = (over: object) => ({
  unitId: unit.id, startDate: '2027-01-02', endDate: '2027-01-02', type: 'İzin / Rapor', personName: 'Ali Can',
  groupIdx: 0, swapWithPerson: '', swapTargetDate: '', swapShiftType: 'GUNDUZ', desc: '', status: 'PENDING_GS',
  requesterUid: 'ali', approvals: { applicant: stamp('ali') }, createdAt: new Date(), updatedAt: new Date(), ...over,
});
const swap = { type: 'Nöbet Değişimi', swapTargetDate: '2027-01-05' };
const requests = 'units/birim1/leaveRequests/';

async function seed(id: string, over: object = {}, unitId = unit.id) {
  const data = record({ unitId, ...over });
  await env.withSecurityRulesDisabled((ctx) => ctx.firestore().doc(`units/${unitId}/leaveRequests/${id}`).set(data));
  return { ...data, id } as unknown as UnitLeaveRequestDoc;
}
async function stored(id: string) {
  let data: Record<string, any> = {};
  await env.withSecurityRulesDisabled(async (ctx) => { data = (await ctx.firestore().doc(requests + id).get()).data()!; });
  return data;
}
function act(uid: string) {
  setServiceRuntimeTestContext({ db: db(uid) as unknown as Firestore, user: user(uid), knownUnits: units });
}
const inOffice = (uid: string) => uid === 'buro' || uid === 'mudur';
function permission(req: UnitLeaveRequestDoc, uid: string, target = unit, known: AuthorizedAdminDoc[] = []) {
  return canUserSignCurrentStage({
    req, workerName: admins[uid].name, myAdminDoc: admins[uid], isAuthorizedAdmin: true, isAdminPortal: inOffice(uid),
    unit: target, authUser: user(uid), knownUnits: units, authorizedAdmins: known,
  });
}
function approve(req: UnitLeaveRequestDoc, uid: string, target = unit) {
  act(uid);
  const p = permission(req, uid, target);
  assert.equal(p.canSign, true, p.reasonLabel);
  return advanceUnitLeaveRequestStageInCloud({
    reqDoc: req, unit: target, signerName: admins[uid].name, user: user(uid), myAdminDoc: admins[uid],
    activeAssignmentId: null, isAdminPortal: inOffice(uid), forceFinalApprove: p.canDirectFinalApprove,
    overrideNextStatus: p.personalNextStatus, overrideApprovalKey: p.personalApprovalKey,
  });
}
function submit(uid: string, over: object) {
  act(uid);
  return submitUnitLeaveRequestToCloud({
    unitId: unit.id, startDate: '2027-02-01', type: 'İzin / Rapor', personName: people[uid][0], groupIdx: people[uid][2],
    user: user(uid), ...over,
  });
}
async function rosterNotes(personName: string, type: string) {
  let rows: Record<string, any>[] = [];
  await env.withSecurityRulesDisabled(async (ctx) => {
    rows = (await ctx.firestore().collection('units/birim1/rosterNotes').get()).docs.map((d) => d.data());
  });
  return rows.filter((r) => r.personName === personName && r.type === type);
}

before(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-gs-flow-' + process.pid,
    firestore: { host: '127.0.0.1', port: 8080, rules: readFileSync('firestore.rules', 'utf8') },
  });
  await env.withSecurityRulesDisabled(async (ctx) => {
    const store = ctx.firestore();
    for (const u of units) await store.doc('units/' + u.id).set(u);
    for (const a of Object.values(admins)) await store.doc('authorizedAdmins/' + a.email).set(a);
    for (const [uid, [personName, personKey, group]] of Object.entries(people)) {
      await store.doc('userProfiles/' + uid).set({
        ownerUid: uid, activeUnitId: unit.id, personKey, myGroupIdx: group, verificationStatus: 'VERIFIED',
      });
      await store.doc('units/birim1/profileLocks/' + personKey).set({
        ownerUid: uid, unitId: unit.id, personKey, personName, groupIdx: group, verificationStatus: 'VERIFIED',
      });
    }
  });
});
after(async () => {
  setServiceRuntimeTestContext(null);
  await env.cleanup();
});

test('Kural: yetkili yalnızca kendi aşamasını kendi hesabıyla imzalar', async () => {
  await seed('stamp');
  const ref = db('ayse').doc(requests + 'stamp');
  const next = { status: 'PENDING_BUREAU', updatedAt: serverTimestamp() };
  await assertFails(ref.update(next));
  await assertFails(ref.update({ ...next, 'approvals.gs': stamp('baskasi') }));
  await assertFails(ref.update({ ...next, 'approvals.gs': stamp('ayse'), 'approvals.quality': stamp('buro') }));
  await assertFails(ref.update({ ...next, 'approvals.gs': stamp('ayse'), 'approvals.director': stamp('mudur') }));
  await assertFails(ref.update({ status: 'REJECTED', updatedAt: serverTimestamp(), 'approvals.director': stamp('mudur') }));
  await assertSucceeds(ref.update({ ...next, 'approvals.gs': stamp('ayse') }));

  await seed('partner', { ...swap, status: 'PENDING_PARTNER', swapWithPerson: 'Veli Tan', partnerUid: 'veli' });
  const partner = db('veli').doc(requests + 'partner');
  const forward = { status: 'PENDING_GS', updatedAt: serverTimestamp() };
  await assertFails(partner.update({ ...forward, 'approvals.partner': stamp('veli'), 'approvals.gs': stamp('ayse') }));
  await assertSucceeds(partner.update({ ...forward, 'approvals.partner': stamp('veli') }));
});

test('Kural: personel yalnızca kendi adına ve kendi grubunda talep açar', async () => {
  const write = (id: string, over: object, uid = 'ali') => db(uid).doc(requests + id).set({
    ...record({ requesterUid: uid, approvals: { applicant: stamp(uid) }, ...over }),
    createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
  });
  await assertFails(write('n1', { personName: 'Ece Işık', groupIdx: 1 }));
  await assertFails(write('n2', { groupIdx: 1 }));
  const pending = { ...swap, status: 'PENDING_PARTNER', swapWithPerson: 'Veli Tan', partnerGroupIdx: 1 };
  await assertFails(write('n3', { ...pending, partnerUid: 'ece' }));
  await assertSucceeds(write('n4', { ...pending, partnerUid: 'veli' }));
  await assertSucceeds(write('n5', {}));
  await assertSucceeds(write('n6', { personName: 'ECE  IŞIK', groupIdx: 1 }, 'ece'));
});

test('GS kendi talebinde taraf olduğunda aşamayı büro tamamlar', async () => {
  const own = await seed('own', { personName: 'Ayşe Kaya', requesterUid: 'ayse', approvals: { applicant: stamp('ayse') } });
  const withGs = await seed('withGs', {
    ...swap, swapWithPerson: 'Ayşe Kaya', partnerUid: 'ayse', partnerGroupIdx: 0,
    approvals: { applicant: stamp('ali'), partner: stamp('ayse') },
  });
  for (const req of [own, withGs]) {
    assert.equal(permission(req, 'ayse').canSign, false);
    assert.equal(permission(req, 'ece').canSign, false);
    assert.equal((await approve(req, 'buro')).nextStatus, 'PENDING_BUREAU');
    assert.equal((await stored(req.id)).approvals.gs.signerUid, 'buro');
    // The bureau officer who stood in cannot also give the bureau approval.
    assert.equal(permission({ ...req, ...(await stored(req.id)) } as UnitLeaveRequestDoc, 'buro').canSign, false);
  }
  assert.equal(permission(await seed('normal'), 'buro').canSign, false);
  // With known assignments, another supervisor of the same group keeps the stage.
  const second = admin('ikinci', 'İkinci Sorumlu', {});
  assert.equal(permission(own, 'buro', unit, [admins.ayse]).canSign, true);
  assert.equal(permission(own, 'buro', unit, [admins.ayse, second]).canSign, false);
});

test('İcap talebi yöneticiye gider, büro onayıyla çizelgeye işlenir', async () => {
  const id = await submit('ali', { type: 'İcap Nöbeti', startDate: '2027-03-01', endDate: '2027-03-03' });
  const req = { ...(await stored(id)), id } as UnitLeaveRequestDoc;
  assert.equal(req.status, 'PENDING');
  assert.deepEqual(await approve(req, 'buro'), { nextStatus: 'APPROVED', addedDays: 3 });
  assert.equal((await rosterNotes('Ali Can', 'İcap Nöbeti')).length, 3);

  // Requests filed before this change continue through the remaining stages.
  const old = await seed('oldIcap', { type: 'İcap Nöbeti', status: 'PENDING_BUREAU' });
  assert.equal((await approve(old, 'buro')).nextStatus, 'PENDING_DIRECTOR');
  // The bureau still cannot finalize official leave.
  await seed('official', { status: 'PENDING' });
  await assertFails(db('buro').doc(requests + 'official').update({
    status: 'APPROVED', 'approvals.director': stamp('buro'), updatedAt: serverTimestamp(),
  }));
});

test('Kişi bazlı birimde sorumlu, atandığı gruptan bağımsız onaylar ve reddeder', async () => {
  for (const groupIdx of [0, 1]) {
    const req = await seed('t' + groupIdx, { groupIdx }, technical.id);
    assert.equal((await approve(req, 'teknik', technical)).nextStatus, 'PENDING_BUREAU');
  }
  await seed('tr', {}, technical.id);
  act('teknik');
  await rejectOrDeleteUnitLeaveRequestInCloud(technical.id, 'tr', 'Uygun değil', '', 'Teknik Sorumlu', {
    unit: technical, myAdminDoc: admins.teknik, user: user('teknik'), activeAssignmentId: null,
  });
});

const crossed = {
  ...swap, swapWithPerson: 'Veli Tan', partnerUid: 'veli', partnerGroupIdx: 1,
  approvals: { applicant: stamp('ali'), partner: stamp('veli') },
};
const reload = async (req: UnitLeaveRequestDoc) => ({ ...(await stored(req.id)), id: req.id }) as unknown as UnitLeaveRequestDoc;

test('Gruplar arası değişim iki GS imzalamadan büroya geçmez, sıra önemli değildir', async () => {
  for (const [first, second, key] of [['ayse', 'ece', 'gs'], ['ece', 'ayse', 'partnerGs']]) {
    const req = await seed('cross-' + first, crossed);
    assert.equal((await approve(req, first)).nextStatus, 'PENDING_GS');
    const half = await reload(req);
    assert.equal(half.approvals?.[key as 'gs' | 'partnerGs']?.signerUid, first);
    assert.equal(permission(half, first).canSign, false);
    assert.equal(permission(half, 'buro').canSign, false);
    assert.equal((await approve(half, second)).nextStatus, 'PENDING_BUREAU');
    assert.equal((await approve(await reload(req), 'buro')).nextStatus, 'PENDING_DIRECTOR');
  }
});

test('Aynı anda onaylayan iki GS talebi büroya geçirir', async () => {
  const req = await seed('race', crossed);
  await approve(req, 'ayse');
  // The second supervisor still has the copy from before the first signature.
  assert.equal((await approve(req, 'ece')).nextStatus, 'PENDING_BUREAU');
  await seed('race', { ...crossed, approvals: { ...crossed.approvals, partnerGs: stamp('ece') } });
  await assert.rejects(approve(req, 'ece'), /tamamlanmış/);
});

test('Kural: tek GS imzası aşamayı bitirmez, her GS yalnızca kendi grubunu imzalar', async () => {
  await seed('rule', crossed);
  const on = (uid: string) => db(uid).doc(requests + 'rule');
  const at = { updatedAt: serverTimestamp() };
  await assertFails(on('ayse').update({ ...at, status: 'PENDING_BUREAU', 'approvals.gs': stamp('ayse') }));
  await assertFails(on('ece').update({ ...at, status: 'PENDING_BUREAU', 'approvals.partnerGs': stamp('ece') }));
  await assertFails(on('ayse').update({ ...at, status: 'PENDING_GS', 'approvals.partnerGs': stamp('ayse') }));
  await assertFails(on('ece').update({ ...at, status: 'PENDING_GS', 'approvals.gs': stamp('ece') }));
  await assertFails(on('ece').update({ ...at, status: 'REJECTED' }));
  await assertSucceeds(on('ece').update({ ...at, status: 'PENDING_GS', 'approvals.partnerGs': stamp('ece') }));
  await assertFails(on('ayse').update({ ...at, status: 'PENDING_GS', 'approvals.gs': stamp('ayse') }));
  await assertSucceeds(on('ayse').update({ ...at, status: 'PENDING_BUREAU', 'approvals.gs': stamp('ayse') }));
  // The same person may not sign as supervisor and then decide as director.
  await seed('rule', { ...crossed, approvals: { ...crossed.approvals, gs: stamp('mudur') } });
  await assertFails(on('mudur').update({
    ...at, status: 'APPROVED', 'approvals.director': { ...stamp('mudur'), roleLabel: 'Doğrudan Müdür Onayı' },
  }));
  // Same-group swaps and leave still need a single supervisor.
  await seed('rule', { ...crossed, partnerGroupIdx: 0 });
  await assertSucceeds(on('ayse').update({ ...at, status: 'PENDING_BUREAU', 'approvals.gs': stamp('ayse') }));
});

test('Karşı grubun GS’si talebi listeler ve reddedebilir', async () => {
  await seed('cross-reject', crossed);
  const list = (uid: string, group: number) => db(uid).collection('units/birim1/leaveRequests')
    .where('unitId', '==', unit.id).where('type', '==', 'Nöbet Değişimi').where('partnerGroupIdx', '==', group).get();
  assert.ok((await list('ece', 1)).docs.some((d) => d.id === 'cross-reject'));
  await assertFails(list('ayse', 1));
  const own = (uid: string, group: number) => db(uid).collection('units/birim1/leaveRequests')
    .where('unitId', '==', unit.id).where('groupIdx', '==', group).get();
  await assertSucceeds(own('ayse', 0));
  await assertFails(own('ece', 0));
  act('ece');
  await rejectOrDeleteUnitLeaveRequestInCloud(unit.id, 'cross-reject', 'Kadro yetersiz', '', 'Ece Işık', {
    unit, myAdminDoc: admins.ece, user: user('ece'), activeAssignmentId: null,
  });
  const saved = await stored('cross-reject');
  assert.deepEqual([saved.status, saved.approvals.partnerGs.approved], ['REJECTED', false]);
  const steps = getWorkflowStepsForRequest(saved as unknown as UnitLeaveRequestDoc);
  assert.deepEqual(steps.filter((s) => s.status === 'rejected').map((s) => s.key), ['partnerGs']);
});

test('Kişi bazlı birimde gruplar arası değişim tek sorumluyla, iki gruba bakan GS iki imzayla geçer', async () => {
  const one = await seed('t-swap', crossed, technical.id);
  assert.equal((await approve(one, 'teknik', technical)).nextStatus, 'PENDING_BUREAU');

  const task = admins.ayse.assignments!.at(-1)!;
  admins.cift = { ...admins.ayse, name: 'Çift Sorumlu', email: user('cift').email,
    assignments: [...admins.ayse.assignments!.slice(0, 3), task, { ...task, id: 't2', groupIdx: 1 }] };
  await env.withSecurityRulesDisabled((ctx) => ctx.firestore().doc('authorizedAdmins/' + admins.cift.email).set(admins.cift));
  const req = await seed('cift', crossed);
  assert.equal((await approve(req, 'cift')).nextStatus, 'PENDING_GS');
  assert.equal((await approve(await reload(req), 'cift')).nextStatus, 'PENDING_BUREAU');
  delete admins.cift;
});

test('Değişimin tarafı olan GS yerine o aşamayı büro tamamlar', async () => {
  const req = await seed('cross-party', { ...crossed, swapWithPerson: 'Ece Işık', partnerUid: 'ece',
    approvals: { applicant: stamp('ali'), partner: stamp('ece') } });
  assert.equal(permission(req, 'ece').canSign, false);
  await approve(req, 'ayse');
  const half = await reload(req);
  const known = Object.values(admins);
  const p = permission(half, 'buro', unit, known);
  assert.deepEqual([p.canSign, p.personalApprovalKey], [true, 'partnerGs']);
  act('buro');
  const res = await advanceUnitLeaveRequestStageInCloud({
    reqDoc: half, unit, signerName: 'Büro Görevlisi', user: user('buro'), myAdminDoc: admins.buro,
    activeAssignmentId: null, isAdminPortal: true, overrideNextStatus: p.personalNextStatus, overrideApprovalKey: p.personalApprovalKey,
  });
  assert.equal(res.nextStatus, 'PENDING_BUREAU');
});

test('Talep eden karşı personelin grubunu yanlış yazamaz', async () => {
  const base = record({ ...swap, swapWithPerson: 'Veli Tan', partnerUid: 'veli', status: 'PENDING_PARTNER',
    createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
  const at = (id: string) => db('ali').doc(requests + id);
  await assertFails(at('lie').set({ ...base, partnerGroupIdx: 0 }));
  await assertFails(at('lie').set(base));
  await assertSucceeds(at('truth').set({ ...base, partnerGroupIdx: 1 }));
});

test('Nöbet değişimi güncel çizelgedeki gruba gider', async () => {
  const over = { type: 'Nöbet Değişimi', swapWithPerson: 'Veli Tan', swapTargetDate: '2027-02-03' };
  const data = await stored(await submit('ali', { ...over, groupIdx: 1, partnerGroupIdx: 0 }));
  assert.deepEqual([data.groupIdx, data.partnerGroupIdx, data.partnerUid], [0, 1, 'veli']);
  await assert.rejects(submit('ali', { ...over, personName: 'Ece Işık' }), /eşleşmiyor/);
});

test('Son onay ve çizelge kaydı birlikte yazılır', async () => {
  const stage = { status: 'PENDING_DIRECTOR', approvals: { gs: stamp('ayse'), quality: stamp('buro') } };
  const long = await seed('long', { ...stage, startDate: '2027-04-01', endDate: '2027-05-15', desc: 'Raporlu' });
  assert.deepEqual(await approve(long, 'mudur'), { nextStatus: 'APPROVED', addedDays: 45 });
  const rows = await rosterNotes('Ali Can', 'İzin / Rapor');
  assert.equal(rows.length, 45);
  // Rapor bilgisi ortak çizelgeye yazılmaz, korumalı ayrıntıda durur.
  assert.equal(rows[0].desc, 'İzinli');
  assert.equal(rows[0].hasPrivateDetail, true);

  const broken = await seed('broken', { ...stage, startDate: '2027-06-31', endDate: '2027-06-31' });
  await assert.rejects(approve(broken, 'mudur'), /tarih/);
  assert.equal((await stored('broken')).status, 'PENDING_DIRECTOR');
  assert.equal((await rosterNotes('Ali Can', 'İzin / Rapor')).length, 45);
});

test('Ret, onaylanmayan ilk aşamada gösterilir', () => {
  const steps = (over: object) =>
    getWorkflowStepsForRequest(record({ status: 'REJECTED', ...over }) as unknown as UnitLeaveRequestDoc)
      .filter((s) => s.status === 'rejected').map((s) => s.key);
  assert.deepEqual(steps({}), ['gs']);
  assert.deepEqual(steps({ approvals: { gs: stamp('ayse') } }), ['quality']);
  assert.deepEqual(steps({ ...swap, swapWithPerson: 'Veli Tan', approvals: { partner: stamp('veli') } }), ['gs']);
});

test('Süper yönetici her aşamayı sonuçlandırır, personel adına açtığı talepler dahil', async () => {
  const previous = process.env.SUPER_ADMIN_EMAIL;
  process.env.SUPER_ADMIN_EMAIL = user('root').email;
  try {
    await env.withSecurityRulesDisabled((ctx) => ctx.firestore().doc('admins/root@example.org').set({ uid: 'root' }));
    act('root');
    const check = (req: UnitLeaveRequestDoc) => canUserSignCurrentStage({
      req, workerName: 'Süper Yönetici', isSuperAdmin: true, isAuthorizedAdmin: true, isAdminPortal: true,
      unit, authUser: user('root'), knownUnits: units,
    });
    const send = (req: UnitLeaveRequestDoc, forceFinalApprove: boolean) => advanceUnitLeaveRequestStageInCloud({
      reqDoc: req, unit, signerName: 'Süper Yönetici', user: user('root'), isAdminPortal: true, forceFinalApprove,
    });

    const staged = await seed('superGs', { startDate: '2027-05-01', endDate: '2027-05-01' });
    assert.equal(check(staged).canAdvanceCurrentStage, true);
    assert.equal(check(staged).canDirectFinalApprove, true);
    assert.equal((await send(staged, false)).nextStatus, 'PENDING_BUREAU');
    const signed = { ...staged, ...(await stored('superGs')) } as UnitLeaveRequestDoc;
    assert.equal(signed.approvals?.gs?.signerUid, 'root');
    assert.equal(signed.approvals?.director, undefined);
    assert.equal(check(signed).canSign, true);
    assert.equal((await send(signed, false)).nextStatus, 'PENDING_DIRECTOR');
    const last = { ...staged, ...(await stored('superGs')) } as UnitLeaveRequestDoc;
    assert.equal((await send(last, false)).nextStatus, 'APPROVED');

    // Requests the Super Admin filed for a worker, both directly and through delegation.
    const filed = {
      requesterUid: 'root', delegationId: 'eski',
      approvals: { applicant: { ...stamp('root'), roleLabel: 'Vekâleten • Talep eden' } },
    };
    for (const [i, over] of [filed, { ...filed, requesterUid: 'ali' }].entries()) {
      const day = `2027-06-0${i + 1}`;
      const dates = { startDate: day, endDate: day };
      const now = await seed('filedDirect' + i, { ...over, ...dates });
      assert.equal(check(now).canDirectFinalApprove, true);
      assert.equal((await send(now, true)).nextStatus, 'APPROVED');
      const step = await seed('filedStep' + i, { ...over, ...dates });
      assert.equal((await send(step, false)).nextStatus, 'PENDING_BUREAU');
      await seed('filedReject' + i, { ...over, ...dates });
      await rejectOrDeleteUnitLeaveRequestInCloud(unit.id, 'filedReject' + i, 'Uygun değil', '', 'Süper Yönetici', { user: user('root'), unit });
      assert.equal((await stored('filedReject' + i)).status, 'REJECTED');
      await seed('filedDelete' + i, over);
      await deleteLeaveRequestInCloud(unit.id, 'filedDelete' + i, { user: user('root'), unit });
    }
    // Other admins keep the independence rule in Firestore.
    await seed('mudurImzali', { status: 'PENDING_DIRECTOR', approvals: { applicant: stamp('ali'), quality: stamp('mudur') } });
    await assertFails(db('mudur').doc(requests + 'mudurImzali').update({
      status: 'APPROVED', updatedAt: serverTimestamp(), 'approvals.director': stamp('mudur'),
    }));
    // A delegated session never gains the exemption.
    await seed('vekalet', filed);
    await assertFails(db('root').doc(requests + 'vekalet').update({
      status: 'PENDING_BUREAU', updatedAt: serverTimestamp(), delegationId: 'yeni', 'approvals.gs': stamp('root'),
    }));

    // One Super Admin approval completes both supervisor signatures.
    const both = await seed('superCross', crossed);
    assert.equal((await send(both, false)).nextStatus, 'PENDING_BUREAU');
    const signedBoth = (await stored('superCross')).approvals;
    assert.deepEqual([signedBoth.gs.signerUid, signedBoth.partnerGs.signerUid], ['root', 'root']);

    const direct = await seed('superDirect', { startDate: '2027-05-10', endDate: '2027-05-10' });
    assert.equal((await send(direct, true)).nextStatus, 'APPROVED');
    assert.equal((await stored('superDirect')).approvals.gs, undefined);
    assert.ok((await rosterNotes('Ali Can', 'İzin / Rapor')).some((note) => note.dateStr === '2027-05-10' || note.date === '2027-05-10'));
  } finally {
    if (previous === undefined) delete process.env.SUPER_ADMIN_EMAIL;
    else process.env.SUPER_ADMIN_EMAIL = previous;
  }
});

test('Bekleyen talebi silme yetkisi olan yönetici, sonuçlanan talebi yalnız süper yönetici siler', async () => {
  const exists = async (id: string) => {
    let found = false;
    await env.withSecurityRulesDisabled(async (ctx) => { found = (await ctx.firestore().doc(requests + id).get()).exists; });
    return found;
  };
  const remove = (uid: string, id: string) => {
    act(uid);
    return deleteLeaveRequestInCloud(unit.id, id, {
      unit, myAdminDoc: admins[uid], user: user(uid), activeAssignmentId: null,
    });
  };
  await seed('sil');
  for (const uid of ['ayse', 'buro']) {
    await assert.rejects(remove(uid, 'sil'), /yetkiniz bulunmuyor/);
    await assertFails(db(uid).doc(requests + 'sil').delete());
  }
  await assertFails(db('ali').doc(requests + 'sil').delete());
  assert.equal(await exists('sil'), true);
  await remove('mudur', 'sil');
  assert.equal(await exists('sil'), false);
  await remove('mudur', 'sil'); // Deleting twice is harmless.

  // An admin who already signed a stage cannot reject, but can still clean up.
  await seed('silImzali', { status: 'PENDING_DIRECTOR', approvals: { applicant: stamp('ali'), quality: stamp('mudur') } });
  await remove('mudur', 'silImzali');
  assert.equal(await exists('silImzali'), false);

  for (const status of ['APPROVED', 'REJECTED']) {
    await seed('sil' + status, { status });
    await assert.rejects(remove('mudur', 'sil' + status), /sonuçlandırılmış/);
    await assertFails(db('mudur').doc(requests + 'sil' + status).delete());
    assert.equal(await exists('sil' + status), true);
  }

  const previous = process.env.SUPER_ADMIN_EMAIL;
  process.env.SUPER_ADMIN_EMAIL = 'root@example.org';
  try {
    act('root');
    for (const status of ['APPROVED', 'REJECTED']) {
      await deleteLeaveRequestInCloud(unit.id, 'sil' + status, { unit, user: user('root') });
      assert.equal(await exists('sil' + status), false);
    }
  } finally {
    if (previous === undefined) delete process.env.SUPER_ADMIN_EMAIL;
    else process.env.SUPER_ADMIN_EMAIL = previous;
  }
});
