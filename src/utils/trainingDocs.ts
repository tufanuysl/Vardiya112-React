/**
 * Eğitim ve belge takibi: kişinin aldığı hizmet içi eğitimler ve süresi dolan belgeleri
 * (ör. ilk yardım sertifikası, ehliyet, telsiz belgesi). Yalnız bu cihazda durur.
 */
export interface TrainingDoc {
  id: string;
  title: string;
  /** Alındığı gün (ISO), isteğe bağlı */
  takenOn: string;
  /** Geçerlilik sonu (ISO), isteğe bağlı */
  expiresOn: string;
  note: string;
}

export type TrainingDocStatus = 'expired' | 'soon' | 'ok' | 'no-expiry';

export const SOON_DAYS = 30;
const DAY = 86400000;
const ISO_RE = /^\d{4}-\d{2}-\d{2}$/;

const atNoon = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d, 12, 0, 0, 0);
};

/** Bugünden geçerlilik sonuna kalan gün (geçmişse eksi). */
export const daysUntil = (iso: string, now: Date): number | null => {
  if (!ISO_RE.test(iso)) return null;
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12);
  return Math.round((atNoon(iso).getTime() - today.getTime()) / DAY);
};

export const docStatus = (doc: TrainingDoc, now: Date): TrainingDocStatus => {
  const left = daysUntil(doc.expiresOn, now);
  if (left === null) return 'no-expiry';
  if (left < 0) return 'expired';
  if (left <= SOON_DAYS) return 'soon';
  return 'ok';
};

/** Süresi dolanlar önce, sonra en yakın bitiş; bitişi olmayanlar sonda. */
export const sortDocs = (docs: TrainingDoc[]): TrainingDoc[] =>
  [...docs].sort((a, b) => {
    const ax = ISO_RE.test(a.expiresOn) ? a.expiresOn : '9999';
    const bx = ISO_RE.test(b.expiresOn) ? b.expiresOn : '9999';
    return ax === bx ? a.title.localeCompare(b.title, 'tr') : ax.localeCompare(bx);
  });

export interface ExpiryReminder {
  id: number;
  at: Date;
  title: string;
  body: string;
}

export const DOC_REMINDER_ID_START = 70400;
export const DOC_REMINDER_ID_END = 70500;

/** Her belge için bitişten 30 ve 7 gün önce, saat 10:00'da hatırlatma. */
export const buildExpiryReminders = (docs: TrainingDoc[], now: Date): ExpiryReminder[] => {
  const out: Omit<ExpiryReminder, 'id'>[] = [];
  for (const d of docs) {
    if (!ISO_RE.test(d.expiresOn)) continue;
    const end = atNoon(d.expiresOn);
    for (const before of [30, 7]) {
      const at = new Date(end.getFullYear(), end.getMonth(), end.getDate() - before, 10, 0, 0, 0);
      if (at.getTime() <= now.getTime()) continue;
      out.push({
        at,
        title: `${d.title} ${before} gün sonra bitiyor`,
        body: `Geçerlilik sonu ${end.getDate()}.${String(end.getMonth() + 1).padStart(2, '0')}.${end.getFullYear()}. Yenilemek için vaktin var.`,
      });
    }
  }
  return out
    .sort((a, b) => a.at.getTime() - b.at.getTime())
    .slice(0, DOC_REMINDER_ID_END - DOC_REMINDER_ID_START)
    .map((r, i) => ({ ...r, id: DOC_REMINDER_ID_START + i }));
};

export const sanitizeDoc = (raw: Partial<TrainingDoc>): TrainingDoc | null => {
  const title = String(raw.title || '').trim().slice(0, 80);
  if (!title) return null;
  return {
    id: String(raw.id || `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`),
    title,
    takenOn: ISO_RE.test(String(raw.takenOn || '')) ? String(raw.takenOn) : '',
    expiresOn: ISO_RE.test(String(raw.expiresOn || '')) ? String(raw.expiresOn) : '',
    note: String(raw.note || '').trim().slice(0, 200),
  };
};
