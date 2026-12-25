import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isValidPulseAnswers, pulseAverages, pulseMonthKey } from '../src/utils/pulse';

test('Yanıt üç tam sayıdır, 1-5 arası', () => {
  assert.equal(isValidPulseAnswers([1, 5, 3]), true);
  assert.equal(isValidPulseAnswers([0, 5, 3]), false);
  assert.equal(isValidPulseAnswers([1, 5]), false);
  assert.equal(isValidPulseAnswers([1, 2.5, 3]), false);
  assert.equal(isValidPulseAnswers('1,2,3'), false);
});

test('5 yanıttan azsa ortalama verilmez', () => {
  assert.equal(pulseAverages({ month: '2027-01', count: 4, sums: [12, 12, 12] }), null);
  assert.deepEqual(pulseAverages({ month: '2027-01', count: 6, sums: [20, 15, 27] }), [3.3, 2.5, 4.5]);
});

test('Ay anahtarı', () => {
  assert.equal(pulseMonthKey(new Date(2027, 0, 31)), '2027-01');
});
