import * as assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as path from 'node:path';
import {
  initializeTestEnvironment,
  RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  collection, query, where, getDocs, writeBatch,
  deleteDoc,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
} from 'firebase/firestore';
import { ALL_VALID_PERMISSION_KEYS } from '../src/utils/adminPermissions';

const SUPER_ADMIN_EMAIL = 'superadmin@vardiya112.test';

// 30 valid permission keys covering all core modules + special delegation/approval permissions
const VALID_30_PERMS: string[] = [
  'personnel.view', 'personnel.create', 'personnel.edit', 'personnel.delete', 'personnel.approve', 'personnel.export',
  'shift.view', 'shift.create', 'shift.edit', 'shift.delete', 'shift.approve', 'shift.export',
  'leave.view', 'leave.create', 'leave.edit', 'leave.delete', 'leave.approve', 'leave.export',
  'report.view', 'report.create', 'report.edit', 'report.delete', 'report.approve', 'report.export',
  'admin.panel.access', 'admin.view', 'admin.create', 'admin.edit', 'leave.approve_gs', 'leave.approve_bureau',
];

const ALL_52_PERMS: string[] = Array.from(ALL_VALID_PERMISSION_KEYS);

function makeAssignment(params: {
  idx: number;
  tier: 'PROVINCE_ADMIN' | 'INSTITUTION_ADMIN' | 'GROUP_ADMIN';
  city: string;
  unitCode: string;
  unitId?: string;
  institutionType?: string;
  groupIdx?: number;
  permissions: string[];
  assignedByEmail: string;
  adminRole?: string;
}): Record<string, unknown> {
  return {
    id: `assign_${params.tier.toLowerCase()}_${params.idx}`,
    tier: params.tier,
    adminRole:
      params.adminRole ||
      (params.tier === 'GROUP_ADMIN' ? 'GROUP_SUPERVISOR' : 'ADMIN'),
    city: params.city,
    unitId: params.unitId ?? `unit-${params.unitCode.toLowerCase()}-${params.idx}`,
    unitCode: params.unitCode,
    institutionType: params.institutionType ?? 'CAGRI_ALICI',
    groupIdx: params.tier === 'GROUP_ADMIN' ? (params.groupIdx ?? 0) : -1,
    permissions: params.permissions,
    assignedByEmail: params.assignedByEmail,
  };
}

interface ScenarioResult {
  id: string;
  title: string;
  expected: 'ALLOW' | 'DENY';
  actual: 'ALLOW' | 'DENY' | 'ERR1000';
  passed: boolean;
  err1000: boolean;
  detail?: string;
}

