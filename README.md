# Vardiya 112

**112 Acil Çağrı Merkezi (ACM) personeli için vardiya takip ve yönetim uygulaması.**

Personelin günün nöbetçi grubunu, kendi nöbetlerini ve aylık takvimini anlık görmesini; yöneticilerin kurum, personel, nöbet grupları, izin/becayiş talepleri ve duyuruları tek panelden yönetmesini sağlar. Web (PWA) ve Android (Capacitor) olarak çalışır.

---

## İçindekiler

- [Özellikler](#özellikler)
- [Teknolojiler](#teknolojiler)
- [Kurulum](#kurulum)
- [Ortam Değişkenleri](#ortam-değişkenleri)
- [Komutlar](#komutlar)
- [Proje Yapısı](#proje-yapısı)
- [Güvenlik](#güvenlik)
- [Testler](#testler)
- [Android Uygulaması](#android-uygulaması)
- [Dokümanlar](#dokümanlar)

---

## Özellikler

### Personel Modu

- **Canlı Nöbet ve 3D Dünya:** Gerçek zamanlı dönen 3D dünya; gündüz güneş, gece ay ve yıldız animasyonları, şehir ışıkları ve atmosfer ışıması.
- **Anlık Nöbet Bilgisi:** Nöbetçi grup, nöbet tipi (Gündüz / Akşam / 24 Saat) ve kalan süre.
- **Gün ve Saat Seçimi:** Herhangi bir gün/saat için nöbetçi grubu sorgulama, tek tıkla canlı moda dönüş.
- **Grup Kutucukları:** Tüm nöbet gruplarının durumu tek bakışta, personel ayrıntılarıyla.
- **Günün Durumu:** Hava durumu ve aylık çalışma istatistikleri (nöbet günleri, izin günleri, toplam saat).
- **Aylık Vardiya Takvimi:** 7 sütunlu ızgara, gündüz/akşam/24 saat rozetleri, güne tıklayarak hızlı not veya becayiş ekleme, aylık toplam özeti.
- **Takvim Dışa Aktarımı:** Apple Calendar, Google Calendar ve Outlook uyumlu `.ics` dosyası.
- **Becayiş (Nöbet Değişimi) ve İzin:** Resmî izin ve nöbet değişimi formları, talep durumu takibi.
- **Gemini Vardiya Asistanı:** Sesli veya yazılı sorular ("Bugün kim nöbette?", "Bu ay kaç saat nöbetim var?", "Hafta sonu nöbetçi miyim?").
- **Kişisel Gelen Kutusu:** Duyurular ve bildirimler.
- **Nöbet Alarmı:** Vardiya öncesi hatırlatma bildirimleri (mobil).
- **Temalar:** Koyu / açık tema ve tema ön ayarları.

### Yönetici Modu

- **Yönetici Ana Ekranı:** Nöbetçi grup, bekleyen talepler, son duyurular ve notlar için özet.
- **Nöbet Çizelgesi:** Aylık çizelge tablosu, toplu işlemler, çizelge içe aktarma ve dışa aktarma (görsel/yazdırma önizlemesi).
- **Kurum Yönetimi:** Çoklu kurum (birim) desteği, kurum bilgileri ve kimlik ayarları.
- **Personel ve Nöbet Grupları:** 2-10 arası grup, grup isimleri, personel ekleme/düzenleme.
- **Kurum Ayarları:** Referans başlangıç tarihi ve grubu; klasik 10/14 saat (Gündüz 09:00-19:00 / Akşam 19:00-09:00) veya 24 saat tek blok vardiya sistemi.
- **İzin ve Becayiş Onayları:** Bekleyen talepleri onaylama / reddetme, geçmiş kayıtlar.
- **Duyurular:** Tüm personele veya seçili kişilere duyuru yayınlama.
- **Yönetici Atamaları:** Kademeli yönetici rolleri ve yetki kapsamları.
- **Yetki ve İşlem Geçmişi:** Denetim kayıtları, yedekleme ve güvenlik verileri.
- **Canlı Durum Paneli:** Çizelge ekranında anlık nöbet durumu.

---

## Teknolojiler

| Katman | Teknoloji |
|---|---|
| Arayüz | React 19, TypeScript, Vite, Tailwind CSS v4, lucide-react |
| 3D | Three.js |
| Backend | Node.js + Express (`server.ts`) |
| Veritabanı ve Kimlik | Firebase (Firestore, Authentication, Storage, App Check) |
| Yapay Zeka | Google Gemini (`@google/genai`), yalnızca sunucu tarafında |
| Mobil | Capacitor (Android, iOS yapılandırması mevcut) |
| PWA | vite-plugin-pwa |
| Dağıtım | Docker, Google Cloud Run |

---

## Kurulum

Gereksinimler: Node.js (güncel LTS) ve npm.

```bash
git clone https://github.com/tufanuysl/Vardiya112-React.git
cd Vardiya112-React
npm install
cp .env.example .env
```

`.env` dosyasını doldurduktan sonra:

```bash
npm run dev
```

Geliştirme sunucusu varsayılan olarak `http://localhost:3000` adresinde çalışır.

---

## Ortam Değişkenleri

Tüm değişkenler `.env.example` dosyasında açıklamalarıyla birlikte bulunur. Başlıcaları:

| Değişken | Açıklama |
|---|---|
| `GEMINI_API_KEY` | Gemini API anahtarı. **Yalnızca sunucuda** kullanılır, istemciye açılmaz. |
| `VITE_APP_ENV` | `development`, `staging` veya `production`. |
| `VITE_API_BASE_URL*` | Ortama göre API adresleri. |
| `FIREBASE_PROJECT_ID`, `FIREBASE_DATABASE_ID`, `FIREBASE_STORAGE_BUCKET` | Sunucu tarafı Firebase yapılandırması. |
| `ENFORCE_APP_CHECK` | Firebase App Check doğrulamasını zorunlu kılar. |
| `ENABLE_FIREBASE_REVOCATION_CHECK` | İptal edilmiş oturum belirteçlerini denetler. |
| `ALLOWED_CORS_ORIGINS` | Mobil/staging için ek güvenilir HTTPS kaynakları. |
| `DEVELOPER_NOTIFY_EMAIL`, `RESEND_API_KEY` veya `SMTP_*` | Geliştirici bildirim e-postaları (isteğe bağlı). |
| `APK_SIGNING_KEY_PEM`, `APK_SIGNING_CERT_PEM` | Kalıcı Android APK imzalama bilgileri (isteğe bağlı). |
| `VITE_FIREBASE_*` | İzole staging derlemeleri için istemci Firebase geçersiz kılmaları (isteğe bağlı). |

> **Uyarı:** `.env` dosyasını, API anahtarlarını ve imzalama anahtarlarını asla depoya göndermeyin.

---

## Komutlar

| Komut | Açıklama |
|---|---|
| `npm run dev` | Geliştirme sunucusunu başlatır (port 3000). |
| `npm run lint` | TypeScript tip denetimi (`tsc -b`). |
| `npm run build` | Tip denetimi ve üretim derlemesi. |
| `npm start` | Sunucuyu üretim modunda başlatır. |
| `npm run build:apk` | Android APK derleme betiği. |
| `npm run cap:sync` | Derleme yapar ve Capacitor ile yerel projelere eşitler. |

---

## Proje Yapısı

```
├── src/
│   ├── App.tsx                 # Ana uygulama, mod ve yönlendirme
│   ├── components/             # Arayüz bileşenleri
│   │   ├── HomeTab.tsx         # Personel ana ekranı (Nöbet)
│   │   ├── CalendarTab.tsx     # Aylık takvim
│   │   ├── SettingsTab.tsx     # Personel ayarları
│   │   ├── Real3DEarth.tsx     # 3D dünya
│   │   ├── Admin*.tsx          # Yönetici paneli bölümleri
│   │   ├── BureauAdminModal.tsx# Yönetici bölümlerinin formları
│   │   └── roster/             # Nöbet çizelgesi modalları
│   ├── hooks/                  # Özel React hook'ları
│   ├── services/               # Firestore, platform, bildirim, dosya servisleri
│   ├── utils/                  # Yetki, onay akışı, resmî tatiller, dışa aktarma
│   ├── shiftEngine.ts          # Vardiya döngüsü ve nöbet hesaplama motoru
│   ├── firebase.ts             # Firebase istemcisi
│   └── themes.ts               # Tema ön ayarları
├── server.ts                   # Express sunucusu, Gemini ve güvenlik uçları
├── scripts/                    # APK derleme, staging kontrolleri, testler
├── firestore.rules             # Firestore güvenlik kuralları
├── storage.rules               # Storage güvenlik kuralları
├── android/ , ios/             # Capacitor yerel projeleri
├── docs/                       # Operasyon ve test dokümanları
└── public/                     # PWA varlıkları, görseller, dokular
```

---

## Güvenlik

- Gemini anahtarı yalnızca sunucuda tutulur; istemci paketine girmez.
- Firestore ve Storage erişimi `firestore.rules` ve `storage.rules` ile kısıtlanır.
- Yönetici işlemleri rol ve kapsam tabanlı yetkilendirmeyle denetlenir.
- Firebase App Check ve oturum iptali (revocation) denetimi ortam değişkenleriyle açılabilir.
- Hassas dosyalar (özel ek dosyalar) imzalı bağlantılarla sunulur.
- Güvenlik tasarımı için `security_spec.md` dosyasına bakın.

Bir güvenlik açığı bulursanız lütfen herkese açık issue yerine doğrudan geliştiriciyle iletişime geçin.

---

## Testler

`scripts/` klasöründeki testler `tsx` ile çalıştırılabilir:

```bash
npx tsx scripts/test-admin-permissions.ts
npx tsx scripts/test-firestore-emulator.ts   # Firestore emülatörü gerekir
npx tsc -b                                   # Tip denetimi
```

Firestore kural testleri için `firestore.rules.test.ts` dosyasına bakın.

---

## Android Uygulaması

Uygulama Capacitor ile Android'e paketlenir:

```bash
npm run cap:sync
npm run build:apk
```

Gerçek cihaz test adımları için [docs/MOBILE_REAL_DEVICE_CHECKLIST.md](docs/MOBILE_REAL_DEVICE_CHECKLIST.md) dosyasına bakın.

---

## Dokümanlar

- [Cloud Run Staging Çalışma Kitabı](docs/CLOUD_RUN_STAGING_RUNBOOK.md)
- [Mobil Gerçek Cihaz Test Listesi](docs/MOBILE_REAL_DEVICE_CHECKLIST.md)
- [Güvenlik Şartnamesi](security_spec.md)
- [Veri Taşıma Planı](STAGE5_DATA_MIGRATION_PLAN.md)

---

## Lisans ve Kullanım

Bu proje 112 ACM personelinin vardiya takibi için geliştirilmiştir. Kullanım ve dağıtım koşulları için geliştirici ile iletişime geçin.
