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
import { doc, onSnapshot } from 'firebase/firestore';
import { auth, db } from '../firebase';
import { delegateSpark } from '../services/sparkDelegation';
import type { InstitutionUnitDoc, UnitLeaveRequestDoc } from '../types';
import type { AdminPanelPreviewTarget } from './PersonnelPanelPickerModal';
import { decision, entitled, roster, type Mandate } from '../utils/delegationPolicy';
import { getAdminRoleMeta } from '../utils/approvalWorkflow';
import { ArrowLeft, ChevronDown, Users, X } from 'lucide-react';
import { Btn, Card, Field, H2, IconBtn, LinkBtn, Note, Notice, Row, Select, TextArea, TextInput, yaScope } from './admin/ui';
import { dayMonth, dayRange, plainDesc, requestLine, roleText } from './admin/tr';

async function post<T>(body: Record<string, unknown>): Promise<T> {
  const actor = auth.currentUser;
  if (!actor?.emailVerified || !actor.email) throw new Error('Kimliğini yeniden doğrula.');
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
        'Sunucu bu işlemi kabul etmedi. Kimliğini yeniden doğrulayıp dene.',
      );
    throw e;
  }
}
const AUTH_TEXT: Record<string, string> = {
  'auth/popup-closed-by-user': 'Doğrulama penceresi kapandı. Yeniden dene.',
  'auth/cancelled-popup-request': 'Doğrulama penceresi kapandı. Yeniden dene.',
  'auth/popup-blocked': 'Doğrulama penceresi açılamadı. Tarayıcında açılır pencerelere izin ver.',
  'auth/user-mismatch': 'Başka bir hesap seçtin. Uygulamaya girdiğin hesabı seç.',
  'auth/wrong-password': 'Parola yanlış.',
  'auth/invalid-credential': 'Parola yanlış.',
  'auth/too-many-requests': 'Çok fazla deneme yapıldı. Biraz bekleyip yeniden dene.',
  'auth/network-request-failed': 'İnternet bağlantın yok. Bağlanınca yeniden dene.',
};
function errorText(e: unknown, fallback: string) {
  const code = (e as { code?: string } | null)?.code || '';
  if (code.startsWith('auth/')) return AUTH_TEXT[code] || 'Kimliğin doğrulanamadı. Yeniden dene.';
  return e instanceof Error && e.message ? e.message : fallback;
}
const closeSession = (session: string) => void post({ action: 'close', session }).catch(() => {});

const SHIFTS: Record<string, string> = { GUNDUZ: 'Gündüz', AKSAM: 'Akşam', '24': '24 saat', CLEAR: 'Boşa çıkar' };

const SAVED: Record<string, string> = {
  approve: 'Onay kaydedildi.',
  reject: 'Ret kaydedildi.',
  leave: 'İzin talebi gönderildi.',
  shift: 'Vardiya kaydedildi.',
};

const Fold: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
  <Card>
    <details className="group">
      <summary className="min-h-[52px] px-4 flex items-center justify-between gap-3 text-[15px] font-semibold cursor-pointer hover:bg-ya-hover list-none [&::-webkit-details-marker]:hidden">
        {title}
        <ChevronDown className="w-[18px] h-[18px] shrink-0 text-ya-sub group-open:rotate-180" aria-hidden="true" />
      </summary>
      <div className="px-4 pt-1 pb-4 flex flex-col gap-3">{children}</div>
    </details>
  </Card>
);

