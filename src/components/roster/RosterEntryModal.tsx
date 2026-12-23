import React from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  Clock,
  Eye,
  Lock,
  FileText,
  Printer,
  Send,
  Plus,
  Trash2,
  CalendarClock,
} from 'lucide-react';
import {
  AppSettings,
  AuthorizedAdminDoc,
  InstitutionUnitDoc,
  NoteItem,
  RosterRecordType,
  UnitLeaveRequestDoc,
  UnitRosterNoteDoc,
} from '../../types';
import {
  trDateFormatter,
  countInclusiveDays,
  expandDateRangeISO,
  findSecurityConcurrentLeaveConflict,
  groupConsecutiveRecords,
} from '../../shiftEngine';
import { isWeekendOrOfficialHoliday } from '../../utils/turkishHolidays';
import { User } from 'firebase/auth';
import {
  advanceUnitLeaveRequestStageInCloud,
  approveUnitLeaveRequestInCloud,
  deleteUnitRosterNoteFromCloud,
  isPreviewReadOnlyLocked,
  rejectOrDeleteUnitLeaveRequestInCloud,
} from '../../services/institutionUnitService';
import { VardiyaGoogleAuthCard } from '../VardiyaGoogleAuthCard';
import { ReportPhotoUploadBox } from '../ReportPhotoUploadBox';
import { resolvePrivateAttachmentDownloadUrl } from '../../services/privateAttachmentService';
import { type ReportPhotoAttachment } from '../../utils/reportPhotoUtils';
import { type PreviewDocumentItem } from '../DocumentViewerModal';
import {
  OfficialLeavePetitionPaper,
  OfficialShiftSwapPaper,
  printOfficialPaperElement,
} from '../OfficialLeaveSwapForms';
import { canUserSignCurrentStage, getRequestStageMeta } from '../../utils/approvalWorkflow';
import { type EntryRoleMode, isSamePersonTR } from './rosterMeta';

export type LeaveSubType =
  | 'Yıllık İzin'
  | 'İdari İzin'
  | 'Ücretsiz İzin'
  | 'Raporlu'
  | 'Mazeret İzni';

export interface RosterEntryModalProps {
  showTableEntryModal: boolean;
  setShowTableEntryModal: React.Dispatch<React.SetStateAction<boolean>>;
  isAdminBureauMode: boolean;
  readOnlyPreview?: boolean;
  entryRoleMode: EntryRoleMode;
  activeUnit: InstitutionUnitDoc | null;
  canEditReference: boolean;
  isSecurityMode: boolean;
  entryStartDate: string;
  setEntryStartDate: React.Dispatch<React.SetStateAction<string>>;
  entryEndDate: string;
  setEntryEndDate: React.Dispatch<React.SetStateAction<string>>;
  entryGroupIdx: number;
  setEntryGroupIdx: React.Dispatch<React.SetStateAction<number>>;
  entryPersonName: string;
  setEntryPersonName: React.Dispatch<React.SetStateAction<string>>;
  entryType: RosterRecordType;
  setEntryType: React.Dispatch<React.SetStateAction<RosterRecordType>>;
  entryLeaveSubType: LeaveSubType;
  setEntryLeaveSubType: React.Dispatch<React.SetStateAction<LeaveSubType>>;
  entryShiftType: 'GUNDUZ' | 'AKSAM';
  setEntryShiftType: React.Dispatch<React.SetStateAction<'GUNDUZ' | 'AKSAM'>>;
  entrySwapWithPerson: string;
  setEntrySwapWithPerson: React.Dispatch<React.SetStateAction<string>>;
  entrySwapTargetDate: string;
  setEntrySwapTargetDate: React.Dispatch<React.SetStateAction<string>>;
  entryApplicantTitle: string;
  setEntryApplicantTitle: React.Dispatch<React.SetStateAction<string>>;
  entryReportPhoto: ReportPhotoAttachment | null;
  setEntryReportPhoto: React.Dispatch<React.SetStateAction<ReportPhotoAttachment | null>>;
  entryDesc: string;
  setEntryDesc: React.Dispatch<React.SetStateAction<string>>;
  entryError: string;
  setEntryError: React.Dispatch<React.SetStateAction<string>>;
  entrySaving: boolean;
  showEntryLiveForm: boolean;
  setShowEntryLiveForm: React.Dispatch<React.SetStateAction<boolean>>;
  entryLivePaperRef: React.MutableRefObject<HTMLDivElement | null>;
  settings: AppSettings;
  notes: NoteItem[];
  localNotes: NoteItem[];
  activeUnitCloudNotes: UnitRosterNoteDoc[];
  pendingLeaveRequests: UnitLeaveRequestDoc[];
  matchingLocalNotesForDate: ReturnType<typeof groupConsecutiveRecords<NoteItem>>;
  matchingCloudNotesForDate: ReturnType<typeof groupConsecutiveRecords<UnitRosterNoteDoc>>;
  allTablePersonnel: Array<{ name: string; groupIdx: number; groupName: string }>;
  matchedActivePersonnel: { name: string; groupIdx: number; groupName: string } | null;
  cleanActiveProfile: string;
  activeProfileName?: string;
  currentUser: User | null;
  myAdminDoc: AuthorizedAdminDoc | null;
  isSuperAdmin: boolean;
  isAuthorizedAdmin: boolean;
  setPreviewDoc: React.Dispatch<React.SetStateAction<PreviewDocumentItem | null>>;
  openReferenceModal: (prefill?: {
    groupIdx?: number;
    date?: string;
    shiftType?: 'GUNDUZ' | 'AKSAM';
  }) => void;
  handleSaveTableEntry: () => Promise<void>;
  onSaveLocalNotes?: (nextLocalNotes: NoteItem[]) => void;
  onTriggerToast?: (title: string, message: string) => void;
}

