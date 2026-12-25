import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { AppSettings, RefRecord } from '../src/types';
import { computeGroupFairness, computePersonFairness, isAboveAverage } from '../src/utils/fairness';

const settings = {
  shiftPreset: '112_5G', dayStart: '09:00', dayEnd: '19:00', nightStart: '19:00', nightEnd: '09:00', shift24Start: '08:00',
  is24HourSystem: false, restHours: 48, dayRestHours: 48, nightRestHours: 48, numGroups: 5,
  shiftTransition: 'ALTERNATE', groupCycleMode: '112_CLASSIC',
  groupNames: ['1. Grup', '2. Grup', '3. Grup', '4. Grup', '5. Grup'], groupMembers: ['', '', '', '', ''],
  appRoleMode: 'admin',
} as unknown as AppSettings;
const refs: RefRecord[] = [{ validFrom: '2026-12-01', myGroupIdx: 0, refDate: '2027-01-01', refType: 'GUNDUZ' }];

test('Grup sayıları döngüden gelir ve toplam nöbet her gün iki vardiyadır', () => {
  const rows = computeGroupFairness(2027, settings, refs, '2027-01-31');
  assert.equal(rows.reduce((a, r) => a + r.total, 0), 62);
  assert.equal(rows.reduce((a, r) => a + r.night, 0), 31);
  // 1 Ocak resmî tatil: o gün gündüz ve gece tutan iki grup birer tatil nöbeti alır.
  assert.equal(rows.reduce((a, r) => a + r.holiday, 0), 2);
});

test('Kişi sayıları takas, icap ve ek nöbet kayıtlarından gelir', () => {
  const rows = computePersonFairness(2027, [
    { date: '2027-02-01', type: 'Nöbet Değişimi', personName: 'Ali Can', groupIdx: 0, swapWithPerson: 'Veli Tan' },
    { date: '2027-02-03', type: 'İcap Nöbeti', personName: 'ali can', groupIdx: 0 },
    { date: '2026-12-03', type: 'İcap Nöbeti', personName: 'Ali Can', groupIdx: 0 },
    { date: '2027-03-03', type: 'Ek Nöbet', personName: 'Veli Tan', groupIdx: 1 },
  ]);
  assert.deepEqual(
    rows.map((r) => [r.name, r.swapsGiven, r.swapsTaken, r.icap, r.extra]),
    [['Ali Can', 1, 0, 1, 0], ['Veli Tan', 0, 1, 0, 1]]
  );
});

test('Yüksek değer yalnız belirgin sapmada işaretlenir', () => {
  assert.equal(isAboveAverage(6, [6, 3, 3, 3]), true);
  assert.equal(isAboveAverage(4, [4, 3, 3, 3]), false);
  assert.equal(isAboveAverage(9, [9]), false);
});
