import React, { useEffect, useRef, useState } from 'react';
import { AlertCircle, Bell, Check, Info, Moon, Sun, Sunrise, X, type LucideIcon } from 'lucide-react';
import { hasModernShell, requestShellPermission } from '../services/platform/nativeShell';
import { toastDuration, toastTone, type ToastMessage } from '../utils/toast';
import { IconBtn, yaScope } from './admin/ui';

export type { ToastMessage } from '../utils/toast';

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

const LOOKS: Record<string, { Icon: LucideIcon; color: string }> = {
  ok: { Icon: Check, color: 'bg-ya-greensoft text-ya-green' },
  error: { Icon: AlertCircle, color: 'bg-ya-redsoft text-ya-red' },
  plain: { Icon: Info, color: 'bg-ya-select text-ya-ink' },
  rejected: { Icon: AlertCircle, color: 'bg-ya-redsoft text-ya-red' },
  inbox: { Icon: Bell, color: 'bg-ya-select text-ya-ink' },
  test: { Icon: Bell, color: 'bg-ya-select text-ya-ink' },
  'day-start': { Icon: Sun, color: 'bg-ya-day text-ya-dayink' },
  'night-start': { Icon: Moon, color: 'bg-ya-night text-ya-nightink' },
  'shift-end': { Icon: Sunrise, color: 'bg-ya-select text-ya-ink' },
};

/** Telefonun kendi bildirimi her kutu için bir kez gönderilir; sıraya dönen kutu yeniden göndermez. */
const sentToSystem = new Set<string>();

const LEAVE_MS = 160;

const ToastCard: React.FC<{ toast: ToastMessage; isLight: boolean; onClose: () => void; onOpen?: () => void }> = ({
  toast,
  isLight,
  onClose,
  onOpen: openInbox,
}) => {
  // Başka bir pencere açıkken bildirim kutusu onun arkasında kalırdı; o sırada yalnız haber verilir.
  const [covered] = useState(() => Boolean(document.querySelector('[aria-modal="true"]')));
  const onOpen = covered ? undefined : openInbox;
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [held, setHeld] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const start = useRef<{ x: number; y: number } | null>(null);
  const left = useRef(false);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const leave = (to: { x: number; y: number }) => {
    if (left.current) return;
    left.current = true;
    start.current = null;
    setDragging(false);
    setLeaving(true);
    setOffset(to);
    window.setTimeout(() => onCloseRef.current(), LEAVE_MS);
  };
  const leaveRef = useRef(leave);
  leaveRef.current = leave;
  const goUp = () => leave({ x: 0, y: -48 });

  useEffect(() => {
    if (toast.type === 'custom' || toast.type === 'inbox' || sentToSystem.has(toast.id)) return;
    sentToSystem.add(toast.id);
    void triggerSystemNotification(toast.title, toast.message);
  }, [toast]);

  // Parmak ya da fare üstündeyken süre işlemez.
  useEffect(() => {
    if (held) return;
    const timer = window.setTimeout(() => leaveRef.current({ x: 0, y: -48 }), toastDuration(toast));
    return () => window.clearTimeout(timer);
  }, [held, toast]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') leaveRef.current({ x: 0, y: -48 });
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const release = (e: React.PointerEvent) => {
    const from = start.current;
    start.current = null;
    setDragging(false);
    if (!from || left.current) return;
    const dx = e.clientX - from.x;
    const dy = e.clientY - from.y;
    if (Math.abs(dx) > 56) leave({ x: Math.sign(dx) * 360, y: 0 });
    else if (dy < -20) goUp();
    else setOffset({ x: 0, y: 0 });
  };

  const { Icon, color } = LOOKS[toast.type === 'custom' ? toastTone(toast.title) : toast.type];
  const text = (
    <>
      <span className={`w-9 h-9 rounded-full grid place-items-center shrink-0 ${color}`}>
        <Icon className="w-[18px] h-[18px]" aria-hidden="true" />
      </span>
      <span className="flex-1 min-w-0 pt-[7px] flex flex-col gap-0.5 break-words">
        <strong className="text-[15px] leading-snug font-semibold text-ya-ink">{toast.title}</strong>
        {toast.message && <span className="text-sm leading-snug text-ya-sub">{toast.message}</span>}
        {onOpen && (
          <span className="mt-1 text-sm font-semibold text-ya-ink underline underline-offset-4 decoration-1">Bildirimleri aç</span>
        )}
      </span>
    </>
  );
  const body = 'flex-1 min-w-0 flex items-start gap-3 pl-3.5 pt-3 pb-3.5 text-left cursor-pointer';

  return (
    <div className="toast-drop w-full max-w-[420px]">
      <div
        onPointerEnter={() => setHeld(true)}
        onPointerLeave={() => setHeld(false)}
        onPointerDown={(e) => {
          if (e.button === 0) start.current = { x: e.clientX, y: e.clientY };
        }}
        onPointerMove={(e) => {
          if (!start.current || left.current) return;
          const dx = e.clientX - start.current.x;
          const dy = Math.min(12, e.clientY - start.current.y);
          if (!dragging) {
            if (Math.abs(dx) < 8 && dy > -8) return;
            // Kaydırma başladı: parmak kalkınca kutudaki düğmeler çalışmasın.
            e.currentTarget.setPointerCapture(e.pointerId);
            setDragging(true);
          }
          setOffset({ x: dx, y: dy });
        }}
        onPointerUp={release}
        onPointerCancel={() => {
          start.current = null;
          setDragging(false);
          setHeld(false);
          if (!left.current) setOffset({ x: 0, y: 0 });
        }}
        style={{
          transform: `translate3d(${offset.x}px, ${offset.y}px, 0)`,
          opacity: leaving ? 0 : 1,
          transition: dragging ? 'none' : `transform ${LEAVE_MS}ms ease-out, opacity ${LEAVE_MS}ms ease-out`,
        }}
        className={`${yaScope(isLight)} pointer-events-auto touch-none select-none flex items-start rounded-[18px] border border-ya-line bg-ya-card shadow-[0_10px_30px_rgba(2,6,23,0.22)]`}
      >
        {onOpen ? (
          <button
            type="button"
            className={body}
            onClick={() => {
              goUp();
              onOpen();
            }}
          >
            {text}
          </button>
        ) : (
          <div className={body} onClick={goUp}>
            {text}
          </div>
        )}
        <IconBtn label="Bildirimi kapat" onClick={goUp} className="m-1 text-ya-sub">
          <X className="w-5 h-5" aria-hidden="true" />
        </IconBtn>
      </div>
    </div>
  );
};

/** Üstten düşen bildirim kutucuğu. Yana ya da yukarı kaydırınca, dokununca veya süresi dolunca kapanır. */
export const ToastNotification: React.FC<{
  toast: ToastMessage | null;
  isLight: boolean;
  onClose: (id: string) => void;
  /** Verilirse kutucuğa dokununca bildirim kutusu açılır. */
  onOpen?: () => void;
}> = ({ toast, isLight, onClose, onOpen }) => (
  <div
    role="status"
    aria-live="polite"
    style={{ top: 'calc(env(safe-area-inset-top, 0px) + 10px)' }}
    className="fixed inset-x-0 z-[140] flex justify-center px-3 pointer-events-none"
  >
    {toast && <ToastCard key={toast.id} toast={toast} isLight={isLight} onClose={() => onClose(toast.id)} onOpen={onOpen} />}
  </div>
);
