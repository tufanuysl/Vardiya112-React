import React, { useEffect, useState } from 'react';
import { Clock, Loader2, LogOut, RefreshCw, ShieldAlert, WifiOff } from 'lucide-react';
import { ensureAccessRequest, watchMyAccessRequest, type AccessRequestStatus } from '../services/accessApproval';

interface AccessPendingCardProps {
  uid: string;
  name: string;
  accountLabel: string;
  isLight: boolean;
  onRetry: () => void;
  onSignOut: () => void;
}

const CONTENT = {
  SENDING: { icon: Loader2, title: 'Onay isteniyor', text: 'Talebin yöneticine gönderiliyor.' },
  PENDING: { icon: Clock, title: 'Hesabın onay bekliyor', text: 'Yöneticin onaylayınca çizelgen kendiliğinden açılır.' },
  REJECTED: { icon: ShieldAlert, title: 'Hesabın onaylı değil', text: 'Kurum yöneticinle görüş. Bir yanlışlık varsa talebini yeniden açabilir.' },
  FAILED: { icon: WifiOff, title: 'Talep gönderilemedi', text: 'İnternetini kontrol edip yeniden dene.' },
};

/** Çizelge yalnız onaylı hesaplara açıkken onaysız kişinin gördüğü bekleme kartı; talebi de kendisi açar. */
export const AccessPendingCard: React.FC<AccessPendingCardProps> = ({ uid, name, accountLabel, isLight, onRetry, onSignOut }) => {
  const [state, setState] = useState<AccessRequestStatus | 'SENDING' | 'FAILED'>('SENDING');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    let stop = () => {};
    setState('SENDING');
    void ensureAccessRequest(name).then((result) => {
      if (!active) return;
      setState(result?.status ?? 'FAILED');
      if (result) stop = watchMyAccessRequest(uid, setState);
    });
    return () => {
      active = false;
      stop();
    };
  }, [uid, name, attempt]);

  const { icon: Icon, title, text } = CONTENT[state];
  const button = `min-h-11 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition ${
    isLight ? 'bg-zinc-100 hover:bg-zinc-200 border-zinc-300 text-zinc-800' : 'bg-white/[0.06] hover:bg-white/[0.12] border-white/10 text-zinc-100'
  }`;

  return (
    <div className="p-5 sm:p-6 space-y-5 text-center">
      <div role="status" className="space-y-2.5">
        <Icon
          className={`w-8 h-8 mx-auto text-red-500 ${state === 'SENDING' ? 'motion-safe:animate-spin' : ''}`}
          aria-hidden="true"
        />
        <h1 className={`text-base font-black tracking-tight ${isLight ? 'text-zinc-900' : 'text-white'}`}>{title}</h1>
        <p className={`text-[13px] leading-relaxed ${isLight ? 'text-zinc-600' : 'text-zinc-300'}`}>{text}</p>
      </div>
      <div
        className={`rounded-xl border px-3.5 py-3 text-left ${
          isLight ? 'bg-zinc-50 border-zinc-200' : 'bg-white/[0.04] border-white/[0.09]'
        }`}
      >
        <div className="text-[13px] font-bold truncate">{name}</div>
        <div className={`text-xs truncate ${isLight ? 'text-zinc-600' : 'text-zinc-400'}`}>{accountLabel}</div>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          className={button}
          onClick={() => {
            setAttempt((n) => n + 1);
            onRetry();
          }}
        >
          <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
          Yeniden dene
        </button>
        <button type="button" className={button} onClick={onSignOut}>
          <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
          Çıkış yap
        </button>
      </div>
    </div>
  );
};
