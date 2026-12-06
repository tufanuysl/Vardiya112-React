// Client-side Google Drive APK Hosting & Distribution Service
// Uploads the signed Vardiya112.apk directly from the Super Admin's browser
// to their Google Drive ("Vardiya 112 APK" folder), enables link-viewer download
// access, and returns a direct Android-friendly download URL.

import { clearDriveAccessToken } from '../firebase';
import { toAbsoluteApiUrl } from './api/apiClient';

const DRIVE_API_BASE = 'https://www.googleapis.com/drive/v3';
const DRIVE_UPLOAD_BASE = 'https://www.googleapis.com/upload/drive/v3';
const DRIVE_FOLDER_MIME = 'application/vnd.google-apps.folder';
const APK_MIME = 'application/vnd.android.package-archive';

export const DRIVE_APK_FOLDER_NAME = 'Vardiya 112 APK';
export const DRIVE_APK_FILE_NAME = 'Vardiya112.apk';

export interface DriveApkFileItem {
  id: string;
  name: string;
  sizeBytes: number;
  modifiedTime: string;
  webViewLink?: string;
  directDownloadUrl: string;
}

export interface DriveApkUploadResult {
  fileId: string;
  fileName: string;
  sizeBytes: number;
  updatedExisting: boolean;
  directDownloadUrl: string;
  webViewLink?: string;
}

interface RawDriveFile {
  id?: string;
  name?: string;
  size?: string;
  modifiedTime?: string;
  webViewLink?: string;
  webContentLink?: string;
}

/**
 * Direct binary download URL that bypasses Google Drive's large-file / APK
 * HTML confirmation interstitial so Android Chrome downloads Vardiya112.apk directly.
 */
export function buildDirectGoogleDriveDownloadUrl(fileId: string): string {
  return `https://drive.usercontent.google.com/download?id=${encodeURIComponent(
    fileId.trim()
  )}&export=download&confirm=t`;
}

async function parseDriveErrorMessage(res: Response): Promise<string> {
  try {
    const body = (await res.json()) as { error?: { message?: string; status?: string } };
    const msg = body?.error?.message || '';
    if (res.status === 401) {
      clearDriveAccessToken();
      return 'Google Drive erişim izninin süresi doldu. Lütfen "Google Drive\'a Bağlan" düğmesine tekrar tıklayın.';
    }
    if (res.status === 403) {
      if (msg.toLowerCase().includes('insufficient') || msg.toLowerCase().includes('scope')) {
        clearDriveAccessToken();
        return 'Google Drive yazma izni verilmedi. Lütfen tekrar bağlanıp Drive izinlerini onaylayın.';
      }
      return `Google Drive erişim hatası (403): ${msg || 'İşlem için yetki gerekiyor.'}`;
    }
    if (msg) {
      return `Google Drive hatası: ${msg}`;
    }
  } catch {
    if (res.status === 401) {
      clearDriveAccessToken();
      return 'Google Drive erişim izninin süresi doldu. Lütfen tekrar bağlanın.';
    }
  }
  return `Google Drive isteği başarısız oldu (HTTP ${res.status}).`;
}

async function driveJsonRequest<T>(
  url: string,
  accessToken: string,
  init?: RequestInit
): Promise<T> {
  const headers = new Headers(init?.headers || {});
  headers.set('Authorization', `Bearer ${accessToken}`);
  const res = await fetch(url, {
    ...init,
    headers,
  });
  if (!res.ok) {
    throw new Error(await parseDriveErrorMessage(res));
  }
  return (await res.json()) as T;
}

/**
 * Lists recent .apk files from the connected Google Drive account.
 */
