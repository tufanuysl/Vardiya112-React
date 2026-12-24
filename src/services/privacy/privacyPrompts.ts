/**
 * Kişisel veri kullanılmadan önce gösterilen açıklamalar ve verilen rızaların kaydı (KVKK m.5, m.10).
 * Rıza yalnız bu telefonda ve hesaba bağlı saklanır; Ayarlar > Gizlilik ve KVKK'dan geri alınır.
 */
import { auth } from '../../firebase';

export type PrivacyPromptKind =
  | 'location'
  | 'location-permission'
  | 'location-off'
  | 'calendar';

export type ConsentPurpose = 'location';

/** Açıklama metni anlam değiştirirse artırılır; eski rıza geçersiz sayılır ve yeniden sorulur. */
const CONSENT_VERSION = 1;
export const CONSENT_CHANGED_EVENT = 'vardiya112-consent-changed';

const consentKey = (purpose: ConsentPurpose) =>
  `vardiya112.consent.${purpose}:${auth.currentUser?.uid || 'local'}`;

/** Rızanın verildiği an; yoksa null. */
export function getConsentDate(purpose: ConsentPurpose): Date | null {
  try {
    const raw = localStorage.getItem(consentKey(purpose));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { at?: string; version?: number };
    const at = new Date(parsed.at || '');
    return parsed.version === CONSENT_VERSION && !Number.isNaN(at.getTime()) ? at : null;
  } catch {
    return null;
  }
}

function writeConsent(purpose: ConsentPurpose, granted: boolean): void {
  try {
    if (granted) {
      localStorage.setItem(
        consentKey(purpose),
        JSON.stringify({ at: new Date().toISOString(), version: CONSENT_VERSION })
      );
    } else {
      localStorage.removeItem(consentKey(purpose));
    }
  } catch {
    // Depolama kapalıysa rıza hatırlanmaz; her kullanımda yeniden sorulur.
  }
  window.dispatchEvent(new CustomEvent(CONSENT_CHANGED_EVENT));
}

export const withdrawConsent = (purpose: ConsentPurpose): void => writeConsent(purpose, false);

type PromptHost = (kind: PrivacyPromptKind) => Promise<boolean>;
let promptHost: PromptHost | null = null;

/** Açıklama penceresini çizen bileşen kendini buraya bağlar. */
export function setPrivacyPromptHost(host: PromptHost | null): void {
  promptHost = host;
}

/** Açıklamayı gösterir, kişinin kararını döner. Pencere yoksa rıza verilmemiş sayılır. */
export function askPrivacyPrompt(kind: PrivacyPromptKind): Promise<boolean> {
  return promptHost ? promptHost(kind) : Promise.resolve(false);
}

/** Rıza varsa sormaz; yoksa açıklamayı gösterip kararı saklar. */
export async function ensureConsent(purpose: ConsentPurpose): Promise<boolean> {
  if (getConsentDate(purpose)) return true;
  const granted = await askPrivacyPrompt(purpose);
  if (granted) writeConsent(purpose, true);
  return granted;
}
