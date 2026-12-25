/** Aile sayfasının Firestore kaydı: familyPages/{gizli kimlik} -> { ownerUid, content (.ics), updatedAt }. */
export const FAMILY_PAGE_COLLECTION = 'familyPages';

export const isFamilyPageToken = (token: string): boolean => /^[a-f0-9]{64}$/.test(token);

/** 32 rastgele bayt, 64 onaltılık karakter. */
export function newFamilyPageToken(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}
