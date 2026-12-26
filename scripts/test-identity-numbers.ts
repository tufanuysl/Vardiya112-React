import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { serverTimestamp, type Firestore } from 'firebase/firestore';
import { removeSharedIdentityNumbers } from '../src/services/identityNumbers';
import { containsIdentityNumber, isValidIdentityNumber, nameWithoutNumber, stripIdentityNumbers } from '../src/utils/identityNumber';

// Firestore emülatörüyle çalışır. T.C. kimlik numarası: kişi yalnız kendi numarasını girer ve siler,
// çizelge yetkilisi okur, başkası göremez; numara ortak çıktı ayarlarına yazılamaz.
// 10000000146 herkese açık örnek numaradır, kimseye ait değildir.
const NO = '10000000146';
let env: RulesTestEnvironment;
const people: Record<string, [string, string, number, string]> = {
  ali: ['Ali Can', 'ali_can', 0, 'guvenlik'], veli: ['Veli Tan', 'veli_tan', 1, 'guvenlik'], can: ['Can Er', 'can_er', 0, 'cagri'],
};
const db = (uid: string) => env.authenticatedContext(uid, { email: uid + '@example.org', email_verified: true }).firestore();
const record = (uid: string, over: object = {}) => ({
  unitId: people[uid][3], personKey: people[uid][1], ownerUid: uid, number: NO, noticeDate: '25 Aralık 2026', updatedAt: serverTimestamp(), ...over,
});
const P = 'units/guvenlik/identityNumbers/ali_can';
const STYLE = 'units/guvenlik/tableMeta/style';
const style = (pdfDocMetaJson: string) => ({
  unitId: 'guvenlik', tableTheme: 'classic', fontSize: 'md', rowDensity: 'normal', highlightWeekends: false, zebraGroups: false,
  colorizeShiftCodes: false, showTotalsColumn: false, highlightToday: true, boldGroupDividers: true, showLegend: true, customTitle: '',
  cellHighlights: {}, pdfDocMetaJson, updatedByUid: 'root', createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
});
const adminDoc = (email: string, permissions: string[]) => ({
  email, name: email, adminRole: 'BIRIM_SORUMLUSU', city: 'Kütahya', unitCode: 'GUV', groupIdx: -1, permissions, status: 'ACTIVE',
});

before(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-identity-' + process.pid,
    firestore: { host: '127.0.0.1', port: 8080, rules: readFileSync('firestore.rules', 'utf8') },
  });
  await env.withSecurityRulesDisabled(async (ctx) => {
    const store = ctx.firestore();
    await store.doc('units/guvenlik').set({ unitCode: 'GUV', city: 'Kütahya', name: 'Güvenlik', institutionType: 'GUVENLIK', groupCycleMode: 'SECURITY_NWH', numGroups: 4 });
    await store.doc('units/cagri').set({ unitCode: 'CAG', city: 'Kütahya', name: 'Çağrı', institutionType: 'CAGRI_ALICI', groupCycleMode: '112_CLASSIC', numGroups: 4 });
    await store.doc('admins/root@example.org').set({ email: 'root@example.org' });
    await store.doc('authorizedAdmins/sorumlu@example.org').set(adminDoc('sorumlu@example.org', ['shift.view', 'shift.edit', 'personnel.edit']));
    await store.doc('authorizedAdmins/izinci@example.org').set(adminDoc('izinci@example.org', ['leave.view', 'leave.approve']));
    for (const [uid, [workerName, personKey, group, unitId]] of Object.entries(people)) {
      await store.doc('userProfiles/' + uid).set({ ownerUid: uid, activeUnitId: unitId, personKey, workerName, myGroupIdx: group, verificationStatus: 'VERIFIED' });
      await store.doc(`units/${unitId}/profileLocks/${personKey}`).set({ ownerUid: uid, unitId, personKey, personName: workerName, groupIdx: group, verificationStatus: 'VERIFIED' });
    }
  });
});
after(() => env.cleanup());

