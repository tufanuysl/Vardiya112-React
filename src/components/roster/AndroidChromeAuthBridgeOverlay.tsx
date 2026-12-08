import React, { useEffect, useState } from 'react';
import { User } from 'firebase/auth';
import {
  getLastGoogleIdToken,
  getTurkishAuthErrorMessage,
  signInBureauWithGoogle,
} from '../../firebase';

export interface AndroidChromeAuthBridgeOverlayProps {
  isOpen: boolean;
  currentUser: User | null;
  onClose: () => void;
}

export const AndroidChromeAuthBridgeOverlay: React.FC<AndroidChromeAuthBridgeOverlayProps> = ({
  isOpen,
  currentUser,
  onClose,
}) => {
  const [androidBridgeToken, setAndroidBridgeToken] = useState<string>(
    () => getLastGoogleIdToken() || ''
  );
  const [androidBridgeCopied, setAndroidBridgeCopied] = useState<boolean>(false);
  const [androidBridgeBusy, setAndroidBridgeBusy] = useState<boolean>(false);
  const [androidBridgeError, setAndroidBridgeError] = useState<string>('');

  useEffect(() => {
    const tok = getLastGoogleIdToken();
    if (tok) setAndroidBridgeToken(tok);
  }, [currentUser]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[90] bg-slate-950/95 backdrop-blur-md flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-3xl border border-emerald-500/40 bg-slate-900 text-white shadow-2xl p-5 space-y-4">
        <div className="flex items-center gap-3">
          <img
            src="/vardiya112logo.png"
            alt="Vardiya 112"
            className="w-12 h-12 rounded-2xl border border-rose-500/50 object-cover shrink-0"
          />
          <div>
            <div className="text-[10px] font-black uppercase tracking-wider text-emerald-400">
              VARDİYA 112 · ANDROID APK GİRİŞ KÖPRÜSÜ
            </div>
            <h2 className="text-base font-black">Chrome Üzerinden APK Giriş Kodu Al</h2>
          </div>
        </div>

        <p className="text-xs text-slate-300 leading-relaxed">
          Android APK içindeki WebView Google açılır penceresini engellediğinde, burada Chrome
          ile giriş yapıp oluşturulan tek seferlik <strong>Vardiya 112 Giriş Anahtarını</strong>{' '}
          kopyalayarak uygulamadaki alana yapıştırabilirsiniz.
        </p>

        {androidBridgeError && (
          <div
            role="alert"
            className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-200 text-xs font-semibold space-y-2"
          >
            <div>{androidBridgeError}</div>
            <button
              type="button"
              disabled={androidBridgeBusy}
              onClick={async () => {
                setAndroidBridgeBusy(true);
                setAndroidBridgeError('');
                try {
                  await signInBureauWithGoogle();
                  const tok = getLastGoogleIdToken();
                  if (tok) {
                    setAndroidBridgeToken(tok);
                  } else {
                    setAndroidBridgeError(
                      'Giriş doğrulama anahtarı alınamadı. "Tekrar dene" düğmesine basıp hesabınızı yeniden seçin.'
                    );
                  }
                } catch (err) {
                  setAndroidBridgeError(getTurkishAuthErrorMessage(err));
                } finally {
                  setAndroidBridgeBusy(false);
                }
              }}
              className="w-full min-h-[44px] py-2 px-3 rounded-lg bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-white text-xs font-extrabold transition cursor-pointer"
            >
              Tekrar dene
            </button>
          </div>
        )}

        <button
          type="button"
          disabled={androidBridgeBusy}
          onClick={async () => {
            setAndroidBridgeBusy(true);
            setAndroidBridgeError('');
            try {
              await signInBureauWithGoogle();
              const tok = getLastGoogleIdToken();
              if (tok) {
                setAndroidBridgeToken(tok);
              } else {
                setAndroidBridgeError(
                  'Giriş doğrulama anahtarı alınamadı. "Tekrar dene" düğmesine basıp hesabınızı yeniden seçin.'
                );
              }
            } catch (err) {
              setAndroidBridgeError(getTurkishAuthErrorMessage(err));
            } finally {
              setAndroidBridgeBusy(false);
            }
          }}
          className="w-full py-2.5 px-4 rounded-2xl bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-white text-xs font-extrabold transition cursor-pointer"
        >
          {androidBridgeBusy
            ? 'Google Hesabı Doğrulanıyor...'
            : '1. Vardiya 112 — Google ile Giriş Yap'}
        </button>

        {androidBridgeToken && (
          <div className="p-3 rounded-2xl bg-emerald-950/50 border border-emerald-500/40 space-y-2">
            <div className="text-[11px] font-extrabold text-emerald-300">
              ✅ Giriş Kodu Hazır ({currentUser?.email || 'Doğrulandı'})
            </div>
            <textarea
              readOnly
              rows={3}
              value={androidBridgeToken}
              className="w-full p-2 rounded-xl bg-slate-950 border border-slate-800 text-[10px] font-mono text-emerald-200 outline-none"
            />
            <button
              type="button"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(androidBridgeToken);
                  setAndroidBridgeCopied(true);
                  setTimeout(() => setAndroidBridgeCopied(false), 3000);
                } catch {
                  // ignore
                }
              }}
              className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black transition cursor-pointer"
            >
              {androidBridgeCopied
                ? '✓ Kopyalandı! Şimdi Vardiya 112 APK Uygulamasına Dönün'
                : '2. Giriş Kodunu Kopyala (APK İçine Yapıştırın)'}
            </button>
          </div>
        )}

        <button
          type="button"
          onClick={() => {
            onClose();
            try {
              const cleanUrl = window.location.pathname;
              window.history.replaceState({}, '', cleanUrl);
            } catch {
              // ignore
            }
          }}
          className="w-full py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold transition cursor-pointer"
        >
          Web Uygulamasına Geç
        </button>
      </div>
    </div>
  );
};
