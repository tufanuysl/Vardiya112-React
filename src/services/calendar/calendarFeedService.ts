/**
 * Kendini güncelleyen takvim linki (abonelik akışı).
 *
 * Uygulama, kişinin nöbetlerinden bir .ics dosyası üretir ve sunucuya yükler.
 * Sunucu bunu gizli bir adreste yayınlar; Google Takvim gibi uygulamalar bu adrese
 * abone olur ve belirli aralıklarla kendisi yeniler. Uygulama her açıldığında
 * veya nöbet bilgisi değiştiğinde dosya yeniden yüklenir.
 */
import type { AppSettings, NoteItem, RefRecord } from '../../types';
import { isSamePersonNameTR, querySingleDayForGroup, toISODate } from '../../shiftEngine';
import { ApiError, apiRequest, toAbsoluteApiUrl } from '../api/apiClient';
import { API_ENDPOINTS } from '../../config/appConfig';
import { auth } from '../../firebase';

export const CALENDAR_FEED_CHANGED_EVENT = 'vardiya112-calendar-feed-changed';
// Hesaba bağlıdır: aynı telefonda giren başka biri için kendiliğinden link açılmaz.
const storageKey = () => `vardiya112.calendarFeed.v1:${auth.currentUser?.uid || 'local'}`;

export interface CalendarFeedState {
  enabled: boolean;
  token: string | null;
  lastHash: string | null;
  lastPublishedAt: string | null;
}

const EMPTY_STATE: CalendarFeedState = {
  enabled: false,
  token: null,
  lastHash: null,
  lastPublishedAt: null,
};

export function getCalendarFeedState(): CalendarFeedState {
  try {
    if (typeof localStorage === 'undefined') return { ...EMPTY_STATE };
    const raw = localStorage.getItem(storageKey());
    if (!raw) return { ...EMPTY_STATE };
    const parsed = JSON.parse(raw) as Partial<CalendarFeedState>;
    return {
      enabled: parsed.enabled === true,
      token: typeof parsed.token === 'string' && /^[a-f0-9]{64}$/.test(parsed.token) ? parsed.token : null,
      lastHash: typeof parsed.lastHash === 'string' ? parsed.lastHash : null,
      lastPublishedAt: typeof parsed.lastPublishedAt === 'string' ? parsed.lastPublishedAt : null,
    };
  } catch {
    return { ...EMPTY_STATE };
  }
}

function saveCalendarFeedState(state: CalendarFeedState): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(storageKey(), JSON.stringify(state));
    }
  } catch {
    // ignore
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(CALENDAR_FEED_CHANGED_EVENT));
  }
}

export function getCalendarFeedUrl(token: string): string {
  return toAbsoluteApiUrl(`${API_ENDPOINTS.CALENDAR_FEED}/${token}.ics`);
}

/** Aile için sade "nöbetteyim" sayfası; takvim linkiyle aynı gizli kimliği kullanır. */
export function getFamilyStatusUrl(token: string): string {
  return toAbsoluteApiUrl(`${API_ENDPOINTS.CALENDAR_FEED.replace(/\/feed$/, '/status')}/${token}`);
}

/** Google Takvim'in "URL ile ekle" sayfasını bu linkle açar. */
export function getGoogleCalendarSubscribeUrl(token: string): string {
  const webcal = getCalendarFeedUrl(token).replace(/^https?:\/\//i, 'webcal://');
  return `https://calendar.google.com/calendar/r?cid=${encodeURIComponent(webcal)}`;
}

// ---------------------------------------------------------------------------
// ICS üretimi
// ---------------------------------------------------------------------------

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function toICSUtc(date: Date): string {
  return (
    `${date.getUTCFullYear()}${pad2(date.getUTCMonth() + 1)}${pad2(date.getUTCDate())}` +
    `T${pad2(date.getUTCHours())}${pad2(date.getUTCMinutes())}${pad2(date.getUTCSeconds())}Z`
  );
}

function toICSDate(date: Date): string {
  return `${date.getFullYear()}${pad2(date.getMonth() + 1)}${pad2(date.getDate())}`;
}

function escapeICSText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n');
}

function parseHHMM(hhmm: string | undefined, fallback: string): { h: number; m: number } {
  const src = hhmm && /^\d{1,2}:\d{2}$/.test(hhmm) ? hhmm : fallback;
  const [h, m] = src.split(':').map((v) => parseInt(v, 10));
  return { h: Number.isFinite(h) ? h : 0, m: Number.isFinite(m) ? m : 0 };
}

function atTime(day: Date, t: { h: number; m: number }): Date {
  return new Date(day.getFullYear(), day.getMonth(), day.getDate(), t.h, t.m, 0, 0);
}

function isMyLeaveNoteOnDate(note: NoteItem, iso: string, activeWorker: string): boolean {
  if (note.date !== iso) return false;
  if (note.type !== 'İzin / Rapor' && note.type !== 'Nöbet Boşa Çıkarma') return false;
  if (!note.swapMyPerson) return true;
  return Boolean(activeWorker) && isSamePersonNameTR(note.swapMyPerson, activeWorker);
}

