import { test } from 'node:test';
import assert from 'node:assert/strict';
import { activeAdminSession } from '../src/utils/adminSession';
import { canUserSignCurrentStage } from '../src/utils/approvalWorkflow';
import {
  PreviewReadOnlyError,
  advanceUnitLeaveRequestStageInCloud,
  isPreviewReadOnlyLocked,
  rejectOrDeleteUnitLeaveRequestInCloud,
  setPreviewReadOnly,
} from '../src/services/institutionUnitService';
import type { InstitutionUnitDoc, UnitLeaveRequestDoc } from '../src/types';

process.env.SUPER_ADMIN_EMAIL = 'root@example.org';
const root = { uid: 'root', email: 'root@example.org', emailVerified: true };
const grant = {uid: root.uid, session: 'session', email: 'province@example.org', unitId: 'unit', expires: Date.now()+60000};
test('Yalnızca doğru hesap, kurum, yönetici ve süre ile süper yönetici paneli açılır', () => {
  const valid = (g: typeof grant | null, user = root) => activeAdminSession(g, user, 'unit', grant.email);
  assert.ok(valid(grant));
  assert.ok(!valid(null));
  for (const change of [{uid:'other'}, {email:'other@example.org'}, {unitId:'other'}, {expires:0}, {session:''}])
    assert.ok(!valid({...grant, ...change}));
  assert.ok(!valid(grant, {...root,emailVerified:false}));
  assert.ok(!valid(grant, {...root,email:grant.email}));
});
test('Süper yönetici GS aşamasında doğrudan onay verebilir, karşı personeli atlayamaz', () => {
  const unit = { id: 'unit', numGroups: 2, city:'Kütahya', unitCode:'K112', groupMembers:['Ali','Ayşe'] } as InstitutionUnitDoc;
  const req = { unitId:unit.id, groupIdx:0, personName:'Ali', requesterUid:'ali', status:'PENDING_GS', type:'İzin / Rapor' } as UnitLeaveRequestDoc;
  const opts = {unit, req, isSuperAdmin:true, isAdminPortal:true, authUser:root, workerName:'Yönetici'};
  assert.ok(canUserSignCurrentStage(opts).canDirectFinalApprove);
  assert.ok(!canUserSignCurrentStage({...opts, req:{...req,type:'Nöbet Değişimi',status:'PENDING_PARTNER'}}).canDirectFinalApprove);
});

test('Salt okunur önizleme kilidi JSON Firestore Error sarmalaması olmadan okunaklı hata fırlatır', async () => {
  const req = {
    id: 'req1',
    unitId: 'unit',
    groupIdx: 0,
    personName: 'Ali',
    requesterUid: 'ali',
    status: 'PENDING_GS',
    type: 'İzin / Rapor',
  } as UnitLeaveRequestDoc;

  setPreviewReadOnly(true, null);
  try {
    assert.equal(isPreviewReadOnlyLocked(), true);
    await assert.rejects(
      () =>
        advanceUnitLeaveRequestStageInCloud({
          reqDoc: req,
          signerName: 'Yönetici',
          isAdminPortal: true,
        }),
      (err: unknown) =>
        err instanceof PreviewReadOnlyError &&
        err.message === 'Önizleme salt okunur. İşlem için geçerli bir vekâlet oturumu açın.' &&
        !err.message.startsWith('{'),
    );
    await assert.rejects(
      () => rejectOrDeleteUnitLeaveRequestInCloud('unit', 'req1'),
      (err: unknown) =>
        err instanceof PreviewReadOnlyError &&
        err.message === 'Önizleme salt okunur. İşlem için geçerli bir vekâlet oturumu açın.' &&
        !err.message.startsWith('{'),
    );
  } finally {
    setPreviewReadOnly(false, null);
    assert.equal(isPreviewReadOnlyLocked(), false);
  }
});

test('Bağımsız onay kuralı gereği oluşturan veya önceki aşamayı imzalayan yönetici tüm aşamalarda (GS/Büro/Müdür) engellenir', async () => {
  const unit = {
    id: 'unit',
    numGroups: 2,
    city: 'Kütahya',
    unitCode: 'K112',
    groupMembers: ['Ali Can', 'Ayşe Kaya'],
  } as InstitutionUnitDoc;

  // Vekâleten açılmış talep: personName='Ali Can' ama requesterUid ve applicant.signerUid=root.uid
  const delegatedByRoot = {
    id: 'delegated_1',
    unitId: unit.id,
    groupIdx: 0,
    personName: 'Ali Can',
    requesterUid: root.uid,
    status: 'PENDING_DIRECTOR',
    type: 'İzin / Rapor',
    approvals: {
      applicant: {
        signedBy: root.email,
        signerUid: root.uid,
        roleLabel: 'Vekâleten • Talep eden',
        signedAtIso: new Date().toISOString(),
        approved: true,
      },
      gs: {
        signedBy: 'GS',
        signerUid: 'gs_uid',
        roleLabel: 'GS',
        signedAtIso: new Date().toISOString(),
        approved: true,
      },
    },
  } as UnitLeaveRequestDoc;

  for (const status of ['PENDING_GS', 'PENDING_BUREAU', 'PENDING_DIRECTOR'] as const) {
    const check = canUserSignCurrentStage({
      unit,
      req: { ...delegatedByRoot, status },
      isSuperAdmin: true,
      isAdminPortal: true,
      authUser: root,
      workerName: 'Tufan Uysal',
    });
    assert.equal(check.canSign, false);
    assert.equal(check.canDirectFinalApprove, false);
    assert.equal(check.isSelfBlocked, true);
  }

  // requesterUid farklı ama approvals.gs.signerUid=root.uid -> PENDING_BUREAU ve PENDING_DIRECTOR aşamalarında engellenir
  const signedAtGs = {
    ...delegatedByRoot,
    requesterUid: 'worker_uid',
    status: 'PENDING_DIRECTOR' as const,
    approvals: {
      applicant: {
        signedBy: 'Ali Can',
        signerUid: 'worker_uid',
        roleLabel: 'Talep Eden',
        signedAtIso: new Date().toISOString(),
        approved: true,
      },
      gs: {
        signedBy: 'Tufan Uysal',
        signerUid: root.uid,
        roleLabel: 'Vekâleten • GS',
        signedAtIso: new Date().toISOString(),
        approved: true,
      },
    },
  };
  const gsConflictCheck = canUserSignCurrentStage({
    unit,
    req: signedAtGs,
    isSuperAdmin: true,
    isAdminPortal: true,
    authUser: root,
    workerName: 'Tufan Uysal',
  });
  assert.equal(gsConflictCheck.canSign, false);
  assert.equal(gsConflictCheck.isSelfBlocked, true);

  await assert.rejects(
    () =>
      advanceUnitLeaveRequestStageInCloud({
        reqDoc: signedAtGs,
        signerName: 'Tufan Uysal',
        isAdminPortal: true,
        user: { ...root, displayName: 'Tufan Uysal' },
      }),
    (err: unknown) =>
      err instanceof Error &&
      err.message.includes('Bağımsız onay kuralı') &&
      !err.message.startsWith('{'),
  );
});

