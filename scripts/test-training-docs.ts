import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildExpiryReminders, daysUntil, docStatus, sanitizeDoc, sortDocs, type TrainingDoc } from '../src/utils/trainingDocs';

const now = new Date(2027, 0, 10, 9);
const doc = (title: string, expiresOn = '', takenOn = ''): TrainingDoc => ({ id: title, title, expiresOn, takenOn, note: '' });

test('Durum: dolmuş, yaklaşan, geçerli, bitişsiz', () => {
  assert.equal(docStatus(doc('a', '2027-01-09'), now), 'expired');
  assert.equal(docStatus(doc('b', '2027-02-09'), now), 'soon');
  assert.equal(docStatus(doc('c', '2027-02-10'), now), 'ok');
  assert.equal(docStatus(doc('d'), now), 'no-expiry');
  assert.equal(daysUntil('2027-01-10', now), 0);
});

test('Sıralama: en yakın bitiş önce, bitişsizler sonda', () => {
  assert.deepEqual(sortDocs([doc('x'), doc('y', '2027-05-01'), doc('z', '2027-02-01')]).map((d) => d.title), ['z', 'y', 'x']);
});

test('Hatırlatmalar bitişten 30 ve 7 gün önce, geçmiş olanlar kurulmaz', () => {
  const r = buildExpiryReminders([doc('İlk yardım', '2027-03-01'), doc('Telsiz', '2027-01-15')], now);
  assert.deepEqual(
    r.map((x) => `${x.id} ${x.at.getDate()}.${x.at.getMonth() + 1} ${x.at.getHours()}`),
    ['70400 30.1 10', '70401 22.2 10']
  );
});

test('Kayıt temizlenir: adsız olan atılır, geçersiz tarih silinir', () => {
  assert.equal(sanitizeDoc({ title: '  ' }), null);
  assert.equal(sanitizeDoc({ title: 'A', expiresOn: '2027-13' })?.expiresOn, '');
});
