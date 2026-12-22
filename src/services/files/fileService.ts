// Centralized File Export, Download & Share Service (Web, PWA, Android & iOS via Capacitor)
// Ensures PDF, PNG, ICS, JSON, and announcement attachments work reliably on iOS Safari,
// Android Chrome, and Capacitor native shells without failing silently.

import { API_ENDPOINTS, API_TIMEOUTS } from '../../config/appConfig';
import { apiPostJson, toAbsoluteApiUrl } from '../api/apiClient';
import {
  getNativePlugin,
  getPlatformInfo,
  isCapacitorNative,
  openExternalSystemUrl,
} from '../platform/platformService';

export interface FileDeliveryOptions {
  fileName: string;
  mimeType: string;
  blob?: Blob;
  textContent?: string;
  base64Content?: string;
  dataUrl?: string;
  mode?: 'share' | 'download';
  title?: string;
  text?: string;
  dialogTitle?: string;
  preferFileOpener?: boolean;
  externalActionUrl?: string;
  externalActionLabel?: string;
}

export interface FileDeliveryResult {
  ok: boolean;
  method:
    | 'capacitor-file-opener'
    | 'capacitor-share'
    | 'native-sheet'
    | 'web-share'
    | 'server-download'
    | 'blob-download'
    | 'cancelled'
    | 'failed';
  error?: string;
}

export interface NativeFileFallbackPayload {
  id: string;
  fileName: string;
  mimeType: string;
  mode: 'share' | 'download';
  title: string;
  text?: string;
  blob: Blob;
  dataUrl?: string;
  textContent?: string;
  externalActionUrl?: string;
  externalActionLabel?: string;
}

export const NATIVE_FILE_FALLBACK_EVENT = 'vardiya112-native-file-fallback';

export function dispatchNativeFileFallback(payload: NativeFileFallbackPayload): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent<NativeFileFallbackPayload>(NATIVE_FILE_FALLBACK_EVENT, { detail: payload }));
}

export function subscribeNativeFileFallback(
  handler: (payload: NativeFileFallbackPayload) => void
): () => void {
  if (typeof window === 'undefined') return () => {};
  const listener = (event: Event) => {
    const custom = event as CustomEvent<NativeFileFallbackPayload>;
    if (custom?.detail) {
      handler(custom.detail);
    }
  };
  window.addEventListener(NATIVE_FILE_FALLBACK_EVENT, listener);
  return () => window.removeEventListener(NATIVE_FILE_FALLBACK_EVENT, listener);
}

export function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = String(reader.result || '');
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error('Dosya okunamadı.'));
    reader.readAsDataURL(blob);
  });
}

export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Dosya önizlemesi hazırlanamadı.'));
    reader.readAsDataURL(blob);
  });
}

export function dataUrlToBlob(dataUrl: string, fallbackMime = 'application/octet-stream'): Blob {
  const parts = dataUrl.split(',');
  const header = parts[0] || '';
  const body = parts[1] || '';
  const mimeMatch = header.match(/data:([^;]+)/i);
  const mime = mimeMatch ? mimeMatch[1] : fallbackMime;

  if (header.includes(';base64')) {
    if (!body) {
      throw new Error('Boş dosya verisi.');
    }
    const binary = atob(body.replace(/\s+/g, ''));
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new Blob([bytes], { type: mime });
  }

  return new Blob([decodeURIComponent(body)], { type: mime });
}

export function extractBase64FromDataUrl(dataUrl: string): string {
  const commaIdx = dataUrl.indexOf(',');
  return commaIdx >= 0 ? dataUrl.slice(commaIdx + 1).trim() : dataUrl.trim();
}

