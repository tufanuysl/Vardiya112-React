import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { AppSettings, RefRecord } from '../src/types';
import { querySingleDayForGroup } from '../src/shiftEngine';
import { findSwapCandidates, isSwapFinderSupported, splitMembers } from '../src/utils/swapFinder';

// test-rest-check ile aynı 112 klasik düzeni: 1. grup 1 Oca gündüz, 3 Oca gece, 6 Oca gündüz, 8 Oca gece.
const settings = {
  shiftPreset: '112_5G', dayStart: '09:00', dayEnd: '19:00', nightStart: '19:00', nightEnd: '09:00', shift24Start: '08:00',
  is24HourSystem: false, restHours: 48, dayRestHours: 48, nightRestHours: 48, numGroups: 5,
  shiftTransition: 'ALTERNATE', groupCycleMode: '112_CLASSIC',
  groupNames: ['1. Grup', '2. Grup', '3. Grup', '4. Grup', '5. Grup'],
  groupMembers: ['Ali', 'Ayşe, Can', 'Deniz', 'Ece', 'Fatma'],
  appRoleMode: 'worker',
} as unknown as AppSettings;
const refs: RefRecord[] = [{ validFrom: '2026-12-01', myGroupIdx: 0, refDate: '2027-01-01', refType: 'GUNDUZ' }];
const works = (iso: string, g: number) => {
  const i = querySingleDayForGroup(iso, g, settings, refs, []);
  return Boolean(i.dayShift || i.nightShift);
};

test('O gün nöbetçi olan grup ve kişinin kendi grubu listede yer almaz', () => {
  const list = findSwapCandidates('2027-01-06', 0, settings, refs, { todayISO: '2026-12-26' });
  assert.ok(list.length > 0);
  for (const c of list) {
    assert.notEqual(c.groupIdx, 0);
    assert.equal(works('2027-01-06', c.groupIdx), false);
  }
});

test('Karşılık nöbetler karşı grubun çalıştığı, kişinin boş olduğu gelecek günlerdir', () => {
  const list = findSwapCandidates('2027-01-06', 0, settings, refs, { todayISO: '2027-01-03' });
  for (const c of list) {
    assert.ok(c.options.length <= 3);
    for (const o of c.options) {
      assert.ok(o.date > '2027-01-03');
      assert.equal(works(o.date, c.groupIdx), true);
      assert.equal(works(o.date, 0), false);
    }
  }
  assert.deepEqual(list.find((c) => c.groupIdx === 1)?.members, ['Ayşe', 'Can']);
});

test('Dinlenmesi düzende kalan seçenekler önce gelir', () => {
  const list = findSwapCandidates('2027-01-06', 0, settings, refs, { todayISO: '2026-12-26' });
  for (const c of list) {
    for (let i = 1; i < c.options.length; i++) {
      const a = c.options[i - 1].shortestRest;
      const b = c.options[i].shortestRest;
      if (a !== null && b !== null) assert.ok(a >= b);
      if (a !== null) assert.notEqual(b, null);
    }
  }
});

test('Kişinin nöbeti olmayan günde sonuç boştur', () => {
  assert.deepEqual(findSwapCandidates('2027-01-02', 0, settings, refs), []);
});

test('Üye listesi virgül, noktalı virgül ve satırla ayrılır', () => {
  assert.deepEqual(splitMembers('Ali  Veli; Can\nDeniz,'), ['Ali Veli', 'Can', 'Deniz']);
  assert.equal(isSwapFinderSupported(settings), true);
});
