import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertFails } from '@firebase/rules-unit-testing';
import type { Firestore } from 'firebase/firestore';
import type { AuthorizedAdminDoc, InstitutionUnitDoc, UnitLeaveRequestDoc } from '../src/types';
import { canUserSignCurrentStage, findPersonGroupIndicesInRoster } from '../src/utils/approvalWorkflow';
import { inboxAction, inboxGroups } from '../src/utils/personalInboxPolicy';
import {
  correctPendingLeaveGroup,
  pendingLeaveDestination,
  setCachedLoadedUnitsForPermissions,
  advanceUnitLeaveRequestStageInCloud,
  submitUnitLeaveRequestToCloud,
  subscribeToActiveUnit,
  setServiceRuntimeTestContext,
} from '../src/services/institutionUnitService';

test('Soğuk başlangıçta personel izni yalnızca görevli GS’ye ulaşır ve büroya iletilir', async (t) => {
  const env = await initializeTestEnvironment({
    projectId: 'demo-gs-' + process.pid,
    firestore: { host: '127.0.0.1', port: 8080, rules: readFileSync('firestore.rules', 'utf8') },
  });
  t.after(async () => {
    setServiceRuntimeTestContext(null);
    await env.cleanup();
  });
  const unitId = 'birim1';
  const unit = {
    id: unitId,
    unitCode: 'A112',
    city: 'Kütahya',
    name: 'Merkez',
    institutionType: 'CAGRI_ALICI',
    numGroups: 2,
    groupNames: ['1. Grup', '2. Grup'],
    groupMembers: ['Ali Can, Ayşe Kaya', 'Ece Can'],
  } as InstitutionUnitDoc;
  const task = {
    id: 'first',
    tier: 'GROUP_ADMIN',
    adminRole: 'GROUP_SUPERVISOR',
    unitId,
    unitCode: unit.unitCode,
    city: unit.city,
    groupIdx: 0,
    institutionType: unit.institutionType,
    permissions: ['leave.approve_gs'],
    assignedByEmail: 'owner@example.org',
  };
  const user = (uid: string) => ({ uid, email: uid + '@example.org', emailVerified: true });
  const client = (uid: string) =>
    env.authenticatedContext(uid, { email: user(uid).email, email_verified: true }).firestore();
  const otherUnits = [2, 3, 4, 5].map((n) => ({ ...unit, id: 'birim' + n, unitCode: 'B11' + n }));
  const units = [unit, ...otherUnits];
  const admin = {
    name: 'Ayşe  Kaya',
    email: user('gs').email,
    assignments: [
      ...otherUnits.map((u) => ({
        ...task,
        id: u.id,
        unitId: u.id,
        unitCode: u.unitCode,
        groupIdx: 1,
      })),
      task,
    ],
  } as unknown as AuthorizedAdminDoc;
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await db.doc('units/' + unitId).set(unit);
    await db
      .doc('userProfiles/gs')
      .set({
        ownerUid: 'gs',
        activeUnitId: unitId,
        personKey: 'ayse_kaya',
        myGroupIdx: 0,
        verificationStatus: 'VERIFIED',
      });
    await db
      .doc('units/' + unitId + '/profileLocks/ayse_kaya')
      .set({
        ownerUid: 'gs',
        unitId,
        personKey: 'ayse_kaya',
        personName: 'Ayşe Kaya',
        groupIdx: 0,
        verificationStatus: 'VERIFIED',
      });
    await db.doc('authorizedAdmins/' + admin.email).set(admin);
    await db
      .doc('userProfiles/ali')
      .set({
        ownerUid: 'ali',
        activeUnitId: unitId,
        personKey: 'ali_can',
        myGroupIdx: 0,
        verificationStatus: 'VERIFIED',
      });
    await db
      .doc('units/' + unitId + '/profileLocks/ali_can')
      .set({
        ownerUid: 'ali',
        unitId,
        personKey: 'ali_can',
        personName: 'Ali Can',
        groupIdx: 0,
        verificationStatus: 'VERIFIED',
      });
    await db
      .doc('units/' + unitId + '/leaveRequests/other')
      .set({
        unitId,
        personName: 'Ece Can',
        requesterUid: 'ece',
        groupIdx: 1,
        status: 'PENDING_GS',
        type: 'İzin / Rapor',
      });
  });
  setServiceRuntimeTestContext({
    db: client('ali') as unknown as Firestore,
    user: user('ali'),
    knownUnits: [],
  });
  assert.deepEqual(findPersonGroupIndicesInRoster('Ece Can', unit, ['Ece Can', '']), [1]);
  assert.deepEqual(findPersonGroupIndicesInRoster('Ali', unit), []);
  await assert.rejects(submitUnitLeaveRequestToCloud({
    unitId, personName: 'Ayşe Kaya', groupIdx: 0, type: 'İzin / Rapor', startDate: '2027-01-01',
  }), /eşleşmiyor/);
  const id = await submitUnitLeaveRequestToCloud({
    unitId,
    personName: 'Ali Can',
    groupIdx: 1, // stale personal calendar, the verified roster places Ali in group 0
    type: 'İzin / Rapor',
    startDate: '2027-01-02',
    desc: 'Yıllık İzin',
  });
  assert.equal((await client('ali').doc('units/' + unitId + '/leaveRequests/' + id).get()).get('groupIdx'), 0);
  const stale = { id: 'misrouted', unitId, type: 'İzin / Rapor', groupIdx: 1, status: 'PENDING_GS',
    personName: 'Ali Can', requesterUid: 'ali' } as UnitLeaveRequestDoc;
  assert.equal(pendingLeaveDestination(unit, stale), 0);
  assert.equal(pendingLeaveDestination(unit, {...stale, status: 'APPROVED'}), null);
  await assert.rejects(correctPendingLeaveGroup(stale, 0), /Süper yönetici/);
  await env.withSecurityRulesDisabled(async ctx => {
    await ctx.firestore().doc('admins/chief@example.org').set({ enabled: true });
    await ctx.firestore().doc('units/' + unitId + '/leaveRequests/' + stale.id).set(stale);
  });
  const chief = client('chief');
  const previousRoot = process.env.SUPER_ADMIN_EMAIL;
  try {
    process.env.SUPER_ADMIN_EMAIL = user('chief').email;
    setServiceRuntimeTestContext({ db: chief as unknown as Firestore, user: user('chief') });
    await correctPendingLeaveGroup(stale, 0);
    await assert.rejects(correctPendingLeaveGroup(stale, 0), /değişti/);
  } finally {
    if (previousRoot) process.env.SUPER_ADMIN_EMAIL = previousRoot;
    else delete process.env.SUPER_ADMIN_EMAIL;
  }
  const gs = client('gs');
  assert.equal((await gs.doc('units/' + unitId + '/leaveRequests/' + stale.id).get()).get('groupIdx'), 0);
  setServiceRuntimeTestContext({
    db: gs as unknown as Firestore,
    user: user('gs'),
    knownUnits: [],
    activeAssignmentId: 'birim2',
  });
  const path = 'units/' + unitId + '/leaveRequests/';
  await assertFails(gs.doc(path + 'other').get());
  await assertFails(
    client('ece')
      .doc(path + id)
      .get(),
  );
  let stop = () => {};
  t.after(() => stop());
  const request = await new Promise<UnitLeaveRequestDoc>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('GS dinleyicisine talep ulaşmadı')), 10000);
    stop = subscribeToActiveUnit(
      unitId,
      (u) => {
        if (u) setCachedLoadedUnitsForPermissions(units);
      },
      () => {},
      (rows) => {
        if (rows.some((r) => r.id === 'other'))
          return reject(new Error('Başka grubun talebi göründü'));
        const row = rows.find((r) => r.id === id);
        if (row) {
          clearTimeout(timer);
          resolve(row);
        }
      },
      undefined,
      undefined,
      { user: user('gs'), myAdminDoc: admin, activeAssignmentId: null },
    );
  });
  assert.equal(request.status, 'PENDING_GS');
  const permission = canUserSignCurrentStage({
    req: request, workerName: 'Ayşe Kaya', myAdminDoc: admin, authUser: user('gs'),
    isAdminPortal: false, isAuthorizedAdmin: true, unit, knownUnits: units,
  });
  assert.equal(permission.canSign, true, permission.reasonLabel);
  assert.equal(permission.personalActionRole, 'GS');
  assert.ok(
    inboxAction(
      {
        name: 'Ayşe Kaya',
        uid: 'gs',
        group: 0,
        unitId,
        preview: false,
        supervised: inboxGroups(unit, 'Ayşe Kaya', admin, units),
      },
      request,
    ),
  );
  await assertFails(gs.doc(path + id).update({ status: 'APPROVED' }));
  await assertFails(gs.doc(path + 'other').update({ status: 'PENDING_BUREAU' }));
  await advanceUnitLeaveRequestStageInCloud({
    reqDoc: request,
    unit,
    signerName: 'Ayşe Kaya',
    user: user('gs'),
    myAdminDoc: admin,
    activeAssignmentId: null,
    isAdminPortal: false,
  });
  assert.equal((await gs.doc(path + id).get()).get('status'), 'PENDING_BUREAU');

  stop();
  const director = { name: 'Kurum Müdürü', email: user('director').email, assignments: [{
    ...task, id: 'director', tier: 'INSTITUTION_ADMIN', adminRole: 'DIRECTOR', groupIdx: -1,
    permissions: ['admin.panel.access', 'leave.approve_director', 'leave.view'],
  }] } as AuthorizedAdminDoc;
  await env.withSecurityRulesDisabled(async ctx => {
    await ctx.firestore().doc('authorizedAdmins/' + director.email).set(director);
  });
  const directorDb = client('director');
  setServiceRuntimeTestContext({ db: directorDb as unknown as Firestore,
    user: user('director'), knownUnits: units, activeAssignmentId: 'director' });
  const result = await advanceUnitLeaveRequestStageInCloud({
    reqDoc: { ...request, status: 'PENDING_BUREAU' }, unit,
    signerName: director.name, user: user('director'), myAdminDoc: director,
    activeAssignmentId: 'director', isAdminPortal: true, forceFinalApprove: true,
  });
  assert.equal(result.addedDays, 1);
  const finalized = (await gs.doc(path + id).get()).data()!;
  assert.equal(finalized.status, 'APPROVED');
  assert.equal(finalized.approvals.gs.signerUid, 'gs');
  assert.equal(finalized.approvals.director.roleLabel, 'Doğrudan Müdür Onayı');
  assert.equal(finalized.approvals.quality, undefined);
  assert.equal((await gs.collection('units/' + unitId + '/rosterNotes').where('unitId','==',unitId).get()).size, 1);
});
