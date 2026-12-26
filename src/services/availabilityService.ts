/**
 * Müsaitlik işareti: kişi ek nöbete ya da takasa müsait olduğu günleri işaretler.
 * Kayıt: units/{unitId}/availability/{uid}. Aynı kurumun doğrulanmış personeli ve nöbet yetkili yönetici okur.
 */
import { collection, deleteDoc, doc, getDoc, onSnapshot, serverTimestamp, setDoc } from 'firebase/firestore';
import { auth, db } from '../firebase';
import { readMyIdentity, SwapBoardError } from './swapBoardService';

export interface AvailabilityMark {
  uid: string;
  name: string;
  groupIdx: number;
  days: string[];
}

const ISO_RE = /^\d{4}-\d{2}-\d{2}$/;
export const MAX_AVAILABILITY_DAYS = 62;

/** Geçmiş günleri ve bozuk değerleri atar, sıralar, en çok 62 gün bırakır. */
export const cleanAvailabilityDays = (days: unknown, todayISO: string): string[] =>
  Array.from(
    new Set((Array.isArray(days) ? days : []).filter((d): d is string => typeof d === 'string' && ISO_RE.test(d) && d >= todayISO))
  )
    .sort()
    .slice(0, MAX_AVAILABILITY_DAYS);

/** Gün -> o gün müsait olan kişiler. */
export const availabilityByDay = (marks: AvailabilityMark[]): Map<string, AvailabilityMark[]> => {
  const out = new Map<string, AvailabilityMark[]>();
  for (const m of marks) {
    for (const d of m.days) {
      const list = out.get(d) || [];
      list.push(m);
      out.set(d, list);
    }
  }
  return out;
};

const toMessage = (err: unknown): Error => {
  if (err instanceof SwapBoardError) return new Error(err.message);
  if ((err as { code?: string } | null)?.code === 'permission-denied') {
    return new Error('Müsaitlik işareti kurumunda henüz açılmamış ya da bu işlem için yetkin yok.');
  }
  return new Error('İşlem tamamlanamadı. Bağlantını kontrol edip tekrar dene.');
};

export function subscribeToAvailability(
  unitId: string,
  todayISO: string,
  onChange: (marks: AvailabilityMark[]) => void,
  onError: (err: Error) => void
): () => void {
  return onSnapshot(
    collection(db, 'units', unitId, 'availability'),
    (snap) => {
      const list: AvailabilityMark[] = [];
      snap.forEach((d) => {
        const x = d.data();
        const days = cleanAvailabilityDays(x.days, todayISO);
        if (days.length === 0) return;
        list.push({ uid: d.id, name: String(x.personName || ''), groupIdx: Number(x.groupIdx ?? -1), days });
      });
      onChange(list);
    },
    (err) => onError(toMessage(err))
  );
}

export async function saveMyAvailability(unitId: string, days: string[], todayISO: string): Promise<void> {
  try {
    const me = await readMyIdentity();
    const ref = doc(db, 'units', unitId, 'availability', me.uid);
    const kept = cleanAvailabilityDays(days, todayISO);
    // Son gün de kaldırılınca kişinin adı sunucuda boş kayıtla kalmaz
    if (kept.length === 0) {
      await deleteDoc(ref);
      return;
    }
    await setDoc(ref, {
      unitId,
      ownerUid: me.uid,
      personName: me.name,
      groupIdx: me.groupIdx,
      days: kept,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    throw toMessage(err);
  }
}

/**
 * Hesap silinirken kişinin adını ve işaretlediği günleri biriminden siler. Birim profilden okunduğu için
 * profil silinmeden önce çağrılmalıdır.
 */
export async function deleteMyAvailability(): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  const profile = await getDoc(doc(db, 'userProfiles', uid));
  const unitId = profile.data()?.activeUnitId;
  if (typeof unitId !== 'string' || !unitId) return;
  await deleteDoc(doc(db, 'units', unitId, 'availability', uid));
}
