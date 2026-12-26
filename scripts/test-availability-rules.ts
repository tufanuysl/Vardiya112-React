import { after, before, test } from 'node:test';
import { readFileSync } from 'node:fs';
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { serverTimestamp } from 'firebase/firestore';

// Firestore emülatörüyle çalışır (test-swap-board.ts gibi). Müsaitlik işaretinin personel yolları sınanır.
let env: RulesTestEnvironment;
const people: Record<string, [string, string, number, string]> = {
  ali: ['Ali Can', 'ali_can', 0, 'birim1'], veli: ['Veli Tan', 'veli_tan', 1, 'birim1'],
  yabanci: ['Can Su', 'can_su', 0, 'birim2'],
};
const db = (uid: string) => env.authenticatedContext(uid, { email: uid + '@example.org', email_verified: true }).firestore();
const mark = (uid: string, over: object = {}) => ({
  unitId: people[uid][3], ownerUid: uid, personName: people[uid][0], groupIdx: people[uid][2],
  days: ['2027-01-05', '2027-01-09'], updatedAt: serverTimestamp(), ...over,
});
const A = 'units/birim1/availability/ali';

before(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-availability-' + process.pid,
    firestore: { host: '127.0.0.1', port: 8080, rules: readFileSync('firestore.rules', 'utf8') },
  });
  await env.withSecurityRulesDisabled(async (ctx) => {
    const store = ctx.firestore();
    for (const id of ['birim1', 'birim2'])
      await store.doc('units/' + id).set({ id, unitCode: id, city: 'Kütahya', name: id, institutionType: 'CAGRI_ALICI', numGroups: 2 });
    for (const [uid, [workerName, personKey, group, unitId]] of Object.entries(people)) {
      await store.doc('userProfiles/' + uid).set({
        ownerUid: uid, activeUnitId: unitId, personKey, workerName, myGroupIdx: group, verificationStatus: 'VERIFIED',
      });
      await store.doc(`units/${unitId}/profileLocks/${personKey}`).set({
        ownerUid: uid, unitId, personKey, personName: workerName, groupIdx: group, verificationStatus: 'VERIFIED',
      });
    }
  });
});
after(() => env.cleanup());

test('Kişi yalnız kendi adı ve grubuyla kendi kaydını yazar', async () => {
  await assertSucceeds(db('ali').doc(A).set(mark('ali')));
  await assertSucceeds(db('ali').doc(A).set(mark('ali', { days: [] })));
  await assertFails(db('veli').doc(A).set(mark('ali')));
  await assertFails(db('ali').doc(A).set(mark('ali', { personName: 'Veli Tan' })));
  await assertFails(db('ali').doc(A).set(mark('ali', { groupIdx: 1 })));
  await assertFails(db('ali').doc(A).set(mark('ali', { fazla: true })));
  await assertFails(db('ali').doc(A).set(mark('ali', { days: Array.from({ length: 63 }, (_, i) => String(i)) })));
  await assertFails(db('yabanci').doc('units/birim1/availability/yabanci').set(mark('yabanci', { unitId: 'birim1' })));
});

test('Aynı kurum okur, başka kurum okuyamaz; yalnız sahibi siler', async () => {
  await assertSucceeds(db('ali').doc(A).set(mark('ali')));
  await assertSucceeds(db('veli').doc(A).get());
  await assertSucceeds(db('veli').collection('units/birim1/availability').get());
  await assertFails(db('yabanci').doc(A).get());
  await assertFails(db('veli').doc(A).delete());
  await assertSucceeds(db('ali').doc(A).delete());
});

test('Hesabını silen kişi, onayı kalkmış olsa da kendi kaydını siler', async () => {
  await assertSucceeds(db('ali').doc(A).set(mark('ali')));
  await env.withSecurityRulesDisabled((ctx) => ctx.firestore().doc('userProfiles/ali').update({ verificationStatus: 'PENDING' }));
  await assertSucceeds(db('ali').doc(A).delete());
  // Hiç işaretlememiş kişide de hata çıkmaz
  await assertSucceeds(db('ali').doc(A).delete());
});
