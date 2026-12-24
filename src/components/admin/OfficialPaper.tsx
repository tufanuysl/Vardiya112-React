import React, { useEffect, useRef, useState } from 'react';
import { Download, FileText, Maximize2, Printer, Share2 } from 'lucide-react';
import { isCapacitorNative } from '../../services/platform/platformService';
import { downloadOfficialPaperHtml, downloadOfficialPaperPng, printOfficialPaperElement } from '../OfficialLeaveSwapForms';
import { MoreMenu, Sheet } from './ui';

/**
 * Resmi dilekçeyi ve değişim formunu gösterir. Belgenin kendisine dokunmaz; bulunduğu yere sığsın diye küçültür.
 * Yazdırma ve indirme her zaman gerçek boydaki belgeden yapılır.
 */
export const ScaledPaper: React.FC<{ width: number; children: React.ReactNode }> = ({ width, children }) => {
  const outer = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ scale: 1, height: 0 });
  useEffect(() => {
    const measure = () => {
      const available = outer.current?.clientWidth || 0;
      const natural = inner.current?.offsetHeight || 0;
      if (!available || !natural) return;
      const scale = Math.min(1.35, available / width);
      setBox((prev) => (prev.scale === scale && prev.height === natural * scale ? prev : { scale, height: natural * scale }));
    };
    measure();
    const observer = new ResizeObserver(measure);
    if (outer.current) observer.observe(outer.current);
    if (inner.current) observer.observe(inner.current);
    return () => observer.disconnect();
  }, [width]);
  return (
    <div ref={outer} className="w-full overflow-hidden" style={{ height: box.height || undefined }}>
      <div ref={inner} style={{ width, transform: `scale(${box.scale})`, transformOrigin: 'top left' }}>
        {children}
      </div>
    </div>
  );
};

interface PaperPanelProps {
  isLight: boolean;
  /** Takas formu yatay basılır */
  isSwap: boolean;
  fileBase: string;
  render: (ref: React.Ref<HTMLDivElement> | undefined, withStamps: boolean) => React.ReactNode;
  /** Onay kayıtlı / imza boşluklu seçimi yalnız gerçek taleplerde anlamlı */
  stampChoice?: boolean;
  onTriggerToast: (title: string, message: string) => void;
}

