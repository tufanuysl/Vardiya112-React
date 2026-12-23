import { directStage, DIRECT_LABEL } from './directApproval.ts';
import type { UnitLeaveRequestDoc, InstitutionUnitDoc, AuthorizedAdminDoc } from '../types.ts';
import { hasAdminPermission } from './adminPermissions.ts';
import { resolveSlotPersonnelList } from './rosterIdentity.ts';
import { gsSlotGroup, openGsSlots } from './swapSupervisors.ts';

export interface DelegateTarget {
  unitId: string;
  person?: string;
  email?: string;
  assignmentId?: string;
}
export interface Mandate {
  session: string;
  expires: number;
  targetUid: string;
  rosterGroup?: number;
  name: string;
  email: string;
  assignmentId: string;
  personnel: boolean;
  admin: AuthorizedAdminDoc | null;
}
export const steps = {
  PENDING_PARTNER: ['partner', 'PENDING_GS', 'Karşı personel'],
  PENDING_GS: ['gs', 'PENDING_BUREAU', 'Grup sorumlusu'],
  PENDING_BUREAU: ['bureau', 'PENDING_DIRECTOR', 'İdari büro'],
  PENDING_DIRECTOR: ['director', 'APPROVED', 'Müdür'],
} as const;
export function roster(unit: InstitutionUnitDoc) {
  return Array.from({ length: unit.numGroups }, (_, groupIdx) =>
    resolveSlotPersonnelList(unit.groupNames?.[groupIdx], unit.groupMembers?.[groupIdx]).map(
      (name) => ({ name, groupIdx }),
    ),
  ).flat();
}
export function entitled(
  m: Mandate,
  unit: InstitutionUnitDoc,
  groupIdx: number,
  permission: string,
) {
  return Boolean(
    m.admin &&
      hasAdminPermission({
        user: { uid: m.targetUid, email: m.email, emailVerified: true },
        adminDoc: m.admin,
        activeAssignmentId: m.assignmentId || null,
        targetUnit: unit,
        targetGroupIdx: groupIdx,
        permission,
        knownUnits: [unit],
        isSuperAdmin: false,
      }),
  );
}
export function decision(
  m: Mandate,
  unit: InstitutionUnitDoc,
  r: UnitLeaveRequestDoc,
  actor: string,
  direct = false,
) {
  if (
    r.unitId !== unit.id ||
    !r.requesterUid ||
    [actor, m.targetUid].includes(r.requesterUid) ||
    !['Nöbet Değişimi', 'İzin / Rapor'].includes(r.type) ||
    !Number.isInteger(r.groupIdx) ||
    r.groupIdx < 0 ||
    r.groupIdx >= unit.numGroups
  )
    return null;
  const swap = r.type === 'Nöbet Değişimi';
  const a = r.approvals ?? {};
  if (Object.values(a).some((s) => s?.approved && [actor, m.targetUid].includes(s.signerUid)))
    return null;
  if (direct) {
    if (m.personnel || !m.targetUid || !directStage(r) ||
        !entitled(m, unit, r.groupIdx, 'leave.approve_director')) return null;
    return { key: 'director' as const, next: 'APPROVED' as const, label: DIRECT_LABEL, group: r.groupIdx };
  }
  if (r.status === 'PENDING_PARTNER') {
    if (
      !swap ||
      !m.personnel ||
      (r.partnerUid || '') !== m.targetUid ||
      (!m.targetUid &&
        (m.rosterGroup == null ||
          m.rosterGroup < 0 ||
          r.personName === m.name ||
          (r.partnerGroupIdx != null &&
            r.partnerGroupIdx >= 0 &&
            r.partnerGroupIdx !== m.rosterGroup))) ||
      r.swapWithPerson !== m.name ||
      a.partner?.approved
    )
      return null;
  } else {
    if (!m.targetUid) return null;
    if (swap && !a.partner?.approved) return null;
    if (r.status === 'PENDING_GS') {
      const open = openGsSlots(r, unit);
      const slot = open.find((s) => entitled(m, unit, gsSlotGroup(r, s), 'leave.approve_gs'));
      if (!slot) return null;
      return {
        key: slot,
        next: open.length > 1 ? ('PENDING_GS' as const) : ('PENDING_BUREAU' as const),
        label: slot === 'gs' ? steps.PENDING_GS[2] : 'Karşı grup sorumlusu',
        group: gsSlotGroup(r, slot),
      };
    } else if (r.status === 'PENDING_BUREAU') {
      if (
        m.personnel ||
        !a.gs?.approved ||
        a.quality?.approved ||
        a.bureau?.approved ||
        !entitled(m, unit, r.groupIdx, 'leave.approve_bureau')
      )
        return null;
    } else if (r.status === 'PENDING_DIRECTOR') {
      if (
        m.personnel ||
        !a.gs?.approved ||
        !(swap ? a.bureau : a.quality)?.approved ||
        a.director?.approved ||
        !entitled(m, unit, r.groupIdx, 'leave.approve_director')
      )
        return null;
    } else return null;
  }
  const [key, next, label] = steps[r.status];
  return { key: key === 'bureau' && !swap ? ('quality' as const) : key, next, label, group: r.groupIdx };
}
