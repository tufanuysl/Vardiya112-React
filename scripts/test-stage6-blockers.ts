/**
 * VARDİYA 112 – AŞAMA 6.1: CANLIYA GEÇİŞ BLOKAJLARI DOĞRULAMA TEST PAKETİ
 *
 * Runs against REAL Firebase Firestore Emulator (127.0.0.1:8080) and Storage Emulator (127.0.0.1:9199).
 * Verifies all 7 Stage 6 blockers end-to-end with positive and negative security tests.
 * NEVER touches live production Firebase.
 */
import { testRules } from './lib-test-rules';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  initializeTestEnvironment,
  assertFails,
  assertSucceeds,
  RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  Firestore,
} from 'firebase/firestore';
import { ref, uploadBytes, FirebaseStorage } from 'firebase/storage';
import {
  advanceUnitLeaveRequestStageInCloud,
  migrateTransferredPersonnelRecordsInCloud,
  rejectOrDeleteUnitLeaveRequestInCloud,
  setServiceRuntimeTestContext,
  submitUnitLeaveRequestToCloud,
  subscribeToActiveUnit,
} from '../src/services/institutionUnitService';
import {
  exportFullFirestoreBackup,
  importFullFirestoreBackup,
  parseVardiyaBackupJson,
} from '../src/services/firestoreMigrationService';
import { resolvePrivateAttachmentDownloadUrl } from '../src/services/privateAttachmentService';
import { canUserSignCurrentStage, getUserSupervisedGroupIndices } from '../src/utils/approvalWorkflow';
import { runStage5MigrationDryRun } from './stage5-migration-dry-run';
import type { AuthorizedAdminDoc, InstitutionUnitDoc, UnitLeaveRequestDoc } from '../src/types';

const PROJECT_ID = 'demo-vardiya112';
const SUPER_ADMIN_EMAIL = 'superadmin@vardiya112.test';
const UNIT_ID = 'kutahya-112-merkez';

interface TestResult {
  id: string;
  name: string;
  passed: boolean;
  error?: string;
}

const results: TestResult[] = [];

async function runCase(id: string, name: string, fn: () => Promise<void>) {
  try {
    await fn();
    results.push({ id, name, passed: true });
    console.log(`✅ [PASS] ${id}: ${name}`);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    results.push({ id, name, passed: false, error: msg });
    console.error(`❌ [FAIL] ${id}: ${name}\n   ↳ ${msg}`);
  }
}

function makeUnitDoc(): Record<string, unknown> {
  const now = Timestamp.now();
  return {
    name: 'Kütahya 112 Merkez',
    institutionType: 'CAGRI_ALICI',
    city: 'Kütahya',
    unitCode: 'KTH112',
    ownerUid: 'super-uid',
    ownerName: 'Süper Yönetici',
    adminUids: ['super-uid', 'inst-admin-uid'],
    numGroups: 4,
    is24HourSystem: false,
    dayStart: '09:00',
    dayEnd: '19:00',
    nightStart: '19:00',
    nightEnd: '09:00',
    shift24Start: '08:00',
    restHours: 48,
    dayRestHours: 48,
    nightRestHours: 48,
    shiftTransition: 'ALTERNATE',
    groupCycleMode: '112_CLASSIC',
    groupNames: ['1. Grup', '2. Grup', '3. Grup', '4. Grup'],
    groupMembers: [
      'Hasan Çelik (GS)\nAhmet Yılmaz\nAli Veli',
      'Fatma Öz (GS)\nMehmet Kaya\nZeynep Ak',
      'Murat Can (GS)',
      'Selin Su (GS)',
    ],
    refDate: '2026-11-01',
    refGroupIdx: 0,
    refType: 'GUNDUZ',
    announcement: '',
    createdAt: now,
    updatedAt: now,
  };
}

