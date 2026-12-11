import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  FileText,
  Image as ImageIcon,
  Loader2,
  Maximize2,
  RotateCw,
  Share2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { saveOrShareFile } from '../services/files/fileService';

// Configure local Vite-bundled PDF.js worker once
pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

const MIN_ZOOM = 0.5;
const MAX_ZOOM = 4;

function clampZoom(value: number): number {
  return Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, Number(value.toFixed(2))));
}

function getTouchDistance(t1: Touch, t2: Touch): number {
  const dx = t1.clientX - t2.clientX;
  const dy = t1.clientY - t2.clientY;
  return Math.hypot(dx, dy);
}

export interface PreviewDocumentItem {
  title?: string;
  fileName: string;
  mimeType?: string;
  dataUrl: string;
}

interface DocumentViewerModalProps {
  documentItem: PreviewDocumentItem;
  isLight: boolean;
  onClose: () => void;
}

type DetectedDocKind = 'pdf' | 'image' | 'text' | 'other';

function detectDocumentKind(item: PreviewDocumentItem): DetectedDocKind {
  const mime = (item.mimeType || '').toLowerCase();
  const name = (item.fileName || '').toLowerCase();
  const url = (item.dataUrl || '').toLowerCase();

  if (
    mime.includes('pdf') ||
    name.endsWith('.pdf') ||
    url.startsWith('data:application/pdf')
  ) {
    return 'pdf';
  }
  if (
    mime.startsWith('image/') ||
    /\.(png|jpe?g|webp|gif|bmp|svg)$/i.test(name) ||
    url.startsWith('data:image/')
  ) {
    return 'image';
  }
  if (
    mime.startsWith('text/') ||
    /\.(txt|csv|json|log)$/i.test(name) ||
    url.startsWith('data:text/')
  ) {
    return 'text';
  }
  return 'other';
}

function dataUrlToUint8Array(dataUrl: string): Uint8Array {
  const commaIdx = dataUrl.indexOf(',');
  const base64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
  const binaryStr = window.atob(base64.replace(/\s+/g, ''));
  const len = binaryStr.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binaryStr.charCodeAt(i);
  }
  return bytes;
}

function decodeTextFromDataUrl(dataUrl: string): string {
  try {
    if (dataUrl.startsWith('data:')) {
      const commaIdx = dataUrl.indexOf(',');
      if (commaIdx < 0) return '';
      const meta = dataUrl.slice(0, commaIdx);
      const body = dataUrl.slice(commaIdx + 1);
      if (meta.includes(';base64')) {
        const bytes = dataUrlToUint8Array(dataUrl);
        return new TextDecoder('utf-8').decode(bytes);
      }
      return decodeURIComponent(body);
    }
    return '';
  } catch {
    return '';
  }
}

interface PdfPageCanvasProps {
  pdfDoc: pdfjsLib.PDFDocumentProxy;
  pageNumber: number;
  zoom: number;
  rotation: number;
  containerWidth: number;
  isLight: boolean;
}

