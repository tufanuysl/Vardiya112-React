import type { AppSettings, NoteItem, RefRecord } from '../types';
import { toISODate } from '../shiftEngine';
import { getMyShiftOnDate } from './myShift';

/** Gece nöbeti toparlanma bildirimlerinin kimlik aralığı (öteki alarmlarla çakışmaz). */
export const RECOVERY_ID_START = 70300;
export const RECOVERY_ID_END = 70400;

function parseHHMM(hhmm: string): { h: number; m: number } | null {
  const parts = (hhmm || '').split(':').map((v) => parseInt(v, 10));
  if (parts.length < 2 || !Number.isFinite(parts[0]) || !Number.isFinite(parts[1])) return null;
  return { h: parts[0], m: parts[1] };
}

export interface RecoveryReminderPlanItem {
  id: number;
  at: Date;
  kind: 'after-shift' | 'before-night';
  title: string;
  body: string;
}

/**
 * Gece ve 24 saat nöbetleri için hatırlatmalar: nöbet bitince "dikkatli dön", gece nöbeti olan gün
 * seçilen saatte kısa dinlenme hatırlatması. İzinli günlerde kurulmaz.
 */
export function buildRecoveryReminderPlan(
  settings: AppSettings,
  refHistory: RefRecord[],
  notes: NoteItem[],
  prefs: { afterShift: boolean; beforeNight: boolean; beforeNightTime: string },
  now: Date = new Date(),
  days = 30
): RecoveryReminderPlanItem[] {
  if (settings.appRoleMode === 'admin') return [];
  if (!refHistory || refHistory.length === 0) return [];
  if (!prefs.afterShift && !prefs.beforeNight) return [];

  const plan: RecoveryReminderPlanItem[] = [];
  let nextId = RECOVERY_ID_START;
  const nap = parseHHMM(prefs.beforeNightTime) || { h: 14, m: 0 };
  const later = (d: Date) => d.getTime() > now.getTime() + 15 * 1000;

  for (let offset = -1; offset < days && nextId < RECOVERY_ID_END - 1; offset++) {
    const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset, 12, 0, 0, 0);
    const iso = toISODate(day);
    const shift = getMyShiftOnDate(iso, settings, refHistory, notes);
    if (!shift || shift.label === 'Sabah') continue;

    const start = parseHHMM(shift.startHHMM) || { h: 19, m: 0 };
    const startAt = new Date(day.getFullYear(), day.getMonth(), day.getDate(), start.h, start.m, 0, 0);

    if (prefs.beforeNight && shift.label === 'Gece') {
      const at = new Date(day.getFullYear(), day.getMonth(), day.getDate(), nap.h, nap.m, 0, 0);
      if (later(at) && at.getTime() < startAt.getTime()) {
        plan.push({
          id: nextId++,
          at,
          kind: 'before-night',
          title: 'Bu akşam gece nöbetin var',
          body: `Nöbet ${shift.startHHMM}'da başlıyor. Öncesinde biraz dinlenmek için zamanın var.`,
        });
      }
    }

    if (prefs.afterShift) {
      const endHHMM = shift.label === 'Gece' ? settings.nightEnd || '09:00' : shift.startHHMM;
      const end = parseHHMM(endHHMM) || { h: 9, m: 0 };
      const at = new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1, end.h, end.m + 10, 0, 0);
      if (later(at)) {
        plan.push({
          id: nextId++,
          at,
          kind: 'after-shift',
          title: 'Nöbetin bitti',
          body: 'Eve dönerken dikkatli ol. İyi dinlenmeler.',
        });
      }
    }
  }

  return plan.sort((a, b) => a.at.getTime() - b.at.getTime());
}
