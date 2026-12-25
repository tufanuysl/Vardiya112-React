import type { AppSettings, NoteItem, RefRecord, ShiftInstance } from '../types';
import { isSamePersonNameTR, querySingleDayForGroup, toISODate } from '../shiftEngine';

/**
 * Akıllı saat kartı: nöbet başladığında kısa bir bildirim ("Nöbetin başladı, 09:00'da bitiyor,
 * sıradaki nöbet ..."). Telefon bildirimleri Wear OS ve öteki akıllı saatlere kendiliğinden
 * aktarıldığı için saatte tek bakışta okunur. Ayrı saat uygulaması gerekmez.
 */
export const WATCH_CARD_ID_START = 70500;
export const WATCH_CARD_ID_END = 70600;

export interface WatchCardItem {
  id: number;
  at: Date;
  title: string;
  body: string;
}

const pad = (n: number) => String(n).padStart(2, '0');
const hhmm = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
const DAYS = ['Paz', 'Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt'];

const onLeave = (notes: NoteItem[], iso: string, worker: string) =>
  notes.some(
    (n) =>
      n.date === iso &&
      (n.type === 'İzin / Rapor' || n.type === 'Nöbet Boşa Çıkarma') &&
      (!n.swapMyPerson || (Boolean(worker) && isSamePersonNameTR(n.swapMyPerson, worker)))
  );

const label = (s: ShiftInstance, settings: AppSettings) =>
  settings.is24HourSystem ? '24 saat' : s.shiftType === 'GUNDUZ' ? 'sabah' : 'gece';

/** Kişinin nöbetleri (izinli günler hariç), başlangıç sırasıyla. */
export const myShiftsBetween = (
  from: Date,
  days: number,
  settings: AppSettings,
  refs: RefRecord[],
  notes: NoteItem[]
): ShiftInstance[] => {
  const worker = (settings.activeWorkerName || '').trim();
  const out: ShiftInstance[] = [];
  for (let i = 0; i < days; i++) {
    const day = new Date(from.getFullYear(), from.getMonth(), from.getDate() + i, 12);
    const iso = toISODate(day);
    if (onLeave(notes, iso, worker)) continue;
    const info = querySingleDayForGroup(iso, null, settings, refs, notes);
    const list = [info.dayShift, info.nightShift].filter((s): s is ShiftInstance => Boolean(s));
    if (settings.is24HourSystem && list.length > 1) list.splice(1);
    out.push(...list);
  }
  return out.sort((a, b) => a.startDT.getTime() - b.startDT.getTime());
};

export const buildWatchCardPlan = (
  settings: AppSettings,
  refs: RefRecord[],
  notes: NoteItem[],
  enabled: boolean,
  now: Date = new Date(),
  days = 30
): WatchCardItem[] => {
  if (!enabled || settings.appRoleMode === 'admin' || !refs || refs.length === 0) return [];
  const shifts = myShiftsBetween(now, days + 10, settings, refs, notes);
  const plan: WatchCardItem[] = [];
  const limit = now.getTime() + days * 86400000;
  shifts.forEach((s, i) => {
    if (s.startDT.getTime() <= now.getTime() + 15000 || s.startDT.getTime() > limit) return;
    if (plan.length >= WATCH_CARD_ID_END - WATCH_CARD_ID_START) return;
    const next = shifts[i + 1];
    const nextText = next ? ` Sıradaki: ${DAYS[next.startDT.getDay()]} ${next.startDT.getDate()} ${label(next, settings)} ${hhmm(next.startDT)}.` : '';
    plan.push({
      id: WATCH_CARD_ID_START + plan.length,
      at: s.startDT,
      title: `Nöbet başladı · bitiş ${hhmm(s.endDT)}`,
      body: `${label(s, settings).charAt(0).toLocaleUpperCase('tr-TR')}${label(s, settings).slice(1)} nöbeti ${hhmm(s.startDT)}-${hhmm(s.endDT)}.${nextText}`,
    });
  });
  return plan;
};

const STORAGE_KEY = 'vardiya112.watchCard.v1';
export const WATCH_CARD_CHANGED_EVENT = 'vardiya112-watch-card-changed';

export const getWatchCardEnabled = (): boolean => {
  try {
    return typeof localStorage !== 'undefined' && localStorage.getItem(STORAGE_KEY) === '1';
  } catch {
    return false;
  }
};

export const setWatchCardEnabled = (on: boolean): void => {
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(STORAGE_KEY, on ? '1' : '0');
  } catch {
    // ignore
  }
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(WATCH_CARD_CHANGED_EVENT));
};
