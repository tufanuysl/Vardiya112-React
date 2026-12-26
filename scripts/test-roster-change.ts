import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildShiftSnapshot, describeRosterChange, diffShiftSnapshots } from '../src/utils/rosterChange';

test('Anlık görüntü günleri sırayla, nöbetsiz günü boş yazar', () => {
  const snap = buildShiftSnapshot(new Date(2027, 0, 30), 3, (iso) => (iso === '2027-01-31' ? 'Gece' : null));
  assert.deepEqual(snap, { '2027-01-30': '', '2027-01-31': 'Gece', '2027-02-01': '' });
});

test('Yalnız bugün ve sonrası, iki görüntüde de olan günler karşılaştırılır', () => {
  const before = { '2027-01-01': 'Sabah', '2027-01-02': 'Gece', '2027-01-03': '', '2027-01-04': 'Sabah' };
  const after = { '2027-01-02': '', '2027-01-03': 'Sabah', '2027-01-04': 'Sabah', '2027-01-05': 'Gece' };
  assert.deepEqual(diffShiftSnapshots(before, after, '2027-01-02'), [
    { date: '2027-01-02', before: 'Gece', after: '' },
    { date: '2027-01-03', before: '', after: 'Sabah' },
  ]);
});

test('Değişiklik okunur biçimde yazılır', () => {
  assert.equal(describeRosterChange({ date: '2027-01-14', before: 'Sabah', after: '' }), '14 Oca Per: Sabah → nöbet yok');
});
