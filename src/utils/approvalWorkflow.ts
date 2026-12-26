import { gsSlotGroup, needsPartnerGs, openGsSlots, signedOutsideGsStage, type GsSlot } from './swapSupervisors';
import { buildPersonLockKey, resolveSlotPersonnelList } from './rosterIdentity';
import { directStage, directlyApproved } from './directApproval';
import { inboxGroups } from './personalInboxPolicy';
import {
  AdminAuthorityRole,
  AdminPermissionKey,
  AuthorizedAdminDoc,
  FormApprovalStamp,
  InstitutionUnitDoc,
  LeaveRequestApprovalsMap,
  LeaveRequestStatus,
  UnitLeaveRequestDoc,
  UnitTableMetaDoc,
} from '../types';
import { auth } from '../firebase';
import {
  isPersonBasedInstitutionUnit,
  isSecurityInstitutionUnit,
  isSamePersonNameTR,
  verifyGoogleAccountMatchesPerson,
} from '../shiftEngine';
import {
  hasAdminPermission,
  isSuperAdminEmail,
  normalizeAuthorizedAdminDoc,
  PermissibleAuthUser,
  ROOT_SUPER_ADMIN_EMAIL,
  UnitScopeReference,
  isVerifiedSuperAdminUser,
} from './adminPermissions';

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
    label: 'Kurum Müdürü (Tüm Kurumlar · Son Onay)',
    shortLabel: 'Kurum Müdürü',
    description:
      'Tüm kurumlarda tam operasyonel yetkiye ve son onay mercii yetkisine sahiptir; yazılım güncelleme ve sistem ayarlarına müdahale edemez.',
    badgeClass: 'bg-amber-500/15 text-amber-500 border-amber-500/35',
  },
  {
    id: 'BUREAU_ADMIN',
    label: 'Kurum İdari Büro Sorumlusu',
    shortLabel: 'Kurum İdari Büro Sorumlusu',
    description: 'Kurumun idari işlemlerini yürütür ve talepleri müdür onayına iletir.',
    badgeClass: 'bg-sky-500/15 text-sky-400 border-sky-500/35',
  },
  {
    id: 'QUALITY_COORD',
    label: 'Kalite Koordinatörü',
    shortLabel: 'Kalite Koordinatörü',
    description: 'Kurum İdari Büro Sorumlusu ile aynı görevleri yürütür.',
    badgeClass: 'bg-violet-500/15 text-violet-400 border-violet-500/35',
  },
  {
    id: 'UNIT_SUPERVISOR',
    label: 'Birim Sorumlusu',
    shortLabel: 'Birim Sorumlusu',
    description: 'Grup sorumlusu onaylarını verir ve vardiya çizelgesini düzenler.',
    badgeClass: 'bg-teal-500/15 text-teal-400 border-teal-500/35',
  },
  {
    id: 'TEST_ADMIN',
    label: 'Test Yöneticisi',
    shortLabel: 'Test Yöneticisi',
    description: 'Atandığı kapsamda test ve alt yönetici işlemleri yapar. Süper yönetici ve müdür onayı yetkisi yoktur.',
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
];

