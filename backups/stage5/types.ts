export type ShiftPresetId = '112_5G' | 'SECURITY_NWH_4G' | 'TECHNICAL_5_2' | 'CUSTOM';

export type GroupCycleMode = '112_CLASSIC' | 'SEQUENTIAL' | 'SECURITY_NWH' | 'TECHNICAL_5_2';

export interface ShiftPresetOption {
  id: ShiftPresetId;
  name: string;
  shortBadge: string;
  desc: string;
  is24HourSystem: boolean;
  dayStart: string;
  dayEnd: string;
  nightStart: string;
  nightEnd: string;
  shift24Start: string;
  restHours: number;
  dayRestHours: number;
  nightRestHours: number;
  numGroups: number;
  shiftTransition: 'ALTERNATE' | 'SAME';
  groupCycleMode?: GroupCycleMode;
}

export type AppThemeId = 'dark' | 'light';

export type AppRoleMode = 'personnel' | 'admin';

export interface AppSettings {
  shiftPreset?: ShiftPresetId;
  dayStart: string; // e.g. "09:00"
  dayEnd: string; // e.g. "19:00"
  nightStart: string; // e.g. "19:00"
  nightEnd: string; // e.g. "09:00"
  shift24Start: string; // e.g. "08:00"
  is24HourSystem: boolean;
  restHours: number; // e.g. 48 or 72
  dayRestHours?: number; // optional custom day rest hours, defaults to restHours
  nightRestHours?: number; // optional custom night rest hours, defaults to restHours
  numGroups: number; // 2..10 (default 5)
  shiftTransition: string; // "ALTERNATE" | "SAME"
  groupCycleMode?: GroupCycleMode;
  groupNames: string[];
  groupMembers: string[];
  theme: AppThemeId;
  autoThemeEnabled?: boolean;
  autoThemeDay?: AppThemeId;
  autoThemeNight?: AppThemeId;
  autoThemeLat?: number;
  autoThemeLng?: number;
  defaultStartTab?: 'home' | 'calendar';
  disable3DAnimation?: boolean;
  weatherCity?: string;
  reminderMinutesBefore?: number; // 0, 15, 30, 60, 120 (minutes before shift start)
  autoPhoneAlarmSync?: boolean; // Automatically sync shift reminders to the phone's native alarm/notification system
  activeUnitId?: string;
  personnelUnitId?: string;
  adminUnitId?: string;
  activeUnitName?: string;
  activeUnitCode?: string;
  activeUnitType?: InstitutionType;
  activeUnitAnnouncement?: string;
  activeWorkerName?: string;
  personnelWorkerName?: string;
  personnelGroupIdx?: number;
  appRoleMode?: AppRoleMode;
  verifiedAuthRole?: AppRoleMode;
  onboardingCompleted?: boolean;
  kvkkAccepted?: boolean;
  kvkkAcceptedAt?: string;
}

export type KnownInstitutionType =
  | 'CAGRI_ALICI'
  | 'TEKNIK'
  | 'GUVENLIK'
  | 'IDARI_BURO'
  | 'HIZMETLI'
  | 'DIGER';

export type InstitutionType = KnownInstitutionType | (string & {});

