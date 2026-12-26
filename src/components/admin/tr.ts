import type { RosterRecordType, UnitLeaveRequestDoc } from '../../types';
import { countInclusiveDays, toISODate } from '../../shiftEngine';

/** Yönetici ve personel ekranlarındaki tarih, saat ve kısa cümleler. */

const MONTHS = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
const WEEKDAYS = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'];
export const WEEKDAYS_SHORT = ['Paz', 'Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt'];

const parts = (iso: string): [number, number, number] => {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  return [y, m, d];
};

export const dateOf = (iso: string): Date => {
  const [y, m, d] = parts(iso);
  return new Date(y, m - 1, d);
};

export const addDays = (iso: string, days: number): string => {
  const [y, m, d] = parts(iso);
  return toISODate(new Date(y, m - 1, d + days));
};

/** "24 Aralık"; içinde bulunulan yıldan başka bir yılsa "5 Şubat 2027". */
export const dayMonth = (iso?: string | null): string => {
  if (!iso || iso.length < 10) return '';
  const [y, m, d] = parts(iso);
  if (!y || !m || !d) return iso;
  return `${d} ${MONTHS[m - 1]}${y === new Date().getFullYear() ? '' : ` ${y}`}`;
};

/** "24 Aralık Perşembe"; başka bir yılsa "5 Şubat 2027 Cuma". */
export const fullDay = (date: Date): string => `${dayMonth(toISODate(date))} ${WEEKDAYS[date.getDay()]}`;

export const monthTitle = (year: number, month: number): string => `${MONTHS[month - 1]} ${year}`;

/** "1 – 5 Şubat 2027", "29 Ocak – 2 Şubat 2027" */
export const dayRange = (start: string, end?: string | null): string => {
  if (!end || end === start || end < start) return dayMonth(start);
  const [y1, m1, d1] = parts(start);
  const [y2, m2] = parts(end);
  if (y1 === y2 && m1 === m2) return `${d1} – ${dayMonth(end)}`;
  if (y1 === y2) return `${d1} ${MONTHS[m1 - 1]} – ${dayMonth(end)}`;
  return `${dayMonth(start)} – ${dayMonth(end)}`;
};

export const clock = (value: string | Date): string =>
  typeof value === 'string'
    ? value.replace(':', '.')
    : `${String(value.getHours()).padStart(2, '0')}.${String(value.getMinutes()).padStart(2, '0')}`;

export const stampTime = (value: Date | number): string => {
  const d = new Date(value);
  return `${dayMonth(toISODate(d))} ${clock(d)}`;
};

const VOWEL = /[aeıioöuü]/g;
const lastVowel = (word: string) => word.toLocaleLowerCase('tr-TR').match(VOWEL)?.pop() || 'e';

/** Ayşe Kaya → Ayşe Kaya’nın */
export const ofPerson = (name: string): string => {
  const v = lastVowel(name);
  const ending = 'aı'.includes(v) ? 'ın' : 'ei'.includes(v) ? 'in' : 'ou'.includes(v) ? 'un' : 'ün';
  const endsWithVowel = /[aeıioöuü]$/.test(name.trim().toLocaleLowerCase('tr-TR'));
  return `${name.trim()}’${endsWithVowel ? 'n' : ''}${ending}`;
};

// Saatin okunuşundaki son sayı ekleri belirler: 19.00 "on dokuz", 08.30 "otuz".
const NUMBER_SUFFIX: Record<number, { at: string; until: string }> = {
  0: { at: 'da', until: 'a' },
  1: { at: 'de', until: 'e' },
  2: { at: 'de', until: 'ye' },
  3: { at: 'te', until: 'e' },
  4: { at: 'te', until: 'e' },
  5: { at: 'te', until: 'e' },
  6: { at: 'da', until: 'ya' },
  7: { at: 'de', until: 'ye' },
  8: { at: 'de', until: 'e' },
  9: { at: 'da', until: 'a' },
  10: { at: 'da', until: 'a' },
  20: { at: 'de', until: 'ye' },
  30: { at: 'da', until: 'a' },
  40: { at: 'ta', until: 'a' },
  50: { at: 'de', until: 'ye' },
};
const timeSuffix = (date: Date) => {
  const n = date.getMinutes() || date.getHours();
  return NUMBER_SUFFIX[n % 10 === 0 ? n : n % 10] || NUMBER_SUFFIX[0];
};
/** 19.00’da */
export const atTime = (date: Date): string => `${clock(date)}’${timeSuffix(date).at}`;
/** 19.00’a */
export const untilTime = (date: Date): string => `${clock(date)}’${timeSuffix(date).until}`;

/** 27 Aralık’a */
export const untilDay = (iso: string): string => {
  const [y, m] = parts(iso);
  const text = dayMonth(iso);
  if (y !== new Date().getFullYear()) return `${text} gününe`;
  return `${text}’${['a', 'a', 'a', 'a', 'a', 'a', 'a', 'a', 'e', 'e', 'a', 'a'][m - 1]}`;
};