export const RosterEntryModal: React.FC<RosterEntryModalProps> = ({
  showTableEntryModal,
  setShowTableEntryModal,
  isAdminBureauMode,
  readOnlyPreview = false,
  entryRoleMode,
  activeUnit,
  canEditReference,
  isSecurityMode,
  entryStartDate,
  setEntryStartDate,
  entryEndDate,
  setEntryEndDate,
  entryGroupIdx,
  setEntryGroupIdx,
  entryPersonName,
  setEntryPersonName,
  entryType,
  setEntryType,
  entryLeaveSubType,
  setEntryLeaveSubType,
  entryShiftType,
  setEntryShiftType,
  entrySwapWithPerson,
  setEntrySwapWithPerson,
  entrySwapTargetDate,
  setEntrySwapTargetDate,
  entryApplicantTitle,
  setEntryApplicantTitle,
  entryReportPhoto,
  setEntryReportPhoto,
  entryDesc,
  setEntryDesc,
  entryError,
  setEntryError,
  entrySaving,
  showEntryLiveForm,
  setShowEntryLiveForm,
  entryLivePaperRef,
  settings,
  notes,
  localNotes,
  activeUnitCloudNotes,
  pendingLeaveRequests,
  matchingLocalNotesForDate,
  matchingCloudNotesForDate,
  allTablePersonnel,
  matchedActivePersonnel,
  cleanActiveProfile,
  activeProfileName,
  currentUser,
  myAdminDoc,
  isSuperAdmin,
  isAuthorizedAdmin,
  setPreviewDoc,
  openReferenceModal,
  handleSaveTableEntry,
  onSaveLocalNotes,
  onTriggerToast,
}) => {
  if (!showTableEntryModal) return null;

  const modalContent = (
    <div
      data-no-swipe="true"
      onClick={() => setShowTableEntryModal(false)}
      className="fixed inset-0 z-[110] bg-black/80 backdrop-blur-xs flex items-center justify-center p-2.5 sm:p-4 safe-pt safe-pb animate-fade-in"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg max-h-[90dvh] bg-slate-900 border border-slate-700 rounded-3xl shadow-2xl flex flex-col overflow-hidden text-slate-100"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-slate-800 bg-slate-950/60 flex-shrink-0">
          <div className="min-w-0">
            <h2 className="text-sm font-black text-white truncate">
              Tabloya İzin, İcap, Not veya Değişim İşle
            </h2>
            <p className="text-[11px] text-slate-400 truncate">
              {isAdminBureauMode
                ? 'Yetkili kurum yöneticisi (admin) resmi çizelge kaydı'
                : 'Kendi izin, icap, nöbet değişimi veya not kaydınızı oluşturun'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowTableEntryModal(false)}
            aria-label="Kapat"
            className="w-9 h-9 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 flex items-center justify-center transition cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3.5">
          {/* Role Mode Explanation Banner */}
          {!isAdminBureauMode || entryRoleMode === 'user' ? (
            <div className="p-2.5 rounded-2xl bg-sky-950/40 border border-sky-500/35 text-[11px] text-sky-200 font-semibold leading-snug">
              👤 <strong>Personel Kaydı:</strong>{' '}
              {activeUnit ? (
                <>
                  Girdiğiniz izin, icap veya not talebi kurum onayına gönderilir. Onaylandığında
                  otomatik olarak <strong>takviminize ve aylık çizelgeye</strong> işlenir.
                </>
              ) : (
                <>
                  Girdiğiniz izin, icap veya not kendi telefonunuzdaki tablonuza ve bireysel
                  takviminize kaydedilir.
                </>
              )}
            </div>
          ) : (
            <div className="space-y-2">
              <div className="p-2.5 rounded-2xl bg-rose-950/40 border border-rose-500/35 text-[11px] text-rose-200 font-semibold leading-snug">
                🛡️ <strong>Yönetici (Admin) Resmi Veri Girişi:</strong> Girdiğiniz izin, icap veya
                not doğrudan sunucuya işlenir; hem <strong>tüm kurumun ortak tablosunda</strong>{' '}
                hem de <strong>ilgili personelin bireysel takviminde</strong> anında görünür.
              </div>
              {canEditReference && (
                <div className="p-2.5 rounded-2xl bg-teal-950/40 border border-teal-500/35 flex items-center justify-between gap-2 flex-wrap">
                  <div className="text-[11px] text-teal-100 leading-snug min-w-0">
                    <div className="font-extrabold text-teal-300">
                      {isSecurityMode
                        ? 'Güvenlik Referans Başlangıcı Yap'
                        : 'Bu Hücreyi Nöbet Referansı Yap'}
                    </div>
                    <div className="text-teal-200/80 truncate">
                      {trDateFormatter(entryStartDate)} ·{' '}
                      {entryPersonName || settings.groupNames[entryGroupIdx] || `${entryGroupIdx + 1}. Grup`}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const targetDate = entryStartDate;
                      const targetGroup = entryGroupIdx;
                      setShowTableEntryModal(false);
                      openReferenceModal({
                        groupIdx: targetGroup,
                        date: targetDate,
                        shiftType:
                          isSecurityMode && !isWeekendOrOfficialHoliday(targetDate)
                            ? 'AKSAM'
                            : isSecurityMode
                            ? 'AKSAM'
                            : 'GUNDUZ',
                      });
                    }}
                    className="px-3 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-[11px] font-extrabold flex items-center gap-1.5 transition cursor-pointer shrink-0"
                  >
                    <CalendarClock className="w-3.5 h-3.5" />
                    <span>Referans Ver</span>
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Pending Approval Requests Banner: ONLY visible in Admin (İdari Büro) mode */}
          {isAdminBureauMode && pendingLeaveRequests.length > 0 && (
            <div className="p-3 rounded-2xl bg-amber-950/35 border border-amber-500/40 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="text-xs font-extrabold text-amber-300 flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5" />
                  <span>
                    Yönetici Onayı Bekleyen Talepler ({pendingLeaveRequests.length})
                  </span>
                </div>
                <span className="text-[10px] font-bold text-amber-200/80">
                  Onaylandığında Ana Takvime Geçer
                </span>
              </div>
              <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
                {pendingLeaveRequests.map((req) => {
                  const isFormReq =
                    req.type === 'İzin / Rapor' || req.type === 'Nöbet Değişimi';
                  const stageMeta = getRequestStageMeta(req);
                  const stagePerm = canUserSignCurrentStage({
                    req,
                    workerName:
                      myAdminDoc?.name ||
                      activeProfileName ||
                      currentUser?.displayName ||
                      '',
                    myAdminDoc,
                    isSuperAdmin,
                    isAuthorizedAdmin,
                    isAdminPortal: true,
                    unit: activeUnit,
                    authUser: currentUser,
                    fallbackGroupMembers: settings.groupMembers,
                    fallbackGroupNames: settings.groupNames,
                  });

                  return (
                    <div
                      key={req.id}
                      className="p-2 rounded-xl bg-slate-950/90 border border-amber-500/30 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-extrabold text-white truncate flex items-center gap-1.5 flex-wrap">
                          <span>{req.personName}</span>
                          <span className="px-1.5 py-0.5 rounded-md bg-amber-500/20 text-amber-300 text-[10px] font-black">
                            {req.type === 'İcap Nöbeti'
                              ? `İcap (${req.swapShiftType === 'AKSAM' ? 'A' : 'S'})`
                              : req.type === 'Nöbet Değişimi'
                              ? `Değişim (${req.swapShiftType === 'AKSAM' ? 'Akşam - A' : 'Sabah - S'})`
                              : req.type}
                          </span>
                          <span className="px-1.5 py-0.5 rounded-md bg-purple-500/20 text-purple-300 text-[10px] font-black">
                            {countInclusiveDays(req.startDate, req.endDate || req.startDate)} Gün
                          </span>
                          <span
                            className={`px-1.5 py-0.5 rounded-md border text-[9.5px] font-bold ${stageMeta.colorClass}`}
                          >
                            {stageMeta.shortLabel}
                          </span>
                        </div>
                        <div className="text-[10.5px] text-slate-400 truncate">
                          {trDateFormatter(req.startDate)}
                          {req.endDate && req.endDate !== req.startDate
                            ? ` – ${trDateFormatter(req.endDate)} (${countInclusiveDays(
                                req.startDate,
                                req.endDate
                              )} Gün)`
                            : ''}{' '}
                          {req.desc ? `· ${req.desc}` : ''}
                        </div>
                      </div>

                      {isAuthorizedAdmin && activeUnit ? (
                        <div className="flex items-center gap-1 shrink-0">
                          {(req.attachmentDataUrl || req.attachmentStoragePath) && (
                            <button
                              type="button"
                              onClick={async () => {
                                try {
                                  const resolvedUrl =
                                    req.attachmentDataUrl ||
                                    (await resolvePrivateAttachmentDownloadUrl(
                                      req.attachmentStoragePath
                                    ));
                                  if (!resolvedUrl) {
                                    setEntryError(
                                      'Rapor dosyasına erişilemedi veya bu belgeyi görüntüleme yetkiniz bulunmuyor.'
                                    );
                                    return;
                                  }
                                  setPreviewDoc({
                                    title: `${req.personName} · Rapor Fotoğrafı`,
                                    fileName: req.attachmentName || 'rapor_fotografi.jpg',
                                    mimeType: req.attachmentType || 'image/jpeg',
                                    dataUrl: resolvedUrl,
                                  });
                                } catch {
                                  setEntryError('Rapor dosyası yüklenirken bir hata oluştu.');
                                }
                              }}
                              className="px-2 py-1 rounded-lg bg-purple-600/25 hover:bg-purple-600/40 border border-purple-400/40 text-purple-200 text-[10.5px] font-bold inline-flex items-center gap-1 cursor-pointer"
                              title="Rapor Fotoğrafını Görüntüle"
                            >
                              <Eye className="w-3 h-3" />
                              <span>Rapor</span>
                            </button>
                          )}
                          {readOnlyPreview || isPreviewReadOnlyLocked() ? (
                            <span className="px-2 py-1 rounded-lg border border-amber-500/35 bg-amber-950/50 text-amber-300 text-[10px] font-bold">
                              Salt okunur önizleme
                            </span>
                          ) : (<>
                          {stagePerm.canSign ? (
                            <>
                              {stagePerm.canAdvanceCurrentStage !== false && (
                                <button
                                  type="button"
                                  onClick={async () => {
                                    try {
                                      if (req.type === 'İzin / Rapor') {
                                        const reqDates = expandDateRangeISO(
                                          req.startDate,
                                          req.endDate || req.startDate
                                        );
                                        const conflict = findSecurityConcurrentLeaveConflict(
                                          reqDates,
                                          req.personName,
                                          activeUnitCloudNotes.length > 0
                                            ? activeUnitCloudNotes
                                            : notes,
                                          settings
                                        );
                                        if (conflict) {
                                          setEntryError(
                                            `Güvenlik sisteminde bir kişi izinliyken ikinci bir kişi izin alamaz. ${conflict.conflictPerson} (${conflict.conflictDates
                                              .slice(0, 3)
                                              .map(trDateFormatter)
                                              .join(', ')}${conflict.conflictDates.length > 3 ? ' ...' : ''}) zaten izinli.`
                                          );
                                          return;
                                        }
                                      }
                                      const signerLabel =
                                        myAdminDoc?.name ||
                                        currentUser?.displayName ||
                                        'Yetkili Yönetici';
                                      if (isFormReq) {
                                        const res = await advanceUnitLeaveRequestStageInCloud({
                                          reqDoc: req,
                                          signerName: signerLabel,
                                          isAdminPortal: true,
                                          unit: activeUnit, myAdminDoc,
                                          forceFinalApprove: false,
                                          overrideNextStatus: stagePerm.personalNextStatus,
                                          overrideApprovalKey: stagePerm.personalApprovalKey,
                                        });
                                        if (res.nextStatus === 'APPROVED') {
                                          onTriggerToast?.(
                                            'Talep Onaylandı & Ana Takvime İşlendi',
                                            `${req.personName} için ${res.addedDays} günlük ${req.type} kaydı ana takvime ve tabloya aktarıldı.`
                                          );
                                        } else {
                                          const nextMeta = getRequestStageMeta({
                                            ...req,
                                            status: res.nextStatus,
                                          });
                                          onTriggerToast?.(
                                            'Aşama Onaylandı',
                                            `${req.personName} talebi bir sonraki aşamaya iletildi: ${nextMeta.label}`
                                          );
                                        }
                                      } else {
                                        const daysCount = await approveUnitLeaveRequestInCloud(
                                          req,
                                          signerLabel,
                                          undefined,
                                          {
                                            unit: activeUnit,
                                            myAdminDoc,
                                          }
                                        );
                                        onTriggerToast?.(
                                          'Talep Onaylandı & Ana Takvime İşlendi',
                                          `${req.personName} için ${daysCount} günlük ${req.type} kaydı ana takvime ve tabloya aktarıldı.`
                                        );
                                      }
                                    } catch (e) {
                                      setEntryError(
                                        e instanceof Error ? e.message : 'Onaylama başarısız.'
                                      );
                                    }
                                  }}
                                  className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[10.5px] font-extrabold cursor-pointer"
                                  title={stagePerm.reasonLabel || 'Aşamayı onayla'}
                                >
                                  {stagePerm.personalButtonLabel || stageMeta.actionButtonLabel}
                                </button>
                              )}
                              {stagePerm.canDirectFinalApprove &&
                                stageMeta.nextStatus !== 'APPROVED' && (
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      try {
                                        if (req.type === 'İzin / Rapor') {
                                          const reqDates = expandDateRangeISO(
                                            req.startDate,
                                            req.endDate || req.startDate
                                          );
                                          const conflict = findSecurityConcurrentLeaveConflict(
                                            reqDates,
                                            req.personName,
                                            activeUnitCloudNotes.length > 0
                                              ? activeUnitCloudNotes
                                              : notes,
                                            settings
                                          );
                                          if (conflict) {
                                            setEntryError(
                                              `Güvenlik sisteminde bir kişi izinliyken ikinci bir kişi izin alamaz. ${conflict.conflictPerson} (${conflict.conflictDates
                                                .slice(0, 3)
                                                .map(trDateFormatter)
                                                .join(', ')}${conflict.conflictDates.length > 3 ? ' ...' : ''}) zaten izinli.`
                                            );
                                            return;
                                          }
                                        }
                                        const signerLabel =
                                          myAdminDoc?.name ||
                                          currentUser?.displayName ||
                                          'Yetkili Yönetici';
                                        const res = await advanceUnitLeaveRequestStageInCloud({
                                          reqDoc: req,
                                          signerName: signerLabel,
                                          isAdminPortal: true,
                                          unit: activeUnit,
                                          myAdminDoc,
                                          forceFinalApprove: true,
                                        });
                                        onTriggerToast?.(
                                          'Doğrudan Müdür Onayı Verildi',
                                          `${req.personName} için ${res.addedDays} günlük ${req.type} kaydı ana takvime ve tabloya aktarıldı.`
                                        );
                                      } catch (e) {
                                        setEntryError(
                                          e instanceof Error ? e.message : 'Onaylama başarısız.'
                                        );
                                      }
                                    }}
                                    className="px-2.5 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/40 text-amber-200 text-[10.5px] font-extrabold cursor-pointer"
                                    title="Ara aşamaları beklemeden doğrudan Kurum Müdürü son onayıyla çizelgeye işle"
                                  >
                                    Doğrudan Müdür Onayı
                                  </button>
                                )}
                            </>
                          ) : (
                            <span
                              className={`px-2 py-1 rounded-lg border text-[10px] font-bold ${
                                stagePerm.isSelfBlocked
                                  ? 'bg-rose-950/60 border-rose-500/40 text-rose-300'
                                  : 'bg-amber-950/50 border-amber-500/35 text-amber-300'
                              }`}
                              title={stagePerm.reasonLabel}
                            >
                              {stagePerm.waitingForLabel || stageMeta.shortLabel}
                            </span>
                          )}
                          {!stagePerm.isSelfBlocked && (
                            <button
                              type="button"
                              onClick={async () => {
                                try {
                                  await rejectOrDeleteUnitLeaveRequestInCloud(
                                    req.unitId,
                                    req.id,
                                    undefined,
                                    req.desc,
                                    myAdminDoc?.name || currentUser?.displayName || 'Yetkili Yönetici',
                                    {
                                      unit: activeUnit,
                                      myAdminDoc,
                                    }
                                  );
                                  onTriggerToast?.(
                                    'Talep Reddedildi',
                                    `${req.personName} personeline ret bildirimi gönderildi.`
                                  );
                                } catch (e) {
                                  setEntryError(
                                    e instanceof Error ? e.message : 'Reddetme başarısız.'
                                  );
                                }
                              }}
                              className="px-2 py-1 rounded-lg bg-rose-950 hover:bg-rose-900 text-rose-300 text-[10.5px] font-bold cursor-pointer"
                            >
                              Reddet
                            </button>
                          )}
                          </>)}
                        </div>
                      ) : (
                        <div className="flex items-center gap-1 shrink-0">
                          {(req.attachmentDataUrl || req.attachmentStoragePath) && (
                            <button
                              type="button"
                              onClick={async () => {
                                try {
                                  const resolvedUrl =
                                    req.attachmentDataUrl ||
                                    (await resolvePrivateAttachmentDownloadUrl(
                                      req.attachmentStoragePath
                                    ));
                                  if (!resolvedUrl) {
                                    setEntryError(
                                      'Rapor dosyasına erişilemedi veya bu belgeyi görüntüleme yetkiniz bulunmuyor.'
                                    );
                                    return;
                                  }
                                  setPreviewDoc({
                                    title: `${req.personName} · Rapor Fotoğrafı`,
                                    fileName: req.attachmentName || 'rapor_fotografi.jpg',
                                    mimeType: req.attachmentType || 'image/jpeg',
                                    dataUrl: resolvedUrl,
                                  });
                                } catch {
                                  setEntryError('Rapor dosyası yüklenirken bir hata oluştu.');
                                }
                              }}
                              className="px-2 py-0.5 rounded-md bg-purple-500/20 text-purple-200 text-[10px] font-extrabold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Eye className="w-3 h-3" />
                              <span>Rapor</span>
                            </button>
                          )}
                          <span className="px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-300 text-[10px] font-extrabold shrink-0">
                            ⏳ Onay Bekliyor
                          </span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {entryError && (
            <div className="p-3 rounded-2xl bg-rose-500/15 border border-rose-500/40 text-rose-300 text-xs font-semibold">
              {entryError}
            </div>
          )}

          {/* If Admin mode is selected, check if user is authorized by Ana Yönetici */}
          {entryRoleMode === 'admin' && !currentUser ? (
            <VardiyaGoogleAuthCard
              isLight={false}
              compact
              onError={(msg) => setEntryError(msg)}
            />
          ) : entryRoleMode === 'admin' && !isAuthorizedAdmin ? (
            <div className="p-4 rounded-2xl bg-amber-950/30 border border-amber-500/40 text-center space-y-2.5">
              <Lock className="w-7 h-7 text-amber-400 mx-auto" />
              <div className="text-xs font-extrabold text-amber-200">
                Hesabınızın ({currentUser?.email}) Kurum Admin Yetkisi Bulunmuyor
              </div>
              <p className="text-[11px] text-amber-200/80 leading-relaxed">
                Kurum tablosuna resmi veri girebilmek için{' '}
                <strong>Ana Yönetici</strong> tarafından admin olarak yetkilendirilmiş
                olmanız gerekmektedir.
              </p>
            </div>
          ) : (
            /* Data Entry Form (Active for Bireysel User OR Authorized Admin) */
            <div className="space-y-3">
              {/* Record Type Selector Buttons — Separated Leave Categories, No Subcategory Strip, Admin-Only Actions Hidden for Personnel */}
              <div>
                <label className="block text-[11px] font-extrabold text-slate-400 mb-1.5">
                  Talep / İşlem Türü Seçin
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                  {(
                    [
                      {
                        sub: 'Yıllık İzin' as const,
                        label: 'Yıllık İzin',
                        activeCls: 'bg-purple-600 border-purple-400 text-white',
                      },
                      {
                        sub: 'Mazeret İzni' as const,
                        label: 'Mazeret İzni',
                        activeCls: 'bg-indigo-600 border-indigo-400 text-white',
                      },
                      {
                        sub: 'İdari İzin' as const,
                        label: 'İdari İzin',
                        activeCls: 'bg-fuchsia-600 border-fuchsia-400 text-white',
                      },
                      {
                        sub: 'Ücretsiz İzin' as const,
                        label: 'Ücretsiz İzin',
                        activeCls: 'bg-violet-600 border-violet-400 text-white',
                      },
                      {
                        sub: 'Raporlu' as const,
                        label: 'Raporlu',
                        activeCls: 'bg-rose-600 border-rose-400 text-white',
                      },
                    ] as const
                  ).map((item) => {
                    const isSelected =
                      entryType === 'İzin / Rapor' && entryLeaveSubType === item.sub;
                    return (
                      <button
                        key={item.sub}
                        type="button"
                        onClick={() => {
                          setEntryType('İzin / Rapor');
                          setEntryLeaveSubType(item.sub);
                        }}
                        className={`py-2 px-2 rounded-xl text-[11.5px] font-extrabold border transition cursor-pointer ${
                          isSelected
                            ? item.activeCls
                            : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-600'
                        }`}
                      >
                        {item.label}
                      </button>
                    );
                  })}

                  <button
                    type="button"
                    onClick={() => setEntryType('Nöbet Değişimi')}
                    className={`py-2 px-2 rounded-xl text-[11.5px] font-extrabold border transition cursor-pointer ${
                      entryType === 'Nöbet Değişimi'
                        ? 'bg-sky-600 border-sky-400 text-white'
                        : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-600'
                    }`}
                  >
                    Nöbet Değişimi
                  </button>

                  {entryRoleMode === 'admin' && (
                    <>
                      <button
                        type="button"
                        onClick={() => setEntryType('İcap Nöbeti')}
                        className={`py-2 px-2 rounded-xl text-[11.5px] font-extrabold border transition cursor-pointer ${
                          entryType === 'İcap Nöbeti'
                            ? 'bg-[#fef08a] border-amber-500 text-slate-950'
                            : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-600'
                        }`}
                      >
                        İcap (S / A)
                      </button>

                      <button
                        type="button"
                        onClick={() => setEntryType('Nöbet Boşa Çıkarma')}
                        className={`py-2 px-2 rounded-xl text-[11.5px] font-extrabold border transition cursor-pointer ${
                          entryType === 'Nöbet Boşa Çıkarma'
                            ? 'bg-slate-200 border-white text-slate-950'
                            : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-600'
                        }`}
                      >
                        Nöbeti Boşa Çıkar
                      </button>

                      <button
                        type="button"
                        onClick={() => setEntryType('Ek Nöbet')}
                        className={`py-2 px-2 rounded-xl text-[11.5px] font-extrabold border transition cursor-pointer ${
                          entryType === 'Ek Nöbet'
                            ? 'bg-emerald-600 border-emerald-400 text-white'
                            : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-600'
                        }`}
                      >
                        Ek Nöbet (S / A)
                      </button>

                      <button
                        type="button"
                        onClick={() => setEntryType('24 Saat Nöbet')}
                        className={`py-2 px-2 rounded-xl text-[11.5px] font-extrabold border transition cursor-pointer ${
                          entryType === '24 Saat Nöbet'
                            ? 'bg-orange-500 border-orange-300 text-white'
                            : 'bg-orange-950/30 border-orange-500/40 text-orange-300 hover:bg-orange-500/20'
                        }`}
                      >
                        24 Saat Nöbet
                      </button>
                    </>
                  )}

                  <button
                    type="button"
                    onClick={() => setEntryType('Not')}
                    className={`py-2 px-2 rounded-xl text-[11.5px] font-extrabold border transition cursor-pointer ${
                      entryType === 'Not'
                        ? 'bg-amber-600 border-amber-400 text-white'
                        : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-600'
                    }`}
                  >
                    Tablo Notu
                  </button>
                </div>
              </div>

              {/* Person & Group Selection (Locked to Own Identity in Personnel Mode) */}
              {entryRoleMode === 'user' ? (
                <div className="p-2.5 rounded-xl bg-emerald-950/30 border border-emerald-500/35 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-300">
                      Kendi Vardiya Satırınız
                    </div>
                    <div className="text-xs font-extrabold text-white mt-0.5">
                      {entryPersonName || matchedActivePersonnel?.name || cleanActiveProfile || 'Personel'} ·{' '}
                      {settings.groupNames[entryGroupIdx] || `${entryGroupIdx + 1}. Grup`}
                    </div>
                  </div>
                  <span className="px-2 py-0.5 rounded-lg bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 text-[10px] font-bold shrink-0">
                    Doğrulandı
                  </span>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[10.5px] font-bold text-slate-400 mb-1">
                      İlgili Personel
                    </label>
                    {allTablePersonnel.length > 0 ? (
                      <select
                        value={entryPersonName}
                        onChange={(e) => {
                          const val = e.target.value;
                          setEntryPersonName(val);
                          const found = allTablePersonnel.find((p) => p.name === val);
                          if (found) setEntryGroupIdx(found.groupIdx);
                        }}
                        className="w-full px-2.5 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs font-bold outline-none"
                      >
                        <option value="">Personel Seçin...</option>
                        {allTablePersonnel.map((p, idx) => (
                          <option key={`${p.name}-${idx}`} value={p.name}>
                            ({p.groupName}) {p.name}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <input
                        type="text"
                        value={entryPersonName}
                        onChange={(e) => setEntryPersonName(e.target.value)}
                        placeholder="Personel Adı Soyadı"
                        className="w-full px-2.5 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs font-bold outline-none"
                      />
                    )}
                  </div>

                  <div>
                    <label className="block text-[10.5px] font-bold text-slate-400 mb-1">
                      Grup
                    </label>
                    <select
                      value={entryGroupIdx}
                      onChange={(e) => setEntryGroupIdx(parseInt(e.target.value, 10))}
                      className="w-full px-2.5 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs font-bold outline-none"
                    >
                      {Array.from({ length: settings.numGroups }, (_, i) => (
                        <option key={i} value={i}>
                          {settings.groupNames[i] || `${i + 1}. Grup`}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              )}

              {/* Date & Optional End Date for Leave / On-Call / Cancel Shift */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[10.5px] font-bold text-slate-400 mb-1">
                    {entryType === 'İzin / Rapor' ||
                    entryType === 'İcap Nöbeti' ||
                    entryType === 'Nöbet Boşa Çıkarma' ||
                    entryType === '24 Saat Nöbet'
                      ? 'Başlangıç Tarihi'
                      : 'Tarih'}
                  </label>
                  <input
                    type="date"
                    value={entryStartDate}
                    onChange={(e) => setEntryStartDate(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs font-bold outline-none"
                  />
                </div>

                {(entryType === 'İzin / Rapor' ||
                  entryType === 'İcap Nöbeti' ||
                  entryType === 'Nöbet Boşa Çıkarma' ||
                  entryType === '24 Saat Nöbet') && (
                  <div>
                    <label className="text-[10.5px] font-bold text-slate-400 flex items-center justify-between gap-1 mb-1">
                      <span>Bitiş Tarihi (Çok Günlü İse)</span>
                      {entryEndDate && entryEndDate >= entryStartDate && (
                        <span className="px-1.5 py-0.5 rounded-md bg-purple-500/20 text-purple-300 text-[10px] font-extrabold">
                          {countInclusiveDays(entryStartDate, entryEndDate)} Gün
                        </span>
                      )}
                    </label>
                    <input
                      type="date"
                      value={entryEndDate}
                      min={entryStartDate}
                      onChange={(e) => setEntryEndDate(e.target.value)}
                      className="w-full px-2.5 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs font-bold outline-none"
                    />
                  </div>
                )}
              </div>

              {/* 24 Saat Nöbet Info (Admin Only) */}
              {entryRoleMode === 'admin' && entryType === '24 Saat Nöbet' && (
                <div className="p-2.5 rounded-2xl bg-orange-950/35 border border-orange-500/40 text-[11px] text-orange-200 leading-relaxed">
                  Personel eksikliğinde <strong>24 saat nöbet</strong> dönüşümü için seçili
                  gün(ler)e tam gün <strong>24</strong> kodu işlenir, aylık saate 24 saat olarak
                  eklenir ve takvimde turuncu rozetle gösterilir.
                </div>
              )}

              {/* Nöbet Boşa Çıkarma Info (Admin Only) */}
              {entryRoleMode === 'admin' && entryType === 'Nöbet Boşa Çıkarma' && (
                <div className="p-2.5 rounded-2xl bg-slate-800/80 border border-slate-600 text-[11px] text-slate-200 leading-relaxed">
                  Seçili personelin bu tarihteki mevcut <strong>S / A</strong> nöbeti
                  tablodan kaldırılarak <strong>BOŞ</strong> hale getirilir ve bireysel
                  takviminde dinlenme olarak güncellenir.
                </div>
              )}

              {/* İcap Nöbeti OR Ek Nöbet Shift Choice (Admin Only) */}
              {entryRoleMode === 'admin' &&
                (entryType === 'İcap Nöbeti' || entryType === 'Ek Nöbet') && (
                  <div
                    className={`p-3 rounded-2xl border space-y-1.5 ${
                      entryType === 'Ek Nöbet'
                        ? 'bg-emerald-950/35 border-emerald-500/40'
                        : 'bg-amber-500/15 border-amber-400/40'
                    }`}
                  >
                    <label
                      className={`block text-[11px] font-extrabold ${
                        entryType === 'Ek Nöbet' ? 'text-emerald-300' : 'text-amber-300'
                      }`}
                    >
                      {entryType === 'Ek Nöbet'
                        ? 'Eklenecek Manuel Nöbet (S veya A)'
                        : 'İcaba Gelinecek Nöbet (S veya A)'}
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setEntryShiftType('GUNDUZ')}
                        className={`py-2 px-3 rounded-xl text-xs font-extrabold border transition cursor-pointer ${
                          entryShiftType === 'GUNDUZ'
                            ? entryType === 'Ek Nöbet'
                              ? 'bg-emerald-600 border-emerald-400 text-white shadow-sm'
                              : 'bg-[#fef08a] border-amber-500 text-slate-950 shadow-sm'
                            : 'bg-slate-950 border-slate-700 text-slate-300'
                        }`}
                      >
                        Sabah / Gündüz (S)
                      </button>
                      <button
                        type="button"
                        onClick={() => setEntryShiftType('AKSAM')}
                        className={`py-2 px-3 rounded-xl text-xs font-extrabold border transition cursor-pointer ${
                          entryShiftType === 'AKSAM'
                            ? entryType === 'Ek Nöbet'
                              ? 'bg-emerald-600 border-emerald-400 text-white shadow-sm'
                              : 'bg-[#fef08a] border-amber-500 text-slate-950 shadow-sm'
                            : 'bg-slate-950 border-slate-700 text-slate-300'
                        }`}
                      >
                        Akşam / Gece (A)
                      </button>
                    </div>
                  </div>
                )}

              {/* Nöbet Değişimi Fields */}
              {entryType === 'Nöbet Değişimi' && (
                <div className="p-3 rounded-2xl bg-sky-950/30 border border-sky-500/35 space-y-2.5">
                  <div>
                    <label className="block text-[10.5px] font-bold text-sky-300 mb-1.5">
                      Nöbet Vardiyası (Sabah / Akşam)
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setEntryShiftType('GUNDUZ')}
                        className={`py-2 px-3 rounded-xl text-xs font-extrabold border transition cursor-pointer ${
                          entryShiftType === 'GUNDUZ'
                            ? 'bg-amber-500 border-amber-300 text-slate-950 shadow-sm'
                            : 'bg-slate-950 border-slate-700 text-slate-300 hover:bg-slate-900'
                        }`}
                      >
                        Sabah / Gündüz (S)
                      </button>
                      <button
                        type="button"
                        onClick={() => setEntryShiftType('AKSAM')}
                        className={`py-2 px-3 rounded-xl text-xs font-extrabold border transition cursor-pointer ${
                          entryShiftType === 'AKSAM'
                            ? 'bg-indigo-600 border-indigo-400 text-white shadow-sm'
                            : 'bg-slate-950 border-slate-700 text-slate-300 hover:bg-slate-900'
                        }`}
                      >
                        Akşam / Gece (A)
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[10.5px] font-bold text-sky-300 mb-1">
                        Yerine Nöbet Tutacak Personel
                      </label>
                      {allTablePersonnel.length > 0 ? (
                        <select
                          value={entrySwapWithPerson}
                          onChange={(e) => setEntrySwapWithPerson(e.target.value)}
                          className="w-full px-2.5 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs font-bold"
                        >
                          <option value="">Karşı Personel Seçin...</option>
                          {allTablePersonnel.map((p, idx) => (
                            <option key={`sw-${p.name}-${idx}`} value={p.name}>
                              ({p.groupName}) {p.name}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <input
                          type="text"
                          value={entrySwapWithPerson}
                          onChange={(e) => setEntrySwapWithPerson(e.target.value)}
                          placeholder="Karşı Personel Adı"
                          className="w-full px-2.5 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs font-bold"
                        />
                      )}
                    </div>

                    <div>
                      <label className="block text-[10.5px] font-bold text-sky-300 mb-1">
                        Karşılık Nöbet Tarihi (Opsiyonel)
                      </label>
                      <input
                        type="date"
                        value={entrySwapTargetDate}
                        onChange={(e) => setEntrySwapTargetDate(e.target.value)}
                        className="w-full px-2.5 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs font-bold"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* Applicant Title input for Official Leave Petition */}
              {entryType === 'İzin / Rapor' && (
                <div>
                  <label className="block text-[10.5px] font-bold text-slate-400 mb-1">
                    Dilekçe Ünvanı
                  </label>
                  <input
                    type="text"
                    value={entryApplicantTitle}
                    onChange={(e) => {
                      setEntryApplicantTitle(e.target.value);
                      try {
                        localStorage.setItem('vardiya112_applicant_title_v1', e.target.value);
                      } catch {
                        // ignore storage quota errors
                      }
                    }}
                    placeholder="Örn: Çağrı Karşılama Personeli, Teknik Personel, Güvenlik Görevlisi..."
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs font-semibold outline-none"
                  />
                </div>
              )}

              {/* Report Photo Upload when Raporlu is selected */}
              {entryType === 'İzin / Rapor' && entryLeaveSubType === 'Raporlu' && (
                <ReportPhotoUploadBox
                  value={entryReportPhoto}
                  onChange={setEntryReportPhoto}
                  isLight={false}
                  compact
                />
              )}

              {/* Note / Description Input */}
              <div>
                <label className="block text-[10.5px] font-bold text-slate-400 mb-1">
                  {entryType === 'İzin / Rapor'
                    ? `${entryLeaveSubType} Açıklaması / Gerekçesi`
                    : entryType === 'Nöbet Değişimi'
                    ? 'Değişim Gerekçesi'
                    : 'Açıklama / Tablo Notu'}
                </label>
                <input
                  type="text"
                  value={entryDesc}
                  onChange={(e) => setEntryDesc(e.target.value)}
                  placeholder={
                    entryType === 'İzin / Rapor'
                      ? `${entryLeaveSubType} için ek açıklama veya gerekçe...`
                      : entryType === 'İcap Nöbeti'
                      ? 'Örn: Çağrı Alıcı İcap, Takviye İcap...'
                      : 'Açıklama yazın...'
                  }
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs font-semibold outline-none"
                />
              </div>

              {/* LIVE REVISED OFFICIAL DOCUMENT PREVIEW FOR EACH SEPARATED LEAVE CATEGORY & SWAP */}
              {(entryType === 'İzin / Rapor' || entryType === 'Nöbet Değişimi') && (
                <div className="rounded-2xl border border-slate-700/80 bg-slate-950/75 p-2.5 space-y-2">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-1.5">
                      <FileText className="w-4 h-4 text-sky-400 shrink-0" />
                      <span className="text-xs font-extrabold text-white">
                        {entryType === 'Nöbet Değişimi'
                          ? 'Resmi Nöbet Değişikliği Talep Formu'
                          : entryLeaveSubType === 'Raporlu'
                          ? 'Resmi Sağlık / İstirahat Raporu Bildirim Dilekçesi'
                          : `Resmi ${entryLeaveSubType} Dilekçesi`}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          printOfficialPaperElement(
                            entryLivePaperRef.current,
                            entryType === 'Nöbet Değişimi'
                              ? 'Nöbet Değişikliği Talep Formu'
                              : entryLeaveSubType === 'Raporlu'
                              ? 'Sağlık İstirahat Raporu Bildirim Dilekçesi'
                              : `${entryLeaveSubType} Dilekçesi`,
                            entryType === 'Nöbet Değişimi' ? 'landscape' : 'portrait'
                          )
                        }
                        className="px-2 py-1 rounded-lg border border-slate-700 bg-slate-800 hover:bg-slate-700 text-slate-200 text-[10.5px] font-bold inline-flex items-center gap-1 transition cursor-pointer"
                      >
                        <Printer className="w-3 h-3" />
                        <span>Yazdır</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowEntryLiveForm((v) => !v)}
                        className="px-2 py-1 rounded-lg border border-slate-700 bg-slate-800 text-slate-300 text-[10.5px] font-bold transition cursor-pointer"
                      >
                        {showEntryLiveForm ? 'Belgeyi Gizle' : 'Belgeyi Göster'}
                      </button>
                    </div>
                  </div>

                  {showEntryLiveForm && (
                    <div className="overflow-x-auto pb-1">
                      <div className="min-w-[440px]">
                        {entryType === 'Nöbet Değişimi' ? (
                          <OfficialShiftSwapPaper
                            ref={entryLivePaperRef}
                            unit={activeUnit}
                            compactPreview
                            showDigitalSignatures
                            data={{
                              personName:
                                entryPersonName ||
                                matchedActivePersonnel?.name ||
                                cleanActiveProfile ||
                                '',
                              groupIdx: entryGroupIdx,
                              startDate: entryStartDate,
                              swapTargetDate: entrySwapTargetDate || '',
                              swapWithPerson: entrySwapWithPerson || '',
                              partnerGroupIdx:
                                allTablePersonnel.find((p) =>
                                  isSamePersonTR(p.name, entrySwapWithPerson)
                                )?.groupIdx ?? -1,
                              swapShiftType: entryShiftType,
                              desc: entryDesc.trim(),
                            }}
                          />
                        ) : (
                          <OfficialLeavePetitionPaper
                            ref={entryLivePaperRef}
                            unit={activeUnit}
                            compactPreview
                            showDigitalSignatures
                            data={{
                              personName:
                                entryPersonName ||
                                matchedActivePersonnel?.name ||
                                cleanActiveProfile ||
                                '',
                              applicantTitle: entryApplicantTitle,
                              startDate: entryStartDate,
                              endDate: entryEndDate || entryStartDate,
                              leaveKindLabel: entryLeaveSubType,
                              groupIdx: entryGroupIdx,
                              desc: entryDesc.trim(),
                            }}
                          />
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Submit Button */}
              <button
                type="button"
                disabled={entrySaving}
                onClick={() => void handleSaveTableEntry()}
                className={`w-full py-2.5 px-4 rounded-2xl text-xs font-black flex items-center justify-center gap-2 shadow-lg transition cursor-pointer ${
                  entryRoleMode === 'admin'
                    ? 'bg-rose-600 hover:bg-rose-500 text-white'
                    : activeUnit
                    ? 'bg-indigo-600 hover:bg-indigo-500 text-white'
                    : 'bg-sky-600 hover:bg-sky-500 text-white'
                }`}
              >
                {entryRoleMode === 'user' && activeUnit ? (
                  <Send className="w-4 h-4" />
                ) : (
                  <Plus className="w-4 h-4" />
                )}
                <span>
                  {entrySaving
                    ? 'Gönderiliyor...'
                    : entryRoleMode === 'admin'
                    ? `Yönetici Olarak İşle (${entryType === 'İzin / Rapor' ? entryLeaveSubType : entryType})`
                    : activeUnit
                    ? `Yönetici Onayına Gönder (${entryType === 'İzin / Rapor' ? entryLeaveSubType : entryType})`
                    : `Kendi Takvimime Ekle (${entryType === 'İzin / Rapor' ? entryLeaveSubType : entryType})`}
                </span>
              </button>
            </div>
          )}

          {/* Existing Records on This Date (Consecutive days merged into a single range entry) */}
          {(matchingLocalNotesForDate.length > 0 || matchingCloudNotesForDate.length > 0) && (
            <div className="pt-2 border-t border-slate-800 space-y-2">
              <div className="text-[11px] font-extrabold text-slate-400">
                {trDateFormatter(entryStartDate)} Tarihini Kapsayan Kayıtlar
              </div>

              {matchingCloudNotesForDate.map((grp) => {
                const attachedNote = grp.items.find((cn) =>
                  Boolean(cn.attachmentDataUrl || cn.attachmentStoragePath)
                );
                return (
                  <div
                    key={grp.key}
                    className="p-2.5 rounded-xl bg-slate-950 border border-rose-500/30 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-extrabold text-white truncate flex items-center gap-1.5 flex-wrap">
                        <span className="px-1.5 py-0.5 rounded-md bg-rose-500/20 text-rose-300 text-[10px] font-black">
                          🛡️ Resmi
                        </span>
                        <span>{grp.personName}</span>
                        <span>·</span>
                        <span className="text-amber-300">{grp.type}</span>
                        <span className="px-1.5 py-0.5 rounded-md bg-purple-500/20 text-purple-300 text-[10px] font-black">
                          {grp.dayCount} Gün
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-400 truncate mt-0.5">
                        {trDateFormatter(grp.startDate)}
                        {grp.endDate !== grp.startDate
                          ? ` – ${trDateFormatter(grp.endDate)} (${grp.dayCount} Gün)`
                          : ''}{' '}
                        · {grp.desc || grp.type}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      {(attachedNote?.attachmentDataUrl || attachedNote?.attachmentStoragePath) &&
                        isAuthorizedAdmin && (
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                const resolvedUrl =
                                  attachedNote.attachmentDataUrl ||
                                  (await resolvePrivateAttachmentDownloadUrl(
                                    attachedNote.attachmentStoragePath
                                  ));
                                if (!resolvedUrl) {
                                  setEntryError(
                                    'Rapor dosyasına erişilemedi veya bu belgeyi görüntüleme yetkiniz bulunmuyor.'
                                  );
                                  return;
                                }
                                setPreviewDoc({
                                  title: `${grp.personName} · Rapor Fotoğrafı`,
                                  fileName: attachedNote.attachmentName || 'rapor_fotografi.jpg',
                                  mimeType: attachedNote.attachmentType || 'image/jpeg',
                                  dataUrl: resolvedUrl,
                                });
                              } catch {
                                setEntryError('Rapor dosyası yüklenirken bir hata oluştu.');
                              }
                            }}
                            className="px-2 py-1 rounded-lg bg-purple-600/25 hover:bg-purple-600/40 border border-purple-400/40 text-purple-200 text-[10.5px] font-bold inline-flex items-center gap-1 transition cursor-pointer"
                            title="Rapor Fotoğrafını Görüntüle"
                          >
                            <Eye className="w-3 h-3" />
                            <span>Rapor</span>
                          </button>
                        )}
                      {isAuthorizedAdmin && activeUnit && (
                        <button
                          type="button"
                          onClick={async () => {
                            await Promise.all(
                              grp.items.map((cn) =>
                                deleteUnitRosterNoteFromCloud(activeUnit.id, cn.id)
                              )
                            );
                          }}
                          className="p-1.5 rounded-lg bg-rose-950/60 hover:bg-rose-900 text-rose-300 transition cursor-pointer shrink-0"
                          title={
                            grp.dayCount > 1
                              ? `${grp.dayCount} günlük resmi kayıt aralığını sil`
                              : 'Resmi Kaydı Sil'
                          }
                          aria-label={
                            grp.dayCount > 1
                              ? `${grp.dayCount} günlük resmi kayıt aralığını sil`
                              : 'Resmi Kaydı Sil'
                          }
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}

              {matchingLocalNotesForDate.map((grp) => {
                const idSet = new Set(grp.items.map((it) => it.id));
                return (
                  <div
                    key={grp.key}
                    className="p-2.5 rounded-xl bg-slate-950 border border-sky-500/30 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-extrabold text-white truncate flex items-center gap-1.5 flex-wrap">
                        <span className="px-1.5 py-0.5 rounded-md bg-sky-500/20 text-sky-300 text-[10px] font-black">
                          👤 Bireysel
                        </span>
                        <span>{grp.personName || 'Kişisel'}</span>
                        <span>·</span>
                        <span className="text-sky-300">{grp.type}</span>
                        <span className="px-1.5 py-0.5 rounded-md bg-purple-500/20 text-purple-300 text-[10px] font-black">
                          {grp.dayCount} Gün
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-400 truncate mt-0.5">
                        {trDateFormatter(grp.startDate)}
                        {grp.endDate !== grp.startDate
                          ? ` – ${trDateFormatter(grp.endDate)} (${grp.dayCount} Gün)`
                          : ''}{' '}
                        · {grp.desc || grp.type}
                      </div>
                    </div>
                    {onSaveLocalNotes && (
                      <button
                        type="button"
                        onClick={() =>
                          onSaveLocalNotes(localNotes.filter((item) => !idSet.has(item.id)))
                        }
                        className="p-1.5 rounded-lg bg-rose-950/60 hover:bg-rose-900 text-rose-300 transition cursor-pointer shrink-0"
                        title={
                          grp.dayCount > 1
                            ? `${grp.dayCount} günlük bireysel kayıt aralığını sil`
                            : 'Bireysel Kaydı Sil'
                        }
                        aria-label={
                          grp.dayCount > 1
                            ? `${grp.dayCount} günlük bireysel kayıt aralığını sil`
                            : 'Bireysel Kaydı Sil'
                        }
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent;
};
