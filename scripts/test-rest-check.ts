import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { AppSettings, RefRecord } from '../src/types';
import { checkSwapRest } from '../src/utils/restCheck';

// 112 klasik düzen, 5 grup. 1. grup: 1 Oca gündüz, 3 Oca gece, 6 Oca gündüz, 8 Oca gece.
// 5. grup: 2 Oca gündüz, 4 Oca gece, 7 Oca gündüz. 3. grup: 3 Oca gündüz.
const settings = {
  shiftPreset: '112_5G', dayStart: '09:00', dayEnd: '19:00', nightStart: '19:00', nightEnd: '09:00', shift24Start: '08:00',
  is24HourSystem: false, restHours: 48, dayRestHours: 48, nightRestHours: 48, numGroups: 5,
  shiftTransition: 'ALTERNATE', groupCycleMode: '112_CLASSIC',
  groupNames: ['1. Grup', '2. Grup', '3. Grup', '4. Grup', '5. Grup'], groupMembers: ['', '', '', '', ''],
  appRoleMode: 'worker',
} as unknown as AppSettings;
const refs: RefRecord[] = [{ validFrom: '2026-12-01', myGroupIdx: 0, refDate: '2027-01-01', refType: 'GUNDUZ' }];

test('Döngünün kendisi uyarı üretmez', () => {
  // Aynı nöbeti verip geri almak düzeni değiştirmez.
  const r = checkSwapRest(
    { requesterGroupIdx: 0, giveDate: '2027-01-06', partnerGroupIdx: 0, takeDate: '2027-01-06', takeShiftType: 'GUNDUZ' },
    settings,
    refs
  );
  assert.deepEqual(r, { requester: [], partner: [] });
});

test('Geceden çıkıp aynı akşam yeniden geceye girmek kısa dinlenme uyarısı verir', () => {
  // 1. grup 6 Oca gündüzünü verir, 5. grubun 4 Oca gecesini alır. Kendi 3 Oca gecesi 4 Oca 09:00'da bitiyor.
  const r = checkSwapRest(
    { requesterGroupIdx: 0, giveDate: '2027-01-06', partnerGroupIdx: 4, takeDate: '2027-01-04', takeShiftType: 'AKSAM' },
    settings,
    refs
  );
  assert.equal(r.requester.length, 1);
  assert.equal(r.requester[0].kind, 'short-rest');
  assert.equal(r.requester[0].hours, 10);
  assert.equal(r.requester[0].requiredHours, 48);
  // Karşı taraf 6 Oca gündüzünü tutar, ertesi sabah kendi 7 Oca gündüzüne girer: 14 saat.
  assert.equal(r.partner.length, 1);
  assert.equal(r.partner[0].kind, 'short-rest');
  assert.equal(r.partner[0].hours, 14);
});

test('Gündüzün hemen ardından geceye kalmak üst üste çalışma uyarısı verir', () => {
  // 1. grup 6 Oca gündüzünü verir, 3. grubun 3 Oca gündüzünü alır; 3 Oca gecesi zaten kendisinin.
  const r = checkSwapRest(
    { requesterGroupIdx: 0, giveDate: '2027-01-06', partnerGroupIdx: 2, takeDate: '2027-01-03', takeShiftType: 'GUNDUZ' },
    settings,
    refs
  );
  const run = r.requester.find((i) => i.kind === 'long-run');
  assert.ok(run, JSON.stringify(r.requester));
  assert.equal(run.hours, 24);
});

test('Karşı grup bilinmiyorsa denetim yapılmaz', () => {
  const r = checkSwapRest(
    { requesterGroupIdx: 0, giveDate: '2027-01-06', partnerGroupIdx: null, takeDate: '2027-01-04', takeShiftType: 'AKSAM' },
    settings,
    refs
  );
  assert.deepEqual(r, { requester: [], partner: [] });
});
