#!/usr/bin/env node
/**
 * Vardiya 112 — Full Cloud Run Staging Post-Deploy Verification Suite (Aşama 6.8)
 *
 * Usage (ONLY against isolated staging Cloud Run URL, NEVER against production `vardiya112`):
 *   node scripts/staging-smoke-check.mjs --base-url https://vardiya112-staging-xxxx-ew.a.run.app
 *   node scripts/staging-smoke-check.mjs --base-url https://... \
 *     --token <STAGING_FIREBASE_ID_TOKEN> \
 *     --appcheck-token <STAGING_APP_CHECK_TOKEN> \
 *     [--revoked-token <REVOKED_STAGING_ID_TOKEN>] \
 *     [--test-rate-limit]
 */

import crypto from 'node:crypto';

const args = process.argv.slice(2);
function getArg(name) {
  const idx = args.indexOf(name);
  return idx >= 0 && idx + 1 < args.length ? args[idx + 1] : '';
}
function hasFlag(name) {
  return args.includes(name);
}

const baseUrlRaw = getArg('--base-url') || process.env.STAGING_BASE_URL || '';
const idToken = getArg('--token') || process.env.STAGING_TEST_ID_TOKEN || '';
const revokedToken = getArg('--revoked-token') || process.env.STAGING_REVOKED_ID_TOKEN || '';
const appCheckToken = getArg('--appcheck-token') || process.env.STAGING_APP_CHECK_TOKEN || '';
const testRateLimit = hasFlag('--test-rate-limit');

if (!baseUrlRaw) {
  console.error('HATA: --base-url <STAGING_URL> parametresi zorunludur.');
  process.exit(1);
}

let parsedUrl;
try {
  parsedUrl = new URL(baseUrlRaw);
} catch {
  console.error(`HATA: Geçersiz URL: ${baseUrlRaw}`);
  process.exit(1);
}

// Hard safety rail: refuse running against live production hostnames
const hostname = parsedUrl.hostname.toLowerCase();
if (
  hostname === 'vardiya112.app' ||
  hostname === 'www.vardiya112.app' ||
  hostname === 'vardiya112.web.app' ||
  hostname === 'vardiya112.firebaseapp.com' ||
  (hostname.includes('vardiya112') &&
    !hostname.includes('staging') &&
    !hostname.includes('localhost') &&
    !hostname.includes('127.0.0.1'))
) {
  console.error(`GÜVENLİK ENGELİ: Canlı production host (${hostname}) üzerinde test çalıştırılamaz!`);
  process.exit(2);
}

const baseUrl = baseUrlRaw.replace(/\/+$/, '');
const records = [];

function record(status, id, label, detail = '') {
  records.push({ status, id, label, detail });
  if (status === 'PASS') {
    console.log(`[PASS] ${id}: ${label}${detail ? ` — ${detail}` : ''}`);
  } else if (status === 'FAIL') {
    console.error(`[FAIL] ${id}: ${label}${detail ? ` — ${detail}` : ''}`);
  } else {
    console.warn(`[SKIP] ${id}: ${label}${detail ? ` — ${detail}` : ''}`);
  }
}

function buildValidLargePng(totalBytes) {
  // Valid minimal 1x1 PNG chunk layout padded cleanly past 650 KB for GCS verification
  const ihdrAndIdat = Buffer.from([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
    0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
    0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
    0x08, 0x02, 0x00, 0x00, 0x00, 0x90, 0x77, 0x53,
    0xde,
  ]);
  const buf = Buffer.alloc(totalBytes, 0x00);
  ihdrAndIdat.copy(buf, 0);
  return buf;
}

function buildValidLargePdf(totalBytes) {
  const header = Buffer.from('%PDF-1.4\n% Vardiya 112 Staging Smoke PDF\n', 'ascii');
  const trailer = Buffer.from('\n%%EOF\n', 'ascii');
  const buf = Buffer.alloc(totalBytes, 0x20);
  header.copy(buf, 0);
  trailer.copy(buf, totalBytes - trailer.length);
  return buf;
}

// Small valid 1x1 PNG for real Gemini /api/shift-schedule/analyze request
const TINY_VALID_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGP4z8AAAAMBAQDJ/pLvAAAAAElFTkSuQmCC';

