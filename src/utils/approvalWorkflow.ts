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
    label: 'Kurum Müdürü (Tüm Kurumlar · Son Onay)',
    shortLabel: 'Kurum Müdürü',
    description:
      'Tüm kurumlarda tam operasyonel yetkiye ve son onay mercii yetkisine sahiptir; yazılım güncelleme ve sistem ayarlarına müdahale edemez.',
    badgeClass: 'bg-amber-500/15 text-amber-500 border-amber-500/35',
  },
  {
    id: 'BUREAU_ADMIN',
    label: 'İdari Büro Sorumlusu (Tüm Kurumlar)',
    shortLabel: 'İdari Büro',
    description:
      'Tüm kurumları görür, gelen talepleri uygun görür, imzalar ve Kurum Müdürüne onaya iletir.',
    badgeClass: 'bg-sky-500/15 text-sky-400 border-sky-500/35',
  },
  {
    id: 'QUALITY_COORD',
    label: 'Kalite Koordinasyon Personeli (Tüm Kurumlar)',
    shortLabel: 'Kalite Koord.',
    description:
      'Tüm kurumları görür, izin dilekçelerini kontrol eder, paraflar ve Kurum Müdürüne iletir.',
    badgeClass: 'bg-violet-500/15 text-violet-400 border-violet-500/35',
  },
  {
    id: 'UNIT_SUPERVISOR',
    label: 'Kurum Sorumlusu (Kendi Kurumu)',
    shortLabel: 'Kurum Sorumlusu',
    description:
      'Yalnızca sorumlu olduğu kurumun (ör. Güvenlik, Teknik vb.) vardiyalarını yazar, personel ve nöbet çizelgesini düzenler.',
    badgeClass: 'bg-teal-500/15 text-teal-400 border-teal-500/35',
  },
  {
    id: 'TEST_ADMIN',
    label: 'Test Admini (Sistem Test & Alt Admin Yetkisi)',
    shortLabel: 'Test Admini',
    description:
      'Tüm özellikleri test edebilir ve kendi alt statüsünde Kurum Sorumlusu / Kurum Admini / Grup Sorumlusu ekleyebilir; Ana Yönetici, Müdür, İdari Büro ve Kalite Koord. yetkilerini değiştiremez.',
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
    description: 'Atandığı kurumdaki çizelge ayarları ve idari onay aşamaları üzerinde yetkili.',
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

export function findPersonGroupIndicesInRoster(
  personName?: string | null,
  unit?: InstitutionUnitDoc | null,
  fallbackGroupMembers?: string[] | null,
  fallbackGroupNames?: string[] | null
): number[] {
  const clean = (personName || '').trim();
  if (!clean) return [];
  const matches = new Set<number>();
  const numGroups = Math.max(
    unit?.numGroups || 0,
    unit?.groupMembers?.length || 0,
    fallbackGroupMembers?.length || 0,
    4
  );
  for (let gIdx = 0; gIdx < numGroups; gIdx++) {
    const unitMembers = parseGroupMembersList(unit?.groupMembers?.[gIdx]);
    const localMembers = parseGroupMembersList(fallbackGroupMembers?.[gIdx]);
    const unitNameList = parseGroupMembersList(unit?.groupNames?.[gIdx]).filter(
      (n) => !/^\d+\s*\.\s*grup$/i.test(n) && !/^grup\s*\d+$/i.test(n)
    );
    const localNameList = parseGroupMembersList(fallbackGroupNames?.[gIdx]).filter(
      (n) => !/^\d+\s*\.\s*grup$/i.test(n) && !/^grup\s*\d+$/i.test(n)
    );
    const allInGroup = [...unitMembers, ...localMembers, ...unitNameList, ...localNameList];
    if (allInGroup.some((m) => isSamePersonNameTR(m, clean))) {
      matches.add(gIdx);
    }
  }
  return Array.from(matches);
}

/**
 * Returns the group indices where the currently authenticated user is genuinely recognized as Grup Sorumlusu (GS):
 * 1) Explicitly assigned GROUP_SUPERVISOR role with assignedGroupIdx in AuthorizedAdminDoc
 * 2) Listed as index 0 (first person = Grup Sorumlusu) in unit.groupMembers[g] or fallbackGroupMembers[g],
 *    matched by active personnel identity (`workerName`), AuthorizedAdminDoc name, or Google account.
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
  const cleanWorker = (workerName || '').trim();
  const numGroups = Math.max(
    unit?.numGroups || 0,
    unit?.groupMembers?.length || 0,
    fallbackGroupMembers?.length || 0,
    4
  );

  // Only apply explicit GROUP_SUPERVISOR doc assignment if cleanWorker is empty or matches myAdminDoc.name
  const isEvaluatingAdminDocIdentity =
    !cleanWorker || (myAdminDoc?.name && isSamePersonNameTR(cleanWorker, myAdminDoc.name));

  if (isEvaluatingAdminDocIdentity && myAdminDoc?.adminRole === 'GROUP_SUPERVISOR') {
    if (typeof myAdminDoc.assignedGroupIdx === 'number' && myAdminDoc.assignedGroupIdx >= 0) {
      result.add(myAdminDoc.assignedGroupIdx);
    } else {
      for (let i = 0; i < numGroups; i++) result.add(i);
    }
  }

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

      if (cleanWorker) {
        if (isSamePersonNameTR(gsLeader, cleanWorker)) {
          result.add(gIdx);
          break;
        }
      } else {
        const adminDocMatched = Boolean(
          myAdminDoc?.name && isSamePersonNameTR(gsLeader, myAdminDoc.name)
        );
        const googleMatched = Boolean(
          currentUser && verifyGoogleAccountMatchesPerson(gsLeader, currentUser).matched
        );
        if (adminDocMatched || googleMatched) {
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
 * at its current workflow stage from their own verified account and active portal mode.
 *
 * STRICT RULES:
 * 1) Anti-Self-Approval: Nobody can EVER approve their own leave or swap request at any stage.
 * 2) Strict Portal Isolation:
 *    - Personnel / GS Pages (`!isAdminPortal`): Can ONLY sign personal stages (`PENDING_PARTNER` or `PENDING_GS`).
 *      Kalite Kontrol / İdari Büro (`PENDING_BUREAU`) and Kurum Müdürü (`PENDING_DIRECTOR`) approvals are
 *      STRICTLY FORBIDDEN from any GS or personnel page.
 *    - Admin / Müdür System (`isAdminPortal === true`): Can ONLY sign administrative stages (`PENDING_BUREAU` or `PENDING_DIRECTOR`).
 *      Partner and GS stages cannot be bypassed from the Admin portal.
 * 3) Strict Stage Role Separation in Admin Portal:
 *    - `PENDING_BUREAU` (Kalite Kontrol / İdari Büro): Only `QUALITY_COORD`, `BUREAU_ADMIN`, `UNIT_SUPERVISOR`, `ADMIN`, or `isSuperAdmin` in Admin portal.
 *    - `PENDING_DIRECTOR` (Kurum Müdürü Son Onayı): STRICTLY ONLY `DIRECTOR` (Kurum Müdürü) or `isSuperAdmin` logged into the Admin / Müdür system!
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
    isAdminPortal = false,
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
  const isWorkerNameSelf = Boolean(cleanWorker && isSamePersonNameTR(cleanWorker, req.personName));
  const isUnidentifiedAccountSelf =
    !cleanWorker &&
    Boolean(
      (currentUser?.uid && req.requesterUid && currentUser.uid === req.requesterUid) ||
        (myAdminDoc?.name && isSamePersonNameTR(myAdminDoc.name, req.personName)) ||
        (currentUser && verifyGoogleAccountMatchesPerson(req.personName, currentUser).matched)
    );
  const isApplicantSelf = isWorkerNameSelf || isUnidentifiedAccountSelf;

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

  // Strict Role Capabilities (ONLY active when logged into the Admin / Müdür Portal `isAdminPortal === true`)
  const canSignBureauStageInAdminPortal = Boolean(
    isAdminPortal &&
      (isSuperAdmin ||
        (isAuthorizedAdmin &&
          (adminRole === 'QUALITY_COORD' ||
            adminRole === 'BUREAU_ADMIN' ||
            adminRole === 'UNIT_SUPERVISOR' ||
            adminRole === 'ADMIN')))
  );

  // STRICT DIRECTOR GATE: Only Kurum Müdürü (`DIRECTOR`) or Ana Yönetici (`isSuperAdmin`) logged into the Admin / Müdür System can give final approval!
  const canSignDirectorStageInAdminPortal = Boolean(
    isAdminPortal &&
      (isSuperAdmin || (isAuthorizedAdmin && adminRole === 'DIRECTOR'))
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

  const isGsForApplicant =
    supervisedGroups.includes(req.groupIdx) ||
    applicantRosterGroups.some((g) => supervisedGroups.includes(g));
  const isGsForPartner =
    (typeof req.partnerGroupIdx === 'number' &&
      req.partnerGroupIdx >= 0 &&
      supervisedGroups.includes(req.partnerGroupIdx)) ||
    partnerRosterGroups.some((g) => supervisedGroups.includes(g));
  const isGsForThisRequest = isGsForApplicant || isGsForPartner;

  const effectiveApplicantGroupIdx =
    applicantRosterGroups.length > 0 ? applicantRosterGroups[0] : req.groupIdx;
  const applicantGroupLeader = getGroupLeaderNameForIndex(
    effectiveApplicantGroupIdx,
    unit,
    fallbackGroupMembers,
    fallbackGroupNames
  );
  const isApplicantThemselvesGs = Boolean(
    applicantGroupLeader && isSamePersonNameTR(applicantGroupLeader, req.personName)
  );

  // 2. STAGE 1: PENDING_PARTNER (Strictly the Swap Partner's own personal page)
  if (req.status === 'PENDING_PARTNER') {
    const partnerName = (req.swapWithPerson || '').trim();
    if (isAdminPortal) {
      return {
        canSign: false,
        canDirectFinalApprove: false,
        waitingForLabel: `1. Karşı Personel (${partnerName || 'Partner'}) Onayı Bekleniyor`,
        reasonLabel: `Bu aşama yönetici sisteminden onaylanamaz; nöbet değişimi yapılacak karşı personel (${partnerName || 'Partner'}) kendi bireysel sayfasından onaylamalıdır.`,
      };
    }

    const isPartnerNameMatch = Boolean(
      partnerName && cleanWorker && isSamePersonNameTR(cleanWorker, partnerName)
    );
    const isPartnerGoogleMatch = Boolean(
      !cleanWorker &&
        partnerName &&
        currentUser &&
        verifyGoogleAccountMatchesPerson(partnerName, currentUser).matched
    );
    const isVerifiedPartner = Boolean(partnerName && (isPartnerNameMatch || isPartnerGoogleMatch));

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
      reasonLabel: `Bu aşama yalnızca nöbet değişimi yapılacak karşı personel (${partnerName || 'Partner'}) tarafından kendi kişisel sayfasından onaylanabilir.`,
    };
  }

  // 3. STAGE 2: PENDING_GS (Strictly the Grup Sorumlusu's own personal page)
  if (req.status === 'PENDING_GS') {
    const canActAsGs =
      !isAdminPortal &&
      (isGsForThisRequest || (isApplicantThemselvesGs && supervisedGroups.length > 0));

    if (canActAsGs) {
      return {
        canSign: true,
        canDirectFinalApprove: false,
        reasonLabel: 'Grup Sorumlusu (GS) onayınız bekleniyor (Kişisel GS Sayfanız)',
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

    if (
      isAdminPortal &&
      isApplicantThemselvesGs &&
      !hasAnotherDistinctGs &&
      canSignBureauStageInAdminPortal
    ) {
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
        ? `${effectiveApplicantGroupIdx + 1}. Grup Sorumlusu (${applicantGroupLeader})`
        : isApplicantThemselvesGs
        ? 'Diğer Grup Sorumlusu (GS)'
        : `${effectiveApplicantGroupIdx + 1}. Grup Sorumlusu (GS)`;

    return {
      canSign: false,
      canDirectFinalApprove: false,
      waitingForLabel: `${expectedGsLabel} Kendi GS Sayfasından Onaylamalı`,
      reasonLabel: isAdminPortal
        ? `GS onayı yönetici sisteminden verilemez; yalnızca ${expectedGsLabel} tarafından kendi bireysel GS sayfasından onaylanabilir.`
        : `GS onayı yalnızca ${expectedGsLabel} tarafından bizzat kendi GS sayfasından yapılabilir.`,
    };
  }

  // 4. STAGE 3: PENDING_BUREAU (Strictly in Admin Portal: Kalite Koordinasyon / İdari Büro)
  if (req.status === 'PENDING_BUREAU') {
    if (!isAdminPortal) {
      return {
        canSign: false,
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
        canDirectFinalApprove: false,
        reasonLabel:
          req.type === 'Nöbet Değişimi'
            ? 'İdari Büro inceleme ve Kurum Müdürüne iletme onayı bekleniyor'
            : 'Kalite Koordinasyon / İdari Büro kontrol onayı bekleniyor',
        personalActionRole: 'ADMIN',
        personalNextStatus: 'PENDING_DIRECTOR',
        personalApprovalKey: req.type === 'Nöbet Değişimi' ? 'bureau' : 'quality',
        personalButtonLabel: 'Uygun Gör ve Kurum Müdürüne İlet',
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
          ? 'Bu aşama yalnızca İdari Büro Sorumlusu yetkisiyle onaylanıp Kurum Müdürüne iletilebilir.'
          : 'Bu aşama yalnızca Kalite Koordinasyon veya İdari Büro Sorumlusu yetkisiyle onaylanıp Kurum Müdürüne iletilebilir.',
    };
  }

  // 5. STAGE 4: PENDING_DIRECTOR or legacy PENDING (Strictly in Admin Portal AND Strictly Kurum Müdürü / DIRECTOR)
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
        waitingForLabel: 'Kurum Müdürü Sistemi Girişi Gerekli',
        reasonLabel:
          'Kalite Kontrol / İdari Büro onayı tamamlanmıştır. Son onay yalnızca Kurum Müdürü (DIRECTOR) sistemi ile giriş yapan yetkili tarafından verilebilir.',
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
      reasonLabel: 'Bu aşama yalnızca Kurum Müdürü sistemi ile giriş yapılarak onaylanabilir.',
    };
  }

  return { canSign: false, canDirectFinalApprove: false, reasonLabel: '' };
}

