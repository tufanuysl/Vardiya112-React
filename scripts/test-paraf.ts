import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { readFileSync } from 'node:fs';
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { doc, runTransaction, serverTimestamp, type Firestore } from 'firebase/firestore';
import type { AuthorizedAdminDoc, InstitutionUnitDoc, UnitLeaveRequestDoc } from '../src/types';
import {
  advanceUnitLeaveRequestStageInCloud, deletePendingLeaveRequestInCloud, rejectOrDeleteUnitLeaveRequestInCloud,
  setServiceRuntimeTestContext, submitUnitLeaveRequestToCloud,
} from '../src/services/institutionUnitService';
import { checkApprovals, fetchParafs, requestContentHash, writeParaf, type Signer } from '../src/services/paraf';

let env: RulesTestEnvironment;
const unit = {
  id: 'birim1', unitCode: 'A112', city: 'Kütahya', name: 'Merkez', institutionType: 'CAGRI_ALICI',
  numGroups: 2, groupNames: ['1. Grup', '2. Grup'], groupMembers: ['Ayşe Kaya, Işıl Çağrı', 'Ece Işık, Veli Tan'],
} as InstitutionUnitDoc;
const units = [unit, ...[2, 3, 4, 5].map((n) => ({ ...unit, id: 'birim' + n, unitCode: 'B11' + n }))];
const user = (uid: string) => ({ uid, email: uid + '@example.org', emailVerified: true });
const office = (uid: string, name: string, tier: string, adminRole: string, groupIdx: number, permission: string) => ({
  name, email: user(uid).email,
  // Kurallar en fazla beş görevle ve ilgisiz görevler öndeyken de sınırları aşmamalı.
  assignments: [...[2, 3, 4, 5].map((n) => ({
    id: 'diger' + n, tier: 'GROUP_ADMIN', adminRole: 'GROUP_SUPERVISOR', unitId: 'birim' + n, unitCode: 'B11' + n, city: unit.city,
    groupIdx: 1, institutionType: unit.institutionType, permissions: ['leave.approve_gs', 'leave.view'], assignedByEmail: 'owner@example.org',
  })), {
    id: 't', tier, adminRole, groupIdx, unitId: unit.id, unitCode: unit.unitCode, city: unit.city,
    institutionType: unit.institutionType, permissions: ['admin.panel.access', 'leave.view', permission], assignedByEmail: 'owner@example.org',
  }],
}) as unknown as AuthorizedAdminDoc;
const admins: Record<string, AuthorizedAdminDoc> = {
  ayse: office('ayse', 'Ayşe Kaya', 'GROUP_ADMIN', 'GROUP_SUPERVISOR', 0, 'leave.approve_gs'),
  kalite: office('kalite', 'Kalite Sorumlusu', 'INSTITUTION_ADMIN', 'QUALITY_COORD', -1, 'leave.approve_bureau'),
  mudur: office('mudur', 'Kurum Müdürü', 'INSTITUTION_ADMIN', 'DIRECTOR', -1, 'leave.approve_director'),
};
const people: Record<string, [string, string, number]> = {
  ayse: ['Ayşe Kaya', 'ayse_kaya', 0], isil: ['Işıl Çağrı', 'isil_cagri', 0], veli: ['Veli Tan', 'veli_tan', 1],
};
const db = (uid: string) => env.authenticatedContext(uid, { email: user(uid).email, email_verified: true }).firestore();
const client = (uid: string) => db(uid) as unknown as Firestore;
const path = 'units/birim1/leaveRequests/';
const asAdmin = (run: (store: ReturnType<typeof db>) => Promise<unknown>) =>
  env.withSecurityRulesDisabled(async (ctx) => { await run(ctx.firestore()); });
const act = (uid: string) => setServiceRuntimeTestContext({ db: client(uid), user: user(uid), knownUnits: units });

async function load(id: string, uid = 'patron') {
  const snap = await db(uid).doc(path + id).get();
  return { ...snap.data(), id } as UnitLeaveRequestDoc;
}
async function submit() {
  act('isil');
  return submitUnitLeaveRequestToCloud({
    unitId: unit.id, startDate: '2027-02-01', endDate: '2027-03-03', type: 'İzin / Rapor', personName: 'Işıl Çağrı', groupIdx: 0,
    desc: 'Yıllık İzin · Şehir dışı', applicantTitle: 'ATT', user: user('isil'),
  });
}
async function approve(id: string, uid: string, signerName = admins[uid].name) {
  const reqDoc = await load(id);
  act(uid);
  await advanceUnitLeaveRequestStageInCloud({
    reqDoc, unit, signerName, user: user(uid), myAdminDoc: admins[uid], activeAssignmentId: null, isAdminPortal: uid !== 'ayse',
  });
}
const check = async (id: string, uid = 'patron') => checkApprovals(await load(id), await fetchParafs(client(uid), unit.id, id));

before(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-paraf-' + process.pid,
    firestore: { host: '127.0.0.1', port: 8080, rules: readFileSync('firestore.rules', 'utf8') },
  });
  await asAdmin(async (store) => {
    for (const u of units) await store.doc('units/' + u.id).set(u);
    await store.doc('admins/patron@example.org').set({ ok: true });
    for (const a of Object.values(admins)) await store.doc('authorizedAdmins/' + a.email).set(a);
    for (const [uid, [name, key, group]] of Object.entries(people)) {
      const link = { personnelKey: key, personKey: key, verificationStatus: 'VERIFIED' };
      await store.doc('userProfiles/' + uid).set({ ...link, ownerUid: uid, activeUnitId: unit.id, workerName: name, myGroupIdx: group });
      await store.doc('units/birim1/profileLocks/' + key).set({ ...link, ownerUid: uid, unitId: unit.id, personName: name, groupIdx: group });
    }
  });
});
after(async () => {
  setServiceRuntimeTestContext(null);
  await env.cleanup();
});

