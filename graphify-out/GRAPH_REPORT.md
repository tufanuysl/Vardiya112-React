# Graph Report - Vardiya112-React  (2026-12-22)

## Corpus Check
- 169 files · ~456,629 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 37 file(s) not represented in the graph (top: (none) 12, .xml 3, .rules 3)

## Summary
- 2509 nodes · 7203 edges · 126 communities (101 shown, 25 thin omitted)
- Extraction: 100% EXTRACTED · 0% INFERRED · 0% AMBIGUOUS · INFERRED: 24 edges (avg confidence: 0.84)
- Token cost: 0 input · 0 output

## Community Hubs (Navigation)
- Firestore Security Rules & Tests
- Institution Unit Cloud Service
- Android Native APK Updater Plugin
- Package Dependencies
- Express Backend Server Core
- Stage 4 Admin UI Tests
- App Update & Device Registry
- APK Signing & Update Tests
- Stage 5 Backup Unit Service
- Stage 5 Migration & Privacy Dry Run
- Admin Portal Overview & Dialogs
- Admin App Settings & Release Control
- Server Admin Permission Tests
- Architecture Docs & Runbooks
- Settings Tab & Release History
- Main App & Workspace Shell
- Cloud Run Staging Deployment Config
- iOS Native App & App Check
- Stage 5 Backup Firebase Config
- Admin Live Status & Home Tab
- Official Leave & Shift Swap Forms
- Stage 5 Backup Type Definitions
- Bureau Admin Modal
- Developer Feedback & API Client
- Stage 5 Backup App Shell
- Roster Table & Structure Studio
- Roster Bulk Action Controls
- Stage 5 Backup Roster Modals
- Android APK Build & Signing Script
- Native File & Share Services
- Official Paper Print & Signatures
- Roster Canvas Export & Preview
- Stage 5 Backup Roster Table
- Shift Engine & Calendar Core
- GitHub OTA Release Panel
- Security Shift Schedule & Holidays
- Firebase Client & Native App Check
- Admin Workspace UI Primitives
- Settings Backup & Voice Input
- Core TypeScript Domain Types
- Document & Schedule Viewer
- First Launch Auth Screen
- Shift Alarms & ICS Calendar Export
- Native & Web Voice Recognition
- Vite & PWA Build Config
- Stage 6.5 Shift & Backend Tests
- Staging Pre-deploy Verification
- Stage 5 Backup Admin & Notifications
- Stage 5 Backup Cloud Queries
- Dev & Capacitor CLI Dependencies
- Server APK & OTA Release Endpoints
- TypeScript App Compiler Config
- Stage 3 Service Integration Tests
- Server Invitations & Distributed Locks
- Personnel Picker & Reference Modals
- TypeScript Node Compiler Config
- Google Auth & Android Auth Bridge
- Native APK File Sheet
- 3D Interactive Earth Globe
- App Lifecycle & Capacitor Platform
- OTA Workflow Build Steps
- Profile Manager Modal
- Client OTA Bundle Installer
- GitHub Actions OTA Workflow
- PWA Web App Manifest
- Roster Customization & Viewport Zoom
- Stage 5 Backup Leave & Notes Cloud
- Staging Smoke Test Script
- Ephemeral Export & GCS Storage
- Themes & Solar Day/Night Calculation
- Report Photo Upload Utilities
- Live City Weather Service
- Stage 5 Backup Unit State Sync
- OTA Bundle Build Script
- Stage 5 Privacy Regression Tests
- Native APK Update Plugin Interface
- PWA Install & Online Status
- App Bootstrap & Font Assets
- Admin Security & Cloud Backup
- Calendar Tab Interactions
- In-Memory Firestore Test Mock
- Server Auth & Rate Limit Middleware
- Server Firestore REST Client
- App Update Banner UI
- Stage 5 Backup Operation Types
- Stage 5 Backup Admin Auth Helpers
- NPM Package Scripts
- Shift Statistics Tab
- Toast Notification System
- Firestore Operation Types
- Large Export Storage Adapter
- Swipe Tabs Navigation Hook
- Android MainActivity Bridge
- Package Firebase Overrides
- Kütahya Governorship Logo Asset
- 112 Call Center Login Visual
- Vardiya 112 Brand Logo Asset
- Stage 6.7 Staging Readiness Mocks
- Resilient Gemini AI Client
- Server Invitation Controller
- Swipeable Top Notification Pill
- Stage 5 Backup Profile Locks
- OTA Workflow Package Job
- OTA Workflow Triggers
- Official 112 Emergency Badge Asset
- OTA Runtime Entrypoint
- Firebase ID Token Verifier
- Stage 5 Backup Quick Note Modal
- ESLint Security Rules Config
- Admin Workspace Shell Helpers
- Server App Updates SSE Stream
- Root TypeScript Config
- iOS Capacitor SPM Package
- Staging GCP Setup Script

## God Nodes (most connected - your core abstractions)
1. `BureauAdminModal()` - 101 edges
2. `App()` - 86 edges
3. `ShiftRosterTableModal()` - 75 edges
4. `InstitutionUnitDoc` - 69 edges
5. `SettingsTab()` - 63 edges
6. `react` - 57 edges
7. `querySingleDayForGroup()` - 53 edges
8. `isSamePersonNameTR()` - 49 edges
9. `AppSettings` - 49 edges
10. `trDateFormatter()` - 46 edges

## Surprising Connections (you probably didn't know these)
- `handleSaveTableEntry()` --indirect_call--> `trDateFormatter()`  [INFERRED]
  backups/stage5/ShiftRosterTableModal.tsx → src/shiftEngine.ts
