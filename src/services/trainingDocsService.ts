import { auth } from '../firebase';
import { installNativeNotifications } from './notifications/shiftAlarmService';
import { hasModernShell, replaceShellAlarms } from './platform/nativeShell';
import {
  buildExpiryReminders,
  DOC_REMINDER_ID_END,
  DOC_REMINDER_ID_START,
  sanitizeDoc,
  type TrainingDoc,
} from '../utils/trainingDocs';

// Ortak kullanılan telefonda bir hesabın belgeleri diğerine görünmez.
const storageKey = () => `vardiya112.trainingDocs.v1:${auth.currentUser?.uid || 'local'}`;
export const TRAINING_DOCS_CHANGED_EVENT = 'vardiya112:training-docs-changed';

export const getTrainingDocs = (): TrainingDoc[] => {
  try {
    const raw = localStorage.getItem(storageKey());
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list.map(sanitizeDoc).filter((d): d is TrainingDoc => d !== null) : [];
  } catch {
    return [];
  }
};

export const saveTrainingDocs = (docs: TrainingDoc[]): void => {
  try {
    localStorage.setItem(storageKey(), JSON.stringify(docs));
  } catch {
    // Depolama kapalıysa sessizce geç
  }
  window.dispatchEvent(new Event(TRAINING_DOCS_CHANGED_EVENT));
  void syncTrainingDocReminders(docs);
};

/** Belgelerin bitiş hatırlatmalarını telefonun bildirimlerine kurar. */
export const syncTrainingDocReminders = async (docs: TrainingDoc[]) =>
  installNativeNotifications(DOC_REMINDER_ID_START, DOC_REMINDER_ID_END, buildExpiryReminders(docs, new Date()), {
    alarm: false,
    id: 'vardiya112_documents_channel',
    name: 'Eğitim ve Belge Hatırlatmaları',
    description: 'Belgelerinin geçerliliği bitmeden önce haber verir',
    importance: 3,
  });

/** Oturum kapanınca bu kişinin belge hatırlatmaları telefonda kalmasın. */
export const clearTrainingDocReminders = (): void => {
  if (hasModernShell()) replaceShellAlarms(DOC_REMINDER_ID_START, DOC_REMINDER_ID_END, []);
};
