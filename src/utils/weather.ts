import { hasAppServer } from '../config/appConfig';
import { apiUrl, getCapacitorPlugins } from './nativeBridge';
import { TURKISH_PROVINCES, type TurkishProvince } from './provinces';

export { TURKISH_PROVINCES, type TurkishProvince };

export const DEFAULT_WEATHER_CITY = 'İstanbul';

export function getProvinceByName(cityName?: string): TurkishProvince {
  const target = (cityName || DEFAULT_WEATHER_CITY).trim().toLocaleLowerCase('tr-TR');
  return (
    TURKISH_PROVINCES.find((p) => p.name.toLocaleLowerCase('tr-TR') === target) ||
    TURKISH_PROVINCES.find((p) => p.name === DEFAULT_WEATHER_CITY) ||
    TURKISH_PROVINCES[0]
  );
}

export function findNearestProvinceByCoords(lat: number, lng: number): TurkishProvince {
  let best = TURKISH_PROVINCES[0];
  let bestDistSq = Number.POSITIVE_INFINITY;
  for (const prov of TURKISH_PROVINCES) {
    const dLat = prov.lat - lat;
    const dLng = (prov.lng - lng) * Math.cos((lat * Math.PI) / 180);
    const distSq = dLat * dLat + dLng * dLng;
    if (distSq < bestDistSq) {
      bestDistSq = distSq;
      best = prov;
    }
  }
  return best;
}

export interface LiveWeatherInfo {
  city: string;
  temp: number;
  feelsLike: number;
  weatherCode: number;
  isDay: boolean;
  label: string;
  emoji: string;
  updatedAt: number;
}

export function describeWeatherCode(
  code: number,
  isDay: boolean
): { label: string; emoji: string } {
  if (code === 0) return { label: 'Açık', emoji: isDay ? '☀️' : '🌙' };
  if (code === 1) return { label: 'Az Bulutlu', emoji: isDay ? '🌤️' : '🌙' };
  if (code === 2) return { label: 'Parçalı Bulutlu', emoji: isDay ? '⛅' : '☁️' };
  if (code === 3) return { label: 'Çok Bulutlu', emoji: '☁️' };
  if (code === 45 || code === 48) return { label: 'Sisli', emoji: '🌫️' };
  if (code >= 51 && code <= 57) return { label: 'Çiseleyen', emoji: '🌦️' };
  if (code >= 61 && code <= 67) return { label: 'Yağmurlu', emoji: '🌧️' };
  if (code >= 71 && code <= 77) return { label: 'Karlı', emoji: '❄️' };
  if (code >= 80 && code <= 82) return { label: 'Sağanak', emoji: '🌧️' };
  if (code === 85 || code === 86) return { label: 'Kar Yağışlı', emoji: '🌨️' };
  if (code >= 95 && code <= 99) return { label: 'Fırtınalı', emoji: '⛈️' };
  return { label: 'Bulutlu', emoji: isDay ? '🌤️' : '☁️' };
}

function mapWttrCodeToWmo(wttrCode: number): number {
  if (wttrCode === 113) return 0;
  if (wttrCode === 116) return 2;
  if (wttrCode === 119 || wttrCode === 122) return 3;
  if (wttrCode === 143 || wttrCode === 248 || wttrCode === 260) return 45;
  if (wttrCode >= 176 && wttrCode <= 266) return 51;
  if (wttrCode >= 293 && wttrCode <= 314) return 61;
  if (wttrCode >= 317 && wttrCode <= 338) return 71;
  if (wttrCode >= 353 && wttrCode <= 365) return 80;
  if (wttrCode >= 368 && wttrCode <= 377) return 85;
  if (wttrCode >= 386 && wttrCode <= 395) return 95;
  return 2;
}

const WEATHER_CACHE_KEY = 'VARDIYA_112_WEATHER_CACHE_V1';
const WEATHER_FRESH_MS = 5 * 60 * 1000;
const REQUEST_TIMEOUT_MS = 8000;

