import { testRules } from './lib-test-rules';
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
import { deleteObject, getBytes, ref, uploadBytes } from 'firebase/storage';
import {
  addUnitRosterNoteToCloud,
  mergeRosterNotesWithPrivateDetails,
  setServiceRuntimeTestContext,
} from '../src/services/institutionUnitService';
import { InstitutionUnitDoc, UnitRosterNoteDoc } from '../src/types';
import { runStage5MigrationDryRun } from './stage5-migration-dry-run';

function assertEq<T>(actual: T, expected: T, label: string): void {
  if (actual !== expected) {
    throw new Error(`${label} — expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
  }
}

function makeUnitDoc(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  const now = Timestamp.now();
  return {
    name: 'Kütahya 112 Merkez',
    institutionType: 'CAGRI_ALICI',
    city: 'Kütahya',
    unitCode: 'KTH112',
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
    groupMembers: ['Ahmet Yılmaz, Mehmet Kaya', 'Ayşe Demir', 'Fatma Çelik', 'Ali Şahin'],
    refDate: '2026-11-01',
    refGroupIdx: 0,
    refType: 'GUNDUZ',
    announcement: 'Genel nöbet duyurusu',
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

function makeAdminDoc(email: string, overrides: Record<string, unknown> = {}): Record<string, unknown> {
  const now = Timestamp.now();
  return {
    email,
    name: 'Test Yönetici',
    institutionType: 'CAGRI_ALICI',
    unitCode: 'KTH112',
    addedByEmail: 'superadmin@vardiya112.test',
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

function makeUserProfile(
  uid: string,
  activeUnitId: string,
  myGroupIdx: number,
  workerName: string,
  personKey: string
) {
  const now = Timestamp.now();
  return {
    ownerUid: uid,
    activeUnitId,
    activeUnitCity: 'Kütahya',
    appRoleMode: 'personnel',
    workerName,
    personKey,
    personnelKey: personKey,
    myGroupIdx,
    groupIdx: myGroupIdx,
    verificationStatus: 'VERIFIED',
    kvkkAccepted: true,
    theme: 'light',
    defaultStartTab: 'home',
    createdAt: now,
    updatedAt: now,
  };
}

function makePersonnelDirectoryDoc(overrides: Record<string, unknown> = {}) {
  const now = Timestamp.now();
  return {
    unitId: 'kutahya-112-merkez',
    city: 'Kütahya',
    unitCode: 'KTH112',
    personKey: 'ahmet_yilmaz',
    personName: 'Ahmet Yılmaz',
    groupIdx: 0,
    ownerUid: 'worker-a',
    title: 'Paramedik',
    phone: '05551112233',
    email: 'ahmet@example.com',
    employeeCode: 'SICIL-101',
    privateNotes: 'Kronik rapor kaydı',
    isGroupSupervisor: false,
    createdByUid: 'inst-admin-uid',
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

function makePrivateDetailDoc(overrides: Record<string, unknown> = {}) {
  const now = Timestamp.now();
  return {
    noteId: 'note-priv-a',
    unitId: 'kutahya-112-merkez',
    city: 'Kütahya',
    unitCode: 'KTH112',
    groupIdx: 0,
    ownerUid: 'worker-a',
    personKey: 'ahmet_yilmaz',
    personName: 'Ahmet Yılmaz',
    recordType: 'İzin / Rapor',
    date: '2026-12-10',
    privateDesc: 'Sağlık kurulu raporu — özel tıbbi mazeret',
    attachmentStoragePath: 'units/kutahya-112-merkez/groups/0/users/worker-a/note-priv-a/rapor.pdf',
    attachmentName: 'rapor.pdf',
    attachmentType: 'application/pdf',
    attachmentDataUrl: '',
    authorUid: 'inst-admin-uid',
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

function makeLeaveRequestDoc(overrides: Record<string, unknown> = {}) {
  const now = Timestamp.now();
  return {
    unitId: 'kutahya-112-merkez',
    startDate: '2026-12-15',
    endDate: '2026-12-16',
    type: 'İzin / Rapor',
    personName: 'Ahmet Yılmaz',
    groupIdx: 0,
    swapWithPerson: '',
    swapTargetDate: '',
    swapShiftType: 'GUNDUZ',
    desc: 'Hastane kontrolü mazeret açıklaması',
    status: 'PENDING_BUREAU',
    requesterUid: 'worker-a',
    attachmentStoragePath: 'units/kutahya-112-merkez/groups/0/users/worker-a/leave-a/rapor.png',
    attachmentName: 'rapor.png',
    attachmentType: 'image/png',
    attachmentDataUrl: '',
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

async function runStage5PrivacySuite(): Promise<void> {
  const firestoreRules = testRules();
  const storageRules = testRules('storage.rules');

  const testEnv: RulesTestEnvironment = await initializeTestEnvironment({
    projectId: 'demo-vardiya112',
    firestore: {
      rules: firestoreRules,
      host: '127.0.0.1',
      port: 8080,
    },
    storage: {
      rules: storageRules,
      host: '127.0.0.1',
      port: 9199,
    },
  });

  await testEnv.clearFirestore();
  await testEnv.clearStorage();

  // Seed fixtures with security rules disabled
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    const adminDb = ctx.firestore();
    const adminStorage = ctx.storage();
    const now = Timestamp.now();

    // Units: Kütahya Merkez, Kütahya Tavşanlı, Bursa Merkez
    await setDoc(doc(adminDb, 'units', 'kutahya-112-merkez'), makeUnitDoc());
    await setDoc(
      doc(adminDb, 'units', 'kutahya-112-tavsanli'),
      makeUnitDoc({
        name: 'Kütahya 112 Tavşanlı',
        city: 'Kütahya',
        unitCode: 'KTH_TAVSANLI',
        groupMembers: ['Veli Ak', 'Canan Su', 'Kemal Öz', 'Deniz Er'],
      })
    );
    await setDoc(
      doc(adminDb, 'units', 'bursa-112-merkez'),
      makeUnitDoc({
        name: 'Bursa 112 Merkez',
        city: 'Bursa',
        unitCode: 'BRS112',
        groupMembers: ['Selim Koç', 'Ece Tan', 'Mert Ay', 'Seda Nur'],
      })
    );

    // Admins across Stage 1-4 hierarchy
    await setDoc(
      doc(adminDb, 'authorizedAdmins', 'il-kutahya@test.local'),
      makeAdminDoc('il-kutahya@test.local', {
        hierarchyTier: 'PROVINCE_ADMIN',
        city: 'Kütahya',
        unitCode: '',
        institutionType: 'ALL',
        adminRole: 'DIRECTOR',
        permissions: [
          'admin.panel.access',
          'personnel.view', 'personnel.create', 'personnel.edit', 'personnel.delete',
          'shift.view', 'shift.create', 'shift.edit', 'shift.delete',
          'leave.view', 'leave.edit', 'leave.delete', 'leave.approve', 'leave.approve_director',
          'report.view', 'report.create', 'report.edit', 'report.delete',
        ],
      })
    );
    await setDoc(
      doc(adminDb, 'authorizedAdmins', 'kurum-kth@test.local'),
      makeAdminDoc('kurum-kth@test.local', {
        hierarchyTier: 'INSTITUTION_ADMIN',
        city: 'Kütahya',
        unitCode: 'KTH112',
        institutionType: 'CAGRI_ALICI',
        adminRole: 'UNIT_SUPERVISOR',
        permissions: [
          'admin.panel.access',
          'personnel.view', 'personnel.create', 'personnel.edit', 'personnel.delete',
          'shift.view', 'shift.create', 'shift.edit', 'shift.delete',
          'leave.view', 'leave.edit', 'leave.approve_bureau',
          'report.view', 'report.create', 'report.edit', 'report.delete',
        ],
      })
    );
    await setDoc(
      doc(adminDb, 'authorizedAdmins', 'grup0-kth@test.local'),
      makeAdminDoc('grup0-kth@test.local', {
        hierarchyTier: 'GROUP_ADMIN',
        city: 'Kütahya',
        unitCode: 'KTH112',
        institutionType: 'CAGRI_ALICI',
        adminRole: 'GROUP_SUPERVISOR',
        assignedGroupIdx: 0,
        permissions: [
          'admin.panel.access',
          'personnel.view', 'personnel.edit',
          'shift.view', 'shift.create', 'shift.edit',
          'leave.view', 'leave.approve_gs',
          'report.view', 'report.create', 'report.edit',
        ],
      })
    );

    // Kurumda görevi olan ama rapor/izin yetkisi olmayan yönetici (yalnız personel listesi)
    await setDoc(
      doc(adminDb, 'authorizedAdmins', 'izinsiz-kth@test.local'),
      makeAdminDoc('izinsiz-kth@test.local', {
        hierarchyTier: 'INSTITUTION_ADMIN',
        city: 'Kütahya',
        unitCode: 'KTH112',
        institutionType: 'CAGRI_ALICI',
        adminRole: 'UNIT_SUPERVISOR',
        permissions: ['admin.panel.access', 'personnel.view'],
      })
    );

    // Beş görevli yöneticiler: aranan kurum en sonda. Kural işlem sınırına takılmadan karar vermeli.
    const filler = Array.from({ length: 4 }, (_, i) => ({
      id: `baska-${i}`, tier: 'INSTITUTION_ADMIN', adminRole: 'BUREAU_ADMIN', city: 'Kütahya', unitId: '', unitCode: `BSK${i}`,
      institutionType: 'CAGRI_ALICI', groupIdx: -1, permissions: ['report.view', 'shift.edit', 'shift.delete'], assignedByEmail: 'kok@test.local',
    }));
    for (const [email, permissions] of [
      ['bes-yetkili@test.local', ['report.view', 'shift.edit', 'shift.delete']],
      ['bes-izinsiz@test.local', ['personnel.view']],
    ] as const) {
      await setDoc(
        doc(adminDb, 'authorizedAdmins', email),
        makeAdminDoc(email, {
          hierarchyTier: 'INSTITUTION_ADMIN', city: 'Kütahya', unitCode: 'BSK0', institutionType: 'CAGRI_ALICI', adminRole: 'BUREAU_ADMIN',
          permissions: ['report.view'],
          assignments: [...filler, { ...filler[0], id: 'son', unitCode: 'KTH112', permissions: [...permissions] }],
        })
      );
    }

    // User cloud profiles
    await setDoc(doc(adminDb, 'userProfiles', 'worker-a'), makeUserProfile('worker-a', 'kutahya-112-merkez', 0, 'Ahmet Yılmaz', 'ahmet_yilmaz'));
    await setDoc(doc(adminDb, 'userProfiles', 'worker-b'), makeUserProfile('worker-b', 'kutahya-112-merkez', 0, 'Mehmet Kaya', 'mehmet_kaya'));
    await setDoc(doc(adminDb, 'userProfiles', 'worker-g1'), makeUserProfile('worker-g1', 'kutahya-112-merkez', 1, 'Ayşe Demir', 'ayse_demir'));

    // Verified profileLocks
    await setDoc(doc(adminDb, 'units', 'kutahya-112-merkez', 'profileLocks', 'ahmet_yilmaz'), {
      unitId: 'kutahya-112-merkez',
      personKey: 'ahmet_yilmaz',
      personnelKey: 'ahmet_yilmaz',
      personName: 'Ahmet Yılmaz',
      groupIdx: 0,
      ownerUid: 'worker-a',
      ownerDisplayLabel: 'Ahmet Y.',
      verificationStatus: 'VERIFIED',
      createdAt: now,
      updatedAt: now,
    });
    await setDoc(doc(adminDb, 'units', 'kutahya-112-merkez', 'profileLocks', 'mehmet_kaya'), {
      unitId: 'kutahya-112-merkez',
      personKey: 'mehmet_kaya',
      personnelKey: 'mehmet_kaya',
      personName: 'Mehmet Kaya',
      groupIdx: 0,
      ownerUid: 'worker-b',
      ownerDisplayLabel: 'Mehmet K.',
      verificationStatus: 'VERIFIED',
      createdAt: now,
      updatedAt: now,
    });
    await setDoc(doc(adminDb, 'units', 'kutahya-112-merkez', 'profileLocks', 'ayse_demir'), {
      unitId: 'kutahya-112-merkez',
      personKey: 'ayse_demir',
      personnelKey: 'ayse_demir',
      personName: 'Ayşe Demir',
      groupIdx: 1,
      ownerUid: 'worker-g1',
      ownerDisplayLabel: 'Ayşe D.',
      verificationStatus: 'VERIFIED',
      createdAt: now,
      updatedAt: now,
    });

    // Public sanitized rosterNote
    await setDoc(doc(adminDb, 'units', 'kutahya-112-merkez', 'rosterNotes', 'note-public-1'), {
      unitId: 'kutahya-112-merkez',
      date: '2026-12-10',
      type: 'İzin / Rapor',
      personName: 'Ahmet Yılmaz',
      groupIdx: 0,
      swapWithPerson: '',
      swapTargetDate: '',
      swapShiftType: 'GUNDUZ',
      desc: 'İzin / Rapor',
      authorUid: 'inst-admin-uid',
      ownerUid: 'worker-a',
      hasPrivateDetail: true,
      createdAt: now,
      updatedAt: now,
    });

    // Private personnelDirectory records across groups & units
    await setDoc(
      doc(adminDb, 'units', 'kutahya-112-merkez', 'personnelDirectory', 'ahmet_yilmaz'),
      makePersonnelDirectoryDoc()
    );
    await setDoc(
      doc(adminDb, 'units', 'kutahya-112-merkez', 'personnelDirectory', 'mehmet_kaya'),
      makePersonnelDirectoryDoc({
        personKey: 'mehmet_kaya',
        personName: 'Mehmet Kaya',
        groupIdx: 0,
        ownerUid: 'worker-b',
        phone: '05559998877',
        email: 'mehmet@example.com',
        employeeCode: 'SICIL-102',
      })
    );
    await setDoc(
      doc(adminDb, 'units', 'kutahya-112-merkez', 'personnelDirectory', 'ayse_demir'),
      makePersonnelDirectoryDoc({
        personKey: 'ayse_demir',
        personName: 'Ayşe Demir',
        groupIdx: 1,
        ownerUid: 'worker-g1',
        phone: '05553334455',
        email: 'ayse@example.com',
        employeeCode: 'SICIL-103',
      })
    );
    await setDoc(
      doc(adminDb, 'units', 'kutahya-112-tavsanli', 'personnelDirectory', 'veli_ak'),
      makePersonnelDirectoryDoc({
        unitId: 'kutahya-112-tavsanli',
        city: 'Kütahya',
        unitCode: 'KTH_TAVSANLI',
        personKey: 'veli_ak',
        personName: 'Veli Ak',
        groupIdx: 0,
        ownerUid: 'worker-tav',
      })
    );
    await setDoc(
      doc(adminDb, 'units', 'bursa-112-merkez', 'personnelDirectory', 'selim_koc'),
      makePersonnelDirectoryDoc({
        unitId: 'bursa-112-merkez',
        city: 'Bursa',
        unitCode: 'BRS112',
        personKey: 'selim_koc',
        personName: 'Selim Koç',
        groupIdx: 0,
        ownerUid: 'worker-brs',
      })
    );

    // Private rosterNoteDetails across groups & units
    await setDoc(
      doc(adminDb, 'units', 'kutahya-112-merkez', 'rosterNoteDetails', 'note-priv-a'),
      makePrivateDetailDoc()
    );
    await setDoc(
      doc(adminDb, 'units', 'kutahya-112-merkez', 'rosterNoteDetails', 'note-priv-b'),
      makePrivateDetailDoc({
        noteId: 'note-priv-b',
        groupIdx: 0,
        ownerUid: 'worker-b',
        personKey: 'mehmet_kaya',
        personName: 'Mehmet Kaya',
        privateDesc: 'Mehmet Kaya gizli tıbbi mazeret',
        attachmentStoragePath: 'units/kutahya-112-merkez/groups/0/users/worker-b/note-priv-b/rapor-b.pdf',
      })
    );
    await setDoc(
      doc(adminDb, 'units', 'kutahya-112-merkez', 'rosterNoteDetails', 'note-priv-g1'),
      makePrivateDetailDoc({
        noteId: 'note-priv-g1',
        groupIdx: 1,
        ownerUid: 'worker-g1',
        personKey: 'ayse_demir',
        personName: 'Ayşe Demir',
        privateDesc: 'Grup 1 Ayşe gizli sağlık raporu',
        attachmentStoragePath: 'units/kutahya-112-merkez/groups/1/users/worker-g1/note-priv-g1/rapor-g1.pdf',
      })
    );
    await setDoc(
      doc(adminDb, 'units', 'kutahya-112-tavsanli', 'rosterNoteDetails', 'note-priv-tav'),
      makePrivateDetailDoc({
        noteId: 'note-priv-tav',
        unitId: 'kutahya-112-tavsanli',
        city: 'Kütahya',
        unitCode: 'KTH_TAVSANLI',
        groupIdx: 0,
        ownerUid: 'worker-tav',
        personKey: 'veli_ak',
        personName: 'Veli Ak',
        attachmentStoragePath: 'units/kutahya-112-tavsanli/groups/0/users/worker-tav/note-priv-tav/rapor-tav.pdf',
      })
    );
    await setDoc(
      doc(adminDb, 'units', 'bursa-112-merkez', 'rosterNoteDetails', 'note-priv-brs'),
      makePrivateDetailDoc({
        noteId: 'note-priv-brs',
        unitId: 'bursa-112-merkez',
        city: 'Bursa',
        unitCode: 'BRS112',
        groupIdx: 0,
        ownerUid: 'worker-brs',
        personKey: 'selim_koc',
        personName: 'Selim Koç',
        attachmentStoragePath: 'units/bursa-112-merkez/groups/0/users/worker-brs/note-priv-brs/rapor-brs.pdf',
      })
    );

    // LeaveRequests across groups & units
    await setDoc(doc(adminDb, 'units', 'kutahya-112-merkez', 'leaveRequests', 'leave-a'), makeLeaveRequestDoc());
    await setDoc(
      doc(adminDb, 'units', 'kutahya-112-merkez', 'leaveRequests', 'leave-b'),
      makeLeaveRequestDoc({
        personName: 'Mehmet Kaya',
        requesterUid: 'worker-b',
        desc: 'Mehmet özel mazeret',
      })
    );
    await setDoc(
      doc(adminDb, 'units', 'kutahya-112-merkez', 'leaveRequests', 'leave-g1'),
      makeLeaveRequestDoc({
        personName: 'Ayşe Demir',
        groupIdx: 1,
        requesterUid: 'worker-g1',
        desc: 'Grup 1 izin talebi',
      })
    );

    // Seed protected files in Firebase Storage Emulator
    const pdfBytes = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34]); // %PDF-1.4
    await uploadBytes(
      ref(adminStorage, 'units/kutahya-112-merkez/groups/0/users/worker-a/note-priv-a/rapor.pdf'),
      pdfBytes,
      { contentType: 'application/pdf' }
    );
    await uploadBytes(
      ref(adminStorage, 'units/kutahya-112-merkez/groups/0/users/worker-b/note-priv-b/rapor-b.pdf'),
      pdfBytes,
      { contentType: 'application/pdf' }
    );
    await uploadBytes(
      ref(adminStorage, 'units/kutahya-112-merkez/groups/1/users/worker-g1/note-priv-g1/rapor-g1.pdf'),
      pdfBytes,
      { contentType: 'application/pdf' }
    );
    await uploadBytes(
      ref(adminStorage, 'units/kutahya-112-tavsanli/groups/0/users/worker-tav/note-priv-tav/rapor-tav.pdf'),
      pdfBytes,
      { contentType: 'application/pdf' }
    );
    await uploadBytes(
      ref(adminStorage, 'units/bursa-112-merkez/groups/0/users/worker-brs/note-priv-brs/rapor-brs.pdf'),
      pdfBytes,
      { contentType: 'application/pdf' }
    );
  });

  // Create authenticated / unauthenticated contexts
  const unauthCtx = testEnv.unauthenticatedContext();
  const workerACtx = testEnv.authenticatedContext('worker-a', { email: 'ahmet@example.com', email_verified: true });
  const group0AdminCtx = testEnv.authenticatedContext('group0-admin-uid', { email: 'grup0-kth@test.local', email_verified: true });
  const instAdminCtx = testEnv.authenticatedContext('inst-admin-uid', { email: 'kurum-kth@test.local', email_verified: true });
  const provAdminCtx = testEnv.authenticatedContext('prov-admin-uid', { email: 'il-kutahya@test.local', email_verified: true });
  const superAdminCtx = testEnv.authenticatedContext('super-uid', { email: 'superadmin@vardiya112.test', email_verified: true });

  const unauthDb = unauthCtx.firestore();
  const workerADb = workerACtx.firestore();
  const group0Db = group0AdminCtx.firestore();
  const instDb = instAdminCtx.firestore();
  const provDb = provAdminCtx.firestore();
  const superDb = superAdminCtx.firestore();

  const unauthStorage = unauthCtx.storage();
  const workerAStorage = workerACtx.storage();
  const group0Storage = group0AdminCtx.storage();
  const instStorage = instAdminCtx.storage();
  const provStorage = provAdminCtx.storage();
  const superStorage = superAdminCtx.storage();

  let passed = 0;
  const runCase = async (id: string, title: string, fn: () => Promise<void>) => {
    await fn();
    passed += 1;
    console.log(`  ✅ [${id}] ${title}`);
  };

  console.log('\n🧪 AŞAMA 5 – PERSONEL VERİ GİZLİLİĞİ & FIREBASE RULES EMULATOR TESTLERİ');

  // --- 1. UNAUTHENTICATED ACCESS CONTROLS ---
  await runCase('S5-01', 'Oturum açmayan kurum ve çizelge kayıtlarını okuyamaz, oturum açan okuyabilir', async () => {
    await assertFails(getDoc(doc(unauthDb, 'units', 'kutahya-112-merkez')));
    await assertFails(getDoc(doc(unauthDb, 'units', 'kutahya-112-merkez', 'rosterNotes', 'note-public-1')));
    await assertSucceeds(getDoc(doc(workerADb, 'units', 'kutahya-112-merkez')));
    await assertSucceeds(getDoc(doc(workerADb, 'units', 'kutahya-112-merkez', 'rosterNotes', 'note-public-1')));
  });

  await runCase('S5-02', 'Kimliği doğrulanmamış kullanıcı personnelDirectory, rosterNoteDetails ve leaveRequests verilerini OKUYAMAZ', async () => {
    await assertFails(getDoc(doc(unauthDb, 'units', 'kutahya-112-merkez', 'personnelDirectory', 'ahmet_yilmaz')));
    await assertFails(getDocs(query(collection(unauthDb, 'units', 'kutahya-112-merkez', 'personnelDirectory'), where('unitId', '==', 'kutahya-112-merkez'))));
    await assertFails(getDoc(doc(unauthDb, 'units', 'kutahya-112-merkez', 'rosterNoteDetails', 'note-priv-a')));
    await assertFails(getDocs(query(collection(unauthDb, 'units', 'kutahya-112-merkez', 'rosterNoteDetails'), where('unitId', '==', 'kutahya-112-merkez'))));
    await assertFails(getDoc(doc(unauthDb, 'units', 'kutahya-112-merkez', 'leaveRequests', 'leave-a')));
    await assertFails(getDocs(query(collection(unauthDb, 'units', 'kutahya-112-merkez', 'leaveRequests'), where('unitId', '==', 'kutahya-112-merkez'))));
  });

  await runCase('S5-03', 'Kimliği doğrulanmamış kullanıcı Firebase Storage rapor dosyalarını okuyamaz veya yükleyemez', async () => {
    await assertFails(getBytes(ref(unauthStorage, 'units/kutahya-112-merkez/groups/0/users/worker-a/note-priv-a/rapor.pdf')));
    await assertFails(uploadBytes(ref(unauthStorage, 'units/kutahya-112-merkez/groups/0/users/worker-a/unauth/fake.pdf'), new Uint8Array([1, 2, 3]), { contentType: 'application/pdf' }));
  });

  await runCase('S5-04', 'Herkese açık /rosterNotes belgesine rapor eki (attachmentDataUrl/attachmentStoragePath) yazılması KURALLARCA ENGELLENİR', async () => {
    await assertFails(
      setDoc(doc(superDb, 'units', 'kutahya-112-merkez', 'rosterNotes', 'note-leak-attempt'), {
        unitId: 'kutahya-112-merkez',
        date: '2026-12-12',
        type: 'İzin / Rapor',
        personName: 'Ahmet Yılmaz',
        groupIdx: 0,
        swapWithPerson: '',
        swapTargetDate: '',
        swapShiftType: 'GUNDUZ',
        desc: 'İzin / Rapor',
        authorUid: 'super-uid',
        attachmentDataUrl: 'data:image/png;base64,AAAA',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
    await assertFails(
      setDoc(doc(instDb, 'units', 'kutahya-112-merkez', 'rosterNotes', 'note-leak-path'), {
        unitId: 'kutahya-112-merkez',
        date: '2026-12-12',
        type: 'İzin / Rapor',
        personName: 'Ahmet Yılmaz',
        groupIdx: 0,
        swapWithPerson: '',
        swapTargetDate: '',
        swapShiftType: 'GUNDUZ',
        desc: 'İzin / Rapor',
        authorUid: 'inst-admin-uid',
        attachmentStoragePath: 'units/kutahya-112-merkez/groups/0/users/worker-a/note-leak-path/rapor.pdf',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
  });

  // --- 2. PERSONNEL SELF-ISOLATION & ANTI-SPOOFING ---
  await runCase('S5-05', 'Personel A yalnızca KENDİ personnelDirectory, rosterNoteDetails, leaveRequests ve Storage dosyasını okuyabilir', async () => {
    await assertSucceeds(getDoc(doc(workerADb, 'units', 'kutahya-112-merkez', 'personnelDirectory', 'ahmet_yilmaz')));
    await assertSucceeds(getDocs(query(collection(workerADb, 'units', 'kutahya-112-merkez', 'personnelDirectory'), where('unitId', '==', 'kutahya-112-merkez'), where('ownerUid', '==', 'worker-a'))));
    await assertSucceeds(getDoc(doc(workerADb, 'units', 'kutahya-112-merkez', 'rosterNoteDetails', 'note-priv-a')));
    await assertSucceeds(getDocs(query(collection(workerADb, 'units', 'kutahya-112-merkez', 'rosterNoteDetails'), where('unitId', '==', 'kutahya-112-merkez'), where('ownerUid', '==', 'worker-a'))));
    await assertSucceeds(getDoc(doc(workerADb, 'units', 'kutahya-112-merkez', 'leaveRequests', 'leave-a')));
    await assertSucceeds(getDocs(query(collection(workerADb, 'units', 'kutahya-112-merkez', 'leaveRequests'), where('unitId', '==', 'kutahya-112-merkez'), where('requesterUid', '==', 'worker-a'))));
    await assertSucceeds(getBytes(ref(workerAStorage, 'units/kutahya-112-merkez/groups/0/users/worker-a/note-priv-a/rapor.pdf')));
  });

  await runCase('S5-06', 'Personel A AYNI kurum ve AYNI gruptaki Personel B özel kayıtlarına ve Storage dosyasına ERİŞEMEZ', async () => {
    await assertFails(getDoc(doc(workerADb, 'units', 'kutahya-112-merkez', 'personnelDirectory', 'mehmet_kaya')));
    await assertFails(getDocs(query(collection(workerADb, 'units', 'kutahya-112-merkez', 'personnelDirectory'), where('unitId', '==', 'kutahya-112-merkez'))));
    await assertFails(getDoc(doc(workerADb, 'units', 'kutahya-112-merkez', 'rosterNoteDetails', 'note-priv-b')));
    await assertFails(getDocs(query(collection(workerADb, 'units', 'kutahya-112-merkez', 'rosterNoteDetails'), where('unitId', '==', 'kutahya-112-merkez'))));
    await assertFails(getDoc(doc(workerADb, 'units', 'kutahya-112-merkez', 'leaveRequests', 'leave-b')));
    await assertFails(getDocs(query(collection(workerADb, 'units', 'kutahya-112-merkez', 'leaveRequests'), where('unitId', '==', 'kutahya-112-merkez'))));
    await assertFails(getBytes(ref(workerAStorage, 'units/kutahya-112-merkez/groups/0/users/worker-b/note-priv-b/rapor-b.pdf')));
  });

  await runCase('S5-07', 'Personel A kendi iletişim bilgisini güncelleyebilir ancak yetki/grup/ownerUid yükseltemez ve spoofing yapamaz', async () => {
    // Allowed self-update (phone/email/title)
    await assertSucceeds(
      updateDoc(doc(workerADb, 'units', 'kutahya-112-merkez', 'personnelDirectory', 'ahmet_yilmaz'), {
        phone: '05550001122',
        updatedAt: serverTimestamp(),
      })
    );
    // Denied escalation on personnelDirectory
    await assertFails(
      updateDoc(doc(workerADb, 'units', 'kutahya-112-merkez', 'personnelDirectory', 'ahmet_yilmaz'), {
        isGroupSupervisor: true,
        updatedAt: serverTimestamp(),
      })
    );
    await assertFails(
      updateDoc(doc(workerADb, 'units', 'kutahya-112-merkez', 'personnelDirectory', 'ahmet_yilmaz'), {
        privateNotes: 'Kendim değiştirdim',
        updatedAt: serverTimestamp(),
      })
    );
    // Denied spoofing rosterNoteDetails as worker-b
    await assertFails(
      setDoc(doc(workerADb, 'units', 'kutahya-112-merkez', 'rosterNoteDetails', 'spoof-detail'), {
        ...makePrivateDetailDoc({
          noteId: 'spoof-detail',
          ownerUid: 'worker-b',
          authorUid: 'worker-a',
        }),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
    // Allowed valid leaveRequest create with own requesterUid & attachmentStoragePath
    await assertSucceeds(
      setDoc(doc(workerADb, 'units', 'kutahya-112-merkez', 'leaveRequests', 'valid-leave-a'), {
        ...makeLeaveRequestDoc({
          status: 'PENDING_GS',
          requesterUid: 'worker-a',
        }),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
    // Denied spoofing leaveRequests with another user's requesterUid
    await assertFails(
      setDoc(doc(workerADb, 'units', 'kutahya-112-merkez', 'leaveRequests', 'spoof-leave'), {
        ...makeLeaveRequestDoc({
          status: 'PENDING_GS',
          requesterUid: 'worker-b',
        }),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
    // Allowed self Storage upload with allowed MIME vs denied disallowed MIME (text/html)
    await assertSucceeds(
      uploadBytes(
        ref(workerAStorage, 'units/kutahya-112-merkez/groups/0/users/worker-a/my-rec-1/ek.png'),
        new Uint8Array([0x89, 0x50, 0x4e, 0x47]),
        { contentType: 'image/png' }
      )
    );
    await assertFails(
      uploadBytes(
        ref(workerAStorage, 'units/kutahya-112-merkez/groups/0/users/worker-a/my-rec-1/evil.html'),
        new Uint8Array([60, 115, 99, 114, 105, 112, 116, 62]),
        { contentType: 'text/html' }
      )
    );
    await assertFails(
      uploadBytes(
        ref(workerAStorage, 'units/kutahya-112-merkez/groups/0/users/worker-b/my-rec-1/ek.png'),
        new Uint8Array([0x89, 0x50, 0x4e, 0x47]),
        { contentType: 'image/png' }
      )
    );
  });

  // --- 3. HIERARCHICAL ADMIN SCOPE ISOLATION (STAGE 1–4 PRESERVED) ---
  await runCase('S5-08', 'GROUP_ADMIN (Grup 0) kendi grubunun özel verilerine ve Storage dosyasına erişebilir, Grup 1 verilerine ERİŞEMEZ', async () => {
    // Group 0 ALLOWED
    await assertSucceeds(getDoc(doc(group0Db, 'units', 'kutahya-112-merkez', 'personnelDirectory', 'ahmet_yilmaz')));
    await assertSucceeds(getDocs(query(collection(group0Db, 'units', 'kutahya-112-merkez', 'personnelDirectory'), where('unitId', '==', 'kutahya-112-merkez'), where('groupIdx', '==', 0))));
    await assertSucceeds(getDoc(doc(group0Db, 'units', 'kutahya-112-merkez', 'rosterNoteDetails', 'note-priv-a')));
    await assertSucceeds(getDocs(query(collection(group0Db, 'units', 'kutahya-112-merkez', 'rosterNoteDetails'), where('unitId', '==', 'kutahya-112-merkez'), where('groupIdx', '==', 0))));
    await assertSucceeds(getDoc(doc(group0Db, 'units', 'kutahya-112-merkez', 'leaveRequests', 'leave-a')));
    await assertSucceeds(getBytes(ref(group0Storage, 'units/kutahya-112-merkez/groups/0/users/worker-a/note-priv-a/rapor.pdf')));

    // Group 1 DENIED (same institution, different group!)
    await assertFails(getDoc(doc(group0Db, 'units', 'kutahya-112-merkez', 'personnelDirectory', 'ayse_demir')));
    await assertFails(getDocs(query(collection(group0Db, 'units', 'kutahya-112-merkez', 'personnelDirectory'), where('unitId', '==', 'kutahya-112-merkez'), where('groupIdx', '==', 1))));
    await assertFails(getDoc(doc(group0Db, 'units', 'kutahya-112-merkez', 'rosterNoteDetails', 'note-priv-g1')));
    await assertFails(getDoc(doc(group0Db, 'units', 'kutahya-112-merkez', 'leaveRequests', 'leave-g1')));
    await assertFails(getBytes(ref(group0Storage, 'units/kutahya-112-merkez/groups/1/users/worker-g1/note-priv-g1/rapor-g1.pdf')));
  });

  await runCase('S5-08b', 'Rapor/izin yetkisi olmayan kurum yöneticisi Storage rapor dosyasını okuyamaz, yükleyemez, silemez', async () => {
    const noPermStorage = testEnv
      .authenticatedContext('noperm-admin-uid', { email: 'izinsiz-kth@test.local', email_verified: true })
      .storage();
    const file = 'units/kutahya-112-merkez/groups/0/users/worker-a/note-priv-a/rapor.pdf';
    await assertFails(getBytes(ref(noPermStorage, file)));
    await assertFails(
      uploadBytes(ref(noPermStorage, 'units/kutahya-112-merkez/groups/0/admin/noperm-rec/ek.pdf'), new Uint8Array([1, 2, 3]), {
        contentType: 'application/pdf',
      })
    );
    await assertFails(deleteObject(ref(noPermStorage, file)));
    // Aynı kurumda rapor yetkisi olan yönetici okumaya devam eder
    await assertSucceeds(getBytes(ref(instStorage, file)));
  });

  await runCase('S5-08c', 'Beş görevli yönetici dosyaya yalnız ilgili görevinin izniyle ulaşır', async () => {
    const as = (uid: string, email: string) => testEnv.authenticatedContext(uid, { email, email_verified: true }).storage();
    const five = as('bes-yetkili-uid', 'bes-yetkili@test.local');
    const none = as('bes-izinsiz-uid', 'bes-izinsiz@test.local');
    const file = 'units/kutahya-112-merkez/groups/0/users/worker-a/note-priv-a/rapor.pdf';
    const extra = 'units/kutahya-112-merkez/groups/0/admin/bes-rec/ek.pdf';
    const pdf = { contentType: 'application/pdf' };
    await assertSucceeds(getBytes(ref(five, file)));
    await assertFails(getBytes(ref(none, file)));
    await assertFails(uploadBytes(ref(none, extra), new Uint8Array([1, 2, 3]), pdf));
    await assertSucceeds(uploadBytes(ref(five, extra), new Uint8Array([1, 2, 3]), pdf));
    await assertFails(deleteObject(ref(none, extra)));
    await assertSucceeds(deleteObject(ref(five, extra)));
  });

  await runCase('S5-09', 'INSTITUTION_ADMIN (Kütahya Merkez) kendi kurumunun tüm gruplarına erişebilir, Tavşanlı ve Bursa verilerine ERİŞEMEZ', async () => {
    // Own institution (Group 0 & Group 1) ALLOWED
    await assertSucceeds(getDoc(doc(instDb, 'units', 'kutahya-112-merkez', 'personnelDirectory', 'ahmet_yilmaz')));
    await assertSucceeds(getDoc(doc(instDb, 'units', 'kutahya-112-merkez', 'personnelDirectory', 'ayse_demir')));
    await assertSucceeds(getDocs(query(collection(instDb, 'units', 'kutahya-112-merkez', 'rosterNoteDetails'), where('unitId', '==', 'kutahya-112-merkez'))));
    await assertSucceeds(getBytes(ref(instStorage, 'units/kutahya-112-merkez/groups/1/users/worker-g1/note-priv-g1/rapor-g1.pdf')));

    // Same city, OTHER institution (Tavşanlı) DENIED
    await assertFails(getDoc(doc(instDb, 'units', 'kutahya-112-tavsanli', 'personnelDirectory', 'veli_ak')));
    await assertFails(getDoc(doc(instDb, 'units', 'kutahya-112-tavsanli', 'rosterNoteDetails', 'note-priv-tav')));
    await assertFails(getBytes(ref(instStorage, 'units/kutahya-112-tavsanli/groups/0/users/worker-tav/note-priv-tav/rapor-tav.pdf')));

    // Different city (Bursa) DENIED
    await assertFails(getDoc(doc(instDb, 'units', 'bursa-112-merkez', 'personnelDirectory', 'selim_koc')));
    await assertFails(getDoc(doc(instDb, 'units', 'bursa-112-merkez', 'rosterNoteDetails', 'note-priv-brs')));
    await assertFails(getBytes(ref(instStorage, 'units/bursa-112-merkez/groups/0/users/worker-brs/note-priv-brs/rapor-brs.pdf')));
  });

  await runCase('S5-10', 'PROVINCE_ADMIN (Kütahya) Kütahya Merkez ve Tavşanlı verilerine erişebilir, Bursa verilerine ERİŞEMEZ', async () => {
    await assertSucceeds(getDoc(doc(provDb, 'units', 'kutahya-112-merkez', 'personnelDirectory', 'ahmet_yilmaz')));
    await assertSucceeds(getDoc(doc(provDb, 'units', 'kutahya-112-tavsanli', 'personnelDirectory', 'veli_ak')));
    await assertSucceeds(getDoc(doc(provDb, 'units', 'kutahya-112-tavsanli', 'rosterNoteDetails', 'note-priv-tav')));
    await assertSucceeds(getBytes(ref(provStorage, 'units/kutahya-112-tavsanli/groups/0/users/worker-tav/note-priv-tav/rapor-tav.pdf')));

    // Bursa DENIED
    await assertFails(getDoc(doc(provDb, 'units', 'bursa-112-merkez', 'personnelDirectory', 'selim_koc')));
    await assertFails(getDoc(doc(provDb, 'units', 'bursa-112-merkez', 'rosterNoteDetails', 'note-priv-brs')));
    await assertFails(getBytes(ref(provStorage, 'units/bursa-112-merkez/groups/0/users/worker-brs/note-priv-brs/rapor-brs.pdf')));
  });

  await runCase('S5-11', 'SUPER_ADMIN tüm iller ve Storage dosyalarına erişebilir', async () => {
    await assertSucceeds(getDoc(doc(superDb, 'units', 'kutahya-112-merkez', 'personnelDirectory', 'ahmet_yilmaz')));
    await assertSucceeds(getDoc(doc(superDb, 'units', 'bursa-112-merkez', 'personnelDirectory', 'selim_koc')));
    await assertSucceeds(getDoc(doc(superDb, 'units', 'bursa-112-merkez', 'rosterNoteDetails', 'note-priv-brs')));
    await assertSucceeds(getBytes(ref(superStorage, 'units/bursa-112-merkez/groups/0/users/worker-brs/note-priv-brs/rapor-brs.pdf')));
  });

  // --- 4. SERVICE LAYER PRIVACY SEPARATION ---
  await runCase('S5-12', 'Servis katmanı (addUnitRosterNoteToCloud) hassas mazeret ve rapor ekini public /rosterNotes dışına çıkarıp korumalı /rosterNoteDetails içine yazar', async () => {
    const kthUnitSnap = await getDoc(doc(instDb, 'units', 'kutahya-112-merkez'));
    const kthUnit = { id: 'kutahya-112-merkez', ...(kthUnitSnap.data() as any) } as InstitutionUnitDoc;

    setServiceRuntimeTestContext({
      db: instDb as unknown as Firestore,
      user: { uid: 'inst-admin-uid', email: 'kurum-kth@test.local', emailVerified: true },
      knownUnits: [kthUnit],
    });

    const createdNoteId = await addUnitRosterNoteToCloud({
      unitId: 'kutahya-112-merkez',
      date: '2026-12-20',
      type: 'İzin / Rapor',
      personName: 'Ahmet Yılmaz',
      groupIdx: 0,
      desc: 'Özel ortopedi sağlık kurulu raporu - gizli tanı',
      attachmentName: 'heyet-raporu.png',
      attachmentType: 'image/png',
      attachmentDataUrl: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
      unit: kthUnit,
    });

    // 1. Public rosterNotes MUST be clean (no private desc, no attachmentDataUrl!)
    const publicSnap = await getDoc(doc(workerADb, 'units', 'kutahya-112-merkez', 'rosterNotes', createdNoteId));
    assertEq(publicSnap.exists(), true, 'public rosterNote should exist');
    const pubData = publicSnap.data() as Record<string, any>;
    assertEq(pubData.desc, 'İzinli', 'public desc must not reveal a medical report');
    assertEq(pubData.hasPrivateDetail, true, 'public note must flag hasPrivateDetail');
    assertEq(pubData.attachmentDataUrl || '', '', 'public note MUST NOT contain attachmentDataUrl');
    assertEq(pubData.attachmentStoragePath || '', '', 'public note MUST NOT contain attachmentStoragePath');

    // 2. Private detail MUST exist with verified ownerUid resolved from profileLocks ('worker-a')
    const privSnapForOwner = await assertSucceeds(
      getDoc(doc(workerADb, 'units', 'kutahya-112-merkez', 'rosterNoteDetails', createdNoteId))
    );
    const privData = privSnapForOwner.data() as Record<string, any>;
    assertEq(privData.ownerUid, 'worker-a', 'ownerUid must resolve deterministically from profileLocks');
    assertEq(privData.privateDesc, 'Özel ortopedi sağlık kurulu raporu - gizli tanı', 'privateDesc preserved in protected doc');

    // 3. Unauthenticated viewer CANNOT read the private detail
    await assertFails(getDoc(doc(unauthDb, 'units', 'kutahya-112-merkez', 'rosterNoteDetails', createdNoteId)));

    // 4. In-memory merger redacts legacy public attachments for unauthenticated viewers
    const legacyFakeNotes: UnitRosterNoteDoc[] = [
      {
        id: createdNoteId,
        unitId: 'kutahya-112-merkez',
        date: '2026-12-20',
        type: 'İzin / Rapor',
        personName: 'Ahmet Yılmaz',
        groupIdx: 0,
        swapWithPerson: '',
        swapTargetDate: '',
        swapShiftType: 'GUNDUZ',
        desc: 'Eski sızmış mazeret metni',
        authorUid: 'inst-admin-uid',
        attachmentName: 'eski-rapor.png',
        attachmentType: 'image/png',
        attachmentDataUrl: 'data:image/png;base64,LEAK',
      },
    ];
    const unauthMerged = mergeRosterNotesWithPrivateDetails(legacyFakeNotes, [], false);
    assertEq(unauthMerged[0].desc, 'İzinli', 'unauthenticated merge must redact legacy excuse text to İzinli');
    assertEq(unauthMerged[0].attachmentDataUrl || '', '', 'unauthenticated merge must redact legacy attachmentDataUrl');

    const authMerged = mergeRosterNotesWithPrivateDetails(
      [{ ...legacyFakeNotes[0], desc: 'İzin / Rapor', attachmentDataUrl: '' }],
      [{ id: createdNoteId, ...(privData as any) }],
      true
    );
    assertEq(authMerged[0].desc, 'Özel ortopedi sağlık kurulu raporu - gizli tanı', 'authorized merge hydrates privateDesc');

    setServiceRuntimeTestContext(null);
  });

  // --- 5. CONTROLLED DRY-RUN MIGRATION SCRIPT VERIFICATION ---
  await runCase('S5-13', 'Dry-run geçiş betiği salt-okunur çalışır, sıfır yazma/silme yapar ve eşleşmeyen kayıtları tahmin etmeden needsReview işaretler', async () => {
    let beforeCount = 0;
    let afterCount = 0;

    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const adminDb = ctx.firestore();
      const now = Timestamp.now();

      // Seed 2 legacy sensitive rosterNotes: one matched (Ahmet Yılmaz), one UNMATCHED (Fatma Çelik — no profileLock!)
      await setDoc(doc(adminDb, 'units', 'kutahya-112-merkez', 'rosterNotes', 'legacy-note-matched'), {
        unitId: 'kutahya-112-merkez',
        date: '2026-11-15',
        type: 'İzin / Rapor',
        personName: 'Ahmet Yılmaz',
        groupIdx: 0,
        swapWithPerson: '',
        swapTargetDate: '',
        swapShiftType: 'GUNDUZ',
        desc: 'Eski mazeret: acil servis sağlık raporu',
        authorUid: 'legacy-admin',
        attachmentName: 'eski-rapor.jpg',
        attachmentType: 'image/jpeg',
        attachmentDataUrl: 'data:image/jpeg;base64,LEGACYDATA',
        createdAt: now,
        updatedAt: now,
      });
      await setDoc(doc(adminDb, 'units', 'kutahya-112-merkez', 'rosterNotes', 'legacy-note-unmatched'), {
        unitId: 'kutahya-112-merkez',
        date: '2026-11-16',
        type: 'İzin / Rapor',
        personName: 'Fatma Çelik',
        groupIdx: 2,
        swapWithPerson: '',
        swapTargetDate: '',
        swapShiftType: 'GUNDUZ',
        desc: 'Eski eşleşmemiş personel raporu',
        authorUid: 'legacy-admin',
        attachmentName: 'fatma-rapor.pdf',
        attachmentType: 'application/pdf',
        attachmentDataUrl: 'data:application/pdf;base64,LEGACYPDF',
        createdAt: now,
        updatedAt: now,
      });
      // Seed 1 legacy leaveRequest missing requesterUid
      await setDoc(doc(adminDb, 'units', 'kutahya-112-merkez', 'leaveRequests', 'legacy-leave-anon'), {
        unitId: 'kutahya-112-merkez',
        startDate: '2026-11-20',
        endDate: '2026-11-21',
        type: 'İzin / Rapor',
        personName: 'Ali Şahin',
        groupIdx: 3,
        swapWithPerson: '',
        swapTargetDate: '',
        swapShiftType: 'GUNDUZ',
        desc: 'Eski oturumsuz talep',
        status: 'APPROVED',
        attachmentDataUrl: 'data:image/png;base64,LEGACYLEAVE',
        createdAt: now,
        updatedAt: now,
      });

      const beforeNotes = await getDocs(collection(adminDb, 'units', 'kutahya-112-merkez', 'rosterNotes'));
      beforeCount = beforeNotes.size;

      const report = await runStage5MigrationDryRun(adminDb as unknown as Firestore);

      assertEq(report.dryRunOnly, true, 'dryRunOnly flag must be true');
      assertEq(report.mutationsPerformed, 0, 'mutationsPerformed must be 0');
      assertEq(report.deletionsPerformed, 0, 'deletionsPerformed must be 0');

      // Check matched vs unmatched legacy rosterNote classification
      const matchedCandidate = report.rosterNoteCandidates.find((c) => c.noteId === 'legacy-note-matched');
      const unmatchedCandidate = report.rosterNoteCandidates.find((c) => c.noteId === 'legacy-note-unmatched');
      if (!matchedCandidate || !unmatchedCandidate) {
        throw new Error('Legacy rosterNote candidates missing from dry-run report');
      }
      assertEq(matchedCandidate.matchStatus, 'MATCHED_PROFILE_LOCK', 'matched note must resolve via profileLock');
      assertEq(matchedCandidate.verifiedOwnerUid, 'worker-a', 'matched note ownerUid must be worker-a');
      assertEq(matchedCandidate.needsReview, false, 'matched note should not need review');
      assertEq(matchedCandidate.action, 'EXTRACT_TO_PRIVATE_DETAIL_AND_REDACT_PUBLIC', 'matched note action');

      assertEq(unmatchedCandidate.matchStatus, 'UNMATCHED', 'unmatched note MUST NOT guess owner');
      assertEq(unmatchedCandidate.verifiedOwnerUid, '', 'unmatched note ownerUid MUST remain empty');
      assertEq(unmatchedCandidate.needsReview, true, 'unmatched note MUST be flagged needsReview');
      assertEq(unmatchedCandidate.action, 'REVIEW_REQUIRED_ADMIN_ONLY_EXTRACT', 'unmatched note action');

      // Check legacy leaveRequest missing requesterUid
      const anonLeave = report.leaveRequestCandidates.find((c) => c.requestId === 'legacy-leave-anon');
      if (!anonLeave) throw new Error('Legacy leaveRequest candidate missing');
      assertEq(anonLeave.needsReview, true, 'legacy leave missing requesterUid must be needsReview');
      assertEq(anonLeave.action, 'REVIEW_REQUIRED_MISSING_REQUESTER_UID', 'legacy leave action');

      // Verify zero mutations occurred
      const afterNotes = await getDocs(collection(adminDb, 'units', 'kutahya-112-merkez', 'rosterNotes'));
      afterCount = afterNotes.size;
      assertEq(afterCount, beforeCount, 'rosterNotes count must be unchanged after dry-run');
      const legacyStillIntact = await getDoc(doc(adminDb, 'units', 'kutahya-112-merkez', 'rosterNotes', 'legacy-note-unmatched'));
      assertEq(legacyStillIntact.data()?.attachmentDataUrl, 'data:application/pdf;base64,LEGACYPDF', 'legacy document must remain untouched');
    });
  });

  await testEnv.cleanup();
  console.log(`\n🎉 AŞAMA 5 TÜM TESTLER BAŞARILI: ${passed}/${passed} PASS`);
  process.exit(0);
}

runStage5PrivacySuite().catch((err) => {
  console.error('\n❌ AŞAMA 5 TEST HATASI:', err);
  process.exit(1);
});
