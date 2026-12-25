/**
 * Açık nöbet ilanı.
 * Yönetici boş kalan bir nöbeti ilan eder; aynı kurumdan doğrulanmış personel gönüllü olur;
 * yönetici gönüllülerden birini seçer. Seçilen kişinin çizelgeye işlenmesi her zamanki
 * kayıt (Ek Nöbet) yoluyla yapılır.
 * Kayıtlar: units/{unitId}/openShifts/{tarih_vardiya}
 */
import {
  arrayRemove,
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { auth, db } from '../firebase';
import { readMyIdentity, SwapBoardError } from './swapBoardService';

export type OpenShiftType = 'GUNDUZ' | 'AKSAM' | '24';
export type OpenShiftStatus = 'OPEN' | 'FILLED' | 'CANCELLED';

export interface OpenShift {
  id: string;
  unitId: string;
  date: string;
  shiftType: OpenShiftType;
  note: string;
  status: OpenShiftStatus;
  createdByUid: string;
  /** Gönüllüler: "uid|Ad Soyad|grup" biçiminde, kurallar her birini kişinin kimliğiyle karşılaştırır */
  volunteers: string[];
  filledName: string;
}

export interface Volunteer {
  uid: string;
  name: string;
  groupIdx: number;
  raw: string;
}

export const parseVolunteer = (raw: string): Volunteer | null => {
  const [uid, name, g] = raw.split('|');
  const groupIdx = Number(g);
  return uid && name && Number.isInteger(groupIdx) ? { uid, name, groupIdx, raw } : null;
};

export const openShiftId = (date: string, shiftType: OpenShiftType) => `${date}_${shiftType}`;

const col = (unitId: string) => collection(db, 'units', unitId, 'openShifts');

const toMessage = (err: unknown): Error => {
  if (err instanceof SwapBoardError) {
    return new Error(
      err.code === 'NOT_VERIFIED'
        ? 'Kurum kaydın henüz doğrulanmamış. Yöneticin onaylayınca gönüllü olabilirsin.'
        : err.message
    );
  }
  if ((err as { code?: string } | null)?.code === 'permission-denied') {
    return new Error('Açık nöbet ilanları kurumunda henüz açılmamış ya da bu işlem için yetkin yok.');
  }
  return new Error('İşlem tamamlanamadı. Bağlantını kontrol edip tekrar dene.');
};

export function subscribeToOpenShifts(
  unitId: string,
  fromISO: string,
  onChange: (list: OpenShift[]) => void,
  onError: (err: Error) => void
): () => void {
  return onSnapshot(
    query(col(unitId), where('date', '>=', fromISO)),
    (snap) => {
      const list: OpenShift[] = [];
      snap.forEach((d) => {
        const x = d.data();
        if (x.status === 'CANCELLED') return;
        list.push({
          id: d.id,
          unitId: String(x.unitId || ''),
          date: String(x.date || ''),
          shiftType: x.shiftType as OpenShiftType,
          note: String(x.note || ''),
          status: x.status as OpenShiftStatus,
          createdByUid: String(x.createdByUid || ''),
          volunteers: Array.isArray(x.volunteers) ? x.volunteers.filter((v: unknown) => typeof v === 'string') : [],
          filledName: String(x.filledName || ''),
        });
      });
      list.sort((a, b) => (a.date === b.date ? a.id.localeCompare(b.id) : a.date.localeCompare(b.date)));
      onChange(list);
    },
    (err) => onError(toMessage(err))
  );
}

/** Yönetici: boş nöbeti ilan eder. */
export async function createOpenShift(unitId: string, input: { date: string; shiftType: OpenShiftType; note: string }) {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Bu işlem için oturum açman gerekiyor.');
  try {
    await setDoc(doc(col(unitId), openShiftId(input.date, input.shiftType)), {
      unitId,
      date: input.date,
      shiftType: input.shiftType,
      note: input.note.trim().slice(0, 120),
      status: 'OPEN',
      createdByUid: uid,
      volunteers: [],
      filledName: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    throw toMessage(err);
  }
}

/** Personel: gönüllü olur. */
export async function volunteerForOpenShift(unitId: string, id: string) {
  try {
    const me = await readMyIdentity();
    await updateDoc(doc(col(unitId), id), {
      volunteers: arrayUnion(`${me.uid}|${me.name}|${me.groupIdx}`),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    throw toMessage(err);
  }
}

/** Personel: gönüllülükten vazgeçer. */
export async function withdrawFromOpenShift(unitId: string, id: string, raw: string) {
  try {
    await updateDoc(doc(col(unitId), id), { volunteers: arrayRemove(raw), updatedAt: serverTimestamp() });
  } catch (err) {
    throw toMessage(err);
  }
}

/** Yönetici: gönüllülerden birini seçer ya da ilanı kapatır. */
export async function fillOpenShift(unitId: string, id: string, volunteer: Volunteer) {
  try {
    await updateDoc(doc(col(unitId), id), { status: 'FILLED', filledName: volunteer.name, updatedAt: serverTimestamp() });
  } catch (err) {
    throw toMessage(err);
  }
}

export async function deleteOpenShift(unitId: string, id: string) {
  try {
    await deleteDoc(doc(col(unitId), id));
  } catch (err) {
    throw toMessage(err);
  }
}
