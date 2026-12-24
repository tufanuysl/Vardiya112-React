import React, { useMemo, useState } from 'react';
import { Check, Plus } from 'lucide-react';
import type { InstitutionUnitDoc } from '../../types';
import { getInstitutionMeta } from '../../services/institutionUnitService';
import { Btn, Card, Empty, Row, SearchInput, Sheet } from './ui';
import { requestLeave } from './leaveGuard';

interface UnitPickerProps {
  isLight: boolean;
  units: InstitutionUnitDoc[];
  activeUnit: InstitutionUnitDoc | null;
  onSelect: (unit: InstitutionUnitDoc) => void;
  onAdd?: () => void;
  onClose: () => void;
}

/** Yönetilen birimi değiştirme penceresi. */
export const UnitPicker: React.FC<UnitPickerProps> = ({ isLight, units, activeUnit, onSelect, onAdd, onClose }) => {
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
                note={`${getInstitutionMeta(u.institutionType).label}, ${u.city}`}
                selected={active}
                arrow={false}
                right={active && <Check className="w-5 h-5 text-ya-ink" aria-label="Açık olan birim" />}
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
