import { useLeaveSubmission } from '../hooks/useLeaveSubmission';
import React, { useState, useMemo, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  AppSettings,
  AuthorizedAdminDoc,
  InstitutionUnitDoc,
  NoteItem,
  RefRecord,
  UnitLeaveRequestDoc,
  UnitProfileLockDoc,
  UnitTableMetaDoc,
} from '../types';
import {
  querySingleDayForGroup,
  getActiveReferenceForDate,
  trDateFormatter,
  toISODate,
  addDays,
  createLocalDate,
  isSamePersonNameTR,
  countInclusiveDays,
  groupConsecutiveRecords,
  expandDateRangeISO,
  findSecurityConcurrentLeaveConflict,
  isSecurityNwhMode,
} from '../shiftEngine';
import { formatTitleCaseTR } from '../storage';
import { isLightTheme } from '../themes';
import { getRemainingAnnualLeave } from '../utils/annualLeave';
import {
  addUnitRosterNoteRangeToCloud,
  isPreviewReadOnlyLocked,
} from '../services/institutionUnitService';
import { resolvePrivateAttachmentDownloadUrl } from '../services/privateAttachmentService';
import {
  Trash2,
  ArrowRight,
  Users,
  Send,
  CheckCircle2,
  Clock,
  ShieldCheck,
  X,
  Eye,
  Image as ImageIcon,
  AlertCircle,
  FileText,
  Printer,
} from 'lucide-react';
import { ReportPhotoUploadBox } from './ReportPhotoUploadBox';
import { ReportPhotoAttachment } from '../utils/reportPhotoUtils';
import { DocumentViewerModal, PreviewDocumentItem } from './DocumentViewerModal';
import {
  OfficialLeavePetitionPaper,
  OfficialShiftSwapPaper,
  printOfficialPaperElement,
} from './OfficialLeaveSwapForms';
import { SignaturePadBox, getSavedSignatureFromStorage } from './SignaturePadBox';
import { RequestApprovalDrawerModal } from './RequestApprovalDrawerModal';
import {
  findPersonGroupIndicesInRoster,
  getRequestStageMeta,
  isLeaveRequestPendingStatus,
} from '../utils/approvalWorkflow';

const APPLICANT_TITLE_STORAGE_KEY = 'vardiya112_applicant_title_v1';

interface QuickNoteModalProps {
  dateISO: string;
  settings: AppSettings;
  refHistory: RefRecord[];
  notes: NoteItem[];
  allNotes?: NoteItem[];
  activeUnit?: InstitutionUnitDoc | null;
  activeUnitLeaveRequests?: UnitLeaveRequestDoc[];
  activeUnitProfileLocks?: UnitProfileLockDoc[];
  activeUnitTableMeta?: UnitTableMetaDoc | null;
  authorizedAdmins?: AuthorizedAdminDoc[];
  myAdminDoc?: AuthorizedAdminDoc | null;
  isSuperAdmin?: boolean;
  isAuthorizedAdmin?: boolean;
  currentUserUid?: string | null;
  isAdminBureauMode?: boolean;
  readOnlyPreview?: boolean;
  activeProfileName?: string;
  onSaveNote: (note: NoteItem) => void;
  onSaveNotesBatch?: (notesToAdd: NoteItem[]) => void;
  onDeleteNote: (id: number) => void;
  onDeleteNotesBatch?: (idsToRemove: number[]) => void;
  onRememberWorkerName?: (workerName: string) => void;
  onTriggerToast?: (title: string, message: string) => void;
  onGoToDetail?: () => void;
  onDismiss: () => void;
  /** Takas panosundan açılınca Nöbet Değişimi formunu doldurulmuş başlatır. */
  initialNoteType?: 'İzin / Rapor' | 'İcap Nöbeti' | '24 Saat Nöbet' | 'Nöbet Değişimi' | 'Not';
  initialSwapWithPerson?: string;
  initialSwapShiftType?: 'GUNDUZ' | 'AKSAM';
}

const LEAVE_SUB_TYPES = [
  'Yıllık İzin',
  'İdari İzin',
  'Ücretsiz İzin',
  'Raporlu',
  'Mazeret İzni',
] as const;
type LeaveSubType = (typeof LEAVE_SUB_TYPES)[number];

