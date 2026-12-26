import type { UnitAnnouncementDoc } from '../types';

/**
 * Birim anketi: soru duyuru olarak yayınlanır, seçenekleri ve bitişi duyurunun içinde durur.
 * Yanıtlar kişiyle bağlanmadan toplama eklenir (Firestore, sunucusuz).
 */

export const SURVEY_MIN_OPTIONS = 2;
export const SURVEY_MAX_OPTIONS = 6;
export const SURVEY_OPTION_LENGTH = 80;
/** Bundan az yanıt varken sonuç okunamaz; kimin ne dediği belli olmasın diye kurallar da aynı sınırı uygular. */
export const SURVEY_MIN_ANSWERS = 3;

export interface Survey {
  options: string[];
  endsAt: number;
}

type SurveyFields = Pick<UnitAnnouncementDoc, 'surveyOptions' | 'surveyEndsAt'>;

const toMillis = (value: unknown): number => {
  if (value && typeof (value as { toMillis?: unknown }).toMillis === 'function') return (value as { toMillis: () => number }).toMillis();
  if (value instanceof Date) return value.getTime();
  return 0;
};

/** Duyuru bir anketse seçenekleri ve bitişi, değilse null */
export const surveyOf = (ann: SurveyFields): Survey | null => {
  const options = Array.isArray(ann.surveyOptions) ? ann.surveyOptions.filter((o): o is string => typeof o === 'string') : [];
  return options.length >= SURVEY_MIN_OPTIONS ? { options, endsAt: toMillis(ann.surveyEndsAt) } : null;
};

export const isSurveyOpen = (survey: Survey | null, now: number): boolean => Boolean(survey && survey.endsAt > now);

export const cleanSurveyOptions = (raw: string[]): string[] =>
  raw.map((o) => o.replace(/\s+/g, ' ').trim().slice(0, SURVEY_OPTION_LENGTH)).filter(Boolean);

/** Yazılanlarda eksik varsa ne yapılacağını söyler, tamamsa boş döner. */
export const surveyProblem = (question: string, options: string[]): string => {
  const clean = cleanSurveyOptions(options);
  if (!question.trim()) return 'Soruyu yaz.';
  if (clean.length < SURVEY_MIN_OPTIONS) return 'En az iki seçenek yaz.';
  if (new Set(clean.map((o) => o.toLocaleLowerCase('tr-TR'))).size < clean.length) return 'Aynı seçenek iki kez yazılmış.';
  return '';
};

/** Anketi tanımayan eski sürümlerde duyurunun altında görünen satır */
export const surveyFallbackText = (options: string[]): string => `Seçenekler: ${options.join(', ')}`;

/** Sorunun altına yazılan açıklama; yazılmadıysa boş */
export const surveyDetails = (ann: Pick<UnitAnnouncementDoc, 'content'>, survey: Survey): string =>
  ann.content === surveyFallbackText(survey.options) ? '' : ann.content;

/** Anket seçilen gün sayısı kadar sonra, gün biterken kapanır. */
export const surveyEnd = (now: Date, days: number): Date => new Date(now.getFullYear(), now.getMonth(), now.getDate() + days, 23, 59, 0);

export interface SurveyResult {
  count: number;
  votes: number[];
}

export const surveyPercent = (result: SurveyResult, index: number): number =>
  result.count > 0 ? Math.round(((result.votes[index] || 0) / result.count) * 100) : 0;
