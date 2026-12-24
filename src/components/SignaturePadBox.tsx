import React, { useEffect, useRef, useState } from 'react';
import { Btn, Card, LinkBtn, yaScope } from './admin/ui';

const SAVED_SIG_STORAGE_KEY = 'vardiya112_saved_signature_v1';
const SAVED_SIG_LIST_KEY = 'vardiya112_saved_signatures_v2';
export const SIGNATURES_UPDATED_EVENT = 'vardiya112-signatures-updated';

export interface SavedSignatureItem {
  id: string;
  name: string;
  dataUrl: string;
  createdAt: string;
  isDefault: boolean;
}

function normalizeSignatureOwnerKey(rawName?: string | null): string {
  const clean = (rawName || '')
    .trim()
    .toLocaleUpperCase('tr-TR')
    .replace(/\s+/g, '_');
  if (!clean || clean === 'ANA_PROFILIM' || clean === 'PERSONEL') return '';
  return clean;
}

function resolveActiveSignatureOwnerKey(explicitOwner?: string): string {
  const fromArg = normalizeSignatureOwnerKey(explicitOwner);
  if (fromArg) return fromArg;

  if (typeof window !== 'undefined') {
    try {
      const impRaw = sessionStorage.getItem('VARDIYA_112_IMPERSONATED_PERSONNEL_V1');
      if (impRaw) {
        const parsedImp = JSON.parse(impRaw);
        const fromImp = normalizeSignatureOwnerKey(parsedImp?.personName);
        if (fromImp) return fromImp;
      }
    } catch {
      // ignore
    }

    try {
      const settingsRaw = localStorage.getItem('VARDIYA_112_SETTINGS');
      if (settingsRaw) {
        const parsedSettings = JSON.parse(settingsRaw);
        const fromSettings = normalizeSignatureOwnerKey(parsedSettings?.activeWorkerName);
        if (fromSettings) return fromSettings;
      }
    } catch {
      // ignore
    }
  }

  return 'DEFAULT_USER';
}

function getSignatureStorageKeys(ownerName?: string): { listKey: string; singleKey: string } {
  const ownerKey = resolveActiveSignatureOwnerKey(ownerName);
  return {
    listKey: `${SAVED_SIG_LIST_KEY}__${ownerKey}`,
    singleKey: `${SAVED_SIG_STORAGE_KEY}__${ownerKey}`,
  };
}

function notifySignaturesUpdated(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(SIGNATURES_UPDATED_EVENT));
  }
}

function persistSignatureList(list: SavedSignatureItem[], ownerName?: string): SavedSignatureItem[] {
  const { listKey, singleKey } = getSignatureStorageKeys(ownerName);
  let normalized = list.filter((item) => Boolean(item && item.dataUrl));
  if (normalized.length > 0 && !normalized.some((item) => item.isDefault)) {
    normalized = normalized.map((item, idx) => ({ ...item, isDefault: idx === 0 }));
  }
  const defaultItem = normalized.find((item) => item.isDefault) || normalized[0];
  try {
    localStorage.setItem(listKey, JSON.stringify(normalized));
    if (defaultItem?.dataUrl) {
      localStorage.setItem(singleKey, defaultItem.dataUrl);
    } else {
      localStorage.removeItem(singleKey);
    }
  } catch {
    // ignore storage quota errors
  }
  notifySignaturesUpdated();
  return normalized;
}

