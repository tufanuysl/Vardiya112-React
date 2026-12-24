import React, { useCallback, useEffect, useRef, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import type { RegisteredDeviceDoc } from '../types';
import {
  devicesNeedingApk,
  fetchGithubCandidate,
  publishGithubCandidate,
  type GithubCandidate,
} from '../services/githubOta';
import { suggestNextApkVersion, formatApkSizeMB } from '../utils/appUpdateManifest';
import { UpdateButton, UpdateCheckbox, UpdateSection, fieldClass, mutedClass } from './updates/updateUi';
import { GITHUB_REPO } from '../config/deployment';

export type GithubPackageState = 'checking' | 'ready' | 'published' | 'error';

interface Props {
  isLight: boolean;
  currentCode: number;
  publishedBuild?: string;
  /** Yayında imzalı APK varsa sürümü: yeni paket onun yerini alır. */
  publishedApkVersion?: string;
  devices: readonly RegisteredDeviceDoc[];
  /** Değiştiğinde GitHub yeniden kontrol edilir. */
  refreshKey: number;
  disabled: boolean;
  working: boolean;
  setWorking: (value: boolean) => void;
  onStateChange: (state: GithubPackageState) => void;
}

export function GithubReleasePanel({
  isLight,
  currentCode,
  publishedBuild,
  publishedApkVersion,
  devices,
  refreshKey,
  disabled,
  working,
  setWorking,
  onStateChange,
}: Props) {
  const [candidate, setCandidate] = useState<GithubCandidate | null>(null);
  const [checking, setChecking] = useState(true);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const [doneBuild, setDoneBuild] = useState('');
  const [notes, setNotes] = useState('');
  const [confirm, setConfirm] = useState(false);
  const [wantsMandatory, setWantsMandatory] = useState(false);
  const checkNo = useRef(0);
  const needApk = devicesNeedingApk(devices);
  const mandatory = wantsMandatory && needApk.length === 0;
  const next = suggestNextApkVersion(null, currentCode);
  const busy = working || disabled || checking;
  const isPublished = Boolean(
    candidate && (candidate.buildId === publishedBuild || candidate.buildId === doneBuild),
  );
  const state: GithubPackageState = checking
    ? 'checking'
    : isPublished
    ? 'published'
    : candidate
    ? 'ready'
    : 'error';

  useEffect(() => setConfirm(false), [currentCode, publishedBuild, notes, mandatory]);
  useEffect(() => onStateChange(state), [state, onStateChange]);

  const check = useCallback(async () => {
    const no = ++checkNo.current;
    setChecking(true);
    setConfirm(false);
    setError('');
    setStatus('');
    try {
      const found = await fetchGithubCandidate();
      if (no === checkNo.current) setCandidate(found);
    } catch (err) {
      if (no !== checkNo.current) return;
      setCandidate(null);
      setError(err instanceof Error ? err.message : 'GitHub kontrol edilemedi. Tekrar deneyin.');
    } finally {
      if (no === checkNo.current) setChecking(false);
    }
  }, []);

  useEffect(() => {
    void check();
    return () => {
      checkNo.current += 1;
    };
  }, [check, refreshKey]);

  async function publish() {
    if (busy || !candidate || !confirm) return;
    setWorking(true);
    setConfirm(false);
    setError('');
    try {
      const version = await publishGithubCandidate(candidate, currentCode, notes, setStatus, mandatory);
      setDoneBuild(candidate.buildId);
      setWantsMandatory(false);
      setNotes('');
      setStatus(
        version +
          (mandatory
            ? ' yayında. Uyumlu cihazlar açıldığında güncellemek zorunda.'
            : ' yayında. Uyumlu cihazlara açıldıklarında önerilecek.'),
      );
    } catch (err) {
      setCandidate(null);
      setStatus('');
      setError(err instanceof Error ? err.message : 'Paket yayınlanamadı. Tekrar deneyin.');
    } finally {
      setWorking(false);
    }
  }

  const muted = mutedClass(isLight);
  return (
    <UpdateSection
      isLight={isLight}
      title="Uygulama güncellemesi"
      text="Ekran, tasarım ve işlev değişiklikleri. Telefonlar ve bilgisayarlar uygulama içinden alır, kurulum gerekmez."
    >
      <div className="p-4 sm:p-5 space-y-4">
        <div role="status" className="min-w-0 text-sm leading-relaxed">
          {checking ? (
            <p className={muted}>GitHub’daki son paket kontrol ediliyor…</p>
          ) : error ? (
            <p className={isLight ? 'text-rose-700' : 'text-rose-300'}>{error}</p>
          ) : status ? (
            <p className="font-semibold">{status}</p>
          ) : isPublished ? (
            <p>GitHub’daki son paket zaten yayında. Yapmanız gereken bir şey yok.</p>
          ) : candidate ? (
            <>
              <p className="font-bold">{next.version} yayına hazır</p>
              <p className={`text-[13px] ${muted}`}>
                {new Date(candidate.builtAt).toLocaleString('tr-TR', {
                  day: 'numeric',
                  month: 'long',
                  hour: '2-digit',
                  minute: '2-digit',
                })}
                , {formatApkSizeMB(candidate.sizeBytes)},{' '}
                <a
                  className="underline"
                  href={`https://github.com/${GITHUB_REPO}/commit/${candidate.commit}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  değişikliği gör ({candidate.commit.slice(0, 8)})
                </a>
              </p>
            </>
          ) : null}
        </div>
        {state === 'error' && (
          <UpdateButton
            isLight={isLight}
            disabled={busy}
            icon={<RefreshCw className="w-4 h-4" aria-hidden="true" />}
            onClick={() => void check()}
          >
            Yeniden kontrol et
          </UpdateButton>
        )}

        {state === 'ready' && (
          <>
            <label className="block text-[13px] font-semibold">
              Personelin göreceği not (isteğe bağlı)
              <textarea
                value={notes}
                maxLength={800}
                rows={2}
                disabled={busy || confirm}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Bu sürümde ne değişti?"
                className={`${fieldClass(isLight)} mt-1.5 py-2.5 font-normal`}
              />
            </label>
            <UpdateCheckbox
              checked={mandatory}
              disabled={busy || confirm || needApk.length > 0}
              onChange={setWantsMandatory}
              title="Zorunlu güncelleme."
              text="Eski sürümü kullananlar güncellemeden devam edemez."
            />
            {needApk.length > 0 && (
              <p className={`text-[13px] leading-relaxed ${muted}`}>
                Zorunlu yapılamıyor. {needApk.length} Android cihaz bu paketi kuramaz ve ekranda kilitli
                kalır. Önce şu cihazlara yeni APK kurun:{' '}
                {needApk.slice(0, 5).map((d) => d.userLabel || 'Adsız cihaz').join(', ')}
                {needApk.length > 5 ? ' ve ' + (needApk.length - 5) + ' cihaz daha' : ''}.
              </p>
            )}
            {publishedApkVersion && (
              <p className={`text-[13px] leading-relaxed ${isLight ? 'text-amber-800' : 'text-amber-200'}`}>
                Yayındaki {publishedApkVersion} APK’sı bu yayınla birlikte kalkar. APK’yı henüz kurmayan
                telefon varsa önce kurmasını bekleyin.
              </p>
            )}
            {confirm && (
              <p role="alert" className="text-sm font-semibold leading-relaxed">
                {next.version} tüm uyumlu cihazlara {mandatory ? 'zorunlu' : 'isteğe bağlı'} güncelleme
                olarak gönderilecek. Onaylıyor musunuz?
              </p>
            )}
            <div className="flex flex-wrap gap-2">
              <UpdateButton
                isLight={isLight}
                primary
                busy={working}
                disabled={busy}
                onClick={() => (confirm ? void publish() : setConfirm(true))}
              >
                {working ? 'Yayınlanıyor…' : confirm ? 'Evet, yayınla' : 'Herkese yayınla'}
              </UpdateButton>
              {confirm && (
                <UpdateButton isLight={isLight} disabled={busy} onClick={() => setConfirm(false)}>
                  Vazgeç
                </UpdateButton>
              )}
            </div>
          </>
        )}
      </div>
    </UpdateSection>
  );
}
