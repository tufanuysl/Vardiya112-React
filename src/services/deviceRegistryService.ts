// Signed-In Device Registry & Targeted/Broadcast Update Delivery Service
// Tracks all signed-in devices (Web, PWA, Android APK, iOS) in both:
//  1) Firestore /registeredDevices/{deviceId} (persistent across restarts & offline devices)
//  2) Backend server live registry (/api/devices/heartbeat, /api/devices, /api/devices/push-update + SSE)

import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  type Timestamp,
} from 'firebase/firestore';
import { auth, db, getAuthHeaders, handleFirestoreError, OperationType } from '../firebase';
import { API_ENDPOINTS, hasAppServer } from '../config/appConfig';
import { toAbsoluteApiUrl } from './api/apiClient';
import { getPlatformInfo } from './platform/platformService';
import type {
  RegisteredDeviceDoc,
  RegisteredDevicePlatform,
  RegisteredDeviceRoleMode,
  ServerConnectedDeviceInfo,
} from '../types';

import { isSuperAdminEmail } from '../utils/adminPermissions';

const DEVICE_TOKEN_STORAGE_KEY = 'vardiya112_device_install_token_v1';
const HEARTBEAT_MIN_INTERVAL_MS = 45_000;

let lastSyncKey = '';
let lastSyncAtMs = 0;
let firestoreDeviceSyncChain: Promise<void> = Promise.resolve();

