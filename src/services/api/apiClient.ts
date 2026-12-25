// Centralized Platform-Independent API Client for Web, PWA, Android & iOS (Capacitor)
// Handles environment URL resolution, Firebase Bearer auth, timeouts, offline checks,
// selective retries on transient errors, and optional native CapacitorHttp bridging.

import {
  API_ENDPOINTS,
  API_TIMEOUTS,
  hasAppServer,
  resolveApiBaseUrl,
} from '../../config/appConfig';
import { getAuthHeaders } from '../../firebase';
import {
  getNativePlugin,
  isCapacitorNative,
  isVardiyaShell,
} from '../platform/platformService';

export type ApiErrorCode =
  | 'OFFLINE'
  | 'TIMEOUT'
  | 'UNAUTHORIZED'
  | 'FORBIDDEN'
  | 'RATE_LIMIT'
  | 'VALIDATION'
  | 'NOT_FOUND'
  | 'SERVER_ERROR'
  | 'NETWORK'
  | 'UNKNOWN';

export class ApiError extends Error {
  readonly code: ApiErrorCode;
  readonly status?: number;
  readonly retryable: boolean;

  constructor(
    message: string,
    code: ApiErrorCode,
    options?: { status?: number; retryable?: boolean }
  ) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
    this.status = options?.status;
    this.retryable = Boolean(options?.retryable);
  }
}

export function getApiBaseUrl(): string {
  // Kabuk sayfayı sunucunun kendi adresinde açar; göreli adres doğru sunucuya gider.
  return resolveApiBaseUrl(isCapacitorNative() && !isVardiyaShell());
}

export function apiUrl(path: string): string {
  if (/^https?:\/\//i.test(path)) return path;
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const base = getApiBaseUrl();
  return base ? `${base}${normalizedPath}` : normalizedPath;
}

export function toAbsoluteApiUrl(pathOrUrl: string): string {
  if (/^https?:\/\//i.test(pathOrUrl)) return pathOrUrl;
  const normalizedPath = pathOrUrl.startsWith('/') ? pathOrUrl : `/${pathOrUrl}`;
  const base = getApiBaseUrl();
  if (base) return `${base}${normalizedPath}`;
  if (typeof window !== 'undefined' && window.location?.origin) {
    return `${window.location.origin}${normalizedPath}`;
  }
  return normalizedPath;
}

export interface ApiRequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  headers?: Record<string, string>;
  requiresAuth?: boolean;
  timeoutMs?: number;
  retries?: number;
  retryDelayMs?: number;
  preferNativeHttp?: boolean;
}

function classifyHttpStatus(status: number, serverMessage?: string): ApiError {
  if (status === 401) {
    return new ApiError(
      serverMessage || 'Oturum süresi doldu veya giriş yapmanız gerekiyor.',
      'UNAUTHORIZED',
      { status, retryable: false }
    );
  }
  if (status === 403) {
    return new ApiError(
      serverMessage || 'Bu işlem için yetkiniz bulunmuyor.',
      'FORBIDDEN',
      { status, retryable: false }
    );
  }
  if (status === 429) {
    return new ApiError(
      serverMessage || 'Çok fazla istek gönderildi. Lütfen kısa bir süre bekleyip tekrar deneyin.',
      'RATE_LIMIT',
      { status, retryable: true }
    );
  }
  if (status === 404 || status === 405) {
    return new ApiError(
      serverMessage || 'Bu özellik sunucuda henüz yok. Sunucunun güncellenmesi gerekiyor.',
      'NOT_FOUND',
      { status, retryable: false }
    );
  }
  if (status >= 400 && status < 500) {
    return new ApiError(
      serverMessage || 'Gönderilen veriler geçersiz. Lütfen bilgilerinizi kontrol edin.',
      'VALIDATION',
      { status, retryable: false }
    );
  }
  return new ApiError(
    serverMessage || 'Sunucuda geçici bir sorun oluştu. Lütfen birazdan tekrar deneyin.',
    'SERVER_ERROR',
    { status, retryable: status === 502 || status === 503 || status === 504 }
  );
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms);
  });
}

