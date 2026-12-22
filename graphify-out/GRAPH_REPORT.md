# Graph Report - Vardiya112-React  (2026-12-22)

## Corpus Check
- 164 files · ~464,004 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 37 file(s) not represented in the graph (top: (none) 12, .xml 3, .rules 3)

## Summary
- 2533 nodes · 7304 edges · 120 communities (99 shown, 21 thin omitted)
- Extraction: 100% EXTRACTED · 0% INFERRED · 0% AMBIGUOUS · INFERRED: 24 edges (avg confidence: 0.84)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `0f54237d`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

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
- SignaturePadBox.tsx
- Main App & Workspace Shell
- Cloud Run Staging Deployment Config
- iOS Native App & App Check
- Stage 5 Backup Firebase Config
- Admin Live Status & Home Tab
- AuthorizedAdminDoc
- Stage 5 Backup Type Definitions
- BureauAdminModal.tsx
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
- approvalWorkflow.ts
- GitHub OTA Release Panel
- Security Shift Schedule & Holidays
- Firebase Client & Native App Check
- AdminWorkspaceShell.tsx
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
- Server APK & OTA Release Endpoints
- TypeScript App Compiler Config
- Stage 3 Service Integration Tests
- Server Invitations & Distributed Locks
- test-stage4-ui.ts
- TypeScript Node Compiler Config
- isCapacitorNative
- useShare.ts
- 3D Interactive Earth Globe
- platformService.ts
- OTA Workflow Build Steps
- Profile Manager Modal
- Client OTA Bundle Installer
- GitHub Actions OTA Workflow
- PWA Web App Manifest
- Roster Customization & Viewport Zoom
- Stage 5 Backup Leave & Notes Cloud
- Staging Smoke Test Script
- test-firestore-emulator.ts
- RosterBulkActionBar.tsx
- test-stage63-authorized-admins.ts
- SettingsTab.tsx
- Stage 5 Backup Unit State Sync
- OTA Bundle Build Script
- privateAttachmentService.ts
- Native APK Update Plugin Interface
- wrapNativeSpeechPlugin
- react
- formatFriendlyError
- DeveloperInfoModal.tsx
- In-Memory Firestore Test Mock
- PermissibleAuthUser
- BuiltInTestModal.tsx
- Stage 5 Backup Operation Types
- Stage 5 Backup Admin Auth Helpers
- NPM Package Scripts
- Shift Statistics Tab
- ToastNotification.tsx
- Firestore Operation Types
- Large Export Storage Adapter
- Swipe Tabs Navigation Hook
- Android MainActivity Bridge
- Package Firebase Overrides
- Kütahya Governorship Logo Asset
- 112 Call Center Login Visual
- Vardiya 112 Brand Logo Asset
- Resilient Gemini AI Client
- Server Invitation Controller
- Stage 5 Backup Profile Locks
- OTA Workflow Package Job
- OTA Workflow Triggers
- Official 112 Emergency Badge Asset
- OTA Runtime Entrypoint
- Stage 5 Backup Quick Note Modal
- ESLint Security Rules Config
- Root TypeScript Config
- iOS Capacitor SPM Package
- Staging GCP Setup Script

## God Nodes (most connected - your core abstractions)
1. `BureauAdminModal()` - 108 edges
2. `App()` - 86 edges
3. `ShiftRosterTableModal()` - 76 edges
4. `InstitutionUnitDoc` - 69 edges
5. `SettingsTab()` - 63 edges
6. `react` - 57 edges
7. `querySingleDayForGroup()` - 53 edges
8. `isSamePersonNameTR()` - 51 edges
9. `AppSettings` - 49 edges
10. `isCapacitorNative()` - 46 edges

## Surprising Connections (you probably didn't know these)
- `handleSaveTableEntry()` --indirect_call--> `trDateFormatter()`  [INFERRED]
  backups/stage5/ShiftRosterTableModal.tsx → src/shiftEngine.ts
- `handleSave()` --indirect_call--> `trDateFormatter()`  [INFERRED]
  backups/stage5/QuickNoteModal.tsx → src/shiftEngine.ts
- `runStage5MigrationDryRun()` --calls--> `buildPersonLockKey()`  [EXTRACTED]
  scripts/stage5-migration-dry-run.ts → src/services/institutionUnitService.ts
