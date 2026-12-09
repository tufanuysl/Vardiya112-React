# Vardiya 112 — Cloud Run Staging & Güvenli Geçiş Kılavuzu (Aşama 6.7)

> **KRİTİK GÜVENLİK KURALI:** Bu kılavuz **yalnızca izole STAGING projesi** (`vardiya112-staging`) hazırlığı içindir.
> Gerçek Cloud Run staging doğrulaması ve gerçek Android/iOS cihaz testleri başarıyla tamamlanmadan ve kullanıcı onayı alınmadan canlı `vardiya112` projesine geçiş **NO-GO** durumundadır.

---

## 1. Staging Ortam Mimarisi ve Temel Gereksinimler

| Bileşen | Staging Hedefi (`vardiya112-staging`) | Açıklama |
|---|---|---|
| **İzole Firebase Projesi** | `.firebaserc` → `"staging": "vardiya112-staging"` | Canlı `vardiya112` projesinden tamamen ayrı Firestore, Auth, Storage, App Check ve Secret Manager. |
| **Cloud Run Ölçekleme** | `minScale: 2`, `maxScale: 10`, `no-cpu-throttling` | `cloudrun.staging.yaml` ile en az 2 sıcak instance (Instance A + Instance B) zorunludur. |
| **Dağıtık Rate-Limit & Replay** | Firestore `securityRateLimits`, `securityReplayNonces` (TTL `expiresAt`) | Davetler, AI analiz, ses transkripsiyonu ve export uçları tüm instance'lar arasında Firestore transaction ile ortak kilitlenir. |
| **<=650 KB Takvim Export** | Firestore `ephemeralCalendarExports` (TTL `expiresAt`, 10 dk) | `.ics` ve <=650 KB PNG/PDF export'ları tüm instance'larda anında paylaşılır. |
| **>650 KB Büyük PNG/PDF Export** | Cloud Storage `ephemeralExports/**` + V4 Signed URL (`USE_GCS_SIGNED_URL_REDIRECT=true`) + 1 günlük GCS Lifecycle | 650 KB–10 MB arası PNG/PDF dosyaları Admin SDK ile private bucket'a yazılır; Instance B kısa ömürlü V4 Signed URL (`302`) veya Admin stream ile sunar. Doğrudan istemci erişimi `storage.rules` ile tamamen engellidir. |
| **Kimlik & Revocation Kontrolü** | Firebase Admin Auth `verifyIdToken(token, true)` | `ENABLE_FIREBASE_REVOCATION_CHECK=true` (cold-start ilk istek dahil) ile iptal edilen oturumlar anında `401` ile reddedilir. |
| **App Check Kriptografik Doğrulama** | Firebase Admin `getAppCheck().verifyToken(token)` | `ENFORCE_APP_CHECK=true` iken sahte/eksik `X-Firebase-AppCheck` başlıkları `401 APP_CHECK_INVALID` / `APP_CHECK_REQUIRED`, doğrulayıcı yoksa fail-closed `503` döner. |
| **Proxy & IP Doğrulaması** | `app.set('trust proxy', 1)` + `req.ip` | Sahte `X-Forwarded-For` başlıklarıyla rate-limit atlatılamaz. |
| **Secret & IAM Güvenliği** | Secret Manager (`GEMINI_API_KEY`) + ADC (JSON key **YOK**) | Kaynak kodda veya container imajında hiçbir gizli anahtar bulunmaz. |

---

## 2. İzole Staging Projesi, API Servisleri, Firestore DB ve Least-Privilege IAM Kurulumu

> **Otomasyon:** Tüm Adım 2–5 ön hazırlığı ve deploy öncesi doğrulama, üretim güvenliği korumalı `scripts/setup-staging-gcp.sh --provision-prereqs` ile tek seferde çalıştırılabilir (onaylı Cloud Run deploy için `--deploy-approved`).

