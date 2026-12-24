import React from 'react';
import { X } from 'lucide-react';
import { AppSettings } from '../types';
import { getActiveOtaRuntime } from '../services/otaUpdateService';

export const APP_VERSION_LABEL = typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : 'v3.9.7';

export interface AppReleaseBullet {
  lead?: string;
  text: string;
}

export interface AppReleaseNote {
  version: string;
  title: string;
  isLatest?: boolean;
  items: AppReleaseBullet[];
}

export const APP_RELEASE_HISTORY: AppReleaseNote[] = [
  {
    version: 'v4.3',
    title: 'Güvenli onay kaydı ve yeni illere hazırlık',
    isLatest: true,
    items: [
      { lead: 'Onay kaydı:', text: 'Her onay ve ret, kimin verdiği ve sunucu saatiyle ayrı kaydedilir; sonradan değiştirilemez.' },
      { lead: 'İçerik kontrolü:', text: 'Onaydan sonra talep değiştirilirse onay ekranında ve belgede görünür.' },
      { lead: 'Ekran kilidi:', text: 'Onaydan önce telefonun kilidini sorar (yeni APK gerekir).' },
      { lead: 'Nöbet takası:', text: 'Ana yönetici çizelgedeki kendi kaydını panodan bağlar.' },
      { lead: 'Şu an nöbette:', text: 'Güvenlik ve teknik yalnız o saatte çalışıyorsa görünür.' },
      { lead: 'Süper yöneticiler:', text: 'Ana yönetici bütün illerde yetkili kişileri ekler ve kaldırır.' },
      { lead: 'İl ayrımı:', text: 'Açıldığında herkes yalnız kendi ilinin çizelgesini görür.' },
    ],
  },
  {
    version: 'v4.2',
    title: 'Telefon takvimi, konum ve gizlilik',
    items: [
      { lead: 'Telefon takvimi:', text: 'Nöbetlerin tek dokunuşla telefonunun takvimine yazılır ve takvim açılır (yeni APK gerekir).' },
      { lead: 'Konum sayfası:', text: 'İlini bulma, gün doğumu, sıradaki nöbetinin havası, iş yerine uzaklık, yol tarifi ve konum gönderme.' },
      { lead: 'Gizlilik ve KVKK:', text: 'Konum sorulmadan önce açıklama çıkar; verdiğin izni geri alabilir, verilerinin silinmesini isteyebilirsin.' },
      { lead: 'Hesap onayı:', text: 'Yönetici personel hesaplarını onaylar; çizelgeyi yalnız onaylı hesaplara açabilir.' },
      { lead: 'Takvim:', text: 'Parmağını kaydırarak ay değiştirirsin. Bir grubu seçince yalnız o grubun nöbetleri görünür.' },
      { lead: 'Görünüm:', text: 'Gündüz temasında harita kaplamalı dünya, tek tip simgeler, daha okunur renkler.' },
      { lead: 'Öneri ve hata bildirimi:', text: 'Telefonunun e-posta uygulamasıyla gönderilir.' },
    ],
  },
  {
    version: 'v4.1',
    title: 'Nöbet kolaylıkları ve yeni Android uygulaması',
    items: [
      { lead: 'Nöbet takas panosu:', text: 'Devretmek istediğin nöbeti ilan edersin, kurumundan biri talip olur.' },
      { lead: 'Hatırlatmalar:', text: 'Nöbetten önceki akşam bildirimi, pazar akşamı haftalık özet ve nöbet alarmı.' },
      { lead: 'Kalan izin sayacı:', text: 'Yıllık izin hakkın, kullandığın, onay bekleyen ve kalan günün.' },
      { lead: 'Resmî tatiller:', text: 'Tatil ve bayram günleri takvimde işaretlenir, tatil nöbeti saatin toplanır.' },
      { lead: 'Takvim linki ve ana ekran bileşeni:', text: 'Nöbetlerin takvim uygulamasında ve telefonunun ana ekranında.' },
      { lead: 'Android uygulaması:', text: 'Bildirim, konum, kamera ve mikrofon izinleri, alarm ve dosya paylaşma çalışır.' },
      { lead: 'Tasarım:', text: 'Daha okunur takvim, geçiş animasyonları, yeni yükleme ekranları, sadeleşen ayarlar ve güncelleme sayfası.' },
    ],
  },
  {
    version: 'v4.0',
    title: 'Yönetim, onay ve güncelleme altyapısı',
    items: [
      { lead: 'Yönetici görevleri:', text: 'Her yöneticinin birimi, grubu ve izinleri ayrı ayrı tanımlanır.' },
      { lead: 'Grup sorumlusu onayı:', text: 'Gruplar arası nöbet değişiminde iki grubun sorumlusu da onay verir.' },
      { lead: 'Vekâlet:', text: 'Ana yönetici süreli vekâletle personel adına işlem yapar; her işlem geçmişe yazılır.' },
      { lead: 'Kişi bazlı birimler:', text: 'Güvenlik ve teknik gibi birimlerde çizelge kişilere göre işler.' },
      { lead: 'Güncelleme Merkezi:', text: 'Yeni sürümler uygulamanın içinden, senin onayınla kurulur.' },
      { lead: 'Bilgisayar uygulaması:', text: 'Windows ve Linux için masaüstü sürümü.' },
      { lead: 'Güvenlik:', text: 'Yetki kontrolleri ve sunucu kuralları sıkılaştırıldı.' },
    ],
  },
  {
    version: 'v3.9.7',
    title: 'Firebase ile uygulama içi güncelleme',
    items: [
      { text: 'Uyumlu cihazlarda yayınlanan ekran ve işlev değişikliklerini uygulamayı kaldırmadan alabilirsiniz.' },
    ],
  },
  {
    version: 'v3.9.6',
    title: 'Oturum gizliliği ve güncelleme yönetimi',
    items: [
      { text: 'Giriş yöntemi veya rol değiştiğinde şifre alanı temizlenir. Uygulama arka plana geçtiğinde şifre gizlenir.' },
      { text: 'Ana yönetici yayın durumunu kontrol edebilir, paketi ayrı olarak derleyebilir ve onay verdikten sonra güncellemeyi yayınlayabilir.' },
    ],
  },
  {
    version: 'v3.9.5',
    title: 'Personel Bazlı Ana Sayfa Kartları ve Dünya Nöbet İyileştirmesi',
    items: [
      {
        lead: 'Personel Bazlı Kutucuklarda İsim Gösterimi:',
        text: 'Personel bazlı çalışan birimlerin (Güvenlik, Teknik vb.) ana sayfadaki nöbet kutucuklarında grup numarası yerine ilgili personellerin ad ve soyadları düzenli ve okunaklı biçimde gösteriliyor.',
      },
      {
        lead: 'Diğer Kurumların Günlük Çalışanları ve Sade Nöbet Etiketi:',
        text: 'Dünya üzerinde aynı ildeki diğer kurumlarda o gün görev yapan personeller listeleniyor; anlık nöbetçi bulunmadığında "Nöbetçi Yok" kutucuğu kaldırılıyor, aktif nöbetçi varsa vardiya etiketi korunuyor.',
      },
    ],
  },
  {
    version: 'v3.9.4',
    title: 'Ana Yönetici ve Test Admini İçin Personel Paneli Girişi',
    items: [
      {
        lead: 'Kayıtlı Personel Bireysel Paneline Doğrudan Giriş:',
        text: 'Ana Yönetici ve Test Admini hesapları için yetkili oldukları kurumlardaki kayıtlı personellerin bireysel panellerini arama, seçme ve tek dokunuşla açıp görüntüleme özelliği eklendi.',
      },
      {
        lead: 'Hızlı Geçiş ve Yöneticiye Dönüş Şeridi:',
        text: 'Personel paneli incelenirken üst kısımda aktif personel bilgisi, başka personele hızlı geçiş ve tek dokunuşla yönetici paneline dönüş düğmesi eklendi.',
      },
    ],
  },
  {
    version: 'v3.9.3',
    title: 'Personel Bazlı Kurumlar İçin Sade Dünya Nöbet Görünümü',
    items: [
      {
        lead: 'Grup Numarası Olmadan Doğrudan Personel Gösterimi:',
        text: 'Güvenlik, Teknik ve diğer personel bazlı çalışan birimlerin personel sayfasında dünya üzerindeki nöbet alanında aktif grup numarası kaldırıldı; yalnızca görevdeki personeller gösteriliyor.',
      },
    ],
  },
  {
    version: 'v3.9.2',
    title: 'GPS İyileştirmesi, Takvim/Çıktı Düzeltmeleri ve Kurum Sorumlusu Yetkisi',
    items: [
      {
        lead: 'Hızlı GPS ve Yedek Konum Tespiti:',
        text: 'Web ve APK ortamlarında GPS konum alma mekanizması sunucu destekli IP yedeği ile güçlendirildi.',
      },
      {
        lead: 'Personel Takvimi ve Çıktı İyileştirmeleri:',
        text: 'Takvim üst butonları dengelendi, personel takvimindeki grup kutucukları kaldırıldı; nöbet çizelgesi PDF/PNG indirme ve paylaşım düğmeleri ile birime özel çıktı formatları düzeltildi.',
      },
      {
        lead: 'Yeni Kurum Sorumlusu Rolü ve Yetki Hiyerarşisi:',
        text: 'Kendi kurumunu yöneten Kurum Sorumlusu rolü eklendi; İdari Büro, Kalite Koordinasyon ve Kurum Müdürü yetkileri ile yönetici/personel geçiş kuralları ve veritabanı yedekleme konumu güncellendi.',
      },
    ],
  },
  {
    version: 'v3.9.1',
    title: 'Doğrudan Paylaşım, Tek Seferlik Drive Bağlantısı ve APK İmza Koruması',
    items: [
      {
        lead: 'Drive Olmadan Doğrudan Dosya Paylaşımı:',
        text: 'Takvim görseli ve belge paylaşımlarında Google Drive kayıt onayı ve link paylaşımı kaldırıldı; dosyalar doğrudan gerçek dosya olarak paylaşılıyor.',
      },
      {
        lead: 'APK Yayın Ayrımı ve Tek Seferlik Drive Bağlantısı:',
        text: 'Güncelleme yayınlama araçları APK içinden gizlendi; web yönetim panelinde tek seferlik Google Drive bağlantısı ve imza çakışmasını önleyen sabit APK sertifika doğrulaması eklendi.',
      },
    ],
  },
  {
    version: 'v3.9',
    title: 'Erişilebilirlik, 3B Performans, Durum Çubuğu Uyumu ve Nöbet Ekranı Güncellemesi',
    items: [
      {
        lead: 'Tam Ekran Gökyüzü ve Durum Çubuğu Uyumu:',
        text: 'Nöbet sekmesindeki kenar boşlukları kaldırılarak gökyüzü arka planı kenardan kenara genişletildi; üst sistem durum çubuğu rengi Gece Uzay ve Gündüz Açık temalarıyla kesintisiz bütünleştirildi.',
      },
      {
        lead: 'Yenilenen Nöbet Özeti ve Haftalık Çizgi:',
        text: 'Durum kartı doğal Türkçe ifadelerle sadeleştirildi, alt kısma bugünü vurgulayan tek çizgi haftalık nöbet şeridi, grup kutucuğuna "Sen" etiketi ve dinamik gün numaralı takvim ikonu eklendi.',
      },
      {
        lead: '3B Performans, Pil Tasarrufu ve Erişilebilirlik:',
        text: 'Arka planda render durdurma, "3B animasyonu kapat" seçeneği, kontrast ve dokunma alanı iyileştirmeleri ile Türkçe giriş/çevrimdışı hata ekranları eklendi.',
      },
    ],
  },
  {
    version: 'v3.8',
    title: 'Test Admini Yetki Sistemi, Duyuru İyileştirmeleri ve Mobil Yönetim Güncellemesi',
    items: [
      {
        lead: 'Test Admini Rolü ve Yetki Koruması:',
        text: 'Sistemi uçtan uca test edebilen ve kendi alt statüsünde kurum admini / grup sorumlusu tanımlayabilen Test Admini rolü eklendi. Ana Yönetici, Kurum Müdürü, İdari Büro ve Kalite Koordinasyon yetkileri sunucu güvenlik kurallarıyla koruma altına alındı.',
      },
      {
        lead: 'Duyuru Senkronizasyonu ve Bildirim Düzeltmeleri:',
        text: 'Yönetici duyuru rozetindeki hatalı sayaç giderildi; silinen eski duyuruların personel ekranına tekrar yüklenmesi tamamen önlendi.',
      },
      {
        lead: 'Mobil Yönetim, Takvim ve Personel Talep İyileştirmeleri:',
        text: 'Sadeleştirilmiş mobil yönetim arayüzü, takvim tabanlı ay seçimi, personel satırından doğrudan talep işleme ve ayrıştırılmış resmi izin kategorileri eklendi.',
      },
    ],
  },
  {
    version: 'v3.7',
    title: 'Android APK İndirme, Paylaşma, Konum (GPS) ve Alarm Sistemi İyileştirmeleri',
    items: [
      {
        lead: 'APK Dosya İndirme ve Paylaşım Ekranı:',
        text: 'Personel ve yönetici sayfalarındaki PDF, PNG, form ve yedek indirme/paylaşma düğmeleri Android APK içinde tam önizleme, WhatsApp/sistem paylaşımı ve Google Drive indirme desteğiyle yenilendi.',
      },
      {
        lead: 'Otomatik Konum (GPS) Desteği:',
        text: 'Android APK içinde GPS izni olmayan cihazlarda otomatik konum tespiti ile il, hava durumu ve güneş saati hesabı kesintisiz hale getirildi.',
      },
      {
        lead: 'Nöbet Alarmı ve Hatırlatıcı Sistemi:',
        text: 'Telefon alarmı kurma doğrudan Google Takvim hatırlatıcısına bağlandı; titreşimli bildirim desteği ve tek dokunuşla hatırlatıcı testi eklendi.',
      },
    ],
  },
  {
    version: 'v3.6',
    title: 'Personel Giriş Güvenliği, Hızlı Açılış, 60 FPS & Tam Ekran Kaydırma',
    items: [
      {
        lead: 'Kayıtlı Personel Doğrulaması:',
        text: 'Personel ekranına yalnızca kurum vardiya listesinde tanımlı 112 AÇM personellerinin giriş yapması zorunlu hale getirildi.',
      },
      {
        lead: 'Hızlı Açılış ve 60 FPS Akıcılık:',
        text: 'Android açılışındaki oturum beklemesi kaldırıldı, 3D animasyonlar 60 FPS akıcılığa çıkarıldı ve alt menü çubuğu yükseltildi.',
      },
      {
        lead: 'Tam Ekran Sayfa Kaydırma & Güncelleme İyileştirmesi:',
        text: 'Takvim ve ana ekranın her yerinden pürüzsüz sayfa kaydırma aktif edildi; hatalı güncelleme uyarı döngüsü giderildi.',
      },
    ],
  },
  {
    version: 'v3.3',
    title: 'Sunucuya Bağlı Canlı Güncelleme, Dilekçelerim & İmzalarım',
    items: [
      {
        lead: 'Sunucuya Bağlı Uygulama İçi Güncelleme:',
        text: 'Sunucuda yeni sürüm yayınlandığında kurulu cihazlar güncellemeyi otomatik algılar ve tek dokunuşla (PWA anlık yenileme veya güncel APK paketi ile) en son sürüme geçer.',
      },
      {
        lead: 'Dilekçelerim ve İmzalarım:',
        text: 'Onaylanan resmi izin, rapor ve nöbet değişimi dilekçeleri Ayarlar > Dilekçelerim altında arşivlenir; kayıtlı imza çizimlerinizi Ayarlar > İmzalarım sekmesinden yönetebilirsiniz.',
      },
      {
        lead: 'Sadeleştirilen Ayarlar ve Tema Seçici:',
        text: 'Yönetici ve personel ayar ekranları sadeleştirildi, tema seçimi kompakt ve göz yormayan yeni kartlarla yenilendi.',
      },
    ],
  },
  {
    version: 'v3.2',
    title: 'Canlı Ana Ekran, Güvenli Giriş & Takvim İyileştirmeleri',
    items: [
      {
        lead: 'Sabit Canlı Ana Ekran ve Kavisli Tarih:',
        text: 'Personel ana sayfası artık her zaman yalnızca bugünün canlı nöbet durumunu gösterir; takvimde başka günlere bakarken ana ekran değişmez. Bugünün tarihi 3B Dünya küresinin eğimine uyumlu şekilde üstte yer alır ve altındaki vardiya ilerleme çubuğu daha ince ve şık bir görünüme kavuştu.',
      },
      {
        lead: 'Anlık Teknik ve Güvenlik Nöbetçi Bilgisi:',
        text: 'Ana ekranda ve yönetici durum kartında yalnızca o saatte fiilen görevde olan Teknik ve Güvenlik personeli gösterilir; gündüz nöbeti olmayan saatlerde gereksiz bilgi görünmez. Yönetici durum kartı kurum değiştirildiğinde de tutarlı ve eksiksiz özet sunar.',
      },
      {
        lead: 'Daha Okunaklı Takvim ve Kişi/Grup Seçimi:',
        text: 'Takvim ekranındaki Bireysel / Genel geçişi küçültülüp kişi ve grup seçme alanı genişletildi; böylece personel adları ve gruplar dar ekranlarda bile kesilmeden rahatça okunur.',
      },
      {
        lead: 'Güvenli Oturum, KVKK Onayı ve Hızlı Giriş:',
        text: 'Giriş tamamlanmadan uygulamanın açılmasını engelleyen oturum koruması eklendi ve KVKK metni okunarak onaylanacak şekilde düzenlendi. Giriş ekranı sadeleştirildi, birim isimleri netleştirildi ve yönetici ayarlarına güvenli oturum çıkışı eklendi.',
      },
    ],
  },
  {
    version: 'v3.1',
    title: 'Resmi Çizelge, Belge Okuyucu & Yeni Tasarım',
    items: [
      {
        lead: 'Resmi Formatta Çizelge İndirme ve Paylaşma:',
        text: 'Aylık nöbet çizelgesini Valilik ve 112 logolu, birleşik izin şeritli, renkli açıklamalı ve Hazırlayan/Onaylayan imzalı resmi A4 düzeninde PDF veya görsel olarak indirebilir, paylaşabilir; başlık ve imza bilgilerini önizleme ekranından düzenleyebilirsiniz.',
      },
      {
        lead: 'Tam Ekran Tablo ve İki Parmakla Yakınlaştırma:',
        text: 'Çizelge ilk açılışta sağda boşluk kalmadan ekrana tam oturur; grup adları sol tarafta tek bir dikey sütunda toplanır ve tablo iki parmakla akıcı şekilde yakınlaştırılıp gezilebilir.',
      },
      {
        lead: 'Uygulama İçi PDF ve Belge Görüntüleyici:',
        text: 'Duyurulara eklenen PDF ve resmi yazılar cihazınıza indirmeye gerek kalmadan doğrudan uygulama içinde açılır ve iki parmakla büyütülerek rahatça okunur.',
      },
      {
        lead: 'Bireysel / Genel Takvim ve Akıllı Bildirimler:',
        text: 'Takvim üstünden tek dokunuşla kendi nöbetleriniz ile tüm kurum görünümü arasında geçiş yapabilir, okunan bildirimlerde sayacın otomatik kapanmasıyla daha temiz bir takip sağlayabilirsiniz.',
      },
      {
        lead: 'Sadeleştirilen Ayarlar ve Görünüm İyileştirmeleri:',
        text: 'Personel ve yönetici ayarları gereksiz karmaşadan arındırıldı, vardiya/grup yönetimi yönetici ekranına taşındı, veri sıfırlamaya onay koruması eklendi ve Dünya üzerindeki personel isimleri bölünmeden okunaklı hâle getirildi.',
      },
    ],
  },
  {
    version: 'v3.0',
    title: 'Kurumsal Takip ve Yönetici Paneli',
    items: [
      {
        text: 'Kurumlara özel canlı nöbet takibi, duyuru ekranı ve tam liste nöbet çizelgesi tablosu eklendi.',
      },
      {
        text: 'Personelin izin, icap ve nöbet değişimi taleplerinin yönetici onayıyla çizelgeye işlenmesi sağlandı.',
      },
    ],
  },
  {
    version: 'v2.0',
    title: '3D Nöbet Ekranı ve Akıllı Takvim',
    items: [
      {
        text: 'Ana ekrana 3 boyutlu dönen Dünya görünümü, canlı nöbet geri sayımı ve hava durumu eklendi.',
      },
      {
        text: 'Nöbet değişimi, izin işaretleme, hatırlatıcı bildirimler ve gece/gündüz temaları kullanıma sunuldu.',
      },
    ],
  },
  {
    version: 'v1.0',
    title: 'İlk Sürüm',
    items: [
      {
        text: '112 vardiya gruplarına göre nöbet günlerini otomatik hesaplayan sade takvim ve personel takip ekranıyla yola çıkıldı.',
      },
    ],
  },
];

