import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import type { AppSettings, AuthorizedAdminDoc, InstitutionUnitDoc, UnitLeaveRequestDoc } from '../types';
import { canUserSignCurrentStage } from '../utils/approvalWorkflow';
import {
  advanceUnitLeaveRequestStageInCloud,
  getActiveAdminAssignmentId,
  isPreviewReadOnlyLocked,
  rejectOrDeleteUnitLeaveRequestInCloud,
} from '../services/institutionUnitService';
import { resolvePrivateAttachmentDownloadUrl } from '../services/privateAttachmentService';
import { isPersonBasedInstitutionUnit, isSamePersonNameTR } from '../shiftEngine';
import { useBackLayer } from './admin/backLayers';
import { RequestDetail, type RequestDetailContext } from './admin/RequestDetail';
import { publishedSchedule } from './admin/schedule';
import { plainError, stagePlace } from './admin/tr';
import { useWide } from './admin/ui';
import { DocumentViewerModal, type PreviewDocumentItem } from './DocumentViewerModal';

interface RequestApprovalDrawerModalProps {
  requestDoc: UnitLeaveRequestDoc;
  settings: AppSettings;
  unit?: InstitutionUnitDoc | null;
  knownUnits?: InstitutionUnitDoc[];
  authorizedAdmins?: AuthorizedAdminDoc[];
  isLight: boolean;
  currentSignerName: string;
  myAdminDoc?: AuthorizedAdminDoc | null;
  isSuperAdmin?: boolean;
  isAuthorizedAdmin?: boolean;
  isAdminPortal?: boolean;
  readOnlyPreview?: boolean;
  fallbackGroupMembers?: string[] | null;
  fallbackGroupNames?: string[] | null;
  onTriggerToast?: (title: string, message: string) => void;
  onClose: () => void;
}

const NO_ADMINS: AuthorizedAdminDoc[] = [];

/** Personelin kendi talebini izlediği, karşı personelin ve grup sorumlusunun onay verdiği pencere. */
export const RequestApprovalDrawerModal: React.FC<RequestApprovalDrawerModalProps> = ({
  requestDoc,
  settings,
  unit = null,
  knownUnits,
  authorizedAdmins = NO_ADMINS,
  isLight,
  currentSignerName,
  myAdminDoc = null,
  isSuperAdmin = false,
  isAuthorizedAdmin = false,
  isAdminPortal = false,
  readOnlyPreview = false,
  fallbackGroupMembers = null,
  fallbackGroupNames = null,
  onTriggerToast,
  onClose,
}) => {
  const wide = useWide();
  const [photo, setPhoto] = useState<PreviewDocumentItem | null>(null);
  useBackLayer(Boolean(photo), () => setPhoto(null));

  const signerName = currentSignerName || 'Yetkili';
  const activeAssignmentId = isAdminPortal ? getActiveAdminAssignmentId() : null;
  const units = knownUnits?.length ? (unit && !knownUnits.some((u) => u.id === unit.id) ? [unit, ...knownUnits] : knownUnits) : unit ? [unit] : undefined;
  const toast = (title: string, message: string) => onTriggerToast?.(title, message);

  const permissionFor: RequestDetailContext['permissionFor'] = (req) =>
    canUserSignCurrentStage({
      req,
      workerName: currentSignerName,
      myAdminDoc,
      isSuperAdmin,
      isAuthorizedAdmin,
      isAdminPortal,
      unit,
      activeAssignmentId,
      knownUnits: units,
      fallbackGroupMembers,
      fallbackGroupNames,
      authorizedAdmins,
    });

  const context: RequestDetailContext = {
    signerName,
    permissionFor,
    approveRequest: async (req, { direct = false, signatureDataUrl } = {}) => {
      const permission = permissionFor(req);
      try {
        const res = await advanceUnitLeaveRequestStageInCloud({
          reqDoc: req,
          signerName,
          signatureDataUrl: signatureDataUrl || undefined,
          forceFinalApprove: direct,
          isAdminPortal,
          overrideNextStatus: direct ? undefined : permission.personalNextStatus,
          overrideApprovalKey: direct ? undefined : permission.personalApprovalKey,
          unit,
          myAdminDoc,
          activeAssignmentId,
        });
        toast(
          'Onayladın',
          res.nextStatus === 'APPROVED'
            ? `${req.personName} için kayıt çizelgeye işlendi.`
            : `${req.personName} için sıradaki onay: ${stagePlace(res.nextStatus, isPersonBasedInstitutionUnit(unit)).toLocaleLowerCase('tr-TR')}.`
        );
        onClose();
        return '';
      } catch (err) {
        return plainError(err, 'Onayın kaydedilemedi. Yeniden dene.');
      }
    },
    rejectRequest: async (req, reason) => {
      try {
        await rejectOrDeleteUnitLeaveRequestInCloud(req.unitId, req.id, reason.trim() || undefined, req.desc, signerName, {
          unit,
          myAdminDoc,
          activeAssignmentId,
        });
        toast('Reddettin', `${req.personName} adlı kişiye bildirim gitti.`);
        onClose();
        return '';
      } catch (err) {
        return plainError(err, 'Talep reddedilemedi. Yeniden dene.');
      }
    },
    canDeleteRequest: () => false,
    confirmDelete: () => {},
    canEditSelectedUnit: false,
    isReadOnlyPreviewMode: Boolean(readOnlyPreview || isPreviewReadOnlyLocked()),
    openReportPhoto: async (personName, file) => {
      try {
        const url = file.attachmentDataUrl || (await resolvePrivateAttachmentDownloadUrl(file.attachmentStoragePath));
        if (!url) throw new Error('missing');
        setPhoto({
          title: `${personName}, rapor fotoğrafı`,
          fileName: file.attachmentName || 'rapor_fotografi.jpg',
          mimeType: file.attachmentType || 'image/jpeg',
          dataUrl: url,
        });
      } catch {
        toast('Dosya açılamadı', 'Dosya silinmiş ya da bu dosyayı görme yetkin yok.');
      }
    },
    hideReportPhoto: !isAdminPortal && !isSamePersonNameTR(requestDoc.personName, currentSignerName),
    personal: !isAdminPortal,
    activeUnit: unit,
    allAuthorizedAdmins: authorizedAdmins,
    groupNames: unit?.groupNames ?? fallbackGroupNames ?? [],
    saved: unit ? publishedSchedule(unit, settings) : null,
    isLight,
    onTriggerToast: toast,
  };

  return createPortal(
    <>
      <RequestDetail key={requestDoc.id} c={context} req={requestDoc} wide={wide} onClose={onClose} sheetLayer="z-[115]" />
      {photo && <DocumentViewerModal documentItem={photo} isLight={isLight} onClose={() => setPhoto(null)} />}
    </>,
    document.body
  );
};
