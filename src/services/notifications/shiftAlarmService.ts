import { AppSettings, NoteItem, RefRecord } from '../../types';
import { isSamePersonNameTR, querySingleDayForGroup, toISODate } from '../../shiftEngine';
import {
  getNativePlugin,
  isCapacitorNative,
  openExternalSystemUrl,
} from '../platform/platformService';
import { saveOrShareFile } from '../files/fileService';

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

export interface PhoneAlarmSyncState {
  nativeScheduledCount: number;
  isNativeAvailable: boolean;
  lastNativeSyncAt?: string;
  lastClockSignature?: string;
  lastClockAlarmHHMM?: string;
  lastClockShiftDate?: string;
  lastClockMethod?: 'android_intent' | 'google_calendar' | 'ios_ics';
  lastClockSyncedAt?: string;
}

export const PHONE_ALARM_SYNC_EVENT = 'vardiya112-phone-alarm-sync-updated';
const PHONE_ALARM_STORAGE_KEY = 'vardiya112_phone_alarm_sync_v2';

const TURKISH_MONTHS = [
  'Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran',
  'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık',
];

const TURKISH_DAYS = [
  'Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi',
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

export function isAndroidDevice(): boolean {
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent || '' : '';
  return /Android/i.test(ua);
}

export function hasVardiyaNativeBridge(): boolean {
  if (typeof window === 'undefined') return false;
  const bridge = (
    window as unknown as {
      VardiyaNativeBridge?: { openExternalUrl?: (url: string) => void };
    }
  ).VardiyaNativeBridge;
  return Boolean(bridge && typeof bridge.openExternalUrl === 'function');
}

/**
 * Triggers native Android hardware vibration (permitted via VIBRATE in APK manifest)
 * and system browser Notification when permitted.
 */
export function triggerShiftAlarmFeedback(title: string, message: string): void {
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate([280, 130, 280, 130, 420]);
    } catch {
      // ignore vibration restrictions
    }
  }

  if (
    typeof window !== 'undefined' &&
    'Notification' in window &&
    Notification.permission === 'granted'
  ) {
    try {
      new Notification(title, {
        body: message,
        tag: `vardiya112-shift-${Date.now()}`,
      });
    } catch {
      // ignore notification constructor errors in restricted WebViews
    }
  }
}

/**
 * Builds a Google Calendar event template URL that opens natively in the Android
 * Google Calendar app via Intent.ACTION_VIEW with pre-filled shift time & alarm note.
 */
export function buildGoogleCalendarShiftUrl(alarmInfo: UpcomingShiftAlarmInfo): string {
  const durationHours = alarmInfo.shiftType === '24' ? 24 : 12;
  const endDT = new Date(alarmInfo.shiftStartDT.getTime() + durationHours * 60 * 60 * 1000);
  const startLocal = formatICSDateLocal(alarmInfo.shiftStartDT);
  const endLocal = formatICSDateLocal(endDT);
  const title = `Vardiya 112: ${alarmInfo.shiftLabel} (${alarmInfo.groupName})`;
  const details =
    `${alarmInfo.displayDate} — ${alarmInfo.shiftLabel} (${alarmInfo.shiftStartHHMM} - ${alarmInfo.shiftEndHHMM}).\n` +
    `Önerilen Hatırlatıcı / Alarm: ${alarmInfo.alarmHHMM} (${alarmInfo.leadMinutes} dk önce).`;

  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: title,
    dates: `${startLocal}/${endLocal}`,
    details,
    ctz: 'Europe/Istanbul',
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

export function formatTurkishReadableDate(isoDate: string): string {
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3) return isoDate;
  const dt = new Date(parts[0], parts[1] - 1, parts[2]);
  const dayName = TURKISH_DAYS[dt.getDay()] || '';
  const monthName = TURKISH_MONTHS[dt.getMonth()] || '';
  return `${parts[2]} ${monthName} ${dayName}`;
}

export function getShiftAlarmSignature(alarmInfo: UpcomingShiftAlarmInfo): string {
  return `${alarmInfo.isoDate}_${alarmInfo.shiftType}_${alarmInfo.alarmHHMM}_${alarmInfo.leadMinutes}`;
}

