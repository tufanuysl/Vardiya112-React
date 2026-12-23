/**
 * Android ana ekran widget'ına nöbet verisi aktarır.
 * Dünden başlayarak 31 günün kaydı gönderilir; widget bugünü, sıradaki nöbeti ve
 * haftanın şeridini bu kayıttan kendisi seçer. Uygulama birkaç gün açılmasa da doğru kalır.
 */
import type { AppSettings, NoteItem, RefRecord } from '../../types';
import { isSamePersonNameTR, querySingleDayForGroup, toISODate } from '../../shiftEngine';
import { getNativePlugin } from '../platform/platformService';

interface VardiyaWidgetNativePlugin {
  update?: (opts: { payload: string }) => Promise<{ ok?: boolean }>;
  clear?: () => Promise<{ ok?: boolean }>;
}

type WidgetDayKind = 'day' | 'night' | 'full' | 'leave' | 'off';

export interface WidgetDay {
  d: string; // YYYY-MM-DD
  k: WidgetDayKind;
  l: string; // Sabah | Gece | 24 Saat | İzinli | Raporlu
  s: number; // başlangıç (ms)
  e: number; // bitiş (ms)
}

function parseHHMM(value: string | undefined, fallback: string): { h: number; m: number } {
  const src = value && /^\d{1,2}:\d{2}$/.test(value) ? value : fallback;
  const [h, m] = src.split(':').map((v) => parseInt(v, 10));
  return { h: Number.isFinite(h) ? h : 0, m: Number.isFinite(m) ? m : 0 };
}

function at(day: Date, t: { h: number; m: number }): Date {
  return new Date(day.getFullYear(), day.getMonth(), day.getDate(), t.h, t.m, 0, 0);
}

export function buildHomeWidgetDays(
  settings: AppSettings,
  refHistory: RefRecord[],
  notes: NoteItem[],
  now: Date = new Date()
): WidgetDay[] {
  const days: WidgetDay[] = [];
  if (!refHistory || refHistory.length === 0) return days;

  const is24h = Boolean(settings.is24HourSystem);
  const activeWorker = (settings.activeWorkerName || '').trim();
  const dayStart = parseHHMM(is24h ? settings.shift24Start : settings.dayStart, is24h ? '08:00' : '09:00');
  const plainDayStart = parseHHMM(settings.dayStart, '09:00');
  const dayEnd = parseHHMM(settings.dayEnd, '19:00');
  const nightStart = parseHHMM(settings.nightStart, '19:00');
  const nightEnd = parseHHMM(settings.nightEnd, '09:00');

  for (let offset = -1; offset <= 30; offset++) {
    const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset, 12, 0, 0, 0);
    const iso = toISODate(day);

    const leave = notes.find(
      (n) =>
        n.date === iso &&
        n.type === 'İzin / Rapor' &&
        (!n.swapMyPerson || (activeWorker && isSamePersonNameTR(n.swapMyPerson, activeWorker)))
    );
    if (leave) {
      const isReport = `${leave.desc || ''}`.toLocaleLowerCase('tr-TR').includes('rapor');
      days.push({ d: iso, k: 'leave', l: isReport ? 'Raporlu' : 'İzinli', s: 0, e: 0 });
      continue;
    }

    const info = querySingleDayForGroup(iso, null, settings, refHistory, notes);
    if (!info.dayShift && !info.nightShift) {
      days.push({ d: iso, k: 'off', l: '', s: 0, e: 0 });
      continue;
    }

    let kind: WidgetDayKind;
    let label: string;
    let start: Date;
    let end: Date;
    if (is24h || (info.dayShift && info.nightShift)) {
      kind = 'full';
      label = '24 Saat';
      start = at(day, is24h ? dayStart : plainDayStart);
      end = new Date(start.getTime() + 24 * 60 * 60 * 1000);
    } else if (info.dayShift) {
      kind = 'day';
      label = 'Sabah';
      start = at(day, dayStart);
      end = at(day, dayEnd);
    } else {
      kind = 'night';
      label = 'Gece';
      start = at(day, nightStart);
      end = at(day, nightEnd);
    }
    if (end.getTime() <= start.getTime()) end = new Date(end.getTime() + 24 * 60 * 60 * 1000);
    days.push({ d: iso, k: kind, l: label, s: start.getTime(), e: end.getTime() });
  }
  return days;
}

let lastSentPayload = '';

/** Android uygulamasında widget kaydını günceller; başka platformlarda hiçbir şey yapmaz. */
export async function syncHomeWidget(
  settings: AppSettings,
  refHistory: RefRecord[],
  notes: NoteItem[]
): Promise<boolean> {
  const plugin = getNativePlugin<VardiyaWidgetNativePlugin>('VardiyaWidget');
  if (!plugin || typeof plugin.update !== 'function') return false;

  try {
    if (settings.appRoleMode === 'admin' || !refHistory || refHistory.length === 0) {
      if (lastSentPayload !== 'cleared' && typeof plugin.clear === 'function') {
        await plugin.clear();
        lastSentPayload = 'cleared';
      }
      return true;
    }
    const days = buildHomeWidgetDays(settings, refHistory, notes);
    const payload = JSON.stringify({ v: 1, days });
    if (payload === lastSentPayload) return true;
    await plugin.update({ payload });
    lastSentPayload = payload;
    return true;
  } catch {
    return false;
  }
}
