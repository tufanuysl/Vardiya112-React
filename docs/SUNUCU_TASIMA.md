# Başka projeye ya da sunucuya taşıma

Uygulamanın verisi ve oturumları Firebase üzerindedir. İki taşıma türü vardır.

| Hedef | Ne gerekir |
| --- | --- |
| Başka bir Firebase projesi (kurumun kendi Google hesabı, başka bölge) | Bu sayfadaki adımlar. Kodda tek dosya değişir. |
| Kurumun ya da Bakanlığın kendi sunucusu | Firestore ve Firebase Auth orada çalışmaz. Veri dosyası taşınabilir, ancak veritabanı, oturum ve yetki kuralları yeni sunucu için yazılır. |

## Başka bir Firebase projesine

Taşıma sırasında kimse uygulamada işlem yapmamalıdır; alınan dosyadan sonra girilen kayıtlar yeni projeye gelmez.

1. Yeni projede Authentication (Google ve e-posta) ile Firestore'u aç. Firestore'un bölgesi sonradan değiştirilemez.
2. Eski projeden veriyi ve hesapları al. Hesap numaraları aynı kalmalıdır; onaylar ve yetkiler bu numaralara bağlıdır.

   ```bash
   node scripts/veri-tasi.mjs al --proje=ESKI --dosya=yedek.jsonl
   ```

   ```bash
   firebase auth:export hesaplar.json --project ESKI
   ```

3. Yeni projeye hesapları ve veriyi yükle. `veri-tasi` dolu bir veritabanına yazmaz; yükledikten sonra hedefi yeniden okuyup dosyayla karşılaştırır. E-posta ve şifreyle girenlerin şifreleri için `auth:import` komutuna eski projenin şifre özeti ayarları verilir (Authentication > Users > Password hash parameters).

   ```bash
   firebase auth:import hesaplar.json --project YENI
   ```

   ```bash
   node scripts/veri-tasi.mjs yukle --proje=YENI --dosya=yedek.jsonl
   ```

4. `firestore.rules` ve `storage.rules` dosyalarını yeni projede yayınla. Uygulama Storage kullanıyorsa dosyalarını `gcloud storage cp -r` ile kopyala.
5. `src/config/deployment.ts` içindeki proje adını, depoyu ve adresleri değiştir. Derleme ayarları `VITE_FIREBASE_*` ile verilir (`.env.example`).
6. APK için `android-shell/src/.../MainActivity.java` içindeki `APP_HOST` değerini ve `google-services` ayarını değiştir, `android-shell/build.sh` ile kabuğu yeniden derle. Paket adı ve imza anahtarı aynı kalırsa telefonlarda üzerine kurulur.
7. `scripts/publish-spark.sh`, `scripts/publish-web.mjs` ve `electron/main.cjs` içindeki proje adını ve adresleri değiştir.
8. Bir personel, bir grup sorumlusu ve ana yönetici hesabıyla giriş, çizelge ve onay adımlarını dene. Eski projeyi hemen silme; önce yazmaya kapat.

`yedek.jsonl` ve `hesaplar.json` personelin kişisel verisini ve şifre özetlerini taşır. Depoya eklenmez, e-postayla gönderilmez, taşıma bitince silinir.

## Başka illere açılırken

1. **Yönetim > Çizelgeyi kim görür** sayfasında "Yalnız onaylı hesaplar görsün" açık olmalıdır. Yeni kurulumda açık gelir.
2. İkinci ilin birimi eklenince aynı yerde "Herkes yalnız kendi ilini görsün" çıkar. Açılınca personel bağlı olduğu ili, yönetici görevli olduğu illeri okur. Güncellenmemiş uygulamalar bütün listeyi istediği için çizelgeyi göremez; önce herkes güncellenmelidir.
3. **Yönetici Atamaları > Süper yöneticiler** listesinden bütün illerde yetkili kişiler eklenir. Yalnız ana yönetici ekleyip kaldırabilir; tek il için İl Yöneticisi ataması yeterlidir.

## Hazır olmayanlar

- Firestore kurallarındaki ana yönetici adresinin özeti `firestore.rules` ve `storage.rules` içinde sabittir. Ana yönetici değişecekse ikisi birlikte değiştirilir.
- Her il aynı veritabanını kullanır. İllerin birbirinden tamamen ayrı tutulması istenirse il başına ayrı Firebase projesi gerekir.
