/**
 * Aile için sade "nöbetteyim" sayfası.
 * Kişinin takvim linkindeki (.ics) nöbetlerden şu anki durumu ve sıradaki nöbeti çıkarır, giriş istemeyen
 * tek bir sayfa olarak gösterir. Sunucu bu sayfayı takvim linkiyle aynı gizli kimlikle verir.
 * Sayfada başka personelin adı ya da grup adı yazmaz; izin türü yazmaz, yalnız "izinli" der.
 */

export interface FeedEvent {
  start: Date;
  end: Date;
  summary: string;
  allDay: boolean;
}

const unfold = (ics: string) => ics.replace(/\r\n[ \t]/g, '').replace(/\n[ \t]/g, '');

const parseICSDate = (value: string): { date: Date; allDay: boolean } | null => {
  const v = value.trim();
  let m = v.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z$/);
  if (m) return { date: new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6])), allDay: false };
  m = v.match(/^(\d{4})(\d{2})(\d{2})$/);
  // Tüm gün kayıtları Türkiye saatiyle gece yarısı başlar (UTC+3).
  if (m) return { date: new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], -3, 0, 0)), allDay: true };
  return null;
};

export const parseFeedEvents = (ics: string): FeedEvent[] => {
  const out: FeedEvent[] = [];
  const blocks = unfold(ics).split('BEGIN:VEVENT').slice(1);
  for (const raw of blocks) {
    const body = raw.split('END:VEVENT')[0];
    let start: ReturnType<typeof parseICSDate> = null;
    let end: ReturnType<typeof parseICSDate> = null;
    let summary = '';
    for (const line of body.split(/\r?\n/)) {
      const idx = line.indexOf(':');
      if (idx < 0) continue;
      const key = line.slice(0, idx).split(';')[0].toUpperCase();
      const val = line.slice(idx + 1);
      if (key === 'DTSTART') start = parseICSDate(val);
      else if (key === 'DTEND') end = parseICSDate(val);
      else if (key === 'SUMMARY') summary = val.replace(/\\,/g, ',').replace(/\\;/g, ';').replace(/\\n/gi, ' ').replace(/\\\\/g, '\\');
    }
    if (start && end && end.date.getTime() > start.date.getTime()) {
      out.push({ start: start.date, end: end.date, summary, allDay: start.allDay });
    }
  }
  return out.sort((a, b) => a.start.getTime() - b.start.getTime());
};

export type FamilyState = 'on-duty' | 'on-leave' | 'off';

export interface FamilyStatus {
  state: FamilyState;
  /** Şu anki nöbet (state on-duty) */
  current: FeedEvent | null;
  /** Sıradaki nöbet */
  next: FeedEvent | null;
}

/** Yalnız nöbet adını bırakır ("Gece Nöbeti · 2. Grup" -> "Gece nöbeti"). */
export const shiftLabelOf = (e: FeedEvent): string => {
  const base = (e.summary.split('·')[0] || '').trim() || 'Nöbet';
  return base.charAt(0) + base.slice(1).toLocaleLowerCase('tr-TR');
};

export const computeFamilyStatus = (events: FeedEvent[], now: Date): FamilyStatus => {
  const t = now.getTime();
  const shifts = events.filter((e) => !e.allDay);
  const current = shifts.find((e) => e.start.getTime() <= t && t < e.end.getTime()) || null;
  const next = shifts.find((e) => e.start.getTime() > t) || null;
  if (current) return { state: 'on-duty', current, next };
  const leave = events.some((e) => e.allDay && e.start.getTime() <= t && t < e.end.getTime());
  return { state: leave ? 'on-leave' : 'off', current: null, next };
};

const TZ = 'Europe/Istanbul';
const fmtTime = (d: Date) => new Intl.DateTimeFormat('tr-TR', { timeZone: TZ, hour: '2-digit', minute: '2-digit' }).format(d);
const fmtDay = (d: Date) =>
  new Intl.DateTimeFormat('tr-TR', { timeZone: TZ, day: 'numeric', month: 'long', weekday: 'long' }).format(d);
const dayKey = (d: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(d);

/** "bugün", "yarın" ya da "5 Ocak Pazartesi" */
export const relativeDay = (d: Date, now: Date): string => {
  const k = dayKey(d);
  if (k === dayKey(now)) return 'bugün';
  if (k === dayKey(new Date(now.getTime() + 86400000))) return 'yarın';
  return fmtDay(d);
};

export const describeFamilyStatus = (s: FamilyStatus, now: Date): { headline: string; detail: string } => {
  const nextLine = s.next
    ? `Sıradaki nöbet ${relativeDay(s.next.start, now)} ${fmtTime(s.next.start)}-${fmtTime(s.next.end)} (${shiftLabelOf(s.next).toLocaleLowerCase('tr-TR')}).`
    : 'Önümüzdeki günlerde görünen nöbet yok.';
  if (s.state === 'on-duty' && s.current) {
    return {
      headline: 'Şu an nöbette',
      detail: `Nöbet ${relativeDay(s.current.end, now)} ${fmtTime(s.current.end)}'da bitiyor. ${nextLine}`,
    };
  }
  if (s.state === 'on-leave') return { headline: 'Bugün izinli', detail: nextLine };
  return { headline: 'Şu an nöbette değil', detail: nextLine };
};

const esc = (v: string) =>
  v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

export const renderFamilyStatusHtml = (s: FamilyStatus, now: Date): string => {
  const { headline, detail } = describeFamilyStatus(s, now);
  const color = s.state === 'on-duty' ? '#e11d48' : s.state === 'on-leave' ? '#7c3aed' : '#059669';
  return `<!DOCTYPE html>
<html lang="tr"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow">
<meta http-equiv="refresh" content="300">
<title>Nöbet durumu</title>
<style>
body{margin:0;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;background:#f8fafc;color:#0f172a;display:flex;min-height:100vh;align-items:center;justify-content:center}
main{max-width:420px;margin:24px;padding:28px;border-radius:22px;background:#fff;box-shadow:0 6px 24px rgba(15,23,42,.08)}
.dot{display:inline-block;width:14px;height:14px;border-radius:50%;background:${color};margin-right:10px;vertical-align:middle}
h1{font-size:28px;margin:0 0 12px;line-height:1.2}
p{font-size:17px;line-height:1.5;margin:0 0 10px}
small{display:block;margin-top:18px;color:#64748b;font-size:13px}
@media (prefers-color-scheme:dark){body{background:#0b0f19;color:#e2e8f0}main{background:#131722;box-shadow:none}small{color:#94a3b8}}
</style></head>
<body><main>
<h1><span class="dot"></span>${esc(headline)}</h1>
<p>${esc(detail)}</p>
<small>Vardiya112 · ${esc(fmtDay(now))} ${esc(fmtTime(now))} itibarıyla. Sayfa 5 dakikada bir yenilenir.</small>
</main></body></html>`;
};
