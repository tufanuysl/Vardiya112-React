import React, { useEffect, useRef, useState } from 'react';
import { CalendarClock, CalendarPlus, CheckCircle2, UserCheck, X, XCircle } from 'lucide-react';
import { ListSkeleton } from './AppSkeletonScreen';
import { collection, doc, limit, onSnapshot, orderBy, query, runTransaction, where } from 'firebase/firestore';
import { auth, db } from '../firebase';
import type { InstitutionUnitDoc } from '../types';
import { describeDelegation, type DelegationEntry, type DelegationTone } from '../utils/delegationHistory';

const PAGE = 10;
const icons: Record<DelegationTone, [typeof CheckCircle2, light: string, dark: string]> = {
  approve: [CheckCircle2, 'bg-emerald-50 border-emerald-200 text-emerald-600', 'bg-emerald-500/15 border-emerald-500/35 text-emerald-400'],
  reject: [XCircle, 'bg-rose-50 border-rose-200 text-rose-600', 'bg-rose-500/15 border-rose-500/35 text-rose-400'],
  leave: [CalendarPlus, 'bg-sky-50 border-sky-200 text-sky-600', 'bg-sky-500/15 border-sky-500/35 text-sky-400'],
  shift: [CalendarClock, 'bg-amber-50 border-amber-200 text-amber-600', 'bg-amber-500/15 border-amber-500/35 text-amber-400'],
};

/** Newest first. `null` while loading. */
function useDelegationEntries(uid: string, root: boolean, units: InstitutionUnitDoc[]) {
  const [docs, setDocs] = useState<Array<{ id: string; at: Date; data: Record<string, unknown> }> | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(
    () =>
      onSnapshot(
        root
          ? query(collection(db, 'delegationHistory'), orderBy('at', 'desc'), limit(100))
          : query(collection(db, 'delegationNotices'), where('uid', '==', uid)),
        (snap) => {
          setFailed(false);
          setDocs(
            snap.docs
              .filter((d) => d.get('at'))
              .map((d) => ({ id: d.id, at: d.get('at').toDate() as Date, data: d.data() }))
              .sort((a, b) => b.at.getTime() - a.at.getTime()),
          );
        },
        () => {
          setFailed(true);
          setDocs([]);
        },
      ),
    [uid, root],
  );
  const entries =
    docs?.map((d) =>
      describeDelegation(d.id, d.at, d.data, (id) => units.find((u) => u.id === id)?.name || id, auth.currentUser?.email ?? ''),
    ) ?? null;
  return { entries, failed };
}