```bash
export STAGING_PROJECT_ID="vardiya112-staging"
export STAGING_BUCKET="${STAGING_PROJECT_ID}.firebasestorage.app"
export REGION="europe-west1"
export SA_NAME="vardiya112-backend-sa"
export SA_EMAIL="${SA_NAME}@${STAGING_PROJECT_ID}.iam.gserviceaccount.com"

# 0. Gerekli GCP / Firebase API servislerini etkinleştir & Firestore Native DB / Artifact Registry aç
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

gcloud firestore databases create \
  --project="${STAGING_PROJECT_ID}" \
  --database="(default)" \
  --location="${REGION}" \
  --type=firestore-native

gcloud artifacts repositories create vardiya112 \
  --project="${STAGING_PROJECT_ID}" \
  --repository-format=docker \
  --location="${REGION}" \
  --description="Vardiya 112 Cloud Run Staging Images"

# 1. En az yetkili Service Account oluştur
gcloud iam service-accounts create "${SA_NAME}" \
  --project="${STAGING_PROJECT_ID}" \
  --display-name="Vardiya 112 Cloud Run Staging Backend (Least Privilege)"

# 2. Firestore veri erişimi (davet, rate-limit, replay nonce, ephemeral metadata)
gcloud projects add-iam-policy-binding "${STAGING_PROJECT_ID}" \
  --member="serviceAccount:${SA_EMAIL}" \
  --role="roles/datastore.user"

# 3. Firebase Auth token revocation kontrolü (checkRevoked: true)
gcloud projects add-iam-policy-binding "${STAGING_PROJECT_ID}" \
  --member="serviceAccount:${SA_EMAIL}" \
  --role="roles/firebaseauth.viewer"

# 4. >650 KB Ephemeral Export için YALNIZCA staging bucket'a scoped Storage yazma/okuma yetkisi
gcloud storage buckets add-iam-policy-binding "gs://${STAGING_BUCKET}" \
  --member="serviceAccount:${SA_EMAIL}" \
  --role="roles/storage.objectAdmin"

# 5. JSON key dosyası OLMADAN V4 Signed URL imzalayabilmek için IAM signBlob yetkisi
gcloud iam service-accounts add-iam-policy-binding "${SA_EMAIL}" \
  --project="${STAGING_PROJECT_ID}" \
  --member="serviceAccount:${SA_EMAIL}" \
  --role="roles/iam.serviceAccountTokenCreator"

# 6. Secret Manager erişimi (GEMINI_API_KEY)
gcloud secrets create "GEMINI_API_KEY" \
  --project="${STAGING_PROJECT_ID}" \
  --replication-policy="automatic"

# Not: Değeri terminal geçmişine yazmadan stdin ile yükleyin:
# printf '%s' "$STAGING_GEMINI_KEY" | gcloud secrets versions add GEMINI_API_KEY --project="${STAGING_PROJECT_ID}" --data-file=-

gcloud secrets add-iam-policy-binding "GEMINI_API_KEY" \
  --project="${STAGING_PROJECT_ID}" \
  --member="serviceAccount:${SA_EMAIL}" \
  --role="roles/secretmanager.secretAccessor"
```

---

## 3. Firestore Rules, Indexes, Storage Rules, Firestore TTL ve GCS Lifecycle

> **UYARI:** Aşağıdaki komutları çalıştırmadan önce aktif projenin `vardiya112-staging` olduğunu `firebase use staging` ile doğrulayın. Canlı `vardiya112` üzerinde kullanıcı onayı olmadan çalıştırmayın.

```bash
# 1. Staging alias'ına geç ve doğrula
firebase use staging

# 2. Firestore Rules, Composite Indexes ve Storage Rules dağıt (YALNIZCA staging)
firebase deploy \
  --project="${STAGING_PROJECT_ID}" \
  --only firestore:rules,firestore:indexes,storage

# 3. Firestore TTL politikalarını etkinleştir (tüm 3 koleksiyon gerçek Timestamp `expiresAt` yazar)
gcloud firestore fields ttls update expiresAt \
  --project="${STAGING_PROJECT_ID}" \
  --collection-group="securityRateLimits" \
  --enable-ttl

gcloud firestore fields ttls update expiresAt \
  --project="${STAGING_PROJECT_ID}" \
  --collection-group="securityReplayNonces" \
  --enable-ttl

gcloud firestore fields ttls update expiresAt \
  --project="${STAGING_PROJECT_ID}" \
  --collection-group="ephemeralCalendarExports" \
  --enable-ttl

# 4. Cloud Storage >650 KB ephemeralExports/ için 1 günlük otomatik silme (Lifecycle) politikası
gcloud storage buckets update "gs://${STAGING_BUCKET}" \
  --lifecycle-file="storage.lifecycle.staging.json"
```

---

## 4. App Check Kurulumu (Staging)

1. Firebase Console (`vardiya112-staging`) → **App Check**:
   - **Web:** reCAPTCHA Enterprise sağlayıcısını etkinleştirin ve site anahtarını build-time `VITE_FIREBASE_APPCHECK_RECAPTCHA_KEY` değişkenine atayın.
   - **Android:** Play Integrity sağlayıcısını (staging SHA-256 sertifikası ile) etkinleştirin.
   - **iOS:** App Attest sağlayıcısını (Apple Team ID & Bundle ID ile) etkinleştirin.
2. Staging istemci build'inde `VITE_APP_ENV=staging` ve `VITE_FIREBASE_*` değişkenleriyle `vardiya112-staging` web uygulaması yapılandırmasını verin (`firebase-applet-config.json` canlı varsayılanını bozmadan override edilir).
3. İlk smoke test sırasında geçici olarak `ENFORCE_APP_CHECK=false` ile sağlık kontrolü yapılabilir; ancak staging doğrulama kapısından geçmek için `ENFORCE_APP_CHECK=true` zorunludur.

---

## 5. Cloud Run Staging Dağıtımı (Onay Gerektirir — Otomatik Çalıştırılmaz)

