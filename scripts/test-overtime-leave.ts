import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  computeOvertimeLeaveBalance,
  countUsedOvertimeLeaveDays,
  isOvertimeLeaveDesc,
  overtimeToLeave,
} from '../src/utils/overtime';

test('Her 8 saat fazla çalışma 1 gün izindir, artan saat ayrıca yazılır', () => {
  assert.deepEqual(overtimeToLeave(26), { days: 3, remainderHours: 2 });
  assert.deepEqual(overtimeToLeave(7), { days: 0, remainderHours: 7 });
  assert.deepEqual(overtimeToLeave(-4), { days: 0, remainderHours: 0 });
});

test('Yıllık denge kayıtlı ayları toplar, kullanılan izni düşer', () => {
  const b = computeOvertimeLeaveBalance({ '3': 20, '1': 12, '13': 99 }, 2);
  assert.deepEqual(b, { hours: 32, earnedDays: 4, remainderHours: 0, usedDays: 2, leftDays: 2, months: [1, 3] });
});

test('Kullanılan fazla çalışma izni yalnız o yılın kayıtlarından sayılır', () => {
  const notes = [
    { type: 'İzin / Rapor', date: '2026-03-02', desc: 'Fazla Çalışma İzni' },
    { type: 'İzin / Rapor', date: '2026-03-02', desc: 'Fazla Çalışma İzni · düğün' },
    { type: 'İzin / Rapor', date: '2026-03-03', desc: 'Yıllık İzin' },
    { type: 'İzin / Rapor', date: '2025-12-30', desc: 'fazla mesai izni' },
    { type: 'Not', date: '2026-03-04', desc: 'Fazla çalışma' },
  ];
  assert.equal(countUsedOvertimeLeaveDays(notes, 2026), 1);
  assert.equal(countUsedOvertimeLeaveDays(notes, 2025), 1);
  assert.equal(isOvertimeLeaveDesc('Yıllık İzin'), false);
});
