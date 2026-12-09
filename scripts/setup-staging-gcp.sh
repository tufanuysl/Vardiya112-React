#!/usr/bin/env bash
# ==============================================================================
# Vardiya 112 — Isolated Staging Provisioning & Preflight Script (Aşama 6.8)
# Target Project: vardiya112-staging ONLY
#
# CRITICAL SAFETY RULES:
# - NEVER targets production `vardiya112`. Refuses execution if project ID does
#   not match `vardiya112-staging` (or explicitly ends with `-staging`).
# - NEVER prints secret values (`GEMINI_API_KEY` etc.).
# - Does NOT deploy Cloud Run unless `--deploy-approved` is explicitly passed.
#
# Usage:
#   bash scripts/setup-staging-gcp.sh --verify-only
#   bash scripts/setup-staging-gcp.sh --provision-prereqs
#   bash scripts/setup-staging-gcp.sh --deploy-approved
# ==============================================================================
set -euo pipefail

STAGING_PROJECT_ID="${STAGING_PROJECT_ID:-vardiya112-staging}"
REGION="${STAGING_REGION:-europe-west1}"
FIRESTORE_DATABASE_ID="${FIREBASE_DATABASE_ID:-(default)}"
STAGING_BUCKET="${STAGING_BUCKET:-${STAGING_PROJECT_ID}.firebasestorage.app}"
SA_NAME="${SA_NAME:-vardiya112-backend-sa}"
SA_EMAIL="${SA_NAME}@${STAGING_PROJECT_ID}.iam.gserviceaccount.com"
AR_REPO="${AR_REPO:-vardiya112}"
IMAGE_URI="${REGION}-docker.pkg.dev/${STAGING_PROJECT_ID}/${AR_REPO}/backend:staging"

MODE="verify-only"
for arg in "$@"; do
  case "$arg" in
    --verify-only) MODE="verify-only" ;;
    --provision-prereqs) MODE="provision-prereqs" ;;
    --deploy-approved) MODE="deploy-approved" ;;
    *)
      echo "HATA: Bilinmeyen parametre: $arg" >&2
      exit 1
      ;;
  esac
done

# Strict anti-production guardrail
if [ "$STAGING_PROJECT_ID" = "vardiya112" ] || [[ "$STAGING_PROJECT_ID" != *"-staging"* ]]; then
  echo "GÜVENLİK ENGELİ: Hedef proje '${STAGING_PROJECT_ID}' izole staging projesi değil! Production engellendi." >&2
  exit 2
fi

for cmd in gcloud firebase node; do
  if ! command -v "$cmd" >/dev/null 2>&1; then
    echo "EKSIK ARAÇ: '$cmd' komutu bu ortamda kurulu değil." >&2
    exit 3
  fi
done

echo "=== Vardiya 112 Staging Kurulum / Kontrol (${STAGING_PROJECT_ID}) | Mod: ${MODE} ==="

ACTIVE_ACCOUNT="$(gcloud auth list --filter=status:ACTIVE --format='value(account)' | head -n 1 || true)"
if [ -z "$ACTIVE_ACCOUNT" ]; then
  echo "HATA: Aktif gcloud oturumu bulunamadı. Önce 'gcloud auth login' çalıştırın." >&2
  exit 4
fi
echo "[OK] Aktif gcloud hesabı: ${ACTIVE_ACCOUNT}"

# 1. Verify project exists & billing/link
gcloud projects describe "${STAGING_PROJECT_ID}" --format='value(projectId,projectNumber,lifecycleState)' >/dev/null
echo "[OK] GCP projesi doğrulandı: ${STAGING_PROJECT_ID}"

