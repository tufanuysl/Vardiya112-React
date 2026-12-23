import {
  collection,
  doc,
  getDocsFromServer,
  query,
  runTransaction,
  serverTimestamp as nowStamp,
  where,
  type Firestore,
} from 'firebase/firestore';
import type {
  AdminPermissionKey,
  AuthorizedAdminDoc,
  InstitutionUnitDoc,
  UnitLeaveRequestDoc,
} from '../types';
import {
  normalizeCityKeyTR,
  normalizeUnitCodeKey,
  normalizeUnitIdKey,
  isRootSuperAdminEmail,
  normalizeAuthorizedAdminDoc,
} from '../utils/adminPermissions';
import { buildPersonLockKey } from '../utils/rosterIdentity';
import { decision, entitled, roster, type Mandate } from '../utils/delegationPolicy';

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

export async function delegateSpark(
  db: Firestore,
  actor: { uid: string; email: string; authTime: number },
  body: Record<string, unknown>,
) {
  check(isRootSuperAdminEmail(actor.email));
  const { action } = body;
  const sessionRef = doc(db, 'sparkSessions', actor.uid);
  const opening = action === 'open';
  const session = opening ? crypto.randomUUID() : id(body.session);
  const expiry = (actor.authTime + 600) * 1000;
  const event = doc(collection(db, 'delegationHistory'));
  return runTransaction(db, async (tx) => {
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
    const unitRef = doc(db, 'units', unitId);
    const snap = await tx.get(unitRef);
    check(snap.exists(), 'Kurum bulunamadı.');
    const unit = { ...snap.data(), id: unitId } as InstitutionUnitDoc;
    const person = typeof target.person === 'string' ? target.person.trim() : '';
    const personnel = !!person;
    const members = roster(unit);
    let group = -1;
    let user;
    if (personnel) {
      const matches = members.filter(
        (p) => buildPersonLockKey(p.name) === buildPersonLockKey(person),
      );
      check(
        matches.length === 1 && matches[0].name === person,
        'Personel çizelgede tek bir gruba bağlı olmalıdır.',
      );
      group = matches[0].groupIdx;
      const lock = (
        await tx.get(doc(unitRef, 'profileLocks', id(buildPersonLockKey(person))))
      ).data();
      if (!lock) {
        check(
          opening || (old!.targetUid === '' && old!.group === group),
          'Personel bağlantısı veya grubu değişti. Önizlemeyi yeniden açın.',
        );
        user = { uid: '', email: '' };
      } else {
        check(
          lock?.verificationStatus === 'VERIFIED' &&
            lock.personName === person &&
            lock.groupIdx === group &&
            lock.unitId === unitId &&
            lock.ownerUid,
          'Doğrulanmış personel bağlantısı bulunamadı.',
        );
        // Only verified managers publish a UID binding. Ordinary staff use their profile lock.
        const bindings = opening
          ? await getDocsFromServer(
              query(collection(db, 'delegationAccounts'), where('uid', '==', lock.ownerUid)),
            )
          : null;
        user = {
          uid: lock.ownerUid as string,
          email: bindings
            ? bindings.size === 1
              ? bindings.docs[0].id
              : ''
            : (old!.email as string),
        };
      }
    } else {
      check(typeof target.email === 'string' && target.email.includes('@'));
      const email = target.email.toLowerCase();
      const binding = (await tx.get(doc(db, 'delegationAccounts', email))).data();
      check(
        binding?.uid,
        'Yönetici, hesabını bağlamak için güncel uygulamaya bir kez giriş yapmalı.',
      );
      user = { uid: binding.uid as string, email };
    }
    const { email } = user;
    check(user.uid !== actor.uid && !isRootSuperAdminEmail(email));
    const admin = email
      ? ((await tx.get(doc(db, 'authorizedAdmins', email))).data() as
          | AuthorizedAdminDoc
          | undefined)
      : undefined;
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
      rosterGroup: group,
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
        personKey: person ? buildPersonLockKey(person) : '',
        group,
        authTime: actor.authTime,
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
    const request = doc(unitRef, 'leaveRequests', record);
    const notes = collection(unitRef, 'rosterNotes');
    let permission: AdminPermissionKey | '' = '',
      groupIdx = group;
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
      const desc = body.desc ?? 'Yıllık İzin';
      const applicantTitle = body.applicantTitle ?? '';
      check(typeof desc === 'string' && desc.trim() && desc.length <= 240,
        'İzin türü ve açıklama toplam 240 karakteri geçemez.');
      check(typeof applicantTitle === 'string' && applicantTitle.length <= 80,
        'Unvan en fazla 80 karakter olabilir.');
      label = 'İzin talebi oluşturuldu';
      subject = person;
      after = 'PENDING_GS';
      tx.set(request, {
        delegationId: event.id,
        unitId,
        startDate,
        endDate,
        type: 'İzin / Rapor',
        personName: person,
        groupIdx: group,
        swapWithPerson: '',
        swapTargetDate: '',
        swapShiftType: 'GUNDUZ',
        desc,
        ...(applicantTitle ? { applicantTitle } : {}),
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
      permission = 'shift.edit';
      groupIdx = worker.groupIdx;
      const shift = body.shift;
      check(shift === 'GUNDUZ' || shift === 'AKSAM' || shift === '24' || shift === 'CLEAR');
      const kind =
        shift === '24' ? '24 Saat Nöbet' : shift === 'CLEAR' ? 'Nöbet Boşa Çıkarma' : 'Ek Nöbet';
      const entries = await getDocsFromServer(
        query(notes, where('unitId', '==', unitId), where('date', '==', day)),
      );
      const swaps = await getDocsFromServer(
        query(notes, where('unitId', '==', unitId), where('swapTargetDate', '==', day)),
      );
      const conflicts = [...entries.docs, ...swaps.docs].filter((d) =>
        [d.get('personName'), d.get('swapWithPerson')].includes(worker.name),
      );
      const ref = doc(notes, 'delegate_' + day + '_' + id(buildPersonLockKey(worker.name)));
      check(
        conflicts.every(
          (d) =>
            d.id === ref.id && d.get('personName') === worker.name && !d.get('hasPrivateDetail'),
        ),
        'Bu gün için mevcut bir kayıt var. Çakışmayı önce çizelgeden çözün.',
      );
      record = ref.id;
      const prior = await tx.get(ref);
      check(!prior.exists() || conflicts.some((d) => d.id === ref.id));
      before = prior.exists() ? prior.get('type') + ' ' + prior.get('swapShiftType') : '';
      subject = worker.name;
      label = 'Vardiya düzenlendi';
      after = day + ' ' + kind + ' ' + shift;
      tx.set(ref, {
        ...marker(day, subject, worker.groupIdx, kind, shift === 'AKSAM' ? 'AKSAM' : 'GUNDUZ'),
        createdAt: prior.data()?.createdAt ?? nowStamp(),
        delegationId: event.id,
      });
    } else {
      check(action === 'approve' || action === 'reject');
      const current = await tx.get(request);
      const r = current.data() as UnitLeaveRequestDoc | undefined;
      check(r && r.status === body.status, 'Talep değişti. Listeyi yenileyin.');
      const step = decision(m, unit, r, actor.uid);
      check(step, 'Aşama yetkisi yok veya aynı kişi daha önce işlem yaptı.');
      groupIdx = r.groupIdx;
      permission =
        step.key === 'partner'
          ? ''
          : step.key === 'gs'
            ? 'leave.approve_gs'
            : step.key === 'director'
              ? 'leave.approve_director'
              : 'leave.approve_bureau';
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
          const note = doc(notes);
          const hasPrivateDetail = !!(r.desc || r.attachmentStoragePath || r.attachmentDataUrl);
          if (hasPrivateDetail)
            tx.set(doc(unitRef, 'rosterNoteDetails', note.id), {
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
          tx.set(note, {
            ...marker(day, subject, r.groupIdx, r.type, r.swapShiftType || 'GUNDUZ'),
            hasPrivateDetail,
            ownerUid: r.requesterUid,
            swapWithPerson: r.swapWithPerson || '',
            swapTargetDate: r.swapTargetDate || '',
          });
        }
      }
      tx.update(request, {
        delegationId: event.id,
        status: after,
        updatedAt: nowStamp(),
        ...(approve
          ? { ['approvals.' + step.key]: stamp(step.label) }
          : { rejectionReason: reason, rejectedBy: 'Vekâleten • ' + actor.email }),
      });
    }
    check(expiry > Date.now());
    const index = permission
      ? (admin?.assignments?.findIndex(
          (t) =>
            (!assignmentId || assignmentId === t.id) &&
            t.permissions.includes(permission as AdminPermissionKey) &&
            normalizeCityKeyTR(t.city) === normalizeCityKeyTR(unit.city) &&
            (t.tier === 'PROVINCE_ADMIN' ||
              (normalizeUnitCodeKey(t.unitCode) === normalizeUnitCodeKey(unit.unitCode) &&
                (!t.unitId || normalizeUnitIdKey(t.unitId) === normalizeUnitIdKey(unitId)) &&
                (t.tier !== 'GROUP_ADMIN' || t.groupIdx === groupIdx))),
        ) ?? -1)
      : -1;
    check(!permission || index >= 0, 'Bu kurum ve grup için açık bir görev ataması gerekli.');
    tx.set(event, {
      ...(user.uid
        ? {}
        : { rosterOnly: true, personKey: buildPersonLockKey(person), personGroup: group }),
      session,
      index,
      groupIdx,
      action,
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
    if (user.uid)
      tx.set(doc(db, 'delegationNotices', event.id), {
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
