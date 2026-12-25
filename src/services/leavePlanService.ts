/**
 * Yıllık izin planı. Kayıtlar: units/{unitId}/leavePlans/{uid_yıl}
 * Kişi yalnız kendi planını yazar ve okur; izin onaylayan yönetici birimin bütün planlarını okur.
 */
import { collection, doc, getDoc, onSnapshot, query, serverTimestamp, setDoc, deleteDoc, where } from 'firebase/firestore';
import { db } from '../firebase';
import { readMyIdentity, SwapBoardError } from './swapBoardService';
import { leavePlanId, MAX_PERIODS, parsePeriod, type LeavePlan } from '../utils/leavePlan';

const col = (unitId: string) => collection(db, 'units', unitId, 'leavePlans');

const toMessage = (err: unknown): Error => {
  if (err instanceof SwapBoardError && err.code === 'NOT_VERIFIED') {
    return new Error('Kurum kaydın henüz doğrulanmamış. Yöneticin onaylayınca izin planı girebilirsin.');
  }
  if (err instanceof SwapBoardError) return new Error(err.message);
  if ((err as { code?: string } | null)?.code === 'permission-denied') {
    return new Error('İzin planı kurumunda henüz açılmamış ya da bu işlem için yetkin yok.');
  }
  return new Error('İşlem tamamlanamadı. Bağlantını kontrol edip tekrar dene.');
};

const fromData = (id: string, x: Record<string, unknown>): LeavePlan => ({
  id,
  ownerUid: String(x.ownerUid || ''),
  personName: String(x.personName || ''),
  groupIdx: typeof x.groupIdx === 'number' ? x.groupIdx : -1,
  year: typeof x.year === 'number' ? x.year : 0,
  periods: Array.isArray(x.periods) ? x.periods.filter((p): p is string => typeof p === 'string') : [],
  note: String(x.note || ''),
});

export async function getMyLeavePlan(unitId: string, uid: string, year: number): Promise<LeavePlan | null> {
  try {
    const snap = await getDoc(doc(col(unitId), leavePlanId(uid, year)));
    return snap.exists() ? fromData(snap.id, snap.data()) : null;
  } catch (err) {
    throw toMessage(err);
  }
}

export async function saveMyLeavePlan(unitId: string, year: number, periods: string[], note: string): Promise<void> {
  try {
    const me = await readMyIdentity();
    const clean = periods.filter((p) => parsePeriod(p) && p.startsWith(`${year}-`)).slice(0, MAX_PERIODS);
    const ref = doc(col(unitId), leavePlanId(me.uid, year));
    if (clean.length === 0) {
      await deleteDoc(ref);
      return;
    }
    await setDoc(ref, {
      unitId,
      ownerUid: me.uid,
      personName: me.name,
      groupIdx: me.groupIdx,
      year,
      periods: clean,
      note: note.trim().slice(0, 200),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    throw toMessage(err);
  }
}

/** Yönetici: birimin o yılki bütün planlarını dinler. */
export function subscribeToLeavePlans(
  unitId: string,
  year: number,
  onChange: (plans: LeavePlan[]) => void,
  onError: (err: Error) => void
): () => void {
  return onSnapshot(
    query(col(unitId), where('year', '==', year)),
    (snap) => onChange(snap.docs.map((d) => fromData(d.id, d.data()))),
    (err) => onError(toMessage(err))
  );
}
