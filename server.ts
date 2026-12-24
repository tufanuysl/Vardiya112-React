import {delegate, DelegationError} from './delegation.ts';
import express, { type Request, type Response, type NextFunction } from 'express';
import crypto from 'crypto';
import { execFile } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import { promisify } from 'util';
import zlib from 'zlib';
import { GoogleGenAI, Type } from '@google/genai';
import nodemailer from 'nodemailer';
import type {
  AdminPermissionKey,
  AppUpdatePlatform,
  AuthorizedAdminDoc,
  CloudAppReleaseDoc,
  InstitutionUnitDoc,
  ApkBuildRequirement,
  ServerApkInfo,
  ServerAppVersionManifest,
  ServerOtaInfo,
} from './src/types.ts';
import {
  type AdminTargetScope,
  hasAdminPermission,
  isKnownPermissionKey,
  isVerifiedSuperAdminUser,
  resolveEffectivePermissions,
} from './src/utils/adminPermissions.ts';
import {
  ANDROID_APK_MIME_TYPE,
  ANDROID_APPLICATION_ID,
  APP_UPDATE_SCHEMA_VERSION,
  EXPECTED_APK_SIGNING_CERT_SHA256,
  formatVersionLabel,
  isTrustedApkDownloadUrl,
  isTrustedIosStoreUrl,
  isValidApkPatchableVersionName,
  normalizeSha256Hex,
  normalizeSigningCertSha256,
  normalizeVersionName,
  parseVersionCodeFromVersion,
  suggestNextApkVersion,
} from './src/utils/appUpdateManifest.ts';
import { inspectApkBuffer, type InspectedApkMetadata } from './src/utils/apkInspector.ts';
import { getApps, initializeApp, type App as FirebaseAdminApp } from 'firebase-admin/app';
import { getAppCheck as getAdminAppCheck } from 'firebase-admin/app-check';
import { getAuth as getAdminAuth } from 'firebase-admin/auth';
import {
  FieldValue,
  Timestamp as AdminTimestamp,
  getFirestore as getAdminFirestore,
  type Firestore as AdminFirestore,
  type Transaction as AdminTransaction,
} from 'firebase-admin/firestore';
import { getStorage as getAdminStorage } from 'firebase-admin/storage';
import type { Firestore as ClientFirestore } from 'firebase/firestore';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const app = express();
const PORT = Number(process.env.PORT) || 3000;
const IS_PRODUCTION = process.env.NODE_ENV === 'production';
const FIREBASE_PROJECT_ID = 'vardiya112';

// Hide Express fingerprint and trust reverse proxy (Cloud Run / AI Studio proxy)
app.disable('x-powered-by');
app.set('trust proxy', 1);

// ============================================================================
// 1. SUSPICIOUS ACTIVITY AUDIT LOGGER (In-memory bounded ring buffer + console)
// ============================================================================
interface SecurityAuditEntry {
  timestamp: string;
  level: 'WARN' | 'BLOCK';
  event: string;
  ipHash: string;
  method: string;
  path: string;
  reason: string;
}

const securityAuditLog: SecurityAuditEntry[] = [];
const MAX_AUDIT_LOG_ENTRIES = 200;

function getClientIp(req: Request): string {
  // Rely strictly on Express proxy-aware `req.ip` (governed by `app.set('trust proxy', 1)`),
  // NEVER manually parsing attacker-controlled leftmost `X-Forwarded-For` values.
  const trustedIp = typeof req.ip === 'string' ? req.ip.trim() : '';
  if (trustedIp) {
    return trustedIp;
  }
  const remoteAddr = typeof req.socket?.remoteAddress === 'string' ? req.socket.remoteAddress.trim() : '';
  return remoteAddr || 'unknown';
}

function hashIpForAudit(ip: string): string {
  return crypto.createHash('sha256').update(`${ip}:vardiya112-audit`).digest('hex').slice(0, 12);
}

function logSecurityEvent(
  level: 'WARN' | 'BLOCK',
  event: string,
  req: Request,
  reason: string
): void {
  const entry: SecurityAuditEntry = {
    timestamp: new Date().toISOString(),
    level,
    event,
    ipHash: hashIpForAudit(getClientIp(req)),
    method: req.method,
    path: req.originalUrl || req.path,
    reason,
  };
  securityAuditLog.push(entry);
  if (securityAuditLog.length > MAX_AUDIT_LOG_ENTRIES) {
    securityAuditLog.shift();
  }
  console.warn(
    `[SECURITY:${entry.level}] ${entry.event} | ip=${entry.ipHash} | ${entry.method} ${entry.path} | ${entry.reason}`
  );
}

// ============================================================================
// 2. HTTPS ENFORCEMENT & SECURITY HEADERS
// ============================================================================
app.use((req: Request, res: Response, next: NextFunction) => {
  // Enforce HTTPS in production behind Cloud Run proxy
  const forwardedProto = req.headers['x-forwarded-proto'];
  if (IS_PRODUCTION && forwardedProto === 'http') {
    logSecurityEvent('BLOCK', 'INSECURE_HTTP_REQUEST', req, 'Plain HTTP request in production');
    if (req.method === 'GET' || req.method === 'HEAD') {
      const host = req.headers['x-forwarded-host'] || req.headers.host || '';
      res.redirect(301, `https://${host}${req.originalUrl}`);
      return;
    }
    res.status(403).json({ error: 'Güvenli bağlantı (HTTPS) zorunludur.' });
    return;
  }

  // Standard hardened security headers (compatible with AI Studio preview iframe & Firebase Auth popups)
  res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-DNS-Prefetch-Control', 'off');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(self), payment=(), usb=(), microphone=(self), geolocation=(self)');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
  next();
});

// ============================================================================
// 3. STRICT CORS ALLOWLIST & CSRF PROTECTION
// ============================================================================
const STATIC_TRUSTED_ORIGINS = new Set<string>([
  'https://ais-dev-5pef5obhvgovpp2guu4e54-398735320015.europe-west1.run.app',
  'https://ais-pre-5pef5obhvgovpp2guu4e54-398735320015.europe-west1.run.app',
  'https://ais-mob-5pef5obhvgovpp2guu4e54-398735320015.europe-west1.run.app',
  'https://vardiya112-210334845324.europe-west1.run.app',
  'https://vardiya112-695298772500.europe-west1.run.app',
  'https://vardiya112-staging.firebaseapp.com',
  'https://vardiya112-staging.web.app',
  'https://vardiya112.firebaseapp.com',
  'https://vardiya112.web.app',
  'capacitor://localhost',
  'ionic://localhost',
  'http://localhost',
  'https://localhost',
  'http://localhost:3000',
  'http://127.0.0.1:3000',
  'http://localhost:41720',
  'http://127.0.0.1:41720',
  'http://localhost:41721',
  'http://localhost:41722',
  'http://localhost:41723',
  'http://localhost:41724',
  'http://localhost:41725',
]);

// Allow optional comma-separated HTTPS origins from ALLOWED_CORS_ORIGINS env var (e.g. custom domain / staging)
const extraCorsOrigins = (process.env.ALLOWED_CORS_ORIGINS || '')
  .split(',')
  .map((item) => item.trim())
  .filter(Boolean);
for (const origin of extraCorsOrigins) {
  try {
    const parsed = new URL(origin);
    if (parsed.protocol === 'https:' || parsed.protocol === 'capacitor:' || !IS_PRODUCTION) {
      STATIC_TRUSTED_ORIGINS.add(parsed.origin);
    }
  } catch {
    // Ignore malformed origin entries
  }
}

function isTrustedOrigin(origin: string | undefined, req: Request): boolean {
  if (!origin) return true; // Same-origin navigation / non-CORS request
  if (STATIC_TRUSTED_ORIGINS.has(origin)) return true;

  try {
    const parsed = new URL(origin);
    const reqHost = String(req.headers['x-forwarded-host'] || req.headers.host || '')
      .split(',')[0]
      .trim();
    if (reqHost && parsed.host === reqHost) {
      return true;
    }
  } catch {
    return false;
  }
  return false;
}

app.use((req: Request, res: Response, next: NextFunction) => {
  const origin = req.headers.origin;
  res.setHeader('Vary', 'Origin');

  if (origin) {
    if (isTrustedOrigin(origin, req)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
      res.setHeader(
        'Access-Control-Allow-Headers',
        'Content-Type, Authorization, X-Requested-With, X-Firebase-AppCheck, X-Release-Title, X-Release-Notes, X-Release-Meta-Encoding, X-Force-Update, X-Min-Supported-Version-Code, X-Build-Id, X-Ios-Store-Url'
      );
      res.setHeader('Access-Control-Max-Age', '600');
    } else if (req.path.startsWith('/api/')) {
      logSecurityEvent('BLOCK', 'CORS_ORIGIN_REJECTED', req, `Untrusted origin: ${origin}`);
      res.status(403).json({ error: 'Bu kaynaktan erişime izin verilmiyor (CORS).' });
      return;
    }
  }

  if (req.method === 'OPTIONS') {
    res.sendStatus(204);
    return;
  }

  // CSRF protection for state-changing / API POST requests:
  // Require custom header X-Requested-With: Vardiya112Client or verified trusted Origin + JSON content-type
  if (req.path.startsWith('/api/') && req.method !== 'GET' && req.method !== 'HEAD') {
    const requestedWith = req.headers['x-requested-with'];
    const contentType = String(req.headers['content-type'] || '');
    const hasCustomHeader = requestedWith === 'Vardiya112Client';
    const hasTrustedOriginAndJson =
      Boolean(origin) && isTrustedOrigin(origin, req) && contentType.includes('application/json');

    if (!hasCustomHeader && !hasTrustedOriginAndJson) {
      logSecurityEvent(
        'BLOCK',
        'CSRF_GUARD_TRIGGERED',
        req,
        'Missing X-Requested-With header or untrusted Content-Type on state-changing API call'
      );
      res.status(403).json({ error: 'Geçersiz güvenlik başlığı (CSRF koruması).' });
      return;
    }
  }

  next();
});

// Tightened payload limit (16 MB max JSON body for general routes; dedicated 48 MB parser on APK upload route)
const globalJsonParser = express.json({ limit: '16mb' });
app.use((req: Request, res: Response, next: NextFunction) => {
  if (req.path === '/api/app-releases/android/upload') {
    next();
    return;
  }
  globalJsonParser(req, res, next);
});

// ============================================================================
// 4. SLIDING-WINDOW PER-IP RATE LIMITER (Multi-Instance Firestore + Local Fallback)
// ============================================================================
interface RateBucket {
  count: number;
  resetAt: number;
}

const rateBuckets = new Map<string, RateBucket>();
const MAX_RATE_BUCKET_KEYS = 5000;

export function clearLocalRateLimitBucketsForTests(): void {
  if (IS_PRODUCTION) {
    throw new Error('FORBIDDEN: Local rate-limit bucket reset is only allowed in test environments.');
  }
  rateBuckets.clear();
}