- `runStage5MigrationDryRun()` --calls--> `hasSensitiveRosterNoteContent()`  [EXTRACTED]
  scripts/stage5-migration-dry-run.ts → src/services/institutionUnitService.ts
- `runStage5MigrationDryRun()` --calls--> `sanitizePublicRosterNoteDesc()`  [EXTRACTED]
  scripts/stage5-migration-dry-run.ts → src/services/institutionUnitService.ts

## Import Cycles
- None detected.

## Hyperedges (group relationships)
- **Android Release Build & In-App APK Update Verification Flow** — docs_android_real_device_update_verification_signing_cert_preservation, docs_android_real_device_update_verification_gradle_release_build, docs_android_real_device_update_verification_vardiya_app_update_plugin, docs_android_real_device_update_verification_recovery_scenarios [EXTRACTED 1.00]
- **Cloud Run Multi-Instance Security & Export Architecture** — docs_cloud_run_staging_runbook_multi_instance_scaling, docs_cloud_run_staging_runbook_distributed_rate_limit_and_replay, docs_cloud_run_staging_runbook_ephemeral_calendar_exports, docs_cloud_run_staging_runbook_token_revocation_check, docs_cloud_run_staging_runbook_app_check_verification [EXTRACTED 1.00]
- **Stage 5 Personnel Data Separation & Migration Architecture** — stage5_data_migration_plan_data_separation_architecture, stage5_data_migration_plan_personnel_directory, stage5_data_migration_plan_roster_note_details, stage5_data_migration_plan_protected_storage_attachments, stage5_data_migration_plan_zero_loss_migration_phases [EXTRACTED 1.00]

## Communities (120 total, 21 thin omitted)

### Community 0 - "Firestore Security Rules & Tests"
Cohesion: 0.08
Nodes (49): @firebase/rules-unit-testing, makeUnitDoc(), runStage641Suite(), RFC-4648, makeUnitDoc(), results, runCheck(), runStage643Audit() (+41 more)

### Community 1 - "Institution Unit Cloud Service"
Cohesion: 0.07
Nodes (86): handlePublishAnnouncementToCloud(), handlePublishUnitToServer(), handleFirestoreError(), addUnitAnnouncementToCloud(), addUnitRosterNoteToCloud(), advanceUnitLeaveRequestStageInCloud(), ALL_UNITS_ADMIN_ROLES, announcementChunkDataCache (+78 more)

### Community 2 - "Android Native APK Updater Plugin"
Cohesion: 0.05
Nodes (3): ExampleInstrumentedTest, VardiyaAppUpdatePlugin, ExampleUnitTest

### Community 3 - "Package Dependencies"
Cohesion: 0.05
Nodes (62): dependencies, @capacitor/app@^8.1.2, @capacitor/browser@^8.0.5, @capacitor/clipboard@^8.0.1, @capacitor-community/speech-recognition@^8.0.0, @capacitor/core@^8.6.3, @capacitor/filesystem@^8.1.6, @capacitor-firebase/app-check@^8.7.0 (+54 more)

### Community 4 - "Express Backend Server Core"
Cohesion: 0.03
Nodes (77): aiRateLimiter, ALLOWED_AUDIO_MIMES, ALLOWED_SCHEDULE_MIMES, apkUploadJsonParser, apkUploadRawParser, broadcastAppReleaseToConnectedClients(), buildPublicHttpsUrlForRequest(), canRunLocalApkBuild() (+69 more)

### Community 5 - "Stage 4 Admin UI Tests"
Cohesion: 0.07
Nodes (47): AdminDashboardCategoryMeta, AdminHierarchyAssignmentPanel(), applyRolePresetPermissions(), handleRemoveSingleAssignment(), handleRoleChange(), handleSaveAssignment(), handleTierChange(), loadAssignmentIntoForm() (+39 more)

### Community 6 - "App Update & Device Registry"
Cohesion: 0.08
Nodes (57): areServerManifestsSemanticallyEqual(), readDismissedUpdateKey(), UpdateSourceReason, useAppUpdate(), writeDismissedUpdateKey(), applyWebOrPwaLiveUpdate(), BuiltAndroidApkResult, cancelNativeApkDownload() (+49 more)

### Community 7 - "APK Signing & Update Tests"
Cohesion: 0.08
Nodes (42): assertVersionCodeNotDowngraded(), createApkReleaseMetadata(), parseVersionInfoFromManifest(), buildEphemeralV2SignedApk(), buildPlainZip(), crc32(), CRC_TABLE, createSharedGcsStorageMock() (+34 more)