export interface InstitutionUnitDoc {
  id: string;
  name: string;
  institutionType: InstitutionType;
  city: string;
  unitCode: string;
  ownerUid: string;
  ownerName: string;
  adminUids: string[];
  numGroups: number;
  is24HourSystem: boolean;
  dayStart: string;
  dayEnd: string;
  nightStart: string;
  nightEnd: string;
  shift24Start: string;
  restHours: number;
  dayRestHours: number;
  nightRestHours: number;
  shiftTransition: 'ALTERNATE' | 'SAME';
  groupCycleMode: GroupCycleMode;
  groupNames: string[];
  groupMembers: string[];
  refDate: string;
  refGroupIdx: number;
  refType: 'GUNDUZ' | 'AKSAM';
  announcement: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type AdminAuthorityRole =
  | 'DIRECTOR'
  | 'BUREAU_ADMIN'
  | 'QUALITY_COORD'
  | 'UNIT_SUPERVISOR'
  | 'TEST_ADMIN'
  | 'GROUP_SUPERVISOR'
  | 'ADMIN';

export type AdminHierarchyTier =
  | 'SUPER_ADMIN'
  | 'PROVINCE_ADMIN'
  | 'INSTITUTION_ADMIN'
  | 'GROUP_ADMIN'
  | 'PERSONNEL';

export type PermissionModule =
  | 'personnel'
  | 'shift'
  | 'leave'
  | 'report'
  | 'group'
  | 'institution'
  | 'admin'
  | 'settings';

export type PermissionAction =
  | 'view'
  | 'create'
  | 'edit'
  | 'delete'
  | 'approve'
  | 'export';

export type SpecialPermissionKey =
  | 'admin.panel.access'
  | 'leave.approve_gs'
  | 'leave.approve_bureau'
  | 'leave.approve_director';

export type AdminPermissionKey =
  | `${PermissionModule}.${PermissionAction}`
  | SpecialPermissionKey;

export interface AdminScopedAssignment {
  id: string;
  tier: AdminHierarchyTier;
  adminRole: AdminAuthorityRole;
  city: string;
  unitId: string;
  unitCode: string;
  institutionType: 'ALL' | InstitutionType;
  groupIdx: number;
  permissions: AdminPermissionKey[];
  assignedByEmail: string;
}

export interface AuthorizedAdminDoc {
  email: string;
  name: string;
  institutionType: 'ALL' | InstitutionType;
  unitCode: string;
  adminRole?: AdminAuthorityRole;
  assignedGroupIdx?: number;
  addedByEmail: string;
  uid?: string;
  needsReview?: boolean;
  hierarchyTier?: AdminHierarchyTier;
  city?: string;
  permissions?: AdminPermissionKey[];
  assignments?: AdminScopedAssignment[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface EffectiveAdminPermissionResolution {
  allowed: boolean;
  isSuperAdmin: boolean;
  needsReview: boolean;
  effectiveTier: AdminHierarchyTier;
  hierarchyTier: AdminHierarchyTier;
  matchedAssignment: AdminScopedAssignment | null;
  matchedAssignments: AdminScopedAssignment[];
  permissions: ReadonlySet<AdminPermissionKey>;
  grantedPermissions: AdminPermissionKey[];
  effectivePermissions: AdminPermissionKey[];
  canAccessAdminPanel: boolean;
  denialReason?: string;
}

export type RosterRecordType =
  | 'Nöbet Değişimi'
  | 'İzin / Rapor'
  | 'İcap Nöbeti'
  | 'Nöbet Boşa Çıkarma'
  | 'Ek Nöbet'
  | '24 Saat Nöbet'
  | 'Görevlendirme'
  | 'Not'
  | 'Diğer';

export interface UnitRosterNoteDoc {
  id: string;
  unitId: string;
  date: string;
  type: RosterRecordType;
  personName: string;
  groupIdx: number;
  swapWithPerson: string;
  swapTargetDate: string;
  swapShiftType: 'GUNDUZ' | 'AKSAM';
  desc: string;
  authorUid: string;
  attachmentName?: string;
  attachmentType?: string;
  attachmentDataUrl?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type LeaveRequestStatus =
  | 'PENDING'
  | 'PENDING_PARTNER'
  | 'PENDING_GS'
  | 'PENDING_BUREAU'
  | 'PENDING_DIRECTOR'
  | 'APPROVED'
  | 'REJECTED';

export interface FormApprovalStamp {
  signedBy: string;
  signerUid: string;
  roleLabel: string;
  signedAtIso: string;
  signatureDataUrl?: string;
  verificationCode: string;
  approved: boolean;
}

export interface LeaveRequestApprovalsMap {
  applicant?: FormApprovalStamp;
  partner?: FormApprovalStamp;
  gs?: FormApprovalStamp;
  partnerGs?: FormApprovalStamp;
  bureau?: FormApprovalStamp;
  quality?: FormApprovalStamp;
  director?: FormApprovalStamp;
}

export interface UnitLeaveRequestDoc {
  id: string;
  unitId: string;
  startDate: string;
  endDate: string;
  type: RosterRecordType;
  personName: string;
  groupIdx: number;
  swapWithPerson: string;
  swapTargetDate: string;
  swapShiftType: 'GUNDUZ' | 'AKSAM';
  desc: string;
  status: LeaveRequestStatus;
  applicantTitle?: string;
  partnerGroupIdx?: number;
  requesterUid?: string;
  verificationCode?: string;
  approvals?: LeaveRequestApprovalsMap;
  rejectionReason?: string;
  rejectedBy?: string;
  attachmentName?: string;
  attachmentType?: string;
  attachmentDataUrl?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface UnitAnnouncementDoc {
  id: string;
  unitId: string;
  title: string;
  content: string;
  authorName: string;
  authorUid: string;
  attachmentName: string;
  attachmentType: string;
  attachmentDataUrl: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface RefRecord {
  validFrom: string; // ISO "YYYY-MM-DD"
  myGroupIdx: number; // 0-based
  refDate: string; // ISO "YYYY-MM-DD"
  refType: 'GUNDUZ' | 'AKSAM';
}

export interface NoteItem {
  id: number;
  date: string; // ISO "YYYY-MM-DD"
  type: string; // "Nöbet Değişimi" | "Grup Değişikliği" | "İcap Nöbeti" | "Acil Durum" | "Diğer"
  desc: string;
  isNewRef: boolean;
  swapTargetDate?: string; // ISO "YYYY-MM-DD"
  swapShiftType?: 'GUNDUZ' | 'AKSAM';
  swapWithPerson?: string; // Nöbet değişimi yapılan karşı personel
  swapMyPerson?: string; // Kendi grubumdan nöbeti değişen (eski) personel
  targetGroupIdx?: number; // İlgili personelin grup indeksi (0-based)
  cloudNoteId?: string;
  unitId?: string; // Kurum bazlı izolasyon için kurum ID'si
  attachmentName?: string; // Eklenen rapor fotoğrafı / belge dosya adı
  attachmentType?: string; // Eklenen belgenin MIME türü
  attachmentDataUrl?: string; // Eklenen rapor fotoğrafı / belge Data URL
}

export interface ShiftInstance {
  groupIdx: number;
  groupName: string;
  shiftType: 'GUNDUZ' | 'AKSAM';
  startDT: Date;
  endDT: Date;
  durationHours: number;
}

export interface SingleDayQueryResult {
  isoDate: string;
  groupIdx: number;
  groupName: string;
  morningCarryover: ShiftInstance | null;
  dayShift: ShiftInstance | null;
  nightShift: ShiftInstance | null;
  isRestAllDay: boolean;
  statusText: string;
  notes: NoteItem[];
}

export type ProfileAvatarColor = 'emerald' | 'sky' | 'amber' | 'rose' | 'indigo';

export interface UserProfile {
  id: string;
  name: string;
  role?: string;
  avatarColor: ProfileAvatarColor;
  groupIdx: number;
  isGroupConfirmed: boolean;
  matchedSource?: string; // e.g. "Personel Listesi", "Nöbet Tarihi", "PDF/Fotoğraf Çizelgesi"
  refHistory: RefRecord[];
  notes: NoteItem[];
  createdAt: string;
}

export interface ProfileGroupMatchResult {
  groupIdx: number;
  groupName: string;
  matchedMemberName: string;
  confidence: 'exact' | 'partial';
}

export interface UnitProfileLockDoc {
  id: string;
  unitId: string;
  personKey: string;
  personName: string;
  groupIdx: number;
  ownerUid: string;
  ownerDisplayLabel: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface UnitTableMetaDoc {
  unitId: string;
  tableTheme: 'classic' | 'modern' | 'dark' | 'contrast';
  fontSize: 'sm' | 'md' | 'lg';
  rowDensity: 'compact' | 'normal' | 'comfortable';
  highlightWeekends: boolean;
  zebraGroups: boolean;
  colorizeShiftCodes: boolean;
  showTotalsColumn: boolean;
  highlightToday: boolean;
  boldGroupDividers: boolean;
  showLegend: boolean;
  customTitle: string;
  cellHighlights: Record<string, string>;
  pdfDocMetaJson?: string;
  updatedByUid: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface UserCloudProfileDoc {
  ownerUid: string;
  activeUnitId: string;
  activeUnitCity: string;
  appRoleMode: AppRoleMode;
  workerName: string;
  myGroupIdx: number;
  kvkkAccepted: boolean;
  theme: AppThemeId;
  defaultStartTab: 'home' | 'calendar';
  deletedAnnouncementIds?: string[];
  deletedRejectedReqIds?: string[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type DeveloperFeedbackCategory = 'feature' | 'suggestion' | 'bug' | 'other';
export type DeveloperFeedbackStatus = 'NEW' | 'REVIEWED' | 'RESOLVED';

export interface DeveloperFeedbackDoc {
  id: string;
  category: DeveloperFeedbackCategory;
  subject: string;
  message: string;
  senderName: string;
  contactNote: string;
  appRole: AppRoleMode;
  unitName: string;
  appVersion: string;
  status: DeveloperFeedbackStatus;
  authorUid: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}