Deploy öncesi her iki doğrulama kapısı geçilmelidir:
```bash
node scripts/predeploy-staging-check.mjs
RUN_GCP_CHECKS=1 node scripts/predeploy-staging-check.mjs
```

### Seçenek A: Onaylı Kurulum Scripti (`scripts/setup-staging-gcp.sh` — Önerilen)
> **ÖNEMLİ:** Docker derlemesi `dist/` paketini `VITE_FIREBASE_*` değişkenleriyle oluşturur. Bu değişkenler verilmezse `firebase-applet-config.json` (canlı `vardiya112`) gömülür! `setup-staging-gcp.sh --deploy-approved` bu değişkenleri zorunlu kılar ve Cloud Build `--build-arg` ile geçirir.
```bash
# .env.staging.local veya mevcut terminalde staging web SDK değişkenlerini ayarlayın:
# VITE_FIREBASE_API_KEY, VITE_FIREBASE_AUTH_DOMAIN, VITE_FIREBASE_PROJECT_ID=vardiya112-staging,
# VITE_FIREBASE_STORAGE_BUCKET, VITE_FIREBASE_MESSAGING_SENDER_ID, VITE_FIREBASE_APP_ID, VITE_FIREBASE_APPCHECK_RECAPTCHA_KEY
bash scripts/setup-staging-gcp.sh --deploy-approved
```

### Seçenek B: Manuel Deklaratif Manifest (`cloudrun.staging.yaml`)
```bash
# Uyarı: `gcloud builds submit --tag` tek başına Dockerfile ARG geçmediği için
# Cloud Build YAML veya docker build --build-arg VITE_FIREBASE_PROJECT_ID=vardiya112-staging kullanın.
gcloud run services replace cloudrun.staging.yaml \
  --project="${STAGING_PROJECT_ID}" \
  --region="${REGION}"
```

---

## 6. Dağıtım Sonrası Staging Doğrulama Kapısı (Production Öncesi Zorunlu)

```bash
# Otomatik temel staging smoke-check (canlı production hostlarını reddeder)
node scripts/staging-smoke-check.mjs \
  --base-url "https://vardiya112-staging-XXXX-ew.a.run.app" \
  --token "<STAGING_FIREBASE_ID_TOKEN>" \
  --appcheck-token "<STAGING_APP_CHECK_TOKEN>"
```

1. **Sağlık & Mod Doğrulaması (`GET /api/health`):**
   - `ok: true`, `environment: "production"`, `services.geminiConfigured: true`
   - `services.firestoreAdminReady: true`, `services.firestoreAdminMode: "cloud-run-adc"`
   - `services.revocationCheckEnabled: true`, `services.appCheckEnforced: true`
   - `services.rateLimitStoreMode: "firestore-distributed"`
   - `services.multiInstanceExportMode: "firestore-ttl"`
   - `services.largeExportStorageMode: "gcs-signed-url"`
2. **Gerçek Token Revocation (`checkRevoked: true`):**
   - Staging test kullanıcısı için `revokeRefreshTokens(uid)` çalıştırıldıktan sonra eski ID token'ı tüm korumalı uçlarda anında `401` dönmelidir (cold-start ilk istek dahil).
3. **Gerçek Çoklu Instance (`min-instances=2`) Testleri:**
   - Davet oluşturma (Instance A) + eşzamanlı 2 tüketim denemesi (Instance B) → tam 1 başarı, 1 `409`.
   - `POST /api/calendar/ics` (Instance A) → `GET` (Instance B) → `200 text/calendar`.
   - **>650 KB (~1–2 MB) PNG ve PDF Export:** `POST /api/calendar/image|pdf` (Instance A) → `storageBackend: "gcs"` + `GET` (Instance B) → `302` V4 Signed URL yönlendirmesi ile dosyanın eksiksiz inmesi.
   - `aiRateLimiter` ve `exportRateLimiter` dağıtık `429` tutarlılığı.
4. **Gerçek Gemini & Ses Transkripsiyonu:**
   - `/api/shift-schedule/analyze` (gerçek 112 AÇM PDF + PNG çizelge) → geçerli şema uyumlu JSON.
   - `/api/voice/transcribe` (Android `audio/webm` + iOS `audio/mp4` / `audio/x-m4a`) → Türkçe metin çıktısı.
5. **Canlı Veri Geçişi Öncesi Dry-Run & Rollback Planı:**
   - `exportFullFirestoreBackup` (Schema v2 + SHA-256) ile tam yedek alınmadan hiçbir canlı değişiklik yapılmaz.
   - Salt-okunur `scripts/stage5-migration-dry-run.ts` ile tüm `CONFLICT` / `NEEDS_MANUAL_REVIEW` kayıtları raporlanır; otomatik silme veya otomatik `VERIFIED` yapılmaz.
6. **Gerçek Cihaz Testleri:**
   - `docs/MOBILE_REAL_DEVICE_CHECKLIST.md` dosyasındaki tüm zorunlu Android ve iOS maddeleri fiziksel cihazlarda PASS olmalıdır.
