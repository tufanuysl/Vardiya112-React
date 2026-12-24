// Centralized Device Permissions Service (Web, PWA, Android & iOS via Capacitor)
// Keeps permission queries, native plugin bridges, and user-facing Turkish denial messages in one place.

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
  source?: 'gps';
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

/** WebView bazen hiç yanıt vermez; düğme sonsuza dek dönmesin diye kendi sınırımız da var. */
function readOnce(options: PositionOptions): Promise<CoordinatesResult> {
  return Promise.race([
    queryBrowserGeolocation(options),
    new Promise<never>((_, reject) =>
      window.setTimeout(() => reject({ code: 3 }), (options.timeout || 10_000) + 2_000)
    ),
  ]);
}

/**
 * Konumu bir kez okur. İl bulmak için yaklaşık konum yeterlidir ve hızlıdır; precise yalnız iş yeri
 * gibi tam nokta gereken yerde kullanılır. IP adresinden konum tahmini yapılmaz.
 */
export async function readDevicePosition(precise = false): Promise<CoordinatesResult> {
  const CapGeo = getNativePlugin('Geolocation');
  if (CapGeo && typeof CapGeo.getCurrentPosition === 'function') {
    try {
      const pos = await CapGeo.getCurrentPosition({ enableHighAccuracy: precise, timeout: 10_000, maximumAge: 60_000 });
      if (pos?.coords && typeof pos.coords.latitude === 'number') {
        return { lat: pos.coords.latitude, lng: pos.coords.longitude, source: 'gps' };
      }
    } catch {
      // Tarayıcının kendi konum okuması denenir.
    }
  }
  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    throw new Error('Bu cihaz konum bilgisi veremiyor. İlini listeden seçebilirsin.');
  }

  let failure: { code?: number } | null = null;
  for (const enableHighAccuracy of [precise, !precise]) {
    try {
      return await readOnce({ enableHighAccuracy, timeout: 10_000, maximumAge: precise ? 60_000 : 600_000 });
    } catch (err: unknown) {
      failure = err as { code?: number } | null;
      if (failure?.code === 1) throw new Error(getPermissionDeniedGuide('geolocation'));
    }
  }
  throw new Error(
    failure?.code === 2
      ? 'Telefonunun konumu kapalı görünüyor. Bildirim panelini indirip Konum\'u aç, sonra yeniden dene.'
      : 'Konum zamanında bulunamadı. Pencere kenarında ya da dışarıda yeniden dene, istersen ilini listeden seç.'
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
        await readDevicePosition();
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