export function getPhoneAlarmSyncState(): PhoneAlarmSyncState {
  const fallback: PhoneAlarmSyncState = {
    nativeScheduledCount: 0,
    isNativeAvailable: false,
  };
  try {
    if (typeof window === 'undefined') return fallback;
    const raw = window.localStorage.getItem(PHONE_ALARM_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return {
      ...fallback,
      ...parsed,
    };
  } catch {
    return fallback;
  }
}

function savePhoneAlarmSyncState(patch: Partial<PhoneAlarmSyncState>): PhoneAlarmSyncState {
  const next: PhoneAlarmSyncState = {
    ...getPhoneAlarmSyncState(),
    ...patch,
  };
  try {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(PHONE_ALARM_STORAGE_KEY, JSON.stringify(next));
      window.dispatchEvent(new CustomEvent(PHONE_ALARM_SYNC_EVENT, { detail: next }));
    }
  } catch {
    // ignore storage errors
  }
  return next;
}

export function isShiftSyncedToPhoneAlarm(alarmInfo: UpcomingShiftAlarmInfo | null): boolean {
  if (!alarmInfo) return false;
  const state = getPhoneAlarmSyncState();
  return state.lastClockSignature === getShiftAlarmSignature(alarmInfo);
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
 * Automatically synchronizes upcoming shifts (next 30 days) with the phone's native
 * OS alarm/notification scheduler (Capacitor LocalNotifications) using the device's
 * own built-in alarm & notification sounds (zero in-app audio).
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
    savePhoneAlarmSyncState({
      isNativeAvailable: false,
      nativeScheduledCount: 0,
    });
    return { syncedCount: 0, isNativeAvailable: false };
  }

  try {
    if (typeof localNotifications.requestPermissions === 'function') {
      const perm = await localNotifications.requestPermissions();
      if (perm?.display && perm.display !== 'granted') {
        savePhoneAlarmSyncState({
          isNativeAvailable: true,
          nativeScheduledCount: 0,
        });
        return { syncedCount: 0, isNativeAvailable: true };
      }
    }

    if (typeof localNotifications.createChannel === 'function') {
      await localNotifications
        .createChannel({
          id: 'vardiya112_alarm_channel',
          name: 'Nöbet Alarmı ve Hatırlatıcı',
          description: 'Telefonun kendi alarm ve bildirim sesini kullanan vardiya hatırlatmaları',
          importance: 5,
          visibility: 1,
          vibration: true,
          lights: true,
        })
        .catch(() => {});
    }

    // Clear previously scheduled shift alarms (IDs 70000 - 70199)
    if (
      typeof localNotifications.getPending === 'function' &&
      typeof localNotifications.cancel === 'function'
    ) {
      const pending = await localNotifications.getPending();
      const existingShiftIds = (pending?.notifications || []).filter(
        (n) => n.id >= 70000 && n.id < 70200
      );
      if (existingShiftIds.length > 0) {
        await localNotifications.cancel({ notifications: existingShiftIds });
      }
    }

    const autoEnabled = settings.autoPhoneAlarmSync !== false;
    if (
      settings.appRoleMode === 'admin' ||
      !autoEnabled ||
      !refHistory ||
      refHistory.length === 0 ||
      !settings.reminderMinutesBefore ||
      settings.reminderMinutesBefore <= 0
    ) {
      savePhoneAlarmSyncState({
        isNativeAvailable: true,
        nativeScheduledCount: 0,
        lastNativeSyncAt: new Date().toISOString(),
      });
      return { syncedCount: 0, isNativeAvailable: true };
    }

    const now = new Date();
    const is24h = Boolean(settings.is24HourSystem);
    const dayStartStr = is24h ? settings.shift24Start || '08:00' : settings.dayStart || '09:00';
    const nightStartStr = settings.nightStart || '19:00';
    const leadMin = settings.reminderMinutesBefore;

    const toSchedule: Array<Record<string, unknown>> = [];
    let notifId = 70001;

    for (let offset = 0; offset <= 30; offset++) {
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
          title: `Nöbet Alarmı — ${shiftLabel}`,
          body: `${dayInfo.groupName || 'Grubunuz'} vardiyanız ${leadMin} dk sonra (${format2(parsed.h)}:${format2(parsed.m)}) başlayacak.`,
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

    savePhoneAlarmSyncState({
      isNativeAvailable: true,
      nativeScheduledCount: toSchedule.length,
      lastNativeSyncAt: new Date().toISOString(),
    });

    return { syncedCount: toSchedule.length, isNativeAvailable: true };
  } catch {
    return { syncedCount: 0, isNativeAvailable: true };
  }
}