function makeAdminDoc(email: string, overrides: Record<string, unknown>): Record<string, unknown> {
  const now = Timestamp.now();
  return {
    email,
    name: 'Test Yönetici',
    institutionType: 'CAGRI_ALICI',
    unitCode: 'KTH112',
    city: 'Kütahya',
    hierarchyTier: 'INSTITUTION_ADMIN',
    adminRole: 'UNIT_SUPERVISOR',
    permissions: ['admin.panel.access', 'institution.view'],
    addedByEmail: SUPER_ADMIN_EMAIL,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

function makeUserProfile(
  uid: string,
  workerName: string,
  groupIdx: number,
  personKey: string
): Record<string, unknown> {
  const now = Timestamp.now();
  return {
    ownerUid: uid,
    activeUnitId: UNIT_ID,
    activeUnitCity: 'Kütahya',
    appRoleMode: 'personnel',
    workerName,
    personKey,
    personnelKey: personKey,
    myGroupIdx: groupIdx,
    groupIdx,
    verificationStatus: 'VERIFIED',
    kvkkAccepted: true,
    theme: 'dark',
    defaultStartTab: 'home',
    createdAt: now,
    updatedAt: now,
  };
}

async function seedBaseline(testEnv: RulesTestEnvironment) {
  await testEnv.clearFirestore();
  await testEnv.clearStorage();

  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    const adminDb = ctx.firestore();
    const now = Timestamp.now();

    await setDoc(doc(adminDb, 'units', UNIT_ID), makeUnitDoc());

    // Authorized Admins: Institution Admin (Bureau + Director), Group 0 GS, Group 1 GS
    await setDoc(
      doc(adminDb, 'authorizedAdmins', 'inst.admin@saglik.gov.tr'),
      makeAdminDoc('inst.admin@saglik.gov.tr', {
        name: 'Kurum Yöneticisi',
        hierarchyTier: 'INSTITUTION_ADMIN',
        adminRole: 'DIRECTOR',
        permissions: [
          'admin.panel.access',
          'institution.view',
          'institution.edit',
          'personnel.view',
          'personnel.create',
          'personnel.edit',
          'group.view',
          'group.edit',
          'shift.view',
          'shift.create',
          'shift.edit',
          'leave.view',
          'leave.approve_gs',
          'leave.approve_bureau',
          'leave.approve_director',
          'leave.approve',
          'report.view',
          'report.edit',
        ],
      })
    );

    await setDoc(
      doc(adminDb, 'authorizedAdmins', 'mudur@saglik.gov.tr'),
      makeAdminDoc('mudur@saglik.gov.tr', {
        name: 'Birim Müdürü',
        hierarchyTier: 'INSTITUTION_ADMIN',
        adminRole: 'DIRECTOR',
        permissions: [
          'admin.panel.access',
          'institution.view',
          'institution.edit',
          'personnel.view',
          'personnel.create',
          'personnel.edit',
          'group.view',
          'group.edit',
          'shift.view',
          'shift.create',
          'shift.edit',
          'leave.view',
          'leave.approve_gs',
          'leave.approve_bureau',
          'leave.approve_director',
          'leave.approve',
          'report.view',
          'report.edit',
        ],
      })
    );

    await setDoc(
      doc(adminDb, 'authorizedAdmins', 'gs.grup0@saglik.gov.tr'),
      makeAdminDoc('gs.grup0@saglik.gov.tr', {
        name: 'Hasan Çelik',
        hierarchyTier: 'GROUP_ADMIN',
        adminRole: 'GROUP_SUPERVISOR',
        assignedGroupIdx: 0,
        permissions: [
          'admin.panel.access',
          'institution.view',
          'personnel.view',
          'group.view',
          'shift.view',
          'leave.view',
          'leave.approve_gs',
          'report.view',
        ],
        assignments: [
          {
            id: 'assign_gs_0',
            tier: 'GROUP_ADMIN',
            adminRole: 'GROUP_SUPERVISOR',
            city: 'Kütahya',
            unitId: UNIT_ID,
            unitCode: 'KTH112',
            institutionType: 'CAGRI_ALICI',
            groupIdx: 0,
            assignedByEmail: SUPER_ADMIN_EMAIL,
            permissions: [
              'admin.panel.access',
              'institution.view',
              'personnel.view',
              'group.view',
              'shift.view',
              'leave.view',
              'leave.approve_gs',
              'report.view',
            ],
          },
        ],
      })
    );

    await setDoc(
      doc(adminDb, 'authorizedAdmins', 'gs.grup1@saglik.gov.tr'),
      makeAdminDoc('gs.grup1@saglik.gov.tr', {
        name: 'Fatma Öz',
        hierarchyTier: 'GROUP_ADMIN',
        adminRole: 'GROUP_SUPERVISOR',
        assignedGroupIdx: 1,
        permissions: [
          'admin.panel.access',
          'institution.view',
          'personnel.view',
          'group.view',
          'shift.view',
          'leave.view',
          'leave.approve_gs',
          'report.view',
        ],
        assignments: [
          {
            id: 'assign_gs_1',
            tier: 'GROUP_ADMIN',
            adminRole: 'GROUP_SUPERVISOR',
            city: 'Kütahya',
            unitId: UNIT_ID,
            unitCode: 'KTH112',
            institutionType: 'CAGRI_ALICI',
            groupIdx: 1,
            assignedByEmail: SUPER_ADMIN_EMAIL,
            permissions: [
              'admin.panel.access',
              'institution.view',
              'personnel.view',
              'group.view',
              'shift.view',
              'leave.view',
              'leave.approve_gs',
              'report.view',
            ],
          },
        ],
      })
    );

    await setDoc(
      doc(adminDb, 'authorizedAdmins', 'gs.grup2@saglik.gov.tr'),
      makeAdminDoc('gs.grup2@saglik.gov.tr', {
        name: 'Zehra Ak',
        hierarchyTier: 'GROUP_ADMIN',
        adminRole: 'GROUP_SUPERVISOR',
        assignedGroupIdx: 2,
        permissions: [
          'admin.panel.access',
          'institution.view',
          'personnel.view',
          'group.view',
          'shift.view',
          'leave.view',
          'leave.approve_gs',
          'report.view',
        ],
        assignments: [
          {
            id: 'assign_gs_2',
            tier: 'GROUP_ADMIN',
            adminRole: 'GROUP_SUPERVISOR',
            city: 'Kütahya',
            unitId: UNIT_ID,
            unitCode: 'KTH112',
            institutionType: 'CAGRI_ALICI',
            groupIdx: 2,
            assignedByEmail: SUPER_ADMIN_EMAIL,
            permissions: [
              'admin.panel.access',
              'institution.view',
              'personnel.view',
              'group.view',
              'shift.view',
              'leave.view',
              'leave.approve_gs',
              'report.view',
            ],
          },
        ],
      })
    );

    // User Profiles for verified unit membership
    await setDoc(doc(adminDb, 'userProfiles', 'worker-a'), makeUserProfile('worker-a', 'Ahmet Yılmaz', 0, 'ahmet_yilmaz'));
    await setDoc(doc(adminDb, 'userProfiles', 'worker-b'), makeUserProfile('worker-b', 'Mehmet Kaya', 1, 'mehmet_kaya'));
    await setDoc(doc(adminDb, 'userProfiles', 'worker-c'), makeUserProfile('worker-c', 'Ali Veli', 0, 'ali_veli'));
    // Fake GS user: has displayName 'Hasan Çelik' (matches group 0 index 0 name) but NO authorizedAdmins record!
    await setDoc(doc(adminDb, 'userProfiles', 'fake-gs-uid'), makeUserProfile('fake-gs-uid', 'Hasan Çelik', 0, 'hasan_celik'));

    // Profile Locks (verified ownerUid bindings)
    await setDoc(doc(adminDb, 'units', UNIT_ID, 'profileLocks', 'ahmet_yilmaz'), {
      unitId: UNIT_ID,
      personKey: 'ahmet_yilmaz',
      personnelKey: 'ahmet_yilmaz',
      personName: 'Ahmet Yılmaz',
      groupIdx: 0,
      ownerUid: 'worker-a',
      ownerDisplayLabel: 'Ahmet Yılmaz',
      verificationStatus: 'VERIFIED',
      createdAt: now,
      updatedAt: now,
    });
    await setDoc(doc(adminDb, 'units', UNIT_ID, 'profileLocks', 'mehmet_kaya'), {
      unitId: UNIT_ID,
      personKey: 'mehmet_kaya',
      personnelKey: 'mehmet_kaya',
      personName: 'Mehmet Kaya',
      groupIdx: 1,
      ownerUid: 'worker-b',
      ownerDisplayLabel: 'Mehmet Kaya',
      verificationStatus: 'VERIFIED',
      createdAt: now,
      updatedAt: now,
    });
    await setDoc(doc(adminDb, 'units', UNIT_ID, 'profileLocks', 'ali_veli'), {
      unitId: UNIT_ID,
      personKey: 'ali_veli',
      personnelKey: 'ali_veli',
      personName: 'Ali Veli',
      groupIdx: 0,
      ownerUid: 'worker-c',
      ownerDisplayLabel: 'Ali Veli',
      verificationStatus: 'VERIFIED',
      createdAt: now,
      updatedAt: now,
    });
    await setDoc(doc(adminDb, 'units', UNIT_ID, 'profileLocks', 'hasan_celik'), {
      unitId: UNIT_ID,
      personKey: 'hasan_celik',
      personnelKey: 'hasan_celik',
      personName: 'Hasan Çelik',
      groupIdx: 0,
      ownerUid: 'fake-gs-uid',
      ownerDisplayLabel: 'Hasan Çelik',
      verificationStatus: 'VERIFIED',
      createdAt: now,
      updatedAt: now,
    });

    // Seed Worker A records across all 4 collections for transfer & backup tests
    await setDoc(doc(adminDb, 'units', UNIT_ID, 'personnelDirectory', 'ahmet_yilmaz'), {
      unitId: UNIT_ID,
      city: 'Kütahya',
      unitCode: 'KTH112',
      personKey: 'ahmet_yilmaz',
      personName: 'Ahmet Yılmaz',
      groupIdx: 0,
      ownerUid: 'worker-a',
      title: 'Paramedik',
      phone: '05551112233',
      email: 'ahmet@saglik.gov.tr',
      employeeCode: 'KTH-001',
      privateNotes: 'Özel idari not',
      isGroupSupervisor: false,
      createdByUid: 'super-uid',
      createdAt: now,
      updatedAt: now,
    });

    await setDoc(doc(adminDb, 'units', UNIT_ID, 'rosterNotes', 'note-a-1'), {
      unitId: UNIT_ID,
      date: '2026-12-10',
      type: 'İzin / Rapor',
      personName: 'Ahmet Yılmaz',
      groupIdx: 0,
      swapWithPerson: '',
      swapTargetDate: '',
      swapShiftType: 'GUNDUZ',
      desc: 'Raporlu',
      ownerUid: 'worker-a',
      hasPrivateDetail: true,
      authorUid: 'super-uid',
      createdAt: now,
      updatedAt: now,
    });

    await setDoc(doc(adminDb, 'units', UNIT_ID, 'rosterNoteDetails', 'note-a-1'), {
      noteId: 'note-a-1',
      unitId: UNIT_ID,
      city: 'Kütahya',
      unitCode: 'KTH112',
      groupIdx: 0,
      ownerUid: 'worker-a',
      personKey: 'ahmet_yilmaz',
      personName: 'Ahmet Yılmaz',
      recordType: 'İzin / Rapor',
      date: '2026-12-10',
      privateDesc: 'Hastane kontrolü gizli mazeret',
      attachmentStoragePath: `units/${UNIT_ID}/groups/0/users/worker-a/rec-s6/rapor.png`,
      attachmentName: 'rapor.png',
      attachmentType: 'image/png',
      attachmentDataUrl: '',
      authorUid: 'super-uid',
      createdAt: now,
      updatedAt: now,
    });

    await setDoc(doc(adminDb, 'units', UNIT_ID, 'leaveRequests', 'req-a-transfer'), {
      unitId: UNIT_ID,
      startDate: '2026-12-15',
      endDate: '2026-12-16',
      type: 'İzin / Rapor',
      personName: 'Ahmet Yılmaz',
      groupIdx: 0,
      swapWithPerson: '',
      swapTargetDate: '',
      swapShiftType: 'GUNDUZ',
      desc: 'Yıllık izin',
      status: 'PENDING_GS',
      requesterUid: 'worker-a',
      createdAt: now,
      updatedAt: now,
    });
  });
}

