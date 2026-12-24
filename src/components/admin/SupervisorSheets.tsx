import React from 'react';
import type { AdminConsole } from '../BureauAdminModal';
import { Btn, CheckRow, Field, Notice, Segmented, Select, Sheet, TextInput } from './ui';

const Footer: React.FC<{ saving: boolean; disabled?: boolean; onCancel: () => void; onSave: () => void }> = ({ saving, disabled, onCancel, onSave }) => (
  <div className="flex gap-2.5 sm:justify-end">
    <Btn className="flex-1 sm:flex-none" disabled={saving} onClick={onCancel}>
      Vazgeç
    </Btn>
    <Btn kind="green" className="flex-1 sm:flex-none" busy={saving} disabled={disabled} onClick={onSave}>
      Kaydet
    </Btn>
  </div>
);

const GrantFields: React.FC<{
  checked: boolean;
  email: string;
  onChecked: (on: boolean) => void;
  onEmail: (email: string) => void;
}> = ({ checked, email, onChecked, onEmail }) => (
  <>
    <CheckRow checked={checked} onChange={onChecked}>
      Yönetici paneline girebilsin ve onay verebilsin
    </CheckRow>
    {checked && (
      <Field label="Google hesabının e-postası">
        <TextInput type="email" inputMode="email" autoComplete="off" value={email} placeholder="ad.soyad@gmail.com" onChange={(e) => onEmail(e.target.value)} />
      </Field>
    )}
  </>
);

/** Grup sorumlusu yapma penceresi */
export const GroupSupervisorSheet: React.FC<{ c: AdminConsole }> = ({ c }) => {
  const m = c.gsAssignModal;
  if (!m) return null;
  const set = (patch: Partial<typeof m>) => c.setGsAssignModal((prev) => (prev ? { ...prev, ...patch, error: '' } : prev));
  const close = () => !m.saving && c.setGsAssignModal(null);
  const group = c.groupNames[m.gIdx] || `${m.gIdx + 1}. Grup`;
  return (
    <Sheet
      isLight={c.isLight}
      title={m.mIdx === 0 ? 'Grup sorumlusunun yetkisi' : 'Grup sorumlusu yap'}
      onClose={close}
      footer={
        <Footer
          saving={m.saving}
          disabled={m.mIdx === 0 && (!c.canManageAdmins || !m.alsoGrantAdminAuth)}
          onCancel={close}
          onSave={() => void c.handleConfirmAssignGroupSupervisor()}
        />
      }
    >
      <p className="text-[15px] leading-relaxed">
        {m.mIdx === 0
          ? `${m.personName}, ${group} listesinin ilk sırasında olduğu için grup sorumlusu.`
          : `${m.personName}, ${group} listesinde ilk sıraya geçer. Şimdiki sorumlu ikinci sıraya iner ve yardımcısı olur.`}
      </p>
      {c.canManageAdmins ? (
        <GrantFields
          checked={m.alsoGrantAdminAuth}
          email={m.email}
          onChecked={(alsoGrantAdminAuth) => set({ alsoGrantAdminAuth })}
          onEmail={(email) => set({ email })}
        />
      ) : (
        <Notice>Onay yetkisini, yönetici ekleme yetkisi olan biri verebilir.</Notice>
      )}
      {m.error && <Notice tone="error">{m.error}</Notice>}
    </Sheet>
  );
};

/** Güvenlik ve teknik gibi kişi kişi çalışan birimlerde birim sorumlusu seçme penceresi */
export const UnitSupervisorSheet: React.FC<{ c: AdminConsole }> = ({ c }) => {
  const m = c.unitSupervisorModal;
  if (!m) return null;
  const set = (patch: Partial<typeof m>) => c.setUnitSupervisorModal((prev) => (prev ? { ...prev, ...patch, error: '' } : prev));
  const close = () => !m.saving && c.setUnitSupervisorModal(null);
  const emailOf = (name: string) => c.allAuthorizedAdmins.find((a) => a.name === name)?.email || m.email;
  return (
    <Sheet
      isLight={c.isLight}
      title="Birim sorumlusu"
      onClose={close}
      footer={<Footer saving={m.saving} onCancel={close} onSave={() => void c.handleConfirmUnitSupervisor()} />}
    >
      <Segmented
        label="Sorumlu kim?"
        value={m.mode}
        options={[
          { id: 'shift_member', label: 'Nöbet tutan biri' },
          { id: 'external', label: 'Nöbet tutmayan biri' },
        ]}
        onChange={(mode) => set({ mode })}
      />
      {m.mode === 'shift_member' ? (
        <Field label="Kim?">
          <Select value={m.selectedMemberName} onChange={(e) => set({ selectedMemberName: e.target.value, email: emailOf(e.target.value) })}>
            <option value="">Kişi seç</option>
            {c.flatPersonnelList.map((p, i) => (
              <option key={`${p.name}-${i}`} value={p.name}>
                {p.name}
              </option>
            ))}
          </Select>
        </Field>
      ) : (
        <Field label="Adı soyadı">
          <TextInput value={m.externalName} maxLength={80} onChange={(e) => set({ externalName: e.target.value })} />
        </Field>
      )}
      {c.canManageAdmins && (
        <GrantFields
          checked={m.alsoGrantAdminAuth}
          email={m.email}
          onChecked={(alsoGrantAdminAuth) => set({ alsoGrantAdminAuth })}
          onEmail={(email) => set({ email })}
        />
      )}
      {m.error && <Notice tone="error">{m.error}</Notice>}
    </Sheet>
  );
};