/**
 * Integrates the upcoming shift directly with the phone's native Clock / Alarm system:
 * - Android: launches `android.intent.action.SET_ALARM` so the phone's built-in Clock app
 *   registers the alarm with the phone's own ringtone and vibration.
 * - iOS / Desktop: exports a native RFC-5545 `.ics` event with embedded `VALARM` triggers
 *   so the device's native Calendar/Alarm system alerts automatically even offline or closed.
 */
export function openDeviceNativeAlarmClock(alarmInfo: UpcomingShiftAlarmInfo): {
  method: 'android_intent' | 'google_calendar' | 'ios_ics';
  alarmHHMM: string;
} {
  const message = `Vardiya 112: ${alarmInfo.shiftLabel} (${alarmInfo.shiftStartHHMM})`;
  const signature = getShiftAlarmSignature(alarmInfo);
  const googleCalUrl = buildGoogleCalendarShiftUrl(alarmInfo);

  // Inside our Android WebView APK shell, `intent://` links are not parsed by MainActivity
  // (it uses Uri.parse + ACTION_VIEW), whereas HTTPS Google Calendar opens the real native
  // Calendar app immediately so the user can save a real OS alarm/reminder in 1 tap.
  if (hasVardiyaNativeBridge() || (isCapacitorNative() && isAndroidDevice())) {
    void openExternalSystemUrl(googleCalUrl);

    savePhoneAlarmSyncState({
      lastClockSignature: signature,
      lastClockAlarmHHMM: alarmInfo.alarmHHMM,
      lastClockShiftDate: alarmInfo.isoDate,
      lastClockMethod: 'google_calendar',
      lastClockSyncedAt: new Date().toISOString(),
    });

    return { method: 'google_calendar', alarmHHMM: alarmInfo.alarmHHMM };
  }

  if (isAndroidDevice()) {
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

      savePhoneAlarmSyncState({
        lastClockSignature: signature,
        lastClockAlarmHHMM: alarmInfo.alarmHHMM,
        lastClockShiftDate: alarmInfo.isoDate,
        lastClockMethod: 'android_intent',
        lastClockSyncedAt: new Date().toISOString(),
      });

      return { method: 'android_intent', alarmHHMM: alarmInfo.alarmHHMM };
    } catch {
      // fall through to ICS alarm file
    }
  }

  // On iOS / Desktop (or if Android intent is unavailable), trigger a single-event ICS with native VALARM
  const dtStamp = formatICSDateUTC(new Date());
  const startLocal = formatICSDateLocal(alarmInfo.shiftStartDT);
  const durationHours = alarmInfo.shiftType === '24' ? 24 : 12;
  const endDT = new Date(alarmInfo.shiftStartDT.getTime() + durationHours * 60 * 60 * 1000);
  const endLocal = formatICSDateLocal(endDT);

  const icsLines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Vardiya112//Telefon Alarm Sistemi//TR',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:vardiya112-alarm-${alarmInfo.isoDate}-${alarmInfo.shiftType}@vardiya112.local`,
    `DTSTAMP:${dtStamp}`,
    `DTSTART:${startLocal}`,
    `DTEND:${endLocal}`,
    `SUMMARY:${alarmInfo.shiftLabel} (${alarmInfo.groupName})`,
    `DESCRIPTION:${alarmInfo.displayDate} tarihinde ${alarmInfo.shiftStartHHMM} vardiyası için telefon alarmı (${alarmInfo.leadMinutes} dk önce: ${alarmInfo.alarmHHMM}).`,
    'STATUS:CONFIRMED',
    'BEGIN:VALARM',
    `TRIGGER:-PT${alarmInfo.leadMinutes}M`,
    'ACTION:DISPLAY',
    `DESCRIPTION:${alarmInfo.shiftLabel} ${alarmInfo.leadMinutes} dk sonra başlıyor (${alarmInfo.shiftStartHHMM})`,
    'END:VALARM',
    'BEGIN:VALARM',
    `TRIGGER:-PT${alarmInfo.leadMinutes}M`,
    'ACTION:AUDIO',
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ];

  downloadICSFile(icsLines.join('\r\n'), `nobet_alarm_${alarmInfo.isoDate}.ics`, {
    title: `${alarmInfo.displayDate} Nöbet Alarmı`,
    summaryText: message,
    googleCalendarUrl: googleCalUrl,
  });

  savePhoneAlarmSyncState({
    lastClockSignature: signature,
    lastClockAlarmHHMM: alarmInfo.alarmHHMM,
    lastClockShiftDate: alarmInfo.isoDate,
    lastClockMethod: 'ios_ics',
    lastClockSyncedAt: new Date().toISOString(),
  });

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

