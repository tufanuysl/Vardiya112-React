import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import { auth, db } from '../firebase';
import {collection,doc,onSnapshot,query,where} from 'firebase/firestore';
import {buildPersonLockKey} from '../utils/rosterIdentity';
import {addressedTo,inboxAction,inboxGroups,uniqueGroup,type InboxOwner} from '../utils/personalInboxPolicy';
import {
  AppSettings,
  AuthorizedAdminDoc,
  InstitutionUnitDoc,
  RefRecord,
  UnitAnnouncementDoc,
  UnitLeaveRequestDoc,
  UserCloudProfileDoc,
  UserProfile,
} from '../types';
import { isPersonBasedInstitutionUnit, isSamePersonNameTR, trDateFormatter } from '../shiftEngine';
import { ToastMessage } from '../components/ToastNotification';
import { saveOrShareFile } from '../services/files/fileService';
import {
  addUnitAnnouncementToCloud,
  advanceUnitLeaveRequestStageInCloud,
  clearUnitAnnouncementSummaryInCloud,
  deleteUnitAnnouncementFromCloud,
  parseAnnouncementMeta,
  rejectOrDeleteUnitLeaveRequestInCloud,
  saveUserInboxDeletionsToCloud,
} from '../services/institutionUnitService';
import { getSavedSignatureFromStorage } from '../components/SignaturePadBox';
import {
  canUserSignCurrentStage,

  isLeaveRequestPendingStatus,
} from '../utils/approvalWorkflow';

export interface UsePersonalInboxOptions {
  preview: {unitId:string;groupIdx:number;personName:string}|null;
  activeUnit: InstitutionUnitDoc | null;
  activeUnitRef: React.MutableRefObject<InstitutionUnitDoc | null>;
  settings: AppSettings;
  settingsRef: React.MutableRefObject<AppSettings>;
  refHistoryRef: React.MutableRefObject<RefRecord[]>;
  activeProfile: UserProfile | undefined;
  effectiveWorkerName: string;
  currentUser: User | null;
  myAdminDoc: AuthorizedAdminDoc | null;
  isAdminBureauMode: boolean;
  isSuperAdmin: boolean;
  isAuthorizedAdmin: boolean;
  isSessionVerifiedForMainUI: boolean;
  activeUnitAnnouncements: UnitAnnouncementDoc[];
  announcementsLoadedUnitId: string | null;
  activeUnitLeaveRequests: UnitLeaveRequestDoc[];
  cloudUserProfile: UserCloudProfileDoc | null;
  cloudUserProfileResolved: boolean;
  setShowAnnouncementModal: React.Dispatch<React.SetStateAction<boolean>>;
  triggerShiftToast: (title: string, message: string, type?: ToastMessage['type']) => void;
  knownUnits?: InstitutionUnitDoc[];
}