if [ "$MODE" = "verify-only" ]; then
  echo "[INFO] --verify-only: Mevcut API, DB, SA, Secret, Storage, TTL ve Artifact Registry durumu kontrol ediliyor..."
  gcloud services list --enabled --project="${STAGING_PROJECT_ID}" --format='value(config.name)'
  gcloud firestore databases describe --database="(default)" --project="${STAGING_PROJECT_ID}" --format='value(name,locationId,type)' || true
  gcloud firestore fields ttls list --project="${STAGING_PROJECT_ID}" --database="(default)" --format='table(name,ttlConfig.state)' || true
  gcloud iam service-accounts describe "${SA_EMAIL}" --project="${STAGING_PROJECT_ID}" --format='value(email)' || true
  gcloud secrets get-iam-policy GEMINI_API_KEY --project="${STAGING_PROJECT_ID}" --format='table(bindings.role,bindings.members)' || true
  gcloud secrets versions list GEMINI_API_KEY --project="${STAGING_PROJECT_ID}" --filter='state=ENABLED' --format='value(name,state)' || true
  gcloud storage buckets describe "gs://${STAGING_BUCKET}" --format='value(name,location,lifecycle)' || true
  gcloud artifacts repositories describe "${AR_REPO}" --location="${REGION}" --project="${STAGING_PROJECT_ID}" --format='value(name,format)' || true
  gcloud run services describe vardiya112-staging --region="${REGION}" --project="${STAGING_PROJECT_ID}" --format='value(status.url)' || true
  exit 0
fi

# 2. Enable required GCP & Firebase APIs
echo "[STEP 2] Gerekli Google Cloud / Firebase API servisleri etkinleştiriliyor..."
gcloud services enable \
  run.googleapis.com \
  artifactregistry.googleapis.com \
  cloudbuild.googleapis.com \
  firestore.googleapis.com \
  firebase.googleapis.com \
  firebasestorage.googleapis.com \
  firebaseappcheck.googleapis.com \
  secretmanager.googleapis.com \
  iam.googleapis.com \
  iamcredentials.googleapis.com \
  storage.googleapis.com \
  --project="${STAGING_PROJECT_ID}"

# Ensure Firestore (default) Native database exists
if ! gcloud firestore databases describe --database="(default)" --project="${STAGING_PROJECT_ID}" >/dev/null 2>&1; then
  echo "[STEP 2] Firestore (default) Native veritabanı oluşturuluyor (${REGION})..."
  gcloud firestore databases create \
    --project="${STAGING_PROJECT_ID}" \
    --database="(default)" \
    --location="${REGION}" \
    --type=firestore-native
else
  echo "[OK] Firestore (default) veritabanı zaten mevcut."
fi

# Ensure Artifact Registry Docker repo exists
if ! gcloud artifacts repositories describe "${AR_REPO}" --location="${REGION}" --project="${STAGING_PROJECT_ID}" >/dev/null 2>&1; then
  echo "[STEP 2] Artifact Registry repository oluşturuluyor (${AR_REPO} @ ${REGION})..."
  gcloud artifacts repositories create "${AR_REPO}" \
    --project="${STAGING_PROJECT_ID}" \
    --repository-format=docker \
    --location="${REGION}" \
    --description="Vardiya 112 Cloud Run Staging Images"
else
  echo "[OK] Artifact Registry repository mevcut: ${AR_REPO}"
fi

# 3. Least-privilege Service Account & IAM
echo "[STEP 3] En az yetkili Service Account ve IAM izinleri yapılandırılıyor..."
if ! gcloud iam service-accounts describe "${SA_EMAIL}" --project="${STAGING_PROJECT_ID}" >/dev/null 2>&1; then
  gcloud iam service-accounts create "${SA_NAME}" \
    --project="${STAGING_PROJECT_ID}" \
    --display-name="Vardiya 112 Cloud Run Staging Backend (Least Privilege)"
fi

for role in roles/datastore.user roles/firebaseauth.viewer; do
  gcloud projects add-iam-policy-binding "${STAGING_PROJECT_ID}" \
    --member="serviceAccount:${SA_EMAIL}" \
    --role="${role}" \
    --quiet >/dev/null
done

# Verify Cloud Storage staging bucket exists before binding bucket-scoped IAM & lifecycle
if ! gcloud storage buckets describe "gs://${STAGING_BUCKET}" >/dev/null 2>&1; then
  ALT_BUCKET="${STAGING_PROJECT_ID}.appspot.com"
  if gcloud storage buckets describe "gs://${ALT_BUCKET}" >/dev/null 2>&1; then
    echo "UYARI: 'gs://${STAGING_BUCKET}' yok, alternatif bucket bulundu: 'gs://${ALT_BUCKET}'." >&2
    echo "Lütfen STAGING_BUCKET='${ALT_BUCKET}' olarak ayarlayın ve cloudrun.staging.yaml ile hizalayın." >&2
  else
    echo "HATA: Firebase Storage bucket ('gs://${STAGING_BUCKET}') henüz oluşturulmamış." >&2
    echo "Firebase Console (${STAGING_PROJECT_ID}) > Storage > Get started ile bucket'ı oluşturun ve tekrar çalıştırın." >&2
  fi
  exit 6
