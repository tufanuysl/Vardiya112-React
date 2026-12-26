import React from 'react';
import type { InstitutionUnitDoc } from '../../types';
import type { AdminConsole } from '../BureauAdminModal';
import { UnitButton } from './UnitPicker';

/** Birime bağlı sayfaların üstündeki birim seçimi. Tek birimi olan yöneticide görünmez. */
export const PageUnit: React.FC<{
  c: AdminConsole;
  canAdd?: boolean;
  badgeOf?: (unit: InstitutionUnitDoc) => string;
  onChange?: () => void;
}> = ({ c, canAdd, badgeOf, onChange }) => (
  <UnitButton
    isLight={c.isLight}
    units={c.allUnits}
    activeUnit={c.activeUnit}
    badgeOf={badgeOf}
    onSelect={(u) => {
      onChange?.();
      c.onSelectActiveUnit(u, u.refGroupIdx);
    }}
    onAdd={canAdd && c.canAddUnit ? () => c.handlePrepareNewUnit() : undefined}
  />
);
