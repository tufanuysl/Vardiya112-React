import React, { useState } from 'react';
import { Download, Share, Smartphone, WifiOff, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { useOnlineStatus } from '../hooks/useAppLifecycle';

interface PWAInstallButtonProps {
  isLight?: boolean;
  compact?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  isLight = false,
  compact = false,
}) => {
  const { isInstallable, isInstalled, isIOS, isNative, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  // Hide completely if already running as installed standalone PWA or Capacitor APK/IPA
  if (isInstalled || isNative) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className={`flex items-center justify-center gap-2 rounded-xl font-bold transition cursor-pointer ${
          compact ? 'px-3 py-2 text-xs' : 'w-full px-4 py-3 text-xs sm:text-sm'
        } bg-sky-600 hover:bg-sky-500 text-white shadow-sm`}
      >
        <Download className="w-4 h-4 shrink-0" />
        <span>Uygulamayı Cihaza Kur (PWA)</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={`flex items-center justify-center gap-2 rounded-xl border font-bold transition cursor-pointer ${
            compact ? 'px-3 py-2 text-xs' : 'w-full px-4 py-3 text-xs sm:text-sm'
          } ${
            isLight
              ? 'bg-sky-50 border-sky-200 text-sky-900 hover:bg-sky-100'
              : 'bg-sky-500/15 border-sky-500/35 text-sky-200 hover:bg-sky-500/25'
          }`}
        >
          <Smartphone className="w-4 h-4 shrink-0" />
          <span>iPhone / iPad Ana Ekrana Ekle</span>
        </button>

        {showIOSGuide && (
          <div
            onClick={() => setShowIOSGuide(false)}
            className="fixed inset-0 z-[80] flex items-center justify-center bg-black/65 backdrop-blur-xs p-4"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className={`w-full max-w-sm rounded-2xl border p-5 shadow-2xl space-y-3 ${
                isLight
                  ? 'bg-white border-slate-200 text-slate-900'
                  : 'bg-slate-900 border-slate-700 text-slate-100'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-extrabold">iOS Ana Ekrana Ekleme</h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  className="p-1.5 rounded-lg hover:bg-slate-500/15 cursor-pointer"
                  aria-label="Kapat"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <ol className="text-xs leading-relaxed space-y-2 opacity-90 list-decimal pl-4">
                <li>
                  Safari alt araç çubuğundaki{' '}
                  <span className="inline-flex items-center gap-0.5 font-bold">
                    <Share className="w-3.5 h-3.5 inline" /> Paylaş
                  </span>{' '}
                  simgesine dokunun.
                </li>
                <li>
                  Açılan listede aşağı kaydırıp <strong>Ana Ekrana Ekle</strong> seçeneğine dokunun.
                </li>
                <li>
                  Sağ üstten <strong>Ekle</strong> diyerek Vardiya 112&apos;yi tam ekran uygulama
                  olarak kullanın.
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="w-full py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold cursor-pointer"
              >
                Anladım
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed top-2 left-1/2 -translate-x-1/2 z-[90] safe-mt flex items-center gap-2 rounded-full bg-amber-500 px-3.5 py-1.5 text-[11px] font-extrabold text-slate-950 shadow-lg border border-amber-300/80 whitespace-nowrap"
    >
      <WifiOff className="w-3.5 h-3.5 shrink-0" />
      <span>Çevrimdışı Mod — Kayıtlı vardiya verileri gösteriliyor</span>
    </div>
  );
};
