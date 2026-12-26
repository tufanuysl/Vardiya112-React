import React from 'react';
import { Check, Clock, FileImage, NotebookPen, Trash2, X } from 'lucide-react';
import type { NoteItem, UnitLeaveRequestDoc } from '../../types';
import { isSamePersonNameTR, type GroupedNoteRecord } from '../../shiftEngine';
import { isLeaveRequestPendingStatus } from '../../utils/approvalWorkflow';
import type { ConfirmDialogState } from '../AdminConfirmDialog';
import { dayRange, plainDesc, recordWord, requestLine, stagePlace } from '../admin/tr';
import { IconBtn, Row } from '../admin/ui';

export type RecordGroup = GroupedNoteRecord<NoteItem>;

export const RequestIcon: React.FC<{ status: string }> = ({ status }) => {
  const [Icon, tone] = status === 'APPROVED' ? [Check, 'text-ya-green'] : status === 'REJECTED' ? [X, 'text-ya-red'] : [Clock, 'text-ya-sub'];
  return <Icon className={`w-[22px] h-[22px] shrink-0 ${tone}`} aria-hidden="true" />;
};

/** "Yıllık izin, 1 – 5 Şubat 2027"; takasta karşıdaki kişinin adı yazar. */
export const ownRequestLine = (req: UnitLeaveRequestDoc, me: string): string =>
  req.type === 'Nöbet Değişimi' && me && isSamePersonNameTR(req.swapWithPerson, me)
    ? requestLine({ ...req, swapWithPerson: req.personName })
    : requestLine(req);

export const requestState = (req: UnitLeaveRequestDoc, personBased = false): string => {
  if (isLeaveRequestPendingStatus(req.status)) return `Onay bekliyor: ${stagePlace(req.status, personBased).toLocaleLowerCase('tr-TR')}`;
  return req.status === 'REJECTED' && req.rejectionReason ? `Reddedildi: ${req.rejectionReason}` : stagePlace(req.status);
};

interface RecordRowProps {
  group: RecordGroup;
  onOpenPhoto?: () => void;
  onDelete?: () => void;
}

/** Takvimdeki bir kayıt: ne olduğu, hangi günler, nerede durduğu. */
export const RecordRow: React.FC<RecordRowProps> = ({ group, onOpenPhoto, onDelete }) => {
  const word = recordWord({ type: group.type, desc: group.desc, swapShiftType: group.items[0]?.swapShiftType });
  const what = group.type === 'Nöbet Değişimi' && group.swapWithPerson ? `${group.swapWithPerson} ile takas` : group.type === 'Not' ? 'Not' : word;
  const onRoster = group.items.some((it) => Boolean(it.cloudNoteId));
  const desc = plainDesc(group.desc);
  return (
    <Row
      lead={
        onRoster ? (
          <Check className="w-[22px] h-[22px] shrink-0 text-ya-green" aria-hidden="true" />
        ) : (
          <NotebookPen className="w-[22px] h-[22px] shrink-0 text-ya-sub" aria-hidden="true" />
        )
      }
      title={`${what}, ${dayRange(group.startDate, group.endDate)}`}
      note={
        <>
          {onRoster ? 'Çizelgede kayıtlı' : 'Yalnız kendi takviminde'}
          {desc && ![group.type, word, 'İzinli'].includes(desc) && <span className="block">{desc}</span>}
        </>
      }
      right={
        (onOpenPhoto || onDelete) && (
          <span className="flex -mr-2">
            {onOpenPhoto && (
              <IconBtn label="Rapor fotoğrafını aç" onClick={onOpenPhoto}>
                <FileImage className="w-5 h-5" aria-hidden="true" />
              </IconBtn>
            )}
            {onDelete && (
              <IconBtn label="Kaydı sil" onClick={onDelete}>
                <Trash2 className="w-5 h-5" aria-hidden="true" />
              </IconBtn>
            )}
          </span>
        )
      }
    />
  );
};

export const deleteRecordDialog = (group: RecordGroup, remove: () => void): ConfirmDialogState => ({
  title: 'Kayıt silinsin mi?',
  description: `${dayRange(group.startDate, group.endDate)}${group.dayCount > 1 ? `, ${group.dayCount} gün` : ''}. Kayıt yalnız kendi takviminden silinir.`,
  confirmLabel: 'Sil',
  variant: 'danger',
  onConfirm: remove,
});
