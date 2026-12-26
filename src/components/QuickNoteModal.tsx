import React, { useState, useMemo, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { FileText, PenLine } from 'lucide-react';
import {
  AppSettings,
  AuthorizedAdminDoc,
  InstitutionUnitDoc,
  NoteItem,
  RefRecord,
  RosterRecordType,
  UnitLeaveRequestDoc,
  UnitProfileLockDoc,
} from '../types';
import {
  dutyNameOf,
  querySingleDayForGroup,
  getActiveReferenceForDate,
  trDateFormatter,
  toISODate,
  addDays,
  createLocalDate,
  isPersonBasedInstitutionUnit,
  isSamePersonNameTR,
  countInclusiveDays,
  groupConsecutiveRecords,
  expandDateRangeISO,
  findSecurityConcurrentLeaveConflict,
  isSecurityNwhMode,
  findSwappedPartnerGroupIdx,
} from '../shiftEngine';
import { checkSwapRest, type SwapMove } from '../utils/restCheck';
import { useLeaveSubmission } from '../hooks/useLeaveSubmission';
import { formatTitleCaseTR } from '../storage';
import { isLightTheme } from '../themes';
import { getRemainingAnnualLeave } from '../utils/annualLeave';
import { defaultApplicantTitle, findPersonGroupIndicesInRoster, isLeaveRequestPendingStatus } from '../utils/approvalWorkflow';
import { ReportPhotoAttachment } from '../utils/reportPhotoUtils';
import { resolvePrivateAttachmentDownloadUrl } from '../services/privateAttachmentService';
import { AdminConfirmDialog, type ConfirmDialogState } from './AdminConfirmDialog';
import { AnnualLeaveForm, useAnnualLeaveSettings } from './AnnualLeaveCard';
import { DocumentViewerModal, PreviewDocumentItem } from './DocumentViewerModal';
import { OfficialLeavePetitionPaper, OfficialShiftSwapPaper } from './OfficialLeaveSwapForms';
import { ReportPhotoUploadBox } from './ReportPhotoUploadBox';
import { RestWarning } from './RestWarning';
import { RequestApprovalDrawerModal } from './RequestApprovalDrawerModal';
import { SignaturePadBox, getSavedSignatureFromStorage } from './SignaturePadBox';
import { useBackLayer } from './admin/backLayers';
import { PaperPanel } from './admin/OfficialPaper';
import { dateOf, dayMonth, dayRange, fullDay, plainError } from './admin/tr';
import { Btn, Card, Field, H2, LinkBtn, Notice, RadioCards, Row, Segmented, Select, Sheet, TextArea, TextInput, useWide } from './admin/ui';
import { PersonPicker, type PersonGroup } from './personnel/PersonPicker';
import { deleteRecordDialog, ownRequestLine, RecordRow, type RecordGroup, RequestIcon, requestState } from './personnel/RecordRow';

const APPLICANT_TITLE_STORAGE_KEY = 'vardiya112_applicant_title_v1';

const LEAVE_TYPES = [
  { id: 'Yıllık İzin', label: 'Yıllık izin' },
  { id: 'Mazeret İzni', label: 'Mazeret izni' },
  { id: 'Fazla Çalışma İzni', label: 'Fazla çalışma izni' },
  { id: 'İdari İzin', label: 'İdari izin' },
  { id: 'Ücretsiz İzin', label: 'Ücretsiz izin' },
  { id: 'Raporlu', label: 'Rapor' },
] as const;
type LeaveSubType = (typeof LEAVE_TYPES)[number]['id'];

const OTHER_KINDS = [
  { id: 'Not', label: 'Not' },
  { id: 'Görevlendirme', label: 'Görevlendirme' },
  { id: 'Grup Değişikliği', label: 'Grup değişikliği' },
  { id: 'Acil Durum', label: 'Acil durum' },
  { id: 'Diğer', label: 'Diğer' },
] as const;

type NoteKind = 'İzin / Rapor' | 'Nöbet Değişimi' | (typeof OTHER_KINDS)[number]['id'];
type Tab = 'izin' | 'takas' | 'not';

const MULTI_DAY: readonly NoteKind[] = ['İzin / Rapor', 'Görevlendirme'];

/** Kurum çizelgesinin tanıdığı kayıt türü; ötekiler not olarak gider. */
const rosterType = (kind: NoteKind): RosterRecordType => (kind === 'Grup Değişikliği' || kind === 'Acil Durum' ? 'Not' : kind);

interface QuickNoteModalProps {
  dateISO: string;
  settings: AppSettings;
  refHistory: RefRecord[];
  notes: NoteItem[];
  allNotes?: NoteItem[];
  activeUnit?: InstitutionUnitDoc | null;
  activeUnitLeaveRequests?: UnitLeaveRequestDoc[];
  activeUnitProfileLocks?: UnitProfileLockDoc[];
  authorizedAdmins?: AuthorizedAdminDoc[];
  myAdminDoc?: AuthorizedAdminDoc | null;
  isSuperAdmin?: boolean;
  isAuthorizedAdmin?: boolean;
  currentUserUid?: string | null;
  readOnlyPreview?: boolean;
  activeProfileName?: string;
  onSaveNote: (note: NoteItem) => void;
  onSaveNotesBatch?: (notesToAdd: NoteItem[]) => void;
  onDeleteNote: (id: number) => void;
  onDeleteNotesBatch?: (idsToRemove: number[]) => void;
  onRememberWorkerName?: (workerName: string) => void;
  onTriggerToast?: (title: string, message: string) => void;
  onDismiss: () => void;
  /** Takas panosundan ya da çizelgeden açılınca form doldurulmuş başlar. */
  initialNoteType?: NoteKind;
  initialEndDateISO?: string;
  initialSwapWithPerson?: string;
  initialSwapShiftType?: 'GUNDUZ' | 'AKSAM';
  /** Takas bulucudan gelince karşılığında tutulacak gün. */
  initialSwapTargetDate?: string;
}

export const QuickNoteModal: React.FC<QuickNoteModalProps> = ({
  dateISO: openedISO,
  settings,
  refHistory,
  notes,
  allNotes,
  activeUnit = null,
  activeUnitLeaveRequests = [],
  activeUnitProfileLocks = [],
  authorizedAdmins = [],
  myAdminDoc = null,
  isSuperAdmin = false,
  isAuthorizedAdmin = false,
  currentUserUid = null,
  readOnlyPreview = false,
  activeProfileName,
  onSaveNote,
  onSaveNotesBatch,
  onDeleteNote,
  onDeleteNotesBatch,
  onRememberWorkerName,
  onTriggerToast,
  onDismiss,
  initialNoteType,
  initialEndDateISO,
  initialSwapWithPerson,
  initialSwapShiftType,
  initialSwapTargetDate,
}) => {
  const isLight = isLightTheme(settings.theme);

  const wide = useWide();

  // Pencere açılan günle başlar; başlangıç tarihi değişince o günün bilgileri gelir
  const [dateISO, setDateISO] = useState(openedISO);
  const [noteType, setNoteType] = useState<NoteKind>(initialNoteType ?? 'İzin / Rapor');
  const [leaveSubType, setLeaveSubType] = useState<LeaveSubType>('Yıllık İzin');
  const [noteDesc, setNoteDesc] = useState('');
  const [endDateInput, setEndDateInput] = useState<string>(initialEndDateISO ?? '');
  const hasEnd = MULTI_DAY.includes(noteType);
  const endDateISO = hasEnd && endDateInput > dateISO ? endDateInput : '';
  const { submitLeave, personnelPreview } = useLeaveSubmission();
  /** Kişinin seçimi; seçmediyse izin ve takas onaya gider, notlar kendi takviminde kalır. */
  const [approvalChoice, setApprovalChoice] = useState<boolean | null>(null);
  const tab: Tab = noteType === 'İzin / Rapor' ? 'izin' : noteType === 'Nöbet Değişimi' ? 'takas' : 'not';
  const canAskApproval = Boolean(activeUnit);
  const sendForAdminApproval = personnelPreview || (canAskApproval && (approvalChoice ?? tab !== 'not'));
  const [problem, setProblem] = useState('');
  const [submittingApproval, setSubmittingApproval] = useState<boolean>(false);
  const [reportPhoto, setReportPhoto] = useState<ReportPhotoAttachment | null>(null);
  const [previewDoc, setPreviewDoc] = useState<PreviewDocumentItem | null>(null);
  const [applicantTitle, setApplicantTitle] = useState<string>(() => {
    try {
      return localStorage.getItem(APPLICANT_TITLE_STORAGE_KEY) || defaultApplicantTitle(activeUnit);
    } catch {
      return defaultApplicantTitle(activeUnit);
    }
  });
  const [savedSignature, setApplicantSignature] = useState<string>(() =>
    personnelPreview ? '' : getSavedSignatureFromStorage(settings.activeWorkerName)
  );
  const applicantSignature = personnelPreview ? '' : savedSignature;
  const [signatureOpen, setSignatureOpen] = useState(false);
  const [paperOpen, setPaperOpen] = useState(false);
  const [allowanceOpen, setAllowanceOpen] = useState(false);
  const [confirm, setConfirm] = useState<ConfirmDialogState | null>(null);
  const [selectedRequestForModal, setSelectedRequestForModal] =
    useState<UnitLeaveRequestDoc | null>(null);
  useBackLayer(Boolean(previewDoc), () => setPreviewDoc(null));

  const ref = getActiveReferenceForDate(dateISO, refHistory);
  const myGroupIdx = ref ? ref.myGroupIdx : 0;

  const baseDayInfo = useMemo(
    () => querySingleDayForGroup(dateISO, myGroupIdx, settings, refHistory, []),
    [dateISO, myGroupIdx, settings, refHistory]
  );
  const dayInfo = querySingleDayForGroup(dateISO, null, settings, refHistory, notes);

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
    initialSwapTargetDate
      ? initialSwapTargetDate
      : hasOwnShiftOnClickedDate && !initialSwapWithPerson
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
      const groupName = isPersonBasedInstitutionUnit(activeUnit || settings)
        ? `${g + 1}. sıra`
        : settings.groupNames?.[g] || activeUnit?.groupNames?.[g] || `${g + 1}. Grup`;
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
    if (settings.activeWorkerName?.trim()) {
      return formatTitleCaseTR(settings.activeWorkerName);
    }
    if (activeProfileName && activeProfileName.trim() !== 'Ana Profilim') {
      return formatTitleCaseTR(activeProfileName);
    }
    return myGroupMembers[0] || '';
  }, [settings.activeWorkerName, activeProfileName, myGroupMembers]);

  const [swapMyPerson, setSwapMyPerson] = useState<string>(defaultMyPerson);
  const [swapWithPerson, setSwapWithPerson] = useState<string>(initialSwapWithPerson ?? '');

  useEffect(() => {
    const activeName = swapMyPerson || defaultMyPerson || settings.activeWorkerName || '';
    setApplicantSignature(personnelPreview ? '' : getSavedSignatureFromStorage(activeName));
  }, [swapMyPerson, defaultMyPerson, settings.activeWorkerName, personnelPreview]);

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
        const gName = dutyNameOf(settings, g);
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

  // Group consecutive multi-day records into a single range entry with total day count
  const dayNotes = dayInfo.notes || [];
  const groupedDayNotes = useMemo(() => {
    if (dayNotes.length === 0) return [];
    const dayNoteIdSet = new Set(dayNotes.map((n) => n.id));
    const allGrouped = groupConsecutiveRecords(notes);
    return allGrouped.filter((grp) => grp.items.some((it) => dayNoteIdSet.has(it.id)));
  }, [dayNotes, notes]);

  const activeWorkerIdentity = (settings.activeWorkerName || '').trim();
  // Bu güne denk gelen kendi taleplerim: önce bekleyen, sonra onaylanan ve reddedilen
  const dayRequests = useMemo(() => {
    if (!activeWorkerIdentity) return [];
    const mine = activeUnitLeaveRequests.filter((req) => {
      const onDay = (req.startDate <= dateISO && req.endDate >= dateISO) || req.swapTargetDate === dateISO;
      if (!onDay) return false;
      if (isSamePersonNameTR(req.personName, activeWorkerIdentity)) return true;
      return req.status !== 'REJECTED' && Boolean(req.swapWithPerson) && isSamePersonNameTR(req.swapWithPerson, activeWorkerIdentity);
    });
    return [
      ...mine.filter((req) => isLeaveRequestPendingStatus(req.status)),
      ...mine.filter((req) => req.status === 'APPROVED' && (req.type === 'İzin / Rapor' || req.type === 'Nöbet Değişimi')),
      ...mine.filter((req) => req.status === 'REJECTED'),
    ];
  }, [activeUnitLeaveRequests, activeWorkerIdentity, dateISO]);

  const dutyGroupsSummary = useMemo(() => {
    if (!refHistory || refHistory.length === 0) return null;
    let dayGroup = '-';
    let nightGroup = '-';
    for (let g = 0; g < settings.numGroups; g++) {
      const gInfo = querySingleDayForGroup(dateISO, g, settings, refHistory, []);
      const gName = dutyNameOf(settings, g);
      if (gInfo.dayShift) dayGroup = gName;
      if (gInfo.nightShift) nightGroup = gName;
    }
    return { dayGroup, nightGroup };
  }, [dateISO, settings, refHistory]);

  const hasFixedName = Boolean(activeWorkerIdentity);
  const myName = formatTitleCaseTR(swapMyPerson || defaultMyPerson || activeWorkerIdentity || '');
  const partnerName = formatTitleCaseTR(swapWithPerson);

  // Değişimin iki tarafta da dinlenmeyi kısaltıp kısaltmadığı (yalnız uyarı)
  const restCheck = useMemo(() => {
    if (noteType !== 'Nöbet Değişimi' || !swapSourceDate || !swapTargetDate || !refHistory?.length) {
      return { requester: [], partner: [] };
    }
    const mine: SwapMove[] = (notes || [])
      .filter(
        (n) =>
          n.type === 'Nöbet Değişimi' &&
          n.swapTargetDate &&
          n.swapShiftType &&
          (!n.swapMyPerson || !myName || isSamePersonNameTR(n.swapMyPerson, myName))
      )
      .map((n) => {
        const partnerIdx = findSwappedPartnerGroupIdx(n, settings, refHistory);
        return partnerIdx === null
          ? null
          : {
              give: { date: n.date, groupIdx: myGroupIdx },
              take: { date: (n.swapTargetDate || '').trim(), groupIdx: partnerIdx, shiftType: n.swapShiftType as 'GUNDUZ' | 'AKSAM' },
            };
      })
      .filter((m): m is SwapMove => m !== null);
    return checkSwapRest(
      {
        requesterGroupIdx: myGroupIdx,
        giveDate: swapSourceDate,
        partnerGroupIdx: targetDutyGroupInfo ? targetDutyGroupInfo.groupIdx : null,
        takeDate: swapTargetDate,
        takeShiftType: swapShiftType,
      },
      settings,
      refHistory,
      { requester: mine }
    );
  }, [noteType, swapSourceDate, swapTargetDate, swapShiftType, targetDutyGroupInfo, myGroupIdx, notes, myName, settings, refHistory]);
  const isLeave = noteType === 'İzin / Rapor';
  const isSwap = noteType === 'Nöbet Değişimi';
  const isForm = isLeave || isSwap;
  const isReport = isLeave && leaveSubType === 'Raporlu';
  const startISO = isSwap ? swapSourceDate || dateISO : dateISO;
  const endISO = isSwap ? startISO : endDateISO || startISO;
  const days = countInclusiveDays(startISO, endISO);
  const attachment = isReport && !personnelPreview ? reportPhoto : null;
  const supervisor = isPersonBasedInstitutionUnit(activeUnit) ? 'birim sorumlu' : 'grup sorumlu';

  /** Kayda yazılacak açıklama. Takvim ve belgeler izin türünü bu yazının başından okur. */
  const recordDesc = (): string => {
    const text = noteDesc.trim();
    if (isLeave) {
      if (!text) return leaveSubType;
      return text.toLocaleLowerCase('tr-TR').includes(leaveSubType.toLocaleLowerCase('tr-TR')) ? text : `${leaveSubType} · ${text}`;
    }
    if (isSwap) {
      return (
        text ||
        `${trDateFormatter(startISO)} nöbeti -> ${trDateFormatter(swapTargetDate)} (${
          swapShiftType === 'GUNDUZ' ? 'Sabah - S' : 'Akşam - A'
        })${partnerName ? ` (${partnerName} ile)` : ''} değişti`
      );
    }
    return text || noteType;
  };
  /** Sunucuda türü "Not" olan kayıtların asıl adı açıklamada kalsın. */
  const rosterDesc = (): string => {
    const label = OTHER_KINDS.find((k) => k.id === noteType)?.label;
    const text = noteDesc.trim();
    return label && rosterType(noteType) !== noteType ? (text ? `${label} · ${text}` : label) : recordDesc();
  };

  const saveOnPhone = () => {
    const baseId = Date.now();
    const list: NoteItem[] = Array.from({ length: Math.min(60, days) }, (_, i) => ({
      id: baseId + i,
      date: toISODate(addDays(createLocalDate(startISO), i)),
      type: noteType,
      desc: recordDesc(),
      isNewRef: false,
      unitId: activeUnit?.id,
      swapTargetDate: isSwap ? swapTargetDate : '',
      swapShiftType,
      swapWithPerson: isSwap ? partnerName : undefined,
      swapMyPerson: myName || 'Personel',
      targetGroupIdx: myGroupIdx,
      attachmentName: i === 0 ? attachment?.attachmentName : undefined,
      attachmentType: i === 0 ? attachment?.attachmentType : undefined,
      attachmentDataUrl: i === 0 ? attachment?.attachmentDataUrl : undefined,
    }));
    if (onSaveNotesBatch && list.length > 1) onSaveNotesBatch(list);
    else onSaveNote(list[0]);
  };

  /** Eksik ya da kurala aykırı bir şey varsa nedenini söyler. */
  const findProblem = (): string => {
    if (isSwap) {
      if (!swapSourceDate || !swapTargetDate) return 'İki günü de seç.';
      if (sendForAdminApproval && !partnerName) return 'Kiminle takas ettiğini seç.';
      if (sendForAdminApproval && !selectedSwapPartnerMeta) return 'Karşı kişi çizelgede yok. Onaya göndermek için adını listeden seç.';
    }
    if (noteType === 'Not' && !noteDesc.trim()) return 'Notunu yaz.';
    if (isLeave && isSecurityNwhMode(settings)) {
      const conflict = findSecurityConcurrentLeaveConflict(expandDateRangeISO(startISO, endISO), myName, allNotes || notes, settings);
      if (conflict) {
        const on = conflict.conflictDates.slice(0, 3).map(dayMonth).join(', ');
        return `${conflict.conflictPerson} ${on}${conflict.conflictDates.length > 3 ? ' ve sonrasında' : ''} izinli. Güvenlikte aynı gün iki kişi izinli olamaz.`;
      }
    }
    return '';
  };

  const handleSave = async () => {
    const found = findProblem();
    setProblem(found);
    if (found) return;

    if (!personnelPreview && myName) onRememberWorkerName?.(myName);
    const when = `${dayRange(startISO, endISO)}${days > 1 ? `, ${days} gün` : ''}`;
    const record = {
      startDate: startISO,
      type: rosterType(noteType),
      personName: myName || 'Personel',
      swapWithPerson: isSwap ? partnerName : '',
      swapTargetDate: isSwap ? swapTargetDate : '',
      swapShiftType,
      desc: rosterDesc(),
      attachmentName: attachment?.attachmentName,
      attachmentType: attachment?.attachmentType,
      attachmentDataUrl: attachment?.attachmentDataUrl,
    };

    if (activeUnit && sendForAdminApproval) {
      setSubmittingApproval(true);
      try {
        if (!personnelPreview && isLeave && applicantTitle.trim()) {
          try {
            localStorage.setItem(APPLICANT_TITLE_STORAGE_KEY, applicantTitle.trim());
          } catch {
            // Depolama kapalıysa görev bir dahaki sefere yeniden yazılır
          }
        }
        const groups = findPersonGroupIndicesInRoster(record.personName, activeUnit, settings.groupMembers, settings.groupNames);
        const sent = await submitLeave({
          ...record,
          unitId: activeUnit.id,
          endDate: endISO,
          groupIdx: groups.length > 0 ? groups[0] : myGroupIdx,
          applicantTitle: isLeave ? applicantTitle.trim() : undefined,
          partnerGroupIdx: isSwap && selectedSwapPartnerMeta ? selectedSwapPartnerMeta.groupIdx : -1,
          applicantSignatureDataUrl: (isForm && applicantSignature) || undefined,
        });
        if (!sent) return;
        onTriggerToast?.(
          'Onaya gönderildi',
          isSwap
            ? `${when}. Önce ${partnerName} onaylayacak.`
            : isLeave
            ? `${when}. Önce ${supervisor}su onaylayacak.`
            : `${when}. Yönetici onaylayınca çizelgeye yazılır.`
        );
        onDismiss();
      } catch (err) {
        const isOffline = typeof navigator !== 'undefined' && navigator.onLine === false;
        if (isLeave || personnelPreview || !isOffline) {
          setProblem(plainError(err, 'Talep gönderilemedi. Yeniden dene.'));
          return;
        }
        // Bağlantı yokken takas ve notlar kaybolmasın
        saveOnPhone();
        onTriggerToast?.('Yalnız kendi takvimine yazıldı', 'İnternet olmadığı için onaya gitmedi. Bağlanınca yeniden gönder.');
        onDismiss();
      } finally {
        setSubmittingApproval(false);
      }
      return;
    }

    saveOnPhone();
    onTriggerToast?.('Takvimine yazıldı', when);
    onDismiss();
  };

  const openPhoto = async (
    personName: string,
    file: { attachmentName?: string; attachmentType?: string; attachmentDataUrl?: string; attachmentStoragePath?: string }
  ) => {
    try {
      const url = file.attachmentDataUrl || (await resolvePrivateAttachmentDownloadUrl(file.attachmentStoragePath));
      if (!url) throw new Error('missing');
      setPreviewDoc({
        title: `${personName || 'Personel'}, rapor fotoğrafı`,
        fileName: file.attachmentName || 'rapor_fotografi.jpg',
        mimeType: file.attachmentType || 'image/jpeg',
        dataUrl: url,
      });
    } catch {
      onTriggerToast?.('Dosya açılamadı', 'Dosya silinmiş ya da bu dosyayı görme yetkin yok.');
    }
  };

  const shiftOn = (iso: string): string => {
    if (!iso || !refHistory?.length) return '';
    const info = querySingleDayForGroup(iso, myGroupIdx, settings, refHistory, []);
    if (settings.is24HourSystem && (info.dayShift || info.nightShift)) return '24 saat nöbet';
    return info.dayShift ? 'gündüz nöbeti' : info.nightShift ? 'gece nöbeti' : '';
  };

  const ownDay = (() => {
    if (!refHistory?.length) return '';
    if (dayInfo.statusText.startsWith('🟪')) return 'İzinlisin.';
    if (dayInfo.statusText.startsWith('🟨')) return 'İcap nöbetin var.';
    if (dayInfo.dayShift?.durationHours === 24 || (dayInfo.dayShift && dayInfo.nightShift)) return '24 saat nöbetin var.';
    if (dayInfo.dayShift) return 'Gündüz nöbetin var.';
    if (dayInfo.nightShift) return 'Gece nöbetin var.';
    return dayInfo.morningCarryover ? 'Sabah nöbetten çıkıyorsun.' : 'Nöbetin yok.';
  })();
  const dutyNames = dutyGroupsSummary
    ? [
        dutyGroupsSummary.dayGroup !== '-' && (settings.is24HourSystem ? dutyGroupsSummary.dayGroup : `Gündüz ${dutyGroupsSummary.dayGroup}`),
        !settings.is24HourSystem && dutyGroupsSummary.nightGroup !== '-' && `gece ${dutyGroupsSummary.nightGroup}`,
      ].filter(Boolean)
    : [];
  const onDuty = dutyNames.length > 0 ? `${dutyNames.join(', ')} nöbetçi.` : '';

  // Onaylanan talebin çizelgedeki karşılığı ikinci kez listelenmesin
  const dayRecords = groupedDayNotes.filter(
    (g) =>
      !dayRequests.some(
        (r) =>
          r.status === 'APPROVED' &&
          g.items.some((it) => Boolean(it.cloudNoteId)) &&
          r.type === g.type &&
          r.startDate === g.startDate &&
          (!g.personName || isSamePersonNameTR(r.personName, g.personName))
      )
  );
  const photoOf = (g: RecordGroup) => {
    const item = g.items.find((it) => Boolean(it.attachmentDataUrl || it.attachmentStoragePath));
    const allowed = !activeWorkerIdentity || !g.personName || isSamePersonNameTR(g.personName, activeWorkerIdentity);
    return item && allowed ? item : undefined;
  };
  const removeRecord = (g: RecordGroup) => {
    const ids = g.items.map((it) => it.id);
    if (onDeleteNotesBatch && ids.length > 1) onDeleteNotesBatch(ids);
    else onDeleteNote(ids[0]);
    setConfirm(null);
  };

  const leaveYear = parseInt(dateISO.slice(0, 4), 10) || new Date().getFullYear();
  const allowance = useAnnualLeaveSettings(leaveYear);
  const remaining = allowance.allowance === null ? null : getRemainingAnnualLeave(notes, leaveYear);

  const changeKind = (kind: NoteKind) => {
    setNoteType(kind);
    setApprovalChoice(null);
    setProblem('');
  };
  const partnerGroups: PersonGroup[] = orderedSwapGroups
    .map((g) => ({
      ...g,
      people: g.people.filter((p) => !isSamePersonNameTR(p, myName)),
      note: targetDutyGroupInfo?.groupIdx === g.groupIdx ? `${dayMonth(swapTargetDate)} nöbetçisi` : undefined,
    }))
    .filter((g) => g.people.length > 0);

  const dates = (
    <div className={`grid gap-3 items-start ${hasEnd ? 'grid-cols-2' : ''}`}>
      <Field label={hasEnd ? 'Başlangıç' : 'Tarih'}>
        <TextInput type="date" value={dateISO} onChange={(e) => e.target.value && setDateISO(e.target.value)} />
      </Field>
      {hasEnd && (
        <Field label="Bitiş" hint={days > 1 ? `${days} gün` : 'Tek günse boş bırak'}>
          <TextInput type="date" value={endDateISO} min={dateISO} onChange={(e) => setEndDateInput(e.target.value)} />
        </Field>
      )}
    </div>
  );

  const fields = (
    <>
      {!personnelPreview && (
        <Segmented<Tab>
          label="Ne eklemek istiyorsun?"
          value={tab}
          options={[
            { id: 'izin', label: 'İzin' },
            { id: 'takas', label: 'Takas' },
            { id: 'not', label: 'Not' },
          ]}
          onChange={(id) => id !== tab && changeKind(id === 'izin' ? 'İzin / Rapor' : id === 'takas' ? 'Nöbet Değişimi' : 'Not')}
        />
      )}

      {!hasFixedName && (
        <PersonPicker
          label="Adın"
          title="Adını seç"
          value={swapMyPerson}
          groups={allSwapCandidateGroups.slice(myGroupIdx, myGroupIdx + 1).filter((g) => g.people.length > 0)}
          allowOther
          isLight={isLight}
          onPick={setSwapMyPerson}
        />
      )}

      {isLeave && (
        <Field label="Hangi izin?">
          <Select value={leaveSubType} onChange={(e) => setLeaveSubType(e.target.value as LeaveSubType)}>
            {LEAVE_TYPES.map((t) => (
              <option key={t.id} value={t.id}>
                {t.label}
              </option>
            ))}
          </Select>
        </Field>
      )}
      {tab === 'not' && (
        <Field label="Ne kaydı?">
          <Select value={noteType} onChange={(e) => setNoteType(e.target.value as NoteKind)}>
            {OTHER_KINDS.map((k) => (
              <option key={k.id} value={k.id}>
                {k.label}
              </option>
            ))}
          </Select>
        </Field>
      )}

      {isSwap ? (
        <>
          <div className="grid gap-3 grid-cols-2 items-start">
            <Field
              label="Vereceğin gün"
              hint={swapSourceDate && refHistory?.length ? shiftOn(swapSourceDate) || 'nöbet görünmüyor' : undefined}
            >
              <TextInput type="date" value={swapSourceDate} onChange={(e) => setSwapSourceDate(e.target.value)} />
            </Field>
            <Field
              label="Alacağın gün"
              hint={targetDutyGroupInfo ? `nöbetçi ${targetDutyGroupInfo.groupName}` : undefined}
            >
              <TextInput type="date" value={swapTargetDate} onChange={(e) => setSwapTargetDate(e.target.value)} />
            </Field>
          </div>
          <div className="flex flex-col gap-1.5">
            <span className="text-[15px] lg:text-sm font-bold leading-snug">Hangi nöbet?</span>
            <Segmented
              label="Hangi nöbet"
              value={swapShiftType}
              options={[
                { id: 'GUNDUZ', label: 'Gündüz (S)' },
                { id: 'AKSAM', label: 'Gece (A)' },
              ]}
              onChange={setSwapShiftType}
            />
          </div>
          <PersonPicker
            label="Kiminle?"
            title="Kiminle takas?"
            value={swapWithPerson}
            hint={selectedSwapPartnerMeta?.groupName}
            groups={partnerGroups}
            allowOther={!sendForAdminApproval}
            isLight={isLight}
            onPick={(name) => {
              setSwapWithPerson(name);
              setProblem('');
            }}
          />
          <RestWarning result={restCheck} requesterLabel="Sen" partnerLabel={partnerName || 'Karşı kişi'} />
        </>
      ) : (
        dates
      )}

      {isLeave &&
        leaveSubType === 'Yıllık İzin' &&
        !personnelPreview &&
        (remaining === null ? (
          <LinkBtn className="self-start text-left" onClick={() => setAllowanceOpen(true)}>
            Kalan gününü görmek için izin hakkını yaz
          </LinkBtn>
        ) : days > remaining ? (
          <Notice tone="error">
            {remaining > 0 ? `${leaveYear} için ${remaining} gün iznin kaldı, sen ${days} gün seçtin.` : `${leaveYear} için yıllık iznin kalmadı.`}
          </Notice>
        ) : (
          <p className="text-[15px] leading-snug">
            {leaveYear} için <b>{remaining} gün</b> iznin kaldı.
          </p>
        ))}

      {isReport &&
        (personnelPreview ? (
          <p className="text-sm leading-relaxed text-ya-sub">Rapor fotoğrafını kişinin kendisi, kendi hesabından ekler.</p>
        ) : (
          <ReportPhotoUploadBox
            value={reportPhoto}
            onChange={setReportPhoto}
            isLight={isLight}
            hint={sendForAdminApproval ? 'Kurum sunucusuna kaydedilir.' : 'Yalnız bu telefonda durur.'}
          />
        ))}

      {isLeave && (
        <Field label={personnelPreview ? 'Görevi' : 'Görevin'} hint="Dilekçeye yazılır">
          <TextInput value={applicantTitle} maxLength={80} onChange={(e) => setApplicantTitle(e.target.value)} />
        </Field>
      )}

      <Field
        label={noteType === 'Not' ? 'Notun' : 'Açıklama'}
        hint={
          noteType === 'Not'
            ? undefined
            : sendForAdminApproval
            ? 'İstersen boş bırak. Yazdığını onaylayanlar görür.'
            : 'İstersen boş bırak'
        }
      >
        <TextArea rows={2} value={noteDesc} maxLength={400} onChange={(e) => setNoteDesc(e.target.value)} />
      </Field>
    </>
  );

  const stamp = applicantSignature
    ? {
        applicant: {
          signedBy: myName || 'Personel',
          signerUid: currentUserUid || '',
          roleLabel: 'Talep Eden Personel',
          signedAtIso: new Date().toISOString(),
          signatureDataUrl: applicantSignature,
          verificationCode: 'ONIZLEME',
          approved: true,
        },
      }
    : undefined;
  const paper = isForm && (
    <PaperPanel
      key={isSwap ? 'takas' : 'izin'}
      isLight={isLight}
      isSwap={isSwap}
      stampChoice={false}
      fileBase={`${isSwap ? 'nobet_degisim_formu' : 'izin_dilekcesi'}_${(myName || 'personel').replace(/\s+/g, '_').toLocaleLowerCase('tr-TR')}_${startISO}`}
      onTriggerToast={(title, message) => onTriggerToast?.(title, message)}
      render={(ref) =>
        isSwap ? (
          <OfficialShiftSwapPaper
            ref={ref}
            unit={activeUnit}
            authorizedAdmins={authorizedAdmins}
            showDigitalSignatures
            data={{
              personName: myName,
              groupIdx: myGroupIdx,
              startDate: startISO,
              swapTargetDate: swapTargetDate || '',
              swapWithPerson: partnerName,
              partnerGroupIdx: selectedSwapPartnerMeta ? selectedSwapPartnerMeta.groupIdx : -1,
              swapShiftType,
              desc: recordDesc(),
              approvals: stamp,
            }}
          />
        ) : (
          <OfficialLeavePetitionPaper
            ref={ref}
            unit={activeUnit}
            authorizedAdmins={authorizedAdmins}
            showDigitalSignatures
            data={{
              personName: myName,
              applicantTitle,
              startDate: startISO,
              endDate: endISO,
              leaveKindLabel: leaveSubType,
              groupIdx: myGroupIdx,
              desc: noteDesc.trim(),
              approvals: stamp,
            }}
          />
        )
      }
    />
  );

  const signs = isForm && canAskApproval && sendForAdminApproval && !personnelPreview;
  const approvalNote = isSwap
    ? `Önce ${partnerName || 'karşı kişi'} onaylar. Sonra ${
        selectedSwapPartnerMeta && selectedSwapPartnerMeta.groupIdx !== myGroupIdx ? 'iki grubun sorumlusu' : `${supervisor}su`
      }, idari büro ve kurum müdürü.`
    : isLeave
    ? `Sırayla ${supervisor}su, kalite ve idari büro, kurum müdürü onaylar.`
    : 'Yönetici onaylarsa kurum çizelgesine yazılır.';

  const form = (
    <>
      {(dayRequests.length > 0 || dayRecords.length > 0) && (
        <section className="flex flex-col gap-2">
          <H2>Bu günün kayıtları</H2>
          <Card>
            {dayRequests.map((r) => (
              <Row
                key={r.id}
                lead={<RequestIcon status={r.status} />}
                title={ownRequestLine(r, activeWorkerIdentity)}
                note={requestState(r, isPersonBasedInstitutionUnit(activeUnit || settings))}
                onClick={() => setSelectedRequestForModal(r)}
              />
            ))}
            {dayRecords.map((g) => {
              const file = photoOf(g);
              return (
                <RecordRow
                  key={g.key}
                  group={g}
                  onOpenPhoto={file && (() => void openPhoto(g.personName, file))}
                  onDelete={g.items.some((it) => Boolean(it.cloudNoteId)) ? undefined : () => setConfirm(deleteRecordDialog(g, () => removeRecord(g)))}
                />
              );
            })}
          </Card>
        </section>
      )}

      {dayRequests.length + dayRecords.length > 0 && <H2>Yeni kayıt</H2>}
      {fields}

      {personnelPreview ? (
        <Notice>Vekâleten yalnız izin talebi gönderebilirsin. Gönderirken gerekçe yazarsın, kişinin imzası kullanılmaz.</Notice>
      ) : (
        canAskApproval && (
          <RadioCards
            label="Nereye yazılsın?"
            className="grid gap-2.5"
            value={sendForAdminApproval ? 'onay' : 'takvim'}
            options={[
              { id: 'onay', title: 'Onaya gönder', note: approvalNote },
              { id: 'takvim', title: 'Yalnız kendi takvimime yaz', note: 'Kimseye gitmez, bu telefonda durur.' },
            ]}
            onChange={(id) => {
              setApprovalChoice(id === 'onay');
              setProblem('');
            }}
          />
        )
      )}

      {isForm && (!wide || signs) && (
        <Card>
          {!wide && (
            <Row
              lead={<FileText className="w-[22px] h-[22px] shrink-0 text-ya-sub" aria-hidden="true" />}
              title={isSwap ? 'Değişim formunu gör' : 'Dilekçeyi gör'}
              note="Yazdır, paylaş ya da indir"
              onClick={() => setPaperOpen(true)}
            />
          )}
          {signs && (
            <Row
              lead={<PenLine className="w-[22px] h-[22px] shrink-0 text-ya-sub" aria-hidden="true" />}
              title={applicantSignature ? 'İmza çizimin eklenecek' : 'İmza çizimi ekle'}
              note={applicantSignature ? 'Değiştirmek için dokun' : 'Eklemezsen adın ve saat yazılır'}
              onClick={() => setSignatureOpen(true)}
            />
          )}
        </Card>
      )}
    </>
  );

  const saveLabel = sendForAdminApproval ? 'Onaya gönder' : 'Takvimime yaz';

  return (
    <>
      {createPortal(
        <Sheet
          isLight={isLight}
          layer="z-[110]"
          wide={wide && isForm}
          title={fullDay(dateOf(dateISO))}
          note={
            (ownDay || onDuty) && (
              <>
                {ownDay && <span className="block">{ownDay}</span>}
                {onDuty && <span className="block">{onDuty}</span>}
              </>
            )
          }
          onClose={onDismiss}
          footer={
            <div className="flex flex-col gap-2.5">
              {problem && (
                <Notice tone="error" onClose={() => setProblem('')}>
                  {problem}
                </Notice>
              )}
              <div className="flex gap-2.5">
                <Btn big className="flex-1" disabled={submittingApproval} onClick={onDismiss}>
                  Vazgeç
                </Btn>
                <Btn big kind="green" className="flex-[2]" busy={submittingApproval} onClick={() => void handleSave()}>
                  {saveLabel}
                </Btn>
              </div>
            </div>
          }
        >
          {wide && paper ? (
            <div className="grid gap-6 items-start grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
              <div className="min-w-0 flex flex-col gap-4">{form}</div>
              <div className="min-w-0 sticky top-0">{paper}</div>
            </div>
          ) : (
            form
          )}

          {paperOpen && paper && (
            <Sheet
              isLight={isLight}
              wide
              title={isSwap ? (partnerName ? `${partnerName} ile takas` : 'Nöbet takası') : `${LEAVE_TYPES.find((t) => t.id === leaveSubType)?.label}, ${dayRange(startISO, endISO)}`}
              onClose={() => setPaperOpen(false)}
            >
              {paper}
            </Sheet>
          )}
          {signatureOpen && signs && (
            <Sheet
              isLight={isLight}
              title="İmza çizimin"
              onClose={() => setSignatureOpen(false)}
              footer={
                <Btn big kind="solid" className="w-full" onClick={() => setSignatureOpen(false)}>
                  {applicantSignature ? 'Bu çizimi kullan' : 'Çizmeden devam et'}
                </Btn>
              }
            >
              <SignaturePadBox value={applicantSignature} onChange={setApplicantSignature} signerName={myName} isLight={isLight} />
            </Sheet>
          )}
          {allowanceOpen && (
            <Sheet isLight={isLight} title="Yıllık izin hakkın" onClose={() => setAllowanceOpen(false)}>
              <AnnualLeaveForm year={leaveYear} onDone={() => setAllowanceOpen(false)} />
            </Sheet>
          )}
          <AdminConfirmDialog dialog={confirm} isLight={isLight} onClose={() => setConfirm(null)} />
        </Sheet>,
        document.body
      )}
      {previewDoc && <DocumentViewerModal documentItem={previewDoc} isLight={isLight} onClose={() => setPreviewDoc(null)} />}
      {selectedRequestForModal && (
        <RequestApprovalDrawerModal
          requestDoc={selectedRequestForModal}
          settings={settings}
          unit={activeUnit}
          authorizedAdmins={authorizedAdmins}
          isLight={isLight}
          currentSignerName={formatTitleCaseTR(activeWorkerIdentity || myAdminDoc?.name || activeProfileName || 'Personel')}
          myAdminDoc={myAdminDoc}
          isSuperAdmin={isSuperAdmin}
          isAuthorizedAdmin={isAuthorizedAdmin}
          readOnlyPreview={readOnlyPreview}
          onTriggerToast={onTriggerToast}
          onClose={() => setSelectedRequestForModal(null)}
        />
      )}
    </>
  );
};
