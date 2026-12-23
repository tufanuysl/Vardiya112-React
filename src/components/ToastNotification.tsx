import React, { useEffect, useRef, useState } from 'react';
import { hasModernShell, requestShellPermission } from '../services/platform/nativeShell';
import { Bell, X, CheckCircle2, Sun, Moon, Sunrise, AlertCircle } from 'lucide-react';

export interface ToastMessage {
  id: string;
  title: string;
  message: string;
  type: 'day-start' | 'night-start' | 'shift-end' | 'custom' | 'test' | 'rejected';
  timestamp: string;
}

interface ToastNotificationProps {
  toast: ToastMessage | null;
  onClose: () => void;
}

export const requestSystemNotificationPermission = async (): Promise<
  'granted' | 'denied' | 'unsupported'
> => {
  if (hasModernShell()) {
    const state = await requestShellPermission('notifications');
    return state === 'granted' ? 'granted' : 'denied';
  }
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  if (Notification.permission === 'granted') {
    return 'granted';
  }
  try {
    const result = await Notification.requestPermission();
    return result === 'granted' ? 'granted' : 'denied';
  } catch {
    return 'denied';
  }
};

export const triggerSystemNotification = async (title: string, message: string) => {
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (Notification.permission !== 'granted') return;

  const options: NotificationOptions = {
    body: message,
    icon: '/vardiya112logo.png',
    badge: '/vardiya112logo.png',
    tag: 'vardiya112-shift-reminder',
  };

  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg && typeof reg.showNotification === 'function') {
        await reg.showNotification(title, options);
        return;
      }
    }
  } catch {
    // Fallback to standard Notification constructor below
  }

  try {
    new Notification(title, options);
  } catch {
    // Ignored if background notification blocked
  }
};