async function runStage63Tests(): Promise<void> {
  assert.equal(VALID_30_PERMS.length, 30, 'VALID_30_PERMS must contain exactly 30 valid keys');
  assert.equal(ALL_52_PERMS.length, 52, 'ALL_52_PERMS must contain all 52 canonical keys');

  const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
  const rulesContent = fs.readFileSync(rulesPath, 'utf8');

  const testEnv: RulesTestEnvironment = await initializeTestEnvironment({
    projectId: 'demo-admin-' + process.pid,
    firestore: {
      rules: rulesContent,
      host: '127.0.0.1',
      port: 8080,
    },
  });

  await testEnv.clearFirestore();

  // Seed baseline hierarchical admin fixtures using admin bypass
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, 'admins', SUPER_ADMIN_EMAIL.toLowerCase()), { email: SUPER_ADMIN_EMAIL });
    const now = Timestamp.now();

    // 1. PROVINCE_ADMIN for Kütahya (holds 30 valid perms including admin.create)
    await setDoc(doc(db, 'authorizedAdmins', 'il.kutahya@saglik.gov.tr'), {
      email: 'il.kutahya@saglik.gov.tr',
      name: 'Kütahya İl Yöneticisi',
      institutionType: 'ALL',
      unitCode: '',
      adminRole: 'ADMIN',
      assignedGroupIdx: -1,
      hierarchyTier: 'PROVINCE_ADMIN',
      city: 'Kütahya',
      permissions: [...VALID_30_PERMS, 'admin.delete'],
      assignments: [
        makeAssignment({
          idx: 0,
          tier: 'PROVINCE_ADMIN',
          city: 'Kütahya',
          unitCode: '',
          unitId: '',
          institutionType: 'ALL',
          permissions: [...VALID_30_PERMS, 'admin.delete'],
          assignedByEmail: SUPER_ADMIN_EMAIL,
        }),
      ],
      addedByEmail: SUPER_ADMIN_EMAIL,
      createdAt: now,
      updatedAt: now,
    });

    // 2. INSTITUTION_ADMIN for KTH112 (holds 30 valid perms including admin.create & leave.approve_gs)
    await setDoc(doc(db, 'authorizedAdmins', 'kurum.kth112@saglik.gov.tr'), {
      email: 'kurum.kth112@saglik.gov.tr',
      name: 'Kütahya 112 Kurum Yöneticisi',
      institutionType: 'CAGRI_ALICI',
      unitCode: 'KTH112',
      adminRole: 'UNIT_SUPERVISOR',
      assignedGroupIdx: -1,
      hierarchyTier: 'INSTITUTION_ADMIN',
      city: 'Kütahya',
      permissions: VALID_30_PERMS,
      assignments: [
        makeAssignment({
          idx: 0,
          tier: 'INSTITUTION_ADMIN',
          city: 'Kütahya',
          unitCode: 'KTH112',
          adminRole: 'UNIT_SUPERVISOR',
          permissions: VALID_30_PERMS,
          assignedByEmail: 'il.kutahya@saglik.gov.tr',
        }),
      ],
      addedByEmail: 'il.kutahya@saglik.gov.tr',
      createdAt: now,
      updatedAt: now,
    });

    // 3. GROUP_ADMIN for KTH112 Group 0
    await setDoc(doc(db, 'authorizedAdmins', 'grup0.kth112@saglik.gov.tr'), {
      email: 'grup0.kth112@saglik.gov.tr',
      name: '1. Grup Sorumlusu',
      institutionType: 'CAGRI_ALICI',
      unitCode: 'KTH112',
      adminRole: 'GROUP_SUPERVISOR',
      assignedGroupIdx: 0,
      hierarchyTier: 'GROUP_ADMIN',
      city: 'Kütahya',
      permissions: ['leave.view', 'leave.approve_gs', 'shift.view'],
      assignments: [
        makeAssignment({
          idx: 0,
          tier: 'GROUP_ADMIN',
          city: 'Kütahya',
          unitCode: 'KTH112',
          groupIdx: 0,
          permissions: ['leave.view', 'leave.approve_gs', 'shift.view'],
          assignedByEmail: 'kurum.kth112@saglik.gov.tr',
        }),
      ],
      addedByEmail: 'kurum.kth112@saglik.gov.tr',
      createdAt: now,
      updatedAt: now,
    });

    // 4. Legacy ambiguous admin (no city, no unitCode) — must remain denied by default
    await setDoc(doc(db, 'authorizedAdmins', 'eski.belirsiz@saglik.gov.tr'), {
      email: 'eski.belirsiz@saglik.gov.tr',
      name: 'Eski Belirsiz Müdür',
      institutionType: 'ALL',
      unitCode: '',
      adminRole: 'DIRECTOR',
      assignedGroupIdx: -1,
      addedByEmail: SUPER_ADMIN_EMAIL,
      createdAt: now,
      updatedAt: now,
    });
  });

  const superDb = testEnv
    .authenticatedContext('uid-super', { email: SUPER_ADMIN_EMAIL, email_verified: true })
    .firestore();
  const provDb = testEnv
    .authenticatedContext('uid-prov', { email: 'il.kutahya@saglik.gov.tr', email_verified: true })
    .firestore();
  const instDb = testEnv
    .authenticatedContext('uid-inst', { email: 'kurum.kth112@saglik.gov.tr', email_verified: true })
    .firestore();
  const grpDb = testEnv
    .authenticatedContext('uid-grp', { email: 'grup0.kth112@saglik.gov.tr', email_verified: true })
    .firestore();
  const personnelDb = testEnv
    .authenticatedContext('uid-pers', { email: 'personel@saglik.gov.tr', email_verified: true })
    .firestore();
  const legacyAmbiguousDb = testEnv
    .authenticatedContext('uid-legacy', { email: 'eski.belirsiz@saglik.gov.tr', email_verified: true })
    .firestore();

  const results: ScenarioResult[] = [];

  async function verify(
    id: string,
    title: string,
    expected: 'ALLOW' | 'DENY',
    action: () => Promise<void>
  ): Promise<void> {
    try {
      await action();
      const passed = expected === 'ALLOW';
      results.push({
        id,
        title,
        expected,
        actual: 'ALLOW',
        passed,
        err1000: false,
        detail: passed ? undefined : 'Expected PERMISSION_DENIED but write was ALLOWED',
      });
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : String(error);
      const isErr1000 = msg.includes('maximum of 1000');
      const actual: 'DENY' | 'ERR1000' = isErr1000 ? 'ERR1000' : 'DENY';
      const passed = expected === 'DENY' && !isErr1000;
      results.push({
        id,
        title,
        expected,
        actual,
        passed,
        err1000: isErr1000,
        detail: passed ? undefined : msg.replace(/\s+/g, ' ').slice(0, 220),
      });
    }
  }

  // =========================================================================
  // 11 REQUIRED STAGE 6.3 STRESS & HIERARCHICAL SECURITY SCENARIOS
  // =========================================================================

  // Scenario 1: SUPER_ADMIN creates admin with 5 assignments and 30 valid permissions -> ALLOW
  await verify(
    'S63-01',
    'SUPER_ADMIN -> 5 atamalı ve 30 geçerli yetkili yönetici oluşturma',
    'ALLOW',
    async () => {
      const fiveAssignments = [0, 1, 2, 3, 4].map((idx) =>
        makeAssignment({
          idx,
          tier: idx === 4 ? 'GROUP_ADMIN' : 'INSTITUTION_ADMIN',
          city: idx < 3 ? 'Kütahya' : 'Bursa',
          unitCode: `KRM${100 + idx}`,
          groupIdx: idx === 4 ? 2 : -1,
          permissions: VALID_30_PERMS,
          assignedByEmail: SUPER_ADMIN_EMAIL,
        })
      );
      await setDoc(doc(superDb, 'authorizedAdmins', 'coklu5.admin@saglik.gov.tr'), {
        email: 'coklu5.admin@saglik.gov.tr',
        name: 'Beş Atamalı Yönetici',
        institutionType: 'CAGRI_ALICI',
        unitCode: 'KRM100',
        adminRole: 'ADMIN',
        assignedGroupIdx: -1,
        hierarchyTier: 'INSTITUTION_ADMIN',
        city: 'Kütahya',
        permissions: VALID_30_PERMS,
        assignments: fiveAssignments,
        addedByEmail: SUPER_ADMIN_EMAIL,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      const snap = await getDoc(doc(superDb, 'authorizedAdmins', 'coklu5.admin@saglik.gov.tr'));
      assert.equal(snap.exists(), true);
      assert.equal(snap.data()?.assignments?.length, 5);
    }
  );

  // Scenario 2: SUPER_ADMIN updates 5-assignment admin -> ALLOW
  await verify(
    'S63-02',
    'SUPER_ADMIN -> 5 atamalı yönetici güncelleme (ve 52/52 yetki stresi)',
    'ALLOW',
    async () => {
      const updatedFiveAssignments = [0, 1, 2, 3, 4].map((idx) =>
        makeAssignment({
          idx,
          tier: idx === 4 ? 'GROUP_ADMIN' : 'INSTITUTION_ADMIN',
          city: idx < 3 ? 'Kütahya' : 'Bursa',
          unitCode: `KRM${200 + idx}`,
          groupIdx: idx === 4 ? 3 : -1,
          permissions: ALL_52_PERMS,
          assignedByEmail: SUPER_ADMIN_EMAIL,
        })
      );
      await updateDoc(doc(superDb, 'authorizedAdmins', 'coklu5.admin@saglik.gov.tr'), {
        name: 'Beş Atamalı Yönetici (Güncel)',
        unitCode: 'KRM200',
        permissions: ALL_52_PERMS,
        assignments: updatedFiveAssignments,
        updatedAt: serverTimestamp(),
      });
      const snap = await getDoc(doc(superDb, 'authorizedAdmins', 'coklu5.admin@saglik.gov.tr'));
      assert.equal(snap.data()?.name, 'Beş Atamalı Yönetici (Güncel)');
      assert.equal(snap.data()?.assignments?.length, 5);
    }
  );

  // Scenario 3: SUPER_ADMIN attempts 6-assignment admin -> DENY (no ERR1000)
  await verify(
    'S63-03',
    'SUPER_ADMIN -> 6 atamalı yönetici oluşturma denemesi reddedilmeli (ERR1000 olmadan)',
    'DENY',
    async () => {
      const sixAssignments = [0, 1, 2, 3, 4, 5].map((idx) =>
        makeAssignment({
          idx,
          tier: 'INSTITUTION_ADMIN',
          city: 'Kütahya',
          unitCode: `KRM${300 + idx}`,
          permissions: VALID_30_PERMS,
          assignedByEmail: SUPER_ADMIN_EMAIL,
        })
      );
      await setDoc(doc(superDb, 'authorizedAdmins', 'coklu6.admin@saglik.gov.tr'), {
        email: 'coklu6.admin@saglik.gov.tr',
        name: 'Altı Atamalı Yönetici',
        institutionType: 'CAGRI_ALICI',
        unitCode: 'KRM300',
        adminRole: 'ADMIN',
        assignedGroupIdx: -1,
        hierarchyTier: 'INSTITUTION_ADMIN',
        city: 'Kütahya',
        permissions: VALID_30_PERMS,
        assignments: sixAssignments,
        addedByEmail: SUPER_ADMIN_EMAIL,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  );

  // Scenario 4: PROVINCE_ADMIN creates 1 INSTITUTION_ADMIN in own province -> ALLOW
  await verify(
    'S63-04',
    'PROVINCE_ADMIN -> kendi ilinde 1 INSTITUTION_ADMIN ataması oluşturma',
    'ALLOW',
    async () => {
      const subPerms = ['admin.panel.access', 'shift.view', 'shift.edit', 'leave.view', 'leave.approve_bureau'];
      await setDoc(doc(provDb, 'authorizedAdmins', 'ilce.tavsanli@saglik.gov.tr'), {
        email: 'ilce.tavsanli@saglik.gov.tr',
        name: 'Tavşanlı Kurum Yöneticisi',
        institutionType: 'CAGRI_ALICI',
        unitCode: 'KTH_TAV',
        adminRole: 'UNIT_SUPERVISOR',
        assignedGroupIdx: -1,
        hierarchyTier: 'INSTITUTION_ADMIN',
        city: 'Kütahya',
        permissions: subPerms,
        assignments: [
          makeAssignment({
            idx: 0,
            tier: 'INSTITUTION_ADMIN',
            city: 'Kütahya',
            unitCode: 'KTH_TAV',
            adminRole: 'UNIT_SUPERVISOR',
            permissions: subPerms,
            assignedByEmail: 'il.kutahya@saglik.gov.tr',
          }),
        ],
        addedByEmail: 'il.kutahya@saglik.gov.tr',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      const snap = await getDoc(doc(provDb, 'authorizedAdmins', 'ilce.tavsanli@saglik.gov.tr'));
      assert.equal(snap.exists(), true);
      assert.equal(snap.data()?.city, 'Kütahya');
    }
  );

  // Scenario 5: PROVINCE_ADMIN updates own subordinate within scope -> ALLOW
  await verify(
    'S63-05',
    'PROVINCE_ADMIN -> kendi atadığı alt yöneticiyi kapsam içinde güncelleme',
    'ALLOW',
    async () => {
      const updatedSubPerms = [
        'admin.panel.access',
        'shift.view',
        'shift.edit',
        'personnel.view',
        'personnel.edit',
        'leave.view',
        'leave.approve_bureau',
      ];
      await updateDoc(doc(provDb, 'authorizedAdmins', 'ilce.tavsanli@saglik.gov.tr'), {
        name: 'Tavşanlı Kurum Yöneticisi (Güncel)',
        permissions: updatedSubPerms,
        assignments: [
          makeAssignment({
            idx: 0,
            tier: 'INSTITUTION_ADMIN',
            city: 'Kütahya',
            unitCode: 'KTH_TAV',
            adminRole: 'UNIT_SUPERVISOR',
            permissions: updatedSubPerms,
            assignedByEmail: 'il.kutahya@saglik.gov.tr',
          }),
        ],
        updatedAt: serverTimestamp(),
      });
      const snap = await getDoc(doc(provDb, 'authorizedAdmins', 'ilce.tavsanli@saglik.gov.tr'));
      assert.equal(snap.data()?.name, 'Tavşanlı Kurum Yöneticisi (Güncel)');
    }
  );

  // Scenario 6: PROVINCE_ADMIN creates 1 assignment using 30 valid permission keys -> ALLOW
  await verify(
    'S63-06',
    'PROVINCE_ADMIN -> 30 geçerli yetki anahtarıyla 1 alt yönetici ataması oluşturma',
    'ALLOW',
    async () => {
      await setDoc(doc(provDb, 'authorizedAdmins', 'ilce.simav@saglik.gov.tr'), {
        email: 'ilce.simav@saglik.gov.tr',
        name: 'Simav Kurum Yöneticisi',
        institutionType: 'CAGRI_ALICI',
        unitCode: 'KTH_SMV',
        adminRole: 'ADMIN',
        assignedGroupIdx: -1,
        hierarchyTier: 'INSTITUTION_ADMIN',
        city: 'Kütahya',
        permissions: VALID_30_PERMS,
        assignments: [
          makeAssignment({
            idx: 0,
            tier: 'INSTITUTION_ADMIN',
            city: 'Kütahya',
            unitCode: 'KTH_SMV',
            permissions: VALID_30_PERMS,
            assignedByEmail: 'il.kutahya@saglik.gov.tr',
          }),
        ],
        addedByEmail: 'il.kutahya@saglik.gov.tr',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      const snap = await getDoc(doc(provDb, 'authorizedAdmins', 'ilce.simav@saglik.gov.tr'));
      assert.equal(snap.data()?.permissions?.length, 30);
    }
  );

  // Scenario 7: PROVINCE_ADMIN tries 2 assignments (exceeding subordinate 1-assignment limit) -> DENY (no ERR1000)
  await verify(
    'S63-07',
    'PROVINCE_ADMIN -> alt yönetici 1 atama sınırını aşan 2 atama denemesi reddedilmeli',
    'DENY',
    async () => {
      await setDoc(doc(provDb, 'authorizedAdmins', 'ilce.ikiatama@saglik.gov.tr'), {
        email: 'ilce.ikiatama@saglik.gov.tr',
        name: 'İki Atamalı Alt Yönetici',
        institutionType: 'CAGRI_ALICI',
        unitCode: 'KTH_GED',
        adminRole: 'ADMIN',
        assignedGroupIdx: -1,
        hierarchyTier: 'INSTITUTION_ADMIN',
        city: 'Kütahya',
        permissions: VALID_30_PERMS,
        assignments: [0, 1].map((idx) =>
          makeAssignment({
            idx,
            tier: 'INSTITUTION_ADMIN',
            city: 'Kütahya',
            unitCode: `KTH_GED_${idx}`,
            permissions: VALID_30_PERMS,
            assignedByEmail: 'il.kutahya@saglik.gov.tr',
          })
        ),
        addedByEmail: 'il.kutahya@saglik.gov.tr',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  );

  // Scenario 8: INSTITUTION_ADMIN creates 1 GROUP_ADMIN in own unit -> ALLOW
  await verify(
    'S63-08',
    'INSTITUTION_ADMIN -> kendi kurumunda 1 GROUP_ADMIN ataması oluşturma',
    'ALLOW',
    async () => {
      const gsPerms = ['leave.view', 'leave.approve_gs', 'shift.view'];
      await setDoc(doc(instDb, 'authorizedAdmins', 'grup1.kth112@saglik.gov.tr'), {
        email: 'grup1.kth112@saglik.gov.tr',
        name: '2. Grup Sorumlusu',
        institutionType: 'CAGRI_ALICI',
        unitCode: 'KTH112',
        adminRole: 'GROUP_SUPERVISOR',
        assignedGroupIdx: 1,
        hierarchyTier: 'GROUP_ADMIN',
        city: 'Kütahya',
        permissions: gsPerms,
        assignments: [
          makeAssignment({
            idx: 0,
            tier: 'GROUP_ADMIN',
            city: 'Kütahya',
            unitCode: 'KTH112',
            groupIdx: 1,
            permissions: gsPerms,
            assignedByEmail: 'kurum.kth112@saglik.gov.tr',
          }),
        ],
        addedByEmail: 'kurum.kth112@saglik.gov.tr',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      const snap = await getDoc(doc(instDb, 'authorizedAdmins', 'grup1.kth112@saglik.gov.tr'));
      assert.equal(snap.exists(), true);
      assert.equal(snap.data()?.assignedGroupIdx, 1);
    }
  );

  // Scenario 9: GROUP_ADMIN cannot delegate subordinate or higher admin -> DENY (no ERR1000)
  await verify(
    'S63-09',
    'GROUP_ADMIN -> alt veya üst yönetici atama denemesi reddedilmeli',
    'DENY',
    async () => {
      await setDoc(doc(grpDb, 'authorizedAdmins', 'grup2.yetkisiz@saglik.gov.tr'), {
        email: 'grup2.yetkisiz@saglik.gov.tr',
        name: 'Yetkisiz Grup Ataması',
        institutionType: 'CAGRI_ALICI',
        unitCode: 'KTH112',
        adminRole: 'GROUP_SUPERVISOR',
        assignedGroupIdx: 2,
        hierarchyTier: 'GROUP_ADMIN',
        city: 'Kütahya',
        permissions: ['leave.view'],
        assignments: [
          makeAssignment({
            idx: 0,
            tier: 'GROUP_ADMIN',
            city: 'Kütahya',
            unitCode: 'KTH112',
            groupIdx: 2,
            permissions: ['leave.view'],
            assignedByEmail: 'grup0.kth112@saglik.gov.tr',
          }),
        ],
        addedByEmail: 'grup0.kth112@saglik.gov.tr',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  );

  // Scenario 10: PERSONNEL cannot create or update authorizedAdmins -> DENY (no ERR1000)
  await verify(
    'S63-10',
    'PERSONNEL -> authorizedAdmins oluşturma ve güncelleme denemesi reddedilmeli',
    'DENY',
    async () => {
      await setDoc(doc(personnelDb, 'authorizedAdmins', 'saldirgan@saglik.gov.tr'), {
        email: 'saldirgan@saglik.gov.tr',
        name: 'Yetkisiz Personel',
        institutionType: 'CAGRI_ALICI',
        unitCode: 'KTH112',
        adminRole: 'ADMIN',
        assignedGroupIdx: -1,
        hierarchyTier: 'INSTITUTION_ADMIN',
        city: 'Kütahya',
        permissions: ['admin.panel.access'],
        addedByEmail: 'personel@saglik.gov.tr',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  );

  // Scenario 11: Any admin cannot self-escalate to SUPER_ADMIN or widen own scope -> DENY (no ERR1000)
  await verify(
    'S63-11',
    'Yönetici kendini SUPER_ADMIN yapamamalı ve kendi kapsamını genişletememeli',
    'DENY',
    async () => {
      await updateDoc(doc(instDb, 'authorizedAdmins', 'kurum.kth112@saglik.gov.tr'), {
        hierarchyTier: 'PROVINCE_ADMIN',
        unitCode: '',
        permissions: ALL_52_PERMS,
        updatedAt: serverTimestamp(),
      });
    }
  );

  // =========================================================================
  // EXTRA SECURITY INVARIANT CHECKS (ZERO COMPROMISE VERIFICATION)
  // =========================================================================

  await verify(
    'S63-12',
    'SUPER_ADMIN -> assignments[4] içinde tanımsız yetki anahtarı (evil.perm) reddedilmeli',
    'DENY',
    async () => {
      const assigns = [0, 1, 2, 3, 4].map((idx) =>
        makeAssignment({
          idx,
          tier: 'INSTITUTION_ADMIN',
          city: 'Kütahya',
          unitCode: `KRM${400 + idx}`,
          permissions: idx === 4 ? ['shift.view', 'evil.undefined.perm'] : VALID_30_PERMS,
          assignedByEmail: SUPER_ADMIN_EMAIL,
        })
      );
      await setDoc(doc(superDb, 'authorizedAdmins', 'hatali.yetki@saglik.gov.tr'), {
        email: 'hatali.yetki@saglik.gov.tr',
        name: 'Hatalı Yetki',
        institutionType: 'CAGRI_ALICI',
        unitCode: 'KRM400',
        adminRole: 'ADMIN',
        assignedGroupIdx: -1,
        hierarchyTier: 'INSTITUTION_ADMIN',
        city: 'Kütahya',
        permissions: VALID_30_PERMS,
        assignments: assigns,
        addedByEmail: SUPER_ADMIN_EMAIL,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  );

  await verify(
    'S63-13',
    'SUPER_ADMIN -> assignments[4] içinde gölge alan (shadow field) enjeksiyonu reddedilmeli',
    'DENY',
    async () => {
      const assigns = [0, 1, 2, 3, 4].map((idx) =>
        makeAssignment({
          idx,
          tier: 'INSTITUTION_ADMIN',
          city: 'Kütahya',
          unitCode: `KRM${500 + idx}`,
          permissions: VALID_30_PERMS,
          assignedByEmail: SUPER_ADMIN_EMAIL,
        })
      );
      delete assigns[4].unitId;
      assigns[4].shadowInjected = true;
      await setDoc(doc(superDb, 'authorizedAdmins', 'golge.alan@saglik.gov.tr'), {
        email: 'golge.alan@saglik.gov.tr',
        name: 'Gölge Alan',
        institutionType: 'CAGRI_ALICI',
        unitCode: 'KRM500',
        adminRole: 'ADMIN',
        assignedGroupIdx: -1,
        hierarchyTier: 'INSTITUTION_ADMIN',
        city: 'Kütahya',
        permissions: VALID_30_PERMS,
        assignments: assigns,
        addedByEmail: SUPER_ADMIN_EMAIL,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  );

  await verify(
    'S63-14',
    'PROVINCE_ADMIN -> başka il (Bursa) kapsamına yönetici atama reddedilmeli',
    'DENY',
    async () => {
      await setDoc(doc(provDb, 'authorizedAdmins', 'bursa.yetkisiz@saglik.gov.tr'), {
        email: 'bursa.yetkisiz@saglik.gov.tr',
        name: 'Bursa Yetkisiz',
        institutionType: 'CAGRI_ALICI',
        unitCode: 'BRS112',
        adminRole: 'ADMIN',
        assignedGroupIdx: -1,
        hierarchyTier: 'INSTITUTION_ADMIN',
        city: 'Bursa',
        permissions: ['admin.panel.access', 'shift.view'],
        assignments: [
          makeAssignment({
            idx: 0,
            tier: 'INSTITUTION_ADMIN',
            city: 'Bursa',
            unitCode: 'BRS112',
            permissions: ['admin.panel.access', 'shift.view'],
            assignedByEmail: 'il.kutahya@saglik.gov.tr',
          }),
        ],
        addedByEmail: 'il.kutahya@saglik.gov.tr',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  );

  await verify(
    'S63-15',
    'PROVINCE_ADMIN -> kendisinde olmayan yetkiyi (leave.approve_director) devretme reddedilmeli',
    'DENY',
    async () => {
      await setDoc(doc(provDb, 'authorizedAdmins', 'ust.yetki@saglik.gov.tr'), {
        email: 'ust.yetki@saglik.gov.tr',
        name: 'Üst Yetki Denemesi',
        institutionType: 'CAGRI_ALICI',
        unitCode: 'KTH_EMY',
        adminRole: 'ADMIN',
        assignedGroupIdx: -1,
        hierarchyTier: 'INSTITUTION_ADMIN',
        city: 'Kütahya',
        permissions: ['leave.approve_director'],
        assignments: [
          makeAssignment({
            idx: 0,
            tier: 'INSTITUTION_ADMIN',
            city: 'Kütahya',
            unitCode: 'KTH_EMY',
            permissions: ['leave.approve_director'],
            assignedByEmail: 'il.kutahya@saglik.gov.tr',
          }),
        ],
        addedByEmail: 'il.kutahya@saglik.gov.tr',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  );

  await verify(
    'S63-16',
    'Belirsiz kapsamlı eski (legacy) yönetici alt yönetici oluşturamamalı (varsayılan red)',
    'DENY',
    async () => {
      await setDoc(doc(legacyAmbiguousDb, 'authorizedAdmins', 'belirsiz.alt@saglik.gov.tr'), {
        email: 'belirsiz.alt@saglik.gov.tr',
        name: 'Belirsiz Alt',
        institutionType: 'CAGRI_ALICI',
        unitCode: 'KTH112',
        adminRole: 'ADMIN',
        assignedGroupIdx: -1,
        hierarchyTier: 'INSTITUTION_ADMIN',
        city: 'Kütahya',
        permissions: ['shift.view'],
        addedByEmail: 'eski.belirsiz@saglik.gov.tr',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  );

  await verify(
    'S63-17',
    'PROVINCE_ADMIN -> kendi oluşturduğu alt yöneticiyi silebilmeli (kapsam içi delete)',
    'ALLOW',
    async () => {
      await deleteDoc(doc(provDb, 'authorizedAdmins', 'ilce.simav@saglik.gov.tr'));
      const snap = await getDoc(doc(provDb, 'authorizedAdmins', 'ilce.simav@saglik.gov.tr'));
      assert.equal(snap.exists(), false);
    }
  );

  await verify(
    'S63-18',
    'SUPER_ADMIN -> 5 atamalı yöneticiden 1 atama kaldırma (4 atamaya düşürme) çalışmalı',
    'ALLOW',
    async () => {
      const snapBefore = await getDoc(doc(superDb, 'authorizedAdmins', 'coklu5.admin@saglik.gov.tr'));
      const existingAssigns = (snapBefore.data()?.assignments || []) as Record<string, unknown>[];
      assert.equal(existingAssigns.length, 5);
      await updateDoc(doc(superDb, 'authorizedAdmins', 'coklu5.admin@saglik.gov.tr'), {
        assignments: existingAssigns.slice(0, 4),
        updatedAt: serverTimestamp(),
      });
      const snapAfter = await getDoc(doc(superDb, 'authorizedAdmins', 'coklu5.admin@saglik.gov.tr'));
      assert.equal(snapAfter.data()?.assignments?.length, 4);
    }
  );

  const manager = 'il.kutahya@saglik.gov.tr';
  const subordinate = 'ilce.tavsanli@saglik.gov.tr';
  const managerRef = doc(superDb,'authorizedAdmins',manager);
  const childRef = doc(provDb,'authorizedAdmins',subordinate);
  const list = () => getDocs(query(collection(provDb,'authorizedAdmins'),where('addedByEmail','==',manager)));
  await verify('S63-19','Yetkili yönetici filtreli listeyi okur','ALLOW',async () => {
    assert.ok((await list()).docs.some(d=>d.id===subordinate));
  });
  await verify('S63-20','Görev ile ana izinler tutarlı olmalı','DENY',async () => {
    await updateDoc(childRef,{permissions:['shift.view'],updatedAt:serverTimestamp()});
  });
  await verify('S63-21','Kayıt ve geçmiş aynı işlemde yazılabilir','ALLOW',async () => {
    const batch = writeBatch(provDb);
    const tasks = (await getDoc(childRef)).data()?.assignments;
    batch.update(childRef,{name:'Tavşanlı Büro',updatedAt:serverTimestamp()});
    batch.set(doc(provDb,'adminEvents','change'),{actor:manager,target:subordinate,action:'Güncellendi',
      before:tasks,after:tasks,at:serverTimestamp()});
    await batch.commit();
  });
  await updateDoc(managerRef,{suspended:true,updatedAt:serverTimestamp()});
  await verify('S63-22','Askıya alınmış hesap liste okuyamaz','DENY',async () => {
    await list();
  });
  await updateDoc(managerRef,{suspended:false,endsAtMs:1,updatedAt:serverTimestamp()});
  await verify('S63-23','Süresi dolmuş hesap işlem yapamaz','DENY',async () => {
    await updateDoc(childRef,{name:'Yeni kayıt',updatedAt:serverTimestamp()});
  });
  await updateDoc(managerRef,{endsAtMs:Number.MAX_SAFE_INTEGER,updatedAt:serverTimestamp()});
  await verify('S63-24','Süre yenilendiğinde liste erişimi geri gelir','ALLOW',async () => {
    await list();
  });

  console.log('================================================================================');
  console.log('AŞAMA 6.3 – AUTHORIZEDADMINS FIRESTORE RULES STRES & GÜVENLİK TEST SONUÇLARI');
  console.log('================================================================================');
  let passedCount = 0;
  let err1000Count = 0;
  for (const r of results) {
    if (r.passed) passedCount++;
    if (r.err1000) err1000Count++;
    const icon = r.passed ? '✅' : '❌';
    console.log(
      `${icon} [${r.id}] ${r.passed ? 'PASS' : 'FAIL'} (Beklenen: ${r.expected} | Gerçek: ${r.actual} | ERR1000: ${r.err1000}) -> ${r.title}`
    );
    if (r.detail) {
      console.log(`   Detay: ${r.detail}`);
    }
  }
  console.log('--------------------------------------------------------------------------------');
  console.log(`TOPLAM: ${passedCount}/${results.length} PASS | TOPLAM ERR1000: ${err1000Count}`);
  console.log('================================================================================');

  await testEnv.cleanup();

  if (passedCount !== results.length || err1000Count > 0) {
    process.exit(1);
  }
}

runStage63Tests().catch((err) => {
  console.error('Stage 6.3 test runner crashed:', err);
  process.exit(1);
});
