import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { AppSettings, RefRecord } from '../src/types';
import { buildWatchCardPlan } from '../src/utils/watchCard';

// 112 klasik düzen; kişi 1. grupta: 1 Oca sabah, 3 Oca gece, 6 Oca sabah.
const settings = {
  shiftPreset: '112_5G', dayStart: '09:00', dayEnd: '19:00', nightStart: '19:00', nightEnd: '09:00', shift24Start: '08:00',
  is24HourSystem: false, restHours: 48, dayRestHours: 48, nightRestHours: 48, numGroups: 5,
  shiftTransition: 'ALTERNATE', groupCycleMode: '112_CLASSIC',
  groupNames: ['1. Grup', '2. Grup', '3. Grup', '4. Grup', '5. Grup'], groupMembers: ['', '', '', '', ''],
  appRoleMode: 'worker', activeWorkerName: '',
} as unknown as AppSettings;
const refs: RefRecord[] = [{ validFrom: '2026-12-01', myGroupIdx: 0, refDate: '2027-01-01', refType: 'GUNDUZ' }];
const now = new Date(2027, 0, 2, 10);

test('Kapalıyken kart kurulmaz', () => {
  assert.equal(buildWatchCardPlan(settings, refs, [], false, now, 7).length, 0);
});

test('Kart nöbet başında, bitiş ve sıradaki nöbetle', () => {
  const plan = buildWatchCardPlan(settings, refs, [], true, now, 5);
  assert.equal(plan.length, 2);
  assert.equal(plan[0].at.getTime(), new Date(2027, 0, 3, 19).getTime());
  assert.equal(plan[0].title, 'Nöbet başladı · bitiş 09:00');
  assert.equal(plan[0].body, 'Gece nöbeti 19:00-09:00. Sıradaki: Çar 6 sabah 09:00.');
  assert.equal(plan[0].id, 70500);
});

test('İzinli günde kart kurulmaz', () => {
  const leave = [{ id: 1, date: '2027-01-03', type: 'İzin / Rapor', desc: 'Yıllık İzin', isNewRef: false }];
  const plan = buildWatchCardPlan(settings, refs, leave, true, now, 3);
  assert.equal(plan.length, 0);
});
