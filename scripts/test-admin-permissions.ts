process.env.SUPER_ADMIN_EMAIL = 'superadmin@vardiya112.test';
import assert from 'node:assert/strict';
import {
  AuthorizedAdminDoc,
  AdminScopedAssignment,
} from '../src/types';
import {
  UnitScopeReference,
  normalizeAuthorizedAdminDoc,
  resolveEffectivePermissions,
  hasAdminPermission,
  isScopeWithinParentScope,
  canDelegateAssignment,
} from '../src/utils/adminPermissions';

const SAMPLE_UNITS: UnitScopeReference[] = [
  {
    id: 'kutahya-kutahya-112',
    city: 'Kütahya',
    unitCode: 'KUTAHYA-112',
    institutionType: 'CAGRI_ALICI',
    numGroups: 5,
  },
  {
    id: 'kutahya-kutahya-guvenlik',
    city: 'Kütahya',
    unitCode: 'KUTAHYA-GUVENLIK',
    institutionType: 'GUVENLIK',
    numGroups: 4,
  },
  {
    id: 'manisa-manisa-112',
    city: 'Manisa',
    unitCode: 'MANISA-112',
    institutionType: 'CAGRI_ALICI',
    numGroups: 5,
  },
];

interface TestResult {
  id: number;
  name: string;
  passed: boolean;
  error?: string;
}

const results: TestResult[] = [];

function runTest(id: number, name: string, fn: () => void): void {
  try {
    fn();
    results.push({ id, name, passed: true });
    console.log(`✅ [TEST ${id}] PASS: ${name}`);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    results.push({ id, name, passed: false, error: msg });
    console.error(`❌ [TEST ${id}] FAIL: ${name}\n   -> ${msg}`);
  }
}

// 1. Eski AuthorizedAdminDoc kaydı okunabiliyor.
runTest(1, 'Eski AuthorizedAdminDoc kaydı yeni alanlar olmadan okunabiliyor', () => {
  const legacyUnitAdmin: AuthorizedAdminDoc = {
    email: 'guvenlik.sorumlusu@gmail.com',
    name: 'Güvenlik Sorumlusu',
    institutionType: 'GUVENLIK',
    unitCode: 'KUTAHYA-GUVENLIK',
    adminRole: 'UNIT_SUPERVISOR',
    addedByEmail: 'superadmin@vardiya112.test',
  };

  const normalized = normalizeAuthorizedAdminDoc(legacyUnitAdmin, SAMPLE_UNITS);
  assert.equal(normalized.isValidRecord, true);
  assert.equal(normalized.needsReview, false);
  assert.equal(normalized.resolvedTier, 'INSTITUTION_ADMIN');
  assert.equal(normalized.resolvedCity, 'KÜTAHYA');
  assert.equal(normalized.resolvedUnitId, 'kutahya-kutahya-guvenlik');
  assert.equal(normalized.effectiveAssignments.length, 1);
  assert.equal(
    hasAdminPermission({
      adminDoc: legacyUnitAdmin,
      permission: 'shift.edit',
      targetScope: { unitId: 'kutahya-kutahya-guvenlik' },
      knownUnits: SAMPLE_UNITS,
    }),
    true
  );
});

// 2. city ve unitCode bulunmayan kayıt yetki alamıyor.
runTest(2, 'city ve unitCode bulunmayan eski kayıt (DIRECTOR/BUREAU_ADMIN dahil) otomatik Türkiye geneli veya varsayılan il yetkisi alamıyor', () => {
  const ambiguousLegacyDirector: AuthorizedAdminDoc = {
    email: 'belirsiz.mudur@gmail.com',
    name: 'Eski Müdür Kaydı',
    institutionType: 'ALL',
    unitCode: '',
    adminRole: 'DIRECTOR',
    addedByEmail: 'superadmin@vardiya112.test',
  };

  const normalized = normalizeAuthorizedAdminDoc(ambiguousLegacyDirector, SAMPLE_UNITS);
  assert.equal(normalized.needsReview, true);
  assert.equal(normalized.status, 'AMBIGUOUS_NEEDS_REVIEW');
  assert.equal(normalized.effectiveAssignments.length, 0);

  const resKutahya = resolveEffectivePermissions({
    adminDoc: ambiguousLegacyDirector,
    targetScope: { city: 'Kütahya', unitId: 'kutahya-kutahya-112' },
    knownUnits: SAMPLE_UNITS,
  });
  assert.equal(resKutahya.allowed, false);
  assert.equal(resKutahya.needsReview, true);
  assert.equal(resKutahya.canAccessAdminPanel, false);
});

