# Google Play'e çıkış

Play yeni uygulamaları yalnız AAB (Android App Bundle) olarak alır ve Android 16'yı (API 36) hedeflemelerini ister. APK yolu (AI Studio'da **Yönetim > Güncelleme > Android APK**) olduğu gibi kalır; iki yol da aynı `android-shell/` kaynağını kullanır.

## Paketi hazırlamak

1. GitHub'da **Actions > Google Play paketi (AAB) > Run workflow**. Dal `main` kalabilir; sürümü boş bırakırsan kodda yazılı sürüm kullanılır.
2. İş bitince sayfanın altındaki **vardiya112-aab** dosyasını indir, içindeki `.aab` dosyasını çıkar.
3. Google Cloud Shell'de dosyayı yükle (⋮ > Yükle), sonra imzala:

   ```bash
   curl -fsSL https://raw.githubusercontent.com/tufanuysl/Vardiya112-React/main/scripts/sign-aab.sh -o sign-aab.sh
   bash sign-aab.sh Vardiya112-3.9.7-30907.aab
   ```

   İlk çalıştırmada yükleme anahtarı oluşturulur ve bir parola sorulur. `~/.vardiya112-play-yukleme` klasörünü silme, bir kopyasını sakla.
4. `-imzali.aab` dosyasını indir ve Play Console'da **Test > Kapalı test > Yeni sürüm oluştur**'a yükle. Play App Signing'i kabul et; uygulamayı telefonlara Play kendi anahtarıyla imzalar.

Her yeni pakette sürüm kodu (`versionCode`) bir öncekinden büyük olmalı. Kod sürümden türetilir (3.9.7 → 30907), bu yüzden Play'e her yüklemeden önce sürümü artır.

## Play Console'da doldurulacaklar

- **Uygulama erişimi:** Giriş gerektiği için inceleme ekibine bir deneme hesabı.
- **Veri güvenliği:** Ad, e-posta, nöbet ve izin kayıtları, konum (isteğe bağlı), kamera ve mikrofon (isteğe bağlı). Hesap silme bağlantısı da burada istenir: `https://vardiya112.web.app/hesap-sil.html` (PR #64 ile gelir).
- **Gizlilik politikası:** Uygulamadaki KVKK metninin herkese açık bir adresi.
- **İzin beyanları:** `USE_EXACT_ALARM` yalnız çalar saat ve takvim uygulamalarına verilir; nöbet alarmı için gerekçesi yazılmalı. Takvim, konum, kamera ve mikrofon izinleri de veri güvenliği formunda belirtilmeli.
- **Kapalı test:** Kişisel hesaplarda en az 12 kişi 14 gün kesintisiz katılmalı, sonra **Üretime başvur**.

APK kullananlar Play sürümüne geçerken uygulamayı bir kez kaldırıp Play'den kurar, çünkü Play paketi farklı anahtarla imzalanır. Veriler Firestore'da olduğu için kaybolmaz.

## Android 16 değişiklikleri (kabukta)

- Android 15 ve sonrası uygulamayı ekranın tamamına çizer. Kabuk sayfayı durum çubuğu, gezinme çubuğu ve klavye kadar içeride tutar, kenarları sayfanın üst rengiyle boyar.
- Android 16'da geri hareketi `onBackPressed`'e gelmez. Kabuk aynı işi `OnBackInvokedCallback` ile yapar.
- `android-shell/build.sh` artık API 36 hedefler; `prebuilt/` bununla yeniden derlendi, APK da Android 16'yı hedefler.