/** Raporlu olmak sağlık verisidir (KVKK m.6); linki açabilen herkesin göreceği takvime yazılmaz. */
const leaveLabel = (note: NoteItem): string =>
  note.type === 'Nöbet Boşa Çıkarma' ? 'Nöbet yok' : 'İzinli';

/**
 * Bugünden geriye `daysBack`, ileriye `daysAhead` gün için kişinin nöbetlerini
 * ve izin günlerini içeren takvim dosyasını üretir.
 */
export function buildShiftFeedICS(
  settings: AppSettings,
  refHistory: RefRecord[],
  notes: NoteItem[],
  options: { now?: Date; daysBack?: number; daysAhead?: number } = {}
): { ics: string; eventCount: number } {
  const now = options.now || new Date();
  const daysBack = options.daysBack ?? 31;
  const daysAhead = options.daysAhead ?? 184;
  const activeWorker = (settings.activeWorkerName || '').trim();
  const is24h = Boolean(settings.is24HourSystem);

  const dayStart = parseHHMM(is24h ? settings.shift24Start : settings.dayStart, is24h ? '08:00' : '09:00');
  const dayEnd = parseHHMM(settings.dayEnd, '19:00');
  const nightStart = parseHHMM(settings.nightStart, '19:00');
  const nightEnd = parseHHMM(settings.nightEnd, '09:00');
  const plainDayStart = parseHHMM(settings.dayStart, '09:00');

  // Takvimdeki gün sırası sabit kalsın diye DTSTAMP günün başına sabitlenir.
  const stamp = toICSUtc(new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0));

  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Vardiya112//Nobet Takvimi Aboneligi//TR',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'X-WR-CALNAME:Vardiya112 Nöbetlerim',
    'X-WR-TIMEZONE:Europe/Istanbul',
    'REFRESH-INTERVAL;VALUE=DURATION:PT6H',
    'X-PUBLISHED-TTL:PT6H',
  ];

  let eventCount = 0;
  if (refHistory && refHistory.length > 0) {
    for (let offset = -daysBack; offset <= daysAhead; offset++) {
      const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset, 12, 0, 0, 0);
      const iso = toISODate(day);

      const leave = notes.find((n) => isMyLeaveNoteOnDate(n, iso, activeWorker));
      if (leave) {
        const next = new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1, 12, 0, 0, 0);
        lines.push(
          'BEGIN:VEVENT',
          `UID:vardiya112-feed-${iso}-izin@vardiya112.app`,
          `DTSTAMP:${stamp}`,
          `DTSTART;VALUE=DATE:${toICSDate(day)}`,
          `DTEND;VALUE=DATE:${toICSDate(next)}`,
          `SUMMARY:${escapeICSText(leaveLabel(leave))}`,
          'TRANSP:TRANSPARENT',
          'END:VEVENT'
        );
        eventCount++;
        continue;
      }

      const info = querySingleDayForGroup(iso, null, settings, refHistory, notes);
      if (!info.dayShift && !info.nightShift) continue;

      let label: string;
      let start: Date;
      let end: Date;
      if (is24h || (info.dayShift && info.nightShift)) {
        label = '24 Saat Nöbet';
        start = atTime(day, is24h ? dayStart : plainDayStart);
        end = new Date(start.getTime() + 24 * 60 * 60 * 1000);
      } else if (info.dayShift) {
        label = 'Sabah Nöbeti';
        start = atTime(day, dayStart);
        end = atTime(day, dayEnd);
      } else {
        label = 'Gece Nöbeti';
        start = atTime(day, nightStart);
        end = atTime(day, nightEnd);
      }
      if (end.getTime() <= start.getTime()) {
        end = new Date(end.getTime() + 24 * 60 * 60 * 1000);
      }

      const groupName = info.groupName || '';
      lines.push(
        'BEGIN:VEVENT',
        `UID:vardiya112-feed-${iso}-${label.split(' ')[0].toLocaleLowerCase('tr-TR')}@vardiya112.app`,
        `DTSTAMP:${stamp}`,
        `DTSTART:${toICSUtc(start)}`,
        `DTEND:${toICSUtc(end)}`,
        `SUMMARY:${escapeICSText(groupName ? `${label} · ${groupName}` : label)}`,
        'DESCRIPTION:Vardiya112 tarafından otomatik güncellenir.',
        'STATUS:CONFIRMED',
        'END:VEVENT'
      );
      eventCount++;
    }
  }

  lines.push('END:VCALENDAR');
  return { ics: lines.join('\r\n'), eventCount };
}

function hashText(text: string): string {
  let h1 = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h1 ^= text.charCodeAt(i);
    h1 = Math.imul(h1, 0x01000193);
  }
  return `${(h1 >>> 0).toString(16)}-${text.length}`;
}

