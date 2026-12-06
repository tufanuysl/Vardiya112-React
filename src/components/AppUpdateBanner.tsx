import React, { useState } from 'react';
import { Download, ExternalLink, RefreshCw, ShieldAlert, X } from 'lucide-react';
import type { AppUpdateState } from '../hooks/useAppUpdate';
import { formatApkSizeMB } from '../services/appUpdateService';

interface AppUpdateBannerProps {
  update: AppUpdateState;
  isLight: boolean;
}

export const AppUpdateBanner: React.FC<AppUpdateBannerProps> = ({ update, isLight }) => {
  const [apkStarted, setApkStarted] = useState(false);

  if (!update.updateAvailable || update.dismissed) {
    return null;
  }

  const apkSizeLabel = formatApkSizeMB(update.apkSizeBytes);

  const handleApply = async () => {
    if (update.isNativeApk) {
      setApkStarted(true);
    }
    await update.applyUpdate();
  };

  // MANDATORY (FORCE) UPDATE MODAL
  if (update.forceUpdate) {
    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Zorunlu Uygulama Güncellemesi"
        className="fixed inset-0 z-[120] bg-black/80 backdrop-blur-md flex items-center justify-center p-4 animate-fade-in"
      >
        <div
          className={`w-full max-w-md rounded-3xl border shadow-2xl p-5 sm:p-6 space-y-4 ${
            isLight
              ? 'bg-white border-slate-200 text-slate-900'
              : 'bg-[#0e1525] border-slate-700/90 text-white'
          }`}
        >
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-2xl bg-orange-500/15 border border-orange-500/35 text-orange-500 flex items-center justify-center shrink-0">
              <ShieldAlert className="w-5 h-5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-[11px] font-bold uppercase tracking-wider text-orange-500">
                Güncelleme Gerekli · {update.latestVersion}
              </div>
              <h3 className="text-base font-extrabold leading-snug mt-0.5">
                {update.releaseTitle}
              </h3>
            </div>
          </div>

          <p className={`text-xs leading-relaxed ${isLight ? 'text-slate-600' : 'text-slate-300'}`}>
            {update.releaseNotes ||
              'Sunucuda yeni uygulama sürümü yayınlandı. Sorunsuz devam edebilmek için uygulamanızı şimdi güncelleyin.'}
          </p>

          <div
            className={`px-3 py-2 rounded-xl border text-[11px] font-mono tabular-nums flex items-center justify-between gap-2 ${
              isLight
                ? 'bg-slate-50 border-slate-200 text-slate-600'
                : 'bg-slate-900/70 border-slate-800 text-slate-400'
            }`}
          >
            <span>Yüklü: {update.localVersion}</span>
            <span>→</span>
            <span className="font-bold text-emerald-500">Yeni: {update.latestVersion}</span>
          </div>

          {update.isNativeApk && apkStarted && (
            <div
              className={`p-3 rounded-xl border text-[11px] leading-relaxed ${
                isLight
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : 'bg-emerald-950/35 border-emerald-500/35 text-emerald-200'
              }`}
            >
              İndirme başlatıldı. Bildirim çubuğundan <strong>Vardiya112.apk</strong> dosyasına
              dokunup <strong>Güncelle</strong> deyin. <em>"Paket mevcut bir paketle çakıştı"</em>{' '}
              uyarısı çıkarsa eski <strong>Vardiya 112</strong> uygulamasını bir kez kaldırıp
              indirilen APK&apos;yı kurun — tüm verileriniz bulutta korunur.
            </div>
          )}

          <div className="flex flex-col gap-2 pt-1">
            <button
              type="button"
              disabled={update.isApplying}
              onClick={() => void handleApply()}
              className="w-full h-11 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-xs font-extrabold inline-flex items-center justify-center gap-2 shadow-md transition cursor-pointer"
            >
              {update.isNativeApk ? (
                <>
                  <Download className="w-4 h-4 shrink-0" />
                  <span>
                    {update.isApplying
                      ? 'İndirme Başlatılıyor...'
                      : `Yeni Sürümü İndir ve Kur${apkSizeLabel ? ` (${apkSizeLabel})` : ''}`}
                  </span>
                </>
              ) : (
                <>
                  <RefreshCw className={`w-4 h-4 shrink-0 ${update.isApplying ? 'animate-spin' : ''}`} />
                  <span>{update.isApplying ? 'Güncelleniyor...' : 'Şimdi Güncelle'}</span>
                </>
              )}
            </button>

            {update.isNativeApk && (
              <button
                type="button"
                onClick={() => void update.openLiveWebApp()}
                className={`w-full h-9 rounded-xl border text-[11px] font-bold inline-flex items-center justify-center gap-1.5 transition cursor-pointer ${
                  isLight
                    ? 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-700'
                    : 'bg-slate-900 hover:bg-slate-800 border-slate-700 text-slate-300'
                }`}
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Canlı Sunucu Sürümünü Tarayıcıda Aç</span>
              </button>
            )}

            <button
              type="button"
              onClick={update.dismissBanner}
              className={`w-full h-9 rounded-xl text-[11px] font-semibold transition cursor-pointer ${
                isLight
                  ? 'text-slate-500 hover:bg-slate-100 hover:text-slate-700'
                  : 'text-slate-400 hover:bg-slate-800/70 hover:text-slate-200'
              }`}
            >
              Şimdilik Geç
            </button>
          </div>
        </div>
      </div>
    );
  }

  // NON-INTRUSIVE FLOATING UPDATE BANNER
  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-20 sm:bottom-5 left-1/2 -translate-x-1/2 z-[85] w-[calc(100%-1.5rem)] max-w-md animate-fade-in"
    >
      <div
        className={`rounded-2xl border shadow-2xl p-3.5 space-y-2.5 backdrop-blur-md ${
          isLight
            ? 'bg-white/95 border-emerald-300 text-slate-900'
            : 'bg-[#0e1628]/95 border-emerald-500/40 text-white'
        }`}
      >
        <div className="flex items-start justify-between gap-2.5">
          <div className="flex items-start gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-500/35 text-emerald-500 flex items-center justify-center shrink-0 mt-0.5">
              {update.isNativeApk ? (
                <Download className="w-4 h-4" />
              ) : (
                <RefreshCw className={`w-4 h-4 ${update.isApplying ? 'animate-spin' : ''}`} />
              )}
            </div>
            <div className="min-w-0">
              <div className="text-xs font-extrabold leading-tight flex items-center gap-1.5 flex-wrap">
                <span>Yeni Güncelleme Hazır</span>
                <span className="font-mono text-emerald-500">{update.latestVersion}</span>
              </div>
              <p
                className={`text-[11px] leading-snug mt-0.5 line-clamp-2 ${
                  isLight ? 'text-slate-600' : 'text-slate-300'
                }`}
              >
                {update.releaseNotes || update.releaseTitle}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={update.dismissBanner}
            className={`p-1 rounded-lg transition cursor-pointer shrink-0 ${
              isLight ? 'hover:bg-slate-100 text-slate-500' : 'hover:bg-slate-800 text-slate-400'
            }`}
            aria-label="Güncelleme bildirimini kapat"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {update.isNativeApk && apkStarted && (
          <div
            className={`px-2.5 py-2 rounded-xl border text-[10.5px] leading-snug ${
              isLight
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : 'bg-emerald-950/40 border-emerald-500/35 text-emerald-200'
            }`}
          >
            APK indiriliyor — bildirimden açıp <strong>Güncelle</strong> deyin.{' '}
            <em>"Paket çakıştı"</em> uyarısı alırsanız eski uygulamayı bir kez kaldırıp indirilen
            APK&apos;yı kurun (verileriniz bulutta korunur).
          </div>
        )}

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={update.isApplying}
            onClick={() => void handleApply()}
            className="flex-1 h-9 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
          >
            {update.isNativeApk ? (
              <>
                <Download className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {update.isApplying
                    ? 'Başlatılıyor...'
                    : `Güncellemeyi İndir${apkSizeLabel ? ` (${apkSizeLabel})` : ''}`}
                </span>
              </>
            ) : (
              <>
                <RefreshCw className={`w-3.5 h-3.5 shrink-0 ${update.isApplying ? 'animate-spin' : ''}`} />
                <span>{update.isApplying ? 'Güncelleniyor...' : 'Şimdi Güncelle'}</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={update.dismissBanner}
            className={`h-9 px-3 rounded-xl border text-xs font-semibold transition cursor-pointer shrink-0 ${
              isLight
                ? 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-600'
                : 'bg-slate-900 hover:bg-slate-800 border-slate-700 text-slate-300'
            }`}
          >
            Sonra
          </button>
        </div>
      </div>
    </div>
  );
};
