import { test } from 'node:test';
import assert from 'node:assert/strict';
import { initializeApp, deleteApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import type { Auth } from 'firebase-admin/auth';
import {
  initializeTestEnvironment,
  assertFails,
  assertSucceeds,
} from '@firebase/rules-unit-testing';
import { readFileSync } from 'node:fs';
import { delegate } from '../delegation';
import { decision } from '../src/utils/delegationPolicy';

process.env.SUPER_ADMIN_EMAIL = 'chief@example.org';
process.env.FIRESTORE_EMULATOR_HOST = '127.0.0.1:8080';
const actor = { uid: 'chief', email: 'chief@example.org', authTime: Math.floor(Date.now() / 1000) };
const unitId = 'unitA';
const unit = {
  unitCode: 'A112',
  name: 'Ankara Acil',
  city: 'Ankara',
  institutionType: 'CAGRI_ALICI',
  numGroups: 2,
  groupNames: ['Grup 1', 'Grup 2'],
  groupMembers: ['Ali Can', 'Ayşe Kaya'],
};
const makeUser = (uid: string) => ({
  uid,
  email: uid + '@example.org',
  emailVerified: true,
  disabled: false,
});
const auth = {
  getUser: async (uid: string) => makeUser(uid),
  getUserByEmail: async (email: string) => makeUser(email.split('@')[0]),
} as unknown as Auth;
test('Vekâlet • yalıtılmış Firestore', async (t) => {
  const projectId = 'demo-delegate-' + process.pid;
  const env = await initializeTestEnvironment({
    projectId,
    firestore: { host: '127.0.0.1', port: 8080, rules: readFileSync('firestore.rules', 'utf8') },
  });
  const app = initializeApp({ projectId }, projectId);
  const db = getFirestore(app);
  t.after(async () => {
    await env.cleanup();
    await deleteApp(app);
  });
  const ref = db.doc('units/' + unitId);
  await ref.set(unit);
  await ref
    .collection('profileLocks')
    .doc('ayse_kaya')
    .set({
      unitId,
      personName: 'Ayşe Kaya',
      groupIdx: 1,
      ownerUid: 'ayse',
      verificationStatus: 'VERIFIED',
    });
  const task = {
    id: 'task',
    tier: 'INSTITUTION_ADMIN',
    adminRole: 'DIRECTOR',
    unitId,
    unitCode: unit.unitCode,
    city: unit.city,
    groupIdx: -1,
    institutionType: unit.institutionType,
    permissions: [
      'admin.panel.access',
      'shift.edit',
      'leave.approve_director',
      'leave.approve_gs',
      'leave.approve_bureau',
    ],
    assignedByEmail: actor.email,
  };
  const admin = db.doc('authorizedAdmins/office@example.org');
  await admin.set({ email: 'office@example.org', name: 'Büro', assignments: [task] });
  const open = { unitId, action: 'open', person: 'Ayşe Kaya' };
  const openAdmin = { unitId, action: 'open', email: 'office@example.org', assignmentId: 'task' };
  const call = (body: Record<string, unknown>) => delegate(db, auth, actor, body);
  const swap = {
    unitId,
    status: 'PENDING_PARTNER',
    personName: 'Ali Can',
    groupIdx: 0,
    requesterUid: 'ali',
    partnerUid: 'ayse',
    swapWithPerson: 'Ayşe Kaya',
    type: 'Nöbet Değişimi',
    startDate: '2027-01-01',
    endDate: '2027-01-04',
    swapTargetDate: '2027-01-04',
    swapShiftType: 'GUNDUZ',
    approvals: { applicant: { approved: true, signerUid: 'ali' } },
  };
  const request = ref.collection('leaveRequests').doc('swap');
  await request.set(swap);
  await t.test('test yöneticisi ve eski doğrulama reddedilir', async () => {
    await assert.rejects(delegate(db, auth, { ...actor, email: 'test@example.org' }, open));
    await assert.rejects(delegate(db, auth, { ...actor, authTime: actor.authTime - 601 }, open));
    await assert.rejects(call({ ...open, person: 'Ali Can' }));
    await assert.rejects(call({ ...openAdmin, assignmentId: 'unknown' }));
  });
  const m = await call(open);
  assert.ok('session' in m);
  const input = {
    action: 'approve',
    session: m.session,
    reason: 'Görevli izinli',
    record: 'swap',
    status: swap.status,
  };
  await t.test('gerekçe, oturum ve aşama doğrulanır', async () => {
    await assert.rejects(
      delegate(db, auth, { ...actor, authTime: actor.authTime - 601 }, input),
      /süresi/,
    );
    await assert.rejects(call({ ...input, reason: '' }));
    await assert.rejects(call({ ...input, status: 'PENDING_DIRECTOR' }));
    await assert.rejects(call({ ...input, session: 'expired' }));
  });
  await t.test('eşzamanlı iki onay yalnızca bir kez uygulanır', async () => {
    const responses = await Promise.allSettled([call(input), call(input)]);
    assert.equal(
      responses.filter((r) => r.status === 'fulfilled').length,
      1,
      JSON.stringify(responses),
    );
    const saved = (await request.get()).data()!;
    assert.equal(saved.status, 'PENDING_GS');
    assert.equal(saved.approvals.partner.signerUid, actor.uid);
    assert.equal(saved.approvals.partner.signatureDataUrl, undefined);
    assert.equal((await db.collection('delegationNotices').get()).size, 1);
    assert.equal((await db.collection('delegationHistory').get()).size, 1);
  });
  await t.test('personel talebi, ret ve bildirim', async () => {
    await call({
      ...input,
      action: 'leave',
      record: 'leave',
      start: '2027-02-01',
      end: '2027-02-03',
    });
    assert.equal(
      (await ref.collection('leaveRequests').doc('leave').get()).get('requesterUid'),
      'ayse',
    );
    await ref.collection('leaveRequests').doc('reject').set(swap);
    await call({ ...input, action: 'reject', record: 'reject' });
    assert.equal(
      (await ref.collection('leaveRequests').doc('reject').get()).get('status'),
      'REJECTED',
    );
  });
  const office = await call(openAdmin);
  assert.ok('session' in office);
  const job = { ...input, session: office.session };
  await t.test('panel değişimi ve ikinci bağımsız onay reddedilir', async () => {
    await assert.rejects(call(input), /oturumu/);
    await assert.rejects(call({ ...job, status: 'PENDING_GS' }), /Aşama/);
  });
  await t.test('GS, büro ve müdür aşamaları ayrı taleplerde sırayla sınanır', async () => {
    const approvals: Record<string, unknown> = {
      ...swap.approvals,
      partner: { approved: true, signerUid: 'ayse' },
    };
    for (const [status, key, next] of [
      ['PENDING_GS', 'gs', 'PENDING_BUREAU'],
      ['PENDING_BUREAU', 'bureau', 'PENDING_DIRECTOR'],
      ['PENDING_DIRECTOR', 'director', 'APPROVED'],
    ]) {
      const row = ref.collection('leaveRequests').doc(key);
      await row.set({ ...swap, status, approvals });
      await call({ ...job, status, record: key });
      assert.equal((await row.get()).get('status'), next);
      approvals[key] = { approved: true, signerUid: key };
    }
    assert.equal((await ref.collection('rosterNotes').get()).size, 1);
    const leave = ref.collection('leaveRequests').doc('annual');
    await leave.set({
      ...swap,
      type: 'İzin / Rapor',
      status: 'PENDING_DIRECTOR',
      desc: 'Özel',
      swapWithPerson: '',
      swapTargetDate: '',
      approvals: {
        gs: approvals.gs,
        quality: approvals.bureau,
        applicant: swap.approvals.applicant,
      },
    });
    await call({ ...job, status: 'PENDING_DIRECTOR', record: 'annual' });
    const notes = await ref.collection('rosterNotes').get();
    assert.equal(notes.size, 5);
    assert.ok(notes.docs.every((n) => !n.get('desc')));
    assert.equal((await ref.collection('rosterNoteDetails').get()).size, 4);
  });
  await t.test('vardiya ve görev iptali', async () => {
    const edit = {
      ...job,
      action: 'shift',
      worker: 'Ali Can',
      start: '2027-01-10',
      shift: 'AKSAM',
      record: 'edit',
    };
    await call(edit);
    await admin.update({ suspended: true });
    await assert.rejects(call(edit));
    await admin.update({ suspended: false });
    await call({ action: 'close', session: office.session });
    await assert.rejects(call(edit));
  });
  await t.test('bildirimler kişiye özel, olay kayıtları istemciye kapalı', async () => {
    const notice = (await db.collection('delegationNotices').where('uid', '==', 'ayse').get())
      .docs[0].ref.path;
    const ayse = env
      .authenticatedContext('ayse', { email: 'ayse@example.org', email_verified: true })
      .firestore();
    const ali = env
      .authenticatedContext('ali', { email: 'ali@example.org', email_verified: true })
      .firestore();
    await assertSucceeds(ayse.doc(notice).get());
    await assertFails(ali.doc(notice).get());
    await assertFails(ayse.doc(notice).delete());
    await assertFails(ayse.collection('delegationHistory').get());
    await assertFails(ayse.collection('delegationHistory').add({}));
  });
});
