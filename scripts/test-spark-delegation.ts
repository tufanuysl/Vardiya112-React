import { test } from 'node:test';
import assert from 'node:assert/strict';
import { initializeApp, deleteApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { createHash } from 'node:crypto';
import { serverTimestamp } from 'firebase/firestore';
import type { Firestore } from 'firebase/firestore';
import {
  initializeTestEnvironment,
  assertFails,
  assertSucceeds,
} from '@firebase/rules-unit-testing';
import { readFileSync } from 'node:fs';
import { delegateSpark } from '../src/services/sparkDelegation';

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
test('Vekâlet • yalıtılmış Firestore', async (t) => {
  const projectId = 'demo-spark-' + process.pid;
  const env = await initializeTestEnvironment({
    projectId,
    firestore: {
      host: '127.0.0.1',
      port: 8080,
      rules: readFileSync('firestore.rules', 'utf8').replace(
        /c0a850f4[a-f0-9]{56}/,
        createHash('sha256')
          .update('vardiya112-root-v1:' + actor.email)
          .digest('hex'),
      ),
    },
  });
  const app = initializeApp({ projectId }, projectId);
  const db = getFirestore(app);
  t.after(async () => {
    await env.cleanup();
    await deleteApp(app);
  });
  const ref = db.doc('units/' + unitId);
  await ref.set(unit);
  await ref.collection('profileLocks').doc('ayse_kaya').set({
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
  const ctx = (uid: string, email: string, auth_time = actor.authTime) =>
    env.authenticatedContext(uid, { email, email_verified: true, auth_time }).firestore();
  const client = ctx(actor.uid, actor.email);
  const account = 'delegationAccounts/office@example.org';
  const officeClient = ctx('office', 'office@example.org');
  await assertFails(ctx('another', 'another@example.org').doc(account).set({ uid: 'another' }));
  await assertSucceeds(officeClient.doc(account).set({ uid: 'office' }));
  const call = (body: Record<string, unknown>) =>
    delegateSpark(client as unknown as Firestore, actor, body);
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
    await assert.rejects(
      delegateSpark(client as unknown as Firestore, { ...actor, email: 'test@example.org' }, open),
    );
    await assert.rejects(
      delegateSpark(
        client as unknown as Firestore,
        { ...actor, authTime: actor.authTime - 601 },
        open,
      ),
    );
    await assert.rejects(call({ ...open, person: 'Çizelgede Yok' }));
    await assert.rejects(call({ ...openAdmin, assignmentId: 'unknown' }));
  });
  const m = await call(open);
  const session = (await db.doc('sparkSessions/chief').get()).data()!;
  await assertFails(officeClient.doc('sparkSessions/office').set(session));
  await assertFails(
    ctx('chief', actor.email, actor.authTime - 700)
      .doc('sparkSessions/chief')
      .set({ ...session, authTime: actor.authTime - 700, expires: (actor.authTime - 100) * 1000 }),
  );
  await assertFails(client.doc('delegationHistory/fake').set({ session: session.session }));
  await assertFails(client.doc('delegationNotices/fake').set({ uid: 'office' }));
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
      delegateSpark(
        client as unknown as Firestore,
        { ...actor, authTime: actor.authTime - 601 },
        input,
      ),
      /süresi/,
    );
    await assert.rejects(call({ ...input, reason: '' }));
    await assert.rejects(call({ ...input, status: 'PENDING_DIRECTOR' }));
    await assert.rejects(call({ ...input, session: 'expired' }));
  });
  await t.test('geçmişsiz onay ve sahte vekâlet damgası reddedilir', async () => {
    const row = client.doc(request.path);
    await assertFails(row.update({ status: 'PENDING_GS', delegationId: 'missing' }));
    await assertFails(
      row.update({
        status: 'PENDING_GS',
        'approvals.partner': {
          approved: true,
          roleLabel: 'Vekâleten • Karşı personel',
          signerUid: 'chief',
        },
      }),
    );
    assert.equal((await request.get()).get('status'), 'PENDING_PARTNER');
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
    assert.equal((await request.collection('parafs').doc('partner').get()).get('signerUid'), actor.uid);
    assert.equal((await db.collection('delegationNotices').get()).size, 1);
    assert.equal((await db.collection('delegationHistory').get()).size, 1);
  });
  await t.test('personel talebi, ret ve bildirim', async () => {
    await call({
      ...input,
      action: 'leave',
      record: 'leave',
      desc: 'Mazeret İzni · Aile',
      applicantTitle: 'Tekniker',
      start: '2027-02-01',
      end: '2027-02-03',
    });
    assert.equal(
      (await ref.collection('leaveRequests').doc('leave').get()).get('requesterUid'),
      'ayse',
    );
    const petition = (await ref.collection('leaveRequests').doc('leave').get()).data()!;
    assert.equal(petition.desc, 'Mazeret İzni · Aile');
    assert.equal(petition.applicantTitle, 'Tekniker');
    assert.equal(petition.status, 'PENDING_GS');
    assert.equal(petition.approvals.applicant.signerUid, actor.uid);
    assert.equal(petition.approvals.applicant.signatureDataUrl, undefined);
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
  await t.test('Vekâlet yalnızca eksik olan GS imzasını atar, tek vekil iki GS yerine geçemez', async () => {
    const row = ref.collection('leaveRequests').doc('crossGroup');
    const partner = { approved: true, signerUid: 'ayse' };
    const base = { ...swap, partnerGroupIdx: 1, status: 'PENDING_GS', approvals: { ...swap.approvals, partner } };
    const crossJob = { ...job, record: row.id, status: 'PENDING_GS' };
    await row.set(base);
    await call(crossJob);
    assert.deepEqual([(await row.get()).get('status'), (await row.get()).get('approvals.gs.signerUid')], ['PENDING_GS', actor.uid]);
    await assert.rejects(call(crossJob), /Aşama/);
    await row.set({ ...base, approvals: { ...base.approvals, gs: { approved: true, signerUid: 'lead' } } });
    await call(crossJob);
    assert.deepEqual([(await row.get()).get('status'), (await row.get()).get('approvals.partnerGs.signerUid')], ['PENDING_BUREAU', actor.uid]);
  });
  await t.test('Doğrudan müdür onayı • zorunlu karşı imza, gerçek müdür damgası ve grup sınırı', async () => {
    const row = ref.collection('leaveRequests').doc('direct');
    const write = (uid: string) => ({
      status: 'APPROVED', updatedAt: serverTimestamp(),
      'approvals.director': { roleLabel: 'Doğrudan Müdür Onayı', approved: true, signerUid: uid },
    });
    const ordinary = officeClient.doc(row.path);
    await row.set(swap);
    await assertFails(ordinary.update(write('office')));
    await assertFails(client.doc(row.path).update(write(actor.uid)));
    await row.update({ status: 'PENDING_GS' });
    await assertFails(ordinary.update(write('office')));
    await row.update({ 'approvals.partner': { approved: true, signerUid: 'ayse' } });
    await assertFails(ordinary.update(write('someone')));
    await assertFails(ordinary.update({ ...write('office'), 'approvals.gs': {approved:true} }));
    await assertSucceeds(ordinary.update(write('office')));
    await row.set({ ...swap, type: 'İzin / Rapor', status: 'PENDING_GS' });
    await assertSucceeds(ordinary.update(write('office')));
    assert.equal((await row.get()).get('approvals.gs'), undefined);
    await row.set({ ...swap, type: 'İzin / Rapor', status: 'PENDING_BUREAU',
      approvals: { ...swap.approvals, gs: { approved:true, signerUid:'lead' } } });
    await assertSucceeds(ordinary.update(write('office')));
    assert.equal((await row.get()).get('approvals.gs.signerUid'), 'lead');
    await row.update({status:'PENDING_GS', approvals:swap.approvals, requesterUid:'office'});
    await assertFails(ordinary.update(write('office')));
    await row.update({requesterUid:'ali'});
    await admin.update({assignments:[{...task,adminRole:'BUREAU_ADMIN',permissions:['leave.approve_bureau']}]});
    await assertFails(ordinary.update(write('office')));
    await admin.update({assignments:[task]});
  });
  await t.test('Vekâleten doğrudan müdür onayı ara imzaları üretmez', async () => {
    const row = ref.collection('leaveRequests').doc('directDelegate');
    const directJob = { ...job, record: row.id, status: 'PENDING_GS', direct: true };
    await row.set({ ...swap, status: directJob.status });
    await assert.rejects(call(directJob), /Aşama/);
    await row.update({ 'approvals.partner': { approved: true, signerUid: 'ayse' } });
    await call(directJob);
    const saved = (await row.get()).data()!;
    assert.equal(saved.status, 'APPROVED');
    assert.equal(saved.approvals.director.roleLabel, 'Vekâleten • Doğrudan Müdür Onayı');
    assert.equal((await row.collection('parafs').doc('director').get()).get('identity'), 'ANA_YONETICI');
    assert.equal(saved.approvals.gs, undefined);
    assert.equal(saved.approvals.bureau, undefined);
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
    await call({ ...edit, shift: '24' });
    await admin.update({ suspended: true });
    await assert.rejects(call(edit));
    await admin.update({ suspended: false });
    await call({ action: 'close', session: office.session });
    await assert.rejects(call(edit));
  });
  await t.test(
    'Bağlı hesabı olmayan kişi için izin ve yalnızca ona yöneltilen değişim',
    async () => {
      const person = 'Işıl Çelik';
      await ref.update({ groupMembers: ['Ali Can', 'Ayşe Kaya, Işıl Çelik'] });
      const rosterSession = await call({ ...open, person });
      assert.ok('session' in rosterSession && rosterSession.targetUid === '');
      const before = (await db.collection('delegationNotices').get()).size;
      const job = { ...input, session: rosterSession.session };
      const leaveJob = {
        ...job,
        action: 'leave',
        record: 'unlinked',
        start: '2027-07-01',
        end: '2027-07-02',
      };
      await call(leaveJob);
      const row = (await ref.collection('leaveRequests').doc('unlinked').get()).data()!;
      assert.equal(row.requesterUid, '');
      assert.equal(row.approvals.applicant.signerUid, actor.uid);
      const { partnerUid, ...without } = swap;
      const other = ref.collection('leaveRequests').doc('partnerOnly');
      await other.set({ ...without, swapWithPerson: person, partnerGroupIdx: 1, partnerUid });
      await assert.rejects(call({ ...job, record: other.id }));
      await other.set({ ...without, swapWithPerson: person, partnerGroupIdx: 1 });
      await call({ ...job, record: other.id });
      assert.equal((await other.get()).get('status'), 'PENDING_GS');
      const denied = ref.collection('leaveRequests').doc('partnerDeclined');
      await denied.set({ ...without, swapWithPerson: person, partnerGroupIdx: 1 });
      await call({ ...job, action: 'reject', record: denied.id });
      assert.equal((await denied.get()).get('status'), 'REJECTED');
      assert.equal(
        (await db.collection('delegationHistory').where('rosterOnly', '==', true).get()).size,
        3,
      );
      await assert.rejects(call({ ...job, record: other.id, status: 'PENDING_GS' }));
      assert.equal((await db.collection('delegationNotices').get()).size, before);
      const lock = ref.collection('profileLocks').doc('isil_celik');
      await lock.set({
        unitId,
        personName: person,
        verificationStatus: 'UNVERIFIED',
        groupIdx: 1,
        ownerUid: 'someone',
      });
      await assert.rejects(call({ ...leaveJob, record: 'blocked' }));
      await assert.rejects(call({ ...open, person }));
      await lock.delete();
      await ref.update({ groupMembers: unit.groupMembers });
      await assertFails(
        client.doc('sparkSessions/chief').set((await db.doc('sparkSessions/chief').get()).data()!),
      );
    },
  );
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
    await assertFails(client.doc(notice).delete());
    const history = client.doc(notice.replace('delegationNotices', 'delegationHistory'));
    await assertFails(history.update({ reason: 'yeni gerekçe' }));
    await assertFails(history.delete());
    await assertFails(ali.doc(notice).get());
    await assertFails(ayse.doc(notice).delete());
    await assertFails(ayse.collection('delegationHistory').get());
    await assertFails(ayse.collection('delegationHistory').add({}));
  });
  await t.test('Personel önizlemesinde bağlı GS yalnızca atandığı grubun iznini onaylar', async () => {
    const email = 'ayse@example.org';
    await db.doc('authorizedAdmins/' + email).set({
      email, uid: 'ayse', name: 'Ayşe K.',
      assignments: [{ ...task, tier: 'GROUP_ADMIN', adminRole: 'GROUP_SUPERVISOR',
        permissions: ['leave.approve_gs'], groupIdx: 0 }],
    });
    await ctx('ayse', email).doc('delegationAccounts/' + email).set({ uid: 'ayse' });
    const gs = await call(open);
    assert.ok('session' in gs);
    const row = ref.collection('leaveRequests').doc('gs-personnel');
    const submit = { ...input, session: gs.session, record: row.id, status: 'PENDING_GS' };
    await row.set({ ...swap, type: 'İzin / Rapor', status: submit.status, groupIdx: 1 });
    await assert.rejects(call(submit), /Aşama/);
    await row.update({ groupIdx: 0, 'approvals.applicant.signerUid': actor.uid });
    await assert.rejects(call(submit), /Aşama/);
    await row.update({ 'approvals.applicant.signerUid': 'ali' });
    await call(submit);
    assert.equal((await row.get()).get('status'), 'PENDING_BUREAU');
  });
});
