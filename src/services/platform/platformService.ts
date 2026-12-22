// Centralized Platform Abstraction Layer (Web, PWA, Android & iOS via Capacitor)
// UI components should query this service instead of accessing window.Capacitor or UA strings directly.

import { DEFAULT_CLOUD_API_BASE } from '../../config/appConfig';

export type RuntimePlatform = 'web' | 'android' | 'ios';

export interface PlatformInfo {
  platform: RuntimePlatform;
  isNative: boolean;
  isWeb: boolean;
  isAndroid: boolean;
  isIOS: boolean;
  isStandalonePWA: boolean;
  isTouchDevice: boolean;
  isOnline: boolean;
}

interface CapacitorPluginHandle {
  [method: string]: (...args: any[]) => any;
}

interface CapacitorWindow extends Window {
  Capacitor?: {
    isNativePlatform?: () => boolean;
    getPlatform?: () => string;
    Plugins?: Record<string, CapacitorPluginHandle>;
  };
}

export function getCapacitorPlugins(): Record<string, any> | null {
  if (typeof window === 'undefined') return null;
  return (window as CapacitorWindow).Capacitor?.Plugins || null;
}

export function getNativePlugin<T = Record<string, any>>(pluginName: string): T | null {
  if (!isCapacitorNative()) return null;
  const plugins = getCapacitorPlugins();
  if (!plugins) return null;
  return (plugins[pluginName] as T | undefined) || null;
}

export function isCapacitorNative(): boolean {
  if (typeof window === 'undefined') return false;
  const cap = (window as CapacitorWindow).Capacitor;
  if (cap && typeof cap.isNativePlatform === 'function') {
    try {
      if (cap.isNativePlatform()) return true;
    } catch {
      // ignore
    }
  }
  const proto = window.location?.protocol || '';
  if (proto === 'capacitor:' || proto === 'ionic:' || proto === 'file:') {
    return true;
  }
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent || '' : '';
  if (/; wv\)/i.test(ua) && !window.location?.hostname?.endsWith('.run.app')) {
    return true;
  }
  if (
    (window.location?.hostname === 'localhost' || window.location?.hostname === '127.0.0.1') &&
    !window.location?.port && typeof cap?.isNativePlatform !== 'function'
  ) {
    return true;
  }
  return false;
}

export function getPlatformInfo(): PlatformInfo {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return {
      platform: 'web',
      isNative: false,
      isWeb: true,
      isAndroid: false,
      isIOS: false,
      isStandalonePWA: false,
      isTouchDevice: false,
      isOnline: true,
    };
  }

  const isNative = isCapacitorNative();
  const capPlatform = (window as CapacitorWindow).Capacitor?.getPlatform?.()?.toLowerCase() || '';
  const ua = navigator.userAgent || '';
  const maxTouchPoints = navigator.maxTouchPoints || 0;

  const isIOS =
    capPlatform === 'ios' ||
    /iPad|iPhone|iPod/i.test(ua) ||
    (navigator.platform === 'MacIntel' && maxTouchPoints > 1);
  const isAndroid = capPlatform === 'android' || /Android/i.test(ua);

  const platform: RuntimePlatform = isNative
    ? isIOS
      ? 'ios'
      : 'android'
    : 'web';

  const isStandalonePWA =
    Boolean(window.matchMedia?.('(display-mode: standalone)')?.matches) ||
    Boolean((navigator as unknown as { standalone?: boolean }).standalone);

  const isTouchDevice =
    maxTouchPoints > 0 || Boolean(window.matchMedia?.('(pointer: coarse)')?.matches);

  return {
    platform,
    isNative,
    isWeb: !isNative,
    isAndroid,
    isIOS,
    isStandalonePWA,
    isTouchDevice,
    isOnline: navigator.onLine !== false,
  };
}

export function getSafeDeviceSummary(): string {
  const info = getPlatformInfo();
  const viewport =
    typeof window !== 'undefined' ? `${window.innerWidth}x${window.innerHeight}` : '';
  const modeLabel = info.isNative
    ? `Capacitor-${info.platform}`
    : info.isStandalonePWA
    ? 'PWA'
    : 'Web';
  const osLabel = info.isIOS ? 'iOS' : info.isAndroid ? 'Android' : 'Desktop';
  return `${modeLabel} · ${osLabel}${viewport ? ` · ${viewport}` : ''}`.slice(0, 140);
}