### Community 8 - "Stage 5 Backup Unit Service"
Cohesion: 0.04
Nodes (31): AddAuthorizedAdminInput, AdminMutationRuntimeOptions, AdminPermissionHelperOptions, ALL_UNITS_ADMIN_ROLES, announcementChunkDataCache, cachedLoadedUnits, INSTITUTION_TYPES, InstitutionCategoryGroup (+23 more)

### Community 9 - "Stage 5 Migration & Privacy Dry Run"
Cohesion: 0.08
Nodes (39): firebase, main(), makeAdminDoc(), makeUnitDoc(), makeUserProfile(), results, runCase(), seedBaseline() (+31 more)

### Community 10 - "Admin Portal Overview & Dialogs"
Cohesion: 0.16
Nodes (35): AdminDashboardCategoryKey, AdminHierarchyAssignmentPanelProps, AdminHierarchyScopeBannerProps, AdminLiveStatusPanelProps, AdminOverviewSectionProps, getInitials(), LiveDutySummary, OverviewTargetSection (+27 more)

### Community 11 - "Admin App Settings & Release Control"
Cohesion: 0.08
Nodes (43): AdminAppSettingsSection(), handleBuildApkFlow(), handlePushUpdateToDevices(), handleUploadAndPublishApk(), handleVerifiedAdminApkDownload(), AdminAppSettingsSectionProps, formatRelativeSeenTr(), getPlatformBadgeTr() (+35 more)

### Community 12 - "Server Admin Permission Tests"
Cohesion: 0.11
Nodes (44): failed, results, SAMPLE_UNITS, TestResult, verifyServerAdminPermission(), filterVisibleSubordinateAdmins(), resolveAdminUiContext(), applySelectedCategory() (+36 more)

### Community 13 - "Architecture Docs & Runbooks"
Cohesion: 0.06
Nodes (26): Android Release Build & Real Device Update Verification Guide (Stage 6.9.4), VardiyaAppUpdatePlugin In-App APK Updater, Distributed Firestore Rate-Limit & Replay Protection, Cloud Run Staging & Safe Transition Runbook (Stage 6.7), Staging Provisioning & Verification Scripts, Firebase Auth Token Revocation Enforcement, Firebase In-App OTA Updates Guide, Mobile Auth, Persistence & Revocation Tests (MOB-AUTH) (+18 more)

### Community 14 - "SignaturePadBox.tsx"
Cohesion: 0.16
Nodes (18): addSavedSignatureToStorage(), deleteSavedSignatureFromStorage(), getSavedSignaturesFromStorage(), getSignatureStorageKeys(), normalizeSignatureOwnerKey(), notifySignaturesUpdated(), persistSignatureList(), resolveActiveSignatureOwnerKey() (+10 more)

### Community 15 - "Main App & Workspace Shell"
Cohesion: 0.12
Nodes (35): App(), ImpersonatedPersonnelSession, loadStoredImpersonatedPersonnel(), MainAppSkeleton(), DeveloperInfoModal(), SettingsSubPage, useAndroidBackButton(), findMemberInUnit() (+27 more)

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
Cohesion: 0.11
Nodes (48): AdminLiveStatusPanel(), sanitizeNonSecurityUnit(), unitNotesCache, handleOpenUnitSupervisorModal(), handleTransferMemberGroup(), CalendarTab(), clearLongPressTimer(), handleCopyMonthText() (+40 more)

### Community 20 - "AuthorizedAdminDoc"
Cohesion: 0.14
Nodes (22): cleanLeaveDetailText(), downloadOfficialPaperPng(), LeaveCategoryKey, LeaveDocumentTemplate, OfficialLeaveFormData, OfficialLeavePetitionPaperProps, OfficialShiftSwapPaperProps, OfficialSwapFormData (+14 more)

### Community 21 - "Stage 5 Backup Type Definitions"
Cohesion: 0.06
Nodes (35): AdminAuthorityRole, AdminHierarchyTier, AdminPermissionKey, AdminScopedAssignment, AppRoleMode, AppSettings, AppThemeId, AuthorizedAdminDoc (+27 more)

