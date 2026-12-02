import { AppSettings, NoteItem, NotificationSoundId, RefRecord } from '../../types';
import { querySingleDayForGroup, toISODate } from '../../shiftEngine';
import { getNativePlugin } from '../platform/platformService';

export interface UpcomingShiftAlarmInfo {
  isoDate: string;
  displayDate: string;
  shiftType: 'GUNDUZ' | 'AKSAM' | '24';
  shiftLabel: string;
  shiftStartHHMM: string;
  shiftEndHHMM: string;
  shiftStartDT: Date;
  alarmDT: Date;
  alarmHHMM: string;
  alarmHour: number;
  alarmMinute: number;
  leadMinutes: number;
  groupName: string;
}

const TURKISH_MONTHS = [
  'Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran',
  'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'
];

const TURKISH_DAYS = [
  'Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'
];

function format2(n: number): string {
  return String(n).padStart(2, '0');
}

function parseHHMM(hhmm: string): { h: number; m: number } | null {
  const parts = (hhmm || '').split(':').map((v) => parseInt(v, 10));
  if (parts.length < 2 || !Number.isFinite(parts[0]) || !Number.isFinite(parts[1])) {
    return null;
  }
  return { h: parts[0], m: parts[1] };
}

export function formatTurkishReadableDate(isoDate: string): string {
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3) return isoDate;
  const dt = new Date(parts[0], parts[1] - 1, parts[2]);
  const dayName = TURKISH_DAYS[dt.getDay()] || '';
  const monthName = TURKISH_MONTHS[dt.getMonth()] || '';
  return `${parts[2]} ${monthName} ${dayName}`;
}

/**
 * Finds the next upcoming shift for the user within the next `lookaheadDays` days.
 */
export function findNextUpcomingShiftForUser(
  settings: AppSettings,
  refHistory: RefRecord[],
  notes: NoteItem[],
  fromDate: Date = new Date(),
  lookaheadDays = 21
): UpcomingShiftAlarmInfo | null {
  if (!refHistory || refHistory.length === 0) return null;

  const leadMinutes =
    typeof settings.reminderMinutesBefore === 'number' && settings.reminderMinutesBefore > 0
      ? settings.reminderMinutesBefore
      : 30;

  const is24h = Boolean(settings.is24HourSystem);
  const dayStartStr = is24h ? settings.shift24Start || '08:00' : settings.dayStart || '09:00';
  const dayEndStr = is24h ? settings.shift24Start || '08:00' : settings.dayEnd || '19:00';
  const nightStartStr = settings.nightStart || '19:00';
  const nightEndStr = settings.nightEnd || '09:00';

  for (let offset = 0; offset <= lookaheadDays; offset++) {
    const checkDate = new Date(
      fromDate.getFullYear(),
      fromDate.getMonth(),
      fromDate.getDate() + offset,
      12,
      0,
      0,
      0
    );
    const iso = toISODate(checkDate);
    const dayInfo = querySingleDayForGroup(iso, null, settings, refHistory, notes);

    if (!dayInfo.dayShift && !dayInfo.nightShift) {
      continue;
    }

    const candidates: Array<{
      code: 'GUNDUZ' | 'AKSAM' | '24';
      startStr: string;
      endStr: string;
      label: string;
    }> = [];

    if (is24h || (dayInfo.dayShift && dayInfo.nightShift)) {
      candidates.push({
        code: '24',
        startStr: is24h ? dayStartStr : settings.dayStart || '09:00',
        endStr: is24h ? dayEndStr : settings.nightEnd || '09:00',
        label: '24 Saat Nöbeti',
      });
    } else {
      if (dayInfo.dayShift) {
        candidates.push({
          code: 'GUNDUZ',
          startStr: dayStartStr,
          endStr: dayEndStr,
          label: 'Gündüz Nöbeti',
        });
      }
      if (dayInfo.nightShift) {
        candidates.push({
          code: 'AKSAM',
          startStr: nightStartStr,
          endStr: nightEndStr,
          label: 'Gece Nöbeti',
        });
      }
    }

    for (const cand of candidates) {
      const parsedStart = parseHHMM(cand.startStr) || { h: 9, m: 0 };
      const shiftStartDT = new Date(
        checkDate.getFullYear(),
        checkDate.getMonth(),
        checkDate.getDate(),
        parsedStart.h,
        parsedStart.m,
        0,
        0
      );

      // Only consider future shifts (or shifts starting within the last 5 minutes)
      if (shiftStartDT.getTime() < fromDate.getTime() - 5 * 60 * 1000) {
        continue;
      }

      const alarmDT = new Date(shiftStartDT.getTime() - leadMinutes * 60 * 1000);
      const alarmHour = alarmDT.getHours();
      const alarmMinute = alarmDT.getMinutes();
      const alarmHHMM = `${format2(alarmHour)}:${format2(alarmMinute)}`;

      return {
        isoDate: iso,
        displayDate: formatTurkishReadableDate(iso),
        shiftType: cand.code,
        shiftLabel: cand.label,
        shiftStartHHMM: `${format2(parsedStart.h)}:${format2(parsedStart.m)}`,
        shiftEndHHMM: cand.endStr,
        shiftStartDT,
        alarmDT,
        alarmHHMM,
        alarmHour,
        alarmMinute,
        leadMinutes,
        groupName: dayInfo.groupName || 'Grubunuz',
      };
    }
  }

  return null;
}

