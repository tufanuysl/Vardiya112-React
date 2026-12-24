import React, { useState } from 'react';
import type { NoteItem } from '../../types';
import { groupConsecutiveRecords, toISODate } from '../../shiftEngine';
import { AdminConfirmDialog, type ConfirmDialogState } from '../AdminConfirmDialog';
import { Btn, Card, Empty, H2, yaScope } from '../admin/ui';
import { deleteRecordDialog, RecordRow } from './RecordRow';

interface MyRecordsProps {
  notes: NoteItem[];
  isLight: boolean;
  onNew?: () => void;
  onOpenPhoto: (personName: string, item: NoteItem) => void;
  onDelete: (ids: number[]) => void;
}

/** Ayarlar > izin, takas ve notlar: kişinin takvimindeki kayıtlar. */
export const MyRecords: React.FC<MyRecordsProps> = ({ notes, isLight, onNew, onOpenPhoto, onDelete }) => {
  const [confirm, setConfirm] = useState<ConfirmDialogState | null>(null);
  const [showPast, setShowPast] = useState(false);
  const today = toISODate(new Date());
  const all = groupConsecutiveRecords(notes);
  const upcoming = all.filter((g) => g.endDate >= today).sort((a, b) => a.startDate.localeCompare(b.startDate));
  const past = all.filter((g) => g.endDate < today).sort((a, b) => b.startDate.localeCompare(a.startDate));

  const list = (groups: typeof all) => (
    <Card>
      {groups.map((g) => {
        const file = g.items.find((it) => Boolean(it.attachmentDataUrl || it.attachmentStoragePath));
        return (
          <RecordRow
            key={g.key}
            group={g}
            onOpenPhoto={file && (() => onOpenPhoto(g.personName, file))}
            onDelete={
              g.items.some((it) => Boolean(it.cloudNoteId))
                ? undefined
                : () =>
                    setConfirm(
                      deleteRecordDialog(g, () => {
                        onDelete(g.items.map((it) => it.id));
                        setConfirm(null);
                      })
                    )
            }
          />
        );
      })}
    </Card>
  );

  return (
    <div className={`${yaScope(isLight)} flex flex-col gap-5 pb-8`}>
      {onNew && (
        <Btn big kind="green" className="w-full lg:w-auto lg:self-start" onClick={onNew}>
          Yeni kayıt
        </Btn>
      )}
      {all.length === 0 && <Empty>Takviminde izin, takas ya da not yok.</Empty>}
      {upcoming.length > 0 && (
        <section className="flex flex-col gap-2">
          <H2>Bugün ve sonrası</H2>
          {list(upcoming)}
        </section>
      )}
      {past.length > 0 && (
        <section className="flex flex-col gap-2">
          <H2>Geçmiş</H2>
          {list(showPast ? past : past.slice(0, 5))}
          {!showPast && past.length > 5 && (
            <Btn onClick={() => setShowPast(true)}>Eskileri göster ({past.length - 5})</Btn>
          )}
        </section>
      )}
      <AdminConfirmDialog dialog={confirm} isLight={isLight} onClose={() => setConfirm(null)} />
    </div>
  );
};
