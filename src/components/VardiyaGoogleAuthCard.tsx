import React, { useEffect, useRef, useState } from 'react';
import {
  GOOGLE_OAUTH_CLIENT_ID,
  getTurkishAuthErrorMessage,
  signInBureauWithGoogle,
  signInWithGoogleIdToken,
} from '../firebase';
import { LogIn, RefreshCw, ShieldCheck } from 'lucide-react';

declare global {
  interface Window {
    google?: {
      accounts?: {
        id?: {
          initialize: (config: {
            client_id: string;
            callback: (response: { credential?: string }) => void;
            auto_select?: boolean;
            cancel_on_tap_outside?: boolean;
            context?: 'signin' | 'signup' | 'use';
            ux_mode?: 'popup' | 'redirect';
          }) => void;
          renderButton: (
            parent: HTMLElement,
            options: {
              type?: 'standard' | 'icon';
              theme?: 'outline' | 'filled_blue' | 'filled_black';
              size?: 'large' | 'medium' | 'small';
              text?: 'signin_with' | 'signup_with' | 'continue_with' | 'signin';
              shape?: 'rectangular' | 'pill' | 'circle' | 'square';
              logo_alignment?: 'left' | 'center';
              width?: number;
              locale?: string;
            }
          ) => void;
          prompt: () => void;
        };
      };
    };
  }
}

interface VardiyaGoogleAuthCardProps {
  isLight: boolean;
  compact?: boolean;
  onSuccess?: () => void;
  onError?: (message: string) => void;
}

export const VardiyaGoogleAuthCard: React.FC<VardiyaGoogleAuthCardProps> = ({
  isLight,
  compact = false,
  onSuccess,
  onError,
}) => {
  const [authLoading, setAuthLoading] = useState<boolean>(false);
  const [localError, setLocalError] = useState<string>('');
  const [gisReady, setGisReady] = useState<boolean>(false);

  const gisButtonContainerRef = useRef<HTMLDivElement | null>(null);

  const reportError = (msg: string) => {
    setLocalError(msg);
    if (onError) onError(msg);
  };

  const formatFriendlyAuthError = (err: unknown): string => getTurkishAuthErrorMessage(err);

  useEffect(() => {
    if (!GOOGLE_OAUTH_CLIENT_ID) return;

    let cancelled = false;

    const initGis = () => {
      if (cancelled || !window.google?.accounts?.id) return;
      try {
        window.google.accounts.id.initialize({
          client_id: GOOGLE_OAUTH_CLIENT_ID,
          context: 'signin',
          ux_mode: 'popup',
          auto_select: false,
          callback: async (response) => {
            if (!response?.credential) return;
            setAuthLoading(true);
            setLocalError('');
            try {
              await signInWithGoogleIdToken(response.credential);
              if (onSuccess) onSuccess();
            } catch (err) {
              reportError(formatFriendlyAuthError(err));
            } finally {
              setAuthLoading(false);
            }
          },
        });

        if (gisButtonContainerRef.current) {
          gisButtonContainerRef.current.innerHTML = '';
          window.google.accounts.id.renderButton(gisButtonContainerRef.current, {
            type: 'standard',
            theme: isLight ? 'outline' : 'filled_black',
            size: 'large',
            text: 'continue_with',
            shape: 'pill',
            width: 280,
            locale: 'tr',
          });
        }
        setGisReady(true);
      } catch {
        // Fallback to standard Firebase popup button
      }
    };

    if (window.google?.accounts?.id) {
      initGis();
      return () => {
        cancelled = true;
      };
    }

    const existingScript = document.getElementById('google-gsi-client-script') as HTMLScriptElement | null;
    if (existingScript) {
      existingScript.addEventListener('load', initGis);
      return () => {
        cancelled = true;
        existingScript.removeEventListener('load', initGis);
      };
    }

    const script = document.createElement('script');
    script.id = 'google-gsi-client-script';
    script.src = 'https://accounts.google.com/gsi/client?hl=tr';
    script.async = true;
    script.defer = true;
    script.onload = initGis;
    document.head.appendChild(script);

    return () => {
      cancelled = true;
    };
  }, [isLight]);

  const handlePopupLogin = async () => {
    setLocalError('');
    setAuthLoading(true);
    try {
      await signInBureauWithGoogle();
      if (onSuccess) onSuccess();
    } catch (err) {
      reportError(formatFriendlyAuthError(err));
    } finally {
      setAuthLoading(false);
    }
  };

  return (
    <div
      className={`rounded-2xl border transition ${
        compact ? 'p-3.5 space-y-3' : 'p-4 sm:p-5 space-y-3.5'
      } ${
        isLight
          ? 'bg-slate-50/95 border-slate-200 text-slate-800'
          : 'bg-slate-900/90 border-slate-800 text-slate-100'
      }`}
    >
      <div className="flex flex-col items-center text-center space-y-2">
        <div className="relative">
          <div className="w-12 h-12 rounded-2xl overflow-hidden border-2 border-rose-500/60 bg-slate-950 shadow-lg flex items-center justify-center">
            <img
              src="/vardiya112logo.png"
              alt="Vardiya 112"
              className="w-full h-full object-cover"
              onError={(e) => {
                (e.target as HTMLElement).style.display = 'none';
              }}
            />
          </div>
          <span className="absolute -bottom-1 -right-1 w-4.5 h-4.5 rounded-full bg-emerald-500 text-slate-950 flex items-center justify-center shadow">
            <ShieldCheck className="w-3 h-3" />
          </span>
        </div>

        <h3 className="text-sm sm:text-base font-black">Vardiya 112 Giriş</h3>
      </div>

      {localError && (
        <div
          role="alert"
          className={`p-3 rounded-xl border text-[11.5px] font-semibold space-y-2 text-center ${
            isLight
              ? 'bg-rose-50 border-rose-300 text-rose-900'
              : 'bg-rose-500/15 border-rose-500/40 text-rose-200'
          }`}
        >
          <p className="leading-snug">{localError}</p>
          <button
            type="button"
            onClick={() => void handlePopupLogin()}
            disabled={authLoading}
            className="min-h-[44px] w-full px-3 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Tekrar dene</span>
          </button>
        </div>
      )}

      <div className="flex flex-col items-center gap-2">
        <button
          type="button"
          onClick={handlePopupLogin}
          disabled={authLoading}
          className="w-full max-w-xs py-2.5 px-4 rounded-2xl bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-white text-xs font-extrabold flex items-center justify-center gap-2 shadow-lg shadow-rose-950/30 transition cursor-pointer"
        >
          <LogIn className="w-4 h-4 shrink-0" />
          <span>{authLoading ? 'Giriş Yapılıyor...' : 'Google ile Giriş Yap'}</span>
        </button>

        <div
          ref={gisButtonContainerRef}
          className={`min-h-[40px] flex items-center justify-center ${gisReady ? '' : 'hidden'}`}
        />
      </div>
    </div>
  );
};