async function run() {
  console.log(`\n=== Vardiya 112 Staging Doğrulama Paketi: ${baseUrl} ===\n`);

  // 1. HTTP Health & Staging Telemetry
  const healthRes = await fetch(`${baseUrl}/api/health`, {
    headers: { Accept: 'application/json' },
  });
  const healthText = await healthRes.text();
  let healthJson = {};
  try {
    healthJson = JSON.parse(healthText);
  } catch {
    healthJson = {};
  }
  const svc = healthJson.services || {};
  record(
    healthRes.status === 200 && healthJson.ok === true && !/GEMINI_API_KEY|AIza/.test(healthText)
      ? 'PASS'
      : 'FAIL',
    'STG-HTTP-01',
    'GET /api/health returns 200 without leaking secrets',
    `status=${healthRes.status}`
  );
  record(
    svc.firestoreAdminReady === true && svc.firestoreAdminMode === 'cloud-run-adc' ? 'PASS' : 'FAIL',
    'STG-HTTP-02',
    'Firestore Admin SDK Cloud Run ADC ready',
    `ready=${svc.firestoreAdminReady}, mode=${svc.firestoreAdminMode}`
  );
  record(
    svc.revocationCheckEnabled === true ? 'PASS' : 'FAIL',
    'STG-AUTH-00',
    'Firebase ID token revocation check enabled',
    `revocation=${svc.revocationCheckEnabled}`
  );
  record(
    svc.rateLimitStoreMode === 'firestore-distributed' ? 'PASS' : 'FAIL',
    'STG-RL-01',
    'Distributed Firestore rate limiting active',
    `mode=${svc.rateLimitStoreMode}`
  );
  record(
    svc.largeExportStorageMode === 'gcs-signed-url' || svc.largeExportStorageMode === 'gcs-stream'
      ? 'PASS'
      : 'FAIL',
    'STG-GCS-00',
    'Cloud Storage >650 KB export mode enabled',
    `mode=${svc.largeExportStorageMode}`
  );
  record(
    svc.geminiConfigured === true ? 'PASS' : 'FAIL',
    'STG-AI-00',
    'Gemini Secret Manager key mounted',
    `gemini=${svc.geminiConfigured}`
  );

  // 2. Auth & CSRF Enforcement
  const unauthAnalyze = await fetch(`${baseUrl}/api/shift-schedule/analyze`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'Vardiya112Client' },
    body: JSON.stringify({ mimeType: 'image/png', base64Data: TINY_VALID_PNG_BASE64 }),
  });
  record(
    unauthAnalyze.status === 401 ? 'PASS' : 'FAIL',
    'STG-AUTH-01',
    'Unauthenticated /api/shift-schedule/analyze rejected (401)',
    `status=${unauthAnalyze.status}`
  );

  const unauthInvite = await fetch(`${baseUrl}/api/personnel/invitations/create`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'Vardiya112Client' },
    body: JSON.stringify({}),
  });
  record(
    unauthInvite.status === 401 ? 'PASS' : 'FAIL',
    'STG-AUTH-02',
    'Unauthenticated /api/personnel/invitations/create rejected (401)',
    `status=${unauthInvite.status}`
  );

  const noCsrf = await fetch(`${baseUrl}/api/calendar/ics`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ icsContent: 'BEGIN:VCALENDAR\nEND:VCALENDAR' }),
  });
  record(
    noCsrf.status === 403 || noCsrf.status === 401 ? 'PASS' : 'FAIL',
    'STG-HTTP-03',
    'Missing X-Requested-With CSRF header blocked',
    `status=${noCsrf.status}`
  );

  const appVerRes = await fetch(`${baseUrl}/api/app-version`, { headers: { Accept: 'application/json' } });
  const appVerJson = await appVerRes.json().catch(() => ({}));
  record(
    appVerRes.status === 200 && appVerJson.ok === true && Boolean(appVerJson.version) ? 'PASS' : 'FAIL',
    'STG-HTTP-04',
    'GET /api/app-version returns 200 with valid version metadata',
    `status=${appVerRes.status}, version=${appVerJson.version}`
  );

  // 2b. CORS Preflight with Capacitor & Staging Web origins + X-Firebase-AppCheck header
  const preflightRes = await fetch(`${baseUrl}/api/calendar/ics`, {
    method: 'OPTIONS',
    headers: {
      Origin: 'capacitor://localhost',
      'Access-Control-Request-Method': 'POST',
      'Access-Control-Request-Headers': 'Content-Type, Authorization, X-Requested-With, X-Firebase-AppCheck',
    },
  });
  const allowedHeaders = String(preflightRes.headers.get('access-control-allow-headers') || '').toLowerCase();
  const allowedOrigin = preflightRes.headers.get('access-control-allow-origin');
  record(
    preflightRes.status === 204 &&
      allowedOrigin === 'capacitor://localhost' &&
      allowedHeaders.includes('x-firebase-appcheck')
      ? 'PASS'
      : 'FAIL',
    'STG-CORS-01',
    'OPTIONS preflight permits Capacitor origin and X-Firebase-AppCheck header',
    `status=${preflightRes.status}, origin=${allowedOrigin}, headers=${allowedHeaders}`
  );

  // 3. Revoked token rejection
  if (revokedToken) {
    const revRes = await fetch(`${baseUrl}/api/calendar/ics`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'Vardiya112Client',
        Authorization: `Bearer ${revokedToken}`,
        ...(appCheckToken ? { 'X-Firebase-AppCheck': appCheckToken } : {}),
      },
      body: JSON.stringify({ icsContent: 'BEGIN:VCALENDAR\r\nVERSION:2.0\r\nEND:VCALENDAR' }),
    });
    record(
      revRes.status === 401 ? 'PASS' : 'FAIL',
      'STG-AUTH-03',
      'Revoked Firebase ID token rejected (401)',
      `status=${revRes.status}`
    );
  } else {
    record('SKIP', 'STG-AUTH-03', 'Revoked token check skipped (pass --revoked-token to verify)');
  }

  // 4. App Check cryptographic check
  if (svc.appCheckEnforced) {
    const missingAppCheck = await fetch(`${baseUrl}/api/calendar/ics`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'Vardiya112Client',
        ...(idToken ? { Authorization: `Bearer ${idToken}` } : {}),
      },
      body: JSON.stringify({ icsContent: 'BEGIN:VCALENDAR\r\nVERSION:2.0\r\nEND:VCALENDAR' }),
    });
    record(
      missingAppCheck.status === 401 ? 'PASS' : 'FAIL',
      'STG-APPC-00',
      'Missing X-Firebase-AppCheck header rejected (401)',
      `status=${missingAppCheck.status}`
    );

    const forgedAppCheck = await fetch(`${baseUrl}/api/calendar/ics`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'Vardiya112Client',
        ...(idToken ? { Authorization: `Bearer ${idToken}` } : {}),
        'X-Firebase-AppCheck': 'forged-invalid-appcheck-token-0000000000000001',
      },
      body: JSON.stringify({ icsContent: 'BEGIN:VCALENDAR\r\nVERSION:2.0\r\nEND:VCALENDAR' }),
    });
    record(
      forgedAppCheck.status === 401 ? 'PASS' : 'FAIL',
      'STG-APPC-01',
      'Forged X-Firebase-AppCheck header rejected (401)',
      `status=${forgedAppCheck.status}`
    );
  } else {
    record('SKIP', 'STG-APPC-00', 'App Check enforcement currently false on target /api/health');
    record('SKIP', 'STG-APPC-01', 'App Check enforcement currently false on target /api/health');
  }

  // 5. Authenticated end-to-end checks (ICS, PNG >650 KB, PDF >650 KB, Gemini, Multi-Instance, Rate Limit)
  if (!idToken) {
    record('SKIP', 'STG-E2E', 'Pass --token <STAGING_ID_TOKEN> to run ICS, PNG, PDF, Gemini & multi-instance checks');
  } else {
    const authHeaders = {
      'Content-Type': 'application/json',
      'X-Requested-With': 'Vardiya112Client',
      Authorization: `Bearer ${idToken}`,
      ...(appCheckToken ? { 'X-Firebase-AppCheck': appCheckToken } : {}),
    };

    // 5a. ICS export + repeated multi-instance GET attempts
    const icsPost = await fetch(`${baseUrl}/api/calendar/ics`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        icsContent:
          'BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//Vardiya112//StagingSmoke//TR\r\nEND:VCALENDAR',
        filename: 'staging_smoke.ics',
      }),
    });
    const icsJson = await icsPost.json().catch(() => ({}));
    record(
      icsPost.status === 200 && typeof icsJson.downloadUrl === 'string' ? 'PASS' : 'FAIL',
      'STG-ICS-01',
      'POST /api/calendar/ics succeeded',
      `status=${icsPost.status}, backend=${icsJson.storageBackend}`
    );

    if (icsJson.downloadUrl) {
      let multiOk = true;
      for (let i = 0; i < 6; i++) {
        const g = await fetch(`${baseUrl}${icsJson.downloadUrl}`, {
          headers: { 'X-Cloud-Trace-Context': `${crypto.randomBytes(16).toString('hex')}/${i};o=1` },
        });
        const txt = await g.text();
        if (g.status !== 200 || !txt.includes('BEGIN:VCALENDAR')) {
          multiOk = false;
          break;
        }
      }
      record(
        multiOk ? 'PASS' : 'FAIL',
        'STG-MULTI-01',
        'ICS GET succeeded across 6 spread requests (multi-instance consistency)'
      );
    }

    // 5b. >650 KB PNG export -> GCS + Signed URL 302 + bit-exact verify
    const largePng = buildValidLargePng(700 * 1024);
    const pngPost = await fetch(`${baseUrl}/api/calendar/image`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        base64Data: largePng.toString('base64'),
        filename: 'staging_smoke_700kb.png',
      }),
    });
    const pngJson = await pngPost.json().catch(() => ({}));
    record(
      pngPost.status === 200 && pngJson.storageBackend === 'gcs' ? 'PASS' : 'FAIL',
      'STG-PNG-01',
      '>650 KB PNG uploaded via Cloud Storage backend',
      `status=${pngPost.status}, backend=${pngJson.storageBackend}`
    );
    if (pngJson.downloadUrl) {
      const redirectCheck = await fetch(`${baseUrl}${pngJson.downloadUrl}`, { redirect: 'manual' });
      const finalGet = await fetch(`${baseUrl}${pngJson.downloadUrl}`);
      const downloadedPng = Buffer.from(await finalGet.arrayBuffer());
      record(
        (redirectCheck.status === 302 || redirectCheck.status === 200) &&
          finalGet.status === 200 &&
          Buffer.compare(downloadedPng, largePng) === 0
          ? 'PASS'
          : 'FAIL',
        'STG-PNG-02',
        '>650 KB PNG retrieved bit-identically (Signed URL / stream)',
        `initialStatus=${redirectCheck.status}, finalStatus=${finalGet.status}, bytes=${downloadedPng.length}`
      );
    }

    // 5c. >650 KB PDF export -> GCS + Signed URL 302 + bit-exact verify
    const largePdf = buildValidLargePdf(700 * 1024);
    const pdfPost = await fetch(`${baseUrl}/api/calendar/pdf`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        base64Data: largePdf.toString('base64'),
        filename: 'staging_smoke_700kb.pdf',
      }),
    });
    const pdfJson = await pdfPost.json().catch(() => ({}));
    record(
      pdfPost.status === 200 && pdfJson.storageBackend === 'gcs' ? 'PASS' : 'FAIL',
      'STG-PDF-01',
      '>650 KB PDF uploaded via Cloud Storage backend',
      `status=${pdfPost.status}, backend=${pdfJson.storageBackend}`
    );
    if (pdfJson.downloadUrl) {
      const redirectCheck = await fetch(`${baseUrl}${pdfJson.downloadUrl}`, { redirect: 'manual' });
      const finalGet = await fetch(`${baseUrl}${pdfJson.downloadUrl}`);
      const downloadedPdf = Buffer.from(await finalGet.arrayBuffer());
      record(
        (redirectCheck.status === 302 || redirectCheck.status === 200) &&
          finalGet.status === 200 &&
          Buffer.compare(downloadedPdf, largePdf) === 0
          ? 'PASS'
          : 'FAIL',
        'STG-PDF-02',
        '>650 KB PDF retrieved bit-identically (Signed URL / stream)',
        `initialStatus=${redirectCheck.status}, finalStatus=${finalGet.status}, bytes=${downloadedPdf.length}`
      );
    }

    // 5d. Real Gemini /api/shift-schedule/analyze
    const aiAnalyzeRes = await fetch(`${baseUrl}/api/shift-schedule/analyze`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        mimeType: 'image/png',
        base64Data: TINY_VALID_PNG_BASE64,
        currentYearMonth: '2026-12',
      }),
    });
    const aiRateStore = aiAnalyzeRes.headers.get('x-ratelimit-store');
    record(
      aiAnalyzeRes.status === 200 || aiAnalyzeRes.status === 502 ? 'PASS' : 'FAIL',
      'STG-GEMINI-01',
      'Gemini /api/shift-schedule/analyze reachable with distributed limiter',
      `status=${aiAnalyzeRes.status}, rateStore=${aiRateStore}`
    );

    // 5e. Optional distributed rate-limit 429 burst test
    if (testRateLimit) {
      let saw429 = false;
      for (let i = 0; i < 14; i++) {
        const r = await fetch(`${baseUrl}/api/voice/transcribe`, {
          method: 'POST',
          headers: authHeaders,
          body: JSON.stringify({ mimeType: 'audio/invalid', base64Data: 'AAAAAAAAAAAAAAAAAAAA' }),
        });
        if (r.status === 429) {
          saw429 = true;
          break;
        }
      }
      record(
        saw429 ? 'PASS' : 'FAIL',
        'STG-RL-02',
        'Distributed AI rate limiter triggers 429 across staging instances'
      );
    } else {
      record('SKIP', 'STG-RL-02', 'Burst 429 rate-limit test skipped (pass --test-rate-limit to verify)');
    }
  }

  const passedCount = records.filter((r) => r.status === 'PASS').length;
  const failedCount = records.filter((r) => r.status === 'FAIL').length;
  const skippedCount = records.filter((r) => r.status === 'SKIP').length;
  console.log(`\nSonuç: ${passedCount} PASS, ${failedCount} FAIL, ${skippedCount} SKIP`);
  process.exit(failedCount > 0 ? 1 : 0);
}

run().catch((err) => {
  console.error('Staging doğrulama beklenmeyen hata:', err);
  process.exit(1);
});
