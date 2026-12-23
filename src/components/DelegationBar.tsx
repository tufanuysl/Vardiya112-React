import type { AdminSession } from '../utils/adminSession';
import { PersonnelLeaveContext, type LeaveConfirmation } from '../hooks/useLeaveSubmission';
import React, { useEffect, useRef, useState } from 'react';
import {
  GoogleAuthProvider,
  EmailAuthProvider,
  reauthenticateWithPopup,
  reauthenticateWithCredential,
  type User,
} from 'firebase/auth';
import {
  doc,
  runTransaction,
  collection,
  query,
  onSnapshot,
  where,
  orderBy,
  limit,
} from 'firebase/firestore';
import { auth, db } from '../firebase';
import { delegateSpark } from '../services/sparkDelegation';
import type { InstitutionUnitDoc, UnitLeaveRequestDoc } from '../types';
import type { AdminPanelPreviewTarget } from './PersonnelPanelPickerModal';
import { decision, entitled, roster, type Mandate } from '../utils/delegationPolicy';

async function post<T>(body: Record<string, unknown>): Promise<T> {
  const actor = auth.currentUser;
  if (!actor?.emailVerified || !actor.email) throw new Error('Kimliğinizi tekrar doğrulayın.');
  const token = await actor.getIdTokenResult();
  try {
    return (await delegateSpark(
      db,
      { uid: actor.uid, email: actor.email, authTime: Number(token.claims.auth_time) },
      body,
    )) as T;
  } catch (e) {
    if ((e as { code?: string }).code === 'permission-denied')
      throw new Error(
        'Firebase işlemi reddetti. Vekâlet kurallarını, görev kapsamını ve doğrulama süresini kontrol edin.',
      );
    throw e;
  }
}
const button = 'rounded-lg px-3 py-2 font-semibold bg-slate-800 text-white disabled:opacity-40';
const field = 'block border rounded-lg p-2 w-full bg-white text-slate-900';
const closeSession = (session: string) => void post({ action: 'close', session }).catch(() => {});

