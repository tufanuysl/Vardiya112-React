import React, { useEffect, useRef, useState } from 'react';
import { Check, Eraser, PenTool, RotateCcw, ShieldCheck } from 'lucide-react';

const SAVED_SIG_STORAGE_KEY = 'vardiya112_saved_signature_v1';

export function getSavedSignatureFromStorage(): string {
  try {
    return localStorage.getItem(SAVED_SIG_STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

export function saveSignatureToStorage(dataUrl: string): void {
  try {
    if (dataUrl) {
      localStorage.setItem(SAVED_SIG_STORAGE_KEY, dataUrl);
    }
  } catch {
    // ignore storage errors
  }
}

interface SignaturePadBoxProps {
  value: string;
  onChange: (dataUrl: string) => void;
  signerName?: string;
  isLight: boolean;
  compact?: boolean;
  label?: string;
}

/**
 * Hybrid Digital Signature Capture Box:
 * - Touch & mouse smooth ink stroke canvas (260x84 compact PNG, < 10 KB)
 * - 1-tap "Kayıtlı İmzamı Kullan" recall from localStorage
 * - Clear / E-Paraf fallback (if left blank, verified digital seal still proves identity + timestamp)
 */
export const SignaturePadBox: React.FC<SignaturePadBoxProps> = ({
  value,
  onChange,
  signerName,
  isLight,
  compact = false,
  label = 'Dijital Islak İmza (İsteğe Bağlı — Çizmezseniz Doğrulanmış E-Paraf Basılır)',
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);
  const hasStrokeRef = useRef(false);
  const [savedSig, setSavedSig] = useState<string>(() => getSavedSignatureFromStorage());
  const [justSavedLocal, setJustSavedLocal] = useState(false);

  const canvasWidth = 320;
  const canvasHeight = compact ? 84 : 104;

  // Draw existing value into canvas when external value is recalled
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    if (!value) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      hasStrokeRef.current = false;
      return;
    }

    const img = new Image();
    img.onload = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      hasStrokeRef.current = true;
    };
    img.src = value;
  }, [value]);

  const getPointerPos = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    e.preventDefault();
    canvas.setPointerCapture(e.pointerId);
    drawingRef.current = true;
    hasStrokeRef.current = true;

    const { x, y } = getPointerPos(e);
    ctx.strokeStyle = '#0f2557'; // Authentic official blue-black pen ink
    ctx.lineWidth = 2.3;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(x, y);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    e.preventDefault();
    const { x, y } = getPointerPos(e);
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const finishStroke = (e?: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    drawingRef.current = false;
    const canvas = canvasRef.current;
    if (canvas && e) {
      try {
        canvas.releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }
    }
    if (canvas && hasStrokeRef.current) {
      const dataUrl = canvas.toDataURL('image/png');
      if (dataUrl.length <= 48000) {
        onChange(dataUrl);
      }
    }
  };

  const handleClear = () => {
    const canvas = canvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext('2d');
      ctx?.clearRect(0, 0, canvas.width, canvas.height);
    }
    hasStrokeRef.current = false;
    onChange('');
  };

  const handleSaveForReuse = () => {
    if (!value) return;
    saveSignatureToStorage(value);
    setSavedSig(value);
    setJustSavedLocal(true);
    window.setTimeout(() => setJustSavedLocal(false), 1800);
  };

  const handleUseSaved = () => {
    if (!savedSig) return;
    onChange(savedSig);
  };

  return (
    <div
      className={`rounded-xl border p-3 space-y-2 ${
        isLight ? 'bg-slate-50/90 border-slate-200' : 'bg-slate-900/70 border-slate-700/80'
      }`}
    >
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <span
          className={`text-[11px] font-bold flex items-center gap-1.5 ${
            isLight ? 'text-slate-700' : 'text-slate-200'
          }`}
        >
          <PenTool className="w-3.5 h-3.5 text-sky-500 shrink-0" />
          <span>{label}</span>
        </span>
        <div className="flex items-center gap-1.5">
          {savedSig && !value && (
            <button
              type="button"
              onClick={handleUseSaved}
              className="px-2 py-1 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-[10.5px] font-bold inline-flex items-center gap-1 transition cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Kayıtlı İmzam</span>
            </button>
          )}
          {value && (
            <button
              type="button"
              onClick={handleSaveForReuse}
              className={`px-2 py-1 rounded-lg border text-[10.5px] font-bold inline-flex items-center gap-1 transition cursor-pointer ${
                justSavedLocal
                  ? 'bg-emerald-600 border-emerald-500 text-white'
                  : isLight
                  ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                  : 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700'
              }`}
              title="Bir sonraki onaylarda tek dokunuşla kullanmak için cihazda sakla"
            >
              <Check className="w-3 h-3" />
              <span>{justSavedLocal ? 'Kaydedildi' : 'İmzayı Sakla'}</span>
            </button>
          )}
          {value && (
            <button
              type="button"
              onClick={handleClear}
              className={`px-2 py-1 rounded-lg border text-[10.5px] font-bold inline-flex items-center gap-1 transition cursor-pointer ${
                isLight
                  ? 'bg-white border-rose-200 text-rose-600 hover:bg-rose-50'
                  : 'bg-rose-950/40 border-rose-500/30 text-rose-300 hover:bg-rose-900/50'
              }`}
            >
              <Eraser className="w-3 h-3" />
              <span>Temizle</span>
            </button>
          )}
        </div>
      </div>

      {/* White paper-like drawing surface so blue-black ink is always legible */}
      <div className="relative rounded-lg border border-slate-300 bg-white overflow-hidden select-none">
        <canvas
          ref={canvasRef}
          width={canvasWidth}
          height={canvasHeight}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={finishStroke}
          onPointerCancel={finishStroke}
          className="w-full block touch-none cursor-crosshair"
          style={{ height: compact ? 84 : 104 }}
        />
        {!value && (
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-slate-400">
            <span className="text-[11px] font-semibold">
              Parmağınızla veya fareyle buraya imza çizin
            </span>
            <span className="text-[10px] text-slate-400/90 mt-0.5">
              Çizim yapmasanız bile doğrulanmış E-Paraf mührü eklenir
            </span>
          </div>
        )}
        <div className="pointer-events-none absolute bottom-1.5 left-3 right-3 border-b border-dashed border-slate-300/80" />
      </div>

      <div
        className={`flex items-center justify-between gap-2 text-[10px] ${
          isLight ? 'text-slate-500' : 'text-slate-400'
        }`}
      >
        <span className="inline-flex items-center gap-1 font-medium">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
          <span>
            Hibrit Onay: {value ? 'El İmzası + E-Paraf Zaman Damgası' : 'Doğrulanmış E-Paraf Mührü'}
          </span>
        </span>
        {signerName && <span className="font-bold truncate max-w-[150px]">{signerName}</span>}
      </div>
    </div>
  );
};