test('her aşama sunucu saatli, içeriğe bağlı bir kayıt bırakır', async () => {
  const id = await submit();
  await approve(id, 'ayse');
  // Belgeye yazılan ad serbest metindir; kayıttaki ad yönetici kaydından gelir.
  await approve(id, 'kalite', 'Uydurma Ad');
  await approve(id, 'mudur');
  const stamps = await check(id);
  assert.equal((await load(id)).status, 'APPROVED');
  assert.deepEqual(Object.fromEntries(Object.entries(stamps).map(([k, s]) => [k, [s!.check, s!.signedBy]])), {
    applicant: ['VERIFIED', 'Işıl Çağrı'], gs: ['VERIFIED', 'Ayşe Kaya'],
    quality: ['VERIFIED', 'Kalite Sorumlusu'], director: ['VERIFIED', 'Kurum Müdürü'],
  });
  // Talep sahibi kendi belgesinin kayıtlarını görür, başka personel göremez.
  assert.equal((await fetchParafs(client('isil'), unit.id, id)).length, 4);
  await assertFails(db('veli').collection(path + id + '/parafs').get());
});

test('kayıt sonradan değiştirilemez ve silinemez; içerik değişirse görünür', async () => {
  const id = await submit();
  await approve(id, 'ayse');
  for (const uid of ['ayse', 'patron']) {
    await assertFails(db(uid).doc(`${path}${id}/parafs/gs`).update({ signerName: 'Başka Biri' }));
    await assertFails(db(uid).doc(`${path}${id}/parafs/gs`).delete());
  }
  await asAdmin((store) => store.doc(path + id).update({ endDate: '2027-03-20' }));
  const stamps = await check(id);
  assert.equal(stamps.gs!.check, 'CHANGED');
  assert.equal(stamps.applicant!.check, 'CHANGED');
});

test('başkasının adına, başka saatle ya da onaysız kayıt yazılamaz', async () => {
  const id = await submit();
  const request = await load(id);
  const good = {
    stage: 'gs', signerUid: 'ayse', signerName: 'Ayşe Kaya', identity: 'PERSONEL', deviceCheck: false, code: 'K1',
    contentHash: requestContentHash(id, request), signedAt: serverTimestamp(),
  };
  const sign = (over: object, uid = 'ayse', withStamp = true) => {
    const store = client(uid);
    return runTransaction(store, async (tx) => {
      if (withStamp) {
        tx.update(doc(store, path + id), {
          status: 'PENDING_BUREAU', updatedAt: serverTimestamp(),
          'approvals.gs': { approved: true, signerUid: uid, signedBy: 'x', roleLabel: 'GS', verificationCode: 'K1', signedAtIso: '' },
        });
      }
      tx.set(doc(store, `${path}${id}/parafs/gs`), { ...good, ...over });
    });
  };
  await assertFails(sign({ signerName: 'Ece Işık' }));
  await assertFails(sign({ signerUid: 'mudur' }));
  await assertFails(sign({ identity: 'ANA_YONETICI', signerName: 'Kurum Müdürü' }));
  await assertFails(sign({ signedAt: new Date('2026-01-01') }));
  await assertFails(sign({ contentHash: requestContentHash(id, { ...request, endDate: '2027-02-28' }) }));
  await assertFails(sign({ code: 'K2' }));
  await assertFails(sign({ note: 'fazla alan' }));
  await assertFails(sign({}, 'ayse', false));
  await assertSucceeds(sign({}));
});

test('ret de kayda geçer; sonuçlanmış talebi yalnız ana yönetici siler', async () => {
  const rejected = await submit();
  act('ayse');
  await rejectOrDeleteUnitLeaveRequestInCloud(unit.id, rejected, 'Kadro yetersiz', undefined, 'Ayşe Kaya', { unit, myAdminDoc: admins.ayse, user: user('ayse') });
  const record = (await fetchParafs(client('ayse'), unit.id, rejected)).find((r) => r.stage === 'rejected');
  assert.equal(record?.signerName, 'Ayşe Kaya');
  assert.equal((await check(rejected)).applicant!.check, 'VERIFIED');
  await assertFails(db('mudur').doc(path + rejected).delete());
  await assertSucceeds(db('patron').doc(path + rejected).delete());
  // Belge silinse de kaydı durur.
  assert.equal((await fetchParafs(client('patron'), unit.id, rejected)).length, 2);

  const waiting = await submit();
  act('mudur');
  await deletePendingLeaveRequestInCloud(unit.id, waiting, { unit, myAdminDoc: admins.mudur, user: user('mudur') });
});

test('eski uygulamanın kayıtsız onayı geçerli kalır, doğrulanmış görünmez', async () => {
  const id = await submit();
  await assertSucceeds(db('ayse').doc(path + id).update({
    status: 'PENDING_BUREAU', updatedAt: serverTimestamp(),
    'approvals.gs': { approved: true, signerUid: 'ayse', signedBy: 'Ayşe Kaya', roleLabel: 'GS', verificationCode: 'ESKI', signedAtIso: '' },
  }));
  const stamps = await check(id);
  assert.equal(stamps.gs!.check, 'UNRECORDED');
  // Eski onaya sonradan kayıt eklenemez.
  const signer: Signer = { uid: 'ayse', name: 'Ayşe Kaya', identity: 'PERSONEL', deviceCheck: false };
  const request = await load(id);
  const store = client('ayse');
  await assertFails(runTransaction(store, async (tx) => writeParaf(tx, doc(store, path + id), 'gs', request, 'ESKI', signer)));
});
