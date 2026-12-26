import React, { useState } from 'react';
import type { User } from 'firebase/auth';
import { Download, FileText, Trash2, X } from 'lucide-react';
import type { AppSettings, AuthorizedAdminDoc, InstitutionUnitDoc, UnitAnnouncementDoc, UnitLeaveRequestDoc } from '../../types';
import { isPersonBasedInstitutionUnit } from '../../shiftEngine';
import { parseAnnouncementMeta } from '../../services/institutionUnitService';
import { ownDesc } from '../../services/paraf';
import { canUserSignCurrentStage } from '../../utils/approvalWorkflow';
import { surveyDetails, surveyOf } from '../../utils/survey';
import { AdminConfirmDialog, type ConfirmDialogState } from '../AdminConfirmDialog';
import type { PreviewDocumentItem } from '../DocumentViewerModal';
import { dayCount, dayMonth, groupChangeText, millis, plainDesc, requestLine, shiftWord, stampTime, waitingText } from '../admin/tr';
import { Btn, Card, Empty, Field, H2, IconBtn, LinkBtn, Note, Notice, Row, Sheet, TextInput } from '../admin/ui';
import { SurveyAnswer } from './SurveyAnswer';

export interface PersonalInboxAnnouncementsModalProps {
  /** Yönetici başkasının ekranına bakıyor: hiçbir şey değiştirilemez */
  preview?: boolean;
  onDelegateRequest?: (request: UnitLeaveRequestDoc) => void;
  isOpen: boolean;
  onClose: () => void;
  isLight: boolean;
  activeUnit: InstitutionUnitDoc | null;
  settings: AppSettings;
  currentUser: User | null;
  myAdminDoc: AuthorizedAdminDoc | null;
  isSuperAdmin: boolean;
  isAuthorizedAdmin: boolean;
  activePersonnelIdentity: string;
  userSupervisedGroups: number[];
  personnelActionableRequests: UnitLeaveRequestDoc[];
  personnelGroupChangeNotifications: UnitAnnouncementDoc[];
  personnelVisibleRejectedRequests: UnitLeaveRequestDoc[];
  personnelVisibleAnnouncements: UnitAnnouncementDoc[];
  busyInboxApprovalId: string | null;
  inboxRejectingId: string | null;
  setInboxRejectingId: React.Dispatch<React.SetStateAction<string | null>>;
  inboxRejectReason: string;
  setInboxRejectReason: React.Dispatch<React.SetStateAction<string>>;
  handleDownloadAnnouncementAttachment: (ann: UnitAnnouncementDoc) => Promise<void>;
  handleQuickApproveFromPersonalInbox: (req: UnitLeaveRequestDoc) => Promise<void>;
  handleQuickRejectFromPersonalInbox: (req: UnitLeaveRequestDoc) => Promise<void>;
  handleDeletePersonalAnnouncement: (annId: string) => void;
  handleDeletePersonalRejectedRequest: (reqId: string) => void;
  handleClearAllPersonalNotifications: () => void;
  setPreviewDocument: React.Dispatch<React.SetStateAction<PreviewDocumentItem | null>>;
  setSelectedFormRequestModal: React.Dispatch<React.SetStateAction<UnitLeaveRequestDoc | null>>;
  knownUnits?: InstitutionUnitDoc[];
}

/** "Burak Kaya 26 Aralık gündüz nöbetini sana verip senin 29 Aralık nöbetini almak istiyor." */
const swapOffer = (req: UnitLeaveRequestDoc): string => {
  const own = `${dayMonth(req.startDate)}${req.swapShiftType ? ` ${shiftWord(req.swapShiftType)}` : ''} nöbetini sana`;
  return req.swapTargetDate && req.swapTargetDate !== req.startDate
    ? `${own} verip senin ${dayMonth(req.swapTargetDate)} nöbetini almak istiyor.`
    : `${own} vermek istiyor.`;
};

/** Onaydan sonra talebin gideceği yer */
const afterApproval = (role: string | undefined, next: string | undefined, leader: string): string => {
  const verb = role === 'PARTNER' ? 'Kabul edersen' : 'Onaylarsan';
  switch (next) {
    case 'PENDING_GS':
      return `${verb} sıra ${role === 'PARTNER' ? leader : 'öteki grubun sorumlusuna'} geçer.`;
    case 'PENDING_BUREAU':
      return `${verb} sıra kalite ve idari büroya geçer.`;
    case 'PENDING_DIRECTOR':
      return `${verb} sıra kurum müdürüne geçer.`;
    case 'APPROVED':
      return `${verb} çizelgeye işlenir.`;
    default:
      return '';
  }
};

