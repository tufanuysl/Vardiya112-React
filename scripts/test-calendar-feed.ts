/** Kendini güncelleyen takvim linki: aynı anda gelen istekler eski linki canlandırmaz, sahipsiz link bırakmaz. */
process.env.STAGE3_TEST_IMPORT = '1';
process.env.FIRESTORE_EMULATOR_HOST ||= '127.0.0.1:8080';
import assert from 'node:assert/strict';
import { after, before, beforeEach, test } from 'node:test';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { deleteApp, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';

const projectId = 'demo-takvim-linki';
const adminApp = initializeApp({ projectId }, 'takvim-linki');
const db = getFirestore(adminApp);
let http: Server;
let base = '';
let reset: () => void;

before(async () => {
  const { app, setServerAdminTestOverrides } = await import('../server');
  setServerAdminTestOverrides({
    firestoreProjectId: projectId,
    adminDb: db,
    verifyIdToken: async (token: string) => ({ uid: token.split('.')[0], email: 'deneme@example.org', email_verified: true }),
  } as never);
  reset = () => setServerAdminTestOverrides(null);
  http = app.listen(0, '127.0.0.1');
  await new Promise((ok) => http.once('listening', ok));
  base = `http://127.0.0.1:${(http.address() as AddressInfo).port}/api/calendar/feed`;
});
after(async () => {
  reset();
  http.close();
  http.closeAllConnections();
  await deleteApp(adminApp);
});

const ics = (n: string) => `BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:${n}\r\nEND:VCALENDAR\r\n`;
let uid = '';
let turn = 0;
beforeEach(() => { uid = `kisi${process.pid}x${++turn}`; });
const post = async (path: string, body: object) => {
  const res = await fetch(base + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'Vardiya112Client', Authorization: `Bearer ${uid}.${'x'.repeat(40)}` },
    body: JSON.stringify(body),
  });
  return { status: res.status, body: (await res.json()) as { token?: string; code?: string } };
};
const upload = (n: string, extra: object = {}) => post('', { icsContent: ics(n), ...extra });
const open = async (token: string) => (await fetch(`${base}/${token}.ics`)).status;
const liveTokens = async () => (await db.collection('calendarFeeds').where('ownerUid', '==', uid).get()).docs.map((d) => d.id);

test('Link açılır, aynı link güncellenir, yenilenince eskisi kapanır', async () => {
  const first = await upload('bir');
  assert.equal(first.status, 200);
  assert.equal((await upload('iki', { expectedToken: first.body.token })).body.token, first.body.token);
  const next = await upload('üç', { rotate: true });
  assert.notEqual(next.body.token, first.body.token);
  assert.equal(await open(first.body.token!), 404);
  assert.equal(await open(next.body.token!), 200);
});

test('Eski linki bilen cihaz yenilenmiş ya da kapatılmış linki canlandıramaz', async () => {
  const old = (await upload('bir')).body.token!;
  const fresh = (await upload('iki', { rotate: true })).body.token!;
  const late = await upload('üç', { expectedToken: old });
  assert.deepEqual([late.status, late.body.code], [409, 'FEED_CHANGED']);
  assert.deepEqual(await liveTokens(), [fresh]);
  assert.equal((await post('/disable', {})).status, 200);
  assert.equal((await upload('dört', { expectedToken: fresh })).status, 409);
  assert.deepEqual(await liveTokens(), []);
});

test('Aynı anda yenileme ve otomatik güncelleme geride tek link bırakır', async () => {
  for (let i = 0; i < 5; i += 1) {
    const known = (await upload('taban')).body.token!;
    await Promise.all([upload('yeni', { rotate: true }), upload('arka plan', { expectedToken: known }), upload('eski uygulama')]);
    const live = await liveTokens();
    assert.equal(live.length, 1);
    assert.notEqual(live[0], known);
    assert.equal((await db.doc(`calendarFeedOwners/${uid}`).get()).get('token'), live[0]);
  }
});
