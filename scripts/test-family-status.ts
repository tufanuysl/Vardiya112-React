import assert from 'node:assert/strict';
import { test } from 'node:test';
import { computeFamilyStatus, describeFamilyStatus, parseFeedEvents, renderFamilyStatusHtml } from '../src/utils/familyStatus';

// Saatler UTC; Türkiye UTC+3. Gece nöbeti 3 Oca 19:00 - 4 Oca 09:00 (TR).
const ics = [
  'BEGIN:VCALENDAR',
  'BEGIN:VEVENT', 'DTSTART:20270103T160000Z', 'DTEND:20270104T060000Z', 'SUMMARY:Gece Nöbeti · 1. Grup', 'END:VEVENT',
  'BEGIN:VEVENT', 'DTSTART;VALUE=DATE:20270105', 'DTEND;VALUE=DATE:20270106', 'SUMMARY:Yıllık İzin', 'END:VEVENT',
  'BEGIN:VEVENT', 'DTSTART:20270106T060000Z', 'DTEND:20270106T160000Z', 'SUMMARY:Sabah Nöbeti · 1. Grup', 'END:VEVENT',
  'END:VCALENDAR',
].join('\r\n');

test('Takvim linkindeki nöbetler okunur', () => {
  const ev = parseFeedEvents(ics);
  assert.equal(ev.length, 3);
  assert.equal(ev[1].allDay, true);
});

test('Nöbetteyken bitiş saati ve sıradaki nöbet yazılır', () => {
  const now = new Date(Date.UTC(2027, 0, 3, 20)); // 3 Oca 23:00 TR
  const s = computeFamilyStatus(parseFeedEvents(ics), now);
  assert.equal(s.state, 'on-duty');
  const d = describeFamilyStatus(s, now);
  assert.equal(d.headline, 'Şu an nöbette');
  assert.match(d.detail, /yarın 09:00'da bitiyor/);
  assert.match(d.detail, /Sıradaki nöbet 6 Ocak Çarşamba 09:00-19:00 \(sabah nöbeti\)/);
});

test('İzin gününde izinli yazar, izin türünü ve grup adını yazmaz', () => {
  const now = new Date(Date.UTC(2027, 0, 5, 9)); // 5 Oca 12:00 TR
  const s = computeFamilyStatus(parseFeedEvents(ics), now);
  assert.equal(s.state, 'on-leave');
  const html = renderFamilyStatusHtml(s, now);
  assert.match(html, /Bugün izinli/);
  assert.doesNotMatch(html, /Yıllık|Grup/);
});

test('Nöbet dışında sıradaki nöbet gösterilir', () => {
  const now = new Date(Date.UTC(2027, 0, 4, 9)); // 4 Oca 12:00 TR
  const d = describeFamilyStatus(computeFamilyStatus(parseFeedEvents(ics), now), now);
  assert.equal(d.headline, 'Şu an nöbette değil');
});
