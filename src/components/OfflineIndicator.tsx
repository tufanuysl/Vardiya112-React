import React from 'react';
import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useAppLifecycle';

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