- `handleSave()` --indirect_call--> `trDateFormatter()`  [INFERRED]
  backups/stage5/QuickNoteModal.tsx → src/shiftEngine.ts
- `runStage5MigrationDryRun()` --calls--> `buildPersonLockKey()`  [EXTRACTED]
  scripts/stage5-migration-dry-run.ts → src/services/institutionUnitService.ts
- `main()` --calls--> `installVerifiedNativeApkFile()`  [EXTRACTED]
  scripts/test-app-update-system.ts → src/services/appUpdateService.ts
- `main()` --calls--> `setAppliedReleaseId()`  [EXTRACTED]
  scripts/test-app-update-system.ts → src/services/appUpdateService.ts

## Import Cycles
- 3-file cycle: `src/firebase.ts -> src/utils/nativeBridge.ts -> src/services/api/apiClient.ts -> src/firebase.ts`
- 4-file cycle: `src/firebase.ts -> src/utils/nativeBridge.ts -> src/services/audio/voiceInputService.ts -> src/services/api/apiClient.ts -> src/firebase.ts`
- 4-file cycle: `src/firebase.ts -> src/utils/nativeBridge.ts -> src/services/files/fileService.ts -> src/services/api/apiClient.ts -> src/firebase.ts`
- 4-file cycle: `src/firebase.ts -> src/utils/nativeBridge.ts -> src/services/permissions/permissionService.ts -> src/services/api/apiClient.ts -> src/firebase.ts`
- 5-file cycle: `src/firebase.ts -> src/utils/nativeBridge.ts -> src/services/audio/voiceInputService.ts -> src/services/files/fileService.ts -> src/services/api/apiClient.ts -> src/firebase.ts`
- 5-file cycle: `src/firebase.ts -> src/utils/nativeBridge.ts -> src/services/audio/voiceInputService.ts -> src/services/permissions/permissionService.ts -> src/services/api/apiClient.ts -> src/firebase.ts`

## Hyperedges (group relationships)
- **Stage 5 Personnel Data Separation & Migration Architecture** — stage5_data_migration_plan_data_separation_architecture, stage5_data_migration_plan_personnel_directory, stage5_data_migration_plan_roster_note_details, stage5_data_migration_plan_protected_storage_attachments, stage5_data_migration_plan_zero_loss_migration_phases [EXTRACTED 1.00]
- **Cloud Run Multi-Instance Security & Export Architecture** — docs_cloud_run_staging_runbook_multi_instance_scaling, docs_cloud_run_staging_runbook_distributed_rate_limit_and_replay, docs_cloud_run_staging_runbook_ephemeral_calendar_exports, docs_cloud_run_staging_runbook_token_revocation_check, docs_cloud_run_staging_runbook_app_check_verification [EXTRACTED 1.00]
- **Android Release Build & In-App APK Update Verification Flow** — docs_android_real_device_update_verification_signing_cert_preservation, docs_android_real_device_update_verification_gradle_release_build, docs_android_real_device_update_verification_vardiya_app_update_plugin, docs_android_real_device_update_verification_recovery_scenarios [EXTRACTED 1.00]

## Communities (126 total, 25 thin omitted)

### Community 0 - "Firestore Security Rules & Tests"
Cohesion: 0.05
Nodes (67): DIRTY_DOZEN_TESTS, DirtyDozenTestCase, HIERARCHICAL_SECURITY_RULE_TESTS, HierarchicalSecurityTestCase, firebase, @firebase/rules-unit-testing, makeValidAdminDoc(), makeValidUnitDoc() (+59 more)

### Community 1 - "Institution Unit Cloud Service"
Cohesion: 0.07
Nodes (79): handleReject(), handleFirestoreError(), usePersonalInbox(), addUnitAnnouncementToCloud(), addUnitRosterNoteToCloud(), advanceUnitLeaveRequestStageInCloud(), ALL_UNITS_ADMIN_ROLES, announcementChunkDataCache (+71 more)

### Community 2 - "Android Native APK Updater Plugin"
Cohesion: 0.05
Nodes (3): ExampleInstrumentedTest, VardiyaAppUpdatePlugin, ExampleUnitTest

### Community 3 - "Package Dependencies"
Cohesion: 0.05
Nodes (61): dependencies, @capacitor/app@^8.1.2, @capacitor/browser@^8.0.5, @capacitor/clipboard@^8.0.1, @capacitor-community/speech-recognition@^8.0.0, @capacitor/core@^8.6.3, @capacitor/filesystem@^8.1.6, @capacitor-firebase/app-check@^8.7.0 (+53 more)

### Community 4 - "Express Backend Server Core"
Cohesion: 0.03
Nodes (39): aiRateLimiter, ALLOWED_AUDIO_MIMES, ALLOWED_SCHEDULE_MIMES, apkUploadJsonParser, apkUploadRawParser, broadcastAppReleaseToConnectedClients(), canRunLocalApkBuild(), ConnectedUpdateSseClient (+31 more)

### Community 5 - "Stage 4 Admin UI Tests"
Cohesion: 0.05
Nodes (57): allUnits, ankaraAdmin, groupAdminGroup0, groupAdminGroup1, institutionAdminKutahya, main(), multiAssignmentAdmin, provinceAdminKutahya (+49 more)

### Community 6 - "App Update & Device Registry"
Cohesion: 0.10
Nodes (50): areServerManifestsSemanticallyEqual(), readDismissedUpdateKey(), UpdateSourceReason, useAppUpdate(), writeDismissedUpdateKey(), applyWebOrPwaLiveUpdate(), BuiltAndroidApkResult, cancelNativeApkDownload() (+42 more)

