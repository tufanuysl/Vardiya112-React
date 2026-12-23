/**
 * Akşam önü hatırlatması tercihleri.
 * Yalnızca bu cihazda saklanır; sunucu profiline yazılmaz.
 */
export interface EveningReminderPrefs {
  enabled: boolean;
  time: string; // "HH:MM"
  weeklySummary: boolean;
}

export const EVENING_REMINDER_CHANGED_EVENT = 'vardiya112-evening-reminder-changed';
export const EVENING_REMINDER_TIME_OPTIONS = ['19:00', '20:00', '21:00', '22:00'];

const STORAGE_KEY = 'vardiya112.eveningReminder.v1';

export const DEFAULT_EVENING_REMINDER_PREFS: EveningReminderPrefs = {
  enabled: true,
  time: '20:00',
  weeklySummary: true,
};

const isValidTime = (value: unknown): value is string =>
  typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value);

export function getEveningReminderPrefs(): EveningReminderPrefs {
  try {
    if (typeof localStorage === 'undefined') return { ...DEFAULT_EVENING_REMINDER_PREFS };
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_EVENING_REMINDER_PREFS };
    const parsed = JSON.parse(raw) as Partial<EveningReminderPrefs>;
    return {
      enabled:
        typeof parsed.enabled === 'boolean' ? parsed.enabled : DEFAULT_EVENING_REMINDER_PREFS.enabled,
      time: isValidTime(parsed.time) ? parsed.time : DEFAULT_EVENING_REMINDER_PREFS.time,
      weeklySummary:
        typeof parsed.weeklySummary === 'boolean'
          ? parsed.weeklySummary
          : DEFAULT_EVENING_REMINDER_PREFS.weeklySummary,
    };
  } catch {
    return { ...DEFAULT_EVENING_REMINDER_PREFS };
  }
}

export function saveEveningReminderPrefs(prefs: EveningReminderPrefs): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
    }
  } catch {
    // ignore
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(EVENING_REMINDER_CHANGED_EVENT));
  }
}