/**
 * Plays a distinct synthesized Web Audio alarm tone + triggers native device vibration.
 */
export function playShiftAlarmTone(soundId: NotificationSoundId = 'telsiz'): void {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      if (soundId !== 'silent') {
        navigator.vibrate([260, 120, 260, 120, 450]);
      } else {
        navigator.vibrate([200, 100, 200]);
      }
    }
  } catch {
    // ignore vibration errors
  }

  if (soundId === 'silent') return;

  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const playTone = (
      freq: number,
      startOffset: number,
      duration: number,
      type: OscillatorType = 'sine',
      gainPeak = 0.28
    ) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now + startOffset);
      gain.gain.setValueAtTime(0.001, now + startOffset);
      gain.gain.exponentialRampToValueAtTime(gainPeak, now + startOffset + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + startOffset + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + startOffset);
      osc.stop(now + startOffset + duration + 0.02);
    };

    if (soundId === 'telsiz') {
      // Tactical 112 dual-chirp radio beep
      playTone(1480, 0.0, 0.09, 'square', 0.22);
      playTone(1760, 0.11, 0.11, 'square', 0.24);
      playTone(1480, 0.32, 0.09, 'square', 0.22);
      playTone(1980, 0.43, 0.16, 'square', 0.26);
    } else if (soundId === 'radar') {
      // High-visibility pulsing radar alarm
      playTone(880, 0.0, 0.14, 'sawtooth', 0.24);
      playTone(1174.66, 0.16, 0.14, 'sawtooth', 0.26);
      playTone(1318.5, 0.34, 0.18, 'sawtooth', 0.28);
      playTone(1760, 0.56, 0.24, 'sawtooth', 0.3);
    } else if (soundId === 'chime') {
      // Classic harmonic clock alarm
      playTone(587.33, 0.0, 0.18, 'triangle', 0.3);
      playTone(783.99, 0.2, 0.18, 'triangle', 0.3);
      playTone(1046.5, 0.4, 0.28, 'triangle', 0.32);
    } else {
      // Soft wake tone
      playTone(523.25, 0.0, 0.22, 'sine', 0.22);
      playTone(659.25, 0.24, 0.28, 'sine', 0.24);
    }

    setTimeout(() => {
      ctx.close().catch(() => {});
    }, 1200);
  } catch {
    // ignore Web Audio autoplay restrictions
  }
}

/**
 * Synchronizes upcoming shifts (next 14 days) with Capacitor Native LocalNotifications if running in a native shell.
 */
