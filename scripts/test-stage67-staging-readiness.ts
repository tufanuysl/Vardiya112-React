/**
 * VARDİYA 112 — AŞAMA 6.7: CLOUD RUN STAGING READINESS, MULTI-INSTANCE & >650 KB GCS SIGNED URL TEST SUITE
 *
 * Strictly local emulator ONLY (`demo-vardiya112`, Firestore 127.0.0.1:8080, Storage 127.0.0.1:9199).
 * NEVER connects to live Firebase (`vardiya112`) and NEVER performs any deploy.
 *
 * Run via:
 *   PATH="/tmp/jre21/bin:$PATH" npx firebase emulators:exec --project demo-vardiya112 --only firestore,storage \
 *     "npx tsx scripts/test-stage67-staging-readiness.ts"
 */

process.env.STAGE3_TEST_IMPORT = '1';
process.env.FIRESTORE_EMULATOR_HOST = process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8080';
process.env.STORAGE_EMULATOR_HOST = process.env.STORAGE_EMULATOR_HOST || 'http://127.0.0.1:9199';
process.env.FIREBASE_PROJECT_ID = 'demo-vardiya112';
process.env.FIREBASE_STORAGE_BUCKET = 'demo-vardiya112.appspot.com';

import { testRules, TEST_ROOT_EMAIL } from './lib-test-rules';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import {
  assertFails,
  initializeTestEnvironment,
  RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { getBytes, ref, uploadBytes } from 'firebase/storage';
import { Timestamp as AdminTimestamp } from 'firebase-admin/firestore';

interface TestResult {
  id: string;
  name: string;
  passed: boolean;
  detail?: string;
}

const results: TestResult[] = [];

async function runCase(id: string, name: string, fn: () => Promise<void>) {
  try {
    await fn();
    results.push({ id, name, passed: true });
    console.log(`  [PASS] ${id}: ${name}`);
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err);
    results.push({ id, name, passed: false, detail });
    console.error(`  [FAIL] ${id}: ${name} -> ${detail}`);
  }
}

function buildValidLargePng(totalBytes: number): Buffer {
  // Valid PNG signature + IHDR chunk header + deterministic payload
  const sig = Buffer.from([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
    0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
  ]);
  const buf = Buffer.alloc(totalBytes, 0x42);
  sig.copy(buf, 0);
  return buf;
}

function buildValidLargePdf(totalBytes: number): Buffer {
  const header = Buffer.from('%PDF-1.4\n% Vardiya 112 Stage 6.7 Large Export Test\n', 'ascii');
  const trailer = Buffer.from('\n%%EOF\n', 'ascii');
  const buf = Buffer.alloc(totalBytes, 0x20);
  header.copy(buf, 0);
  trailer.copy(buf, totalBytes - trailer.length);
  return buf;
}

