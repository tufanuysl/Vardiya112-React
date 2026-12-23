import { createContext, useContext, type RefObject } from 'react';
import { submitUnitLeaveRequestToCloud } from '../services/institutionUnitService';

type Request = Parameters<typeof submitUnitLeaveRequestToCloud>[0];
type Draft = Pick<Request, 'unitId' | 'personName' | 'groupIdx' | 'startDate' | 'endDate' | 'desc' | 'applicantTitle'>;
export type LeaveConfirmation = (draft: Draft) => Promise<boolean>;
export const PersonnelLeaveContext = createContext<RefObject<LeaveConfirmation | null> | null>(null);

export function useLeaveSubmission() {
  const confirmation = useContext(PersonnelLeaveContext);
  async function submitLeave(request: Request) {
    if (!confirmation) {
      await submitUnitLeaveRequestToCloud(request);
      return true;
    }
    if (request.type !== 'İzin / Rapor') {
      throw new Error('Personel önizlemesinde bu formdan yalnızca izin talebi gönderilebilir.');
    }
    if (request.attachmentDataUrl || request.attachmentName || request.attachmentType) {
      throw new Error('Vekâleten dosya eklenemez. Ekli raporu personel kendi hesabından göndermelidir.');
    }
    if (!confirmation.current) throw new Error('Vekâlet oturumu bulunamadı.');
    // Never forward the applicant's signature, credentials or attachments.
    const { unitId, personName, groupIdx, startDate, endDate, desc, applicantTitle } = request;
    return confirmation.current({ unitId, personName, groupIdx, startDate, endDate, desc, applicantTitle });
  }
  return { submitLeave, personnelPreview: !!confirmation };
}