async function resolveCapacitorFilePlugins(): Promise<{
  Filesystem: any | null;
  FileOpener: any | null;
  Share: any | null;
}> {
  if (!isCapacitorNative()) {
    return { Filesystem: null, FileOpener: null, Share: null };
  }
  let Filesystem = getNativePlugin('Filesystem');
  if (!Filesystem) {
    try {
      const mod = await import('@capacitor/filesystem');
      Filesystem = mod.Filesystem;
    } catch {
      Filesystem = null;
    }
  }

  let FileOpener = getNativePlugin('FileOpener') || getNativePlugin('CapawesomeFileOpener');
  if (!FileOpener) {
    try {
      const mod = await import('@capawesome-team/capacitor-file-opener');
      FileOpener = mod.FileOpener;
    } catch {
      FileOpener = null;
    }
  }

  let Share = getNativePlugin('Share');
  if (!Share) {
    try {
      const mod = await import('@capacitor/share');
      Share = mod.Share;
    } catch {
      Share = null;
    }
  }

  return { Filesystem, FileOpener, Share };
}

export async function shareOrOpenNativeFile(options: {
  fileName: string;
  mimeType: string;
  textContent?: string;
  base64Content?: string;
  title?: string;
  text?: string;
  dialogTitle?: string;
  preferFileOpener?: boolean;
}): Promise<{ handled: boolean; method?: FileDeliveryResult['method'] }> {
  if (!isCapacitorNative()) {
    return { handled: false };
  }

  const { Filesystem, FileOpener, Share } = await resolveCapacitorFilePlugins();
  if (!Filesystem || typeof Filesystem.writeFile !== 'function') {
    return { handled: false };
  }

  try {
    const safeName = options.fileName.replace(/[/\\?%*:|"<>]/g, '_');
    const writeParams: Record<string, unknown> = {
      path: safeName,
      directory: 'CACHE',
      recursive: true,
    };

    if (typeof options.base64Content === 'string') {
      writeParams.data = options.base64Content;
    } else {
      writeParams.data = options.textContent || '';
      writeParams.encoding = 'utf8';
    }

    const writeRes = await Filesystem.writeFile(writeParams);
    let fileUri: string | undefined = writeRes?.uri;

    if (!fileUri && typeof Filesystem.getUri === 'function') {
      const uriRes = await Filesystem.getUri({
        path: safeName,
        directory: 'CACHE',
      });
      fileUri = uriRes?.uri;
    }

    if (!fileUri) {
      return { handled: false };
    }

    // 1. Prefer direct native FileOpener when opening .ics / .pdf directly
    if (options.preferFileOpener && FileOpener) {
      try {
        if (typeof FileOpener.openFile === 'function') {
          await FileOpener.openFile({
            path: fileUri,
            mimeType: options.mimeType,
          });
          return { handled: true, method: 'capacitor-file-opener' };
        }
        if (typeof FileOpener.open === 'function') {
          await FileOpener.open({
            filePath: fileUri,
            contentType: options.mimeType,
          });
          return { handled: true, method: 'capacitor-file-opener' };
        }
      } catch {
        // Fall through to native Share Sheet
      }
    }

    // 2. Native Android/iOS Share Sheet via @capacitor/share (files array without conflicting url)
    if (Share && typeof Share.share === 'function') {
      try {
        await Share.share({
          title: options.title || safeName,
          text: options.text,
          files: [fileUri],
          dialogTitle: options.dialogTitle || options.title || 'Paylaş',
        });
        return { handled: true, method: 'capacitor-share' };
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        if (/cancel|abort|dismiss/i.test(msg)) {
          return { handled: true, method: 'cancelled' };
        }
      }
    }

    return { handled: false };
  } catch {
    return { handled: false };
  }
}

interface VardiyaFileBridgeWindow extends Window {
  VardiyaNativeBridge?: {
    shareFile?: (base64: string, fileName: string, mimeType: string, title: string) => void;
    shareText?: (title: string, text: string, url: string) => void;
  };
}

export async function uploadForHttpDownload(
  mimeType: string,
  fileName: string,
  payload: { textContent?: string; base64Content?: string },
  timeoutMs: number = API_TIMEOUTS.UPLOAD_MS
): Promise<{ downloadUrl: string; inlineUrl: string; shareUrl?: string } | null> {
  const cleanMime = mimeType.split(';')[0].trim().toLowerCase();
  try {
    if (cleanMime === 'text/calendar' && payload.textContent) {
      const res = await apiPostJson<{
        downloadUrl?: string;
        inlineUrl?: string;
        shareUrl?: string;
      }>(
        API_ENDPOINTS.CALENDAR_ICS,
        { icsContent: payload.textContent, filename: fileName },
        { timeoutMs }
      );
      if (res.downloadUrl) {
        return {
          downloadUrl: res.downloadUrl,
          inlineUrl: res.inlineUrl || res.downloadUrl,
          shareUrl: res.shareUrl,
        };
      }
    }

    if (
      (cleanMime === 'image/png' || cleanMime === 'image/jpeg' || cleanMime === 'image/webp') &&
      payload.base64Content
    ) {
      const res = await apiPostJson<{
        downloadUrl?: string;
        inlineUrl?: string;
        shareUrl?: string;
      }>(
        API_ENDPOINTS.CALENDAR_IMAGE,
        { base64Data: payload.base64Content, filename: fileName },
        { timeoutMs }
      );
      if (res.downloadUrl) {
        return {
          downloadUrl: res.downloadUrl,
          inlineUrl: res.inlineUrl || res.downloadUrl,
          shareUrl: res.shareUrl,
        };
      }
    }

    if (cleanMime === 'application/pdf' && payload.base64Content) {
      const res = await apiPostJson<{
        downloadUrl?: string;
        inlineUrl?: string;
        shareUrl?: string;
      }>(
        API_ENDPOINTS.CALENDAR_PDF,
        { base64Data: payload.base64Content, filename: fileName },
        { timeoutMs }
      );
      if (res.downloadUrl) {
        return {
          downloadUrl: res.downloadUrl,
          inlineUrl: res.inlineUrl || res.downloadUrl,
          shareUrl: res.shareUrl,
        };
      }
    }
  } catch {
    // Offline or server unavailable — fall through to client-side share/sheet delivery
  }
  return null;
}

function triggerAnchorDownload(href: string, fileName: string, isIOS: boolean, revokeAfter = false): void {
  const a = document.createElement('a');
  a.href = href;
  if (!isIOS) {
    a.download = fileName;
  }
  a.rel = 'noopener noreferrer';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  if (revokeAfter) {
    window.setTimeout(() => {
      URL.revokeObjectURL(href);
    }, 60_000);
  }
}

async function tryWebShareFile(
  blob: Blob,
  fileName: string,
  mimeType: string,
  title: string,
  text?: string
): Promise<'shared' | 'cancelled' | 'unsupported'> {
  try {
    if (typeof navigator === 'undefined' || typeof navigator.share !== 'function') {
      return 'unsupported';
    }
    const file = new File([blob], fileName, { type: mimeType });
    if (typeof navigator.canShare === 'function' && !navigator.canShare({ files: [file] })) {
      return 'unsupported';
    }
    await navigator.share({
      files: [file],
      title,
      text,
    });
    return 'shared';
  } catch (shareErr: unknown) {
    const errName = shareErr instanceof Error ? shareErr.name : '';
    const errMsg = shareErr instanceof Error ? shareErr.message : String(shareErr);
    if (errName === 'AbortError' || /cancel|abort/i.test(errMsg)) {
      return 'cancelled';
    }
    return 'unsupported';
  }
}

/**
 * Unified multi-platform direct file delivery for PDF, PNG, JPEG, ICS, JSON, and HTML attachments.
 * Never prompts for Google Drive upload or link sharing.
 */
export async function saveOrShareFile(options: FileDeliveryOptions): Promise<FileDeliveryResult> {
  try {
    const mode = options.mode || 'download';
    const platform = getPlatformInfo();
    const cleanMime = (options.mimeType || 'application/octet-stream').split(';')[0].trim().toLowerCase();

    let resolvedBlob = options.blob;
    let resolvedBase64 = options.base64Content;
    let resolvedText = options.textContent;
    let resolvedDataUrl = options.dataUrl;

    if (!resolvedBlob) {
      if (resolvedDataUrl) {
        resolvedBlob = dataUrlToBlob(resolvedDataUrl, options.mimeType);
        if (!resolvedBase64 && resolvedDataUrl.includes(';base64,')) {
          resolvedBase64 = extractBase64FromDataUrl(resolvedDataUrl);
        }
      } else if (typeof resolvedText === 'string') {
        resolvedBlob = new Blob([resolvedText], { type: options.mimeType });
      } else if (typeof resolvedBase64 === 'string') {
        resolvedBlob = dataUrlToBlob(`data:${cleanMime};base64,${resolvedBase64}`, options.mimeType);
      }
    }

    if (!resolvedBlob || resolvedBlob.size === 0) {
      return { ok: false, method: 'failed', error: 'İndirilecek dosya içeriği boş.' };
    }

    const ensureBase64 = async (): Promise<string> => {
      if (resolvedBase64) return resolvedBase64;
      resolvedBase64 = await blobToBase64(resolvedBlob!);
      return resolvedBase64;
    };

    const ensureDataUrl = async (): Promise<string> => {
      if (resolvedDataUrl) return resolvedDataUrl;
      if (resolvedBase64) {
        resolvedDataUrl = `data:${cleanMime};base64,${resolvedBase64}`;
        return resolvedDataUrl;
      }
      resolvedDataUrl = await blobToDataUrl(resolvedBlob!);
      return resolvedDataUrl;
    };

    const isDirectServerSupported =
      cleanMime === 'text/calendar' ||
      cleanMime === 'image/png' ||
      cleanMime === 'image/jpeg' ||
      cleanMime === 'image/webp' ||
      cleanMime === 'application/pdf';

    // 1. Native Android/iOS APK path
    if (platform.isNative) {
      // 1a. Optional native file bridge (if compiled into APK shell)
      if (typeof window !== 'undefined') {
        const bridge = (window as VardiyaFileBridgeWindow).VardiyaNativeBridge;
        if (mode === 'share' && bridge && typeof bridge.shareFile === 'function') {
          try {
            bridge.shareFile(
              await ensureBase64(),
              options.fileName,
              cleanMime,
              options.title || options.fileName
            );
            return { ok: true, method: 'capacitor-share' };
          } catch {
            // Fall through
          }
        }
      }

      // 1b. Capacitor Filesystem + FileOpener / Share plugin
      const nativeRes = await shareOrOpenNativeFile({
        fileName: options.fileName,
        mimeType: options.mimeType,
        textContent: typeof resolvedText === 'string' ? resolvedText : undefined,
        base64Content: typeof resolvedText === 'string' ? undefined : await ensureBase64(),
        title: options.title || options.fileName,
        text: options.text,
        dialogTitle: options.dialogTitle || options.title || 'Paylaş',
        preferFileOpener: options.preferFileOpener ?? mode === 'download',
      });
      if (nativeRes.handled) {
        return { ok: true, method: nativeRes.method || 'capacitor-share' };
      }

      // 1c. Try direct Web Share API Level 2 (works immediately if WebView supports file sharing)
      if (mode === 'share') {
        const webShareRes = await tryWebShareFile(
          resolvedBlob,
          options.fileName,
          cleanMime,
          options.title || options.fileName,
          options.text
        );
        if (webShareRes === 'shared') {
          return { ok: true, method: 'web-share' };
        }
        if (webShareRes === 'cancelled') {
          return { ok: true, method: 'cancelled' };
        }
      }

      // 1d. Direct native text share for text/JSON payloads (zero modal)
      if (
        mode === 'share' &&
        (cleanMime.startsWith('text/') || cleanMime === 'application/json') &&
        cleanMime !== 'text/html'
      ) {
        const textBody =
          typeof resolvedText === 'string' ? resolvedText : await resolvedBlob.text().catch(() => '');
        const bridge =
          typeof window !== 'undefined'
            ? (window as VardiyaFileBridgeWindow).VardiyaNativeBridge
            : undefined;
        if (textBody && bridge && typeof bridge.shareText === 'function') {
          try {
            bridge.shareText(options.title || options.fileName, textBody, '');
            return { ok: true, method: 'capacitor-share' };
          } catch {
            // Fall through
          }
        }
      }

      // 1e. Ephemeral server-backed direct file share/download handoff (no Google Drive, no link shared)
      if (isDirectServerSupported) {
        const uploaded = await uploadForHttpDownload(
          cleanMime,
          options.fileName,
          {
            textContent: resolvedText,
            base64Content: typeof resolvedText === 'string' ? undefined : await ensureBase64(),
          },
          10_000
        );
        if (uploaded) {
          const target =
            mode === 'share' && uploaded.shareUrl
              ? uploaded.shareUrl
              : platform.isIOS
              ? uploaded.inlineUrl
              : uploaded.downloadUrl;
          const opened = await openExternalSystemUrl(toAbsoluteApiUrl(target));
          if (opened) {
            return { ok: true, method: 'server-download' };
          }
        }
      }

      // 1f. Offline fallback preview sheet (Drive-free)
      if (
        typeof resolvedText !== 'string' &&
        (cleanMime.startsWith('text/') || cleanMime === 'application/json')
      ) {
        try {
          resolvedText = await resolvedBlob.text();
        } catch {
          // ignore
        }
      }

      const previewDataUrl =
        cleanMime.startsWith('image/') || cleanMime === 'application/pdf'
          ? await ensureDataUrl()
          : resolvedDataUrl;

      dispatchNativeFileFallback({
        id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        fileName: options.fileName,
        mimeType: cleanMime,
        mode,
        title: options.title || options.fileName,
        text: options.text,
        blob: resolvedBlob,
        dataUrl: previewDataUrl,
        textContent: resolvedText,
        externalActionUrl: options.externalActionUrl,
        externalActionLabel: options.externalActionLabel,
      });
      return { ok: true, method: 'native-sheet' };
    }

    // 2. Web Share API (always preferred for 'share' mode, and helpful on iOS Safari)
    if (mode === 'share' || (platform.isIOS && cleanMime !== 'text/calendar')) {
      const webShareRes = await tryWebShareFile(
        resolvedBlob,
        options.fileName,
        cleanMime,
        options.title || options.fileName,
        options.text
      );
      if (webShareRes === 'shared') {
        return { ok: true, method: 'web-share' };
      }
      if (webShareRes === 'cancelled') {
        return { ok: true, method: 'cancelled' };
      }
    }

    // 3. Server-backed real HTTP download ONLY on mobile browsers (prevents Android Chrome & iOS Safari extension stripping)
    if (isDirectServerSupported && (platform.isAndroid || platform.isIOS)) {
      const uploaded = await uploadForHttpDownload(
        cleanMime,
        options.fileName,
        {
          textContent: resolvedText,
          base64Content: typeof resolvedText === 'string' ? undefined : await ensureBase64(),
        },
        10_000
      );
      if (uploaded) {
        const targetUrl =
          platform.isIOS && !cleanMime.startsWith('image/')
            ? uploaded.inlineUrl
            : uploaded.downloadUrl;
        triggerAnchorDownload(toAbsoluteApiUrl(targetUrl), options.fileName, platform.isIOS, false);
        return { ok: true, method: 'server-download' };
      }
    }

    // 4. Instant Local Blob Download (Desktop Web primary & Mobile Web offline fallback)
    const objectUrl = URL.createObjectURL(resolvedBlob);
    triggerAnchorDownload(objectUrl, options.fileName, false, true);
    return { ok: true, method: 'blob-download' };
  } catch (err: unknown) {
    return {
      ok: false,
      method: 'failed',
      error:
        err instanceof Error && err.message
          ? err.message
          : 'Dosya indirilemedi veya paylaşılamadı. Lütfen tekrar deneyin.',
    };
  }
}

