import { testRules } from './lib-test-rules';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import {
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { doc, getDoc, serverTimestamp, setDoc, type Firestore } from 'firebase/firestore';
import type {
  AuthorizedAdminDoc,
  InstitutionUnitDoc,
  UnitLeaveRequestDoc,
} from '../src/types';
import {
  ROOT_SUPER_ADMIN_EMAIL,
  getConservativeLegacyPermissionsForRole,
} from '../src/utils/adminPermissions';
import {
  addAuthorizedAdminToCloud,
  advanceUnitLeaveRequestStageInCloud,
  approveUnitLeaveRequestInCloud,
  canAccessAdminPortal,
  canAdminManageUnit,
  canManageSubordinateAdmins,
  hasAllUnitsAdminAccess,
  manageUnitShiftGroupInCloud,
  removeAuthorizedAdminFromCloud,
  setCachedLoadedUnitsForPermissions,
  setServiceRuntimeTestContext,
  subscribeToMyAdminDoc,
  updateUnitRosterStructureInCloud,
  upsertAdminScopedAssignmentInCloud,
  validateUnitGroupOperation,
} from '../src/services/institutionUnitService';
import {
  canUserSignCurrentStage,
} from '../src/utils/approvalWorkflow';

process.env.STAGE3_TEST_IMPORT = '1';

const PROJECT_ID = 'demo-vardiya112';

const UNIT_KUTAHYA_112: InstitutionUnitDoc = {
  id: 'unit_kutahya_112',
  name: 'Kütahya 112 AÇM',
  institutionType: 'CAGRI_ALICI',
  city: 'Kütahya',
  unitCode: 'KUT112',
  ownerUid: 'uid-super',
  ownerName: 'Ana Yönetici',
  adminUids: ['uid-super'],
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
    'Ahmet Yılmaz, Mehmet Kaya',
    'Ayşe Demir, Fatma Şahin',
    'Ali Çelik, Veli Yıldız',
    'Zeynep Koç, Elif Aydın',
  ],
  refDate: '2026-01-01',
  refGroupIdx: 0,
  refType: 'GUNDUZ',
  announcement: 'Kütahya 112 Duyuru',
};

const UNIT_KUTAHYA_GUV: InstitutionUnitDoc = {
  ...UNIT_KUTAHYA_112,
  id: 'unit_kutahya_guv',
  name: 'Kütahya Güvenlik',
  institutionType: 'GUVENLIK',
  city: 'Kütahya',
  unitCode: 'KUTGUV',
};

const UNIT_BURSA_112: InstitutionUnitDoc = {
  ...UNIT_KUTAHYA_112,
  id: 'unit_bursa_112',
  name: 'Bursa 112 AÇM',
  institutionType: 'CAGRI_ALICI',
  city: 'Bursa',
  unitCode: 'BRS112',
};

interface TestResult {
  id: string;
  name: string;
  passed: boolean;
  error?: string;
}

const results: TestResult[] = [];

async function runScenario(id: string, name: string, fn: () => Promise<void>): Promise<void> {
  try {
    await fn();
    results.push({ id, name, passed: true });
    console.log(`✅ [PASS] ${id}: ${name}`);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    results.push({ id, name, passed: false, error: msg });
    console.error(`❌ [FAIL] ${id}: ${name}\n   -> ${msg}`);
  }
}

async function expectServiceRejection(
  fn: () => Promise<unknown>,
  description: string
): Promise<string> {
  try {
    await fn();
  } catch (err) {
    return err instanceof Error ? err.message : String(err);
  }
  throw new Error(`Expected rejection (${description}), but operation succeeded.`);
}

function getAuthenticatedDb(
  testEnv: RulesTestEnvironment,
  uid: string,
  email: string,
  emailVerified = true
): Firestore {
  return testEnv
    .authenticatedContext(uid, {
      email,
      email_verified: emailVerified,
    })
    .firestore() as unknown as Firestore;
}

function activateCallerContext(
  testEnv: RulesTestEnvironment,
  uid: string,
  email: string,
  emailVerified = true
): Firestore {
  const dbInstance = getAuthenticatedDb(testEnv, uid, email, emailVerified);
  setServiceRuntimeTestContext({
    db: dbInstance,
    user: {
      uid,
      email,
      emailVerified,
    },
  });
  return dbInstance;
}

function toFirestoreUnitPayload(unit: InstitutionUnitDoc): Record<string, unknown> {
  const { id: _id, ...rest } = unit;
  return {
    ...rest,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
}

async function seedBaseUnits(testEnv: RulesTestEnvironment): Promise<void> {
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    const adminDb = ctx.firestore();
    await setDoc(doc(adminDb, 'units', UNIT_KUTAHYA_112.id), toFirestoreUnitPayload(UNIT_KUTAHYA_112));
    await setDoc(doc(adminDb, 'units', UNIT_KUTAHYA_GUV.id), toFirestoreUnitPayload(UNIT_KUTAHYA_GUV));
    await setDoc(doc(adminDb, 'units', UNIT_BURSA_112.id), toFirestoreUnitPayload(UNIT_BURSA_112));
  });
  setCachedLoadedUnitsForPermissions([UNIT_KUTAHYA_112, UNIT_KUTAHYA_GUV, UNIT_BURSA_112]);
}

