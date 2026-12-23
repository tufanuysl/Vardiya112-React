import assert from 'node:assert/strict';
import { test } from 'node:test';
import { describeDelegation } from '../src/utils/delegationHistory';

const at = new Date(2026, 11, 23, 21, 5);
const unit = (id: string) => (id === 'KUTAHYA' ? 'Kütahya 112' : id);
const base = { actor: 'Admin@x.com', unitId: 'KUTAHYA', record: 'kayit-123', assignmentId: 'gorev-9', target: 'gs@x.com' };
const show = (data: object) => {
  const e = describeDelegation('1', at, { ...base, ...data }, unit, 'admin@x.com');
  return { ...e, map: Object.fromEntries(e.rows), all: [e.title, e.when, ...e.rows.flat()].join(' | ') };
};

test('Onay ve ret düz Türkçe yazılır, teknik kodlar görünmez', () => {
  const ok = show({ action: 'approve', label: 'Grup sorumlusu onayı', name: 'Ali', subject: 'Veli', before: 'PENDING_GS', after: 'PENDING_BUREAU', reason: 'GS izinli' });
  assert.equal(ok.title, 'Grup sorumlusu adına onaylandı');
  assert.equal(ok.map['Yeni durum'], 'İdari büro onayı bekleniyor');
  assert.equal(ok.map['Talep sahibi'], 'Veli');
  assert.equal(ok.map['İşlemi yapan'], 'Siz');
  assert.equal(ok.map['Kurum'], 'Kütahya 112');
  assert.match(ok.when, /23 Aralık 2026/);
  assert.doesNotMatch(ok.all, /PENDING|kayit-123|gorev-9|KUTAHYA|@/);
  assert.equal(show({ action: 'reject', label: 'Müdür reddi', after: 'REJECTED' }).title, 'Müdür adına reddedildi');
  assert.equal(show({ action: 'approve', label: 'Doğrudan Müdür Onayı onayı' }).title, 'Müdür adına doğrudan onaylandı');
});

test('Vardiya kayıtları tarih ve vardiya adıyla okunur', () => {
  const s = show({ action: 'shift', label: 'Vardiya düzenlendi', subject: 'Veli', before: 'Ek Nöbet AKSAM', after: '2026-12-23 Ek Nöbet GUNDUZ' });
  assert.equal(s.map['Önceki durum'], 'Ek nöbet · Akşam');
  assert.equal(s.map['Yeni durum'], '23.12.2026 · Ek nöbet · Gündüz');
  assert.equal(show({ action: 'shift', label: 'Vardiya düzenlendi', after: '2026-12-23 24 Saat Nöbet 24' }).map['Vardiya'], '23.12.2026 · 24 saat nöbet');
  assert.equal(show({ action: 'shift', label: 'Vardiya düzenlendi', after: '2026-12-23 Nöbet Boşa Çıkarma CLEAR' }).map['Vardiya'], '23.12.2026 · Nöbet boşa çıkarıldı');
});

test('Personele giden bildirim yalnızca etiketten anlaşılır', () => {
  assert.equal(show({ label: 'Müdür reddi' }).tone, 'reject');
  assert.equal(show({ label: 'İzin talebi oluşturuldu' }).tone, 'leave');
  assert.equal(show({ label: 'Vardiya düzenlendi' }).tone, 'shift');
});
