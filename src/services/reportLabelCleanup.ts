import { collection, doc, getDoc, getDocs, query, serverTimestamp, where, writeBatch, type Firestore } from 'firebase/firestore';
import { db } from '../firebase';
import type { RosterRecordType } from '../types';
import { buildPersonLockKey } from '../utils/rosterIdentity';
import { hasSensitiveRosterNoteContent, sanitizePublicRosterNoteDesc } from './institutionUnitService';

/**
 * Eski sürümler ortak çizelgeye "Raporlu" yazıyordu; bu sağlık verisidir (KVKK m.6).
 * Etiketi "İzinli" yapar, asıl açıklamayı yalnız yetkililerin ve kişinin okuduğu ayrıntı kaydına taşır.
 * `apply` verilmezse hiçbir şey yazmadan etkilenecek kayıt sayısını döndürür.
 */
export async function cleanReportLabels(
  unitIds: string[],
  actorUid: string,
  { apply = false, store = db }: { apply?: boolean; store?: Firestore } = {}
): Promise<number> {
  let total = 0;
  for (const unitId of unitIds) {
    const inUnit = (name: string) =>
      getDocs(query(collection(store, 'units', unitId, name), where('unitId', '==', unitId)));
    const exposed = (await inUnit('rosterNotes')).docs.filter((note) => {
      const { type, desc } = note.data();
      return type === 'İzin / Rapor' && hasSensitiveRosterNoteContent({ type, desc });
    });
    total += exposed.length;
    if (!apply || exposed.length === 0) continue;

    const unit = (await getDoc(doc(store, 'units', unitId))).data();
    if (!unit) continue;
    const detailed = new Set((await inUnit('rosterNoteDetails')).docs.map((d) => d.id));
    for (let i = 0; i < exposed.length; i += 40) {
      const batch = writeBatch(store);
      for (const note of exposed.slice(i, i + 40)) {
        const data = note.data();
        if (!detailed.has(note.id)) {
          batch.set(doc(store, 'units', unitId, 'rosterNoteDetails', note.id), {
            noteId: note.id, unitId, city: unit.city, unitCode: unit.unitCode,
            groupIdx: data.groupIdx, ownerUid: data.ownerUid || '',
            personKey: buildPersonLockKey(data.personName), personName: data.personName,
            recordType: data.type, date: data.date, privateDesc: data.desc,
            attachmentStoragePath: '', attachmentName: '', attachmentType: '', attachmentDataUrl: '',
            authorUid: actorUid, createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
          });
        }
        batch.update(note.ref, {
          desc: sanitizePublicRosterNoteDesc(data.type as RosterRecordType, data.desc),
          hasPrivateDetail: true,
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    }
  }
  return total;
}
