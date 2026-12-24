import React, { useRef, useState } from 'react';
import { Camera, FileText, ImagePlus, X } from 'lucide-react';
import {
  prepareReportPhotoAttachment,
  ReportPhotoAttachment,
} from '../utils/reportPhotoUtils';
import { DocumentViewerModal } from './DocumentViewerModal';
import { useBackLayer } from './admin/backLayers';
import { Btn, Card, IconBtn, yaScope } from './admin/ui';

interface ReportPhotoUploadBoxProps {
  value: ReportPhotoAttachment | null;
  onChange: (next: ReportPhotoAttachment | null) => void;
  isLight: boolean;
  hint?: string;
}

export const ReportPhotoUploadBox: React.FC<ReportPhotoUploadBoxProps> = ({
  value,
  onChange,
  isLight,
  hint = 'Kurum sunucusuna kaydedilir.',
}) => {
  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const [processing, setProcessing] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [previewOpen, setPreviewOpen] = useState(false);
  useBackLayer(previewOpen, () => setPreviewOpen(false));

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
        err instanceof Error ? err.message : 'Fotoğraf hazırlanamadı. Yeniden dene.'
      );
    } finally {
      setProcessing(false);
    }
  };

  const isPdf =
    value?.attachmentType?.includes('pdf') ||
    value?.attachmentName?.toLowerCase().endsWith('.pdf');

  return (
    <Card className={`${yaScope(isLight)} text-ya-ink p-3.5 flex flex-col gap-3`}>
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

      <div className="flex flex-col gap-0.5">
        <span className="text-[15px] font-bold leading-snug">Rapor fotoğrafı</span>
        <span className="text-[13px] leading-snug text-ya-sub">{hint}</span>
      </div>

      {!value ? (
        <div className="grid grid-cols-2 gap-2.5">
          <Btn
            busy={processing}
            icon={<Camera className="w-[18px] h-[18px] shrink-0" aria-hidden="true" />}
            onClick={() => cameraInputRef.current?.click()}
          >
            Fotoğraf çek
          </Btn>
          <Btn
            disabled={processing}
            icon={<ImagePlus className="w-[18px] h-[18px] shrink-0" aria-hidden="true" />}
            onClick={() => galleryInputRef.current?.click()}
          >
            Dosya seç
          </Btn>
        </div>
      ) : (
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setPreviewOpen(true)}
            className="flex-1 min-w-0 min-h-14 -ml-1.5 p-1.5 rounded-xl flex items-center gap-3 text-left hover:bg-ya-hover transition cursor-pointer"
          >
            <span className="w-12 h-12 rounded-xl overflow-hidden border border-ya-line shrink-0 bg-ya-bg grid place-items-center">
              {isPdf ? (
                <FileText className="w-6 h-6 text-ya-sub" aria-hidden="true" />
              ) : (
                <img src={value.attachmentDataUrl} alt="" className="w-full h-full object-cover" />
              )}
            </span>
            <span className="min-w-0 flex flex-col gap-0.5">
              <span className="text-[15px] font-semibold leading-snug truncate">{value.attachmentName}</span>
              <span className="text-[13px] leading-snug text-ya-sub">{value.sizeLabel}, görmek için dokun</span>
            </span>
          </button>
          <IconBtn
            label="Fotoğrafı kaldır"
            onClick={() => {
              onChange(null);
              setErrorMsg('');
            }}
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </IconBtn>
        </div>
      )}

      {errorMsg && (
        <p role="alert" className="text-sm font-semibold leading-snug text-ya-red">
          {errorMsg}
        </p>
      )}

      {previewOpen && value && (
        <DocumentViewerModal
          documentItem={{
            title: 'Rapor fotoğrafı',
            fileName: value.attachmentName,
            mimeType: value.attachmentType,
            dataUrl: value.attachmentDataUrl,
          }}
          isLight={isLight}
          onClose={() => setPreviewOpen(false)}
        />
      )}
    </Card>
  );
};