function createRateLimiter(options: {
  windowMs: number;
  maxRequests: number;
  routeLabel: string;
}) {
  return async (req: Request, res: Response, next: NextFunction) => {
    const now = Date.now();
    const clientIp = getClientIp(req);
    const adminDb = resolveAuthoritativeAdminFirestore();

    // Multi-instance Cloud Run / Emulator path: enforce shared sliding window in Firestore `securityRateLimits`
    if (adminDb) {
      const bucketHash = crypto
        .createHash('sha256')
        .update(`${options.routeLabel}:${clientIp}`)
        .digest('hex')
        .slice(0, 32);
      const bucketId = `http_${options.routeLabel.replace(/[^a-zA-Z0-9_-]/g, '_')}_${bucketHash}`;
      const bucketRef = adminDb.collection('securityRateLimits').doc(bucketId);

      try {
        const result = await adminDb.runTransaction(async (tx) => {
          const snap = await tx.get(bucketRef);
          if (!snap.exists) {
            const expiresAtMs = now + options.windowMs;
            tx.set(bucketRef, {
              bucketId,
              scopeType: 'IP',
              routeLabel: options.routeLabel,
              count: 1,
              windowStartMs: now,
              expiresAtMs,
              expiresAt: AdminTimestamp.fromMillis(expiresAtMs),
              updatedAt: FieldValue.serverTimestamp(),
            });
            return { allowed: true, count: 1, expiresAtMs };
          }
          const data = snap.data() as { count?: number; expiresAtMs?: number };
          if (typeof data.expiresAtMs !== 'number' || data.expiresAtMs <= now) {
            const expiresAtMs = now + options.windowMs;
            tx.set(bucketRef, {
              bucketId,
              scopeType: 'IP',
              routeLabel: options.routeLabel,
              count: 1,
              windowStartMs: now,
              expiresAtMs,
              expiresAt: AdminTimestamp.fromMillis(expiresAtMs),
              updatedAt: FieldValue.serverTimestamp(),
            });
            return { allowed: true, count: 1, expiresAtMs };
          }
          const nextCount = (typeof data.count === 'number' ? data.count : 0) + 1;
          if (nextCount > options.maxRequests) {
            return { allowed: false, count: nextCount, expiresAtMs: data.expiresAtMs };
          }
          tx.update(bucketRef, {
            count: nextCount,
            updatedAt: FieldValue.serverTimestamp(),
          });
          return { allowed: true, count: nextCount, expiresAtMs: data.expiresAtMs };
        });

        const remaining = Math.max(0, options.maxRequests - result.count);
        res.setHeader('X-RateLimit-Limit', String(options.maxRequests));
        res.setHeader('X-RateLimit-Remaining', String(remaining));
        res.setHeader('X-RateLimit-Store', 'firestore-distributed');

        if (!result.allowed) {
          const retryAfterSec = Math.max(1, Math.ceil((result.expiresAtMs - now) / 1000));
          res.setHeader('Retry-After', String(retryAfterSec));
          logSecurityEvent(
            'BLOCK',
            'RATE_LIMIT_EXCEEDED',
            req,
            `Exceeded ${options.maxRequests} req/${options.windowMs}ms on ${options.routeLabel} (distributed)`
          );
          res.status(429).json({
            error: `Çok fazla istek gönderildi. Lütfen ${retryAfterSec} saniye bekleyip tekrar deneyin.`,
          });
          return;
        }
        next();
        return;
      } catch {
        // Fall through to bounded per-instance limiter if Firestore transiently fails on non-invitation routes
      }
    }

    if (rateBuckets.size > MAX_RATE_BUCKET_KEYS) {
      for (const [k, v] of rateBuckets.entries()) {
        if (now > v.resetAt) rateBuckets.delete(k);
      }
    }

    const key = `${options.routeLabel}:${clientIp}`;
    const existing = rateBuckets.get(key);

    if (!existing || now > existing.resetAt) {
      rateBuckets.set(key, { count: 1, resetAt: now + options.windowMs });
      res.setHeader('X-RateLimit-Limit', String(options.maxRequests));
      res.setHeader('X-RateLimit-Remaining', String(options.maxRequests - 1));
      res.setHeader('X-RateLimit-Store', 'in-memory-local');
      next();
      return;
    }

    existing.count += 1;
    const remaining = Math.max(0, options.maxRequests - existing.count);
    res.setHeader('X-RateLimit-Limit', String(options.maxRequests));
    res.setHeader('X-RateLimit-Remaining', String(remaining));
    res.setHeader('X-RateLimit-Store', 'in-memory-local');

    if (existing.count > options.maxRequests) {
      const retryAfterSec = Math.max(1, Math.ceil((existing.resetAt - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      logSecurityEvent(
        'BLOCK',
        'RATE_LIMIT_EXCEEDED',
        req,
        `Exceeded ${options.maxRequests} req/${options.windowMs}ms on ${options.routeLabel}`
      );
      res.status(429).json({
        error: `Çok fazla istek gönderildi. Lütfen ${retryAfterSec} saniye bekleyip tekrar deneyin.`,
      });
      return;
    }

    next();
  };
}

const aiRateLimiter = createRateLimiter({
  windowMs: 60_000,
  maxRequests: 12,
  routeLabel: 'ai-endpoint',
});

const exportRateLimiter = createRateLimiter({
  windowMs: 60_000,
  maxRequests: 60,
  routeLabel: 'export-weather',
});

const desktopChunkRateLimiter = createRateLimiter({
  windowMs: 60_000,
  maxRequests: 240,
  routeLabel: 'desktop-chunk-download',
});

const feedbackRateLimiter = createRateLimiter({
  windowMs: 10 * 60_000,
  maxRequests: 8,
  routeLabel: 'developer-feedback',
});

// ============================================================================
// 5. SERVER-SIDE FIREBASE ID TOKEN VERIFICATION (Cryptographic RS256 Check)
// ============================================================================
const GOOGLE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';
let cachedGoogleCerts: { certs: Record<string, string>; expiresAt: number } | null = null;

async function getGooglePublicCerts(forceRefresh = false): Promise<Record<string, string>> {
  const now = Date.now();
  if (!forceRefresh && cachedGoogleCerts && now < cachedGoogleCerts.expiresAt) {
    return cachedGoogleCerts.certs;
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);
  try {
    const response = await fetch(GOOGLE_CERTS_URL, { signal: controller.signal });
    if (!response.ok) {
      throw new Error(`Failed to fetch Google certs: ${response.status}`);
    }
    const certs = (await response.json()) as Record<string, string>;
    cachedGoogleCerts = {
      certs,
      expiresAt: now + 60 * 60 * 1000, // 1 hour cache
    };
    return certs;
  } finally {
    clearTimeout(timeout);
  }
}

function decodeBase64UrlJson<T>(segment: string): T | null {
  try {
    const json = Buffer.from(segment, 'base64url').toString('utf-8');
    return JSON.parse(json) as T;
  } catch {
    return null;
  }
}

export interface VerifiedFirebaseTokenUser {
  uid: string;
  email?: string;
  emailVerified: boolean;
  rawToken: string;
}

export interface LargeExportStorageAdapter {
  upload(params: {
    objectPath: string;
    buffer: Buffer;
    mimeType: string;
    filename: string;
  }): Promise<void>;
  download(objectPath: string): Promise<Buffer | null>;
  getSignedReadUrl?(params: {
    objectPath: string;
    expiresAtMs: number;
    filename: string;
    mimeType: string;
    inline: boolean;
  }): Promise<string | null>;
  exists?(objectPath: string): Promise<boolean>;
  getMetadata?(objectPath: string): Promise<{ sizeBytes: number; contentType?: string; updatedAt?: string } | null>;
}

interface ServerAdminTestOverrides {
  verifyIdToken?: ((idToken: string) => Promise<VerifiedFirebaseTokenUser | null>) | null;
  fetchAdminDoc?: ((email: string, idToken: string) => Promise<AuthorizedAdminDoc | null>) | null;
  fetchUnitDoc?: ((unitId: string, idToken?: string) => Promise<InstitutionUnitDoc | null>) | null;
  resolveUserDb?: ((user: VerifiedFirebaseTokenUser) => ClientFirestore | null) | null;
  db?: ClientFirestore | null;
  adminDb?: AdminFirestore | null;
  forceFirestoreUnavailable?: boolean | null;
  firestoreProjectId?: string | null;
  generateContentOverride?:
    | ((params: { model: string; contents: unknown; config?: unknown }) => Promise<{ text?: string }>)
    | null;
  checkTokenRevoked?: ((uid: string, rawToken: string) => Promise<boolean>) | null;
  verifyAppCheckToken?: ((token: string) => Promise<{ appId?: string } | null>) | null;
  storageExportAdapter?: LargeExportStorageAdapter | null;
  appReleaseStorageAdapter?: LargeExportStorageAdapter | null;
  runLocalApkBuilder?:
    | ((params: {
        version: string;
        versionName: string;
        versionCode: number;
        releaseTitle: string;
      }) => Promise<{ apkBuf: Buffer; buildId: string; builtAt: string }>)
    | null;
}

let serverAdminTestOverrides: ServerAdminTestOverrides | null = null;

export function setServerAdminTestOverrides(overrides: ServerAdminTestOverrides | null): void {
  if (IS_PRODUCTION && overrides !== null) {
    throw new Error('FORBIDDEN: Server admin test overrides cannot be enabled in production.');
  }
  serverAdminTestOverrides = overrides;
}

function isStagingServerRuntime(): boolean {
  const appEnv = (process.env.APP_ENV || process.env.VITE_APP_ENV || '').trim().toLowerCase();
  const kService = (process.env.K_SERVICE || '').trim().toLowerCase();
  const explicitProject = (process.env.FIREBASE_PROJECT_ID || '').trim().toLowerCase();
  return appEnv === 'staging' || kService.includes('staging') || explicitProject.includes('-staging');
}

function getActiveFirebaseProjectId(): string {
  const emulatorHost = (process.env.FIRESTORE_EMULATOR_HOST || '').trim();
  const storageEmulatorHost = (process.env.STORAGE_EMULATOR_HOST || '').trim();
  if (emulatorHost || storageEmulatorHost) {
    return (
      (serverAdminTestOverrides?.firestoreProjectId || '').trim() ||
      (process.env.FIREBASE_PROJECT_ID || '').trim() ||
      'demo-vardiya112'
    );
  }

  const explicit =
    (serverAdminTestOverrides?.firestoreProjectId || '').trim() ||
    (process.env.FIREBASE_PROJECT_ID || '').trim() ||
    (process.env.GCLOUD_PROJECT || '').trim() ||
    (process.env.GOOGLE_CLOUD_PROJECT || '').trim();

  if (isStagingServerRuntime()) {
    if (!explicit || explicit === FIREBASE_PROJECT_ID || !explicit.includes('-staging')) {
      return '';
    }
    return explicit;
  }

  return explicit || FIREBASE_PROJECT_ID;
}

function getActiveStorageBucketName(): string {
  const explicit = (process.env.FIREBASE_STORAGE_BUCKET || '').trim();
  if (explicit) return explicit;
  const projectId = getActiveFirebaseProjectId();
  if (!projectId) return '';
  return `${projectId}.firebasestorage.app`;
}

function isAiStudioPreviewRuntime(): boolean {
  if (IS_PRODUCTION) return false;
  const kService = (process.env.K_SERVICE || '').trim();
  return /^ais-(dev|pre|mob)-/i.test(kService);
}

function isRealCloudRunDeployment(): boolean {
  if (process.env.STAGE3_TEST_IMPORT === '1') return false;
  if (IS_PRODUCTION) return true;
  const kService = (process.env.K_SERVICE || '').trim();
  return Boolean(kService) && !isAiStudioPreviewRuntime();
}

function isGcsSignedUrlRedirectEnabled(): boolean {
  const flag = (process.env.USE_GCS_SIGNED_URL_REDIRECT || '').trim().toLowerCase();
  if (flag === 'true' || flag === '1') return true;
  if (flag === 'false' || flag === '0') return false;
  return isRealCloudRunDeployment();
}

function isRevocationCheckEnabled(): boolean {
  const flag = (process.env.ENABLE_FIREBASE_REVOCATION_CHECK || '').trim().toLowerCase();
  if (flag === 'true' || flag === '1') return true;
  if (flag === 'false' || flag === '0') return false;
  return isRealCloudRunDeployment();
}

function isAppCheckEnforced(): boolean {
  const flag = (process.env.ENFORCE_APP_CHECK || '').trim().toLowerCase();
  return flag === 'true' || flag === '1';
}

async function requireAppCheckIfEnforced(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  if (!isAppCheckEnforced()) {
    next();
    return;
  }
  const appCheckToken =
    typeof req.headers['x-firebase-appcheck'] === 'string'
      ? req.headers['x-firebase-appcheck'].trim()
      : '';
  if (!appCheckToken || appCheckToken.length < 20) {
    logSecurityEvent('BLOCK', 'MISSING_APP_CHECK_TOKEN', req, 'X-Firebase-AppCheck header required');
    res.status(401).json({
      code: 'APP_CHECK_REQUIRED',
      error: 'Uygulama doğrulama belirteci (App Check) eksik veya geçersiz.',
    });
    return;
  }

  // Test override (strictly blocked in production via setServerAdminTestOverrides)
  if (!IS_PRODUCTION && serverAdminTestOverrides?.verifyAppCheckToken) {
    try {
      const verified = await serverAdminTestOverrides.verifyAppCheckToken(appCheckToken);
      if (!verified) {
        logSecurityEvent('BLOCK', 'INVALID_APP_CHECK_TOKEN', req, 'App Check verification failed');
        res.status(401).json({
          code: 'APP_CHECK_INVALID',
          error: 'Uygulama doğrulama belirteci (App Check) doğrulanamadı.',
        });
        return;
      }
      next();
      return;
    } catch {
      logSecurityEvent('BLOCK', 'INVALID_APP_CHECK_TOKEN', req, 'App Check verification threw');
      res.status(401).json({
        code: 'APP_CHECK_INVALID',
        error: 'Uygulama doğrulama belirteci (App Check) doğrulanamadı.',
      });
      return;
    }
  }

  // Cryptographic Firebase Admin App Check verification (fail-closed if Admin SDK unavailable)
  const adminApp = resolveAuthoritativeAdminApp();
  if (!adminApp) {
    logSecurityEvent(
      'BLOCK',
      'APP_CHECK_VERIFIER_UNAVAILABLE',
      req,
      'ENFORCE_APP_CHECK=true but Admin SDK app is unavailable (fail-closed)'
    );
    res.status(503).json({
      code: 'APP_CHECK_UNAVAILABLE',
      error: 'Uygulama doğrulama servisi (App Check) şu an kullanılamıyor.',
    });
    return;
  }

  try {
    await getAdminAppCheck(adminApp).verifyToken(appCheckToken);
    next();
  } catch {
    logSecurityEvent(
      'BLOCK',
      'INVALID_APP_CHECK_TOKEN',
      req,
      'Firebase Admin App Check cryptographic verification failed'
    );
    res.status(401).json({
      code: 'APP_CHECK_INVALID',
      error: 'Uygulama doğrulama belirteci (App Check) geçersiz veya süresi dolmuş.',
    });
  }
}

async function verifyFirebaseIdToken(idToken: string): Promise<VerifiedFirebaseTokenUser | null> {
  if (serverAdminTestOverrides?.verifyIdToken) {
    const user = await serverAdminTestOverrides.verifyIdToken(idToken);
    if (!user) return null;
    if (serverAdminTestOverrides?.checkTokenRevoked) {
      const revoked = await serverAdminTestOverrides.checkTokenRevoked(user.uid, idToken);
      if (revoked) return null;
    }
    return user;
  }

  // On Cloud Run staging/production (or Auth Emulator) with Firebase Admin ADC & revocation check enabled,
  // lazily initialize Admin App even on cold-start first request and verify both signature AND revocation state (`checkRevoked: true`).
  const isFirestoreOnlyEmulator =
    Boolean((process.env.FIRESTORE_EMULATOR_HOST || '').trim()) &&
    !Boolean((process.env.FIREBASE_AUTH_EMULATOR_HOST || '').trim());
  const hasAuthEmulator = Boolean((process.env.FIREBASE_AUTH_EMULATOR_HOST || '').trim());
  const adminAppForAuth =
    (isRevocationCheckEnabled() && !isFirestoreOnlyEmulator) || hasAuthEmulator
      ? resolveAuthoritativeAdminApp()
      : null;
  if (adminAppForAuth) {
    try {
      const decoded = await getAdminAuth(adminAppForAuth).verifyIdToken(idToken, true);
      const normalizedEmail =
        typeof decoded.email === 'string' && decoded.email.trim().length > 0
          ? decoded.email.trim()
          : undefined;
      return {
        uid: decoded.uid,
        email: normalizedEmail,
        emailVerified: decoded.email_verified === true,
        rawToken: idToken,
      };
    } catch {
      return null;
    }
  }

  const parts = idToken.split('.');
  if (parts.length !== 3) return null;

  const [headerSeg, payloadSeg, signatureSeg] = parts;
  const header = decodeBase64UrlJson<{ alg?: string; kid?: string }>(headerSeg);
  const payload = decodeBase64UrlJson<{
    aud?: string;
    iss?: string;
    sub?: string;
    exp?: number;
    iat?: number;
    email?: string;
    email_verified?: boolean;
  }>(payloadSeg);

  if (!header || !payload) return null;
  if (header.alg !== 'RS256' || !header.kid) return null;

  const activeProjectId = getActiveFirebaseProjectId();
  const nowSec = Math.floor(Date.now() / 1000);
  if (payload.aud !== activeProjectId) return null;
  if (payload.iss !== `https://securetoken.google.com/${activeProjectId}`) return null;
  if (!payload.sub || typeof payload.sub !== 'string' || payload.sub.length > 128) return null;
  if (typeof payload.exp !== 'number' || payload.exp <= nowSec - 30) return null;
  if (typeof payload.iat !== 'number' || payload.iat > nowSec + 300) return null;

  let certs = await getGooglePublicCerts();
  let certPem = certs[header.kid];
  if (!certPem) {
    certs = await getGooglePublicCerts(true);
    certPem = certs[header.kid];
  }
  if (!certPem) return null;

  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${headerSeg}.${payloadSeg}`);
  verifier.end();

  const signatureBuf = Buffer.from(signatureSeg, 'base64url');
  const isValid = verifier.verify(certPem, signatureBuf);
  if (!isValid) return null;

  const normalizedEmail =
    typeof payload.email === 'string' && payload.email.trim().length > 0
      ? payload.email.trim()
      : undefined;

  return {
    uid: payload.sub,
    email: normalizedEmail,
    emailVerified: payload.email_verified === true,
    rawToken: idToken,
  };
}

async function requireFirebaseAuth(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    logSecurityEvent('BLOCK', 'MISSING_AUTH_TOKEN', req, 'Authorization Bearer token required');
    res.status(401).json({
      error: 'Bu işlem için oturum açmanız gerekiyor. Lütfen Google hesabınızla giriş yapın.',
    });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token || token.length < 32 || token.length > 4096) {
    logSecurityEvent('BLOCK', 'MALFORMED_AUTH_TOKEN', req, 'Invalid token length');
    res.status(401).json({ error: 'Geçersiz oturum anahtarı.' });
    return;
  }

  try {
    const verifiedUser = await verifyFirebaseIdToken(token);
    if (!verifiedUser) {
      logSecurityEvent('BLOCK', 'INVALID_AUTH_TOKEN', req, 'JWT signature or claims check failed');
      res.status(401).json({
        error: 'Oturum süresi dolmuş veya geçersiz. Lütfen tekrar giriş yapın.',
      });
      return;
    }
    res.locals.firebaseUser = verifiedUser;
    next();
  } catch {
    logSecurityEvent('WARN', 'AUTH_VERIFICATION_ERROR', req, 'Token verification failed');
    res.status(401).json({ error: 'Kimlik doğrulaması yapılamadı.' });
  }
}

// ============================================================================
// 5B. SERVER-SIDE FIRESTORE REST ADMIN DOCUMENT & PERMISSION VERIFICATION
// ============================================================================
interface FirestoreRestValue {
  nullValue?: null;
  booleanValue?: boolean;
  integerValue?: string | number;
  doubleValue?: number;
  stringValue?: string;
  timestampValue?: string;
  arrayValue?: { values?: FirestoreRestValue[] };
  mapValue?: { fields?: Record<string, FirestoreRestValue> };
}

function parseFirestoreRestValue(val: FirestoreRestValue | undefined): unknown {
  if (!val || typeof val !== 'object') return undefined;
  if ('nullValue' in val) return null;
  if ('booleanValue' in val) return Boolean(val.booleanValue);
  if ('integerValue' in val) return Number(val.integerValue);
  if ('doubleValue' in val) return Number(val.doubleValue);
  if ('stringValue' in val) return String(val.stringValue ?? '');
  if ('timestampValue' in val) return String(val.timestampValue ?? '');
  if ('arrayValue' in val) {
    const arr = val.arrayValue?.values;
    return Array.isArray(arr) ? arr.map((item) => parseFirestoreRestValue(item)) : [];
  }
  if ('mapValue' in val) {
    return parseFirestoreRestFields(val.mapValue?.fields);
  }
  return undefined;
}

export function parseFirestoreRestFields(
  fields?: Record<string, FirestoreRestValue>
): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  if (!fields || typeof fields !== 'object') return result;
  for (const [key, rawVal] of Object.entries(fields)) {
    result[key] = parseFirestoreRestValue(rawVal);
  }
  return result;
}

function getFirestoreRestBaseUrl(): string {
  const projectId = getActiveFirebaseProjectId();
  const emulatorHost = (process.env.FIRESTORE_EMULATOR_HOST || '').trim();
  if (emulatorHost) {
    const baseHost = emulatorHost.startsWith('http') ? emulatorHost : `http://${emulatorHost}`;
    return `${baseHost}/v1/projects/${encodeURIComponent(projectId)}/databases/(default)/documents`;
  }
  return `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/(default)/documents`;
}

export async function fetchAdminDocViaFirestoreRest(
  email: string,
  idToken: string,
  explicitAdminDb?: AdminFirestore | null
): Promise<AuthorizedAdminDoc | null> {
  if (serverAdminTestOverrides?.fetchAdminDoc) {
    return serverAdminTestOverrides.fetchAdminDoc(email, idToken);
  }

  const cleanEmail = (email || '').trim().toLowerCase();
  if (!cleanEmail) return null;

  const adminDb = resolveAuthoritativeAdminFirestore(explicitAdminDb);
  if (adminDb) {
    try {
      const snap = await adminDb.collection('authorizedAdmins').doc(cleanEmail).get();
      if (!snap.exists) return null;
      const parsed = (snap.data() || {}) as Record<string, unknown>;
      return {
        email: String(parsed.email || cleanEmail)
          .trim()
          .toLowerCase(),
        name: String(parsed.name || ''),
        institutionType: (parsed.institutionType as AuthorizedAdminDoc['institutionType']) || 'ALL',
        unitCode: String(parsed.unitCode || ''),
        adminRole: parsed.adminRole as AuthorizedAdminDoc['adminRole'],
      suspended: parsed.suspended === true,
      startsAtMs: parsed.startsAtMs as number | undefined,
      endsAtMs: parsed.endsAtMs as number | undefined,
        assignedGroupIdx:
          typeof parsed.assignedGroupIdx === 'number' ? parsed.assignedGroupIdx : undefined,
        addedByEmail: String(parsed.addedByEmail || ''),
        uid: typeof parsed.uid === 'string' ? parsed.uid : undefined,
        needsReview: typeof parsed.needsReview === 'boolean' ? parsed.needsReview : undefined,
        hierarchyTier: parsed.hierarchyTier as AuthorizedAdminDoc['hierarchyTier'],
        city: typeof parsed.city === 'string' ? parsed.city : undefined,
        permissions: Array.isArray(parsed.permissions)
          ? (parsed.permissions as AdminPermissionKey[])
          : undefined,
        assignments: Array.isArray(parsed.assignments)
          ? (parsed.assignments as AuthorizedAdminDoc['assignments'])
          : undefined,
      };
    } catch {
      if (explicitAdminDb || serverAdminTestOverrides?.adminDb || !idToken) {
        return null;
      }
      // Fall through to user-authenticated Firestore REST lookup when unprivileged ADC fails in preview
    }
  }

  const url = `${getFirestoreRestBaseUrl()}/authorizedAdmins/${encodeURIComponent(cleanEmail)}`;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);
  try {
    const headers: Record<string, string> = {
      Accept: 'application/json',
    };
    if (idToken) {
      headers.Authorization = `Bearer ${idToken}`;
    }
    const resp = await fetch(url, { headers, signal: controller.signal });
    if (resp.status === 404) return null;
    if (!resp.ok) return null;
    const json = (await resp.json()) as { fields?: Record<string, FirestoreRestValue> };
    if (!json || !json.fields) return null;
    const parsed = parseFirestoreRestFields(json.fields);
    return {
      email: String(parsed.email || cleanEmail)
        .trim()
        .toLowerCase(),
      name: String(parsed.name || ''),
      institutionType: (parsed.institutionType as AuthorizedAdminDoc['institutionType']) || 'ALL',
      unitCode: String(parsed.unitCode || ''),
      adminRole: parsed.adminRole as AuthorizedAdminDoc['adminRole'],
      suspended: parsed.suspended === true,
      startsAtMs: parsed.startsAtMs as number | undefined,
      endsAtMs: parsed.endsAtMs as number | undefined,
      assignedGroupIdx:
        typeof parsed.assignedGroupIdx === 'number' ? parsed.assignedGroupIdx : undefined,
      addedByEmail: String(parsed.addedByEmail || ''),
      uid: typeof parsed.uid === 'string' ? parsed.uid : undefined,
      needsReview: typeof parsed.needsReview === 'boolean' ? parsed.needsReview : undefined,
      hierarchyTier: parsed.hierarchyTier as AuthorizedAdminDoc['hierarchyTier'],
      city: typeof parsed.city === 'string' ? parsed.city : undefined,
      permissions: Array.isArray(parsed.permissions)
        ? (parsed.permissions as AdminPermissionKey[])
        : undefined,
      assignments: Array.isArray(parsed.assignments)
        ? (parsed.assignments as AuthorizedAdminDoc['assignments'])
        : undefined,
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

export async function fetchUnitDocViaFirestoreRest(
  unitId: string,
  idToken?: string,
  explicitAdminDb?: AdminFirestore | null
): Promise<InstitutionUnitDoc | null> {
  if (serverAdminTestOverrides?.fetchUnitDoc) {
    return serverAdminTestOverrides.fetchUnitDoc(unitId, idToken);
  }

  const cleanUnitId = (unitId || '').trim();
  if (!cleanUnitId || cleanUnitId.includes('/')) return null;

  const adminDb = resolveAuthoritativeAdminFirestore(explicitAdminDb);
  if (adminDb) {
    try {
      const snap = await adminDb.collection('units').doc(cleanUnitId).get();
      if (!snap.exists) return null;
      const parsed = (snap.data() || {}) as Record<string, unknown>;
      return {
        id: String(parsed.id || cleanUnitId),
        name: String(parsed.name || ''),
        institutionType: (parsed.institutionType as InstitutionUnitDoc['institutionType']) || 'CAGRI_ALICI',
        city: String(parsed.city || ''),
        unitCode: String(parsed.unitCode || ''),
        ownerUid: String(parsed.ownerUid || ''),
        ownerName: String(parsed.ownerName || ''),
        adminUids: Array.isArray(parsed.adminUids) ? (parsed.adminUids as string[]) : [],
        numGroups: typeof parsed.numGroups === 'number' ? parsed.numGroups : 5,
        is24HourSystem: Boolean(parsed.is24HourSystem),
        dayStart: String(parsed.dayStart || '09:00'),
        dayEnd: String(parsed.dayEnd || '19:00'),
        nightStart: String(parsed.nightStart || '19:00'),
        nightEnd: String(parsed.nightEnd || '09:00'),
        shift24Start: String(parsed.shift24Start || '08:00'),
        restHours: typeof parsed.restHours === 'number' ? parsed.restHours : 48,
        dayRestHours: typeof parsed.dayRestHours === 'number' ? parsed.dayRestHours : 48,
        nightRestHours: typeof parsed.nightRestHours === 'number' ? parsed.nightRestHours : 48,
        shiftTransition: (parsed.shiftTransition as InstitutionUnitDoc['shiftTransition']) || 'ALTERNATE',
        groupCycleMode: (parsed.groupCycleMode as InstitutionUnitDoc['groupCycleMode']) || '112_CLASSIC',
        groupNames: Array.isArray(parsed.groupNames) ? (parsed.groupNames as string[]) : [],
        groupMembers: Array.isArray(parsed.groupMembers) ? (parsed.groupMembers as string[]) : [],
        refDate: String(parsed.refDate || ''),
        refGroupIdx: typeof parsed.refGroupIdx === 'number' ? parsed.refGroupIdx : 0,
        refType: (parsed.refType as InstitutionUnitDoc['refType']) || 'GUNDUZ',
        announcement: String(parsed.announcement || ''),
      };
    } catch {
      if (explicitAdminDb || serverAdminTestOverrides?.adminDb || !idToken) {
        return null;
      }
      // Fall through to user-authenticated Firestore REST lookup when unprivileged ADC fails in preview
    }
  }

  const url = `${getFirestoreRestBaseUrl()}/units/${encodeURIComponent(cleanUnitId)}`;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);
  try {
    const headers: Record<string, string> = {
      Accept: 'application/json',
    };
    if (idToken) {
      headers.Authorization = `Bearer ${idToken}`;
    }
    const resp = await fetch(url, { headers, signal: controller.signal });
    if (resp.status === 404) return null;
    if (!resp.ok) return null;
    const json = (await resp.json()) as { fields?: Record<string, FirestoreRestValue> };
    if (!json || !json.fields) return null;
    const parsed = parseFirestoreRestFields(json.fields);
    return {
      id: String(parsed.id || cleanUnitId),
      name: String(parsed.name || ''),
      institutionType: (parsed.institutionType as InstitutionUnitDoc['institutionType']) || 'CAGRI_ALICI',
      city: String(parsed.city || ''),
      unitCode: String(parsed.unitCode || ''),
      ownerUid: String(parsed.ownerUid || ''),
      ownerName: String(parsed.ownerName || ''),
      adminUids: Array.isArray(parsed.adminUids) ? (parsed.adminUids as string[]) : [],
      numGroups: typeof parsed.numGroups === 'number' ? parsed.numGroups : 5,
      is24HourSystem: Boolean(parsed.is24HourSystem),
      dayStart: String(parsed.dayStart || '09:00'),
      dayEnd: String(parsed.dayEnd || '19:00'),
      nightStart: String(parsed.nightStart || '19:00'),
      nightEnd: String(parsed.nightEnd || '09:00'),
      shift24Start: String(parsed.shift24Start || '08:00'),
      restHours: typeof parsed.restHours === 'number' ? parsed.restHours : 48,
      dayRestHours: typeof parsed.dayRestHours === 'number' ? parsed.dayRestHours : 48,
      nightRestHours: typeof parsed.nightRestHours === 'number' ? parsed.nightRestHours : 48,
      shiftTransition: (parsed.shiftTransition as InstitutionUnitDoc['shiftTransition']) || 'ALTERNATE',
      groupCycleMode: (parsed.groupCycleMode as InstitutionUnitDoc['groupCycleMode']) || '112_CLASSIC',
      groupNames: Array.isArray(parsed.groupNames) ? (parsed.groupNames as string[]) : [],
      groupMembers: Array.isArray(parsed.groupMembers) ? (parsed.groupMembers as string[]) : [],
      refDate: String(parsed.refDate || ''),
      refGroupIdx: typeof parsed.refGroupIdx === 'number' ? parsed.refGroupIdx : 0,
      refType: (parsed.refType as InstitutionUnitDoc['refType']) || 'GUNDUZ',
      announcement: String(parsed.announcement || ''),
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

export interface ServerAdminVerificationResult {
  status: 200 | 401 | 403;
  allowed: boolean;
  uid?: string;
  email?: string;
  effectiveTier?: string;
  grantedPermissions?: AdminPermissionKey[];
  adminDoc?: AuthorizedAdminDoc | null;
  unitDoc?: InstitutionUnitDoc | null;
  isSuperAdmin?: boolean;
  error?: string;
}

/**
 * Verifies:
 * 1) Cryptographic Firebase ID token (`401` if missing, malformed, expired, or unverified email)
 * 2) `/authorizedAdmins/{email}` document from Firestore (`403` if missing, UID mismatch, or ambiguous)
 * 3) Authoritative target unit document from Firestore (`targetScope` supplied by client NEVER overrides `targetUnitDoc`)
 * 4) Target scope (city / unitId / unitCode / groupIdx) and explicit permission via central permission engine (`403` if denied)
 */
export async function verifyServerAdminPermission(params: {
  authHeader?: string | null;
  requiredPermission: AdminPermissionKey | string;
  targetScope?: AdminTargetScope | null;
  unitId?: string | null;
  activeAssignmentId?: string | null;
  adminDb?: AdminFirestore | null;
}): Promise<ServerAdminVerificationResult> {
  const authHeader = params.authHeader || '';
  if (!authHeader.startsWith('Bearer ')) {
    return {
      status: 401,
      allowed: false,
      error: 'Bu işlem için oturum açmanız gerekiyor (Bearer kimlik anahtarı eksik).',
    };
  }

  const rawToken = authHeader.slice('Bearer '.length).trim();
  if (!rawToken || rawToken.length < 16 || rawToken.length > 4096) {
    return {
      status: 401,
      allowed: false,
      error: 'Geçersiz oturum anahtarı formatı.',
    };
  }

  let verifiedUser: VerifiedFirebaseTokenUser | null = null;
  try {
    verifiedUser = await verifyFirebaseIdToken(rawToken);
  } catch {
    verifiedUser = null;
  }

  if (!verifiedUser || !verifiedUser.uid || typeof verifiedUser.email !== 'string' || !verifiedUser.email.trim()) {
    return {
      status: 401,
      allowed: false,
      error: 'Oturum süresi dolmuş veya kimlik anahtarı doğrulanamadı.',
    };
  }

  if (verifiedUser.emailVerified !== true) {
    return {
      status: 401,
      allowed: false,
      error: 'Yönetici işlemleri için doğrulanmış e-posta hesabı zorunludur.',
    };
  }

  const { requiredPermission } = params;
  if (!isKnownPermissionKey(requiredPermission)) {
    return {
      status: 403,
      allowed: false,
      error: 'Geçersiz veya tanınmayan yönetici yetki anahtarı.',
    };
  }

  const cleanEmail = verifiedUser.email.trim().toLowerCase();
  const isSuper = isVerifiedSuperAdminUser({
    uid: verifiedUser.uid,
    email: cleanEmail,
    emailVerified: verifiedUser.emailVerified,
  });

  let adminDoc: AuthorizedAdminDoc | null = null;
  if (!isSuper) {
    adminDoc = await fetchAdminDocViaFirestoreRest(cleanEmail, rawToken, params.adminDb);
    if (!adminDoc) {
      return {
        status: 403,
        allowed: false,
        error: 'Bu işlem için tanımlı yönetici yetki kaydınız bulunmuyor.',
      };
    }
    if (adminDoc.uid && adminDoc.uid.trim() !== '' && adminDoc.uid.trim() !== verifiedUser.uid) {
      return {
        status: 403,
        allowed: false,
        error: 'Yönetici kaydı kimliği (UID) mevcut oturumla eşleşmiyor.',
      };
    }
  }

  const requestedUnitId = (params.unitId || params.targetScope?.unitId || '').trim();
  if (
    params.unitId &&
    params.targetScope?.unitId &&
    params.unitId.trim() !== params.targetScope.unitId.trim()
  ) {
    return {
      status: 403,
      allowed: false,
      error: 'UNIT_ID_MISMATCH: İstemci tarafından gönderilen unitId ile targetScope.unitId uyuşmuyor.',
    };
  }

  let targetUnitDoc: InstitutionUnitDoc | null = null;
  if (requestedUnitId) {
    targetUnitDoc = await fetchUnitDocViaFirestoreRest(requestedUnitId, rawToken, params.adminDb);
    if (!targetUnitDoc) {
      return {
        status: 403,
        allowed: false,
        error: 'İşlem yapılmak istenen kurum kaydı doğrulanamadı.',
      };
    }

    // BULGU-02: Never trust client-supplied targetScope over authoritative Firestore unitDoc
    if (
      params.targetScope?.unitCode &&
      params.targetScope.unitCode.trim() !== '' &&
      params.targetScope.unitCode.trim().toUpperCase() !== targetUnitDoc.unitCode.trim().toUpperCase()
    ) {
      return {
        status: 403,
        allowed: false,
        error: `UNIT_CODE_MISMATCH: İstemci tarafından gönderilen kurum kodu (${params.targetScope.unitCode}) kurumun resmi koduyla (${targetUnitDoc.unitCode}) uyuşmuyor.`,
      };
    }
    if (
      params.targetScope?.city &&
      params.targetScope.city.trim() !== '' &&
      params.targetScope.city.trim().toLocaleLowerCase('tr-TR') !==
        targetUnitDoc.city.trim().toLocaleLowerCase('tr-TR')
    ) {
      return {
        status: 403,
        allowed: false,
        error: `CITY_SCOPE_MISMATCH: İstemci tarafından gönderilen il kapsamı (${params.targetScope.city}) kurumun resmi iliyle (${targetUnitDoc.city}) uyuşmuyor.`,
      };
    }
    if (
      params.targetScope?.institutionType &&
      params.targetScope.institutionType.trim() !== '' &&
      params.targetScope.institutionType.trim() !== targetUnitDoc.institutionType.trim()
    ) {
      return {
        status: 403,
        allowed: false,
        error: `INSTITUTION_TYPE_MISMATCH: İstemci tarafından gönderilen kurum türü (${params.targetScope.institutionType}) kurumun resmi türüyle (${targetUnitDoc.institutionType}) uyuşmuyor.`,
      };
    }
  } else if (
    !isSuper &&
    params.targetScope &&
    (params.targetScope.unitCode ||
      typeof params.targetScope.groupIdx === 'number' ||
      (params.targetScope.city &&
        adminDoc?.city &&
        params.targetScope.city.trim().toLocaleLowerCase('tr-TR') !==
          adminDoc.city.trim().toLocaleLowerCase('tr-TR')))
  ) {
    // Reject attempts to supply unverified targetScope without an authoritative unitId
    return {
      status: 403,
      allowed: false,
      error: 'UNVERIFIED_TARGET_SCOPE: Kurum kimliği (unitId) doğrulanmadan kapsam yetkisi verilemez.',
    };
  }

  // Authoritative targetUnitDoc fields ALWAYS take precedence over client-supplied targetScope
  const effectiveTargetScope: AdminTargetScope | null =
    targetUnitDoc || params.targetScope || params.activeAssignmentId
      ? {
          city: targetUnitDoc?.city ?? params.targetScope?.city ?? null,
          unitId: targetUnitDoc?.id ?? (requestedUnitId || null),
          unitCode: targetUnitDoc?.unitCode ?? params.targetScope?.unitCode ?? null,
          institutionType:
            targetUnitDoc?.institutionType ?? params.targetScope?.institutionType ?? null,
          groupIdx:
            params.targetScope?.groupIdx !== undefined ? params.targetScope.groupIdx : null,
          unitNumGroups:
            targetUnitDoc?.numGroups ?? params.targetScope?.unitNumGroups ?? null,
          activeAssignmentId:
            params.targetScope?.activeAssignmentId ?? params.activeAssignmentId ?? null,
        }
      : null;

  const knownUnits = targetUnitDoc ? [targetUnitDoc] : [];
  const hasPerm = hasAdminPermission({
    user: {
      uid: verifiedUser.uid,
      email: cleanEmail,
      emailVerified: verifiedUser.emailVerified,
    },
    isSuperAdmin: isSuper,
    adminDoc,
    unit: targetUnitDoc,
    permission: requiredPermission,
    targetScope: effectiveTargetScope,
    knownUnits,
  });

  const resolution = resolveEffectivePermissions({
    user: {
      uid: verifiedUser.uid,
      email: cleanEmail,
      emailVerified: verifiedUser.emailVerified,
    },
    isSuperAdmin: isSuper,
    adminDoc,
    unit: targetUnitDoc,
    targetScope: effectiveTargetScope,
    knownUnits,
  });

  if (!hasPerm || !resolution.allowed) {
    return {
      status: 403,
      allowed: false,
      error:
        resolution.denialReason ||
        'Bu kapsamda istenen yönetici işlemini gerçekleştirme yetkiniz bulunmuyor.',
    };
  }

  return {
    status: 200,
    allowed: true,
    uid: verifiedUser.uid,
    email: cleanEmail,
    effectiveTier: resolution.effectiveTier || undefined,
    grantedPermissions: resolution.grantedPermissions,
    adminDoc,
    unitDoc: targetUnitDoc,
    isSuperAdmin: isSuper,
  };
}

export function requireAdminPermission(
  requiredPermission: AdminPermissionKey,
  resolveScope?: (req: Request) => {
    targetScope?: AdminTargetScope | null;
    unitId?: string | null;
    activeAssignmentId?: string | null;
  }
) {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    const scopeParams = resolveScope ? resolveScope(req) : {};
    const check = await verifyServerAdminPermission({
      authHeader: req.headers.authorization,
      requiredPermission,
      targetScope: scopeParams.targetScope ?? null,
      unitId: scopeParams.unitId ?? null,
      activeAssignmentId: scopeParams.activeAssignmentId ?? null,
    });

    if (!check.allowed) {
      logSecurityEvent(
        'BLOCK',
        check.status === 401 ? 'ADMIN_AUTH_UNAUTHENTICATED' : 'ADMIN_AUTH_FORBIDDEN',
        req,
        `Permission=${requiredPermission} denied (${check.status})`
      );
      res.status(check.status).json({ error: check.error });
      return;
    }

    res.locals.adminAuth = check;
    next();
  };
}

// ============================================================================
// 6. UPLOAD MAGIC-BYTE & INPUT VALIDATION HELPERS
// ============================================================================
const ALLOWED_SCHEDULE_MIMES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
]);

const ALLOWED_AUDIO_MIMES = new Set([
  'audio/webm',
  'audio/mp4',
  'audio/x-m4a',
  'audio/m4a',
  'audio/aac',
  'audio/ogg',
  'audio/wav',
  'audio/mpeg',
  'audio/3gpp',
  'audio/flac',
  'video/webm',
  'video/mp4',
]);

function normalizeAudioMimeForGemini(rawMime: string): string {
  if (rawMime === 'audio/x-m4a' || rawMime === 'audio/m4a' || rawMime === 'video/mp4') {
    return 'audio/mp4';
  }
  if (rawMime === 'video/webm') return 'audio/webm';
  return rawMime;
}

function verifyFileMagicBytes(buffer: Buffer, mimeType: string): boolean {
  if (buffer.length < 12) return false;

  if (mimeType === 'application/pdf') {
    // %PDF- (25 50 44 46 2D)
    return (
      buffer[0] === 0x25 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x44 &&
      buffer[3] === 0x46 &&
      buffer[4] === 0x2d
    );
  }
  if (mimeType === 'image/jpeg') {
    // FF D8 FF
    return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  if (mimeType === 'image/png') {
    // 89 50 4E 47 0D 0A 1A 0A
    return (
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47
    );
  }
  if (mimeType === 'image/webp') {
    // RIFF....WEBP
    return (
      buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buffer.subarray(8, 12).toString('ascii') === 'WEBP'
    );
  }
  return false;
}

function sanitizePlainText(input: unknown, maxLen = 60): string {
  if (typeof input !== 'string') return '';
  return input
    .replace(/[\u0000-\u001F\u007F<>`$\\]/g, '')
    .trim()
    .slice(0, maxLen);
}

class GeminiApiHttpError extends Error {
  readonly status: 429 | 502 | 503 | 504;
  readonly code: string;

  constructor(status: 429 | 502 | 503 | 504, code: string, message: string) {
    super(message);
    this.name = 'GeminiApiHttpError';
    this.status = status;
    this.code = code;
  }
}

function resolveFirestoreAdminMode(adminDb: AdminFirestore | null): string {
  if (!adminDb) return 'unavailable';
  if (serverAdminTestOverrides?.adminDb) return 'injected';
  if ((process.env.FIRESTORE_EMULATOR_HOST || '').trim()) return 'emulator';
  return 'cloud-run-adc';
}

// ============================================================================
// 7. ROUTES
// ============================================================================
app.get('/api/health', (_req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const geminiConfigured = Boolean(
    (process.env.GEMINI_API_KEY || '').trim() ||
      (!IS_PRODUCTION && serverAdminTestOverrides?.generateContentOverride)
  );
  const adminDb = resolveAuthoritativeAdminFirestore();
  const firestoreAdminReady = Boolean(adminDb);
  const largeExportStorage = resolveLargeExportStorageAdapter();
  res.json({
    ok: true,
    app: 'Vardiya 112',
    environment: IS_PRODUCTION ? 'production' : 'development',
    apiVersion: 1,
    timestamp: new Date().toISOString(),
    uptimeSec: Math.floor(process.uptime()),
    services: {
      geminiConfigured,
      scheduleAnalyzeReady: geminiConfigured,
      voiceTranscribeReady: geminiConfigured,
      firestoreAdminReady,
      firestoreAdminMode: resolveFirestoreAdminMode(adminDb),
      firestoreDatabaseId: (process.env.FIREBASE_DATABASE_ID || '(default)').trim() || '(default)',
      firestoreRegion: (process.env.FIRESTORE_LOCATION || 'europe-west1').trim() || 'europe-west1',
      revocationCheckEnabled: isRevocationCheckEnabled(),
      appCheckEnforced: isAppCheckEnforced(),
      multiInstanceExportMode: firestoreAdminReady ? 'firestore-ttl' : 'in-memory-local',
      rateLimitStoreMode: firestoreAdminReady ? 'firestore-distributed' : 'in-memory-local',
      largeExportStorageMode: largeExportStorage ? largeExportStorage.mode : 'local-memory-only',
      storageBucketConfigured: Boolean(getActiveStorageBucketName()),
    },
  });
});

function getGenAIClient() {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) {
    throw new GeminiApiHttpError(
      503,
      'AI_NOT_CONFIGURED',
      'Sunucu yapay zeka anahtarı yapılandırılmamış.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function generateGeminiContentResilient(
  params: { model: string; contents: unknown; config?: unknown },
  defaultTimeoutMs: number
): Promise<{ text?: string }> {
  const envTimeout = Number(process.env.GEMINI_TIMEOUT_MS);
  const timeoutMs =
    Number.isFinite(envTimeout) && envTimeout >= 100 && envTimeout <= 120000
      ? envTimeout
      : defaultTimeoutMs;

  const invokeOnce = async (): Promise<{ text?: string }> => {
    const callPromise =
      !IS_PRODUCTION && serverAdminTestOverrides?.generateContentOverride
        ? serverAdminTestOverrides.generateContentOverride(params)
        : (async () => {
            const ai = getGenAIClient();
            return ai.models.generateContent(params as Parameters<typeof ai.models.generateContent>[0]);
          })();

    let timeoutHandle: ReturnType<typeof setTimeout> | null = null;
    try {
      return await Promise.race([
        callPromise,
        new Promise<never>((_resolve, reject) => {
          timeoutHandle = setTimeout(() => {
            reject(
              new GeminiApiHttpError(
                504,
                'AI_TIMEOUT',
                'Yapay zeka servisi zaman aşımına uğradı. Lütfen tekrar deneyin.'
              )
            );
          }, timeoutMs);
        }),
      ]);
    } finally {
      if (timeoutHandle) clearTimeout(timeoutHandle);
    }
  };

  let lastError: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      return await invokeOnce();
    } catch (err: unknown) {
      lastError = err;
      if (err instanceof GeminiApiHttpError) {
        // Retry once only on transient timeout; never retry missing config
        if (err.code === 'AI_NOT_CONFIGURED') throw err;
        if (attempt === 1) throw err;
      } else {
        const msg = err instanceof Error ? err.message : String(err || '');
        if (/429|RESOURCE_EXHAUSTED|quota/i.test(msg)) {
          throw new GeminiApiHttpError(
            429,
            'AI_QUOTA_EXCEEDED',
            'Yapay zeka kullanım kotası geçici olarak doldu. Kısa süre sonra tekrar deneyin.'
          );
        }
        const isTransient = /503|504|UNAVAILABLE|ECONNRESET|ETIMEDOUT|temporarily/i.test(msg);
        if (!isTransient || attempt === 1) {
          throw err;
        }
      }
      await new Promise((r) => setTimeout(r, 350));
    }
  }
  throw lastError;
}

function stripMarkdownJsonFences(raw: string): string {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return fenced ? fenced[1].trim() : trimmed;
}

app.post(
  '/api/shift-schedule/analyze',
  aiRateLimiter,
  requireAppCheckIfEnforced,
  requireFirebaseAuth,
  async (req: Request, res: Response) => {
    try {
      const { mimeType, base64Data, currentGroupNames, currentNumGroups, currentYearMonth } =
        req.body || {};

      const cleanMime = typeof mimeType === 'string' ? mimeType.split(';')[0].trim().toLowerCase() : '';
      if (!ALLOWED_SCHEDULE_MIMES.has(cleanMime)) {
        logSecurityEvent('BLOCK', 'INVALID_UPLOAD_MIME', req, `Rejected mimeType=${cleanMime}`);
        res.status(400).json({
          error: 'Yalnızca PDF, JPEG, PNG veya WEBP formatında çizelge yükleyebilirsiniz.',
        });
        return;
      }

      if (typeof base64Data !== 'string' || base64Data.length < 32) {
        res.status(400).json({
          error: 'Lütfen geçerli bir PDF veya fotoğraf dosyası yükleyin.',
        });
        return;
      }

      const cleanBase64 = base64Data.replace(/^data:[^;]+;base64,/, '').trim();
      const decodedBuffer = Buffer.from(cleanBase64, 'base64');
      const MAX_SCHEDULE_BYTES = 8 * 1024 * 1024; // 8 MB

      if (decodedBuffer.length === 0 || decodedBuffer.length > MAX_SCHEDULE_BYTES) {
        logSecurityEvent(
          'BLOCK',
          'UPLOAD_SIZE_EXCEEDED',
          req,
          `Schedule upload bytes=${decodedBuffer.length}`
        );
        res.status(400).json({
          error: 'Dosya boyutu çok büyük (Maksimum 8 MB).',
        });
        return;
      }

      if (!verifyFileMagicBytes(decodedBuffer, cleanMime)) {
        logSecurityEvent(
          'BLOCK',
          'UPLOAD_MAGIC_MISMATCH',
          req,
          `File signature did not match declared mimeType=${cleanMime}`
        );
        res.status(400).json({
          error: 'Dosya içeriği seçilen dosya türüyle uyuşmuyor veya bozuk.',
        });
        return;
      }

      const safeYearMonth =
        typeof currentYearMonth === 'string' && /^\d{4}-\d{2}$/.test(currentYearMonth)
          ? currentYearMonth
          : '2026-11';
      const safeNumGroups =
        typeof currentNumGroups === 'number' &&
        Number.isInteger(currentNumGroups) &&
        currentNumGroups >= 2 &&
        currentNumGroups <= 10
          ? currentNumGroups
          : 5;
      const safeGroupNames = Array.isArray(currentGroupNames)
        ? currentGroupNames
            .slice(0, 10)
            .map((n) => sanitizePlainText(n, 40))
            .filter(Boolean)
        : ['1. Grup', '2. Grup', '3. Grup', '4. Grup', '5. Grup'];

      const promptText = `Sen 112 Acil Çağrı Merkezi (112 AÇM) vardiya ve nöbet çizelgelerini okuyan uzman bir yapay zeka asistanısın.
Kullanıcı bir 112 AÇM vardiya/nöbet listesi belgesi (PDF veya fotoğraf) yükledi.
Mevcut sistem bağlamı:
- Mevcut yıl/ay referansı: ${safeYearMonth} (Eğer belgede yıl yazmıyorsa bu yılı baz al, ay yazmıyorsa bu ayı baz al).
- Mevcut grup sayısı: ${safeNumGroups}
- Mevcut grup adları: ${safeGroupNames.join(', ')}

GÖREVİN:
1. Belgedeki 112 AÇM nöbet/vardiya sistemini analiz et:
   - Kaç grup var? (Örn: 5 grup 10/14 112 AÇM Klasik, 4 grup 112 AÇM Güvenlik veya özel grup düzeni. Eğer grup isimleri A, B, C, D, E veya 1. Grup, 2. Grup ise bunları sırayla 0'dan başlayan groupIndex ile eşleştir).
   - Çalışma sistemi 112 AÇM 10/14 dönüşümlü mü (09:00-19:00 / 19:00-09:00), 112 AÇM Güvenlik düzeni mi yoksa özel bir vardiya düzeni mi?
   - Vardiya başlangıç ve bitiş saatleri belgede yazıyorsa çıkar (yazmıyorsa standart 112 AÇM 09:00-19:00 ve 19:00-09:00 kullan).
2. Belgede gruplara ait personel/üye isimleri varsa her grubun üyelerini çıkar.
3. Belgedeki tablodan veya listeden tarih bazlı nöbet kayıtlarını (referenceCandidates) çıkar:
   - Her kayıt için tarih (YYYY-MM-DD formatında), hangi grup olduğu (0 tabanlı groupIndex ve groupName) ve vardiya tipi ('GUNDUZ' veya 'AKSAM') belirt.
   - 24 saatlik nöbetlerde vardiya tipini 'GUNDUZ' olarak işaretle.
   - Tablodan en net okunan en az 5-15 adet nöbet eşleşmesini referenceCandidates dizisine ekle.
4. Kullanıcının doğrudan referans alabileceği en güvenilir başlangıç nöbet bilgisini suggestedReference alanında öner.
5. Belgenin anlaşılır Türkçe özetini documentSummary alanına yaz.`;

      const response = await generateGeminiContentResilient(
        {
          model: 'gemini-4-hydrogen',
        contents: {
          parts: [
            {
              inlineData: {
                mimeType: cleanMime,
                data: cleanBase64,
              },
            },
            {
              text: promptText,
            },
          ],
        },
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              documentSummary: {
                type: Type.STRING,
                description: 'Belgenin Türkçe özeti (tespit edilen ay, sistem, grup sayısı vb.)',
              },
              confidenceNote: {
                type: Type.STRING,
                description: 'Okuma netliği ve dikkat edilmesi gereken kısa not',
              },
              detectedSystem: {
                type: Type.OBJECT,
                properties: {
                  numGroups: {
                    type: Type.INTEGER,
                    description: 'Tespit edilen toplam grup sayısı (2 ile 10 arası)',
                  },
                  is24HourSystem: {
                    type: Type.BOOLEAN,
                    description: '24 saatlik nöbet sistemi mi?',
                  },
                  dayStart: {
                    type: Type.STRING,
                    description: 'Gündüz vardiyası başlangıç saati (SS:DD)',
                  },
                  dayEnd: {
                    type: Type.STRING,
                    description: 'Gündüz vardiyası bitiş saati (SS:DD)',
                  },
                  nightStart: {
                    type: Type.STRING,
                    description: 'Gece vardiyası başlangıç saati (SS:DD)',
                  },
                  nightEnd: {
                    type: Type.STRING,
                    description: 'Gece vardiyası bitiş saati (SS:DD)',
                  },
                  restHours: {
                    type: Type.INTEGER,
                    description: 'Standart dinlenme süresi (örn. 36, 48, 72)',
                  },
                  shiftTransition: {
                    type: Type.STRING,
                    description: 'ALTERNATE (Dönüşümlü) veya SAME (Sabit)',
                  },
                  shiftPreset: {
                    type: Type.STRING,
                    description: '112_5G, SECURITY_NWH_4G veya CUSTOM',
                  },
                },
                required: [
                  'numGroups',
                  'is24HourSystem',
                  'dayStart',
                  'dayEnd',
                  'nightStart',
                  'nightEnd',
                  'restHours',
                  'shiftTransition',
                  'shiftPreset',
                ],
              },
              detectedGroups: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    groupIndex: {
                      type: Type.INTEGER,
                      description: '0 tabanlı grup indeksi (0 = 1. Grup)',
                    },
                    groupName: {
                      type: Type.STRING,
                      description: 'Grup adı (örn. 1. Grup, A Grubu)',
                    },
                    members: {
                      type: Type.ARRAY,
                      items: { type: Type.STRING },
                      description: 'Gruptaki personellerin ad soyad listesi',
                    },
                  },
                  required: ['groupIndex', 'groupName', 'members'],
                },
              },
              referenceCandidates: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    date: {
                      type: Type.STRING,
                      description: 'YYYY-MM-DD formatında nöbet tarihi',
                    },
                    groupIndex: {
                      type: Type.INTEGER,
                      description: '0 tabanlı grup indeksi',
                    },
                    groupName: {
                      type: Type.STRING,
                      description: 'Grup adı veya personel adı',
                    },
                    shiftType: {
                      type: Type.STRING,
                      description: 'GUNDUZ veya AKSAM',
                    },
                    label: {
                      type: Type.STRING,
                      description: 'Kısa açıklama (örn. 15 Kasım Çarşamba - 1. Grup Gündüz)',
                    },
                  },
                  required: ['date', 'groupIndex', 'groupName', 'shiftType', 'label'],
                },
              },
              suggestedReference: {
                type: Type.OBJECT,
                properties: {
                  groupIndex: {
                    type: Type.INTEGER,
                    description: 'Önerilen referans grup indeksi (0 tabanlı)',
                  },
                  refDate: {
                    type: Type.STRING,
                    description: 'Önerilen referans tarihi (YYYY-MM-DD)',
                  },
                  refType: {
                    type: Type.STRING,
                    description: 'GUNDUZ veya AKSAM',
                  },
                  explanation: {
                    type: Type.STRING,
                    description: 'Bu referansın neden seçildiğine dair Türkçe açıklama',
                  },
                },
                required: ['groupIndex', 'refDate', 'refType', 'explanation'],
              },
            },
            required: [
              'documentSummary',
              'confidenceNote',
              'detectedSystem',
              'detectedGroups',
              'referenceCandidates',
              'suggestedReference',
            ],
          },
        },
      }, 45000);

      const rawText = stripMarkdownJsonFences(response.text ?? '');
      let parsed: Record<string, unknown>;
      try {
        parsed = JSON.parse(rawText || '{}') as Record<string, unknown>;
      } catch {
        res.status(502).json({
          code: 'AI_INVALID_RESPONSE',
          error: 'Yapay zeka belgeden geçerli bir çizelge formatı üretemedi. Daha net bir görsel veya PDF ile tekrar deneyin.',
        });
        return;
      }
      if (
        !parsed ||
        typeof parsed !== 'object' ||
        typeof parsed.documentSummary !== 'string' ||
        typeof parsed.detectedSystem !== 'object'
      ) {
        res.status(502).json({
          code: 'AI_INVALID_RESPONSE',
          error: 'Yapay zeka yanıtı eksik alanlar içeriyor. Lütfen tekrar deneyin.',
        });
        return;
      }
      res.json(parsed);
    } catch (error: unknown) {
      if (error instanceof GeminiApiHttpError) {
        res.status(error.status).json({
          code: error.code,
          error: error.message,
        });
        return;
      }
      console.error('Shift schedule analysis error:', error);
      const errMsg = IS_PRODUCTION
        ? 'Vardiya listesi analiz edilirken bir hata oluştu.'
        : error instanceof Error
        ? error.message
        : 'Vardiya listesi analiz edilirken bir hata oluştu.';
      res.status(500).json({
        error: errMsg,
      });
    }
  }
);

// Ephemeral export store for .ics / PNG / PDF downloads & share handoffs (10-min TTL).
// Backed by shared Firestore `ephemeralCalendarExports` (with TTL `expiresAt`) when Admin Firestore
// is available (Cloud Run min-instances >= 2 / Emulator) so POST on Instance A can be served by GET on Instance B.
const icsStore = new Map<string, { content: string; filename: string; createdAt: number }>();
const imageStore = new Map<
  string,
  { buffer: Buffer; filename: string; mimeType: string; createdAt: number }
>();
const pdfStore = new Map<string, { buffer: Buffer; filename: string; createdAt: number }>();
const EXPORT_TOKEN_TTL_MS = 10 * 60 * 1000;
const MAX_EXPORT_STORE_ITEMS = 100;
const MAX_FIRESTORE_SHARED_EXPORT_BYTES = 650 * 1024; // Safe under Firestore 1 MiB document limit after base64 overhead

export function clearEphemeralLocalExportCachesForTests(): void {
  if (IS_PRODUCTION) {
    throw new Error('FORBIDDEN: Local export cache reset is only allowed in test environments.');
  }
  icsStore.clear();
  imageStore.clear();
  pdfStore.clear();
}

function resolveLargeExportStorageAdapter(): {
  adapter: LargeExportStorageAdapter;
  mode: 'gcs-signed-url' | 'gcs-stream';
  bucketName: string;
} | null {
  const bucketName = getActiveStorageBucketName();
  if (!IS_PRODUCTION && serverAdminTestOverrides?.storageExportAdapter) {
    return {
      adapter: serverAdminTestOverrides.storageExportAdapter,
      mode: isGcsSignedUrlRedirectEnabled() ? 'gcs-signed-url' : 'gcs-stream',
      bucketName,
    };
  }

  const storageEmulatorHost = (process.env.STORAGE_EMULATOR_HOST || '').trim();
  const isCloudRunRuntime = isRealCloudRunDeployment();
  if (!storageEmulatorHost && !isCloudRunRuntime) {
    return null;
  }

  const adminApp = resolveAuthoritativeAdminApp();
  if (!adminApp || !bucketName) return null;

  const bucket = getAdminStorage(adminApp).bucket(bucketName);
  const adapter: LargeExportStorageAdapter = {
    async upload({ objectPath, buffer, mimeType, filename }) {
      const file = bucket.file(objectPath);
      await file.save(buffer, {
        resumable: false,
        contentType: mimeType,
        metadata: {
          cacheControl: 'no-store',
          metadata: {
            ephemeralExport: 'true',
            filename,
          },
        },
      });
    },
    async download(objectPath) {
      try {
        const [buf] = await bucket.file(objectPath).download();
        return buf;
      } catch {
        return null;
      }
    },
    async getSignedReadUrl({ objectPath, expiresAtMs, filename, mimeType, inline }) {
      // Storage Emulator does not provide IAM signBlob keys; fall back cleanly to Admin SDK streaming.
      if (storageEmulatorHost) return null;
      try {
        const disposition = `${inline ? 'inline' : 'attachment'}; filename="${filename.replace(/"/g, '')}"`;
        const [signedUrl] = await bucket.file(objectPath).getSignedUrl({
          version: 'v4',
          action: 'read',
          expires: expiresAtMs,
          responseType: mimeType,
          responseDisposition: disposition,
        });
        return typeof signedUrl === 'string' && signedUrl.startsWith('https://') ? signedUrl : null;
      } catch {
        // Gracefully fall back to streaming if roles/iam.serviceAccountTokenCreator is not granted yet
        return null;
      }
    },
    async exists(objectPath) {
      try {
        const [ok] = await bucket.file(objectPath).exists();
        return Boolean(ok);
      } catch {
        return false;
      }
    },
    async getMetadata(objectPath) {
      try {
        const [meta] = await bucket.file(objectPath).getMetadata();
        return {
          sizeBytes: Number(meta?.size || 0) || 0,
          contentType: typeof meta?.contentType === 'string' ? meta.contentType : undefined,
          updatedAt: typeof meta?.updated === 'string' ? meta.updated : undefined,
        };
      } catch {
        return null;
      }
    },
  };

  const mode = !storageEmulatorHost && isGcsSignedUrlRedirectEnabled() ? 'gcs-signed-url' : 'gcs-stream';
  return { adapter, mode, bucketName };
}

function resolveAppReleaseStorageAdapter(): {
  adapter: LargeExportStorageAdapter;
  mode: 'gcs-signed-url' | 'gcs-stream';
  bucketName: string;
} | null {
  const bucketName = getActiveStorageBucketName();
  if (!IS_PRODUCTION && serverAdminTestOverrides?.appReleaseStorageAdapter) {
    return {
      adapter: serverAdminTestOverrides.appReleaseStorageAdapter,
      mode: isGcsSignedUrlRedirectEnabled() ? 'gcs-signed-url' : 'gcs-stream',
      bucketName,
    };
  }
  return resolveLargeExportStorageAdapter();
}

async function persistSharedEphemeralExport(
  id: string,
  payload: {
    kind: 'ics' | 'image' | 'pdf';
    filename: string;
    mimeType: string;
    contentText?: string;
    contentBase64?: string;
    buffer?: Buffer;
    sizeBytes: number;
    createdAt: number;
  }
): Promise<{
  shared: boolean;
  storageBackend: 'firestore' | 'gcs' | 'local-memory';
  signedUrl?: string | null;
}> {
  const adminDb = resolveAuthoritativeAdminFirestore();
  if (!adminDb) {
    return { shared: false, storageBackend: 'local-memory' };
  }

  const forceGcs = (process.env.EXPORT_STORAGE_MODE || '').trim().toLowerCase() === 'gcs';
  const needsGcs = payload.sizeBytes > MAX_FIRESTORE_SHARED_EXPORT_BYTES || (forceGcs && payload.kind !== 'ics');

  if (needsGcs) {
    const gcs = resolveLargeExportStorageAdapter();
    if (!gcs) {
      return { shared: false, storageBackend: 'local-memory' };
    }
    const rawBuffer =
      payload.buffer ||
      (payload.contentBase64
        ? Buffer.from(payload.contentBase64, 'base64')
        : Buffer.from(payload.contentText || '', 'utf-8'));
    const objectPath = `ephemeralExports/${payload.kind}/${id}/${payload.filename}`;
    try {
      await gcs.adapter.upload({
        objectPath,
        buffer: rawBuffer,
        mimeType: payload.mimeType,
        filename: payload.filename,
      });
      await adminDb.collection('ephemeralCalendarExports').doc(id).set({
        kind: payload.kind,
        storageBackend: 'gcs',
        gcsPath: objectPath,
        gcsBucket: gcs.bucketName,
        filename: payload.filename,
        mimeType: payload.mimeType,
        sizeBytes: payload.sizeBytes,
        createdAtMs: payload.createdAt,
        expiresAt: AdminTimestamp.fromMillis(payload.createdAt + EXPORT_TOKEN_TTL_MS),
        updatedAt: FieldValue.serverTimestamp(),
      });
      let signedUrl: string | null = null;
      if (isGcsSignedUrlRedirectEnabled() && gcs.adapter.getSignedReadUrl) {
        signedUrl = await gcs.adapter.getSignedReadUrl({
          objectPath,
          expiresAtMs: payload.createdAt + EXPORT_TOKEN_TTL_MS,
          filename: payload.filename,
          mimeType: payload.mimeType,
          inline: false,
        });
      }
      return { shared: true, storageBackend: 'gcs', signedUrl };
    } catch {
      return { shared: false, storageBackend: 'local-memory' };
    }
  }

  try {
    await adminDb.collection('ephemeralCalendarExports').doc(id).set({
      kind: payload.kind,
      storageBackend: 'firestore',
      filename: payload.filename,
      mimeType: payload.mimeType,
      ...(payload.contentText !== undefined ? { contentText: payload.contentText } : {}),
      ...(payload.contentBase64 !== undefined ? { contentBase64: payload.contentBase64 } : {}),
      sizeBytes: payload.sizeBytes,
      createdAtMs: payload.createdAt,
      expiresAt: AdminTimestamp.fromMillis(payload.createdAt + EXPORT_TOKEN_TTL_MS),
      updatedAt: FieldValue.serverTimestamp(),
    });
    return { shared: true, storageBackend: 'firestore' };
  } catch {
    return { shared: false, storageBackend: 'local-memory' };
  }
}

async function readSharedEphemeralExportMetadata(
  id: string,
  expectedKind: 'ics' | 'image' | 'pdf'
): Promise<{
  filename: string;
  mimeType: string;
  sizeBytes: number;
  storageBackend: 'firestore' | 'gcs';
  gcsPath?: string;
  createdAtMs: number;
} | null> {
  const adminDb = resolveAuthoritativeAdminFirestore();
  if (!adminDb) return null;
  try {
    const docRef = adminDb.collection('ephemeralCalendarExports').doc(id);
    const snap = await docRef.get();
    if (!snap.exists) return null;
    const data = snap.data() as Record<string, unknown>;
    if (data.kind !== expectedKind) return null;
    const createdAtMs = typeof data.createdAtMs === 'number' ? data.createdAtMs : 0;
    if (!createdAtMs || Date.now() - createdAtMs > EXPORT_TOKEN_TTL_MS) {
      await docRef.delete().catch(() => {});
      return null;
    }
    const filename = typeof data.filename === 'string' ? data.filename : 'vardiya_112';
    const mimeType = typeof data.mimeType === 'string' ? data.mimeType : 'application/octet-stream';
    const sizeBytes = typeof data.sizeBytes === 'number' ? data.sizeBytes : 0;
    const storageBackend = data.storageBackend === 'gcs' ? 'gcs' : 'firestore';
    const gcsPath = typeof data.gcsPath === 'string' ? data.gcsPath : undefined;
    return { filename, mimeType, sizeBytes, storageBackend, gcsPath, createdAtMs };
  } catch {
    return null;
  }
}

async function readSharedEphemeralExport(
  id: string,
  expectedKind: 'ics' | 'image' | 'pdf',
  options?: { allowSignedUrlRedirect?: boolean; inline?: boolean }
): Promise<{
  filename: string;
  mimeType: string;
  buffer: Buffer | null;
  contentText?: string;
  signedUrl?: string | null;
  storageBackend: 'firestore' | 'gcs';
} | null> {
  const adminDb = resolveAuthoritativeAdminFirestore();
  if (!adminDb) return null;
  try {
    const docRef = adminDb.collection('ephemeralCalendarExports').doc(id);
    const snap = await docRef.get();
    if (!snap.exists) return null;
    const data = snap.data() as Record<string, unknown>;
    if (data.kind !== expectedKind) return null;
    const createdAtMs = typeof data.createdAtMs === 'number' ? data.createdAtMs : 0;
    if (!createdAtMs || Date.now() - createdAtMs > EXPORT_TOKEN_TTL_MS) {
      await docRef.delete().catch(() => {});
      return null;
    }
    const filename = typeof data.filename === 'string' ? data.filename : 'vardiya_112';
    const mimeType = typeof data.mimeType === 'string' ? data.mimeType : 'application/octet-stream';

    if (data.storageBackend === 'gcs' && typeof data.gcsPath === 'string' && data.gcsPath.startsWith('ephemeralExports/')) {
      const gcs = resolveLargeExportStorageAdapter();
      if (!gcs) return null;
      const remainingExpiresAtMs = Math.max(Date.now() + 60_000, createdAtMs + EXPORT_TOKEN_TTL_MS);
      if (
        options?.allowSignedUrlRedirect &&
        isGcsSignedUrlRedirectEnabled() &&
        gcs.adapter.getSignedReadUrl
      ) {
        const signedUrl = await gcs.adapter.getSignedReadUrl({
          objectPath: data.gcsPath,
          expiresAtMs: remainingExpiresAtMs,
          filename,
          mimeType,
          inline: Boolean(options.inline),
        });
        if (signedUrl) {
          return {
            filename,
            mimeType,
            buffer: null,
            signedUrl,
            storageBackend: 'gcs',
          };
        }
      }
      const downloaded = await gcs.adapter.download(data.gcsPath);
      if (!downloaded) return null;
      return {
        filename,
        mimeType,
        buffer: downloaded,
        storageBackend: 'gcs',
      };
    }

    if (expectedKind === 'ics' && typeof data.contentText === 'string') {
      return {
        filename,
        mimeType,
        contentText: data.contentText,
        buffer: Buffer.from(data.contentText, 'utf-8'),
        storageBackend: 'firestore',
      };
    }
    if (typeof data.contentBase64 === 'string' && data.contentBase64.length > 0) {
      return {
        filename,
        mimeType,
        buffer: Buffer.from(data.contentBase64, 'base64'),
        storageBackend: 'firestore',
      };
    }
    return null;
  } catch {
    return null;
  }
}

app.post(
  '/api/calendar/ics',
  exportRateLimiter,
  requireAppCheckIfEnforced,
  requireFirebaseAuth,
  async (req: Request, res: Response) => {
    const { icsContent, filename } = req.body || {};
    if (
      typeof icsContent !== 'string' ||
      !icsContent.includes('BEGIN:VCALENDAR') ||
      Buffer.byteLength(icsContent, 'utf-8') > 512 * 1024
    ) {
      res.status(400).json({ error: 'Geçersiz veya çok büyük takvim verisi.' });
      return;
    }

    const now = Date.now();
    for (const [k, v] of icsStore.entries()) {
      if (now - v.createdAt > EXPORT_TOKEN_TTL_MS) {
        icsStore.delete(k);
      }
    }
    if (icsStore.size >= MAX_EXPORT_STORE_ITEMS) {
      const oldestKey = icsStore.keys().next().value;
      if (oldestKey) icsStore.delete(oldestKey);
    }

    const safeFilename =
      typeof filename === 'string' && /^[a-zA-Z0-9_.-]{1,64}\.ics$/.test(filename)
        ? filename
        : 'vardiya_takvimi.ics';
    const id = crypto.randomBytes(16).toString('hex');
    icsStore.set(id, {
      content: icsContent,
      filename: safeFilename,
      createdAt: now,
    });

    const persisted = await persistSharedEphemeralExport(id, {
      kind: 'ics',
      filename: safeFilename,
      mimeType: 'text/calendar',
      contentText: icsContent,
      sizeBytes: Buffer.byteLength(icsContent, 'utf-8'),
      createdAt: now,
    });

    res.json({
      id,
      downloadUrl: `/api/calendar/ics/${id}/${safeFilename}`,
      inlineUrl: `/api/calendar/ics/${id}/${safeFilename}?inline=1`,
      storageBackend: persisted.storageBackend,
    });
  }
);

app.get('/api/calendar/ics/:id/:filename', exportRateLimiter, async (req: Request, res: Response) => {
  const id = String(req.params.id || '');
  if (!/^[a-f0-9]{32}$/.test(id)) {
    res.status(400).send('Geçersiz indirme bağlantısı.');
    return;
  }

  let filename = '';
  let buf: Buffer | null = null;
  const localEntry = icsStore.get(id);
  if (localEntry && Date.now() - localEntry.createdAt <= EXPORT_TOKEN_TTL_MS) {
    filename = localEntry.filename;
    buf = Buffer.from(localEntry.content, 'utf-8');
  } else {
    icsStore.delete(id);
    const shared = await readSharedEphemeralExport(id, 'ics');
    if (shared && shared.buffer) {
      filename = shared.filename;
      buf = shared.buffer;
    }
  }

  if (!buf) {
    res.status(404).send('Takvim dosyası süresi doldu veya bulunamadı.');
    return;
  }

  const isInline = req.query.inline === '1';
  res.writeHead(200, {
    'Content-Type': 'text/calendar',
    'X-Content-Type-Options': 'nosniff',
    'Content-Disposition': `${isInline ? 'inline' : 'attachment'}; filename="${filename}"`,
    'Content-Length': String(buf.length),
    'Cache-Control': 'no-cache, no-store, must-revalidate',
  });
  res.end(buf);
});

// ============================================================================
// KENDİNİ GÜNCELLEYEN TAKVİM LİNKİ (ABONELİK AKIŞI)
// Uygulama kişinin nöbet takvimini .ics olarak yükler; takvim uygulamaları gizli
// adrese abone olup kendisi yeniler. Koleksiyonlar yalnızca sunucuya açıktır
// (firestore.rules genel kapalı kuralı istemcileri engeller).
//   calendarFeeds/{token}         -> { ownerUid, content, sizeBytes, updatedAt }
//   calendarFeedOwners/{uid}      -> { token, updatedAt }
// ============================================================================
const CALENDAR_FEED_MAX_BYTES = 600 * 1024;
const CALENDAR_FEED_TOKEN_RE = /^[a-f0-9]{64}$/;

app.post(
  '/api/calendar/feed',
  exportRateLimiter,
  requireAppCheckIfEnforced,
  requireFirebaseAuth,
  async (req: Request, res: Response) => {
    const firebaseUser = res.locals.firebaseUser as VerifiedFirebaseTokenUser | undefined;
    const uid = firebaseUser?.uid;
    if (!uid) {
      res.status(401).json({ error: 'Bu işlem için oturum açmanız gerekiyor.' });
      return;
    }

    const { icsContent, rotate } = req.body || {};
    if (
      typeof icsContent !== 'string' ||
      !icsContent.startsWith('BEGIN:VCALENDAR') ||
      !icsContent.trimEnd().endsWith('END:VCALENDAR') ||
      Buffer.byteLength(icsContent, 'utf-8') > CALENDAR_FEED_MAX_BYTES
    ) {
      res.status(400).json({ error: 'Geçersiz veya çok büyük takvim verisi.' });
      return;
    }

    const adminDb = resolveAuthoritativeAdminFirestore();
    if (!adminDb) {
      res.status(503).json({ error: 'Takvim linki şu anda oluşturulamıyor. Lütfen sonra tekrar deneyin.' });
      return;
    }

    try {
      const ownerRef = adminDb.collection('calendarFeedOwners').doc(uid);
      const ownerSnap = await ownerRef.get();
      const existingToken = ownerSnap.exists ? String(ownerSnap.get('token') || '') : '';
      const hasValidExisting = CALENDAR_FEED_TOKEN_RE.test(existingToken);
      const token =
        hasValidExisting && rotate !== true ? existingToken : crypto.randomBytes(32).toString('hex');

      const nowMs = Date.now();
      const batch = adminDb.batch();
      if (hasValidExisting && existingToken !== token) {
        batch.delete(adminDb.collection('calendarFeeds').doc(existingToken));
      }
      batch.set(adminDb.collection('calendarFeeds').doc(token), {
        ownerUid: uid,
        content: icsContent,
        sizeBytes: Buffer.byteLength(icsContent, 'utf-8'),
        updatedAt: nowMs,
      });
      batch.set(ownerRef, { token, updatedAt: nowMs });
      await batch.commit();

      res.json({ token, feedPath: `/api/calendar/feed/${token}.ics` });
    } catch {
      res.status(500).json({ error: 'Takvim linki kaydedilemedi.' });
    }
  }
);

app.post(
  '/api/calendar/feed/disable',
  exportRateLimiter,
  requireAppCheckIfEnforced,
  requireFirebaseAuth,
  async (_req: Request, res: Response) => {
    const firebaseUser = res.locals.firebaseUser as VerifiedFirebaseTokenUser | undefined;
    const uid = firebaseUser?.uid;
    if (!uid) {
      res.status(401).json({ error: 'Bu işlem için oturum açmanız gerekiyor.' });
      return;
    }
    const adminDb = resolveAuthoritativeAdminFirestore();
    if (!adminDb) {
      res.status(503).json({ error: 'Takvim linki şu anda kapatılamıyor. Lütfen sonra tekrar deneyin.' });
      return;
    }
    try {
      const ownerRef = adminDb.collection('calendarFeedOwners').doc(uid);
      const ownerSnap = await ownerRef.get();
      const token = ownerSnap.exists ? String(ownerSnap.get('token') || '') : '';
      const batch = adminDb.batch();
      if (CALENDAR_FEED_TOKEN_RE.test(token)) {
        batch.delete(adminDb.collection('calendarFeeds').doc(token));
      }
      batch.delete(ownerRef);
      await batch.commit();
      res.json({ ok: true });
    } catch {
      res.status(500).json({ error: 'Takvim linki kapatılamadı.' });
    }
  }
);

app.get('/api/calendar/feed/:file', exportRateLimiter, async (req: Request, res: Response) => {
  const file = String(req.params.file || '');
  const token = file.endsWith('.ics') ? file.slice(0, -4) : file;
  if (!CALENDAR_FEED_TOKEN_RE.test(token)) {
    res.status(404).send('Takvim bulunamadı.');
    return;
  }
  const adminDb = resolveAuthoritativeAdminFirestore();
  if (!adminDb) {
    res.status(503).send('Takvim şu anda açılamıyor.');
    return;
  }
  try {
    const snap = await adminDb.collection('calendarFeeds').doc(token).get();
    const content = snap.exists ? snap.get('content') : null;
    if (typeof content !== 'string' || !content) {
      res.status(404).send('Takvim bulunamadı veya kapatıldı.');
      return;
    }
    const buf = Buffer.from(content, 'utf-8');
    res.writeHead(200, {
      'Content-Type': 'text/calendar; charset=utf-8',
      'X-Content-Type-Options': 'nosniff',
      'Content-Disposition': 'inline; filename="vardiya112-nobetlerim.ics"',
      'Content-Length': String(buf.length),
      'Cache-Control': 'private, max-age=900',
      'X-Robots-Tag': 'noindex',
    });
    res.end(buf);
  } catch {
    res.status(500).send('Takvim okunamadı.');
  }
});

app.post(
  '/api/calendar/image',
  exportRateLimiter,
  requireAppCheckIfEnforced,
  requireFirebaseAuth,
  async (req: Request, res: Response) => {
    const { base64Data, filename } = req.body || {};
    if (typeof base64Data !== 'string' || base64Data.length < 32) {
      res.status(400).json({ error: 'Geçersiz görsel verisi.' });
      return;
    }

    const cleanBase64 = base64Data.replace(/^data:image\/[a-zA-Z0-9.+-]+;base64,/, '').trim();
    const buffer = Buffer.from(cleanBase64, 'base64');
    const MAX_IMAGE_BYTES = 10 * 1024 * 1024; // 10 MB

    let detectedMime = '';
    if (verifyFileMagicBytes(buffer, 'image/png')) detectedMime = 'image/png';
    else if (verifyFileMagicBytes(buffer, 'image/jpeg')) detectedMime = 'image/jpeg';
    else if (verifyFileMagicBytes(buffer, 'image/webp')) detectedMime = 'image/webp';

    if (buffer.length > MAX_IMAGE_BYTES || !detectedMime) {
      logSecurityEvent('BLOCK', 'INVALID_IMAGE_UPLOAD', req, `Image size=${buffer.length}`);
      res.status(400).json({ error: 'Geçerli bir görsel dosyası oluşturulamadı.' });
      return;
    }

    const now = Date.now();
    for (const [k, v] of imageStore.entries()) {
      if (now - v.createdAt > EXPORT_TOKEN_TTL_MS) {
        imageStore.delete(k);
      }
    }
    if (imageStore.size >= MAX_EXPORT_STORE_ITEMS) {
      const oldestKey = imageStore.keys().next().value;
      if (oldestKey) imageStore.delete(oldestKey);
    }

    const defaultExt =
      detectedMime === 'image/jpeg' ? 'jpg' : detectedMime === 'image/webp' ? 'webp' : 'png';
    const normalizedImageName =
      typeof filename === 'string'
        ? filename
            .replace(/[ğĞ]/g, 'g')
            .replace(/[üÜ]/g, 'u')
            .replace(/[şŞ]/g, 's')
            .replace(/[ıİ]/g, 'i')
            .replace(/[öÖ]/g, 'o')
            .replace(/[çÇ]/g, 'c')
            .replace(/[^a-zA-Z0-9_.-]/g, '-')
            .replace(/-+/g, '-')
            .slice(0, 80)
        : '';
    const safeFilename =
      /^[a-zA-Z0-9_.-]{1,80}\.(png|jpe?g|webp)$/i.test(normalizedImageName)
        ? normalizedImageName
        : `vardiya_takvimi.${defaultExt}`;
    const id = crypto.randomBytes(16).toString('hex');
    imageStore.set(id, {
      buffer,
      filename: safeFilename,
      mimeType: detectedMime,
      createdAt: now,
    });

    const persisted = await persistSharedEphemeralExport(id, {
      kind: 'image',
      filename: safeFilename,
      mimeType: detectedMime,
      contentBase64: buffer.length <= MAX_FIRESTORE_SHARED_EXPORT_BYTES ? cleanBase64 : undefined,
      buffer,
      sizeBytes: buffer.length,
      createdAt: now,
    });

    res.json({
      id,
      downloadUrl: `/api/calendar/image/${id}/${safeFilename}`,
      inlineUrl: `/api/calendar/image/${id}/${safeFilename}?inline=1`,
      shareUrl: `/api/calendar/share/image/${id}/${safeFilename}`,
      storageBackend: persisted.storageBackend,
      ...(persisted.signedUrl ? { signedUrl: persisted.signedUrl } : {}),
    });
  }
);

app.get('/api/calendar/image/:id/:filename', exportRateLimiter, async (req: Request, res: Response) => {
  const id = String(req.params.id || '');
  if (!/^[a-f0-9]{32}$/.test(id)) {
    res.status(400).send('Geçersiz görsel bağlantısı.');
    return;
  }

  const isInline = req.query.inline === '1';
  const forceDirectStream = req.query.direct === '1';
  let filename = '';
  let mimeType = 'image/png';
  let buffer: Buffer | null = null;
  const localEntry = imageStore.get(id);
  if (localEntry && Date.now() - localEntry.createdAt <= EXPORT_TOKEN_TTL_MS) {
    filename = localEntry.filename;
    mimeType = localEntry.mimeType || 'image/png';
    buffer = localEntry.buffer;
  } else {
    imageStore.delete(id);
    const shared = await readSharedEphemeralExport(id, 'image', {
      allowSignedUrlRedirect: !forceDirectStream,
      inline: isInline,
    });
    if (shared) {
      if (shared.signedUrl) {
        res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
        res.setHeader('X-Export-Storage', 'gcs-signed-url');
        res.redirect(302, shared.signedUrl);
        return;
      }
      filename = shared.filename;
      mimeType = shared.mimeType || 'image/png';
      buffer = shared.buffer;
    }
  }

  if (!buffer) {
    res.status(404).send('Görsel süresi doldu veya bulunamadı.');
    return;
  }

  const encodedName = encodeURIComponent(filename);
  res.writeHead(200, {
    'Content-Type': mimeType,
    'X-Content-Type-Options': 'nosniff',
    'Content-Disposition': `${isInline ? 'inline' : 'attachment'}; filename="${filename}"; filename*=UTF-8''${encodedName}`,
    'Content-Length': String(buffer.length),
    'Cache-Control': 'no-cache, no-store, must-revalidate',
  });
  res.end(buffer);
});

app.post(
  '/api/calendar/pdf',
  exportRateLimiter,
  requireAppCheckIfEnforced,
  requireFirebaseAuth,
  async (req: Request, res: Response) => {
    const { base64Data, filename } = req.body || {};
    if (typeof base64Data !== 'string' || base64Data.length < 32) {
      res.status(400).json({ error: 'Geçersiz PDF verisi.' });
      return;
    }

    const cleanBase64 = base64Data
      .replace(/^data:application\/pdf(?:;charset=[^;]+)?;base64,/i, '')
      .trim();
    const buffer = Buffer.from(cleanBase64, 'base64');
    const MAX_PDF_BYTES = 10 * 1024 * 1024; // 10 MB

    if (buffer.length > MAX_PDF_BYTES || !verifyFileMagicBytes(buffer, 'application/pdf')) {
      logSecurityEvent('BLOCK', 'INVALID_PDF_EXPORT', req, `PDF size=${buffer.length}`);
      res.status(400).json({ error: 'Geçerli bir PDF dosyası oluşturulamadı.' });
      return;
    }

    const now = Date.now();
    for (const [k, v] of pdfStore.entries()) {
      if (now - v.createdAt > EXPORT_TOKEN_TTL_MS) {
        pdfStore.delete(k);
      }
    }
    if (pdfStore.size >= MAX_EXPORT_STORE_ITEMS) {
      const oldestKey = pdfStore.keys().next().value;
      if (oldestKey) pdfStore.delete(oldestKey);
    }

    const normalizedPdfName =
      typeof filename === 'string'
        ? filename
            .replace(/[ğĞ]/g, 'g')
            .replace(/[üÜ]/g, 'u')
            .replace(/[şŞ]/g, 's')
            .replace(/[ıİ]/g, 'i')
            .replace(/[öÖ]/g, 'o')
            .replace(/[çÇ]/g, 'c')
            .replace(/[^a-zA-Z0-9_.-]/g, '-')
            .replace(/-+/g, '-')
            .slice(0, 80)
        : '';
    const safeFilename =
      /^[a-zA-Z0-9_.-]{1,80}\.pdf$/i.test(normalizedPdfName)
        ? normalizedPdfName
        : 'vardiya_112.pdf';
    const id = crypto.randomBytes(16).toString('hex');
    pdfStore.set(id, {
      buffer,
      filename: safeFilename,
      createdAt: now,
    });

    const persisted = await persistSharedEphemeralExport(id, {
      kind: 'pdf',
      filename: safeFilename,
      mimeType: 'application/pdf',
      contentBase64: buffer.length <= MAX_FIRESTORE_SHARED_EXPORT_BYTES ? cleanBase64 : undefined,
      buffer,
      sizeBytes: buffer.length,
      createdAt: now,
    });

    res.json({
      id,
      downloadUrl: `/api/calendar/pdf/${id}/${safeFilename}`,
      inlineUrl: `/api/calendar/pdf/${id}/${safeFilename}?inline=1`,
      shareUrl: `/api/calendar/share/pdf/${id}/${safeFilename}`,
      storageBackend: persisted.storageBackend,
      ...(persisted.signedUrl ? { signedUrl: persisted.signedUrl } : {}),
    });
  }
);

app.get('/api/calendar/pdf/:id/:filename', exportRateLimiter, async (req: Request, res: Response) => {
  const id = String(req.params.id || '');
  if (!/^[a-f0-9]{32}$/.test(id)) {
    res.status(400).send('Geçersiz PDF bağlantısı.');
    return;
  }

  const isInline = req.query.inline === '1';
  const forceDirectStream = req.query.direct === '1';
  let filename = '';
  let buffer: Buffer | null = null;
  const localEntry = pdfStore.get(id);
  if (localEntry && Date.now() - localEntry.createdAt <= EXPORT_TOKEN_TTL_MS) {
    filename = localEntry.filename;
    buffer = localEntry.buffer;
  } else {
    pdfStore.delete(id);
    const shared = await readSharedEphemeralExport(id, 'pdf', {
      allowSignedUrlRedirect: !forceDirectStream,
      inline: isInline,
    });
    if (shared) {
      if (shared.signedUrl) {
        res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
        res.setHeader('X-Export-Storage', 'gcs-signed-url');
        res.redirect(302, shared.signedUrl);
        return;
      }
      filename = shared.filename;
      buffer = shared.buffer;
    }
  }

  if (!buffer) {
    res.status(404).send('PDF bağlantısının süresi doldu veya bulunamadı.');
    return;
  }

  const encodedName = encodeURIComponent(filename);
  res.writeHead(200, {
    'Content-Type': 'application/pdf',
    'X-Content-Type-Options': 'nosniff',
    'Content-Disposition': `${isInline ? 'inline' : 'attachment'}; filename="${filename}"; filename*=UTF-8''${encodedName}`,
    'Content-Length': String(buffer.length),
    'Cache-Control': 'no-cache, no-store, must-revalidate',
  });
  res.end(buffer);
});

function escapeHtmlAttr(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// Instant direct-file share handoff page for Android APK (shares the real PNG/PDF file via Chrome Web Share API — no Drive, no link)
app.get('/api/calendar/share/:kind/:id/:filename', exportRateLimiter, async (req: Request, res: Response) => {
  const kind = String(req.params.kind || '');
  const id = String(req.params.id || '');
  if ((kind !== 'image' && kind !== 'pdf') || !/^[a-f0-9]{32}$/.test(id)) {
    res.status(400).send('Geçersiz paylaşım isteği.');
    return;
  }

  const now = Date.now();
  let fileName = '';
  let mimeType = '';
  let sizeBytes = 0;

  if (kind === 'image') {
    const entry = imageStore.get(id);
    if (entry && now - entry.createdAt <= EXPORT_TOKEN_TTL_MS) {
      fileName = entry.filename;
      mimeType = entry.mimeType || 'image/png';
      sizeBytes = entry.buffer.length;
    } else {
      imageStore.delete(id);
      const sharedMeta = await readSharedEphemeralExportMetadata(id, 'image');
      if (!sharedMeta) {
        res.status(404).send('Dosyanın süresi doldu. Uygulamadan tekrar paylaşın.');
        return;
      }
      fileName = sharedMeta.filename;
      mimeType = sharedMeta.mimeType || 'image/png';
      sizeBytes = sharedMeta.sizeBytes;
    }
  } else {
    const entry = pdfStore.get(id);
    if (entry && now - entry.createdAt <= EXPORT_TOKEN_TTL_MS) {
      fileName = entry.filename;
      mimeType = 'application/pdf';
      sizeBytes = entry.buffer.length;
    } else {
      pdfStore.delete(id);
      const sharedMeta = await readSharedEphemeralExportMetadata(id, 'pdf');
      if (!sharedMeta) {
        res.status(404).send('Dosyanın süresi doldu. Uygulamadan tekrar paylaşın.');
        return;
      }
      fileName = sharedMeta.filename;
      mimeType = 'application/pdf';
      sizeBytes = sharedMeta.sizeBytes;
    }
  }

  const encodedName = encodeURIComponent(fileName);
  const rawFilePath = `/api/calendar/${kind}/${id}/${encodedName}`;
  const inlineFilePath = `${rawFilePath}?inline=1`;
  const safeNameHtml = escapeHtmlAttr(fileName);
  const sizeLabel =
    sizeBytes < 1024 * 1024
      ? `${(sizeBytes / 1024).toFixed(1)} KB`
      : `${(sizeBytes / (1024 * 1024)).toFixed(2)} MB`;

  const html = `<!doctype html>
<html lang="tr">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
  <meta name="theme-color" content="#0B112A" />
  <title>Vardiya 112 · Dosya Paylaş</title>
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      min-height: 100dvh;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      background: #090D16;
      color: #F8FAFC;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      padding: 20px 16px;
    }
    .card {
      width: 100%;
      max-width: 420px;
      background: #10172A;
      border: 1px solid rgba(148, 163, 184, 0.2);
      border-radius: 22px;
      padding: 18px;
      box-shadow: 0 20px 45px rgba(0, 0, 0, 0.45);
      display: flex;
      flex-direction: column;
      gap: 14px;
    }
    .head { display: flex; flex-direction: column; gap: 3px; }
    .title { font-size: 15px; font-weight: 800; color: #FFFFFF; }
    .meta { font-size: 12px; color: #94A3B8; word-break: break-all; }
    .preview {
      width: 100%;
      max-height: 52vh;
      object-fit: contain;
      border-radius: 14px;
      background: #060912;
      border: 1px solid rgba(148, 163, 184, 0.14);
      cursor: pointer;
    }
    .pdf-box {
      padding: 26px 14px;
      border-radius: 14px;
      background: #0B1224;
      border: 1px solid rgba(148, 163, 184, 0.16);
      text-align: center;
      font-size: 13px;
      font-weight: 700;
      color: #CBD5E1;
    }
    .btn {
      width: 100%;
      min-height: 48px;
      border: 0;
      border-radius: 14px;
      font-size: 14px;
      font-weight: 800;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
      text-decoration: none;
    }
    .btn-primary { background: #E11D48; color: #FFFFFF; }
    .btn-primary:disabled { opacity: 0.55; cursor: wait; }
    .btn-secondary {
      background: rgba(148, 163, 184, 0.14);
      color: #E2E8F0;
      border: 1px solid rgba(148, 163, 184, 0.22);
    }
    .status { font-size: 12px; text-align: center; color: #94A3B8; min-height: 16px; }
  </style>
</head>
<body>
  <div class="card">
    <div class="head">
      <div class="title">Vardiya 112 · Paylaş</div>
      <div class="meta">${safeNameHtml} · ${escapeHtmlAttr(sizeLabel)}</div>
    </div>
    ${
      kind === 'image'
        ? `<img id="previewImg" class="preview" src="${escapeHtmlAttr(inlineFilePath)}" alt="${safeNameHtml}" />`
        : `<div class="pdf-box">PDF Belgesi Hazır: ${safeNameHtml}</div>`
    }
    <button id="shareBtn" type="button" class="btn btn-primary" disabled>Dosya hazırlanıyor...</button>
    <a class="btn btn-secondary" href="${escapeHtmlAttr(rawFilePath)}" download="${safeNameHtml}">Cihaza İndir</a>
    <div id="status" class="status"></div>
  </div>
  <script>
    (function () {
      var fileUrl = ${JSON.stringify(rawFilePath)};
      var fileName = ${JSON.stringify(fileName)};
      var mimeType = ${JSON.stringify(mimeType)};
      var btn = document.getElementById('shareBtn');
      var statusEl = document.getElementById('status');
      var previewImg = document.getElementById('previewImg');
      var readyFile = null;

      async function loadFile() {
        try {
          var resp = await fetch(fileUrl, { cache: 'no-store' });
          if (!resp.ok) throw new Error('HTTP ' + resp.status);
          var blob = await resp.blob();
          readyFile = new File([blob], fileName, { type: mimeType });
          btn.disabled = false;
          btn.textContent = 'Doğrudan Paylaş';
        } catch (e) {
          btn.disabled = false;
          btn.textContent = 'Cihaza İndir';
          statusEl.textContent = 'Dosya yüklenemedi, aşağıdaki düğmeyle indirebilirsiniz.';
        }
      }

      async function triggerShare() {
        if (!readyFile) {
          window.location.href = fileUrl;
          return;
        }
        try {
          if (navigator.share && (!navigator.canShare || navigator.canShare({ files: [readyFile] }))) {
            await navigator.share({ files: [readyFile], title: 'Vardiya 112' });
            statusEl.textContent = 'Paylaşıldı.';
            return;
          }
          window.location.href = fileUrl;
        } catch (err) {
          if (err && err.name === 'AbortError') return;
          statusEl.textContent = 'Doğrudan paylaşım desteklenmiyor, dosya indiriliyor.';
          window.location.href = fileUrl;
        }
      }

      btn.addEventListener('click', triggerShare);
      if (previewImg) previewImg.addEventListener('click', triggerShare);
      loadFile();
    })();
  </script>
</body>
</html>`;

  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
  res.send(html);
});

// Server-side Turkish Audio Transcription for Android WebView / iOS Safari / Capacitor
app.post(
  '/api/voice/transcribe',
  aiRateLimiter,
  requireAppCheckIfEnforced,
  requireFirebaseAuth,
  async (req: Request, res: Response) => {
    try {
      const { mimeType, base64Data } = req.body || {};
      if (typeof base64Data !== 'string' || base64Data.length < 16) {
        res.status(400).json({ error: 'Ses kaydı boş veya geçersiz.' });
        return;
      }

      const rawMime =
        typeof mimeType === 'string' && mimeType.trim().length > 0
          ? mimeType.split(';')[0].trim().toLowerCase()
          : 'audio/webm';
      if (!ALLOWED_AUDIO_MIMES.has(rawMime)) {
        logSecurityEvent('BLOCK', 'INVALID_AUDIO_MIME', req, `Rejected audio mime=${rawMime}`);
        res.status(400).json({ error: 'Desteklenmeyen ses formatı.' });
        return;
      }

      const cleanBase64 = base64Data.replace(/^data:[^;]+;base64,/, '').trim();
      const audioBuffer = Buffer.from(cleanBase64, 'base64');
      const MAX_AUDIO_BYTES = 6 * 1024 * 1024; // 6 MB
      if (audioBuffer.length < 16 || audioBuffer.length > MAX_AUDIO_BYTES) {
        logSecurityEvent('BLOCK', 'AUDIO_SIZE_EXCEEDED', req, `Audio bytes=${audioBuffer.length}`);
        res.status(400).json({
          error:
            audioBuffer.length < 16
              ? 'Ses kaydı çok kısa veya boş.'
              : 'Ses kaydı boyutu çok büyük (Maksimum 6 MB).',
        });
        return;
      }

      const geminiMime = normalizeAudioMimeForGemini(rawMime);
      const response = await generateGeminiContentResilient(
        {
          model: 'gemini-3.5-transcribe',
          contents: {
            parts: [
              {
                inlineData: {
                  mimeType: geminiMime,
                  data: cleanBase64,
                },
              },
              {
                text: 'Bu Türkçe ses kaydını yazıya dök. Konuşmacı 112 vardiya grubu için personel isimleri (ad soyad) söylüyor olabilir. Yalnızca duyduğun isimleri virgülle ayrılmış düz metin olarak yaz, başka hiçbir açıklama ekleme.',
              },
            ],
          },
        },
        25000
      );

      const transcript = (response.text ?? '').trim();
      res.json({ transcript });
    } catch (error: unknown) {
      if (error instanceof GeminiApiHttpError) {
        res.status(error.status).json({
          code: error.code,
          error: error.message,
        });
        return;
      }
      console.error('Voice transcription error:', error);
      const errMsg = IS_PRODUCTION
        ? 'Ses kaydı metne çevrilirken bir hata oluştu.'
        : error instanceof Error
        ? error.message
        : 'Ses kaydı metne çevrilirken bir hata oluştu.';
      res.status(500).json({ error: errMsg });
    }
  }
);

// Live Weather Proxy (Open-Meteo, 5-min in-memory cache per coordinate)
const weatherCache = new Map<string, { payload: unknown; cachedAt: number }>();

app.get('/api/weather', exportRateLimiter, async (req: Request, res: Response) => {
  try {
    const lat = Number(req.query.lat);
    const lng = Number(req.query.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
      res.status(400).json({ error: 'Geçersiz koordinat.' });
      return;
    }

    const key = `${lat.toFixed(2)},${lng.toFixed(2)}`;
    const cached = weatherCache.get(key);
    if (cached && Date.now() - cached.cachedAt < 5 * 60 * 1000) {
      res.json(cached.payload);
      return;
    }

    if (weatherCache.size > 250) {
      const oldestKey = weatherCache.keys().next().value;
      if (oldestKey) weatherCache.delete(oldestKey);
    }

    const fetchWithTimeout = async (url: string, ms = 7000) => {
      const controller = new AbortController();
      const t = setTimeout(() => controller.abort(), ms);
      try {
        return await fetch(url, { signal: controller.signal });
      } finally {
        clearTimeout(t);
      }
    };

    const safeLat = encodeURIComponent(lat.toFixed(4));
    const safeLng = encodeURIComponent(lng.toFixed(4));
    const openMeteoUrl = `https://api.open-meteo.com/v1/forecast?latitude=${safeLat}&longitude=${safeLng}&current=temperature_2m,apparent_temperature,weather_code,is_day&timezone=Europe%2FIstanbul`;
    try {
      const upstream = await fetchWithTimeout(openMeteoUrl);
      if (upstream.ok) {
        const payload = await upstream.json();
        weatherCache.set(key, { payload, cachedAt: Date.now() });
        res.json(payload);
        return;
      }
    } catch {
      // Fall through to wttr.in backup
    }

    try {
      const backup = await fetchWithTimeout(`https://wttr.in/${safeLat},${safeLng}?format=j1`);
      if (backup.ok) {
        const payload = await backup.json();
        weatherCache.set(key, { payload, cachedAt: Date.now() });
        res.json(payload);
        return;
      }
    } catch {
      // Fall through to stale cache or error
    }

    if (cached) {
      res.json(cached.payload);
      return;
    }
    res.status(502).json({ error: 'Hava durumu alınamadı.' });
  } catch {
    res.status(500).json({ error: 'Hava durumu servisine ulaşılamadı.' });
  }
});

// ============================================================================
// SERVER-SIDE IP GEOLOCATION FALLBACK (Bypasses WebView / iframe GPS blocks & CORS)
// ============================================================================
function isPrivateOrLocalIp(ip: string): boolean {
  const clean = ip.replace(/^::ffff:/, '').trim();
  if (!clean || clean === 'unknown' || clean === '::1' || clean === 'localhost') return true;
  if (clean.startsWith('127.') || clean.startsWith('10.') || clean.startsWith('192.168.')) return true;
  if (/^172\.(1[6-9]|2\d|3[01])\./.test(clean)) return true;
  if (clean.startsWith('fc') || clean.startsWith('fd') || clean.startsWith('fe80:')) return true;
  return false;
}

async function fetchServerGeoProvider(
  url: string,
  timeoutMs = 3500
): Promise<{ lat: number; lng: number; city?: string } | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const resp = await fetch(url, {
      headers: { Accept: 'application/json', 'User-Agent': 'Vardiya112-Server/3.9' },
      signal: controller.signal,
    });
    if (!resp.ok) return null;
    const data = (await resp.json()) as Record<string, unknown>;
    if (data.success === false || data.status === 'fail') return null;
    const rawLat = data.latitude ?? data.lat;
    const rawLng = data.longitude ?? data.lon ?? data.lng;
    const lat = typeof rawLat === 'number' ? rawLat : parseFloat(String(rawLat ?? ''));
    const lng = typeof rawLng === 'number' ? rawLng : parseFloat(String(rawLng ?? ''));
    if (
      !Number.isFinite(lat) ||
      !Number.isFinite(lng) ||
      Math.abs(lat) > 90 ||
      Math.abs(lng) > 180 ||
      (lat === 0 && lng === 0)
    ) {
      return null;
    }
    const city = typeof data.city === 'string' ? data.city.trim() : undefined;
    return { lat, lng, city };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

app.get('/api/geo/ip', exportRateLimiter, async (req: Request, res: Response) => {
  try {
    // 1. Check proxy geo headers first (Cloud Run / GFE / Cloudflare)
    const gfeLatLng = String(req.headers['x-appengine-citylatlong'] || '').trim();
    if (gfeLatLng.includes(',')) {
      const [latStr, lngStr] = gfeLatLng.split(',');
      const lat = parseFloat(latStr);
      const lng = parseFloat(lngStr);
      if (Number.isFinite(lat) && Number.isFinite(lng) && (lat !== 0 || lng !== 0)) {
        res.json({
          lat,
          lng,
          city: String(req.headers['x-appengine-city'] || '').trim() || undefined,
          source: 'ip',
        });
        return;
      }
    }

    const rawIp = getClientIp(req).replace(/^::ffff:/, '').trim();
    const isValidPublicIp =
      !isPrivateOrLocalIp(rawIp) && /^[0-9a-fA-F:.]{3,45}$/.test(rawIp);
    const encodedIp = isValidPublicIp ? encodeURIComponent(rawIp) : '';

    const urls = isValidPublicIp
      ? [
          `http://ip-api.com/json/${encodedIp}?fields=status,lat,lon,city`,
          `https://get.geojs.io/v1/ip/geo/${encodedIp}.json`,
          `https://ipwho.is/${encodedIp}`,
        ]
      : [
          'http://ip-api.com/json/?fields=status,lat,lon,city',
          'https://get.geojs.io/v1/ip/geo.json',
          'https://ipwho.is/',
        ];

    const attempts = urls.map((url) =>
      fetchServerGeoProvider(url, 3800).then((result) => {
        if (!result) throw new Error('no-geo');
        return result;
      })
    );

    const winner = await Promise.any(attempts).catch(() => null);
    if (winner) {
      res.setHeader('Cache-Control', 'no-store');
      res.json({ ...winner, source: 'ip' });
      return;
    }

    res.status(502).json({ error: 'Konum bilgisi ağ üzerinden tespit edilemedi.' });
  } catch {
    res.status(500).json({ error: 'Konum servisine ulaşılamadı.' });
  }
});

// ============================================================================
// DEVELOPER FEEDBACK & BUG REPORT NOTIFICATION (Hidden Developer Email)
// ============================================================================
const FEEDBACK_CATEGORIES: Record<string, string> = {
  feature: 'Yeni Özellik Ekleme',
  suggestion: 'Tavsiye / Öneri',
  bug: 'Hata Bildirimi',
  other: 'Diğer Bildirim',
};

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function sanitizeMultilineText(input: unknown, maxLen: number): string {
  if (typeof input !== 'string') return '';
  return input
    .replace(/\r\n/g, '\n')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim()
    .slice(0, maxLen);
}

app.post(
  '/api/developer-feedback',
  feedbackRateLimiter,
  async (req: Request, res: Response) => {
    try {
      const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : null;
      if (!body) {
        res.status(400).json({ error: 'Geçersiz bildirim verisi.' });
        return;
      }

      const rawCategory = typeof body.category === 'string' ? body.category.trim().toLowerCase() : '';
      const category = Object.prototype.hasOwnProperty.call(FEEDBACK_CATEGORIES, rawCategory)
        ? rawCategory
        : '';
      const subject = sanitizePlainText(body.subject, 120);
      const message = sanitizeMultilineText(body.message, 2000);
      const senderName = sanitizePlainText(body.senderName, 80) || 'Anonim Kullanıcı';
      const contactNote = sanitizePlainText(body.contactNote, 100);
      const appRole = body.appRole === 'admin' ? 'Yönetici' : 'Personel';
      const unitName = sanitizePlainText(body.unitName, 100) || 'Belirtilmedi';
      const appVersion = sanitizePlainText(body.appVersion, 32) || 'Bilinmiyor';
      const deviceInfo = sanitizePlainText(body.deviceInfo, 160);

      if (!category) {
        res.status(400).json({ error: 'Lütfen geçerli bir bildirim türü seçin.' });
        return;
      }
      if (subject.length < 3) {
        res.status(400).json({ error: 'Konu başlığı en az 3 karakter olmalıdır.' });
        return;
      }
      if (message.length < 10) {
        res.status(400).json({ error: 'Açıklama en az 10 karakter olmalıdır.' });
        return;
      }

      // Optional cryptographic Firebase Auth verification (never trusts spoofed client UID/email)
      let verifiedUid = '';
      let verifiedEmail = '';
      const authHeader = req.headers.authorization;
      if (authHeader && authHeader.startsWith('Bearer ')) {
        const token = authHeader.slice('Bearer '.length).trim();
        if (token.length >= 20 && token.length <= 4096) {
          try {
            const verified = await verifyFirebaseIdToken(token);
            if (verified) {
              verifiedUid = verified.uid;
              verifiedEmail = verified.email || '';
            }
          } catch {
            // Optional auth — proceed without verified metadata
          }
        }
      }

      const referenceId = `FB-${Date.now().toString(36).toUpperCase()}-${crypto
        .randomBytes(2)
        .toString('hex')
        .toUpperCase()}`;
      const categoryLabel = FEEDBACK_CATEGORIES[category];
      const submittedAtTr = new Intl.DateTimeFormat('tr-TR', {
        dateStyle: 'medium',
        timeStyle: 'short',
        timeZone: 'Europe/Istanbul',
      }).format(new Date());

      const mailSubject = `[Vardiya 112 - ${categoryLabel}] ${subject}`;
      const plainTextLines = [
        `Vardiya 112 Yeni Kullanıcı Bildirimi (${referenceId})`,
        `====================================================`,
        `Tür: ${categoryLabel}`,
        `Konu: ${subject}`,
        `Tarih: ${submittedAtTr}`,
        `Gönderen: ${senderName} (${appRole})`,
        `Kurum / Birim: ${unitName}`,
        `Sürüm: ${appVersion}`,
        contactNote ? `Geri Dönüş Notu: ${contactNote}` : '',
        verifiedEmail ? `Doğrulanmış Hesap: ${verifiedEmail}` : '',
        verifiedUid ? `Kullanıcı ID: ${verifiedUid}` : '',
        deviceInfo ? `Cihaz: ${deviceInfo}` : '',
        ``,
        `Mesaj:`,
        message,
      ].filter(Boolean);
      const plainBody = plainTextLines.join('\n');

      const htmlBody = `
        <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 600px; margin: 0 auto; color: #0f172a; background: #f8fafc; padding: 20px; border-radius: 14px; border: 1px solid #e2e8f0;">
          <div style="background: #0f172a; color: #ffffff; padding: 14px 18px; border-radius: 10px; margin-bottom: 16px;">
            <div style="font-size: 11px; letter-spacing: 0.08em; text-transform: uppercase; color: #fb923c; font-weight: 700;">Vardiya 112 · Geliştirici Bildirimi</div>
            <div style="font-size: 17px; font-weight: 800; margin-top: 4px;">${escapeHtml(subject)}</div>
          </div>
          <table style="width: 100%; border-collapse: collapse; font-size: 13px; margin-bottom: 16px; background: #ffffff; border-radius: 10px; overflow: hidden; border: 1px solid #e2e8f0;">
            <tr><td style="padding: 8px 12px; color: #64748b; width: 140px; border-bottom: 1px solid #f1f5f9;">Referans</td><td style="padding: 8px 12px; font-weight: 700; border-bottom: 1px solid #f1f5f9;">${escapeHtml(referenceId)}</td></tr>
            <tr><td style="padding: 8px 12px; color: #64748b; border-bottom: 1px solid #f1f5f9;">Bildirim Türü</td><td style="padding: 8px 12px; font-weight: 700; color: #ea580c; border-bottom: 1px solid #f1f5f9;">${escapeHtml(categoryLabel)}</td></tr>
            <tr><td style="padding: 8px 12px; color: #64748b; border-bottom: 1px solid #f1f5f9;">Gönderen</td><td style="padding: 8px 12px; border-bottom: 1px solid #f1f5f9;">${escapeHtml(senderName)} (${escapeHtml(appRole)})</td></tr>
            <tr><td style="padding: 8px 12px; color: #64748b; border-bottom: 1px solid #f1f5f9;">Kurum / Birim</td><td style="padding: 8px 12px; border-bottom: 1px solid #f1f5f9;">${escapeHtml(unitName)}</td></tr>
            <tr><td style="padding: 8px 12px; color: #64748b; border-bottom: 1px solid #f1f5f9;">Tarih / Sürüm</td><td style="padding: 8px 12px; border-bottom: 1px solid #f1f5f9;">${escapeHtml(submittedAtTr)} · ${escapeHtml(appVersion)}</td></tr>
            ${contactNote ? `<tr><td style="padding: 8px 12px; color: #64748b; border-bottom: 1px solid #f1f5f9;">İletişim Notu</td><td style="padding: 8px 12px; border-bottom: 1px solid #f1f5f9;">${escapeHtml(contactNote)}</td></tr>` : ''}
            ${verifiedEmail ? `<tr><td style="padding: 8px 12px; color: #64748b;">Hesap</td><td style="padding: 8px 12px;">${escapeHtml(verifiedEmail)}</td></tr>` : ''}
          </table>
          <div style="background: #ffffff; border: 1px solid #e2e8f0; border-radius: 10px; padding: 14px; font-size: 14px; line-height: 1.6; white-space: pre-wrap;">${escapeHtml(message)}</div>
        </div>
      `;

      // Strictly server-side recipient — NEVER sent to client or exposed in API responses
      const recipientEmail = (process.env.DEVELOPER_NOTIFY_EMAIL || '').trim();
      const resendApiKey = (process.env.RESEND_API_KEY || '').trim();
      const smtpHost = (process.env.SMTP_HOST || '').trim();
      const smtpPort = Number(process.env.SMTP_PORT) || 465;
      const smtpUser = (process.env.SMTP_USER || '').trim();
      const smtpPass = (process.env.SMTP_PASS || '').trim();
      const fromAddress =
        (process.env.SMTP_FROM || '').trim() ||
        (smtpUser ? `Vardiya 112 <${smtpUser}>` : 'Vardiya 112 <onboarding@resend.dev>');

      let emailDelivered = false;

      if (recipientEmail && resendApiKey) {
        try {
          const controller = new AbortController();
          const timer = setTimeout(() => controller.abort(), 10000);
          try {
            const resendResp = await fetch('https://api.resend.com/emails', {
              method: 'POST',
              headers: {
                Authorization: `Bearer ${resendApiKey}`,
                'Content-Type': 'application/json',
              },
              body: JSON.stringify({
                from: fromAddress,
                to: [recipientEmail],
                subject: mailSubject,
                text: plainBody,
                html: htmlBody,
              }),
              signal: controller.signal,
            });
            emailDelivered = resendResp.ok;
          } finally {
            clearTimeout(timer);
          }
        } catch (err) {
          console.error('Developer feedback Resend delivery failed:', err instanceof Error ? err.message : 'unknown');
        }
      } else if (recipientEmail && smtpHost && smtpUser && smtpPass) {
        try {
          const transporter = nodemailer.createTransport({
            host: smtpHost,
            port: smtpPort,
            secure: smtpPort === 465,
            auth: {
              user: smtpUser,
              pass: smtpPass,
            },
            connectionTimeout: 10000,
            greetingTimeout: 10000,
            socketTimeout: 12000,
          });
          await transporter.sendMail({
            from: fromAddress,
            to: recipientEmail,
            subject: mailSubject,
            text: plainBody,
            html: htmlBody,
          });
          emailDelivered = true;
        } catch (err) {
          console.error('Developer feedback SMTP delivery failed:', err instanceof Error ? err.message : 'unknown');
        }
      }

      // Intentionally return only sanitized confirmation without exposing any email address or mail config
      res.status(200).json({
        ok: true,
        referenceId,
        emailDelivered,
      });
    } catch {
      res.status(500).json({ error: 'Bildirim iletilirken beklenmeyen bir hata oluştu.' });
    }
  }
);

// ============================================================================
// SERVER-CONNECTED IN-APP UPDATE MANIFEST & VERSIONED APK STORAGE PIPELINE
// ============================================================================
const SERVER_BOOT_ISO = new Date().toISOString();
const APK_SIGNED_URL_TTL_MS = 15 * 60 * 1000;

let cachedLocalApkMeta: {
  apkPath: string;
  mtimeMs: number;
  sizeBytes: number;
  updatedAt: string;
  inspected: InspectedApkMetadata;
} | null = null;

function getExtraAllowedApkHostsFromEnvAndRequest(req?: Request): string[] {
  const hosts = new Set<string>();
  const rawExtra = (process.env.ALLOWED_APK_DOWNLOAD_HOSTS || '').trim();
  for (const h of rawExtra.split(',')) {
    const clean = h.trim().toLowerCase();
    if (clean) hosts.add(clean);
  }
  if (req) {
    const forwardedHost = String(req.headers['x-forwarded-host'] || req.headers.host || '')
      .split(',')[0]
      .trim()
      .split(':')[0]
      .toLowerCase();
    if (forwardedHost && !forwardedHost.includes('localhost') && !/^\d{1,3}(\.\d{1,3}){3}$/.test(forwardedHost)) {
      hosts.add(forwardedHost);
    }
  }
  return Array.from(hosts);
}

function resolveSharedPublicOrigin(): string {
  const candidates = [process.env.SHARED_APP_URL, process.env.PUBLIC_APP_URL];
  for (const raw of candidates) {
    if (typeof raw !== 'string' || !raw.trim()) continue;
    try {
      const parsed = new URL(raw.trim());
      if (parsed.protocol === 'https:' && !parsed.hostname.toLowerCase().startsWith('ais-dev-')) {
        return parsed.origin;
      }
    } catch {
      // ignore invalid URL
    }
  }
  return '';
}

function buildPublicHttpsUrlForRequest(
  req: Request | undefined,
  relativePath: string,
  preferSharedPublicOrigin = false
): string {
  const sharedOrigin = resolveSharedPublicOrigin();
  if (!req) {
    return preferSharedPublicOrigin && sharedOrigin ? `${sharedOrigin}${relativePath}` : relativePath;
  }
  const forwardedProto = String(req.headers['x-forwarded-proto'] || req.protocol || '')
    .split(',')[0]
    .trim()
    .toLowerCase();
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '')
    .split(',')[0]
    .trim();
  if (preferSharedPublicOrigin && host.toLowerCase().startsWith('ais-dev-') && sharedOrigin) {
    return `${sharedOrigin}${relativePath}`;
  }
  if (forwardedProto === 'https' && host && !host.startsWith('localhost') && !host.startsWith('127.0.0.1')) {
    return `https://${host}${relativePath}`;
  }
  return preferSharedPublicOrigin && sharedOrigin ? `${sharedOrigin}${relativePath}` : relativePath;
}

function inspectLocalApkIfPresent(): {
  apkPath: string;
  updatedAt: string;
  inspected: InspectedApkMetadata;
} | null {
  const candidates = [
    path.resolve(__dirname, 'apk-release', 'Vardiya112.apk'),
    path.resolve(__dirname, 'public', 'Vardiya112.apk'),
  ];
  const apkPath = candidates.find((p) => fs.existsSync(p));
  if (!apkPath) return null;

  try {
    const stat = fs.statSync(apkPath);
    if (
      cachedLocalApkMeta &&
      cachedLocalApkMeta.apkPath === apkPath &&
      cachedLocalApkMeta.mtimeMs === stat.mtimeMs &&
      cachedLocalApkMeta.sizeBytes === stat.size
    ) {
      return cachedLocalApkMeta;
    }

    const buf = fs.readFileSync(apkPath);
    const inspected = inspectApkBuffer(buf, {
      expectedAppId: ANDROID_APPLICATION_ID,
    });
    cachedLocalApkMeta = {
      apkPath,
      mtimeMs: stat.mtimeMs,
      sizeBytes: stat.size,
      updatedAt: stat.mtime.toISOString(),
      inspected,
    };
    return cachedLocalApkMeta;
  } catch {
    return null;
  }
}

interface LocalOtaBundleInspection {
  otaPath: string;
  version: string;
  versionName: string;
  versionCode: number;
  buildId: string;
  builtAt: string;
  sizeBytes: number;
  sha256: string;
  sha256Short: string;
  updatedAt: string;
}

function inspectLocalOtaIfPresent(): LocalOtaBundleInspection | null {
  const otaPath = path.resolve(__dirname, 'apk-release', 'Vardiya112-ota.bin');
  const metaPath = path.resolve(__dirname, 'apk-release', 'Vardiya112-ota.json');
  if (!fs.existsSync(otaPath) || !fs.existsSync(metaPath)) return null;

  try {
    const stat = fs.statSync(otaPath);
    if (stat.size <= 0) return null;
    const rawMeta = JSON.parse(fs.readFileSync(metaPath, 'utf-8')) as Partial<LocalOtaBundleInspection>;
    const sha = normalizeSha256Hex(rawMeta.sha256);
    if (!sha || typeof rawMeta.versionCode !== 'number' || rawMeta.versionCode < 1) {
      return null;
    }
    if (typeof rawMeta.sizeBytes === 'number' && rawMeta.sizeBytes > 0 && rawMeta.sizeBytes !== stat.size) {
      return null;
    }
    return {
      otaPath,
      version: sanitizePlainText(rawMeta.version || '', 24) || formatVersionLabel(String(rawMeta.versionName || '')),
      versionName: sanitizePlainText(rawMeta.versionName || '', 24) || normalizeVersionName(String(rawMeta.version || '')),
      versionCode: Math.trunc(rawMeta.versionCode),
      buildId: sanitizePlainText(rawMeta.buildId || '', 64),
      builtAt: sanitizePlainText(rawMeta.builtAt || '', 40) || stat.mtime.toISOString(),
      sizeBytes: stat.size,
      sha256: sha,
      sha256Short: sha.slice(0, 12),
      updatedAt: stat.mtime.toISOString(),
    };
  } catch {
    return null;
  }
}

function readLocalReleaseMetadataCompanion(): Partial<CloudAppReleaseDoc> | null {
  const candidates = [
    path.resolve(__dirname, 'apk-release', 'Vardiya112.release.json'),
    path.resolve(__dirname, 'dist', 'app-version.json'),
  ];
  for (const filePath of candidates) {
    try {
      if (!fs.existsSync(filePath)) continue;
      const parsed = JSON.parse(fs.readFileSync(filePath, 'utf-8')) as Record<string, unknown>;
      if (parsed && typeof parsed === 'object') {
        return parsed as Partial<CloudAppReleaseDoc>;
      }
    } catch {
      // ignore corrupted companion metadata
    }
  }
  return null;
}

function readServerAppVersionManifest(): {
  appId: string;
  version: string;
  versionName: string;
  versionCode: number;
  buildId: string;
  builtAt: string;
  releaseTitle: string;
  releaseNotes: string;
} {
  const manifestPath = path.resolve(__dirname, 'dist', 'app-version.json');
  try {
    if (fs.existsSync(manifestPath)) {
      const parsed = JSON.parse(fs.readFileSync(manifestPath, 'utf-8')) as Partial<{
        appId: string;
        version: string;
        versionName: string;
        versionCode: number;
        buildId: string;
        builtAt: string;
        releaseTitle: string;
        releaseNotes: string;
      }>;
      if (parsed.buildId && parsed.version) {
        const version = sanitizePlainText(parsed.version, 24) || 'v3.9.5';
        const versionName = sanitizePlainText(parsed.versionName, 24) || normalizeVersionName(version);
        const versionCode =
          typeof parsed.versionCode === 'number' && parsed.versionCode > 0
            ? Math.trunc(parsed.versionCode)
            : parseVersionCodeFromVersion(versionName);
        return {
          appId: sanitizePlainText(parsed.appId, 128) || ANDROID_APPLICATION_ID,
          version,
          versionName,
          versionCode,
          buildId: sanitizePlainText(parsed.buildId, 64),
          builtAt: sanitizePlainText(parsed.builtAt, 40) || SERVER_BOOT_ISO,
          releaseTitle:
            sanitizePlainText(parsed.releaseTitle, 140) ||
            'Personel Bazlı Ana Sayfa Kartları ve Dünya Nöbet İyileştirmesi',
          releaseNotes: sanitizePlainText(parsed.releaseNotes || '', 800),
        };
      }
    }
  } catch {
    // Fallback to boot metadata
  }
  return {
    appId: ANDROID_APPLICATION_ID,
    version: 'v3.9.5',
    versionName: '3.9.5',
    versionCode: 30905,
    buildId: IS_PRODUCTION ? `prod-${SERVER_BOOT_ISO.slice(0, 19).replace(/[^0-9]/g, '')}` : 'dev-live',
    builtAt: SERVER_BOOT_ISO,
    releaseTitle: 'Personel Bazlı Ana Sayfa Kartları ve Dünya Nöbet İyileştirmesi',
    releaseNotes: '',
  };
}

async function fetchActiveAppMetaReleaseDoc(): Promise<CloudAppReleaseDoc | null> {
  const adminDb = resolveAuthoritativeAdminFirestore();
  if (adminDb) {
    try {
      const snap = await adminDb.collection('appMeta').doc('release').get();
      if (snap.exists) {
        return (snap.data() || null) as CloudAppReleaseDoc | null;
      }
    } catch {
      // Fallback below
    }
  }

  // Fallback read via public Firestore REST when running without initialized Admin SDK
  if (serverAdminTestOverrides?.forceFirestoreUnavailable) {
    return null;
  }
  const projectId = getActiveFirebaseProjectId();
  if (!projectId) return null;

  const url = `${getFirestoreRestBaseUrl()}/appMeta/release`;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 3500);
  try {
    const resp = await fetch(url, { headers: { Accept: 'application/json' }, signal: controller.signal });
    if (!resp.ok) return null;
    const json = (await resp.json()) as { fields?: Record<string, FirestoreRestValue> };
    if (!json?.fields) return null;
    const parsed = parseFirestoreRestFields(json.fields);
    if (typeof parsed.version !== 'string' || typeof parsed.releaseId !== 'string') return null;
    return parsed as unknown as CloudAppReleaseDoc;
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

async function verifyCallerIsVerifiedSuperAdmin(user: VerifiedFirebaseTokenUser): Promise<boolean> {
  if (
    isVerifiedSuperAdminUser({
      uid: user.uid,
      email: user.email,
      emailVerified: user.emailVerified,
    })
  ) {
    return true;
  }
  if (!user.emailVerified || !user.uid) return false;
  const adminDb = resolveAuthoritativeAdminFirestore();
  if (!adminDb) return false;
  try {
    const snap = await adminDb.collection('admins').doc(user.uid).get();
    return snap.exists;
  } catch {
    return false;
  }
}

async function resolveStorageApkDownloadDetails(params: {
  objectPath: string;
  releaseId: string;
  expectedSha256: string;
  expectedSizeBytes: number;
  expectedCertSha256: string;
  updatedAt?: string;
  req?: Request;
}): Promise<ServerApkInfo> {
  const storageCtx = resolveAppReleaseStorageAdapter();
  const fallbackRelativePath = params.releaseId
    ? `/api/apk/download/release/${encodeURIComponent(params.releaseId)}/Vardiya112.apk`
    : '/api/apk/download/Vardiya112.apk';
  const fallbackUrl = buildPublicHttpsUrlForRequest(params.req, fallbackRelativePath);

  if (!storageCtx || !params.objectPath) {
    return {
      available: false,
      objectPath: params.objectPath || '',
      downloadUrl: '',
      sizeBytes: 0,
      sha256: '',
      sha256Short: '',
      signingCertSha256: '',
      contentType: ANDROID_APK_MIME_TYPE,
      updatedAt: '',
    };
  }

  let objectExists = false;
  let actualSizeBytes = params.expectedSizeBytes;
  let resolvedUpdatedAt = params.updatedAt || new Date().toISOString();

  if (typeof storageCtx.adapter.exists === 'function') {
    objectExists = await storageCtx.adapter.exists(params.objectPath).catch(() => false);
    if (objectExists && typeof storageCtx.adapter.getMetadata === 'function') {
      const meta = await storageCtx.adapter.getMetadata(params.objectPath).catch(() => null);
      if (meta) {
        if (meta.sizeBytes > 0) actualSizeBytes = meta.sizeBytes;
        if (meta.updatedAt) resolvedUpdatedAt = meta.updatedAt;
      }
    }
  } else {
    const buf = await storageCtx.adapter.download(params.objectPath).catch(() => null);
    objectExists = Boolean(buf && buf.length > 0);
    if (buf && buf.length > 0) {
      actualSizeBytes = buf.length;
    }
  }

  // Never report an update APK as available when the GCS object is missing or metadata size/hash mismatches!
  const sha = normalizeSha256Hex(params.expectedSha256);
  const cert = normalizeSigningCertSha256(params.expectedCertSha256);
  if (
    !objectExists ||
    !sha ||
    actualSizeBytes <= 0 ||
    (params.expectedSizeBytes > 0 && actualSizeBytes !== params.expectedSizeBytes)
  ) {
    return {
      available: false,
      objectPath: params.objectPath,
      downloadUrl: '',
      sizeBytes: 0,
      sha256: '',
      sha256Short: '',
      signingCertSha256: cert,
      contentType: ANDROID_APK_MIME_TYPE,
      updatedAt: resolvedUpdatedAt,
    };
  }

  let downloadUrl = fallbackUrl;
  let urlExpiresAt: string | undefined;
  if (storageCtx.mode === 'gcs-signed-url' && typeof storageCtx.adapter.getSignedReadUrl === 'function') {
    const expiresAtMs = Date.now() + APK_SIGNED_URL_TTL_MS;
    const signedUrl = await storageCtx.adapter
      .getSignedReadUrl({
        objectPath: params.objectPath,
        expiresAtMs,
        filename: 'Vardiya112.apk',
        mimeType: ANDROID_APK_MIME_TYPE,
        inline: false,
      })
      .catch(() => null);
    if (signedUrl && isTrustedApkDownloadUrl(signedUrl, { allowRelativeApiPath: false })) {
      downloadUrl = signedUrl;
      urlExpiresAt = new Date(expiresAtMs).toISOString();
    }
  }

  return {
    available: true,
    objectPath: params.objectPath,
    downloadUrl,
    sizeBytes: actualSizeBytes,
    sha256: sha,
    sha256Short: sha.slice(0, 12),
    signingCertSha256: cert || EXPECTED_APK_SIGNING_CERT_SHA256,
    contentType: ANDROID_APK_MIME_TYPE,
    updatedAt: resolvedUpdatedAt,
    urlExpiresAt,
  };
}

async function resolveEffectiveServerVersionManifest(
  req?: Request,
  requestedPlatform?: AppUpdatePlatform
): Promise<ServerAppVersionManifest> {
  const baseManifest = readServerAppVersionManifest();
  const cloudDoc = await fetchActiveAppMetaReleaseDoc();
  const companion = readLocalReleaseMetadataCompanion();
  const localApk = inspectLocalApkIfPresent();
  const localOta = inspectLocalOtaIfPresent();
  const extraHosts = getExtraAllowedApkHostsFromEnvAndRequest(req);

  const cloudCode =
    cloudDoc && typeof cloudDoc.versionCode === 'number' && cloudDoc.versionCode > 0
      ? Math.trunc(cloudDoc.versionCode)
      : cloudDoc?.version
      ? parseVersionCodeFromVersion(cloudDoc.version)
      : 0;

  const baseCode = baseManifest.versionCode;
  const localApkCode = localApk?.inspected.valid ? localApk.inspected.versionCode : 0;

  // A local APK prepared for testing must not supersede an approved Firebase release.
  const useCloudDoc = Boolean(cloudDoc && cloudCode > 0);

  const version = useCloudDoc
    ? formatVersionLabel(cloudDoc!.versionName || cloudDoc!.version)
    : baseManifest.version;
  const versionName = normalizeVersionName(version);
  const versionCode = useCloudDoc ? cloudCode : Math.max(baseCode, localApkCode);
  const buildId =
    (useCloudDoc ? sanitizePlainText(cloudDoc!.buildId, 64) : '') || baseManifest.buildId;
  const releaseId =
    (useCloudDoc ? sanitizePlainText(cloudDoc!.releaseId, 64) : '') ||
    sanitizePlainText(String(companion?.releaseId || ''), 64) ||
    `srv_${versionCode}_${buildId}`;
  const releaseTitle =
    (useCloudDoc ? sanitizePlainText(cloudDoc!.releaseTitle, 140) : '') || baseManifest.releaseTitle;
  const releaseNotes =
    (useCloudDoc ? sanitizePlainText(cloudDoc!.releaseNotes || '', 800) : '') ||
    baseManifest.releaseNotes;
  const minSupportedVersionCode =
    useCloudDoc && typeof cloudDoc!.minSupportedVersionCode === 'number'
      ? Math.max(0, Math.trunc(cloudDoc!.minSupportedVersionCode))
      : 0;
  const forceUpdate = useCloudDoc ? Boolean(cloudDoc!.forceUpdate) : false;
  const iosStoreUrlRaw =
    (useCloudDoc ? cloudDoc!.iosStoreUrl : undefined) ||
    (typeof process.env.IOS_APP_STORE_URL === 'string' ? process.env.IOS_APP_STORE_URL : '');
  const iosStoreUrl = isTrustedIosStoreUrl(iosStoreUrlRaw) ? iosStoreUrlRaw.trim() : '';

  const cloudApkPackageId = useCloudDoc
    ? sanitizePlainText(String(cloudDoc!.apkPackageId || ''), 128)
    : '';
  const cloudOtaPackageId = useCloudDoc
    ? sanitizePlainText(String(cloudDoc!.otaPackageId || ''), 128)
    : '';
  const cloudOtaSha256 = useCloudDoc ? normalizeSha256Hex(cloudDoc!.otaSha256) : '';
  const cloudOtaSizeBytes = useCloudDoc ? Math.max(0, Math.trunc(Number(cloudDoc!.otaSizeBytes || 0))) : 0;

  let apk: ServerApkInfo = {
    available: false,
    objectPath: '',
    packageId: cloudApkPackageId || undefined,
    downloadUrl: '',
    sizeBytes: 0,
    sha256: '',
    sha256Short: '',
    signingCertSha256: '',
    contentType: ANDROID_APK_MIME_TYPE,
    updatedAt: '',
  };

  if (useCloudDoc && cloudDoc!.apkObjectPath) {
    apk = await resolveStorageApkDownloadDetails({
      objectPath: cloudDoc!.apkObjectPath,
      releaseId,
      expectedSha256: cloudDoc!.apkSha256 || '',
      expectedSizeBytes: Number(cloudDoc!.apkSizeBytes || 0),
      expectedCertSha256: cloudDoc!.signingCertSha256 || EXPECTED_APK_SIGNING_CERT_SHA256,
      updatedAt:
        typeof cloudDoc!.updatedAt === 'string'
          ? cloudDoc!.updatedAt
          : baseManifest.builtAt,
      req,
    });
    if (cloudApkPackageId) {
      apk.packageId = cloudApkPackageId;
    }
  } else if (
    useCloudDoc &&
    (cloudApkPackageId ||
      (cloudDoc!.apkDownloadUrl &&
        isTrustedApkDownloadUrl(cloudDoc!.apkDownloadUrl, {
          allowRelativeApiPath: true,
          extraAllowedHosts: extraHosts,
        })))
  ) {
    const sha = normalizeSha256Hex(cloudDoc!.apkSha256);
    const cert = normalizeSigningCertSha256(cloudDoc!.signingCertSha256);
    const size = Number(cloudDoc!.apkSizeBytes || 0);
    if (sha && size > 0) {
      let resolvedCloudDownloadUrl = cloudDoc!.apkDownloadUrl || '';
      if (resolvedCloudDownloadUrl.startsWith('/api/apk/')) {
        resolvedCloudDownloadUrl = buildPublicHttpsUrlForRequest(
          req,
          resolvedCloudDownloadUrl,
          requestedPlatform === 'android' || requestedPlatform === 'ios'
        );
      } else if (resolvedCloudDownloadUrl) {
        try {
          const parsedCloudUrl = new URL(resolvedCloudDownloadUrl);
          if (
            parsedCloudUrl.pathname.startsWith('/api/apk/') &&
            parsedCloudUrl.hostname.toLowerCase().startsWith('ais-dev-')
          ) {
            const rewritten = buildPublicHttpsUrlForRequest(
              req,
              `${parsedCloudUrl.pathname}${parsedCloudUrl.search}`,
              true
            );
            if (
              rewritten &&
              isTrustedApkDownloadUrl(rewritten, {
                allowRelativeApiPath: true,
                extraAllowedHosts: extraHosts,
              })
            ) {
              resolvedCloudDownloadUrl = rewritten;
            }
          }
        } catch {
          // Keep validated URL as-is
        }
      }
      apk = {
        available: true,
        objectPath: '',
        packageId: cloudApkPackageId || undefined,
        downloadUrl: resolvedCloudDownloadUrl,
        sizeBytes: size,
        sha256: sha,
        sha256Short: sha.slice(0, 12),
        signingCertSha256: cert || EXPECTED_APK_SIGNING_CERT_SHA256,
        contentType: ANDROID_APK_MIME_TYPE,
        updatedAt: typeof cloudDoc!.updatedAt === 'string' ? cloudDoc!.updatedAt : baseManifest.builtAt,
      };
    }
  } else if (
    localApk &&
    localApk.inspected.valid &&
    localApk.inspected.versionCode >= baseCode &&
    !useCloudDoc
  ) {
    apk = {
      available: true,
      objectPath: '',
      downloadUrl: buildPublicHttpsUrlForRequest(
        req,
        `/api/apk/download/Vardiya112.apk?v=${encodeURIComponent(localApk.inspected.sha256Short)}`,
        requestedPlatform === 'android' || requestedPlatform === 'ios'
      ),
      sizeBytes: localApk.inspected.sizeBytes,
      sha256: localApk.inspected.sha256,
      sha256Short: localApk.inspected.sha256Short,
      signingCertSha256: localApk.inspected.signingCertSha256,
      contentType: ANDROID_APK_MIME_TYPE,
      updatedAt: localApk.updatedAt,
    };
  }

  let ota: ServerOtaInfo = {
    available: false,
    packageId: '',
    downloadUrl: '',
    sizeBytes: 0,
    sha256: '',
    sha256Short: '',
    updatedAt: '',
  };

  if (useCloudDoc && cloudOtaPackageId && cloudOtaSha256 && cloudOtaSizeBytes > 0) {
    const localMatchesCloudOta = Boolean(localOta && localOta.sha256 === cloudOtaSha256);
    ota = {
      available: true,
      packageId: cloudOtaPackageId,
      downloadUrl: localMatchesCloudOta
        ? buildPublicHttpsUrlForRequest(
            req,
            `/api/app-releases/ota-bundle?v=${encodeURIComponent(cloudOtaSha256.slice(0, 12))}`
          )
        : '',
      sizeBytes: cloudOtaSizeBytes,
      sha256: cloudOtaSha256,
      sha256Short: cloudOtaSha256.slice(0, 12),
      updatedAt: typeof cloudDoc!.updatedAt === 'string' ? cloudDoc!.updatedAt : baseManifest.builtAt,
    };
  } else if (!useCloudDoc && localOta && localOta.versionCode >= baseCode) {
    ota = {
      available: true,
      packageId: '',
      downloadUrl: buildPublicHttpsUrlForRequest(
        req,
        `/api/app-releases/ota-bundle?v=${encodeURIComponent(localOta.sha256Short)}`
      ),
      sizeBytes: localOta.sizeBytes,
      sha256: localOta.sha256,
      sha256Short: localOta.sha256Short,
      updatedAt: localOta.updatedAt,
    };
  }

  const apkBuildMissing = getApkBuildMissing();
  return {
    ok: true,
    schemaVersion: APP_UPDATE_SCHEMA_VERSION,
    platform: requestedPlatform || 'all',
    appId: ANDROID_APPLICATION_ID,
    version,
    versionName,
    versionCode,
    buildId,
    releaseId,
    releaseTitle,
    releaseNotes,
    builtAt: baseManifest.builtAt,
    minSupportedVersionCode,
    forceUpdate,
    iosStoreUrl: iosStoreUrl || undefined,
    environment: IS_PRODUCTION ? 'production' : 'development',
    apk,
    ota,
    capabilities: {
      canBuildLocalApk: apkBuildMissing.length === 0,
      apkBuildMissing,
      canUploadToGcs: Boolean(resolveAppReleaseStorageAdapter() && resolveAuthoritativeAdminFirestore()),
    },
    serverTime: new Date().toISOString(),
  };
}

app.get('/api/app-version', exportRateLimiter, async (req: Request, res: Response) => {
  res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');

  const rawPlat = String(req.query.platform || '').trim().toLowerCase();
  const platform: AppUpdatePlatform =
    rawPlat === 'android' || rawPlat === 'ios' || rawPlat === 'web' ? rawPlat : 'all';

  const manifest = await resolveEffectiveServerVersionManifest(req, platform);
  res.json(manifest);
});

// ============================================================================
// REAL-TIME LIVE UPDATE BROADCAST & SIGNED-IN DEVICE REGISTRY (SSE + HEARTBEAT)
// ============================================================================
interface ConnectedUpdateSseClient {
  req: Request;
  res: Response;
  platform: AppUpdatePlatform;
  deviceId: string;
  heartbeat: ReturnType<typeof setInterval>;
}

interface ServerTrackedDevice {
  deviceId: string;
  ownerUid: string;
  userLabel: string;
  roleMode: 'super_admin' | 'admin' | 'personnel';
  platform: 'android' | 'ios' | 'pwa' | 'web';
  deviceModel: string;
  appVersion: string;
  versionCode: number;
  buildId: string;
  appliedReleaseId: string;
  lastSeenAtMs: number;
  lastPushAtMs: number;
}

const MAX_SSE_UPDATE_CLIENTS = 500;
const MAX_TRACKED_SERVER_DEVICES = 1000;
const DEVICE_STALE_TTL_MS = 24 * 60 * 60 * 1000;
const DEVICE_ONLINE_WINDOW_MS = 3 * 60 * 1000;
const connectedUpdateSseClients = new Set<ConnectedUpdateSseClient>();
const registeredServerDevices = new Map<string, ServerTrackedDevice>();

function sanitizeDeviceIdParam(raw: unknown): string {
  const val = String(raw || '').trim();
  return /^[a-zA-Z0-9_-]{6,64}$/.test(val) ? val : '';
}

function pruneStaleServerDevices(): void {
  const cutoff = Date.now() - DEVICE_STALE_TTL_MS;
  for (const [id, rec] of registeredServerDevices.entries()) {
    if (rec.lastSeenAtMs < cutoff) {
      registeredServerDevices.delete(id);
    }
  }
  while (registeredServerDevices.size > MAX_TRACKED_SERVER_DEVICES) {
    const oldestKey = registeredServerDevices.keys().next().value;
    if (!oldestKey) break;
    registeredServerDevices.delete(oldestKey);
  }
}

function getActiveSseDeviceIds(): Set<string> {
  const active = new Set<string>();
  for (const client of connectedUpdateSseClients) {
    if (client.deviceId && !client.res.writableEnded && !client.res.destroyed) {
      active.add(client.deviceId);
    }
  }
  return active;
}

function writeSseReleaseEvent(client: ConnectedUpdateSseClient, manifest: ServerAppVersionManifest): void {
  try {
    if (client.res.writableEnded || client.res.destroyed) {
      connectedUpdateSseClients.delete(client);
      clearInterval(client.heartbeat);
      return;
    }
    client.res.write(`event: release\ndata: ${JSON.stringify(manifest)}\n\n`);
  } catch {
    connectedUpdateSseClients.delete(client);
    clearInterval(client.heartbeat);
  }
}

async function broadcastAppReleaseToConnectedClients(targetDeviceIds?: string[]): Promise<number> {
  if (connectedUpdateSseClients.size === 0) return 0;
  const targetSet =
    Array.isArray(targetDeviceIds) && targetDeviceIds.length > 0
      ? new Set(targetDeviceIds.map((id) => sanitizeDeviceIdParam(id)).filter(Boolean))
      : null;

  const clients = Array.from(connectedUpdateSseClients);
  let delivered = 0;

  // Cache resolved manifest per (host + platform) so broadcasting to hundreds of devices does 1 lookup
  const manifestCache = new Map<string, ServerAppVersionManifest>();
  for (const client of clients) {
    if (targetSet && (!client.deviceId || !targetSet.has(client.deviceId))) {
      continue;
    }
    const hostKey = String(client.req.headers['x-forwarded-host'] || client.req.headers.host || 'local');
    const cacheKey = `${hostKey}|${client.platform}`;
    let manifest = manifestCache.get(cacheKey);
    if (!manifest) {
      manifest = await resolveEffectiveServerVersionManifest(client.req, client.platform);
      manifestCache.set(cacheKey, manifest);
    }
    writeSseReleaseEvent(client, manifest);
    delivered += 1;
  }
  return delivered;
}

app.get('/api/app-updates/stream', exportRateLimiter, async (req: Request, res: Response) => {
  const rawPlat = String(req.query.platform || '').trim().toLowerCase();
  const platform: AppUpdatePlatform =
    rawPlat === 'android' || rawPlat === 'ios' || rawPlat === 'web' ? rawPlat : 'all';
  const deviceId = sanitizeDeviceIdParam(req.query.deviceId);

  // Cap concurrent SSE sockets to prevent resource exhaustion
  if (connectedUpdateSseClients.size >= MAX_SSE_UPDATE_CLIENTS) {
    const oldest = connectedUpdateSseClients.values().next().value;
    if (oldest) {
      connectedUpdateSseClients.delete(oldest);
      clearInterval(oldest.heartbeat);
      try {
        oldest.res.end();
      } catch {
        // ignore
      }
    }
  }

  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-store, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  if (typeof res.flushHeaders === 'function') {
    res.flushHeaders();
  }

  const heartbeat = setInterval(() => {
    try {
      if (res.writableEnded || res.destroyed) {
        clearInterval(heartbeat);
        connectedUpdateSseClients.delete(client);
        return;
      }
      res.write(': heartbeat\n\n');
    } catch {
      clearInterval(heartbeat);
      connectedUpdateSseClients.delete(client);
    }
  }, 25_000);

  const client: ConnectedUpdateSseClient = { req, res, platform, deviceId, heartbeat };
  connectedUpdateSseClients.add(client);

  if (deviceId) {
    const tracked = registeredServerDevices.get(deviceId);
    if (tracked) {
      tracked.lastSeenAtMs = Date.now();
    }
  }

  req.on('close', () => {
    clearInterval(heartbeat);
    connectedUpdateSseClients.delete(client);
  });

  try {
    const initialManifest = await resolveEffectiveServerVersionManifest(req, platform);
    writeSseReleaseEvent(client, initialManifest);
  } catch {
    // Non-fatal; client still receives subsequent broadcasts
  }
});

app.post(
  '/api/devices/heartbeat',
  exportRateLimiter,
  requireFirebaseAuth,
  requireAppCheckIfEnforced,
  async (req: Request, res: Response) => {
    const verifiedUser = res.locals.firebaseUser as VerifiedFirebaseTokenUser | undefined;
    if (!verifiedUser?.uid) {
      res.status(401).json({ error: 'Cihaz kaydı için geçerli oturum gereklidir.' });
      return;
    }

    const body = (req.body || {}) as Record<string, unknown>;
    const deviceId = sanitizeDeviceIdParam(body.deviceId);
    const expectedPrefix = `${verifiedUser.uid}_`;
    if (!deviceId || !deviceId.startsWith(expectedPrefix)) {
      res.status(400).json({ error: 'Geçersiz cihaz kimliği.' });
      return;
    }

    const rawPlatform = String(body.platform || 'web').trim().toLowerCase();
    const platform: 'android' | 'ios' | 'pwa' | 'web' =
      rawPlatform === 'android' || rawPlatform === 'ios' || rawPlatform === 'pwa'
        ? rawPlatform
        : 'web';
    const isSuper = await verifyCallerIsVerifiedSuperAdmin(verifiedUser);
    const roleMode: 'super_admin' | 'admin' | 'personnel' = isSuper ? 'super_admin' : 'personnel';
    const existing = registeredServerDevices.get(deviceId);
    const now = Date.now();

    pruneStaleServerDevices();
    registeredServerDevices.set(deviceId, {
      deviceId,
      ownerUid: verifiedUser.uid,
      userLabel: sanitizePlainText(String(body.userLabel || verifiedUser.email?.split('@')[0] || 'Kullanıcı'), 80),
      roleMode,
      platform,
      deviceModel: sanitizePlainText(String(body.deviceModel || ''), 80),
      appVersion: sanitizePlainText(String(body.appVersion || 'v0.0.0'), 24) || 'v0.0.0',
      versionCode: Math.max(0, Math.min(2147483647, Math.trunc(Number(body.versionCode || 0) || 0))),
      buildId: sanitizePlainText(String(body.buildId || ''), 64),
      appliedReleaseId: sanitizePlainText(String(body.appliedReleaseId || ''), 64),
      lastSeenAtMs: now,
      lastPushAtMs: existing?.lastPushAtMs || 0,
    });

    res.json({
      ok: true,
      deviceId,
      online: true,
      serverTimeMs: now,
    });
  }
);

app.get(
  '/api/devices',
  exportRateLimiter,
  requireFirebaseAuth,
  requireAppCheckIfEnforced,
  async (_req: Request, res: Response) => {
    const verifiedUser = res.locals.firebaseUser as VerifiedFirebaseTokenUser | undefined;
    if (!verifiedUser || !(await verifyCallerIsVerifiedSuperAdmin(verifiedUser))) {
      res.status(403).json({ error: 'Yalnızca Ana Yönetici kayıtlı cihaz listesini görüntüleyebilir.' });
      return;
    }

    pruneStaleServerDevices();
    const activeSseIds = getActiveSseDeviceIds();
    const now = Date.now();
    const devices = Array.from(registeredServerDevices.values())
      .map((rec) => {
        const sseConnected = activeSseIds.has(rec.deviceId);
        const online = sseConnected || now - rec.lastSeenAtMs < DEVICE_ONLINE_WINDOW_MS;
        return {
          ...rec,
          online,
          sseConnected,
        };
      })
      .sort((a, b) => {
        if (a.online !== b.online) return a.online ? -1 : 1;
        return b.lastSeenAtMs - a.lastSeenAtMs;
      });

    res.json({
      ok: true,
      devices,
      connectedSseCount: connectedUpdateSseClients.size,
    });
  }
);

app.post(
  '/api/devices/push-update',
  exportRateLimiter,
  requireFirebaseAuth,
  requireAppCheckIfEnforced,
  async (req: Request, res: Response) => {
    const verifiedUser = res.locals.firebaseUser as VerifiedFirebaseTokenUser | undefined;
    if (!verifiedUser || !(await verifyCallerIsVerifiedSuperAdmin(verifiedUser))) {
      res.status(403).json({ error: 'Yalnızca Ana Yönetici cihazlara güncelleme gönderebilir.' });
      return;
    }

    const body = (req.body || {}) as { deviceIds?: unknown };
    const rawIds = Array.isArray(body.deviceIds) ? body.deviceIds : [];
    const deviceIds = rawIds
      .slice(0, 200)
      .map((id) => sanitizeDeviceIdParam(id))
      .filter(Boolean);

    const now = Date.now();
    if (deviceIds.length > 0) {
      for (const id of deviceIds) {
        const rec = registeredServerDevices.get(id);
        if (rec) rec.lastPushAtMs = now;
      }
    } else {
      for (const rec of registeredServerDevices.values()) {
        rec.lastPushAtMs = now;
      }
    }

    const notifiedDevices = await broadcastAppReleaseToConnectedClients(
      deviceIds.length > 0 ? deviceIds : undefined
    );

    res.json({
      ok: true,
      notifiedDevices,
      trackedDevicesCount: registeredServerDevices.size,
      pushedAtMs: now,
    });
  }
);

app.post(
  '/api/app-releases/notify',
  exportRateLimiter,
  requireFirebaseAuth,
  requireAppCheckIfEnforced,
  async (req: Request, res: Response) => {
    const verifiedUser = res.locals.firebaseUser as VerifiedFirebaseTokenUser | undefined;
    if (!verifiedUser || !(await verifyCallerIsVerifiedSuperAdmin(verifiedUser))) {
      res.status(403).json({ error: 'Yalnızca Ana Yönetici güncelleme yayını bildirebilir.' });
      return;
    }

    const notifiedDevices = await broadcastAppReleaseToConnectedClients();
    res.json({
      ok: true,
      notifiedDevices,
    });
  }
);

// ============================================================================
// SUPER ADMIN ONE-CLICK APK BUILDER, VERSIONED UPLOAD & SIGNED URL REFRESH
// ============================================================================
const execFileAsync = promisify(execFile);
let apkBuildInFlight = false;

function hasLocalApkSigningCredentials(): boolean {
  const keyFile = path.resolve(__dirname, 'apk-release', '.signing', 'vardiya112-release.key');
  const certFile = path.resolve(__dirname, 'apk-release', '.signing', 'vardiya112-release.crt');
  if (fs.existsSync(keyFile) && fs.existsSync(certFile)) {
    return true;
  }
  if (process.env.APK_SIGNING_KEY_PEM && process.env.APK_SIGNING_CERT_PEM) {
    return true;
  }
  try {
    const pidFile = '/app/.dev.pid';
    if (!fs.existsSync(pidFile)) return false;
    const pid = fs.readFileSync(pidFile, 'utf8').trim();
    if (!/^\d+$/.test(pid)) return false;
    const envRaw = fs.readFileSync(`/proc/${pid}/environ`, 'utf8');
    const entries = envRaw.split('\0');
    const hasKey = entries.some((e) => e.startsWith('APK_SIGNING_KEY_PEM=') && e.length > 22);
    const hasCert = entries.some((e) => e.startsWith('APK_SIGNING_CERT_PEM=') && e.length > 23);
    return hasKey && hasCert;
  } catch {
    return false;
  }
}

/** Bu sunucunun APK hazırlayabilmesi için eksik olanlar. Yalnızca eksiğin adı döner, gizli değer dönmez. */
function getApkBuildMissing(): ApkBuildRequirement[] {
  if (serverAdminTestOverrides?.runLocalApkBuilder) {
    return [];
  }
  const missing: ApkBuildRequirement[] = [];
  const hasFile = (...parts: string[]) => fs.existsSync(path.resolve(__dirname, ...parts));
  // Android kabuğu depodan gelir. O yoksa kabuk eski APK'dan alınır.
  const hasShell =
    hasFile('android-shell', 'prebuilt', 'classes.dex') || hasFile('apk-release', 'Vardiya112.apk');
  if (
    !hasFile('scripts', 'build-apk.mjs') ||
    !hasFile('node_modules', 'vite', 'bin', 'vite.js') ||
    !hasShell
  ) {
    missing.push('tools');
  }
  if (!hasLocalApkSigningCredentials()) missing.push('signing-key');
  return missing;
}

app.post(
  '/api/app-releases/android/build',
  exportRateLimiter,
  requireFirebaseAuth,
  requireAppCheckIfEnforced,
  async (req: Request, res: Response) => {
    const verifiedUser = res.locals.firebaseUser as VerifiedFirebaseTokenUser | undefined;
    if (!verifiedUser || !(await verifyCallerIsVerifiedSuperAdmin(verifiedUser))) {
      logSecurityEvent(
        'BLOCK',
        'UNAUTHORIZED_APK_BUILD',
        req,
        `uid=${verifiedUser?.uid || 'none'} is not Super Admin`
      );
      res.status(403).json({ error: 'Yalnızca Ana Yönetici yeni APK oluşturabilir.' });
      return;
    }

    if (getApkBuildMissing().length > 0) {
      res.status(503).json({
        error:
          'Bu sunucu ortamında doğrudan APK derleme araçları bulunmuyor. İmzalı .apk dosyasını geliştirme ortamında oluşturup yükleyebilirsiniz.',
      });
      return;
    }

    if (apkBuildInFlight) {
      res.status(409).json({
        error: 'APK oluşturma işlemi şu anda devam ediyor. Lütfen tamamlanmasını bekleyin.',
      });
      return;
    }

    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const publishRequested = Boolean(body.publish);
    const forceUpdate = Boolean(body.forceUpdate);
    const releaseNotes = sanitizePlainText(String(body.releaseNotes || ''), 800);
    const rawIosUrl = sanitizePlainText(String(body.iosStoreUrl || ''), 300);
    const iosStoreUrl = isTrustedIosStoreUrl(rawIosUrl) ? rawIosUrl : '';

    const existingCloudDoc = await fetchActiveAppMetaReleaseDoc();
    const existingCloudCode =
      existingCloudDoc && typeof existingCloudDoc.versionCode === 'number' && existingCloudDoc.versionCode > 0
        ? Math.trunc(existingCloudDoc.versionCode)
        : existingCloudDoc?.version
        ? parseVersionCodeFromVersion(existingCloudDoc.version)
        : 0;
    const localApkBefore = inspectLocalApkIfPresent();
    const existingLocalCode = localApkBefore?.inspected.valid ? localApkBefore.inspected.versionCode : 30905;

    const rawVersionInput = sanitizePlainText(String(body.version || ''), 24);
    let targetVersionName: string;
    let targetVersionCode: number;

    if (rawVersionInput) {
      if (!isValidApkPatchableVersionName(rawVersionInput)) {
        res.status(400).json({
          error:
            'Geçersiz sürüm biçimi. Sürüm numarası 3 haneli biçimde olmalıdır (örnek: v3.9.6 veya v4.0.0).',
        });
        return;
      }
      targetVersionName = normalizeVersionName(rawVersionInput);
      const rawCodeInput = Number.parseInt(String(body.versionCode || ''), 10);
      targetVersionCode =
        Number.isInteger(rawCodeInput) && rawCodeInput > 0
          ? rawCodeInput
          : parseVersionCodeFromVersion(targetVersionName);
    } else if (publishRequested && existingCloudCode >= existingLocalCode && existingCloudCode > 0) {
      const nextVer = suggestNextApkVersion(existingCloudDoc?.version || 'v3.9.5', existingCloudCode);
      targetVersionName = nextVer.versionName;
      targetVersionCode = nextVer.versionCode;
    } else {
      targetVersionName = localApkBefore?.inspected.versionName || '3.9.5';
      targetVersionCode = existingLocalCode;
    }

    const targetVersion = formatVersionLabel(targetVersionName);
    const releaseTitle =
      sanitizePlainText(String(body.releaseTitle || ''), 140) || `${targetVersion} Güncellemesi`;
    const rawMinSupported = Number(body.minSupportedVersionCode || 0) || 0;
    const minSupportedVersionCode = Math.min(
      targetVersionCode,
      Math.max(0, Math.trunc(rawMinSupported))
    );

    if (targetVersionCode < existingLocalCode) {
      res.status(409).json({
        error: `Sürüm kodu mevcut paketten (${existingLocalCode}) düşük olamaz (istenen: ${targetVersionCode}).`,
      });
      return;
    }

    if (publishRequested && existingCloudCode > 0 && targetVersionCode <= existingCloudCode) {
      const suggested = suggestNextApkVersion(existingCloudDoc?.version || targetVersion, existingCloudCode);
      res.status(409).json({
        error: `Cihazlara yeni APK yayınlamak için sürüm kodu yayındaki koddan (${existingCloudCode}) büyük olmalıdır. Önerilen sürüm: ${suggested.version} (${suggested.versionCode}).`,
      });
      return;
    }

    apkBuildInFlight = true;
    try {
      let apkBuf: Buffer;
      let builtBuildId: string;
      let builtAt: string;
      let builtOtaInfo: ServerOtaInfo = {
        available: false,
        packageId: '',
        downloadUrl: '',
        sizeBytes: 0,
        sha256: '',
        sha256Short: '',
        updatedAt: '',
      };

      if (serverAdminTestOverrides?.runLocalApkBuilder) {
        const mocked = await serverAdminTestOverrides.runLocalApkBuilder({
          version: targetVersion,
          versionName: targetVersionName,
          versionCode: targetVersionCode,
          releaseTitle,
        });
        apkBuf = mocked.apkBuf;
        builtBuildId = sanitizePlainText(mocked.buildId, 64) || `apk-${targetVersionCode}`;
        builtAt = sanitizePlainText(mocked.builtAt, 40) || new Date().toISOString();
      } else {
        const viteBin = path.resolve(__dirname, 'node_modules', 'vite', 'bin', 'vite.js');
        const buildApkScript = path.resolve(__dirname, 'scripts', 'build-apk.mjs');
        const apkPath = path.resolve(__dirname, 'apk-release', 'Vardiya112.apk');
        const otaBinPath = path.resolve(__dirname, 'apk-release', 'Vardiya112-ota.bin');
        const otaMetaPath = path.resolve(__dirname, 'apk-release', 'Vardiya112-ota.json');
        const distManifestPath = path.resolve(__dirname, 'dist', 'app-version.json');
        const distOtaDir = path.resolve(__dirname, 'dist-ota');
        const prevDistManifestRaw = fs.existsSync(distManifestPath)
          ? fs.readFileSync(distManifestPath, 'utf-8')
          : null;

        // Defense-in-depth: strip APK signing secrets from Vite frontend build subprocesses
        const viteEnv: NodeJS.ProcessEnv = { ...process.env };
        delete viteEnv.APK_SIGNING_KEY_PEM;
        delete viteEnv.APK_SIGNING_CERT_PEM;
        viteEnv.VARDIYA_BUILD_VERSION = targetVersion;
        viteEnv.VARDIYA_BUILD_VERSION_CODE = String(targetVersionCode);
        viteEnv.VARDIYA_BUILD_RELEASE_TITLE = releaseTitle;

        try {
          // 1. Compile full web/PWA + APK assets into dist/
          await execFileAsync(process.execPath, [viteBin, 'build'], {
            cwd: __dirname,
            env: viteEnv,
            timeout: 180_000,
            maxBuffer: 10 * 1024 * 1024,
          });

          const distMetaAfterWeb = readServerAppVersionManifest();

          // 2. Compile self-contained live OTA update bundle (single ES module + CSS) with identical buildId
          const otaViteEnv: NodeJS.ProcessEnv = {
            ...viteEnv,
            VARDIYA_OTA_SINGLE_BUNDLE: '1',
            VARDIYA_BUILD_ID: distMetaAfterWeb.buildId,
            VARDIYA_BUILT_AT: distMetaAfterWeb.builtAt,
          };
          await execFileAsync(process.execPath, [viteBin, 'build'], {
            cwd: __dirname,
            env: otaViteEnv,
            timeout: 180_000,
            maxBuffer: 10 * 1024 * 1024,
          });

          const otaJsPath = path.resolve(distOtaDir, 'ota-app.js');
          const otaCssPath = path.resolve(distOtaDir, 'ota-app.css');
          if (!fs.existsSync(otaJsPath)) {
            throw new Error('Canlı güncelleme (OTA) JS paketi derlenemedi.');
          }
          const otaJs = fs.readFileSync(otaJsPath, 'utf-8');
          const otaCss = fs.existsSync(otaCssPath) ? fs.readFileSync(otaCssPath, 'utf-8') : '';
          const otaPayloadJson = JSON.stringify({
            schemaVersion: 1,
            version: targetVersion,
            versionName: targetVersionName,
            versionCode: targetVersionCode,
            buildId: distMetaAfterWeb.buildId,
            builtAt: distMetaAfterWeb.builtAt,
            css: otaCss,
            js: otaJs,
          });
          const otaGzipBuf = zlib.gzipSync(Buffer.from(otaPayloadJson, 'utf-8'), { level: 9 });
          const otaSha256 = crypto.createHash('sha256').update(otaGzipBuf).digest('hex');
          const otaSha256Short = otaSha256.slice(0, 12);

          fs.mkdirSync(path.dirname(otaBinPath), { recursive: true });
          fs.writeFileSync(otaBinPath, otaGzipBuf);
          fs.writeFileSync(
            otaMetaPath,
            JSON.stringify(
              {
                version: targetVersion,
                versionName: targetVersionName,
                versionCode: targetVersionCode,
                buildId: distMetaAfterWeb.buildId,
                builtAt: distMetaAfterWeb.builtAt,
                sizeBytes: otaGzipBuf.length,
                sha256: otaSha256,
                sha256Short: otaSha256Short,
              },
              null,
              2
            ),
            'utf-8'
          );

          builtOtaInfo = {
            available: true,
            packageId: '',
            downloadUrl: `/api/app-releases/ota-bundle?v=${encodeURIComponent(otaSha256Short)}`,
            sizeBytes: otaGzipBuf.length,
            sha256: otaSha256,
            sha256Short: otaSha256Short,
            updatedAt: distMetaAfterWeb.builtAt,
          };

          // 3. Sign & verify APK using existing scripts/build-apk.mjs (NEVER passes --allow-new-key or --allow-downgrade)
          await execFileAsync(process.execPath, [buildApkScript], {
            cwd: __dirname,
            env: { ...process.env },
            timeout: 120_000,
            maxBuffer: 10 * 1024 * 1024,
          });
        } catch (buildErr) {
          // Avoid leaving dist/app-version.json ahead of Vardiya112.apk if APK packing fails
          if (prevDistManifestRaw !== null) {
            try {
              fs.writeFileSync(distManifestPath, prevDistManifestRaw, 'utf-8');
            } catch {
              // ignore restore error
            }
          }
          throw buildErr;
        }

        cachedLocalApkMeta = null;
        apkBuf = fs.readFileSync(apkPath);
        const distMeta = readServerAppVersionManifest();
        builtBuildId = distMeta.buildId;
        builtAt = distMeta.builtAt;
      }

      const inspected = inspectApkBuffer(apkBuf, {
        expectedAppId: ANDROID_APPLICATION_ID,
        expectedSigningCertSha256: EXPECTED_APK_SIGNING_CERT_SHA256,
      });
      if (!inspected.valid) {
        logSecurityEvent('BLOCK', 'BUILT_APK_VERIFICATION_FAILED', req, inspected.error || 'invalid apk');
        res.status(500).json({ error: inspected.error || 'Oluşturulan APK güvenlik doğrulamasından geçemedi.' });
        return;
      }

      const releaseId = `rel_${inspected.versionCode}_${Date.now().toString(36)}`;
      const relativeDownloadPath = `/api/apk/download/Vardiya112.apk?v=${encodeURIComponent(
        inspected.sha256Short
      )}`;
      const directDownloadUrl = buildPublicHttpsUrlForRequest(req, relativeDownloadPath);

      // If publish requested and Cloud Storage + Firestore Admin SDK are active, upload & publish in one step
      const storageCtx = publishRequested ? resolveAppReleaseStorageAdapter() : null;
      const adminDb = publishRequested ? resolveAuthoritativeAdminFirestore() : null;

      if (publishRequested && storageCtx && adminDb) {
        const safeReleaseSegment = releaseId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64);
        const objectPath = `appReleases/android/vc${inspected.versionCode}-${safeReleaseSegment}/Vardiya112.apk`;

        await storageCtx.adapter.upload({
          objectPath,
          buffer: apkBuf,
          mimeType: ANDROID_APK_MIME_TYPE,
          filename: 'Vardiya112.apk',
        });

        const resolvedApk = await resolveStorageApkDownloadDetails({
          objectPath,
          releaseId,
          expectedSha256: inspected.sha256,
          expectedSizeBytes: inspected.sizeBytes,
          expectedCertSha256: inspected.signingCertSha256,
          updatedAt: builtAt,
          req,
        });

        if (!resolvedApk.available || !resolvedApk.downloadUrl) {
          res.status(500).json({ error: 'APK oluşturuldu ancak bulut depolama doğrulaması tamamlanamadı.' });
          return;
        }

        const releaseRef = adminDb.collection('appMeta').doc('release');
        const existingSnap = await releaseRef.get();
        const createdAtVal = existingSnap.exists
          ? existingSnap.data()?.createdAt || FieldValue.serverTimestamp()
          : FieldValue.serverTimestamp();

        await releaseRef.set({
          schemaVersion: APP_UPDATE_SCHEMA_VERSION,
          platform: 'all',
          appId: ANDROID_APPLICATION_ID,
          version: targetVersion,
          versionName: targetVersionName,
          versionCode: inspected.versionCode,
          buildId: builtBuildId,
          releaseId,
          releaseTitle,
          releaseNotes,
          minSupportedVersionCode,
          forceUpdate,
          apkDownloadUrl: resolvedApk.downloadUrl,
          apkObjectPath: objectPath,
          apkSizeBytes: inspected.sizeBytes,
          apkSha256: inspected.sha256,
          apkSha256Short: inspected.sha256Short,
          signingCertSha256: inspected.signingCertSha256,
          apkContentType: ANDROID_APK_MIME_TYPE,
          otaPackageId: '',
          otaSizeBytes: builtOtaInfo.sizeBytes,
          otaSha256: builtOtaInfo.sha256,
          iosStoreUrl,
          publishedByUid: verifiedUser.uid,
          createdAt: createdAtVal,
          updatedAt: FieldValue.serverTimestamp(),
        });

        void broadcastAppReleaseToConnectedClients();

        res.json({
          ok: true,
          publishedToCloud: true,
          distributionMode: 'gcs',
          releaseId,
          objectPath,
          appId: ANDROID_APPLICATION_ID,
          version: targetVersion,
          versionName: targetVersionName,
          versionCode: inspected.versionCode,
          buildId: builtBuildId,
          builtAt,
          apk: resolvedApk,
          ota: builtOtaInfo,
          directDownloadUrl,
        });
        return;
      }

      // Server-direct mode (build-only OR preview environment where client Firestore SDK uploads packages & publishes /appMeta/release)
      res.json({
        ok: true,
        publishedToCloud: false,
        distributionMode: 'server-direct',
        releaseId,
        objectPath: '',
        appId: ANDROID_APPLICATION_ID,
        version: targetVersion,
        versionName: targetVersionName,
        versionCode: inspected.versionCode,
        buildId: builtBuildId,
        builtAt,
        apk: {
          available: true,
          objectPath: '',
          downloadUrl: relativeDownloadPath,
          sizeBytes: inspected.sizeBytes,
          sha256: inspected.sha256,
          sha256Short: inspected.sha256Short,
          signingCertSha256: inspected.signingCertSha256,
          contentType: ANDROID_APK_MIME_TYPE,
          updatedAt: builtAt,
        },
        ota: builtOtaInfo,
        directDownloadUrl,
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'APK derleme hatası';
      logSecurityEvent('WARN', 'APK_BUILD_FAILED', req, msg.slice(0, 220));
      res.status(500).json({
        error: 'APK veya canlı güncelleme paketi oluşturulurken sunucu hatası oluştu. Lütfen sürüm bilgilerini kontrol edip tekrar deneyin.',
      });
    } finally {
      apkBuildInFlight = false;
    }
  }
);

// =========================================================================
// Fast Live In-App OTA Update Build Endpoint (Desktop + Mobile + Web)
// Compiles only the self-contained single-bundle OTA package (~10-15s)
// without requiring Android APK signing keys or full Electron re-packaging.
// =========================================================================
let otaBuildInFlight = false;

app.post(
  '/api/app-releases/ota/build',
  exportRateLimiter,
  requireFirebaseAuth,
  requireAppCheckIfEnforced,
  async (req: Request, res: Response) => {
    const verifiedUser = res.locals.firebaseUser as VerifiedFirebaseTokenUser | undefined;
    if (!verifiedUser || !(await verifyCallerIsVerifiedSuperAdmin(verifiedUser))) {
      logSecurityEvent(
        'BLOCK',
        'UNAUTHORIZED_OTA_BUILD',
        req,
        `uid=${verifiedUser?.uid || 'none'} is not Super Admin`
      );
      res.status(403).json({
        error: 'Yalnızca Ana Yönetici uygulama içi canlı güncelleme paketi derleyebilir.',
      });
      return;
    }

    if (otaBuildInFlight || apkBuildInFlight) {
      res.status(409).json({
        error: 'Başka bir uygulama güncelleme derlemesi şu anda devam ediyor. Lütfen tamamlanmasını bekleyin.',
      });
      return;
    }

    const viteBin = path.resolve(__dirname, 'node_modules', 'vite', 'bin', 'vite.js');
    if (!fs.existsSync(viteBin)) {
      res.status(503).json({
        error: 'Bu sunucu ortamında canlı güncelleme derleme araçları bulunmuyor.',
      });
      return;
    }

    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const rawVersionInput = sanitizePlainText(String(body.version || ''), 24);
    const localManifest = readServerAppVersionManifest();

    let targetVersionName: string;
    let targetVersionCode: number;

    if (rawVersionInput) {
      const normalized = normalizeVersionName(rawVersionInput);
      if (!/^[1-9]\d?\.\d{1,2}\.\d{1,2}$/.test(normalized)) {
        res.status(400).json({
          error: 'Geçersiz sürüm biçimi. Örnek biçim: v3.9.8 veya v4.0.0.',
        });
        return;
      }
      targetVersionName = normalized;
      const rawCodeInput = Number.parseInt(String(body.versionCode || ''), 10);
      targetVersionCode =
        Number.isInteger(rawCodeInput) && rawCodeInput >= 30905 && rawCodeInput <= 9999999
          ? rawCodeInput
          : parseVersionCodeFromVersion(targetVersionName);
    } else {
      const baseCode = Math.max(30905, Number(localManifest.versionCode || 0));
      const suggested = suggestNextApkVersion(localManifest.version || 'v3.9.7', baseCode);
      targetVersionName = suggested.versionName;
      targetVersionCode = suggested.versionCode;
    }

    const targetVersion = formatVersionLabel(targetVersionName);
    const releaseTitle =
      sanitizePlainText(String(body.releaseTitle || ''), 140) || `${targetVersion} Canlı Güncellemesi`;

    const now = new Date();
    const builtAt = now.toISOString();
    const pad2 = (n: number) => String(n).padStart(2, '0');
    const stamp = `${now.getUTCFullYear()}${pad2(now.getUTCMonth() + 1)}${pad2(now.getUTCDate())}-${pad2(now.getUTCHours())}${pad2(now.getUTCMinutes())}${pad2(now.getUTCSeconds())}`;
    const builtBuildId = `ota-${stamp}-${crypto.randomBytes(2).toString('hex')}`;
    const releaseId = `rel_${targetVersionCode}_${Date.now().toString(36)}`;

    otaBuildInFlight = true;
    const distOtaDir = path.resolve(__dirname, 'dist-ota');
    const otaBinPath = path.resolve(__dirname, 'apk-release', 'Vardiya112-ota.bin');
    const otaMetaPath = path.resolve(__dirname, 'apk-release', 'Vardiya112-ota.json');

    try {
      const otaViteEnv: NodeJS.ProcessEnv = {
        ...buildSanitizedDesktopSubprocessEnv(),
        VARDIYA_OTA_SINGLE_BUNDLE: '1',
        VARDIYA_BUILD_VERSION: targetVersion,
        VARDIYA_BUILD_VERSION_CODE: String(targetVersionCode),
        VARDIYA_BUILD_RELEASE_TITLE: releaseTitle,
        VARDIYA_BUILD_ID: builtBuildId,
        VARDIYA_BUILT_AT: builtAt,
      };

      await execFileAsync(process.execPath, [viteBin, 'build'], {
        cwd: __dirname,
        env: otaViteEnv,
        timeout: 180_000,
        maxBuffer: 12 * 1024 * 1024,
      });

      const otaJsPath = path.resolve(distOtaDir, 'ota-app.js');
      const otaCssPath = path.resolve(distOtaDir, 'ota-app.css');
      if (!fs.existsSync(otaJsPath)) {
        throw new Error('Canlı güncelleme (OTA) uygulama paketi derlenemedi.');
      }

      const otaJs = fs.readFileSync(otaJsPath, 'utf-8');
      const otaCss = fs.existsSync(otaCssPath) ? fs.readFileSync(otaCssPath, 'utf-8') : '';
      const otaPayloadJson = JSON.stringify({
        schemaVersion: 1,
        version: targetVersion,
        versionName: targetVersionName,
        versionCode: targetVersionCode,
        buildId: builtBuildId,
        builtAt,
        css: otaCss,
        js: otaJs,
      });

      const otaGzipBuf = zlib.gzipSync(Buffer.from(otaPayloadJson, 'utf-8'), { level: 9 });
      const otaSha256 = crypto.createHash('sha256').update(otaGzipBuf).digest('hex');
      const otaSha256Short = otaSha256.slice(0, 12);

      fs.mkdirSync(path.dirname(otaBinPath), { recursive: true });
      fs.writeFileSync(otaBinPath, otaGzipBuf);
      fs.writeFileSync(
        otaMetaPath,
        JSON.stringify(
          {
            version: targetVersion,
            versionName: targetVersionName,
            versionCode: targetVersionCode,
            buildId: builtBuildId,
            builtAt,
            sizeBytes: otaGzipBuf.length,
            sha256: otaSha256,
            sha256Short: otaSha256Short,
          },
          null,
          2
        ),
        'utf-8'
      );

      // Clean temporary dist-ota directory after packaging Vardiya112-ota.bin
      try {
        fs.rmSync(distOtaDir, { recursive: true, force: true });
      } catch {
        // non-fatal cleanup
      }

      console.info(
        `[OtaBuild] Built version=${targetVersion} vc=${targetVersionCode} size=${otaGzipBuf.length} sha=${otaSha256Short} by uid=${verifiedUser.uid}`
      );

      res.setHeader('Cache-Control', 'no-store');
      res.json({
        ok: true,
        releaseId,
        version: targetVersion,
        versionName: targetVersionName,
        versionCode: targetVersionCode,
        buildId: builtBuildId,
        builtAt,
        ota: {
          available: true,
          downloadUrl: `/api/app-releases/ota-bundle?v=${encodeURIComponent(otaSha256Short)}`,
          sizeBytes: otaGzipBuf.length,
          sha256: otaSha256,
          sha256Short: otaSha256Short,
        },
      });
    } catch (err: unknown) {
      try {
        fs.rmSync(distOtaDir, { recursive: true, force: true });
      } catch {
        // ignore cleanup error
      }
      const rawMsg = err instanceof Error ? err.message : 'Canlı güncelleme paketi derlenemedi.';
      console.error('[OtaBuild] Failed:', rawMsg.slice(0, 400));
      res.status(500).json({
        error: 'Canlı güncelleme paketi derlenirken bir hata oluştu. Lütfen tekrar deneyin.',
      });
    } finally {
      otaBuildInFlight = false;
    }
  }
);

// =========================================================================
// Desktop App Build & Download Endpoints (Windows & Linux — Super Admin Only)
// =========================================================================
type DesktopBuildTarget =
  | 'win-lite'
  | 'linux-lite'
  | 'win'
  | 'linux-appimage'
  | 'linux-deb'
  | 'linux';

interface DesktopReleaseArtifact {
  filename: string;
  platform: 'windows' | 'linux';
  format: 'zip' | 'exe' | 'AppImage' | 'deb';
  label: string;
  sizeBytes: number;
  updatedAt: string;
}

interface DesktopBuildState {
  inFlight: boolean;
  activeTarget: DesktopBuildTarget | null;
  stage: string;
  progressPercent: number;
  startedAt: string | null;
  finishedAt: string | null;
  lastError: string | null;
  lastBuiltFiles: string[];
}

const DESKTOP_RELEASE_DIR = path.resolve(os.tmpdir(), 'vardiya112-desktop-builds');
const DESKTOP_ALLOWED_FILENAME_RE = /^[A-Za-z0-9._-]+\.(zip|exe|AppImage|deb)$/;
const DESKTOP_ALLOWED_TARGETS = new Set<DesktopBuildTarget>([
  'win-lite',
  'linux-lite',
  'win',
  'linux-appimage',
  'linux-deb',
  'linux',
]);
const DESKTOP_DOWNLOAD_TOKEN_TTL_MS = 15 * 60 * 1000;
const DESKTOP_DOWNLOAD_TOKEN_MAX_ENTRIES = 200;
const DESKTOP_DEFAULT_CHUNK_BYTES = 8 * 1024 * 1024; // 8 MiB (safely under Cloud Run's 32 MiB HTTP/1.1 limit)
const DESKTOP_MAX_CHUNK_BYTES = 16 * 1024 * 1024; // 16 MiB hard ceiling per response

const desktopDownloadTokens = new Map<
  string,
  { filename: string; expiresAt: number; uid: string }
>();

const desktopBuildState: DesktopBuildState = {
  inFlight: false,
  activeTarget: null,
  stage: '',
  progressPercent: 0,
  startedAt: null,
  finishedAt: null,
  lastError: null,
  lastBuiltFiles: [],
};

function pruneExpiredDesktopDownloadTokens(): void {
  const now = Date.now();
  for (const [token, entry] of desktopDownloadTokens.entries()) {
    if (entry.expiresAt <= now) {
      desktopDownloadTokens.delete(token);
    }
  }
  while (desktopDownloadTokens.size > DESKTOP_DOWNLOAD_TOKEN_MAX_ENTRIES) {
    const oldestKey = desktopDownloadTokens.keys().next().value;
    if (!oldestKey) break;
    desktopDownloadTokens.delete(oldestKey);
  }
}

function canRunLocalDesktopBuild(): boolean {
  const viteBin = path.resolve(__dirname, 'node_modules', 'vite', 'bin', 'vite.js');
  const electronBuilderBin = path.resolve(
    __dirname,
    'node_modules',
    'electron-builder',
    'cli.js'
  );
  const electronMain = path.resolve(__dirname, 'electron', 'main.cjs');
  const builderConfig = path.resolve(__dirname, 'electron-builder.yml');
  return (
    fs.existsSync(viteBin) &&
    fs.existsSync(electronBuilderBin) &&
    fs.existsSync(electronMain) &&
    fs.existsSync(builderConfig)
  );
}

function resolveConfinedDesktopArtifactPath(filename: string): string | null {
  if (!DESKTOP_ALLOWED_FILENAME_RE.test(filename)) return null;
  const resolved = path.resolve(DESKTOP_RELEASE_DIR, filename);
  if (!resolved.startsWith(DESKTOP_RELEASE_DIR + path.sep)) return null;
  if (!fs.existsSync(resolved)) return null;
  try {
    const stat = fs.statSync(resolved);
    if (!stat.isFile()) return null;
    return resolved;
  } catch {
    return null;
  }
}

function describeDesktopArtifact(filename: string, sizeBytes: number, updatedAt: string): DesktopReleaseArtifact | null {
  if (!DESKTOP_ALLOWED_FILENAME_RE.test(filename)) return null;
  const lower = filename.toLowerCase();
  if (lower.endsWith('.zip')) {
    const isLite = lower.includes('hafif');
    const isLinuxZip = lower.includes('linux');
    return {
      filename,
      platform: isLinuxZip ? 'linux' : 'windows',
      format: 'zip',
      label: isLite
        ? isLinuxZip
          ? 'Linux Hafif Masaüstü (Önerilen · Chrome/Edge)'
          : 'Windows Hafif Masaüstü (Önerilen · Edge/Chrome)'
        : 'Windows Tam Paket (Bağımsız Electron · ZIP)',
      sizeBytes,
      updatedAt,
    };
  }
  if (lower.endsWith('.exe')) {
    const isPortable = lower.includes('portable');
    return {
      filename,
      platform: 'windows',
      format: 'exe',
      label: isPortable ? 'Windows (64-bit Taşınabilir · EXE)' : 'Windows (64-bit Kurulum · EXE)',
      sizeBytes,
      updatedAt,
    };
  }
  if (filename.endsWith('.AppImage')) {
    return {
      filename,
      platform: 'linux',
      format: 'AppImage',
      label: 'Linux (64-bit Taşınabilir · AppImage)',
      sizeBytes,
      updatedAt,
    };
  }
  if (lower.endsWith('.deb')) {
    return {
      filename,
      platform: 'linux',
      format: 'deb',
      label: 'Linux / Pardus / Ubuntu (64-bit · DEB)',
      sizeBytes,
      updatedAt,
    };
  }
  return null;
}

function listDesktopReleaseArtifacts(): DesktopReleaseArtifact[] {
  if (!fs.existsSync(DESKTOP_RELEASE_DIR)) return [];
  try {
    const entries = fs.readdirSync(DESKTOP_RELEASE_DIR, { withFileTypes: true });
    const artifacts: DesktopReleaseArtifact[] = [];
    for (const entry of entries) {
      if (!entry.isFile()) continue;
      if (!DESKTOP_ALLOWED_FILENAME_RE.test(entry.name)) continue;
      const fullPath = path.resolve(DESKTOP_RELEASE_DIR, entry.name);
      if (!fullPath.startsWith(DESKTOP_RELEASE_DIR + path.sep)) continue;
      const stat = fs.statSync(fullPath);
      const item = describeDesktopArtifact(entry.name, stat.size, stat.mtime.toISOString());
      if (item) artifacts.push(item);
    }
    return artifacts.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  } catch {
    return [];
  }
}

function buildSanitizedDesktopSubprocessEnv(): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = { ...process.env };
  const sensitiveKeys = [
    'GEMINI_API_KEY',
    'RESEND_API_KEY',
    'SMTP_PASS',
    'SMTP_USER',
    'APK_SIGNING_KEY_PEM',
    'APK_SIGNING_CERT_PEM',
    'FIREBASE_SERVICE_ACCOUNT_JSON',
    'GITHUB_TOKEN',
    'GH_TOKEN',
  ];
  for (const key of sensitiveKeys) {
    delete env[key];
  }
  return env;
}

function cleanupDesktopBuildTempDirs(): void {
  const tempNames = ['win-unpacked', 'linux-unpacked', 'builder-debug.yml'];
  for (const name of tempNames) {
    const target = path.resolve(DESKTOP_RELEASE_DIR, name);
    if (!target.startsWith(DESKTOP_RELEASE_DIR + path.sep)) continue;
    try {
      fs.rmSync(target, { recursive: true, force: true });
    } catch {
      // Ignore cleanup errors on temp directories
    }
  }
}

const STRICT_SAFE_HTTPS_ORIGIN_RE = /^https:\/\/[a-z0-9.-]+$/i;
const DEFAULT_DESKTOP_LITE_ORIGIN =
  'https://ais-dev-5pef5obhvgovpp2guu4e54-398735320015.europe-west1.run.app';

function resolveTrustedDesktopLaunchOrigin(req?: Request): string {
  const candidates: string[] = [];
  if (req) {
    const reqOrigin = typeof req.headers.origin === 'string' ? req.headers.origin.trim() : '';
    if (reqOrigin) candidates.push(reqOrigin);
    const forwardedHost = String(req.headers['x-forwarded-host'] || req.headers.host || '')
      .split(',')[0]
      .trim();
    if (forwardedHost && !forwardedHost.startsWith('localhost') && !forwardedHost.startsWith('127.0.0.1')) {
      candidates.push(`https://${forwardedHost}`);
    }
  }
  const envUrl = String(process.env.APP_URL || '').trim();
  if (envUrl) candidates.push(envUrl);
  candidates.push(DEFAULT_DESKTOP_LITE_ORIGIN);

  for (const raw of candidates) {
    try {
      const parsed = new URL(raw);
      if (
        parsed.protocol === 'https:' &&
        STRICT_SAFE_HTTPS_ORIGIN_RE.test(parsed.origin) &&
        (STATIC_TRUSTED_ORIGINS.has(parsed.origin) || parsed.hostname.endsWith('.run.app'))
      ) {
        return parsed.origin;
      }
    } catch {
      // Ignore malformed candidate
    }
  }
  return DEFAULT_DESKTOP_LITE_ORIGIN;
}

const ZIP_CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function computeZipCrc32(buf: Buffer): number {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc = ZIP_CRC32_TABLE[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function createSimpleZipBuffer(
  entries: Array<{ name: string; data: Buffer; mode?: number }>
): Buffer {
  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBuf = Buffer.from(entry.name, 'utf8');
    const uncompressed = entry.data;
    const compressed = zlib.deflateRawSync(uncompressed, { level: 9 });
    const useDeflate = compressed.length < uncompressed.length;
    const payload = useDeflate ? compressed : uncompressed;
    const method = useDeflate ? 8 : 0;
    const crc = computeZipCrc32(uncompressed);
    const unixMode = (entry.mode ?? 0o100644) << 16;

    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4);
    localHeader.writeUInt16LE(0x0800, 6); // UTF-8 filename flag
    localHeader.writeUInt16LE(method, 8);
    localHeader.writeUInt16LE(0, 10);
    localHeader.writeUInt16LE(0, 12);
    localHeader.writeUInt32LE(crc, 14);
    localHeader.writeUInt32LE(payload.length, 18);
    localHeader.writeUInt32LE(uncompressed.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28);

    localParts.push(localHeader, nameBuf, payload);

    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE(0x0314, 4); // Unix + ZIP 2.0
    centralHeader.writeUInt16LE(20, 6);
    centralHeader.writeUInt16LE(0x0800, 8);
    centralHeader.writeUInt16LE(method, 10);
    centralHeader.writeUInt16LE(0, 12);
    centralHeader.writeUInt16LE(0, 14);
    centralHeader.writeUInt32LE(crc, 16);
    centralHeader.writeUInt32LE(payload.length, 20);
    centralHeader.writeUInt32LE(uncompressed.length, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt16LE(0, 30);
    centralHeader.writeUInt16LE(0, 32);
    centralHeader.writeUInt16LE(0, 34);
    centralHeader.writeUInt16LE(0, 36);
    centralHeader.writeUInt32LE(unixMode >>> 0, 38);
    centralHeader.writeUInt32LE(offset, 42);

    centralParts.push(centralHeader, nameBuf);
    offset += localHeader.length + nameBuf.length + payload.length;
  }

  const centralDirBuf = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralDirBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, centralDirBuf, eocd]);
}

function readPackageVersionForDesktop(): string {
  try {
    const pkg = JSON.parse(fs.readFileSync(path.resolve(__dirname, 'package.json'), 'utf8')) as {
      version?: string;
    };
    const clean = String(pkg.version || '3.9.7').replace(/[^0-9A-Za-z._-]/g, '');
    return clean || '3.9.7';
  } catch {
    return '3.9.7';
  }
}

function buildLightweightDesktopPackage(
  target: 'win-lite' | 'linux-lite',
  launchOrigin: string
): string {
  fs.mkdirSync(DESKTOP_RELEASE_DIR, { recursive: true });
  const safeOrigin = STRICT_SAFE_HTTPS_ORIGIN_RE.test(launchOrigin)
    ? launchOrigin
    : DEFAULT_DESKTOP_LITE_ORIGIN;
  const appLaunchUrl = `${safeOrigin}/?desktop_admin=1`;
  const version = readPackageVersionForDesktop();

  const icoPath = path.resolve(__dirname, 'public', 'favicon.ico');
  const pngPath = path.resolve(__dirname, 'public', 'pwa-512x512.png');

  if (target === 'win-lite') {
    const filename = `Vardiya112-${version}-win-hafif.zip`;
    const outPath = path.resolve(DESKTOP_RELEASE_DIR, filename);
    if (!outPath.startsWith(DESKTOP_RELEASE_DIR + path.sep)) {
      throw new Error('Geçersiz çıktı dosya yolu.');
    }

    const launchCmd = [
      '@echo off',
      'setlocal',
      `set "APP_URL=${appLaunchUrl}"`,
      'set "PROFILE_DIR=%LOCALAPPDATA%\\Vardiya112Desktop"',
      'set "BROWSER="',
      'if exist "%ProgramFiles(x86)%\\Microsoft\\Edge\\Application\\msedge.exe" set "BROWSER=%ProgramFiles(x86)%\\Microsoft\\Edge\\Application\\msedge.exe"',
      'if not defined BROWSER if exist "%ProgramFiles%\\Microsoft\\Edge\\Application\\msedge.exe" set "BROWSER=%ProgramFiles%\\Microsoft\\Edge\\Application\\msedge.exe"',
      'if not defined BROWSER if exist "%ProgramFiles%\\Google\\Chrome\\Application\\chrome.exe" set "BROWSER=%ProgramFiles%\\Google\\Chrome\\Application\\chrome.exe"',
      'if not defined BROWSER if exist "%ProgramFiles(x86)%\\Google\\Chrome\\Application\\chrome.exe" set "BROWSER=%ProgramFiles(x86)%\\Google\\Chrome\\Application\\chrome.exe"',
      'if not defined BROWSER if exist "%LOCALAPPDATA%\\Google\\Chrome\\Application\\chrome.exe" set "BROWSER=%LOCALAPPDATA%\\Google\\Chrome\\Application\\chrome.exe"',
      'if defined BROWSER (',
      '  start "" "%BROWSER%" --app="%APP_URL%" --user-data-dir="%PROFILE_DIR%" --class="Vardiya112"',
      ') else (',
      '  start "" "%APP_URL%"',
      ')',
      'exit /b 0',
      '',
    ].join('\r\n');

    const shortcutCmd = [
      '@echo off',
      'setlocal',
      'set "SCRIPT_DIR=%~dp0"',
      'set "ICON_DEST=%LOCALAPPDATA%\\Vardiya112Desktop\\vardiya112.ico"',
      'if not exist "%LOCALAPPDATA%\\Vardiya112Desktop" mkdir "%LOCALAPPDATA%\\Vardiya112Desktop"',
      'if exist "%SCRIPT_DIR%vardiya112.ico" copy /Y "%SCRIPT_DIR%vardiya112.ico" "%ICON_DEST%" >nul',
      'set "BROWSER="',
      'if exist "%ProgramFiles(x86)%\\Microsoft\\Edge\\Application\\msedge.exe" set "BROWSER=%ProgramFiles(x86)%\\Microsoft\\Edge\\Application\\msedge.exe"',
      'if not defined BROWSER if exist "%ProgramFiles%\\Microsoft\\Edge\\Application\\msedge.exe" set "BROWSER=%ProgramFiles%\\Microsoft\\Edge\\Application\\msedge.exe"',
      'if not defined BROWSER if exist "%ProgramFiles%\\Google\\Chrome\\Application\\chrome.exe" set "BROWSER=%ProgramFiles%\\Google\\Chrome\\Application\\chrome.exe"',
      'if not defined BROWSER if exist "%ProgramFiles(x86)%\\Google\\Chrome\\Application\\chrome.exe" set "BROWSER=%ProgramFiles(x86)%\\Google\\Chrome\\Application\\chrome.exe"',
      'if not defined BROWSER (',
      '  echo Microsoft Edge veya Google Chrome bulunamadi.',
      '  pause',
      '  exit /b 1',
      ')',
      `powershell -NoProfile -ExecutionPolicy Bypass -Command "$ws = New-Object -ComObject WScript.Shell; $desk = [Environment]::GetFolderPath('Desktop'); $s = $ws.CreateShortcut((Join-Path $desk 'Vardiya 112 Yonetici.lnk')); $s.TargetPath = $env:BROWSER; $s.Arguments = '--app=${appLaunchUrl} --user-data-dir=\"' + $env:LOCALAPPDATA + '\\Vardiya112Desktop\" --class=Vardiya112'; $s.IconLocation = $env:ICON_DEST; $s.Description = 'Vardiya 112 Yonetici Masaustu Uygulamasi'; $s.Save()"`,
      'echo Masaustune "Vardiya 112 Yonetici" kisayolu olusturuldu.',
      'pause',
      '',
    ].join('\r\n');

    const readmeTxt = [
      'VARDIYA 112 — HAFIF WINDOWS YONETICI MASAUSTU UYGULAMASI',
      '=========================================================',
      '',
      '1. Bu ZIP dosyasini bir klasore cikarin.',
      '2. Dogrudan acmak icin "Vardiya 112 Masaustu.cmd" dosyasina cift tiklayin.',
      '3. Masaustune simgeli kisayol eklemek icin "Masaustune Kisayol Olustur.cmd" dosyasini bir kez calistirin.',
      '',
      'Ozellikler:',
      '- Sadece Yonetici Girisi ve Yonetici Paneli (Personel girisi ve APK indirme butonu gizlidir).',
      '- Windows uzerindeki Microsoft Edge / Chrome motorunu kullandigi icin boyutu 100 KB altindadir.',
      '- Google ile giris dogrudan resmi tarayici motorunda sorunsuz calisir.',
      '- Yeni guncellemeleri tekrar indirme gerektirmeden otomatik alir.',
      '',
    ].join('\r\n');

    const entries: Array<{ name: string; data: Buffer; mode?: number }> = [
      { name: 'Vardiya 112 Masaustu.cmd', data: Buffer.from(launchCmd, 'utf8') },
      { name: 'Masaustune Kisayol Olustur.cmd', data: Buffer.from(shortcutCmd, 'utf8') },
      { name: 'BENI_OKU.txt', data: Buffer.from(readmeTxt, 'utf8') },
    ];
    if (fs.existsSync(icoPath)) {
      entries.push({ name: 'vardiya112.ico', data: fs.readFileSync(icoPath) });
    }
    fs.writeFileSync(outPath, createSimpleZipBuffer(entries));
    return filename;
  }

  // linux-lite
  const filename = `Vardiya112-${version}-linux-hafif.zip`;
  const outPath = path.resolve(DESKTOP_RELEASE_DIR, filename);
  if (!outPath.startsWith(DESKTOP_RELEASE_DIR + path.sep)) {
    throw new Error('Geçersiz çıktı dosya yolu.');
  }

  const launchSh = [
    '#!/usr/bin/env bash',
    'set -euo pipefail',
    `APP_URL="${appLaunchUrl}"`,
    'PROFILE_DIR="${XDG_DATA_HOME:-$HOME/.local/share}/vardiya112-desktop"',
    'for bin in google-chrome chromium chromium-browser microsoft-edge brave-browser; do',
    '  if command -v "$bin" >/dev/null 2>&1; then',
    '    exec "$bin" --app="$APP_URL" --user-data-dir="$PROFILE_DIR" --class="Vardiya112" "$@"',
    '  fi',
    'done',
    'exec xdg-open "$APP_URL"',
    '',
  ].join('\n');

  const installSh = [
    '#!/usr/bin/env bash',
    'set -euo pipefail',
    'SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"',
    'APP_DIR="${XDG_DATA_HOME:-$HOME/.local/share}/vardiya112-desktop"',
    'DESKTOP_DIR="${XDG_DATA_HOME:-$HOME/.local/share}/applications"',
    'mkdir -p "$APP_DIR" "$DESKTOP_DIR"',
    'cp "$SCRIPT_DIR/vardiya112-masaustu.sh" "$APP_DIR/vardiya112-masaustu.sh"',
    'chmod +x "$APP_DIR/vardiya112-masaustu.sh"',
    'if [ -f "$SCRIPT_DIR/vardiya112.png" ]; then cp "$SCRIPT_DIR/vardiya112.png" "$APP_DIR/vardiya112.png"; fi',
    'cat > "$DESKTOP_DIR/vardiya112.desktop" <<EOF',
    '[Desktop Entry]',
    'Type=Application',
    'Name=Vardiya 112 Yonetici',
    'Comment=112 Acil Cagri Merkezi Yonetici Masaustu Uygulamasi',
    'Exec=$APP_DIR/vardiya112-masaustu.sh',
    'Icon=$APP_DIR/vardiya112.png',
    'Terminal=false',
    'Categories=Office;Utility;',
    'StartupWMClass=Vardiya112',
    'EOF',
    'echo "Vardiya 112 Yonetici uygulama menunuze eklendi."',
    '',
  ].join('\n');

  const linuxReadme = [
    'VARDIYA 112 — HAFIF LINUX / PARDUS YONETICI MASAUSTU UYGULAMASI',
    '================================================================',
    '',
    '1. ZIP dosyasini bir klasore cikarin.',
    '2. Uygulama menusu kisayolu eklemek icin: bash vardiya112-kur.sh',
    '3. Dogrudan calistirmak icin: bash vardiya112-masaustu.sh',
    '',
  ].join('\n');

  const entries: Array<{ name: string; data: Buffer; mode?: number }> = [
    { name: 'vardiya112-masaustu.sh', data: Buffer.from(launchSh, 'utf8'), mode: 0o100755 },
    { name: 'vardiya112-kur.sh', data: Buffer.from(installSh, 'utf8'), mode: 0o100755 },
    { name: 'BENI_OKU.txt', data: Buffer.from(linuxReadme, 'utf8') },
  ];
  if (fs.existsSync(pngPath)) {
    entries.push({ name: 'vardiya112.png', data: fs.readFileSync(pngPath) });
  }
  fs.writeFileSync(outPath, createSimpleZipBuffer(entries));
  return filename;
}

function getDesktopBuilderArgs(target: Exclude<DesktopBuildTarget, 'win-lite' | 'linux-lite'>): {
  args: string[];
  stageLabel: string;
} {
  const isWinHost = process.platform === 'win32';
  const commonArgs = [
    '--x64',
    '--config',
    'electron-builder.yml',
    `-c.directories.output=${DESKTOP_RELEASE_DIR}`,
    '-c.compression=normal',
    '--publish',
    'never',
  ];
  switch (target) {
    case 'win':
      return isWinHost
        ? {
            args: ['--win', 'nsis', 'portable', ...commonArgs],
            stageLabel: 'Windows kurulum (.exe) paketi oluşturuluyor...',
          }
        : {
            args: ['--win', 'zip', ...commonArgs],
            stageLabel: 'Windows (64-bit) bağımsız Electron paketi (.zip) oluşturuluyor...',
          };
    case 'linux-appimage':
      return {
        args: ['--linux', 'AppImage', ...commonArgs],
        stageLabel: 'Linux AppImage masaüstü paketi oluşturuluyor...',
      };
    case 'linux-deb':
      return {
        args: ['--linux', 'deb', ...commonArgs],
        stageLabel: 'Linux / Pardus (.deb) kurulum paketi oluşturuluyor...',
      };
    case 'linux':
      return {
        args: ['--linux', 'AppImage', 'deb', ...commonArgs],
        stageLabel: 'Linux AppImage ve DEB paketleri oluşturuluyor...',
      };
  }
}

async function runDesktopBuildInBackground(
  target: DesktopBuildTarget,
  launchOrigin: string
): Promise<void> {
  fs.mkdirSync(DESKTOP_RELEASE_DIR, { recursive: true });

  if (target === 'win-lite' || target === 'linux-lite') {
    try {
      desktopBuildState.stage =
        target === 'win-lite'
          ? 'Hafif Windows yönetici masaüstü paketi (~100 KB) hazırlanıyor...'
          : 'Hafif Linux yönetici masaüstü paketi (~100 KB) hazırlanıyor...';
      desktopBuildState.progressPercent = 65;

      const builtFilename = buildLightweightDesktopPackage(target, launchOrigin);
      desktopBuildState.lastBuiltFiles = [builtFilename];
      desktopBuildState.stage = 'Hafif masaüstü paketi indirime hazır.';
      desktopBuildState.progressPercent = 100;
      desktopBuildState.finishedAt = new Date().toISOString();
      desktopBuildState.lastError = null;
    } catch (err: unknown) {
      const rawMsg = err instanceof Error ? err.message : 'Bilinmeyen paketleme hatası';
      console.error('[DesktopBuildLite] Failed:', rawMsg.slice(0, 400));
      desktopBuildState.lastError = 'Hafif masaüstü paketi oluşturulamadı. Lütfen tekrar deneyin.';
      desktopBuildState.stage = '';
      desktopBuildState.progressPercent = 0;
      desktopBuildState.finishedAt = new Date().toISOString();
    } finally {
      desktopBuildState.inFlight = false;
      desktopBuildState.activeTarget = null;
    }
    return;
  }

  const viteBin = path.resolve(__dirname, 'node_modules', 'vite', 'bin', 'vite.js');
  const electronBuilderBin = path.resolve(
    __dirname,
    'node_modules',
    'electron-builder',
    'cli.js'
  );
  const sanitizedEnv = buildSanitizedDesktopSubprocessEnv();
  const beforeFiles = new Set(listDesktopReleaseArtifacts().map((a) => `${a.filename}:${a.updatedAt}`));

  try {
    desktopBuildState.stage = 'Web arayüzü masaüstü paketi için derleniyor...';
    desktopBuildState.progressPercent = 20;

    const safeBridgeOrigin = STRICT_SAFE_HTTPS_ORIGIN_RE.test(launchOrigin)
      ? launchOrigin
      : DEFAULT_DESKTOP_LITE_ORIGIN;
    const electronConfigPath = path.resolve(__dirname, 'electron', 'desktop-config.json');
    fs.writeFileSync(
      electronConfigPath,
      JSON.stringify({ authBridgeOrigin: safeBridgeOrigin }, null, 2) + '\n',
      'utf8'
    );

    await execFileAsync(process.execPath, [viteBin, 'build'], {
      cwd: __dirname,
      env: sanitizedEnv,
      timeout: 180_000,
      maxBuffer: 12 * 1024 * 1024,
    });

    const { args, stageLabel } = getDesktopBuilderArgs(target);
    desktopBuildState.stage = stageLabel;
    desktopBuildState.progressPercent = 55;

    await execFileAsync(process.execPath, [electronBuilderBin, ...args], {
      cwd: __dirname,
      env: sanitizedEnv,
      timeout: 300_000,
      maxBuffer: 16 * 1024 * 1024,
    });

    desktopBuildState.stage = 'Geçici dosyalar temizleniyor...';
    desktopBuildState.progressPercent = 92;
    cleanupDesktopBuildTempDirs();

    const afterArtifacts = listDesktopReleaseArtifacts();
    const builtNow = afterArtifacts
      .filter((a) => !beforeFiles.has(`${a.filename}:${a.updatedAt}`))
      .map((a) => a.filename);

    desktopBuildState.lastBuiltFiles = builtNow;
    desktopBuildState.stage = 'Masaüstü çıktısı indirime hazır.';
    desktopBuildState.progressPercent = 100;
    desktopBuildState.finishedAt = new Date().toISOString();
    desktopBuildState.lastError = null;
  } catch (err: unknown) {
    cleanupDesktopBuildTempDirs();
    const rawMsg = err instanceof Error ? err.message : 'Bilinmeyen derleme hatası';
    console.error('[DesktopBuild] Failed:', rawMsg.slice(0, 400));
    desktopBuildState.lastError =
      'Masaüstü uygulama çıktısı oluşturulurken bir hata oluştu. Lütfen tekrar deneyin.';
    desktopBuildState.stage = '';
    desktopBuildState.progressPercent = 0;
    desktopBuildState.finishedAt = new Date().toISOString();
  } finally {
    desktopBuildState.inFlight = false;
    desktopBuildState.activeTarget = null;
  }
}

app.get(
  '/api/app-releases/desktop/status',
  requireFirebaseAuth,
  async (req: Request, res: Response) => {
    const verifiedUser = res.locals.firebaseUser as VerifiedFirebaseTokenUser | undefined;
    if (!verifiedUser || !(await verifyCallerIsVerifiedSuperAdmin(verifiedUser))) {
      logSecurityEvent(
        'BLOCK',
        'UNAUTHORIZED_DESKTOP_STATUS',
        req,
        `uid=${verifiedUser?.uid || 'none'} is not Super Admin`
      );
      res.status(403).json({ error: 'Yalnızca Ana Yönetici masaüstü çıktı durumunu görüntüleyebilir.' });
      return;
    }

    res.setHeader('Cache-Control', 'no-store');
    res.json({
      canBuild: canRunLocalDesktopBuild(),
      hostPlatform: process.platform,
      windowsFormat: process.platform === 'win32' ? 'exe' : 'zip',
      inFlight: desktopBuildState.inFlight,
      activeTarget: desktopBuildState.activeTarget,
      stage: desktopBuildState.stage,
      progressPercent: desktopBuildState.progressPercent,
      startedAt: desktopBuildState.startedAt,
      finishedAt: desktopBuildState.finishedAt,
      lastError: desktopBuildState.lastError,
      lastBuiltFiles: desktopBuildState.lastBuiltFiles,
      artifacts: desktopBuildState.inFlight ? [] : listDesktopReleaseArtifacts(),
    });
  }
);

app.post(
  '/api/app-releases/desktop/build',
  exportRateLimiter,
  requireFirebaseAuth,
  requireAppCheckIfEnforced,
  async (req: Request, res: Response) => {
    const verifiedUser = res.locals.firebaseUser as VerifiedFirebaseTokenUser | undefined;
    if (!verifiedUser || !(await verifyCallerIsVerifiedSuperAdmin(verifiedUser))) {
      logSecurityEvent(
        'BLOCK',
        'UNAUTHORIZED_DESKTOP_BUILD',
        req,
        `uid=${verifiedUser?.uid || 'none'} is not Super Admin`
      );
      res.status(403).json({ error: 'Yalnızca Ana Yönetici masaüstü uygulama çıktısı alabilir.' });
      return;
    }

    if (desktopBuildState.inFlight) {
      res.status(409).json({
        error: 'Bir masaüstü çıktısı şu anda oluşturuluyor. Lütfen tamamlanmasını bekleyin.',
        activeTarget: desktopBuildState.activeTarget,
        stage: desktopBuildState.stage,
      });
      return;
    }

    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const rawTarget = typeof body.target === 'string' ? body.target.trim() : '';
    if (!DESKTOP_ALLOWED_TARGETS.has(rawTarget as DesktopBuildTarget)) {
      res.status(400).json({
        error:
          'Geçersiz hedef platform. İzin verilenler: win-lite, linux-lite, win, linux-appimage, linux-deb, linux.',
      });
      return;
    }

    const target = rawTarget as DesktopBuildTarget;
    if (target !== 'win-lite' && target !== 'linux-lite' && !canRunLocalDesktopBuild()) {
      res.status(503).json({
        error:
          'Bu sunucu ortamında Electron paketleme araçları bulunmuyor. Hafif Masaüstü paketini kullanabilirsiniz.',
      });
      return;
    }

    const launchOrigin = resolveTrustedDesktopLaunchOrigin(req);
    desktopBuildState.inFlight = true;
    desktopBuildState.activeTarget = target;
    desktopBuildState.stage = 'Masaüstü çıktısı başlatılıyor...';
    desktopBuildState.progressPercent = 10;
    desktopBuildState.startedAt = new Date().toISOString();
    desktopBuildState.finishedAt = null;
    desktopBuildState.lastError = null;
    desktopBuildState.lastBuiltFiles = [];

    console.info(
      `[DesktopBuild] Started target=${target} by uid=${verifiedUser.uid}`
    );

    void runDesktopBuildInBackground(target, launchOrigin);

    res.status(202).json({
      ok: true,
      started: true,
      target,
      stage: desktopBuildState.stage,
      progressPercent: desktopBuildState.progressPercent,
    });
  }
);

app.post(
  '/api/app-releases/desktop/download-token',
  exportRateLimiter,
  requireFirebaseAuth,
  async (req: Request, res: Response) => {
    const verifiedUser = res.locals.firebaseUser as VerifiedFirebaseTokenUser | undefined;
    if (!verifiedUser || !(await verifyCallerIsVerifiedSuperAdmin(verifiedUser))) {
      logSecurityEvent(
        'BLOCK',
        'UNAUTHORIZED_DESKTOP_DOWNLOAD_TOKEN',
        req,
        `uid=${verifiedUser?.uid || 'none'} is not Super Admin`
      );
      res.status(403).json({ error: 'Yalnızca Ana Yönetici masaüstü paketlerini indirebilir.' });
      return;
    }

    if (desktopBuildState.inFlight) {
      res.status(409).json({
        error: 'Masaüstü çıktısı şu anda oluşturuluyor. Paketleme tamamlandıktan sonra indirebilirsiniz.',
      });
      return;
    }

    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const filename = typeof body.filename === 'string' ? body.filename.trim() : '';
    const resolved = resolveConfinedDesktopArtifactPath(filename);
    if (!resolved) {
      res.status(404).json({ error: 'İstenen masaüstü paketi bulunamadı.' });
      return;
    }

    const stat = fs.statSync(resolved);
    pruneExpiredDesktopDownloadTokens();
    const token = crypto.randomBytes(24).toString('hex');
    desktopDownloadTokens.set(token, {
      filename,
      expiresAt: Date.now() + DESKTOP_DOWNLOAD_TOKEN_TTL_MS,
      uid: verifiedUser.uid,
    });

    res.setHeader('Cache-Control', 'no-store');
    res.json({
      ok: true,
      filename,
      sizeBytes: stat.size,
      chunkSizeBytes: DESKTOP_DEFAULT_CHUNK_BYTES,
      expiresInSec: Math.round(DESKTOP_DOWNLOAD_TOKEN_TTL_MS / 1000),
      downloadUrl: `/api/app-releases/desktop/download/${encodeURIComponent(filename)}?dt=${encodeURIComponent(token)}`,
    });
  }
);

app.get(
  '/api/app-releases/desktop/download/:filename',
  desktopChunkRateLimiter,
  async (req: Request, res: Response) => {
    const rawFilename = typeof req.params.filename === 'string' ? req.params.filename.trim() : '';
    const resolved = resolveConfinedDesktopArtifactPath(rawFilename);
    if (!resolved) {
      res.status(404).json({ error: 'Masaüstü paketi bulunamadı.' });
      return;
    }

    pruneExpiredDesktopDownloadTokens();
    const queryToken = typeof req.query.dt === 'string' ? req.query.dt.trim() : '';
    let authorized = false;

    if (queryToken && /^[a-f0-9]{48}$/.test(queryToken)) {
      const entry = desktopDownloadTokens.get(queryToken);
      if (entry && entry.filename === rawFilename && entry.expiresAt > Date.now()) {
        authorized = true;
      }
    }

    if (!authorized) {
      const authHeader = String(req.headers.authorization || '');
      const bearerMatch = authHeader.match(/^Bearer\s+(.+)$/i);
      if (bearerMatch) {
        try {
          const verifiedUser = await verifyFirebaseIdToken(bearerMatch[1].trim());
          if (verifiedUser && (await verifyCallerIsVerifiedSuperAdmin(verifiedUser))) {
            authorized = true;
          }
        } catch {
          authorized = false;
        }
      }
    }

    if (!authorized) {
      logSecurityEvent(
        'BLOCK',
        'UNAUTHORIZED_DESKTOP_DOWNLOAD',
        req,
        `file=${rawFilename}`
      );
      res.status(403).json({ error: 'Masaüstü paketini indirme yetkiniz yok veya indirme bağlantısının süresi dolmuş.' });
      return;
    }

    const stat = fs.statSync(resolved);
    const totalBytes = stat.size;
    const safeDownloadName = rawFilename.replace(/[^A-Za-z0-9._-]/g, '_');

    // Parse chunk boundaries from query (?start=0&end=8388607) or HTTP Range header
    let start: number | null = null;
    let end: number | null = null;
    let isHttpRangeRequest = false;

    if (typeof req.query.start === 'string' && typeof req.query.end === 'string') {
      const parsedStart = Number.parseInt(req.query.start, 10);
      const parsedEnd = Number.parseInt(req.query.end, 10);
      if (
        Number.isInteger(parsedStart) &&
        Number.isInteger(parsedEnd) &&
        parsedStart >= 0 &&
        parsedEnd >= parsedStart &&
        parsedEnd < totalBytes
      ) {
        start = parsedStart;
        end = parsedEnd;
      } else {
        res.status(416).json({ error: 'Geçersiz dosya parça aralığı.' });
        return;
      }
    } else if (typeof req.headers.range === 'string') {
      const rangeMatch = req.headers.range.match(/^bytes=(\d+)-(\d*)$/);
      if (rangeMatch) {
        const parsedStart = Number.parseInt(rangeMatch[1], 10);
        const parsedEnd = rangeMatch[2]
          ? Math.min(totalBytes - 1, Number.parseInt(rangeMatch[2], 10))
          : Math.min(totalBytes - 1, parsedStart + DESKTOP_DEFAULT_CHUNK_BYTES - 1);
        if (parsedStart >= 0 && parsedEnd >= parsedStart && parsedEnd < totalBytes) {
          start = parsedStart;
          end = parsedEnd;
          isHttpRangeRequest = true;
        } else {
          res.status(416).json({ error: 'Geçersiz Range başlığı.' });
          return;
        }
      }
    }

    // Serve bounded byte-range chunk (prevents Cloud Run 32 MiB HTTP/1.1 response limit crashes)
    if (start !== null && end !== null) {
      const chunkLen = end - start + 1;
      if (chunkLen > DESKTOP_MAX_CHUNK_BYTES) {
        res.status(400).json({
          error: `Tek seferde en fazla ${Math.round(DESKTOP_MAX_CHUNK_BYTES / (1024 * 1024))} MB parça indirilebilir.`,
        });
        return;
      }

      res.status(isHttpRangeRequest ? 206 : 200);
      res.setHeader('Content-Type', 'application/octet-stream');
      res.setHeader('Content-Length', String(chunkLen));
      if (isHttpRangeRequest) {
        res.setHeader('Content-Range', `bytes ${start}-${end}/${totalBytes}`);
      }
      res.setHeader('Accept-Ranges', 'bytes');
      res.setHeader('X-Desktop-Chunk', '1');
      res.setHeader('X-Desktop-Range', `${start}-${end}/${totalBytes}`);
      res.setHeader('X-Desktop-Total-Bytes', String(totalBytes));
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader(
        'Access-Control-Expose-Headers',
        'Content-Range, Content-Length, X-Desktop-Chunk, X-Desktop-Range, X-Desktop-Total-Bytes'
      );

      const stream = fs.createReadStream(resolved, { start, end });
      const destroyStream = () => {
        if (!stream.destroyed) {
          stream.destroy();
        }
      };
      req.on('aborted', destroyStream);
      res.on('close', destroyStream);
      stream.on('error', () => {
        destroyStream();
        if (!res.headersSent) {
          res.status(500).json({ error: 'Dosya parçası okunurken hata oluştu.' });
        } else if (!res.writableEnded) {
          res.end();
        }
      });
      stream.pipe(res);
      return;
    }

    // Guard against Cloud Run's 32 MiB HTTP/1.1 single-response limit on full downloads
    if (totalBytes > DESKTOP_MAX_CHUNK_BYTES) {
      res.status(416).json({
        error: 'Büyük masaüstü paketleri parçalı (chunked) indirme ile aktarılmalıdır.',
        sizeBytes: totalBytes,
        chunkSizeBytes: DESKTOP_DEFAULT_CHUNK_BYTES,
      });
      return;
    }

    const lower = safeDownloadName.toLowerCase();
    const contentType = lower.endsWith('.zip')
      ? 'application/zip'
      : lower.endsWith('.deb')
      ? 'application/vnd.debian.binary-package'
      : 'application/octet-stream';

    res.setHeader('Content-Type', contentType);
    res.setHeader('Content-Length', String(totalBytes));
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Content-Disposition', `attachment; filename="${safeDownloadName}"`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'no-store');

    const stream = fs.createReadStream(resolved);
    const destroyStream = () => {
      if (!stream.destroyed) {
        stream.destroy();
      }
    };
    req.on('aborted', destroyStream);
    res.on('close', destroyStream);
    stream.on('error', () => {
      destroyStream();
      if (!res.headersSent) {
        res.status(500).json({ error: 'Dosya aktarımı sırasında hata oluştu.' });
      } else if (!res.writableEnded) {
        res.end();
      }
    });
    stream.pipe(res);
  }
);

const apkUploadJsonParser = express.json({ limit: '48mb' });
const apkUploadRawParser = express.raw({
  limit: '48mb',
  type: ['application/vnd.android.package-archive', 'application/octet-stream'],
});

app.post(
  '/api/app-releases/android/upload',
  exportRateLimiter,
  requireFirebaseAuth,
  requireAppCheckIfEnforced,
  (req: Request, res: Response, next: NextFunction) => {
    const contentType = String(req.headers['content-type'] || '').toLowerCase();
    if (contentType.includes('application/json')) {
      apkUploadJsonParser(req, res, next);
    } else {
      apkUploadRawParser(req, res, next);
    }
  },
  async (req: Request, res: Response) => {
    const verifiedUser = res.locals.firebaseUser as VerifiedFirebaseTokenUser | undefined;
    if (!verifiedUser || !(await verifyCallerIsVerifiedSuperAdmin(verifiedUser))) {
      logSecurityEvent(
        'BLOCK',
        'UNAUTHORIZED_APK_UPLOAD',
        req,
        `uid=${verifiedUser?.uid || 'none'} is not Super Admin`
      );
      res.status(403).json({ error: 'Yalnızca Ana Yönetici APK sürümü yükleyebilir.' });
      return;
    }

    const storageCtx = resolveAppReleaseStorageAdapter();
    if (!storageCtx) {
      res.status(503).json({
        error: isAiStudioPreviewRuntime()
          ? 'Bulut dosya depolama (Cloud Storage Admin SDK) bu önizleme ortamında yetkili değil; APK GCS yüklemesi yalnızca Cloud Run (staging/production) veya emulator ortamında çalışır.'
          : 'Bulut dosya depolama (Cloud Storage / Firebase Storage) bu ortamda yapılandırılmamış.',
      });
      return;
    }

    const adminDb = resolveAuthoritativeAdminFirestore();
    if (!adminDb) {
      res.status(503).json({
        error: 'Firestore Admin SDK bağlantısı kullanılamıyor.',
      });
      return;
    }

    let apkBuf: Buffer | null = null;
    let bodyMeta: Record<string, unknown> = {};

    if (Buffer.isBuffer(req.body)) {
      apkBuf = req.body;
      const decodeMetaHeader = (raw: unknown): string => {
        const str = typeof raw === 'string' ? raw : '';
        if (!str) return '';
        if (req.headers['x-release-meta-encoding'] === 'uri' || /%[0-9A-Fa-f]{2}/.test(str)) {
          try {
            return decodeURIComponent(str);
          } catch {
            return str;
          }
        }
        return str;
      };
      bodyMeta = {
        releaseTitle: decodeMetaHeader(req.headers['x-release-title']),
        releaseNotes: decodeMetaHeader(req.headers['x-release-notes']),
        forceUpdate: req.headers['x-force-update'] === 'true',
        minSupportedVersionCode: Number(req.headers['x-min-supported-version-code'] || 0) || 0,
        buildId: req.headers['x-build-id'],
        iosStoreUrl: req.headers['x-ios-store-url'],
      };
    } else if (req.body && typeof req.body === 'object') {
      bodyMeta = req.body as Record<string, unknown>;
      if (typeof bodyMeta.apkBase64 === 'string' && bodyMeta.apkBase64.trim()) {
        const cleanB64 = bodyMeta.apkBase64.trim().replace(/^data:[^;]+;base64,/, '');
        apkBuf = Buffer.from(cleanB64, 'base64');
      } else if (bodyMeta.useServerLocalApk === true) {
        const candidates = [
          path.resolve(__dirname, 'apk-release', 'Vardiya112.apk'),
          path.resolve(__dirname, 'public', 'Vardiya112.apk'),
        ];
        const localPath = candidates.find((p) => fs.existsSync(p));
        if (!localPath) {
          res.status(404).json({ error: 'Yerel Vardiya112.apk paketi bulunamadı.' });
          return;
        }
        apkBuf = fs.readFileSync(localPath);
      }
    }

    if (!apkBuf || apkBuf.length < 1024) {
      res.status(400).json({ error: 'Geçerli bir Android APK ikili içeriği gönderilmelidir.' });
      return;
    }

    const inspected = inspectApkBuffer(apkBuf, { expectedAppId: ANDROID_APPLICATION_ID });
    if (!inspected.valid) {
      logSecurityEvent('BLOCK', 'INVALID_APK_UPLOAD_REJECTED', req, inspected.error || 'APK parse failed');
      res.status(400).json({ error: inspected.error || 'APK doğrulaması başarısız.' });
      return;
    }

    const existingDoc = await fetchActiveAppMetaReleaseDoc();
    const existingVersionCode =
      existingDoc && typeof existingDoc.versionCode === 'number' && existingDoc.versionCode > 0
        ? Math.trunc(existingDoc.versionCode)
        : existingDoc?.version
        ? parseVersionCodeFromVersion(existingDoc.version)
        : 0;

    if (existingVersionCode > 0 && inspected.versionCode <= existingVersionCode) {
      res.status(409).json({
        error: `Yeni APK versionCode (${inspected.versionCode}) aktif yayındaki versionCode (${existingVersionCode}) değerinden kesinlikle büyük olmalıdır.`,
      });
      return;
    }

    const existingCert = normalizeSigningCertSha256(
      existingDoc?.signingCertSha256 || EXPECTED_APK_SIGNING_CERT_SHA256
    );
    if (existingCert && inspected.signingCertSha256 !== existingCert) {
      logSecurityEvent(
        'BLOCK',
        'APK_CERT_MISMATCH_UPLOAD',
        req,
        `expected=${existingCert} got=${inspected.signingCertSha256}`
      );
      res.status(409).json({
        error:
          'Yüklenen APK dosyasının imza sertifikası mevcut uygulamanın imza sertifikası ile uyuşmuyor.',
      });
      return;
    }

    const releaseId =
      sanitizePlainText(String(bodyMeta.releaseId || ''), 64) ||
      `rel_${inspected.versionCode}_${Date.now().toString(36)}`;
    const safeVersionName =
      sanitizePlainText(String(bodyMeta.versionName || ''), 24) ||
      inspected.versionName ||
      normalizeVersionName(inspected.embeddedVersion || '3.9.5');
    const version = formatVersionLabel(safeVersionName);
    const buildId =
      sanitizePlainText(String(bodyMeta.buildId || ''), 64) ||
      inspected.embeddedBuildId ||
      `apk-${inspected.versionCode}-${releaseId.slice(-6)}`;
    const releaseTitle =
      sanitizePlainText(String(bodyMeta.releaseTitle || ''), 140) || `${version} Güncellemesi Hazır`;
    const releaseNotes = sanitizePlainText(String(bodyMeta.releaseNotes || ''), 800);
    const forceUpdate = Boolean(bodyMeta.forceUpdate);
    const rawMinSupported = Number(bodyMeta.minSupportedVersionCode || 0) || 0;
    const minSupportedVersionCode = Math.min(
      inspected.versionCode,
      Math.max(0, Math.trunc(rawMinSupported))
    );
    const rawIosUrl = sanitizePlainText(String(bodyMeta.iosStoreUrl || ''), 300);
    const iosStoreUrl = isTrustedIosStoreUrl(rawIosUrl) ? rawIosUrl : '';

    // Store APK at immutable versioned object path (NEVER overwrite previous releases!)
    const safeReleaseSegment = releaseId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64);
    const objectPath = `appReleases/android/vc${inspected.versionCode}-${safeReleaseSegment}/Vardiya112.apk`;

    try {
      await storageCtx.adapter.upload({
        objectPath,
        buffer: apkBuf,
        mimeType: ANDROID_APK_MIME_TYPE,
        filename: 'Vardiya112.apk',
      });

      const resolvedApk = await resolveStorageApkDownloadDetails({
        objectPath,
        releaseId,
        expectedSha256: inspected.sha256,
        expectedSizeBytes: inspected.sizeBytes,
        expectedCertSha256: inspected.signingCertSha256,
        updatedAt: new Date().toISOString(),
        req,
      });

      if (!resolvedApk.available || !resolvedApk.downloadUrl) {
        res.status(500).json({ error: 'APK yüklendi ancak depolama doğrulaması tamamlanamadı.' });
        return;
      }

      const releaseRef = adminDb.collection('appMeta').doc('release');
      const existingSnap = await releaseRef.get();
      const createdAtVal = existingSnap.exists
        ? existingSnap.data()?.createdAt || FieldValue.serverTimestamp()
        : FieldValue.serverTimestamp();

      const releaseDocData: Record<string, unknown> = {
        schemaVersion: APP_UPDATE_SCHEMA_VERSION,
        platform: 'all',
        appId: ANDROID_APPLICATION_ID,
        version,
        versionName: safeVersionName,
        versionCode: inspected.versionCode,
        buildId,
        releaseId,
        releaseTitle,
        releaseNotes,
        minSupportedVersionCode,
        forceUpdate,
        apkDownloadUrl: resolvedApk.downloadUrl,
        apkObjectPath: objectPath,
        apkSizeBytes: inspected.sizeBytes,
        apkSha256: inspected.sha256,
        apkSha256Short: inspected.sha256Short,
        signingCertSha256: inspected.signingCertSha256,
        apkContentType: ANDROID_APK_MIME_TYPE,
        iosStoreUrl,
        publishedByUid: verifiedUser.uid,
        createdAt: createdAtVal,
        updatedAt: FieldValue.serverTimestamp(),
      };

      await releaseRef.set(releaseDocData);
      void broadcastAppReleaseToConnectedClients();

      res.json({
        ok: true,
        releaseId,
        objectPath,
        appId: ANDROID_APPLICATION_ID,
        version,
        versionName: safeVersionName,
        versionCode: inspected.versionCode,
        buildId,
        apk: resolvedApk,
      });
    } catch (err: unknown) {
      logSecurityEvent(
        'WARN',
        'APK_RELEASE_UPLOAD_FAILED',
        req,
        err instanceof Error ? err.message : 'Storage/Firestore upload failed'
      );
      res.status(500).json({ error: 'APK sürüm yayını sırasında sunucu hatası oluştu.' });
    }
  }
);

app.post(
  '/api/app-releases/publish',
  exportRateLimiter,
  requireFirebaseAuth,
  requireAppCheckIfEnforced,
  async (req: Request, res: Response) => {
    const verifiedUser = res.locals.firebaseUser as VerifiedFirebaseTokenUser | undefined;
    if (!verifiedUser || !(await verifyCallerIsVerifiedSuperAdmin(verifiedUser))) {
      res.status(403).json({ error: 'Yalnızca Ana Yönetici sürüm yayınlayabilir.' });
      return;
    }

    const adminDb = resolveAuthoritativeAdminFirestore();
    if (!adminDb) {
      res.status(503).json({ error: 'Firestore Admin SDK bağlantısı kullanılamıyor.' });
      return;
    }

    const body = (req.body || {}) as Record<string, unknown>;
    const version = formatVersionLabel(sanitizePlainText(String(body.version || ''), 24) || '3.9.5');
    const versionName = sanitizePlainText(String(body.versionName || ''), 24) || normalizeVersionName(version);
    const versionCode =
      typeof body.versionCode === 'number' && body.versionCode > 0
        ? Math.trunc(body.versionCode)
        : parseVersionCodeFromVersion(versionName);
    const buildId = sanitizePlainText(String(body.buildId || ''), 64);
    const releaseTitle =
      sanitizePlainText(String(body.releaseTitle || ''), 140) || `${version} Güncellemesi`;
    const releaseNotes = sanitizePlainText(String(body.releaseNotes || ''), 800);
    const forceUpdate = Boolean(body.forceUpdate);
    const minSupportedVersionCode = Math.min(
      versionCode,
      Math.max(0, Math.trunc(Number(body.minSupportedVersionCode || 0) || 0))
    );
    const platformRaw = String(body.platform || 'all').trim().toLowerCase();
    const platform: AppUpdatePlatform =
      platformRaw === 'android' || platformRaw === 'ios' || platformRaw === 'web'
        ? platformRaw
        : 'all';

    if (!buildId || buildId.length < 3 || versionCode <= 0) {
      res.status(400).json({ error: 'Geçerli buildId ve versionCode zorunludur.' });
      return;
    }

    const existingDoc = await fetchActiveAppMetaReleaseDoc();
    const existingVersionCode =
      existingDoc && typeof existingDoc.versionCode === 'number' && existingDoc.versionCode > 0
        ? Math.trunc(existingDoc.versionCode)
        : existingDoc?.version
        ? parseVersionCodeFromVersion(existingDoc.version)
        : 0;

    const apkDownloadUrl = sanitizePlainText(String(body.apkDownloadUrl || ''), 1800);
    const apkObjectPath = sanitizePlainText(String(body.apkObjectPath || ''), 300);
    const apkSha256 = normalizeSha256Hex(String(body.apkSha256 || ''));
    const apkSizeBytes = Math.max(0, Math.trunc(Number(body.apkSizeBytes || 0) || 0));
    const signingCertSha256 = normalizeSigningCertSha256(
      String(body.signingCertSha256 || EXPECTED_APK_SIGNING_CERT_SHA256)
    );
    const rawIosUrl = sanitizePlainText(String(body.iosStoreUrl || ''), 300);
    const iosStoreUrl = isTrustedIosStoreUrl(rawIosUrl) ? rawIosUrl : '';

    if (apkDownloadUrl) {
      const extraHosts = getExtraAllowedApkHostsFromEnvAndRequest(req);
      if (!isTrustedApkDownloadUrl(apkDownloadUrl, { allowRelativeApiPath: true, extraAllowedHosts: extraHosts })) {
        res.status(400).json({
          error: 'APK indirme adresi yalnızca HTTPS ve izinli sunucular üzerinden olabilir.',
        });
        return;
      }
      if (!apkSha256 || apkSizeBytes <= 0) {
        res.status(400).json({
          error: 'APK içeren yayınlarda tam 64 karakter SHA-256 ve dosya boyutu (sizeBytes) zorunludur.',
        });
        return;
      }
      if (existingVersionCode > 0 && versionCode <= existingVersionCode) {
        res.status(409).json({
          error: `Yeni APK sürüm kodu (${versionCode}) önceki yayından (${existingVersionCode}) büyük olmalıdır.`,
        });
        return;
      }
    } else if (existingVersionCode > 0 && versionCode < existingVersionCode) {
      res.status(409).json({
        error: `Sürüm düşürmeye izin verilmez (${versionCode} < ${existingVersionCode}).`,
      });
      return;
    }

    if (apkObjectPath) {
      const storageCtx = resolveAppReleaseStorageAdapter();
      const exists =
        storageCtx && typeof storageCtx.adapter.exists === 'function'
          ? await storageCtx.adapter.exists(apkObjectPath).catch(() => false)
          : Boolean(storageCtx && (await storageCtx.adapter.download(apkObjectPath).catch(() => null)));
      if (!exists) {
        res.status(404).json({ error: 'Belirtilen APK depolama nesnesi Cloud Storage içinde bulunamadı.' });
        return;
      }
    }

    const releaseId =
      sanitizePlainText(String(body.releaseId || ''), 64) ||
      `rel_${versionCode}_${Date.now().toString(36)}`;
    const releaseRef = adminDb.collection('appMeta').doc('release');
    const existingSnap = await releaseRef.get();

    await releaseRef.set({
      schemaVersion: APP_UPDATE_SCHEMA_VERSION,
      platform,
      appId: ANDROID_APPLICATION_ID,
      version,
      versionName,
      versionCode,
      buildId,
      releaseId,
      releaseTitle,
      releaseNotes,
      minSupportedVersionCode,
      forceUpdate,
      apkDownloadUrl,
      apkObjectPath,
      apkSizeBytes,
      apkSha256,
      apkSha256Short: apkSha256 ? apkSha256.slice(0, 12) : '',
      signingCertSha256: apkDownloadUrl ? signingCertSha256 : '',
      apkContentType: apkDownloadUrl ? ANDROID_APK_MIME_TYPE : '',
      iosStoreUrl,
      publishedByUid: verifiedUser.uid,
      createdAt: existingSnap.exists
        ? existingSnap.data()?.createdAt || FieldValue.serverTimestamp()
        : FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    });

    void broadcastAppReleaseToConnectedClients();

    res.json({
      ok: true,
      releaseId,
      version,
      versionName,
      versionCode,
      buildId,
    });
  }
);

app.get('/api/app-releases/refresh-url', exportRateLimiter, async (req: Request, res: Response) => {
  res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
  const manifest = await resolveEffectiveServerVersionManifest(req, 'android');
  if (!manifest.apk?.available || !manifest.apk.downloadUrl) {
    res.status(404).json({ error: 'Aktif sürüm için doğrulanmış APK paketi bulunamadı.' });
    return;
  }
  res.json({
    ok: true,
    releaseId: manifest.releaseId,
    versionCode: manifest.versionCode,
    versionName: manifest.versionName,
    downloadUrl: manifest.apk.downloadUrl,
    sizeBytes: manifest.apk.sizeBytes,
    sha256: manifest.apk.sha256,
    signingCertSha256: manifest.apk.signingCertSha256,
    contentType: manifest.apk.contentType,
    urlExpiresAt: manifest.apk.urlExpiresAt,
  });
});

// ============================================================================
// ANDROID APK DOWNLOAD ENDPOINT (GCS Signed URL / Verified Streaming + Local Dev)
// ============================================================================
async function handleApkDownload(req: Request, res: Response): Promise<void> {
  const isHead = req.method === 'HEAD';
  const requestedReleaseId = sanitizePlainText(String(req.params.releaseId || ''), 64);

  const cloudDoc = await fetchActiveAppMetaReleaseDoc();
  const storageCtx = resolveAppReleaseStorageAdapter();

  let targetObjectPath = '';
  let expectedSha256 = '';

  if (cloudDoc?.apkObjectPath) {
    if (!requestedReleaseId || requestedReleaseId === cloudDoc.releaseId) {
      targetObjectPath = cloudDoc.apkObjectPath;
      expectedSha256 = normalizeSha256Hex(cloudDoc.apkSha256);
    }
  } else if (requestedReleaseId && cloudDoc?.releaseId === requestedReleaseId && cloudDoc?.apkObjectPath) {
    targetObjectPath = cloudDoc.apkObjectPath;
    expectedSha256 = normalizeSha256Hex(cloudDoc.apkSha256);
  }

  // 1. Versioned Cloud Storage object path (multi-instance Cloud Run authoritative source)
  if (targetObjectPath && storageCtx) {
    const wantsStream = String(req.query.stream || '') === '1';
    if (
      !wantsStream &&
      !isHead &&
      storageCtx.mode === 'gcs-signed-url' &&
      typeof storageCtx.adapter.getSignedReadUrl === 'function'
    ) {
      const signedUrl = await storageCtx.adapter
        .getSignedReadUrl({
          objectPath: targetObjectPath,
          expiresAtMs: Date.now() + APK_SIGNED_URL_TTL_MS,
          filename: 'Vardiya112.apk',
          mimeType: ANDROID_APK_MIME_TYPE,
          inline: false,
        })
        .catch(() => null);
      if (signedUrl && isTrustedApkDownloadUrl(signedUrl, { allowRelativeApiPath: false })) {
        res.redirect(302, signedUrl);
        return;
      }
    }

    const buf = await storageCtx.adapter.download(targetObjectPath).catch(() => null);
    if (!buf || buf.length === 0) {
      res.status(404).json({ error: 'APK paketi depolama alanında bulunamadı.' });
      return;
    }

    const actualSha256 = normalizeSha256Hex(crypto.createHash('sha256').update(buf).digest('hex'));
    if (expectedSha256 && actualSha256 !== expectedSha256) {
      logSecurityEvent(
        'BLOCK',
        'APK_STORAGE_CHECKSUM_MISMATCH',
        req,
        `object=${targetObjectPath} expected=${expectedSha256} actual=${actualSha256}`
      );
      res.status(500).json({ error: 'APK bütünlük doğrulaması başarısız.' });
      return;
    }

    res.writeHead(200, {
      'Content-Type': ANDROID_APK_MIME_TYPE,
      'X-Content-Type-Options': 'nosniff',
      'Content-Disposition': 'attachment; filename="Vardiya112.apk"',
      'Content-Length': String(buf.length),
      ETag: `"${actualSha256}"`,
      'Cache-Control': 'no-cache, no-store, must-revalidate',
    });
    if (isHead) {
      res.end();
      return;
    }
    res.end(buf);
    return;
  }

  // 2. Local verified APK fallback (development server / local build machine)
  const localApk = inspectLocalApkIfPresent();
  if (!localApk || !localApk.inspected.valid) {
    res.status(404).json({ error: 'APK paketi bulunamadı.' });
    return;
  }

  const stat = fs.statSync(localApk.apkPath);
  res.writeHead(200, {
    'Content-Type': ANDROID_APK_MIME_TYPE,
    'X-Content-Type-Options': 'nosniff',
    'Content-Disposition': 'attachment; filename="Vardiya112.apk"',
    'Content-Length': String(stat.size),
    ETag: `"${localApk.inspected.sha256}"`,
    'Cache-Control': 'no-cache, no-store, must-revalidate',
  });
  if (isHead) {
    res.end();
    return;
  }
  fs.createReadStream(localApk.apkPath).pipe(res);
}

app.head('/api/apk/download', exportRateLimiter, handleApkDownload);
app.get('/api/apk/download', exportRateLimiter, handleApkDownload);
app.head('/api/apk/download/:filename', exportRateLimiter, handleApkDownload);
app.get('/api/apk/download/:filename', exportRateLimiter, handleApkDownload);
app.head('/api/apk/download/release/:releaseId/:filename', exportRateLimiter, handleApkDownload);
app.get('/api/apk/download/release/:releaseId/:filename', exportRateLimiter, handleApkDownload);
app.head('/Vardiya112.apk', exportRateLimiter, handleApkDownload);
app.get('/Vardiya112.apk', exportRateLimiter, handleApkDownload);

function handleOtaBundleDownload(req: Request, res: Response): void {
  const isHead = req.method === 'HEAD';
  const localOta = inspectLocalOtaIfPresent();
  if (!localOta) {
    res.status(404).json({ error: 'Canlı güncelleme paketi (OTA) bulunamadı.' });
    return;
  }

  const stat = fs.statSync(localOta.otaPath);
  res.writeHead(200, {
    'Content-Type': 'application/gzip',
    'X-Content-Type-Options': 'nosniff',
    'Content-Disposition': 'attachment; filename="Vardiya112-ota.bin"',
    'Content-Length': String(stat.size),
    ETag: `"${localOta.sha256}"`,
    'Cache-Control': 'no-cache, no-store, must-revalidate',
  });
  if (isHead) {
    res.end();
    return;
  }
  fs.createReadStream(localOta.otaPath).pipe(res);
}

app.head('/api/app-releases/ota-bundle', exportRateLimiter, handleOtaBundleDownload);
app.get('/api/app-releases/ota-bundle', exportRateLimiter, handleOtaBundleDownload);

// ============================================================================
// ADMIN PERMISSION VERIFICATION ENDPOINT (Server-Side Central Engine Check)
// ============================================================================
app.post('/api/admin/delegate', exportRateLimiter, requireFirebaseAuth, async (req:Request,res:Response)=>{
  res.set('Cache-Control','no-store');
  const caller=res.locals.firebaseUser as VerifiedFirebaseTokenUser;
  if (!isVerifiedSuperAdminUser(caller)) {
    res.status(403).json({error:'Bu işlem yalnızca doğrulanmış süper yöneticiye açıktır.'}); return;
  }
  const adminApp=resolveAuthoritativeAdminApp();
  const database=resolveAuthoritativeAdminFirestore();
  if(!adminApp || !database) {
    res.status(503).json({error:'Güvenilir Firebase Admin sunucusu gerekli. Önizleme salt okunur kaldı.'}); return;
  }
  try {
    const auth=getAdminAuth(adminApp);
    const verified=await auth.verifyIdToken(caller.rawToken,true);
    if(!verified.email_verified || !verified.email || verified.uid!==caller.uid ||
        !isVerifiedSuperAdminUser({uid:verified.uid,email:verified.email,emailVerified:true})) {
      res.status(403).json({error:'Yönetici kimliği doğrulanamadı.'}); return;
    }
    const result=await delegate(database,auth,{uid:verified.uid,email:verified.email,authTime:verified.auth_time},req.body ?? {});
    res.json(result);
  } catch(e) {
    if(e instanceof DelegationError) res.status(403).json({error:e.message});
    else res.status(409).json({error:'Hesap veya işlem doğrulanamadı. Bağlantıyı, görev kapsamını ve talebi kontrol edin.'});
  }
});

app.post('/api/admin/verify-permission', exportRateLimiter, async (req: Request, res: Response) => {
  const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<
    string,
    unknown
  >;
  const requiredPermission =
    typeof body.permission === 'string' && body.permission.trim()
      ? body.permission.trim()
      : 'admin.panel.access';
  const unitId = typeof body.unitId === 'string' ? body.unitId.trim() : null;
  const activeAssignmentId =
    typeof body.activeAssignmentId === 'string' ? body.activeAssignmentId.trim() : null;
  const targetScope: AdminTargetScope | null =
    body.targetScope && typeof body.targetScope === 'object'
      ? {
          city:
            typeof (body.targetScope as Record<string, unknown>).city === 'string'
              ? String((body.targetScope as Record<string, unknown>).city)
              : null,
          unitId:
            typeof (body.targetScope as Record<string, unknown>).unitId === 'string'
              ? String((body.targetScope as Record<string, unknown>).unitId)
              : unitId,
          unitCode:
            typeof (body.targetScope as Record<string, unknown>).unitCode === 'string'
              ? String((body.targetScope as Record<string, unknown>).unitCode)
              : null,
          institutionType:
            typeof (body.targetScope as Record<string, unknown>).institutionType === 'string'
              ? String((body.targetScope as Record<string, unknown>).institutionType)
              : null,
          groupIdx:
            typeof (body.targetScope as Record<string, unknown>).groupIdx === 'number'
              ? Number((body.targetScope as Record<string, unknown>).groupIdx)
              : null,
          unitNumGroups:
            typeof (body.targetScope as Record<string, unknown>).unitNumGroups === 'number'
              ? Number((body.targetScope as Record<string, unknown>).unitNumGroups)
              : null,
          activeAssignmentId,
        }
      : unitId || activeAssignmentId
      ? { unitId, activeAssignmentId }
      : null;

  const result = await verifyServerAdminPermission({
    authHeader: req.headers.authorization,
    requiredPermission,
    targetScope,
    unitId,
    activeAssignmentId,
  });

  if (!result.allowed) {
    logSecurityEvent(
      'BLOCK',
      result.status === 401 ? 'ADMIN_VERIFY_UNAUTHENTICATED' : 'ADMIN_VERIFY_FORBIDDEN',
      req,
      `Permission=${requiredPermission} rejected with HTTP ${result.status}`
    );
    res.status(result.status).json({
      allowed: false,
      error: result.error,
    });
    return;
  }

  res.status(200).json({
    allowed: true,
    effectiveTier: result.effectiveTier,
    grantedPermissions: result.grantedPermissions,
  });
});

// ============================================================================
// STAGE 6.4A.1 / 6.4A.2 / 6.4A.4: PERSONNEL INVITATION & OWNERSHIP PROOF ENDPOINTS
// (Authoritative Firebase Admin SDK Firestore Layer — Fail-Closed HTTP 503, Zero In-Memory Fallbacks, 100% Request-Scoped)
// ============================================================================
const MAX_BOUNDED_SECURITY_CACHE_ENTRIES = 256;
const DEFAULT_SERVER_INVITATION_TTL_MS = 24 * 60 * 60 * 1000;
const MAX_SERVER_INVITATION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

interface DistributedRateLimitBucket {
  bucketId: string;
  scopeType: 'IP' | 'UID';
  count: number;
  windowStartMs: number;
  expiresAtMs: number;
}

interface DistributedReplayNonceRecord {
  nonceId: string;
  uid: string;
  endpoint: string;
  expiresAtMs: number;
}

let cachedEmulatorAdminApp: FirebaseAdminApp | null = null;
let cachedEmulatorAdminKey = '';
let cachedCloudRunAdminApp: FirebaseAdminApp | null = null;

/**
 * Resolves the authoritative Firebase Admin App shared across Firestore, Auth (`checkRevoked: true`),
 * App Check (`verifyToken`), and Cloud Storage (>650 KB ephemeral exports).
 * - Emulator mode: ONLY connects when `FIRESTORE_EMULATOR_HOST` or `STORAGE_EMULATOR_HOST` is explicitly set (defaults to `demo-vardiya112`).
 * - Cloud Run staging/production mode: Uses Application Default Credentials (ADC) with zero hardcoded service account keys.
 */
function resolveAuthoritativeAdminApp(): FirebaseAdminApp | null {
  const emulatorHost = (process.env.FIRESTORE_EMULATOR_HOST || '').trim();
  const storageEmulatorHost = (process.env.STORAGE_EMULATOR_HOST || '').trim();
  if (emulatorHost || storageEmulatorHost) {
    const projectId =
      (serverAdminTestOverrides?.firestoreProjectId || '').trim() ||
      (process.env.FIREBASE_PROJECT_ID || '').trim() ||
      'demo-vardiya112';
    const storageBucket = getActiveStorageBucketName();
    const cacheKey = `${emulatorHost}|${storageEmulatorHost}|${projectId}|${storageBucket}`;
    try {
      if (!cachedEmulatorAdminApp || cachedEmulatorAdminKey !== cacheKey) {
        const appName = `vardiya112-emu-${crypto.createHash('sha256').update(cacheKey).digest('hex').slice(0, 12)}`;
        const existing = getApps().find((a) => a.name === appName);
        cachedEmulatorAdminApp = existing || initializeApp({ projectId, storageBucket }, appName);
        cachedEmulatorAdminKey = cacheKey;
      }
      return cachedEmulatorAdminApp;
    } catch {
      return null;
    }
  }

  // Cloud Run / Production ADC path (never activated in local dev/test or unprivileged AI Studio preview)
  const isCloudRunRuntime = isRealCloudRunDeployment();
  if (isCloudRunRuntime) {
    const projectId = getActiveFirebaseProjectId();
    if (!projectId) {
      console.error(
        '[SECURITY:BLOCK] Staging runtime requires explicit staging FIREBASE_PROJECT_ID (refusing fallback to production).'
      );
      return null;
    }
    const storageBucket = getActiveStorageBucketName();
    try {
      if (!cachedCloudRunAdminApp) {
        const appName = 'vardiya112-server-adc';
        const existing = getApps().find((a) => a.name === appName);
        cachedCloudRunAdminApp =
          existing ||
          initializeApp(
            storageBucket ? { projectId, storageBucket } : { projectId },
            appName
          );
      }
      return cachedCloudRunAdminApp;
    } catch {
      return null;
    }
  }

  return null;
}

/**
 * Resolves an authoritative server-side Firebase Admin Firestore instance:
 * - Local/Emulator mode: ONLY connects when `FIRESTORE_EMULATOR_HOST` is explicitly set (targeting `demo-vardiya112` by default; NEVER silently connects to live `vardiya112`).
 * - Cloud Run production mode: Uses Application Default Credentials (ADC) with least-privilege `roles/datastore.user` IAM (zero hardcoded service account keys).
 * - Fail-closed: Returns `null` whenever Firestore is unavailable or disabled so invitation endpoints immediately return HTTP 503 Service Unavailable with zero in-memory Map fallback.
 */
export function resolveAuthoritativeAdminFirestore(
  explicitAdminDb?: AdminFirestore | null
): AdminFirestore | null {
  if (serverAdminTestOverrides?.forceFirestoreUnavailable) {
    return null;
  }
  if (explicitAdminDb) {
    return explicitAdminDb;
  }
  if (serverAdminTestOverrides?.adminDb) {
    return serverAdminTestOverrides.adminDb;
  }

  // Guard: If only STORAGE_EMULATOR_HOST is set without FIRESTORE_EMULATOR_HOST in local dev/preview, do NOT connect Firestore to live project!
  const emulatorHost = (process.env.FIRESTORE_EMULATOR_HOST || '').trim();
  const isCloudRunRuntime = isRealCloudRunDeployment();
  if (!emulatorHost && !isCloudRunRuntime) {
    return null;
  }

  const adminApp = resolveAuthoritativeAdminApp();
  if (!adminApp) return null;
  try {
    const databaseId = (process.env.FIREBASE_DATABASE_ID || '(default)').trim() || '(default)';
    return databaseId === '(default)'
      ? getAdminFirestore(adminApp)
      : getAdminFirestore(adminApp, databaseId);
  } catch {
    return null;
  }
}

class ServerFirestoreUnavailableError extends Error {
  constructor(message = 'Sunucu Firestore katmanına ulaşılamadığı için işlem reddedildi (503).') {
    super(message);
    this.name = 'ServerFirestoreUnavailableError';
  }
}

class ServerInvitationError extends Error {
  readonly status: 400 | 401 | 403 | 409 | 503;
  readonly code: string;

  constructor(status: 400 | 401 | 403 | 409 | 503, code: string, message: string) {
    super(message);
    this.name = 'ServerInvitationError';
    this.status = status;
    this.code = code;
  }
}

function sanitizeSecurityDocId(prefix: string, rawKey: string): string {
  const digest = crypto.createHash('sha256').update(rawKey, 'utf8').digest('hex').slice(0, 32);
  const safePrefix = prefix.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 32);
  return `${safePrefix}_${digest}`;
}

