# Graph Report - Vardiya112-React  (2026-12-22)

## Corpus Check
- 169 files · ~465,015 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 37 file(s) not represented in the graph (top: (none) 12, .xml 3, .rules 3)

## Summary
- 2555 nodes · 7342 edges · 125 communities (98 shown, 27 thin omitted)
- Extraction: 100% EXTRACTED · 0% INFERRED · 0% AMBIGUOUS · INFERRED: 24 edges (avg confidence: 0.84)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `e01b0ce9`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- Firestore Security Rules & Tests
- Institution Unit Cloud Service
- Android Native APK Updater Plugin
- Package Dependencies
- Express Backend Server Core
- AdminSecurityDataSection.tsx
- App Update & Device Registry
- APK Signing & Update Tests
- Stage 5 Backup Unit Service
- Stage 5 Migration & Privacy Dry Run
- react
- AdminAppSettingsSection.tsx
- Server Admin Permission Tests
- Architecture Docs & Runbooks
- SignaturePadBox.tsx
- Main App & Workspace Shell
- Cloud Run Staging Deployment Config
- iOS Native App & App Check
- Stage 5 Backup Firebase Config
- Admin Live Status & Home Tab
- components/QuickNoteModal.tsx
- Stage 5 Backup Type Definitions
- BureauAdminModal
- Developer Feedback & API Client
- Stage 5 Backup App Shell
- Roster Table & Structure Studio
- Roster Bulk Action Controls
- Stage 5 Backup Roster Modals
- Android APK Build & Signing Script
- Native File & Share Services
- trDateFormatter
- Roster Canvas Export & Preview
- Stage 5 Backup Roster Table
- RosterReferenceAndPickerModals.tsx
- GitHub OTA Release Panel
- Security Shift Schedule & Holidays
- Firebase Client & Native App Check
- InstitutionUnitDoc
- Settings Backup & Voice Input
- Core TypeScript Domain Types
- DocumentViewerModal.tsx
- First Launch Auth Screen
- Shift Alarms & ICS Calendar Export
- Native & Web Voice Recognition
- Vite & PWA Build Config
- test-stage65-integrity-shifts-backend.ts
- Staging Pre-deploy Verification
- Stage 5 Backup Admin & Notifications
- Stage 5 Backup Cloud Queries
- Dev & Capacitor CLI Dependencies
- resolveEffectiveServerVersionManifest
- TypeScript App Compiler Config
- Stage 3 Service Integration Tests
- Server Invitations & Distributed Locks
- AdminHierarchyAssignmentPanel.tsx
- TypeScript Node Compiler Config
- isCapacitorNative
- useShare.ts
- 3D Interactive Earth Globe
- platformService.ts
- with
- ProfileManagerModal
- Client OTA Bundle Installer
- index.ts
- PWA Web App Manifest
- Roster Customization & Viewport Zoom
- Stage 5 Backup Leave & Notes Cloud
- Staging Smoke Test Script
- test-firestore-emulator.ts
- RosterBulkActionBar.tsx
- deviceRegistryService.ts
- weather.ts
- Stage 5 Backup Unit State Sync
- OTA Bundle Build Script
- privateAttachmentService.ts
- Native APK Update Plugin Interface
- wrapNativeSpeechPlugin
- isSamePersonNameTR
- AdminHierarchyAssignmentPanel
- BureauAdminModal.tsx
- In-Memory Firestore Test Mock
- verifyFirebaseIdToken
- resolveAuthoritativeAdminFirestore
- AppUpdateBanner.tsx
- Stage 5 Backup Operation Types
- Stage 5 Backup Admin Auth Helpers
- NPM Package Scripts
- themes.ts
- ToastNotification
- Firestore Operation Types
- Large Export Storage Adapter
- Swipe Tabs Navigation Hook
- Android MainActivity Bridge
- Package Firebase Overrides
- Kütahya Governorship Logo Asset
- 112 Call Center Login Visual
- Vardiya 112 Brand Logo Asset
- fetchActiveAppMetaReleaseDoc
- Resilient Gemini AI Client
- Server Invitation Controller
- defaultOverrides
- Stage 5 Backup Profile Locks
- SwipeableTimedTopPill
- ensureSigningCredentials
- Official 112 Emergency Badge Asset
- OTA Runtime Entrypoint
- AdminWorkspaceShell
- Stage 5 Backup Quick Note Modal
- ESLint Security Rules Config
- canvasToA4LandscapePdfBlob
- Root TypeScript Config
- iOS Capacitor SPM Package
- Staging GCP Setup Script

## God Nodes (most connected - your core abstractions)
1. `BureauAdminModal()` - 108 edges
2. `App()` - 86 edges
3. `ShiftRosterTableModal()` - 76 edges
4. `InstitutionUnitDoc` - 69 edges
5. `SettingsTab()` - 63 edges
6. `react` - 61 edges
7. `querySingleDayForGroup()` - 53 edges
8. `isSamePersonNameTR()` - 51 edges
9. `AppSettings` - 49 edges
10. `AuthorizedAdminDoc` - 46 edges

