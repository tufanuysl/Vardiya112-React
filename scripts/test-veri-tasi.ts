import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { deleteApp, initializeApp } from 'firebase-admin/app';
import { GeoPoint, Timestamp, getFirestore } from 'firebase-admin/firestore';
// @ts-expect-error Düz JavaScript betiği.
import { exportAll, importAll } from './veri-tasi.mjs';

process.env.FIRESTORE_EMULATOR_HOST = '127.0.0.1:8080';
const apps = ['eski', 'yeni'].map((name) => initializeApp({ projectId: `demo-tasi-${name}-${process.pid}` }, name));
const [from, to] = apps.map((app) => getFirestore(app));
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'veri-tasi-'));
after(async () => {
  await Promise.all(apps.map((app) => deleteApp(app)));
  fs.rmSync(dir, { recursive: true });
});

test('Bütün kayıtlar ve alt koleksiyonlar türleriyle birlikte taşınır; dolu hedefe yazılmaz', async () => {
  const at = new Timestamp(1766555555, 123456000);
  const rich = {
    at, where: new GeoPoint(39.4, 29.9), ref: from.doc('units/a'), bytes: Buffer.from([0, 255]),
    list: [1, 2.5, null, { nested: true, at }], nan: NaN, text: 'Işıl “Çağrı”\n', empty: {},
  };
  const batch = from.batch();
  batch.set(from.doc('units/a'), rich);
  batch.set(from.doc('units/a/leaveRequests/r/parafs/office'), { at });
  // Üst kaydı olmayan alt kayıt.
  batch.set(from.doc('units/silinmis/rosterNotes/n'), { text: 'kalan' });
  for (let i = 0; i < 230; i += 1) batch.set(from.doc('userProfiles/u' + i), { i });
  await batch.commit();

  const file = path.join(dir, 'yedek.jsonl');
  const taken = await exportAll(from, file);
  assert.equal(fs.statSync(file).mode & 0o777, 0o600);
  assert.deepEqual(taken.counts, { units: 1, 'units/leaveRequests/parafs': 1, 'units/rosterNotes': 1, userProfiles: 230 });
  await assert.rejects(exportAll(from, file), /EEXIST/);

  const loaded = await importAll(to, file);
  assert.deepEqual(loaded, taken);
  const copy = (await to.doc('units/a').get()).data()!;
  assert.ok(copy.at.isEqual(at) && copy.list[3].at.isEqual(at) && copy.where.isEqual(rich.where) && Number.isNaN(copy.nan));
  assert.deepEqual([copy.ref.path, [...copy.bytes], copy.text, copy.empty], ['units/a', [0, 255], rich.text, {}]);
  await assert.rejects(importAll(to, file), /boş değil/);
});
