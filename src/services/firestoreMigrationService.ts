// Super Admin Full Firestore Backup & Cross-Project Migration Service (Schema v2 + v1 Legacy Support)
// Exports 100% of organization data (authorizedAdmins, units, rosterNotes, rosterNoteDetails,
// personnelDirectory, profileLocks, leaveRequests, tableMeta, announcements + chunks,
// developerFeedback, appMeta/release) into a portable JSON archive, and restores it cleanly,
// idempotently, and privacy-safely while honoring all Firestore Security Rules.
// NEVER writes legacy attachmentDataUrl or sensitive free-text excuses into public /rosterNotes.

import {
  Firestore,
  Timestamp,
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { FIREBASE_PROJECT_ID, auth, db } from '../firebase';
import { RosterRecordType } from '../types';
import { isVerifiedSuperAdminUser, PermissibleAuthUser } from '../utils/adminPermissions';
import {
  buildPersonLockKey,
  hasSensitiveRosterNoteContent,
  sanitizePublicRosterNoteDesc,
} from './institutionUnitService';
import { stripIdentityNumbers } from '../utils/identityNumber';
import { saveOrShareFile } from './files/fileService';
import { isCapacitorNative } from './platform/platformService';

/** T.C. kimlik numarası yedeğe yazılmaz, eski yedekten de geri yüklenmez. */
const withoutIdentityNumbers = (style: Record<string, unknown>): Record<string, unknown> =>
  typeof style.pdfDocMetaJson === 'string'
    ? { ...style, pdfDocMetaJson: stripIdentityNumbers(style.pdfDocMetaJson) }
    : style;

export interface SerializedDocRecord {
  id: string;
  data: Record<string, unknown>;
}

export interface SerializedAnnouncementBundle {
  id: string;
  data: Record<string, unknown>;
  chunks: SerializedDocRecord[];
}

export interface SerializedUnitBundle {
  id: string;
  data: Record<string, unknown>;
  rosterNotes: SerializedDocRecord[];
  rosterNoteDetails?: SerializedDocRecord[];
  personnelDirectory?: SerializedDocRecord[];
  profileLocks?: SerializedDocRecord[];
  leaveRequests: SerializedDocRecord[];
  tableMetaStyle: Record<string, unknown> | null;
  announcements: SerializedAnnouncementBundle[];
}

export interface VardiyaCloudBackupPayload {
  schemaVersion: 1 | 2;
  appName: 'Vardiya 112';
  sourceProjectId: string;
  exportedAtIso: string;
  exportedByEmail: string;
  counts: {
    authorizedAdmins: number;
    units: number;
    rosterNotes: number;
    rosterNoteDetails?: number;
    personnelDirectory?: number;
    profileLocks?: number;
    leaveRequests: number;
    tableMetas: number;
    announcements: number;
    announcementChunks: number;
    developerFeedback: number;
    hasAppRelease: boolean;
  };
  collections: {
    authorizedAdmins: SerializedDocRecord[];
    units: SerializedUnitBundle[];
    developerFeedback: SerializedDocRecord[];
    appRelease: Record<string, unknown> | null;
  };
}

export interface MigrationImportSummary {
  authorizedAdmins: number;
  units: number;
  rosterNotes: number;
  rosterNoteDetails: number;
  legacySensitiveNotesSplit: number;
  personnelDirectory: number;
  profileLocks: number;
  leaveRequests: number;
  tableMetas: number;
  announcements: number;
  announcementChunks: number;
  developerFeedback: number;
  appReleaseRestored: boolean;
  warnings: string[];
}

export interface BackupServiceContextOptions {
  dbOverride?: Firestore;
  userOverride?: (PermissibleAuthUser & { displayName?: string | null }) | null;
}

const VALID_ROSTER_RECORD_TYPES: ReadonlySet<string> = new Set<string>([
  'Nöbet Değişimi',
  'İzin / Rapor',
  'İcap Nöbeti',
  'Nöbet Boşa Çıkarma',
  'Ek Nöbet',
  '24 Saat Nöbet',
  'Görevlendirme',
  'Not',
  'Diğer',
]);

function clampStr(val: unknown, maxLen: number, fallback = ''): string {
  if (typeof val !== 'string') return fallback;
  const trimmed = val.trim();
  return trimmed.length > maxLen ? trimmed.slice(0, maxLen) : trimmed;
}

function resolveBackupAuthContext(options?: BackupServiceContextOptions): {
  activeDb: Firestore;
  activeUser: PermissibleAuthUser & { displayName?: string | null };
  email: string;
} {
  const activeDb = options?.dbOverride || db;
  const activeUser =
    options?.userOverride !== undefined
      ? options.userOverride
      : (auth.currentUser as (PermissibleAuthUser & { displayName?: string | null }) | null);

  if (!activeUser || !activeUser.uid || !activeUser.email) {
    throw new Error('Yedekleme ve geri yükleme için Ana Yönetici Google hesabınızla giriş yapmalısınız.');
  }
  if (!isVerifiedSuperAdminUser(activeUser)) {
    throw new Error(
      'Yetkisiz işlem: Tam veritabanı yedekleme ve geri yükleme yalnızca doğrulanmış Süper Yönetici tarafından yapılabilir.'
    );
  }
  return {
    activeDb,
    activeUser,
    email: activeUser.email.trim().toLowerCase(),
  };
}

function serializeValue(val: unknown): unknown {
  if (val === null || val === undefined) return val;
  if (val instanceof Timestamp) {
    return { __fsTimestampMs: val.toMillis() };
  }
  if (
    typeof val === 'object' &&
    'toMillis' in (val as Record<string, unknown>) &&
    typeof (val as { toMillis?: unknown }).toMillis === 'function'
  ) {
    try {
      return { __fsTimestampMs: (val as { toMillis: () => number }).toMillis() };
    } catch {
      return { __fsTimestampMs: Date.now() };
    }
  }
  if (Array.isArray(val)) {
    return val.map((item) => serializeValue(item));
  }
  if (typeof val === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = serializeValue(v);
      }
    }
    return out;
  }
  return val;
}