## Surprising Connections (you probably didn't know these)
- `handleSaveTableEntry()` --indirect_call--> `trDateFormatter()`  [INFERRED]
  backups/stage5/ShiftRosterTableModal.tsx → src/shiftEngine.ts
- `handleSave()` --indirect_call--> `trDateFormatter()`  [INFERRED]
  backups/stage5/QuickNoteModal.tsx → src/shiftEngine.ts
- `ServerAdminVerificationResult` --references--> `AdminPermissionKey`  [EXTRACTED]
  server.ts → src/types.ts
- `runStage641Suite()` --calls--> `claimUnitProfileLockInCloud()`  [EXTRACTED]
  scripts/test-stage641-identity-invitation.ts → src/services/institutionUnitService.ts
- `runStage641Suite()` --calls--> `saveUserCloudProfileToCloud()`  [EXTRACTED]
  scripts/test-stage641-identity-invitation.ts → src/services/institutionUnitService.ts

## Import Cycles
- None detected.

## Hyperedges (group relationships)
- **Android Release Build & In-App APK Update Verification Flow** — docs_android_real_device_update_verification_signing_cert_preservation, docs_android_real_device_update_verification_gradle_release_build, docs_android_real_device_update_verification_vardiya_app_update_plugin, docs_android_real_device_update_verification_recovery_scenarios [EXTRACTED 1.00]
- **Cloud Run Multi-Instance Security & Export Architecture** — docs_cloud_run_staging_runbook_multi_instance_scaling, docs_cloud_run_staging_runbook_distributed_rate_limit_and_replay, docs_cloud_run_staging_runbook_ephemeral_calendar_exports, docs_cloud_run_staging_runbook_token_revocation_check, docs_cloud_run_staging_runbook_app_check_verification [EXTRACTED 1.00]
- **Stage 5 Personnel Data Separation & Migration Architecture** — stage5_data_migration_plan_data_separation_architecture, stage5_data_migration_plan_personnel_directory, stage5_data_migration_plan_roster_note_details, stage5_data_migration_plan_protected_storage_attachments, stage5_data_migration_plan_zero_loss_migration_phases [EXTRACTED 1.00]

## Communities (125 total, 27 thin omitted)

### Community 0 - "Firestore Security Rules & Tests"
Cohesion: 0.06
Nodes (61): firebase, @firebase/rules-unit-testing, ALL_52_PERMS, makeAssignment(), runStage63Tests(), ScenarioResult, VALID_30_PERMS, makeUnitDoc() (+53 more)

### Community 1 - "Institution Unit Cloud Service"
Cohesion: 0.07
Nodes (81): handleReject(), handleFirestoreError(), usePersonalInbox(), addUnitAnnouncementToCloud(), addUnitRosterNoteToCloud(), advanceUnitLeaveRequestStageInCloud(), ALL_UNITS_ADMIN_ROLES, announcementChunkDataCache (+73 more)

### Community 2 - "Android Native APK Updater Plugin"
Cohesion: 0.05
Nodes (3): ExampleInstrumentedTest, VardiyaAppUpdatePlugin, ExampleUnitTest

### Community 3 - "Package Dependencies"
Cohesion: 0.05
Nodes (61): dependencies, @capacitor/app@^8.1.2, @capacitor/browser@^8.0.5, @capacitor/clipboard@^8.0.1, @capacitor-community/speech-recognition@^8.0.0, @capacitor/core@^8.6.3, @capacitor/filesystem@^8.1.6, @capacitor-firebase/app-check@^8.7.0 (+53 more)

### Community 4 - "Express Backend Server Core"
Cohesion: 0.04
Nodes (38): aiRateLimiter, ALLOWED_AUDIO_MIMES, ALLOWED_SCHEDULE_MIMES, apkUploadJsonParser, apkUploadRawParser, broadcastAppReleaseToConnectedClients(), canRunLocalApkBuild(), ConnectedUpdateSseClient (+30 more)

### Community 5 - "AdminSecurityDataSection.tsx"
Cohesion: 0.14
Nodes (22): ConfirmDialogState, ResolvedAdminUiContext, ScopedAdminViewRecord, AdminSecurityDataSectionProps, CategoryMetaItem, ADMIN_ROLE_TEMPLATES, AdminPanelPreviewTarget, PersonnelInspectionTarget (+14 more)

### Community 6 - "App Update & Device Registry"
Cohesion: 0.09
Nodes (50): areServerManifestsSemanticallyEqual(), readDismissedUpdateKey(), UpdateSourceReason, useAppUpdate(), writeDismissedUpdateKey(), applyWebOrPwaLiveUpdate(), BuiltAndroidApkResult, cancelNativeApkDownload() (+42 more)