function evictBoundedTtlMap<V extends { expiresAtMs: number }>(
  map: Map<string, V>,
  maxEntries = MAX_BOUNDED_SECURITY_CACHE_ENTRIES,
  nowMs = Date.now()
): void {
  for (const [k, v] of map.entries()) {
    if (nowMs >= v.expiresAtMs) {
      map.delete(k);
    }
  }
  while (map.size > maxEntries) {
    const oldestKey = map.keys().next().value;
    if (oldestKey === undefined) break;
    map.delete(oldestKey);
  }
}

function buildPersonLockKey(personName: string): string {
  const trMap: Record<string, string> = {
    ç: 'c',
    Ç: 'c',
    ğ: 'g',
    Ğ: 'g',
    ı: 'i',
    İ: 'i',
    I: 'i',
    ö: 'o',
    Ö: 'o',
    ş: 's',
    Ş: 's',
    ü: 'u',
    Ü: 'u',
  };
  const replaced = (personName || '')
    .trim()
    .split('')
    .map((ch) => trMap[ch] || ch)
    .join('')
    .toLowerCase();
  return replaced
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 80);
}

function isSamePersonNameTR(a?: string | null, b?: string | null): boolean {
  const normA = (a || '').trim().replace(/\s+/g, ' ').toLocaleLowerCase('tr-TR');
  const normB = (b || '').trim().replace(/\s+/g, ' ').toLocaleLowerCase('tr-TR');
  return Boolean(normA) && normA === normB;
}

