# Vardiya 112 — Android Release Derleme ve Gerçek Cihaz Güncelleme Doğrulama Rehberi (Aşama 6.9.4)

Bu doküman, Vardiya 112 Android uygulamasının gerçek `./gradlew assembleRelease` derlemesi ve gerçek Android cihaz üzerinde uçtan uca uygulama içi APK güncelleme doğrulaması için adım adım talimatları içerir.

> **Kesin Güvenlik Kuralları**
> - Yalnızca izole **`vardiya112-staging`** Firebase/GCP projesini hedefleyin; canlı **`vardiya112`** projesine bağlanmayın.
> - `applicationId` değerini (`com.tufanuysal.vardiya112`) değiştirmeyin.
> - Mevcut APK imza sertifikası SHA-256 parmak izini (`CED51ECADE425932C0210E328D9224D0816556CA958B1E9C5384958FA3D50AE2`) değiştirmeyin; yeni anahtar üretmeyin.

---

## 1. Geliştirici Ortamı ve Araç Gereksinimleri

Projedeki Gradle yapılandırması (`android/build.gradle`, `android/variables.gradle`, `android/app/capacitor.build.gradle`) aşağıdaki sürümleri gerektirir:

| Bileşen | Gerekli Sürüm / Değer |
| :--- | :--- |
| **JDK** | Java 21 (`JAVA_HOME` JDK 21'i göstermeli) |
| **Android Gradle Plugin (AGP)** | `8.13.0` |
| **Gradle Wrapper** | `8.14.3` (`android/gradlew`) |
| **Android Compile / Target SDK** | API `36` (`compileSdkVersion = 36`, `targetSdkVersion = 36`) |
| **Android Min SDK** | API `24` (Android 7.0+) |
| **Node.js** | `v22+` (`npm run build` ve `npm run cap:sync` için) |
| **Android Build Tools & ADB** | `apksigner`, `zipalign`, `adb` (Android SDK Platform-Tools & Build-Tools 35/36) |

---

## 2. Staging Firebase & Keystore Ön Hazırlığı

### 2.1. `google-services.json` (`vardiya112-staging`)
1. Firebase Console üzerinden **`vardiya112-staging`** projesini açın (canlı `vardiya112` değil).
2. Android uygulaması (`com.tufanuysal.vardiya112`) için **`google-services.json`** dosyasını indirin.
3. Dosyayı `android/app/google-services.json` konumuna kopyalayın (`.gitignore` kapsamında yer alır, depoya commit edilmez).

### 2.2. Mevcut İmza Sertifikasını Korumak (Keystore Dönüşümü)
`scripts/build-apk.mjs` tarafından kullanılan mevcut RSA-2048 X.509 sertifikası (`CED51ECADE425932C0210E328D9224D0816556CA958B1E9C5384958FA3D50AE2`), Android cihazda kurulu eski APK'nın üzerine veri kaybı olmadan güncelleme yapılabilmesi için **birebir aynı** kalmalıdır.

Mevcut `.key` ve `.crt` dosyalarını Gradle'ın okuyabileceği PKCS#12 (`.p12`) keystore'a dönüştürün:

```bash
openssl pkcs12 -export \
  -in apk-release/.signing/vardiya112-release.crt \
  -inkey apk-release/.signing/vardiya112-release.key \
  -out /tmp/vardiya112-release.p12 \
  -name vardiya112
```

Sertifika parmak izinin değişmediğini doğrulayın:

```bash
keytool -list -v -keystore /tmp/vardiya112-release.p12 -storetype PKCS12 -alias vardiya112 | grep -i SHA256
# Beklenen çıktı (iki noktalar hariç):
# CED51ECADE425932C0210E328D9224D0816556CA958B1E9C5384958FA3D50AE2
```

---

## 3. Gerçek Gradle Release APK vs `npm run build:apk` Farkı

| Yöntem | Ne Üretir? | Ne Zaman Kullanılır? |
| :--- | :--- | :--- |
| **`./gradlew assembleRelease`** (Android Studio / Gradle) | Tüm Java sınıflarını (`VardiyaAppUpdatePlugin.java`, `MainActivity.java`), `AndroidManifest.xml`, `file_paths.xml`, native Capacitor eklentilerini ve `assets/www/` paketini sıfırdan derler. | Native Java, Manifest, Gradle bağımlılığı veya izin değiştiğinde **zorunludur** (ör. Aşama 6.9.3 + 6.9.4 güncellemeleri). |
| **`npm run build:apk`** (`scripts/build-apk.mjs`) | Mevcut `apk-release/Vardiya112.apk` içindeki `classes.dex`, `AndroidManifest.xml` ve kaynakları temel alıp sadece `assets/www/` (`dist/`) + `versionCode`/`versionName` günceller ve v1+v2 imzalar. | Native katman güncel olduktan sonra hızlı React/UI web-katmanı APK yayınları için kullanılır. |

> **Önerilen Geçiş Adımı:** Native güncellemeleri (`VardiyaAppUpdatePlugin.java`, `REQUEST_INSTALL_PACKAGES`, `<queries>`) içeren ilk imzalı Gradle release APK'sını üretip doğruladıktan sonra, aynı imzalı APK'yı `apk-release/Vardiya112.apk` tabanı olarak güncelleyebilirsiniz. Böylece sonraki `npm run build:apk` çağrıları da yeni native eklentiyi taşır.

---

## 4. Gerçek Android Release APK Derleme Adımları

1. **Staging Web Paketini Derleyin ve Capacitor'a Aktarın** (env değerlerini `vardiya112-staging` ile doldurun):
   ```bash
   VITE_APP_ENV=staging \
   VITE_FIREBASE_PROJECT_ID=vardiya112-staging \
   VITE_API_BASE_URL_STAGING="https://<staging-cloudrun-url>" \
   npm run build && npm run cap:sync
   ```

2. **İmzalı Release APK Üretin** (`android/app/build.gradle` env/Gradle property destekler):
   ```bash
   cd android
   export VARDIYA_KEYSTORE_FILE="/tmp/vardiya112-release.p12"
   export VARDIYA_KEYSTORE_PASSWORD="<keystore-parolaniz>"
   export VARDIYA_KEY_ALIAS="vardiya112"
   export VARDIYA_KEY_PASSWORD="<keystore-parolaniz>"
   ./gradlew assembleRelease
   ```
   Çıktı yolu: `android/app/build/outputs/apk/release/app-release.apk`

3. **`apksigner` ile İmza ve Sertifika Doğrulaması:**
   ```bash
   apksigner verify --print-certs --verbose android/app/build/outputs/apk/release/app-release.apk
   ```
   Doğrulanması gerekenler:
   - `Verified using v1 scheme (JAR signing): true`
   - `Verified using v2 scheme (APK Signature Scheme v2): true`
   - `Signer #1 certificate SHA-256 digest: ced51ecade425932c0210e328d9224d0816556ca958b1e9c5384958fa3d50ae2`

---

## 5. Gerçek Android Cihaz Doğrulama Kontrol Listesi (USB / ADB)

Ön koşul: `vardiya112-staging` Cloud Run servisi ayakta (`USE_GCS_SIGNED_URL_REDIRECT=true`, GCS bucket `vardiya112-staging.firebasestorage.app`, `roles/iam.serviceAccountTokenCreator` bağlı), telefonda **USB Hata Ayıklama** açık.

### Test A — Eski Sürüm Kurulumu ve Kullanıcı Verisi Hazırlığı
1. Eski release sürümü (`versionCode 30905`, `v3.9.5`) gerçek cihaza kurun:
   ```bash
   adb install -r android/app/build/outputs/apk/release/app-release.apk
   ```
2. Uygulamayı açın, staging hesabıyla oturum açın ve birkaç örnek nöbet/personel kaydı veya not bırakın (`localStorage` + IndexedDB dolu olsun).
3. Kurulu sürümü doğrulayın:
   ```bash
   adb shell dumpsys package com.tufanuysal.vardiya112 | grep -E "versionCode|versionName"
   ```

### Test B — Yeni Sürüm Yayınlama (Staging)
1. `package.json` / sürüm etiketini geçici veya release adayında yükseltin (ör. `v3.9.6` -> `versionCode 30906`), `npm run build && npm run cap:sync && ./gradlew assembleRelease` çalıştırın.
2. Oluşan yeni `app-release.apk` dosyasını Ana Yönetici hesabıyla uygulamadaki "APK Yükle & Yayınla" paneli (veya `/api/app-releases/android/upload`) üzerinden `vardiya112-staging` Cloud Storage'a yükleyin.
3. Cloud Run üzerinde:
   - `/api/app-version?platform=android` yanıtında `versionCode: 30906`, `apk.available: true`, `apk.sha256` (64 hex), `apk.sizeBytes` ve `apk.signingCertSha256` alanlarının geldiğini doğrulayın.
   - GCS Signed URL'nin `302` veya doğrudan HTTPS indirme verdiğini doğrulayın.

### Test C — Uçtan Uca Mutluluk Yolu (Happy Path)
1. Eski sürüm yüklü telefonda uygulamayı açın (veya Ayarlar -> **Güncellemeleri Kontrol Et**'e basın).
2. Güncelleme banner'ında yeni sürüm (`v3.9.6`), sürüm notları, APK boyutu (MB) ve SHA-256 kısa özetinin göründüğünü doğrulayın.
3. **Güncelle** butonuna basın:
   - İndirme ilerleme yüzdesinin gerçek zamanlı arttığını (`%0 -> %100`) doğrulayın.
   - Doğrulama aşamasında SHA-256 + imza sertifikası + `versionCode > installedVersionCode` kontrolünün geçtiğini logcat üzerinden doğrulayın:
     ```bash
     adb logcat -d | grep -iE "VardiyaAppUpdate|FileProvider|apkDownloadProgress"
     ```
4. Android 8+ cihazda ilk kurulumsa **"Bilinmeyen uygulamaları yükle"** izni istenir; **Ayarları Aç** -> izin ver -> uygulamaya geri dönünce otomatik olarak Android sistem paket yükleyicisinin açıldığını doğrulayın.
5. Sistem yükleyicisinde **"Güncelle"** butonuna basın. **Eski uygulamayı kaldırmadan üzerine yazarak** kurulduğunu doğrulayın.
6. Yeni sürümü açın:
   - `adb shell dumpsys package com.tufanuysal.vardiya112 | grep -E "versionCode|versionName"` çıktısı `versionCode=30906` olmalıdır.
   - Banner **"Güncelleme tamamlandı"** durumuna geçmelidir.
   - Önceki oturum (Firebase Auth), nöbetler ve yerel veriler **silinmeden korunmuş** olmalıdır.
   - Eski `.apk` ve `.part` dosyalarının temizlendiğini doğrulayın:
     ```bash
     adb shell run-as com.tufanuysal.vardiya112 ls -la files/updates/
     ```

### Test D — Hata ve Kurtarma Senaryoları
1. **İndirme İptali:** İndirme %30–%60 arasındayken **İptal Et** butonuna basın -> indirme durur, `files/updates/*.part` dosyası silinir, tekrar başlatınca sıfırdan temiz iner.
2. **İzin Reddi:** "Bilinmeyen kaynaklar" iznini vermeden geri dönün -> uygulama indirilmiş APK'yı korur, yeniden indirme yapmaz ve izin uyarısı gösterir.
3. **Sistem Yükleyicisinde İptal:** Sistem kurulum ekranında "İptal"e basın -> uygulama hata/yeniden dene durumu gösterir; **Güncelle / Tekrar Dene** denildiğinde APK yeniden indirilmeden doğrudan sistem yükleyicisi açılır.
4. **Uygulama Kapanması / Cihaz Yeniden Başlatma (Cold Restart):**
   - İndirme ortasında uygulamayı zorla kapatın (`adb shell am force-stop com.tufanuysal.vardiya112`) ve tekrar açın -> `VardiyaAppUpdatePlugin.load()` yarım `.part` dosyasını otomatik temizler.
   - APK indirildikten hemen sonra (sistem yükleyicisi onaylanmadan) uygulamayı zorla kapatın veya cihazı yeniden başlatın -> uygulama açıldığında `verifyExistingApkFile()` diskteki APK'yı yeniden doğrular ve indirme yapmadan doğrudan **"Kuruluma Hazır"** (`ready_to_install`) ekranını sunar.
5. **Bozuk Manifest / Yanlış Sertifika / HTTP URL:** Yanlış sertifikayla imzalanmış bir APK veya eksik SHA-256 içeren manifesto verildiğinde yükleyicinin açılmadığını ve hata mesajının göründüğünü doğrulayın.
6. **Zorunlu Güncelleme (`forceUpdate=true` / `minSupportedVersionCode`):** Banner kapatma/erteleme butonunun gizlendiğini ve uygulamanın zorunlu güncelleme uyarısı verdiğini doğrulayın.
