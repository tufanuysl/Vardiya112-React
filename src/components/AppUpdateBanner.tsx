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
      return 'Yeni sürüm hazır';
    case 'downloading':
      return update.isDownloadingApk || (!update.hasOtaPackage && update.hasApkPackage)
        ? `APK indiriliyor (%${update.progressPercent})`
        : `Güncelleme indiriliyor (%${update.progressPercent})`;
    case 'verifying':
      return 'SHA-256 doğrulaması yapılıyor';
    case 'ready_to_install':
      return 'Dosya doğrulandı ve indirmeye hazır';
    case 'installing':
      if (update.hasOtaPackage && !update.isDownloadingApk) {
        return 'Yeni sürüm kuruluyor...';
      }
      return update.isNativeIos
        ? 'App Store / TestFlight açılıyor'
        : 'Yeni sürüm başlatılıyor';
    case 'completed':
      return 'Güncelleme tamamlandı';
    case 'error':
      return 'İndirme veya doğrulama hatası';
    default:
      return 'Yeni sürüm hazır';
  }
}

export const AppUpdateBanner: React.FC<AppUpdateBannerProps> = ({ update, isLight }) => {
  if (!update.updateAvailable || update.dismissed) {
    return null;
  }

  const primarySizeBytes = update.hasOtaPackage ? update.otaSizeBytes : update.apkSizeBytes;
  const primarySizeLabel = formatApkSizeMB(primarySizeBytes);
  const apkSizeLabel = formatApkSizeMB(update.apkSizeBytes);
  const phaseLabel = getPhaseLabel(update);
  const isDownloading = update.updatePhase === 'downloading';
  const isVerifying = update.updatePhase === 'verifying';
  const isInstalling = update.updatePhase === 'installing';
  const isError = update.updatePhase === 'error';
  const isCompleted = update.updatePhase === 'completed';
  const isReady = update.updatePhase === 'ready_to_install';
  const isBusy = update.isApplying || update.isDownloadingApk || isVerifying || isInstalling;

  const progressBarBlock =
    isDownloading || isVerifying || isInstalling ? (
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-[12px] font-semibold tabular-nums">
          <span className="text-[var(--accent)]">{phaseLabel}</span>
          <span>
            {update.totalBytes > 0 && (isDownloading || isVerifying)
              ? `${formatApkSizeMB(update.bytesDownloaded)} / ${formatApkSizeMB(update.totalBytes)}`
              : `%${Math.max(0, Math.min(100, update.progressPercent))}`}
          </span>
        </div>
        <div
          className={`h-2 w-full rounded-full overflow-hidden ${
            isLight ? 'bg-slate-200' : 'bg-slate-800'
          }`}
        >
          <div
            className="h-full bg-[var(--accent)] transition-all duration-150"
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
      className={`px-3 py-2 rounded-2xl border text-[12px] font-semibold tabular-nums flex items-center justify-between gap-2 flex-wrap ${
        isLight
          ? 'bg-slate-50 border-slate-200 text-slate-600'
          : 'bg-slate-900/70 border-slate-800 text-slate-300'
      }`}
    >
      <span>Yüklü: {update.localVersion}</span>
      <span>→</span>
      <span className="font-bold text-[var(--accent)]">Yeni: {update.latestVersion}</span>
      {primarySizeLabel && <span className="text-slate-400">· {primarySizeLabel}</span>}
    </div>
  );

  const renderPrimaryActionContent = (compact = false) => {
    if (isBusy) {
      return (
        <>
          <Loader2 className={`${compact ? 'w-3.5 h-3.5' : 'w-4 h-4'} animate-spin shrink-0`} />
          <span>{phaseLabel}</span>
        </>
      );
    }
    if (isError) {
      return (
        <>
          <RefreshCw className={`${compact ? 'w-3.5 h-3.5' : 'w-4 h-4'} shrink-0`} />
          <span>Tekrar Dene</span>
        </>
      );
    }
    if (update.hasOtaPackage) {
      if (update.preparation === 'ready') return 'Hazır · Şimdi uygula';
      if (update.preparation === 'downloading') return 'İndiriliyor · Şimdi güncelle';
      const desktopLabel = compact
        ? `Uygulamayı Güncelle${primarySizeLabel ? ` (${primarySizeLabel})` : ''}`
        : `Masaüstü Uygulamasını Güncelle${primarySizeLabel ? ` (${primarySizeLabel})` : ''}`;
      const defaultLabel = compact
        ? `İndir ve Güncelle${primarySizeLabel ? ` (${primarySizeLabel})` : ''}`
        : `Şimdi İndir ve Güncelle${primarySizeLabel ? ` (${primarySizeLabel})` : ''}`;
      return (
        <>
          <Download className={`${compact ? 'w-3.5 h-3.5' : 'w-4 h-4'} shrink-0`} />
          <span>{update.isDesktopApp ? desktopLabel : defaultLabel}</span>
        </>
      );
    }
    if (update.isNativeIos) {
      return (
        <>
          <ExternalLink className={`${compact ? 'w-3.5 h-3.5' : 'w-4 h-4'} shrink-0`} />
          <span>App Store / TestFlight</span>
        </>
      );
    }
    if (update.hasApkPackage) {
      return (
        <>
          <Download className={`${compact ? 'w-3.5 h-3.5' : 'w-4 h-4'} shrink-0`} />
          <span>
            {isReady
              ? 'Yüklemeyi Başlat'
              : `APK İndir${apkSizeLabel ? ` (${apkSizeLabel})` : ''}`}
          </span>
        </>
      );
    }
    return (
      <>
        <RefreshCw className={`${compact ? 'w-3.5 h-3.5' : 'w-4 h-4'} shrink-0`} />
        <span>Şimdi Güncelle</span>
      </>
    );
  };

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
              'Sunucuda yeni uygulama sürümü yayınlandı. Güncel paketi indirip kurarak devam edebilirsiniz.'}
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
              <span>APK dosyası SHA-256 ile doğrulandı ve cihazınıza indirildi.</span>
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
                disabled={isBusy}
                onClick={() => void (isError ? update.retryUpdate() : update.applyUpdate())}
                className="w-full h-11 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-xs font-extrabold inline-flex items-center justify-center gap-2 shadow-md transition cursor-pointer"
              >
                {renderPrimaryActionContent(false)}
              </button>
            )}

            {!isDownloading && update.hasOtaPackage && update.hasApkPackage && !update.isDesktopApp && (
              <button
                type="button"
                disabled={isBusy}
                onClick={() => void update.downloadApkFile()}
                className={`w-full h-9 rounded-xl border text-[11px] font-bold inline-flex items-center justify-center gap-1.5 transition cursor-pointer disabled:opacity-60 ${
                  isLight
                    ? 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-700'
                    : 'bg-slate-900 hover:bg-slate-800 border-slate-700 text-slate-300'
                }`}
              >
                <Download className="w-3.5 h-3.5 text-emerald-500" />
                <span>İmzalı APK İndir{apkSizeLabel ? ` (${apkSizeLabel})` : ''}</span>
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  // OPTIONAL FLOATING UPDATE CARD OR COMPLETED CONFIRMATION
  // Ana sayfadaki kartlarla aynı dil: yuvarlak köşe, yüzey rengi, sade yazı. Sürüm satırı tek
  // satırlık açıklamaya indi; birincil düğme uygulamanın vurgu rengini kullanır.
  const muted = isLight ? 'text-slate-600' : 'text-slate-300';
  const subtle = isLight ? 'text-slate-500' : 'text-slate-400';
  const versionLine = isCompleted
    ? `Uygulaman ${update.localVersion} sürümüne güncellendi.`
    : [
        update.localVersion ? `Şu an ${update.localVersion}` : '',
        primarySizeLabel,
      ]
        .filter(Boolean)
        .join(' · ');
  const notes = isCompleted ? '' : update.releaseNotes || update.releaseTitle;
  const secondaryBtn = `h-11 px-4 rounded-2xl border text-[13px] font-bold inline-flex items-center justify-center gap-1.5 transition cursor-pointer shrink-0 disabled:opacity-60 border-[var(--border)] ${
    isLight ? 'bg-white hover:bg-slate-50 text-slate-700' : 'bg-[var(--surface)] hover:bg-slate-800 text-slate-200'
  }`;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-24 sm:bottom-5 left-1/2 -translate-x-1/2 z-[85] w-[calc(100%-1.5rem)] max-w-sm animate-fade-in"
    >
      <div
        className={`rounded-3xl border p-4 space-y-3 overflow-hidden backdrop-blur-md [background-image:var(--summary-bg,linear-gradient(to_right,var(--surface),var(--surface-2)))] shadow-[0_18px_40px_-12px_rgba(0,0,0,0.55)] ${
          isError ? 'border-rose-500/50' : 'border-[var(--summary-border,var(--border))]'
        } ${isLight ? 'text-slate-900' : 'text-white'}`}
      >
        <div className="flex items-start gap-3">
          <div
            className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${
              isCompleted
                ? 'bg-emerald-500/15 text-emerald-500'
                : isError
                ? 'bg-rose-500/15 text-rose-500'
                : 'bg-[var(--accent-soft)] text-[var(--accent)]'
            }`}
          >
            {isCompleted ? (
              <CheckCircle2 className="w-5 h-5" />
            ) : isBusy ? (
              <Loader2 className="w-5 h-5 animate-spin" />
            ) : update.hasOtaPackage || update.hasApkPackage ? (
              <Download className="w-5 h-5" />
            ) : (
              <RefreshCw className="w-5 h-5" />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 min-w-0 flex-wrap">
              <span className="font-display font-extrabold text-[16px] leading-tight tracking-[-0.01em]">
                {phaseLabel}
              </span>
              {!isCompleted && update.latestVersion && (
                <span className="px-2 py-0.5 rounded-full text-[11px] font-bold tabular-nums bg-[var(--accent-soft)] text-[var(--accent)]">
                  {update.latestVersion}
                </span>
              )}
            </div>
            {versionLine && (
              <div className={`mt-0.5 text-[12px] font-semibold tabular-nums ${subtle}`}>{versionLine}</div>
            )}
          </div>
          {!isDownloading && !isVerifying && !isInstalling && (
            <button
              type="button"
              onClick={update.dismissBanner}
              className={`-mr-1 -mt-1 p-2 rounded-xl transition cursor-pointer shrink-0 ${
                isLight ? 'hover:bg-slate-100 text-slate-500' : 'hover:bg-white/5 text-slate-400'
              }`}
              aria-label="Güncelleme bildirimini kapat"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {notes && <p className={`text-[13px] leading-snug line-clamp-2 ${muted}`}>{notes}</p>}

        {progressBarBlock}
        {errorOrPermissionBlock}

        {isReady && !update.permissionRequired && !isCompleted && (
          <div className={`flex items-center gap-2 text-[12px] font-semibold ${muted}`}>
            <ShieldCheck className="w-4 h-4 shrink-0 text-emerald-500" />
            <span>APK dosyası doğrulandı ve cihazına indirildi.</span>
          </div>
        )}

        {!isCompleted && (
          <div className="flex items-center gap-2">
            {isDownloading ? (
              <button
                type="button"
                onClick={() => void update.cancelDownload()}
                className="flex-1 min-w-0 h-11 px-4 rounded-2xl bg-rose-600 hover:bg-rose-500 text-white text-[13px] font-extrabold inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
              >
                <X className="w-4 h-4 shrink-0" />
                <span>İptal et</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={isBusy}
                onClick={() => void (isError ? update.retryUpdate() : update.applyUpdate())}
                className={`flex-1 min-w-0 h-11 px-4 rounded-2xl text-[13px] font-extrabold inline-flex items-center justify-center gap-1.5 transition cursor-pointer disabled:opacity-60 truncate ${
                  isLight ? 'bg-slate-900 hover:bg-slate-800 text-white' : 'bg-white hover:bg-slate-100 text-slate-900'
                }`}
              >
                {renderPrimaryActionContent(true)}
              </button>
            )}

            {!isDownloading && !isVerifying && !isInstalling && update.hasOtaPackage && update.hasApkPackage && update.isNativeAndroid && (
              <button
                type="button"
                disabled={isBusy}
                onClick={() => void update.downloadApkFile()}
                className={secondaryBtn}
                title="İmzalı APK dosyasını indir"
              >
                <Download className="w-4 h-4" />
                <span>APK</span>
              </button>
            )}

            {!isDownloading && !isVerifying && !isInstalling && (
              <button type="button" onClick={update.dismissBanner} className={secondaryBtn}>
                Sonra
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