### Community 7 - "APK Signing & Update Tests"
Cohesion: 0.08
Nodes (47): assertVersionCodeNotDowngraded(), createApkReleaseMetadata(), parseVersionInfoFromManifest(), buildEphemeralV2SignedApk(), buildPlainZip(), crc32(), CRC_TABLE, createSharedGcsStorageMock() (+39 more)

### Community 8 - "Stage 5 Backup Unit Service"
Cohesion: 0.04
Nodes (31): AddAuthorizedAdminInput, AdminMutationRuntimeOptions, AdminPermissionHelperOptions, ALL_UNITS_ADMIN_ROLES, announcementChunkDataCache, cachedLoadedUnits, INSTITUTION_TYPES, InstitutionCategoryGroup (+23 more)

### Community 9 - "Stage 5 Migration & Privacy Dry Run"
Cohesion: 0.07
Nodes (46): CollectionClassificationBreakdown, DataIntegrityAnomaly, DryRunLeaveRequestCandidate, DryRunPersonnelCandidate, DryRunProfileLinkCandidate, DryRunRosterNoteCandidate, MigrationRecordClassification, parseGroupMemberNames() (+38 more)

### Community 10 - "Admin Portal Overview & Dialogs"
Cohesion: 0.14
Nodes (44): ServerAdminTestOverrides, ServerAdminVerificationResult, ConfirmDialogState, AdminHierarchyAssignmentPanelProps, AdminLiveStatusPanelProps, AdminOverviewSection(), AdminOverviewSectionProps, getInitials() (+36 more)

### Community 11 - "Admin App Settings & Release Control"
Cohesion: 0.08
Nodes (41): AdminAppSettingsSection(), handleBuildApkFlow(), handlePushUpdateToDevices(), handleUploadAndPublishApk(), handleVerifiedAdminApkDownload(), formatRelativeSeenTr(), getPlatformBadgeTr(), VerifiedApkSummary (+33 more)

### Community 12 - "Server Admin Permission Tests"
Cohesion: 0.12
Nodes (40): failed, results, SAMPLE_UNITS, TestResult, verifyServerAdminPermission(), filterVisibleSubordinateAdmins(), resolveAdminUiContext(), addAuthorizedAdminToCloud() (+32 more)

### Community 13 - "Architecture Docs & Runbooks"
Cohesion: 0.06
Nodes (26): Android Release Build & Real Device Update Verification Guide (Stage 6.9.4), VardiyaAppUpdatePlugin In-App APK Updater, Distributed Firestore Rate-Limit & Replay Protection, Cloud Run Staging & Safe Transition Runbook (Stage 6.7), Staging Provisioning & Verification Scripts, Firebase Auth Token Revocation Enforcement, Firebase In-App OTA Updates Guide, Mobile Auth, Persistence & Revocation Tests (MOB-AUTH) (+18 more)

### Community 14 - "Settings Tab & Release History"
Cohesion: 0.07
Nodes (38): APP_RELEASE_HISTORY, APP_VERSION_LABEL, AppReleaseBullet, AppReleaseNote, DeveloperInfoModalProps, isLeaveSelectionType(), isMultiDayNoteType(), LEAVE_SUB_TYPES (+30 more)

### Community 15 - "Main App & Workspace Shell"
Cohesion: 0.10
Nodes (39): App(), ImpersonatedPersonnelSession, loadStoredImpersonatedPersonnel(), AdminWorkspaceView, mapAdminSectionToWorkspaceView(), MainAppSkeleton(), BuiltInTestModal(), handleRerun() (+31 more)

### Community 16 - "Cloud Run Staging Deployment Config"
Cohesion: 0.05
Nodes (41): autoscaling.knative.dev/maxScale, autoscaling.knative.dev/minScale, run.googleapis.com/cpu-throttling, run.googleapis.com/ingress, run.googleapis.com/launch-stage, run.googleapis.com/startup-cpu-boost, apiVersion, env (+33 more)

### Community 17 - "iOS Native App & App Check"
Cohesion: 0.06
Nodes (8): Capacitor, FirebaseAppCheck, FirebaseCore, GoogleSignIn, AppDelegate, VardiyaAppCheckProviderFactory, SceneDelegate, UIKit

### Community 18 - "Stage 5 Backup Firebase Config"
Cohesion: 0.08
Nodes (32): app, auth, clearDriveAccessToken(), connectGoogleDriveWithOAuth(), db, DEFAULT_DRIVE_PUBLISHER_EMAIL, driveOAuthAuth, ensureDriveAccessToken() (+24 more)

### Community 19 - "Admin Live Status & Home Tab"
Cohesion: 0.20
Nodes (35): AdminLiveStatusPanel(), sanitizeNonSecurityUnit(), unitNotesCache, handleCopyMonthText(), formatCompactPersonCardName(), formatTRClockPhrase(), getTurkishLocativeSuffix(), HomeTab() (+27 more)

### Community 20 - "Official Leave & Shift Swap Forms"
Cohesion: 0.11
Nodes (34): handleAdminDraftPaperAction(), cleanLeaveDetailText(), downloadOfficialPaperHtml(), downloadOfficialPaperPng(), LeaveCategoryKey, LeaveDocumentTemplate, OfficialLeaveFormData, OfficialSwapFormData (+26 more)

### Community 21 - "Stage 5 Backup Type Definitions"
Cohesion: 0.06
Nodes (35): AdminAuthorityRole, AdminHierarchyTier, AdminPermissionKey, AdminScopedAssignment, AppRoleMode, AppSettings, AppThemeId, AuthorizedAdminDoc (+27 more)

