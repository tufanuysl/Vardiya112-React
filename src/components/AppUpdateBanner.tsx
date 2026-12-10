import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  ExternalLink,
  Loader2,
  RefreshCw,
  Settings,
  ShieldAlert,
  ShieldCheck,
  X,
} from 'lucide-react';
import type { AppUpdatePhase, AppUpdateState } from '../hooks/useAppUpdate';
import { formatApkSizeMB } from '../services/appUpdateService';

interface AppUpdateBannerProps {
  update: AppUpdateState;
  isLight: boolean;
}

function getPhaseLabel(update: AppUpdateState): string {
  const phase: AppUpdatePhase = update.updatePhase;
  switch (phase) {
    case 'checking':
      return 'Güncelleme kontrol ediliyor';
    case 'up_to_date':
      return 'Uygulama güncel';
    case 'available':
      return 'Yeni sürüm bulundu';
    case 'downloading':
      return `APK indiriliyor (%${update.progressPercent})`;
    case 'verifying':
      return 'APK doğrulanıyor';
    case 'ready_to_install':
      return 'Yüklemeye hazır';
    case 'installing':
      return update.isNativeIos
        ? 'App Store / TestFlight açılıyor'
        : 'Android yükleyicisi açılıyor';
    case 'completed':
      return 'Güncelleme tamamlandı';
    case 'error':
      return 'İndirme veya doğrulama hatası';
    default:
      return 'Yeni sürüm bulundu';
  }
}

