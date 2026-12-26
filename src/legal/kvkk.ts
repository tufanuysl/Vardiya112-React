/**
 * KVKK aydınlatma metni ve kullanım koşulları. Giriş ekranı ve Ayarlar > Gizlilik ve KVKK aynı metni gösterir.
 * Uygulamanın gerçekte yaptığını anlatır: veri işleyen bir özellik eklenir ya da değişirse burası da değişmelidir.
 */
import { CONTACT_EMAIL } from './privacyContact';

export const KVKK_TEXT_DATE = '26 Aralık 2026';

export interface LegalSection {
  title: string;
  paragraphs?: string[];
  items?: string[];
}

export const KVKK_NOTICE: LegalSection[] = [
  {
    title: 'Bu metin ne için?',
    paragraphs: [
      '6698 sayılı Kişisel Verilerin Korunması Kanunu’nun 10. maddesi gereği, Vardiya 112’nin hangi bilgini neden kullandığını anlatır.',
      `Soruların ve başvuruların için: ${CONTACT_EMAIL}`,
    ],
  },
  {
    title: 'Hangi bilgiler, ne için kullanılır?',
    items: [
      'Hesap: adın, e-posta adresin ve hesap numaran. Giriş yapman ve kurum personeli olduğunun doğrulanması için.',
      'Görev: birimin, grubun, nöbetlerin, nöbet değişimlerin ve notların. Çizelgeni göstermek ve onay işlemlerini yürütmek için.',
      'İzin ve rapor: izin türü, tarihleri ve eklediğin belge. Rapor sağlık bilgisi içerebilir; açıklamasını ve belgesini sen ve kurumunda yetkili yöneticiler görür, çizelgede yalnız “İzinli” yazar.',
      'İmza: kaydettiğin imza. Dilekçe ve onay belgelerine eklemek için. Yalnız çizimi saklanır; basınç ve hız gibi biyometrik bilgi alınmaz.',
      'Onay kaydı: verdiğin her onay ve rette adın, görevin, tarih ve saat, talebin içeriğinin özeti. Kim neyi ne zaman onayladı sorusuna yanıt vermek için; sonradan değiştirilemez.',
      'Ekran kilidi: onaydan önce telefonun kilidini sorabilir. Uygulamaya yalnız “doğrulandı” bilgisi gelir; parmak izin, yüzün ve şifren gelmez.',
      'Cihaz: cihaz türü, uygulama sürümü ve hata kayıtları. Güncelleme göndermek ve güvenliği sağlamak için.',
    ],
  },
  {
    title: 'Yalnız sen istersen kullanılanlar',
    items: [
      'Konum: düğmeye bastığında bir kez okunur. Sunucuya gönderilmez, arka planda izlenmez.',
      'Telefon takvimi: nöbetlerin telefonundaki ayrı bir takvime yazılır. Öteki etkinliklerin okunmaz.',
      'Takvim linki: nöbet ve izin günlerin sunucuda bir dosyada durur. Linki bilen herkes görebilir; istediğinde kapatırsın.',
      'Takas panosu: ilana yazdıkların birimindeki personele görünür.',
      'Müsait günler: takas panosunda işaretlediğin günler adın ve grubunla birimindeki personele ve yöneticilere görünür. İstediğin an kaldırırsın.',
      'Anket: yanıtın yalnız toplam sayıya eklenir, hangi seçeneği işaretlediğin adınla saklanmaz. İkinci kez yanıtlanmasın diye yalnız yanıt verdiğin kaydedilir.',
      'T.C. kimlik numarası: yalnız güvenlik biriminde, nöbet çizelgesinin çıktısında adının altına yazılsın istersen kendin girersin. Sen ve biriminin çizelgesini düzenleyen ya da çıktısını alan yetkili yöneticiler görür. Bu sayfadan istediğin an silersin. Öteki birimlerde istenmez.',
      'Mikrofon ve kamera: yalnız sesle yazdırırken ya da belge eklerken açılır.',
    ],
  },
  {
    title: 'Bilgiler kimlere gider?',
    items: [
      'Kurumunda yetkili yöneticiler ve grup sorumluları, görevleri kadarını görür.',
      'Çizelgedeki adın, grubun, nöbet ve izin günlerin oturum açmış öteki kullanıcılara da görünür. Ana yönetici sınırlamayı açtığında yalnız onaylı personel ve yöneticiler, il ayrımını açtığında yalnız kendi ilindekiler görür.',
      'Hesabının onaylanması için adın ve e-posta adresin ana yöneticiye ve onun yetkilendirdiği süper yöneticilere gösterilir. Onaylanınca bu talep kaydı silinir.',
      'Veriler Google Firebase ve Google Cloud üzerinde saklanır. Bu sunucular yurt dışında olabilir.',
      'Sesle yazdırma ve belge okuma kullanırsan ses kaydı ya da görsel, çözülmesi için Google Gemini’ye gönderilir.',
      'Hava durumu için Open-Meteo’ya (yanıt vermezse wttr.in’e) yalnız seçtiğin ilin merkezi gider; adın ve konumun gitmez.',
      'Bilgilerin reklam için kullanılmaz ve satılmaz.',
    ],
  },
  {
    title: 'Hukuki dayanak',
    paragraphs: [
      'Hesap, görev ve onay kayıtları nöbet hizmetinin yürütülmesi, hukuki yükümlülük ve meşru menfaat için işlenir (m.5/2). Konum ve T.C. kimlik numarası gibi isteğe bağlı kullanımlarda önce açık rızan sorulur (m.5/1). Rıza vermemen uygulamanın öteki bölümlerini etkilemez.',
    ],
  },
  {
    title: 'Hakların (m.11)',
    paragraphs: [
      'Verinin işlenip işlenmediğini öğrenme, bilgi isteme, düzeltilmesini ya da silinmesini isteme, aktarıldığı kişileri bilme, itiraz etme ve zararının giderilmesini isteme hakkın var.',
      `Başvurunu ${CONTACT_EMAIL} adresine yazabilirsin; Kanun gereği en geç 30 gün içinde yanıtlanır.`,
    ],
  },
];