async function performSingleRequest<T>(
  url: string,
  method: string,
  headers: Record<string, string>,
  body: unknown,
  timeoutMs: number,
  preferNativeHttp: boolean
): Promise<T> {
  // Optional Capacitor native HTTP bridge (OkHttp / URLSession) for APK/IPA builds
  if (preferNativeHttp && isCapacitorNative()) {
    const CapHttp = getNativePlugin('CapacitorHttp');
    if (CapHttp && typeof CapHttp.request === 'function') {
      const nativeRes = await CapHttp.request({
        url: toAbsoluteApiUrl(url),
        method,
        headers,
        data: body,
        connectTimeout: timeoutMs,
        readTimeout: timeoutMs,
      });
      const status = Number(nativeRes?.status || 0);
      const parsedData =
        typeof nativeRes?.data === 'string'
          ? (() => {
              try {
                return JSON.parse(nativeRes.data);
              } catch {
                return { raw: nativeRes.data };
              }
            })()
          : nativeRes?.data;

      if (status < 200 || status >= 300) {
        const msg =
          parsedData && typeof parsedData === 'object' && 'error' in parsedData
            ? String((parsedData as { error?: unknown }).error || '')
            : undefined;
        throw classifyHttpStatus(status || 500, msg || undefined);
      }
      return parsedData as T;
    }
  }

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(url, {
      method,
      headers,
      body: body !== undefined && method !== 'GET' ? JSON.stringify(body) : undefined,
      cache: 'no-store',
      signal: controller.signal,
    });

    const contentType = response.headers.get('content-type') || '';
    const isJson = contentType.includes('application/json');
    const data = isJson ? await response.json().catch(() => null) : null;

    if (!response.ok) {
      const serverMsg =
        data && typeof data === 'object' && 'error' in data
          ? String((data as { error?: unknown }).error || '')
          : undefined;
      throw classifyHttpStatus(response.status, serverMsg || undefined);
    }

    if (!isJson || data === null) {
      throw new ApiError(
        'Sunucudan beklenen yanıt alınamadı. Bağlantınızı kontrol edip tekrar deneyin.',
        'SERVER_ERROR',
        { status: response.status, retryable: true }
      );
    }

    return data as T;
  } catch (err: unknown) {
    if (err instanceof ApiError) throw err;
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new ApiError(
        'Sunucu yanıt süresi doldu. İnternet bağlantınızı kontrol edip tekrar deneyin.',
        'TIMEOUT',
        { retryable: true }
      );
    }
    throw new ApiError(
      'Sunucuya ulaşılamadı. İnternet bağlantınızı kontrol edip tekrar deneyin.',
      'NETWORK',
      { retryable: true }
    );
  } finally {
    window.clearTimeout(timer);
  }
}

export const NO_SERVER_MESSAGE = 'Bu özellik uygulamanın ücretsiz sürümünde yok.';

