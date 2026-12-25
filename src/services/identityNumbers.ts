/**
 * Güvenlik biriminin çizelge çıktısındaki T.C. kimlik numaraları. Kayıtlar: units/{birim}/identityNumbers/{kişi}
 * Numarayı yalnız kişinin kendisi, KVKK açıklamasını onaylayarak yazar ve istediği an siler. Birimin
 * çizelgesini düzenleyen ya da çıktısını alan yetkili yöneticiler yalnız okur; başkasının yerine yazamaz.
 */
import { collection, deleteDoc, doc, getDoc, getDocs, serverTimestamp, setDoc, updateDoc, type Firestore } from 'firebase/firestore';
import { auth, db } from '../firebase';
import { KVKK_TEXT_DATE } from '../legal/kvkk';
import { isValidIdentityNumber, stripIdentityNumbers } from '../utils/identityNumber';
import { buildPersonLockKey } from '../utils/rosterIdentity';
import { readMyIdentity, SwapBoardError } from './swapBoardService';

const ref = (unitId: string, personKey: string, store: Firestore = db) => doc(store, 'units', unitId, 'identityNumbers', personKey);

/** Bakılan birim kişinin kendi birimi değil; numara girişi orada gösterilmez. */
export class OtherUnitError extends Error {}

const toMessage = (err: unknown): Error => {
  if (err instanceof OtherUnitError) return err;
  if (err instanceof SwapBoardError && err.code === 'NOT_VERIFIED') {
    return new Error('Hesabın henüz onaylanmamış. Yöneticin onaylayınca numaranı girebilirsin.');
  }
  if (err instanceof SwapBoardError) return new Error(err.message);
  if ((err as { code?: string } | null)?.code === 'permission-denied') {
    return new Error('Sunucu izin vermedi. Bu özellik kurumunda henüz açılmamış olabilir.');
  }
  return new Error('İnternetini kontrol edip yeniden dene.');
};

const myKey = async (unitId: string): Promise<string> => {
  const me = await readMyIdentity();
  if (me.unitId !== unitId) throw new OtherUnitError('Numaranı yalnız kendi birimin için girebilirsin.');
  return buildPersonLockKey(me.name);
};

/** Kişinin kendi kaydı; yoksa boş metin. */
export async function getMyIdentityNumber(unitId: string): Promise<string> {
  try {
    const snap = await getDoc(ref(unitId, await myKey(unitId)));
    return snap.exists() ? String(snap.data().number || '') : '';
  } catch (err) {
    throw toMessage(err);
  }
}

/** Yalnız açıklama okunup onaylandıktan sonra çağrılır; onaylanan metnin tarihi kayda yazılır. */
export async function saveMyIdentityNumber(unitId: string, number: string): Promise<void> {
  if (!isValidIdentityNumber(number)) throw new Error('Bu numara geçerli değil. 11 haneyi kontrol et.');
  try {
    const personKey = await myKey(unitId);
    await setDoc(ref(unitId, personKey), {
      unitId,
      personKey,
      ownerUid: auth.currentUser?.uid || '',
      number,
      noticeDate: KVKK_TEXT_DATE,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    throw toMessage(err);
  }
}

export async function deleteMyIdentityNumber(unitId: string): Promise<void> {
  try {
    await deleteDoc(ref(unitId, await myKey(unitId)));
  } catch (err) {
    throw toMessage(err);
  }
}

/** Hesabın birimle bağı kalkınca numara da silinir. Asıl işlemi durdurmaz. */
export const forgetIdentityNumber = (unitId: string, personKey: string, store: Firestore = db): Promise<void> =>
  deleteDoc(ref(unitId, personKey, store)).catch(() => undefined);

/**
 * Çıktıya basılacak numaralar: { kişi anahtarı: numara }. Yetkili yöneticiye birimin girilmiş bütün
 * numaraları, personele yalnız kendi numarası gelir. Hiçbirine ulaşılamazsa çıktı numarasız hazırlanır.
 */
export async function loadIdentityNumbersForOutput(unitId: string, asAdmin: boolean): Promise<Record<string, string>> {
  if (asAdmin) {
    try {
      const snap = await getDocs(collection(db, 'units', unitId, 'identityNumbers'));
      return Object.fromEntries(snap.docs.map((d) => [d.id, String(d.data().number || '')]));
    } catch {
      // Çizelge yetkisi olmayan yönetici de kendi numarasını görür
    }
  }
  try {
    const personKey = await myKey(unitId);
    const snap = await getDoc(ref(unitId, personKey));
    return snap.exists() ? { [personKey]: String(snap.data().number || '') } : {};
  } catch {
    return {};
  }
}

/** Eski sürümlerin birimin çıktı ayarlarına yazdığı numaraları sunucudan siler. Temizlenen birim sayısını döndürür. */
export async function removeSharedIdentityNumbers(unitIds: string[], actorUid: string, store: Firestore = db): Promise<number> {
  let cleaned = 0;
  for (const unitId of unitIds) {
    const styleRef = doc(store, 'units', unitId, 'tableMeta', 'style');
    const before = (await getDoc(styleRef)).data()?.pdfDocMetaJson;
    if (typeof before !== 'string') continue;
    const after = stripIdentityNumbers(before);
    if (after === before) continue;
    await updateDoc(styleRef, { pdfDocMetaJson: after, updatedByUid: actorUid, updatedAt: serverTimestamp() });
    cleaned += 1;
  }
  return cleaned;
}

/** Eski sürümlerin bu cihazda bıraktığı numaraları siler. */
export function removeStoredIdentityNumbers(): void {
  try {
    for (const key of Object.keys(localStorage)) {
      if (!key.startsWith('vardiya112_official_doc_meta')) continue;
      const before = localStorage.getItem(key) || '';
      const after = stripIdentityNumbers(before);
      if (after !== before) localStorage.setItem(key, after);
    }
  } catch {
    // Depolama kapalıysa silinecek bir şey de yoktur
  }
}
