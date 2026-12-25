import assert from 'node:assert/strict';
import { test } from 'node:test';
import { computeMonthOvertime, countWorkdaysAmong, countWorkdaysInMonth, estimateOvertimePay } from '../src/utils/overtime';

test('İş günü sayısı hafta sonlarını ve resmî tatilleri düşer', () => {
  // Ocak 2027: 21 hafta içi gün, 1 Ocak (Cuma) yılbaşı tatili -> 20
  assert.equal(countWorkdaysInMonth(2027, 1), 20);
  // Şubat 2027: 20 hafta içi gün, resmî tatil yok
  assert.equal(countWorkdaysInMonth(2027, 2), 20);
});

test('Hafta içi izin günleri normdan düşülür, hafta sonu izinleri düşülmez', () => {
  // 4 Ocak 2027 Pazartesi, 9 Ocak Cumartesi, 1 Ocak tatil
  assert.equal(countWorkdaysAmong(['2027-01-04', '2027-01-04', '2027-01-09', '2027-01-01']), 1);
  const r = computeMonthOvertime({ year: 2027, month: 2, workedHours: 170, leaveWorkdays: 2 });
  assert.equal(r.normHours, 144);
  assert.equal(r.overtimeHours, 26);
});

test('Norm aşılmazsa fazla saat sıfırdır', () => {
  const r = computeMonthOvertime({ year: 2027, month: 2, workedHours: 144 });
  assert.equal(r.normHours, 160);
  assert.equal(r.overtimeHours, 0);
});

test('Tahmini tutar saat ücreti ve aylık üst sınırla hesaplanır', () => {
  assert.deepEqual(estimateOvertimePay(26, 16.55, null), { paidHours: 26, cappedHours: 0, amount: 430.3 });
  assert.deepEqual(estimateOvertimePay(26, 16.55, 20), { paidHours: 20, cappedHours: 6, amount: 331 });
  assert.equal(estimateOvertimePay(26, null, null).amount, null);
});
