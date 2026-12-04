import {
  AdminAuthorityRole,
  AuthorizedAdminDoc,
  FormApprovalStamp,
  InstitutionUnitDoc,
  LeaveRequestApprovalsMap,
  LeaveRequestStatus,
  UnitLeaveRequestDoc,
  UnitTableMetaDoc,
} from '../types';
import { isSamePersonNameTR } from '../shiftEngine';

export interface AdminRoleOption {
  id: AdminAuthorityRole;
  label: string;
  shortLabel: string;
  description: string;
  badgeClass: string;
}

export const ADMIN_ROLE_OPTIONS: AdminRoleOption[] = [
  {
    id: 'DIRECTOR',
    label: 'Kurum Müdürü (Onaylayan)',
    shortLabel: 'Kurum Müdürü',
    description: 'İzin ve nöbet değişimi formlarına son onayı verir ve çizelgeye işler.',
    badgeClass: 'bg-amber-500/15 text-amber-500 border-amber-500/35',
  },
  {
    id: 'BUREAU_ADMIN',
    label: 'İdari Büro Sorumlusu',
    shortLabel: 'İdari Büro',
    description: 'Gelen talepleri uygun görür, imzalar ve Kurum Müdürüne onaya iletir.',
    badgeClass: 'bg-sky-500/15 text-sky-400 border-sky-500/35',
  },
  {
    id: 'QUALITY_COORD',
    label: 'Kalite Koordinasyon Personeli',
    shortLabel: 'Kalite Koord.',
    description: 'İzin dilekçelerini kontrol eder, paraflar ve Müdüre iletir.',
    badgeClass: 'bg-violet-500/15 text-violet-400 border-violet-500/35',
  },
  {
    id: 'GROUP_SUPERVISOR',
    label: 'Grup Sorumlusu (GS)',
    shortLabel: 'Grup Sorumlusu (GS)',
    description: 'Kendi grubunun izin ve nöbet değişimi taleplerine GS onayı verir.',
    badgeClass: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/35',
  },
  {
    id: 'ADMIN',
    label: 'Genel Kurum Admini',
    shortLabel: 'Kurum Admini',
    description: 'Tüm çizelge ayarları ve tüm onay aşamaları üzerinde tam yetkili.',
    badgeClass: 'bg-orange-500/15 text-orange-400 border-orange-500/35',
  },
];

export function getAdminRoleMeta(role?: AdminAuthorityRole | null): AdminRoleOption {
  return (
    ADMIN_ROLE_OPTIONS.find((item) => item.id === role) ||
    ADMIN_ROLE_OPTIONS[ADMIN_ROLE_OPTIONS.length - 1]
  );
}

export function isLeaveRequestPendingStatus(status?: string | null): boolean {
  return (
    status === 'PENDING' ||
    status === 'PENDING_PARTNER' ||
    status === 'PENDING_GS' ||
    status === 'PENDING_BUREAU' ||
    status === 'PENDING_DIRECTOR'
  );
}

export function isOfficialFormRequestType(type?: string | null): boolean {
  return type === 'İzin / Rapor' || type === 'Nöbet Değişimi';
}

