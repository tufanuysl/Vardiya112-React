import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  activeAdminView,
  canDelegateAssignment,
  normalizeAuthorizedAdminDoc,
  getConservativeLegacyPermissionsForRole as defaults,
} from '../src/utils/adminPermissions';
import type { AdminScopedAssignment, AuthorizedAdminDoc } from '../src/types';

const parent: AdminScopedAssignment = {
  id: 'ankara',
  city: 'Ankara',
  unitCode: '',
  unitId: '',
  tier: 'PROVINCE_ADMIN',
  institutionType: 'ALL',
  adminRole: 'DIRECTOR',
  groupIdx: -1,
  permissions: ['admin.edit', 'admin.panel.access', 'shift.view'],
  assignedByEmail: 'root@example.org',
};
const child: AdminScopedAssignment = {
  ...parent,
  id: 'unit',
  unitCode: 'ANK112',
  unitId: 'ank112',
  tier: 'INSTITUTION_ADMIN',
  institutionType: 'CAGRI_ALICI',
  adminRole: 'UNIT_SUPERVISOR',
  permissions: ['shift.view'],
};
const account: AuthorizedAdminDoc = {
  email: 'caller@example.org',
  name: 'Ankara',
  institutionType: 'ALL',
  unitCode: '',
  addedByEmail: parent.assignedByEmail,
  assignments: [parent, child],
};
test('Kalite ve büro aynı izinlerle başlar', () =>
  assert.deepEqual(defaults('QUALITY_COORD'), defaults('BUREAU_ADMIN')));
test('Birim sorumlusunda grup ve vardiya izinleri var', () => {
  const perms = defaults('UNIT_SUPERVISOR');
  for (const p of defaults('GROUP_SUPERVISOR')) assert.ok(perms.includes(p));
  assert.ok(perms.includes('shift.edit') && !perms.includes('leave.approve_bureau'));
});
test('Test yöneticisi müdür onayı alamaz', () => {
  assert.ok(!defaults('TEST_ADMIN').includes('leave.approve_director'));
  assert.equal(
    canDelegateAssignment({
      callerIsSuperAdmin: true,
      candidateAssignment: {
        ...child,
        adminRole: 'TEST_ADMIN',
        permissions: ['leave.approve_director'],
      },
    }).allowed,
    false,
  );
});
test('Aktif görev görünümü kayıtlı görev sırasını değiştirmez', () => {
  const view = activeAdminView(account, child.id);
  assert.equal(view?.unitCode, child.unitCode);
  assert.deepEqual(view?.permissions, child.permissions);
  assert.equal(account.unitCode, '');
});
test('Askıda, süresi dolmuş veya henüz başlamamış hesap izin almaz', () => {
  for (const patch of [
    { suspended: true },
    { endsAtMs: Date.now() - 1 },
    { startsAtMs: Date.now() + 60000 },
  ])
    assert.deepEqual(
      normalizeAuthorizedAdminDoc({ ...account, ...patch }).effectiveAssignments,
      [],
    );
});
test('Düzenleme izni ekleme ve silme izni vermez', () => {
  for (const operation of ['admin.create', 'admin.edit', 'admin.delete'] as const)
    assert.equal(
      canDelegateAssignment({
        callerAdminDoc: account,
        callerEmail: account.email,
        activeCallerAssignmentId: parent.id,
        operation,
        candidateAssignment: child,
      }).allowed,
      operation === 'admin.edit',
    );
});