const PdfPageCanvas: React.FC<PdfPageCanvasProps> = ({
  pdfDoc,
  pageNumber,
  zoom,
  rotation,
  containerWidth,
  isLight,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const baseViewportRef = useRef<{ width: number; height: number; rotation: number } | null>(
    null
  );
  const [hasRenderedOnce, setHasRenderedOnce] = useState<boolean>(false);
  const [rendering, setRendering] = useState<boolean>(true);
  const [pageError, setPageError] = useState<string>('');
  const [displaySize, setDisplaySize] = useState<{ width: number; height: number } | null>(
    null
  );

  // Immediately update display CSS dimensions when zoom changes so scroll anchoring is instant
  useLayoutEffect(() => {
    const base = baseViewportRef.current;
    if (!base || base.rotation !== rotation) return;
    const targetWidth = Math.max(240, containerWidth - 24);
    const fitScale = Math.min(2.2, targetWidth / base.width);
    const effectiveScale = Math.max(0.4, fitScale * zoom);
    setDisplaySize({
      width: Math.floor(base.width * effectiveScale),
      height: Math.floor(base.height * effectiveScale),
    });
  }, [zoom, rotation, containerWidth]);

  useEffect(() => {
    let cancelled = false;
    let renderTask: pdfjsLib.RenderTask | null = null;

    const renderPage = async () => {
      setRendering(true);
      setPageError('');
      try {
        const page = await pdfDoc.getPage(pageNumber);
        if (cancelled) return;

        const baseViewport = page.getViewport({ scale: 1, rotation });
        baseViewportRef.current = {
          width: baseViewport.width,
          height: baseViewport.height,
          rotation,
        };

        const targetWidth = Math.max(240, containerWidth - 24);
        const fitScale = Math.min(2.2, targetWidth / baseViewport.width);
        const effectiveScale = Math.max(0.4, fitScale * zoom);

        const viewport = page.getViewport({ scale: effectiveScale, rotation });
        const cssW = Math.floor(viewport.width);
        const cssH = Math.floor(viewport.height);
        setDisplaySize({ width: cssW, height: cssH });

        // Cap canvas pixel area to ~10MP to prevent mobile Safari / Android WebView blank-canvas crashes at 400% zoom
        const maxPixels = 10_000_000;
        let dpr = Math.min(window.devicePixelRatio || 1, 2.5);
        const rawPixels = viewport.width * viewport.height * dpr * dpr;
        if (rawPixels > maxPixels && viewport.width > 0 && viewport.height > 0) {
          dpr = Math.max(1, Math.sqrt(maxPixels / (viewport.width * viewport.height)));
        }

        // Render onto an offscreen canvas first so the visible canvas never flashes white during zoom
        const offscreen = document.createElement('canvas');
        offscreen.width = Math.max(1, Math.floor(viewport.width * dpr));
        offscreen.height = Math.max(1, Math.floor(viewport.height * dpr));
        const offCtx = offscreen.getContext('2d');
        if (!offCtx || cancelled) return;

        offCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
        offCtx.fillStyle = '#ffffff';
        offCtx.fillRect(0, 0, viewport.width, viewport.height);

        renderTask = page.render({
          canvasContext: offCtx,
          viewport,
          canvas: offscreen,
        });
        await renderTask.promise;
        if (cancelled) return;

        const visibleCanvas = canvasRef.current;
        if (visibleCanvas) {
          visibleCanvas.width = offscreen.width;
          visibleCanvas.height = offscreen.height;
          const visCtx = visibleCanvas.getContext('2d');
          if (visCtx) {
            visCtx.drawImage(offscreen, 0, 0);
          }
        }

        setHasRenderedOnce(true);
        setRendering(false);
      } catch (err: unknown) {
        if (cancelled) return;
        const msg = err instanceof Error ? err.message : '';
        if (!/cancel/i.test(msg)) {
          setPageError('Sayfa oluşturulamadı.');
          setRendering(false);
        }
      }
    };

    void renderPage();

    return () => {
      cancelled = true;
      if (renderTask) {
        try {
          renderTask.cancel();
        } catch {
          // ignore cancellation errors
        }
      }
    };
  }, [pdfDoc, pageNumber, zoom, rotation, containerWidth]);

  return (
    <div className="flex flex-col items-center gap-1.5 mx-auto w-fit">
      <div
        className={`relative rounded-xl overflow-hidden shadow-lg border ${
          isLight ? 'border-slate-300 bg-white' : 'border-slate-700/90 bg-white'
        }`}
        style={
          displaySize
            ? { width: `${displaySize.width}px`, height: `${displaySize.height}px` }
            : undefined
        }
      >
        <canvas
          ref={canvasRef}
          className="block max-w-none"
          style={
            displaySize
              ? { width: `${displaySize.width}px`, height: `${displaySize.height}px` }
              : undefined
          }
        />
        {rendering && !hasRenderedOnce && (
          <div className="absolute inset-0 bg-slate-900/15 backdrop-blur-[1px] flex items-center justify-center min-h-[220px] min-w-[240px]">
            <Loader2 className="w-5 h-5 text-amber-500 animate-spin" />
          </div>
        )}
        {pageError && (
          <div className="p-6 text-xs font-semibold text-rose-600 bg-rose-50">
            {pageError}
          </div>
        )}
      </div>
      <span
        className={`text-[10.5px] font-bold tabular-nums ${
          isLight ? 'text-slate-500' : 'text-slate-400'
        }`}
      >
        Sayfa {pageNumber}
      </span>
    </div>
  );
};

interface PinchSession {
  active: boolean;
  startDist: number;
  startZoom: number;
  startMidX: number;
  startMidY: number;
  contentOriginX: number;
  contentOriginY: number;
  currentScale: number;
  lastMidX: number;
  lastMidY: number;
}

export const DocumentViewerModal: React.FC<DocumentViewerModalProps> = ({
  documentItem,
  isLight,
  onClose,
}) => {
  const docKind = useMemo(() => detectDocumentKind(documentItem), [documentItem]);
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const zoomLayerRef = useRef<HTMLDivElement | null>(null);
  const pageRefs = useRef<Record<number, HTMLDivElement | null>>({});

  const [pdfDoc, setPdfDoc] = useState<pdfjsLib.PDFDocumentProxy | null>(null);
  const [numPages, setNumPages] = useState<number>(0);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [loadingPdf, setLoadingPdf] = useState<boolean>(docKind === 'pdf');
  const [pdfError, setPdfError] = useState<string>('');
  const [zoom, setZoom] = useState<number>(1);
  const [livePinchZoom, setLivePinchZoom] = useState<number | null>(null);
  const [rotation, setRotation] = useState<number>(0);
  const [containerWidth, setContainerWidth] = useState<number>(680);

  const zoomRef = useRef<number>(zoom);
  zoomRef.current = zoom;

  const pinchRef = useRef<PinchSession>({
    active: false,
    startDist: 0,
    startZoom: 1,
    startMidX: 0,
    startMidY: 0,
    contentOriginX: 0,
    contentOriginY: 0,
    currentScale: 1,
    lastMidX: 0,
    lastMidY: 0,
  });

  const pendingScrollRef = useRef<{ left: number; top: number } | null>(null);
  const lastTapRef = useRef<{ time: number; x: number; y: number } | null>(null);

  const textPreviewContent = useMemo(
    () => (docKind === 'text' ? decodeTextFromDataUrl(documentItem.dataUrl) : ''),
    [docKind, documentItem.dataUrl]
  );

  // Measure available viewport width for crisp fit-to-width rendering
  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;

    const updateWidth = () => {
      const w = el.clientWidth;
      if (w > 0) {
        setContainerWidth(Math.min(w, 860));
      }
    };

    updateWidth();
    const observer = new ResizeObserver(() => updateWidth());
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Apply anchored scroll position immediately after zoom commits
  useLayoutEffect(() => {
    if (!pendingScrollRef.current || !viewportRef.current) return;
    const { left, top } = pendingScrollRef.current;
    pendingScrollRef.current = null;
    const vp = viewportRef.current;
    vp.scrollLeft = Math.max(0, left);
    vp.scrollTop = Math.max(0, top);
    // Re-apply on next animation frame in case child layout finishes one tick later
    const rafId = window.requestAnimationFrame(() => {
      if (viewportRef.current) {
        viewportRef.current.scrollLeft = Math.max(0, left);
        viewportRef.current.scrollTop = Math.max(0, top);
      }
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [zoom]);

  // Helper to commit zoom anchored around a point inside the viewport
  const applyZoomAtPoint = useCallback(
    (nextZoomRaw: number, viewportRelX: number, viewportRelY: number) => {
      const vp = viewportRef.current;
      const oldZoom = zoomRef.current;
      const nextZoom = clampZoom(nextZoomRaw);
      if (nextZoom === oldZoom) return;

      if (vp) {
        const contentX = vp.scrollLeft + viewportRelX;
        const contentY = vp.scrollTop + viewportRelY;
        const factor = nextZoom / oldZoom;
        pendingScrollRef.current = {
          left: Math.max(0, contentX * factor - viewportRelX),
          top: Math.max(0, contentY * factor - viewportRelY),
        };
      }
      setZoom(nextZoom);
    },
    []
  );

  // Native 2-finger pinch-to-zoom, double-tap zoom, and trackpad Ctrl+Wheel zoom
  useEffect(() => {
    if (docKind !== 'pdf' && docKind !== 'image') return;
    const vp = viewportRef.current;
    if (!vp) return;

    const resetVisualTransform = () => {
      const layer = zoomLayerRef.current;
      if (layer) {
        layer.style.transform = '';
        layer.style.transformOrigin = '';
        layer.style.willChange = '';
      }
    };

    const handleTouchStart = (e: TouchEvent) => {
      if (e.touches.length === 2) {
        e.preventDefault();
        const t1 = e.touches[0];
        const t2 = e.touches[1];
        const dist = Math.max(10, getTouchDistance(t1, t2));
        const rect = vp.getBoundingClientRect();
        const midX = (t1.clientX + t2.clientX) / 2 - rect.left;
        const midY = (t1.clientY + t2.clientY) / 2 - rect.top;

        const layer = zoomLayerRef.current;
        const layerRect = layer ? layer.getBoundingClientRect() : rect;
        const originX = (t1.clientX + t2.clientX) / 2 - layerRect.left;
        const originY = (t1.clientY + t2.clientY) / 2 - layerRect.top;

        pinchRef.current = {
          active: true,
          startDist: dist,
          startZoom: zoomRef.current,
          startMidX: midX,
          startMidY: midY,
          contentOriginX: vp.scrollLeft + midX,
          contentOriginY: vp.scrollTop + midY,
          currentScale: 1,
          lastMidX: midX,
          lastMidY: midY,
        };

        if (layer) {
          layer.style.transformOrigin = `${originX}px ${originY}px`;
          layer.style.willChange = 'transform';
        }
        lastTapRef.current = null;
        setLivePinchZoom(zoomRef.current);
      } else if (e.touches.length === 1 && !pinchRef.current.active) {
        // Double-tap to toggle between 100% and 200% zoom anchored at tap point
        const touch = e.touches[0];
        const now = Date.now();
        const prev = lastTapRef.current;
        if (
          prev &&
          now - prev.time < 300 &&
          Math.hypot(touch.clientX - prev.x, touch.clientY - prev.y) < 32
        ) {
          e.preventDefault();
          lastTapRef.current = null;
          const rect = vp.getBoundingClientRect();
          const relX = touch.clientX - rect.left;
          const relY = touch.clientY - rect.top;
          const targetZoom = zoomRef.current > 1.25 ? 1 : 2;
          applyZoomAtPoint(targetZoom, relX, relY);
        } else {
          lastTapRef.current = { time: now, x: touch.clientX, y: touch.clientY };
        }
      }
    };

    const handleTouchMove = (e: TouchEvent) => {
      if (pinchRef.current.active && e.touches.length === 2) {
        e.preventDefault();
        const t1 = e.touches[0];
        const t2 = e.touches[1];
        const dist = Math.max(10, getTouchDistance(t1, t2));
        const rect = vp.getBoundingClientRect();
        const curMidX = (t1.clientX + t2.clientX) / 2 - rect.left;
        const curMidY = (t1.clientY + t2.clientY) / 2 - rect.top;

        const rawTargetZoom = pinchRef.current.startZoom * (dist / pinchRef.current.startDist);
        const clampedTargetZoom = clampZoom(rawTargetZoom);
        const visualScale = clampedTargetZoom / pinchRef.current.startZoom;

        const panX = curMidX - pinchRef.current.startMidX;
        const panY = curMidY - pinchRef.current.startMidY;

        pinchRef.current.currentScale = visualScale;
        pinchRef.current.lastMidX = curMidX;
        pinchRef.current.lastMidY = curMidY;

        const layer = zoomLayerRef.current;
        if (layer) {
          layer.style.transform = `translate3d(${panX}px, ${panY}px, 0) scale(${visualScale})`;
        }
        setLivePinchZoom(clampedTargetZoom);
      }
    };

    const finishPinch = (e: TouchEvent) => {
      if (!pinchRef.current.active) return;
      if (e.touches.length >= 2) return;

      const session = pinchRef.current;
      pinchRef.current.active = false;
      resetVisualTransform();
      setLivePinchZoom(null);

      const finalZoom = clampZoom(session.startZoom * session.currentScale);
      const scaleFactor = finalZoom / session.startZoom;

      pendingScrollRef.current = {
        left: Math.max(0, session.contentOriginX * scaleFactor - session.lastMidX),
        top: Math.max(0, session.contentOriginY * scaleFactor - session.lastMidY),
      };

      if (finalZoom !== session.startZoom) {
        setZoom(finalZoom);
      } else {
        // Still apply any pan offset if user dragged with two fingers without zooming
        vp.scrollLeft = Math.max(0, pendingScrollRef.current.left);
        vp.scrollTop = Math.max(0, pendingScrollRef.current.top);
        pendingScrollRef.current = null;
      }
    };

    // Trackpad pinch-to-zoom (Ctrl + wheel on desktop/tablets)
    const handleWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      const rect = vp.getBoundingClientRect();
      const relX = e.clientX - rect.left;
      const relY = e.clientY - rect.top;
      const deltaFactor = Math.exp(-e.deltaY * 0.004);
      applyZoomAtPoint(zoomRef.current * deltaFactor, relX, relY);
    };

    vp.addEventListener('touchstart', handleTouchStart, { passive: false });
    vp.addEventListener('touchmove', handleTouchMove, { passive: false });
    vp.addEventListener('touchend', finishPinch, { passive: true });
    vp.addEventListener('touchcancel', finishPinch, { passive: true });
    vp.addEventListener('wheel', handleWheel, { passive: false });

    return () => {
      vp.removeEventListener('touchstart', handleTouchStart);
      vp.removeEventListener('touchmove', handleTouchMove);
      vp.removeEventListener('touchend', finishPinch);
      vp.removeEventListener('touchcancel', finishPinch);
      vp.removeEventListener('wheel', handleWheel);
      resetVisualTransform();
    };
  }, [docKind, applyZoomAtPoint]);

  // Load PDF document via pdfjs-dist
  useEffect(() => {
    if (docKind !== 'pdf') {
      setPdfDoc(null);
      setNumPages(0);
      setLoadingPdf(false);
      setPdfError('');
      return;
    }

    let cancelled = false;
    let activeTask: pdfjsLib.PDFDocumentLoadingTask | null = null;
    let loadedProxy: pdfjsLib.PDFDocumentProxy | null = null;

    const loadPdf = async () => {
      setLoadingPdf(true);
      setPdfError('');
      setCurrentPage(1);
      try {
        let source: { data: Uint8Array } | { url: string };
        if (documentItem.dataUrl.startsWith('data:')) {
          const bytes = dataUrlToUint8Array(documentItem.dataUrl);
          source = { data: bytes };
        } else {
          source = { url: documentItem.dataUrl };
        }

        activeTask = pdfjsLib.getDocument(source);
        const doc = await activeTask.promise;
        if (cancelled) {
          void doc.cleanup();
          return;
        }
        loadedProxy = doc;
        setPdfDoc(doc);
        setNumPages(doc.numPages);
      } catch (err: unknown) {
        if (!cancelled) {
          const msg = err instanceof Error ? err.message : '';
          setPdfError(
            msg
              ? `PDF dosyası açılamadı: ${msg}`
              : 'PDF dosyası okunamadı. İndirerek görüntülemeyi deneyebilirsiniz.'
          );
        }
      } finally {
        if (!cancelled) {
          setLoadingPdf(false);
        }
      }
    };

    void loadPdf();

    return () => {
      cancelled = true;
      if (loadedProxy) {
        void loadedProxy.cleanup().catch(() => {});
      }
      if (activeTask) {
        void activeTask.destroy().catch(() => {});
      }
    };
  }, [docKind, documentItem.dataUrl]);

  // Keyboard shortcuts (Escape, Zoom, Page Jump)
  const scrollToPage = useCallback(
    (targetPage: number) => {
      const clamped = Math.max(1, Math.min(numPages || 1, targetPage));
      setCurrentPage(clamped);
      const el = pageRefs.current[clamped];
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    },
    [numPages]
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === '+' || e.key === '=') {
        setZoom((z) => clampZoom(z + 0.25));
      } else if (e.key === '-') {
        setZoom((z) => clampZoom(z - 0.25));
      } else if (docKind === 'pdf' && e.key === 'ArrowRight') {
        scrollToPage(currentPage + 1);
      } else if (docKind === 'pdf' && e.key === 'ArrowLeft') {
        scrollToPage(currentPage - 1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, docKind, currentPage, scrollToPage]);

  // Update active page badge while scrolling PDF pages
  const handleViewportScroll = useCallback(() => {
    if (docKind !== 'pdf' || numPages <= 1 || !viewportRef.current) return;
    const containerTop = viewportRef.current.getBoundingClientRect().top;
    let closestPage = 1;
    let minDistance = Infinity;
    for (let p = 1; p <= numPages; p++) {
      const node = pageRefs.current[p];
      if (!node) continue;
      const dist = Math.abs(node.getBoundingClientRect().top - containerTop - 24);
      if (dist < minDistance) {
        minDistance = dist;
        closestPage = p;
      }
    }
    setCurrentPage(closestPage);
  }, [docKind, numPages]);

  const [deliveryFeedback, setDeliveryFeedback] = useState<{
    type: 'ok' | 'error';
    message: string;
  } | null>(null);
  const [deliveringFile, setDeliveringFile] = useState(false);

  const handleDeliverFile = useCallback(
    async (mode: 'download' | 'share') => {
      if (!documentItem.dataUrl || deliveringFile) return;
      setDeliveringFile(true);
      setDeliveryFeedback(null);
      try {
        const res = await saveOrShareFile({
          fileName: documentItem.fileName || (docKind === 'image' ? 'belge.png' : 'belge.pdf'),
          mimeType:
            documentItem.mimeType ||
            (docKind === 'image' ? 'image/png' : 'application/pdf'),
          dataUrl: documentItem.dataUrl,
          mode,
          title: documentItem.title || documentItem.fileName || 'Vardiya 112 Belgesi',
          text: documentItem.fileName || 'Resmi Belge',
          dialogTitle: mode === 'share' ? 'Belgeyi Paylaş' : 'Belgeyi Kaydet / Aç',
          preferFileOpener: mode === 'download',
        });

        if (!res.ok) {
          setDeliveryFeedback({
            type: 'error',
            message:
              res.error ||
              'Belge cihazınıza kaydedilemedi. Lütfen paylaş seçeneğini deneyin.',
          });
        } else if (res.method !== 'cancelled') {
          setDeliveryFeedback({
            type: 'ok',
            message:
              mode === 'share'
                ? 'Belge paylaşım menüsüne aktarıldı.'
                : 'Belge indirildi / açıldı.',
          });
        }
      } finally {
        setDeliveringFile(false);
      }
    },
    [documentItem, docKind, deliveringFile]
  );

  const pageNumbers = useMemo(
    () => Array.from({ length: numPages }, (_, idx) => idx + 1),
    [numPages]
  );

  const displayedZoom = livePinchZoom ?? zoom;

  const surfaceClass = isLight
    ? 'bg-white border-slate-200 text-slate-900'
    : 'bg-[#0b101b] border-slate-800 text-slate-100';

  const toolbarBtnClass = isLight
    ? 'bg-slate-100 hover:bg-slate-200 border-slate-200 text-slate-700'
    : 'bg-slate-800/90 hover:bg-slate-700 border-slate-700 text-slate-200';

  const modalContent = (
    <div
      data-no-swipe="true"
      onClick={onClose}
      className="fixed inset-0 z-[130] bg-black/80 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4 safe-pt safe-pb animate-fade-in"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-4xl h-[92dvh] sm:h-[88dvh] rounded-2xl border shadow-2xl flex flex-col overflow-hidden ${surfaceClass}`}
      >
        {/* TOP HEADER */}
        <header
          className={`px-3.5 sm:px-5 py-3 border-b flex items-center justify-between gap-2.5 shrink-0 ${
            isLight ? 'bg-slate-50 border-slate-200' : 'bg-[#0f1523] border-slate-800'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-amber-500/15 border border-amber-500/35 text-amber-500 flex items-center justify-center shrink-0">
              {docKind === 'image' ? (
                <ImageIcon className="w-4 h-4" />
              ) : (
                <FileText className="w-4 h-4" />
              )}
            </div>
            <div className="min-w-0">
              <div className="text-[10px] font-bold uppercase tracking-wider text-amber-500 flex items-center gap-1">
                <Eye className="w-3 h-3 shrink-0" />
                <span>
                  {docKind === 'pdf'
                    ? 'PDF Belge Önizleme'
                    : docKind === 'image'
                    ? 'Görsel Önizleme'
                    : 'Belge Önizleme'}
                </span>
              </div>
              <h3 className="text-xs sm:text-sm font-extrabold truncate">
                {documentItem.fileName || documentItem.title || 'Resmi Belge'}
              </h3>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              disabled={deliveringFile}
              onClick={() => void handleDeliverFile('share')}
              className={`h-8.5 px-2.5 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer disabled:opacity-50 whitespace-nowrap ${toolbarBtnClass}`}
              title="Belgeyi Paylaş"
            >
              <Share2 className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline">Paylaş</span>
            </button>

            <button
              type="button"
              disabled={deliveringFile}
              onClick={() => void handleDeliverFile('download')}
              className="h-8.5 px-3 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 text-xs font-extrabold inline-flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap"
              title="Belgeyi Cihaza İndir"
            >
              {deliveringFile ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
              ) : (
                <Download className="w-3.5 h-3.5 shrink-0" />
              )}
              <span className="hidden sm:inline">İndir</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className={`w-8.5 h-8.5 rounded-xl border flex items-center justify-center transition cursor-pointer ${toolbarBtnClass}`}
              aria-label="Önizlemeyi Kapat"
              title="Kapat"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </header>

        {deliveryFeedback && (
          <div
            className={`px-3.5 sm:px-5 py-2 text-xs font-semibold border-b flex items-center justify-between gap-2 shrink-0 ${
              deliveryFeedback.type === 'error'
                ? 'bg-rose-500/12 border-rose-500/30 text-rose-500'
                : 'bg-emerald-500/12 border-emerald-500/30 text-emerald-500'
            }`}
          >
            <span>{deliveryFeedback.message}</span>
            <button
              type="button"
              onClick={() => setDeliveryFeedback(null)}
              className="text-[11px] underline cursor-pointer shrink-0"
            >
              Kapat
            </button>
          </div>
        )}

        {/* CONTROLS TOOLBAR (For PDF & Image) */}
        {(docKind === 'pdf' || docKind === 'image') && (
          <div
            className={`px-3.5 sm:px-5 py-2 border-b flex flex-wrap items-center justify-between gap-2 shrink-0 ${
              isLight ? 'bg-white border-slate-200/80' : 'bg-slate-900/70 border-slate-800/80'
            }`}
          >
            {/* Left: Page Navigation (PDF only) */}
            <div className="flex items-center gap-1.5">
              {docKind === 'pdf' && numPages > 0 ? (
                <>
                  <button
                    type="button"
                    disabled={currentPage <= 1}
                    onClick={() => scrollToPage(currentPage - 1)}
                    className={`w-7.5 h-7.5 rounded-lg border flex items-center justify-center disabled:opacity-35 transition cursor-pointer ${toolbarBtnClass}`}
                    title="Önceki Sayfa"
                    aria-label="Önceki Sayfa"
                  >
                    <ChevronLeft className="w-4 h-4" aria-hidden="true" />
                  </button>
                  <span className="text-xs font-bold tabular-nums px-1.5">
                    {currentPage} / {numPages}
                  </span>
                  <button
                    type="button"
                    disabled={currentPage >= numPages}
                    onClick={() => scrollToPage(currentPage + 1)}
                    className={`w-7.5 h-7.5 rounded-lg border flex items-center justify-center disabled:opacity-35 transition cursor-pointer ${toolbarBtnClass}`}
                    title="Sonraki Sayfa"
                    aria-label="Sonraki Sayfa"
                  >
                    <ChevronRight className="w-4 h-4" aria-hidden="true" />
                  </button>
                </>
              ) : (
                <span className={`text-[11px] font-semibold ${isLight ? 'text-slate-600' : 'text-slate-300'}`}>
                  {documentItem.title || 'Uygulama içi önizleme'}
                </span>
              )}
            </div>

            {/* Right: Zoom & Rotate Controls */}
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={displayedZoom <= MIN_ZOOM}
                onClick={() => setZoom((z) => clampZoom(z - 0.25))}
                className={`w-7.5 h-7.5 rounded-lg border flex items-center justify-center disabled:opacity-35 transition cursor-pointer ${toolbarBtnClass}`}
                title="Uzaklaştır"
                aria-label="Uzaklaştır"
              >
                <ZoomOut className="w-3.5 h-3.5" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={() => setZoom(1)}
                className={`h-7.5 px-2 rounded-lg border text-[11px] font-bold tabular-nums transition cursor-pointer ${toolbarBtnClass}`}
                title="Ekrana Sığdır (%100)"
                aria-label="Ekrana Sığdır (%100)"
              >
                %{Math.round(displayedZoom * 100)}
              </button>

              <button
                type="button"
                disabled={displayedZoom >= MAX_ZOOM}
                onClick={() => setZoom((z) => clampZoom(z + 0.25))}
                className={`w-7.5 h-7.5 rounded-lg border flex items-center justify-center disabled:opacity-35 transition cursor-pointer ${toolbarBtnClass}`}
                title="Yakınlaştır"
                aria-label="Yakınlaştır"
              >
                <ZoomIn className="w-3.5 h-3.5" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={() => {
                  setZoom(1);
                  setRotation(0);
                }}
                className={`h-7.5 px-2 rounded-lg border text-[11px] font-semibold hidden sm:inline-flex items-center gap-1 transition cursor-pointer ${toolbarBtnClass}`}
                title="Sığdır"
              >
                <Maximize2 className="w-3 h-3" aria-hidden="true" />
                <span>Sığdır</span>
              </button>

              <button
                type="button"
                onClick={() => setRotation((r) => (r + 90) % 360)}
                className={`w-7.5 h-7.5 rounded-lg border flex items-center justify-center transition cursor-pointer ${toolbarBtnClass}`}
                title="90° Döndür"
                aria-label="90 Derece Döndür"
              >
                <RotateCw className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        )}

        {/* MAIN VIEWPORT */}
        <div
          ref={viewportRef}
          onScroll={handleViewportScroll}
          style={{
            touchAction: docKind === 'pdf' || docKind === 'image' ? 'pan-x pan-y' : 'auto',
          }}
          className={`relative flex-1 overflow-auto p-3 sm:p-5 overscroll-contain ${
            isLight ? 'bg-slate-100/90' : 'bg-[#070a12]'
          }`}
        >
          {/* Floating live zoom badge while pinching */}
          {livePinchZoom !== null && (
            <div className="pointer-events-none fixed bottom-8 left-1/2 -translate-x-1/2 z-[98] px-3 py-1.5 rounded-xl bg-slate-950/90 border border-amber-500/40 text-amber-300 text-xs font-extrabold tabular-nums shadow-lg">
              %{Math.round(livePinchZoom * 100)}
            </div>
          )}

          {/* PDF CONTENT */}
          {docKind === 'pdf' && (
            <div ref={zoomLayerRef} className="min-h-full min-w-full w-max flex flex-col gap-4">
              {loadingPdf ? (
                <div className="my-auto mx-auto flex flex-col items-center gap-3 py-12 text-center">
                  <Loader2 className="w-8 h-8 text-amber-500 animate-spin" />
                  <div className="text-xs font-bold">PDF belgesi hazırlanıyor...</div>
                </div>
              ) : pdfError ? (
                <div
                  className={`my-auto mx-auto max-w-md w-full p-5 rounded-2xl border text-center space-y-3 ${
                    isLight
                      ? 'bg-white border-rose-200 text-slate-800'
                      : 'bg-slate-900 border-rose-500/30 text-slate-100'
                  }`}
                >
                  <AlertCircle className="w-8 h-8 text-rose-500 mx-auto" />
                  <div className="text-xs font-bold leading-relaxed">{pdfError}</div>
                  <button
                    type="button"
                    onClick={() => void handleDeliverFile('download')}
                    className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Dosyayı İndir</span>
                  </button>
                </div>
              ) : (
                pdfDoc &&
                pageNumbers.map((pageNum) => (
                  <div
                    key={pageNum}
                    ref={(el) => {
                      pageRefs.current[pageNum] = el;
                    }}
                    className="w-full"
                  >
                    <PdfPageCanvas
                      pdfDoc={pdfDoc}
                      pageNumber={pageNum}
                      zoom={zoom}
                      rotation={rotation}
                      containerWidth={containerWidth}
                      isLight={isLight}
                    />
                  </div>
                ))
              )}
            </div>
          )}

          {/* IMAGE CONTENT */}
          {docKind === 'image' && (
            <div
              ref={zoomLayerRef}
              className="min-h-full min-w-full w-max flex items-center justify-center p-2"
            >
              <img
                src={documentItem.dataUrl}
                alt={documentItem.fileName || 'Ekli Görsel'}
                style={{
                  width: `${Math.round(Math.max(240, containerWidth - 32) * zoom)}px`,
                  transform: rotation ? `rotate(${rotation}deg)` : undefined,
                  transformOrigin: 'center center',
                }}
                draggable={false}
                className="h-auto max-w-none select-none rounded-xl shadow-xl"
              />
            </div>
          )}

          {/* TEXT CONTENT */}
          {docKind === 'text' && (
            <div
              className={`max-w-3xl mx-auto p-4 sm:p-5 rounded-xl border text-xs font-mono whitespace-pre-wrap break-words leading-relaxed ${
                isLight
                  ? 'bg-white border-slate-200 text-slate-800'
                  : 'bg-slate-900 border-slate-800 text-slate-200'
              }`}
            >
              {textPreviewContent || 'Metin içeriği boş.'}
            </div>
          )}

          {/* UNSUPPORTED FORMAT FALLBACK (e.g. .doc / .docx) */}
          {docKind === 'other' && (
            <div className="h-full flex items-center justify-center p-4">
              <div
                className={`max-w-sm w-full p-6 rounded-2xl border text-center space-y-3.5 ${
                  isLight
                    ? 'bg-white border-slate-200 text-slate-800'
                    : 'bg-slate-900 border-slate-800 text-slate-100'
                }`}
              >
                <div className="w-12 h-12 rounded-2xl bg-amber-500/15 border border-amber-500/35 text-amber-500 flex items-center justify-center mx-auto">
                  <FileText className="w-6 h-6" />
                </div>
                <div className="space-y-1">
                  <div className="text-sm font-extrabold break-words">
                    {documentItem.fileName}
                  </div>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    Bu dosya biçimi tarayıcı içinde doğrudan önizlenemiyor. Görüntülemek için cihazınıza indirebilirsiniz.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleDeliverFile('download')}
                  className="w-full h-10 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-extrabold inline-flex items-center justify-center gap-2 transition cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  <span>Belgeyi İndir</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent;
};
