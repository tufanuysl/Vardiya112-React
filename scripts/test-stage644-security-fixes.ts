import * as assert from 'node:assert/strict';
import * as crypto from 'node:crypto';
import * as fs from 'node:fs';
import * as http from 'node:http';
import * as path from 'node:path';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  collection,
  deleteDoc,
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
  approveManualPersonnelAccountLinkInCloud,
  buildPersonLockKey,
  saveUserCloudProfileToCloud,
  verifyPersonnelAccountLinkConsistencyInCloud,
} from '../src/services/institutionUnitService';
import {
  app,
  createServerInvitationControllerInstance,
  resetInvitationEndpointSecurityStateForTests,
  setServerAdminTestOverrides,
} from '../server';
import { AuthorizedAdminDoc } from '../src/types';

const UNIT_A_ID = 'kutahya-112-s644';
const UNIT_A_CODE = 'KTH644';
const UNIT_B_ID = 'manisa-112-s644';
const UNIT_B_CODE = 'MNS644';

interface CheckRecord {
  id: string;
  section: string;
  title: string;
  status: 'PASS' | 'FAIL';
  detail: string;
}

const results: CheckRecord[] = [];

async function runCheck(
  id: string,
  section: string,
  title: string,
  fn: () => Promise<string | void>
): Promise<void> {
  try {
    const detail = (await fn()) || 'Doğrulandı.';
    results.push({ id, section, title, status: 'PASS', detail });
    console.log(`✅ [${id}] PASS (${section}): ${title} — ${detail}`);
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err);
    results.push({ id, section, title, status: 'FAIL', detail });
    console.log(`❌ [${id}] FAIL (${section}): ${title} — ${detail}`);
  }
}

