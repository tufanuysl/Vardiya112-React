import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import { auth, db } from '../firebase';
import type { AppReleasePackageDoc } from '../types';
import { normalizeSha256Hex } from '../utils/appUpdateManifest';

const CHUNK_SIZE_BYTES = 512 * 1024; // 512 KB raw -> ~682 KB base64 (< 760 KB rule limit)
const MAX_CHUNKS = 64; // Up to 32 MB per release package
const PARALLEL_BATCH_SIZE = 4;

export interface PackageTransferProgress {
  phase: 'downloading' | 'uploading' | 'verifying';
  percent: number;
  bytesTransferred: number;
  totalBytes: number;
}

export async function sha256HexBytes(bytes: Uint8Array): Promise<string> {
  if (typeof crypto === 'undefined' || !crypto.subtle) {
    throw new Error('Bu cihazda SHA-256 doğrulaması (Web Crypto) desteklenmiyor.');
  }
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const digest = await crypto.subtle.digest('SHA-256', copy.buffer);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function uint8ToBase64(bytes: Uint8Array): string {
  const SLICE = 0x8000;
  const parts: string[] = [];
  for (let i = 0; i < bytes.length; i += SLICE) {
    const chunk = bytes.subarray(i, Math.min(i + SLICE, bytes.length));
    parts.push(String.fromCharCode(...chunk));
  }
  return btoa(parts.join(''));
}

function base64ToUint8(base64: string): Uint8Array {
  const binary = atob(base64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

function makeChunkDocId(index: number): string {
  return `c_${String(index).padStart(3, '0')}`;
}

export function makeReleasePackageId(kind: 'ota' | 'apk', releaseId: string): string {
  const safeRel = releaseId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 100);
  return `${kind}_${safeRel}`;
}

async function cleanupOldReleasePackages(kind: 'ota' | 'apk', keepPackageId: string): Promise<void> {
  try {
    const q = query(collection(db, 'appReleasePackages'), where('kind', '==', kind));
    const snap = await getDocs(q);
    if (snap.size <= 2) return;

    const docs = snap.docs
      .map((d) => {
        const data = d.data() as Partial<AppReleasePackageDoc> & {
          createdAt?: { toMillis?: () => number };
        };
        const createdMs =
          typeof data.createdAt?.toMillis === 'function' ? data.createdAt.toMillis() : 0;
        return {
          id: d.id,
          chunkCount: Number(data.chunkCount || 0),
          createdMs,
        };
      })
      .sort((a, b) => b.createdMs - a.createdMs);

    const active = (await getDocFromServer(doc(db,'appMeta','release'))).data();
    const activeId = kind === 'ota' ? active?.otaPackageId : active?.apkPackageId;
    const toKeep = new Set<string>([keepPackageId]);
    if (activeId) toKeep.add(activeId);
    for (const item of docs) {
      if (toKeep.size < 2) toKeep.add(item.id);
    }

    for (const item of docs) {
      // Never delete a package that may still be uploading in another session.
      if (toKeep.has(item.id) || !item.createdMs || Date.now() - item.createdMs < 86400000) continue;
      for (let idx = 0; idx < item.chunkCount; idx += 1) {
        await deleteDoc(doc(db, 'appReleasePackages', item.id, 'chunks', makeChunkDocId(idx))).catch(
          () => {}
        );
      }
      await deleteDoc(doc(db, 'appReleasePackages', item.id)).catch(() => {});
    }
  } catch {
    // Non-fatal cleanup; never block release publish
  }
}

export async function uploadReleasePackageToFirestore(params: {
  packageId: string;
  releaseId: string;
  kind: 'ota' | 'apk';
  version: string;
  versionCode: number;
  buildId: string;
  fileName: string;
  contentType: string;
  bytes: Uint8Array;
  expectedSha256?: string;
  signingCertSha256?: string;
  onProgress?: (progress: PackageTransferProgress) => void;
}): Promise<{
  packageId: string;
  sizeBytes: number;
  sha256: string;
  chunkCount: number;
}> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Güncelleme paketini buluta yüklemek için Ana Yönetici oturumu gereklidir.');
  }

  const totalBytes = params.bytes.byteLength;
  if (totalBytes <= 0) {
    throw new Error('Yüklenecek paket boş.');
  }
  const chunkCount = Math.ceil(totalBytes / CHUNK_SIZE_BYTES);
  if (chunkCount < 1 || chunkCount > MAX_CHUNKS) {
    throw new Error(`Paket boyutu bulut dağıtım sınırını aşıyor (${chunkCount} parça).`);
  }

  params.onProgress?.({
    phase: 'verifying',
    percent: 2,
    bytesTransferred: 0,
    totalBytes,
  });

  const sha256 = await sha256HexBytes(params.bytes);
  const expectedSha = normalizeSha256Hex(params.expectedSha256);
  if (expectedSha && sha256 !== expectedSha) {
    throw new Error('Derlenen paketin SHA-256 doğrulaması sunucu özetiyle uyuşmadı.');
  }

  const packageRef = doc(db, 'appReleasePackages', params.packageId);
  await setDoc(packageRef, {
    packageId: params.packageId,
    releaseId: params.releaseId.slice(0, 64),
    kind: params.kind,
    version: params.version.slice(0, 24),
    versionCode: Math.trunc(params.versionCode),
    buildId: params.buildId.slice(0, 64),
    fileName: params.fileName.slice(0, 120),
    contentType: params.contentType.slice(0, 100),
    sizeBytes: totalBytes,
    sha256,
    signingCertSha256: (params.signingCertSha256 || '').slice(0, 64),
    chunkCount,
    publishedByUid: user.uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  let uploadedBytes = 0;
  for (let start = 0; start < chunkCount; start += PARALLEL_BATCH_SIZE) {
    const batchIndices: number[] = [];
    for (let idx = start; idx < Math.min(start + PARALLEL_BATCH_SIZE, chunkCount); idx += 1) {
      batchIndices.push(idx);
    }

    await Promise.all(
      batchIndices.map(async (idx) => {
        const byteStart = idx * CHUNK_SIZE_BYTES;
        const byteEnd = Math.min(byteStart + CHUNK_SIZE_BYTES, totalBytes);
        const slice = params.bytes.subarray(byteStart, byteEnd);
        const chunkData = uint8ToBase64(slice);
        const chunkRef = doc(db, 'appReleasePackages', params.packageId, 'chunks', makeChunkDocId(idx));
        await setDoc(chunkRef, {
          packageId: params.packageId,
          chunkIndex: idx,
          chunkData,
          createdAt: serverTimestamp(),
        });
        uploadedBytes += slice.byteLength;
        params.onProgress?.({
          phase: 'uploading',
          percent: Math.min(99, Math.max(5, Math.round((uploadedBytes / totalBytes) * 100))),
          bytesTransferred: uploadedBytes,
          totalBytes,
        });
      })
    );
  }

  params.onProgress?.({
    phase: 'uploading',
    percent: 100,
    bytesTransferred: totalBytes,
    totalBytes,
  });

  void cleanupOldReleasePackages(params.kind, params.packageId);

  return {
    packageId: params.packageId,
    sizeBytes: totalBytes,
    sha256,
    chunkCount,
  };
}

export async function downloadReleasePackageFromFirestore(params: {
  packageId: string;
  expectedSha256?: string;
  expectedSizeBytes?: number;
  signal?: AbortSignal;
  onProgress?: (progress: PackageTransferProgress) => void;
}): Promise<{
  bytes: Uint8Array;
  meta: AppReleasePackageDoc;
}> {
  if (!params.packageId) {
    throw new Error('Bulut paket kimliği eksik.');
  }
  if (params.signal?.aborted) {
    throw new DOMException('İndirme iptal edildi.', 'AbortError');
  }

  const packageRef = doc(db, 'appReleasePackages', params.packageId);
  let metaSnap;
  try {
    metaSnap = await getDocFromServer(packageRef);
  } catch {
    metaSnap = await getDoc(packageRef);
  }

  if (!metaSnap.exists()) {
    throw new Error('Güncelleme paketi bulut sunucuda bulunamadı.');
  }

  const meta = metaSnap.data() as AppReleasePackageDoc;
  const totalBytes = Number(meta.sizeBytes || params.expectedSizeBytes || 0);
  const chunkCount = Number(meta.chunkCount || 0);
  if (!Number.isSafeInteger(totalBytes) || totalBytes <= 0 || totalBytes > CHUNK_SIZE_BYTES * MAX_CHUNKS ||
      (params.expectedSizeBytes && params.expectedSizeBytes !== totalBytes) ||
      chunkCount !== Math.ceil(totalBytes / CHUNK_SIZE_BYTES)) {
    throw new Error('Bulut paket üst verisi geçersiz.');
  }

  const expectedSha = normalizeSha256Hex(params.expectedSha256 || meta.sha256);
  if (params.expectedSha256 && normalizeSha256Hex(meta.sha256) !== expectedSha) {
    throw new Error('Bulut paketi beklenen güvenlik özetiyle uyuşmuyor.');
  }

  const chunkBuffers = new Array<Uint8Array>(chunkCount);
  let downloadedBytes = 0;

  for (let start = 0; start < chunkCount; start += PARALLEL_BATCH_SIZE) {
    if (params.signal?.aborted) {
      throw new DOMException('İndirme iptal edildi.', 'AbortError');
    }
    const batchIndices: number[] = [];
    for (let idx = start; idx < Math.min(start + PARALLEL_BATCH_SIZE, chunkCount); idx += 1) {
      batchIndices.push(idx);
    }

    await Promise.all(
      batchIndices.map(async (idx) => {
        if (params.signal?.aborted) {
          throw new DOMException('İndirme iptal edildi.', 'AbortError');
        }
        const chunkRef = doc(db, 'appReleasePackages', params.packageId, 'chunks', makeChunkDocId(idx));
        let chunkSnap;
        try {
          chunkSnap = await getDocFromServer(chunkRef);
        } catch {
          chunkSnap = await getDoc(chunkRef);
        }
        if (!chunkSnap.exists()) {
          throw new Error(`Paket parçası eksik (${idx + 1}/${chunkCount}).`);
        }
        const rawData = (chunkSnap.data() as { chunkData?: string })?.chunkData;
        if (typeof rawData !== 'string' || !rawData) {
          throw new Error(`Paket parçası bozuk (${idx + 1}/${chunkCount}).`);
        }
        const decoded = base64ToUint8(rawData);
        chunkBuffers[idx] = decoded;
        downloadedBytes += decoded.byteLength;
        params.onProgress?.({
          phase: 'downloading',
          percent: Math.min(96, Math.max(1, Math.round((downloadedBytes / totalBytes) * 96))),
          bytesTransferred: downloadedBytes,
          totalBytes,
        });
      })
    );
  }

  if (params.signal?.aborted) {
    throw new DOMException('İndirme iptal edildi.', 'AbortError');
  }

  const combined = new Uint8Array(downloadedBytes);
  let offset = 0;
  for (const buf of chunkBuffers) {
    combined.set(buf, offset);
    offset += buf.byteLength;
  }

  if (combined.byteLength !== totalBytes) {
    throw new Error(
      `İndirilen paket boyutu uyuşmuyor (beklenen: ${totalBytes}, gelen: ${combined.byteLength}).`
    );
  }

  params.onProgress?.({
    phase: 'verifying',
    percent: 98,
    bytesTransferred: totalBytes,
    totalBytes,
  });

  const actualSha = await sha256HexBytes(combined);
  if (expectedSha && actualSha !== expectedSha) {
    throw new Error('İndirilen paketin SHA-256 bütünlük doğrulaması başarısız oldu.');
  }

  params.onProgress?.({
    phase: 'verifying',
    percent: 100,
    bytesTransferred: totalBytes,
    totalBytes,
  });

  return { bytes: combined, meta };
}

async function fetchVerifiedDirectBinary(params: {
  url: string;
  expectedSha256: string;
  expectedSizeBytes: number;
  signal?: AbortSignal;
  onProgress?: (progress: PackageTransferProgress) => void;
}): Promise<Uint8Array> {
  const resp = await fetch(params.url, {
    method: 'GET',
    cache: 'no-store',
    signal: params.signal,
  });

  if (!resp.ok) {
    throw new Error(`HTTP ${resp.status}`);
  }

  const contentType = (resp.headers.get('content-type') || '').toLowerCase();
  if (contentType.includes('text/html') || contentType.includes('application/json')) {
    throw new Error('UNEXPECTED_HTML_RESPONSE');
  }

  const headerLen = Number(resp.headers.get('content-length') || 0);
  const totalBytes = headerLen > 0 ? headerLen : params.expectedSizeBytes;

  let bytes: Uint8Array;
  if (resp.body && typeof resp.body.getReader === 'function') {
    const reader = resp.body.getReader();
    const chunks: Uint8Array[] = [];
    let received = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value && value.byteLength > 0) {
        chunks.push(value);
        received += value.byteLength;
        const pct =
          totalBytes > 0 ? Math.min(95, Math.max(1, Math.round((received / totalBytes) * 95))) : 50;
        params.onProgress?.({
          phase: 'downloading',
          percent: pct,
          bytesTransferred: received,
          totalBytes: totalBytes || received,
        });
      }
    }
    bytes = new Uint8Array(received);
    let offset = 0;
    for (const c of chunks) {
      bytes.set(c, offset);
      offset += c.byteLength;
    }
  } else {
    const ab = await resp.arrayBuffer();
    bytes = new Uint8Array(ab);
  }

  if (params.expectedSizeBytes > 0 && bytes.byteLength !== params.expectedSizeBytes) {
    throw new Error('SIZE_MISMATCH');
  }

  params.onProgress?.({
    phase: 'verifying',
    percent: 98,
    bytesTransferred: bytes.byteLength,
    totalBytes: bytes.byteLength,
  });

  const actualSha = await sha256HexBytes(bytes);
  if (params.expectedSha256 && actualSha !== params.expectedSha256) {
    throw new Error('SHA256_MISMATCH');
  }

  params.onProgress?.({
    phase: 'verifying',
    percent: 100,
    bytesTransferred: bytes.byteLength,
    totalBytes: bytes.byteLength,
  });

  return bytes;
}