// 3. unitCode üzerinden il eşleştirmesi doğru çalışıyor.
runTest(3, 'city alanı olmayan eski kayıtta unitCode üzerinden kurumun ili doğru eşleştiriliyor', () => {
  const manisaLegacyAdmin: AuthorizedAdminDoc = {
    email: 'manisa.admin@gmail.com',
    name: 'Manisa Admin',
    institutionType: 'CAGRI_ALICI',
    unitCode: 'MANISA-112',
    adminRole: 'BUREAU_ADMIN',
    addedByEmail: 'superadmin@vardiya112.test',
  };

  const normalized = normalizeAuthorizedAdminDoc(manisaLegacyAdmin, SAMPLE_UNITS);
  assert.equal(normalized.needsReview, false);
  assert.equal(normalized.status, 'RESOLVED_BY_UNIT_CODE');
  assert.equal(normalized.resolvedCity, 'MANİSA');
  assert.equal(normalized.resolvedUnitId, 'manisa-manisa-112');
});

// 4. İl yöneticisi başka ilde işlem yapamıyor.
runTest(4, 'İl Yöneticisi kendi ilinde işlem yapabiliyor ancak başka ilde işlem yapamıyor', () => {
  const kutahyaProvinceAdmin: AuthorizedAdminDoc = {
    email: 'il.kutahya@gmail.com',
    name: 'Kütahya İl Yöneticisi',
    institutionType: 'ALL',
    unitCode: '',
    adminRole: 'DIRECTOR',
    hierarchyTier: 'PROVINCE_ADMIN',
    city: 'Kütahya',
    permissions: ['admin.panel.access', 'institution.view', 'shift.edit'],
    addedByEmail: 'superadmin@vardiya112.test',
  };

  // Kendi ili (Kütahya) -> true
  assert.equal(
    hasAdminPermission({
      adminDoc: kutahyaProvinceAdmin,
      permission: 'shift.edit',
      targetScope: { city: 'Kütahya', unitId: 'kutahya-kutahya-112' },
      knownUnits: SAMPLE_UNITS,
    }),
    true
  );

  // Başka il (Manisa) -> false
  assert.equal(
    hasAdminPermission({
      adminDoc: kutahyaProvinceAdmin,
      permission: 'shift.edit',
      targetScope: { city: 'Manisa', unitId: 'manisa-manisa-112' },
      knownUnits: SAMPLE_UNITS,
    }),
    false
  );
});

// 5. Kurum yöneticisi başka kuruma erişemiyor.
runTest(5, 'Kurum Yöneticisi aynı ilde bile olsa başka kuruma erişemiyor', () => {
  const guvenlikInstitutionAdmin: AuthorizedAdminDoc = {
    email: 'guvenlik.kurum@gmail.com',
    name: 'Güvenlik Kurum Yöneticisi',
    institutionType: 'GUVENLIK',
    unitCode: 'KUTAHYA-GUVENLIK',
    adminRole: 'UNIT_SUPERVISOR',
    hierarchyTier: 'INSTITUTION_ADMIN',
    city: 'Kütahya',
    permissions: ['admin.panel.access', 'personnel.view', 'personnel.edit'],
    addedByEmail: 'superadmin@vardiya112.test',
  };

  // Kendi kurumu (KUTAHYA-GUVENLIK) -> true
  assert.equal(
    hasAdminPermission({
      adminDoc: guvenlikInstitutionAdmin,
      permission: 'personnel.edit',
      targetScope: { unitId: 'kutahya-kutahya-guvenlik' },
      knownUnits: SAMPLE_UNITS,
    }),
    true
  );

  // Aynı ildeki başka kurum (KUTAHYA-112) -> false
  assert.equal(
    hasAdminPermission({
      adminDoc: guvenlikInstitutionAdmin,
      permission: 'personnel.edit',
      targetScope: { unitId: 'kutahya-kutahya-112' },
      knownUnits: SAMPLE_UNITS,
    }),
    false
  );
});