export const ToastNotification: React.FC<ToastNotificationProps> = ({
  toast,
  onClose,
}) => {
  const [dragOffset, setDragOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [progress, setProgress] = useState(100);
  const dragStartRef = useRef<{ x: number; y: number } | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  // Timed auto-dismiss: 2.5s for standard notifications, 3.8s for shift alerts and rejections
  const durationMs =
    toast?.type === 'rejected' ? 4000 : toast?.type === 'custom' ? 2500 : 3800;

  useEffect(() => {
    if (!toast) return;

    setDragOffset({ x: 0, y: 0 });
    setIsDragging(false);
    setProgress(100);
    dragStartRef.current = null;

    // Trigger system OS notification only for shift reminders / shift events / tests
    if (toast.type !== 'custom') {
      void triggerSystemNotification(toast.title, toast.message);
    }

    const rafId = window.requestAnimationFrame(() => {
      setProgress(0);
    });

    const timer = window.setTimeout(() => {
      onCloseRef.current();
    }, durationMs);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onCloseRef.current();
      }
    };
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(timer);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [toast?.id, durationMs]);

  if (!toast) return null;

  const getVisualConfig = () => {
    switch (toast.type) {
      case 'day-start':
        return {
          icon: <Sun className="w-4 h-4 text-amber-400" />,
          borderClass: 'border-amber-500/45',
          badgeBgClass: 'bg-amber-500/15 border-amber-500/30',
          barClass: 'bg-amber-400',
        };
      case 'night-start':
        return {
          icon: <Moon className="w-4 h-4 text-indigo-400" />,
          borderClass: 'border-indigo-500/45',
          badgeBgClass: 'bg-indigo-500/15 border-indigo-500/30',
          barClass: 'bg-indigo-400',
        };
      case 'shift-end':
        return {
          icon: <Sunrise className="w-4 h-4 text-sky-400" />,
          borderClass: 'border-sky-500/45',
          badgeBgClass: 'bg-sky-500/15 border-sky-500/30',
          barClass: 'bg-sky-400',
        };
      case 'test':
        return {
          icon: <Bell className="w-4 h-4 text-emerald-400" />,
          borderClass: 'border-emerald-500/45',
          badgeBgClass: 'bg-emerald-500/15 border-emerald-500/30',
          barClass: 'bg-emerald-400',
        };
      case 'rejected':
        return {
          icon: <AlertCircle className="w-4 h-4 text-rose-400" />,
          borderClass: 'border-rose-500/55',
          badgeBgClass: 'bg-rose-500/15 border-rose-500/35',
          barClass: 'bg-rose-500',
        };
      default:
        return {
          icon: <CheckCircle2 className="w-4 h-4 text-emerald-400" />,
          borderClass: 'border-emerald-500/35',
          badgeBgClass: 'bg-emerald-500/15 border-emerald-500/25',
          barClass: 'bg-emerald-400',
        };
    }
  };

  const visual = getVisualConfig();

  const beginSwipe = (clientX: number, clientY: number) => {
    dragStartRef.current = { x: clientX, y: clientY };
    setIsDragging(true);
  };

  const moveSwipe = (clientX: number, clientY: number) => {
    if (!dragStartRef.current) return;
    const dx = clientX - dragStartRef.current.x;
    const dy = Math.min(16, clientY - dragStartRef.current.y);
    setDragOffset({ x: dx, y: dy });

    if (dy < -24 || Math.abs(dx) > 55) {
      dragStartRef.current = null;
      setIsDragging(false);
      onCloseRef.current();
    }
  };

  const endSwipe = (clientX?: number, clientY?: number) => {
    if (!dragStartRef.current) return;
    const dx = typeof clientX === 'number' ? clientX - dragStartRef.current.x : dragOffset.x;
    const dy = typeof clientY === 'number' ? clientY - dragStartRef.current.y : dragOffset.y;
    dragStartRef.current = null;
    setIsDragging(false);

    if (dy < -18 || Math.abs(dx) > 30) {
      onCloseRef.current();
      return;
    }

    if (Math.abs(dx) < 8 && Math.abs(dy) < 8) {
      onCloseRef.current();
      return;
    }
    setDragOffset({ x: 0, y: 0 });
  };

  const cancelSwipe = () => {
    dragStartRef.current = null;
    setIsDragging(false);
    setDragOffset({ x: 0, y: 0 });
  };

  return (
    <div className="fixed top-2.5 inset-x-0 z-[120] flex justify-center px-3 pointer-events-none select-none">
      <div
        role="status"
        aria-live="polite"
        onPointerDown={(e) => beginSwipe(e.clientX, e.clientY)}
        onPointerMove={(e) => moveSwipe(e.clientX, e.clientY)}
        onPointerUp={(e) => endSwipe(e.clientX, e.clientY)}
        onPointerCancel={cancelSwipe}
        onTouchStart={(e) => {
          const t = e.touches[0];
          if (t) beginSwipe(t.clientX, t.clientY);
        }}
        onTouchMove={(e) => {
          const t = e.touches[0];
          if (t) moveSwipe(t.clientX, t.clientY);
        }}
        onTouchEnd={(e) => {
          const t = e.changedTouches[0];
          if (t) endSwipe(t.clientX, t.clientY);
          else endSwipe();
        }}
        onTouchCancel={cancelSwipe}
        style={{
          transform: `translate3d(${dragOffset.x}px, ${dragOffset.y}px, 0)`,
          opacity: Math.max(0.2, 1 - Math.abs(dragOffset.x) / 140 - Math.max(0, -dragOffset.y) / 60),
        }}
        title="Kapatmak için dokunun veya sağa/sola/üste kaydırın"
        className={`pointer-events-auto touch-none select-none w-full max-w-sm rounded-2xl bg-[#0F172A]/95 border ${visual.borderClass} shadow-xl backdrop-blur-xl px-3 py-2.5 text-white flex items-center gap-2.5 cursor-pointer relative overflow-hidden ${
          isDragging ? '' : 'transition-all duration-200 ease-out animate-fade-in'
        }`}
      >
        <div
          className={`w-8 h-8 rounded-xl border flex items-center justify-center shrink-0 ${visual.badgeBgClass}`}
        >
          {visual.icon}
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5">
            <span className="text-xs font-extrabold tracking-tight text-white truncate">
              {toast.title}
            </span>
            <span className="text-[10px] text-slate-400 shrink-0">· {toast.timestamp}</span>
          </div>
          <p className="text-[11px] text-slate-300 mt-0.5 leading-snug line-clamp-2">
            {toast.message}
          </p>
        </div>

        <button
          type="button"
          onPointerDown={(e) => e.stopPropagation()}
          onTouchStart={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            onCloseRef.current();
          }}
          className="h-7 px-2.5 rounded-xl bg-slate-800/90 hover:bg-slate-700 active:scale-95 border border-slate-700/80 text-slate-200 hover:text-white text-[11px] font-bold flex items-center gap-1 shrink-0 transition cursor-pointer"
          aria-label="Bildirimi Kapat"
        >
          <span>Kapat</span>
          <X className="w-3.5 h-3.5" />
        </button>

        {/* Auto-dismiss countdown progress bar */}
        <div className="absolute bottom-0 inset-x-0 h-0.5 bg-slate-800/80">
          <div
            style={{
              width: `${progress}%`,
              transitionDuration: `${durationMs}ms`,
            }}
            className={`h-full ${visual.barClass} transition-[width] ease-linear`}
          />
        </div>
      </div>
    </div>
  );
};

