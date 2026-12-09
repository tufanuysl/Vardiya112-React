# VARDİYA 112 – AŞAMA 5: PERSONEL VERİ GİZLİLİĞİ VE KONTROLLÜ VERİ GEÇİŞ PLANI

> **KRİTİK GÜVENLİK NOTU:** Bu aşamada canlı (production) Firestore / Storage kuralları **yayınlanmamıştır** ve canlı veritabanında **hiçbir kayıt değiştirilmemiş veya silinmemiştir**. Tüm yeni güvenlik kuralları ve geçiş kontrolleri yalnızca yerel Firebase Emulator Suite üzerinde doğrulanmıştır. Canlı ortama geçiş yalnızca kullanıcı onayı ve tam yedek doğrulamasından sonra adım adım yapılacaktır.

---

## 1. Ön Analiz Özeti ve Tespit Edilen Gizlilik Riskleri

Aşama 5 öncesinde yapılan kod, servis, arayüz ve `firestore.rules` incelemesinde aşağıdaki gizlilik riskleri tespit edilmiştir:

1. **`/units/{unitId}/rosterNotes/{noteId}` (Eski Durum — YÜKSEK RİSK):**
   - Genel vardiya tablosunu göstermek amacıyla herkese açık (`allow get/list`) okunabiliyordu.
   - Ancak aynı belge içinde personel mazeret açıklamaları (`desc`) ve sağlık/rapor fotoğrafları (`attachmentDataUrl`, `attachmentName`, `attachmentType`) da saklanabiliyordu.
   - Bu nedenle kimliği doğrulanmamış herhangi biri kurum ID'sini bilerek mazeret açıklamalarına ve rapor eklerine erişebiliyordu.

2. **`/units/{unitId}/leaveRequests/{reqId}` (Eski Durum — YÜKSEK RİSK):**
   - Önceki kurallarda `allow get` ve `allow list` için `request.auth != null` zorunluluğu yoktu; izin/rapor talepleri, mazeret açıklamaları ve ekli rapor görselleri kimliği doğrulanmamış erişime açıktı.

3. **`/units/{unitId}` (Eski Durum — ORTA RİSK / GEÇİŞ GEREKTİRİR):**
   - Genel vardiya motoru (`src/shiftEngine.ts`) ve vardiya tablosu için kurum çalışma parametreleri, grup adları ve vardiya düzeni herkese açık okunmaktadır.
   - Özel personel kayıtları (telefon, e-posta, sicil no, unvan, özel yönetici notu, hesap eşleşmesi) için ayrılmış korumalı bir koleksiyon bulunmuyordu.

---

## 2. Yeni Veri Ayrımı Mimarisi (Genel Vardiya vs. Özel Personel Verisi)

Mevcut `src/shiftEngine.ts` vardiya hesaplama motoru, genel vardiya tablosu ve Aşama 1–4 hiyerarşik yönetici yetki sistemi (`SUPER_ADMIN > PROVINCE_ADMIN > INSTITUTION_ADMIN > GROUP_ADMIN > PERSONNEL`) korunarak veri katmanı ayrıştırılmıştır:

| Veri Katmanı | Firestore / Storage Yolu | İçerik | Kimler Erişebilir? |
|---|---|---|---|
| **Genel Vardiya Şablonu** | `/units/{unitId}` | Kurum çalışma parametreleri, grup düzeni, nöbet döngüsü | Genel vardiya görüntüleme (okuma); yazma yalnızca yetkili yöneticiler |
| **Genel Vardiya İşaretçileri** | `/units/{unitId}/rosterNotes/{noteId}` | Yalnızca sadeleştirilmiş vardiya işaretçisi (`İzin / Rapor`, `Nöbet Değişimi`, `Ek Nöbet` vb.). **Yeni yazımlarda `attachmentDataUrl`, `attachmentStoragePath`, `attachmentName`, `attachmentType` KESİNLİKLE ENGELLİDİR.** | Genel vardiya tablosu (okuma); yazma yalnızca doğrulanmış ve kapsamlı yetkili yöneticiler |
| **Özel Personel Rehberi (YENİ)** | `/units/{unitId}/personnelDirectory/{personKey}` | `ownerUid`, unvan, telefon, e-posta, sicil no, özel yönetici notu, birim/il/grup kapsamı | **Kimliği doğrulanmamış kullanıcı: YASAK.** Personel: yalnızca kendi kaydı (`ownerUid == uid` veya doğrulanmış `profileLocks`). Yönetici: yalnızca Aşama 1–4 il/kurum/grup kapsamı |
| **Korumalı Mazeret & Rapor Detayları (YENİ)** | `/units/{unitId}/rosterNoteDetails/{noteId}` | Serbest metin mazeret açıklaması (`privateDesc`), Storage dosya yolu (`attachmentStoragePath`), ek meta bilgileri, sahip (`ownerUid`), kurum/il/grup kapsamı | **Kimliği doğrulanmamış kullanıcı: YASAK.** Personel: yalnızca kendi kaydı. Yönetici: yalnızca Aşama 1–4 il/kurum/grup kapsamı |
| **Korumalı İzin / Becayiş Talepleri (SIKILAŞTIRILDI)** | `/units/{unitId}/leaveRequests/{reqId}` | Talep detayları, onay zinciri, `requesterUid`, `attachmentStoragePath` | **Kimliği doğrulanmamış kullanıcı: YASAK.** Personel: kendi talebi (`requesterUid == uid`) veya becayiş/grup sorumlusu onay aşamasındaki aynı kurum doğrulanmış üyesi. Yönetici: yalnızca Aşama 1–4 kapsamı |
| **Korumalı Ek Dosyalar (YENİ — Firebase Storage)** | `storage://units/{unitId}/groups/{groupIdx}/users/{ownerUid}/{recordId}/{fileName}` ve `.../admin/{recordId}/{fileName}` | Rapor fotoğrafları ve PDF ekleri (maks. 5 MB, yalnızca `image/jpeg`, `image/png`, `image/webp`, `application/pdf`) | **Kimliği doğrulanmamış kullanıcı: YASAK.** Personel: yalnızca kendi `ownerUid` klasörü. Yönetici: cross-service `firestore.get(...)` ile doğrulanmış Aşama 1–4 kapsamı |

---

## 3. Eski (Legacy) Veriler İçin Kontrollü ve Sıfır Veri Kayıplı Geçiş Planı

Canlı veritabanındaki mevcut kayıtlar **asla otomatik silinmez**, **asla tahmin edilerek başka bir kullanıcıya bağlanmaz** ve **asla yedeksiz güncellenmez**.

### Faz 0: Yedekleme ve Hazırlık (Zorunlu)
1. Firestore tam yedeği (export) alınır:
   - `/units` ve tüm alt koleksiyonları (`rosterNotes`, `leaveRequests`, `profileLocks`, `announcements`, `tableMeta`)
   - `/authorizedAdmins`, `/admins`, `/userProfiles`
2. Kod ve kural yedekleri `backups/stage5/` dizininde saklanır (oluşturulmuştur).
3. Firebase Console üzerinde Storage bucket (`vardiya112.firebasestorage.app`) aktifliği doğrulanır.

### Faz 1: Salt-Okunur Dry-Run Analizi (HİÇBİR VERİ DEĞİŞTİRİLMEZ)
- `scripts/stage5-migration-dry-run.ts` yalnızca **salt-okunur (`DRY_RUN = true`)** olarak çalıştırılır.
- Tüm birimleri tarar ve şu sınıflandırmayı üretir:
  - **Eşleşen personel kayıtları (`matchedViaProfileLock`):** Yalnızca `/units/{unitId}/profileLocks/{personKey}` içinde doğrulanmış `ownerUid` bulunan kayıtlar `personnelDirectory` için hazır işaretlenir.
  - **Eşleşmeyen personel kayıtları (`unmatched` / `needsReview`):** Doğrulanmış `profileLocks` kaydı bulunmayan isimler **kesinlikle başka bir kullanıcı UID'sine tahmin edilerek bağlanmaz**. `ownerUid: ""` ve `needsReview: true` olarak raporlanır; yalnızca ilgili birim yöneticisinin kapsamından erişilebilir olur.
  - **Hassas `rosterNotes` kayıtları (`readyToExtractWithOwner` vs. `readyToExtractAdminOnlyNeedsReview`):** `attachmentDataUrl` veya güvenli etiket dışındaki serbest metin `desc` içeren eski `rosterNotes` kayıtları tespit edilir.
    - Doğrulanmış `ownerUid` varsa -> `rosterNoteDetails` kopyası için eşleşmeli aday.
    - Doğrulanmış `ownerUid` yoksa -> `ownerUid: ""` + `needsReview` (yalnızca kurum/grup yöneticisine açık, tahminle personele bağlanmaz).
  - **Ek içeren `leaveRequests` kayıtları:** `attachmentDataUrl` taşıyan talepler Storage taşıma adayı olarak işaretlenir; `requesterUid` boşsa `needsReview` olarak raporlanır.

