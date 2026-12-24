/**
 * Konum yalnız kişi düğmeye bastığında ve bir kez okunur; arka planda izlenmez.
 * İl bulmak için okunan nokta saklanmaz, yalnız en yakın ilin adı ve merkezi kalır.
 */
import { auth } from '../../firebase';
import type { AppSettings } from '../../types';
import { findNearestProvinceByCoords, getProvinceByName } from '../../utils/weather';
import {
  NEW_APK_NEEDED_MESSAGE,
  readDevicePosition,
  requestLocationPermissionExplicitly,
  type CoordinatesResult,
} from '../permissions/permissionService';
import {
  hasModernShell,
  isOutdatedApkShell,
  isShellLocationOn,
  openShellSettings,
  waitForShellResume,
} from '../platform/nativeShell';
import { askPrivacyPrompt, ensureConsent, withdrawConsent } from '../privacy/privacyPrompts';

/** Kişi açıklamada "Vazgeç" dedi; hata gibi gösterilmez. */
export class LocationDeclinedError extends Error {
  constructor() {
    super('Konum kullanılmadı. İlini listeden seçebilirsin.');
  }
}

async function ensurePermission(): Promise<void> {
  if ((await requestLocationPermissionExplicitly()) !== 'denied') return;
  if (!hasModernShell()) {
    throw new Error('Konum izni kapalı. Tarayıcının site ayarlarından konuma izin verip tekrar dene.');
  }
  if (!(await askPrivacyPrompt('location-permission'))) throw new LocationDeclinedError();
  openShellSettings('app');
  await waitForShellResume();
  if ((await requestLocationPermissionExplicitly()) === 'denied') {
    throw new Error('Konum izni hâlâ kapalı. Uygulama izinlerinden Konum\'u açabilirsin.');
  }
}

async function ensureLocationOn(): Promise<void> {
  if (isShellLocationOn() !== false) return;
  if (!(await askPrivacyPrompt('location-off'))) throw new LocationDeclinedError();
  openShellSettings('location');
  await waitForShellResume();
  if (isShellLocationOn() === false) {
    throw new Error('Telefonunun konumu hâlâ kapalı. Açtıktan sonra yeniden dene.');
  }
}

/** Açıklama ve izinlerden geçip konumu bir kez okur. */
export async function readMyLocation(precise = false): Promise<CoordinatesResult> {
  if (isOutdatedApkShell()) throw new Error(NEW_APK_NEEDED_MESSAGE);
  if (!(await ensureConsent('location'))) throw new LocationDeclinedError();
  await ensurePermission();
  await ensureLocationOn();
  return readDevicePosition(precise);
}

/** İl değişince birlikte yazılan alanlar: gün doğumu da ilin merkezine göre hesaplanır. */
export function provinceSettings(
  cityName: string
): Pick<AppSettings, 'weatherCity' | 'autoThemeLat' | 'autoThemeLng'> {
  const province = getProvinceByName(cityName);
  return { weatherCity: province.name, autoThemeLat: province.lat, autoThemeLng: province.lng };
}

export async function findMyProvince() {
  const coords = await readMyLocation();
  return provinceSettings(findNearestProvinceByCoords(coords.lat, coords.lng).name);
}

// ---------------------------------------------------------------------------
// İş yeri: yalnız bu telefonda durur; sunucuya, yedeğe ve başka kimseye gitmez.
// ---------------------------------------------------------------------------

export interface Workplace {
  lat: number;
  lng: number;
}

const workplaceKey = () => `vardiya112.workplace.v1:${auth.currentUser?.uid || 'local'}`;

export function getWorkplace(): Workplace | null {
  try {
    const parsed = JSON.parse(localStorage.getItem(workplaceKey()) || 'null') as Workplace | null;
    return parsed && Number.isFinite(parsed.lat) && Number.isFinite(parsed.lng) ? parsed : null;
  } catch {
    return null;
  }
}

export function saveWorkplace(place: Workplace | null): void {
  try {
    if (place) {
      localStorage.setItem(workplaceKey(), JSON.stringify({ lat: place.lat, lng: place.lng }));
    } else {
      localStorage.removeItem(workplaceKey());
    }
  } catch {
    // Depolama kapalıysa kayıt tutulmaz.
  }
}

/** Rızayı geri alır ve bu telefondaki bütün konum kayıtlarını siler. */
export function forgetLocation(): void {
  saveWorkplace(null);
  withdrawConsent('location');
}

export function distanceKm(a: Workplace, b: Workplace): number {
  const rad = Math.PI / 180;
  const h =
    Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lng - a.lng) * rad) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}
