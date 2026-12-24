// Android kabuğuyla (android-shell/) konuşan tek yer. Kabuk sürümü 2'den itibaren izin isteme,
// dosya paylaşma/kaydetme ve uygulama kapalıyken çalan alarm vardır. Eski APK'larda bu
// işlevler "yok" döner; ekranlar buna göre yeni APK gerektiğini söyler.

import { isVardiyaShell } from './platformService';

export type ShellPermissionKind =
  | 'geolocation'
  | 'camera'
  | 'microphone'
  | 'notifications'
  | 'exactAlarm'
  | 'calendar';
export type ShellPermissionState = 'granted' | 'denied' | 'prompt' | 'unsupported';
/** calendar yalnız kabuk sürümü 3 ve sonrasında gelir. */
export type ShellPermissionStates = Record<Exclude<ShellPermissionKind, 'calendar'>, ShellPermissionState> & {
  calendar?: ShellPermissionState;
};

export interface ShellCalendarEvent {
  start: number;
  end: number;
  title: string;
  description: string;
  reminderMinutes: number;
}

export interface ShellAlarmItem {
  id: number;
  /** Çalacağı an, milisaniye. */
  at: number;
  title: string;
  body: string;
  /** true: susturana kadar çalar. false: normal bildirim. */
  alarm: boolean;
}

interface ShellReply {
  ok?: boolean;
  state?: ShellPermissionState;
  method?: string;
  error?: string;
}

interface ShellBridge {
  openExternalUrl?: (url: string) => void;
  getShellVersion?: () => number;
  getPermissionStates?: () => string;
  requestPermission?: (kind: string, requestId: string) => void;
  openSettings?: (section: string) => void;
  deliverFile?: (
    base64: string,
    fileName: string,
    mimeType: string,
    title: string,
    action: string,
    requestId: string
  ) => void;
  setClockAlarm?: (hour: number, minute: number, message: string) => boolean;
  replaceAlarms?: (fromId: number, toId: number, itemsJson: string) => number;
  getAlarms?: () => string;
  showNotification?: (itemJson: string) => boolean;
  isLocationEnabled?: () => boolean;
  saveCalendarEvents?: (scope: string, from: string, to: string, itemsJson: string, requestId: string) => void;
  openCalendarAt?: (timeMs: string) => void;
  removeCalendarEvents?: () => boolean;
  confirmDeviceOwner?: (title: string, message: string, requestId: string) => void;
}

interface ShellWindow extends Window {
  VardiyaNativeBridge?: ShellBridge;
  __vardiyaShellReply?: (requestId: string, reply: ShellReply) => void;
}

/** Kullanıcı telefon ayarlarından döndüğünde kabuğun yolladığı olay. */
export const SHELL_RESUME_EVENT = 'vardiya-shell-resume';

function getBridge(): ShellBridge | null {
  if (typeof window === 'undefined') return null;
  return (window as ShellWindow).VardiyaNativeBridge || null;
}

export function getShellVersion(): number {
  const bridge = getBridge();
  if (!bridge || typeof bridge.getShellVersion !== 'function') return 0;
  try {
    return Number(bridge.getShellVersion()) || 0;
  } catch {
    return 0;
  }
}

export function hasModernShell(): boolean {
  return getShellVersion() >= 2;
}

/** Kabuk sürümü 3: telefon takvimine doğrudan yazma ve konum düğmesinin durumu. */
export function supportsPhoneCalendar(): boolean {
  return getShellVersion() >= 3;
}

export type DeviceOwnerCheck = 'confirmed' | 'cancelled' | 'unavailable';
const OWNER_CHECK_VALID_MS = 2 * 60_000;
let ownerConfirmedAt = 0;

/**
 * Kabuk sürümü 4: imzadan önce telefonun kendi ekran kilidi ekranını açar. Parmak izi ya da PIN uygulamaya gelmez,
 * yalnız sonucu gelir. Arka arkaya onaylarda iki dakika yeniden sormaz.
 */
export async function confirmDeviceOwner(): Promise<DeviceOwnerCheck> {
  if (getShellVersion() < 4) return 'unavailable';
  if (Date.now() - ownerConfirmedAt < OWNER_CHECK_VALID_MS) return 'confirmed';
  const reply = await callWithReply(
    (id) => getBridge()?.confirmDeviceOwner?.('Onayı doğrula', 'Bu onayın sana ait olduğunu ekran kilidinle doğrula.', id),
    180_000
  );
  if (reply.ok) {
    ownerConfirmedAt = Date.now();
    return 'confirmed';
  }
  return reply.error === 'no-lock' ? 'unavailable' : 'cancelled';
}

/** Uygulama APK içinde ama kabuk eski: izin, alarm ve dosya paylaşımı yok. */
export function isOutdatedApkShell(): boolean {
  return isVardiyaShell() && !hasModernShell();
}

const pendingReplies = new Map<string, (reply: ShellReply) => void>();
let replyCounter = 0;