// ---------------------------------------------------------------------------
// Sunucu ile eşitleme
// ---------------------------------------------------------------------------

/** Sunucudaki link, bu cihazın bildiği linkten farklı (başka cihazdan yenilendi ya da kapatıldı). */
class CalendarFeedChangedError extends Error {}

async function uploadFeed(ics: string, rotate: boolean, expectedToken?: string): Promise<string> {
  const res = await apiRequest<{ token?: string }>(API_ENDPOINTS.CALENDAR_FEED, {
    method: 'POST',
    body: expectedToken ? { icsContent: ics, rotate, expectedToken } : { icsContent: ics, rotate },
    headers: { 'Content-Type': 'application/json' },
  }).catch((err: unknown) => {
    // Eski sunucu bu adresi tanımaz: 404 ya da takvim yerine uygulama sayfası (200) döner.
    if (err instanceof ApiError && (err.code === 'NOT_FOUND' || err.status === 200)) {
      throw new Error('Takvim linki sunucuda henüz açılmamış. Yönetici sunucuyu güncelleyince çalışır; o zamana kadar üstteki düğmeyle ekleyebilirsin.');
    }
    if (err instanceof ApiError && err.status === 409) {
      throw new CalendarFeedChangedError('Takvim linki başka bir cihazdan yenilendi ya da kapatıldı.');
    }
    throw err;
  });
  if (!res.token || !/^[a-f0-9]{64}$/.test(res.token)) {
    throw new Error('Takvim linki oluşturulamadı.');
  }
  return res.token;
}

/** Linki açar (yoksa oluşturur) ve güncel takvimi yükler. */
export async function enableCalendarFeed(
  settings: AppSettings,
  refHistory: RefRecord[],
  notes: NoteItem[]
): Promise<CalendarFeedState> {
  const { ics } = buildShiftFeedICS(settings, refHistory, notes);
  const token = await uploadFeed(ics, false);
  const next: CalendarFeedState = {
    enabled: true,
    token,
    lastHash: hashText(ics),
    lastPublishedAt: new Date().toISOString(),
  };
  saveCalendarFeedState(next);
  return next;
}

/** Eski linki geçersiz kılar, yenisini üretir. */
export async function rotateCalendarFeed(
  settings: AppSettings,
  refHistory: RefRecord[],
  notes: NoteItem[]
): Promise<CalendarFeedState> {
  const { ics } = buildShiftFeedICS(settings, refHistory, notes);
  const token = await uploadFeed(ics, true);
  const next: CalendarFeedState = {
    enabled: true,
    token,
    lastHash: hashText(ics),
    lastPublishedAt: new Date().toISOString(),
  };
  saveCalendarFeedState(next);
  return next;
}

/** Linki kapatır; sunucudaki dosya silinir ve eski adres çalışmaz. */
export async function disableCalendarFeed(): Promise<void> {
  await apiRequest<{ ok?: boolean }>(`${API_ENDPOINTS.CALENDAR_FEED}/disable`, {
    method: 'POST',
    body: {},
    headers: { 'Content-Type': 'application/json' },
  });
  saveCalendarFeedState({ ...EMPTY_STATE });
}

/**
 * Link açıksa ve takvim değiştiyse (ya da son yüklemeden bu yana 24 saat geçtiyse)
 * sessizce yeniden yükler. Hata olursa bir sonraki açılışta tekrar dener.
 */
export async function refreshCalendarFeedIfNeeded(
  settings: AppSettings,
  refHistory: RefRecord[],
  notes: NoteItem[]
): Promise<boolean> {
  const state = getCalendarFeedState();
  if (!state.enabled || !state.token) return false;
  if (settings.appRoleMode === 'admin') return false;
  if (!refHistory || refHistory.length === 0) return false;

  const { ics } = buildShiftFeedICS(settings, refHistory, notes);
  const hash = hashText(ics);
  const lastAt = state.lastPublishedAt ? Date.parse(state.lastPublishedAt) : 0;
  const stale = !lastAt || Date.now() - lastAt > 24 * 60 * 60 * 1000;
  if (hash === state.lastHash && !stale) return false;

  try {
    const token = await uploadFeed(ics, false, state.token);
    if (getCalendarFeedState().token !== state.token) return false;
    saveCalendarFeedState({
      enabled: true,
      token,
      lastHash: hash,
      lastPublishedAt: new Date().toISOString(),
    });
    return true;
  } catch (err) {
    // Link başka cihazdan yenilendi ya da kapatıldı: bu cihaz eski linki yeniden açmaz, kendi kaydını bırakır.
    // Yanıt beklerken kişi bu cihazda linki yenilediyse yeni linkin kaydına dokunulmaz.
    if (err instanceof CalendarFeedChangedError && getCalendarFeedState().token === state.token) {
      saveCalendarFeedState({ ...EMPTY_STATE });
    }
    return false;
  }
}