export async function syncNativeLocalNotificationsForShifts(
  settings: AppSettings,
  refHistory: RefRecord[],
  notes: NoteItem[]
): Promise<{ syncedCount: number; isNativeAvailable: boolean }> {
  const localNotifications = getNativePlugin<{
    requestPermissions?: () => Promise<{ display?: string }>;
    createChannel?: (channel: Record<string, unknown>) => Promise<void>;
    getPending?: () => Promise<{ notifications?: Array<{ id: number }> }>;
    cancel?: (opts: { notifications: Array<{ id: number }> }) => Promise<void>;
    schedule?: (opts: { notifications: Array<Record<string, unknown>> }) => Promise<void>;
  }>('LocalNotifications');

  if (!localNotifications || typeof localNotifications.schedule !== 'function') {
    return { syncedCount: 0, isNativeAvailable: false };
  }

  try {
    if (typeof localNotifications.requestPermissions === 'function') {
      const perm = await localNotifications.requestPermissions();
      if (perm?.display && perm.display !== 'granted') {
        return { syncedCount: 0, isNativeAvailable: true };
      }
    }

    if (typeof localNotifications.createChannel === 'function') {
      await localNotifications
        .createChannel({
          id: 'vardiya112_alarm_channel',
          name: 'Nöbet Alarm ve Hatırlatıcı',
          description: 'Vardiya başlangıç ve nöbet alarm bildirimleri',
          importance: 5,
          visibility: 1,
          vibration: true,
          lights: true,
        })
        .catch(() => {});
    }

    // Clear previously scheduled shift alarms (IDs 70000 - 70099)
    if (
      typeof localNotifications.getPending === 'function' &&
      typeof localNotifications.cancel === 'function'
    ) {
      const pending = await localNotifications.getPending();
      const existingShiftIds = (pending?.notifications || []).filter(
        (n) => n.id >= 70000 && n.id < 70100
      );
      if (existingShiftIds.length > 0) {
        await localNotifications.cancel({ notifications: existingShiftIds });
      }
    }

    if (
      settings.appRoleMode === 'admin' ||
      !refHistory ||
      refHistory.length === 0 ||
      !settings.reminderMinutesBefore ||
      settings.reminderMinutesBefore <= 0
    ) {
      return { syncedCount: 0, isNativeAvailable: true };
    }

    const now = new Date();
    const is24h = Boolean(settings.is24HourSystem);
    const dayStartStr = is24h ? settings.shift24Start || '08:00' : settings.dayStart || '09:00';
    const nightStartStr = settings.nightStart || '19:00';
    const leadMin = settings.reminderMinutesBefore;

    const toSchedule: Array<Record<string, unknown>> = [];
    let notifId = 70001;

    for (let offset = 0; offset <= 14; offset++) {
      const checkDate = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate() + offset,
        12,
        0,
        0,
        0
      );
      const iso = toISODate(checkDate);
      const dayInfo = querySingleDayForGroup(iso, null, settings, refHistory, notes);
      if (!dayInfo.dayShift && !dayInfo.nightShift) continue;

      const isNight = !is24h && Boolean(dayInfo.nightShift && !dayInfo.dayShift);
      const startHHMM = is24h ? dayStartStr : dayInfo.dayShift ? dayStartStr : nightStartStr;
      const parsed = parseHHMM(startHHMM) || { h: 9, m: 0 };
      const shiftStartDT = new Date(
        checkDate.getFullYear(),
        checkDate.getMonth(),
        checkDate.getDate(),
        parsed.h,
        parsed.m,
        0,
        0
      );
      const alarmDT = new Date(shiftStartDT.getTime() - leadMin * 60 * 1000);

      if (alarmDT.getTime() > now.getTime() + 15 * 1000) {
        const shiftLabel = is24h
          ? '24 Saat Nöbeti'
          : isNight
          ? 'Gece Nöbeti'
          : 'Gündüz Nöbeti';
        toSchedule.push({
          id: notifId++,
          title: `⏰ Nöbet Alarmı — ${shiftLabel}`,
          body: `${dayInfo.groupName || 'Grubunuz'} için vardiyanız ${leadMin} dakika sonra (${format2(parsed.h)}:${format2(parsed.m)}) başlayacak.`,
          channelId: 'vardiya112_alarm_channel',
          schedule: {
            at: alarmDT,
            allowWhileIdle: true,
          },
        });
      }
    }

    if (toSchedule.length > 0) {
      await localNotifications.schedule({ notifications: toSchedule });
    }

    return { syncedCount: toSchedule.length, isNativeAvailable: true };
  } catch {
    return { syncedCount: 0, isNativeAvailable: true };
  }
}

/**
 * Launches the device's native Alarm Clock app on Android via Intent URI,
 * or exports a direct single-shift VALARM .ics event on iOS/Desktop so the native calendar/clock alerts the user.
 */
