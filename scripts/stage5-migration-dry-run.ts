/**
 * VARDİYA 112 – AŞAMA 5 & AŞAMA 6.4A: KONTROLLÜ VERİ GEÇİŞİ DRY-RUN ANALİZ VE SINIFLANDIRMA ARACI
 *
 * STRICT SAFETY INVARIANTS:
 * 1. STRICTLY READ-ONLY (`DRY_RUN = true`): Performs ZERO writes, ZERO updates, ZERO deletes.
 * 2. NEVER guesses `ownerUid` or `requesterUid`, and NEVER auto-links accounts from personnel names.
 * 3. NEVER proposes or copies `attachmentDataUrl` into public `/rosterNotes` (`proposedPublicAttachmentDataUrl: ''`).
 * 4. Classifies every audited record into one of 5 canonical statuses:
 *    - READY
 *    - NEEDS_MANUAL_REVIEW
 *    - CONFLICT
 *    - MISSING_REQUIRED_DATA
 *    - ALREADY_MIGRATED
 * 5. Deterministic & idempotent: running the dry-run multiple times against the same dataset produces identical results.
 */
import {
  collection,
  connectFirestoreEmulator,
  doc,
  Firestore,
  getDoc,
  getDocs,
  getFirestore,
  query,
  where,
} from 'firebase/firestore';
import { initializeApp, deleteApp } from 'firebase/app';
import {
  buildPersonLockKey,
  hasSensitiveRosterNoteContent,
  sanitizePublicRosterNoteDesc,
} from '../src/services/institutionUnitService';

export const STAGE5_MIGRATION_DRY_RUN_ONLY = true as const;

export type MigrationRecordClassification =
  | 'READY'
  | 'NEEDS_MANUAL_REVIEW'
  | 'CONFLICT'
  | 'MISSING_REQUIRED_DATA'
  | 'ALREADY_MIGRATED';

export interface CollectionClassificationBreakdown {
  total: number;
  ready: number;
  needsManualReview: number;
  conflict: number;
  missingRequiredData: number;
  alreadyMigrated: number;
}

export interface DryRunPersonnelCandidate {
  unitId: string;
  city: string;
  unitCode: string;
  groupIdx: number;
  personKey: string;
  personName: string;
  matchStatus: 'MATCHED_PROFILE_LOCK' | 'UNMATCHED' | 'CONFLICT';
  classification: MigrationRecordClassification;
  verifiedOwnerUid: string;
  alreadyInDirectory: boolean;
  needsReview: boolean;
  reviewReason?: string;
}

export interface DryRunProfileLinkCandidate {
  unitId: string;
  unitCode: string;
  personKey: string;
  ownerUid: string;
  groupIdx: number;
  classification: MigrationRecordClassification;
  hasProfileLock: boolean;
  hasUserProfile: boolean;
  needsReview: boolean;
  reviewReason?: string;
}

export interface DryRunRosterNoteCandidate {
  unitId: string;
  noteId: string;
  groupIdx: number;
  personName: string;
  personKey: string;
  hasSensitiveDesc: boolean;
  hasLegacyAttachment: boolean;
  legacyAttachmentSizeBytes: number;
  proposedPublicDesc: string;
  proposedPublicAttachmentDataUrl: '';
  matchStatus: 'MATCHED_EXPLICIT_OWNER' | 'MATCHED_PROFILE_LOCK' | 'UNMATCHED' | 'CONFLICT';
  classification: MigrationRecordClassification;
  verifiedOwnerUid: string;
  alreadyHasPrivateDetail: boolean;
  needsReview: boolean;
  reviewReason?: string;
  action:
    | 'ALREADY_CLEAN'
    | 'EXTRACT_TO_PRIVATE_DETAIL_AND_REDACT_PUBLIC'
    | 'REVIEW_REQUIRED_ADMIN_ONLY_EXTRACT'
    | 'CONFLICT_BLOCKED'
    | 'MISSING_REQUIRED_DATA_BLOCKED';
}

export interface DryRunLeaveRequestCandidate {
  unitId: string;
  requestId: string;
  groupIdx: number;
  personName: string;
  personKey: string;
  status: string;
  hasLegacyAttachmentDataUrl: boolean;
  hasStoragePath: boolean;
  requesterUidPresent: boolean;
  classification: MigrationRecordClassification;
  needsReview: boolean;
  reviewReason?: string;
  action:
    | 'NO_ATTACHMENT_MIGRATION_NEEDED'
    | 'MIGRATE_ATTACHMENT_TO_STORAGE'
    | 'REVIEW_REQUIRED_MISSING_REQUESTER_UID'
    | 'CONFLICT_BLOCKED'
    | 'MISSING_REQUIRED_DATA_BLOCKED';
}

export interface DataIntegrityAnomaly {
  category:
    | 'CROSS_UNIT_DUPLICATE_UID'
    | 'DELETED_PERSONNEL_DANGLING_LOCK'
    | 'DELETED_PERSONNEL_DANGLING_DIRECTORY'
    | 'GROUP_MISMATCH'
    | 'LEGACY_MISSING_VERIFICATION_STATUS'
    | 'ORPHAN_USER_PROFILE';
  severity: 'HIGH' | 'MEDIUM';
  unitId: string;
  personKey?: string;
  ownerUid?: string;
  details: string;
  recommendedAction: string;
}

