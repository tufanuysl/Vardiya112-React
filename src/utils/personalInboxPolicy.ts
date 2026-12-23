import type { AuthorizedAdminDoc, InstitutionUnitDoc, UnitLeaveRequestDoc } from '../types';
import {
  isValidGroupIndex,
  normalizeAuthorizedAdminDoc,
  normalizeUnitCodeKey,
  normalizeUnitIdKey,
  normalizeCityKeyTR,
  normalizeInstitutionTypeKey,
  type UnitScopeReference,
} from './adminPermissions';
import { isPersonBasedInstitutionUnit } from '../shiftEngine';
import { roster } from './delegationPolicy';
import { gsSlotGroup, openGsSlots, signedOutsideGsStage } from './swapSupervisors';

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
  knownUnits: readonly UnitScopeReference[] = [],
  verifiedUid = '',
) {
  if (!admin || !name) return [];
  if (verifiedUid && admin.uid && admin.uid.trim() !== verifiedUid) return [];
  if (!same(admin.name, name) && !(verifiedUid && admin.uid?.trim() === verifiedUid)) return [];
  const mergedUnits = Array.from(
    new Map<string, UnitScopeReference>([[unit.id, unit], ...knownUnits.map((u) => [u.id, u] as const)]).values(),
  );
  const unitCity = normalizeCityKeyTR(unit.city);
  const unitCode = normalizeUnitCodeKey(unit.unitCode);
  const unitId = normalizeUnitIdKey(unit.id);
  const unitInstType = normalizeInstitutionTypeKey(unit.institutionType);
  const personBased = isPersonBasedInstitutionUnit(unit);
  const tasks = normalizeAuthorizedAdminDoc(admin, mergedUnits).effectiveAssignments.filter(
    (t) =>
      // Panel approval permissions alone never subscribe a personal inbox.
      ((t.tier === 'GROUP_ADMIN' && (t.adminRole === 'GROUP_SUPERVISOR' || t.adminRole === 'UNIT_SUPERVISOR')) ||
        (t.tier === 'INSTITUTION_ADMIN' && t.adminRole === 'UNIT_SUPERVISOR')) &&
      t.permissions.includes('leave.approve_gs') &&
      t.city === unitCity &&
      (t.unitId
          ? t.unitId === unitId
          : t.unitCode
            ? t.unitCode === unitCode
            : t.tier === 'INSTITUTION_ADMIN' &&
              t.institutionType !== 'ALL' &&
              t.institutionType === unitInstType) &&
      (t.tier !== 'GROUP_ADMIN' || isValidGroupIndex(t.groupIdx, unit.numGroups)),
  );
  return Array.from({ length: unit.numGroups }, (_, idx) => idx).filter((idx) =>
    tasks.some((t) =>
      t.tier === 'GROUP_ADMIN'
        ? personBased || t.groupIdx === idx
        : t.tier === 'INSTITUTION_ADMIN',
    ),
  );
}
function same(a: string | undefined, b: string) {
  const fold = (s: string) =>
    s
      .normalize('NFC')
      .trim()
      .replace(/\s+/g, ' ')
      .replace(/İ/g, 'i')
      .replace(/I/g, 'i')
      .replace(/ı/g, 'i')
      .replace(/Ş/g, 's')
      .replace(/ş/g, 's')
      .replace(/Ğ/g, 'g')
      .replace(/ğ/g, 'g')
      .replace(/Ü/g, 'u')
      .replace(/ü/g, 'u')
      .replace(/Ö/g, 'o')
      .replace(/ö/g, 'o')
      .replace(/Ç/g, 'c')
      .replace(/ç/g, 'c')
      .toLocaleLowerCase('tr-TR')
      .replace(/ı/g, 'i');
  return !!a && !!b && fold(a) === fold(b);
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
        signedOutsideGsStage(r, owner.uid)))
  )
    return false;
  if (r.status === 'PENDING_PARTNER')
    return !r.approvals?.partner?.approved && addressedTo(owner, r, true);
  return (
    !!owner.uid &&
    (r.status === 'PENDING_GS' || r.status === 'PENDING') &&
    openGsSlots(r).some((slot) => owner.supervised.includes(gsSlotGroup(r, slot)))
  );
}
