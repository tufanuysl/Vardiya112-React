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
  unitSupervisorName?: string;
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
  suspended?: boolean;
  startsAtMs?: number;
  endsAtMs?: number;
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
  ownerUid?: string;
  hasPrivateDetail?: boolean;
  attachmentName?: string;
  attachmentType?: string;
  attachmentDataUrl?: string;
  attachmentStoragePath?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PersonnelDirectoryDoc {
  id: string;
  unitId: string;
  city: string;
  unitCode: string;
  personKey: string;
  personName: string;
  groupIdx: number;
  ownerUid: string;
  title: string;
  phone: string;
  email: string;
  employeeCode: string;
  privateNotes: string;
  isGroupSupervisor: boolean;
  createdByUid: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface RosterNotePrivateDetailDoc {
  id: string;
  noteId: string;
  unitId: string;
  city: string;
  unitCode: string;
  groupIdx: number;
  ownerUid: string;
  personKey: string;
  personName: string;
  recordType: RosterRecordType;
  date: string;
  privateDesc: string;
  attachmentStoragePath: string;
  attachmentName: string;
  attachmentType: string;
  attachmentDataUrl: string;
  authorUid: string;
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
  partnerUid?: string;
  requesterUid?: string;
  verificationCode?: string;
  approvals?: LeaveRequestApprovalsMap;
  rejectionReason?: string;
  rejectedBy?: string;
  attachmentName?: string;
  attachmentType?: string;
  attachmentDataUrl?: string;
  attachmentStoragePath?: string;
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
  /** Yalnız ankette: seçenekler ve bitiş zamanı */
  surveyOptions?: string[];
  surveyEndsAt?: unknown;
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
  hasPrivateDetail?: boolean;
  attachmentName?: string; // Eklenen rapor fotoğrafı / belge dosya adı
  attachmentType?: string; // Eklenen belgenin MIME türü
  attachmentDataUrl?: string; // Eklenen rapor fotoğrafı / belge Data URL
  attachmentStoragePath?: string; // Firebase Storage korumalı dosya yolu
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

export type ProfileVerificationStatus =
  | 'VERIFIED'
  | 'UNVERIFIED'
  | 'CONFLICT'
  | 'NEEDS_MANUAL_REVIEW';

export interface UnitProfileLockDoc {
  id: string;
  unitId: string;
  unitCode?: string;
  personKey: string;
  personnelKey?: string;
  personName: string;
  groupIdx: number;
  ownerUid: string;
  ownerDisplayLabel: string;
  verificationStatus?: ProfileVerificationStatus;
  proofTokenHash?: string;
  manualApprovalId?: string;
  approvedByUid?: string;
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
  unitCode?: string;
  appRoleMode: AppRoleMode;
  workerName: string;
  personKey?: string;
  personnelKey?: string;
  myGroupIdx: number;
  groupIdx?: number;
  verificationStatus?: ProfileVerificationStatus;
  proofTokenHash?: string;
  manualApprovalId?: string;
  kvkkAccepted: boolean;
  theme: AppThemeId;
  defaultStartTab: 'home' | 'calendar';
  deletedAnnouncementIds?: string[];
  deletedRejectedReqIds?: string[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface LinkPersonnelAccountInput {
  unitId: string;
  unitCode: string;
  groupIdx: number;
  personName: string;
  personnelKey?: string;
  invitationToken?: string;
  activeUnitCity?: string;
  appRoleMode?: AppRoleMode;
  kvkkAccepted?: boolean;
  theme?: AppThemeId;
  defaultStartTab?: 'home' | 'calendar';
  user?: {
    uid: string;
    email?: string | null;
    emailVerified?: boolean;
    displayName?: string | null;
  } | null;
}

export interface LinkPersonnelAccountResult {
  status: ProfileVerificationStatus;
  ownerUid: string;
  unitId: string;
  unitCode: string;
  personnelKey: string;
  personName: string;
  groupIdx: number;
  proofTokenHash?: string;
  manualApprovalId?: string;
  profileLock: UnitProfileLockDoc;
  userProfile: UserCloudProfileDoc;
}

export interface PersonnelConsistencyCheckResult {
  consistent: boolean;
  status: ProfileVerificationStatus;
  reason?: string;
  ownerUid: string;
  unitId: string;
  unitCode: string;
  personnelKey: string;
  groupIdx: number;
}

export type PersonnelInvitationStatus = 'ACTIVE' | 'CONSUMED' | 'REVOKED';

export interface PersonnelInvitationDoc {
  id: string; // tokenHash (64-char SHA-256 hex)
  tokenHash: string; // 64-char SHA-256 hex of raw invitation token (raw token is NEVER stored!)
  unitId: string;
  unitCode: string;
  personnelKey: string;
  personName: string;
  groupIdx: number;
  status: PersonnelInvitationStatus;
  expiresAtMs: number;
  createdByUid?: string;
  createdByEmail?: string;
  consumedByUid: string;
  consumedAt?: unknown;
  revokedAt?: unknown;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CreatePersonnelInvitationInput {
  unit?: InstitutionUnitDoc;
  unitId?: string;
  unitCode?: string;
  personName: string;
  personnelKey?: string;
  groupIdx: number;
  expiresInMs?: number;
  revokeExistingActive?: boolean;
  callerAdminDoc?: AuthorizedAdminDoc | null;
  isSuperAdmin?: boolean;
  user?: {
    uid: string;
    email?: string | null;
    emailVerified?: boolean;
    displayName?: string | null;
  } | null;
  activeAssignmentId?: string | null;
}

export interface CreatePersonnelInvitationResult {
  rawToken: string; // Returned ONLY once at creation time; NEVER persisted in Firestore
  tokenHash: string;
  invitation: PersonnelInvitationDoc;
}

export interface ConsumePersonnelInvitationInput {
  unitId: string;
  unitCode: string;
  personnelKey?: string;
  personName: string;
  groupIdx: number;
  invitationToken: string;
  activeUnitCity?: string;
  appRoleMode?: AppRoleMode;
  kvkkAccepted?: boolean;
  theme?: AppThemeId;
  defaultStartTab?: 'home' | 'calendar';
  simulateFailureAfterInvitationConsume?: boolean;
  user?: {
    uid: string;
    email?: string | null;
    emailVerified?: boolean;
    displayName?: string | null;
  } | null;
}

export interface ManualLinkApprovalDoc {
  id: string;
  approvalId: string;
  unitId: string;
  city: string;
  unitCode: string;
  personnelKey: string;
  personName: string;
  groupIdx: number;
  targetOwnerUid: string;
  approvedByUid: string;
  approvedByEmail: string;
  reason: string;
  status: 'APPROVED' | 'REVOKED';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ApproveManualPersonnelLinkInput {
  unit?: InstitutionUnitDoc;
  unitId?: string;
  unitCode?: string;
  personName: string;
  personnelKey?: string;
  groupIdx: number;
  targetOwnerUid: string;
  targetOwnerDisplayLabel?: string;
  reason: string;
  callerAdminDoc?: AuthorizedAdminDoc | null;
  isSuperAdmin?: boolean;
  user?: {
    uid: string;
    email?: string | null;
    emailVerified?: boolean;
    displayName?: string | null;
  } | null;
  activeAssignmentId?: string | null;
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

export type AppUpdatePlatform = 'android' | 'ios' | 'web' | 'all';

/** tools: derleme araçları, signing-key: APK imza anahtarı. */
export type ApkBuildRequirement = 'tools' | 'signing-key';

export interface ServerApkInfo {
  available: boolean;
  objectPath?: string;
  packageId?: string;
  downloadUrl: string;
  sizeBytes: number;
  sha256: string;
  sha256Short: string;
  signingCertSha256: string;
  contentType: string;
  updatedAt: string;
  urlExpiresAt?: string;
}

export interface ServerOtaInfo {
  available: boolean;
  downloadUrl: string;
  sizeBytes: number;
  rawSizeBytes?: number;
  sha256: string;
  sha256Short: string;
  packageId?: string;
  updatedAt: string;
}

export interface ServerAppVersionManifest {
  ok: boolean;
  schemaVersion: number;
  platform: AppUpdatePlatform;
  appId: string;
  version: string;
  versionName: string;
  versionCode: number;
  buildId: string;
  releaseId: string;
  releaseTitle: string;
  releaseNotes: string;
  builtAt: string;
  minSupportedVersionCode: number;
  forceUpdate: boolean;
  iosStoreUrl?: string;
  environment?: string;
  apk?: ServerApkInfo;
  ota?: ServerOtaInfo;
  apkPackageId?: string;
  otaPackageId?: string;
  capabilities?: {
    canBuildLocalApk: boolean;
    /** APK hazırlamak için sunucuda eksik olanlar. Eski sunucular bu alanı göndermez. */
    apkBuildMissing?: ApkBuildRequirement[];
    canUploadToGcs: boolean;
  };
  serverTime?: string;
}

export interface CloudAppReleaseDoc {
  schemaVersion?: number;
  platform?: AppUpdatePlatform;
  appId?: string;
  version: string;
  versionName?: string;
  versionCode?: number;
  buildId: string;
  releaseId: string;
  releaseTitle: string;
  releaseNotes: string;
  minSupportedVersionCode?: number;
  forceUpdate: boolean;
  apkDownloadUrl: string;
  apkObjectPath?: string;
  apkSizeBytes?: number;
  apkSha256?: string;
  apkSha256Short?: string;
  signingCertSha256?: string;
  apkContentType?: string;
  apkPackageId?: string;
  otaPackageId?: string;
  otaSizeBytes?: number;
  otaSha256?: string;
  iosStoreUrl?: string;
  publishedByUid: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AppReleasePackageDoc {
  packageId: string;
  releaseId: string;
  kind: 'ota' | 'apk';
  version: string;
  versionCode: number;
  buildId: string;
  fileName: string;
  contentType: string;
  sizeBytes: number;
  sha256: string;
  signingCertSha256: string;
  chunkCount: number;
  publishedByUid: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface NativeInstalledAppInfo {
  appId: string;
  versionName: string;
  versionCode: number;
  signingCertSha256: string;
  canRequestPackageInstalls: boolean;
}

export type RegisteredDevicePlatform = 'android' | 'ios' | 'pwa' | 'web';

export type RegisteredDeviceRoleMode = 'super_admin' | 'admin' | 'personnel';

export interface RegisteredDeviceDoc {
  deviceId: string;
  ownerUid: string;
  userLabel: string;
  roleMode: RegisteredDeviceRoleMode;
  platform: RegisteredDevicePlatform;
  deviceModel: string;
  appVersion: string;
  versionCode: number;
  buildId: string;
  appliedReleaseId: string;
  pendingReleaseId: string;
  pendingVersion: string;
  pendingVersionCode: number;
  pushNonce: string;
  lastPushAtMs: number;
  lastSeenAtMs?: number;
  lastSeenAt?: unknown;
  createdAt?: unknown;
  updatedAt?: unknown;
  online?: boolean;
  source?: 'firestore' | 'server' | 'both';
}

export interface ServerConnectedDeviceInfo {
  deviceId: string;
  ownerUid: string;
  userLabel: string;
  roleMode: RegisteredDeviceRoleMode;
  platform: RegisteredDevicePlatform;
  deviceModel: string;
  appVersion: string;
  versionCode: number;
  buildId: string;
  appliedReleaseId: string;
  online: boolean;
  sseConnected: boolean;
  lastSeenAtMs: number;
  lastPushAtMs: number;
}