export interface Stage5MigrationDryRunReport {
  dryRunOnly: true;
  mutationsPerformed: 0;
  deletionsPerformed: 0;
  scannedAtIso: string;
  summary: {
    unitsScanned: number;
    personnelTotal: number;
    personnelMatchedViaProfileLock: number;
    personnelUnmatchedNeedsReview: number;
    personnelAlreadyInDirectory: number;
    rosterNotesScanned: number;
    rosterNotesAlreadyClean: number;
    rosterNotesSensitiveTotal: number;
    rosterNotesWithLegacyAttachment: number;
    rosterNotesReadyWithVerifiedOwner: number;
    rosterNotesUnmatchedNeedsReview: number;
    leaveRequestsScanned: number;
    leaveRequestsWithLegacyAttachment: number;
    leaveRequestsMissingRequesterUidNeedsReview: number;
  };
  collectionClassifications: {
    personnel: CollectionClassificationBreakdown;
    profileLinks: CollectionClassificationBreakdown;
    personnelDirectory: CollectionClassificationBreakdown;
    rosterNotes: CollectionClassificationBreakdown;
    rosterNoteDetails: CollectionClassificationBreakdown;
    leaveRequests: CollectionClassificationBreakdown;
  };
  dataIntegrityReport: {
    crossUnitDuplicateUidCount: number;
    deletedPersonnelDanglingLocksCount: number;
    deletedPersonnelDanglingDirectoryCount: number;
    groupMismatchCount: number;
    legacyMissingVerificationStatusCount: number;
    quarantinedConflictsCount: number;
    anomalies: DataIntegrityAnomaly[];
  };
  personnelCandidates: DryRunPersonnelCandidate[];
  profileLinkCandidates: DryRunProfileLinkCandidate[];
  rosterNoteCandidates: DryRunRosterNoteCandidate[];
  leaveRequestCandidates: DryRunLeaveRequestCandidate[];
}

function parseGroupMemberNames(rawBlock: unknown): string[] {
  if (typeof rawBlock !== 'string' || !rawBlock.trim()) return [];
  return rawBlock
    .split(/\r?\n|,/)
    .map((line) => line.replace(/^\s*\d+[\.\)\-:]\s*/, '').replace(/\s*\(GS\)\s*/gi, '').trim())
    .filter((name) => name.length > 0);
}

function summarizeClassifications<T extends { classification: MigrationRecordClassification }>(
  items: T[]
): CollectionClassificationBreakdown {
  const res: CollectionClassificationBreakdown = {
    total: items.length,
    ready: 0,
    needsManualReview: 0,
    conflict: 0,
    missingRequiredData: 0,
    alreadyMigrated: 0,
  };
  for (const item of items) {
    switch (item.classification) {
      case 'READY':
        res.ready += 1;
        break;
      case 'NEEDS_MANUAL_REVIEW':
        res.needsManualReview += 1;
        break;
      case 'CONFLICT':
        res.conflict += 1;
        break;
      case 'MISSING_REQUIRED_DATA':
        res.missingRequiredData += 1;
        break;
      case 'ALREADY_MIGRATED':
        res.alreadyMigrated += 1;
        break;
    }
  }
  return res;
}

/**
 * Strictly read-only dry-run audit over a Firestore instance.
 * Guarantees 0 writes, 0 updates, 0 deletes, and 0 guessed owner bindings.
 */