const rejectionText = (req: UnitLeaveRequestDoc): string => {
  const reason = req.rejectionReason || /Red Nedeni: ([\s\S]*)$/.exec(req.desc || '')?.[1] || '';
  const who = req.rejectedBy ? `${req.rejectedBy} reddetti` : 'Reddedildi';
  return reason.trim() ? `${who}: ${reason.trim()}` : `${who}.`;
};

/** Personelin bildirim kutusu: onayını bekleyenler, reddedilen talepleri, grup değişikliği ve duyurular. */
export const PersonalInboxAnnouncementsModal: React.FC<PersonalInboxAnnouncementsModalProps> = ({
  preview,
  onDelegateRequest,
  isOpen,
  onClose,
  isLight,
  activeUnit,
  settings,
  currentUser,
  myAdminDoc,
  isSuperAdmin,
  isAuthorizedAdmin,
  activePersonnelIdentity,
  userSupervisedGroups,
  personnelActionableRequests,
  personnelGroupChangeNotifications,
  personnelVisibleRejectedRequests,
  personnelVisibleAnnouncements,
  busyInboxApprovalId,
  inboxRejectingId,
  setInboxRejectingId,
  inboxRejectReason,
  setInboxRejectReason,
  handleDownloadAnnouncementAttachment,
  handleQuickApproveFromPersonalInbox,
  handleQuickRejectFromPersonalInbox,
  handleDeletePersonalAnnouncement,
  handleDeletePersonalRejectedRequest,
  handleClearAllPersonalNotifications,
  setPreviewDocument,
  setSelectedFormRequestModal,
  knownUnits = [],
}) => {
  const [confirm, setConfirm] = useState<ConfirmDialogState | null>(null);
  if (!isOpen) return null;

  const personBased = isPersonBasedInstitutionUnit(activeUnit || settings);
  const groupName = (idx: number) => (personBased ? `${idx + 1}. sıra` : activeUnit?.groupNames?.[idx] || settings.groupNames[idx] || `${idx + 1}. Grup`);
  const deletable = personnelGroupChangeNotifications.length + personnelVisibleRejectedRequests.length + personnelVisibleAnnouncements.length;
  const empty = deletable + personnelActionableRequests.length === 0;

  const setRejecting = (id: string | null) => {
    setInboxRejectingId(id);
    setInboxRejectReason('');
  };
  const trash = (onClick: () => void) =>
    !preview && (
      <IconBtn label="Bu bildirimi sil" className="text-ya-sub hover:text-ya-red" onClick={onClick}>
        <Trash2 className="w-5 h-5" aria-hidden="true" />
      </IconBtn>
    );

  const requestCard = (req: UnitLeaveRequestDoc) => {
    const perm = canUserSignCurrentStage({
      req,
      workerName: myAdminDoc?.name || activePersonnelIdentity || currentUser?.displayName || '',
      myAdminDoc,
      isSuperAdmin,
      isAuthorizedAdmin,
      isAdminPortal: false,
      unit: activeUnit,
      authUser: currentUser,
      fallbackGroupMembers: settings.groupMembers,
      fallbackGroupNames: settings.groupNames,
      knownUnits,
    });
    const partner = req.status === 'PENDING_PARTNER';
    const busy = busyInboxApprovalId === req.id;
    const rejecting = inboxRejectingId === req.id;
    const days = req.type === 'Nöbet Değişimi' ? 1 : dayCount(req.startDate, req.endDate);
    const desc = plainDesc(req.desc);
    const next = afterApproval(perm.personalActionRole, perm.personalNextStatus, personBased ? 'birim sorumlusuna' : 'grup sorumlusuna');
    return (
      <Card key={req.id} className="p-4 flex flex-col gap-3">
        <div className="flex flex-col gap-1">
          <div className="flex items-baseline justify-between gap-3">
            <h3 className="min-w-0 text-[17px] font-bold leading-snug break-words">{req.personName}</h3>
            <span className="shrink-0 text-[13px] text-ya-sub">{groupName(req.groupIdx)}</span>
          </div>
          <p className="text-[15px] leading-snug break-words">
            {partner ? swapOffer(req) : `${requestLine(req)}${days > 1 ? `, ${days} gün` : ''}`}
          </p>
          {desc && <p className="text-sm leading-snug text-ya-sub break-words">{desc}</p>}
          <p className="text-[13px] leading-snug text-ya-sub">{[waitingText(req.createdAt), next].filter(Boolean).join('. ')}</p>
        </div>
        {preview ? (
          onDelegateRequest && <Btn onClick={() => onDelegateRequest(req)}>Vekâlet ekranında aç</Btn>
        ) : rejecting ? (
          <>
            <Field label="Neden reddediyorsun?">
              <TextInput
                autoFocus
                value={inboxRejectReason}
                maxLength={160}
                placeholder="İstersen boş bırak"
                onChange={(e) => setInboxRejectReason(e.target.value)}
              />
            </Field>
            <div className="flex gap-2.5">
              <Btn className="flex-1" disabled={busy} onClick={() => setRejecting(null)}>
                Vazgeç
              </Btn>
              <Btn kind="dangerSolid" className="flex-1" busy={busy} onClick={() => void handleQuickRejectFromPersonalInbox(req)}>
                Reddi gönder
              </Btn>
            </div>
          </>
        ) : (
          <>
            <div className="flex gap-2.5">
              {!perm.isSelfBlocked && (
                <Btn kind="danger" className="flex-1" disabled={busy} onClick={() => setRejecting(req.id)}>
                  Reddet
                </Btn>
              )}
              <Btn kind="green" className="flex-1" busy={busy} onClick={() => void handleQuickApproveFromPersonalInbox(req)}>
                {partner ? 'Kabul et' : 'Onayla'}
              </Btn>
            </div>
            <LinkBtn
              className="self-start"
              disabled={busy}
              onClick={() => {
                onClose();
                setSelectedFormRequestModal(req);
              }}
            >
              Belgeyi ve imzanı gör
            </LinkBtn>
          </>
        )}
      </Card>
    );
  };

  const surveys = personnelVisibleAnnouncements.filter((a) => surveyOf(a));
  const announcements = personnelVisibleAnnouncements.filter((a) => !surveyOf(a));
  const announcementCard = (ann: UnitAnnouncementDoc) => {
    const meta = parseAnnouncementMeta(ann);
    const survey = surveyOf(ann);
    const text = survey ? surveyDetails(ann, survey) : ann.content;
    const at = millis(ann.createdAt);
    return (
      <Card key={ann.id} className="pl-4 pr-1.5 pt-1.5 pb-4">
        <div className="flex items-start gap-1">
          <h3 className="flex-1 min-w-0 pt-2.5 text-base font-bold leading-snug break-words">
            {ann.title || (meta.isPersonal ? 'Sana özel duyuru' : 'Kurum duyurusu')}
          </h3>
          {trash(() => handleDeletePersonalAnnouncement(ann.id))}
        </div>
        <div className="pr-2.5 flex flex-col gap-2">
          <p className="text-[13px] leading-snug text-ya-sub">
            {[ann.authorName || 'Yönetici', at ? stampTime(at) : '', meta.isPersonal ? 'yalnız sana' : ''].filter(Boolean).join(', ')}
          </p>
          {text && <p className="text-[15px] leading-relaxed whitespace-pre-wrap break-words">{text}</p>}
          {survey && <SurveyAnswer unitId={ann.unitId} surveyId={ann.id} survey={survey} preview={Boolean(preview)} />}
          {meta.hasFileAttachment && ann.attachmentDataUrl && (
            <div className="flex items-center gap-1 min-w-0">
              <Btn
                className="min-w-0"
                icon={<FileText className="w-[18px] h-[18px] shrink-0" aria-hidden="true" />}
                onClick={() =>
                  setPreviewDocument({
                    title: ann.title || 'Kurum duyurusu',
                    fileName: meta.cleanAttachmentName || 'duyuru_eki.pdf',
                    mimeType: meta.cleanAttachmentType,
                    dataUrl: ann.attachmentDataUrl!,
                  })
                }
              >
                <span className="truncate">{meta.cleanAttachmentName || 'Dosyayı aç'}</span>
              </Btn>
              <IconBtn label="Dosyayı indir" onClick={() => void handleDownloadAnnouncementAttachment(ann)}>
                <Download className="w-5 h-5" aria-hidden="true" />
              </IconBtn>
            </div>
          )}
        </div>
      </Card>
    );
  };

  return (
    <>
      <Sheet
        title="Bildirimler"
        note={
          userSupervisedGroups.length > 0
            ? `${personBased ? 'Birim' : userSupervisedGroups.map(groupName).join(' ve ')} sorumlususun. İzin ve takasları buradan onaylayabilirsin.`
            : undefined
        }
        isLight={isLight}
        onClose={onClose}
        footer={
          <div className="flex gap-2.5">
            {!preview && deletable > 0 && (
              <Btn
                kind="danger"
                className="flex-1"
                icon={<Trash2 className="w-[18px] h-[18px]" aria-hidden="true" />}
                onClick={() =>
                  setConfirm({
                    title: deletable === 1 ? 'Bildirim silinsin mi?' : `${deletable} bildirim silinsin mi?`,
                    description: `Yalnız senin kutundan silinir, geri gelmez.${
                      personnelActionableRequests.length > 0 ? ' Onayını bekleyen talepler yerinde kalır.' : ''
                    }`,
                    confirmLabel: 'Sil',
                    variant: 'danger',
                    onConfirm: () => {
                      handleClearAllPersonalNotifications();
                      setConfirm(null);
                    },
                  })
                }
              >
                Hepsini sil
              </Btn>
            )}
            <Btn className="flex-1" onClick={onClose}>
              Kapat
            </Btn>
          </div>
        }
      >
        {preview && <Notice>Önizlemede yalnız bakabilirsin. Onaylamak ya da reddetmek için vekâlet gerekir.</Notice>}
        {empty && <Empty>Yeni bildirimin yok. Duyurular ve onayını bekleyen talepler burada görünür.</Empty>}

        {personnelActionableRequests.length > 0 && (
          <section className="flex flex-col gap-2.5">
            <H2>Onayını bekleyenler</H2>
            {personnelActionableRequests.map(requestCard)}
          </section>
        )}

        {personnelGroupChangeNotifications.length > 0 && (
          <section className="flex flex-col gap-2.5">
            <H2>Nöbet grubun değişti</H2>
            <Card>
              {personnelGroupChangeNotifications.map((ann) => {
                const at = millis(ann.createdAt);
                return (
                  <Row
                    key={ann.id}
                    title={groupChangeText(ann.content)}
                    note={[ann.authorName || 'Yönetici', at ? stampTime(at) : ''].filter(Boolean).join(', ')}
                    right={<span className="block -mr-2">{trash(() => handleDeletePersonalAnnouncement(ann.id))}</span>}
                  />
                );
              })}
            </Card>
          </section>
        )}

        {personnelVisibleRejectedRequests.length > 0 && (
          <section className="flex flex-col gap-2.5">
            <H2>Reddedilen taleplerin</H2>
            <Card>
              {personnelVisibleRejectedRequests.map((req) => {
                const desc = plainDesc(ownDesc(req));
                return (
                  <Row
                    key={req.id}
                    lead={<X className="w-[22px] h-[22px] shrink-0 text-ya-red" aria-hidden="true" />}
                    title={requestLine(req)}
                    note={
                      <>
                        {rejectionText(req)}
                        {desc && <span className="block">Yazdığın açıklama: {desc}</span>}
                      </>
                    }
                    right={<span className="block -mr-2">{trash(() => handleDeletePersonalRejectedRequest(req.id))}</span>}
                  />
                );
              })}
            </Card>
          </section>
        )}

        {surveys.length > 0 && (
          <section className="flex flex-col gap-2.5">
            <H2>Anketler</H2>
            {surveys.map(announcementCard)}
          </section>
        )}

        {announcements.length > 0 && (
          <section className="flex flex-col gap-2.5">
            <H2>Duyurular</H2>
            {announcements.map(announcementCard)}
          </section>
        )}

        {!preview && deletable > 0 && <Note>Sildiğin bildirim yalnız senin kutundan kalkar.</Note>}
      </Sheet>
      <AdminConfirmDialog dialog={confirm} isLight={isLight} onClose={() => setConfirm(null)} />
    </>
  );
};