fi

gcloud storage buckets add-iam-policy-binding "gs://${STAGING_BUCKET}" \
  --member="serviceAccount:${SA_EMAIL}" \
  --role="roles/storage.objectAdmin" \
  --quiet >/dev/null

gcloud iam service-accounts add-iam-policy-binding "${SA_EMAIL}" \
  --project="${STAGING_PROJECT_ID}" \
  --member="serviceAccount:${SA_EMAIL}" \
  --role="roles/iam.serviceAccountTokenCreator" \
  --quiet >/dev/null

# 4. Secret Manager GEMINI_API_KEY binding (never writes/prints secret values)
echo "[STEP 4] Secret Manager GEMINI_API_KEY kontrol ediliyor..."
if ! gcloud secrets describe GEMINI_API_KEY --project="${STAGING_PROJECT_ID}" >/dev/null 2>&1; then
  gcloud secrets create GEMINI_API_KEY \
    --project="${STAGING_PROJECT_ID}" \
    --replication-policy="automatic"
  echo "UYARI: GEMINI_API_KEY gizli anahtarı oluşturuldu ancak sürüm değeri henüz eklenmedi."
  echo "Değeri stdin ile ekleyin: printf '%s' \"\$STAGING_GEMINI_KEY\" | gcloud secrets versions add GEMINI_API_KEY --project=${STAGING_PROJECT_ID} --data-file=-"
  exit 5
fi

ENABLED_SECRET_VERSION="$(gcloud secrets versions list GEMINI_API_KEY --project="${STAGING_PROJECT_ID}" --filter='state=ENABLED' --format='value(name)' | head -n 1 || true)"
if [ -z "$ENABLED_SECRET_VERSION" ]; then
  echo "HATA: GEMINI_API_KEY için ENABLED bir sürüm bulunamadı." >&2
  exit 5
fi

gcloud secrets add-iam-policy-binding GEMINI_API_KEY \
  --project="${STAGING_PROJECT_ID}" \
  --member="serviceAccount:${SA_EMAIL}" \
  --role="roles/secretmanager.secretAccessor" \
  --quiet >/dev/null
echo "[OK] GEMINI_API_KEY Secret Manager erişimi en az yetki ile bağlandı."

# 5. Firestore Rules, Indexes, Storage Rules, TTL & GCS Lifecycle (ONLY staging!)
echo "[STEP 5] Firestore Rules, Indexes, Storage Rules (YALNIZCA ${STAGING_PROJECT_ID}) uygulanıyor..."
firebase deploy \
  --project="${STAGING_PROJECT_ID}" \
  --only firestore:rules,firestore:indexes,storage \
  --non-interactive

for cg in securityRateLimits securityReplayNonces ephemeralCalendarExports; do
  if ! ttl_out="$(gcloud firestore fields ttls update expiresAt \
    --project="${STAGING_PROJECT_ID}" \
    --collection-group="${cg}" \
    --enable-ttl \
    --quiet 2>&1)"; then
    if echo "${ttl_out}" | grep -qiE "already|CREATING|ACTIVE"; then
      echo "[OK] TTL zaten aktif/hazırlanıyor: ${cg}.expiresAt"
    else
      echo "HATA: Firestore TTL etkinleştirilemedi (${cg}.expiresAt): ${ttl_out}" >&2
      exit 7
    fi
  else
    echo "[OK] TTL etkinleştirildi: ${cg}.expiresAt"
  fi
done

gcloud storage buckets update "gs://${STAGING_BUCKET}" \
  --lifecycle-file="storage.lifecycle.staging.json" \
  --quiet

# 6. Pre-deploy local validation check
echo "[STEP 6] Deploy öncesi yerel doğrulama çalıştırılıyor..."
node scripts/predeploy-staging-check.mjs

# 7. Stop before Cloud Run deploy unless explicitly approved
if [ "$MODE" != "deploy-approved" ]; then
  echo ""
  echo "=== STAGING ÖN HAZIRLIK TAMAMLANDI ==="
  echo "Cloud Run deploy için onay gereklidir. Onay sonrası staging VITE_FIREBASE_* değişkenleriyle şunu çalıştırın:"
  echo "  bash scripts/setup-staging-gcp.sh --deploy-approved"
  exit 0
