import { useEffect, useState } from 'react';
import {
  collection, deleteDoc, doc, getDoc, getDocs, onSnapshot, query, serverTimestamp, setDoc, updateDoc, where, writeBatch,
  type Firestore,
} from 'firebase/firestore';
import { auth, db } from '../firebase';
import type { InstitutionUnitDoc, UnitProfileLockDoc, UserCloudProfileDoc } from '../types';
import { isSamePersonNameTR } from '../shiftEngine';
import { resolveSlotPersonnelList } from '../utils/rosterIdentity';
import { approveManualPersonnelAccountLinkInCloud } from './institutionUnitService';

/**
 * Hesap onayı. Çizelge kişisel veri içerir: ana yönetici anahtarı açınca yalnız onayladığı hesaplar okuyabilir.
 * Onay `profileLocks` kaydıdır; izin talebi ve takas panosu da aynı kaydı arar.
 */
export type AccessRequestStatus = 'PENDING' | 'REJECTED';

export interface AccessRequest {
  uid: string;
  name: string;
  email: string;
  emailVerified: boolean;
  status: AccessRequestStatus;
}

export interface RosterPerson {
  unit: InstitutionUnitDoc;
  groupIdx: number;
  name: string;
}

export interface LinkedAccount {
  uid: string;
  unitId: string;
  personKey: string;
  name: string;
}

const requestRef = (uid: string, store: Firestore = db) => doc(store, 'accessRequests', uid);
const switchRef = (store: Firestore = db) => doc(store, 'appConfig', 'access');

/** `handleFirestoreError` asıl hatayı `cause` içinde taşır. */
export function isPermissionDenied(err: unknown): boolean {
  const { code, cause } = (err ?? {}) as { code?: string; cause?: { code?: string } };
  return code === 'permission-denied' || cause?.code === 'permission-denied';
}