export const QuickNoteModal: React.FC<QuickNoteModalProps> = ({
  dateISO,
  settings,
  refHistory,
  notes,
  allNotes,
  activeUnit = null,
  activeUnitLeaveRequests = [],
  activeUnitProfileLocks = [],
  activeUnitTableMeta = null,
  authorizedAdmins = [],
  myAdminDoc = null,
  isSuperAdmin = false,
  isAuthorizedAdmin = false,
  currentUserUid = null,
  isAdminBureauMode = false,
  readOnlyPreview = false,
  activeProfileName,
  onSaveNote,
  onSaveNotesBatch,
  onDeleteNote,
  onDeleteNotesBatch,
  onRememberWorkerName,
  onTriggerToast,
  onGoToDetail,
  onDismiss,
  initialNoteType,
  initialSwapWithPerson,
  initialSwapShiftType,
}) => {
  const isLight = isLightTheme(settings.theme);

  const [noteType, setNoteType] = useState<
    'İzin / Rapor' | 'İcap Nöbeti' | '24 Saat Nöbet' | 'Nöbet Değişimi' | 'Not'
  >(initialNoteType ?? 'İzin / Rapor');
  const [leaveSubType, setLeaveSubType] = useState<LeaveSubType>('Yıllık İzin');
  const [noteDesc, setNoteDesc] = useState('');
  const [endDateISO, setEndDateISO] = useState<string>('');
  const { submitLeave, personnelPreview } = useLeaveSubmission();
  const [approvalSelected, setSendForAdminApproval] = useState<boolean>(() =>
    Boolean(activeUnit)
  );
  const sendForAdminApproval = personnelPreview || approvalSelected;
  useEffect(() => {
    if (activeUnit?.id) {
      setSendForAdminApproval(true);
    }
  }, [activeUnit?.id]);
  const [submittingApproval, setSubmittingApproval] = useState<boolean>(false);
  const [reportPhoto, setReportPhoto] = useState<ReportPhotoAttachment | null>(null);
  const [previewDoc, setPreviewDoc] = useState<PreviewDocumentItem | null>(null);
  const [applicantTitle, setApplicantTitle] = useState<string>(() => {
    try {
      return localStorage.getItem(APPLICANT_TITLE_STORAGE_KEY) || 'Çağrı Karşılama Personeli';
    } catch {
      return 'Çağrı Karşılama Personeli';
    }
  });
  const [savedSignature, setApplicantSignature] = useState<string>(() =>
    personnelPreview ? '' : getSavedSignatureFromStorage(settings.activeWorkerName)
  );
  const applicantSignature = personnelPreview ? '' : savedSignature;
  const [showLiveOfficialForm, setShowLiveOfficialForm] = useState<boolean>(true);
  const [selectedRequestForModal, setSelectedRequestForModal] =
    useState<UnitLeaveRequestDoc | null>(null);
  const livePaperRef = React.useRef<HTMLDivElement | null>(null);

  const ref = getActiveReferenceForDate(dateISO, refHistory);
  const baseGroupIdx = ref ? ref.myGroupIdx : 0;
  const [adminTargetGroupIdx, setAdminTargetGroupIdx] = useState<number>(baseGroupIdx);
  const myGroupIdx = isAdminBureauMode ? adminTargetGroupIdx : baseGroupIdx;

  const baseDayInfo = useMemo(
    () => querySingleDayForGroup(dateISO, myGroupIdx, settings, refHistory, []),
    [dateISO, myGroupIdx, settings, refHistory]
  );
  const dayInfo = querySingleDayForGroup(dateISO, isAdminBureauMode ? myGroupIdx : null, settings, refHistory, notes);
  const cleanStatusText = dayInfo.statusText.replace(/^[^\wÇĞİÖŞÜçğıöşü24]+\s*/, '');

  const hasOwnShiftOnClickedDate = Boolean(baseDayInfo.dayShift || baseDayInfo.nightShift);

  const nearestOwnShiftDate = useMemo(() => {
    if (hasOwnShiftOnClickedDate) return dateISO;
    const baseD = createLocalDate(dateISO);
    for (let offset = 1; offset <= 10; offset++) {
      const nextISO = toISODate(addDays(baseD, offset));
      const nextInfo = querySingleDayForGroup(nextISO, myGroupIdx, settings, refHistory, []);
      if (nextInfo.dayShift || nextInfo.nightShift) return nextISO;

      const prevISO = toISODate(addDays(baseD, -offset));
      const prevInfo = querySingleDayForGroup(prevISO, myGroupIdx, settings, refHistory, []);
      if (prevInfo.dayShift || prevInfo.nightShift) return prevISO;
    }
    return dateISO;
  }, [dateISO, hasOwnShiftOnClickedDate, myGroupIdx, settings, refHistory]);

  const [swapSourceDate, setSwapSourceDate] = useState<string>(() =>
    hasOwnShiftOnClickedDate ? dateISO : nearestOwnShiftDate
  );
  const [swapTargetDate, setSwapTargetDate] = useState<string>(() =>
    hasOwnShiftOnClickedDate && !initialSwapWithPerson
      ? toISODate(addDays(createLocalDate(dateISO), 1))
      : dateISO
  );
  const [swapShiftType, setSwapShiftType] = useState<'GUNDUZ' | 'AKSAM'>(() => {
    if (initialSwapShiftType) return initialSwapShiftType;
    if (hasOwnShiftOnClickedDate) {
      return baseDayInfo.nightShift ? 'AKSAM' : 'GUNDUZ';
    }
    const nowH = new Date().getHours();
    return nowH >= 19 || nowH < 8 ? 'AKSAM' : 'GUNDUZ';
  });

  // Tüm gruplardaki personelleri (settings + aktif kurum birimi + profil kilitleri) tekilleştirerek topla
  const allSwapCandidateGroups = useMemo(() => {
    const totalGroups = Math.max(
      settings.numGroups || 0,
      activeUnit?.numGroups || 0,
      settings.groupMembers?.length || 0,
      activeUnit?.groupMembers?.length || 0
    );
    const groups: Array<{ groupIdx: number; groupName: string; people: string[] }> = [];

    for (let g = 0; g < totalGroups; g++) {
      const groupName =
        settings.groupNames?.[g] || activeUnit?.groupNames?.[g] || `${g + 1}. Grup`;
      const combinedRaw = [settings.groupMembers?.[g] || '', activeUnit?.groupMembers?.[g] || '']
        .filter(Boolean)
        .join(',');
      const seen: string[] = [];
      combinedRaw
        .split(/[,;\n]+/)
        .map((p) => formatTitleCaseTR(p))
        .filter(Boolean)
        .forEach((name) => {
          if (!seen.some((existing) => isSamePersonNameTR(existing, name))) {
            seen.push(name);
          }
        });

      // Kurum profil kilitlerinde bu gruba kayıtlı olup listede eksik kalmış isimleri de ekle
      activeUnitProfileLocks.forEach((lock) => {
        if (lock.groupIdx === g && lock.personName?.trim()) {
          const formatted = formatTitleCaseTR(lock.personName);
          if (formatted && !seen.some((existing) => isSamePersonNameTR(existing, formatted))) {
            seen.push(formatted);
          }
        }
      });

      groups.push({ groupIdx: g, groupName, people: seen });
    }
    return groups;
  }, [
    settings.numGroups,
    settings.groupNames,
    settings.groupMembers,
    activeUnit,
    activeUnitProfileLocks,
  ]);

  const allSwapCandidates = useMemo(() => {
    const flat: Array<{ name: string; groupIdx: number; groupName: string }> = [];
    allSwapCandidateGroups.forEach((grp) => {
      grp.people.forEach((name) => {
        flat.push({ name, groupIdx: grp.groupIdx, groupName: grp.groupName });
      });
    });
    return flat;
  }, [allSwapCandidateGroups]);

  // Seçili gruptaki personeller
  const myGroupMembers = useMemo(() => {
    return allSwapCandidateGroups[myGroupIdx]?.people || [];
  }, [allSwapCandidateGroups, myGroupIdx]);

  // Varsayılan personel
  const defaultMyPerson = useMemo(() => {
    if (!isAdminBureauMode && settings.activeWorkerName?.trim()) {
      return formatTitleCaseTR(settings.activeWorkerName);
    }
    if (!isAdminBureauMode) {
      const cleanProf =
        activeProfileName && activeProfileName.trim() !== 'Ana Profilim'
          ? formatTitleCaseTR(activeProfileName)
          : '';
      if (cleanProf) return cleanProf;
    }
    return myGroupMembers[0] || '';
  }, [isAdminBureauMode, settings.activeWorkerName, activeProfileName, myGroupMembers]);

  const [swapMyPerson, setSwapMyPerson] = useState<string>(defaultMyPerson);
  const [swapWithPerson, setSwapWithPerson] = useState<string>(initialSwapWithPerson ?? '');
  const [swapGroupFilter, setSwapGroupFilter] = useState<number | 'ALL'>('ALL');

  useEffect(() => {
    if (isAdminBureauMode && myGroupMembers.length > 0) {
      const exists = myGroupMembers.some((m) => isSamePersonNameTR(m, swapMyPerson));
      if (!exists) {
        setSwapMyPerson(myGroupMembers[0]);
      }
    }
  }, [isAdminBureauMode, myGroupMembers, swapMyPerson]);

  useEffect(() => {
    const activeName = swapMyPerson || defaultMyPerson || settings.activeWorkerName || '';
    setApplicantSignature(personnelPreview ? '' : getSavedSignatureFromStorage(activeName));
  }, [swapMyPerson, defaultMyPerson, settings.activeWorkerName]);

  // Karşılık gününde ve vardiyasında nöbetçi olan hedef grup ve personelleri
  const targetDutyGroupInfo = useMemo(() => {
    if (!refHistory || refHistory.length === 0 || !swapTargetDate) return null;
    for (let g = 0; g < settings.numGroups; g++) {
      const gInfo = querySingleDayForGroup(swapTargetDate, g, settings, refHistory, []);
      const isMatch = settings.is24HourSystem
        ? Boolean(gInfo.dayShift || gInfo.nightShift)
        : swapShiftType === 'GUNDUZ'
        ? Boolean(gInfo.dayShift)
        : Boolean(gInfo.nightShift);
      if (isMatch) {
        const gName = settings.groupNames[g] || `${g + 1}. Grup`;
        const people = allSwapCandidateGroups[g]?.people || [];
        return { groupIdx: g, groupName: gName, people };
      }
    }
    return null;
  }, [swapTargetDate, swapShiftType, settings, refHistory, allSwapCandidateGroups]);

  // Seçili değişim personelinin bulunduğu grup bilgisi
  const selectedSwapPartnerMeta = useMemo(() => {
    const trimmed = swapWithPerson.trim();
    if (!trimmed) return null;
    return (
      allSwapCandidates.find((cand) => isSamePersonNameTR(cand.name, trimmed)) || null
    );
  }, [swapWithPerson, allSwapCandidates]);

  // Dropdown için grupları sırala (hedef gün nöbetçi grubu varsa en üstte, ardından tüm diğer gruplar)
  const orderedSwapGroups = useMemo(() => {
    const withPeople = allSwapCandidateGroups.filter((g) => g.people.length > 0);
    if (!targetDutyGroupInfo) return withPeople;
    const targetGrp = withPeople.find((g) => g.groupIdx === targetDutyGroupInfo.groupIdx);
    const others = withPeople.filter((g) => g.groupIdx !== targetDutyGroupInfo.groupIdx);
    return targetGrp ? [targetGrp, ...others] : withPeople;
  }, [allSwapCandidateGroups, targetDutyGroupInfo]);

  // Hızlı seçim listesi: grup filtresi + metin araması (seçili kişi tam eşleşiyorsa diğer adayları gizleme)
  const filteredSwapCandidates = useMemo(() => {
    const base =
      swapGroupFilter === 'ALL'
        ? orderedSwapGroups.flatMap((g) =>
            g.people.map((name) => ({ name, groupIdx: g.groupIdx, groupName: g.groupName }))
          )
        : (allSwapCandidateGroups[swapGroupFilter]?.people || []).map((name) => ({
            name,
            groupIdx: swapGroupFilter,
            groupName:
              allSwapCandidateGroups[swapGroupFilter]?.groupName || `${swapGroupFilter + 1}. Grup`,
          }));

    const query = swapWithPerson.trim().toLocaleLowerCase('tr-TR');
    if (!query) return base;
    const isExactSelection = allSwapCandidates.some((c) => isSamePersonNameTR(c.name, query));
    if (isExactSelection) return base;
    return base.filter(
      (c) =>
        c.name.toLocaleLowerCase('tr-TR').includes(query) ||
        c.groupName.toLocaleLowerCase('tr-TR').includes(query)
    );
  }, [
    swapGroupFilter,
    orderedSwapGroups,
    allSwapCandidateGroups,
    swapWithPerson,
    allSwapCandidates,
  ]);

  // Group consecutive multi-day records into a single range entry with total day count
  const dayNotes = dayInfo.notes || [];
  const groupedDayNotes = useMemo(() => {
    if (dayNotes.length === 0) return [];
    const dayNoteIdSet = new Set(dayNotes.map((n) => n.id));
    const allGrouped = groupConsecutiveRecords(notes);
    return allGrouped.filter((grp) => grp.items.some((it) => dayNoteIdSet.has(it.id)));
  }, [dayNotes, notes]);

  const activeWorkerIdentity = (settings.activeWorkerName || '').trim();
  const dayPendingRequests = useMemo(() => {
    if (isAdminBureauMode) {
      return activeUnitLeaveRequests.filter(
        (req) =>
          isLeaveRequestPendingStatus(req.status) &&
          ((req.startDate <= dateISO && req.endDate >= dateISO) || req.swapTargetDate === dateISO)
      );
    }
    if (!activeWorkerIdentity) return [];
    return activeUnitLeaveRequests.filter(
      (req) =>
        isLeaveRequestPendingStatus(req.status) &&
        (isSamePersonNameTR(req.personName, activeWorkerIdentity) ||
          (req.swapWithPerson && isSamePersonNameTR(req.swapWithPerson, activeWorkerIdentity))) &&
        ((req.startDate <= dateISO && req.endDate >= dateISO) || req.swapTargetDate === dateISO)
    );
  }, [
    isAdminBureauMode,
    activeUnitLeaveRequests,
    activeWorkerIdentity,
    dateISO,
  ]);

  const dayApprovedRequests = useMemo(() => {
    if (isAdminBureauMode) {
      return activeUnitLeaveRequests.filter(
        (req) =>
          req.status === 'APPROVED' &&
          (req.type === 'İzin / Rapor' || req.type === 'Nöbet Değişimi') &&
          ((req.startDate <= dateISO && req.endDate >= dateISO) || req.swapTargetDate === dateISO)
      );
    }
    if (!activeWorkerIdentity) return [];
    return activeUnitLeaveRequests.filter(
      (req) =>
        req.status === 'APPROVED' &&
        (req.type === 'İzin / Rapor' || req.type === 'Nöbet Değişimi') &&
        (isSamePersonNameTR(req.personName, activeWorkerIdentity) ||
          (req.swapWithPerson && isSamePersonNameTR(req.swapWithPerson, activeWorkerIdentity))) &&
        ((req.startDate <= dateISO && req.endDate >= dateISO) || req.swapTargetDate === dateISO)
    );
  }, [isAdminBureauMode, activeUnitLeaveRequests, activeWorkerIdentity, dateISO]);

  const dayRejectedRequests = useMemo(() => {
    if (isAdminBureauMode) {
      return activeUnitLeaveRequests.filter(
        (req) =>
          req.status === 'REJECTED' &&
          ((req.startDate <= dateISO && req.endDate >= dateISO) || req.swapTargetDate === dateISO)
      );
    }
    if (!activeWorkerIdentity) return [];
    return activeUnitLeaveRequests.filter(
      (req) =>
        req.status === 'REJECTED' &&
        isSamePersonNameTR(req.personName, activeWorkerIdentity) &&
        ((req.startDate <= dateISO && req.endDate >= dateISO) || req.swapTargetDate === dateISO)
    );
  }, [
    isAdminBureauMode,
    activeUnitLeaveRequests,
    activeWorkerIdentity,
    dateISO,
  ]);

  const dutyGroupsSummary = useMemo(() => {
    if (!refHistory || refHistory.length === 0) return null;
    let dayGroup = '-';
    let nightGroup = '-';
    for (let g = 0; g < settings.numGroups; g++) {
      const gInfo = querySingleDayForGroup(dateISO, g, settings, refHistory, []);
      const gName = settings.groupNames[g] || `${g + 1}. Grup`;
      if (gInfo.dayShift) dayGroup = gName;
      if (gInfo.nightShift) nightGroup = gName;
    }
    return { dayGroup, nightGroup };
  }, [dateISO, settings, refHistory]);

  const buildLocalNoteRange = (
    startISO: string,
    endISO: string | undefined,
    cleanMy: string,
    cleanWith: string,
    finalDesc: string
  ): NoteItem[] => {
    const isMultiDayAllowed =
      noteType === 'İzin / Rapor' ||
      noteType === 'İcap Nöbeti' ||
      noteType === '24 Saat Nöbet';
    const effectiveEnd =
      isMultiDayAllowed && endISO && endISO.trim() >= startISO ? endISO.trim() : startISO;
    const totalDays = Math.min(60, countInclusiveDays(startISO, effectiveEnd));
    const startD = createLocalDate(startISO);
    const baseId = Date.now();
    const list: NoteItem[] = [];
    const activeAttachment =
      noteType === 'İzin / Rapor' && leaveSubType === 'Raporlu' ? reportPhoto : null;
    for (let i = 0; i < totalDays; i++) {
      const curISO = toISODate(addDays(startD, i));
      list.push({
        id: baseId + i,
        date: curISO,
        type: noteType,
        desc: finalDesc,
        isNewRef: false,
        unitId: activeUnit?.id,
        swapTargetDate: noteType === 'Nöbet Değişimi' ? swapTargetDate : '',
        swapShiftType,
        swapWithPerson: noteType === 'Nöbet Değişimi' ? cleanWith : undefined,
        swapMyPerson: cleanMy,
        targetGroupIdx: myGroupIdx,
        attachmentName: i === 0 ? activeAttachment?.attachmentName : undefined,
        attachmentType: i === 0 ? activeAttachment?.attachmentType : undefined,
        attachmentDataUrl: i === 0 ? activeAttachment?.attachmentDataUrl : undefined,
      });
    }
    return list;
  };

  const handleSave = async () => {
    const cleanWith = formatTitleCaseTR(swapWithPerson);
    const cleanMy = formatTitleCaseTR(swapMyPerson || defaultMyPerson || 'Personel');
    const effectiveSourceDate =
      noteType === 'Nöbet Değişimi' ? swapSourceDate || dateISO : dateISO;

    const partnerPart = cleanWith ? ` (${cleanWith} ile)` : '';
    const rawDesc = noteDesc.trim();
    const resolvedLeaveDesc =
      noteType === 'İzin / Rapor'
        ? !rawDesc
          ? leaveSubType
          : rawDesc.toLocaleLowerCase('tr-TR').includes(leaveSubType.toLocaleLowerCase('tr-TR'))
          ? rawDesc
          : `${leaveSubType} · ${rawDesc}`
        : rawDesc;

    const finalDesc =
      noteType === 'Nöbet Değişimi' && !rawDesc
        ? `${trDateFormatter(effectiveSourceDate)} nöbeti -> ${trDateFormatter(swapTargetDate)} (${
            swapShiftType === 'GUNDUZ' ? 'Sabah - S' : 'Akşam - A'
          })${partnerPart} değişti`
        : resolvedLeaveDesc ||
          (noteType === 'İzin / Rapor'
            ? leaveSubType
            : noteType === 'İcap Nöbeti'
            ? `İcap Nöbeti (${swapShiftType === 'AKSAM' ? 'Akşam - A' : 'Sabah - S'})`
            : noteType === '24 Saat Nöbet'
            ? '24 Saat Nöbet (Tam Gün)'
            : noteType);

    if (!personnelPreview && !isAdminBureauMode && cleanMy && cleanMy !== 'Personel') {
      onRememberWorkerName?.(cleanMy);
    }

    const effectiveEndForRange =
      (noteType === 'İzin / Rapor' ||
        noteType === 'İcap Nöbeti' ||
        noteType === '24 Saat Nöbet') &&
      endDateISO.trim()
        ? endDateISO.trim()
        : effectiveSourceDate;
    const requestedDayCount = countInclusiveDays(effectiveSourceDate, effectiveEndForRange);

    if (noteType === 'İzin / Rapor' && isSecurityNwhMode(settings)) {
      const requestedDates = expandDateRangeISO(effectiveSourceDate, effectiveEndForRange);
      const conflict = findSecurityConcurrentLeaveConflict(
        requestedDates,
        cleanMy,
        allNotes || notes,
        settings
      );
      if (conflict) {
        onTriggerToast?.(
          'Eşzamanlı İzin Engeli (Güvenlik)',
          `Bir kişi izinliyken ikinci bir kişi izin alamaz. ${conflict.conflictPerson} (${conflict.conflictDates
            .slice(0, 3)
            .map(trDateFormatter)
            .join(', ')}${conflict.conflictDates.length > 3 ? ' ...' : ''}) zaten izinli.`
        );
        return;
      }
    }

    const activeAttachment =
      noteType === 'İzin / Rapor' && leaveSubType === 'Raporlu' ? reportPhoto : null;

    // 0. Admin Bureau Mode + Active Unit -> Write directly to official Firestore `/units/{unitId}/rosterNotes`
    if (isAdminBureauMode && activeUnit) {
      if (readOnlyPreview || isPreviewReadOnlyLocked()) {
        onTriggerToast?.(
          'Önizleme Salt Okunur',
          'İşlem yapmak için üst çubuktan “Vekâleten işlem yap” ile oturum açın.'
        );
        return;
      }
      setSubmittingApproval(true);
      try {
        const addedDays = await addUnitRosterNoteRangeToCloud({
          unitId: activeUnit.id,
          startDate: effectiveSourceDate,
          endDate:
            (noteType === 'İzin / Rapor' ||
              noteType === 'İcap Nöbeti' ||
              noteType === '24 Saat Nöbet') &&
            endDateISO.trim()
              ? endDateISO.trim()
              : undefined,
          type: noteType,
          personName: cleanMy,
          groupIdx: myGroupIdx,
          swapWithPerson: noteType === 'Nöbet Değişimi' ? cleanWith : '',
          swapTargetDate: noteType === 'Nöbet Değişimi' ? swapTargetDate : '',
          swapShiftType,
          desc: finalDesc,
          attachmentName: activeAttachment?.attachmentName,
          attachmentType: activeAttachment?.attachmentType,
          attachmentDataUrl: activeAttachment?.attachmentDataUrl,
        });
        onTriggerToast?.(
          'Kurum Sunucusuna Kaydedildi',
          addedDays > 1
            ? `${cleanMy} için ${trDateFormatter(effectiveSourceDate)} – ${trDateFormatter(
                effectiveEndForRange
              )} (${addedDays} Gün) ${noteType} kaydı tek aralık olarak işlendi.`
            : `${cleanMy} için ${noteType} kaydı resmi kurum sunucusuna işlendi.`
        );
        onDismiss();
      } catch {
        onTriggerToast?.(
          'Sunucuya Kaydedilemedi',
          'Kayıt sunucuya işlenirken bir sorun oluştu. Bağlantınızı kontrol edip tekrar deneyin.'
        );
      } finally {
        setSubmittingApproval(false);
      }
      return;
    }

    // 1. If connected to an institution unit and "Yönetici Onayına Gönder" is active:
    if (activeUnit && sendForAdminApproval) {
      setSubmittingApproval(true);
      try {
        try {
          if (!personnelPreview && applicantTitle.trim()) {
            localStorage.setItem(APPLICANT_TITLE_STORAGE_KEY, applicantTitle.trim());
          }
        } catch {
          // ignore storage errors
        }
        const resolvedApplicantGroups = findPersonGroupIndicesInRoster(
          cleanMy,
          activeUnit,
          settings.groupMembers,
          settings.groupNames
        );
        const resolvedApplicantGroupIdx =
          resolvedApplicantGroups.length > 0 ? resolvedApplicantGroups[0] : myGroupIdx;
        if (!await submitLeave({
          unitId: activeUnit.id,
          startDate: effectiveSourceDate,
          endDate: effectiveEndForRange,
          type: noteType,
          personName: cleanMy,
          groupIdx: resolvedApplicantGroupIdx,
          swapWithPerson: noteType === 'Nöbet Değişimi' ? cleanWith : '',
          swapTargetDate: noteType === 'Nöbet Değişimi' ? swapTargetDate : '',
          swapShiftType,
          desc: finalDesc,
          applicantTitle: noteType === 'İzin / Rapor' ? applicantTitle.trim() : undefined,
          partnerGroupIdx:
            noteType === 'Nöbet Değişimi' && selectedSwapPartnerMeta
              ? selectedSwapPartnerMeta.groupIdx
              : -1,
          applicantSignatureDataUrl: applicantSignature || undefined,
          attachmentName: activeAttachment?.attachmentName,
          attachmentType: activeAttachment?.attachmentType,
          attachmentDataUrl: activeAttachment?.attachmentDataUrl,
        })) return;
        const nextFlowMessage =
          noteType === 'Nöbet Değişimi' && cleanWith
            ? `${cleanWith} personeline karşı onay için gönderildi (Sıra: Karşı Personel → GS → İdari Büro → Müdür).`
            : noteType === 'İzin / Rapor'
            ? `Grup Sorumlusu (GS) onayına iletildi (Sıra: GS → Kalite / Büro → Müdür).`
            : `${cleanMy} için ${noteType} talebi yönetici onayına iletildi.`;
        onTriggerToast?.(
          'Onay Süreci Başlatıldı',
          requestedDayCount > 1
            ? `${cleanMy} (${requestedDayCount} Gün) · ${nextFlowMessage}`
            : `${cleanMy} · ${nextFlowMessage}`
        );
        onDismiss();
      } catch (err) {
        const isOffline = typeof navigator !== 'undefined' && navigator.onLine === false;
        if (noteType === 'İzin / Rapor' || personnelPreview || !isOffline) {
          const reason =
            err instanceof Error && err.message.trim()
              ? err.message.trim()
              : 'Talep kurum sunucusuna iletilemedi.';
          onTriggerToast?.(
            'Onay Talebi Gönderilemedi',
            `${reason} İstek GS/yönetici ekranına düşmedi. Lütfen kontrol edip tekrar deneyin.`
          );
          return;
        }
        // Fallback to local save only when offline
        const batchNotes = buildLocalNoteRange(
          effectiveSourceDate,
          endDateISO,
          cleanMy,
          cleanWith,
          finalDesc
        );
        if (onSaveNotesBatch && batchNotes.length > 1) {
          onSaveNotesBatch(batchNotes);
        } else {
          onSaveNote(batchNotes[0]);
        }
        onTriggerToast?.(
          'Çevrimdışı Yerel Kayıt',
          'İnternet bağlantısı olmadığı için talep yalnızca yerel takvime kaydedildi; GS onayına gönderilmedi.'
        );
        onDismiss();
      } finally {
        setSubmittingApproval(false);
      }
      return;
    }

    // 2. Local Personal Calendar Save
    const batchNotes = buildLocalNoteRange(
      effectiveSourceDate,
      endDateISO,
      cleanMy,
      cleanWith,
      finalDesc
    );
    if (onSaveNotesBatch && batchNotes.length > 1) {
      onSaveNotesBatch(batchNotes);
      onTriggerToast?.(
        'Çok Günlü Kayıt Eklendi',
        `${cleanMy} için ${trDateFormatter(effectiveSourceDate)} – ${trDateFormatter(
          effectiveEndForRange
        )} (${batchNotes.length} Gün) ${noteType} tek kayıt aralığı olarak kaydedildi.`
      );
    } else {
      onSaveNote(batchNotes[0]);
    }
    onDismiss();
  };

  const isOfficialFormType = noteType === 'İzin / Rapor' || noteType === 'Nöbet Değişimi';

  const modalContent = (
    <div
      data-no-swipe="true"
      onClick={onDismiss}
      className="fixed inset-0 z-[110] bg-black/70 backdrop-blur-xs flex items-center justify-center p-2.5 sm:p-4 safe-pt safe-pb animate-fade-in"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-h-[92dvh] flex flex-col rounded-2xl border overflow-hidden shadow-2xl transition-all ${
          isOfficialFormType && showLiveOfficialForm ? 'max-w-2xl' : 'max-w-md'
        } ${
          isLight
            ? 'bg-white border-slate-200 text-slate-800'
            : 'bg-[#111622] border-slate-800 text-white'
        }`}
      >
        {/* Header */}
        <div
          className={`px-5 py-4 border-b flex items-start justify-between gap-2 shrink-0 ${
            isLight ? 'border-slate-100' : 'border-slate-800/80'
          }`}
        >
          <div>
            <div className="text-base font-bold">{trDateFormatter(dateISO)}</div>
            <div className="text-xs font-medium text-sky-500 mt-0.5">{cleanStatusText}</div>
            {dutyGroupsSummary && (
              <div className="text-[11px] text-slate-400 mt-1 flex items-center gap-2">
                <span>☀️ Gündüz: {dutyGroupsSummary.dayGroup}</span>
                <span aria-hidden="true">·</span>
                <span>🌙 Gece: {dutyGroupsSummary.nightGroup}</span>
              </div>
            )}
          </div>
          {onGoToDetail && (
            <button
              type="button"
              onClick={onGoToDetail}
              className={`flex items-center gap-1 text-xs font-semibold px-2.5 py-1.5 rounded-lg transition cursor-pointer ${
                isLight
                  ? 'text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200/80'
                  : 'text-slate-300 hover:text-white bg-slate-800/80 hover:bg-slate-800'
              }`}
            >
              <span>Güne Git</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Body */}
        <div className="p-5 flex-1 min-h-0 flex flex-col gap-3.5 overflow-y-auto">
          {/* Pending Approval Requests on this date */}
          {dayPendingRequests.length > 0 && (
            <div className="flex flex-col gap-1.5">
              <span className="text-[11px] font-bold text-amber-400 flex items-center gap-1">
                <Clock className="w-3.5 h-3.5" />
                <span>Bu Gün İçin Onay Sürecindeki Talepler</span>
              </span>
              {dayPendingRequests.map((req) => {
                const reqDays = countInclusiveDays(req.startDate, req.endDate || req.startDate);
                const stageInfo = getRequestStageMeta(req);
                return (
                  <div
                    key={req.id}
                    className="p-2.5 rounded-xl bg-amber-500/15 border border-amber-500/40 text-xs flex items-center justify-between gap-2 flex-wrap"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="font-extrabold text-amber-300 truncate flex items-center gap-1.5 flex-wrap">
                        <span>
                          ⏳ {req.personName} · {req.type}
                        </span>
                        <span className="px-1.5 py-0.5 rounded-md bg-amber-500/25 text-amber-200 text-[10px] font-black">
                          {reqDays} Gün
                        </span>
                        <span className={`px-1.5 py-0.5 rounded-md border text-[9.5px] font-bold ${stageInfo.colorClass}`}>
                          {stageInfo.shortLabel}
                        </span>
                      </div>
                      <div className="text-[11px] text-amber-200/85 truncate mt-0.5">
                        {trDateFormatter(req.startDate)}
                        {req.endDate && req.endDate !== req.startDate
                          ? ` – ${trDateFormatter(req.endDate)}`
                          : ''}{' '}
                        · {req.desc}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {(req.type === 'İzin / Rapor' || req.type === 'Nöbet Değişimi') && (
                        <button
                          type="button"
                          onClick={() => setSelectedRequestForModal(req)}
                          className="px-2.5 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-[10.5px] font-bold flex items-center gap-1 transition cursor-pointer"
                        >
                          <FileText className="w-3.5 h-3.5" />
                          <span>Formu İncele</span>
                        </button>
                      )}
                      {(req.attachmentDataUrl || req.attachmentStoragePath) && (
                        <button
                          type="button"
                          onClick={async () => {
                            const resolvedUrl =
                              req.attachmentDataUrl ||
                              (await resolvePrivateAttachmentDownloadUrl(req.attachmentStoragePath));
                            if (!resolvedUrl) return;
                            setPreviewDoc({
                              title: `${req.personName} · Rapor Fotoğrafı`,
                              fileName: req.attachmentName || 'rapor_fotografi.jpg',
                              mimeType: req.attachmentType || 'image/jpeg',
                              dataUrl: resolvedUrl,
                            });
                          }}
                          className="px-2 py-1.5 rounded-lg bg-purple-600 hover:bg-purple-500 text-white text-[10.5px] font-bold flex items-center gap-1 shrink-0 transition cursor-pointer"
                          title="Rapor Fotoğrafını Görüntüle"
                        >
                          <ImageIcon className="w-3.5 h-3.5" />
                          <span>Rapor</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Approved Official Forms on this date (Ready to Print / Download) */}
          {dayApprovedRequests.length > 0 && (
            <div className="flex flex-col gap-1.5">
              <span className="text-[11px] font-bold text-emerald-400 flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Onaylanmış Resmi Formlar (Çıktıya Hazır)</span>
              </span>
              {dayApprovedRequests.map((req) => (
                <div
                  key={`appr_${req.id}`}
                  className="p-2.5 rounded-xl bg-emerald-500/12 border border-emerald-500/35 text-xs flex items-center justify-between gap-2 flex-wrap"
                >
                  <div className="min-w-0 flex-1">
                    <div className="font-extrabold text-emerald-400 truncate">
                      ✓ {req.personName} · {req.type}
                    </div>
                    <div className="text-[11px] opacity-80 truncate">
                      {trDateFormatter(req.startDate)}
                      {req.endDate && req.endDate !== req.startDate
                        ? ` – ${trDateFormatter(req.endDate)}`
                        : ''}
                      {req.swapWithPerson ? ` ⇄ ${req.swapWithPerson}` : ''}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedRequestForModal(req)}
                    className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[10.5px] font-bold flex items-center gap-1 shrink-0 transition cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>Yazdır / İndir</span>
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* Rejected Requests on this date */}
          {dayRejectedRequests.length > 0 && (
            <div className="flex flex-col gap-1.5">
              <span className="text-[11px] font-bold text-rose-400 flex items-center gap-1">
                <AlertCircle className="w-3.5 h-3.5" />
                <span>Bu Gün İçin Yönetici Tarafından Reddedilen Talepler</span>
              </span>
              {dayRejectedRequests.map((req) => {
                const reqDays = countInclusiveDays(req.startDate, req.endDate || req.startDate);
                return (
                  <div
                    key={req.id}
                    className="p-2.5 rounded-xl bg-rose-500/12 border border-rose-500/40 text-xs flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="font-extrabold text-rose-400 truncate flex items-center gap-1.5 flex-wrap">
                        <span>
                          {req.personName} · {req.type}
                        </span>
                        <span className="px-1.5 py-0.5 rounded-md bg-rose-500/20 text-rose-300 text-[10px] font-black">
                          Reddedildi · {reqDays} Gün
                        </span>
                      </div>
                      <div className="text-[11px] text-rose-300/85 mt-0.5 break-words">
                        {trDateFormatter(req.startDate)}
                        {req.endDate && req.endDate !== req.startDate
                          ? ` – ${trDateFormatter(req.endDate)}`
                          : ''}
                        {req.desc ? ` · ${req.desc}` : ''}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Existing Notes on this date (Consecutive days merged into a single date-range entry) */}
          {groupedDayNotes.length > 0 && (
            <div className="flex flex-col gap-2">
              <span className="text-[11px] font-semibold text-slate-400">
                Bu Güne Ait Onaylı Kayıtlar ve Notlar
              </span>
              <div className="flex flex-col gap-1.5">
                {groupedDayNotes.map((grp) => {
                  const firstItem = grp.items[0];
                  const isCloudBacked = grp.items.some((it) => Boolean(it.cloudNoteId));
                  const attachedItem = grp.items.find((it) =>
                    Boolean(it.attachmentDataUrl || it.attachmentStoragePath)
                  );
                  const canViewAttachment =
                    Boolean(attachedItem?.attachmentDataUrl || attachedItem?.attachmentStoragePath) &&
                    (isAdminBureauMode ||
                      !activeWorkerIdentity ||
                      !grp.personName ||
                      isSamePersonNameTR(grp.personName, activeWorkerIdentity));
                  return (
                    <div
                      key={grp.key}
                      className={`p-2.5 rounded-xl border flex items-center justify-between gap-2 ${
                        isLight
                          ? 'bg-slate-50 border-slate-200/80 text-slate-800'
                          : 'bg-slate-900/70 border-slate-800 text-white'
                      }`}
                    >
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-[10px] font-bold text-sky-500">{grp.type}</span>
                          <span className="text-[10px] font-extrabold px-1.5 py-0.5 rounded-md bg-purple-500/20 text-purple-300">
                            {grp.dayCount} Gün
                          </span>
                          {isCloudBacked && (
                            <span className="text-[9.5px] font-extrabold px-1.5 py-0.5 rounded-md bg-emerald-500/20 text-emerald-400 flex items-center gap-0.5">
                              <CheckCircle2 className="w-3 h-3" />
                              <span>Onaylı Ana Takvim</span>
                            </span>
                          )}
                          {grp.swapWithPerson && (
                            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-emerald-500/15 text-emerald-400">
                              🔄 {grp.personName ? `${grp.personName} ⇄ ` : ''}
                              {grp.swapWithPerson}
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] font-semibold text-slate-400 mt-0.5">
                          {trDateFormatter(grp.startDate)}
                          {grp.endDate !== grp.startDate
                            ? ` – ${trDateFormatter(grp.endDate)} (${grp.dayCount} Gün)`
                            : ''}
                        </div>
                        <div className="text-xs truncate mt-0.5">{grp.desc}</div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        {canViewAttachment &&
                          (attachedItem?.attachmentDataUrl || attachedItem?.attachmentStoragePath) && (
                            <button
                              type="button"
                              onClick={async () => {
                                const resolvedUrl =
                                  attachedItem.attachmentDataUrl ||
                                  (await resolvePrivateAttachmentDownloadUrl(
                                    attachedItem.attachmentStoragePath
                                  ));
                                if (!resolvedUrl) return;
                                setPreviewDoc({
                                  title: `${grp.personName || 'Personel'} · Rapor Fotoğrafı`,
                                  fileName: attachedItem.attachmentName || 'rapor_fotografi.jpg',
                                  mimeType: attachedItem.attachmentType || 'image/jpeg',
                                  dataUrl: resolvedUrl,
                                });
                              }}
                              className="px-2 py-1 rounded-lg bg-purple-600/20 hover:bg-purple-600/35 border border-purple-500/40 text-purple-300 text-[10.5px] font-bold flex items-center gap-1 transition cursor-pointer"
                              title="Rapor Fotoğrafını Görüntüle"
                            >
                              <Eye className="w-3 h-3" />
                              <span>Rapor</span>
                            </button>
                          )}
                        {!isCloudBacked && firstItem && (
                          <button
                            type="button"
                            onClick={() => {
                              const ids = grp.items.map((it) => it.id);
                              if (onDeleteNotesBatch && ids.length > 1) {
                                onDeleteNotesBatch(ids);
                              } else {
                                onDeleteNote(firstItem.id);
                              }
                            }}
                            aria-label={grp.dayCount > 1 ? `${grp.dayCount} günlük kaydı sil` : 'Notu sil'}
                            className="p-1 text-slate-400 hover:text-rose-500 transition cursor-pointer"
                            title={
                              grp.dayCount > 1
                                ? `${grp.dayCount} günlük kayıt aralığını sil`
                                : 'Kaydı sil'
                            }
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Category Selector — Separated leave categories (no subcategory strip); admin-only shift types hidden for personnel */}
          <div className="flex flex-col gap-1.5">
            <span className="text-[11px] font-semibold text-slate-400">Talep / Kayıt Türü</span>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
              {(
                [
                  {
                    sub: 'Yıllık İzin' as LeaveSubType,
                    label: 'Yıllık İzin',
                    activeCls: 'bg-purple-600 border-purple-400 text-white',
                  },
                  {
                    sub: 'Mazeret İzni' as LeaveSubType,
                    label: 'Mazeret İzni',
                    activeCls: 'bg-indigo-600 border-indigo-400 text-white',
                  },
                  {
                    sub: 'İdari İzin' as LeaveSubType,
                    label: 'İdari İzin',
                    activeCls: 'bg-fuchsia-600 border-fuchsia-400 text-white',
                  },
                  {
                    sub: 'Ücretsiz İzin' as LeaveSubType,
                    label: 'Ücretsiz İzin',
                    activeCls: 'bg-violet-600 border-violet-400 text-white',
                  },
                  {
                    sub: 'Raporlu' as LeaveSubType,
                    label: 'Raporlu',
                    activeCls: 'bg-rose-600 border-rose-400 text-white',
                  },
                ] as const
              ).map((item) => {
                const isSelected = noteType === 'İzin / Rapor' && leaveSubType === item.sub;
                return (
                  <button
                    key={item.sub}
                    type="button"
                    onClick={() => {
                      setNoteType('İzin / Rapor');
                      setLeaveSubType(item.sub);
                    }}
                    className={`px-2.5 py-2 rounded-xl text-xs font-extrabold border transition cursor-pointer ${
                      isSelected
                        ? item.activeCls
                        : isLight
                        ? 'bg-slate-100 border-slate-200 text-slate-700 hover:bg-slate-200/80'
                        : 'bg-slate-800/70 border-slate-700 text-slate-300 hover:text-white'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}

              <button
                type="button"
                onClick={() => setNoteType('Nöbet Değişimi')}
                className={`px-2.5 py-2 rounded-xl text-xs font-extrabold border transition cursor-pointer ${
                  noteType === 'Nöbet Değişimi'
                    ? isLight
                      ? 'bg-slate-900 border-slate-900 text-white'
                      : 'bg-white border-white text-slate-900'
                    : isLight
                    ? 'bg-slate-100 border-slate-200 text-slate-700 hover:bg-slate-200/80'
                    : 'bg-slate-800/70 border-slate-700 text-slate-300 hover:text-white'
                }`}
              >
                Nöbet Değişimi
              </button>

              {isAdminBureauMode && (
                <>
                  <button
                    type="button"
                    onClick={() => setNoteType('İcap Nöbeti')}
                    className={`px-2.5 py-2 rounded-xl text-xs font-extrabold border transition cursor-pointer ${
                      noteType === 'İcap Nöbeti'
                        ? 'bg-[#fef08a] border-amber-500 text-slate-950'
                        : isLight
                        ? 'bg-slate-100 border-slate-200 text-slate-700 hover:bg-slate-200/80'
                        : 'bg-slate-800/70 border-slate-700 text-slate-300 hover:text-white'
                    }`}
                  >
                    İcap Nöbeti (S/A)
                  </button>

                  <button
                    type="button"
                    onClick={() => setNoteType('24 Saat Nöbet')}
                    className={`px-2.5 py-2 rounded-xl text-xs font-extrabold border transition cursor-pointer ${
                      noteType === '24 Saat Nöbet'
                        ? 'bg-orange-500 border-orange-300 text-white shadow-xs'
                        : isLight
                        ? 'bg-orange-50 border-orange-200 text-orange-800 hover:bg-orange-100'
                        : 'bg-orange-500/15 border-orange-500/35 text-orange-300 hover:bg-orange-500/25'
                    }`}
                  >
                    24 Saat Nöbet
                  </button>
                </>
              )}

              <button
                type="button"
                onClick={() => setNoteType('Not')}
                className={`px-2.5 py-2 rounded-xl text-xs font-extrabold border transition cursor-pointer ${
                  noteType === 'Not'
                    ? isLight
                      ? 'bg-slate-900 border-slate-900 text-white'
                      : 'bg-white border-white text-slate-900'
                    : isLight
                    ? 'bg-slate-100 border-slate-200 text-slate-700 hover:bg-slate-200/80'
                    : 'bg-slate-800/70 border-slate-700 text-slate-300 hover:text-white'
                }`}
              >
                Not
              </button>
            </div>

            {isAdminBureauMode && noteType === '24 Saat Nöbet' && (
              <div
                className={`p-2 rounded-xl border text-[11px] font-semibold leading-snug ${
                  isLight
                    ? 'bg-orange-50 border-orange-200 text-orange-900'
                    : 'bg-orange-950/35 border-orange-500/35 text-orange-200'
                }`}
              >
                <strong>24 Saat Nöbet:</strong> Personel eksikliğinde (ör. 2 kişi 24 saat
                dönüşümü) seçili güne tam gün <strong>24s</strong> nöbeti işler ve ertesi güne
                nöbet çıkışı yansıtır.
              </div>
            )}
          </div>

          {/* Kalan izin sayacı: yıllık izin seçiliyken kalan hak ve seçilen gün sayısı */}
          {!isAdminBureauMode && !personnelPreview && noteType === 'İzin / Rapor' && leaveSubType === 'Yıllık İzin' && (() => {
            const leaveYear = parseInt(dateISO.slice(0, 4), 10) || new Date().getFullYear();
            const remaining = getRemainingAnnualLeave(notes, leaveYear);
            const endISO = endDateISO && endDateISO >= dateISO ? endDateISO : dateISO;
            const [ys, ms, ds] = dateISO.split('-').map(Number);
            const [ye, me, de] = endISO.split('-').map(Number);
            const selectedDays = Math.max(
              1,
              Math.round((Date.UTC(ye, me - 1, de) - Date.UTC(ys, ms - 1, ds)) / 86400000) + 1
            );
            if (remaining === null) {
              return (
                <p className={`text-[11px] leading-snug ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                  Kalan yıllık izin gününü görmek için Ayarlar &gt; Dilekçelerim bölümünde izin hakkını girebilirsin.
                </p>
              );
            }
            const over = selectedDays > remaining;
            return (
              <div
                className={`px-3 py-2 rounded-xl border text-xs font-bold ${
                  over
                    ? isLight
                      ? 'bg-amber-50 border-amber-300 text-amber-900'
                      : 'bg-amber-500/15 border-amber-500/40 text-amber-200'
                    : isLight
                    ? 'bg-purple-50 border-purple-200 text-purple-900'
                    : 'bg-purple-500/15 border-purple-500/35 text-purple-200'
                }`}
              >
                {leaveYear} yılı kalan yıllık iznin: {remaining} gün · Seçtiğin: {selectedDays} gün
                {over ? ' (kalan hakkından fazla)' : ''}
              </div>
            );
          })()}

          {/* Admin Group Picker when recording directly to official server */}
          {isAdminBureauMode && (
            <div>
              <label className="text-[10.5px] font-bold text-slate-400 block mb-1">
                İlgili Nöbet Grubu
              </label>
              <select
                value={adminTargetGroupIdx}
                onChange={(e) => setAdminTargetGroupIdx(parseInt(e.target.value, 10))}
                className={`w-full p-2 rounded-xl text-xs font-bold border outline-none ${
                  isLight
                    ? 'bg-slate-50 border-slate-200 text-slate-900'
                    : 'bg-slate-900 border-slate-700 text-white'
                }`}
              >
                {Array.from({ length: settings.numGroups }, (_, gIdx) => (
                  <option key={`adm-grp-${gIdx}`} value={gIdx}>
                    {settings.groupNames[gIdx] || `${gIdx + 1}. Grup`}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Person Name & Multi-Day End Date for Leave / On-Call */}
          {noteType !== 'Nöbet Değişimi' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div>
                <label className="text-[10.5px] font-bold text-slate-400 block mb-1">
                  {isAdminBureauMode ? 'İlgili Personel' : 'Personel Adınız'}
                </label>
                {!isAdminBureauMode && settings.appRoleMode !== 'admin' && activeWorkerIdentity ? (
                  <div
                    className={`w-full p-2 rounded-xl text-xs font-extrabold border flex items-center justify-between gap-2 ${
                      isLight
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                        : 'bg-emerald-950/30 border-emerald-500/35 text-emerald-200'
                    }`}
                  >
                    <span className="truncate">{formatTitleCaseTR(activeWorkerIdentity)}</span>
                    <span className="text-[10px] font-bold text-emerald-400 shrink-0">
                      ✓ Doğrulandı
                    </span>
                  </div>
                ) : myGroupMembers.length > 0 ? (
                  <select
                    value={swapMyPerson}
                    onChange={(e) => setSwapMyPerson(e.target.value)}
                    className={`w-full p-2 rounded-xl text-xs font-bold border outline-none ${
                      isLight
                        ? 'bg-slate-50 border-slate-200 text-slate-900'
                        : 'bg-slate-900 border-slate-700 text-white'
                    }`}
                  >
                    {myGroupMembers.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    type="text"
                    value={swapMyPerson}
                    onChange={(e) => setSwapMyPerson(e.target.value)}
                    placeholder="Adınız Soyadınız..."
                    className={`w-full p-2 rounded-xl text-xs font-bold border outline-none ${
                      isLight
                        ? 'bg-slate-50 border-slate-200 text-slate-900'
                        : 'bg-slate-900 border-slate-700 text-white'
                    }`}
                  />
                )}
              </div>

              {(noteType === 'İzin / Rapor' ||
                noteType === 'İcap Nöbeti' ||
                noteType === '24 Saat Nöbet') && (
                <div>
                  <label className="text-[10.5px] font-bold text-slate-400 flex items-center justify-between gap-1 mb-1">
                    <span>Bitiş Tarihi (Çok Günlü İse)</span>
                    {endDateISO && endDateISO >= dateISO && (
                      <span className="px-1.5 py-0.5 rounded-md bg-purple-500/20 text-purple-300 text-[10px] font-extrabold">
                        {countInclusiveDays(dateISO, endDateISO)} Gün
                      </span>
                    )}
                  </label>
                  <input
                    type="date"
                    value={endDateISO}
                    min={dateISO}
                    onChange={(e) => setEndDateISO(e.target.value)}
                    className={`w-full p-2 rounded-xl text-xs font-bold border outline-none ${
                      isLight
                        ? 'bg-slate-50 border-slate-200 text-slate-900'
                        : 'bg-slate-900 border-slate-700 text-white'
                    }`}
                  />
                </div>
              )}

              {/* Görev / Ünvan alanı (Resmi İzin Dilekçesi boşluğunu canlı doldurur) */}
              {noteType === 'İzin / Rapor' && (
                <div className="sm:col-span-2">
                  <label className="text-[10.5px] font-bold text-slate-400 block mb-1">
                    Görev / Ünvan (İzin Dilekçesine Otomatik Yazılır)
                  </label>
                  <input
                    type="text"
                    value={applicantTitle}
                    onChange={(e) => setApplicantTitle(e.target.value)}
                    maxLength={80}
                    placeholder="Örn: Çağrı Karşılama Personeli, Teknik Personel, İdari Büro Personeli..."
                    className={`w-full p-2 rounded-xl text-xs font-semibold border outline-none ${
                      isLight
                        ? 'bg-slate-50 border-slate-200 text-slate-900'
                        : 'bg-slate-900 border-slate-700 text-white'
                    }`}
                  />
                </div>
              )}
            </div>
          )}

          {/* Swap Box if Nöbet Değişimi */}
          {noteType === 'Nöbet Değişimi' && (
            <div
              className={`p-3.5 rounded-xl border flex flex-col gap-3 ${
                isLight ? 'bg-slate-50 border-slate-200/80' : 'bg-slate-900/60 border-slate-800'
              }`}
            >
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-bold text-emerald-500 flex items-center gap-1">
                    <Users className="w-3.5 h-3.5" />
                    <span>Nöbet Değişimi Yapılan Kişi</span>
                  </label>
                  {selectedSwapPartnerMeta ? (
                    <span className="text-[10px] font-extrabold px-1.5 py-0.5 rounded-md bg-emerald-500/15 text-emerald-400">
                      ✓ {selectedSwapPartnerMeta.groupName}
                    </span>
                  ) : targetDutyGroupInfo ? (
                    <span className="text-[10px] font-bold text-slate-400">
                      Hedef Gün: {targetDutyGroupInfo.groupName}
                    </span>
                  ) : null}
                </div>

                {/* Tüm Gruplardan Doğrudan Seçim Listesi */}
                {orderedSwapGroups.length > 0 && (
                  <select
                    value={selectedSwapPartnerMeta ? selectedSwapPartnerMeta.name : ''}
                    onChange={(e) => {
                      if (e.target.value) {
                        setSwapWithPerson(e.target.value);
                      }
                    }}
                    className={`w-full p-2.5 rounded-lg text-xs font-bold border outline-none cursor-pointer ${
                      isLight
                        ? 'bg-white border-emerald-300 text-slate-900 focus:border-emerald-500'
                        : 'bg-[#111622] border-emerald-500/40 text-white focus:border-emerald-400'
                    }`}
                  >
                    <option value="">Tüm personellerden seçin...</option>
                    {orderedSwapGroups.map((grp) => {
                      const isTargetGrp = targetDutyGroupInfo?.groupIdx === grp.groupIdx;
                      return (
                        <optgroup
                          key={`swap-optgrp-${grp.groupIdx}`}
                          label={
                            isTargetGrp
                              ? `★ ${grp.groupName} (Hedef Gün Nöbetçi)`
                              : grp.groupName
                          }
                        >
                          {grp.people.map((person) => (
                            <option key={`swap-opt-${grp.groupIdx}-${person}`} value={person}>
                              {person} ({grp.groupName})
                            </option>
                          ))}
                        </optgroup>
                      );
                    })}
                  </select>
                )}

                {/* Arama / Manuel İsim Girişi */}
                <div className="relative">
                  <input
                    type="text"
                    value={swapWithPerson}
                    onChange={(e) => setSwapWithPerson(e.target.value)}
                    placeholder="İsim ara veya manuel yaz (Örn: Ahmet Yılmaz)..."
                    className={`w-full p-2.5 pr-8 rounded-lg text-xs font-semibold border outline-none ${
                      isLight
                        ? 'bg-white border-slate-300 text-slate-900 focus:border-emerald-500'
                        : 'bg-[#111622] border-slate-700 text-white focus:border-emerald-400'
                    }`}
                  />
                  {swapWithPerson.trim() && (
                    <button
                      type="button"
                      onClick={() => setSwapWithPerson('')}
                      title="Temizle"
                      aria-label="Kişi aramasını temizle"
                      className={`absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded-md transition cursor-pointer ${
                        isLight
                          ? 'text-slate-400 hover:text-slate-700 hover:bg-slate-100'
                          : 'text-slate-400 hover:text-white hover:bg-slate-800'
                      }`}
                    >
                      <X className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  )}
                </div>

                {/* Grup Filtresi + Tüm Personeller Hızlı Seçim */}
                {orderedSwapGroups.length > 0 && (
                  <div className="flex flex-col gap-1.5 pt-0.5">
                    <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
                      <button
                        type="button"
                        onClick={() => setSwapGroupFilter('ALL')}
                        className={`px-2 py-0.5 rounded-md text-[10px] font-bold shrink-0 border transition cursor-pointer ${
                          swapGroupFilter === 'ALL'
                            ? 'bg-emerald-600 border-emerald-500 text-white'
                            : isLight
                            ? 'bg-white border-slate-200 text-slate-600 hover:bg-slate-100'
                            : 'bg-slate-800/80 border-slate-700 text-slate-300 hover:text-white'
                        }`}
                      >
                        Tümü ({allSwapCandidates.length})
                      </button>
                      {orderedSwapGroups.map((grp) => {
                        const isTargetGrp = targetDutyGroupInfo?.groupIdx === grp.groupIdx;
                        const active = swapGroupFilter === grp.groupIdx;
                        return (
                          <button
                            key={`swap-tab-${grp.groupIdx}`}
                            type="button"
                            onClick={() => setSwapGroupFilter(grp.groupIdx)}
                            className={`px-2 py-0.5 rounded-md text-[10px] font-bold shrink-0 border transition cursor-pointer ${
                              active
                                ? 'bg-emerald-600 border-emerald-500 text-white'
                                : isLight
                                ? 'bg-white border-slate-200 text-slate-600 hover:bg-slate-100'
                                : 'bg-slate-800/80 border-slate-700 text-slate-300 hover:text-white'
                            }`}
                          >
                            {isTargetGrp ? '★ ' : ''}
                            {grp.groupName}
                          </button>
                        );
                      })}
                    </div>

                    {filteredSwapCandidates.length > 0 ? (
                      <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto pr-0.5">
                        {filteredSwapCandidates.map((cand) => {
                          const isSel = isSamePersonNameTR(swapWithPerson, cand.name);
                          return (
                            <button
                              key={`swap-chip-${cand.groupIdx}-${cand.name}`}
                              type="button"
                              onClick={() => setSwapWithPerson(cand.name)}
                              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer flex items-center gap-1 ${
                                isSel
                                  ? 'bg-emerald-600 text-white shadow-xs'
                                  : isLight
                                  ? 'bg-white border border-slate-200 text-slate-700 hover:bg-emerald-50'
                                  : 'bg-slate-800 border border-slate-700 text-slate-200 hover:bg-slate-700'
                              }`}
                            >
                              <span>{cand.name}</span>
                              {swapGroupFilter === 'ALL' && (
                                <span
                                  className={`text-[9.5px] font-semibold ${
                                    isSel ? 'text-emerald-100' : 'text-slate-400'
                                  }`}
                                >
                                  · {cand.groupName}
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    ) : (
                      <span className="text-[10.5px] text-slate-400">
                        Eşleşen personel yok — yazdığınız isim manuel olarak kaydedilecektir.
                      </span>
                    )}
                  </div>
                )}
              </div>

              <div className="flex flex-col gap-1.5 pt-2 border-t border-slate-500/15">
                <label className="text-[11px] font-semibold text-slate-400">
                  Kendi Grubunuzdan Değişen Personel (Sizin İsminiz)
                </label>
                {settings.appRoleMode !== 'admin' && activeWorkerIdentity ? (
                  <div
                    className={`w-full p-2 rounded-lg text-xs font-extrabold border flex items-center justify-between gap-2 ${
                      isLight
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                        : 'bg-emerald-950/30 border-emerald-500/35 text-emerald-200'
                    }`}
                  >
                    <span className="truncate">{formatTitleCaseTR(activeWorkerIdentity)}</span>
                    <span className="text-[10px] font-bold text-emerald-400 shrink-0">
                      ✓ Google ile Doğrulandı
                    </span>
                  </div>
                ) : (
                  <>
                    <input
                      type="text"
                      value={swapMyPerson}
                      onChange={(e) => setSwapMyPerson(e.target.value)}
                      placeholder="Kendi isminiz (Örn: Tufan Uysal)..."
                      className={`w-full p-2 rounded-lg text-xs font-semibold border outline-none ${
                        isLight
                          ? 'bg-white border-slate-200 text-slate-800'
                          : 'bg-[#111622] border-slate-800 text-white'
                      }`}
                    />
                    {myGroupMembers.length > 1 && (
                      <div className="flex flex-wrap gap-1.5">
                        {myGroupMembers.map((person) => {
                          const isSel =
                            swapMyPerson.trim().toLocaleLowerCase('tr-TR') ===
                            person.toLocaleLowerCase('tr-TR');
                          return (
                            <button
                              key={person}
                              type="button"
                              onClick={() => setSwapMyPerson(person)}
                              className={`px-2 py-0.5 rounded-lg text-[10.5px] font-semibold transition cursor-pointer ${
                                isSel
                                  ? 'bg-sky-600 text-white'
                                  : isLight
                                  ? 'bg-white border border-slate-200 text-slate-600'
                                  : 'bg-slate-800 border border-slate-700 text-slate-300'
                              }`}
                            >
                              {person}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-500/15">
                <div>
                  <label className="text-[10.5px] font-semibold text-slate-400 block mb-1">
                    Devredilen Nöbet Günü
                  </label>
                  <input
                    type="date"
                    value={swapSourceDate}
                    onChange={(e) => setSwapSourceDate(e.target.value)}
                    className={`w-full p-2 rounded-lg text-xs font-semibold border outline-none ${
                      isLight
                        ? 'bg-white border-slate-200 text-slate-800'
                        : 'bg-[#111622] border-slate-800 text-white'
                    }`}
                  />
                </div>

                <div>
                  <label className="text-[10.5px] font-semibold text-slate-400 block mb-1">
                    Yerine Tutulacak Gün
                  </label>
                  <input
                    type="date"
                    value={swapTargetDate}
                    onChange={(e) => setSwapTargetDate(e.target.value)}
                    className={`w-full p-2 rounded-lg text-xs font-semibold border outline-none ${
                      isLight
                        ? 'bg-white border-slate-200 text-slate-800'
                        : 'bg-[#111622] border-slate-800 text-white'
                    }`}
                  />
                </div>
              </div>

              <div>
                <span className="text-[10.5px] font-semibold text-slate-400 block mb-1">
                  Nöbet Vardiyası (Sabah / Akşam)
                </span>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setSwapShiftType('GUNDUZ')}
                    className={`py-2 rounded-lg text-xs font-extrabold transition cursor-pointer ${
                      swapShiftType === 'GUNDUZ'
                        ? 'bg-amber-500 text-slate-950 shadow-xs'
                        : isLight
                        ? 'bg-slate-200/70 text-slate-600 hover:bg-slate-200'
                        : 'bg-slate-800 text-slate-400 hover:text-white'
                    }`}
                  >
                    ☀️ Sabah / Gündüz (S)
                  </button>
                  <button
                    type="button"
                    onClick={() => setSwapShiftType('AKSAM')}
                    className={`py-2 rounded-lg text-xs font-extrabold transition cursor-pointer ${
                      swapShiftType === 'AKSAM'
                        ? 'bg-indigo-600 text-white shadow-xs'
                        : isLight
                        ? 'bg-slate-200/70 text-slate-600 hover:bg-slate-200'
                        : 'bg-slate-800 text-slate-400 hover:text-white'
                    }`}
                  >
                    🌙 Akşam / Gece (A)
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* İcap Nöbeti Shift Type Selector (Sabah S / Akşam A -> Yellow cell in table) */}
          {noteType === 'İcap Nöbeti' && (
            <div
              className={`p-3.5 rounded-xl border flex flex-col gap-2.5 ${
                isLight ? 'bg-amber-50/70 border-amber-200' : 'bg-amber-500/10 border-amber-500/30'
              }`}
            >
              <span className="text-xs font-extrabold text-amber-500">
                İcaba Gelinecek Nöbet (Tabloda Sarı Kutucuk İçinde S veya A Yazar)
              </span>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setSwapShiftType('GUNDUZ')}
                  className={`py-2 rounded-lg text-xs font-extrabold transition cursor-pointer ${
                    swapShiftType === 'GUNDUZ'
                      ? 'bg-amber-500 text-slate-950 shadow-xs'
                      : isLight
                      ? 'bg-white border border-amber-200 text-slate-700'
                      : 'bg-slate-900 border border-slate-700 text-slate-300'
                  }`}
                >
                  ☀️ Sabah / Gündüz (S)
                </button>
                <button
                  type="button"
                  onClick={() => setSwapShiftType('AKSAM')}
                  className={`py-2 rounded-lg text-xs font-extrabold transition cursor-pointer ${
                    swapShiftType === 'AKSAM'
                      ? 'bg-amber-500 text-slate-950 shadow-xs'
                      : isLight
                      ? 'bg-white border border-amber-200 text-slate-700'
                      : 'bg-slate-900 border border-slate-700 text-slate-300'
                  }`}
                >
                  🌙 Akşam / Gece (A)
                </button>
              </div>
            </div>
          )}

          {/* Report Photo Upload when Raporlu is selected */}
          {noteType === 'İzin / Rapor' && leaveSubType === 'Raporlu' && (
            <ReportPhotoUploadBox
              value={reportPhoto}
              onChange={setReportPhoto}
              isLight={isLight}
              compact
            />
          )}

          {/* Description Textarea */}
          <div>
            <textarea
              rows={2}
              placeholder={
                noteType === 'Nöbet Değişimi'
                  ? 'Değişim Talebi Gerekçesi (Örn: Ailevi mazeret, sağlık randevusu)...'
                  : 'Açıklama (Örn: Yıllık İzin, Raporlu, İcap Nöbeti, Görevlendirme)...'
              }
              value={noteDesc}
              onChange={(e) => setNoteDesc(e.target.value)}
              className={`w-full p-3 rounded-xl text-xs border outline-none resize-none ${
                isLight
                  ? 'bg-slate-50 border-slate-200 text-slate-900 placeholder:text-slate-400'
                  : 'bg-slate-900/60 border-slate-800 text-white placeholder:text-slate-500'
              }`}
            />
          </div>

          {/* LIVE OFFICIAL FORM PREVIEW + APPLICANT SIGNATURE FOR İZİN & NÖBET DEĞİŞİMİ */}
          {isOfficialFormType && (
            <div
              className={`rounded-2xl border p-3 space-y-2.5 ${
                isLight
                  ? 'bg-slate-50/90 border-slate-200'
                  : 'bg-slate-900/60 border-slate-700/80'
              }`}
            >
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-1.5">
                  <FileText className="w-4 h-4 text-sky-500 shrink-0" />
                  <span className="text-xs font-extrabold">
                    {noteType === 'Nöbet Değişimi'
                      ? 'Canlı Resmi Nöbet Değişikliği Talep Formu'
                      : leaveSubType === 'Raporlu'
                      ? 'Canlı Resmi Sağlık / İstirahat Raporu Bildirim Dilekçesi'
                      : `Canlı Resmi ${leaveSubType} Dilekçesi`}
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      printOfficialPaperElement(
                        livePaperRef.current,
                        noteType === 'Nöbet Değişimi'
                          ? 'Nöbet Değişikliği Talep Formu'
                          : leaveSubType === 'Raporlu'
                          ? 'Sağlık İstirahat Raporu Bildirim Dilekçesi'
                          : `${leaveSubType} Dilekçesi`,
                        noteType === 'Nöbet Değişimi' ? 'landscape' : 'portrait'
                      )
                    }
                    className={`px-2 py-1 rounded-lg border text-[10.5px] font-bold inline-flex items-center gap-1 transition cursor-pointer ${
                      isLight
                        ? 'bg-white hover:bg-slate-100 border-slate-300 text-slate-700'
                        : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-200'
                    }`}
                    title="Taslak Formu Yazdır"
                  >
                    <Printer className="w-3 h-3" />
                    <span>Yazdır</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowLiveOfficialForm((v) => !v)}
                    className={`px-2 py-1 rounded-lg border text-[10.5px] font-bold transition cursor-pointer ${
                      isLight
                        ? 'bg-white border-slate-300 text-slate-600'
                        : 'bg-slate-800 border-slate-700 text-slate-300'
                    }`}
                  >
                    {showLiveOfficialForm ? 'Formu Gizle ▲' : 'Formu Göster ▼'}
                  </button>
                </div>
              </div>

              {showLiveOfficialForm && (
                <div className="overflow-x-auto pb-1">
                  <div className="min-w-[460px]">
                    {noteType === 'Nöbet Değişimi' ? (
                      <OfficialShiftSwapPaper
                        ref={livePaperRef}
                        unit={activeUnit}
                        authorizedAdmins={authorizedAdmins}
                        tableMeta={activeUnitTableMeta}
                        compactPreview
                        showDigitalSignatures
                        data={{
                          personName: formatTitleCaseTR(
                            swapMyPerson || defaultMyPerson || activeWorkerIdentity || ''
                          ),
                          groupIdx: myGroupIdx,
                          startDate: swapSourceDate || dateISO,
                          swapTargetDate: swapTargetDate || '',
                          swapWithPerson: formatTitleCaseTR(swapWithPerson || ''),
                          partnerGroupIdx: selectedSwapPartnerMeta
                            ? selectedSwapPartnerMeta.groupIdx
                            : -1,
                          swapShiftType,
                          desc: noteDesc.trim(),
                          approvals: applicantSignature
                            ? {
                                applicant: {
                                  signedBy: formatTitleCaseTR(
                                    swapMyPerson || defaultMyPerson || activeWorkerIdentity || 'Personel'
                                  ),
                                  signerUid: currentUserUid || '',
                                  roleLabel: 'Talep Eden Personel',
                                  signedAtIso: new Date().toISOString(),
                                  signatureDataUrl: applicantSignature,
                                  verificationCode: 'ONIZLEME',
                                  approved: true,
                                },
                              }
                            : undefined,
                        }}
                      />
                    ) : (
                      <OfficialLeavePetitionPaper
                        ref={livePaperRef}
                        unit={activeUnit}
                        authorizedAdmins={authorizedAdmins}
                        tableMeta={activeUnitTableMeta}
                        compactPreview
                        showDigitalSignatures
                        data={{
                          personName: formatTitleCaseTR(
                            swapMyPerson || defaultMyPerson || activeWorkerIdentity || ''
                          ),
                          applicantTitle,
                          startDate: dateISO,
                          endDate: endDateISO || dateISO,
                          leaveKindLabel: leaveSubType,
                          groupIdx: myGroupIdx,
                          desc: noteDesc.trim(),
                          approvals: applicantSignature
                            ? {
                                applicant: {
                                  signedBy: formatTitleCaseTR(
                                    swapMyPerson || defaultMyPerson || activeWorkerIdentity || 'Personel'
                                  ),
                                  signerUid: currentUserUid || '',
                                  roleLabel: 'Talep Eden Personel',
                                  signedAtIso: new Date().toISOString(),
                                  signatureDataUrl: applicantSignature,
                                  verificationCode: 'ONIZLEME',
                                  approved: true,
                                },
                              }
                            : undefined,
                        }}
                      />
                    )}
                  </div>
                </div>
              )}

              {/* Applicant Signature Capture when submitting to approval workflow */}
              {!personnelPreview && activeUnit && !isAdminBureauMode && sendForAdminApproval && (
                <SignaturePadBox
                  value={applicantSignature}
                  onChange={setApplicantSignature}
                  signerName={formatTitleCaseTR(
                    swapMyPerson || defaultMyPerson || activeWorkerIdentity || ''
                  )}
                  isLight={isLight}
                  compact
                  label="Personel İmzası (Formdaki İmza Alanına Otomatik İşlenir)"
                />
              )}
            </div>
          )}

          {/* Admin Direct Server Notice OR Personnel Approval Switcher */}
          {personnelPreview ? (
            <p className="text-xs">Vekâleten izin talebini gerekçe girerek GS onayına gönderebilirsiniz. Personel imzası kullanılmaz.</p>
          ) : activeUnit && isAdminBureauMode ? (
            <div
              className={`p-3 rounded-2xl border flex items-start gap-2.5 ${
                isLight
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : 'bg-emerald-950/30 border-emerald-500/35 text-emerald-200'
              }`}
            >
              <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
              <p className="text-[11px] leading-snug font-medium">
                Yönetici oturumundasınız. Bu kayıt doğrudan{' '}
                <strong>{activeUnit.name}</strong> resmi sunucusuna işlenir ve uygulama
                sıfırlansa dahi sunucuda kalıcı olarak saklanır.
              </p>
            </div>
          ) : activeUnit ? (
            <div
              className={`p-3 rounded-2xl border space-y-2 ${
                sendForAdminApproval
                  ? isLight
                    ? 'bg-indigo-50 border-indigo-300 text-indigo-950'
                    : 'bg-indigo-950/40 border-indigo-500/40 text-indigo-100'
                  : isLight
                  ? 'bg-slate-100 border-slate-200 text-slate-700'
                  : 'bg-slate-900/80 border-slate-800 text-slate-300'
              }`}
            >
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => setSendForAdminApproval(true)}
                  className={`py-2 px-2 rounded-xl text-[11px] font-extrabold border transition cursor-pointer ${
                    sendForAdminApproval
                      ? 'bg-indigo-600 border-indigo-400 text-white shadow-xs'
                      : 'bg-slate-900/80 border-slate-700 text-slate-300'
                  }`}
                >
                  🛡️ Onay Sürecini Başlat
                </button>
                <button
                  type="button"
                  onClick={() => setSendForAdminApproval(false)}
                  className={`py-2 px-2 rounded-xl text-[11px] font-extrabold border transition cursor-pointer ${
                    !sendForAdminApproval
                      ? 'bg-sky-600 border-sky-400 text-white shadow-xs'
                      : 'bg-slate-900/80 border-slate-700 text-slate-300'
                  }`}
                >
                  👤 Sadece Kişisel Takvimim
                </button>
              </div>
              <p className="text-[10.5px] opacity-90 leading-snug">
                {sendForAdminApproval
                  ? noteType === 'Nöbet Değişimi'
                    ? 'Süreç: 1) Karşı Personel Onayı → 2) Grup Sorumlusu (GS) Onayı (farklı gruplarda iki GS) → 3) İdari Büro Onayı → 4) Kurum Müdürü Son Onayı. Onaylandığında çıktıya hazır form sunulur.'
                    : noteType === 'İzin / Rapor'
                    ? 'Süreç: 1) Grup Sorumlusu (GS) Onayı → 2) Kalite Koordinasyon / Büro → 3) Kurum Müdürü Onayı. Onaylandığında çıktıya hazır dilekçe sunulur.'
                    : `Talebiniz ${activeUnit.name} yöneticisine iletilir. Onaylandığında ana kurum çizelgesine işlenir.`
                  : 'Veri onay sürecine gitmeden yalnızca kendi cihazınızdaki kişisel takviminize kaydedilir.'}
              </p>
            </div>
          ) : null}

          {/* Footer Actions */}
          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onDismiss}
              className={`px-4 py-2 rounded-lg text-xs font-semibold transition cursor-pointer ${
                isLight ? 'text-slate-500 hover:text-slate-900' : 'text-slate-400 hover:text-white'
              }`}
            >
              Vazgeç
            </button>
            <button
              type="button"
              disabled={submittingApproval}
              onClick={() => void handleSave()}
              className={`px-4 py-2.5 rounded-xl text-xs font-extrabold flex items-center gap-1.5 transition cursor-pointer ${
                activeUnit && isAdminBureauMode
                  ? 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-md'
                  : activeUnit && sendForAdminApproval
                  ? 'bg-indigo-600 hover:bg-indigo-500 text-white shadow-md'
                  : isLight
                  ? 'bg-slate-900 hover:bg-slate-800 text-white'
                  : 'bg-white hover:bg-slate-200 text-slate-900'
              }`}
            >
              {activeUnit && isAdminBureauMode ? (
                <>
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>{submittingApproval ? 'Kaydediliyor...' : 'Resmi Sunucuya Kaydet'}</span>
                </>
              ) : activeUnit && sendForAdminApproval ? (
                <>
                  <Send className="w-3.5 h-3.5" />
                  <span>
                    {submittingApproval
                      ? 'Gönderiliyor...'
                      : noteType === 'Nöbet Değişimi'
                      ? 'İmzala ve Karşı Personele Gönder'
                      : noteType === 'İzin / Rapor'
                      ? 'İmzala ve GS Onayına Gönder'
                      : 'Yönetici Onayına Gönder'}
                  </span>
                </>
              ) : (
                <span>Kaydet</span>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent}
      {previewDoc && (
        <DocumentViewerModal
          documentItem={previewDoc}
          isLight={isLight}
          onClose={() => setPreviewDoc(null)}
        />
      )}
      {selectedRequestForModal && (
        <RequestApprovalDrawerModal
          requestDoc={selectedRequestForModal}
          unit={activeUnit}
          authorizedAdmins={authorizedAdmins}
          tableMeta={activeUnitTableMeta}
          isLight={isLight}
          currentSignerName={formatTitleCaseTR(
            activeWorkerIdentity || myAdminDoc?.name || activeProfileName || 'Personel'
          )}
          myAdminDoc={myAdminDoc}
          isSuperAdmin={isSuperAdmin}
          isAuthorizedAdmin={isAuthorizedAdmin}
          isAdminPortal={isAdminBureauMode}
          readOnlyPreview={Boolean(readOnlyPreview || isPreviewReadOnlyLocked())}
          onTriggerToast={onTriggerToast}
          onClose={() => setSelectedRequestForModal(null)}
        />
      )}
    </>
  );
};
