# Vardiya112 vekâlet işlemleri

Panellerden doğrulanmış personele veya kayıtlı yöneticiye geçin. Önizleme salt okunur başlar. Süper yönetici **Vekâleten işlem yap** seçeneğiyle kendi kimliğini tekrar doğrular. Birden fazla görev varsa ilgili görevi seçin. İşlemi, kişiyi ve tarihleri kontrol edip gerekçe girin ve onaylayın. İş bitince **Sonlandır** veya **Panelime dön** seçeneğini kullanın. Oturum yeniden doğrulamadan itibaren en fazla 10 dakika sürer.

- Personel çizelgede tekil olmalıdır. Bağlı hesabı olmayan personel için yalnızca kök süper yönetici yıllık izin talebi oluşturabilir veya o kişiye yöneltilmiş, hesap kimliği bulunmayan nöbet değişimine yanıt verebilir. Mevcut ancak doğrulanmamış ya da uyuşmayan bir bağlantı bu kapsamda kullanılamaz. Yıllık izin talebi en fazla 31 gün olabilir. Nöbet değişiminde karşı tarafın kimliği talep ile eşleşmelidir.
- Grup sorumlusu, büro, müdür onayları ve vardiya düzenlemeleri için aktif görevde ilgili yetki gerekir. Aynı süper yönetici aynı talebin iki bağımsız aşamasını üstlenemez. Önizlemede görülen her düğme vekâletle kullanılabilir anlamına gelmez.
- Vekâlet işlemi elektronik imza değildir. Kurumun vekâlet ve imza usullerini ayrıca uygulayın. Müdür onayını yalnızca kurumun izin verdiği durumlarda kullanın.
- Süper yönetici son işlemleri yönetim panelinde **Yetki ve İşlem Geçmişi → Vekâlet Geçmişi** bölümünde görür. Adına işlem yapılan kişiye yeni işlem olduğunda bildirim çıkar, okununca kaybolur.

## Firebase Spark

Önizleme Firebase Auth ve Firestore kullanır. Cloud Run, Blaze veya özel anahtar gerekmez. Spark kotaları geçerlidir. Firebase Admin sunucusunun hedef hesabı her işlemde kontrol etmesi bu sürümde mümkün değildir. Bir yöneticinin hesabını kapatırken görevini de askıya alın veya kaldırın. Personel ayrıldığında profil bağlantısını kaldırın.

1. AI Studio'da GitHub main dalını eşitleyin. Uygulama kullanıcısı için Firebase projesinin vardiya112, veritabanının (default) olduğunu kontrol edin.
2. Google Cloud Shell'de bu sürümün scripts/publish-spark.sh dosyasını bash ile çalıştırın. Betik etkin kuralları yedekler, bilinen sürümlerle karşılaştırır ve onayla yalnızca Firestore kurallarını yayınlar. Beklenmeyen farkta durur. Önceki Cloud Run betiğini çalıştırmayın.
3. Güncel uygulamayı yeniden açın. Yönetici adına işlem için ilgili yönetici doğrulanmış e-postasıyla güncel uygulamayı bir kez açmalıdır. Personel adına izin ve karşı personel onayı için doğrulanmış profil bağlantısı yeterlidir.
4. Kendi hesabınızla önizlemede yeniden doğrulama yapın. Gerçek işlem göndermeden oturumu sonlandırarak erişimi kontrol edebilirsiniz.

İşlem ve geçmiş aynı anda kaydedilir. Bağlı hesap varsa bildirim de aynı işlemde oluşturulur. Hesapsız kişide kullanıcı kimliği boş kalır, geçmişte ad, kurum, grup ve işlemi yapan yönetici kaydedilir. Sonradan bağlanan hesaba eski kayıtlar isim benzerliğiyle aktarılmaz. Kurallar oturumun geçerliliğini Firebase Auth doğrulama zamanı ve sunucu saatiyle kontrol eder. Yetkili görev, personel bağlantısı ve onay aşaması kayıt sırasında tekrar kontrol edilir. Vardiya çakışması sorguları web SDK kısıtı nedeniyle işlem öncesi kontrol niteliğindedir. Farklı kayıt numarasıyla aynı anda girilen çizelge notları çakışabilir.

## Yerel test

Firestore emülatörünü 127.0.0.1:8080 üzerinde çalıştırın. Proje dizininde npm ci sonrasında aşağıdaki komutları uygulayın.

```sh
npx tsx scripts/test-spark-delegation.ts
npx tsx scripts/test-personal-inbox.ts
npx tsx scripts/test-stage63-authorized-admins.ts
npx tsx scripts/test-admin-permissions.ts
npx tsx scripts/test-role-policy.ts
npx tsx scripts/test-delegation.ts
npx tsx scripts/test-admin-scope-rules.ts
npm run build
```

Testler örnek hesaplarla çalışır. Gerçek Google girişini ve canlı Firebase erişimini kapsamaz.