### Community 22 - "Bureau Admin Modal"
Cohesion: 0.10
Nodes (32): BureauAdminModal(), applySelectedCategory(), formatFriendlyError(), getAdminDraftPaperMeta(), handleAddAuthorizedAdmin(), handleApplyCustomCategory(), handleAutoSuggestIdentity(), handleChangeGroupCount() (+24 more)

### Community 23 - "Developer Feedback & API Client"
Cohesion: 0.11
Nodes (30): CATEGORY_OPTIONS, handleSubmit(), DeveloperFeedbackCardProps, API_ENDPOINTS, API_TIMEOUTS, AppEnvironment, DEFAULT_CLOUD_API_BASE, getAppEnvironment() (+22 more)

### Community 24 - "Stage 5 Backup App Shell"
Cohesion: 0.06
Nodes (7): App(), ImpersonatedPersonnelSession, loadStoredImpersonatedPersonnel(), signOutBureau(), InstitutionUnitDoc, NoteItem, UserProfile

### Community 25 - "Roster Table & Structure Studio"
Cohesion: 0.08
Nodes (19): MainAppSkeletonProps, RosterTableSkeleton(), RosterStructureStudioModal(), ShiftRosterTableModal(), buildRosterCanvasAsync(), clearBulkSelection(), handleCommitInlineRename(), handleCopyBulkSelection() (+11 more)

### Community 26 - "Roster Bulk Action Controls"
Cohesion: 0.11
Nodes (31): BulkCellActionType, QuickCellActionType, RosterBulkActionBar(), RosterBulkActionBarProps, RosterDaySummary, CELL_HIGHLIGHT_SWATCHES, CELL_HIGHLIGHTS_STORAGE_KEY, CellState (+23 more)

### Community 27 - "Stage 5 Backup Roster Modals"
Cohesion: 0.07
Nodes (4): LEAVE_SUB_TYPES, LeaveSubType, QuickNoteModalProps, ShiftRosterTableModalProps

### Community 28 - "Android APK Build & Signing Script"
Cohesion: 0.09
Nodes (30): APK_DIR, APK_PATH, APK_SIG_BLOCK_MAGIC, buildV1SignatureFiles(), buildZipArchive(), CERT_PATH, computeApkV2Digest(), crc32() (+22 more)

### Community 29 - "Native File & Share Services"
Cohesion: 0.11
Nodes (25): handleOpenOrDownloadAttachment(), canvasToPngBlob(), captureElementAsPng(), deliverPdfBlob(), deliverPngBlob(), DomToImageWithImpl, isValidPngBlob(), resolveCaptureBgColor() (+17 more)

### Community 30 - "Official Paper Print & Signatures"
Cohesion: 0.20
Nodes (29): react-dom, handleAddOfficialRosterRecord(), OfficialLeavePetitionPaper, OfficialShiftSwapPaper, printOfficialPaperElement(), renderSignatureVisual(), LEAVE_SUB_TYPES, LeaveSubType (+21 more)

### Community 31 - "Roster Canvas Export & Preview"
Cohesion: 0.12
Nodes (28): RosterExportPreviewModal(), FOOTER_BG_PRESETS, buildRowRuns(), CanvasRosterCell, CanvasRosterDay, CanvasRosterRow, CanvasRosterStyleOptions, computeDefaultSignatureDate() (+20 more)

### Community 32 - "Stage 5 Backup Roster Table"
Cohesion: 0.10
Nodes (16): ShiftRosterTableModal(), buildRosterCanvasAsync(), clearBulkSelection(), handleBulkCellsAction(), handleCommitInlineRename(), handleExportTablePdf(), handleExportTablePng(), handleInlineMoveMember() (+8 more)

### Community 33 - "Shift Engine & Calendar Core"
Cohesion: 0.11
Nodes (26): handleTransferMemberGroup(), MONTH_NAMES_TR, WEEKDAYS, buildTechnicalLeaveSpans(), EffectiveGroupMemberItem, EffectiveGroupMembersResult, findWorkerGroupIdxInSettings(), foldTurkishToAsciiLower() (+18 more)

### Community 34 - "GitHub OTA Release Panel"
Cohesion: 0.17
Nodes (26): GithubReleasePanel(), run(), Props, auth, notifyServerAppReleaseBroadcast(), fetchGithubCandidate(), get(), GithubCandidate (+18 more)

### Community 35 - "Security Shift Schedule & Holidays"
Cohesion: 0.13
Nodes (26): advanceSecuritySlot(), extractSecurityLeaveSpans(), getSecurityBaseNightGroup(), isoToUtcDayNum(), normalizeSecuritySlotType(), resolveSecurityDaySchedule(), baseNight(), findLongLeave() (+18 more)

### Community 36 - "Firebase Client & Native App Check"
Cohesion: 0.10
Nodes (21): app, ensureNativeAppCheckInitialized(), envStr(), firebaseConfig, FirestoreErrorInfo, getAppCheckDiagnosticInfo(), GOOGLE_OAUTH_CLIENT_ID, googleProvider (+13 more)

### Community 37 - "Admin Workspace UI Primitives"
Cohesion: 0.10
Nodes (22): lucide-react, react, AdminConfirmDialog(), AdminConfirmDialogProps, OverviewTargetSection, NAV_GROUP_LABELS, NavGroupKey, VIEW_LABELS (+14 more)

### Community 38 - "Settings Backup & Voice Input"
Cohesion: 0.20
Nodes (27): SettingsTab(), abortAllVoiceSessions(), appendPeopleToGroup(), applyBackupPayload(), buildBackupPayload(), cleanupMediaStream(), cleanupNativeSpeech(), clearVoiceTimers() (+19 more)

