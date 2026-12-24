import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { serverTimestamp, type Firestore } from 'firebase/firestore';
import type { InstitutionUnitDoc } from '../src/types';
import {
  approveAccessRequest, fetchLinkedAccounts, isPermissionDenied, linkOwnAccount, listRosterPeople, matchRequest, revokeAccess, setAccessPolicy,
  type AccessRequest,
} from '../src/services/accessApproval';
import { addSuperAdmin, removeSuperAdmin } from '../src/services/superAdmins';

const OPEN_TO_APPROVED = { approvedOnly: true, provinceOnly: false };
let env: RulesTestEnvironment;
const root = 'units/birim1';
const unit = {
  id: 'birim1', unitCode: 'KTH', city: 'Kütahya', name: 'Birim', institutionType: 'CAGRI_ALICI', numGroups: 2,
  groupNames: ['1. Grup', '2. Grup'], groupMembers: ['Işıl Çağrı, Ali Can', 'Ece Su, Ali Can'],
} as unknown as InstitutionUnitDoc;
const user = (uid: string, over: object = {}) =>
  env.authenticatedContext(uid, { email: uid + '@example.org', email_verified: true, firebase: { sign_in_provider: 'google.com', identities: {} }, ...over }).firestore();
type Store = ReturnType<typeof user>;
const asClient = (store: Store) => store as unknown as Firestore;
const admin = <T>(run: (store: Store) => Promise<T>) => env.withSecurityRulesDisabled(async (ctx) => { await run(ctx.firestore()); });

const readAll = (store: Store, check: (p: Promise<unknown>) => Promise<unknown>) => Promise.all([
  ...[root, root + '/rosterNotes/n', root + '/tableMeta/style', root + '/announcements/a', root + '/announcements/a/chunks/0']
    .map((path) => check(store.doc(path).get())),
  check(store.collection('units').where('numGroups', '>=', 2).where('numGroups', '<=', 10).get()),
  ...['rosterNotes', 'announcements'].map((name) => check(store.collection(`${root}/${name}`).where('unitId', '==', 'birim1').get())),
]);
const requestData = (uid: string, name: string, over: object = {}) => ({
  ownerUid: uid, name, email: uid + '@example.org', emailVerified: true, status: 'PENDING',
  createdAt: serverTimestamp(), updatedAt: serverTimestamp(), ...over,
});
// Uygulama ana yöneticiyi e-postasından tanır; o adres testlere yazılmaz, e-postasız `isSuperAdmin` kabul edilir.
const patronUser = { uid: 'patron', email: '', emailVerified: true };

before(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-access-approval-' + process.pid,
    firestore: { host: '127.0.0.1', port: 8080, rules: readFileSync('firestore.rules', 'utf8') },
  });
  await admin(async (store) => {
    const { id: _id, ...data } = unit;
    await store.doc(root).set(data);
    await store.doc('admins/patron@example.org').set({ active: true });
    await store.doc('authorizedAdmins/buro@example.org').set({ email: 'buro@example.org' });
    await store.doc('authorizedAdmins/eski@example.org').set({ email: 'eski@example.org', endsAtMs: 1 });
    for (const path of ['rosterNotes/n', 'tableMeta/style', 'announcements/a']) await store.doc(`${root}/${path}`).set({ unitId: 'birim1' });
    await store.doc(root + '/announcements/a/chunks/0').set({ unitId: 'birim1', announcementId: 'a' });
  });
});
after(() => env.cleanup());

test('Anahtarı yalnız ana yönetici açar; açılınca onaysız hesap okuyamaz, yöneticiler okur', async () => {
  // Varsayılan kapalı: anahtar kaydı yokken onaysız hesap okuyamaz, yöneticiler okur.
  await readAll(user('isil'), assertFails);
  await readAll(user('buro'), assertSucceeds);
  // Ana yönetici çizelgeyi açınca e-postası doğrulanmış hesap okur, doğrulanmamış hesap okuyamaz.
  await assertFails(setAccessPolicy({ approvedOnly: false, provinceOnly: false }, 'buro', asClient(user('buro'))));
  await setAccessPolicy({ approvedOnly: false, provinceOnly: false }, 'patron', asClient(user('patron')));
  await readAll(user('isil'), assertSucceeds);
  await readAll(user('isil', { email_verified: false }), assertFails);
  await assertFails(setAccessPolicy(OPEN_TO_APPROVED, 'buro', asClient(user('buro'))));
  await setAccessPolicy(OPEN_TO_APPROVED, 'patron', asClient(user('patron')));
  await readAll(user('isil'), assertFails);
  await readAll(user('eski'), assertFails);
  await readAll(user('patron'), assertSucceeds);
  await readAll(user('buro'), assertSucceeds);
  const denied = await user('isil').doc(root).get().catch((err) => err);
  assert.ok(isPermissionDenied(denied) && isPermissionDenied(new Error('sarılmış', { cause: denied })));
});