function isGenericGroupLabel(label?: string | null): boolean {
  const raw = (label || '').trim();
  if (!raw) return true;
  const norm = raw
    .toLocaleLowerCase('tr-TR')
    .replace(/\s+/g, ' ')
    .trim();
  if (
    /^(\d+\s*\.?\s*(grup|gr|vardiya|ekip|küme|kume|tim|nöbet|nobet|bölük|boluk|posta)|(grup|gr|vardiya|ekip|küme|kume|tim|nöbet|nobet|posta)\s*\d+|[a-zçğıöşü]\s*(grubu|grup|vardiyası|vardiyasi|ekibi))$/i.test(
      norm
    )
  ) {
    return true;
  }
  if (/^\d+\s*\.?$/.test(norm)) {
    return true;
  }
  return false;
}

function resolveSlotPersonnelList(
  groupName?: string | null,
  groupMembersRaw?: string | null
): string[] {
  const explicitMembers = (groupMembersRaw || '')
    .split(/[,;\n]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (explicitMembers.length > 0) {
    return explicitMembers;
  }
  const cleanGroupName = (groupName || '').trim();
  if (cleanGroupName && !isGenericGroupLabel(cleanGroupName)) {
    return [cleanGroupName];
  }
  return [];
}

function generateSecureInvitationToken(byteLength = 32): string {
  const safeBytes = Math.max(32, Math.min(64, Math.floor(byteLength)));
  const buf = crypto.randomBytes(safeBytes);
  return buf
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

function clampServerText(value: unknown, maxLen: number, fallback = ''): string {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim();
  return trimmed ? trimmed.slice(0, maxLen) : fallback;
}

export interface ServerInvitationControllerInstance {
  readonly instanceId: string;
  getLocalCacheStats(): {
    rateCacheSize: number;
    replayCacheSize: number;
    maxEntries: number;
  };
  clearLocalInstanceCaches(): void;
  handleCreatePersonnelInvitation(params: {
    authHeader?: string | null;
    clientKey?: string;
    unitId?: string;
    unitCode?: string;
    personName?: string;
    personnelKey?: string;
    groupIdx?: number;
    expiresInMs?: number;
    revokeExistingActive?: boolean;
    requestNonce?: string;
    targetScope?: AdminTargetScope | null;
    db?: ClientFirestore | null;
    adminDb?: AdminFirestore | null;
  }): Promise<{
    status: 200 | 400 | 401 | 403 | 409 | 429 | 503;
    body: Record<string, unknown>;
  }>;
  handleConsumePersonnelInvitation(params: {
    authHeader?: string | null;
    clientKey?: string;
    unitId?: string;
    unitCode?: string;
    personName?: string;
    personnelKey?: string;
    groupIdx?: number;
    invitationToken?: string;
    requestNonce?: string;
    db?: ClientFirestore | null;
    adminDb?: AdminFirestore | null;
  }): Promise<{
    status: 200 | 400 | 401 | 403 | 409 | 429 | 503;
    body: Record<string, unknown>;
  }>;
}

export function createServerInvitationControllerInstance(
  instanceId = 'cloud-run-default'
): ServerInvitationControllerInstance {
  // Strictly bounded per-instance local read-through negative-hint caches (never a fallback store!)
  const localRateCache = new Map<string, DistributedRateLimitBucket>();
  const localReplayCache = new Map<string, DistributedReplayNonceRecord>();

  async function runFirestoreTxWithContentionRetry<T>(
    adminDb: AdminFirestore,
    fn: (tx: AdminTransaction) => Promise<T>,
    maxOuterRounds = 4
  ): Promise<T> {
    let lastErr: unknown = null;
    for (let round = 0; round < maxOuterRounds; round++) {
      try {
        return await adminDb.runTransaction(fn, { maxAttempts: 10 });
      } catch (err) {
        lastErr = err;
        if (err instanceof ServerInvitationError || err instanceof ServerFirestoreUnavailableError) {
          throw err;
        }
        const errCode = (err as { code?: number | string })?.code;
        const errMsg = err instanceof Error ? err.message : String(err);
        const isContention =
          errCode === 10 ||
          errCode === 'aborted' ||
          errCode === 'ABORTED' ||
          /aborted|contention|concurrent/i.test(errMsg);
        if (!isContention || round + 1 >= maxOuterRounds) {
          throw err;
        }
        const jitterMs = 20 + Math.floor(Math.random() * 60) * (round + 1);
        await new Promise((resolve) => setTimeout(resolve, jitterMs));
      }
    }
    throw lastErr;
  }

  async function checkDistributedRateLimit(options: {
    adminDb: AdminFirestore;
    bucketPrefix: string;
    rawKey: string;
    scopeType: 'IP' | 'UID';
    maxRequests: number;
    windowMs: number;
  }): Promise<{ allowed: boolean; retryAfterSec: number }> {
    const now = Date.now();
    evictBoundedTtlMap(localRateCache, MAX_BOUNDED_SECURITY_CACHE_ENTRIES, now);

    const bucketId = sanitizeSecurityDocId(options.bucketPrefix, options.rawKey);
    const localExisting = localRateCache.get(bucketId);
    if (localExisting && now < localExisting.expiresAtMs && localExisting.count >= options.maxRequests) {
      return {
        allowed: false,
        retryAfterSec: Math.max(1, Math.ceil((localExisting.expiresAtMs - now) / 1000)),
      };
    }

    const bucketRef = options.adminDb.collection('securityRateLimits').doc(bucketId);
    try {
      const txRes = await runFirestoreTxWithContentionRetry(options.adminDb, async (tx) => {
        const snap = await tx.get(bucketRef);
        if (!snap.exists) {
          const created: DistributedRateLimitBucket = {
            bucketId,
            scopeType: options.scopeType,
            count: 1,
            windowStartMs: now,
            expiresAtMs: now + options.windowMs,
          };
          tx.set(bucketRef, {
            ...created,
            expiresAt: AdminTimestamp.fromMillis(created.expiresAtMs),
            updatedAt: FieldValue.serverTimestamp(),
          });
          return { allowed: true, retryAfterSec: 0, bucket: created };
        }
        const data = snap.data() as DistributedRateLimitBucket;
        if (typeof data.expiresAtMs !== 'number' || data.expiresAtMs <= now) {
          const resetBucket: DistributedRateLimitBucket = {
            bucketId,
            scopeType: options.scopeType,
            count: 1,
            windowStartMs: now,
            expiresAtMs: now + options.windowMs,
          };
          tx.set(bucketRef, {
            ...resetBucket,
            expiresAt: AdminTimestamp.fromMillis(resetBucket.expiresAtMs),
            updatedAt: FieldValue.serverTimestamp(),
          });
          return { allowed: true, retryAfterSec: 0, bucket: resetBucket };
        }
        if (data.count >= options.maxRequests) {
          return {
            allowed: false,
            retryAfterSec: Math.max(1, Math.ceil((data.expiresAtMs - now) / 1000)),
            bucket: data,
          };
        }
        const updatedBucket: DistributedRateLimitBucket = {
          bucketId,
          scopeType: options.scopeType,
          count: data.count + 1,
          windowStartMs: data.windowStartMs,
          expiresAtMs: data.expiresAtMs,
        };
        tx.update(bucketRef, {
          count: updatedBucket.count,
          updatedAt: FieldValue.serverTimestamp(),
        });
        return { allowed: true, retryAfterSec: 0, bucket: updatedBucket };
      });

      if (!txRes.allowed) {
        localRateCache.set(bucketId, txRes.bucket);
        evictBoundedTtlMap(localRateCache, MAX_BOUNDED_SECURITY_CACHE_ENTRIES, now);
      }
      return { allowed: txRes.allowed, retryAfterSec: txRes.retryAfterSec };
    } catch {
      throw new ServerFirestoreUnavailableError(
        'Rate-limit doğrulaması için Firestore katmanına ulaşılamadı (fail-closed 503).'
      );
    }
  }

  async function claimDistributedReplayNonce(options: {
    adminDb: AdminFirestore;
    noncePrefix: string;
    rawNonce: string;
    uid: string;
    endpoint: string;
    ttlMs?: number;
  }): Promise<boolean> {
    const now = Date.now();
    const ttlMs = options.ttlMs ?? 24 * 60 * 60 * 1000;
    evictBoundedTtlMap(localReplayCache, MAX_BOUNDED_SECURITY_CACHE_ENTRIES, now);

    const nonceId = sanitizeSecurityDocId(options.noncePrefix, options.rawNonce);
    const localHit = localReplayCache.get(nonceId);
    if (localHit && now < localHit.expiresAtMs) {
      return false;
    }

    const nonceRef = options.adminDb.collection('securityReplayNonces').doc(nonceId);
    try {
      const claimed = await runFirestoreTxWithContentionRetry(options.adminDb, async (tx) => {
        const snap = await tx.get(nonceRef);
        if (snap.exists) {
          const existingData = snap.data() as Partial<DistributedReplayNonceRecord>;
          if (typeof existingData.expiresAtMs !== 'number' || existingData.expiresAtMs > now) {
            return false;
          }
        }
        const expiresAtMs = now + ttlMs;
        tx.set(nonceRef, {
          nonceId,
          uid: options.uid || 'server',
          endpoint: options.endpoint,
          expiresAtMs,
          expiresAt: AdminTimestamp.fromMillis(expiresAtMs),
          createdAt: FieldValue.serverTimestamp(),
        });
        return true;
      });

      localReplayCache.set(nonceId, {
        nonceId,
        uid: options.uid || 'server',
        endpoint: options.endpoint,
        expiresAtMs: now + ttlMs,
      });
      evictBoundedTtlMap(localReplayCache, MAX_BOUNDED_SECURITY_CACHE_ENTRIES, now);
      return claimed;
    } catch {
      throw new ServerFirestoreUnavailableError(
        'Replay koruması için Firestore katmanına ulaşılamadı (fail-closed 503).'
      );
    }
  }

  return {
    instanceId,
    getLocalCacheStats() {
      const now = Date.now();
      evictBoundedTtlMap(localRateCache, MAX_BOUNDED_SECURITY_CACHE_ENTRIES, now);
      evictBoundedTtlMap(localReplayCache, MAX_BOUNDED_SECURITY_CACHE_ENTRIES, now);
      return {
        rateCacheSize: localRateCache.size,
        replayCacheSize: localReplayCache.size,
        maxEntries: MAX_BOUNDED_SECURITY_CACHE_ENTRIES,
      };
    },
    clearLocalInstanceCaches() {
      localRateCache.clear();
      localReplayCache.clear();
    },

    async handleCreatePersonnelInvitation(params) {
      // 0) Fail-Closed Authoritative Firestore Resolution (ZERO in-memory fallback!)
      const adminDb = resolveAuthoritativeAdminFirestore(params.adminDb);
      if (!adminDb) {
        return {
          status: 503,
          body: {
            allowed: false,
            code: 'FIRESTORE_UNAVAILABLE',
            error:
              'Sunucu Firestore veritabanı bağlantısı doğrulanamadığı için davet oluşturma işlemi güvenli biçimde reddedildi (503).',
          },
        };
      }

      const authHeader = params.authHeader || '';
      let preVerifiedUser: VerifiedFirebaseTokenUser | null = null;
      if (authHeader.startsWith('Bearer ')) {
        try {
          preVerifiedUser = await verifyFirebaseIdToken(authHeader.slice('Bearer '.length).trim());
        } catch {
          preVerifiedUser = null;
        }
      }

      try {
        // 1) Distributed Authoritative Firestore IP Rate Limit (15 req / 60s)
        const ipKey = (params.clientKey || 'anon-ip').slice(0, 128);
        const ipRl = await checkDistributedRateLimit({
          adminDb,
          bucketPrefix: 'inv_create_ip',
          rawKey: ipKey,
          scopeType: 'IP',
          maxRequests: 15,
          windowMs: 60_000,
        });
        if (!ipRl.allowed) {
          return {
            status: 429,
            body: {
              allowed: false,
              code: 'RATE_LIMITED',
              error: 'Çok fazla personel davet isteği gönderildi (IP sınırı). Lütfen kısa süre bekleyin.',
              retryAfterSec: ipRl.retryAfterSec,
            },
          };
        }

        // 2) Distributed Authoritative Firestore UID Rate Limit (15 req / 60s)
        if (preVerifiedUser?.uid) {
          const uidRl = await checkDistributedRateLimit({
            adminDb,
            bucketPrefix: 'inv_create_uid',
            rawKey: preVerifiedUser.uid,
            scopeType: 'UID',
            maxRequests: 15,
            windowMs: 60_000,
          });
          if (!uidRl.allowed) {
            return {
              status: 429,
              body: {
                allowed: false,
                code: 'RATE_LIMITED',
                error:
                  'Çok fazla personel davet isteği gönderildi (Kullanıcı UID sınırı). Lütfen kısa süre bekleyin.',
                retryAfterSec: uidRl.retryAfterSec,
              },
            };
          }
        }

        const unitId = typeof params.unitId === 'string' ? params.unitId.trim() : '';
        const unitCode = typeof params.unitCode === 'string' ? params.unitCode.trim().toUpperCase() : '';
        const personName = typeof params.personName === 'string' ? params.personName.trim() : '';
        const groupIdx = typeof params.groupIdx === 'number' ? params.groupIdx : -1;

        if (!unitId || !unitCode || personName.length < 2 || !Number.isInteger(groupIdx) || groupIdx < 0) {
          return {
            status: 400,
            body: {
              allowed: false,
              code: 'INVALID_INPUT',
              error: 'unitId, unitCode, personName ve geçerli groupIdx zorunludur.',
            },
          };
        }

        const derivedKey = buildPersonLockKey(personName);
        const requestedPersonnelKey =
          typeof params.personnelKey === 'string' && params.personnelKey.trim()
            ? params.personnelKey.trim()
            : derivedKey;
        if (!derivedKey || derivedKey.length < 2 || requestedPersonnelKey !== derivedKey) {
          return {
            status: 400,
            body: {
              allowed: false,
              code: 'PERSONNEL_KEY_MISMATCH',
              error: 'personnelKey personel adıyla tam eşleşmelidir.',
            },
          };
        }

        // 3) Authoritative Admin Scope Verification (BULGU-02: rejects spoofed targetScope)
        const targetScope: AdminTargetScope = {
          ...(params.targetScope || {}),
          unitId,
          unitCode,
          groupIdx,
        };
        const checkEdit = await verifyServerAdminPermission({
          authHeader: params.authHeader,
          requiredPermission: 'personnel.edit',
          targetScope,
          unitId,
          adminDb,
        });
        let finalCheck = checkEdit;
        if (!finalCheck.allowed && finalCheck.status !== 401) {
          const checkCreate = await verifyServerAdminPermission({
            authHeader: params.authHeader,
            requiredPermission: 'personnel.create',
            targetScope,
            unitId,
            adminDb,
          });
          if (checkCreate.allowed) {
            finalCheck = checkCreate;
          } else {
            const checkApprove = await verifyServerAdminPermission({
              authHeader: params.authHeader,
              requiredPermission: 'personnel.approve',
              targetScope,
              unitId,
              adminDb,
            });
            if (checkApprove.allowed) {
              finalCheck = checkApprove;
            }
          }
        }

        if (!finalCheck.allowed || !finalCheck.uid) {
          return {
            status: finalCheck.status,
            body: {
              allowed: false,
              code: finalCheck.status === 401 ? 'UNAUTHENTICATED' : 'FORBIDDEN_SCOPE',
              error: finalCheck.error || 'Bu kapsamda personel daveti oluşturma yetkiniz bulunmuyor.',
            },
          };
        }

        // 4) Validate target personnel against authoritative unitDoc roster
        const unitDoc = finalCheck.unitDoc;
        if (!unitDoc) {
          return {
            status: 403,
            body: {
              allowed: false,
              code: 'UNIT_NOT_FOUND',
              error: 'Kurum kaydı doğrulanamadı.',
            },
          };
        }
        const authoritativeUnitCode = unitDoc.unitCode.trim().toUpperCase();
        if (authoritativeUnitCode !== unitCode) {
          return {
            status: 403,
            body: {
              allowed: false,
              code: 'UNIT_CODE_MISMATCH',
              error: 'Kurum kodu resmi kurum kaydıyla uyuşmuyor.',
            },
          };
        }
        if (groupIdx < 0 || groupIdx >= unitDoc.numGroups) {
          return {
            status: 400,
            body: {
              allowed: false,
              code: 'GROUP_IDX_MISMATCH',
              error: 'Grup indeksi kurumun geçerli grup aralığı dışında.',
            },
          };
        }

        const matchingRosterEntries: Array<{ groupIdx: number; memberName: string; key: string }> = [];
        for (let g = 0; g < unitDoc.numGroups; g++) {
          const slotList = resolveSlotPersonnelList(unitDoc.groupNames?.[g], unitDoc.groupMembers?.[g]);
          for (const memberName of slotList) {
            const memberKey = buildPersonLockKey(memberName);
            if (memberKey === derivedKey) {
              matchingRosterEntries.push({ groupIdx: g, memberName, key: memberKey });
            }
          }
        }
        if (matchingRosterEntries.length === 0) {
          return {
            status: 400,
            body: {
              allowed: false,
              code: 'PERSONNEL_NOT_FOUND',
              error: `"${personName}" kurumun resmi personel listesinde bulunamadı.`,
            },
          };
        }
        if (matchingRosterEntries.length > 1) {
          return {
            status: 409,
            body: {
              allowed: false,
              code: 'NEEDS_MANUAL_REVIEW',
              error: `"${personName}" kurum listesinde mükerrer bulundu.`,
            },
          };
        }
        const officialEntry = matchingRosterEntries[0];
        if (!isSamePersonNameTR(officialEntry.memberName, personName)) {
          return {
            status: 400,
            body: {
              allowed: false,
              code: 'PERSONNEL_NAME_MISMATCH',
              error: 'Personel adı resmi kayıtla birebir eşleşmiyor.',
            },
          };
        }
        if (officialEntry.groupIdx !== groupIdx) {
          return {
            status: 400,
            body: {
              allowed: false,
              code: 'GROUP_IDX_MISMATCH',
              error: `"${officialEntry.memberName}" resmi listede ${officialEntry.groupIdx + 1}. Grupta kayıtlıdır.`,
            },
          };
        }

        // 5) Authoritative Firestore Atomic Replay Nonce Check
        const nonce = typeof params.requestNonce === 'string' ? params.requestNonce.trim() : '';
        if (nonce) {
          const claimed = await claimDistributedReplayNonce({
            adminDb,
            noncePrefix: 'inv_create_nonce',
            rawNonce: nonce,
            uid: String(finalCheck.uid),
            endpoint: '/api/personnel/invitations/create',
          });
          if (!claimed) {
            return {
              status: 409,
              body: {
                allowed: false,
                code: 'REPLAY_DETECTED',
                error: 'Tekrarlanan (replay) davet oluşturma isteği engellendi.',
              },
            };
          }
        }

        // 6) Request-Scoped Atomic Firestore Invitation Creation (Admin SDK, Zero Global Context, Zero PII)
        const nowMs = Date.now();
        const ttlMs =
          typeof params.expiresInMs === 'number'
            ? Math.max(1000, Math.min(MAX_SERVER_INVITATION_TTL_MS, Math.floor(params.expiresInMs)))
            : DEFAULT_SERVER_INVITATION_TTL_MS;
        const expiresAtMs = nowMs + ttlMs;
        const rawToken = generateSecureInvitationToken(32);
        const tokenHash = crypto.createHash('sha256').update(rawToken, 'utf8').digest('hex');

        const unitRef = adminDb.collection('units').doc(unitId);
        const lockRef = unitRef.collection('profileLocks').doc(derivedKey);
        const invColRef = unitRef.collection('personnelInvitations');
        const invRef = invColRef.doc(tokenHash);
        const revokeExisting = params.revokeExistingActive ?? true;

        await runFirestoreTxWithContentionRetry(adminDb, async (tx) => {
          const [lockSnap, activeInvSnap] = await Promise.all([
            tx.get(lockRef),
            tx.get(
              invColRef.where('personnelKey', '==', derivedKey).where('status', '==', 'ACTIVE')
            ),
          ]);

          if (lockSnap.exists) {
            throw new ServerInvitationError(
              409,
              'INVITATION_CONFLICT',
              `CONFLICT: "${officialEntry.memberName}" (${derivedKey}) kaydı zaten doğrulanmış bir kullanıcı hesabına bağlıdır.`
            );
          }

          const activeDocs = activeInvSnap.docs.filter((d) => {
            const data = d.data() as { expiresAtMs?: number };
            return typeof data.expiresAtMs === 'number' && data.expiresAtMs > nowMs;
          });
          if (activeDocs.length > 0 && !revokeExisting) {
            throw new ServerInvitationError(
              409,
              'ACTIVE_INVITATION_EXISTS',
              `ACTIVE_INVITATION_EXISTS: "${officialEntry.memberName}" için zaten aktif bir davet bulunmaktadır.`
            );
          }

          for (const oldDoc of activeDocs) {
            tx.update(oldDoc.ref, {
              status: 'REVOKED',
              revokedByUid: String(finalCheck.uid),
              revokedAtMs: nowMs,
              updatedAt: FieldValue.serverTimestamp(),
            });
          }

          // Zero PII: NEVER store createdByEmail, createdByUid, or rawToken in Firestore
          tx.set(invRef, {
            unitId,
            unitCode: authoritativeUnitCode,
            personnelKey: derivedKey,
            personName: officialEntry.memberName,
            groupIdx: officialEntry.groupIdx,
            tokenHash,
            status: 'ACTIVE',
            expiresAtMs,
            consumedByUid: '',
            createdAt: FieldValue.serverTimestamp(),
            updatedAt: FieldValue.serverTimestamp(),
          });
        });

        return {
          status: 200,
          body: {
            allowed: true,
            unitId,
            unitCode: authoritativeUnitCode,
            personName: officialEntry.memberName,
            personnelKey: derivedKey,
            groupIdx: officialEntry.groupIdx,
            tokenHash,
            rawToken,
            expiresAtMs,
          },
        };
      } catch (err) {
        if (err instanceof ServerFirestoreUnavailableError) {
          return {
            status: 503,
            body: {
              allowed: false,
              code: 'FIRESTORE_UNAVAILABLE',
              error: err.message,
            },
          };
        }
        if (err instanceof ServerInvitationError) {
          return {
            status: err.status,
            body: {
              allowed: false,
              code: err.code,
              error: err.message,
            },
          };
        }
        return {
          status: 503,
          body: {
            allowed: false,
            code: 'FIRESTORE_UNAVAILABLE',
            error: 'Davet kaydı Firestore üzerine yazılamadı (fail-closed 503).',
          },
        };
      }
    },

    async handleConsumePersonnelInvitation(params) {
      // 0) Fail-Closed Authoritative Firestore Resolution (ZERO in-memory fallback!)
      const adminDb = resolveAuthoritativeAdminFirestore(params.adminDb);
      if (!adminDb) {
        return {
          status: 503,
          body: {
            allowed: false,
            code: 'FIRESTORE_UNAVAILABLE',
            error:
              'Sunucu Firestore veritabanı bağlantısı doğrulanamadığı için davet doğrulama işlemi güvenli biçimde reddedildi (503).',
          },
        };
      }

      const authHeader = params.authHeader || '';
      let verifiedUser: VerifiedFirebaseTokenUser | null = null;
      if (authHeader.startsWith('Bearer ')) {
        const idToken = authHeader.slice('Bearer '.length).trim();
        try {
          verifiedUser = await verifyFirebaseIdToken(idToken);
        } catch {
          verifiedUser = null;
        }
      }

      try {
        // 1) Distributed Authoritative Firestore IP Rate Limit (10 req / 60s)
        const ipKey = (params.clientKey || 'anon-ip').slice(0, 128);
        const ipRl = await checkDistributedRateLimit({
          adminDb,
          bucketPrefix: 'inv_consume_ip',
          rawKey: ipKey,
          scopeType: 'IP',
          maxRequests: 10,
          windowMs: 60_000,
        });
        if (!ipRl.allowed) {
          return {
            status: 429,
            body: {
              allowed: false,
              code: 'RATE_LIMITED',
              error: 'Çok fazla davet doğrulama denemesi yapıldı (IP sınırı). Lütfen bekleyin.',
              retryAfterSec: ipRl.retryAfterSec,
            },
          };
        }

        if (!authHeader.startsWith('Bearer ')) {
          return {
            status: 401,
            body: {
              allowed: false,
              code: 'UNAUTHENTICATED',
              error: 'Davet tüketmek için doğrulanmış kullanıcı oturumu zorunludur.',
            },
          };
        }
        if (
          !verifiedUser ||
          !verifiedUser.uid ||
          typeof verifiedUser.email !== 'string' ||
          !verifiedUser.email.trim() ||
          verifiedUser.emailVerified !== true
        ) {
          return {
            status: 401,
            body: {
              allowed: false,
              code: 'UNAUTHENTICATED',
              error: 'Doğrulanmış e-posta adresine (emailVerified=true) sahip oturum zorunludur.',
            },
          };
        }

        // 2) Distributed Authoritative Firestore UID Rate Limit (10 req / 60s)
        const uidRl = await checkDistributedRateLimit({
          adminDb,
          bucketPrefix: 'inv_consume_uid',
          rawKey: verifiedUser.uid,
          scopeType: 'UID',
          maxRequests: 10,
          windowMs: 60_000,
        });
        if (!uidRl.allowed) {
          return {
            status: 429,
            body: {
              allowed: false,
              code: 'RATE_LIMITED',
              error: 'Çok fazla davet doğrulama denemesi yapıldı (Kullanıcı UID sınırı). Lütfen bekleyin.',
              retryAfterSec: uidRl.retryAfterSec,
            },
          };
        }

        const rawInvitationToken =
          typeof params.invitationToken === 'string' ? params.invitationToken.trim() : '';
        if (rawInvitationToken.length < 16 || rawInvitationToken.length > 256) {
          return {
            status: 400,
            body: {
              allowed: false,
              code: 'INVITATION_INVALID',
              error: 'Geçerli bir tek kullanımlık personel davet kodu zorunludur.',
            },
          };
        }

        const unitId = typeof params.unitId === 'string' ? params.unitId.trim() : '';
        const unitCode = typeof params.unitCode === 'string' ? params.unitCode.trim().toUpperCase() : '';
        const personName = typeof params.personName === 'string' ? params.personName.trim() : '';
        const groupIdx = typeof params.groupIdx === 'number' ? params.groupIdx : -1;

        if (!unitId || !unitCode || personName.length < 2 || !Number.isInteger(groupIdx) || groupIdx < 0) {
          return {
            status: 400,
            body: {
              allowed: false,
              code: 'INVALID_INPUT',
              error: 'Davet tüketimi için unitId, unitCode, personName ve geçerli groupIdx zorunludur.',
            },
          };
        }

        const derivedKey = buildPersonLockKey(personName);
        const requestedPersonnelKey =
          typeof params.personnelKey === 'string' && params.personnelKey.trim()
            ? params.personnelKey.trim()
            : derivedKey;
        if (!derivedKey || derivedKey.length < 2 || requestedPersonnelKey !== derivedKey) {
          return {
            status: 400,
            body: {
              allowed: false,
              code: 'PERSONNEL_KEY_MISMATCH',
              error: 'personnelKey personel adıyla tam eşleşmelidir.',
            },
          };
        }

        const tokenHash = crypto.createHash('sha256').update(rawInvitationToken, 'utf8').digest('hex');
        const nonce = typeof params.requestNonce === 'string' ? params.requestNonce.trim() : '';

        // 3) Authoritative Firestore Request Nonce Replay Check
        if (nonce) {
          const nonceClaimed = await claimDistributedReplayNonce({
            adminDb,
            noncePrefix: 'inv_consume_nonce',
            rawNonce: nonce,
            uid: verifiedUser.uid,
            endpoint: '/api/personnel/invitations/consume',
          });
          if (!nonceClaimed) {
            return {
              status: 409,
              body: {
                allowed: false,
                code: 'INVITATION_REPLAY_DETECTED',
                error: 'Tekrarlanan (replay) davet tüketim isteği engellendi.',
              },
            };
          }
        }

        // 4) Request-Scoped Single Atomic Firestore Transaction:
        //    personnelInvitations (CONSUMED) + profileLocks (VERIFIED) + userProfiles (VERIFIED, preferences preserved)
        const unitRef = adminDb.collection('units').doc(unitId);
        const invRef = unitRef.collection('personnelInvitations').doc(tokenHash);
        const lockRef = unitRef.collection('profileLocks').doc(derivedKey);
        const userProfileRef = adminDb.collection('userProfiles').doc(verifiedUser.uid);

        const existingLocksForUidQuery = unitRef
          .collection('profileLocks')
          .where('ownerUid', '==', verifiedUser.uid);

        const txOutcome = await runFirestoreTxWithContentionRetry(adminDb, async (tx) => {
          const [unitSnap, invSnap, lockSnap, userProfileSnap, existingLocksForUidSnap] =
            await Promise.all([
              tx.get(unitRef),
              tx.get(invRef),
              tx.get(lockRef),
              tx.get(userProfileRef),
              tx.get(existingLocksForUidQuery),
            ]);

          if (!unitSnap.exists) {
            throw new ServerInvitationError(
              400,
              'INVITATION_INVALID',
              `UNIT_NOT_FOUND: "${unitId}" kurumu bulunamadı.`
            );
          }

          for (const d of existingLocksForUidSnap.docs) {
            const lk = d.data() as { personnelKey?: string; personKey?: string };
            const lkKey = (lk.personnelKey || lk.personKey || d.id || '').trim();
            if (lkKey && lkKey !== derivedKey) {
              throw new ServerInvitationError(
                409,
                'INVITATION_REPLAY_DETECTED',
                `CONFLICT: Kullanıcı hesabı bu kurumda zaten "${lkKey}" personel kaydına bağlıdır.`
              );
            }
          }

          const unitData = unitSnap.data() as InstitutionUnitDoc;
          const authoritativeUnitCode = String(unitData.unitCode || '').trim().toUpperCase();
          if (!authoritativeUnitCode || authoritativeUnitCode !== unitCode) {
            throw new ServerInvitationError(
              400,
              'INVITATION_INVALID',
              'UNIT_CODE_MISMATCH: Kurum kodu resmi kurum kaydıyla uyuşmuyor.'
            );
          }

          const numGroups = typeof unitData.numGroups === 'number' ? unitData.numGroups : 0;
          if (groupIdx < 0 || groupIdx >= numGroups) {
            throw new ServerInvitationError(
              400,
              'INVITATION_INVALID',
              'GROUP_IDX_MISMATCH: Grup indeksi geçersiz.'
            );
          }

          if (!invSnap.exists) {
            throw new ServerInvitationError(
              400,
              'INVITATION_INVALID',
              'Geçersiz veya sistemde kayıtlı olmayan personel davet kodu.'
            );
          }

          const invData = invSnap.data() as {
            unitId?: string;
            unitCode?: string;
            personnelKey?: string;
            personName?: string;
            groupIdx?: number;
            status?: string;
            expiresAtMs?: number;
            consumedByUid?: string;
          };

          if (invData.status === 'REVOKED') {
            throw new ServerInvitationError(
              409,
              'INVITATION_REVOKED',
              'INVITATION_REVOKED: Bu personel daveti yönetici tarafından iptal edilmiştir.'
            );
          }
          if (invData.status === 'CONSUMED' || (invData.consumedByUid && invData.consumedByUid !== '')) {
            throw new ServerInvitationError(
              409,
              'INVITATION_REPLAY_DETECTED',
              'INVITATION_ALREADY_CONSUMED: Bu tek kullanımlık davet kodu daha önce kullanılmıştır.'
            );
          }
          if (invData.status !== 'ACTIVE') {
            throw new ServerInvitationError(
              400,
              'INVITATION_INVALID',
              'Davet kaydı aktif durumda değildir.'
            );
          }
          const nowMs = Date.now();
          if (typeof invData.expiresAtMs !== 'number' || invData.expiresAtMs <= nowMs) {
            throw new ServerInvitationError(
              409,
              'INVITATION_EXPIRED',
              'INVITATION_EXPIRED: Bu personel davetinin geçerlilik süresi dolmuştur.'
            );
          }

          const matchingRosterEntries: Array<{ groupIdx: number; memberName: string; key: string }> = [];
          for (let g = 0; g < numGroups; g++) {
            const slotList = resolveSlotPersonnelList(unitData.groupNames?.[g], unitData.groupMembers?.[g]);
            for (const memberName of slotList) {
              const memberKey = buildPersonLockKey(memberName);
              if (memberKey === derivedKey) {
                matchingRosterEntries.push({ groupIdx: g, memberName, key: memberKey });
              }
            }
          }
          if (matchingRosterEntries.length !== 1) {
            throw new ServerInvitationError(
              400,
              'INVITATION_PERSONNEL_MISMATCH',
              'Personel kaydı kurum listesinde tekil olarak doğrulanamadı.'
            );
          }
          const officialEntry = matchingRosterEntries[0];
          if (
            !isSamePersonNameTR(officialEntry.memberName, personName) ||
            officialEntry.groupIdx !== groupIdx
          ) {
            throw new ServerInvitationError(
              400,
              'INVITATION_PERSONNEL_MISMATCH',
              'Personel adı veya nöbet grubu resmi liste ile uyuşmuyor.'
            );
          }

          if (
            invData.unitId !== unitId ||
            String(invData.unitCode || '').trim().toUpperCase() !== authoritativeUnitCode ||
            invData.personnelKey !== derivedKey ||
            !isSamePersonNameTR(invData.personName, officialEntry.memberName) ||
            invData.groupIdx !== officialEntry.groupIdx
          ) {
            throw new ServerInvitationError(
              400,
              'INVITATION_PERSONNEL_MISMATCH',
              'Davet kodu belirtilen kurum, personel veya nöbet grubu ile eşleşmiyor.'
            );
          }

          if (lockSnap.exists) {
            const existingLock = lockSnap.data() as {
              ownerUid?: string;
              verificationStatus?: string;
            };
            if (existingLock.ownerUid && existingLock.ownerUid !== verifiedUser!.uid) {
              throw new ServerInvitationError(
                409,
                'INVITATION_REPLAY_DETECTED',
                'CONFLICT: Personel profil kilidi zaten başka bir kullanıcı hesabına bağlıdır.'
              );
            }
            if (existingLock.verificationStatus && existingLock.verificationStatus !== 'VERIFIED') {
              throw new ServerInvitationError(
                409,
                'INVITATION_REPLAY_DETECTED',
                'CONFLICT: Profil kilidi çakışma/inceleme durumunda.'
              );
            }
          }

          const existingProfile = userProfileSnap.exists
            ? (userProfileSnap.data() as Record<string, unknown>)
            : null;
          if (existingProfile) {
            const existingBoundKey = String(
              existingProfile.personnelKey || existingProfile.personKey || ''
            ).trim();
            const existingActiveUnitId = String(existingProfile.activeUnitId || '').trim();
            if (existingBoundKey && existingActiveUnitId && existingActiveUnitId !== unitId) {
              throw new ServerInvitationError(
                409,
                'INVITATION_REPLAY_DETECTED',
                `CONFLICT: Kullanıcı hesabı zaten başka bir kuruma ("${existingActiveUnitId}") bağlıdır. Kurum değişikliği yalnızca yetkili atomik devir ile yapılabilir.`
              );
            }
            if (existingBoundKey && existingBoundKey !== derivedKey) {
              throw new ServerInvitationError(
                409,
                'INVITATION_REPLAY_DETECTED',
                `CONFLICT: Kullanıcı hesabı zaten "${existingBoundKey}" kaydına bağlıdır.`
              );
            }
            const existingStatus = String(existingProfile.verificationStatus || '');
            if (
              existingStatus === 'CONFLICT' ||
              existingStatus === 'NEEDS_MANUAL_REVIEW' ||
              (existingBoundKey && existingStatus && existingStatus !== 'VERIFIED')
            ) {
              throw new ServerInvitationError(
                409,
                'INVITATION_REPLAY_DETECTED',
                'CONFLICT: Kullanıcı profili doğrulama çakışması durumunda.'
              );
            }
          }

          const safeCity = clampServerText(unitData.city, 50, 'Kütahya');
          const preservedRoleMode = existingProfile?.appRoleMode === 'admin' ? 'admin' : 'personnel';
          const preservedTheme = clampServerText(existingProfile?.theme, 20, 'dark');
          const preservedStartTab =
            existingProfile?.defaultStartTab === 'calendar' ? 'calendar' : 'home';
          const preservedKvkk =
            typeof existingProfile?.kvkkAccepted === 'boolean' ? existingProfile.kvkkAccepted : true;

          // Write 0: Atomically mark invitation CONSUMED
          tx.update(invRef, {
            status: 'CONSUMED',
            consumedByUid: verifiedUser!.uid,
            consumedAtMs: nowMs,
            updatedAt: FieldValue.serverTimestamp(),
          });

          // Write 1: Atomically bind /units/{unitId}/profileLocks/{personnelKey}
          if (lockSnap.exists) {
            tx.update(lockRef, {
              unitCode: authoritativeUnitCode,
              personnelKey: derivedKey,
              personName: officialEntry.memberName,
              groupIdx: officialEntry.groupIdx,
              ownerDisplayLabel: 'Doğrulanmış Google Hesabı',
              verificationStatus: 'VERIFIED',
              proofTokenHash: tokenHash,
              updatedAt: FieldValue.serverTimestamp(),
            });
          } else {
            tx.set(lockRef, {
              unitId,
              unitCode: authoritativeUnitCode,
              personKey: derivedKey,
              personnelKey: derivedKey,
              personName: officialEntry.memberName,
              groupIdx: officialEntry.groupIdx,
              ownerUid: verifiedUser!.uid,
              ownerDisplayLabel: 'Doğrulanmış Google Hesabı',
              verificationStatus: 'VERIFIED',
              proofTokenHash: tokenHash,
              createdAt: FieldValue.serverTimestamp(),
              updatedAt: FieldValue.serverTimestamp(),
            });
          }

          // Write 2: Atomically bind /userProfiles/{uid} while strictly preserving preferences & createdAt
          if (userProfileSnap.exists) {
            tx.update(userProfileRef, {
              activeUnitId: unitId,
              activeUnitCity: safeCity,
              unitCode: authoritativeUnitCode,
              appRoleMode: preservedRoleMode,
              workerName: officialEntry.memberName,
              personKey: derivedKey,
              personnelKey: derivedKey,
              myGroupIdx: officialEntry.groupIdx,
              groupIdx: officialEntry.groupIdx,
              verificationStatus: 'VERIFIED',
              proofTokenHash: tokenHash,
              kvkkAccepted: preservedKvkk,
              theme: preservedTheme.length >= 2 ? preservedTheme : 'dark',
              defaultStartTab: preservedStartTab,
              updatedAt: FieldValue.serverTimestamp(),
            });
          } else {
            tx.set(userProfileRef, {
              ownerUid: verifiedUser!.uid,
              activeUnitId: unitId,
              activeUnitCity: safeCity,
              unitCode: authoritativeUnitCode,
              appRoleMode: preservedRoleMode,
              workerName: officialEntry.memberName,
              personKey: derivedKey,
              personnelKey: derivedKey,
              myGroupIdx: officialEntry.groupIdx,
              groupIdx: officialEntry.groupIdx,
              verificationStatus: 'VERIFIED',
              proofTokenHash: tokenHash,
              kvkkAccepted: preservedKvkk,
              theme: preservedTheme.length >= 2 ? preservedTheme : 'dark',
              defaultStartTab: preservedStartTab,
              createdAt: FieldValue.serverTimestamp(),
              updatedAt: FieldValue.serverTimestamp(),
            });
          }

          return {
            unitId,
            unitCode: authoritativeUnitCode,
            personnelKey: derivedKey,
            personName: officialEntry.memberName,
            groupIdx: officialEntry.groupIdx,
            tokenHash,
          };
        });

        await claimDistributedReplayNonce({
          adminDb,
          noncePrefix: 'inv_consume_token',
          rawNonce: tokenHash,
          uid: verifiedUser.uid,
          endpoint: '/api/personnel/invitations/consume',
        });

        return {
          status: 200,
          body: {
            allowed: true,
            uid: verifiedUser.uid,
            unitId: txOutcome.unitId,
            unitCode: txOutcome.unitCode,
            personnelKey: txOutcome.personnelKey,
            personName: txOutcome.personName,
            groupIdx: txOutcome.groupIdx,
            tokenHash: txOutcome.tokenHash,
          },
        };
      } catch (err) {
        if (err instanceof ServerFirestoreUnavailableError) {
          return {
            status: 503,
            body: {
              allowed: false,
              code: 'FIRESTORE_UNAVAILABLE',
              error: err.message,
            },
          };
        }
        if (err instanceof ServerInvitationError) {
          return {
            status: err.status,
            body: {
              allowed: false,
              code: err.code,
              error: err.message,
            },
          };
        }
        return {
          status: 503,
          body: {
            allowed: false,
            code: 'FIRESTORE_UNAVAILABLE',
            error: 'Davet doğrulama işlemi Firestore üzerinde tamamlanamadı (fail-closed 503).',
          },
        };
      }
    },
  };
}

const defaultInvitationControllerInstance = createServerInvitationControllerInstance('cloud-run-primary');

export function resetInvitationEndpointSecurityStateForTests(): void {
  defaultInvitationControllerInstance.clearLocalInstanceCaches();
}

export async function handleServerCreatePersonnelInvitation(params: {
  authHeader?: string | null;
  clientKey?: string;
  unitId?: string;
  unitCode?: string;
  personName?: string;
  personnelKey?: string;
  groupIdx?: number;
  expiresInMs?: number;
  revokeExistingActive?: boolean;
  requestNonce?: string;
  targetScope?: AdminTargetScope | null;
  db?: ClientFirestore | null;
  adminDb?: AdminFirestore | null;
}): Promise<{
  status: 200 | 400 | 401 | 403 | 409 | 429 | 503;
  body: Record<string, unknown>;
}> {
  return defaultInvitationControllerInstance.handleCreatePersonnelInvitation(params);
}

export async function handleServerConsumePersonnelInvitation(params: {
  authHeader?: string | null;
  clientKey?: string;
  unitId?: string;
  unitCode?: string;
  personName?: string;
  personnelKey?: string;
  groupIdx?: number;
  invitationToken?: string;
  requestNonce?: string;
  db?: ClientFirestore | null;
  adminDb?: AdminFirestore | null;
}): Promise<{
  status: 200 | 400 | 401 | 403 | 409 | 429 | 503;
  body: Record<string, unknown>;
}> {
  return defaultInvitationControllerInstance.handleConsumePersonnelInvitation(params);
}

app.post('/api/personnel/invitations/create', requireAppCheckIfEnforced, async (req: Request, res: Response) => {
  const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
  const result = await handleServerCreatePersonnelInvitation({
    authHeader: req.headers.authorization,
    clientKey: getClientIp(req),
    unitId: typeof body.unitId === 'string' ? body.unitId : undefined,
    unitCode: typeof body.unitCode === 'string' ? body.unitCode : undefined,
    personName: typeof body.personName === 'string' ? body.personName : undefined,
    personnelKey: typeof body.personnelKey === 'string' ? body.personnelKey : undefined,
    groupIdx: typeof body.groupIdx === 'number' ? body.groupIdx : undefined,
    expiresInMs: typeof body.expiresInMs === 'number' ? body.expiresInMs : undefined,
    requestNonce: typeof body.requestNonce === 'string' ? body.requestNonce : undefined,
  });
  if (result.status !== 200) {
    logSecurityEvent(
      result.status === 429 ? 'WARN' : 'BLOCK',
      `PERSONNEL_INVITE_CREATE_${result.body.code || result.status}`,
      req,
      `HTTP ${result.status}`
    );
  }
  res.status(result.status).json(result.body);
});

app.post('/api/personnel/invitations/consume', requireAppCheckIfEnforced, async (req: Request, res: Response) => {
  const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
  const result = await handleServerConsumePersonnelInvitation({
    authHeader: req.headers.authorization,
    clientKey: getClientIp(req),
    unitId: typeof body.unitId === 'string' ? body.unitId : undefined,
    unitCode: typeof body.unitCode === 'string' ? body.unitCode : undefined,
    personName: typeof body.personName === 'string' ? body.personName : undefined,
    personnelKey: typeof body.personnelKey === 'string' ? body.personnelKey : undefined,
    groupIdx: typeof body.groupIdx === 'number' ? body.groupIdx : undefined,
    invitationToken: typeof body.invitationToken === 'string' ? body.invitationToken : undefined,
    requestNonce: typeof body.requestNonce === 'string' ? body.requestNonce : undefined,
  });
  if (result.status !== 200) {
    logSecurityEvent(
      result.status === 429 ? 'WARN' : 'BLOCK',
      `PERSONNEL_INVITE_CONSUME_${result.body.code || result.status}`,
      req,
      `HTTP ${result.status}`
    );
  }
  res.status(result.status).json(result.body);
});

async function startServer() {
  if (!IS_PRODUCTION) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
    });

    // HMR is disabled in proxied preview environments; serve a clean zero-WebSocket
    // /@vite/client shim so CSS injection and import.meta.hot stay functional without WS errors.
    app.get('/@vite/client', (_req, res) => {
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache');
      res.send(`
const sheetsMap = new Map();
if (typeof document !== 'undefined') {
  document.querySelectorAll('style[data-vite-dev-id]').forEach((el) => {
    const id = el.getAttribute('data-vite-dev-id');
    if (id) sheetsMap.set(id, el);
  });
}
export function updateStyle(id, content) {
  if (typeof document === 'undefined') return;
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    document.head.appendChild(style);
    sheetsMap.set(id, style);
  } else {
    style.textContent = content;
  }
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style) {
    style.remove();
    sheetsMap.delete(id);
  }
}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}
export function injectQuery(url, queryToInject) {
  if (!url || (url[0] !== '.' && url[0] !== '/')) return url;
  const pathname = url.replace(/[?#].*$/, '');
  const { search, hash } = new URL(url, 'http://vite.dev');
  return pathname + '?' + queryToInject + (search ? '&' + search.slice(1) : '') + (hash || '');
}
export class ErrorOverlay {}
`);
    });

    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    const NO_CACHE_FILES = new Set([
      'index.html',
      'sw.js',
      'registerSW.js',
      'manifest.webmanifest',
      'manifest.json',
      'app-version.json',
    ]);
    app.use(
      express.static(distPath, {
        dotfiles: 'deny',
        setHeaders(res, filePath) {
          const baseName = path.basename(filePath);
          if (NO_CACHE_FILES.has(baseName)) {
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
            res.setHeader('Pragma', 'no-cache');
            res.setHeader('Expires', '0');
          } else if (filePath.includes(`${path.sep}assets${path.sep}`)) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          }
        },
      })
    );
    app.use((_req, res) => {
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.setHeader('Pragma', 'no-cache');
      res.setHeader('Expires', '0');
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

if (process.env.STAGE3_TEST_IMPORT !== '1') {
  startServer();
}