### Community 39 - "Core TypeScript Domain Types"
Cohesion: 0.08
Nodes (25): ApproveManualPersonnelLinkInput, ConsumePersonnelInvitationInput, CreatePersonnelInvitationInput, CreatePersonnelInvitationResult, DeveloperFeedbackDoc, DeveloperFeedbackStatus, EffectiveAdminPermissionResolution, GroupCycleMode (+17 more)

### Community 40 - "Document & Schedule Viewer"
Cohesion: 0.13
Nodes (20): clampZoom(), dataUrlToUint8Array(), decodeTextFromDataUrl(), detectDocumentKind(), DetectedDocKind, DocumentViewerModal(), DocumentViewerModalProps, getTouchDistance() (+12 more)

### Community 41 - "First Launch Auth Screen"
Cohesion: 0.14
Nodes (21): AuthMethodTab, CredentialsSubMode, deriveWorkerDisplayNameFromUser(), FirstLaunchAuthScreen(), clearCredentials(), handleCredentialsSubmit(), handleForgotPassword(), handleSignOutAccount() (+13 more)

### Community 42 - "Shift Alarms & ICS Calendar Export"
Cohesion: 0.18
Nodes (23): RFC-5545, buildGoogleCalendarShiftUrl(), downloadICSFile(), exportMonthlyShiftsWithNativeAlarmICS(), findNextUpcomingShiftForUser(), format2(), formatICSDateLocal(), formatICSDateUTC() (+15 more)

### Community 43 - "Native & Web Voice Recognition"
Cohesion: 0.18
Nodes (19): acquireMicrophoneStream(), ensureMicrophoneAccess(), getNativeSpeechRecognitionPlugin(), getVoiceInputCapabilities(), getWebSpeechRecognitionCtor(), VoiceInputCapabilities, CoordinatesResult, fetchApproximateLocationByIp() (+11 more)

### Community 44 - "Vite & PWA Build Config"
Cohesion: 0.10
Nodes (13): @tailwindcss/vite@^4.0.0, vite@^6.1.0, vite-plugin-pwa@^2.0.0, @vitejs/plugin-react@^4.3.4, @tailwindcss/vite, vite, vite-plugin-pwa, @vitejs/plugin-react (+5 more)

### Community 45 - "Stage 6.5 Shift & Backend Tests"
Cohesion: 0.17
Nodes (16): assert(), assertEq(), make112Settings(), make24HourSettings(), makeBaseUnitDoc(), makeSecuritySettings(), makeTechnicalSettings(), runStage65Suite() (+8 more)

### Community 46 - "Staging Pre-deploy Verification"
Cohesion: 0.10
Nodes (18): capConfig, dockerfile, firebaserc, firebasercPath, firebaseTs, hasGcloud, infoPlistPath, lifecycle (+10 more)

### Community 47 - "Stage 5 Backup Admin & Notifications"
Cohesion: 0.17
Nodes (18): addAuthorizedAdminToCloud(), canAdminManageUnit(), emitPersonnelGroupChangeNotifications(), encodeGroupCycleModeForFirestore(), ensureHHMM(), makeSafeDocId(), migrateTransferredPersonnelRecordsInCloud(), pickTestAdminPersonnelFallback() (+10 more)

### Community 48 - "Stage 5 Backup Cloud Queries"
Cohesion: 0.14
Nodes (20): clearUnitAnnouncementSummaryInCloud(), deleteUnitAnnouncementFromCloud(), deleteUnitRosterNoteFromCloud(), fetchAllUnitsFromServer(), fetchMyAdminDocFromServer(), getActiveDb(), isRemovedExternalInstitutionType(), manageUnitShiftGroupInCloud() (+12 more)

### Community 49 - "Dev & Capacitor CLI Dependencies"
Cohesion: 0.10
Nodes (20): devDependencies, @capacitor/android@^8.6.3, @capacitor/cli@^8.6.3, @capacitor/ios@^8.6.3, @firebase/rules-unit-testing@^6.0.0, tailwindcss@^4.0.0, @types/dom-to-image@^2.6.7, @types/react@^19.0.8 (+12 more)

### Community 50 - "Server APK & OTA Release Endpoints"
Cohesion: 0.22
Nodes (19): buildPublicHttpsUrlForRequest(), getExtraAllowedApkHostsFromEnvAndRequest(), handleApkDownload(), handleOtaBundleDownload(), inspectLocalApkIfPresent(), inspectLocalOtaIfPresent(), readLocalReleaseMetadataCompanion(), readServerAppVersionManifest() (+11 more)

### Community 51 - "TypeScript App Compiler Config"
Cohesion: 0.11
Nodes (18): compilerOptions, allowImportingTsExtensions, isolatedModules, jsx, lib, module, moduleDetection, moduleResolution (+10 more)

### Community 52 - "Stage 3 Service Integration Tests"
Cohesion: 0.20
Nodes (17): activateCallerContext(), expectServiceRejection(), getAuthenticatedDb(), main(), results, runScenario(), seedBaseUnits(), TestResult (+9 more)

### Community 53 - "Server Invitations & Distributed Locks"
Cohesion: 0.18
Nodes (13): buildPersonLockKey(), clampServerText(), checkDistributedRateLimit(), claimDistributedReplayNonce(), runFirestoreTxWithContentionRetry(), evictBoundedTtlMap(), generateSecureInvitationToken(), isGenericGroupLabel() (+5 more)

