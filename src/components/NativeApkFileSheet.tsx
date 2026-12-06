import React, { useEffect, useState } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import {
  Calendar,
  Check,
  CloudUpload,
  Copy,
  Download,
  ExternalLink,
  FileText,
  Image as ImageIcon,
  Loader2,
  Share2,
  X,
} from 'lucide-react';
import {
  NativeFileFallbackPayload,
  subscribeNativeFileFallback,
} from '../services/files/fileService';
import { copyTextToClipboard, shareTextOrCopy } from '../services/share/shareService';
import { openExternalSystemUrl } from '../services/platform/platformService';
import {
  connectGoogleDriveWithOAuth,
  getDriveAccessToken,
  getTurkishAuthErrorMessage,
} from '../firebase';
import {
  DriveDocumentUploadResult,
  uploadDocumentToUserDrive,
} from '../services/driveApkService';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

interface NativeApkFileSheetProps {
  isLight: boolean;
  onTriggerToast?: (title: string, message: string) => void;
}

function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const NativeApkFileSheet: React.FC<NativeApkFileSheetProps> = ({
  isLight,
  onTriggerToast,
}) => {
  const [payload, setPayload] = useState<NativeFileFallbackPayload | null>(null);
  const [pdfPageImages, setPdfPageImages] = useState<string[]>([]);
  const [renderingPdf, setRenderingPdf] = useState(false);
  const [pdfError, setPdfError] = useState('');
  const [copiedOk, setCopiedOk] = useState(false);
  const [confirmDriveAction, setConfirmDriveAction] = useState<null | 'download' | 'share'>(null);
  const [driveUploading, setDriveUploading] = useState(false);
  const [driveResult, setDriveResult] = useState<DriveDocumentUploadResult | null>(null);
  const [statusMessage, setStatusMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');

  useEffect(() => {
    return subscribeNativeFileFallback((nextPayload) => {
      setPayload(nextPayload);
      setPdfPageImages([]);
      setRenderingPdf(false);
      setPdfError('');
      setCopiedOk(false);
      setConfirmDriveAction(null);
      setDriveUploading(false);
      setDriveResult(null);
      setStatusMessage('');
      setErrorMessage('');
    });
  }, []);

  // Render PDF pages cleanly into crisp PNG previews inside the Android APK
  useEffect(() => {
    if (!payload || payload.mimeType !== 'application/pdf') return;
    let cancelled = false;

    const renderPdf = async () => {
      setRenderingPdf(true);
      setPdfError('');
      try {
        const buffer = await payload.blob.arrayBuffer();
        const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(buffer) });
        const pdfDoc = await loadingTask.promise;
        const maxPages = Math.min(pdfDoc.numPages, 6);
        const images: string[] = [];

        for (let pageNum = 1; pageNum <= maxPages; pageNum++) {
          if (cancelled) return;
          const page = await pdfDoc.getPage(pageNum);
          const viewport = page.getViewport({ scale: 1.5 });
          const canvas = document.createElement('canvas');
          canvas.width = Math.ceil(viewport.width);
          canvas.height = Math.ceil(viewport.height);
          const ctx = canvas.getContext('2d');
          if (!ctx) continue;
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          await page.render({ canvasContext: ctx, viewport, canvas }).promise;
          images.push(canvas.toDataURL('image/png', 0.95));
        }

        if (!cancelled) {
          setPdfPageImages(images);
        }
      } catch {
        if (!cancelled) {
          setPdfError('PDF önizlemesi oluşturulamadı, yine de Google Drive üzerinden indirebilirsiniz.');
        }
      } finally {
        if (!cancelled) {
          setRenderingPdf(false);
        }
      }
    };

    void renderPdf();
    return () => {
      cancelled = true;
    };
  }, [payload]);

  if (!payload) return null;

  const isImage = payload.mimeType.startsWith('image/');
  const isPdf = payload.mimeType === 'application/pdf';
  const isHtml = payload.mimeType === 'text/html';
  const isTextLike =
    !isImage &&
    !isPdf &&
    !isHtml &&
    (payload.mimeType.startsWith('text/') ||
      payload.mimeType === 'application/json' ||
      typeof payload.textContent === 'string');

  const handleClose = () => setPayload(null);

  const handleCopyContent = async () => {
    const content =
      driveResult?.directDownloadUrl ||
      payload.textContent ||
      `${payload.title} (${payload.fileName})`;
    const ok = await copyTextToClipboard(content);
    if (ok) {
      setCopiedOk(true);
      setStatusMessage('İçerik telefon panosuna kopyalandı.');
      onTriggerToast?.('Kopyalandı', 'İçerik panoya kopyalandı.');
      window.setTimeout(() => setCopiedOk(false), 2500);
    } else {
      setErrorMessage('Panoya kopyalanamadı.');
    }
  };

  const handleNativeTextShare = async () => {
    const shareBody = driveResult
      ? `${payload.title}\nDosya: ${payload.fileName}\nİndirme Bağlantısı: ${driveResult.directDownloadUrl}`
      : isTextLike && payload.textContent && payload.textContent.length <= 25000
      ? payload.textContent
      : `${payload.title}\n${payload.text || payload.fileName}`;

    const res = await shareTextOrCopy({
      title: payload.title,
      text: shareBody,
      url: driveResult?.directDownloadUrl || payload.externalActionUrl,
    });
    if (res.ok) {
      setStatusMessage('Android paylaşım penceresi açıldı.');
    } else {
      setErrorMessage('Paylaşım başlatılamadı.');
    }
  };

  const executeDriveUpload = async (action: 'download' | 'share') => {
    setConfirmDriveAction(null);
    setErrorMessage('');
    setStatusMessage('');

    // If already uploaded in this sheet session, reuse the Drive link immediately
    if (driveResult) {
      if (action === 'download') {
        await openExternalSystemUrl(driveResult.directDownloadUrl);
        setStatusMessage('Dosya indiriliyor — tarayıcı indirme yöneticisini kontrol edin.');
      } else {
        await shareTextOrCopy({
          title: payload.title,
          text: `${payload.title} (${payload.fileName})`,
          url: driveResult.directDownloadUrl,
        });
        setStatusMessage('Dosya bağlantısı paylaşım menüsüne gönderildi.');
      }
      return;
    }

    setDriveUploading(true);
    try {
      let token = getDriveAccessToken();
      if (!token) {
        const authRes = await connectGoogleDriveWithOAuth();
        token = authRes.accessToken;
      }

      const uploaded = await uploadDocumentToUserDrive(token, {
        blob: payload.blob,
        fileName: payload.fileName,
        mimeType: payload.mimeType,
        makePublic: true,
      });
      setDriveResult(uploaded);

      if (action === 'download') {
        await openExternalSystemUrl(uploaded.directDownloadUrl);
        setStatusMessage(
          `${uploaded.fileName} Google Drive'a kaydedildi ve indirme bağlantısı açıldı.`
        );
        onTriggerToast?.('İndirme Başlatıldı', `${uploaded.fileName} cihazınıza indiriliyor.`);
      } else {
        await shareTextOrCopy({
          title: payload.title,
          text: `${payload.title} (${uploaded.fileName})`,
          url: uploaded.directDownloadUrl,
        });
        setStatusMessage('Dosya Google Drive bağlantısı olarak paylaşım menüsüne aktarıldı.');
        onTriggerToast?.('Paylaşıma Hazır', 'İndirme bağlantısı paylaşım menüsüne gönderildi.');
      }
    } catch (err) {
      setErrorMessage(getTurkishAuthErrorMessage(err));
    } finally {
      setDriveUploading(false);
    }
  };

  const handleOpenExternalAction = async () => {
    if (!payload.externalActionUrl) return;
    const opened = await openExternalSystemUrl(payload.externalActionUrl);
    if (opened) {
      setStatusMessage('Uygulama açıldı.');
    } else {
      setErrorMessage('Harici uygulama açılamadı.');
    }
  };

  return (
    <div
      onClick={handleClose}
      className="fixed inset-0 z-[120] flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-xs p-0 sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-lg max-h-[92vh] flex flex-col rounded-t-3xl sm:rounded-3xl border shadow-2xl overflow-hidden ${
          isLight
            ? 'bg-white border-slate-200 text-slate-900'
            : 'bg-slate-950 border-slate-800 text-slate-100'
        }`}
      >
        {/* Header */}
        <div
          className={`flex items-center justify-between gap-3 px-4 py-3.5 border-b shrink-0 ${
            isLight ? 'border-slate-200 bg-slate-50/80' : 'border-slate-800 bg-slate-900/80'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-sky-500/15 text-sky-500 flex items-center justify-center shrink-0">
              {isImage ? (
                <ImageIcon className="w-4.5 h-4.5" />
              ) : isPdf ? (
                <FileText className="w-4.5 h-4.5" />
              ) : (
                <Download className="w-4.5 h-4.5" />
              )}
            </div>
            <div className="min-w-0">
              <h3 className="text-xs sm:text-sm font-extrabold truncate">{payload.title}</h3>
              <p className="text-[11px] text-slate-400 truncate">
                {payload.fileName} · {formatFileSize(payload.blob.size)}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleClose}
            className="p-2 rounded-xl hover:bg-slate-500/15 transition cursor-pointer shrink-0"
            aria-label="Kapat"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Preview Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {isImage && payload.dataUrl && (
            <div
              className={`rounded-2xl border overflow-hidden ${
                isLight ? 'border-slate-200 bg-slate-100' : 'border-slate-800 bg-slate-900'
              }`}
            >
              <img
                src={payload.dataUrl}
                alt={payload.title}
                className="w-full h-auto max-h-[48vh] object-contain mx-auto"
              />
            </div>
          )}

          {isPdf && (
            <div className="space-y-2.5">
              {renderingPdf ? (
                <div className="py-10 flex flex-col items-center justify-center gap-2 text-xs text-slate-400">
                  <Loader2 className="w-6 h-6 animate-spin text-sky-500" />
                  <span>PDF belgesi hazırlanıyor...</span>
                </div>
              ) : pdfPageImages.length > 0 ? (
                <div className="space-y-2.5">
                  {pdfPageImages.map((src, idx) => (
                    <div
                      key={idx}
                      className="rounded-xl overflow-hidden border border-slate-700/40 bg-white shadow-xs"
                    >
                      <img
                        src={src}
                        alt={`${payload.fileName} - Sayfa ${idx + 1}`}
                        className="w-full h-auto block"
                      />
                    </div>
                  ))}
                </div>
              ) : (
                <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-400">
                  {pdfError || 'PDF belgesi indirmeye ve paylaşıma hazır.'}
                </div>
              )}
            </div>
          )}

          {isHtml && payload.textContent && (
            <div className="rounded-2xl border border-slate-700/40 overflow-hidden bg-white">
              <iframe
                title={payload.title}
                sandbox="allow-same-origin"
                srcDoc={payload.textContent}
                className="w-full h-[42vh] border-0 bg-white"
              />
            </div>
          )}

          {isTextLike && payload.textContent && (
            <div
              className={`rounded-xl border p-3 max-h-48 overflow-y-auto font-mono text-[11px] whitespace-pre-wrap break-all ${
                isLight
                  ? 'bg-slate-50 border-slate-200 text-slate-700'
                  : 'bg-slate-900 border-slate-800 text-slate-300'
              }`}
            >
              {payload.textContent.slice(0, 2200)}
              {payload.textContent.length > 2200 ? '\n... (dosyanın devamı hazır)' : ''}
            </div>
          )}

          {/* Explicit Confirmation Bar before uploading to Google Drive */}
          {confirmDriveAction && (
            <div
              className={`rounded-2xl border p-3.5 space-y-2.5 ${
                isLight
                  ? 'bg-sky-50 border-sky-200 text-slate-800'
                  : 'bg-sky-950/40 border-sky-500/35 text-slate-100'
              }`}
            >
              <div className="text-xs font-extrabold flex items-center gap-1.5 text-sky-500">
                <CloudUpload className="w-4 h-4 shrink-0" />
                <span>Google Drive Kayıt Onayı</span>
              </div>
              <p className="text-[11px] leading-relaxed opacity-85">
                <strong>{payload.fileName}</strong> dosyası kendi Google Drive hesabınızdaki{' '}
                <strong>&quot;Vardiya 112 Belgeler&quot;</strong> klasörüne kaydedilip{' '}
                {confirmDriveAction === 'download'
                  ? 'telefonunuzun indirme yöneticisinde (Chrome) açılacak.'
                  : 'indirme bağlantısı olarak WhatsApp / Android paylaşım menüsüne gönderilecek.'}
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void executeDriveUpload(confirmDriveAction)}
                  className="flex-1 py-2.5 px-3 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold cursor-pointer"
                >
                  Onayla ve Devam Et
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDriveAction(null)}
                  className="px-3.5 py-2.5 rounded-xl bg-slate-500/20 hover:bg-slate-500/30 text-xs font-bold cursor-pointer"
                >
                  Vazgeç
                </button>
              </div>
            </div>
          )}

          {statusMessage && (
            <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3 py-2 text-[11px] font-semibold text-emerald-500">
              {statusMessage}
            </div>
          )}

          {errorMessage && (
            <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-3 py-2 text-[11px] font-semibold text-rose-400">
              {errorMessage}
            </div>
          )}
        </div>

        {/* Action Buttons Footer */}
        <div
          className={`p-4 border-t space-y-2 shrink-0 ${
            isLight ? 'border-slate-200 bg-slate-50/80' : 'border-slate-800 bg-slate-900/80'
          }`}
        >
          {payload.externalActionUrl && (
            <button
              type="button"
              onClick={() => void handleOpenExternalAction()}
              className="w-full h-11 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold flex items-center justify-center gap-2 transition cursor-pointer"
            >
              <Calendar className="w-4 h-4 shrink-0" />
              <span>{payload.externalActionLabel || 'Google Takvimde Aç ve Alarm Kur'}</span>
              <ExternalLink className="w-3.5 h-3.5 shrink-0 opacity-80" />
            </button>
          )}

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={driveUploading}
              onClick={() => {
                if (driveResult) {
                  void executeDriveUpload('download');
                } else {
                  setConfirmDriveAction('download');
                }
              }}
              className="h-11 px-3 rounded-xl bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 transition cursor-pointer"
            >
              {driveUploading ? (
                <Loader2 className="w-4 h-4 animate-spin shrink-0" />
              ) : (
                <Download className="w-4 h-4 shrink-0" />
              )}
              <span>{driveResult ? 'Tekrar İndir' : 'Telefona İndir'}</span>
            </button>

            <button
              type="button"
              disabled={driveUploading}
              onClick={() => {
                if (isTextLike && !driveResult) {
                  void handleNativeTextShare();
                } else if (driveResult) {
                  void executeDriveUpload('share');
                } else {
                  setConfirmDriveAction('share');
                }
              }}
              className="h-11 px-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 transition cursor-pointer"
            >
              <Share2 className="w-4 h-4 shrink-0" />
              <span>{isTextLike ? 'Paylaş' : 'Link Paylaş'}</span>
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => void handleCopyContent()}
              className={`h-10 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                isLight
                  ? 'bg-white hover:bg-slate-100 border-slate-300 text-slate-800'
                  : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-100'
              }`}
            >
              {copiedOk ? (
                <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
              ) : (
                <Copy className="w-3.5 h-3.5 shrink-0" />
              )}
              <span>{copiedOk ? 'Kopyalandı' : 'Panoya Kopyala'}</span>
            </button>

            <button
              type="button"
              onClick={() => void handleNativeTextShare()}
              className={`h-10 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                isLight
                  ? 'bg-white hover:bg-slate-100 border-slate-300 text-slate-800'
                  : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-100'
              }`}
            >
              <Share2 className="w-3.5 h-3.5 text-sky-500 shrink-0" />
              <span>Özet Paylaş</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
