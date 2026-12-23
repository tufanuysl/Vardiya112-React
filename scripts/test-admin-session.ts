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

test('Süper yönetici personel adına açtığı veya imzaladığı talebi sonuçlandırır, taraf olduğu talebi onaylayamaz', async () => {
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
      req: {
        ...delegatedByRoot,
        status,
        approvals: status === 'PENDING_GS' ? { applicant: delegatedByRoot.approvals!.applicant } : delegatedByRoot.approvals,
      },
      isSuperAdmin: true,
      isAdminPortal: true,
      authUser: root,
      workerName: 'Tufan Uysal',
    });
    assert.equal(check.canSign, true);
    assert.ok(!check.isSelfBlocked);
    for (const party of [
      { personName: 'Tufan Uysal' },
      { type: 'Nöbet Değişimi' as const, swapWithPerson: 'Tufan Uysal' },
    ]) {
      const own = canUserSignCurrentStage({
        unit,
        req: { ...delegatedByRoot, status, ...party },
        isSuperAdmin: true,
        isAdminPortal: true,
        authUser: root,
        workerName: 'Tufan Uysal',
      });
      assert.equal(own.canSign, false);
      assert.equal(own.isSelfBlocked, true);
    }
  }

  // Önceki aşamayı imzalamış süper yönetici devam edebilir; diğer yöneticiler engellenir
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
  assert.equal(gsConflictCheck.canSign, true);

  const other = { uid: root.uid, email: 'mudur@example.org', emailVerified: true };
  const otherCheck = canUserSignCurrentStage({
    unit,
    req: signedAtGs,
    isSuperAdmin: false,
    isAdminPortal: true,
    authUser: other,
    workerName: 'Tufan Uysal',
  });
  assert.equal(otherCheck.canSign, false);
  assert.equal(otherCheck.isSelfBlocked, true);

  await assert.rejects(
    () =>
      advanceUnitLeaveRequestStageInCloud({
        reqDoc: signedAtGs,
        signerName: 'Tufan Uysal',
        isAdminPortal: true,
        user: { ...other, displayName: 'Tufan Uysal' },
      }),
    (err: unknown) =>
      err instanceof Error &&
      err.message.includes('Bağımsız onay kuralı') &&
      !err.message.startsWith('{'),
  );
});

