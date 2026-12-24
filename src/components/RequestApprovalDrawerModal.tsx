import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Clock,
  Download,
  FileText,
  Image as ImageIcon,
  Printer,
  Send,
  Share2,
  ShieldCheck,
  X,
  XCircle,
} from 'lucide-react';
import {
  AuthorizedAdminDoc,
  InstitutionUnitDoc,
  UnitLeaveRequestDoc,
  UnitTableMetaDoc,
} from '../types';
import {
  canUserSignCurrentStage,
  formatTurkishStampDateTime,
  getRequestStageMeta,
  getWorkflowStepsForRequest,
  isLeaveRequestPendingStatus,
} from '../utils/approvalWorkflow';
import {
  downloadOfficialPaperHtml,
  downloadOfficialPaperPng,
  OfficialLeavePetitionPaper,
  OfficialShiftSwapPaper,
  printOfficialPaperElement,
  requestDateISO,
} from './OfficialLeaveSwapForms';
import { SignaturePadBox, getSavedSignatureFromStorage } from './SignaturePadBox';
import {
  advanceUnitLeaveRequestStageInCloud,
  getActiveAdminAssignmentId,
  isPreviewReadOnlyLocked,
  rejectOrDeleteUnitLeaveRequestInCloud,
} from '../services/institutionUnitService';
import { db } from '../firebase';
import { checkApprovals, fetchParafs, ownDesc, type CheckedStamp, type ParafRecord } from '../services/paraf';
import { trDateFormatter } from '../shiftEngine';
import { isCapacitorNative } from '../services/platform/platformService';