/** T.C. kimlik numarası girilmeden önce gösterilen açıklama */
export const IDENTITY_NUMBER_NOTICE: string[] = [
  'Numaran yalnız güvenlik nöbet çizelgesinin çıktısında, adının altına yazılır. Uygulamanın başka hiçbir yerinde istenmez ve gösterilmez. Veri sorumlusu çalıştığın kurumdur.',
  'Numaranı sen ve biriminin çizelgesini düzenleyen ya da çıktısını alan yetkili yöneticiler görür. Çıktıyı eline alan herkes de okuyabilir; o kâğıdın ya da dosyanın korunmasından çıktıyı alan kişi ve kurum sorumludur.',
  'Kayıt Google Firebase üzerinde saklanır; sunucular yurt dışında olabilir.',
  'Girmek zorunda değilsin. Girmezsen kâğıtta adının altı boş kalır, elle yazabilirsin. Numaranı istediğin an buradan silersin; daha önce alınmış çıktılar bundan etkilenmez.',
];

export const TERMS_OF_USE: LegalSection[] = [
  {
    title: 'Kullanım koşulları',
    items: [
      'Uygulama nöbet takibini kolaylaştırır; resmî belge kurumunun onayladığı çizelgedir.',
      'Uygulamadaki onay ve çizilen imza kurum içi onay kaydıdır; ıslak imza ya da güvenli elektronik imza yerine geçmez.',
      'Yalnız kendi hesabınla işlem yaparsın.',
      'Başka personelin bilgisini görev dışında kullanamaz, paylaşamazsın.',
      'Rapor ve belge eklerken yalnız istenen belgeyi yüklersin.',
      'T.C. kimlik numaranı yalnız kendin girersin; başkasının numarasını uygulamanın hiçbir yerine yazamazsın. Girdiğin numaranın doğruluğundan sen sorumlusun.',
    ],
  },
];
