import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { readFileSync } from 'node:fs';
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { serverTimestamp } from 'firebase/firestore';

let env: RulesTestEnvironment;
const people: Record<string, [string, string, number, string]> = {
  ali: ['Ali Can', 'ali_can', 0, 'birim1'], veli: ['Veli Tan', 'veli_tan', 1, 'birim1'],
  ece: ['Ece Işık', 'ece_isik', 1, 'birim1'], yabanci: ['Can Su', 'can_su', 0, 'birim2'],
};
const db = (uid: string) => env.authenticatedContext(uid, { email: uid + '@example.org', email_verified: true }).firestore();
const offers = 'units/birim1/swapOffers';
const now = serverTimestamp;
const offer = (uid: string, over: object = {}) => ({
  unitId: 'birim1', ownerUid: uid, ownerName: people[uid][0], groupIdx: people[uid][2], date: '2027-01-02',
  shiftType: 'GUNDUZ', note: 'Düğün', status: 'OPEN', takerUid: '', takerName: '', takerGroupIdx: -1,
  createdAt: now(), updatedAt: now(), ...over,
});
const take = (uid: string, over: object = {}) => ({
  status: 'TAKEN', takerUid: uid, takerName: people[uid][0], takerGroupIdx: people[uid][2], updatedAt: now(), ...over,
});
// İlan kimliği sabittir: sahip_tarih_vardiya.
const A = 'ali_2027-01-02_GUNDUZ';
const free = () => ({ status: 'OPEN', takerUid: '', takerName: '', takerGroupIdx: -1, updatedAt: now() });

before(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-swap-board-' + process.pid,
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

test('Doğrulanmış personel yalnızca kendi adına ilan açar', async () => {
  const mine = db('ali').collection(offers);
  await assertSucceeds(mine.doc(A).set(offer('ali')));
  // Aynı nöbet ikinci kez ilan edilemez; kimlik sahip, tarih ve vardiyayla uyuşmalı.
  await assertFails(mine.doc(A).set(offer('ali')));
  await assertFails(mine.doc('a').set(offer('ali')));
  await assertFails(mine.doc('veli_2027-01-02_GUNDUZ').set(offer('ali')));
  await assertFails(mine.doc('ali_2027-01-03_GUNDUZ').set(offer('ali')));
  await assertFails(mine.doc('b').set({ ...offer('ali'), ownerName: 'Veli Tan' }));
  await assertFails(mine.doc('c').set({ ...offer('ali'), groupIdx: 1 }));
  await assertFails(mine.doc('d').set(offer('veli')));
  await assertFails(mine.doc('e').set({ ...offer('ali'), note: 'x'.repeat(121) }));
  await assertFails(mine.doc('f').set({ ...offer('ali'), telefon: '1' }));
  await assertFails(mine.doc('g').set({ ...offer('ali'), ...take('veli') }));
  await assertFails(db('yabanci').collection(offers).doc('h').set(offer('yabanci')));
});

test('Panoyu yalnızca aynı kurum okur', async () => {
  const list = (uid: string) => db(uid).collection(offers).where('date', '>=', '2027-01-01').get();
  assert.equal((await assertSucceeds(list('veli'))).size, 1);
  await assertFails(list('yabanci'));
  await assertFails(env.unauthenticatedContext().firestore().collection(offers).get());
});

test('Talip olma, vazgeçme ve kaldırma yetkileri', async () => {
  const at = (uid: string) => db(uid).doc(offers + '/' + A);
  await assertFails(at('ali').update(take('ali')));
  await assertFails(at('veli').update(take('veli', { takerName: 'Ece Işık' })));
  await assertFails(at('veli').update(take('veli', { date: '2027-01-09' })));
  await assertFails(at('yabanci').update(take('yabanci')));
  await assertSucceeds(at('veli').update(take('veli')));
  await assertFails(at('ece').update(take('ece')));
  await assertFails(at('ece').update(free()));
  await assertSucceeds(at('veli').update(free()));
  await assertSucceeds(at('ece').update(take('ece')));
  await assertSucceeds(at('ali').update(free()));
  await assertFails(at('veli').delete());
  await assertSucceeds(at('ali').delete());
});

test('Profil adını değiştiren kişi panoda başkasının adını kullanamaz', async () => {
  // Kişi profilindeki adı kendisi değiştirebilir; kural adı personel anahtarıyla karşılaştırır.
  await env.withSecurityRulesDisabled(async (ctx) => {
    await ctx.firestore().doc('userProfiles/ali').update({ workerName: 'Veli Tan' });
    await ctx.firestore().doc('userProfiles/ece').update({ workerName: 'Veli Tan' });
  });
  try {
    await assertFails(db('ali').collection(offers).doc(A).set({ ...offer('ali'), ownerName: 'Veli Tan' }));
    await assertSucceeds(db('ali').collection(offers).doc(A).set(offer('ali')));
    await assertFails(db('ece').doc(offers + '/' + A).update(take('ece', { takerName: 'Veli Tan' })));
    await assertSucceeds(db('ece').doc(offers + '/' + A).update(take('ece')));
  } finally {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await ctx.firestore().doc('userProfiles/ali').update({ workerName: 'Ali Can' });
      await ctx.firestore().doc('userProfiles/ece').update({ workerName: 'Ece Işık' });
      await ctx.firestore().doc(offers + '/' + A).delete();
    });
  }
});