export function DelegationBar({
  actor,
  unit,
  person,
  target,
  requests,
  requestOpener,
  onAdminSession,
  exit,
}: {
  actor: User | null;
  unit: InstitutionUnitDoc | null;
  person?: string;
  target: AdminPanelPreviewTarget | null;
  requests: UnitLeaveRequestDoc[];
  requestOpener?: React.Ref<(request: UnitLeaveRequestDoc) => boolean>;
  onAdminSession: (session: AdminSession | null) => void;
  exit: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [mode, setMode] = useState<Mandate | null>(null);
  const [seconds, setSeconds] = useState(0);
  const [reason, setReason] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [worker, setWorker] = useState('');
  const [shift, setShift] = useState('GUNDUZ');
  const [requestId, setRequestId] = useState('');
  const [pending, setPending] = useState<{
    action: string;
    label: string;
    data: Record<string, unknown>;
  } | null>(null);
  const confirmation = React.useContext(PersonnelLeaveContext);
  const complete = useRef<((saved: boolean) => void) | null>(null);
  function finishForm(saved: boolean) {
    complete.current?.(saved);
    complete.current = null;
  }
  React.useImperativeHandle(confirmation, (): LeaveConfirmation => async (draft) => {
    if (!actor || actor.uid !== auth.currentUser?.uid || !person || !unit || !mode?.personnel ||
        mode.expires <= Date.now()) {
      throw new Error('Önce üst çubuktan “Vekâleten işlem yap” ile kimliğinizi doğrulayın.');
    }
    const normalize = (s: string) => s.trim().replace(/\s+/g, ' ').toLocaleLowerCase('tr-TR');
    if (unit.id !== draft.unitId || mode.name !== person ||
        normalize(draft.personName) !== normalize(person) || draft.groupIdx !== mode.rosterGroup) {
      throw new Error('İzin formundaki kişi, grup veya kurum vekâlet oturumuyla eşleşmiyor.');
    }
    if (busy || complete.current || !dialog.current || dialog.current.open) {
      throw new Error('Önce bekleyen vekâlet işlemini tamamlayın.');
    }
    const start = draft.startDate;
    const end = draft.endDate || start;
    const desc = draft.desc?.trim() || 'Yıllık İzin';
    const applicantTitle = draft.applicantTitle?.trim() || '';
    const data = { record: crypto.randomUUID(), start, end, desc, applicantTitle };
    dialog.current.showModal();
    setReason('');
    setMessage('');
    setPending({ action: 'leave', label: [desc, applicantTitle, start + ' – ' + end].filter(Boolean).join(' • '), data });
    return new Promise<boolean>((resolve) => { complete.current = resolve; });
  });
  const password = useRef<HTMLInputElement>(null);
  const [assignment, setAssignment] = useState(target?.adminDoc.assignments?.[0]?.id || '');
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      finishForm(false);
    };
  }, []);
  React.useLayoutEffect(() => {
    if (!mode || mode.personnel || !actor || !unit || !target || person) return;
    const email = target.email.trim().toLowerCase();
    const unsubscribe = onSnapshot(doc(db, 'sparkSessions', actor.uid), { includeMetadataChanges: true }, snap => {
      const data = snap.data();
      if (snap.metadata.fromCache || snap.metadata.hasPendingWrites) {
        onAdminSession(null);
        return;
      }
      if (!data || data.session !== mode.session || data.unitId !== unit.id ||
          data.email !== email || data.person !== '' || data.targetUid !== mode.targetUid ||
          data.assignmentId !== mode.assignmentId || data.expires !== mode.expires ||
          data.expires <= Date.now()) {
        stop();
        return;
      }
      onAdminSession({ uid: actor.uid, unitId: unit.id, email, session: mode.session, expires: mode.expires });
    }, () => stop());
    return () => { unsubscribe(); onAdminSession(null); };
  }, [actor?.uid, unit?.id, target?.email, mode, person, onAdminSession]);

  function stop() {
    onAdminSession(null);
    finishForm(false);
    setMode(null);
    setReason('');
    setPending(null);
    setMessage('');
    setWorker('');
    setEnd('');
    setStart('');
    setRequestId('');
    dialog.current?.close();
  }
  useEffect(() => {
    if (!mode) return;
    function tick() {
      const remaining = Math.ceil((mode!.expires - Date.now()) / 1000);
      if (remaining <= 0) {
        stop();
        setMessage('Vekâlet süresi doldu.');
      } else setSeconds(remaining);
    }
    tick();
    const timer = setInterval(tick, 1000);
    return () => {
      clearInterval(timer);
      closeSession(mode.session);
    };
  }, [mode]);
  const possible = actor && unit && (person || (target && assignment));
  const emailAuth = actor?.providerData.some((p) => p.providerId === 'password');
  async function begin(method: 'google' | 'password') {
    if (!actor || !unit || !possible || busy) return;
    setBusy(true);
    setMessage('');
    try {
      if (method === 'google') {
        await reauthenticateWithPopup(
          actor,
          new GoogleAuthProvider().setCustomParameters({ prompt: 'select_account' }),
        );
      } else {
        const value = password.current?.value || '';
        if (password.current) password.current.value = '';
        await reauthenticateWithCredential(
          actor,
          EmailAuthProvider.credential(actor.email!, value),
        );
      }
      await actor.getIdToken(true);
      if (!alive.current || !dialog.current?.open) return;
      const m = await post<Mandate>({
        action: 'open',
        unitId: unit.id,
        person,
        email: target?.email,
        assignmentId: assignment,
      });
      if (!m.session || !m.expires) throw new Error('Vekâlet oturumu açılamadı.');
      if (!alive.current || !dialog.current?.open) {
        closeSession(m.session);
        return;
      }
      setMode(m);
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Doğrulama tamamlanamadı.');
    } finally {
      setBusy(false);
    }
  }
  async function submit() {
    if (!pending || !mode || busy || Date.now() >= mode.expires) return;
    setBusy(true);
    setMessage('');
    try {
      const res = await post<{ label: string }>({
        session: mode.session,
        reason,
        action: pending.action,
        ...pending.data,
      });
      if (!res.label) throw new Error('Kayıt doğrulanamadı. Listeyi kontrol edin.');
      setMessage(res.label + ' • İşlem kaydedildi.');
      setReason('');
      setPending(null);
      setRequestId('');
      if (complete.current) {
        finishForm(true);
        dialog.current?.close();
      }
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'İşlem kaydedilemedi.');
      if (!complete.current) setPending(null);
    } finally {
      setBusy(false);
    }
  }
  const choices =
    mode && unit && !mode.personnel
      ? roster(unit).filter((p) => entitled(mode, unit, p.groupIdx, 'shift.edit'))
      : [];
  // Personnel previews receive the live, scoped inbox. Visibility and signing
  // are separate: the actor may already have signed as the applicant.
  const options = actor && unit
    ? requests.filter((r) => r.unitId === unit.id &&
        (person || (mode && (decision(mode, unit, r, actor.uid) || decision(mode, unit, r, actor.uid, true)))))
    : [];
  React.useImperativeHandle(requestOpener, () => (request: UnitLeaveRequestDoc) => {
    const modal = dialog.current;
    if (!actor || actor.uid !== auth.currentUser?.uid || !person || !unit ||
        !modal || modal.open || busy || pending || !options.includes(request)) return false;
    setRequestId(request.id);
    modal.showModal();
    return true;
  });
  // Never substitute a different request if the selected one disappears during authentication.
  const req = requestId ? options.find((r) => r.id === requestId)
    : options.length === 1 ? options[0] : undefined;
  const step = actor && mode && unit && req ? decision(mode, unit, req, actor.uid) : null;
  const direct = actor && mode && unit && req ? decision(mode, unit, req, actor.uid, true) : null;
  const time = Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
  const status = mode ? 'Vekâlet • ' + time : 'Salt okunur önizleme';
  return (
    <div
      className={
        'shrink-0 flex flex-wrap items-center gap-2 text-xs px-3 py-2 text-white ' +
        (mode ? 'bg-orange-800' : 'bg-slate-800')
      }
    >
      <strong>{status}</strong>
      {possible && (
        <button
          type="button"
          className="ml-auto rounded-md bg-white text-slate-900 font-bold p-2"
          onClick={() => dialog.current?.showModal()}
        >
          {mode ? 'İşlemler' : 'Vekâleten işlem yap'}
          {options.length > 0 && <span role="status"> · {options.length} bekleyen talep</span>}
        </button>
      )}
      {mode && (
        <button type="button" onClick={stop}>
          Sonlandır
        </button>
      )}
      <button
        type="button"
        onClick={() => {
          stop();
          exit();
        }}
      >
        Panelime dön
      </button>
      <dialog
        ref={dialog}
        className="m-auto w-[94vw] max-w-lg rounded-2xl bg-white text-slate-900 max-h-[90dvh] p-5 backdrop:bg-black/60"
        aria-label="Vekâleten işlem"
        onCancel={(e) => { if (busy) e.preventDefault(); }}
        onClose={() => {
          if (dialog.current?.open) return;
          finishForm(false);
          setPending(null);
          setReason('');
          setMessage('');
          if (password.current) password.current.value = '';
        }}
      >
        <div className="space-y-4 text-sm">
          <div className="flex justify-between items-center gap-2">
            <strong className="text-base">
              {mode ? 'Vekâlet • ' + time : 'Kimliğini doğrula'}
            </strong>
            <button className={button} disabled={busy} type="button" onClick={() => dialog.current?.close()}>
              Kapat
            </button>
          </div>
          <p>
            {person || target?.label} • {unit?.name}
          </p>
          <p className="rounded-lg p-3 bg-orange-50 text-orange-900">
            {target && 'Yönetim panelinde kendi süper yönetici yetkilerinizle işlem yaparsınız. Bu penceredeki vekâlet işlemleri seçilen görevle sınırlıdır. '}
            İşlemler kendi hesabınızla kaydedilir.{' '}
            {mode && !mode.targetUid
              ? 'Bu personelin bağlı hesabı yok. GS onayları için önce kendi hesabıyla giriş yapıp personel kaydını doğrulamalı. İzin talebi ve kendisine yöneltilen nöbet değişimi işlemleri yapılabilir. Bildirim gönderilemez.'
              : 'Bağlı hesabı olan kişiye bildirim gider.'}
            Başkasının imzası kullanılmaz.
          </p>
          {!mode ? (
            <>
              {target && (
                <label>
                  Görev
                  <select
                    className={field}
                    value={assignment}
                    onChange={(e) => setAssignment(e.target.value)}
                  >
                    {target.adminDoc.assignments?.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.city} • {a.unitCode || 'İl geneli'} • {a.adminRole}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <p>Vekâlet en fazla 10 dakika sürer.</p>
              <button
                type="button"
                disabled={busy}
                className={button}
                onClick={() => begin('google')}
              >
                Google ile yeniden doğrula
              </button>
              {emailAuth && (
                <div className="space-y-2">
                  <input
                    ref={password}
                    type="password"
                    autoComplete="current-password"
                    className={field}
                    placeholder="Kendi hesap parolanız"
                  />
                  <button
                    disabled={busy}
                    type="button"
                    className={button}
                    onClick={() => begin('password')}
                  >
                    Parolayla doğrula
                  </button>
                </div>
              )}
            </>
          ) : pending ? (
            <>
              <strong className="block">{pending.label}</strong>
              <label>
                İşlem gerekçesi
                <textarea
                  className={field}
                  value={reason}
                  maxLength={250}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="En az 5 karakter"
                />
              </label>
              <div className="flex gap-3">
                <button
                  type="button"
                  disabled={busy}
                  className={button}
                  onClick={() => {
                    if (complete.current) dialog.current?.close();
                    setPending(null);
                    setReason('');
                  }}
                >
                  Vazgeç
                </button>
                <button
                  type="button"
                  className={button + ' bg-orange-800'}
                  disabled={busy || reason.trim().length < 5}
                  onClick={submit}
                >
                  Vekâleten kaydet
                </button>
              </div>
            </>
          ) : (
            <>
              <strong className="block">Bekleyen izin ve nöbet değişimleri</strong>
              {requestId && !req && <p role="status">Seçtiğiniz talep artık onay bekleyenler arasında değil.</p>}
              {!options.length ? (
                <p>{mode.personnel && mode.targetUid && !mode.admin
                  ? 'Bu personele bağlı yönetici hesabı bulunamadı. GS atamasını ve sorumlunun güncel uygulamaya kendi hesabıyla giriş yaptığını kontrol edin.'
                  : 'Bu görev için bekleyen talep yok.'}</p>
              ) : (
                <select
                  value={req?.id ?? ''}
                  className={field}
                  onChange={(e) => setRequestId(e.target.value)}
                >
                  <option value="">Talep seçin</option>
                  {options.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.personName} • {r.type} • {r.startDate}
                    </option>
                  ))}
                </select>
              )}
              {req && direct && (
                <section className="space-y-2">
                  <p>{req.personName} · {req.startDate} – {req.endDate} {req.swapWithPerson} {req.swapTargetDate}</p>
                  <p>Karar kesinleşir. GS ve idari büroya bilgi verilir.</p>
                  <button type="button" className={button} onClick={() => {
                    setMessage('');
                    setPending({
                      action: 'approve',
                      label: [direct.label, req.personName, req.type, req.startDate, req.endDate, req.swapWithPerson, req.swapTargetDate].filter(Boolean).join(' • '),
                      data: { record: req.id, status: req.status, direct: true },
                    });
                  }}>{direct.label}</button>
                </section>
              )}
              {req && !step && !direct && (
                <p role="status" className="rounded-lg bg-amber-50 text-amber-950 p-3">
                  {req.status === 'PENDING_GS' && 'GS onayı bekleniyor. '}
                  {req.requesterUid === actor?.uid || Object.values(req.approvals ?? {}).some(
                    (stamp) => stamp?.approved && stamp.signerUid === actor?.uid,
                  )
                    ? 'Bu talepte daha önce işlem yaptınız. Onayı başka bir yetkili vermeli.'
                    : !mode.admin && req.status === 'PENDING_GS'
                      ? 'GS hesabı vekâlete bağlı değil. Sorumlu güncel uygulamaya kendi hesabıyla giriş yapmalı.'
                      : 'Bu talep için vekâleten imza verilemiyor. Sorumlu kendi hesabından incelemeli.'}
                </p>
              )}
              {req && step && (
                <section className="space-y-2">
                  <p>
                    {step.label} • {req.startDate} – {req.endDate} {req.swapWithPerson}{' '}
                    {req.swapTargetDate} {req.swapShiftType}
                  </p>
                  <p>{req.desc}</p>
                  {['approve', 'reject'].map((action) => {
                    const label =
                      step.label +
                      ' • ' +
                      req.personName +
                      ' • ' +
                      req.startDate +
                      ' • ' +
                      (action === 'approve' ? 'Onayla' : 'Reddet');
                    return (
                      <button
                        type="button"
                        key={action}
                        className={button + ' mr-2'}
                        onClick={() => {
                          setMessage('');
                          setPending({
                            label,
                            action,
                            data: { record: req.id, status: req.status },
                          });
                        }}
                      >
                        {action === 'approve' ? 'Onayla' : 'Reddet'}
                      </button>
                    );
                  })}
                </section>
              )}
              {mode.personnel && (
                <details className="space-y-2">
                  <summary>Yıllık izin talebi oluştur</summary>
                  <label>
                    Başlangıç
                    <input
                      type="date"
                      className={field}
                      value={start}
                      onChange={(e) => setStart(e.target.value)}
                    />
                  </label>
                  <label>
                    Bitiş
                    <input
                      type="date"
                      min={start}
                      className={field}
                      value={end}
                      onChange={(e) => setEnd(e.target.value)}
                    />
                  </label>
                  <button
                    type="button"
                    disabled={!start || end < start}
                    className={button}
                    onClick={() => {
                      setMessage('');
                      setPending({
                        action: 'leave',
                        label: 'Yıllık izin • ' + start + ' – ' + end,
                        data: { record: crypto.randomUUID(), start, end },
                      });
                    }}
                  >
                    Talebi incele
                  </button>
                </details>
              )}
              {!!choices.length && (
                <details className="space-y-2">
                  <summary>Vardiya düzenle</summary>
                  <select
                    className={field}
                    aria-label="Personel"
                    value={worker}
                    onChange={(e) => setWorker(e.target.value)}
                  >
                    <option value="">Personel seçin</option>
                    {choices.map((p) => (
                      <option key={p.groupIdx + p.name}>{p.name}</option>
                    ))}
                  </select>
                  <input
                    type="date"
                    aria-label="Vardiya tarihi"
                    className={field}
                    value={start}
                    onChange={(e) => setStart(e.target.value)}
                  />
                  <select
                    className={field}
                    aria-label="Vardiya"
                    value={shift}
                    onChange={(e) => setShift(e.target.value)}
                  >
                    <option value="GUNDUZ">Gündüz</option>
                    <option value="AKSAM">Akşam</option>
                    <option value="24">24 saat</option>
                    <option value="CLEAR">Boşa çıkar</option>
                  </select>
                  <button
                    type="button"
                    className={button}
                    disabled={!start || !worker}
                    onClick={() => {
                      setMessage('');
                      setPending({
                        action: 'shift',
                        label:
                          worker +
                          ' • ' +
                          start +
                          ' • ' +
                          (shift === 'CLEAR' ? 'Boşa çıkar' : shift),
                        data: { worker, shift, start, record: crypto.randomUUID() },
                      });
                    }}
                  >
                    Vardiyayı incele
                  </button>
                </details>
              )}
              <button type="button" className="text-red-800 font-semibold" onClick={stop}>
                Vekâleti sonlandır
              </button>
            </>
          )}
          <p role="status" className="break-words">
            {busy ? 'İşlem sürüyor…' : message}
          </p>
        </div>
      </dialog>
    </div>
  );
}

