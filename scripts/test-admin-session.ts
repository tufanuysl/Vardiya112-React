import { test } from 'node:test';
import assert from 'node:assert/strict';
import { activeAdminSession } from '../src/utils/adminSession';
import { canUserSignCurrentStage } from '../src/utils/approvalWorkflow';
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
