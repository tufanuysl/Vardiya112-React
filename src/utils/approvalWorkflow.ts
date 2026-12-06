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
import { auth } from '../firebase';
import { isSamePersonNameTR, verifyGoogleAccountMatchesPerson } from '../shiftEngine';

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
    id: 'TEST_ADMIN',
    label: 'Test Admini (Sistem Test & Alt Admin Yetkisi)',
    shortLabel: 'Test Admini',
    description:
      'Tüm özellikleri test edebilir ve kendi alt statüsünde Kurum Admini / Grup Sorumlusu ekleyebilir; Ana Yönetici, Müdür, İdari Büro ve Kalite Koord. yetkilerini değiştiremez.',
    badgeClass: 'bg-cyan-500/15 text-cyan-400 border-cyan-500/35',
  },
  {
    id: 'GROUP_SUPERVISOR',
    label: 'Grup Sorumlusu (GS)',
    shortLabel: 'Grup Sorumlusu (GS)',
    description:
      'Yönetici paneline girmez; kendi bireysel personel sayfasından sorumlu olduğu grubun izin ve nöbet değişimi taleplerine GS onayı verir.',
    badgeClass: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/35',
  },
  {
    id: 'ADMIN',
    label: 'Genel Kurum Admini',
    shortLabel: 'Kurum Admini',
    description: 'Tüm çizelge ayarları ve idari onay aşamaları üzerinde yetkili.',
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

export function getGroupLeaderNameForIndex(
  groupIdx: number,
  unit?: InstitutionUnitDoc | null,
  fallbackGroupMembers?: string[] | null,
  fallbackGroupNames?: string[] | null
): string {
  if (groupIdx < 0) return '';
  const unitMembers = parseGroupMembersList(unit?.groupMembers?.[groupIdx]);
  if (unitMembers.length > 0) return unitMembers[0];
  const localMembers = parseGroupMembersList(fallbackGroupMembers?.[groupIdx]);
  if (localMembers.length > 0) return localMembers[0];
  const unitNameList = parseGroupMembersList(unit?.groupNames?.[groupIdx]).filter(
    (n) => !/^\d+\s*\.\s*grup$/i.test(n) && !/^grup\s*\d+$/i.test(n)
  );
  if (unitNameList.length > 0) return unitNameList[0];
  const localNameList = parseGroupMembersList(fallbackGroupNames?.[groupIdx]).filter(
    (n) => !/^\d+\s*\.\s*grup$/i.test(n) && !/^grup\s*\d+$/i.test(n)
  );
  if (localNameList.length > 0) return localNameList[0];
  return '';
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
 * Returns the group indices where the currently authenticated user is genuinely recognized as Grup Sorumlusu (GS):
 * 1) Explicitly assigned GROUP_SUPERVISOR role with assignedGroupIdx in AuthorizedAdminDoc (verified by email)
 * 2) Listed as index 0 (first person = Grup Sorumlusu) in unit.groupMembers[g] or fallbackGroupMembers[g],
 *    AND verified against the logged-in user's Google account (`verifyGoogleAccountMatchesPerson`) or AuthorizedAdminDoc name.
 */
export function getUserSupervisedGroupIndices(
  workerName?: string | null,
  myAdminDoc?: AuthorizedAdminDoc | null,
  unit?: InstitutionUnitDoc | null,
  fallbackGroupMembers?: string[] | null,
  fallbackGroupNames?: string[] | null
): number[] {
  const result = new Set<number>();
  const currentUser = auth.currentUser;
  const numGroups = Math.max(
    unit?.numGroups || 0,
    unit?.groupMembers?.length || 0,
    fallbackGroupMembers?.length || 0,
    4
  );

  if (myAdminDoc?.adminRole === 'GROUP_SUPERVISOR') {
    if (typeof myAdminDoc.assignedGroupIdx === 'number' && myAdminDoc.assignedGroupIdx >= 0) {
      result.add(myAdminDoc.assignedGroupIdx);
    } else {
      for (let i = 0; i < numGroups; i++) result.add(i);
    }
  }

  const candidateIdentities = [
    (workerName || '').trim(),
    (myAdminDoc?.name || '').trim(),
  ].filter(Boolean);

  if (candidateIdentities.length > 0 || currentUser) {
    for (let gIdx = 0; gIdx < numGroups; gIdx++) {
      const unitMembers = parseGroupMembersList(unit?.groupMembers?.[gIdx]);
      const localMembers = parseGroupMembersList(fallbackGroupMembers?.[gIdx]);
      const unitNameList = parseGroupMembersList(unit?.groupNames?.[gIdx]).filter(
        (n) => !/^\d+\s*\.\s*grup$/i.test(n) && !/^grup\s*\d+$/i.test(n)
      );
      const localNameList = parseGroupMembersList(fallbackGroupNames?.[gIdx]).filter(
        (n) => !/^\d+\s*\.\s*grup$/i.test(n) && !/^grup\s*\d+$/i.test(n)
      );

      const primaryLists = [unitMembers, localMembers, unitNameList, localNameList].filter(
        (arr) => arr.length > 0
      );

      for (const list of primaryLists) {
        const gsLeader = list[0];
        if (!gsLeader) continue;

        const nameMatched = candidateIdentities.some((ident) =>
          isSamePersonNameTR(gsLeader, ident)
        );
        const adminDocMatched = Boolean(
          myAdminDoc?.name && isSamePersonNameTR(gsLeader, myAdminDoc.name)
        );
        const googleMatched = Boolean(
          currentUser && verifyGoogleAccountMatchesPerson(gsLeader, currentUser).matched
        );

        // Require real Google account match (or explicit AuthorizedAdminDoc match) when signed in
        if (currentUser) {
          if ((nameMatched && googleMatched) || adminDocMatched || googleMatched) {
            result.add(gIdx);
            break;
          }
        } else if (nameMatched) {
          result.add(gIdx);
          break;
        }
      }
    }
  }

  return Array.from(result);
}

