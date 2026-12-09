# Vardiya 112 — Android & iOS Gerçek Cihaz Test Kontrol Listesi (Aşama 6.7)

> **DURUM BİLDİRİMİ:** Bu listedeki testler **HENÜZ FİZİKSEL ANDROID / iOS CİHAZLARDA ÇALIŞTIRILMAMIŞTIR (`BEKLEMEDE`)**.
> Yerel emülatör/birim testleri yalnızca sunucu ve web mantığını doğrular; canlıya geçiş (GO) kararı için aşağıdaki zorunlu maddelerin tamamı gerçek staging ortamına (`vardiya112-staging`) bağlı fiziksel Android ve iOS cihazlarda doğrulamadan geçmelidir.

---

## 0. Test Ortamı Ön Koşulları

| Parametre | Değer / Gereksinim | Durum |
|---|---|---|
| **Hedef Backend** | İzole Cloud Run Staging (`vardiya112-staging`, `min-instances=2`, `ENFORCE_APP_CHECK=true`) | [ ] Beklemede |
| **Android Test Cihazı** | Fiziksel Android 13 / 14 / 15 cihaz (Google Play Services güncel, Chrome güncel + Staging Capacitor APK) | [ ] Beklemede |
| **iOS Test Cihazı** | Fiziksel iPhone iOS 17 / 18 cihaz (Safari + Staging Capacitor WKWebView / TestFlight build) | [ ] Beklemede |
| **Test Hesapları** | Staging projesinde 1 Süper Yönetici, 1 Grup Yöneticisi, 1 Doğrulanmış Personel, 1 Doğrulanmamış Hesap | [ ] Beklemede |

---

## 1. Google Sign-In, Oturum Kalıcılığı ve Token İptali (Revocation)

| ID | Senaryo | Android (Chrome + APK) | iOS (Safari + WKWebView) | Beklenen Sonuç |
|---|---|---|---|---|
| **MOB-AUTH-01** | Google ile ilk giriş | [ ] Test Edilmedi | [ ] Test Edilmedi | Android'de `@capacitor-firebase/authentication` / Chrome Custom Tabs, iOS'ta `ASWebAuthenticationSession` (WKWebView popup blokajı olmadan) ile sorunsuz giriş. |
| **MOB-AUTH-02** | Uygulamayı kapatıp yeniden açma (Cold Restart) | [ ] Test Edilmedi | [ ] Test Edilmedi | `indexedDBLocalPersistence` / `browserLocalPersistence` ile oturum korunur, tekrar giriş ekranına atmaz. |
| **MOB-AUTH-03** | Google giriş penceresini kullanıcı iptali | [ ] Test Edilmedi | [ ] Test Edilmedi | İngilizce SDK hatası değil, anlaşılır Türkçe uyarı gösterilir; tekrar denenebilir. |
| **MOB-AUTH-04** | Doğrulanmamış (`email_verified=false`) e-posta ile davet tüketme | [ ] Test Edilmedi | [ ] Test Edilmedi | Sunucu `403` ile reddeder; kullanıcıya e-posta doğrulama uyarısı gösterilir. |
| **MOB-AUTH-05** | Sunucuda `revokeRefreshTokens` sonrası API çağrısı | [ ] Test Edilmedi | [ ] Test Edilmedi | `ENABLE_FIREBASE_REVOCATION_CHECK=true` devredeyken ilk istekte `401` döner, oturum temizlenir. |
| **MOB-AUTH-06** | App Check doğrulaması | [ ] Test Edilmedi | [ ] Test Edilmedi | Android (Play Integrity) ve iOS (App Attest) geçerli `X-Firebase-AppCheck` üretir; sahte/eksik başlık `401 APP_CHECK_INVALID` alır. |

---

## 2. Mikrofon ve Ses Transkripsiyonu (`/api/voice/transcribe`)

| ID | Senaryo | Android (Chrome + APK) | iOS (Safari + WKWebView) | Beklenen Sonuç |
|---|---|---|---|---|
| **MOB-MIC-01** | İlk mikrofon izni istemi (`RECORD_AUDIO` / `NSMicrophoneUsageDescription`) | [ ] Test Edilmedi | [ ] Test Edilmedi | OS izin diyaloğu açılır; izin verildiğinde kayıt başlar ve süre göstergesi ilerler. |
| **MOB-MIC-02** | İzin reddedildiğinde / kalıcı reddedildiğinde hata yönetimi | [ ] Test Edilmedi | [ ] Test Edilmedi | Uygulama çökmez; kullanıcıyı cihaz ayarlarına yönlendiren Türkçe mesaj gösterilir. |
| **MOB-MIC-03** | Türkçe personel adı / nöbet notu dikte testi (5–10 sn) | [ ] Test Edilmedi | [ ] Test Edilmedi | Android `audio/webm`, iOS `audio/mp4` / `audio/x-m4a` gönderir; `/api/voice/transcribe` `200` ile doğru Türkçe metin döner (ç, ğ, ı, İ, ö, ş, ü korunur). |
| **MOB-MIC-04** | Arka plana alma / telefon çağrısı kesintisi sırasında kayıt | [ ] Test Edilmedi | [ ] Test Edilmedi | `MediaRecorder` güvenli durur, mikrofon kaynağı serbest bırakılır (kırmızı/yeşil gösterge söner). |
| **MOB-MIC-05** | Çevrimdışı iken transkripsiyon denemesi | [ ] Test Edilmedi | [ ] Test Edilmedi | Anında çevrimdışı uyarısı (`OFFLINE`) verilir, sonsuz yükleme ekranında takılmaz. |

