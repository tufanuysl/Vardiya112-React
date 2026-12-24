// Onay kaydı: bir aşamayı kimin, hangi içeriğe bakarak, ne zaman onayladığının sonradan değiştirilemeyen kaydı.
// Onayla aynı işlemde yazılır. Kurallar hesabı, sunucu saatini ve içeriğin özetini kendisi doğrular (firestore.rules, parafs).
import { collection, doc, getDoc, getDocs, serverTimestamp, type DocumentReference, type Firestore, type Transaction } from 'firebase/firestore';
import type { FormApprovalStamp, LeaveRequestApprovalsMap, UnitLeaveRequestDoc } from '../types';
import { sha256HexUtf8Sync } from '../utils/adminPermissions';
import { buildPersonLockKey } from '../utils/rosterIdentity';
import { isPermissionDenied } from '../utils/permissionDenied';
import { confirmDeviceOwner } from './platform/nativeShell';

export type ParafStage = keyof LeaveRequestApprovalsMap | 'rejected';
/** Ad nereden geliyor: onaylı personel kaydı, yönetici kaydı ya da ana yönetici hesabı. */
export type ParafIdentity = 'PERSONEL' | 'YETKILI' | 'ANA_YONETICI';

export interface Signer {
  uid: string;
  name: string;
  identity: ParafIdentity;
  deviceCheck: boolean;
}

export interface ParafRecord {
  stage: ParafStage;
  signerUid: string;
  signerName: string;
  identity: ParafIdentity;
  deviceCheck: boolean;
  code: string;
  contentHash: string;
  signedAt: { toDate(): Date };
}

type SignedContent = Pick<UnitLeaveRequestDoc, 'unitId' | 'type' | 'personName' | 'startDate' | 'endDate'> & Partial<UnitLeaveRequestDoc>;

/** Sıra ve alanlar firestore.rules içindeki `contentHash` ile aynı olmalıdır. */
export function requestContentHash(reqId: string, r: SignedContent): string {
  return sha256HexUtf8Sync(
    [
      reqId, r.unitId, r.type, r.personName, r.requesterUid ?? '', r.startDate, r.endDate, r.swapWithPerson ?? '',
      r.partnerUid ?? '', r.swapTargetDate ?? '', r.swapShiftType ?? '', r.applicantTitle ?? '', r.desc ?? '',
    ].join('\n')
  );
}

export async function resolveSigner(
  store: Firestore,
  uid: string,
  names: { admin?: string | null; fallback: string }
): Promise<Signer> {
  const profile = (await getDoc(doc(store, 'userProfiles', uid)).catch(() => null))?.data();
  const verified = profile?.verificationStatus === 'VERIFIED' && buildPersonLockKey(profile.workerName || '') === profile.personnelKey;
  if (verified) return { uid, name: profile.workerName, identity: 'PERSONEL', deviceCheck: false };
  if (names.admin) return { uid, name: names.admin, identity: 'YETKILI', deviceCheck: false };
  return { uid, name: names.fallback.slice(0, 100), identity: 'ANA_YONETICI', deviceCheck: false };
}

/** Telefon destekliyorsa imzadan önce ekran kilidini sorar; kişi vazgeçerse imza atılmaz. */
export async function confirmSigner(): Promise<boolean> {
  const result = await confirmDeviceOwner();
  if (result === 'cancelled') throw new Error('Ekran kilidi doğrulanmadı, onay kaydedilmedi.');
  return result === 'confirmed';
}

export function writeParaf(
  tx: Transaction,
  requestRef: DocumentReference,
  stage: ParafStage,
  content: SignedContent,
  code: string,
  signer: Signer
): void {
  tx.set(doc(collection(requestRef, 'parafs'), stage), {
    stage,
    signerUid: signer.uid,
    signerName: signer.name,
    identity: signer.identity,
    deviceCheck: signer.deviceCheck,
    code,
    contentHash: requestContentHash(requestRef.id, content),
    signedAt: serverTimestamp(),
  });
}

/**
 * Yeni Firestore kuralları yayınlanana kadar onay kaydı reddedilir. O durumda onay kayıtsız tamamlanır;
 * belgenin altındaki not ayrı onay kaydı olmadığını söyler.
 */
export async function withParaf<T>(run: (record: boolean) => Promise<T>): Promise<T> {
  try {
    return await run(true);
  } catch (err) {
    if (!isPermissionDenied(err)) throw err;
    return run(false);
  }
}

export async function fetchParafs(store: Firestore, unitId: string, reqId: string): Promise<ParafRecord[]> {
  const snap = await getDocs(collection(store, 'units', unitId, 'leaveRequests', reqId, 'parafs'));
  return snap.docs.map((d) => d.data({ serverTimestamps: 'estimate' }) as ParafRecord);
}

export type StampCheck = 'VERIFIED' | 'CHANGED' | 'UNRECORDED';
export interface CheckedStamp extends FormApprovalStamp {
  check: StampCheck;
  deviceCheck?: boolean;
}

/** Personelin yazdığı açıklama. Ret gerekçesi açıklamanın sonuna eklenir; imzalanan içerik ondan öncesidir. */
export const ownDesc = (r: Pick<UnitLeaveRequestDoc, 'status' | 'desc'>): string =>
  r.status === 'REJECTED' ? (r.desc || '').replace(/(^| · )Red Nedeni: [\s\S]*$/, '') : r.desc || '';

/** Onayları kayıtlarıyla karşılaştırır. Kaydı olan aşamada ad ve saat, telefondan değil kayıttan gelir. */
export function checkApprovals(
  request: UnitLeaveRequestDoc,
  records: ParafRecord[]
): Partial<Record<keyof LeaveRequestApprovalsMap, CheckedStamp>> {
  const hash = requestContentHash(request.id, { ...request, desc: ownDesc(request) });
  const out: Partial<Record<keyof LeaveRequestApprovalsMap, CheckedStamp>> = {};
  for (const [key, stamp] of Object.entries(request.approvals ?? {}) as [keyof LeaveRequestApprovalsMap, FormApprovalStamp][]) {
    const record = records.find((r) => r.stage === key);
    if (!record || record.code !== stamp.verificationCode || record.signerUid !== stamp.signerUid) {
      out[key] = { ...stamp, check: 'UNRECORDED' };
      continue;
    }
    out[key] = {
      ...stamp,
      signedBy: record.signerName,
      signedAtIso: record.signedAt.toDate().toISOString(),
      deviceCheck: record.deviceCheck,
      check: record.contentHash === hash ? 'VERIFIED' : 'CHANGED',
    };
  }
  return out;
}
