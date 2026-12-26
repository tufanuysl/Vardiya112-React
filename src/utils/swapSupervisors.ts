import type { InstitutionUnitDoc, UnitLeaveRequestDoc } from '../types.ts';
import { isPersonBasedInstitutionUnit } from '../shiftEngine.ts';

export type GsSlot = 'gs' | 'partnerGs';
type SwapFields = Pick<UnitLeaveRequestDoc, 'type' | 'groupIdx' | 'partnerGroupIdx'>;

/** A swap between two shift groups needs the supervisor of both groups. */
export function needsPartnerGs(r: SwapFields, unit?: Partial<InstitutionUnitDoc> | null): boolean {
  return (
    r.type === 'Nöbet Değişimi' &&
    typeof r.partnerGroupIdx === 'number' &&
    r.partnerGroupIdx >= 0 &&
    r.partnerGroupIdx !== r.groupIdx &&
    // One supervisor covers every group of a person-based unit.
    !(unit && isPersonBasedInstitutionUnit(unit as InstitutionUnitDoc))
  );
}

/** Supervisor signatures the request is still waiting for. They may arrive in any order. */
export function openGsSlots(
  r: SwapFields & Pick<UnitLeaveRequestDoc, 'approvals' | 'status'>,
  unit?: Partial<InstitutionUnitDoc> | null,
): GsSlot[] {
  const slots: GsSlot[] = needsPartnerGs(r, unit) ? ['gs', 'partnerGs'] : ['gs'];
  const open = slots.filter((slot) => !r.approvals?.[slot]?.approved);
  // A group transfer after the first signature can leave both people in one group; the
  // second signature still completes the stage.
  if (!open.length && r.status === 'PENDING_GS' && r.type === 'Nöbet Değişimi' &&
      (r.partnerGroupIdx ?? -1) >= 0 && !r.approvals?.partnerGs?.approved) {
    return ['partnerGs'];
  }
  return open;
}

export function gsSlotGroup(r: SwapFields, slot: GsSlot): number {
  return slot === 'partnerGs' ? r.partnerGroupIdx! : r.groupIdx;
}

/** At the supervisor stage, signing for one group does not rule out signing for the other. */
export function signedOutsideGsStage(
  r: Pick<UnitLeaveRequestDoc, 'status' | 'approvals'>,
  uid: string | null | undefined,
  direct = false,
): boolean {
  return Boolean(uid) && Object.entries(r.approvals ?? {}).some(
    ([key, stamp]) =>
      stamp?.signerUid === uid &&
      !(!direct && r.status === 'PENDING_GS' && (key === 'gs' || key === 'partnerGs')),
  );
}