function deserializeValue(val: unknown): unknown {
  if (val === null || val === undefined) return val;
  if (Array.isArray(val)) {
    return val.map((item) => deserializeValue(item));
  }
  if (typeof val === 'object') {
    const obj = val as Record<string, unknown>;
    if (
      Object.keys(obj).length === 1 &&
      typeof obj.__fsTimestampMs === 'number' &&
      Number.isFinite(obj.__fsTimestampMs)
    ) {
      return Timestamp.fromMillis(obj.__fsTimestampMs);
    }
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(obj)) {
      if (v !== undefined) {
        out[k] = deserializeValue(v);
      }
    }
    return out;
  }
  return val;
}

function serializeDocData(raw: Record<string, unknown>): Record<string, unknown> {
  return serializeValue(raw) as Record<string, unknown>;
}

function deserializeDocData(raw: Record<string, unknown>): Record<string, unknown> {
  return deserializeValue(raw) as Record<string, unknown>;
}

/**
 * Exports all organization & system Firestore documents into a single JSON backup object (Schema v2),
 * including Stage 5 private subcollections (`rosterNoteDetails`, `personnelDirectory`, `profileLocks`).
 */
export async function exportFullFirestoreBackup(
  onProgress?: (stage: string) => void,
  options?: BackupServiceContextOptions
): Promise<VardiyaCloudBackupPayload> {
  const { activeDb, email } = resolveBackupAuthContext(options);

  onProgress?.('Yetkili yönetici kayıtları okunuyor...');
  const adminsSnap = await getDocs(collection(activeDb, 'authorizedAdmins'));
  const authorizedAdmins: SerializedDocRecord[] = [];
  adminsSnap.forEach((d) => {
    authorizedAdmins.push({ id: d.id, data: serializeDocData(d.data()) });
  });

  onProgress?.('Kurum birimleri listeleniyor...');
  const unitsQ = query(
    collection(activeDb, 'units'),
    where('numGroups', '>=', 2),
    where('numGroups', '<=', 10)
  );
  const unitsSnap = await getDocs(unitsQ);

  const units: SerializedUnitBundle[] = [];
  let totalRosterNotes = 0;
  let totalRosterNoteDetails = 0;
  let totalPersonnelDirectory = 0;
  let totalProfileLocks = 0;
  let totalLeaveRequests = 0;
  let totalTableMetas = 0;
  let totalAnnouncements = 0;
  let totalChunks = 0;

  let unitIdx = 0;
  for (const unitDoc of unitsSnap.docs) {
    unitIdx += 1;
    const unitId = unitDoc.id;
    const unitData = unitDoc.data();
    const unitName = typeof unitData.name === 'string' ? unitData.name : unitId;
    onProgress?.(`Birim yedekleniyor (${unitIdx}/${unitsSnap.size}): ${unitName}`);

    const notesSnap = await getDocs(
      query(collection(activeDb, 'units', unitId, 'rosterNotes'), where('unitId', '==', unitId))
    );
    const rosterNotes: SerializedDocRecord[] = notesSnap.docs.map((d) => ({
      id: d.id,
      data: serializeDocData(d.data()),
    }));
    totalRosterNotes += rosterNotes.length;

    const detailsSnap = await getDocs(
      query(
        collection(activeDb, 'units', unitId, 'rosterNoteDetails'),
        where('unitId', '==', unitId)
      )
    );
    const rosterNoteDetails: SerializedDocRecord[] = detailsSnap.docs.map((d) => ({
      id: d.id,
      data: serializeDocData(d.data()),
    }));
    totalRosterNoteDetails += rosterNoteDetails.length;

    const dirSnap = await getDocs(
      query(
        collection(activeDb, 'units', unitId, 'personnelDirectory'),
        where('unitId', '==', unitId)
      )
    );
    const personnelDirectory: SerializedDocRecord[] = dirSnap.docs.map((d) => ({
      id: d.id,
      data: serializeDocData(d.data()),
    }));
    totalPersonnelDirectory += personnelDirectory.length;

    const locksSnap = await getDocs(
      query(collection(activeDb, 'units', unitId, 'profileLocks'), where('unitId', '==', unitId))
    );
    const profileLocks: SerializedDocRecord[] = locksSnap.docs.map((d) => ({
      id: d.id,
      data: serializeDocData(d.data()),
    }));
    totalProfileLocks += profileLocks.length;

    const reqsSnap = await getDocs(
      query(collection(activeDb, 'units', unitId, 'leaveRequests'), where('unitId', '==', unitId))
    );
    const leaveRequests: SerializedDocRecord[] = reqsSnap.docs.map((d) => ({
      id: d.id,
      data: serializeDocData(d.data()),
    }));
    totalLeaveRequests += leaveRequests.length;

    let tableMetaStyle: Record<string, unknown> | null = null;
    try {
      const styleSnap = await getDoc(doc(activeDb, 'units', unitId, 'tableMeta', 'style'));
      if (styleSnap.exists()) {
        tableMetaStyle = withoutIdentityNumbers(serializeDocData(styleSnap.data()));
        totalTableMetas += 1;
      }
    } catch {
      // ignore if missing
    }

    const annsSnap = await getDocs(
      query(collection(activeDb, 'units', unitId, 'announcements'), where('unitId', '==', unitId))
    );
    const announcements: SerializedAnnouncementBundle[] = [];
    for (const annDoc of annsSnap.docs) {
      const chunksSnap = await getDocs(
        query(
          collection(activeDb, 'units', unitId, 'announcements', annDoc.id, 'chunks'),
          where('unitId', '==', unitId),
          where('announcementId', '==', annDoc.id)
        )
      );
      const chunks: SerializedDocRecord[] = chunksSnap.docs.map((cd) => ({
        id: cd.id,
        data: serializeDocData(cd.data()),
      }));
      totalChunks += chunks.length;
      announcements.push({
        id: annDoc.id,
        data: serializeDocData(annDoc.data()),
        chunks,
      });
    }
    totalAnnouncements += announcements.length;

    units.push({
      id: unitId,
      data: serializeDocData(unitData),
      rosterNotes,
      rosterNoteDetails,
      personnelDirectory,
      profileLocks,
      leaveRequests,
      tableMetaStyle,
      announcements,
    });
  }

  onProgress?.('Geri bildirim ve sürüm kayıtları okunuyor...');
  const developerFeedback: SerializedDocRecord[] = [];
  try {
    const fbSnap = await getDocs(collection(activeDb, 'developerFeedback'));
    fbSnap.forEach((d) => {
      developerFeedback.push({ id: d.id, data: serializeDocData(d.data()) });
    });
  } catch {
    // non-fatal if empty or restricted
  }

  let appRelease: Record<string, unknown> | null = null;
  try {
    const relSnap = await getDoc(doc(activeDb, 'appMeta', 'release'));
    if (relSnap.exists()) {
      appRelease = serializeDocData(relSnap.data());
    }
  } catch {
    // non-fatal
  }

  return {
    schemaVersion: 2,
    appName: 'Vardiya 112',
    sourceProjectId: FIREBASE_PROJECT_ID,
    exportedAtIso: new Date().toISOString(),
    exportedByEmail: email,
    counts: {
      authorizedAdmins: authorizedAdmins.length,
      units: units.length,
      rosterNotes: totalRosterNotes,
      rosterNoteDetails: totalRosterNoteDetails,
      personnelDirectory: totalPersonnelDirectory,
      profileLocks: totalProfileLocks,
      leaveRequests: totalLeaveRequests,
      tableMetas: totalTableMetas,
      announcements: totalAnnouncements,
      announcementChunks: totalChunks,
      developerFeedback: developerFeedback.length,
      hasAppRelease: Boolean(appRelease),
    },
    collections: {
      authorizedAdmins,
      units,
      developerFeedback,
      appRelease,
    },
  };
}