function downloadICSFile(
  icsContent: string,
  filename: string,
  meta?: {
    title?: string;
    summaryText?: string;
    googleCalendarUrl?: string;
  }
): void {
  if (isCapacitorNative()) {
    void saveOrShareFile({
      fileName: filename,
      mimeType: 'text/calendar',
      textContent: icsContent,
      mode: 'download',
      title: meta?.title || 'Aylık Nöbet Takvimi ve Alarmı (.ICS)',
      text: meta?.summaryText || 'Telefon takvimine aktarılabilir nöbet alarm dosyası',
      dialogTitle: 'Nöbet Takvimini Kaydet / Paylaş',
      externalActionUrl: meta?.googleCalendarUrl,
      externalActionLabel: 'Sıradaki Nöbeti Google Takvimde Aç',
    });
    return;
  }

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
 * Exports all of the personnel's shifts in the given month as a native RFC-5545 `.ics`
 * calendar file with embedded `VALARM` triggers so the phone's native Calendar & Alarm
 * system alerts automatically even when offline or closed.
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
    'PRODID:-//Vardiya112//Aylik Nobet ve Telefon Alarmi//TR',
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
      `SUMMARY:${shiftLabel} (${groupName})`,
      `DESCRIPTION:${formatTurkishReadableDate(iso)} — ${shiftLabel} (${format2(parsedStart.h)}:${format2(parsedStart.m)}). Telefon Alarmı: ${alarmHHMM} (${leadMinutes} dk önce).`,
      'STATUS:CONFIRMED',
      'BEGIN:VALARM',
      `TRIGGER:-PT${leadMinutes}M`,
      'ACTION:DISPLAY',
      `DESCRIPTION:${shiftLabel} ${leadMinutes} dk sonra başlıyor (${format2(parsedStart.h)}:${format2(parsedStart.m)})`,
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
    const nextUpcoming = findNextUpcomingShiftForUser(settings, refHistory, notes);
    downloadICSFile(lines.join('\r\n'), `nobet_alarm_takvimi_${year}_${format2(month + 1)}.ics`, {
      title: `${monthLabel} Nöbet Takvimi (${eventCount} Nöbet)`,
      summaryText: `${monthLabel} dönemine ait ${eventCount} nöbet (${leadMinutes} dk önce hatırlatıcılı).`,
      googleCalendarUrl: nextUpcoming ? buildGoogleCalendarShiftUrl(nextUpcoming) : undefined,
    });
  }

  return { eventCount, leadMinutes, monthLabel };
}

// ---------------------------------------------------------------------------
// Akşam önü hatırlatması ve pazar akşamı haftalık özet
// Bildirim kimlikleri 70200 - 70299 aralığında tutulur (nöbet alarmı 70000 - 70199).
// ---------------------------------------------------------------------------

