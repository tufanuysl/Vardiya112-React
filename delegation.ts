import { randomUUID } from 'node:crypto';
import { FieldValue, type Firestore } from 'firebase-admin/firestore';
import type { Auth } from 'firebase-admin/auth';
import type { AuthorizedAdminDoc, InstitutionUnitDoc, UnitLeaveRequestDoc } from './src/types.ts';
import {
  normalizeCityKeyTR,
  normalizeUnitCodeKey,
  normalizeUnitIdKey,
  isRootSuperAdminEmail,
  normalizeAuthorizedAdminDoc,
} from './src/utils/adminPermissions.ts';
import { buildPersonLockKey } from './src/utils/rosterIdentity.ts';
import { decision, entitled, roster, type Mandate } from './src/utils/delegationPolicy.ts';

export class DelegationError extends Error {}
function check(ok: unknown, message = 'Bu işlem için vekâlet yetkisi bulunmuyor.'): asserts ok {
  if (!ok) throw new DelegationError(message);
}
function id(v: unknown) {
  check(typeof v === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(v), 'Kayıt kimliği geçersiz.');
  return v;
}
function date(v: unknown) {
  check(
    typeof v === 'string' &&
      /^20\d\d-\d\d-\d\d$/.test(v) &&
      Number.isFinite(Date.parse(v)) &&
      new Date(v).toISOString().slice(0, 10) === v,
    'Geçerli tarih seçin.',
  );
  return v;
}
const nowStamp = () => FieldValue.serverTimestamp();
export async function delegate(
  db: Firestore,
  auth: Pick<Auth, 'getUser' | 'getUserByEmail'>,
  actor: { uid: string; email: string; authTime: number },
  body: Record<string, unknown>,
) {
  check(isRootSuperAdminEmail(actor.email));
  const { action } = body;
  const sessionRef = db.collection('delegationSessions').doc(actor.uid);
  const opening = action === 'open';
  const session = opening ? randomUUID() : id(body.session);
  const expiry = (actor.authTime + 600) * 1000;
  const event = db.collection('delegationHistory').doc();
  return db.runTransaction(async (tx) => {
    const old = (await tx.get(sessionRef)).data();
    if (action === 'close') {
      if (old?.session === session) tx.delete(sessionRef);
      return { closed: true };
    }
    check(
      expiry > Date.now() && (!opening || expiry > Date.now() + 510000),
      'Vekâlet süresi doldu. Tekrar kimlik doğrulayın.',
    );
    if (!opening)
      check(old && old.session === session && old.expires === expiry, 'Vekâlet oturumu sona erdi.');
    const target = opening ? body : old!;
    const unitId = id(target.unitId);
    const unitRef = db.collection('units').doc(unitId);
    const snap = await tx.get(unitRef);
    check(snap.exists, 'Kurum bulunamadı.');
    const unit = { ...snap.data(), id: unitId } as InstitutionUnitDoc;
    const person = typeof target.person === 'string' ? target.person.trim() : '';
    const personnel = !!person;
    const members = roster(unit);
    let group = -1;
    let user;
    if (personnel) {
      const matches = members.filter((p) => p.name === person);
      check(matches.length === 1, 'Personel çizelgede tek bir gruba bağlı olmalıdır.');
      group = matches[0].groupIdx;
      const lock = (
        await tx.get(unitRef.collection('profileLocks').doc(id(buildPersonLockKey(person))))
      ).data();
      check(
        lock?.verificationStatus === 'VERIFIED' &&
          lock.personName === person &&
          lock.groupIdx === group &&
          lock.unitId === unitId &&
          lock.ownerUid,
        'Doğrulanmış personel bağlantısı bulunamadı.',
      );
      user = await auth.getUser(lock.ownerUid);
    } else {
      check(typeof target.email === 'string' && target.email.includes('@'));
      user = await auth.getUserByEmail(target.email);
    }
    check(user.emailVerified && user.email && !user.disabled && user.uid !== actor.uid);
    const email = user.email.toLowerCase();
    check(!isRootSuperAdminEmail(email));
    const admin = (await tx.get(db.collection('authorizedAdmins').doc(email))).data() as
      | AuthorizedAdminDoc
      | undefined;
    const assignmentId = typeof target.assignmentId === 'string' ? target.assignmentId : '';
    if (!personnel) {
      check(admin && admin.email === email && (!admin.uid || admin.uid === user.uid));
      const tasks = normalizeAuthorizedAdminDoc(admin, [unit]).effectiveAssignments;
      check(
        tasks.some(
          (t) =>
            t.id === assignmentId &&
            t.permissions.includes('admin.panel.access') &&
            t.city === normalizeCityKeyTR(unit.city) &&
            (t.tier === 'PROVINCE_ADMIN' ||
              (t.unitCode === normalizeUnitCodeKey(unit.unitCode) &&
                (!t.unitId || t.unitId === normalizeUnitIdKey(unitId)))),
        ),
        'Bu kurumda etkin bir yönetici görevi bulunamadı.',
      );
    }
    const name = person || admin!.name;
    const m: Mandate = {
      session,
      expires: expiry,
      targetUid: user.uid,
      name,
      email,
      assignmentId,
      personnel,
      admin: admin ?? null,
    };
    if (opening) {
      tx.set(sessionRef, {
        session,
        expires: expiry,
        targetUid: user.uid,
        unitId,
        email,
        person,
        assignmentId,
      });
      return m;
    }
    check(old?.targetUid === user.uid && old.email === email);
    const reason = typeof body.reason === 'string' ? body.reason.trim() : '';
    check(reason.length >= 5 && reason.length <= 250, 'Gerekçe 5–250 karakter olmalıdır.');
    let record = id(body.record);
    const code = event.id.toUpperCase();
    const stamp = (label: string) => ({
      signedBy: actor.email,
      signerUid: actor.uid,
      roleLabel: 'Vekâleten • ' + label,
      signedAtIso: new Date().toISOString(),
      approved: true,
      verificationCode: code,
    });
    const request = unitRef.collection('leaveRequests').doc(record);
    const notes = unitRef.collection('rosterNotes');
    let label = '',
      subject = '',
      before = '',
      after = '';
    const marker = (day: string, who: string, idx: number, type: string, shift: string) => ({
      unitId,
      date: day,
      type,
      personName: who,
      groupIdx: idx,
      swapWithPerson: '',
      swapTargetDate: '',
      swapShiftType: shift,
      desc: '',
      authorUid: actor.uid,
      hasPrivateDetail: false,
      createdAt: nowStamp(),
      updatedAt: nowStamp(),
    });
    if (action === 'leave') {
      check(personnel);
      const startDate = date(body.start),
        endDate = date(body.end);
      check(
        startDate <= endDate && Date.parse(endDate) - Date.parse(startDate) < 31 * 86400000,
        'İzin tarihlerini kontrol edin (en fazla 31 gün).',
      );
      label = 'İzin talebi oluşturuldu';
      subject = person;
      after = 'PENDING_GS';
      tx.create(request, {
        unitId,
        startDate,
        endDate,
        type: 'İzin / Rapor',
        personName: person,
        groupIdx: group,
        swapWithPerson: '',
        swapTargetDate: '',
        swapShiftType: 'GUNDUZ',
        desc: 'Yıllık İzin',
        status: after,
        requesterUid: user.uid,
        verificationCode: code,
        approvals: { applicant: stamp('Talep eden') },
        createdAt: nowStamp(),
        updatedAt: nowStamp(),
      });
    } else if (action === 'shift') {
      const day = date(body.start);
      const matches = members.filter((p) => p.name === body.worker);
      check(
        !personnel && matches.length === 1 && entitled(m, unit, matches[0].groupIdx, 'shift.edit'),
      );
      const worker = matches[0];
      const shift = body.shift;
      check(shift === 'GUNDUZ' || shift === 'AKSAM' || shift === '24' || shift === 'CLEAR');
      const kind =
        shift === '24' ? '24 Saat Nöbet' : shift === 'CLEAR' ? 'Nöbet Boşa Çıkarma' : 'Ek Nöbet';
      const entries = await tx.get(notes.where('date', '==', day));
      const swaps = await tx.get(notes.where('swapTargetDate', '==', day));
      const conflicts = [...entries.docs, ...swaps.docs].filter((d) =>
        [d.get('personName'), d.get('swapWithPerson')].includes(worker.name),
      );
      const ref = notes.doc('delegate_' + day + '_' + id(buildPersonLockKey(worker.name)));
      check(
        conflicts.every(
          (d) =>
            d.id === ref.id && d.get('personName') === worker.name && !d.get('hasPrivateDetail'),
        ),
        'Bu gün için mevcut bir kayıt var. Çakışmayı önce çizelgeden çözün.',
      );
      record = ref.id;
      const prior = await tx.get(ref);
      check(!prior.exists || conflicts.some((d) => d.id === ref.id));
      before = prior.exists ? prior.get('type') + ' ' + prior.get('swapShiftType') : '';
      subject = worker.name;
      label = 'Vardiya düzenlendi';
      after = day + ' ' + kind + ' ' + shift;
      tx.set(
        ref,
        marker(day, subject, worker.groupIdx, kind, shift === 'AKSAM' ? 'AKSAM' : 'GUNDUZ'),
      );
    } else {
      check(action === 'approve' || action === 'reject');
      const current = await tx.get(request);
      const r = current.data() as UnitLeaveRequestDoc | undefined;
      check(r && r.status === body.status, 'Talep değişti. Listeyi yenileyin.');
      const step = decision(m, unit, r, actor.uid);
      check(step, 'Aşama yetkisi yok veya aynı kişi daha önce işlem yaptı.');
      const approve = action === 'approve';
      before = r.status;
      after = approve ? step.next : 'REJECTED';
      subject = r.personName;
      label = step.label + (approve ? ' onayı' : ' reddi');
      if (after === 'APPROVED') {
        const start = Date.parse(date(r.startDate)),
          end = r.type === 'Nöbet Değişimi' ? start : Date.parse(date(r.endDate));
        check(
          end >= start &&
            end - start < 31 * 86400000 &&
            members.some((p) => p.name === subject && p.groupIdx === r.groupIdx),
        );
        for (let t = start; t <= end; t += 86400000) {
          const day = new Date(t).toISOString().slice(0, 10);
          const note = notes.doc();
          const hasPrivateDetail = !!(r.desc || r.attachmentStoragePath || r.attachmentDataUrl);
          if (hasPrivateDetail)
            tx.create(unitRef.collection('rosterNoteDetails').doc(note.id), {
              noteId: note.id,
              unitId,
              city: unit.city,
              unitCode: unit.unitCode,
              groupIdx: r.groupIdx,
              ownerUid: r.requesterUid,
              personKey: buildPersonLockKey(subject),
              personName: subject,
              recordType: r.type,
              date: day,
              privateDesc: r.desc || '',
              attachmentStoragePath: r.attachmentStoragePath || '',
              attachmentName: r.attachmentName || '',
              attachmentType: r.attachmentType || '',
              attachmentDataUrl: r.attachmentStoragePath ? '' : r.attachmentDataUrl || '',
              authorUid: actor.uid,
              createdAt: nowStamp(),
              updatedAt: nowStamp(),
            });
          tx.create(note, {
            ...marker(day, subject, r.groupIdx, r.type, r.swapShiftType || 'GUNDUZ'),
            hasPrivateDetail,
            ownerUid: r.requesterUid,
            swapWithPerson: r.swapWithPerson || '',
            swapTargetDate: r.swapTargetDate || '',
          });
        }
      }
      tx.update(request, {
        status: after,
        updatedAt: nowStamp(),
        ...(approve
          ? { ['approvals.' + step.key]: stamp(step.label) }
          : { rejectionReason: reason, rejectedBy: 'Vekâleten • ' + actor.email }),
      });
    }
    check(expiry > Date.now());
    tx.create(event, {
      actor: actor.email,
      actorUid: actor.uid,
      targetUid: user.uid,
      target: email,
      name,
      assignmentId,
      unitId,
      record,
      label,
      reason,
      subject,
      before,
      after,
      at: nowStamp(),
    });
    tx.create(db.collection('delegationNotices').doc(event.id), {
      uid: user.uid,
      label,
      actor: actor.email,
      unitId,
      record,
      at: nowStamp(),
    });
    return { label };
  });
}