---

## 3. Dosya Yükleme, İndirme ve >650 KB Cloud Storage Signed URL

| ID | Senaryo | Android (Chrome + APK) | iOS (Safari + WKWebView) | Beklenen Sonuç |
|---|---|---|---|---|
| **MOB-FILE-01** | Kamera / Galeri'den nöbet çizelgesi PNG/JPEG yükleme (`/api/shift-schedule/analyze`) | [ ] Test Edilmedi | [ ] Test Edilmedi | `camera` / `photos` izni çalışır, analiz sonucu şema uyumlu olarak ekrana gelir. |
| **MOB-FILE-02** | Dosya seçiciden nöbet çizelgesi PDF yükleme (1–5 MB) | [ ] Test Edilmedi | [ ] Test Edilmedi | Magic-byte kontrolü geçer, Gemini analiz sonucu grupları ve referans nöbetleri listeler. |
| **MOB-FILE-03** | `.ics` Takvim dosyası dışa aktarma & cihaza ekleme | [ ] Test Edilmedi | [ ] Test Edilmedi | Android Takvim / Google Takvim ve iOS Takvim (`text/calendar`) nöbet etkinliklerini doğru saat (TRT) ile açar. |
| **MOB-FILE-04** | <=650 KB PNG/PDF dışa aktarma ve indirme | [ ] Test Edilmedi | [ ] Test Edilmedi | Firestore TTL üzerinden Instance B'den dahi sorunsuz iner; dosya bozulmaz. |
| **MOB-FILE-05** | **>650 KB (1–3 MB) Yüksek Çözünürlüklü PNG & PDF Export** | [ ] Test Edilmedi | [ ] Test Edilmedi | `storageBackend: "gcs"` döner; `GET` isteği `302` V4 Signed URL ile dosyayı eksiksiz indirir; 10 dk TTL sonrası erişilemez. |
| **MOB-FILE-06** | Rapor / mazeret eki yükleme (Firebase Storage `storage.rules`) | [ ] Test Edilmedi | [ ] Test Edilmedi | Personel yalnızca kendi doğrulanmış birim/grup yoluna yükler; başka personelin veya `/ephemeralExports/**` yoluna erişim `PERMISSION_DENIED` alır. |

---

## 4. Yerel Paylaşım (Share Sheet) ve Paylaşım Handoff Sayfası

| ID | Senaryo | Android (Chrome + APK) | iOS (Safari + WKWebView) | Beklenen Sonuç |
|---|---|---|---|---|
| **MOB-SHARE-01** | PNG nöbet takvimini WhatsApp / Telegram ile paylaşma | [ ] Test Edilmedi | [ ] Test Edilmedi | Doğrudan gerçek PNG dosyası paylaşılır (bağlantı değil); `/api/calendar/share/image/...` handoff sayfası dosya boyutunu doğru gösterir. |
| **MOB-SHARE-02** | PDF nöbet çizelgesini paylaşma (>650 KB dahil) | [ ] Test Edilmedi | [ ] Test Edilmedi | `navigator.share({ files })` veya Capacitor Share eklentisi gerçek PDF dosyasını paylaşım penceresinde açar. |
| **MOB-SHARE-03** | Süresi dolmuş (>10 dk) paylaşım bağlantısının açılması | [ ] Test Edilmedi | [ ] Test Edilmedi | `404` ve kullanıcı dostu "Dosyanın süresi doldu" mesajı gösterilir; PII sızıntısı olmaz. |

---

## 5. Bildirimler ve Nöbet Alarmları

| ID | Senaryo | Android (Chrome + APK) | iOS (Safari + WKWebView) | Beklenen Sonuç |
|---|---|---|---|---|
| **MOB-NOTIF-01** | Bildirim izni istemi | [ ] Test Edilmedi | [ ] Test Edilmedi | Android 13+ `POST_NOTIFICATIONS` ve iOS `UNUserNotificationCenter` izni düzgün istenir ve ayarlar ekranında durum doğru yansır. |
| **MOB-NOTIF-02** | Nöbet öncesi yerel alarm/hatırlatma planlama | [ ] Test Edilmedi | [ ] Test Edilmedi | Belirlenen saatte (uygulama kapalı / ekran kilitliyken) bildirim tetiklenir; Android Doze / Exact Alarm kısıtlarında kullanıcı uyarılır. |
| **MOB-NOTIF-03** | Bildirime tıklayınca uygulamaya dönüş | [ ] Test Edilmedi | [ ] Test Edilmedi | Uygulama doğrudan nöbet takvimi görünümünde açılır; beyaz ekran veya çökme olmaz. |
| **MOB-NOTIF-04** | Safe-Area ve Çentik (Notch / Dynamic Island) görünümü | [ ] Test Edilmedi | [ ] Test Edilmedi | `viewport-fit=cover` ile üst durum çubuğu ve alt gezinme çubuğu butonları kesmez. |

---

## 6. Onay İmza Bloğu (Staging Sonrası Doldurulacak)

- **Test Sorumlusu:** ______________________
- **Staging Build / Commit SHA:** ______________________
- **Android Cihaz / OS Sürümü:** ______________________
- **iOS Cihaz / OS Sürümü:** ______________________
- **Sonuç:** `[ ] GO (Tüm Zorunlu Maddeler PASS)` / `[ ] NO-GO (Açık Hatalar Mevcut)`