const EVENING_ID_START = 70200;
const EVENING_ID_END = 70300;

const SHORT_TURKISH_DAYS = ['Paz', 'Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt'];

export interface EveningReminderPlanItem {
  id: number;
  at: Date;
  kind: 'evening' | 'weekly';
  title: string;
  body: string;
}

interface MyShiftOnDate {
  label: 'Sabah' | 'Gece' | '24 Saat';
  startHHMM: string;
}

function isMyLeaveNoteOnDate(note: NoteItem, iso: string, activeWorker: string): boolean {
  if (note.date !== iso) return false;
  if (note.type !== 'İzin / Rapor' && note.type !== 'Nöbet Boşa Çıkarma') return false;
  if (!note.swapMyPerson) return true;
  return Boolean(activeWorker) && isSamePersonNameTR(note.swapMyPerson, activeWorker);
}

function getMyShiftOnDate(
  iso: string,
  settings: AppSettings,
  refHistory: RefRecord[],
  notes: NoteItem[]
): MyShiftOnDate | null {
  const activeWorker = (settings.activeWorkerName || '').trim();
  if (notes.some((n) => isMyLeaveNoteOnDate(n, iso, activeWorker))) return null;

  const info = querySingleDayForGroup(iso, null, settings, refHistory, notes);
  if (!info.dayShift && !info.nightShift) return null;

  const is24h = Boolean(settings.is24HourSystem);
  if (is24h || (info.dayShift && info.nightShift)) {
    return {
      label: '24 Saat',
      startHHMM: is24h ? settings.shift24Start || '08:00' : settings.dayStart || '09:00',
    };
  }
  if (info.dayShift) {
    return { label: 'Sabah', startHHMM: settings.dayStart || '09:00' };
  }
  return { label: 'Gece', startHHMM: settings.nightStart || '19:00' };
}

/**
 * Önümüzdeki günler için akşam önü hatırlatmalarını ve pazar özetlerini hesaplar.
 * Pazar akşamı haftalık özet açıksa, o akşamın hatırlatması özetin içine katılır.
 */
export function buildEveningReminderPlan(
  settings: AppSettings,
  refHistory: RefRecord[],
  notes: NoteItem[],
  prefs: { enabled: boolean; time: string; weeklySummary: boolean },
  now: Date = new Date(),
  days = 30
): EveningReminderPlanItem[] {
  if (settings.appRoleMode === 'admin') return [];
  if (!refHistory || refHistory.length === 0) return [];
  if (!prefs.enabled && !prefs.weeklySummary) return [];

  const parsed = parseHHMM(prefs.time) || { h: 20, m: 0 };
  const shiftCache = new Map<string, MyShiftOnDate | null>();
  const shiftFor = (dt: Date): MyShiftOnDate | null => {
    const iso = toISODate(dt);
    if (!shiftCache.has(iso)) {
      shiftCache.set(iso, getMyShiftOnDate(iso, settings, refHistory, notes));
    }
    return shiftCache.get(iso) ?? null;
  };

  const plan: EveningReminderPlanItem[] = [];
  let nextId = EVENING_ID_START;

  for (let offset = 0; offset < days && nextId < EVENING_ID_END; offset++) {
    const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset, 12, 0, 0, 0);
    const at = new Date(day.getFullYear(), day.getMonth(), day.getDate(), parsed.h, parsed.m, 0, 0);
    if (at.getTime() <= now.getTime() + 15 * 1000) continue;

    const tomorrow = new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1, 12, 0, 0, 0);
    const tomorrowShift = shiftFor(tomorrow);
    const isSunday = day.getDay() === 0;

    if (isSunday && prefs.weeklySummary) {
      const weekParts: string[] = [];
      for (let i = 1; i <= 7; i++) {
        const wd = new Date(day.getFullYear(), day.getMonth(), day.getDate() + i, 12, 0, 0, 0);
        const sh = shiftFor(wd);
        if (sh) weekParts.push(`${SHORT_TURKISH_DAYS[wd.getDay()]} ${sh.label}`);
      }
      const lines: string[] = [];
      if (prefs.enabled && tomorrowShift) {
        lines.push(`Yarın ${tomorrowShift.label.toLocaleLowerCase('tr-TR')} nöbetin var, başlangıç ${tomorrowShift.startHHMM}.`);
      }
      lines.push(
        weekParts.length > 0
          ? `Gelecek hafta ${weekParts.length} nöbet: ${weekParts.join(', ')}.`
          : 'Gelecek hafta nöbetin görünmüyor.'
      );
      plan.push({
        id: nextId++,
        at,
        kind: 'weekly',
        title: 'Haftanın nöbetleri',
        body: lines.join(' '),
      });
      continue;
    }

    if (prefs.enabled && tomorrowShift) {
      plan.push({
        id: nextId++,
        at,
        kind: 'evening',
        title: `Yarın ${tomorrowShift.label.toLocaleLowerCase('tr-TR')} nöbetin var`,
        body: `${formatTurkishReadableDate(toISODate(tomorrow))} · ${tomorrowShift.label} nöbeti, başlangıç ${tomorrowShift.startHHMM}.`,
      });
    }
  }

  return plan;
}

