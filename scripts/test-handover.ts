import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { AppSettings, RefRecord } from '../src/types';
import { findWritableHandoverShift, handoverNoteId, handoverShiftEnd, isHandoverRecent } from '../src/utils/handover';

// 112 klasik düzen, 5 grup. 1. grup: 1 Oca gündüz (09-19), 3 Oca gece (19-09).
const settings = {
  shiftPreset: '112_5G', dayStart: '09:00', dayEnd: '19:00', nightStart: '19:00', nightEnd: '09:00', shift24Start: '08:00',
  is24HourSystem: false, restHours: 48, dayRestHours: 48, nightRestHours: 48, numGroups: 5,
  shiftTransition: 'ALTERNATE', groupCycleMode: '112_CLASSIC',
  groupNames: ['1. Grup', '2. Grup', '3. Grup', '4. Grup', '5. Grup'], groupMembers: ['', '', '', '', ''],
  appRoleMode: 'worker',
} as unknown as AppSettings;
const refs: RefRecord[] = [{ validFrom: '2026-12-01', myGroupIdx: 0, refDate: '2027-01-01', refType: 'GUNDUZ' }];
const at = (d: number, h: number, m = 0) => new Date(2027, 0, d, h, m);

test('Not kimliği tarih, vardiya ve gruptan oluşur', () => {
  assert.equal(handoverNoteId('2027-01-03', 'AKSAM', 0), '2027-01-03_AKSAM_g0');
});

test('Nöbetin son iki saatinde ve bitişten sonra üç saat not yazılabilir', () => {
  assert.equal(findWritableHandoverShift(at(1, 12), 0, settings, refs), null);
  assert.equal(findWritableHandoverShift(at(1, 17, 30), 0, settings, refs)?.shiftType, 'GUNDUZ');
  assert.equal(findWritableHandoverShift(at(1, 21, 30), 0, settings, refs)?.shiftDate, '2027-01-01');
  assert.equal(findWritableHandoverShift(at(1, 22, 30), 0, settings, refs), null);
  // Gece nöbeti ertesi sabah biter; not geceye (3 Oca) yazılır.
  const night = findWritableHandoverShift(at(4, 8), 0, settings, refs);
  assert.deepEqual([night?.shiftDate, night?.shiftType], ['2027-01-03', 'AKSAM']);
});

test('Gelen notlar nöbet bitişinden sonra 24 saat gösterilir', () => {
  const end = handoverShiftEnd({ shiftDate: '2027-01-03', shiftType: 'AKSAM', groupIdx: 0 }, settings, refs);
  assert.equal(end?.getTime(), at(4, 9).getTime());
  assert.equal(isHandoverRecent(end, at(4, 10)), true);
  assert.equal(isHandoverRecent(end, at(5, 10)), false);
  assert.equal(isHandoverRecent(null, at(4, 10)), false);
});