### Community 7 - "APK Signing & Update Tests"
Cohesion: 0.10
Nodes (30): buildEphemeralV2SignedApk(), buildPlainZip(), crc32(), CRC_TABLE, createSharedGcsStorageMock(), installClientEnvMock(), main(), patchAxmlForTest() (+22 more)

### Community 8 - "Stage 5 Backup Unit Service"
Cohesion: 0.04
Nodes (31): AddAuthorizedAdminInput, AdminMutationRuntimeOptions, AdminPermissionHelperOptions, ALL_UNITS_ADMIN_ROLES, announcementChunkDataCache, cachedLoadedUnits, INSTITUTION_TYPES, InstitutionCategoryGroup (+23 more)

### Community 9 - "Stage 5 Migration & Privacy Dry Run"
Cohesion: 0.06
Nodes (50): CollectionClassificationBreakdown, DataIntegrityAnomaly, DryRunLeaveRequestCandidate, DryRunPersonnelCandidate, DryRunProfileLinkCandidate, DryRunRosterNoteCandidate, MigrationRecordClassification, parseGroupMemberNames() (+42 more)

### Community 10 - "react"
Cohesion: 0.10
Nodes (36): lucide-react, react, AdminLiveStatusPanelProps, BuiltInTestModalProps, AdminSection, CalendarTabProps, FirstLaunchAuthScreenProps, HomeTabProps (+28 more)

### Community 11 - "AdminAppSettingsSection.tsx"
Cohesion: 0.13
Nodes (21): AdminAppSettingsSection(), handleBuildApkFlow(), handlePushUpdateToDevices(), handleVerifiedAdminApkDownload(), formatRelativeSeenTr(), getPlatformBadgeTr(), VerifiedApkSummary, DeveloperFeedbackCard() (+13 more)

### Community 12 - "Server Admin Permission Tests"
Cohesion: 0.11
Nodes (41): failed, results, SAMPLE_UNITS, TestResult, verifyServerAdminPermission(), applySelectedCategory(), addAuthorizedAdminToCloud(), canAccessAdminPortal() (+33 more)

### Community 13 - "Architecture Docs & Runbooks"
Cohesion: 0.06
Nodes (26): Android Release Build & Real Device Update Verification Guide (Stage 6.9.4), VardiyaAppUpdatePlugin In-App APK Updater, Distributed Firestore Rate-Limit & Replay Protection, Cloud Run Staging & Safe Transition Runbook (Stage 6.7), Staging Provisioning & Verification Scripts, Firebase Auth Token Revocation Enforcement, Firebase In-App OTA Updates Guide, Mobile Auth, Persistence & Revocation Tests (MOB-AUTH) (+18 more)

### Community 14 - "SignaturePadBox.tsx"
Cohesion: 0.09
Nodes (34): APP_RELEASE_HISTORY, APP_VERSION_LABEL, AppReleaseBullet, AppReleaseNote, DeveloperInfoModalProps, LEAVE_SUB_TYPES, LeaveSubType, NOTE_TYPES (+26 more)

### Community 15 - "Main App & Workspace Shell"
Cohesion: 0.10
Nodes (40): App(), ImpersonatedPersonnelSession, loadStoredImpersonatedPersonnel(), AdminWorkspaceView, mapAdminSectionToWorkspaceView(), MainAppSkeleton(), BuiltInTestModal(), handleRerun() (+32 more)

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
Nodes (37): AdminLiveStatusPanel(), sanitizeNonSecurityUnit(), unitNotesCache, handleCopyMonthText(), formatCompactPersonCardName(), formatTRClockPhrase(), getTurkishLocativeSuffix(), HomeTab() (+29 more)

### Community 20 - "components/QuickNoteModal.tsx"
Cohesion: 0.10
Nodes (52): react-dom, handleAdminDraftPaperAction(), cleanLeaveDetailText(), downloadOfficialPaperHtml(), downloadOfficialPaperPng(), LeaveCategoryKey, LeaveDocumentTemplate, OfficialLeaveFormData (+44 more)

### Community 21 - "Stage 5 Backup Type Definitions"
Cohesion: 0.06
Nodes (35): AdminAuthorityRole, AdminHierarchyTier, AdminPermissionKey, AdminScopedAssignment, AppRoleMode, AppSettings, AppThemeId, AuthorizedAdminDoc (+27 more)

### Community 22 - "BureauAdminModal"
Cohesion: 0.09
Nodes (34): BureauAdminModal(), findLinkedGroupSupervisorAdmin(), formatFriendlyError(), getAdminDraftPaperMeta(), handleAddAuthorizedAdmin(), handleApplyCustomCategory(), handleChangeGroupCount(), handleClearUnitSupervisor() (+26 more)

### Community 23 - "Developer Feedback & API Client"
Cohesion: 0.11
Nodes (32): CATEGORY_OPTIONS, handleSubmit(), DeveloperFeedbackCardProps, API_ENDPOINTS, API_TIMEOUTS, AppEnvironment, DEFAULT_CLOUD_API_BASE, getAppEnvironment() (+24 more)