// 6. Grup yöneticisi başka grubu yönetemiyor.
runTest(6, 'Grup Yöneticisi yalnızca atanmış olduğu nöbet grubunda işlem yapabiliyor, başka grubu yönetemiyor', () => {
  const group2Admin: AuthorizedAdminDoc = {
    email: 'gs.grup2@gmail.com',
    name: '2. Grup Sorumlusu',
    institutionType: 'CAGRI_ALICI',
    unitCode: 'KUTAHYA-112',
    adminRole: 'GROUP_SUPERVISOR',
    hierarchyTier: 'GROUP_ADMIN',
    city: 'Kütahya',
    assignedGroupIdx: 1, // 0-tabanlı 1 = 2. Grup
    permissions: ['leave.approve_gs', 'personnel.view'],
    addedByEmail: 'superadmin@vardiya112.test',
  };

  // Kendi grubu (groupIdx: 1) -> true
  assert.equal(
    hasAdminPermission({
      adminDoc: group2Admin,
      permission: 'leave.approve_gs',
      targetScope: { unitId: 'kutahya-kutahya-112', groupIdx: 1 },
      knownUnits: SAMPLE_UNITS,
    }),
    true
  );

  // Aynı kurumdaki başka grup (groupIdx: 0) -> false
  assert.equal(
    hasAdminPermission({
      adminDoc: group2Admin,
      permission: 'leave.approve_gs',
      targetScope: { unitId: 'kutahya-kutahya-112', groupIdx: 0 },
      knownUnits: SAMPLE_UNITS,
    }),
    false
  );

  // Grup belirtilmeyen kurum geneli işlem -> false
  assert.equal(
    hasAdminPermission({
      adminDoc: group2Admin,
      permission: 'personnel.view',
      targetScope: { unitId: 'kutahya-kutahya-112' },
      knownUnits: SAMPLE_UNITS,
    }),
    false
  );
});

// 7. Yetkisi olmayan kullanıcı yönetici paneline giremiyor (ve personnel.view, personnel.edit yetkisini otomatik vermiyor).
runTest(7, 'Yetkisi olmayan kullanıcı yönetici paneline giremiyor ve yetkiler birbirini otomatik açmıyor', () => {
  assert.equal(
    hasAdminPermission({
      adminDoc: null,
      isSuperAdmin: false,
      userEmail: 'standart.personel@gmail.com',
      permission: 'admin.panel.access',
      knownUnits: SAMPLE_UNITS,
    }),
    false
  );

  const viewOnlyAdmin: AuthorizedAdminDoc = {
    email: 'izleyici@gmail.com',
    name: 'Sadece Görüntüleyen',
    institutionType: 'CAGRI_ALICI',
    unitCode: 'KUTAHYA-112',
    hierarchyTier: 'INSTITUTION_ADMIN',
    city: 'Kütahya',
    permissions: ['personnel.view'],
    addedByEmail: 'superadmin@vardiya112.test',
  };

  assert.equal(
    hasAdminPermission({
      adminDoc: viewOnlyAdmin,
      permission: 'personnel.view',
      targetScope: { unitId: 'kutahya-kutahya-112' },
      knownUnits: SAMPLE_UNITS,
    }),
    true
  );
  // personnel.view verilmesi personnel.edit veya admin.panel.access yetkisini otomatik vermez
  assert.equal(
    hasAdminPermission({
      adminDoc: viewOnlyAdmin,
      permission: 'personnel.edit',
      targetScope: { unitId: 'kutahya-kutahya-112' },
      knownUnits: SAMPLE_UNITS,
    }),
    false
  );
  assert.equal(
    hasAdminPermission({
      adminDoc: viewOnlyAdmin,
      permission: 'admin.panel.access',
      targetScope: { unitId: 'kutahya-kutahya-112' },
      knownUnits: SAMPLE_UNITS,
    }),
    false
  );
});

