import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import {
  GoogleAuthProvider,
  browserPopupRedirectResolver,
  getRedirectResult,
  signInWithPopup,
  signInWithRedirect,
  signOut,
} from 'firebase/auth';
import { CheckCircle2, ShieldCheck, XCircle } from 'lucide-react';
import { auth, getTurkishAuthErrorMessage, googleProvider } from './firebase';
import './index.css';

const NONCE_RE = /^[a-f0-9]{64}$/i;
const DESKTOP_AUTH_CALLBACK_URL = '/__desktop-auth-callback';

async function postDesktopAuthResult(
  payload: Record<string, unknown>
): Promise<{ ok: boolean; error?: string }> {
  const resp = await fetch(DESKTOP_AUTH_CALLBACK_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Vardiya-Desktop-Auth': '1',
    },
    body: JSON.stringify(payload),
  });
  const data = (await resp.json().catch(() => ({}))) as { ok?: boolean; error?: string };
  return {
    ok: resp.ok && data.ok === true,
    error: data.error,
  };
}

const DesktopBrowserAuthPage: React.FC = () => {
  const nonce = useMemo(() => {
    if (typeof window === 'undefined') return '';
    const raw = new URLSearchParams(window.location.search).get('nonce') || '';
    const clean = raw.trim().toLowerCase();
    return NONCE_RE.test(clean) ? clean : '';
  }, []);

  const [phase, setPhase] = useState<'ready' | 'busy' | 'done' | 'cancelled'>('ready');
  const [statusText, setStatusText] = useState<string>(
    'Masaüstü uygulamasında güvenli yönetici girişi için aşağıdaki düğmeye tıklayarak Google hesabınızı seçin.'
  );
  const [errorText, setErrorText] = useState<string>(
    nonce ? '' : 'Geçersiz veya süresi dolmuş oturum bağlantısı. Masaüstü uygulamasından tekrar deneyin.'
  );

  const deliverCredentials = useCallback(
    async (idToken: string, accessToken: string) => {
      setStatusText('Kimlik doğrulandı, Vardiya 112 masaüstü uygulamasına aktarılıyor...');
      const posted = await postDesktopAuthResult({ nonce, idToken, accessToken });
      // Keep browser tab free of leftover Firebase sessions after handoff
      await signOut(auth).catch(() => {});

      if (!posted.ok) {
        setErrorText(
          posted.error ||
            'Oturum bilgisi masaüstü uygulamasına aktarılamadı. Uygulamadan yeniden giriş başlatın.'
        );
        setPhase('ready');
        return;
      }

      setPhase('done');
      setStatusText(
        'Giriş başarıyla tamamlandı ve Vardiya 112 masaüstü uygulamasına aktarıldı. Bu tarayıcı sekmesini kapatabilirsiniz.'
      );
      window.setTimeout(() => {
        try {
          window.close();
        } catch {
          // Browsers may keep tabs opened externally open; user sees the success card
        }
      }, 900);
    },
    [nonce]
  );

  // Recover seamlessly if the browser used redirect fallback
  useEffect(() => {
    if (!nonce) return;
    let active = true;
    void (async () => {
      try {
        const redirectResult = await getRedirectResult(auth, browserPopupRedirectResolver);
        if (!active || !redirectResult) return;
        const cred = GoogleAuthProvider.credentialFromResult(redirectResult);
        const idToken = cred?.idToken || '';
        const accessToken = cred?.accessToken || '';
        if (idToken || accessToken) {
          setPhase('busy');
          await deliverCredentials(idToken, accessToken);
        }
      } catch (err: unknown) {
        if (!active) return;
        setErrorText(getTurkishAuthErrorMessage(err));
        setPhase('ready');
      }
    })();
    return () => {
      active = false;
    };
  }, [nonce, deliverCredentials]);

  const handleStartGoogleSignIn = useCallback(async () => {
    if (!nonce || phase === 'busy' || phase === 'done') return;
    setPhase('busy');
    setErrorText('');
    setStatusText('Google hesap seçim penceresi açılıyor...');

    try {
      const result = await signInWithPopup(auth, googleProvider, browserPopupRedirectResolver);
      const cred = GoogleAuthProvider.credentialFromResult(result);
      const idToken = cred?.idToken || '';
      const accessToken = cred?.accessToken || '';

      if (!idToken && !accessToken) {
        setErrorText('Google kimlik doğrulama bilgisi alınamadı. Lütfen tekrar deneyin.');
        setPhase('ready');
        return;
      }

      await deliverCredentials(idToken, accessToken);
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/popup-blocked') {
        setStatusText('Açılır pencere engellendi, yönlendirme ile devam ediliyor...');
        try {
          await signInWithRedirect(auth, googleProvider, browserPopupRedirectResolver);
          return;
        } catch (redirectErr: unknown) {
          setErrorText(getTurkishAuthErrorMessage(redirectErr));
          setPhase('ready');
          return;
        }
      }
      setErrorText(getTurkishAuthErrorMessage(err));
      setPhase('ready');
    }
  }, [nonce, phase, deliverCredentials]);

  const handleCancel = useCallback(async () => {
    if (nonce && phase !== 'done') {
      await postDesktopAuthResult({ nonce, cancelled: true }).catch(() => {});
    }
    setPhase('cancelled');
    setStatusText('Giriş işlemi iptal edildi. Bu sekmeyi kapatıp masaüstü uygulamasına dönebilirsiniz.');
  }, [nonce, phase]);

  return (
    <div className="min-h-screen bg-[#070709] text-zinc-100 flex items-center justify-center p-6">
      <div className="w-full max-w-md rounded-3xl border border-white/10 bg-[#111218] p-7 shadow-2xl text-center space-y-5">
        <div className="w-14 h-14 mx-auto rounded-2xl overflow-hidden border-2 border-red-500/60 bg-zinc-950 flex items-center justify-center shadow-lg">
          <img
            src="/vardiya112logo.png"
            alt="Vardiya 112"
            className="w-full h-full object-cover"
          />
        </div>

        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-widest text-red-400">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Vardiya 112 · Masaüstü Yönetici Girişi</span>
          </div>
          <h1 className="text-lg font-black tracking-tight text-white">
            {phase === 'done'
              ? 'Oturum Başarıyla Açıldı'
              : phase === 'cancelled'
              ? 'Giriş İptal Edildi'
              : 'Google Hesabı ile Devam Et'}
          </h1>
          <p className="text-xs leading-relaxed text-zinc-400">{statusText}</p>
        </div>

        {phase === 'busy' && (
          <div className="flex justify-center py-2">
            <div className="w-8 h-8 rounded-full border-2 border-red-500/30 border-t-red-500 animate-spin" />
          </div>
        )}

        {phase === 'done' && (
          <div className="flex flex-col items-center gap-2 py-2 text-emerald-400">
            <CheckCircle2 className="w-11 h-11" />
            <span className="text-xs font-bold">Masaüstü uygulamasına dönebilirsiniz</span>
          </div>
        )}

        {phase === 'cancelled' && (
          <div className="flex flex-col items-center gap-2 py-2 text-zinc-400">
            <XCircle className="w-10 h-10" />
          </div>
        )}

        {errorText && (
          <div
            role="alert"
            className="p-3 rounded-xl border border-red-500/35 bg-red-950/40 text-red-200 text-xs font-medium text-left"
          >
            {errorText}
          </div>
        )}

        {nonce && phase === 'ready' && (
          <div className="space-y-2.5 pt-1">
            <button
              type="button"
              onClick={() => void handleStartGoogleSignIn()}
              className="w-full min-h-[46px] px-4 rounded-xl bg-gradient-to-b from-[#e42431] to-[#b5121d] hover:from-[#ef2b38] hover:to-[#c81522] text-white text-sm font-extrabold shadow-lg transition-all cursor-pointer"
            >
              Google Hesabı Seç ve Giriş Yap
            </button>
            <button
              type="button"
              onClick={() => void handleCancel()}
              className="w-full min-h-[40px] px-4 rounded-xl border border-white/10 bg-white/5 hover:bg-white/10 text-zinc-300 text-xs font-bold transition-colors cursor-pointer"
            >
              İptal Et
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

const rootEl = document.getElementById('root');
if (rootEl) {
  createRoot(rootEl).render(<DesktopBrowserAuthPage />);
}