function makeUnitDoc(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  const now = Timestamp.now();
  return {
    name: 'Kütahya 112 Aşama 6.4A.4 Test Birimi',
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
      'Ahmet Yılmaz, Mehmet Kaya, Kth Personel 1, Kth Personel 2, Kth Personel 3',
      'Ayşe Demir, Burak Yıldız, Kth Personel 4, Kth Personel 5, Kth Personel 6',
      'Fatma Çelik, Zeynep Acar, Kth Personel 7, Kth Personel 8',
      'Emre Öztürk, Elif Kurt, Kth Personel 9, Kth Personel 10',
    ],
    refDate: '2026-11-01',
    refGroupIdx: 0,
    refType: 'GUNDUZ',
    announcement: 'Aşama 6.4A.4 Güvenlik Testi',
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

async function httpPostJson(
  baseUrl: string,
  routePath: string,
  body: Record<string, unknown>,
  headers: Record<string, string> = {}
): Promise<{ status: number; body: Record<string, unknown> }> {
  const resp = await fetch(`${baseUrl}${routePath}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Requested-With': 'Vardiya112Client',
      ...headers,
    },
    body: JSON.stringify(body),
  });
  const parsed = (await resp.json()) as Record<string, unknown>;
  return { status: resp.status, body: parsed };
}

async function runStage644Suite(): Promise<void> {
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
      'institution.edit',
      'personnel.view',
      'personnel.create',
      'personnel.edit',
      'personnel.approve',
      'group.view',
      'shift.view',
      'leave.view',
      'report.view',
      'report.edit',
    ],
    addedByEmail: 'superadmin@vardiya112.test',
  };

  const unitAViewOnlyAdminDoc: AuthorizedAdminDoc = {
    email: 'izleyici.kutahya@saglik.gov.tr',
    name: 'Kütahya Salt Okunur Yönetici',
    hierarchyTier: 'INSTITUTION_ADMIN',
    city: 'Kütahya',
    institutionType: 'CAGRI_ALICI',
    unitId: UNIT_A_ID,
    unitCode: UNIT_A_CODE,
    adminRole: 'UNIT_SUPERVISOR',
    permissions: ['admin.panel.access', 'institution.view', 'personnel.view', 'shift.view'],
    addedByEmail: 'superadmin@vardiya112.test',
  };

  const unitAGs0Doc: AuthorizedAdminDoc = {
    email: 'gs0.kutahya@saglik.gov.tr',
    name: 'Kütahya 1. Grup Sorumlusu',
    hierarchyTier: 'GROUP_ADMIN',
    city: 'Kütahya',
    institutionType: 'CAGRI_ALICI',
    unitId: UNIT_A_ID,
    unitCode: UNIT_A_CODE,
    assignedGroupIdx: 0,
    adminRole: 'GROUP_SUPERVISOR',
    permissions: ['admin.panel.access', 'personnel.view', 'personnel.edit', 'personnel.approve', 'leave.view'],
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
    ],
    addedByEmail: 'superadmin@vardiya112.test',
  };

  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    const now = Timestamp.now();

    await setDoc(doc(db, 'units', UNIT_A_ID), makeUnitDoc());
    await setDoc(
      doc(db, 'units', UNIT_B_ID),
      makeUnitDoc({
        name: 'Manisa 112 Aşama 6.4A.4 Test Birimi',
        city: 'Manisa',
        unitCode: UNIT_B_CODE,
        groupMembers: [
          'Selin Yavuz, Mns Personel 1, Mns Personel 2, Mns Personel 3',
          'Mert Korkmaz, Mns Personel 4, Mns Personel 5, Mns Personel 6',
          'Canan Güneş, Mns Personel 7, Mns Personel 8',
          'Kemal Arslan, Mns Personel 9, Mns Personel 10',
        ],
      })
    );

    for (const adm of [unitADirectorDoc, unitAViewOnlyAdminDoc, unitAGs0Doc, unitBDirectorDoc]) {
      await setDoc(doc(db, 'authorizedAdmins', adm.email), {
        ...adm,
        createdAt: now,
        updatedAt: now,
      });
    }

    // Verified worker Ahmet Yılmaz in Unit A Group 0
    await setDoc(doc(db, 'units', UNIT_A_ID, 'profileLocks', 'ahmet_yilmaz'), {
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
    await setDoc(doc(db, 'userProfiles', 'uid-ahmet'), {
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

    // Verified worker Ayşe Demir in Unit A Group 1
    await setDoc(doc(db, 'units', UNIT_A_ID, 'profileLocks', 'ayse_demir'), {
      unitId: UNIT_A_ID,
      unitCode: UNIT_A_CODE,
      personKey: 'ayse_demir',
      personnelKey: 'ayse_demir',
      personName: 'Ayşe Demir',
      groupIdx: 1,
      ownerUid: 'uid-ayse',
      ownerDisplayLabel: 'Doğrulanmış Google Hesabı',
      verificationStatus: 'VERIFIED',
      createdAt: now,
      updatedAt: now,
    });
    await setDoc(doc(db, 'userProfiles', 'uid-ayse'), {
      ownerUid: 'uid-ayse',
      activeUnitId: UNIT_A_ID,
      activeUnitCity: 'Kütahya',
      unitCode: UNIT_A_CODE,
      appRoleMode: 'personnel',
      workerName: 'Ayşe Demir',
      personKey: 'ayse_demir',
      personnelKey: 'ayse_demir',
      myGroupIdx: 1,
      groupIdx: 1,
      verificationStatus: 'VERIFIED',
      kvkkAccepted: true,
      theme: 'light',
      defaultStartTab: 'calendar',
      createdAt: now,
      updatedAt: now,
    });

    // Verified worker Selin Yavuz in Unit B Group 0
    await setDoc(doc(db, 'units', UNIT_B_ID, 'profileLocks', 'selin_yavuz'), {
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
    await setDoc(doc(db, 'userProfiles', 'uid-selin-b'), {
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

    // Seed tableMeta, announcement, announcement chunk, and rosterNoteDetails using exact production schemas
    await setDoc(doc(db, 'units', UNIT_A_ID, 'tableMeta', 'default'), {
      unitId: UNIT_A_ID,
      tableTheme: 'modern',
      fontSize: 'md',
      rowDensity: 'comfortable',
      highlightWeekends: true,
      zebraGroups: true,
      colorizeShiftCodes: true,
      showTotalsColumn: true,
      highlightToday: true,
      boldGroupDividers: true,
      showLegend: true,
      customTitle: 'Kütahya 112 Nöbet Listesi',
      cellHighlights: {},
      updatedByUid: 'uid-dir-a',
      createdAt: now,
      updatedAt: now,
    });
    await setDoc(doc(db, 'units', UNIT_A_ID, 'announcements', 'ann-1'), {
      unitId: UNIT_A_ID,
      title: 'Kurum Duyurusu',
      content: 'İlk duyuru metni',
      authorName: 'Kütahya Kurum Müdürü',
      authorUid: 'uid-dir-a',
      attachmentName: '',
      attachmentType: '',
      attachmentDataUrl: '',
      createdAt: now,
      updatedAt: now,
    });
    await setDoc(doc(db, 'units', UNIT_A_ID, 'announcements', 'ann-1', 'chunks', '0'), {
      unitId: UNIT_A_ID,
      announcementId: 'ann-1',
      chunkIndex: 0,
      chunkData: 'YmFzZTY0ZGF0YQ==',
      createdAt: now,
    });
    await setDoc(doc(db, 'units', UNIT_A_ID, 'rosterNoteDetails', 'detail-forged-test'), {
      noteId: 'detail-forged-test',
      unitId: UNIT_A_ID,
      city: 'Kütahya',
      unitCode: UNIT_A_CODE,
      groupIdx: 0,
      ownerUid: 'uid-omit-status',
      personKey: 'ahmet_yilmaz',
      personName: 'Ahmet Yılmaz',
      recordType: 'İzin / Rapor',
      date: '2026-12-01',
      privateDesc: 'Gizli rapor içeriği',
      createdByUid: 'uid-dir-a',
      createdAt: now,
      updatedAt: now,
    });
    await setDoc(doc(db, 'securityRateLimits', 'seed_bucket'), {
      count: 1,
      windowStartMs: Date.now(),
      updatedAtMs: Date.now(),
    });
    await setDoc(doc(db, 'securityReplayNonces', 'seed_nonce'), {
      uid: 'uid-dir-a',
      endpoint: '/api/personnel/invitations/create',
      createdAtMs: Date.now(),
      expiresAtMs: Date.now() + 60000,
    });
  });

  const unauthDb = testEnv.unauthenticatedContext().firestore() as unknown as Firestore;
  const superDb = testEnv
    .authenticatedContext('super-uid', { email: 'superadmin@vardiya112.test', email_verified: true })
    .firestore() as unknown as Firestore;
  const dirADb = testEnv
    .authenticatedContext('uid-dir-a', { email: unitADirectorDoc.email, email_verified: true })
    .firestore() as unknown as Firestore;
  const viewOnlyADb = testEnv
    .authenticatedContext('uid-view-a', { email: unitAViewOnlyAdminDoc.email, email_verified: true })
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
  const selinBDb = testEnv
    .authenticatedContext('uid-selin-b', { email: 'selin@saglik.gov.tr', email_verified: true })
    .firestore() as unknown as Firestore;
  const unverifiedEmailDb = testEnv
    .authenticatedContext('uid-unverified-email', { email: 'no.verify@example.com', email_verified: false })
    .firestore() as unknown as Firestore;
  const outsiderDb = testEnv
    .authenticatedContext('uid-outsider', { email: 'outsider@example.com', email_verified: true })
    .firestore() as unknown as Firestore;

  // ============================================================================
  // 1. YENİ-BULGU-01: verificationStatus omission / null / UNVERIFIED / forged VERIFIED
  // ============================================================================
  await runCheck(
    'S644-01A',
    'YENİ-BULGU-01',
    'verificationStatus alanı eksik userProfiles ile kurum personeli yetkisi alınamamalı',
    async () => {
      const omitDb = testEnv
        .authenticatedContext('uid-omit-status', { email: 'omit@example.com', email_verified: true })
        .firestore() as unknown as Firestore;

      await assertSucceeds(
        setDoc(doc(omitDb, 'userProfiles', 'uid-omit-status'), {
          ownerUid: 'uid-omit-status',
          activeUnitId: UNIT_A_ID,
          activeUnitCity: 'Kütahya',
          appRoleMode: 'personnel',
          workerName: 'Ahmet Yılmaz',
          myGroupIdx: 0,
          kvkkAccepted: true,
          theme: 'dark',
          defaultStartTab: 'home',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );

      // Must fail to create leaveRequests in Unit A
      await assertFails(
        setDoc(doc(omitDb, 'units', UNIT_A_ID, 'leaveRequests', 'forged-leave-1'), {
          unitId: UNIT_A_ID,
          startDate: '2026-12-05',
          endDate: '2026-12-06',
          type: 'İzin / Rapor',
          personName: 'Ahmet Yılmaz',
          groupIdx: 0,
          swapWithPerson: '',
          swapTargetDate: '',
          swapShiftType: 'GUNDUZ',
          desc: 'Sahte izin talebi',
          status: 'PENDING_GS',
          requesterUid: 'uid-omit-status',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );

      // Must fail to read rosterNoteDetails even when ownerUid matches
      await assertFails(
        getDoc(doc(omitDb, 'units', UNIT_A_ID, 'rosterNoteDetails', 'detail-forged-test'))
      );

      // Must fail to read colleague profileLocks
      await assertFails(
        getDoc(doc(omitDb, 'units', UNIT_A_ID, 'profileLocks', 'ahmet_yilmaz'))
      );

      return 'verificationStatus eksik profil leaveRequests, rosterNoteDetails ve profileLocks erişimlerinde engellendi.';
    }
  );

  await runCheck(
    'S644-01B',
    'YENİ-BULGU-01',
    'verificationStatus=null veya UNVERIFIED veya sahte VERIFIED ile kurum erişimi engellenmeli',
    async () => {
      const forgedDb = testEnv
        .authenticatedContext('uid-forged-verified', { email: 'forged@example.com', email_verified: true })
        .firestore() as unknown as Firestore;

      // Trying to write verificationStatus: null must fail schema validation
      await assertFails(
        setDoc(doc(forgedDb, 'userProfiles', 'uid-forged-verified'), {
          ownerUid: 'uid-forged-verified',
          activeUnitId: UNIT_A_ID,
          activeUnitCity: 'Kütahya',
          appRoleMode: 'personnel',
          workerName: 'Mehmet Kaya',
          myGroupIdx: 0,
          verificationStatus: null,
          kvkkAccepted: true,
          theme: 'dark',
          defaultStartTab: 'home',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );

      // Trying to self-claim verificationStatus: 'VERIFIED' without matching profileLocks MUST fail
      await assertFails(
        setDoc(doc(forgedDb, 'userProfiles', 'uid-forged-verified'), {
          ownerUid: 'uid-forged-verified',
          activeUnitId: UNIT_A_ID,
          activeUnitCity: 'Kütahya',
          appRoleMode: 'personnel',
          workerName: 'Mehmet Kaya',
          personKey: 'mehmet_kaya',
          personnelKey: 'mehmet_kaya',
          myGroupIdx: 0,
          groupIdx: 0,
          verificationStatus: 'VERIFIED',
          kvkkAccepted: true,
          theme: 'dark',
          defaultStartTab: 'home',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );

      // Even if a corrupt VERIFIED userProfile existed without a matching profileLocks doc, leaveRequests MUST fail
      await testEnv.withSecurityRulesDisabled(async (ctx) => {
        const db = ctx.firestore();
        await setDoc(doc(db, 'userProfiles', 'uid-forged-verified'), {
          ownerUid: 'uid-forged-verified',
          activeUnitId: UNIT_A_ID,
          activeUnitCity: 'Kütahya',
          appRoleMode: 'personnel',
          workerName: 'Mehmet Kaya',
          personKey: 'mehmet_kaya',
          personnelKey: 'mehmet_kaya',
          myGroupIdx: 0,
          groupIdx: 0,
          verificationStatus: 'VERIFIED',
          kvkkAccepted: true,
          theme: 'dark',
          defaultStartTab: 'home',
          createdAt: Timestamp.now(),
          updatedAt: Timestamp.now(),
        });
      });

      await assertFails(
        setDoc(doc(forgedDb, 'units', UNIT_A_ID, 'leaveRequests', 'forged-leave-2'), {
          unitId: UNIT_A_ID,
          startDate: '2026-12-05',
          endDate: '2026-12-06',
          type: 'İzin / Rapor',
          personName: 'Mehmet Kaya',
          groupIdx: 0,
          swapWithPerson: '',
          swapTargetDate: '',
          swapShiftType: 'GUNDUZ',
          desc: 'Sahte verified profil',
          status: 'PENDING_GS',
          requesterUid: 'uid-forged-verified',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );

      return 'null/UNVERIFIED/kilitsiz VERIFIED profil tüm kurum işlemlerinde engellendi.';
    }
  );

  await runCheck(
    'S644-01C',
    'YENİ-BULGU-01',
    'Servis katmanı (verifyPersonnelAccountLinkConsistencyInCloud & saveUserCloudProfileToCloud) eksik verificationStatus alanını UNVERIFIED kabul etmeli',
    async () => {
      // Seed lock & profile WITHOUT verificationStatus field
      await testEnv.withSecurityRulesDisabled(async (ctx) => {
        const db = ctx.firestore();
        const now = Timestamp.now();
        await setDoc(doc(db, 'units', UNIT_A_ID, 'profileLocks', 'mehmet_kaya'), {
          unitId: UNIT_A_ID,
          unitCode: UNIT_A_CODE,
          personKey: 'mehmet_kaya',
          personnelKey: 'mehmet_kaya',
          personName: 'Mehmet Kaya',
          groupIdx: 0,
          ownerUid: 'uid-missing-status-svc',
          ownerDisplayLabel: 'Legacy Kayıt',
          createdAt: now,
          updatedAt: now,
        });
        await setDoc(doc(db, 'userProfiles', 'uid-missing-status-svc'), {
          ownerUid: 'uid-missing-status-svc',
          activeUnitId: UNIT_A_ID,
          activeUnitCity: 'Kütahya',
          unitCode: UNIT_A_CODE,
          appRoleMode: 'personnel',
          workerName: 'Mehmet Kaya',
          personKey: 'mehmet_kaya',
          personnelKey: 'mehmet_kaya',
          myGroupIdx: 0,
          groupIdx: 0,
          kvkkAccepted: true,
          theme: 'dark',
          defaultStartTab: 'home',
          createdAt: now,
          updatedAt: now,
        });
      });

      const missingSvcDb = testEnv
        .authenticatedContext('uid-missing-status-svc', {
          email: 'mehmet.legacy@saglik.gov.tr',
          email_verified: true,
        })
        .firestore() as unknown as Firestore;

      const checkRes = await verifyPersonnelAccountLinkConsistencyInCloud({
        unitId: UNIT_A_ID,
        unitCode: UNIT_A_CODE,
        personnelKey: 'mehmet_kaya',
        groupIdx: 0,
        user: { uid: 'uid-missing-status-svc', email: 'mehmet.legacy@saglik.gov.tr', emailVerified: true },
        db: missingSvcDb,
      });
      assert.equal(checkRes.consistent, false, 'Eksik verificationStatus tutarlı sayılmamalı');
      assert.equal(checkRes.status, 'CONFLICT');

      // Clean up temporary lock so Mehmet Kaya can be used cleanly in other tests
      await testEnv.withSecurityRulesDisabled(async (ctx) => {
        await deleteDoc(doc(ctx.firestore(), 'units', UNIT_A_ID, 'profileLocks', 'mehmet_kaya'));
      });

      // Verify saveUserCloudProfileToCloud writes UNVERIFIED when no verified lock exists
      const prefOnlyDb = testEnv
        .authenticatedContext('uid-pref-only', { email: 'pref@example.com', email_verified: true })
        .firestore() as unknown as Firestore;
      await saveUserCloudProfileToCloud({
        activeUnitId: '',
        activeUnitCity: 'Kütahya',
        appRoleMode: 'personnel',
        workerName: '',
        myGroupIdx: 0,
        kvkkAccepted: true,
        theme: 'light',
        defaultStartTab: 'calendar',
        user: { uid: 'uid-pref-only', email: 'pref@example.com', emailVerified: true },
        db: prefOnlyDb,
      });
      const prefSnap = await getDoc(doc(prefOnlyDb, 'userProfiles', 'uid-pref-only'));
      assert.equal(prefSnap.exists(), true, 'Tercih profili oluşturulmalı');
      assert.equal(
        prefSnap.data()?.verificationStatus,
        'UNVERIFIED',
        'saveUserCloudProfileToCloud doğrulamasız kayıtta UNVERIFIED yazmalı'
      );
      return 'verifyPersonnelAccountLinkConsistencyInCloud CONFLICT döndü ve saveUserCloudProfileToCloud UNVERIFIED yazdı.';
    }
  );

  // ============================================================================
  // 2. YENİ-BULGU-02: /securityRateLimits & /securityReplayNonces zero client access
  // ============================================================================
  await runCheck(
    'S644-02A',
    'YENİ-BULGU-02',
    'Tüm istemci rolleri (unauth, personel, yönetici, Süper Admin) /securityRateLimits ve /securityReplayNonces üzerinde engellenmeli',
    async () => {
      const actors: Array<{ label: string; db: Firestore }> = [
        { label: 'unauth', db: unauthDb },
        { label: 'verified-worker', db: ahmetDb },
        { label: 'director', db: dirADb },
        { label: 'super-admin', db: superDb },
      ];

      for (const actor of actors) {
        await assertFails(getDoc(doc(actor.db, 'securityRateLimits', 'seed_bucket')));
        await assertFails(getDocs(collection(actor.db, 'securityRateLimits')));
        await assertFails(
          setDoc(doc(actor.db, 'securityRateLimits', `spoof_${actor.label}`), {
            count: 0,
            windowStartMs: Date.now(),
            updatedAtMs: Date.now(),
          })
        );
        await assertFails(updateDoc(doc(actor.db, 'securityRateLimits', 'seed_bucket'), { count: 0 }));
        await assertFails(deleteDoc(doc(actor.db, 'securityRateLimits', 'seed_bucket')));

        await assertFails(getDoc(doc(actor.db, 'securityReplayNonces', 'seed_nonce')));
        await assertFails(getDocs(collection(actor.db, 'securityReplayNonces')));
        await assertFails(
          setDoc(doc(actor.db, 'securityReplayNonces', `spoof_${actor.label}`), {
            uid: 'attacker',
            endpoint: '/api/personnel/invitations/consume',
            createdAtMs: Date.now(),
            expiresAtMs: Date.now() + 60000,
          })
        );
        await assertFails(deleteDoc(doc(actor.db, 'securityReplayNonces', 'seed_nonce')));
      }

      return '4 farklı istemci rolünde (Süper Admin dahil) 36 doğrudan okuma/yazma/silme denemesi PERMISSION_DENIED oldu.';
    }
  );

  // ============================================================================
  // 3. YENİ-BULGU-03: Real Express HTTP + Authoritative Admin SDK + Fail-Closed 503 + Multi-Instance
  // ============================================================================
  const TOK_DIR_A = 'tok-s644-director-kutahya-0001';
  const TOK_DIR_B = 'tok-s644-director-manisa-0002';
  const TOK_FATMA = 'tok-s644-worker-fatma-celik-003';
  const TOK_ZEYNEP = 'tok-s644-worker-zeynep-acar-004';
  const TOK_RACER_1 = 'tok-s644-worker-racer-one-0005';
  const TOK_RACER_2 = 'tok-s644-worker-racer-two-0006';

  const tokenDirectory = new Map<string, { uid: string; email: string; emailVerified: boolean }>();
  tokenDirectory.set(TOK_DIR_A, {
    uid: 'uid-dir-a',
    email: unitADirectorDoc.email,
    emailVerified: true,
  });
  tokenDirectory.set(TOK_DIR_B, {
    uid: 'uid-dir-b',
    email: unitBDirectorDoc.email,
    emailVerified: true,
  });
  tokenDirectory.set(TOK_FATMA, {
    uid: 'uid-fatma-http',
    email: 'fatma.celik@saglik.gov.tr',
    emailVerified: true,
  });
  tokenDirectory.set(TOK_ZEYNEP, {
    uid: 'uid-zeynep-http',
    email: 'zeynep.acar@saglik.gov.tr',
    emailVerified: true,
  });
  tokenDirectory.set(TOK_RACER_1, {
    uid: 'uid-racer-1',
    email: 'racer1@saglik.gov.tr',
    emailVerified: true,
  });
  tokenDirectory.set(TOK_RACER_2, {
    uid: 'uid-racer-2',
    email: 'racer2@saglik.gov.tr',
    emailVerified: true,
  });

  // Register 20 parallel users for S644-04A
  for (let i = 1; i <= 10; i++) {
    tokenDirectory.set(`tok-s644-parallel-kth-user-${String(i).padStart(2, '0')}`, {
      uid: `uid-kth-p${i}`,
      email: `kth.p${i}@saglik.gov.tr`,
      emailVerified: true,
    });
    tokenDirectory.set(`tok-s644-parallel-mns-user-${String(i).padStart(2, '0')}`, {
      uid: `uid-mns-p${i}`,
      email: `mns.p${i}@saglik.gov.tr`,
      emailVerified: true,
    });
  }

  const resolveTestUser = async (idToken: string) => {
    const found = tokenDirectory.get(idToken);
    if (!found) return null;
    return { ...found, rawToken: idToken };
  };

  // Note: ZERO db/resolveUserDb/fetchUnitDoc overrides — server MUST read/write real Firestore Emulator via Admin SDK!
  setServerAdminTestOverrides({
    verifyIdToken: resolveTestUser,
  });
  resetInvitationEndpointSecurityStateForTests();

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const address = server.address();
  assert.ok(address && typeof address === 'object', 'Ephemeral HTTP test sunucusu başlatılamadı');
  const baseUrl = `http://127.0.0.1:${address.port}`;

  try {
    await runCheck(
      'S644-03A',
      'YENİ-BULGU-03',
      'Gerçek Express HTTP uçları (db override olmadan) Admin SDK ile gerçek Firestore Emulator belgeleri oluşturmalı ve tüketmeli',
      async () => {
        // Seed pre-existing preferences on uid-fatma-http to verify preservation
        await testEnv.withSecurityRulesDisabled(async (ctx) => {
          await setDoc(doc(ctx.firestore(), 'userProfiles', 'uid-fatma-http'), {
            ownerUid: 'uid-fatma-http',
            activeUnitId: '',
            activeUnitCity: 'Kütahya',
            appRoleMode: 'personnel',
            workerName: '',
            myGroupIdx: -1,
            verificationStatus: 'UNVERIFIED',
            kvkkAccepted: true,
            theme: 'light',
            defaultStartTab: 'calendar',
            createdAt: Timestamp.fromMillis(1700000000000),
            updatedAt: Timestamp.now(),
          });
        });

        const createNonce = `http-create-nonce-${Date.now()}`;
        const createRes = await httpPostJson(
          baseUrl,
          '/api/personnel/invitations/create',
          {
            unitId: UNIT_A_ID,
            unitCode: UNIT_A_CODE,
            personName: 'Fatma Çelik',
            groupIdx: 2,
            requestNonce: createNonce,
          },
          { Authorization: `Bearer ${TOK_DIR_A}` }
        );
        assert.equal(createRes.status, 200, `Beklenen 200, gelen ${createRes.status}: ${JSON.stringify(createRes.body)}`);
        const rawToken = String(createRes.body.rawToken || '');
        const tokenHash = String(createRes.body.tokenHash || '');
        assert.ok(rawToken.length >= 43, 'rawToken üretilmeli');
        assert.equal(
          crypto.createHash('sha256').update(rawToken, 'utf8').digest('hex'),
          tokenHash,
          'tokenHash SHA-256 ile eşleşmeli'
        );

        // Verify real Firestore documents exist in Emulator
        await testEnv.withSecurityRulesDisabled(async (ctx) => {
          const db = ctx.firestore();
          const invSnap = await getDoc(doc(db, 'units', UNIT_A_ID, 'personnelInvitations', tokenHash));
          assert.equal(invSnap.exists(), true, 'personnelInvitations belgesi gerçek Firestore Emulator üzerinde oluşmalı');
          const invData = invSnap.data() as Record<string, unknown>;
          assert.equal(invData.status, 'ACTIVE');
          assert.equal('rawToken' in invData, false, 'Ham token Firestore belgesinde olmamalı');

          const rateSnaps = await getDocs(collection(db, 'securityRateLimits'));
          assert.ok(rateSnaps.size >= 2, 'securityRateLimits gerçek Firestore üzerinde yazılmalı');
          const nonceSnaps = await getDocs(collection(db, 'securityReplayNonces'));
          assert.ok(nonceSnaps.size >= 2, 'securityReplayNonces gerçek Firestore üzerinde yazılmalı');
        });

        // Consume via real Express HTTP endpoint
        const consumeNonce = `http-consume-nonce-${Date.now()}`;
        const consumeRes = await httpPostJson(
          baseUrl,
          '/api/personnel/invitations/consume',
          {
            unitId: UNIT_A_ID,
            unitCode: UNIT_A_CODE,
            personName: 'Fatma Çelik',
            groupIdx: 2,
            invitationToken: rawToken,
            requestNonce: consumeNonce,
          },
          { Authorization: `Bearer ${TOK_FATMA}` }
        );
        assert.equal(consumeRes.status, 200, `Consume 200 bekleniyordu: ${JSON.stringify(consumeRes.body)}`);

        // Verify atomic state in Firestore Emulator
        await testEnv.withSecurityRulesDisabled(async (ctx) => {
          const db = ctx.firestore();
          const invAfter = await getDoc(doc(db, 'units', UNIT_A_ID, 'personnelInvitations', tokenHash));
          assert.equal(invAfter.data()?.status, 'CONSUMED');
          assert.equal(invAfter.data()?.consumedByUid, 'uid-fatma-http');

          const lockAfter = await getDoc(doc(db, 'units', UNIT_A_ID, 'profileLocks', 'fatma_celik'));
          assert.equal(lockAfter.exists(), true);
          assert.equal(lockAfter.data()?.ownerUid, 'uid-fatma-http');
          assert.equal(lockAfter.data()?.verificationStatus, 'VERIFIED');
          assert.equal(lockAfter.data()?.proofTokenHash, tokenHash);

          const profAfter = await getDoc(doc(db, 'userProfiles', 'uid-fatma-http'));
          assert.equal(profAfter.exists(), true);
          assert.equal(profAfter.data()?.verificationStatus, 'VERIFIED');
          assert.equal(profAfter.data()?.personnelKey, 'fatma_celik');
          assert.equal(profAfter.data()?.theme, 'light', 'Kullanıcı tema tercihi korunmalı');
          assert.equal(profAfter.data()?.defaultStartTab, 'calendar', 'Başlangıç sekmesi korunmalı');
          assert.equal(
            (profAfter.data()?.createdAt as Timestamp).toMillis(),
            1700000000000,
            'createdAt değiştirilmemeli'
          );
        });

        // Replaying the same requestNonce MUST return 409
        const replayRes = await httpPostJson(
          baseUrl,
          '/api/personnel/invitations/consume',
          {
            unitId: UNIT_A_ID,
            unitCode: UNIT_A_CODE,
            personName: 'Fatma Çelik',
            groupIdx: 2,
            invitationToken: rawToken,
            requestNonce: consumeNonce,
          },
          { Authorization: `Bearer ${TOK_FATMA}` }
        );
        assert.equal(replayRes.status, 409);

        return 'Gerçek HTTP /create + /consume Admin SDK üzerinden Firestore Emulator belgelerini atomik olarak yazdı ve replay=409 engelledi.';
      }
    );

    await runCheck(
      'S644-03B',
      'YENİ-BULGU-03',
      'Firestore erişilemezken Express davet uçları bellek içi fallback yapmadan HTTP 503 (FIRESTORE_UNAVAILABLE) döndürmeli',
      async () => {
        setServerAdminTestOverrides({
          verifyIdToken: resolveTestUser,
          forceFirestoreUnavailable: true,
        });

        try {
          const create503 = await httpPostJson(
            baseUrl,
            '/api/personnel/invitations/create',
            {
              unitId: UNIT_A_ID,
              unitCode: UNIT_A_CODE,
              personName: 'Zeynep Acar',
              groupIdx: 2,
            },
            { Authorization: `Bearer ${TOK_DIR_A}`, 'X-Forwarded-For': '10.64.5.1' }
          );
          assert.equal(create503.status, 503, `Create 503 bekleniyordu, gelen ${create503.status}`);
          assert.equal(create503.body.code, 'FIRESTORE_UNAVAILABLE');

          const consume503 = await httpPostJson(
            baseUrl,
            '/api/personnel/invitations/consume',
            {
              unitId: UNIT_A_ID,
              unitCode: UNIT_A_CODE,
              personName: 'Zeynep Acar',
              groupIdx: 2,
              invitationToken: 'A'.repeat(43),
            },
            { Authorization: `Bearer ${TOK_ZEYNEP}`, 'X-Forwarded-For': '10.64.5.2' }
          );
          assert.equal(consume503.status, 503, `Consume 503 bekleniyordu, gelen ${consume503.status}`);
          assert.equal(consume503.body.code, 'FIRESTORE_UNAVAILABLE');
        } finally {
          // Restore normal emulator access
          setServerAdminTestOverrides({
            verifyIdToken: resolveTestUser,
          });
        }

        // Also test unconfigured FIRESTORE_EMULATOR_HOST in test mode -> fail-closed 503
        const savedHost = process.env.FIRESTORE_EMULATOR_HOST;
        delete process.env.FIRESTORE_EMULATOR_HOST;
        try {
          const createUnconfigured503 = await httpPostJson(
            baseUrl,
            '/api/personnel/invitations/create',
            {
              unitId: UNIT_A_ID,
              unitCode: UNIT_A_CODE,
              personName: 'Zeynep Acar',
              groupIdx: 2,
            },
            { Authorization: `Bearer ${TOK_DIR_A}` }
          );
          assert.equal(createUnconfigured503.status, 503);
          assert.equal(createUnconfigured503.body.code, 'FIRESTORE_UNAVAILABLE');
        } finally {
          process.env.FIRESTORE_EMULATOR_HOST = savedHost;
        }

        return 'Hem forceFirestoreUnavailable hem yapılandırılmamış Firestore durumunda create/consume HTTP 503 (FIRESTORE_UNAVAILABLE) döndü.';
      }
    );

    await runCheck(
      'S644-03C',
      'YENİ-BULGU-03',
      'İki farklı sunucu instance üzerinde eşzamanlı davet tüketimi yarışında yalnızca 1 istek 200, diğeri 409 almalı',
      async () => {
        const instA = createServerInvitationControllerInstance('s644-inst-a');
        const instB = createServerInvitationControllerInstance('s644-inst-b');
        const instC = createServerInvitationControllerInstance('s644-inst-c');

        const created = await instA.handleCreatePersonnelInvitation({
          authHeader: `Bearer ${TOK_DIR_A}`,
          clientKey: '10.64.4.1',
          unitId: UNIT_A_ID,
          unitCode: UNIT_A_CODE,
          personName: 'Emre Öztürk',
          groupIdx: 3,
          requestNonce: `race-create-${Date.now()}`,
        });
        assert.equal(created.status, 200, `Create failed: ${JSON.stringify(created.body)}`);
        const rawToken = String(created.body.rawToken || '');

        const [race1, race2] = await Promise.all([
          instB.handleConsumePersonnelInvitation({
            authHeader: `Bearer ${TOK_RACER_1}`,
            clientKey: '10.64.4.2',
            unitId: UNIT_A_ID,
            unitCode: UNIT_A_CODE,
            personName: 'Emre Öztürk',
            groupIdx: 3,
            invitationToken: rawToken,
            requestNonce: `race-consume-1-${Date.now()}`,
          }),
          instC.handleConsumePersonnelInvitation({
            authHeader: `Bearer ${TOK_RACER_2}`,
            clientKey: '10.64.4.3',
            unitId: UNIT_A_ID,
            unitCode: UNIT_A_CODE,
            personName: 'Emre Öztürk',
            groupIdx: 3,
            invitationToken: rawToken,
            requestNonce: `race-consume-2-${Date.now()}`,
          }),
        ]);

        const statuses = [race1.status, race2.status].sort((a, b) => a - b);
        assert.deepEqual(statuses, [200, 409], `Yarış sonucu [200, 409] olmalı, gelen: ${JSON.stringify(statuses)}`);

        return 'Çoklu instance eşzamanlı tüketim yarışında Firestore transaction atomikliğiyle tam 1 adet 200 ve 1 adet 409 döndü.';
      }
    );

    // ============================================================================
    // 4. REQ 4: 20 PARALLEL REQUESTS ACROSS 2 UNITS (ZERO GLOBAL CONTEXT BLEED)
    // ============================================================================
    await runCheck(
      'S644-04A',
      'EŞZAMANLILIK-İZOLASYON',
      '2 farklı kurumda 20 paralel davet oluşturma ve 20 paralel tüketim isteğinde sıfır bağlam sızıntısı doğrulanmalı',
      async () => {
        // Clear rate limit buckets for clean 20-way concurrency burst (10 per director)
        await testEnv.withSecurityRulesDisabled(async (ctx) => {
          const snap = await getDocs(collection(ctx.firestore(), 'securityRateLimits'));
          for (const d of snap.docs) {
            await deleteDoc(d.ref);
          }
        });

        interface ParallelSpec {
          unitId: string;
          unitCode: string;
          directorToken: string;
          personName: string;
          personnelKey: string;
          groupIdx: number;
          userToken: string;
          expectedUid: string;
        }

        const specs: ParallelSpec[] = [];
        const groupOfIndex = (idx: number): number => {
          if (idx <= 3) return 0;
          if (idx <= 6) return 1;
          if (idx <= 8) return 2;
          return 3;
        };

        for (let i = 1; i <= 10; i++) {
          const g = groupOfIndex(i);
          specs.push({
            unitId: UNIT_A_ID,
            unitCode: UNIT_A_CODE,
            directorToken: TOK_DIR_A,
            personName: `Kth Personel ${i}`,
            personnelKey: buildPersonLockKey(`Kth Personel ${i}`),
            groupIdx: g,
            userToken: `tok-s644-parallel-kth-user-${String(i).padStart(2, '0')}`,
            expectedUid: `uid-kth-p${i}`,
          });
          specs.push({
            unitId: UNIT_B_ID,
            unitCode: UNIT_B_CODE,
            directorToken: TOK_DIR_B,
            personName: `Mns Personel ${i}`,
            personnelKey: buildPersonLockKey(`Mns Personel ${i}`),
            groupIdx: g,
            userToken: `tok-s644-parallel-mns-user-${String(i).padStart(2, '0')}`,
            expectedUid: `uid-mns-p${i}`,
          });
        }

        assert.equal(specs.length, 20);

        // Fire all 20 creates in parallel over real Express HTTP (10 from Unit A Director IP, 10 from Unit B Director IP)!
        const createResponses = await Promise.all(
          specs.map((spec, idx) =>
            httpPostJson(
              baseUrl,
              '/api/personnel/invitations/create',
              {
                unitId: spec.unitId,
                unitCode: spec.unitCode,
                personName: spec.personName,
                groupIdx: spec.groupIdx,
                requestNonce: `p20-create-${idx}-${Date.now()}`,
              },
              {
                Authorization: `Bearer ${spec.directorToken}`,
                'X-Forwarded-For': spec.unitId === UNIT_A_ID ? '10.64.10.1' : '10.64.20.1',
              }
            )
          )
        );

        const tokens: string[] = [];
        for (let i = 0; i < specs.length; i++) {
          assert.equal(
            createResponses[i].status,
            200,
            `Paralel create #${i} (${specs[i].personName}) başarısız: ${JSON.stringify(createResponses[i].body)}`
          );
          tokens.push(String(createResponses[i].body.rawToken || ''));
        }

        // Fire all 20 consumes in parallel over real Express HTTP (20 distinct user IPs)!
        const consumeResponses = await Promise.all(
          specs.map((spec, idx) =>
            httpPostJson(
              baseUrl,
              '/api/personnel/invitations/consume',
              {
                unitId: spec.unitId,
                unitCode: spec.unitCode,
                personName: spec.personName,
                groupIdx: spec.groupIdx,
                invitationToken: tokens[idx],
                requestNonce: `p20-consume-${idx}-${Date.now()}`,
              },
              {
                Authorization: `Bearer ${spec.userToken}`,
                'X-Forwarded-For': `10.64.30.${idx + 1}`,
              }
            )
          )
        );

        for (let i = 0; i < specs.length; i++) {
          assert.equal(
            consumeResponses[i].status,
            200,
            `Paralel consume #${i} (${specs[i].personName}) başarısız: ${JSON.stringify(consumeResponses[i].body)}`
          );
        }

        // Strictly verify ALL 20 profileLocks + 20 userProfiles in Firestore have ZERO cross-bleed!
        await testEnv.withSecurityRulesDisabled(async (ctx) => {
          const db = ctx.firestore();
          for (const spec of specs) {
            const lockSnap = await getDoc(doc(db, 'units', spec.unitId, 'profileLocks', spec.personnelKey));
            assert.equal(lockSnap.exists(), true, `${spec.unitId}/${spec.personnelKey} kilidi eksik`);
            const lk = lockSnap.data() as Record<string, unknown>;
            assert.equal(lk.ownerUid, spec.expectedUid, `${spec.personnelKey} ownerUid sızıntısı`);
            assert.equal(lk.unitId, spec.unitId, `${spec.personnelKey} unitId sızıntısı`);
            assert.equal(lk.groupIdx, spec.groupIdx, `${spec.personnelKey} groupIdx sızıntısı`);
            assert.equal(lk.verificationStatus, 'VERIFIED');

            const profSnap = await getDoc(doc(db, 'userProfiles', spec.expectedUid));
            assert.equal(profSnap.exists(), true, `userProfiles/${spec.expectedUid} eksik`);
            const pr = profSnap.data() as Record<string, unknown>;
            assert.equal(pr.ownerUid, spec.expectedUid);
            assert.equal(pr.activeUnitId, spec.unitId);
            assert.equal(pr.personnelKey, spec.personnelKey);
            assert.equal(pr.myGroupIdx, spec.groupIdx);
            assert.equal(pr.verificationStatus, 'VERIFIED');
          }
        });

        return '20 paralel /create ve 20 paralel /consume isteği 2 farklı kurumda 0 hata ve 0 bağlam sızıntısı ile tamamlandı.';
      }
    );
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    setServerAdminTestOverrides(null);
  }

  // ============================================================================
  // 5. YENİ-BULGU-04: Unlinked userProfiles read privacy hardening
  // ============================================================================
  await runCheck(
    'S644-05A',
    'YENİ-BULGU-04',
    'Kapsam dışı yönetici ve salt-okunur yönetici bağlanmamış userProfiles belgesini okuyamamalı; yetkili kapsam içi yönetici manuel onayda okuyabilmeli',
    async () => {
      await testEnv.withSecurityRulesDisabled(async (ctx) => {
        const db = ctx.firestore();
        const now = Timestamp.now();
        // Unlinked Kütahya candidate profile
        await setDoc(doc(db, 'userProfiles', 'uid-unlinked-kth'), {
          ownerUid: 'uid-unlinked-kth',
          activeUnitId: '',
          activeUnitCity: 'Kütahya',
          appRoleMode: 'personnel',
          workerName: '',
          myGroupIdx: -1,
          verificationStatus: 'UNVERIFIED',
          kvkkAccepted: true,
          theme: 'light',
          defaultStartTab: 'calendar',
          createdAt: Timestamp.fromMillis(1710000000000),
          updatedAt: now,
        });
        // Unlinked profile with EMPTY activeUnitCity
        await setDoc(doc(db, 'userProfiles', 'uid-unlinked-nocity'), {
          ownerUid: 'uid-unlinked-nocity',
          activeUnitId: '',
          activeUnitCity: '',
          appRoleMode: 'personnel',
          workerName: '',
          myGroupIdx: -1,
          verificationStatus: 'UNVERIFIED',
          kvkkAccepted: true,
          theme: 'dark',
          defaultStartTab: 'home',
          createdAt: now,
          updatedAt: now,
        });
      });

      // Manisa Director CANNOT read Kütahya unlinked profile
      await assertFails(getDoc(doc(dirBDb, 'userProfiles', 'uid-unlinked-kth')));
      // Kütahya View-Only Admin (no personnel.approve/edit/create) CANNOT read Kütahya unlinked profile
      await assertFails(getDoc(doc(viewOnlyADb, 'userProfiles', 'uid-unlinked-kth')));
      // Even Kütahya Director CANNOT read unlinked profile with empty activeUnitCity
      await assertFails(getDoc(doc(dirADb, 'userProfiles', 'uid-unlinked-nocity')));
      // Outsider & Verified worker CANNOT read unlinked profile
      await assertFails(getDoc(doc(outsiderDb, 'userProfiles', 'uid-unlinked-kth')));
      await assertFails(getDoc(doc(ahmetDb, 'userProfiles', 'uid-unlinked-kth')));

      // Legitimate in-scope Kütahya Director CAN read unlinked Kütahya profile and complete manual approval preserving preferences!
      await assertSucceeds(getDoc(doc(dirADb, 'userProfiles', 'uid-unlinked-kth')));
      const approvalRes = await approveManualPersonnelAccountLinkInCloud({
        unitId: UNIT_A_ID,
        unitCode: UNIT_A_CODE,
        personName: 'Elif Kurt',
        groupIdx: 3,
        targetOwnerUid: 'uid-unlinked-kth',
        reason: 'Yüz yüze kimlik doğrulaması tamamlandı',
        callerAdminDoc: unitADirectorDoc,
        user: { uid: 'uid-dir-a', email: unitADirectorDoc.email, emailVerified: true },
        db: dirADb,
      });
      assert.equal(approvalRes.status, 'VERIFIED');

      const linkedProf = await getDoc(doc(dirADb, 'userProfiles', 'uid-unlinked-kth'));
      assert.equal(linkedProf.data()?.theme, 'light', 'Manuel onay sonrası tema tercihi korunmalı');
      assert.equal(linkedProf.data()?.defaultStartTab, 'calendar', 'Manuel onay sonrası sekme tercihi korunmalı');
      assert.equal(
        (linkedProf.data()?.createdAt as Timestamp).toMillis(),
        1710000000000,
        'Manuel onay sonrası createdAt korunmalı'
      );

      return 'Kapsam dışı ve salt-okunur yönetici engellendi; kapsam içi yetkili yönetici manuel onay + tercih korumasını başardı.';
    }
  );

  // ============================================================================
  // 6. YENİ-BULGU-06: profileLocks read restriction + tableMeta / announcements schema validation
  // ============================================================================
  await runCheck(
    'S644-06A',
    'YENİ-BULGU-06',
    'profileLocks okuma/listeleme erişimi anonim, doğrulanmamış, kurum dışı ve yetkisiz kullanıcılara kapalı olmalı',
    async () => {
      // Unauthenticated get & list -> DENIED
      await assertFails(getDoc(doc(unauthDb, 'units', UNIT_A_ID, 'profileLocks', 'ahmet_yilmaz')));
      await assertFails(getDocs(collection(unauthDb, 'units', UNIT_A_ID, 'profileLocks')));

      // Unverified email user -> DENIED
      await assertFails(getDoc(doc(unverifiedEmailDb, 'units', UNIT_A_ID, 'profileLocks', 'ahmet_yilmaz')));

      // Unlinked outsider -> DENIED
      await assertFails(getDoc(doc(outsiderDb, 'units', UNIT_A_ID, 'profileLocks', 'ahmet_yilmaz')));
      await assertFails(getDocs(collection(outsiderDb, 'units', UNIT_A_ID, 'profileLocks')));

      // Cross-unit verified personnel (Selin from Unit B) -> DENIED
      await assertFails(getDoc(doc(selinBDb, 'units', UNIT_A_ID, 'profileLocks', 'ahmet_yilmaz')));
      await assertFails(getDocs(collection(selinBDb, 'units', UNIT_A_ID, 'profileLocks')));

      // Cross-unit admin (Manisa Director) -> DENIED
      await assertFails(getDoc(doc(dirBDb, 'units', UNIT_A_ID, 'profileLocks', 'ahmet_yilmaz')));
      await assertFails(getDocs(collection(dirBDb, 'units', UNIT_A_ID, 'profileLocks')));

      // Group 0 GS CANNOT read Group 1 lock (Ayşe Demir) or list all locks
      await assertFails(getDoc(doc(gs0ADb, 'units', UNIT_A_ID, 'profileLocks', 'ayse_demir')));
      await assertFails(
        getDocs(query(collection(gs0ADb, 'units', UNIT_A_ID, 'profileLocks'), where('unitId', '==', UNIT_A_ID)))
      );
      // Group 0 GS CAN read Group 0 lock & list Group 0 locks
      await assertSucceeds(getDoc(doc(gs0ADb, 'units', UNIT_A_ID, 'profileLocks', 'ahmet_yilmaz')));
      await assertSucceeds(
        getDocs(
          query(
            collection(gs0ADb, 'units', UNIT_A_ID, 'profileLocks'),
            where('unitId', '==', UNIT_A_ID),
            where('groupIdx', '==', 0)
          )
        )
      );

      // Same-unit verified personnel (Ahmet) CANNOT list all unit profileLocks, CAN list own lock, CAN get colleague lock (for swap)
      await assertFails(
        getDocs(query(collection(ahmetDb, 'units', UNIT_A_ID, 'profileLocks'), where('unitId', '==', UNIT_A_ID)))
      );
      await assertSucceeds(
        getDocs(
          query(
            collection(ahmetDb, 'units', UNIT_A_ID, 'profileLocks'),
            where('unitId', '==', UNIT_A_ID),
            where('ownerUid', '==', 'uid-ahmet')
          )
        )
      );
      await assertSucceeds(getDoc(doc(ahmetDb, 'units', UNIT_A_ID, 'profileLocks', 'ayse_demir')));

      return 'profileLocks anonim/kurum dışı/kapsam dışı/toplu personel listeleme erişimleri engellendi; meşru kapsamlar korundu.';
    }
  );

  await runCheck(
    'S644-06B',
    'YENİ-BULGU-06',
    'announcements, announcements/chunks ve tableMeta update kuralları şema ve değişmez alan doğrulaması yapmalı',
    async () => {
      // announcements invalid updates -> DENIED
      await assertFails(
        updateDoc(doc(dirADb, 'units', UNIT_A_ID, 'announcements', 'ann-1'), {
          title: '',
          updatedAt: serverTimestamp(),
        })
      );
      await assertFails(
        updateDoc(doc(dirADb, 'units', UNIT_A_ID, 'announcements', 'ann-1'), {
          title: 'X'.repeat(141),
          updatedAt: serverTimestamp(),
        })
      );
      await assertFails(
        updateDoc(doc(dirADb, 'units', UNIT_A_ID, 'announcements', 'ann-1'), {
          content: '',
          updatedAt: serverTimestamp(),
        })
      );
      await assertFails(
        updateDoc(doc(dirADb, 'units', UNIT_A_ID, 'announcements', 'ann-1'), {
          injectedField: 'evil',
          updatedAt: serverTimestamp(),
        })
      );
      await assertFails(
        updateDoc(doc(dirADb, 'units', UNIT_A_ID, 'announcements', 'ann-1'), {
          authorUid: 'hijacked-uid',
          updatedAt: serverTimestamp(),
        })
      );
      // Valid announcement update -> ALLOW
      await assertSucceeds(
        updateDoc(doc(dirADb, 'units', UNIT_A_ID, 'announcements', 'ann-1'), {
          title: 'Güncellenmiş Kurum Duyurusu',
          content: 'Geçerli güncellenmiş metin',
          updatedAt: serverTimestamp(),
        })
      );

      // announcements/chunks invalid update -> DENIED
      await assertFails(
        updateDoc(doc(dirADb, 'units', UNIT_A_ID, 'announcements', 'ann-1', 'chunks', '0'), {
          unitId: UNIT_B_ID,
        })
      );
      await assertFails(
        updateDoc(doc(dirADb, 'units', UNIT_A_ID, 'announcements', 'ann-1', 'chunks', '0'), {
          unknownKey: 123,
        })
      );
      await assertFails(
        updateDoc(doc(dirADb, 'units', UNIT_A_ID, 'announcements', 'ann-1', 'chunks', '0'), {
          chunkData: '',
        })
      );

      // tableMeta invalid updates -> DENIED
      await assertFails(
        updateDoc(doc(dirADb, 'units', UNIT_A_ID, 'tableMeta', 'default'), {
          tableTheme: 'hacked-theme',
          updatedAt: serverTimestamp(),
        })
      );
      await assertFails(
        updateDoc(doc(dirADb, 'units', UNIT_A_ID, 'tableMeta', 'default'), {
          fontSize: 'xxl',
          updatedAt: serverTimestamp(),
        })
      );
      await assertFails(
        updateDoc(doc(dirADb, 'units', UNIT_A_ID, 'tableMeta', 'default'), {
          unitId: UNIT_B_ID,
          updatedAt: serverTimestamp(),
        })
      );
      await assertFails(
        updateDoc(doc(dirADb, 'units', UNIT_A_ID, 'tableMeta', 'default'), {
          injectedMeta: true,
          updatedAt: serverTimestamp(),
        })
      );
      // Valid tableMeta update -> ALLOW
      await assertSucceeds(
        updateDoc(doc(dirADb, 'units', UNIT_A_ID, 'tableMeta', 'default'), {
          tableTheme: 'classic',
          fontSize: 'lg',
          rowDensity: 'compact',
          updatedByUid: 'uid-dir-a',
          updatedAt: serverTimestamp(),
        })
      );

      return 'announcements, chunks ve tableMeta geçersiz/enjeksiyonlu update denemeleri reddedildi; geçerli güncellemeler onaylandı.';
    }
  );

  await testEnv.cleanup();

  const passed = results.filter((r) => r.status === 'PASS').length;
  const failed = results.filter((r) => r.status === 'FAIL').length;

  console.log('\n============================================================');
  console.log(`AŞAMA 6.4A.4 GÜVENLİK DOĞRULAMA SONUCU: ${passed}/${results.length} PASS | ${failed} FAIL`);
  console.log('============================================================');

  if (failed > 0) {
    process.exit(1);
  }
  process.exit(0);
}

runStage644Suite().catch((err) => {
  console.error('Stage 6.4A.4 Suite Fatal Error:', err);
  process.exit(1);
});