// 8. admin.panel.access olmadan grup yöneticisi panel erişimi alamıyor.
runTest(8, 'admin.panel.access açıkça tanımlanmadan Grup Yöneticisi yönetici paneli erişimi alamıyor', () => {
  const legacyGsDoc: AuthorizedAdminDoc = {
    email: 'gs1@gmail.com',
    name: '1. Grup GS',
    institutionType: 'CAGRI_ALICI',
    unitCode: 'KUTAHYA-112',
    adminRole: 'GROUP_SUPERVISOR',
    assignedGroupIdx: 0,
    addedByEmail: 'superadmin@vardiya112.test',
  };

  const resWithoutPanel = resolveEffectivePermissions({
    adminDoc: legacyGsDoc,
    targetScope: { unitId: 'kutahya-kutahya-112', groupIdx: 0 },
    knownUnits: SAMPLE_UNITS,
  });
  assert.equal(resWithoutPanel.allowed, true);
  assert.equal(resWithoutPanel.permissions.has('leave.approve_gs'), true);
  assert.equal(resWithoutPanel.canAccessAdminPanel, false);
  assert.equal(
    hasAdminPermission({
      adminDoc: legacyGsDoc,
      permission: 'admin.panel.access',
      knownUnits: SAMPLE_UNITS,
    }),
    false
  );

  // Açıkça admin.panel.access tanımlanırsa panel erişimi açılır
  const explicitPanelGsDoc: AuthorizedAdminDoc = {
    ...legacyGsDoc,
    hierarchyTier: 'GROUP_ADMIN',
    city: 'Kütahya',
    permissions: ['admin.panel.access', 'leave.approve_gs', 'personnel.view'],
  };
  assert.equal(
    hasAdminPermission({
      adminDoc: explicitPanelGsDoc,
      permission: 'admin.panel.access',
      targetScope: { unitId: 'kutahya-kutahya-112', groupIdx: 0 },
      knownUnits: SAMPLE_UNITS,
    }),
    true
  );
});

// 9. leave.approve_director olmadan son onay verilemiyor.
runTest(9, 'leave.approve_director yetkisi olmayan yönetici (leave.approve veya leave.approve_bureau olsa bile) Müdür son onayı veremiyor', () => {
  const bureauAdminDoc: AuthorizedAdminDoc = {
    email: 'idari.buro@gmail.com',
    name: 'İdari Büro Sorumlusu',
    institutionType: 'CAGRI_ALICI',
    unitCode: 'KUTAHYA-112',
    adminRole: 'BUREAU_ADMIN',
    hierarchyTier: 'INSTITUTION_ADMIN',
    city: 'Kütahya',
    permissions: ['admin.panel.access', 'leave.view', 'leave.approve', 'leave.approve_bureau'],
    addedByEmail: 'superadmin@vardiya112.test',
  };

  assert.equal(
    hasAdminPermission({
      adminDoc: bureauAdminDoc,
      permission: 'leave.approve_bureau',
      targetScope: { unitId: 'kutahya-kutahya-112' },
      knownUnits: SAMPLE_UNITS,
    }),
    true
  );
  assert.equal(
    hasAdminPermission({
      adminDoc: bureauAdminDoc,
      permission: 'leave.approve_director',
      targetScope: { unitId: 'kutahya-kutahya-112' },
      knownUnits: SAMPLE_UNITS,
    }),
    false
  );
});