// Deduplicate simultaneous weather fetches for the same city
const inFlightRequests = new Map<string, Promise<LiveWeatherInfo | null>>();

export function loadCachedWeather(cityName?: string): LiveWeatherInfo | null {
  try {
    const raw = localStorage.getItem(WEATHER_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as LiveWeatherInfo;
    const targetCity = getProvinceByName(cityName).name;
    if (!parsed || parsed.city !== targetCity || typeof parsed.temp !== 'number') {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function saveCachedWeather(info: LiveWeatherInfo) {
  try {
    localStorage.setItem(WEATHER_CACHE_KEY, JSON.stringify(info));
  } catch {
    // ignore storage quota errors
  }
}

async function fetchJsonWithTimeout(url: string, timeoutMs = REQUEST_TIMEOUT_MS): Promise<any | null> {
  // Prefer native CapacitorHttp plugin inside Android/iOS APKs when installed
  // (bypasses any Android WebView CORS restrictions and uses native OkHttp stack)
  const plugins = getCapacitorPlugins();
  if (plugins?.CapacitorHttp && typeof plugins.CapacitorHttp.get === 'function') {
    try {
      const nativeRes = await plugins.CapacitorHttp.get({
        url,
        connectTimeout: timeoutMs,
        readTimeout: timeoutMs,
        headers: { Accept: 'application/json' },
      });
      if (nativeRes && nativeRes.status >= 200 && nativeRes.status < 300) {
        if (typeof nativeRes.data === 'string') {
          return JSON.parse(nativeRes.data);
        }
        return nativeRes.data;
      }
    } catch {
      // Fall through to standard fetch
    }
  }

  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      cache: 'no-store',
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    window.clearTimeout(timeoutId);
  }
}

function parseOpenMeteoResponse(city: string, payload: any): LiveWeatherInfo | null {
  const cur = payload?.current;
  if (!cur || typeof cur.temperature_2m !== 'number') return null;
  const code = typeof cur.weather_code === 'number' ? cur.weather_code : 0;
  const isDay = cur.is_day !== 0;
  const { label, emoji } = describeWeatherCode(code, isDay);
  return {
    city,
    temp: Math.round(cur.temperature_2m),
    feelsLike:
      typeof cur.apparent_temperature === 'number'
        ? Math.round(cur.apparent_temperature)
        : Math.round(cur.temperature_2m),
    weatherCode: code,
    isDay,
    label,
    emoji,
    updatedAt: Date.now(),
  };
}

function parseWttrResponse(city: string, payload: any): LiveWeatherInfo | null {
  const cur = Array.isArray(payload?.current_condition) ? payload.current_condition[0] : null;
  if (!cur) return null;
  const tempNum = Number(cur.temp_C);
  if (!Number.isFinite(tempNum)) return null;
  const feelsNum = Number(cur.FeelsLikeC);
  const wttrCode = Number(cur.weatherCode) || 116;
  const wmoCode = mapWttrCodeToWmo(wttrCode);
  const hourNow = new Date().getHours();
  const isDay = hourNow >= 6 && hourNow < 19;
  const { label, emoji } = describeWeatherCode(wmoCode, isDay);

  return {
    city,
    temp: Math.round(tempNum),
    feelsLike: Number.isFinite(feelsNum) ? Math.round(feelsNum) : Math.round(tempNum),
    weatherCode: wmoCode,
    isDay,
    label,
    emoji,
    updatedAt: Date.now(),
  };
}

export async function fetchLiveWeatherForCity(
  cityName?: string,
  forceRefresh = false
): Promise<LiveWeatherInfo | null> {
  const province = getProvinceByName(cityName);

  // Return fresh cached data without redundant network requests unless forced
  const cached = loadCachedWeather(province.name);
  if (!forceRefresh && cached && Date.now() - cached.updatedAt < WEATHER_FRESH_MS) {
    return cached;
  }

  // If offline, immediately return cached data without waiting for timeouts
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return cached;
  }

  // Deduplicate concurrent requests for the same city
  const existingPromise = inFlightRequests.get(province.name);
  if (existingPromise) {
    return existingPromise;
  }

  const requestPromise = (async (): Promise<LiveWeatherInfo | null> => {
    const openMeteoUrl = `https://api.open-meteo.com/v1/forecast?latitude=${province.lat}&longitude=${province.lng}&current=temperature_2m,apparent_temperature,weather_code,is_day&timezone=Europe%2FIstanbul`;

    // 1. Primary Direct API: Open-Meteo (fast, reliable, zero API key, native APK compatible)
    const primaryData = await fetchJsonWithTimeout(openMeteoUrl);
    const parsedPrimary = parseOpenMeteoResponse(province.name, primaryData);
    if (parsedPrimary) {
      saveCachedWeather(parsedPrimary);
      return parsedPrimary;
    }

    // 2. Secondary Direct Backup API: wttr.in JSON API (independent provider for APK resilience)
    const wttrUrl = `https://wttr.in/${province.lat},${province.lng}?format=j1`;
    const wttrData = await fetchJsonWithTimeout(wttrUrl);
    const parsedWttr = parseWttrResponse(province.name, wttrData);
    if (parsedWttr) {
      saveCachedWeather(parsedWttr);
      return parsedWttr;
    }

    // 3. Tertiary Backend Proxy API (/api/weather with server-side caching & multi-provider failover)
    const proxyData = hasAppServer()
      ? await fetchJsonWithTimeout(apiUrl(`/api/weather?lat=${province.lat}&lng=${province.lng}`))
      : null;
    const parsedProxy =
      parseOpenMeteoResponse(province.name, proxyData) ||
      parseWttrResponse(province.name, proxyData);
    if (parsedProxy) {
      saveCachedWeather(parsedProxy);
      return parsedProxy;
    }

    return cached;
  })();

  inFlightRequests.set(province.name, requestPromise);
  try {
    return await requestPromise;
  } finally {
    inFlightRequests.delete(province.name);
  }
}

export interface ShiftForecast {
  temp: number;
  label: string;
  rainPercent: number;
  windKmh: number;
}

/** Nöbet başlangıcında ve bitişinde ilin hava tahmini. Cihazın konumu değil, ilin merkezi gönderilir. */
export async function fetchShiftForecast(
  cityName: string | undefined,
  hours: Date[]
): Promise<Array<ShiftForecast | null>> {
  const province = getProvinceByName(cityName);
  const pad = (n: number) => String(n).padStart(2, '0');
  const isoDay = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const sorted = [...hours].sort((a, b) => a.getTime() - b.getTime());
  const payload = await fetchJsonWithTimeout(
    `https://api.open-meteo.com/v1/forecast?latitude=${province.lat}&longitude=${province.lng}` +
      '&hourly=temperature_2m,precipitation_probability,weather_code,wind_speed_10m,is_day' +
      `&start_date=${isoDay(sorted[0])}&end_date=${isoDay(sorted[sorted.length - 1])}&timezone=Europe%2FIstanbul`
  );
  const hourly = payload?.hourly;
  return hours.map((hour) => {
    const i = Array.isArray(hourly?.time)
      ? hourly.time.indexOf(`${isoDay(hour)}T${pad(hour.getHours())}:00`)
      : -1;
    if (i < 0 || typeof hourly.temperature_2m?.[i] !== 'number') return null;
    const { label } = describeWeatherCode(hourly.weather_code?.[i] ?? 0, hourly.is_day?.[i] !== 0);
    return {
      temp: Math.round(hourly.temperature_2m[i]),
      label,
      rainPercent: Math.round(hourly.precipitation_probability?.[i] ?? 0),
      windKmh: Math.round(hourly.wind_speed_10m?.[i] ?? 0),
    };
  });
}