### Community 22 - "BureauAdminModal.tsx"
Cohesion: 0.07
Nodes (42): AdminConfirmDialog(), AdminOverviewSection(), BureauAdminModal(), findLinkedGroupSupervisorAdmin(), getAdminDraftPaperMeta(), handleAdminDraftPaperAction(), handleAutoSuggestIdentity(), handleMoveGroupOrder() (+34 more)

### Community 23 - "Developer Feedback & API Client"
Cohesion: 0.12
Nodes (29): CATEGORY_OPTIONS, DeveloperFeedbackCard(), handleSubmit(), AnalyzedShiftData, API_ENDPOINTS, API_TIMEOUTS, AppEnvironment, DEFAULT_CLOUD_API_BASE (+21 more)

### Community 24 - "Stage 5 Backup App Shell"
Cohesion: 0.06
Nodes (7): App(), ImpersonatedPersonnelSession, loadStoredImpersonatedPersonnel(), signOutBureau(), InstitutionUnitDoc, NoteItem, UserProfile

### Community 25 - "Roster Table & Structure Studio"
Cohesion: 0.10
Nodes (16): ShiftRosterTableModal(), buildRosterCanvasAsync(), clearBulkSelection(), handleCommitInlineRename(), handleCopyBulkSelection(), handleExportTablePdf(), handleExportTablePng(), handleInlineMoveMember() (+8 more)

### Community 26 - "Roster Bulk Action Controls"
Cohesion: 0.14
Nodes (24): CELL_HIGHLIGHT_SWATCHES, CELL_HIGHLIGHTS_STORAGE_KEY, CellState, DEFAULT_OFFICIAL_DOC_META, DEFAULT_TABLE_PREFS, enumerateDateRangeISO(), formatGroupTag(), loadCellHighlights() (+16 more)

### Community 27 - "Stage 5 Backup Roster Modals"
Cohesion: 0.07
Nodes (4): LEAVE_SUB_TYPES, LeaveSubType, QuickNoteModalProps, ShiftRosterTableModalProps

### Community 28 - "Android APK Build & Signing Script"
Cohesion: 0.09
Nodes (30): APK_DIR, APK_PATH, APK_SIG_BLOCK_MAGIC, buildV1SignatureFiles(), buildZipArchive(), CERT_PATH, computeApkV2Digest(), crc32() (+22 more)

### Community 29 - "Native File & Share Services"
Cohesion: 0.10
Nodes (32): handleOpenOrDownloadAttachment(), formatFileSize(), NativeApkFileSheet(), handleClose(), handleCopyContent(), handleDirectDownload(), handleDirectShare(), handleOpenExternalAction() (+24 more)

### Community 30 - "Official Paper Print & Signatures"
Cohesion: 0.20
Nodes (30): handleAddOfficialRosterRecord(), OfficialLeavePetitionPaper, OfficialShiftSwapPaper, printOfficialPaperElement(), renderSignatureVisual(), LEAVE_SUB_TYPES, LeaveSubType, QuickNoteModal() (+22 more)

### Community 31 - "Roster Canvas Export & Preview"
Cohesion: 0.12
Nodes (28): RosterExportPreviewModal(), FOOTER_BG_PRESETS, buildRowRuns(), CanvasRosterCell, CanvasRosterDay, CanvasRosterRow, CanvasRosterStyleOptions, computeDefaultSignatureDate() (+20 more)

### Community 32 - "Stage 5 Backup Roster Table"
Cohesion: 0.10
Nodes (16): ShiftRosterTableModal(), buildRosterCanvasAsync(), clearBulkSelection(), handleBulkCellsAction(), handleCommitInlineRename(), handleExportTablePdf(), handleExportTablePng(), handleInlineMoveMember() (+8 more)

### Community 33 - "approvalWorkflow.ts"
Cohesion: 0.14
Nodes (27): PersonalInboxAnnouncementsModal(), getSavedSignatureFromStorage(), ToastMessage, usePersonalInbox(), clearUnitAnnouncementSummaryInCloud(), parseAnnouncementMeta(), doTokenListsStrictlyMatch(), foldTurkishToAsciiLower() (+19 more)

### Community 34 - "GitHub OTA Release Panel"
Cohesion: 0.17
Nodes (26): GithubReleasePanel(), run(), Props, downloadVerifiedApkToDevice(), fetchGithubCandidate(), get(), GithubCandidate, head() (+18 more)

