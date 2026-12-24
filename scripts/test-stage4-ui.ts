import './lib-test-rules';
import assert from 'node:assert/strict';
import {
  AuthorizedAdminDoc,
  InstitutionUnitDoc,
  UnitLeaveRequestDoc,
} from '../src/types';
import {
  ADMIN_DASHBOARD_CATEGORIES,
  filterVisibleSubordinateAdmins,
  getPermissionLabelTR,
  resolveAdminUiContext,
} from '../src/components/admin/adminScope';
import {
  getActiveAdminAssignmentId,
  setActiveAdminAssignmentId,
  validateUnitGroupOperation,
} from '../src/services/institutionUnitService';
import { canUserSignCurrentStage, getUserSupervisedGroupIndices, getWorkflowStepsForRequest } from '../src/utils/approvalWorkflow';
import { expandDateRangeISO, getSecurityCycleOrder } from '../src/shiftEngine';
import { MAX_ADMIN_ASSIGNMENTS, ROOT_SUPER_ADMIN_EMAIL } from '../src/utils/adminPermissions';

let passed = 0;
let failed = 0;

async function runTest(name: string, fn: () => void | Promise<void>) {
  try {
    await fn();
    passed += 1;
    console.log(`  ✓ ${name}`);
  } catch (err) {
    failed += 1;
    console.error(`  ✗ ${name}`);
    console.error('   ', err instanceof Error ? err.message : err);
  }
}

const unitKutahya112: InstitutionUnitDoc = {
  id: 'unit_kutahya_112',
  name: 'Kütahya 112 AÇM',
  city: 'Kütahya',
  unitCode: 'KUTAHYA_112',
  institutionType: 'CAGRI_ALICI',
  numGroups: 5,
  groupNames: ['1. Grup', '2. Grup', '3. Grup', '4. Grup', '5. Grup'],
  groupMembers: [
    'Ahmet Yılmaz, Mehmet Kaya',
    'Ayşe Demir, Fatma Şahin',
    'Ali Veli, Hasan Can',
    'Zeynep Ak, Elif Su',
    '',
  ],
  refDate: '2026-01-01',
  refGroupIdx: 0,
  refType: 'GUNDUZ',
  is24HourSystem: false,
  shift24Start: '08:00',
  dayStart: '08:00',
  dayEnd: '18:00',
  nightStart: '18:00',
  nightEnd: '08:00',
  ownerUid: 'super_uid',
  adminUids: ['super_uid'],
};

const unitKutahyaGuvenlik: InstitutionUnitDoc = {
  ...unitKutahya112,
  id: 'unit_kutahya_guv',
  name: 'Kütahya 112 Güvenlik',
  unitCode: 'KUTAHYA_GUV',
  institutionType: 'GUVENLIK',
};

const unitAnkara112: InstitutionUnitDoc = {
  ...unitKutahya112,
  id: 'unit_ankara_112',
  name: 'Ankara 112 AÇM',
  city: 'Ankara',
  unitCode: 'ANKARA_112',
  institutionType: 'CAGRI_ALICI',
};

const allUnits = [unitKutahya112, unitKutahyaGuvenlik, unitAnkara112];

const provinceAdminKutahya: AuthorizedAdminDoc = {
  email: 'il.kutahya@vardiya112.test',
  name: 'Kütahya İl Yöneticisi',
  institutionType: 'ALL',
  adminRole: 'DIRECTOR',
  hierarchyTier: 'PROVINCE_ADMIN',
  city: 'Kütahya',
  addedByEmail: ROOT_SUPER_ADMIN_EMAIL,
  assignments: [
    {
      id: 'assign_prov_kutahya',
      tier: 'PROVINCE_ADMIN',
      adminRole: 'DIRECTOR',
      city: 'Kütahya',
      unitId: '',
      unitCode: '',
      institutionType: 'ALL',
      groupIdx: -1,
      permissions: [
        'admin.panel.access',
        'institution.view',
        'institution.create',
        'institution.edit',
        'group.view',
        'group.create',
        'group.edit',
        'group.delete',
        'personnel.view',
        'personnel.create',
        'personnel.edit',
        'admin.view',
        'admin.create',
        'admin.edit',
        'admin.delete',
        'leave.view',
        'leave.approve_bureau',
        'leave.approve_director',
        'settings.view',
        'settings.edit',
        'report.view',
      ],
      assignedByEmail: ROOT_SUPER_ADMIN_EMAIL,
    },
  ],
};