/** Başkasının sayfasına bakarken üstte duran çubuk; onun adına işlem de buradan yapılır. */
export function DelegationBar({
  actor,
  unit,
  person,
  target,
  requests,
  requestOpener,
  onAdminSession,
  title,
  note,
  isLight,
  onActiveChange,
  onChangePanel,
  exit,
}: {
  actor: User | null;
  unit: InstitutionUnitDoc | null;
  person?: string;
  target: AdminPanelPreviewTarget | null;
  requests: UnitLeaveRequestDoc[];
  requestOpener?: React.Ref<(request: UnitLeaveRequestDoc) => boolean>;
  onAdminSession: (session: AdminSession | null) => void;
  /** Sayfasına bakılan kişi ya da görev */
  title: string;
  note: React.ReactNode;
  isLight: boolean;
  onActiveChange: (active: boolean) => void;
  onChangePanel: () => void;
  exit: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [mode, setMode] = useState<Mandate | null>(null);
  const [seconds, setSeconds] = useState(0);
  const [reason, setReason] = useState('');
  const [message, setMessage] = useState('');
  const [saved, setSaved] = useState('');
  const [timedOut, setTimedOut] = useState(false);
  const [busy, setBusy] = useState(false);
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [worker, setWorker] = useState('');
  const [shift, setShift] = useState('GUNDUZ');
  const [requestId, setRequestId] = useState('');
  const [pending, setPending] = useState<{
    action: string;
    title: string;
    lines: string[];
    confirm: string;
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
      throw new Error('Önce üstteki “İşlem yap” düğmesiyle kimliğini doğrula.');
    }
    const normalize = (s: string) => s.trim().replace(/\s+/g, ' ').toLocaleLowerCase('tr-TR');
    if (unit.id !== draft.unitId || mode.name !== person ||
        normalize(draft.personName) !== normalize(person) || draft.groupIdx !== mode.rosterGroup) {
      throw new Error('Formdaki kişi ya da grup, vekâlet açtığın kişiyle aynı değil.');
    }
    if (busy || complete.current || !dialog.current || dialog.current.open) {
      throw new Error('Önce açık olan vekâlet işlemini bitir.');
    }
    const start = draft.startDate;
    const end = draft.endDate || start;
    const desc = draft.desc?.trim() || 'Yıllık İzin';
    const applicantTitle = draft.applicantTitle?.trim() || '';
    const data = { record: crypto.randomUUID(), start, end, desc, applicantTitle };
    dialog.current.showModal();
    setReason('');
    setMessage('');
    setSaved('');
    setPending({
      action: 'leave',
      title: 'İzin talebi',
      lines: [desc, dayRange(start, end), applicantTitle].filter(Boolean),
      confirm: 'Gönder',
      data,
    });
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

  useEffect(() => {
    onActiveChange(Boolean(mode));
    return () => onActiveChange(false);
  }, [mode, onActiveChange]);

  function stop() {
    onAdminSession(null);
    finishForm(false);
    setMode(null);
    setReason('');
    setPending(null);
    setMessage('');
    setSaved('');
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
        setTimedOut(true);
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
      if (!m.session || !m.expires) throw new Error('Vekâlet açılamadı. Yeniden dene.');
      if (!alive.current || !dialog.current?.open) {
        closeSession(m.session);
        return;
      }
      setTimedOut(false);
      setMode(m);
    } catch (e) {
      setMessage(errorText(e, 'Kimliğin doğrulanamadı. Yeniden dene.'));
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
      if (!res.label) throw new Error('Kaydedildiği doğrulanamadı. Talep listesine bak.');
      setSaved(SAVED[pending.action]);
      setReason('');
      setPending(null);
      setRequestId('');
      if (complete.current) {
        finishForm(true);
        dialog.current?.close();
      }
    } catch (e) {
      setMessage(errorText(e, 'İşlem kaydedilemedi. Yeniden dene.'));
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
  const subject = person || target?.label || title;
  const ask = (next: NonNullable<typeof pending>) => {
    setMessage('');
    setSaved('');
    setPending(next);
  };
  return (
    <div
      className={`${yaScope(isLight)} safe-pt shrink-0 relative z-30 border-b text-ya-ink ${
        mode ? 'bg-ya-full border-ya-fullink/25' : 'bg-ya-card border-ya-line'
      }`}
    >
      <div className="min-h-[56px] pl-1.5 pr-3 sm:px-3 py-1.5 flex items-center gap-2">
        <Btn
          kind="ghost"
          className="max-sm:w-11 max-sm:px-0 -mr-1"
          icon={<ArrowLeft className="w-[22px] h-[22px] sm:w-[18px] sm:h-[18px] shrink-0" aria-hidden="true" />}
          onClick={() => {
            stop();
            exit();
          }}
        >
          <span className="max-sm:sr-only">Panelime dön</span>
        </Btn>
        <div className="flex-1 min-w-0">
          <p className="text-[15px] font-bold leading-snug truncate">{title}</p>
          <p className={`text-[13px] leading-snug ${mode ? 'font-semibold text-ya-fullink tabular-nums' : 'text-ya-sub'}`}>
            {mode ? `Vekâlet açık, ${time}` : timedOut ? 'Vekâlet süresi doldu' : note}
          </p>
        </div>
        {!mode && (
          <Btn
            className="max-sm:w-11 max-sm:px-0"
            icon={<Users className="w-5 h-5 sm:w-[18px] sm:h-[18px] shrink-0" aria-hidden="true" />}
            onClick={onChangePanel}
          >
            <span className="max-sm:sr-only">Değiştir</span>
          </Btn>
        )}
        {possible && (
          <Btn kind="solid" className="relative shrink-0" onClick={() => dialog.current?.showModal()}>
            {mode ? 'İşlemler' : 'İşlem yap'}
            {options.length > 0 && (
              <span className="absolute -top-1 -right-1.5 min-w-[22px] h-[22px] px-1.5 rounded-full grid place-items-center bg-ya-redbtn text-white text-xs font-bold tabular-nums">
                {options.length}
                <span className="sr-only"> bekleyen talep</span>
              </span>
            )}
          </Btn>
        )}
        {mode && (
          <Btn className="shrink-0" onClick={stop}>
            Bitir
          </Btn>
        )}
      </div>
      <dialog
        ref={dialog}
        className="mt-auto sm:m-auto w-full max-w-none sm:max-w-lg max-h-[92dvh] p-0 overflow-hidden rounded-t-[22px] sm:rounded-[22px] border border-ya-line bg-ya-bg text-ya-ink shadow-2xl backdrop:bg-slate-950/60"
        aria-label={`${subject} adına işlem yap`}
        onCancel={(e) => { if (busy) e.preventDefault(); }}
        onClick={(e) => { if (e.target === e.currentTarget && !busy) dialog.current?.close(); }}
        onClose={() => {
          if (dialog.current?.open) return;
          finishForm(false);
          setPending(null);
          setReason('');
          setMessage('');
          setSaved('');
          if (password.current) password.current.value = '';
        }}
      >
        <div className="max-h-[92dvh] flex flex-col">
          <div className="px-4 pt-3 pb-2.5 sm:px-5 flex items-start justify-between gap-3 shrink-0">
            <div className="min-w-0 pt-2 flex flex-col gap-0.5">
              <h2 className="text-lg font-bold leading-snug break-words">{subject} adına işlem yap</h2>
              <p className="text-sm leading-snug text-ya-sub tabular-nums">{mode ? `Vekâlet açık, ${time} kaldı` : unit?.name}</p>
            </div>
            <IconBtn label="Kapat" className="-mr-2" disabled={busy} onClick={() => dialog.current?.close()}>
              <X className="w-[22px] h-[22px]" aria-hidden="true" />
            </IconBtn>
          </div>
          <div className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-5 pt-1 pb-[calc(env(safe-area-inset-bottom,0px)+20px)] flex flex-col gap-4 [&>*]:shrink-0">
            {message && <Notice tone="error">{message}</Notice>}
            {saved && <Notice tone="ok">{saved}</Notice>}
            {!mode ? (
              <>
                <p className="text-[15px] leading-relaxed">
                  Önce kendi hesabınla kimliğini doğrula. Vekâlet en fazla 10 dakika açık kalır.
                </p>
                <Card className="px-4 py-3">
                  <ul className="list-disc pl-4 space-y-1.5 text-sm leading-relaxed text-ya-sub">
                    <li>İşlemler senin adınla kaydedilir, {subject} yerine imza atılmaz.</li>
                    <li>Kişinin bağlı hesabı varsa ona bildirim gider.</li>
                    {target && <li>Buradaki işlemler seçtiğin görevle sınırlıdır. Yönetim sayfalarında kendi yetkinle işlem yaparsın.</li>}
                  </ul>
                </Card>
                {target && (
                  <Field label="Hangi görevi için?">
                    <Select value={assignment} onChange={(e) => setAssignment(e.target.value)}>
                      {target.adminDoc.assignments?.map((a) => (
                        <option key={a.id} value={a.id}>
                          {[roleText(getAdminRoleMeta(a.adminRole).shortLabel), a.unitCode || 'il geneli', a.city].join(', ')}
                        </option>
                      ))}
                    </Select>
                  </Field>
                )}
                <Btn kind="solid" big busy={busy} onClick={() => begin('google')}>
                  Google ile doğrula
                </Btn>
                {emailAuth && (
                  <div className="pt-4 border-t border-ya-line flex flex-col gap-3">
                    <Field label="Ya da parolanla doğrula">
                      <TextInput ref={password} type="password" autoComplete="current-password" placeholder="Kendi parolan" />
                    </Field>
                    <Btn disabled={busy} onClick={() => begin('password')}>
                      Parolayla doğrula
                    </Btn>
                  </div>
                )}
              </>
            ) : pending ? (
              <>
                <Card className="px-4 py-3.5">
                  <p className="text-base font-bold leading-snug">{pending.title}</p>
                  {pending.lines.map((line) => (
                    <p key={line} className="mt-1 text-[15px] leading-snug text-ya-sub break-words">{line}</p>
                  ))}
                </Card>
                <Field label="Gerekçe" hint="En az 5 harf. İşlem geçmişinde görünür.">
                  <TextArea rows={3} value={reason} maxLength={250} disabled={busy} onChange={(e) => setReason(e.target.value)} />
                </Field>
                <div className="grid grid-cols-2 gap-2.5">
                  <Btn
                    disabled={busy}
                    onClick={() => {
                      if (complete.current) dialog.current?.close();
                      setPending(null);
                      setReason('');
                    }}
                  >
                    Vazgeç
                  </Btn>
                  <Btn
                    kind={pending.action === 'reject' ? 'dangerSolid' : pending.action === 'approve' ? 'green' : 'solid'}
                    busy={busy}
                    disabled={reason.trim().length < 5}
                    onClick={submit}
                  >
                    {pending.confirm}
                  </Btn>
                </div>
              </>
            ) : (
              <>
                {!mode.targetUid && (
                  <Notice>
                    Bu kişinin bağlı hesabı yok, ona bildirim gitmez. Yalnız izin talebi açabilir ve ona gelen takas teklifini
                    yanıtlayabilirsin.
                  </Notice>
                )}
                {requestId && !req && <Notice>Seçtiğin talep artık onay beklemiyor.</Notice>}
                <section className="flex flex-col gap-2.5">
                  <H2 right={req && options.length > 1 && <LinkBtn onClick={() => setRequestId('')}>Hepsini gör</LinkBtn>}>
                    {req ? 'Bekleyen talep' : 'Bekleyen talepler'}
                  </H2>
                  {!options.length ? (
                    <Note>
                      {mode.personnel && mode.targetUid && !mode.admin
                        ? 'Bekleyen talep yok. Bu kişi grup sorumlusuysa grubunun talepleri, kendi hesabıyla güncel uygulamaya bir kez girdikten sonra burada görünür.'
                        : 'Bekleyen talep yok.'}
                    </Note>
                  ) : !req ? (
                    <Card>
                      {options.map((r) => (
                        <Row key={r.id} title={r.personName} note={requestLine(r)} onClick={() => setRequestId(r.id)} />
                      ))}
                    </Card>
                  ) : (
                    <Card className="px-4 py-3.5 flex flex-col gap-3">
                      <div>
                        <p className="text-base font-bold leading-snug break-words">{req.personName}</p>
                        <p className="mt-1 text-[15px] leading-snug">{requestLine(req)}</p>
                        {plainDesc(req.desc) && <p className="mt-1 text-sm leading-snug text-ya-sub break-words">{plainDesc(req.desc)}</p>}
                      </div>
                      {!step && !direct && (
                        <p role="status" className="text-sm leading-relaxed text-ya-sub">
                          {req.requesterUid === actor?.uid || Object.values(req.approvals ?? {}).some(
                            (stamp) => stamp?.approved && stamp.signerUid === actor?.uid,
                          )
                            ? 'Bu talepte daha önce işlem yaptın. Onayı başka bir yetkili vermeli.'
                            : !mode.admin && req.status === 'PENDING_GS'
                              ? 'Grup sorumlusunun onayı bekleniyor. Sorumlu önce güncel uygulamaya kendi hesabıyla girmeli.'
                              : 'Bu talebi vekâleten yanıtlayamazsın. Sorumlusu kendi hesabından incelemeli.'}
                        </p>
                      )}
                      {step && (
                        <>
                          <p className="text-sm leading-snug text-ya-sub">{step.label} yerine yanıtlıyorsun.</p>
                          <div className="grid grid-cols-2 gap-2.5">
                            {(['reject', 'approve'] as const).map((action) => (
                              <Btn
                                key={action}
                                kind={action === 'approve' ? 'green' : 'danger'}
                                onClick={() => ask({
                                  action,
                                  title: action === 'approve' ? 'Talebi onayla' : 'Talebi reddet',
                                  lines: [req.personName, requestLine(req)],
                                  confirm: action === 'approve' ? 'Onayla' : 'Reddet',
                                  data: { record: req.id, status: req.status },
                                })}
                              >
                                {action === 'approve' ? 'Onayla' : 'Reddet'}
                              </Btn>
                            ))}
                          </div>
                        </>
                      )}
                      {direct && (
                        <>
                          <p className="text-sm leading-relaxed text-ya-sub">
                            Müdür yerine doğrudan onaylarsan karar kesinleşir. Grup sorumlusuna ve idari büroya bilgi gider.
                          </p>
                          <Btn
                            kind="green"
                            onClick={() => ask({
                              action: 'approve',
                              title: 'Doğrudan müdür onayı',
                              lines: [req.personName, requestLine(req)],
                              confirm: 'Onayla',
                              data: { record: req.id, status: req.status, direct: true },
                            })}
                          >
                            Doğrudan onayla
                          </Btn>
                        </>
                      )}
                    </Card>
                  )}
                </section>
                {mode.personnel && (
                  <Fold title="Yıllık izin talebi aç">
                    <div className="grid grid-cols-2 gap-2.5">
                      <Field label="Başlangıç">
                        <TextInput type="date" value={start} onChange={(e) => setStart(e.target.value)} />
                      </Field>
                      <Field label="Bitiş">
                        <TextInput type="date" min={start} value={end} onChange={(e) => setEnd(e.target.value)} />
                      </Field>
                    </div>
                    <Btn
                      kind="solid"
                      disabled={!start || end < start}
                      onClick={() => ask({
                        action: 'leave',
                        title: 'Yıllık izin talebi',
                        lines: [subject, dayRange(start, end)],
                        confirm: 'Gönder',
                        data: { record: crypto.randomUUID(), start, end },
                      })}
                    >
                      Devam et
                    </Btn>
                  </Fold>
                )}
                {!!choices.length && (
                  <Fold title="Vardiya düzenle">
                    <Field label="Personel">
                      <Select value={worker} onChange={(e) => setWorker(e.target.value)}>
                        <option value="">Kişi seç</option>
                        {choices.map((p) => (
                          <option key={p.groupIdx + p.name}>{p.name}</option>
                        ))}
                      </Select>
                    </Field>
                    <div className="grid grid-cols-2 gap-2.5">
                      <Field label="Gün">
                        <TextInput type="date" value={start} onChange={(e) => setStart(e.target.value)} />
                      </Field>
                      <Field label="Vardiya">
                        <Select value={shift} onChange={(e) => setShift(e.target.value)}>
                          {Object.entries(SHIFTS).map(([value, label]) => (
                            <option key={value} value={value}>{label}</option>
                          ))}
                        </Select>
                      </Field>
                    </div>
                    <Btn
                      kind="solid"
                      disabled={!start || !worker}
                      onClick={() => ask({
                        action: 'shift',
                        title: worker,
                        lines: [`${dayMonth(start)}, ${SHIFTS[shift]}`],
                        confirm: 'Kaydet',
                        data: { worker, shift, start, record: crypto.randomUUID() },
                      })}
                    >
                      Devam et
                    </Btn>
                  </Fold>
                )}
                <Btn kind="danger" onClick={stop}>
                  Vekâleti bitir
                </Btn>
              </>
            )}
          </div>
        </div>
      </dialog>
    </div>
  );
}
