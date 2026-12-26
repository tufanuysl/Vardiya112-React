import assert from 'node:assert/strict';
import { test } from 'node:test';
import { availabilityByDay, cleanAvailabilityDays } from '../src/services/availabilityService';

test('Geçmiş, bozuk ve yinelenen günler atılır, sıralanır', () => {
  assert.deepEqual(
    cleanAvailabilityDays(['2027-01-09', '2026-12-20', 'yarın', 4, '2027-01-05', '2027-01-09'], '2026-12-26'),
    ['2027-01-05', '2027-01-09']
  );
  assert.deepEqual(cleanAvailabilityDays(null, '2026-12-26'), []);
});

test('Günlere göre müsait kişiler toplanır', () => {
  const byDay = availabilityByDay([
    { uid: 'a', name: 'Ali', groupIdx: 0, days: ['2027-01-05', '2027-01-09'] },
    { uid: 'b', name: 'Ayşe', groupIdx: 1, days: ['2027-01-05'] },
  ]);
  assert.deepEqual(byDay.get('2027-01-05')?.map((m) => m.name), ['Ali', 'Ayşe']);
  assert.deepEqual(byDay.get('2027-01-09')?.map((m) => m.name), ['Ali']);
});