async function main() {
  const testEnv = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: {
      rules: testRules(),
      host: '127.0.0.1',
      port: 8080,
    },
    storage: {
      rules: testRules('storage.rules'),
      host: '127.0.0.1',
      port: 9199,
    },
  });

  await seedBaseline(testEnv);

  const unauthDb = testEnv.unauthenticatedContext().firestore() as unknown as Firestore;
  const workerACtx = testEnv.authenticatedContext('worker-a', { email: 'ahmet@saglik.gov.tr', email_verified: true });
  const workerBCtx = testEnv.authenticatedContext('worker-b', { email: 'mehmet@saglik.gov.tr', email_verified: true });
  const workerCCtx = testEnv.authenticatedContext('worker-c', { email: 'ali@saglik.gov.tr', email_verified: true });
  const fakeGsCtx = testEnv.authenticatedContext('fake-gs-uid', { email: 'fake.gs@saglik.gov.tr', email_verified: true });
  const gs0Ctx = testEnv.authenticatedContext('gs0-uid', { email: 'gs.grup0@saglik.gov.tr', email_verified: true });
  const gs1Ctx = testEnv.authenticatedContext('gs1-uid', { email: 'gs.grup1@saglik.gov.tr', email_verified: true });
  const gs2Ctx = testEnv.authenticatedContext('gs2-uid', { email: 'gs.grup2@saglik.gov.tr', email_verified: true });
  const instCtx = testEnv.authenticatedContext('inst-admin-uid', { email: 'inst.admin@saglik.gov.tr', email_verified: true });
  const directorDb = testEnv
    .authenticatedContext('director-uid', { email: 'mudur@saglik.gov.tr', email_verified: true })
    .firestore() as unknown as Firestore;
  const superCtx = testEnv.authenticatedContext('super-uid', { email: SUPER_ADMIN_EMAIL, email_verified: true });

  const workerADb = workerACtx.firestore() as unknown as Firestore;
  const workerBDb = workerBCtx.firestore() as unknown as Firestore;
  const workerCDb = workerCCtx.firestore() as unknown as Firestore;
  const fakeGsDb = fakeGsCtx.firestore() as unknown as Firestore;
  const gs0Db = gs0Ctx.firestore() as unknown as Firestore;
  const gs1Db = gs1Ctx.firestore() as unknown as Firestore;
  const gs2Db = gs2Ctx.firestore() as unknown as Firestore;
  const instDb = instCtx.firestore() as unknown as Firestore;
  const superDb = superCtx.firestore() as unknown as Firestore;

  const unitObj: InstitutionUnitDoc = {
    id: UNIT_ID,
    ...(makeUnitDoc() as Omit<InstitutionUnitDoc, 'id'>),
  };

  let createdSwapReqId = '';

  // =========================================================================
  // S6-01: Becayiş PENDING_PARTNER Isolation & subscribeToActiveUnit
  // =========================================================================
  await runCase('S6-01', 'Becayiş PENDING_PARTNER talebini yalnızca doğrulanmış partnerUid (ve talep sahibi/yetkili) görebilir; yetkisiz personel göremez', async () => {
    setServiceRuntimeTestContext({ db: workerADb });
    createdSwapReqId = await submitUnitLeaveRequestToCloud({
      unitId: UNIT_ID,
      startDate: '2026-12-20',
      endDate: '2026-12-20',
      type: 'Nöbet Değişimi',
      personName: 'Ahmet Yılmaz',
      groupIdx: 0,
      swapWithPerson: 'Mehmet Kaya',
      swapTargetDate: '2026-12-22',
      swapShiftType: 'GUNDUZ',
      partnerGroupIdx: 1,
      desc: 'Ailevi mazeret becayişi',
      user: { uid: 'worker-a', email: 'ahmet@saglik.gov.tr', emailVerified: true, displayName: 'Ahmet Yılmaz' },
    });

    // Verify partnerUid was deterministically resolved from profileLocks/mehmet_kaya
    const createdSnap = await assertSucceeds(getDoc(doc(workerADb, 'units', UNIT_ID, 'leaveRequests', createdSwapReqId)));
    const createdData = createdSnap.data() as UnitLeaveRequestDoc;
    assert.equal(createdData.status, 'PENDING_PARTNER');
    assert.equal(createdData.partnerUid, 'worker-b');

    // Verified partner (worker-b) CAN get & query via partnerUid + PENDING_PARTNER
    await assertSucceeds(getDoc(doc(workerBDb, 'units', UNIT_ID, 'leaveRequests', createdSwapReqId)));
    const partnerQuerySnap = await assertSucceeds(
      getDocs(
        query(
          collection(workerBDb, 'units', UNIT_ID, 'leaveRequests'),
          where('unitId', '==', UNIT_ID),
          where('partnerUid', '==', 'worker-b'),
          where('status', '==', 'PENDING_PARTNER')
        )
      )
    );
    assert.equal(partnerQuerySnap.size, 1);

    // subscribeToActiveUnit delivers the PENDING_PARTNER swap to verified partner (worker-b)
    setServiceRuntimeTestContext({ db: workerBDb });
    const partnerReceived = await new Promise<UnitLeaveRequestDoc[]>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('subscribeToActiveUnit partner timeout')), 4000);
      const unsub = subscribeToActiveUnit(
        UNIT_ID,
        () => {},
        () => {},
        (reqs) => {
          if (reqs.some((r) => r.id === createdSwapReqId)) {
            clearTimeout(timer);
            unsub();
            resolve(reqs);
          }
        },
        undefined,
        undefined,
        {
          user: { uid: 'worker-b', email: 'mehmet@saglik.gov.tr', emailVerified: true, displayName: 'Mehmet Kaya' },
          myAdminDoc: null,
          isSuperAdmin: false,
        }
      );
    });
    assert.ok(partnerReceived.some((r) => r.id === createdSwapReqId));

    // Unauthorized same-unit worker-c CANNOT get or list the swap request!
    await assertFails(getDoc(doc(workerCDb, 'units', UNIT_ID, 'leaveRequests', createdSwapReqId)));
    await assertFails(
      getDocs(
        query(
          collection(workerCDb, 'units', UNIT_ID, 'leaveRequests'),
          where('unitId', '==', UNIT_ID),
          where('partnerUid', '==', 'worker-b'),
          where('status', '==', 'PENDING_PARTNER')
        )
      )
    );
    // Unauthenticated user CANNOT get or list!
    await assertFails(getDoc(doc(unauthDb, 'units', UNIT_ID, 'leaveRequests', createdSwapReqId)));
    await assertFails(
      getDocs(query(collection(unauthDb, 'units', UNIT_ID, 'leaveRequests'), where('unitId', '==', UNIT_ID)))
    );
  });

  // =========================================================================
  // S6-02: Becayiş PENDING_PARTNER Update & Anti-Spoofing
  // =========================================================================
  await runCase('S6-02', 'PENDING_PARTNER talebini yalnızca doğrulanmış partnerUid onaylayabilir; yetkisiz kullanıcı ve talep sahibi değiştiremez', async () => {
    const swapSnap = await getDoc(doc(superDb, 'units', UNIT_ID, 'leaveRequests', createdSwapReqId));
    const swapDoc: UnitLeaveRequestDoc = { id: createdSwapReqId, ...(swapSnap.data() as Omit<UnitLeaveRequestDoc, 'id'>) };

    // Unauthorized worker-c CANNOT approve via Rules OR Service
    await assertFails(
      updateDoc(doc(workerCDb, 'units', UNIT_ID, 'leaveRequests', createdSwapReqId), {
        status: 'PENDING_GS',
        updatedAt: serverTimestamp(),
      })
    );
    setServiceRuntimeTestContext({ db: workerCDb });
    await assert.rejects(
      () =>
        advanceUnitLeaveRequestStageInCloud({
          reqDoc: swapDoc,
          signerName: 'Mehmet Kaya', // name spoofing attempt!
          isAdminPortal: false,
          unit: unitObj,
          user: { uid: 'worker-c', email: 'ali@saglik.gov.tr', emailVerified: true, displayName: 'Ali Veli' },
        }),
      /yetkiniz bulunmuyor|partnerUid/i
    );
    await assert.rejects(
      () =>
        rejectOrDeleteUnitLeaveRequestInCloud(UNIT_ID, createdSwapReqId, 'Yetkisiz ret', '', 'Ali Veli', {
          unit: unitObj,
          user: { uid: 'worker-c', email: 'ali@saglik.gov.tr', emailVerified: true, displayName: 'Ali Veli' },
        }),
      /yetkiniz bulunmuyor|PERMISSION_DENIED/i
    );

    // Requester worker-a CANNOT self-approve
    await assertFails(
      updateDoc(doc(workerADb, 'units', UNIT_ID, 'leaveRequests', createdSwapReqId), {
        status: 'PENDING_GS',
        updatedAt: serverTimestamp(),
      })
    );

    // canUserSignCurrentStage blocks name-only spoofing when UID doesn't match partnerUid
    const spoofStageCheck = canUserSignCurrentStage({
      req: swapDoc,
      workerName: 'Mehmet Kaya',
      isAdminPortal: false,
      unit: unitObj,
      authUser: { uid: 'worker-c', email: 'ali@saglik.gov.tr', emailVerified: true },
    });
    assert.equal(spoofStageCheck.canSign, false);

    // Verified partner (worker-b) CAN sign PENDING_PARTNER -> PENDING_GS
    const partnerStageCheck = canUserSignCurrentStage({
      req: swapDoc,
      workerName: 'Mehmet Kaya',
      isAdminPortal: false,
      unit: unitObj,
      authUser: { uid: 'worker-b', email: 'mehmet@saglik.gov.tr', emailVerified: true },
    });
    assert.equal(partnerStageCheck.canSign, true);
    assert.equal(partnerStageCheck.personalNextStatus, 'PENDING_GS');

    setServiceRuntimeTestContext({ db: workerBDb });
    const res = await advanceUnitLeaveRequestStageInCloud({
      reqDoc: swapDoc,
      signerName: 'Mehmet Kaya',
      isAdminPortal: false,
      unit: unitObj,
      user: { uid: 'worker-b', email: 'mehmet@saglik.gov.tr', emailVerified: true, displayName: 'Mehmet Kaya' },
    });
    assert.equal(res.nextStatus, 'PENDING_GS');
  });

  // =========================================================================
  // S6-03: PENDING_GS Strict Permission Enforcement (No Name-Only Inference, No !hasAuthorizedAdminDoc Fallback)
  // =========================================================================
  await runCase('S6-03', 'PENDING_GS yalnızca ilgili grup ve doğrulanmış GS yetkisiyle görülebilir/onaylanabilir; isim eşleşmesiyle veya yetkisiz kullanıcıyla geçilemez', async () => {
    const liveSnap = await getDoc(doc(superDb, 'units', UNIT_ID, 'leaveRequests', createdSwapReqId));
    const gsReqDoc: UnitLeaveRequestDoc = { id: createdSwapReqId, ...(liveSnap.data() as Omit<UnitLeaveRequestDoc, 'id'>) };
    assert.equal(gsReqDoc.status, 'PENDING_GS');

    // 1. Name-only fake GS (displayName === 'Hasan Çelik', NO authorizedAdmins record):
    //    - getUserSupervisedGroupIndices MUST return [] (no name-only inference!)
    const fakeSupervised = getUserSupervisedGroupIndices('Hasan Çelik', null, unitObj, undefined, undefined, {
      authUser: { uid: 'fake-gs-uid', email: 'fake.gs@saglik.gov.tr', emailVerified: true },
    });
    assert.deepEqual(fakeSupervised, []);

    //    - canUserSignCurrentStage MUST return canSign: false
    const fakeStage = canUserSignCurrentStage({
      req: gsReqDoc,
      workerName: 'Hasan Çelik',
      myAdminDoc: null,
      isAdminPortal: false,
      unit: unitObj,
      authUser: { uid: 'fake-gs-uid', email: 'fake.gs@saglik.gov.tr', emailVerified: true },
    });
    assert.equal(fakeStage.canSign, false);

    //    - Firestore Rules MUST DENY get, list, AND update (proving !hasAuthorizedAdminDoc fallback is GONE!)
    await assertFails(getDoc(doc(fakeGsDb, 'units', UNIT_ID, 'leaveRequests', createdSwapReqId)));
    await assertFails(
      getDocs(
        query(
          collection(fakeGsDb, 'units', UNIT_ID, 'leaveRequests'),
          where('unitId', '==', UNIT_ID),
          where('groupIdx', '==', 0)
        )
      )
    );
    await assertFails(
      updateDoc(doc(fakeGsDb, 'units', UNIT_ID, 'leaveRequests', createdSwapReqId), {
        status: 'PENDING_BUREAU',
        updatedAt: serverTimestamp(),
      })
    );

    //    - Service MUST reject advanceUnitLeaveRequestStageInCloud
    setServiceRuntimeTestContext({ db: fakeGsDb });
    await assert.rejects(
      () =>
        advanceUnitLeaveRequestStageInCloud({
          reqDoc: gsReqDoc,
          signerName: 'Hasan Çelik',
          isAdminPortal: false,
          unit: unitObj,
          myAdminDoc: null,
          user: { uid: 'fake-gs-uid', email: 'fake.gs@saglik.gov.tr', emailVerified: true, displayName: 'Hasan Çelik' },
        }),
      /yetkiniz bulunmuyor/i
    );

    // 2. Takasın tarafı olmayan grubun sorumlusu (Grup 2) talebi göremez ve onaylayamaz
    await assertFails(getDoc(doc(gs2Db, 'units', UNIT_ID, 'leaveRequests', createdSwapReqId)));
    await assertFails(
      updateDoc(doc(gs2Db, 'units', UNIT_ID, 'leaveRequests', createdSwapReqId), {
        status: 'PENDING_BUREAU',
        updatedAt: serverTimestamp(),
      })
    );
    // Karşı tarafın sorumlusu (Grup 1) talebi görür ama öteki onayı atlayarak büroya geçiremez
    await assertSucceeds(getDoc(doc(gs1Db, 'units', UNIT_ID, 'leaveRequests', createdSwapReqId)));
    await assertFails(
      updateDoc(doc(gs1Db, 'units', UNIT_ID, 'leaveRequests', createdSwapReqId), {
        status: 'PENDING_BUREAU',
        updatedAt: serverTimestamp(),
      })
    );

    // 3. Verified Group 0 GS (authorizedAdmins + leave.approve_gs + groupIdx 0) CAN read & advance PENDING_GS -> PENDING_BUREAU
    await assertSucceeds(getDoc(doc(gs0Db, 'units', UNIT_ID, 'leaveRequests', createdSwapReqId)));
    const gs0AdminSnap = await getDoc(doc(gs0Db, 'authorizedAdmins', 'gs.grup0@saglik.gov.tr'));
    const gs0AdminDoc = gs0AdminSnap.data() as AuthorizedAdminDoc;

    setServiceRuntimeTestContext({ db: gs0Db });
    const gsRes = await advanceUnitLeaveRequestStageInCloud({
      reqDoc: gsReqDoc,
      signerName: 'Hasan Çelik',
      isAdminPortal: false,
      unit: unitObj,
      myAdminDoc: gs0AdminDoc,
      user: { uid: 'gs0-uid', email: 'gs.grup0@saglik.gov.tr', emailVerified: true, displayName: 'Hasan Çelik' },
    });
    assert.equal(gsRes.nextStatus, 'PENDING_GS', 'İki gruplu takas tek GS onayıyla ilerlememeli');

    const gs1AdminDoc = (await getDoc(doc(gs1Db, 'authorizedAdmins', 'gs.grup1@saglik.gov.tr'))).data() as AuthorizedAdminDoc;
    const secondSnap = await getDoc(doc(gs1Db, 'units', UNIT_ID, 'leaveRequests', createdSwapReqId));
    setServiceRuntimeTestContext({ db: gs1Db });
    const gs1Res = await advanceUnitLeaveRequestStageInCloud({
      reqDoc: { id: createdSwapReqId, ...(secondSnap.data() as Omit<UnitLeaveRequestDoc, 'id'>) },
      signerName: 'Fatma Öz',
      isAdminPortal: false,
      unit: unitObj,
      myAdminDoc: gs1AdminDoc,
      user: { uid: 'gs1-uid', email: 'gs.grup1@saglik.gov.tr', emailVerified: true, displayName: 'Fatma Öz' },
    });
    assert.equal(gs1Res.nextStatus, 'PENDING_BUREAU');

    // 4. Complete sequential order: PENDING_BUREAU -> PENDING_DIRECTOR -> APPROVED
    const instAdminSnap = await getDoc(doc(instDb, 'authorizedAdmins', 'inst.admin@saglik.gov.tr'));
    const instAdminDoc = instAdminSnap.data() as AuthorizedAdminDoc;
    setServiceRuntimeTestContext({ db: instDb });

    const bureauSnap = await getDoc(doc(instDb, 'units', UNIT_ID, 'leaveRequests', createdSwapReqId));
    const bureauRes = await advanceUnitLeaveRequestStageInCloud({
      reqDoc: { id: createdSwapReqId, ...(bureauSnap.data() as Omit<UnitLeaveRequestDoc, 'id'>) },
      signerName: 'Kurum Yöneticisi',
      isAdminPortal: true,
      unit: unitObj,
      myAdminDoc: instAdminDoc,
      user: { uid: 'inst-admin-uid', email: 'inst.admin@saglik.gov.tr', emailVerified: true },
    });
    assert.equal(bureauRes.nextStatus, 'PENDING_DIRECTOR');

    // Bağımsız onay: büro aşamasını imzalayan kişi son onayı da veremez, ikinci bir yetkili gerekir
    const dirSnap = await getDoc(doc(instDb, 'units', UNIT_ID, 'leaveRequests', createdSwapReqId));
    const dirReq: UnitLeaveRequestDoc = { id: createdSwapReqId, ...(dirSnap.data() as Omit<UnitLeaveRequestDoc, 'id'>) };
    await assert.rejects(
      () =>
        advanceUnitLeaveRequestStageInCloud({
          reqDoc: dirReq,
          signerName: 'Kurum Yöneticisi',
          isAdminPortal: true,
          unit: unitObj,
          myAdminDoc: instAdminDoc,
          user: { uid: 'inst-admin-uid', email: 'inst.admin@saglik.gov.tr', emailVerified: true },
        }),
      /Bağımsız onay/
    );
    const directorAdminDoc = (await getDoc(doc(directorDb, 'authorizedAdmins', 'mudur@saglik.gov.tr'))).data() as AuthorizedAdminDoc;
    setServiceRuntimeTestContext({ db: directorDb });
    const dirRes = await advanceUnitLeaveRequestStageInCloud({
      reqDoc: dirReq,
      signerName: 'Birim Müdürü',
      isAdminPortal: true,
      unit: unitObj,
      myAdminDoc: directorAdminDoc,
      user: { uid: 'director-uid', email: 'mudur@saglik.gov.tr', emailVerified: true },
    });
    assert.equal(dirRes.nextStatus, 'APPROVED');
  });

  // =========================================================================
  // S6-04: isValidUnitLeaveRequest Expression Budget & Anti-Spoofing
  // =========================================================================
  await runCase('S6-04', 'Firestore Rules leaveRequests create/update spoofing reddedilmeli ve 1000-ifade limiti aşılmamalı', async () => {
    // Spoof requesterUid as another user
    await assertFails(
      setDoc(doc(workerADb, 'units', UNIT_ID, 'leaveRequests', 'spoof-req-uid'), {
        unitId: UNIT_ID,
        startDate: '2026-12-25',
        endDate: '2026-12-25',
        type: 'İzin / Rapor',
        personName: 'Mehmet Kaya',
        groupIdx: 1,
        swapWithPerson: '',
        swapTargetDate: '',
        swapShiftType: 'GUNDUZ',
        desc: 'Spoof denemesi',
        status: 'PENDING_GS',
        requesterUid: 'worker-b',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );

    // Spoof self-swap (partnerUid == request.auth.uid)
    await assertFails(
      setDoc(doc(workerADb, 'units', UNIT_ID, 'leaveRequests', 'spoof-self-swap'), {
        unitId: UNIT_ID,
        startDate: '2026-12-25',
        endDate: '2026-12-25',
        type: 'Nöbet Değişimi',
        personName: 'Ahmet Yılmaz',
        groupIdx: 0,
        swapWithPerson: 'Ahmet Yılmaz',
        swapTargetDate: '2026-12-26',
        swapShiftType: 'GUNDUZ',
        desc: 'Kendiyle becayiş',
        status: 'PENDING_PARTNER',
        requesterUid: 'worker-a',
        partnerUid: 'worker-a',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );

    // Valid full create with applicant approval stamp + Storage path succeeds cleanly
    await assertSucceeds(
      setDoc(doc(workerADb, 'units', UNIT_ID, 'leaveRequests', 'valid-full-req'), {
        unitId: UNIT_ID,
        startDate: '2026-12-27',
        endDate: '2026-12-28',
        type: 'İzin / Rapor',
        personName: 'Ahmet Yılmaz',
        groupIdx: 0,
        swapWithPerson: '',
        swapTargetDate: '',
        swapShiftType: 'GUNDUZ',
        desc: 'Sağlık raporu',
        status: 'PENDING_GS',
        requesterUid: 'worker-a',
        verificationCode: 'V112-TEST-9999',
        attachmentName: 'rapor.png',
        attachmentType: 'image/png',
        attachmentStoragePath: `units/${UNIT_ID}/groups/0/users/worker-a/valid-full-req/rapor.png`,
        approvals: {
          applicant: {
            signedBy: 'Ahmet Yılmaz',
            signerUid: 'worker-a',
            roleLabel: 'Talep Eden Personel',
            signedAtIso: '2026-12-08T10:00:00.000Z',
            verificationCode: 'V112-TEST-9999',
            approved: true,
          },
        },
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
  });

  // =========================================================================
  // S6-05: Protected Storage Attachment Preview Resolution
  // =========================================================================
  await runCase('S6-05', 'Storage korumalı ek önizlemesi yetkili kullanıcıya URL döner, yetkisiz kullanıcıya güvenli null döner', async () => {
    const storagePath = `units/${UNIT_ID}/groups/0/users/worker-a/rec-s6/rapor.png`;
    const workerAStorage = workerACtx.storage() as unknown as FirebaseStorage;
    const gs0Storage = gs0Ctx.storage() as unknown as FirebaseStorage;
    const gs1Storage = gs1Ctx.storage() as unknown as FirebaseStorage;
    const workerCStorage = workerCCtx.storage() as unknown as FirebaseStorage;

    await assertSucceeds(
      uploadBytes(ref(workerAStorage, storagePath), new Uint8Array([0x89, 0x50, 0x4e, 0x47]), {
        contentType: 'image/png',
      })
    );

    const ownerUrl = await resolvePrivateAttachmentDownloadUrl(storagePath, workerAStorage);
    assert.ok(ownerUrl && ownerUrl.includes('127.0.0.1:9199'), 'Sahip kullanıcı Storage URL alabilmeli');

    const gs0Url = await resolvePrivateAttachmentDownloadUrl(storagePath, gs0Storage);
    assert.ok(gs0Url && gs0Url.includes('127.0.0.1:9199'), 'Grup 0 yöneticisi Storage URL alabilmeli');

    const unauthorizedWorkerUrl = await resolvePrivateAttachmentDownloadUrl(storagePath, workerCStorage);
    assert.equal(unauthorizedWorkerUrl, null, 'Yetkisiz personel null almalı');

    const crossGroupGsUrl = await resolvePrivateAttachmentDownloadUrl(storagePath, gs1Storage);
    assert.equal(crossGroupGsUrl, null, 'Farklı grup yöneticisi null almalı');
  });

  // =========================================================================
  // S6-06: Atomic 4-Collection Personnel Group Transfer Synchronization
  // =========================================================================
  await runCase('S6-06', 'Personel grup aktarımı 4 koleksiyonu (rosterNotes, rosterNoteDetails, personnelDirectory, leaveRequests) atomik günceller ve eski Grup 0 yöneticisinin erişimi anında kesilir', async () => {
    // Before transfer: Group 0 GS CAN read Ahmet's private docs; Group 1 GS CANNOT
    await assertSucceeds(getDoc(doc(gs0Db, 'units', UNIT_ID, 'personnelDirectory', 'ahmet_yilmaz')));
    await assertSucceeds(getDoc(doc(gs0Db, 'units', UNIT_ID, 'rosterNoteDetails', 'note-a-1')));
    await assertSucceeds(getDoc(doc(gs0Db, 'units', UNIT_ID, 'leaveRequests', 'req-a-transfer')));
    await assertFails(getDoc(doc(gs1Db, 'units', UNIT_ID, 'personnelDirectory', 'ahmet_yilmaz')));
    await assertFails(getDoc(doc(gs1Db, 'units', UNIT_ID, 'rosterNoteDetails', 'note-a-1')));

    // Group 0 GS CANNOT transfer Ahmet to Group 1 (no edit permission on Group 1!)
    const gs0AdminDoc = (await getDoc(doc(gs0Db, 'authorizedAdmins', 'gs.grup0@saglik.gov.tr'))).data() as AuthorizedAdminDoc;
    setServiceRuntimeTestContext({ db: gs0Db });
    await assert.rejects(
      () =>
        migrateTransferredPersonnelRecordsInCloud(
          UNIT_ID,
          [
            {
              personName: 'Ahmet Yılmaz',
              fromGroupIdx: 0,
              fromGroupName: '1. Grup',
              toGroupIdx: 1,
              toGroupName: '2. Grup',
            },
          ],
          {
            unit: unitObj,
            callerAdminDoc: gs0AdminDoc,
            user: { uid: 'gs0-uid', email: 'gs.grup0@saglik.gov.tr', emailVerified: true },
          }
        ),
      /yetki/i
    );

    // Institution Admin transfers Ahmet Yılmaz from Group 0 -> Group 1 atomically
    const instAdminDoc = (await getDoc(doc(instDb, 'authorizedAdmins', 'inst.admin@saglik.gov.tr'))).data() as AuthorizedAdminDoc;
    setServiceRuntimeTestContext({ db: instDb });
    const syncSummary = await migrateTransferredPersonnelRecordsInCloud(
      UNIT_ID,
      [
        {
          personName: 'Ahmet Yılmaz',
          fromGroupIdx: 0,
          fromGroupName: '1. Grup',
          toGroupIdx: 1,
          toGroupName: '2. Grup',
        },
      ],
      {
        unit: unitObj,
        callerAdminDoc: instAdminDoc,
        user: { uid: 'inst-admin-uid', email: 'inst.admin@saglik.gov.tr', emailVerified: true },
      }
    );

    assert.ok(syncSummary.rosterNotesUpdated >= 1, 'rosterNotes güncellenmeli');
    assert.ok(syncSummary.rosterNoteDetailsUpdated >= 1, 'rosterNoteDetails güncellenmeli');
    assert.equal(syncSummary.personnelDirectoryUpdated, 1, 'personnelDirectory güncellenmeli');
    assert.ok(syncSummary.leaveRequestsUpdated >= 1, 'leaveRequests güncellenmeli');
    assert.equal(syncSummary.totalBatchesCommitted, 1, 'Tek atomik batch ile işlenmeli');

    // Verify ALL 4 collections now have groupIdx === 1
    assert.equal((await getDoc(doc(superDb, 'units', UNIT_ID, 'rosterNotes', 'note-a-1'))).data()?.groupIdx, 1);
    assert.equal((await getDoc(doc(superDb, 'units', UNIT_ID, 'rosterNoteDetails', 'note-a-1'))).data()?.groupIdx, 1);
    assert.equal((await getDoc(doc(superDb, 'units', UNIT_ID, 'personnelDirectory', 'ahmet_yilmaz'))).data()?.groupIdx, 1);
    assert.equal((await getDoc(doc(superDb, 'units', UNIT_ID, 'leaveRequests', 'req-a-transfer'))).data()?.groupIdx, 1);

    // CRITICAL SECURITY CHECK: Old Group 0 GS IMMEDIATELY loses access; new Group 1 GS gains access!
    await assertFails(getDoc(doc(gs0Db, 'units', UNIT_ID, 'personnelDirectory', 'ahmet_yilmaz')));
    await assertFails(getDoc(doc(gs0Db, 'units', UNIT_ID, 'rosterNoteDetails', 'note-a-1')));
    await assertFails(getDoc(doc(gs0Db, 'units', UNIT_ID, 'leaveRequests', 'req-a-transfer')));

    await assertSucceeds(getDoc(doc(gs1Db, 'units', UNIT_ID, 'personnelDirectory', 'ahmet_yilmaz')));
    await assertSucceeds(getDoc(doc(gs1Db, 'units', UNIT_ID, 'rosterNoteDetails', 'note-a-1')));
    await assertSucceeds(getDoc(doc(gs1Db, 'units', UNIT_ID, 'leaveRequests', 'req-a-transfer')));
  });

  // =========================================================================
  // S6-07: Backup & Idempotent Privacy-Safe Restore (Schema v2 + Legacy v1 Sanitization)
  // =========================================================================
  await runCase('S6-07', 'Yedekleme ve geri yükleme tüm özel koleksiyonları kapsar, public rosterNotes içine attachmentDataUrl yazmaz ve idempotent çalışır', async () => {
    // Non-Super-Admin CANNOT export or import full backup
    await assert.rejects(
      () =>
        exportFullFirestoreBackup(undefined, {
          dbOverride: instDb,
          userOverride: { uid: 'inst-admin-uid', email: 'inst.admin@saglik.gov.tr', emailVerified: true },
        }),
      /Yetkisiz|Süper Yönetici/i
    );

    const superUser = { uid: 'super-uid', email: SUPER_ADMIN_EMAIL, emailVerified: true };
    const exported = await exportFullFirestoreBackup(undefined, {
      dbOverride: superDb,
      userOverride: superUser,
    });

    assert.equal(exported.schemaVersion, 2);
    assert.equal(exported.counts.units, 1);
    assert.ok((exported.counts.personnelDirectory || 0) >= 1, 'personnelDirectory yedeklenmeli');
    assert.ok((exported.counts.rosterNoteDetails || 0) >= 1, 'rosterNoteDetails yedeklenmeli');
    assert.ok((exported.counts.profileLocks || 0) >= 2, 'profileLocks yedeklenmeli');

    // Inject a legacy v1 sensitive rosterNote with inline attachmentDataUrl to prove restore NEVER writes it to public /rosterNotes!
    const parsed = parseVardiyaBackupJson(JSON.stringify(exported));
    parsed.collections.units[0].rosterNotes.push({
      id: 'legacy-v1-sensitive-note',
      data: {
        unitId: UNIT_ID,
        date: '2026-12-28',
        type: 'İzin / Rapor',
        personName: 'Ahmet Yılmaz',
        groupIdx: 1,
        swapWithPerson: '',
        swapTargetDate: '',
        swapShiftType: 'GUNDUZ',
        desc: 'Bel fıtığı hastane raporu',
        attachmentDataUrl: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAAB',
        attachmentName: 'gizli-rapor.png',
        attachmentType: 'image/png',
        ownerUid: 'worker-a',
      },
    });

    // Wipe Emulator DB completely and restore from backup!
    await testEnv.clearFirestore();
    const run1 = await importFullFirestoreBackup(parsed, undefined, {
      dbOverride: superDb,
      userOverride: superUser,
    });

    assert.equal(run1.warnings.length, 0, `İlk geri yüklemede uyarı olmamalı: ${run1.warnings.join('; ')}`);
    assert.equal(run1.units, 1);
    assert.ok(run1.personnelDirectory >= 1);
    assert.ok(run1.rosterNoteDetails >= 2);
    assert.equal(run1.legacySensitiveNotesSplit, 1);
    assert.ok(run1.profileLocks >= 2);

    // Check public /rosterNotes/legacy-v1-sensitive-note has ZERO attachmentDataUrl and sanitized desc
    const restoredPublicNote = (
      await getDoc(doc(superDb, 'units', UNIT_ID, 'rosterNotes', 'legacy-v1-sensitive-note'))
    ).data();
    assert.ok(restoredPublicNote, 'Public rosterNote oluşturulmalı');
    assert.equal('attachmentDataUrl' in restoredPublicNote!, false, 'Public rosterNotes içinde attachmentDataUrl OLMAMALI');
    assert.equal('attachmentStoragePath' in restoredPublicNote!, false, 'Public rosterNotes içinde attachmentStoragePath OLMAMALI');
    assert.equal(restoredPublicNote!.desc, 'İzinli');
    assert.equal(restoredPublicNote!.hasPrivateDetail, true);

    // Check sensitive legacy data was safely split into /rosterNoteDetails
    const splitPrivateDetail = (
      await getDoc(doc(superDb, 'units', UNIT_ID, 'rosterNoteDetails', 'legacy-v1-sensitive-note'))
    ).data();
    assert.equal(splitPrivateDetail?.privateDesc, 'Bel fıtığı hastane raporu');
    assert.equal(splitPrivateDetail?.attachmentName, 'gizli-rapor.png');

    // Check existing v2 attachmentStoragePath was preserved in rosterNoteDetails
    const preservedDetail = (
      await getDoc(doc(superDb, 'units', UNIT_ID, 'rosterNoteDetails', 'note-a-1'))
    ).data();
    assert.equal(
      preservedDetail?.attachmentStoragePath,
      `units/${UNIT_ID}/groups/0/users/worker-a/rec-s6/rapor.png`
    );

    // IDEMPOTENCY TEST: Run importFullFirestoreBackup a SECOND TIME on the already-restored database!
    const run2 = await importFullFirestoreBackup(parsed, undefined, {
      dbOverride: superDb,
      userOverride: superUser,
    });
    assert.equal(run2.warnings.length, 0, `İkinci (idempotent) geri yüklemede uyarı olmamalı: ${run2.warnings.join('; ')}`);
    assert.equal(run2.units, run1.units);
    assert.equal(run2.personnelDirectory, run1.personnelDirectory);
    assert.equal(run2.profileLocks, run1.profileLocks);
  });

  // =========================================================================
  // S6-08: Dry-Run SAFE_PUBLIC_ROSTER_LABELS Fix & Zero Mutation Verification
  // =========================================================================
  await runCase('S6-08', 'Dry-run aracı "İzin / Rapor" gibi temiz etiketleri yanlış hassas işaretlemez ve sıfır yazma/silme yapar', async () => {
    await testEnv.clearFirestore();
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const adminDb = ctx.firestore();
      const now = Timestamp.now();
      await setDoc(doc(adminDb, 'units', UNIT_ID), makeUnitDoc());
      await setDoc(doc(adminDb, 'units', UNIT_ID, 'rosterNotes', 'clean-izin-rapor'), {
        unitId: UNIT_ID,
        date: '2026-12-01',
        type: 'İzin / Rapor',
        personName: 'Ahmet Yılmaz',
        groupIdx: 0,
        swapWithPerson: '',
        swapTargetDate: '',
        swapShiftType: 'GUNDUZ',
        desc: 'İzin / Rapor',
        authorUid: 'super-uid',
        createdAt: now,
        updatedAt: now,
      });
      await setDoc(doc(adminDb, 'units', UNIT_ID, 'rosterNotes', 'clean-izinli'), {
        unitId: UNIT_ID,
        date: '2026-12-02',
        type: 'İzin / Rapor',
        personName: 'Mehmet Kaya',
        groupIdx: 1,
        swapWithPerson: '',
        swapTargetDate: '',
        swapShiftType: 'GUNDUZ',
        desc: 'İzinli',
        authorUid: 'super-uid',
        createdAt: now,
        updatedAt: now,
      });
      await setDoc(doc(adminDb, 'units', UNIT_ID, 'rosterNotes', 'sensitive-medical'), {
        unitId: UNIT_ID,
        date: '2026-12-03',
        type: 'İzin / Rapor',
        personName: 'Ali Veli',
        groupIdx: 0,
        swapWithPerson: '',
        swapTargetDate: '',
        swapShiftType: 'GUNDUZ',
        desc: 'Acil ameliyat sonrası 5 gün istirahat raporu',
        authorUid: 'super-uid',
        createdAt: now,
        updatedAt: now,
      });
    });

    const report = await runStage5MigrationDryRun(superDb);
    assert.equal(report.dryRunOnly, true);
    assert.equal(report.mutationsPerformed, 0);
    assert.equal(report.deletionsPerformed, 0);
    assert.equal(report.summary.rosterNotesScanned, 3);
    assert.equal(report.summary.rosterNotesAlreadyClean, 2, '"İzin / Rapor" ve "İzinli" ALREADY_CLEAN olmalı');
    assert.equal(report.summary.rosterNotesSensitiveTotal, 1, 'Sadece gerçek tıbbi mazeret hassas sayılmalı');

    const cleanCandidate = report.rosterNoteCandidates.find((c) => c.noteId === 'clean-izin-rapor');
    assert.equal(cleanCandidate?.action, 'ALREADY_CLEAN');
    assert.equal(cleanCandidate?.hasSensitiveDesc, false);

    // Confirm zero mutations in Firestore
    const stillSensitive = (await getDoc(doc(superDb, 'units', UNIT_ID, 'rosterNotes', 'sensitive-medical'))).data();
    assert.equal(stillSensitive?.desc, 'Acil ameliyat sonrası 5 gün istirahat raporu');
  });

  // =========================================================================
  // S6-09: Firebase Project & Composite Index Configuration Validation
  // =========================================================================
  await runCase('S6-09', 'firebase.json ve firestore.indexes.json yapılandırmaları eksiksiz ve tutarlı olmalı', async () => {
    // .firebaserc depoya alınmaz (.gitignore); yalnız bu bilgisayarda varsa doğru projeyi göstermeli.
    const rcPath = path.resolve(process.cwd(), '.firebaserc');
    if (fs.existsSync(rcPath)) assert.equal(JSON.parse(fs.readFileSync(rcPath, 'utf8'))?.projects?.default, 'vardiya112');

    const firebaseJson = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'firebase.json'), 'utf8'));
    assert.equal(firebaseJson?.firestore?.rules, 'firestore.rules');
    assert.equal(firebaseJson?.firestore?.indexes, 'firestore.indexes.json');

    const indexesJson = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'firestore.indexes.json'), 'utf8'));
    assert.ok(Array.isArray(indexesJson.indexes) && indexesJson.indexes.length >= 8);
    const hasPartnerIndex = indexesJson.indexes.some(
      (idx: { collectionGroup: string; fields: Array<{ fieldPath: string }> }) =>
        idx.collectionGroup === 'leaveRequests' &&
        idx.fields.map((f) => f.fieldPath).join(',') === 'unitId,partnerUid,status'
    );
    assert.ok(hasPartnerIndex, 'leaveRequests (unitId, partnerUid, status) bileşik indeksi mevcut olmalı');
  });

  setServiceRuntimeTestContext(null);
  await testEnv.cleanup();

  const passedCount = results.filter((r) => r.passed).length;
  const failedCount = results.length - passedCount;
  console.log(`\n📊 AŞAMA 6.1 TEST ÖZETİ: ${passedCount}/${results.length} BAŞARILI, ${failedCount} BAŞARISIZ`);
  if (failedCount > 0) {
    process.exit(1);
  }
  process.exit(0);
}

main().catch((err) => {
  console.error('❌ Beklenmeyen test hatası:', err);
  process.exit(1);
});
