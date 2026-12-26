# Uygulamanın sabit adresi

Uygulama tarayıcıda ve hafif masaüstünde `https://vardiya112.web.app` adresinden açılır (Firebase Hosting). AI Studio kapalıyken ya da oradaki uygulama gizliyken de çalışır. Veriler Firebase'de durduğu için telefonlarla aynıdır.

## Yayınlama

1. Son güncellemeyi **Yönetim > Güncelleme** sayfasından yayınla. Betik adrese yayındaki sürümü koyar.
2. Google Cloud Shell'de çalıştır, sorunca `YAYINLA` yaz:

   ```bash
   curl -fsSL https://raw.githubusercontent.com/tufanuysl/Vardiya112-React/main/scripts/publish-web.sh -o publish-web.sh && bash publish-web.sh
   ```

Betik yalnız Hosting'i değiştirir. Veri, kurallar ve hesaplar olduğu gibi kalır. Bir eksik varsa (adresten giriş kapalı, paket bozuk) hiçbir şey yayınlamadan nedenini yazar.

Her güncellemede yeniden çalıştırmak gerekmez: adresten açılan uygulama yeni sürümü telefonlar gibi "Güncelle" düğmesiyle alır. Betik arada bir çalıştırılırsa adresi ilk kez açanlar da doğrudan yeni sürümü görür.

Geri almak için: Firebase Console > Hosting > sürüm geçmişi > Geri al.

## Neler AI Studio'da kalır

- APK hazırlamak (AI Studio önizlemesinde **Yönetim > Güncelleme > Android APK**). Ücretsiz Hosting `.apk` dosyası sunmaz; APK uygulamanın içinden, Firestore'daki paketten iner.
- Büyük masaüstü kurulum dosyalarını derlemek.
- Hava durumu, sesle yazma, takvim aboneliği gibi sunucu işlevleri. Sabit adres bunları telefon uygulamasının sunucusundan ister. O sunucu kapalıysa bu işlevler çalışmaz; giriş, çizelge, talepler ve onaylar çalışır.
