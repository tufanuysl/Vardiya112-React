import express, { type Request, type Response, type NextFunction } from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';
import nodemailer from 'nodemailer';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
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
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0].trim();
  }
  return req.ip || req.socket?.remoteAddress || 'unknown';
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
  'https://vardiya112.firebaseapp.com',
  'https://vardiya112.web.app',
  'capacitor://localhost',
  'ionic://localhost',
  'http://localhost',
  'https://localhost',
  'http://localhost:3000',
  'http://127.0.0.1:3000',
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
        'Content-Type, Authorization, X-Requested-With'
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

// Tightened payload limit (16 MB max JSON body for high-res A4 roster PNG/PDF exports)
app.use(express.json({ limit: '16mb' }));

// ============================================================================
// 4. SLIDING-WINDOW PER-IP RATE LIMITER
// ============================================================================
interface RateBucket {
  count: number;
  resetAt: number;
}

const rateBuckets = new Map<string, RateBucket>();
const MAX_RATE_BUCKET_KEYS = 5000;

function createRateLimiter(options: {
  windowMs: number;
  maxRequests: number;
  routeLabel: string;
}) {
  return (req: Request, res: Response, next: NextFunction) => {
    const now = Date.now();
    if (rateBuckets.size > MAX_RATE_BUCKET_KEYS) {
      for (const [k, v] of rateBuckets.entries()) {
        if (now > v.resetAt) rateBuckets.delete(k);
      }
    }

    const clientIp = getClientIp(req);
    const key = `${options.routeLabel}:${clientIp}`;
    const existing = rateBuckets.get(key);

    if (!existing || now > existing.resetAt) {
      rateBuckets.set(key, { count: 1, resetAt: now + options.windowMs });
      res.setHeader('X-RateLimit-Limit', String(options.maxRequests));
      res.setHeader('X-RateLimit-Remaining', String(options.maxRequests - 1));
      next();
      return;
    }

    existing.count += 1;
    const remaining = Math.max(0, options.maxRequests - existing.count);
    res.setHeader('X-RateLimit-Limit', String(options.maxRequests));
    res.setHeader('X-RateLimit-Remaining', String(remaining));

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

async function getGooglePublicCerts(): Promise<Record<string, string>> {
  const now = Date.now();
  if (cachedGoogleCerts && now < cachedGoogleCerts.expiresAt) {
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

async function verifyFirebaseIdToken(idToken: string): Promise<{
  uid: string;
  email?: string;
} | null> {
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
  }>(payloadSeg);

  if (!header || !payload) return null;
  if (header.alg !== 'RS256' || !header.kid) return null;

  const nowSec = Math.floor(Date.now() / 1000);
  if (payload.aud !== FIREBASE_PROJECT_ID) return null;
  if (payload.iss !== `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`) return null;
  if (!payload.sub || typeof payload.sub !== 'string' || payload.sub.length > 128) return null;
  if (typeof payload.exp !== 'number' || payload.exp <= nowSec - 30) return null;
  if (typeof payload.iat !== 'number' || payload.iat > nowSec + 300) return null;

  const certs = await getGooglePublicCerts();
  const certPem = certs[header.kid];
  if (!certPem) return null;

  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${headerSeg}.${payloadSeg}`);
  verifier.end();

  const signatureBuf = Buffer.from(signatureSeg, 'base64url');
  const isValid = verifier.verify(certPem, signatureBuf);
  if (!isValid) return null;

  return {
    uid: payload.sub,
    email: payload.email,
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
    next();
  } catch {
    logSecurityEvent('WARN', 'AUTH_VERIFICATION_ERROR', req, 'Token verification failed');
    res.status(401).json({ error: 'Kimlik doğrulaması yapılamadı.' });
  }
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
  'audio/ogg',
  'audio/wav',
  'audio/mpeg',
]);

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

// ============================================================================
// 7. ROUTES
// ============================================================================
app.get('/api/health', (_req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.json({
    ok: true,
    app: 'Vardiya 112',
    environment: IS_PRODUCTION ? 'production' : 'development',
    apiVersion: 1,
    timestamp: new Date().toISOString(),
  });
});

function getGenAIClient() {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) {
    throw new Error('Sunucu yapay zeka anahtarı yapılandırılmamış.');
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

app.post(
  '/api/shift-schedule/analyze',
  aiRateLimiter,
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

      const ai = getGenAIClient();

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

      const response = await ai.models.generateContent({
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
      });

      const rawText = (response.text ?? '{}').trim();
      const parsed = JSON.parse(rawText);
      res.json(parsed);
    } catch (error: unknown) {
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

// Temporary in-memory store for native .ics Calendar downloads/redirects (10-min TTL, max 100 items)
const icsStore = new Map<string, { content: string; filename: string; createdAt: number }>();
const EXPORT_TOKEN_TTL_MS = 10 * 60 * 1000;
const MAX_EXPORT_STORE_ITEMS = 100;

app.post(
  '/api/calendar/ics',
  exportRateLimiter,
  requireFirebaseAuth,
  (req: Request, res: Response) => {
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

    res.json({
      id,
      downloadUrl: `/api/calendar/ics/${id}/${safeFilename}`,
      inlineUrl: `/api/calendar/ics/${id}/${safeFilename}?inline=1`,
    });
  }
);

app.get('/api/calendar/ics/:id/:filename', exportRateLimiter, (req: Request, res: Response) => {
  const id = String(req.params.id || '');
  if (!/^[a-f0-9]{32}$/.test(id)) {
    res.status(400).send('Geçersiz indirme bağlantısı.');
    return;
  }

  const entry = icsStore.get(id);
  if (!entry || Date.now() - entry.createdAt > EXPORT_TOKEN_TTL_MS) {
    icsStore.delete(id);
    res.status(404).send('Takvim dosyası süresi doldu veya bulunamadı.');
    return;
  }

  const isInline = req.query.inline === '1';
  const buf = Buffer.from(entry.content, 'utf-8');

  res.writeHead(200, {
    'Content-Type': 'text/calendar',
    'X-Content-Type-Options': 'nosniff',
    'Content-Disposition': `${isInline ? 'inline' : 'attachment'}; filename="${entry.filename}"`,
    'Content-Length': String(buf.length),
    'Cache-Control': 'no-cache, no-store, must-revalidate',
  });
  res.end(buf);
});

// Temporary in-memory store for Calendar PNG/JPEG/WebP sharing/downloading (10-min TTL, max 100 items)
const imageStore = new Map<
  string,
  { buffer: Buffer; filename: string; mimeType: string; createdAt: number }
>();

app.post(
  '/api/calendar/image',
  exportRateLimiter,
  requireFirebaseAuth,
  (req: Request, res: Response) => {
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

    res.json({
      id,
      downloadUrl: `/api/calendar/image/${id}/${safeFilename}`,
      inlineUrl: `/api/calendar/image/${id}/${safeFilename}?inline=1`,
      shareUrl: `/api/calendar/share/image/${id}/${safeFilename}`,
    });
  }
);

app.get('/api/calendar/image/:id/:filename', exportRateLimiter, (req: Request, res: Response) => {
  const id = String(req.params.id || '');
  if (!/^[a-f0-9]{32}$/.test(id)) {
    res.status(400).send('Geçersiz görsel bağlantısı.');
    return;
  }

  const entry = imageStore.get(id);
  if (!entry || Date.now() - entry.createdAt > EXPORT_TOKEN_TTL_MS) {
    imageStore.delete(id);
    res.status(404).send('Görsel süresi doldu veya bulunamadı.');
    return;
  }

  const isInline = req.query.inline === '1';
  const encodedName = encodeURIComponent(entry.filename);
  res.writeHead(200, {
    'Content-Type': entry.mimeType || 'image/png',
    'X-Content-Type-Options': 'nosniff',
    'Content-Disposition': `${isInline ? 'inline' : 'attachment'}; filename="${entry.filename}"; filename*=UTF-8''${encodedName}`,
    'Content-Length': String(entry.buffer.length),
    'Cache-Control': 'no-cache, no-store, must-revalidate',
  });
  res.end(entry.buffer);
});

// Temporary in-memory store for PDF sharing/downloading on iOS Safari & Android WebView (10-min TTL, max 100 items)
const pdfStore = new Map<string, { buffer: Buffer; filename: string; createdAt: number }>();

app.post(
  '/api/calendar/pdf',
  exportRateLimiter,
  requireFirebaseAuth,
  (req: Request, res: Response) => {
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

    res.json({
      id,
      downloadUrl: `/api/calendar/pdf/${id}/${safeFilename}`,
      inlineUrl: `/api/calendar/pdf/${id}/${safeFilename}?inline=1`,
      shareUrl: `/api/calendar/share/pdf/${id}/${safeFilename}`,
    });
  }
);

app.get('/api/calendar/pdf/:id/:filename', exportRateLimiter, (req: Request, res: Response) => {
  const id = String(req.params.id || '');
  if (!/^[a-f0-9]{32}$/.test(id)) {
    res.status(400).send('Geçersiz PDF bağlantısı.');
    return;
  }

  const entry = pdfStore.get(id);
  if (!entry || Date.now() - entry.createdAt > EXPORT_TOKEN_TTL_MS) {
    pdfStore.delete(id);
    res.status(404).send('PDF bağlantısının süresi doldu veya bulunamadı.');
    return;
  }

  const isInline = req.query.inline === '1';
  const encodedName = encodeURIComponent(entry.filename);
  res.writeHead(200, {
    'Content-Type': 'application/pdf',
    'X-Content-Type-Options': 'nosniff',
    'Content-Disposition': `${isInline ? 'inline' : 'attachment'}; filename="${entry.filename}"; filename*=UTF-8''${encodedName}`,
    'Content-Length': String(entry.buffer.length),
    'Cache-Control': 'no-cache, no-store, must-revalidate',
  });
  res.end(entry.buffer);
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
app.get('/api/calendar/share/:kind/:id/:filename', exportRateLimiter, (req: Request, res: Response) => {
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
    if (!entry || now - entry.createdAt > EXPORT_TOKEN_TTL_MS) {
      imageStore.delete(id);
      res.status(404).send('Dosyanın süresi doldu. Uygulamadan tekrar paylaşın.');
      return;
    }
    fileName = entry.filename;
    mimeType = entry.mimeType || 'image/png';
    sizeBytes = entry.buffer.length;
  } else {
    const entry = pdfStore.get(id);
    if (!entry || now - entry.createdAt > EXPORT_TOKEN_TTL_MS) {
      pdfStore.delete(id);
      res.status(404).send('Dosyanın süresi doldu. Uygulamadan tekrar paylaşın.');
      return;
    }
    fileName = entry.filename;
    mimeType = 'application/pdf';
    sizeBytes = entry.buffer.length;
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

// Server-side Turkish Audio Transcription for Android WebView / Capacitor
app.post(
  '/api/voice/transcribe',
  aiRateLimiter,
  requireFirebaseAuth,
  async (req: Request, res: Response) => {
    try {
      const { mimeType, base64Data } = req.body || {};
      if (typeof base64Data !== 'string' || base64Data.length < 16) {
        res.status(400).json({ error: 'Ses kaydı boş veya geçersiz.' });
        return;
      }

      const rawMime =
        typeof mimeType === 'string' ? mimeType.split(';')[0].trim().toLowerCase() : 'audio/webm';
      if (!ALLOWED_AUDIO_MIMES.has(rawMime)) {
        logSecurityEvent('BLOCK', 'INVALID_AUDIO_MIME', req, `Rejected audio mime=${rawMime}`);
        res.status(400).json({ error: 'Desteklenmeyen ses formatı.' });
        return;
      }

      const cleanBase64 = base64Data.replace(/^data:[^;]+;base64,/, '').trim();
      const audioBuffer = Buffer.from(cleanBase64, 'base64');
      const MAX_AUDIO_BYTES = 6 * 1024 * 1024; // 6 MB
      if (audioBuffer.length === 0 || audioBuffer.length > MAX_AUDIO_BYTES) {
        logSecurityEvent('BLOCK', 'AUDIO_SIZE_EXCEEDED', req, `Audio bytes=${audioBuffer.length}`);
        res.status(400).json({ error: 'Ses kaydı boyutu çok büyük (Maksimum 6 MB).' });
        return;
      }

      const ai = getGenAIClient();

      const response = await ai.models.generateContent({
        model: 'gemini-3.5-transcribe',
        contents: {
          parts: [
            {
              inlineData: {
                mimeType: rawMime,
                data: cleanBase64,
              },
            },
            {
              text: 'Bu Türkçe ses kaydını yazıya dök. Konuşmacı 112 vardiya grubu için personel isimleri (ad soyad) söylüyor olabilir. Yalnızca duyduğun isimleri virgülle ayrılmış düz metin olarak yaz, başka hiçbir açıklama ekleme.',
            },
          ],
        },
      });

      const transcript = (response.text ?? '').trim();
      res.json({ transcript });
    } catch (error: unknown) {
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
// SERVER-CONNECTED IN-APP UPDATE MANIFEST (/api/app-version)
// ============================================================================
const SERVER_BOOT_ISO = new Date().toISOString();
let cachedApkMeta: {
  mtimeMs: number;
  sizeBytes: number;
  sha256Short: string;
  updatedAt: string;
} | null = null;

function resolveCurrentApkInfo(): {
  available: boolean;
  downloadUrl: string;
  sizeBytes: number;
  sha256Short: string;
  updatedAt: string;
} {
  const candidates = [
    path.resolve(__dirname, 'apk-release', 'Vardiya112.apk'),
    path.resolve(__dirname, 'public', 'Vardiya112.apk'),
  ];
  const apkPath = candidates.find((p) => fs.existsSync(p));
  if (!apkPath) {
    return {
      available: false,
      downloadUrl: '/api/apk/download/Vardiya112.apk',
      sizeBytes: 0,
      sha256Short: '',
      updatedAt: '',
    };
  }
  try {
    const stat = fs.statSync(apkPath);
    if (
      !cachedApkMeta ||
      cachedApkMeta.mtimeMs !== stat.mtimeMs ||
      cachedApkMeta.sizeBytes !== stat.size
    ) {
      const hash = crypto.createHash('sha256').update(fs.readFileSync(apkPath)).digest('hex').slice(0, 12);
      cachedApkMeta = {
        mtimeMs: stat.mtimeMs,
        sizeBytes: stat.size,
        sha256Short: hash,
        updatedAt: stat.mtime.toISOString(),
      };
    }
    return {
      available: true,
      downloadUrl: '/api/apk/download/Vardiya112.apk',
      sizeBytes: cachedApkMeta.sizeBytes,
      sha256Short: cachedApkMeta.sha256Short,
      updatedAt: cachedApkMeta.updatedAt,
    };
  } catch {
    return {
      available: false,
      downloadUrl: '/api/apk/download/Vardiya112.apk',
      sizeBytes: 0,
      sha256Short: '',
      updatedAt: '',
    };
  }
}

function readServerAppVersionManifest(): {
  version: string;
  buildId: string;
  builtAt: string;
  releaseTitle: string;
} {
  if (IS_PRODUCTION) {
    const manifestPath = path.resolve(__dirname, 'dist', 'app-version.json');
    try {
      if (fs.existsSync(manifestPath)) {
        const parsed = JSON.parse(fs.readFileSync(manifestPath, 'utf-8')) as Partial<{
          version: string;
          buildId: string;
          builtAt: string;
          releaseTitle: string;
        }>;
        if (parsed.buildId && parsed.version) {
          return {
            version: sanitizePlainText(parsed.version, 24) || 'v3.9.5',
            buildId: sanitizePlainText(parsed.buildId, 48),
            builtAt: sanitizePlainText(parsed.builtAt, 40) || SERVER_BOOT_ISO,
            releaseTitle:
              sanitizePlainText(parsed.releaseTitle, 140) ||
              'Personel Bazlı Ana Sayfa Kartları ve Dünya Nöbet İyileştirmesi',
          };
        }
      }
    } catch {
      // Fallback to boot metadata
    }
  }
  return {
    version: 'v3.9.5',
    buildId: IS_PRODUCTION ? `prod-${SERVER_BOOT_ISO.slice(0, 19).replace(/[^0-9]/g, '')}` : 'dev-live',
    builtAt: SERVER_BOOT_ISO,
    releaseTitle: 'Personel Bazlı Ana Sayfa Kartları ve Dünya Nöbet İyileştirmesi',
  };
}

app.get('/api/app-version', exportRateLimiter, (_req: Request, res: Response) => {
  res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');

  const manifest = readServerAppVersionManifest();
  const apk = resolveCurrentApkInfo();
  res.json({
    ok: true,
    version: manifest.version,
    buildId: manifest.buildId,
    builtAt: manifest.builtAt,
    releaseTitle: manifest.releaseTitle,
    environment: IS_PRODUCTION ? 'production' : 'development',
    apk,
    serverTime: new Date().toISOString(),
  });
});

// ============================================================================
// ANDROID APK DOWNLOAD ENDPOINT (/api/apk/download/Vardiya112.apk & /Vardiya112.apk)
// ============================================================================
function handleApkDownload(_req: Request, res: Response): void {
  const candidates = [
    path.resolve(__dirname, 'apk-release', 'Vardiya112.apk'),
    path.resolve(__dirname, 'public', 'Vardiya112.apk'),
  ];
  const apkPath = candidates.find((p) => fs.existsSync(p));
  if (!apkPath) {
    res.status(404).json({ error: 'APK paketi bulunamadı.' });
    return;
  }
  const stat = fs.statSync(apkPath);
  res.writeHead(200, {
    'Content-Type': 'application/vnd.android.package-archive',
    'X-Content-Type-Options': 'nosniff',
    'Content-Disposition': 'attachment; filename="Vardiya112.apk"',
    'Content-Length': String(stat.size),
    'Cache-Control': 'no-cache, no-store, must-revalidate',
  });
  fs.createReadStream(apkPath).pipe(res);
}

app.get('/api/apk/download', exportRateLimiter, handleApkDownload);
app.get('/api/apk/download/:filename', exportRateLimiter, handleApkDownload);
app.get('/Vardiya112.apk', exportRateLimiter, handleApkDownload);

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

startServer();
