import { doc, getDoc } from 'firebase/firestore';
import { auth, db } from '../firebase';
import { ApiError, apiRequest } from './api/apiClient';
import { pulseMonthKey, type PulseResult } from '../utils/pulse';

const answeredKey = () => `vardiya112.pulse.v1:${auth.currentUser?.uid || 'local'}`;

/** Bu ay bu cihazdan yanıt verildi mi (asıl denetim sunucuda). */
export const hasAnsweredThisMonth = (): boolean => {
  try {
    return localStorage.getItem(answeredKey()) === pulseMonthKey(new Date());
  } catch {
    return false;
  }
};

const markAnswered = () => {
  try {
    localStorage.setItem(answeredKey(), pulseMonthKey(new Date()));
  } catch {
    // ignore
  }
};

export async function submitPulse(unitId: string, answers: number[]): Promise<void> {
  try {
    await apiRequest<{ ok?: boolean }>('/api/pulse/answer', {
      method: 'POST',
      body: { unitId, answers },
      headers: { 'Content-Type': 'application/json' },
    });
    markAnswered();
  } catch (err) {
    if (err instanceof ApiError && /zaten/i.test(err.message)) {
      markAnswered();
      throw new Error('Bu ayın anketini zaten yanıtladın.');
    }
    throw new Error(err instanceof Error && err.message ? err.message : 'Yanıt gönderilemedi.');
  }
}

/** Yönetici: ayın toplamı. Yanıt 5'ten azsa kurallar okumaya izin vermez, null döner. */
export async function getPulseResult(unitId: string, month: string): Promise<PulseResult | null> {
  try {
    const snap = await getDoc(doc(db, 'units', unitId, 'pulseResults', month));
    if (!snap.exists()) return null;
    const x = snap.data();
    return { month, count: Number(x.count) || 0, sums: Array.isArray(x.sums) ? x.sums.map(Number) : [] };
  } catch {
    return null;
  }
}
