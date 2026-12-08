import React from 'react';

interface MainAppSkeletonProps {
  isLight?: boolean;
  label?: string;
}

/**
 * Theme-aware loading skeleton shown during session verification or initial data hydration
 * so the user never sees a blank white or black screen.
 */
export const MainAppSkeleton: React.FC<MainAppSkeletonProps> = ({
  isLight = false,
  label = 'Nöbet verileri hazırlanıyor...',
}) => {
  const pulseBase = isLight ? 'bg-slate-200/90' : 'bg-white/[0.08]';
  const pulseStrong = isLight ? 'bg-slate-300/80' : 'bg-white/[0.12]';
  const cardBorder = isLight ? 'border-slate-200/90 bg-white/80' : 'border-white/[0.08] bg-white/[0.03]';

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={label}
      className="fixed inset-0 z-50 flex flex-col justify-between bg-[var(--bg)] text-[var(--text)] px-4 pt-6 pb-5 overflow-hidden select-none"
    >
      {/* Top status bar placeholder */}
      <div className="w-full max-w-md mx-auto flex items-center justify-between gap-3">
        <div className={`h-7 w-32 rounded-full animate-pulse ${pulseBase}`} />
        <div className="flex items-center gap-2">
          <div className={`h-8 w-8 rounded-full animate-pulse ${pulseBase}`} />
          <div className={`h-8 w-8 rounded-full animate-pulse ${pulseBase}`} />
        </div>
      </div>

      {/* Main hero globe + 5 group cards + summary card skeleton */}
      <div className="flex-1 w-full max-w-md mx-auto flex flex-col items-center justify-center gap-5 py-4">
        {/* Circular hero globe skeleton */}
        <div className="relative flex flex-col items-center justify-center">
          <div
            className={`w-[244px] h-[244px] sm:w-[264px] sm:h-[264px] rounded-full border animate-pulse flex flex-col items-center justify-center gap-3 ${cardBorder}`}
          >
            <div className={`h-4 w-28 rounded-full ${pulseBase}`} />
            <div className={`h-10 w-36 rounded-xl ${pulseStrong}`} />
            <div className={`h-3.5 w-44 rounded-full ${pulseBase}`} />
            <div className={`h-6 w-28 rounded-full ${pulseBase}`} />
          </div>
        </div>

        {/* 5 shift group cards skeleton */}
        <div className="w-full grid grid-cols-5 gap-2">
          {Array.from({ length: 5 }).map((_, idx) => (
            <div
              key={idx}
              className={`h-[88px] rounded-2xl border p-2 flex flex-col items-center justify-between animate-pulse ${cardBorder}`}
            >
              <div className={`h-3.5 w-6 rounded ${pulseStrong}`} />
              <div className={`h-7 w-7 rounded-full ${pulseBase}`} />
              <div className={`h-2.5 w-10 rounded ${pulseBase}`} />
            </div>
          ))}
        </div>

        {/* Summary card skeleton */}
        <div className={`w-full rounded-2xl border p-3.5 space-y-2.5 animate-pulse ${cardBorder}`}>
          <div className="flex items-center justify-between gap-3">
            <div className={`h-4 w-36 rounded-lg ${pulseStrong}`} />
            <div className={`h-4 w-16 rounded-lg ${pulseBase}`} />
          </div>
          <div className={`h-3 w-4/5 rounded ${pulseBase}`} />
        </div>

        <p className="text-xs font-semibold text-[var(--text-muted)] tracking-wide">{label}</p>
      </div>

      {/* Bottom dock skeleton */}
      <div className="w-full max-w-md mx-auto">
        <div
          className={`h-[62px] rounded-2xl border px-4 flex items-center justify-around gap-3 animate-pulse ${cardBorder}`}
        >
          <div className={`h-9 w-20 rounded-xl ${pulseBase}`} />
          <div className={`h-9 w-20 rounded-xl ${pulseBase}`} />
          <div className={`h-9 w-20 rounded-xl ${pulseBase}`} />
          <div className={`h-9 w-20 rounded-xl ${pulseBase}`} />
        </div>
      </div>
    </div>
  );
};

export const RosterTableSkeleton: React.FC<{ isLight?: boolean }> = ({ isLight = false }) => {
  const pulseBase = isLight ? 'bg-slate-200/90' : 'bg-white/[0.08]';
  const pulseStrong = isLight ? 'bg-slate-300/80' : 'bg-white/[0.13]';
  const cardBorder = isLight ? 'border-slate-200 bg-white' : 'border-slate-800 bg-[#0b1222]';

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Nöbet çizelgesi yükleniyor..."
      className="flex-1 min-h-0 w-full p-3 sm:p-4 flex flex-col gap-3 overflow-hidden select-none"
    >
      <div className={`rounded-2xl border p-3.5 sm:p-4 space-y-3 flex-1 overflow-hidden ${cardBorder}`}>
        {/* Sheet header skeleton */}
        <div className="flex items-center justify-between gap-3 pb-2 border-b border-current/10">
          <div className={`h-4 w-48 rounded-lg animate-pulse ${pulseStrong}`} />
          <div className={`h-3.5 w-28 rounded-lg animate-pulse ${pulseBase}`} />
        </div>

        {/* Table rows skeleton */}
        <div className="space-y-2.5">
          {Array.from({ length: 8 }).map((_, rowIdx) => (
            <div key={rowIdx} className="grid grid-cols-12 gap-1.5 items-center animate-pulse">
              <div className={`col-span-3 h-7 rounded-lg ${pulseStrong}`} />
              {Array.from({ length: 9 }).map((__, colIdx) => (
                <div key={colIdx} className={`col-span-1 h-7 rounded-md ${pulseBase}`} />
              ))}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
