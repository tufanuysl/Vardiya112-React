import { testRules } from './lib-test-rules';
import * as assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as path from 'node:path';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  collection,
  doc,
  Firestore,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  getVerifiedSelfPersonnelDirectoryRecordFromCloud,
  createPersonnelInvitationInCloud,
  linkPersonnelAccountInCloud,
  resolveUnitPersonnelRosterCompat,
  setServiceRuntimeTestContext,
  verifyPersonnelAccountLinkConsistencyInCloud,
} from '../src/services/institutionUnitService';
import { querySingleDayForGroup, runBuiltInTests } from '../src/shiftEngine';
import { DEFAULT_SETTINGS } from '../src/storage';
import { InstitutionUnitDoc } from '../src/types';
import { runStage5MigrationDryRun } from './stage5-migration-dry-run';

const UNIT_ID = 'kutahya-112-merkez';
const UNIT_CODE = 'KTH112';

function makeUnitDoc(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  const now = Timestamp.now();
  return {
    name: 'Kütahya 112 Merkez',
    institutionType: 'CAGRI_ALICI',
    city: 'Kütahya',
    unitCode: UNIT_CODE,
    ownerUid: 'super-uid',
    ownerName: 'Ana Yönetici',
    adminUids: ['super-uid'],
    numGroups: 4,
    is24HourSystem: true,
    dayStart: '09:00',
    dayEnd: '19:00',
    nightStart: '19:00',
    nightEnd: '09:00',
    shift24Start: '08:00',
    restHours: 72,
    dayRestHours: 24,
    nightRestHours: 48,
    shiftTransition: 'ALTERNATE',
    groupCycleMode: '112_CLASSIC',
    groupNames: ['1. Grup', '2. Grup', '3. Grup', '4. Grup'],
    // Note: "Ali Demir" appears in BOTH Group 1 and Group 3 to test Scenario 8 (duplicate/ambiguous name -> NEEDS_MANUAL_REVIEW)
    groupMembers: [
      'Ahmet Yılmaz, Mehmet Kaya, Zeynep Acar',
      'Ayşe Demir, Ali Demir',
      'Fatma Çelik, Hasan Polat',
      'Ali Şahin, Ali Demir',
    ],
    refDate: '2026-11-01',
    refGroupIdx: 0,
    refType: 'GUNDUZ',
    announcement: 'Genel nöbet duyurusu',
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

function makePersonnelDirectoryDoc(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  const now = Timestamp.now();
  return {
    unitId: UNIT_ID,
    city: 'Kütahya',
    unitCode: UNIT_CODE,
    personKey: 'ahmet_yilmaz',
    personName: 'Ahmet Yılmaz',
    groupIdx: 0,
    ownerUid: 'uid-ahmet',
    title: 'Paramedik',
    phone: '05551112233',
    email: 'ahmet@saglik.gov.tr',
    employeeCode: 'KTH-101',
    privateNotes: 'Özel personel sağlık notu',
    isGroupSupervisor: false,
    createdByUid: 'super-uid',
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

async function runStage64ASuite(): Promise<void> {
  const firestoreRules = testRules();

  const testEnv: RulesTestEnvironment = await initializeTestEnvironment({
    projectId: 'demo-vardiya112',
    firestore: {
      rules: firestoreRules,
      host: '127.0.0.1',
      port: 8080,
    },
  });

  await testEnv.clearFirestore();

  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    const adminDb = ctx.firestore();
    const now = Timestamp.now();

    // Kişinin hesabını kendisinin bağlaması, çizelgenin herkese açık olduğu düzende denenir.
    await setDoc(doc(adminDb, 'appConfig', 'access'), { approvedOnly: false, provinceOnly: false });
    await setDoc(doc(adminDb, 'units', UNIT_ID), makeUnitDoc());

    // Group 0 Supervisor admin doc
    await setDoc(doc(adminDb, 'authorizedAdmins', 'gs.grup0@saglik.gov.tr'), {
      email: 'gs.grup0@saglik.gov.tr',
      name: 'Grup 0 Sorumlusu',
      institutionType: 'CAGRI_ALICI',
      city: 'Kütahya',
      unitCode: UNIT_CODE,
      hierarchyTier: 'GROUP_ADMIN',
      adminRole: 'GROUP_SUPERVISOR',
      assignedGroupIdx: 0,
      permissions: [
        'admin.panel.access',
        'personnel.view',
        'personnel.edit',
        'shift.view',
        'leave.view',
        'leave.approve_gs',
        'report.view',
      ],
      addedByEmail: 'superadmin@vardiya112.test',
      createdAt: now,
      updatedAt: now,
    });

    // Seed personnelDirectory records for Group 0 (Ahmet, Mehmet) and Group 1 (Ayşe)
    await setDoc(
      doc(adminDb, 'units', UNIT_ID, 'personnelDirectory', 'ahmet_yilmaz'),
      makePersonnelDirectoryDoc({
        personKey: 'ahmet_yilmaz',
        personName: 'Ahmet Yılmaz',
        groupIdx: 0,
        ownerUid: 'uid-ahmet',
      })
    );
    await setDoc(
      doc(adminDb, 'units', UNIT_ID, 'personnelDirectory', 'mehmet_kaya'),
      makePersonnelDirectoryDoc({
        personKey: 'mehmet_kaya',
        personName: 'Mehmet Kaya',
        groupIdx: 0,
        ownerUid: 'uid-mehmet',
        phone: '05559998877',
        email: 'mehmet@saglik.gov.tr',
        employeeCode: 'KTH-102',
      })
    );
    await setDoc(
      doc(adminDb, 'units', UNIT_ID, 'personnelDirectory', 'ayse_demir'),
      makePersonnelDirectoryDoc({
        personKey: 'ayse_demir',
        personName: 'Ayşe Demir',
        groupIdx: 1,
        ownerUid: 'uid-ayse',
        phone: '05554443322',
        email: 'ayse@saglik.gov.tr',
        employeeCode: 'KTH-201',
      })
    );

    // Seed private rosterNoteDetails for Ahmet and Mehmet
    await setDoc(doc(adminDb, 'units', UNIT_ID, 'rosterNoteDetails', 'detail-ahmet-1'), {
      noteId: 'detail-ahmet-1',
      unitId: UNIT_ID,
      city: 'Kütahya',
      unitCode: UNIT_CODE,
      groupIdx: 0,
      ownerUid: 'uid-ahmet',
      personKey: 'ahmet_yilmaz',
      personName: 'Ahmet Yılmaz',
      recordType: 'İzin / Rapor',
      date: '2026-12-10',
      privateDesc: 'Ahmet Yılmaz özel sağlık raporu açıklaması',
      attachmentStoragePath: 'units/kutahya-112-merkez/groups/0/users/uid-ahmet/detail-ahmet-1/rapor.pdf',
      attachmentName: 'rapor.pdf',
      attachmentType: 'application/pdf',
      attachmentDataUrl: '',
      authorUid: 'super-uid',
      createdAt: now,
      updatedAt: now,
    });
    await setDoc(doc(adminDb, 'units', UNIT_ID, 'rosterNoteDetails', 'detail-mehmet-1'), {
      noteId: 'detail-mehmet-1',
      unitId: UNIT_ID,
      city: 'Kütahya',
      unitCode: UNIT_CODE,
      groupIdx: 0,
      ownerUid: 'uid-mehmet',
      personKey: 'mehmet_kaya',
      personName: 'Mehmet Kaya',
      recordType: 'İzin / Rapor',
      date: '2026-12-11',
      privateDesc: 'Mehmet Kaya özel sağlık raporu açıklaması',
      attachmentStoragePath: 'units/kutahya-112-merkez/groups/0/users/uid-mehmet/detail-mehmet-1/rapor.pdf',
      attachmentName: 'rapor.pdf',
      attachmentType: 'application/pdf',
      attachmentDataUrl: '',
      authorUid: 'super-uid',
      createdAt: now,
      updatedAt: now,
    });

    // Seed legacy rosterNotes & leaveRequests for dry-run tests (Scenarios 13, 14, 15, 16)
    await setDoc(doc(adminDb, 'units', UNIT_ID, 'rosterNotes', 'legacy-note-sensitive-1'), {
      unitId: UNIT_ID,
      date: '2026-11-18',
      type: 'İzin / Rapor',
      personName: 'Ahmet Yılmaz',
      groupIdx: 0,
      swapWithPerson: '',
      swapTargetDate: '',
      swapShiftType: 'GUNDUZ',
      desc: 'Özel tıbbi rapor mazeret metni',
      authorUid: 'super-uid',
      attachmentName: 'rapor.jpg',
      attachmentType: 'image/jpeg',
      attachmentDataUrl: 'data:image/jpeg;base64,SENSITIVE_BASE64',
      createdAt: now,
      updatedAt: now,
    });
    await setDoc(doc(adminDb, 'units', UNIT_ID, 'rosterNotes', 'legacy-note-unmatched-1'), {
      unitId: UNIT_ID,
      date: '2026-11-19',
      type: 'İzin / Rapor',
      personName: 'Fatma Çelik',
      groupIdx: 2,
      swapWithPerson: '',
      swapTargetDate: '',
      swapShiftType: 'GUNDUZ',
      desc: 'Eşleşmemiş personel özel mazereti',
      authorUid: 'super-uid',
      attachmentName: 'fatma-rapor.pdf',
      attachmentType: 'application/pdf',
      attachmentDataUrl: 'data:application/pdf;base64,UNMATCHED_BASE64',
      createdAt: now,
      updatedAt: now,
    });

    await setDoc(doc(adminDb, 'units', UNIT_ID, 'leaveRequests', 'legacy-leave-missing-uid'), {
      unitId: UNIT_ID,
      startDate: '2026-11-20',
      endDate: '2026-11-21',
      type: 'İzin / Rapor',
      personName: 'Fatma Çelik',
      groupIdx: 2,
      swapWithPerson: '',
      swapTargetDate: '',
      swapShiftType: 'GUNDUZ',
      desc: 'Eski requesterUid eksik izin talebi',
      status: 'APPROVED',
      createdAt: now,
      updatedAt: now,
    });
  });

  const unauthDb = testEnv.unauthenticatedContext().firestore() as unknown as Firestore;
  const unverifiedDb = testEnv
    .authenticatedContext('uid-unverified', { email: 'unverified@saglik.gov.tr', email_verified: false })
    .firestore() as unknown as Firestore;
  const ahmetDb = testEnv
    .authenticatedContext('uid-ahmet', { email: 'ahmet@saglik.gov.tr', email_verified: true })
    .firestore() as unknown as Firestore;
  const mehmetDb = testEnv
    .authenticatedContext('uid-mehmet', { email: 'mehmet@saglik.gov.tr', email_verified: true })
    .firestore() as unknown as Firestore;
  const attackerDb = testEnv
    .authenticatedContext('uid-attacker', { email: 'attacker@saglik.gov.tr', email_verified: true })
    .firestore() as unknown as Firestore;
  const gs0Db = testEnv
    .authenticatedContext('uid-gs0', { email: 'gs.grup0@saglik.gov.tr', email_verified: true })
    .firestore() as unknown as Firestore;
  const superDb = testEnv
    .authenticatedContext('super-uid', { email: 'superadmin@vardiya112.test', email_verified: true })
    .firestore() as unknown as Firestore;

  let passed = 0;
  const runScenario = async (num: number, title: string, fn: () => Promise<void>) => {
    await fn();
    passed += 1;
    console.log(`  ✅ [S64A-${String(num).padStart(2, '0')}] ${title}`);
  };

  console.log('\n🧪 VARDİYA 112 – AŞAMA 6.4A: PERSONEL HESAP EŞLEŞTİRME & VERİ GEÇİŞ EMULATOR TESTLERİ (18 SENARYO)');

  // 1. Doğrulanmış kullanıcı kendi personel kaydını başarıyla kilitleyebilmeli.
  await runScenario(1, 'Doğrulanmış kullanıcı kendi personel kaydını atomik transaction ile başarıyla kilitleyebilmeli', async () => {
    setServiceRuntimeTestContext({
      db: ahmetDb,
      user: { uid: 'uid-ahmet', email: 'ahmet@saglik.gov.tr', emailVerified: true },
    });

    const res = await linkPersonnelAccountInCloud({
      unitId: UNIT_ID,
      unitCode: UNIT_CODE,
      groupIdx: 0,
      personName: 'Ahmet Yılmaz',
    });

    assert.equal(res.status, 'VERIFIED');
    assert.equal(res.ownerUid, 'uid-ahmet');
    assert.equal(res.personnelKey, 'ahmet_yilmaz');
    assert.equal(res.unitCode, UNIT_CODE);
    assert.equal(res.groupIdx, 0);

    // Verify both documents exist and match in Firestore
    const lockSnap = await getDoc(doc(ahmetDb, 'units', UNIT_ID, 'profileLocks', 'ahmet_yilmaz'));
    const profSnap = await getDoc(doc(ahmetDb, 'userProfiles', 'uid-ahmet'));
    assert.equal(lockSnap.exists(), true);
    assert.equal(profSnap.exists(), true);
    assert.equal(lockSnap.data()?.ownerUid, 'uid-ahmet');
    assert.equal(lockSnap.data()?.unitCode, UNIT_CODE);
    assert.equal(lockSnap.data()?.personnelKey, 'ahmet_yilmaz');
    assert.equal(lockSnap.data()?.verificationStatus, 'VERIFIED');
    assert.equal(profSnap.data()?.ownerUid, 'uid-ahmet');
    assert.equal(profSnap.data()?.unitCode, UNIT_CODE);
    assert.equal(profSnap.data()?.personnelKey, 'ahmet_yilmaz');
    assert.equal(profSnap.data()?.verificationStatus, 'VERIFIED');

    // Also link Mehmet Kaya with uid-mehmet for subsequent peer-isolation tests
    setServiceRuntimeTestContext({
      db: mehmetDb,
      user: { uid: 'uid-mehmet', email: 'mehmet@saglik.gov.tr', emailVerified: true },
    });
    const resMehmet = await linkPersonnelAccountInCloud({
      unitId: UNIT_ID,
      unitCode: UNIT_CODE,
      groupIdx: 0,
      personName: 'Mehmet Kaya',
    });
    assert.equal(resMehmet.status, 'VERIFIED');
    setServiceRuntimeTestContext(null);
  });

  // 2. Kimliği doğrulanmamış kullanıcı eşleştirme yapamamalı.
  await runScenario(2, 'Kimliği doğrulanmamış veya emailVerified=false kullanıcı eşleştirme yapamamalı', async () => {
    // 2a. Unauthenticated service call
    setServiceRuntimeTestContext({ db: unauthDb, user: null });
    await assert.rejects(
      () =>
        linkPersonnelAccountInCloud({
          unitId: UNIT_ID,
          unitCode: UNIT_CODE,
          groupIdx: 2,
          personName: 'Fatma Çelik',
          user: null,
        }),
      /UNAUTHENTICATED/
    );

    // 2b. emailVerified=false service call
    setServiceRuntimeTestContext({
      db: unverifiedDb,
      user: { uid: 'uid-unverified', email: 'unverified@saglik.gov.tr', emailVerified: false },
    });
    await assert.rejects(
      () =>
        linkPersonnelAccountInCloud({
          unitId: UNIT_ID,
          unitCode: UNIT_CODE,
          groupIdx: 2,
          personName: 'Fatma Çelik',
        }),
      /UNAUTHENTICATED/
    );

    // 2c. Direct Firestore Rules rejection for unauthenticated and email_verified=false writes
    await assertFails(
      setDoc(doc(unauthDb, 'units', UNIT_ID, 'profileLocks', 'fatma_celik'), {
        unitId: UNIT_ID,
        unitCode: UNIT_CODE,
        personKey: 'fatma_celik',
        personnelKey: 'fatma_celik',
        personName: 'Fatma Çelik',
        groupIdx: 2,
        ownerUid: 'uid-anon',
        ownerDisplayLabel: 'Anon',
        verificationStatus: 'VERIFIED',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
    await assertFails(
      setDoc(doc(unverifiedDb, 'units', UNIT_ID, 'profileLocks', 'fatma_celik'), {
        unitId: UNIT_ID,
        unitCode: UNIT_CODE,
        personKey: 'fatma_celik',
        personnelKey: 'fatma_celik',
        personName: 'Fatma Çelik',
        groupIdx: 2,
        ownerUid: 'uid-unverified',
        ownerDisplayLabel: 'Doğrulanmamış',
        verificationStatus: 'VERIFIED',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
    setServiceRuntimeTestContext(null);
  });

  // 3. Aynı personel kaydına ikinci UID bağlanma denemesi reddedilmeli.
  await runScenario(3, 'Aynı personel kaydına ikinci bir UID bağlanma denemesi hem serviste hem Rules katmanında reddedilmeli', async () => {
    setServiceRuntimeTestContext({
      db: attackerDb,
      user: { uid: 'uid-attacker', email: 'attacker@saglik.gov.tr', emailVerified: true },
    });
    await assert.rejects(
      () =>
        linkPersonnelAccountInCloud({
          unitId: UNIT_ID,
          unitCode: UNIT_CODE,
          groupIdx: 0,
          personName: 'Ahmet Yılmaz',
        }),
      /CONFLICT|INVITATION_REQUIRED/
    );

    // Direct Firestore rule overwrite attempt by uid-attacker on profileLocks/ahmet_yilmaz
    await assertFails(
      setDoc(doc(attackerDb, 'units', UNIT_ID, 'profileLocks', 'ahmet_yilmaz'), {
        unitId: UNIT_ID,
        unitCode: UNIT_CODE,
        personKey: 'ahmet_yilmaz',
        personnelKey: 'ahmet_yilmaz',
        personName: 'Ahmet Yılmaz',
        groupIdx: 0,
        ownerUid: 'uid-attacker',
        ownerDisplayLabel: 'Saldırgan',
        verificationStatus: 'VERIFIED',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
    setServiceRuntimeTestContext(null);
  });

  // 4. Aynı UID'nin ikinci personel kaydına bağlanma denemesi reddedilmeli.
  await runScenario(4, "Aynı UID'nin ikinci bir personel kaydına bağlanma denemesi hem serviste hem Rules katmanında reddedilmeli", async () => {
    setServiceRuntimeTestContext({
      db: ahmetDb,
      user: { uid: 'uid-ahmet', email: 'ahmet@saglik.gov.tr', emailVerified: true },
    });
    await assert.rejects(
      () =>
        linkPersonnelAccountInCloud({
          unitId: UNIT_ID,
          unitCode: UNIT_CODE,
          groupIdx: 0,
          personName: 'Zeynep Acar',
        }),
      /CONFLICT/
    );

    // Direct Firestore rule attempt by uid-ahmet (already linked to ahmet_yilmaz in userProfiles/uid-ahmet)
    // to create a second profileLock for zeynep_acar
    await assertFails(
      setDoc(doc(ahmetDb, 'units', UNIT_ID, 'profileLocks', 'zeynep_acar'), {
        unitId: UNIT_ID,
        unitCode: UNIT_CODE,
        personKey: 'zeynep_acar',
        personnelKey: 'zeynep_acar',
        personName: 'Zeynep Acar',
        groupIdx: 0,
        ownerUid: 'uid-ahmet',
        ownerDisplayLabel: 'Ahmet',
        verificationStatus: 'VERIFIED',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
    setServiceRuntimeTestContext(null);
  });

  // 5. Yanlış unitCode ile eşleştirme denemesi reddedilmeli.
  await runScenario(5, 'Yanlış unitCode ile eşleştirme denemesi hem serviste hem Rules katmanında reddedilmeli', async () => {
    setServiceRuntimeTestContext({
      db: attackerDb,
      user: { uid: 'uid-attacker', email: 'attacker@saglik.gov.tr', emailVerified: true },
    });
    await assert.rejects(
      () =>
        linkPersonnelAccountInCloud({
          unitId: UNIT_ID,
          unitCode: 'WRONG_CODE_999',
          groupIdx: 2,
          personName: 'Fatma Çelik',
        }),
      /UNIT_CODE_MISMATCH/
    );

    // Direct Firestore Rules check with wrong unitCode
    await assertFails(
      setDoc(doc(attackerDb, 'units', UNIT_ID, 'profileLocks', 'fatma_celik'), {
        unitId: UNIT_ID,
        unitCode: 'WRONG_CODE_999',
        personKey: 'fatma_celik',
        personnelKey: 'fatma_celik',
        personName: 'Fatma Çelik',
        groupIdx: 2,
        ownerUid: 'uid-attacker',
        ownerDisplayLabel: 'Doğrulanmış Google Hesabı',
        verificationStatus: 'VERIFIED',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
    setServiceRuntimeTestContext(null);
  });

  // 6. Yanlış groupIdx ile eşleştirme denemesi reddedilmeli.
  await runScenario(6, 'Yanlış groupIdx ile eşleştirme denemesi reddedilmeli', async () => {
    setServiceRuntimeTestContext({
      db: attackerDb,
      user: { uid: 'uid-attacker', email: 'attacker@saglik.gov.tr', emailVerified: true },
    });
    // Fatma Çelik is in groupIdx=2, trying with groupIdx=0 must fail
    await assert.rejects(
      () =>
        linkPersonnelAccountInCloud({
          unitId: UNIT_ID,
          unitCode: UNIT_CODE,
          groupIdx: 0,
          personName: 'Fatma Çelik',
        }),
      /GROUP_IDX_MISMATCH/
    );
    // Out-of-range groupIdx=7 (unit has numGroups=4) must fail both in service and Firestore Rules
    await assert.rejects(
      () =>
        linkPersonnelAccountInCloud({
          unitId: UNIT_ID,
          unitCode: UNIT_CODE,
          groupIdx: 7,
          personName: 'Fatma Çelik',
        }),
      /GROUP_IDX_MISMATCH/
    );
    await assertFails(
      setDoc(doc(attackerDb, 'units', UNIT_ID, 'profileLocks', 'fatma_celik'), {
        unitId: UNIT_ID,
        unitCode: UNIT_CODE,
        personKey: 'fatma_celik',
        personnelKey: 'fatma_celik',
        personName: 'Fatma Çelik',
        groupIdx: 7,
        ownerUid: 'uid-attacker',
        ownerDisplayLabel: 'Doğrulanmış Google Hesabı',
        verificationStatus: 'VERIFIED',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
    setServiceRuntimeTestContext(null);
  });

  // 7. İsim benzerliğiyle otomatik eşleştirme yapılmamalı.
  await runScenario(7, 'İsim benzerliğiyle veya kısmi isimle otomatik eşleştirme yapılmamalı', async () => {
    setServiceRuntimeTestContext({
      db: attackerDb,
      user: { uid: 'uid-attacker', email: 'attacker@saglik.gov.tr', emailVerified: true },
    });
    await assert.rejects(
      () =>
        linkPersonnelAccountInCloud({
          unitId: UNIT_ID,
          unitCode: UNIT_CODE,
          groupIdx: 2,
          personName: 'Fatma Ç.',
        }),
      /PERSONNEL_NOT_FOUND/
    );
    await assert.rejects(
      () =>
        linkPersonnelAccountInCloud({
          unitId: UNIT_ID,
          unitCode: UNIT_CODE,
          groupIdx: 2,
          personName: 'Fatma Çelikk',
        }),
      /PERSONNEL_NOT_FOUND/
    );
    await assert.rejects(
      () =>
        linkPersonnelAccountInCloud({
          unitId: UNIT_ID,
          unitCode: UNIT_CODE,
          groupIdx: 2,
          personName: 'Fatma',
          personnelKey: 'fatma_celik',
        }),
      /PERSONNEL_KEY_MISMATCH/
    );
    setServiceRuntimeTestContext(null);
  });

  // 8. Mükerrer veya belirsiz isimde eşleştirme NEEDS_MANUAL_REVIEW üretmeli.
  await runScenario(8, 'Mükerrer veya belirsiz isimde eşleştirme reddedilmeli ve NEEDS_MANUAL_REVIEW üretmeli', async () => {
    setServiceRuntimeTestContext({
      db: attackerDb,
      user: { uid: 'uid-attacker', email: 'attacker@saglik.gov.tr', emailVerified: true },
    });
    // "Ali Demir" exists in both groupIdx=1 and groupIdx=3
    await assert.rejects(
      () =>
        linkPersonnelAccountInCloud({
          unitId: UNIT_ID,
          unitCode: UNIT_CODE,
          groupIdx: 1,
          personName: 'Ali Demir',
        }),
      /NEEDS_MANUAL_REVIEW/
    );
    setServiceRuntimeTestContext(null);
  });

  // 9. Çakışan profileLocks ve userProfiles kayıtları özel erişimi engellemeli.
  await runScenario(9, 'Çakışan profileLocks ve userProfiles kayıtları özel veri erişimini hem Rules hem servis katmanında engellemeli', async () => {
    // Seed a conflicting user 'uid-conflict' whose profileLock says groupIdx=0 / personKey='hasan_polat'
    // while userProfiles/uid-conflict says groupIdx=2 / personnelKey='fatma_celik'
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const adminDb = ctx.firestore();
      const now = Timestamp.now();
      await setDoc(
        doc(adminDb, 'units', UNIT_ID, 'personnelDirectory', 'hasan_polat'),
        makePersonnelDirectoryDoc({
          personKey: 'hasan_polat',
          personName: 'Hasan Polat',
          groupIdx: 2,
          ownerUid: 'uid-conflict',
        })
      );
      await setDoc(doc(adminDb, 'units', UNIT_ID, 'profileLocks', 'hasan_polat'), {
        unitId: UNIT_ID,
        unitCode: UNIT_CODE,
        personKey: 'hasan_polat',
        personnelKey: 'hasan_polat',
        personName: 'Hasan Polat',
        groupIdx: 2,
        ownerUid: 'uid-conflict',
        ownerDisplayLabel: 'Hasan P.',
        verificationStatus: 'VERIFIED',
        createdAt: now,
        updatedAt: now,
      });
      await setDoc(doc(adminDb, 'userProfiles', 'uid-conflict'), {
        ownerUid: 'uid-conflict',
        activeUnitId: UNIT_ID,
        activeUnitCity: 'Kütahya',
        unitCode: UNIT_CODE,
        appRoleMode: 'personnel',
        workerName: 'Fatma Çelik',
        personKey: 'fatma_celik', // <-- MISMATCH with profileLocks/hasan_polat!
        personnelKey: 'fatma_celik',
        myGroupIdx: 2,
        groupIdx: 2,
        verificationStatus: 'VERIFIED',
        kvkkAccepted: true,
        theme: 'dark',
        defaultStartTab: 'home',
        createdAt: now,
        updatedAt: now,
      });
    });

    const conflictDb = testEnv
      .authenticatedContext('uid-conflict', { email: 'hasan@saglik.gov.tr', email_verified: true })
      .firestore() as unknown as Firestore;

    // Firestore Rules MUST deny getDoc on personnelDirectory/hasan_polat due to cross-collection conflict
    await assertFails(getDoc(doc(conflictDb, 'units', UNIT_ID, 'personnelDirectory', 'hasan_polat')));

    // Service consistency check MUST also report consistent=false, status='CONFLICT'
    setServiceRuntimeTestContext({
      db: conflictDb,
      user: { uid: 'uid-conflict', email: 'hasan@saglik.gov.tr', emailVerified: true },
    });
    const check = await verifyPersonnelAccountLinkConsistencyInCloud({
      unitId: UNIT_ID,
      unitCode: UNIT_CODE,
      personnelKey: 'hasan_polat',
    });
    assert.equal(check.consistent, false);
    assert.equal(check.status, 'CONFLICT');
    setServiceRuntimeTestContext(null);
  });

  // 10. Personel yalnızca kendi personnelDirectory kaydını okuyabilmeli.
  await runScenario(10, 'Doğrulanmış personel yalnızca kendi personnelDirectory ve rosterNoteDetails kaydını okuyabilmeli', async () => {
    await assertSucceeds(getDoc(doc(ahmetDb, 'units', UNIT_ID, 'personnelDirectory', 'ahmet_yilmaz')));
    await assertSucceeds(getDoc(doc(ahmetDb, 'units', UNIT_ID, 'rosterNoteDetails', 'detail-ahmet-1')));

    const unitSnap = await getDoc(doc(ahmetDb, 'units', UNIT_ID));
    const unitDoc = { ...(unitSnap.data() as Omit<InstitutionUnitDoc, 'id'>), id: UNIT_ID };

    setServiceRuntimeTestContext({
      db: ahmetDb,
      user: { uid: 'uid-ahmet', email: 'ahmet@saglik.gov.tr', emailVerified: true },
    });
    const myDir = await getVerifiedSelfPersonnelDirectoryRecordFromCloud({
      unit: unitDoc,
      personnelKey: 'ahmet_yilmaz',
    });
    assert.equal(myDir?.personName, 'Ahmet Yılmaz');
    assert.equal(myDir?.employeeCode, 'KTH-101');
    setServiceRuntimeTestContext(null);
  });

  // 11. Aynı gruptaki başka personel özel veriyi okuyamamalı.
  await runScenario(11, 'Aynı gruptaki (Group 0) başka personel (Mehmet Kaya) Ahmet Yılmazın özel verilerini okuyamamalı', async () => {
    await assertFails(getDoc(doc(mehmetDb, 'units', UNIT_ID, 'personnelDirectory', 'ahmet_yilmaz')));
    await assertFails(getDoc(doc(mehmetDb, 'units', UNIT_ID, 'rosterNoteDetails', 'detail-ahmet-1')));
    await assertFails(
      getDocs(query(collection(mehmetDb, 'units', UNIT_ID, 'personnelDirectory'), where('unitId', '==', UNIT_ID)))
    );
  });

  // 12. groupIdx kapsamı doğrulanan grup yöneticisi kendi grubunu okuyabilmeli, başka grubu okuyamamalı.
  await runScenario(12, 'Grup 0 yöneticisi yalnızca kendi grubunun (groupIdx=0) özel verisini okuyabilmeli, Grup 1 verisini okuyamamalı', async () => {
    await assertSucceeds(getDoc(doc(gs0Db, 'units', UNIT_ID, 'personnelDirectory', 'ahmet_yilmaz')));
    await assertSucceeds(getDoc(doc(gs0Db, 'units', UNIT_ID, 'personnelDirectory', 'mehmet_kaya')));
    await assertSucceeds(
      getDocs(
        query(
          collection(gs0Db, 'units', UNIT_ID, 'personnelDirectory'),
          where('unitId', '==', UNIT_ID),
          where('groupIdx', '==', 0)
        )
      )
    );
    // Group 1 (Ayşe Demir) must be denied for Group 0 Admin
    await assertFails(getDoc(doc(gs0Db, 'units', UNIT_ID, 'personnelDirectory', 'ayse_demir')));
    await assertFails(
      getDocs(
        query(
          collection(gs0Db, 'units', UNIT_ID, 'personnelDirectory'),
          where('unitId', '==', UNIT_ID),
          where('groupIdx', '==', 1)
        )
      )
    );
  });

  // 13. requesterUid eksik leaveRequests kayıtları NEEDS_MANUAL_REVIEW olarak işaretlenmeli.
  await runScenario(13, 'requesterUid eksik leaveRequests kayıtları dry-run raporunda NEEDS_MANUAL_REVIEW olarak sınıflandırılmalı', async () => {
    const report = await runStage5MigrationDryRun(superDb);
    const missingUidLeave = report.leaveRequestCandidates.find(
      (c) => c.requestId === 'legacy-leave-missing-uid'
    );
    assert.ok(missingUidLeave, 'legacy-leave-missing-uid aday listesinde bulunmalı');
    assert.equal(missingUidLeave.requesterUidPresent, false);
    assert.equal(missingUidLeave.classification, 'NEEDS_MANUAL_REVIEW');
    assert.equal(missingUidLeave.needsReview, true);
  });

  // 14. Dry-run aracının hiçbir belge yazmadığı veya silmediği doğrulanmalı.
  await runScenario(14, 'Dry-run aracının hiçbir belge yazmadığı veya silmediği (0 yazma, 0 silme) doğrulanmalı', async () => {
    const beforeNotes = await getDocs(
      query(collection(superDb, 'units', UNIT_ID, 'rosterNotes'), where('unitId', '==', UNIT_ID))
    );
    const beforeDir = await getDocs(
      query(collection(superDb, 'units', UNIT_ID, 'personnelDirectory'), where('unitId', '==', UNIT_ID))
    );
    const beforeLocks = await getDocs(
      query(collection(superDb, 'units', UNIT_ID, 'profileLocks'), where('unitId', '==', UNIT_ID))
    );

    const report = await runStage5MigrationDryRun(superDb);
    assert.equal(report.dryRunOnly, true);
    assert.equal(report.mutationsPerformed, 0);
    assert.equal(report.deletionsPerformed, 0);

    const afterNotes = await getDocs(
      query(collection(superDb, 'units', UNIT_ID, 'rosterNotes'), where('unitId', '==', UNIT_ID))
    );
    const afterDir = await getDocs(
      query(collection(superDb, 'units', UNIT_ID, 'personnelDirectory'), where('unitId', '==', UNIT_ID))
    );
    const afterLocks = await getDocs(
      query(collection(superDb, 'units', UNIT_ID, 'profileLocks'), where('unitId', '==', UNIT_ID))
    );

    assert.equal(afterNotes.size, beforeNotes.size);
    assert.equal(afterDir.size, beforeDir.size);
    assert.equal(afterLocks.size, beforeLocks.size);
  });

  // 15. Aynı dry-run iki kez çalıştırıldığında aynı sonucu üretmeli.
  await runScenario(15, 'Aynı dry-run iki kez çalıştırıldığında deterministik olarak birebir aynı sonucu üretmeli', async () => {
    const run1 = await runStage5MigrationDryRun(superDb);
    const run2 = await runStage5MigrationDryRun(superDb);

    assert.deepEqual(run1.summary, run2.summary);
    assert.deepEqual(run1.collectionClassifications, run2.collectionClassifications);
    assert.deepEqual(run1.personnelCandidates, run2.personnelCandidates);
    assert.deepEqual(run1.profileLinkCandidates, run2.profileLinkCandidates);
    assert.deepEqual(run1.rosterNoteCandidates, run2.rosterNoteCandidates);
    assert.deepEqual(run1.leaveRequestCandidates, run2.leaveRequestCandidates);
  });

  // 16. attachmentDataUrl alanının public rosterNotes'a taşınmadığı doğrulanmalı.
  await runScenario(16, "attachmentDataUrl alanının public rosterNotes'a taşınmadığı ve yazılmasının engellendiği doğrulanmalı", async () => {
    const report = await runStage5MigrationDryRun(superDb);
    for (const candidate of report.rosterNoteCandidates) {
      assert.equal(
        candidate.proposedPublicAttachmentDataUrl,
        '',
        'Public rosterNotes için önerilen attachmentDataUrl her zaman boş string olmalıdır'
      );
    }

    // Firestore Rules MUST reject writing non-empty attachmentDataUrl to public /rosterNotes
    await assertFails(
      setDoc(doc(superDb, 'units', UNIT_ID, 'rosterNotes', 'forbidden-public-attachment'), {
        unitId: UNIT_ID,
        date: '2026-12-20',
        type: 'İzin / Rapor',
        personName: 'Ahmet Yılmaz',
        groupIdx: 0,
        swapWithPerson: '',
        swapTargetDate: '',
        swapShiftType: 'GUNDUZ',
        desc: 'İzinli',
        authorUid: 'super-uid',
        attachmentDataUrl: 'data:image/png;base64,FORBIDDEN',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
  });

  // 17. Genel vardiya tablosunun (shiftEngine) çalışmaya devam ettiği doğrulanmalı.
  await runScenario(17, 'Genel vardiya tablosunun (shiftEngine) ve personnelDirectory uyumluluk katmanının eksiksiz çalıştığı doğrulanmalı', async () => {
    const unitSnap = await getDoc(doc(ahmetDb, 'units', UNIT_ID));
    assert.equal(unitSnap.exists(), true);
    const unitDoc = { ...(unitSnap.data() as Omit<InstitutionUnitDoc, 'id'>), id: UNIT_ID };

    const dirDocsSnap = await getDocs(
      query(collection(gs0Db, 'units', UNIT_ID, 'personnelDirectory'), where('unitId', '==', UNIT_ID), where('groupIdx', '==', 0))
    );
    const dirDocs = dirDocsSnap.docs.map((d) => ({ ...(d.data() as any), id: d.id }));

    const compatRoster = resolveUnitPersonnelRosterCompat({
      unit: unitDoc,
      directoryDocs: dirDocs,
    });
    const ahmetEntry = compatRoster.find((r) => r.personnelKey === 'ahmet_yilmaz');
    const fatmaEntry = compatRoster.find((r) => r.personnelKey === 'fatma_celik');
    assert.equal(ahmetEntry?.source, 'personnelDirectory');
    assert.equal(fatmaEntry?.source, 'groupMembers_fallback');
    assert.equal('phone' in (ahmetEntry as any), false, 'Uyumluluk katmanı genel listeye özel telefon sızdırmamalı');

    // Verify shiftEngine calculation works without error
    const shiftResult = querySingleDayForGroup(
      '2026-11-01',
      0,
      {
        ...DEFAULT_SETTINGS,
        numGroups: unitDoc.numGroups,
        is24HourSystem: unitDoc.is24HourSystem,
        groupNames: unitDoc.groupNames,
        groupMembers: unitDoc.groupMembers,
      },
      [{ validFrom: '2026-11-01', myGroupIdx: 0, refDate: '2026-11-01', refType: 'GUNDUZ' }],
      []
    );
    assert.equal(shiftResult.isoDate, '2026-11-01');
    assert.equal(shiftResult.groupIdx, 0);
    assert.ok(shiftResult.dayShift !== null || shiftResult.nightShift !== null);
    const engineFailures = runBuiltInTests().filter((line) => line.includes('❌'));
    assert.equal(engineFailures.length, 0, 'shiftEngine built-in testleri 0 hata ile geçmeli');
  });

  // 18. Transaction yarıda kalırsa yarım kayıt oluşmamalı.
  await runScenario(18, 'Atomik eşleştirme transaction yarıda kalırsa ne profileLocks ne de userProfiles içinde yarım kayıt oluşmamalı', async () => {
    setServiceRuntimeTestContext({
      db: superDb,
      user: { uid: 'super-uid', email: 'superadmin@vardiya112.test', emailVerified: true },
    });
    const inv = await createPersonnelInvitationInCloud({
      unitId: UNIT_ID,
      unitCode: UNIT_CODE,
      groupIdx: 2,
      personName: 'Fatma Çelik',
      isSuperAdmin: true,
    });

    const txUserDb = testEnv
      .authenticatedContext('uid-fatma-tx', { email: 'fatma@saglik.gov.tr', email_verified: true })
      .firestore() as unknown as Firestore;

    setServiceRuntimeTestContext({
      db: txUserDb,
      user: { uid: 'uid-fatma-tx', email: 'fatma@saglik.gov.tr', emailVerified: true },
    });

    await assert.rejects(
      () =>
        linkPersonnelAccountInCloud({
          unitId: UNIT_ID,
          unitCode: UNIT_CODE,
          groupIdx: 2,
          personName: 'Fatma Çelik',
          invitationToken: inv.rawToken,
          simulateFailureAfterLockWrite: true,
        }),
      /TRANSACTION_ABORTED/
    );

    // Verify ZERO partial documents were persisted and invitation remained ACTIVE
    const lockAfterAbort = await getDoc(doc(superDb, 'units', UNIT_ID, 'profileLocks', 'fatma_celik'));
    const profAfterAbort = await getDoc(doc(superDb, 'userProfiles', 'uid-fatma-tx'));
    const invAfterAbort = await getDoc(doc(superDb, 'units', UNIT_ID, 'personnelInvitations', inv.tokenHash));
    assert.equal(lockAfterAbort.exists(), false, 'profileLocks/fatma_celik yarım kayıt olarak kalmamalı');
    assert.equal(profAfterAbort.exists(), false, 'userProfiles/uid-fatma-tx yarım kayıt olarak kalmamalı');
    assert.equal(invAfterAbort.data()?.status, 'ACTIVE', 'Davet yarıda kalan transaction sonrası ACTIVE kalmalı');

    setServiceRuntimeTestContext(null);
  });

  await testEnv.cleanup();
  console.log(`\n🎉 AŞAMA 6.4A TÜM 18 SENARYO BAŞARILI: ${passed}/18 PASS`);
  process.exit(0);
}

runStage64ASuite().catch((err) => {
  console.error('\n❌ AŞAMA 6.4A TEST HATASI:', err);
  process.exit(1);
});
