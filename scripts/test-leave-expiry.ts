import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildLeaveExpiryReminders, computeCarryoverExpiry } from '../src/utils/annualLeave';

test('Kullanılan günler önce geçen yıldan devredenden düşülür', () => {
  const r = computeCarryoverExpiry({ allowance: 20, carryover: 12 }, 5, 0, 2026, new Date(2026, 11, 26));
  assert.equal(r.carryLeft, 7);
  assert.equal(r.expiresOn, '2026-12-31');
  assert.equal(r.daysUntil, 6);
  assert.equal(r.urgent, true);
  // 20 günlük hakkın hiç kullanılmadı, tamamı 2027'ye devreder
  assert.equal(r.nextYearCarry, 20);
});

test('Devreden bitince fazlası bu yılın hakkından düşer', () => {
  const r = computeCarryoverExpiry({ allowance: 30, carryover: 4 }, 10, 0, 2026, new Date(2026, 5, 1));
  assert.equal(r.carryLeft, 0);
  assert.equal(r.nextYearCarry, 24);
  assert.equal(r.urgent, false);
});

test('Onay bekleyen izinler de hesaba katılır', () => {
  const r = computeCarryoverExpiry({ allowance: null, carryover: 10 }, 2, 5, 2026, new Date(2026, 10, 10));
  assert.equal(r.carryLeft, 8);
  assert.equal(r.carryLeftAfterPending, 3);
  assert.equal(r.nextYearCarry, null);
});

test('Hatırlatmalar yalnız ileri tarihler için ve devreden varsa kurulur', () => {
  assert.deepEqual(buildLeaveExpiryReminders(0, 2026, new Date(2026, 0, 1)), []);
  const all = buildLeaveExpiryReminders(6, 2026, new Date(2026, 0, 1));
  assert.equal(all.length, 3);
  assert.equal(all[0].at.getMonth(), 10);
  const late = buildLeaveExpiryReminders(6, 2026, new Date(2026, 11, 5));
  assert.deepEqual(late.map((r) => r.at.getDate()), [15]);
  assert.match(late[0].body, /6 gün/);
});
