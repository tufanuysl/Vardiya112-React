import '@fontsource/plus-jakarta-sans/400.css';
import '@fontsource/plus-jakarta-sans/500.css';
import '@fontsource/plus-jakarta-sans/600.css';
import '@fontsource/plus-jakarta-sans/700.css';
import '@fontsource/plus-jakarta-sans/800.css';
import '@fontsource/outfit/500.css';
import '@fontsource/outfit/600.css';
import '@fontsource/outfit/700.css';
import '@fontsource/outfit/800.css';
import '@fontsource/outfit/900.css';
import '@fontsource/jetbrains-mono/500.css';
import '@fontsource/jetbrains-mono/700.css';
import { clearInstalledOtaBundle, tryBootInstalledOtaBundle } from './services/otaUpdateService';

const HOST_VERSION_CODE =
  typeof __APP_VERSION_CODE__ !== 'undefined' && __APP_VERSION_CODE__ > 0
    ? __APP_VERSION_CODE__
    : 30905;
const HOST_BUILD_ID =
  typeof __APP_BUILD_ID__ !== 'undefined' && __APP_BUILD_ID__ ? __APP_BUILD_ID__ : 'dev-live';

async function unregisterDevServiceWorkers(): Promise<void> {
  if (!import.meta.env.DEV || typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
    return;
  }
  try {
    const registrations = await navigator.serviceWorker.getRegistrations();
    await Promise.all(registrations.map((reg) => reg.unregister().catch(() => false)));
    if (typeof caches !== 'undefined') {
      const keys = await caches.keys();
      await Promise.all(keys.map((k) => caches.delete(k).catch(() => false)));
    }
  } catch {
    // Ignore SW cleanup errors in restricted iframes
  }
}

async function importWithRetry<T>(loader: () => Promise<T>): Promise<T> {
  try {
    return await loader();
  } catch {
    await new Promise((resolve) => setTimeout(resolve, 350));
    return loader();
  }
}

async function bootstrapApplication(): Promise<void> {
  await unregisterDevServiceWorkers();

  if (
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('desktop_auth_window') === '1'
  ) {
    await importWithRetry(() => import('./mountDesktopAuth'));
    return;
  }
  if (import.meta.env.DEV) {
    await clearInstalledOtaBundle();
    await importWithRetry(() => import('./mountApp'));
    return;
  }
  const otaBooted = await tryBootInstalledOtaBundle(HOST_VERSION_CODE, HOST_BUILD_ID);
  if (!otaBooted) {
    await importWithRetry(() => import('./mountApp'));
  }
}

void bootstrapApplication().catch((err) => {
  console.error('Uygulama başlatılamadı:', err);
  // index.html'deki açılış ekranı "Yeniden dene" düğmesini gösterir.
  (window as unknown as { __VARDIYA_BOOT_FAILED__?: () => void }).__VARDIYA_BOOT_FAILED__?.();
});
