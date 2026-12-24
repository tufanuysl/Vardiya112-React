import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { readFileSync } from 'node:fs';
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { serverTimestamp, type Firestore } from 'firebase/firestore';
import type { InstitutionUnitDoc } from '../src/types';
import {
  approveAccessRequest, fetchLinkedAccounts, isPermissionDenied, listRosterPeople, matchRequest, revokeAccess, setApprovedOnly,
  type AccessRequest,
} from '../src/services/accessApproval';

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
    await store.doc('admins/patron').set({ active: true });
    await store.doc('authorizedAdmins/buro@example.org').set({ email: 'buro@example.org' });
    await store.doc('authorizedAdmins/eski@example.org').set({ email: 'eski@example.org', endsAtMs: 1 });
    for (const path of ['rosterNotes/n', 'tableMeta/style', 'announcements/a']) await store.doc(`${root}/${path}`).set({ unitId: 'birim1' });
    await store.doc(root + '/announcements/a/chunks/0').set({ unitId: 'birim1', announcementId: 'a' });
  });
});
after(() => env.cleanup());

test('Anahtarı yalnız ana yönetici açar; açılınca onaysız hesap okuyamaz, yöneticiler okur', async () => {
  await readAll(user('isil'), assertSucceeds);
  await assertFails(setApprovedOnly(true, 'buro', asClient(user('buro'))));
  await setApprovedOnly(true, 'patron', asClient(user('patron')));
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