### Community 24 - "Stage 5 Backup App Shell"
Cohesion: 0.06
Nodes (7): App(), ImpersonatedPersonnelSession, loadStoredImpersonatedPersonnel(), signOutBureau(), InstitutionUnitDoc, NoteItem, UserProfile

### Community 25 - "Roster Table & Structure Studio"
Cohesion: 0.11
Nodes (16): RosterStructureStudioModal(), ShiftRosterTableModal(), buildRosterCanvasAsync(), clearBulkSelection(), handleCommitInlineRename(), handleCopyBulkSelection(), handleExportTablePdf(), handleExportTablePng() (+8 more)

### Community 26 - "Roster Bulk Action Controls"
Cohesion: 0.12
Nodes (25): MainAppSkeletonProps, RosterTableSkeleton(), CELL_HIGHLIGHT_SWATCHES, CELL_HIGHLIGHTS_STORAGE_KEY, DEFAULT_OFFICIAL_DOC_META, DEFAULT_TABLE_PREFS, enumerateDateRangeISO(), formatGroupTag() (+17 more)

### Community 27 - "Stage 5 Backup Roster Modals"
Cohesion: 0.07
Nodes (4): LEAVE_SUB_TYPES, LeaveSubType, QuickNoteModalProps, ShiftRosterTableModalProps

### Community 28 - "Android APK Build & Signing Script"
Cohesion: 0.09
Nodes (30): APK_DIR, APK_PATH, APK_SIG_BLOCK_MAGIC, assertVersionCodeNotDowngraded(), buildV1SignatureFiles(), buildZipArchive(), CERT_PATH, computeApkV2Digest() (+22 more)

### Community 29 - "Native File & Share Services"
Cohesion: 0.11
Nodes (31): handleOpenOrDownloadAttachment(), formatFileSize(), NativeApkFileSheet(), handleClose(), handleCopyContent(), handleDirectDownload(), handleDirectShare(), handleOpenExternalAction() (+23 more)

### Community 30 - "trDateFormatter"
Cohesion: 0.15
Nodes (20): handleAddOfficialRosterRecord(), handleSave(), isLeaveSelectionType(), isMultiDayNoteType(), handleSaveNote(), handleBulkCellsAction(), handleQuickCellAction(), handleSaveTableEntry() (+12 more)

### Community 31 - "Roster Canvas Export & Preview"
Cohesion: 0.12
Nodes (27): RosterExportPreviewModal(), FOOTER_BG_PRESETS, buildRowRuns(), CanvasRosterCell, CanvasRosterDay, CanvasRosterRow, CanvasRosterStyleOptions, computeDefaultSignatureDate() (+19 more)

### Community 32 - "Stage 5 Backup Roster Table"
Cohesion: 0.10
Nodes (16): ShiftRosterTableModal(), buildRosterCanvasAsync(), clearBulkSelection(), handleBulkCellsAction(), handleCommitInlineRename(), handleExportTablePdf(), handleExportTablePng(), handleInlineMoveMember() (+8 more)

### Community 33 - "RosterReferenceAndPickerModals.tsx"
Cohesion: 0.14
Nodes (22): handleAutoSuggestIdentity(), handlePrepareNewUnit(), ReferenceModalPreviewRow, RosterReferenceAndPickerModals(), getInstitutionMeta(), triggerHaptic(), getTechnicalCycleOrder(), getTechnicalShiftGroupCount() (+14 more)

### Community 34 - "GitHub OTA Release Panel"
Cohesion: 0.18
Nodes (24): run(), db, downloadVerifiedApkToDevice(), notifyServerAppReleaseBroadcast(), fetchGithubCandidate(), get(), GithubCandidate, head() (+16 more)

### Community 35 - "Security Shift Schedule & Holidays"
Cohesion: 0.11
Nodes (31): advanceSecuritySlot(), buildTechnicalLeaveSpans(), doTokenListsStrictlyMatch(), EffectiveGroupMemberItem, EffectiveGroupMembersResult, extractSecurityLeaveSpans(), foldTurkishToAsciiLower(), getRestHoursAfterShift() (+23 more)

### Community 36 - "Firebase Client & Native App Check"
Cohesion: 0.09
Nodes (26): @capacitor-firebase/authentication@^8.7.0, @capacitor-firebase/authentication, handleDirectGoogleLogin(), AndroidChromeAuthBridgeOverlay(), AndroidChromeAuthBridgeOverlayProps, VardiyaGoogleAuthCard(), formatFriendlyAuthError(), handlePopupLogin() (+18 more)

### Community 37 - "InstitutionUnitDoc"
Cohesion: 0.19
Nodes (23): ServerAdminTestOverrides, ServerAdminVerificationResult, AdminHierarchyAssignmentPanelProps, AdminOverviewSectionProps, LiveDutySummary, AdminWorkspaceShellProps, NAV_GROUP_LABELS, NavGroupKey (+15 more)

