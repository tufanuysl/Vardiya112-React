/**
 * Uygulamanın nereye bağlı olduğu. Başka projeye ya da sunucuya geçilirken kodda değişen tek dosya budur;
 * geri kalan adımlar docs/SUNUCU_TASIMA.md içindedir.
 */

/** Canlı Firebase projesi. Derleme ayarı eksikse ve güncelleme yayınlanırken bu ada bakılır. */
export const PRODUCTION_PROJECT_ID = 'vardiya112';

/** Uygulama içi güncellemelerin indirildiği depo. */
export const GITHUB_REPO = 'tufanuysl/Vardiya112-React';

/** Sunucu işlevlerinin varsayılan adresi (APK ve masaüstü için). `VITE_API_BASE_URL_PROD` verilirse o kullanılır. */
export const DEFAULT_API_HOST = 'ais-pre-5pef5obhvgovpp2guu4e54-398735320015.europe-west1.run.app';

/** Uygulamanın açıldığı ve güncelleme indirebildiği adresler. APK'nın açtığı adres MainActivity.java APP_HOST ile aynı kalmalıdır. */
export const APP_HOSTS = [
  DEFAULT_API_HOST,
  'ais-dev-5pef5obhvgovpp2guu4e54-398735320015.europe-west1.run.app',
  'ais-mob-5pef5obhvgovpp2guu4e54-398735320015.europe-west1.run.app',
  'vardiya112-210334845324.europe-west1.run.app',
  'vardiya112-695298772500.europe-west1.run.app',
  `${PRODUCTION_PROJECT_ID}.web.app`,
  `${PRODUCTION_PROJECT_ID}.firebaseapp.com`,
];