export function downloadBackupAsJsonFile(backup: VardiyaCloudBackupPayload): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(
    now.getHours()
  )}${pad(now.getMinutes())}`;
  const fileName = `vardiya112-yedek-${backup.sourceProjectId}-${stamp}.json`;
  const jsonText = JSON.stringify(backup, null, 2);

  if (isCapacitorNative()) {
    void saveOrShareFile({
      fileName,
      mimeType: 'application/json',
      textContent: jsonText,
      mode: 'download',
      title: 'Vardiya 112 Tam Bulut Yedek Dosyası',
      text: `${backup.sourceProjectId} veritabanı yedeği (${fileName})`,
      dialogTitle: 'Yedek Dosyasını Kaydet / Paylaş',
    });
    return fileName;
  }

  const blob = new Blob([jsonText], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
  return fileName;
}

export function parseVardiyaBackupJson(rawText: string): VardiyaCloudBackupPayload {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new Error('Seçilen dosya geçerli bir JSON yedek dosyası değil.');
  }
  const obj = parsed as Partial<VardiyaCloudBackupPayload>;
  if (
    !obj ||
    (obj.schemaVersion !== 1 && obj.schemaVersion !== 2) ||
    obj.appName !== 'Vardiya 112' ||
    !obj.collections ||
    !Array.isArray(obj.collections.units) ||
    !Array.isArray(obj.collections.authorizedAdmins)
  ) {
    throw new Error('Bu dosya Vardiya 112 bulut yedeği formatında değil.');
  }
  for (const u of obj.collections.units) {
    if (!u || typeof u.id !== 'string' || !u.id.trim() || !u.data || typeof u.data !== 'object') {
      throw new Error('Yedek dosyasında geçersiz kurum birimi kaydı tespit edildi.');
    }
  }
  return obj as VardiyaCloudBackupPayload;
}

/**
 * Restores a VardiyaCloudBackupPayload (schema v1 or v2) into the target Firestore instance
 * idempotently while strictly enforcing:
 * 1. Verified Super Admin authorization.
 * 2. Zero sensitive fields (`attachmentDataUrl`, `attachmentStoragePath`, `attachmentName`, `attachmentType`,
 *    or raw personal excuse descriptions) written into public `/rosterNotes`.
 * 3. Automatic privacy separation of any legacy v1 sensitive roster notes into `/rosterNoteDetails`.
 * 4. Full preservation of `personnelDirectory`, `rosterNoteDetails`, `profileLocks`, `attachmentStoragePath`,
 *    and record relationships across repeated runs (idempotency).
 */
export async function importFullFirestoreBackup(
  backup: VardiyaCloudBackupPayload,
  onProgress?: (stage: string) => void,
  options?: BackupServiceContextOptions
): Promise<MigrationImportSummary> {
  const { activeDb, activeUser, email: currentEmail } = resolveBackupAuthContext(options);
  const currentUid = (activeUser.uid || '').trim();
  if (!currentUid) {
    throw new Error('Geçersiz oturum: kullanıcı kimliği doğrulanamadı.');
  }

  if (
    !backup ||
    (backup.schemaVersion !== 1 && backup.schemaVersion !== 2) ||
    backup.appName !== 'Vardiya 112' ||
    !backup.collections ||
    !Array.isArray(backup.collections.units) ||
    !Array.isArray(backup.collections.authorizedAdmins)
  ) {
    throw new Error('Geçersiz yedek yükü: bütünlük doğrulaması başarısız.');
  }

  const summary: MigrationImportSummary = {
    authorizedAdmins: 0,
    units: 0,
    rosterNotes: 0,
    rosterNoteDetails: 0,
    legacySensitiveNotesSplit: 0,
    personnelDirectory: 0,
    profileLocks: 0,
    leaveRequests: 0,
    tableMetas: 0,
    announcements: 0,
    announcementChunks: 0,
    developerFeedback: 0,
    appReleaseRestored: false,
    warnings: [],
  };

  // 1. Authorized Admins (idempotent upsert preserving hierarchical assignments & permissions)
  onProgress?.(`Yetkili yöneticiler aktarılıyor (${backup.collections.authorizedAdmins.length})...`);
  for (const rec of backup.collections.authorizedAdmins) {
    try {
      const emailKey = (rec.id || '').trim().toLowerCase();
      if (!emailKey || !emailKey.includes('@')) {
        summary.warnings.push(`Yetkili (${rec.id}): geçersiz e-posta anahtarı atlandı.`);
        continue;
      }
      const raw = deserializeDocData(rec.data);
      const ref = doc(activeDb, 'authorizedAdmins', emailKey);
      const existing = await getDoc(ref);

      const basePayload: Record<string, unknown> = {
        email: emailKey,
        name:
          typeof raw.name === 'string' && raw.name.trim().length >= 2
            ? raw.name.trim().slice(0, 100)
            : emailKey,
        institutionType:
          typeof raw.institutionType === 'string' && raw.institutionType.trim().length >= 2
            ? raw.institutionType.trim().slice(0, 40)
            : 'ALL',
        unitCode: typeof raw.unitCode === 'string' ? raw.unitCode.trim().slice(0, 40) : '',
        addedByEmail: currentEmail,
        updatedAt: serverTimestamp(),
      };
      if (typeof raw.adminRole === 'string') basePayload.adminRole = raw.adminRole;
      if (typeof raw.hierarchyTier === 'string') basePayload.hierarchyTier = raw.hierarchyTier;
      if (typeof raw.city === 'string' && raw.city.trim().length >= 2) {
        basePayload.city = raw.city.trim().slice(0, 50);
      }
      if (typeof raw.assignedGroupIdx === 'number' && Number.isInteger(raw.assignedGroupIdx)) {
        basePayload.assignedGroupIdx = raw.assignedGroupIdx;
      }
      if (Array.isArray(raw.permissions) && raw.permissions.length > 0) {
        basePayload.permissions = raw.permissions;
      }
      if (Array.isArray(raw.assignments) && raw.assignments.length > 0) {
        basePayload.assignments = raw.assignments;
      }

      if (existing.exists()) {
        await updateDoc(ref, basePayload);
      } else {
        await setDoc(ref, {
          ...basePayload,
          createdAt: serverTimestamp(),
        });
      }
      summary.authorizedAdmins += 1;
    } catch (err) {
      summary.warnings.push(
        `Yetkili (${rec.id}): ${err instanceof Error ? err.message : 'aktarılamadı'}`
      );
    }
  }

  // 2. Units & all subcollections (idempotent + privacy-enforced)
  const totalUnits = backup.collections.units.length;
  for (let i = 0; i < totalUnits; i++) {
    const unit = backup.collections.units[i];
    const unitId = (unit.id || '').trim();
    if (!unitId) {
      summary.warnings.push('Geçersiz boş unitId atlandı.');
      continue;
    }
    const rawUnit = deserializeDocData(unit.data);
    const unitLabel = typeof rawUnit.name === 'string' ? rawUnit.name : unitId;
    const unitCity = clampStr(rawUnit.city, 50, 'Bilinmiyor');
    const unitCode = clampStr(rawUnit.unitCode, 40, unitId.toUpperCase().slice(0, 20));
    const unitNumGroups =
      typeof rawUnit.numGroups === 'number' && rawUnit.numGroups >= 2 && rawUnit.numGroups <= 10
        ? Math.round(rawUnit.numGroups)
        : 4;
    onProgress?.(`Birim aktarılıyor (${i + 1}/${totalUnits}): ${unitLabel}`);

    try {
      const unitRef = doc(activeDb, 'units', unitId);
      const existingUnit = await getDoc(unitRef);
      const existingAdminUids = Array.isArray(rawUnit.adminUids)
        ? rawUnit.adminUids.filter((u): u is string => typeof u === 'string' && u.length > 0)
        : [];
      const mergedAdminUids = existingAdminUids.includes(currentUid)
        ? existingAdminUids.slice(0, 10)
        : [currentUid, ...existingAdminUids].slice(0, 10);

      if (existingUnit.exists()) {
        const prev = existingUnit.data();
        await setDoc(unitRef, {
          ...rawUnit,
          ownerUid: typeof prev.ownerUid === 'string' ? prev.ownerUid : currentUid,
          adminUids: mergedAdminUids,
          createdAt: prev.createdAt instanceof Timestamp ? prev.createdAt : serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(unitRef, {
          ...rawUnit,
          ownerUid: currentUid,
          adminUids: mergedAdminUids,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      summary.units += 1;
    } catch (err) {
      summary.warnings.push(
        `Birim (${unitLabel}): ${err instanceof Error ? err.message : 'aktarılamadı'}`
      );
      continue;
    }

    // 2a. Profile Locks (restore first so verified ownerUid mappings are immediately intact)
    for (const lock of unit.profileLocks || []) {
      try {
        const rawLock = deserializeDocData(lock.data);
        const personKey = clampStr(rawLock.personnelKey || rawLock.personKey || lock.id, 80, '');
        if (!personKey || personKey.length < 2) continue;
        // NEVER auto-assign an orphaned/empty ownerUid to the restoring Super Admin UID
        const safeOwnerUid = clampStr(rawLock.ownerUid, 128, '');
        if (!safeOwnerUid) {
          summary.warnings.push(
            `Profil Kilidi (${unitId}/${personKey}): ownerUid eksik olduğu için otomatik sahip atanmadı ve atlandı.`
          );
          continue;
        }
        const lockRef = doc(activeDb, 'units', unitId, 'profileLocks', personKey);
        const existingLock = await getDoc(lockRef);
        const safeGroupIdx =
          typeof rawLock.groupIdx === 'number'
            ? Math.min(unitNumGroups - 1, Math.max(0, Math.round(rawLock.groupIdx)))
            : 0;
        const allowedVerificationStatuses = new Set([
          'VERIFIED',
          'UNVERIFIED',
          'PENDING_INVITE',
          'CONFLICT',
          'NEEDS_MANUAL_REVIEW',
        ]);
        // NEVER auto-promote missing verificationStatus to VERIFIED
        const rawStatus =
          typeof rawLock.verificationStatus === 'string' ? rawLock.verificationStatus.trim() : '';
        const safeVerificationStatus = allowedVerificationStatuses.has(rawStatus)
          ? rawStatus
          : 'UNVERIFIED';
        const lockPayload: Record<string, unknown> = {
          unitId,
          unitCode: clampStr(rawLock.unitCode, 40, unitCode),
          personKey,
          personnelKey: personKey,
          personName: clampStr(rawLock.personName, 100, personKey),
          groupIdx: safeGroupIdx,
          ownerUid: safeOwnerUid,
          ownerDisplayLabel: clampStr(rawLock.ownerDisplayLabel, 100, 'Doğrulanmış Google Hesabı'),
          verificationStatus: safeVerificationStatus,
          updatedAt: serverTimestamp(),
        };
        if (typeof rawLock.proofTokenHash === 'string' && rawLock.proofTokenHash.trim().length > 0) {
          lockPayload.proofTokenHash = clampStr(rawLock.proofTokenHash, 128, '');
        }
        if (typeof rawLock.manualApprovalId === 'string' && rawLock.manualApprovalId.trim().length > 0) {
          lockPayload.manualApprovalId = clampStr(rawLock.manualApprovalId, 128, '');
        }
        if (existingLock.exists()) {
          const prev = existingLock.data();
          await setDoc(lockRef, {
            ...lockPayload,
            createdAt: prev.createdAt instanceof Timestamp ? prev.createdAt : serverTimestamp(),
          });
        } else {
          await setDoc(lockRef, {
            ...lockPayload,
            createdAt: serverTimestamp(),
          });
        }
        summary.profileLocks += 1;
      } catch (err) {
        summary.warnings.push(
          `Profil Kilidi (${unitId}/${lock.id}): ${err instanceof Error ? err.message : 'hata'}`
        );
      }
    }

    // 2b. Personnel Directory (private staff directory)
    for (const person of unit.personnelDirectory || []) {
      try {
        const rawPerson = deserializeDocData(person.data);
        const personKey = clampStr(rawPerson.personKey || person.id, 80, '');
        if (!personKey || personKey.length < 2) continue;
        const dirRef = doc(activeDb, 'units', unitId, 'personnelDirectory', personKey);
        const existingDir = await getDoc(dirRef);
        const safeGroupIdx =
          typeof rawPerson.groupIdx === 'number'
            ? Math.min(unitNumGroups - 1, Math.max(0, Math.round(rawPerson.groupIdx)))
            : 0;
        const dirPayload: Record<string, unknown> = {
          unitId,
          city: clampStr(rawPerson.city, 50, unitCity),
          unitCode: clampStr(rawPerson.unitCode, 40, unitCode),
          personKey,
          personName: clampStr(rawPerson.personName, 100, personKey),
          groupIdx: safeGroupIdx,
          ownerUid: clampStr(rawPerson.ownerUid, 128, ''),
          title: clampStr(rawPerson.title, 80, ''),
          phone: clampStr(rawPerson.phone, 40, ''),
          email: clampStr(rawPerson.email, 120, ''),
          employeeCode: clampStr(rawPerson.employeeCode, 40, ''),
          privateNotes: clampStr(rawPerson.privateNotes, 500, ''),
          isGroupSupervisor: Boolean(rawPerson.isGroupSupervisor),
          updatedAt: serverTimestamp(),
        };
        if (existingDir.exists()) {
          const prev = existingDir.data();
          await setDoc(dirRef, {
            ...dirPayload,
            city: typeof prev.city === 'string' ? prev.city : dirPayload.city,
            unitCode: typeof prev.unitCode === 'string' ? prev.unitCode : dirPayload.unitCode,
            createdByUid: typeof prev.createdByUid === 'string' ? prev.createdByUid : currentUid,
            createdAt: prev.createdAt instanceof Timestamp ? prev.createdAt : serverTimestamp(),
          });
        } else {
          await setDoc(dirRef, {
            ...dirPayload,
            createdByUid: currentUid,
            createdAt: serverTimestamp(),
          });
        }
        summary.personnelDirectory += 1;
      } catch (err) {
        summary.warnings.push(
          `Personel Rehberi (${unitId}/${person.id}): ${err instanceof Error ? err.message : 'hata'}`
        );
      }
    }

    // Track explicit rosterNoteDetails IDs so legacy splitting doesn't overwrite richer v2 details
    const explicitDetailIds = new Set<string>(
      (unit.rosterNoteDetails || []).map((d) => d.id)
    );

    // 2c. Explicit Roster Note Private Details (Stage 5 protected subcollection)
    for (const det of unit.rosterNoteDetails || []) {
      try {
        const rawDet = deserializeDocData(det.data);
        const noteId = clampStr(rawDet.noteId || det.id, 128, det.id);
        const detRef = doc(activeDb, 'units', unitId, 'rosterNoteDetails', noteId);
        const existingDet = await getDoc(detRef);
        const recordType = VALID_ROSTER_RECORD_TYPES.has(String(rawDet.recordType || ''))
          ? (String(rawDet.recordType) as RosterRecordType)
          : 'Not';
        const safeGroupIdx =
          typeof rawDet.groupIdx === 'number'
            ? Math.min(unitNumGroups - 1, Math.max(0, Math.round(rawDet.groupIdx)))
            : 0;
        const detPayload: Record<string, unknown> = {
          noteId,
          unitId,
          city: clampStr(rawDet.city, 50, unitCity),
          unitCode: clampStr(rawDet.unitCode, 40, unitCode),
          groupIdx: safeGroupIdx,
          ownerUid: clampStr(rawDet.ownerUid, 128, ''),
          personKey: clampStr(rawDet.personKey, 80, buildPersonLockKey(String(rawDet.personName || ''))),
          personName: clampStr(rawDet.personName, 100, 'Personel'),
          recordType,
          date: clampStr(rawDet.date, 10, '2026-11-01'),
          privateDesc: clampStr(rawDet.privateDesc, 500, ''),
          attachmentStoragePath: clampStr(rawDet.attachmentStoragePath, 300, ''),
          attachmentName: clampStr(rawDet.attachmentName, 160, ''),
          attachmentType: clampStr(rawDet.attachmentType, 80, ''),
          attachmentDataUrl:
            typeof rawDet.attachmentDataUrl === 'string' && rawDet.attachmentDataUrl.length <= 750000
              ? rawDet.attachmentDataUrl
              : '',
          updatedAt: serverTimestamp(),
        };
        if (existingDet.exists()) {
          const prev = existingDet.data();
          await setDoc(detRef, {
            ...detPayload,
            city: typeof prev.city === 'string' ? prev.city : detPayload.city,
            unitCode: typeof prev.unitCode === 'string' ? prev.unitCode : detPayload.unitCode,
            authorUid: typeof prev.authorUid === 'string' ? prev.authorUid : currentUid,
            createdAt: prev.createdAt instanceof Timestamp ? prev.createdAt : serverTimestamp(),
          });
        } else {
          await setDoc(detRef, {
            ...detPayload,
            authorUid: currentUid,
            createdAt: serverTimestamp(),
          });
        }
        summary.rosterNoteDetails += 1;
      } catch (err) {
        summary.warnings.push(
          `Özel Nöbet Detayı (${unitId}/${det.id}): ${err instanceof Error ? err.message : 'hata'}`
        );
      }
    }

    // 2d. Public Roster Notes (STRICT PRIVACY: NEVER write attachmentDataUrl or sensitive text to public /rosterNotes!)
    for (const note of unit.rosterNotes || []) {
      try {
        const rawNote = deserializeDocData(note.data);
        const noteType = VALID_ROSTER_RECORD_TYPES.has(String(rawNote.type || ''))
          ? (String(rawNote.type) as RosterRecordType)
          : 'Not';
        const rawDesc = typeof rawNote.desc === 'string' ? rawNote.desc : '';
        const rawAttachmentDataUrl =
          typeof rawNote.attachmentDataUrl === 'string' ? rawNote.attachmentDataUrl.trim() : '';
        const rawAttachmentStoragePath =
          typeof rawNote.attachmentStoragePath === 'string'
            ? rawNote.attachmentStoragePath.trim()
            : '';
        const rawAttachmentName =
          typeof rawNote.attachmentName === 'string' ? rawNote.attachmentName.trim() : '';
        const rawAttachmentType =
          typeof rawNote.attachmentType === 'string' ? rawNote.attachmentType.trim() : '';

        const hasSensitiveLegacyContent = hasSensitiveRosterNoteContent({
          type: noteType,
          desc: rawDesc,
          attachmentDataUrl: rawAttachmentDataUrl,
          attachmentStoragePath: rawAttachmentStoragePath,
        });

        const safePublicDesc = sanitizePublicRosterNoteDesc(noteType, rawDesc);
        const safeGroupIdx =
          typeof rawNote.groupIdx === 'number'
            ? Math.min(unitNumGroups - 1, Math.max(0, Math.round(rawNote.groupIdx)))
            : 0;
        const safePersonName = clampStr(rawNote.personName, 100, 'Personel');
        const safeOwnerUid = clampStr(rawNote.ownerUid, 128, '');
        const hasPrivateDetail =
          Boolean(rawNote.hasPrivateDetail) ||
          explicitDetailIds.has(note.id) ||
          hasSensitiveLegacyContent;

        // If this is a legacy v1 note with sensitive fields and no explicit v2 detail record, split into rosterNoteDetails
        if (hasSensitiveLegacyContent && !explicitDetailIds.has(note.id)) {
          const detRef = doc(activeDb, 'units', unitId, 'rosterNoteDetails', note.id);
          const existingDet = await getDoc(detRef);
          const splitDetailPayload: Record<string, unknown> = {
            noteId: note.id,
            unitId,
            city: unitCity,
            unitCode,
            groupIdx: safeGroupIdx,
            ownerUid: safeOwnerUid,
            personKey: buildPersonLockKey(safePersonName),
            personName: safePersonName.length >= 2 ? safePersonName : 'Personel',
            recordType: noteType,
            date: clampStr(rawNote.date, 10, '2026-11-01'),
            privateDesc: clampStr(rawDesc, 500, ''),
            attachmentStoragePath: clampStr(rawAttachmentStoragePath, 300, ''),
            attachmentName: clampStr(rawAttachmentName, 160, ''),
            attachmentType: clampStr(rawAttachmentType, 80, ''),
            attachmentDataUrl:
              rawAttachmentDataUrl.length <= 750000 ? rawAttachmentDataUrl : '',
            updatedAt: serverTimestamp(),
          };
          if (existingDet.exists()) {
            const prev = existingDet.data();
            await setDoc(detRef, {
              ...splitDetailPayload,
              city: typeof prev.city === 'string' ? prev.city : unitCity,
              unitCode: typeof prev.unitCode === 'string' ? prev.unitCode : unitCode,
              authorUid: typeof prev.authorUid === 'string' ? prev.authorUid : currentUid,
              createdAt: prev.createdAt instanceof Timestamp ? prev.createdAt : serverTimestamp(),
            });
          } else {
            await setDoc(detRef, {
              ...splitDetailPayload,
              authorUid: currentUid,
              createdAt: serverTimestamp(),
            });
          }
          summary.rosterNoteDetails += 1;
          summary.legacySensitiveNotesSplit += 1;
        }

        const noteRef = doc(activeDb, 'units', unitId, 'rosterNotes', note.id);
        const existingNote = await getDoc(noteRef);
        const publicNotePayload: Record<string, unknown> = {
          unitId,
          date: clampStr(rawNote.date, 10, '2026-11-01'),
          type: noteType,
          personName: safePersonName.length >= 2 ? safePersonName : 'Personel',
          groupIdx: safeGroupIdx,
          swapWithPerson: clampStr(rawNote.swapWithPerson, 100, ''),
          swapTargetDate: clampStr(rawNote.swapTargetDate, 10, ''),
          swapShiftType: rawNote.swapShiftType === 'AKSAM' ? 'AKSAM' : 'GUNDUZ',
          desc: safePublicDesc,
          ownerUid: safeOwnerUid,
          hasPrivateDetail,
          updatedAt: serverTimestamp(),
        };

        if (existingNote.exists()) {
          const prev = existingNote.data();
          await setDoc(noteRef, {
            ...publicNotePayload,
            authorUid: typeof prev.authorUid === 'string' ? prev.authorUid : currentUid,
            createdAt: prev.createdAt instanceof Timestamp ? prev.createdAt : serverTimestamp(),
          });
        } else {
          await setDoc(noteRef, {
            ...publicNotePayload,
            authorUid: currentUid,
            createdAt: serverTimestamp(),
          });
        }
        summary.rosterNotes += 1;
      } catch (err) {
        summary.warnings.push(
          `Nöbet Kaydı (${unitId}/${note.id}): ${err instanceof Error ? err.message : 'hata'}`
        );
      }
    }

    // 2e. Leave Requests (preserve partnerUid, attachmentStoragePath, approvals, status idempotently)
    for (const req of unit.leaveRequests || []) {
      try {
        const rawReq = deserializeDocData(req.data);
        const targetStatus =
          typeof rawReq.status === 'string' ? rawReq.status : 'PENDING';
        const initialAllowed = ['PENDING', 'PENDING_PARTNER', 'PENDING_GS'].includes(targetStatus);
        const reqRef = doc(activeDb, 'units', unitId, 'leaveRequests', req.id);
        const existingReq = await getDoc(reqRef);

        if (!existingReq.exists()) {
          const createPayload: Record<string, unknown> = {
            ...rawReq,
            unitId,
            status: initialAllowed ? targetStatus : 'PENDING',
            requesterUid:
              typeof rawReq.requesterUid === 'string' ? rawReq.requesterUid : '',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          };
          await setDoc(reqRef, createPayload);

          if (!initialAllowed) {
            await updateDoc(reqRef, {
              status: targetStatus,
              ...(rawReq.approvals ? { approvals: rawReq.approvals } : {}),
              ...(typeof rawReq.rejectionReason === 'string'
                ? { rejectionReason: rawReq.rejectionReason }
                : {}),
              ...(typeof rawReq.rejectedBy === 'string' ? { rejectedBy: rawReq.rejectedBy } : {}),
              updatedAt: serverTimestamp(),
            });
          }
        } else {
          await updateDoc(reqRef, {
            status: targetStatus,
            ...(typeof rawReq.desc === 'string' ? { desc: rawReq.desc } : {}),
            ...(typeof rawReq.groupIdx === 'number' ? { groupIdx: rawReq.groupIdx } : {}),
            ...(rawReq.approvals ? { approvals: rawReq.approvals } : {}),
            ...(typeof rawReq.rejectionReason === 'string'
              ? { rejectionReason: rawReq.rejectionReason }
              : {}),
            ...(typeof rawReq.rejectedBy === 'string' ? { rejectedBy: rawReq.rejectedBy } : {}),
            updatedAt: serverTimestamp(),
          });
        }
        summary.leaveRequests += 1;
      } catch (err) {
        summary.warnings.push(
          `Talep (${unitId}/${req.id}): ${err instanceof Error ? err.message : 'hata'}`
        );
      }
    }

    // 2f. Table Meta Style
    if (unit.tableMetaStyle) {
      try {
        const rawMeta = deserializeDocData(withoutIdentityNumbers(unit.tableMetaStyle));
        const metaRef = doc(activeDb, 'units', unitId, 'tableMeta', 'style');
        const existingMeta = await getDoc(metaRef);
        const prevCreatedAt = existingMeta.exists() ? existingMeta.data().createdAt : null;
        await setDoc(metaRef, {
          ...rawMeta,
          unitId,
          updatedByUid: currentUid,
          createdAt:
            prevCreatedAt instanceof Timestamp
              ? prevCreatedAt
              : rawMeta.createdAt instanceof Timestamp
                ? rawMeta.createdAt
                : serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        summary.tableMetas += 1;
      } catch (err) {
        summary.warnings.push(
          `Tablo Stili (${unitId}): ${err instanceof Error ? err.message : 'hata'}`
        );
      }
    }

    // 2g. Announcements + Attachment Chunks
    for (const ann of unit.announcements || []) {
      try {
        const rawAnn = deserializeDocData(ann.data);
        const annRef = doc(activeDb, 'units', unitId, 'announcements', ann.id);
        const existingAnn = await getDoc(annRef);
        const prevCreatedAt = existingAnn.exists() ? existingAnn.data().createdAt : null;
        await setDoc(annRef, {
          ...rawAnn,
          unitId,
          authorUid:
            existingAnn.exists() && typeof existingAnn.data().authorUid === 'string'
              ? existingAnn.data().authorUid
              : typeof rawAnn.authorUid === 'string' && rawAnn.authorUid.length > 0
                ? rawAnn.authorUid
                : currentUid,
          createdAt:
            prevCreatedAt instanceof Timestamp
              ? prevCreatedAt
              : rawAnn.createdAt instanceof Timestamp
                ? rawAnn.createdAt
                : serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        summary.announcements += 1;

        for (const chunk of ann.chunks || []) {
          try {
            const rawChunk = deserializeDocData(chunk.data);
            const chunkRef = doc(
              activeDb,
              'units',
              unitId,
              'announcements',
              ann.id,
              'chunks',
              chunk.id
            );
            const existingChunk = await getDoc(chunkRef);
            if (!existingChunk.exists()) {
              await setDoc(chunkRef, {
                ...rawChunk,
                unitId,
                announcementId: ann.id,
                createdAt: serverTimestamp(),
              });
            }
            summary.announcementChunks += 1;
          } catch (chunkErr) {
            summary.warnings.push(
              `Duyuru Eki (${ann.id}/${chunk.id}): ${
                chunkErr instanceof Error ? chunkErr.message : 'hata'
              }`
            );
          }
        }
      } catch (err) {
        summary.warnings.push(
          `Duyuru (${unitId}/${ann.id}): ${err instanceof Error ? err.message : 'hata'}`
        );
      }
    }
  }

  // 3. Developer Feedback
  if (backup.collections.developerFeedback?.length) {
    onProgress?.('Geri bildirim kayıtları aktarılıyor...');
    for (const fb of backup.collections.developerFeedback) {
      try {
        const rawFb = deserializeDocData(fb.data);
        const targetStatus = typeof rawFb.status === 'string' ? rawFb.status : 'NEW';
        const fbRef = doc(activeDb, 'developerFeedback', fb.id);
        const existingFb = await getDoc(fbRef);
        if (!existingFb.exists()) {
          await setDoc(fbRef, {
            ...rawFb,
            authorUid: currentUid,
            status: 'NEW',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          if (targetStatus === 'REVIEWED' || targetStatus === 'RESOLVED') {
            await updateDoc(fbRef, {
              status: targetStatus,
              updatedAt: serverTimestamp(),
            });
          }
        }
        summary.developerFeedback += 1;
      } catch (err) {
        summary.warnings.push(
          `Bildirim (${fb.id}): ${err instanceof Error ? err.message : 'hata'}`
        );
      }
    }
  }

  // 4. App Release Info
  if (backup.collections.appRelease) {
    onProgress?.('Uygulama sürüm kaydı aktarılıyor...');
    try {
      const rawRel = deserializeDocData(backup.collections.appRelease);
      const relRef = doc(activeDb, 'appMeta', 'release');
      const existingRel = await getDoc(relRef);
      if (existingRel.exists()) {
        await updateDoc(relRef, {
          version: rawRel.version,
          buildId: rawRel.buildId,
          releaseId: rawRel.releaseId,
          releaseTitle: rawRel.releaseTitle,
          releaseNotes: rawRel.releaseNotes,
          forceUpdate: Boolean(rawRel.forceUpdate),
          apkDownloadUrl: typeof rawRel.apkDownloadUrl === 'string' ? rawRel.apkDownloadUrl : '',
          publishedByUid: currentUid,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(relRef, {
          ...rawRel,
          publishedByUid: currentUid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      summary.appReleaseRestored = true;
    } catch (err) {
      summary.warnings.push(
        `Sürüm Kaydı: ${err instanceof Error ? err.message : 'aktarılamadı'}`
      );
    }
  }

  return summary;
}
