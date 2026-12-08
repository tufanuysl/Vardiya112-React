import React, { useRef, useState } from 'react';
import { Camera, Eye, FileText, ImagePlus, Loader2, X } from 'lucide-react';
import {
  prepareReportPhotoAttachment,
  ReportPhotoAttachment,
} from '../utils/reportPhotoUtils';
import { DocumentViewerModal } from './DocumentViewerModal';

interface ReportPhotoUploadBoxProps {
  value: ReportPhotoAttachment | null;
  onChange: (next: ReportPhotoAttachment | null) => void;
  isLight: boolean;
  compact?: boolean;
}

export const ReportPhotoUploadBox: React.FC<ReportPhotoUploadBoxProps> = ({
  value,
  onChange,
  isLight,
  compact = false,
}) => {
  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const [processing, setProcessing] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [previewOpen, setPreviewOpen] = useState(false);

  const handleFilePicked = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setProcessing(true);
    setErrorMsg('');
    try {
      const prepared = await prepareReportPhotoAttachment(file);
      onChange(prepared);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Rapor fotoğrafı hazırlanırken bir hata oluştu.'
      );
    } finally {
      setProcessing(false);
    }
  };

  const isPdf =
    value?.attachmentType?.includes('pdf') ||
    value?.attachmentName?.toLowerCase().endsWith('.pdf');

  return (
    <div
      className={`rounded-xl border transition-all ${compact ? 'p-2.5' : 'p-3'} ${
        isLight
          ? 'bg-purple-50/75 border-purple-200/90 text-slate-800'
          : 'bg-purple-950/25 border-purple-500/35 text-slate-100'
      }`}
    >
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={(e) => void handleFilePicked(e)}
        className="hidden"
      />
      <input
        ref={galleryInputRef}
        type="file"
        accept="image/*,.pdf,application/pdf"
        onChange={(e) => void handleFilePicked(e)}
        className="hidden"
      />

      <div className="flex items-center justify-between gap-2 mb-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <Camera className="w-3.5 h-3.5 text-purple-400 shrink-0" />
          <span
            className={`text-[11px] font-extrabold truncate ${
              isLight ? 'text-purple-900' : 'text-purple-200'
            }`}
          >
            Rapor Fotoğrafı
          </span>
        </div>
        <span
          className={`text-[10px] font-semibold shrink-0 ${
            isLight ? 'text-purple-600/80' : 'text-purple-300/75'
          }`}
        >
          Sunucuya kaydedilir
        </span>
      </div>

      {!value ? (
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            disabled={processing}
            onClick={() => cameraInputRef.current?.click()}
            className={`py-2 px-2.5 rounded-lg border text-[11px] font-bold flex items-center justify-center gap-1.5 transition cursor-pointer disabled:opacity-50 ${
              isLight
                ? 'bg-white border-purple-200 text-purple-800 hover:bg-purple-100/70'
                : 'bg-slate-900/80 border-purple-500/40 text-purple-200 hover:bg-purple-900/40'
            }`}
          >
            {processing ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
            ) : (
              <Camera className="w-3.5 h-3.5 shrink-0" />
            )}
            <span>Fotoğraf Çek</span>
          </button>

          <button
            type="button"
            disabled={processing}
            onClick={() => galleryInputRef.current?.click()}
            className={`py-2 px-2.5 rounded-lg border text-[11px] font-bold flex items-center justify-center gap-1.5 transition cursor-pointer disabled:opacity-50 ${
              isLight
                ? 'bg-white border-purple-200 text-purple-800 hover:bg-purple-100/70'
                : 'bg-slate-900/80 border-purple-500/40 text-purple-200 hover:bg-purple-900/40'
            }`}
          >
            {processing ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
            ) : (
              <ImagePlus className="w-3.5 h-3.5 shrink-0" />
            )}
            <span>Galeriden Seç</span>
          </button>
        </div>
      ) : (
        <div
          className={`p-2 rounded-lg border flex items-center gap-2.5 ${
            isLight
              ? 'bg-white border-purple-200/80'
              : 'bg-slate-950/75 border-purple-500/30'
          }`}
        >
          <button
            type="button"
            onClick={() => setPreviewOpen(true)}
            className="w-11 h-11 rounded-lg overflow-hidden border border-purple-500/35 shrink-0 bg-slate-900 flex items-center justify-center cursor-pointer"
            title="Raporu Büyüt"
            aria-label="Raporu Büyüt"
          >
            {isPdf ? (
              <FileText className="w-5 h-5 text-purple-400" aria-hidden="true" />
            ) : (
              <img
                src={value.attachmentDataUrl}
                alt={value.attachmentName}
                className="w-full h-full object-cover"
              />
            )}
          </button>

          <div className="min-w-0 flex-1">
            <div className="text-[11px] font-bold truncate">{value.attachmentName}</div>
            <div className="text-[10px] text-emerald-500 font-semibold">
              Hazır · {value.sizeLabel}
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => setPreviewOpen(true)}
              className={`p-1.5 rounded-lg border transition cursor-pointer ${
                isLight
                  ? 'bg-purple-50 border-purple-200 text-purple-700 hover:bg-purple-100'
                  : 'bg-purple-500/15 border-purple-500/35 text-purple-200 hover:bg-purple-500/25'
              }`}
              title="Önizle"
              aria-label="Belgeyi Önizle"
            >
              <Eye className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => {
                onChange(null);
                setErrorMsg('');
              }}
              className={`p-1.5 rounded-lg border transition cursor-pointer ${
                isLight
                  ? 'bg-rose-50 border-rose-200 text-rose-600 hover:bg-rose-100'
                  : 'bg-rose-500/15 border-rose-500/30 text-rose-300 hover:bg-rose-500/25'
              }`}
              title="Fotoğrafı Kaldır"
              aria-label="Fotoğrafı Kaldır"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {errorMsg && (
        <div className="mt-1.5 text-[10.5px] font-semibold text-rose-500 leading-snug">
          {errorMsg}
        </div>
      )}

      {previewOpen && value && (
        <DocumentViewerModal
          documentItem={{
            title: 'Rapor Fotoğrafı Önizleme',
            fileName: value.attachmentName,
            mimeType: value.attachmentType,
            dataUrl: value.attachmentDataUrl,
          }}
          isLight={isLight}
          onClose={() => setPreviewOpen(false)}
        />
      )}
    </div>
  );
};
