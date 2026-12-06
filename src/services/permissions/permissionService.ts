// Centralized Device Permissions Service (Web, PWA, Android & iOS via Capacitor)
// Keeps permission queries, native plugin bridges, and user-facing Turkish denial messages in one place.

import { getNativePlugin, getPlatformInfo } from '../platform/platformService';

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
  const NativeSpeech = getNativePlugin('SpeechRecognition');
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
  const providers = [
    'https://get.geojs.io/v1/ip/geo.json',
    'https://ipwho.is/',
    'https://ipapi.co/json/',
  ];

  for (const endpoint of providers) {
    const data = await fetchJsonWithTimeout(endpoint, 4500);
    if (!data) continue;
    const rawLat = data.latitude ?? data.lat;
    const rawLng = data.longitude ?? data.lon ?? data.lng;
    const lat = typeof rawLat === 'number' ? rawLat : parseFloat(String(rawLat ?? ''));
    const lng = typeof rawLng === 'number' ? rawLng : parseFloat(String(rawLng ?? ''));
    if (Number.isFinite(lat) && Number.isFinite(lng) && (lat !== 0 || lng !== 0)) {
      return { lat, lng, source: 'ip' };
    }
  }
  return null;
}

export async function requestCurrentLocation(timeoutMs = 10_000): Promise<CoordinatesResult> {
  const platform = getPlatformInfo();
  const CapGeo = getNativePlugin('Geolocation');

  if (CapGeo && typeof CapGeo.getCurrentPosition === 'function') {
    try {
      if (typeof CapGeo.checkPermissions === 'function') {
        const status = await CapGeo.checkPermissions();
        const locState = status?.location || status?.coarseLocation;
        if (locState !== 'granted' && typeof CapGeo.requestPermissions === 'function') {
          const req = await CapGeo.requestPermissions();
          const afterState = req?.location || req?.coarseLocation;
          if (afterState === 'denied') {
            throw new Error('PERMISSION_DENIED');
          }
        }
      }
      const pos = await CapGeo.getCurrentPosition({
        enableHighAccuracy: false,
        timeout: timeoutMs,
        maximumAge: 5 * 60 * 1000,
      });
      if (pos?.coords && typeof pos.coords.latitude === 'number') {
        return {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          source: 'gps',
        };
      }
    } catch {
      // Fall through to standard WebView navigator.geolocation and IP fallback
    }
  }

  let primaryError: Error | null = null;

  if (typeof navigator !== 'undefined' && navigator.geolocation) {
    const webTimeoutMs = platform.isNative ? Math.min(timeoutMs, 3500) : timeoutMs;
    try {
      const gpsCoords = await new Promise<CoordinatesResult>((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(
          (pos) => {
            resolve({
              lat: pos.coords.latitude,
              lng: pos.coords.longitude,
              source: 'gps',
            });
          },
          (err) => {
            if (err.code === 1) {
              reject(new Error(getPermissionDeniedGuide('geolocation')));
            } else if (err.code === 2) {
              reject(
                new Error('GPS / Konum bilgisi alınamadı. Konum servisinizin açık olduğundan emin olun.')
              );
            } else {
              reject(new Error('Konum alma süresi doldu.'));
            }
          },
          {
            enableHighAccuracy: false,
            timeout: webTimeoutMs,
            maximumAge: 5 * 60 * 1000,
          }
        );
      });
      return gpsCoords;
    } catch (err: unknown) {
      primaryError =
        err instanceof Error ? err : new Error('GPS / Konum bilgisi alınamadı.');
    }
  } else {
    primaryError = new Error('Cihazınızda konum servisi desteklenmiyor.');
  }

  // Seamless network-based geolocation fallback (works inside Android APK WebView & denied browser GPS)
  const ipCoords = await fetchApproximateLocationByIp();
  if (ipCoords) {
    return ipCoords;
  }

  throw primaryError || new Error('Konum tespit edilemedi. Lütfen internet bağlantınızı kontrol edip tekrar deneyin.');
}

