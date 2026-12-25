/**
 * Anonim nabız anketi: ayda bir üç kısa soru, 1-5 arası. Yanıtlar kişiyle bağlanmadan birim ve ay
 * toplamına eklenir (Firestore, sunucusuz); yönetici yalnız 5 ya da daha fazla yanıt varsa ortalamayı görür.
 */
export const PULSE_QUESTIONS = [
  'Bu ayki iş yükün nasıldı?',
  'Nöbetler arasında yeterince dinlenebildin mi?',
  'Ekip içinde iletişim nasıldı?',
] as const;

/** 1 en kötü, 5 en iyi. İş yükünde 5 "rahattı" demektir. */
export const PULSE_SCALE_LABELS = [
  ['Çok ağırdı', 'Rahattı'],
  ['Hiç', 'Evet, yeterince'],
  ['Çok kötü', 'Çok iyi'],
] as const;

export const PULSE_MIN_RESPONSES = 5;

export const pulseMonthKey = (d: Date): string => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;

/** Türkiye saatine göre ay (kurallar da UTC+3 ile denetler). */
export const pulseMonthKeyIstanbul = (d: Date): string => pulseMonthKey(new Date(d.getTime() + 3 * 3600_000 + d.getTimezoneOffset() * 60_000));

export const isValidPulseAnswers = (v: unknown): v is number[] =>
  Array.isArray(v) && v.length === PULSE_QUESTIONS.length && v.every((x) => Number.isInteger(x) && x >= 1 && x <= 5);

export interface PulseResult {
  month: string;
  count: number;
  sums: number[];
}

/** Yanıt sayısı yeterliyse soru başına ortalama (bir ondalık), değilse null. */
export const pulseAverages = (r: PulseResult): number[] | null => {
  if (!r || r.count < PULSE_MIN_RESPONSES || !Array.isArray(r.sums)) return null;
  return r.sums.map((s) => Math.round((s / r.count) * 10) / 10);
};