export async function apiRequest<T>(
  pathOrUrl: string,
  options: ApiRequestOptions = {}
): Promise<T> {
  // Ücretsiz planda sunucu yok: istek ağa çıkmadan biter, çağıran Firestore yoluna ya da hata mesajına geçer.
  if (!hasAppServer() && !/^https?:\/\//i.test(pathOrUrl)) {
    throw new ApiError(NO_SERVER_MESSAGE, 'NOT_FOUND', { retryable: false });
  }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    throw new ApiError(
      'İnternet bağlantısı yok. Çevrimiçi olduğunuzda tekrar deneyin.',
      'OFFLINE',
      { retryable: false }
    );
  }

  const method = options.method || 'GET';
  const timeoutMs = options.timeoutMs ?? API_TIMEOUTS.DEFAULT_MS;
  // Default retry only for safe/idempotent GET requests unless explicitly configured
  const maxRetries = options.retries ?? (method === 'GET' ? 2 : 0);
  const retryDelayMs = options.retryDelayMs ?? 600;
  const targetUrl = apiUrl(pathOrUrl);

  let authHeaders: Record<string, string> = {};
  if (options.requiresAuth !== false) {
    try {
      authHeaders = await getAuthHeaders();
    } catch (authErr: unknown) {
      const msg =
        authErr instanceof Error && authErr.message
          ? authErr.message
          : 'Kimlik veya cihaz güvenlik doğrulaması (App Check) tamamlanamadı.';
      throw new ApiError(msg, 'UNAUTHORIZED', { status: 401, retryable: false });
    }
  }

  const baseHeaders: Record<string, string> =
    options.requiresAuth === false
      ? {
          'Content-Type': 'application/json',
          'X-Requested-With': 'Vardiya112Client',
          Accept: 'application/json',
        }
      : {
          Accept: 'application/json',
          ...authHeaders,
        };

  const mergedHeaders = {
    ...baseHeaders,
    ...(options.headers || {}),
  };

  let lastError: ApiError | null = null;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await performSingleRequest<T>(
        targetUrl,
        method,
        mergedHeaders,
        options.body,
        timeoutMs,
        Boolean(options.preferNativeHttp)
      );
    } catch (err: unknown) {
      const apiErr =
        err instanceof ApiError
          ? err
          : new ApiError(
              err instanceof Error ? err.message : 'Beklenmeyen bağlantı hatası.',
              'UNKNOWN',
              { retryable: false }
            );
      lastError = apiErr;

      if (!apiErr.retryable || attempt >= maxRetries) {
        throw apiErr;
      }

      // Exponential backoff with small jitter
      const backoffMs = retryDelayMs * Math.pow(2, attempt) + Math.floor(Math.random() * 150);
      await sleep(backoffMs);
    }
  }

  throw (
    lastError ||
    new ApiError('Sunucu isteği tamamlanamadı.', 'UNKNOWN', { retryable: false })
  );
}

export function apiGetJson<T>(
  pathOrUrl: string,
  options?: Omit<ApiRequestOptions, 'method' | 'body'>
): Promise<T> {
  return apiRequest<T>(pathOrUrl, { ...options, method: 'GET' });
}

export function apiPostJson<T>(
  pathOrUrl: string,
  body: unknown,
  options?: Omit<ApiRequestOptions, 'method' | 'body'>
): Promise<T> {
  return apiRequest<T>(pathOrUrl, { ...options, method: 'POST', body });
}

export interface ApiHealthStatus {
  ok: boolean;
  environment?: string;
  timestamp?: string;
  uptimeSec?: number;
  services?: {
    geminiConfigured: boolean;
    scheduleAnalyzeReady: boolean;
    voiceTranscribeReady: boolean;
    firestoreAdminReady: boolean;
    firestoreAdminMode: string;
    revocationCheckEnabled: boolean;
    appCheckEnforced: boolean;
    multiInstanceExportMode: string;
    rateLimitStoreMode?: string;
    largeExportStorageMode?: string;
    storageBucketConfigured?: boolean;
  };
}

export async function checkApiHealth(): Promise<ApiHealthStatus> {
  try {
    return await apiGetJson<ApiHealthStatus>(
      API_ENDPOINTS.HEALTH,
      { requiresAuth: false, timeoutMs: 6000, retries: 1 }
    );
  } catch {
    return { ok: false };
  }
}

export function formatFriendlyApiError(err: unknown, fallback = 'İşlem sırasında bir hata oluştu.'): string {
  if (err instanceof ApiError) {
    return err.message;
  }
  if (err instanceof Error && err.message) {
    if (/failed to fetch|networkerror|load failed/i.test(err.message)) {
      return 'Sunucuya ulaşılamadı. İnternet bağlantınızı kontrol edip tekrar deneyin.';
    }
    return err.message;
  }
  return fallback;
}
