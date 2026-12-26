import React, { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, Plus } from 'lucide-react';
import { Btn, Card, Field, IconBtn, LinkBtn, MoreMenu, Notice, Select, Sheet, TextInput } from '../admin/ui';
import { nameWithoutNumber } from '../../utils/identityNumber';

interface Spot {
  g: number;
  m: number;
}

interface RosterPeopleSheetProps {
  isLight: boolean;
  unitName?: string;
  /** Teknik ve güvenlik: grup yok, herkes sıra numarasıyla yazılır */
  personBased: boolean;
  groupNames: string[];
  members: string[][];
  saving: boolean;
  /** Kaydedilemezse false döner; pencere açık kalır */
  onSave: (names: string[], members: string[][]) => Promise<boolean>;
  onClose: () => void;
}

const sameSpot = (a: Spot | null, g: number, m: number) => a?.g === g && a.m === m;

/** Çizelgedeki kişileri ve grupları bir arada düzenleme penceresi. Kaydedene kadar çizelge değişmez. */
export const RosterPeopleSheet: React.FC<RosterPeopleSheetProps> = ({ isLight, unitName, personBased, groupNames, members, saving, onSave, onClose }) => {
  const [names, setNames] = useState(groupNames);
  const [lists, setLists] = useState(members);
  const [renaming, setRenaming] = useState<(Spot & { text: string }) | null>(null);
  const [moving, setMoving] = useState<Spot | null>(null);
  const [swapping, setSwapping] = useState<Spot | null>(null);
  const [adding, setAdding] = useState<{ g: number; text: string } | null>(null);
  const [leaving, setLeaving] = useState(false);
  const changed = useMemo(
    () => JSON.stringify([names, lists]) !== JSON.stringify([groupNames, members]),
    [names, lists, groupNames, members]
  );

  const edit = (change: (next: string[][]) => void) => {
    const next = lists.map((l) => [...l]);
    change(next);
    setLists(next);
    setRenaming(null);
    setMoving(null);
    setAdding(null);
  };
  const swap = (a: Spot, b: Spot) => {
    edit((next) => {
      [next[a.g][a.m], next[b.g][b.m]] = [next[b.g][b.m], next[a.g][a.m]];
    });
    setSwapping(null);
  };
  const close = () => (changed && !leaving ? setLeaving(true) : onClose());
  const nameOf = (g: number) => names[g]?.trim() || `${g + 1}. Grup`;
  const add = () => {
    if (!adding?.text.trim()) return;
    const { g, text } = adding;
    edit((next) => next[g].push(...text.split(/[,;\n]+/).map(nameWithoutNumber).filter(Boolean)));
  };

  // Kişi bazlı birimde bütün sıralar tek listedir; oklar iki sıranın kişilerini yer değiştirir
  const moveSlot = (g: number, step: 1 | -1) =>
    edit((next) => {
      [next[g], next[g + step]] = [next[g + step], next[g]];
    });
  const canGoUp = ({ g, m }: Spot) => (personBased ? g > 0 : m > 0);
  const canGoDown = ({ g, m }: Spot) => (personBased ? g < lists.length - 1 : m < lists[g].length - 1);
  const go = (at: Spot, step: 1 | -1) => (personBased ? moveSlot(at.g, step) : swap(at, { g: at.g, m: at.m + step }));

  const addForm = (g: number) => (
    <form
      className="px-3.5 py-2.5 border-t border-ya-line first:border-t-0 flex gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        add();
      }}
    >
      <TextInput autoFocus aria-label="Eklenecek kişinin adı soyadı" placeholder="Adı soyadı" maxLength={80} value={adding?.text || ''} onChange={(e) => setAdding({ g, text: e.target.value })} />
      <Btn type="submit" kind="solid" className="shrink-0" disabled={!adding?.text.trim()}>
        Ekle
      </Btn>
    </form>
  );

  const row = (name: string, at: Spot, no: number) => {
    const key = `${at.g}-${at.m}`;
    if (renaming && sameSpot(renaming, at.g, at.m)) {
      const save = () => {
        const text = nameWithoutNumber(renaming.text);
        if (text) edit((next) => (next[at.g][at.m] = text));
      };
      return (
        <form
          key={key}
          className="px-3.5 py-2.5 border-t border-ya-line first:border-t-0 flex flex-wrap gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            save();
          }}
        >
          <TextInput autoFocus aria-label="Adı soyadı" className="!w-auto flex-1 basis-[180px]" maxLength={80} value={renaming.text} onChange={(e) => setRenaming({ ...renaming, text: e.target.value })} />
          <Btn onClick={() => setRenaming(null)}>Vazgeç</Btn>
          <Btn type="submit" kind="solid" disabled={!renaming.text.trim()}>
            Düzelt
          </Btn>
        </form>
      );
    }
    const picked = sameSpot(swapping, at.g, at.m);
    const role = personBased ? '' : at.m === 0 ? 'Grup sorumlusu' : at.m === 1 ? 'Sorumlu yardımcısı' : '';
    return (
      <div key={key} className={`border-t border-ya-line first:border-t-0 ${picked ? 'bg-ya-select' : ''}`}>
        <div className="min-h-[54px] pl-3.5 pr-1.5 py-1.5 flex items-center gap-2.5">
          <span className="w-5 shrink-0 text-right text-[15px] tabular-nums text-ya-sub">{no}</span>
          <span className="flex-1 min-w-0 flex flex-col">
            <span className="text-[15px] font-semibold leading-snug break-words">{name}</span>
            {role && <span className="text-[13px] leading-snug text-ya-sub">{role}</span>}
          </span>
          {swapping ? (
            picked ? (
              <Btn className="shrink-0 !px-3" onClick={() => setSwapping(null)}>
                Vazgeç
              </Btn>
            ) : (
              <Btn kind="solid" className="shrink-0 !px-3" aria-label={`${name} ile yer değiştir`} onClick={() => swap(swapping, at)}>
                Bununla
              </Btn>
            )
          ) : (
            <>
              <span className="hidden sm:flex">
                <IconBtn label={`${name}, yukarı al`} disabled={!canGoUp(at)} onClick={() => go(at, -1)}>
                  <ArrowUp className="w-[18px] h-[18px]" aria-hidden="true" />
                </IconBtn>
                <IconBtn label={`${name}, aşağı al`} disabled={!canGoDown(at)} onClick={() => go(at, 1)}>
                  <ArrowDown className="w-[18px] h-[18px]" aria-hidden="true" />
                </IconBtn>
              </span>
              <MoreMenu
                label={`${name} için işlemler`}
                items={[
                  { label: 'Adını düzelt', onClick: () => setRenaming({ ...at, text: name }) },
                  canGoUp(at) && { label: 'Yukarı al', onClick: () => go(at, -1) },
                  canGoDown(at) && { label: 'Aşağı al', onClick: () => go(at, 1) },
                  { label: 'Biriyle yer değiştir', onClick: () => setSwapping(at) },
                  lists.length > 1 && { label: personBased ? 'Başka sıraya taşı' : 'Başka gruba taşı', onClick: () => setMoving(at) },
                  personBased && { label: 'Aynı nöbete kişi ekle', onClick: () => setAdding({ g: at.g, text: '' }) },
                  { label: 'Listeden çıkar', danger: true, onClick: () => edit((next) => next[at.g].splice(at.m, 1)) },
                ]}
              />
            </>
          )}
        </div>
        {sameSpot(moving, at.g, at.m) && (
          <div className="px-3.5 pb-3 flex items-end gap-2">
            <Field label={personBased ? 'Hangi sıraya geçsin?' : 'Hangi gruba geçsin?'} className="flex-1">
              <Select
                autoFocus
                value={at.g}
                onChange={(e) => {
                  const to = Number(e.target.value);
                  edit((next) => {
                    const [moved] = next[at.g].splice(at.m, 1);
                    next[to].push(moved);
                  });
                }}
              >
                {lists.map((list, g) => (
                  <option key={g} value={g}>
                    {personBased ? `${g + 1}. sıra, ${list.join(', ') || 'boş'}` : `${nameOf(g)}, ${list.length} kişi`}
                  </option>
                ))}
              </Select>
            </Field>
            <Btn onClick={() => setMoving(null)}>Vazgeç</Btn>
          </div>
        )}
      </div>
    );
  };

  let no = 0;
  return (
    <Sheet
      isLight={isLight}
      wide={!personBased}
      title={personBased ? 'Kişiler ve sıraları' : 'Gruplar ve kişiler'}
      note={unitName}
      onClose={close}
      footer={
        leaving ? (
          <div className="flex flex-wrap items-center gap-2.5">
            <p role="alert" className="flex-1 basis-[220px] text-[15px] font-semibold leading-snug">
              Yaptığın değişiklikler kaydedilmedi. Çıkılsın mı?
            </p>
            <Btn onClick={() => setLeaving(false)}>Düzenlemeye dön</Btn>
            <Btn kind="danger" onClick={onClose}>
              Kaydetmeden çık
            </Btn>
          </div>
        ) : (
          <div className="flex gap-2.5 sm:justify-end">
            <Btn className="flex-1 sm:flex-none" disabled={saving} onClick={close}>
              Vazgeç
            </Btn>
            <Btn kind="green" className="flex-1 sm:flex-none" busy={saving} disabled={!changed} onClick={() => void onSave(names, lists).then((ok) => ok && onClose())}>
              Kaydet
            </Btn>
          </div>
        )
      }
    >
      {swapping ? (
        <Notice className="sticky top-0 z-10">{lists[swapping.g]?.[swapping.m]} kiminle yer değiştirsin? Kişinin yanındaki düğmeye dokun.</Notice>
      ) : (
        <p className="text-[15px] leading-snug text-ya-sub">
          {personBased
            ? 'Nöbetler bu sırayla döner. İki kişinin yeri değişince nöbet günleri de değişir.'
            : 'Gruptaki ilk kişi grup sorumlusu, ikinci kişi yardımcısı olur.'}
        </p>
      )}
      {personBased ? (
        <Card>
          {lists.map((list, g) => (
            <React.Fragment key={g}>
              {list.map((name, m) => row(name, { g, m }, ++no))}
              {list.length === 0 && adding?.g !== g && (
                <div className="min-h-[54px] pl-3.5 pr-3.5 flex items-center gap-2.5 border-t border-ya-line first:border-t-0 text-[15px] text-ya-sub">
                  <span className="w-5 shrink-0 text-right tabular-nums">{++no}</span>
                  <span className="flex-1">Boş sıra</span>
                  <LinkBtn onClick={() => setAdding({ g, text: '' })}>Kişi ekle</LinkBtn>
                </div>
              )}
              {adding?.g === g && addForm(g)}
            </React.Fragment>
          ))}
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 items-start">
          {lists.map((list, g) => (
            <section key={g} aria-label={nameOf(g)} className="min-w-0 flex flex-col gap-2">
              <TextInput
                aria-label={`${g + 1}. grubun adı`}
                className="font-bold"
                maxLength={60}
                placeholder={`${g + 1}. Grup`}
                value={names[g] || ''}
                onChange={(e) => setNames(names.map((n, i) => (i === g ? e.target.value : n)))}
              />
              <Card>
                {list.map((name, m) => row(name, { g, m }, m + 1))}
                {adding?.g === g ? (
                  addForm(g)
                ) : (
                  <button
                    type="button"
                    onClick={() => setAdding({ g, text: '' })}
                    className="w-full min-h-[50px] px-3.5 border-t border-ya-line first:border-t-0 flex items-center gap-2.5 text-left text-[15px] font-semibold hover:bg-ya-hover transition cursor-pointer"
                  >
                    <Plus className="w-5 h-5 shrink-0" aria-hidden="true" />
                    {list.length ? 'Kişi ekle' : 'Bu grupta kimse yok, kişi ekle'}
                  </button>
                )}
              </Card>
            </section>
          ))}
        </div>
      )}
    </Sheet>
  );
};
