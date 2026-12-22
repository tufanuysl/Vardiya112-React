import type { AuthorizedAdminDoc, InstitutionUnitDoc, UnitLeaveRequestDoc } from '../types';
import {
  normalizeAuthorizedAdminDoc,
  normalizeUnitCodeKey,
  normalizeUnitIdKey,
  normalizeCityKeyTR,
} from './adminPermissions';
import { roster } from './delegationPolicy';

export interface InboxOwner {
  name: string;
  uid: string;
  group: number;
  unitId: string;
  preview: boolean;
  supervised: number[];
}

export function inboxGroups(
  unit: InstitutionUnitDoc,
  name: string,
  admin: AuthorizedAdminDoc | null,
) {
  if (!admin || !name || !same(admin.name, name)) return [];
  const tasks = normalizeAuthorizedAdminDoc(admin, [unit]).effectiveAssignments.filter(
    (t) =>
      (t.adminRole === 'GROUP_SUPERVISOR' || t.adminRole === 'UNIT_SUPERVISOR') &&
      t.permissions.includes('leave.approve_gs') &&
      t.city === normalizeCityKeyTR(unit.city) &&
      t.unitCode === normalizeUnitCodeKey(unit.unitCode) &&
      (!t.unitId || t.unitId === normalizeUnitIdKey(unit.id)),
  );
  return Array.from({ length: unit.numGroups }, (_, idx) => idx).filter((idx) =>
    tasks.some((t) =>
      t.tier === 'GROUP_ADMIN'
        ? t.groupIdx === idx
        : t.tier === 'INSTITUTION_ADMIN' && t.adminRole === 'UNIT_SUPERVISOR',
    ),
  );
}
function same(a: string | undefined, b: string) {
  return !!a && !!b && a.trim().toLocaleLowerCase('tr-TR') === b.trim().toLocaleLowerCase('tr-TR');
}
export function uniqueGroup(unit: InstitutionUnitDoc, name: string) {
  const matches = roster(unit).filter((p) => same(p.name, name));
  return matches.length === 1 ? matches[0].groupIdx : -1;
}
export function addressedTo(owner: InboxOwner | null, r: UnitLeaveRequestDoc, partner = false) {
  if (!owner || owner.unitId !== r.unitId || (partner && r.type !== 'Nöbet Değişimi')) return false;
  const uid = partner ? r.partnerUid : r.requesterUid;
  if (!same(partner ? r.swapWithPerson : r.personName, owner.name)) return false;
  if (uid) return owner.uid === uid;
  const group = partner ? r.partnerGroupIdx : r.groupIdx;
  return (
    owner.preview &&
    !owner.uid &&
    owner.group >= 0 &&
    (group == null || group === -1 || owner.group === group)
  );
}
export function inboxAction(owner: InboxOwner | null, r: UnitLeaveRequestDoc) {
  if (
    !owner ||
    !owner.name ||
    owner.unitId !== r.unitId ||
    same(r.personName, owner.name) ||
    (owner.uid &&
      (r.requesterUid === owner.uid ||
        Object.values(r.approvals ?? {}).some((a) => a?.approved && a.signerUid === owner.uid)))
  )
    return false;
  if (r.status === 'PENDING_PARTNER')
    return !r.approvals?.partner?.approved && addressedTo(owner, r, true);
  return (
    !!owner.uid &&
    (r.status === 'PENDING_GS' || r.status === 'PENDING') &&
    !r.approvals?.gs?.approved &&
    owner.supervised.includes(r.groupIdx)
  );
}
