import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  HardDriveDownload,
  Laptop,
  Loader2,
  Monitor,
  Package,
  RefreshCw,
  Send,
  Terminal,
  X,
  Zap,
} from 'lucide-react';
import { getAuthHeaders } from '../firebase';
import { API_ENDPOINTS, DEFAULT_CLOUD_API_BASE, isStaticWebHost } from '../config/appConfig';
import { WEB_ORIGIN } from '../config/deployment';
import { triggerBrowserFileDownload } from '../services/releasePackageStore';
import { buildLiteDesktopZip, isWebAppPublished, type LiteDesktopTarget } from '../utils/liteDesktopPackage';
import { toAbsoluteApiUrl } from '../services/api/apiClient';
import {
  LOCAL_APP_VERSION,
  LOCAL_APP_VERSION_CODE,
  buildAndPublishLiveOtaUpdate,
  formatApkSizeMB,
  subscribeToCloudAppRelease,
  type CloudAppReleaseDoc,
} from '../services/appUpdateService';
import {
  pushUpdateToRegisteredDevices,
  subscribeAllRegisteredDevicesForSuperAdmin,
} from '../services/deviceRegistryService';
import {
  normalizeVersionName,
  parseVersionCodeFromVersion,
  suggestNextApkVersion,
} from '../utils/appUpdateManifest';
import { isElectronDesktop } from '../services/platform/platformService';
import type { RegisteredDeviceDoc } from '../types';
import { Btn, Card, IconBtn, LinkBtn, Note, Notice, Row } from './admin/ui';

export type DesktopBuildTarget =
  | LiteDesktopTarget
  | 'win'
  | 'linux-appimage'
  | 'linux-deb'
  | 'linux';

export interface DesktopReleaseArtifact {
  filename: string;
  platform: 'windows' | 'linux';
  format: 'zip' | 'exe' | 'AppImage' | 'deb';
  label: string;
  sizeBytes: number;
  updatedAt: string;
}

interface DesktopBuildStatusResponse {
  canBuild: boolean;
  hostPlatform: string;
  windowsFormat: 'zip' | 'exe';
  inFlight: boolean;
  activeTarget: DesktopBuildTarget | null;
  stage: string;
  progressPercent: number;
  startedAt: string | null;
  finishedAt: string | null;
  lastError: string | null;
  lastBuiltFiles: string[];
  artifacts: DesktopReleaseArtifact[];
}

interface ChunkDownloadProgress {
  filename: string;
  receivedBytes: number;
  totalBytes: number;
  percent: number;
}

interface DesktopBuildPanelProps {
  /** list: yönetim sayfasındaki sade indirme listesi */
  mode: 'modal' | 'card' | 'list';
  isLight: boolean;
  /** list görünümünde bilgisayar satırlarından önce gelen satırlar */
  children?: React.ReactNode;
  onClose?: () => void;
  onTriggerToast?: (title: string, message: string) => void;
  onLiveUpdatePublished?: () => void;
}

const DEFAULT_CHUNK_BYTES = 8 * 1024 * 1024; // 8 MiB per request (well under Cloud Run 32 MiB limit)
const MAX_CHUNK_RETRIES = 3;

function formatFileSizeMb(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  const mb = bytes / (1024 * 1024);
  return `${mb.toFixed(mb >= 100 ? 0 : 1)} MB`;
}

