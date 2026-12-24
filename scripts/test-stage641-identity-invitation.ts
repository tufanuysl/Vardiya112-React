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
  approveManualPersonnelAccountLinkInCloud,
  claimUnitProfileLockInCloud,
  consumePersonnelInvitationInCloud,
  createPersonnelInvitationInCloud,
  getVerifiedSelfPersonnelDirectoryRecordFromCloud,
  linkPersonnelAccountInCloud,
  revokePersonnelInvitationInCloud,
  saveUserCloudProfileToCloud,
  setServiceRuntimeTestContext,
  verifyPersonnelAccountLinkConsistencyInCloud,
} from '../src/services/institutionUnitService';
import { querySingleDayForGroup, runBuiltInTests } from '../src/shiftEngine';
import { DEFAULT_SETTINGS } from '../src/storage';
import { AuthorizedAdminDoc, InstitutionUnitDoc } from '../src/types';

const UNIT_ID = 'kutahya-112-merkez';
const UNIT_CODE = 'KTH112';
const OTHER_UNIT_ID = 'manisa-112-merkez';
const OTHER_UNIT_CODE = 'MNS112';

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
    groupMembers: [
      'Ahmet Yılmaz, Mehmet Kaya',
      'Ayşe Demir, Burak Yıldız',
      'Fatma Çelik, Zeynep Acar',
      'Emre Öztürk, Elif Kurt',
    ],
    refDate: '2026-11-01',
    refGroupIdx: 0,
    refType: 'GUNDUZ',
    announcement: 'Aşama 6.4A.1 Davet ve Sahiplik Doğrulama Testi',
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