function EntryList({ entries, isLight, unread }: { entries: DelegationEntry[]; isLight: boolean; unread?: Set<string> }) {
  const [shown, setShown] = useState(PAGE);
  const muted = isLight ? 'text-slate-500' : 'text-slate-400';
  return (
    <>
      <ul className="space-y-2.5">
        {entries.slice(0, shown).map((e) => {
          const [Icon, light, dark] = icons[e.tone];
          return (
            <li
              key={e.id}
              className={`rounded-xl border p-3.5 flex items-start gap-3 text-left ${
                isLight ? 'bg-slate-50 border-slate-200' : 'bg-[#090D16] border-slate-800'
              }`}
            >
              <div className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 ${isLight ? light : dark}`}>
                <Icon className="w-4 h-4" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-[13px] font-bold leading-snug">
                  {e.title}
                  {unread?.has(e.id) && (
                    <span className="ml-2 px-1.5 py-0.5 rounded-md bg-rose-600 text-white text-[10px] font-semibold">Yeni</span>
                  )}
                </div>
                <div className={`text-[11px] mt-0.5 ${muted}`}>{e.when}</div>
                <dl className="mt-2 space-y-1 text-xs">
                  {e.rows.map(([label, value]) => (
                    <div key={label} className="flex gap-2">
                      <dt className={`w-28 shrink-0 ${muted}`}>{label}</dt>
                      <dd className="min-w-0 break-words font-medium">{value}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            </li>
          );
        })}
      </ul>
      {entries.length > shown && (
        <button
          type="button"
          onClick={() => setShown((n) => n + PAGE)}
          className={`w-full min-h-[44px] rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
            isLight
              ? 'bg-white hover:bg-slate-50 border-slate-300 text-slate-700'
              : 'bg-[#090D16] hover:bg-slate-800 border-slate-700 text-slate-200'
          }`}
        >
          Daha fazla göster ({entries.length - shown})
        </button>
      )}
    </>
  );
}

/** Super admin's record of delegated actions, shown inside "Yetki ve İşlem Geçmişi". */
export function DelegationHistoryCard({ uid, units, isLight }: { uid: string; units: InstitutionUnitDoc[]; isLight: boolean }) {
  const { entries, failed } = useDelegationEntries(uid, true, units);
  const muted = isLight ? 'text-slate-500' : 'text-slate-400';
  return (
    <section
      className={`p-4 sm:p-5 rounded-2xl border space-y-3.5 ${
        isLight ? 'bg-white border-slate-200 text-slate-900 shadow-xs' : 'bg-[#0F172A] border-slate-800 text-slate-100'
      }`}
    >
      <div>
        <h3 className="font-display text-sm sm:text-base font-bold flex items-center gap-2">
          <UserCheck className="w-4 h-4 text-rose-500 shrink-0" />
          <span>Vekâlet Geçmişi</span>
        </h3>
        <p className={`text-xs mt-1 ${muted}`}>
          Personel veya yöneticiler adına vekâleten yapılan işlemler. En yeni 100 kayıt gösterilir.
        </p>
      </div>
      {!entries ? (
        <ListSkeleton label="Kayıtlar yükleniyor" />
      ) : failed ? (
        <p role="alert" className="text-xs text-rose-500">Vekâlet geçmişi okunamadı. Bağlantınızı kontrol edip sayfayı yeniden açın.</p>
      ) : entries.length ? (
        <EntryList entries={entries} isLight={isLight} />
      ) : (
        <p className={`text-xs ${muted}`}>Henüz vekâleten yapılmış bir işlem yok.</p>
      )}
    </section>
  );
}

/** Tells a user about new actions taken in their name. Hidden once they have been read. */
export function DelegationNotices({
  uid,
  manager,
  units,
  isLight,
}: {
  uid: string;
  manager: boolean;
  units: InstitutionUnitDoc[];
  isLight: boolean;
}) {
  const [bindingError, setBindingError] = useState(false);
  const email = auth.currentUser?.email?.toLowerCase();
  useEffect(() => {
    if (!manager || !email || !auth.currentUser?.emailVerified) return;
    const ref = doc(db, 'delegationAccounts', email);
    runTransaction(db, async (tx) => {
      if ((await tx.get(ref)).data()?.uid !== uid) tx.set(ref, { uid });
    })
      .then(() => setBindingError(false))
      .catch(() => setBindingError(true));
  }, [email, manager, uid]);

  const { entries } = useDelegationEntries(uid, false, units);
  const view = useRef<HTMLDialogElement>(null);
  const key = 'delegation-read-' + uid;
  const [read, setRead] = useState(() => {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  });
  const list = entries ?? [];
  const lastRead = list.findIndex((e) => e.id === read);
  const unread = lastRead < 0 ? list : list.slice(0, lastRead);
  if (!unread.length)
    return bindingError ? (
      <p role="status" className="shrink-0 px-3 py-1.5 text-xs text-center text-[var(--text)]">
        Vekâlet için hesap bağlantısı kurulamadı.
      </p>
    ) : null;
  return (
    <div className="shrink-0 px-3 py-2">
      <button
        type="button"
        onClick={() => view.current?.showModal()}
        className={`w-full min-h-[44px] px-3.5 py-2 rounded-xl border flex items-center gap-2.5 text-left text-xs font-semibold cursor-pointer ${
          isLight ? 'bg-white border-slate-200 text-slate-900 shadow-xs' : 'bg-[#0F172A] border-slate-800 text-slate-100'
        }`}
      >
        <UserCheck className="w-4 h-4 text-rose-500 shrink-0" />
        <span className="min-w-0 flex-1">Adınıza {unread.length} yeni işlem yapıldı</span>
        <span className="text-rose-500 shrink-0">Görüntüle</span>
      </button>
      <dialog
        ref={view}
        aria-labelledby="delegation-notices-title"
        onClose={() => {
          try {
            localStorage.setItem(key, list[0].id);
          } catch {
            /* storage disabled */
          }
          setRead(list[0].id);
        }}
        className={`m-auto w-[94vw] max-w-lg max-h-[85dvh] rounded-2xl border shadow-2xl p-5 backdrop:bg-slate-950/75 ${
          isLight ? 'bg-white border-slate-200 text-slate-900' : 'bg-[#0F172A] border-slate-800 text-slate-100'
        }`}
      >
        <div className="space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 id="delegation-notices-title" className="font-display text-base font-bold">Adınıza yapılan işlemler</h2>
              <p className={`text-xs mt-1 ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                Süper yönetici bu işlemleri kendi hesabıyla, sizin adınıza yaptı. İmzanız kullanılmadı.
              </p>
            </div>
            <button
              type="button"
              aria-label="Kapat"
              onClick={() => view.current?.close()}
              className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 cursor-pointer ${
                isLight
                  ? 'bg-slate-50 border-slate-200 text-slate-500 hover:bg-slate-100'
                  : 'bg-[#090D16] border-slate-800 text-slate-400 hover:bg-slate-800'
              }`}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <EntryList entries={list} isLight={isLight} unread={new Set(unread.map((e) => e.id))} />
        </div>
      </dialog>
    </div>
  );
}
