import React, { useId, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import { isSamePersonNameTR } from '../../shiftEngine';
import { formatTitleCaseTR } from '../../storage';
import { Card, Empty, fieldClass, Row, SearchInput, Sheet } from '../admin/ui';

export interface PersonGroup {
  groupIdx: number;
  groupName: string;
  people: string[];
  /** Grup adının yanındaki kısa bilgi: "o gün nöbetçi" */
  note?: string;
}

interface PersonPickerProps {
  label: string;
  /** Açılan listenin başlığı */
  title: string;
  value: string;
  hint?: React.ReactNode;
  groups: PersonGroup[];
  /** Listede olmayan ad elle yazılabilir mi? */
  allowOther?: boolean;
  isLight: boolean;
  onPick: (name: string, groupIdx: number | null) => void;
}

/** Kişi alanı: dokununca gruplara ayrılmış, aranabilen liste açılır. */
export const PersonPicker: React.FC<PersonPickerProps> = ({ label, title, value, hint, groups, allowOther, isLight, onPick }) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const id = useId();

  const q = query.trim().toLocaleLowerCase('tr-TR');
  const found = groups
    .map((g) => ({
      ...g,
      people: !q || (!/^\d+\. sıra$/.test(g.groupName) && g.groupName.toLocaleLowerCase('tr-TR').includes(q)) ? g.people : g.people.filter((p) => p.toLocaleLowerCase('tr-TR').includes(q)),
    }))
    .filter((g) => g.people.length > 0);
  // Teknik ve güvenlik: grup yok, her sırada bir kişi
  const oneEach = groups.length > 0 && groups.every((g) => /^\d+\. sıra$/.test(g.groupName));
  const typed = formatTitleCaseTR(query);
  const canAddTyped = Boolean(allowOther && typed.length > 1 && !groups.some((g) => g.people.some((p) => isSamePersonNameTR(p, typed))));

  const close = () => {
    setOpen(false);
    setQuery('');
  };
  const pick = (name: string, groupIdx: number | null) => {
    onPick(name, groupIdx);
    close();
  };

  const row = (person: string, groupIdx: number, note?: string) => {
    const on = isSamePersonNameTR(person, value);
    return (
      <Row
        key={`${groupIdx}-${person}`}
        dense
        arrow={false}
        selected={on}
        lead={oneEach ? <span className="w-5 text-[15px] font-semibold tabular-nums text-ya-sub">{groupIdx + 1}</span> : undefined}
        title={person}
        note={note && note.charAt(0).toLocaleUpperCase('tr-TR') + note.slice(1)}
        right={on ? <Check className="w-5 h-5 text-ya-ink" aria-hidden="true" /> : undefined}
        onClick={() => pick(person, groupIdx)}
      />
    );
  };

  return (
    <div className="flex flex-col gap-1.5 min-w-0">
      <span id={`${id}-l`} className="text-[15px] lg:text-sm font-bold leading-snug">
        {label}
      </span>
      <button
        type="button"
        id={`${id}-b`}
        aria-haspopup="dialog"
        aria-labelledby={`${id}-l ${id}-b`}
        onClick={() => setOpen(true)}
        className={`${fieldClass} flex items-center justify-between gap-2 text-left cursor-pointer`}
      >
        <span className={`min-w-0 truncate ${value ? '' : 'text-ya-sub'}`}>{value || 'Kişi seç'}</span>
        <ChevronDown className="w-[18px] h-[18px] shrink-0 text-ya-sub" aria-hidden="true" />
      </button>
      {hint && <span className="text-[13px] leading-snug text-ya-sub">{hint}</span>}

      {open && (
        <Sheet isLight={isLight} title={title} onClose={close}>
          <SearchInput label="Kişi ara" placeholder={allowOther ? 'Ara ya da adını yaz' : oneEach ? 'Ad ara' : 'Ad ya da grup ara'} value={query} onChange={setQuery} />
          {canAddTyped && (
            <Card>
              <Row title={typed} note="Listede yok, bu adla ekle" onClick={() => pick(typed, null)} />
            </Card>
          )}
          {oneEach && found.length > 0 && <Card>{found.map((g) => g.people.map((person) => row(person, g.groupIdx, g.note)))}</Card>}
          {!oneEach &&
            found.map((g) => (
              <section key={g.groupIdx} className="flex flex-col gap-2">
                <h3 className="text-[15px] font-bold leading-snug">
                  {g.groupName}
                  {g.note && <span className="font-medium text-ya-sub">, {g.note}</span>}
                </h3>
                <Card>{g.people.map((person) => row(person, g.groupIdx))}</Card>
              </section>
            ))}
          {found.length === 0 && !canAddTyped && (
            <Empty>{q ? 'Bu adla kimse bulunamadı.' : allowOther ? 'Listede kimse yok. Adı yukarıya yaz.' : 'Listede kimse yok.'}</Empty>
          )}
        </Sheet>
      )}
    </div>
  );
};