async function runStage641Suite(): Promise<void> {
  process.env.STAGE3_TEST_IMPORT = '1';
  process.env.FIRESTORE_EMULATOR_HOST = process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8080';
  process.env.FIREBASE_PROJECT_ID = 'demo-vardiya112';
  const rulesContent = testRules();

  const testEnv: RulesTestEnvironment = await initializeTestEnvironment({
    projectId: 'demo-vardiya112',
    firestore: {
      rules: rulesContent,
      host: '127.0.0.1',
      port: 8080,
    },
  });

  await testEnv.clearFirestore();

  const kutahyaUnitAdminDoc: AuthorizedAdminDoc = {
    email: 'mudur.kutahya@saglik.gov.tr',
    name: 'Kütahya Kurum Müdürü',
    hierarchyTier: 'UNIT_ADMIN',
    city: 'Kütahya',
    institutionType: 'CAGRI_ALICI',
    unitId: UNIT_ID,
    unitCode: UNIT_CODE,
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

  const kutahyaGsGroup0AdminDoc: AuthorizedAdminDoc = {
    email: 'gs.grup1@saglik.gov.tr',
    name: '1. Grup Sorumlusu',
    hierarchyTier: 'GROUP_ADMIN',
    city: 'Kütahya',
    institutionType: 'CAGRI_ALICI',
    unitId: UNIT_ID,
    unitCode: UNIT_CODE,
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

  const manisaUnitAdminDoc: AuthorizedAdminDoc = {
    email: 'mudur.manisa@saglik.gov.tr',
    name: 'Manisa Kurum Müdürü',
    hierarchyTier: 'UNIT_ADMIN',
    city: 'Manisa',
    institutionType: 'CAGRI_ALICI',
    unitId: OTHER_UNIT_ID,
    unitCode: OTHER_UNIT_CODE,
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
    const adminDb = ctx.firestore();
    const now = Timestamp.now();

    // Kişinin hesabını kendisinin bağlaması, çizelgenin herkese açık olduğu düzende denenir.
    await setDoc(doc(adminDb, 'appConfig', 'access'), { approvedOnly: false, provinceOnly: false });
    await setDoc(doc(adminDb, 'units', UNIT_ID), makeUnitDoc());
    await setDoc(
      doc(adminDb, 'units', OTHER_UNIT_ID),
      makeUnitDoc({
        name: 'Manisa 112 Merkez',
        city: 'Manisa',
        unitCode: OTHER_UNIT_CODE,
        groupMembers: ['Selin Yavuz', 'Mert Korkmaz', 'Canan Güneş', 'Kemal Arslan'],
      })
    );

    await setDoc(doc(adminDb, 'authorizedAdmins', kutahyaUnitAdminDoc.email), {
      ...kutahyaUnitAdminDoc,
      createdAt: now,
      updatedAt: now,
    });
    await setDoc(doc(adminDb, 'authorizedAdmins', kutahyaGsGroup0AdminDoc.email), {
      ...kutahyaGsGroup0AdminDoc,
      createdAt: now,
      updatedAt: now,
    });
    await setDoc(doc(adminDb, 'authorizedAdmins', manisaUnitAdminDoc.email), {
      ...manisaUnitAdminDoc,
      createdAt: now,
      updatedAt: now,
    });

    // Seed private personnelDirectory for Fatma Çelik WITHOUT ownerUid (unlinked personnel record)
    await setDoc(doc(adminDb, 'units', UNIT_ID, 'personnelDirectory', 'fatma_celik'), {
      unitId: UNIT_ID,
      city: 'Kütahya',
      unitCode: UNIT_CODE,
      personKey: 'fatma_celik',
      personName: 'Fatma Çelik',
      groupIdx: 2,
      ownerUid: '',
      title: 'Paramedik',
      phone: '05550003344',
      email: 'fatma.celik@saglik.gov.tr',
      employeeCode: 'KTH-003',
      privateNotes: '',
      isGroupSupervisor: false,
      createdByUid: 'uid-kutahya-director',
      createdAt: now,
      updatedAt: now,
    });
  });

  const superDb = testEnv
    .authenticatedContext('super-uid', { email: 'superadmin@vardiya112.test', email_verified: true })
    .firestore() as unknown as Firestore;

  const kutahyaDirectorDb = testEnv
    .authenticatedContext('uid-kutahya-director', {
      email: 'mudur.kutahya@saglik.gov.tr',
      email_verified: true,
    })
    .firestore() as unknown as Firestore;

  const kutahyaGs0Db = testEnv
    .authenticatedContext('uid-kutahya-gs0', {
      email: 'gs.grup1@saglik.gov.tr',
      email_verified: true,
    })
    .firestore() as unknown as Firestore;

  const manisaDirectorDb = testEnv
    .authenticatedContext('uid-manisa-director', {
      email: 'mudur.manisa@saglik.gov.tr',
      email_verified: true,
    })
    .firestore() as unknown as Firestore;

  const unauthDb = testEnv.unauthenticatedContext().firestore() as unknown as Firestore;

  const unverifiedUserDb = testEnv
    .authenticatedContext('uid-unverified', {
      email: 'unverified@saglik.gov.tr',
      email_verified: false,
    })
    .firestore() as unknown as Firestore;

  const squatterDb = testEnv
    .authenticatedContext('uid-squatter', {
      email: 'squatter@gmail.com',
      email_verified: true,
    })
    .firestore() as unknown as Firestore;

  const fatmaDb = testEnv
    .authenticatedContext('uid-fatma', {
      email: 'fatma.celik@saglik.gov.tr',
      email_verified: true,
    })
    .firestore() as unknown as Firestore;

  const ayseDb = testEnv
    .authenticatedContext('uid-ayse', {
      email: 'ayse.demir@saglik.gov.tr',
      email_verified: true,
    })
    .firestore() as unknown as Firestore;

  const raceUser1Db = testEnv
    .authenticatedContext('uid-race-1', {
      email: 'race1@saglik.gov.tr',
      email_verified: true,
    })
    .firestore() as unknown as Firestore;

  const raceUser2Db = testEnv
    .authenticatedContext('uid-race-2', {
      email: 'race2@saglik.gov.tr',
      email_verified: true,
    })
    .firestore() as unknown as Firestore;

  let passed = 0;
  async function runScenario(id: number, title: string, fn: () => Promise<void>): Promise<void> {
    try {
      await fn();
      passed += 1;
      console.log(`✅ [S641-${String(id).padStart(2, '0')}] PASS: ${title}`);
    } catch (err) {
      console.error(`❌ [S641-${String(id).padStart(2, '0')}] FAIL: ${title}`, err);
      throw err;
    }
  }

  let fatmaValidRawToken = '';
  let fatmaValidTokenHash = '';

  // 1. Yetkili yönetici geçerli personel için davet üretebilmeli.
  await runScenario(
    1,
    'Yetkili yönetici geçerli personel için tek kullanımlık davet üretebilmeli ve mükerrer aktif davet engellenmeli',
    async () => {
      setServiceRuntimeTestContext({
        db: kutahyaDirectorDb,
        user: {
          uid: 'uid-kutahya-director',
          email: 'mudur.kutahya@saglik.gov.tr',
          emailVerified: true,
        },
      });

      const created = await createPersonnelInvitationInCloud({
        unitId: UNIT_ID,
        unitCode: UNIT_CODE,
        groupIdx: 2,
        personName: 'Fatma Çelik',
      });

      assert.equal(created.invitation.unitId, UNIT_ID);
      assert.equal(created.invitation.unitCode, UNIT_CODE);
      assert.equal(created.invitation.personnelKey, 'fatma_celik');
      assert.equal(created.invitation.groupIdx, 2);
      assert.equal(created.invitation.status, 'ACTIVE');
      assert.equal(created.tokenHash.length, 64);
      assert.ok(created.rawToken.length >= 32);

      fatmaValidRawToken = created.rawToken;
      fatmaValidTokenHash = created.tokenHash;

      // Attempting to create a second uncontrolled active invitation for the same personnelKey must fail
      await assert.rejects(
        () =>
          createPersonnelInvitationInCloud({
            unitId: UNIT_ID,
            unitCode: UNIT_CODE,
            groupIdx: 2,
            personName: 'Fatma Çelik',
          }),
        /ACTIVE_INVITATION_EXISTS/
      );

      setServiceRuntimeTestContext(null);
    }
  );

  // 2. Yetkisiz kullanıcı veya kapsam dışı yönetici davet üretememeli.
  await runScenario(
    2,
    'Yetkisiz kullanıcı, e-postası doğrulanmamış kullanıcı veya kapsam dışı yönetici davet üretememeli ve davetleri listeleyememeli',
    async () => {
      // Regular verified user cannot create an invitation
      setServiceRuntimeTestContext({
        db: squatterDb,
        user: { uid: 'uid-squatter', email: 'squatter@gmail.com', emailVerified: true },
      });
      await assert.rejects(
        () =>
          createPersonnelInvitationInCloud({
            unitId: UNIT_ID,
            unitCode: UNIT_CODE,
            groupIdx: 1,
            personName: 'Ayşe Demir',
          }),
        /FORBIDDEN_SCOPE/
      );

      // Out-of-scope Group 0 GS cannot create an invitation for Group 1 (Ayşe Demir)
      setServiceRuntimeTestContext({
        db: kutahyaGs0Db,
        user: { uid: 'uid-kutahya-gs0', email: 'gs.grup1@saglik.gov.tr', emailVerified: true },
      });
      await assert.rejects(
        () =>
          createPersonnelInvitationInCloud({
            unitId: UNIT_ID,
            unitCode: UNIT_CODE,
            groupIdx: 1,
            personName: 'Ayşe Demir',
          }),
        /FORBIDDEN_SCOPE/
      );

      // Out-of-province Manisa Director cannot create an invitation for Kütahya
      setServiceRuntimeTestContext({
        db: manisaDirectorDb,
        user: { uid: 'uid-manisa-director', email: 'mudur.manisa@saglik.gov.tr', emailVerified: true },
      });
      await assert.rejects(
        () =>
          createPersonnelInvitationInCloud({
            unitId: UNIT_ID,
            unitCode: UNIT_CODE,
            groupIdx: 1,
            personName: 'Ayşe Demir',
          }),
        /FORBIDDEN_SCOPE/
      );

      // Direct Firestore Rules check: regular personnel & unauthenticated users cannot list personnelInvitations
      await assertFails(getDocs(collection(squatterDb, 'units', UNIT_ID, 'personnelInvitations')));
      await assertFails(getDocs(collection(unauthDb, 'units', UNIT_ID, 'personnelInvitations')));

      // Direct Firestore Rules check: Group 0 GS cannot create invitation doc for groupIdx=1
      const fakeHash = 'a'.repeat(64);
      await assertFails(
        setDoc(doc(kutahyaGs0Db, 'units', UNIT_ID, 'personnelInvitations', fakeHash), {
          unitId: UNIT_ID,
          unitCode: UNIT_CODE,
          personnelKey: 'ayse_demir',
          personName: 'Ayşe Demir',
          groupIdx: 1,
          tokenHash: fakeHash,
          status: 'ACTIVE',
          expiresAtMs: Date.now() + 600000,
          createdByUid: 'uid-kutahya-gs0',
          createdByEmail: 'gs.grup1@saglik.gov.tr',
          consumedByUid: '',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );

      setServiceRuntimeTestContext(null);
    }
  );

  // 3. Ham token Firestore'da düz metin olarak saklanmamalı.
  await runScenario(
    3,
    'Ham davet tokenı Firestore belgesinde düz metin olarak saklanmamalı; yalnızca 64 karakterlik SHA-256 tokenHash tutulmalı',
    async () => {
      const invSnap = await getDoc(
        doc(kutahyaDirectorDb, 'units', UNIT_ID, 'personnelInvitations', fatmaValidTokenHash)
      );
      assert.equal(invSnap.exists(), true, 'Davet belgesi tokenHash anahtarıyla mevcut olmalı');
      const rawDocData = invSnap.data() as Record<string, unknown>;
      const serialized = JSON.stringify(rawDocData);

      assert.equal(rawDocData.tokenHash, fatmaValidTokenHash);
      assert.equal('rawToken' in rawDocData, false, 'rawToken alanı belgede bulunmamalı');
      assert.equal('token' in rawDocData, false, 'token alanı belgede bulunmamalı');
      assert.equal('invitationToken' in rawDocData, false, 'invitationToken alanı belgede bulunmamalı');
      assert.equal(
        serialized.includes(fatmaValidRawToken),
        false,
        'Ham token metni Firestore belgesinin hiçbir alanında yer almamalı'
      );

      // Firestore Rules must also reject any write that attempts to store a rawToken field
      const testHash = 'b'.repeat(64);
      await assertFails(
        setDoc(doc(kutahyaDirectorDb, 'units', UNIT_ID, 'personnelInvitations', testHash), {
          unitId: UNIT_ID,
          unitCode: UNIT_CODE,
          personnelKey: 'ayse_demir',
          personName: 'Ayşe Demir',
          groupIdx: 1,
          tokenHash: testHash,
          rawToken: 'plaintext-secret-token-should-fail',
          status: 'ACTIVE',
          expiresAtMs: Date.now() + 600000,
          createdByUid: 'uid-kutahya-director',
          createdByEmail: 'mudur.kutahya@saglik.gov.tr',
          consumedByUid: '',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
    }
  );

  // 4. Geçerli davet ve doğrulanmış hesap ile eşleştirme başarılı olmalı.
  await runScenario(
    4,
    'Geçerli tek kullanımlık davet ve doğrulanmış hesap (emailVerified=true) ile atomik hesap eşleştirmesi başarılı olmalı',
    async () => {
      setServiceRuntimeTestContext({
        db: fatmaDb,
        user: { uid: 'uid-fatma', email: 'fatma.celik@saglik.gov.tr', emailVerified: true },
      });

      const res = await consumePersonnelInvitationInCloud({
        unitId: UNIT_ID,
        unitCode: UNIT_CODE,
        groupIdx: 2,
        personName: 'Fatma Çelik',
        invitationToken: fatmaValidRawToken,
      });

      assert.equal(res.status, 'VERIFIED');
      assert.equal(res.ownerUid, 'uid-fatma');
      assert.equal(res.personnelKey, 'fatma_celik');
      assert.equal(res.groupIdx, 2);
      assert.equal(res.proofTokenHash, fatmaValidTokenHash);

      const [lockSnap, profSnap, invSnap] = await Promise.all([
        getDoc(doc(fatmaDb, 'units', UNIT_ID, 'profileLocks', 'fatma_celik')),
        getDoc(doc(fatmaDb, 'userProfiles', 'uid-fatma')),
        getDoc(doc(fatmaDb, 'units', UNIT_ID, 'personnelInvitations', fatmaValidTokenHash)),
      ]);

      assert.equal(lockSnap.exists(), true);
      assert.equal(lockSnap.data()?.ownerUid, 'uid-fatma');
      assert.equal(lockSnap.data()?.proofTokenHash, fatmaValidTokenHash);
      assert.equal(profSnap.exists(), true);
      assert.equal(profSnap.data()?.personnelKey, 'fatma_celik');
      assert.equal(profSnap.data()?.verificationStatus, 'VERIFIED');
      assert.equal(invSnap.data()?.status, 'CONSUMED');
      assert.equal(invSnap.data()?.consumedByUid, 'uid-fatma');

      const consistency = await verifyPersonnelAccountLinkConsistencyInCloud({
        unitId: UNIT_ID,
        unitCode: UNIT_CODE,
        personnelKey: 'fatma_celik',
        groupIdx: 2,
      });
      assert.equal(consistency.consistent, true);
      assert.equal(consistency.status, 'VERIFIED');

      setServiceRuntimeTestContext(null);
    }
  );

  // 5. Davetsiz kullanıcı boş profileLocks kaydını yalnızca isim/grup/unitCode ile sahiplenememeli.
  await runScenario(
    5,
    'Davetsiz kullanıcı henüz boş olan bir profileLocks kaydını yalnızca e-posta doğrulaması + isim + grup + unitCode bilgisiyle sahiplenememeli',
    async () => {
      // Burak Yıldız (groupIdx: 1) has NO profileLock and NO invitation
      setServiceRuntimeTestContext({
        db: squatterDb,
        user: { uid: 'uid-squatter', email: 'squatter@gmail.com', emailVerified: true },
      });

      await assert.rejects(
        () =>
          linkPersonnelAccountInCloud({
            unitId: UNIT_ID,
            unitCode: UNIT_CODE,
            groupIdx: 1,
            personName: 'Burak Yıldız',
          }),
        /INVITATION_REQUIRED/
      );

      await assert.rejects(
        () =>
          claimUnitProfileLockInCloud({
            unitId: UNIT_ID,
            unitCode: UNIT_CODE,
            groupIdx: 1,
            personName: 'Burak Yıldız',
          }),
        /INVITATION_REQUIRED/
      );

      // Direct Firestore write attempt to profileLocks/burak_yildiz without invitation proof must be rejected by Firestore Rules
      await assertFails(
        setDoc(doc(squatterDb, 'units', UNIT_ID, 'profileLocks', 'burak_yildiz'), {
          unitId: UNIT_ID,
          unitCode: UNIT_CODE,
          personKey: 'burak_yildiz',
          personnelKey: 'burak_yildiz',
          personName: 'Burak Yıldız',
          groupIdx: 1,
          ownerUid: 'uid-squatter',
          ownerDisplayLabel: 'Doğrulanmış Google Hesabı',
          verificationStatus: 'VERIFIED',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );

      // Direct Firestore write attempt EVEN WITHOUT verificationStatus field must also be rejected
      await assertFails(
        setDoc(doc(squatterDb, 'units', UNIT_ID, 'profileLocks', 'burak_yildiz'), {
          unitId: UNIT_ID,
          personKey: 'burak_yildiz',
          personName: 'Burak Yıldız',
          groupIdx: 1,
          ownerUid: 'uid-squatter',
          ownerDisplayLabel: 'Doğrulanmış Google Hesabı',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );

      // Attempting to self-verify via saveUserCloudProfileToCloud or direct userProfiles write must also fail
      await assertFails(
        setDoc(doc(squatterDb, 'userProfiles', 'uid-squatter'), {
          ownerUid: 'uid-squatter',
          activeUnitId: UNIT_ID,
          activeUnitCity: 'Kütahya',
          unitCode: UNIT_CODE,
          appRoleMode: 'personnel',
          workerName: 'Burak Yıldız',
          personKey: 'burak_yildiz',
          personnelKey: 'burak_yildiz',
          myGroupIdx: 1,
          groupIdx: 1,
          verificationStatus: 'VERIFIED',
          kvkkAccepted: true,
          theme: 'dark',
          defaultStartTab: 'home',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );

      await saveUserCloudProfileToCloud({
        activeUnitId: UNIT_ID,
        activeUnitCity: 'Kütahya',
        unitCode: UNIT_CODE,
        appRoleMode: 'personnel',
        workerName: 'Burak Yıldız',
        personnelKey: 'burak_yildiz',
        myGroupIdx: 1,
        verificationStatus: 'VERIFIED',
        kvkkAccepted: true,
        theme: 'dark',
        defaultStartTab: 'home',
      });
      const squatterProfSnap = await getDoc(doc(squatterDb, 'userProfiles', 'uid-squatter'));
      assert.equal(squatterProfSnap.exists(), true);
      assert.equal(
        squatterProfSnap.data()?.personnelKey || '',
        '',
        'saveUserCloudProfileToCloud doğrulanmamış personnelKey alanını kaydetmemeli'
      );
      assert.notEqual(
        squatterProfSnap.data()?.verificationStatus,
        'VERIFIED',
        'saveUserCloudProfileToCloud doğrulanmamış kullanıcıya VERIFIED durumu vermemeli'
      );

      setServiceRuntimeTestContext(null);
    }
  );

  // 6. emailVerified == false kullanıcı geçerli daveti tüketememeli.
  await runScenario(
    6,
    'emailVerified == false olan kullanıcı elinde geçerli davet kodu olsa bile daveti tüketememeli',
    async () => {
      setServiceRuntimeTestContext({
        db: kutahyaDirectorDb,
        user: {
          uid: 'uid-kutahya-director',
          email: 'mudur.kutahya@saglik.gov.tr',
          emailVerified: true,
        },
      });
      const ayseInv = await createPersonnelInvitationInCloud({
        unitId: UNIT_ID,
        unitCode: UNIT_CODE,
        groupIdx: 1,
        personName: 'Ayşe Demir',
      });

      setServiceRuntimeTestContext({
        db: unverifiedUserDb,
        user: { uid: 'uid-unverified', email: 'unverified@saglik.gov.tr', emailVerified: false },
      });
      await assert.rejects(
        () =>
          consumePersonnelInvitationInCloud({
            unitId: UNIT_ID,
            unitCode: UNIT_CODE,
            groupIdx: 1,
            personName: 'Ayşe Demir',
            invitationToken: ayseInv.rawToken,
          }),
        /UNAUTHENTICATED/
      );

      // Invitation must remain ACTIVE and unconsumed
      const invSnap = await getDoc(
        doc(kutahyaDirectorDb, 'units', UNIT_ID, 'personnelInvitations', ayseInv.tokenHash)
      );
      assert.equal(invSnap.data()?.status, 'ACTIVE');
      assert.equal(invSnap.data()?.consumedByUid, '');

      // Clean up active invitation for Ayşe Demir via revoke so we can test subsequent scenarios cleanly
      setServiceRuntimeTestContext({
        db: kutahyaDirectorDb,
        user: {
          uid: 'uid-kutahya-director',
          email: 'mudur.kutahya@saglik.gov.tr',
          emailVerified: true,
        },
      });
      await revokePersonnelInvitationInCloud({
        unitId: UNIT_ID,
        tokenHash: ayseInv.tokenHash,
      });
      setServiceRuntimeTestContext(null);
    }
  );

  // 7. Süresi dolmuş davet reddedilmeli.
  await runScenario(7, 'Süresi dolmuş (expired) davet kodu hem serviste hem Rules katmanında reddedilmeli', async () => {
    const expiredRawToken = 'expired_token_' + 'x'.repeat(28);
    const expiredHash = 'c'.repeat(64);

    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const adminDb = ctx.firestore();
      const now = Timestamp.now();
      // Create an invitation whose expiresAtMs is in the past
      const { hashPersonnelInvitationToken } = await import('../src/services/institutionUnitService');
      const realExpiredHash = await hashPersonnelInvitationToken(expiredRawToken);
      await setDoc(doc(adminDb, 'units', UNIT_ID, 'personnelInvitations', realExpiredHash), {
        unitId: UNIT_ID,
        unitCode: UNIT_CODE,
        personnelKey: 'ayse_demir',
        personName: 'Ayşe Demir',
        groupIdx: 1,
        tokenHash: realExpiredHash,
        status: 'ACTIVE',
        expiresAtMs: Date.now() - 60_000,
        consumedByUid: '',
        createdAt: now,
        updatedAt: now,
      });
      void expiredHash;
    });

    setServiceRuntimeTestContext({
      db: ayseDb,
      user: { uid: 'uid-ayse', email: 'ayse.demir@saglik.gov.tr', emailVerified: true },
    });

    await assert.rejects(
      () =>
        consumePersonnelInvitationInCloud({
          unitId: UNIT_ID,
          unitCode: UNIT_CODE,
          groupIdx: 1,
          personName: 'Ayşe Demir',
          invitationToken: expiredRawToken,
        }),
      /INVITATION_EXPIRED/
    );

    setServiceRuntimeTestContext(null);
  });

  // 8. Tüketilmiş davet ikinci kez kullanılamamalı.
  await runScenario(8, 'Tüketilmiş (CONSUMED) davet ikinci kez kullanılamamalı', async () => {
    setServiceRuntimeTestContext({
      db: fatmaDb,
      user: { uid: 'uid-fatma', email: 'fatma.celik@saglik.gov.tr', emailVerified: true },
    });

    await assert.rejects(
      () =>
        consumePersonnelInvitationInCloud({
          unitId: UNIT_ID,
          unitCode: UNIT_CODE,
          groupIdx: 2,
          personName: 'Fatma Çelik',
          invitationToken: fatmaValidRawToken,
        }),
      /INVITATION_ALREADY_CONSUMED/
    );

    setServiceRuntimeTestContext(null);
  });

  // 9. İptal edilmiş davet kullanılamamalı.
  await runScenario(9, 'Yönetici tarafından iptal edilmiş (REVOKED) davet kullanılamamalı', async () => {
    setServiceRuntimeTestContext({
      db: kutahyaDirectorDb,
      user: {
        uid: 'uid-kutahya-director',
        email: 'mudur.kutahya@saglik.gov.tr',
        emailVerified: true,
      },
    });

    const inv = await createPersonnelInvitationInCloud({
      unitId: UNIT_ID,
      unitCode: UNIT_CODE,
      groupIdx: 1,
      personName: 'Ayşe Demir',
      revokeExistingActive: true,
    });

    await revokePersonnelInvitationInCloud({
      unitId: UNIT_ID,
      tokenHash: inv.tokenHash,
    });

    setServiceRuntimeTestContext({
      db: ayseDb,
      user: { uid: 'uid-ayse', email: 'ayse.demir@saglik.gov.tr', emailVerified: true },
    });

    await assert.rejects(
      () =>
        consumePersonnelInvitationInCloud({
          unitId: UNIT_ID,
          unitCode: UNIT_CODE,
          groupIdx: 1,
          personName: 'Ayşe Demir',
          invitationToken: inv.rawToken,
        }),
      /INVITATION_REVOKED/
    );

    setServiceRuntimeTestContext(null);
  });

  // 10. Başka personele ait davet başka personel için kullanılamamalı.
  await runScenario(
    10,
    'Başka personele ait davet kodu farklı bir personel kaydını sahiplenmek için kullanılamamalı',
    async () => {
      setServiceRuntimeTestContext({
        db: kutahyaDirectorDb,
        user: {
          uid: 'uid-kutahya-director',
          email: 'mudur.kutahya@saglik.gov.tr',
          emailVerified: true,
        },
      });

      const burakInv = await createPersonnelInvitationInCloud({
        unitId: UNIT_ID,
        unitCode: UNIT_CODE,
        groupIdx: 1,
        personName: 'Burak Yıldız',
      });

      setServiceRuntimeTestContext({
        db: ayseDb,
        user: { uid: 'uid-ayse', email: 'ayse.demir@saglik.gov.tr', emailVerified: true },
      });

      // Attempting to use Burak Yıldız's invitation to claim Ayşe Demir must fail
      await assert.rejects(
        () =>
          consumePersonnelInvitationInCloud({
            unitId: UNIT_ID,
            unitCode: UNIT_CODE,
            groupIdx: 1,
            personName: 'Ayşe Demir',
            invitationToken: burakInv.rawToken,
          }),
        /INVITATION_PERSONNEL_MISMATCH/
      );

      // Revoke Burak's unused invitation after test
      setServiceRuntimeTestContext({
        db: kutahyaDirectorDb,
        user: {
          uid: 'uid-kutahya-director',
          email: 'mudur.kutahya@saglik.gov.tr',
          emailVerified: true,
        },
      });
      await revokePersonnelInvitationInCloud({
        unitId: UNIT_ID,
        tokenHash: burakInv.tokenHash,
      });
      setServiceRuntimeTestContext(null);
    }
  );

  // 11. Başka kuruma ait davet başka kurumda kullanılamamalı.
  await runScenario(11, 'Başka kuruma ait davet kodu farklı bir kurumda kullanılamamalı', async () => {
    setServiceRuntimeTestContext({
      db: manisaDirectorDb,
      user: {
        uid: 'uid-manisa-director',
        email: 'mudur.manisa@saglik.gov.tr',
        emailVerified: true,
      },
    });

    const manisaInv = await createPersonnelInvitationInCloud({
      unitId: OTHER_UNIT_ID,
      unitCode: OTHER_UNIT_CODE,
      groupIdx: 0,
      personName: 'Selin Yavuz',
    });

    setServiceRuntimeTestContext({
      db: ayseDb,
      user: { uid: 'uid-ayse', email: 'ayse.demir@saglik.gov.tr', emailVerified: true },
    });

    await assert.rejects(
      () =>
        consumePersonnelInvitationInCloud({
          unitId: UNIT_ID,
          unitCode: UNIT_CODE,
          groupIdx: 1,
          personName: 'Ayşe Demir',
          invitationToken: manisaInv.rawToken,
        }),
      /INVITATION_INVALID|INVITATION_SCOPE_MISMATCH/
    );

    setServiceRuntimeTestContext(null);
  });

  // 12. Aynı daveti iki farklı kullanıcı eşzamanlı tüketmeye çalışırsa yalnızca biri başarılı olmalı.
  await runScenario(
    12,
    'Aynı tek kullanımlık daveti iki farklı doğrulanmış kullanıcı eşzamanlı tüketmeye çalıştığında yalnızca biri başarılı olmalı',
    async () => {
      setServiceRuntimeTestContext({
        db: kutahyaDirectorDb,
        user: {
          uid: 'uid-kutahya-director',
          email: 'mudur.kutahya@saglik.gov.tr',
          emailVerified: true,
        },
      });

      const zeynepInv = await createPersonnelInvitationInCloud({
        unitId: UNIT_ID,
        unitCode: UNIT_CODE,
        groupIdx: 2,
        personName: 'Zeynep Acar',
      });
      setServiceRuntimeTestContext(null);

      // Run two concurrent consumption transactions from two distinct authenticated contexts (uid-race-1 and uid-race-2)
      const [attempt1, attempt2] = await Promise.allSettled([
        consumePersonnelInvitationInCloud({
          db: raceUser1Db,
          unitId: UNIT_ID,
          unitCode: UNIT_CODE,
          groupIdx: 2,
          personName: 'Zeynep Acar',
          invitationToken: zeynepInv.rawToken,
          user: { uid: 'uid-race-1', email: 'race1@saglik.gov.tr', emailVerified: true },
        }),
        consumePersonnelInvitationInCloud({
          db: raceUser2Db,
          unitId: UNIT_ID,
          unitCode: UNIT_CODE,
          groupIdx: 2,
          personName: 'Zeynep Acar',
          invitationToken: zeynepInv.rawToken,
          user: { uid: 'uid-race-2', email: 'race2@saglik.gov.tr', emailVerified: true },
        }),
      ]);

      const fulfilled = [attempt1, attempt2].filter((r) => r.status === 'fulfilled');
      const rejected = [attempt1, attempt2].filter((r) => r.status === 'rejected');

      assert.equal(fulfilled.length, 1, 'Eşzamanlı iki denemeden yalnızca 1 tanesi başarılı olmalı');
      assert.equal(rejected.length, 1, 'Diğer eşzamanlı deneme reddedilmeli');

      const winnerResult = (fulfilled[0] as PromiseFulfilledResult<{ ownerUid: string }>).value;
      const lockSnap = await getDoc(doc(superDb, 'units', UNIT_ID, 'profileLocks', 'zeynep_acar'));
      assert.equal(lockSnap.exists(), true);
      assert.equal(lockSnap.data()?.ownerUid, winnerResult.ownerUid);
    }
  );

  // 13. Aynı personel ikinci UID'ye bağlanamamalı.
  await runScenario(13, 'Zaten bağlı olan bir personel kaydı ikinci bir UID hesabına bağlanamamalı', async () => {
    // Fatma Çelik is already bound to uid-fatma; even an admin cannot create a new invitation for an already locked personnel
    setServiceRuntimeTestContext({
      db: kutahyaDirectorDb,
      user: {
        uid: 'uid-kutahya-director',
        email: 'mudur.kutahya@saglik.gov.tr',
        emailVerified: true,
      },
    });

    await assert.rejects(
      () =>
        createPersonnelInvitationInCloud({
          unitId: UNIT_ID,
          unitCode: UNIT_CODE,
          groupIdx: 2,
          personName: 'Fatma Çelik',
          revokeExistingActive: true,
        }),
      /CONFLICT/
    );

    setServiceRuntimeTestContext(null);
  });

  // 14. Aynı UID ikinci personel kaydına bağlanamamalı.
  await runScenario(
    14,
    'Zaten bir personel kaydına bağlı olan UID yeni bir davet koduyla bile ikinci bir personel kaydına bağlanamamalı',
    async () => {
      setServiceRuntimeTestContext({
        db: kutahyaDirectorDb,
        user: {
          uid: 'uid-kutahya-director',
          email: 'mudur.kutahya@saglik.gov.tr',
          emailVerified: true,
        },
      });

      const emreInv = await createPersonnelInvitationInCloud({
        unitId: UNIT_ID,
        unitCode: UNIT_CODE,
        groupIdx: 3,
        personName: 'Emre Öztürk',
      });

      // uid-fatma is already linked to fatma_celik; trying to consume emreInv must fail with CONFLICT
      setServiceRuntimeTestContext({
        db: fatmaDb,
        user: { uid: 'uid-fatma', email: 'fatma.celik@saglik.gov.tr', emailVerified: true },
      });

      await assert.rejects(
        () =>
          consumePersonnelInvitationInCloud({
            unitId: UNIT_ID,
            unitCode: UNIT_CODE,
            groupIdx: 3,
            personName: 'Emre Öztürk',
            invitationToken: emreInv.rawToken,
          }),
        /CONFLICT/
      );

      // Revoke Emre's unused invitation
      setServiceRuntimeTestContext({
        db: kutahyaDirectorDb,
        user: {
          uid: 'uid-kutahya-director',
          email: 'mudur.kutahya@saglik.gov.tr',
          emailVerified: true,
        },
      });
      await revokePersonnelInvitationInCloud({
        unitId: UNIT_ID,
        tokenHash: emreInv.tokenHash,
      });

      setServiceRuntimeTestContext(null);
    }
  );

  // 15. Yetkili yönetici manuel onay akışı kendi kapsamı içinde çalışmalı.
  await runScenario(
    15,
    'Yetkili yönetici kendi kapsamı içindeki bir personel-hesap eşleştirmesini denetlenebilir manuel onay kaydıyla onaylayabilmeli',
    async () => {
      // Group 0 GS approves linking Ahmet Yılmaz (groupIdx=0) to uid-ahmet-manual
      setServiceRuntimeTestContext({
        db: kutahyaGs0Db,
        user: {
          uid: 'uid-kutahya-gs0',
          email: 'gs.grup1@saglik.gov.tr',
          emailVerified: true,
        },
      });

      const manualRes = await approveManualPersonnelAccountLinkInCloud({
        unitId: UNIT_ID,
        unitCode: UNIT_CODE,
        groupIdx: 0,
        personName: 'Ahmet Yılmaz',
        targetOwnerUid: 'uid-ahmet-manual',
        targetOwnerDisplayLabel: 'Ahmet Yılmaz (Onaylı)',
        reason: 'Kimlik kartı ve sicil numarası grup sorumlusu tarafından yüz yüze doğrulandı.',
      });

      assert.equal(manualRes.status, 'VERIFIED');
      assert.equal(manualRes.ownerUid, 'uid-ahmet-manual');
      assert.equal(manualRes.personnelKey, 'ahmet_yilmaz');
      assert.ok(manualRes.manualApprovalId);

      // Verify audit document exists in /units/{unitId}/manualLinkApprovals/{approvalId}
      const approvalSnap = await getDoc(
        doc(kutahyaGs0Db, 'units', UNIT_ID, 'manualLinkApprovals', manualRes.manualApprovalId!)
      );
      assert.equal(approvalSnap.exists(), true, 'Denetim kaydı (manualLinkApprovals) oluşturulmalı');
      assert.equal(approvalSnap.data()?.approvedByUid, 'uid-kutahya-gs0');
      assert.equal(approvalSnap.data()?.targetOwnerUid, 'uid-ahmet-manual');
      assert.equal(approvalSnap.data()?.personnelKey, 'ahmet_yilmaz');

      setServiceRuntimeTestContext(null);
    }
  );

  // 16. Kapsam dışı yönetici manuel onay verememeli ve yönetici kendi hesabını manuel onaylayamamalı.
  await runScenario(
    16,
    'Kapsam dışı yönetici manuel onay verememeli ve yetkili yönetici kendi UID hesabını manuel onaylayamamalı',
    async () => {
      // Group 0 GS cannot manually approve Group 1 personnel (Ayşe Demir)
      setServiceRuntimeTestContext({
        db: kutahyaGs0Db,
        user: {
          uid: 'uid-kutahya-gs0',
          email: 'gs.grup1@saglik.gov.tr',
          emailVerified: true,
        },
      });

      await assert.rejects(
        () =>
          approveManualPersonnelAccountLinkInCloud({
            unitId: UNIT_ID,
            unitCode: UNIT_CODE,
            groupIdx: 1,
            personName: 'Ayşe Demir',
            targetOwnerUid: 'uid-ayse',
            reason: 'Kapsam dışı grup onay denemesi',
          }),
        /FORBIDDEN_SCOPE/
      );

      // Group 0 GS cannot self-approve linking their own UID to Group 0 personnel (Mehmet Kaya)
      await assert.rejects(
        () =>
          approveManualPersonnelAccountLinkInCloud({
            unitId: UNIT_ID,
            unitCode: UNIT_CODE,
            groupIdx: 0,
            personName: 'Mehmet Kaya',
            targetOwnerUid: 'uid-kutahya-gs0',
            reason: 'Kendi hesabını bağlama denemesi',
          }),
        /SELF_APPROVAL_FORBIDDEN/
      );

      // Manisa Director cannot manually approve Kütahya personnel
      setServiceRuntimeTestContext({
        db: manisaDirectorDb,
        user: {
          uid: 'uid-manisa-director',
          email: 'mudur.manisa@saglik.gov.tr',
          emailVerified: true,
        },
      });

      await assert.rejects(
        () =>
          approveManualPersonnelAccountLinkInCloud({
            unitId: UNIT_ID,
            unitCode: UNIT_CODE,
            groupIdx: 1,
            personName: 'Ayşe Demir',
            targetOwnerUid: 'uid-ayse',
            reason: 'Farklı il yönetici onay denemesi',
          }),
        /FORBIDDEN_SCOPE/
      );

      setServiceRuntimeTestContext(null);
    }
  );

  // 17. Davet tüketimi sırasında transaction başarısız olursa profileLocks, userProfiles ve davet durumunda yarım kayıt kalmamalı.
  await runScenario(
    17,
    'Davet tüketimi sırasında transaction başarısız olursa profileLocks, userProfiles ve davet durumunda (ACTIVE) yarım kayıt kalmamalı',
    async () => {
      setServiceRuntimeTestContext({
        db: kutahyaDirectorDb,
        user: {
          uid: 'uid-kutahya-director',
          email: 'mudur.kutahya@saglik.gov.tr',
          emailVerified: true,
        },
      });

      const elifInv = await createPersonnelInvitationInCloud({
        unitId: UNIT_ID,
        unitCode: UNIT_CODE,
        groupIdx: 3,
        personName: 'Elif Kurt',
      });

      const elifDb = testEnv
        .authenticatedContext('uid-elif', {
          email: 'elif.kurt@saglik.gov.tr',
          email_verified: true,
        })
        .firestore() as unknown as Firestore;

      setServiceRuntimeTestContext({
        db: elifDb,
        user: { uid: 'uid-elif', email: 'elif.kurt@saglik.gov.tr', emailVerified: true },
      });

      await assert.rejects(
        () =>
          linkPersonnelAccountInCloud({
            unitId: UNIT_ID,
            unitCode: UNIT_CODE,
            groupIdx: 3,
            personName: 'Elif Kurt',
            invitationToken: elifInv.rawToken,
            simulateFailureAfterLockWrite: true,
          }),
        /TRANSACTION_ABORTED/
      );

      const [lockSnap, profSnap, invSnap] = await Promise.all([
        getDoc(doc(superDb, 'units', UNIT_ID, 'profileLocks', 'elif_kurt')),
        getDoc(doc(superDb, 'userProfiles', 'uid-elif')),
        getDoc(doc(superDb, 'units', UNIT_ID, 'personnelInvitations', elifInv.tokenHash)),
      ]);

      assert.equal(lockSnap.exists(), false, 'profileLocks/elif_kurt yarım kayıt olarak kalmamalı');
      assert.equal(profSnap.exists(), false, 'userProfiles/uid-elif yarım kayıt olarak kalmamalı');
      assert.equal(invSnap.data()?.status, 'ACTIVE', 'Davet yarıda kalan transaction sonrası ACTIVE kalmalı');
      assert.equal(invSnap.data()?.consumedByUid, '', 'consumedByUid boş kalmalı');

      setServiceRuntimeTestContext(null);
    }
  );

  // 18. Genel vardiya tablosu, izin, becayiş, özel notlar, sunucu korumaları ve Aşama 1–6.4A akışları bozulmamalı.
  await runScenario(
    18,
    'Genel vardiya tablosu, özel personel verisi erişimi, sunucu rate-limit/replay korumaları ve vardiya motoru korunmalı',
    async () => {
      // A) The shift roster needs a signed-in user
      await assertFails(getDoc(doc(unauthDb, 'units', UNIT_ID)));
      const publicUnitSnap = await assertSucceeds(getDoc(doc(fatmaDb, 'units', UNIT_ID)));
      assert.equal(publicUnitSnap.exists(), true);
      const unitDoc = { ...(publicUnitSnap.data() as Omit<InstitutionUnitDoc, 'id'>), id: UNIT_ID };

      // B) Fatma Çelik (linked via valid invitation in Scenario 4) can read her own private personnelDirectory record
      setServiceRuntimeTestContext({
        db: fatmaDb,
        user: { uid: 'uid-fatma', email: 'fatma.celik@saglik.gov.tr', emailVerified: true },
      });
      const fatmaDir = await getVerifiedSelfPersonnelDirectoryRecordFromCloud({
        unit: unitDoc,
        personnelKey: 'fatma_celik',
      });
      assert.ok(fatmaDir);
      assert.equal(fatmaDir.personKey, 'fatma_celik');
      assert.equal(fatmaDir.phone, '05550003344');
      setServiceRuntimeTestContext(null);

      // C) Server endpoint protections: unauthorized rejection, replay protection, and rate limiting
      process.env.STAGE3_TEST_IMPORT = '1';
      const {
        handleServerConsumePersonnelInvitation,
        handleServerCreatePersonnelInvitation,
        resetInvitationEndpointSecurityStateForTests,
        setServerAdminTestOverrides,
      } = await import('../server');
      resetInvitationEndpointSecurityStateForTests();
      setServerAdminTestOverrides({
        verifyIdToken: async (token: string) => {
          if (token === 'token-kutahya-director-valid') {
            return {
              uid: 'uid-kutahya-director',
              email: 'mudur.kutahya@saglik.gov.tr',
              emailVerified: true,
            };
          }
          if (token === 'token-manisa-director-valid') {
            return {
              uid: 'uid-manisa-director',
              email: 'mudur.manisa@saglik.gov.tr',
              emailVerified: true,
            };
          }
          if (token === 'token-personnel-valid') {
            return {
              uid: 'uid-ayse',
              email: 'ayse.demir@saglik.gov.tr',
              emailVerified: true,
            };
          }
          return null;
        },
        fetchAdminDoc: async (email: string) => {
          if (email === 'mudur.kutahya@saglik.gov.tr') return kutahyaUnitAdminDoc;
          if (email === 'mudur.manisa@saglik.gov.tr') return manisaUnitAdminDoc;
          return null;
        },
        fetchUnitDoc: async (uId: string) => {
          if (uId === UNIT_ID) return unitDoc;
          return null;
        },
      });

      // Out-of-scope admin cannot create invitation on server endpoint (403)
      const forbiddenCreate = await handleServerCreatePersonnelInvitation({
        authHeader: 'Bearer token-manisa-director-valid',
        clientKey: 'ip-manisa',
        unitId: UNIT_ID,
        unitCode: UNIT_CODE,
        personName: 'Ayşe Demir',
        groupIdx: 1,
      });
      assert.equal(forbiddenCreate.status, 403);

      // In-scope admin creates invitation on server endpoint (200)
      const allowedCreate = await handleServerCreatePersonnelInvitation({
        authHeader: 'Bearer token-kutahya-director-valid',
        clientKey: 'ip-kutahya',
        unitId: UNIT_ID,
        unitCode: UNIT_CODE,
        personName: 'Ayşe Demir',
        groupIdx: 1,
        requestNonce: 'nonce-create-1',
      });
      assert.equal(allowedCreate.status, 200);

      // Replaying the same requestNonce on create is blocked (409)
      const replayCreate = await handleServerCreatePersonnelInvitation({
        authHeader: 'Bearer token-kutahya-director-valid',
        clientKey: 'ip-kutahya',
        unitId: UNIT_ID,
        unitCode: UNIT_CODE,
        personName: 'Ayşe Demir',
        groupIdx: 1,
        requestNonce: 'nonce-create-1',
      });
      assert.equal(replayCreate.status, 409);

      // Consuming the token once succeeds (200), replaying the same token is blocked (409)
      const serverRawToken = String(allowedCreate.body.rawToken || '');
      const firstConsume = await handleServerConsumePersonnelInvitation({
        authHeader: 'Bearer token-personnel-valid',
        clientKey: 'ip-ayse',
        unitId: UNIT_ID,
        unitCode: UNIT_CODE,
        personName: 'Ayşe Demir',
        groupIdx: 1,
        invitationToken: serverRawToken,
      });
      assert.equal(firstConsume.status, 200);

      const secondConsumeReplay = await handleServerConsumePersonnelInvitation({
        authHeader: 'Bearer token-personnel-valid',
        clientKey: 'ip-ayse',
        unitId: UNIT_ID,
        unitCode: UNIT_CODE,
        personName: 'Ayşe Demir',
        groupIdx: 1,
        invitationToken: serverRawToken,
      });
      assert.equal(secondConsumeReplay.status, 409);

      // Rate limit kicks in after 10 consume requests from same clientKey
      let rateLimitedCount = 0;
      for (let i = 0; i < 12; i++) {
        const r = await handleServerConsumePersonnelInvitation({
          authHeader: 'Bearer token-personnel-valid',
          clientKey: 'ip-burst-client',
          invitationToken: `burst_token_${i}_${'z'.repeat(24)}`,
        });
        if (r.status === 429) rateLimitedCount += 1;
      }
      assert.ok(rateLimitedCount >= 2, 'Sunucu davet tüketme ucu rate-limit (429) uygulamalı');
      setServerAdminTestOverrides(null);

      // D) shiftEngine calculation & built-in tests remain intact
      const shiftRes = querySingleDayForGroup(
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
      assert.equal(shiftRes.groupIdx, 0);
      const engineFailures = runBuiltInTests().filter((line) => line.includes('❌'));
      assert.equal(engineFailures.length, 0);
    }
  );

  // 19. BULGU-01: profileLocks allow update kuralları (groupIdx immutability, ownerUid direct hijack block, atomic manualLinkApprovals)
  await runScenario(
    19,
    'BULGU-01: profileLocks update kurallarında personel kendi groupIdx değerini değiştirememeli; yönetici geçerli atomik manualLinkApprovals kaydı olmadan ownerUid devredememeli ve self-claim yapamamalı',
    async () => {
      // 19a (AUDIT-POC-1a): Bound personnel (Fatma Çelik, groupIdx=2) attempts to change her own groupIdx to 0 -> MUST FAIL
      await assertFails(
        updateDoc(doc(fatmaDb, 'units', UNIT_ID, 'profileLocks', 'fatma_celik'), {
          groupIdx: 0,
          updatedAt: serverTimestamp(),
        })
      );

      // 19b (AUDIT-POC-1b): Group 0 GS or Institution Admin attempts direct ownerUid change without atomic manualLinkApprovals -> MUST FAIL
      await assertFails(
        updateDoc(doc(kutahyaGs0Db, 'units', UNIT_ID, 'profileLocks', 'ahmet_yilmaz'), {
          ownerUid: 'uid-kutahya-gs0', // self-claim attempt
          updatedAt: serverTimestamp(),
        })
      );
      await assertFails(
        updateDoc(doc(kutahyaDirectorDb, 'units', UNIT_ID, 'profileLocks', 'ahmet_yilmaz'), {
          ownerUid: 'uid-squatter', // arbitrary third-party hijack without manualLinkApprovals
          updatedAt: serverTimestamp(),
        })
      );

      // 19c (AUDIT-POC-1c): Group 0 GS attempts to move Group 0 profileLock (ahmet_yilmaz) into Group 2 -> MUST FAIL
      await assertFails(
        updateDoc(doc(kutahyaGs0Db, 'units', UNIT_ID, 'profileLocks', 'ahmet_yilmaz'), {
          groupIdx: 2,
          updatedAt: serverTimestamp(),
        })
      );

      // Verify ahmet_yilmaz and fatma_celik profileLocks remain completely untouched
      const ahmetLockSnap = await getDoc(doc(kutahyaDirectorDb, 'units', UNIT_ID, 'profileLocks', 'ahmet_yilmaz'));
      assert.equal(ahmetLockSnap.data()?.ownerUid, 'uid-ahmet-manual');
      assert.equal(ahmetLockSnap.data()?.groupIdx, 0);
      const fatmaLockSnap = await getDoc(doc(kutahyaDirectorDb, 'units', UNIT_ID, 'profileLocks', 'fatma_celik'));
      assert.equal(fatmaLockSnap.data()?.ownerUid, 'uid-fatma');
      assert.equal(fatmaLockSnap.data()?.groupIdx, 2);
    }
  );

  // 20. BULGU-02: Express targetScope spoofing engeli ve gerçek Firestore davet oluşturma/tüketme doğrulaması
  await runScenario(
    20,
    'BULGU-02: Express uçlarında istemci targetScope manipülasyonu reddedilmeli; sahte/üretilmemiş token tüketilememeli ve gerçek Firestore davet yaşam döngüsü doğrulanmalı',
    async () => {
      const {
        handleServerConsumePersonnelInvitation,
        handleServerCreatePersonnelInvitation,
        resetInvitationEndpointSecurityStateForTests,
        setServerAdminTestOverrides,
        verifyServerAdminPermission,
      } = await import('../server');

      const manisaProvincialAdminDoc: AuthorizedAdminDoc = {
        email: 'il.manisa@saglik.gov.tr',
        name: 'Manisa İl Yöneticisi',
        uid: 'uid-manisa-provincial',
        institutionType: 'CAGRI_ALICI',
        unitCode: 'MAN112',
        adminRole: 'YÖNETİCİ',
        hierarchyTier: 'PROVINCIAL_ADMIN',
        city: 'Manisa',
        addedByEmail: 'superadmin@vardiya112.test',
        permissions: ['admin.panel.access', 'personnel.view', 'personnel.edit', 'personnel.create', 'personnel.approve'],
        assignments: [
          {
            id: 'asg-manisa-prov',
            tier: 'PROVINCIAL_ADMIN',
            roleLabel: 'Manisa İl Yöneticisi',
            city: 'Manisa',
            institutionType: 'CAGRI_ALICI',
            active: true,
            permissions: ['admin.panel.access', 'personnel.view', 'personnel.edit', 'personnel.create', 'personnel.approve'],
          },
        ],
      };

      // Reset Burak Yıldız lock & profile so we can test end-to-end real Firestore server create + consume on Burak Yıldız
      await testEnv.withSecurityRulesDisabled(async (ctx) => {
        const adminDb = ctx.firestore();
        const { deleteDoc: delDoc } = await import('firebase/firestore');
        await delDoc(doc(adminDb, 'units', UNIT_ID, 'profileLocks', 'burak_yildiz'));
        await delDoc(doc(adminDb, 'userProfiles', 'uid-burak-server'));
      });

      const burakServerDb = testEnv
        .authenticatedContext('uid-burak-server', {
          email: 'burak.server@saglik.gov.tr',
          email_verified: true,
        })
        .firestore() as unknown as Firestore;

      resetInvitationEndpointSecurityStateForTests();
      setServerAdminTestOverrides({
        verifyIdToken: async (token: string) => {
          if (token === 'token-manisa-provincial') {
            return {
              uid: 'uid-manisa-provincial',
              email: 'il.manisa@saglik.gov.tr',
              emailVerified: true,
              rawToken: token,
            };
          }
          if (token === 'token-kutahya-director-valid') {
            return {
              uid: 'uid-kutahya-director',
              email: 'mudur.kutahya@saglik.gov.tr',
              emailVerified: true,
              rawToken: token,
            };
          }
          if (token === 'token-burak-server') {
            return {
              uid: 'uid-burak-server',
              email: 'burak.server@saglik.gov.tr',
              emailVerified: true,
              rawToken: token,
            };
          }
          return null;
        },
        fetchAdminDoc: async (email: string) => {
          if (email === 'il.manisa@saglik.gov.tr') return manisaProvincialAdminDoc;
          if (email === 'mudur.kutahya@saglik.gov.tr') return kutahyaUnitAdminDoc;
          return null;
        },
        fetchUnitDoc: async (uId: string) => {
          if (uId === UNIT_ID) return { ...(makeUnitDoc() as InstitutionUnitDoc), id: UNIT_ID };
          if (uId === OTHER_UNIT_ID)
            return {
              ...(makeUnitDoc({ name: 'Manisa 112', city: 'Manisa', unitCode: OTHER_UNIT_CODE }) as InstitutionUnitDoc),
              id: OTHER_UNIT_ID,
            };
          return null;
        },
        resolveUserDb: (u) => {
          if (u.uid === 'uid-kutahya-director') return kutahyaDirectorDb;
          if (u.uid === 'uid-burak-server') return burakServerDb;
          return null;
        },
      });

      // 20a (AUDIT-POC-2a): Manisa Provincial Admin spoofs targetScope.city='Manisa' for Kütahya unit -> MUST BE 403
      const spoofedScopeRes = await verifyServerAdminPermission({
        authHeader: 'Bearer token-manisa-provincial',
        requiredPermission: 'personnel.edit',
        unitId: UNIT_ID,
        targetScope: {
          city: 'Manisa',
          unitId: UNIT_ID,
          unitCode: UNIT_CODE,
        },
      });
      assert.equal(spoofedScopeRes.allowed, false);
      assert.equal(spoofedScopeRes.status, 403);

      const spoofedCreateRes = await handleServerCreatePersonnelInvitation({
        authHeader: 'Bearer token-manisa-provincial',
        clientKey: 'ip-manisa-prov',
        unitId: UNIT_ID,
        unitCode: UNIT_CODE,
        personName: 'Burak Yıldız',
        groupIdx: 1,
        targetScope: {
          city: 'Manisa',
          unitId: UNIT_ID,
          unitCode: UNIT_CODE,
        },
      });
      assert.equal(spoofedCreateRes.status, 403);

      // 20b: Non-existent personnel or wrong groupIdx on server create endpoint -> MUST BE 400
      const wrongPersonRes = await handleServerCreatePersonnelInvitation({
        authHeader: 'Bearer token-kutahya-director-valid',
        clientKey: 'ip-kut-dir',
        unitId: UNIT_ID,
        unitCode: UNIT_CODE,
        personName: 'Olmayan Personel',
        groupIdx: 1,
      });
      assert.equal(wrongPersonRes.status, 400);

      // 20c (AUDIT-POC-2b/2c): Fake/unissued 32-char token on server consume endpoint -> MUST BE 400 INVITATION_INVALID
      const fakeConsumeRes = await handleServerConsumePersonnelInvitation({
        authHeader: 'Bearer token-burak-server',
        clientKey: 'ip-burak',
        unitId: UNIT_ID,
        unitCode: UNIT_CODE,
        personName: 'Burak Yıldız',
        groupIdx: 1,
        invitationToken: 'fake_unissued_token_1234567890123456',
      });
      assert.equal(fakeConsumeRes.status, 400);
      assert.equal(fakeConsumeRes.body.code, 'INVITATION_INVALID');

      // Real server create writes actual Firestore personnelInvitations doc, and real server consume atomically links account
      const validCreateRes = await handleServerCreatePersonnelInvitation({
        authHeader: 'Bearer token-kutahya-director-valid',
        clientKey: 'ip-kut-dir',
        unitId: UNIT_ID,
        unitCode: UNIT_CODE,
        personName: 'Burak Yıldız',
        groupIdx: 1,
      });
      assert.equal(validCreateRes.status, 200);
      const issuedRawToken = String(validCreateRes.body.rawToken || '');
      const issuedTokenHash = String(validCreateRes.body.tokenHash || '');
      const fsInvBefore = await getDoc(
        doc(kutahyaDirectorDb, 'units', UNIT_ID, 'personnelInvitations', issuedTokenHash)
      );
      assert.equal(fsInvBefore.exists(), true, 'Express create ucu gerçek Firestore davet belgesi oluşturmalı');
      assert.equal(fsInvBefore.data()?.status, 'ACTIVE');

      const validConsumeRes = await handleServerConsumePersonnelInvitation({
        authHeader: 'Bearer token-burak-server',
        clientKey: 'ip-burak',
        unitId: UNIT_ID,
        unitCode: UNIT_CODE,
        personName: 'Burak Yıldız',
        groupIdx: 1,
        invitationToken: issuedRawToken,
      });
      assert.equal(validConsumeRes.status, 200);

      const fsInvAfter = await getDoc(
        doc(kutahyaDirectorDb, 'units', UNIT_ID, 'personnelInvitations', issuedTokenHash)
      );
      assert.equal(fsInvAfter.data()?.status, 'CONSUMED');
      assert.equal(fsInvAfter.data()?.consumedByUid, 'uid-burak-server');

      const fsLockAfter = await getDoc(
        doc(kutahyaDirectorDb, 'units', UNIT_ID, 'profileLocks', 'burak_yildiz')
      );
      assert.equal(fsLockAfter.exists(), true);
      assert.equal(fsLockAfter.data()?.ownerUid, 'uid-burak-server');

      setServerAdminTestOverrides(null);
    }
  );

  // 21. BULGU-03: approveManualPersonnelAccountLinkInCloud mevcut userProfiles alanlarını ezmemeli
  await runScenario(
    21,
    'BULGU-03: approveManualPersonnelAccountLinkInCloud mevcut userProfiles belgesindeki createdAt, theme, defaultStartTab, kvkkAccepted ve silinen bildirim listelerini korumalı',
    async () => {
      // Prepare a clean unlinked target user profile with custom user preferences
      const initialCreatedAt = Timestamp.fromMillis(1700000000000);
      await testEnv.withSecurityRulesDisabled(async (ctx) => {
        const adminDb = ctx.firestore();
        const { deleteDoc: delDoc } = await import('firebase/firestore');
        await delDoc(doc(adminDb, 'units', UNIT_ID, 'profileLocks', 'burak_yildiz'));
        await setDoc(doc(adminDb, 'userProfiles', 'uid-burak-prefs'), {
          ownerUid: 'uid-burak-prefs',
          activeUnitId: UNIT_ID,
          activeUnitCity: 'Kütahya',
          unitCode: UNIT_CODE,
          appRoleMode: 'personnel',
          workerName: '',
          personKey: '',
          personnelKey: '',
          myGroupIdx: 1,
          groupIdx: 1,
          verificationStatus: 'UNVERIFIED',
          kvkkAccepted: true,
          theme: 'light',
          defaultStartTab: 'calendar',
          deletedAnnouncementIds: ['ann-keep-1', 'ann-keep-2'],
          deletedRejectedReqIds: ['req-keep-9'],
          createdAt: initialCreatedAt,
          updatedAt: initialCreatedAt,
        });
      });

      setServiceRuntimeTestContext({
        db: kutahyaDirectorDb,
        user: {
          uid: 'uid-kutahya-director',
          email: 'mudur.kutahya@saglik.gov.tr',
          emailVerified: true,
        },
      });

      const manualRes = await approveManualPersonnelAccountLinkInCloud({
        unitId: UNIT_ID,
        unitCode: UNIT_CODE,
        personName: 'Burak Yıldız',
        groupIdx: 1,
        targetOwnerUid: 'uid-burak-prefs',
        reason: 'BULGU-03 mevcut kullanıcı tercihlerini koruma testi',
      });
      assert.equal(manualRes.status, 'VERIFIED');

      const burakPrefsDb = testEnv
        .authenticatedContext('uid-burak-prefs', {
          email: 'burak.prefs@saglik.gov.tr',
          email_verified: true,
        })
        .firestore() as unknown as Firestore;

      const afterProfSnap = await getDoc(doc(burakPrefsDb, 'userProfiles', 'uid-burak-prefs'));
      assert.equal(afterProfSnap.exists(), true);
      const afterProf = afterProfSnap.data() as Record<string, unknown>;
      assert.equal(afterProf.verificationStatus, 'VERIFIED');
      assert.equal(afterProf.personnelKey, 'burak_yildiz');
      assert.equal(afterProf.theme, 'light', 'Mevcut theme alanı korunmalı');
      assert.equal(afterProf.defaultStartTab, 'calendar', 'Mevcut defaultStartTab alanı korunmalı');
      assert.equal(afterProf.kvkkAccepted, true, 'Mevcut kvkkAccepted alanı korunmalı');
      assert.deepEqual(
        afterProf.deletedAnnouncementIds,
        ['ann-keep-1', 'ann-keep-2'],
        'Mevcut deletedAnnouncementIds dizisi korunmalı'
      );
      assert.deepEqual(
        afterProf.deletedRejectedReqIds,
        ['req-keep-9'],
        'Mevcut deletedRejectedReqIds dizisi korunmalı'
      );
      const preservedMillis = (afterProf.createdAt as Timestamp)?.toMillis?.();
      assert.equal(preservedMillis, initialCreatedAt.toMillis(), 'Mevcut createdAt zaman damgası ezilmemeli');

      setServiceRuntimeTestContext(null);
    }
  );

  // 22. BULGU-04: Çoklu Cloud Run instance rate-limit, UID bazlı rate-limit, atomik cross-instance replay ve bounded cache testi
  await runScenario(
    22,
    'BULGU-04: Çoklu Cloud Run instance simülasyonunda rate-limit ve replay koruması örnekler arasında paylaşılan Firestore katmanında atomik çalışmalı ve yerel önbellek boyutu sınırlı kalmalı',
    async () => {
      const {
        createServerInvitationControllerInstance,
        resetInvitationEndpointSecurityStateForTests,
        setServerAdminTestOverrides,
      } = await import('../server');

      // Reset Ayşe Demir lock & profile so we can test cross-instance create & concurrent consume on Ayşe Demir
      await testEnv.withSecurityRulesDisabled(async (ctx) => {
        const adminDb = ctx.firestore();
        const { deleteDoc: delDoc } = await import('firebase/firestore');
        await delDoc(doc(adminDb, 'units', UNIT_ID, 'profileLocks', 'ayse_demir'));
        await delDoc(doc(adminDb, 'userProfiles', 'uid-ayse-multi-1'));
        await delDoc(doc(adminDb, 'userProfiles', 'uid-ayse-multi-2'));
      });

      const ayseMulti1Db = testEnv
        .authenticatedContext('uid-ayse-multi-1', {
          email: 'ayse.m1@saglik.gov.tr',
          email_verified: true,
        })
        .firestore() as unknown as Firestore;
      const ayseMulti2Db = testEnv
        .authenticatedContext('uid-ayse-multi-2', {
          email: 'ayse.m2@saglik.gov.tr',
          email_verified: true,
        })
        .firestore() as unknown as Firestore;

      resetInvitationEndpointSecurityStateForTests();
      setServerAdminTestOverrides({
        verifyIdToken: async (token: string) => {
          if (token === 'token-kutahya-director-valid') {
            return {
              uid: 'uid-kutahya-director',
              email: 'mudur.kutahya@saglik.gov.tr',
              emailVerified: true,
              rawToken: token,
            };
          }
          if (token === 'token-ayse-multi-1') {
            return {
              uid: 'uid-ayse-multi-1',
              email: 'ayse.m1@saglik.gov.tr',
              emailVerified: true,
              rawToken: token,
            };
          }
          if (token === 'token-ayse-multi-2') {
            return {
              uid: 'uid-ayse-multi-2',
              email: 'ayse.m2@saglik.gov.tr',
              emailVerified: true,
              rawToken: token,
            };
          }
          return null;
        },
        fetchAdminDoc: async (email: string) => {
          if (email === 'mudur.kutahya@saglik.gov.tr') return kutahyaUnitAdminDoc;
          return null;
        },
        fetchUnitDoc: async (uId: string) => {
          if (uId === UNIT_ID) return { ...(makeUnitDoc() as InstitutionUnitDoc), id: UNIT_ID };
          return null;
        },
        resolveUserDb: (u) => {
          if (u.uid === 'uid-kutahya-director') return kutahyaDirectorDb;
          if (u.uid === 'uid-ayse-multi-1') return ayseMulti1Db;
          if (u.uid === 'uid-ayse-multi-2') return ayseMulti2Db;
          return null;
        },
      });

      // Two completely separate Cloud Run instances with separate local memory
      const instanceA = createServerInvitationControllerInstance('cloud-run-instance-A');
      const instanceB = createServerInvitationControllerInstance('cloud-run-instance-B');

      // 22a: Create invitation on Instance A with requestNonce='multi-inst-nonce-1' (200)
      const createOnA = await instanceA.handleCreatePersonnelInvitation({
        authHeader: 'Bearer token-kutahya-director-valid',
        clientKey: 'ip-inst-a',
        unitId: UNIT_ID,
        unitCode: UNIT_CODE,
        personName: 'Ayşe Demir',
        groupIdx: 1,
        requestNonce: 'multi-inst-nonce-1',
      });
      assert.equal(createOnA.status, 200);

      // Replaying the same requestNonce on Instance B (whose local memory is empty!) MUST BE 409 REPLAY_DETECTED
      const replayOnB = await instanceB.handleCreatePersonnelInvitation({
        authHeader: 'Bearer token-kutahya-director-valid',
        clientKey: 'ip-inst-b',
        unitId: UNIT_ID,
        unitCode: UNIT_CODE,
        personName: 'Ayşe Demir',
        groupIdx: 1,
        requestNonce: 'multi-inst-nonce-1',
      });
      assert.equal(replayOnB.status, 409);
      assert.equal(replayOnB.body.code, 'REPLAY_DETECTED');

      // 22b: Concurrent consumption of the same token across Instance A and Instance B -> ONLY ONE SUCCEEDS (200), OTHER FAILS (409)
      const sharedRawToken = String(createOnA.body.rawToken || '');
      const [consumeA, consumeB] = await Promise.all([
        instanceA.handleConsumePersonnelInvitation({
          authHeader: 'Bearer token-ayse-multi-1',
          clientKey: 'ip-consume-a',
          unitId: UNIT_ID,
          unitCode: UNIT_CODE,
          personName: 'Ayşe Demir',
          groupIdx: 1,
          invitationToken: sharedRawToken,
        }),
        instanceB.handleConsumePersonnelInvitation({
          authHeader: 'Bearer token-ayse-multi-2',
          clientKey: 'ip-consume-b',
          unitId: UNIT_ID,
          unitCode: UNIT_CODE,
          personName: 'Ayşe Demir',
          groupIdx: 1,
          invitationToken: sharedRawToken,
        }),
      ]);
      const statuses = [consumeA.status, consumeB.status].sort();
      assert.deepEqual(
        statuses,
        [200, 409],
        'Farklı iki Cloud Run örneği üzerinden eşzamanlı tüketimde yalnızca bir örnek 200 almalı, diğeri 409 ile reddedilmeli'
      );

      // 22c: Distributed UID rate-limiting across Instance A and Instance B even when attacker rotates IP addresses
      let crossInstance429Count = 0;
      for (let i = 0; i < 12; i++) {
        const targetInstance = i % 2 === 0 ? instanceA : instanceB;
        const r = await targetInstance.handleConsumePersonnelInvitation({
          authHeader: 'Bearer token-ayse-multi-2',
          clientKey: `rotating-ip-${i}`, // Different IP on every request!
          unitId: UNIT_ID,
          unitCode: UNIT_CODE,
          personName: 'Ayşe Demir',
          groupIdx: 1,
          invitationToken: `fake_token_multi_${i}_${'w'.repeat(24)}`,
        });
        if (r.status === 429) crossInstance429Count += 1;
      }
      assert.ok(
        crossInstance429Count >= 2,
        'IP değiştirilse ve istekler iki Cloud Run örneğine dağıtılsa bile UID bazlı paylaşımlı rate-limit (429) devreye girmeli'
      );

      // 22d: Bounded local cache size check
      const statsA = instanceA.getLocalCacheStats();
      const statsB = instanceB.getLocalCacheStats();
      assert.ok(statsA.rateCacheSize <= statsA.maxEntries);
      assert.ok(statsB.rateCacheSize <= statsB.maxEntries);

      setServerAdminTestOverrides(null);
    }
  );

  // 23. BULGU-05: personnelInvitations allow get kısıtlaması ve yönetici e-postası (createdByEmail) PII sızıntısının önlenmesi
  await runScenario(
    23,
    'BULGU-05: personnelInvitations belgelerinde createdByEmail/createdByUid saklanmamalı; tüketilmiş veya başka kuruma ait davet belgeleri yabancı doğrulanmış kullanıcılar tarafından okunamamalı',
    async () => {
      // 23a: Inspect Fatma's consumed invitation via authorized Director -> zero createdByEmail / createdByUid fields
      const fatmaInvSnap = await getDoc(
        doc(kutahyaDirectorDb, 'units', UNIT_ID, 'personnelInvitations', fatmaValidTokenHash)
      );
      assert.equal(fatmaInvSnap.exists(), true);
      const fatmaInvData = fatmaInvSnap.data() as Record<string, unknown>;
      assert.equal('createdByEmail' in fatmaInvData, false, 'createdByEmail alanı davet belgesinde bulunmamalı');
      assert.equal('createdByUid' in fatmaInvData, false, 'createdByUid alanı davet belgesinde bulunmamalı');

      // 23b (AUDIT-POC-4): Foreign verified user scrapes proofTokenHash from profileLocks/fatma_celik and tries to getDoc -> MUST FAIL
      const scraperDb = testEnv
        .authenticatedContext('uid-foreign-scraper', {
          email: 'scraper@gmail.com',
          email_verified: true,
        })
        .firestore() as unknown as Firestore;
      await assertFails(
        getDoc(doc(scraperDb, 'units', UNIT_ID, 'personnelInvitations', fatmaValidTokenHash))
      );

      // 23c: Cross-unit verified user (bound to manisa_merkez) tries to read an ACTIVE invitation in kutahya_merkez -> MUST FAIL
      await testEnv.withSecurityRulesDisabled(async (ctx) => {
        const adminDb = ctx.firestore();
        const now = Timestamp.now();
        await setDoc(doc(adminDb, 'userProfiles', 'uid-manisa-worker'), {
          ownerUid: 'uid-manisa-worker',
          activeUnitId: OTHER_UNIT_ID,
          activeUnitCity: 'Manisa',
          unitCode: OTHER_UNIT_CODE,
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
      });

      const activeTestHash = 'd'.repeat(64);
      await testEnv.withSecurityRulesDisabled(async (ctx) => {
        const adminDb = ctx.firestore();
        const now = Timestamp.now();
        await setDoc(doc(adminDb, 'units', UNIT_ID, 'personnelInvitations', activeTestHash), {
          unitId: UNIT_ID,
          unitCode: UNIT_CODE,
          personnelKey: 'zeynep_aksoy',
          personName: 'Zeynep Aksoy',
          groupIdx: 0,
          tokenHash: activeTestHash,
          status: 'ACTIVE',
          expiresAtMs: Date.now() + 600_000,
          consumedByUid: '',
          createdAt: now,
          updatedAt: now,
        });
      });

      const manisaWorkerDb = testEnv
        .authenticatedContext('uid-manisa-worker', {
          email: 'selin.yavuz@saglik.gov.tr',
          email_verified: true,
        })
        .firestore() as unknown as Firestore;

      await assertFails(
        getDoc(doc(manisaWorkerDb, 'units', UNIT_ID, 'personnelInvitations', activeTestHash))
      );

      // Also verify that Fatma (already bound to fatma_celik in Kütahya) cannot read Zeynep Aksoy's invitation
      await assertFails(
        getDoc(doc(fatmaDb, 'units', UNIT_ID, 'personnelInvitations', activeTestHash))
      );
    }
  );

  // 24. BULGU-06: userProfiles create/update sırasında myGroupIdx / groupIdx değerinin profileLocks.groupIdx ile zorunlu eşleşmesi
  await runScenario(
    24,
    'BULGU-06: userProfiles create ve update işlemlerinde myGroupIdx ve groupIdx değerinin profileLocks.groupIdx ile eşleşmemesi yazım anında reddedilmeli',
    async () => {
      // Fatma Çelik is bound in profileLocks/fatma_celik with groupIdx=2.
      // Attempting to update userProfiles/uid-fatma with myGroupIdx=0, groupIdx=0 MUST FAIL at write time!
      await assertFails(
        updateDoc(doc(fatmaDb, 'userProfiles', 'uid-fatma'), {
          myGroupIdx: 0,
          groupIdx: 0,
          updatedAt: serverTimestamp(),
        })
      );

      // Updating a non-group preference field (theme='light') while keeping myGroupIdx=2, groupIdx=2 MUST SUCCEED
      await assertSucceeds(
        updateDoc(doc(fatmaDb, 'userProfiles', 'uid-fatma'), {
          theme: 'light',
          updatedAt: serverTimestamp(),
        })
      );

      const fatmaProfSnap = await getDoc(doc(fatmaDb, 'userProfiles', 'uid-fatma'));
      assert.equal(fatmaProfSnap.data()?.myGroupIdx, 2);
      assert.equal(fatmaProfSnap.data()?.groupIdx, 2);
    }
  );

  // 25. BULGU-07: İstemci ve sunucu davet token üretim standardının (256-bit CSPRNG + 43 karakter RFC 4648 Base64URL + 64 karakter SHA-256 hex) doğrulanması
  await runScenario(
    25,
    'BULGU-07: İstemci ve sunucu davet token üretimi 256-bit CSPRNG, 43 karakterlik standart RFC 4648 Base64URL ve 64 karakterlik SHA-256 hex standardında birebir uyumlu olmalı',
    async () => {
      const { generateSecureInvitationToken, hashPersonnelInvitationToken } = await import(
        '../src/services/institutionUnitService'
      );
      const sampleTokens = new Set<string>();
      for (let i = 0; i < 20; i++) {
        const raw = generateSecureInvitationToken(32);
        assert.equal(raw.length, 43, '32 baytlık (256-bit) RFC 4648 Base64URL token tam 43 karakter olmalı');
        assert.match(raw, /^[A-Za-z0-9_-]{43}$/, 'Token yalnızca URL-güvenli Base64URL karakterleri içermeli');
        const decodedBytes = Buffer.from(raw, 'base64url');
        assert.equal(decodedBytes.length, 32, 'Base64URL decode edildiğinde tam 32 bayt (256-bit) entropi vermeli');
        const digest = await hashPersonnelInvitationToken(raw);
        assert.match(digest, /^[a-f0-9]{64}$/, 'SHA-256 özeti 64 karakterlik hex olmalı');
        sampleTokens.add(raw);
      }
      assert.equal(sampleTokens.size, 20, 'Üretilen tüm 256-bit CSPRNG tokenlar tekil olmalı');
    }
  );

  await testEnv.cleanup();
  console.log(`\n🎉 AŞAMA 6.4A.1 + 6.4A.2 TÜM 25 SENARYO BAŞARILI: ${passed}/25 PASS`);
  process.exit(0);
}

runStage641Suite().catch((err) => {
  console.error('\n❌ AŞAMA 6.4A.1 / 6.4A.2 TEST HATASI:', err);
  process.exit(1);
});
