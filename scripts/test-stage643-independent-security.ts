import * as crypto from 'node:crypto';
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
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  approveManualPersonnelAccountLinkInCloud,
  buildPersonLockKey,
  consumePersonnelInvitationInCloud,
  createPersonnelInvitationInCloud,
  generateSecureInvitationToken,
  hashPersonnelInvitationToken,
  linkPersonnelAccountInCloud,
  revokePersonnelInvitationInCloud,
  setServiceRuntimeTestContext,
} from '../src/services/institutionUnitService';
import {
  createServerInvitationControllerInstance,
  handleServerConsumePersonnelInvitation,
  handleServerCreatePersonnelInvitation,
  resetInvitationEndpointSecurityStateForTests,
  setServerAdminTestOverrides,
} from '../server';
import { AuthorizedAdminDoc, InstitutionUnitDoc } from '../src/types';

const UNIT_A_ID = 'kutahya-112-audit';
const UNIT_A_CODE = 'KTH112';
const UNIT_B_ID = 'manisa-112-audit';
const UNIT_B_CODE = 'MNS112';

interface TestRecord {
  id: string;
  section: string;
  title: string;
  status: 'PASS' | 'FAIL';
  detail: string;
  isVulnerabilityFinding?: boolean;
}

const results: TestRecord[] = [];

async function runCheck(
  id: string,
  section: string,
  title: string,
  fn: () => Promise<string | void>,
  isVulnerabilityFinding = false
): Promise<void> {
  try {
    const detail = (await fn()) || 'Beklenen güvenlik davranışı doğrulandı.';
    results.push({ id, section, title, status: 'PASS', detail });
    console.log(`✅ [${id}] PASS (${section}): ${title} — ${detail}`);
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err);
    results.push({ id, section, title, status: 'FAIL', detail, isVulnerabilityFinding });
    console.log(`❌ [${id}] FAIL (${section}): ${title} — ${detail}`);
  }
}

