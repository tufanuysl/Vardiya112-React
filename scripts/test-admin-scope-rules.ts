/**
 * Kimin neyi okuyup yazabildiği: hesap listesi, bağlanmamış hesaplar, boş duyuru ve
 * 1'den 5'e kadar görevi olan yöneticilerin işlemleri. Kural 1000 işlem sınırına takılırsa
 * doğru yetki de reddedilir; bu yüzden aranan görev hep en sona konur.
 */
import { testRules, TEST_ROOT_EMAIL } from './lib-test-rules';
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment } from '@firebase/rules-unit-testing';
import {
  collection, doc, getDoc, getDocs, query, serverTimestamp, setDoc, setLogLevel, Timestamp, where,
  type Firestore, type QueryConstraint,
} from 'firebase/firestore';
import type { AdminPermissionKey, AuthorizedAdminDoc, InstitutionUnitDoc, UnitLeaveRequestDoc } from '../src/types';
import {
  addUnitAnnouncementToCloud, addUnitRosterNoteToCloud, advanceUnitLeaveRequestStageInCloud, manageUnitShiftGroupInCloud,
  setCachedLoadedUnitsForPermissions, setServiceRuntimeTestContext, updateUnitRosterStructureInCloud,
} from '../src/services/institutionUnitService';

setLogLevel('silent');
console.error = () => {};
console.warn = () => {};
const compare = process.env.RULES_FILE;
const digest = testRules().match(/== '([0-9a-f]{64})'/)![1];
const rules = compare ? readFileSync(compare, 'utf8').replace(/== '[0-9a-f]{64}'/, `== '${digest}'`) : testRules();
const env = await initializeTestEnvironment({
  projectId: compare ? 'demo-yetki-kapsami-eski' : 'demo-yetki-kapsami',
  firestore: { host: '127.0.0.1', port: 8080, rules },
});
await env.clearFirestore();

const now = Timestamp.now();
const FULL: AdminPermissionKey[] = [
  'admin.panel.access', 'admin.view', 'admin.create', 'admin.edit', 'shift.view', 'shift.edit', 'shift.create', 'leave.view', 'leave.approve',
  'leave.approve_gs', 'leave.approve_bureau', 'leave.approve_director', 'personnel.view', 'personnel.create', 'personnel.edit',
  'personnel.approve', 'institution.edit', 'group.view', 'group.edit', 'settings.edit',
];
const GS: AdminPermissionKey[] = ['shift.view', 'leave.view', 'leave.approve_gs', 'personnel.view', 'personnel.edit', 'group.edit'];
type Task = NonNullable<AuthorizedAdminDoc['assignments']>[number];
const task = (id: string, tier: Task['tier'], adminRole: Task['adminRole'], groupIdx: number, permissions: AdminPermissionKey[], unitCode = 'KTH112'): Task => ({
  id, tier, adminRole, city: 'Kütahya', unitId: '', unitCode, institutionType: 'CAGRI_ALICI', groupIdx, permissions, assignedByEmail: TEST_ROOT_EMAIL,
});
const record = (email: string, tasks: Task[], addedByEmail: string, at: unknown) => ({
  email, name: 'Deneme Yönetici', hierarchyTier: tasks[0].tier, adminRole: tasks[0].adminRole, city: tasks[0].city, unitCode: tasks[0].unitCode,
  institutionType: tasks[0].institutionType, assignedGroupIdx: tasks[0].groupIdx, permissions: tasks[0].permissions, assignments: tasks,
  addedByEmail, createdAt: at, updatedAt: at,
});
const elsewhere = (n: number) => Array.from({ length: n - 1 }, (_, i) => task(`baska${i}`, 'INSTITUTION_ADMIN', 'BUREAU_ADMIN', -1, FULL, `BSK${i}`));
const manager = (n: number) => [...elsewhere(n), task('son', 'INSTITUTION_ADMIN', 'BUREAU_ADMIN', -1, FULL)];
const supervisor = (n: number) => [...elsewhere(n), task('son', 'GROUP_ADMIN', 'GROUP_SUPERVISOR', 0, GS)];
const viewer = (n: number) => [...elsewhere(n).map((t) => ({ ...t, permissions: ['report.view'] as AdminPermissionKey[] })), task('son', 'INSTITUTION_ADMIN', 'UNIT_SUPERVISOR', -1, ['personnel.view'])];
const unit: InstitutionUnitDoc = {
  id: 'U1', name: 'Kütahya 112', city: 'Kütahya', unitCode: 'KTH112', institutionType: 'CAGRI_ALICI', ownerUid: 'kok', ownerName: 'Ana', adminUids: ['kok'],
  numGroups: 4, is24HourSystem: false, dayStart: '09:00', dayEnd: '19:00', nightStart: '19:00', nightEnd: '09:00', shift24Start: '08:00', restHours: 48,
  dayRestHours: 48, nightRestHours: 48, shiftTransition: 'ALTERNATE', groupCycleMode: '112_CLASSIC', groupNames: ['1. Grup', '2. Grup', '3. Grup', '4. Grup'],
  groupMembers: ['Ali Veli, Can Er', 'Ayşe Can', 'Ece Su', 'Efe Ak'], refDate: '2026-01-01', refGroupIdx: 0, refType: 'GUNDUZ', announcement: '',
} as InstitutionUnitDoc;
const profile = (uid: string, key: string, name: string, groupIdx: number, linked = true) => ({
  ownerUid: uid, activeUnitId: linked ? 'U1' : '', activeUnitCity: 'Kütahya', unitCode: linked ? 'KTH112' : '', appRoleMode: 'personnel', workerName: name,
  personKey: key, personnelKey: key, myGroupIdx: groupIdx, groupIdx, verificationStatus: linked ? 'VERIFIED' : 'UNVERIFIED', kvkkAccepted: true, theme: 'dark',
  defaultStartTab: 'home', createdAt: now, updatedAt: now,
});
const leave = (id: string, status: string): UnitLeaveRequestDoc => ({
  id, unitId: 'U1', startDate: '2026-05-10', endDate: '2026-05-11', type: 'İzin / Rapor', personName: 'Ali Veli', groupIdx: 0, swapWithPerson: '',
  swapTargetDate: '', swapShiftType: 'GUNDUZ', desc: 'Deneme', status, requesterUid: 'ali', approvals: {},
}) as UnitLeaveRequestDoc;