interface RequestApprovalDrawerModalProps {
  requestDoc: UnitLeaveRequestDoc;
  unit?: InstitutionUnitDoc | null;
  knownUnits?: InstitutionUnitDoc[];
  authorizedAdmins?: AuthorizedAdminDoc[];
  tableMeta?: UnitTableMetaDoc | null;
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

const CHECK_LABEL = {
  VERIFIED: 'Kayıt doğrulandı',
  CHANGED: 'İçerik sonradan değişmiş',
} as const;

const StampCheckLine: React.FC<{ stamp: Partial<CheckedStamp>; isLight: boolean }> = ({ stamp, isLight }) => {
  if (!stamp.check || stamp.check === 'UNRECORDED') return null;
  const ok = stamp.check === 'VERIFIED';
  const Icon = ok ? ShieldCheck : AlertCircle;
  const tone = ok ? '' : stamp.check === 'CHANGED' ? (isLight ? 'text-rose-700' : 'text-rose-300') : isLight ? 'text-amber-800' : 'text-amber-300';
  return (
    <p className={`mt-1 flex items-start gap-1 font-semibold ${tone}`}>
      <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      {ok && stamp.deviceCheck ? 'Ekran kilidiyle doğrulandı' : CHECK_LABEL[stamp.check]}
    </p>
  );
};

export const RequestApprovalDrawerModal: React.FC<RequestApprovalDrawerModalProps> = ({
  requestDoc,
  unit = null,
  knownUnits,
  authorizedAdmins = NO_ADMINS,
  tableMeta = null,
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
  const isReadOnlyPreview = Boolean(readOnlyPreview || isPreviewReadOnlyLocked());
  const paperRef = useRef<HTMLDivElement | null>(null);
  const [signatureDataUrl, setSignatureDataUrl] = useState<string>(() =>
    getSavedSignatureFromStorage(currentSignerName)
  );
  const [showDigitalSignatures, setShowDigitalSignatures] = useState<boolean>(true);
  const [showRejectBox, setShowRejectBox] = useState<boolean>(false);
  const [rejectReason, setRejectReason] = useState<string>('');
  const [busy, setBusy] = useState<boolean>(false);
  const [exporting, setExporting] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>('');

  const isSwap = requestDoc.type === 'Nöbet Değişimi';
  const stageMeta = useMemo(() => getRequestStageMeta(requestDoc), [requestDoc]);
  /** `null`: okunuyor. `'unavailable'`: bağlantı yok ya da kurallar henüz yayınlanmadı. */
  const [records, setRecords] = useState<ParafRecord[] | 'unavailable' | null>(null);
  useEffect(() => {
    let active = true;
    fetchParafs(db, requestDoc.unitId, requestDoc.id).then(
      (list) => active && setRecords(list),
      () => active && setRecords('unavailable')
    );
    return () => {
      active = false;
    };
  }, [requestDoc.unitId, requestDoc.id, requestDoc.status]);
  const checkedDoc = useMemo<UnitLeaveRequestDoc>(
    () => (Array.isArray(records) ? { ...requestDoc, approvals: checkApprovals(requestDoc, records) } : requestDoc),
    [requestDoc, records]
  );
  const contentChanged = Object.values(checkedDoc.approvals ?? {}).some((stamp) => (stamp as Partial<CheckedStamp>)?.check === 'CHANGED');
  const rejectedBy =
    (Array.isArray(records) && records.find((r) => r.stage === 'rejected')?.signerName) || requestDoc.rejectedBy;
  const steps = useMemo(() => getWorkflowStepsForRequest(checkedDoc, unit), [checkedDoc, unit]);
  const activeAssignmentId = isAdminPortal ? getActiveAdminAssignmentId() : null;
  const effectiveKnownUnits = useMemo(
    () =>
      knownUnits && knownUnits.length > 0
        ? unit && !knownUnits.some((u) => u.id === unit.id)
          ? [unit, ...knownUnits]
          : knownUnits
        : unit
          ? [unit]
          : undefined,
    [knownUnits, unit]
  );
  const permission = useMemo(
    () =>
      canUserSignCurrentStage({
        req: requestDoc,
        workerName: currentSignerName,
        myAdminDoc,
        isSuperAdmin,
        isAuthorizedAdmin,
        isAdminPortal,
        unit,
        activeAssignmentId,
        knownUnits: effectiveKnownUnits,
        fallbackGroupMembers,
        fallbackGroupNames,
        authorizedAdmins,
      }),
    [
      requestDoc,
      currentSignerName,
      myAdminDoc,
      isSuperAdmin,
      isAuthorizedAdmin,
      isAdminPortal,
      unit,
      activeAssignmentId,
      effectiveKnownUnits,
      fallbackGroupMembers,
      fallbackGroupNames,
      authorizedAdmins,
    ]
  );

  const isPending = isLeaveRequestPendingStatus(requestDoc.status);
  const isApproved = requestDoc.status === 'APPROVED';
  const isRejected = requestDoc.status === 'REJECTED';

  const safeFileBase = `${isSwap ? 'nobet_degisim_formu' : 'izin_dilekcesi'}_${requestDoc.personName
    .trim()
    .replace(/\s+/g, '_')
    .toLowerCase()}_${requestDoc.startDate}`;

  const handleAdvanceStage = async (forceFinal = false) => {
    setBusy(true);
    setErrorMsg('');
    try {
      const res = await advanceUnitLeaveRequestStageInCloud({
        reqDoc: requestDoc,
        signerName: currentSignerName || 'Yetkili',
        signatureDataUrl: signatureDataUrl || undefined,
        forceFinalApprove: forceFinal,
        isAdminPortal,
        overrideNextStatus: !forceFinal ? permission.personalNextStatus : undefined,
        overrideApprovalKey: !forceFinal ? permission.personalApprovalKey : undefined,
        unit,
        myAdminDoc,
        activeAssignmentId,
      });

      if (res.nextStatus === 'APPROVED') {
        onTriggerToast?.(
          'Resmi Form Onaylandı',
          `${requestDoc.personName} için ${res.addedDays} günlük ${requestDoc.type} onaylandı ve çizelgeye işlendi. Form çıktıya hazır!`
        );
      } else {
        const nextStageInfo = getRequestStageMeta({
          ...requestDoc,
          status: res.nextStatus,
        });
        onTriggerToast?.(
          'Onay kaydedildi',
          `Talep bir sonraki aşamaya iletildi: ${nextStageInfo.label}`
        );
      }
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Onay işlemi kaydedilemedi.');
    } finally {
      setBusy(false);
    }
  };

  const handleReject = async () => {
    setBusy(true);
    setErrorMsg('');
    try {
      await rejectOrDeleteUnitLeaveRequestInCloud(
        requestDoc.unitId,
        requestDoc.id,
        rejectReason.trim() || undefined,
        requestDoc.desc,
        currentSignerName || 'Yetkili',
        {
          unit,
          myAdminDoc,
          activeAssignmentId,
        }
      );
      onTriggerToast?.(
        'Talep Reddedildi',
        `${requestDoc.personName} personeline ret bildirimi gönderildi.`
      );
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Talep reddedilemedi.');
    } finally {
      setBusy(false);
    }
  };

  const handlePrint = () => {
    if (isCapacitorNative()) {
      void handleDownloadHtml();
      return;
    }
    const ok = printOfficialPaperElement(
      paperRef.current,
      isSwap ? 'Nöbet Değişikliği Talep Formu' : 'Yıllık İzin Dilekçesi',
      isSwap ? 'landscape' : 'portrait'
    );
    if (!ok) {
      onTriggerToast?.('Yazdırma Başlatılamadı', 'Tarayıcı yazdırma penceresi açılamadı.');
    }
  };

  const handleSharePng = async () => {
    setExporting(true);
    try {
      const res = await downloadOfficialPaperPng(paperRef.current, safeFileBase, 'share');
      if (res.ok) {
        onTriggerToast?.('Paylaşıma Hazır', `${safeFileBase}.png paylaşım ekranı açıldı.`);
      } else {
        onTriggerToast?.('Paylaşılamadı', res.error || 'Form görseli oluşturulamadı.');
      }
    } finally {
      setExporting(false);
    }
  };

  const handleDownloadPng = async () => {
    setExporting(true);
    try {
      const res = await downloadOfficialPaperPng(paperRef.current, safeFileBase, 'download');
      if (res.ok) {
        onTriggerToast?.('Görsel İndirildi', `${safeFileBase}.png kaydedildi.`);
      } else {
        onTriggerToast?.('İndirilemedi', res.error || 'PNG oluşturulamadı.');
      }
    } finally {
      setExporting(false);
    }
  };

  const handleDownloadHtml = async () => {
    setExporting(true);
    try {
      const res = await downloadOfficialPaperHtml(
        paperRef.current,
        safeFileBase,
        isSwap ? 'Nöbet Değişikliği Talep Formu' : 'Yıllık İzin Dilekçesi',
        isSwap ? 'landscape' : 'portrait'
      );
      if (res.ok) {
        onTriggerToast?.('Belge İndirildi', `${safeFileBase}.html kaydedildi.`);
      } else {
        onTriggerToast?.('İndirilemedi', res.error || 'Belge oluşturulamadı.');
      }
    } finally {
      setExporting(false);
    }
  };

  const modalContent = (
    <div
      data-no-swipe="true"
      onClick={onClose}
      className="fixed inset-0 z-[120] bg-black/75 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 safe-pt safe-pb animate-fade-in"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-4xl max-h-[92dvh] rounded-2xl border shadow-2xl overflow-hidden flex flex-col ${
          isLight
            ? 'bg-white border-slate-200 text-slate-900'
            : 'bg-[#0d1422] border-slate-800 text-slate-100'
        }`}
      >
        {/* Header */}
        <div
          className={`px-4 sm:px-5 py-3.5 border-b flex items-center justify-between gap-3 shrink-0 ${
            isLight ? 'bg-slate-50 border-slate-200' : 'bg-[#0a101d] border-slate-800'
          }`}
        >
          <div className="min-w-0 flex items-center gap-2.5">
            <div
              className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 ${
                isApproved
                  ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-500'
                  : isRejected
                  ? 'bg-rose-500/15 border-rose-500/35 text-rose-500'
                  : 'bg-sky-500/15 border-sky-500/35 text-sky-400'
              }`}
            >
              <FileText className="w-4.5 h-4.5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-sm sm:text-base font-extrabold truncate">
                  {isSwap ? 'Nöbet Değişikliği Talep Formu' : 'Resmi İzin Dilekçesi'}
                </h3>
                <span
                  className={`px-2 py-0.5 rounded-md border text-[10.5px] font-bold ${stageMeta.colorClass}`}
                >
                  {stageMeta.label}
                </span>
              </div>
              <p className={`text-xs truncate mt-0.5 ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                {requestDoc.personName} · {trDateFormatter(requestDoc.startDate)}
                {requestDoc.endDate && requestDoc.endDate !== requestDoc.startDate
                  ? ` – ${trDateFormatter(requestDoc.endDate)}`
                  : ''}
                {requestDoc.swapWithPerson ? ` ⇄ ${requestDoc.swapWithPerson}` : ''}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className={`w-8 h-8 rounded-xl flex items-center justify-center transition cursor-pointer shrink-0 ${
              isLight
                ? 'bg-slate-200/70 hover:bg-slate-200 text-slate-700'
                : 'bg-slate-800 hover:bg-slate-700 text-slate-300'
            }`}
            aria-label="Kapat"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
          {/* Multi-Stage Workflow Progress Stepper */}
          <div
            className={`p-3.5 rounded-xl border space-y-2.5 ${
              isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-900/60 border-slate-800'
            }`}
          >
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="text-[11px] font-bold uppercase tracking-wider text-sky-500">
                Onay durumu
              </span>
              {requestDoc.verificationCode && (
                <span
                  className={`text-[10.5px] font-mono font-semibold ${
                    isLight ? 'text-slate-500' : 'text-slate-400'
                  }`}
                >
                  Kod: {requestDoc.verificationCode}
                </span>
              )}
            </div>

            <div className={`grid grid-cols-2 gap-2 ${steps.length > 4 ? 'sm:grid-cols-5' : 'sm:grid-cols-4'}`}>
              {steps.map((step, idx) => (
                <div
                  key={step.key}
                  className={`p-2.5 rounded-xl border text-xs flex flex-col gap-1 ${
                    step.status === 'done'
                      ? isLight
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                        : 'bg-emerald-950/30 border-emerald-500/35 text-emerald-200'
                      : step.status === 'current'
                      ? isLight
                        ? 'bg-amber-50 border-amber-300 text-amber-950'
                        : 'bg-amber-950/30 border-amber-500/45 text-amber-200'
                      : step.status === 'rejected'
                      ? isLight
                        ? 'bg-rose-50 border-rose-200 text-rose-900'
                        : 'bg-rose-950/30 border-rose-500/40 text-rose-200'
                      : isLight
                      ? 'bg-white border-slate-200 text-slate-400'
                      : 'bg-slate-950/50 border-slate-800 text-slate-500'
                  }`}
                >
                  <div className="flex items-center gap-1.5 font-bold">
                    {step.status === 'done' ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                    ) : step.status === 'current' ? (
                      <Clock className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                    ) : step.status === 'rejected' ? (
                      <XCircle className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                    ) : (
                      <span className="w-4 h-4 rounded-full border border-current text-[10px] flex items-center justify-center shrink-0">
                        {idx + 1}
                      </span>
                    )}
                    <span className="truncate">{step.shortLabel}</span>
                  </div>
                  {step.stamp ? (
                    <div className="text-[11px] leading-snug">
                      <p className="break-words">{step.stamp.signedBy}</p>
                      <p className="tabular-nums opacity-85">{formatTurkishStampDateTime(step.stamp.signedAtIso)}</p>
                      <StampCheckLine stamp={step.stamp as Partial<CheckedStamp>} isLight={isLight} />
                    </div>
                  ) : (
                    <div className="text-[10px] opacity-75">
                      {step.status === 'skipped' ? 'Doğrudan müdür onayı' : step.status === 'current'
                        ? 'Onay bekleniyor'
                        : step.status === 'rejected'
                        ? 'Reddedildi'
                        : 'Sıra bekliyor'}
                    </div>
                  )}
                </div>
              ))}
            </div>

            {contentChanged && (
              <p
                role="alert"
                className={`p-2.5 rounded-lg border text-xs font-semibold flex items-start gap-2 ${
                  isLight ? 'bg-rose-50 border-rose-200 text-rose-800' : 'bg-rose-950/35 border-rose-500/35 text-rose-200'
                }`}
              >
                <AlertCircle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" aria-hidden="true" />
                Talep onaydan sonra değiştirilmiş. Tarihleri ve açıklamayı talep sahibine sormadan onaylama.
              </p>
            )}

            {records === 'unavailable' && (
              <p className={`text-[11px] ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                Onay kayıtları şu an okunamıyor. Adlar ve saatler belgede yazdığı gibi gösteriliyor.
              </p>
            )}

            {isRejected && (requestDoc.rejectionReason || rejectedBy) && (
              <div
                className={`p-2.5 rounded-lg border text-xs flex items-start gap-2 ${
                  isLight
                    ? 'bg-rose-50 border-rose-200 text-rose-800'
                    : 'bg-rose-950/35 border-rose-500/35 text-rose-200'
                }`}
              >
                <AlertCircle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
                <div>
                  <strong>Reddeden:</strong> {rejectedBy || 'Yetkili'}
                  {requestDoc.rejectionReason ? ` — ${requestDoc.rejectionReason}` : ''}
                </div>
              </div>
            )}
          </div>

          {/* Print / Export Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setShowDigitalSignatures(true)}
                className={`h-8 px-2.5 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                  showDigitalSignatures
                    ? 'bg-sky-600 border-sky-500 text-white'
                    : isLight
                    ? 'bg-white border-slate-300 text-slate-700'
                    : 'bg-slate-900 border-slate-700 text-slate-300'
                }`}
              >
                Onay kayıtlarıyla
              </button>
              <button
                type="button"
                onClick={() => setShowDigitalSignatures(false)}
                className={`h-8 px-2.5 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                  !showDigitalSignatures
                    ? 'bg-sky-600 border-sky-500 text-white'
                    : isLight
                    ? 'bg-white border-slate-300 text-slate-700'
                    : 'bg-slate-900 border-slate-700 text-slate-300'
                }`}
              >
                İmza boşluğuyla
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handlePrint}
                className={`h-8.5 px-3 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer ${
                  isApproved
                    ? 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-xs'
                    : isLight
                    ? 'bg-slate-900 hover:bg-slate-800 text-white'
                    : 'bg-slate-800 hover:bg-slate-700 text-white'
                }`}
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Yazdır / PDF</span>
              </button>
              <button
                type="button"
                disabled={exporting}
                onClick={() => void handleSharePng()}
                className="h-8.5 px-3 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer"
              >
                <Share2 className="w-3.5 h-3.5" />
                <span>Paylaş</span>
              </button>
              <button
                type="button"
                disabled={exporting}
                onClick={() => void handleDownloadPng()}
                className={`h-8.5 px-3 rounded-lg border text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer ${
                  isLight
                    ? 'bg-white hover:bg-slate-100 border-slate-300 text-slate-800'
                    : 'bg-slate-900 hover:bg-slate-800 border-slate-700 text-slate-100'
                }`}
              >
                <ImageIcon className="w-3.5 h-3.5 text-sky-500" />
                <span>{exporting ? 'Hazırlanıyor...' : 'PNG İndir'}</span>
              </button>
              <button
                type="button"
                disabled={exporting}
                onClick={() => void handleDownloadHtml()}
                className={`h-8.5 px-3 rounded-lg border text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer ${
                  isLight
                    ? 'bg-white hover:bg-slate-100 border-slate-300 text-slate-800'
                    : 'bg-slate-900 hover:bg-slate-800 border-slate-700 text-slate-100'
                }`}
              >
                <Download className="w-3.5 h-3.5 text-amber-500" />
                <span>Belge İndir</span>
              </button>
            </div>
          </div>

          {/* Live Official A4 Paper Form Container */}
          <div className="overflow-x-auto pb-1">
            <div className="min-w-[540px]">
              {isSwap ? (
                <OfficialShiftSwapPaper
                  ref={paperRef}
                  unit={unit}
                  authorizedAdmins={authorizedAdmins}
                  tableMeta={tableMeta}
                  showDigitalSignatures={showDigitalSignatures}
                  data={{
                    personName: requestDoc.personName,
                    groupIdx: requestDoc.groupIdx,
                    startDate: requestDoc.startDate,
                    swapTargetDate: requestDoc.swapTargetDate,
                    swapWithPerson: requestDoc.swapWithPerson,
                    partnerGroupIdx: requestDoc.partnerGroupIdx,
                    swapShiftType: requestDoc.swapShiftType,
                    desc: ownDesc(requestDoc),
                    applicationDateISO: requestDateISO(requestDoc.createdAt),
                    verificationCode: requestDoc.verificationCode,
                    approvals: checkedDoc.approvals,
                    status: requestDoc.status,
                  }}
                />
              ) : (
                <OfficialLeavePetitionPaper
                  ref={paperRef}
                  unit={unit}
                  authorizedAdmins={authorizedAdmins}
                  tableMeta={tableMeta}
                  showDigitalSignatures={showDigitalSignatures}
                  data={{
                    personName: requestDoc.personName,
                    applicantTitle: requestDoc.applicantTitle,
                    startDate: requestDoc.startDate,
                    endDate: requestDoc.endDate,
                    groupIdx: requestDoc.groupIdx,
                    desc: ownDesc(requestDoc),
                    applicationDateISO: requestDateISO(requestDoc.createdAt),
                    verificationCode: requestDoc.verificationCode,
                    approvals: checkedDoc.approvals,
                    status: requestDoc.status,
                  }}
                />
              )}
            </div>
          </div>

          {/* Active Stage Sign & Approve Box */}
          {isPending && isReadOnlyPreview && (
            <div
              className={`p-3.5 rounded-xl border flex items-start gap-2.5 text-xs ${
                isLight
                  ? 'bg-amber-50 border-amber-200 text-amber-900'
                  : 'bg-amber-950/30 border-amber-500/35 text-amber-200'
              }`}
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-500" />
              <div className="space-y-0.5">
                <div className="font-extrabold">Salt Okunur Önizleme</div>
                <div className="opacity-85 leading-relaxed">
                  Önizleme modunda onay veya ret işlemi yapılamaz. İşlem için üst çubuktan
                  “Vekâleten işlem yap” ile oturum açın.
                </div>
              </div>
            </div>
          )}
          {isPending && !isReadOnlyPreview && permission.isSelfBlocked && (
            <div
              className={`p-3.5 rounded-xl border flex items-start gap-2.5 text-xs ${
                isLight
                  ? 'bg-rose-50 border-rose-200 text-rose-900'
                  : 'bg-rose-950/30 border-rose-500/35 text-rose-200'
              }`}
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-500" />
              <div className="space-y-0.5">
                <div className="font-extrabold">{permission.waitingForLabel}</div>
                <div className="opacity-85 leading-relaxed">{permission.reasonLabel}</div>
              </div>
            </div>
          )}
          {isPending && permission.canSign && !isReadOnlyPreview && !permission.isSelfBlocked && (
            <div
              className={`p-4 rounded-xl border space-y-3 ${
                isLight
                  ? 'bg-emerald-50/60 border-emerald-200'
                  : 'bg-emerald-950/20 border-emerald-500/35'
              }`}
            >
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0" />
                  <span className="text-xs font-extrabold">{permission.reasonLabel}</span>
                </div>
                <span className="text-[11px] font-semibold opacity-80">
                  İmzalayan: {currentSignerName}
                </span>
              </div>

              <SignaturePadBox
                value={signatureDataUrl}
                onChange={setSignatureDataUrl}
                signerName={currentSignerName}
                isLight={isLight}
                compact
              />

              {errorMsg && (
                <div className="p-2.5 rounded-lg bg-rose-500/15 border border-rose-500/35 text-rose-400 text-xs font-semibold">
                  {errorMsg}
                </div>
              )}

              {showRejectBox && (
                <div className="space-y-2 pt-1">
                  <input
                    type="text"
                    value={rejectReason}
                    onChange={(e) => setRejectReason(e.target.value)}
                    maxLength={160}
                    placeholder="Reddetme gerekçesi (isteğe bağlı)..."
                    className={`w-full h-9 px-3 rounded-lg border text-xs font-medium outline-none ${
                      isLight
                        ? 'bg-white border-rose-300 text-slate-900'
                        : 'bg-slate-950 border-rose-500/40 text-white'
                    }`}
                  />
                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowRejectBox(false)}
                      className="h-8 px-3 rounded-lg text-xs font-semibold opacity-75 cursor-pointer"
                    >
                      İptal
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleReject()}
                      className="h-8 px-3.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer"
                    >
                      {busy ? 'İşleniyor...' : 'Reddetmeyi Onayla'}
                    </button>
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setShowRejectBox((v) => !v)}
                  className={`h-9.5 px-3.5 rounded-xl border text-xs font-bold transition cursor-pointer ${
                    isLight
                      ? 'bg-white hover:bg-rose-50 border-rose-200 text-rose-600'
                      : 'bg-rose-950/40 hover:bg-rose-900/50 border-rose-500/35 text-rose-300'
                  }`}
                >
                  Talebi Reddet
                </button>

                <div className="flex flex-wrap items-center gap-2">
                  {permission.canDirectFinalApprove && stageMeta.nextStatus !== 'APPROVED' && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleAdvanceStage(true)}
                      className={`h-9.5 px-3.5 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer ${
                        isLight
                          ? 'bg-amber-50 hover:bg-amber-100 border-amber-300 text-amber-900'
                          : 'bg-amber-500/15 hover:bg-amber-500/25 border-amber-500/40 text-amber-300'
                      }`}
                      title="Ara aşamaları beklemeden doğrudan Kurum Müdürü son onayıyla çizelgeye işle"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Doğrudan müdür onayı</span>
                    </button>
                  )}

