// Centralized Share & Clipboard Service (Web, PWA, Android & iOS via Capacitor)

import { saveOrShareFile, type FileDeliveryOptions, type FileDeliveryResult } from '../files/fileService';
import { getNativePlugin } from '../platform/platformService';

interface VardiyaBridgeWindow extends Window {
  VardiyaNativeBridge?: {
    shareText?: (title: string, text: string, url: string) => void;
    copyToClipboard?: (text: string) => void;
  };
}

export async function shareTextOrCopy(options: {
  title?: string;
  text: string;
  url?: string;
}): Promise<{ ok: boolean; method: 'capacitor-share' | 'web-share' | 'clipboard' | 'failed' }> {
  if (typeof window !== 'undefined') {
    const bridge = (window as VardiyaBridgeWindow).VardiyaNativeBridge;
    if (bridge && typeof bridge.shareText === 'function') {
      try {
        bridge.shareText(options.title || 'Vardiya 112', options.text || '', options.url || '');
        return { ok: true, method: 'capacitor-share' };
      } catch {
        // fall through
      }
    }
  }

  const Share = getNativePlugin('Share');
  if (Share && typeof Share.share === 'function') {
    try {
      await Share.share({
        title: options.title,
        text: options.text,
        url: options.url,
        dialogTitle: options.title || 'Paylaş',
      });
      return { ok: true, method: 'capacitor-share' };
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      if (/cancel|abort|dismiss/i.test(msg)) {
        return { ok: true, method: 'capacitor-share' };
      }
    }
  }

  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      await navigator.share({
        title: options.title,
        text: options.text,
        url: options.url,
      });
      return { ok: true, method: 'web-share' };
    } catch (err: unknown) {
      const errName = err instanceof Error ? err.name : '';
      if (errName === 'AbortError') {
        return { ok: true, method: 'web-share' };
      }
    }
  }

  const copied = await copyTextToClipboard(options.text);
  return { ok: copied, method: copied ? 'clipboard' : 'failed' };
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
  if (typeof window !== 'undefined') {
    const bridge = (window as VardiyaBridgeWindow).VardiyaNativeBridge;
    if (bridge && typeof bridge.copyToClipboard === 'function') {
      try {
        bridge.copyToClipboard(text);
        return true;
      } catch {
        // fall through
      }
    }
  }

  const CapClipboard = getNativePlugin('Clipboard');
  if (CapClipboard && typeof CapClipboard.write === 'function') {
    try {
      await CapClipboard.write({ string: text });
      return true;
    } catch {
      // fall through
    }
  }

  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // fall through to textarea copy
    }
  }

  if (typeof document !== 'undefined') {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.focus();
      ta.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return ok;
    } catch {
      return false;
    }
  }
  return false;
}

export function shareFile(options: Omit<FileDeliveryOptions, 'mode'>): Promise<FileDeliveryResult> {
  return saveOrShareFile({ ...options, mode: 'share' });
}

export function downloadFile(
  options: Omit<FileDeliveryOptions, 'mode'>
): Promise<FileDeliveryResult> {
  return saveOrShareFile({ ...options, mode: 'download' });
}