/** Talebi yoksa açar. Sunucu kuralları henüz yayınlanmadıysa `null` döner. */
export async function ensureAccessRequest(name: string): Promise<{ status: AccessRequestStatus; created: boolean } | null> {
  const user = auth.currentUser;
  const cleanName = name.replace(/\s+/g, ' ').trim().slice(0, 100);
  if (!user || cleanName.length < 2) return null;
  const existingStatus = async () => (await getDoc(requestRef(user.uid)).catch(() => null))?.data()?.status as AccessRequestStatus | undefined;
  const existing = await existingStatus();
  if (existing) return { status: existing, created: false };
  try {
    await setDoc(requestRef(user.uid), {
      ownerUid: user.uid,
      name: cleanName,
      email: user.email ?? '',
      emailVerified: user.emailVerified,
      status: 'PENDING',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return { status: 'PENDING', created: true };
  } catch {
    // Ana ekran ile giriş ekranı aynı anda açmış olabilir: ikinci yazma reddedilir ama talep vardır.
    const status = await existingStatus();
    return status ? { status, created: false } : null;
  }
}

export function watchMyAccessRequest(uid: string, onStatus: (status: AccessRequestStatus) => void): () => void {
  return onSnapshot(requestRef(uid), (snap) => snap.exists() && onStatus(snap.data().status), () => {});
}

export async function fetchMyApprovedProfile(uid: string): Promise<UserCloudProfileDoc | null> {
  const profile = (await getDoc(doc(db, 'userProfiles', uid)).catch(() => null))?.data() as UserCloudProfileDoc | undefined;
  return profile?.verificationStatus === 'VERIFIED' ? profile : null;
}

function watchAccessRequests(onList: (list: AccessRequest[]) => void, onError: (err: unknown) => void): () => void {
  return onSnapshot(
    collection(db, 'accessRequests'),
    (snap) =>
      onList(
        snap.docs
          .map((d) => ({ ...(d.data() as Omit<AccessRequest, 'uid'>), uid: d.id }))
          .sort((a, b) => a.name.localeCompare(b.name, 'tr'))
      ),
    onError
  );
}

/** Menüdeki rozet ve Hesap onayı sayfası aynı dinleyiciyi kullanır; yalnız ana yöneticide çalışır. */
export function useAccessRequests(enabled: boolean) {
  const [requests, setRequests] = useState<AccessRequest[] | null>(null);
  const [unavailable, setUnavailable] = useState(false);
  useEffect(() => {
    if (!enabled) {
      setRequests(null);
      return;
    }
    return watchAccessRequests(
      (list) => {
        setRequests(list);
        setUnavailable(false);
      },
      (err) => setUnavailable(isPermissionDenied(err))
    );
  }, [enabled]);
  return { requests, unavailable, pendingCount: requests?.filter((r) => r.status === 'PENDING').length ?? 0 };
}

export function watchApprovedOnly(onValue: (value: boolean) => void): () => void {
  return onSnapshot(switchRef(), (snap) => onValue(snap.data()?.approvedOnly === true), () => {});
}

export function setApprovedOnly(approvedOnly: boolean, actorUid: string, store?: Firestore): Promise<void> {
  return setDoc(switchRef(store), { approvedOnly, updatedByUid: actorUid, updatedAt: serverTimestamp() });
}

export function listRosterPeople(units: InstitutionUnitDoc[]): RosterPerson[] {
  return units.flatMap((unit) =>
    Array.from({ length: unit.numGroups }, (_, groupIdx) =>
      resolveSlotPersonnelList(unit.groupNames[groupIdx], unit.groupMembers[groupIdx]).map((name) => ({ unit, groupIdx, name }))
    ).flat()
  );
}

/** Ad listede tam olarak bir kez geçiyorsa o kişi; aksi hâlde yöneticinin seçmesi gerekir. */
export function matchRequest(request: AccessRequest, people: RosterPerson[]): RosterPerson | null {
  const found = people.filter((p) => isSamePersonNameTR(p.name, request.name));
  return found.length === 1 ? found[0] : null;
}

type Approver = NonNullable<Parameters<typeof approveManualPersonnelAccountLinkInCloud>[0]['user']>;

export async function approveAccessRequest(
  request: AccessRequest,
  person: RosterPerson,
  { store, user }: { store?: Firestore; user?: Approver } = {}
): Promise<void> {
  await approveManualPersonnelAccountLinkInCloud({
    unitId: person.unit.id,
    unitCode: person.unit.unitCode,
    personName: person.name,
    groupIdx: person.groupIdx,
    targetOwnerUid: request.uid,
    reason: 'Hesap onayı',
    isSuperAdmin: true,
    ...(store ? { db: store } : {}),
    ...(user ? { user } : {}),
  });
  // Onaylanan talebin ad ve e-posta kopyası saklanmaz.
  await deleteDoc(requestRef(request.uid, store));
}

export function setRequestStatus(uid: string, status: AccessRequestStatus, store?: Firestore): Promise<void> {
  return updateDoc(requestRef(uid, store), { status, updatedAt: serverTimestamp() });
}

export function deleteAccessRequest(uid: string): Promise<void> {
  return deleteDoc(requestRef(uid));
}

export async function fetchLinkedAccounts(units: InstitutionUnitDoc[], store: Firestore = db): Promise<LinkedAccount[]> {
  const perUnit = await Promise.all(
    units.map((unit) => getDocs(query(collection(store, 'units', unit.id, 'profileLocks'), where('unitId', '==', unit.id))))
  );
  return perUnit
    .flatMap((snap) => snap.docs)
    .map((d) => ({ ...(d.data() as UnitProfileLockDoc), personKey: d.id }))
    .filter((lock) => lock.verificationStatus === 'VERIFIED' && lock.ownerUid)
    .map((lock) => ({ uid: lock.ownerUid, unitId: lock.unitId, personKey: lock.personKey, name: lock.personName }))
    .sort((a, b) => a.name.localeCompare(b.name, 'tr'));
}

/** Kilit silinince kurallar okumayı ve talep göndermeyi keser. Reddedilmiş talep bırakılır ki uygulama yeniden onay istemesin. */
export async function revokeAccess(account: LinkedAccount, store: Firestore = db): Promise<void> {
  const profileRef = doc(store, 'userProfiles', account.uid);
  const [profileSnap, request] = await Promise.all([getDoc(profileRef), getDoc(requestRef(account.uid, store))]);
  const profile = profileSnap.data() as UserCloudProfileDoc | undefined;
  const batch = writeBatch(store);
  batch.delete(doc(store, 'units', account.unitId, 'profileLocks', account.personKey));
  if (profile?.activeUnitId === account.unitId && (profile.personnelKey || profile.personKey) === account.personKey) {
    batch.update(profileRef, { personKey: '', personnelKey: '', verificationStatus: 'UNVERIFIED', updatedAt: serverTimestamp() });
  }
  if (request.exists()) {
    batch.update(request.ref, { status: 'REJECTED', updatedAt: serverTimestamp() });
  } else {
    batch.set(request.ref, {
      ownerUid: account.uid, name: account.name, email: '', emailVerified: false, status: 'REJECTED',
      createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
    });
  }
  await batch.commit();
}