const institutionAdminKutahya: AuthorizedAdminDoc = {
  email: 'kurum.kutahya112@vardiya112.test',
  name: 'Kütahya 112 Kurum Yöneticisi',
  institutionType: 'CAGRI_ALICI',
  unitCode: 'KUTAHYA_112',
  adminRole: 'UNIT_SUPERVISOR',
  hierarchyTier: 'INSTITUTION_ADMIN',
  city: 'Kütahya',
  addedByEmail: provinceAdminKutahya.email,
  assignments: [
    {
      id: 'assign_inst_kutahya112',
      tier: 'INSTITUTION_ADMIN',
      adminRole: 'UNIT_SUPERVISOR',
      city: 'Kütahya',
      unitId: unitKutahya112.id,
      unitCode: unitKutahya112.unitCode,
      institutionType: 'CAGRI_ALICI',
      groupIdx: -1,
      permissions: [
        'admin.panel.access',
        'group.view',
        'group.create',
        'group.edit',
        'group.delete',
        'personnel.view',
        'personnel.edit',
        'leave.view',
        'leave.approve_bureau',
        'admin.view',
        'admin.create',
        'settings.view',
      ],
      assignedByEmail: provinceAdminKutahya.email,
    },
  ],
};

const groupAdminGroup1: AuthorizedAdminDoc = {
  email: 'grup2.kutahya112@vardiya112.test',
  name: 'Ayşe Demir (2. Grup Yöneticisi)',
  institutionType: 'CAGRI_ALICI',
  unitCode: 'KUTAHYA_112',
  adminRole: 'GROUP_SUPERVISOR',
  assignedGroupIdx: 1,
  hierarchyTier: 'GROUP_ADMIN',
  city: 'Kütahya',
  addedByEmail: institutionAdminKutahya.email,
  assignments: [
    {
      id: 'assign_grp_1',
      tier: 'GROUP_ADMIN',
      adminRole: 'GROUP_SUPERVISOR',
      city: 'Kütahya',
      unitId: unitKutahya112.id,
      unitCode: unitKutahya112.unitCode,
      institutionType: 'CAGRI_ALICI',
      groupIdx: 1,
      permissions: [
        'admin.panel.access',
        'group.view',
        'group.edit',
        'personnel.view',
        'personnel.edit',
        'leave.view',
        'leave.approve_gs',
        'shift.view',
      ],
      assignedByEmail: institutionAdminKutahya.email,
    },
  ],
};

const groupAdminGroup0: AuthorizedAdminDoc = {
  ...groupAdminGroup1,
  email: 'grup1.kutahya112@vardiya112.test',
  name: 'Ahmet Yılmaz (1. Grup Yöneticisi)',
  assignedGroupIdx: 0,
  assignments: [
    {
      ...groupAdminGroup1.assignments![0],
      id: 'assign_grp_0',
      groupIdx: 0,
    },
  ],
};

const ankaraAdmin: AuthorizedAdminDoc = {
  email: 'ankara.admin@vardiya112.test',
  name: 'Ankara Kurum Yöneticisi',
  institutionType: 'CAGRI_ALICI',
  unitCode: 'ANKARA_112',
  adminRole: 'UNIT_SUPERVISOR',
  hierarchyTier: 'INSTITUTION_ADMIN',
  city: 'Ankara',
  addedByEmail: ROOT_SUPER_ADMIN_EMAIL,
  assignments: [
    {
      id: 'assign_inst_ankara',
      tier: 'INSTITUTION_ADMIN',
      adminRole: 'UNIT_SUPERVISOR',
      city: 'Ankara',
      unitId: unitAnkara112.id,
      unitCode: unitAnkara112.unitCode,
      institutionType: 'CAGRI_ALICI',
      groupIdx: -1,
      permissions: ['admin.panel.access', 'group.view', 'personnel.view'],
      assignedByEmail: ROOT_SUPER_ADMIN_EMAIL,
    },
  ],
};