export async function downloadVerifiedBinaryWithFallback(params: {
  directUrl?: string;
  packageId?: string;
  preferFirestore?: boolean;
  expectedSha256: string;
  expectedSizeBytes: number;
  signal?: AbortSignal;
  onProgress?: (progress: PackageTransferProgress) => void;
}): Promise<Uint8Array> {
  const expectedSha = normalizeSha256Hex(params.expectedSha256);
  if (!expectedSha) {
    throw new Error('Güncelleme paketinin SHA-256 doğrulama özeti bulunamadı.');
  }

  // 0. When caller prefers Firestore directly (e.g., packaged Electron desktop apps
  //    avoiding cookie/iframe-gated preview HTTP origins), download verified chunks from Firestore first.
  if (params.preferFirestore && params.packageId) {
    try {
      const result = await downloadReleasePackageFromFirestore({
        packageId: params.packageId,
        expectedSha256: expectedSha,
        expectedSizeBytes: params.expectedSizeBytes,
        signal: params.signal,
        onProgress: params.onProgress,
      });
      return result.bytes;
    } catch (err) {
      if (params.signal?.aborted || (err instanceof DOMException && err.name === 'AbortError')) {
        throw err;
      }
      if (!params.directUrl) {
        throw err;
      }
    }
  }

  // 1. Try direct HTTPS stream when available on the same origin or trusted CDN
  if (params.directUrl) {
    try {
      return await fetchVerifiedDirectBinary({
        url: params.directUrl,
        expectedSha256: expectedSha,
        expectedSizeBytes: params.expectedSizeBytes,
        signal: params.signal,
        onProgress: params.onProgress,
      });
    } catch (err) {
      if (params.signal?.aborted || (err instanceof DOMException && err.name === 'AbortError')) {
        throw err;
      }
      // Fall through cleanly to Firestore chunked package when direct endpoint is unreachable or auth-gated
      if (!params.packageId) {
        throw err;
      }
    }
  }

  // 2. Reliable cross-device Firestore chunked package download (works on Web, PWA, Desktop, Android Chrome & APK WebView)
  if (!params.packageId) {
    throw new Error('Bu sürüm için indirilebilir bulut güncelleme paketi bulunamadı.');
  }

  const result = await downloadReleasePackageFromFirestore({
    packageId: params.packageId,
    expectedSha256: expectedSha,
    expectedSizeBytes: params.expectedSizeBytes,
    signal: params.signal,
    onProgress: params.onProgress,
  });
  return result.bytes;
}

export function triggerBrowserFileDownload(
  bytes: Uint8Array,
  fileName: string,
  mimeType: string
): void {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const blob = new Blob([copy], { type: mimeType });
  const blobUrl = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = blobUrl;
  anchor.download = fileName;
  anchor.rel = 'noopener noreferrer';
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  window.setTimeout(() => {
    anchor.remove();
    URL.revokeObjectURL(blobUrl);
  }, 60_000);
}
