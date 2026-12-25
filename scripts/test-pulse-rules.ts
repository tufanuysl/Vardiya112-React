import { TEST_ROOT_EMAIL, testRules } from './lib-test-rules';
import { after, before, test } from 'node:test';
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';

// Firestore emülatörüyle çalışır (test-swap-board.ts gibi). Nabız toplamını yalnız sunucu yazar;
// yönetici 5 ve üstü yanıtlı ayı okur, personel hiç okuyamaz, oy özetleri kimseye açık değildir.
let env: RulesTestEnvironment;
const staff = () => env.authenticatedContext('ali', { email: 'ali@example.org', email_verified: true }).firestore();
const root = () => env.authenticatedContext('kok', { email: TEST_ROOT_EMAIL, email_verified: true }).firestore();
const total = (count: number, month: string) => ({ unitId: 'birim1', month, count, sums: { workload: count * 3 } });

before(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-pulse-' + process.pid,
    firestore: { host: '127.0.0.1', port: 8080, rules: testRules() },
  });
  await env.withSecurityRulesDisabled(async (ctx) => {
    const store = ctx.firestore();
    await store.doc('units/birim1').set({ id: 'birim1', unitCode: 'birim1', city: 'Kütahya', name: 'birim1', institutionType: 'CAGRI_ALICI', numGroups: 2 });
    await store.doc('userProfiles/ali').set({ ownerUid: 'ali', activeUnitId: 'birim1', personKey: 'ali_can', workerName: 'Ali Can', myGroupIdx: 0, verificationStatus: 'VERIFIED' });
    await store.doc('units/birim1/profileLocks/ali_can').set({ ownerUid: 'ali', unitId: 'birim1', personKey: 'ali_can', personName: 'Ali Can', groupIdx: 0, verificationStatus: 'VERIFIED' });
    await store.doc('units/birim1/pulseResults/2027-01').set(total(7, '2027-01'));
    await store.doc('units/birim1/pulseResults/2027-02').set(total(3, '2027-02'));
    await store.doc('pulseVoters/abc123').set({ month: '2027-01' });
  });
});
after(() => env.cleanup());

test('Personel toplamı okuyamaz ve yazamaz', async () => {
  await assertFails(staff().doc('units/birim1/pulseResults/2027-01').get());
  await assertFails(staff().doc('units/birim1/pulseResults/2027-03').set(total(9, '2027-03')));
  await assertFails(staff().doc('units/birim1/pulseResults/2027-01').update({ count: 8 }));
});

test('Yönetici yalnız 5 ve üstü yanıtlı ayı okur', async () => {
  await assertSucceeds(root().doc('units/birim1/pulseResults/2027-01').get());
  await assertFails(root().doc('units/birim1/pulseResults/2027-02').get());
});

test('Oy özetleri istemcilere kapalı', async () => {
  await assertFails(staff().doc('pulseVoters/abc123').get());
  await assertFails(staff().doc('pulseVoters/xyz').set({ month: '2027-01' }));
});
