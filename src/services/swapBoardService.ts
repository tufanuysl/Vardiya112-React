/**
 * Nöbet takas panosu.
 * Doğrulanmış personel devretmek istediği nöbeti ilan eder; aynı kurumdan biri
 * "Talip ol" der. Asıl değişim yine Nöbet Değişimi dilekçesi ve onay zinciriyle yapılır.
 * Kayıtlar: units/{unitId}/swapOffers/{offerId}
 */
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { auth, db } from '../firebase';

export type SwapOfferShiftType = 'GUNDUZ' | 'AKSAM' | '24';
export type SwapOfferStatus = 'OPEN' | 'TAKEN' | 'CANCELLED';

export interface SwapOffer {
  id: string;
  unitId: string;
  ownerUid: string;
  ownerName: string;
  groupIdx: number;
  date: string;
  shiftType: SwapOfferShiftType;
  note: string;
  status: SwapOfferStatus;
  takerUid: string;
  takerName: string;
  takerGroupIdx: number;
}

export class SwapBoardError extends Error {
  code: 'NOT_SIGNED_IN' | 'NOT_VERIFIED' | 'PERMISSION' | 'UNKNOWN';
  constructor(code: SwapBoardError['code'], message: string) {
    super(message);
    this.code = code;
  }
}

function toSwapError(err: unknown): SwapBoardError {
  const code = (err as { code?: string } | null)?.code || '';
  if (code === 'permission-denied') {
    return new SwapBoardError(
      'PERMISSION',
      'Takas panosu için kurumunda doğrulanmış personel olman gerekiyor.'
    );
  }
  if (err instanceof SwapBoardError) return err;
  return new SwapBoardError('UNKNOWN', 'İşlem tamamlanamadı. Bağlantını kontrol edip tekrar dene.');
}

function offersCollection(unitId: string) {
  return collection(db, 'units', unitId, 'swapOffers');
}

/** Bugün ve sonrası için ilanları canlı dinler. */
export function subscribeToSwapOffers(
  unitId: string,
  fromISO: string,
  onChange: (offers: SwapOffer[]) => void,
  onError: (err: SwapBoardError) => void
): () => void {
  const q = query(offersCollection(unitId), where('date', '>=', fromISO));
  return onSnapshot(
    q,
    (snap) => {
      const list: SwapOffer[] = [];
      snap.forEach((d) => {
        const data = d.data() as Omit<SwapOffer, 'id'>;
        if (data.status === 'CANCELLED') return;
        list.push({ ...data, id: d.id });
      });
      list.sort((a, b) => (a.date === b.date ? a.id.localeCompare(b.id) : a.date.localeCompare(b.date)));
      onChange(list);
    },
    (err) => onError(toSwapError(err))
  );
}

/** Kurallar adı ve grubu profil kaydıyla karşılaştırır; bu yüzden profilden okunur. */
async function readMyIdentity(): Promise<{ uid: string; name: string; groupIdx: number }> {
  const user = auth.currentUser;
  if (!user) throw new SwapBoardError('NOT_SIGNED_IN', 'Takas panosu için giriş yapman gerekiyor.');
  const snap = await getDoc(doc(db, 'userProfiles', user.uid));
  const data = snap.exists() ? snap.data() : null;
  const name = typeof data?.workerName === 'string' ? data.workerName.trim() : '';
  const groupIdx = typeof data?.myGroupIdx === 'number' ? data.myGroupIdx : -1;
  if (!name || groupIdx < 0 || data?.verificationStatus !== 'VERIFIED') {
    throw new SwapBoardError(
      'NOT_VERIFIED',
      'Takas panosu için kurumunda doğrulanmış personel olman gerekiyor.'
    );
  }
  return { uid: user.uid, name, groupIdx };
}

export async function createSwapOffer(
  unitId: string,
  input: { date: string; shiftType: SwapOfferShiftType; note: string }
): Promise<void> {
  try {
    const me = await readMyIdentity();
    await addDoc(offersCollection(unitId), {
      unitId,
      ownerUid: me.uid,
      ownerName: me.name,
      groupIdx: me.groupIdx,
      date: input.date,
      shiftType: input.shiftType,
      note: input.note.trim().slice(0, 120),
      status: 'OPEN',
      takerUid: '',
      takerName: '',
      takerGroupIdx: -1,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    throw toSwapError(err);
  }
}

export async function takeSwapOffer(unitId: string, offerId: string): Promise<void> {
  try {
    const me = await readMyIdentity();
    await updateDoc(doc(offersCollection(unitId), offerId), {
      status: 'TAKEN',
      takerUid: me.uid,
      takerName: me.name,
      takerGroupIdx: me.groupIdx,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    throw toSwapError(err);
  }
}

/** Talibin vazgeçmesi ya da ilan sahibinin talibi bırakması: ilan yeniden açılır. */
export async function reopenSwapOffer(unitId: string, offerId: string): Promise<void> {
  try {
    await updateDoc(doc(offersCollection(unitId), offerId), {
      status: 'OPEN',
      takerUid: '',
      takerName: '',
      takerGroupIdx: -1,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    throw toSwapError(err);
  }
}

export async function deleteSwapOffer(unitId: string, offerId: string): Promise<void> {
  try {
    await deleteDoc(doc(offersCollection(unitId), offerId));
  } catch (err) {
    throw toSwapError(err);
  }
}
