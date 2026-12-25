import React, { useEffect, useState } from 'react';
import { Calendar, Copy, ExternalLink, HeartHandshake, RefreshCw } from 'lucide-react';
import type { AppSettings, NoteItem, RefRecord } from '../types';
import {
  CALENDAR_FEED_CHANGED_EVENT,
  CalendarFeedState,
  disableCalendarFeed,
  enableCalendarFeed,
  getCalendarFeedState,
  getCalendarFeedUrl,
  getFamilyStatusUrl,
  getGoogleCalendarSubscribeUrl,
  rotateCalendarFeed,
} from '../services/calendar/calendarFeedService';
import { copyTextToClipboard } from '../services/share/shareService';
import { openExternalSystemUrl } from '../services/platform/platformService';

interface CalendarFeedCardProps {
  settings: AppSettings;
  refHistory: RefRecord[];
  notes: NoteItem[];
  isLight: boolean;
  isSignedIn: boolean;
  onFeedback: (title: string, message: string) => void;
}

function formatUpdatedAt(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const now = new Date();
  const sameDay =
    d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth() && d.getDate() === now.getDate();
  return sameDay ? `bugün ${hh}:${mm}` : `${d.getDate()}.${d.getMonth() + 1} ${hh}:${mm}`;
}

export const CalendarFeedCard: React.FC<CalendarFeedCardProps> = ({
  settings,
  refHistory,
  notes,
  isLight,
  isSignedIn,
  onFeedback,
}) => {
  const [state, setState] = useState<CalendarFeedState>(() => getCalendarFeedState());
  const [busy, setBusy] = useState<null | 'enable' | 'rotate' | 'disable'>(null);
  const [confirmRotate, setConfirmRotate] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const sync = () => setState(getCalendarFeedState());
    window.addEventListener(CALENDAR_FEED_CHANGED_EVENT, sync);
    return () => window.removeEventListener(CALENDAR_FEED_CHANGED_EVENT, sync);
  }, []);

  const cardBoxClass = isLight
    ? 'bg-white border-slate-200/85 shadow-2xs'
    : 'bg-slate-900/55 border-slate-800/85';
  const secondaryBtn = isLight
    ? 'bg-white hover:bg-slate-100 border-slate-300 text-slate-800'
    : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-100';
  const muted = isLight ? 'text-slate-600' : 'text-slate-400';
  const isOn = state.enabled && Boolean(state.token);
  const hasRefs = Boolean(refHistory && refHistory.length > 0);

  const run = async (kind: 'enable' | 'rotate' | 'disable') => {
    if (busy) return;
    setBusy(kind);
    setError('');
    try {
      if (kind === 'enable') {
        await enableCalendarFeed(settings, refHistory, notes);
        onFeedback('Takvim linki hazır', 'Google Takvim\'e eklemek için düğmeye bas.');
      } else if (kind === 'rotate') {
        await rotateCalendarFeed(settings, refHistory, notes);
        setConfirmRotate(false);
        onFeedback('Yeni link oluşturuldu', 'Eski link artık çalışmıyor.');
      } else {
        await disableCalendarFeed();
        onFeedback('Takvim linki kapatıldı', 'Sunucudaki nöbet dosyan silindi.');
      }
      setState(getCalendarFeedState());
    } catch (err: unknown) {
      setError(err instanceof Error && err.message ? err.message : 'İşlem tamamlanamadı. Yeniden dene.');
    } finally {
      setBusy(null);
    }
  };

  const feedUrl = state.token ? getCalendarFeedUrl(state.token) : '';

  return (
    <section>
      <div className="flex items-center justify-between mb-1.5 px-1">
        <h3 className={`text-[13px] font-bold ${isLight ? 'text-slate-600' : 'text-slate-300'}`}>
          Kendini güncelleyen takvim linki
        </h3>
        <span className={`text-[11px] font-semibold ${isOn ? 'text-emerald-600' : muted}`}>
          {isOn ? 'Açık' : 'Kapalı'}
        </span>
      </div>

      <div className={`rounded-2xl border p-4 flex flex-col gap-3.5 ${cardBoxClass}`}>
        <div className="flex items-center gap-3 min-w-0">
          <div
            className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
              isLight ? 'bg-sky-500/12 text-sky-600' : 'bg-sky-500/15 text-sky-400'
            }`}
          >
            <Calendar className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="text-sm font-bold">Nöbetlerin telefon takviminde</div>
            <div className={`text-[13px] leading-snug ${muted}`}>
              Google Takvim bir kez abone olur, değişiklikleri kendisi çeker
            </div>
          </div>
        </div>

        {isSignedIn && !isOn && (
          <p className={`text-[13px] leading-snug ${muted}`}>
            Nöbet ve izin günlerin sunucuda özel bir linkte durur. Linki bilen herkes görebilir; istediğin an kapatırsın.
          </p>
        )}

        {!isSignedIn ? (
          <div className={`text-[13px] ${muted}`}>
            Link için Google hesabınla giriş yapman gerekiyor.
          </div>
        ) : !isOn ? (
          <button
            type="button"
            disabled={Boolean(busy) || !hasRefs}
            onClick={() => void run('enable')}
            className="h-11 px-3 rounded-xl bg-sky-600 hover:bg-sky-500 disabled:opacity-40 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer"
          >
            <Calendar className="w-3.5 h-3.5 shrink-0" />
            <span>{busy === 'enable' ? 'Hazırlanıyor…' : 'Takvim linkimi oluştur'}</span>
          </button>
        ) : (
          <>
            <div
              className={`rounded-xl px-3 py-2 text-[11px] font-mono break-all select-all ${
                isLight ? 'bg-slate-100 text-slate-700' : 'bg-slate-950/60 text-slate-300'
              }`}
            >
              {feedUrl}
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={async () => {
                  const ok = await openExternalSystemUrl(getGoogleCalendarSubscribeUrl(state.token as string));
                  if (!ok) onFeedback('Google Takvim açılamadı', 'Linki kopyalayıp takvimine ekleyebilirsin.');
                }}
                className="h-11 px-3 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold flex items-center justify-center gap-1.5 whitespace-nowrap transition cursor-pointer"
              >
                <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                <span>Google Takvim'e Ekle</span>
              </button>
              <button
                type="button"
                onClick={async () => {
                  const ok = await copyTextToClipboard(feedUrl);
                  onFeedback(
                    ok ? 'Link kopyalandı' : 'Link kopyalanamadı',
                    ok ? 'Takvim uygulamasında "URL\'den ekle" ile kullan.' : 'Linke basılı tutup elle kopyala.'
                  );
                }}
                className={`h-11 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 whitespace-nowrap transition cursor-pointer ${secondaryBtn}`}
              >
                <Copy className="w-3.5 h-3.5 shrink-0" />
                <span>Linki Kopyala</span>
              </button>
            </div>

            <button
              type="button"
              onClick={async () => {
                const ok = await copyTextToClipboard(getFamilyStatusUrl(state.token as string));
                onFeedback(
                  ok ? 'Aile sayfası kopyalandı' : 'Link kopyalanamadı',
                  ok
                    ? 'Bu sayfa şu an nöbette olup olmadığını ve sıradaki nöbetini gösterir. Yalnız güvendiğin kişilerle paylaş.'
                    : 'Bir süre sonra tekrar dene.'
                );
              }}
              className={`h-11 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 whitespace-nowrap transition cursor-pointer ${secondaryBtn}`}
            >
              <HeartHandshake className="w-3.5 h-3.5 shrink-0" />
              <span>Aile Sayfasını Kopyala</span>
            </button>

            <div className={`text-[13px] leading-snug ${muted}`}>
              Bir ay geriye, altı ay ileriye nöbetlerin ve izin günlerin bu linkte.
              {state.lastPublishedAt ? ` Son güncelleme ${formatUpdatedAt(state.lastPublishedAt)}.` : ''}
              {' '}Linki bilen herkes nöbet saatlerini görebilir; başkasıyla paylaşma.
            </div>

            {confirmRotate ? (
              <div
                className={`rounded-xl border p-3 flex flex-col gap-2 ${
                  isLight ? 'border-amber-300 bg-amber-50' : 'border-amber-500/40 bg-amber-500/10'
                }`}
              >
                <div className="text-[11px] font-semibold leading-snug">
                  Eski link çalışmayı bırakır; takvimine yeni linki yeniden eklemen gerekir.
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={Boolean(busy)}
                    onClick={() => void run('rotate')}
                    className="h-10 rounded-xl bg-amber-600 hover:bg-amber-500 disabled:opacity-40 text-white text-xs font-bold cursor-pointer"
                  >
                    {busy === 'rotate' ? 'Yenileniyor…' : 'Yeni Link Oluştur'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmRotate(false)}
                    className={`h-10 rounded-xl border text-xs font-bold cursor-pointer ${secondaryBtn}`}
                  >
                    Vazgeç
                  </button>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={Boolean(busy)}
                  onClick={() => setConfirmRotate(true)}
                  className={`h-10 px-3 rounded-xl border text-[11px] font-bold flex items-center justify-center gap-1.5 whitespace-nowrap transition cursor-pointer ${secondaryBtn}`}
                >
                  <RefreshCw className="w-3.5 h-3.5 shrink-0" />
                  <span>Linki Yenile</span>
                </button>
                <button
                  type="button"
                  disabled={Boolean(busy)}
                  onClick={() => void run('disable')}
                  className={`h-10 px-3 rounded-xl border text-[11px] font-bold whitespace-nowrap transition cursor-pointer ${
                    isLight
                      ? 'bg-white hover:bg-rose-50 border-rose-300 text-rose-700'
                      : 'bg-slate-800 hover:bg-rose-500/15 border-rose-500/40 text-rose-300'
                  }`}
                >
                  {busy === 'disable' ? 'Kapatılıyor…' : 'Linki Kapat'}
                </button>
              </div>
            )}
          </>
        )}
        {error && (
          <p
            role="alert"
            className={`rounded-xl border px-3 py-2.5 text-[13px] leading-snug ${
              isLight ? 'bg-rose-50 border-rose-300 text-rose-900' : 'bg-rose-500/10 border-rose-500/40 text-rose-100'
            }`}
          >
            {error}
          </p>
        )}
      </div>
    </section>
  );
};
