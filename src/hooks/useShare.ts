import domtoimage from 'dom-to-image';
import { useCallback } from 'react';
import { dataUrlToBlob, saveOrShareFile } from '../services/files/fileService';

function canvasToPngBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    try {
      if (typeof canvas.toBlob === 'function') {
        canvas.toBlob(
          (blob) => {
            if (blob && blob.size > 100) {
              resolve(blob);
              return;
            }
            try {
              const fallbackDataUrl = canvas.toDataURL('image/png');
              resolve(dataUrlToBlob(fallbackDataUrl, 'image/png'));
            } catch (err) {
              reject(err);
            }
          },
          'image/png',
          1.0
        );
      } else {
        const dataUrl = canvas.toDataURL('image/png');
        resolve(dataUrlToBlob(dataUrl, 'image/png'));
      }
    } catch (err) {
      reject(err);
    }
  });
}

async function isValidPngBlob(blob: Blob): Promise<boolean> {
  if (!blob || blob.size < 64) return false;
  try {
    const headerBuf = await blob.slice(0, 8).arrayBuffer();
    const bytes = new Uint8Array(headerBuf);
    // Standard PNG magic header: 89 50 4E 47 0D 0A 1A 0A
    return (
      bytes.length >= 8 &&
      bytes[0] === 0x89 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x4e &&
      bytes[3] === 0x47
    );
  } catch {
    return blob.size > 100;
  }
}

interface DomToImageWithImpl {
  toPng: typeof domtoimage.toPng;
  impl?: {
    fontFaces?: {
      resolveAll?: () => Promise<string>;
    };
  };
}

function resolveCaptureBgColor(element: HTMLElement): string {
  try {
    const computed = window.getComputedStyle(element).backgroundColor;
    if (
      computed &&
      computed !== 'transparent' &&
      computed !== 'rgba(0, 0, 0, 0)'
    ) {
      return computed;
    }
  } catch {
    // Fallback below
  }
  const isDark = document.documentElement.classList.contains('dark');
  return isDark ? '#090D16' : '#F8FAFC';
}

async function captureElementAsPng(element: HTMLElement, bgcolor: string): Promise<string> {
  const baseFilter = (node: Node) => {
    return !(node instanceof HTMLElement && node.classList && node.classList.contains('no-share'));
  };

  // Bypass dom-to-image's external @font-face XHR fetcher, which causes
  // status:0 / 30000ms timeouts on cross-origin fonts.gstatic.com .woff2 URLs
  // in sandboxed iframes and Android WebViews.
  const dti = domtoimage as unknown as DomToImageWithImpl;
  const fontFacesImpl = dti.impl?.fontFaces;
  const originalResolveAll = fontFacesImpl?.resolveAll;

  if (fontFacesImpl && typeof originalResolveAll === 'function') {
    fontFacesImpl.resolveAll = () => Promise.resolve('');
  }

  const width = Math.max(element.scrollWidth, element.offsetWidth);
  const height = Math.max(element.scrollHeight, element.offsetHeight);

  try {
    return await domtoimage.toPng(element, {
      quality: 1.0,
      bgcolor,
      width,
      height,
      cacheBust: false,
      filter: baseFilter,
    });
  } finally {
    if (fontFacesImpl && typeof originalResolveAll === 'function') {
      fontFacesImpl.resolveAll = originalResolveAll;
    }
  }
}

async function deliverPngBlob(
  blob: Blob,
  fileName: string,
  mode: 'share' | 'download' = 'share',
  shareTitle = 'Vardiya 112',
  shareText = 'Vardiya 112 Takvim Görünümü'
): Promise<boolean> {
  const valid = await isValidPngBlob(blob);
  if (!valid) {
    return false;
  }

  const res = await saveOrShareFile({
    fileName,
    mimeType: 'image/png',
    blob,
    mode,
    title: shareTitle,
    text: shareText,
    dialogTitle: mode === 'download' ? 'Görseli Kaydet / Aç' : 'Nöbet Çizelgesini Paylaş',
    preferFileOpener: mode === 'download',
  });
  return res.ok;
}

async function deliverPdfBlob(
  blob: Blob,
  fileName: string,
  mode: 'share' | 'download' = 'download',
  shareTitle = 'Vardiya 112 Nöbet Çizelgesi',
  shareText = 'Aylık Resmi Nöbet Çizelgesi (PDF)'
): Promise<boolean> {
  if (!blob || blob.size < 100) return false;

  const res = await saveOrShareFile({
    fileName,
    mimeType: 'application/pdf',
    blob,
    mode,
    title: shareTitle,
    text: shareText,
    dialogTitle: mode === 'download' ? 'PDF Çizelgeyi Kaydet / Aç' : 'PDF Çizelgeyi Paylaş',
    preferFileOpener: mode === 'download',
  });
  return res.ok;
}

export const useShare = () => {
  const shareCanvas = useCallback(
    async (
      canvas: HTMLCanvasElement,
      fileName = 'nobet-cizelgesi.png',
      mode: 'share' | 'download' = 'share',
      precomputedDataUrl?: string
    ): Promise<boolean> => {
      try {
        const blob =
          precomputedDataUrl && precomputedDataUrl.startsWith('data:image/png;base64,')
            ? dataUrlToBlob(precomputedDataUrl, 'image/png')
            : await canvasToPngBlob(canvas);
        if (!blob || blob.size < 64) {
          return false;
        }
        const res = await saveOrShareFile({
          fileName,
          mimeType: 'image/png',
          blob,
          dataUrl: precomputedDataUrl,
          mode,
          title: 'Vardiya 112 Nöbet Çizelgesi',
          text: 'Vardiya 112 Aylık Nöbet Çizelgesi',
          dialogTitle: mode === 'download' ? 'Görseli Kaydet / Aç' : 'Nöbet Çizelgesini Paylaş',
          preferFileOpener: mode === 'download',
        });
        return res.ok;
      } catch {
        return false;
      }
    },
    []
  );

  const sharePdfBlob = useCallback(
    async (
      blob: Blob,
      fileName = 'nobet-cizelgesi.pdf',
      mode: 'share' | 'download' = 'download'
    ): Promise<boolean> => {
      try {
        return await deliverPdfBlob(
          blob,
          fileName,
          mode,
          'Vardiya 112 Nöbet Çizelgesi',
          'Aylık Resmi Nöbet Çizelgesi (PDF)'
        );
      } catch {
        return false;
      }
    },
    []
  );

  const shareElement = useCallback(
    async (element: HTMLElement, fileName = 'vardiya-durumu.png'): Promise<boolean> => {
      try {
        const bgcolor = resolveCaptureBgColor(element);
        const dataUrl = await captureElementAsPng(element, bgcolor);
        const blob = dataUrlToBlob(dataUrl, 'image/png');
        return await deliverPngBlob(blob, fileName, 'share');
      } catch {
        return false;
      }
    },
    []
  );

  return { shareElement, shareCanvas, sharePdfBlob };
};