// 10. Yönetici kendisinde olmayan yetkiyi devredemiyor.
runTest(10, 'Üst yönetici kendisinde bulunmayan bir yetkiyi alt yöneticiye devredemiyor', () => {
  const parentInstitutionAdmin: AuthorizedAdminDoc = {
    email: 'kurum.yoneticisi@gmail.com',
    name: 'Kurum Yöneticisi',
    institutionType: 'CAGRI_ALICI',
    unitCode: 'KUTAHYA-112',
    adminRole: 'UNIT_SUPERVISOR',
    hierarchyTier: 'INSTITUTION_ADMIN',
    city: 'Kütahya',
    permissions: ['admin.panel.access', 'admin.create', 'personnel.view', 'personnel.edit'],
    addedByEmail: 'superadmin@vardiya112.test',
  };

  // Kendisinde olmayan 'leave.approve_director' ve 'shift.delete' yetkisini devretmeye çalışıyor -> reddedilmeli
  const escalatedCandidate: AdminScopedAssignment = {
    id: 'assign_sub_1',
    tier: 'GROUP_ADMIN',
    adminRole: 'GROUP_SUPERVISOR',
    city: 'Kütahya',
    unitId: 'kutahya-kutahya-112',
    unitCode: 'KUTAHYA-112',
    institutionType: 'CAGRI_ALICI',
    groupIdx: 0,
    permissions: ['personnel.view', 'leave.approve_director'],
    assignedByEmail: 'kurum.yoneticisi@gmail.com',
  };

  const checkEscalated = canDelegateAssignment({
    callerAdminDoc: parentInstitutionAdmin,
    callerEmail: parentInstitutionAdmin.email,
    candidateAssignment: escalatedCandidate,
    knownUnits: SAMPLE_UNITS,
  });
  assert.equal(checkEscalated.canDelegate, false);

  // Yalnızca kendisinde bulunan yetkilerin alt kümesini devrederse -> kabul edilmeli
  const validSubCandidate: AdminScopedAssignment = {
    ...escalatedCandidate,
    permissions: ['personnel.view'],
  };
  const checkValid = canDelegateAssignment({
    callerAdminDoc: parentInstitutionAdmin,
    callerEmail: parentInstitutionAdmin.email,
    candidateAssignment: validSubCandidate,
    knownUnits: SAMPLE_UNITS,
  });
  assert.equal(checkValid.canDelegate, true);
});

// 11. Yönetici kendi kapsamı dışında veya kendi seviyesinin üstünde atama yapamıyor.
runTest(11, 'Yönetici kendi il/kurum kapsamı dışında veya kendi hiyerarşik seviyesinin üstünde atama yapamıyor', () => {
  const kutahyaUnitAdmin: AuthorizedAdminDoc = {
    email: 'kutahya.cagri.admin@gmail.com',
    name: 'Kütahya Çağrı Yöneticisi',
    institutionType: 'CAGRI_ALICI',
    unitCode: 'KUTAHYA-112',
    adminRole: 'DIRECTOR',
    hierarchyTier: 'INSTITUTION_ADMIN',
    city: 'Kütahya',
    permissions: ['admin.panel.access', 'admin.create', 'personnel.view', 'shift.view'],
    addedByEmail: 'superadmin@vardiya112.test',
  };

  // Başka kuruma (KUTAHYA-GUVENLIK) atama girişimi -> false
  const crossUnitCandidate: AdminScopedAssignment = {
    id: 'cross_unit',
    tier: 'GROUP_ADMIN',
    adminRole: 'GROUP_SUPERVISOR',
    city: 'Kütahya',
    unitId: 'kutahya-kutahya-guvenlik',
    unitCode: 'KUTAHYA-GUVENLIK',
    institutionType: 'GUVENLIK',
    groupIdx: 0,
    permissions: ['personnel.view'],
    assignedByEmail: kutahyaUnitAdmin.email,
  };
  assert.equal(
    canDelegateAssignment({
      callerAdminDoc: kutahyaUnitAdmin,
      callerEmail: kutahyaUnitAdmin.email,
      candidateAssignment: crossUnitCandidate,
      knownUnits: SAMPLE_UNITS,
    }).canDelegate,
    false
  );

  // Kendi seviyesinin üstünde (PROVINCE_ADMIN) atama girişimi -> false
  const higherTierCandidate: AdminScopedAssignment = {
    id: 'higher_tier',
    tier: 'PROVINCE_ADMIN',
    adminRole: 'DIRECTOR',
    city: 'Kütahya',
    unitId: '',
    unitCode: '',
    institutionType: 'ALL',
    groupIdx: -1,
    permissions: ['personnel.view'],
    assignedByEmail: kutahyaUnitAdmin.email,
  };
  assert.equal(
    canDelegateAssignment({
      callerAdminDoc: kutahyaUnitAdmin,
      callerEmail: kutahyaUnitAdmin.email,
      candidateAssignment: higherTierCandidate,
      knownUnits: SAMPLE_UNITS,
    }).canDelegate,
    false
  );

  // isScopeWithinParentScope doğrudan kontrolü (Kütahya ili Manisa ilini kapsamaz)
  const scopeComp = isScopeWithinParentScope({
    parentTier: 'PROVINCE_ADMIN',
    parentScope: { city: 'Kütahya' },
    childTier: 'INSTITUTION_ADMIN',
    childScope: { city: 'Manisa', unitId: 'manisa-manisa-112' },
    knownUnits: SAMPLE_UNITS,
  });
  assert.equal(scopeComp.withinScope, false);
});