/**
 * Akşam önü hatırlatmalarını telefonun kendi bildirim sistemine kurar.
 * Önce bu aralıktaki eski bildirimleri siler, sonra yeni planı kurar.
 */
export async function syncEveningReminderNotifications(
  settings: AppSettings,
  refHistory: RefRecord[],
  notes: NoteItem[],
  prefs: { enabled: boolean; time: string; weeklySummary: boolean }
): Promise<{ scheduledCount: number; isNativeAvailable: boolean }> {
  const localNotifications = getNativePlugin<{
    requestPermissions?: () => Promise<{ display?: string }>;
    createChannel?: (channel: Record<string, unknown>) => Promise<void>;
    getPending?: () => Promise<{ notifications?: Array<{ id: number }> }>;
    cancel?: (opts: { notifications: Array<{ id: number }> }) => Promise<void>;
    schedule?: (opts: { notifications: Array<Record<string, unknown>> }) => Promise<void>;
  }>('LocalNotifications');

  if (!localNotifications || typeof localNotifications.schedule !== 'function') {
    return { scheduledCount: 0, isNativeAvailable: false };
  }

  try {
    if (
      typeof localNotifications.getPending === 'function' &&
      typeof localNotifications.cancel === 'function'
    ) {
      const pending = await localNotifications.getPending();
      const existing = (pending?.notifications || []).filter(
        (n) => n.id >= EVENING_ID_START && n.id < EVENING_ID_END
      );
      if (existing.length > 0) {
        await localNotifications.cancel({ notifications: existing });
      }
    }

    const plan = buildEveningReminderPlan(settings, refHistory, notes, prefs);
    if (plan.length === 0) {
      return { scheduledCount: 0, isNativeAvailable: true };
    }

    if (typeof localNotifications.requestPermissions === 'function') {
      const perm = await localNotifications.requestPermissions();
      if (perm?.display && perm.display !== 'granted') {
        return { scheduledCount: 0, isNativeAvailable: true };
      }
    }

    if (typeof localNotifications.createChannel === 'function') {
      await localNotifications
        .createChannel({
          id: 'vardiya112_evening_channel',
          name: 'Akşam Önü Hatırlatması',
          description: 'Ertesi gün nöbetin varsa akşam haber verir, pazar akşamı haftanın özetini gönderir',
          importance: 3,
          visibility: 1,
          vibration: true,
        })
        .catch(() => {});
    }

    await localNotifications.schedule({
      notifications: plan.map((item) => ({
        id: item.id,
        title: item.title,
        body: item.body,
        channelId: 'vardiya112_evening_channel',
        schedule: { at: item.at, allowWhileIdle: true },
      })),
    });

    return { scheduledCount: plan.length, isNativeAvailable: true };
  } catch {
    return { scheduledCount: 0, isNativeAvailable: true };
  }
}