### Community 38 - "Settings Backup & Voice Input"
Cohesion: 0.24
Nodes (24): SettingsTab(), abortAllVoiceSessions(), appendPeopleToGroup(), applyBackupPayload(), buildBackupPayload(), cleanupMediaStream(), cleanupNativeSpeech(), clearVoiceTimers() (+16 more)

### Community 39 - "Core TypeScript Domain Types"
Cohesion: 0.08
Nodes (25): ApproveManualPersonnelLinkInput, ConsumePersonnelInvitationInput, CreatePersonnelInvitationInput, CreatePersonnelInvitationResult, DeveloperFeedbackDoc, DeveloperFeedbackStatus, EffectiveAdminPermissionResolution, KnownInstitutionType (+17 more)

### Community 40 - "DocumentViewerModal.tsx"
Cohesion: 0.14
Nodes (21): clampZoom(), dataUrlToUint8Array(), decodeTextFromDataUrl(), detectDocumentKind(), DetectedDocKind, DocumentViewerModal(), DocumentViewerModalProps, getTouchDistance() (+13 more)

### Community 41 - "First Launch Auth Screen"
Cohesion: 0.14
Nodes (20): AuthMethodTab, CredentialsSubMode, deriveWorkerDisplayNameFromUser(), FirstLaunchAuthScreen(), clearCredentials(), handleCredentialsSubmit(), handleForgotPassword(), handleSignOutAccount() (+12 more)

### Community 42 - "Shift Alarms & ICS Calendar Export"
Cohesion: 0.18
Nodes (23): RFC-5545, buildGoogleCalendarShiftUrl(), downloadICSFile(), exportMonthlyShiftsWithNativeAlarmICS(), findNextUpcomingShiftForUser(), format2(), formatICSDateLocal(), formatICSDateUTC() (+15 more)

### Community 43 - "Native & Web Voice Recognition"
Cohesion: 0.17
Nodes (20): acquireMicrophoneStream(), ensureMicrophoneAccess(), getNativeSpeechRecognitionPlugin(), getVoiceInputCapabilities(), getWebSpeechRecognitionCtor(), NativeSpeechRecognitionHandle, VoiceInputCapabilities, CoordinatesResult (+12 more)

### Community 44 - "Vite & PWA Build Config"
Cohesion: 0.10
Nodes (13): @tailwindcss/vite@^4.0.0, vite@^6.1.0, vite-plugin-pwa@^2.0.0, @vitejs/plugin-react@^4.3.4, @tailwindcss/vite, vite, vite-plugin-pwa, @vitejs/plugin-react (+5 more)

### Community 45 - "test-stage65-integrity-shifts-backend.ts"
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

### Community 50 - "resolveEffectiveServerVersionManifest"
Cohesion: 0.14
Nodes (33): buildPublicHttpsUrlForRequest(), getExtraAllowedApkHostsFromEnvAndRequest(), handleApkDownload(), handleOtaBundleDownload(), inspectLocalApkIfPresent(), inspectLocalOtaIfPresent(), readLocalReleaseMetadataCompanion(), readServerAppVersionManifest() (+25 more)

### Community 51 - "TypeScript App Compiler Config"
Cohesion: 0.11
Nodes (18): compilerOptions, allowImportingTsExtensions, isolatedModules, jsx, lib, module, moduleDetection, moduleResolution (+10 more)

### Community 52 - "Stage 3 Service Integration Tests"
Cohesion: 0.12
Nodes (26): activateCallerContext(), expectServiceRejection(), getAuthenticatedDb(), main(), results, runScenario(), seedBaseUnits(), TestResult (+18 more)

### Community 53 - "Server Invitations & Distributed Locks"
Cohesion: 0.18
Nodes (14): buildPersonLockKey(), clampServerText(), createServerInvitationControllerInstance(), checkDistributedRateLimit(), claimDistributedReplayNonce(), runFirestoreTxWithContentionRetry(), evictBoundedTtlMap(), generateSecureInvitationToken() (+6 more)

### Community 54 - "AdminHierarchyAssignmentPanel.tsx"
Cohesion: 0.08
Nodes (34): allUnits, ankaraAdmin, groupAdminGroup0, groupAdminGroup1, institutionAdminKutahya, main(), multiAssignmentAdmin, provinceAdminKutahya (+26 more)

### Community 55 - "TypeScript Node Compiler Config"
Cohesion: 0.12
Nodes (16): compilerOptions, allowImportingTsExtensions, isolatedModules, lib, module, moduleDetection, moduleResolution, noEmit (+8 more)

### Community 56 - "isCapacitorNative"
Cohesion: 1.00
Nodes (4): ensureNativeAppCheckInitialized(), loadCapacitorFirebaseAppCheck(), resolveClientAppCheckToken(), isCapacitorNative()

### Community 57 - "useShare.ts"
Cohesion: 0.33
Nodes (9): canvasToPngBlob(), captureElementAsPng(), deliverPdfBlob(), deliverPngBlob(), DomToImageWithImpl, isValidPngBlob(), resolveCaptureBgColor(), useShare() (+1 more)

