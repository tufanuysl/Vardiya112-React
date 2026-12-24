import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Check, ChevronDown, Loader2, Trash2, UserX } from 'lucide-react';
import type { InstitutionUnitDoc } from '../types';
import {
  approveAccessRequest, deleteAccessRequest, fetchLinkedAccounts, isPermissionDenied, listRosterPeople, matchRequest, revokeAccess,
  setAccessPolicy, setRequestStatus, watchAccessPolicy,
  type AccessPolicy, type AccessRequest, type LinkedAccount, type RosterPerson,
} from '../services/accessApproval';
import { buildPersonLockKey } from '../utils/rosterIdentity';
import type { ConfirmDialogState } from './AdminConfirmDialog';

interface AccessApprovalSectionProps {
  isLight: boolean;
  actorUid: string;
  allUnits: InstitutionUnitDoc[];
  /** `null`: henüz yüklenmedi */
  requests: AccessRequest[] | null;
  unavailable: boolean;
  onOpenConfirmDialog: (dialog: ConfirmDialogState) => void;
  onCloseConfirmDialog: () => void;
  onSetConfirmBusy: (busy: boolean) => void;
  onTriggerToast: (title: string, message: string) => void;
}

const accountLabel = (email: string) =>
  email.endsWith('@vardiya112.app') ? `Kullanıcı adı: ${email.split('@')[0]}` : email || 'E-posta yok';
const placeOf = (p: RosterPerson) => `${p.unit.name} · ${p.groupIdx + 1}. Grup`;
const keyOf = (unitId: string, name: string) => `${unitId}/${buildPersonLockKey(name)}`;