const multiAssignmentAdmin: AuthorizedAdminDoc = {
  email: 'coklu.yonetici@vardiya112.test',
  name: 'Çoklu Görevli Yönetici',
  institutionType: 'CAGRI_ALICI',
  unitCode: 'KUTAHYA_112',
  adminRole: 'UNIT_SUPERVISOR',
  hierarchyTier: 'INSTITUTION_ADMIN',
  city: 'Kütahya',
  addedByEmail: ROOT_SUPER_ADMIN_EMAIL,
  assignments: [
    {
      id: 'multi_assign_1',
      tier: 'INSTITUTION_ADMIN',
      adminRole: 'UNIT_SUPERVISOR',
      city: 'Kütahya',
      unitId: unitKutahya112.id,
      unitCode: unitKutahya112.unitCode,
      institutionType: 'CAGRI_ALICI',
      groupIdx: -1,
      permissions: [
        'admin.panel.access',
        'group.view',
        'group.edit',
        'personnel.view',
        'leave.view',
        'leave.approve_bureau',
        'admin.create',
      ],
      assignedByEmail: ROOT_SUPER_ADMIN_EMAIL,
    },
    {
      id: 'multi_assign_2',
      tier: 'GROUP_ADMIN',
      adminRole: 'GROUP_SUPERVISOR',
      city: 'Kütahya',
      unitId: unitKutahyaGuvenlik.id,
      unitCode: unitKutahyaGuvenlik.unitCode,
      institutionType: 'GUVENLIK',
      groupIdx: 2,
      permissions: ['admin.panel.access', 'group.view', 'personnel.view', 'leave.view', 'leave.approve_gs'],
      assignedByEmail: ROOT_SUPER_ADMIN_EMAIL,
    },
  ],
};