### Community 35 - "Security Shift Schedule & Holidays"
Cohesion: 0.09
Nodes (47): ReferenceModalPreviewRow, RosterReferenceAndPickerModals(), isGenericGroupLabel(), advanceSecuritySlot(), buildTechnicalLeaveSpans(), EffectiveGroupMembersResult, extractSecurityLeaveSpans(), getGroupAnchorDateTime() (+39 more)

### Community 36 - "Firebase Client & Native App Check"
Cohesion: 0.10
Nodes (23): handleDirectGoogleLogin(), AndroidChromeAuthBridgeOverlay(), AndroidChromeAuthBridgeOverlayProps, VardiyaGoogleAuthCard(), formatFriendlyAuthError(), handlePopupLogin(), reportError(), VardiyaGoogleAuthCardProps (+15 more)

### Community 37 - "AdminWorkspaceShell.tsx"
Cohesion: 0.22
Nodes (8): AdminWorkspaceShell(), AdminWorkspaceShellProps, AdminWorkspaceView, getDisplayInitials(), mapAdminSectionToWorkspaceView(), NAV_GROUP_LABELS, NavGroupKey, VIEW_LABELS

### Community 38 - "Settings Backup & Voice Input"
Cohesion: 0.23
Nodes (25): SettingsTab(), abortAllVoiceSessions(), appendPeopleToGroup(), applyBackupPayload(), buildBackupPayload(), cleanupMediaStream(), cleanupNativeSpeech(), clearVoiceTimers() (+17 more)

### Community 39 - "Core TypeScript Domain Types"
Cohesion: 0.07
Nodes (27): ApproveManualPersonnelLinkInput, ConsumePersonnelInvitationInput, CreatePersonnelInvitationInput, CreatePersonnelInvitationResult, DeveloperFeedbackDoc, DeveloperFeedbackStatus, EffectiveAdminPermissionResolution, GroupCycleMode (+19 more)

### Community 40 - "DocumentViewerModal.tsx"
Cohesion: 0.13
Nodes (23): clampZoom(), dataUrlToUint8Array(), decodeTextFromDataUrl(), detectDocumentKind(), DetectedDocKind, DocumentViewerModal(), DocumentViewerModalProps, getTouchDistance() (+15 more)

### Community 41 - "First Launch Auth Screen"
Cohesion: 0.13
Nodes (22): DeveloperFeedbackCardProps, AuthMethodTab, CredentialsSubMode, deriveWorkerDisplayNameFromUser(), FirstLaunchAuthScreen(), clearCredentials(), handleCredentialsSubmit(), handleForgotPassword() (+14 more)

### Community 42 - "Shift Alarms & ICS Calendar Export"
Cohesion: 0.18
Nodes (23): RFC-5545, buildGoogleCalendarShiftUrl(), downloadICSFile(), exportMonthlyShiftsWithNativeAlarmICS(), findNextUpcomingShiftForUser(), format2(), formatICSDateLocal(), formatICSDateUTC() (+15 more)

### Community 43 - "Native & Web Voice Recognition"
Cohesion: 0.16
Nodes (23): formatFriendlyApiError(), acquireMicrophoneStream(), ensureMicrophoneAccess(), getNativeSpeechRecognitionPlugin(), getVoiceInputCapabilities(), NativeSpeechRecognitionHandle, pickBestAudioRecordingMimeType(), transcribeVoiceAudioBlob() (+15 more)

### Community 44 - "Vite & PWA Build Config"
Cohesion: 0.10
Nodes (13): @tailwindcss/vite@^4.0.0, vite@^6.1.0, vite-plugin-pwa@^2.0.0, @vitejs/plugin-react@^4.3.4, @tailwindcss/vite, vite, vite-plugin-pwa, @vitejs/plugin-react (+5 more)

### Community 45 - "test-stage65-integrity-shifts-backend.ts"
Cohesion: 0.06
Nodes (41): CollectionClassificationBreakdown, DataIntegrityAnomaly, DryRunLeaveRequestCandidate, DryRunPersonnelCandidate, DryRunProfileLinkCandidate, DryRunRosterNoteCandidate, MigrationRecordClassification, parseGroupMemberNames() (+33 more)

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
Cohesion: 0.31
Nodes (14): getExtraAllowedApkHostsFromEnvAndRequest(), handleOtaBundleDownload(), inspectLocalOtaIfPresent(), readLocalReleaseMetadataCompanion(), readServerAppVersionManifest(), resolveEffectiveServerVersionManifest(), sanitizePlainText(), publishCloudAppRelease() (+6 more)

