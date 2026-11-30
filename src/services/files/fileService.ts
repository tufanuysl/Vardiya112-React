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
}

export interface FileDeliveryResult {
  ok: boolean;
  method:
    | 'capacitor-file-opener'
    | 'capacitor-share'
    | 'web-share'
    | 'server-download'
    | 'blob-download'
    | 'cancelled'
    | 'failed';
  error?: string;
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

  const Filesystem = getNativePlugin('Filesystem');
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
    const FileOpener =
      getNativePlugin('FileOpener') || getNativePlugin('CapawesomeFileOpener');
    if (options.preferFileOpener && FileOpener) {
      try {
        if (typeof FileOpener.open === 'function') {
          await FileOpener.open({
            filePath: fileUri,
            contentType: options.mimeType,
          });
          return { handled: true, method: 'capacitor-file-opener' };
        }
        if (typeof FileOpener.openFile === 'function') {
          await FileOpener.openFile({
            path: fileUri,
            mimeType: options.mimeType,
          });
          return { handled: true, method: 'capacitor-file-opener' };
        }
      } catch {
        // Fall through to native Share Sheet
      }
    }

    // 2. Native Android/iOS Share Sheet via @capacitor/share
    const Share = getNativePlugin('Share');
    if (Share && typeof Share.share === 'function') {
      try {
        await Share.share({
          title: options.title || safeName,
          text: options.text,
          url: fileUri,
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

async function uploadForHttpDownload(
  mimeType: string,
  fileName: string,
  payload: { textContent?: string; base64Content?: string }
): Promise<{ downloadUrl: string; inlineUrl: string } | null> {
  try {
    if (mimeType === 'text/calendar' && payload.textContent) {
      const res = await apiPostJson<{ downloadUrl?: string; inlineUrl?: string }>(
        API_ENDPOINTS.CALENDAR_ICS,
        { icsContent: payload.textContent, filename: fileName },
        { timeoutMs: API_TIMEOUTS.UPLOAD_MS }
      );
      if (res.downloadUrl) {
        return { downloadUrl: res.downloadUrl, inlineUrl: res.inlineUrl || res.downloadUrl };
      }
    }

    if (mimeType === 'image/png' && payload.base64Content) {
      const res = await apiPostJson<{ downloadUrl?: string; inlineUrl?: string }>(
        API_ENDPOINTS.CALENDAR_IMAGE,
        { base64Data: payload.base64Content, filename: fileName },
        { timeoutMs: API_TIMEOUTS.UPLOAD_MS }
      );
      if (res.downloadUrl) {
        return { downloadUrl: res.downloadUrl, inlineUrl: res.inlineUrl || res.downloadUrl };
      }
    }

    if (mimeType === 'application/pdf' && payload.base64Content) {
      const res = await apiPostJson<{ downloadUrl?: string; inlineUrl?: string }>(
        API_ENDPOINTS.CALENDAR_PDF,
        { base64Data: payload.base64Content, filename: fileName },
        { timeoutMs: API_TIMEOUTS.UPLOAD_MS }
      );
      if (res.downloadUrl) {
        return { downloadUrl: res.downloadUrl, inlineUrl: res.inlineUrl || res.downloadUrl };
      }
    }
  } catch {
    // Offline or unauthenticated — fall through to client-side share/blob delivery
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

/**
 * Unified multi-platform file delivery for PDF, PNG, ICS, JSON, and DataURL attachments.
 * Order of execution:
 * 1) Capacitor Native Filesystem + FileOpener / Share Sheet (Android & iOS APKs/IPAs)
 * 2) Web Share API (when sharing, or on iOS Safari where direct anchor downloads often fail)
 * 3) Server-backed HTTP download (preserves exact filename/MIME on Android Chrome & iOS Safari)
 * 4) Offline Blob ObjectURL fallback
 */
export async function saveOrShareFile(options: FileDeliveryOptions): Promise<FileDeliveryResult> {
  try {
    const mode = options.mode || 'download';
    const platform = getPlatformInfo();

    let resolvedBlob = options.blob;
    let resolvedBase64 = options.base64Content;
    const resolvedText = options.textContent;

    if (!resolvedBlob) {
      if (options.dataUrl) {
        resolvedBlob = dataUrlToBlob(options.dataUrl, options.mimeType);
        if (!resolvedBase64 && options.dataUrl.includes(';base64,')) {
          resolvedBase64 = extractBase64FromDataUrl(options.dataUrl);
        }
      } else if (typeof resolvedText === 'string') {
        resolvedBlob = new Blob([resolvedText], { type: options.mimeType });
      } else if (typeof resolvedBase64 === 'string') {
        resolvedBlob = dataUrlToBlob(`data:${options.mimeType};base64,${resolvedBase64}`, options.mimeType);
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

    // 1. Native Capacitor path
    if (platform.isNative) {
      const nativeRes = await shareOrOpenNativeFile({
        fileName: options.fileName,
        mimeType: options.mimeType,
        textContent: typeof resolvedText === 'string' ? resolvedText : undefined,
        base64Content: typeof resolvedText === 'string' ? undefined : await ensureBase64(),
        title: options.title || options.fileName,
        text: options.text,
        dialogTitle: options.dialogTitle || options.title || 'Dosya İşlemi',
        preferFileOpener: options.preferFileOpener ?? mode === 'download',
      });
      if (nativeRes.handled) {
        return { ok: true, method: nativeRes.method || 'capacitor-share' };
      }

      // Native shell without Filesystem/Share plugins -> try server HTTP URL via system browser
      const uploaded = await uploadForHttpDownload(options.mimeType, options.fileName, {
        textContent: resolvedText,
        base64Content: typeof resolvedText === 'string' ? undefined : await ensureBase64(),
      });
      if (uploaded) {
        const target =
          platform.isIOS || mode === 'share' ? uploaded.inlineUrl : uploaded.downloadUrl;
        const opened = await openExternalSystemUrl(toAbsoluteApiUrl(target));
        if (opened) {
          return { ok: true, method: 'server-download' };
        }
      }
    }

    // 2. Web Share API (always preferred for 'share' mode, and helpful on iOS Safari)
    if (mode === 'share' || (platform.isIOS && options.mimeType !== 'text/calendar')) {
      try {
        const file = new File([resolvedBlob], options.fileName, { type: options.mimeType });
        if (
          typeof navigator !== 'undefined' &&
          typeof navigator.share === 'function' &&
          typeof navigator.canShare === 'function' &&
          navigator.canShare({ files: [file] })
        ) {
          await navigator.share({
            files: [file],
            title: options.title || options.fileName,
            text: options.text,
          });
          return { ok: true, method: 'web-share' };
        }
      } catch (shareErr: unknown) {
        const errName = shareErr instanceof Error ? shareErr.name : '';
        const errMsg = shareErr instanceof Error ? shareErr.message : String(shareErr);
        if (errName === 'AbortError' || /cancel|abort/i.test(errMsg)) {
          return { ok: true, method: 'cancelled' };
        }
        // Fall through to HTTP / Blob download
      }
    }

    // 3. Server-backed real HTTP download (prevents Android Chrome & iOS Safari extension stripping)
    if (
      options.mimeType === 'text/calendar' ||
      options.mimeType === 'image/png' ||
      options.mimeType === 'application/pdf'
    ) {
      const uploaded = await uploadForHttpDownload(options.mimeType, options.fileName, {
        textContent: resolvedText,
        base64Content: typeof resolvedText === 'string' ? undefined : await ensureBase64(),
      });
      if (uploaded) {
        const targetUrl =
          platform.isIOS && options.mimeType !== 'image/png'
            ? uploaded.inlineUrl
            : uploaded.downloadUrl;
        triggerAnchorDownload(toAbsoluteApiUrl(targetUrl), options.fileName, platform.isIOS, false);
        return { ok: true, method: 'server-download' };
      }
    }

    // 4. Offline Blob Download Fallback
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
