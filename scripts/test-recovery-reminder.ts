import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { AppSettings, RefRecord } from '../src/types';
import { buildRecoveryReminderPlan } from '../src/utils/recoveryPlan';

// 112 klasik düzen, 5 grup. Kişi 1. grupta: 1 Oca gündüz, 3 Oca gece (19:00-09:00), 6 Oca gündüz, 8 Oca gece.
const settings = {
  shiftPreset: '112_5G', dayStart: '09:00', dayEnd: '19:00', nightStart: '19:00', nightEnd: '09:00', shift24Start: '08:00',
  is24HourSystem: false, restHours: 48, dayRestHours: 48, nightRestHours: 48, numGroups: 5,
  shiftTransition: 'ALTERNATE', groupCycleMode: '112_CLASSIC',
  groupNames: ['1. Grup', '2. Grup', '3. Grup', '4. Grup', '5. Grup'], groupMembers: ['', '', '', '', ''],
  appRoleMode: 'worker', activeWorkerName: '',
} as unknown as AppSettings;
const refs: RefRecord[] = [{ validFrom: '2026-12-01', myGroupIdx: 0, refDate: '2027-01-01', refType: 'GUNDUZ' }];
const now = new Date(2027, 0, 2, 10);

test('Kapalıyken hiçbir hatırlatma kurulmaz', () => {
  assert.equal(buildRecoveryReminderPlan(settings, refs, [], { afterShift: false, beforeNight: false, beforeNightTime: '14:00' }, now, 7).length, 0);
});

test('Gece nöbeti öncesi ve sonrası hatırlatmalar doğru saatlerde', () => {
  const plan = buildRecoveryReminderPlan(settings, refs, [], { afterShift: true, beforeNight: true, beforeNightTime: '14:00' }, now, 7);
  const times = plan.map((p) => `${p.kind} ${p.at.getDate()} ${p.at.getHours()}:${String(p.at.getMinutes()).padStart(2, '0')}`);
  assert.deepEqual(times, ['before-night 3 14:00', 'after-shift 4 9:10', 'before-night 8 14:00', 'after-shift 9 9:10']);
});

test('İzinli gece için hatırlatma kurulmaz', () => {
  const leave = [{ id: 1, date: '2027-01-03', type: 'İzin / Rapor', desc: 'Yıllık İzin', isNewRef: false }];
  const plan = buildRecoveryReminderPlan(settings, refs, leave, { afterShift: true, beforeNight: true, beforeNightTime: '14:00' }, now, 3);
  assert.equal(plan.length, 0);
});
