import React, { useEffect, useState } from 'react';
import { Clock, Loader2, ShieldAlert, WifiOff } from 'lucide-react';
import { ensureAccessRequest, watchMyAccessRequest, type AccessRequestStatus } from '../services/accessApproval';
import { Btn, Card } from './admin/ui';

interface AccessPendingCardProps {
  uid: string;
  name: string;
  accountLabel: string;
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
export const AccessPendingCard: React.FC<AccessPendingCardProps> = ({ uid, name, accountLabel, onRetry, onSignOut }) => {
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
  return (
    <div className="flex flex-col gap-5">
      <div role="status" className="flex flex-col items-start gap-1">
        <Icon
          className={`w-9 h-9 mb-2 ${state === 'REJECTED' ? 'text-ya-red' : 'text-ya-ink'} ${state === 'SENDING' ? 'motion-safe:animate-spin' : ''}`}
          aria-hidden="true"
        />
        <h1 className="text-2xl font-extrabold tracking-[-0.02em] leading-tight">{title}</h1>
        <p className="text-base leading-relaxed text-ya-sub">{text}</p>
      </div>
      <Card className="px-4 py-3">
        <div className="text-[15px] font-semibold truncate">{name}</div>
        <div className="text-sm text-ya-sub truncate">{accountLabel}</div>
      </Card>
      <div className="flex gap-2.5">
        <Btn className="flex-1" onClick={onSignOut}>
          Çıkış yap
        </Btn>
        <Btn
          className="flex-1"
          onClick={() => {
            setAttempt((n) => n + 1);
            onRetry();
          }}
        >
          Yeniden dene
        </Btn>
      </div>
    </div>
  );
};