export function generateVerificationCode(seed?: string): string {
  const now = new Date();
  const y = String(now.getFullYear()).slice(-2);
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const raw = `${seed || ''}|${Date.now()}|${Math.random().toString(36).slice(2, 8)}`;
  let hash = 2166136261;
  for (let i = 0; i < raw.length; i++) {
    hash ^= raw.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const token = (hash >>> 0).toString(36).toUpperCase().padStart(6, '0').slice(0, 6);
  return `V112-${y}${m}${d}-${token}`;
}

export function formatTurkishStampDateTime(iso?: string | null): string {
  if (!iso) return '';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '';
  const dd = String(dt.getDate()).padStart(2, '0');
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const yyyy = dt.getFullYear();
  const hh = String(dt.getHours()).padStart(2, '0');
  const mi = String(dt.getMinutes()).padStart(2, '0');
  return `${dd}.${mm}.${yyyy} ${hh}:${mi}`;
}

export function formatTurkishShortDate(isoDate?: string | null): string {
  if (!isoDate || isoDate.length < 10) return '..../..../202..';
  const [y, m, d] = isoDate.slice(0, 10).split('-');
  if (!y || !m || !d) return isoDate;
  return `${d}.${m}.${y}`;
}

export interface RequestStageBadgeMeta {
  label: string;
  shortLabel: string;
  actionButtonLabel: string;
  nextStatus: LeaveRequestStatus;
  approvalKey: keyof LeaveRequestApprovalsMap;
  signerRoleLabel: string;
  colorClass: string;
}

export function getRequestStageMeta(
  req: Pick<UnitLeaveRequestDoc, 'status' | 'type' | 'swapWithPerson'>
): RequestStageBadgeMeta {
  const isSwap = req.type === 'Nöbet Değişimi';

  switch (req.status) {
    case 'PENDING_PARTNER':
      return {
        label: '1. Karşı Personel Onayı Bekliyor',
        shortLabel: 'Karşı Personel',
        actionButtonLabel: "Onayla ve GS'ye İlet",
        nextStatus: 'PENDING_GS',
        approvalKey: 'partner',
        signerRoleLabel: 'Nöbet Değişen Karşı Personel',
        colorClass: 'bg-cyan-500/15 text-cyan-400 border-cyan-500/35',
      };
    case 'PENDING_GS':
      return {
        label: isSwap
          ? '2. Grup Sorumlusu (GS) Onayı Bekliyor'
          : '1. Grup Sorumlusu (GS) Onayı Bekliyor',
        shortLabel: 'GS Onayı',
        actionButtonLabel: isSwap
          ? 'GS Onayla ve İdari Büroya İlet'
          : 'GS Onayla ve Kalite / Büroya İlet',
        nextStatus: 'PENDING_BUREAU',
        approvalKey: 'gs',
        signerRoleLabel: 'Grup Sorumlusu (GS)',
        colorClass: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/35',
      };
    case 'PENDING_BUREAU':
      return {
        label: isSwap
          ? '3. İdari Büro Onayı Bekliyor'
          : '2. Kalite Koordinasyon / Büro Onayı Bekliyor',
        shortLabel: isSwap ? 'İdari Büro' : 'Kalite / Büro',
        actionButtonLabel: 'Uygun Gör ve Müdüre İlet',
        nextStatus: 'PENDING_DIRECTOR',
        approvalKey: isSwap ? 'bureau' : 'quality',
        signerRoleLabel: isSwap ? 'Uygun Gören Büro Sorumlusu' : 'Kalite Koordinasyon Personeli',
        colorClass: 'bg-sky-500/15 text-sky-400 border-sky-500/35',
      };
    case 'PENDING_DIRECTOR':
      return {
        label: isSwap ? '4. Kurum Müdürü Son Onayı Bekliyor' : '3. Kurum Müdürü Son Onayı Bekliyor',
        shortLabel: 'Müdür Onayı',
        actionButtonLabel: 'Son Onayı Ver ve Çizelgeye İşle',
        nextStatus: 'APPROVED',
        approvalKey: 'director',
        signerRoleLabel: 'Onaylayan · Kurum Müdürü',
        colorClass: 'bg-amber-500/15 text-amber-400 border-amber-500/35',
      };
    case 'APPROVED':
      return {
        label: 'Onaylandı · Çıktıya Hazır',
        shortLabel: 'Onaylandı',
        actionButtonLabel: 'Onaylı Formu Yazdır / İndir',
        nextStatus: 'APPROVED',
        approvalKey: 'director',
        signerRoleLabel: 'Onaylandı',
        colorClass: 'bg-emerald-500/20 text-emerald-400 border-emerald-500/40',
      };
    case 'REJECTED':
      return {
        label: 'Reddedildi',
        shortLabel: 'Reddedildi',
        actionButtonLabel: 'Reddedildi',
        nextStatus: 'REJECTED',
        approvalKey: 'director',
        signerRoleLabel: 'Reddedildi',
        colorClass: 'bg-rose-500/15 text-rose-400 border-rose-500/35',
      };
    case 'PENDING':
    default:
      return {
        label: 'Yönetici Onayı Bekliyor',
        shortLabel: 'Onay Bekliyor',
        actionButtonLabel: 'Onayla ve Çizelgeye İşle',
        nextStatus: 'APPROVED',
        approvalKey: 'director',
        signerRoleLabel: 'Yetkili Yönetici',
        colorClass: 'bg-amber-500/15 text-amber-400 border-amber-500/35',
      };
  }
}

export interface WorkflowStepItem {
  key: string;
  label: string;
  shortLabel: string;
  status: 'done' | 'current' | 'upcoming' | 'rejected';
  stamp?: FormApprovalStamp;
}

export function getWorkflowStepsForRequest(req: UnitLeaveRequestDoc): WorkflowStepItem[] {
  const isSwap = req.type === 'Nöbet Değişimi';
  const approvals = req.approvals || {};
  const st = req.status;

  if (isSwap && req.swapWithPerson?.trim()) {
    const order: {
      key: keyof LeaveRequestApprovalsMap;
      stageStatus: LeaveRequestStatus;
      label: string;
      shortLabel: string;
    }[] = [
      {
        key: 'partner',
        stageStatus: 'PENDING_PARTNER',
        label: 'Karşı Personel Onayı',
        shortLabel: 'Karşı Pers.',
      },
      {
        key: 'gs',
        stageStatus: 'PENDING_GS',
        label: 'Grup Sorumlusu (GS)',
        shortLabel: 'GS Onayı',
      },
      {
        key: 'bureau',
        stageStatus: 'PENDING_BUREAU',
        label: 'İdari Büro Onayı',
        shortLabel: 'İdari Büro',
      },
      {
        key: 'director',
        stageStatus: 'PENDING_DIRECTOR',
        label: 'Kurum Müdürü Onayı',
        shortLabel: 'Müdür',
      },
    ];

    const stageIdxMap: Record<string, number> = {
      PENDING_PARTNER: 0,
      PENDING_GS: 1,
      PENDING_BUREAU: 2,
      PENDING_DIRECTOR: 3,
      APPROVED: 4,
      PENDING: 2,
    };
    const activeIdx = stageIdxMap[st] ?? 0;

    return order.map((item, idx) => {
      const stamp = approvals[item.key];
      if (st === 'REJECTED') {
        return {
          key: item.key,
          label: item.label,
          shortLabel: item.shortLabel,
          status: stamp?.approved ? 'done' : idx === activeIdx ? 'rejected' : 'upcoming',
          stamp,
        };
      }
      if (st === 'APPROVED' || idx < activeIdx || stamp?.approved) {
        return {
          key: item.key,
          label: item.label,
          shortLabel: item.shortLabel,
          status: 'done',
          stamp,
        };
      }
      if (idx === activeIdx) {
        return {
          key: item.key,
          label: item.label,
          shortLabel: item.shortLabel,
          status: 'current',
          stamp,
        };
      }
      return {
        key: item.key,
        label: item.label,
        shortLabel: item.shortLabel,
        status: 'upcoming',
        stamp,
      };
    });
  }

  // Leave / Petition workflow (GS -> Kalite Koordinasyon / Büro -> Müdür)
  const order: {
    key: keyof LeaveRequestApprovalsMap;
    stageStatus: LeaveRequestStatus;
    label: string;
    shortLabel: string;
  }[] = [
    {
      key: 'gs',
      stageStatus: 'PENDING_GS',
      label: 'Grup Sorumlusu (GS)',
      shortLabel: 'GS Onayı',
    },
    {
      key: 'quality',
      stageStatus: 'PENDING_BUREAU',
      label: 'Kalite Koord. / Büro',
      shortLabel: 'Kalite/Büro',
    },
    {
      key: 'director',
      stageStatus: 'PENDING_DIRECTOR',
      label: 'Kurum Müdürü (Onaylayan)',
      shortLabel: 'Müdür',
    },
  ];

  const stageIdxMap: Record<string, number> = {
    PENDING_GS: 0,
    PENDING_BUREAU: 1,
    PENDING_DIRECTOR: 2,
    APPROVED: 3,
    PENDING: 1,
  };
  const activeIdx = stageIdxMap[st] ?? 0;

  return order.map((item, idx) => {
    const stamp =
      item.key === 'quality' ? approvals.quality || approvals.bureau : approvals[item.key];
    if (st === 'REJECTED') {
      return {
        key: item.key,
        label: item.label,
        shortLabel: item.shortLabel,
        status: stamp?.approved ? 'done' : idx === activeIdx ? 'rejected' : 'upcoming',
        stamp,
      };
    }
    if (st === 'APPROVED' || idx < activeIdx || stamp?.approved) {
      return {
        key: item.key,
        label: item.label,
        shortLabel: item.shortLabel,
        status: 'done',
        stamp,
      };
    }
    if (idx === activeIdx) {
      return {
        key: item.key,
        label: item.label,
        shortLabel: item.shortLabel,
        status: 'current',
        stamp,
      };
    }
    return {
      key: item.key,
      label: item.label,
      shortLabel: item.shortLabel,
      status: 'upcoming',
      stamp,
    };
  });
}

export interface ResolvedUnitOfficials {
  institutionTitleLine: string;
  institutionPetitionTitle: string;
  directorName: string;
  bureauOfficerName: string;
  qualityCoordName: string;
  getGroupSupervisorName: (groupIdx: number) => string;
}

function parseGroupMembersList(raw?: string): string[] {
  return (raw || '')
    .split(/[\n,;]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

export function resolveUnitOfficials(
  unit?: InstitutionUnitDoc | null,
  authorizedAdmins: AuthorizedAdminDoc[] = [],
  tableMeta?: UnitTableMetaDoc | null
): ResolvedUnitOfficials {
  const unitCode = (unit?.unitCode || '').trim().toUpperCase();
  const cityUpper = (unit?.city || 'KÜTAHYA').trim().toLocaleUpperCase('tr-TR');
  const unitNameUpper = (unit?.name || '').trim().toLocaleUpperCase('tr-TR');

  // Build authentic Turkish institutional header
  let institutionTitleLine = `${cityUpper} 112 ACİL ÇAĞRI MERKEZİ MÜDÜRLÜĞÜ`;
  if (unit?.institutionType && unit.institutionType !== 'CAGRI_ALICI') {
    institutionTitleLine = unitNameUpper.includes('MÜDÜRLÜĞÜ')
      ? unitNameUpper
      : `${cityUpper} ${unitNameUpper || '112 ACİL ÇAĞRI MERKEZİ'} MÜDÜRLÜĞÜ`;
  } else if (unitNameUpper && unitNameUpper.includes('MÜDÜRLÜĞÜ')) {
    institutionTitleLine = unitNameUpper;
  }
  const institutionPetitionTitle = institutionTitleLine.endsWith('MÜDÜRLÜĞÜ')
    ? `${institutionTitleLine.slice(0, -1)}ÜNE`
    : `${institutionTitleLine}NE`;

  // Filter matching authorized admins for this unit
  const unitAdmins = authorizedAdmins.filter((adm) => {
    const code = (adm.unitCode || '').trim().toUpperCase();
    return !code || !unitCode || code === unitCode;
  });

  // Parse optional pdfDocMetaJson from UnitTableMeta
  let pdfMetaDirector = '';
  let pdfMetaBureau = '';
  let pdfMetaQuality = '';
  if (tableMeta?.pdfDocMetaJson) {
    try {
      const parsed = JSON.parse(tableMeta.pdfDocMetaJson);
      if (parsed && typeof parsed === 'object') {
        pdfMetaDirector =
          String(parsed.directorName || parsed.approverName || parsed.rightSignerName || '').trim();
        pdfMetaBureau =
          String(parsed.bureauOfficerName || parsed.preparerName || parsed.leftSignerName || '').trim();
        pdfMetaQuality = String(parsed.qualityCoordName || '').trim();
      }
    } catch {
      // ignore invalid meta json
    }
  }

  const directorAdmin = unitAdmins.find((a) => a.adminRole === 'DIRECTOR');
  const bureauAdmin = unitAdmins.find((a) => a.adminRole === 'BUREAU_ADMIN');
  const qualityAdmin = unitAdmins.find((a) => a.adminRole === 'QUALITY_COORD');

  const directorName = directorAdmin?.name || pdfMetaDirector || 'Tamer YİĞİT';
  const bureauOfficerName = bureauAdmin?.name || pdfMetaBureau || unit?.ownerName || '';
  const qualityCoordName = qualityAdmin?.name || pdfMetaQuality || '';

  const getGroupSupervisorName = (groupIdx: number): string => {
    if (groupIdx < 0) return '';
    const explicitGs = unitAdmins.find(
      (a) => a.adminRole === 'GROUP_SUPERVISOR' && a.assignedGroupIdx === groupIdx
    );
    if (explicitGs?.name) return explicitGs.name;
    if (unit?.groupMembers && unit.groupMembers[groupIdx]) {
      const members = parseGroupMembersList(unit.groupMembers[groupIdx]);
      if (members.length > 0) return members[0];
    }
    return '';
  };

  return {
    institutionTitleLine,
    institutionPetitionTitle,
    directorName,
    bureauOfficerName,
    qualityCoordName,
    getGroupSupervisorName,
  };
}

/**
 * Returns the group indices where the given personnel/admin user is recognized as Grup Sorumlusu (GS):
 * 1) Explicitly assigned GROUP_SUPERVISOR role with assignedGroupIdx in AuthorizedAdminDoc
 * 2) Listed as index 0 (first person = Grup Sorumlusu) in unit.groupMembers[g]
 */
export function getUserSupervisedGroupIndices(
  workerName?: string | null,
  myAdminDoc?: AuthorizedAdminDoc | null,
  unit?: InstitutionUnitDoc | null
): number[] {
  const result = new Set<number>();

  if (myAdminDoc?.adminRole === 'GROUP_SUPERVISOR') {
    if (typeof myAdminDoc.assignedGroupIdx === 'number' && myAdminDoc.assignedGroupIdx >= 0) {
      result.add(myAdminDoc.assignedGroupIdx);
    } else if (unit) {
      for (let i = 0; i < unit.numGroups; i++) result.add(i);
    }
  }

  const cleanWorker = (workerName || '').trim();
  if (cleanWorker && unit?.groupMembers) {
    unit.groupMembers.forEach((rawMembers, gIdx) => {
      const members = parseGroupMembersList(rawMembers);
      if (members.length > 0 && isSamePersonNameTR(members[0], cleanWorker)) {
        result.add(gIdx);
      }
    });
  }

  return Array.from(result);
}

/**
 * Checks if the currently logged-in user is expected to sign/approve a specific leave/swap request
 * at its current workflow stage.
 */
export function canUserSignCurrentStage(params: {
  req: UnitLeaveRequestDoc;
  workerName?: string | null;
  myAdminDoc?: AuthorizedAdminDoc | null;
  isSuperAdmin?: boolean;
  isAuthorizedAdmin?: boolean;
  unit?: InstitutionUnitDoc | null;
}): {
  canSign: boolean;
  canDirectFinalApprove: boolean;
  reasonLabel: string;
} {
  const { req, workerName, myAdminDoc, isSuperAdmin, isAuthorizedAdmin, unit } = params;
  if (!isLeaveRequestPendingStatus(req.status)) {
    return { canSign: false, canDirectFinalApprove: false, reasonLabel: '' };
  }

  const adminRole = myAdminDoc?.adminRole || (isAuthorizedAdmin ? 'ADMIN' : undefined);
  const supervisedGroups = getUserSupervisedGroupIndices(workerName, myAdminDoc, unit);
  const cleanWorker = (workerName || '').trim();

  // Super Admin or general ADMIN can always step-advance or final-approve so workflows never deadlock
  const isFullAdmin = Boolean(isSuperAdmin || (isAuthorizedAdmin && (!adminRole || adminRole === 'ADMIN')));

  if (req.status === 'PENDING_PARTNER') {
    const isPartner = Boolean(
      cleanWorker && req.swapWithPerson && isSamePersonNameTR(cleanWorker, req.swapWithPerson)
    );
    if (isPartner) {
      return {
        canSign: true,
        canDirectFinalApprove: false,
        reasonLabel: 'Nöbet değişimi karşı personel onayınız bekleniyor',
      };
    }
    if (isFullAdmin) {
      return {
        canSign: true,
        canDirectFinalApprove: true,
        reasonLabel: 'Yönetici yetkisiyle karşı personel aşaması ilerletilebilir',
      };
    }
    return { canSign: false, canDirectFinalApprove: false, reasonLabel: '' };
  }

  if (req.status === 'PENDING_GS') {
    const isGsForApplicant = supervisedGroups.includes(req.groupIdx);
    const isGsForPartner =
      typeof req.partnerGroupIdx === 'number' &&
      req.partnerGroupIdx >= 0 &&
      supervisedGroups.includes(req.partnerGroupIdx);
    if (isGsForApplicant || isGsForPartner) {
      return {
        canSign: true,
        canDirectFinalApprove: false,
        reasonLabel: 'Grup Sorumlusu (GS) onayınız bekleniyor',
      };
    }
    if (isFullAdmin || adminRole === 'BUREAU_ADMIN') {
      return {
        canSign: true,
        canDirectFinalApprove: isFullAdmin,
        reasonLabel: 'Yönetici yetkisiyle GS aşaması ilerletilebilir',
      };
    }
    return { canSign: false, canDirectFinalApprove: false, reasonLabel: '' };
  }

  if (req.status === 'PENDING_BUREAU') {
    if (
      isFullAdmin ||
      adminRole === 'BUREAU_ADMIN' ||
      adminRole === 'QUALITY_COORD' ||
      adminRole === 'DIRECTOR'
    ) {
      return {
        canSign: true,
        canDirectFinalApprove: isFullAdmin || adminRole === 'DIRECTOR',
        reasonLabel:
          req.type === 'Nöbet Değişimi'
            ? 'İdari Büro inceleme ve Müdüre iletme onayı bekleniyor'
            : 'Kalite Koordinasyon / İdari Büro onayı bekleniyor',
      };
    }
    return { canSign: false, canDirectFinalApprove: false, reasonLabel: '' };
  }

  if (req.status === 'PENDING_DIRECTOR' || req.status === 'PENDING') {
    if (isFullAdmin || adminRole === 'DIRECTOR') {
      return {
        canSign: true,
        canDirectFinalApprove: true,
        reasonLabel: 'Kurum Müdürü son onayı bekleniyor',
      };
    }
    return { canSign: false, canDirectFinalApprove: false, reasonLabel: '' };
  }

  return { canSign: false, canDirectFinalApprove: false, reasonLabel: '' };
}