export function DelegationInbox({
  uid,
  root,
  manager,
}: {
  uid: string;
  root: boolean;
  manager: boolean;
}) {
  const [bindingError, setBindingError] = useState(false);
  const email = auth.currentUser?.email?.toLowerCase();
  useEffect(() => {
    if (!manager || root || !email || !auth.currentUser?.emailVerified) return;
    const ref = doc(db, 'delegationAccounts', email);
    runTransaction(db, async (tx) => {
      if ((await tx.get(ref)).data()?.uid !== uid) tx.set(ref, { uid });
    })
      .then(() => setBindingError(false))
      .catch(() => setBindingError(true));
  }, [email, manager, root, uid]);
  const [events, setEvents] = useState<string[]>([]);
  const view = useRef<HTMLDialogElement>(null);
  const key = 'delegation-read-' + uid;
  const [read, setRead] = useState(() => {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  });
  const [latest, setLatest] = useState('');
  useEffect(
    () =>
      onSnapshot(
        root
          ? query(collection(db, 'delegationHistory'), orderBy('at', 'desc'), limit(100))
          : query(collection(db, 'delegationNotices'), where('uid', '==', uid)),
        (snap) => {
          const list = snap.docs
            .filter((d) => d.get('at'))
            .sort((a, b) => b.get('at').toMillis() - a.get('at').toMillis());
          setLatest(list[0]?.id || '');
          setEvents(
            list.map((d) =>
              [
                d.get('at').toDate().toLocaleString('tr-TR'),
                d.get('actor'),
                d.get('label'),
                d.get('unitId'),
                d.get('record'),
                ...(root
                  ? [
                      d.get('name'),
                      d.get('target'),
                      d.get('subject'),
                      d.get('before'),
                      d.get('after'),
                      d.get('reason'),
                    ]
                  : []),
              ]
                .filter(Boolean)
                .join(' • '),
            ),
          );
        },
        () => setEvents([]),
      ),
    [uid, root],
  );
  if (!events.length)
    return bindingError && manager ? (
      <span className="text-xs text-center">Vekâlet için hesap bağlantısı kurulamadı.</span>
    ) : null;
  return (
    <div className="shrink-0 text-center text-xs">
      <button
        type="button"
        className="p-1 underline"
        onClick={() => {
          view.current?.showModal();
          try {
            localStorage.setItem(key, latest);
          } catch {
            /* storage disabled */
          }
          setRead(latest);
        }}
      >
        {latest !== read ? '● Yeni • ' : ''}
        {root ? 'Vekâlet geçmişi' : 'Adınıza yapılan işlemler'}
      </button>
      <dialog
        ref={view}
        className="m-auto w-[94vw] max-w-lg bg-white text-slate-900 p-4 rounded-xl max-h-[80dvh] backdrop:bg-black/60"
      >
        <button type="button" className={button} onClick={() => view.current?.close()}>
          Kapat
        </button>
        {events.map((line, i) => (
          <p key={i} className="text-left py-3 border-b break-words">
            {line}
          </p>
        ))}
      </dialog>
    </div>
  );
}