function randomDeviceToken(): string {
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
      const bytes = new Uint8Array(10);
      crypto.getRandomValues(bytes);
      return Array.from(bytes, (b) => b.toString(36).padStart(2, '0'))
        .join('')
        .replace(/[^a-zA-Z0-9]/g, '')
        .slice(0, 16);
    }
  } catch {
    // fallback below
  }
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`
    .replace(/[^a-zA-Z0-9]/g, '')
    .slice(0, 16);
}

export function getOrCreateLocalDeviceToken(): string {
  try {
    const existing = localStorage.getItem(DEVICE_TOKEN_STORAGE_KEY) || '';
    if (/^[a-zA-Z0-9_-]{6,32}$/.test(existing)) {
      return existing;
    }
    const created = `d${randomDeviceToken()}`.slice(0, 18);
    localStorage.setItem(DEVICE_TOKEN_STORAGE_KEY, created);
    return created;
  } catch {
    return `d${randomDeviceToken()}`.slice(0, 18);
  }
}

/** Canlı kaynak kodu açan sekme: paket kurmaz, cihaz listesinde bekleyen sayılmaz. */
export const LIVE_SOURCE_TAB_BUILD_ID = 'live-source-tab';

export function buildUserDeviceId(uid?: string | null): string {
  const cleanUid = String(uid || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '');
  if (!cleanUid) return '';
  const token = getOrCreateLocalDeviceToken();
  return `${cleanUid}_${token}`.slice(0, 128);
}

export function detectRegisteredDevicePlatform(): RegisteredDevicePlatform {
  const info = getPlatformInfo();
  if (info.isNative) {
    return info.isIOS ? 'ios' : 'android';
  }
  if (info.isStandalonePWA) {
    return 'pwa';
  }
  return 'web';
}

export function detectDeviceModelLabel(): string {
  const info = getPlatformInfo();
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent || '' : '';
  const isAndroidUa = /Android/i.test(ua);
  const isIosUa = /iPhone|iPad|iPod/i.test(ua);

  if (info.isDesktop) {
    const desktopPlat =
      typeof window !== 'undefined'
        ? (window as unknown as { vardiyaDesktop?: { platform?: string } }).vardiyaDesktop?.platform || ''
        : '';
    if (desktopPlat === 'win32' || /Windows/i.test(ua)) return 'Windows Masaüstü Uygulaması';
    if (desktopPlat === 'linux' || /Linux/i.test(ua)) return 'Linux Masaüstü Uygulaması';
    if (desktopPlat === 'darwin' || /Mac OS X|Macintosh/i.test(ua)) return 'macOS Masaüstü Uygulaması';
    return 'Masaüstü Uygulaması';
  }
  if (info.isNative && info.isAndroid) {
    const modelMatch = ua.match(/Android\s[\d.]+;\s*([^;)]+?)(?:\sBuild\/|[;)])/i);
    const model = modelMatch?.[1]?.trim();
    return model ? `Android APK · ${model}`.slice(0, 80) : 'Android Uygulama (APK)';
  }
  if (info.isNative && info.isIOS) {
    return 'iOS Uygulama';
  }
  if (info.isStandalonePWA) {
    if (isAndroidUa) return 'Android PWA';
    if (isIosUa) return 'iOS PWA';
    return 'Masaüstü PWA';
  }
  if (isAndroidUa) return 'Android Tarayıcı';
  if (isIosUa) return 'iOS Tarayıcı';
  if (/Windows/i.test(ua)) return 'Windows Tarayıcı';
  if (/Mac OS X|Macintosh/i.test(ua)) return 'Mac Tarayıcı';
  if (/Linux/i.test(ua)) return 'Linux Tarayıcı';
  return 'Web Tarayıcı';
}

function resolveUserLabel(user: {
  displayName?: string | null;
  email?: string | null;
  uid: string;
}): string {
  const display = (user.displayName || '').replace(/\s+/g, ' ').trim();
  if (display) return display.slice(0, 80);
  const email = (user.email || '').trim();
  if (email.includes('@')) {
    const localPart = email.split('@')[0] || '';
    if (localPart) return localPart.slice(0, 80);
  }
  return `Kullanıcı ${user.uid.slice(0, 6)}`;
}

function resolveSafeRoleMode(user: {
  email?: string | null;
  emailVerified?: boolean;
}): RegisteredDeviceRoleMode {
  if (user.emailVerified && isSuperAdminEmail(user.email)) {
    return 'super_admin';
  }
  return 'personnel';
}

function timestampToMs(val: unknown): number {
  if (!val) return 0;
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val === 'string') {
    const parsed = Date.parse(val);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  if (typeof (val as Timestamp).toMillis === 'function') {
    try {
      return (val as Timestamp).toMillis();
    } catch {
      return 0;
    }
  }
  const sec = (val as { seconds?: number }).seconds;
  if (typeof sec === 'number' && Number.isFinite(sec)) {
    return sec * 1000;
  }
  return 0;
}

export async function registerOrHeartbeatCurrentDevice(params: {
  appVersion: string;
  versionCode: number;
  buildId: string;
  appliedReleaseId?: string;
  force?: boolean;
}): Promise<{ deviceId: string; synced: boolean }> {
  const user = auth.currentUser;
  if (!user) {
    return { deviceId: '', synced: false };
  }

  const deviceId = buildUserDeviceId(user.uid);
  if (!deviceId) {
    return { deviceId: '', synced: false };
  }

  const platform = detectRegisteredDevicePlatform();
  const deviceModel = detectDeviceModelLabel();
  const userLabel = resolveUserLabel(user);
  const roleMode = resolveSafeRoleMode(user);
  const appVersion = String(params.appVersion || 'v0.0.0').trim().slice(0, 24) || 'v0.0.0';
  const versionCode = Math.max(0, Math.trunc(Number(params.versionCode || 0)));
  const buildId = String(params.buildId || '').trim().slice(0, 64);
  const appliedReleaseId = String(params.appliedReleaseId || '').trim().slice(0, 64);

  const fingerprint = `${deviceId}|${appVersion}|${versionCode}|${buildId}|${appliedReleaseId}|${platform}|${roleMode}`;
  const now = Date.now();
  if (!params.force && fingerprint === lastSyncKey && now - lastSyncAtMs < HEARTBEAT_MIN_INTERVAL_MS) {
    return { deviceId, synced: false };
  }
  lastSyncKey = fingerprint;
  lastSyncAtMs = now;

  // 1) Server live heartbeat (tracks online presence + SSE pairing)
  const serverHeartbeatPromise = (async () => {
    if (!hasAppServer()) return;
    try {
      const headers = await getAuthHeaders();
      const url = toAbsoluteApiUrl(API_ENDPOINTS.DEVICES_HEARTBEAT);
      await fetch(url, {
        method: 'POST',
        headers: {
          ...headers,
          'Content-Type': 'application/json',
          'X-Requested-With': 'Vardiya112Client',
        },
        body: JSON.stringify({
          deviceId,
          userLabel,
          platform,
          deviceModel,
          appVersion,
          versionCode,
          buildId,
          appliedReleaseId,
        }),
      });
    } catch {
      // Non-fatal: Firestore registration still persists the device
    }
  })();

  // 2) Persistent Firestore registration (/registeredDevices/{deviceId})
  // Serialized via firestoreDeviceSyncChain so concurrent startup/manifest calls never race
  // getDoc -> setDoc into a duplicate create that violates createdAt immutability on update.
  const runFirestoreSync = async () => {
    const path = `registeredDevices/${deviceId}`;
    const ref = doc(db, 'registeredDevices', deviceId);
    const updatePayload = {
      userLabel,
      roleMode,
      platform,
      deviceModel,
      appVersion,
      versionCode,
      buildId,
      appliedReleaseId,
      lastSeenAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    const createPayload = {
      deviceId,
      ownerUid: user.uid,
      ...updatePayload,
      pendingReleaseId: '',
      pendingVersion: '',
      pendingVersionCode: 0,
      pushNonce: '',
      lastPushAtMs: 0,
      createdAt: serverTimestamp(),
    };

    try {
      let docExists = false;
      try {
        const serverSnap = await getDocFromServer(ref);
        docExists = serverSnap.exists();
      } catch {
        // Offline or transient network hiccup: fall back to cache-aware getDoc
        const cachedSnap = await getDoc(ref);
        docExists = cachedSnap.exists();
      }

      if (docExists) {
        try {
          await updateDoc(ref, updatePayload);
        } catch (updateErr) {
          const code = String((updateErr as { code?: string })?.code || '');
          if (code === 'not-found') {
            await setDoc(ref, createPayload);
          } else {
            throw updateErr;
          }
        }
      } else {
        try {
          await setDoc(ref, createPayload);
        } catch (createErr) {
          // If another tab created this device doc in the same millisecond, retry as updateDoc
          const code = String((createErr as { code?: string })?.code || '');
          if (code === 'permission-denied') {
            const recheck = await getDocFromServer(ref).catch(() => null);
            if (recheck?.exists()) {
              await updateDoc(ref, updatePayload);
              return;
            }
          }
          throw createErr;
        }
      }
    } catch (error) {
      // Log structured Firestore error without crashing app startup
      try {
        handleFirestoreError(error, OperationType.WRITE, path);
      } catch {
        // swallowed after structured logging
      }
    }
  };

  const firestoreSyncPromise = firestoreDeviceSyncChain.then(runFirestoreSync, runFirestoreSync);
  firestoreDeviceSyncChain = firestoreSyncPromise.catch(() => {});

  await Promise.allSettled([serverHeartbeatPromise, firestoreSyncPromise]);
  return { deviceId, synced: true };
}

export function subscribeOwnRegisteredDevice(
  deviceId: string,
  onDeviceDoc: (device: RegisteredDeviceDoc | null) => void
): () => void {
  if (!deviceId || !auth.currentUser) {
    return () => {};
  }
  const path = `registeredDevices/${deviceId}`;
  const ref = doc(db, 'registeredDevices', deviceId);
  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) {
        onDeviceDoc(null);
        return;
      }
      const raw = snap.data() as Record<string, unknown>;
      onDeviceDoc({
        deviceId: String(raw.deviceId || snap.id),
        ownerUid: String(raw.ownerUid || ''),
        userLabel: String(raw.userLabel || ''),
        roleMode: (raw.roleMode as RegisteredDeviceRoleMode) || 'personnel',
        platform: (raw.platform as RegisteredDevicePlatform) || 'web',
        deviceModel: String(raw.deviceModel || ''),
        appVersion: String(raw.appVersion || ''),
        versionCode: Number(raw.versionCode || 0),
        buildId: String(raw.buildId || ''),
        appliedReleaseId: String(raw.appliedReleaseId || ''),
        pendingReleaseId: String(raw.pendingReleaseId || ''),
        pendingVersion: String(raw.pendingVersion || ''),
        pendingVersionCode: Number(raw.pendingVersionCode || 0),
        pushNonce: String(raw.pushNonce || ''),
        lastPushAtMs: Number(raw.lastPushAtMs || 0),
        lastSeenAtMs: timestampToMs(raw.lastSeenAt),
        lastSeenAt: raw.lastSeenAt,
        createdAt: raw.createdAt,
        updatedAt: raw.updatedAt,
        source: 'firestore',
      });
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, path);
      } catch {
        // ignore after logging
      }
      onDeviceDoc(null);
    }
  );
}

export function subscribeAllRegisteredDevicesForSuperAdmin(
  onDevices: (devices: RegisteredDeviceDoc[]) => void,
  onError?: (errMessage: string) => void
): () => void {
  if (!auth.currentUser) {
    onDevices([]);
    return () => {};
  }
  const path = 'registeredDevices';
  const q = query(collection(db, path), limit(150));
  return onSnapshot(
    q,
    (snap) => {
      const list: RegisteredDeviceDoc[] = snap.docs.map((d) => {
        const raw = d.data() as Record<string, unknown>;
        return {
          deviceId: String(raw.deviceId || d.id),
          ownerUid: String(raw.ownerUid || ''),
          userLabel: String(raw.userLabel || 'Kullanıcı'),
          roleMode: (raw.roleMode as RegisteredDeviceRoleMode) || 'personnel',
          platform: (raw.platform as RegisteredDevicePlatform) || 'web',
          deviceModel: String(raw.deviceModel || ''),
          appVersion: String(raw.appVersion || 'v0.0.0'),
          versionCode: Number(raw.versionCode || 0),
          buildId: String(raw.buildId || ''),
          appliedReleaseId: String(raw.appliedReleaseId || ''),
          pendingReleaseId: String(raw.pendingReleaseId || ''),
          pendingVersion: String(raw.pendingVersion || ''),
          pendingVersionCode: Number(raw.pendingVersionCode || 0),
          pushNonce: String(raw.pushNonce || ''),
          lastPushAtMs: Number(raw.lastPushAtMs || 0),
          lastSeenAtMs: timestampToMs(raw.lastSeenAt),
          lastSeenAt: raw.lastSeenAt,
          createdAt: raw.createdAt,
          updatedAt: raw.updatedAt,
          source: 'firestore',
        };
      });
      list.sort((a, b) => (b.lastSeenAtMs || 0) - (a.lastSeenAtMs || 0));
      onDevices(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch {
        // logged
      }
      onError?.('Kayıtlı cihaz listesi okunamadı.');
    }
  );
}

export async function fetchServerConnectedDevices(): Promise<ServerConnectedDeviceInfo[]> {
  if (!hasAppServer()) return [];
  if (!auth.currentUser) return [];
  try {
    const headers = await getAuthHeaders();
    const url = toAbsoluteApiUrl(`${API_ENDPOINTS.DEVICES_LIST}?t=${Date.now()}`);
    const resp = await fetch(url, {
      method: 'GET',
      headers: {
        ...headers,
        'X-Requested-With': 'Vardiya112Client',
      },
    });
    if (!resp.ok) return [];
    const data = (await resp.json().catch(() => ({}))) as {
      ok?: boolean;
      devices?: ServerConnectedDeviceInfo[];
    };
    return Array.isArray(data.devices) ? data.devices : [];
  } catch {
    return [];
  }
}

export function mergeRegisteredAndServerDevices(
  firestoreDevices: RegisteredDeviceDoc[],
  serverDevices: ServerConnectedDeviceInfo[]
): RegisteredDeviceDoc[] {
  const byId = new Map<string, RegisteredDeviceDoc>();
  const now = Date.now();

  for (const fd of firestoreDevices) {
    const recentlySeen = Boolean(fd.lastSeenAtMs && now - fd.lastSeenAtMs < 3 * 60 * 1000);
    byId.set(fd.deviceId, {
      ...fd,
      online: recentlySeen,
      source: 'firestore',
    });
  }

  for (const sd of serverDevices) {
    const existing = byId.get(sd.deviceId);
    if (existing) {
      byId.set(sd.deviceId, {
        ...existing,
        userLabel: sd.userLabel || existing.userLabel,
        deviceModel: sd.deviceModel || existing.deviceModel,
        appVersion: sd.versionCode >= existing.versionCode ? sd.appVersion : existing.appVersion,
        versionCode: Math.max(sd.versionCode || 0, existing.versionCode || 0),
        lastSeenAtMs: Math.max(sd.lastSeenAtMs || 0, existing.lastSeenAtMs || 0),
        lastPushAtMs: Math.max(sd.lastPushAtMs || 0, existing.lastPushAtMs || 0),
        online: Boolean(sd.online || sd.sseConnected),
        source: 'both',
      });
    } else {
      byId.set(sd.deviceId, {
        deviceId: sd.deviceId,
        ownerUid: sd.ownerUid,
        userLabel: sd.userLabel || 'Kullanıcı',
        roleMode: sd.roleMode || 'personnel',
        platform: sd.platform || 'web',
        deviceModel: sd.deviceModel || '',
        appVersion: sd.appVersion || 'v0.0.0',
        versionCode: Number(sd.versionCode || 0),
        buildId: sd.buildId || '',
        appliedReleaseId: sd.appliedReleaseId || '',
        pendingReleaseId: '',
        pendingVersion: '',
        pendingVersionCode: 0,
        pushNonce: '',
        lastPushAtMs: Number(sd.lastPushAtMs || 0),
        lastSeenAtMs: Number(sd.lastSeenAtMs || 0),
        online: Boolean(sd.online || sd.sseConnected),
        source: 'server',
      });
    }
  }

  return Array.from(byId.values()).sort((a, b) => {
    if (Boolean(a.online) !== Boolean(b.online)) return a.online ? -1 : 1;
    return (b.lastSeenAtMs || 0) - (a.lastSeenAtMs || 0);
  });
}

export async function pushUpdateToRegisteredDevices(params: {
  releaseId: string;
  version: string;
  versionCode: number;
  targetDeviceIds?: string[];
  firestoreDevices: RegisteredDeviceDoc[];
}): Promise<{ serverNotified: number; firestoreUpdated: number }> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Cihazlara güncelleme göndermek için Ana Yönetici oturumu gereklidir.');
  }

  const pushNonce = `push_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const lastPushAtMs = Date.now();
  const targetSet = params.targetDeviceIds?.length ? new Set(params.targetDeviceIds) : null;

  // 1) Push real-time SSE signal through server (instant delivery to online devices)
  let serverNotified = 0;
  if (hasAppServer()) try {
    const headers = await getAuthHeaders();
    const url = toAbsoluteApiUrl(API_ENDPOINTS.DEVICES_PUSH_UPDATE);
    const resp = await fetch(url, {
      method: 'POST',
      headers: {
        ...headers,
        'Content-Type': 'application/json',
        'X-Requested-With': 'Vardiya112Client',
      },
      body: JSON.stringify({
        deviceIds: params.targetDeviceIds || [],
        pushNonce,
      }),
    });
    if (resp.ok) {
      const data = (await resp.json().catch(() => ({}))) as { notifiedDevices?: number };
      serverNotified = Number(data.notifiedDevices || 0);
    }
  } catch {
    // Continue to Firestore persistent push below
  }

  // 2) Persist push signal onto each targeted registered device doc in Firestore
  // so offline/background Android phones receive it immediately upon opening the app.
  // Use isolated per-device updateDoc calls (bounded concurrency) so one stale/deleted doc
  // can never abort delivery to all other registered devices.
  const targets = params.firestoreDevices.filter(
    (d) => (d.source === 'firestore' || d.source === 'both') && (!targetSet || targetSet.has(d.deviceId))
  );

  const pushPayload = {
    pendingReleaseId: String(params.releaseId || '').slice(0, 64),
    pendingVersion: String(params.version || '').slice(0, 24),
    pendingVersionCode: Math.max(0, Math.trunc(Number(params.versionCode || 0))),
    pushNonce,
    lastPushAtMs: Math.trunc(lastPushAtMs),
    updatedAt: serverTimestamp(),
  };

  let firestoreUpdated = 0;
  let lastError: unknown = null;
  let lastErrorPath = 'registeredDevices';
  const CONCURRENCY = 10;

  for (let i = 0; i < targets.length; i += CONCURRENCY) {
    const chunk = targets.slice(i, i + CONCURRENCY);
    const results = await Promise.allSettled(
      chunk.map(async (dev) => {
        const ref = doc(db, 'registeredDevices', dev.deviceId);
        await updateDoc(ref, pushPayload);
      })
    );
    results.forEach((res, idx) => {
      if (res.status === 'fulfilled') {
        firestoreUpdated += 1;
      } else {
        const code = String((res.reason as { code?: string })?.code || '');
        if (code !== 'not-found') {
          lastError = res.reason;
          lastErrorPath = `registeredDevices/${chunk[idx]?.deviceId || ''}`;
        }
      }
    });
  }

  if (targets.length > 0 && firestoreUpdated === 0 && lastError) {
    handleFirestoreError(lastError, OperationType.UPDATE, lastErrorPath);
  }

  return { serverNotified, firestoreUpdated };
}

export async function removeRegisteredDevice(deviceId: string): Promise<void> {
  if (!deviceId || !auth.currentUser) return;
  const path = `registeredDevices/${deviceId}`;
  try {
    await deleteDoc(doc(db, 'registeredDevices', deviceId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
