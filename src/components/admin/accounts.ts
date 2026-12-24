import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  approveAccessRequest,
  deleteAccessRequest,
  fetchLinkedAccounts,
  isPermissionDenied,
  listRosterPeople,
  matchRequest,
  revokeAccess,
  setRequestStatus,
  type AccessRequest,
  type LinkedAccount,
  type RosterPerson,
} from '../../services/accessApproval';
import { buildPersonLockKey } from '../../utils/rosterIdentity';
import type { ConfirmDialogState } from '../AdminConfirmDialog';
import type { AdminConsole } from '../BureauAdminModal';

export const accountLabel = (email: string) =>
  email.endsWith('@vardiya112.app') ? `Kullanıcı adı: ${email.split('@')[0]}` : email || 'E-posta yok';

const keyOf = (unitId: string, name: string) => `${unitId}/${buildPersonLockKey(name)}`;

/** Onay penceresini açar; iş bitince pencereyi kapatır. */
export const askConfirm = (c: AdminConsole, dialog: Omit<ConfirmDialogState, 'onConfirm'>, task: () => Promise<unknown>) =>
  c.setConfirmDialog({
    ...dialog,
    onConfirm: async () => {
      c.setConfirmBusy(true);
      try {
        await task();
      } finally {
        c.setConfirmBusy(false);
        c.setConfirmDialog(null);
      }
    },
  });

export const accessErrorText = (err: unknown): string => {
  if (isPermissionDenied(err)) return 'Sunucu izin vermedi. Yeni erişim kuralları henüz yayınlanmamış olabilir.';
  const message = (err as Error)?.message || '';
  if (/^NEEDS_MANUAL_REVIEW/.test(message)) return 'Bu ad çizelgede birden fazla geçiyor. Önce personel listesini düzelt.';
  if (/^CONFLICT/.test(message)) return 'Bu hesap ya da kişi zaten bağlı. Önce eski bağlantıyı Onaylı hesaplar listesinden kaldır.';
  return 'İnternetini kontrol edip yeniden dene.';
};

/** Çizelgeyi hangi hesapların göreceğine ana yönetici karar verir. */
export const useAccounts = (c: AdminConsole) => {
  const enabled = c.isSuperAdmin && !c.isReadOnlyPreviewMode;
  const { allUnits, onTriggerToast } = c;
  const { requests } = c.access;
  const [linked, setLinked] = useState<LinkedAccount[]>([]);
  const [busyUid, setBusyUid] = useState('');

  const people = useMemo(() => listRosterPeople(allUnits), [allUnits]);
  const linkedKeys = useMemo(() => new Map(linked.map((l) => [`${l.unitId}/${l.personKey}`, l.uid])), [linked]);
  const pending = useMemo(() => (requests ?? []).filter((r) => r.status === 'PENDING'), [requests]);
  const rejected = useMemo(() => (requests ?? []).filter((r) => r.status === 'REJECTED'), [requests]);
  const freePeople = useMemo(
    () => people.map((p, index) => ({ ...p, index })).filter((p) => !linkedKeys.has(keyOf(p.unit.id, p.name))),
    [people, linkedKeys]
  );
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

  const refresh = useCallback(
    () => (enabled ? fetchLinkedAccounts(allUnits).then(setLinked).catch(() => {}) : Promise.resolve()),
    [allUnits, enabled]
  );
  useEffect(() => void refresh(), [refresh]);

  const run = async (uid: string, failTitle: string, task: () => Promise<unknown>) => {
    setBusyUid(uid);
    try {
      await task();
      return true;
    } catch (err) {
      onTriggerToast(failTitle, accessErrorText(err));
      return false;
    } finally {
      setBusyUid('');
      void refresh();
    }
  };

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
    askConfirm(
      c,
      {
        title: `${bulk.length} hesap onaylansın mı?`,
        description: 'E-posta adreslerinin bu kişilere ait olduğunu kontrol et.',
        details: bulk.map((r) => `${matches.get(r.uid)!.name}, ${accountLabel(r.email)}`),
        confirmLabel: 'Hepsini onayla',
        variant: 'primary',
      },
      async () => {
        let done = 0;
        let error: unknown = null;
        for (const request of bulk) {
          await approveAccessRequest(request, matches.get(request.uid)!).then(
            () => done++,
            (err) => (error = err)
          );
        }
        void refresh();
        if (done > 0) onTriggerToast('Hesaplar onaylandı', `${done} kişi çizelgeyi görebilir.`);
        if (error) onTriggerToast(`${bulk.length - done} hesap onaylanamadı`, accessErrorText(error));
      }
    );

  const revoke = (account: LinkedAccount) =>
    askConfirm(
      c,
      {
        title: `${account.name} için erişim kaldırılsın mı?`,
        description: 'Hesabı izin ve takas talebi gönderemez; sınırlama açıksa çizelgeyi de göremez. Geçmiş kayıtları silinmez.',
        confirmLabel: 'Erişimi kaldır',
        variant: 'danger',
      },
      async () => {
        if (await run(account.uid, 'Erişim kaldırılamadı', () => revokeAccess(account))) {
          onTriggerToast('Erişim kaldırıldı', account.name);
        }
      }
    );

  return {
    enabled,
    loading: requests === null,
    unavailable: c.access.unavailable,
    busyUid,
    people,
    linked,
    pending,
    rejected,
    freePeople,
    matches,
    bulk,
    approve,
    approveAll,
    revoke,
    reject: (r: AccessRequest) => run(r.uid, 'Talep reddedilemedi', () => setRequestStatus(r.uid, 'REJECTED')),
    reopen: (r: AccessRequest) => run(r.uid, 'Talep açılamadı', () => setRequestStatus(r.uid, 'PENDING')),
    remove: (r: AccessRequest) => run(r.uid, 'Kayıt silinemedi', () => deleteAccessRequest(r.uid)),
    accountOf: (unitId: string, name: string) => linked.find((l) => l.unitId === unitId && l.personKey === buildPersonLockKey(name)) ?? null,
    linkedCount: people.length - freePeople.length,
  };
};

export type Accounts = ReturnType<typeof useAccounts>;