export function usePersonalInbox({
  preview,
  activeUnit,
  activeUnitRef,
  settings,
  settingsRef,
  refHistoryRef,
  activeProfile,
  effectiveWorkerName,
  currentUser,
  myAdminDoc,
  isAdminBureauMode,
  isSuperAdmin,
  isAuthorizedAdmin,
  isSessionVerifiedForMainUI,
  activeUnitAnnouncements,
  announcementsLoadedUnitId,
  activeUnitLeaveRequests,
  cloudUserProfile: signedInProfile,
  cloudUserProfileResolved,
  setShowAnnouncementModal,
  triggerShiftToast,
  knownUnits = [],
}: UsePersonalInboxOptions) {
  const cloudUserProfile=preview?null:signedInProfile;
  const cleanedStaleAnnouncementUnitsRef = useRef<Set<string>>(new Set());

  // General Announcement Notification State for Personnel (Server-persisted + Dismissible once read)
  const activeUnitKeyForAnnouncement = activeUnit?.id || settings.activeUnitId || 'default';

  const activePersonnelIdentity = useMemo(() => {
    if(preview)return preview.unitId===activeUnit?.id ? preview.personName : "";
    const w = (
      effectiveWorkerName ||
      settings.activeWorkerName ||
      settings.personnelWorkerName ||
      ''
    ).trim();
    if (w) return w;
    if (activeProfile?.name && activeProfile.name.trim() !== 'Ana Profilim') {
      return activeProfile.name.trim();
    }
    return '';
  }, [
    preview,activeUnit?.id,effectiveWorkerName,
    settings.activeWorkerName,
    settings.personnelWorkerName,
    activeProfile?.name,
  ]);

  // Auto-clean pre-existing stale parent unit.announcement summary once real subcollection confirms 0 general announcements
  useEffect(() => {
    if (
      !isAdminBureauMode ||
      !(isSuperAdmin || isAuthorizedAdmin) ||
      !activeUnit?.id ||
      announcementsLoadedUnitId !== activeUnit.id
    ) {
      return;
    }
    if (!(activeUnit.announcement || '').trim()) return;
    const hasRealGeneralAnnouncement = activeUnitAnnouncements.some((a) => {
      const meta = parseAnnouncementMeta(a);
      return !meta.isGroupChange && !meta.isPersonal;
    });
    if (hasRealGeneralAnnouncement) return;
    if (cleanedStaleAnnouncementUnitsRef.current.has(activeUnit.id)) return;
    cleanedStaleAnnouncementUnitsRef.current.add(activeUnit.id);
    void clearUnitAnnouncementSummaryInCloud(activeUnit.id);
  }, [
    isAdminBureauMode,
    isSuperAdmin,
    isAuthorizedAdmin,
    activeUnit?.id,
    activeUnit?.announcement,
    announcementsLoadedUnitId,
    activeUnitAnnouncements,
  ]);

  // Real non-group-change announcements for Admin view (subcollection is the single source of truth)
  const adminNonGroupAnnouncements = useMemo<UnitAnnouncementDoc[]>(() => {
    return activeUnitAnnouncements.filter((a) => !parseAnnouncementMeta(a).isGroupChange);
  }, [activeUnitAnnouncements]);

  // Build unified list of general public announcements + individual (bireysel) announcements addressed to this personnel
  // Never fabricate synthetic legacy_ announcements from stale unit.announcement banners.
  const unifiedAnnouncements = useMemo<UnitAnnouncementDoc[]>(() => {
    return activeUnitAnnouncements.filter((a) => {
      const meta = parseAnnouncementMeta(a);
      if (meta.isGroupChange) return false;
      if (meta.isPersonal) {
        if (!meta.targetPersonName) return false;
        if (activePersonnelIdentity) {
          return isSamePersonNameTR(meta.targetPersonName, activePersonnelIdentity);
        }
        return false;
      }
      return true;
    });
  }, [
    activeUnitAnnouncements,
    activePersonnelIdentity,
    isSuperAdmin,
    isAuthorizedAdmin,
  ]);

  const personalInboxStorageKey = useMemo(() => {
    const normalizedPerson = activePersonnelIdentity
      .trim()
      .replace(/\s+/g, ' ')
      .toLocaleLowerCase('tr-TR')
      .replace(/\s+/g, '_');
    const personPart = normalizedPerson || activeProfile?.id || 'default_user';
    return `${preview?"preview_":""}${activeUnitKeyForAnnouncement}__${personPart}`;
  }, [preview,activeUnitKeyForAnnouncement, activePersonnelIdentity, activeProfile?.id]);

  const personalInboxUidKey = useMemo(() => {
    if (preview || !currentUser?.uid || activeUnitKeyForAnnouncement === 'default') return '';
    return `${activeUnitKeyForAnnouncement}__uid_${currentUser.uid}`;
  }, [preview,activeUnitKeyForAnnouncement, currentUser?.uid]);

  const readMergedStoredIdList = useCallback((keys: string[]): string[] => {
    const merged = new Set<string>();
    for (const key of keys) {
      if (!key) continue;
      try {
        const raw = window.localStorage.getItem(key);
        if (!raw) continue;
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          for (const item of parsed) {
            if (typeof item === 'string' && item) {
              merged.add(item);
            }
          }
        }
      } catch {
        // ignore storage parse errors
      }
    }
    return Array.from(merged);
  }, []);

  const writeStoredIdListToKeys = useCallback((keys: string[], nextIds: string[]) => {
    const payload = JSON.stringify(nextIds);
    for (const key of keys) {
      if (!key) continue;
      try {
        window.localStorage.setItem(key, payload);
      } catch {
        // ignore storage write errors
      }
    }
  }, []);

  const personalInboxGlobalUidKey = useMemo(() => {
    if (preview || !currentUser?.uid) return '';
    return `uid_${currentUser.uid}`;
  }, [preview,currentUser?.uid]);

  const dismissedAnnStorageKeys = useMemo(
    () =>
      Array.from(
        new Set(
          [
            `VARDIYA_112_DISMISSED_ANNS_${personalInboxStorageKey}`,
            personalInboxUidKey ? `VARDIYA_112_DISMISSED_ANNS_${personalInboxUidKey}` : '',
            personalInboxGlobalUidKey
              ? `VARDIYA_112_DISMISSED_ANNS_${personalInboxGlobalUidKey}`
              : '',
            `VARDIYA_112_DISMISSED_ANNS_${activeUnitKeyForAnnouncement}`,
          ].filter(Boolean)
        )
      ),
    [
      personalInboxStorageKey,
      personalInboxUidKey,
      personalInboxGlobalUidKey,
      activeUnitKeyForAnnouncement,
    ]
  );

  const deletedAnnStorageKeys = useMemo(
    () =>
      Array.from(
        new Set(
          [
            `VARDIYA_112_DELETED_ANNS_${personalInboxStorageKey}`,
            personalInboxUidKey ? `VARDIYA_112_DELETED_ANNS_${personalInboxUidKey}` : '',
            personalInboxGlobalUidKey
              ? `VARDIYA_112_DELETED_ANNS_${personalInboxGlobalUidKey}`
              : '',
          ].filter(Boolean)
        )
      ),
    [personalInboxStorageKey, personalInboxUidKey, personalInboxGlobalUidKey]
  );

  const dismissedRejectedStorageKeys = useMemo(
    () =>
      Array.from(
        new Set(
          [
            `VARDIYA_112_DISMISSED_REJECTED_REQS_${personalInboxStorageKey}`,
            personalInboxUidKey ? `VARDIYA_112_DISMISSED_REJECTED_REQS_${personalInboxUidKey}` : '',
            personalInboxGlobalUidKey
              ? `VARDIYA_112_DISMISSED_REJECTED_REQS_${personalInboxGlobalUidKey}`
              : '',
            `VARDIYA_112_DISMISSED_REJECTED_REQS_${activeUnitKeyForAnnouncement}`,
          ].filter(Boolean)
        )
      ),
    [
      personalInboxStorageKey,
      personalInboxUidKey,
      personalInboxGlobalUidKey,
      activeUnitKeyForAnnouncement,
    ]
  );

  const deletedRejectedStorageKeys = useMemo(
    () =>
      Array.from(
        new Set(
          [
            `VARDIYA_112_DELETED_REJECTED_REQS_${personalInboxStorageKey}`,
            personalInboxUidKey ? `VARDIYA_112_DELETED_REJECTED_REQS_${personalInboxUidKey}` : '',
            personalInboxGlobalUidKey
              ? `VARDIYA_112_DELETED_REJECTED_REQS_${personalInboxGlobalUidKey}`
              : '',
          ].filter(Boolean)
        )
      ),
    [personalInboxStorageKey, personalInboxUidKey, personalInboxGlobalUidKey]
  );

  const [inboxStorageRevision, setInboxStorageRevision] = useState<number>(0);
  const syncedLocalInboxBackfillRef = useRef<string>('');

  const localDeletedPersonalAnnIds = useMemo(
    () => readMergedStoredIdList(deletedAnnStorageKeys),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [deletedAnnStorageKeys, readMergedStoredIdList, inboxStorageRevision]
  );
  const localDeletedPersonalRejectedReqIds = useMemo(
    () => readMergedStoredIdList(deletedRejectedStorageKeys),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [deletedRejectedStorageKeys, readMergedStoredIdList, inboxStorageRevision]
  );

  const cloudDeletedPersonalAnnIds = useMemo(
    () =>
      Array.isArray(cloudUserProfile?.deletedAnnouncementIds)
        ? cloudUserProfile.deletedAnnouncementIds.filter((id): id is string => typeof id === 'string' && id.length > 0)
        : [],
    [cloudUserProfile?.deletedAnnouncementIds]
  );
  const cloudDeletedPersonalRejectedReqIds = useMemo(
    () =>
      Array.isArray(cloudUserProfile?.deletedRejectedReqIds)
        ? cloudUserProfile.deletedRejectedReqIds.filter((id): id is string => typeof id === 'string' && id.length > 0)
        : [],
    [cloudUserProfile?.deletedRejectedReqIds]
  );

  const dismissedAnnouncementIds = useMemo(
    () => readMergedStoredIdList(dismissedAnnStorageKeys),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [dismissedAnnStorageKeys, readMergedStoredIdList, inboxStorageRevision]
  );
  const deletedPersonalAnnIds = useMemo(
    () => Array.from(new Set([...localDeletedPersonalAnnIds, ...cloudDeletedPersonalAnnIds])),
    [localDeletedPersonalAnnIds, cloudDeletedPersonalAnnIds]
  );
  const dismissedRejectedReqIds = useMemo(
    () => readMergedStoredIdList(dismissedRejectedStorageKeys),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [dismissedRejectedStorageKeys, readMergedStoredIdList, inboxStorageRevision]
  );
  const deletedPersonalRejectedReqIds = useMemo(
    () =>
      Array.from(
        new Set([...localDeletedPersonalRejectedReqIds, ...cloudDeletedPersonalRejectedReqIds])
      ),
    [localDeletedPersonalRejectedReqIds, cloudDeletedPersonalRejectedReqIds]
  );
  const toastedRejectedReqIdsRef = useRef<Set<string>>(new Set());

  const buildInboxCloudFallbackProfile = useCallback(
    () => ({
      activeUnitId:
        activeUnitRef.current?.id ||
        settingsRef.current.personnelUnitId ||
        settingsRef.current.activeUnitId ||
        '',
      activeUnitCity:
        activeUnitRef.current?.city || settingsRef.current.weatherCity || '',
      appRoleMode:
        settingsRef.current.appRoleMode === 'admin'
          ? ('admin' as const)
          : ('personnel' as const),
      workerName:
        activePersonnelIdentity ||
        settingsRef.current.activeWorkerName ||
        cloudUserProfile?.workerName ||
        '',
      myGroupIdx: refHistoryRef.current[0]?.myGroupIdx ?? cloudUserProfile?.myGroupIdx ?? 0,
      kvkkAccepted: Boolean(settingsRef.current.kvkkAccepted),
      theme: settingsRef.current.theme || 'dark',
      defaultStartTab:
        settingsRef.current.defaultStartTab === 'calendar'
          ? ('calendar' as const)
          : ('home' as const),
    }),
    [
      activePersonnelIdentity,
      activeUnitRef,
      cloudUserProfile?.myGroupIdx,
      cloudUserProfile?.workerName,
      refHistoryRef,
      settingsRef,
    ]
  );

  // Mirror cloud-saved inbox deletions into localStorage and backfill any local-only deletions once to Firestore
  useEffect(() => {
    if (preview || !currentUser?.uid || !cloudUserProfileResolved) return;

    const missingLocalAnns = cloudDeletedPersonalAnnIds.filter(
      (id) => !localDeletedPersonalAnnIds.includes(id)
    );
    if (missingLocalAnns.length > 0) {
      writeStoredIdListToKeys(
        deletedAnnStorageKeys,
        Array.from(new Set([...localDeletedPersonalAnnIds, ...cloudDeletedPersonalAnnIds]))
      );
    }

    const missingLocalReqs = cloudDeletedPersonalRejectedReqIds.filter(
      (id) => !localDeletedPersonalRejectedReqIds.includes(id)
    );
    if (missingLocalReqs.length > 0) {
      writeStoredIdListToKeys(
        deletedRejectedStorageKeys,
        Array.from(
          new Set([...localDeletedPersonalRejectedReqIds, ...cloudDeletedPersonalRejectedReqIds])
        )
      );
    }

    const missingCloudAnns = localDeletedPersonalAnnIds.filter(
      (id) => !cloudDeletedPersonalAnnIds.includes(id)
    );
    const missingCloudReqs = localDeletedPersonalRejectedReqIds.filter(
      (id) => !cloudDeletedPersonalRejectedReqIds.includes(id)
    );
    if (missingCloudAnns.length === 0 && missingCloudReqs.length === 0) return;

    const sig = `${currentUser.uid}|a:${missingCloudAnns.join(',')}|r:${missingCloudReqs.join(',')}`;
    if (syncedLocalInboxBackfillRef.current === sig) return;
    syncedLocalInboxBackfillRef.current = sig;

    void saveUserInboxDeletionsToCloud({
      deletedAnnouncementIds: deletedPersonalAnnIds,
      deletedRejectedReqIds: deletedPersonalRejectedReqIds,
      fallbackProfile: buildInboxCloudFallbackProfile(),
    }).catch(() => {
      // Non-blocking background sync
    });
  }, [
    preview,currentUser?.uid,
    cloudUserProfileResolved,
    cloudDeletedPersonalAnnIds,
    cloudDeletedPersonalRejectedReqIds,
    localDeletedPersonalAnnIds,
    localDeletedPersonalRejectedReqIds,
    deletedPersonalAnnIds,
    deletedPersonalRejectedReqIds,
    deletedAnnStorageKeys,
    deletedRejectedStorageKeys,
    writeStoredIdListToKeys,
    buildInboxCloudFallbackProfile,
  ]);

  const persistDismissedAnnouncementIds = useCallback(
    (nextIds: string[]) => {
      const targetKeys = [
        `VARDIYA_112_DISMISSED_ANNS_${personalInboxStorageKey}`,
        personalInboxUidKey ? `VARDIYA_112_DISMISSED_ANNS_${personalInboxUidKey}` : '',
        personalInboxGlobalUidKey ? `VARDIYA_112_DISMISSED_ANNS_${personalInboxGlobalUidKey}` : '',
      ].filter(Boolean);
      writeStoredIdListToKeys(targetKeys, nextIds);
      setInboxStorageRevision((v) => v + 1);
    },
    [personalInboxStorageKey, personalInboxUidKey, personalInboxGlobalUidKey, writeStoredIdListToKeys]
  );

  const persistDeletedPersonalAnnIds = useCallback(
    (nextIds: string[], skipCloudSync = false) => {
      const deduped = Array.from(new Set(nextIds));
      writeStoredIdListToKeys(deletedAnnStorageKeys, deduped);
      setInboxStorageRevision((v) => v + 1);
      if (!preview && !skipCloudSync && auth.currentUser) {
        void saveUserInboxDeletionsToCloud({
          deletedAnnouncementIds: deduped,
          deletedRejectedReqIds: deletedPersonalRejectedReqIds,
          fallbackProfile: buildInboxCloudFallbackProfile(),
        }).catch(() => {
          // Non-blocking cloud sync
        });
      }
    },
    [
      deletedAnnStorageKeys,
      writeStoredIdListToKeys,
      deletedPersonalRejectedReqIds,
      preview,buildInboxCloudFallbackProfile,
    ]
  );

  const persistDismissedRejectedReqIds = useCallback(
    (nextIds: string[]) => {
      const targetKeys = [
        `VARDIYA_112_DISMISSED_REJECTED_REQS_${personalInboxStorageKey}`,
        personalInboxUidKey ? `VARDIYA_112_DISMISSED_REJECTED_REQS_${personalInboxUidKey}` : '',
        personalInboxGlobalUidKey
          ? `VARDIYA_112_DISMISSED_REJECTED_REQS_${personalInboxGlobalUidKey}`
          : '',
      ].filter(Boolean);
      writeStoredIdListToKeys(targetKeys, nextIds);
      setInboxStorageRevision((v) => v + 1);
    },
    [personalInboxStorageKey, personalInboxUidKey, personalInboxGlobalUidKey, writeStoredIdListToKeys]
  );

  const persistDeletedPersonalRejectedReqIds = useCallback(
    (nextIds: string[], skipCloudSync = false) => {
      const deduped = Array.from(new Set(nextIds));
      writeStoredIdListToKeys(deletedRejectedStorageKeys, deduped);
      setInboxStorageRevision((v) => v + 1);
      if (!preview && !skipCloudSync && auth.currentUser) {
        void saveUserInboxDeletionsToCloud({
          deletedAnnouncementIds: deletedPersonalAnnIds,
          deletedRejectedReqIds: deduped,
          fallbackProfile: buildInboxCloudFallbackProfile(),
        }).catch(() => {
          // Non-blocking cloud sync
        });
      }
    },
    [
      deletedRejectedStorageKeys,
      writeStoredIdListToKeys,
      deletedPersonalAnnIds,
      preview,buildInboxCloudFallbackProfile,
    ]
  );

  const isInboxCloudReady = !currentUser?.uid || cloudUserProfileResolved;

  // Personnel-only visible lists (individual deletions sync to user's own cloud profile, never touching other users)
  const personnelVisibleAnnouncements = useMemo(
    () =>
      isInboxCloudReady
        ? unifiedAnnouncements.filter((a) => !deletedPersonalAnnIds.includes(a.id))
        : [],
    [isInboxCloudReady, unifiedAnnouncements, deletedPersonalAnnIds]
  );

  const adminGroupChangeNotifications = useMemo<UnitAnnouncementDoc[]>(
    () =>
      activeUnitAnnouncements.filter(
        (ann) => ann.attachmentType === 'GROUP_CHANGE_NOTIF' && Boolean(ann.attachmentName)
      ),
    [activeUnitAnnouncements]
  );

  // Targeted group-change notifications addressed to the logged-in personnel
  // A personal preview must never inherit the inspecting account's full unit feed.
  const personnelGroupChangeNotifications = useMemo<UnitAnnouncementDoc[]>(() => {
    if (isAdminBureauMode || !isSessionVerifiedForMainUI || !isInboxCloudReady) {
      return [];
    }
    return activeUnitAnnouncements.filter((ann) => {
      if (ann.attachmentType !== 'GROUP_CHANGE_NOTIF' || !ann.attachmentName) {
        return false;
      }
      if (deletedPersonalAnnIds.includes(ann.id)) {
        return false;
      }
      if (!activePersonnelIdentity) {
        return false;
      }
      return isSamePersonNameTR(ann.attachmentName, activePersonnelIdentity);
    });
  }, [
    isAdminBureauMode,
    isSessionVerifiedForMainUI,
    isInboxCloudReady,
    activePersonnelIdentity,
    isSuperAdmin,
    isAuthorizedAdmin,
    activeUnitAnnouncements,
    deletedPersonalAnnIds,
  ]);

  // Never resolve a preview using the inspecting administrator's UID or permissions.
  const previewKey = preview
    ? JSON.stringify([currentUser?.uid, preview.unitId, preview.personName, preview.groupIdx])
    : '';
  const [linked, setLinked] = useState<{
    key: string;
    uid: string;
    admin: AuthorizedAdminDoc | null;
  } | null>(null);
  useEffect(() => {
    setLinked(null);
    if (!preview || !isSuperAdmin || activeUnit?.id !== preview.unitId) return;
    let stopAccount = () => {},
      stopAdmin = () => {};
    const reset = () => {
      stopAccount();
      stopAdmin();
      setLinked(null);
    };
    const key = buildPersonLockKey(preview.personName);
    if (!key) return;
    const stop = onSnapshot(
      doc(db, 'units', preview.unitId, 'profileLocks', key),
      (snap) => {
        reset();
        const data = snap.data();
        if (
          data &&
          (data.verificationStatus !== 'VERIFIED' ||
            data.unitId !== preview.unitId ||
            data.groupIdx !== preview.groupIdx ||
            !isSamePersonNameTR(data.personName, preview.personName) ||
            !data.ownerUid)
        ) {
          setLinked({ key: previewKey, uid: '', admin: null });
          return;
        }
        const uid: string = data?.ownerUid ?? '';
        const base = { key: previewKey, uid, admin: null };
        setLinked(base);
        if (!uid) return;
        stopAccount = onSnapshot(
          query(collection(db, 'delegationAccounts'), where('uid', '==', uid)),
          (bindings) => {
            stopAdmin();
            setLinked(base);
            if (bindings.size > 1) return;
            if (bindings.size === 1) {
              stopAdmin = onSnapshot(
                doc(db, 'authorizedAdmins', bindings.docs[0].id),
                (account) => {
                  const accountData = account.data() as AuthorizedAdminDoc | undefined;
                  const validAccount =
                    accountData &&
                    accountData.email?.trim().toLowerCase() === bindings.docs[0].id &&
                    !accountData.suspended &&
                    (!accountData.uid || accountData.uid.trim() === uid)
                      ? accountData
                      : null;
                  setLinked({
                    ...base,
                    // The account binding and profile lock independently confirm the same UID.
                    admin: validAccount ? { ...validAccount, uid } : null,
                  });
                },
                () => setLinked(base),
              );
              return;
            }
            // Fallback for Super Admin preview when delegationAccounts binding is absent:
            // match strictly by UID-bound personnelDirectory email (since authorizedAdmins cannot store uid per Firestore rules)
            let stopDir = () => {};
            let stopDirAdmin = () => {};
            const stopUidQuery = onSnapshot(
              query(collection(db, 'authorizedAdmins'), where('uid', '==', uid)),
              (adminsSnap) => {
                const candidates = adminsSnap.docs.map((d) => d.data() as AuthorizedAdminDoc);
                const byUid =
                  candidates.length === 1 &&
                  candidates.find((c) => (c.uid || '').trim() === uid && !c.suspended);
                if (byUid) {
                  stopDir();
                  stopDirAdmin();
                  stopDir = () => {};
                  stopDirAdmin = () => {};
                  setLinked({ ...base, admin: byUid });
                  return;
                }
                stopDir();
                stopDirAdmin();
                stopDirAdmin = () => {};
                stopDir = onSnapshot(
                  doc(db, 'units', preview.unitId, 'personnelDirectory', key),
                  (dirSnap) => {
                    stopDirAdmin();
                    stopDirAdmin = () => {};
                    const dirData = dirSnap.data() as { ownerUid?: string; email?: string } | undefined;
                    const dirEmail = (dirData?.email || '').trim().toLowerCase();
                    if (!dirData || dirData.ownerUid !== uid || !dirEmail.includes('@')) {
                      setLinked(base);
                      return;
                    }
                    stopDirAdmin = onSnapshot(
                      doc(db, 'authorizedAdmins', dirEmail),
                      (account) => {
                        const accountData = account.data() as AuthorizedAdminDoc | undefined;
                        const validAccount =
                          accountData &&
                          accountData.email?.trim().toLowerCase() === dirEmail &&
                          !accountData.suspended &&
                          (!accountData.uid || accountData.uid.trim() === uid)
                            ? accountData
                            : null;
                        setLinked({
                          ...base,
                          admin: validAccount ? { ...validAccount, uid } : null,
                        });
                      },
                      () => setLinked(base),
                    );
                  },
                  () => setLinked(base),
                );
              },
              () => setLinked(base),
            );
            stopAdmin = () => {
              stopUidQuery();
              stopDir();
              stopDirAdmin();
            };
          },
          () => {
            stopAdmin();
            setLinked(base);
          },
        );
      },
      reset,
    );
    return () => {
      stop();
      stopAccount();
      stopAdmin();
    };
  }, [preview, previewKey, activeUnit?.id, isSuperAdmin]);
  const owner = useMemo<InboxOwner | null>(() => {
    if (!activeUnit || !currentUser?.emailVerified) return null;
    const admin = preview
      ? (linked?.admin ?? null)
      : myAdminDoc &&
          (myAdminDoc.email || '').trim().toLowerCase() === (currentUser.email || '').trim().toLowerCase() &&
          (!myAdminDoc.uid || myAdminDoc.uid.trim() === currentUser.uid)
        ? { ...myAdminDoc, uid: myAdminDoc.uid?.trim() || currentUser.uid }
        : null;
    const ownerName = activePersonnelIdentity || (!preview && admin?.name ? admin.name.trim() : '');
    if (!ownerName) return null;
    const rawGroup = uniqueGroup(activeUnit, ownerName);
    const group =
      rawGroup >= 0
        ? rawGroup
        : isPersonBasedInstitutionUnit(activeUnit) &&
            isSamePersonNameTR(activeUnit.unitSupervisorName || '', ownerName)
          ? 0
          : -1;
    if (preview && (!isSuperAdmin || linked?.key !== previewKey || group !== preview.groupIdx))
      return null;
    return {
      name: ownerName,
      uid: preview ? linked!.uid : currentUser.uid,
      group,
      unitId: activeUnit.id,
      preview: !!preview,
      supervised: inboxGroups(activeUnit, ownerName, admin, knownUnits, preview ? linked!.uid : currentUser.uid),
    };
  }, [
    activeUnit,
    activePersonnelIdentity,
    currentUser,
    preview,
    isSuperAdmin,
    linked,
    previewKey,
    myAdminDoc,
    knownUnits,
  ]);
  const userSupervisedGroups = useMemo(() => owner?.supervised ?? [], [owner]);

  const personnelVisibleRejectedRequests = useMemo(() => {
    if (
      isAdminBureauMode ||
      !isSessionVerifiedForMainUI ||
      !activePersonnelIdentity ||
      !isInboxCloudReady
    ) {
      return [];
    }
    return activeUnitLeaveRequests.filter(
      (req) =>
        req.status === 'REJECTED' &&
        addressedTo(owner, req) &&
        !deletedPersonalRejectedReqIds.includes(req.id),
    );
  }, [
    isAdminBureauMode,
    isSessionVerifiedForMainUI,
    activePersonnelIdentity,
    isInboxCloudReady,
    activeUnitLeaveRequests,
    owner,
    deletedPersonalRejectedReqIds,
  ]);

  const unreadAnnouncements = useMemo(
    () => personnelVisibleAnnouncements.filter((a) => !dismissedAnnouncementIds.includes(a.id)),
    [personnelVisibleAnnouncements, dismissedAnnouncementIds],
  );

  const unreadGroupChangeNotifications = useMemo(
    () => personnelGroupChangeNotifications.filter((a) => !dismissedAnnouncementIds.includes(a.id)),
    [personnelGroupChangeNotifications, dismissedAnnouncementIds],
  );

  const unreadRejectedLeaveRequests = useMemo(
    () =>
      personnelVisibleRejectedRequests.filter((req) => !dismissedRejectedReqIds.includes(req.id)),
    [personnelVisibleRejectedRequests, dismissedRejectedReqIds],
  );

  const personnelActionableRequests = useMemo(() => {
    if (isAdminBureauMode || !isSessionVerifiedForMainUI || (!preview && !isInboxCloudReady) || !owner) return [];
    return activeUnitLeaveRequests.filter((req) => {
      if (!inboxAction(owner, req)) return false;
      if (preview) return true;
      const perm = canUserSignCurrentStage({
        req,
        workerName: owner.name,
        myAdminDoc,
        isSuperAdmin: false,
        isAuthorizedAdmin: !!myAdminDoc,
        isAdminPortal: false,
        unit: activeUnit,
        authUser: currentUser,
        fallbackGroupMembers: settings.groupMembers,
        fallbackGroupNames: settings.groupNames,
        knownUnits,
      });
      return (
        perm.canSign && (perm.personalActionRole === 'PARTNER' || perm.personalActionRole === 'GS')
      );
    });
  }, [
    isAdminBureauMode,
    isSessionVerifiedForMainUI,
    isInboxCloudReady,
    owner,
    preview,
    currentUser,
    myAdminDoc,
    activeUnit,
    settings.groupMembers,
    settings.groupNames,
    activeUnitLeaveRequests,
    knownUnits,
  ]);

  const [busyInboxApprovalId, setBusyInboxApprovalId] = useState<string | null>(null);
  const [inboxRejectingId, setInboxRejectingId] = useState<string | null>(null);
  const [inboxRejectReason, setInboxRejectReason] = useState<string>('');
  const toastedActionableReqIdsRef = useRef<Set<string>>(new Set());
  const toastedGroupChangeIdsRef = useRef<Set<string>>(new Set());

  // Official leave / report / shift swap petitions stored in Settings → Dilekçelerim (strictly isolated per personnel)
  const personnelApprovedPetitions = useMemo(() => {
    if (!isSessionVerifiedForMainUI || !activePersonnelIdentity) return [];
    return activeUnitLeaveRequests
      .filter(
        (req) =>
          (req.type === 'İzin / Rapor' || req.type === 'Nöbet Değişimi') &&
          (addressedTo(owner,req)||addressedTo(owner,req,true))
      )
      .sort((a, b) => {
        const toMs = (v: unknown): number =>
          typeof v === 'number'
            ? v
            : typeof (v as { toMillis?: () => number } | null)?.toMillis === 'function'
            ? (v as { toMillis: () => number }).toMillis()
            : 0;
        const diff = (toMs(b.updatedAt) || toMs(b.createdAt)) - (toMs(a.updatedAt) || toMs(a.createdAt));
        return diff !== 0 ? diff : (b.startDate || '').localeCompare(a.startDate || '');
      });
  }, [
    isSessionVerifiedForMainUI,
    activePersonnelIdentity,
    activeUnit?.id,owner,
    activeUnitLeaveRequests,
  ]);

  const hasUnreadAnnouncement =
    unreadAnnouncements.length > 0 || unreadGroupChangeNotifications.length > 0;
  const hasUnreadRejectedLeaveRequest = unreadRejectedLeaveRequests.length > 0;
  const totalPersonnelInboxCount =
    personnelActionableRequests.length +
    personnelGroupChangeNotifications.length +
    personnelVisibleAnnouncements.length +
    personnelVisibleRejectedRequests.length;
  const totalUnreadPersonalNotifCount =
    personnelActionableRequests.length +
    unreadGroupChangeNotifications.length +
    unreadAnnouncements.length +
    unreadRejectedLeaveRequests.length;
  const hasUnreadPersonalNotif = totalUnreadPersonalNotifCount > 0;

  const handleOpenAnnouncementModal = useCallback(() => {
    if (!preview && !isAdminBureauMode) {
      if (
        personnelVisibleAnnouncements.length > 0 ||
        personnelGroupChangeNotifications.length > 0
      ) {
        const allAnnIds = Array.from(
          new Set([
            ...dismissedAnnouncementIds,
            ...personnelVisibleAnnouncements.map((a) => a.id),
            ...personnelGroupChangeNotifications.map((a) => a.id),
          ])
        );
        persistDismissedAnnouncementIds(allAnnIds);
      }
      if (personnelVisibleRejectedRequests.length > 0) {
        const allReqIds = Array.from(
          new Set([
            ...dismissedRejectedReqIds,
            ...personnelVisibleRejectedRequests.map((r) => r.id),
          ])
        );
        persistDismissedRejectedReqIds(allReqIds);
      }
    }
    setShowAnnouncementModal(true);
  }, [
    preview,
    isAdminBureauMode,
    personnelVisibleAnnouncements,
    personnelGroupChangeNotifications,
    personnelVisibleRejectedRequests,
    dismissedAnnouncementIds,
    dismissedRejectedReqIds,
    persistDismissedAnnouncementIds,
    persistDismissedRejectedReqIds,
    setShowAnnouncementModal,
  ]);

  const handleDeletePersonalAnnouncement = useCallback(
    (annId: string) => {
      const nextDeleted = Array.from(new Set([...deletedPersonalAnnIds, annId]));
      persistDeletedPersonalAnnIds(nextDeleted);
      const nextDismissed = Array.from(new Set([...dismissedAnnouncementIds, annId]));
      persistDismissedAnnouncementIds(nextDismissed);
    },
    [
      deletedPersonalAnnIds,
      dismissedAnnouncementIds,
      persistDeletedPersonalAnnIds,
      persistDismissedAnnouncementIds,
    ]
  );

  const handleDeletePersonalRejectedRequest = useCallback(
    (reqId: string) => {
      const nextDeleted = Array.from(new Set([...deletedPersonalRejectedReqIds, reqId]));
      persistDeletedPersonalRejectedReqIds(nextDeleted);
      const nextDismissed = Array.from(new Set([...dismissedRejectedReqIds, reqId]));
      persistDismissedRejectedReqIds(nextDismissed);
    },
    [
      deletedPersonalRejectedReqIds,
      dismissedRejectedReqIds,
      persistDeletedPersonalRejectedReqIds,
      persistDismissedRejectedReqIds,
    ]
  );

  const handleClearAllPersonalNotifications = useCallback(() => {
    let nextAnnIds = deletedPersonalAnnIds;
    let nextReqIds = deletedPersonalRejectedReqIds;

    if (
      personnelVisibleAnnouncements.length > 0 ||
      personnelGroupChangeNotifications.length > 0
    ) {
      nextAnnIds = Array.from(
        new Set([
          ...deletedPersonalAnnIds,
          ...personnelVisibleAnnouncements.map((a) => a.id),
          ...personnelGroupChangeNotifications.map((a) => a.id),
        ])
      );
      persistDeletedPersonalAnnIds(nextAnnIds, true);
      persistDismissedAnnouncementIds(
        Array.from(new Set([...dismissedAnnouncementIds, ...nextAnnIds]))
      );
    }
    if (personnelVisibleRejectedRequests.length > 0) {
      nextReqIds = Array.from(
        new Set([
          ...deletedPersonalRejectedReqIds,
          ...personnelVisibleRejectedRequests.map((r) => r.id),
        ])
      );
      persistDeletedPersonalRejectedReqIds(nextReqIds, true);
      persistDismissedRejectedReqIds(
        Array.from(new Set([...dismissedRejectedReqIds, ...nextReqIds]))
      );
    }
    if (!preview && auth.currentUser) {
      void saveUserInboxDeletionsToCloud({
        deletedAnnouncementIds: nextAnnIds,
        deletedRejectedReqIds: nextReqIds,
        fallbackProfile: buildInboxCloudFallbackProfile(),
      }).catch(() => {
        // Non-blocking cloud sync
      });
    }
    triggerShiftToast(
      'Bildirim Kutusu Temizlendi',
      'Tüm bildirimler hesabınız için kalıcı olarak silindi.',
      'custom'
    );
  }, [
    preview,
    personnelVisibleAnnouncements,
    personnelGroupChangeNotifications,
    personnelVisibleRejectedRequests,
    deletedPersonalAnnIds,
    dismissedAnnouncementIds,
    deletedPersonalRejectedReqIds,
    dismissedRejectedReqIds,
    persistDeletedPersonalAnnIds,
    persistDismissedAnnouncementIds,
    persistDeletedPersonalRejectedReqIds,
    persistDismissedRejectedReqIds,
    buildInboxCloudFallbackProfile,
    triggerShiftToast,
  ]);

  const handleMarkAllAnnouncementsReadAndClose = useCallback(() => {
    if (preview) return;
    const allIds = Array.from(
      new Set([
        ...dismissedAnnouncementIds,
        ...personnelVisibleAnnouncements.map((a) => a.id),
        ...personnelGroupChangeNotifications.map((a) => a.id),
      ])
    );
    persistDismissedAnnouncementIds(allIds);
    setShowAnnouncementModal(false);
  }, [
    preview,
    dismissedAnnouncementIds,
    personnelVisibleAnnouncements,
    personnelGroupChangeNotifications,
    persistDismissedAnnouncementIds,
    setShowAnnouncementModal,
  ]);

  const handleMarkAllRejectedRequestsReadAndClose = useCallback(() => {
    if (preview) return;
    if (unreadRejectedLeaveRequests.length > 0) {
      const allIds = Array.from(
        new Set([...dismissedRejectedReqIds, ...unreadRejectedLeaveRequests.map((r) => r.id)])
      );
      persistDismissedRejectedReqIds(allIds);
    }
  }, [preview, dismissedRejectedReqIds, unreadRejectedLeaveRequests, persistDismissedRejectedReqIds]);

  const handleQuickApproveFromPersonalInbox = useCallback(
    async (req: UnitLeaveRequestDoc) => {
      if(preview || !personnelActionableRequests.includes(req))return;
      const signerIdentity =
        owner?.name ||
        activePersonnelIdentity ||
        myAdminDoc?.name ||
        currentUser?.displayName ||
        'Yetkili';
      const perm = canUserSignCurrentStage({
        req,
        workerName: signerIdentity,
        myAdminDoc,
        isSuperAdmin: false,
        isAuthorizedAdmin: !!myAdminDoc,
        authUser: currentUser,
        isAdminPortal: false,
        unit: activeUnit,
        fallbackGroupMembers: settings.groupMembers,
        fallbackGroupNames: settings.groupNames,
        knownUnits,
      });
      if (!perm.canSign || (perm.personalActionRole !== 'PARTNER' && perm.personalActionRole !== 'GS')) {
        triggerShiftToast(
          'Yetki Sınırı',
          perm.reasonLabel || 'Bu onay aşaması bireysel bildirim kutusundan onaylanamaz.',
          'custom'
        );
        return;
      }
      setBusyInboxApprovalId(req.id);
      try {
        const savedSig = getSavedSignatureFromStorage(signerIdentity);
        const res = await advanceUnitLeaveRequestStageInCloud({
          reqDoc: req,
          signerName: signerIdentity,
          signatureDataUrl: savedSig || undefined,
          isAdminPortal: false,
          overrideNextStatus: perm.personalNextStatus,
          overrideApprovalKey: perm.personalApprovalKey,
          unit: activeUnit,
          myAdminDoc,
          activeAssignmentId: null,
        });
        if (perm.personalActionRole === 'GS' && res.nextStatus === 'PENDING_GS') {
          triggerShiftToast(
            '👑 Grup Sorumlusu (GS) Onayı Verildi',
            `${req.personName} (${req.type}) talebini onayladınız. Diğer grubun GS onayı bekleniyor.`,
            'custom'
          );
        } else if (perm.personalApprovalKey === 'gs' || res.nextStatus === 'PENDING_BUREAU') {
          triggerShiftToast(
            '👑 Grup Sorumlusu (GS) Onayı Verildi',
            `${req.personName} (${req.type}) talebi onaylandı ve İdari Büroya iletildi.`,
            'custom'
          );
        } else if (perm.personalApprovalKey === 'partner' || res.nextStatus === 'PENDING_GS') {
          triggerShiftToast(
            '✓ Karşı Personel Onayı Verildi',
            `${req.personName} nöbet değişimi talebi onaylandı ve Grup Sorumlusuna (GS) iletildi.`,
            'custom'
          );
        } else {
          triggerShiftToast(
            '✓ Talep Onaylandı',
            `${req.personName} (${req.type}) talebi bir sonraki aşamaya iletildi.`,
            'custom'
          );
        }
      } catch (err) {
        triggerShiftToast(
          'Onay İşlemi Tamamlanamadı',
          err instanceof Error ? err.message : 'Talep onaylanırken bir hata oluştu.',
          'custom'
        );
      } finally {
        setBusyInboxApprovalId(null);
      }
    },
    [
      preview,
      personnelActionableRequests,
      owner?.name,
      activePersonnelIdentity,
      myAdminDoc,
      currentUser,
      activeUnit,
      settings.groupMembers,
      settings.groupNames,
      knownUnits,
      triggerShiftToast,
    ]
  );

  const handleQuickRejectFromPersonalInbox = useCallback(
    async (req: UnitLeaveRequestDoc) => {
      if(preview || !personnelActionableRequests.includes(req))return;
      const signerIdentity =
        activePersonnelIdentity || myAdminDoc?.name || currentUser?.displayName || 'Grup Sorumlusu';
      setBusyInboxApprovalId(req.id);
      try {
        await rejectOrDeleteUnitLeaveRequestInCloud(
          req.unitId,
          req.id,
          inboxRejectReason.trim() || undefined,
          req.desc,
          signerIdentity,
          {
            unit: activeUnit,
            myAdminDoc,
            activeAssignmentId: null,
          }
        );
        setInboxRejectingId(null);
        setInboxRejectReason('');
        triggerShiftToast(
          'Talep Reddedildi',
          `${req.personName} personeline ret bildirimi gönderildi.`,
          'custom'
        );
      } catch (err) {
        triggerShiftToast(
          'İşlem Başarısız',
          err instanceof Error ? err.message : 'Talep reddedilemedi.',
          'custom'
        );
      } finally {
        setBusyInboxApprovalId(null);
      }
    },
    [
      preview,
      personnelActionableRequests,
      activePersonnelIdentity,
      myAdminDoc,
      currentUser?.displayName,
      activeUnit,
      inboxRejectReason,
      triggerShiftToast,
    ]
  );

  const hasToastedInboxKey = useCallback(
    (token: string): boolean => {
      const storageKey = `VARDIYA_112_TOASTED_INBOX_${personalInboxStorageKey}`;
      try {
        const raw = window.localStorage.getItem(storageKey);
        if (!raw) return false;
        const arr = JSON.parse(raw);
        return Array.isArray(arr) && arr.includes(token);
      } catch {
        return false;
      }
    },
    [personalInboxStorageKey]
  );

  const markToastedInboxKeys = useCallback(
    (tokens: string[]) => {
      if (tokens.length === 0) return;
      const storageKey = `VARDIYA_112_TOASTED_INBOX_${personalInboxStorageKey}`;
      try {
        const raw = window.localStorage.getItem(storageKey);
        const prev: string[] = raw ? JSON.parse(raw) : [];
        const merged = Array.from(new Set([...(Array.isArray(prev) ? prev : []), ...tokens])).slice(
          -200
        );
        window.localStorage.setItem(storageKey, JSON.stringify(merged));
      } catch {
        // ignore storage errors
      }
    },
    [personalInboxStorageKey]
  );

  // Trigger instant in-app notification whenever a new GS / Partner approval request arrives in the user's personal inbox
  useEffect(() => {
    if (preview || isAdminBureauMode || personnelActionableRequests.length === 0) return;
    const newlyArrived = personnelActionableRequests.filter((req) => {
      const token = `act:${req.id}:${req.status}`;
      return !toastedActionableReqIdsRef.current.has(token) && !hasToastedInboxKey(token);
    });
    if (newlyArrived.length === 0) return;
    const tokens = newlyArrived.map((req) => `act:${req.id}:${req.status}`);
    tokens.forEach((t) => toastedActionableReqIdsRef.current.add(t));
    markToastedInboxKeys(tokens);
    const latest = newlyArrived[0];
    const isGsStage = latest.status === 'PENDING_GS' || userSupervisedGroups.includes(latest.groupIdx);
    triggerShiftToast(
      isGsStage
        ? '👑 GS Onay Talebi Bildirim Kutunuzda'
        : '✍️ Nöbet Değişimi Onay Talebi',
      `${latest.personName} · ${latest.type} (${trDateFormatter(
        latest.startDate
      )}) bildirim kutunuzdan onayınızı bekliyor.`,
      'custom'
    );
  }, [
    preview,
    isAdminBureauMode,
    personnelActionableRequests,
    userSupervisedGroups,
    triggerShiftToast,
    hasToastedInboxKey,
    markToastedInboxKeys,
  ]);

  // Trigger instant in-app notification whenever the admin changes this worker's shift group
  useEffect(() => {
    if (preview || isAdminBureauMode || unreadGroupChangeNotifications.length === 0) return;
    const newlyChanged = unreadGroupChangeNotifications.filter((ann) => {
      const token = `grp:${ann.id}`;
      return !toastedGroupChangeIdsRef.current.has(token) && !hasToastedInboxKey(token);
    });
    if (newlyChanged.length === 0) return;
    const tokens = newlyChanged.map((ann) => `grp:${ann.id}`);
    tokens.forEach((t) => toastedGroupChangeIdsRef.current.add(t));
    markToastedInboxKeys(tokens);
    const latest = newlyChanged[0];
    triggerShiftToast(
      '🔄 Vardiya Grubunuz Değiştirildi',
      latest.content,
      'custom'
    );
  }, [
    preview,
    isAdminBureauMode,
    unreadGroupChangeNotifications,
    triggerShiftToast,
    hasToastedInboxKey,
    markToastedInboxKeys,
  ]);

  // Trigger instant in-app + OS notification & tone whenever a new rejection arrives for this worker
  useEffect(() => {
    if (preview || unreadRejectedLeaveRequests.length === 0) return;
    const newlyRejected = unreadRejectedLeaveRequests.filter((req) => {
      const token = `rej:${req.id}`;
      return !toastedRejectedReqIdsRef.current.has(token) && !hasToastedInboxKey(token);
    });
    if (newlyRejected.length === 0) return;

    const tokens = newlyRejected.map((req) => `rej:${req.id}`);
    tokens.forEach((t) => toastedRejectedReqIdsRef.current.add(t));
    markToastedInboxKeys(tokens);
    const latest = newlyRejected[0];
    const dateRange =
      latest.endDate && latest.endDate !== latest.startDate
        ? `${trDateFormatter(latest.startDate)} – ${trDateFormatter(latest.endDate)}`
        : trDateFormatter(latest.startDate);
    const reasonText =
      latest.desc && latest.desc.includes('Red Nedeni:')
        ? ` (${latest.desc.slice(latest.desc.indexOf('Red Nedeni:'))})`
        : '';

    triggerShiftToast(
      'Talebiniz Yönetici Tarafından Reddedildi',
      `${latest.type} (${dateRange}) talebiniz reddedildi.${reasonText}`,
      'rejected'
    );
  }, [
    preview,
    unreadRejectedLeaveRequests,
    triggerShiftToast,
    hasToastedInboxKey,
    markToastedInboxKeys,
  ]);

  const handleDownloadAnnouncementAttachment = useCallback(
    async (ann: UnitAnnouncementDoc) => {
      if (!ann.attachmentDataUrl) return;
      const meta = parseAnnouncementMeta(ann);
      const fileName = meta.cleanAttachmentName || 'resmi_yazi.pdf';
      const mimeType = meta.cleanAttachmentType || 'application/pdf';
      const res = await saveOrShareFile({
        fileName,
        mimeType,
        dataUrl: ann.attachmentDataUrl,
        mode: 'download',
        title: ann.title || 'Resmi Duyuru Eki',
        text: fileName,
        dialogTitle: 'Duyuru Ekini Kaydet / Aç',
        preferFileOpener: true,
      });

      if (!res.ok) {
        triggerShiftToast(
          'Dosya İndirilemedi',
          res.error || 'Duyuru eki cihazınıza kaydedilemedi. Lütfen önizleme üzerinden Paylaş seçeneğini deneyin.',
          'custom'
        );
      }
    },
    [triggerShiftToast]
  );

  // Admin Quick Announcement Publisher State
  const [adminAnnTitle, setAdminAnnTitle] = useState<string>('');
  const [adminAnnContent, setAdminAnnContent] = useState<string>('');
  const [adminAnnAttachName, setAdminAnnAttachName] = useState<string>('');
  const [adminAnnAttachType, setAdminAnnAttachType] = useState<string>('');
  const [adminAnnAttachDataUrl, setAdminAnnAttachDataUrl] = useState<string>('');
  const [publishingAdminAnn, setPublishingAdminAnn] = useState<boolean>(false);

  const handleSelectAdminAnnouncementFile = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;
      if (file.size > 5 * 1024 * 1024) {
        triggerShiftToast(
          'Dosya Boyutu Sınırı',
          'Eklenen resmi yazı veya PDF dosyası en fazla 5 MB olabilir.',
          'custom'
        );
        e.target.value = '';
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        const result = typeof reader.result === 'string' ? reader.result : '';
        if (result) {
          setAdminAnnAttachName(file.name);
          setAdminAnnAttachType(file.type || 'application/pdf');
          setAdminAnnAttachDataUrl(result);
        }
      };
      reader.readAsDataURL(file);
      e.target.value = '';
    },
    [triggerShiftToast]
  );

  const handlePublishAdminAnnouncement = useCallback(async () => {
    const targetUnitId = activeUnit?.id || settings.activeUnitId;
    if (!targetUnitId) {
      triggerShiftToast(
        'Aktif Kurum Seçilmedi',
        'Duyuru yayınlamak için önce Yönetici Panelinden bir kurum seçmeli veya oluşturmalısınız.',
        'custom'
      );
      return;
    }
    const cleanContent = adminAnnContent.trim();
    if (!cleanContent) {
      triggerShiftToast('Duyuru Metni Boş', 'Lütfen yayınlanacak duyuru metnini yazın.', 'custom');
      return;
    }
    setPublishingAdminAnn(true);
    try {
      await addUnitAnnouncementToCloud({
        unitId: targetUnitId,
        title: adminAnnTitle.trim() || 'Resmi Kurum Duyurusu',
        content: cleanContent,
        attachmentName: adminAnnAttachName,
        attachmentType: adminAnnAttachType,
        attachmentDataUrl: adminAnnAttachDataUrl,
      });
      setAdminAnnTitle('');
      setAdminAnnContent('');
      setAdminAnnAttachName('');
      setAdminAnnAttachType('');
      setAdminAnnAttachDataUrl('');
      triggerShiftToast(
        'Duyuru Sunucuya Kaydedildi',
        'Yeni kurum duyurusu tüm personellere bildirim olarak yayınlandı.',
        'custom'
      );
    } catch (err) {
      triggerShiftToast(
        'Duyuru Yayınlanamadı',
        err instanceof Error ? err.message : 'Sunucu bağlantı hatası oluştu.',
        'custom'
      );
    } finally {
      setPublishingAdminAnn(false);
    }
  }, [
    activeUnit?.id,
    settings.activeUnitId,
    adminAnnTitle,
    adminAnnContent,
    adminAnnAttachName,
    adminAnnAttachType,
    adminAnnAttachDataUrl,
    triggerShiftToast,
  ]);

  const handleDeleteAdminAnnouncement = useCallback(
    async (annId: string) => {
      const targetUnitId = activeUnit?.id || settings.activeUnitId;
      if (!targetUnitId) return;
      try {
        await deleteUnitAnnouncementFromCloud(targetUnitId, annId);
        triggerShiftToast('Duyuru Silindi', 'Seçilen duyuru sunucudan kaldırıldı.', 'custom');
      } catch (err) {
        triggerShiftToast(
          'Silinemedi',
          err instanceof Error ? err.message : 'Duyuru silinirken hata oluştu.',
          'custom'
        );
      }
    },
    [activeUnit?.id, settings.activeUnitId, triggerShiftToast]
  );

  return {
    activePersonnelIdentity,
    adminNonGroupAnnouncements,
    adminGroupChangeNotifications,
    personnelVisibleAnnouncements,
    personnelGroupChangeNotifications,
    personnelVisibleRejectedRequests,
    unreadAnnouncements,
    unreadGroupChangeNotifications,
    unreadRejectedLeaveRequests,
    userSupervisedGroups,
    personnelActionableRequests,
    personnelApprovedPetitions,
    hasUnreadAnnouncement,
    hasUnreadRejectedLeaveRequest,
    totalPersonnelInboxCount,
    totalUnreadPersonalNotifCount,
    hasUnreadPersonalNotif,
    busyInboxApprovalId,
    inboxRejectingId,
    setInboxRejectingId,
    inboxRejectReason,
    setInboxRejectReason,
    adminAnnTitle,
    setAdminAnnTitle,
    adminAnnContent,
    setAdminAnnContent,
    adminAnnAttachName,
    setAdminAnnAttachName,
    adminAnnAttachType,
    setAdminAnnAttachType,
    adminAnnAttachDataUrl,
    setAdminAnnAttachDataUrl,
    publishingAdminAnn,
    handleOpenAnnouncementModal,
    handleDeletePersonalAnnouncement,
    handleDeletePersonalRejectedRequest,
    handleClearAllPersonalNotifications,
    handleMarkAllAnnouncementsReadAndClose,
    handleMarkAllRejectedRequestsReadAndClose,
    handleQuickApproveFromPersonalInbox,
    handleQuickRejectFromPersonalInbox,
    handleDownloadAnnouncementAttachment,
    handleSelectAdminAnnouncementFile,
    handlePublishAdminAnnouncement,
    handleDeleteAdminAnnouncement,
  };
}