test('Kişi yalnız kendi adına, kendi e-postasıyla talep açar ve kendini onaylayamaz', async () => {
  const mine = user('isil').doc('accessRequests/isil');
  await assertFails(user('isil').doc('accessRequests/ece').set(requestData('ece', 'Ece Su')));
  await assertFails(mine.set(requestData('isil', 'Işıl Çağrı', { email: 'baska@example.org' })));
  await assertFails(mine.set(requestData('isil', 'Işıl Çağrı', { status: 'APPROVED' })));
  await assertSucceeds(mine.set(requestData('isil', 'Işıl Çağrı')));
  await assertFails(mine.update({ name: 'Ece Su' }));
  await assertFails(user('buro').collection('accessRequests').get());
  await assertSucceeds(user('patron').collection('accessRequests').get());
  await assertFails(user('isil').doc('userProfiles/isil').set({ ownerUid: 'isil', activeUnitId: 'birim1', verificationStatus: 'VERIFIED' }));
  await assertFails(user('isil').doc(root + '/profileLocks/isil_cagri').set({ ownerUid: 'isil', verificationStatus: 'VERIFIED' }));
});

test('Eşleştirme adı tek kez geçen kişiyi bulur, aynı ad iki gruptaysa seçime bırakır', () => {
  const people = listRosterPeople([unit]);
  const find = (name: string) => matchRequest({ name } as AccessRequest, people);
  assert.deepEqual([find('IŞIL ÇAĞRI')?.groupIdx, find('Ece Su')?.groupIdx], [0, 1]);
  assert.equal(find('Ali Can'), null);
  assert.equal(find('Yabancı Biri'), null);
});

test('Onay okumayı açar, erişim kaldırılınca kapanır ve kişi yeniden talep açamaz', async () => {
  const patron = asClient(user('patron'));
  const request: AccessRequest = { uid: 'isil', name: 'Işıl Çağrı', email: '', emailVerified: true, status: 'PENDING' };
  await approveAccessRequest(request, matchRequest(request, listRosterPeople([unit]))!, { store: patron, user: patronUser });
  await readAll(user('isil'), assertSucceeds);
  // Kullanıcı adıyla açılan hesabın e-postası doğrulanmamıştır; onay ona da yeter.
  await readAll(user('isil', { email_verified: false }), assertSucceeds);
  await readAll(user('ece'), assertFails);
  await admin(async (store) => assert.equal((await store.doc('accessRequests/isil').get()).exists, false));

  const [account, ...rest] = await fetchLinkedAccounts([unit], patron);
  assert.deepEqual([account.uid, account.name, rest.length], ['isil', 'Işıl Çağrı', 0]);
  await revokeAccess(account, patron);
  await readAll(user('isil'), assertFails);
  assert.equal((await fetchLinkedAccounts([unit], patron)).length, 0);
  const mine = user('isil').doc('accessRequests/isil');
  assert.equal((await mine.get()).data()!.status, 'REJECTED');
  await assertFails(mine.delete());
  await assertFails(mine.set(requestData('isil', 'Işıl Çağrı')));

  // Geri dönen personel yeniden onaylanabilir.
  await approveAccessRequest(request, listRosterPeople([unit])[0], { store: patron, user: patronUser });
  await readAll(user('isil'), assertSucceeds);
});

test('Ana yönetici çizelgedeki kendi kaydını kendisi bağlar; başkası bağlayamaz', async () => {
  await assertFails(linkOwnAccount(unit, 'Ece Su', 'ece', asClient(user('ece'))));
  await assertFails(linkOwnAccount(unit, 'Ece Su', 'buro', asClient(user('buro'))));
  const patron = asClient(user('patron'));
  await assert.rejects(linkOwnAccount(unit, 'Yabancı Biri', 'patron', patron), /personel listesinde yok/);
  await assert.rejects(linkOwnAccount(unit, 'Ali Can', 'patron', patron), /birden fazla/);
  await assert.rejects(linkOwnAccount(unit, 'Işıl Çağrı', 'patron', patron), /başka bir hesaba bağlı/);
  await linkOwnAccount(unit, 'Ece Su', 'patron', patron);
  await linkOwnAccount(unit, 'Ece Su', 'patron', patron);
  await admin(async (store) => {
    const lock = (await store.doc(root + '/profileLocks/ece_su').get()).data()!;
    const profile = (await store.doc('userProfiles/patron').get()).data()!;
    assert.deepEqual([lock.ownerUid, lock.verificationStatus, profile.verificationStatus, profile.personnelKey], ['patron', 'VERIFIED', 'VERIFIED', 'ece_su']);
  });
  // Personel grup değiştirince bağ yeni gruba taşınır.
  const moved = { ...unit, groupMembers: ['Işıl Çağrı, Ali Can, Ece Su', 'Ali Can'] } as InstitutionUnitDoc;
  await admin((store) => store.doc(root).update({ groupMembers: moved.groupMembers }));
  await linkOwnAccount(moved, 'Ece Su', 'patron', patron);
  await admin(async (store) => assert.equal((await store.doc(root + '/profileLocks/ece_su').get()).data()!.groupIdx, 0));
});

