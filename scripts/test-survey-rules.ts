import { testRules, TEST_ROOT_EMAIL } from './lib-test-rules';
import { after, before, beforeEach, test } from 'node:test';
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { deleteDoc, doc, getDoc, increment, serverTimestamp, setDoc, Timestamp, updateDoc, writeBatch } from 'firebase/firestore';

// Firestore emülatörüyle çalışır. Birim anketi: sorumlu yalnız kendi birimine anket açar; doğrulanmış personel bir kez
// yanıtlar, yanıt kişiyle birlikte tutulmaz; sonuç en az 3 yanıtla okunur.
let env: RulesTestEnvironment;
const people: Record<string, [string, string]> = { ali: ['Ali Can', 'ali_can'], veli: ['Veli Tan', 'veli_tan'], elif: ['Elif Su', 'elif_su'] };
const user = (uid: string, email = `${uid}@example.org`) => env.authenticatedContext(uid, { email, email_verified: true }).firestore();
const root = () => user('kok', TEST_ROOT_EMAIL);
const SUPERVISOR = ['admin.panel.access', 'leave.view', 'leave.approve_gs', 'shift.view', 'personnel.view', 'group.view', 'institution.view', 'shift.create', 'shift.edit', 'shift.export'];
const ZERO = { o0: 0, o1: 0, o2: 0, o3: 0, o4: 0, o5: 0 };
const inDays = (n: number) => Timestamp.fromMillis(Date.now() + n * 86400_000);
const ID = 'ann_1';

const announcement = (unitId: string, uid: string, extra: Record<string, unknown> = {}) => ({
  unitId, title: 'Yemek hangi gün olsun?', content: 'Seçenekler: Pazartesi, Salı, Cuma', authorName: 'Sorumlu', authorUid: uid,
  attachmentName: '', attachmentType: '', attachmentDataUrl: '', surveyOptions: ['Pazartesi', 'Salı', 'Cuma'], surveyEndsAt: inDays(7),
  createdAt: serverTimestamp(), updatedAt: serverTimestamp(), ...extra,
});
const open = (db: ReturnType<typeof user>, uid: string, unitId = 'birim1', extra: Record<string, unknown> = {}, result: Record<string, unknown> = {}) => {
  const batch = writeBatch(db);
  batch.set(doc(db, `units/${unitId}/announcements/${ID}`), announcement(unitId, uid, extra));
  batch.set(doc(db, `units/${unitId}/surveyResults/${ID}`), { unitId, surveyId: ID, count: 0, votes: ZERO, ...result });
  return batch.commit();
};
const vote = (uid: string, keys: string[], opts: { voter?: boolean; count?: number; by?: number } = {}) => {
  const db = user(uid);
  const batch = writeBatch(db);
  if (opts.voter !== false) batch.set(doc(db, `units/birim1/surveyVoters/${ID}_${uid}`), { surveyId: ID });
  batch.update(doc(db, `units/birim1/surveyResults/${ID}`), {
    count: increment(opts.count ?? 1),
    ...Object.fromEntries(keys.map((k) => [`votes.${k}`, increment(opts.by ?? 1)])),
  });
  return batch.commit();
};

before(async () => {
  env = await initializeTestEnvironment({ projectId: 'demo-survey-' + process.pid, firestore: { host: '127.0.0.1', port: 8080, rules: testRules() } });
});
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const store = ctx.firestore();
    for (const id of ['birim1', 'birim2']) {
      await setDoc(doc(store, 'units/' + id), { id, unitCode: id, city: 'Kütahya', name: id, institutionType: id === 'birim1' ? 'GUVENLIK' : 'TEKNIK', numGroups: 4 });
    }
    await setDoc(doc(store, 'authorizedAdmins/amir@example.org'), {
      email: 'amir@example.org', name: 'Amir', unitCode: 'birim1', city: 'Kütahya', institutionType: 'GUVENLIK', hierarchyTier: 'INSTITUTION_ADMIN',
      adminRole: 'UNIT_SUPERVISOR', assignedGroupIdx: -1, permissions: SUPERVISOR,
      assignments: [{ id: 'a1', city: 'Kütahya', unitId: 'birim1', unitCode: 'birim1', institutionType: 'GUVENLIK', tier: 'INSTITUTION_ADMIN', adminRole: 'UNIT_SUPERVISOR', groupIdx: -1, permissions: SUPERVISOR }],
    });
    for (const [uid, [workerName, personKey]] of Object.entries(people)) {
      await setDoc(doc(store, 'userProfiles/' + uid), { ownerUid: uid, activeUnitId: 'birim1', personKey, workerName, myGroupIdx: 0, verificationStatus: 'VERIFIED' });
      await setDoc(doc(store, `units/birim1/profileLocks/${personKey}`), { ownerUid: uid, unitId: 'birim1', personKey, personName: workerName, groupIdx: 0, verificationStatus: 'VERIFIED' });
    }
  });
});
after(() => env.cleanup());

