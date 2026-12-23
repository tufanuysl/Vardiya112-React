import { collection, doc, serverTimestamp, type DocumentReference, type Transaction } from 'firebase/firestore';
import type { InstitutionUnitDoc, UnitLeaveRequestDoc } from '../types';
import { buildPersonLockKey } from '../utils/rosterIdentity';

// The decision and every public/private roster record must commit together.
export function writeApprovedRoster(tx: Transaction, unitRef: DocumentReference,
  unit: InstitutionUnitDoc, r: UnitLeaveRequestDoc, actorUid: string,
  { maxDays = 31, publicDesc = '' }: { maxDays?: number; publicDesc?: string } = {}) {
  const swap = r.type === 'Nöbet Değişimi';
  const parse = (iso: string) => {
    const ms = Date.parse(iso);
    if (!Number.isFinite(ms) || new Date(ms).toISOString().slice(0, 10) !== iso)
      throw new Error('Geçerli bir tarih seçin.');
    return ms;
  };
  const start = parse(r.startDate);
  const end = swap ? start : parse(r.endDate || r.startDate);
  if (swap && r.swapTargetDate) parse(r.swapTargetDate);
  const count = (end - start) / 86400000 + 1;
  if (count < 1 || count > maxDays) throw new Error(`Onaylanacak tarih aralığı 1–${maxDays} gün olmalı.`);
  const base = {
    unitId: unitRef.id, groupIdx: r.groupIdx, personName: r.personName,
    ownerUid: r.requesterUid || '', authorUid: actorUid,
    createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
  };
  for (let i = 0; i < count; i++) {
    const date = new Date(start + i * 86400000).toISOString().slice(0, 10);
    const note = doc(collection(unitRef, 'rosterNotes'));
    const attached = i === 0 && !!(r.attachmentStoragePath || r.attachmentDataUrl);
    const hasPrivateDetail = !!r.desc || attached;
    if (hasPrivateDetail) tx.set(doc(unitRef, 'rosterNoteDetails', note.id), {
      ...base, date, noteId: note.id, city: unit.city, unitCode: unit.unitCode,
      personKey: buildPersonLockKey(r.personName), recordType: r.type,
      privateDesc: (r.desc || '').slice(0, 500),
      attachmentStoragePath: attached ? (r.attachmentStoragePath || '').slice(0, 300) : '',
      attachmentName: attached ? (r.attachmentName || '').slice(0, 160) : '',
      attachmentType: attached ? (r.attachmentType || '').slice(0, 80) : '',
      attachmentDataUrl: attached && !r.attachmentStoragePath ? (r.attachmentDataUrl || '').slice(0, 750000) : '',
    });
    tx.set(note, {
      ...base, date, type: r.type, desc: publicDesc, hasPrivateDetail,
      swapWithPerson: swap ? (r.swapWithPerson || '').slice(0, 100) : '',
      swapTargetDate: swap ? (r.swapTargetDate || '') : '',
      swapShiftType: r.swapShiftType || 'GUNDUZ',
    });
  }
  return count;
}
