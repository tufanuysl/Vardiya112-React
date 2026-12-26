import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeftRight, Check, Loader2, Plus, X } from 'lucide-react';
import { ListSkeleton } from './AppSkeletonScreen';
import type { AppSettings, NoteItem, RefRecord } from '../types';
import { groupLabelOf, querySingleDayForGroup, toISODate } from '../shiftEngine';
import {
  SwapBoardError,
  SwapOffer,
  SwapOfferShiftType,
  createSwapOffer,
  deleteSwapOffer,
  reopenSwapOffer,
  subscribeToSwapOffers,
  takeSwapOffer,
} from '../services/swapBoardService';
import { ensureAccessRequest, type AccessRequestStatus } from '../services/accessApproval';
import { OpenShiftsSection } from './OpenShiftsSection';
import { SwapFinderSection } from './SwapFinderSection';
import { AvailabilitySection } from './AvailabilitySection';

interface SwapBoardSheetProps {
  unitId: string | null;
  currentUid: string | null;
  /** Hesap çizelgedeki bir kişiye bağlı mı? `null`: henüz okunmadı. */
  verified: boolean | null;
  workerName: string;
  /** Yalnız ana yöneticide: kendi kaydını bağlar. Bağlanınca `verified` kendiliğinden değişir. */
  onLinkSelf?: () => Promise<void>;
  settings: AppSettings;
  refHistory: RefRecord[];
  notes: NoteItem[];
  isLight: boolean;
  onClose: () => void;
  /** Talip olunca mevcut Nöbet Değişimi formunu doldurulmuş olarak açar. */
  onStartSwapForm: (offer: SwapOffer) => void;
  /** Takas bulucudan seçilen kişiyle Nöbet Değişimi formunu açar. */
  onStartSwapWith?: (giveDate: string, person: string, takeDate: string, takeShiftType: 'GUNDUZ' | 'AKSAM') => void;
}

const TR_DAYS = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'];
const TR_MONTHS = [
  'Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran',
  'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık',
];

function readableDate(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(y, m - 1, d, 12);
  return `${d} ${TR_MONTHS[m - 1]} ${TR_DAYS[dt.getDay()]}`;
}

const SHIFT_LABEL: Record<SwapOfferShiftType, string> = {
  GUNDUZ: 'Sabah',
  AKSAM: 'Gece',
  '24': '24 Sa',
};

function shiftChipClass(t: SwapOfferShiftType, isLight: boolean): string {
  if (t === 'AKSAM') {
    return isLight
      ? 'bg-indigo-50 border-indigo-300 text-indigo-950'
      : 'bg-indigo-500/35 border-indigo-400 text-white';
  }
  if (t === '24') {
    return isLight
      ? 'bg-orange-50 border-orange-300 text-orange-950'
      : 'bg-orange-500/30 border-orange-400 text-white';
  }
  return isLight
    ? 'bg-amber-50 border-amber-300 text-amber-950'
    : 'bg-amber-500/30 border-amber-400 text-white';
}