test('İl ayrımı açılınca herkes yalnız kendi ilini okur', async () => {
  const other = 'units/birim2';
  await admin(async (store) => {
    const { id: _id, ...data } = unit;
    await store.doc(other).set({ ...data, unitCode: 'ESK', city: 'Eskişehir' });
    await store.doc(other + '/rosterNotes/n').set({ unitId: 'birim2' });
    await store.doc('authorizedAdmins/ikiil@example.org').set({ email: 'ikiil@example.org', assignments: [{ city: 'Ankara' }, { city: 'Eskişehir' }] });
    await store.doc('authorizedAdmins/buro@example.org').set({ email: 'buro@example.org', assignments: [{ city: 'Kütahya' }] });
  });
  const cityList = (store: Store, city: string) => store.collection('units').where('city', '==', city).get();
  const patron = asClient(user('patron'));
  await assertSucceeds(user('isil').doc(other).get());
  await assertFails(setAccessPolicy({ approvedOnly: true, provinceOnly: true }, 'buro', asClient(user('buro'))));
  await assertFails(user('patron').doc('appConfig/access').set({ approvedOnly: false, provinceOnly: true, updatedByUid: 'patron', updatedAt: serverTimestamp() }));
  await setAccessPolicy({ approvedOnly: true, provinceOnly: true }, 'patron', patron);

  for (const who of ['isil', 'buro']) {
    await assertSucceeds(user(who).doc(root).get());
    await assertSucceeds(user(who).doc(root + '/rosterNotes/n').get());
    await assertSucceeds(cityList(user(who), 'Kütahya'));
    await assertFails(user(who).doc(other).get());
    await assertFails(user(who).doc(other + '/rosterNotes/n').get());
    await assertFails(cityList(user(who), 'Eskişehir'));
    await assertFails(user(who).collection('units').where('numGroups', '>=', 2).where('numGroups', '<=', 10).get());
  }
  // Kişi profilindeki ili kendisi yazabilir; bu ona başka ili açmaz.
  await admin((store) => store.doc('userProfiles/isil').update({ activeUnitCity: 'Eskişehir' }));
  await assertFails(cityList(user('isil'), 'Eskişehir'));
  await assertSucceeds(cityList(user('ikiil'), 'Eskişehir'));
  await assertFails(cityList(user('ikiil'), 'Kütahya'));
  await readAll(user('patron'), assertSucceeds);
  await assertSucceeds(user('patron').doc(other).get());
  await setAccessPolicy(OPEN_TO_APPROVED, 'patron', patron);
  await assertSucceeds(user('isil').doc(other).get());
});

test('Süper yönetici kaydını yalnız ana yönetici yazar; eklenen kişi bütün illerde yetkili olur', async () => {
  const grant = { name: 'Ece Su', createdAt: serverTimestamp() };
  // Ana yöneticinin gerçek adresi teste yazılmaz; kurallardaki adres özeti burada sahte bir adresinkiyle değiştirilir.
  const digest = createHash('sha256').update('vardiya112-root-v1:kok@example.org').digest('hex');
  const rules = readFileSync('firestore.rules', 'utf8').replace(/== '[0-9a-f]{64}'/g, `== '${digest}'`);
  const own = await initializeTestEnvironment({ projectId: 'demo-super-' + process.pid, firestore: { host: '127.0.0.1', port: 8080, rules } });
  try {
    const as = (uid: string, verified = true) =>
      own.authenticatedContext(uid, { email: uid + '@example.org', email_verified: verified, firebase: { sign_in_provider: 'google.com', identities: {} } }).firestore();
    await own.withSecurityRulesDisabled(async (ctx) => {
      const { id: _id, ...data } = unit;
      await ctx.firestore().doc(root).set(data);
      await ctx.firestore().doc('appConfig/access').set({ approvedOnly: true, provinceOnly: true });
    });
    await assertFails(as('ece').doc('admins/ece@example.org').set(grant));
    await assertFails(as('ece').doc(root).get());
    await assertFails(as('kok').doc('admins/kok@example.org').set(grant));
    await assertFails(as('kok').doc('admins/Ece@Example.org').set(grant));
    await assert.rejects(addSuperAdmin('Ece Su', 'ece@vardiya112.app', asClient(as('kok'))), /Kullanıcı adıyla/);
    await addSuperAdmin('Ece Su', ' Ece@Example.org ', asClient(as('kok')));

    await assertSucceeds(as('ece').doc('admins/ece@example.org').get());
    await assertSucceeds(as('ece').doc(root).get());
    await assertSucceeds(as('ece').collection('accessRequests').get());
    // Doğrulanmamış e-posta aynı adresi taşısa da yetki vermez.
    await assertFails(as('ece', false).doc(root).get());
    // Eklenen süper yönetici başkasını ekleyemez, kendini ya da başkasını kaldıramaz.
    await assertFails(as('ece').doc('admins/ali@example.org').set(grant));
    await assertFails(as('ece').doc('admins/ece@example.org').delete());
    await assertFails(as('ali').doc('admins/ece@example.org').get());

    await removeSuperAdmin('ece@example.org', asClient(as('kok')));
    await assertFails(as('ece').doc(root).get());
  } finally {
    await own.cleanup();
  }
});
