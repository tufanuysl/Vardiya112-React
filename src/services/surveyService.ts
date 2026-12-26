import { deleteDoc, doc, getDoc, increment, serverTimestamp, Timestamp, updateDoc, writeBatch } from 'firebase/firestore';
import { auth, db } from '../firebase';
import { cleanSurveyOptions, SURVEY_MAX_OPTIONS, surveyFallbackText, surveyProblem, type SurveyResult } from '../utils/survey';
import { deleteUnitAnnouncementFromCloud } from './institutionUnitService';

const VOTE_KEYS = Array.from({ length: SURVEY_MAX_OPTIONS }, (_, i) => `o${i}`);

const votesOf = (value: (index: number) => unknown) => Object.fromEntries(VOTE_KEYS.map((key, i) => [key, value(i)]));

const announcementRef = (unitId: string, surveyId: string) => doc(db, 'units', unitId, 'announcements', surveyId);
const resultRef = (unitId: string, surveyId: string) => doc(db, 'units', unitId, 'surveyResults', surveyId);
const voterRef = (unitId: string, surveyId: string, uid: string) => doc(db, 'units', unitId, 'surveyVoters', `${surveyId}_${uid}`);

/** Anketi birimin duyurularına ekler ve sıfırdan başlayan sayımını açar. */
export async function publishSurvey(params: {
  unitId: string;
  question: string;
  details: string;
  options: string[];
  endsAt: Date;
  authorName: string;
}): Promise<void> {
  const user = auth.currentUser;
  if (!user) throw new Error('Anket yayınlamak için yeniden giriş yap.');
  const problem = surveyProblem(params.question, params.options);
  if (problem) throw new Error(problem);
  const options = cleanSurveyOptions(params.options).slice(0, SURVEY_MAX_OPTIONS);
  const surveyId = `ann_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const batch = writeBatch(db);
  batch.set(announcementRef(params.unitId, surveyId), {
    unitId: params.unitId,
    title: params.question.trim().slice(0, 140),
    content: params.details.trim().slice(0, 1800) || surveyFallbackText(options),
    authorName: params.authorName.trim().slice(0, 100) || 'Yönetici',
    authorUid: user.uid,
    attachmentName: '',
    attachmentType: '',
    attachmentDataUrl: '',
    surveyOptions: options,
    surveyEndsAt: Timestamp.fromDate(params.endsAt),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  batch.set(resultRef(params.unitId, surveyId), { unitId: params.unitId, surveyId, count: 0, votes: votesOf(() => 0) });
  await batch.commit();
}

export const endSurvey = (unitId: string, surveyId: string): Promise<void> =>
  updateDoc(announcementRef(unitId, surveyId), { surveyEndsAt: serverTimestamp(), updatedAt: serverTimestamp() });

export async function deleteSurvey(unitId: string, surveyId: string): Promise<void> {
  await deleteDoc(resultRef(unitId, surveyId));
  await deleteUnitAnnouncementFromCloud(unitId, surveyId);
}

const answered = new Set<string>();

export async function hasAnsweredSurvey(unitId: string, surveyId: string): Promise<boolean> {
  const uid = auth.currentUser?.uid;
  if (!uid) return false;
  const key = `${uid}:${surveyId}`;
  if (answered.has(key)) return true;
  const found = await getDoc(voterRef(unitId, surveyId, uid))
    .then((snap) => snap.exists())
    .catch(() => false);
  if (found) answered.add(key);
  return found;
}

/**
 * Tek yazımda seçeneğin sayısı artar ve "yanıt verdi" kaydı açılır. Bu kayıt seçilen yanıtı içermez,
 * yöneticiye de kapalıdır; kurallar ikinci yanıtı reddeder.
 */
export async function answerSurvey(unitId: string, surveyId: string, choice: number): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Yanıt vermek için giriş yapman gerekiyor.');
  const batch = writeBatch(db);
  batch.set(voterRef(unitId, surveyId, uid), { surveyId });
  batch.update(resultRef(unitId, surveyId), { count: increment(1), [`votes.o${choice}`]: increment(1) });
  try {
    await batch.commit();
    answered.add(`${uid}:${surveyId}`);
  } catch (err) {
    if (await hasAnsweredSurvey(unitId, surveyId)) return;
    throw new Error(
      (err as { code?: string })?.code === 'permission-denied'
        ? 'Yanıtın alınamadı. Anket bitmiş ya da hesabın henüz bu birimde onaylanmamış olabilir.'
        : 'Yanıt gönderilemedi. Biraz sonra yeniden dene.'
    );
  }
}

/** Yönetici için toplam. Yeterli yanıt yoksa kurallar okutmaz, null döner. */
export async function getSurveyResult(unitId: string, surveyId: string): Promise<SurveyResult | null> {
  try {
    const data = (await getDoc(resultRef(unitId, surveyId))).data();
    return data ? { count: Number(data.count) || 0, votes: VOTE_KEYS.map((key) => Number(data.votes?.[key]) || 0) } : null;
  } catch {
    return null;
  }
}