async function main() {
  console.log('\n====================================================================');
  console.log(' VARDİYA 112 — AŞAMA 6.7: CLOUD RUN STAGING & MULTI-INSTANCE SUITE');
  console.log('====================================================================\n');

  const rootDir = process.cwd();
  const firestoreRules = testRules();
  const storageRules = testRules('storage.rules');

  const testEnv: RulesTestEnvironment = await initializeTestEnvironment({
    projectId: 'demo-vardiya112',
    firestore: {
      rules: firestoreRules,
      host: '127.0.0.1',
      port: 8080,
    },
    storage: {
      rules: storageRules,
      host: '127.0.0.1',
      port: 9199,
    },
  });

  await testEnv.clearFirestore();
  await testEnv.clearStorage();

  const {
    app,
    setServerAdminTestOverrides,
    resolveAuthoritativeAdminFirestore,
    clearEphemeralLocalExportCachesForTests,
    clearLocalRateLimitBucketsForTests,
    createServerInvitationControllerInstance,
  } = await import('../server');

  const adminDb = resolveAuthoritativeAdminFirestore();
  assert.ok(adminDb, 'Admin Firestore must resolve on local demo-vardiya112 emulator');

  // Seed minimal unit & super admin for invitation/storage rules tests
  await adminDb.collection('units').doc('unit-stage67-ankara').set({
    id: 'unit-stage67-ankara',
    name: 'Ankara 112 Staging Test Birimi',
    city: 'ANKARA',
    unitCode: 'ANK112',
    institutionType: 'CAGRI_ALICI',
    ownerUid: 'uid-super-67',
    adminUids: ['uid-super-67'],
    numGroups: 5,
    groupNames: ['1. Grup', '2. Grup', '3. Grup', '4. Grup', '5. Grup'],
    groupMembers: ['Ahmet Yılmaz', 'Mehmet Demir', '', '', ''],
  });
  await adminDb.collection('admins').doc(TEST_ROOT_EMAIL).set({
    email: 'superadmin@vardiya112.test',
    role: 'SUPER_ADMIN',
  });

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  assert.ok(address && typeof address === 'object', 'HTTP test server must bind to an ephemeral port');
  const baseUrl = `http://127.0.0.1:${address.port}`;

  const validToken = 'stage67-valid-firebase-token-0000000000000000000000001';
  const revokedToken = 'stage67-revoked-firebase-token-00000000000000000000002';
  const validAppCheckToken = 'appcheck-valid-cryptographic-token-stage67-00001';
  const forgedAppCheckToken = 'appcheck-forged-long-invalid-token-stage67-99999';

  const defaultOverrides = () => ({
    firestoreProjectId: 'demo-vardiya112',
    verifyIdToken: async (tok: string) => {
      if (tok === validToken) {
        return {
          uid: 'uid-super-67',
          email: 'superadmin@vardiya112.test',
          emailVerified: true,
          rawToken: tok,
        };
      }
      if (tok === revokedToken) {
        return {
          uid: 'uid-revoked-67',
          email: 'revoked@vardiya112.test',
          emailVerified: true,
          rawToken: tok,
        };
      }
      return null;
    },
    checkTokenRevoked: async (uid: string) => uid === 'uid-revoked-67',
    verifyAppCheckToken: async (tok: string) =>
      tok === validAppCheckToken ? { appId: '1:staging:web:stage67' } : null,
    generateContentOverride: async (params: { model: string; contents: unknown }) => {
      const raw = JSON.stringify(params.contents || {});
      if (raw.includes('audio/')) {
        return { text: 'Ahmet Yılmaz nöbet değişimi onaylandı' };
      }
      return {
        text: JSON.stringify({
          documentSummary: 'Ankara 112 AÇM Kasım 2026 Staging Test Çizelgesi',
          confidenceNote: 'Yüksek doğruluk',
          detectedSystem: {
            numGroups: 5,
            is24HourSystem: false,
            dayStart: '09:00',
            dayEnd: '19:00',
            nightStart: '19:00',
            nightEnd: '09:00',
            restHours: 48,
            shiftTransition: 'ALTERNATE',
            shiftPreset: '112_5G',
          },
          detectedGroups: [{ groupIndex: 0, groupName: '1. Grup', members: ['Ahmet Yılmaz'] }],
          referenceCandidates: [
            { date: '2026-11-01', groupIndex: 0, groupName: '1. Grup', shiftType: 'GUNDUZ' },
          ],
          suggestedReference: { date: '2026-11-01', groupIndex: 0, shiftType: 'GUNDUZ' },
        }),
      };
    },
  });

  setServerAdminTestOverrides(defaultOverrides());

  try {
    // ------------------------------------------------------------------------
    // S67-01: Isolated Staging Configuration, Manifest & Zero-Secret Hygiene
    // ------------------------------------------------------------------------
    await runCase('S67-01', 'Isolated vardiya112-staging config, Cloud Run manifest, lifecycle, checklist & zero secrets', async () => {
      // .firebaserc depoya alınmaz (.gitignore); yalnız bu bilgisayarda varsa denetlenir.
      const rcPath = path.join(rootDir, '.firebaserc');
      if (fs.existsSync(rcPath)) {
        const firebaserc = JSON.parse(fs.readFileSync(rcPath, 'utf8'));
        assert.equal(firebaserc.projects?.default, 'vardiya112', '.firebaserc must preserve default project');
        assert.equal(firebaserc.projects?.staging, 'vardiya112-staging', '.firebaserc must define staging alias');
      }

      const cloudRunYaml = fs.readFileSync(path.join(rootDir, 'cloudrun.staging.yaml'), 'utf8');
      assert.match(cloudRunYaml, /minScale:\s*"2"/, 'Cloud Run staging manifest must require minScale >= 2');
      assert.match(cloudRunYaml, /cpu-throttling:\s*"false"/, 'Cloud Run staging manifest must disable CPU throttling');
      assert.match(cloudRunYaml, /FIREBASE_PROJECT_ID[\s\S]*vardiya112-staging/, 'Manifest must target vardiya112-staging');
      assert.match(cloudRunYaml, /ENABLE_FIREBASE_REVOCATION_CHECK[\s\S]*"true"/, 'Revocation check must be enabled in staging');
      assert.match(cloudRunYaml, /ENFORCE_APP_CHECK[\s\S]*"true"/, 'App Check must be enforced in staging');
      assert.match(cloudRunYaml, /USE_GCS_SIGNED_URL_REDIRECT[\s\S]*"true"/, 'GCS Signed URL redirect must be enabled in staging');
      assert.match(cloudRunYaml, /secretKeyRef:[\s\S]*name:\s*GEMINI_API_KEY/, 'GEMINI_API_KEY must come from Secret Manager');
      assert.match(cloudRunYaml, /path:\s*\/api\/health/, 'Startup/liveness probes must target /api/health');
      assert.doesNotMatch(cloudRunYaml, /AIza[0-9A-Za-z_-]{20,}|BEGIN PRIVATE KEY/, 'Zero hardcoded secrets in cloudrun.staging.yaml');

      const lifecycle = JSON.parse(fs.readFileSync(path.join(rootDir, 'storage.lifecycle.staging.json'), 'utf8'));
      const firstRule = lifecycle.lifecycle?.rule?.[0];
      assert.equal(firstRule?.action?.type, 'Delete', 'GCS lifecycle must delete expired ephemeral exports');
      assert.deepEqual(firstRule?.condition?.matchesPrefix, ['ephemeralExports/'], 'GCS lifecycle must target ephemeralExports/ prefix');

      const dockerfile = fs.readFileSync(path.join(rootDir, 'Dockerfile'), 'utf8');
      assert.match(dockerfile, /USER node/, 'Dockerfile must run as non-root node user');
      assert.match(dockerfile, /\/api\/health/, 'Dockerfile must include /api/health HEALTHCHECK');
      assert.doesNotMatch(dockerfile, /ARG\s+GEMINI_API_KEY/i, 'Dockerfile must NEVER accept GEMINI_API_KEY as a build arg');

      const checklist = fs.readFileSync(path.join(rootDir, 'docs/MOBILE_REAL_DEVICE_CHECKLIST.md'), 'utf8');
      assert.match(checklist, /Google Sign-In/i);
      assert.match(checklist, /Mikrofon/i);
      assert.match(checklist, /Signed URL/i);
      assert.match(checklist, /Paylaşım/i);
      assert.match(checklist, /Bildirim/i);
      assert.match(checklist, /HENÜZ FİZİKSEL ANDROID \/ iOS CİHAZLARDA ÇALIŞTIRILMAMIŞTIR/);

      const smokeScript = fs.readFileSync(path.join(rootDir, 'scripts/staging-smoke-check.mjs'), 'utf8');
      assert.match(smokeScript, /vardiya112\.app/, 'Smoke script must guard against running against production host');
    });

    // ------------------------------------------------------------------------
    // S67-02: Real Cryptographic App Check Middleware (No Length-Only Bypass!)
    // ------------------------------------------------------------------------
    await runCase('S67-02', 'App Check enforcement rejects missing, short, and long forged tokens; accepts cryptographically verified token; fails closed without verifier', async () => {
      process.env.ENFORCE_APP_CHECK = 'true';
      try {
        const icsPayload = JSON.stringify({
          icsContent: 'BEGIN:VCALENDAR\r\nVERSION:2.0\r\nEND:VCALENDAR',
          filename: 'appcheck_test.ics',
        });

        // 1. Missing header -> 401 APP_CHECK_REQUIRED
        const rMissing = await fetch(`${baseUrl}/api/calendar/ics`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Requested-With': 'Vardiya112Client',
            Authorization: `Bearer ${validToken}`,
          },
          body: icsPayload,
        });
        assert.equal(rMissing.status, 401);
        const jMissing = (await rMissing.json()) as { code?: string };
        assert.equal(jMissing.code, 'APP_CHECK_REQUIRED');

        // 2. Long forged token (>=20 chars!) -> 401 APP_CHECK_INVALID (proves length-only bypass is closed!)
        const rForged = await fetch(`${baseUrl}/api/calendar/ics`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Requested-With': 'Vardiya112Client',
            Authorization: `Bearer ${validToken}`,
            'X-Firebase-AppCheck': forgedAppCheckToken,
          },
          body: icsPayload,
        });
        assert.equal(rForged.status, 401);
        const jForged = (await rForged.json()) as { code?: string };
        assert.equal(jForged.code, 'APP_CHECK_INVALID');

        // 3. Valid verified App Check token -> 200 OK
        const rValid = await fetch(`${baseUrl}/api/calendar/ics`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Requested-With': 'Vardiya112Client',
            Authorization: `Bearer ${validToken}`,
            'X-Firebase-AppCheck': validAppCheckToken,
          },
          body: icsPayload,
        });
        assert.equal(rValid.status, 200);

        // 4. Fail-closed when ENFORCE_APP_CHECK=true and no verifier/Admin SDK available
        const prevFsHost = process.env.FIRESTORE_EMULATOR_HOST;
        const prevStHost = process.env.STORAGE_EMULATOR_HOST;
        delete process.env.FIRESTORE_EMULATOR_HOST;
        delete process.env.STORAGE_EMULATOR_HOST;
        setServerAdminTestOverrides({ ...defaultOverrides(), verifyAppCheckToken: null });
        try {
          const rUnavailable = await fetch(`${baseUrl}/api/calendar/ics`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'X-Requested-With': 'Vardiya112Client',
              Authorization: `Bearer ${validToken}`,
              'X-Firebase-AppCheck': validAppCheckToken,
            },
            body: icsPayload,
          });
          assert.equal(rUnavailable.status, 503);
          const jUnavail = (await rUnavailable.json()) as { code?: string };
          assert.equal(jUnavail.code, 'APP_CHECK_UNAVAILABLE');
        } finally {
          process.env.FIRESTORE_EMULATOR_HOST = prevFsHost;
          process.env.STORAGE_EMULATOR_HOST = prevStHost;
          setServerAdminTestOverrides(defaultOverrides());
        }
      } finally {
        process.env.ENFORCE_APP_CHECK = 'false';
      }
    });

    // ------------------------------------------------------------------------
    // S67-03: Multi-Instance Distributed Rate Limit (aiRateLimiter) + TTL Timestamp
    // ------------------------------------------------------------------------
    await runCase('S67-03', 'Multi-instance distributed aiRateLimiter shares Firestore securityRateLimits across Instance A -> Instance B and writes real TTL Timestamp expiresAt', async () => {
      // Clean any previous rate-limit buckets so count starts cleanly at 0
      const existingBuckets = await adminDb.collection('securityRateLimits').get();
      for (const d of existingBuckets.docs) {
        await d.ref.delete();
      }
      clearLocalRateLimitBucketsForTests();

      const audioBase64 = Buffer.from('stage67-valid-audio-bytes-payload-for-rate-limit-test').toString('base64');
      const makeVoiceCall = () =>
        fetch(`${baseUrl}/api/voice/transcribe`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Requested-With': 'Vardiya112Client',
            Authorization: `Bearer ${validToken}`,
          },
          body: JSON.stringify({
            base64Data: audioBase64,
            mimeType: 'audio/mp4', // iOS Safari/WKWebView MIME
          }),
        });

      // Instance A sends 6 requests
      for (let i = 0; i < 6; i++) {
        const res = await makeVoiceCall();
        assert.equal(res.status, 200, `Instance A call #${i + 1} should succeed`);
        assert.equal(res.headers.get('x-ratelimit-store'), 'firestore-distributed');
      }

      // Simulate switching to Instance B (wipe all local memory caches)
      clearLocalRateLimitBucketsForTests();

      // Instance B sends 6 more requests (reaching maxRequests=12)
      for (let i = 0; i < 6; i++) {
        const res = await makeVoiceCall();
        assert.equal(res.status, 200, `Instance B call #${i + 7} should succeed`);
      }

      // 13th request on Instance B MUST hit 429 distributed rate limit!
      const blocked = await makeVoiceCall();
      assert.equal(blocked.status, 429, '13th AI request across instances must return 429');
      assert.ok(Number(blocked.headers.get('retry-after')) >= 1, '429 must include Retry-After header');

      // Verify Firestore `securityRateLimits` doc has a REAL Firestore Timestamp `expiresAt` for TTL
      const afterBuckets = await adminDb.collection('securityRateLimits').get();
      const aiDoc = afterBuckets.docs.find((d) => d.id.startsWith('http_ai-endpoint_'));
      assert.ok(aiDoc, 'Distributed rate-limit doc must exist in Firestore');
      const aiData = aiDoc.data();
      assert.ok(aiData.expiresAt instanceof AdminTimestamp, 'securityRateLimits.expiresAt must be a real Firestore Timestamp for TTL');

      // Cleanup bucket so later tests in this suite can call AI endpoints cleanly
      await aiDoc.ref.delete();
      clearLocalRateLimitBucketsForTests();
    });

    // ------------------------------------------------------------------------
    // S67-04: >650 KB PNG & PDF Multi-Instance Export via REAL Storage Emulator
    // ------------------------------------------------------------------------
    await runCase('S67-04', '>650 KB (~720 KB) PNG & PDF exports persist to real Storage Emulator + Firestore pointer and download cleanly on Instance B', async () => {
      const prevRedirect = process.env.USE_GCS_SIGNED_URL_REDIRECT;
      process.env.USE_GCS_SIGNED_URL_REDIRECT = 'false';

      try {
        const largePngBuf = buildValidLargePng(720 * 1024);
        const largePdfBuf = buildValidLargePdf(725 * 1024);

        // Instance A uploads 720 KB PNG
        const pngPost = await fetch(`${baseUrl}/api/calendar/image`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Requested-With': 'Vardiya112Client',
            Authorization: `Bearer ${validToken}`,
          },
          body: JSON.stringify({
            base64Data: `data:image/png;base64,${largePngBuf.toString('base64')}`,
            filename: 'buyuk_nobet_720kb.png',
          }),
        });
        assert.equal(pngPost.status, 200);
        const pngMeta = (await pngPost.json()) as {
          id: string;
          downloadUrl: string;
          shareUrl: string;
          storageBackend: string;
        };
        assert.equal(pngMeta.storageBackend, 'gcs', '>650 KB PNG must use Cloud Storage backend');

        // Instance A uploads 725 KB PDF
        const pdfPost = await fetch(`${baseUrl}/api/calendar/pdf`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Requested-With': 'Vardiya112Client',
            Authorization: `Bearer ${validToken}`,
          },
          body: JSON.stringify({
            base64Data: `data:application/pdf;base64,${largePdfBuf.toString('base64')}`,
            filename: 'buyuk_cizelge_725kb.pdf',
          }),
        });
        assert.equal(pdfPost.status, 200);
        const pdfMeta = (await pdfPost.json()) as {
          id: string;
          downloadUrl: string;
          shareUrl: string;
          storageBackend: string;
        };
        assert.equal(pdfMeta.storageBackend, 'gcs', '>650 KB PDF must use Cloud Storage backend');

        // Verify Firestore doc stores lightweight GCS pointer ONLY (no contentBase64 bloat, real TTL Timestamp)
        const pngDocSnap = await adminDb.collection('ephemeralCalendarExports').doc(pngMeta.id).get();
        assert.equal(pngDocSnap.exists, true);
        const pngDoc = pngDocSnap.data()!;
        assert.equal(pngDoc.storageBackend, 'gcs');
        assert.equal(pngDoc.contentBase64, undefined, 'GCS export doc must NOT store base64 in Firestore');
        assert.match(String(pngDoc.gcsPath), /^ephemeralExports\/image\//);
        assert.ok(pngDoc.expiresAt instanceof AdminTimestamp, 'ephemeralCalendarExports.expiresAt must be a Timestamp');

        // Simulate Instance B cold read (clear ALL local memory export caches!)
        clearEphemeralLocalExportCachesForTests();

        const pngGet = await fetch(`${baseUrl}${pngMeta.downloadUrl}`);
        assert.equal(pngGet.status, 200);
        assert.equal(pngGet.headers.get('content-type'), 'image/png');
        const downloadedPng = Buffer.from(await pngGet.arrayBuffer());
        assert.equal(downloadedPng.length, largePngBuf.length);
        assert.equal(Buffer.compare(downloadedPng, largePngBuf), 0, 'Instance B PNG bytes must match bit-for-bit');

        const pdfGet = await fetch(`${baseUrl}${pdfMeta.downloadUrl}`);
        assert.equal(pdfGet.status, 200);
        assert.equal(pdfGet.headers.get('content-type'), 'application/pdf');
        const downloadedPdf = Buffer.from(await pdfGet.arrayBuffer());
        assert.equal(downloadedPdf.length, largePdfBuf.length);
        assert.equal(Buffer.compare(downloadedPdf, largePdfBuf), 0, 'Instance B PDF bytes must match bit-for-bit');

        // Verify /api/calendar/share handoff page renders cleanly on Instance B without full buffer hit
        const shareRes = await fetch(`${baseUrl}${pdfMeta.shareUrl}`);
        assert.equal(shareRes.status, 200);
        const shareHtml = await shareRes.text();
        assert.match(shareHtml, /buyuk_cizelge_725kb\.pdf/);
        assert.match(shareHtml, /725\.0 KB/);
      } finally {
        if (prevRedirect === undefined) delete process.env.USE_GCS_SIGNED_URL_REDIRECT;
        else process.env.USE_GCS_SIGNED_URL_REDIRECT = prevRedirect;
      }
    });

    // ------------------------------------------------------------------------
    // S67-05: Cloud Storage V4 Signed URL Redirect & Direct Fallback
    // ------------------------------------------------------------------------
    await runCase('S67-05', 'Cloud Storage V4 Signed URL redirect (302) & ?direct=1 streaming work across instances for >650 KB PDF', async () => {
      const prevRedirect = process.env.USE_GCS_SIGNED_URL_REDIRECT;
      process.env.USE_GCS_SIGNED_URL_REDIRECT = 'true';

      const mockBucketStore = new Map<string, Buffer>();
      setServerAdminTestOverrides({
        ...defaultOverrides(),
        storageExportAdapter: {
          async upload({ objectPath, buffer }) {
            mockBucketStore.set(objectPath, buffer);
          },
          async download(objectPath) {
            return mockBucketStore.get(objectPath) || null;
          },
          async getSignedReadUrl({ objectPath, expiresAtMs, inline }) {
            return `https://storage.googleapis.com/vardiya112-staging.firebasestorage.app/${encodeURI(objectPath)}?X-Goog-Algorithm=GOOG4-RSA-SHA256&X-Goog-Expires=${Math.floor((expiresAtMs - Date.now()) / 1000)}&inline=${inline ? '1' : '0'}`;
          },
        },
      });

      try {
        const largePdf = buildValidLargePdf(700 * 1024);
        const postRes = await fetch(`${baseUrl}/api/calendar/pdf`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Requested-With': 'Vardiya112Client',
            Authorization: `Bearer ${validToken}`,
          },
          body: JSON.stringify({
            base64Data: largePdf.toString('base64'),
            filename: 'signed_url_test.pdf',
          }),
        });
        assert.equal(postRes.status, 200);
        const postJson = (await postRes.json()) as {
          downloadUrl: string;
          storageBackend: string;
          signedUrl?: string;
        };
        assert.equal(postJson.storageBackend, 'gcs');
        assert.match(String(postJson.signedUrl || ''), /X-Goog-Algorithm=GOOG4-RSA-SHA256/);

        // Clear local caches -> Instance B serves 302 redirect to V4 Signed URL
        clearEphemeralLocalExportCachesForTests();
        const redirectRes = await fetch(`${baseUrl}${postJson.downloadUrl}`, { redirect: 'manual' });
        assert.equal(redirectRes.status, 302, 'Instance B must return 302 redirect to V4 Signed URL');
        assert.equal(redirectRes.headers.get('x-export-storage'), 'gcs-signed-url');
        assert.match(String(redirectRes.headers.get('location') || ''), /https:\/\/storage\.googleapis\.com\/vardiya112-staging\.firebasestorage\.app\/ephemeralExports\/pdf\//);

        // ?direct=1 streams exact bytes cleanly without redirect
        const directRes = await fetch(`${baseUrl}${postJson.downloadUrl}?direct=1`);
        assert.equal(directRes.status, 200);
        const directBuf = Buffer.from(await directRes.arrayBuffer());
        assert.equal(Buffer.compare(directBuf, largePdf), 0);
      } finally {
        if (prevRedirect === undefined) delete process.env.USE_GCS_SIGNED_URL_REDIRECT;
        else process.env.USE_GCS_SIGNED_URL_REDIRECT = prevRedirect;
        setServerAdminTestOverrides(defaultOverrides());
      }
    });

    // ------------------------------------------------------------------------
    // S67-06: storage.rules Blocks ALL Direct Client Access to /ephemeralExports/**
    // ------------------------------------------------------------------------
    await runCase('S67-06', 'storage.rules blocks unauthenticated, verified personnel, and even Super Admin direct access to /ephemeralExports/**', async () => {
      const dummyBytes = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34]);

      const unauthStorage = testEnv.unauthenticatedContext().storage();
      await assertFails(
        uploadBytes(ref(unauthStorage, 'ephemeralExports/pdf/abc123/test.pdf'), dummyBytes, {
          contentType: 'application/pdf',
        })
      );
      await assertFails(getBytes(ref(unauthStorage, 'ephemeralExports/pdf/abc123/test.pdf')));

      const personnelStorage = testEnv
        .authenticatedContext('uid-pers-67', { email: 'pers67@test.local', email_verified: true })
        .storage();
      await assertFails(
        uploadBytes(ref(personnelStorage, 'ephemeralExports/image/abc123/test.png'), dummyBytes, {
          contentType: 'image/png',
        })
      );
      await assertFails(getBytes(ref(personnelStorage, 'ephemeralExports/image/abc123/test.png')));

      const superAdminStorage = testEnv
        .authenticatedContext('uid-super-67', { email: 'superadmin@vardiya112.test', email_verified: true })
        .storage();
      await assertFails(
        uploadBytes(ref(superAdminStorage, 'ephemeralExports/pdf/abc123/admin.pdf'), dummyBytes, {
          contentType: 'application/pdf',
        })
      );
      await assertFails(getBytes(ref(superAdminStorage, 'ephemeralExports/pdf/abc123/admin.pdf')));
    });

    // ------------------------------------------------------------------------
    // S67-07: /api/health Telemetry, Revoked Token Rejection, Invitation Replay TTL & Stateless AI
    // ------------------------------------------------------------------------
    await runCase('S67-07', '/api/health staging readiness telemetry, revoked token 401, invitation securityReplayNonces TTL Timestamp & stateless multi-instance AI', async () => {
      const healthRes = await fetch(`${baseUrl}/api/health`);
      assert.equal(healthRes.status, 200);
      const healthText = await healthRes.text();
      assert.doesNotMatch(healthText, /GEMINI_API_KEY|AIza/, '/api/health must never leak secrets');
      const health = JSON.parse(healthText) as {
        ok: boolean;
        services: Record<string, unknown>;
      };
      assert.equal(health.ok, true);
      assert.equal(health.services.firestoreAdminReady, true);
      assert.equal(health.services.rateLimitStoreMode, 'firestore-distributed');
      assert.equal(health.services.multiInstanceExportMode, 'firestore-ttl');
      assert.equal(health.services.largeExportStorageMode, 'gcs-stream');
      assert.equal(health.services.storageBucketConfigured, true);

      // Revoked token rejected across AI + Export endpoints
      const revokedAnalyze = await fetch(`${baseUrl}/api/shift-schedule/analyze`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'Vardiya112Client',
          Authorization: `Bearer ${revokedToken}`,
        },
        body: JSON.stringify({ mimeType: 'image/png', base64Data: buildValidLargePng(64).toString('base64') }),
      });
      assert.equal(revokedAnalyze.status, 401);

      const revokedVoice = await fetch(`${baseUrl}/api/voice/transcribe`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'Vardiya112Client',
          Authorization: `Bearer ${revokedToken}`,
        },
        body: JSON.stringify({ audioBase64: Buffer.from('abc1234567890123456789').toString('base64'), mimeType: 'audio/webm' }),
      });
      assert.equal(revokedVoice.status, 401);

      // Multi-instance stateless Gemini schedule analysis & voice transcription (Android webm + iOS m4a)
      const analyzeRes = await fetch(`${baseUrl}/api/shift-schedule/analyze`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'Vardiya112Client',
          Authorization: `Bearer ${validToken}`,
        },
        body: JSON.stringify({
          mimeType: 'application/pdf',
          base64Data: buildValidLargePdf(1024).toString('base64'),
          currentYearMonth: '2026-11',
        }),
      });
      assert.equal(analyzeRes.status, 200);
      const analyzeJson = (await analyzeRes.json()) as { detectedSystem?: { numGroups?: number } };
      assert.equal(analyzeJson.detectedSystem?.numGroups, 5);

      clearLocalRateLimitBucketsForTests();
      const voiceRes = await fetch(`${baseUrl}/api/voice/transcribe`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'Vardiya112Client',
          Authorization: `Bearer ${validToken}`,
        },
        body: JSON.stringify({
          base64Data: Buffer.from('android-webm-sample-audio-bytes-0123456789').toString('base64'),
          mimeType: 'audio/webm',
        }),
      });
      assert.equal(voiceRes.status, 200);
      const voiceJson = (await voiceRes.json()) as { transcript?: string };
      assert.match(String(voiceJson.transcript || ''), /Ahmet Yılmaz/);

      // Multi-instance invitation controller writes real Firestore Timestamp `expiresAt` on securityReplayNonces & securityRateLimits
      const instanceA = createServerInvitationControllerInstance('staging-inst-A');
      const createRes = await instanceA.handleCreatePersonnelInvitation({
        authHeader: `Bearer ${validToken}`,
        clientKey: '198.51.100.67',
        unitId: 'unit-stage67-ankara',
        unitCode: 'ANK112',
        personnelKey: 'ahmet_yilmaz',
        personName: 'Ahmet Yılmaz',
        groupIdx: 0,
        requestNonce: 'stage67-nonce-create-00001',
        adminDb,
      });
      assert.equal(createRes.status, 200, `Invitation create failed: ${JSON.stringify(createRes.body)}`);

      const replaySnap = await adminDb.collection('securityReplayNonces').get();
      assert.ok(replaySnap.docs.length >= 1, 'securityReplayNonces must contain claimed nonce');
      for (const docSnap of replaySnap.docs) {
        assert.ok(
          docSnap.data().expiresAt instanceof AdminTimestamp,
          `securityReplayNonces/${docSnap.id}.expiresAt must be a real Firestore Timestamp for TTL`
        );
      }

      const inviteRateSnap = await adminDb.collection('securityRateLimits').get();
      assert.ok(inviteRateSnap.docs.length >= 1);
      for (const docSnap of inviteRateSnap.docs) {
        assert.ok(
          docSnap.data().expiresAt instanceof AdminTimestamp,
          `securityRateLimits/${docSnap.id}.expiresAt must be a real Firestore Timestamp for TTL`
        );
      }
    });
  } finally {
    setServerAdminTestOverrides(null);
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await testEnv.cleanup();
  }

  const passedCount = results.filter((r) => r.passed).length;
  const failedCount = results.length - passedCount;
  console.log('\n====================================================================');
  console.log(` AŞAMA 6.7 SUMMARY: ${passedCount}/${results.length} PASSED, ${failedCount} FAILED`);
  console.log('====================================================================\n');
  if (failedCount > 0) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error('Stage 6.7 test fatal error:', err);
  process.exit(1);
});
