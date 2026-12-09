import {
  deleteObject,
  getDownloadURL,
  ref,
  uploadString,
  type FirebaseStorage,
} from 'firebase/storage';
import { storage as defaultStorage } from '../firebase';

export const ALLOWED_PRIVATE_ATTACHMENT_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
] as const;

export const MAX_PRIVATE_ATTACHMENT_BYTES = 5 * 1024 * 1024; // 5 MB

export function sanitizeStorageFileName(rawName?: string, fallbackExt = 'jpg'): string {
  const trMap: Record<string, string> = {
    ç: 'c',
    Ç: 'c',
    ğ: 'g',
    Ğ: 'g',
    ı: 'i',
    İ: 'i',
    I: 'i',
    ö: 'o',
    Ö: 'o',
    ş: 's',
    Ş: 's',
    ü: 'u',
    Ü: 'u',
  };
  const base = (rawName || '')
    .trim()
    .split(/[\\/]/)
    .pop() || '';
  const ascii = base
    .split('')
    .map((ch) => trMap[ch] || ch)
    .join('')
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '_')
    .replace(/\.{2,}/g, '.')
    .replace(/^[_.-]+|[_.-]+$/g, '')
    .slice(0, 80);

  if (!ascii || ascii.length < 3) {
    return `rapor_belgesi.${fallbackExt}`;
  }
  return ascii;
}

export function isAllowedPrivateAttachmentMime(mimeType?: string): boolean {
  const clean = (mimeType || '').trim().toLowerCase();
  return (ALLOWED_PRIVATE_ATTACHMENT_TYPES as readonly string[]).includes(clean);
}

/**
 * Builds a deterministic, path-traversal-proof Firebase Storage path bound to
 * unitId, groupIdx, ownerUid (or admin scope), and recordId.
 */
export function buildPrivateAttachmentStoragePath(params: {
  unitId: string;
  groupIdx: number;
  recordId: string;
  ownerUid?: string | null;
  fileName?: string;
  mimeType?: string;
}): string {
  const safeUnitId = (params.unitId || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
  const safeRecordId = (params.recordId || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
  const safeGroupIdx = Math.min(9, Math.max(0, Math.round(params.groupIdx || 0)));
  const safeOwnerUid = (params.ownerUid || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);

  if (!safeUnitId || !safeRecordId) {
    throw new Error('Geçersiz kurum veya kayıt kimliği nedeniyle dosya yolu oluşturulamadı.');
  }

  const fallbackExt = params.mimeType === 'application/pdf' ? 'pdf' : 'jpg';
  const safeFile = sanitizeStorageFileName(params.fileName, fallbackExt);

  if (safeOwnerUid) {
    return `units/${safeUnitId}/groups/${safeGroupIdx}/users/${safeOwnerUid}/${safeRecordId}/${safeFile}`;
  }
  return `units/${safeUnitId}/groups/${safeGroupIdx}/admin/${safeRecordId}/${safeFile}`;
}

/**
 * Uploads a private medical report photo / PDF data URL into Firebase Storage under
 * strict path-scoped Storage Rules. Returns the Storage path on success, or null if
 * Storage is unavailable/unconfigured (so caller can fall back to private Firestore storage).
 */
export async function uploadPrivateAttachmentToStorage(params: {
  unitId: string;
  groupIdx: number;
  recordId: string;
  ownerUid?: string | null;
  dataUrl: string;
  fileName?: string;
  mimeType?: string;
  storageInstance?: FirebaseStorage | null;
}): Promise<string | null> {
  const activeStorage = params.storageInstance !== undefined ? params.storageInstance : defaultStorage;
  if (!activeStorage) return null;

  const cleanDataUrl = (params.dataUrl || '').trim();
  if (!cleanDataUrl.startsWith('data:')) {
    return null;
  }

  const detectedMime =
    (params.mimeType || '').trim().toLowerCase() ||
    cleanDataUrl.match(/^data:([^;]+);/i)?.[1]?.toLowerCase() ||
    'image/jpeg';

  if (!isAllowedPrivateAttachmentMime(detectedMime)) {
    throw new Error(
      'Yalnızca JPG, PNG, WEBP veya PDF formatındaki rapor ve belge dosyaları yüklenebilir.'
    );
  }

  // Approximate decoded byte length from base64 payload
  const commaIdx = cleanDataUrl.indexOf(',');
  const base64Body = commaIdx >= 0 ? cleanDataUrl.slice(commaIdx + 1) : '';
  const estimatedBytes = Math.ceil((base64Body.length * 3) / 4);
  if (estimatedBytes > MAX_PRIVATE_ATTACHMENT_BYTES) {
    throw new Error('Ek dosya boyutu 5 MB sınırını aşamaz.');
  }

  const storagePath = buildPrivateAttachmentStoragePath({
    unitId: params.unitId,
    groupIdx: params.groupIdx,
    recordId: params.recordId,
    ownerUid: params.ownerUid,
    fileName: params.fileName,
    mimeType: detectedMime,
  });

  try {
    const fileRef = ref(activeStorage, storagePath);
    await uploadString(fileRef, cleanDataUrl, 'data_url', {
      contentType: detectedMime,
      customMetadata: {
        unitId: params.unitId,
        groupIdx: String(Math.min(9, Math.max(0, Math.round(params.groupIdx || 0)))),
        ownerUid: (params.ownerUid || '').trim(),
        recordId: params.recordId,
      },
    });
    return storagePath;
  } catch {
    // Graceful fallback when Firebase Storage bucket is unavailable/offline in local preview
    return null;
  }
}

/**
 * Resolves an authorized download URL for a protected Storage path.
 * Access is enforced server-side by `storage.rules`.
 */
export async function resolvePrivateAttachmentDownloadUrl(
  storagePath?: string | null,
  storageInstance?: FirebaseStorage | null
): Promise<string | null> {
  const cleanPath = (storagePath || '').trim();
  if (!cleanPath || !cleanPath.startsWith('units/')) return null;
  const activeStorage = storageInstance !== undefined ? storageInstance : defaultStorage;
  if (!activeStorage) return null;
  try {
    return await getDownloadURL(ref(activeStorage, cleanPath));
  } catch {
    return null;
  }
}

/**
 * Deletes a protected attachment object from Firebase Storage (non-fatal if already absent).
 */
export async function deletePrivateAttachmentFromStorage(
  storagePath?: string | null,
  storageInstance?: FirebaseStorage | null
): Promise<void> {
  const cleanPath = (storagePath || '').trim();
  if (!cleanPath || !cleanPath.startsWith('units/')) return;
  const activeStorage = storageInstance !== undefined ? storageInstance : defaultStorage;
  if (!activeStorage) return;
  try {
    await deleteObject(ref(activeStorage, cleanPath));
  } catch {
    // Non-fatal if file does not exist or Storage is unavailable
  }
}
