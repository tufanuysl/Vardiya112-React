/**
 * Devir-teslim notları.
 * Nöbetten çıkan grubun doğrulanmış personeli gelen gruba kısa not bırakır; aynı kurumdan
 * doğrulanmış personel okur ve "Okudum" der. Hasta ya da arayan kişi bilgisi yazılmaz.
 * Kayıtlar: units/{unitId}/handoverNotes/{tarih_vardiya_gGrup}
 */
import {
  arrayUnion,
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
import { readMyIdentity, SwapBoardError } from './swapBoardService';
import { HANDOVER_TEXT_MAX, handoverNoteId, type HandoverShiftType } from '../utils/handover';

export interface HandoverNote {
  id: string;
  unitId: string;
  groupIdx: number;
  shiftDate: string;
  shiftType: HandoverShiftType;
  text: string;
  authorUid: string;
  authorName: string;
  ackUids: string[];
  updatedAtMs: number | null;
}

export class HandoverError extends Error {
  code: 'NOT_SIGNED_IN' | 'NOT_VERIFIED' | 'PERMISSION' | 'UNKNOWN';
  constructor(code: HandoverError['code'], message: string) {
    super(message);
    this.code = code;
  }
}

const toHandoverError = (err: unknown): HandoverError => {
  if (err instanceof HandoverError) return err;
  if (err instanceof SwapBoardError) {
    if (err.code === 'NOT_SIGNED_IN') return new HandoverError('NOT_SIGNED_IN', 'Devir notları için giriş yapman gerekiyor.');
    if (err.code === 'NOT_VERIFIED') {
      return new HandoverError('NOT_VERIFIED', 'Kurum kaydın henüz doğrulanmamış. Yöneticin onaylayınca devir notlarını kullanabilirsin.');
    }
  }
  if ((err as { code?: string } | null)?.code === 'permission-denied') {
    return new HandoverError(
      'PERMISSION',
      auth.currentUser
        ? 'Devir notları kurumunda henüz açılmamış ya da bu not senin grubunun değil.'
        : 'Devir notları için giriş yapman gerekiyor.'
    );
  }
  return new HandoverError('UNKNOWN', 'İşlem tamamlanamadı. Bağlantını kontrol edip tekrar dene.');
};

const notesCollection = (unitId: string) => collection(db, 'units', unitId, 'handoverNotes');

const millisOf = (v: unknown): number | null => {
  const t = v as { toMillis?: () => number } | null;
  return t && typeof t.toMillis === 'function' ? t.toMillis() : null;
};

/** Verilen günden sonraki notları canlı dinler. */
export function subscribeToHandoverNotes(
  unitId: string,
  fromISO: string,
  onChange: (notes: HandoverNote[]) => void,
  onError: (err: HandoverError) => void
): () => void {
  const q = query(notesCollection(unitId), where('shiftDate', '>=', fromISO));
  return onSnapshot(
    q,
    (snap) => {
      const list: HandoverNote[] = [];
      snap.forEach((d) => {
        const data = d.data();
        list.push({
          id: d.id,
          unitId: String(data.unitId || ''),
          groupIdx: typeof data.groupIdx === 'number' ? data.groupIdx : -1,
          shiftDate: String(data.shiftDate || ''),
          shiftType: data.shiftType as HandoverShiftType,
          text: String(data.text || ''),
          authorUid: String(data.authorUid || ''),
          authorName: String(data.authorName || ''),
          ackUids: Array.isArray(data.ackUids) ? data.ackUids.filter((x: unknown) => typeof x === 'string') : [],
          updatedAtMs: millisOf(data.updatedAt),
        });
      });
      onChange(list);
    },
    (err) => onError(toHandoverError(err))
  );
}

/** Kendi grubunun nöbeti için notu yazar ya da günceller. */
export async function saveHandoverNote(
  unitId: string,
  input: { shiftDate: string; shiftType: HandoverShiftType; text: string }
): Promise<void> {
  try {
    const me = await readMyIdentity();
    const text = input.text.trim().slice(0, HANDOVER_TEXT_MAX);
    if (!text) throw new HandoverError('UNKNOWN', 'Notunu yaz.');
    const ref = doc(notesCollection(unitId), handoverNoteId(input.shiftDate, input.shiftType, me.groupIdx));
    const existing = await getDoc(ref).catch(() => null);
    if (existing?.exists()) {
      await updateDoc(ref, { text, authorUid: me.uid, authorName: me.name, updatedAt: serverTimestamp() });
      return;
    }
    await setDoc(ref, {
      unitId,
      groupIdx: me.groupIdx,
      shiftDate: input.shiftDate,
      shiftType: input.shiftType,
      text,
      authorUid: me.uid,
      authorName: me.name,
      ackUids: [],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    throw toHandoverError(err);
  }
}

export async function acknowledgeHandoverNote(unitId: string, noteId: string): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new HandoverError('NOT_SIGNED_IN', 'Devir notları için giriş yapman gerekiyor.');
  try {
    await updateDoc(doc(notesCollection(unitId), noteId), { ackUids: arrayUnion(uid), updatedAt: serverTimestamp() });
  } catch (err) {
    throw toHandoverError(err);
  }
}

export async function deleteHandoverNote(unitId: string, noteId: string): Promise<void> {
  try {
    await deleteDoc(doc(notesCollection(unitId), noteId));
  } catch (err) {
    throw toHandoverError(err);
  }
}