/**
 * Checks if the currently logged-in user is authorized to sign/approve a specific leave/swap request
 * at its current workflow stage from their own verified account.
 *
 * STRICT RULES:
 * 1) Anti-Self-Approval: Nobody can EVER approve their own leave or swap request at any stage.
 * 2) Real-Account Partner Approval: `PENDING_PARTNER` can ONLY be approved by the swap partner's own account.
 * 3) Real-Account GS Approval: `PENDING_GS` can ONLY be approved by the Grup Sorumlusu (GS) from their own account
 *    (or another group's GS if the applicant themselves is the GS of `req.groupIdx`).
 * 4) Bureau Stage (`PENDING_BUREAU`): Approved by İdari Büro / Kalite Koordinasyon / Admin (who is not the applicant)
 *    and forwarded to Kurum Müdürü (`PENDING_DIRECTOR`).
 * 5) Director Stage (`PENDING_DIRECTOR`): Final approval given by Kurum Müdürü / Admin (who is not the applicant).
 */
export function canUserSignCurrentStage(params: {
  req: UnitLeaveRequestDoc;
  workerName?: string | null;
  myAdminDoc?: AuthorizedAdminDoc | null;
  isSuperAdmin?: boolean;
  isAuthorizedAdmin?: boolean;
  unit?: InstitutionUnitDoc | null;
  fallbackGroupMembers?: string[] | null;
  fallbackGroupNames?: string[] | null;
}): {
  canSign: boolean;
  canDirectFinalApprove: boolean;
  isSelfBlocked?: boolean;
  waitingForLabel?: string;
  reasonLabel: string;
  personalActionRole?: 'PARTNER' | 'GS' | 'ADMIN';
  personalNextStatus?: LeaveRequestStatus;
  personalApprovalKey?: keyof LeaveRequestApprovalsMap;
  personalButtonLabel?: string;
} {
  const {
    req,
    workerName,
    myAdminDoc,
    isSuperAdmin,
    isAuthorizedAdmin,
    unit,
    fallbackGroupMembers,
    fallbackGroupNames,
  } = params;
  if (!isLeaveRequestPendingStatus(req.status)) {
    return { canSign: false, canDirectFinalApprove: false, reasonLabel: '' };
  }

  const currentUser = auth.currentUser;
  const cleanWorker = (workerName || '').trim();

  // 1. STRICT ANTI-SELF-APPROVAL CHECK
  const isUidSelf = Boolean(
    currentUser?.uid && req.requesterUid && currentUser.uid === req.requesterUid
  );
  const isWorkerNameSelf = Boolean(cleanWorker && isSamePersonNameTR(cleanWorker, req.personName));
  const isAdminNameSelf = Boolean(
    myAdminDoc?.name && isSamePersonNameTR(myAdminDoc.name, req.personName)
  );
  const isGoogleAccountSelf = Boolean(
    currentUser && verifyGoogleAccountMatchesPerson(req.personName, currentUser).matched
  );
  const isApplicantSelf =
    isUidSelf || isWorkerNameSelf || isAdminNameSelf || isGoogleAccountSelf;

  if (isApplicantSelf) {
    return {
      canSign: false,
      canDirectFinalApprove: false,
      isSelfBlocked: true,
      waitingForLabel: '⛔ Kendi Talebinizi Onaylayamazsınız',
      reasonLabel:
        'Güvenlik kuralı gereği personel veya yönetici kendi oluşturduğu izin/nöbet değişimi talebini onaylayamaz.',
    };
  }

  const adminRole = myAdminDoc?.adminRole || (isAuthorizedAdmin ? 'ADMIN' : undefined);
  const supervisedGroups = getUserSupervisedGroupIndices(
    workerName,
    myAdminDoc,
    unit,
    fallbackGroupMembers,
    fallbackGroupNames
  );

  const isFullAdmin = Boolean(
    isSuperAdmin ||
      (isAuthorizedAdmin && (!adminRole || adminRole === 'ADMIN' || adminRole === 'TEST_ADMIN'))
  );

  const isGsForApplicant = supervisedGroups.includes(req.groupIdx);
  const isGsForPartner =
    typeof req.partnerGroupIdx === 'number' &&
    req.partnerGroupIdx >= 0 &&
    supervisedGroups.includes(req.partnerGroupIdx);
  const isGsForThisRequest = isGsForApplicant || isGsForPartner;

  const applicantGroupLeader = getGroupLeaderNameForIndex(
    req.groupIdx,
    unit,
    fallbackGroupMembers,
    fallbackGroupNames
  );
  const isApplicantThemselvesGs = Boolean(
    applicantGroupLeader && isSamePersonNameTR(applicantGroupLeader, req.personName)
  );

  // 2. STAGE 1: PENDING_PARTNER (Strictly the Swap Partner's own account)
  if (req.status === 'PENDING_PARTNER') {
    const partnerName = (req.swapWithPerson || '').trim();
    const isPartnerNameMatch = Boolean(
      partnerName &&
        ((cleanWorker && isSamePersonNameTR(cleanWorker, partnerName)) ||
          (myAdminDoc?.name && isSamePersonNameTR(myAdminDoc.name, partnerName)))
    );
    const isPartnerGoogleMatch = Boolean(
      partnerName && currentUser && verifyGoogleAccountMatchesPerson(partnerName, currentUser).matched
    );
    const isVerifiedPartner = Boolean(
      partnerName && (isPartnerGoogleMatch || (!currentUser && isPartnerNameMatch))
    );

    if (isVerifiedPartner) {
      return {
        canSign: true,
        canDirectFinalApprove: false,
        reasonLabel: 'Nöbet değişimi karşı personel onayınız bekleniyor (Kişisel Hesabınız)',
        personalActionRole: 'PARTNER',
        personalNextStatus: 'PENDING_GS',
        personalApprovalKey: 'partner',
        personalButtonLabel: "Karşı Personel Olarak Onayla (GS'ye İlet)",
      };
    }

    return {
      canSign: false,
      canDirectFinalApprove: false,
      waitingForLabel: `Karşı Personel (${partnerName || 'Partner'}) Kendi Hesabından Onaylamalı`,
      reasonLabel: `Bu aşama yalnızca nöbet değişimi yapılacak karşı personel (${partnerName || 'Partner'}) tarafından kendi kişisel hesabıyla onaylanabilir.`,
    };
  }

  // 3. STAGE 2: PENDING_GS (Strictly the Grup Sorumlusu's own account)
  if (req.status === 'PENDING_GS') {
    const canActAsGs =
      isGsForThisRequest || (isApplicantThemselvesGs && supervisedGroups.length > 0);

    if (canActAsGs) {
      return {
        canSign: true,
        canDirectFinalApprove: false,
        reasonLabel: 'Grup Sorumlusu (GS) onayınız bekleniyor (Kişisel GS Hesabınız)',
        personalActionRole: 'GS',
        personalNextStatus: 'PENDING_BUREAU',
        personalApprovalKey: 'gs',
        personalButtonLabel:
          req.type === 'Nöbet Değişimi'
            ? 'GS Olarak Onayla (İdari Büroya İlet)'
            : 'GS Olarak Onayla (Kalite / Büroya İlet)',
      };
    }

    // Edge-case fallback ONLY if the applicant IS the Group Supervisor and there is no other GS in the unit
    const numGroups = Math.max(unit?.numGroups || 0, unit?.groupMembers?.length || 0, 1);
    let hasAnotherDistinctGs = false;
    for (let g = 0; g < numGroups; g++) {
      const leader = getGroupLeaderNameForIndex(g, unit, fallbackGroupMembers, fallbackGroupNames);
      if (leader && !isSamePersonNameTR(leader, req.personName)) {
        hasAnotherDistinctGs = true;
        break;
      }
    }

    if (isApplicantThemselvesGs && !hasAnotherDistinctGs && (isFullAdmin || adminRole === 'BUREAU_ADMIN')) {
      return {
        canSign: true,
        canDirectFinalApprove: false,
        reasonLabel: 'Talep sahibi tek Grup Sorumlusu olduğu için İdari Büro aşamaya devam edebilir',
        personalActionRole: 'GS',
        personalNextStatus: 'PENDING_BUREAU',
        personalApprovalKey: 'gs',
        personalButtonLabel:
          req.type === 'Nöbet Değişimi'
            ? 'GS Aşamasını Onayla (İdari Büroya İlet)'
            : 'GS Aşamasını Onayla (Kalite / Büroya İlet)',
      };
    }

    const expectedGsLabel =
      applicantGroupLeader && !isApplicantThemselvesGs
        ? `${req.groupIdx + 1}. Grup Sorumlusu (${applicantGroupLeader})`
        : isApplicantThemselvesGs
        ? 'Diğer Grup Sorumlusu (GS)'
        : `${req.groupIdx + 1}. Grup Sorumlusu (GS)`;

    return {
      canSign: false,
      canDirectFinalApprove: false,
      waitingForLabel: `${expectedGsLabel} Kendi Hesabından Onaylamalı`,
      reasonLabel: `GS onayı yalnızca ${expectedGsLabel} tarafından bizzat kendi hesabıyla yapılabilir.`,
    };
  }

  // 4. STAGE 3: PENDING_BUREAU (İdari Büro / Kalite Koordinasyon)
  if (req.status === 'PENDING_BUREAU') {
    if (
      isFullAdmin ||
      adminRole === 'BUREAU_ADMIN' ||
      adminRole === 'QUALITY_COORD'
    ) {
      return {
        canSign: true,
        canDirectFinalApprove: false,
        reasonLabel:
          req.type === 'Nöbet Değişimi'
            ? 'İdari Büro inceleme ve Müdüre iletme onayı bekleniyor'
            : 'Kalite Koordinasyon / İdari Büro onayı bekleniyor',
        personalActionRole: 'ADMIN',
        personalNextStatus: 'PENDING_DIRECTOR',
        personalApprovalKey: req.type === 'Nöbet Değişimi' ? 'bureau' : 'quality',
        personalButtonLabel: 'Uygun Gör ve Müdüre İlet',
      };
    }
    return {
      canSign: false,
      canDirectFinalApprove: false,
      waitingForLabel:
        req.type === 'Nöbet Değişimi'
          ? 'İdari Büro Sorumlusu Onayı Bekleniyor'
          : 'Kalite Koordinasyon / İdari Büro Onayı Bekleniyor',
      reasonLabel:
        req.type === 'Nöbet Değişimi'
          ? 'Bu aşama İdari Büro Sorumlusu tarafından onaylanıp Kurum Müdürüne iletilmelidir.'
          : 'Bu aşama Kalite Koordinasyon veya İdari Büro Sorumlusu tarafından onaylanıp Kurum Müdürüne iletilmelidir.',
    };
  }

  // 5. STAGE 4: PENDING_DIRECTOR or legacy PENDING
  if (req.status === 'PENDING_DIRECTOR' || req.status === 'PENDING') {
    if (req.status === 'PENDING' && isGsForThisRequest && !req.approvals?.gs?.approved) {
      return {
        canSign: true,
        canDirectFinalApprove: false,
        reasonLabel: 'Grup Sorumlusu (GS) onayınız bekleniyor',
        personalActionRole: 'GS',
        personalNextStatus: 'PENDING_BUREAU',
        personalApprovalKey: 'gs',
        personalButtonLabel: 'GS Olarak Onayla (İdari Büroya İlet)',
      };
    }
    if (isFullAdmin || adminRole === 'DIRECTOR') {
      return {
        canSign: true,
        canDirectFinalApprove: true,
        reasonLabel: 'Kurum Müdürü son onayı bekleniyor',
        personalActionRole: 'ADMIN',
        personalNextStatus: 'APPROVED',
        personalApprovalKey: 'director',
        personalButtonLabel: 'Son Onayı Ver ve Çizelgeye İşle',
      };
    }
    return {
      canSign: false,
      canDirectFinalApprove: false,
      waitingForLabel: 'Kurum Müdürü Son Onayı Bekleniyor',
      reasonLabel: 'Bu aşama yalnızca Kurum Müdürü tarafından onaylanarak çizelgeye işlenebilir.',
    };
  }

  return { canSign: false, canDirectFinalApprove: false, reasonLabel: '' };
}