export function getAdminRoleMeta(role?: AdminAuthorityRole | null): AdminRoleOption {
  return (
    ADMIN_ROLE_OPTIONS.find((item) => item.id === role) ||
    { id: 'ADMIN', label: 'Eski kayıt • Rol seçin', shortLabel: 'Rol seçin', description: 'Mevcut izinleri kontrol ederek bir görev seçin.', badgeClass: '' }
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
          ? '2. Aşama: Grup Sorumlusu (GS) Onayı Bekliyor'
          : '1. Aşama: Grup Sorumlusu (GS) Onayı Bekliyor',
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
  status: 'skipped' | 'done' | 'current' | 'upcoming' | 'rejected';
  stamp?: FormApprovalStamp;
}

export function getWorkflowStepsForRequest(
  req: UnitLeaveRequestDoc,
  unit?: InstitutionUnitDoc | null
): WorkflowStepItem[] {
  const isSwap = req.type === 'Nöbet Değişimi';
  const approvals = req.approvals || {};
  const st = req.status;

  if (isSwap && req.swapWithPerson?.trim()) {
    // Requests decided before both signatures were required keep their single supervisor step.
    const twoGs =
      needsPartnerGs(req, unit) &&
      (Boolean(approvals.partnerGs) || ['PENDING_PARTNER', 'PENDING_GS', 'REJECTED'].includes(st));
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
        label: twoGs ? `${req.groupIdx + 1}. Grup Sorumlusu (GS)` : 'Grup Sorumlusu (GS)',
        shortLabel: twoGs ? `${req.groupIdx + 1}. Grup GS` : 'GS Onayı',
      },
      ...(twoGs
        ? [
            {
              key: 'partnerGs' as const,
              stageStatus: 'PENDING_GS' as const,
              label: `${req.partnerGroupIdx! + 1}. Grup Sorumlusu (GS)`,
              shortLabel: `${req.partnerGroupIdx! + 1}. Grup GS`,
            },
          ]
        : []),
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
      PENDING_BUREAU: order.length - 2,
      PENDING_DIRECTOR: order.length - 1,
      APPROVED: order.length,
      PENDING: order.length - 2,
    };
    const refusedIdx = order.findIndex((item) => approvals[item.key]?.approved === false);
    // A rejected request stopped at its first unapproved stage.
    const activeIdx =
      st === 'REJECTED'
        ? refusedIdx >= 0
          ? refusedIdx
          : order.findIndex((item) => !approvals[item.key]?.approved)
        : stageIdxMap[st] ?? 0;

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
      if (directlyApproved(req) && !stamp?.approved && ['gs','partnerGs','quality','bureau'].includes(item.key)) {
        return { ...item, status: 'skipped' as const };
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
      if (idx === activeIdx || (st === 'PENDING_GS' && item.stageStatus === 'PENDING_GS')) {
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
  const stampFor = (key: keyof LeaveRequestApprovalsMap) =>
    key === 'quality' ? approvals.quality || approvals.bureau : approvals[key];
  const activeIdx =
    st === 'REJECTED'
      ? order.findIndex((item) => !stampFor(item.key)?.approved)
      : stageIdxMap[st] ?? 0;

  return order.map((item, idx) => {
    const stamp = stampFor(item.key);
    if (directlyApproved(req) && !stamp?.approved && ['gs','quality','bureau'].includes(item.key)) {
      return { ...item, status: 'skipped' as const };
    }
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

/** Yöneticinin bir birimde en son yazdığı dilekçe unvanı bu telefonda bu adla saklanır. */
export const ENTRY_TITLE_KEY = 'vardiya112_entry_title_';

/** Dilekçede kişi kendi unvanını yazmadıysa kullanılan unvan. */
export const defaultApplicantTitle = (unit?: Pick<InstitutionUnitDoc, 'institutionType'> | null): string =>
  isSecurityInstitutionUnit(unit) ? 'Güvenlik Personeli' : isPersonBasedInstitutionUnit(unit) ? 'Teknik Personel' : 'Çağrı Karşılama Personeli';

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
  if (isPersonBasedInstitutionUnit(unit)) {
    return (unit?.unitSupervisorName || '').trim();
  }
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
      : `${unitNameUpper.startsWith(`${cityUpper} `) ? '' : `${cityUpper} `}${unitNameUpper || '112 ACİL ÇAĞRI MERKEZİ'} MÜDÜRLÜĞÜ`;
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

  const directorName = directorAdmin?.name || pdfMetaDirector || '';
  const bureauOfficerName = bureauAdmin?.name || pdfMetaBureau || unit?.ownerName || '';
  const qualityCoordName = qualityAdmin?.name || pdfMetaQuality || '';

  const getGroupSupervisorName = (groupIdx: number): string => {
    if (groupIdx < 0) return '';
    if (isPersonBasedInstitutionUnit(unit)) {
      const explicitUnitSup = (unit?.unitSupervisorName || '').trim();
      if (explicitUnitSup) return explicitUnitSup;
      const adminUnitSup = unitAdmins.find(
        (a) => a.adminRole === 'UNIT_SUPERVISOR' || a.adminRole === 'GROUP_SUPERVISOR'
      );
      return (adminUnitSup?.name || '').trim();
    }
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

export function findPersonGroupIndicesInRoster(
  personName?: string | null,
  unit?: InstitutionUnitDoc | null,
  fallbackGroupMembers?: string[] | null,
  fallbackGroupNames?: string[] | null
): number[] {
  const clean = (personName || '').trim();
  if (!clean) return [];
  // A stale local roster must never add an earlier group to a live unit.
  const members = unit ? unit.groupMembers : fallbackGroupMembers;
  const names = unit ? unit.groupNames : fallbackGroupNames;
  const count = unit?.numGroups ?? Math.max(members?.length ?? 0, names?.length ?? 0);
  const key = buildPersonLockKey(clean);
  if (!key) return [];
  const matches: number[] = [];
  for (let idx = 0; idx < count; idx++) {
    const people = resolveSlotPersonnelList(names?.[idx], members?.[idx]);
    if (people.some(person => buildPersonLockKey(person) === key)) matches.push(idx);
  }
  return matches;
}

/**
 * Returns the group indices where the currently authenticated user is genuinely recognized as Grup Sorumlusu (GS):
 * 1) Explicitly authorized via the central permission engine (`leave.approve_gs`) on a GROUP_ADMIN assignment for `unit`
 * 2) Listed as index 0 (first person = Grup Sorumlusu) in unit.groupMembers[g] or fallbackGroupMembers[g],
 *    matched by active personnel identity (`workerName`), AuthorizedAdminDoc name, or Google account.
 */
export function getUserSupervisedGroupIndices(
  workerName?: string | null,
  myAdminDoc?: AuthorizedAdminDoc | null,
  unit?: InstitutionUnitDoc | null,
  fallbackGroupMembers?: string[] | null,
  fallbackGroupNames?: string[] | null,
  options?: {
    authUser?: PermissibleAuthUser | null;
    activeAssignmentId?: string | null;
    knownUnits?: readonly UnitScopeReference[];
  }
): number[] {
  const result = new Set<number>();
  const currentUser = auth.currentUser;
  const effectiveUser: PermissibleAuthUser | null =
    options?.authUser !== undefined
      ? options.authUser
      : currentUser
      ? currentUser
      : myAdminDoc?.email
      ? {
          uid: myAdminDoc.uid || 'admin-doc-context',
          email: myAdminDoc.email,
          emailVerified: true,
        }
      : null;

  const cleanWorker = (workerName || '').trim();
  const numGroups = Math.max(
    unit?.numGroups || 0,
    unit?.groupMembers?.length || 0,
    fallbackGroupMembers?.length || 0,
    4
  );

  const isVerifiedAdminDocOwner = Boolean(
    myAdminDoc?.email &&
      effectiveUser?.email &&
      effectiveUser.emailVerified !== false &&
      myAdminDoc.email.trim().toLowerCase() === effectiveUser.email.trim().toLowerCase() &&
      (!myAdminDoc.uid || !effectiveUser.uid || myAdminDoc.uid.trim() === effectiveUser.uid.trim())
  );

  const isEvaluatingAdminDocIdentity =
    !cleanWorker ||
    isVerifiedAdminDocOwner ||
    Boolean(myAdminDoc?.name && isSamePersonNameTR(cleanWorker, myAdminDoc.name));

  let hasExplicitGroupAdminAssignmentForUnit = false;

  if (isEvaluatingAdminDocIdentity && myAdminDoc) {
    const effectiveKnownUnits: readonly UnitScopeReference[] =
      unit && unit.id && unit.city
        ? [
            ...(options?.knownUnits || []),
            {
              id: unit.id,
              city: unit.city,
              unitCode: unit.unitCode,
              institutionType: unit.institutionType,
              numGroups: unit.numGroups,
            },
          ]
        : options?.knownUnits || [];

    const normalized = normalizeAuthorizedAdminDoc(myAdminDoc, effectiveKnownUnits);
    const groupAdminAssignments = normalized.effectiveAssignments.filter(
      (a) => a.tier === 'GROUP_ADMIN'
    );

    if (unit) {
      for (const assign of groupAdminAssignments) {
        const sameUnitId =
          assign.unitId && unit.id && assign.unitId.toLowerCase() === unit.id.toLowerCase();
        const sameUnitCode =
          assign.unitCode &&
          unit.unitCode &&
          assign.unitCode.toUpperCase() === unit.unitCode.toUpperCase();
        if (sameUnitId || sameUnitCode) {
          hasExplicitGroupAdminAssignmentForUnit = true;
        }
      }

      for (let gIdx = 0; gIdx < numGroups; gIdx++) {
        const hasGsPermOnGroup = hasAdminPermission({
          user: effectiveUser,
          adminDoc: myAdminDoc,
          permission: 'leave.approve_gs',
          targetUnit: unit,
          targetGroupIdx: gIdx,
          activeAssignmentId: options?.activeAssignmentId ?? null,
          knownUnits: effectiveKnownUnits,
        });
        if (hasGsPermOnGroup) {
          result.add(gIdx);
        }
      }

      if (isPersonBasedInstitutionUnit(unit) && result.size > 0) {
        const unitGroupCount = Math.max(unit.numGroups || 0, unit.groupMembers?.length || 0, 1);
        for (let gIdx = 0; gIdx < unitGroupCount; gIdx++) {
          result.add(gIdx);
        }
      }
    } else if (groupAdminAssignments.length > 0) {
      hasExplicitGroupAdminAssignmentForUnit = true;
      for (const assign of groupAdminAssignments) {
        if (
          assign.permissions.includes('leave.approve_gs') &&
          typeof assign.groupIdx === 'number' &&
          assign.groupIdx >= 0 &&
          assign.groupIdx < numGroups
        ) {
          result.add(assign.groupIdx);
        }
      }
    }
  }

  if (isPersonBasedInstitutionUnit(unit) && unit?.unitSupervisorName?.trim()) {
    const designatedSup = unit.unitSupervisorName.trim();
    const matchesByWorker = Boolean(cleanWorker && isSamePersonNameTR(cleanWorker, designatedSup));
    const matchesByAccount = Boolean(
      !cleanWorker &&
        effectiveUser &&
        verifyGoogleAccountMatchesPerson(designatedSup, effectiveUser as any).matched
    );
    if (matchesByWorker || matchesByAccount) {
      const unitGroupCount = Math.max(unit.numGroups || 0, unit.groupMembers?.length || 0, 1);
      for (let gIdx = 0; gIdx < unitGroupCount; gIdx++) {
        result.add(gIdx);
      }
    }
  }

  return Array.from(result);
}

/**
 * Checks if the currently logged-in user is authorized to sign/approve a specific leave/swap request
 * at its current workflow stage from their own verified account, central permission engine resolution, and active portal mode.
 *
 * STRICT RULES:
 * 1) Double-Approval & Terminal Status Protection:
 *    - Already APPROVED or REJECTED requests cannot be signed again.
 *    - Any stage whose approval stamp in `req.approvals` already has `approved: true` cannot be signed a second time.
 * 2) Anti-Self-Approval: Nobody can EVER approve their own leave or swap request at any stage.
 * 3) Central Permission Engine Integration & Strict Portal Isolation:
 *    - `PENDING_PARTNER`: Only the verified swap partner on their personal page (`!isAdminPortal`).
 *    - `PENDING_GS`: Authorized admin with `leave.approve_gs` for the target unit & group OR verified roster Grup Sorumlusu (GS) for that group on the personal/GS page (`!isAdminPortal`). A `GROUP_ADMIN` can ONLY approve requests for their own assigned group (`groupIdx`).
 *    - `PENDING_BUREAU`: Strictly in Admin Portal (`isAdminPortal === true`) AND requires `leave.approve_bureau` (or `SUPER_ADMIN`) on the target unit.
 *    - `PENDING_DIRECTOR`: Strictly in Admin Portal (`isAdminPortal === true`) AND strictly requires `leave.approve_director` (or `SUPER_ADMIN`) on the target unit. `PROVINCE_ADMIN` never receives `leave.approve_director` automatically unless explicitly granted.
 */
export function canUserSignCurrentStage(params: {
  req: UnitLeaveRequestDoc;
  workerName?: string | null;
  myAdminDoc?: AuthorizedAdminDoc | null;
  isSuperAdmin?: boolean;
  isAuthorizedAdmin?: boolean;
  isAdminPortal?: boolean;
  unit?: InstitutionUnitDoc | null;
  fallbackGroupMembers?: string[] | null;
  fallbackGroupNames?: string[] | null;
  authUser?: PermissibleAuthUser | null;
  activeAssignmentId?: string | null;
  knownUnits?: readonly UnitScopeReference[];
  /** Known assignments, used to tell who can sign as the group's supervisor. */
  authorizedAdmins?: readonly AuthorizedAdminDoc[];
}): {
  canSign: boolean;
  canAdvanceCurrentStage?: boolean;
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
    isAdminPortal = false,
    unit,
    fallbackGroupMembers,
    fallbackGroupNames,
    authUser,
    activeAssignmentId,
    knownUnits,
    authorizedAdmins = [],
  } = params;

  // 0. TERMINAL STATUS PROTECTION
  if (!isLeaveRequestPendingStatus(req.status)) {
    return {
      canSign: false,
      canDirectFinalApprove: false,
      reasonLabel:
        req.status === 'APPROVED' || req.status === 'REJECTED'
          ? 'Bu talep zaten sonuçlandırılmış (Onaylandı veya Reddedildi).'
          : '',
    };
  }

  const currentUser = auth.currentUser;
  const cleanWorker = (workerName || '').trim();

  const effectiveAuthUser: PermissibleAuthUser | null =
    authUser !== undefined
      ? authUser
      : currentUser
      ? currentUser
      : isSuperAdmin === true
      ? {
          uid: 'super-admin-context',
          email: ROOT_SUPER_ADMIN_EMAIL,
          emailVerified: true,
        }
      : myAdminDoc?.email && isAuthorizedAdmin !== false
      ? {
          uid: myAdminDoc.uid || 'admin-doc-context',
          email: myAdminDoc.email,
          emailVerified: true,
        }
      : null;

  // 1. STRICT ANTI-SELF-APPROVAL & INDEPENDENT REVIEWER CHECK
  const isWorkerNameSelf = Boolean(cleanWorker && isSamePersonNameTR(cleanWorker, req.personName));
  const isUidRequesterSelf = Boolean(
    effectiveAuthUser?.uid && req.requesterUid && effectiveAuthUser.uid === req.requesterUid
  );
  const isUnidentifiedAccountSelf =
    !cleanWorker &&
    Boolean(
      (myAdminDoc?.name && isSamePersonNameTR(myAdminDoc.name, req.personName)) ||
        (currentUser && verifyGoogleAccountMatchesPerson(req.personName, currentUser).matched)
    );
  // The Super Admin files requests on behalf of staff and must still be able to finish them.
  // Only a request the Super Admin is personally a party to stays blocked.
  const superMayReview = Boolean(
    isAdminPortal &&
      isSuperAdmin &&
      cleanWorker &&
      isVerifiedSuperAdminUser(effectiveAuthUser) &&
      !isSamePersonNameTR(cleanWorker, req.swapWithPerson || '')
  );
  const isApplicantSelf =
    isWorkerNameSelf || isUnidentifiedAccountSelf || (isUidRequesterSelf && !superMayReview);

  if (isApplicantSelf) {
    return {
      canSign: false,
      canDirectFinalApprove: false,
      isSelfBlocked: true,
      waitingForLabel: '⛔ Kendi Talebinizi Onaylayamazsınız',
      reasonLabel:
        'Güvenlik kuralı gereği personel veya yönetici kendi oluşturduğu izin/nöbet değişimi talebini onaylayamaz veya reddedemez.',
    };
  }

  const hasAlreadySignedAnyStage = Boolean(
    effectiveAuthUser?.uid && signedOutsideGsStage(req, effectiveAuthUser.uid)
  );
  if (hasAlreadySignedAnyStage && !superMayReview) {
    return {
      canSign: false,
      canDirectFinalApprove: false,
      isSelfBlocked: true,
      waitingForLabel: '⛔ Bu Talebi Daha Önce İmzaladınız',
      reasonLabel:
        'Bağımsız onay kuralı gereği aynı talepte birden fazla aşamayı onaylayamaz veya reddedemezsiniz.',
    };
  }

  // 1b. DOUBLE-APPROVAL PROTECTION
  if (req.status === 'PENDING_PARTNER' && req.approvals?.partner?.approved === true) {
    return {
      canSign: false,
      canDirectFinalApprove: false,
      waitingForLabel: 'Karşı Personel Onayı Tamamlandı',
      reasonLabel: 'Bu aşama daha önce onaylanmış; aynı aşama iki kez onaylanamaz.',
    };
  }
  if (req.status === 'PENDING_GS' && openGsSlots(req, unit).length === 0) {
    return {
      canSign: false,
      canDirectFinalApprove: false,
      waitingForLabel: 'GS Onayı Tamamlandı',
      reasonLabel: 'Grup Sorumlusu (GS) aşaması daha önce onaylanmış; aynı aşama iki kez onaylanamaz.',
    };
  }
  if (
    req.status === 'PENDING_BUREAU' &&
    (req.approvals?.bureau?.approved === true || req.approvals?.quality?.approved === true)
  ) {
    return {
      canSign: false,
      canDirectFinalApprove: false,
      waitingForLabel: 'Büro / Kalite Onayı Tamamlandı',
      reasonLabel:
        'Kalite Koordinasyon / İdari Büro aşaması daha önce onaylanmış; aynı aşama iki kez onaylanamaz.',
    };
  }
  if (req.status === 'PENDING_DIRECTOR' && req.approvals?.director?.approved === true) {
    return {
      canSign: false,
      canDirectFinalApprove: false,
      waitingForLabel: 'Kurum Müdürü Son Onayı Tamamlandı',
      reasonLabel: 'Kurum Müdürü son onayı daha önce verilmiş; aynı aşama iki kez onaylanamaz.',
    };
  }

  const effectiveTargetUnit: Partial<InstitutionUnitDoc> | null =
    unit || (req.unitId ? { id: req.unitId } : null);

  const checkStagePermission = (
    permission: AdminPermissionKey,
    targetGroupIdx?: number | null
  ): boolean => {
    if (isAuthorizedAdmin === false && !isSuperAdmin) {
      return false;
    }
    if (effectiveTargetUnit) {
      return hasAdminPermission({
        user: effectiveAuthUser,
        adminDoc: myAdminDoc,
        isSuperAdmin,
        userEmail: effectiveAuthUser?.email ?? myAdminDoc?.email ?? null,
        permission,
        targetUnit: effectiveTargetUnit,
        targetGroupIdx: targetGroupIdx ?? null,
        activeAssignmentId: activeAssignmentId ?? null,
        knownUnits,
      });
    }
    // Fallback only when no unit or req.unitId is provided
    if (isSuperAdmin && (!effectiveAuthUser?.email || isSuperAdminEmail(effectiveAuthUser.email))) {
      return true;
    }
    const normalized = normalizeAuthorizedAdminDoc(myAdminDoc, knownUnits);
    if (!normalized.isValidRecord || normalized.needsReview) {
      return false;
    }
    return normalized.effectiveAssignments.some(
      (a) =>
        a.permissions.includes(permission) &&
        (a.tier !== 'GROUP_ADMIN' ||
          (typeof targetGroupIdx === 'number' && a.groupIdx === targetGroupIdx))
    );
  };

  const supervisedGroups = getUserSupervisedGroupIndices(
    workerName,
    myAdminDoc,
    unit,
    fallbackGroupMembers,
    fallbackGroupNames,
    {
      authUser: effectiveAuthUser,
      activeAssignmentId,
      knownUnits,
    }
  );

  // Central Permission Engine stage capabilities (ONLY active when logged into the Admin / Müdür Portal `isAdminPortal === true`)
  const canSignBureauStageInAdminPortal = Boolean(
    isAdminPortal && checkStagePermission('leave.approve_bureau')
  );

  // STRICT DIRECTOR GATE: Only an admin with explicit `leave.approve_director` on the target unit (or verified SUPER_ADMIN) logged into the Admin Portal can give final approval!
  const canSignDirectorStageInAdminPortal = Boolean(
    isAdminPortal && checkStagePermission('leave.approve_director')
  );

  const applicantRosterGroups = findPersonGroupIndicesInRoster(
    req.personName,
    unit,
    fallbackGroupMembers,
    fallbackGroupNames
  );
  const partnerRosterGroups = req.swapWithPerson
    ? findPersonGroupIndicesInRoster(
        req.swapWithPerson,
        unit,
        fallbackGroupMembers,
        fallbackGroupNames
      )
    : [];

  const effectiveApplicantGroupIdx =
    applicantRosterGroups.length > 0 ? applicantRosterGroups[0] : req.groupIdx;

  const hasEngineGsForApplicant =
    checkStagePermission('leave.approve_gs', effectiveApplicantGroupIdx) ||
    (req.groupIdx !== effectiveApplicantGroupIdx &&
      checkStagePermission('leave.approve_gs', req.groupIdx));

  const isPersonBasedUnit = isPersonBasedInstitutionUnit(unit);
  const hasEngineGsForPersonBasedUnit = Boolean(
    isPersonBasedUnit &&
      Array.from(
        { length: Math.max(unit?.numGroups || 0, unit?.groupMembers?.length || 0, 1) },
        (_, g) => g
      ).some((g) => checkStagePermission('leave.approve_gs', g))
  );
  const designatedUnitSupervisorName = isPersonBasedUnit
    ? (unit?.unitSupervisorName || '').trim()
    : '';
  const isDesignatedUnitSupervisor = Boolean(
    designatedUnitSupervisorName &&
      ((cleanWorker && isSamePersonNameTR(cleanWorker, designatedUnitSupervisorName)) ||
        (!cleanWorker &&
          effectiveAuthUser &&
          verifyGoogleAccountMatchesPerson(designatedUnitSupervisorName, effectiveAuthUser as any)
            .matched))
  );

  const isGsForApplicant =
    supervisedGroups.includes(req.groupIdx) ||
    applicantRosterGroups.some((g) => supervisedGroups.includes(g));
  const isGsForPartner =
    (typeof req.partnerGroupIdx === 'number' &&
      req.partnerGroupIdx >= 0 &&
      supervisedGroups.includes(req.partnerGroupIdx)) ||
    partnerRosterGroups.some((g) => supervisedGroups.includes(g));
  const isGsForThisRequest =
    hasEngineGsForApplicant ||
    hasEngineGsForPersonBasedUnit ||
    isDesignatedUnitSupervisor ||
    (isPersonBasedUnit && (isGsForApplicant || isGsForPartner));

  const applicantGroupLeader = getGroupLeaderNameForIndex(
    effectiveApplicantGroupIdx,
    unit,
    fallbackGroupMembers,
    fallbackGroupNames
  );
  const isApplicantThemselvesGs = Boolean(
    applicantGroupLeader && isSamePersonNameTR(applicantGroupLeader, req.personName)
  );

  // A supervisor who is a party to the request cannot sign it. If nobody else holds the role
  // for this group, the bureau completes the supervisor stage.
  const parties = [req.personName, req.type === 'Nöbet Değişimi' ? req.swapWithPerson : ''].filter(
    (name): name is string => Boolean(name?.trim())
  );
  const isParty = (name: string) => parties.some((party) => isSamePersonNameTR(party, name));
  const openSlots = openGsSlots(req, unit);
  const groupLeader = (group: number) =>
    getGroupLeaderNameForIndex(group, unit, fallbackGroupMembers, fallbackGroupNames);
  const isGsForSlot = (slot: GsSlot) =>
    slot === 'gs' ? isGsForThisRequest : checkStagePermission('leave.approve_gs', gsSlotGroup(req, slot));
  const isSlotConflicted = (slot: GsSlot) => {
    const group = gsSlotGroup(req, slot);
    const assigned = unit
      ? authorizedAdmins
          .filter((a) => !a.suspended && a.name && inboxGroups(unit, a.name, a, knownUnits).includes(group))
          .map((a) => a.name)
      : [];
    const leader = slot === 'gs' ? applicantGroupLeader : groupLeader(group);
    return assigned.length ? assigned.every(isParty) : Boolean(leader && isParty(leader));
  };

  // 2. STAGE 1: PENDING_PARTNER (Strictly the verified partnerUid owner on their personal page)
  if (req.status === 'PENDING_PARTNER') {
    const partnerName = (req.swapWithPerson || '').trim();
    if (isAdminPortal) {
      return {
        canSign: false,
        canDirectFinalApprove: false,
        waitingForLabel: `1. Karşı Personel (${partnerName || 'Partner'}) Onayı Bekleniyor`,
        reasonLabel: `Bu aşama yönetici sisteminden onaylanamaz; nöbet değişimi yapılacak karşı personel (${partnerName || 'Partner'}) kendi doğrulanmış hesabından onaylamalıdır.`,
      };
    }

    const reqPartnerUid = (req.partnerUid || '').trim();
    const isVerifiedPartner = Boolean(
      partnerName &&
        reqPartnerUid &&
        effectiveAuthUser?.uid &&
        reqPartnerUid === effectiveAuthUser.uid
    );

    if (isVerifiedPartner) {
      return {
        canSign: true,
        canDirectFinalApprove: false,
        reasonLabel: 'Nöbet değişimi karşı personel onayınız bekleniyor (Doğrulanmış Hesabınız)',
        personalActionRole: 'PARTNER',
        personalNextStatus: 'PENDING_GS',
        personalApprovalKey: 'partner',
        personalButtonLabel: isPersonBasedUnit
          ? 'Karşı Personel Olarak Onayla (Birim Sorumlusuna İlet)'
          : "Karşı Personel Olarak Onayla (GS'ye İlet)",
      };
    }

    return {
      canSign: false,
      canDirectFinalApprove: false,
      waitingForLabel: `Karşı Personel (${partnerName || 'Partner'}) Doğrulanmış Hesabından Onaylamalı`,
      reasonLabel: !reqPartnerUid
        ? `Karşı personel (${partnerName || 'Partner'}) için doğrulanmış hesap eşleşmesi bulunamadı; bu aşama doğrulanmış partnerUid olmadan onaylanamaz.`
        : `Bu aşama yalnızca nöbet değişimi yapılacak karşı personel (${partnerName || 'Partner'}) tarafından kendi doğrulanmış kişisel hesabından onaylanabilir.`,
    };
  }

  const isVerifiedSuperInAdminPortal = Boolean(
    isAdminPortal &&
      isSuperAdmin &&
      effectiveAuthUser?.uid &&
      effectiveAuthUser.emailVerified !== false &&
      (!effectiveAuthUser.email || isSuperAdminEmail(effectiveAuthUser.email))
  );

  const canDirectApproveThisReq = Boolean(
    directStage(req) &&
      canSignDirectorStageInAdminPortal &&
      unit?.id === req.unitId &&
      effectiveAuthUser?.uid &&
      (superMayReview ||
        (effectiveAuthUser.uid !== req.requesterUid &&
          !Object.values(req.approvals ?? {}).some(
            (a) => a?.approved && a.signerUid === effectiveAuthUser.uid
          )))
  );

  // 3. STAGE 2: PENDING_GS (Verified GS on personal page, or verified Super Admin in own admin panel)
  if (req.status === 'PENDING_GS') {
    if (isVerifiedSuperInAdminPortal) {
      return {
        canSign: true,
        canAdvanceCurrentStage: true,
        canDirectFinalApprove: canDirectApproveThisReq,
        reasonLabel: isPersonBasedUnit
          ? canDirectApproveThisReq
            ? 'Süper yönetici yetkisiyle Birim Sorumlusu onayı verebilir veya doğrudan müdür onayıyla kesinleştirebilirsiniz'
            : 'Süper yönetici yetkisiyle Birim Sorumlusu onayı verip İdari Büroya iletebilirsiniz'
          : canDirectApproveThisReq
          ? 'Süper yönetici yetkisiyle GS onayı verebilir veya doğrudan müdür onayıyla kesinleştirebilirsiniz'
          : 'Süper yönetici yetkisiyle Grup Sorumlusu (GS) onayı verip İdari Büroya iletebilirsiniz',
        personalActionRole: 'GS',
        personalNextStatus: 'PENDING_BUREAU',
        personalApprovalKey: openSlots[0],
        personalButtonLabel: isPersonBasedUnit
          ? req.type === 'Nöbet Değişimi'
            ? 'Birim Sorumlusu Onayı Ver (İdari Büroya İlet)'
            : 'Birim Sorumlusu Onayı Ver (Kalite / Büroya İlet)'
          : req.type === 'Nöbet Değişimi'
          ? 'GS Onayı Ver (İdari Büroya İlet)'
          : 'GS Onayı Ver (Kalite / Büroya İlet)',
      };
    }

    if (canDirectApproveThisReq) {
      return {
        canSign: true,
        canAdvanceCurrentStage: false,
        canDirectFinalApprove: true,
        personalActionRole: 'ADMIN',
        personalNextStatus: 'APPROVED',
        personalApprovalKey: 'director',
        personalButtonLabel: 'Doğrudan müdür onayı',
        reasonLabel: 'Talep kesinleşir. GS ve idari büroya bilgi verilir.',
      };
    }

    const isSwapReq = req.type === 'Nöbet Değişimi';
    const lastSignature = openSlots.length === 1;
    const nextStatus: LeaveRequestStatus = lastSignature ? 'PENDING_BUREAU' : 'PENDING_GS';
    const forward = !lastSignature
      ? 'Diğer Grubun GS Onayı Beklenecek'
      : isSwapReq
      ? 'İdari Büroya İlet'
      : 'Kalite / Büroya İlet';

    // Birim sorumlusu kendi biriminin taleplerini yönetici panelinden de onaylar. Büro ve müdür yetkisi olan yönetici
    // sorumlu aşamasını imzalamaz; aynı kişi iki aşamayı onaylayamadığı için kendi aşaması boşta kalırdı.
    const isSupervisorInAdminPortal =
      isAdminPortal &&
      !canSignBureauStageInAdminPortal &&
      !canSignDirectorStageInAdminPortal &&
      checkStagePermission('leave.approve_gs', effectiveApplicantGroupIdx);
    const mySlot = !isAdminPortal || isSupervisorInAdminPortal ? openSlots.find(isGsForSlot) : undefined;
    if (mySlot) {
      return {
        canSign: true,
        canAdvanceCurrentStage: true,
        canDirectFinalApprove: false,
        reasonLabel: isPersonBasedUnit
          ? 'Birim Sorumlusu onayınız bekleniyor (Doğrulanmış Birim Sorumlusu Yetkiniz)'
          : mySlot === 'partnerGs'
          ? 'Karşı personelin Grup Sorumlusu (GS) olarak onayınız bekleniyor (Doğrulanmış GS Yetkiniz)'
          : 'Grup Sorumlusu (GS) onayınız bekleniyor (Doğrulanmış GS Yetkiniz)',
        personalActionRole: 'GS',
        personalNextStatus: nextStatus,
        personalApprovalKey: mySlot,
        personalButtonLabel: `${isPersonBasedUnit ? 'Birim Sorumlusu' : 'GS'} Olarak Onayla (${forward})`,
      };
    }

    const conflictedSlot = openSlots.find(isSlotConflicted);
    if (isAdminPortal && conflictedSlot && canSignBureauStageInAdminPortal) {
      return {
        canSign: true,
        canAdvanceCurrentStage: true,
        canDirectFinalApprove: false,
        reasonLabel: isPersonBasedUnit
          ? 'Birim Sorumlusu talebin tarafı olduğu için bu aşamayı İdari Büro tamamlar'
          : 'Grup Sorumlusu talebin tarafı olduğu için bu aşamayı İdari Büro tamamlar',
        personalActionRole: 'GS',
        personalNextStatus: nextStatus,
        personalApprovalKey: conflictedSlot,
        personalButtonLabel: `${isPersonBasedUnit ? 'Birim Sorumlusu' : 'GS'} Aşamasını Onayla (${forward})`,
      };
    }

    if (conflictedSlot) {
      return {
        canSign: false,
        canDirectFinalApprove: false,
        waitingForLabel: 'İdari Büro Onayı Bekleniyor (GS talebin tarafı)',
        reasonLabel:
          'Grup / Birim Sorumlusu bu talebin tarafı olduğu için aşamayı İdari Büro onay yetkisine (leave.approve_bureau) sahip bir yönetici tamamlar.',
      };
    }

    if (openSlots[0] === 'partnerGs') {
      const group = gsSlotGroup(req, 'partnerGs');
      const leader = groupLeader(group);
      const label = `${group + 1}. Grup Sorumlusu${leader ? ` (${leader})` : ' (GS)'}`;
      return {
        canSign: false,
        canAdvanceCurrentStage: false,
        canDirectFinalApprove: false,
        waitingForLabel: `${label} Yetkili GS Hesabından Onaylamalı`,
        reasonLabel: `Gruplar arası değişimde iki grubun GS'si de onaylar. Talep edenin GS onayı tamamlandı, ${label} onayı bekleniyor.`,
      };
    }

    const expectedGsLabel = isPersonBasedUnit
      ? applicantGroupLeader && !isApplicantThemselvesGs
        ? `Birim Sorumlusu (${applicantGroupLeader})`
        : 'Birim Sorumlusu'
      : applicantGroupLeader && !isApplicantThemselvesGs
      ? `${effectiveApplicantGroupIdx + 1}. Grup Sorumlusu (${applicantGroupLeader})`
      : isApplicantThemselvesGs
      ? 'Diğer Grup Sorumlusu (GS)'
      : `${effectiveApplicantGroupIdx + 1}. Grup Sorumlusu (GS)`;

    return {
      canSign: false,
      canAdvanceCurrentStage: false,
      canDirectFinalApprove: false,
      waitingForLabel: isPersonBasedUnit
        ? `${expectedGsLabel} Kendi Hesabından Onaylamalı`
        : `${expectedGsLabel} Yetkili GS Hesabından Onaylamalı`,
      reasonLabel: isAdminPortal
        ? isPersonBasedUnit
          ? `Birim Sorumlusu onayı yönetici sisteminden verilemez; yalnızca ${expectedGsLabel} tarafından kendi kişisel sayfasından onaylanabilir.`
          : `GS onayı yönetici sisteminden verilemez; yalnızca bu grup için leave.approve_gs yetkisine sahip ${expectedGsLabel} tarafından onaylanabilir.`
        : isPersonBasedUnit
        ? `Birim Sorumlusu onayı yalnızca bu birimin yetkili ${expectedGsLabel} tarafından yapılabilir.`
        : `GS onayı yalnızca bu grup için doğrulanmış leave.approve_gs yetkisine sahip ${expectedGsLabel} tarafından yapılabilir.`,
    };
  }

  // 4. STAGE 3: PENDING_BUREAU (Strictly in Admin Portal: requires leave.approve_bureau or direct director)
  if (req.status === 'PENDING_BUREAU') {
    if (!isAdminPortal) {
      return {
        canSign: false,
        canAdvanceCurrentStage: false,
        canDirectFinalApprove: false,
        waitingForLabel:
          req.type === 'Nöbet Değişimi'
            ? 'İdari Büro Sistemi Onayı Bekleniyor'
            : 'Kalite Kontrol / İdari Büro Sistemi Onayı Bekleniyor',
        reasonLabel:
          'GS onayı tamamlanmıştır. Kalite Kontrol / İdari Büro onayı GS veya personel sayfasından KESİNLİKLE verilemez; yalnızca yetkili Kalite Koordinasyon veya İdari Büro sorumlusu yönetici sisteminden giriş yaparak onaylayabilir.',
      };
    }

    if (canSignBureauStageInAdminPortal) {
      return {
        canSign: true,
        canAdvanceCurrentStage: true,
        canDirectFinalApprove: canDirectApproveThisReq,
        reasonLabel: canDirectApproveThisReq
          ? req.type === 'Nöbet Değişimi'
            ? 'İdari Büro onayı verip Kurum Müdürüne iletebilir veya doğrudan müdür onayıyla kesinleştirebilirsiniz'
            : 'Kalite / İdari Büro onayı verip Kurum Müdürüne iletebilir veya doğrudan müdür onayıyla kesinleştirebilirsiniz'
          : req.type === 'Nöbet Değişimi'
          ? 'İdari Büro inceleme ve Kurum Müdürüne iletme onayı bekleniyor'
          : 'Kalite Koordinasyon / İdari Büro kontrol onayı bekleniyor',
        personalActionRole: 'ADMIN',
        personalNextStatus: 'PENDING_DIRECTOR',
        personalApprovalKey: req.type === 'Nöbet Değişimi' ? 'bureau' : 'quality',
        personalButtonLabel: 'Uygun Gör ve Kurum Müdürüne İlet',
      };
    }

    if (canDirectApproveThisReq) {
      return {
        canSign: true,
        canAdvanceCurrentStage: false,
        canDirectFinalApprove: true,
        personalActionRole: 'ADMIN',
        personalNextStatus: 'APPROVED',
        personalApprovalKey: 'director',
        personalButtonLabel: 'Doğrudan müdür onayı',
        reasonLabel: 'Talep kesinleşir. GS ve idari büroya bilgi verilir.',
      };
    }

    return {
      canSign: false,
      canAdvanceCurrentStage: false,
      canDirectFinalApprove: false,
      waitingForLabel:
        req.type === 'Nöbet Değişimi'
          ? 'İdari Büro Sorumlusu Onayı Bekleniyor'
          : 'Kalite Koordinasyon / İdari Büro Onayı Bekleniyor',
      reasonLabel:
        req.type === 'Nöbet Değişimi'
          ? 'Bu aşama yalnızca bu kurum için İdari Büro onay yetkisine (leave.approve_bureau) sahip yönetici tarafından onaylanıp Kurum Müdürüne iletilebilir.'
          : 'Bu aşama yalnızca bu kurum için Kalite Koordinasyon veya İdari Büro onay yetkisine (leave.approve_bureau) sahip yönetici tarafından onaylanıp Kurum Müdürüne iletilebilir.',
    };
  }

  // 5. STAGE 4: PENDING_DIRECTOR or legacy PENDING (Strictly in Admin Portal AND Strictly leave.approve_director)
  if (req.status === 'PENDING_DIRECTOR' || req.status === 'PENDING') {
    const isOfficialForm = isOfficialFormRequestType(req.type);

    if (!isAdminPortal && req.status === 'PENDING' && isGsForThisRequest && !req.approvals?.gs?.approved) {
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

    if (!isAdminPortal) {
      return {
        canSign: false,
        canDirectFinalApprove: false,
        waitingForLabel: 'Kurum Müdürü Sistemi Son Onayı Bekleniyor',
        reasonLabel:
          'Kurum Müdürü son onayı GS veya personel sayfasından KESİNLİKLE verilemez; yalnızca Kurum Müdürü kendi yönetici sisteminden giriş yaparak son onayı verebilir.',
      };
    }

    if (isOfficialForm || req.status === 'PENDING_DIRECTOR') {
      if (canSignDirectorStageInAdminPortal) {
        return {
          canSign: true,
          canDirectFinalApprove: false,
          reasonLabel: 'Kurum Müdürü (Son Onay Mercii) onayınız bekleniyor',
          personalActionRole: 'ADMIN',
          personalNextStatus: 'APPROVED',
          personalApprovalKey: 'director',
          personalButtonLabel: 'Kurum Müdürü Son Onayını Ver ve Çizelgeye İşle',
        };
      }
      return {
        canSign: false,
        canDirectFinalApprove: false,
        waitingForLabel: 'Kurum Müdürü Son Onay Yetkisi Gerekli',
        reasonLabel:
          'Kalite Kontrol / İdari Büro onayı tamamlanmıştır. Son onay yalnızca bu kurum için Kurum Müdürü son onay yetkisine (leave.approve_director) sahip yönetici veya Süper Yönetici tarafından verilebilir.',
      };
    }

    // Non-official auxiliary note records (e.g., İcap / Ek Nöbet) in Admin portal
    if (canSignDirectorStageInAdminPortal || canSignBureauStageInAdminPortal) {
      return {
        canSign: true,
        canDirectFinalApprove: false,
        reasonLabel: 'Yönetici onayı bekleniyor',
        personalActionRole: 'ADMIN',
        personalNextStatus: 'APPROVED',
        personalApprovalKey: 'director',
        personalButtonLabel: 'Onayla ve Çizelgeye İşle',
      };
    }

    return {
      canSign: false,
      canDirectFinalApprove: false,
      waitingForLabel: 'Kurum Müdürü Son Onayı Bekleniyor',
      reasonLabel: 'Bu aşama yalnızca Kurum Müdürü son onay yetkisi (leave.approve_director) ile onaylanabilir.',
    };
  }

  return { canSign: false, canDirectFinalApprove: false, reasonLabel: '' };
}

