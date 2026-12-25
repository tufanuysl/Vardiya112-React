import { doc, getDoc, increment, writeBatch } from 'firebase/firestore';
import { auth, db } from '../firebase';
import { isValidPulseAnswers, pulseMonthKeyIstanbul, type PulseResult } from '../utils/pulse';

const answeredKey = () => `vardiya112.pulse.v1:${auth.currentUser?.uid || 'local'}`;

/** Bu ay bu cihazdan yanıt verildi mi (asıl denetim Firestore kurallarında). */
export const hasAnsweredThisMonth = (): boolean => {
  try {
    return localStorage.getItem(answeredKey()) === pulseMonthKeyIstanbul(new Date());
  } catch {
    return false;
  }
};

const markAnswered = () => {
  try {
    localStorage.setItem(answeredKey(), pulseMonthKeyIstanbul(new Date()));
  } catch {
    // ignore
  }
};

/**
 * Sunucusuz yanıt: tek yazımda ayın toplamı artırılır ve "bu ay yanıt verdi" kaydı açılır.
 * Yanıtın kendisi kişiyle birlikte hiçbir yerde tutulmaz; kurallar ikinci yanıtı reddeder.
 */
export async function submitPulse(unitId: string, answers: number[]): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Yanıt vermek için giriş yapman gerekiyor.');
  if (!isValidPulseAnswers(answers)) throw new Error('Her soruya 1 ile 5 arasında bir yanıt ver.');
  const month = pulseMonthKeyIstanbul(new Date());
  const voterRef = doc(db, 'units', unitId, 'pulseVoters', `${month}_${uid}`);
  const resultRef = doc(db, 'units', unitId, 'pulseResults', month);
  const batch = writeBatch(db);
  batch.set(voterRef, { month });
  batch.set(
    resultRef,
    {
      unitId,
      month,
      count: increment(1),
      sums: { q0: increment(answers[0]), q1: increment(answers[1]), q2: increment(answers[2]) },
    },
    { merge: true }
  );
  try {
    await batch.commit();
    markAnswered();
  } catch (err) {
    const already = await getDoc(voterRef)
      .then((s) => s.exists())
      .catch(() => false);
    if (already) {
      markAnswered();
      throw new Error('Bu ayın anketini zaten yanıtladın.');
    }
    const code = (err as { code?: string })?.code;
    throw new Error(
      code === 'permission-denied' ? 'Anket yalnız kurumda doğrulanmış personele açık.' : 'Yanıt gönderilemedi. Biraz sonra yeniden dene.'
    );
  }
}

/** Yönetici: ayın toplamı. Yanıt 5'ten azsa kurallar okumaya izin vermez, null döner. */
export async function getPulseResult(unitId: string, month: string): Promise<PulseResult | null> {
  try {
    const snap = await getDoc(doc(db, 'units', unitId, 'pulseResults', month));
    if (!snap.exists()) return null;
    const x = snap.data();
    const raw = x.sums;
    const sums = Array.isArray(raw)
      ? raw.map(Number)
      : raw && typeof raw === 'object'
      ? [Number(raw.q0) || 0, Number(raw.q1) || 0, Number(raw.q2) || 0]
      : [];
    return { month, count: Number(x.count) || 0, sums };
  } catch {
    return null;
  }
}
