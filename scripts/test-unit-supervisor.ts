import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { AuthorizedAdminDoc, InstitutionUnitDoc, UnitAnnouncementDoc, UnitLeaveRequestDoc } from '../src/types';
import { stagePlace, stepName } from '../src/components/admin/tr';
import { unitWord } from '../src/components/admin/unitLabel';
import { lastWindowDay } from '../src/services/unitDay';
import { canUserSignCurrentStage } from '../src/utils/approvalWorkflow';
import { cleanSurveyOptions, isSurveyOpen, surveyDetails, surveyEnd, surveyFallbackText, surveyOf, surveyPercent, surveyProblem } from '../src/utils/survey';

// Birim sorumlusu yönetici panelinde yalnız kendi birimine dokunur; anketin yazım denetimleri.
const unit = (id: string, institutionType: string, name: string) =>
  ({ id, unitCode: id.toUpperCase(), city: 'Kütahya', name, institutionType, numGroups: 4, groupNames: ['A Bir', 'B İki', 'C Üç', 'D Dört'], groupMembers: ['A Bir', 'B İki', 'C Üç', 'D Dört'] }) as unknown as InstitutionUnitDoc;
const guard = unit('guv', 'GUVENLIK', 'Kütahya 112 Güvenlik');
const tech = unit('tek', 'TEKNIK', 'Kütahya 112 Teknik');
const units = [guard, tech];
const SUPERVISOR = ['admin.panel.access', 'leave.view', 'leave.approve_gs', 'shift.view', 'personnel.view', 'group.view', 'institution.view', 'shift.create', 'shift.edit', 'shift.export'];
const admin = (permissions: string[], adminRole: string) =>
  ({
    id: 'amir@example.org', email: 'amir@example.org', name: 'Amir Kişi', unitCode: 'GUV', city: 'Kütahya', institutionType: 'GUVENLIK', hierarchyTier: 'INSTITUTION_ADMIN',
    adminRole, assignedGroupIdx: -1, permissions,
    assignments: [{ id: 'a1', city: 'Kütahya', unitId: 'guv', unitCode: 'GUV', institutionType: 'GUVENLIK', tier: 'INSTITUTION_ADMIN', adminRole, groupIdx: -1, permissions }],
  }) as unknown as AuthorizedAdminDoc;
const request = (unitId: string, status: string, personName = 'B İki') =>
  ({ id: 'r1', unitId, type: 'İzin / Rapor', status, personName, groupIdx: 1, startDate: '2026-12-30', endDate: '2026-12-31', swapWithPerson: '', desc: '', requesterUid: 'biri', approvals: {} }) as unknown as UnitLeaveRequestDoc;
const check = (req: UnitLeaveRequestDoc, adminDoc: AuthorizedAdminDoc, target: InstitutionUnitDoc) =>
  canUserSignCurrentStage({
    req, workerName: 'Amir Kişi', myAdminDoc: adminDoc, isSuperAdmin: false, isAuthorizedAdmin: true, isAdminPortal: true, unit: target,
    authUser: { uid: 'amir', email: 'amir@example.org', emailVerified: true } as never, knownUnits: units,
  });

test('Birim sorumlusu kendi biriminin ilk onayını panelden verir', () => {
  const p = check(request('guv', 'PENDING_GS'), admin(SUPERVISOR, 'UNIT_SUPERVISOR'), guard);
  assert.equal(p.canSign, true);
  assert.equal(p.personalNextStatus, 'PENDING_BUREAU');
  assert.equal(p.personalApprovalKey, 'gs');
  assert.equal(p.canDirectFinalApprove, false);
});

test('Başka birime, sonraki aşamalara ve kendi talebine onay veremez', () => {
  const doc = admin(SUPERVISOR, 'UNIT_SUPERVISOR');
  assert.equal(check(request('tek', 'PENDING_GS'), doc, tech).canSign, false);
  assert.equal(check(request('guv', 'PENDING_BUREAU'), doc, guard).canSign, false);
  assert.equal(check(request('guv', 'PENDING_DIRECTOR'), doc, guard).canSign, false);
  assert.equal(check(request('guv', 'PENDING_GS', 'Amir Kişi'), doc, guard).canSign, false);
});

test('Büro yetkisi olan yönetici sorumlu aşamasını panelden imzalamaz', () => {
  const doc = admin([...SUPERVISOR, 'leave.approve_bureau'], 'BUREAU_ADMIN');
  assert.equal(check(request('guv', 'PENDING_GS'), doc, guard).canSign, false);
  assert.equal(check(request('guv', 'PENDING_BUREAU'), doc, guard).canSign, true);
});

test('Teknik ve güvenlikte aşama adı birim sorumlusudur', () => {
  assert.equal(stagePlace('PENDING_GS', true), 'Birim sorumlusunda');
  assert.equal(stagePlace('PENDING_GS'), 'Grup sorumlusunda');
  assert.equal(stagePlace('PENDING_BUREAU', true), stagePlace('PENDING_BUREAU'));
  assert.equal(stepName('gs', true), 'Birim sorumlusu');
});

test('Birimin kısa adı; aynı türden iki birim varsa tam adı', () => {
  assert.equal(unitWord(guard, units), 'Güvenlik');
  const other = unit('guv2', 'GUVENLIK', 'Komuta Güvenlik');
  assert.equal(unitWord(guard, [guard, other]), guard.name);
});

test('Bugün sayfası yılbaşını da geçen 30 günü okur', () => {
  assert.equal(lastWindowDay('2026-12-24'), '2027-01-18');
});

test('Anket: eksik ya da aynı seçenek kabul edilmez', () => {
  assert.equal(surveyProblem('', ['Evet', 'Hayır']), 'Soruyu yaz.');
  assert.equal(surveyProblem('Soru?', ['Evet', '  ']), 'En az iki seçenek yaz.');
  assert.equal(surveyProblem('Soru?', ['İyi', 'iyi ']), 'Aynı seçenek iki kez yazılmış.');
  assert.equal(surveyProblem('Soru?', ['Evet', 'Hayır', '']), '');
  assert.deepEqual(cleanSurveyOptions(['  Bir   gün ', '']), ['Bir gün']);
});

test('Anket: duyurudan okunur, süresi dolunca kapanır', () => {
  const endsAt = surveyEnd(new Date(2026, 11, 24, 12, 20), 7);
  assert.equal(endsAt.getTime(), new Date(2026, 11, 31, 23, 59).getTime());
  const ann = { content: surveyFallbackText(['Evet', 'Hayır']), surveyOptions: ['Evet', 'Hayır'], surveyEndsAt: endsAt } as unknown as UnitAnnouncementDoc;
  const survey = surveyOf(ann)!;
  assert.equal(surveyDetails(ann, survey), '');
  assert.equal(surveyDetails({ content: 'Açıklama' }, survey), 'Açıklama');
  assert.equal(isSurveyOpen(survey, endsAt.getTime() - 1), true);
  assert.equal(isSurveyOpen(survey, endsAt.getTime()), false);
  assert.equal(surveyOf({ surveyOptions: undefined, surveyEndsAt: undefined }), null);
  assert.equal(surveyPercent({ count: 3, votes: [0, 2, 1] }, 1), 67);
});
