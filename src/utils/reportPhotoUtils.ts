export interface ReportPhotoAttachment {
  attachmentName: string;
  attachmentType: string;
  attachmentDataUrl: string;
  sizeLabel: string;
}

export const MAX_REPORT_PHOTO_DATA_URL_LENGTH = 720_000;
const MAX_PDF_RAW_BYTES = 500 * 1024; // ~680 KB when base64-encoded

export function formatBytesTR(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${Math.round(kb)} KB`;
  return `${(kb / 1024).toFixed(1)} MB`;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Dosya okunamadı.'));
      }
    };
    reader.onerror = () => reject(new Error('Dosya okunurken hata oluştu.'));
    reader.readAsDataURL(file);
  });
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Görsel dosyası çözümlenemedi.'));
    img.src = src;
  });
}

function renderResizedJpeg(
  img: HTMLImageElement,
  maxDimension: number,
  quality: number
): string {
  const naturalW = img.naturalWidth || img.width || 1;
  const naturalH = img.naturalHeight || img.height || 1;
  const longest = Math.max(naturalW, naturalH);
  const scale = longest > maxDimension ? maxDimension / longest : 1;
  const targetW = Math.max(1, Math.round(naturalW * scale));
  const targetH = Math.max(1, Math.round(naturalH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Tarayıcı görsel işleme motoru başlatılamadı.');
  }
  // White backdrop prevents transparent PNGs from turning black in JPEG
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, targetW, targetH);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, targetW, targetH);

  return canvas.toDataURL('image/jpeg', quality);
}

function estimateDataUrlBytes(dataUrl: string): number {
  const commaIdx = dataUrl.indexOf(',');
  const base64Len = commaIdx >= 0 ? dataUrl.length - (commaIdx + 1) : dataUrl.length;
  return Math.round((base64Len * 3) / 4);
}

/**
 * Compresses an uploaded medical report photo (JPEG/PNG/WEBP/HEIC-decoded) on the client
 * so mobile camera shots (4-12 MB) become crisp, readable ~150-350 KB Data URLs that safely
 * persist inside Firestore documents (< 720 KB). Also supports small PDF files (<= 500 KB).
 */
export async function prepareReportPhotoAttachment(
  file: File
): Promise<ReportPhotoAttachment> {
  const rawName = (file.name || 'rapor_fotografi.jpg').trim().slice(0, 140);
  const mime = (file.type || '').toLowerCase();
  const isPdf = mime === 'application/pdf' || rawName.toLowerCase().endsWith('.pdf');
  const isImage =
    mime.startsWith('image/') ||
    /\.(jpe?g|png|webp|gif|bmp|heic|heif)$/i.test(rawName);

  if (!isImage && !isPdf) {
    throw new Error('Lütfen yalnızca fotoğraf (JPG, PNG, WEBP) veya küçük boyutlu PDF seçin.');
  }

  if (isPdf) {
    if (file.size > MAX_PDF_RAW_BYTES) {
      throw new Error(
        'PDF dosyası 500 KB sınırını aşıyor. Lütfen raporun fotoğrafını çekip yükleyin.'
      );
    }
    const dataUrl = await readFileAsDataUrl(file);
    if (dataUrl.length > MAX_REPORT_PHOTO_DATA_URL_LENGTH) {
      throw new Error('PDF boyutu sunucu sınırını aşıyor. Lütfen fotoğraf olarak yükleyin.');
    }
    return {
      attachmentName: rawName.endsWith('.pdf') ? rawName : `${rawName}.pdf`,
      attachmentType: 'application/pdf',
      attachmentDataUrl: dataUrl,
      sizeLabel: formatBytesTR(file.size),
    };
  }

  const rawDataUrl = await readFileAsDataUrl(file);
  const img = await loadImageElement(rawDataUrl);

  // Progressive crisp compression ladder for readable medical reports
  const attempts: Array<{ maxDim: number; quality: number }> = [
    { maxDim: 1440, quality: 0.8 },
    { maxDim: 1280, quality: 0.72 },
    { maxDim: 1080, quality: 0.64 },
    { maxDim: 920, quality: 0.56 },
  ];

  let bestDataUrl = '';
  for (const step of attempts) {
    const candidate = renderResizedJpeg(img, step.maxDim, step.quality);
    bestDataUrl = candidate;
    if (candidate.length <= MAX_REPORT_PHOTO_DATA_URL_LENGTH) {
      break;
    }
  }

  if (!bestDataUrl || bestDataUrl.length > MAX_REPORT_PHOTO_DATA_URL_LENGTH) {
    throw new Error('Rapor fotoğrafı sıkıştırılamadı. Lütfen daha küçük bir fotoğraf deneyin.');
  }

  const baseName = rawName.replace(/\.[^.]+$/, '') || 'rapor_fotografi';
  const finalName = `${baseName.slice(0, 120)}.jpg`;

  return {
    attachmentName: finalName,
    attachmentType: 'image/jpeg',
    attachmentDataUrl: bestDataUrl,
    sizeLabel: formatBytesTR(estimateDataUrlBytes(bestDataUrl)),
  };
}
