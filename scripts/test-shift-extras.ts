import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { AppSettings, NoteItem, RefRecord, UnitLeaveRequestDoc } from '../src/types';
import { DEFAULT_SETTINGS } from '../src/storage';
import { buildICSContent, collectMonthShiftEvents, querySingleDayForGroup, toISODate } from '../src/shiftEngine';
import { buildEveningReminderPlan } from '../src/services/notifications/shiftAlarmService';
import { buildShiftFeedICS } from '../src/services/calendar/calendarFeedService';
import { buildHomeWidgetDays } from '../src/services/widget/homeWidgetService';
import { provinceSettings } from '../src/services/location/locationService';
import { countPendingAnnualLeaveDays, countUsedAnnualLeaveDays } from '../src/utils/annualLeave';

const settings = { ...DEFAULT_SETTINGS, appRoleMode: 'worker', activeWorkerName: 'Ali Can' } as unknown as AppSettings;
const refs = [{ id: 'r', refDate: '2027-01-01', myGroupIdx: 0, dayGroupIdx: 0, nightGroupIdx: 1 }] as unknown as RefRecord[];
const now = new Date(2027, 0, 4, 10);
const prefs = { enabled: true, time: '20:00', weeklySummary: true };
const day = (n: number) => toISODate(new Date(2027, 0, 4 + n, 12));
const onDuty = Array.from({ length: 20 }, (_, i) => day(i + 1)).filter((d) => {
  const i = querySingleDayForGroup(d, null, settings, refs, []);
  return i.dayShift || i.nightShift;
});
// Sunucuda onaylanan izin, kişinin adıyla gelir.
const leave = (date: string, person = 'Ali Can', desc = 'Yıllık İzin') =>
  ({ id: date + person, date, type: 'İzin / Rapor', desc, swapMyPerson: person }) as unknown as NoteItem;

test('Hatırlatma, takvim linki ve widget onaylı izin gününü nöbet saymaz', () => {
  // Pazartesi günkü nöbetin hatırlatması pazar özetine katıldığı için başka bir gün seçilir.
  const target = onDuty.find((d) => new Date(d + 'T12:00').getDay() !== 1)!;
  assert.ok(target);
  const eve = (notes: NoteItem[]) => buildEveningReminderPlan(settings, refs, notes, prefs, now)
    .some((p) => p.kind === 'evening' && toISODate(new Date(p.at.getTime() + 86400000)) === target);
  const kind = (notes: NoteItem[]) => buildHomeWidgetDays(settings, refs, notes, now).find((d) => d.d === target)?.k;
  const ics = (notes: NoteItem[]) => buildShiftFeedICS(settings, refs, notes, { now }).ics.includes(`feed-${target}-izin`);
  assert.deepEqual([eve([]), kind([]) === 'leave', ics([])], [true, false, false]);
  assert.deepEqual([eve([leave(target)]), kind([leave(target)]), ics([leave(target)])], [false, 'leave', true]);
  assert.deepEqual([eve([leave(target, 'Veli Tan')]), ics([leave(target, 'Veli Tan')])], [true, false]);
});

test('Pazar özeti gelecek haftayı anlatır, yönetici modunda bildirim kurulmaz', () => {
  const weekly = buildEveningReminderPlan(settings, refs, [], prefs, now).filter((p) => p.kind === 'weekly');
  assert.ok(weekly.length >= 4);
  for (const w of weekly) { assert.equal(w.at.getDay(), 0); assert.match(w.body, /Gelecek hafta/); }
  assert.deepEqual(buildEveningReminderPlan({ ...settings, appRoleMode: 'admin' } as AppSettings, refs, [], prefs, now), []);
});

test('Pazar özeti gelecek haftanın izinli günlerini de yazar', () => {
  const sunday = buildEveningReminderPlan(settings, refs, [], prefs, now).find((p) => p.kind === 'weekly')!;
  const nextWeek = Array.from({ length: 7 }, (_, i) => toISODate(new Date(sunday.at.getFullYear(), sunday.at.getMonth(), sunday.at.getDate() + 1 + i, 12)));
  const target = nextWeek.find((d) => onDuty.includes(d))!;
  assert.ok(target);
  const withLeave = buildEveningReminderPlan(settings, refs, [leave(target)], prefs, now).find((p) => p.kind === 'weekly')!;
  assert.doesNotMatch(sunday.body, /İzinli günlerin/);
  assert.match(withLeave.body, /İzinli günlerin: (Pzt|Sal|Çar|Per|Cum|Cmt|Paz)\./);
});

test('Yıllık izin sayacı yalnızca yıllık izinleri sayar', () => {
  const notes = [leave('2027-02-01'), leave('2027-02-01'), leave('2027-02-02', 'Ali Can', 'Rapor'), leave('2026-02-01')];
  assert.equal(countUsedAnnualLeaveDays(notes, 2027), 1);
  const r = (status: string) => ({ status, type: 'İzin / Rapor', desc: 'Yıllık İzin', startDate: '2027-03-01', endDate: '2027-03-05' }) as UnitLeaveRequestDoc;
  assert.equal(countPendingAnnualLeaveDays([r('PENDING_GS'), r('REJECTED'), r('APPROVED')], 2027), 5);
});

test('Telefon takvimi: grup görünümü kişisel izinden etkilenmez, başka personelin adı yazılmaz', () => {
  const own = collectMonthShiftEvents(2027, 1, -1, settings, refs, []);
  assert.ok(own.length > 5 && own.every((e) => e.end > e.start));
  const iso = toISODate(own[0].start);
  assert.equal(collectMonthShiftEvents(2027, 1, -1, settings, refs, [leave(iso)]).length, own.length - 1);

  const groupSettings = { ...settings, activeWorkerName: '' };
  const group = collectMonthShiftEvents(2027, 1, 1, groupSettings, refs, []);
  assert.ok(group.every((e) => e.title.includes('2. Grup')));
  const ics = buildICSContent(2027, 1, 1, groupSettings, refs, []);
  assert.equal(ics.split('BEGIN:VEVENT').length - 1, group.length);
  assert.ok(!ics.includes('Ali Can'));
});

test('Takvim linkinde rapor bilgisi yazılmaz (sağlık verisi)', () => {
  const target = onDuty[0];
  const note = leave(target, 'Ali Can', 'Raporlu');
  const { ics } = buildShiftFeedICS(settings, refs, [note], { now });
  assert.ok(ics.includes(`feed-${target}-izin`));
  assert.ok(!/rapor/i.test(ics));
});

test('İl seçilince konum olarak yalnız ilin merkezi saklanır', () => {
  const { weatherCity, autoThemeLat, autoThemeLng } = provinceSettings('Eskişehir');
  assert.equal(weatherCity, 'Eskişehir');
  assert.ok(Math.abs(autoThemeLat! - 39.77) < 0.1 && Math.abs(autoThemeLng! - 30.52) < 0.1);
});
