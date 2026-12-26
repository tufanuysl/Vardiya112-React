import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { AppSettings, RefRecord } from '../src/types';
import { querySingleDayForGroup } from '../src/shiftEngine';
import { findCommonFreeDays } from '../src/utils/commonFreeDays';

// test-rest-check ile aynı 112 klasik düzeni (5 grup); kişi 1. grupta.
const settings = {
  shiftPreset: '112_5G', dayStart: '09:00', dayEnd: '19:00', nightStart: '19:00', nightEnd: '09:00', shift24Start: '08:00',
  is24HourSystem: false, restHours: 48, dayRestHours: 48, nightRestHours: 48, numGroups: 5,
  shiftTransition: 'ALTERNATE', groupCycleMode: '112_CLASSIC',
  groupNames: ['1. Grup', '2. Grup', '3. Grup', '4. Grup', '5. Grup'], groupMembers: ['', '', '', '', ''],
  appRoleMode: 'worker', activeWorkerName: '',
} as unknown as AppSettings;
const refs: RefRecord[] = [{ validFrom: '2026-12-01', myGroupIdx: 0, refDate: '2027-01-01', refType: 'GUNDUZ' }];
const works = (iso: string, g: number) => {
  const i = querySingleDayForGroup(iso, g, settings, refs, []);
  return Boolean(i.dayShift || i.nightShift);
};

test('Ortak boş günlerde ne kişi ne de seçilen gruplar nöbettedir', () => {
  const list = findCommonFreeDays(new Date(2027, 0, 1), 20, [2], settings, refs, []);
  assert.ok(list.length > 0);
  for (const d of list) {
    for (const g of [0, 2]) assert.equal(works(d.iso, g), false, `${d.iso} ${g}`);
  }
});

test('Gece nöbetinden çıkılan sabah ve hafta sonu işaretlenir', () => {
  const list = findCommonFreeDays(new Date(2027, 0, 1), 20, [1], settings, refs, []);
  // 1. grup 3 Oca gece nöbetinde: 4 Oca sabahı çıkış
  const jan4 = list.find((d) => d.iso === '2027-01-04');
  if (jan4) assert.equal(jan4.afterNight, true);
  for (const d of list) {
    const day = new Date(d.iso + 'T12:00:00').getDay();
    assert.equal(d.weekend, day === 0 || day === 6);
  }
});

test('Kişinin kendi izin günü boş sayılır, seçilmiş grup yoksa kendi boş günleri listelenir', () => {
  const plain = findCommonFreeDays(new Date(2027, 0, 1), 10, [], settings, refs, []);
  assert.ok(!plain.some((d) => d.iso === '2027-01-06'));
  const withLeave = findCommonFreeDays(new Date(2027, 0, 1), 10, [], settings, refs, [
    { id: 'n1', date: '2027-01-06', type: 'İzin / Rapor', desc: 'Yıllık İzin' } as never,
  ]);
  assert.ok(withLeave.some((d) => d.iso === '2027-01-06'));
});
