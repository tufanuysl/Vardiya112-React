import { TEST_ROOT_EMAIL, testRules } from './lib-test-rules';
import { after, before, beforeEach, test } from 'node:test';
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { doc, getDoc, increment, setDoc, writeBatch } from 'firebase/firestore';

// Firestore emülatörüyle çalışır (test-swap-board.ts gibi). Nabız anketi sunucusuz: personel tek yazımda
// ayın toplamını artırır ve "bu ay yanıt verdi" kaydını açar; ikinci yanıt, eksik kayıt ya da hileli artış reddedilir.
let env: RulesTestEnvironment;
const people: Record<string, [string, string, number]> = { ali: ['Ali Can', 'ali_can', 0], veli: ['Veli Tan', 'veli_tan', 1] };
const staff = (uid: string) => env.authenticatedContext(uid, { email: uid + '@example.org', email_verified: true }).firestore();
const root = () => env.authenticatedContext('kok', { email: TEST_ROOT_EMAIL, email_verified: true }).firestore();
const month = (() => {
  const t = new Date(Date.now() + 3 * 3600_000);
  return `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, '0')}`;
})();
const R = `units/birim1/pulseResults/${month}`;

const answer = (uid: string, a: [number, number, number], opts: { voter?: boolean; m?: string } = {}) => {
  const db = staff(uid);
  const m = opts.m || month;
  const batch = writeBatch(db);
  if (opts.voter !== false) batch.set(doc(db, `units/birim1/pulseVoters/${m}_${uid}`), { month: m });
  batch.set(
    doc(db, `units/birim1/pulseResults/${m}`),
    { unitId: 'birim1', month: m, count: increment(1), sums: { q0: increment(a[0]), q1: increment(a[1]), q2: increment(a[2]) } },
    { merge: true }
  );
  return batch.commit();
};

before(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-pulse-' + process.pid,
    firestore: { host: '127.0.0.1', port: 8080, rules: testRules() },
  });
});
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const store = ctx.firestore();
    await setDoc(doc(store, 'units/birim1'), { id: 'birim1', unitCode: 'birim1', city: 'Kütahya', name: 'birim1', institutionType: 'CAGRI_ALICI', numGroups: 2 });
    for (const [uid, [workerName, personKey, group]] of Object.entries(people)) {
      await setDoc(doc(store, 'userProfiles/' + uid), { ownerUid: uid, activeUnitId: 'birim1', personKey, workerName, myGroupIdx: group, verificationStatus: 'VERIFIED' });
      await setDoc(doc(store, `units/birim1/profileLocks/${personKey}`), { ownerUid: uid, unitId: 'birim1', personKey, personName: workerName, groupIdx: group, verificationStatus: 'VERIFIED' });
    }
  });
});
after(() => env.cleanup());

test('Personel ayda bir kez yanıt verir, toplam artar', async () => {
  await assertSucceeds(answer('ali', [3, 4, 5]));
  await assertSucceeds(answer('veli', [1, 2, 3]));
  await assertFails(answer('ali', [5, 5, 5]));
  await env.withSecurityRulesDisabled(async (ctx) => {
    const x = (await getDoc(doc(ctx.firestore(), R))).data();
    if (x?.count !== 2 || x.sums.q0 !== 4 || x.sums.q2 !== 8) throw new Error('Toplam yanlış: ' + JSON.stringify(x));
  });
});

test('Kayıtsız yanıt, geçersiz puan ve başka ay reddedilir', async () => {
  await assertFails(answer('ali', [3, 3, 3], { voter: false }));
  await assertFails(answer('ali', [6, 3, 3]));
  await assertFails(answer('ali', [0, 3, 3]));
  await assertFails(answer('ali', [3, 3, 3], { m: '2020-01' }));
});

test('Toplamı okuma ve oy kaydı', async () => {
  for (const uid of ['ali', 'veli']) await assertSucceeds(answer(uid, [3, 3, 3]));
  await assertFails(getDoc(doc(staff('ali'), R)));
  await assertFails(getDoc(doc(root(), R)));
  await assertSucceeds(getDoc(doc(staff('ali'), `units/birim1/pulseVoters/${month}_ali`)));
  await assertFails(getDoc(doc(staff('veli'), `units/birim1/pulseVoters/${month}_ali`)));
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), R), { unitId: 'birim1', month, count: 5, sums: { q0: 15, q1: 15, q2: 15 } });
  });
  await assertSucceeds(getDoc(doc(root(), R)));
  await assertFails(getDoc(doc(staff('ali'), R)));
});