/** Sunucudan gelen zaman damgası (Timestamp, ISO yazı ya da sayı) → milisaniye */
export const millis = (value: unknown): number | null => {
  if (typeof value === 'number') return value;
  if (typeof value === 'string') return Number.isNaN(Date.parse(value)) ? null : Date.parse(value);
  if (value && typeof (value as { toMillis?: unknown }).toMillis === 'function') return (value as { toMillis: () => number }).toMillis();
  const seconds = (value as { seconds?: unknown } | null)?.seconds;
  return typeof seconds === 'number' ? seconds * 1000 : null;
};

export const waitingText = (createdAt: unknown): string => {
  const at = millis(createdAt);
  if (at === null) return '';
  const start = dateOf(toISODate(new Date())).getTime();
  const days = Math.round((start - dateOf(toISODate(new Date(at))).getTime()) / 86_400_000);
  if (days <= 0) return 'Bugün geldi';
  return days === 1 ? 'Dün geldi' : `${days} gündür bekliyor`;
};

const LEAVE_WORDS: Array<[RegExp, string]> = [
  [/rapor|hastal/, 'Rapor'],
  [/ücretsiz/, 'Ücretsiz izin'],
  [/idari/, 'İdari izin'],
  [/mazeret/, 'Mazeret izni'],
  [/yıllık/, 'Yıllık izin'],
];
export const leaveWord = (desc?: string): string => {
  const text = (desc || '').toLocaleLowerCase('tr-TR');
  return LEAVE_WORDS.find(([pattern]) => pattern.test(text))?.[1] || 'İzin';
};

/** Açıklamadan izin türünü ayıklar: "Yıllık İzin · Şehir dışı" → "Şehir dışı" */
export const plainDesc = (desc?: string): string => {
  const text = (desc || '').trim();
  // Açıklama yazılmayan takaslara eklenen hazır cümle; günler zaten ayrıca yazılıyor
  if (/^[\d.]+ nöbeti\s*(->|→)\s*[\d.]+.*(değişti|değiştirildi)\.?$/.test(text)) return '';
  const typeWord = text
    .toLocaleLowerCase('tr-TR')
    .match(/^(yıllık izin|idari izin|ücretsiz izin|mazeret izni|raporlu|rapor)\s*([·:\-–—]\s*|$)/);
  return typeWord ? text.slice(typeWord[0].length).trim() : text;
};

export const shiftWord = (type?: 'GUNDUZ' | 'AKSAM'): string => (type === 'AKSAM' ? 'gece' : 'gündüz');

type RecordLike = {
  type: string;
  desc?: string;
  swapShiftType?: 'GUNDUZ' | 'AKSAM';
};
/** Kaydın tek kelimelik günlük adı */
export const recordWord = (r: RecordLike): string => {
  switch (r.type as RosterRecordType) {
    case 'İzin / Rapor':
      return leaveWord(r.desc);
    case 'Nöbet Değişimi':
      return 'Nöbet takası';
    case 'İcap Nöbeti':
      return `İcap, ${shiftWord(r.swapShiftType)}`;
    case 'Ek Nöbet':
      return `Ek nöbet, ${shiftWord(r.swapShiftType)}`;
    case 'Nöbet Boşa Çıkarma':
      return 'Boşa çıkarma';
    case '24 Saat Nöbet':
      return '24 saat nöbet';
    case 'Not':
      return 'Çizelge notu';
    default:
      return r.type;
  }
};

/** Takasın günleri: "26 Aralık ve 2 Ocak 2027" */
export const swapDays = (r: Pick<UnitLeaveRequestDoc, 'startDate' | 'swapTargetDate'>): string =>
  r.swapTargetDate && r.swapTargetDate !== r.startDate ? `${dayMonth(r.startDate)} ve ${dayMonth(r.swapTargetDate)}` : dayMonth(r.startDate);

/** "Yıllık izin, 1 – 5 Şubat 2027" ya da "Can Su ile takas, 29 Aralık ve 2 Ocak 2027" */
export const requestLine = (
  r: Pick<UnitLeaveRequestDoc, 'type' | 'desc' | 'startDate' | 'endDate' | 'swapWithPerson' | 'swapTargetDate' | 'swapShiftType'>
): string =>
  r.type === 'Nöbet Değişimi'
    ? `${r.swapWithPerson ? `${r.swapWithPerson} ile takas` : 'Nöbet takası'}, ${swapDays(r)}`
    : `${recordWord(r)}, ${dayRange(r.startDate, r.endDate)}`;

