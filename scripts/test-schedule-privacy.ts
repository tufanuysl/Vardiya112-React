import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { readFileSync } from 'node:fs';
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { Timestamp, type Firestore } from 'firebase/firestore';
import { cleanReportLabels } from '../src/services/reportLabelCleanup';

let env: RulesTestEnvironment;
const root = 'units/birim1';
const note = (desc: string, over: object = {}) => ({
  unitId: 'birim1', date: '2027-01-02', type: 'İzin / Rapor', personName: 'Ali Can', groupIdx: 0, swapWithPerson: '',
  swapTargetDate: '', swapShiftType: 'GUNDUZ', desc, authorUid: 'buro', ownerUid: 'ali',
  createdAt: Timestamp.now(), updatedAt: Timestamp.now(), ...over,
});
const user = (uid: string, over: object = {}) =>
  env.authenticatedContext(uid, { email: uid + '@example.org', email_verified: true, ...over }).firestore();

before(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-schedule-privacy-' + process.pid,
    firestore: { host: '127.0.0.1', port: 8080, rules: readFileSync('firestore.rules', 'utf8') },
  });
  await env.withSecurityRulesDisabled(async (ctx) => {
    const store = ctx.firestore();
    await store.doc(root).set({ id: 'birim1', unitCode: 'KTH', city: 'Kütahya', name: 'Birim', institutionType: 'CAGRI_ALICI', numGroups: 5 });
    await store.doc('admins/patron@example.org').set({ active: true });
    await store.doc(root + '/tableMeta/style').set({ unitId: 'birim1' });
    await store.doc(root + '/announcements/a').set({ unitId: 'birim1' });
    await store.doc(root + '/announcements/a/chunks/0').set({ unitId: 'birim1', announcementId: 'a' });
    // Eski biçimli onaylı kayıt: anahtar yalnız personKey alanında.
    await store.doc('userProfiles/ali').set({ ownerUid: 'ali', activeUnitId: 'birim1', activeUnitCity: 'Kütahya', personKey: 'ali_can', myGroupIdx: 0, verificationStatus: 'VERIFIED' });
    await store.doc(root + '/profileLocks/ali_can').set({ unitId: 'birim1', personKey: 'ali_can', groupIdx: 0, ownerUid: 'ali', verificationStatus: 'VERIFIED' });
    for (let i = 0; i < 45; i++) await store.doc(`${root}/rosterNotes/r${i}`).set(note('Raporlu'));
    await store.doc(root + '/rosterNotes/foto').set(note('Raporlu', { hasPrivateDetail: true }));
    await store.doc(root + '/rosterNoteDetails/foto').set({ unitId: 'birim1', noteId: 'foto', privateDesc: 'Heyet raporu' });
    await store.doc(root + '/rosterNotes/yillik').set(note('Yıllık İzin'));
  });
});
after(() => env.cleanup());

test('Kurum, çizelge, tablo düzeni ve duyurular oturum açmadan okunamaz', async () => {
  const readAll = (store: ReturnType<typeof user>, check: (p: Promise<unknown>) => Promise<unknown>) => Promise.all([
    ...[root, root + '/rosterNotes/yillik', root + '/tableMeta/style', root + '/announcements/a', root + '/announcements/a/chunks/0']
      .map((path) => check(store.doc(path).get())),
    check(store.collection('units').where('numGroups', '>=', 2).where('numGroups', '<=', 10).get()),
    ...['rosterNotes', 'announcements'].map((name) => check(store.collection(`${root}/${name}`).where('unitId', '==', 'birim1').get())),
  ]);
  await readAll(env.unauthenticatedContext().firestore(), assertFails);
  await readAll(user('x', { firebase: { sign_in_provider: 'anonymous', identities: {} } }), assertFails);
  await readAll(user('onaysiz'), assertFails);
  // Kullanıcı adıyla açılan hesapların e-postası doğrulanmamış olur; onaylıysa onlar da okuyabilmeli.
  await readAll(user('ali', { email_verified: false, firebase: { sign_in_provider: 'password', identities: {} } }), assertSucceeds);
});

test('Eski rapor etiketleri gizlenir, açıklama korunur, ikinci tarama boş çıkar', async () => {
  const patron = user('patron') as unknown as Firestore;
  assert.equal(await cleanReportLabels(['birim1'], 'patron', { store: patron }), 46);
  assert.equal((await user('ali').doc(root + '/rosterNotes/r0').get()).data()!.desc, 'Raporlu');

  assert.equal(await cleanReportLabels(['birim1'], 'patron', { store: patron, apply: true }), 46);
  assert.equal(await cleanReportLabels(['birim1'], 'patron', { store: patron }), 0);
  await env.withSecurityRulesDisabled(async (ctx) => {
    const store = ctx.firestore();
    const get = async (path: string) => (await store.doc(`${root}/${path}`).get()).data()!;
    assert.deepEqual([(await get('rosterNotes/r44')).desc, (await get('rosterNoteDetails/r44')).privateDesc], ['İzinli', 'Raporlu']);
    assert.equal((await get('rosterNoteDetails/foto')).privateDesc, 'Heyet raporu');
    assert.equal((await get('rosterNotes/yillik')).desc, 'Yıllık İzin');
  });
});
