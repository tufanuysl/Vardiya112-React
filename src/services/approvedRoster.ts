import { collection, doc, serverTimestamp, type DocumentReference, type Transaction } from 'firebase/firestore';
import type { InstitutionUnitDoc, UnitLeaveRequestDoc } from '../types';
import { buildPersonLockKey } from '../utils/rosterIdentity';

// The decision and every public/private roster record must commit together.
export function writeApprovedRoster(tx: Transaction, unitRef: DocumentReference,
  unit: InstitutionUnitDoc, r: UnitLeaveRequestDoc, actorUid: string) {
  const swap = r.type === 'Nöbet Değişimi';
  const parse = (iso: string) => {
    const ms = Date.parse(iso);
    if (!Number.isFinite(ms) || new Date(ms).toISOString().slice(0, 10) !== iso)
      throw new Error('Geçerli bir tarih seçin.');
    return ms;
  };
  const start = parse(r.startDate);
  const end = swap ? start : parse(r.endDate || r.startDate);
  if (swap) parse(r.swapTargetDate);
  const count = (end - start) / 86400000 + 1;
  if (count < 1 || count > 31) throw new Error('Onaylanacak tarih aralığı 1–31 gün olmalı.');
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
      personKey: buildPersonLockKey(r.personName), recordType: r.type, privateDesc: r.desc || '',
      attachmentStoragePath: attached ? r.attachmentStoragePath || '' : '',
      attachmentName: attached ? r.attachmentName || '' : '',
      attachmentType: attached ? r.attachmentType || '' : '',
      attachmentDataUrl: attached && !r.attachmentStoragePath ? r.attachmentDataUrl || '' : '',
    });
    tx.set(note, {
      ...base, date, type: r.type, desc: '', hasPrivateDetail,
      swapWithPerson: swap ? r.swapWithPerson : '', swapTargetDate: swap ? r.swapTargetDate : '',
      swapShiftType: r.swapShiftType || 'GUNDUZ',
    });
  }
  return count;
}