/**
 * Configures native StatusBar & Keyboard appearance when running in Capacitor APK/IPA,
 * and keeps <meta name="theme-color"> synchronized on Web/PWA.
 */
export async function syncSystemChrome(options: {
  isLight: boolean;
  themeColorHex: string;
}): Promise<void> {
  if (typeof document !== 'undefined') {
    const metaTheme = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.content = options.themeColorHex;
    }
  }

  if (!isCapacitorNative()) return;

  const StatusBar = getNativePlugin('StatusBar');
  if (StatusBar) {
    try {
      if (typeof StatusBar.setStyle === 'function') {
        await StatusBar.setStyle({ style: options.isLight ? 'LIGHT' : 'DARK' });
      }
      if (typeof StatusBar.setBackgroundColor === 'function' && getPlatformInfo().isAndroid) {
        await StatusBar.setBackgroundColor({ color: options.themeColorHex });
      }
    } catch {
      // StatusBar plugin optional
    }
  }

  const Keyboard = getNativePlugin('Keyboard');
  if (Keyboard && typeof Keyboard.setAccessoryBarVisible === 'function' && getPlatformInfo().isIOS) {
    try {
      await Keyboard.setAccessoryBarVisible({ isVisible: true });
    } catch {
      // Keyboard plugin optional
    }
  }
}

export async function triggerHaptic(style: 'light' | 'medium' | 'heavy' = 'light'): Promise<void> {
  const Haptics = getNativePlugin('Haptics');
  if (Haptics && typeof Haptics.impact === 'function') {
    try {
      const mapped = style === 'heavy' ? 'HEAVY' : style === 'medium' ? 'MEDIUM' : 'LIGHT';
      await Haptics.impact({ style: mapped });
      return;
    } catch {
      // fall through
    }
  }
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate(style === 'heavy' ? 25 : style === 'medium' ? 15 : 8);
    } catch {
      // ignore
    }
  }
}

export function subscribeOnlineStatus(callback: (isOnline: boolean) => void): () => void {
  if (typeof window === 'undefined') return () => {};

  const handleOnline = () => callback(true);
  const handleOffline = () => callback(false);
  window.addEventListener('online', handleOnline);
  window.addEventListener('offline', handleOffline);

  let capRemove: (() => void) | null = null;
  const Network = getNativePlugin('Network');
  if (Network && typeof Network.addListener === 'function') {
    try {
      const maybePromise = Network.addListener(
        'networkStatusChange',
        (status: { connected?: boolean }) => {
          if (typeof status?.connected === 'boolean') {
            callback(status.connected);
          }
        }
      );
      if (maybePromise && typeof maybePromise.then === 'function') {
        maybePromise
          .then((handle: { remove?: () => void }) => {
            capRemove = () => handle?.remove?.();
          })
          .catch(() => {});
      } else if (maybePromise && typeof maybePromise.remove === 'function') {
        capRemove = () => maybePromise.remove();
      }
    } catch {
      // optional plugin
    }
  }

  return () => {
    window.removeEventListener('online', handleOnline);
    window.removeEventListener('offline', handleOffline);
    capRemove?.();
  };
}

export function subscribeAppLifecycle(callback: (isActive: boolean) => void): () => void {
  if (typeof document === 'undefined') return () => {};

  const handleVisibility = () => {
    callback(document.visibilityState === 'visible');
  };
  document.addEventListener('visibilitychange', handleVisibility);

  let capRemove: (() => void) | null = null;
  const CapApp = getNativePlugin('App');
  if (CapApp && typeof CapApp.addListener === 'function') {
    try {
      const maybePromise = CapApp.addListener(
        'appStateChange',
        (state: { isActive?: boolean }) => {
          if (typeof state?.isActive === 'boolean') {
            callback(state.isActive);
          }
        }
      );
      if (maybePromise && typeof maybePromise.then === 'function') {
        maybePromise
          .then((handle: { remove?: () => void }) => {
            capRemove = () => handle?.remove?.();
          })
          .catch(() => {});
      } else if (maybePromise && typeof maybePromise.remove === 'function') {
        capRemove = () => maybePromise.remove();
      }
    } catch {
      // optional plugin
    }
  }

  return () => {
    document.removeEventListener('visibilitychange', handleVisibility);
    capRemove?.();
  };
}

