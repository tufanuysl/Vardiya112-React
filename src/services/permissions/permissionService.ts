// Centralized Device Permissions Service (Web, PWA, Android & iOS via Capacitor)
// Keeps permission queries, native plugin bridges, and user-facing Turkish denial messages in one place.

import { API_ENDPOINTS } from '../../config/appConfig';
import { toAbsoluteApiUrl } from '../api/apiClient';
import { getNativePlugin, getPlatformInfo } from '../platform/platformService';
import {
  getShellPermissionStates,
  hasModernShell,
  isOutdatedApkShell,
  requestShellPermission,
} from '../platform/nativeShell';

/** Eski APK bu izinleri Android'e hiç bildirmemiş; istense de pencere açılmaz. */
export const NEW_APK_NEEDED_MESSAGE =
  'Yüklü APK bu izni desteklemiyor. Ayarlar sayfasından yeni APK\'yı yükleyin.';

export type PermissionKind = 'microphone' | 'camera' | 'geolocation' | 'notifications';
export type PermissionStateResult = 'granted' | 'denied' | 'prompt' | 'unsupported';

export interface PermissionCheckOutcome {
  state: PermissionStateResult;
  message?: string;
}

export function getPermissionDeniedGuide(kind: PermissionKind): string {
  const { isNative, isIOS } = getPlatformInfo();
  const locationHint = isNative
    ? isIOS
      ? 'Ayarlar > Vardiya 112 bölümünden'
      : 'Telefon Ayarları > Uygulamalar > Vardiya 112 > İzinler bölümünden'
    : 'Tarayıcı adres çubuğundaki kilit/izin simgesinden';

  switch (kind) {
    case 'microphone':
      return `Mikrofon izni reddedildi. Sesli giriş kullanmak için ${locationHint} mikrofon iznini açın.`;
    case 'camera':
      return `Kamera izni reddedildi. Fotoğraf çekmek için ${locationHint} kamera iznini açın.`;
    case 'geolocation':
      return `Konum izni reddedildi. Otomatik şehir/güneş saati tespiti için ${locationHint} konum iznini açın.`;
    case 'notifications':
      return `Bildirim izni kapalı. Nöbet hatırlatmaları için ${locationHint} bildirimlere izin verin.`;
  }
}

export async function queryDevicePermission(kind: PermissionKind): Promise<PermissionCheckOutcome> {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return { state: 'unsupported' };
  }

  const shellState = getShellPermissionStates()?.[kind];
  if (shellState) {
    return shellState === 'denied'
      ? { state: 'denied', message: getPermissionDeniedGuide(kind) }
      : { state: shellState };
  }
  if (isOutdatedApkShell()) {
    return { state: 'unsupported', message: NEW_APK_NEEDED_MESSAGE };
  }

  // Native Capacitor plugins first when available
  if (kind === 'geolocation') {
    const CapGeo = getNativePlugin('Geolocation');
    if (CapGeo && typeof CapGeo.checkPermissions === 'function') {
      try {
        const res = await CapGeo.checkPermissions();
        const st = res?.location || res?.coarseLocation;
        if (st === 'granted') return { state: 'granted' };
        if (st === 'denied') return { state: 'denied', message: getPermissionDeniedGuide(kind) };
        return { state: 'prompt' };
      } catch {
        // fall through to web check
      }
    }
  }

  if (kind === 'camera') {
    const CapCamera = getNativePlugin('Camera');
    if (CapCamera && typeof CapCamera.checkPermissions === 'function') {
      try {
        const res = await CapCamera.checkPermissions();
        if (res?.camera === 'granted') return { state: 'granted' };
        if (res?.camera === 'denied') {
          return { state: 'denied', message: getPermissionDeniedGuide(kind) };
        }
        return { state: 'prompt' };
      } catch {
        // fall through
      }
    }
  }

  if (kind === 'notifications') {
    const LocalNotifs = getNativePlugin('LocalNotifications');
    if (LocalNotifs && typeof LocalNotifs.checkPermissions === 'function') {
      try {
        const res = await LocalNotifs.checkPermissions();
        if (res?.display === 'granted') return { state: 'granted' };
        if (res?.display === 'denied') {
          return { state: 'denied', message: getPermissionDeniedGuide(kind) };
        }
        return { state: 'prompt' };
      } catch {
        // fall through
      }
    }
    if (!('Notification' in window)) return { state: 'unsupported' };
    if (Notification.permission === 'granted') return { state: 'granted' };
    if (Notification.permission === 'denied') {
      return { state: 'denied', message: getPermissionDeniedGuide(kind) };
    }
    return { state: 'prompt' };
  }

  // Standard Web Permissions API (Safari/iOS may throw on microphone/camera names — handle safely)
  if (navigator.permissions && typeof navigator.permissions.query === 'function') {
    try {
      const status = await navigator.permissions.query({
        name: kind as PermissionName,
      });
      if (status.state === 'granted') return { state: 'granted' };
      if (status.state === 'denied') {
        return { state: 'denied', message: getPermissionDeniedGuide(kind) };
      }
      return { state: 'prompt' };
    } catch {
      return { state: 'prompt' };
    }
  }

  return { state: 'prompt' };
}

