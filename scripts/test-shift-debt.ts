import assert from 'node:assert/strict';
import { test } from 'node:test';
import { computeDebtBalances, sortShiftDebts, type ShiftDebt } from '../src/utils/shiftDebt';

const d = (id: string, person: string, direction: ShiftDebt['direction'], date: string, settled = false, settledOn = ''): ShiftDebt => ({
  id, person, direction, date, note: '', settled, settledOn,
});

test('Denge kişi kişi hesaplanır, ödenmişler sayılmaz, ad büyük-küçük harften etkilenmez', () => {
  const list = [
    d('1', 'Ayşe Kaya', 'i_owe', '2027-01-03'),
    d('2', 'ayşe  kaya', 'i_owe', '2027-01-09'),
    d('3', 'Can', 'owes_me', '2027-01-04'),
    d('4', 'Can', 'i_owe', '2027-01-06'),
    d('5', 'Deniz', 'owes_me', '2026-12-01', true, '2026-12-20'),
  ];
  assert.deepEqual(computeDebtBalances(list), [
    { person: 'Ayşe Kaya', net: -2, open: 2 },
    { person: 'Can', net: 0, open: 2 },
  ]);
});

test('Açık kayıtlar tarihe göre önce, ödenmişler sonra gelir', () => {
  const list = [
    d('a', 'X', 'i_owe', '2027-01-09'),
    d('b', 'X', 'i_owe', '2026-12-01', true, '2026-12-10'),
    d('c', 'X', 'i_owe', '2027-01-02'),
    d('e', 'X', 'i_owe', '2026-11-01', true, '2026-12-22'),
  ];
  assert.deepEqual(sortShiftDebts(list).map((x) => x.id), ['c', 'a', 'e', 'b']);
});
