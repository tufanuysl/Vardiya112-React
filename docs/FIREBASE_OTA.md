# Vardiya 112 uygulama içi güncellemeler

## İlk kurulum

Depodaki hazır 3.9.6 APK, Firestore üzerinden JS ve CSS paketi indirip açacak yükleyiciyi içermiyor. Dağıtıma başlamadan önce mevcut anahtarla imzalanmış 3.9.7 veya daha yeni bir Android sürümünü mevcut uygulamanın üstüne kurun. Uygulamayı kaldırmayın. Cihazda daha yüksek bir sürüm kodu varsa daha yüksek bir kod seçin.

Mevcut APK kabuğu korunuyorsa orijinal imzalama ortamında projenin kökünde çalıştırın.

```sh
npm ci
npm run build
npm run build:apk
```

Bu son komut yerel apk-release/Vardiya112.apk ve sürüm kaydını günceller. Anahtarları ve sertifika sırlarını Git’e eklemeyin. Yeni anahtar üretmeyin. Java, izin, AndroidManifest veya eklenti değişikliklerinde Android Studio ile aynı imzayı kullanarak yeni native paket üretin. Yeni APK'yı önce test cihazında açıp giriş, bağlantı ve sürüm bilgilerini doğrulayın.

Web yönetim ekranı için güncel main sürümünü AI Studio’ya çekin. Üretim Firebase projesinde Firestore kurallarının depodaki appMeta ve appReleasePackages kurallarıyla uyumlu olduğunu kontrol edin. Ana yönetici web hesabı doğrulanmış olmalı.

## Yayın

1. GitHub Actions, main dalına gelen değişiklikleri kontrol eder. Başarılı çalışmada JS ve CSS, ota-candidates dalında bir yayın adayı olur. Özel anahtar veya Firebase servis hesabı gerekmez. Bu dalı yalnızca güvenilir yayıncılar yazabilmeli. Aday dosyaları herkese açık depoda erişilebildiğinden derlemeye kişisel veri veya sır eklemeyin.
2. Web ana yönetici ekranında Uygulama Güncellemeleri bölümünden **GitHub paketini kontrol et** düğmesine basın. Commit kimliğini ve önerilen sürümü kontrol edin. AI Studio değişikliklerini GitHub'a göndermediyseniz bunlar pakete girmez.
3. Personel için kısa bir not yazın. **Firebase ile yayınla** ve ardından **Yayını onayla** düğmelerini kullanın. Güncelleme varsayılan olarak isteğe bağlıdır. **Zorunlu güncelleme** seçilirse eski sürümü kullananlar güncellemeden devam edemez. Son 60 günde görülen 3.9.7 öncesi bir Android cihaz varsa seçenek kapalı kalır, çünkü o cihaz paketi kuramaz ve ekranda kilitlenir. Yeni cihaz izni, eklenti, sunucu, Firestore kuralı veya veri taşıma gerektiren değişiklikleri yalnızca bu yolla yayınlamayın. Sunucu ve kural değişiklikleri ayrıca dağıtılır.
4. GitHub’daki paket Firebase ayarı içermez. Ayarları yayınlayan yönetici paneli ekler. Ayarı olmayan panel yayın yapamaz, ayarı eksik paket cihazda açılmaz ve yerleşik sürüme dönülür. Paket parçalara bölünür. Yönetici uygulaması Firebase kopyasını tekrar indirip doğrular. Son adımda tek işlemle appMeta/release kaydı değiştirilir. Aynı anda başka biri yayın yaptıysa işlemi yeniden başlatın.
5. Bağlı ve oturum açmış kullanıcılar güncelleme uyarısını görür. **İndir ve Güncelle** seçildiğinde paket doğrulanır ve uygulama yeniden açılır. Kapalı uygulamalarda sistem bildirimi gönderilmez. Yeniden açılışta bağlantı kurulur. iOS mağaza dağıtımı bu akıştan ayrıdır.

## Kontrol ve geri dönüş

- Önce deneme cihazlarında ana ekranı, izin taleplerini ve çevrimdışı açılışı kontrol edin. Cihaz listesindeki sürüm, bağlantı kuran cihazın son bildirdiği sürümdür. Yayın işlemi kurulum garantisi vermez.
- Paket indirilemiyorsa oturumu, Firestore erişim izinlerini ve bağlantıyı kontrol edin. GitHub adayını yalnızca web yöneticisi indirir. Cihazlar Firestore paketlerini okur. Trafik ve belge okumalarını Firebase konsolundan takip edin.
- Açılış iki kez tamamlanamazsa sonraki başlatmada cihaz yerleşik sürüme geri döner. Hatalı bir yayını topluca geri almak için GitHub'da hatalı commit’i geri alan yeni bir commit oluşturun. Yeni aday hazır olduğunda daha yüksek sürümle onaylayın. Kurulu sürüm kodunu düşürmeyin.
- GitHub Actions başarısızsa son başarılı aday yeni main için kullanılamaz. Actions kaydını inceleyin, sorunu giderin ve main üzerinde yeniden çalıştırın. Depo politikası ota-candidates dalı için yazmayı engelliyorsa yetkili yayıncı erişimini düzenleyin.