export const PaperPanel: React.FC<PaperPanelProps> = ({ isLight, isSwap, fileBase, render, stampChoice = true, onTriggerToast }) => {
  const paperRef = useRef<HTMLDivElement>(null);
  const [withStamps, setWithStamps] = useState(stampChoice);
  const [busy, setBusy] = useState(false);
  const [large, setLarge] = useState(false);

  const title = isSwap ? 'Nöbet Değişikliği Talep Formu' : 'İzin Dilekçesi';
  const orientation = isSwap ? 'landscape' : 'portrait';
  const width = isSwap ? 900 : 760;

  const run = async (task: () => Promise<{ ok: boolean; error?: string }>, done: string) => {
    setBusy(true);
    try {
      const res = await task();
      if (res.ok) onTriggerToast(done, title);
      else onTriggerToast('Belge hazırlanamadı', res.error || 'Yeniden dene.');
    } finally {
      setBusy(false);
    }
  };
  const share = () => run(() => downloadOfficialPaperPng(paperRef.current, fileBase, 'share'), 'Paylaşım açıldı');
  const savePicture = () => run(() => downloadOfficialPaperPng(paperRef.current, fileBase, 'download'), 'Resim indirildi');
  const saveDocument = () => run(() => downloadOfficialPaperHtml(paperRef.current, fileBase, title, orientation), 'Belge indirildi');
  const print = () => {
    if (isCapacitorNative()) {
      void run(() => downloadOfficialPaperHtml(paperRef.current, fileBase, title, orientation), 'Belge hazır, açılan ekrandan yazdır');
      return;
    }
    if (!printOfficialPaperElement(paperRef.current, title, orientation)) {
      onTriggerToast('Yazdırma açılamadı', 'Tarayıcı yazdırma penceresini engelledi.');
    }
  };

  const action =
    'min-h-11 px-2.5 rounded-xl inline-flex items-center gap-2 text-[15px] font-semibold hover:bg-ya-hover transition cursor-pointer disabled:opacity-50 whitespace-nowrap';

  return (
    <section aria-label={title} className="flex flex-col gap-3 min-w-0">
      <div className="flex flex-wrap items-center justify-between gap-x-3">
        <h2 className="text-base font-bold">{isSwap ? 'Değişim formu' : 'Dilekçe'}</h2>
        <div className="flex flex-wrap items-center -mx-2.5">
          <button type="button" className={action} disabled={busy} onClick={print}>
            <Printer className="w-[19px] h-[19px]" aria-hidden="true" /> Yazdır
          </button>
          <button type="button" className={action} disabled={busy} onClick={() => void share()}>
            <Share2 className="w-[18px] h-[18px]" aria-hidden="true" /> Paylaş
          </button>
          <MoreMenu
            label="İndir"
            trigger={
              <>
                <Download className="w-[19px] h-[19px]" aria-hidden="true" /> İndir
              </>
            }
            items={[
              { label: 'Resim olarak (PNG)', onClick: () => void savePicture(), disabled: busy },
              { label: 'Belge olarak (A4)', onClick: () => void saveDocument(), disabled: busy },
            ]}
          />
        </div>
      </div>

      <div className="relative group">
        <div className="rounded-md overflow-hidden shadow-[0_1px_4px_rgba(15,23,42,.16)] bg-white">
          <ScaledPaper width={width}>{render(paperRef, withStamps)}</ScaledPaper>
        </div>
        <button
          type="button"
          onClick={() => setLarge(true)}
          aria-label="Belgeyi büyüt"
          className="absolute inset-0 rounded-md cursor-zoom-in flex items-end justify-end p-2"
        >
          <span className="w-9 h-9 rounded-lg grid place-items-center bg-slate-900/75 text-white">
            <Maximize2 className="w-[18px] h-[18px]" aria-hidden="true" />
          </span>
        </button>
      </div>

      {stampChoice && (
        <div className="flex flex-col gap-1">
          <label className="min-h-11 flex items-center gap-3 text-[15px] cursor-pointer">
            <input
              type="checkbox"
              className="w-[22px] h-[22px] shrink-0 accent-ya-greenbtn"
              checked={!withStamps}
              onChange={(e) => setWithStamps(!e.target.checked)}
            />
            İmza boşluğuyla göster
          </label>
          <p className="text-sm leading-relaxed text-ya-sub">
            Uygulamadaki onay kurum içi kayıttır. Islak imza gerekiyorsa imza boşluğuyla yazdır.
          </p>
        </div>
      )}

      {large && (
        <Sheet
          isLight={isLight}
          wide
          title={title}
          onClose={() => setLarge(false)}
          footer={
            <div className="flex flex-wrap justify-end gap-1">
              <button type="button" className={action} disabled={busy} onClick={print}>
                <Printer className="w-[19px] h-[19px]" aria-hidden="true" /> Yazdır
              </button>
              <button type="button" className={action} disabled={busy} onClick={() => void share()}>
                <Share2 className="w-[18px] h-[18px]" aria-hidden="true" /> Paylaş
              </button>
              <button type="button" className={action} disabled={busy} onClick={() => void saveDocument()}>
                <FileText className="w-[19px] h-[19px]" aria-hidden="true" /> Belge indir
              </button>
            </div>
          }
        >
          <div className="overflow-x-auto">
            <div className="min-w-[560px] bg-white rounded-md overflow-hidden">
              <ScaledPaper width={width}>{render(undefined, withStamps)}</ScaledPaper>
            </div>
          </div>
        </Sheet>
      )}
    </section>
  );
};