/** Talebin cümle hali: "Can Su yıllık izin istiyor", "29 – 31 Aralık, 3 gün" */
export const requestWish = (
  r: Pick<UnitLeaveRequestDoc, 'type' | 'desc' | 'personName' | 'startDate' | 'endDate' | 'swapWithPerson' | 'swapTargetDate' | 'swapShiftType'>
): { title: string; days: string } => {
  if (r.type === 'Nöbet Değişimi') {
    return { title: `${r.personName}${r.swapWithPerson ? ` ile ${r.swapWithPerson}` : ''} nöbet takası istiyor`, days: swapDays(r) };
  }
  const count = dayCount(r.startDate, r.endDate);
  const days = `${dayRange(r.startDate, r.endDate)}${count > 1 ? `, ${count} gün` : ''}`;
  if (r.type === 'İzin / Rapor') {
    const word = leaveWord(r.desc).toLocaleLowerCase('tr-TR');
    return { title: word === 'rapor' ? `${r.personName} rapor bildirdi` : `${r.personName} ${word} istiyor`, days };
  }
  if (r.type === 'Nöbet Boşa Çıkarma') return { title: `${r.personName} nöbetinin boşa çıkarılmasını istiyor`, days };
  const [word, shift] = recordWord(r).split(', ');
  return { title: `${r.personName} ${word.toLocaleLowerCase('tr-TR')} istiyor`, days: shift ? `${days}, ${shift}` : days };
};

/** Grup değişikliği bildirimindeki hazır yazının kısa karşılığı */
export const groupChangeText = (content: string): string => {
  const slot = /sıradan (\d+)\. sıraya alınmıştır/.exec(content)?.[1];
  if (slot) return `Nöbet sıran değişti, artık ${slot}. sıradasın. İzinlerin ve çizelgen yeni sırana taşındı.`;
  const movedTo = / grubundan (.+) grubuna değiştirilmiştir/.exec(content)?.[1];
  return movedTo ? `Artık ${movedTo} ile çalışıyorsun. İzinlerin ve çizelgen yeni grubuna taşındı.` : content;
};

export const dayCount = (start: string, end?: string): number => countInclusiveDays(start, end || start);

const STAGE_PLACE: Record<string, string> = {
  PENDING_PARTNER: 'Karşı personelde',
  PENDING_GS: 'Grup sorumlusunda',
  PENDING_BUREAU: 'Kalite ve idari büroda',
  PENDING_DIRECTOR: 'Kurum müdüründe',
  PENDING: 'Yönetici onayında',
  APPROVED: 'Onaylandı',
  REJECTED: 'Reddedildi',
};
/** Teknik ve güvenlikte grup olmadığı için ilk onayı birim sorumlusu verir. */
export const stagePlace = (status: string, personBased = false): string =>
  personBased && status === 'PENDING_GS' ? 'Birim sorumlusunda' : STAGE_PLACE[status] || 'Onay bekliyor';

const STEP_NAMES: Record<string, string> = {
  partner: 'Karşı personel',
  gs: 'Grup sorumlusu',
  partnerGs: 'Karşı grubun sorumlusu',
  quality: 'Kalite ve idari büro',
  bureau: 'Kalite ve idari büro',
  director: 'Kurum müdürü',
};
export const stepName = (key: string, personBased = false): string =>
  personBased && key === 'gs' ? 'Birim sorumlusu' : STEP_NAMES[key] || 'Yetkili';

/** "Kurum İdari Büro Sorumlusu" → "İdari büro sorumlusu" */
export const roleText = (label: string): string => {
  const text = label.replace(/^Kurum (?=İdari)/, '').replace(/\s*\(GS\)$/, '');
  return text.charAt(0) + text.slice(1).toLocaleLowerCase('tr-TR');
};

/** Sunucudan ya da bağlantıdan gelen hatayı kişinin anlayacağı cümleye çevirir. */
export const plainError = (err: unknown, fallback: string): string => {
  const raw = err instanceof Error ? err.message.trim() : '';
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return 'İnternet bağlantın yok. Bağlanınca yeniden dene.';
  if (/insufficient permissions|permission[-_ ]denied/i.test(raw)) return 'Bu işlem için yetkin yok. Grup sorumluna ya da idari büroya sor.';
  if (/doğrulanmış kurum hesabınız eşleşmiyor/.test(raw)) return 'Hesabın çizelgedeki bu adla eşleşmiyor. İdari bürodan hesabını onaylamasını iste.';
  if (/güncel kurum çizelgesinde bulunamadı/.test(raw)) return 'Adın kurum çizelgesinde bulunamadı. İdari büroya sor.';
  if (/^Karşı personelin nöbet grubu/.test(raw)) return 'Karşı kişi kurum çizelgesinde bulunamadı. Adını listeden seç.';
  if (/Birden fazla grup kaydı/.test(raw)) return 'Adın çizelgede birden çok grupta yazıyor. İdari büroya sor.';
  if (!raw || raw.startsWith('{') || raw.startsWith('Firebase')) return fallback;
  return raw;
};