/**
 * Registers a centralized Android hardware back-button listener via @capacitor/app
 * (plus Cordova/WebView `backbutton` fallback). Returning `true` from `onBack` consumes
 * the event (e.g., closed a modal); returning `false` permits default/minimize behavior.
 */
export function subscribeHardwareBackButton(onBack: () => boolean): () => void {
  if (typeof document === 'undefined') return () => {};

  const handleDomBack = (e: Event) => {
    const handled = onBack();
    if (handled && typeof e.preventDefault === 'function') {
      e.preventDefault();
    }
  };
  document.addEventListener('backbutton', handleDomBack, false);

  let capRemove: (() => void) | null = null;
  const CapApp = getNativePlugin('App');
  if (CapApp && typeof CapApp.addListener === 'function') {
    try {
      const maybePromise = CapApp.addListener('backButton', (ev: { canGoBack?: boolean }) => {
        const handled = onBack();
        if (!handled) {
          if (ev?.canGoBack && typeof window !== 'undefined' && window.history.length > 1) {
            window.history.back();
          } else if (typeof CapApp.minimizeApp === 'function') {
            void CapApp.minimizeApp();
          } else if (typeof CapApp.exitApp === 'function') {
            void CapApp.exitApp();
          }
        }
      });
      if (maybePromise && typeof maybePromise.then === 'function') {
        maybePromise
          .then((handle: { remove?: () => void }) => {
            capRemove = () => handle?.remove?.();
          })
          .catch(() => {});
      } else if (maybePromise && typeof maybePromise.remove === 'function') {
        capRemove = () => maybePromise.remove();
      }
    } catch {
      // optional plugin
    }
  }

  return () => {
    document.removeEventListener('backbutton', handleDomBack, false);
    capRemove?.();
  };
}

export function isSafeExternalHttpUrl(rawUrl: string): boolean {
  try {
    const base =
      typeof window !== 'undefined' && window.location?.origin
        ? window.location.origin
        : DEFAULT_CLOUD_API_BASE;
    const parsed = new URL(rawUrl, base);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export async function openExternalSystemUrl(url: string): Promise<boolean> {
  if (!isSafeExternalHttpUrl(url)) {
    return false;
  }

  // 1. Native Android APK bridge (MainActivity$NativeBridge.openExternalUrl -> Intent.ACTION_VIEW)
  if (typeof window !== 'undefined') {
    const nativeBridge = (
      window as unknown as {
        VardiyaNativeBridge?: { openExternalUrl?: (targetUrl: string) => void };
      }
    ).VardiyaNativeBridge;
    if (nativeBridge && typeof nativeBridge.openExternalUrl === 'function') {
      try {
        nativeBridge.openExternalUrl(url);
        return true;
      } catch {
        // fall through
      }
    }
  }

  // 2. Capacitor Browser plugin (if present)
  const Browser = getNativePlugin('Browser');
  if (Browser && typeof Browser.open === 'function') {
    try {
      await Browser.open({ url });
      return true;
    } catch {
      // fall through
    }
  }

  // 3. Inside native Android WebView without bridge: direct navigation triggers DownloadListener / shouldOverrideUrlLoading
  // instead of target="_blank" (which opens WebView's "Google Güvenli Giriş" OAuth popup window)
  if (isCapacitorNative()) {
    try {
      window.location.href = url;
      return true;
    } catch {
      return false;
    }
  }

  // 4. Standard Web / PWA browser
  try {
    const link = document.createElement('a');
    link.href = url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    return true;
  } catch {
    try {
      window.location.href = url;
      return true;
    } catch {
      return false;
    }
  }
}
