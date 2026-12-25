import { after, before, test } from 'node:test';
import { readFileSync } from 'node:fs';
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { collection, deleteDoc, doc, getDoc, getDocs, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';

// Firestore emülatörüyle çalışır. Aile sayfası: kişi kendi kaydını gizli kimlikle yazar, herkes tek kaydı okur,
// kimse listeleyemez, başkasının kaydını değiştiremez.
let env: RulesTestEnvironment;
const T = 'a'.repeat(64);
const P = `familyPages/${T}`;
const user = (uid: string) => env.authenticatedContext(uid, { email: uid + '@example.org', email_verified: true }).firestore();
const page = (uid: string, content = 'BEGIN:VCALENDAR\r\nEND:VCALENDAR') => ({ ownerUid: uid, content, updatedAt: serverTimestamp() });

before(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-family-' + process.pid,
    firestore: { host: '127.0.0.1', port: 8080, rules: readFileSync('firestore.rules', 'utf8') },
  });
});
after(() => env.cleanup());

test('Kişi kendi adına yazar, geçersiz kimlik ve başkası adına yazım reddedilir', async () => {
  await assertFails(setDoc(doc(env.unauthenticatedContext().firestore(), P), page('ali')));
  await assertFails(setDoc(doc(user('ali'), P), page('veli')));
  await assertFails(setDoc(doc(user('ali'), 'familyPages/kisa'), page('ali')));
  await assertFails(setDoc(doc(user('ali'), P), { ...page('ali'), extra: 1 }));
  await assertFails(setDoc(doc(user('ali'), P), page('ali', 'x'.repeat(300001))));
  await assertSucceeds(setDoc(doc(user('ali'), P), page('ali')));
});

test('Giriş yapmamış biri tek kaydı okur ama listeleyemez', async () => {
  const anon = env.unauthenticatedContext().firestore();
  await assertSucceeds(getDoc(doc(anon, P)));
  await assertFails(getDocs(collection(anon, 'familyPages')));
  await assertFails(getDocs(collection(user('veli'), 'familyPages')));
});

test('Yalnız sahibi günceller ve siler', async () => {
  await assertFails(updateDoc(doc(user('veli'), P), { content: 'x', updatedAt: serverTimestamp() }));
  await assertFails(deleteDoc(doc(user('veli'), P)));
  await assertSucceeds(updateDoc(doc(user('ali'), P), { content: 'BEGIN:VCALENDAR', updatedAt: serverTimestamp() }));
  await assertSucceeds(deleteDoc(doc(user('ali'), P)));
});
