# Yönetici atamaları

## Rol ve kapsam seçimi

Veri ve Güvenlik ekranından kişi, kapsam, görev, izinler ve özet adımlarını izleyin. Kaydetmeden önce seçili il, kurum, grup ve değişen izinleri kontrol edin.

| Görev | Başlangıç izinleri |
| --- | --- |
| Grup Sorumlusu | Grup onayı, izin ve vardiya görüntüleme |
| Birim Sorumlusu | Grup sorumlusunun işlemleri, birim kapsamında vardiya oluşturma, düzenleme ve dışa aktarma. Kendi biriminin ilk onayını yönetici panelinden de verir, birimine duyuru ve anket yayınlar. Öteki birimlerde yalnız kimin nöbette olduğunu görür |
| Kurum İdari Büro Sorumlusu | Büro işlemleri ve ikinci aşama onayı |
| Kalite Koordinatörü | Büro ile aynı izin şablonu |
| Test Yöneticisi | Atandığı kurumda geniş test ve alt yönetici işlemleri. Müdür onayı ve süper yönetici ayrıcalıkları hariç |

Şablonlar başlangıç değerleridir. Önceden kaydedilmiş açık izinler korunur. Kullanıcıya yalnızca gereken izinleri verin. Listeleme için admin.view, ekleme için admin.create, düzenleme için admin.edit, kaldırma için admin.delete kullanılır. Ekrandan düzenleme ve kaldırma yapacak kişiye listeleme izni de verin.

## Eski kayıtlar

1. Yayından önce mevcut atamaların yedeğini alın. Süper yönetici ekranında eski kayıtları gözden geçirin.
2. ADMIN kodlu kayıtlar için Düzenle ile gerçek görevi seçin. Belirsiz il, kurum ve grup bilgisini kurum kayıtlarıyla doğrulayın. Rol seçimi izin şablonunu yenilediğinden özel izinleri karşılaştırın.
3. Birim Sorumlusu olarak çalışması gereken eski grup sorumlularının kapsamını ve görevini kontrol edin. Mevcut açık izinler kendiliğinden genişlemez.
4. Önceden birden fazla görev atanmışsa her bir görevi ayrı kontrol edin. İlk görevin alanları uyumluluk için ana kayda yansıtılır. Kullanıcı görev değiştirdiğinde etkin görev görünümü değişir.

## Hesap işlemleri

- Listeden en fazla 50 hesap seçilebilir. Tarihler tarayıcının yerel saatine göre girilir. Zaman sınırı ve askıya alma hesaptaki tüm yönetim görevlerini etkiler. Bitiş tarihi boş bırakılırsa süre sınırı kalkar.
- Yönetimi devret işlemi tek görevli kayıtların yönetim sorumlusunu değiştirir. Yeni sorumlu aynı kapsamı ve gerekli izinleri taşımalıdır. Görevin ilk atayıcısı geçmişte korunur.
- Toplu izin kaldırma seçilen hesapların bütün görevlerine uygulanır. Süper yönetici son 100 yönetici olayını inceleyebilir. Uygulama içi bildirimler açık oturumda alınır.
- Filtrelenmiş JSON raporu kişisel bilgi içerir. Kurumun veri saklama kurallarına uygun paylaşın.

## Yayına hazırlık

Firestore ve Storage kurallarını, sunucu ve istemciyi aynı sürüm kapsamında hazırlayın. Yeni istemci yönetici işlemiyle birlikte adminEvents kaydını yazar. Eski kurallarda bu kayıt reddedilebilir. Canlıya geçmeden önce ayrı bir test projesinde gerçek oturumlarla görev geçişini, vekâlet bitişini ve dosya erişimini doğrulayın.

Yerel doğrulama için Firestore emülatörünü 127.0.0.1 üzerinde 8080 portunda başlatın ve aşağıdaki komutları çalıştırın.

```sh
npx tsx scripts/test-admin-permissions.ts
npx tsx scripts/test-role-policy.ts
npx tsx scripts/test-stage63-authorized-admins.ts
npm run build
```