export const AppUpdateBanner: React.FC<AppUpdateBannerProps> = ({ update, isLight }) => {
  if (!update.updateAvailable || update.dismissed) {
    return null;
  }

  const apkSizeLabel = formatApkSizeMB(update.apkSizeBytes);
  const phaseLabel = getPhaseLabel(update);
  const isDownloading = update.updatePhase === 'downloading';
  const isVerifying = update.updatePhase === 'verifying';
  const isError = update.updatePhase === 'error';
  const isCompleted = update.updatePhase === 'completed';
  const isReady = update.updatePhase === 'ready_to_install';

  const progressBarBlock =
    (isDownloading || isVerifying) && update.isNativeAndroid ? (
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-[11px] font-mono tabular-nums">
          <span className="font-semibold text-emerald-500">{phaseLabel}</span>
          <span>
            {update.totalBytes > 0
              ? `${formatApkSizeMB(update.bytesDownloaded)} / ${formatApkSizeMB(update.totalBytes)}`
              : `%${update.progressPercent}`}
          </span>
        </div>
        <div
          className={`h-2 w-full rounded-full overflow-hidden ${
            isLight ? 'bg-slate-200' : 'bg-slate-800'
          }`}
        >
          <div
            className="h-full bg-emerald-500 transition-all duration-150"
            style={{ width: `${Math.max(4, Math.min(100, update.progressPercent))}%` }}
          />
        </div>
      </div>
    ) : null;

  const errorOrPermissionBlock =
    isError || update.permissionRequired ? (
      <div
        className={`p-3 rounded-xl border text-[11px] leading-relaxed space-y-2 ${
          update.permissionRequired
            ? isLight
              ? 'bg-amber-50 border-amber-200 text-amber-900'
              : 'bg-amber-950/35 border-amber-500/35 text-amber-200'
            : isLight
            ? 'bg-rose-50 border-rose-200 text-rose-900'
            : 'bg-rose-950/35 border-rose-500/35 text-rose-200'
        }`}
      >
        <div className="flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <div className="min-w-0">
            <div className="font-bold">
              {update.permissionRequired ? 'Yükleme İzni Gerekli' : 'Güncelleme Hatası'}
            </div>
            <div>
              {update.errorMessage ||
                'İndirme veya güvenlik doğrulaması sırasında bir sorun oluştu. Lütfen tekrar deneyin.'}
            </div>
          </div>
        </div>
        {update.permissionRequired && (
          <button
            type="button"
            onClick={() => void update.openInstallPermissionSettings()}
            className="w-full h-9 px-3 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-[11px] font-bold inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
          >
            <Settings className="w-3.5 h-3.5" />
            <span>Ayarlardan Yükleme İznini Aç</span>
          </button>
        )}
      </div>
    ) : null;

  const statusPillRow = (
    <div
      className={`px-3 py-2 rounded-xl border text-[11px] font-mono tabular-nums flex items-center justify-between gap-2 flex-wrap ${
        isLight
          ? 'bg-slate-50 border-slate-200 text-slate-600'
          : 'bg-slate-900/70 border-slate-800 text-slate-300'
      }`}
    >
      <span>
        Yüklü: {update.localVersion}
        {update.isNativeApk && update.localVersionCode > 0 ? ` (${update.localVersionCode})` : ''}
      </span>
      <span>→</span>
      <span className="font-bold text-emerald-500">
        Yeni: {update.latestVersion}
        {update.isNativeApk && update.latestVersionCode > 0 ? ` (${update.latestVersionCode})` : ''}
      </span>
      {apkSizeLabel && <span className="text-slate-400">· {apkSizeLabel}</span>}
    </div>
  );

  // MANDATORY (FORCE) UPDATE MODAL — Dismissing/skipping is blocked
  if (update.forceUpdate && !isCompleted) {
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
                Zorunlu Güncelleme · {phaseLabel}
              </div>
              <h3 className="text-base font-extrabold leading-snug mt-0.5">
                {update.releaseTitle}
              </h3>
            </div>
          </div>

          <p className={`text-xs leading-relaxed ${isLight ? 'text-slate-600' : 'text-slate-300'}`}>
            {update.releaseNotes ||
              'Sunucuda yeni uygulama sürümü yayınlandı. Uygulamayı kullanmaya devam edebilmek için şimdi güncelleyin.'}
          </p>

          {statusPillRow}
          {progressBarBlock}
          {errorOrPermissionBlock}

          {isReady && !update.permissionRequired && (
            <div
              className={`p-3 rounded-xl border text-[11px] flex items-center gap-2 ${
                isLight
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : 'bg-emerald-950/35 border-emerald-500/35 text-emerald-200'
              }`}
            >
              <ShieldCheck className="w-4 h-4 shrink-0 text-emerald-500" />
              <span>APK dosyası ve imzası doğrulandı. Kuruluma devam etmek için dokunun.</span>
            </div>
          )}

          <div className="flex flex-col gap-2 pt-1">
            {isDownloading ? (
              <button
                type="button"
                onClick={() => void update.cancelDownload()}
                className="w-full h-11 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-extrabold inline-flex items-center justify-center gap-2 shadow-md transition cursor-pointer"
              >
                <X className="w-4 h-4" />
                <span>İndirmeyi İptal Et</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={update.isApplying || isVerifying}
                onClick={() => void (isError ? update.retryUpdate() : update.applyUpdate())}
                className="w-full h-11 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-xs font-extrabold inline-flex items-center justify-center gap-2 shadow-md transition cursor-pointer"
              >
                {update.isApplying || isVerifying ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                    <span>{phaseLabel}</span>
                  </>
                ) : isError ? (
                  <>
                    <RefreshCw className="w-4 h-4 shrink-0" />
                    <span>Tekrar Dene</span>
                  </>
                ) : update.isNativeIos ? (
                  <>
                    <ExternalLink className="w-4 h-4 shrink-0" />
                    <span>App Store / TestFlight ile Güncelle</span>
                  </>
                ) : update.isNativeAndroid ? (
                  <>
                    <Download className="w-4 h-4 shrink-0" />
                    <span>
                      {isReady
                        ? 'Yüklemeyi Başlat'
                        : `Şimdi İndir ve Yükle${apkSizeLabel ? ` (${apkSizeLabel})` : ''}`}
                    </span>
                  </>
                ) : (
                  <>
                    <RefreshCw className="w-4 h-4 shrink-0" />
                    <span>Şimdi Güncelle</span>
                  </>
                )}
              </button>
            )}

            {update.isNativeAndroid && (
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
          </div>
        </div>
      </div>
    );
  }

  // OPTIONAL FLOATING UPDATE BANNER OR COMPLETED CONFIRMATION
  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-20 sm:bottom-5 left-1/2 -translate-x-1/2 z-[85] w-[calc(100%-1.5rem)] max-w-md animate-fade-in"
    >
      <div
        className={`rounded-2xl border shadow-2xl p-3.5 space-y-2.5 backdrop-blur-md ${
          isError
            ? isLight
              ? 'bg-white/95 border-rose-300 text-slate-900'
              : 'bg-[#0e1628]/95 border-rose-500/45 text-white'
            : isLight
            ? 'bg-white/95 border-emerald-300 text-slate-900'
            : 'bg-[#0e1628]/95 border-emerald-500/40 text-white'
        }`}
      >
        <div className="flex items-start justify-between gap-2.5">
          <div className="flex items-start gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-500/35 text-emerald-500 flex items-center justify-center shrink-0 mt-0.5">
              {isCompleted ? (
                <CheckCircle2 className="w-4 h-4" />
              ) : update.isNativeAndroid ? (
                <Download className="w-4 h-4" />
              ) : (
                <RefreshCw className={`w-4 h-4 ${update.isApplying ? 'animate-spin' : ''}`} />
              )}
            </div>
            <div className="min-w-0">
              <div className="text-xs font-extrabold leading-tight flex items-center gap-1.5 flex-wrap">
                <span>{phaseLabel}</span>
                {!isCompleted && (
                  <span className="font-mono text-emerald-500">{update.latestVersion}</span>
                )}
              </div>
              <p
                className={`text-[11px] leading-snug mt-0.5 line-clamp-2 ${
                  isLight ? 'text-slate-600' : 'text-slate-300'
                }`}
              >
                {isCompleted
                  ? `Uygulamanız ${update.localVersion} sürümüne başarıyla güncellendi.`
                  : update.releaseNotes || update.releaseTitle}
              </p>
            </div>
          </div>
          {!isDownloading && (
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
          )}
        </div>

        {!isCompleted && statusPillRow}
        {progressBarBlock}
        {errorOrPermissionBlock}

        {!isCompleted && (
          <div className="flex items-center gap-2">
            {isDownloading ? (
              <button
                type="button"
                onClick={() => void update.cancelDownload()}
                className="flex-1 h-9 px-3 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
              >
                <X className="w-3.5 h-3.5 shrink-0" />
                <span>İptal Et</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={update.isApplying || isVerifying}
                onClick={() => void (isError ? update.retryUpdate() : update.applyUpdate())}
                className="flex-1 h-9 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
              >
                {update.isApplying || isVerifying ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                    <span>{phaseLabel}</span>
                  </>
                ) : isError ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 shrink-0" />
                    <span>Tekrar Dene</span>
                  </>
                ) : update.isNativeIos ? (
                  <>
                    <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                    <span>App Store / TestFlight</span>
                  </>
                ) : update.isNativeAndroid ? (
                  <>
                    <Download className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      {isReady
                        ? 'Yüklemeyi Başlat'
                        : `Güncellemeyi İndir${apkSizeLabel ? ` (${apkSizeLabel})` : ''}`}
                    </span>
                  </>
                ) : (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 shrink-0" />
                    <span>Şimdi Güncelle</span>
                  </>
                )}
              </button>
            )}

            {!isDownloading && (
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
            )}
          </div>
        )}
      </div>
    </div>
  );
};
