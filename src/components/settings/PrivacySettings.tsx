import React, { useEffect, useState } from 'react';
import { Database, FileText, IdCard, KeyRound, Mail, MapPin, Trash2 } from 'lucide-react';
import { KVKK_NOTICE, KVKK_TEXT_DATE, TERMS_OF_USE } from '../../legal/kvkk';
import { CONTACT_EMAIL } from '../../legal/privacyContact';
import { forgetLocation, getWorkplace } from '../../services/location/locationService';
import { openMailApp } from '../../services/platform/platformService';
import { CONSENT_CHANGED_EVENT, getConsentDate } from '../../services/privacy/privacyPrompts';
import { useDeleteAccount } from '../privacy/DeleteAccount';
import { LegalText } from '../privacy/LegalText';
import { identityNumberHint, useOwnIdentityNumber } from '../privacy/OwnIdentityNumber';
import { SettingsGroup, SettingsRow } from './SettingsUi';

/** Verilen rızalar, veri hakları ve aydınlatma metni. */
export const PrivacySettings: React.FC<{
  isLight: boolean;
  accountEmail: string;
  /** Yönetici hesabı uygulamadan silinmez */
  isAdmin: boolean;
  /** Yalnız güvenlik biriminin personelinde: çıktıya basılacak T.C. kimlik numarası burada girilir ve silinir */
  securityUnitId: string | null;
  onFeedback: (title: string, message: string) => void;
  onOpenPermissions: () => void;
  onOpenBackup: () => void;
}> = ({ isLight, accountEmail, isAdmin, securityUnitId, onFeedback, onOpenPermissions, onOpenBackup }) => {
  const [consentDate, setConsentDate] = useState(() => getConsentDate('location'));
  const [textOpen, setTextOpen] = useState(false);
  const identity = useOwnIdentityNumber({ unitId: securityUnitId, isLight, onFeedback });
  const deletion = useDeleteAccount({ isLight, isAdmin, securityUnitId, onFeedback });

  useEffect(() => {
    const sync = () => setConsentDate(getConsentDate('location'));
    window.addEventListener(CONSENT_CHANGED_EVENT, sync);
    return () => window.removeEventListener(CONSENT_CHANGED_EVENT, sync);
  }, []);

  const apply = (subject: string, request: string) => {
    const opened = openMailApp(
      CONTACT_EMAIL,
      subject,
      `${request}\n\nHesabım: ${accountEmail || '(e-posta adresini yaz)'}\n`
    );
    if (!opened) onFeedback('Posta uygulaması açılamadı', `${CONTACT_EMAIL} adresine yazabilirsin.`);
  };

  const hasLocationData = Boolean(consentDate) || Boolean(getWorkplace());

  return (
    <div className="flex flex-col gap-5 pb-6 animate-fade-in">
      <SettingsGroup title="Verdiğin izinler" isLight={isLight}>
        <SettingsRow
          isLight={isLight}
          icon={<MapPin className="w-5 h-5" />}
          label="Konum"
          hint={
            consentDate
              ? `${consentDate.toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' })} tarihinde izin verdin`
              : 'İzin vermedin'
          }
        >
          {hasLocationData && (
            <button
              type="button"
              onClick={() => {
                forgetLocation();
                setConsentDate(null);
                onFeedback('Konum izni geri alındı', 'Kayıtlı iş yerin de bu telefondan silindi.');
              }}
              className={`min-h-[44px] px-3.5 rounded-xl border text-[13px] font-bold shrink-0 cursor-pointer ${
                isLight ? 'border-rose-300 text-rose-700' : 'border-rose-500/50 text-rose-300'
              }`}
            >
              Geri al ve sil
            </button>
          )}
        </SettingsRow>
        {securityUnitId && (
          <SettingsRow
            isLight={isLight}
            icon={<IdCard className="w-5 h-5" />}
            label="T.C. kimlik numaran"
            hint={identityNumberHint(identity)}
            onClick={identity.open}
          />
        )}
        <SettingsRow
          isLight={isLight}
          icon={<KeyRound className="w-5 h-5" />}
          label="Telefon izinleri"
          hint="Bildirim, konum, kamera, mikrofon"
          onClick={onOpenPermissions}
        />
      </SettingsGroup>

      <SettingsGroup title="Verilerin üzerindeki hakların" isLight={isLight}>
        <SettingsRow
          isLight={isLight}
          icon={<Database className="w-5 h-5" />}
          label="Verilerimin kopyasını indir"
          onClick={onOpenBackup}
        />
        <SettingsRow
          isLight={isLight}
          icon={<Mail className="w-5 h-5" />}
          label="KVKK başvurusu yap"
          hint={`${CONTACT_EMAIL} adresine e-posta yazılır`}
          onClick={() => apply('KVKK başvurusu', 'KVKK 11. madde kapsamında talebim:\n')}
        />
        <SettingsRow
          isLight={isLight}
          icon={<Trash2 className="w-5 h-5" />}
          label="Hesabımı sil"
          hint="Giriş hesabın ve kişisel kayıtların hemen silinir"
          onClick={deletion.open}
        />
      </SettingsGroup>

      <SettingsGroup title="Metinler" isLight={isLight}>
        <SettingsRow
          isLight={isLight}
          icon={<FileText className="w-5 h-5" />}
          label="Aydınlatma metni ve koşullar"
          hint={`Güncelleme: ${KVKK_TEXT_DATE}`}
          value={textOpen ? 'Kapat' : 'Oku'}
          isAction
          onClick={() => setTextOpen((open) => !open)}
        />
        {textOpen && (
          <div className="p-4">
            <LegalText sections={[...KVKK_NOTICE, ...TERMS_OF_USE]} isLight={isLight} />
          </div>
        )}
      </SettingsGroup>
      {identity.sheet}
      {deletion.sheet}
    </div>
  );
};