export async function listDriveApkFiles(accessToken: string): Promise<DriveApkFileItem[]> {
  const query = `trashed = false and (name contains '.apk' or mimeType = '${APK_MIME}')`;
  const params = new URLSearchParams({
    q: query,
    orderBy: 'modifiedTime desc',
    pageSize: '12',
    fields: 'files(id,name,size,modifiedTime,webViewLink,webContentLink)',
  });

  const data = await driveJsonRequest<{ files?: RawDriveFile[] }>(
    `${DRIVE_API_BASE}/files?${params.toString()}`,
    accessToken
  );

  return (data.files || [])
    .filter((f): f is RawDriveFile & { id: string; name: string } => Boolean(f.id && f.name))
    .map((f) => ({
      id: f.id,
      name: f.name,
      sizeBytes: Number(f.size || 0) || 0,
      modifiedTime: f.modifiedTime || '',
      webViewLink: f.webViewLink,
      directDownloadUrl: buildDirectGoogleDriveDownloadUrl(f.id),
    }));
}

/**
 * Finds or creates the dedicated "Vardiya 112 APK" folder in Google Drive.
 */
export async function ensureDriveApkFolder(accessToken: string): Promise<string> {
  const escapedName = DRIVE_APK_FOLDER_NAME.replace(/'/g, "\\'");
  const params = new URLSearchParams({
    q: `trashed = false and mimeType = '${DRIVE_FOLDER_MIME}' and name = '${escapedName}'`,
    pageSize: '1',
    fields: 'files(id,name)',
  });

  const existing = await driveJsonRequest<{ files?: RawDriveFile[] }>(
    `${DRIVE_API_BASE}/files?${params.toString()}`,
    accessToken
  );

  if (existing.files && existing.files[0]?.id) {
    return existing.files[0].id;
  }

  const created = await driveJsonRequest<RawDriveFile>(
    `${DRIVE_API_BASE}/files?fields=id,name`,
    accessToken,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json; charset=UTF-8',
      },
      body: JSON.stringify({
        name: DRIVE_APK_FOLDER_NAME,
        mimeType: DRIVE_FOLDER_MIME,
        description: 'Vardiya 112 Android APK güncelleme paketleri',
      }),
    }
  );

  if (!created.id) {
    throw new Error('Google Drive klasörü oluşturulamadı.');
  }
  return created.id;
}

/**
 * Ensures "Anyone with the link can view/download" permission is set on a Drive file.
 */
export async function ensureDriveFilePublicReadable(
  accessToken: string,
  fileId: string
): Promise<void> {
  const res = await fetch(
    `${DRIVE_API_BASE}/files/${encodeURIComponent(fileId)}/permissions`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json; charset=UTF-8',
      },
      body: JSON.stringify({
        role: 'reader',
        type: 'anyone',
      }),
    }
  );

  if (!res.ok) {
    throw new Error(await parseDriveErrorMessage(res));
  }
}