test('Birim sorumlusu yalnız kendi birimine duyuru ve anket açar', async () => {
  const amir = user('amir');
  await assertSucceeds(open(amir, 'amir'));
  await assertFails(open(amir, 'amir', 'birim2'));
  const { surveyOptions: _o, surveyEndsAt: _e, ...plain } = announcement('birim1', 'amir');
  await assertSucceeds(setDoc(doc(amir, 'units/birim1/announcements/ann_2'), plain));
  await assertFails(setDoc(doc(amir, 'units/birim2/announcements/ann_2'), { ...plain, unitId: 'birim2' }));
  await assertFails(open(user('ali'), 'ali'));
});

test('Eksik ya da hileli anket açılamaz', async () => {
  const amir = user('amir');
  await assertFails(open(amir, 'amir', 'birim1', { surveyOptions: ['Tek'] }));
  await assertFails(open(amir, 'amir', 'birim1', { surveyOptions: ['a', 'b', 'c', 'd', 'e', 'f', 'g'] }));
  await assertFails(open(amir, 'amir', 'birim1', { surveyEndsAt: 'yarın' }));
  await assertFails(open(amir, 'amir', 'birim1', {}, { count: 5 }));
  await assertFails(open(amir, 'amir', 'birim1', {}, { votes: { ...ZERO, o1: 3 } }));
  await assertFails(setDoc(doc(amir, 'units/birim1/surveyResults/ann_9'), { unitId: 'birim1', surveyId: 'ann_9', count: 0, votes: ZERO }));
});

test('Personel bir kez ve yalnız bir seçeneği yanıtlar', async () => {
  await assertSucceeds(open(user('amir'), 'amir'));
  await assertFails(vote('ali', ['o1'], { voter: false }));
  await assertFails(vote('ali', ['o0', 'o1']));
  await assertFails(vote('ali', ['o3']));
  await assertFails(vote('ali', ['o1'], { by: 2 }));
  await assertFails(vote('ali', ['o1'], { count: 2 }));
  await assertSucceeds(vote('ali', ['o1']));
  await assertFails(vote('ali', ['o1']));
  await assertFails(vote('amir', ['o0']));
  await env.withSecurityRulesDisabled(async (ctx) => {
    const x = (await getDoc(doc(ctx.firestore(), `units/birim1/surveyResults/${ID}`))).data();
    if (x?.count !== 1 || x.votes.o1 !== 1 || x.votes.o0 !== 0) throw new Error('Toplam yanlış: ' + JSON.stringify(x));
  });
});

test('Sonucu yalnız yetkili, en az 3 yanıtla okur; kimin yanıtladığını kimse okuyamaz', async () => {
  const amir = user('amir');
  const R = `units/birim1/surveyResults/${ID}`;
  await assertSucceeds(open(amir, 'amir'));
  await assertSucceeds(vote('ali', ['o0']));
  await assertSucceeds(vote('veli', ['o1']));
  await assertFails(getDoc(doc(amir, R)));
  await assertSucceeds(vote('elif', ['o1']));
  await assertSucceeds(getDoc(doc(amir, R)));
  await assertFails(getDoc(doc(user('ali'), R)));
  const V = `units/birim1/surveyVoters/${ID}_ali`;
  await assertSucceeds(getDoc(doc(user('ali'), V)));
  await assertFails(getDoc(doc(user('veli'), V)));
  await assertFails(getDoc(doc(amir, V)));
  await assertFails(getDoc(doc(root(), V)));
});

test('Yayındaki sorunun yalnız bitişi değişir; biten anket yanıt almaz', async () => {
  const amir = user('amir');
  const A = doc(amir, `units/birim1/announcements/${ID}`);
  await assertSucceeds(open(amir, 'amir'));
  await assertFails(updateDoc(A, { surveyOptions: ['Evet', 'Hayır', 'Belki'], updatedAt: serverTimestamp() }));
  await assertFails(updateDoc(A, { title: 'Başka soru', updatedAt: serverTimestamp() }));
  await assertSucceeds(updateDoc(A, { surveyEndsAt: serverTimestamp(), updatedAt: serverTimestamp() }));
  await assertFails(vote('ali', ['o0']));
  await assertFails(deleteDoc(doc(user('ali'), `units/birim1/surveyResults/${ID}`)));
  await assertSucceeds(deleteDoc(doc(amir, `units/birim1/surveyResults/${ID}`)));
  await assertSucceeds(deleteDoc(A));
});
