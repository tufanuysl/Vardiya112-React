# Vardiya112 vekâlet işlemleri

Panellerden doğrulanmış personele veya kayıtlı yöneticiye geçin. Önizleme salt okunur başlar. Süper yönetici **Vekâleten işlem yap** seçeneğiyle kendi kimliğini tekrar doğrular. Birden fazla görev varsa ilgili görevi seçin. İşlemi, kişiyi ve tarihleri kontrol edip gerekçe girin ve onaylayın. İş bitince **Sonlandır** veya **Panelime dön** seçeneğini kullanın. Oturum yeniden doğrulamadan itibaren en fazla 10 dakika sürer.

- Personel bağlantısı doğrulanmış ve çizelgede tekil olmalıdır. Yıllık izin talebi en fazla 31 gün olabilir. Nöbet değişiminde karşı tarafın kimliği talep ile eşleşmelidir.
- Grup sorumlusu, büro, müdür onayları ve vardiya düzenlemeleri için aktif görevde ilgili yetki gerekir. Aynı süper yönetici aynı talebin iki bağımsız aşamasını üstlenemez. Önizlemede görülen her düğme vekâletle kullanılabilir anlamına gelmez.
- Vekâlet işlemi elektronik imza değildir. Kurumun vekâlet ve imza usullerini ayrıca uygulayın. Müdür onayını yalnızca kurumun izin verdiği durumlarda kullanın.
- Süper yönetici **Vekâlet geçmişi** ekranında son işlemleri görür. Adına işlem yapılan kişi kendi panelindeki **Adınıza yapılan işlemler** bölümünden bilgilendirilir.

## AI Studio için yayınlama talimatı

GitHub main dalındaki güncel kodu kullan. Vardiya112 için önce Firebase projesinin vardiya112, Firestore veritabanının (default) olduğunu doğrula. Canlı kuralları indirip yedekle. Erişemiyorsan canlı kuralları yerel dosyayla değiştirme. Canlı kurallarla firestore.rules farklarını karşılaştır. Özellikle authorizedAdmins ve adminEvents için canlıdaki düzeltmeleri koru. Vekâlet değişikliğini ekle (delegationHistory ve delegationNotices okumaları, leaveRequests güncellemelerinde independentReviewer kontrolü). İstemciden delegationSessions erişimine ve üç koleksiyona yazmaya izin verme. Birleştirilmiş kuralları emülatörde aşağıdaki testlerle doğrula. Başarılıysa kuralları yayınla ve GitHub ile eşitle.

Uygulamanın Dockerfile ile üretilen yeni sürümünü mevcut yetkili Cloud Run hizmetine dağıt. FIREBASE_PROJECT_ID=vardiya112 ve FIREBASE_DATABASE_ID=(default) ayarlarını, hizmet hesabının Firebase Auth kullanıcı okuma, belirteç doğrulama ve Firestore işlem yetkilerini kontrol et. İstemcinin /api/admin/delegate isteğinin bu hizmete yönlendiğini doğrula. Özel anahtarı istemciye koyma. Yetkisiz önizleme ortamında sunucu denetimlerini kaldırma. Canlı personel adına deneme işlemi yapma. Yayınlanan sürümü, kural sürümünü ve tamamlanamayan adımları bildir.

## Yerel testler

Java ve Firebase CLI kurulu ortamda Firestore emülatörünü 127.0.0.1:8080 üzerinde başlat. Proje dizininde çalıştır.

```sh
npm ci
npx tsx scripts/test-delegation.ts
npx tsx scripts/test-stage63-authorized-admins.ts
npx tsx scripts/test-admin-permissions.ts
npx tsx scripts/test-role-policy.ts
npm run build
```

Vekâlet testi örnek kimliklerle sunucu işlem fonksiyonunu ve Firestore erişim kurallarını sınar. Gerçek Google girişini, Cloud Run erişimini ve yetkili kurum onayını kapsamaz.