export function openDeviceNativeAlarmClock(alarmInfo: UpcomingShiftAlarmInfo): {
  method: 'android_intent' | 'ios_ics';
  alarmHHMM: string;
} {
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent || '' : '';
  const isAndroid = /Android/i.test(ua);
  const message = `Vardiya 112: ${alarmInfo.shiftLabel} (${alarmInfo.shiftStartHHMM})`;

  if (isAndroid) {
    const intentUrl =
      `intent://#Intent;action=android.intent.action.SET_ALARM;` +
      `i.android.intent.extra.alarm.HOUR=${alarmInfo.alarmHour};` +
      `i.android.intent.extra.alarm.MINUTES=${alarmInfo.alarmMinute};` +
      `S.android.intent.extra.alarm.MESSAGE=${encodeURIComponent(message)};` +
      `B.android.intent.extra.alarm.SKIP_UI=false;` +
      `B.android.intent.extra.alarm.VIBRATE=true;end`;

    try {
      const link = document.createElement('a');
      link.href = intentUrl;
      link.style.display = 'none';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      return { method: 'android_intent', alarmHHMM: alarmInfo.alarmHHMM };
    } catch {
      // fall through to ICS alarm file
    }
  }

  // On iOS / Desktop (or if Android intent is blocked in iframe), trigger a single-event ICS with native VALARM
  const dtStamp = formatICSDateUTC(new Date());
  const startLocal = formatICSDateLocal(alarmInfo.shiftStartDT);
  const durationHours = alarmInfo.shiftType === '24' ? 24 : 12;
  const endDT = new Date(alarmInfo.shiftStartDT.getTime() + durationHours * 60 * 60 * 1000);
  const endLocal = formatICSDateLocal(endDT);

  const icsLines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Vardiya112//Cihaz Alarm Sistemi//TR',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:vardiya112-alarm-${alarmInfo.isoDate}-${alarmInfo.shiftType}@vardiya112.local`,
    `DTSTAMP:${dtStamp}`,
    `DTSTART:${startLocal}`,
    `DTEND:${endLocal}`,
    `SUMMARY:⏰ ${alarmInfo.shiftLabel} (${alarmInfo.groupName})`,
    `DESCRIPTION:${alarmInfo.displayDate} tarihinde ${alarmInfo.shiftStartHHMM} vardiyası için cihaz alarmı (${alarmInfo.leadMinutes} dk önce: ${alarmInfo.alarmHHMM}).`,
    'STATUS:CONFIRMED',
    'BEGIN:VALARM',
    `TRIGGER:-PT${alarmInfo.leadMinutes}M`,
    'ACTION:DISPLAY',
    `DESCRIPTION:⏰ ${alarmInfo.shiftLabel} ${alarmInfo.leadMinutes} dk sonra başlıyor (${alarmInfo.shiftStartHHMM})`,
    'END:VALARM',
    'BEGIN:VALARM',
    `TRIGGER:-PT${alarmInfo.leadMinutes}M`,
    'ACTION:AUDIO',
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ];

  downloadICSFile(icsLines.join('\r\n'), `nobet_alarm_${alarmInfo.isoDate}.ics`);
  return { method: 'ios_ics', alarmHHMM: alarmInfo.alarmHHMM };
}

function formatICSDateUTC(date: Date): string {
  const y = date.getUTCFullYear();
  const m = format2(date.getUTCMonth() + 1);
  const d = format2(date.getUTCDate());
  const h = format2(date.getUTCHours());
  const min = format2(date.getUTCMinutes());
  const s = format2(date.getUTCSeconds());
  return `${y}${m}${d}T${h}${min}${s}Z`;
}

function formatICSDateLocal(date: Date): string {
  const y = date.getFullYear();
  const m = format2(date.getMonth() + 1);
  const d = format2(date.getDate());
  const h = format2(date.getHours());
  const min = format2(date.getMinutes());
  return `${y}${m}${d}T${h}${min}00`;
}

function downloadICSFile(icsContent: string, filename: string): void {
  const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 3000);
}

/**
 * Exports all of the personnel's shifts in the given month
 * as a native RFC-5545 `.ics` calendar file with embedded `VALARM` triggers so the phone's
 * native Calendar & Alarm system rings automatically even when offline or closed.
 */
