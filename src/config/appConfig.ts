// Centralized Environment & API Configuration for Web, PWA, Android & iOS (Capacitor)
// Keeps server endpoints, environment routing, and HTTPS safety rules in one place.

import { APP_SERVER_ENABLED, DEFAULT_API_HOST, STATIC_WEB_HOSTS } from './deployment';

export type AppEnvironment = 'development' | 'staging' | 'production';

export const DEFAULT_CLOUD_API_BASE = `https://${DEFAULT_API_HOST}`;

const PREF_KEY_API_BASE = 'VARDIYA_112_API_BASE_URL';

export const API_TIMEOUTS = {
  DEFAULT_MS: 15_000,
  UPLOAD_MS: 25_000,
  APK_BUILD_MS: 240_000,
  DESKTOP_BUILD_MS: 360_000,
  AI_ANALYSIS_MS: 50_000,
  VOICE_TRANSCRIBE_MS: 30_000,
  WEATHER_MS: 8_000,
} as const;

export const API_ENDPOINTS = {
  HEALTH: '/api/health',
  APP_VERSION: '/api/app-version',
  APP_UPDATES_STREAM: '/api/app-updates/stream',
  APP_RELEASE_OTA_BUNDLE: '/api/app-releases/ota-bundle',
  APP_RELEASE_OTA_BUILD: '/api/app-releases/ota/build',
  APP_RELEASE_BUILD: '/api/app-releases/android/build',
  APP_RELEASE_UPLOAD: '/api/app-releases/android/upload',
  APP_RELEASE_PUBLISH: '/api/app-releases/publish',
  APP_RELEASE_NOTIFY: '/api/app-releases/notify',
  APP_RELEASE_REFRESH_URL: '/api/app-releases/refresh-url',
  DESKTOP_RELEASE_STATUS: '/api/app-releases/desktop/status',
  DESKTOP_RELEASE_BUILD: '/api/app-releases/desktop/build',
  DESKTOP_RELEASE_DOWNLOAD_TOKEN: '/api/app-releases/desktop/download-token',
  DESKTOP_RELEASE_DOWNLOAD: '/api/app-releases/desktop/download',
  DEVICES_HEARTBEAT: '/api/devices/heartbeat',
  DEVICES_LIST: '/api/devices',
  DEVICES_PUSH_UPDATE: '/api/devices/push-update',
  SHIFT_SCHEDULE_ANALYZE: '/api/shift-schedule/analyze',
  CALENDAR_ICS: '/api/calendar/ics',
  CALENDAR_FEED: '/api/calendar/feed',
  CALENDAR_IMAGE: '/api/calendar/image',
  CALENDAR_PDF: '/api/calendar/pdf',
  VOICE_TRANSCRIBE: '/api/voice/transcribe',
  WEATHER: '/api/weather',
  DEVELOPER_FEEDBACK: '/api/developer-feedback',
} as const;

export function getAppEnvironment(): AppEnvironment {
  const raw = String(import.meta.env.VITE_APP_ENV || import.meta.env.MODE || 'development')
    .trim()
    .toLowerCase();
  if (raw === 'production' || raw === 'prod') return 'production';
  if (raw === 'staging' || raw === 'test' || raw === 'preview') return 'staging';
  return 'development';
}

export function isProductionBuild(): boolean {
  return getAppEnvironment() === 'production' || Boolean(import.meta.env.PROD);
}

/**
 * Validates that an API base URL is safe to use:
 * - Always allows HTTPS on trusted Cloud Run / current host / explicit env host.
 * - Blocks plain HTTP in production (only localhost/127.0.0.1 permitted in local dev).
 */
