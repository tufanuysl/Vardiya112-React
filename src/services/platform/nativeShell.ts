// Android kabuğuyla (android-shell/) konuşan tek yer. Kabuk sürümü 2'den itibaren izin isteme,
// dosya paylaşma/kaydetme ve uygulama kapalıyken çalan alarm vardır. Eski APK'larda bu
// işlevler "yok" döner; ekranlar buna göre yeni APK gerektiğini söyler.

import { isCapacitorNative } from './platformService';

export type ShellPermissionKind =
  | 'geolocation'
  | 'camera'
  | 'microphone'
  | 'notifications'
  | 'exactAlarm';
export type ShellPermissionState = 'granted' | 'denied' | 'prompt' | 'unsupported';
export type ShellPermissionStates = Record<ShellPermissionKind, ShellPermissionState>;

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

/** Uygulama APK içinde ama kabuk eski: izin, alarm ve dosya paylaşımı yok. */
export function isOutdatedApkShell(): boolean {
  const bridge = getBridge();
  return (
    Boolean(bridge && typeof bridge.openExternalUrl === 'function') &&
    isCapacitorNative() &&
    !hasModernShell()
  );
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

export function openShellSettings(section: 'app' | 'notifications' | 'exactAlarm' = 'app'): void {
  getBridge()?.openSettings?.(section);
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