async function main() {
  const rules = testRules();

  const emulatorHost = process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8080';
  const [host, portStr] = emulatorHost.split(':');
  const port = Number(portStr) || 8080;

  const testEnv = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: {
      host,
      port,
      rules,
    },
  });

  try {
    await testEnv.clearFirestore();
    await seedBaseUnits(testEnv);

    // =========================================================================
    // 1. Central Permission Engine Integration in Service Functions
    // =========================================================================
    await runScenario(
      'S3-01',
      'Servis fonksiyonlarının (canAccessAdminPortal, hasAllUnitsAdminAccess, canManageSubordinateAdmins, canAdminManageUnit, subscribeToMyAdminDoc) merkezi yetki motorunu kullandığı doğrulandı',
      async () => {
        const gsAdmin: AuthorizedAdminDoc = {
          email: 'gs.kutahya@example.com',
          name: 'Ahmet Yılmaz',
          institutionType: 'CAGRI_ALICI',
          unitCode: 'KUT112',
          city: 'Kütahya',
          adminRole: 'GROUP_SUPERVISOR',
          hierarchyTier: 'GROUP_ADMIN',
          assignedGroupIdx: 0,
          addedByEmail: ROOT_SUPER_ADMIN_EMAIL,
        };

        // Group Supervisor without admin.panel.access cannot enter admin portal
        assert.equal(canAccessAdminPortal(false, gsAdmin), false);

        // Institution Admin with explicit scope can enter admin portal and manage own unit, but not another unit
        const instAdmin: AuthorizedAdminDoc = {
          email: 'inst.kutahya@example.com',
          name: 'Kurum Yöneticisi',
          institutionType: 'CAGRI_ALICI',
          unitCode: 'KUT112',
          city: 'Kütahya',
          adminRole: 'DIRECTOR',
          hierarchyTier: 'INSTITUTION_ADMIN',
          addedByEmail: ROOT_SUPER_ADMIN_EMAIL,
        };
        assert.equal(canAccessAdminPortal(false, instAdmin), true);
        assert.equal(canAdminManageUnit(UNIT_KUTAHYA_112, instAdmin, false), true);
        assert.equal(canAdminManageUnit(UNIT_KUTAHYA_GUV, instAdmin, false), false);
        assert.equal(canAdminManageUnit(UNIT_BURSA_112, instAdmin, false), false);
        assert.equal(canManageSubordinateAdmins(false, instAdmin), true);

        // Ambiguous legacy DIRECTOR without city or matching unitCode does NOT get nationwide access
        const ambiguousDirector: AuthorizedAdminDoc = {
          email: 'legacy.ambiguous@example.com',
          name: 'Belirsiz Müdür',
          institutionType: 'ALL',
          unitCode: '',
          adminRole: 'DIRECTOR',
          addedByEmail: ROOT_SUPER_ADMIN_EMAIL,
        };
        assert.equal(hasAllUnitsAdminAccess(false, ambiguousDirector), false);
        assert.equal(canAccessAdminPortal(false, ambiguousDirector), false);
        assert.equal(canAdminManageUnit(UNIT_KUTAHYA_112, ambiguousDirector, false), false);

        // Province Admin has province-wide unit access in Kütahya but NOT in Bursa
        const provinceAdmin: AuthorizedAdminDoc = {
          email: 'il.kutahya@example.com',
          name: 'Kütahya İl Yöneticisi',
          institutionType: 'ALL',
          unitCode: '',
          city: 'Kütahya',
          adminRole: 'ADMIN',
          hierarchyTier: 'PROVINCE_ADMIN',
          permissions: [
            'admin.panel.access',
            'institution.view',
            'institution.edit',
            'admin.create',
          ],
          addedByEmail: ROOT_SUPER_ADMIN_EMAIL,
        };
        assert.equal(hasAllUnitsAdminAccess(false, provinceAdmin, { city: 'Kütahya' }), true);
        assert.equal(hasAllUnitsAdminAccess(false, provinceAdmin, { city: 'Bursa' }), false);
        assert.equal(canAdminManageUnit(UNIT_KUTAHYA_112, provinceAdmin, false), true);
        assert.equal(canAdminManageUnit(UNIT_KUTAHYA_GUV, provinceAdmin, false), true);
        assert.equal(canAdminManageUnit(UNIT_BURSA_112, provinceAdmin, false), false);

        // subscribeToMyAdminDoc normalizes assignments and needsReview
        activateCallerContext(testEnv, 'uid-super', ROOT_SUPER_ADMIN_EMAIL);
        await addAuthorizedAdminToCloud(
          {
            email: 'inst.kutahya@example.com',
            name: 'Kurum Yöneticisi',
            institutionType: 'CAGRI_ALICI',
            unitCode: 'KUT112',
            unitId: UNIT_KUTAHYA_112.id,
            city: 'Kütahya',
            adminRole: 'DIRECTOR',
            hierarchyTier: 'INSTITUTION_ADMIN',
          },
          null,
          { knownUnits: [UNIT_KUTAHYA_112] }
        );

        activateCallerContext(testEnv, 'uid-inst-kut', 'inst.kutahya@example.com');
        const receivedDoc = await new Promise<AuthorizedAdminDoc | null>((resolve) => {
          const unsub = subscribeToMyAdminDoc('inst.kutahya@example.com', (docVal) => {
            unsub();
            resolve(docVal);
          });
        });
        assert.ok(receivedDoc);
        assert.ok(!receivedDoc?.needsReview, 'Yeni kayıt gözden geçirme istememeli');
        assert.equal(Array.isArray(receivedDoc?.assignments), true);
        assert.equal(receivedDoc?.assignments?.length, 1);
        assert.equal(receivedDoc?.assignments?.[0].city, 'Kütahya');
      }
    );

    // =========================================================================
    // 2. Multi-Assignment Upsert in `/authorizedAdmins/{email}`
    // =========================================================================
    await runScenario(
      'S3-02',
      'assignments içine yeni atama ekleme (upsertAdminScopedAssignmentInCloud) mevcut atamaları bozmadan çalışıyor',
      async () => {
        const superDb = activateCallerContext(testEnv, 'uid-super', ROOT_SUPER_ADMIN_EMAIL);
        const targetEmail = 'multi.admin@example.com';

        await upsertAdminScopedAssignmentInCloud(
          {
            email: targetEmail,
            name: 'Çoklu Kurum Yöneticisi',
            hierarchyTier: 'INSTITUTION_ADMIN',
            adminRole: 'UNIT_SUPERVISOR',
            city: 'Kütahya',
            unitId: UNIT_KUTAHYA_112.id,
            unitCode: UNIT_KUTAHYA_112.unitCode,
            institutionType: UNIT_KUTAHYA_112.institutionType,
            assignedGroupIdx: -1,
            permissions: ['admin.panel.access', 'shift.view', 'shift.edit'],
          },
          null,
          {
            knownUnits: [UNIT_KUTAHYA_112, UNIT_KUTAHYA_GUV, UNIT_BURSA_112],
          }
        );

        await upsertAdminScopedAssignmentInCloud(
          {
            email: targetEmail,
            name: 'Çoklu Kurum Yöneticisi',
            hierarchyTier: 'INSTITUTION_ADMIN',
            adminRole: 'BUREAU_ADMIN',
            city: 'Kütahya',
            unitId: UNIT_KUTAHYA_GUV.id,
            unitCode: UNIT_KUTAHYA_GUV.unitCode,
            institutionType: UNIT_KUTAHYA_GUV.institutionType,
            assignedGroupIdx: -1,
            permissions: ['admin.panel.access', 'leave.view', 'leave.approve_bureau'],
          },
          null,
          {
            knownUnits: [UNIT_KUTAHYA_112, UNIT_KUTAHYA_GUV, UNIT_BURSA_112],
            rejectDuplicateAssignmentId: true,
          }
        );

        const snap = await getDoc(doc(superDb, 'authorizedAdmins', targetEmail));
        assert.equal(snap.exists(), true);
        const updatedDoc = snap.data() as AuthorizedAdminDoc;

        assert.equal(updatedDoc.assignments?.length, 2);
        assert.deepEqual(updatedDoc.assignments?.map((a) => a.unitCode), ['KUT112', 'KUTGUV']);
        assert.notEqual(updatedDoc.assignments?.[0].id, updatedDoc.assignments?.[1].id);

        // Verify cross-unit permissions NEVER merge:
        // Has shift.edit in KUT112, NOT in KUTGUV; has leave.approve_bureau in KUTGUV, NOT in KUT112
        assert.equal(
          canAdminManageUnit(UNIT_KUTAHYA_112, updatedDoc, false, {
            requiredPermission: 'shift.edit',
          }),
          true
        );
        assert.equal(
          canAdminManageUnit(UNIT_KUTAHYA_GUV, updatedDoc, false, {
            requiredPermission: 'shift.edit',
          }),
          false
        );
        assert.equal(
          canAdminManageUnit(UNIT_KUTAHYA_GUV, updatedDoc, false, {
            requiredPermission: 'leave.approve_bureau',
          }),
          true
        );
        assert.equal(
          canAdminManageUnit(UNIT_KUTAHYA_112, updatedDoc, false, {
            requiredPermission: 'leave.approve_bureau',
          }),
          false
        );
      }
    );

    // =========================================================================
    // 3. Max 5 Assignments Limit (6th Assignment Rejected)
    // =========================================================================
    await runScenario(
      'S3-03',
      '5 atama sınırını aşan 6. atama hem servis katmanında hem Firestore kurallarında reddediliyor',
      async () => {
        activateCallerContext(testEnv, 'uid-super', ROOT_SUPER_ADMIN_EMAIL);
        const targetEmail = 'limit5.admin@example.com';

        for (let i = 0; i < 5; i++) {
          const unit = i < UNIT_KUTAHYA_112.numGroups ? UNIT_KUTAHYA_112 : UNIT_BURSA_112;
          await upsertAdminScopedAssignmentInCloud(
            {
              email: targetEmail,
              name: '5 Atama Test',
              hierarchyTier: 'GROUP_ADMIN',
              adminRole: 'GROUP_SUPERVISOR',
              city: unit.city,
              unitId: unit.id,
              unitCode: unit.unitCode,
              institutionType: unit.institutionType,
              assignedGroupIdx: i % UNIT_KUTAHYA_112.numGroups,
              permissions: ['leave.approve_gs', 'shift.view'],
            },
            null,
            {
              knownUnits: [unit],
              rejectDuplicateAssignmentId: true,
            }
          );
        }

        const errMsg = await expectServiceRejection(
          () =>
            upsertAdminScopedAssignmentInCloud(
              {
                email: targetEmail,
                name: '5 Atama Test',
                hierarchyTier: 'INSTITUTION_ADMIN',
                adminRole: 'UNIT_SUPERVISOR',
                city: 'Kütahya',
                unitId: UNIT_KUTAHYA_GUV.id,
                unitCode: UNIT_KUTAHYA_GUV.unitCode,
                institutionType: UNIT_KUTAHYA_GUV.institutionType,
                assignedGroupIdx: -1,
                permissions: ['admin.panel.access', 'shift.view'],
              },
              null,
              {
                knownUnits: [UNIT_KUTAHYA_112, UNIT_KUTAHYA_GUV],
                rejectDuplicateAssignmentId: true,
              }
            ),
          '6th assignment should be rejected'
        );
        assert.match(errMsg, /en fazla 5/i);
      }
    );

    // =========================================================================
    // 4. Duplicate Assignment ID Rejected
    // =========================================================================
    await runScenario(
      'S3-04',
      'Aynı id ile ikinci atama ekleme (rejectDuplicateAssignmentId: true) reddediliyor',
      async () => {
        const superDb = activateCallerContext(testEnv, 'uid-super', ROOT_SUPER_ADMIN_EMAIL);
        const before = (await getDoc(doc(superDb, 'authorizedAdmins', 'multi.admin@example.com'))).data() as AuthorizedAdminDoc;
        const existingId = before.assignments!.find((a) => a.unitCode === 'KUT112')!.id;
        const errMsg = await expectServiceRejection(
          () =>
            upsertAdminScopedAssignmentInCloud(
              {
                email: 'multi.admin@example.com',
                name: 'Çoklu Kurum Yöneticisi',
                assignmentId: existingId,
                hierarchyTier: 'INSTITUTION_ADMIN',
                adminRole: 'UNIT_SUPERVISOR',
                city: 'Kütahya',
                unitId: UNIT_KUTAHYA_112.id,
                unitCode: UNIT_KUTAHYA_112.unitCode,
                institutionType: UNIT_KUTAHYA_112.institutionType,
                assignedGroupIdx: -1,
                permissions: ['admin.panel.access'],
              },
              null,
              {
                knownUnits: [UNIT_KUTAHYA_112],
                rejectDuplicateAssignmentId: true,
              }
            ),
          'Duplicate assignment ID should be rejected'
        );
        assert.match(errMsg, /mükerrer atama/i);
      }
    );

    // =========================================================================
    // 5. Removing Single Assignment Preserves Remaining Assignments
    // =========================================================================
    await runScenario(
      'S3-05',
      'Tek atama silindiğinde (removeAuthorizedAdminFromCloud) yöneticinin diğer atamaları korunuyor',
      async () => {
        const superDb = activateCallerContext(testEnv, 'uid-super', ROOT_SUPER_ADMIN_EMAIL);
        const targetEmail = 'multi.admin@example.com';

        const before = (await getDoc(doc(superDb, 'authorizedAdmins', targetEmail))).data() as AuthorizedAdminDoc;
        const [first, second] = ['KUT112', 'KUTGUV'].map((code) => before.assignments!.find((a) => a.unitCode === code)!);
        await removeAuthorizedAdminFromCloud(targetEmail, null, {
          assignmentId: first.id,
          knownUnits: [UNIT_KUTAHYA_112, UNIT_KUTAHYA_GUV],
        });

        const snap = await getDoc(doc(superDb, 'authorizedAdmins', targetEmail));
        assert.equal(snap.exists(), true);
        const data = snap.data() as AuthorizedAdminDoc;
        assert.equal(data.assignments?.length, 1);
        assert.equal(data.assignments?.[0].id, second.id);
        assert.equal(data.unitCode, 'KUTGUV');
      }
    );

    // =========================================================================
    // 6. SUPER_ADMIN -> PROVINCE_ADMIN Delegation Succeeds
    // =========================================================================
    await runScenario(
      'S3-06',
      'SUPER_ADMIN -> PROVINCE_ADMIN ataması başarılı oluyor',
      async () => {
        const superDb = activateCallerContext(testEnv, 'uid-super', ROOT_SUPER_ADMIN_EMAIL);
        const provinceAdminEmail = 'kutahya.il.admin@example.com';

        await upsertAdminScopedAssignmentInCloud(
          {
            email: provinceAdminEmail,
            name: 'Kütahya İl Yöneticisi',
            hierarchyTier: 'PROVINCE_ADMIN',
            adminRole: 'QUALITY_COORD',
            city: 'Kütahya',
            unitId: '',
            unitCode: '',
            institutionType: 'ALL',
            assignedGroupIdx: -1,
            permissions: [
              'admin.panel.access',
              'admin.view',
              'admin.create',
              'admin.edit',
              'admin.delete',
              'institution.view',
              'institution.edit',
              'group.view',
              'group.create',
              'group.edit',
              'group.delete',
              'personnel.view',
              'personnel.create',
              'personnel.edit',
              'shift.view',
              'shift.edit',
              'leave.view',
              'leave.approve',
              'leave.approve_gs',
              'leave.approve_bureau',
            ],
          },
          null,
          {
            knownUnits: [UNIT_KUTAHYA_112, UNIT_KUTAHYA_GUV, UNIT_BURSA_112],
          }
        );

        // Bind UID so province admin can act as authenticated caller on Firestore Emulator
        await testEnv.withSecurityRulesDisabled(async (ctx) => {
          await setDoc(
            doc(ctx.firestore(), 'authorizedAdmins', provinceAdminEmail),
            { uid: 'uid-prov-kutahya' },
            { merge: true }
          );
        });

        const snap = await getDoc(doc(superDb, 'authorizedAdmins', provinceAdminEmail));
        assert.equal(snap.exists(), true);
        assert.equal((snap.data() as AuthorizedAdminDoc).hierarchyTier, 'PROVINCE_ADMIN');
      }
    );

    // =========================================================================
    // 7. PROVINCE_ADMIN -> INSTITUTION_ADMIN in Own City Succeeds
    // =========================================================================
    await runScenario(
      'S3-07',
      'PROVINCE_ADMIN -> kendi ilinde INSTITUTION_ADMIN ataması başarılı oluyor',
      async () => {
        const provDb = activateCallerContext(
          testEnv,
          'uid-prov-kutahya',
          'kutahya.il.admin@example.com'
        );
        const instAdminEmail = 'kutahya.kurum.admin@example.com';

        await addAuthorizedAdminToCloud(
          {
            email: instAdminEmail,
            name: 'Kütahya 112 Kurum Yöneticisi',
            institutionType: 'CAGRI_ALICI',
            unitCode: 'KUT112',
            unitId: UNIT_KUTAHYA_112.id,
            city: 'Kütahya',
            adminRole: 'UNIT_SUPERVISOR',
            hierarchyTier: 'INSTITUTION_ADMIN',
            permissions: [
              'admin.panel.access',
              'admin.view',
              'admin.create',
              'group.view',
              'group.create',
              'group.edit',
              'group.delete',
              'personnel.view',
              'personnel.edit',
              'shift.view',
              'shift.edit',
              'leave.view',
              'leave.approve_gs',
              'leave.approve_bureau',
            ],
          },
          null,
          {
            knownUnits: [UNIT_KUTAHYA_112, UNIT_KUTAHYA_GUV, UNIT_BURSA_112],
          }
        );

        const snap = await getDoc(doc(provDb, 'authorizedAdmins', instAdminEmail));
        assert.equal(snap.exists(), true);
        const created = snap.data() as AuthorizedAdminDoc;
        assert.equal(created.hierarchyTier, 'INSTITUTION_ADMIN');
        assert.equal(created.city, 'Kütahya');
        assert.equal(created.unitCode, 'KUT112');

        await testEnv.withSecurityRulesDisabled(async (ctx) => {
          await setDoc(
            doc(ctx.firestore(), 'authorizedAdmins', instAdminEmail),
            { uid: 'uid-inst-kut112' },
            { merge: true }
          );
        });
      }
    );

    // =========================================================================
    // 8. PROVINCE_ADMIN -> Admin in Another City Rejected
    // =========================================================================
    await runScenario(
      'S3-08',
      'PROVINCE_ADMIN -> başka ilde (Bursa) yönetici ataması reddediliyor',
      async () => {
        activateCallerContext(testEnv, 'uid-prov-kutahya', 'kutahya.il.admin@example.com');

        const errMsg = await expectServiceRejection(
          () =>
            addAuthorizedAdminToCloud(
              {
                email: 'bursa.illegal.admin@example.com',
                name: 'Bursa Yetkisiz Atama',
                institutionType: 'CAGRI_ALICI',
                unitCode: 'BRS112',
                unitId: UNIT_BURSA_112.id,
                city: 'Bursa',
                adminRole: 'UNIT_SUPERVISOR',
                hierarchyTier: 'INSTITUTION_ADMIN',
                permissions: ['admin.panel.access', 'shift.view'],
              },
              null,
              {
                knownUnits: [UNIT_KUTAHYA_112, UNIT_BURSA_112],
              }
            ),
          'Province admin of Kütahya cannot assign admin in Bursa'
        );
        assert.ok(errMsg.length > 0);
      }
    );

    // =========================================================================
    // 9. INSTITUTION_ADMIN -> GROUP_ADMIN in Own Institution Succeeds
    // =========================================================================
    await runScenario(
      'S3-09',
      'INSTITUTION_ADMIN -> kendi kurumunda GROUP_ADMIN ataması başarılı oluyor',
      async () => {
        const instDb = activateCallerContext(
          testEnv,
          'uid-inst-kut112',
          'kutahya.kurum.admin@example.com'
        );
        const groupAdminEmail = 'kutahya.grup1.gs@example.com';

        await addAuthorizedAdminToCloud(
          {
            email: groupAdminEmail,
            name: 'Ahmet Yılmaz',
            institutionType: 'CAGRI_ALICI',
            unitCode: 'KUT112',
            unitId: UNIT_KUTAHYA_112.id,
            city: 'Kütahya',
            adminRole: 'GROUP_SUPERVISOR',
            hierarchyTier: 'GROUP_ADMIN',
            assignedGroupIdx: 0,
            permissions: [
              'leave.approve_gs',
              'leave.view',
              'shift.view',
              'group.edit',
              'personnel.edit',
            ],
          },
          null,
          {
            knownUnits: [UNIT_KUTAHYA_112],
          }
        );

        const snap = await getDoc(doc(instDb, 'authorizedAdmins', groupAdminEmail));
        assert.equal(snap.exists(), true);
        const created = snap.data() as AuthorizedAdminDoc;
        assert.equal(created.hierarchyTier, 'GROUP_ADMIN');
        assert.equal(created.assignedGroupIdx, 0);

        await testEnv.withSecurityRulesDisabled(async (ctx) => {
          await setDoc(
            doc(ctx.firestore(), 'authorizedAdmins', groupAdminEmail),
            { uid: 'uid-group0-kut112' },
            { merge: true }
          );
        });
      }
    );

    // =========================================================================
    // 10. GROUP_ADMIN -> Subordinate Admin Delegation Rejected
    // =========================================================================
    await runScenario(
      'S3-10',
      'GROUP_ADMIN -> yönetici ataması kesin olarak reddediliyor',
      async () => {
        activateCallerContext(testEnv, 'uid-group0-kut112', 'kutahya.grup1.gs@example.com');

        const errMsg = await expectServiceRejection(
          () =>
            addAuthorizedAdminToCloud(
              {
                email: 'illegal.sub.gs@example.com',
                name: 'Yetkisiz Alt GS',
                institutionType: 'CAGRI_ALICI',
                unitCode: 'KUT112',
                unitId: UNIT_KUTAHYA_112.id,
                city: 'Kütahya',
                adminRole: 'GROUP_SUPERVISOR',
                hierarchyTier: 'GROUP_ADMIN',
                assignedGroupIdx: 0,
                permissions: ['leave.approve_gs'],
              },
              null,
              {
                knownUnits: [UNIT_KUTAHYA_112],
              }
            ),
          'GROUP_ADMIN cannot delegate any admin'
        );
        // Kural, grup sorumlusuna hedef kaydı okutmaz bile; hizmet de aynı kapıda durur.
        assert.match(errMsg, /Grup Yöneticisi|yetkiniz bulunmuyor|değiştirilemez/i);
        const root = activateCallerContext(testEnv, 'uid-super', ROOT_SUPER_ADMIN_EMAIL);
        assert.equal((await getDoc(doc(root, 'authorizedAdmins', 'illegal.sub.gs@example.com'))).exists(), false);
      }
    );

    // =========================================================================
    // 11. Delegating Unheld Permission Rejected
    // =========================================================================
    await runScenario(
      'S3-11',
      'Kendisinde olmayan permission (leave.approve_director) devretmeye çalışan yönetici reddediliyor',
      async () => {
        // Kütahya Province Admin does NOT hold leave.approve_director
        activateCallerContext(testEnv, 'uid-prov-kutahya', 'kutahya.il.admin@example.com');

        const errMsg = await expectServiceRejection(
          () =>
            addAuthorizedAdminToCloud(
              {
                email: 'escalated.director@example.com',
                name: 'Yetki Yükseltme Denemesi',
                institutionType: 'CAGRI_ALICI',
                unitCode: 'KUT112',
                unitId: UNIT_KUTAHYA_112.id,
                city: 'Kütahya',
                adminRole: 'DIRECTOR',
                hierarchyTier: 'INSTITUTION_ADMIN',
                permissions: ['admin.panel.access', 'leave.approve_director'],
              },
              null,
              {
                knownUnits: [UNIT_KUTAHYA_112],
              }
            ),
          'Cannot delegate leave.approve_director when caller does not possess it'
        );
        assert.match(
          errMsg,
          /Kendinizde bulunmayan yetkileri devredemezsiniz|leave\.approve_director/i
        );
      }
    );

    // =========================================================================
    // 12. GROUP_ADMIN Group Isolation & Institution Group Operations
    // =========================================================================
    await runScenario(
      'S3-12',
      'GROUP_ADMIN kendi grubunu (Grup 0) düzenleyebiliyor, başka grubu (Grup 1) veya grup sayısını (numGroups) düzenleyemiyor',
      async () => {
        const gsDb = activateCallerContext(
          testEnv,
          'uid-group0-kut112',
          'kutahya.grup1.gs@example.com'
        );
        const gsSnap = await getDoc(doc(gsDb, 'authorizedAdmins', 'kutahya.grup1.gs@example.com'));
        const gsDoc = gsSnap.data() as AuthorizedAdminDoc;

        // 1) Pure validation check: Group 0 allowed, Group 1 denied
        const ownGroupCheck = validateUnitGroupOperation({
          user: {
            uid: 'uid-group0-kut112',
            email: 'kutahya.grup1.gs@example.com',
            emailVerified: true,
          },
          adminDoc: gsDoc,
          unit: UNIT_KUTAHYA_112,
          action: 'update_members',
          targetGroupIdx: 0,
        });
        assert.equal(ownGroupCheck.allowed, true);

        const otherGroupCheck = validateUnitGroupOperation({
          user: {
            uid: 'uid-group0-kut112',
            email: 'kutahya.grup1.gs@example.com',
            emailVerified: true,
          },
          adminDoc: gsDoc,
          unit: UNIT_KUTAHYA_112,
          action: 'update_members',
          targetGroupIdx: 1,
        });
        assert.equal(otherGroupCheck.allowed, false);

        // 2) Cloud transaction check: GROUP_ADMIN editing Group 0 succeeds
        const updatedUnitAfterGroup0 = await manageUnitShiftGroupInCloud({
          unit: UNIT_KUTAHYA_112,
          operation: 'edit',
          targetGroupIdx: 0,
          groupMembers: 'Ahmet Yılmaz, Mehmet Kaya, Yeni Personel',
        });
        assert.equal(
          updatedUnitAfterGroup0.groupMembers[0],
          'Ahmet Yılmaz, Mehmet Kaya, Yeni Personel'
        );
        // Other groups remain untouched
        assert.equal(updatedUnitAfterGroup0.groupMembers[1], UNIT_KUTAHYA_112.groupMembers[1]);

        // 3) Cloud transaction check: GROUP_ADMIN editing Group 1 fails
        await expectServiceRejection(
          () =>
            manageUnitShiftGroupInCloud({
              unit: updatedUnitAfterGroup0,
              operation: 'edit',
              targetGroupIdx: 1,
              groupMembers: 'Yetkisiz Müdahale',
            }),
          'GROUP_ADMIN must not edit Group 1'
        );

        // 4) Cloud transaction check: GROUP_ADMIN adding or deleting a group fails
        await expectServiceRejection(
          () =>
            manageUnitShiftGroupInCloud({
              unit: updatedUnitAfterGroup0,
              operation: 'create',
              groupName: '5. Grup',
            }),
          'GROUP_ADMIN must not create new groups'
        );

        // 5) updateUnitRosterStructureInCloud: GROUP_ADMIN modifying Group 1 fails
        const modifiedGroup1 = [...updatedUnitAfterGroup0.groupMembers];
        modifiedGroup1[1] = 'Değiştirilen 2. Grup';
        await expectServiceRejection(
          () =>
            updateUnitRosterStructureInCloud({
              unit: updatedUnitAfterGroup0,
              groupNames: updatedUnitAfterGroup0.groupNames,
              groupMembers: modifiedGroup1,
            }),
          'GROUP_ADMIN must not modify Group 1 via updateUnitRosterStructureInCloud'
        );
      }
    );

    // =========================================================================
    // 13. Step-by-Step Leave Approval Workflow (GS -> Bureau -> Director -> APPROVED)
    // =========================================================================
    await runScenario(
      'S3-13',
      'İzin talebi aşama aşama doğru yetkilerle (PENDING_GS -> PENDING_BUREAU -> PENDING_DIRECTOR -> APPROVED) onaylanabiliyor',
      async () => {
        // Seed a Director with explicit leave.approve_director for KUT112
        activateCallerContext(testEnv, 'uid-super', ROOT_SUPER_ADMIN_EMAIL);
        const directorEmail = 'kutahya.director@example.com';
        await addAuthorizedAdminToCloud(
          {
            email: directorEmail,
            name: 'Birim Müdürü Test',
            institutionType: 'CAGRI_ALICI',
            unitCode: 'KUT112',
            unitId: UNIT_KUTAHYA_112.id,
            city: 'Kütahya',
            adminRole: 'DIRECTOR',
            hierarchyTier: 'INSTITUTION_ADMIN',
            permissions: getConservativeLegacyPermissionsForRole('DIRECTOR'),
          },
          null,
          {
            knownUnits: [UNIT_KUTAHYA_112],
          }
        );
        await testEnv.withSecurityRulesDisabled(async (ctx) => {
          await setDoc(
            doc(ctx.firestore(), 'authorizedAdmins', directorEmail),
            { uid: 'uid-director-kut112' },
            { merge: true }
          );
        });

        // Seed a PENDING_GS leave request for Mehmet Kaya (Group 0) under /units/{unitId}/leaveRequests/{reqId}
        const leaveReq: UnitLeaveRequestDoc = {
          id: 'req_leave_step_by_step',
          unitId: UNIT_KUTAHYA_112.id,
          startDate: '2026-05-10',
          endDate: '2026-05-11',
          type: 'İzin / Rapor',
          personName: 'Mehmet Kaya',
          groupIdx: 0,
          swapWithPerson: '',
          swapTargetDate: '',
          swapShiftType: 'GUNDUZ',
          desc: 'Yıllık izin talebi',
          status: 'PENDING_GS',
          requesterUid: 'uid-mehmet-kaya',
          approvals: {},
        };
        await testEnv.withSecurityRulesDisabled(async (ctx) => {
          await setDoc(
            doc(ctx.firestore(), 'units', UNIT_KUTAHYA_112.id, 'leaveRequests', leaveReq.id),
            leaveReq
          );
        });

        // Stage 1 (PENDING_GS): Group 0 GS (kutahya.grup1.gs@example.com) approves
        const gsDb = activateCallerContext(
          testEnv,
          'uid-group0-kut112',
          'kutahya.grup1.gs@example.com'
        );
        const gsAdminSnap = await getDoc(
          doc(gsDb, 'authorizedAdmins', 'kutahya.grup1.gs@example.com')
        );
        const gsAdminDoc = gsAdminSnap.data() as AuthorizedAdminDoc;

        const gsStageCheck = canUserSignCurrentStage({
          req: leaveReq,
          workerName: 'Ahmet Yılmaz',
          myAdminDoc: gsAdminDoc,
          isAuthorizedAdmin: true,
          isAdminPortal: false,
          unit: UNIT_KUTAHYA_112,
        });
        assert.equal(gsStageCheck.canSign, true);
        assert.equal(gsStageCheck.personalNextStatus, 'PENDING_BUREAU');

        const afterGs = await advanceUnitLeaveRequestStageInCloud({
          reqDoc: leaveReq,
          unit: UNIT_KUTAHYA_112,
          signerName: 'Ahmet Yılmaz',
          isAdminPortal: false,
        });
        assert.equal(afterGs.nextStatus, 'PENDING_BUREAU');

        // Stage 2 (PENDING_BUREAU): Institution Admin with leave.approve_bureau approves
        const instDb = activateCallerContext(
          testEnv,
          'uid-inst-kut112',
          'kutahya.kurum.admin@example.com'
        );
        const instSnap = await getDoc(
          doc(instDb, 'authorizedAdmins', 'kutahya.kurum.admin@example.com')
        );
        const instAdminDoc = instSnap.data() as AuthorizedAdminDoc;
        const reqAtBureauSnap = await getDoc(
          doc(instDb, 'units', UNIT_KUTAHYA_112.id, 'leaveRequests', leaveReq.id)
        );
        const reqAtBureau = {
          ...(reqAtBureauSnap.data() as UnitLeaveRequestDoc),
          id: leaveReq.id,
        };

        const bureauStageCheck = canUserSignCurrentStage({
          req: reqAtBureau,
          workerName: instAdminDoc.name,
          myAdminDoc: instAdminDoc,
          isAuthorizedAdmin: true,
          isAdminPortal: true,
          unit: UNIT_KUTAHYA_112,
        });
        assert.equal(bureauStageCheck.canSign, true);
        assert.equal(bureauStageCheck.personalNextStatus, 'PENDING_DIRECTOR');

        const afterBureau = await advanceUnitLeaveRequestStageInCloud({
          reqDoc: reqAtBureau,
          unit: UNIT_KUTAHYA_112,
          signerName: instAdminDoc.name,
          isAdminPortal: true,
        });
        assert.equal(afterBureau.nextStatus, 'PENDING_DIRECTOR');

        // Stage 3 (PENDING_DIRECTOR): Director with leave.approve_director gives final approval
        const dirDb = activateCallerContext(testEnv, 'uid-director-kut112', directorEmail);
        const dirSnap = await getDoc(doc(dirDb, 'authorizedAdmins', directorEmail));
        const dirAdminDoc = dirSnap.data() as AuthorizedAdminDoc;
        const reqAtDirectorSnap = await getDoc(
          doc(dirDb, 'units', UNIT_KUTAHYA_112.id, 'leaveRequests', leaveReq.id)
        );
        const reqAtDirector = {
          ...(reqAtDirectorSnap.data() as UnitLeaveRequestDoc),
          id: leaveReq.id,
        };

        const directorStageCheck = canUserSignCurrentStage({
          req: reqAtDirector,
          workerName: dirAdminDoc.name,
          myAdminDoc: dirAdminDoc,
          isAuthorizedAdmin: true,
          isAdminPortal: true,
          unit: UNIT_KUTAHYA_112,
        });
        assert.equal(directorStageCheck.canSign, true);
        assert.equal(directorStageCheck.personalNextStatus, 'APPROVED');

        const afterDirector = await advanceUnitLeaveRequestStageInCloud({
          reqDoc: reqAtDirector,
          unit: UNIT_KUTAHYA_112,
          signerName: dirAdminDoc.name,
          isAdminPortal: true,
        });
        assert.equal(afterDirector.nextStatus, 'APPROVED');
      }
    );

    // =========================================================================
    // 14. PROVINCE_ADMIN Without leave.approve_director Cannot Final-Approve
    // =========================================================================
    await runScenario(
      'S3-14',
      'leave.approve_director yetkisi olmayan PROVINCE_ADMIN son onay (PENDING_DIRECTOR -> APPROVED) yapamıyor',
      async () => {
        const provLeaveReq: UnitLeaveRequestDoc = {
          id: 'req_prov_director_block',
          unitId: UNIT_KUTAHYA_112.id,
          startDate: '2026-06-01',
          endDate: '2026-06-02',
          type: 'İzin / Rapor',
          personName: 'Mehmet Kaya',
          groupIdx: 0,
          swapWithPerson: '',
          swapTargetDate: '',
          swapShiftType: 'GUNDUZ',
          desc: 'İl yöneticisi son onay engeli testi',
          status: 'PENDING_DIRECTOR',
          requesterUid: 'uid-mehmet-kaya',
          approvals: {
            gs: {
              signedBy: 'Ahmet Yılmaz',
              signerUid: 'uid-group0-kut112',
              roleLabel: 'Grup Sorumlusu (GS)',
              signedAtIso: new Date().toISOString(),
              verificationCode: 'V112-TEST-GS',
              approved: true,
            },
            quality: {
              signedBy: 'Kütahya 112 Kurum Yöneticisi',
              signerUid: 'uid-inst-kut112',
              roleLabel: 'Kalite Koordinasyon Personeli',
              signedAtIso: new Date().toISOString(),
              verificationCode: 'V112-TEST-BUR',
              approved: true,
            },
          },
        };

        await testEnv.withSecurityRulesDisabled(async (ctx) => {
          await setDoc(
            doc(ctx.firestore(), 'units', UNIT_KUTAHYA_112.id, 'leaveRequests', provLeaveReq.id),
            provLeaveReq
          );
        });

        const provDb = activateCallerContext(
          testEnv,
          'uid-prov-kutahya',
          'kutahya.il.admin@example.com'
        );
        const provSnap = await getDoc(
          doc(provDb, 'authorizedAdmins', 'kutahya.il.admin@example.com')
        );
        const provAdminDoc = provSnap.data() as AuthorizedAdminDoc;

        // UI / workflow check must return canSign: false
        const wfPerm = canUserSignCurrentStage({
          req: provLeaveReq,
          workerName: provAdminDoc.name,
          myAdminDoc: provAdminDoc,
          isAuthorizedAdmin: true,
          isAdminPortal: true,
          unit: UNIT_KUTAHYA_112,
        });
        assert.equal(wfPerm.canSign, false);

        // Service call advanceUnitLeaveRequestStageInCloud must reject
        const errMsg1 = await expectServiceRejection(
          () =>
            advanceUnitLeaveRequestStageInCloud({
              reqDoc: provLeaveReq,
              unit: UNIT_KUTAHYA_112,
              signerName: provAdminDoc.name,
              isAdminPortal: true,
            }),
          'PROVINCE_ADMIN without leave.approve_director must not advance PENDING_DIRECTOR'
        );
        assert.match(errMsg1, /leave\.approve_director|son onayı/i);

        // Direct approveUnitLeaveRequestInCloud must also reject
        const errMsg2 = await expectServiceRejection(
          () =>
            approveUnitLeaveRequestInCloud(provLeaveReq, provAdminDoc.name, undefined, {
              unit: UNIT_KUTAHYA_112,
              myAdminDoc: provAdminDoc,
            }),
          'PROVINCE_ADMIN without leave.approve_director must not direct-approve'
        );
        assert.match(errMsg2, /leave\.approve_director|son onayı/i);
      }
    );

    // =========================================================================
    // 15. Already Approved Request Cannot Be Re-Approved
    // =========================================================================
    await runScenario(
      'S3-15',
      'Zaten APPROVED (onaylanmış) olan veya aynı aşaması onaylanmış talep tekrar onaylanamıyor',
      async () => {
        const dirDb = activateCallerContext(
          testEnv,
          'uid-director-kut112',
          'kutahya.director@example.com'
        );
        const dirSnap = await getDoc(doc(dirDb, 'authorizedAdmins', 'kutahya.director@example.com'));
        const dirAdminDoc = dirSnap.data() as AuthorizedAdminDoc;
        const approvedReqSnap = await getDoc(
          doc(dirDb, 'units', UNIT_KUTAHYA_112.id, 'leaveRequests', 'req_leave_step_by_step')
        );
        const approvedReq = {
          ...(approvedReqSnap.data() as UnitLeaveRequestDoc),
          id: 'req_leave_step_by_step',
        };
        assert.equal(approvedReq.status, 'APPROVED');

        // 1) canUserSignCurrentStage returns canSign: false on APPROVED request
        const stageCheck = canUserSignCurrentStage({
          req: approvedReq,
          workerName: dirAdminDoc.name,
          myAdminDoc: dirAdminDoc,
          isAuthorizedAdmin: true,
          isAdminPortal: true,
          unit: UNIT_KUTAHYA_112,
        });
        assert.equal(stageCheck.canSign, false);

        // 2) advanceUnitLeaveRequestStageInCloud rejects even if caller passes a stale PENDING_DIRECTOR copy
        const stalePendingCopy: UnitLeaveRequestDoc = {
          ...approvedReq,
          status: 'PENDING_DIRECTOR',
          approvals: {
            ...approvedReq.approvals,
            director: undefined,
          },
        };
        const errMsg1 = await expectServiceRejection(
          () =>
            advanceUnitLeaveRequestStageInCloud({
              reqDoc: stalePendingCopy,
              unit: UNIT_KUTAHYA_112,
              signerName: dirAdminDoc.name,
              isAdminPortal: true,
            }),
          'Re-approving an already APPROVED request must fail in transaction'
        );
        assert.match(errMsg1, /sonuçlandırılmış|onaylanmış/i);

        // 3) approveUnitLeaveRequestInCloud also rejects re-approval
        const errMsg2 = await expectServiceRejection(
          () =>
            approveUnitLeaveRequestInCloud(approvedReq, dirAdminDoc.name, undefined, {
              unit: UNIT_KUTAHYA_112,
              myAdminDoc: dirAdminDoc,
            }),
          'Direct re-approval of APPROVED request must fail'
        );
        assert.match(errMsg2, /sonuçlandırılmış|onaylanmış/i);
      }
    );

    // =========================================================================
    // 16. Express Server API Authorization (401 / 403 / 200)
    // =========================================================================
    await runScenario(
      'S3-16',
      'Express Server API yetki kontrolleri (/api/admin/verify-permission) 401, 403 ve 200 senaryolarıyla doğrulandı',
      async () => {
        const { app, setServerAdminTestOverrides } = await import('../server');

        setServerAdminTestOverrides({
          firestoreProjectId: PROJECT_ID,
          verifyIdToken: async (token: string) => {
            if (token === 'valid_token_kutahya_inst_admin_1234567890') {
              return {
                uid: 'uid-inst-kut112',
                email: 'kutahya.kurum.admin@example.com',
                emailVerified: true,
                rawToken: token,
              };
            }
            if (token === 'valid_token_regular_personnel_1234567890') {
              return {
                uid: 'uid-mehmet-kaya',
                email: 'mehmet.kaya.personel@example.com',
                emailVerified: true,
                rawToken: token,
              };
            }
            return null;
          },
          fetchAdminDoc: async (email: string) => {
            let result: AuthorizedAdminDoc | null = null;
            await testEnv.withSecurityRulesDisabled(async (ctx) => {
              const snap = await getDoc(
                doc(ctx.firestore(), 'authorizedAdmins', email.toLowerCase())
              );
              result = snap.exists() ? (snap.data() as AuthorizedAdminDoc) : null;
            });
            return result;
          },
          fetchUnitDoc: async (unitId: string) => {
            let result: InstitutionUnitDoc | null = null;
            await testEnv.withSecurityRulesDisabled(async (ctx) => {
              const snap = await getDoc(doc(ctx.firestore(), 'units', unitId));
              result = snap.exists()
                ? ({ ...(snap.data() as InstitutionUnitDoc), id: snap.id } as InstitutionUnitDoc)
                : null;
            });
            return result;
          },
        });

        const server = http.createServer(app);
        await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
        const addr = server.address();
        const portNum = typeof addr === 'object' && addr ? addr.port : 0;
        const baseUrl = `http://127.0.0.1:${portNum}`;

        try {
          // Case A: Missing token -> 401
          const res401Missing = await fetch(`${baseUrl}/api/admin/verify-permission`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'X-Requested-With': 'Vardiya112Client',
            },
            body: JSON.stringify({
              permission: 'shift.edit',
              unitId: UNIT_KUTAHYA_112.id,
            }),
          });
          assert.equal(res401Missing.status, 401);

          // Case B: Invalid token -> 401
          const res401Invalid = await fetch(`${baseUrl}/api/admin/verify-permission`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'X-Requested-With': 'Vardiya112Client',
              Authorization: 'Bearer invalid_forged_jwt_token_value_1234567890',
            },
            body: JSON.stringify({
              permission: 'shift.edit',
              unitId: UNIT_KUTAHYA_112.id,
            }),
          });
          assert.equal(res401Invalid.status, 401);

          // Case C: Authenticated non-admin personnel -> 403
          const res403NonAdmin = await fetch(`${baseUrl}/api/admin/verify-permission`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'X-Requested-With': 'Vardiya112Client',
              Authorization: 'Bearer valid_token_regular_personnel_1234567890',
            },
            body: JSON.stringify({
              permission: 'shift.edit',
              unitId: UNIT_KUTAHYA_112.id,
            }),
          });
          assert.equal(res403NonAdmin.status, 403);

          // Case D: Authenticated KUT112 Institution Admin requesting out-of-scope unit (BRS112) -> 403
          const res403WrongScope = await fetch(`${baseUrl}/api/admin/verify-permission`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'X-Requested-With': 'Vardiya112Client',
              Authorization: 'Bearer valid_token_kutahya_inst_admin_1234567890',
            },
            body: JSON.stringify({
              permission: 'shift.edit',
              unitId: UNIT_BURSA_112.id,
            }),
          });
          assert.equal(res403WrongScope.status, 403);

          // Case E: Authenticated KUT112 Institution Admin requesting unheld permission (leave.approve_director) -> 403
          const res403UnheldPerm = await fetch(`${baseUrl}/api/admin/verify-permission`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'X-Requested-With': 'Vardiya112Client',
              Authorization: 'Bearer valid_token_kutahya_inst_admin_1234567890',
            },
            body: JSON.stringify({
              permission: 'leave.approve_director',
              unitId: UNIT_KUTAHYA_112.id,
            }),
          });
          assert.equal(res403UnheldPerm.status, 403);

          // Case F: Authenticated KUT112 Institution Admin requesting valid held permission (shift.edit on KUT112) -> 200
          const res200Authorized = await fetch(`${baseUrl}/api/admin/verify-permission`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'X-Requested-With': 'Vardiya112Client',
              Authorization: 'Bearer valid_token_kutahya_inst_admin_1234567890',
            },
            body: JSON.stringify({
              permission: 'shift.edit',
              unitId: UNIT_KUTAHYA_112.id,
            }),
          });
          assert.equal(res200Authorized.status, 200);
          const json200 = (await res200Authorized.json()) as {
            allowed: boolean;
            effectiveTier: string;
          };
          assert.equal(json200.allowed, true);
          assert.equal(json200.effectiveTier, 'INSTITUTION_ADMIN');
        } finally {
          setServerAdminTestOverrides(null);
          await new Promise<void>((resolve) => server.close(() => resolve()));
        }
      }
    );
  } finally {
    setServiceRuntimeTestContext(null);
    await testEnv.cleanup();
  }

  const passedCount = results.filter((r) => r.passed).length;
  const failedCount = results.filter((r) => !r.passed).length;
  console.log(`\n=============================================================`);
  console.log(`STAGE 3 SERVICE, APPROVAL & SERVER TESTS: ${passedCount}/${results.length} PASSED`);
  console.log(`=============================================================`);

  if (failedCount > 0) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error('Fatal error in Stage 3 test runner:', err);
  process.exit(1);
});
