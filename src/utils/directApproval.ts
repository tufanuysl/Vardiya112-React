import type { AuthorizedAdminDoc, InstitutionUnitDoc, UnitLeaveRequestDoc } from '../types.ts';
import { hasAdminPermission, normalizeAuthorizedAdminDoc } from './adminPermissions.ts';

export const DIRECT_LABEL = 'Doğrudan Müdür Onayı';

export function directStage(r: UnitLeaveRequestDoc) {
  return (r.status === 'PENDING_GS' || r.status === 'PENDING_BUREAU') &&
    !r.approvals?.director?.approved &&
    (r.type === 'İzin / Rapor' ||
      (r.type === 'Nöbet Değişimi' && r.approvals?.partner?.approved === true));
}

export function directlyApproved(r: UnitLeaveRequestDoc) {
  const stamp = r.approvals?.director;
  return r.status === 'APPROVED' && stamp?.approved === true &&
    (stamp.roleLabel === DIRECT_LABEL || stamp.roleLabel === 'Vekâleten • ' + DIRECT_LABEL);
}

export function bureauNoticeGroups(unit: InstitutionUnitDoc, admin: AuthorizedAdminDoc | null, assignmentId: string | null) {
  if (!admin) return [];
  const tasks = normalizeAuthorizedAdminDoc(admin, [unit]).effectiveAssignments.filter(t =>
    (!assignmentId || t.id === assignmentId) &&
    ['ADMIN', 'BUREAU_ADMIN', 'QUALITY_COORD'].includes(t.adminRole) &&
    t.permissions.includes('leave.approve_bureau'));
  return Array.from({ length: unit.numGroups }, (_, i) => i).filter(group =>
    tasks.some(t => hasAdminPermission({
      adminDoc: admin, userEmail: admin.email, targetUnit: unit, knownUnits: [unit],
      targetGroupIdx: group, activeAssignmentId: t.id, isSuperAdmin: false,
      permission: 'leave.approve_bureau',
    })));
}
