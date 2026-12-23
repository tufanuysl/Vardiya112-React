import React, { useRef, useState } from 'react';
import type { UnitLeaveRequestDoc } from '../types';
import { directlyApproved } from '../utils/directApproval';
import { trDateFormatter } from '../shiftEngine';

// The finalized request is the persistent notification. No second write or
// public announcement containing personal information is required.
export function DirectorNotices({ requests, groups, storageKey, preview }: {
  requests: UnitLeaveRequestDoc[];
  groups: number[];
  storageKey: string;
  preview: boolean;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [seen, setSeen] = useState<string[]>(() => {
    try {
      const ids = JSON.parse(localStorage.getItem(storageKey) || '[]');
      return Array.isArray(ids) ? ids : [];
    } catch { return []; }
  });
  const entries = requests.filter(r => groups.includes(r.groupIdx) && directlyApproved(r));
  const unread = entries.filter(r => !seen.includes(r.id));
  if (!entries.length) return null;
  return (
    <div className="shrink-0 bg-sky-950 text-white text-xs">
      <button type="button" className="w-full py-2 px-3 font-semibold" onClick={() => dialog.current?.showModal()}>
        {unread.length ? `${unread.length} yeni doğrudan müdür onayı` : 'Müdür onay bildirimleri'} · Görüntüle
      </button>
      <dialog ref={dialog} className="m-auto w-[94vw] max-w-lg rounded-2xl bg-white text-slate-900 max-h-[85dvh] p-5 backdrop:bg-black/60">
        <h2 className="text-base font-bold">Doğrudan müdür onayları</h2>
        <p className="my-2">Bilgilendirme amaçlıdır. Ek onay gerekmiyor.</p>
        {[...unread, ...entries.filter(r => seen.includes(r.id))].map(r => (
          <div key={r.id} className="py-3 border-t">
            <strong>{!seen.includes(r.id) && 'Yeni · '}{r.personName} · {r.type}</strong>
            <p>{trDateFormatter(r.startDate)} – {trDateFormatter(r.endDate || r.startDate)}</p>
            {r.swapWithPerson && <p>{r.swapWithPerson} · {trDateFormatter(r.swapTargetDate)}</p>}
            <p>{r.approvals?.director?.roleLabel} · {r.approvals?.director?.signedBy}</p>
          </div>
        ))}
        <div className="flex gap-3 mt-3">
          {!preview && unread.length > 0 && <button type="button" className="p-2 rounded-lg bg-sky-800 text-white" onClick={() => {
            const ids = Array.from(new Set([...seen, ...entries.map(r => r.id)]));
            setSeen(ids);
            try { localStorage.setItem(storageKey, JSON.stringify(ids)); } catch { /* Session only */ }
            dialog.current?.close();
          }}>Okundu işaretle</button>}
          <button type="button" className="p-2" onClick={() => dialog.current?.close()}>Kapat</button>
        </div>
      </dialog>
    </div>
  );
}