export function getSavedSignaturesFromStorage(ownerName?: string): SavedSignatureItem[] {
  const { listKey, singleKey } = getSignatureStorageKeys(ownerName);
  try {
    const rawList = localStorage.getItem(listKey);
    if (rawList) {
      const parsed = JSON.parse(rawList);
      if (Array.isArray(parsed)) {
        const valid = parsed.filter(
          (item): item is SavedSignatureItem =>
            Boolean(item && typeof item.id === 'string' && typeof item.dataUrl === 'string' && item.dataUrl)
        );
        if (valid.length > 0) {
          if (!valid.some((item) => item.isDefault)) {
            valid[0].isDefault = true;
          }
          return valid;
        }
        return [];
      }
    }

    const legacySingle = localStorage.getItem(singleKey) || '';
    if (legacySingle) {
      const migrated: SavedSignatureItem[] = [
        {
          id: `sig_default_${Date.now()}`,
          name: 'Varsayılan İmzam',
          dataUrl: legacySingle,
          createdAt: new Date().toISOString(),
          isDefault: true,
        },
      ];
      localStorage.setItem(listKey, JSON.stringify(migrated));
      return migrated;
    }
    return [];
  } catch {
    return [];
  }
}

export function getSavedSignatureFromStorage(ownerName?: string): string {
  const list = getSavedSignaturesFromStorage(ownerName);
  const def = list.find((item) => item.isDefault) || list[0];
  if (def?.dataUrl) return def.dataUrl;
  const { singleKey } = getSignatureStorageKeys(ownerName);
  try {
    return localStorage.getItem(singleKey) || '';
  } catch {
    return '';
  }
}