interface SwipeableTimedTopPillProps {
  pillKey: string;
  durationMs?: number;
  onDismiss?: () => void;
  children: React.ReactNode;
}

/**
 * Timed, swipe-to-dismiss wrapper for top floating notification boxes (left, right, or up swipe).
 * Automatically hides after `durationMs` (default 4500ms) or when swiped left/right/up.
 */
export const SwipeableTimedTopPill: React.FC<SwipeableTimedTopPillProps> = ({
  pillKey,
  durationMs = 4500,
  onDismiss,
  children,
}) => {
  const [hiddenKey, setHiddenKey] = useState<string>('');
  const [dragOffset, setDragOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const dragStartRef = useRef<{ x: number; y: number } | null>(null);
  const onDismissRef = useRef(onDismiss);
  onDismissRef.current = onDismiss;

  useEffect(() => {
    setDragOffset({ x: 0, y: 0 });
    setIsDragging(false);
    dragStartRef.current = null;
    if (!pillKey) return;
    const timer = window.setTimeout(() => {
      setHiddenKey(pillKey);
    }, durationMs);
    return () => window.clearTimeout(timer);
  }, [pillKey, durationMs]);

  if (!pillKey || hiddenKey === pillKey) return null;

  const beginSwipe = (clientX: number, clientY: number) => {
    dragStartRef.current = { x: clientX, y: clientY };
    setIsDragging(true);
  };

  const moveSwipe = (clientX: number, clientY: number) => {
    if (!dragStartRef.current) return;
    const dx = clientX - dragStartRef.current.x;
    const dy = Math.min(12, clientY - dragStartRef.current.y);
    setDragOffset({ x: dx, y: dy });

    if (dy < -22 || Math.abs(dx) > 45) {
      dragStartRef.current = null;
      setIsDragging(false);
      setHiddenKey(pillKey);
      onDismissRef.current?.();
    }
  };

  const endSwipe = (clientX?: number, clientY?: number) => {
    if (!dragStartRef.current) return;
    const dx = typeof clientX === 'number' ? clientX - dragStartRef.current.x : dragOffset.x;
    const dy = typeof clientY === 'number' ? clientY - dragStartRef.current.y : dragOffset.y;
    dragStartRef.current = null;
    setIsDragging(false);

    if (dy < -16 || Math.abs(dx) > 26) {
      setHiddenKey(pillKey);
      onDismissRef.current?.();
      return;
    }
    setDragOffset({ x: 0, y: 0 });
  };

  const cancelSwipe = () => {
    dragStartRef.current = null;
    setIsDragging(false);
    setDragOffset({ x: 0, y: 0 });
  };

  return (
    <div
      onPointerDown={(e) => beginSwipe(e.clientX, e.clientY)}
      onPointerMove={(e) => moveSwipe(e.clientX, e.clientY)}
      onPointerUp={(e) => endSwipe(e.clientX, e.clientY)}
      onPointerCancel={cancelSwipe}
      onTouchStart={(e) => {
        const t = e.touches[0];
        if (t) beginSwipe(t.clientX, t.clientY);
      }}
      onTouchMove={(e) => {
        const t = e.touches[0];
        if (t) moveSwipe(t.clientX, t.clientY);
      }}
      onTouchEnd={(e) => {
        const t = e.changedTouches[0];
        if (t) endSwipe(t.clientX, t.clientY);
        else endSwipe();
      }}
      onTouchCancel={cancelSwipe}
      style={{
        transform: `translate3d(${dragOffset.x}px, ${dragOffset.y}px, 0)`,
        opacity: Math.max(0.2, 1 - Math.abs(dragOffset.x) / 120 - Math.max(0, -dragOffset.y) / 50),
      }}
      className={`pointer-events-auto touch-none select-none flex items-center gap-1 ${
        isDragging ? '' : 'transition-all duration-150 ease-out animate-fade-in'
      }`}
    >
      {children}
    </div>
  );
};

