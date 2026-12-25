import { after, before, test } from 'node:test';
import { readFileSync } from 'node:fs';
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { serverTimestamp } from 'firebase/firestore';

// Firestore emülatörüyle çalışır (test-swap-board.ts gibi). Personel yolları sınanır.
let env: RulesTestEnvironment;
const people: Record<string, [string, string, number, string]> = {
  ali: ['Ali Can', 'ali_can', 0, 'birim1'], veli: ['Veli Tan', 'veli_tan', 1, 'birim1'],
};
const db = (uid: string) => env.authenticatedContext(uid, { email: uid + '@example.org', email_verified: true }).firestore();
const plan = (uid: string, over: object = {}) => ({
  unitId: 'birim1', ownerUid: uid, personName: people[uid][0], groupIdx: people[uid][2], year: 2027,
  periods: ['2027-07-01..2027-07-10'], note: '', updatedAt: serverTimestamp(), ...over,
});
const P = 'units/birim1/leavePlans/ali_2027';

before(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-leave-plan-' + process.pid,
    firestore: { host: '127.0.0.1', port: 8080, rules: readFileSync('firestore.rules', 'utf8') },
  });
  await env.withSecurityRulesDisabled(async (ctx) => {
    const store = ctx.firestore();
    await store.doc('units/birim1').set({ id: 'birim1', unitCode: 'birim1', city: 'Kütahya', name: 'birim1', institutionType: 'CAGRI_ALICI', numGroups: 2 });
    for (const [uid, [workerName, personKey, group, unitId]] of Object.entries(people)) {
      await store.doc('userProfiles/' + uid).set({ ownerUid: uid, activeUnitId: unitId, personKey, workerName, myGroupIdx: group, verificationStatus: 'VERIFIED' });
      await store.doc(`units/${unitId}/profileLocks/${personKey}`).set({ ownerUid: uid, unitId, personKey, personName: workerName, groupIdx: group, verificationStatus: 'VERIFIED' });
    }
  });
});
after(() => env.cleanup());

test('Kişi yalnız kendi planını kendi adıyla yazar', async () => {
  await assertFails(db('ali').doc('units/birim1/leavePlans/veli_2027').set(plan('ali')));
  await assertFails(db('ali').doc(P).set(plan('ali', { personName: 'Veli Tan' })));
  await assertFails(db('ali').doc(P).set(plan('ali', { groupIdx: 1 })));
  await assertFails(db('ali').doc(P).set(plan('ali', { periods: ['a', 'b', 'c', 'd'] })));
  await assertSucceeds(db('ali').doc(P).set(plan('ali')));
});

test('Başka personel planı okuyamaz ve silemez', async () => {
  await assertSucceeds(db('ali').doc(P).get());
  await assertFails(db('veli').doc(P).get());
  await assertFails(db('veli').doc(P).delete());
  await assertSucceeds(db('ali').doc(P).delete());
});
