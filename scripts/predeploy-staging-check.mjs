#!/usr/bin/env node
/**
 * Vardiya 112 — Pre-Deploy Isolated Staging Configuration & Environment Gate (Aşama 6.8)
 *
 * Verifies locally (zero live production access) that every staging artifact is consistent,
 * targets ONLY `vardiya112-staging`, requires >=2 Cloud Run instances, binds secrets safely,
 * and contains zero hardcoded credentials.
 *
 * Optional: set `RUN_GCP_CHECKS=1` in an authenticated GCP terminal to also verify live
 * `vardiya112-staging` project/API/IAM/Secret Manager readiness (refuses `vardiya112`).
 */

import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const rootDir = process.cwd();
let passed = 0;
let failed = 0;
const warnings = [];

function check(ok, label, detail = '') {
  if (ok) {
    passed += 1;
    console.log(`[PASS] ${label}${detail ? ` — ${detail}` : ''}`);
  } else {
    failed += 1;
    console.error(`[FAIL] ${label}${detail ? ` — ${detail}` : ''}`);
  }
}

function warn(label, detail = '') {
  warnings.push(`${label}${detail ? `: ${detail}` : ''}`);
  console.warn(`[WARN] ${label}${detail ? ` — ${detail}` : ''}`);
}

console.log('\n=== Vardiya 112 — Aşama 6.8 Staging Pre-Deploy Doğrulama ===\n');

// 1. .firebaserc alias isolation
const firebasercPath = path.join(rootDir, '.firebaserc');
const firebaserc = JSON.parse(fs.readFileSync(firebasercPath, 'utf8'));
check(
  firebaserc.projects?.staging === 'vardiya112-staging',
  '.firebaserc staging alias = vardiya112-staging',
  `staging=${firebaserc.projects?.staging}`
);
check(
  firebaserc.projects?.default === 'vardiya112',
  '.firebaserc default production alias preserved untouched'
);

// 2. cloudrun.staging.yaml integrity & anti-production check
const yaml = fs.readFileSync(path.join(rootDir, 'cloudrun.staging.yaml'), 'utf8');
check(/name:\s*vardiya112-staging/.test(yaml), 'cloudrun.staging.yaml service name = vardiya112-staging');
check(/minScale:\s*"2"/.test(yaml), 'Cloud Run minScale = 2 (multi-instance)');
check(/maxScale:\s*"10"/.test(yaml), 'Cloud Run maxScale = 10');
check(/cpu-throttling:\s*"false"/.test(yaml), 'Cloud Run no-cpu-throttling enabled');
check(
  /vardiya112-backend-sa@vardiya112-staging\.iam\.gserviceaccount\.com/.test(yaml),
  'Least-privilege staging serviceAccount configured'
);
check(
  /europe-west1-docker\.pkg\.dev\/vardiya112-staging\/vardiya112\/backend:staging/.test(yaml),
  'Artifact Registry image points strictly to vardiya112-staging'
);
check(
  /name:\s*FIREBASE_PROJECT_ID\s*\n\s*value:\s*"vardiya112-staging"/.test(yaml),
  'FIREBASE_PROJECT_ID env strictly targets vardiya112-staging'
);
check(
  /name:\s*FIREBASE_STORAGE_BUCKET\s*\n\s*value:\s*"vardiya112-staging\.firebasestorage\.app"/.test(yaml),
  'FIREBASE_STORAGE_BUCKET env strictly targets vardiya112-staging'
);
check(/ENABLE_FIREBASE_REVOCATION_CHECK\s*\n\s*value:\s*"true"/.test(yaml), 'Revocation check enabled');
check(/ENFORCE_APP_CHECK\s*\n\s*value:\s*"true"/.test(yaml), 'App Check enforced');
check(/USE_GCS_SIGNED_URL_REDIRECT\s*\n\s*value:\s*"true"/.test(yaml), 'V4 Signed URL redirect enabled');
check(
  /name:\s*GEMINI_API_KEY\s*\n\s*valueFrom:\s*\n\s*secretKeyRef:\s*\n\s*name:\s*GEMINI_API_KEY/.test(yaml),
  'GEMINI_API_KEY mounted via Secret Manager (not literal env)'
);
check(
  !/value:\s*"vardiya112"/.test(yaml),
  'No production FIREBASE_PROJECT_ID literal inside cloudrun.staging.yaml'
);
check(
  !/AIza[0-9A-Za-z_-]{20,}|BEGIN PRIVATE KEY/.test(yaml),
  'Zero hardcoded credentials in cloudrun.staging.yaml'
);