### Community 54 - "Personnel Picker & Reference Modals"
Cohesion: 0.21
Nodes (15): getInitials(), normalizeTR(), PersonnelPanelPickerModal(), PersonnelPanelPickerModalProps, RosterPersonRow, ReferenceModalPreviewRow, RosterReferenceAndPickerModals(), applyUnitDocToLocalState() (+7 more)

### Community 55 - "TypeScript Node Compiler Config"
Cohesion: 0.12
Nodes (16): compilerOptions, allowImportingTsExtensions, isolatedModules, lib, module, moduleDetection, moduleResolution, noEmit (+8 more)

### Community 56 - "Google Auth & Android Auth Bridge"
Cohesion: 0.20
Nodes (15): @capacitor-firebase/authentication@^8.7.0, @capacitor-firebase/authentication, handleDirectGoogleLogin(), AndroidChromeAuthBridgeOverlay(), AndroidChromeAuthBridgeOverlayProps, VardiyaGoogleAuthCard(), formatFriendlyAuthError(), handlePopupLogin() (+7 more)

### Community 57 - "Native APK File Sheet"
Cohesion: 0.22
Nodes (14): formatFileSize(), NativeApkFileSheet(), handleClose(), handleCopyContent(), handleDirectDownload(), handleDirectShare(), handleOpenExternalAction(), NativeApkFileSheetProps (+6 more)

### Community 58 - "3D Interactive Earth Globe"
Cohesion: 0.17
Nodes (15): configureSeamlessTexture(), createPinLabelTexture(), disposeEarthTextures(), ensureMoonSpriteLoaded(), getEarthTextures(), GlobeOtherUnitDutyRow, latLngToEarthVector3(), _pinLocalNormal (+7 more)

### Community 59 - "App Lifecycle & Capacitor Platform"
Cohesion: 0.17
Nodes (10): useAndroidBackButton(), useAppLifecycle(), CapacitorPluginHandle, CapacitorWindow, isSafeExternalHttpUrl(), PlatformInfo, RuntimePlatform, subscribeAppLifecycle() (+2 more)

### Community 60 - "OTA Workflow Build Steps"
Cohesion: 0.16
Nodes (14): steps, steps, name, run, uses, with, cache, if-no-files-found (+6 more)

### Community 61 - "Profile Manager Modal"
Cohesion: 0.18
Nodes (10): AVATAR_BG_CLASSES, ProfileManagerModal(), buildRefHistoryForGroup(), handleConfirmAndSaveProfile(), handleQuickApproveExistingProfileMatch(), findMemberInUnit(), doTokenListsStrictlyMatch(), verifyGoogleAccountMatchesPerson() (+2 more)

### Community 62 - "Client OTA Bundle Installer"
Cohesion: 0.27
Nodes (13): ActiveOtaRuntimeMeta, clearInstalledOtaBundle(), computeSha256Hex(), decompressGzipToString(), hasIndexedDb(), InstalledOtaBundleRecord, installVerifiedOtaArchive(), openOtaDb() (+5 more)

### Community 63 - "GitHub Actions OTA Workflow"
Cohesion: 0.17
Nodes (12): concurrency, cancel-in-progress, group, jobs, stage, name, permissions, contents (+4 more)

### Community 64 - "PWA Web App Manifest"
Cohesion: 0.15
Nodes (12): background_color, description, display, icons, id, lang, name, orientation (+4 more)

### Community 65 - "Roster Customization & Viewport Zoom"
Cohesion: 0.23
Nodes (11): OfficialDocSignaturePrefs, RosterMode, TableThemeMode, TableVisualPrefs, RosterToolsAndCustomizationSheets(), RosterToolsAndCustomizationSheetsProps, MAX_ZOOM_MULT, MIN_ZOOM_MULT (+3 more)

### Community 66 - "Stage 5 Backup Leave & Notes Cloud"
Cohesion: 0.29
Nodes (12): addUnitAnnouncementToCloud(), addUnitRosterNoteRangeToCloud(), addUnitRosterNoteToCloud(), advanceUnitLeaveRequestStageInCloud(), approveUnitLeaveRequestInCloud(), clampString(), ensureISODate(), getActiveCloudAuthUser() (+4 more)

### Community 67 - "Staging Smoke Test Script"
Cohesion: 0.21
Nodes (9): args, baseUrl, buildValidLargePdf(), buildValidLargePng(), hostname, record(), records, run() (+1 more)

### Community 68 - "Ephemeral Export & GCS Storage"
Cohesion: 0.32
Nodes (12): getActiveStorageBucketName(), isAiStudioPreviewRuntime(), isGcsSignedUrlRedirectEnabled(), isRealCloudRunDeployment(), persistSharedEphemeralExport(), readSharedEphemeralExport(), readSharedEphemeralExportMetadata(), resolveAppReleaseStorageAdapter() (+4 more)

### Community 69 - "Themes & Solar Day/Night Calculation"
Cohesion: 0.23
Nodes (9): Real3DEarthProps, calculateSunTimes(), computeSolarEventLocalHours(), normalizeThemeId(), resolveEffectiveThemeId(), SunTimesInfo, THEME_PRESETS, ThemePreset (+1 more)

### Community 70 - "Report Photo Upload Utilities"
Cohesion: 0.29
Nodes (10): handleFilePicked(), ReportPhotoUploadBoxProps, estimateDataUrlBytes(), formatBytesTR(), loadImageElement(), MAX_REPORT_PHOTO_DATA_URL_LENGTH, prepareReportPhotoAttachment(), readFileAsDataUrl() (+2 more)

