/**
 * Nöbet takas panosu.
 * Doğrulanmış personel devretmek istediği nöbeti ilan eder; aynı kurumdan biri
 * "Talip ol" der. Asıl değişim yine Nöbet Değişimi dilekçesi ve onay zinciriyle yapılır.
 * Kayıtlar: units/{unitId}/swapOffers/{offerId}
 */
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { auth, db } from '../firebase';
import { buildPersonLockKey } from '../utils/rosterIdentity';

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

const NOT_VERIFIED_MESSAGE =
  'Kurum kaydın henüz doğrulanmamış. Yöneticin personel kaydını onaylayınca takas panosu açılır.';

/** Erişim reddedilince kişiye asıl nedeni söyler: doğrulama, başka kurum ya da henüz açılmamış pano. */
async function toSwapError(err: unknown, unitId: string): Promise<SwapBoardError> {
  if (err instanceof SwapBoardError) return err;
  if ((err as { code?: string } | null)?.code !== 'permission-denied') {
    return new SwapBoardError('UNKNOWN', 'İşlem tamamlanamadı. Bağlantını kontrol edip tekrar dene.');
  }
  const user = auth.currentUser;
  if (!user) return new SwapBoardError('NOT_SIGNED_IN', 'Takas panosu için giriş yapman gerekiyor.');
  const profile = await getDoc(doc(db, 'userProfiles', user.uid))
    .then((snap) => snap.data())
    .catch(() => undefined);
  if (profile?.verificationStatus !== 'VERIFIED') return new SwapBoardError('NOT_VERIFIED', NOT_VERIFIED_MESSAGE);
  if (profile.activeUnitId !== unitId) {
    return new SwapBoardError(
      'PERMISSION',
      'Personel kaydın başka bir birimde. Takas panosunu yalnız kendi biriminde kullanabilirsin.'
    );
  }
  return new SwapBoardError(
    'PERMISSION',
    'Takas panosu kurumunda henüz açılmamış. Yöneticinin sunucudaki izin kurallarını yayınlaması gerekiyor.'
  );
}

/** İlan kimliği: sahip, tarih ve vardiya (firestore.rules > swapOffers create ile aynı). */
export function swapOfferId(ownerUid: string, date: string, shiftType: SwapOfferShiftType): string {
  return `${ownerUid}_${date}_${shiftType}`;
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
    (err) => void toSwapError(err, unitId).then(onError)
  );
}

/**
 * Kurallar grubu profil kaydıyla, adı ise doğrulanmış personel anahtarıyla karşılaştırır.
 * Profildeki ad anahtarla uyuşmazsa ad, kişinin kilit kaydından (personel listesindeki ad) alınır.
 */
export async function readMyIdentity(): Promise<{ uid: string; name: string; groupIdx: number; unitId: string }> {
  const user = auth.currentUser;
  if (!user) throw new SwapBoardError('NOT_SIGNED_IN', 'Takas panosu için giriş yapman gerekiyor.');
  const snap = await getDoc(doc(db, 'userProfiles', user.uid));
  const data = snap.exists() ? snap.data() : null;
  const profileName = typeof data?.workerName === 'string' ? data.workerName.trim() : '';
  const groupIdx = typeof data?.myGroupIdx === 'number' ? data.myGroupIdx : -1;
  const key =
    typeof data?.personnelKey === 'string' && data.personnelKey
      ? data.personnelKey
      : typeof data?.personKey === 'string'
      ? data.personKey
      : '';
  const unitId = typeof data?.activeUnitId === 'string' ? data.activeUnitId : '';
  if (groupIdx < 0 || !key || !unitId || data?.verificationStatus !== 'VERIFIED') {
    throw new SwapBoardError('NOT_VERIFIED', NOT_VERIFIED_MESSAGE);
  }
  let name = profileName && buildPersonLockKey(profileName) === key ? profileName : '';
  if (!name) {
    const lock = await getDoc(doc(db, 'units', unitId, 'profileLocks', key)).catch(() => null);
    const lockName = lock?.exists() && typeof lock.data().personName === 'string' ? lock.data().personName.trim() : '';
    if (lockName && buildPersonLockKey(lockName) === key) name = lockName;
  }
  if (!name) throw new SwapBoardError('NOT_VERIFIED', NOT_VERIFIED_MESSAGE);
  return { uid: user.uid, name, groupIdx, unitId };
}

export async function createSwapOffer(
  unitId: string,
  input: { date: string; shiftType: SwapOfferShiftType; note: string }
): Promise<void> {
  try {
    const me = await readMyIdentity();
    // Kimlik sabit: aynı kişi aynı gün ve vardiya için tek ilan açabilir (kurallar da bunu ister).
    const ref = doc(offersCollection(unitId), swapOfferId(me.uid, input.date, input.shiftType));
    const existing = await getDoc(ref).catch(() => null);
    if (existing?.exists()) {
      if (existing.data().status !== 'CANCELLED') {
        throw new SwapBoardError('PERMISSION', 'Bu gün ve vardiya için zaten bir ilanın var.');
      }
      await deleteDoc(ref);
    }
    await setDoc(ref, {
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
    throw await toSwapError(err, unitId);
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
    throw await toSwapError(err, unitId);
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
    throw await toSwapError(err, unitId);
  }
}

export async function deleteSwapOffer(unitId: string, offerId: string): Promise<void> {
  try {
    await deleteDoc(doc(offersCollection(unitId), offerId));
  } catch (err) {
    throw await toSwapError(err, unitId);
  }
}
