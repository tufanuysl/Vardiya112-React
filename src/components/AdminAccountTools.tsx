import React, { useEffect, useState } from 'react';
import type { AdminPermissionKey, AuthorizedAdminDoc } from '../types';
import {
  changeAdminAccounts,
  watchAdminEvents,
  type AdminChange,
  type AdminEvent,
} from '../services/institutionUnitService';
import { getAdminRoleMeta } from '../utils/approvalWorkflow';

export function accountStatus(a: AuthorizedAdminDoc) {
  if (a.suspended) return 'Askıda';
  if (a.startsAtMs && a.startsAtMs > Date.now()) return 'Planlandı';
  if (a.endsAtMs && a.endsAtMs <= Date.now()) return 'Süresi doldu';
  return 'Aktif';
}

export function AdminAccountTools({
  accounts,
  selected,
  clear,
  labels,
}: {
  accounts: AuthorizedAdminDoc[];
  selected: string[];
  clear: () => void;
  labels: Readonly<Record<AdminPermissionKey, string>>;
}) {
  const [events, setEvents] = useState<AdminEvent[]>([]);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [owner, setOwner] = useState('');
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [permission, setPermission] = useState<AdminPermissionKey>('admin.create');
  useEffect(() => watchAdminEvents(setEvents, () => setMessage('İşlem geçmişi yüklenemedi.')), []);
  async function apply(change: AdminChange, label: string) {
    if (
      !window.confirm(
        label + '\nSeçilen hesapların tüm görevleri etkilenir.\n' + selected.join('\n'),
      )
    )
      return;
    setBusy(true);
    try {
      await changeAdminAccounts(selected, change);
      clear();
      setMessage('İşlem tamamlandı.');
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'İşlem kaydedilemedi.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="space-y-3 text-xs">
      <details className="rounded-lg border border-slate-500/30 p-3">
        <summary className="cursor-pointer font-semibold">
          Hesap işlemleri • {selected.length} seçili
        </summary>
        <p className="my-2">
          Listeden en fazla 50 hesap seçin. Süre, askıya alma ve izin kaldırma tüm görevleri
          etkiler.
        </p>
        <fieldset
          disabled={busy || !selected.length}
          className="grid gap-3 disabled:opacity-50 [&_button]:rounded-lg [&_button]:bg-sky-700 [&_button]:text-white [&_button]:p-2 [&_input]:p-2 [&_select]:p-2 [&_select]:text-black [&_input]:text-black"
        >
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => apply({ kind: 'status', suspended: true }, 'Askıya al')}
            >
              Askıya al
            </button>
            <button
              type="button"
              onClick={() => apply({ kind: 'status', suspended: false }, 'Askıyı kaldır')}
            >
              Askıyı kaldır
            </button>
          </div>
          <label>
            Başlangıç (boşsa hemen){' '}
            <input type="datetime-local" value={start} onChange={(e) => setStart(e.target.value)} />
          </label>
          <label>
            Bitiş (boşsa süresiz){' '}
            <input type="datetime-local" value={end} onChange={(e) => setEnd(e.target.value)} />
          </label>
          <button
            type="button"
            onClick={() =>
              apply(
                {
                  kind: 'period',
                  startsAtMs: start ? Date.parse(start) : 0,
                  endsAtMs: end ? Date.parse(end) : Number.MAX_SAFE_INTEGER,
                },
                (start || 'Şimdi') + ' → ' + (end || 'Süresiz'),
              )
            }
          >
            Görev süresini kaydet
          </button>
          <select
            aria-label="Yeni sorumlu"
            value={owner}
            onChange={(e) => setOwner(e.target.value)}
          >
            <option value="">Yeni yönetim sorumlusu seçin</option>
            {accounts
              .filter(
                (a) =>
                  !selected.includes(a.email) &&
                  a.permissions?.includes('admin.create') &&
                  accountStatus(a) === 'Aktif',
              )
              .map((a) => (
                <option key={a.email} value={a.email}>
                  {a.email}
                </option>
              ))}
          </select>
          <button
            type="button"
            disabled={!owner}
            onClick={() => apply({ kind: 'transfer', owner }, 'Sorumluluğu devret → ' + owner)}
          >
            Yönetimi devret
          </button>
          <select
            aria-label="Kaldırılacak izin"
            value={permission}
            onChange={(e) => setPermission(e.target.value as AdminPermissionKey)}
          >
            {Object.entries(labels).map(([key, label]) => (
              <option value={key} key={key}>
                {label}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() =>
              apply({ kind: 'revoke', permission }, 'İzni kaldır • ' + labels[permission])
            }
          >
            Seçilenlerden izni kaldır
          </button>
        </fieldset>
      </details>
      <details>
        <summary className="cursor-pointer">Yönetici işlem geçmişi • Son 100 işlem</summary>
        {events.map((e, i) => (
          <details key={i} className="border-b border-slate-500/30 py-2 break-words">
            <summary>
              {e.at?.toDate().toLocaleString('tr-TR')} • {e.target} • {e.action}
            </summary>
            <p>İşlemi yapan {e.actor}</p>
            {[e.before, e.after].map((tasks, j) => (
              <div key={j}>
                <strong>{j ? 'Sonra' : 'Önce'}</strong>
                {Array.isArray(tasks) &&
                  tasks.map((t) => (
                    <p key={t.id}>
                      {t.city} {t.unitCode} • {getAdminRoleMeta(t.adminRole).label} •{' '}
                      {t.permissions.map((k) => labels[k as AdminPermissionKey]).join(', ')}
                    </p>
                  ))}
              </div>
            ))}
          </details>
        ))}
      </details>
      <p role="status">{message}</p>
    </div>
  );
}
