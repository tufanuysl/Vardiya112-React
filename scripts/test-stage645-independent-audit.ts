/**
 * VARDİYA 112 – AŞAMA 6.4A.5: BAĞIMSIZ GÜVENLİK DENETİMİ VE SALDIRI TEST PAKETİ
 *
 * STRICT AUDIT RULES:
 * - Local codebase & local Firebase Emulator (`demo-vardiya112`) ONLY.
 * - ZERO modifications to production code (`server.ts`, `firestore.rules`, `src/**`).
 * - NEVER hides failures or weakens assertions; discovered security flaws MUST fail loudly.
 */
process.env.STAGE3_TEST_IMPORT = '1';
process.env.GCLOUD_PROJECT = 'demo-vardiya112';
process.env.GOOGLE_CLOUD_PROJECT = 'demo-vardiya112';
process.env.FIRESTORE_EMULATOR_HOST = process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8080';

import { testRules } from './lib-test-rules';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import type { AddressInfo } from 'net';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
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
  writeBatch,
  type Firestore,
} from 'firebase/firestore';
import { getApps as getAdminApps, initializeApp as initializeAdminApp } from 'firebase-admin/app';
import { getFirestore as getAdminFirestore, type Firestore as AdminFirestore } from 'firebase-admin/firestore';

import {
  app,
  createServerInvitationControllerInstance,
  handleServerConsumePersonnelInvitation,
  handleServerCreatePersonnelInvitation,
  resetInvitationEndpointSecurityStateForTests,
  setServerAdminTestOverrides,
  type VerifiedFirebaseTokenUser,
} from '../server';
import { runStage5MigrationDryRun } from './stage5-migration-dry-run';
import {
  buildPersonLockKey,
  linkPersonnelAccountInCloud,
  setServiceRuntimeTestContext,
} from '../src/services/institutionUnitService';

const PROJECT_ID = 'demo-vardiya112';
const RULES_PATH = path.resolve(process.cwd(), 'firestore.rules');

interface TestResult {
  id: string;
  group: string;
  name: string;
  passed: boolean;
  severity?: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';
  detail: string;
}

const results: TestResult[] = [];

async function runAuditTest(
  id: string,
  group: string,
  name: string,
  fn: () => Promise<string | void>,
  severity?: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW'
): Promise<void> {
  try {
    const detail = (await fn()) || 'OK';
    results.push({ id, group, name, passed: true, severity, detail });
    console.log(`  ✅ [${id}] ${name} — ${detail}`);
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err);
    results.push({ id, group, name, passed: false, severity, detail });
    const sevTag = severity ? ` [${severity}]` : '';
    console.error(`  ❌ [${id}]${sevTag} ${name} — ${detail}`);
  }
}

function assert(cond: unknown, msg: string): void {
  if (!cond) throw new Error(msg);
}

function makeUnitDoc(unitId: string, unitCode: string, city: string, g0: string, g1: string) {
  const now = Timestamp.now();
  return {
    name: `${city} ${unitCode} Birimi`,
    institutionType: 'CAGRI_ALICI',
    city,
    unitCode,
    ownerUid: 'uid-super',
    ownerName: 'Ana Yönetici',
    adminUids: ['uid-super'],
    numGroups: 2,
    is24HourSystem: true,
    dayStart: '08:00',
    dayEnd: '20:00',
    nightStart: '20:00',
    nightEnd: '08:00',
    shift24Start: '08:00',
    restHours: 72,
    dayRestHours: 48,
    nightRestHours: 48,
    shiftTransition: 'ALTERNATE',
    groupCycleMode: '112_CLASSIC',
    groupNames: ['1. Grup', '2. Grup'],
    groupMembers: [g0, g1],
    refDate: '2026-01-01',
    refGroupIdx: 0,
    refType: 'GUNDUZ',
    announcement: 'Denetim Testi',
    createdAt: now,
    updatedAt: now,
  };
}