fi

# Guard: Staging container dist/ MUST NOT compile against production firebase-applet-config.json!
if [ -f ".env.staging.local" ]; then
  # shellcheck disable=SC1091
  set -a && source .env.staging.local && set +a
fi

: "${VITE_FIREBASE_PROJECT_ID:=${STAGING_PROJECT_ID}}"
if [ "${VITE_FIREBASE_PROJECT_ID}" = "vardiya112" ] || [[ "${VITE_FIREBASE_PROJECT_ID}" != *"-staging"* ]]; then
  echo "GÜVENLİK ENGELİ: VITE_FIREBASE_PROJECT_ID ('${VITE_FIREBASE_PROJECT_ID}') staging değil! dist/ production'a bağlanamaz." >&2
  exit 8
fi

for req_var in VITE_FIREBASE_API_KEY VITE_FIREBASE_AUTH_DOMAIN VITE_FIREBASE_STORAGE_BUCKET VITE_FIREBASE_MESSAGING_SENDER_ID VITE_FIREBASE_APP_ID; do
  if [ -z "${!req_var:-}" ]; then
    echo "HATA: Staging container derlemesi için ${req_var} zorunludur (veya .env.staging.local içinde tanımlayın)." >&2
    echo "Aksi halde dist/ paketi varsayılan firebase-applet-config.json (production vardiya112) ile derlenir!" >&2
    exit 8
  fi
done

CLOUDBUILD_TMP="$(mktemp /tmp/vardiya112-cloudbuild-staging-XXXXXX.yaml)"
trap 'rm -f "${CLOUDBUILD_TMP}"' EXIT
cat > "${CLOUDBUILD_TMP}" <<EOF
steps:
  - name: 'gcr.io/cloud-builders/docker'
    args:
      - 'build'
      - '-t'
      - '${IMAGE_URI}'
      - '--build-arg'
      - 'VITE_APP_ENV=staging'
      - '--build-arg'
      - 'VITE_API_BASE_URL_STAGING=${VITE_API_BASE_URL_STAGING:-}'
      - '--build-arg'
      - 'VITE_FIREBASE_API_KEY=${VITE_FIREBASE_API_KEY}'
      - '--build-arg'
      - 'VITE_FIREBASE_AUTH_DOMAIN=${VITE_FIREBASE_AUTH_DOMAIN}'
      - '--build-arg'
      - 'VITE_FIREBASE_PROJECT_ID=${VITE_FIREBASE_PROJECT_ID}'
      - '--build-arg'
      - 'VITE_FIREBASE_STORAGE_BUCKET=${VITE_FIREBASE_STORAGE_BUCKET}'
      - '--build-arg'
      - 'VITE_FIREBASE_MESSAGING_SENDER_ID=${VITE_FIREBASE_MESSAGING_SENDER_ID}'
      - '--build-arg'
      - 'VITE_FIREBASE_APP_ID=${VITE_FIREBASE_APP_ID}'
      - '--build-arg'
      - 'VITE_FIREBASE_OAUTH_CLIENT_ID=${VITE_FIREBASE_OAUTH_CLIENT_ID:-}'
      - '--build-arg'
      - 'VITE_FIREBASE_DATABASE_ID=${VITE_FIREBASE_DATABASE_ID:-(default)}'
      - '--build-arg'
      - 'VITE_FIREBASE_APPCHECK_RECAPTCHA_KEY=${VITE_FIREBASE_APPCHECK_RECAPTCHA_KEY:-}'
      - '.'
images:
  - '${IMAGE_URI}'
EOF

echo "[STEP 7] Onaylı Cloud Run staging build & deploy başlatılıyor (${IMAGE_URI})..."
gcloud builds submit \
  --project="${STAGING_PROJECT_ID}" \
  --config="${CLOUDBUILD_TMP}" \
  .

gcloud run services replace cloudrun.staging.yaml \
  --project="${STAGING_PROJECT_ID}" \
  --region="${REGION}" \
  --quiet

STAGING_URL="$(gcloud run services describe vardiya112-staging --project="${STAGING_PROJECT_ID}" --region="${REGION}" --format='value(status.url)')"
echo "[OK] Staging Cloud Run servisi yayında: ${STAGING_URL}"
echo "Sonraki adım: node scripts/staging-smoke-check.mjs --base-url \"${STAGING_URL}\""
