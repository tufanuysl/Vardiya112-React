import React, { useEffect, useState } from 'react';
import { GitBranch, Loader2 } from 'lucide-react';
import {
  fetchGithubCandidate,
  publishGithubCandidate,
  type GithubCandidate,
} from '../services/githubOta';
import { suggestNextApkVersion, formatApkSizeMB } from '../utils/appUpdateManifest';

interface Props {
  currentCode: number;
  publishedBuild?: string;
  disabled: boolean;
  working: boolean;
  setWorking: (value: boolean) => void;
}

export function GithubReleasePanel({
  currentCode,
  publishedBuild,
  disabled,
  working,
  setWorking,
}: Props) {
  const [candidate, setCandidate] = useState<GithubCandidate | null>(null);
  const [notes, setNotes] = useState('');
  const [status, setStatus] = useState('');
  const [confirm, setConfirm] = useState(false);
  const next = suggestNextApkVersion(null, currentCode);
  useEffect(() => setConfirm(false), [currentCode, publishedBuild, notes]);
  const busy = working || disabled;
  async function run(publish: boolean) {
    if (busy) return;
    setWorking(true);
    setConfirm(false);
    try {
      if (publish && candidate && confirm) {
        const version = await publishGithubCandidate(candidate, currentCode, notes, setStatus);
        setCandidate(null);
        setNotes('');
        setStatus(
          version + ' Firebase’de yayında. Uyumlu cihazlar bağlandığında güncelleme önerilecek.',
        );
      } else {
        setCandidate(null);
        setStatus('GitHub kontrol ediliyor…');
        const found = await fetchGithubCandidate();
        setCandidate(found);
        setStatus('');
      }
    } catch (error) {
      setCandidate(null);
      setStatus(error instanceof Error ? error.message : 'İşlem tamamlanamadı. Tekrar deneyin.');
    } finally {
      setWorking(false);
    }
  }
  return (
    <section
      aria-label="GitHub güncellemesi"
      className="rounded-2xl border border-slate-400/30 p-4 space-y-3"
    >
      <div className="flex items-center gap-2 font-bold text-sm">
        <GitBranch size={17} aria-hidden="true" /> Uygulama içi güncelleme
      </div>
      <p className="text-xs leading-relaxed opacity-80">
        GitHub’daki son paketi kontrol edin. Web ve uyumlu Android cihazlar güncellemeyi uygulama
        içinden alır. Yeni izin veya cihaz eklentisi için APK gerekir.
      </p>
      <button
        type="button"
        disabled={busy}
        onClick={() => void run(false)}
        className="min-h-11 w-full rounded-xl border border-slate-400/40 text-xs font-bold disabled:opacity-50"
      >
        GitHub paketini kontrol et
      </button>
      {candidate &&
        !working &&
        (candidate.buildId === publishedBuild ? (
          <p className="text-xs">Bu paket zaten yayında.</p>
        ) : (
          <>
            <div className="flex items-center justify-between text-xs">
              <strong>
                {next.version} · {formatApkSizeMB(candidate.sizeBytes)}
              </strong>
              <a
                className="underline font-mono"
                href={'https://github.com/tufanuysl/Vardiya112-React/commit/' + candidate.commit}
                target="_blank"
                rel="noreferrer"
              >
                main / {candidate.commit.slice(0, 8)}
              </a>
            </div>
            <textarea
              value={notes}
              maxLength={800}
              rows={2}
              disabled={busy || confirm}
              aria-label="Personel için güncelleme notu"
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Personel bu sürümde neler değiştiğini görsün…"
              className="w-full p-3 text-xs bg-transparent border border-slate-400/40 rounded-xl"
            />
            {confirm && (
              <p role="alert" className="text-xs font-semibold">
                {next.version} tüm uyumlu personele ve yöneticilere isteğe bağlı olarak sunulacak.
                Onaylıyor musunuz?
              </p>
            )}
            <div className="flex gap-2">
              {confirm && (
                <button
                  type="button"
                  disabled={busy}
                  className="px-4 text-xs font-bold"
                  onClick={() => setConfirm(false)}
                >
                  Vazgeç
                </button>
              )}
              <button
                type="button"
                disabled={busy}
                className="flex-1 min-h-11 text-xs rounded-xl font-bold bg-rose-700 text-white disabled:opacity-50"
                onClick={() => (confirm ? void run(true) : setConfirm(true))}
              >
                {confirm ? 'Yayını onayla' : 'Firebase ile yayınla'}
              </button>
            </div>
          </>
        ))}
      <div role="status" className="flex gap-2 items-center text-xs leading-relaxed break-words">
        {working && <Loader2 className="animate-spin shrink-0" size={15} />}
        {status}
      </div>
    </section>
  );
}