### Community 51 - "TypeScript App Compiler Config"
Cohesion: 0.11
Nodes (18): compilerOptions, allowImportingTsExtensions, isolatedModules, jsx, lib, module, moduleDetection, moduleResolution (+10 more)

### Community 52 - "Stage 3 Service Integration Tests"
Cohesion: 0.18
Nodes (17): activateCallerContext(), expectServiceRejection(), getAuthenticatedDb(), main(), results, runScenario(), seedBaseUnits(), TestResult (+9 more)

### Community 53 - "Server Invitations & Distributed Locks"
Cohesion: 0.18
Nodes (14): buildPersonLockKey(), clampServerText(), createServerInvitationControllerInstance(), checkDistributedRateLimit(), claimDistributedReplayNonce(), runFirestoreTxWithContentionRetry(), evictBoundedTtlMap(), generateSecureInvitationToken() (+6 more)

### Community 54 - "test-stage4-ui.ts"
Cohesion: 0.12
Nodes (18): allUnits, ankaraAdmin, groupAdminGroup0, groupAdminGroup1, institutionAdminKutahya, main(), multiAssignmentAdmin, provinceAdminKutahya (+10 more)

### Community 55 - "TypeScript Node Compiler Config"
Cohesion: 0.12
Nodes (16): compilerOptions, allowImportingTsExtensions, isolatedModules, lib, module, moduleDetection, moduleResolution, noEmit (+8 more)

### Community 56 - "isCapacitorNative"
Cohesion: 0.57
Nodes (7): ensureNativeAppCheckInitialized(), loadCapacitorFirebaseAppCheck(), loadCapacitorFirebaseAuth(), resolveClientAppCheckToken(), signInBureauWithGoogle(), getCapacitorPlugins(), isCapacitorNative()

### Community 57 - "useShare.ts"
Cohesion: 0.33
Nodes (9): canvasToPngBlob(), captureElementAsPng(), deliverPdfBlob(), deliverPngBlob(), DomToImageWithImpl, isValidPngBlob(), resolveCaptureBgColor(), useShare() (+1 more)

### Community 58 - "3D Interactive Earth Globe"
Cohesion: 0.15
Nodes (18): configureSeamlessTexture(), createPinLabelTexture(), disposeEarthTextures(), ensureMoonSpriteLoaded(), getEarthTextures(), GlobeOtherUnitDutyRow, latLngToEarthVector3(), _pinLocalNormal (+10 more)

### Community 59 - "platformService.ts"
Cohesion: 0.13
Nodes (14): OfflineIndicator(), PWAInstallButton(), PWAInstallButtonProps, useAppLifecycle(), useOnlineStatus(), BeforeInstallPromptEvent, usePWAInstall(), CapacitorPluginHandle (+6 more)

### Community 60 - "OTA Workflow Build Steps"
Cohesion: 0.16
Nodes (14): steps, steps, name, run, uses, with, cache, if-no-files-found (+6 more)

### Community 61 - "Profile Manager Modal"
Cohesion: 0.18
Nodes (10): AVATAR_BG_CLASSES, ProfileManagerModal(), buildRefHistoryForGroup(), handleConfirmAndSaveProfile(), handleQuickApproveExistingProfileMatch(), AVATAR_COLORS, ensureMemberInGroupList(), findMatchingGroupByName() (+2 more)

### Community 62 - "Client OTA Bundle Installer"
Cohesion: 0.16
Nodes (20): @fontsource/jetbrains-mono@^5.3.1, @fontsource/outfit@^5.3.1, @fontsource/plus-jakarta-sans@^5.3.1, @fontsource/jetbrains-mono, @fontsource/outfit, @fontsource/plus-jakarta-sans, bootstrapApplication(), ActiveOtaRuntimeMeta (+12 more)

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

### Community 68 - "test-firestore-emulator.ts"
Cohesion: 0.27
Nodes (7): DIRTY_DOZEN_TESTS, DirtyDozenTestCase, HIERARCHICAL_SECURITY_RULE_TESTS, HierarchicalSecurityTestCase, makeValidAdminDoc(), makeValidUnitDoc(), runRealFirestoreEmulatorTests()