export async function requestMicrophonePermission(): Promise<PermissionCheckOutcome> {
  if (hasModernShell()) {
    const state = await requestShellPermission('microphone');
    if (state === 'denied' || state === 'prompt') {
      return { state: 'denied', message: getPermissionDeniedGuide('microphone') };
    }
  }

  let NativeSpeech = getNativePlugin('SpeechRecognition');
  if (!NativeSpeech && getPlatformInfo().isNative) {
    try {
      const mod = await import('@capacitor-community/speech-recognition');
      NativeSpeech = mod?.SpeechRecognition || null;
    } catch {
      NativeSpeech = null;
    }
  }
  if (NativeSpeech && typeof NativeSpeech.requestPermissions === 'function') {
    try {
      const res = await NativeSpeech.requestPermissions();
      const granted =
        res?.speechRecognition === 'granted' ||
        res?.permission === 'granted' ||
        res?.granted === true;
      if (granted) return { state: 'granted' };
      if (res?.speechRecognition === 'denied' || res?.permission === 'denied') {
        return { state: 'denied', message: getPermissionDeniedGuide('microphone') };
      }
    } catch {
      // fall through to getUserMedia
    }
  }

  if (
    typeof navigator === 'undefined' ||
    !navigator.mediaDevices ||
    typeof navigator.mediaDevices.getUserMedia !== 'function'
  ) {
    return {
      state: 'unsupported',
      message: 'Bu cihazda veya tarayıcıda mikrofon erişimi desteklenmiyor.',
    };
  }

  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    stream.getTracks().forEach((track) => track.stop());
    return { state: 'granted' };
  } catch (err: unknown) {
    const errName = err instanceof Error ? err.name : '';
    if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError') {
      return { state: 'denied', message: getPermissionDeniedGuide('microphone') };
    }
    if (errName === 'NotFoundError' || errName === 'DevicesNotFoundError') {
      return {
        state: 'unsupported',
        message: 'Cihazda kullanılabilir bir mikrofon bulunamadı.',
      };
    }
    return {
      state: 'denied',
      message: 'Mikrofon başlatılamadı. Başka bir uygulama mikrofonu kullanıyor olabilir.',
    };
  }
}

export interface CoordinatesResult {
  lat: number;
  lng: number;
  source?: 'gps' | 'ip';
}

async function fetchJsonWithTimeout(url: string, timeoutMs = 4500): Promise<Record<string, unknown> | null> {
  if (typeof fetch !== 'function') return null;
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? window.setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    const res = await fetch(url, {
      method: 'GET',
      cache: 'no-store',
      signal: controller?.signal,
    });
    if (!res.ok) return null;
    const data = (await res.json()) as Record<string, unknown>;
    return data && typeof data === 'object' ? data : null;
  } catch {
    return null;
  } finally {
    if (timer !== null) {
      window.clearTimeout(timer);
    }
  }
}

/**
 * Network-based fallback geolocation (CORS-enabled HTTPS endpoints).
 * Essential inside the Android WebView APK shell where ACCESS_FINE_LOCATION is not
 * declared in the wrapper manifest and navigator.geolocation rejects immediately.
 */