// 12. Çoklu atamalarda aktif kapsam dışındaki yetkiler kullanılamıyor.
runTest(12, 'Çoklu atamalarda A kurumundaki personnel.edit ile B kurumundaki shift.view/shift.edit birbirine karışmıyor', () => {
  const multiAssignedAdmin: AuthorizedAdminDoc = {
    email: 'coklu.gorev@gmail.com',
    name: 'Çoklu Görevli Yönetici',
    institutionType: 'CAGRI_ALICI',
    unitCode: 'KUTAHYA-112',
    adminRole: 'ADMIN',
    addedByEmail: 'superadmin@vardiya112.test',
    assignments: [
      {
        id: 'assign_unit_a',
        tier: 'INSTITUTION_ADMIN',
        adminRole: 'ADMIN',
        city: 'Kütahya',
        unitId: 'kutahya-kutahya-112',
        unitCode: 'KUTAHYA-112',
        institutionType: 'CAGRI_ALICI',
        groupIdx: -1,
        permissions: ['admin.panel.access', 'personnel.view', 'personnel.edit'],
        assignedByEmail: 'superadmin@vardiya112.test',
      },
      {
        id: 'assign_unit_b',
        tier: 'INSTITUTION_ADMIN',
        adminRole: 'ADMIN',
        city: 'Kütahya',
        unitId: 'kutahya-kutahya-guvenlik',
        unitCode: 'KUTAHYA-GUVENLIK',
        institutionType: 'GUVENLIK',
        groupIdx: -1,
        permissions: ['admin.panel.access', 'shift.view', 'shift.edit'],
        assignedByEmail: 'superadmin@vardiya112.test',
      },
    ],
  };

  // A kurumunda (kutahya-kutahya-112) personnel.edit VAR, ancak B kurumundaki shift.edit veya shift.view YOK
  assert.equal(
    hasAdminPermission({
      adminDoc: multiAssignedAdmin,
      permission: 'personnel.edit',
      targetScope: { unitId: 'kutahya-kutahya-112' },
      knownUnits: SAMPLE_UNITS,
    }),
    true
  );
  assert.equal(
    hasAdminPermission({
      adminDoc: multiAssignedAdmin,
      permission: 'shift.edit',
      targetScope: { unitId: 'kutahya-kutahya-112' },
      knownUnits: SAMPLE_UNITS,
    }),
    false
  );
  assert.equal(
    hasAdminPermission({
      adminDoc: multiAssignedAdmin,
      permission: 'shift.view',
      targetScope: { unitId: 'kutahya-kutahya-112' },
      knownUnits: SAMPLE_UNITS,
    }),
    false
  );

  // Aktif atama assign_unit_a iken B kurumunda işlem yapılamaz
  assert.equal(
    hasAdminPermission({
      adminDoc: multiAssignedAdmin,
      permission: 'shift.edit',
      targetScope: {
        unitId: 'kutahya-kutahya-guvenlik',
        activeAssignmentId: 'assign_unit_a',
      },
      knownUnits: SAMPLE_UNITS,
    }),
    false
  );
});

// 13. Bilinmeyen yetkiler reddediliyor.
runTest(13, 'Tanımsız / bilinmeyen yetki anahtarları hem kontrol sırasında hem normalizasyonda reddediliyor', () => {
  const validAdmin: AuthorizedAdminDoc = {
    email: 'valid.admin@gmail.com',
    name: 'Geçerli Admin',
    institutionType: 'CAGRI_ALICI',
    unitCode: 'KUTAHYA-112',
    hierarchyTier: 'INSTITUTION_ADMIN',
    city: 'Kütahya',
    permissions: ['admin.panel.access', 'personnel.view'],
    addedByEmail: 'superadmin@vardiya112.test',
  };

  assert.equal(
    hasAdminPermission({
      adminDoc: validAdmin,
      permission: 'personnel.hack_database',
      targetScope: { unitId: 'kutahya-kutahya-112' },
      knownUnits: SAMPLE_UNITS,
    }),
    false
  );

  const poisonedAdmin: AuthorizedAdminDoc = {
    ...validAdmin,
    permissions: ['personnel.view', 'unknown.super_power' as never],
  };
  const normPoisoned = normalizeAuthorizedAdminDoc(poisonedAdmin, SAMPLE_UNITS);
  assert.equal(normPoisoned.needsReview, true);
  assert.equal(normPoisoned.effectiveAssignments.length, 0);
});