async function findExistingApkInFolder(
  accessToken: string,
  folderId: string,
  fileName: string
): Promise<string | null> {
  const escapedName = fileName.replace(/'/g, "\\'");
  const params = new URLSearchParams({
    q: `trashed = false and '${folderId}' in parents and name = '${escapedName}'`,
    orderBy: 'modifiedTime desc',
    pageSize: '1',
    fields: 'files(id,name)',
  });

  const data = await driveJsonRequest<{ files?: RawDriveFile[] }>(
    `${DRIVE_API_BASE}/files?${params.toString()}`,
    accessToken
  );

  return data.files?.[0]?.id || null;
}

/**
 * Downloads the freshly built signed Vardiya112.apk from this server (or uses a selected local File),
 * uploads/replaces it inside Google Drive -> "Vardiya 112 APK", grants public link-viewer download
 * permission, and returns the direct Android download URL.
 */
export async function uploadCurrentServerApkToDrive(
  accessToken: string,
  options: {
    versionLabel: string;
    sourceFile?: File;
    onProgress?: (stage: string) => void;
  }
): Promise<DriveApkUploadResult> {
  let apkBlob: Blob;
  let targetFileName = DRIVE_APK_FILE_NAME;

  if (options.sourceFile) {
    options.onProgress?.('Seçilen APK paketi hazırlanıyor...');
    apkBlob = options.sourceFile;
    if (options.sourceFile.name.toLowerCase().endsWith('.apk')) {
      targetFileName = DRIVE_APK_FILE_NAME;
    }
  } else {
    options.onProgress?.('Güncel Vardiya112.apk sunucudan alınıyor...');
    const apkUrl = `${toAbsoluteApiUrl('/api/apk/download/Vardiya112.apk')}?t=${Date.now()}`;
    const apkRes = await fetch(apkUrl, { cache: 'no-store' });
    if (!apkRes.ok) {
      throw new Error(
        `Sunucudan Vardiya112.apk paketi alınamadı (HTTP ${apkRes.status}).`
      );
    }
    apkBlob = await apkRes.blob();
  }

  if (apkBlob.size < 100 * 1024) {
    throw new Error('APK dosyası geçersiz veya eksik görünüyor (boyut çok küçük).');
  }

  options.onProgress?.('Google Drive klasörü hazırlanıyor...');
  const folderId = await ensureDriveApkFolder(accessToken);
  const existingFileId = await findExistingApkInFolder(accessToken, folderId, targetFileName);

  const metadata: Record<string, unknown> = {
    name: targetFileName,
    mimeType: APK_MIME,
    description: `Vardiya 112 Android Güncelleme Paketi (${options.versionLabel})`,
  };
  if (!existingFileId) {
    metadata.parents = [folderId];
  }

  const boundary = `vardiya112_apk_${Date.now().toString(36)}_${Math.random()
    .toString(36)
    .slice(2, 8)}`;

  const part1 =
    `--${boundary}\r\n` +
    'Content-Type: application/json; charset=UTF-8\r\n\r\n' +
    `${JSON.stringify(metadata)}\r\n` +
    `--${boundary}\r\n` +
    `Content-Type: ${APK_MIME}\r\n\r\n`;
  const part2 = `\r\n--${boundary}--`;

  const multipartBody = new Blob([part1, apkBlob, part2], {
    type: `multipart/related; boundary=${boundary}`,
  });

  const sizeMb = (apkBlob.size / (1024 * 1024)).toFixed(1);
  options.onProgress?.(
    existingFileId
      ? `Vardiya112.apk (${sizeMb} MB) Google Drive üzerinde güncelleniyor...`
      : `Vardiya112.apk (${sizeMb} MB) Google Drive'a yükleniyor...`
  );

  const uploadEndpoint = existingFileId
    ? `${DRIVE_UPLOAD_BASE}/files/${encodeURIComponent(
        existingFileId
      )}?uploadType=multipart&fields=id,name,size,modifiedTime,webViewLink,webContentLink`
    : `${DRIVE_UPLOAD_BASE}/files?uploadType=multipart&fields=id,name,size,modifiedTime,webViewLink,webContentLink`;

  const uploaded = await driveJsonRequest<RawDriveFile>(uploadEndpoint, accessToken, {
    method: existingFileId ? 'PATCH' : 'POST',
    headers: {
      'Content-Type': `multipart/related; boundary=${boundary}`,
    },
    body: multipartBody,
  });

  if (!uploaded.id) {
    throw new Error('APK Google Drive üzerine yüklendi ancak dosya kimliği alınamadı.');
  }

  options.onProgress?.('Cihazların indirebilmesi için bağlantı izni açılıyor...');
  await ensureDriveFilePublicReadable(accessToken, uploaded.id);

  return {
    fileId: uploaded.id,
    fileName: uploaded.name || targetFileName,
    sizeBytes: Number(uploaded.size || apkBlob.size) || apkBlob.size,
    updatedExisting: Boolean(existingFileId),
    directDownloadUrl: buildDirectGoogleDriveDownloadUrl(uploaded.id),
    webViewLink: uploaded.webViewLink,
  };
}

export const DRIVE_DOCS_FOLDER_NAME = 'Vardiya 112 Belgeler';

async function ensureDriveDocumentsFolder(accessToken: string): Promise<string> {
  const escapedName = DRIVE_DOCS_FOLDER_NAME.replace(/'/g, "\\'");
  const params = new URLSearchParams({
    q: `trashed = false and mimeType = '${DRIVE_FOLDER_MIME}' and name = '${escapedName}'`,
    pageSize: '1',
    fields: 'files(id,name)',
  });

  const existing = await driveJsonRequest<{ files?: RawDriveFile[] }>(
    `${DRIVE_API_BASE}/files?${params.toString()}`,
    accessToken
  );

  if (existing.files && existing.files[0]?.id) {
    return existing.files[0].id;
  }

  const created = await driveJsonRequest<RawDriveFile>(
    `${DRIVE_API_BASE}/files?fields=id,name`,
    accessToken,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json; charset=UTF-8',
      },
      body: JSON.stringify({
        name: DRIVE_DOCS_FOLDER_NAME,
        mimeType: DRIVE_FOLDER_MIME,
        description: 'Vardiya 112 dışa aktarılan nöbet çizelgeleri, formlar ve yedekler',
      }),
    }
  );

  if (!created.id) {
    throw new Error('Google Drive belge klasörü oluşturulamadı.');
  }
  return created.id;
}

