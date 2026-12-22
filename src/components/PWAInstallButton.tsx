import React, { useState } from 'react';
import { Download, Share, Smartphone, WifiOff, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { useOnlineStatus } from '../hooks/useAppLifecycle';
import { isDesktopAdminOnlyMode } from '../services/platform/platformService';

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
  const [showApkGuide, setShowApkGuide] = useState(false);

  // Hide completely if already running inside the native Android/iOS APK/IPA or Electron Desktop app
  if (isNative || isDesktopAdminOnlyMode()) {
    return null;
  }

  const handleDownloadApk = () => {
    const a = document.createElement('a');
    a.href = '/api/apk/download/Vardiya112.apk';
    a.download = 'Vardiya112.apk';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setShowApkGuide(true);
  };

  return (
    <>
      <div className={`flex ${compact ? 'items-center gap-1.5' : 'flex-col sm:flex-row gap-2 w-full'}`}>
        <button
          type="button"
          onClick={handleDownloadApk}
          className={`flex items-center justify-center gap-2 rounded-xl font-extrabold transition cursor-pointer ${
            compact ? 'px-3 py-2 text-xs' : 'flex-1 px-4 py-3 text-xs sm:text-sm'
          } bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white shadow-md border border-emerald-400/30`}
        >
          <Download className="w-4 h-4 shrink-0" />
          <span>{compact ? 'APK İndir' : 'Android APK İndir (Vardiya112.apk)'}</span>
        </button>

        {!isInstalled && isInstallable && (
          <button
            type="button"
            onClick={() => void install()}
            className={`flex items-center justify-center gap-2 rounded-xl font-bold transition cursor-pointer ${
              compact ? 'px-3 py-2 text-xs' : 'flex-1 px-4 py-3 text-xs sm:text-sm'
            } bg-sky-600 hover:bg-sky-500 text-white shadow-sm`}
          >
            <Smartphone className="w-4 h-4 shrink-0" />
            <span>{compact ? 'Cihaza Kur' : 'Web Uygulaması Olarak Kur (PWA)'}</span>
          </button>
        )}

        {!isInstalled && isIOS && (
          <button
            type="button"
            onClick={() => setShowIOSGuide(true)}
            className={`flex items-center justify-center gap-2 rounded-xl border font-bold transition cursor-pointer ${
              compact ? 'px-3 py-2 text-xs' : 'flex-1 px-4 py-3 text-xs sm:text-sm'
            } ${
              isLight
                ? 'bg-sky-50 border-sky-200 text-sky-900 hover:bg-sky-100'
                : 'bg-sky-500/15 border-sky-500/35 text-sky-200 hover:bg-sky-500/25'
            }`}
          >
            <Smartphone className="w-4 h-4 shrink-0" />
            <span>iPhone / iPad Ana Ekrana Ekle</span>
          </button>
        )}
      </div>

      {showApkGuide && (
        <div
          onClick={() => setShowApkGuide(false)}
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
              <h3 className="text-sm font-extrabold text-emerald-500">
                Vardiya112.apk İndiriliyor
              </h3>
              <button
                type="button"
                onClick={() => setShowApkGuide(false)}
                className="p-1.5 rounded-lg hover:bg-slate-500/15 cursor-pointer"
                aria-label="Kapat"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <ol className="text-xs leading-relaxed space-y-2 opacity-90 list-decimal pl-4">
              <li>
                İndirilen <strong>Vardiya112.apk</strong> dosyasına bildirim çubuğundan veya{' '}
                <strong>İndirilenler (Downloads)</strong> klasöründen dokunun.
              </li>
              <li>
                Android güvenlik uyarısı çıkarsa{' '}
                <strong>&quot;Bu kaynaktan izin ver / Yine de yükle&quot;</strong> seçeneğini onaylayın.
              </li>
              <li>
                Kurulum tamamlandığında <strong>Vardiya 112</strong> ana ekranınıza eklenecektir.
              </li>
            </ol>
            <div className="flex items-center gap-2 pt-1">
              <a
                href="/api/apk/download/Vardiya112.apk"
                download="Vardiya112.apk"
                className="flex-1 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-center text-xs font-bold"
              >
                Tekrar İndir (.APK)
              </a>
              <button
                type="button"
                onClick={() => setShowApkGuide(false)}
                className="px-4 py-2.5 rounded-xl bg-slate-500/20 hover:bg-slate-500/30 text-xs font-bold cursor-pointer"
              >
                Kapat
              </button>
            </div>
          </div>
        </div>
      )}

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
};

export const OfflineIndicator: React.FC<{ lastUpdatedAt?: number | null }> = ({
  lastUpdatedAt = null,
}) => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  let timeText = '';
  if (lastUpdatedAt && Number.isFinite(lastUpdatedAt)) {
    const d = new Date(lastUpdatedAt);
    if (!Number.isNaN(d.getTime())) {
      timeText = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(
        2,
        '0'
      )}`;
    }
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className="w-full shrink-0 z-[90] bg-amber-500 text-slate-950 border-b border-amber-600/40 px-3 py-1.5 flex items-center justify-center gap-2 text-xs font-extrabold shadow-sm"
    >
      <WifiOff className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span className="truncate">
        {timeText
          ? `Çevrimdışısın, son güncelleme ${timeText}`
          : 'Çevrimdışısın, son kaydedilen nöbet verisi gösteriliyor'}
      </span>
    </div>
  );
};