function formatTimestampTr(iso: string): string {
  try {
    const dt = new Date(iso);
    if (Number.isNaN(dt.getTime())) return '';
    return dt.toLocaleString('tr-TR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

function getMimeTypeForFilename(filename: string): string {
  const lower = filename.toLowerCase();
  if (lower.endsWith('.zip')) return 'application/zip';
  if (lower.endsWith('.deb')) return 'application/vnd.debian.binary-package';
  return 'application/octet-stream';
}

export const DesktopBuildPanel: React.FC<DesktopBuildPanelProps> = ({
  mode,
  isLight,
  onClose,
  onTriggerToast,
  onLiveUpdatePublished,
  children,
}) => {
  const [status, setStatus] = useState<DesktopBuildStatusResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [startingTarget, setStartingTarget] = useState<DesktopBuildTarget | null>(null);
  const [downloadProgress, setDownloadProgress] = useState<ChunkDownloadProgress | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);

  // Live In-App OTA Update state (updates Windows/Linux Desktop + Mobile + Web without reinstall)
  const [cloudRelease, setCloudRelease] = useState<CloudAppReleaseDoc | null>(null);
  const [registeredDevices, setRegisteredDevices] = useState<RegisteredDeviceDoc[]>([]);
  const [otaVersion, setOtaVersion] = useState<string>(
    () => suggestNextApkVersion(LOCAL_APP_VERSION, LOCAL_APP_VERSION_CODE).version
  );
  const [otaVersionTouched, setOtaVersionTouched] = useState<boolean>(false);
  const [otaNotes, setOtaNotes] = useState<string>('');
  const [otaForceUpdate, setOtaForceUpdate] = useState<boolean>(false);
  const [otaPublishing, setOtaPublishing] = useState<boolean>(false);
  const [otaStepLabel, setOtaStepLabel] = useState<string>('');
  const [otaStepPercent, setOtaStepPercent] = useState<number>(0);

  const wasInFlightRef = useRef<boolean>(false);
  const mountedRef = useRef<boolean>(true);
  const downloadAbortRef = useRef<AbortController | null>(null);
  const runningInsideDesktopApp = isElectronDesktop();
  // Sabit adres yalnız dosya sunar; büyük kurulum dosyaları AI Studio'da hazırlanır.
  const hasBuildServer = !isStaticWebHost();

  const fetchStatus = useCallback(
    async (silent = false) => {
      if (!hasBuildServer) {
        setLoading(false);
        return;
      }
      if (!silent) setLoading(true);
      try {
        const headers = await getAuthHeaders();
        const res = await fetch(toAbsoluteApiUrl(API_ENDPOINTS.DESKTOP_RELEASE_STATUS), {
          method: 'GET',
          headers,
        });
        const data = (await res.json().catch(() => ({}))) as Partial<DesktopBuildStatusResponse> & {
          error?: string;
        };
        if (!mountedRef.current) return;

        if (!res.ok) {
          setErrorMsg(data.error || 'Masaüstü çıktı durumu alınamadı.');
          return;
        }

        const nextStatus = data as DesktopBuildStatusResponse;
        setStatus(nextStatus);
        setErrorMsg(nextStatus.lastError || null);

        if (wasInFlightRef.current && !nextStatus.inFlight) {
          if (nextStatus.lastError) {
            setErrorMsg(nextStatus.lastError);
            onTriggerToast?.('Bilgisayar uygulaması hazırlanamadı', nextStatus.lastError);
          } else {
            const count = nextStatus.lastBuiltFiles?.length || 0;
            const msg =
              count > 0
                ? `${nextStatus.lastBuiltFiles.join(', ')} oluşturuldu ve indirmeye hazır.`
                : 'Masaüstü uygulaması başarıyla oluşturuldu.';
            setNoticeMsg(msg);
            onTriggerToast?.('Bilgisayar uygulaması hazır', msg);
          }
        }
        wasInFlightRef.current = Boolean(nextStatus.inFlight);
      } catch {
        if (mountedRef.current) {
          setErrorMsg('Sunucuya bağlanılamadı. Lütfen bağlantınızı kontrol edin.');
        }
      } finally {
        if (mountedRef.current && !silent) {
          setLoading(false);
        }
      }
    },
    [hasBuildServer, onTriggerToast]
  );

  useEffect(() => {
    mountedRef.current = true;
    void fetchStatus(false);
    return () => {
      mountedRef.current = false;
      downloadAbortRef.current?.abort();
    };
  }, [fetchStatus]);

  useEffect(() => {
    if (!status?.inFlight) return;
    const timer = window.setInterval(() => {
      void fetchStatus(true);
    }, 2500);
    return () => window.clearInterval(timer);
  }, [status?.inFlight, fetchStatus]);

  useEffect(() => {
    const unsubRelease = subscribeToCloudAppRelease((rel) => {
      if (mountedRef.current) setCloudRelease(rel);
    });
    const unsubDevices = subscribeAllRegisteredDevicesForSuperAdmin((devs) => {
      if (mountedRef.current) setRegisteredDevices(devs);
    });
    return () => {
      unsubRelease();
      unsubDevices();
    };
  }, []);

  useEffect(() => {
    if (otaVersionTouched) return;
    const cloudCode = Number(cloudRelease?.versionCode || 0);
    const highestCode = Math.max(cloudCode, LOCAL_APP_VERSION_CODE);
    const baseVer =
      cloudCode >= LOCAL_APP_VERSION_CODE && cloudRelease?.version
        ? cloudRelease.version
        : LOCAL_APP_VERSION;
    setOtaVersion(suggestNextApkVersion(baseVer, highestCode).version);
  }, [cloudRelease?.version, cloudRelease?.versionCode, otaVersionTouched]);

  useEffect(() => {
    if (mode !== 'modal' || !onClose) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !downloadProgress && !otaPublishing) onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [mode, onClose, downloadProgress, otaPublishing]);

  const handlePublishLiveOta = async () => {
    if (otaPublishing || isBusy) return;
    setErrorMsg(null);
    setNoticeMsg(null);

    const cleanVer = otaVersion.trim();
    const normalizedVer = normalizeVersionName(cleanVer);
    if (!/^[1-9]\d?\.\d{1,2}\.\d{1,2}$/.test(normalizedVer)) {
      setErrorMsg('Geçersiz sürüm numarası. Örnek biçim: v3.9.8 veya v4.0.0.');
      return;
    }

    const targetCode = parseVersionCodeFromVersion(normalizedVer);
    const activeCloudCode = Number(cloudRelease?.versionCode || 0);
    if (activeCloudCode > 0 && targetCode < activeCloudCode) {
      setErrorMsg(
        `Sürüm numarası yayındaki sürümden (${cloudRelease?.version || activeCloudCode}) küçük olamaz.`
      );
      return;
    }

    setOtaPublishing(true);
    setOtaStepPercent(12);
    setOtaStepLabel('1/3 Canlı güncelleme paketi derleniyor...');

    try {
      const built = await buildAndPublishLiveOtaUpdate({
        version: `v${normalizedVer}`,
        versionCode: targetCode,
        releaseTitle: `v${normalizedVer} Canlı Güncellemesi`,
        releaseNotes: otaNotes.trim(),
        forceUpdate: otaForceUpdate,
        onStep: (step, pct) => {
          if (!mountedRef.current) return;
          if (step === 'building') {
            setOtaStepPercent(pct ?? 20);
            setOtaStepLabel('1/3 Canlı güncelleme paketi derleniyor (~15 sn)...');
          } else if (step === 'uploading_ota') {
            setOtaStepPercent(Math.min(92, 30 + Math.round(((pct ?? 0) / 100) * 60)));
            setOtaStepLabel(
              `2/3 Güncelleme paketi buluta yükleniyor${typeof pct === 'number' ? ` (%${pct})` : ''}...`
            );
          } else {
            setOtaStepPercent(96);
            setOtaStepLabel('3/3 Masaüstü ve mobil cihazlara yayınlanıyor...');
          }
        },
      });

      const pushRes = await pushUpdateToRegisteredDevices({
        releaseId: built.releaseId,
        version: built.version,
        versionCode: built.versionCode,
        firestoreDevices: registeredDevices,
      }).catch(() => ({ serverNotified: 0, firestoreUpdated: 0 }));

      if (mountedRef.current) {
        const notifiedCount = Math.max(pushRes.firestoreUpdated, pushRes.serverNotified);
        const sizeLabel = formatApkSizeMB(built.otaSizeBytes);
        const doneMsg =
          notifiedCount > 0
            ? `${built.version} (${sizeLabel}) yayınlandı ve ${notifiedCount} kayıtlı cihaza uygulama içi güncelleme iletildi.`
            : `${built.version} (${sizeLabel}) bulutta yayınlandı. Masaüstü ve mobil uygulamalar açıldığında otomatik güncellenecek.`;
        setNoticeMsg(doneMsg);
        setOtaNotes('');
        setOtaVersionTouched(false);
        setOtaVersion(suggestNextApkVersion(built.version, built.versionCode).version);
        onTriggerToast?.('Güncelleme yayınlandı', doneMsg);
        onLiveUpdatePublished?.();
      }
    } catch (err: unknown) {
      const msg =
        err instanceof Error && err.message
          ? err.message
          : 'Canlı güncelleme gönderilirken bir hata oluştu.';
      if (mountedRef.current) {
        setErrorMsg(msg);
        onTriggerToast?.('Güncelleme yayınlanamadı', msg);
      }
    } finally {
      if (mountedRef.current) {
        setOtaPublishing(false);
        setOtaStepLabel('');
        setOtaStepPercent(0);
      }
    }
  };

  /** Küçük dosya tarayıcıda hazırlanır. Sabit adres yayındaysa onu, değilse bu sayfanın adresini açar. */
  const downloadLitePackage = async (target: LiteDesktopTarget) => {
    try {
      const published = isStaticWebHost() || (await isWebAppPublished());
      const here = window.location.protocol === 'https:' ? window.location.origin : DEFAULT_CLOUD_API_BASE;
      const origin = published ? WEB_ORIGIN : here;
      const icon = await fetch(target === 'win-lite' ? '/favicon.ico' : '/pwa-512x512.png')
        .then(async (res) => (res.ok ? new Uint8Array(await res.arrayBuffer()) : null))
        .catch(() => null);
      const { fileName, bytes } = buildLiteDesktopZip(target, origin, icon);
      triggerBrowserFileDownload(bytes, fileName, 'application/zip');
      const message = published
        ? `${fileName} indi. İçindeki BENI_OKU dosyası kurulumu anlatır.`
        : `${fileName} indi. Uygulama henüz sabit adresinde olmadığı için AI Studio adresini açar.`;
      setNoticeMsg(message);
      onTriggerToast?.('İndirildi', message);
    } catch {
      const message = 'Dosya hazırlanamadı. Sayfayı yenileyip yeniden dene.';
      setErrorMsg(message);
      onTriggerToast?.('İndirilemedi', message);
    }
  };

  const handleStartBuild = async (target: DesktopBuildTarget) => {
    setErrorMsg(null);
    setNoticeMsg(null);
    setStartingTarget(target);
    if (target === 'win-lite' || target === 'linux-lite') {
      await downloadLitePackage(target);
      if (mountedRef.current) setStartingTarget(null);
      return;
    }
    try {
      const headers = { ...(await getAuthHeaders()), 'Content-Type': 'application/json' };
      const res = await fetch(toAbsoluteApiUrl(API_ENDPOINTS.DESKTOP_RELEASE_BUILD), {
        method: 'POST',
        headers,
        body: JSON.stringify({ target }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string; stage?: string };
      if (!res.ok) {
        setErrorMsg(data.error || 'Masaüstü çıktısı başlatılamadı.');
        onTriggerToast?.('Bilgisayar uygulaması hazırlanamadı', data.error || 'Yeniden dene.');
        return;
      }
      wasInFlightRef.current = true;
      setNoticeMsg('Masaüstü uygulaması derleniyor. Bu işlem ortalama 1–2 dakika sürer...');
      await fetchStatus(true);
    } catch {
      setErrorMsg('Derleme isteği gönderilirken bağlantı hatası oluştu.');
    } finally {
      if (mountedRef.current) {
        setStartingTarget(null);
      }
    }
  };

  // Listede "İndir" tek adımdır: dosya hazır olunca kendiliğinden iner
  const downloadWhenReadyRef = useRef(false);
  const startAndDownload = (target: DesktopBuildTarget) => {
    downloadWhenReadyRef.current = target !== 'win-lite' && target !== 'linux-lite';
    void handleStartBuild(target);
  };

  const handleCancelDownload = () => {
    downloadAbortRef.current?.abort();
    downloadAbortRef.current = null;
    setDownloadProgress(null);
    setNoticeMsg('İndirme iptal edildi.');
  };

  const handleDownloadArtifact = async (artifact: DesktopReleaseArtifact) => {
    if (downloadProgress) return;
    setErrorMsg(null);
    setNoticeMsg(null);

    const controller = new AbortController();
    downloadAbortRef.current = controller;

    setDownloadProgress({
      filename: artifact.filename,
      receivedBytes: 0,
      totalBytes: artifact.sizeBytes,
      percent: 0,
    });

    const chunks: Uint8Array[] = [];

    try {
      const headers = { ...(await getAuthHeaders()), 'Content-Type': 'application/json' };
      const tokenRes = await fetch(toAbsoluteApiUrl(API_ENDPOINTS.DESKTOP_RELEASE_DOWNLOAD_TOKEN), {
        method: 'POST',
        headers,
        body: JSON.stringify({ filename: artifact.filename }),
        signal: controller.signal,
      });
      const tokenData = (await tokenRes.json().catch(() => ({}))) as {
        downloadUrl?: string;
        sizeBytes?: number;
        chunkSizeBytes?: number;
        error?: string;
      };
      if (!tokenRes.ok || !tokenData.downloadUrl) {
        throw new Error(tokenData.error || 'İndirme bağlantısı oluşturulamadı.');
      }

      const totalBytes = Number(tokenData.sizeBytes || artifact.sizeBytes);
      if (!Number.isFinite(totalBytes) || totalBytes <= 0) {
        throw new Error('Dosya boyutu doğrulanamadı.');
      }

      const chunkSize = Math.min(
        DEFAULT_CHUNK_BYTES,
        Math.max(1024 * 1024, Number(tokenData.chunkSizeBytes || DEFAULT_CHUNK_BYTES))
      );
      const baseDownloadUrl = toAbsoluteApiUrl(tokenData.downloadUrl);
      const joiner = baseDownloadUrl.includes('?') ? '&' : '?';

      let receivedBytes = 0;

      for (let start = 0; start < totalBytes; start += chunkSize) {
        const end = Math.min(totalBytes - 1, start + chunkSize - 1);
        const expectedLen = end - start + 1;
        const chunkUrl = `${baseDownloadUrl}${joiner}start=${start}&end=${end}`;

        let chunkData: Uint8Array | null = null;
        let lastErr: Error | null = null;

        for (let attempt = 1; attempt <= MAX_CHUNK_RETRIES; attempt++) {
          try {
            const chunkRes = await fetch(chunkUrl, {
              method: 'GET',
              cache: 'no-store',
              signal: controller.signal,
            });
            if (!chunkRes.ok) {
              throw new Error(`Parça indirme hatası (HTTP ${chunkRes.status})`);
            }
            if (chunkRes.headers.get('x-desktop-chunk') !== '1') {
              throw new Error('Sunucudan geçersiz dosya parçası alındı.');
            }
            const buf = await chunkRes.arrayBuffer();
            if (buf.byteLength !== expectedLen) {
              throw new Error(
                `Eksik veri parçası (${buf.byteLength} / ${expectedLen} bayt).`
              );
            }
            chunkData = new Uint8Array(buf);
            break;
          } catch (err: unknown) {
            if (controller.signal.aborted) {
              throw err;
            }
            lastErr = err instanceof Error ? err : new Error('Bağlantı kesildi.');
            if (attempt < MAX_CHUNK_RETRIES) {
              await new Promise((r) => window.setTimeout(r, 700 * attempt));
            }
          }
        }

        if (!chunkData) {
          throw lastErr || new Error('Dosya parçası indirilemedi.');
        }

        chunks.push(chunkData);
        receivedBytes += chunkData.byteLength;

        if (mountedRef.current) {
          setDownloadProgress({
            filename: artifact.filename,
            receivedBytes,
            totalBytes,
            percent: Math.min(100, Math.round((receivedBytes / totalBytes) * 100)),
          });
        }
      }

      if (receivedBytes !== totalBytes) {
        throw new Error('İndirilen dosya boyutu doğrulanamadı. Lütfen tekrar deneyin.');
      }

      const blob = new Blob(chunks as BlobPart[], {
        type: getMimeTypeForFilename(artifact.filename),
      });
      chunks.length = 0;

      const blobUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = blobUrl;
      link.download = artifact.filename;
      link.rel = 'noopener noreferrer';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      window.setTimeout(() => {
        URL.revokeObjectURL(blobUrl);
      }, 60_000);

      if (mountedRef.current) {
        const doneMsg = `${artifact.filename} (${formatFileSizeMb(totalBytes)}) eksiksiz olarak indirildi.`;
        setNoticeMsg(doneMsg);
        onTriggerToast?.('İndirildi', doneMsg);
      }
    } catch (err: unknown) {
      chunks.length = 0;
      if (controller.signal.aborted) return;
      const msg =
        err instanceof Error && err.message
          ? err.message
          : 'İndirme sırasında bağlantı hatası oluştu. Lütfen tekrar deneyin.';
      if (mountedRef.current) {
        setErrorMsg(msg);
        onTriggerToast?.('İndirilemedi', msg);
      }
    } finally {
      if (downloadAbortRef.current === controller) {
        downloadAbortRef.current = null;
      }
      if (mountedRef.current) {
        setDownloadProgress(null);
      }
    }
  };

  const isBusy = Boolean(status?.inFlight || startingTarget || downloadProgress || otaPublishing);
  const canBuild = hasBuildServer && (status?.canBuild ?? true);
  const artifacts = status?.artifacts || [];

  useEffect(() => {
    if (!downloadWhenReadyRef.current || !status || status.inFlight || startingTarget) return;
    downloadWhenReadyRef.current = false;
    const ready = status.artifacts?.find((a) => status.lastBuiltFiles?.includes(a.filename));
    if (ready && !status.lastError) void handleDownloadArtifact(ready);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, startingTarget]);

  if (mode === 'list') {
    const building = startingTarget || (status?.inFlight ? status.activeTarget : null);
    const getBtn = (target: DesktopBuildTarget, name: string, needsTools = false) => (
      <Btn
        aria-label={`${name} indir`}
        icon={<Download className="w-[18px] h-[18px]" aria-hidden="true" />}
        busy={building === target}
        disabled={isBusy || (needsTools && !canBuild)}
        onClick={() => startAndDownload(target)}
      >
        {building === target ? 'Hazırlanıyor' : 'İndir'}
      </Btn>
    );
    return (
      <div className="flex flex-col gap-4">
        <Card>
          {children}
          <Row title="Windows bilgisayar" note="Küçük dosya, Edge ya da Chrome ile açılır" right={getBtn('win-lite', 'Windows uygulamasını')} />
          <Row title="Linux ya da Pardus bilgisayar" note="Küçük dosya, Chrome ya da Edge ile açılır" right={getBtn('linux-lite', 'Linux uygulamasını')} />
        </Card>

        {downloadProgress && (
          <Notice>
            <span className="flex items-center justify-between gap-3">
              <span className="min-w-0 break-words">
                {downloadProgress.filename} iniyor, %{downloadProgress.percent}
              </span>
              <LinkBtn onClick={handleCancelDownload}>İptal et</LinkBtn>
            </span>
          </Notice>
        )}
        {status?.inFlight && !downloadProgress && <Notice>Dosya hazırlanıyor. Bir iki dakika sürebilir, hazır olunca kendiliğinden iner.</Notice>}
        {errorMsg && (
          <Notice tone="error" onClose={() => setErrorMsg(null)}>
            {errorMsg}
          </Notice>
        )}
        {noticeMsg && !status?.inFlight && !downloadProgress && !errorMsg && (
          <Notice tone="ok" onClose={() => setNoticeMsg(null)}>
            {noticeMsg}
          </Notice>
        )}

        <Note>
          Windows uyarı verirse inen dosyaya sağ tıkla, Özellikler’i aç ve Engellemeyi Kaldır’ı işaretle.
        </Note>

        <details className="group">
          <summary className="min-h-11 inline-flex items-center text-sm font-semibold underline underline-offset-4 cursor-pointer list-none [&::-webkit-details-marker]:hidden">
            Diğer kurulum dosyaları
          </summary>
          <div className="mt-2 flex flex-col gap-4">
            <Card>
              <Row title="Windows, tarayıcı gerekmez" note={`Büyük dosya (${status?.windowsFormat === 'exe' ? '.exe' : '.zip'})`} right={getBtn('win', 'Windows büyük dosyasını', true)} />
              <Row title="Linux, tarayıcı gerekmez" note="Kurulumsuz büyük dosya (.AppImage)" right={getBtn('linux-appimage', 'Linux AppImage dosyasını', true)} />
              <Row title="Pardus, Debian ve Ubuntu" note="Kurulum dosyası (.deb)" right={getBtn('linux-deb', 'Linux deb dosyasını', true)} />
            </Card>
            {!loading && !canBuild && (
              <Note>
                {hasBuildServer
                  ? 'Bu üç dosya bu sunucuda hazırlanamıyor.'
                  : 'Bu üç dosya burada hazırlanamıyor. Bu sayfayı AI Studio’daki önizlemeden aç.'}
              </Note>
            )}
            {artifacts.length > 0 && (
              <Card>
                {artifacts.map((item) => (
                  <Row
                    key={item.filename}
                    title={item.filename}
                    note={[formatFileSizeMb(item.sizeBytes), item.updatedAt ? formatTimestampTr(item.updatedAt) : ''].filter(Boolean).join(', ')}
                    right={
                      <IconBtn label={`${item.filename} dosyasını indir`} disabled={isBusy} onClick={() => void handleDownloadArtifact(item)}>
                        <Download className="w-[18px] h-[18px]" aria-hidden="true" />
                      </IconBtn>
                    }
                  />
                ))}
              </Card>
            )}
          </div>
        </details>
      </div>
    );
  }

  const cardSurface = isLight
    ? 'bg-slate-50/90 border-slate-200 text-slate-900'
    : 'bg-[#090D16]/80 border-slate-800 text-slate-100';
  const mutedText = isLight ? 'text-slate-600' : 'text-slate-400';
  const subtleItem = isLight
    ? 'bg-white border-slate-200'
    : 'bg-[#101726] border-slate-800';

  const bodyContent = (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-2.5 min-w-0">
          <div
            className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 ${
              isLight
                ? 'bg-indigo-50 border-indigo-200 text-indigo-700'
                : 'bg-indigo-500/15 border-indigo-500/35 text-indigo-300'
            }`}
          >
            <Monitor className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-bold leading-snug">
              Masaüstü Uygulama Çıktısı (Windows & Linux)
            </h3>
            <p className={`text-xs mt-0.5 ${mutedText}`}>
              Windows (64-bit) ve Linux/Pardus için kurulum veya taşınabilir masaüstü paketleri oluşturup parçalı doğrulamalı indirme ile eksiksiz kaydedin.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            disabled={loading || Boolean(downloadProgress)}
            onClick={() => void fetchStatus(false)}
            title="Durumu Yenile"
            className={`w-8 h-8 rounded-lg border flex items-center justify-center transition-colors cursor-pointer disabled:opacity-50 ${
              isLight
                ? 'bg-white hover:bg-slate-100 border-slate-200 text-slate-600'
                : 'bg-slate-900 hover:bg-slate-800 border-slate-700 text-slate-300'
            }`}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
          {mode === 'modal' && onClose && (
            <button
              type="button"
              disabled={Boolean(downloadProgress || otaPublishing)}
              onClick={onClose}
              aria-label="Kapat"
              className={`w-8 h-8 rounded-lg border flex items-center justify-center transition-colors cursor-pointer disabled:opacity-50 ${
                isLight
                  ? 'bg-white hover:bg-rose-50 border-slate-200 text-slate-600 hover:text-rose-600'
                  : 'bg-slate-900 hover:bg-rose-950/50 border-slate-700 text-slate-300 hover:text-rose-400'
              }`}
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Canlı güncelleme formu. Güncelleme Merkezi'nde (card) yok: orada yayın tek yerden yapılır. */}
      {mode === 'modal' && (
      <div
        className={`p-3.5 rounded-xl border space-y-3 ${
          isLight
            ? 'bg-emerald-50/75 border-emerald-200 text-slate-900'
            : 'bg-emerald-950/20 border-emerald-500/30 text-slate-100'
        }`}
      >
        <div className="flex items-start justify-between gap-2.5">
          <div className="flex items-start gap-2 min-w-0">
            <div
              className={`w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 ${
                isLight
                  ? 'bg-emerald-100 border-emerald-300 text-emerald-700'
                  : 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300'
              }`}
            >
              <Zap className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-bold leading-snug">
                Uygulama İçi Canlı Güncelleme Gönder (Masaüstü + Mobil)
              </div>
              <p className={`text-[11px] mt-0.5 leading-relaxed ${mutedText}`}>
                Kurulu Windows, Linux ve Mobil uygulamalara tekrar indirip kurmadan ~1–2 MB canlı güncelleme gönderin.
                {cloudRelease?.version && (
                  <span className="font-mono font-semibold ml-1">
                    (Yayında: {cloudRelease.version})
                  </span>
                )}
              </p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
          <div className="sm:col-span-3">
            <label className={`block text-[10.5px] font-semibold mb-1 ${mutedText}`}>
              Yeni Sürüm
            </label>
            <input
              type="text"
              value={otaVersion}
              onChange={(e) => {
                setOtaVersionTouched(true);
                setOtaVersion(e.target.value);
              }}
              disabled={isBusy || runningInsideDesktopApp}
              maxLength={14}
              placeholder="v3.9.8"
              className={`w-full min-h-[36px] px-2.5 rounded-lg border text-xs font-mono font-bold outline-none ${
                isLight
                  ? 'bg-white border-emerald-300 text-slate-900'
                  : 'bg-[#090D16] border-emerald-500/35 text-white'
              }`}
            />
          </div>
          <div className="sm:col-span-9">
            <label className={`block text-[10.5px] font-semibold mb-1 ${mutedText}`}>
              Güncelleme Notu (isteğe bağlı)
            </label>
            <input
              type="text"
              value={otaNotes}
              onChange={(e) => setOtaNotes(e.target.value)}
              disabled={isBusy || runningInsideDesktopApp}
              maxLength={400}
              placeholder="Masaüstü ve mobil kullanıcılara görünecek kısa not..."
              className={`w-full min-h-[36px] px-2.5 rounded-lg border text-xs outline-none ${
                isLight
                  ? 'bg-white border-emerald-300 text-slate-900'
                  : 'bg-[#090D16] border-emerald-500/35 text-white'
              }`}
            />
          </div>
        </div>

        <div className="flex items-center justify-between gap-2.5 flex-wrap">
          <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer select-none">
            <input
              type="checkbox"
              checked={otaForceUpdate}
              onChange={(e) => setOtaForceUpdate(e.target.checked)}
              disabled={isBusy || runningInsideDesktopApp}
              className="w-4 h-4 rounded accent-emerald-600"
            />
            <span>Zorunlu güncelleme</span>
          </label>

          <button
            type="button"
            disabled={isBusy || runningInsideDesktopApp}
            onClick={() => void handlePublishLiveOta()}
            className="min-h-[38px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-55 text-white text-xs font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            {otaPublishing ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
            ) : (
              <Send className="w-3.5 h-3.5 shrink-0" />
            )}
            <span>
              {otaPublishing
                ? 'Gönderiliyor...'
                : 'Canlı Güncelleme Gönder'}
            </span>
          </button>
        </div>

        {runningInsideDesktopApp && (
          <p className={`text-[11px] ${mutedText}`}>
            Yeni canlı güncelleme derlemek için yönetici panelini web tarayıcısından açın; kurulu masaüstü uygulamaları gönderdiğiniz güncellemeyi otomatik olarak uygulama içinden alır.
          </p>
        )}

        {otaPublishing && (
          <div role="status" aria-live="polite" className="space-y-1.5 pt-1">
            <div className="flex items-center justify-between text-[11px] font-semibold">
              <span className="truncate">{otaStepLabel}</span>
              <span className="font-mono tabular-nums shrink-0">%{otaStepPercent}</span>
            </div>
            <div
              className={`h-1.5 w-full rounded-full overflow-hidden ${
                isLight ? 'bg-emerald-200' : 'bg-emerald-950'
              }`}
            >
              <div
                className="h-full bg-emerald-500 transition-all duration-300"
                style={{ width: `${Math.max(8, otaStepPercent)}%` }}
              />
            </div>
          </div>
        )}
      </div>
      )}

      {/* Recommended Ultra-Lightweight Desktop App (< 100 KB) */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="text-[11px] font-bold uppercase tracking-wider opacity-75">
            Önerilen · Hafif Yönetici Masaüstü Paketi (~100 KB)
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <button
            type="button"
            disabled={isBusy}
            onClick={() => void handleStartBuild('win-lite')}
            className={`min-h-[56px] px-3.5 py-2.5 rounded-xl border text-left flex items-center gap-2.5 transition-colors cursor-pointer disabled:opacity-55 ${
              isLight
                ? 'bg-emerald-50 hover:bg-emerald-100 border-emerald-300 text-emerald-950'
                : 'bg-emerald-500/15 hover:bg-emerald-500/25 border-emerald-500/40 text-emerald-100'
            }`}
          >
            {startingTarget === 'win-lite' || status?.activeTarget === 'win-lite' ? (
              <Loader2 className="w-4 h-4 animate-spin shrink-0 text-emerald-500" />
            ) : (
              <Zap className="w-4 h-4 shrink-0 text-emerald-500" />
            )}
            <div className="min-w-0">
              <div className="text-xs font-bold truncate">Windows Hafif Masaüstü (.zip)</div>
              <div className={`text-[10px] truncate ${isLight ? 'text-emerald-700' : 'text-emerald-300/85'}`}>
                ~100 KB · Edge/Chrome bağımsız pencere · Sadece Yönetici
              </div>
            </div>
          </button>

          <button
            type="button"
            disabled={isBusy}
            onClick={() => void handleStartBuild('linux-lite')}
            className={`min-h-[56px] px-3.5 py-2.5 rounded-xl border text-left flex items-center gap-2.5 transition-colors cursor-pointer disabled:opacity-55 ${
              isLight
                ? 'bg-teal-50 hover:bg-teal-100 border-teal-300 text-teal-950'
                : 'bg-teal-500/15 hover:bg-teal-500/25 border-teal-500/40 text-teal-100'
            }`}
          >
            {startingTarget === 'linux-lite' || status?.activeTarget === 'linux-lite' ? (
              <Loader2 className="w-4 h-4 animate-spin shrink-0 text-teal-500" />
            ) : (
              <Terminal className="w-4 h-4 shrink-0 text-teal-500" />
            )}
            <div className="min-w-0">
              <div className="text-xs font-bold truncate">Linux / Pardus Hafif Masaüstü (.zip)</div>
              <div className={`text-[10px] truncate ${isLight ? 'text-teal-700' : 'text-teal-300/85'}`}>
                ~100 KB · Chrome/Edge bağımsız pencere · Sadece Yönetici
              </div>
            </div>
          </button>
        </div>
      </div>

      {/* Full Standalone Electron Build Action Buttons */}
      <div className="space-y-2">
        <div className="text-[11px] font-bold uppercase tracking-wider opacity-75">
          Tam Bağımsız Electron Paketi (Dahili Tarayıcı Motoru)
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <button
            type="button"
            disabled={isBusy || !canBuild}
            onClick={() => void handleStartBuild('win')}
            className={`min-h-[54px] px-3 py-2.5 rounded-xl border text-left flex items-center gap-2.5 transition-colors cursor-pointer disabled:opacity-55 ${
              isLight
                ? 'bg-sky-50 hover:bg-sky-100 border-sky-200 text-sky-900'
                : 'bg-sky-500/15 hover:bg-sky-500/25 border-sky-500/35 text-sky-200'
            }`}
          >
            {startingTarget === 'win' || status?.activeTarget === 'win' ? (
              <Loader2 className="w-4 h-4 animate-spin shrink-0 text-sky-500" />
            ) : (
              <Laptop className="w-4 h-4 shrink-0 text-sky-500" />
            )}
            <div className="min-w-0">
              <div className="text-xs font-bold truncate">Windows Tam Paket</div>
              <div className={`text-[10px] truncate ${isLight ? 'text-sky-700' : 'text-sky-300/80'}`}>
                {status?.windowsFormat === 'exe' ? '64-bit Kurulum (.exe)' : 'Bağımsız Electron (.zip)'}
              </div>
            </div>
          </button>

          <button
            type="button"
            disabled={isBusy || !canBuild}
            onClick={() => void handleStartBuild('linux-appimage')}
            className={`min-h-[54px] px-3 py-2.5 rounded-xl border text-left flex items-center gap-2.5 transition-colors cursor-pointer disabled:opacity-55 ${
              isLight
                ? 'bg-indigo-50 hover:bg-indigo-100 border-indigo-200 text-indigo-900'
                : 'bg-indigo-500/15 hover:bg-indigo-500/25 border-indigo-500/35 text-indigo-200'
            }`}
          >
            {startingTarget === 'linux-appimage' || status?.activeTarget === 'linux-appimage' ? (
              <Loader2 className="w-4 h-4 animate-spin shrink-0 text-indigo-500" />
            ) : (
              <Terminal className="w-4 h-4 shrink-0 text-indigo-500" />
            )}
            <div className="min-w-0">
              <div className="text-xs font-bold truncate">Linux AppImage Al</div>
              <div className={`text-[10px] truncate ${isLight ? 'text-indigo-700' : 'text-indigo-300/80'}`}>
                Kurulumsuz (.AppImage)
              </div>
            </div>
          </button>

          <button
            type="button"
            disabled={isBusy || !canBuild}
            onClick={() => void handleStartBuild('linux-deb')}
            className={`min-h-[54px] px-3 py-2.5 rounded-xl border text-left flex items-center gap-2.5 transition-colors cursor-pointer disabled:opacity-55 ${
              isLight
                ? 'bg-violet-50 hover:bg-violet-100 border-violet-200 text-violet-900'
                : 'bg-violet-500/15 hover:bg-violet-500/25 border-violet-500/35 text-violet-200'
            }`}
          >
            {startingTarget === 'linux-deb' || status?.activeTarget === 'linux-deb' ? (
              <Loader2 className="w-4 h-4 animate-spin shrink-0 text-violet-500" />
            ) : (
              <Package className="w-4 h-4 shrink-0 text-violet-500" />
            )}
            <div className="min-w-0">
              <div className="text-xs font-bold truncate">Linux / Pardus (.deb)</div>
              <div className={`text-[10px] truncate ${isLight ? 'text-violet-700' : 'text-violet-300/80'}`}>
                Debian / Ubuntu Paketi
              </div>
            </div>
          </button>
        </div>
      </div>

      {/* Windows SmartScreen Quick Tip */}
      <div
        className={`px-3 py-2 rounded-xl border text-[11px] leading-relaxed ${
          isLight
            ? 'bg-sky-50/70 border-sky-200/80 text-sky-900'
            : 'bg-sky-950/25 border-sky-500/25 text-sky-200/90'
        }`}
      >
        <strong>Windows ipucu:</strong> İndirilen <code className="font-mono">.zip</code> dosyasına sağ tıklayıp{' '}
        <strong>Özellikler → Engellemeyi Kaldır</strong> seçeneğini işaretledikten sonra klasöre çıkarırsanız Windows SmartScreen uyarısı tekrar çıkmaz. Tüm bilgisayarlarda uyarısız kurulum için kurumsal Windows Kod İmzalama Sertifikası (Authenticode) gerekir.
      </div>

      {/* Live Build Progress */}
      {status?.inFlight && (
        <div
          role="status"
          aria-live="polite"
          className={`p-3 rounded-xl border space-y-2 ${
            isLight
              ? 'bg-indigo-50 border-indigo-200 text-indigo-900'
              : 'bg-indigo-950/35 border-indigo-500/35 text-indigo-200'
          }`}
        >
          <div className="flex items-center justify-between gap-2 text-xs font-semibold">
            <span className="inline-flex items-center gap-2 min-w-0">
              <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
              <span className="truncate">{status.stage || 'Masaüstü çıktısı hazırlanıyor...'}</span>
            </span>
            <span className="font-mono tabular-nums shrink-0">
              %{Math.min(100, Math.max(5, status.progressPercent || 15))}
            </span>
          </div>
          <div className={`h-1.5 w-full rounded-full overflow-hidden ${isLight ? 'bg-indigo-200' : 'bg-indigo-950'}`}>
            <div
              className="h-full bg-indigo-500 transition-all duration-500"
              style={{ width: `${Math.min(100, Math.max(8, status.progressPercent || 15))}%` }}
            />
          </div>
        </div>
      )}

      {/* Live Verified Chunk Download Progress */}
      {downloadProgress && (
        <div
          role="status"
          aria-live="polite"
          className={`p-3 rounded-xl border space-y-2 ${
            isLight
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-emerald-950/35 border-emerald-500/35 text-emerald-200'
          }`}
        >
          <div className="flex items-center justify-between gap-2 text-xs font-semibold">
            <span className="inline-flex items-center gap-2 min-w-0">
              <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0 text-emerald-500" />
              <span className="truncate">
                {downloadProgress.filename} indiriliyor ({formatFileSizeMb(downloadProgress.receivedBytes)} /{' '}
                {formatFileSizeMb(downloadProgress.totalBytes)})
              </span>
            </span>
            <div className="flex items-center gap-2 shrink-0">
              <span className="font-mono tabular-nums font-bold">%{downloadProgress.percent}</span>
              <button
                type="button"
                onClick={handleCancelDownload}
                className={`px-2 py-0.5 rounded-md border text-[11px] font-semibold cursor-pointer ${
                  isLight
                    ? 'bg-white border-emerald-300 text-emerald-800 hover:bg-emerald-100'
                    : 'bg-slate-900 border-emerald-500/40 text-emerald-200 hover:bg-slate-800'
                }`}
              >
                İptal
              </button>
            </div>
          </div>
          <div className={`h-1.5 w-full rounded-full overflow-hidden ${isLight ? 'bg-emerald-200' : 'bg-emerald-950'}`}>
            <div
              className="h-full bg-emerald-500 transition-all duration-200"
              style={{ width: `${Math.max(3, downloadProgress.percent)}%` }}
            />
          </div>
        </div>
      )}

      {/* Notice / Error Banners */}
      {noticeMsg && !status?.inFlight && !downloadProgress && (
        <div
          className={`px-3 py-2 rounded-xl border text-xs flex items-center gap-2 ${
            isLight
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-emerald-950/30 border-emerald-500/35 text-emerald-200'
          }`}
        >
          <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-500" />
          <span>{noticeMsg}</span>
        </div>
      )}

      {errorMsg && (
        <div
          className={`px-3 py-2 rounded-xl border text-xs flex items-center gap-2 ${
            isLight
              ? 'bg-rose-50 border-rose-200 text-rose-800'
              : 'bg-rose-950/30 border-rose-500/35 text-rose-200'
          }`}
        >
          <AlertCircle className="w-4 h-4 shrink-0 text-rose-500" />
          <span>{errorMsg}</span>
        </div>
      )}

      {!loading && !canBuild && (
        <div
          className={`px-3 py-2 rounded-xl border text-xs ${
            isLight
              ? 'bg-amber-50 border-amber-200 text-amber-800'
              : 'bg-amber-950/30 border-amber-500/35 text-amber-200'
          }`}
        >
          Bu sunucu ortamında masaüstü paketleme araçları yüklü değil. GitHub Actions veya yerel geliştirme ortamında <code className="font-mono">npm run desktop:build:win</code> / <code className="font-mono">npm run desktop:build:linux</code> komutlarını kullanabilirsiniz.
        </div>
      )}

      {/* Ready Artifacts List */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span className={`text-[11px] font-bold uppercase tracking-wide ${mutedText}`}>
            İndirmeye Hazır Masaüstü Paketleri ({artifacts.length})
          </span>
        </div>

        {loading && artifacts.length === 0 ? (
          <div className={`p-3 rounded-xl border text-xs flex items-center gap-2 ${subtleItem} ${mutedText}`}>
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
            <span>Mevcut masaüstü paketleri kontrol ediliyor...</span>
          </div>
        ) : artifacts.length === 0 ? (
          <div className={`p-3 rounded-xl border text-xs ${subtleItem} ${mutedText}`}>
            Henüz oluşturulmuş bir masaüstü paketi yok. Yukarıdan Windows veya Linux seçeneğine tıklayarak hemen çıktı alabilirsiniz.
          </div>
        ) : (
          <div className="space-y-2">
            {artifacts.map((item) => {
              const isNew = status?.lastBuiltFiles?.includes(item.filename);
              const isThisDownloading = downloadProgress?.filename === item.filename;
              return (
                <div
                  key={item.filename}
                  className={`p-3 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 ${subtleItem} ${
                    isNew
                      ? isLight
                        ? 'ring-1 ring-emerald-400 border-emerald-300'
                        : 'ring-1 ring-emerald-500/60 border-emerald-500/40'
                      : ''
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <HardDriveDownload
                        className={`w-4 h-4 shrink-0 ${
                          item.platform === 'windows' ? 'text-sky-500' : 'text-indigo-500'
                        }`}
                      />
                      <span className="text-xs font-bold truncate">{item.filename}</span>
                      {isNew && (
                        <span
                          className={`text-[10px] font-bold px-1.5 py-0.5 rounded-md ${
                            isLight
                              ? 'bg-emerald-100 text-emerald-700'
                              : 'bg-emerald-500/20 text-emerald-300'
                          }`}
                        >
                          Yeni
                        </span>
                      )}
                    </div>
                    <div className={`text-[11px] mt-0.5 ${mutedText}`}>
                      {item.label} · {formatFileSizeMb(item.sizeBytes)}
                      {item.updatedAt ? ` · ${formatTimestampTr(item.updatedAt)}` : ''}
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={Boolean(downloadProgress || status?.inFlight)}
                    onClick={() => void handleDownloadArtifact(item)}
                    className={`min-h-[38px] px-3.5 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer shrink-0 disabled:opacity-60 ${
                      isLight
                        ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                        : 'bg-emerald-600 hover:bg-emerald-500 text-white'
                    }`}
                  >
                    {isThisDownloading ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Download className="w-3.5 h-3.5" />
                    )}
                    <span>
                      {isThisDownloading
                        ? `%${downloadProgress?.percent ?? 0}`
                        : 'İndir'}
                    </span>
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );

  if (mode === 'card') {
    return <div className={`p-4 rounded-2xl border ${cardSurface}`}>{bodyContent}</div>;
  }

  return (
    <div
      className="fixed inset-0 z-[120] bg-slate-950/65 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget && !downloadProgress && !otaPublishing) onClose?.();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Masaüstü Uygulama Çıktısı"
        className={`w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl border p-5 shadow-2xl ${
          isLight
            ? 'bg-white border-slate-200 text-slate-900'
            : 'bg-[#0D1322] border-slate-800 text-slate-100'
        }`}
      >
        {bodyContent}
      </div>
    </div>
  );
};
