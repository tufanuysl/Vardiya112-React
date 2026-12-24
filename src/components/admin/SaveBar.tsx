import React from 'react';
import type { AdminConsole } from '../BureauAdminModal';
import { Btn } from './ui';

const STEPS = ['units', 'shifts', 'staff'] as const;
const NEXT = { units: 'Vardiya düzenine geç', shifts: 'Kişilere geç' } as const;

/** Güncelleme ve hesap onayı sayfaları çizelgeye dokunmaz; oralarda kaydet düğmesi kafa karıştırır. */
export const isSaveBarShown = (c: AdminConsole): boolean =>
  !c.isReadOnlyPreviewMode &&
  (c.isCreatingNewDraft || c.isEditingUnsaved) &&
  c.page !== 'updates' &&
  !(c.page === 'staff' && c.staffTab === 'accounts');

export const SaveBar: React.FC<{ c: AdminConsole; className?: string }> = ({ c, className = '' }) => {
  if (!isSaveBarShown(c)) return null;
  const step = STEPS.findIndex((p) => p === c.page);
  const lastStep = step === STEPS.length - 1;
  const goTo = (page: (typeof STEPS)[number]) => c.navigateToSection(page === 'units' ? 'identity' : page);

  return (
    <div role="region" aria-label={c.isCreatingNewDraft ? 'Yeni birim' : 'Kaydedilmemiş değişiklikler'} className={className}>
      <div className="w-full max-w-[1720px] mx-auto flex flex-col sm:flex-row sm:items-center gap-x-4 gap-y-2">
        <p className="flex-1 min-w-0 text-[15px] leading-snug">
          {!c.isCreatingNewDraft
            ? 'Kaydedene kadar çizelge değişmez.'
            : step < 0
            ? 'Yeni birim henüz kaydedilmedi.'
            : `Yeni birim, ${step + 1}. adım (${STEPS.length} adım var)`}
        </p>
        <div className="flex gap-2.5">
          <Btn className="flex-1 sm:flex-none" disabled={c.savingUnit} onClick={c.handleDiscardChanges}>
            Vazgeç
          </Btn>
          {!c.isCreatingNewDraft || lastStep ? (
            <Btn kind="green" className="flex-1 sm:flex-none sm:min-w-[132px]" busy={c.savingUnit} disabled={!c.canEditSelectedUnit} onClick={c.handleRequestPublishUnit}>
              {c.isCreatingNewDraft ? 'Birimi oluştur' : 'Kaydet'}
            </Btn>
          ) : step < 0 ? (
            <Btn kind="solid" className="flex-1 sm:flex-none" onClick={() => goTo('units')}>
              Devam et
            </Btn>
          ) : (
            <Btn kind="solid" className="flex-1 sm:flex-none" onClick={() => goTo(STEPS[step + 1])}>
              {NEXT[STEPS[step] as 'units' | 'shifts']}
            </Btn>
          )}
        </div>
      </div>
    </div>
  );
};
