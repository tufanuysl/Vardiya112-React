/** Çizelge sayfasındaki birim adı satırı ve "şu an nöbette" hesabı. Ağa bağlanmaz. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { onDutyNow } from '../src/components/admin/onDuty';
import { unitLine, unitNote } from '../src/components/admin/unitLabel';
import { DEFAULT_SETTINGS } from '../src/storage';
import type { InstitutionUnitDoc, NoteItem } from '../src/types';

const unit = (name: string, institutionType: string, city = 'Kütahya') => ({ name, institutionType, city }) as InstitutionUnitDoc;

test('birimin türü ve ili, adında geçiyorsa yinelenmez', () => {
  assert.equal(unitLine(unit('Kütahya 112 Çağrı Alıcı Birimi', 'CAGRI_ALICI')), 'Kütahya 112 Çağrı Alıcı Birimi');
  assert.equal(unitLine(unit('KÜTAHYA 112 ÇAĞRI ALICI BİRİMİ', 'CAGRI_ALICI')), 'KÜTAHYA 112 ÇAĞRI ALICI BİRİMİ');
  assert.equal(unitNote(unit('Kütahya 112 Teknik', 'TEKNIK')), '');
  assert.equal(unitNote(unit('Koruma ekibi', 'GUVENLIK')), 'Güvenlik, Kütahya');
  // "Acil Çağrı Merkezi" adı türünü söylemez
  assert.equal(unitLine(unit('Kütahya Acil Çağrı Merkezi', 'CAGRI_ALICI')), 'Kütahya Acil Çağrı Merkezi, Çağrı Alıcı');
  assert.equal(unitNote(unit('Kütahya santral', 'DIGER')), '');
});

const note = (part: Partial<NoteItem>): NoteItem => ({ id: 1, date: '2026-12-24', type: 'Not', desc: '', isNewRef: false, ...part });

test('takas, ek nöbet ve biten kayıt', () => {
  const settings = { ...DEFAULT_SETTINGS, groupMembers: ['Ali Can, Ayşe Kaya', 'Mehmet Demir', 'Zeynep Şahin', 'Can Su', 'Ece Işık'] };
  const refs = [{ validFrom: '2026-12-24', myGroupIdx: 0, refDate: '2026-12-24', refType: 'GUNDUZ' as const }];
  const noon = new Date(2026, 11, 24, 12, 0);
  const at = (now: Date, notes: NoteItem[]) => onDutyNow(now, { settings, refs, notes });

  assert.deepEqual(at(noon, []).people.map((p) => p.name), ['Ali Can', 'Ayşe Kaya']);
  const swapped = at(noon, [note({ type: 'Nöbet Değişimi', swapMyPerson: 'Ali Can', swapWithPerson: 'Can Su', targetGroupIdx: 0 })]).people;
  assert.deepEqual(swapped.map((p) => [p.name, p.replacedName || '']), [['Can Su', 'Ali Can'], ['Ayşe Kaya', '']]);

  const extra = [note({ type: 'Ek Nöbet', swapMyPerson: 'Ece Işık', targetGroupIdx: 4, swapShiftType: 'GUNDUZ', desc: 'İzinli yerine' })];
  assert.equal(at(noon, extra).people.find((p) => p.name === 'Ece Işık')?.isExtraShift, true);
  assert.equal(at(new Date(2026, 11, 24, 22, 0), extra).people.some((p) => p.name === 'Ece Işık'), false);
});

test('güvenlikte nöbetçi ve icapçı ayrı döner', () => {
  const names = ['Hasan Kurt', 'Orhan Bal', 'Tarık Öz', 'Veli Çam'];
  const settings = { ...DEFAULT_SETTINGS, numGroups: 4, groupCycleMode: 'SECURITY_NWH' as const, groupNames: names, groupMembers: names };
  const refs = [{ validFrom: '2026-12-24', myGroupIdx: 0, refDate: '2026-12-24', refType: 'AKSAM' as const }];
  const now = onDutyNow(new Date(2026, 11, 24, 22, 45), { settings, refs, notes: [] });
  assert.deepEqual(now.people.map((p) => p.name), ['Hasan Kurt']);
  assert.equal(now.standby.length, 1);
  assert.ok(!now.standby.includes('Hasan Kurt'));
  assert.equal(now.dayStaff, false);
});