test('Kişi yalnız kendi numarasını, açıklama tarihiyle ve güvenlik biriminde yazar', async () => {
  await assertSucceeds(db('ali').doc(P).get());
  await assertFails(db('ali').doc('units/guvenlik/identityNumbers/veli_tan').set(record('ali', { personKey: 'veli_tan' })));
  await assertFails(db('veli').doc(P).set(record('ali', { ownerUid: 'veli' })));
  await assertFails(db('ali').doc(P).set(record('ali', { number: '123' })));
  await assertFails(db('ali').doc(P).set(record('ali', { noticeDate: '' })));
  await assertFails(db('ali').doc(P).set(record('ali', { personName: 'Ali Can' })));
  await assertFails(db('can').doc('units/cagri/identityNumbers/can_er').set(record('can')));
  await assertFails(db('sorumlu').doc(P).set(record('ali')));
  await assertFails(db('root').doc(P).set(record('ali', { ownerUid: 'root' })));
  await assertSucceeds(db('ali').doc(P).set(record('ali')));
});

test('Numarayı sahibi ve çizelge yetkilisi okur, öteki herkes geri çevrilir', async () => {
  await assertSucceeds(db('ali').doc(P).get());
  await assertSucceeds(db('sorumlu').collection('units/guvenlik/identityNumbers').get());
  await assertSucceeds(db('root').collection('units/guvenlik/identityNumbers').get());
  for (const uid of ['veli', 'can', 'izinci']) {
    await assertFails(db(uid).doc(P).get());
    await assertFails(db(uid).collection('units/guvenlik/identityNumbers').get());
    await assertFails(db(uid).doc(P).delete());
  }
  await assertFails(env.unauthenticatedContext().firestore().doc(P).get());
});

test('Sahibi istediği an, personel yetkilisi ayrılan kişi için siler', async () => {
  await assertSucceeds(db('ali').doc(P).delete());
  await assertSucceeds(db('ali').doc(P).set(record('ali')));
  await assertSucceeds(db('sorumlu').doc(P).delete());
});

test('Numara ortak çıktı ayarlarına yazılamaz, eskiden yazılan silinir', async () => {
  const old = JSON.stringify({ preparerName: 'Ali Can', personnelIds: { 'ali can': NO } });
  await assertFails(db('root').doc(STYLE).set(style(old)));
  await assertFails(db('root').doc(STYLE).set(style(JSON.stringify({ preparerTitle: `Güvenlik ${NO}` }))));
  await env.withSecurityRulesDisabled((ctx) => ctx.firestore().doc(STYLE).set(style(old)));
  const store = db('root') as unknown as Firestore;
  assert.equal(await removeSharedIdentityNumbers(['guvenlik', 'cagri'], 'root', store), 1);
  assert.equal(await removeSharedIdentityNumbers(['guvenlik', 'cagri'], 'root', store), 0);
  const left = (await db('root').doc(STYLE).get()).data()?.pdfDocMetaJson as string;
  assert.deepEqual(JSON.parse(left), { preparerName: 'Ali Can' });
  await assertSucceeds(db('root').doc(STYLE).update({ pdfDocMetaJson: JSON.stringify({ footerNotes: [{ text: 'Tel 02741234567' }] }), updatedAt: serverTimestamp() }));
});

test('Numara denetimi, addan ayıklama ve ayar temizliği', () => {
  assert.equal(isValidIdentityNumber(NO), true);
  for (const wrong of ['10000000147', '00000000146', '1000000014', '', '12345678901']) assert.equal(isValidIdentityNumber(wrong), false, wrong);
  assert.equal(nameWithoutNumber(`Ali Can - ${NO}`), 'Ali Can');
  assert.equal(nameWithoutNumber(`Ali Can (${NO})`), 'Ali Can');
  assert.equal(nameWithoutNumber('Ali Can'), 'Ali Can');
  assert.equal(nameWithoutNumber(NO), '');
  assert.equal(containsIdentityNumber('Tel 02741234567'), false);
  assert.equal(containsIdentityNumber(`a${NO}`), true);
  assert.equal(stripIdentityNumbers('{"a":1,"personnelIds":{}}'), '{"a":1,"personnelIds":{}}');
  assert.equal(stripIdentityNumbers(`{"a":1,"personnelIds":{"x":"${NO}"}}`), '{"a":1}');
});