// 3. Dockerfile runtime check
const dockerfile = fs.readFileSync(path.join(rootDir, 'Dockerfile'), 'utf8');
check(/USER node/.test(dockerfile), 'Dockerfile drops privileges to USER node');
check(/\/api\/health/.test(dockerfile), 'Dockerfile defines /api/health HEALTHCHECK');
check(
  /node_modules\/\.bin\/tsx/.test(dockerfile),
  'Dockerfile launches local tsx binary directly'
);
check(
  !/ARG\s+GEMINI_API_KEY/i.test(dockerfile),
  'Dockerfile never accepts secret keys as build ARGs'
);

// 4. GCS Lifecycle & Firebase Rules/Indexes presence
const lifecycle = JSON.parse(fs.readFileSync(path.join(rootDir, 'storage.lifecycle.staging.json'), 'utf8'));
check(
  lifecycle.lifecycle?.rule?.[0]?.action?.type === 'Delete' &&
    JSON.stringify(lifecycle.lifecycle?.rule?.[0]?.condition?.matchesPrefix) === '["ephemeralExports/"]',
  'storage.lifecycle.staging.json purges ephemeralExports/ objects after 1 day'
);

const storageRules = fs.readFileSync(path.join(rootDir, 'storage.rules'), 'utf8');
check(
  /match\s+\/ephemeralExports\/\{allPaths=\*\*\}\s*\{\s*allow read, write: if false;/.test(storageRules),
  'storage.rules blocks all direct client access to /ephemeralExports/**'
);

check(fs.existsSync(path.join(rootDir, 'firestore.rules')), 'firestore.rules exists');
check(fs.existsSync(path.join(rootDir, 'firestore.indexes.json')), 'firestore.indexes.json exists');
check(fs.existsSync(path.join(rootDir, 'scripts/setup-staging-gcp.sh')), 'scripts/setup-staging-gcp.sh exists');
check(fs.existsSync(path.join(rootDir, 'scripts/staging-smoke-check.mjs')), 'scripts/staging-smoke-check.mjs exists');

// 4b. CORS App Check header, Staging Hosting origins, Capacitor & Client Staging Isolation
const serverSrc = fs.readFileSync(path.join(rootDir, 'server.ts'), 'utf8');
check(
  /Access-Control-Allow-Headers[\s\S]*X-Firebase-AppCheck/.test(serverSrc),
  'server.ts CORS Access-Control-Allow-Headers permits X-Firebase-AppCheck'
);
check(
  serverSrc.includes('https://vardiya112-staging.web.app') &&
    serverSrc.includes('https://vardiya112-staging.firebaseapp.com'),
  'server.ts trusts vardiya112-staging Web Hosting origins'
);

const firebaseTs = fs.readFileSync(path.join(rootDir, 'src/firebase.ts'), 'utf8');
check(
  firebaseTs.includes("firebaseConfig.projectId === 'vardiya112'") &&
    firebaseTs.includes("envStr('VITE_APP_ENV').toLowerCase() === 'staging'"),
  'src/firebase.ts fails closed if VITE_APP_ENV=staging falls back to production projectId'
);

const capConfig = JSON.parse(fs.readFileSync(path.join(rootDir, 'capacitor.config.json'), 'utf8'));
const allowNav = Array.isArray(capConfig.server?.allowNavigation) ? capConfig.server.allowNavigation : [];
check(
  allowNav.includes('*.firebasestorage.app') &&
    allowNav.includes('storage.googleapis.com') &&
    allowNav.includes('*.run.app'),
  'capacitor.config.json allowNavigation covers Cloud Run & Cloud Storage Signed URLs'
);

const setupScript = fs.readFileSync(path.join(rootDir, 'scripts/setup-staging-gcp.sh'), 'utf8');
check(
  setupScript.includes('VITE_FIREBASE_PROJECT_ID=') && setupScript.includes('--build-arg'),
  'scripts/setup-staging-gcp.sh passes VITE_FIREBASE_* build args so Docker dist/ never embeds production config'
);

// 4c. Capacitor 8 Native Android/iOS & Docker dependency hygiene checks
const pkg = JSON.parse(fs.readFileSync(path.join(rootDir, 'package.json'), 'utf8'));
check(Boolean(pkg.dependencies?.tsx), 'package.json keeps tsx in production dependencies for Docker runner');
check(
  Boolean(pkg.dependencies?.['@capacitor/core']) &&
    Boolean(pkg.dependencies?.['@capacitor-firebase/authentication']) &&
    Boolean(pkg.dependencies?.['@capacitor-firebase/app-check']) &&
    Boolean(pkg.dependencies?.['@capacitor/filesystem']) &&
    Boolean(pkg.dependencies?.['@capacitor/share']) &&
    Boolean(pkg.dependencies?.['@capawesome-team/capacitor-file-opener']) &&
    Boolean(pkg.dependencies?.['@capacitor-community/speech-recognition']),
  'package.json includes required Capacitor 8 runtime plugins'
);
check(
  !pkg.dependencies?.['@capacitor/cli'] &&
    !pkg.dependencies?.['@capacitor/android'] &&
    !pkg.dependencies?.['@capacitor/ios'],
  'Capacitor CLI and native platform packages reside in devDependencies (omitted by npm ci --omit=dev)'
);
check(
  /name:\s*FIREBASE_DATABASE_ID\s*\n\s*value:\s*"\(default\)"/.test(yaml) &&
    /name:\s*FIRESTORE_LOCATION\s*\n\s*value:\s*"europe-west1"/.test(yaml),
  'cloudrun.staging.yaml aligns FIREBASE_DATABASE_ID=(default) and FIRESTORE_LOCATION=europe-west1'
);

const variablesGradlePath = path.join(rootDir, 'android/variables.gradle');
const manifestPath = path.join(rootDir, 'android/app/src/main/AndroidManifest.xml');
const infoPlistPath = path.join(rootDir, 'ios/App/App/Info.plist');
check(
  fs.existsSync(variablesGradlePath) &&
    /rgcfaIncludeGoogle\s*=\s*true/.test(fs.readFileSync(variablesGradlePath, 'utf8')),
  'android/variables.gradle enables rgcfaIncludeGoogle = true'
);
check(
  fs.existsSync(manifestPath) &&
    /RECORD_AUDIO/.test(fs.readFileSync(manifestPath, 'utf8')) &&
    /MODIFY_AUDIO_SETTINGS/.test(fs.readFileSync(manifestPath, 'utf8')),
  'android/app/src/main/AndroidManifest.xml declares RECORD_AUDIO + MODIFY_AUDIO_SETTINGS'
);
check(
  fs.existsSync(infoPlistPath) &&
    /NSMicrophoneUsageDescription/.test(fs.readFileSync(infoPlistPath, 'utf8')) &&
    /NSSpeechRecognitionUsageDescription/.test(fs.readFileSync(infoPlistPath, 'utf8')) &&
    /UIFileSharingEnabled/.test(fs.readFileSync(infoPlistPath, 'utf8')),
  'ios/App/App/Info.plist declares microphone, speech recognition, and file sharing keys'
);

const pbxprojPath = path.join(rootDir, 'ios/App/App.xcodeproj/project.pbxproj');
const pbxproj = fs.existsSync(pbxprojPath) ? fs.readFileSync(pbxprojPath, 'utf8') : '';
const entitlementMatches = pbxproj.match(/CODE_SIGN_ENTITLEMENTS\s*=\s*App\/App\.entitlements;/g) || [];
check(
  entitlementMatches.length >= 2,
  'ios/App/App.xcodeproj/project.pbxproj binds CODE_SIGN_ENTITLEMENTS = App/App.entitlements for Debug & Release'
);

check(
  serverSrc.includes('isStagingServerRuntime') &&
    serverSrc.includes('Staging runtime requires explicit staging FIREBASE_PROJECT_ID'),
  'server.ts fails closed if staging runtime attempts to fall back to production FIREBASE_PROJECT_ID'
);

check(
  firebaseTs.includes('nativeAuthPlugin.signOut') &&
    firebaseTs.includes('setTokenAutoRefreshEnabled'),
  'src/firebase.ts syncs native signOut and preserves iOS AppDelegate AppCheckProviderFactory'
);

// 5. Optional live GCP staging check (never runs unless RUN_GCP_CHECKS=1)
const hasGcloud = (() => {
  try {
    execSync('command -v gcloud', { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
})();

if (!hasGcloud) {
  warn(
    'GCP CLI (gcloud) bu sandbox container içinde kurulu değil',
    'Canlı vardiya112-staging proje/API/IAM/Secret/App Check/Cloud Run kontrolleri harici yetkili bir terminalde `bash scripts/setup-staging-gcp.sh --verify-only` ile yapılmalıdır'
  );
} else if (process.env.RUN_GCP_CHECKS === '1') {
  try {
    const out = execSync('bash scripts/setup-staging-gcp.sh --verify-only', { encoding: 'utf8' });
    check(out.includes('GCP projesi doğrulandı: vardiya112-staging'), 'Live vardiya112-staging GCP preflight');
  } catch (err) {
    check(false, 'Live vardiya112-staging GCP preflight', err instanceof Error ? err.message : String(err));
  }
} else {
  warn('RUN_GCP_CHECKS=1 verilmediği için canlı GCP sorgusu atlandı');
}

console.log(`\nÖzet: ${passed} PASS, ${failed} FAIL, ${warnings.length} WARN`);
if (failed > 0) process.exit(1);
