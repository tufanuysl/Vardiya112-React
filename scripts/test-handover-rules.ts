import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { readFileSync } from 'node:fs';
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { arrayUnion, serverTimestamp } from 'firebase/firestore';

// Firestore emülatörüyle çalışır (test-swap-board.ts gibi).
let env: RulesTestEnvironment;
const people: Record<string, [string, string, number, string]> = {
  ali: ['Ali Can', 'ali_can', 0, 'birim1'], ayse: ['Ayşe Ak', 'ayse_ak', 0, 'birim1'],
  veli: ['Veli Tan', 'veli_tan', 1, 'birim1'], yabanci: ['Can Su', 'can_su', 0, 'birim2'],
};
const db = (uid: string) => env.authenticatedContext(uid, { email: uid + '@example.org', email_verified: true }).firestore();
const notes = 'units/birim1/handoverNotes';
const now = serverTimestamp;
const N = '2027-01-03_AKSAM_g0';
const note = (uid: string, over: object = {}) => ({
  unitId: 'birim1', groupIdx: people[uid][2], shiftDate: '2027-01-03', shiftType: 'AKSAM', text: 'Kulaklık 3 arızalı',
  authorUid: uid, authorName: people[uid][0], ackUids: [], createdAt: now(), updatedAt: now(), ...over,
});

before(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-handover-' + process.pid,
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

test('Not yalnız kendi grubunun nöbetine, kendi adıyla yazılır', async () => {
  const col = db('ali').collection(notes);
  await assertFails(col.doc('a').set(note('ali')));
  await assertFails(col.doc('2027-01-03_AKSAM_g1').set(note('ali', { groupIdx: 1 })));
  await assertFails(col.doc(N).set(note('ali', { authorName: 'Ayşe Ak' })));
  await assertFails(col.doc(N).set(note('ali', { text: 'x'.repeat(601) })));
  await assertFails(col.doc(N).set(note('ali', { ackUids: ['veli'] })));
  await assertFails(col.doc(N).set(note('ali', { telefon: '1' })));
  await assertFails(db('veli').collection(notes).doc(N).set(note('veli', { groupIdx: 0 })));
  await assertFails(db('yabanci').collection('units/birim2/handoverNotes').doc('2027-01-03_AKSAM_g0').set(note('yabanci', { unitId: 'birim1' })));
  await assertSucceeds(col.doc(N).set(note('ali')));
  await assertFails(col.doc(N).set(note('ali')));
});

test('Notu yalnız aynı kurum okur', async () => {
  const list = (uid: string) => db(uid).collection(notes).where('shiftDate', '>=', '2027-01-01').get();
  assert.equal((await assertSucceeds(list('veli'))).size, 1);
  await assertFails(list('yabanci'));
  await assertFails(env.unauthenticatedContext().firestore().collection(notes).get());
});

test('Aynı grup düzeltir, başka grup yalnız okudum der', async () => {
  const at = (uid: string) => db(uid).doc(notes + '/' + N);
  await assertSucceeds(at('ayse').update({ text: 'Kulaklık 3 değişti', authorUid: 'ayse', authorName: 'Ayşe Ak', updatedAt: now() }));
  await assertFails(at('veli').update({ text: 'başka', authorUid: 'veli', authorName: 'Veli Tan', updatedAt: now() }));
  await assertFails(at('veli').update({ ackUids: ['ali'], updatedAt: now() }));
  await assertSucceeds(at('veli').update({ ackUids: arrayUnion('veli'), updatedAt: now() }));
  await assertFails(at('veli').update({ ackUids: ['veli', 'veli'], updatedAt: now() }));
  await assertFails(at('yabanci').update({ ackUids: arrayUnion('yabanci'), updatedAt: now() }));
  await assertFails(at('ayse').update({ text: 'x', authorUid: 'ayse', authorName: 'Ayşe Ak', ackUids: [], updatedAt: now() }));
});

test('Notu yazan siler, başkası silemez', async () => {
  await assertFails(db('veli').doc(notes + '/' + N).delete());
  await assertFails(db('ali').doc(notes + '/' + N).delete());
  await assertSucceeds(db('ayse').doc(notes + '/' + N).delete());
});