interface DeveloperInfoModalProps {
  settings?: AppSettings;
  onDismiss: () => void;
}

export const DeveloperInfoModal: React.FC<DeveloperInfoModalProps> = ({ settings, onDismiss }) => {
  const isLight = settings?.theme === 'light';
  const activeVersionLabel = getActiveOtaRuntime()?.version || APP_VERSION_LABEL;

  return (
    <div
      onClick={onDismiss}
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-md flex items-center justify-center p-4 animate-fade-in"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-md rounded-3xl border shadow-2xl overflow-hidden transition-all ${
          isLight
            ? 'bg-white border-slate-200 text-slate-800'
            : 'bg-[#0F172A] border-slate-700 text-white'
        }`}
      >
        {/* Header */}
        <div
          className={`px-5 py-4 flex items-center justify-between border-b ${
            isLight ? 'border-slate-200 bg-slate-50' : 'border-slate-800 bg-slate-900/60'
          }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <img
              src="/vardiya112logo.png"
              alt="Vardiya 112"
              className="w-11 h-11 rounded-2xl border border-rose-500/40 object-cover shrink-0"
            />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-sm font-black tracking-tight">Vardiya 112</span>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-500/15 text-emerald-500 border border-emerald-500/25">
                  {activeVersionLabel}
                </span>
              </div>
              <div className="text-[11px] text-slate-400 truncate">
                Nöbet ve Vardiya Takip Uygulaması
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onDismiss}
            className={`p-1.5 rounded-full transition cursor-pointer ${
              isLight
                ? 'hover:bg-slate-200 text-slate-500 hover:text-slate-800'
                : 'hover:bg-slate-800 text-slate-400 hover:text-white'
            }`}
            aria-label="Kapat"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Simple, End-User-Friendly Content */}
        <div className="p-5 flex flex-col gap-3.5 max-h-[75vh] overflow-y-auto">
          <p
            className={`text-xs leading-relaxed ${
              isLight ? 'text-slate-600' : 'text-slate-300'
            }`}
          >
            Vardiya 112; nöbet usulü çalışan personelin vardiya günlerini, izinlerini, kurum
            duyurularını ve aylık nöbet çizelgelerini kolayca takip edebilmesi için hazırlanmıştır.
          </p>

          {/* Version History Timeline (v1.0 -> Latest) */}
          <div className="space-y-2.5">
            <div
              className={`text-[11px] font-extrabold uppercase tracking-wider ${
                isLight ? 'text-slate-500' : 'text-slate-400'
              }`}
            >
              İlk Sürümden Bugüne Neler Yapıldı?
            </div>

            {APP_RELEASE_HISTORY.map((rel) => (
              <div
                key={rel.version}
                className={`p-3.5 rounded-2xl border ${
                  rel.isLatest
                    ? isLight
                      ? 'bg-emerald-50/70 border-emerald-200 text-slate-700'
                      : 'bg-emerald-950/25 border-emerald-500/35 text-slate-200'
                    : isLight
                    ? 'bg-slate-50 border-slate-200/80 text-slate-700'
                    : 'bg-slate-900/50 border-slate-800 text-slate-300'
                }`}
              >
                <div className="flex items-center gap-2 mb-1.5">
                  <span
                    className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold ${
                      rel.isLatest
                        ? 'bg-emerald-600 text-white'
                        : isLight
                        ? 'bg-slate-200 text-slate-700'
                        : 'bg-slate-800 text-slate-300'
                    }`}
                  >
                    {rel.version}
                  </span>
                  <span className="text-xs font-bold">{rel.title}</span>
                </div>
                <ul className="text-[11.5px] space-y-1.5 leading-relaxed list-disc pl-4">
                  {rel.items.map((item, idx) => (
                    <li key={idx}>
                      {item.lead && <strong className="font-bold">{item.lead} </strong>}
                      {item.text}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>

          {/* Developer Footer */}
          <div
            className={`p-3 rounded-2xl border flex items-center gap-3 ${
              isLight
                ? 'bg-slate-50 border-slate-200 text-slate-700'
                : 'bg-slate-900/60 border-slate-800 text-slate-200'
            }`}
          >
            <div className="w-10 h-10 rounded-full overflow-hidden border-2 border-rose-500/70 bg-gradient-to-br from-rose-600 to-orange-500 shrink-0 flex items-center justify-center text-xs font-black tracking-tight text-white shadow-xs">
              112
            </div>
            <div className="min-w-0">
              <div className="text-xs font-extrabold truncate">Vardiya 112</div>
              <div className="text-[11px] text-slate-400 truncate">
                Uygulama Geliştirme Ekibi
              </div>
            </div>
          </div>

          {/* Close Button */}
          <button
            type="button"
            onClick={onDismiss}
            className="w-full py-2.5 rounded-2xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs shadow-md transition cursor-pointer"
          >
            Kapat
          </button>
        </div>
      </div>
    </div>
  );
};