### Community 69 - "RosterBulkActionBar.tsx"
Cohesion: 0.28
Nodes (8): BulkCellActionType, QuickCellActionType, RosterBulkActionBar(), RosterBulkActionBarProps, RosterDaySummary, RosterExportPreviewModalProps, EntryRoleMode, RosterRow

### Community 70 - "test-stage63-authorized-admins.ts"
Cohesion: 0.29
Nodes (6): ALL_52_PERMS, makeAssignment(), runStage63Tests(), ScenarioResult, VALID_30_PERMS, ALL_VALID_PERMISSION_KEYS

### Community 71 - "SettingsTab.tsx"
Cohesion: 0.09
Nodes (28): isLeaveSelectionType(), isMultiDayNoteType(), LEAVE_SUB_TYPES, LeaveSubType, NOTE_TYPES, PERSONNEL_ROLE_PRESETS, PROFILE_AVATAR_BG, REST_PRESETS (+20 more)

### Community 72 - "Stage 5 Backup Unit State Sync"
Cohesion: 0.20
Nodes (11): applyUnitDocToLocalState(), convertCloudNotesToLocalNotes(), detectPersonnelGroupChanges(), findMemberInUnit(), findPersonnelUnitMatch(), isGenericGroupLabel(), mergePersonnelGroupChanges(), normalizeGroupCycleMode() (+3 more)

### Community 73 - "OTA Bundle Build Script"
Cohesion: 0.18
Nodes (9): body, builtAt, bytes, chunks, css, identity, js, manifest (+1 more)

### Community 74 - "privateAttachmentService.ts"
Cohesion: 0.29
Nodes (7): storage, ALLOWED_PRIVATE_ATTACHMENT_TYPES, buildPrivateAttachmentStoragePath(), deletePrivateAttachmentFromStorage(), isAllowedPrivateAttachmentMime(), MAX_PRIVATE_ATTACHMENT_BYTES, sanitizeStorageFileName()

### Community 77 - "react"
Cohesion: 0.29
Nodes (5): lucide-react, react, MainAppSkeletonProps, RosterTableSkeleton(), RosterStructureStudioModal()

### Community 78 - "formatFriendlyError"
Cohesion: 0.29
Nodes (7): formatFriendlyError(), handleAddAuthorizedAdmin(), handleClearUnitSupervisor(), handleConfirmAssignGroupSupervisor(), handleConfirmUnitSupervisor(), handleDeleteAnnouncementFromCloud(), handleRemoveAuthorizedAdmin()

### Community 79 - "DeveloperInfoModal.tsx"
Cohesion: 0.33
Nodes (5): APP_RELEASE_HISTORY, APP_VERSION_LABEL, AppReleaseBullet, AppReleaseNote, DeveloperInfoModalProps

### Community 80 - "In-Memory Firestore Test Mock"
Cohesion: 0.36
Nodes (3): createInMemoryFirestoreMock(), cloneDoc(), makeDocRef()

### Community 81 - "PermissibleAuthUser"
Cohesion: 0.40
Nodes (5): BackupServiceContextOptions, AdminMutationRuntimeOptions, RemoveAdminAssignmentOptions, ValidateUnitGroupOperationInput, PermissibleAuthUser

### Community 82 - "BuiltInTestModal.tsx"
Cohesion: 0.50
Nodes (3): BuiltInTestModal(), handleRerun(), BuiltInTestModalProps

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

### Community 88 - "ToastNotification.tsx"
Cohesion: 0.13
Nodes (6): requestSystemNotificationPermission(), SwipeableTimedTopPill(), SwipeableTimedTopPillProps, ToastNotification(), ToastNotificationProps, triggerSystemNotification()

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

### Community 106 - "OTA Runtime Entrypoint"
Cohesion: 0.33
Nodes (4): react-dom@^19.0.0, react-dom, BootedApp(), rootEl

### Community 108 - "Stage 5 Backup Quick Note Modal"
Cohesion: 1.00
Nodes (3): QuickNoteModal(), buildLocalNoteRange(), handleSave()