### Community 71 - "Live City Weather Service"
Cohesion: 0.29
Nodes (11): getCapacitorPlugins(), describeWeatherCode(), fetchJsonWithTimeout(), fetchLiveWeatherForCity(), inFlightRequests, LiveWeatherInfo, mapWttrCodeToWmo(), parseOpenMeteoResponse() (+3 more)

### Community 72 - "Stage 5 Backup Unit State Sync"
Cohesion: 0.20
Nodes (11): applyUnitDocToLocalState(), convertCloudNotesToLocalNotes(), detectPersonnelGroupChanges(), findMemberInUnit(), findPersonnelUnitMatch(), isGenericGroupLabel(), mergePersonnelGroupChanges(), normalizeGroupCycleMode() (+3 more)

### Community 73 - "OTA Bundle Build Script"
Cohesion: 0.18
Nodes (9): body, builtAt, bytes, chunks, css, identity, js, manifest (+1 more)

### Community 74 - "Stage 5 Privacy Regression Tests"
Cohesion: 0.33
Nodes (9): assertEq(), makeAdminDoc(), makeLeaveRequestDoc(), makePersonnelDirectoryDoc(), makePrivateDetailDoc(), makeUnitDoc(), makeUserProfile(), runStage5PrivacySuite() (+1 more)

### Community 76 - "PWA Install & Online Status"
Cohesion: 0.27
Nodes (6): OfflineIndicator(), PWAInstallButton(), PWAInstallButtonProps, useOnlineStatus(), BeforeInstallPromptEvent, usePWAInstall()

### Community 77 - "App Bootstrap & Font Assets"
Cohesion: 0.25
Nodes (7): @fontsource/jetbrains-mono@^5.3.1, @fontsource/outfit@^5.3.1, @fontsource/plus-jakarta-sans@^5.3.1, @fontsource/jetbrains-mono, @fontsource/outfit, @fontsource/plus-jakarta-sans, bootstrapApplication()

### Community 78 - "Admin Security & Cloud Backup"
Cohesion: 0.28
Nodes (7): AdminSecurityDataSection(), buildBackupPayload(), handleCopyBackup(), handleDownloadBackup(), handleExportCloudBackup(), handleSelectCloudBackupFile(), downloadBackupAsJsonFile()

### Community 79 - "Calendar Tab Interactions"
Cohesion: 0.28
Nodes (4): CalendarTab(), clearLongPressTimer(), handleDayPointerDown(), handleDayPointerUpOrCancel()

### Community 80 - "In-Memory Firestore Test Mock"
Cohesion: 0.36
Nodes (3): createInMemoryFirestoreMock(), cloneDoc(), makeDocRef()

### Community 81 - "Server Auth & Rate Limit Middleware"
Cohesion: 0.29
Nodes (8): createRateLimiter(), getClientIp(), hashIpForAudit(), isAppCheckEnforced(), logSecurityEvent(), requireAdminPermission(), requireAppCheckIfEnforced(), requireFirebaseAuth()

### Community 82 - "Server Firestore REST Client"
Cohesion: 0.36
Nodes (8): fetchActiveAppMetaReleaseDoc(), fetchAdminDocViaFirestoreRest(), fetchUnitDocViaFirestoreRest(), getActiveFirebaseProjectId(), getFirestoreRestBaseUrl(), isStagingServerRuntime(), parseFirestoreRestFields(), parseFirestoreRestValue()

### Community 83 - "App Update Banner UI"
Cohesion: 0.32
Nodes (6): AdminAppSettingsSectionProps, AppUpdateBanner(), AppUpdateBannerProps, getPhaseLabel(), AppUpdatePhase, AppUpdateState

### Community 84 - "Stage 5 Backup Operation Types"
Cohesion: 0.29
Nodes (7): OperationType, CREATE, DELETE, GET, LIST, UPDATE, WRITE

### Community 85 - "Stage 5 Backup Admin Auth Helpers"
Cohesion: 0.38
Nodes (7): canAccessAdminPortal(), canAdminCreateInstitutionCategory(), canManageSubordinateAdmins(), getAdminAllowedInstitutionTypes(), hasAllUnitsAdminAccess(), isGroupSupervisorOnlyAdmin(), resolveHelperAuthUser()

### Community 86 - "NPM Package Scripts"
Cohesion: 0.29
Nodes (7): scripts, build, build:apk, cap:sync, dev, lint, start

### Community 87 - "Shift Statistics Tab"
Cohesion: 0.33
Nodes (4): MONTH_NAMES_TR, StatsTab(), WEEKDAYS_LONG, formatTimeHHMM()

### Community 89 - "Firestore Operation Types"
Cohesion: 0.29
Nodes (7): OperationType, CREATE, DELETE, GET, LIST, UPDATE, WRITE

### Community 91 - "Swipe Tabs Navigation Hook"
Cohesion: 0.40
Nodes (4): useSwipeTabs(), finishHorizontalSwipe(), setGlobalSwipingFlag(), UseSwipeTabsOptions

### Community 93 - "Package Firebase Overrides"
Cohesion: 0.40
Nodes (5): firebase, firebase, overrides, @capacitor-firebase/app-check, @capacitor-firebase/authentication

### Community 94 - "Kütahya Governorship Logo Asset"
Cohesion: 0.50
Nodes (5): Stylized Gold Monument and Spire Silhouette, T.C. Kütahya Valiliği Official Logo, T.C. Kütahya Valiliği (Governorship of Kütahya), Gold-on-White Oval Institutional Seal Layout, Turkish Crescent and Star Motif

### Community 95 - "112 Call Center Login Visual"
Cohesion: 0.70
Nodes (5): 112 Acil Çağrı Dispatch Operators, 112 Call Center Login Hero Visual (login-112-callcenter.png), Dark Noir Lighting with Diagonal Red Light Streaks, Glowing Red 112 Acil Çağrı Wall Emblem, Multi-Monitor Emergency Dispatch Workstations

