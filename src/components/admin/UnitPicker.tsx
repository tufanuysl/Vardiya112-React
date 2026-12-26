import React, { useMemo, useState } from 'react';
import { Check, ChevronDown, Plus } from 'lucide-react';
import type { InstitutionUnitDoc } from '../../types';
import { getInstitutionMeta } from '../../services/institutionUnitService';
import { Btn, Card, Empty, Row, SearchInput, Sheet } from './ui';
import { requestLeave } from './leaveGuard';
import { unitNote } from './unitLabel';

interface UnitPickerProps {
  isLight: boolean;
  units: InstitutionUnitDoc[];
  activeUnit: InstitutionUnitDoc | null;
  onSelect: (unit: InstitutionUnitDoc) => void;
  onAdd?: () => void;
  /** Satırın sağında yazan kısa bilgi, örneğin "2 talep" */
  badgeOf?: (unit: InstitutionUnitDoc) => string;
  onClose: () => void;
}

/** Yönetilen birimi değiştirme penceresi. */
export const UnitPicker: React.FC<UnitPickerProps> = ({ isLight, units, activeUnit, onSelect, onAdd, badgeOf, onClose }) => {
  const [query, setQuery] = useState('');
  const shown = useMemo(() => {
    const q = query.trim().toLocaleLowerCase('tr-TR');
    return q
      ? units.filter((u) =>
          `${u.name} ${u.city} ${u.unitCode} ${getInstitutionMeta(u.institutionType).label}`.toLocaleLowerCase('tr-TR').includes(q)
        )
      : units;
  }, [units, query]);

  return (
    <Sheet
      isLight={isLight}
      title="Birim seç"
      onClose={onClose}
      footer={
        onAdd && (
          <Btn
            className="w-full"
            icon={<Plus className="w-[18px] h-[18px]" aria-hidden="true" />}
            onClick={() => {
              onClose();
              requestLeave(onAdd);
            }}
          >
            Birim ekle
          </Btn>
        )
      }
    >
      {units.length > 6 && <SearchInput value={query} onChange={setQuery} placeholder="Birim ya da il ara" label="Birim ara" />}
      {shown.length === 0 ? (
        <Empty>{units.length === 0 ? 'Görebileceğin bir birim yok.' : 'Aramana uyan birim yok.'}</Empty>
      ) : (
        <Card>
          {shown.map((u) => {
            const active = u.id === activeUnit?.id;
            return (
              <Row
                key={u.id}
                title={u.name}
                note={unitNote(u)}
                selected={active}
                arrow={false}
                right={
                  <span className="flex items-center gap-2.5">
                    {badgeOf?.(u)}
                    {active && <Check className="w-5 h-5 text-ya-ink" aria-label="Açık olan birim" />}
                  </span>
                }
                onClick={() => {
                  onClose();
                  if (!active) requestLeave(() => onSelect(u));
                }}
              />
            );
          })}
        </Card>
      )}
    </Sheet>
  );
};

/** Sayfanın üstünde açık olan birimi gösterir, dokununca birim seçtirir. Tek birimi olan yöneticide görünmez. */
export const UnitButton: React.FC<Omit<UnitPickerProps, 'onClose'> & { className?: string; compact?: boolean }> = ({
  className = '',
  compact,
  ...picker
}) => {
  const [open, setOpen] = useState(false);
  const { activeUnit } = picker;
  const note = activeUnit ? unitNote(activeUnit) : '';
  if (picker.units.length < 2 && !picker.onAdd && activeUnit) return null;
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={`Birim değiştir. Açık olan: ${activeUnit?.name || 'yok'}`}
        className={`w-full lg:max-w-[440px] px-3.5 rounded-[14px] border border-ya-line bg-ya-card hover:bg-ya-hover transition flex items-center gap-3 text-left cursor-pointer ${
          compact ? 'min-h-11 py-1' : 'min-h-[54px] py-2'
        } ${className}`}
      >
        <span className="flex-1 min-w-0">
          <span className={`leading-tight break-words font-bold ${compact ? 'text-[15px]' : 'block text-base'}`}>{activeUnit?.name || 'Birim seç'}</span>
          {note && <span className={compact ? 'text-[15px] text-ya-sub' : 'block text-sm leading-snug text-ya-sub'}>{compact ? `, ${note}` : note}</span>}
        </span>
        <ChevronDown className="w-5 h-5 shrink-0 text-ya-sub" aria-hidden="true" />
      </button>
      {open && <UnitPicker {...picker} onClose={() => setOpen(false)} />}
    </>
  );
};