async function main() {
  console.log('\n=== VARDİYA 112 AŞAMA 4: UI & ENTEGRASYON TESTLERİ ===\n');

  await runTest('1. 6 yönetici ana ekran kategorisi eksiksiz ve tekrarsız tanımlı', () => {
    assert.equal(ADMIN_DASHBOARD_CATEGORIES.length, 6);
    const keys = new Set(ADMIN_DASHBOARD_CATEGORIES.map((c) => c.key));
    assert.equal(keys.size, 6);
    assert.ok(keys.has('institution_management'));
    assert.ok(keys.has('personnel_and_groups'));
    assert.ok(keys.has('admin_assignments'));
    assert.ok(keys.has('leave_and_swap_approvals'));
    assert.ok(keys.has('institution_settings'));
    assert.ok(keys.has('permissions_and_history'));
    assert.equal(getPermissionLabelTR('personnel.approve'), 'Personel Onayı');
  });

  await runTest('2. SUPER_ADMIN tüm 6 kategoriyi görür ve tüm alt seviyeleri devredebilir', () => {
    const ctx = resolveAdminUiContext({
      isSuperAdmin: true,
      userEmail: ROOT_SUPER_ADMIN_EMAIL,
      userUid: 'super_uid',
      myAdminDoc: null,
      activeUnit: unitKutahya112,
      allUnits,
    });
    assert.equal(ctx.canAccessPortal, true);
    assert.equal(ctx.hierarchyTier, 'SUPER_ADMIN');
    assert.equal(ctx.visibleCategoryKeys.length, 6);
    assert.deepEqual(ctx.delegableTiers, ['PROVINCE_ADMIN', 'INSTITUTION_ADMIN', 'GROUP_ADMIN']);
    assert.equal(ctx.canApproveFinalDirector, true);
    assert.equal(ctx.lockedGroupIdx, null);
  });

  await runTest('3. PROVINCE_ADMIN yalnızca kendi ilindeki yöneticileri ve sahip olduğu izinleri devredebilir', () => {
    const ctx = resolveAdminUiContext({
      isSuperAdmin: false,
      userEmail: provinceAdminKutahya.email,
      userUid: 'prov_uid',
      myAdminDoc: provinceAdminKutahya,
      activeUnit: unitKutahya112,
      allUnits,
      activeAssignmentId: 'assign_prov_kutahya',
    });
    assert.equal(ctx.hierarchyTier, 'PROVINCE_ADMIN');
    assert.equal(ctx.activeCity, 'KÜTAHYA');
    assert.deepEqual(ctx.delegableTiers, ['INSTITUTION_ADMIN', 'GROUP_ADMIN']);
    assert.ok(ctx.delegablePermissions.includes('leave.approve_director'));
    assert.ok(!ctx.delegablePermissions.includes('institution.delete'));

    const visibleSubs = filterVisibleSubordinateAdmins({
      allAdmins: [provinceAdminKutahya, institutionAdminKutahya, groupAdminGroup1, ankaraAdmin],
      callerUiContext: ctx,
      callerEmail: provinceAdminKutahya.email,
      allUnits,
    });
    const emails = visibleSubs.map((v) => v.adminDoc.email);
    assert.ok(emails.includes(institutionAdminKutahya.email));
    assert.ok(emails.includes(groupAdminGroup1.email));
    assert.ok(!emails.includes(ankaraAdmin.email), 'Başka ildeki yönetici görünmemeli');
  });

  await runTest('4. INSTITUTION_ADMIN yalnızca kendi kurumuna GROUP_ADMIN atayabilir ve müdür son onayı veremez', () => {
    const ctx = resolveAdminUiContext({
      isSuperAdmin: false,
      userEmail: institutionAdminKutahya.email,
      userUid: 'inst_uid',
      myAdminDoc: institutionAdminKutahya,
      activeUnit: unitKutahya112,
      allUnits,
      activeAssignmentId: 'assign_inst_kutahya112',
    });
    assert.equal(ctx.hierarchyTier, 'INSTITUTION_ADMIN');
    assert.deepEqual(ctx.delegableTiers, ['INSTITUTION_ADMIN', 'GROUP_ADMIN']);
    assert.ok(!ctx.delegableTiers.includes('PROVINCE_ADMIN'));
    assert.equal(ctx.canManageAdmins, true);
    assert.equal(ctx.canApproveFinalDirector, false);
    assert.ok(!ctx.delegablePermissions.includes('leave.approve_director'));
    assert.ok(!ctx.visibleCategoryKeys.includes('institution_management'));
  });

  await runTest('5. GROUP_ADMIN kendi grubuna kilitlenir, panel izni yazılı olsa bile yönetici paneline giremez', () => {
    const ctx = resolveAdminUiContext({
      isSuperAdmin: false,
      userEmail: groupAdminGroup1.email,
      userUid: 'grp1_uid',
      myAdminDoc: groupAdminGroup1,
      activeUnit: unitKutahya112,
      allUnits,
      activeAssignmentId: 'assign_grp_1',
    });
    // Grup sorumlusu onaylarını kendi sayfasından verir, yönetici paneli açılmaz.
    assert.equal(ctx.canAccessPortal, false);
    assert.deepEqual(ctx.visibleCategoryKeys, []);
    assert.equal(ctx.hierarchyTier, 'PERSONNEL', 'Panelde personel gibi görünür');
    assert.deepEqual(
      getUserSupervisedGroupIndices(groupAdminGroup1.name, groupAdminGroup1, unitKutahya112, undefined, undefined, {
        authUser: { uid: 'grp1_uid', email: groupAdminGroup1.email, emailVerified: true },
      }),
      [1],
      'Yalnız kendi grubunun taleplerine bakabilir'
    );
    assert.equal(ctx.canManageGroupsStructure, false);
    assert.equal(ctx.canManageInstitutions, false);
    assert.equal(ctx.canManageAdmins, false);
    assert.equal(ctx.canManageSettings, false);
    assert.equal(ctx.canApproveFinalDirector, false);
  });

  await runTest('6. PERSONNEL (yönetici kaydı yok) yönetici paneline erişemez ve 0 kategori görür', () => {
    const ctx = resolveAdminUiContext({
      isSuperAdmin: false,
      userEmail: 'personel@vardiya112.test',
      userUid: 'pers_uid',
      myAdminDoc: null,
      activeUnit: unitKutahya112,
      allUnits,
    });
    assert.equal(ctx.canAccessPortal, false);
    assert.equal(ctx.hierarchyTier, 'PERSONNEL');
    assert.equal(ctx.visibleCategories.length, 0);
  });

  await runTest('7. Çoklu atama geçişi (setActiveAdminAssignmentId / getActiveAdminAssignmentId) aktif kapsamı dinamik değiştirir', () => {
    setActiveAdminAssignmentId('multi_assign_1');
    assert.equal(getActiveAdminAssignmentId(), 'multi_assign_1');

    const ctx1 = resolveAdminUiContext({
      isSuperAdmin: false,
      userEmail: multiAssignmentAdmin.email,
      myAdminDoc: multiAssignmentAdmin,
      activeUnit: unitKutahya112,
      allUnits,
      activeAssignmentId: getActiveAdminAssignmentId(),
    });
    assert.equal(ctx1.hierarchyTier, 'INSTITUTION_ADMIN');
    assert.equal(ctx1.activeUnitCode, 'KUTAHYA_112');
    assert.equal(ctx1.lockedGroupIdx, null);
    assert.equal(ctx1.canManageAdmins, true);

    setActiveAdminAssignmentId('multi_assign_2');
    assert.equal(getActiveAdminAssignmentId(), 'multi_assign_2');

    const ctx2 = resolveAdminUiContext({
      isSuperAdmin: false,
      userEmail: multiAssignmentAdmin.email,
      myAdminDoc: multiAssignmentAdmin,
      activeUnit: unitKutahyaGuvenlik,
      allUnits,
      activeAssignmentId: getActiveAdminAssignmentId(),
    });
    assert.equal(ctx2.canAccessPortal, false, 'Grup sorumlusu görevi seçiliyken panel kapanmalı');
    assert.equal(ctx2.activeUnitCode, 'KUTAHYA_GUV');
    assert.equal(ctx2.canManageAdmins, false);
    assert.equal(MAX_ADMIN_ASSIGNMENTS, 5);

    setActiveAdminAssignmentId(null);
  });

  await runTest('8. İçi dolu nöbet grubu silinemez, boş grup kurum yöneticisi tarafından silinebilir, GROUP_ADMIN grup silemez', () => {
    // Non-empty group 1 (has Ayşe Demir, Fatma Şahin) cannot be removed without migrating personnel
    const blockedNonEmpty = validateUnitGroupOperation({
      unit: unitKutahya112,
      action: 'delete',
      targetGroupIdx: 1,
      newNumGroups: 4,
      adminDoc: institutionAdminKutahya,
      user: { uid: 'inst_uid', email: institutionAdminKutahya.email, emailVerified: true },
      isSuperAdmin: false,
      activeAssignmentId: 'assign_inst_kutahya112',
      knownUnits: allUnits,
    });
    assert.equal(blockedNonEmpty.allowed, false);

    // Empty group 4 can be removed by INSTITUTION_ADMIN
    const allowedEmpty = validateUnitGroupOperation({
      unit: unitKutahya112,
      action: 'delete',
      targetGroupIdx: 4,
      newNumGroups: 4,
      adminDoc: institutionAdminKutahya,
      user: { uid: 'inst_uid', email: institutionAdminKutahya.email, emailVerified: true },
      isSuperAdmin: false,
      activeAssignmentId: 'assign_inst_kutahya112',
      knownUnits: allUnits,
    });
    assert.equal(allowedEmpty.allowed, true);

    // GROUP_ADMIN cannot remove even an empty group
    const blockedGroupAdmin = validateUnitGroupOperation({
      unit: unitKutahya112,
      action: 'delete',
      targetGroupIdx: 4,
      newNumGroups: 4,
      adminDoc: groupAdminGroup1,
      user: { uid: 'grp1_uid', email: groupAdminGroup1.email, emailVerified: true },
      isSuperAdmin: false,
      activeAssignmentId: 'assign_grp_1',
      knownUnits: allUnits,
    });
    assert.equal(blockedGroupAdmin.allowed, false);
  });

  await runTest('9. Çok aşamalı izin onay akışı (PENDING_GS -> PENDING_BUREAU -> PENDING_DIRECTOR) ve çift onay engeli', () => {
    const reqPendingGs: UnitLeaveRequestDoc = {
      id: 'req_1',
      unitId: unitKutahya112.id,
      startDate: '2026-06-10',
      endDate: '2026-06-11',
      type: 'İzin / Rapor',
      personName: 'Fatma Şahin',
      groupIdx: 1,
      swapWithPerson: '',
      swapTargetDate: '',
      swapShiftType: 'GUNDUZ',
      desc: 'Yıllık İzin',
      status: 'PENDING_GS',
      requesterUid: 'fatma_uid',
    };

    const steps = getWorkflowStepsForRequest(reqPendingGs);
    assert.ok(steps.length >= 3, 'Çok aşamalı onay adımları üretilmeli');

    // Group 1 admin CAN sign PENDING_GS for group 1 from their GS page (isAdminPortal: false)
    const gs1Perm = canUserSignCurrentStage({
      req: reqPendingGs,
      workerName: 'Ayşe Demir',
      myAdminDoc: groupAdminGroup1,
      isSuperAdmin: false,
      isAuthorizedAdmin: true,
      isAdminPortal: false,
      unit: unitKutahya112,
      authUser: { uid: 'grp1_uid', email: groupAdminGroup1.email, emailVerified: true },
      activeAssignmentId: 'assign_grp_1',
      knownUnits: allUnits,
    });
    assert.equal(gs1Perm.canSign, true);

    // Group 0 admin CANNOT sign PENDING_GS for group 1
    const gs0Perm = canUserSignCurrentStage({
      req: reqPendingGs,
      workerName: 'Ahmet Yılmaz',
      myAdminDoc: groupAdminGroup0,
      isSuperAdmin: false,
      isAuthorizedAdmin: true,
      isAdminPortal: false,
      unit: unitKutahya112,
      authUser: { uid: 'grp0_uid', email: groupAdminGroup0.email, emailVerified: true },
      activeAssignmentId: 'assign_grp_0',
      knownUnits: allUnits,
    });
    assert.equal(gs0Perm.canSign, false);

    // Bureau stage requires Admin Portal (isAdminPortal: true) — GS page MUST be denied
    const reqPendingBureau: UnitLeaveRequestDoc = {
      ...reqPendingGs,
      status: 'PENDING_BUREAU',
      approvals: {
        gs: {
          signedBy: 'Ayşe Demir',
          signerUid: 'grp1_uid',
          roleLabel: 'Grup Sorumlusu',
          signedAtIso: '2026-06-01T10:00:00.000Z',
          verificationCode: 'V112-GS1',
          approved: true,
        },
      },
    };
    const bureauFromGsPage = canUserSignCurrentStage({
      req: reqPendingBureau,
      workerName: 'Kütahya 112 Kurum Yöneticisi',
      myAdminDoc: institutionAdminKutahya,
      isSuperAdmin: false,
      isAuthorizedAdmin: true,
      isAdminPortal: false,
      unit: unitKutahya112,
      authUser: { uid: 'inst_uid', email: institutionAdminKutahya.email, emailVerified: true },
      activeAssignmentId: 'assign_inst_kutahya112',
      knownUnits: allUnits,
    });
    assert.equal(bureauFromGsPage.canSign, false);

    const bureauFromAdminPortal = canUserSignCurrentStage({
      req: reqPendingBureau,
      workerName: 'Kütahya 112 Kurum Yöneticisi',
      myAdminDoc: institutionAdminKutahya,
      isSuperAdmin: false,
      isAuthorizedAdmin: true,
      isAdminPortal: true,
      unit: unitKutahya112,
      authUser: { uid: 'inst_uid', email: institutionAdminKutahya.email, emailVerified: true },
      activeAssignmentId: 'assign_inst_kutahya112',
      knownUnits: allUnits,
    });
    assert.equal(bureauFromAdminPortal.canSign, true);

    // PENDING_DIRECTOR requires explicit leave.approve_director
    const reqPendingDirector: UnitLeaveRequestDoc = {
      ...reqPendingGs,
      status: 'PENDING_DIRECTOR',
      approvals: {
        gs: {
          signedBy: 'Ayşe Demir',
          signerUid: 'grp1_uid',
          roleLabel: 'Grup Sorumlusu',
          signedAtIso: '2026-06-01T10:00:00.000Z',
          verificationCode: 'V112-GS1',
          approved: true,
        },
        bureau: {
          signedBy: 'Kütahya 112 Kurum Yöneticisi',
          signerUid: 'inst_uid',
          roleLabel: 'İdari Büro',
          signedAtIso: '2026-06-01T11:00:00.000Z',
          verificationCode: 'V112-BUR1',
          approved: true,
        },
      },
    };

    // Institution admin WITHOUT leave.approve_director CANNOT sign final director stage
    const instDirectorPerm = canUserSignCurrentStage({
      req: reqPendingDirector,
      workerName: 'Kütahya 112 Kurum Yöneticisi',
      myAdminDoc: institutionAdminKutahya,
      isSuperAdmin: false,
      isAuthorizedAdmin: true,
      isAdminPortal: true,
      unit: unitKutahya112,
      authUser: { uid: 'inst_uid', email: institutionAdminKutahya.email, emailVerified: true },
      activeAssignmentId: 'assign_inst_kutahya112',
      knownUnits: allUnits,
    });
    assert.equal(instDirectorPerm.canSign, false);

    // Province admin WITH leave.approve_director CAN sign final director stage
    const provDirectorPerm = canUserSignCurrentStage({
      req: reqPendingDirector,
      workerName: 'Kütahya İl Yöneticisi',
      myAdminDoc: provinceAdminKutahya,
      isSuperAdmin: false,
      isAuthorizedAdmin: true,
      isAdminPortal: true,
      unit: unitKutahya112,
      authUser: { uid: 'prov_uid', email: provinceAdminKutahya.email, emailVerified: true },
      activeAssignmentId: 'assign_prov_kutahya',
      knownUnits: allUnits,
    });
    assert.equal(provDirectorPerm.canSign, true);

    // Already APPROVED request cannot be signed again (double-approval prevention)
    const alreadyApprovedPerm = canUserSignCurrentStage({
      req: { ...reqPendingDirector, status: 'APPROVED' },
      workerName: 'Kütahya İl Yöneticisi',
      myAdminDoc: provinceAdminKutahya,
      isSuperAdmin: false,
      isAuthorizedAdmin: true,
      isAdminPortal: true,
      unit: unitKutahya112,
      authUser: { uid: 'prov_uid', email: provinceAdminKutahya.email, emailVerified: true },
      activeAssignmentId: 'assign_prov_kutahya',
      knownUnits: allUnits,
    });
    assert.equal(alreadyApprovedPerm.canSign, false);
  });

  await runTest('10. Mevcut vardiya hesaplama motoru (shiftEngine.ts) bozulmadan çalışıyor', () => {
    const dates = expandDateRangeISO('2026-06-01', '2026-06-03');
    assert.deepEqual(dates, ['2026-06-01', '2026-06-02', '2026-06-03']);
    const cycle = getSecurityCycleOrder(5);
    assert.equal(cycle.length, 5);
  });

  console.log(`\n=== SONUÇ: ${passed} BAŞARILI, ${failed} BAŞARISIZ ===\n`);
  process.exit(failed > 0 ? 1 : 0);
}

void main();
