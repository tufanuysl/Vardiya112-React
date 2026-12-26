import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { CONTACT_EMAIL } from '../../legal/privacyContact';
import { signOutBureau } from '../../firebase';
import { currentUserHasPassword, deleteMyAccount, ReloginNeededError } from '../../services/privacy/accountDeletion';
import { Btn, CheckRow, Field, Notice, Sheet, TextInput } from '../admin/ui';

/** Ayarlar > Gizlilik ve KVKK > Hesabımı sil. Apple ve Google, hesap silmenin uygulama içinden başlamasını ister. */
export const useDeleteAccount = ({
  isLight,
  isAdmin,
  securityUnitId,
  onFeedback,
}: {
  isLight: boolean;
  /** Yönetici hesabı buradan silinmez; yetkisi önce kaldırılmalı */
  isAdmin: boolean;
  securityUnitId: string | null;
  onFeedback: (title: string, message: string) => void;
}): { open: () => void; sheet: React.ReactNode } => {
  const [opened, setOpened] = useState(false);
  return {
    open: () => setOpened(true),
    sheet: opened
      ? createPortal(
          <DeleteAccountSheet
            isLight={isLight}
            isAdmin={isAdmin}
            securityUnitId={securityUnitId}
            onDeleted={(skipped) => {
              setOpened(false);
              onFeedback(
                'Hesabın silindi',
                skipped.length
                  ? `Silinemeyenler (${skipped.join(', ')}) için ${CONTACT_EMAIL} adresine yazabilirsin.`
                  : 'Giriş hesabın ve kişisel kayıtların silindi.'
              );
            }}
            onClose={() => setOpened(false)}
          />,
          document.body
        )
      : null,
  };
};

const DeleteAccountSheet: React.FC<{
  isLight: boolean;
  isAdmin: boolean;
  securityUnitId: string | null;
  onDeleted: (skipped: string[]) => void;
  onClose: () => void;
}> = ({ isLight, isAdmin, securityUnitId, onDeleted, onClose }) => {
  const [understood, setUnderstood] = useState(false);
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [relogin, setRelogin] = useState(false);
  const hasPassword = currentUserHasPassword();

  const remove = async () => {
    setBusy(true);
    setError('');
    setRelogin(false);
    try {
      const { skipped } = await deleteMyAccount({ password, securityUnitId });
      onDeleted(skipped);
    } catch (err) {
      setRelogin(err instanceof ReloginNeededError);
      setError((err as Error).message);
      setBusy(false);
    }
  };

  return (
    <Sheet
      title="Hesabımı sil"
      note="Geri alınamaz"
      isLight={isLight}
      layer="z-[120]"
      onClose={onClose}
      footer={
        isAdmin ? (
          <Btn kind="outline" onClick={onClose}>
            Kapat
          </Btn>
        ) : relogin ? (
          <Btn kind="outline" onClick={() => void signOutBureau()}>
            Çıkış yap
          </Btn>
        ) : (
          <Btn kind="dangerSolid" big busy={busy} disabled={!understood || (hasPassword && !password)} onClick={() => void remove()}>
            Hesabımı kalıcı olarak sil
          </Btn>
        )
      }
    >
      <section className="flex flex-col gap-2">
        <h3 className="text-base font-bold leading-snug">Hemen silinenler</h3>
        <ul className="list-disc pl-5 text-[15px] leading-relaxed">
          <li>Giriş hesabın ve profilin</li>
          {securityUnitId && <li>Girdiysen T.C. kimlik numaran</li>}
          <li>İşaretlediysen müsait günlerin</li>
          <li>Açtıysan aile sayfan</li>
          <li>Bu telefonun cihaz kaydı ve telefonda kalan kopyalar</li>
        </ul>
      </section>
      <section className="flex flex-col gap-2">
        <h3 className="text-base font-bold leading-snug">Kalanlar</h3>
        <p className="text-[15px] leading-relaxed">
          İzin dilekçelerin ve onayları, izin planın, çizelgedeki adın ve takas geçmişin birimin resmî kaydıdır, kurum adına saklanır.
          Bunlar için de silme istiyorsan {CONTACT_EMAIL} adresine KVKK başvurusu yapabilirsin; en geç 30 gün içinde yanıtlanır.
        </p>
      </section>
      {isAdmin ? (
        <Notice>
          Yönetici hesabı buradan silinmez, çünkü birimin onayları bu hesaba bağlı. Önce ana yöneticiden yetkini kaldırmasını iste,
          sonra personel hesabıyla buradan silebilirsin.
        </Notice>
      ) : (
        <>
          <CheckRow checked={understood} onChange={setUnderstood}>
            Hesabımın ve yukarıda yazan kayıtlarımın kalıcı olarak silineceğini anladım.
          </CheckRow>
          {hasPassword && (
            <Field label="Parolan" hint="Güvenlik için bir kez daha yaz">
              <TextInput
                type="password"
                autoComplete="current-password"
                disabled={!understood}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </Field>
          )}
        </>
      )}
      {error && <Notice tone="error">{error}</Notice>}
    </Sheet>
  );
};