### Community 58 - "3D Interactive Earth Globe"
Cohesion: 0.16
Nodes (16): configureSeamlessTexture(), createPinLabelTexture(), disposeEarthTextures(), ensureMoonSpriteLoaded(), getEarthTextures(), GlobeOtherUnitDutyRow, latLngToEarthVector3(), _pinLocalNormal (+8 more)

### Community 59 - "platformService.ts"
Cohesion: 0.11
Nodes (15): OfflineIndicator(), PWAInstallButton(), PWAInstallButtonProps, useAppLifecycle(), useOnlineStatus(), BeforeInstallPromptEvent, usePWAInstall(), CapacitorPluginHandle (+7 more)

### Community 60 - "with"
Cohesion: 0.06
Nodes (34): concurrency, cancel-in-progress, group, jobs, package, stage, name, on (+26 more)

### Community 61 - "ProfileManagerModal"
Cohesion: 0.38
Nodes (4): ProfileManagerModal(), buildRefHistoryForGroup(), handleConfirmAndSaveProfile(), handleQuickApproveExistingProfileMatch()

### Community 62 - "Client OTA Bundle Installer"
Cohesion: 0.15
Nodes (20): @fontsource/jetbrains-mono@^5.3.1, @fontsource/outfit@^5.3.1, @fontsource/plus-jakarta-sans@^5.3.1, @fontsource/jetbrains-mono, @fontsource/outfit, @fontsource/plus-jakarta-sans, bootstrapApplication(), ActiveOtaRuntimeMeta (+12 more)

### Community 63 - "index.ts"
Cohesion: 0.15
Nodes (17): ActionButton(), ActionButtonProps, ActionButtonSize, ActionButtonVariant, SIZE_CLASSES, VARIANT_CLASSES, SectionHeader(), SectionHeaderProps (+9 more)

### Community 64 - "PWA Web App Manifest"
Cohesion: 0.15
Nodes (12): background_color, description, display, icons, id, lang, name, orientation (+4 more)

### Community 65 - "Roster Customization & Viewport Zoom"
Cohesion: 0.20
Nodes (13): OfficialDocSignaturePrefs, RosterMode, TableThemeMode, TableVisualPrefs, ZoomLevel, RosterToolsAndCustomizationSheets(), RosterToolsAndCustomizationSheetsProps, MAX_ZOOM_MULT (+5 more)

### Community 66 - "Stage 5 Backup Leave & Notes Cloud"
Cohesion: 0.29
Nodes (12): addUnitAnnouncementToCloud(), addUnitRosterNoteRangeToCloud(), addUnitRosterNoteToCloud(), advanceUnitLeaveRequestStageInCloud(), approveUnitLeaveRequestInCloud(), clampString(), ensureISODate(), getActiveCloudAuthUser() (+4 more)

### Community 67 - "Staging Smoke Test Script"
Cohesion: 0.19
Nodes (9): args, baseUrl, buildValidLargePdf(), buildValidLargePng(), hostname, record(), records, run() (+1 more)

### Community 68 - "test-firestore-emulator.ts"
Cohesion: 0.27
Nodes (7): DIRTY_DOZEN_TESTS, DirtyDozenTestCase, HIERARCHICAL_SECURITY_RULE_TESTS, HierarchicalSecurityTestCase, makeValidAdminDoc(), makeValidUnitDoc(), runRealFirestoreEmulatorTests()

### Community 69 - "RosterBulkActionBar.tsx"
Cohesion: 0.27
Nodes (9): BulkCellActionType, QuickCellActionType, RosterBulkActionBar(), RosterBulkActionBarProps, RosterDaySummary, RosterExportPreviewModalProps, CellState, EntryRoleMode (+1 more)

### Community 70 - "deviceRegistryService.ts"
Cohesion: 0.18
Nodes (20): handleUploadAndPublishApk(), getAuthHeaders(), toAbsoluteApiUrl(), uploadAndPublishAndroidApkRelease(), pickBestAudioRecordingMimeType(), buildUserDeviceId(), detectDeviceModelLabel(), detectRegisteredDevicePlatform() (+12 more)

### Community 71 - "weather.ts"
Cohesion: 0.29
Nodes (11): getCapacitorPlugins(), describeWeatherCode(), fetchJsonWithTimeout(), fetchLiveWeatherForCity(), inFlightRequests, LiveWeatherInfo, mapWttrCodeToWmo(), parseOpenMeteoResponse() (+3 more)

### Community 72 - "Stage 5 Backup Unit State Sync"
Cohesion: 0.20
Nodes (11): applyUnitDocToLocalState(), convertCloudNotesToLocalNotes(), detectPersonnelGroupChanges(), findMemberInUnit(), findPersonnelUnitMatch(), isGenericGroupLabel(), mergePersonnelGroupChanges(), normalizeGroupCycleMode() (+3 more)