export function isTrustedApiBaseUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol === 'https:') {
      if (parsed.hostname.endsWith('.run.app')) return true;
      if (typeof window !== 'undefined' && parsed.hostname === window.location?.hostname) {
        return true;
      }
      // Allow custom production HTTPS domains configured via build-time VITE_API_BASE_URL*
      const configuredHosts = [
        import.meta.env.VITE_API_BASE_URL,
        import.meta.env.VITE_API_BASE_URL_DEV,
        import.meta.env.VITE_API_BASE_URL_STAGING,
        import.meta.env.VITE_API_BASE_URL_PROD,
      ]
        .filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
        .map((v) => {
          try {
            return new URL(v.trim()).hostname;
          } catch {
            return '';
          }
        })
        .filter(Boolean);
      return configuredHosts.includes(parsed.hostname);
    }

    if (
      parsed.protocol === 'http:' &&
      !isProductionBuild() &&
      (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1')
    ) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

export function getCustomApiBaseUrl(): string {
  try {
    if (typeof localStorage === 'undefined') return '';
    const stored = localStorage.getItem(PREF_KEY_API_BASE)?.trim() || '';
    if (!stored) return '';
    if (!isTrustedApiBaseUrl(stored)) {
      localStorage.removeItem(PREF_KEY_API_BASE);
      return '';
    }
    return stored.replace(/\/+$/, '');
  } catch {
    return '';
  }
}

export function setCustomApiBaseUrl(url: string): void {
  try {
    if (typeof localStorage === 'undefined') return;
    const clean = url.trim().replace(/\/+$/, '');
    if (clean && isTrustedApiBaseUrl(clean)) {
      localStorage.setItem(PREF_KEY_API_BASE, clean);
    } else {
      localStorage.removeItem(PREF_KEY_API_BASE);
    }
  } catch {
    // Ignore storage restrictions
  }
}

function getEnvSpecificApiBaseUrl(): string {
  const env = getAppEnvironment();
  const candidates =
    env === 'production'
      ? [import.meta.env.VITE_API_BASE_URL_PROD, import.meta.env.VITE_API_BASE_URL]
      : env === 'staging'
      ? [import.meta.env.VITE_API_BASE_URL_STAGING, import.meta.env.VITE_API_BASE_URL]
      : [import.meta.env.VITE_API_BASE_URL_DEV, import.meta.env.VITE_API_BASE_URL];

  for (const raw of candidates) {
    if (typeof raw === 'string' && raw.trim()) {
      const clean = raw.trim().replace(/\/+$/, '');
      if (isTrustedApiBaseUrl(clean)) {
        return clean;
      }
    }
  }
  return '';
}

/** Uygulama yalnız dosya sunan sabit adreste mi açıldı? Orada `/api` yoktur. */
export function isStaticWebHost(): boolean {
  return typeof window !== 'undefined' && STATIC_WEB_HOSTS.includes(window.location?.hostname || '');
}

/** Sunucu (server.ts) yayında mı? Ücretsiz planda değildir; bkz. deployment.ts. */
export function hasAppServer(): boolean {
  return APP_SERVER_ENABLED;
}

/**
 * Sayfa AI Studio önizlemesinde mi (ya da geliştirme bilgisayarında mı) açık? Orada server.ts aynı adreste çalışır
 * ve APK hazırlar. Uygulamanın öteki bölümleri o sunucuyu kullanmaz; yalnız Güncelleme sayfası sorar.
 */
export function isBuildServerHost(): boolean {
  const host = typeof window !== 'undefined' ? window.location?.hostname || '' : '';
  return host.endsWith('.run.app') || host === 'localhost' || host === '127.0.0.1';
}

export function resolveApiBaseUrl(isNativePlatform: boolean): string {
  const custom = getCustomApiBaseUrl();
  if (custom) return custom;

  const envUrl = getEnvSpecificApiBaseUrl();
  if (envUrl) return envUrl;

  const isElectronDesktopRuntime =
    typeof window !== 'undefined' &&
    (Boolean((window as unknown as { vardiyaDesktop?: { isDesktop?: boolean } }).vardiyaDesktop?.isDesktop) ||
      (typeof navigator !== 'undefined' && /\bElectron\//i.test(navigator.userAgent || '')));

  if (isNativePlatform || isElectronDesktopRuntime) {
    return DEFAULT_CLOUD_API_BASE;
  }

  return '';
}
