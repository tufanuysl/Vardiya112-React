/**
 * Gece nöbeti toparlanma hatırlatmaları (isteğe bağlı, varsayılan kapalı).
 * Yalnızca bu cihazda saklanır; sunucu profiline yazılmaz. Tıbbi öneri değildir, yalnız hatırlatır.
 */
export interface RecoveryReminderPrefs {
  /** Gece ya da 24 saat nöbeti bitince "dikkatli dön" bildirimi */
  afterShift: boolean;
  /** Gece nöbeti olan gün, seçilen saatte kısa dinlenme hatırlatması */
  beforeNight: boolean;
  beforeNightTime: string; // "HH:MM"
}

export const RECOVERY_REMINDER_CHANGED_EVENT = 'vardiya112-recovery-reminder-changed';
export const RECOVERY_BEFORE_NIGHT_TIME_OPTIONS = ['13:00', '14:00', '15:00', '16:00'];

const STORAGE_KEY = 'vardiya112.recoveryReminder.v1';

export const DEFAULT_RECOVERY_REMINDER_PREFS: RecoveryReminderPrefs = {
  afterShift: false,
  beforeNight: false,
  beforeNightTime: '14:00',
};

const isValidTime = (value: unknown): value is string =>
  typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value);

export function getRecoveryReminderPrefs(): RecoveryReminderPrefs {
  try {
    if (typeof localStorage === 'undefined') return { ...DEFAULT_RECOVERY_REMINDER_PREFS };
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_RECOVERY_REMINDER_PREFS };
    const p = JSON.parse(raw) as Partial<RecoveryReminderPrefs>;
    return {
      afterShift: typeof p.afterShift === 'boolean' ? p.afterShift : false,
      beforeNight: typeof p.beforeNight === 'boolean' ? p.beforeNight : false,
      beforeNightTime: isValidTime(p.beforeNightTime) ? p.beforeNightTime : DEFAULT_RECOVERY_REMINDER_PREFS.beforeNightTime,
    };
  } catch {
    return { ...DEFAULT_RECOVERY_REMINDER_PREFS };
  }
}

export function saveRecoveryReminderPrefs(prefs: RecoveryReminderPrefs): void {
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // ignore
  }
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(RECOVERY_REMINDER_CHANGED_EVENT));
}
