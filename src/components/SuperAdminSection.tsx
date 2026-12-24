import React, { useEffect, useState } from 'react';
import { Loader2, Plus, UserX } from 'lucide-react';
import { addSuperAdmin, removeSuperAdmin, watchSuperAdmins, type SuperAdmin } from '../services/superAdmins';
import { isPermissionDenied } from '../utils/permissionDenied';
import type { ConfirmDialogState } from './AdminConfirmDialog';

interface SuperAdminSectionProps {
  isLight: boolean;
  onOpenConfirmDialog: (dialog: ConfirmDialogState) => void;
  onCloseConfirmDialog: () => void;
  onSetConfirmBusy: (busy: boolean) => void;
  onTriggerToast: (title: string, message: string) => void;
}

/** Yönetici Atamaları > Süper yöneticiler. Yalnız ana yönetici görür. */
export const SuperAdminSection: React.FC<SuperAdminSectionProps> = ({
  isLight, onOpenConfirmDialog, onCloseConfirmDialog, onSetConfirmBusy, onTriggerToast,
}) => {
  const [list, setList] = useState<SuperAdmin[] | null>(null);
  const [unavailable, setUnavailable] = useState(false);
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');

  useEffect(() => watchSuperAdmins(setList, () => setUnavailable(true)), []);

  const message = (err: unknown) =>
    isPermissionDenied(err) ? 'Yeni Firestore kuralları henüz yayınlanmamış olabilir.' : (err as Error)?.message || 'İnternetini kontrol edip yeniden dene.';

  const confirm = (dialog: Omit<ConfirmDialogState, 'onConfirm'>, task: () => Promise<void>) =>
    onOpenConfirmDialog({
      ...dialog,
      onConfirm: async () => {
        onSetConfirmBusy(true);
        setError('');
        try {
          await task();
        } catch (err) {
          setError(message(err));
        } finally {
          onSetConfirmBusy(false);
          onCloseConfirmDialog();
        }
      },
    });

  const add = (event: React.FormEvent) => {
    event.preventDefault();
    confirm(
      {
        title: `${name.trim()} süper yönetici olsun mu?`,
        description: `${email.trim()} hesabı bütün illerde yetkili olacak.`,
        details: [
          'Bütün kurumları, personeli, izin ve raporları görür ve değiştirir',
          'Yönetici atar, hesap onaylar, uygulama güncellemesi yayınlar',
          'Süper yönetici ekleyip kaldıramaz, vekâleten işlem yapamaz',
        ],
        confirmLabel: 'Süper yönetici yap',
        variant: 'warning',
      },
      async () => {
        await addSuperAdmin(name, email);
        onTriggerToast('Süper yönetici eklendi', `${name.trim()} bu e-postayla girince yetkisi açılır.`);
        setName('');
        setEmail('');
        setAdding(false);
      }
    );
  };

  const remove = (admin: SuperAdmin) =>
    confirm(
      {
        title: `${admin.name} artık süper yönetici olmasın mı?`,
        description: 'Yetkisi hemen kapanır. Varsa öteki yönetici görevleri kalır.',
        confirmLabel: 'Kaldır',
        variant: 'danger',
      },
      async () => {
        await removeSuperAdmin(admin.email);
        onTriggerToast('Süper yönetici kaldırıldı', admin.name);
      }
    );

  const muted = isLight ? 'text-slate-600' : 'text-slate-400';
  const line = isLight ? 'border-slate-200' : 'border-slate-800';
  const field = `w-full min-h-11 px-3 rounded-xl border text-sm ${isLight ? 'bg-white border-slate-300 text-slate-900' : 'bg-[#090D16] border-slate-700 text-white'}`;
  const quiet = `min-h-11 px-4 rounded-xl border text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer ${
    isLight ? 'bg-white hover:bg-slate-50 border-slate-300 text-slate-700' : 'bg-[#090D16] hover:bg-slate-800 border-slate-700 text-slate-200'
  }`;

  return (
    <section
      aria-labelledby="super-admins-title"
      className={`rounded-2xl border ${isLight ? 'bg-white border-slate-200 text-slate-900 shadow-xs' : 'bg-[#0F172A] border-slate-800 text-slate-100'}`}
    >
      <div className="p-4 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h3 id="super-admins-title" className="text-sm font-bold">Süper yöneticiler</h3>
          <p className={`mt-0.5 text-xs ${muted}`}>Bütün illerde yetkilidir. Yalnız sen ekleyip kaldırabilirsin.</p>
        </div>
        {!adding && !unavailable && (
          <button type="button" className={quiet} onClick={() => setAdding(true)}>
            <Plus className="w-4 h-4" aria-hidden="true" /> Ekle
          </button>
        )}
      </div>

      {error && <p role="alert" className={`px-4 pb-3 text-xs font-semibold ${isLight ? 'text-rose-700' : 'text-rose-300'}`}>{error}</p>}

      {adding && (
        <form onSubmit={add} className={`p-4 border-t space-y-3 ${line}`}>
          <label className="block text-xs font-bold">
            Ad soyad
            <input className={`mt-1 ${field}`} value={name} onChange={(e) => setName(e.target.value)} maxLength={100} required autoComplete="off" />
          </label>
          <label className="block text-xs font-bold">
            Giriş yaptığı e-posta
            <input className={`mt-1 ${field}`} type="email" value={email} onChange={(e) => setEmail(e.target.value)} maxLength={120} required autoComplete="off" />
          </label>
          <div className="grid grid-cols-2 gap-2">
            <button type="submit" className="min-h-11 px-4 rounded-xl bg-emerald-700 hover:bg-emerald-600 text-white text-xs font-bold cursor-pointer">Devam</button>
            <button type="button" className={quiet} onClick={() => setAdding(false)}>Vazgeç</button>
          </div>
        </form>
      )}

      {unavailable ? (
        <p className={`px-4 pb-4 text-xs ${muted}`}>Yeni Firestore kuralları yayınlanınca burası açılır.</p>
      ) : list === null ? (
        <p className={`px-4 pb-4 text-xs flex items-center gap-2 ${muted}`}>
          <Loader2 className="w-4 h-4 motion-safe:animate-spin" aria-hidden="true" /> Yükleniyor
        </p>
      ) : list.length === 0 ? (
        !adding && <p className={`px-4 pb-4 text-xs ${muted}`}>Şu an senden başka süper yönetici yok.</p>
      ) : (
        <ul>
          {list.map((admin) => (
            <li key={admin.email} className={`px-4 py-2 border-t flex items-center justify-between gap-3 ${line}`}>
              <div className="min-w-0">
                <p className="text-sm font-semibold break-words">{admin.name}</p>
                <p className={`text-xs break-all ${muted}`}>{admin.email}</p>
              </div>
              <button type="button" className={quiet} aria-label={`${admin.name} kaydını kaldır`} onClick={() => remove(admin)}>
                <UserX className="w-4 h-4" aria-hidden="true" /> Kaldır
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
};