const COUNTS = [1, 2, 3, 4, 5];
await env.withSecurityRulesDisabled(async (ctx) => {
  const db = ctx.firestore();
  const { id: _id, ...unitData } = unit;
  await setDoc(doc(db, 'units/U1'), { ...unitData, createdAt: now, updatedAt: now });
  for (const [uid, key, name, g] of [['ali', 'ali_veli', 'Ali Veli', 0], ['ayse', 'ayse_can', 'Ayşe Can', 1]] as const) {
    await setDoc(doc(db, 'userProfiles', uid), profile(uid, key, name, g));
    await setDoc(doc(db, 'units/U1/profileLocks', key), {
      unitId: 'U1', unitCode: 'KTH112', personKey: key, personnelKey: key, personName: name, groupIdx: g, ownerUid: uid,
      ownerDisplayLabel: 'Doğrulanmış Google Hesabı', verificationStatus: 'VERIFIED', createdAt: now, updatedAt: now,
    });
  }
  await setDoc(doc(db, 'userProfiles/bagsiz'), profile('bagsiz', '', '', 0, false));
  for (const n of COUNTS) {
    for (const [prefix, tasks] of [['m', manager(n)], ['g', supervisor(n)], ['v', viewer(n)]] as const) {
      await setDoc(doc(db, `authorizedAdmins/${prefix}${n}@x.tr`), record(`${prefix}${n}@x.tr`, tasks, TEST_ROOT_EMAIL, now));
    }
    for (const [prefix, status] of [['gs', 'PENDING_GS'], ['buro', 'PENDING_BUREAU'], ['mudur', 'PENDING_DIRECTOR']]) {
      const { id, ...data } = leave(`${prefix}${n}`, status);
      await setDoc(doc(db, 'units/U1/leaveRequests', id), { ...data, createdAt: now, updatedAt: now });
    }
  }
});
setCachedLoadedUnitsForPermissions([unit]);

let failed = 0;
let total = 0;
async function check(name: string, allowed: boolean, run: () => Promise<unknown>) {
  total += 1;
  let reason = '';
  await run().catch((err: Error) => { reason = err.message || 'red'; });
  const ok = (reason === '') === allowed;
  if (!ok) failed += 1;
  if (!ok || process.env.VERBOSE) {
    console.log(`${ok ? '✅' : '❌'} ${name}${ok ? '' : allowed ? ` reddedildi: ${/maximum of 1000/.test(reason) ? '1000 işlem sınırı' : reason.replace(/\s+/g, ' ').slice(0, 220)}` : ' kabul edildi'}`);
  }
}
const as = (uid: string, email: string): Firestore => {
  const db = env.authenticatedContext(uid, { email, email_verified: true }).firestore() as unknown as Firestore;
  setServiceRuntimeTestContext({ db, user: { uid, email, emailVerified: true, displayName: 'Deneme Yönetici' } });
  return db;
};
const locks = (db: Firestore, ...where_: QueryConstraint[]) => getDocs(query(collection(db, 'units/U1/profileLocks'), where('unitId', '==', 'U1'), ...where_));