async function fetchApproximateLocationByIp(): Promise<CoordinatesResult | null> {
  const endpoints = [
    toAbsoluteApiUrl(API_ENDPOINTS.GEO_IP),
    'https://get.geojs.io/v1/ip/geo.json',
    'https://ipwho.is/',
    'https://freeipapi.com/api/json',
  ];

  const attempts = endpoints.map(async (endpoint) => {
    const data = await fetchJsonWithTimeout(endpoint, 4800);
    if (!data || data.success === false || data.status === 'fail') {
      throw new Error('geo-empty');
    }
    const rawLat = data.latitude ?? data.lat;
    const rawLng = data.longitude ?? data.lon ?? data.lng;
    const lat = typeof rawLat === 'number' ? rawLat : parseFloat(String(rawLat ?? ''));
    const lng = typeof rawLng === 'number' ? rawLng : parseFloat(String(rawLng ?? ''));
    if (
      Number.isFinite(lat) &&
      Number.isFinite(lng) &&
      Math.abs(lat) <= 90 &&
      Math.abs(lng) <= 180 &&
      (lat !== 0 || lng !== 0)
    ) {
      return { lat, lng, source: 'ip' as const };
    }
    throw new Error('geo-invalid');
  });

  return new Promise<{ lat: number; lng: number; source: 'ip' } | null>((resolve) => {
    let settled = false;
    let remaining = attempts.length;
    if (remaining === 0) {
      resolve(null);
      return;
    }
    attempts.forEach((attempt) => {
      attempt.then(
        (result) => {
          if (!settled) {
            settled = true;
            resolve(result);
          }
        },
        () => {
          remaining -= 1;
          if (!settled && remaining <= 0) {
            settled = true;
            resolve(null);
          }
        }
      );
    });
  });
}

export async function requestLocationPermissionExplicitly(): Promise<'granted' | 'denied' | 'prompt'> {
  // Android kabuğunda izin penceresini kabuk açar; WebView'in kendi sorgusu hep "denied" der.
  if (hasModernShell()) {
    return (await requestShellPermission('geolocation')) === 'granted' ? 'granted' : 'denied';
  }

  const CapGeo = getNativePlugin('Geolocation');
  if (CapGeo) {
    try {
      if (typeof CapGeo.checkPermissions === 'function') {
        const status = await CapGeo.checkPermissions();
        const locState = status?.location || status?.coarseLocation;
        if (locState === 'granted') return 'granted';
      }
      if (typeof CapGeo.requestPermissions === 'function') {
        const req = await CapGeo.requestPermissions();
        const afterState = req?.location || req?.coarseLocation;
        if (afterState === 'granted') return 'granted';
        if (afterState === 'denied') return 'denied';
      }
    } catch {
      // Fall through to standard WebView / browser permission check
    }
  }

  if (typeof navigator !== 'undefined' && 'permissions' in navigator && navigator.permissions?.query) {
    try {
      const permStatus = await navigator.permissions.query({
        name: 'geolocation' as PermissionName,
      });
      if (permStatus.state === 'denied') return 'denied';
      if (permStatus.state === 'granted') return 'granted';
    } catch {
      // ignore permissions API quirks
    }
  }

  return 'prompt';
}

function queryBrowserGeolocation(options: PositionOptions): Promise<CoordinatesResult> {
  return new Promise<CoordinatesResult>((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        resolve({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          source: 'gps',
        });
      },
      (err) => {
        reject(err);
      },
      options
    );
  });
}