### Community 73 - "OTA Bundle Build Script"
Cohesion: 0.17
Nodes (9): body, builtAt, bytes, chunks, css, identity, js, manifest (+1 more)

### Community 74 - "privateAttachmentService.ts"
Cohesion: 0.31
Nodes (8): storage, ALLOWED_PRIVATE_ATTACHMENT_TYPES, buildPrivateAttachmentStoragePath(), deletePrivateAttachmentFromStorage(), isAllowedPrivateAttachmentMime(), MAX_PRIVATE_ATTACHMENT_BYTES, sanitizeStorageFileName(), uploadPrivateAttachmentToStorage()

### Community 77 - "isSamePersonNameTR"
Cohesion: 0.14
Nodes (15): handleOpenUnitSupervisorModal(), CalendarTab(), clearLongPressTimer(), handleDayPointerDown(), handleDayPointerUpOrCancel(), MONTH_NAMES_TR, WEEKDAYS, findWorkerGroupIdxInSettings() (+7 more)

### Community 78 - "AdminHierarchyAssignmentPanel"
Cohesion: 0.13
Nodes (18): AdminHierarchyAssignmentPanel(), applyRolePresetPermissions(), handleRemoveSingleAssignment(), handleRoleChange(), handleSaveAssignment(), handleTierChange(), loadAssignmentIntoForm(), resetForm() (+10 more)

### Community 79 - "BureauAdminModal.tsx"
Cohesion: 0.13
Nodes (14): AdminConfirmDialog(), AdminConfirmDialogProps, OverviewTargetSection, CanonicalAdminSection, IdentityCategoryTab, InstitutionSubView, RecordsSubView, ResolvedAdminRoute (+6 more)

### Community 80 - "In-Memory Firestore Test Mock"
Cohesion: 0.36
Nodes (3): createInMemoryFirestoreMock(), cloneDoc(), makeDocRef()

### Community 81 - "verifyFirebaseIdToken"
Cohesion: 0.18
Nodes (12): createRateLimiter(), decodeBase64UrlJson(), getClientIp(), getGooglePublicCerts(), hashIpForAudit(), isAppCheckEnforced(), isRevocationCheckEnabled(), logSecurityEvent() (+4 more)

### Community 82 - "resolveAuthoritativeAdminFirestore"
Cohesion: 0.32
Nodes (12): getActiveStorageBucketName(), isAiStudioPreviewRuntime(), isGcsSignedUrlRedirectEnabled(), isRealCloudRunDeployment(), persistSharedEphemeralExport(), readSharedEphemeralExport(), readSharedEphemeralExportMetadata(), resolveAppReleaseStorageAdapter() (+4 more)

### Community 83 - "AppUpdateBanner.tsx"
Cohesion: 0.24
Nodes (9): AdminAppSettingsSectionProps, AppUpdateBanner(), AppUpdateBannerProps, getPhaseLabel(), AppUpdatePhase, AppUpdateState, CloudAppReleaseDoc, ServerAppVersionManifest (+1 more)

### Community 84 - "Stage 5 Backup Operation Types"
Cohesion: 0.29
Nodes (7): OperationType, CREATE, DELETE, GET, LIST, UPDATE, WRITE

### Community 85 - "Stage 5 Backup Admin Auth Helpers"
Cohesion: 0.38
Nodes (7): canAccessAdminPortal(), canAdminCreateInstitutionCategory(), canManageSubordinateAdmins(), getAdminAllowedInstitutionTypes(), hasAllUnitsAdminAccess(), isGroupSupervisorOnlyAdmin(), resolveHelperAuthUser()

### Community 86 - "NPM Package Scripts"
Cohesion: 0.29
Nodes (7): scripts, build, build:apk, cap:sync, dev, lint, start

### Community 87 - "themes.ts"
Cohesion: 0.25
Nodes (8): calculateSunTimes(), computeSolarEventLocalHours(), normalizeThemeId(), resolveEffectiveThemeId(), SunTimesInfo, THEME_PRESETS, ThemePreset, AppThemeId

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

### Community 97 - "fetchActiveAppMetaReleaseDoc"
Cohesion: 0.36
Nodes (8): fetchActiveAppMetaReleaseDoc(), fetchAdminDocViaFirestoreRest(), fetchUnitDocViaFirestoreRest(), getActiveFirebaseProjectId(), getFirestoreRestBaseUrl(), isStagingServerRuntime(), parseFirestoreRestFields(), parseFirestoreRestValue()

### Community 98 - "Resilient Gemini AI Client"
Cohesion: 0.60
Nodes (4): GeminiApiHttpError, generateGeminiContentResilient(), invokeOnce(), getGenAIClient()

### Community 102 - "Stage 5 Backup Profile Locks"
Cohesion: 0.67
Nodes (4): buildPersonLockKey(), claimUnitProfileLockInCloud(), findProfileLockForPerson(), isPersonLockedByAnotherUser()

