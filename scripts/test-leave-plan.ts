import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildPlanRows, parsePeriod, periodDays, type LeavePlan } from '../src/utils/leavePlan';

const plan = (id: string, name: string, groupIdx: number, periods: string[]): LeavePlan => ({
  id, ownerUid: id, personName: name, groupIdx, year: 2027, periods, note: '',
});

test('Dönem okunur, ters ya da bozuk olan atılır', () => {
  assert.deepEqual(parsePeriod('2027-07-01..2027-07-10'), { start: '2027-07-01', end: '2027-07-10' });
  assert.equal(parsePeriod('2027-07-10..2027-07-01'), null);
  assert.equal(parsePeriod('2027-07'), null);
  assert.equal(periodDays({ start: '2027-07-01', end: '2027-07-10' }), 10);
});

test('Yalnız aynı gruptaki çakışmalar gösterilir', () => {
  const rows = buildPlanRows([
    plan('a', 'Ali Can', 0, ['2027-07-01..2027-07-10']),
    plan('b', 'Ayşe Ak', 0, ['2027-07-08..2027-07-20', '2027-09-01..2027-09-05']),
    plan('c', 'Veli Tan', 1, ['2027-07-05..2027-07-06']),
  ]);
  assert.deepEqual(
    rows.map((r) => [r.plan.personName, r.period.start, r.clashesWith.join(',')]),
    [
      ['Ali Can', '2027-07-01', 'Ayşe Ak'],
      ['Veli Tan', '2027-07-05', ''],
      ['Ayşe Ak', '2027-07-08', 'Ali Can'],
      ['Ayşe Ak', '2027-09-01', ''],
    ]
  );
});
