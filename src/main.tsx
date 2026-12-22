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

async function bootstrapApplication(): Promise<void> {
  if (
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('desktop_auth_window') === '1'
  ) {
    await import('./mountDesktopAuth');
    return;
  }
  if (import.meta.env.DEV) {
    await clearInstalledOtaBundle();
    await import('./mountApp');
    return;
  }
  const otaBooted = await tryBootInstalledOtaBundle(HOST_VERSION_CODE, HOST_BUILD_ID);
  if (!otaBooted) {
    await import('./mountApp');
  }
}

void bootstrapApplication();
