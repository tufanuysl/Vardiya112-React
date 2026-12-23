import React, { useEffect, useRef, useState } from 'react';
import {
  BOOT_CSS,
  BOOT_FAILED_MS,
  BOOT_SLOW_MS,
  BOOT_TEXT,
  bootMarkup,
  type BootVariant,
} from '../boot/bootScreen';

const isOffline = () => typeof navigator !== 'undefined' && navigator.onLine === false;

/** Bekleme uzadıkça ilerler: normal → yavaş → uzun. */
export function useWaitStage(): 'normal' | 'slow' | 'long' {
  const [stage, setStage] = useState<'normal' | 'slow' | 'long'>('normal');
  useEffect(() => {
    const slow = window.setTimeout(() => setStage('slow'), BOOT_SLOW_MS);
    const long = window.setTimeout(() => setStage('long'), BOOT_FAILED_MS);
    return () => {
      window.clearTimeout(slow);
      window.clearTimeout(long);
    };
  }, []);
  return stage;
}

interface MainAppSkeletonProps {
  isLight?: boolean;
  label?: string;
  variant?: BootVariant;
  groupCount?: number;
}

/** Oturum doğrulanırken gösterilir. index.html'deki açılış ekranının aynısıdır, geçişte ekran değişmez. */
export const MainAppSkeleton: React.FC<MainAppSkeletonProps> = ({
  isLight = false,
  label = BOOT_TEXT.loading,
  variant = 'personnel',
  groupCount,
}) => {
  const ref = useRef<HTMLDivElement>(null);
  const stage = useWaitStage();
  const [html] = useState(() => ({ __html: bootMarkup(variant, groupCount) }));

  useEffect(() => {
    const text = ref.current?.querySelector('[data-bt=text]');
    const retry = ref.current?.querySelector<HTMLButtonElement>('[data-bt=retry]');
    if (text) {
      text.textContent =
        stage === 'normal'
          ? label
          : stage === 'long'
            ? BOOT_TEXT.failed
            : isOffline()
              ? BOOT_TEXT.offline
              : BOOT_TEXT.slow;
    }
    if (retry) {
      retry.hidden = stage !== 'long';
      retry.onclick = () => window.location.reload();
    }
  }, [stage, label]);

  return (
    <>
      <style>{BOOT_CSS}</style>
      <div ref={ref} className={`bt ${isLight ? 'bt-l' : ''} ${stage === 'long' ? 'bt-stop' : ''}`} dangerouslySetInnerHTML={html} />
    </>
  );
};

interface RosterTableSkeletonProps {
  isLight?: boolean;
  /** Sunucuya ulaşılamadı: beklemeye devam ederken nedeni ve yeniden deneme düğmesi gösterilir. */
  unreachable?: boolean;
  onRetry?: () => void;
}

export const RosterTableSkeleton: React.FC<RosterTableSkeletonProps> = ({
  isLight = false,
  unreachable = false,
  onRetry,
}) => {
  const stage = useWaitStage();
  const notice = unreachable || stage !== 'normal';
  return (
    <div className="relative flex-1 min-h-0 w-full p-3 sm:p-4 flex flex-col overflow-hidden select-none">
      <div
        aria-hidden="true"
        className={`rounded-2xl border p-3.5 sm:p-4 flex-1 overflow-hidden ${
          isLight ? 'border-slate-200 bg-white' : 'border-slate-800 bg-[#0b1222]'
        }`}
      >
        <div className="flex items-center justify-between gap-3 pb-3.5">
          <div className="sk h-4 w-44" />
          <div className="sk h-3.5 w-20" />
        </div>
        <div className="space-y-2">
          {Array.from({ length: 24 }).map((_, row) => (
            <div
              key={row}
              className="sk-wave flex gap-1.5"
              style={{ '--i': row % 15 } as React.CSSProperties}
            >
              <div className="sk h-7 w-24 sm:w-40 shrink-0" />
              {Array.from({ length: 31 }).map((__, col) => (
                <div key={col} className="sk h-7 min-w-[26px] flex-1" />
              ))}
            </div>
          ))}
        </div>
      </div>
      <div className="absolute inset-x-0 top-[40%] px-6 flex justify-center">
        <div
          role="status"
          aria-live="polite"
          className={
            notice
              ? `max-w-xs w-full rounded-3xl border p-5 text-center space-y-1.5 shadow-xl ${
                  isLight
                    ? 'bg-white border-slate-200 text-slate-900'
                    : 'bg-[#0F172A] border-slate-700 text-slate-100'
                }`
              : 'sr-only'
          }
        >
          {!notice ? (
            'Nöbet çizelgesi yükleniyor'
          ) : (
            <>
              <p className="font-display text-base font-extrabold">
                {unreachable ? 'Çizelgeye ulaşılamadı' : 'Çizelge hâlâ yükleniyor'}
              </p>
              <p className={`text-xs leading-relaxed ${isLight ? 'text-slate-600' : 'text-slate-300'}`}>
                {unreachable
                  ? 'Kayıtların duruyor, bağlantı gelince kendiliğinden açılır.'
                  : 'Bağlantı yavaş görünüyor.'}
              </p>
              {onRetry && (unreachable || stage === 'long') && (
                <button
                  type="button"
                  onClick={onRetry}
                  className="mt-2 min-h-[44px] px-5 rounded-full bg-rose-600 hover:bg-rose-500 text-white text-sm font-bold cursor-pointer"
                >
                  Yeniden dene
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};

/** Liste gelene kadar satırların yerini tutar. Kısa beklemelerde yanıp sönmesin diye biraz geç belirir. */
export const ListSkeleton: React.FC<{ rows?: number; label: string }> = ({ rows = 3, label }) => (
  <div role="status" className="sk-late space-y-2">
    <span className="sr-only">{label}</span>
    {Array.from({ length: rows }).map((_, i) => (
      <div
        key={i}
        aria-hidden="true"
        className="sk-wave sk-row rounded-2xl p-3.5 flex items-center gap-3"
        style={{ '--i': i * 2 } as React.CSSProperties}
      >
        <div className="sk h-9 w-9 shrink-0" />
        <div className="flex-1 min-w-0 space-y-2">
          <div className="sk h-3.5" style={{ width: `${[62, 48, 70][i % 3]}%` }} />
          <div className="sk h-2.5" style={{ width: `${[84, 72, 56][i % 3]}%` }} />
        </div>
      </div>
    ))}
  </div>
);

/** Belge açılırken A4 sayfasının yerini tutar. */
export const DocumentSkeleton: React.FC<{ label: string }> = ({ label }) => (
  <div role="status" className="my-auto mx-auto flex flex-col items-center gap-3 py-6">
    <div aria-hidden="true" className="bg-white rounded-md shadow-lg w-[min(72vw,300px)] aspect-[210/297] p-6 space-y-3">
      <div className="sk-doc h-3 w-1/2 mx-auto mb-6" />
      {[92, 100, 84, 96, 60].map((w, i) => (
        <div
          key={i}
          className="sk-doc sk-wave h-2"
          style={{ width: `${w}%`, '--i': i * 2 } as React.CSSProperties}
        />
      ))}
      <div className="sk-doc h-14 w-24 ml-auto !mt-16" />
    </div>
    <div className="text-xs font-bold">{label}</div>
  </div>
);