export const SwapBoardSheet: React.FC<SwapBoardSheetProps> = ({
  unitId,
  currentUid,
  verified,
  workerName,
  onLinkSelf,
  settings,
  refHistory,
  notes,
  isLight,
  onClose,
  onStartSwapForm,
  onStartSwapWith,
}) => {
  const todayISO = toISODate(new Date());
  const [offers, setOffers] = useState<SwapOffer[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  /** Pano hiç okunamadı: ilan düğmeleri çizilmez, yalnız nedeni yazılır. */
  const [blocked, setBlocked] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [composing, setComposing] = useState(false);
  const [pickedDate, setPickedDate] = useState<string>('');
  const [noteText, setNoteText] = useState('');

  const [requestStatus, setRequestStatus] = useState<AccessRequestStatus | null>(null);

  // Onaysız kişinin talebi buradan da açılır; ana yönetici kendi kaydını kendisi bağlar.
  useEffect(() => {
    if (verified !== false || onLinkSelf) return;
    let active = true;
    void ensureAccessRequest(workerName).then((result) => active && setRequestStatus(result?.status ?? null));
    return () => {
      active = false;
    };
  }, [verified, onLinkSelf, workerName]);

  useEffect(() => {
    if (!unitId || !verified) {
      setLoading(Boolean(unitId) && verified === null);
      return undefined;
    }
    setLoading(true);
    const unsub = subscribeToSwapOffers(
      unitId,
      todayISO,
      (list) => {
        setOffers(list);
        setLoading(false);
        setBlocked(false);
        setError(null);
      },
      (err: SwapBoardError) => {
        setLoading(false);
        setBlocked(true);
        setError(err.message);
      }
    );
    return unsub;
  }, [unitId, todayISO, verified]);

  // Önümüzdeki 30 günde kendi nöbetlerim (izinli günler hariç)
  const myUpcomingShifts = useMemo(() => {
    const list: Array<{ iso: string; shiftType: SwapOfferShiftType }> = [];
    if (!refHistory || refHistory.length === 0) return list;
    const now = new Date();
    for (let i = 0; i <= 30; i++) {
      const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i, 12);
      const iso = toISODate(day);
      const onLeave = notes.some((n) => n.date === iso && n.type === 'İzin / Rapor' && !n.swapMyPerson);
      if (onLeave) continue;
      const info = querySingleDayForGroup(iso, null, settings, refHistory, notes);
      if (!info.dayShift && !info.nightShift) continue;
      const shiftType: SwapOfferShiftType =
        settings.is24HourSystem || (info.dayShift && info.nightShift)
          ? '24'
          : info.dayShift
          ? 'GUNDUZ'
          : 'AKSAM';
      list.push({ iso, shiftType });
    }
    return list;
  }, [settings, refHistory, notes]);

  const myPostedDates = useMemo(
    () => new Set(offers.filter((o) => o.ownerUid === currentUid).map((o) => o.date)),
    [offers, currentUid]
  );
  const postable = myUpcomingShifts.filter((s) => !myPostedDates.has(s.iso));

  const runAction = async (id: string, action: () => Promise<void>) => {
    if (busyId) return;
    setBusyId(id);
    try {
      await action();
      setError(null);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'İşlem tamamlanamadı.');
    } finally {
      setBusyId(null);
    }
  };

  const groupName = (idx: number) => groupLabelOf(settings, idx);

  const panelClass = isLight ? 'bg-white text-slate-900' : 'bg-slate-950 text-white';
  const muted = isLight ? 'text-slate-600' : 'text-slate-400';
  const rowClass = isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-900/70 border-slate-800';
  const secondaryBtn = isLight
    ? 'bg-white hover:bg-slate-100 border-slate-300 text-slate-800'
    : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-100';

  return (
    <div
      className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center bg-black/55"
      role="dialog"
      aria-modal="true"
      aria-label="Nöbet takas panosu"
      onClick={onClose}
    >
      <div
        className={`w-full sm:max-w-md max-h-[88vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl p-4 pb-6 flex flex-col gap-3 ${panelClass}`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <ArrowLeftRight className="w-4 h-4 text-rose-500 shrink-0" />
            <span className="text-base font-extrabold">Nöbet takas panosu</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Kapat"
            className={`w-11 h-11 rounded-xl flex items-center justify-center cursor-pointer ${muted}`}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <p className={`text-[13px] leading-snug ${muted}`}>
          Devretmek istediğin nöbeti ilan et, kurumundan biri talip olsun. Asıl değişim her zamanki
          Nöbet Değişimi dilekçesi ve onaylarla yapılır.
        </p>

        {!unitId ? (
          <div className={`rounded-2xl border p-4 text-xs ${rowClass}`}>
            Takas panosu kurum hesabıyla çalışır. Önce bir kuruma bağlanman gerekiyor.
          </div>
        ) : verified === false ? (
          <div className={`rounded-2xl border p-4 flex flex-col gap-3 ${rowClass}`} role="status">
            <div>
              <p className="text-sm font-bold">
                {onLinkSelf
                  ? `Çizelgedeki kaydın: ${workerName}`
                  : requestStatus === 'REJECTED'
                  ? 'Hesabın onaylı değil'
                  : 'Hesabın onay bekliyor'}
              </p>
              <p className={`mt-1 text-[13px] leading-snug ${muted}`}>
                {onLinkSelf
                  ? 'İlan verebilmek için hesabını bu kayda bir kez bağla.'
                  : requestStatus === 'REJECTED'
                  ? 'Kurum yöneticinle görüş. Bir yanlışlık varsa talebini yeniden açabilir.'
                  : requestStatus === 'PENDING'
                  ? 'Talebin yöneticinde. Onaylayınca pano kendiliğinden açılır.'
                  : 'Yöneticin hesabını onaylayınca pano açılır.'}
              </p>
            </div>
            {error && <p role="alert" className={`text-[13px] font-semibold ${isLight ? 'text-rose-700' : 'text-rose-300'}`}>{error}</p>}
            {onLinkSelf && (
              <button
                type="button"
                disabled={busyId === 'link'}
                onClick={() => void runAction('link', onLinkSelf)}
                className="min-h-11 rounded-xl bg-emerald-700 hover:bg-emerald-600 disabled:opacity-50 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {busyId === 'link' ? (
                  <Loader2 className="w-4 h-4 motion-safe:animate-spin" aria-hidden="true" />
                ) : (
                  <Check className="w-4 h-4" aria-hidden="true" />
                )}
                Hesabımı bağla
              </button>
            )}
          </div>
        ) : (
          <>
            {error && (
              <div
                role="alert"
                className={`rounded-xl border px-3.5 py-3 text-[13px] font-semibold leading-snug ${
                  isLight
                    ? 'border-rose-300 bg-rose-50 text-rose-800'
                    : 'border-rose-500/40 bg-rose-500/10 text-rose-200'
                }`}
              >
                {error}
              </div>
            )}

            {!blocked && unitId && <OpenShiftsSection unitId={unitId} currentUid={currentUid} isLight={isLight} />}

            {!blocked && unitId && (
              <AvailabilitySection
                unitId={unitId}
                currentUid={currentUid}
                settings={settings}
                refHistory={refHistory}
                notes={notes}
                isLight={isLight}
              />
            )}

            {blocked ? null : loading ? (
              <ListSkeleton label="İlanlar yükleniyor" />
            ) : offers.length === 0 ? (
              <div className={`rounded-2xl border p-4 text-[13px] text-center ${rowClass} ${muted}`}>
                Şu an açık ilan yok.
              </div>
            ) : (
              <ul className="flex flex-col gap-2">
                {offers.map((o) => {
                  const mine = o.ownerUid === currentUid;
                  const takenByMe = o.status === 'TAKEN' && o.takerUid === currentUid;
                  const busy = busyId === o.id;
                  return (
                    <li key={o.id} className={`rounded-2xl border p-3 flex flex-col gap-2 ${rowClass}`}>
                      <div className="flex items-center gap-2.5">
                        <span
                          className={`min-w-[52px] h-8 px-2 rounded-lg border text-[11px] font-extrabold flex items-center justify-center ${shiftChipClass(
                            o.shiftType,
                            isLight
                          )}`}
                        >
                          {SHIFT_LABEL[o.shiftType]}
                        </span>
                        <div className="flex-1 min-w-0">
                          <div className="text-[13px] font-extrabold truncate">{readableDate(o.date)}</div>
                          <div className={`text-xs truncate ${muted}`}>
                            {mine ? 'Senin ilanın' : `${o.ownerName} · ${groupName(o.groupIdx)}`}
                          </div>
                        </div>
                        {!mine && o.status === 'OPEN' && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              void runAction(o.id, async () => {
                                await takeSwapOffer(o.unitId, o.id);
                                onStartSwapForm(o);
                              })
                            }
                            className="min-h-[40px] px-3 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-40 text-white text-xs font-extrabold whitespace-nowrap cursor-pointer"
                          >
                            {busy ? '…' : 'Talip ol'}
                          </button>
                        )}
                        {!mine && o.status === 'TAKEN' && !takenByMe && (
                          <span className={`text-xs font-semibold whitespace-nowrap ${muted}`}>Talibi var</span>
                        )}
                      </div>

                      {o.note && <div className={`text-xs leading-snug ${muted}`}>“{o.note}”</div>}

                      {mine && (
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-semibold">
                            {o.status === 'TAKEN'
                              ? `${o.takerName} (${groupName(o.takerGroupIdx)}) talip oldu`
                              : 'Talip bekleniyor'}
                          </span>
                          <div className="flex gap-1.5">
                            {o.status === 'TAKEN' && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void runAction(o.id, () => reopenSwapOffer(o.unitId, o.id))}
                                className={`min-h-[36px] px-2.5 rounded-lg border text-[11px] font-bold cursor-pointer ${secondaryBtn}`}
                              >
                                Talibi bırak
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void runAction(o.id, () => deleteSwapOffer(o.unitId, o.id))}
                              className={`min-h-[36px] px-2.5 rounded-lg border text-[11px] font-bold cursor-pointer ${
                                isLight
                                  ? 'bg-white border-rose-300 text-rose-700'
                                  : 'bg-slate-800 border-rose-500/40 text-rose-300'
                              }`}
                            >
                              İlanı kaldır
                            </button>
                          </div>
                        </div>
                      )}

                      {takenByMe && (
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-semibold text-emerald-500">Talip oldun</span>
                          <div className="flex gap-1.5">
                            <button
                              type="button"
                              onClick={() => onStartSwapForm(o)}
                              className="min-h-[36px] px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold cursor-pointer"
                            >
                              Dilekçeyi aç
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void runAction(o.id, () => reopenSwapOffer(o.unitId, o.id))}
                              className={`min-h-[36px] px-2.5 rounded-lg border text-[11px] font-bold cursor-pointer ${secondaryBtn}`}
                            >
                              Vazgeç
                            </button>
                          </div>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}

            {blocked ? null : composing ? (
              <div className={`rounded-2xl border p-3 flex flex-col gap-2.5 ${rowClass}`}>
                <div className="text-xs font-bold">Hangi nöbetini devretmek istiyorsun?</div>
                {postable.length === 0 ? (
                  <div className={`text-[13px] ${muted}`}>
                    Önümüzdeki 30 günde ilan edilecek nöbetin görünmüyor.
                  </div>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {postable.map((s) => {
                      const selected = pickedDate === s.iso;
                      const [, m, d] = s.iso.split('-').map(Number);
                      return (
                        <button
                          key={s.iso}
                          type="button"
                          aria-pressed={selected}
                          onClick={() => setPickedDate(s.iso)}
                          className={`min-h-[40px] px-2.5 rounded-xl border text-[11px] font-bold tabular-nums cursor-pointer ${
                            selected
                              ? isLight
                                ? 'bg-slate-900 border-slate-900 text-white'
                                : 'bg-white border-white text-slate-900'
                              : shiftChipClass(s.shiftType, isLight)
                          }`}
                        >
                          {d} {TR_MONTHS[m - 1].slice(0, 3)} · {SHIFT_LABEL[s.shiftType]}
                        </button>
                      );
                    })}
                  </div>
                )}
                <input
                  type="text"
                  value={noteText}
                  maxLength={120}
                  onChange={(e) => setNoteText(e.target.value)}
                  placeholder="Kısa not (isteğe bağlı)"
                  className={`h-10 px-3 rounded-xl border text-xs outline-none ${
                    isLight
                      ? 'bg-white border-slate-300 text-slate-900'
                      : 'bg-slate-950 border-slate-700 text-white'
                  }`}
                />
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={!pickedDate || busyId === 'new'}
                    onClick={() => {
                      const picked = postable.find((s) => s.iso === pickedDate);
                      if (!picked) return;
                      void runAction('new', async () => {
                        await createSwapOffer(unitId, {
                          date: picked.iso,
                          shiftType: picked.shiftType,
                          note: noteText,
                        });
                        setComposing(false);
                        setPickedDate('');
                        setNoteText('');
                      });
                    }}
                    className="h-11 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-40 text-white text-xs font-extrabold cursor-pointer"
                  >
                    {busyId === 'new' ? 'Gönderiliyor…' : 'İlan et'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setComposing(false);
                      setPickedDate('');
                      setNoteText('');
                    }}
                    className={`h-11 rounded-xl border text-xs font-bold cursor-pointer ${secondaryBtn}`}
                  >
                    Vazgeç
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setComposing(true)}
                className={`min-h-[44px] rounded-xl border border-dashed text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer ${
                  isLight ? 'border-slate-400 text-slate-700' : 'border-slate-600 text-slate-200'
                }`}
              >
                <Plus className="w-4 h-4" />
                Kendi nöbetimi ilan et
              </button>
            )}

            {!blocked && onStartSwapWith && (
              <SwapFinderSection
                settings={settings}
                refHistory={refHistory}
                myShifts={myUpcomingShifts.map((m) => ({ iso: m.iso, label: SHIFT_LABEL[m.shiftType] }))}
                isLight={isLight}
                onStartSwapWith={onStartSwapWith}
              />
            )}
          </>
        )}
      </div>
    </div>
  );
};