## Knowledge Gaps
- **30 isolated node(s):** `CREATE`, `UPDATE`, `DELETE`, `LIST`, `GET` (+25 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 821 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **21 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `firebase` connect `Stage 5 Migration & Privacy Dry Run` to `Firestore Security Rules & Tests`, `Institution Unit Cloud Service`, `Package Dependencies`, `Express Backend Server Core`, `App Update & Device Registry`, `Stage 5 Backup Unit Service`, `Admin App Settings & Release Control`, `Main App & Workspace Shell`, `Stage 5 Backup Firebase Config`, `BureauAdminModal.tsx`, `Stage 5 Backup App Shell`, `Roster Bulk Action Controls`, `Stage 5 Backup Roster Modals`, `Official Paper Print & Signatures`, `approvalWorkflow.ts`, `GitHub OTA Release Panel`, `Firebase Client & Native App Check`, `First Launch Auth Screen`, `test-stage65-integrity-shifts-backend.ts`, `Stage 3 Service Integration Tests`, `Profile Manager Modal`, `test-firestore-emulator.ts`, `test-stage63-authorized-admins.ts`, `SettingsTab.tsx`, `privateAttachmentService.ts`?**
  _High betweenness centrality (0.193) - this node is a cross-community bridge._
- **What connects `CREATE`, `UPDATE`, `DELETE` to the rest of the system?**
  _30 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Firestore Security Rules & Tests` be split into smaller, more focused modules?**
  _Cohesion score 0.07936507936507936 - nodes in this community are weakly interconnected._
- **Why does `react` connect `react` to `Package Dependencies`, `Stage 4 Admin UI Tests`, `App Update & Device Registry`, `Stage 5 Migration & Privacy Dry Run`, `Admin Portal Overview & Dialogs`, `Admin App Settings & Release Control`, `SignaturePadBox.tsx`, `Main App & Workspace Shell`, `Admin Live Status & Home Tab`, `AuthorizedAdminDoc`, `BureauAdminModal.tsx`, `Developer Feedback & API Client`, `Stage 5 Backup App Shell`, `Roster Bulk Action Controls`, `Stage 5 Backup Roster Modals`, `Native File & Share Services`, `Official Paper Print & Signatures`, `Roster Canvas Export & Preview`, `approvalWorkflow.ts`, `GitHub OTA Release Panel`, `Security Shift Schedule & Holidays`, `Firebase Client & Native App Check`, `AdminWorkspaceShell.tsx`, `DocumentViewerModal.tsx`, `First Launch Auth Screen`, `useShare.ts`, `3D Interactive Earth Globe`, `platformService.ts`, `Profile Manager Modal`, `Roster Customization & Viewport Zoom`, `RosterBulkActionBar.tsx`, `SettingsTab.tsx`, `DeveloperInfoModal.tsx`, `BuiltInTestModal.tsx`, `Shift Statistics Tab`, `ToastNotification.tsx`, `Swipe Tabs Navigation Hook`, `OTA Runtime Entrypoint`?**
  _High betweenness centrality (0.058) - this node is a cross-community bridge._
- **Should `Institution Unit Cloud Service` be split into smaller, more focused modules?**
  _Cohesion score 0.0686641697877653 - nodes in this community are weakly interconnected._
- **Why does `lucide-react` connect `react` to `Package Dependencies`, `Stage 4 Admin UI Tests`, `Stage 5 Migration & Privacy Dry Run`, `Admin Portal Overview & Dialogs`, `Admin App Settings & Release Control`, `SignaturePadBox.tsx`, `Main App & Workspace Shell`, `Admin Live Status & Home Tab`, `AuthorizedAdminDoc`, `BureauAdminModal.tsx`, `Developer Feedback & API Client`, `Stage 5 Backup App Shell`, `Roster Bulk Action Controls`, `Stage 5 Backup Roster Modals`, `Native File & Share Services`, `Official Paper Print & Signatures`, `Roster Canvas Export & Preview`, `approvalWorkflow.ts`, `GitHub OTA Release Panel`, `Security Shift Schedule & Holidays`, `Firebase Client & Native App Check`, `AdminWorkspaceShell.tsx`, `DocumentViewerModal.tsx`, `First Launch Auth Screen`, `platformService.ts`, `Profile Manager Modal`, `Roster Customization & Viewport Zoom`, `RosterBulkActionBar.tsx`, `SettingsTab.tsx`, `DeveloperInfoModal.tsx`, `BuiltInTestModal.tsx`, `Shift Statistics Tab`, `ToastNotification.tsx`?**
  _High betweenness centrality (0.039) - this node is a cross-community bridge._
- **Should `Android Native APK Updater Plugin` be split into smaller, more focused modules?**
  _Cohesion score 0.05311871227364185 - nodes in this community are weakly interconnected._