### Community 104 - "ensureSigningCredentials"
Cohesion: 0.67
Nodes (3): ensureSigningCredentials(), normalizePemEnvValue(), readSigningEnvSecret()

### Community 105 - "Official 112 Emergency Badge Asset"
Cohesion: 0.67
Nodes (4): ACİL ÇAĞRI Text Banner, Official 112 Acil Çağrı Badge, 112 Emergency Number, Turkish 112 Emergency Call Service

### Community 108 - "Stage 5 Backup Quick Note Modal"
Cohesion: 1.00
Nodes (3): QuickNoteModal(), buildLocalNoteRange(), handleSave()

## Knowledge Gaps
- **30 isolated node(s):** `RFC-4648`, `RFC-4648`, `PackageDescription`, `FirebaseAppCheck`, `FirebaseCore` (+25 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 825 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **27 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `firebase` connect `Firestore Security Rules & Tests` to `Institution Unit Cloud Service`, `Package Dependencies`, `Express Backend Server Core`, `AdminSecurityDataSection.tsx`, `App Update & Device Registry`, `Stage 5 Backup Unit Service`, `Stage 5 Migration & Privacy Dry Run`, `react`, `SignaturePadBox.tsx`, `Main App & Workspace Shell`, `Stage 5 Backup Firebase Config`, `components/QuickNoteModal.tsx`, `Stage 5 Backup App Shell`, `Roster Bulk Action Controls`, `Stage 5 Backup Roster Modals`, `GitHub OTA Release Panel`, `Firebase Client & Native App Check`, `InstitutionUnitDoc`, `First Launch Auth Screen`, `test-stage65-integrity-shifts-backend.ts`, `Stage 3 Service Integration Tests`, `test-firestore-emulator.ts`, `deviceRegistryService.ts`, `privateAttachmentService.ts`, `BureauAdminModal.tsx`?**
  _High betweenness centrality (0.199) - this node is a cross-community bridge._
- **What connects `RFC-4648`, `RFC-4648`, `PackageDescription` to the rest of the system?**
  _30 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Firestore Security Rules & Tests` be split into smaller, more focused modules?**
  _Cohesion score 0.05907172995780591 - nodes in this community are weakly interconnected._
- **Why does `react` connect `react` to `Package Dependencies`, `AdminSecurityDataSection.tsx`, `App Update & Device Registry`, `AdminAppSettingsSection.tsx`, `SignaturePadBox.tsx`, `Main App & Workspace Shell`, `Admin Live Status & Home Tab`, `components/QuickNoteModal.tsx`, `Developer Feedback & API Client`, `Stage 5 Backup App Shell`, `Roster Bulk Action Controls`, `Stage 5 Backup Roster Modals`, `Native File & Share Services`, `Roster Canvas Export & Preview`, `RosterReferenceAndPickerModals.tsx`, `Firebase Client & Native App Check`, `InstitutionUnitDoc`, `DocumentViewerModal.tsx`, `First Launch Auth Screen`, `AdminHierarchyAssignmentPanel.tsx`, `useShare.ts`, `3D Interactive Earth Globe`, `platformService.ts`, `Client OTA Bundle Installer`, `index.ts`, `Roster Customization & Viewport Zoom`, `RosterBulkActionBar.tsx`, `isSamePersonNameTR`, `BureauAdminModal.tsx`, `AppUpdateBanner.tsx`, `Swipe Tabs Navigation Hook`, `OTA Runtime Entrypoint`?**
  _High betweenness centrality (0.056) - this node is a cross-community bridge._
- **Should `Institution Unit Cloud Service` be split into smaller, more focused modules?**
  _Cohesion score 0.07254901960784314 - nodes in this community are weakly interconnected._
- **Why does `lucide-react` connect `react` to `Package Dependencies`, `AdminSecurityDataSection.tsx`, `AdminAppSettingsSection.tsx`, `SignaturePadBox.tsx`, `Main App & Workspace Shell`, `Admin Live Status & Home Tab`, `components/QuickNoteModal.tsx`, `Developer Feedback & API Client`, `Stage 5 Backup App Shell`, `Roster Bulk Action Controls`, `Stage 5 Backup Roster Modals`, `Native File & Share Services`, `Roster Canvas Export & Preview`, `RosterReferenceAndPickerModals.tsx`, `InstitutionUnitDoc`, `DocumentViewerModal.tsx`, `First Launch Auth Screen`, `AdminHierarchyAssignmentPanel.tsx`, `platformService.ts`, `Roster Customization & Viewport Zoom`, `RosterBulkActionBar.tsx`, `isSamePersonNameTR`, `BureauAdminModal.tsx`, `AppUpdateBanner.tsx`?**
  _High betweenness centrality (0.032) - this node is a cross-community bridge._
- **Should `Android Native APK Updater Plugin` be split into smaller, more focused modules?**
  _Cohesion score 0.05311871227364185 - nodes in this community are weakly interconnected._