### Community 96 - "Vardiya 112 Brand Logo Asset"
Cohesion: 0.60
Nodes (5): Vardiya 112 App Logo, Black, Red, and White Emergency Color Palette, Red ECG Heartbeat Pulse Line, Red Emergency Siren Beacon, VARDİYA 112 Wordmark

### Community 98 - "Resilient Gemini AI Client"
Cohesion: 0.60
Nodes (4): GeminiApiHttpError, generateGeminiContentResilient(), invokeOnce(), getGenAIClient()

### Community 102 - "Stage 5 Backup Profile Locks"
Cohesion: 0.67
Nodes (4): buildPersonLockKey(), claimUnitProfileLockInCloud(), findProfileLockForPerson(), isPersonLockedByAnotherUser()

### Community 103 - "OTA Workflow Package Job"
Cohesion: 0.50
Nodes (4): package, if, runs-on, timeout-minutes

### Community 104 - "OTA Workflow Triggers"
Cohesion: 0.50
Nodes (4): on, push, workflow_dispatch, branches

### Community 105 - "Official 112 Emergency Badge Asset"
Cohesion: 0.67
Nodes (4): ACİL ÇAĞRI Text Banner, Official 112 Acil Çağrı Badge, 112 Emergency Number, Turkish 112 Emergency Call Service

### Community 107 - "Firebase ID Token Verifier"
Cohesion: 0.50
Nodes (4): decodeBase64UrlJson(), getGooglePublicCerts(), isRevocationCheckEnabled(), verifyFirebaseIdToken()

### Community 108 - "Stage 5 Backup Quick Note Modal"
Cohesion: 1.00
Nodes (3): QuickNoteModal(), buildLocalNoteRange(), handleSave()

### Community 111 - "Server App Updates SSE Stream"
Cohesion: 1.00
Nodes (3): subscribeToServerAppUpdates(), cleanupSource(), connect()

## Knowledge Gaps
- **30 isolated node(s):** `CREATE`, `UPDATE`, `DELETE`, `LIST`, `GET` (+25 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 811 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **25 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `firebase` connect `Firestore Security Rules & Tests` to `Institution Unit Cloud Service`, `Package Dependencies`, `Express Backend Server Core`, `App Update & Device Registry`, `Stage 5 Backup Unit Service`, `Stage 5 Migration & Privacy Dry Run`, `Admin Portal Overview & Dialogs`, `Admin App Settings & Release Control`, `Settings Tab & Release History`, `Main App & Workspace Shell`, `Stage 5 Backup Firebase Config`, `Stage 5 Backup App Shell`, `Roster Bulk Action Controls`, `Stage 5 Backup Roster Modals`, `Official Paper Print & Signatures`, `GitHub OTA Release Panel`, `Firebase Client & Native App Check`, `Admin Workspace UI Primitives`, `Document & Schedule Viewer`, `First Launch Auth Screen`, `Stage 6.5 Shift & Backend Tests`, `Stage 3 Service Integration Tests`, `Google Auth & Android Auth Bridge`, `Profile Manager Modal`, `Stage 5 Privacy Regression Tests`?**
  _High betweenness centrality (0.186) - this node is a cross-community bridge._
- **What connects `CREATE`, `UPDATE`, `DELETE` to the rest of the system?**
  _30 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Firestore Security Rules & Tests` be split into smaller, more focused modules?**
  _Cohesion score 0.05311542390194075 - nodes in this community are weakly interconnected._
- **Why does `react` connect `Admin Workspace UI Primitives` to `Package Dependencies`, `Stage 4 Admin UI Tests`, `App Update & Device Registry`, `Admin Portal Overview & Dialogs`, `Admin App Settings & Release Control`, `Settings Tab & Release History`, `Main App & Workspace Shell`, `Admin Live Status & Home Tab`, `Official Leave & Shift Swap Forms`, `Developer Feedback & API Client`, `Stage 5 Backup App Shell`, `Roster Table & Structure Studio`, `Roster Bulk Action Controls`, `Stage 5 Backup Roster Modals`, `Native File & Share Services`, `Official Paper Print & Signatures`, `Roster Canvas Export & Preview`, `Shift Engine & Calendar Core`, `GitHub OTA Release Panel`, `Document & Schedule Viewer`, `First Launch Auth Screen`, `Personnel Picker & Reference Modals`, `Google Auth & Android Auth Bridge`, `Native APK File Sheet`, `3D Interactive Earth Globe`, `App Lifecycle & Capacitor Platform`, `Profile Manager Modal`, `Roster Customization & Viewport Zoom`, `Report Photo Upload Utilities`, `PWA Install & Online Status`, `App Bootstrap & Font Assets`, `App Update Banner UI`, `Shift Statistics Tab`, `Swipe Tabs Navigation Hook`, `OTA Runtime Entrypoint`?**
  _High betweenness centrality (0.060) - this node is a cross-community bridge._
- **Should `Institution Unit Cloud Service` be split into smaller, more focused modules?**
  _Cohesion score 0.07228915662650602 - nodes in this community are weakly interconnected._
- **Why does `ShiftRosterTableModal()` connect `Stage 5 Backup Roster Table` to `Stage 5 Backup Roster Modals`?**
  _High betweenness centrality (0.036) - this node is a cross-community bridge._
- **Should `Android Native APK Updater Plugin` be split into smaller, more focused modules?**
  _Cohesion score 0.05311871227364185 - nodes in this community are weakly interconnected._