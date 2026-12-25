import { after, before, test } from 'node:test';
import { readFileSync } from 'node:fs';
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { arrayRemove, arrayUnion, serverTimestamp } from 'firebase/firestore';

// Firestore emülatörüyle çalışır (test-swap-board.ts gibi). Yönetici yolları yetki kayıtları ister;
// burada personelin gönüllü olma ve vazgeçme kuralları sınanır.
let env: RulesTestEnvironment;
const people: Record<string, [string, string, number, string]> = {
  ali: ['Ali Can', 'ali_can', 0, 'birim1'], veli: ['Veli Tan', 'veli_tan', 1, 'birim1'],
  yabanci: ['Can Su', 'can_su', 0, 'birim2'],
};
const db = (uid: string) => env.authenticatedContext(uid, { email: uid + '@example.org', email_verified: true }).firestore();
const S = 'units/birim1/openShifts/2027-01-05_GUNDUZ';
const entry = (uid: string) => `${uid}|${people[uid][0]}|${people[uid][2]}`;
const now = serverTimestamp;

before(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-open-shift-' + process.pid,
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
    await store.doc(S).set({
      unitId: 'birim1', date: '2027-01-05', shiftType: 'GUNDUZ', note: '', status: 'OPEN', createdByUid: 'yonetici',
      volunteers: [], filledName: '', createdAt: new Date(), updatedAt: new Date(),
    });
  });
});
after(() => env.cleanup());

test('Personel ilan açamaz, aynı kurum okur', async () => {
  await assertFails(db('ali').doc('units/birim1/openShifts/2027-01-06_GUNDUZ').set({
    unitId: 'birim1', date: '2027-01-06', shiftType: 'GUNDUZ', note: '', status: 'OPEN', createdByUid: 'ali',
    volunteers: [], filledName: '', createdAt: now(), updatedAt: now(),
  }));
  await assertSucceeds(db('veli').doc(S).get());
  await assertFails(db('yabanci').doc(S).get());
});

test('Personel yalnız kendi kimliğiyle gönüllü olur ve vazgeçer', async () => {
  await assertFails(db('ali').doc(S).update({ volunteers: [entry('veli')], updatedAt: now() }));
  await assertFails(db('ali').doc(S).update({ volunteers: ['ali|Veli Tan|1'], updatedAt: now() }));
  await assertFails(db('ali').doc(S).update({ status: 'FILLED', filledName: 'Ali Can', updatedAt: now() }));
  await assertFails(db('yabanci').doc(S).update({ volunteers: arrayUnion(entry('yabanci')), updatedAt: now() }));
  await assertSucceeds(db('ali').doc(S).update({ volunteers: arrayUnion(entry('ali')), updatedAt: now() }));
  await assertSucceeds(db('veli').doc(S).update({ volunteers: arrayUnion(entry('veli')), updatedAt: now() }));
  await assertFails(db('veli').doc(S).update({ volunteers: arrayRemove(entry('ali')), updatedAt: now() }));
  await assertSucceeds(db('ali').doc(S).update({ volunteers: arrayRemove(entry('ali')), updatedAt: now() }));
  await assertFails(db('ali').doc(S).delete());
});