### Faz 2: Kademeli Arka Plan Kopyalama (Backfill — Silme Yok)
*Kullanıcı onayı sonrası uygulanacaktır:*
1. Doğrulanmış yeni istemci kodu (Aşama 5 servis katmanı) yayına alınır — yeni oluşturulan tüm kayıtlar doğrudan ayrıştırılmış yapıya (`rosterNotes` + `rosterNoteDetails` + Storage) yazılır.
2. Onaylı migration aracı ile eski hassas `rosterNotes` içerikleri önce `rosterNoteDetails` koleksiyonuna ve ekleri Firebase Storage yoluna **kopyalanır** (eski belgeler bu fazda silinmez/bozulmaz).
3. Her kopyalanan kayıt için belge sayısı, `noteId` eşleşmesi, `unitId`/`city`/`unitCode`/`groupIdx` bütünlüğü ve ek boyutu doğrulanır.

### Faz 3: Kontrollü Eski Alan Temizliği (Redaction — Kayıt Silinmez)
*Yalnızca Faz 2 doğrulaması %100 başarılı olduktan ve kullanıcı onayı alındıktan sonra:*
1. `rosterNoteDetails` karşılığı doğrulanmış eski `rosterNotes` belgelerinde:
   - `desc` alanı yalnızca güvenli vardiya etiketine (`İzin / Rapor`, `Not` vb.) sadeleştirilir.
   - `attachmentDataUrl`, `attachmentName`, `attachmentType` alanları boşaltılır (`""`).
   - `hasPrivateDetail: true` olarak işaretlenir.
2. `needsReview` olarak işaretlenmiş sahipsiz kayıtlar **asla silinmez**; yönetici inceleme ekranına bırakılır.

### Faz 4: Güvenlik Kurallarının Canlıya Alınması
1. Önce `storage.rules` canlı Firebase Storage'a yayınlanır.
2. Ardından yeni `firestore.rules` canlı Firestore'a yayınlanır.
3. Canlı ortamda kimliği doğrulanmamış okuma reddi, personel kendi kaydı erişimi, başka personel reddi ve hiyerarşik yönetici kapsam testleri tekrar doğrulanır.

---

## 4. Kalan Riskler ve Açık Maddeler

1. **Canlı Kurallar Henüz Yayınlanmadı:** Bu aşamada yalnızca proje dosyaları ve yerel Emulator testleri tamamlanmıştır. Canlı Firestore (`firestore.rules`) ve Storage (`storage.rules`) kuralları kullanıcı onayı olmadan yayınlanmamıştır; canlı veritabanı mevcut eski kurallarla çalışmaya devam etmektedir.
2. **Genel `/units` İçindeki `groupMembers` İsim Listesi:** Genel vardiya tablosunun (oturum açmadan kurum vardiya listesi görüntüleme işlevi) bozulmaması için `/units/{unitId}` belgesindeki `groupMembers` alanı geçiş döneminde korunmuştur. Hassas iletişim bilgileri (telefon, e-posta, sicil, özel notlar) hiçbir zaman `/units` içine yazılmaz; yalnızca korumalı `/personnelDirectory` koleksiyonunda tutulur. İlerleyen bir aşamada kurum bazlı "yalnızca oturum açan personele vardiya tablosu göster" politikası istenirse `groupMembers` tamamen `personnelDirectory` üzerinden anonim kodlarla (`P-01` vb.) maskelenebilir.
3. **Storage Aktif Olmayan Ortamlarda Fallback:** Firebase Storage etkinleştirilmemişse veya yükleme sırasında geçici ağ/yetki hatası oluşursa, servis katmanı eki **asla herkese açık `/rosterNotes` içine yazmaz**; bunun yerine yine tamamen erişim korumalı `/rosterNoteDetails` koleksiyonunda tutar. Canlıya almadan önce Firebase Console'da Storage'ın etkinleştirilmesi önerilir.
4. **Eski `rosterNotes` Kayıtlarındaki Geçmiş Ekler:** Faz 2–3 canlı veri geçişi kullanıcı onayıyla tamamlanana kadar eski canlı `rosterNotes` belgelerindeki mevcut `attachmentDataUrl` alanları veritabanında durmaya devam edecektir (istemci tarafında oturum açmamış kullanıcılara gösterilmez ve yeni yazımlar Firestore Rules tarafından engellenir).
5. **Eski `leaveRequests` Kayıtlarında Boş `requesterUid`:** Aşama 5 öncesinde anonim/oturumsuz oluşturulan eski taleplerde `requesterUid` boş olabilir. Bu kayıtlar `needsReview` olarak raporlanır ve yalnızca ilgili kurum/grup yöneticileri tarafından görüntülenip işlenebilir.