const ali = as('ali', 'ali@x.tr');
await check('Personel kurumun hesap listesini alamaz', false, () => locks(ali));
await check('Personel kendi grubunun hesap listesini alamaz', false, () => locks(ali, where('groupIdx', '==', 0)));
await check('Personel kendi bağını bulur', true, () => locks(ali, where('ownerUid', '==', 'ali')));
await check('Personel nöbet değişikliği için tek arkadaşının bağını okur', true, () => getDoc(doc(ali, 'units/U1/profileLocks/ayse_can')));
await check('Bağlanmamış hesap kendi bağını arayabilir', true, () => locks(as('bagsiz', 'bagsiz@x.tr'), where('ownerUid', '==', 'bagsiz')));
await check('Bağlanmamış hesap listeyi alamaz', false, () => locks(as('bagsiz', 'bagsiz@x.tr')));
await check('Ana yönetici listeyi alır', true, () => locks(as('kok', TEST_ROOT_EMAIL)));

for (const n of COUNTS) {
  const root = as('kok', TEST_ROOT_EMAIL);
  const email = `yeni${n}@x.tr`;
  await check(`${n} görev: ana yönetici ekler`, true, () => setDoc(doc(root, 'authorizedAdmins', email), record(email, manager(n), TEST_ROOT_EMAIL, serverTimestamp())));
  const groups = Array.from({ length: n }, (_, i) => task(`g${i}`, 'GROUP_ADMIN', 'GROUP_SUPERVISOR', i, FULL));
  await check(`${n} görev: ana yönetici ${n} gruba sorumlu yapar`, true, () => setDoc(doc(root, `authorizedAdmins/grup${n}@x.tr`), record(`grup${n}@x.tr`, groups, TEST_ROOT_EMAIL, serverTimestamp())));
  await check(`${n} görev: ana yönetici değiştirir`, true, () => setDoc(doc(root, `authorizedAdmins/m${n}@x.tr`), { ...record(`m${n}@x.tr`, manager(n), TEST_ROOT_EMAIL, serverTimestamp()), createdAt: now }));

  const m = as(`m${n}`, `m${n}@x.tr`);
  const sub = `alt${n}@x.tr`;
  await check(`${n} görev: yönetici hesap listesini alır`, true, () => locks(m));
  await check(`${n} görev: yönetici bağlanmamış hesabı okur`, true, () => getDoc(doc(m, 'userProfiles/bagsiz')));
  await check(`${n} görev: yönetici grup sorumlusu ekler`, true, () => setDoc(doc(m, 'authorizedAdmins', sub), record(sub, [task('gs', 'GROUP_ADMIN', 'GROUP_SUPERVISOR', 2, ['shift.view', 'leave.approve_gs'])], `m${n}@x.tr`, serverTimestamp())));
  await check(`${n} görev: yönetici kendinde olmayan yetkiyi veremez`, false, () => setDoc(doc(m, `authorizedAdmins/fazla${n}@x.tr`), record(`fazla${n}@x.tr`, [task('gs', 'GROUP_ADMIN', 'GROUP_SUPERVISOR', 2, ['admin.delete'])], `m${n}@x.tr`, serverTimestamp())));
  await check(`${n} görev: yönetici kapsamı dışındaki kuruma atama yapamaz`, false, () => setDoc(doc(m, `authorizedAdmins/dis${n}@x.tr`), record(`dis${n}@x.tr`, [task('gs', 'GROUP_ADMIN', 'GROUP_SUPERVISOR', 2, ['shift.view'], 'UZAK')], `m${n}@x.tr`, serverTimestamp())));
  await check(`${n} görev: yönetici personel listesini kaydeder`, true, () => updateUnitRosterStructureInCloud({ unit, groupNames: unit.groupNames, groupMembers: ['Ali Veli, Can Er', 'Ayşe Can', 'Ece Su', `Efe Ak, Yeni ${'I'.repeat(n)}`] }));
  await check(`${n} görev: yönetici nöbet kaydı ekler`, true, () => addUnitRosterNoteToCloud({ unitId: 'U1', date: '2026-05-01', type: 'Not', personName: 'Ali Veli', groupIdx: 0, desc: 'Deneme', unit }));
  await check(`${n} görev: yönetici duyuru yayınlar`, true, () => addUnitAnnouncementToCloud({ unitId: 'U1', title: '', content: 'Deneme' }));
  await check(`${n} görev: büro onayı`, true, () => advanceUnitLeaveRequestStageInCloud({ reqDoc: leave(`buro${n}`, 'PENDING_BUREAU'), unit, signerName: 'Deneme Yönetici', isAdminPortal: true }));
  await check(`${n} görev: son onay`, true, () => advanceUnitLeaveRequestStageInCloud({ reqDoc: leave(`mudur${n}`, 'PENDING_DIRECTOR'), unit, signerName: 'Deneme Yönetici', isAdminPortal: true }));

  const g = as(`g${n}`, `g${n}@x.tr`);
  await check(`${n} görev: grup sorumlusu kendi grubunu listeler`, true, () => locks(g, where('groupIdx', '==', 0)));
  await check(`${n} görev: grup sorumlusu başka grubu listeleyemez`, false, () => locks(g, where('groupIdx', '==', 1)));
  await check(`${n} görev: grup sorumlusu izin onaylar`, true, () => advanceUnitLeaveRequestStageInCloud({ reqDoc: leave(`gs${n}`, 'PENDING_GS'), unit, signerName: 'Deneme Yönetici', isAdminPortal: false }));
  await check(`${n} görev: grup sorumlusu kendi grubunun listesini değiştirir`, true, () => manageUnitShiftGroupInCloud({ unit, operation: 'edit', targetGroupIdx: 0, groupMembers: `Ali Veli, Can Er, Ek ${'I'.repeat(n)}` }));
  const other = ['Ali Veli, Can Er', `Ayşe Can, Sızan ${n}`, 'Ece Su', 'Efe Ak'];
  await check(`${n} görev: grup sorumlusu başka grubun listesini doğrudan da yazamaz`, false, () => setDoc(doc(g, 'units/U1'), { groupMembers: other, updatedAt: serverTimestamp() }, { merge: true }));

  const v = as(`v${n}`, `v${n}@x.tr`);
  await check(`${n} görev: yalnız görüntüleyen hesap listesini alır`, true, () => locks(v));
  await check(`${n} görev: yalnız görüntüleyen bağlanmamış hesabı okuyamaz`, false, () => getDoc(doc(v, 'userProfiles/bagsiz')));
}