                  {(!permission.canDirectFinalApprove || permission.canAdvanceCurrentStage) && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleAdvanceStage(false)}
                      className="h-9.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-extrabold inline-flex items-center gap-1.5 shadow-sm transition cursor-pointer"
                    >
                      {(permission.personalNextStatus || stageMeta.nextStatus) === 'APPROVED' ? (
                        <CheckCircle2 className="w-4 h-4" />
                      ) : (
                        <Send className="w-3.5 h-3.5" />
                      )}
                      <span>
                        {busy
                          ? 'Kaydediliyor...'
                          : permission.personalButtonLabel || stageMeta.actionButtonLabel}
                      </span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Notice when pending but current user is NOT authorized for this stage or is blocked by self-approval */}
          {isPending && !permission.canSign && !isReadOnlyPreview && !permission.isSelfBlocked && (
            <div
              className={`p-3.5 rounded-xl border flex items-start gap-2.5 text-xs ${
                permission.isSelfBlocked
                  ? isLight
                    ? 'bg-rose-50 border-rose-200 text-rose-800'
                    : 'bg-rose-950/35 border-rose-500/40 text-rose-200'
                  : isLight
                  ? 'bg-amber-50 border-amber-200 text-amber-900'
                  : 'bg-amber-950/30 border-amber-500/35 text-amber-200'
              }`}
            >
              <AlertCircle
                className={`w-4 h-4 shrink-0 mt-0.5 ${
                  permission.isSelfBlocked ? 'text-rose-500' : 'text-amber-500'
                }`}
              />
              <div className="space-y-0.5">
                <div className="font-extrabold">
                  {permission.waitingForLabel || stageMeta.label}
                </div>
                {permission.reasonLabel && (
                  <div className="opacity-85 leading-relaxed">{permission.reasonLabel}</div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent;
};