export async function runStage5MigrationDryRun(db: Firestore): Promise<Stage5MigrationDryRunReport> {
  const personnelCandidates: DryRunPersonnelCandidate[] = [];
  const profileLinkCandidates: DryRunProfileLinkCandidate[] = [];
  const rosterNoteCandidates: DryRunRosterNoteCandidate[] = [];
  const leaveRequestCandidates: DryRunLeaveRequestCandidate[] = [];
  const directoryClassifications: Array<{ classification: MigrationRecordClassification }> = [];
  const detailClassifications: Array<{ classification: MigrationRecordClassification }> = [];

  const userProfileByUid = new Map<string, Record<string, any>>();
  const dataIntegrityAnomalies: DataIntegrityAnomaly[] = [];
  const crossUnitBindingsByUid = new Map<string, Array<{ unitId: string; personKey: string }>>();

  const unitsSnap = await getDocs(
    query(collection(db, 'units'), where('numGroups', '>=', 2), where('numGroups', '<=', 10))
  );
  const sortedUnitDocs = [...unitsSnap.docs].sort((a, b) => a.id.localeCompare(b.id));

  for (const unitDoc of sortedUnitDocs) {
    const unitId = unitDoc.id;
    const unitData = unitDoc.data() as Record<string, any>;
    const city = String(unitData.city || '').trim();
    const unitCode = String(unitData.unitCode || '').trim();
    const numGroups = typeof unitData.numGroups === 'number' ? unitData.numGroups : 0;
    const groupMembers: unknown[] = Array.isArray(unitData.groupMembers) ? unitData.groupMembers : [];

    // 1. Read verified profileLocks and cross-check with userProfiles by document ID
    const locksSnap = await getDocs(
      query(collection(db, 'units', unitId, 'profileLocks'), where('unitId', '==', unitId))
    );
    const sortedLockDocs = [...locksSnap.docs].sort((a, b) => a.id.localeCompare(b.id));

    const lockByPersonKey = new Map<string, Record<string, any>>();
    const lockKeysByOwnerUid = new Map<string, string[]>();

    for (const lockDoc of sortedLockDocs) {
      const lockData = lockDoc.data() as Record<string, any>;
      const pKey = typeof lockData.personKey === 'string' && lockData.personKey.trim()
        ? lockData.personKey.trim()
        : lockDoc.id;
      const ownerUid = typeof lockData.ownerUid === 'string' ? lockData.ownerUid.trim() : '';
      lockByPersonKey.set(pKey, { ...lockData, personKey: pKey, ownerUid });
      if (ownerUid) {
        const list = lockKeysByOwnerUid.get(ownerUid) || [];
        list.push(pKey);
        lockKeysByOwnerUid.set(ownerUid, list);
        if (!userProfileByUid.has(ownerUid)) {
          try {
            const profSnap = await getDoc(doc(db, 'userProfiles', ownerUid));
            if (profSnap.exists()) {
              userProfileByUid.set(ownerUid, profSnap.data() as Record<string, any>);
            }
          } catch {
            // Non-fatal if profile doc cannot be retrieved
          }
        }
      }
    }

    // Evaluate profileLocks <-> userProfiles consistency per lock
    const consistentOwnerByPersonKey = new Map<string, string>();
    const conflictingPersonKeys = new Set<string>();

    for (const [pKey, lockData] of lockByPersonKey.entries()) {
      const ownerUid = String(lockData.ownerUid || '').trim();
      const lockGroupIdx = typeof lockData.groupIdx === 'number' ? lockData.groupIdx : -1;
      const lockUnitCode = typeof lockData.unitCode === 'string' ? lockData.unitCode.trim() : '';
      const hasExplicitLockStatus =
        typeof lockData.verificationStatus === 'string' && lockData.verificationStatus.trim().length > 0;
      const lockStatus = hasExplicitLockStatus ? lockData.verificationStatus.trim() : 'UNVERIFIED';

      if (ownerUid) {
        const crossList = crossUnitBindingsByUid.get(ownerUid) || [];
        crossList.push({ unitId, personKey: pKey });
        crossUnitBindingsByUid.set(ownerUid, crossList);
      }

      if (!hasExplicitLockStatus) {
        dataIntegrityAnomalies.push({
          category: 'LEGACY_MISSING_VERIFICATION_STATUS',
          severity: 'HIGH',
          unitId,
          personKey: pKey,
          ownerUid,
          details: `profileLocks/${pKey} kaydında verificationStatus alanı eksik; otomatik VERIFIED yapılmaz (UNVERIFIED kabul edildi).`,
          recommendedAction: 'Yönetici tarafından davet veya manuel onay (manualLinkApprovals) ile doğrulayın.',
        });
      }

      if (!ownerUid || !pKey || lockGroupIdx < 0 || lockGroupIdx >= numGroups) {
        conflictingPersonKeys.add(pKey);
        profileLinkCandidates.push({
          unitId,
          unitCode,
          personKey: pKey,
          ownerUid,
          groupIdx: lockGroupIdx,
          classification: 'MISSING_REQUIRED_DATA',
          hasProfileLock: true,
          hasUserProfile: userProfileByUid.has(ownerUid),
          needsReview: true,
          reviewReason: 'profileLocks belgesinde zorunlu ownerUid, personKey veya geçerli groupIdx eksik.',
        });
        continue;
      }

      const keysForUid = lockKeysByOwnerUid.get(ownerUid) || [];
      const profData = userProfileByUid.get(ownerUid);
      const hasUserProfile = Boolean(profData);

      let isConflict = false;
      let conflictReason = '';

      if (keysForUid.length > 1) {
        isConflict = true;
        conflictReason = `CONFLICT: Aynı UID (${ownerUid}) birden fazla personel kilidine (${keysForUid.join(', ')}) bağlı.`;
      } else if (lockStatus !== 'VERIFIED') {
        isConflict = true;
        conflictReason = `CONFLICT: profileLocks doğrulama durumu ${lockStatus}.`;
      } else if (lockUnitCode && lockUnitCode !== unitCode) {
        isConflict = true;
        conflictReason = `CONFLICT: profileLocks.unitCode (${lockUnitCode}) kurum koduyla (${unitCode}) uyuşmuyor.`;
      } else if (profData) {
        const profUnitId = String(profData.activeUnitId || '').trim();
        const profUnitCode = String(profData.unitCode || '').trim();
        const profPersonKey = String(profData.personnelKey || profData.personKey || '').trim();
        const profGroupIdx =
          typeof profData.groupIdx === 'number'
            ? profData.groupIdx
            : typeof profData.myGroupIdx === 'number'
              ? profData.myGroupIdx
              : -1;
        const profStatus =
          typeof profData.verificationStatus === 'string'
            ? profData.verificationStatus
            : 'UNVERIFIED';

        if (profUnitId && profUnitId !== unitId) {
          isConflict = true;
          conflictReason = 'CONFLICT: userProfiles.activeUnitId ile profileLocks.unitId uyuşmuyor.';
        } else if (profUnitCode && profUnitCode !== unitCode) {
          isConflict = true;
          conflictReason = 'CONFLICT: userProfiles.unitCode ile kurum unitCode uyuşmuyor.';
        } else if (profPersonKey && profPersonKey !== pKey) {
          isConflict = true;
          conflictReason = `CONFLICT: userProfiles.personnelKey (${profPersonKey}) ile profileLocks.personKey (${pKey}) uyuşmuyor.`;
        } else if (profGroupIdx !== lockGroupIdx) {
          isConflict = true;
          conflictReason = `CONFLICT: userProfiles.groupIdx (${profGroupIdx}) ile profileLocks.groupIdx (${lockGroupIdx}) uyuşmuyor.`;
        } else if (profStatus !== 'VERIFIED') {
          isConflict = true;
          conflictReason = `CONFLICT: userProfiles.verificationStatus (${profStatus}) doğrulanmış değil.`;
        }
      } else {
        isConflict = true;
        conflictReason = 'CONFLICT: profileLocks kaydı var ancak karşılık gelen userProfiles kaydı bulunamadı.';
      }

      if (isConflict) {
        conflictingPersonKeys.add(pKey);
        profileLinkCandidates.push({
          unitId,
          unitCode,
          personKey: pKey,
          ownerUid,
          groupIdx: lockGroupIdx,
          classification: 'CONFLICT',
          hasProfileLock: true,
          hasUserProfile,
          needsReview: true,
          reviewReason: conflictReason,
        });
      } else {
        consistentOwnerByPersonKey.set(pKey, ownerUid);
        const hasFullStage64Fields =
          Boolean(lockData.unitCode && lockData.personnelKey && lockData.verificationStatus) &&
          Boolean(profData?.unitCode && profData?.personnelKey && profData?.verificationStatus);
        profileLinkCandidates.push({
          unitId,
          unitCode,
          personKey: pKey,
          ownerUid,
          groupIdx: lockGroupIdx,
          classification: hasFullStage64Fields ? 'ALREADY_MIGRATED' : 'READY',
          hasProfileLock: true,
          hasUserProfile: true,
          needsReview: false,
        });
      }
    }

    // 2. Read existing personnelDirectory docs
    const dirSnap = await getDocs(
      query(collection(db, 'units', unitId, 'personnelDirectory'), where('unitId', '==', unitId))
    );
    const existingDirByKey = new Map<string, Record<string, any>>();
    for (const d of [...dirSnap.docs].sort((a, b) => a.id.localeCompare(b.id))) {
      const data = d.data() as Record<string, any>;
      existingDirByKey.set(d.id, data);
      const ownerUid = String(data.ownerUid || '').trim();
      const pKey = String(data.personKey || d.id).trim();
      if (!pKey || !data.personName || !data.unitCode) {
        directoryClassifications.push({ classification: 'MISSING_REQUIRED_DATA' });
      } else if (conflictingPersonKeys.has(pKey)) {
        directoryClassifications.push({ classification: 'CONFLICT' });
      } else if (ownerUid && consistentOwnerByPersonKey.get(pKey) && consistentOwnerByPersonKey.get(pKey) !== ownerUid) {
        directoryClassifications.push({ classification: 'CONFLICT' });
      } else if (!ownerUid) {
        directoryClassifications.push({ classification: 'NEEDS_MANUAL_REVIEW' });
      } else {
        directoryClassifications.push({ classification: 'ALREADY_MIGRATED' });
      }
    }

    // 3. Read existing rosterNoteDetails docs
    const detailsSnap = await getDocs(
      query(collection(db, 'units', unitId, 'rosterNoteDetails'), where('unitId', '==', unitId))
    );
    const existingDetailById = new Map<string, Record<string, any>>();
    for (const d of [...detailsSnap.docs].sort((a, b) => a.id.localeCompare(b.id))) {
      const data = d.data() as Record<string, any>;
      existingDetailById.set(d.id, data);
      const ownerUid = String(data.ownerUid || '').trim();
      const pKey = String(data.personKey || '').trim();
      if (!data.noteId || !data.personName || !data.date) {
        detailClassifications.push({ classification: 'MISSING_REQUIRED_DATA' });
      } else if (pKey && conflictingPersonKeys.has(pKey)) {
        detailClassifications.push({ classification: 'CONFLICT' });
      } else if (!ownerUid) {
        detailClassifications.push({ classification: 'NEEDS_MANUAL_REVIEW' });
      } else {
        detailClassifications.push({ classification: 'ALREADY_MIGRATED' });
      }
    }

    // 4. Count occurrences and track group index of each personKey across groupMembers
    const keyOccurrenceCount = new Map<string, number>();
    const rosterGroupIdxByPersonKey = new Map<string, number>();
    groupMembers.forEach((rawBlock, gIdx) => {
      const names = parseGroupMemberNames(rawBlock);
      for (const rawName of names) {
        const key = buildPersonLockKey(rawName);
        if (key) {
          keyOccurrenceCount.set(key, (keyOccurrenceCount.get(key) || 0) + 1);
          if (!rosterGroupIdxByPersonKey.has(key)) {
            rosterGroupIdxByPersonKey.set(key, gIdx);
          }
        }
      }
    });

    // 4b. Detect deleted personnel dangling locks / directory records & group mismatches (read-only)
    for (const [pKey, lockData] of lockByPersonKey.entries()) {
      const rosterGroupIdx = rosterGroupIdxByPersonKey.get(pKey);
      const lockGroupIdx = typeof lockData.groupIdx === 'number' ? lockData.groupIdx : -1;
      if (rosterGroupIdx === undefined) {
        dataIntegrityAnomalies.push({
          category: 'DELETED_PERSONNEL_DANGLING_LOCK',
          severity: 'MEDIUM',
          unitId,
          personKey: pKey,
          ownerUid: String(lockData.ownerUid || ''),
          details: `profileLocks/${pKey} kaydı aktif kurum personel listesinde (groupMembers) yer almıyor (silinmiş/taşınmış personel).`,
          recommendedAction: 'Otomatik silinmez; kurum yöneticisi doğrulayarak arşivlemeli veya kilidi kaldırmalıdır.',
        });
      } else if (lockGroupIdx !== rosterGroupIdx && (keyOccurrenceCount.get(pKey) || 0) === 1) {
        dataIntegrityAnomalies.push({
          category: 'GROUP_MISMATCH',
          severity: 'HIGH',
          unitId,
          personKey: pKey,
          ownerUid: String(lockData.ownerUid || ''),
          details: `profileLocks/${pKey} groupIdx=${lockGroupIdx} ancak kurum listesinde groupIdx=${rosterGroupIdx}.`,
          recommendedAction: 'Grup geçişi yapılmışsa yönetici eşleştirme/grup senkronizasyonunu doğrulamalıdır.',
        });
      }
    }

    for (const [pKey, dirData] of existingDirByKey.entries()) {
      const rosterGroupIdx = rosterGroupIdxByPersonKey.get(pKey);
      const dirGroupIdx = typeof dirData.groupIdx === 'number' ? dirData.groupIdx : -1;
      if (rosterGroupIdx === undefined) {
        dataIntegrityAnomalies.push({
          category: 'DELETED_PERSONNEL_DANGLING_DIRECTORY',
          severity: 'MEDIUM',
          unitId,
          personKey: pKey,
          ownerUid: String(dirData.ownerUid || ''),
          details: `personnelDirectory/${pKey} kaydı aktif kurum listesinde (groupMembers) bulunmuyor.`,
          recommendedAction: 'Otomatik silinmez; kurum yöneticisi eski personel kaydını arşivleyebilir.',
        });
      } else if (dirGroupIdx !== rosterGroupIdx && (keyOccurrenceCount.get(pKey) || 0) === 1) {
        dataIntegrityAnomalies.push({
          category: 'GROUP_MISMATCH',
          severity: 'MEDIUM',
          unitId,
          personKey: pKey,
          ownerUid: String(dirData.ownerUid || ''),
          details: `personnelDirectory/${pKey} groupIdx=${dirGroupIdx} ancak kurum listesinde groupIdx=${rosterGroupIdx}.`,
          recommendedAction: 'personnelDirectory.groupIdx değerini güncel vardiya grubuyla eşitleyin.',
        });
      }
    }

    // 5. Audit legacy groupMembers -> personnelDirectory candidates (NEVER guess ownerUid)
    groupMembers.forEach((rawBlock, groupIdx) => {
      const names = parseGroupMemberNames(rawBlock);
      for (const personName of names) {
        const personKey = buildPersonLockKey(personName);
        const alreadyInDirectory = existingDirByKey.has(personKey);

        if (
          !personName ||
          personName.length < 2 ||
          !personKey ||
          personKey.length < 2 ||
          !city ||
          !unitCode ||
          groupIdx < 0 ||
          groupIdx >= numGroups
        ) {
          personnelCandidates.push({
            unitId,
            city,
            unitCode,
            groupIdx,
            personKey: personKey || '',
            personName,
            matchStatus: 'UNMATCHED',
            classification: 'MISSING_REQUIRED_DATA',
            verifiedOwnerUid: '',
            alreadyInDirectory,
            needsReview: true,
            reviewReason: 'Zorunlu personel adı, anahtar, kurum kodu veya geçerli grup indeksi eksik.',
          });
          continue;
        }

        const isDuplicateInUnit = (keyOccurrenceCount.get(personKey) || 0) > 1;
        const hasLockConflict = conflictingPersonKeys.has(personKey);
        const verifiedOwnerUid = consistentOwnerByPersonKey.get(personKey) || '';
        const existingDirDoc = existingDirByKey.get(personKey);

        if (hasLockConflict || (existingDirDoc && existingDirDoc.ownerUid && verifiedOwnerUid && existingDirDoc.ownerUid !== verifiedOwnerUid)) {
          personnelCandidates.push({
            unitId,
            city,
            unitCode,
            groupIdx,
            personKey,
            personName,
            matchStatus: 'CONFLICT',
            classification: 'CONFLICT',
            verifiedOwnerUid: '',
            alreadyInDirectory,
            needsReview: true,
            reviewReason: 'CONFLICT: userProfiles, profileLocks veya personnelDirectory arasında sahiplik/grup çakışması var.',
          });
          continue;
        }

        if (isDuplicateInUnit) {
          personnelCandidates.push({
            unitId,
            city,
            unitCode,
            groupIdx,
            personKey,
            personName,
            matchStatus: 'UNMATCHED',
            classification: 'NEEDS_MANUAL_REVIEW',
            verifiedOwnerUid: '',
            alreadyInDirectory,
            needsReview: true,
            reviewReason: 'NEEDS_MANUAL_REVIEW: Kurum içinde mükerrer/belirsiz personel ismi tespit edildi; otomatik eşleştirme yapılmaz.',
          });
          continue;
        }

        const matched = verifiedOwnerUid.length > 0;
        let classification: MigrationRecordClassification;
        if (alreadyInDirectory && matched && existingDirDoc?.ownerUid === verifiedOwnerUid) {
          classification = 'ALREADY_MIGRATED';
        } else if (matched) {
          classification = 'READY';
        } else {
          classification = 'NEEDS_MANUAL_REVIEW';
        }

        personnelCandidates.push({
          unitId,
          city,
          unitCode,
          groupIdx,
          personKey,
          personName,
          matchStatus: matched ? 'MATCHED_PROFILE_LOCK' : 'UNMATCHED',
          classification,
          verifiedOwnerUid,
          alreadyInDirectory,
          needsReview: !matched,
          reviewReason: matched
            ? undefined
            : 'Doğrulanmış profileLocks kaydı bulunamadı; ownerUid tahmin edilmedi (yalnızca yönetici kapsamı).',
        });
      }
    });

    // 6. Audit legacy rosterNotes for sensitive desc / attachments
    const notesSnap = await getDocs(
      query(collection(db, 'units', unitId, 'rosterNotes'), where('unitId', '==', unitId))
    );
    const sortedNoteDocs = [...notesSnap.docs].sort((a, b) => a.id.localeCompare(b.id));

    for (const noteDoc of sortedNoteDocs) {
      const n = noteDoc.data() as Record<string, any>;
      const noteId = noteDoc.id;
      const type = String(n.type || 'Diğer');
      const date = typeof n.date === 'string' ? n.date.trim() : '';
      const desc = typeof n.desc === 'string' ? n.desc : '';
      const personName = typeof n.personName === 'string' ? n.personName.trim() : '';
      const personKey = personName ? buildPersonLockKey(personName) : '';
      const groupIdx = typeof n.groupIdx === 'number' ? n.groupIdx : -1;
      const attachmentDataUrl = typeof n.attachmentDataUrl === 'string' ? n.attachmentDataUrl : '';
      const attachmentName = typeof n.attachmentName === 'string' ? n.attachmentName : '';
      const hasLegacyAttachment = Boolean(attachmentDataUrl.trim() || attachmentName.trim());
      const hasSensitiveDesc = hasSensitiveRosterNoteContent({
        type: type as any,
        desc,
        attachmentDataUrl: '',
        attachmentStoragePath: '',
      });
      const isSensitive = hasSensitiveDesc || hasLegacyAttachment;

      const explicitOwnerUid = typeof n.ownerUid === 'string' ? n.ownerUid.trim() : '';
      const lockOwnerUid = personKey ? (consistentOwnerByPersonKey.get(personKey) || '') : '';
      const alreadyHasPrivateDetail = existingDetailById.has(noteId);

      if (!date || !personName || personKey.length < 2 || groupIdx < 0 || groupIdx >= numGroups) {
        rosterNoteCandidates.push({
          unitId,
          noteId,
          groupIdx,
          personName,
          personKey,
          hasSensitiveDesc,
          hasLegacyAttachment,
          legacyAttachmentSizeBytes: attachmentDataUrl.length,
          proposedPublicDesc: sanitizePublicRosterNoteDesc(type as any, desc),
          proposedPublicAttachmentDataUrl: '',
          matchStatus: 'UNMATCHED',
          classification: 'MISSING_REQUIRED_DATA',
          verifiedOwnerUid: '',
          alreadyHasPrivateDetail,
          needsReview: true,
          reviewReason: 'MISSING_REQUIRED_DATA: rosterNotes kaydında zorunlu date, personName veya geçerli groupIdx eksik.',
          action: 'MISSING_REQUIRED_DATA_BLOCKED',
        });
        continue;
      }

      const hasOwnerConflict =
        (personKey && conflictingPersonKeys.has(personKey)) ||
        Boolean(explicitOwnerUid && lockOwnerUid && explicitOwnerUid !== lockOwnerUid);

      if (hasOwnerConflict) {
        rosterNoteCandidates.push({
          unitId,
          noteId,
          groupIdx,
          personName,
          personKey,
          hasSensitiveDesc,
          hasLegacyAttachment,
          legacyAttachmentSizeBytes: attachmentDataUrl.length,
          proposedPublicDesc: sanitizePublicRosterNoteDesc(type as any, desc),
          proposedPublicAttachmentDataUrl: '',
          matchStatus: 'CONFLICT',
          classification: 'CONFLICT',
          verifiedOwnerUid: '',
          alreadyHasPrivateDetail,
          needsReview: true,
          reviewReason: 'CONFLICT: Not üzerindeki ownerUid ile doğrulanmış profileLocks/userProfiles sahibi çakışıyor.',
          action: 'CONFLICT_BLOCKED',
        });
        continue;
      }

      const verifiedOwnerUid = explicitOwnerUid || lockOwnerUid;
      const matchStatus: DryRunRosterNoteCandidate['matchStatus'] = explicitOwnerUid
        ? 'MATCHED_EXPLICIT_OWNER'
        : lockOwnerUid
          ? 'MATCHED_PROFILE_LOCK'
          : 'UNMATCHED';

      if (!isSensitive) {
        rosterNoteCandidates.push({
          unitId,
          noteId,
          groupIdx,
          personName,
          personKey,
          hasSensitiveDesc: false,
          hasLegacyAttachment: false,
          legacyAttachmentSizeBytes: 0,
          proposedPublicDesc: sanitizePublicRosterNoteDesc(type as any, desc),
          proposedPublicAttachmentDataUrl: '',
          matchStatus,
          classification: 'ALREADY_MIGRATED',
          verifiedOwnerUid,
          alreadyHasPrivateDetail,
          needsReview: false,
          action: 'ALREADY_CLEAN',
        });
      } else {
        const needsReview = !verifiedOwnerUid;
        rosterNoteCandidates.push({
          unitId,
          noteId,
          groupIdx,
          personName,
          personKey,
          hasSensitiveDesc,
          hasLegacyAttachment,
          legacyAttachmentSizeBytes: attachmentDataUrl.length,
          proposedPublicDesc: sanitizePublicRosterNoteDesc(type as any, desc),
          proposedPublicAttachmentDataUrl: '',
          matchStatus,
          classification: needsReview ? 'NEEDS_MANUAL_REVIEW' : 'READY',
          verifiedOwnerUid,
          alreadyHasPrivateDetail,
          needsReview,
          reviewReason: needsReview
            ? 'Sahip UID doğrulanamadı; kayıt tahmin edilerek başka kullanıcıya bağlanmaz (ownerUid boş, yalnızca yönetici erişimi).'
            : undefined,
          action: needsReview
            ? 'REVIEW_REQUIRED_ADMIN_ONLY_EXTRACT'
            : 'EXTRACT_TO_PRIVATE_DETAIL_AND_REDACT_PUBLIC',
        });
      }
    }

    // 7. Audit legacy leaveRequests for inline base64 attachments & missing requesterUid
    const leavesSnap = await getDocs(
      query(collection(db, 'units', unitId, 'leaveRequests'), where('unitId', '==', unitId))
    );
    const sortedLeaveDocs = [...leavesSnap.docs].sort((a, b) => a.id.localeCompare(b.id));

    for (const leaveDoc of sortedLeaveDocs) {
      const l = leaveDoc.data() as Record<string, any>;
      const startDate = typeof l.startDate === 'string' ? l.startDate.trim() : '';
      const endDate = typeof l.endDate === 'string' ? l.endDate.trim() : '';
      const personName = typeof l.personName === 'string' ? l.personName.trim() : '';
      const personKey = personName ? buildPersonLockKey(personName) : '';
      const groupIdx = typeof l.groupIdx === 'number' ? l.groupIdx : -1;
      const attachmentDataUrl = typeof l.attachmentDataUrl === 'string' ? l.attachmentDataUrl.trim() : '';
      const attachmentStoragePath = typeof l.attachmentStoragePath === 'string' ? l.attachmentStoragePath.trim() : '';
      const requesterUid = typeof l.requesterUid === 'string' ? l.requesterUid.trim() : '';
      const hasLegacyAttachmentDataUrl = attachmentDataUrl.length > 0 && !attachmentStoragePath;
      const requesterUidPresent = requesterUid.length > 0;

      if (!startDate || !endDate || !personName || personKey.length < 2 || groupIdx < 0 || groupIdx >= numGroups) {
        leaveRequestCandidates.push({
          unitId,
          requestId: leaveDoc.id,
          groupIdx,
          personName,
          personKey,
          status: typeof l.status === 'string' ? l.status : 'UNKNOWN',
          hasLegacyAttachmentDataUrl,
          hasStoragePath: attachmentStoragePath.length > 0,
          requesterUidPresent,
          classification: 'MISSING_REQUIRED_DATA',
          needsReview: true,
          reviewReason: 'MISSING_REQUIRED_DATA: leaveRequests kaydında startDate, endDate, personName veya geçerli groupIdx eksik.',
          action: 'MISSING_REQUIRED_DATA_BLOCKED',
        });
        continue;
      }

      const lockOwnerUid = consistentOwnerByPersonKey.get(personKey) || '';
      const hasConflict =
        conflictingPersonKeys.has(personKey) ||
        Boolean(requesterUidPresent && lockOwnerUid && requesterUid !== lockOwnerUid);

      if (hasConflict) {
        leaveRequestCandidates.push({
          unitId,
          requestId: leaveDoc.id,
          groupIdx,
          personName,
          personKey,
          status: typeof l.status === 'string' ? l.status : 'UNKNOWN',
          hasLegacyAttachmentDataUrl,
          hasStoragePath: attachmentStoragePath.length > 0,
          requesterUidPresent,
          classification: 'CONFLICT',
          needsReview: true,
          reviewReason: 'CONFLICT: leaveRequests.requesterUid ile personelin doğrulanmış profileLocks sahibi uyuşmuyor.',
          action: 'CONFLICT_BLOCKED',
        });
        continue;
      }

      const needsReview = !requesterUidPresent;
      let classification: MigrationRecordClassification;
      if (needsReview) {
        classification = 'NEEDS_MANUAL_REVIEW';
      } else if (hasLegacyAttachmentDataUrl) {
        classification = 'READY';
      } else {
        classification = 'ALREADY_MIGRATED';
      }

      leaveRequestCandidates.push({
        unitId,
        requestId: leaveDoc.id,
        groupIdx,
        personName,
        personKey,
        status: typeof l.status === 'string' ? l.status : 'UNKNOWN',
        hasLegacyAttachmentDataUrl,
        hasStoragePath: attachmentStoragePath.length > 0,
        requesterUidPresent,
        classification,
        needsReview,
        reviewReason: needsReview
          ? 'requesterUid eksik (eski anonim talep); tahminle kullanıcı bağlanmaz, yalnızca yönetici incelemesine bırakılır.'
          : undefined,
        action: needsReview
          ? 'REVIEW_REQUIRED_MISSING_REQUESTER_UID'
          : hasLegacyAttachmentDataUrl
            ? 'MIGRATE_ATTACHMENT_TO_STORAGE'
            : 'NO_ATTACHMENT_MIGRATION_NEEDED',
      });
    }

    // 8. Orphan / Legacy userProfiles cross-check (strictly read-only by UID from directory/leaves without profileLocks)
    const referencedUidsWithoutLock = new Map<string, { personKey: string; groupIdx: number }>();
    for (const [pKey, dirData] of existingDirByKey.entries()) {
      const uid = String(dirData.ownerUid || '').trim();
      if (uid && !lockKeysByOwnerUid.has(uid) && !referencedUidsWithoutLock.has(uid)) {
        referencedUidsWithoutLock.set(uid, {
          personKey: pKey,
          groupIdx: typeof dirData.groupIdx === 'number' ? dirData.groupIdx : -1,
        });
      }
    }
    for (const leaveDoc of sortedLeaveDocs) {
      const l = leaveDoc.data() as Record<string, any>;
      const uid = typeof l.requesterUid === 'string' ? l.requesterUid.trim() : '';
      const pName = typeof l.personName === 'string' ? l.personName.trim() : '';
      const pKey = pName ? buildPersonLockKey(pName) : '';
      if (uid && !lockKeysByOwnerUid.has(uid) && !referencedUidsWithoutLock.has(uid)) {
        referencedUidsWithoutLock.set(uid, {
          personKey: pKey,
          groupIdx: typeof l.groupIdx === 'number' ? l.groupIdx : -1,
        });
      }
    }
    for (const [uid, hint] of [...referencedUidsWithoutLock.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
      let profData = userProfileByUid.get(uid);
      if (!profData) {
        try {
          const profSnap = await getDoc(doc(db, 'userProfiles', uid));
          if (profSnap.exists()) {
            profData = profSnap.data() as Record<string, any>;
            userProfileByUid.set(uid, profData);
          }
        } catch {
          // Non-fatal in read-only dry-run
        }
      }
      if (profData && String(profData.activeUnitId || '').trim() === unitId) {
        const profStatus =
          typeof profData.verificationStatus === 'string'
            ? profData.verificationStatus
            : 'UNVERIFIED';
        const profKey = String(profData.personnelKey || profData.personKey || hint.personKey || '').trim();
        const profGroupIdx =
          typeof profData.groupIdx === 'number'
            ? profData.groupIdx
            : typeof profData.myGroupIdx === 'number'
              ? profData.myGroupIdx
              : hint.groupIdx;
        profileLinkCandidates.push({
          unitId,
          unitCode,
          personKey: profKey,
          ownerUid: uid,
          groupIdx: profGroupIdx,
          classification: 'CONFLICT',
          hasProfileLock: false,
          hasUserProfile: true,
          needsReview: true,
          reviewReason: `CONFLICT: Yetim userProfiles kaydı (${profStatus}) tespit edildi; karşılık gelen doğrulanmış profileLocks kaydı bulunamadı.`,
        });
      }
    }
  }

  // Cross-unit duplicate UID binding check (single UID linked to profileLocks across multiple units)
  for (const [uid, bindings] of [...crossUnitBindingsByUid.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
    const distinctUnits = [...new Set(bindings.map((b) => b.unitId))];
    if (distinctUnits.length > 1) {
      dataIntegrityAnomalies.push({
        category: 'CROSS_UNIT_DUPLICATE_UID',
        severity: 'HIGH',
        unitId: distinctUnits.join(','),
        ownerUid: uid,
        details: `Aynı kullanıcı hesabı (${uid}) birden fazla kurumda (${distinctUnits.join(', ')}) profileLocks kaydına bağlı.`,
        recommendedAction: 'Karantinaya alınmalı; ilgili il/süper yönetici geçerli tek kurumu onaylayıp eski kurum kilidini kaldırmalıdır.',
      });
    }
  }

  const profileLinkSummary = summarizeClassifications(profileLinkCandidates);

  return {
    dryRunOnly: true,
    mutationsPerformed: 0,
    deletionsPerformed: 0,
    scannedAtIso: new Date().toISOString(),
    summary: {
      unitsScanned: unitsSnap.size,
      personnelTotal: personnelCandidates.length,
      personnelMatchedViaProfileLock: personnelCandidates.filter((p) => p.matchStatus === 'MATCHED_PROFILE_LOCK').length,
      personnelUnmatchedNeedsReview: personnelCandidates.filter((p) => p.needsReview).length,
      personnelAlreadyInDirectory: personnelCandidates.filter((p) => p.alreadyInDirectory).length,
      rosterNotesScanned: rosterNoteCandidates.length,
      rosterNotesAlreadyClean: rosterNoteCandidates.filter((n) => n.action === 'ALREADY_CLEAN').length,
      rosterNotesSensitiveTotal: rosterNoteCandidates.filter((n) => n.action !== 'ALREADY_CLEAN').length,
      rosterNotesWithLegacyAttachment: rosterNoteCandidates.filter((n) => n.hasLegacyAttachment).length,
      rosterNotesReadyWithVerifiedOwner: rosterNoteCandidates.filter((n) => n.action === 'EXTRACT_TO_PRIVATE_DETAIL_AND_REDACT_PUBLIC').length,
      rosterNotesUnmatchedNeedsReview: rosterNoteCandidates.filter((n) => n.action === 'REVIEW_REQUIRED_ADMIN_ONLY_EXTRACT').length,
      leaveRequestsScanned: leaveRequestCandidates.length,
      leaveRequestsWithLegacyAttachment: leaveRequestCandidates.filter((l) => l.hasLegacyAttachmentDataUrl).length,
      leaveRequestsMissingRequesterUidNeedsReview: leaveRequestCandidates.filter((l) => l.needsReview).length,
    },
    collectionClassifications: {
      personnel: summarizeClassifications(personnelCandidates),
      profileLinks: profileLinkSummary,
      personnelDirectory: summarizeClassifications(directoryClassifications),
      rosterNotes: summarizeClassifications(rosterNoteCandidates),
      rosterNoteDetails: summarizeClassifications(detailClassifications),
      leaveRequests: summarizeClassifications(leaveRequestCandidates),
    },
    dataIntegrityReport: {
      crossUnitDuplicateUidCount: dataIntegrityAnomalies.filter((a) => a.category === 'CROSS_UNIT_DUPLICATE_UID').length,
      deletedPersonnelDanglingLocksCount: dataIntegrityAnomalies.filter((a) => a.category === 'DELETED_PERSONNEL_DANGLING_LOCK').length,
      deletedPersonnelDanglingDirectoryCount: dataIntegrityAnomalies.filter((a) => a.category === 'DELETED_PERSONNEL_DANGLING_DIRECTORY').length,
      groupMismatchCount: dataIntegrityAnomalies.filter((a) => a.category === 'GROUP_MISMATCH').length,
      legacyMissingVerificationStatusCount: dataIntegrityAnomalies.filter((a) => a.category === 'LEGACY_MISSING_VERIFICATION_STATUS').length,
      quarantinedConflictsCount:
        profileLinkSummary.conflict +
        dataIntegrityAnomalies.filter((a) => a.severity === 'HIGH').length,
      anomalies: dataIntegrityAnomalies,
    },
    personnelCandidates,
    profileLinkCandidates,
    rosterNoteCandidates,
    leaveRequestCandidates,
  };
}

// CLI Entrypoint: ONLY runs against the local Firestore Emulator — NEVER touches live production.
const isDirectExecution =
  typeof process !== 'undefined' &&
  Array.isArray(process.argv) &&
  process.argv[1] &&
  process.argv[1].endsWith('stage5-migration-dry-run.ts');

if (isDirectExecution) {
  const emulatorHost = process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8080';
  const [host, portStr] = emulatorHost.split(':');
  const port = Number(portStr) || 8080;

  if (host !== '127.0.0.1' && host !== 'localhost') {
    console.error('❌ GÜVENLİK ENGELİ: Dry-run betiği yalnızca yerel Firestore Emulator üzerinde çalıştırılabilir.');
    process.exit(1);
  }

  const app = initializeApp(
    {
      apiKey: 'demo-dry-run-key',
      projectId: process.env.GCLOUD_PROJECT || 'demo-vardiya112',
    },
    'stage5-dry-run-cli'
  );
  const emulatorDb = getFirestore(app);
  connectFirestoreEmulator(emulatorDb, host, port);

  runStage5MigrationDryRun(emulatorDb)
    .then(async (report) => {
      console.log(JSON.stringify(report, null, 2));
      await deleteApp(app);
    })
    .catch(async (err) => {
      console.error('Dry-run analizi başarısız:', err);
      await deleteApp(app);
      process.exit(1);
    });
}