export interface DriveDocumentUploadResult {
  fileId: string;
  fileName: string;
  directDownloadUrl: string;
  webViewLink: string;
}

/**
 * Uploads any generated document (PDF, PNG, HTML, JSON, ICS) to the user's own
 * Google Drive ("Vardiya 112 Belgeler") and returns a direct Chrome download URL.
 */
export async function uploadDocumentToUserDrive(
  accessToken: string,
  options: {
    blob: Blob;
    fileName: string;
    mimeType: string;
    makePublic?: boolean;
  }
): Promise<DriveDocumentUploadResult> {
  const folderId = await ensureDriveDocumentsFolder(accessToken);
  const safeName = options.fileName.replace(/[/\\?%*:|"<>]/g, '_') || 'vardiya112-belge';
  const cleanMime = (options.mimeType || 'application/octet-stream').split(';')[0].trim();

  const metadata: Record<string, unknown> = {
    name: safeName,
    mimeType: cleanMime,
    parents: [folderId],
    description: 'Vardiya 112 mobil uygulaması üzerinden oluşturulan belge',
  };

  const boundary = `vardiya112_doc_${Date.now().toString(36)}_${Math.random()
    .toString(36)
    .slice(2, 8)}`;

  const part1 =
    `--${boundary}\r\n` +
    'Content-Type: application/json; charset=UTF-8\r\n\r\n' +
    `${JSON.stringify(metadata)}\r\n` +
    `--${boundary}\r\n` +
    `Content-Type: ${cleanMime}\r\n\r\n`;
  const part2 = `\r\n--${boundary}--`;

  const multipartBody = new Blob([part1, options.blob, part2], {
    type: `multipart/related; boundary=${boundary}`,
  });

  const uploaded = await driveJsonRequest<RawDriveFile>(
    `${DRIVE_UPLOAD_BASE}/files?uploadType=multipart&fields=id,name,webViewLink,webContentLink`,
    accessToken,
    {
      method: 'POST',
      headers: {
        'Content-Type': `multipart/related; boundary=${boundary}`,
      },
      body: multipartBody,
    }
  );

  if (!uploaded.id) {
    throw new Error('Belge Google Drive üzerine yüklenemedi.');
  }

  if (options.makePublic !== false) {
    await ensureDriveFilePublicReadable(accessToken, uploaded.id);
  }

  return {
    fileId: uploaded.id,
    fileName: uploaded.name || safeName,
    directDownloadUrl: buildDirectGoogleDriveDownloadUrl(uploaded.id),
    webViewLink: uploaded.webViewLink || `https://drive.google.com/file/d/${uploaded.id}/view`,
  };
}