const six = Array.from({ length: 6 }, (_, i) => task(`g${i}`, 'GROUP_ADMIN', 'GROUP_SUPERVISOR', i, ['shift.view']));
await check('6 görevli kayıt yazılamaz', false, () => setDoc(doc(as('kok', TEST_ROOT_EMAIL), 'authorizedAdmins/alti@x.tr'), record('alti@x.tr', six, TEST_ROOT_EMAIL, serverTimestamp())));
const broken = [...manager(4), task('bozuk', 'INSTITUTION_ADMIN', 'BUREAU_ADMIN', -1, ['uydurma.yetki' as AdminPermissionKey])];
await check('Beşinci görevde uydurma yetki yazılamaz', false, () => setDoc(doc(as('kok', TEST_ROOT_EMAIL), 'authorizedAdmins/bozuk@x.tr'), record('bozuk@x.tr', broken, TEST_ROOT_EMAIL, serverTimestamp())));
for (const [name, patch] of [['başlıksız', { title: '' }], ['metinsiz', { content: '' }]] as const) {
  await check(`Yönetici ${name} duyuru yazamaz`, false, () => setDoc(doc(as('m1', 'm1@x.tr'), `units/U1/announcements/${name === 'metinsiz' ? 'b' : 'a'}`), {
    unitId: 'U1', title: 'Başlık', content: 'Metin', authorName: 'x', authorUid: 'm1', attachmentName: '', attachmentType: '', attachmentDataUrl: '',
    createdAt: serverTimestamp(), updatedAt: serverTimestamp(), ...patch,
  }));
}

setServiceRuntimeTestContext(null);
await env.cleanup();
console.log(`Yetki kapsamı: ${total - failed}/${total} geçti`);
process.exit(failed ? 1 : 0);