test('Süper yönetici kendi panelinde GS, Büro/Kalite, Müdür ve Doğrudan Müdür onayı verebilir', () => {
  const unit = {
    id: 'unit-1',
    numGroups: 2,
    city: 'Kütahya',
    unitCode: 'K112',
    groupMembers: ['Ali Can', 'Ayşe Kaya'],
  } as InstitutionUnitDoc;

  const baseLeaveReq = {
    id: 'leave-1',
    unitId: unit.id,
    groupIdx: 0,
    personName: 'Ali Can',
    requesterUid: 'ali-uid',
    type: 'İzin / Rapor' as const,
  } as UnitLeaveRequestDoc;

  const baseSwapReq = {
    id: 'swap-1',
    unitId: unit.id,
    groupIdx: 0,
    personName: 'Ali Can',
    swapWithPerson: 'Ayşe Kaya',
    requesterUid: 'ali-uid',
    partnerUid: 'ayse-uid',
    type: 'Nöbet Değişimi' as const,
    approvals: {
      partner: {
        signedBy: 'Ayşe Kaya',
        signerUid: 'ayse-uid',
        roleLabel: 'Nöbet Değişen Karşı Personel',
        signedAtIso: new Date().toISOString(),
        approved: true,
      },
    },
  } as UnitLeaveRequestDoc;

  // 1) PENDING_GS: hem GS onayı (PENDING_BUREAU) hem Doğrudan Müdür Onayı (APPROVED) açık olmalı
  const gsLeave = canUserSignCurrentStage({
    unit,
    req: { ...baseLeaveReq, status: 'PENDING_GS' },
    isSuperAdmin: true,
    isAuthorizedAdmin: true,
    isAdminPortal: true,
    authUser: root,
    workerName: 'Süper Yönetici',
  });
  assert.equal(gsLeave.canSign, true);
  assert.equal(gsLeave.canAdvanceCurrentStage, true);
  assert.equal(gsLeave.canDirectFinalApprove, true);
  assert.equal(gsLeave.personalNextStatus, 'PENDING_BUREAU');
  assert.equal(gsLeave.personalApprovalKey, 'gs');

  const gsSwap = canUserSignCurrentStage({
    unit,
    req: { ...baseSwapReq, status: 'PENDING_GS' },
    isSuperAdmin: true,
    isAuthorizedAdmin: true,
    isAdminPortal: true,
    authUser: root,
    workerName: 'Süper Yönetici',
  });
  assert.equal(gsSwap.canSign, true);
  assert.equal(gsSwap.canAdvanceCurrentStage, true);
  assert.equal(gsSwap.canDirectFinalApprove, true);
  assert.equal(gsSwap.personalNextStatus, 'PENDING_BUREAU');
  assert.equal(gsSwap.personalApprovalKey, 'gs');

  // 2) PENDING_BUREAU: hem Büro/Kalite onayı (PENDING_DIRECTOR) hem Doğrudan Müdür Onayı açık olmalı
  const bureauLeave = canUserSignCurrentStage({
    unit,
    req: { ...baseLeaveReq, status: 'PENDING_BUREAU' },
    isSuperAdmin: true,
    isAuthorizedAdmin: true,
    isAdminPortal: true,
    authUser: root,
    workerName: 'Süper Yönetici',
  });
  assert.equal(bureauLeave.canSign, true);
  assert.equal(bureauLeave.canAdvanceCurrentStage, true);
  assert.equal(bureauLeave.canDirectFinalApprove, true);
  assert.equal(bureauLeave.personalNextStatus, 'PENDING_DIRECTOR');
  assert.equal(bureauLeave.personalApprovalKey, 'quality');

  const bureauSwap = canUserSignCurrentStage({
    unit,
    req: { ...baseSwapReq, status: 'PENDING_BUREAU' },
    isSuperAdmin: true,
    isAuthorizedAdmin: true,
    isAdminPortal: true,
    authUser: root,
    workerName: 'Süper Yönetici',
  });
  assert.equal(bureauSwap.canSign, true);
  assert.equal(bureauSwap.canAdvanceCurrentStage, true);
  assert.equal(bureauSwap.canDirectFinalApprove, true);
  assert.equal(bureauSwap.personalNextStatus, 'PENDING_DIRECTOR');
  assert.equal(bureauSwap.personalApprovalKey, 'bureau');

  // 3) PENDING_DIRECTOR: Kurum Müdürü son onayı açık olmalı
  const directorLeave = canUserSignCurrentStage({
    unit,
    req: { ...baseLeaveReq, status: 'PENDING_DIRECTOR' },
    isSuperAdmin: true,
    isAuthorizedAdmin: true,
    isAdminPortal: true,
    authUser: root,
    workerName: 'Süper Yönetici',
  });
  assert.equal(directorLeave.canSign, true);
  assert.equal(directorLeave.canDirectFinalApprove, false);
  assert.equal(directorLeave.personalNextStatus, 'APPROVED');
  assert.equal(directorLeave.personalApprovalKey, 'director');

  // 4) PENDING_PARTNER: Süper yönetici karşı personel onayını atlayamaz
  const partnerSwap = canUserSignCurrentStage({
    unit,
    req: { ...baseSwapReq, status: 'PENDING_PARTNER', approvals: {} },
    isSuperAdmin: true,
    isAuthorizedAdmin: true,
    isAdminPortal: true,
    authUser: root,
    workerName: 'Süper Yönetici',
  });
  assert.equal(partnerSwap.canSign, false);
  assert.equal(partnerSwap.canDirectFinalApprove, false);

  // 5) Yalnızca Müdür yetkili normal yönetici GS/Büro aşamasında yalnızca Doğrudan Müdür Onayı alır
  const directorUser = { uid: 'dir-uid', email: 'mudur@example.org', emailVerified: true };
  const directorOnlyDoc = {
    id: 'dir-doc',
    email: directorUser.email,
    uid: directorUser.uid,
    name: 'Kurum Müdürü',
    adminRole: 'DIRECTOR' as const,
    assignments: [
      {
        id: 'assign-dir',
        tier: 'INSTITUTION_ADMIN' as const,
        adminRole: 'DIRECTOR' as const,
        city: unit.city,
        unitId: unit.id,
        unitCode: unit.unitCode,
        groupIdx: -1,
        permissions: ['admin.panel.access' as const, 'leave.approve_director' as const],
      },
    ],
  };

  for (const status of ['PENDING_GS', 'PENDING_BUREAU'] as const) {
    const dirCheck = canUserSignCurrentStage({
      unit,
      req: { ...baseLeaveReq, status },
      isSuperAdmin: false,
      isAuthorizedAdmin: true,
      isAdminPortal: true,
      myAdminDoc: directorOnlyDoc,
      authUser: directorUser,
      workerName: 'Kurum Müdürü',
    });
    assert.equal(dirCheck.canSign, true);
    assert.equal(dirCheck.canDirectFinalApprove, true);
    assert.equal(dirCheck.canAdvanceCurrentStage, false);
    assert.equal(dirCheck.personalNextStatus, 'APPROVED');
    assert.equal(dirCheck.personalApprovalKey, 'director');
  }
});