function makeUnitDoc(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  const now = Timestamp.now();
  return {
    name: 'Kütahya 112 Denetim Birimi',
    institutionType: 'CAGRI_ALICI',
    city: 'Kütahya',
    unitCode: UNIT_A_CODE,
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
    groupMembers: [
      'Ahmet Yılmaz, Mehmet Kaya, Hasan Demir',
      'Ayşe Demir, Burak Yıldız, Deniz Aydın',
      'Fatma Çelik, Zeynep Acar, Canan Yılmazer',
      'Emre Öztürk, Elif Kurt, Okan Şahin',
    ],
    refDate: '2026-11-01',
    refGroupIdx: 0,
    refType: 'GUNDUZ',
    announcement: 'Aşama 6.4A.3 Bağımsız Güvenlik Doğrulaması',
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

function sanitizeSecurityDocIdForAudit(prefix: string, rawKey: string): string {
  const digest = crypto.createHash('sha256').update(rawKey, 'utf8').digest('hex').slice(0, 32);
  const safePrefix = prefix.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 32);
  return `${safePrefix}_${digest}`;
}

async function runStage643Audit(): Promise<void> {
  process.env.STAGE3_TEST_IMPORT = '1';
  process.env.FIRESTORE_EMULATOR_HOST = process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8080';
  process.env.FIREBASE_PROJECT_ID = 'demo-vardiya112';
  const rulesContent = fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf8');

  const testEnv: RulesTestEnvironment = await initializeTestEnvironment({
    projectId: 'demo-vardiya112',
    firestore: {
      rules: rulesContent,
      host: '127.0.0.1',
      port: 8080,
    },
  });

  await testEnv.clearFirestore();

  const unitADirectorDoc: AuthorizedAdminDoc = {
    email: 'mudur.kutahya@saglik.gov.tr',
    name: 'Kütahya Kurum Müdürü',
    hierarchyTier: 'INSTITUTION_ADMIN',
    city: 'Kütahya',
    institutionType: 'CAGRI_ALICI',
    unitId: UNIT_A_ID,
    unitCode: UNIT_A_CODE,
    adminRole: 'DIRECTOR',
    permissions: [
      'admin.panel.access',
      'institution.view',
      'personnel.view',
      'personnel.create',
      'personnel.edit',
      'personnel.approve',
      'leave.view',
      'leave.approve_gs',
      'leave.approve_bureau',
      'leave.approve_director',
      'report.view',
    ],
    addedByEmail: 'superadmin@vardiya112.test',
  };

  const unitAGs0Doc: AuthorizedAdminDoc = {
    email: 'gs0.kutahya@saglik.gov.tr',
    name: 'Kütahya Grup 0 Sorumlusu',
    hierarchyTier: 'GROUP_ADMIN',
    city: 'Kütahya',
    institutionType: 'CAGRI_ALICI',
    unitId: UNIT_A_ID,
    unitCode: UNIT_A_CODE,
    assignedGroupIdx: 0,
    adminRole: 'GROUP_SUPERVISOR',
    permissions: [
      'admin.panel.access',
      'group.view',
      'personnel.view',
      'personnel.edit',
      'personnel.approve',
      'leave.view',
      'leave.approve_gs',
    ],
    addedByEmail: 'mudur.kutahya@saglik.gov.tr',
  };

  const unitBDirectorDoc: AuthorizedAdminDoc = {
    email: 'mudur.manisa@saglik.gov.tr',
    name: 'Manisa Kurum Müdürü',
    hierarchyTier: 'INSTITUTION_ADMIN',
    city: 'Manisa',
    institutionType: 'CAGRI_ALICI',
    unitId: UNIT_B_ID,
    unitCode: UNIT_B_CODE,
    adminRole: 'DIRECTOR',
    permissions: [
      'admin.panel.access',
      'institution.view',
      'personnel.view',
      'personnel.create',
      'personnel.edit',
      'personnel.approve',
      'leave.view',
      'leave.approve_director',
    ],
    addedByEmail: 'superadmin@vardiya112.test',
  };

  const unitAData = { ...(makeUnitDoc() as unknown as Omit<InstitutionUnitDoc, 'id'>), id: UNIT_A_ID };
  const unitBData = {
    ...(makeUnitDoc({
      name: 'Manisa 112 Denetim Birimi',
      city: 'Manisa',
      unitCode: UNIT_B_CODE,
      groupMembers: ['Selin Yavuz', 'Mert Korkmaz', 'Canan Güneş', 'Kemal Arslan'],
    }) as unknown as Omit<InstitutionUnitDoc, 'id'>),
    id: UNIT_B_ID,
  };

  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    const adminDb = ctx.firestore();
    const now = Timestamp.now();

    await setDoc(doc(adminDb, 'units', UNIT_A_ID), makeUnitDoc());
    await setDoc(
      doc(adminDb, 'units', UNIT_B_ID),
      makeUnitDoc({
        name: 'Manisa 112 Denetim Birimi',
        city: 'Manisa',
        unitCode: UNIT_B_CODE,
        groupMembers: ['Selin Yavuz', 'Mert Korkmaz', 'Canan Güneş', 'Kemal Arslan'],
      })
    );

    await setDoc(doc(adminDb, 'authorizedAdmins', unitADirectorDoc.email), {
      ...unitADirectorDoc,
      createdAt: now,
      updatedAt: now,
    });
    await setDoc(doc(adminDb, 'authorizedAdmins', unitAGs0Doc.email), {
      ...unitAGs0Doc,
      createdAt: now,
      updatedAt: now,
    });
    await setDoc(doc(adminDb, 'authorizedAdmins', unitBDirectorDoc.email), {
      ...unitBDirectorDoc,
      createdAt: now,
      updatedAt: now,
    });

    // Seed private personnelDirectory & rosterNoteDetails in Unit A Group 0 and Group 2
    await setDoc(doc(adminDb, 'units', UNIT_A_ID, 'personnelDirectory', 'ahmet_yilmaz'), {
      unitId: UNIT_A_ID,
      city: 'Kütahya',
      unitCode: UNIT_A_CODE,
      personKey: 'ahmet_yilmaz',
      personName: 'Ahmet Yılmaz',
      groupIdx: 0,
      ownerUid: 'uid-ahmet',
      title: 'Paramedik',
      phone: '05551112233',
      email: 'ahmet@saglik.gov.tr',
      employeeCode: 'KTH-101',
      privateNotes: 'Grup 0 gizli personel notu',
      isGroupSupervisor: false,
      createdByUid: 'uid-dir-a',
      createdAt: now,
      updatedAt: now,
    });
    await setDoc(doc(adminDb, 'units', UNIT_A_ID, 'personnelDirectory', 'fatma_celik'), {
      unitId: UNIT_A_ID,
      city: 'Kütahya',
      unitCode: UNIT_A_CODE,
      personKey: 'fatma_celik',
      personName: 'Fatma Çelik',
      groupIdx: 2,
      ownerUid: 'uid-fatma',
      title: 'ATT',
      phone: '05559998877',
      email: 'fatma@saglik.gov.tr',
      employeeCode: 'KTH-202',
      privateNotes: 'Grup 2 gizli personel notu',
      isGroupSupervisor: false,
      createdByUid: 'uid-dir-a',
      createdAt: now,
      updatedAt: now,
    });
    await setDoc(doc(adminDb, 'units', UNIT_A_ID, 'rosterNoteDetails', 'note-g2-secret'), {
      noteId: 'note-g2-secret',
      unitId: UNIT_A_ID,
      city: 'Kütahya',
      unitCode: UNIT_A_CODE,
      groupIdx: 2,
      ownerUid: 'uid-fatma',
      personKey: 'fatma_celik',
      personName: 'Fatma Çelik',
      recordType: 'İzin / Rapor',
      date: '2026-12-15',
      privateDesc: 'Gizli sağlık raporu detayı',
      attachmentStoragePath: '',
      attachmentName: '',
      attachmentType: '',
      attachmentDataUrl: '',
      authorUid: 'uid-dir-a',
      createdAt: now,
      updatedAt: now,
    });

    // Seed verified bound Ahmet Yılmaz (Group 0) and Fatma Çelik (Group 2) in Unit A
    await setDoc(doc(adminDb, 'units', UNIT_A_ID, 'profileLocks', 'ahmet_yilmaz'), {
      unitId: UNIT_A_ID,
      unitCode: UNIT_A_CODE,
      personKey: 'ahmet_yilmaz',
      personnelKey: 'ahmet_yilmaz',
      personName: 'Ahmet Yılmaz',
      groupIdx: 0,
      ownerUid: 'uid-ahmet',
      ownerDisplayLabel: 'Doğrulanmış Google Hesabı',
      verificationStatus: 'VERIFIED',
      createdAt: now,
      updatedAt: now,
    });
    await setDoc(doc(adminDb, 'userProfiles', 'uid-ahmet'), {
      ownerUid: 'uid-ahmet',
      activeUnitId: UNIT_A_ID,
      activeUnitCity: 'Kütahya',
      unitCode: UNIT_A_CODE,
      appRoleMode: 'personnel',
      workerName: 'Ahmet Yılmaz',
      personKey: 'ahmet_yilmaz',
      personnelKey: 'ahmet_yilmaz',
      myGroupIdx: 0,
      groupIdx: 0,
      verificationStatus: 'VERIFIED',
      kvkkAccepted: true,
      theme: 'dark',
      defaultStartTab: 'home',
      createdAt: now,
      updatedAt: now,
    });
    await setDoc(doc(adminDb, 'units', UNIT_A_ID, 'profileLocks', 'fatma_celik'), {
      unitId: UNIT_A_ID,
      unitCode: UNIT_A_CODE,
      personKey: 'fatma_celik',
      personnelKey: 'fatma_celik',
      personName: 'Fatma Çelik',
      groupIdx: 2,
      ownerUid: 'uid-fatma',
      ownerDisplayLabel: 'Doğrulanmış Google Hesabı',
      verificationStatus: 'VERIFIED',
      createdAt: now,
      updatedAt: now,
    });
    await setDoc(doc(adminDb, 'userProfiles', 'uid-fatma'), {
      ownerUid: 'uid-fatma',
      activeUnitId: UNIT_A_ID,
      activeUnitCity: 'Kütahya',
      unitCode: UNIT_A_CODE,
      appRoleMode: 'personnel',
      workerName: 'Fatma Çelik',
      personKey: 'fatma_celik',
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

    // Seed verified bound Selin Yavuz in Unit B
    await setDoc(doc(adminDb, 'units', UNIT_B_ID, 'profileLocks', 'selin_yavuz'), {
      unitId: UNIT_B_ID,
      unitCode: UNIT_B_CODE,
      personKey: 'selin_yavuz',
      personnelKey: 'selin_yavuz',
      personName: 'Selin Yavuz',
      groupIdx: 0,
      ownerUid: 'uid-selin-b',
      ownerDisplayLabel: 'Doğrulanmış Google Hesabı',
      verificationStatus: 'VERIFIED',
      createdAt: now,
      updatedAt: now,
    });
    await setDoc(doc(adminDb, 'userProfiles', 'uid-selin-b'), {
      ownerUid: 'uid-selin-b',
      activeUnitId: UNIT_B_ID,
      activeUnitCity: 'Manisa',
      unitCode: UNIT_B_CODE,
      appRoleMode: 'personnel',
      workerName: 'Selin Yavuz',
      personKey: 'selin_yavuz',
      personnelKey: 'selin_yavuz',
      myGroupIdx: 0,
      groupIdx: 0,
      verificationStatus: 'VERIFIED',
      kvkkAccepted: true,
      theme: 'dark',
      defaultStartTab: 'home',
      createdAt: now,
      updatedAt: now,
    });

    // Seed a PENDING_GS leave request for Fatma Çelik (Group 2) and PENDING_PARTNER for Ahmet Yılmaz (Group 0)
    await setDoc(doc(adminDb, 'units', UNIT_A_ID, 'leaveRequests', 'req-g2-pending-gs'), {
      unitId: UNIT_A_ID,
      startDate: '2026-12-20',
      endDate: '2026-12-21',
      type: 'İzin / Rapor',
      personName: 'Fatma Çelik',
      groupIdx: 2,
      swapWithPerson: '',
      swapTargetDate: '',
      swapShiftType: 'GUNDUZ',
      desc: 'Grup 2 izin talebi',
      status: 'PENDING_GS',
      requesterUid: 'uid-fatma',
      createdAt: now,
      updatedAt: now,
    });
    await setDoc(doc(adminDb, 'units', UNIT_A_ID, 'leaveRequests', 'req-g0-pending-partner'), {
      unitId: UNIT_A_ID,
      startDate: '2026-12-22',
      endDate: '2026-12-22',
      type: 'Nöbet Değişimi',
      personName: 'Ahmet Yılmaz',
      groupIdx: 0,
      swapWithPerson: 'Fatma Çelik',
      swapTargetDate: '2026-12-24',
      swapShiftType: 'GUNDUZ',
      desc: 'Becayiş talebi',
      status: 'PENDING_PARTNER',
      requesterUid: 'uid-ahmet',
      partnerUid: 'uid-fatma',
      partnerGroupIdx: 2,
      createdAt: now,
      updatedAt: now,
    });
  });

  // Firestore contexts
  const unauthDb = testEnv.unauthenticatedContext().firestore() as unknown as Firestore;
  const dirADb = testEnv
    .authenticatedContext('uid-dir-a', { email: unitADirectorDoc.email, email_verified: true })
    .firestore() as unknown as Firestore;
  const gs0ADb = testEnv
    .authenticatedContext('uid-gs0-a', { email: unitAGs0Doc.email, email_verified: true })
    .firestore() as unknown as Firestore;
  const dirBDb = testEnv
    .authenticatedContext('uid-dir-b', { email: unitBDirectorDoc.email, email_verified: true })
    .firestore() as unknown as Firestore;
  const ahmetDb = testEnv
    .authenticatedContext('uid-ahmet', { email: 'ahmet@saglik.gov.tr', email_verified: true })
    .firestore() as unknown as Firestore;
  const fatmaDb = testEnv
    .authenticatedContext('uid-fatma', { email: 'fatma@saglik.gov.tr', email_verified: true })
    .firestore() as unknown as Firestore;
  const selinBDb = testEnv
    .authenticatedContext('uid-selin-b', { email: 'selin@saglik.gov.tr', email_verified: true })
    .firestore() as unknown as Firestore;
  const outsiderDb = testEnv
    .authenticatedContext('uid-outsider', { email: 'outsider@gmail.com', email_verified: true })
    .firestore() as unknown as Firestore;
  const unverifiedDb = testEnv
    .authenticatedContext('uid-unverified', { email: 'unverified@gmail.com', email_verified: false })
    .firestore() as unknown as Firestore;
  const mehmetDb = testEnv
    .authenticatedContext('uid-mehmet', { email: 'mehmet.kaya@saglik.gov.tr', email_verified: true })
    .firestore() as unknown as Firestore;
  const ayseDb = testEnv
    .authenticatedContext('uid-ayse', { email: 'ayse.demir@saglik.gov.tr', email_verified: true })
    .firestore() as unknown as Firestore;
  const burakDb = testEnv
    .authenticatedContext('uid-burak', { email: 'burak.yildiz@saglik.gov.tr', email_verified: true })
    .firestore() as unknown as Firestore;
  const denizDb = testEnv
    .authenticatedContext('uid-deniz', { email: 'deniz.aydin@saglik.gov.tr', email_verified: true })
    .firestore() as unknown as Firestore;
  const zeynepDb = testEnv
    .authenticatedContext('uid-zeynep', { email: 'zeynep.acar@saglik.gov.tr', email_verified: true })
    .firestore() as unknown as Firestore;
  const emreDb = testEnv
    .authenticatedContext('uid-emre', { email: 'emre.ozturk@saglik.gov.tr', email_verified: true })
    .firestore() as unknown as Firestore;
  const elifDb = testEnv
    .authenticatedContext('uid-elif', { email: 'elif.kurt@saglik.gov.tr', email_verified: true })
    .firestore() as unknown as Firestore;
  const okanDb = testEnv
    .authenticatedContext('uid-okan', { email: 'okan.sahin@saglik.gov.tr', email_verified: true })
    .firestore() as unknown as Firestore;

  const dbByUid: Record<string, Firestore> = {
    'uid-dir-a': dirADb,
    'uid-gs0-a': gs0ADb,
    'uid-dir-b': dirBDb,
    'uid-ahmet': ahmetDb,
    'uid-fatma': fatmaDb,
    'uid-selin-b': selinBDb,
    'uid-outsider': outsiderDb,
    'uid-unverified': unverifiedDb,
    'uid-mehmet': mehmetDb,
    'uid-ayse': ayseDb,
    'uid-burak': burakDb,
    'uid-deniz': denizDb,
    'uid-zeynep': zeynepDb,
    'uid-emre': emreDb,
    'uid-elif': elifDb,
    'uid-okan': okanDb,
  };

  // ==========================================================================
  // 1. BULGU-01: PROFILELOCKS GÜVENLİĞİ
  // ==========================================================================
  await runCheck('S643-01-A', 'BULGU-01', 'Personel kendi profileLocks.groupIdx değerini değiştirememeli', async () => {
    await assertFails(
      updateDoc(doc(ahmetDb, 'units', UNIT_A_ID, 'profileLocks', 'ahmet_yilmaz'), {
        groupIdx: 2,
        updatedAt: serverTimestamp(),
      })
    );
  });

  await runCheck('S643-01-B', 'BULGU-01', 'Personel başka gruba/personele geçmeye çalışamamalı (create/update bypass)', async () => {
    await assertFails(
      setDoc(doc(ahmetDb, 'units', UNIT_A_ID, 'profileLocks', 'zeynep_acar'), {
        unitId: UNIT_A_ID,
        unitCode: UNIT_A_CODE,
        personKey: 'zeynep_acar',
        personnelKey: 'zeynep_acar',
        personName: 'Zeynep Acar',
        groupIdx: 2,
        ownerUid: 'uid-ahmet',
        ownerDisplayLabel: 'Hijack',
        verificationStatus: 'VERIFIED',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
  });

  await runCheck('S643-01-C', 'BULGU-01', 'Yetkisiz yönetici (Manisa Müdürü) Kütahya profileLocks.ownerUid değiştirememeli', async () => {
    await assertFails(
      updateDoc(doc(dirBDb, 'units', UNIT_A_ID, 'profileLocks', 'ahmet_yilmaz'), {
        ownerUid: 'uid-outsider',
        updatedAt: serverTimestamp(),
      })
    );
  });

  await runCheck('S643-01-D', 'BULGU-01', 'Yetkili yönetici (Kütahya Müdürü) manualLinkApprovals kaydı olmadan ownerUid değiştirememeli', async () => {
    await assertFails(
      updateDoc(doc(dirADb, 'units', UNIT_A_ID, 'profileLocks', 'ahmet_yilmaz'), {
        ownerUid: 'uid-outsider',
        updatedAt: serverTimestamp(),
      })
    );
  });

  await runCheck('S643-01-E', 'BULGU-01', 'Yetkili yönetici kendi UID hesabını (self-claim) bağlayamamalı', async () => {
    const selfApprovalId = 'mla_self_claim_attack';
    await assertFails(
      runTransaction(dirADb, async (tx) => {
        tx.set(doc(dirADb, 'units', UNIT_A_ID, 'manualLinkApprovals', selfApprovalId), {
          approvalId: selfApprovalId,
          unitId: UNIT_A_ID,
          unitCode: UNIT_A_CODE,
          personnelKey: 'hasan_demir',
          personName: 'Hasan Demir',
          groupIdx: 0,
          targetOwnerUid: 'uid-dir-a',
          targetOwnerDisplayLabel: 'Self Claim',
          approvedByUid: 'uid-dir-a',
          approvedByEmail: unitADirectorDoc.email,
          reason: 'Self-claim denemesi',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        tx.set(doc(dirADb, 'units', UNIT_A_ID, 'profileLocks', 'hasan_demir'), {
          unitId: UNIT_A_ID,
          unitCode: UNIT_A_CODE,
          personKey: 'hasan_demir',
          personnelKey: 'hasan_demir',
          personName: 'Hasan Demir',
          groupIdx: 0,
          ownerUid: 'uid-dir-a',
          ownerDisplayLabel: 'Self Claim',
          verificationStatus: 'VERIFIED',
          manualApprovalId: selfApprovalId,
          approvedByUid: 'uid-dir-a',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      })
    );
  });

  await runCheck('S643-01-F', 'BULGU-01', 'Sahte (mevcut olmayan) manualApprovalId ile sahiplik devri reddedilmeli', async () => {
    await assertFails(
      updateDoc(doc(dirADb, 'units', UNIT_A_ID, 'profileLocks', 'ahmet_yilmaz'), {
        ownerUid: 'uid-outsider',
        manualApprovalId: 'mla_fake_nonexistent_id',
        approvedByUid: 'uid-dir-a',
        updatedAt: serverTimestamp(),
      })
    );
  });

  await runCheck('S643-01-G', 'BULGU-01', 'Grup 0 yöneticisi (GS0) Grup 2 personeline (Fatma Çelik) müdahale edememeli', async () => {
    const crossGroupApprovalId = 'mla_gs0_attack_g2';
    await assertFails(
      runTransaction(gs0ADb, async (tx) => {
        tx.set(doc(gs0ADb, 'units', UNIT_A_ID, 'manualLinkApprovals', crossGroupApprovalId), {
          approvalId: crossGroupApprovalId,
          unitId: UNIT_A_ID,
          unitCode: UNIT_A_CODE,
          personnelKey: 'fatma_celik',
          personName: 'Fatma Çelik',
          groupIdx: 2,
          targetOwnerUid: 'uid-outsider',
          targetOwnerDisplayLabel: 'Cross Group Attack',
          approvedByUid: 'uid-gs0-a',
          approvedByEmail: unitAGs0Doc.email,
          reason: 'Grup 0 -> Grup 2 müdahalesi',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        tx.update(doc(gs0ADb, 'units', UNIT_A_ID, 'profileLocks', 'fatma_celik'), {
          ownerUid: 'uid-outsider',
          manualApprovalId: crossGroupApprovalId,
          approvedByUid: 'uid-gs0-a',
          updatedAt: serverTimestamp(),
        });
      })
    );
    await assertFails(
      updateDoc(doc(gs0ADb, 'units', UNIT_A_ID, 'profileLocks', 'fatma_celik'), {
        ownerDisplayLabel: 'GS0 Yetkisiz Meta Değişikliği',
        updatedAt: serverTimestamp(),
      })
    );
  });

  await runCheck('S643-01-H', 'BULGU-01', 'Geçerli atomik manuel onay akışı çalışmalı ve mevcut approvalId ikinci kez replay edilememeli', async () => {
    setServiceRuntimeTestContext({
      db: dirADb,
      user: { uid: 'uid-dir-a', email: unitADirectorDoc.email, emailVerified: true },
    });
    try {
      const approved = await approveManualPersonnelAccountLinkInCloud({
        unitId: UNIT_A_ID,
        unitCode: UNIT_A_CODE,
        personName: 'Emre Öztürk',
        groupIdx: 3,
        targetOwnerUid: 'uid-emre',
        targetOwnerDisplayLabel: 'Emre Öztürk (Onaylı)',
        reason: 'Aşama 6.4A.3 geçerli manuel onay doğrulaması',
        callerAdminDoc: unitADirectorDoc,
      });
      if (approved.status !== 'VERIFIED' || !approved.manualApprovalId) {
        throw new Error('Geçerli manuel onay beklenen sonucu döndürmedi.');
      }
      // Replay of the SAME existing manualApprovalId to hijack another lock must FAIL
      await assertFails(
        updateDoc(doc(dirADb, 'units', UNIT_A_ID, 'profileLocks', 'ahmet_yilmaz'), {
          ownerUid: 'uid-outsider',
          manualApprovalId: approved.manualApprovalId,
          approvedByUid: 'uid-dir-a',
          updatedAt: serverTimestamp(),
        })
      );
      return `Onay ID=${approved.manualApprovalId} başarıyla işlendi ve replay reddedildi.`;
    } finally {
      setServiceRuntimeTestContext(null);
    }
  });

  // ==========================================================================
  // 2. BULGU-02: EXPRESS DAVET API GÜVENLİĞİ
  // ==========================================================================
  const tokenToUser: Record<string, { uid: string; email: string; emailVerified: boolean }> = {
    'tok-dir-a-1234567890': { uid: 'uid-dir-a', email: unitADirectorDoc.email, emailVerified: true },
    'tok-gs0-a-1234567890': { uid: 'uid-gs0-a', email: unitAGs0Doc.email, emailVerified: true },
    'tok-dir-b-1234567890': { uid: 'uid-dir-b', email: unitBDirectorDoc.email, emailVerified: true },
    'tok-mehmet-1234567890': { uid: 'uid-mehmet', email: 'mehmet.kaya@saglik.gov.tr', emailVerified: true },
    'tok-ayse-1234567890': { uid: 'uid-ayse', email: 'ayse.demir@saglik.gov.tr', emailVerified: true },
    'tok-burak-1234567890': { uid: 'uid-burak', email: 'burak.yildiz@saglik.gov.tr', emailVerified: true },
    'tok-deniz-1234567890': { uid: 'uid-deniz', email: 'deniz.aydin@saglik.gov.tr', emailVerified: true },
    'tok-zeynep-1234567890': { uid: 'uid-zeynep', email: 'zeynep.acar@saglik.gov.tr', emailVerified: true },
    'tok-elif-1234567890': { uid: 'uid-elif', email: 'elif.kurt@saglik.gov.tr', emailVerified: true },
    'tok-okan-1234567890': { uid: 'uid-okan', email: 'okan.sahin@saglik.gov.tr', emailVerified: true },
    'tok-outsider-1234567890': { uid: 'uid-outsider', email: 'outsider@gmail.com', emailVerified: true },
    'tok-selin-b-1234567890': { uid: 'uid-selin-b', email: 'selin@saglik.gov.tr', emailVerified: true },
  };

  function installServerOverrides(withFirestoreDb: boolean): void {
    setServerAdminTestOverrides({
      verifyIdToken: async (raw) => {
        const u = tokenToUser[raw];
        return u ? { ...u, rawToken: raw } : null;
      },
      fetchAdminDoc: async (email) => {
        if (email === unitADirectorDoc.email) return unitADirectorDoc;
        if (email === unitAGs0Doc.email) return unitAGs0Doc;
        if (email === unitBDirectorDoc.email) return unitBDirectorDoc;
        return null;
      },
      fetchUnitDoc: async (uId) => {
        if (uId === UNIT_A_ID) return unitAData;
        if (uId === UNIT_B_ID) return unitBData;
        return null;
      },
      resolveUserDb: withFirestoreDb ? (u) => dbByUid[u.uid] || null : undefined,
    });
  }

  resetInvitationEndpointSecurityStateForTests();
  installServerOverrides(true);

  await runCheck('S643-02-A', 'BULGU-02', 'Express create: Sahte targetScope (Manisa kapsamı gönderip Kütahya unitId hedefleme) reddedilmeli', async () => {
    const res = await handleServerCreatePersonnelInvitation({
      authHeader: 'Bearer tok-dir-b-1234567890',
      clientKey: '10.0.2.1',
      unitId: UNIT_A_ID,
      unitCode: UNIT_A_CODE,
      personName: 'Mehmet Kaya',
      groupIdx: 0,
      targetScope: {
        city: 'Manisa',
        unitId: UNIT_B_ID,
        unitCode: UNIT_B_CODE,
        institutionType: 'CAGRI_ALICI',
        groupIdx: 0,
      },
    });
    if (res.status !== 403 || res.body.allowed !== false) {
      throw new Error(`Beklenen 403, dönen status=${res.status}, body=${JSON.stringify(res.body)}`);
    }
  });

  await runCheck('S643-02-B', 'BULGU-02', 'Express create: Farklı kurumun unitId + sahte unitCode kombinasyonu reddedilmeli', async () => {
    const res1 = await handleServerCreatePersonnelInvitation({
      authHeader: 'Bearer tok-dir-a-1234567890',
      clientKey: '10.0.2.2',
      unitId: UNIT_B_ID,
      unitCode: UNIT_B_CODE,
      personName: 'Selin Yavuz',
      groupIdx: 0,
    });
    const res2 = await handleServerCreatePersonnelInvitation({
      authHeader: 'Bearer tok-dir-a-1234567890',
      clientKey: '10.0.2.3',
      unitId: UNIT_A_ID,
      unitCode: 'SAHTE999',
      personName: 'Mehmet Kaya',
      groupIdx: 0,
    });
    if (res1.status !== 403 || res2.status !== 403) {
      throw new Error(`Beklenen 403/403, dönen ${res1.status}/${res2.status}`);
    }
  });

  await runCheck('S643-02-C', 'BULGU-02', 'Express create: Grup 0 yöneticisinin Grup 2 personeline davet üretmesi reddedilmeli', async () => {
    const res = await handleServerCreatePersonnelInvitation({
      authHeader: 'Bearer tok-gs0-a-1234567890',
      clientKey: '10.0.2.4',
      unitId: UNIT_A_ID,
      unitCode: UNIT_A_CODE,
      personName: 'Zeynep Acar',
      groupIdx: 2,
    });
    if (res.status !== 403) {
      throw new Error(`Beklenen 403, dönen ${res.status}: ${JSON.stringify(res.body)}`);
    }
  });

  await runCheck('S643-02-D', 'BULGU-02', 'Express create: Resmi personel listesinde olmayan kişiye davet oluşturma reddedilmeli', async () => {
    const res = await handleServerCreatePersonnelInvitation({
      authHeader: 'Bearer tok-dir-a-1234567890',
      clientKey: '10.0.2.5',
      unitId: UNIT_A_ID,
      unitCode: UNIT_A_CODE,
      personName: 'Hayalet Personel',
      groupIdx: 0,
    });
    if (res.status !== 400 || res.body.code !== 'PERSONNEL_NOT_FOUND') {
      throw new Error(`Beklenen 400 PERSONNEL_NOT_FOUND, dönen ${res.status} ${String(res.body.code)}`);
    }
  });

  await runCheck('S643-02-E', 'BULGU-02', 'Express consume: Rastgele/üretilmemiş token ve başka kurum daveti reddedilmeli', async () => {
    const randomToken = generateSecureInvitationToken(32);
    const resFake = await handleServerConsumePersonnelInvitation({
      authHeader: 'Bearer tok-mehmet-1234567890',
      clientKey: '10.0.2.6',
      unitId: UNIT_A_ID,
      unitCode: UNIT_A_CODE,
      personName: 'Mehmet Kaya',
      groupIdx: 0,
      invitationToken: randomToken,
    });
    if (resFake.status !== 400) {
      throw new Error(`Sahte token kabul edildi veya yanlış kod döndü: ${resFake.status} ${JSON.stringify(resFake.body)}`);
    }

    // Create legitimate invitation in Unit B for Mert Korkmaz, try consuming on Unit A
    const invB = await handleServerCreatePersonnelInvitation({
      authHeader: 'Bearer tok-dir-b-1234567890',
      clientKey: '10.0.2.7',
      unitId: UNIT_B_ID,
      unitCode: UNIT_B_CODE,
      personName: 'Mert Korkmaz',
      groupIdx: 1,
    });
    if (invB.status !== 200 || typeof invB.body.rawToken !== 'string') {
      throw new Error(`Unit B daveti üretilemedi: ${invB.status}`);
    }
    const resCrossUnit = await handleServerConsumePersonnelInvitation({
      authHeader: 'Bearer tok-mehmet-1234567890',
      clientKey: '10.0.2.8',
      unitId: UNIT_A_ID,
      unitCode: UNIT_A_CODE,
      personName: 'Mehmet Kaya',
      groupIdx: 0,
      invitationToken: invB.body.rawToken,
    });
    if (resCrossUnit.status !== 400) {
      throw new Error(`Başka kurum daveti reddedilmedi: ${resCrossUnit.status}`);
    }
  });

  await runCheck('S643-02-F', 'BULGU-02', 'Express consume: Aynı daveti iki hesapla eşzamanlı tüketmede yalnızca biri başarılı olmalı', async () => {
    const created = await handleServerCreatePersonnelInvitation({
      authHeader: 'Bearer tok-dir-a-1234567890',
      clientKey: '10.0.2.9',
      unitId: UNIT_A_ID,
      unitCode: UNIT_A_CODE,
      personName: 'Ayşe Demir',
      groupIdx: 1,
    });
    if (created.status !== 200 || typeof created.body.rawToken !== 'string') {
      throw new Error(`Davet üretilemedi: ${created.status}`);
    }
    const rawToken = created.body.rawToken;
    const [r1, r2] = await Promise.all([
      handleServerConsumePersonnelInvitation({
        authHeader: 'Bearer tok-ayse-1234567890',
        clientKey: '10.0.2.10',
        unitId: UNIT_A_ID,
        unitCode: UNIT_A_CODE,
        personName: 'Ayşe Demir',
        groupIdx: 1,
        invitationToken: rawToken,
      }),
      handleServerConsumePersonnelInvitation({
        authHeader: 'Bearer tok-outsider-1234567890',
        clientKey: '10.0.2.11',
        unitId: UNIT_A_ID,
        unitCode: UNIT_A_CODE,
        personName: 'Ayşe Demir',
        groupIdx: 1,
        invitationToken: rawToken,
      }),
    ]);
    const okCount = [r1, r2].filter((r) => r.status === 200).length;
    if (okCount !== 1) {
      throw new Error(`Eşzamanlı tüketimde beklenen 1 başarı yerine ${okCount} başarı oluştu: r1=${r1.status}(${r1.body.code}), r2=${r2.status}(${r2.body.code})`);
    }
    return `r1=${r1.status}, r2=${r2.status} (tam 1 başarı).`;
  });

  await runCheck('S643-02-G', 'BULGU-02', 'Express consume: Süresi dolmuş (EXPIRED) ve iptal edilmiş (REVOKED) davetler reddedilmeli', async () => {
    // 1) Expired invitation (expiresInMs = 1000ms -> wait 1200ms)
    const expInv = await handleServerCreatePersonnelInvitation({
      authHeader: 'Bearer tok-dir-a-1234567890',
      clientKey: '10.0.2.12',
      unitId: UNIT_A_ID,
      unitCode: UNIT_A_CODE,
      personName: 'Burak Yıldız',
      groupIdx: 1,
      expiresInMs: 1000,
    });
    if (expInv.status !== 200 || typeof expInv.body.rawToken !== 'string') {
      throw new Error(`Kısa ömürlü davet üretilemedi: ${expInv.status}`);
    }
    await new Promise((resolve) => setTimeout(resolve, 1250));
    const resExp = await handleServerConsumePersonnelInvitation({
      authHeader: 'Bearer tok-burak-1234567890',
      clientKey: '10.0.2.13',
      unitId: UNIT_A_ID,
      unitCode: UNIT_A_CODE,
      personName: 'Burak Yıldız',
      groupIdx: 1,
      invitationToken: expInv.body.rawToken,
    });
    if (resExp.status !== 409 || resExp.body.code !== 'INVITATION_EXPIRED') {
      throw new Error(`Süresi dolmuş davet beklenen 409 INVITATION_EXPIRED dönmedi: ${resExp.status} ${JSON.stringify(resExp.body)}`);
    }

    // 2) Revoked invitation
    const revInv = await handleServerCreatePersonnelInvitation({
      authHeader: 'Bearer tok-dir-a-1234567890',
      clientKey: '10.0.2.14',
      unitId: UNIT_A_ID,
      unitCode: UNIT_A_CODE,
      personName: 'Deniz Aydın',
      groupIdx: 1,
    });
    if (revInv.status !== 200 || typeof revInv.body.rawToken !== 'string') {
      throw new Error(`İptal edilecek davet üretilemedi: ${revInv.status}`);
    }
    setServiceRuntimeTestContext({
      db: dirADb,
      user: { uid: 'uid-dir-a', email: unitADirectorDoc.email, emailVerified: true },
    });
    try {
      await revokePersonnelInvitationInCloud({
        unitId: UNIT_A_ID,
        rawToken: revInv.body.rawToken,
        callerAdminDoc: unitADirectorDoc,
      });
    } finally {
      setServiceRuntimeTestContext(null);
    }
    const resRev = await handleServerConsumePersonnelInvitation({
      authHeader: 'Bearer tok-deniz-1234567890',
      clientKey: '10.0.2.15',
      unitId: UNIT_A_ID,
      unitCode: UNIT_A_CODE,
      personName: 'Deniz Aydın',
      groupIdx: 1,
      invitationToken: revInv.body.rawToken,
    });
    if (resRev.status !== 409 || resRev.body.code !== 'INVITATION_REVOKED') {
      throw new Error(`İptal edilmiş davet beklenen 409 INVITATION_REVOKED dönmedi: ${resRev.status} ${JSON.stringify(resRev.body)}`);
    }
  });

  await runCheck(
    'S643-02-H',
    'BULGU-02',
    'Üretim HTTP Express çağrı yolu (test db enjeksiyonu olmadan) gerçekten Firestore davet ve profileLocks belgelerini yazmalı',
    async () => {
      // Simulate real Express HTTP route (server.ts:3625-3668) where params.db is undefined and resolveUserDb is NOT injected
      installServerOverrides(false);
      try {
        const resCreate = await handleServerCreatePersonnelInvitation({
          authHeader: 'Bearer tok-dir-a-1234567890',
          clientKey: '10.0.2.16',
          unitId: UNIT_A_ID,
          unitCode: UNIT_A_CODE,
          personName: 'Okan Şahin',
          groupIdx: 3,
        });
        if (resCreate.status !== 200 || typeof resCreate.body.tokenHash !== 'string' || typeof resCreate.body.rawToken !== 'string') {
          throw new Error(`Create çağrısı beklenmedik hata verdi: ${resCreate.status}`);
        }
        const tokenHash = resCreate.body.tokenHash;
        const rawToken = resCreate.body.rawToken;

        let invExistsInFirestore = false;
        let lockExistsInFirestore = false;
        await testEnv.withSecurityRulesDisabled(async (ctx) => {
          const snap = await getDoc(doc(ctx.firestore(), 'units', UNIT_A_ID, 'personnelInvitations', tokenHash));
          invExistsInFirestore = snap.exists();
        });

        const resConsume = await handleServerConsumePersonnelInvitation({
          authHeader: 'Bearer tok-okan-1234567890',
          clientKey: '10.0.2.17',
          unitId: UNIT_A_ID,
          unitCode: UNIT_A_CODE,
          personName: 'Okan Şahin',
          groupIdx: 3,
          invitationToken: rawToken,
        });
        await testEnv.withSecurityRulesDisabled(async (ctx) => {
          const snap = await getDoc(doc(ctx.firestore(), 'units', UNIT_A_ID, 'profileLocks', 'okan_sahin'));
          lockExistsInFirestore = snap.exists();
        });

        if (!invExistsInFirestore || !lockExistsInFirestore) {
          throw new Error(
            `ÜRETİM AÇIĞI DOĞRULANDI: Express HTTP rotalarında (server.ts:3625-3668) params.db geçilmediği ve resolveServerFirestoreForUser yalnızca test override'larına baktığı için activeDb=null olmakta; create (status=${resCreate.status}) Firestore'a davet belgesi yazmamış (invExists=${invExistsInFirestore}) ve consume (status=${resConsume.status}) Firestore'da profileLocks/userProfiles oluşturmamıştır (lockExists=${lockExistsInFirestore}) — yalnızca process-içi bellek Map'i güncellenmiştir!`
          );
        }
      } finally {
        installServerOverrides(true);
      }
    },
    true
  );

  // ==========================================================================
  // 3. BULGU-03: USERPROFILES VERİ BÜTÜNLÜĞÜ VE OKUMA İZOLASYONU
  // ==========================================================================
  await runCheck('S643-03-A', 'BULGU-03', 'Önceden profili olan kullanıcıya yönetici manuel eşleştirme yaptığında tüm tercihler ve createdAt korunmalı', async () => {
    // 1) User Elif Kurt creates her own pre-existing profile with custom preferences
    await assertSucceeds(
      setDoc(doc(elifDb, 'userProfiles', 'uid-elif'), {
        ownerUid: 'uid-elif',
        activeUnitId: '',
        activeUnitCity: 'Kütahya',
        appRoleMode: 'personnel',
        workerName: '',
        myGroupIdx: 0,
        verificationStatus: 'UNVERIFIED',
        kvkkAccepted: true,
        theme: 'ocean-night',
        defaultStartTab: 'calendar',
        deletedAnnouncementIds: ['ann-101', 'ann-102'],
        deletedRejectedReqIds: ['rej-55'],
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
    const beforeSnap = await getDoc(doc(elifDb, 'userProfiles', 'uid-elif'));
    const beforeCreatedAtMs = (beforeSnap.data()?.createdAt as Timestamp).toMillis();

    // 2) Authorized Kütahya Director performs manual approval linking
    setServiceRuntimeTestContext({
      db: dirADb,
      user: { uid: 'uid-dir-a', email: unitADirectorDoc.email, emailVerified: true },
    });
    try {
      await approveManualPersonnelAccountLinkInCloud({
        unitId: UNIT_A_ID,
        unitCode: UNIT_A_CODE,
        personName: 'Elif Kurt',
        groupIdx: 3,
        targetOwnerUid: 'uid-elif',
        targetOwnerDisplayLabel: 'Elif Kurt (Onaylı)',
        reason: 'Önceden mevcut profil koruma doğrulaması',
        callerAdminDoc: unitADirectorDoc,
      });
    } finally {
      setServiceRuntimeTestContext(null);
    }

    const afterSnap = await getDoc(doc(elifDb, 'userProfiles', 'uid-elif'));
    const after = afterSnap.data();
    if (!after) throw new Error('Profil bulunamadı.');
    if ((after.createdAt as Timestamp).toMillis() !== beforeCreatedAtMs) {
      throw new Error('createdAt değişti!');
    }
    if (
      after.theme !== 'ocean-night' ||
      after.defaultStartTab !== 'calendar' ||
      after.kvkkAccepted !== true ||
      JSON.stringify(after.deletedAnnouncementIds) !== JSON.stringify(['ann-101', 'ann-102']) ||
      JSON.stringify(after.deletedRejectedReqIds) !== JSON.stringify(['rej-55'])
    ) {
      throw new Error(`Kullanıcı tercihleri bozuldu: ${JSON.stringify(after)}`);
    }
    if (after.verificationStatus !== 'VERIFIED' || after.personnelKey !== 'elif_kurt' || after.myGroupIdx !== 3) {
      throw new Error('Eşleştirme alanları doğru yazılmadı.');
    }
  });

  await runCheck('S643-03-B', 'BULGU-03', 'Yetkisiz yönetici (Manisa Müdürü) doğrulanmış Kütahya personelinin userProfiles belgesini okuyamamalı', async () => {
    await assertFails(getDoc(doc(dirBDb, 'userProfiles', 'uid-elif')));
    await assertFails(getDoc(doc(gs0ADb, 'userProfiles', 'uid-elif'))); // Group 0 GS cannot read Group 3 Elif
  });

  await runCheck(
    'S643-03-C',
    'BULGU-03',
    'Yetkisiz / başka ildeki yönetici (Manisa Müdürü) henüz eşleşmemiş (UNVERIFIED / activeUnitId="") kullanıcının userProfiles belgesini okuyamamalı',
    async () => {
      // Seed an unlinked user profile belonging to a Kütahya user (not yet linked to any unit)
      await assertSucceeds(
        setDoc(doc(zeynepDb, 'userProfiles', 'uid-zeynep'), {
          ownerUid: 'uid-zeynep',
          activeUnitId: '',
          activeUnitCity: 'Kütahya',
          appRoleMode: 'personnel',
          workerName: 'Zeynep Acar',
          myGroupIdx: 2,
          verificationStatus: 'UNVERIFIED',
          kvkkAccepted: true,
          theme: 'emerald',
          defaultStartTab: 'home',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
      // Manisa Unit B Director (out of scope!) tries to read uid-zeynep's userProfiles doc
      let crossCityReadSucceeded = false;
      try {
        const snap = await getDoc(doc(dirBDb, 'userProfiles', 'uid-zeynep'));
        crossCityReadSucceeded = snap.exists();
      } catch {
        crossCityReadSucceeded = false;
      }
      if (crossCityReadSucceeded) {
        throw new Error(
          'GÜVENLİK AÇIĞI DOĞRULANDI (firestore.rules:1408-1417): hasAuthorizedAdminDoc() olan HERHANGİ bir yönetici (başka il/kurumdaki Manisa Müdürü veya personnel yetkisi olmayan yönetici dahil), activeUnitId=="" veya verificationStatus!="VERIFIED" olan TÜM kullanıcıların /userProfiles/{userId} belgelerini doğrudan okuyabilmektedir!'
        );
      }
    },
    true
  );

  // ==========================================================================
  // 4. BULGU-04: RATE LIMIT VE REPLAY GÜVENLİĞİ
  // ==========================================================================
  resetInvitationEndpointSecurityStateForTests();
  installServerOverrides(true);

  await runCheck('S643-04-A', 'BULGU-04', 'İki bağımsız controller örneği (Firestore Emulator destekli): Aynı UID + farklı IP ile 10 istek sonrası 11. istek 429 dönmeli', async () => {
    const instA = createServerInvitationControllerInstance('cloud-run-a');
    const instB = createServerInvitationControllerInstance('cloud-run-b');
    const fakeTok = generateSecureInvitationToken(32);
    const rlUid = 'uid-rl-multi-instance';
    const rlDb = testEnv
      .authenticatedContext(rlUid, { email: 'rl.multi@saglik.gov.tr', email_verified: true })
      .firestore() as unknown as Firestore;
    dbByUid[rlUid] = rlDb;
    tokenToUser['tok-rl-multi-1234567'] = { uid: rlUid, email: 'rl.multi@saglik.gov.tr', emailVerified: true };

    for (let i = 1; i <= 10; i++) {
      const inst = i % 2 === 1 ? instA : instB;
      const r = await inst.handleConsumePersonnelInvitation({
        authHeader: 'Bearer tok-rl-multi-1234567',
        clientKey: `192.168.40.${i}`, // different IP each time
        unitId: UNIT_A_ID,
        unitCode: UNIT_A_CODE,
        personName: 'Mehmet Kaya',
        groupIdx: 0,
        invitationToken: fakeTok,
      });
      if (r.status === 429) {
        throw new Error(`10 sınırından önce (${i}. istek) 429 döndü!`);
      }
    }
    const r11 = await instB.handleConsumePersonnelInvitation({
      authHeader: 'Bearer tok-rl-multi-1234567',
      clientKey: '192.168.40.99',
      unitId: UNIT_A_ID,
      unitCode: UNIT_A_CODE,
      personName: 'Mehmet Kaya',
      groupIdx: 0,
      invitationToken: fakeTok,
    });
    if (r11.status !== 429) {
      throw new Error(`11. istekte 429 bekleniyordu, dönen: ${r11.status}`);
    }
  });

  await runCheck('S643-04-B', 'BULGU-04', 'İki bağımsız controller örneği: Aynı IP + farklı UID ile 10 istek sonrası 11. istek 429 dönmeli', async () => {
    const instA = createServerInvitationControllerInstance('cloud-run-ip-a');
    const instB = createServerInvitationControllerInstance('cloud-run-ip-b');
    const sharedIp = '203.0.113.77';
    const fakeTok = generateSecureInvitationToken(32);
    const rotatingTokens = [
      'tok-mehmet-1234567890',
      'tok-ayse-1234567890',
      'tok-burak-1234567890',
      'tok-deniz-1234567890',
      'tok-zeynep-1234567890',
      'tok-elif-1234567890',
      'tok-okan-1234567890',
      'tok-selin-b-1234567890',
      'tok-dir-a-1234567890',
      'tok-gs0-a-1234567890',
    ];

    for (let i = 0; i < 10; i++) {
      const inst = i % 2 === 0 ? instA : instB;
      const r = await inst.handleConsumePersonnelInvitation({
        authHeader: `Bearer ${rotatingTokens[i]}`,
        clientKey: sharedIp,
        unitId: UNIT_A_ID,
        unitCode: UNIT_A_CODE,
        personName: 'Mehmet Kaya',
        groupIdx: 0,
        invitationToken: fakeTok,
      });
      if (r.status === 429) {
        throw new Error(`IP sınırından önce (${i + 1}. istek) 429 döndü!`);
      }
    }
    const r11 = await instB.handleConsumePersonnelInvitation({
      authHeader: 'Bearer tok-dir-b-1234567890',
      clientKey: sharedIp,
      unitId: UNIT_A_ID,
      unitCode: UNIT_A_CODE,
      personName: 'Mehmet Kaya',
      groupIdx: 0,
      invitationToken: fakeTok,
    });
    if (r11.status !== 429) {
      throw new Error(`Aynı IP 11. istekte 429 bekleniyordu, dönen: ${r11.status}`);
    }
  });

  await runCheck('S643-04-C', 'BULGU-04', 'Aynı requestNonce ikinci kez kullanıldığında ve eşzamanlı nonce yarışında yalnızca 1 işlem başarılı olmalı', async () => {
    const instA = createServerInvitationControllerInstance('cloud-run-nonce-a');
    const instB = createServerInvitationControllerInstance('cloud-run-nonce-b');
    const nonceSeq = `nonce-seq-${Date.now()}`;

    const first = await instA.handleCreatePersonnelInvitation({
      authHeader: 'Bearer tok-dir-a-1234567890',
      clientKey: '10.4.0.1',
      unitId: UNIT_A_ID,
      unitCode: UNIT_A_CODE,
      personName: 'Hasan Demir',
      groupIdx: 0,
      requestNonce: nonceSeq,
    });
    const replay = await instB.handleCreatePersonnelInvitation({
      authHeader: 'Bearer tok-dir-a-1234567890',
      clientKey: '10.4.0.2',
      unitId: UNIT_A_ID,
      unitCode: UNIT_A_CODE,
      personName: 'Hasan Demir',
      groupIdx: 0,
      requestNonce: nonceSeq,
    });
    if (first.status !== 200 || replay.status !== 409) {
      throw new Error(`Sıralı nonce testi hatalı: first=${first.status}, replay=${replay.status}`);
    }

    const raceNonce = `nonce-race-${Date.now()}`;
    const [race1, race2] = await Promise.all([
      instA.handleCreatePersonnelInvitation({
        authHeader: 'Bearer tok-dir-a-1234567890',
        clientKey: '10.4.0.3',
        unitId: UNIT_A_ID,
        unitCode: UNIT_A_CODE,
        personName: 'Mehmet Kaya',
        groupIdx: 0,
        requestNonce: raceNonce,
      }),
      instB.handleCreatePersonnelInvitation({
        authHeader: 'Bearer tok-dir-a-1234567890',
        clientKey: '10.4.0.4',
        unitId: UNIT_A_ID,
        unitCode: UNIT_A_CODE,
        personName: 'Mehmet Kaya',
        groupIdx: 0,
        requestNonce: raceNonce,
      }),
    ]);
    const okCount = [race1, race2].filter((r) => r.status === 200).length;
    const conflictCount = [race1, race2].filter((r) => r.status === 409).length;
    if (okCount !== 1 || conflictCount !== 1) {
      throw new Error(`Eşzamanlı nonce yarışı beklenen 1x200 + 1x409 değil: race1=${race1.status}, race2=${race2.status}`);
    }
  });

  await runCheck('S643-04-D', 'BULGU-04', 'Yerel önbellek boyutu (max 256) ve TTL temizliği sınır içinde kalmalı', async () => {
    const inst = createServerInvitationControllerInstance('cloud-run-mem');
    // Send 280 distinct IP buckets (without Firestore db to stress local cache eviction fast)
    installServerOverrides(false);
    try {
      for (let i = 0; i < 280; i++) {
        await inst.handleCreatePersonnelInvitation({
          authHeader: '', // rejected after IP rate limit check -> populates localRateCache
          clientKey: `198.51.100.${Math.floor(i / 256)}.${i % 256}`,
          unitId: UNIT_A_ID,
          unitCode: UNIT_A_CODE,
          personName: 'Mehmet Kaya',
          groupIdx: 0,
        });
      }
      const stats = inst.getLocalCacheStats();
      if (stats.rateCacheSize > stats.maxEntries || stats.maxEntries !== 256) {
        throw new Error(`Önbellek sınırı aşıldı: ${JSON.stringify(stats)}`);
      }
      return `rateCacheSize=${stats.rateCacheSize} <= maxEntries=${stats.maxEntries}`;
    } finally {
      installServerOverrides(true);
    }
  });

  await runCheck(
    'S643-04-E',
    'BULGU-04',
    'İstemci (sıradan veya doğrulanmamış kullanıcı) Firestore /securityRateLimits ve /securityReplayNonces koleksiyonlarına doğrudan okuyup/yazamamalı',
    async () => {
      const victimBucketId = sanitizeSecurityDocIdForAudit('inv_consume_uid', 'uid-fresh-victim-dos');
      const attackerNonceId = sanitizeSecurityDocIdForAudit('inv_consume_nonce', 'prepoisoned-nonce-1');
      const breaches: string[] = [];

      // 1) Direct client write to /securityRateLimits with year-2286 expiresAtMs (permanent DoS!)
      try {
        await setDoc(doc(unverifiedDb, 'securityRateLimits', victimBucketId), {
          bucketId: victimBucketId,
          scopeType: 'UID',
          count: 1,
          windowStartMs: Date.now(),
          expiresAtMs: 9999999999999,
          updatedAt: serverTimestamp(),
        });
        breaches.push('unverifiedDb /securityRateLimits create BAŞARILI (expiresAtMs=9999999999999 kalıcı DoS zehirlemesi!)');
        // Also increment count repeatedly directly from client!
        await updateDoc(doc(unverifiedDb, 'securityRateLimits', victimBucketId), {
          count: 2,
          updatedAt: serverTimestamp(),
        });
        breaches.push('unverifiedDb /securityRateLimits update BAŞARILI (kurban kotasını yapay olarak tüketme!)');
      } catch {
        // expected denial
      }

      // 2) Direct client read of /securityRateLimits
      try {
        const snap = await getDoc(doc(outsiderDb, 'securityRateLimits', victimBucketId));
        if (snap.exists()) {
          breaches.push('outsiderDb /securityRateLimits get BAŞARILI');
        }
      } catch {
        // expected denial
      }

      // 3) Direct client write to /securityReplayNonces
      try {
        await setDoc(doc(unverifiedDb, 'securityReplayNonces', attackerNonceId), {
          nonceId: attackerNonceId,
          uid: 'uid-unverified',
          endpoint: '/api/personnel/invitations/consume',
          expiresAtMs: 9999999999999,
          createdAt: serverTimestamp(),
        });
        breaches.push('unverifiedDb /securityReplayNonces create BAŞARILI');
      } catch {
        // expected denial
      }

      // 4) Direct client read of another user's nonce in /securityReplayNonces
      try {
        const snap = await getDoc(doc(outsiderDb, 'securityReplayNonces', attackerNonceId));
        if (snap.exists()) {
          breaches.push('outsiderDb başka kullanıcının /securityReplayNonces belgesini okudu (get BAŞARILI)');
        }
      } catch {
        // expected denial
      }

      if (breaches.length > 0) {
        throw new Error(
          `KRİTİK/YÜKSEK GÜVENLİK AÇIĞI DOĞRULANDI (firestore.rules:2538-2587): İstemciler güvenlik koleksiyonlarına doğrudan erişebilmektedir -> ${breaches.join(' | ')}`
        );
      }
    },
    true
  );

  // ==========================================================================
  // 5. BULGU-05: DAVET BELGESİ GİZLİLİĞİ VE proofTokenHash SALDIRISI
  // ==========================================================================
  let mehmetTokenHash = '';
  let mehmetRawToken = '';

  await runCheck('S643-05-A', 'BULGU-05', 'Kurum dışı doğrulanmış kullanıcı (Unit B personeli) ve başka personele bağlı Unit A kullanıcısı ACTIVE daveti okuyamamalı', async () => {
    setServiceRuntimeTestContext({
      db: dirADb,
      user: { uid: 'uid-dir-a', email: unitADirectorDoc.email, emailVerified: true },
    });
    try {
      const inv = await createPersonnelInvitationInCloud({
        unitId: UNIT_A_ID,
        unitCode: UNIT_A_CODE,
        personName: 'Mehmet Kaya',
        groupIdx: 0,
        revokeExistingActive: true,
        callerAdminDoc: unitADirectorDoc,
      });
      mehmetTokenHash = inv.tokenHash;
      mehmetRawToken = inv.rawToken;
    } finally {
      setServiceRuntimeTestContext(null);
    }

    // Unit B bound user (uid-selin-b) tries to read Unit A ACTIVE invitation -> MUST FAIL
    await assertFails(getDoc(doc(selinBDb, 'units', UNIT_A_ID, 'personnelInvitations', mehmetTokenHash)));
    // Unit A user bound to Ahmet Yılmaz tries to read Mehmet Kaya's ACTIVE invitation -> MUST FAIL
    await assertFails(getDoc(doc(ahmetDb, 'units', UNIT_A_ID, 'personnelInvitations', mehmetTokenHash)));
    // Out-of-scope admin (Manisa Director) tries to LIST Unit A invitations -> MUST FAIL
    await assertFails(
      getDocs(
        query(collection(dirBDb, 'units', UNIT_A_ID, 'personnelInvitations'), where('unitId', '==', UNIT_A_ID))
      )
    );
    // Scoped authorized admin (Kütahya Director & GS0) CAN read Mehmet Kaya's (Group 0) invitation
    await assertSucceeds(getDoc(doc(dirADb, 'units', UNIT_A_ID, 'personnelInvitations', mehmetTokenHash)));
    await assertSucceeds(getDoc(doc(gs0ADb, 'units', UNIT_A_ID, 'personnelInvitations', mehmetTokenHash)));

    // Now check if out-of-scope admin WITHOUT a /userProfiles doc (dirBDb) can direct-GET an ACTIVE invitation
    let outOfScopeAdminActiveGetSucceeded = false;
    try {
      const snap = await getDoc(doc(dirBDb, 'units', UNIT_A_ID, 'personnelInvitations', mehmetTokenHash));
      outOfScopeAdminActiveGetSucceeded = snap.exists();
    } catch {
      outOfScopeAdminActiveGetSucceeded = false;
    }
    if (outOfScopeAdminActiveGetSucceeded) {
      return 'KISMI NOT: Unit B bağlı personeli (selinBDb), başka personele bağlı Unit A kullanıcısı (ahmetDb) ve yetkisiz yönetici LIST sorgusu ENGELLENDİ; ancak /userProfiles belgesi henüz olmayan herhangi bir doğrulanmış kullanıcı/kapsam dışı yönetici (dirBDb) 256-bit tokenHash biliniyorsa ACTIVE davete get yapabilmektedir (ilk kullanım/tüketim akışı gereği).';
    }
  });

  await runCheck('S643-05-B', 'BULGU-05', 'Davet belgesinde createdByEmail ve createdByUid bulunmamalı; createdByEmail yazımı Rules tarafından reddedilmeli', async () => {
    let rawInvData: Record<string, unknown> | undefined;
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const snap = await getDoc(doc(ctx.firestore(), 'units', UNIT_A_ID, 'personnelInvitations', mehmetTokenHash));
      rawInvData = snap.data() as Record<string, unknown> | undefined;
    });
    if (!rawInvData) throw new Error('Davet belgesi bulunamadı.');
    if ('createdByEmail' in rawInvData || 'createdByUid' in rawInvData) {
      throw new Error(`Yasaklı alanlar mevcut: ${JSON.stringify(Object.keys(rawInvData))}`);
    }
    const badHash = crypto.createHash('sha256').update('bad-email-field-probe', 'utf8').digest('hex');
    await assertFails(
      setDoc(doc(dirADb, 'units', UNIT_A_ID, 'personnelInvitations', badHash), {
        unitId: UNIT_A_ID,
        unitCode: UNIT_A_CODE,
        personnelKey: 'hasan_demir',
        personName: 'Hasan Demir',
        groupIdx: 0,
        tokenHash: badHash,
        status: 'ACTIVE',
        expiresAtMs: Date.now() + 60_000,
        createdByEmail: unitADirectorDoc.email,
        consumedByUid: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
  });

  await runCheck('S643-05-C', 'BULGU-05', 'CONSUMED davet yabancı UID tarafından okunamamalı; yalnızca tüketen UID ve yetkili yönetici okuyabilmeli; profileLocks.proofTokenHash saldırısı engellenmeli', async () => {
    // Mehmet Kaya consumes his invitation
    setServiceRuntimeTestContext({
      db: mehmetDb,
      user: { uid: 'uid-mehmet', email: 'mehmet.kaya@saglik.gov.tr', emailVerified: true },
    });
    try {
      await consumePersonnelInvitationInCloud({
        unitId: UNIT_A_ID,
        unitCode: UNIT_A_CODE,
        personName: 'Mehmet Kaya',
        groupIdx: 0,
        invitationToken: mehmetRawToken,
      });
    } finally {
      setServiceRuntimeTestContext(null);
    }

    // Stage 6.4A.4 (YENİ-BULGU-06): Unauthenticated attacker can NO LONGER read profileLocks/{personKey} at all!
    await assertFails(getDoc(doc(unauthDb, 'units', UNIT_A_ID, 'profileLocks', 'mehmet_kaya')));
    // Even if an attacker somehow knew mehmetTokenHash, they must STILL be denied reading CONSUMED invitation!
    const extractedHash = mehmetTokenHash;

    // Foreign UID (outsiderDb, selinBDb, ahmetDb) and unauthDb try reading CONSUMED invitation via extractedHash
    await assertFails(getDoc(doc(outsiderDb, 'units', UNIT_A_ID, 'personnelInvitations', extractedHash)));
    await assertFails(getDoc(doc(selinBDb, 'units', UNIT_A_ID, 'personnelInvitations', extractedHash)));
    await assertFails(getDoc(doc(ahmetDb, 'units', UNIT_A_ID, 'personnelInvitations', extractedHash)));
    await assertFails(getDoc(doc(unauthDb, 'units', UNIT_A_ID, 'personnelInvitations', extractedHash)));

    // Consuming UID (mehmetDb) and authorized admin (dirADb, gs0ADb) CAN read
    await assertSucceeds(getDoc(doc(mehmetDb, 'units', UNIT_A_ID, 'personnelInvitations', extractedHash)));
    await assertSucceeds(getDoc(doc(dirADb, 'units', UNIT_A_ID, 'personnelInvitations', extractedHash)));
    await assertSucceeds(getDoc(doc(gs0ADb, 'units', UNIT_A_ID, 'personnelInvitations', extractedHash)));

    // Also verify unauthenticated read on Elif Kurt's profileLock is blocked (YENİ-BULGU-06),
    // and even with known manualApprovalId, foreign read of manualLinkApprovals MUST FAIL
    await assertFails(getDoc(doc(unauthDb, 'units', UNIT_A_ID, 'profileLocks', 'elif_kurt')));
    const elifLockSnap = await getDoc(doc(dirADb, 'units', UNIT_A_ID, 'profileLocks', 'elif_kurt'));
    const manualId = elifLockSnap.data()?.manualApprovalId as string;
    await assertFails(getDoc(doc(outsiderDb, 'units', UNIT_A_ID, 'manualLinkApprovals', manualId)));

    return 'CONSUMED davet, manualLinkApprovals ve profileLocks yabancı/anonim erişime kapalı.';
  });

  // ==========================================================================
  // 6. BULGU-06: GRUP TUTARLILIĞI
  // ==========================================================================
  await runCheck('S643-06-A', 'BULGU-06', 'userProfiles.myGroupIdx değeri profileLocks.groupIdx değerinden farklı yazılamamalı', async () => {
    await assertFails(
      updateDoc(doc(ahmetDb, 'userProfiles', 'uid-ahmet'), {
        myGroupIdx: 2,
        groupIdx: 2,
        updatedAt: serverTimestamp(),
      })
    );
    await assertFails(
      updateDoc(doc(ahmetDb, 'userProfiles', 'uid-ahmet'), {
        myGroupIdx: 0,
        groupIdx: 2, // mismatch between myGroupIdx and groupIdx
        updatedAt: serverTimestamp(),
      })
    );
  });

  await runCheck('S643-06-B', 'BULGU-06', 'Aynı transaction içinde tutarsız groupIdx/myGroupIdx oluşturma (getAfter atlatma denemesi) reddedilmeli', async () => {
    // Create invitation for Canan Yılmazer (Group 2)
    setServiceRuntimeTestContext({
      db: dirADb,
      user: { uid: 'uid-dir-a', email: unitADirectorDoc.email, emailVerified: true },
    });
    let cananHash = '';
    try {
      const inv = await createPersonnelInvitationInCloud({
        unitId: UNIT_A_ID,
        unitCode: UNIT_A_CODE,
        personName: 'Canan Yılmazer',
        groupIdx: 2,
        revokeExistingActive: true,
        callerAdminDoc: unitADirectorDoc,
      });
      cananHash = inv.tokenHash;
    } finally {
      setServiceRuntimeTestContext(null);
    }

    // Attempt atomic transaction where profileLocks has groupIdx=2 (matching invitation) but userProfiles sets myGroupIdx=0!
    await assertFails(
      runTransaction(burakDb, async (tx) => {
        tx.update(doc(burakDb, 'units', UNIT_A_ID, 'personnelInvitations', cananHash), {
          status: 'CONSUMED',
          consumedByUid: 'uid-burak',
          consumedAtMs: Date.now(),
          updatedAt: serverTimestamp(),
        });
        tx.set(doc(burakDb, 'units', UNIT_A_ID, 'profileLocks', 'canan_yilmazer'), {
          unitId: UNIT_A_ID,
          unitCode: UNIT_A_CODE,
          personKey: 'canan_yilmazer',
          personnelKey: 'canan_yilmazer',
          personName: 'Canan Yılmazer',
          groupIdx: 2,
          ownerUid: 'uid-burak',
          ownerDisplayLabel: 'Doğrulanmış Google Hesabı',
          verificationStatus: 'VERIFIED',
          proofTokenHash: cananHash,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        tx.set(doc(burakDb, 'userProfiles', 'uid-burak'), {
          ownerUid: 'uid-burak',
          activeUnitId: UNIT_A_ID,
          activeUnitCity: 'Kütahya',
          unitCode: UNIT_A_CODE,
          appRoleMode: 'personnel',
          workerName: 'Canan Yılmazer',
          personKey: 'canan_yilmazer',
          personnelKey: 'canan_yilmazer',
          myGroupIdx: 0, // MISMATCHED with lock groupIdx=2!
          groupIdx: 0,
          verificationStatus: 'VERIFIED',
          proofTokenHash: cananHash,
          kvkkAccepted: true,
          theme: 'dark',
          defaultStartTab: 'home',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      })
    );
  });

  await runCheck('S643-06-C', 'BULGU-06', 'Geçerli grup eşleştirmesi ve opsiyonel groupIdx olmadan yazım çalışmalı; zorunlu myGroupIdx eksik yazım reddedilmeli', async () => {
    // 1) Valid update with matching myGroupIdx and NO optional groupIdx
    await assertSucceeds(
      updateDoc(doc(ahmetDb, 'userProfiles', 'uid-ahmet'), {
        myGroupIdx: 0,
        theme: 'slate',
        updatedAt: serverTimestamp(),
      })
    );
    // 2) Creating profile WITHOUT required myGroupIdx must be rejected by isValidUserCloudProfile
    const noGroupDb = testEnv
      .authenticatedContext('uid-nogroup-test', { email: 'nogroup@saglik.gov.tr', email_verified: true })
      .firestore() as unknown as Firestore;
    await assertFails(
      setDoc(doc(noGroupDb, 'userProfiles', 'uid-nogroup-test'), {
        ownerUid: 'uid-nogroup-test',
        activeUnitId: '',
        activeUnitCity: 'Kütahya',
        appRoleMode: 'personnel',
        workerName: '',
        kvkkAccepted: true,
        theme: 'dark',
        defaultStartTab: 'home',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
  });

  // ==========================================================================
  // 7. BULGU-07: TOKEN STANDARDI VE HAM TOKEN SIZINTI KONTROLÜ
  // ==========================================================================
  await runCheck('S643-07-A', 'BULGU-07', 'İstemci ve sunucu token üretimi 256-bit CSPRNG, 43 karakter RFC 4648 Base64URL ve 64 karakter SHA-256 hex standardında olmalı', async () => {
    const clientTokens = new Set<string>();
    const b64Url43Regex = /^[A-Za-z0-9_-]{43}$/;
    const hex64Regex = /^[a-f0-9]{64}$/;

    for (let i = 0; i < 100; i++) {
      const tok = generateSecureInvitationToken(32);
      if (!b64Url43Regex.test(tok)) {
        throw new Error(`İstemci token formatı geçersiz: "${tok}" (len=${tok.length})`);
      }
      const decoded = Buffer.from(tok.replace(/-/g, '+').replace(/_/g, '/') + '=', 'base64');
      if (decoded.length !== 32) {
        throw new Error(`İstemci token 32 byte (256-bit) değil: ${decoded.length} bytes`);
      }
      clientTokens.add(tok);
    }
    if (clientTokens.size !== 100) {
      throw new Error(`Token çakışması tespit edildi: ${clientTokens.size}/100`);
    }

    // Verify client SHA-256 matches Node crypto SHA-256
    const sample = Array.from(clientTokens)[0];
    const clientHash = await hashPersonnelInvitationToken(sample);
    const nodeHash = crypto.createHash('sha256').update(sample, 'utf8').digest('hex');
    if (!hex64Regex.test(clientHash) || clientHash !== nodeHash) {
      throw new Error(`SHA-256 özet uyumsuzluğu: client=${clientHash}, node=${nodeHash}`);
    }

    // Verify server fallback token generator produces identical 43-char Base64URL + 64-char SHA-256 format
    installServerOverrides(false);
    try {
      const srvRes = await handleServerCreatePersonnelInvitation({
        authHeader: 'Bearer tok-dir-a-1234567890',
        clientKey: '10.7.0.1',
        unitId: UNIT_A_ID,
        unitCode: UNIT_A_CODE,
        personName: 'Hasan Demir',
        groupIdx: 0,
      });
      if (srvRes.status !== 200) throw new Error(`Sunucu token testi başarısız: ${srvRes.status}`);
      const srvTok = String(srvRes.body.rawToken || '');
      const srvHash = String(srvRes.body.tokenHash || '');
      if (!b64Url43Regex.test(srvTok) || !hex64Regex.test(srvHash)) {
        throw new Error(`Sunucu token/hash formatı hatalı: len=${srvTok.length}, hashLen=${srvHash.length}`);
      }
      const expectedHash = crypto.createHash('sha256').update(srvTok, 'utf8').digest('hex');
      if (srvHash !== expectedHash) {
        throw new Error('Sunucu tokenHash SHA-256 ile eşleşmiyor.');
      }
    } finally {
      installServerOverrides(true);
    }
  });

  await runCheck('S643-07-B', 'BULGU-07', 'Ham davet tokenı Firestore belgelerinde, hata mesajlarında ve sunucu güvenlik loglarında yer almamalı', async () => {
    // Check Firestore docs for mehmetRawToken
    let leakedInFirestore = false;
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const adminDb = ctx.firestore();
      const invSnap = await getDoc(doc(adminDb, 'units', UNIT_A_ID, 'personnelInvitations', mehmetTokenHash));
      const lockSnap = await getDoc(doc(adminDb, 'units', UNIT_A_ID, 'profileLocks', 'mehmet_kaya'));
      const profSnap = await getDoc(doc(adminDb, 'userProfiles', 'uid-mehmet'));
      const serialized = JSON.stringify([invSnap.data(), lockSnap.data(), profSnap.data()]);
      if (serialized.includes(mehmetRawToken)) {
        leakedInFirestore = true;
      }
    });
    if (leakedInFirestore) {
      throw new Error('Ham davet tokenı Firestore belgelerinde düz metin olarak tespit edildi!');
    }

    // Trigger error with a known probe token and verify error message + captured console logs never echo it
    const probeToken = generateSecureInvitationToken(32);
    const capturedLogs: string[] = [];
    const origWarn = console.warn;
    const origError = console.error;
    console.warn = (...args: unknown[]) => {
      capturedLogs.push(args.map(String).join(' '));
      origWarn(...args);
    };
    console.error = (...args: unknown[]) => {
      capturedLogs.push(args.map(String).join(' '));
      origError(...args);
    };
    let errRes: { status: number; body: Record<string, unknown> };
    try {
      errRes = await handleServerConsumePersonnelInvitation({
        authHeader: 'Bearer tok-zeynep-1234567890',
        clientKey: '10.7.0.2',
        unitId: UNIT_A_ID,
        unitCode: UNIT_A_CODE,
        personName: 'Zeynep Acar',
        groupIdx: 2,
        invitationToken: probeToken,
      });
    } finally {
      console.warn = origWarn;
      console.error = origError;
    }
    if (JSON.stringify(errRes).includes(probeToken)) {
      throw new Error('Ham davet tokenı sunucu hata yanıtında sızdırıldı!');
    }
    const logsJoined = capturedLogs.join('\n');
    if (logsJoined.includes(probeToken) || logsJoined.includes(mehmetRawToken)) {
      throw new Error('Ham davet tokenı sunucu log çıktısında sızdırıldı!');
    }
  });

  // ==========================================================================
  // 8. EK GÜVENLİK KONTROLLERİ (YATAY/DİKEY YETKİ YÜKSELTME, İZOLASYON, RACE)
  // ==========================================================================
  await runCheck(
    'S643-08-A',
    'EK-GÜVENLİK',
    'Davetsiz/eşleşmemiş kullanıcı verificationStatus alanını boş bırakarak isVerifiedUserInUnit atlatamamalı (leaveRequests & rosterNoteDetails enjeksiyon testi)',
    async () => {
      const bypassAttackerDb = testEnv
        .authenticatedContext('uid-bypass-attacker', {
          email: 'bypass.attacker@gmail.com',
          email_verified: true,
        })
        .firestore() as unknown as Firestore;

      // Step 1: Create an unlinked /userProfiles doc OMITTING verificationStatus & personnelKey, pointing to UNIT_A_ID & Group 0
      await assertSucceeds(
        setDoc(doc(bypassAttackerDb, 'userProfiles', 'uid-bypass-attacker'), {
          ownerUid: 'uid-bypass-attacker',
          activeUnitId: UNIT_A_ID,
          activeUnitCity: 'Kütahya',
          appRoleMode: 'personnel',
          workerName: 'Sahte Personel',
          myGroupIdx: 0,
          kvkkAccepted: true,
          theme: 'dark',
          defaultStartTab: 'home',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );

      // Step 2: Try to exploit isVerifiedUserInUnit (default 'VERIFIED' when verificationStatus is omitted!)
      const breaches: string[] = [];
      try {
        await setDoc(doc(bypassAttackerDb, 'units', UNIT_A_ID, 'leaveRequests', 'req-injected-by-outsider'), {
          unitId: UNIT_A_ID,
          startDate: '2026-12-28',
          endDate: '2026-12-28',
          type: 'İzin / Rapor',
          personName: 'Sahte Personel',
          groupIdx: 0,
          swapWithPerson: '',
          swapTargetDate: '',
          swapShiftType: 'GUNDUZ',
          desc: 'Davetsiz dış kullanıcı enjeksiyonu',
          status: 'PENDING_GS',
          requesterUid: 'uid-bypass-attacker',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        breaches.push('Davetsiz kullanıcı /units/{id}/leaveRequests belgesi OLUŞTURABİLDİ');
      } catch {
        // expected denial
      }

      try {
        await setDoc(doc(bypassAttackerDb, 'units', UNIT_A_ID, 'rosterNoteDetails', 'note-injected-by-outsider'), {
          noteId: 'note-injected-by-outsider',
          unitId: UNIT_A_ID,
          city: 'Kütahya',
          unitCode: UNIT_A_CODE,
          groupIdx: 0,
          ownerUid: 'uid-bypass-attacker',
          personKey: '',
          personName: 'Sahte Personel',
          recordType: 'İzin / Rapor',
          date: '2026-12-28',
          privateDesc: 'Davetsiz dış kullanıcı gizli detay enjeksiyonu',
          attachmentStoragePath: '',
          attachmentName: '',
          attachmentType: '',
          attachmentDataUrl: '',
          authorUid: 'uid-bypass-attacker',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        breaches.push('Davetsiz kullanıcı /units/{id}/rosterNoteDetails belgesi OLUŞTURABİLDİ');
      } catch {
        // expected denial
      }

      if (breaches.length > 0) {
        throw new Error(
          `YENİ KRİTİK AÇIK TESPİT EDİLDİ (firestore.rules:116 & 101 & 1435): userProfiles oluşturmada verificationStatus alanı boş bırakıldığında (default 'UNVERIFIED') izin verilmekte; ancak isVerifiedUserInUnit() ve isConsistentVerifiedUserProfileForUnit() aynı alanın varsayılanını 'VERIFIED' kabul etmektedir! Sonuç: ${breaches.join(' | ')}`
        );
      }
    },
    true
  );

  await runCheck('S643-08-B', 'EK-GÜVENLİK', 'Yetki yükseltme saldırısı: GS0 ve personel /authorizedAdmins üzerinde yönetici oluşturamamalı veya yetki yükseltememeli', async () => {
    // Personnel attempts to self-promote to authorizedAdmins
    await assertFails(
      setDoc(doc(ahmetDb, 'authorizedAdmins', 'ahmet@saglik.gov.tr'), {
        email: 'ahmet@saglik.gov.tr',
        name: 'Sahte Yönetici',
        institutionType: 'CAGRI_ALICI',
        unitCode: UNIT_A_CODE,
        hierarchyTier: 'INSTITUTION_ADMIN',
        city: 'Kütahya',
        permissions: ['admin.panel.access', 'leave.approve_director'],
        addedByEmail: 'ahmet@saglik.gov.tr',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
    // Group 0 GS attempts to create a new Institution Admin
    await assertFails(
      setDoc(doc(gs0ADb, 'authorizedAdmins', 'sub.fake@saglik.gov.tr'), {
        email: 'sub.fake@saglik.gov.tr',
        name: 'Yetkisiz Alt Yönetici',
        institutionType: 'CAGRI_ALICI',
        unitCode: UNIT_A_CODE,
        hierarchyTier: 'INSTITUTION_ADMIN',
        city: 'Kütahya',
        permissions: ['admin.panel.access', 'personnel.edit'],
        addedByEmail: unitAGs0Doc.email,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
    // Kütahya Director attempts to delegate across cities (Manisa)
    await assertFails(
      setDoc(doc(dirADb, 'authorizedAdmins', 'cross.city@saglik.gov.tr'), {
        email: 'cross.city@saglik.gov.tr',
        name: 'Manisa Sahte Alt Yönetici',
        institutionType: 'CAGRI_ALICI',
        unitCode: UNIT_B_CODE,
        hierarchyTier: 'INSTITUTION_ADMIN',
        city: 'Manisa',
        permissions: ['admin.panel.access', 'personnel.view'],
        addedByEmail: unitADirectorDoc.email,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
  });

  await runCheck('S643-08-C', 'EK-GÜVENLİK', 'Özel personel verileri, kurumlar arası izolasyon, GS grup sınırı ve self-approval engeli korunmalı', async () => {
    // 1) Cross-group GS (Group 0) cannot read Group 2 personnelDirectory, rosterNoteDetails, or PENDING_GS leaveRequest
    await assertFails(getDoc(doc(gs0ADb, 'units', UNIT_A_ID, 'personnelDirectory', 'fatma_celik')));
    await assertFails(getDoc(doc(gs0ADb, 'units', UNIT_A_ID, 'rosterNoteDetails', 'note-g2-secret')));
    await assertFails(getDoc(doc(gs0ADb, 'units', UNIT_A_ID, 'leaveRequests', 'req-g2-pending-gs')));

    // 2) Cross-unit Admin (Manisa Director) cannot read Kütahya private collections
    await assertFails(getDoc(doc(dirBDb, 'units', UNIT_A_ID, 'personnelDirectory', 'ahmet_yilmaz')));
    await assertFails(getDoc(doc(dirBDb, 'units', UNIT_A_ID, 'rosterNoteDetails', 'note-g2-secret')));
    await assertFails(getDoc(doc(dirBDb, 'units', UNIT_A_ID, 'leaveRequests', 'req-g2-pending-gs')));

    // 3) Horizontal isolation: Ahmet (Group 0) cannot read Fatma's (Group 2) personnelDirectory or rosterNoteDetails
    await assertFails(getDoc(doc(ahmetDb, 'units', UNIT_A_ID, 'personnelDirectory', 'fatma_celik')));
    await assertFails(getDoc(doc(ahmetDb, 'units', UNIT_A_ID, 'rosterNoteDetails', 'note-g2-secret')));
    // Outsider cannot read PENDING_PARTNER swap request intended only for Fatma
    await assertFails(getDoc(doc(outsiderDb, 'units', UNIT_A_ID, 'leaveRequests', 'req-g0-pending-partner')));
    // Requester (Ahmet) cannot self-approve own PENDING_PARTNER swap request
    await assertFails(
      updateDoc(doc(ahmetDb, 'units', UNIT_A_ID, 'leaveRequests', 'req-g0-pending-partner'), {
        status: 'PENDING_GS',
        updatedAt: serverTimestamp(),
      })
    );
    // Legitimate partner (Fatma) CAN read the PENDING_PARTNER request
    await assertSucceeds(getDoc(doc(fatmaDb, 'units', UNIT_A_ID, 'leaveRequests', 'req-g0-pending-partner')));
  });

  await runCheck('S643-08-D', 'EK-GÜVENLİK', 'Transaction rollback: Hata durumunda yarım profileLocks/userProfiles/CONSUMED kaydı kalmamalı', async () => {
    setServiceRuntimeTestContext({
      db: dirADb,
      user: { uid: 'uid-dir-a', email: unitADirectorDoc.email, emailVerified: true },
    });
    let rollbackRaw = '';
    let rollbackHash = '';
    try {
      const inv = await createPersonnelInvitationInCloud({
        unitId: UNIT_A_ID,
        unitCode: UNIT_A_CODE,
        personName: 'Hasan Demir',
        groupIdx: 0,
        revokeExistingActive: true,
        callerAdminDoc: unitADirectorDoc,
      });
      rollbackRaw = inv.rawToken;
      rollbackHash = inv.tokenHash;
    } finally {
      setServiceRuntimeTestContext(null);
    }

    const rollbackUserDb = testEnv
      .authenticatedContext('uid-rollback-user', { email: 'rollback@saglik.gov.tr', email_verified: true })
      .firestore() as unknown as Firestore;

    setServiceRuntimeTestContext({
      db: rollbackUserDb,
      user: { uid: 'uid-rollback-user', email: 'rollback@saglik.gov.tr', emailVerified: true },
    });
    let threw = false;
    try {
      await linkPersonnelAccountInCloud({
        unitId: UNIT_A_ID,
        unitCode: UNIT_A_CODE,
        personName: 'Hasan Demir',
        groupIdx: 0,
        invitationToken: rollbackRaw,
        simulateFailureAfterLockWrite: true,
      });
    } catch {
      threw = true;
    } finally {
      setServiceRuntimeTestContext(null);
    }
    if (!threw) throw new Error('Kasıtlı rollback hatası fırlatılmadı!');

    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const adminDb = ctx.firestore();
      const invSnap = await getDoc(doc(adminDb, 'units', UNIT_A_ID, 'personnelInvitations', rollbackHash));
      const lockSnap = await getDoc(doc(adminDb, 'units', UNIT_A_ID, 'profileLocks', 'hasan_demir'));
      const profSnap = await getDoc(doc(adminDb, 'userProfiles', 'uid-rollback-user'));
      if (invSnap.data()?.status !== 'ACTIVE' || lockSnap.exists() || profSnap.exists()) {
        throw new Error(
          `Rollback yarım kayıt bıraktı: invStatus=${invSnap.data()?.status}, lockExists=${lockSnap.exists()}, profExists=${profSnap.exists()}`
        );
      }
    });
  });

  await runCheck(
    'S643-08-E',
    'EK-GÜVENLİK',
    'Sunucu eşzamanlı istek güvenliği: Aynı sunucu örneğinde iki farklı kullanıcının paralel davet tüketimi global singleton bağlam çakışması (race condition) oluşturmamalı',
    async () => {
      // Create two distinct valid invitations for two distinct unlinked personnel (Hasan Demir & Zeynep Acar)
      setServiceRuntimeTestContext({
        db: dirADb,
        user: { uid: 'uid-dir-a', email: unitADirectorDoc.email, emailVerified: true },
      });
      let tokHasan = '';
      let tokZeynep = '';
      try {
        const inv1 = await createPersonnelInvitationInCloud({
          unitId: UNIT_A_ID,
          unitCode: UNIT_A_CODE,
          personName: 'Hasan Demir',
          groupIdx: 0,
          revokeExistingActive: true,
          callerAdminDoc: unitADirectorDoc,
        });
        const inv2 = await createPersonnelInvitationInCloud({
          unitId: UNIT_A_ID,
          unitCode: UNIT_A_CODE,
          personName: 'Zeynep Acar',
          groupIdx: 2,
          revokeExistingActive: true,
          callerAdminDoc: unitADirectorDoc,
        });
        tokHasan = inv1.rawToken;
        tokZeynep = inv2.rawToken;
      } finally {
        setServiceRuntimeTestContext(null);
      }

      const hasanDb = testEnv
        .authenticatedContext('uid-hasan-race', { email: 'hasan.race@saglik.gov.tr', email_verified: true })
        .firestore() as unknown as Firestore;
      dbByUid['uid-hasan-race'] = hasanDb;
      tokenToUser['tok-hasan-race-12345'] = {
        uid: 'uid-hasan-race',
        email: 'hasan.race@saglik.gov.tr',
        emailVerified: true,
      };

      const inst = createServerInvitationControllerInstance('cloud-run-concurrency-probe');
      const [rHasan, rZeynep] = await Promise.all([
        inst.handleConsumePersonnelInvitation({
          authHeader: 'Bearer tok-hasan-race-12345',
          clientKey: '10.8.0.1',
          unitId: UNIT_A_ID,
          unitCode: UNIT_A_CODE,
          personName: 'Hasan Demir',
          groupIdx: 0,
          invitationToken: tokHasan,
        }),
        inst.handleConsumePersonnelInvitation({
          authHeader: 'Bearer tok-zeynep-1234567890',
          clientKey: '10.8.0.2',
          unitId: UNIT_A_ID,
          unitCode: UNIT_A_CODE,
          personName: 'Zeynep Acar',
          groupIdx: 2,
          invitationToken: tokZeynep,
        }),
      ]);

      if (rHasan.status !== 200 || rZeynep.status !== 200) {
        throw new Error(
          `EŞZAMANLILIK AÇIĞI / RACE CONDITION DOĞRULANDI (server.ts:3401 & 3476): İki farklı kullanıcının paralel geçerli davet tüketimi, paylaşılan global serviceRuntimeTestContext singleton'ının ezilmesi/sıfırlanması nedeniyle başarısız oldu -> rHasan=${rHasan.status}(${rHasan.body.code}), rZeynep=${rZeynep.status}(${rZeynep.body.code})`
        );
      }
      // Verify locks were bound to the CORRECT UIDs (no cross-user context bleed!)
      await testEnv.withSecurityRulesDisabled(async (ctx) => {
        const l1 = (await getDoc(doc(ctx.firestore(), 'units', UNIT_A_ID, 'profileLocks', 'hasan_demir'))).data();
        const l2 = (await getDoc(doc(ctx.firestore(), 'units', UNIT_A_ID, 'profileLocks', 'zeynep_acar'))).data();
        if (l1?.ownerUid !== 'uid-hasan-race' || l2?.ownerUid !== 'uid-zeynep') {
          throw new Error(
            `KRİTİK CONTEXT BLEED DOĞRULANDI: hasan_demir.ownerUid=${l1?.ownerUid} (beklenen uid-hasan-race), zeynep_acar.ownerUid=${l2?.ownerUid} (beklenen uid-zeynep)!`
          );
        }
      });
    },
    true
  );

  // ==========================================================================
  // SUMMARY
  // ==========================================================================
  const passed = results.filter((r) => r.status === 'PASS').length;
  const failed = results.filter((r) => r.status === 'FAIL').length;
  console.log('\n======================================================================');
  console.log(`AŞAMA 6.4A.3 BAĞIMSIZ GÜVENLİK DENETİMİ ÖZETİ: ${passed}/${results.length} PASS, ${failed} FAIL`);
  console.log('======================================================================');
  for (const r of results.filter((x) => x.status === 'FAIL')) {
    console.log(`🚨 [${r.id}] (${r.section}) ${r.title}\n   -> ${r.detail}`);
  }

  setServerAdminTestOverrides(null);
  await testEnv.cleanup();
  process.exit(0);
}

runStage643Audit().catch((err) => {
  console.error('❌ AŞAMA 6.4A.3 ÇALIŞTIRMA HATASI:', err);
  process.exit(1);
});