export function addSavedSignatureToStorage(
  dataUrl: string,
  name?: string,
  setAsDefault = true,
  ownerName?: string
): SavedSignatureItem[] {
  const cleanUrl = (dataUrl || '').trim();
  if (!cleanUrl) return getSavedSignaturesFromStorage(ownerName);

  const existing = getSavedSignaturesFromStorage(ownerName);
  const duplicate = existing.find((item) => item.dataUrl === cleanUrl);
  if (duplicate) {
    const updated = existing.map((item) => ({
      ...item,
      name: name?.trim() && item.id === duplicate.id ? name.trim() : item.name,
      isDefault: setAsDefault ? item.id === duplicate.id : item.isDefault,
    }));
    return persistSignatureList(updated, ownerName);
  }

  const label =
    name?.trim() || (existing.length === 0 ? 'Varsayılan İmzam' : `İmzam #${existing.length + 1}`);
  const nextItem: SavedSignatureItem = {
    id: `sig_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    name: label,
    dataUrl: cleanUrl,
    createdAt: new Date().toISOString(),
    isDefault: setAsDefault || existing.length === 0,
  };

  const nextList = [
    nextItem,
    ...existing.map((item) => ({
      ...item,
      isDefault: nextItem.isDefault ? false : item.isDefault,
    })),
  ].slice(0, 10);

  return persistSignatureList(nextList, ownerName);
}

export function setDefaultSavedSignatureInStorage(id: string, ownerName?: string): SavedSignatureItem[] {
  const existing = getSavedSignaturesFromStorage(ownerName);
  const updated = existing.map((item) => ({
    ...item,
    isDefault: item.id === id,
  }));
  return persistSignatureList(updated, ownerName);
}

export function deleteSavedSignatureFromStorage(id: string, ownerName?: string): SavedSignatureItem[] {
  const existing = getSavedSignaturesFromStorage(ownerName);
  const filtered = existing.filter((item) => item.id !== id);
  return persistSignatureList(filtered, ownerName);
}

export function saveSignatureToStorage(dataUrl: string, name?: string, ownerName?: string): void {
  addSavedSignatureToStorage(dataUrl, name, true, ownerName);
}

interface SignaturePadBoxProps {
  value: string;
  onChange: (dataUrl: string) => void;
  signerName?: string;
  isLight: boolean;
  compact?: boolean;
  label?: string;
  hideSaveButton?: boolean;
}

/**
 * Signature drawing box. The drawing is only a picture; the approval record (services/paraf.ts) is what proves who signed.
 * - Touch & mouse smooth ink stroke canvas (320x84/104 compact PNG, < 10 KB)
 * - 1-tap recall from saved signatures list in localStorage (isolated per personnel)
 * - May be left blank
 */
export const SignaturePadBox: React.FC<SignaturePadBoxProps> = ({
  value,
  onChange,
  signerName,
  isLight,
  compact = false,
  label = 'İmza çizimi',
  hideSaveButton = false,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);
  const hasStrokeRef = useRef(false);
  const [savedList, setSavedList] = useState<SavedSignatureItem[]>(() =>
    getSavedSignaturesFromStorage(signerName)
  );
  const [justSavedLocal, setJustSavedLocal] = useState(false);

  const canvasWidth = 320;
  const canvasHeight = compact ? 84 : 104;

  const defaultSavedSig = savedList.find((item) => item.isDefault) || savedList[0] || null;

  useEffect(() => {
    setSavedList(getSavedSignaturesFromStorage(signerName));
    const refresh = () => setSavedList(getSavedSignaturesFromStorage(signerName));
    window.addEventListener(SIGNATURES_UPDATED_EVENT, refresh);
    return () => window.removeEventListener(SIGNATURES_UPDATED_EVENT, refresh);
  }, [signerName]);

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
    const nextList = addSavedSignatureToStorage(value, undefined, true, signerName);
    setSavedList(nextList);
    setJustSavedLocal(true);
    window.setTimeout(() => setJustSavedLocal(false), 1800);
  };

  const handleUseSaved = (sigUrl?: string) => {
    const target = sigUrl || defaultSavedSig?.dataUrl;
    if (!target) return;
    onChange(target);
  };

  const isSaved = savedList.some((item) => item.dataUrl === value);
  return (
    <Card className={`${yaScope(isLight)} text-ya-ink p-3.5 flex flex-col gap-2.5`}>
      <div className="min-h-8 flex items-center justify-between gap-3">
        <span className="text-[15px] font-bold leading-snug">{label}</span>
        {value && <LinkBtn onClick={handleClear}>Temizle</LinkBtn>}
      </div>

      {/* Mürekkep her temada okunsun diye çizim alanı beyaz kağıttır */}
      <div className="relative rounded-xl border border-ya-fieldline bg-white overflow-hidden select-none">
        <canvas
          ref={canvasRef}
          width={canvasWidth}
          height={canvasHeight}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={finishStroke}
          onPointerCancel={finishStroke}
          className="w-full block touch-none cursor-crosshair"
          style={{ height: canvasHeight }}
        />
        {!value && (
          <span className="pointer-events-none absolute inset-0 grid place-items-center text-sm font-medium text-slate-500">
            Parmağınla buraya çiz
          </span>
        )}
        <div className="pointer-events-none absolute bottom-2 left-3 right-3 border-b border-dashed border-slate-300" />
      </div>

      {!hideSaveButton && savedList.length > 1 ? (
        <div role="group" aria-label="Kayıtlı imzalar" className="flex flex-wrap gap-2">
          {savedList.map((sig) => (
            <Btn key={sig.id} kind={value === sig.dataUrl ? 'solid' : 'outline'} aria-pressed={value === sig.dataUrl} onClick={() => handleUseSaved(sig.dataUrl)}>
              {sig.name}
            </Btn>
          ))}
        </div>
      ) : (
        !hideSaveButton &&
        defaultSavedSig &&
        !value && (
          <Btn className="self-start" onClick={() => handleUseSaved(defaultSavedSig.dataUrl)}>
            Kayıtlı imzamı kullan
          </Btn>
        )
      )}
      {!hideSaveButton && value && (!isSaved || justSavedLocal) && (
        <Btn className="self-start" disabled={justSavedLocal} onClick={handleSaveForReuse}>
          {justSavedLocal ? 'Bu telefona kaydedildi' : 'Bu telefona kaydet'}
        </Btn>
      )}

      <p className="text-[13px] leading-snug text-ya-sub">
        Çizmesen de onayın adın ve saatinle kaydedilir. Bu çizim ıslak imza ya da e-imza yerine geçmez.
      </p>
    </Card>
  );
};