// 14. Geçersiz groupIdx reddediliyor.
runTest(14, 'Tam sayı olmayan, negatif, >9 veya kurumun grup sayısını (numGroups) aşan groupIdx değerleri reddediliyor', () => {
  // KUTAHYA-GUVENLIK 4 grupludur (numGroups: 4 -> geçerli indeksler 0, 1, 2, 3). groupIdx: 4 reddedilmeli!
  const outOfBoundsGroupAdmin: AuthorizedAdminDoc = {
    email: 'gs.out@gmail.com',
    name: 'Geçersiz Grup GS',
    institutionType: 'GUVENLIK',
    unitCode: 'KUTAHYA-GUVENLIK',
    adminRole: 'GROUP_SUPERVISOR',
    hierarchyTier: 'GROUP_ADMIN',
    city: 'Kütahya',
    assignedGroupIdx: 4, // 4 >= numGroups(4) -> geçersiz!
    addedByEmail: 'superadmin@vardiya112.test',
  };

  const normOut = normalizeAuthorizedAdminDoc(outOfBoundsGroupAdmin, SAMPLE_UNITS);
  assert.equal(normOut.needsReview, true);
  assert.equal(normOut.effectiveAssignments.length, 0);

  // Ondalıklı (1.5) veya negatif (-2) groupIdx kontrolü
  const floatGroupAdmin: AuthorizedAdminDoc = {
    ...outOfBoundsGroupAdmin,
    assignedGroupIdx: 1.5,
  };
  assert.equal(normalizeAuthorizedAdminDoc(floatGroupAdmin, SAMPLE_UNITS).needsReview, true);

  // Hedef kapsamda geçersiz groupIdx (ör. 12) ile çağrı yapıldığında reddedilmeli
  assert.equal(
    hasAdminPermission({
      isSuperAdmin: true,
      userEmail: 'superadmin@vardiya112.test',
      permission: 'shift.view',
      targetScope: { unitId: 'kutahya-kutahya-112', groupIdx: 12, unitNumGroups: 5 },
      knownUnits: SAMPLE_UNITS,
    }),
    false
  );
});

// 15. Yetki normalizasyonu mevcut eski rol alanlarını değiştirmiyor.
runTest(15, 'Yetki normalizasyonu orijinal AuthorizedAdminDoc nesnesini ve eski adminRole/unitCode/institutionType alanlarını kesinlikle değiştirmiyor', () => {
  const originalDoc: AuthorizedAdminDoc = {
    email: 'korunan.kayit@gmail.com',
    name: 'Korunan Kayıt',
    institutionType: 'TEKNIK',
    unitCode: 'KUTAHYA-112',
    adminRole: 'QUALITY_COORD',
    assignedGroupIdx: -1,
    addedByEmail: 'superadmin@vardiya112.test',
  };
  const snapshotBefore = JSON.stringify(originalDoc);

  const normalized = normalizeAuthorizedAdminDoc(originalDoc, SAMPLE_UNITS);
  const snapshotAfter = JSON.stringify(originalDoc);

  assert.equal(snapshotAfter, snapshotBefore);
  assert.equal(originalDoc.adminRole, 'QUALITY_COORD');
  assert.equal(originalDoc.institutionType, 'TEKNIK');
  assert.equal(originalDoc.unitCode, 'KUTAHYA-112');
  assert.equal(normalized.rawDoc?.adminRole, 'QUALITY_COORD');
  assert.equal(normalized.effectiveAssignments[0]?.adminRole, 'QUALITY_COORD');
});

const failed = results.filter((r) => !r.passed);
console.log('\n============================================================');
console.log(`TOPLAM TEST: ${results.length} | BAŞARILI: ${results.length - failed.length} | BAŞARISIZ: ${failed.length}`);
console.log('============================================================');

if (failed.length > 0) {
  process.exit(1);
}
