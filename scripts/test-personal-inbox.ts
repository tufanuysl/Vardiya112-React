import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { AuthorizedAdminDoc, InstitutionUnitDoc, UnitLeaveRequestDoc } from '../src/types';
import {
  addressedTo,
  inboxAction,
  inboxGroups,
  uniqueGroup,
  type InboxOwner,
} from '../src/utils/personalInboxPolicy';
const unit = {
  id: 'unitA',
  city: 'Ankara',
  unitCode: 'A112',
  institutionType: 'CAGRI_ALICI',
  numGroups: 2,
  groupNames: ['1. Grup', '2. Grup'],
  groupMembers: ['Ali Can', 'Ayşe Kaya, Işıl Çelik'],
} as InstitutionUnitDoc;
const owner: InboxOwner = {
  unitId: unit.id,
  name: 'Ayşe Kaya',
  uid: 'ayse',
  group: 1,
  preview: false,
  supervised: [],
};
const req = {
  unitId: unit.id,
  personName: 'Ali Can',
  requesterUid: 'ali',
  type: 'Nöbet Değişimi',
  groupIdx: 0,
  swapWithPerson: owner.name,
  partnerUid: owner.uid,
  partnerGroupIdx: 1,
  status: 'PENDING_PARTNER',
} as UnitLeaveRequestDoc;
const gs = { ...req, status: 'PENDING_GS' as const };
const task = {
  tier: 'GROUP_ADMIN',
  id: 'job',
  adminRole: 'GROUP_SUPERVISOR',
  city: unit.city,
  unitCode: unit.unitCode,
  unitId: unit.id,
  institutionType: unit.institutionType,
  permissions: ['leave.approve_gs'],
  groupIdx: 0,
  assignedByEmail: 'manager@example.org',
};
const admin = {
  name: owner.name,
  email: 'ayse@example.org',
  assignments: [task],
} as unknown as AuthorizedAdminDoc;
test('Karşı personel için UID, isim ve kurum birlikte eşleşmeli', () => {
  assert.ok(inboxAction(owner, req));
  for (const change of [{ uid: 'other' }, { name: 'Ali Can' }, { unitId: 'unitB' }, { uid: '' }])
    assert.ok(!inboxAction({ ...owner, ...change }, req));
  assert.ok(!inboxAction(owner, { ...req, partnerUid: '' }));
});
test('Hesapsız önizlemede başka personelin bildirimi gösterilmez', () => {
  const preview = { ...owner, uid: '', name: 'Işıl Çelik', preview: true };
  assert.equal(uniqueGroup(unit, preview.name), 1);
  assert.ok(!inboxAction(preview, req));
  const r = { ...req, swapWithPerson: preview.name, partnerUid: undefined };
  assert.ok(inboxAction(preview, r));
  assert.ok(!inboxAction(preview, { ...r, partnerGroupIdx: 0 }));
  assert.ok(!inboxAction(preview, gs));
  assert.ok(!inboxAction(null, r));
});
test('Grup sorumlusu sadece atandığı grubu görür', () => {
  const supervised = inboxGroups(unit, owner.name, admin);
  assert.deepEqual(supervised, [0]);
  assert.ok(inboxAction({ ...owner, supervised }, gs));
  assert.ok(!inboxAction({ ...owner, supervised: [1] }, gs));
  assert.deepEqual(inboxGroups(unit, 'Işıl Çelik', admin), []);
  assert.deepEqual(inboxGroups(unit, owner.name, { ...admin, suspended: true }), []);
  assert.deepEqual(
    inboxGroups(unit, owner.name, {
      ...admin,
      assignments: [{ ...admin.assignments![0], adminRole: 'TEST_ADMIN' }],
    }),
    [],
  );
});
test('Aynı talebi imzalamış kişi ikinci aşamada bildirim almaz', () => {
  const signed = {
    ...gs,
    approvals: { partner: { signerUid: owner.uid, approved: true } },
  } as UnitLeaveRequestDoc;
  assert.ok(!inboxAction({ ...owner, supervised: [0] }, signed));
  assert.ok(!inboxAction({ ...owner, supervised: [0] }, { ...gs, requesterUid: owner.uid }));
});
test('Ret ve kişisel dilekçe aynı isimli başka hesaba taşınmaz', () => {
  const rejected = { ...req, status: 'REJECTED' as const };
  assert.ok(!addressedTo(owner, rejected));
  assert.ok(addressedTo({ ...owner, name: 'Ali Can', uid: 'ali' }, rejected));
  assert.ok(!addressedTo({ ...owner, name: 'Ali Can' }, rejected));
  assert.ok(!addressedTo(owner, { ...req, partnerUid: 'other' }, true));
});