export async function requestCurrentLocation(
  timeoutMs = 15_000,
  allowIpFallback = false
): Promise<CoordinatesResult> {
  if (isOutdatedApkShell()) {
    const ipCoords = allowIpFallback ? await fetchApproximateLocationByIp() : null;
    if (ipCoords) return ipCoords;
    throw new Error(NEW_APK_NEEDED_MESSAGE);
  }

  const permState = await requestLocationPermissionExplicitly();
  if (permState === 'denied') {
    throw new Error(getPermissionDeniedGuide('geolocation'));
  }

  const CapGeo = getNativePlugin('Geolocation');
  if (CapGeo && typeof CapGeo.getCurrentPosition === 'function') {
    try {
      const pos = await CapGeo.getCurrentPosition({
        enableHighAccuracy: true,
        timeout: Math.max(8000, timeoutMs),
        maximumAge: 0,
      });
      if (pos?.coords && typeof pos.coords.latitude === 'number') {
        return {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          source: 'gps',
        };
      }
    } catch {
      // Fall through to standard navigator.geolocation
    }
  }

  let primaryError: Error | null = null;

  if (typeof navigator !== 'undefined' && navigator.geolocation) {
    try {
      // 1st pass: Explicit high-accuracy fresh GPS fix (prevents stale or ISP-routed Bursa coordinates)
      const highAccCoords = await queryBrowserGeolocation({
        enableHighAccuracy: true,
        timeout: Math.max(10000, timeoutMs),
        maximumAge: 0,
      });
      return highAccCoords;
    } catch (firstErr: unknown) {
      const geoErr = firstErr as { code?: number } | null;
      if (geoErr && geoErr.code === 1) {
        primaryError = new Error(getPermissionDeniedGuide('geolocation'));
      } else {
        // 2nd pass: Fresh device location with standard accuracy if high-accuracy GPS satellite lock timed out indoors
        try {
          const standardCoords = await queryBrowserGeolocation({
            enableHighAccuracy: false,
            timeout: 10000,
            maximumAge: 0,
          });
          return standardCoords;
        } catch (secondErr: unknown) {
          const err2 = secondErr as { code?: number } | null;
          if (err2 && err2.code === 1) {
            primaryError = new Error(getPermissionDeniedGuide('geolocation'));
          } else if (err2 && err2.code === 2) {
            primaryError = new Error(
              'GPS / Konum bilgisi alınamadı. Cihazınızın GPS / Konum servisinin açık olduğundan emin olun.'
            );
          } else {
            primaryError = new Error(
              'GPS sinyali zaman aşımına uğradı. Cihaz konum servisini ve uygulama konum iznini kontrol edip tekrar deneyin.'
            );
          }
        }
      }
    }
  } else {
    primaryError = new Error('Cihazınızda GPS konum servisi desteklenmiyor.');
  }

  // Only use ISP IP fallback when explicitly allowed (never override real GPS button clicks with Bursa ISP gateway)
  if (allowIpFallback) {
    const ipCoords = await fetchApproximateLocationByIp();
    if (ipCoords) {
      return ipCoords;
    }
  }

  throw (
    primaryError ||
    new Error('GPS konum izni alınamadı. Cihaz konum servisini ve uygulama konum iznini açıp tekrar deneyin.')
  );
}


async function requestCameraPermission(): Promise<PermissionCheckOutcome> {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
    return { state: 'unsupported', message: 'Bu tarayıcı kamera izni veremiyor.' };
  }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ video: true });
    stream.getTracks().forEach((track) => track.stop());
    return { state: 'granted' };
  } catch (err: unknown) {
    const name = err instanceof Error ? err.name : '';
    return name === 'NotFoundError'
      ? { state: 'unsupported', message: 'Cihazda kamera bulunamadı.' }
      : { state: 'denied', message: getPermissionDeniedGuide('camera') };
  }
}

/** Ayarlar > Telefon izinleri: ilgili izin penceresini açar ve sonucu döner. */
export async function requestDevicePermission(kind: PermissionKind): Promise<PermissionCheckOutcome> {
  if (isOutdatedApkShell()) return { state: 'unsupported', message: NEW_APK_NEEDED_MESSAGE };
  if (hasModernShell()) {
    const state = await requestShellPermission(kind);
    return state === 'granted' ? { state } : { state, message: getPermissionDeniedGuide(kind) };
  }
  switch (kind) {
    case 'microphone':
      return requestMicrophonePermission();
    case 'camera':
      return requestCameraPermission();
    case 'geolocation':
      try {
        await requestCurrentLocation(10_000);
        return { state: 'granted' };
      } catch (err: unknown) {
        return { state: 'denied', message: err instanceof Error ? err.message : undefined };
      }
    case 'notifications':
      if (!('Notification' in window)) return { state: 'unsupported' };
      await Notification.requestPermission();
      return queryDevicePermission(kind);
  }
}