function callWithReply(run: (requestId: string) => void, timeoutMs: number): Promise<ShellReply> {
  const shellWindow = window as ShellWindow;
  shellWindow.__vardiyaShellReply = (requestId, reply) => {
    const resolve = pendingReplies.get(requestId);
    pendingReplies.delete(requestId);
    resolve?.(reply || {});
  };
  return new Promise((resolve) => {
    const requestId = `r${Date.now()}_${++replyCounter}`;
    const timer = window.setTimeout(() => {
      pendingReplies.delete(requestId);
      resolve({ ok: false, error: 'timeout' });
    }, timeoutMs);
    pendingReplies.set(requestId, (reply) => {
      window.clearTimeout(timer);
      resolve(reply);
    });
    try {
      run(requestId);
    } catch {
      window.clearTimeout(timer);
      pendingReplies.delete(requestId);
      resolve({ ok: false, error: 'bridge' });
    }
  });
}

export function getShellPermissionStates(): ShellPermissionStates | null {
  if (!hasModernShell()) return null;
  try {
    return JSON.parse(getBridge()?.getPermissionStates?.() || '') as ShellPermissionStates;
  } catch {
    return null;
  }
}

/** Android'in izin penceresini açar; kullanıcı karar verince son durumu döner. */
export async function requestShellPermission(
  kind: ShellPermissionKind
): Promise<ShellPermissionState> {
  if (!hasModernShell()) return 'unsupported';
  // Kullanıcı pencereyi istediği kadar açık tutabilir.
  const reply = await callWithReply((id) => getBridge()?.requestPermission?.(kind, id), 180_000);
  return reply.state || getShellPermissionStates()?.[kind] || 'prompt';
}

export function openShellSettings(section: 'app' | 'notifications' | 'exactAlarm' | 'location' = 'app'): void {
  getBridge()?.openSettings?.(section);
}

/** Kişi açılan ayar sayfasından uygulamaya dönünce (en geç iki dakikada) sonuçlanır. */
export function waitForShellResume(): Promise<void> {
  return new Promise((resolve) => {
    const done = () => {
      window.clearTimeout(timer);
      window.removeEventListener(SHELL_RESUME_EVENT, done);
      resolve();
    };
    const timer = window.setTimeout(done, 120_000);
    window.addEventListener(SHELL_RESUME_EVENT, done);
  });
}

/** Telefonun konum düğmesi: açık, kapalı ya da (eski kabuk, tarayıcı) bilinmiyor. */
export function isShellLocationOn(): boolean | null {
  try {
    const on = getBridge()?.isLocationEnabled?.();
    return typeof on === 'boolean' ? on : null;
  } catch {
    return null;
  }
}

/** [from, to) aralığında bu kapsamın (kendi nöbetlerim, bir grup, tüm gruplar) kayıtlarını listeyle değiştirir. */
export async function saveShellCalendarEvents(
  scope: string,
  from: number,
  to: number,
  events: ShellCalendarEvent[]
): Promise<boolean> {
  if (!supportsPhoneCalendar()) return false;
  const reply = await callWithReply(
    (id) => getBridge()?.saveCalendarEvents?.(scope, String(from), String(to), JSON.stringify(events), id),
    20_000
  );
  return Boolean(reply.ok);
}

export function openShellCalendarAt(timeMs: number): void {
  getBridge()?.openCalendarAt?.(String(timeMs));
}

export function removeShellCalendarEvents(): boolean {
  try {
    return Boolean(getBridge()?.removeCalendarEvents?.());
  } catch {
    return false;
  }
}

/**
 * Dosyayı telefona teslim eder. share: paylaşım penceresi, open: uygun uygulamada açar
 * (yoksa paylaşım penceresi), save: İndirilenler klasörü.
 */
export async function deliverFileWithShell(params: {
  base64: string;
  fileName: string;
  mimeType: string;
  title: string;
  action: 'share' | 'open' | 'save';
}): Promise<'saved' | 'opened' | 'shared' | null> {
  if (!hasModernShell()) return null;
  const reply = await callWithReply(
    (id) =>
      getBridge()?.deliverFile?.(
        params.base64,
        params.fileName,
        params.mimeType,
        params.title,
        params.action,
        id
      ),
    20_000
  );
  return reply.ok ? (reply.method as 'saved' | 'opened' | 'shared') : null;
}

/** [fromId, toId) aralığındaki alarmları bu listeyle değiştirir. Kabuk yoksa null döner. */
export function replaceShellAlarms(
  fromId: number,
  toId: number,
  items: ShellAlarmItem[]
): number | null {
  if (!hasModernShell()) return null;
  try {
    const count = Number(getBridge()?.replaceAlarms?.(fromId, toId, JSON.stringify(items)));
    return count >= 0 ? count : null;
  } catch {
    return null;
  }
}

export function getShellAlarms(): ShellAlarmItem[] {
  if (!hasModernShell()) return [];
  try {
    return JSON.parse(getBridge()?.getAlarms?.() || '[]') as ShellAlarmItem[];
  } catch {
    return [];
  }
}

export function showShellNotification(item: Omit<ShellAlarmItem, 'at'>): boolean {
  if (!hasModernShell()) return false;
  try {
    return Boolean(getBridge()?.showNotification?.(JSON.stringify(item)));
  } catch {
    return false;
  }
}

export function setShellClockAlarm(hour: number, minute: number, message: string): boolean {
  if (!hasModernShell()) return false;
  try {
    return Boolean(getBridge()?.setClockAlarm?.(hour, minute, message));
  } catch {
    return false;
  }
}
