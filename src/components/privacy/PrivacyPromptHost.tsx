import React, { useCallback, useEffect, useRef, useState } from 'react';
import { CalendarPlus, MapPin } from 'lucide-react';
import { setPrivacyPromptHost, type PrivacyPromptKind } from '../../services/privacy/privacyPrompts';

interface PromptText {
  title: string;
  lines: string[];
  confirm: string;
}

const PROMPTS: Record<PrivacyPromptKind, PromptText> = {
  location: {
    title: 'Konumunu kullanalım mı?',
    lines: [
      'Bulunduğun ili bulmak, hava durumunu ve gün doğumunu göstermek, istersen iş yerine uzaklığını hesaplamak için kullanılır.',
      'Konumun yalnız düğmeye bastığında, bir kez okunur. Sunucuya gönderilmez ve arka planda izlenmez.',
      'İznini istediğin an Ayarlar > Gizlilik ve KVKK sayfasından geri alabilirsin. Vazgeçersen ilini listeden seçersin.',
    ],
    confirm: 'İzin veriyorum',
  },
  'location-permission': {
    title: 'Konum izni kapalı',
    lines: ['Açılacak sayfada İzinler > Konum’dan "Uygulamayı kullanırken" seçeneğini işaretle, sonra geri dön. Kaldığın yerden devam eder.'],
    confirm: 'İzin sayfasını aç',
  },
  'location-off': {
    title: 'Telefonunun konumu kapalı',
    lines: ['İlini bulabilmek için telefonun konumunun açık olması gerekiyor. Açılacak sayfada Konum’u açıp geri dön; işin bitince yeniden kapatabilirsin.'],
    confirm: 'Konum ayarını aç',
  },
  calendar: {
    title: 'Telefon takvimine eklensin mi?',
    lines: [
      'Nöbetlerin telefonunda ayrı bir "Vardiya 112 nöbetlerim" takvimine yazılır. Öteki etkinliklerin okunmaz ve değiştirilmez.',
      'Takvimin sunucuya gönderilmez. Eklenenleri istediğin zaman Ayarlar > Telefon takvimine ekle sayfasından silebilirsin.',
    ],
    confirm: 'Takvime ekle',
  },
};

/** Kişisel veri kullanılmadan önce çıkan açıklama penceresi. Uygulamada bir kez çizilir. */
export const PrivacyPromptHost: React.FC<{ isLight: boolean }> = ({ isLight }) => {
  const [kind, setKind] = useState<PrivacyPromptKind | null>(null);
  const answer = useRef<((granted: boolean) => void) | null>(null);

  const close = useCallback((granted: boolean) => {
    answer.current?.(granted);
    answer.current = null;
    setKind(null);
  }, []);

  useEffect(() => {
    setPrivacyPromptHost((next) => {
      answer.current?.(false);
      return new Promise<boolean>((resolve) => {
        answer.current = resolve;
        setKind(next);
      });
    });
    return () => setPrivacyPromptHost(null);
  }, []);

  useEffect(() => {
    if (!kind) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [kind, close]);

  if (!kind) return null;
  const { title, lines, confirm } = PROMPTS[kind];
  const Icon = kind === 'calendar' ? CalendarPlus : MapPin;
  return (
    <div
      className="fixed inset-0 z-[120] bg-black/60 flex items-end sm:items-center justify-center p-3 animate-fade-in"
      onClick={() => close(false)}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="privacy-prompt-title"
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-md rounded-3xl border p-5 shadow-2xl ${
          isLight ? 'bg-white border-slate-200 text-slate-900' : 'bg-slate-900 border-slate-700 text-white'
        }`}
        style={{ marginBottom: 'env(safe-area-inset-bottom)' }}
      >
        <Icon className={`w-6 h-6 ${isLight ? 'text-sky-700' : 'text-sky-300'}`} aria-hidden="true" />
        <h2 id="privacy-prompt-title" className="mt-3 text-lg font-extrabold leading-snug">
          {title}
        </h2>
        <div className={`mt-2 space-y-2 text-sm leading-relaxed ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>
          {lines.map((line) => (
            <p key={line}>{line}</p>
          ))}
        </div>
        <div className="mt-5 grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => close(false)}
            className={`min-h-[48px] rounded-2xl border text-sm font-bold cursor-pointer ${
              isLight ? 'bg-white border-slate-300 text-slate-800' : 'bg-slate-800 border-slate-600 text-white'
            }`}
          >
            Vazgeç
          </button>
          <button
            type="button"
            autoFocus
            onClick={() => close(true)}
            className="min-h-[48px] rounded-2xl bg-sky-700 hover:bg-sky-600 text-white text-sm font-bold cursor-pointer"
          >
            {confirm}
          </button>
        </div>
      </div>
    </div>
  );
};
