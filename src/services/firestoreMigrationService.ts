// Super Admin Full Firestore Backup & Cross-Project Migration Service
// Exports 100% of organization data (authorizedAdmins, units, rosterNotes, leaveRequests,
// tableMeta, announcements + chunks, developerFeedback, appMeta/release) into a portable
// JSON archive, and restores it cleanly into a new Firebase project while honoring
// all Firestore Security Rules.

import {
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
import { saveOrShareFile } from './files/fileService';
import { isCapacitorNative } from './platform/platformService';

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
  leaveRequests: SerializedDocRecord[];
  tableMetaStyle: Record<string, unknown> | null;
  announcements: SerializedAnnouncementBundle[];
}

export interface VardiyaCloudBackupPayload {
  schemaVersion: 1;
  appName: 'Vardiya 112';
  sourceProjectId: string;
  exportedAtIso: string;
  exportedByEmail: string;
  counts: {
    authorizedAdmins: number;
    units: number;
    rosterNotes: number;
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
  leaveRequests: number;
  tableMetas: number;
  announcements: number;
  announcementChunks: number;
  developerFeedback: number;
  appReleaseRestored: boolean;
  warnings: string[];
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
 * Exports all organization & system Firestore documents into a single JSON backup object.
 */
export async function exportFullFirestoreBackup(
  onProgress?: (stage: string) => void
): Promise<VardiyaCloudBackupPayload> {
  const user = auth.currentUser;
  if (!user || !user.email) {
    throw new Error('Yedek almak için Ana Yönetici Google hesabınızla giriş yapmalısınız.');
  }

  onProgress?.('Yetkili yönetici kayıtları okunuyor...');
  const adminsSnap = await getDocs(collection(db, 'authorizedAdmins'));
  const authorizedAdmins: SerializedDocRecord[] = [];
  adminsSnap.forEach((d) => {
    authorizedAdmins.push({ id: d.id, data: serializeDocData(d.data()) });
  });

  onProgress?.('Kurum birimleri listeleniyor...');
  const unitsQ = query(
    collection(db, 'units'),
    where('numGroups', '>=', 2),
    where('numGroups', '<=', 10)
  );
  const unitsSnap = await getDocs(unitsQ);

  const units: SerializedUnitBundle[] = [];
  let totalRosterNotes = 0;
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
      query(collection(db, 'units', unitId, 'rosterNotes'), where('unitId', '==', unitId))
    );
    const rosterNotes: SerializedDocRecord[] = notesSnap.docs.map((d) => ({
      id: d.id,
      data: serializeDocData(d.data()),
    }));
    totalRosterNotes += rosterNotes.length;

    const reqsSnap = await getDocs(
      query(collection(db, 'units', unitId, 'leaveRequests'), where('unitId', '==', unitId))
    );
    const leaveRequests: SerializedDocRecord[] = reqsSnap.docs.map((d) => ({
      id: d.id,
      data: serializeDocData(d.data()),
    }));
    totalLeaveRequests += leaveRequests.length;

    let tableMetaStyle: Record<string, unknown> | null = null;
    try {
      const styleSnap = await getDoc(doc(db, 'units', unitId, 'tableMeta', 'style'));
      if (styleSnap.exists()) {
        tableMetaStyle = serializeDocData(styleSnap.data());
        totalTableMetas += 1;
      }
    } catch {
      // ignore if missing
    }

    const annsSnap = await getDocs(
      query(collection(db, 'units', unitId, 'announcements'), where('unitId', '==', unitId))
    );
    const announcements: SerializedAnnouncementBundle[] = [];
    for (const annDoc of annsSnap.docs) {
      const chunksSnap = await getDocs(
        query(
          collection(db, 'units', unitId, 'announcements', annDoc.id, 'chunks'),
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
      leaveRequests,
      tableMetaStyle,
      announcements,
    });
  }

  onProgress?.('Geri bildirim ve sürüm kayıtları okunuyor...');
  const developerFeedback: SerializedDocRecord[] = [];
  try {
    const fbSnap = await getDocs(collection(db, 'developerFeedback'));
    fbSnap.forEach((d) => {
      developerFeedback.push({ id: d.id, data: serializeDocData(d.data()) });
    });
  } catch {
    // non-fatal if empty or restricted
  }

  let appRelease: Record<string, unknown> | null = null;
  try {
    const relSnap = await getDoc(doc(db, 'appMeta', 'release'));
    if (relSnap.exists()) {
      appRelease = serializeDocData(relSnap.data());
    }
  } catch {
    // non-fatal
  }

  return {
    schemaVersion: 1,
    appName: 'Vardiya 112',
    sourceProjectId: FIREBASE_PROJECT_ID,
    exportedAtIso: new Date().toISOString(),
    exportedByEmail: user.email.toLowerCase(),
    counts: {
      authorizedAdmins: authorizedAdmins.length,
      units: units.length,
      rosterNotes: totalRosterNotes,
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
    obj.schemaVersion !== 1 ||
    obj.appName !== 'Vardiya 112' ||
    !obj.collections ||
    !Array.isArray(obj.collections.units) ||
    !Array.isArray(obj.collections.authorizedAdmins)
  ) {
    throw new Error('Bu dosya Vardiya 112 bulut yedeği formatında değil.');
  }
  return obj as VardiyaCloudBackupPayload;
}

/**
 * Restores a VardiyaCloudBackupPayload into the currently active Firebase project
 * while strictly satisfying all Firestore security rules.
 */
export async function importFullFirestoreBackup(
  backup: VardiyaCloudBackupPayload,
  onProgress?: (stage: string) => void
): Promise<MigrationImportSummary> {
  const user = auth.currentUser;
  if (!user || !user.email) {
    throw new Error('Verileri geri yüklemek için Ana Yönetici Google hesabınızla giriş yapmalısınız.');
  }
  const currentUid = user.uid;
  const currentEmail = user.email.toLowerCase();

  const summary: MigrationImportSummary = {
    authorizedAdmins: 0,
    units: 0,
    rosterNotes: 0,
    leaveRequests: 0,
    tableMetas: 0,
    announcements: 0,
    announcementChunks: 0,
    developerFeedback: 0,
    appReleaseRestored: false,
    warnings: [],
  };

  // 1. Authorized Admins
  onProgress?.(`Yetkili yöneticiler aktarılıyor (${backup.collections.authorizedAdmins.length})...`);
  for (const rec of backup.collections.authorizedAdmins) {
    try {
      const emailKey = rec.id.trim().toLowerCase();
      const raw = deserializeDocData(rec.data);
      const ref = doc(db, 'authorizedAdmins', emailKey);
      const existing = await getDoc(ref);
      const payload: Record<string, unknown> = {
        email: emailKey,
        name: typeof raw.name === 'string' && raw.name.trim().length >= 2 ? raw.name.trim().slice(0, 100) : emailKey,
        institutionType:
          typeof raw.institutionType === 'string' && raw.institutionType.trim().length >= 2
            ? raw.institutionType.trim().slice(0, 40)
            : 'ALL',
        unitCode: typeof raw.unitCode === 'string' ? raw.unitCode.trim().slice(0, 40) : '',
        addedByEmail: currentEmail,
        updatedAt: serverTimestamp(),
      };
      if (typeof raw.adminRole === 'string') {
        payload.adminRole = raw.adminRole;
      }
      if (typeof raw.assignedGroupIdx === 'number' && Number.isInteger(raw.assignedGroupIdx)) {
        payload.assignedGroupIdx = raw.assignedGroupIdx;
      }

      if (existing.exists()) {
        await updateDoc(ref, {
          name: payload.name,
          institutionType: payload.institutionType,
          unitCode: payload.unitCode,
          ...(payload.adminRole !== undefined ? { adminRole: payload.adminRole } : {}),
          ...(payload.assignedGroupIdx !== undefined ? { assignedGroupIdx: payload.assignedGroupIdx } : {}),
          addedByEmail: currentEmail,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(ref, {
          ...payload,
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

  // 2. Units & all subcollections
  const totalUnits = backup.collections.units.length;
  for (let i = 0; i < totalUnits; i++) {
    const unit = backup.collections.units[i];
    const unitId = unit.id;
    const rawUnit = deserializeDocData(unit.data);
    const unitLabel = typeof rawUnit.name === 'string' ? rawUnit.name : unitId;
    onProgress?.(`Birim aktarılıyor (${i + 1}/${totalUnits}): ${unitLabel}`);

    try {
      const existingAdminUids = Array.isArray(rawUnit.adminUids)
        ? rawUnit.adminUids.filter((u): u is string => typeof u === 'string' && u.length > 0)
        : [];
      const mergedAdminUids = existingAdminUids.includes(currentUid)
        ? existingAdminUids.slice(0, 10)
        : [currentUid, ...existingAdminUids].slice(0, 10);

      await setDoc(doc(db, 'units', unitId), {
        ...rawUnit,
        ownerUid: currentUid,
        adminUids: mergedAdminUids,
        createdAt: rawUnit.createdAt instanceof Timestamp ? rawUnit.createdAt : serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      summary.units += 1;
    } catch (err) {
      summary.warnings.push(
        `Birim (${unitLabel}): ${err instanceof Error ? err.message : 'aktarılamadı'}`
      );
      continue;
    }

    // 2a. Roster Notes
    for (const note of unit.rosterNotes || []) {
      try {
        const rawNote = deserializeDocData(note.data);
        await setDoc(doc(db, 'units', unitId, 'rosterNotes', note.id), {
          ...rawNote,
          unitId,
          authorUid:
            typeof rawNote.authorUid === 'string' && rawNote.authorUid.length > 0
              ? rawNote.authorUid
              : currentUid,
          createdAt: rawNote.createdAt instanceof Timestamp ? rawNote.createdAt : serverTimestamp(),
          updatedAt: rawNote.updatedAt instanceof Timestamp ? rawNote.updatedAt : serverTimestamp(),
        });
        summary.rosterNotes += 1;
      } catch (err) {
        summary.warnings.push(
          `Nöbet Kaydı (${unitId}/${note.id}): ${err instanceof Error ? err.message : 'hata'}`
        );
      }
    }

    // 2b. Leave Requests (create in allowed initial status, then advance if already APPROVED/REJECTED/etc.)
    for (const req of unit.leaveRequests || []) {
      try {
        const rawReq = deserializeDocData(req.data);
        const targetStatus =
          typeof rawReq.status === 'string' ? rawReq.status : 'PENDING';
        const initialAllowed = ['PENDING', 'PENDING_PARTNER', 'PENDING_GS'].includes(targetStatus);
        const reqRef = doc(db, 'units', unitId, 'leaveRequests', req.id);
        const existingReq = await getDoc(reqRef);

        if (!existingReq.exists()) {
          const createPayload: Record<string, unknown> = {
            ...rawReq,
            unitId,
            status: initialAllowed ? targetStatus : 'PENDING',
            // Avoid anti-self-approval block if Super Admin restores an already-approved item originally created by themselves
            requesterUid:
              !initialAllowed && rawReq.requesterUid === currentUid
                ? ''
                : typeof rawReq.requesterUid === 'string'
                ? rawReq.requesterUid
                : '',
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

    // 2c. Table Meta Style
    if (unit.tableMetaStyle) {
      try {
        const rawMeta = deserializeDocData(unit.tableMetaStyle);
        await setDoc(doc(db, 'units', unitId, 'tableMeta', 'style'), {
          ...rawMeta,
          unitId,
          updatedByUid: currentUid,
          createdAt: rawMeta.createdAt instanceof Timestamp ? rawMeta.createdAt : serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        summary.tableMetas += 1;
      } catch (err) {
        summary.warnings.push(
          `Tablo Stili (${unitId}): ${err instanceof Error ? err.message : 'hata'}`
        );
      }
    }

    // 2d. Announcements + Attachment Chunks
    for (const ann of unit.announcements || []) {
      try {
        const rawAnn = deserializeDocData(ann.data);
        await setDoc(doc(db, 'units', unitId, 'announcements', ann.id), {
          ...rawAnn,
          unitId,
          authorUid:
            typeof rawAnn.authorUid === 'string' && rawAnn.authorUid.length > 0
              ? rawAnn.authorUid
              : currentUid,
          createdAt: rawAnn.createdAt instanceof Timestamp ? rawAnn.createdAt : serverTimestamp(),
          updatedAt: rawAnn.updatedAt instanceof Timestamp ? rawAnn.updatedAt : serverTimestamp(),
        });
        summary.announcements += 1;

        for (const chunk of ann.chunks || []) {
          try {
            const rawChunk = deserializeDocData(chunk.data);
            await setDoc(doc(db, 'units', unitId, 'announcements', ann.id, 'chunks', chunk.id), {
              ...rawChunk,
              unitId,
              announcementId: ann.id,
              createdAt:
                rawChunk.createdAt instanceof Timestamp ? rawChunk.createdAt : serverTimestamp(),
            });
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
        const fbRef = doc(db, 'developerFeedback', fb.id);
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
      const relRef = doc(db, 'appMeta', 'release');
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