const SwitchRow: React.FC<{ id: string; title: string; note: string; on: boolean; onClick: () => void; isLight: boolean }> = ({
  id, title, note, on, onClick, isLight,
}) => (
  <div className="p-4 flex items-center justify-between gap-4">
    <div className="min-w-0">
      <h3 id={`${id}-label`} className="text-sm font-bold">{title}</h3>
      <p className={`mt-0.5 text-xs ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>{note}</p>
    </div>
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-labelledby={`${id}-label`}
      onClick={onClick}
      className="min-h-11 min-w-12 grid place-items-center shrink-0 cursor-pointer"
    >
      <span className={`w-12 h-7 rounded-full p-0.5 transition-colors ${on ? 'bg-emerald-600' : isLight ? 'bg-slate-300' : 'bg-slate-600'}`}>
        <span className={`block w-6 h-6 rounded-full bg-white shadow transition-transform ${on ? 'translate-x-5' : ''}`} />
      </span>
    </button>
  </div>
);

/** Personel > Hesap onayı: çizelgeyi hangi hesapların göreceğine ana yönetici karar verir. */
export const AccessApprovalSection: React.FC<AccessApprovalSectionProps> = ({
  isLight, actorUid, allUnits, requests, unavailable, onOpenConfirmDialog, onCloseConfirmDialog, onSetConfirmBusy, onTriggerToast,
}) => {
  const [{ approvedOnly, provinceOnly }, setPolicy] = useState<AccessPolicy>({ approvedOnly: false, provinceOnly: false });
  const [linked, setLinked] = useState<LinkedAccount[]>([]);
  const [busyUid, setBusyUid] = useState('');
  const [picked, setPicked] = useState<Record<string, string>>({});

  const people = useMemo(() => listRosterPeople(allUnits), [allUnits]);
  const linkedKeys = useMemo(() => new Map(linked.map((l) => [`${l.unitId}/${l.personKey}`, l.uid])), [linked]);
  const pending = useMemo(() => (requests ?? []).filter((r) => r.status === 'PENDING'), [requests]);
  const rejected = useMemo(() => (requests ?? []).filter((r) => r.status === 'REJECTED'), [requests]);
  const freePeople = useMemo(
    () => people.map((p, index) => ({ ...p, index })).filter((p) => !linkedKeys.has(keyOf(p.unit.id, p.name))),
    [people, linkedKeys]
  );

  const refreshLinked = useCallback(
    () => fetchLinkedAccounts(allUnits).then(setLinked).catch(() => {}),
    [allUnits]
  );
  useEffect(() => void refreshLinked(), [refreshLinked]);
  useEffect(() => watchAccessPolicy(setPolicy), []);
  const cityCount = useMemo(() => new Set(allUnits.map((u) => u.city)).size, [allUnits]);

  const matches = useMemo(() => new Map(pending.map((r) => [r.uid, matchRequest(r, people)])), [pending, people]);
  // Ad herkesçe yazılabilir; toplu onaya yalnız e-postası doğrulanmış ve aynı kişi için tek olan talepler girer.
  const bulk = useMemo(() => {
    const keys = pending.map((r) => {
      const person = matches.get(r.uid);
      return person ? keyOf(person.unit.id, person.name) : '';
    });
    return pending.filter(
      (r, i) => r.emailVerified && keys[i] && !linkedKeys.has(keys[i]) && keys.filter((k) => k === keys[i]).length === 1
    );
  }, [pending, matches, linkedKeys]);

  const failed = (title: string, err: unknown) =>
    onTriggerToast(
      title,
      isPermissionDenied(err)
        ? 'Yeni Firestore kuralları henüz yayınlanmamış olabilir.'
        : /^NEEDS_MANUAL_REVIEW/.test((err as Error)?.message)
          ? 'Bu ad çizelgede birden fazla geçiyor. Önce personel listesini düzelt.'
          : /^CONFLICT/.test((err as Error)?.message)
            ? 'Bu hesap ya da kişi zaten bağlı. Önce eski bağlantıyı “Onaylı hesaplar”dan kaldır.'
            : 'İnternetini kontrol edip yeniden dene.'
    );

  const run = async (uid: string, title: string, task: () => Promise<unknown>) => {
    setBusyUid(uid);
    try {
      await task();
      return true;
    } catch (err) {
      failed(title, err);
      return false;
    } finally {
      setBusyUid('');
      void refreshLinked();
    }
  };

  const confirm = (dialog: Omit<ConfirmDialogState, 'onConfirm'>, task: () => Promise<void>) =>
    onOpenConfirmDialog({
      ...dialog,
      onConfirm: async () => {
        onSetConfirmBusy(true);
        try {
          await task();
        } finally {
          onSetConfirmBusy(false);
          onCloseConfirmDialog();
        }
      },
    });

  const approve = async (request: AccessRequest, person: RosterPerson) => {
    const owner = linkedKeys.get(keyOf(person.unit.id, person.name));
    if (owner && owner !== request.uid) {
      onTriggerToast('Bu kişi başka bir hesaba bağlı', 'Önce o hesabın erişimini kaldır.');
      return;
    }
    if (await run(request.uid, 'Hesap onaylanamadı', () => approveAccessRequest(request, person))) {
      onTriggerToast('Hesap onaylandı', `${person.name} çizelgeyi görebilir.`);
    }
  };

  const approveAll = () =>
    confirm(
      {
        title: `${bulk.length} hesap onaylansın mı?`,
        description: 'E-posta adreslerinin bu kişilere ait olduğunu kontrol et.',
        details: bulk.map((r) => `${matches.get(r.uid)!.name} · ${accountLabel(r.email)}`),
        confirmLabel: 'Hepsini onayla',
        variant: 'primary',
      },
      async () => {
        let done = 0;
        let error: unknown = null;
        for (const request of bulk) {
          await approveAccessRequest(request, matches.get(request.uid)!).then(() => done++, (err) => (error = err));
        }
        void refreshLinked();
        if (done > 0) onTriggerToast('Hesaplar onaylandı', `${done} kişi çizelgeyi görebilir.`);
        if (error) failed(`${bulk.length - done} hesap onaylanamadı`, error);
      }
    );

  const toggle = () => {
    const linkedCount = people.length - freePeople.length;
    confirm(
      approvedOnly
        ? {
            title: 'Çizelge herkese açılsın mı?',
            description: 'Uygulamada oturum açan herkes, onaylı olmasa da çizelgeyi görebilecek.',
            confirmLabel: 'Aç',
            variant: 'warning',
          }
        : {
            title: 'Yalnız onaylı hesaplar görsün mü?',
            description: 'Onaysız hesaplar, sen onaylayana kadar çizelgeyi göremeyecek.',
            details: [
              `Çizelgedeki ${people.length} kişiden ${linkedCount} kişinin hesabı onaylı`,
              `${pending.length} kişi onay bekliyor`,
              'Uygulamasını güncellemeyen kişilerin talebi buraya düşmez',
            ],
            confirmLabel: 'Sınırla',
            variant: 'primary',
          },
      async () => {
        try {
          await setAccessPolicy({ approvedOnly: !approvedOnly, provinceOnly: false }, actorUid);
          onTriggerToast(
            approvedOnly ? 'Çizelge oturum açan herkese açık' : 'Çizelge sınırlandı',
            approvedOnly ? 'Hesap onayı aranmıyor.' : 'Yalnız onaylı personel ve yöneticiler görebilir.'
          );
        } catch (err) {
          failed('Ayar değiştirilemedi', err);
        }
      }
    );
  };

  const toggleProvince = () =>
    confirm(
      provinceOnly
        ? {
            title: 'İller birbirini görsün mü?',
            description: 'Onaylı herkes bütün illerin çizelgesini görebilecek.',
            confirmLabel: 'Aç',
            variant: 'warning',
          }
        : {
            title: 'Herkes yalnız kendi ilini görsün mü?',
            description: 'Personel bağlı olduğu ili, yöneticiler görevli oldukları illeri görecek.',
            details: ['Süper yöneticiler bütün illeri görmeye devam eder', 'Uygulamasını güncellemeyen kişiler çizelgeyi göremez'],
            confirmLabel: 'İlleri ayır',
            variant: 'primary',
          },
      async () => {
        try {
          await setAccessPolicy({ approvedOnly, provinceOnly: !provinceOnly }, actorUid);
          onTriggerToast(provinceOnly ? 'İller birbirini görüyor' : 'İller ayrıldı', provinceOnly ? 'Onaylı herkes bütün illeri görür.' : 'Herkes kendi ilini görür.');
        } catch (err) {
          failed('Ayar değiştirilemedi', err);
        }
      }
    );

  const card = `rounded-2xl border ${isLight ? 'bg-white border-slate-200 text-slate-900 shadow-xs' : 'bg-[#0F172A] border-slate-800 text-slate-100'}`;
  const muted = isLight ? 'text-slate-600' : 'text-slate-400';
  const line = isLight ? 'border-slate-200' : 'border-slate-800';
  const primary = 'min-h-11 px-4 rounded-xl bg-emerald-700 hover:bg-emerald-600 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50';
  const quiet = `min-h-11 px-4 rounded-xl border text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 ${
    isLight ? 'bg-white hover:bg-slate-50 border-slate-300 text-slate-700' : 'bg-[#090D16] hover:bg-slate-800 border-slate-700 text-slate-200'
  }`;

  const list = (title: string, count: number, rows: React.ReactNode) =>
    count > 0 && (
      <details className={`group ${card}`}>
        <summary className="min-h-12 px-4 flex items-center justify-between gap-2 cursor-pointer list-none [&::-webkit-details-marker]:hidden text-sm font-bold">
          <span>
            {title} <span className={`tabular-nums ${muted}`}>({count})</span>
          </span>
          <ChevronDown className="w-4 h-4 transition-transform group-open:rotate-180" aria-hidden="true" />
        </summary>
        <ul>{rows}</ul>
      </details>
    );

  if (unavailable) {
    return (
      <div className={`${card} p-4 text-sm`} role="status">
        <p className="font-bold">Hesap onayı henüz kullanılamıyor</p>
        <p className={`mt-1 ${muted}`}>Yeni Firestore kuralları yayınlanınca burası açılır.</p>
      </div>
    );
  }

  return (
    <div className="space-y-4 animate-fade-in">
      <div className={card}>
        <SwitchRow
          id="approved-only"
          title="Yalnız onaylı hesaplar görsün"
          note={approvedOnly ? 'Çizelgeyi onaylı personel ve yöneticiler görüyor.' : 'Şu an oturum açan herkes çizelgeyi görebilir.'}
          on={approvedOnly}
          onClick={toggle}
          isLight={isLight}
        />
        {approvedOnly && (cityCount > 1 || provinceOnly) && (
          <div className={`border-t ${line}`}>
            <SwitchRow
              id="province-only"
              title="Herkes yalnız kendi ilini görsün"
              note={provinceOnly ? 'Personel kendi ilini, yöneticiler görevli oldukları illeri görüyor.' : 'Şu an onaylı herkes bütün illeri görebilir.'}
              on={provinceOnly}
              onClick={toggleProvince}
              isLight={isLight}
            />
          </div>
        )}
      </div>

      <section className={card} aria-label="Onay bekleyen hesaplar">
        <div className="p-4 flex items-center justify-between gap-3">
          <h3 className="text-sm font-bold">
            Onay bekleyenler <span className={`tabular-nums ${muted}`}>({pending.length})</span>
          </h3>
          {bulk.length > 1 && (
            <button type="button" className={primary} onClick={approveAll}>
              <Check className="w-4 h-4" aria-hidden="true" />
              {bulk.length} hesabı onayla
            </button>
          )}
        </div>
        {requests === null ? (
          <p className={`px-4 pb-4 text-xs flex items-center gap-2 ${muted}`}>
            <Loader2 className="w-4 h-4 motion-safe:animate-spin" aria-hidden="true" /> Yükleniyor
          </p>
        ) : pending.length === 0 ? (
          <p className={`px-4 pb-4 text-xs ${muted}`}>Bekleyen talep yok. Personel uygulamayı açınca talebi buraya düşer.</p>
        ) : (
          <ul>
            {pending.map((request) => {
              const match = matches.get(request.uid) ?? null;
              const person = match ?? people[Number(picked[request.uid] || -1)] ?? null;
              const busy = busyUid === request.uid;
              return (
                <li key={request.uid} className={`p-4 border-t space-y-3 ${line}`}>
                  <div className="min-w-0">
                    <p className="text-sm font-bold break-words">{request.name}</p>
                    <p className={`text-xs break-all ${muted}`}>{accountLabel(request.email)}</p>
                    {match ? (
                      <p className={`mt-1 text-xs font-semibold ${isLight ? 'text-emerald-700' : 'text-emerald-300'}`}>{placeOf(match)}</p>
                    ) : (
                      <p className={`mt-1 text-xs font-semibold ${isLight ? 'text-amber-700' : 'text-amber-300'}`}>
                        Çizelgede bu adla tek bir kişi bulunamadı. Kim olduğunu seç.
                      </p>
                    )}
                    {!request.emailVerified && (
                      <p className={`mt-1 text-xs font-semibold ${isLight ? 'text-amber-700' : 'text-amber-300'}`}>
                        E-postası doğrulanmamış. Onaylamadan önce kişiye sor.
                      </p>
                    )}
                  </div>
                  {!match && (
                    <select
                      aria-label={`${request.name} hangi personel?`}
                      value={picked[request.uid] ?? ''}
                      onChange={(e) => setPicked((prev) => ({ ...prev, [request.uid]: e.target.value }))}
                      className={`w-full h-11 px-3 rounded-xl border text-sm ${isLight ? 'bg-white border-slate-300' : 'bg-[#090D16] border-slate-700'}`}
                    >
                      <option value="">Personel seç</option>
                      {allUnits.map((unit) => (
                        <optgroup key={unit.id} label={unit.name}>
                          {freePeople.filter((p) => p.unit.id === unit.id).map((p) => (
                            <option key={p.index} value={p.index}>{`${p.name} · ${p.groupIdx + 1}. Grup`}</option>
                          ))}
                        </optgroup>
                      ))}
                    </select>
                  )}
                  <div className="grid grid-cols-2 gap-2">
                    <button type="button" className={primary} disabled={!person || Boolean(busyUid)} onClick={() => person && void approve(request, person)}>
                      {busy ? <Loader2 className="w-4 h-4 motion-safe:animate-spin" aria-hidden="true" /> : <Check className="w-4 h-4" aria-hidden="true" />}
                      Onayla
                    </button>
                    <button
                      type="button"
                      className={quiet}
                      disabled={Boolean(busyUid)}
                      onClick={() => void run(request.uid, 'Talep reddedilemedi', () => setRequestStatus(request.uid, 'REJECTED'))}
                    >
                      Reddet
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {list(
        'Onaylı hesaplar',
        linked.length,
        linked.map((account) => (
          <li key={`${account.unitId}/${account.personKey}`} className={`px-4 py-2 border-t flex items-center justify-between gap-3 ${line}`}>
            <div className="min-w-0">
              <p className="text-sm font-semibold break-words">{account.name}</p>
              <p className={`text-xs ${muted}`}>{allUnits.find((u) => u.id === account.unitId)?.name}</p>
            </div>
            <button
              type="button"
              className={quiet}
              disabled={Boolean(busyUid)}
              onClick={() =>
                confirm(
                  {
                    title: `${account.name} için erişim kaldırılsın mı?`,
                    description: 'Hesabı izin talebi ve takas gönderemez; sınırlama açıksa çizelgeyi de göremez. Geçmiş kayıtları silinmez.',
                    confirmLabel: 'Erişimi kaldır',
                    variant: 'danger',
                  },
                  async () => {
                    if (await run(account.uid, 'Erişim kaldırılamadı', () => revokeAccess(account))) {
                      onTriggerToast('Erişim kaldırıldı', account.name);
                    }
                  }
                )
              }
            >
              <UserX className="w-4 h-4" aria-hidden="true" />
              Kaldır
            </button>
          </li>
        ))
      )}

      {list(
        'Reddedilenler',
        rejected.length,
        rejected.map((request) => (
          <li key={request.uid} className={`px-4 py-2 border-t flex items-center justify-between gap-3 ${line}`}>
            <div className="min-w-0">
              <p className="text-sm font-semibold break-words">{request.name}</p>
              <p className={`text-xs break-all ${muted}`}>{accountLabel(request.email)}</p>
            </div>
            <div className="flex gap-2 shrink-0">
              <button
                type="button"
                className={quiet}
                disabled={Boolean(busyUid)}
                onClick={() => void run(request.uid, 'Talep açılamadı', () => setRequestStatus(request.uid, 'PENDING'))}
              >
                Yeniden aç
              </button>
              <button
                type="button"
                className={quiet}
                aria-label={`${request.name} kaydını sil`}
                disabled={Boolean(busyUid)}
                onClick={() => void run(request.uid, 'Kayıt silinemedi', () => deleteAccessRequest(request.uid))}
              >
                <Trash2 className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </li>
        ))
      )}
    </div>
  );
};