export function exportMonthlyShiftsWithNativeAlarmICS(params: {
  year: number;
  month: number; // 0-indexed (0 = Jan)
  settings: AppSettings;
  refHistory: RefRecord[];
  notes: NoteItem[];
}): { eventCount: number; leadMinutes: number; monthLabel: string } {
  const { year, month, settings, refHistory, notes } = params;
  const leadMinutes =
    typeof settings.reminderMinutesBefore === 'number' && settings.reminderMinutesBefore > 0
      ? settings.reminderMinutesBefore
      : 30;

  const is24h = Boolean(settings.is24HourSystem);
  const dayStartStr = is24h ? settings.shift24Start || '08:00' : settings.dayStart || '09:00';
  const nightStartStr = settings.nightStart || '19:00';
  const monthLabel = `${TURKISH_MONTHS[month] || ''} ${year}`;

  if (!refHistory || refHistory.length === 0) {
    return { eventCount: 0, leadMinutes, monthLabel };
  }

  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const dtStamp = formatICSDateUTC(new Date());

  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Vardiya112//Aylik Nobet ve Cihaz Alarmi//TR',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:Nöbet Alarmı (${monthLabel})`,
  ];

  let eventCount = 0;

  for (let d = 1; d <= daysInMonth; d++) {
    const dateObj = new Date(year, month, d, 12, 0, 0, 0);
    const iso = toISODate(dateObj);
    const dayInfo = querySingleDayForGroup(iso, null, settings, refHistory, notes);

    if (!dayInfo.dayShift && !dayInfo.nightShift) {
      continue;
    }

    const isFull24 = is24h || (dayInfo.dayShift && dayInfo.nightShift);
    const isNight = !isFull24 && Boolean(dayInfo.nightShift);
    const code = isFull24 ? '24' : isNight ? 'AKSAM' : 'GUNDUZ';
    const startHHMM = isFull24
      ? is24h
        ? dayStartStr
        : settings.dayStart || '09:00'
      : isNight
      ? nightStartStr
      : dayStartStr;
    const parsedStart = parseHHMM(startHHMM) || { h: 9, m: 0 };
    const startDT = new Date(year, month, d, parsedStart.h, parsedStart.m, 0, 0);
    const durationHours = isFull24 ? 24 : 12;
    const endDT = new Date(startDT.getTime() + durationHours * 60 * 60 * 1000);
    const alarmDT = new Date(startDT.getTime() - leadMinutes * 60 * 1000);
    const alarmHHMM = `${format2(alarmDT.getHours())}:${format2(alarmDT.getMinutes())}`;

    const shiftLabel = isFull24
      ? '24 Saat Nöbeti'
      : isNight
      ? 'Gece Nöbeti'
      : 'Gündüz Nöbeti';
    const groupName = dayInfo.groupName || 'Grubunuz';

    lines.push(
      'BEGIN:VEVENT',
      `UID:vardiya112-shift-${iso}-${code}@vardiya112.local`,
      `DTSTAMP:${dtStamp}`,
      `DTSTART:${formatICSDateLocal(startDT)}`,
      `DTEND:${formatICSDateLocal(endDT)}`,
      `SUMMARY:🛡️ ${shiftLabel} (${groupName})`,
      `DESCRIPTION:${formatTurkishReadableDate(iso)} — ${shiftLabel} (${format2(parsedStart.h)}:${format2(parsedStart.m)}). Cihaz Alarmı: ${alarmHHMM} (${leadMinutes} dk önce).`,
      'STATUS:CONFIRMED',
      'BEGIN:VALARM',
      `TRIGGER:-PT${leadMinutes}M`,
      'ACTION:DISPLAY',
      `DESCRIPTION:⏰ ${shiftLabel} ${leadMinutes} dk sonra başlıyor (${format2(parsedStart.h)}:${format2(parsedStart.m)})`,
      'END:VALARM',
      'BEGIN:VALARM',
      `TRIGGER:-PT${leadMinutes}M`,
      'ACTION:AUDIO',
      'END:VALARM',
      'END:VEVENT'
    );
    eventCount++;
  }

  lines.push('END:VCALENDAR');

  if (eventCount > 0) {
    downloadICSFile(lines.join('\r\n'), `nobet_alarm_takvimi_${year}_${format2(month + 1)}.ics`);
  }

  return { eventCount, leadMinutes, monthLabel };
}
