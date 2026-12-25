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

/** Telefon uygulamasının sunucusu. Sabit adres de sunucu işlevleri için buraya gider. */
export const PHONE_API_HOST = 'vardiya112-695298772500.europe-west1.run.app';

/**
 * Sunucunun vardiya112 projesindeki yeni adresi. Telefon kabuğu sayfayı hâlâ PHONE_API_HOST adresinde açar
 * (oturum ve telefondaki veriler o adrese bağlıdır); sunucu çağrıları bu adres sağlıklıysa buraya gider,
 * değilse eski sunucuya döner (appConfig.ts: refreshServerChoice).
 */
export const SERVER_API_HOST = 'vardiya112-210334845324.europe-west1.run.app';

/** Sunucu işlevlerinin varsayılan adresi (APK ve masaüstü için). `VITE_API_BASE_URL_PROD` verilirse o kullanılır. */
export const DEFAULT_API_HOST = 'ais-pre-5pef5obhvgovpp2guu4e54-398735320015.europe-west1.run.app';

/** Uygulamanın açıldığı ve güncelleme indirebildiği adresler. APK'nın açtığı adres MainActivity.java APP_HOST ile aynı kalmalıdır. */
export const APP_HOSTS = [
  DEFAULT_API_HOST,
  'ais-dev-5pef5obhvgovpp2guu4e54-398735320015.europe-west1.run.app',
  'ais-mob-5pef5obhvgovpp2guu4e54-398735320015.europe-west1.run.app',
  'vardiya112-210334845324.europe-west1.run.app',
  PHONE_API_HOST,
  ...STATIC_WEB_HOSTS,
];