function makeAdminDoc(email: string, uid: string, overrides: Record<string, unknown> = {}) {
  const now = Timestamp.now();
  return {
    email,
    uid,
    name: 'Test Yönetici',
    institutionType: 'CAGRI_ALICI',
    unitCode: 'KUTAHYA_112',
    adminRole: 'UNIT_SUPERVISOR',
    assignedGroupIdx: -1,
    hierarchyTier: 'INSTITUTION_ADMIN',
    city: 'Kütahya',
    permissions: ['admin.panel.access', 'personnel.view', 'personnel.edit', 'personnel.create', 'personnel.approve'],
    addedByEmail: 'superadmin@vardiya112.test',
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

function makeUserProfileDoc(uid: string, overrides: Record<string, unknown> = {}) {
  const now = Timestamp.now();
  return {
    ownerUid: uid,
    activeUnitId: '',
    activeUnitCity: 'Kütahya',
    unitCode: '',
    appRoleMode: 'personnel',
    workerName: '',
    personKey: '',
    personnelKey: '',
    myGroupIdx: 0,
    groupIdx: 0,
    verificationStatus: 'UNVERIFIED',
    kvkkAccepted: true,
    theme: 'ocean',
    defaultStartTab: 'calendar',
    deletedAnnouncementIds: ['ann-keep-1'],
    deletedRejectedReqIds: ['rej-keep-1'],
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

async function seedBaseData(testEnv: RulesTestEnvironment): Promise<void> {
  await testEnv.clearFirestore();
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    const now = Timestamp.now();

    // Unit A (Kütahya) & Unit B (İzmir)
    await setDoc(
      doc(db, 'units', 'unit-a'),
      makeUnitDoc(
        'unit-a',
        'KUTAHYA_112',
        'Kütahya',
        'Ahmet Yılmaz\nMehmet Kaya\nAli Veli\nZeynep Demir\nLegacy Personel\nConflict Personel\nAnon Hedef',
        'Fatma Şahin\nAyşe Çelik'
      )
    );
    await setDoc(
      doc(db, 'units', 'unit-b'),
      makeUnitDoc(
        'unit-b',
        'IZMIR_112',
        'İzmir',
        'Ahmet Yılmaz\nHasan Öztürk',
        'Mustafa Arslan'
      )
    );

    // Admins
    await setDoc(doc(db, 'authorizedAdmins', 'admin-a@kurum.tr'), makeAdminDoc('admin-a@kurum.tr', 'uid-admin-a'));
    await setDoc(
      doc(db, 'authorizedAdmins', 'admin-a-g0@kurum.tr'),
      makeAdminDoc('admin-a-g0@kurum.tr', 'uid-admin-a-g0', {
        adminRole: 'GROUP_SUPERVISOR',
        hierarchyTier: 'GROUP_ADMIN',
        assignedGroupIdx: 0,
        permissions: ['admin.panel.access', 'personnel.view', 'personnel.edit', 'personnel.create', 'personnel.approve'],
      })
    );
    await setDoc(
      doc(db, 'authorizedAdmins', 'admin-a-view@kurum.tr'),
      makeAdminDoc('admin-a-view@kurum.tr', 'uid-admin-a-view', {
        permissions: ['admin.panel.access', 'personnel.view'],
      })
    );
    await setDoc(
      doc(db, 'authorizedAdmins', 'admin-b@kurum.tr'),
      makeAdminDoc('admin-b@kurum.tr', 'uid-admin-b', {
        unitCode: 'IZMIR_112',
        city: 'İzmir',
      })
    );

    // Pre-bound verified user in Unit A: Ahmet Yılmaz (uid-ahmet)
    const ahmetKey = buildPersonLockKey('Ahmet Yılmaz');
    await setDoc(doc(db, 'units', 'unit-a', 'profileLocks', ahmetKey), {
      unitId: 'unit-a',
      unitCode: 'KUTAHYA_112',
      personKey: ahmetKey,
      personnelKey: ahmetKey,
      personName: 'Ahmet Yılmaz',
      groupIdx: 0,
      ownerUid: 'uid-ahmet',
      ownerDisplayLabel: 'Doğrulanmış Google Hesabı',
      verificationStatus: 'VERIFIED',
      proofTokenHash: 'a'.repeat(64),
      createdAt: now,
      updatedAt: now,
    });
    await setDoc(
      doc(db, 'userProfiles', 'uid-ahmet'),
      makeUserProfileDoc('uid-ahmet', {
        activeUnitId: 'unit-a',
        activeUnitCity: 'Kütahya',
        unitCode: 'KUTAHYA_112',
        workerName: 'Ahmet Yılmaz',
        personKey: ahmetKey,
        personnelKey: ahmetKey,
        myGroupIdx: 0,
        groupIdx: 0,
        verificationStatus: 'VERIFIED',
        proofTokenHash: 'a'.repeat(64),
      })
    );

    // Personnel directory entry for Legacy Personel & Ahmet Yılmaz (to test access gating)
    const legacyKey = buildPersonLockKey('Legacy Personel');
    await setDoc(doc(db, 'units', 'unit-a', 'personnelDirectory', legacyKey), {
      unitId: 'unit-a',
      city: 'Kütahya',
      unitCode: 'KUTAHYA_112',
      personKey: legacyKey,
      personName: 'Legacy Personel',
      groupIdx: 0,
      ownerUid: 'uid-legacy',
      title: 'ATT',
      phone: '05551112233',
      email: 'legacy@kurum.tr',
      employeeCode: 'SICIL-999',
      privateNotes: 'GİZLİ SAĞLIK NOTU',
      isGroupSupervisor: false,
      createdByUid: 'uid-super',
      createdAt: now,
      updatedAt: now,
    });

    // Legacy profileLock WITHOUT verificationStatus field (pre-6.4A legacy account)
    await setDoc(doc(db, 'units', 'unit-a', 'profileLocks', legacyKey), {
      unitId: 'unit-a',
      unitCode: 'KUTAHYA_112',
      personKey: legacyKey,
      personnelKey: legacyKey,
      personName: 'Legacy Personel',
      groupIdx: 0,
      ownerUid: 'uid-legacy',
      ownerDisplayLabel: 'Eski Hesap',
      createdAt: now,
      updatedAt: now,
    });
    await setDoc(doc(db, 'userProfiles', 'uid-legacy'), {
      ownerUid: 'uid-legacy',
      activeUnitId: 'unit-a',
      activeUnitCity: 'Kütahya',
      unitCode: 'KUTAHYA_112',
      appRoleMode: 'personnel',
      workerName: 'Legacy Personel',
      personKey: legacyKey,
      personnelKey: legacyKey,
      myGroupIdx: 0,
      groupIdx: 0,
      kvkkAccepted: true,
      theme: 'light',
      defaultStartTab: 'home',
      createdAt: now,
      updatedAt: now,
    });

    // Quarantined CONFLICT profileLock & userProfile
    const conflictKey = buildPersonLockKey('Conflict Personel');
    await setDoc(doc(db, 'units', 'unit-a', 'profileLocks', conflictKey), {
      unitId: 'unit-a',
      unitCode: 'KUTAHYA_112',
      personKey: conflictKey,
      personnelKey: conflictKey,
      personName: 'Conflict Personel',
      groupIdx: 0,
      ownerUid: 'uid-conflict',
      ownerDisplayLabel: 'Karantina Hesap',
      verificationStatus: 'CONFLICT',
      createdAt: now,
      updatedAt: now,
    });
    await setDoc(
      doc(db, 'userProfiles', 'uid-conflict'),
      makeUserProfileDoc('uid-conflict', {
        activeUnitId: 'unit-a',
        unitCode: 'KUTAHYA_112',
        workerName: 'Conflict Personel',
        personKey: conflictKey,
        personnelKey: conflictKey,
        myGroupIdx: 0,
        groupIdx: 0,
        verificationStatus: 'CONFLICT',
      })
    );

    // Unlinked userProfile in Kütahya (for unlinked read checks)
    await setDoc(
      doc(db, 'userProfiles', 'uid-unlinked-kutahya'),
      makeUserProfileDoc('uid-unlinked-kutahya', {
        activeUnitId: '',
        activeUnitCity: 'Kütahya',
        verificationStatus: 'UNVERIFIED',
      })
    );

    // Existing profile with preferences for Mehmet Kaya (unlinked, ready to consume invitation)
    await setDoc(
      doc(db, 'userProfiles', 'uid-mehmet'),
      makeUserProfileDoc('uid-mehmet', {
        activeUnitId: '',
        activeUnitCity: 'Kütahya',
        theme: 'midnight',
        defaultStartTab: 'calendar',
        kvkkAccepted: true,
        deletedAnnouncementIds: ['keep-ann-42'],
      })
    );

    // Announcement & tableMeta for immutable field checks
    await setDoc(doc(db, 'units', 'unit-a', 'announcements', 'ann-1'), {
      unitId: 'unit-a',
      title: 'Resmi Duyuru',
      content: 'İlk içerik',
      authorName: 'Yönetici A',
      authorUid: 'uid-admin-a',
      attachmentName: '',
      attachmentType: '',
      attachmentDataUrl: '',
      createdAt: now,
      updatedAt: now,
    });
    await setDoc(doc(db, 'units', 'unit-a', 'tableMeta', 'default'), {
      unitId: 'unit-a',
      tableTheme: 'modern',
      fontSize: 'md',
      rowDensity: 'normal',
      highlightWeekends: true,
      zebraGroups: true,
      colorizeShiftCodes: true,
      showTotalsColumn: true,
      highlightToday: true,
      boldGroupDividers: true,
      showLegend: true,
      customTitle: 'Vardiya Tablosu',
      cellHighlights: {},
      updatedByUid: 'uid-admin-a',
      createdAt: now,
      updatedAt: now,
    });

    // Security collections (for client zero-access rules test)
    await setDoc(doc(db, 'securityRateLimits', 'seed_bucket'), {
      bucketId: 'seed_bucket',
      scopeType: 'IP',
      count: 1,
      windowStartMs: Date.now(),
      expiresAtMs: Date.now() + 60_000,
    });
    await setDoc(doc(db, 'securityReplayNonces', 'seed_nonce'), {
      nonceId: 'seed_nonce',
      uid: 'uid-admin-a',
      endpoint: '/api/personnel/invitations/create',
      expiresAtMs: Date.now() + 60_000,
    });
  });
}

async function main(): Promise<void> {
  console.log('\n======================================================================');
  console.log('VARDİYA 112 – AŞAMA 6.4A.5 BAĞIMSIZ GÜVENLİK DENETİMİ TEST PAKETİ');
  console.log('======================================================================\n');

  const rules = testRules();
  const testEnv = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: { host: '127.0.0.1', port: 8080, rules },
  });

  const adminApp =
    getAdminApps().find((a) => a.name === 'stage645-audit-admin') ||
    initializeAdminApp({ projectId: PROJECT_ID }, 'stage645-audit-admin');
  const adminDb: AdminFirestore = getAdminFirestore(adminApp);

  const TOK = {
    adminA: 'test-token-admin-a-0000000000000000000001',
    adminAG0: 'test-token-admin-a-g0-0000000000000000002',
    adminAView: 'test-token-admin-a-view-00000000000000003',
    adminB: 'test-token-admin-b-0000000000000000000004',
    adminUnverified: 'test-token-admin-unverified-0000000000005',
    mehmet: 'test-token-mehmet-00000000000000000000006',
    ali: 'test-token-ali-00000000000000000000000007',
    zeynep: 'test-token-zeynep-00000000000000000000008',
    ahmet: 'test-token-ahmet-000000000000000000000009',
    unverifiedUser: 'test-token-unverified-user-00000000000010',
    anonNoEmail: 'test-token-anon-no-email-claim-0000000011',
    c1RateUser: 'test-token-c1-rate-user-00000000000000012',
  };

  const tokenUsers: Record<string, VerifiedFirebaseTokenUser> = {
    [TOK.adminA]: {
      uid: 'uid-admin-a',
      email: 'admin-a@kurum.tr',
      emailVerified: true,
      rawToken: TOK.adminA,
    },
    [TOK.adminAG0]: {
      uid: 'uid-admin-a-g0',
      email: 'admin-a-g0@kurum.tr',
      emailVerified: true,
      rawToken: TOK.adminAG0,
    },
    [TOK.adminAView]: {
      uid: 'uid-admin-a-view',
      email: 'admin-a-view@kurum.tr',
      emailVerified: true,
      rawToken: TOK.adminAView,
    },
    [TOK.adminB]: {
      uid: 'uid-admin-b',
      email: 'admin-b@kurum.tr',
      emailVerified: true,
      rawToken: TOK.adminB,
    },
    [TOK.adminUnverified]: {
      uid: 'uid-admin-a',
      email: 'admin-a@kurum.tr',
      emailVerified: false,
      rawToken: TOK.adminUnverified,
    },
    [TOK.mehmet]: {
      uid: 'uid-mehmet',
      email: 'mehmet@kurum.tr',
      emailVerified: true,
      rawToken: TOK.mehmet,
    },
    [TOK.ali]: {
      uid: 'uid-ali',
      email: 'ali@kurum.tr',
      emailVerified: true,
      rawToken: TOK.ali,
    },
    [TOK.zeynep]: {
      uid: 'uid-zeynep',
      email: 'zeynep@kurum.tr',
      emailVerified: true,
      rawToken: TOK.zeynep,
    },
    [TOK.ahmet]: {
      uid: 'uid-ahmet',
      email: 'ahmet@kurum.tr',
      emailVerified: true,
      rawToken: TOK.ahmet,
    },
    [TOK.unverifiedUser]: {
      uid: 'uid-unverified-user',
      email: 'unverified@kurum.tr',
      emailVerified: false,
      rawToken: TOK.unverifiedUser,
    },
    // Mirrors exact return object of server.ts:412 when JWT payload has NO `email` and NO `email_verified` claim:
    // `emailVerified: (undefined as any) !== false` === `true`!
    [TOK.anonNoEmail]: {
      uid: 'uid-anon-no-email',
      email: undefined,
      emailVerified: (undefined as unknown as boolean) !== false,
      rawToken: TOK.anonNoEmail,
    },
    [TOK.c1RateUser]: {
      uid: 'uid-c1-rate-user',
      email: 'c1-rate@kurum.tr',
      emailVerified: true,
      rawToken: TOK.c1RateUser,
    },
  };

  setServerAdminTestOverrides({
    adminDb,
    firestoreProjectId: PROJECT_ID,
    verifyIdToken: async (idToken: string) => tokenUsers[idToken] || null,
  });

  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve) => server.once('listening', () => resolve()));
  const baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

  try {
    await seedBaseData(testEnv);
    resetInvitationEndpointSecurityStateForTests();

    console.log('--- BÖLÜM A: ADMIN SDK VE SUNUCU YETKİLENDİRMESİ ---');

    await runAuditTest('A1', 'AdminSDK', 'Eksik/sahte Bearer token tüm korumalı Express uçlarında 401 döner', async () => {
      const endpoints = [
        '/api/personnel/invitations/create',
        '/api/personnel/invitations/consume',
        '/api/admin/verify-permission',
        '/api/shift-schedule/analyze',
        '/api/voice/transcribe',
      ];
      for (const ep of endpoints) {
        const r1 = await fetch(`${baseUrl}${ep}`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Requested-With': 'Vardiya112Client',
          },
          body: JSON.stringify({
            unitId: 'unit-a',
            unitCode: 'KUTAHYA_112',
            personName: 'Mehmet Kaya',
            groupIdx: 0,
            invitationToken: 'fake-token-12345678901234567890',
          }),
        });
        assert(r1.status === 401, `${ep} eksik token ile ${r1.status} döndü (beklenen 401)`);

        const r2 = await fetch(`${baseUrl}${ep}`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Requested-With': 'Vardiya112Client',
            Authorization: 'Bearer invalid.jwt.token.value.that.is.long.enough.1234567890',
          },
          body: JSON.stringify({
            unitId: 'unit-a',
            unitCode: 'KUTAHYA_112',
            personName: 'Mehmet Kaya',
            groupIdx: 0,
            invitationToken: 'fake-token-12345678901234567890',
          }),
        });
        assert(r2.status === 401, `${ep} sahte token ile ${r2.status} döndü (beklenen 401)`);
      }
      return '5 korumalı endpoint eksik ve sahte token ile 401 reddetti';
    });

    await runAuditTest('A2', 'AdminSDK', 'Açık emailVerified=false kullanıcı create/consume/verify-permission reddedilir', async () => {
      const rCreate = await handleServerCreatePersonnelInvitation({
        authHeader: `Bearer ${TOK.adminUnverified}`,
        clientKey: 'audit-a2-1',
        unitId: 'unit-a',
        unitCode: 'KUTAHYA_112',
        personName: 'Mehmet Kaya',
        groupIdx: 0,
        adminDb,
      });
      assert(rCreate.status === 401 || rCreate.status === 403, `Unverified admin create ${rCreate.status} döndü`);

      const rConsume = await handleServerConsumePersonnelInvitation({
        authHeader: `Bearer ${TOK.unverifiedUser}`,
        clientKey: 'audit-a2-2',
        unitId: 'unit-a',
        unitCode: 'KUTAHYA_112',
        personName: 'Mehmet Kaya',
        groupIdx: 0,
        invitationToken: 'x'.repeat(32),
        adminDb,
      });
      assert(rConsume.status === 401 || rConsume.status === 403, `Unverified user consume ${rConsume.status} döndü`);
      return `create=${rCreate.status}, consume=${rConsume.status}`;
    });

    await runAuditTest('A3', 'AdminSDK', 'Sahte targetScope / unitCode / city / groupIdx / personnelKey istemci verisi yetki kaynağı kabul edilmez', async () => {
      // Admin B (İzmir) tries to spoof targetScope to Kütahya / unit-a
      const rCrossUnit = await handleServerCreatePersonnelInvitation({
        authHeader: `Bearer ${TOK.adminB}`,
        clientKey: 'audit-a3-1',
        unitId: 'unit-a',
        unitCode: 'KUTAHYA_112',
        personName: 'Mehmet Kaya',
        groupIdx: 0,
        targetScope: { city: 'İzmir', unitCode: 'IZMIR_112', unitId: 'unit-b', groupIdx: 0 },
        adminDb,
      });
      assert(rCrossUnit.status === 403, `Cross-unit spoof ${rCrossUnit.status} döndü (beklenen 403)`);

      // Group 0 Admin tries to create invitation for Group 1 personnel
      const rCrossGroup = await handleServerCreatePersonnelInvitation({
        authHeader: `Bearer ${TOK.adminAG0}`,
        clientKey: 'audit-a3-2',
        unitId: 'unit-a',
        unitCode: 'KUTAHYA_112',
        personName: 'Fatma Şahin',
        groupIdx: 1,
        targetScope: { city: 'Kütahya', unitCode: 'KUTAHYA_112', unitId: 'unit-a', groupIdx: 0 },
        adminDb,
      });
      assert(rCrossGroup.status === 403, `Cross-group spoof ${rCrossGroup.status} döndü (beklenen 403)`);

      // View-only admin tries to create invitation
      const rViewOnly = await handleServerCreatePersonnelInvitation({
        authHeader: `Bearer ${TOK.adminAView}`,
        clientKey: 'audit-a3-3',
        unitId: 'unit-a',
        unitCode: 'KUTAHYA_112',
        personName: 'Mehmet Kaya',
        groupIdx: 0,
        adminDb,
      });
      assert(rViewOnly.status === 403, `View-only admin ${rViewOnly.status} döndü (beklenen 403)`);

      // Normal user tries to create invitation
      const rNormalUser = await handleServerCreatePersonnelInvitation({
        authHeader: `Bearer ${TOK.mehmet}`,
        clientKey: 'audit-a3-4',
        unitId: 'unit-a',
        unitCode: 'KUTAHYA_112',
        personName: 'Mehmet Kaya',
        groupIdx: 0,
        adminDb,
      });
      assert(rNormalUser.status === 403, `Normal user ${rNormalUser.status} döndü (beklenen 403)`);

      // Spoofed personnelKey
      const rSpoofKey = await handleServerCreatePersonnelInvitation({
        authHeader: `Bearer ${TOK.adminA}`,
        clientKey: 'audit-a3-5',
        unitId: 'unit-a',
        unitCode: 'KUTAHYA_112',
        personName: 'Mehmet Kaya',
        personnelKey: 'ahmet_yilmaz',
        groupIdx: 0,
        adminDb,
      });
      assert(rSpoofKey.status === 400, `Spoofed personnelKey ${rSpoofKey.status} döndü (beklenen 400)`);
      return 'Tüm sahte kapsam/yetki/anahtar denemeleri 400/403 ile reddedildi';
    });

    await runAuditTest(
      'A4',
      'AdminSDK',
      '[BULGU-645-02 KONTROLÜ] verifyFirebaseIdToken eksik email_verified claimini true yapmamalı ve e-postasız hesap davet tüketememeli',
      async () => {
        const serverSource = fs.readFileSync(path.resolve(process.cwd(), 'server.ts'), 'utf8');
        const hasUnsafeCoercion = /emailVerified:\s*payload\.email_verified\s*!==\s*false/.test(serverSource);

        const invRes = await handleServerCreatePersonnelInvitation({
          authHeader: `Bearer ${TOK.adminA}`,
          clientKey: 'audit-a4-create',
          unitId: 'unit-a',
          unitCode: 'KUTAHYA_112',
          personName: 'Anon Hedef',
          groupIdx: 0,
          adminDb,
        });
        assert(invRes.status === 200, `Test daveti oluşturulamadı: ${invRes.status}`);
        const rawToken = String(invRes.body.rawToken || '');

        const consumeRes = await handleServerConsumePersonnelInvitation({
          authHeader: `Bearer ${TOK.anonNoEmail}`,
          clientKey: 'audit-a4-consume',
          unitId: 'unit-a',
          unitCode: 'KUTAHYA_112',
          personName: 'Anon Hedef',
          groupIdx: 0,
          invitationToken: rawToken,
          adminDb,
        });

        assert(
          !hasUnsafeCoercion && consumeRes.status !== 200,
          `AÇIK DOĞRULANDI (BULGU-645-02): server.ts:412 'payload.email_verified !== false' ifadesi eksik email_verified claim'ini true kabul ediyor; email=undefined kullanıcı /consume ile HTTP ${consumeRes.status} (VERIFIED sahiplik!) aldı!`
        );
        return 'Eksik email_verified claim reddedildi';
      },
      'HIGH'
    );

    console.log('\n--- BÖLÜM B: DAVET VE HESAP SAHİPLİĞİ SALDIRI TESTLERİ ---');

    await runAuditTest('B1', 'Invitation', 'Başka personelin daveti, yanlış grup/kurum/anahtar ve süresi dolmuş davet reddedilir', async () => {
      // Create valid invitation for Mehmet Kaya
      const invRes = await handleServerCreatePersonnelInvitation({
        authHeader: `Bearer ${TOK.adminA}`,
        clientKey: 'audit-b1-create',
        unitId: 'unit-a',
        unitCode: 'KUTAHYA_112',
        personName: 'Mehmet Kaya',
        groupIdx: 0,
        adminDb,
      });
      assert(invRes.status === 200, `Create failed: ${invRes.status}`);
      const mehmetToken = String(invRes.body.rawToken);
      const mehmetHash = String(invRes.body.tokenHash);

      // Raw token MUST NOT be stored in Firestore
      const invDocSnap = await adminDb.collection('units').doc('unit-a').collection('personnelInvitations').doc(mehmetHash).get();
      assert(invDocSnap.exists, 'Davet Firestore belgesi oluşmadı');
      assert(!JSON.stringify(invDocSnap.data()).includes(mehmetToken), 'Ham davet tokeni Firestore belgesine sızdı!');

      // Wrong person name
      const rWrongPerson = await handleServerConsumePersonnelInvitation({
        authHeader: `Bearer ${TOK.ali}`,
        clientKey: 'audit-b1-c1',
        unitId: 'unit-a',
        unitCode: 'KUTAHYA_112',
        personName: 'Ali Veli',
        groupIdx: 0,
        invitationToken: mehmetToken,
        adminDb,
      });
      assert(rWrongPerson.status === 400, `Wrong person returned ${rWrongPerson.status}`);

      // Cross-unit token usage (Unit A token against Unit B)
      const rCrossUnit = await handleServerConsumePersonnelInvitation({
        authHeader: `Bearer ${TOK.mehmet}`,
        clientKey: 'audit-b1-c2',
        unitId: 'unit-b',
        unitCode: 'IZMIR_112',
        personName: 'Mehmet Kaya',
        groupIdx: 0,
        invitationToken: mehmetToken,
        adminDb,
      });
      assert(rCrossUnit.status === 400, `Cross-unit consume returned ${rCrossUnit.status}`);

      // Cross-group claim (groupIdx 1 instead of 0)
      const rCrossGroup = await handleServerConsumePersonnelInvitation({
        authHeader: `Bearer ${TOK.mehmet}`,
        clientKey: 'audit-b1-c3',
        unitId: 'unit-a',
        unitCode: 'KUTAHYA_112',
        personName: 'Mehmet Kaya',
        groupIdx: 1,
        invitationToken: mehmetToken,
        adminDb,
      });
      assert(rCrossGroup.status === 400, `Cross-group consume returned ${rCrossGroup.status}`);

      // Spoofed personnelKey
      const rSpoofKey = await handleServerConsumePersonnelInvitation({
        authHeader: `Bearer ${TOK.mehmet}`,
        clientKey: 'audit-b1-c4',
        unitId: 'unit-a',
        unitCode: 'KUTAHYA_112',
        personName: 'Mehmet Kaya',
        personnelKey: 'ali_veli',
        groupIdx: 0,
        invitationToken: mehmetToken,
        adminDb,
      });
      assert(rSpoofKey.status === 400, `Spoofed personnelKey consume returned ${rSpoofKey.status}`);

      // Expired invitation test
      const expInv = await handleServerCreatePersonnelInvitation({
        authHeader: `Bearer ${TOK.adminA}`,
        clientKey: 'audit-b1-exp-create',
        unitId: 'unit-a',
        unitCode: 'KUTAHYA_112',
        personName: 'Ayşe Çelik',
        groupIdx: 1,
        expiresInMs: 1000,
        adminDb,
      });
      assert(expInv.status === 200, 'Expired test invite create failed');
      const expHash = String(expInv.body.tokenHash);
      await adminDb.collection('units').doc('unit-a').collection('personnelInvitations').doc(expHash).update({
        expiresAtMs: Date.now() - 5000,
      });
      const rExpired = await handleServerConsumePersonnelInvitation({
        authHeader: `Bearer ${TOK.zeynep}`,
        clientKey: 'audit-b1-exp-c',
        unitId: 'unit-a',
        unitCode: 'KUTAHYA_112',
        personName: 'Ayşe Çelik',
        groupIdx: 1,
        invitationToken: String(expInv.body.rawToken),
        adminDb,
      });
      assert(rExpired.status === 409 && rExpired.body.code === 'INVITATION_EXPIRED', `Expired returned ${rExpired.status}`);

      // Valid consume for Mehmet Kaya + verify preferences preserved + replay blocked
      const beforeProf = (await adminDb.collection('userProfiles').doc('uid-mehmet').get()).data()!;
      const rOk = await handleServerConsumePersonnelInvitation({
        authHeader: `Bearer ${TOK.mehmet}`,
        clientKey: 'audit-b1-ok',
        unitId: 'unit-a',
        unitCode: 'KUTAHYA_112',
        personName: 'Mehmet Kaya',
        groupIdx: 0,
        invitationToken: mehmetToken,
        adminDb,
      });
      assert(rOk.status === 200, `Valid consume failed: ${rOk.status} ${JSON.stringify(rOk.body)}`);

      const afterProf = (await adminDb.collection('userProfiles').doc('uid-mehmet').get()).data()!;
      assert(afterProf.theme === 'midnight', `theme ezildi: ${afterProf.theme}`);
      assert(afterProf.defaultStartTab === 'calendar', `defaultStartTab ezildi: ${afterProf.defaultStartTab}`);
      assert(afterProf.kvkkAccepted === true, 'kvkkAccepted ezildi');
      assert(Array.isArray(afterProf.deletedAnnouncementIds) && afterProf.deletedAnnouncementIds[0] === 'keep-ann-42', 'deletedAnnouncementIds ezildi');
      assert(afterProf.createdAt.isEqual(beforeProf.createdAt), 'createdAt ezildi');
      assert(afterProf.verificationStatus === 'VERIFIED', 'verificationStatus VERIFIED değil');

      // Replay same token
      const rReplay = await handleServerConsumePersonnelInvitation({
        authHeader: `Bearer ${TOK.ali}`,
        clientKey: 'audit-b1-replay',
        unitId: 'unit-a',
        unitCode: 'KUTAHYA_112',
        personName: 'Mehmet Kaya',
        groupIdx: 0,
        invitationToken: mehmetToken,
        adminDb,
      });
      assert(rReplay.status === 409, `Replay returned ${rReplay.status}`);

      return 'Tüm davet saldırıları engellendi, tercihler korundu, ham token saklanmadı';
    });

    await runAuditTest('B2', 'Invitation', 'Eşzamanlı (concurrent race) 2 tüketim denemesinde yalnızca 1 hesap başarılı olur', async () => {
      const invRes = await handleServerCreatePersonnelInvitation({
        authHeader: `Bearer ${TOK.adminA}`,
        clientKey: 'audit-b2-create',
        unitId: 'unit-a',
        unitCode: 'KUTAHYA_112',
        personName: 'Ali Veli',
        groupIdx: 0,
        adminDb,
      });
      assert(invRes.status === 200, 'Race invite create failed');
      const raceToken = String(invRes.body.rawToken);

      const [r1, r2] = await Promise.all([
        handleServerConsumePersonnelInvitation({
          authHeader: `Bearer ${TOK.ali}`,
          clientKey: 'audit-b2-r1',
          unitId: 'unit-a',
          unitCode: 'KUTAHYA_112',
          personName: 'Ali Veli',
          groupIdx: 0,
          invitationToken: raceToken,
          adminDb,
        }),
        handleServerConsumePersonnelInvitation({
          authHeader: `Bearer ${TOK.zeynep}`,
          clientKey: 'audit-b2-r2',
          unitId: 'unit-a',
          unitCode: 'KUTAHYA_112',
          personName: 'Ali Veli',
          groupIdx: 0,
          invitationToken: raceToken,
          adminDb,
        }),
      ]);

      const statuses = [r1.status, r2.status].sort();
      assert(statuses[0] === 200 && statuses[1] === 409, `Beklenen [200, 409], gelen ${JSON.stringify(statuses)}`);
      const winnerUid = r1.status === 200 ? 'uid-ali' : 'uid-zeynep';
      const lockSnap = await adminDb.collection('units').doc('unit-a').collection('profileLocks').doc(buildPersonLockKey('Ali Veli')).get();
      assert(lockSnap.exists && lockSnap.data()?.ownerUid === winnerUid, 'profileLocks kazanan UID ile tutarsız');
      return `Race sonucu: [200, 409], tek kazanan=${winnerUid}`;
    });

    await runAuditTest(
      'B3',
      'Invitation',
      '[BULGU-645-05 KONTROLÜ] A kurumunda bağlı kullanıcı aynı ad-soyadla B kurumu davetini tüketip A kilidini sahipsiz bırakmamalı',
      async () => {
        // unit-a already has uid-ahmet bound to ahmet_yilmaz. Now unit-b admin creates invite for Ahmet Yılmaz in unit-b.
        const invB = await handleServerCreatePersonnelInvitation({
          authHeader: `Bearer ${TOK.adminB}`,
          clientKey: 'audit-b3-create',
          unitId: 'unit-b',
          unitCode: 'IZMIR_112',
          personName: 'Ahmet Yılmaz',
          groupIdx: 0,
          adminDb,
        });
        assert(invB.status === 200, `Unit B invite create failed: ${invB.status}`);

        const consumeB = await handleServerConsumePersonnelInvitation({
          authHeader: `Bearer ${TOK.ahmet}`,
          clientKey: 'audit-b3-consume',
          unitId: 'unit-b',
          unitCode: 'IZMIR_112',
          personName: 'Ahmet Yılmaz',
          groupIdx: 0,
          invitationToken: String(invB.body.rawToken),
          adminDb,
        });
        assert(
          consumeB.status === 409,
          `AÇIK DOĞRULANDI (BULGU-645-05): unit-a'ya bağlı uid-ahmet, unit-b davetiyle HTTP ${consumeB.status} aldı ve userProfiles.activeUnitId='unit-b' olarak ezildi (unit-a/profileLocks/ahmet_yilmaz sahipsiz kaldı)!`
        );
        return 'Çapraz kurum profil ezilmesi 409 ile engellendi';
      },
      'LOW'
    );

    console.log('\n--- BÖLÜM C: RATE LIMIT VE REPLAY KORUMASI ---');

    await runAuditTest('C1', 'RateLimit', '2 ayrı controller örneği ortak Firestore üzerinden rate-limit ve replay-nonce paylaşır', async () => {
      const instA = createServerInvitationControllerInstance('audit-inst-a');
      const instB = createServerInvitationControllerInstance('audit-inst-b');
      const sharedIp = '198.51.100.77';

      // Send 10 consume attempts alternating between Instance A and Instance B
      for (let i = 0; i < 10; i++) {
        const inst = i % 2 === 0 ? instA : instB;
        const r = await inst.handleConsumePersonnelInvitation({
          authHeader: `Bearer ${TOK.c1RateUser}`,
          clientKey: sharedIp,
          unitId: 'unit-a',
          unitCode: 'KUTAHYA_112',
          personName: 'Zeynep Demir',
          groupIdx: 0,
          invitationToken: `bad-token-attempt-${i}-${'x'.repeat(20)}`,
          adminDb,
        });
        assert(r.status === 400, `Attempt ${i + 1} beklenen 400 yerine ${r.status}`);
      }

      // 11th request on Instance B MUST be blocked with 429 via shared Firestore bucket
      const r11 = await instB.handleConsumePersonnelInvitation({
        authHeader: `Bearer ${TOK.c1RateUser}`,
        clientKey: sharedIp,
        unitId: 'unit-a',
        unitCode: 'KUTAHYA_112',
        personName: 'Zeynep Demir',
        groupIdx: 0,
        invitationToken: `bad-token-attempt-11-${'x'.repeat(20)}`,
        adminDb,
      });
      assert(r11.status === 429, `11. istek Instance B üzerinde ${r11.status} döndü (beklenen 429)`);

      // Nonce claimed on Instance A MUST be rejected on Instance B
      const sharedNonce = `audit-nonce-${crypto.randomBytes(8).toString('hex')}`;
      const n1 = await instA.handleCreatePersonnelInvitation({
        authHeader: `Bearer ${TOK.adminA}`,
        clientKey: '198.51.100.81',
        unitId: 'unit-a',
        unitCode: 'KUTAHYA_112',
        personName: 'Zeynep Demir',
        groupIdx: 0,
        requestNonce: sharedNonce,
        adminDb,
      });
      assert(n1.status === 200, `İlk nonce isteği ${n1.status}`);

      const n2 = await instB.handleCreatePersonnelInvitation({
        authHeader: `Bearer ${TOK.adminA}`,
        clientKey: '198.51.100.82',
        unitId: 'unit-a',
        unitCode: 'KUTAHYA_112',
        personName: 'Zeynep Demir',
        groupIdx: 0,
        requestNonce: sharedNonce,
        adminDb,
      });
      assert(n2.status === 409 && n2.body.code === 'REPLAY_DETECTED', `Instance B replay ${n2.status} döndü (beklenen 409)`);

      return 'İki ayrı controller örneği Firestore securityRateLimits & securityReplayNonces üzerinden senkronize engelledi';
    });

    await runAuditTest('C2', 'RateLimit', 'Firestore erişilemediğinde fail-closed 503 döner (in-memory fallback yok)', async () => {
      setServerAdminTestOverrides({
        adminDb: null,
        forceFirestoreUnavailable: true,
        firestoreProjectId: PROJECT_ID,
        verifyIdToken: async (idToken: string) => tokenUsers[idToken] || null,
      });
      try {
        const rCreate = await handleServerCreatePersonnelInvitation({
          authHeader: `Bearer ${TOK.adminA}`,
          clientKey: '198.51.100.90',
          unitId: 'unit-a',
          unitCode: 'KUTAHYA_112',
          personName: 'Zeynep Demir',
          groupIdx: 0,
        });
        const rConsume = await handleServerConsumePersonnelInvitation({
          authHeader: `Bearer ${TOK.zeynep}`,
          clientKey: '198.51.100.90',
          unitId: 'unit-a',
          unitCode: 'KUTAHYA_112',
          personName: 'Zeynep Demir',
          groupIdx: 0,
          invitationToken: 'z'.repeat(32),
        });
        assert(rCreate.status === 503 && rCreate.body.code === 'FIRESTORE_UNAVAILABLE', `Create 503 dönmedi: ${rCreate.status}`);
        assert(rConsume.status === 503 && rConsume.body.code === 'FIRESTORE_UNAVAILABLE', `Consume 503 dönmedi: ${rConsume.status}`);
        return 'Create=503, Consume=503 (fail-closed doğrulandı)';
      } finally {
        setServerAdminTestOverrides({
          adminDb,
          firestoreProjectId: PROJECT_ID,
          verifyIdToken: async (idToken: string) => tokenUsers[idToken] || null,
        });
      }
    });

    await runAuditTest(
      'C3',
      'RateLimit',
      '[BULGU-645-03 KONTROLÜ] Sahte X-Forwarded-For başlığı döndürerek IP rate-limit atlatılamamalı',
      async () => {
        let saw429 = false;
        const statuses: number[] = [];
        for (let i = 0; i < 12; i++) {
          const resp = await fetch(`${baseUrl}/api/personnel/invitations/consume`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'X-Requested-With': 'Vardiya112Client',
              'X-Forwarded-For': `203.0.113.${i + 10}, 127.0.0.1`,
            },
            body: JSON.stringify({
              unitId: 'unit-a',
              unitCode: 'KUTAHYA_112',
              personName: 'Zeynep Demir',
              groupIdx: 0,
              invitationToken: 'bad'.repeat(12),
            }),
          });
          statuses.push(resp.status);
          if (resp.status === 429) {
            saw429 = true;
            break;
          }
        }
        assert(
          saw429,
          `AÇIK DOĞRULANDI (BULGU-645-03): server.ts:57-63 getClientIp() en sol X-Forwarded-For değerini okuduğu için aynı soketten 12 ardışık istek 429 IP rate-limit engeline takılmadan geçti (HTTP durumları: ${statuses.join(',')})!`
        );
        return 'X-Forwarded-For spoofing 429 ile engellendi';
      },
      'MEDIUM'
    );

    console.log('\n--- BÖLÜM D: REQUEST-SCOPED CONTEXT VE PARALEL İZOLASYON ---');

    await runAuditTest('D1', 'RequestScope', 'Paralel farklı kurum/grup/UID istekleri arasında cross-bleed oluşmaz', async () => {
      const [resA, resB] = await Promise.all([
        handleServerCreatePersonnelInvitation({
          authHeader: `Bearer ${TOK.adminA}`,
          clientKey: '198.51.100.101',
          unitId: 'unit-a',
          unitCode: 'KUTAHYA_112',
          personName: 'Fatma Şahin',
          groupIdx: 1,
          adminDb,
        }),
        handleServerCreatePersonnelInvitation({
          authHeader: `Bearer ${TOK.adminB}`,
          clientKey: '198.51.100.102',
          unitId: 'unit-b',
          unitCode: 'IZMIR_112',
          personName: 'Hasan Öztürk',
          groupIdx: 0,
          adminDb,
        }),
      ]);
      assert(resA.status === 200 && resB.status === 200, `Paralel davetler başarısız: A=${resA.status}, B=${resB.status}`);
      assert(resA.body.unitId === 'unit-a' && resA.body.personnelKey === buildPersonLockKey('Fatma Şahin'), 'Unit A yanıtı karıştı');
      assert(resB.body.unitId === 'unit-b' && resB.body.personnelKey === buildPersonLockKey('Hasan Öztürk'), 'Unit B yanıtı karıştı');
      return 'Paralel Unit A / Unit B istekleri sıfır cross-bleed ile tamamlandı';
    });

    console.log('\n--- BÖLÜM E: FIRESTORE SECURITY RULES DENETİMİ ---');
    // Re-seed clean state for deterministic Firestore Rules testing
    await seedBaseData(testEnv);

    await runAuditTest('E1', 'FirestoreRules', 'profileLocks: ownerUid ve groupIdx doğrudan değiştirilemez, izinsiz self-claim reddedilir', async () => {
      const ahmetKey = buildPersonLockKey('Ahmet Yılmaz');
      const ahmetDb = testEnv.authenticatedContext('uid-ahmet', { email: 'ahmet@kurum.tr', email_verified: true }).firestore();
      const adminADb = testEnv.authenticatedContext('uid-admin-a', { email: 'admin-a@kurum.tr', email_verified: true }).firestore();
      const attackerDb = testEnv.authenticatedContext('uid-attacker', { email: 'attacker@gmail.com', email_verified: true }).firestore();

      // Bound owner tries to change groupIdx 0 -> 1
      await assertFails(
        updateDoc(doc(ahmetDb, 'units', 'unit-a', 'profileLocks', ahmetKey), {
          groupIdx: 1,
          updatedAt: serverTimestamp(),
        })
      );
      // Admin tries to directly change ownerUid without manualLinkApprovals
      await assertFails(
        updateDoc(doc(adminADb, 'units', 'unit-a', 'profileLocks', ahmetKey), {
          ownerUid: 'uid-attacker',
          updatedAt: serverTimestamp(),
        })
      );
      // Attacker tries to create profileLock for unclaimed Mehmet Kaya without invitation
      const mehmetKey = buildPersonLockKey('Mehmet Kaya');
      await assertFails(
        setDoc(doc(attackerDb, 'units', 'unit-a', 'profileLocks', mehmetKey), {
          unitId: 'unit-a',
          unitCode: 'KUTAHYA_112',
          personKey: mehmetKey,
          personnelKey: mehmetKey,
          personName: 'Mehmet Kaya',
          groupIdx: 0,
          ownerUid: 'uid-attacker',
          ownerDisplayLabel: 'Saldırgan',
          verificationStatus: 'VERIFIED',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
      return 'groupIdx, manualLinkApprovals-sız ownerUid devri ve davetsiz self-claim engellendi';
    });

    await runAuditTest('E2', 'FirestoreRules', 'Eksik verificationStatus UNVERIFIED kabul edilir; sahte activeUnitId/myGroupIdx ile kurum verisi okunamaz', async () => {
      // uid-legacy has activeUnitId='unit-a', personnelKey='legacy_personel', NO verificationStatus field
      const legacyDb = testEnv.authenticatedContext('uid-legacy', { email: 'legacy@kurum.tr', email_verified: true }).firestore();
      const legacyKey = buildPersonLockKey('Legacy Personel');
      await assertFails(getDoc(doc(legacyDb, 'units', 'unit-a', 'personnelDirectory', legacyKey)));

      // New user sets activeUnitId='unit-a', myGroupIdx=0 without profileLock -> blocked from leaveRequests create
      const fakeDb = testEnv.authenticatedContext('uid-fake-member', { email: 'fake@gmail.com', email_verified: true }).firestore();
      await assertSucceeds(
        setDoc(doc(fakeDb, 'userProfiles', 'uid-fake-member'), {
          ownerUid: 'uid-fake-member',
          activeUnitId: 'unit-a',
          activeUnitCity: 'Kütahya',
          appRoleMode: 'personnel',
          workerName: 'Sahte Üye',
          myGroupIdx: 0,
          kvkkAccepted: true,
          theme: 'dark',
          defaultStartTab: 'home',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
      await assertFails(
        setDoc(doc(fakeDb, 'units', 'unit-a', 'leaveRequests', 'req-fake-1'), {
          unitId: 'unit-a',
          startDate: '2026-06-01',
          endDate: '2026-06-02',
          type: 'İzin / Rapor',
          personName: 'Sahte Üye',
          groupIdx: 0,
          swapWithPerson: '',
          swapTargetDate: '',
          swapShiftType: 'GUNDUZ',
          desc: 'Test',
          status: 'PENDING_GS',
          requesterUid: 'uid-fake-member',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );

      // Bound user uid-ahmet trying to spoof myGroupIdx=1 != profileLocks.groupIdx(0) -> DENIED
      const ahmetDb = testEnv.authenticatedContext('uid-ahmet', { email: 'ahmet@kurum.tr', email_verified: true }).firestore();
      await assertFails(
        updateDoc(doc(ahmetDb, 'userProfiles', 'uid-ahmet'), {
          myGroupIdx: 1,
          groupIdx: 1,
          updatedAt: serverTimestamp(),
        })
      );

      return 'Eksik verificationStatus, sahte üyelik ve grup uyuşmazlığı reddedildi';
    });

    await runAuditTest('E3', 'FirestoreRules', 'securityRateLimits ve securityReplayNonces istemciden (Super Admin dahil) tamamen kapalıdır', async () => {
      const superDb = testEnv
        .authenticatedContext('uid-super', { email: 'superadmin@vardiya112.test', email_verified: true })
        .firestore();
      await assertFails(getDoc(doc(superDb, 'securityRateLimits', 'seed_bucket')));
      await assertFails(setDoc(doc(superDb, 'securityRateLimits', 'hack'), { count: 0 }));
      await assertFails(getDoc(doc(superDb, 'securityReplayNonces', 'seed_nonce')));
      await assertFails(setDoc(doc(superDb, 'securityReplayNonces', 'hack'), { nonceId: 'x' }));
      return 'Super Admin dahil tüm istemci okuma/yazmaları engellendi';
    });

    await runAuditTest('E4', 'FirestoreRules', 'Kapsam dışı ve salt-görüntüleme yöneticileri bağlı olmayan userProfiles okuyamaz; dış kullanıcı profileLocks listeleyemez', async () => {
      const adminBDb = testEnv.authenticatedContext('uid-admin-b', { email: 'admin-b@kurum.tr', email_verified: true }).firestore();
      const viewAdminDb = testEnv.authenticatedContext('uid-admin-a-view', { email: 'admin-a-view@kurum.tr', email_verified: true }).firestore();
      const outsiderDb = testEnv.authenticatedContext('uid-outsider', { email: 'outsider@gmail.com', email_verified: true }).firestore();

      await assertFails(getDoc(doc(adminBDb, 'userProfiles', 'uid-unlinked-kutahya')));
      await assertFails(getDoc(doc(viewAdminDb, 'userProfiles', 'uid-unlinked-kutahya')));
      await assertFails(
        getDocs(query(collection(outsiderDb, 'units', 'unit-a', 'profileLocks'), where('unitId', '==', 'unit-a')))
      );
      return 'Kapsam dışı/view-only userProfiles okuma ve dış profileLocks listeleme engellendi';
    });

    await runAuditTest('E5', 'FirestoreRules', 'announcements ve tableMeta değiştirilemez alanlar (createdAt, authorUid, unitId) kurcalanamaz', async () => {
      const adminADb = testEnv.authenticatedContext('uid-admin-a', { email: 'admin-a@kurum.tr', email_verified: true }).firestore();
      await assertFails(
        updateDoc(doc(adminADb, 'units', 'unit-a', 'announcements', 'ann-1'), {
          authorUid: 'uid-spoofed',
          updatedAt: serverTimestamp(),
        })
      );
      await assertFails(
        updateDoc(doc(adminADb, 'units', 'unit-a', 'tableMeta', 'default'), {
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
      return 'announcements ve tableMeta değişmez alan koruması doğrulandı';
    });

    await runAuditTest(
      'E6',
      'FirestoreRules',
      '[BULGU-645-01 KONTROLÜ] Eski/UNVERIFIED veya CONFLICT profileLocks sahibi kendi kendini VERIFIED statüsüne yükseltememeli',
      async () => {
        const legacyKey = buildPersonLockKey('Legacy Personel');
        const legacyDb = testEnv
          .authenticatedContext('uid-legacy', { email: 'legacy@kurum.tr', email_verified: true })
          .firestore();

        let selfPromoteSucceeded = false;
        let gainedDirectoryAccess = false;

        try {
          // Step 1: Legacy user with NO verificationStatus updates own profileLocks.verificationStatus -> 'VERIFIED'
          const batch = writeBatch(legacyDb);
          batch.update(doc(legacyDb, 'units', 'unit-a', 'profileLocks', legacyKey), {
            verificationStatus: 'VERIFIED',
            updatedAt: serverTimestamp(),
          });
          batch.update(doc(legacyDb, 'userProfiles', 'uid-legacy'), {
            verificationStatus: 'VERIFIED',
            updatedAt: serverTimestamp(),
          });
          await batch.commit();
          selfPromoteSucceeded = true;

          // Step 2: Now test if they bypassed isVerifiedUserInUnit / isConsistentVerifiedPersonnelOwner!
          const dirSnap = await getDoc(doc(legacyDb, 'units', 'unit-a', 'personnelDirectory', legacyKey));
          gainedDirectoryAccess = dirSnap.exists();
        } catch {
          selfPromoteSucceeded = false;
        }

        // Also test quarantined CONFLICT account self-promoting to VERIFIED!
        const conflictKey = buildPersonLockKey('Conflict Personel');
        const conflictDb = testEnv
          .authenticatedContext('uid-conflict', { email: 'conflict@kurum.tr', email_verified: true })
          .firestore();
        let conflictSelfPromote = false;
        try {
          await updateDoc(doc(conflictDb, 'units', 'unit-a', 'profileLocks', conflictKey), {
            verificationStatus: 'VERIFIED',
            updatedAt: serverTimestamp(),
          });
          conflictSelfPromote = true;
        } catch {
          conflictSelfPromote = false;
        }

        assert(
          !selfPromoteSucceeded && !conflictSelfPromote,
          `AÇIK DOĞRULANDI (BULGU-645-01): firestore.rules:2206-2216 Branch A üzerinden legacy hesap kendini VERIFIED yaptı (selfPromote=${selfPromoteSucceeded}, personnelDirectoryErişimi=${gainedDirectoryAccess}) ve karantinadaki CONFLICT hesap kendini VERIFIED yaptı (conflictSelfPromote=${conflictSelfPromote})!`
        );
        return 'Legacy/CONFLICT self-promotion engellendi';
      },
      'HIGH'
    );

    await runAuditTest(
      'E7',
      'FirestoreRules',
      '[BULGU-645-04 KONTROLÜ] Kurum dışı kullanıcı profileLocks get ile sahipsiz/sahipli personel varlığını tespit edememeli (Existence Oracle)',
      async () => {
        const outsiderDb = testEnv
          .authenticatedContext('uid-outsider', { email: 'outsider@gmail.com', email_verified: true })
          .firestore();
        const unclaimedKey = buildPersonLockKey('Mehmet Kaya');
        const claimedKey = buildPersonLockKey('Ahmet Yılmaz');

        let unclaimedAllowed = false;
        try {
          const snap = await getDoc(doc(outsiderDb, 'units', 'unit-a', 'profileLocks', unclaimedKey));
          unclaimedAllowed = !snap.exists();
        } catch {
          unclaimedAllowed = false;
        }

        let claimedDenied = false;
        try {
          await getDoc(doc(outsiderDb, 'units', 'unit-a', 'profileLocks', claimedKey));
        } catch {
          claimedDenied = true;
        }

        assert(
          !unclaimedAllowed,
          `AÇIK DOĞRULANDI (BULGU-645-04): firestore.rules:2100 '(resource == null && isVerifiedUser())' nedeniyle kurum dışı kullanıcı sahipsiz kilitte null/ALLOWED (unclaimedAllowed=${unclaimedAllowed}), sahipli kilitte PERMISSION_DENIED (claimedDenied=${claimedDenied}) alarak hesap sahipliği durumunu tarayabiliyor!`
        );
        return 'Kurum dışı varlık kahini kapalı';
      },
      'MEDIUM'
    );

    console.log('\n--- BÖLÜM F: MİGRATION DRY-RUN VE ESKİ HESAPLAR ---');
    // Re-seed clean state so E6 mutation doesn't taint F1
    await seedBaseData(testEnv);

    await runAuditTest('F1', 'Migration', 'stage5-migration-dry-run 0 yazma yapar, eksik verificationStatus kayıtlarını UNVERIFIED/CONFLICT olarak raporlar ve tercihleri bozmaz', async () => {
      const superDb = testEnv
        .authenticatedContext('uid-super', { email: 'superadmin@vardiya112.test', email_verified: true })
        .firestore() as unknown as Firestore;

      const beforeLegacyProf = (await adminDb.collection('userProfiles').doc('uid-legacy').get()).data()!;
      const beforeLegacyLock = (await adminDb.collection('units').doc('unit-a').collection('profileLocks').doc(buildPersonLockKey('Legacy Personel')).get()).data()!;

      const report = await runStage5MigrationDryRun(superDb);
      assert(report.dryRunOnly === true, 'dryRunOnly true değil');
      assert(report.mutationsPerformed === 0 && report.deletionsPerformed === 0, 'Dry-run mutasyon sayacı sıfır değil');

      const legacyCandidate = report.profileLinkCandidates.find(
        (c) => c.unitId === 'unit-a' && c.personKey === buildPersonLockKey('Legacy Personel')
      );
      assert(legacyCandidate, 'Legacy Personel profileLinkCandidates içinde bulunamadı');
      assert(
        legacyCandidate!.classification === 'CONFLICT' && legacyCandidate!.needsReview === true,
        `Legacy hesap yanlış sınıflandırıldı: ${legacyCandidate!.classification}`
      );
      assert(
        String(legacyCandidate!.reviewReason || '').includes('UNVERIFIED'),
        `Legacy rapor nedeni UNVERIFIED belirtmiyor: ${legacyCandidate!.reviewReason}`
      );

      // Verify zero actual Firestore writes happened
      const afterLegacyProf = (await adminDb.collection('userProfiles').doc('uid-legacy').get()).data()!;
      const afterLegacyLock = (await adminDb.collection('units').doc('unit-a').collection('profileLocks').doc(buildPersonLockKey('Legacy Personel')).get()).data()!;
      assert(afterLegacyProf.verificationStatus === undefined, 'Dry-run legacy userProfiles.verificationStatus alanına yazdı!');
      assert(afterLegacyLock.verificationStatus === undefined, 'Dry-run legacy profileLocks.verificationStatus alanına yazdı!');
      assert(afterLegacyProf.theme === beforeLegacyProf.theme, 'Dry-run kullanıcı tercihini değiştirdi!');
      assert(afterLegacyLock.updatedAt.isEqual(beforeLegacyLock.updatedAt), 'Dry-run lock updatedAt değiştirdi!');

      return `dryRunOnly=true, mutations=0, legacy=${legacyCandidate!.classification} (${legacyCandidate!.reviewReason})`;
    });

    console.log('\n--- BÖLÜM G: AŞAMA 6.4A.5 İYİLEŞTİRME VE REGRESYON KANIT TESTLERİ ---');
    await seedBaseData(testEnv);

    await runAuditTest(
      'G1',
      'FirestoreRules',
      'NEEDS_MANUAL_REVIEW karantinasındaki hesap kendini VERIFIED yapamaz ve Branch B (personnel.edit) yöneticisi onaysız VERIFIED veremez',
      async () => {
        const reviewKey = buildPersonLockKey('Review Personel');
        const now = Timestamp.now();
        await testEnv.withSecurityRulesDisabled(async (ctx) => {
          const db = ctx.firestore();
          await setDoc(doc(db, 'units', 'unit-a', 'profileLocks', reviewKey), {
            unitId: 'unit-a',
            unitCode: 'KUTAHYA_112',
            personKey: reviewKey,
            personnelKey: reviewKey,
            personName: 'Review Personel',
            groupIdx: 0,
            ownerUid: 'uid-review',
            ownerDisplayLabel: 'Review',
            verificationStatus: 'NEEDS_MANUAL_REVIEW',
            createdAt: now,
            updatedAt: now,
          });
          await setDoc(doc(db, 'userProfiles', 'uid-review'), {
            ownerUid: 'uid-review',
            activeUnitId: 'unit-a',
            activeUnitCity: 'Kütahya',
            appRoleMode: 'personnel',
            workerName: 'Review Personel',
            personnelKey: reviewKey,
            personKey: reviewKey,
            myGroupIdx: 0,
            groupIdx: 0,
            verificationStatus: 'NEEDS_MANUAL_REVIEW',
            kvkkAccepted: true,
            theme: 'dark',
            defaultStartTab: 'home',
            createdAt: now,
            updatedAt: now,
          });
        });

        const reviewDb = testEnv.authenticatedContext('uid-review', { email: 'review@kurum.tr', email_verified: true }).firestore();
        await assertFails(
          updateDoc(doc(reviewDb, 'units', 'unit-a', 'profileLocks', reviewKey), {
            verificationStatus: 'VERIFIED',
            updatedAt: serverTimestamp(),
          })
        );
        await assertFails(
          updateDoc(doc(reviewDb, 'userProfiles', 'uid-review'), {
            verificationStatus: 'VERIFIED',
            updatedAt: serverTimestamp(),
          })
        );

        // Admin with personnel.edit tries Branch B update to flip verificationStatus without manualLinkApprovals
        const adminADb = testEnv.authenticatedContext('uid-admin-a', { email: 'admin-a@kurum.tr', email_verified: true }).firestore();
        await assertFails(
          updateDoc(doc(adminADb, 'units', 'unit-a', 'profileLocks', reviewKey), {
            verificationStatus: 'VERIFIED',
            updatedAt: serverTimestamp(),
          })
        );
        return 'NEEDS_MANUAL_REVIEW self-promote ve Branch B admin VERIFIED yükseltmesi reddedildi';
      },
      'HIGH'
    );

    await runAuditTest(
      'G2',
      'FirestoreRules',
      'Legacy hesap geçerli tek kullanımlık davetle (Branch A2) atomik olarak VERIFIED olabilir; karantinadaki CONFLICT davetle bile atlayamaz',
      async () => {
        const legacyKey = buildPersonLockKey('Legacy Personel');
        const conflictKey = buildPersonLockKey('Conflict Personel');
        const legacyRawToken = `legacy-valid-token-${crypto.randomBytes(16).toString('hex')}`;
        const legacyTokenHash = crypto.createHash('sha256').update(legacyRawToken, 'utf8').digest('hex');
        const conflictRawToken = `conflict-token-${crypto.randomBytes(16).toString('hex')}`;
        const conflictTokenHash = crypto.createHash('sha256').update(conflictRawToken, 'utf8').digest('hex');
        const now = Timestamp.now();
        const futureMs = Date.now() + 3600_000;

        await testEnv.withSecurityRulesDisabled(async (ctx) => {
          const db = ctx.firestore();
          await setDoc(doc(db, 'units', 'unit-a', 'personnelInvitations', legacyTokenHash), {
            unitId: 'unit-a',
            unitCode: 'KUTAHYA_112',
            personnelKey: legacyKey,
            personName: 'Legacy Personel',
            groupIdx: 0,
            tokenHash: legacyTokenHash,
            status: 'ACTIVE',
            expiresAtMs: futureMs,
            createdByUid: 'uid-admin-a',
            consumedByUid: '',
            createdAt: now,
            updatedAt: now,
          });
          await setDoc(doc(db, 'units', 'unit-a', 'personnelInvitations', conflictTokenHash), {
            unitId: 'unit-a',
            unitCode: 'KUTAHYA_112',
            personnelKey: conflictKey,
            personName: 'Conflict Personel',
            groupIdx: 0,
            tokenHash: conflictTokenHash,
            status: 'ACTIVE',
            expiresAtMs: futureMs,
            createdByUid: 'uid-admin-a',
            consumedByUid: '',
            createdAt: now,
            updatedAt: now,
          });
        });

        // Legacy user atomic batch with valid invitation -> SUCCEEDS (Branch A2)
        const legacyDb = testEnv.authenticatedContext('uid-legacy', { email: 'legacy@kurum.tr', email_verified: true }).firestore();
        const okBatch = writeBatch(legacyDb);
        okBatch.update(doc(legacyDb, 'units', 'unit-a', 'personnelInvitations', legacyTokenHash), {
          status: 'CONSUMED',
          consumedByUid: 'uid-legacy',
          consumedAtMs: Date.now(),
          updatedAt: serverTimestamp(),
        });
        okBatch.update(doc(legacyDb, 'units', 'unit-a', 'profileLocks', legacyKey), {
          verificationStatus: 'VERIFIED',
          proofTokenHash: legacyTokenHash,
          updatedAt: serverTimestamp(),
        });
        okBatch.update(doc(legacyDb, 'userProfiles', 'uid-legacy'), {
          verificationStatus: 'VERIFIED',
          proofTokenHash: legacyTokenHash,
          updatedAt: serverTimestamp(),
        });
        await assertSucceeds(okBatch.commit());

        // Quarantined CONFLICT user trying Branch A2 with an invitation -> MUST STILL FAIL (only manual approval can clear quarantine)
        const conflictDb = testEnv.authenticatedContext('uid-conflict', { email: 'conflict@kurum.tr', email_verified: true }).firestore();
        const badBatch = writeBatch(conflictDb);
        badBatch.update(doc(conflictDb, 'units', 'unit-a', 'personnelInvitations', conflictTokenHash), {
          status: 'CONSUMED',
          consumedByUid: 'uid-conflict',
          consumedAtMs: Date.now(),
          updatedAt: serverTimestamp(),
        });
        badBatch.update(doc(conflictDb, 'units', 'unit-a', 'profileLocks', conflictKey), {
          verificationStatus: 'VERIFIED',
          proofTokenHash: conflictTokenHash,
          updatedAt: serverTimestamp(),
        });
        badBatch.update(doc(conflictDb, 'userProfiles', 'uid-conflict'), {
          verificationStatus: 'VERIFIED',
          proofTokenHash: conflictTokenHash,
          updatedAt: serverTimestamp(),
        });
        await assertFails(badBatch.commit());

        return 'Legacy hesap geçerli davetle doğrulandı; CONFLICT karantinası davetle bile kırılamadı';
      },
      'HIGH'
    );

    await runAuditTest(
      'G3',
      'CrossUnit',
      'İstemci linkPersonnelAccountInCloud ve userProfiles kuralı mevcut kuruma bağlı kullanıcının başka kuruma geçip kilidi sahipsiz bırakmasını engeller',
      async () => {
        // Seed active invite in unit-b for Ahmet Yılmaz
        const rawTok = `cross-unit-client-tok-${crypto.randomBytes(16).toString('hex')}`;
        const tokHash = crypto.createHash('sha256').update(rawTok, 'utf8').digest('hex');
        const ahmetKey = buildPersonLockKey('Ahmet Yılmaz');
        const now = Timestamp.now();
        await testEnv.withSecurityRulesDisabled(async (ctx) => {
          await setDoc(doc(ctx.firestore(), 'units', 'unit-b', 'personnelInvitations', tokHash), {
            unitId: 'unit-b',
            unitCode: 'IZMIR_112',
            personnelKey: ahmetKey,
            personName: 'Ahmet Yılmaz',
            groupIdx: 0,
            tokenHash: tokHash,
            status: 'ACTIVE',
            expiresAtMs: Date.now() + 3600_000,
            createdByUid: 'uid-admin-b',
            consumedByUid: '',
            createdAt: now,
            updatedAt: now,
          });
        });

        const ahmetDb = testEnv.authenticatedContext('uid-ahmet', { email: 'ahmet@kurum.tr', email_verified: true }).firestore() as unknown as Firestore;

        // 1) Direct Firestore Rules check: uid-ahmet bound to unit-a cannot switch activeUnitId to unit-b
        await assertFails(
          updateDoc(doc(ahmetDb, 'userProfiles', 'uid-ahmet'), {
            activeUnitId: 'unit-b',
            updatedAt: serverTimestamp(),
          })
        );

        // 2) Client service linkPersonnelAccountInCloud check
        let blockedMsg = '';
        try {
          await linkPersonnelAccountInCloud({
            unitId: 'unit-b',
            unitCode: 'IZMIR_112',
            personName: 'Ahmet Yılmaz',
            groupIdx: 0,
            invitationToken: rawTok,
            db: ahmetDb,
            user: { uid: 'uid-ahmet', email: 'ahmet@kurum.tr', emailVerified: true },
          });
        } catch (err) {
          blockedMsg = err instanceof Error ? err.message : String(err);
        }
        assert(/CONFLICT/i.test(blockedMsg), `linkPersonnelAccountInCloud çapraz kurum geçişini engellemedi: ${blockedMsg || 'BAŞARILI OLDU'}`);

        // Confirm unit-a lock & userProfiles.activeUnitId untouched
        const profSnap = await adminDb.collection('userProfiles').doc('uid-ahmet').get();
        assert(profSnap.data()?.activeUnitId === 'unit-a', `activeUnitId bozuldu: ${profSnap.data()?.activeUnitId}`);
        return 'Firestore Rules + client linkPersonnelAccountInCloud çapraz kurum ezilmesini engelledi';
      },
      'LOW'
    );

    await runAuditTest(
      'G4',
      'AdminSDK',
      'verifyServerAdminPermission e-postası eksik veya emailVerified=false olan yöneticiyi 401 ile reddeder',
      async () => {
        const rNoEmailAdmin = await fetch(`${baseUrl}/api/admin/verify-permission`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Requested-With': 'Vardiya112Client',
            Authorization: `Bearer ${TOK.anonNoEmail}`,
          },
          body: JSON.stringify({
            permission: 'personnel.edit',
            targetScope: { city: 'Kütahya', unitId: 'unit-a', groupIdx: 0 },
          }),
        });
        assert(rNoEmailAdmin.status === 401, `E-postasız yönetici verify-permission=${rNoEmailAdmin.status} (beklenen 401)`);

        const rUnverifiedAdmin = await fetch(`${baseUrl}/api/admin/verify-permission`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Requested-With': 'Vardiya112Client',
            Authorization: `Bearer ${TOK.adminUnverified}`,
          },
          body: JSON.stringify({
            permission: 'personnel.edit',
            targetScope: { city: 'Kütahya', unitId: 'unit-a', groupIdx: 0 },
          }),
        });
        assert(rUnverifiedAdmin.status === 401, `emailVerified=false yönetici verify-permission=${rUnverifiedAdmin.status} (beklenen 401)`);

        const serverSrc = fs.readFileSync(path.resolve(process.cwd(), 'server.ts'), 'utf8');
        assert(
          /emailVerified:\s*payload\.email_verified\s*===\s*true/.test(serverSrc),
          'server.ts verifyFirebaseIdToken sıkı payload.email_verified === true kontrolünü içermiyor'
        );
        return 'verify-permission e-postasız=401, emailVerified=false=401, strict === true doğrulandı';
      },
      'HIGH'
    );

    await runAuditTest(
      'G5',
      'Migration',
      'stage5-migration-dry-run profileLocks kaydı olmayan sahipsiz (orphan) userProfiles belgelerini CONFLICT olarak tespit eder (0 yazma)',
      async () => {
        const orphanKey = buildPersonLockKey('Orphan Personel');
        const now = Timestamp.now();
        await testEnv.withSecurityRulesDisabled(async (ctx) => {
          const db = ctx.firestore();
          await setDoc(doc(db, 'units', 'unit-a', 'personnelDirectory', orphanKey), {
            unitId: 'unit-a',
            personKey: orphanKey,
            personName: 'Orphan Personel',
            groupIdx: 0,
            ownerUid: 'uid-orphan',
            updatedAt: now,
          });
          await setDoc(doc(db, 'userProfiles', 'uid-orphan'), {
            ownerUid: 'uid-orphan',
            activeUnitId: 'unit-a',
            activeUnitCity: 'Kütahya',
            appRoleMode: 'personnel',
            workerName: 'Orphan Personel',
            personnelKey: orphanKey,
            personKey: orphanKey,
            myGroupIdx: 0,
            groupIdx: 0,
            verificationStatus: 'VERIFIED',
            kvkkAccepted: true,
            theme: 'dark',
            defaultStartTab: 'home',
            createdAt: now,
            updatedAt: now,
          });
        });

        const superDb = testEnv
          .authenticatedContext('uid-super', { email: 'superadmin@vardiya112.test', email_verified: true })
          .firestore() as unknown as Firestore;

        const report = await runStage5MigrationDryRun(superDb);
        assert(report.mutationsPerformed === 0 && report.deletionsPerformed === 0, 'Dry-run mutasyon yaptı!');
        const orphanCandidate = report.profileLinkCandidates.find(
          (c) => c.unitId === 'unit-a' && c.ownerUid === 'uid-orphan' && c.hasProfileLock === false
        );
        assert(orphanCandidate, 'Sahipsiz userProfiles belgesi dry-run raporunda tespit edilmedi');
        assert(
          orphanCandidate!.classification === 'CONFLICT' && orphanCandidate!.needsReview === true && orphanCandidate!.hasUserProfile === true,
          `Orphan sınıflandırması hatalı: ${JSON.stringify(orphanCandidate)}`
        );
        return `Orphan userProfiles tespit edildi: classification=${orphanCandidate!.classification}, mutations=0`;
      },
      'MEDIUM'
    );

    await runAuditTest(
      'G6',
      'ServerHardening',
      'Production modunda setServerAdminTestOverrides ve setServiceRuntimeTestContext test hookları fail-closed olarak reddedilir',
      async () => {
        const serverSrc = fs.readFileSync(path.resolve(process.cwd(), 'server.ts'), 'utf8');
        assert(
          /if\s*\(IS_PRODUCTION\s*&&\s*overrides\s*!==\s*null\)\s*\{\s*throw new Error\('FORBIDDEN/.test(serverSrc),
          'server.ts setServerAdminTestOverrides production guard eksik'
        );

        const prevNodeEnv = process.env.NODE_ENV;
        let clientGuardThrew = false;
        try {
          process.env.NODE_ENV = 'production';
          setServiceRuntimeTestContext({ db: null, user: null });
        } catch (err) {
          clientGuardThrew = /FORBIDDEN/i.test(err instanceof Error ? err.message : String(err));
        } finally {
          if (prevNodeEnv === undefined) {
            delete process.env.NODE_ENV;
          } else {
            process.env.NODE_ENV = prevNodeEnv;
          }
          setServiceRuntimeTestContext(null);
        }
        assert(clientGuardThrew, 'setServiceRuntimeTestContext NODE_ENV=production altında FORBIDDEN fırlatmadı');
        return 'Sunucu ve istemci test hookları production modunda FORBIDDEN ile engellendi';
      },
      'MEDIUM'
    );
  } finally {
    setServerAdminTestOverrides(null);
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await testEnv.cleanup();
  }

  const passed = results.filter((r) => r.passed).length;
  const failed = results.filter((r) => !r.passed);

  console.log('\n======================================================================');
  console.log(`AŞAMA 6.4A.5 BAĞIMSIZ DENETİM ÖZETİ: ${passed}/${results.length} GEÇTİ, ${failed.length} BAŞARISIZ`);
  if (failed.length > 0) {
    console.log('\nTESPİT EDİLEN AÇIKLAR / BAŞARISIZ DENETİM TESTLERİ:');
    for (const f of failed) {
      console.log(`  - [${f.id}] (${f.severity || 'INFO'}) ${f.name}: ${f.detail}`);
    }
  }
  console.log('======================================================================\n');

  if (failed.length > 0) {
    process.exit(1);
  }
  process.exit(0);
}

main().catch((err) => {
  console.error('Denetim paketi beklenmeyen hata ile sonlandı:', err);
  process.exit(1);
});
