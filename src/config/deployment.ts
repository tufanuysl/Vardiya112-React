/**
 * Uygulamanın nereye bağlı olduğu. Başka projeye ya da sunucuya geçilirken kodda değişen tek dosya budur;
 * geri kalan adımlar docs/SUNUCU_TASIMA.md içindedir.
 */

/** Canlı Firebase projesi. Derleme ayarı eksikse ve güncelleme yayınlanırken bu ada bakılır. */
export const PRODUCTION_PROJECT_ID = 'vardiya112';

/** Uygulama içi güncellemelerin indirildiği depo. */
export const GITHUB_REPO = 'tufanuysl/Vardiya112-React';

/**
 * Uygulamanın tarayıcıda ve hafif masaüstünde açıldığı sabit adres (Firebase Hosting). AI Studio kapalıyken de açılır.
 * Yalnız dosya sunar, sunucu işlevi çalıştırmaz. `scripts/publish-web.sh` ile yayınlanır.
 */
export const WEB_HOST = `${PRODUCTION_PROJECT_ID}.web.app`;
export const WEB_ORIGIN = `https://${WEB_HOST}`;

/** Aynı dosyalar iki adresten de açılır. */
export const STATIC_WEB_HOSTS = [WEB_HOST, `${PRODUCTION_PROJECT_ID}.firebaseapp.com`];

/**
 * Telefon kabuğunun (android-shell MainActivity.java APP_HOST) açtığı adres. Arayüz APK içinden gelir;
 * ağa yalnız Firebase'in giriş yardımcısı (/__/auth) için çıkılır, bunu da Firebase Hosting verir.
 */
export const PHONE_API_HOST = WEB_HOST;

/**
 * Uygulama ücretsiz Firebase (Spark) planında sunucusuz çalışır: veri, giriş ve kurallar Firebase'de,
 * arayüz Hosting'de. Sunucu (server.ts) yayında değildir; /api çağrıları ağa hiç çıkmadan
 * "bu sürümde yok" diye biter ve özellikler Firestore'daki karşılıklarını kullanır.
 */
export const APP_SERVER_ENABLED = false;

/** Android uygulamasının indirildiği adres (Hosting'deki dosya). */
export const APK_DOWNLOAD_URL = `${WEB_ORIGIN}/Vardiya112.apk`;

/** Aile için "nöbetteyim" sayfası (Hosting'deki sayfa, gizli kimlik # işaretinden sonra gelir). */
export const FAMILY_PAGE_URL = `${WEB_ORIGIN}/aile.html`;

/** Sunucu işlevlerinin varsayılan adresi (APK ve masaüstü için). `VITE_API_BASE_URL_PROD` verilirse o kullanılır. */
export const DEFAULT_API_HOST = 'ais-pre-5pef5obhvgovpp2guu4e54-398735320015.europe-west1.run.app';

/** Uygulamanın açıldığı ve güncelleme indirebildiği adresler. APK'nın açtığı adres MainActivity.java APP_HOST ile aynı kalmalıdır. */
export const APP_HOSTS = [
  DEFAULT_API_HOST,
  'ais-dev-5pef5obhvgovpp2guu4e54-398735320015.europe-west1.run.app',
  'ais-mob-5pef5obhvgovpp2guu4e54-398735320015.europe-west1.run.app',
  ...STATIC_WEB_HOSTS,
];
